import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  createArgsAndFilters,
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import { EventIdEnum, StakingEvent, StakingEventsOrderBy } from '~/middleware/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

/**
 * @hidden
 */
export type StakingRewardFilters = QueryArgs<
  StakingEvent,
  'stashId' | 'identityId' | 'eraIndex' | 'validatorId'
>;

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
    eventId: { type: '[EventIdEnum!]', operator: 'in' },
    eraIndex: 'Int',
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
