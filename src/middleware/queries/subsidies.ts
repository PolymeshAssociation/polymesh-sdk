import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  createArgsAndFilters,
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
  const { args, filter } = createArgsAndFilters(
    { ...filters },
    { isAccepted: 'Boolean' },
    { clauses: ['isRemoved: { equalTo: false }'] }
  );
  const ordering = orderByClause(
    orderBy,
    [SubsidiesOrderBy.IdAsc],
    [SubsidiesOrderBy.CreatedEventIdDesc, SubsidiesOrderBy.IdDesc]
  );

  const query = gql`
    query SubsidiesQuery${args} {
      subsidies(
        ${filter}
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
    variables: { ...filters, ...getSizeAndOffset(size, start) },
  };
}
