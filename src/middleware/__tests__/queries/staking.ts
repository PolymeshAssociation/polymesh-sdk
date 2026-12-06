import BigNumber from 'bignumber.js';

import { stakingRewardsQuery } from '~/middleware/queries/staking';
import { EventIdEnum, StakingEventsOrderBy } from '~/middleware/types';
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

  it('should keep only the rewards of an era, or of a validator', () => {
    const result = stakingRewardsQuery({
      stashId: 'someAddress',
      eraIndex: 42,
      validatorId: 'validatorAddress',
    });
    const body = result.query.loc?.source.body;

    expect(result.variables).toEqual(
      expect.objectContaining({ eraIndex: 42, validatorId: 'validatorAddress' })
    );
    expect(body).toContain('$eraIndex: Int!');
    expect(body).toContain('eraIndex: { equalTo: $eraIndex }');
    expect(body).toContain('validatorId: { equalTo: $validatorId }');
  });

  it('should keep era 0 as a filter', () => {
    const result = stakingRewardsQuery({ stashId: 'someAddress', eraIndex: 0 });

    expect(result.query.loc?.source.body).toContain('eraIndex: { equalTo: $eraIndex }');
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
