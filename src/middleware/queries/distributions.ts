import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import { Distribution, DistributionPaymentsOrderBy } from '~/middleware/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * Get distribution details for a CAId
 *
 * @note a distribution is one row, so the read needs no paging
 */
export function distributionQuery(
  variables: QueryArgs<Distribution, 'assetId' | 'localId'>
): QueryOptions<QueryArgs<Distribution, 'assetId' | 'localId'>> {
  const query = gql`
    query DistributionQuery($assetId: String!, $localId: Int!) {
      distributions(filter: { assetId: { equalTo: $assetId }, localId: { equalTo: $localId } }) {
        nodes {
          taxes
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
export interface DistributionPaymentFilters {
  distributionId?: string | undefined;
  targetId?: string | undefined;
  /**
   * only the payments of the distributions of this Asset
   */
  assetId?: string | undefined;
  /**
   * only the payments of distributions paid in this Asset
   */
  currencyId?: string | undefined;
}

/**
 * @hidden
 *
 * Get the payments of a distribution, or the payments an Identity received across distributions,
 *   optionally only those of an Asset's distributions or paid in a currency
 */
export function distributionPaymentsQuery(
  filters: DistributionPaymentFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: DistributionPaymentsOrderBy | DistributionPaymentsOrderBy[]
): QueryOptions<PaginatedQueryArgs<DistributionPaymentFilters & { reclaimed: boolean }>> {
  // a reclaim is stored as a payment to the agent who took back what remained, but it pays no holder
  const variables: DistributionPaymentFilters & { reclaimed: boolean } = { reclaimed: false };
  const args = ['$size: Int', '$start: Int', '$reclaimed: Boolean!'];
  const paymentFilters = ['reclaimed: { equalTo: $reclaimed }'];
  const distributionFilters: string[] = [];

  (['distributionId', 'targetId', 'assetId', 'currencyId'] as const).forEach(key => {
    const value = filters[key];
    if (value === undefined) {
      return;
    }

    variables[key] = value;
    args.push(`$${key}: String!`);
    const filter = `${key}: { equalTo: $${key} }`;
    // the Asset and the currency are the distribution's, read through the payment's relation to it
    if (key === 'assetId' || key === 'currencyId') {
      distributionFilters.push(filter);
    } else {
      paymentFilters.push(filter);
    }
  });

  if (distributionFilters.length) {
    paymentFilters.push(`distribution: { ${distributionFilters.join(', ')} }`);
  }

  // `id` is `<block>/<event index>`, zero padded: chronological, and unique
  const ordering = orderByClause(orderBy, [DistributionPaymentsOrderBy.IdAsc]);

  const query = gql`
    query DistributionPaymentQuery(${args.join(', ')}) {
      distributionPayments(
        filter: { ${paymentFilters.join(', ')} }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          targetId
          amount
          amountAfterTax
          tax
          distribution {
            assetId
            localId
            currencyId
            currency {
              ticker
            }
            perShare
            paymentAt
            expiresAt
            portfolioId
            portfolio {
              name
            }
          }
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return {
    query,
    variables: { ...variables, ...getSizeAndOffset(size, start) },
  };
}
