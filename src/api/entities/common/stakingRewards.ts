import BigNumber from 'bignumber.js';

import { Context } from '~/internal';
import { stakingRewardsQuery } from '~/middleware/queries/staking';
import { Query, StakingEventsOrderBy } from '~/middleware/types';
import { ResultSet, StakingReward, StakingRewardsOptions } from '~/types';
import { Ensured } from '~/types/utils';
import { middlewareStakingEventToStakingReward, signerToString } from '~/utils/conversion';
import {
  assertAddressValid,
  assertIsInteger,
  assertIsPositive,
  calculateNextKey,
} from '~/utils/internal';

/**
 * @hidden
 *
 * Read one page of the staking rewards of a stash or of an Identity, optionally of one era or of
 *   one validator's payouts, newest first unless the caller orders them otherwise
 */
export async function getStakingRewards(
  context: Context,
  filters: { stashId: string } | { identityId: string },
  opts: StakingRewardsOptions = {}
): Promise<ResultSet<StakingReward>> {
  const { size, start, orderBy = StakingEventsOrderBy.IdDesc, era, validator } = opts;

  if (era) {
    assertIsInteger(era);
    assertIsPositive(era);
  }

  // the middleware stores an address in the chain's format, so any other matches nothing
  if (typeof validator === 'string') {
    assertAddressValid(validator, context.ss58Format);
  }

  const {
    data: {
      stakingEvents: { nodes, totalCount },
    },
  } = await context.queryMiddleware<Ensured<Query, 'stakingEvents'>>(
    stakingRewardsQuery(
      {
        ...filters,
        eraIndex: era?.toNumber(),
        validatorId: validator && signerToString(validator),
      },
      size,
      start,
      orderBy
    )
  );

  const count = new BigNumber(totalCount);
  const data = nodes.map(node => middlewareStakingEventToStakingReward(node, context));

  return {
    data,
    next: calculateNextKey(count, data.length, start),
    count,
  };
}
