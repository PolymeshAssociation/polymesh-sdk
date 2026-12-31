import BigNumber from 'bignumber.js';
import { sortBy } from 'lodash';

import { Account, Context } from '~/internal';
import {
  EraFilters,
  slashesQuery,
  StakingRewardFilters,
  stakingRewardsQuery,
  stakingRewardTotalsQuery,
  StakingRewardTotalsResponse,
  validatorErasQuery,
} from '~/middleware/queries/staking';
import { Query, StakingEventsOrderBy } from '~/middleware/types';
import {
  EraRange,
  ResultSet,
  StakingReward,
  StakingRewardsOptions,
  StakingRewardTotals,
  StakingSlash,
  StakingSlashesOptions,
  ValidatorErasOptions,
  ValidatorEraSummary,
} from '~/types';
import { Ensured } from '~/types/utils';
import {
  middlewareSlashToStakingSlash,
  middlewareStakingEventToStakingReward,
  middlewareValidatorEraToValidatorEraSummary,
  signerToString,
} from '~/utils/conversion';
import {
  assertAddressValid,
  assertIsInteger,
  assertIsPositive,
  calculateNextKey,
} from '~/utils/internal';

/**
 * @hidden
 *
 * The era as the middleware has it, or `undefined` if none was passed
 */
function toEraIndex(era?: BigNumber): number | undefined {
  if (era) {
    assertIsInteger(era);
    assertIsPositive(era);
  }

  return era?.toNumber();
}

/**
 * @hidden
 *
 * The filters for a range of eras
 */
export function eraRangeFilters({ from, to }: EraRange = {}): EraFilters {
  return { eraFrom: toEraIndex(from), eraTo: toEraIndex(to) };
}

/**
 * @hidden
 *
 * The filter for a validator. The middleware stores an address in the chain's format, so any other
 *   matches nothing
 */
function validatorFilter(
  context: Context,
  validator?: string | Account
): { validatorId?: string | undefined } {
  if (typeof validator === 'string') {
    assertAddressValid(validator, context.ss58Format);
  }

  return { validatorId: validator && signerToString(validator) };
}

/**
 * @hidden
 */
function rewardFilters(
  context: Context,
  { era, eras, validator }: Pick<StakingRewardsOptions, 'era' | 'eras' | 'validator'>
): Pick<StakingRewardFilters, 'eraIndex' | 'validatorId'> & EraFilters {
  return {
    eraIndex: toEraIndex(era),
    ...eraRangeFilters(eras),
    ...validatorFilter(context, validator),
  };
}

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
  const { size, start, orderBy = StakingEventsOrderBy.IdDesc } = opts;

  const {
    data: {
      stakingEvents: { nodes, totalCount },
    },
  } = await context.queryMiddleware<Ensured<Query, 'stakingEvents'>>(
    stakingRewardsQuery({ ...filters, ...rewardFilters(context, opts) }, size, start, orderBy)
  );

  const count = new BigNumber(totalCount);
  const data = nodes.map(node => middlewareStakingEventToStakingReward(node, context));

  return {
    data,
    next: calculateNextKey(count, data.length, start),
    count,
  };
}

/**
 * @hidden
 *
 * Add up the staking rewards of a stash or of an Identity
 */
export async function getStakingRewardTotals(
  context: Context,
  filters: { stashId: string } | { identityId: string },
  opts: Pick<StakingRewardsOptions, 'eras' | 'validator'> = {}
): Promise<StakingRewardTotals> {
  const { data } = await context.queryMiddleware<Ensured<Query, 'stakingEvents'>>(
    stakingRewardTotalsQuery({ ...filters, ...rewardFilters(context, opts) })
  );
  const {
    stakingEvents: { totalCount, aggregates },
    attributed: { groupedAggregates },
  } = data as unknown as StakingRewardTotalsResponse;

  // the sum of no rows is null
  const total = new BigNumber(aggregates.sum.amount ?? 0).shiftedBy(-6);
  const attributed = groupedAggregates.map(({ keys: [era, validator], sum: { amount } }) => ({
    era: new BigNumber(era),
    validator: new Account({ address: validator }, context),
    amount: new BigNumber(amount).shiftedBy(-6),
  }));

  // what is left is from the rewards the middleware knows no era or no validator of
  const remainder = total.minus(BigNumber.sum(0, ...attributed.map(({ amount }) => amount)));

  return {
    total,
    count: new BigNumber(totalCount),
    breakdown: [
      ...(remainder.gt(0) ? [{ era: null, validator: null, amount: remainder }] : []),
      ...sortBy(attributed, ({ era }) => era.toNumber()),
    ],
  };
}

/**
 * @hidden
 *
 * Read one page of the slashes applied, optionally only those of a stash, newest first unless the
 *   caller orders them otherwise
 */
export async function getSlashes(
  context: Context,
  accountId: string | undefined,
  { eras, validator, size, start, orderBy }: StakingSlashesOptions = {}
): Promise<ResultSet<StakingSlash>> {
  const {
    data: {
      slashes: { nodes, totalCount },
    },
  } = await context.queryMiddleware<Ensured<Query, 'slashes'>>(
    slashesQuery(
      { accountId, ...eraRangeFilters(eras), ...validatorFilter(context, validator) },
      size,
      start,
      orderBy
    )
  );

  const count = new BigNumber(totalCount);

  return {
    data: nodes.map(node => middlewareSlashToStakingSlash(node, context)),
    next: calculateNextKey(count, nodes.length, start),
    count,
  };
}

/**
 * @hidden
 *
 * Read one page of the validators of a range of eras, optionally only one validator, the latest era
 *   first unless the caller orders them otherwise
 */
export async function getValidatorEras(
  context: Context,
  validatorId: string | undefined,
  { eras, size, start, orderBy }: ValidatorErasOptions = {}
): Promise<ResultSet<ValidatorEraSummary>> {
  const {
    data: {
      validatorEras: { nodes, totalCount },
    },
  } = await context.queryMiddleware<Ensured<Query, 'validatorEras'>>(
    validatorErasQuery({ validatorId, ...eraRangeFilters(eras) }, size, start, orderBy)
  );

  const count = new BigNumber(totalCount);

  return {
    data: nodes.map(node => middlewareValidatorEraToValidatorEraSummary(node, context)),
    next: calculateNextKey(count, nodes.length, start),
    count,
  };
}
