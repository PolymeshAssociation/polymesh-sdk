import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  createArgsAndFilters,
  getSizeAndOffset,
  orderByClause,
  removeUndefinedValues,
  toOrderByList,
} from '~/middleware/queries/common';
import { EventIdEnum, Extrinsic, ExtrinsicsOrderBy, MovementKind } from '~/middleware/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * Get a transaction by hash
 *
 * @note a hash names one extrinsic, so the read needs no paging
 */
export function extrinsicByHash(
  variables: QueryArgs<Extrinsic, 'extrinsicHash'>
): QueryOptions<QueryArgs<Extrinsic, 'extrinsicHash'>> {
  const query = gql`
    query TransactionByHashQuery($extrinsicHash: String!) {
      extrinsics(filter: { extrinsicHash: { equalTo: $extrinsicHash } }) {
        nodes {
          id
          blockId
          extrinsicIdx
          address
          nonce
          moduleId
          callId
          args
          success
          specVersionId
          extrinsicHash
          block {
            blockId
            hash
            datetime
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
 * Get the fees charged for a transaction
 *
 * @param blockId - zero padded block id, as the middleware stores it
 *
 * @note a runtime before v5.4.0 emitted no event for the transaction fee. The middleware works it out
 *   and files it as a `Fee` entry against the event that closed the extrinsic
 * @note `events` and `polyxEntries` have no index on `extrinsicId`, so each read is narrowed to the
 *   block first: events by `blockId`, entries by `id`, which is `<block>/<event index>/<side>`
 */
export function feesByExtrinsic({
  extrinsicId,
  blockId,
}: {
  extrinsicId: string;
  blockId: string;
}): QueryOptions<{ extrinsicId: string; blockId: string; firstEntry: string; lastEntry: string }> {
  const query = gql`
    query TransactionFeesQuery(
      $extrinsicId: String!
      $blockId: String!
      $firstEntry: String!
      $lastEntry: String!
    ) {
      events(
        filter: {
          blockId: { equalTo: $blockId }
          extrinsicId: { equalTo: $extrinsicId }
          eventId: { in: [${EventIdEnum.TransactionFeePaid}, ${EventIdEnum.FeeCharged}] }
        }
      ) {
        nodes {
          eventId
          args
        }
      }
      polyxEntries(
        filter: {
          id: { greaterThanOrEqualTo: $firstEntry, lessThan: $lastEntry }
          extrinsicId: { equalTo: $extrinsicId }
          kind: { equalTo: ${MovementKind.Fee} }
          eventId: { in: [${EventIdEnum.ExtrinsicSuccess}, ${EventIdEnum.ExtrinsicFailed}] }
        }
      ) {
        nodes {
          amountAbs
        }
      }
    }
  `;

  return {
    query,
    variables: {
      extrinsicId,
      blockId,
      firstEntry: `${blockId}/0000000000`,
      lastEntry: `${blockId}/9999999999`,
    },
  };
}

type ExtrinsicArgs = 'blockId' | 'address' | 'moduleId' | 'callId' | 'success';

/**
 * @hidden
 *
 * Get transactions
 */
export function extrinsicsByArgs(
  filters: QueryArgs<Extrinsic, ExtrinsicArgs>,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: ExtrinsicsOrderBy | ExtrinsicsOrderBy[]
): QueryOptions<PaginatedQueryArgs<QueryArgs<Extrinsic, ExtrinsicArgs>>> {
  const { args, filter } = createArgsAndFilters(filters, {
    moduleId: 'ModuleIdEnum',
    callId: 'CallIdEnum',
    success: 'Int',
  });

  // the indexer exposes no `createdAt` ordering; both map onto block order
  const supplied = toOrderByList(orderBy).map(key => {
    if (key === ExtrinsicsOrderBy.CreatedAtAsc) {
      return ExtrinsicsOrderBy.IdAsc;
    }
    if (key === ExtrinsicsOrderBy.CreatedAtDesc) {
      return ExtrinsicsOrderBy.IdDesc;
    }

    return key;
  });

  // `id` is `<block>/<extrinsic index>`, zero padded: block order, and unique
  const ordering = orderByClause(supplied, [ExtrinsicsOrderBy.IdAsc]);

  const query = gql`
    query TransactionsQuery
      ${args}
     {
      extrinsics(
        ${filter}
        orderBy: [${ordering}]
        first: $size
        offset: $start
      ) {
        totalCount
        nodes {
          blockId
          extrinsicIdx
          address
          nonce
          moduleId
          callId
          args
          success
          specVersionId
          extrinsicHash
          block {
            hash
            datetime
          }
        }
      }
    }
  `;

  return {
    query,
    variables: removeUndefinedValues({ ...filters, ...getSizeAndOffset(size, start) }),
  };
}
