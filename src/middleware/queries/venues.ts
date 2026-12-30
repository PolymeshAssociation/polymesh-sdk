import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import { VenuesOrderBy } from '~/middleware/types';
import { PaginatedQueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * Get the Venues an Identity owns, newest first by default
 */
export function venuesQuery(
  filters: { ownerId: string },
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: VenuesOrderBy | VenuesOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ ownerId: string }>> {
  // a Venue's ID is its number, padded so that it orders as one
  const ordering = orderByClause(orderBy, [VenuesOrderBy.IdAsc], [VenuesOrderBy.IdDesc]);

  const query = gql`
    query VenuesQuery($ownerId: String!, $size: Int, $start: Int) {
      venues(
        filter: { ownerId: { equalTo: $ownerId } }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          id
          ownerId
          type
          details
          signers
          instructions {
            totalCount
          }
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return { query, variables: { ...filters, ...getSizeAndOffset(size, start) } };
}
