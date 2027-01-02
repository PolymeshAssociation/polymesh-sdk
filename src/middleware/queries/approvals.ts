import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import { NftApprovalsOrderBy } from '~/middleware/types';
import { PaginatedQueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * Get the NFTs an Account has approved another to transfer
 */
export function nftApprovalsQuery(
  ownerId: string,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: NftApprovalsOrderBy | NftApprovalsOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ ownerId: string }>> {
  // `id` is `<asset id>/<nft id>`, and an NFT has at most one approval
  const ordering = orderByClause(
    orderBy,
    [NftApprovalsOrderBy.IdAsc],
    [NftApprovalsOrderBy.UpdatedEventIdDesc, NftApprovalsOrderBy.IdDesc]
  );

  const query = gql`
    query NftApprovalsQuery($ownerId: String!, $size: Int, $start: Int) {
      nftApprovals(
        filter: { ownerId: { equalTo: $ownerId } }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          id
          assetId
          spenderId
          updatedEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return { query, variables: { ownerId, ...getSizeAndOffset(size, start) } };
}

const allowanceFilter =
  'filter: { spenderId: { equalTo: $spenderId }, amount: { greaterThan: "0" } }';
const nftFilter = 'filter: { spenderId: { equalTo: $spenderId } }';
const operatorFilter = 'filter: { operatorId: { equalTo: $spenderId } }';

/**
 * @hidden
 *
 * Count what an Account has been approved to transfer, by kind of approval
 */
export function receivedApprovalCountsQuery(
  spenderId: string
): QueryOptions<{ spenderId: string }> {
  const query = gql`
    query ReceivedApprovalCountsQuery($spenderId: String!) {
      assetAllowances(${allowanceFilter}) {
        totalCount
      }
      nftApprovals(${nftFilter}) {
        totalCount
      }
      nftOperatorApprovals(${operatorFilter}) {
        totalCount
      }
    }
  `;

  return { query, variables: { spenderId } };
}

export interface ReceivedApprovalsArgs {
  spenderId: string;
  allowanceSize: number;
  allowanceStart: number;
  nftSize: number;
  nftStart: number;
  operatorSize: number;
  operatorStart: number;
}

/**
 * @hidden
 *
 * Get what an Account has been approved to transfer, a slice of each kind of approval
 */
export function receivedApprovalsQuery(
  variables: ReceivedApprovalsArgs
): QueryOptions<ReceivedApprovalsArgs> {
  const query = gql`
    query ReceivedApprovalsQuery(
      $spenderId: String!
      $allowanceSize: Int!
      $allowanceStart: Int!
      $nftSize: Int!
      $nftStart: Int!
      $operatorSize: Int!
      $operatorStart: Int!
    ) {
      assetAllowances(
        ${allowanceFilter}
        first: $allowanceSize
        offset: $allowanceStart
        orderBy: [APPROVED_EVENT_ID_DESC, ID_DESC]
      ) {
        nodes {
          assetId
          ownerId
          amount
          totalSpent
          approvedEvent {
            ${eventIdentifierFields}
          }
        }
      }
      nftApprovals(
        ${nftFilter}
        first: $nftSize
        offset: $nftStart
        orderBy: [UPDATED_EVENT_ID_DESC, ID_DESC]
      ) {
        nodes {
          id
          assetId
          ownerId
          updatedEvent {
            ${eventIdentifierFields}
          }
        }
      }
      nftOperatorApprovals(
        ${operatorFilter}
        first: $operatorSize
        offset: $operatorStart
        orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]
      ) {
        nodes {
          assetId
          ownerId
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return { query, variables };
}
