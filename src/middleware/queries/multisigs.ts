import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import {
  MultiSigProposal,
  MultiSigProposalsOrderBy,
  MultiSigProposalVote,
  MultiSigProposalVotesOrderBy,
  MultiSigsOrderBy,
} from '~/middleware/types';
import { MultiSigProposalStatusEnum } from '~/middleware/typesV1';
import { ProposalStatus } from '~/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * Get MultiSig proposal details for a given MultiSig address and portfolio ID
 *
 * @note a proposal is one row, so the read needs no paging
 */
export function multiSigProposalQuery(
  variables: QueryArgs<MultiSigProposal, 'multisigId' | 'proposalId'>
): QueryOptions<QueryArgs<MultiSigProposal, 'multisigId' | 'proposalId'>> {
  const orderBy = `${MultiSigProposalVotesOrderBy.CreatedEventIdAsc}`;

  const query = gql`
    query MultiSigProposalQuery($multisigId: String!, $proposalId: Int!) {
      multiSigProposals(
        filter: { multisigId: { equalTo: $multisigId }, proposalId: { equalTo: $proposalId } }
      ) {
        nodes {
          creatorId
          creatorAccountId
          createdEvent {
            ${eventIdentifierFields}
          }
          votes(orderBy: [${orderBy}]) {
            nodes {
              action
              signer {
                signerType
                signerValue
              }
            }
          }
          updatedEvent {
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
 * Get MultiSig proposal votes for a given proposalId ({multiSigAddress}/{proposalId})
 */
export function multiSigProposalVotesQuery(
  variables: QueryArgs<MultiSigProposalVote, 'proposalId'>
): QueryOptions<QueryArgs<MultiSigProposalVote, 'proposalId'>> {
  // a signer votes once on a proposal and a MultiSig has at most 50 signers, so the votes fit in
  // one middleware page
  const orderBy = `${MultiSigProposalVotesOrderBy.CreatedEventIdAsc}`;

  const query = gql`
    query MultiSigProposalVotesQuery($proposalId: String!) {
      multiSigProposalVotes(
        filter: { proposalId: { equalTo: $proposalId } }
        orderBy: [${orderBy}]
      ) {
        nodes {
          signer {
            signerType
            signerValue
          }
          action
          createdEventId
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
 */
export interface MultiSigProposalsFilters {
  multisigId: string;
  /**
   * only the proposal with this number
   */
  proposalId?: number | undefined;
  /**
   * only the proposals in one of these statuses. None, or an empty list, reads every proposal
   */
  status?: ProposalStatus[] | undefined;
  /**
   * the moment an open proposal's expiry is compared with, to tell `Active` from `Expired`
   */
  now?: Date | undefined;
}

/**
 * @hidden
 *
 * The middleware statuses a closed {@link ProposalStatus} is stored as. `Active` and `Expired` are
 *   both stored `Active`, and told apart by `expiresAt`
 */
const closedProposalStatuses: Partial<Record<ProposalStatus, MultiSigProposalStatusEnum[]>> = {
  [ProposalStatus.Successful]: [MultiSigProposalStatusEnum.Success],
  [ProposalStatus.Failed]: [MultiSigProposalStatusEnum.Failed],
  [ProposalStatus.Rejected]: [MultiSigProposalStatusEnum.Rejected],
  [ProposalStatus.Invalid]: [
    MultiSigProposalStatusEnum.Invalidated,
    MultiSigProposalStatusEnum.Deleted,
  ],
};

/**
 * @hidden
 *
 * The filter for the proposals of one MultiSig in the statuses asked for, and the variables it
 *   adds to the multisig's
 */
function createMultiSigProposalsFilter(filters: MultiSigProposalsFilters): {
  args: string;
  filter: string;
  variables: { proposalId?: number; statuses?: string[]; now?: string };
} {
  const { proposalId, status = [], now = new Date() } = filters;
  const asked = new Set(status);

  const args = ['$multisigId: String!', '$start: Int', '$size: Int'];
  const branches: string[] = [];
  const variables: { proposalId?: number; statuses?: string[]; now?: string } = {};

  const isOpenAsked = asked.has(ProposalStatus.Active);
  const isExpiredAsked = asked.has(ProposalStatus.Expired);

  if (isOpenAsked) {
    branches.push(
      '{ status: { equalTo: "Active" }, or: [{ expiresAt: { isNull: true } }, { expiresAt: { greaterThan: $now } }] }'
    );
  }

  if (isExpiredAsked) {
    branches.push('{ status: { equalTo: "Active" }, expiresAt: { lessThanOrEqualTo: $now } }');
  }

  if (isOpenAsked || isExpiredAsked) {
    args.push('$now: Datetime!');
    // the middleware stores dates in UTC with no zone marker, so `now` is compared the same way
    variables.now = now.toISOString().replace(/Z$/, '');
  }

  const statuses = [...asked].flatMap(value => closedProposalStatuses[value] ?? []);

  if (statuses.length) {
    args.push('$statuses: [String!]!');
    branches.push('{ status: { in: $statuses } }');
    variables.statuses = statuses;
  }

  const statusFilter = branches.length ? `, or: [ ${branches.join(', ')} ]` : '';
  let idFilter = '';

  if (proposalId !== undefined) {
    args.push('$proposalId: Int!');
    idFilter = ', proposalId: { equalTo: $proposalId }';
    variables.proposalId = proposalId;
  }

  return {
    args: `(${args.join()})`,
    filter: `filter: { multisigId: { equalTo: $multisigId }${idFilter}${statusFilter} }`,
    variables,
  };
}

/**
 * @hidden
 *
 * Get MultiSig Proposals history for a given MultiSig address
 */
export function multiSigProposalsQuery(
  filters: MultiSigProposalsFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: MultiSigProposalsOrderBy | MultiSigProposalsOrderBy[]
): QueryOptions<
  PaginatedQueryArgs<{
    multisigId: string;
    proposalId?: number;
    statuses?: string[];
    now?: string;
  }>
> {
  const { multisigId } = filters;
  const { args, filter, variables } = createMultiSigProposalsFilter(filters);

  // `id` embeds an unpadded proposal number; `proposalId` is an Int, and unique per multisig
  const ordering = orderByClause(orderBy, [MultiSigProposalsOrderBy.ProposalIdDesc]);
  // a signer votes once on a proposal and a MultiSig has at most 50 signers, so a proposal's votes
  // fit in the nested page
  const votesOrdering = `${MultiSigProposalVotesOrderBy.CreatedEventIdAsc}`;

  const query = gql`
    query MultiSigProposalsQuery
      ${args}
     {
      multiSigProposals(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        nodes {
          id
          proposalId
          multisigId
          status
          approvalCount
          rejectionCount
          params
          expiresAt
          failureReason
          creatorAccountId
          createdEvent {
            ${eventIdentifierFields}
          }
          updatedEvent {
            ${eventIdentifierFields}
          }
          extrinsic {
            extrinsicIdx
          }
          votes(orderBy: [${votesOrdering}]) {
            nodes {
              action
              signer {
                signerType
                signerValue
              }
              createdEvent {
                ${eventIdentifierFields}
              }
            }
          }
        }
        totalCount
      }
    }
  `;

  return {
    query,
    variables: { multisigId, ...variables, ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 *
 * Get the MultiSigs an Identity created or is the admin of, newest first by default
 */
export function multiSigsQuery(
  filters: { identityId: string },
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: MultiSigsOrderBy | MultiSigsOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ identityId: string }>> {
  const ordering = orderByClause(
    orderBy,
    [MultiSigsOrderBy.IdAsc],
    [MultiSigsOrderBy.CreatedEventIdDesc, MultiSigsOrderBy.IdDesc]
  );

  const query = gql`
    query MultiSigsQuery($identityId: String!, $size: Int, $start: Int) {
      multiSigs(
        filter: {
          or: [
            { creatorId: { equalTo: $identityId } }
            { admins: { some: { adminId: { equalTo: $identityId }, status: { equalTo: Authorized } } } }
          ]
        }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          accountId
          creatorId
          signaturesRequired
          signers(filter: { status: { notEqualTo: Removed } }, orderBy: [CREATED_EVENT_ID_ASC, ID_ASC]) {
            nodes {
              signerType
              signerValue
              status
            }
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
