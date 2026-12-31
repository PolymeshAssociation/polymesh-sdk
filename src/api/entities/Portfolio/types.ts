import BigNumber from 'bignumber.js';

import { DefaultPortfolio, FungibleAsset, Identity, Nft, NumberedPortfolio } from '~/internal';
import { PortfoliosOrderBy } from '~/middleware/types';
import { Balance, EventIdentifier, MiddlewarePaginationOptions, NftCollection } from '~/types';

/**
 * A holder's balance of a fungible Asset
 *
 * @note `free` is what the holder can send, i.e. `total - locked - frozen` (never below zero).
 *   Transfers by the holder can move neither locked nor frozen tokens, but a controller transfer
 *   ignores frozen tokens, so it can move `free + frozen`
 * @note a holder can also be frozen outright, which stops it sending anything whatever `free`
 *   reports. Read that with
 *   {@link api/entities/Asset/Fungible/AssetHolders!AssetHolders.getFreezeStatus | asset.assetHolders.getFreezeStatus}
 */
export interface PortfolioBalance extends Balance {
  asset: FungibleAsset;
  /**
   * tokens an Asset agent has frozen, which the holder cannot send. Always zero before
   *   Polymesh 8.1.1
   *
   * @note the frozen amount can be set above the holder's balance, in which case `free` is zero
   *   and `frozen` may exceed `total`
   */
  frozen: BigNumber;
}

export interface PortfolioCollection {
  collection: NftCollection;
  /**
   * NFTs available for transferring, i.e. those that are neither locked nor frozen
   */
  free: Nft[];
  /**
   * NFTs that are locked, such as being involved in a pending instruction
   */
  locked: Nft[];
  /**
   * NFTs an Asset agent has frozen, which the holder cannot send, redeem or move. Always empty before
   *   Polymesh 8.2
   *
   * @note an NFT can be frozen while it is locked, in which case it is in both lists
   * @note a controller transfer ignores this
   */
  frozen: Nft[];
  /**
   * Total number of NFTs held for a collection
   */
  total: BigNumber;
}

/**
 * What a list of Portfolios needs to show about each of them
 */
export interface PortfolioSummary {
  portfolio: DefaultPortfolio | NumberedPortfolio;
  /**
   * null for the default Portfolio, which has no name
   */
  name: string | null;
  owner: Identity;
  /**
   * the owner, unless the Portfolio is in the custody of another Identity
   */
  custodian: Identity;
  /**
   * when and where the Portfolio was created
   */
  createdAt: EventIdentifier;
}

export interface PortfolioSummariesOptions extends MiddlewarePaginationOptions {
  search?: string;
  orderBy?: PortfoliosOrderBy | PortfoliosOrderBy[];
}
