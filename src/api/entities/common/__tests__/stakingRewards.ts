import BigNumber from 'bignumber.js';

import {
  getSlashes,
  getStakingRewards,
  getStakingRewardTotals,
  getValidatorEras,
} from '~/api/entities/common/stakingRewards';
import {
  slashesQuery,
  stakingRewardsQuery,
  stakingRewardTotalsQuery,
  validatorErasQuery,
} from '~/middleware/queries/staking';
import { StakingEventsOrderBy } from '~/middleware/types';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { StakingReward } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';

describe('getStakingRewards', () => {
  // a valid address in the format of the mock context (42)
  const validatorAddress = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
  const node = { stashId: 'stashAddress', amount: '1000000' };
  const reward = { amount: new BigNumber(1) } as unknown as StakingReward;

  let context: ReturnType<typeof dsMockUtils.getContextInstance>;
  let conversionSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    conversionSpy = jest
      .spyOn(utilsConversionModule, 'middlewareStakingEventToStakingReward')
      .mockReturnValue(reward);
  });

  afterEach(() => {
    conversionSpy.mockRestore();
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should read the rewards newest first', async () => {
    dsMockUtils.createApolloQueryMock(
      stakingRewardsQuery(
        { stashId: 'stashAddress' },
        undefined,
        undefined,
        StakingEventsOrderBy.IdDesc
      ),
      { stakingEvents: { nodes: [node], totalCount: 1 } }
    );

    const result = await getStakingRewards(context, { stashId: 'stashAddress' });

    expect(conversionSpy).toHaveBeenCalledWith(node, context);
    expect(result).toEqual({ data: [reward], next: null, count: new BigNumber(1) });
  });

  it('should page the rewards and pass the order on', async () => {
    const size = new BigNumber(1);
    const start = new BigNumber(0);

    dsMockUtils.createApolloQueryMock(
      stakingRewardsQuery({ identityId: 'someDid' }, size, start, [
        StakingEventsOrderBy.AmountDesc,
      ]),
      { stakingEvents: { nodes: [node], totalCount: 3 } }
    );

    const result = await getStakingRewards(
      context,
      { identityId: 'someDid' },
      { size, start, orderBy: [StakingEventsOrderBy.AmountDesc] }
    );

    expect(result.count).toEqual(new BigNumber(3));
    expect(result.next).toEqual(new BigNumber(1));
  });

  it('should keep only the rewards of an era and a validator, given as an address or an Account', async () => {
    const eras = { from: new BigNumber(0), to: new BigNumber(0) };
    const filters = {
      stashId: 'stashAddress',
      eraFrom: 0,
      eraTo: 0,
      validatorId: validatorAddress,
    };

    dsMockUtils.createApolloQueryMock(
      stakingRewardsQuery(filters, undefined, undefined, StakingEventsOrderBy.IdDesc),
      { stakingEvents: { nodes: [node], totalCount: 1 } }
    );

    let result = await getStakingRewards(
      context,
      { stashId: 'stashAddress' },
      { eras, validator: validatorAddress }
    );

    expect(result.data).toEqual([reward]);

    result = await getStakingRewards(
      context,
      { stashId: 'stashAddress' },
      {
        eras,
        validator: entityMockUtils.getAccountInstance({ address: validatorAddress }),
      }
    );

    expect(result.data).toEqual([reward]);
  });

  it("should throw if the validator is not a valid address in the chain's format", () =>
    expect(
      getStakingRewards(context, { stashId: 'stashAddress' }, { validator: 'notAnAddress' })
    ).rejects.toThrow('The supplied address is not a valid SS58 address'));

  it('should throw if the era is not a positive integer', async () => {
    await expect(
      getStakingRewards(
        context,
        { stashId: 'stashAddress' },
        { eras: { from: new BigNumber(1.5) } }
      )
    ).rejects.toThrow('The number must be an integer');
    await expect(
      getStakingRewards(context, { stashId: 'stashAddress' }, { eras: { to: new BigNumber(-1) } })
    ).rejects.toThrow('The number must be positive');
  });
});

