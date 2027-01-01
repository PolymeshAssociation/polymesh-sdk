import BigNumber from 'bignumber.js';

import { Identity, Namespace } from '~/internal';
import { holdingsQuery, nftCollectionHolders } from '~/middleware/queries/assets';
import { AssetHoldersOrderBy, HoldingsOrderBy, Query } from '~/middleware/types';
import {
  AssetHolderLike,
  CollectionHolding,
  IdentityHeldNfts,
  MiddlewarePaginationOptions,
  NftCollection,
  NftHolderFreezeStatus,
  ResultSet,
} from '~/types';
import { Ensured } from '~/types/utils';
import { middlewareHoldingToAssetHolding } from '~/utils/conversion';
import { calculateNextKey, getAssetIdForMiddleware, getHolderFreezeStatus } from '~/utils/internal';

/**
 * Handles all NFT Holders related functionality
 */
export class AssetHolders extends Namespace<NftCollection> {
  /**
   * Retrieve the Identities holding NFTs of this collection, with how many each holds
   *
   * @param opts.orderBy - how to order the results. `AssetHoldersOrderBy.NftCountDesc` puts the
   *   largest holder first. Defaults to the order of the Identities' DIDs, descending
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note `identity.getHeldNftsOfCollection` lists the NFTs a holder holds
   */
  public async get(
    opts: MiddlewarePaginationOptions & {
      orderBy?: AssetHoldersOrderBy | AssetHoldersOrderBy[];
    }
  ): Promise<ResultSet<IdentityHeldNfts>> {
    const {
      context,
      parent: { id: assetId },
    } = this;

    const { size, start, orderBy } = opts;

    const middlewareAssetId = await getAssetIdForMiddleware(assetId, context);

    const {
      data: {
        assetHolders: { totalCount, nodes },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetHolders'>>(
      nftCollectionHolders(middlewareAssetId, size, start, orderBy)
    );

    const data = nodes.map(({ identityId, nftCount }) => ({
      identity: new Identity({ did: identityId }, context),
      nftCount: new BigNumber(nftCount),
    }));

    const next = calculateNextKey(new BigNumber(totalCount), nodes.length, start);

    return {
      data,
      count: new BigNumber(totalCount),
      next,
    };
  }

  /**
   * Retrieve, a page at a time, each portfolio and Account that holds NFTs of this collection, with
   *   how many it holds. `get` gives each Identity's total instead
   *
   * @param opts.orderBy - how to order the results. Defaults to the largest holder first. The
   *   read's own unique key is appended to whatever is passed, so paging cannot repeat or skip a row
   * @param opts.frozenOnly - only the holders that are frozen
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note a holder that holds nothing is left out, unless it is frozen
   */
  public async getHoldings(
    opts: MiddlewarePaginationOptions & {
      orderBy?: HoldingsOrderBy | HoldingsOrderBy[];
      frozenOnly?: boolean;
    } = {}
  ): Promise<ResultSet<CollectionHolding>> {
    const { context, parent } = this;
    const { size, start, orderBy = HoldingsOrderBy.NftCountDesc, frozenOnly } = opts;

    const assetId = await getAssetIdForMiddleware(parent, context);

    const {
      data: {
        holdings: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'holdings'>>(
      holdingsQuery({ assetId, frozenOnly }, size, start, orderBy)
    );

    const data = nodes.map(node => {
      const { holder, identity, frozenSince } = middlewareHoldingToAssetHolding(node, context);

      return { holder, identity, frozenSince, nftCount: new BigNumber(node.nftCount) };
    });

    const count = new BigNumber(totalCount);

    return { data, next: calculateNextKey(count, data.length, start), count };
  }

  /**
   * Retrieve whether an Asset agent has frozen one holder of this collection, in which case it
   *   cannot send any of the collection's NFTs
   *
   * @param args.holder - an Account or a Portfolio. Freezing applies to the holder given, not to
   *   its Identity: freezing one of an Identity's Accounts leaves its other Accounts and its
   *   Portfolios free
   *
   * @note always reports an unfrozen holder before Polymesh 8.1.1, which cannot freeze one
   */
  public async getFreezeStatus(args: { holder: AssetHolderLike }): Promise<NftHolderFreezeStatus> {
    const { context, parent } = this;

    const { isFrozen } = await getHolderFreezeStatus(args.holder, parent, context);

    return { isFrozen };
  }
}
