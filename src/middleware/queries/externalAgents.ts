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
  AssetAgent,
  AssetAgentAction,
  AssetAgentActionsOrderBy,
  AssetAgentHistoriesOrderBy,
  AssetAgentHistory,
} from '~/middleware/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * Get the event in which an Identity became an agent of an Asset
 *
 * @note an Identity is an agent of an Asset once, so this is one row, so the read needs no paging
 */
export function assetAgentQuery(
  variables: Required<QueryArgs<AssetAgent, 'assetId' | 'identityId'>>
): QueryOptions<QueryArgs<AssetAgent, 'assetId' | 'identityId'>> {
  const query = gql`
    query AssetAgentQuery($assetId: String!, $identityId: String!) {
      assetAgents(
        filter: { assetId: { equalTo: $assetId }, identityId: { equalTo: $identityId } }
      ) {
        nodes {
          identityId
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return {
    query,
    variables,
  };
}

/**
 * @hidden
 *
 * Get the agent history of an Asset, newest first unless ordered otherwise
 */
export function assetAgentHistoryQuery(
  variables: QueryArgs<AssetAgentHistory, 'assetId'>,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetAgentHistoriesOrderBy | AssetAgentHistoriesOrderBy[]
): QueryOptions<PaginatedQueryArgs<QueryArgs<AssetAgentHistory, 'assetId'>>> {
  // one event can change several agents. `id` is `<block>/<event index>/<did>`, zero padded, so it
  // breaks the tie and keeps the order total
  const ordering = orderByClause(
    orderBy,
    [AssetAgentHistoriesOrderBy.IdDesc],
    [AssetAgentHistoriesOrderBy.CreatedEventIdDesc, AssetAgentHistoriesOrderBy.IdDesc]
  );

  const query = gql`
    query AssetAgentHistoryQuery($assetId: String!, $size: Int, $start: Int) {
      assetAgentHistories(
        filter: { assetId: { equalTo: $assetId } }
        orderBy: [${ordering}]
        first: $size
        offset: $start
      ) {
        totalCount
        nodes {
          identityId
          type
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return {
    query,
    variables: { ...variables, ...getSizeAndOffset(size, start) },
  };
}

type AssetAgentActionArgs = 'assetId' | 'callerId' | 'palletName' | 'eventId';

/**
 * @hidden
 *
 * Get list of Events triggered by actions (from the set of actions that can only be performed by external agents) that have been performed on a specific Asset
 */
export function assetAgentActionsQuery(
  filters: QueryArgs<AssetAgentAction, AssetAgentActionArgs>,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetAgentActionsOrderBy | AssetAgentActionsOrderBy[]
): QueryOptions<PaginatedQueryArgs<QueryArgs<AssetAgentAction, AssetAgentActionArgs>>> {
  const { args, filter } = createArgsAndFilters(filters, { eventId: 'EventIdEnum' });

  // `createdEventId` is `<block>/<event index>`, zero padded: block order, and unique
  const ordering = orderByClause(orderBy, [AssetAgentActionsOrderBy.CreatedEventIdDesc]);

  const query = gql`
    query AssetAgentActionsQuery
      ${args}
     {
      assetAgentActions(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          callerId
          palletName
          eventId
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return {
    query,
    variables: { ...filters, ...getSizeAndOffset(size, start) },
  };
}
