import BigNumber from 'bignumber.js';

import { getStakingRewards } from '~/api/entities/common/stakingRewards';
import { stakingRewardsQuery } from '~/middleware/queries/staking';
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
    const filters = { stashId: 'stashAddress', eraIndex: 0, validatorId: validatorAddress };

    dsMockUtils.createApolloQueryMock(
      stakingRewardsQuery(filters, undefined, undefined, StakingEventsOrderBy.IdDesc),
      { stakingEvents: { nodes: [node], totalCount: 1 } }
    );

    let result = await getStakingRewards(
      context,
      { stashId: 'stashAddress' },
      { era: new BigNumber(0), validator: validatorAddress }
    );

    expect(result.data).toEqual([reward]);

    result = await getStakingRewards(
      context,
      { stashId: 'stashAddress' },
      {
        era: new BigNumber(0),
        validator: entityMockUtils.getAccountInstance({ address: validatorAddress }),
      }
    );

    expect(result.data).toEqual([reward]);
  });

  it('should throw if the validator is not a valid address in the chain\'s format', () =>
    expect(
      getStakingRewards(context, { stashId: 'stashAddress' }, { validator: 'notAnAddress' })
    ).rejects.toThrow('The supplied address is not a valid SS58 address'));

  it('should throw if the era is not a positive integer', async () => {
    await expect(
      getStakingRewards(context, { stashId: 'stashAddress' }, { era: new BigNumber(1.5) })
    ).rejects.toThrow('The number must be an integer');
    await expect(
      getStakingRewards(context, { stashId: 'stashAddress' }, { era: new BigNumber(-1) })
    ).rejects.toThrow('The number must be positive');
  });
});
