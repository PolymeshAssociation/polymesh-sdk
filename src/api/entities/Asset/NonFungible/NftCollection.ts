import { StorageKey, u64 } from '@polkadot/types';
import { PolymeshPrimitivesIdentityId, PolymeshPrimitivesTicker } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';

import { BaseAsset } from '~/api/entities/Asset/Base';
import { NonFungibleSettlements } from '~/api/entities/Asset/Base/Settlements';
import { AssetHolders } from '~/api/entities/Asset/NonFungible/AssetHolders';
import {
  Context,
  Identity,
  issueNft,
  Nft,
  nftControllerTransfer,
  PolymeshError,
  toggleFreezeNfts,
  toggleNftOperator,
} from '~/internal';
import {
  assetQuery,
  assetTransactionQuery,
  collectionNftsQuery,
} from '~/middleware/queries/assets';
import { AssetTransactionsOrderBy, NftsOrderBy, Query } from '~/middleware/types';
import {
  AccountLike,
  AssetDetails,
  AssetHolderLike,
  BatchIssueNftParams,
  CollectionKey,
  ErrorCode,
  EventIdentifier,
  FreezeNftsParams,
  HistoricNftTransaction,
  IssueNftParams,
  MetadataType,
  MiddlewarePaginationOptions,
  NftControllerTransferParams,
  NftOperatorParams,
  NftWithHolder,
  ProcedureMethod,
  ResultSet,
  SubCallback,
  UniqueIdentifiers,
  UnsubCallback,
} from '~/types';
import { Ensured } from '~/types/utils';
import {
  assetHolderLikeToMiddlewareHolder,
  assetToMeshAssetId,
  bigNumberToU64,
  boolToBoolean,
  meshMetadataKeyToMetadataKey,
  middlewareAssetTransactionToHistoricTransaction,
  middlewareAssetTransactionToNfts,
  middlewareEventToEventIdentifier,
  middlewareHoldingToAssetHolding,
  stringToAccountId,
  u64ToBigNumber,
} from '~/utils/conversion';
import { assetIdToPrecompileAddress } from '~/utils/eth';
import {
  asAccount,
  asDid,
  asOptionalApi,
  calculateNextKey,
  createProcedureMethod,
  getAssetIdAndTicker,
  getAssetIdForMiddleware,
  getAssetIdFromMiddleware,
  optionize,
} from '~/utils/internal';

const sumNftIssuance = (
  numberOfNfts: [StorageKey<[PolymeshPrimitivesTicker, PolymeshPrimitivesIdentityId]>, u64][]
): BigNumber => {
  let numberIssued = new BigNumber(0);
  numberOfNfts.forEach(([, holderEntry]) => {
    const holderAmount = u64ToBigNumber(holderEntry);
    numberIssued = numberIssued.plus(holderAmount);
  });

  return numberIssued;
};

/**
 * @hidden
 */
export function issueNftTransformer([nft]: Nft[]): Nft {
  if (!nft) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'Expected at least one Nft',
    });
  }
  return nft;
}

/**
 * Class used to manage NFT functionality
 */
export class NftCollection extends BaseAsset {
  public assetHolders: AssetHolders;
  public settlements: NonFungibleSettlements;
  /**
   * Issues a new NFT for the collection
   *
   * @note Each NFT requires metadata for each value returned by `collectionKeys`. The SDK and chain only validate the presence of these fields. Additional validation may be needed to ensure each value complies with the specification.
   */
  public issue: ProcedureMethod<IssueNftParams, Nft[], Nft>;

  /**
   * Issues mulitple NFTs for the collection
   *
   * @note Each NFT requires metadata for each value returned by `collectionKeys`. The SDK and chain only validate the presence of these fields. Additional validation may be needed to ensure each value complies with the specification.
   */
  public batchIssue: ProcedureMethod<BatchIssueNftParams, Nft[]>;

  /**
   * Force a transfer from the origin Portfolio or Account, by default to the caller's default Portfolio
   *
   * @note from Polymesh 8.1.1 `destination` can be any Account or Portfolio, such as the rightful
   *   owner of seized NFTs. Before 8.1.1 it must be the signing Account or one of the signing
   *   Identity's Portfolios
   * @note a destination the caller does not control must not require receiver affirmation for the
   *   collection, since a forced transfer cannot affirm on its behalf
   * @note the transfer ignores a holder freeze, so it can seize NFTs from a frozen holder. It takes
   *   NFTs that are frozen one by one too, and lifts their freeze
   */
  public controllerTransfer: ProcedureMethod<NftControllerTransferParams, void>;

