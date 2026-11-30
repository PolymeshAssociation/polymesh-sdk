import { QueryOptions } from '@apollo/client/core';
import gql from 'graphql-tag';

import { eventIdentifierFields } from '~/middleware/queries/common';
import { Portfolio } from '~/middleware/types';
import { QueryArgs } from '~/types/utils';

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
