import { StorageKey, u64 } from '@polkadot/types';
import {
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesIdentityIdPortfolioId,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';

import { getHolderTransactionHistory } from '~/api/entities/common/holderTransactionHistory';
import { PortfolioBalance, PortfolioCollection } from '~/api/entities/Portfolio/types';
import {
  BaseAsset,
  Context,
  Entity,
  FungibleAsset,
  Identity,
  moveFunds,
  Nft,
  NftCollection,
  PolymeshError,
  quitCustody,
  togglePortfolioPreApproval,
} from '~/internal';
import {
  Asset,
  ErrorCode,
  HistoricHolderTransaction,
  HolderTransactionHistoryFilters,
  MoveFundsParams,
  NoArgsProcedureMethod,
  PaginationOptions,
  ProcedureMethod,
  ResultSet,
} from '~/types';
import { tuple } from '~/types/utils';
import {
  assetIdToString,
  assetToMeshAssetId,
  balanceToBigNumber,
  boolToBoolean,
  identityIdToString,
  portfolioIdToMeshPortfolioId,
  portfolioToMiddlewarePortfolioId,
  stringToAssetId,
  u64ToBigNumber,
} from '~/utils/conversion';
import {
  asAsset,
  asAssetId,
  asBaseAsset,
  asFungibleAsset,
  asOptionalApi,
  assembleHolderBalance,
  balanceEntriesByAssetId,
  createProcedureMethod,
  getIdentity,
  groupHeldNfts,
  requestPaginated,
  toHumanReadable,
} from '~/utils/internal';

export interface UniqueIdentifiers {
  did: string;
  id?: BigNumber | undefined;
}

export interface HumanReadable {
  did: string;
  id?: string | undefined;
}

const notExistsMessage = "The Portfolio doesn't exist or was removed by its owner";

/**
 * Represents a base Portfolio for a specific Identity in the Polymesh blockchain
 */
export abstract class Portfolio extends Entity<UniqueIdentifiers, HumanReadable> {
  /**
   * @hidden
   * Check if a value is of type {@link UniqueIdentifiers}
   */
  public static override isUniqueIdentifiers(identifier: unknown): identifier is UniqueIdentifiers {
    const { did, id } = identifier as UniqueIdentifiers;

    return typeof did === 'string' && (id === undefined || BigNumber.isBigNumber(id));
  }

  /**
   * Identity of the Portfolio's owner
   */
  public owner: Identity;

  /**
   * internal Portfolio identifier (unused for default Portfolio)
   */
  protected _id?: BigNumber | undefined;

  /**
   * @hidden
   */
  public constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    const { did, id } = identifiers;

    this.owner = new Identity({ did }, context);
    this._id = id;

    this.moveFunds = createProcedureMethod(
      { getProcedureAndArgs: args => [moveFunds, { ...args, from: this }] },
      context
    );
    this.quitCustody = createProcedureMethod(
      { getProcedureAndArgs: () => [quitCustody, { portfolio: this }], voidArgs: true },
      context
    );
    this.preApproveAsset = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          togglePortfolioPreApproval,
          { ...args, portfolio: this, preApprove: true },
        ],
      },
      context
    );
    this.removeAssetPreApproval = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          togglePortfolioPreApproval,
          { ...args, portfolio: this, preApprove: false },
        ],
      },
      context
    );
  }

  /**
   * Return whether an Identity is the Portfolio owner
   *
   * @param args.identity - defaults to the signing Identity
   */
  public async isOwnedBy(args?: { identity: string | Identity }): Promise<boolean> {
    const { owner, context } = this;

    const identity = await getIdentity(args?.identity, context);

    return owner.isEqual(identity);
  }

  /**
   * Return whether an Identity is the Portfolio custodian
   *
   * @param args.identity - optional, defaults to the signing Identity
   */
  public async isCustodiedBy(args?: { identity: string | Identity }): Promise<boolean> {
    const { context } = this;

    const [portfolioCustodian, targetIdentity] = await Promise.all([
      this.getCustodian(),
      getIdentity(args?.identity, context),
    ]);

    return portfolioCustodian.isEqual(targetIdentity);
  }

  /**
   * Returns whether or not this Portfolio has pre-approved a particular asset
   */
  public async isAssetPreApproved(asset: BaseAsset | string): Promise<boolean> {
    const {
      owner: { did },
      _id: id,
      context,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
    } = this;

    const baseAsset = await asBaseAsset(asset, context);
    const rawAssetId = assetToMeshAssetId(baseAsset, context);

    const rawPortfolioId = portfolioIdToMeshPortfolioId({ did, number: id }, context);

    const rawIsApproved = await portfolio.preApprovedPortfolios(rawPortfolioId, rawAssetId);

    return boolToBoolean(rawIsApproved);
  }

  /**
   * Returns a list of all assets this Portfolio has pre-approved. These assets will not require affirmation when being received in settlements
   */
  public async preApprovedAssets(paginationOpts?: PaginationOptions): Promise<ResultSet<Asset>> {
    const {
      owner: { did },
      _id: id,
      context,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
    } = this;

    const rawPortfolioId = portfolioIdToMeshPortfolioId({ did, number: id }, context);

    const { entries, lastKey: next } = await requestPaginated(portfolio.preApprovedPortfolios, {
      arg: rawPortfolioId,
      paginationOpts,
    });

    const data = await Promise.all(
      entries.map(([storageKey]) => {
        const {
          args: [, rawAssetId],
        } = storageKey;
        const assetId = assetIdToString(rawAssetId);

        return asAsset(assetId, context);
      })
    );

    return { data, next };
  }

  /**
   * @hidden
   *
   * Retrieve the balances of a known set of Assets by reading their storage keys directly
   *
   * @note this is what makes a fully specified request cost a lookup per Asset rather than a scan
   *   of every Asset the Portfolio holds
   */
  private async getBalancesForAssets(
    rawPortfolioId: PolymeshPrimitivesIdentityIdPortfolioId,
    assets: (string | FungibleAsset)[]
  ): Promise<PortfolioBalance[]> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
    } = this;

    const requestedAssets = await Promise.all(assets.map(asset => asFungibleAsset(asset, context)));

    const keys = requestedAssets.map(asset =>
      tuple(rawPortfolioId, assetToMeshAssetId(asset, context))
    );

    // absent before Polymesh 8.1.1, where nothing can be frozen
    const frozenAssets = asOptionalApi(portfolio.portfolioFrozenAssets);

    const [exists, rawTotals, rawLocked, rawFrozen] = await Promise.all([
      this.exists(),
      portfolio.portfolioAssetBalances.multi(keys),
      portfolio.portfolioLockedAssets.multi(keys),
      frozenAssets?.multi(keys) ?? [],
    ]);

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: notExistsMessage,
      });
    }

    return requestedAssets.map((asset, index) => {
      const frozen = rawFrozen[index];

      return assembleHolderBalance(
        asset,
        balanceToBigNumber(rawTotals[index]!),
        balanceToBigNumber(rawLocked[index]!),
        frozen ? balanceToBigNumber(frozen) : new BigNumber(0)
      );
    });
  }

  /**
   * Retrieve the balances of all fungible assets in this Portfolio
   *
   * @param args.assets - array of FungibleAssets (or tickers) for which to fetch balances (optional, all balances are retrieved if not passed)
   *
   * @note passing `args.assets` reads only those Assets' storage keys. Omitting it scans every
   *   Asset the Portfolio holds, which is unbounded
   * @note `free` excludes tokens an Asset agent has frozen, as well as locked tokens. See
   *   {@link PortfolioBalance}
   */
  public async getAssetBalances(args?: {
    assets: (string | FungibleAsset)[];
  }): Promise<PortfolioBalance[]> {
    const {
      owner: { did },
      _id: portfolioId,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
      context,
    } = this;

    const rawPortfolioId = portfolioIdToMeshPortfolioId({ did, number: portfolioId }, context);

    if (args?.assets.length) {
      return this.getBalancesForAssets(rawPortfolioId, args.assets);
    }

    // absent before Polymesh 8.1.1, where nothing can be frozen
    const frozenAssets = asOptionalApi(portfolio.portfolioFrozenAssets);

    const [exists, totalBalanceEntries, lockedBalanceEntries, frozenBalanceEntries] =
      await Promise.all([
        this.exists(),
        portfolio.portfolioAssetBalances.entries(rawPortfolioId),
        portfolio.portfolioLockedAssets.entries(rawPortfolioId),
        frozenAssets?.entries(rawPortfolioId) ?? [],
      ]);

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: notExistsMessage,
      });
    }

    const lockedByAsset = balanceEntriesByAssetId(lockedBalanceEntries);
    const frozenByAsset = balanceEntriesByAssetId(frozenBalanceEntries);

    return totalBalanceEntries.map(([key, balance]) => {
      const assetId = assetIdToString(key.args[1]);

      return assembleHolderBalance(
        new FungibleAsset({ assetId }, context),
        balanceToBigNumber(balance),
        lockedByAsset[assetId] ?? new BigNumber(0),
        frozenByAsset[assetId] ?? new BigNumber(0)
      );
    });
  }

  /**
   * Retrieve a page of the balances of the fungible Assets in this Portfolio
   *
   * @param paginationOpts.size - page size
   * @param paginationOpts.start - key to start the page from
   *
   * @note supports pagination
   * @note the order is the chain's own, and has no meaning. For a list ordered by name, use
   *   the holdings the middleware keeps
   */
  public async getAssetBalancesPage(
    paginationOpts: PaginationOptions
  ): Promise<ResultSet<PortfolioBalance>> {
    const {
      owner: { did },
      _id: portfolioId,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
      context,
    } = this;

    const rawPortfolioId = portfolioIdToMeshPortfolioId({ did, number: portfolioId }, context);
    // absent before Polymesh 8.1.1, where nothing can be frozen
    const frozenAssets = asOptionalApi(portfolio.portfolioFrozenAssets);

    const [exists, { entries, lastKey: next }] = await Promise.all([
      this.exists(),
      requestPaginated(portfolio.portfolioAssetBalances, { arg: rawPortfolioId, paginationOpts }),
    ]);

    if (!exists) {
      throw new PolymeshError({ code: ErrorCode.DataUnavailable, message: notExistsMessage });
    }

    const keys = entries.map(([{ args }]) => tuple(rawPortfolioId, args[1]));
    const [locked, frozen] = keys.length
      ? await Promise.all([
          portfolio.portfolioLockedAssets.multi(keys),
          frozenAssets?.multi(keys) ?? [],
        ])
      : [[], []];

    return {
      data: entries.map(([{ args }, balance], index) => {
        const rawFrozen = frozen[index];

        return assembleHolderBalance(
          new FungibleAsset({ assetId: assetIdToString(args[1]) }, context),
          balanceToBigNumber(balance),
          balanceToBigNumber(locked[index]!),
          rawFrozen ? balanceToBigNumber(rawFrozen) : new BigNumber(0)
        );
      }),
      next,
    };
  }

  /**
   * Retrieve a page of the NFTs held in this Portfolio, grouped by collection
   *
   * @param paginationOpts.size - how many NFTs to read
   * @param paginationOpts.start - key to start the page from
   *
   * @note supports pagination
   * @note the page is made of NFTs, not of collections. The last collection of a page can continue on
   *   the next one, and its `total` is how many of its NFTs are on this page
   */
  public async getCollectionsPage(
    paginationOpts: PaginationOptions
  ): Promise<ResultSet<PortfolioCollection>> {
    const {
      owner: { did },
      _id: portfolioId,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
      context,
    } = this;

    const rawPortfolioId = portfolioIdToMeshPortfolioId({ did, number: portfolioId }, context);

    const [exists, { entries, lastKey: next }] = await Promise.all([
      this.exists(),
      requestPaginated(portfolio.portfolioNFT, { arg: rawPortfolioId, paginationOpts }),
    ]);

    if (!exists) {
      throw new PolymeshError({ code: ErrorCode.DataUnavailable, message: notExistsMessage });
    }

    const lockStatuses = entries.length
      ? await portfolio.portfolioLockedNFT.multi(
          entries.map(([{ args }]) => tuple(rawPortfolioId, tuple(args[1], args[2])))
        )
      : [];

    const held = entries.map(([{ args }], index) => ({
      nft: new Nft({ id: u64ToBigNumber(args[2]), assetId: assetIdToString(args[1]) }, context),
      isLocked: boolToBoolean(lockStatuses[index]!),
    }));

    return { data: groupHeldNfts(held, context), next };
  }

  /**
   * @hidden
   *
   * Retrieve the NFTs held for a known set of collections, by prefixing the held map with each
   * collection rather than scanning every NFT the Portfolio holds
   */
  private async getNftsForCollections(
    rawPortfolioId: PolymeshPrimitivesIdentityIdPortfolioId,
    collections: (string | NftCollection)[]
  ): Promise<PortfolioCollection[]> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
    } = this;

    // the same collection asked for twice must not come back twice, as it did not before
    const assetIds = [
      ...new Set(await Promise.all(collections.map(asset => asAssetId(asset, context)))),
    ];

    const [exists, ...heldEntries] = await Promise.all([
      this.exists(),
      ...assetIds.map(assetId =>
        portfolio.portfolioNFT.entries(rawPortfolioId, stringToAssetId(assetId, context))
      ),
    ]);

    if (!exists) {
      throw new PolymeshError({ code: ErrorCode.DataUnavailable, message: notExistsMessage });
    }

    /*
     * `portfolioLockedNFT` is keyed by (portfolioId, (assetId, nftId)), so it cannot be prefixed by
     * collection. Every held NFT has to be asked about individually, which keeps the cost
     * proportional to the answer rather than to every locked NFT in the Portfolio
     */
    const heldNftKeys = heldEntries.flatMap(entries =>
      entries.map(
        ([
          {
            args: [, rawAssetId, rawNftId],
          },
        ]) => tuple(rawPortfolioId, tuple(rawAssetId, rawNftId))
      )
    );

    const lockStatuses = heldNftKeys.length
      ? await portfolio.portfolioLockedNFT.multi(heldNftKeys)
      : [];

    const lockedIds = new Set<string>();
    heldNftKeys.forEach(([, [rawAssetId, rawNftId]], index) => {
      // `multi` returns one result per key, so this is always defined
      if (lockStatuses[index]!.isTrue) {
        lockedIds.add(`${assetIdToString(rawAssetId)}/${u64ToBigNumber(rawNftId).toString()}`);
      }
    });

    return assetIds.reduce<PortfolioCollection[]>((result, assetId, index) => {
      const entries = heldEntries[index]!;

      if (!entries.length) {
        return result;
      }

      const held = entries.map(
        ([
          {
            args: [, , rawNftId],
          },
        ]) => new Nft({ id: u64ToBigNumber(rawNftId), assetId }, context)
      );
      const locked = held.filter(({ id }) => lockedIds.has(`${assetId}/${id.toString()}`));
      const lockedNftIds = new Set(locked.map(({ id }) => id.toString()));

      result.push({
        collection: new NftCollection({ assetId }, context),
        free: held.filter(({ id }) => !lockedNftIds.has(id.toString())),
        locked,
        total: new BigNumber(held.length),
      });

      return result;
    }, []);
  }

  /**
   * Retrieve the NFTs held in this portfolio
   *
   *  @param args.collections - array of NftCollection (or tickers) for which to fetch holdings (optional, all holdings are retrieved if not passed)
   *
   * @note passing `args.collections` reads only those collections. Omitting it scans every NFT the
   *   Portfolio holds, which is unbounded
   */
  public async getCollections(args?: {
    collections: (string | NftCollection)[];
  }): Promise<PortfolioCollection[]> {
    const {
      owner: { did },
      _id: portfolioId,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
      context,
    } = this;

    const rawPortfolioId = portfolioIdToMeshPortfolioId({ did, number: portfolioId }, context);

    if (args?.collections.length) {
      return this.getNftsForCollections(rawPortfolioId, args.collections);
    }

    // portfolioNFT uses key [portfolioId, assetId, nftId]. Cast required to query with a single
    // arg as Polkadot defaults to N-1 args.
    const [exists, heldCollectionEntries, lockedCollectionEntries] = await Promise.all([
      this.exists(),
      (
        portfolio.portfolioNFT as unknown as {
          entries: (
            arg1: PolymeshPrimitivesIdentityIdPortfolioId
          ) => Promise<
            [
              StorageKey<
                [PolymeshPrimitivesIdentityIdPortfolioId, PolymeshPrimitivesAssetAssetId, u64]
              >,
              boolean
            ][]
          >;
        }
      ).entries(rawPortfolioId),
      portfolio.portfolioLockedNFT.entries(rawPortfolioId),
    ]);

    if (!exists) {
      throw new PolymeshError({ code: ErrorCode.DataUnavailable, message: notExistsMessage });
    }

    const seenAssetIds = new Set<string>();
    const heldCollections: Record<string, Nft[]> = {};
    const lockedCollections: Record<string, Nft[]> = {};

    const addNft = (record: Record<string, Nft[]>, assetId: string, nftId: BigNumber): void => {
      seenAssetIds.add(assetId);
      const nft = new Nft({ id: nftId, assetId }, context);
      if (record[assetId]) {
        record[assetId].push(nft);
      } else {
        record[assetId] = [nft];
      }
    };

    for (const [{ args: entryArgs }] of heldCollectionEntries) {
      const [, rawAssetId, rawNftId] = entryArgs;
      addNft(heldCollections, assetIdToString(rawAssetId), u64ToBigNumber(rawNftId));
    }

    for (const [
      {
        args: [, [rawAssetId, rawNftId]],
      },
    ] of lockedCollectionEntries) {
      addNft(lockedCollections, assetIdToString(rawAssetId), u64ToBigNumber(rawNftId));
    }

    return [...seenAssetIds].map(assetId => {
      const held = heldCollections[assetId]!;
      const locked = lockedCollections[assetId] || [];
      const lockedIds = new Set(locked.map(({ id }) => id.toString()));
      return {
        collection: new NftCollection({ assetId }, context),
        free: held.filter(({ id }) => !lockedIds.has(id.toString())),
        locked,
        total: new BigNumber(held.length),
      };
    });
  }

  /**
   * Moves funds from this Portfolio to another one owned by the same Identity
   *
   * @note required role:
   *   - Portfolio Custodian
   */
  public moveFunds: ProcedureMethod<MoveFundsParams, void>;

  /**
   * Returns the custody of the portfolio to the portfolio owner unilaterally
   *
   * @note required role:
   *   - Portfolio Custodian
   */
  public quitCustody: NoArgsProcedureMethod<void>;

  /**
   * Pre-approves receiving an asset for this Portfolio. Receiving this asset in a settlement will not require manual affirmation
   */
  public preApproveAsset: ProcedureMethod<{ asset: BaseAsset | string }, void>;

  /**
   * Removes pre-approval of an asset for this Portfolio
   */
  public removeAssetPreApproval: ProcedureMethod<{ asset: BaseAsset | string }, void>;

  /**
   * Retrieve the custodian Identity of this Portfolio
   *
   * @note if no custodian is set, the owner Identity is returned
   */
  public async getCustodian(): Promise<Identity> {
    const {
      owner,
      owner: { did },
      _id: portfolioId,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
      context,
    } = this;

    const rawPortfolioId = portfolioIdToMeshPortfolioId({ did, number: portfolioId }, context);
    const [portfolioCustodian, exists] = await Promise.all([
      portfolio.portfolioCustodian(rawPortfolioId),
      this.exists(),
    ]);

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: notExistsMessage,
      });
    }

    try {
      const rawIdentityId = portfolioCustodian.unwrap();
      return new Identity({ did: identityIdToString(rawIdentityId) }, context);
    } catch (_) {
      return owner;
    }
  }

  /**
   * Retrieve the transfers of assets from or to this portfolio, newest first by default. Every
   *   transfer is one row: the legs of settlements (which carry their `instructionId`), the
   *   transfers no instruction made, such as a movement to another of the owner's portfolios, and
   *   the issuances and redemptions of Assets. A row is dated by its own event and holds a fungible
   *   Asset or an NFT collection, which `asset` tells apart
   *
   * @param filters - the signer, the Asset, the page and the order, see
   *   `HolderTransactionHistoryFilters`
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note `signer` selects the transfers whose event was emitted by an extrinsic this Account
   *   signed. A transfer no extrinsic made, such as one the scheduler executed, never matches, and
   *   for a settlement that is executed when its last affirmation is received only the Account of
   *   that last affirmation matches. It does not select the Account as a holder
   * @note to read settlements with their outcome, including failed, rejected and unexecuted
   *   Instructions, the other legs of an Instruction and its off-chain legs, use
   *   `settlements.getHistoricalInstructions` with this portfolio as its `senderHolder` or
   *   `receiverHolder` filter
   */
  public async getTransactionHistory(
    filters: HolderTransactionHistoryFilters = {}
  ): Promise<ResultSet<HistoricHolderTransaction>> {
    const {
      context,
      owner: { did: identityId },
      _id: portfolioId,
    } = this;

    const { signer, ...opts } = filters;

    const [history, exists] = await Promise.all([
      getHolderTransactionHistory(
        context,
        {
          holder: { portfolioId: portfolioToMiddlewarePortfolioId(identityId, portfolioId) },
          signer,
        },
        opts
      ),
      this.exists(),
    ]);

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: notExistsMessage,
      });
    }

    return history;
  }

  /**
   * Return the Portfolio ID and owner DID
   */
  public toHuman(): HumanReadable {
    const {
      _id: id,
      owner: { did },
    } = this;

    const result: HumanReadable = {
      did,
    };

    return id ? toHumanReadable({ ...result, id }) : result;
  }
}
