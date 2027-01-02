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
 *
 * @param filters.isAccepted - only those in force, or only those with an offer still to be accepted. A
 *   further offer made while a Subsidy is in force is kept on its row, which both then match
 */
export function subsidiesQuery(
  { payingAccountId, isAccepted }: SubsidiesFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: SubsidiesOrderBy | SubsidiesOrderBy[]
): QueryOptions<PaginatedQueryArgs<Pick<SubsidiesFilters, 'payingAccountId'>>> {
  const clauses = ['isRemoved: { equalTo: false }'];

  if (isAccepted) {
    clauses.push('isAccepted: { equalTo: true }');
  } else if (isAccepted === false) {
    clauses.push(
      'or: [{ isAccepted: { equalTo: false } }, { pendingAllowance: { isNull: false } }]'
    );
  }

  const { args, filter } = createArgsAndFilters({ payingAccountId }, {}, { clauses });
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
          pendingAllowance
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
    variables: { payingAccountId, ...getSizeAndOffset(size, start) },
  };
}
