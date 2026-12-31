import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  createArgsAndFilters,
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import {
  ErasOrderBy,
  EventIdEnum,
  Slash,
  SlashesOrderBy,
  StakingEvent,
  StakingEventsOrderBy,
  ValidatorEra,
  ValidatorErasOrderBy,
} from '~/middleware/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

/**
 * @hidden
 */
export interface EraFilters {
  /**
   * the first era to read
   */
  eraFrom?: number | undefined;
  /**
   * the last era to read
   */
  eraTo?: number | undefined;
}

const eraFilterTypes = {
  eraIndex: 'Int',
  eraFrom: { type: 'Int', operator: 'greaterThanOrEqualTo', column: 'eraIndex' },
  eraTo: { type: 'Int', operator: 'lessThanOrEqualTo', column: 'eraIndex' },
};

/**
 * @hidden
 */
export type StakingRewardFilters = QueryArgs<
  StakingEvent,
  'stashId' | 'identityId' | 'eraIndex' | 'validatorId'
> &
  EraFilters;

const rewardFilterTypes = { eventId: { type: '[EventIdEnum!]', operator: 'in' } };

/**
 * @hidden
 *
 * Get the staking rewards of a stash or of an Identity, optionally only those of an era or of a
 *   validator's payouts. The chain renamed `Reward` to `Rewarded` in 7.0, and the middleware keeps
 *   each under the name it had
 *
 * @note the era is not indexed, but the stash, the Identity and the validator are, and every read
 *   filters by the stash or the Identity first
 */
export function stakingRewardsQuery(
  filters: StakingRewardFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: StakingEventsOrderBy | StakingEventsOrderBy[]
): QueryOptions<PaginatedQueryArgs<StakingRewardFilters & { eventId: EventIdEnum[] }>> {
  const rewardFilters = { ...filters, eventId: [EventIdEnum.Reward, EventIdEnum.Rewarded] };
  const { args, filter } = createArgsAndFilters(rewardFilters, {
    ...rewardFilterTypes,
    ...eraFilterTypes,
  });

  // `id` is `<block>/<event index>`, zero padded: chronological, and unique
  const ordering = orderByClause(orderBy, [StakingEventsOrderBy.IdDesc]);

  const query = gql`
    query StakingRewardsQuery
      ${args}
     {
      stakingEvents(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          stashId
          identityId
          amount
          eraIndex
          validatorId
          rewardDestinationAccountId
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return {
    query,
    variables: { ...rewardFilters, ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 *
 * What {@link stakingRewardTotalsQuery} returns. The aggregates are not in the generated types
 */
export interface StakingRewardTotalsResponse {
  stakingEvents: {
    totalCount: number;
    aggregates: { sum: { amount: string | null } };
  };
  /**
   * the rewards with both an era and a validator
   */
  attributed: {
    groupedAggregates: {
      keys: [era: string, validator: string];
      sum: { amount: string };
    }[];
  };
}

/**
 * @hidden
 *
 * Add up the staking rewards of a stash or of an Identity, in all and by era and validator
 *
 * @note the middleware rejects a query that groups by a null, so the rewards with no era or validator,
 *   such as those before 7.0, are only in the overall sum
 */
export function stakingRewardTotalsQuery(
  filters: StakingRewardFilters
): QueryOptions<StakingRewardFilters & { eventId: EventIdEnum[] }> {
  const rewardFilters = { ...filters, eventId: [EventIdEnum.Reward, EventIdEnum.Rewarded] };
  const typeMap = { ...rewardFilterTypes, ...eraFilterTypes };
  const { args, filter } = createArgsAndFilters(rewardFilters, typeMap, { paged: false });
  const { filter: attributedFilter } = createArgsAndFilters(rewardFilters, typeMap, {
    clauses: ['and: [{ eraIndex: { isNull: false } }, { validatorId: { isNull: false } }]'],
  });

  const query = gql`
    query StakingRewardTotalsQuery
      ${args}
     {
      stakingEvents(${filter}) {
        totalCount
        aggregates {
          sum {
            amount
          }
        }
      }
      attributed: stakingEvents(${attributedFilter}) {
        groupedAggregates(groupBy: [ERA_INDEX, VALIDATOR_ID]) {
          keys
          sum {
            amount
          }
        }
      }
    }
  `;

  return { query, variables: rewardFilters };
}

/**
 * @hidden
 */
export type SlashFilters = QueryArgs<Slash, 'accountId' | 'validatorId'> & EraFilters;

/**
 * @hidden
 *
 * Get the slashes applied, optionally only those of a stash or for the offences of a validator
 */
export function slashesQuery(
  filters: SlashFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: SlashesOrderBy | SlashesOrderBy[]
): QueryOptions<PaginatedQueryArgs<SlashFilters>> {
  const { args, filter } = createArgsAndFilters({ ...filters }, eraFilterTypes);

  // `id` is `<block>/<event index>`, zero padded: chronological, and unique
  const ordering = orderByClause(orderBy, [SlashesOrderBy.IdDesc]);

  const query = gql`
    query SlashesQuery
      ${args}
     {
      slashes(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          accountId
          validatorId
          eraIndex
          offenceEraIndex
          amount
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return { query, variables: { ...filters, ...getSizeAndOffset(size, start) } };
}

/**
 * @hidden
 *
 * Get the eras of the network
 */
export function erasQuery(
  filters: EraFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: ErasOrderBy | ErasOrderBy[]
): QueryOptions<PaginatedQueryArgs<EraFilters>> {
  const { args, filter } = createArgsAndFilters({ ...filters }, eraFilterTypes);
  // an era has no created event
  const ordering = orderByClause(orderBy, [ErasOrderBy.EraIndexDesc], undefined, 'ERA_INDEX');

  const query = gql`
    query ErasQuery
      ${args}
     {
      eras(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          eraIndex
          validatorPayout
          totalStaked
          validatorCount
          totalPoints
          startEvent {
            ${eventIdentifierFields}
          }
          endEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return { query, variables: { ...filters, ...getSizeAndOffset(size, start) } };
}

/**
 * @hidden
 */
export type ValidatorEraFilters = QueryArgs<ValidatorEra, 'validatorId'> & EraFilters;

/**
 * @hidden
 *
 * Get the validators of a range of eras, optionally only one of them
 */
export function validatorErasQuery(
  filters: ValidatorEraFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: ValidatorErasOrderBy | ValidatorErasOrderBy[]
): QueryOptions<PaginatedQueryArgs<ValidatorEraFilters>> {
  const { args, filter } = createArgsAndFilters({ ...filters }, eraFilterTypes);

  // a validator is in an era once
  const ordering = orderByClause(orderBy, [
    ValidatorErasOrderBy.EraIndexDesc,
    ValidatorErasOrderBy.ValidatorIdDesc,
  ]);

  const query = gql`
    query ValidatorErasQuery
      ${args}
     {
      validatorEras(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          eraIndex
          validatorId
          ownStake
          totalStake
          nominatorCount
          commission
          blocked
          points
        }
      }
    }
  `;

  return { query, variables: { ...filters, ...getSizeAndOffset(size, start) } };
}