  /**
   * Approve an operator: an Account that may transfer any of the signing Account's NFTs in this
   *   collection, with `transferFunds`, and approve other Accounts for them. The non-fungible
   *   precompile's equivalent is `setApprovalForAll`
   *
   * @note the approval covers every NFT the signing Account holds in the collection, including any
   *   it receives after approving. It is not used up by a transfer, and lasts until
   *   {@link revokeOperator}
   * @note requires Polymesh 8.1.1 or later, and throws `NotSupported` on an older chain
   */
  public approveOperator: ProcedureMethod<NftOperatorParams, void>;

  /**
   * Revoke an operator approved with {@link approveOperator}
   *
   * @note requires Polymesh 8.1.1 or later, and throws `NotSupported` on an older chain
   */
  public revokeOperator: ProcedureMethod<NftOperatorParams, void>;

  /**
   * Freeze NFTs for one of their holders, which then cannot send, redeem or move them. Its other NFTs are
   *   not affected. To stop a holder sending any, use {@link freezeHolder}
   *
   * @note only an agent of the collection can freeze NFTs
   * @note the holder doesn't need to have the NFTs yet. The freeze applies once it does
   * @note read what is frozen with
   *   {@link api/entities/Asset/NonFungible/AssetHolders!AssetHolders.getFreezeStatus | assetHolders.getFreezeStatus},
   *   or the `frozen` list of `getCollections` on the holder
   * @note requires Polymesh 8.2 or later, and throws `NotSupported` on an older chain
   */
  public freezeNfts: ProcedureMethod<FreezeNftsParams, void>;

  /**
   * Release NFTs frozen with {@link freezeNfts}
   *
   * @note requires Polymesh 8.2 or later, and throws `NotSupported` on an older chain
   */
  public unfreezeNfts: ProcedureMethod<FreezeNftsParams, void>;

  /**
   * Local cache for `getCollectionId`
   *
   * @hidden
   */
  private _id?: BigNumber;

  /**
   * @hidden
   */
  constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    this.assetHolders = new AssetHolders(this, context);
    this.settlements = new NonFungibleSettlements(this, context);

    this.issue = createProcedureMethod(
      {
        getProcedureAndArgs: ({ metadata, portfolioId, account }) => [
          issueNft,
          { collection: this, metadataList: [metadata], portfolioId, account },
        ],
        transformer: issueNftTransformer,
      },
      context
    );

    this.batchIssue = createProcedureMethod(
      {
        getProcedureAndArgs: args => [issueNft, { collection: this, ...args }],
      },
      context
    );

    this.controllerTransfer = createProcedureMethod(
      {
        getProcedureAndArgs: args => [nftControllerTransfer, { collection: this, ...args }],
      },
      context
    );

