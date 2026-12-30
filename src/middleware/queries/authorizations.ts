import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  getSizeAndOffset,
  orderByClause,
  removeUndefinedValues,
} from '~/middleware/queries/common';
import { Authorization, AuthorizationsOrderBy, AuthTypeEnum } from '~/middleware/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

export type AuthorizationArgs = 'fromId' | 'type' | 'status' | 'toId' | 'toAccountId' | 'expiry';

/**
 *  @hidden
 */
function createAuthorizationFilters(variables: QueryArgs<Authorization, AuthorizationArgs>): {
  args: string;
  filter: string;
  variables: QueryArgs<Authorization, AuthorizationArgs>;
} {
  const args = ['$size: Int, $start: Int'];
  const filters = [];
  const { fromId, toId, toAccountId, status, type } = variables;
  if (fromId?.length) {
    args.push('$fromId: String!');
    filters.push('fromId: { equalTo: $fromId }');
  }
  if (toId?.length) {
    args.push('$toId: String!');
    filters.push('toId: { equalTo: $toId }');
  }
  if (toAccountId?.length) {
    args.push('$toAccountId: String!');
    filters.push('toAccountId: { equalTo: $toAccountId }');
  }
  if (type) {
    args.push('$type: AuthTypeEnum!');
    filters.push('type: { equalTo: $type }');
  }
  if (status) {
    args.push('$status: AuthorizationStatusEnum!');
    filters.push('status: { equalTo: $status }');
  }
  return {
    args: `(${args.join()})`,
    filter: filters.length ? `filter: { ${filters.join()} }` : '',
    variables,
  };
}

/**
 * @hidden
 *
 * Get all authorizations with specified filters
 */
export function authorizationsQuery(
  filters: QueryArgs<Authorization, AuthorizationArgs>,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AuthorizationsOrderBy | AuthorizationsOrderBy[]
): QueryOptions<PaginatedQueryArgs<QueryArgs<Authorization, AuthorizationArgs>>> {
  const { args, filter } = createAuthorizationFilters(filters);

  // `createdEventId` is the composite of block and event index, and unique
  const ordering = orderByClause(orderBy, [AuthorizationsOrderBy.CreatedEventIdAsc]);

  const query = gql`
    query AuthorizationsQuery
      ${args}
      {
      authorizations(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          id
          type
          fromId
          toId
          toAccountId
          data
          expiry
          status
          createdEventId
          updatedEventId
        }
      }
    }
  `;

  return {
    query,
    variables: removeUndefinedValues({ ...filters, ...getSizeAndOffset(size, start) }),
  };
}

type ReceivedAuthorizationsVariables = {
  dids?: string[] | undefined;
  addresses?: string[] | undefined;
  type?: AuthTypeEnum | undefined;
  now?: string | undefined;
};

/**
 * @hidden
 *
 * Get the authorizations any of several Identities and Accounts can still act on, newest first by
 *   default
 *
 * @param filters.now - leaves out those that expired by this time. The middleware keeps an expired
 *   authorization as pending, since the chain emits nothing when it expires
 */
export function receivedAuthorizationsQuery(
  filters: ReceivedAuthorizationsVariables,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AuthorizationsOrderBy | AuthorizationsOrderBy[]
): QueryOptions<PaginatedQueryArgs<ReceivedAuthorizationsVariables>> {
  const { dids, addresses, type, now } = filters;

  const args = ['$size: Int', '$start: Int'];
  const targets: string[] = [];
  const clauses = ['{ status: { equalTo: Pending } }'];

  if (dids?.length) {
    args.push('$dids: [String!]!');
    targets.push('{ toId: { in: $dids } }');
  }
  if (addresses?.length) {
    args.push('$addresses: [String!]!');
    targets.push('{ toAccountId: { in: $addresses } }');
  }
  if (type) {
    args.push('$type: AuthTypeEnum!');
    clauses.push('{ type: { equalTo: $type } }');
  }
  if (now) {
    args.push('$now: Datetime!');
    clauses.push('{ or: [{ expiry: { isNull: true } }, { expiry: { greaterThan: $now } }] }');
  }

  const ordering = orderByClause(
    orderBy,
    [AuthorizationsOrderBy.CreatedEventIdAsc],
    [AuthorizationsOrderBy.CreatedEventIdDesc]
  );

  const query = gql`
    query ReceivedAuthorizationsQuery(${args.join(', ')}) {
      authorizations(
        filter: { and: [{ or: [${targets.join(', ')}] }, ${clauses.join(', ')}] }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          id
          type
          fromId
          toId
          toAccountId
          data
          expiry
        }
      }
    }
  `;

  return {
    query,
    variables: removeUndefinedValues({
      dids: dids?.length ? dids : undefined,
      addresses: addresses?.length ? addresses : undefined,
      type,
      now,
      ...getSizeAndOffset(size, start),
    }),
  };
}
