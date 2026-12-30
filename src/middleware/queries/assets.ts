import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import {
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
  toOrderByList,
} from '~/middleware/queries/common';
import {
  Asset,
  AssetHolder,
  AssetHoldersOrderBy,
  AssetsOrderBy,
  AssetTransactionsOrderBy,
  EventIdEnum,
  HoldingsOrderBy,
  NftsOrderBy,
} from '~/middleware/types';
import { HolderTransactionDirection } from '~/types';
import { PaginatedQueryArgs, QueryArgs } from '~/types/utils';

/**
 * @hidden
 *
 * Get Asset details for a given ticker
 *
 * @note an Asset is one row, so the read needs no paging
 */
export function assetQuery(
  variables: QueryArgs<Asset, 'id'>
): QueryOptions<QueryArgs<Asset, 'id'>> {
  const query = gql`
    query AssetQuery($id: String!) {
      assets(filter: { id: { equalTo: $id } }) {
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

/**
 * @hidden
 *
 * What is read of an Asset for its summary
 */
export const assetSummaryAttributes = `
  id
  name
  ticker
  type
  isNftCollection
  isDivisible
  isFrozen
  ownerId
  totalSupply
`;

/**
 * @hidden
 *
 * A clause for the Assets with `$search` in their name or ticker
 */
const assetSearchClause =
  'or: [{ name: { includesInsensitive: $search } }, { ticker: { includesInsensitive: $search } }]';

/**
 * @hidden
 *
 * The indexer exposes no `createdAt` ordering; both map onto event order
 */
function assetHoldersOrder(
  orderBy: AssetHoldersOrderBy | AssetHoldersOrderBy[] | undefined
): AssetHoldersOrderBy[] {
  return toOrderByList(orderBy).map(key => {
    if (key === AssetHoldersOrderBy.CreatedAtAsc) {
      return AssetHoldersOrderBy.CreatedEventIdAsc;
    }
    if (key === AssetHoldersOrderBy.CreatedAtDesc) {
      return AssetHoldersOrderBy.CreatedEventIdDesc;
    }

    return key;
  });
}

/**
 * @hidden
 *
 * Get the Assets with a text in their name or ticker, or all of them
 */
export function assetsQuery(
  { search }: { search?: string | undefined },
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetsOrderBy | AssetsOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ search?: string }>> {
  const ordering = orderByClause(
    orderBy,
    [AssetsOrderBy.IdAsc],
    [AssetsOrderBy.NameAsc, AssetsOrderBy.IdAsc]
  );

  const query = gql`
    query AssetsQuery($size: Int, $start: Int${search ? ', $search: String!' : ''}) {
      assets(
        ${search ? `filter: { ${assetSearchClause} }` : ''}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          ${assetSummaryAttributes}
        }
      }
    }
  `;

  return {
    query,
    variables: { ...(search && { search }), ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 *
 * Get everything a DID holds, or has held, fungible Assets and NFT collections alike
 *
 * @param filters.heldNow - only what the DID still holds some of
 * @param filters.search - only the Assets with this text in their name or ticker
 */
export function identityHoldingsQuery(
  {
    identityId,
    heldNow,
    search,
  }: { identityId: string; heldNow?: boolean | undefined; search?: string | undefined },
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetsOrderBy | AssetsOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ identityId: string; search?: string }>> {
  // this reads the Assets and not the holdings, because the middleware keeps a row for each past
  // state of an Asset, and fails when holdings are ordered by a column of theirs
  const ordering = orderByClause(
    orderBy,
    [AssetsOrderBy.IdAsc],
    [AssetsOrderBy.NameAsc, AssetsOrderBy.IdAsc]
  );

  // a holding is kept once created, so leaving out what is no longer held has to happen in the
  // query, or `totalCount` and the cursor describe the unfiltered set
  const heldNowFilter = heldNow
    ? ', or: [{ amount: { greaterThan: "0" } }, { nftCount: { greaterThan: 0 } }]'
    : '';

  const query = gql`
    query IdentityHoldingsQuery($identityId: String!, $size: Int, $start: Int${
      search ? ', $search: String!' : ''
    }) {
      assets(
        filter: {
          holders: { some: { identityId: { equalTo: $identityId }${heldNowFilter} } }
          ${search ? assetSearchClause : ''}
        }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          ${assetSummaryAttributes}
          holders(filter: { identityId: { equalTo: $identityId } }) {
            nodes {
              amount
              nftCount
            }
          }
        }
      }
    }
  `;

  return {
    query,
    variables: { identityId, ...(search && { search }), ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 *
 * Get asset held by a DID
 */
export function assetHoldersQuery(
  filters: QueryArgs<AssetHolder, 'identityId'> & { amount?: string },
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetHoldersOrderBy | AssetHoldersOrderBy[]
): QueryOptions<PaginatedQueryArgs<QueryArgs<AssetHolder, 'identityId'> & { amount?: string }>> {
  // a holding is unique per Asset given the Identity this always filters by
  const ordering = orderByClause(assetHoldersOrder(orderBy), [AssetHoldersOrderBy.AssetIdAsc]);

  // a holding is kept once created, so excluding zero balances has to happen in the query —
  // filtering client side would leave `totalCount` and the cursor describing the unfiltered set
  const hasAmount = filters.amount !== undefined;
  const amountArg = hasAmount ? ', $amount: BigFloat!' : '';
  const amountFilter = hasAmount ? ', amount: { greaterThan: $amount }' : '';

  // the middleware keeps one holding row per Asset and Identity for fungible Assets and NFT
  // collections alike, so the collections have to be left out here
  const query = gql`
    query AssetHoldersQuery($start: Int, $size: Int, $identityId: String!${amountArg}) {
      assetHolders(
        filter: {
          identityId: { equalTo: $identityId }
          asset: { isNftCollection: { equalTo: false } }${amountFilter}
        }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          amount
          asset {
            id
            ticker
          }
        }
      }
    }
  `;

  return {
    query,
    variables: {
      ...filters,
      ...getSizeAndOffset(size, start),
    },
  };
}

/**
 * @hidden
 *
 * Get the NFT collections a DID holds, or has held
 *
 * @param filters.heldNow - only the collections the DID holds at least one NFT of
 */
export function nftHoldersQuery(
  filters: { identityId: string; heldNow?: boolean | undefined },
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetHoldersOrderBy | AssetHoldersOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ identityId: string }>> {
  const { identityId, heldNow } = filters;

  // a holding is unique per Asset given the Identity this always filters by
  const ordering = orderByClause(assetHoldersOrder(orderBy), [AssetHoldersOrderBy.AssetIdAsc]);

  // a holding is kept once created, so excluding collections the Identity no longer holds any of
  // has to happen in the query, or `totalCount` and the cursor describe the unfiltered set
  const heldNowFilter = heldNow ? ', nftCount: { greaterThan: 0 }' : '';

  const query = gql`
    query NftHolderQuery($start: Int, $size: Int, $identityId: String!) {
      assetHolders(
        filter: {
          identityId: { equalTo: $identityId }
          asset: { isNftCollection: { equalTo: true } }${heldNowFilter}
        }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          asset {
            id
            ticker
          }
          nftCount
        }
      }
    }
  `;

  return {
    query,
    variables: { identityId, ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 *
 * Get the NFTs a DID holds in a collection
 */
export function heldNftsQuery(
  filters: { identityId: string; assetId: string },
  size?: BigNumber,
  start?: BigNumber
): QueryOptions<PaginatedQueryArgs<{ identityId: string; assetId: string }>> {
  // `nftId` is unique within the collection this always filters by
  const query = gql`
    query NftHolderNftsQuery($start: Int, $size: Int, $identityId: String!, $assetId: String!) {
      nfts(
        filter: {
          assetId: { equalTo: $assetId }
          holding: { identityId: { equalTo: $identityId } }
        }
        first: $size
        offset: $start
        orderBy: [${NftsOrderBy.NftIdAsc}]
      ) {
        totalCount
        nodes {
          nftId
        }
      }
    }
  `;

  return {
    query,
    variables: { ...filters, ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 */
export interface AssetTransactionFilters {
  assetId?: string | undefined;
  /**
   * a holder on either side, by the middleware column it is stored under
   */
  holder?: { portfolioId: string } | { accountId: string } | undefined;
  /**
   * an Identity on either side
   */
  identityId?: string | undefined;
  /**
   * only the transactions whose event was emitted by an extrinsic this Account signed. The
   *   transaction's own `address` column is not the signer
   */
  signer?: string | undefined;
  /**
   * only the transactions of NFT collections when true, only those of fungible Assets when false
   */
  nonFungible?: boolean | undefined;
  /**
   * only the transfers between two sides of one Identity when true, and only the others, issuances
   *   and redemptions included, when false
   */
  isInternalTransfer?: boolean | undefined;
  /**
   * only the transactions an instruction executed when true, and only the others when false
   */
  hasInstruction?: boolean | undefined;
  /**
   * only what `holder` and `identityId` received, or only what they sent
   */
  direction?: HolderTransactionDirection | undefined;
  /**
   * only the transactions made with one of these events. None, or an empty list, reads every one
   */
  eventIds?: EventIdEnum[] | undefined;
}

/**
 * @hidden
 *
 * The clause for the transactions with `$variable` in `column` of either side, or of one side only.
 *   With a direction, a transfer from the holder to itself is neither. An issuance or a redemption
 *   has one side only, and the column of the other is null: `distinctFrom` keeps it
 */
function transactionSideFilter(
  column: 'PortfolioId' | 'AccountId' | 'IdentityId',
  variable: string,
  direction?: HolderTransactionDirection
): string {
  if (!direction) {
    return `{ or: [{ from${column}: { equalTo: ${variable} } }, { to${column}: { equalTo: ${variable} } }] }`;
  }

  const [side, other] =
    direction === HolderTransactionDirection.In ? ['to', 'from'] : ['from', 'to'];

  return `{ ${side}${column}: { equalTo: ${variable} }, ${other}${column}: { distinctFrom: ${variable} } }`;
}

/**
 * @hidden
 *
 * Get asset transactions, optionally only those of an Asset, with a given holder or Identity on
 *   either side, from an extrinsic a given Account signed, of one kind of Asset, internal or not,
 *   or made by an instruction or not
 */
export function assetTransactionQuery(
  {
    assetId,
    holder,
    identityId,
    signer,
    nonFungible,
    isInternalTransfer,
    hasInstruction,
    direction,
    eventIds,
  }: AssetTransactionFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetTransactionsOrderBy | AssetTransactionsOrderBy[]
): QueryOptions<PaginatedQueryArgs<Record<string, unknown>>> {
  const args = ['$size: Int', '$start: Int'];
  const variables: Record<string, unknown> = {};
  const filters: string[] = [];
  const sideFilters: string[] = [];

  if (assetId) {
    args.push('$assetId: String!');
    variables.assetId = assetId;
    filters.push('assetId: { equalTo: $assetId }');
  }

  if (signer) {
    args.push('$signer: String!');
    variables.signer = signer;
    filters.push('createdEvent: { extrinsic: { address: { equalTo: $signer } } }');
  }

  if (nonFungible !== undefined) {
    args.push('$nonFungible: Boolean!');
    variables.nonFungible = nonFungible;
    filters.push('asset: { isNftCollection: { equalTo: $nonFungible } }');
  }

  // an issuance or a redemption has one side only, and its column is null: `distinctFrom` keeps it
  if (isInternalTransfer !== undefined) {
    filters.push(
      `isInternalTransfer: { ${isInternalTransfer ? 'equalTo' : 'distinctFrom'}: true }`
    );
  }

  if (hasInstruction !== undefined) {
    filters.push(`instructionId: { isNull: ${!hasInstruction} }`);
  }

  if (eventIds?.length) {
    args.push('$eventIds: [EventIdEnum!]!');
    variables.eventIds = eventIds;
    filters.push('eventId: { in: $eventIds }');
  }

  if (holder) {
    args.push('$holder: String!');

    if ('portfolioId' in holder) {
      variables.holder = holder.portfolioId;
      sideFilters.push(transactionSideFilter('PortfolioId', '$holder', direction));
    } else {
      variables.holder = holder.accountId;
      sideFilters.push(transactionSideFilter('AccountId', '$holder', direction));
    }
  }

  if (identityId) {
    args.push('$identityId: String!');
    variables.identityId = identityId;
    sideFilters.push(transactionSideFilter('IdentityId', '$identityId', direction));
  }

  // a side condition can be an `or`, and an input object can name `or` only once
  if (sideFilters.length) {
    filters.push(`and: [${sideFilters.join(', ')}]`);
  }

  // `id` is `<block>/<event index>`, zero padded: block order, and unique
  const ordering = orderByClause(orderBy, [AssetTransactionsOrderBy.IdAsc]);

  const query = gql`
    query AssetTransactionQuery(${args.join(', ')}) {
      assetTransactions(
        filter: { ${filters.join(', ')} }
        first: $size
        offset: $start
        orderBy:  [${ordering}]
      ) {
        totalCount
        nodes {
          asset {
            id
            ticker
            name
            isNftCollection
          }
          amount
          nftIds
          fromPortfolioId
          fromPortfolio {
            name
          }
          fromAccountId
          fromIdentityId
          toPortfolioId
          toPortfolio {
            name
          }
          toAccountId
          toIdentityId
          isInternalTransfer
          memo
          eventId
          fundingRound
          instructionId
          instructionMemo
          createdEvent {
            ${eventIdentifierFields}
            extrinsicIdx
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

/**
 * @hidden
 *
 * Get the Identities holding NFTs of a collection
 */
export function nftCollectionHolders(
  assetId: string,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetHoldersOrderBy | AssetHoldersOrderBy[]
): QueryOptions<PaginatedQueryArgs<QueryArgs<AssetHolder, 'assetId'>>> {
  // a holder appears once per collection, which this always filters by
  const ordering = orderByClause(orderBy, [AssetHoldersOrderBy.IdentityIdDesc]);

  const query = gql`
    query NftCollectionHolders($assetId: String!, $size: Int, $start: Int) {
      assetHolders(
        first: $size
        offset: $start
        filter: { assetId: { equalTo: $assetId }, nftCount: { greaterThan: 0 } }
        orderBy: [${ordering}]
      ) {
        nodes {
          identityId
          nftCount
        }
        totalCount
      }
    }
  `;

  return {
    query,
    variables: { ...getSizeAndOffset(size, start), assetId },
  };
}

/**
 * @hidden
 *
 * Get the portfolios and Accounts that hold an Asset, each with its balance, how many NFTs it has and
 *   its frozen part
 *
 * @param filters.identityId - only the portfolios and Accounts of this DID
 * @param filters.frozenOnly - only those that are frozen, outright or in part
 */
export function holdingsQuery(
  filters: {
    assetId: string;
    identityId?: string | undefined;
    frozenOnly?: boolean | undefined;
  },
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: HoldingsOrderBy | HoldingsOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ assetId: string; identityId?: string }>> {
  const { assetId, identityId, frozenOnly } = filters;

  // `id` is `<asset id>/<portfolio id or address>`, unique per holder of the Asset. The default
  // breaks ties in the direction of its first key, as an explicit `AmountDesc` does
  const ordering = orderByClause(
    orderBy,
    [HoldingsOrderBy.IdAsc],
    [HoldingsOrderBy.AmountDesc, HoldingsOrderBy.IdDesc]
  );

  // a holding row is kept once its holder has sent everything, so a holder that holds nothing, has
  // nothing frozen and is not frozen outright is left out here, where `totalCount` still describes
  // the page's set
  const query = gql`
    query HoldingsQuery($assetId: String!, $size: Int, $start: Int${
      identityId ? ', $identityId: String!' : ''
    }) {
      holdings(
        filter: {
          assetId: { equalTo: $assetId }
          ${identityId ? 'identityId: { equalTo: $identityId }' : ''}
          or: [
            ${
              frozenOnly
                ? ''
                : `
            { amount: { greaterThan: "0" } }
            { nftCount: { greaterThan: 0 } }`
            }
            { frozen: { greaterThan: "0" } }
            { frozenSince: { isNull: false } }
          ]
        }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          holderKind
          portfolioId
          accountId
          identityId
          amount
          nftCount
          frozen
          frozenSince
        }
      }
    }
  `;

  return {
    query,
    variables: { assetId, ...(identityId && { identityId }), ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 *
 * Get the Identities holding a fungible Asset, with the total each holds
 */
export function fungibleHoldersQuery(
  assetId: string,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: AssetHoldersOrderBy | AssetHoldersOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ assetId: string }>> {
  // an Identity appears once per Asset, which this always filters by
  const ordering = orderByClause(
    orderBy,
    [AssetHoldersOrderBy.IdentityIdAsc],
    [AssetHoldersOrderBy.AmountDesc, AssetHoldersOrderBy.IdentityIdDesc]
  );

  const query = gql`
    query FungibleHoldersQuery($assetId: String!, $size: Int, $start: Int) {
      assetHolders(
        filter: { assetId: { equalTo: $assetId }, amount: { greaterThan: "0" } }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          identityId
          amount
        }
      }
    }
  `;

  return { query, variables: { assetId, ...getSizeAndOffset(size, start) } };
}

/**
 * @hidden
 *
 * Get the NFTs of a collection that have not been redeemed, with what holds each
 *
 * @param filters.identityId - only the NFTs of this DID's portfolios and Accounts
 * @param filters.portfolioId - only the NFTs in this portfolio
 * @param filters.accountId - only the NFTs in this Account
 */
export function collectionNftsQuery(
  filters: { assetId: string; identityId?: string; portfolioId?: string; accountId?: string },
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: NftsOrderBy | NftsOrderBy[]
): QueryOptions<PaginatedQueryArgs<{ assetId: string }>> {
  // `nftId` is unique within the collection this always filters by
  const ordering = orderByClause(orderBy, [NftsOrderBy.NftIdAsc]);

  const holderKeys = (['identityId', 'portfolioId', 'accountId'] as const).filter(
    key => filters[key]
  );
  const holderArgs = holderKeys.map(key => `, $${key}: String!`).join('');
  const holderFilter = holderKeys.map(key => `${key}: { equalTo: $${key} }`).join(', ');

  const query = gql`
    query CollectionNftsQuery($assetId: String!, $size: Int, $start: Int${holderArgs}) {
      nfts(
        filter: {
          assetId: { equalTo: $assetId }
          burnedEventId: { isNull: true }
          ${holderKeys.length ? `holding: { ${holderFilter} }` : ''}
        }
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          nftId
          holding {
            holderKind
            portfolioId
            accountId
            identityId
            amount
            frozen
            frozenSince
          }
        }
      }
    }
  `;

  return { query, variables: { ...filters, ...getSizeAndOffset(size, start) } };
}
