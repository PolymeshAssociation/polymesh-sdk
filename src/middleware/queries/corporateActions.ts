import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import { assetSummaryAttributes } from '~/middleware/queries/assets';
import {
  createArgsAndFilters,
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import { CorporateActionKind, CorporateActionsOrderBy } from '~/middleware/types';
import { PaginatedQueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * What is read of a Corporate Action to build its entity
 */
const corporateActionAttributes = `
  assetId
  localId
  kind
  declarationDate
  details
  targetIdentities
  targetTreatment
  defaultWithholdingTax
  didWithholdingTax
`;

/**
 * @hidden
 */
export interface CorporateActionFilters {
  assetId: string;
  kind?: CorporateActionKind | undefined;
}

/**
 * @hidden
 *
 * Get the Corporate Actions of an Asset that have not been removed, with whether each has a Ballot
 *   or a Dividend Distribution
 */
export function corporateActionsQuery(
  { assetId, kind }: CorporateActionFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: CorporateActionsOrderBy | CorporateActionsOrderBy[]
): QueryOptions<PaginatedQueryArgs<CorporateActionFilters & { isRemoved: boolean }>> {
  const variables = { assetId, isRemoved: false, ...(kind && { kind }) };
  const { args, filter } = createArgsAndFilters(variables, {
    isRemoved: 'Boolean',
    kind: 'CorporateActionKind',
  });
  const ordering = orderByClause(
    orderBy,
    [CorporateActionsOrderBy.LocalIdDesc],
    [CorporateActionsOrderBy.LocalIdDesc]
  );

  const query = gql`
    query CorporateActionsQuery
      ${args}
      {
      corporateActions(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          ${corporateActionAttributes}
          recordDate
          corporateBallots(filter: { isRemoved: { equalTo: false } }) {
            totalCount
          }
          distributions {
            totalCount
          }
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return { query, variables: { ...variables, ...getSizeAndOffset(size, start) } };
}

/**
 * @hidden
 *
 * Get the Ballots that are open at a time, for the Assets an Identity holds or has held, and that it
 *   has not voted in unless `includeVoted` is set. The Ballot that closes first comes first
 *
 * @note an Identity votes with its balance at the record date, so it can still vote after it has
 *   transferred everything
 */
export function openBallotsQuery(
  {
    identityId,
    now,
    includeVoted,
  }: { identityId: string; now: string; includeVoted?: boolean | undefined },
  size?: BigNumber,
  start?: BigNumber
): QueryOptions<PaginatedQueryArgs<{ identityId: string; now: string }>> {
  const votedFilter = includeVoted ? '' : 'votes: { none: { voterId: { equalTo: $identityId } } }';

  const query = gql`
    query OpenBallotsQuery($identityId: String!, $now: Datetime!, $size: Int, $start: Int) {
      corporateBallots(
        filter: {
          isRemoved: { equalTo: false }
          startDate: { lessThanOrEqualTo: $now }
          endDate: { greaterThan: $now }
          asset: { holders: { some: { identityId: { equalTo: $identityId } } } }
          ${votedFilter}
        }
        first: $size
        offset: $start
        orderBy: [END_DATE_ASC, ID_ASC]
      ) {
        totalCount
        nodes {
          startDate
          endDate
          meta
          rcv
          asset {
            ${assetSummaryAttributes}
          }
          corporateAction {
            ${corporateActionAttributes}
          }
          votes(filter: { voterId: { equalTo: $identityId } }) {
            totalCount
          }
        }
      }
    }
  `;

  return { query, variables: { identityId, now, ...getSizeAndOffset(size, start) } };
}
