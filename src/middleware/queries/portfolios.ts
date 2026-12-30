import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
  removeUndefinedValues,
} from '~/middleware/queries/common';
import { Portfolio, PortfoliosOrderBy } from '~/middleware/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * Get portfolio details for a given DID and portfolio number
 *
 * @note a portfolio is one row, so the read needs no paging
 */
export function portfolioQuery(
  variables: QueryArgs<Portfolio, 'identityId' | 'number'>
): QueryOptions<QueryArgs<Portfolio, 'identityId' | 'number'>> {
  const query = gql`
    query PortfolioQuery($identityId: String!, $number: Int!) {
      portfolios(filter: { identityId: { equalTo: $identityId }, number: { equalTo: $number } }) {
        nodes {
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

type PortfoliosFilters = {
  identityId?: string | undefined;
  custodianId?: string | undefined;
  search?: string | undefined;
};

/**
 * @hidden
 *
 * Get the Portfolios an Identity owns, or those it has custody of, that have not been deleted
 *
 * @note a Portfolio in the custody of its owner has no `custodianId`
 */
export function portfoliosQuery(
  filters: PortfoliosFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: PortfoliosOrderBy | PortfoliosOrderBy[]
): QueryOptions<PaginatedQueryArgs<PortfoliosFilters>> {
  const { identityId, custodianId, search } = filters;

  const args = ['$size: Int', '$start: Int'];
  const clauses = ['deletedAt: { isNull: true }'];

  if (identityId) {
    args.push('$identityId: String!');
    clauses.push('identityId: { equalTo: $identityId }');
  }
  if (custodianId) {
    args.push('$custodianId: String!');
    clauses.push('custodianId: { equalTo: $custodianId }');
  }
  if (search) {
    args.push('$search: String!');
    clauses.push('name: { includesInsensitive: $search }');
  }

  const unique = [PortfoliosOrderBy.IdentityIdAsc, PortfoliosOrderBy.NumberAsc];
  const ordering = orderByClause(orderBy, unique);

  const query = gql`
    query PortfoliosQuery(${args.join(', ')}) {
      portfolios(
        filter: { ${clauses.join(', ')} }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          identityId
          number
          name
          custodianId
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return {
    query,
    variables: removeUndefinedValues({
      identityId,
      custodianId,
      ...(search && { search }),
      ...getSizeAndOffset(size, start),
    }),
  };
}
