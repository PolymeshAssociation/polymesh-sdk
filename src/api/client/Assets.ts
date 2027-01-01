import { Option } from '@polkadot/types';
import { PalletAssetAssetDetails, PolymeshPrimitivesAssetAssetId } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';

import {
  Context,
  createAsset,
  createNftCollection,
  FungibleAsset,
  Identity,
  Instruction,
  NftCollection,
  PolymeshError,
  registerCustomAssetType,
  reserveTicker,
  TickerReservation,
  transferFunds,
} from '~/internal';
import { assetsQuery } from '~/middleware/queries/assets';
import { AssetsOrderBy, Query } from '~/middleware/types';
import {
  Asset,
  AssetSummary,
  CreateAssetWithTickerParams,
  CreateNftCollectionParams,
  ErrorCode,
  GlobalMetadataKey,
  MiddlewarePaginationOptions,
  PaginationOptions,
  ProcedureMethod,
  RegisterCustomAssetTypeParams,
  ReserveTickerParams,
  ResultSet,
  SubCallback,
  TickerRegistrationConfig,
  TickerReservationStatus,
  TransferFundsParams,
  UnsubCallback,
} from '~/types';
import { Ensured } from '~/types/utils';
import {
  assetIdToString,
  bytesToString,
  meshMetadataSpecToMetadataSpec,
  middlewareAssetToAssetSummary,
  stringToIdentityId,
  tickerToString,
  u8ToBigNumber,
  u32ToBigNumber,
  u64ToBigNumber,
} from '~/utils/conversion';
import { precompileAddressToAssetId } from '~/utils/eth';
import {
  asAsset,
  assembleAssetQuery,
  asUuid,
  calculateNextKey,
  createProcedureMethod,
  getAssetIdForTicker,
  getAssetSummaries,
  getDid,
  isPrintableAscii,
  requestPaginated,
} from '~/utils/internal';
import { isNftCollection } from '~/utils/typeguards';

/**
 * Handles all Asset related functionality
 */
export class Assets {
  private readonly context: Context;

  /**
   * @hidden
   */
  constructor(context: Context) {
    this.context = context;

    this.reserveTicker = createProcedureMethod(
      {
        getProcedureAndArgs: args => [reserveTicker, args],
      },
      context
    );

    this.createAsset = createProcedureMethod(
      {
        getProcedureAndArgs: args => [createAsset, { reservationRequired: false, ...args }],
      },
      context
    );

    this.createNftCollection = createProcedureMethod(
      {
        getProcedureAndArgs: args => [createNftCollection, args],
      },
      context
    );

    this.registerCustomAssetType = createProcedureMethod(
      {
        getProcedureAndArgs: args => [registerCustomAssetType, args],
      },
      context
    );

    this.transferFunds = createProcedureMethod(
      {
        getProcedureAndArgs: args => [transferFunds, args],
      },
      context
    );
  }

  /**
   * Reserve a ticker symbol under the ownership of the signing Identity to later use in the creation of an Asset.
   *   The ticker will expire after a set amount of time, after which other users can reserve it
   */
  public reserveTicker: ProcedureMethod<ReserveTickerParams, TickerReservation>;

  /**
   * Create an Asset
   *
   * @note if ticker is already reserved, then required role:
   *   - Ticker Owner
   * @note the ID of the Asset is worked out when the transaction is prepared. If the Account creates another Asset before this one is created, that Asset has the ID: this transaction can then fail, or apply its later steps, such as issuing the initial supply or linking the ticker, to that Asset without an error. Finish one creation before preparing the next. For a MultiSig, that means its proposal has been executed
   */
  public createAsset: ProcedureMethod<CreateAssetWithTickerParams, FungibleAsset>;

  /**
   * Create an NftCollection
   *
   * @note if ticker is already reserved, then required role:
   *   - Ticker Owner
   * @note the ID of the Asset is worked out when the transaction is prepared. If the Account creates another Asset before this one is created, that Asset has the ID: this transaction can then fail, or apply its later steps, such as issuing the initial supply or linking the ticker, to that Asset without an error. Finish one creation before preparing the next. For a MultiSig, that means its proposal has been executed
   */
  public createNftCollection: ProcedureMethod<CreateNftCollectionParams, NftCollection>;

  /**
   * Check if a ticker hasn't been reserved
   *
   * @param args.ticker - Ticker symbol to check availability for
   *
   * @returns Promise that resolves to true if ticker is available, false otherwise
   */
  public isTickerAvailable(args: { ticker: string }): Promise<boolean>;

