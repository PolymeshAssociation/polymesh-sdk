import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import { SubsidiesOrderBy } from '~/middleware/types';
import { PaginatedQueryArgs } from '~/types/utils';

type SubsidiesFilters = { payingAccountId: string; isAccepted?: boolean | undefined };

/**
 * @hidden
 *
 * Get the Subsidies an Account pays for or has offered, newest first by default
 */
export function subsidiesQuery(
  filters: SubsidiesFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: SubsidiesOrderBy | SubsidiesOrderBy[]
): QueryOptions<PaginatedQueryArgs<SubsidiesFilters>> {
  const hasAccepted = filters.isAccepted !== undefined;
  const ordering = orderByClause(
    orderBy,
    [SubsidiesOrderBy.IdAsc],
    [SubsidiesOrderBy.CreatedEventIdDesc, SubsidiesOrderBy.IdDesc]
  );

  const query = gql`
    query SubsidiesQuery($payingAccountId: String!, $size: Int, $start: Int${
      hasAccepted ? ', $isAccepted: Boolean!' : ''
    }) {
      subsidies(
        filter: {
          payingAccountId: { equalTo: $payingAccountId }
          isRemoved: { equalTo: false }
          ${hasAccepted ? 'isAccepted: { equalTo: $isAccepted }' : ''}
        }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          beneficiaryAccountId
          payingAccountId
          allowance
          totalDebited
          isAccepted
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return {
    query,
    variables: {
      payingAccountId: filters.payingAccountId,
      ...(hasAccepted && { isAccepted: filters.isAccepted }),
      ...getSizeAndOffset(size, start),
    },
  };
}