    this.approveOperator = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          toggleNftOperator,
          { ...args, collection: this, approve: true },
        ],
      },
      context
    );

    this.revokeOperator = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          toggleNftOperator,
          { ...args, collection: this, approve: false },
        ],
      },
      context
    );

    this.freezeNfts = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          toggleFreezeNfts,
          { ...args, collection: this, freeze: true },
        ],
      },
      context
    );

    this.unfreezeNfts = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          toggleFreezeNfts,
          { ...args, collection: this, freeze: false },
        ],
      },
      context
    );
  }

  /**
   * The address of the non-fungible precompile through which EVM contracts and Ethereum tooling can
   *   call this collection, i.e. `0x<Asset ID>00090000`, EIP-55 checksummed. The precompile
   *   identifies an NFT by its {@link Nft.id | id} within the collection
   *
   * @note every collection is exposed automatically, with nothing to deploy or register. Calls run
   *   the same checks as the equivalent extrinsic, so compliance and transfer restrictions still
   *   apply
   */
  public get evmAddress(): string {
    return assetIdToPrecompileAddress(this.id, 'nonFungible');
  }

  /**
   * Retrieve the NftCollection's data
   *
   * @returns Promise that resolves to the NftCollection details
   */
  public override details(): Promise<AssetDetails>;

  /**
   * Retrieve the NftCollection's data
   *
   * @param callback - Callback function that receives NftCollection details updates
   *
   * @note can be subscribed to, if connected to node using a web socket
   * @returns Promise that resolves to an unsubscribe function
   */
  public override details(callback: SubCallback<AssetDetails>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public override async details(
    callback?: SubCallback<AssetDetails>
  ): Promise<AssetDetails | UnsubCallback> {
    const {
      context: {
        polymeshApi: { query },
      },
      context,
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);

    const rawNumberNftsPromise = query.nft.numberOfNFTs.entries(rawAssetId);

    if (callback) {
      context.assertSupportsSubscription();

      const rawNumberNfts = await rawNumberNftsPromise;
      const numberIssued = sumNftIssuance(rawNumberNfts);

      // currently `asset.tokens` does not track Nft `totalSupply', we wrap the callback to provide it
      const wrappedCallback = (commonDetails: AssetDetails): void => {
        const nftDetails = { ...commonDetails, totalSupply: numberIssued };

        // eslint-disable-next-line @typescript-eslint/no-floating-promises
        callback(nftDetails);
      };

      return super.details(wrappedCallback);
    }

    const [rawNumberNfts, commonDetails] = await Promise.all([
      rawNumberNftsPromise,
      super.details(),
    ]);
    const numberIssued = sumNftIssuance(rawNumberNfts);

    return { ...commonDetails, totalSupply: numberIssued };
  }

  /**
   * Retrieve the metadata that defines the NFT collection. Every `issue` call for this collection must provide a value for each element returned
   *
   * @note Each NFT **must** have an entry for each value, it **should** comply with the spec.
   * In other words, the SDK only validates the presence of metadata keys, additional validation should be used when issuing
   */
  public async collectionKeys(): Promise<CollectionKey[]> {
    const {
      context,
      id: assetId,
      context: {
        polymeshApi: { query },
      },
    } = this;

    const collectionId = await this.getCollectionId();
    const rawCollectionId = bigNumberToU64(collectionId, context);

    const rawKeys = await query.nft.collectionKeys(rawCollectionId);
    const neededKeys = await Promise.all(
      [...rawKeys].map(value => meshMetadataKeyToMetadataKey(value, this, context))
    );

    const allMetadata = await this.metadata.get();
    return Promise.all(
      neededKeys.map(async ({ type, id }) => {
        const neededMetadata = allMetadata.find(entry => entry.type === type && entry.id.eq(id));
        if (!neededMetadata) {
          throw new PolymeshError({
            code: ErrorCode.DataUnavailable,
            message: 'Failed to find metadata details',
            data: { type, id },
          });
        }

        const details = await neededMetadata.details();

        if (type === MetadataType.Local) {
          return { ...details, id, type, ...(await getAssetIdAndTicker(assetId, context)) };
        } else {
          return { ...details, id, type };
        }
      })
    );
  }

  /**
   * Retrieve the amount of unique investors that hold this Nft
   */
  public async investorCount(): Promise<BigNumber> {
    const {
      context: {
        polymeshApi: { query },
      },
      context,
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);

    const holderEntries = await query.nft.numberOfNFTs.entries(rawAssetId);

    const assetBalances = holderEntries.filter(([, balance]) => !balance.isZero());

    return new BigNumber(assetBalances.length);
  }

  /**
   * Get an NFT belonging to this collection
   *
   * @throws if the given NFT does not exist
   */
  public async getNft(args: { id: BigNumber }): Promise<Nft> {
    const { context, id: assetId } = this;
    const { id } = args;

    const nft = new Nft({ assetId, id }, context);

    const exists = await nft.exists();
    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'The NFT does not exist',
        data: { id },
      });
    }

    return nft;
  }

  /**
   * Retrieve the NFTs of this collection a page at a time, with the portfolio or Account that holds
   *   each
   *
   * @param opts.holder - only the NFTs in this Account or portfolio. A DID or an Identity stands for
   *   its default portfolio, as everywhere a holder is passed
   * @param opts.identity - only the NFTs of this Identity, in any of its portfolios and Accounts
   * @param opts.orderBy - how to order the results. Defaults to the ID of the NFT. The read's own
   *   unique key is appended to whatever is passed, so paging cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note redeemed NFTs are left out
   */
  public async getNfts(
    opts: MiddlewarePaginationOptions & {
      holder?: AssetHolderLike;
      identity?: string | Identity;
      orderBy?: NftsOrderBy | NftsOrderBy[];
    } = {}
  ): Promise<ResultSet<NftWithHolder>> {
    const { id, context } = this;
    const { size, start, orderBy, holder: heldBy, identity: ownedBy } = opts;

    const assetId = await getAssetIdForMiddleware(id, context);

    const {
      data: {
        nfts: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'nfts'>>(
      collectionNftsQuery(
        {
          assetId,
          ...(ownedBy && { identityId: asDid(ownedBy) }),
          ...(heldBy && assetHolderLikeToMiddlewareHolder(heldBy, context)),
        },
        size,
        start,
        orderBy
      )
    );

    const data = nodes.map(({ nftId, freezeId, holding }) => {
      // only a redeemed NFT has no holding, and those are filtered out
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const { holder, identity, frozenSince } = middlewareHoldingToAssetHolding(holding!, context);

      return {
        nft: new Nft({ id: new BigNumber(nftId), assetId: id }, context),
        holder,
        identity,
        frozenSince,
        isFrozen: !!freezeId,
      };
    });

    const count = new BigNumber(totalCount);

    return { data, next: calculateNextKey(count, data.length, start), count };
  }

  /**
   * Retrieve the identifier data (block number, date and event index) of the event that was emitted when the token was created
   *
   * @note uses the middlewareV2
   * @note there is a possibility that the data is not ready by the time it is requested. In that case, `null` is returned
   */
  public async createdAt(): Promise<EventIdentifier | null> {
    const { id, context } = this;

    const middlewareAssetId = await getAssetIdForMiddleware(id, context);

    const {
      data: {
        assets: {
          nodes: [asset],
        },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assets'>>(
      assetQuery({
        id: middlewareAssetId,
      })
    );

    return optionize(middlewareEventToEventIdentifier)(asset?.createdEvent);
  }

  /**
   * Determine whether this NftCollection exists on chain
   */
  public override async exists(): Promise<boolean> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { nft },
        },
      },
    } = this;

    // an Asset is never removed, and its kind is only remembered once it can't change
    const known = context.entityKinds.isCollection(this.id);

    if (known !== undefined) {
      return known;
    }

    const rawAssetId = assetToMeshAssetId(this, context);
    const rawTokenId = await nft.collectionAsset(rawAssetId);

    const exists = !rawTokenId.isZero();

    if (exists) {
      context.entityKinds.setIsCollection(this.id, true);
    }

    return exists;
  }

  /**
   * Check whether an Account may transfer any of another Account's NFTs in this collection, as its
   *   operator. The non-fungible precompile's equivalent is `isApprovedForAll`
   *
   * @param args.owner - the Account holding the NFTs
   * @param args.operator - the Account that may have been approved
   *
   * @note always `false` before Polymesh 8.1.1, which has no NFT approvals
   */
  public async isOperatorApproved(args: {
    owner: AccountLike;
    operator: AccountLike;
  }): Promise<boolean> {
    const {
      context: {
        polymeshApi: {
          query: { nft },
        },
      },
      context,
    } = this;

    // absent before Polymesh 8.1.1
    const operatorApproval = asOptionalApi(nft.operatorApproval);

    if (!operatorApproval) {
      return false;
    }

    const { address: owner } = asAccount(args.owner, context);
    const { address: operator } = asAccount(args.operator, context);

    const rawIsApproved = await operatorApproval(
      stringToAccountId(owner, context),
      stringToAccountId(operator, context),
      assetToMeshAssetId(this, context)
    );

    return boolToBoolean(rawIsApproved);
  }

  /**
   * Returns the collection's on chain numeric ID. Used primarily to access NFT specific storage values
   */
  public async getCollectionId(): Promise<BigNumber> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { nft },
        },
      },
    } = this;

    if (this._id) {
      return this._id;
    }

    const rawAssetId = assetToMeshAssetId(this, context);
    const rawId = await nft.collectionAsset(rawAssetId);

    this._id = u64ToBigNumber(rawId);

    return this._id;
  }

  /**
   * Retrieve this Collection's transaction history, newest first unless ordered otherwise
   *
   * @param opts.holder - only the transactions with this portfolio or Account on either side. A hex
   *   string means that Identity's default portfolio
   * @param opts.identity - only the transactions with this Identity on either side, whichever of
   *   its holders it was
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results, newest first by default
   *   (`AssetTransactionsOrderBy.IdDesc`): one key, or several to decide the rows a single key
   *   leaves tied. The read's own unique key is appended to whatever is passed, so that paging
   *   cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async getTransactionHistory(
    opts: MiddlewarePaginationOptions & {
      holder?: AssetHolderLike;
      identity?: string | Identity;
      orderBy?: AssetTransactionsOrderBy | AssetTransactionsOrderBy[];
    } = {}
  ): Promise<ResultSet<HistoricNftTransaction>> {
    const { context, id } = this;
    const { size, start, orderBy = AssetTransactionsOrderBy.IdDesc, holder, identity } = opts;

    const middlewareAssetId = await getAssetIdForMiddleware(id, context);

    const {
      data: {
        assetTransactions: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetTransactions'>>(
      assetTransactionQuery(
        {
          assetId: middlewareAssetId,
          holder: holder ? assetHolderLikeToMiddlewareHolder(holder, context) : undefined,
          identityId: identity ? asDid(identity) : undefined,
        },
        size,
        start,
        orderBy
      )
    );

    const data: HistoricNftTransaction[] = nodes.map(node => {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const assetId = getAssetIdFromMiddleware(node.asset!.id);

      return {
        ...middlewareAssetTransactionToHistoricTransaction(node, context),
        asset: new NftCollection({ assetId }, context),
        nfts: middlewareAssetTransactionToNfts(node, assetId, context),
      };
    });

    const count = new BigNumber(totalCount);
    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }
}