  /**
   * Check if a ticker hasn't been reserved (with subscription support)
   *
   * @param args.ticker - Ticker symbol to check availability for
   * @param callback - Callback function that receives availability status updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public isTickerAvailable(
    args: { ticker: string },
    callback: SubCallback<boolean>
  ): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async isTickerAvailable(
    args: { ticker: string },
    callback?: SubCallback<boolean>
  ): Promise<boolean | UnsubCallback> {
    const { context } = this;

    const reservation = new TickerReservation(args, context);

    if (callback) {
      context.assertSupportsSubscription();
      return reservation.details(({ status: reservationStatus }) => {
        // eslint-disable-next-line n/no-callback-literal, @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(reservationStatus === TickerReservationStatus.Free);
      });
    }
    const { status } = await reservation.details();

    return status === TickerReservationStatus.Free;
  }

  /**
   * Retrieve all the ticker reservations currently owned by an Identity. This doesn't include tickers already
   * associated with an Asset
   *
   * @param args.owner - The identity whose reservations to return. Defaults to the signing Identity if omitted.
   *
   * @returns A list of active `TickerReservation` instances
   *
   * @note Reservations with unreadable ticker characters are excluded.
   */
  public async getTickerReservations(args?: {
    owner: string | Identity;
  }): Promise<TickerReservation[]> {
    const {
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    const did = await getDid(args?.owner, context);
    const rawDid = stringToIdentityId(did, context);

    const entries = await asset.tickersOwnedByUser.entries(rawDid);

    const rawTickers = entries.map(([key]) => key.args[1]);

    const rawAssetIds = await asset.tickerAssetId.multi(rawTickers);

    return rawAssetIds.reduce<TickerReservation[]>((result, rawAssetId, index) => {
      const rawTicker = rawTickers[index]!;

      if (rawAssetId.isNone) {
        const ticker = tickerToString(rawTicker);

        if (isPrintableAscii(ticker)) {
          return [...result, new TickerReservation({ ticker }, context)];
        }
      }

      return result;
    }, []);
  }

  /**
   * Retrieve a Ticker Reservation
   *
   * @param args.ticker - Asset ticker
   */
  public getTickerReservation(args: { ticker: string }): TickerReservation {
    const { ticker } = args;
    const { context } = this;

    return new TickerReservation({ ticker }, context);
  }

  /**
   * Retrieve a FungibleAsset or NftCollection by ticker
   *
   * @param args.ticker - Unique ticker of the Asset
   *
   * @note `getFungibleAsset` and `getNftCollection` are similar to this method, but return a more specific type
   */
  public async getAsset(args: { ticker: string }): Promise<Asset>;

  /**
   * Retrieve a FungibleAsset or NftCollection by Asset ID
   *
   * @param args.assetId - Unique identifier of the Asset
   *
   * @note `getFungibleAsset` and `getNftCollection` are similar to this method, but return a more specific type
   */
  public async getAsset(args: { assetId: string }): Promise<Asset>;
  // eslint-disable-next-line require-jsdoc
  public async getAsset(args: { ticker?: string; assetId?: string }): Promise<Asset> {
    const { context } = this;
    const { ticker, assetId } = args;

    let assetIdValue = assetId;
    if (ticker) {
      assetIdValue = await getAssetIdForTicker(ticker, context);
    }

    return asAsset(assetIdValue!, context);
  }

  /**
   * Retrieve the FungibleAsset or NftCollection that an EVM precompile address exposes, i.e. the
   *   inverse of {@link api/entities/Asset/Fungible!FungibleAsset.evmAddress | FungibleAsset.evmAddress}
   *   and {@link api/entities/Asset/NonFungible/NftCollection!NftCollection.evmAddress | NftCollection.evmAddress}
   *
   * @param args.address - the `0x`-prefixed 20 byte address, in any letter case
   *
   * @throws if the address does not have the layout of an Asset precompile's address, if no Asset
   *   exists with the Asset ID it encodes, or if the kind of precompile it addresses does not match
   *   the type of that Asset: a fungible precompile address for an NFT collection, or a
   *   non-fungible precompile address for a fungible Asset (neither answers on chain)
   */
  public async getAssetFromEvmAddress(args: { address: string }): Promise<Asset> {
    const { context } = this;
    const { address } = args;

    const { assetId, kind } = precompileAddressToAssetId(address);

    const asset = await asAsset(assetId, context);

    if (isNftCollection(asset) !== (kind === 'nonFungible')) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          kind === 'nonFungible'
            ? 'The supplied address is a non-fungible precompile address, but the Asset it encodes is fungible'
            : 'The supplied address is a fungible precompile address, but the Asset it encodes is an NFT collection',
        data: { address, assetId },
      });
    }

    return asset;
  }

  /**
   * Retrieve all of the Assets owned by an Identity
   *
   * @param args.owner - Identity representation or Identity ID as stored in the blockchain
   *
   * @note Assets with unreadable characters in their tickers will be left out
   */
  public async getAssets(args?: { owner: string | Identity }): Promise<Asset[]> {
    const {
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    const did = await getDid(args?.owner, context);
    const rawDid = stringToIdentityId(did, context);

    const entries = await asset.securityTokensOwnedByUser.entries(rawDid);

    const ownedAssets: string[] = [];
    const rawAssetIds: PolymeshPrimitivesAssetAssetId[] = [];

    entries.forEach(([key]) => {
      const rawAssetId = key.args[1];
      rawAssetIds.push(rawAssetId);
      ownedAssets.push(assetIdToString(rawAssetId));
    });
    const ownedDetails = await asset.assets.multi(rawAssetIds);

    return assembleAssetQuery(ownedDetails, ownedAssets, context);
  }

  /**
   * @hidden
   */
  private async getIdFromAssetIdAndTicker(assetId?: string, ticker?: string): Promise<string> {
    const { context } = this;
    let assetIdValue: string;
    if (ticker) {
      assetIdValue = await getAssetIdForTicker(ticker, context);
    } else {
      assetIdValue = asUuid(assetId!);
    }
    return assetIdValue;
  }

  /**
   * Retrieve a FungibleAsset by Asset ID
   *
   * @param args.assetId - Unique identifier of the Fungible Asset
   * @param args.skipExistsCheck - When true, method will not check if Asset exists before returning instance. Defaults to false
   */
  public async getFungibleAsset(args: {
    assetId: string;
    skipExistsCheck?: boolean;
  }): Promise<FungibleAsset>;

  /**
   * Retrieve a FungibleAsset by ticker
   *
   * @param args.ticker - Unique ticker of the Fungible Asset
   *
   * @note The Asset must exist on chain to be retrieved by ticker
   */
  public async getFungibleAsset(args: { ticker: string }): Promise<FungibleAsset>;

  // eslint-disable-next-line require-jsdoc
  public async getFungibleAsset(args: {
    ticker?: string;
    assetId?: string;
    skipExistsCheck?: boolean;
  }): Promise<FungibleAsset> {
    const { ticker, assetId, skipExistsCheck = false } = args;

    const { context } = this;

    const assetIdValue = await this.getIdFromAssetIdAndTicker(assetId, ticker);

    const asset = new FungibleAsset({ assetId: assetIdValue }, context);

    if (!skipExistsCheck) {
      const exists = await asset.exists();

      if (!exists) {
        throw new PolymeshError({
          code: ErrorCode.DataUnavailable,
          message: `There is no Asset with ${ticker ? 'ticker' : 'asset ID'} "${
            ticker ?? assetId
          }"`,
        });
      }
    }

    return asset;
  }

  /**
   * Retrieve an NftCollection by ticker
   *
   * @param args.ticker - Unique ticker of the NftCollection
   *
   * @note The NftCollection must exist on chain to be retrieved by ticker
   */
  public async getNftCollection(args: { ticker: string }): Promise<NftCollection>;

  /**
   * Retrieve an NftCollection by Asset ID
   *
   * @param args.assetId - Unique identifier of the NftCollection
   * @param args.skipExistsCheck - When true, method will not check if the NftCollection exists before returning instance. Defaults to false
   */
  public async getNftCollection(args: {
    assetId: string;
    skipExistsCheck?: boolean;
  }): Promise<NftCollection>;

  // eslint-disable-next-line require-jsdoc
  public async getNftCollection(args: {
    ticker?: string;
    assetId?: string;
    skipExistsCheck?: boolean;
  }): Promise<NftCollection> {
    const { ticker, assetId, skipExistsCheck = false } = args;

    const { context } = this;

    const assetIdValue = await this.getIdFromAssetIdAndTicker(assetId, ticker);

    const collection = new NftCollection({ assetId: assetIdValue }, context);

    if (!skipExistsCheck) {
      const exists = await collection.exists();

      if (!exists) {
        throw new PolymeshError({
          code: ErrorCode.DataUnavailable,
          message: `There is no NftCollection with ${ticker ? 'ticker' : 'asset ID'} "${
            ticker ?? assetId
          }"`,
        });
      }
    }

    return collection;
  }

  /**
   * Search the Assets, or list them all, with what a list needs to show about each
   *
   * @param opts.search - only the Assets with this text in their name or ticker, in any case
   * @param opts.orderBy - how to order the results. Defaults to the Asset's name. The read's own
   *   unique key is appended to whatever is passed, so that paging cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async search(
    opts: MiddlewarePaginationOptions & {
      search?: string;
      orderBy?: AssetsOrderBy | AssetsOrderBy[];
    } = {}
  ): Promise<ResultSet<AssetSummary>> {
    const { context } = this;
    const { search, size, start, orderBy } = opts;

    const {
      data: {
        assets: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assets'>>(
      assetsQuery({ search }, size, start, orderBy)
    );

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map(node => middlewareAssetToAssetSummary(node, context)),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Retrieve the summaries of many Assets at once, from the chain
   *
   * @param args.assets - the Assets, or their Asset IDs or tickers
   *
   * @returns the summaries in the order the Assets were passed, with `null` for an Asset ID or a
   *   ticker that no Asset has
   */
  public getSummaries(args: { assets: (string | Asset)[] }): Promise<(AssetSummary | null)[]> {
    return getAssetSummaries(args.assets, this.context);
  }

  /**
   * Retrieve all the Assets on chain
   *
   * @note `search` also gives a count, an order and what a list needs to show
   * @note supports pagination
   */
  public async get(paginationOpts?: PaginationOptions): Promise<ResultSet<Asset>> {
    const {
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    const { entries, lastKey: next } = await requestPaginated(asset.assets, {
      paginationOpts,
    });

    const assetIds: string[] = [];
    const details: Option<PalletAssetAssetDetails>[] = [];

    entries.forEach(
      ([
        {
          args: [rawAssetId],
        },
        rawDetails,
      ]) => {
        assetIds.push(assetIdToString(rawAssetId));
        details.push(rawDetails);
      }
    );

    const data = assembleAssetQuery(details, assetIds, context);

    return {
      data,
      next,
    };
  }

  /**
   * Retrieve all the Asset Global Metadata on chain. This includes metadata id, name and specs
   */
  public async getGlobalMetadataKeys(): Promise<GlobalMetadataKey[]> {
    const {
      context: {
        polymeshApi: {
          query: {
            asset: { assetMetadataGlobalKeyToName, assetMetadataGlobalSpecs },
          },
        },
      },
    } = this;

    const [keyToNameEntries, specsEntries] = await Promise.all([
      assetMetadataGlobalKeyToName.entries(),
      assetMetadataGlobalSpecs.entries(),
    ]);

    const specsEntryMap = new Map(
      specsEntries.map(
        ([
          {
            args: [rawKeyId],
          },
          rawSpecs,
        ]) => [rawKeyId.toString(), rawSpecs]
      )
    );

    return keyToNameEntries.map(
      ([
        {
          args: [rawId],
        },
        rawName,
      ]) => {
        const rawSpecs = specsEntryMap.get(rawId.toString());

        return {
          id: u64ToBigNumber(rawId),
          name: bytesToString(rawName.unwrap()),
          specs: meshMetadataSpecToMetadataSpec(rawSpecs),
        };
      }
    );
  }

  /**
   * Register a custom asset type
   */
  public registerCustomAssetType: ProcedureMethod<RegisterCustomAssetTypeParams, BigNumber>;

  /**
   * Gets the next custom Asset type Id
   */
  public async getNextCustomAssetTypeId(): Promise<BigNumber> {
    const {
      context: {
        polymeshApi: {
          query: {
            asset: { customTypeIdSequence },
          },
        },
      },
    } = this;

    const rawId = await customTypeIdSequence();

    return u32ToBigNumber(rawId).plus(1);
  }

  /**
   * Transfer funds between two asset holders (Account or Portfolio), which may be owned by the same or different identities.
   *
   * @note When `from` and `to` belong to the same Identity, the funds are moved directly. No Instruction is created, nobody has to affirm, and `undefined` is returned. An Instruction can't have a leg between two holders of one Identity.
   *
   * @note When `from` account is of type account and the caller is the subsidizer of `from` account, there should be allowance available for transfer and for each transfer said amount is decremented.
   *
   * @note When `from` and `to` belong to different identities, this creates a settlement instruction that is immediately affirmed on behalf of `from`. If the caller's identity doesn't also own `to`, the instruction remains pending until the receiver affirms it (a resolved {@link api/entities/Instruction!Instruction | Instruction} is returned in that case). If both sides are affirmed, the transfer settles immediately and `undefined` is returned.
   *
   * @note a secondary Account needs permission over `from` if it is a Portfolio. When `from` and `to` belong to the same Identity, it also needs permission over `to` if that is a Portfolio, from Polymesh 8.1.3.
   */
  public transferFunds: ProcedureMethod<TransferFundsParams, Instruction | undefined>;

  /**
   * Gets the chain-wide rules used to validate ticker registrations
   */
  public async getTickerRegistrationConfig(): Promise<TickerRegistrationConfig> {
    const {
      context: {
        polymeshApi: {
          query: {
            asset: { tickerConfig },
          },
        },
      },
    } = this;

    const { maxTickerLength, registrationLength } = await tickerConfig();

    return {
      maxTickerLength: u8ToBigNumber(maxTickerLength),
      registrationLength: registrationLength.isSome
        ? u64ToBigNumber(registrationLength.unwrap())
        : null,
    };
  }
}