describe('staking history over a range of eras', () => {
  const validator = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
  const eras = { from: new BigNumber(1), to: new BigNumber(2) };
  const range = { eraFrom: 1, eraTo: 2 };
  const createdEvent = {
    eventIdx: 1,
    block: { blockId: 5, hash: '0x05', datetime: '2026-01-01T00:00:00' },
  };

  let context: ReturnType<typeof dsMockUtils.getContextInstance>;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should add up the rewards, by era and validator', async () => {
    dsMockUtils.createApolloQueryMock(
      stakingRewardTotalsQuery({ stashId: validator, ...range, validatorId: validator }),
      {
        stakingEvents: {
          totalCount: 4,
          aggregates: { sum: { amount: '6000000' } },
        },
        // the middleware rejects a query with a null group key, so these are never null
        attributed: {
          groupedAggregates: [
            { keys: ['10', validator], sum: { amount: '3000000' } },
            { keys: ['2', validator], sum: { amount: '2000000' } },
          ],
        },
      }
    );

    const { total, count, breakdown } = await getStakingRewardTotals(
      context,
      { stashId: validator },
      { eras, validator }
    );

    expect(total).toEqual(new BigNumber(6));
    expect(count).toEqual(new BigNumber(4));
    expect(breakdown.map(row => [row.era, row.validator?.address, row.amount.toNumber()])).toEqual([
      [null, undefined, 1],
      [new BigNumber(2), validator, 2],
      [new BigNumber(10), validator, 3],
    ]);
  });

  it('should have no row for unattributed rewards when every reward has an era and a validator', async () => {
    dsMockUtils.createApolloQueryMock(stakingRewardTotalsQuery({ stashId: validator }), {
      stakingEvents: { totalCount: 1, aggregates: { sum: { amount: '3000000' } } },
      attributed: { groupedAggregates: [{ keys: ['10', validator], sum: { amount: '3000000' } }] },
    });

    const { breakdown } = await getStakingRewardTotals(context, { stashId: validator });

    expect(breakdown).toHaveLength(1);
    expect(breakdown[0]!.era).toEqual(new BigNumber(10));
  });

  it('should give a total of zero when there are no rewards', async () => {
    dsMockUtils.createApolloQueryMock(stakingRewardTotalsQuery({ identityId: 'someDid' }), {
      stakingEvents: {
        totalCount: 0,
        aggregates: { sum: { amount: null } },
      },
      attributed: { groupedAggregates: [] },
    });

    expect(await getStakingRewardTotals(context, { identityId: 'someDid' })).toEqual({
      total: new BigNumber(0),
      count: new BigNumber(0),
      breakdown: [],
    });
  });

  it('should list the slashes of a stash', async () => {
    const node = { accountId: validator, amount: '1000000', createdEvent };

    dsMockUtils.createApolloQueryMock(
      slashesQuery({ accountId: validator, ...range, validatorId: validator }),
      {
        slashes: {
          totalCount: 2,
          nodes: [
            { ...node, validatorId: validator, eraIndex: 2, offenceEraIndex: 0 },
            { ...node, validatorId: null, eraIndex: null, offenceEraIndex: null },
          ],
        },
      }
    );

    const { data, next, count } = await getSlashes(context, validator, { eras, validator });

    expect(data[0]).toEqual(
      expect.objectContaining({
        amount: new BigNumber(1),
        era: new BigNumber(2),
        offenceEra: new BigNumber(0),
        blockNumber: new BigNumber(5),
      })
    );
    expect(data.map(slash => slash.validator?.address)).toEqual([validator, undefined]);
    expect(data[1]).toEqual(expect.objectContaining({ era: null, offenceEra: null }));
    expect(next).toBeNull();
    expect(count).toEqual(new BigNumber(2));

    dsMockUtils.createApolloQueryMock(slashesQuery({}), {
      slashes: { totalCount: 0, nodes: [] },
    });

    expect((await getSlashes(context, undefined)).data).toEqual([]);
  });

  it('should list the eras of a validator', async () => {
    const node = {
      validatorId: validator,
      ownStake: '1000000',
      totalStake: '3000000',
      nominatorCount: 2,
    };

    dsMockUtils.createApolloQueryMock(validatorErasQuery({ validatorId: validator, ...range }), {
      validatorEras: {
        totalCount: 2,
        nodes: [
          { ...node, eraIndex: 2, commission: '100000000', blocked: false, points: 20 },
          { ...node, eraIndex: 1, commission: null, blocked: null, points: null },
        ],
      },
    });

    const { data } = await getValidatorEras(context, validator, { eras });

    expect(data[0]).toEqual({
      era: new BigNumber(2),
      validator: expect.objectContaining({ address: validator }),
      ownStake: new BigNumber(1),
      totalStake: new BigNumber(3),
      nominatorCount: new BigNumber(2),
      commission: new BigNumber(10),
      blocked: false,
      points: new BigNumber(20),
    });
    expect(data[1]).toEqual(
      expect.objectContaining({ commission: null, blocked: null, points: null })
    );

    dsMockUtils.createApolloQueryMock(validatorErasQuery({}), {
      validatorEras: { totalCount: 0, nodes: [] },
    });

    expect((await getValidatorEras(context, undefined)).data).toEqual([]);
  });

  it('should throw if an end of the range is not a positive integer', () =>
    expect(getSlashes(context, undefined, { eras: { to: new BigNumber(1.5) } })).rejects.toThrow(
      'The number must be an integer'
    ));
});
