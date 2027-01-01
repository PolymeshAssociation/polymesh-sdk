import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import {
  erasQuery,
  slashesQuery,
  stakingRewardsQuery,
  stakingRewardTotalsQuery,
  validatorErasQuery,
} from '~/middleware/queries/staking';
import {
  ErasOrderBy,
  EventIdEnum,
  SlashesOrderBy,
  StakingEventsOrderBy,
  ValidatorErasOrderBy,
} from '~/middleware/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';

describe('stakingRewardsQuery', () => {
  it('should read the rewards of a stash, under either name the chain has given the event', () => {
    const result = stakingRewardsQuery({ stashId: 'someAddress' });
    const body = result.query.loc?.source.body;

    expect(result.variables).toEqual({
      stashId: 'someAddress',
      eventId: [EventIdEnum.Reward, EventIdEnum.Rewarded],
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });
    expect(body).toContain('stashId: { equalTo: $stashId }');
    expect(body).toContain('eventId: { in: $eventId }');
    expect(body).toContain('$eventId: [EventIdEnum!]!');
    expect(body).not.toContain('$identityId');
  });

  it('should read the rewards of an Identity, and page them', () => {
    const result = stakingRewardsQuery(
      { identityId: 'someDid' },
      new BigNumber(10),
      new BigNumber(20)
    );

    expect(result.variables).toEqual({
      identityId: 'someDid',
      eventId: [EventIdEnum.Reward, EventIdEnum.Rewarded],
      size: 10,
      start: 20,
    });
    expect(result.query.loc?.source.body).toContain('identityId: { equalTo: $identityId }');
  });

  it('should keep only the rewards of a range of eras, or of a validator', () => {
    const result = stakingRewardsQuery({
      stashId: 'someAddress',
      eraFrom: 42,
      eraTo: 43,
      validatorId: 'validatorAddress',
    });
    const body = result.query.loc?.source.body;

    expect(result.variables).toEqual(
      expect.objectContaining({ eraFrom: 42, eraTo: 43, validatorId: 'validatorAddress' })
    );
    expect(body).toContain('$eraFrom: Int!,$eraTo: Int!');
    expect(body).toContain(
      'eraIndex: { greaterThanOrEqualTo: $eraFrom,lessThanOrEqualTo: $eraTo }'
    );
    expect(body).toContain('validatorId: { equalTo: $validatorId }');
  });

  it('should keep era 0 as a filter', () => {
    const result = stakingRewardsQuery({ stashId: 'someAddress', eraTo: 0 });

    expect(result.query.loc?.source.body).toContain('eraIndex: { lessThanOrEqualTo: $eraTo }');
  });

  it('should order newest first by default, and break ties by the unique key', () => {
    expect(stakingRewardsQuery({ identityId: 'someDid' }).query.loc?.source.body).toContain(
      'orderBy: [ID_DESC]'
    );
    expect(
      stakingRewardsQuery({ identityId: 'someDid' }, undefined, undefined, [
        StakingEventsOrderBy.AmountDesc,
      ]).query.loc?.source.body
    ).toContain('orderBy: [AMOUNT_DESC, ID_DESC]');
  });

  it("should read each reward's stash, Identity, era, validator, payee and event", () => {
    const body = stakingRewardsQuery({ identityId: 'someDid' }).query.loc?.source.body;

    expect(body).toMatch(
      /nodes {\s+stashId\s+identityId\s+amount\s+eraIndex\s+validatorId\s+rewardDestinationAccountId\s+createdEvent {/
    );
  });
});

const eraRange = 'eraIndex: {greaterThanOrEqualTo: $eraFrom, lessThanOrEqualTo: $eraTo}';

describe('stakingRewardTotalsQuery', () => {
  it('should group the rewards of a range of eras by era and validator', () => {
    const { query, variables } = stakingRewardTotalsQuery({
      stashId: 'someAddress',
      eraFrom: 1,
      eraTo: 2,
    });
    const text = print(query);

    expect(text).toContain(eraRange);
    expect(text).toContain('groupedAggregates(groupBy: [ERA_INDEX, VALIDATOR_ID])');
    // the middleware fails when it groups by a null, and only the overall sum has those rewards
    const [overall, attributed] = text.split('attributed:');
    const attributedOnly = 'and: [{eraIndex: {isNull: false}}, {validatorId: {isNull: false}}]';
    expect(attributed).toContain(attributedOnly);
    expect(overall).not.toContain(attributedOnly);
    // every variable that is declared must be used
    expect(text).not.toContain('$start');
    expect(text).not.toContain('$size');
    expect(variables).toEqual({
      stashId: 'someAddress',
      eraFrom: 1,
      eraTo: 2,
      eventId: [EventIdEnum.Reward, EventIdEnum.Rewarded],
    });
  });
});

describe('slashesQuery', () => {
  it('should read every slash, newest first', () => {
    const { query, variables } = slashesQuery({}, new BigNumber(1), new BigNumber(2));

    expect(print(query)).toContain('orderBy: [ID_DESC]');
    expect(print(query)).not.toContain('filter');
    expect(variables).toEqual({ size: 1, start: 2 });
  });

  it('should filter by stash, validator and eras', () => {
    const filters = { accountId: 'stash', validatorId: 'validator', eraFrom: 1, eraTo: 2 };
    const { query, variables } = slashesQuery(
      filters,
      undefined,
      undefined,
      SlashesOrderBy.AmountDesc
    );
    const text = print(query);

    expect(text).toContain('accountId: {equalTo: $accountId}');
    expect(text).toContain('validatorId: {equalTo: $validatorId}');
    expect(text).toContain(eraRange);
    expect(text).toContain('orderBy: [AMOUNT_DESC, ID_DESC]');
    expect(variables).toEqual(expect.objectContaining(filters));
  });
});

describe('erasQuery & validatorErasQuery', () => {
  it('should read a range of eras, the latest first', () => {
    const eras = erasQuery({ eraFrom: 1, eraTo: 2 });
    const validators = validatorErasQuery({ validatorId: 'validator', eraFrom: 1, eraTo: 2 });

    expect(print(eras.query)).toContain(eraRange);
    expect(print(eras.query)).toContain('orderBy: [ERA_INDEX_DESC]');
    expect(print(validators.query)).toContain(eraRange);
    expect(print(validators.query)).toContain('validatorId: {equalTo: $validatorId}');
    expect(print(validators.query)).toContain('orderBy: [ERA_INDEX_DESC, VALIDATOR_ID_DESC]');
  });

  it('should make any other order a total one', () => {
    expect(print(erasQuery({}, undefined, undefined, ErasOrderBy.TotalStakedAsc).query)).toContain(
      'orderBy: [TOTAL_STAKED_ASC, ERA_INDEX_ASC]'
    );
    expect(
      print(validatorErasQuery({}, undefined, undefined, ValidatorErasOrderBy.PointsDesc).query)
    ).toContain('orderBy: [POINTS_DESC, ERA_INDEX_DESC, VALIDATOR_ID_DESC]');
  });
});
