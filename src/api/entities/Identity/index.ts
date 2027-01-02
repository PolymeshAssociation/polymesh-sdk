import { Option, StorageKey, u64, Vec } from '@polkadot/types';
import { AccountId32 } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesAssetAssetHolder,
  PolymeshPrimitivesIdentityDidRecord,
  PolymeshPrimitivesIdentityId,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { chunk, differenceWith, intersectionWith, uniqBy } from 'lodash';

import { getStakingRewards, getStakingRewardTotals } from '~/api/entities/common/stakingRewards';
import { AssetPermissions } from '~/api/entities/Identity/AssetPermissions';
import { IdentityAuthorizations } from '~/api/entities/Identity/IdentityAuthorizations';
import { Portfolios } from '~/api/entities/Identity/Portfolios';
import {
  Account,
  BaseAsset,
  Checkpoint,
  Context,
  CorporateBallot,
  Entity,
  FungibleAsset,
  Instruction,
  MultiSig,
  Nft,
  NftCollection,
  PolymeshError,
  setMandatoryReceiverAffirmation,
  TickerReservation,
  Venue,
} from '~/internal';
import {
  assetHoldersQuery,
  heldNftsQuery,
  holdingsQuery,
  identityHoldingsQuery,
  nftHoldersQuery,
} from '~/middleware/queries/assets';
import { trustingAssetsQuery } from '~/middleware/queries/claims';
import { openBallotsQuery } from '~/middleware/queries/corporateActions';
import { distributionPaymentsQuery } from '~/middleware/queries/distributions';
import { multiSigsQuery } from '~/middleware/queries/multisigs';
import {
  historicalInstructionsQuery,
  withAllLegsAndAffirmations,
} from '~/middleware/queries/settlements';
import { venuesQuery } from '~/middleware/queries/venues';
import {
  AssetHoldersOrderBy,
  AssetsOrderBy,
  CorporateBallot as MiddlewareCorporateBallot,
  DistributionPaymentsOrderBy,
  HoldingsOrderBy,
  MultiSigsOrderBy,
  Query,
  VenuesOrderBy,
} from '~/middleware/types';
import {
  AffirmationStatus,
  Asset,
  CheckRolesResult,
  DefaultPortfolio,
  DistributionWithDetails,
  ErrorCode,
  FungibleAssetHolding,
  GroupedInstructions,
  GroupedInvolvedInstructions,
  HeldNfts,
  HistoricalInstructionFilters,
  HistoricInstruction,
  IdentityHolding,
  IdentityHoldingPart,
  InstructionsByStatus,
  MiddlewarePaginationOptions,
  MultiSigSigners,
  MultiSigSummary,
  NumberedPortfolio,
  OpenBallot,
  PaginationOptions,
  PermissionedAccount,
  ProcedureMethod,
  ReceivedDistributionPayment,
  ReceivedDistributionPaymentsOptions,
  ReceiverAffirmationRequirement,
  ResultSet,
  Role,
  StakingReward,
  StakingRewardsOptions,
  StakingRewardTotals,
  SubCallback,
  TargetTreatment,
  UnsubCallback,
  VenueSummary,
} from '~/types';
import { Ensured } from '~/types/utils';
import {
  isDidRegistrarRole,
  isIdentityRole,
  isPortfolioCustodianRole,
  isTickerOwnerRole,
  isVenueOwnerRole,
} from '~/utils';
import { MAX_CONCURRENT_REQUESTS, MAX_PAGE_SIZE } from '~/utils/constants';
import {
  accountIdToString,
  assetHolderIdToMeshAssetHolder,
  assetHolderLikeToAssetHolderId,
  assetIdToString,
  assetToMeshAssetId,
  balanceToBigNumber,
  boolToBoolean,
  identityIdToString,
  middlewareAssetToAssetSummary,
  middlewareBallotToCorporateBallotDetails,
  middlewareCorporateActionToCorporateActionParams,
  middlewareDistributionPaymentToReceivedDistributionPayment,
  middlewareHoldingToAssetHolding,
  middlewareInstructionToHistoricInstruction,
  middlewareMultiSigToMultiSigSummary,
  middlewareVenueToVenueSummary,
  portfolioIdToMeshPortfolioId,
  portfolioIdToPortfolio,
  portfolioLikeToPortfolioId,
  stringToAccountId,
  stringToIdentityId,
  transactionPermissionsToTxGroups,
  u64ToBigNumber,
} from '~/utils/conversion';
import {
  asAsset,
  asBaseAsset,
  calculateNextKey,
  createProcedureMethod,
  getAccount,
  getAccounts,
  getAssetIdForMiddleware,
  getAssetIdFromMiddleware,
  getHolderAffirmationStatuses,
  getSecondaryAccountPermissions,
  queryAllMiddlewarePages,
  requestPaginated,
  xor,
} from '~/utils/internal';

/**
 * @hidden
 *
 * Read the ordering from a method that still accepts the `order` it was first published with.
 *
 * The two mean the same thing, so passing both says nothing about which was meant
 */
function orderingFrom<Key>(opts: { order?: Key; orderBy?: Key | Key[] }): Key | Key[] | undefined {
  const { order, orderBy } = opts;

  if (order !== undefined && orderBy !== undefined) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Pass "orderBy" or the deprecated "order", not both',
    });
  }

  return orderBy ?? order;
}

/**
 * Properties that uniquely identify an Identity
 */
export interface UniqueIdentifiers {
  did: string;
}

/**
 * Represents an Identity in the Polymesh blockchain
 */
export class Identity extends Entity<UniqueIdentifiers, string> {
  /**
   * @hidden
   * Checks if a value is of type {@link UniqueIdentifiers}
   */
  public static override isUniqueIdentifiers(identifier: unknown): identifier is UniqueIdentifiers {
    const { did } = identifier as UniqueIdentifiers;

    return typeof did === 'string';
  }

  /**
   * Identity ID as stored in the blockchain
   */
  public did: string;

  // Namespaces
  public authorizations: IdentityAuthorizations;
  public portfolios: Portfolios;
  public assetPermissions: AssetPermissions;

  /**
   * Create an Identity entity
   *
   * @hidden
   */
  constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    const { did } = identifiers;

    this.did = did;
    this.authorizations = new IdentityAuthorizations(this, context);
    this.portfolios = new Portfolios(this, context);
    this.assetPermissions = new AssetPermissions(this, context);

    this.setMandatoryReceiverAffirmation = createProcedureMethod(
      {
        getProcedureAndArgs: args => [setMandatoryReceiverAffirmation, { ...args, did: this.did }],
      },
      context
    );
  }

  /**
   * Check whether this Identity possesses the specified Role
   */
  public async hasRole(role: Role): Promise<boolean> {
    const { context, did } = this;

    if (isTickerOwnerRole(role)) {
      const { ticker } = role;

      const reservation = new TickerReservation({ ticker }, context);
      const { owner } = await reservation.details();

      return owner ? this.isEqual(owner) : false;
    } else if (isDidRegistrarRole(role)) {
      const {
        polymeshApi: { query },
      } = context;

      const rawMembers: Vec<PolymeshPrimitivesIdentityId> =
        await query.didRegistrars.activeMembers();
      const memberDids = rawMembers.map(identityIdToString);

      return memberDids.includes(did);
    } else if (isVenueOwnerRole(role)) {
      const venue = new Venue({ id: role.venueId }, context);

      const { owner } = await venue.details();

      return this.isEqual(owner);
    } else if (isPortfolioCustodianRole(role)) {
      const { portfolioId } = role;

      const portfolio = portfolioIdToPortfolio(portfolioId, context);

      return portfolio.isCustodiedBy();
    } else if (isIdentityRole(role)) {
      return did === role.did;
    }

    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: `Unrecognized role "${JSON.stringify(role)}"`,
    });
  }

  /**
   * Retrieve the balance of a particular Asset by ticker
   *
   * @param args.ticker - Asset ticker
   *
   * @returns Promise that resolves to the Asset balance
   */
  public getAssetBalance(args: { ticker: string }): Promise<BigNumber>;

  /**
   * Retrieve the balance of a particular Asset by Asset ID
   *
   * @param args.assetId - Asset identifier
   *
   * @returns Promise that resolves to the Asset balance
   */
  public getAssetBalance(args: { assetId: string }): Promise<BigNumber>;

  /**
   * Retrieve the balance of a particular Asset by ticker (with subscription support)
   *
   * @param args.ticker - Asset ticker
   * @param callback - Callback function that receives balance updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getAssetBalance(
    args: { ticker: string },
    callback: SubCallback<BigNumber>
  ): Promise<UnsubCallback>;

  /**
   * Retrieve the balance of a particular Asset by Asset ID (with subscription support)
   *
   * @param args.assetId - Asset identifier
   * @param callback - Callback function that receives balance updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getAssetBalance(
    args: { assetId: string },
    callback: SubCallback<BigNumber>
  ): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async getAssetBalance(
    args: { ticker?: string; assetId?: string },
    callback?: SubCallback<BigNumber>
  ): Promise<BigNumber | UnsubCallback> {
    const {
      did,
      context,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
    } = this;
    const { ticker, assetId } = args;

    const baseAsset = await asBaseAsset((assetId ?? ticker)!, context);
    const rawAssetId = assetToMeshAssetId(baseAsset, context);
    const rawIdentityId = stringToIdentityId(did, context);

    const meshAsset = await asset.assets(rawAssetId);

    if (meshAsset.isNone) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: `There is no Asset with ${ticker ? 'ticker' : 'asset ID'} "${ticker ?? assetId}"`,
      });
    }

    if (callback) {
      context.assertSupportsSubscription();

      return asset.balanceOf(rawAssetId, rawIdentityId, res => {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(balanceToBigNumber(res));
      });
    }

    const balance = await asset.balanceOf(rawAssetId, rawIdentityId);

    return balanceToBigNumber(balance);
  }

  /**
   * Check whether this Identity is Governance Committee member
   */
  public async isGcMember(): Promise<boolean> {
    const {
      context: {
        polymeshApi: {
          query: { committeeMembership },
        },
      },
      did,
    } = this;

    const activeMembers = await committeeMembership.activeMembers();
    return activeMembers.map(identityIdToString).includes(did);
  }

  /**
   * Check whether this Identity is a DID Registrar
   */
  public async isDidRegistrar(): Promise<boolean> {
    const {
      context: {
        polymeshApi: { query },
      },
      did,
    } = this;

    const activeMembers = await query.didRegistrars.activeMembers();
    return activeMembers.map(identityIdToString).includes(did);
  }

  /**
   * Retrieve the primary Account associated with the Identity
   *
   * @returns Promise that resolves to the primary Account information
   */
  public async getPrimaryAccount(): Promise<PermissionedAccount>;

  /**
   * Retrieve the primary Account associated with the Identity (with subscription support)
   *
   * @param callback - Callback function that receives primary Account updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public async getPrimaryAccount(
    callback: SubCallback<PermissionedAccount>
  ): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async getPrimaryAccount(
    callback?: SubCallback<PermissionedAccount>
  ): Promise<PermissionedAccount | UnsubCallback> {
    const {
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
      did,
      context,
    } = this;

    const assembleResult = async (
      record: Option<PolymeshPrimitivesIdentityDidRecord>
    ): Promise<PermissionedAccount> => {
      const { primaryKey } = record.unwrap();

      const account = await getAccount(
        {
          address: accountIdToString(primaryKey.unwrap()),
        },
        this.context
      );

      return {
        account,
        permissions: {
          assets: null,
          portfolios: null,
          transactions: null,
          transactionGroups: transactionPermissionsToTxGroups(null),
        },
      };
    };

    const rawDid = stringToIdentityId(did, context);

    if (callback) {
      context.assertSupportsSubscription();

      return identity.didRecords(rawDid, async records => {
        const result = await assembleResult(records);

        await callback(result);
      });
    }

    const didRecords = await identity.didRecords(rawDid);
    return assembleResult(didRecords);
  }

  /**
   * Retrieve a list of all Assets which were held at one point by this Identity
   *
   * @deprecated in favour of {@link getAssetHoldings}, which reports the amount held alongside
   *   each Asset and can exclude the ones held down to zero, or of {@link getHoldingSummaries}, which
   *   also lists NFT collections. This method will be removed in the next major version
   *
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async getHeldAssets(
    opts: MiddlewarePaginationOptions & {
      /**
       * @deprecated in favour of `orderBy`, which every other read is ordered by. Passing both
       *   throws
       */
      order?: AssetHoldersOrderBy;
      orderBy?: AssetHoldersOrderBy | AssetHoldersOrderBy[];
    } = {}
  ): Promise<ResultSet<FungibleAsset>> {
    const { context, did } = this;

    const { size, start } = opts;
    const ordering = orderingFrom(opts);

    const {
      data: {
        assetHolders: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetHolders'>>(
      assetHoldersQuery(
        {
          identityId: did,
        },
        size,
        start,
        ordering
      )
    );
    const count = new BigNumber(totalCount);

    const data = nodes.map(
      ({ asset }) => new FungibleAsset({ assetId: getAssetIdFromMiddleware(asset!.id) }, context)
    );

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * Retrieve everything this Identity holds or has held in one list, fungible Assets and NFT
   *   collections alike, with what a list needs to show about each. Pass `heldNow` for only what it
   *   holds now
   *
   * @param opts.search - only the Assets with this text in their name or ticker, in any case
   * @param opts.heldNow - exclude what the Identity no longer holds any of. The indexer keeps a
   *   holding once it has existed, so by default an Asset held at any point is returned, with an
   *   `amount` and an `nftCount` of 0
   * @param opts.orderBy - how to order the results. Defaults to the Asset's name. The read's own
   *   unique key is appended to whatever is passed, so that paging cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note this is the read for a list of what an Identity holds. {@link getAssetHoldings} and
   *   {@link getHeldNfts} give only the amount of each fungible Asset, or the number of NFTs of each
   *   collection, and can order by it
   * @note {@link getHoldingBreakdown} divides one of them by portfolio and Account
   */
  public async getHoldingSummaries(
    opts: MiddlewarePaginationOptions & {
      search?: string;
      heldNow?: boolean;
      orderBy?: AssetsOrderBy | AssetsOrderBy[];
    } = {}
  ): Promise<ResultSet<IdentityHolding>> {
    const { context, did } = this;
    const { search, heldNow, size, start, orderBy } = opts;

    const {
      data: {
        assets: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assets'>>(
      identityHoldingsQuery({ identityId: did, heldNow, search }, size, start, orderBy)
    );

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map(node => {
        // the query only matches Assets the Identity has a holding of
        const { amount, nftCount } = node.holders.nodes[0]!;

        return {
          ...middlewareAssetToAssetSummary(node, context),
          amount: new BigNumber(amount).shiftedBy(-6),
          nftCount: new BigNumber(nftCount),
        };
      }),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Retrieve how this Identity's holding of an Asset is divided between its portfolios and Accounts,
   *   with the part of each that is frozen
   *
   * @param opts.asset - the Asset, or its Asset ID or ticker
   * @param opts.orderBy - how to order the results. Defaults to the largest balance first. The
   *   read's own unique key is appended to whatever is passed, so that paging cannot repeat or skip
   *   a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note a holder that holds nothing, has nothing frozen and is not frozen outright is left out
   * @note {@link getHeldNftsOfCollection} lists the NFTs themselves
   */
  public async getHoldingBreakdown(
    opts: MiddlewarePaginationOptions & {
      asset: string | Asset;
      orderBy?: HoldingsOrderBy | HoldingsOrderBy[];
    }
  ): Promise<ResultSet<IdentityHoldingPart>> {
    const { context, did } = this;
    const { asset, size, start, orderBy } = opts;

    const assetId = await getAssetIdForMiddleware(asset, context);

    const {
      data: {
        holdings: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'holdings'>>(
      holdingsQuery({ assetId, identityId: did }, size, start, orderBy)
    );

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map(node => ({
        ...middlewareHoldingToAssetHolding(node, context),
        nftCount: new BigNumber(node.nftCount),
        frozenNftCount: new BigNumber(node.frozenNftCount),
      })),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Retrieve the fungible Assets held by this Identity, with the amount held of each
   *
   * @param opts.heldNow - exclude Assets the Identity has transferred away in full. The indexer
   *   keeps a holding once it has existed, so by default an Asset held at any point is returned,
   *   with an `amount` of 0
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note {@link getHoldingSummaries} lists NFT collections too, with the name, ticker and other details
   *   of each Asset
   */
  public async getAssetHoldings(
    opts: MiddlewarePaginationOptions & {
      heldNow?: boolean;
      orderBy?: AssetHoldersOrderBy | AssetHoldersOrderBy[];
    } = {}
  ): Promise<ResultSet<FungibleAssetHolding>> {
    const { context, did } = this;

    const { size, start, orderBy, heldNow } = opts;

    const {
      data: {
        assetHolders: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetHolders'>>(
      assetHoldersQuery(
        {
          identityId: did,
          ...(heldNow && { amount: '0' }),
        },
        size,
        start,
        orderBy
      )
    );

    const count = new BigNumber(totalCount);

    const data = nodes.map(({ asset, amount }) => ({
      asset: new FungibleAsset({ assetId: getAssetIdFromMiddleware(asset!.id) }, context),
      amount: new BigNumber(amount).shiftedBy(-6),
    }));

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * Retrieve a list of all NftCollections which were held at one point by this Identity
   *
   * @param opts.heldNow - exclude collections the Identity no longer holds any NFT of. The
   *   indexer keeps a holding once it has existed, so by default a collection held at any point
   *   is returned, with an `nftCount` of 0
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note {@link getHeldNftsOfCollection} lists the NFTs held in a collection
   * @note {@link getHoldingSummaries} lists fungible Assets too, with the name, ticker and other details
   *   of each Asset
   */
  public async getHeldNfts(
    opts: MiddlewarePaginationOptions & {
      heldNow?: boolean;
      /**
       * @deprecated in favour of `orderBy`, which every other read is ordered by. Passing both
       *   throws
       */
      order?: AssetHoldersOrderBy;
      orderBy?: AssetHoldersOrderBy | AssetHoldersOrderBy[];
    } = {}
  ): Promise<ResultSet<HeldNfts>> {
    const { context, did } = this;

    const { size, start, heldNow } = opts;
    const ordering = orderingFrom(opts);

    const {
      data: {
        assetHolders: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetHolders'>>(
      nftHoldersQuery({ identityId: did, heldNow }, size, start, ordering)
    );

    const count = new BigNumber(totalCount);

    const data = nodes.map(({ asset, nftCount }) => ({
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      collection: new NftCollection({ assetId: getAssetIdFromMiddleware(asset!.id) }, context),
      nftCount: new BigNumber(nftCount),
    }));

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * Retrieve the NFTs this Identity holds in a collection, in any of its portfolios or Accounts
   *
   * @param opts.collection - the NFT collection, or its Asset ID or ticker
   *
   * @throws if the Asset ID or ticker names an Asset that is not an NFT collection
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note {@link api/entities/Asset/NonFungible/NftCollection!NftCollection.getNfts | nftCollection.getNfts} lists the same
   *   NFTs when given this Identity, with the portfolio or Account that holds each, in any order
   */
  public async getHeldNftsOfCollection(
    opts: MiddlewarePaginationOptions & { collection: string | NftCollection }
  ): Promise<ResultSet<Nft>> {
    const { context, did } = this;
    const { collection, size, start } = opts;

    const middlewareAssetId = await getAssetIdForMiddleware(collection, context);
    const assetId = getAssetIdFromMiddleware(middlewareAssetId);

    // an Asset ID or ticker can name a fungible Asset, which would read as holding no NFTs
    if (!(collection instanceof NftCollection)) {
      const isCollection = await new NftCollection({ assetId }, context).exists();

      if (!isCollection) {
        throw new PolymeshError({
          code: ErrorCode.ValidationError,
          message: 'The Asset is not an NFT collection',
          data: { assetId },
        });
      }
    }

    const {
      data: {
        nfts: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'nfts'>>(
      heldNftsQuery({ identityId: did, assetId: middlewareAssetId }, size, start)
    );

    const count = new BigNumber(totalCount);
    const data = nodes.map(({ nftId }) => new Nft({ assetId, id: new BigNumber(nftId) }, context));
    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * Check whether this Identity possesses all specified roles
   */
  public async checkRoles(roles: Role[]): Promise<CheckRolesResult> {
    const roleChecks = await Promise.all(
      roles.map(async role => {
        const hasRole = await this.hasRole(role);
        return { role, hasRole };
      })
    );
    const missingRoles = roleChecks.filter(r => !r.hasRole).map(r => r.role);

    if (missingRoles.length) {
      return {
        missingRoles,
        result: false,
      };
    }

    return {
      result: true,
    };
  }

  /**
   * Get the list of Assets for which this Identity is a trusted claim issuer: fungible Assets and
   *   NFT collections
   *
   * @note uses the middlewareV2
   */
  public async getTrustingAssets(): Promise<(FungibleAsset | NftCollection)[]> {
    const { context, did } = this;

    const nodes = await queryAllMiddlewarePages(
      context,
      (size, start) => trustingAssetsQuery({ issuer: did }, size, start),
      'trustedClaimIssuers'
    );

    return nodes.map(({ asset }) => {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const { id, isNftCollection } = asset!;
      const assetId = getAssetIdFromMiddleware(id);

      return isNftCollection
        ? new NftCollection({ assetId }, context)
        : new FungibleAsset({ assetId }, context);
    });
  }

  /**
   * Retrieve all Venues created by this Identity
   */
  public async getVenues(): Promise<Venue[]> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      did,
      context,
    } = this;

    const assembleResult = (ids: u64[]): Venue[] =>
      ids.map(id => new Venue({ id: u64ToBigNumber(id) }, context));

    const rawDid = stringToIdentityId(did, context);

    const venueIdsKeys = await settlement.userVenues.keys(rawDid);
    const venueIds = venueIdsKeys.map(key => {
      return key.args[1];
    });

    return assembleResult(venueIds);
  }

  /**
   * Retrieve a page of the Venues this Identity owns, with what a list needs to show about each,
   *   newest first by default
   *
   * @param opts.orderBy - order of the results
   * @param opts.size - page size
   * @param opts.start - page offset
   *
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async getVenueSummaries(
    opts: MiddlewarePaginationOptions & { orderBy?: VenuesOrderBy | VenuesOrderBy[] } = {}
  ): Promise<ResultSet<VenueSummary>> {
    const { did, context } = this;
    const { size, start, orderBy } = opts;

    const {
      data: {
        venues: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'venues'>>(
      venuesQuery({ ownerId: did }, size, start, orderBy)
    );

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map(node => middlewareVenueToVenueSummary(node, context)),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Retrieve all Instructions where this Identity is either the custodian of one or more portfolios in the legs or owns one or more accounts in the legs,
   *   grouped by status
   */
  public async getInstructions(): Promise<GroupedInstructions> {
    const { portfolios } = this;

    const [ownedPortfolios, primaryAccount, secondaryPermissionedAccounts] = await Promise.all([
      portfolios.getPortfolios(),
      this.getPrimaryAccount(),
      this.getSecondaryAccounts(),
    ]);

    const [{ inCustody: ownedCustodiedPortfolios }, { data: custodiedPortfolios }] =
      await Promise.all([
        this.splitByCustody(ownedPortfolios),
        portfolios.getCustodiedPortfolios(),
      ]);

    const secondaryAccounts = secondaryPermissionedAccounts.data.map(({ account }) => account);

    const allHolders = [
      ...ownedCustodiedPortfolios,
      ...custodiedPortfolios,
      primaryAccount.account,
      ...secondaryAccounts,
    ];

    const { affirmed, pending, failed } = await this.assembleGroupedInstructions(allHolders);

    return {
      affirmed: differenceWith(affirmed, pending, (obj1, obj2) => obj1.id.eq(obj2.id)),
      pending,
      failed,
    };
  }

  /**
   * @hidden
   *
   * Split Portfolios owned by this Identity into those in its own custody and those in someone else's
   *
   * @note the Portfolios have to come from the chain, since this doesn't check that they exist
   */
  private async splitByCustody(ownedPortfolios: (DefaultPortfolio | NumberedPortfolio)[]): Promise<{
    inCustody: (DefaultPortfolio | NumberedPortfolio)[];
    others: (DefaultPortfolio | NumberedPortfolio)[];
  }> {
    const { did, context } = this;

    const rawCustodians = await context.polymeshApi.query.portfolio.portfolioCustodian.multi(
      ownedPortfolios.map(portfolio =>
        portfolioIdToMeshPortfolioId(portfolioLikeToPortfolioId(portfolio), context)
      )
    );

    const inCustody: (DefaultPortfolio | NumberedPortfolio)[] = [];
    const others: (DefaultPortfolio | NumberedPortfolio)[] = [];

    ownedPortfolios.forEach((portfolio, index) => {
      // set only when the custodian isn't the owner
      const rawCustodian = rawCustodians[index]!;
      const isOwn = rawCustodian.isNone || identityIdToString(rawCustodian.unwrap()) === did;

      (isOwn ? inCustody : others).push(portfolio);
    });

    return { inCustody, others };
  }

  /**
   * Get all the instructions grouped by status, where given portfolios are involved
   *
   * @hidden
   */
  private async assembleGroupedInstructions(
    accountHolders: (DefaultPortfolio | NumberedPortfolio | Account)[]
  ): Promise<GroupedInstructions> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      context,
    } = this;

    const affirmed: Instruction[] = [];
    const pending: Instruction[] = [];
    const failed: Instruction[] = [];

    const affirmationKeys: StorageKey<[PolymeshPrimitivesAssetAssetHolder, u64]>[] = [];

    for (const holderChunk of chunk(accountHolders, MAX_CONCURRENT_REQUESTS)) {
      // the chain can only list the affirmations of one holder at a time. Each chunk waits for the
      // last, so no more than MAX_CONCURRENT_REQUESTS reads are in flight
      const keysRequest = Promise.all(
        holderChunk.map(holder =>
          settlement.userAffirmations.keys(
            assetHolderIdToMeshAssetHolder(assetHolderLikeToAssetHolderId(holder), context)
          )
        )
      );
      const keys = await keysRequest; // NOSONAR

      affirmationKeys.push(...keys.flat());
    }

    if (!affirmationKeys.length) {
      return { affirmed, pending, failed };
    }

    const instructionIds = uniqBy(
      affirmationKeys.map(({ args: [, id] }) => id),
      id => id.toString()
    );

    const [affirmationStatuses, instructionStatuses] = await Promise.all([
      getHolderAffirmationStatuses(
        affirmationKeys.map(({ args }) => args),
        context
      ),
      settlement.instructionStatuses.multi(instructionIds),
    ]);

    const statusById = new Map(
      instructionIds.map((id, index) => [id.toString(), instructionStatuses[index]!])
    );

    const uniqueAffirmations = uniqBy(
      affirmationKeys.map(({ args: [, id] }, index) => ({
        id,
        affirmationStatus: affirmationStatuses[index]!,
      })),
      ({ id, affirmationStatus }) => `${id.toString()}-${affirmationStatus}`
    );

    uniqueAffirmations.forEach(({ id, affirmationStatus }) => {
      const instruction = new Instruction({ id: u64ToBigNumber(id) }, context);
      const status = statusById.get(id.toString())!;

      if (status.isFailed) {
        failed.push(instruction);
      } else if (affirmationStatus === AffirmationStatus.Affirmed) {
        affirmed.push(instruction);
      } else if (status.isPending) {
        pending.push(instruction);
      }
    });

    return {
      affirmed,
      pending,
      // listed once for each affirmation status its holders have
      failed: uniqBy(failed, ({ id }) => id.toString()),
    };
  }

  /**
   * Retrieve all Instructions where this Identity is a participant (owner/custodian),
   *   grouped by the role of the Identity and Instruction status
   */
  public async getInvolvedInstructions(): Promise<GroupedInvolvedInstructions> {
    const { portfolios } = this;

    const [
      allPortfolios,
      { data: custodiedPortfolios },
      primaryAccount,
      { data: secondaryPermissionedAccounts },
    ] = await Promise.all([
      portfolios.getPortfolios(),
      portfolios.getCustodiedPortfolios(),
      this.getPrimaryAccount(),
      this.getSecondaryAccounts(),
    ]);

    const { inCustody: ownedCustodiedPortfolios, others: ownedPortfolios } =
      await this.splitByCustody(allPortfolios);

    const secondaryAccounts = secondaryPermissionedAccounts.map(({ account }) => account);

    /**
     * This gathers all the partiallyAffirmed Instructions as the intersection of pending + affirmed.
     * These partiallyAffirmed ones, are then removed from the affirmed and pending to get the unique sets.
     */
    const assembleResult = ({
      affirmed,
      pending,
      failed,
    }: GroupedInstructions): InstructionsByStatus => {
      const partiallyAffirmed = intersectionWith(affirmed, pending, (obj1, obj2) =>
        obj1.id.eq(obj2.id)
      );

      return {
        affirmed: differenceWith(affirmed, partiallyAffirmed, (obj1, obj2) => obj1.id.eq(obj2.id)),
        pending: differenceWith(pending, partiallyAffirmed, (obj1, obj2) => obj1.id.eq(obj2.id)),
        partiallyAffirmed,
        failed,
      };
    };

    const [owned, custodied] = await Promise.all([
      this.assembleGroupedInstructions([
        ...ownedPortfolios,
        primaryAccount.account,
        ...secondaryAccounts,
      ]),
      this.assembleGroupedInstructions([...ownedCustodiedPortfolios, ...custodiedPortfolios]),
    ]);

    return {
      owned: assembleResult(owned),
      custodied: assembleResult(custodied),
    };
  }

  /**
   * Check whether secondary Accounts are frozen
   *
   * @returns Promise that resolves to true if secondary accounts are frozen, false otherwise
   */
  public areSecondaryAccountsFrozen(): Promise<boolean>;

  /**
   * Check whether secondary Accounts are frozen (with subscription support)
   *
   * @param callback - Callback function that receives frozen status updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public areSecondaryAccountsFrozen(callback: SubCallback<boolean>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async areSecondaryAccountsFrozen(
    callback?: SubCallback<boolean>
  ): Promise<boolean | UnsubCallback> {
    const {
      did,
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
      context,
    } = this;

    const rawIdentityId = stringToIdentityId(did, context);

    if (callback) {
      context.assertSupportsSubscription();

      return identity.isDidFrozen(rawIdentityId, frozen => {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(boolToBoolean(frozen));
      });
    }

    const result = await identity.isDidFrozen(rawIdentityId);

    return boolToBoolean(result);
  }

  /**
   * Retrieve every Dividend Distribution for which this Identity is eligible and hasn't been paid
   *
   * @note uses the middleware
   * @note this query can be potentially **SLOW** depending on which Assets this Identity has held
   */
  public async getPendingDistributions(): Promise<DistributionWithDetails[]> {
    const { context } = this;
    let assets: FungibleAsset[] = [];
    let allFetched = false;
    let start: BigNumber | undefined;

    while (!allFetched) {
      const { data, next } = await this.getAssetHoldings({
        size: MAX_PAGE_SIZE,
        start,
      });
      start = next ? new BigNumber(next) : undefined;
      allFetched = !next;
      assets = [...assets, ...data.map(({ asset }) => asset)];
    }

    const distributions = await context.getDividendDistributionsForAssets({ assets });

    const now = new Date();

    /*
     * We filter distributions out if:
     *   - They have expired
     *   - They have not begun
     *   - They owe this Identity nothing: it isn't a target, or held none of the Asset on the
     *     record date
     *   - This Identity has already been paid
     */
    const distributionChecks = await Promise.all(
      distributions.map(async ({ distribution }) => {
        const { expiryDate, paymentDate } = distribution;

        const isExpired = expiryDate && expiryDate < now;
        const hasNotStarted = paymentDate > now;

        // whether it was paid takes one read, and `getParticipant` takes several
        if (isExpired || hasNotStarted || (await distribution.isPaidTo(this))) {
          return false;
        }

        const participant = await distribution.getParticipant({ identity: this });

        return !!participant;
      })
    );
    return distributions.filter((_, i) => distributionChecks[i]);
  }

  /**
   * Retrieve every Ballot that is open and that this Identity can vote in but has not, the first to
   *   close first. Those it is not targeted by, or has no voting power in, are left out
   *
   * @param opts.includeVoted - also the ones it has voted in, since a vote can be changed for as long
   *   as the Ballot is open. Defaults to false
   *
   * @note uses the middleware V2, and reads the voting power from the chain
   */
  public async getPendingBallots(opts: { includeVoted?: boolean } = {}): Promise<OpenBallot[]> {
    const { context, did } = this;
    const { includeVoted } = opts;
    const now = new Date().toISOString();

    const nodes = await queryAllMiddlewarePages(
      context,
      (size, start) => openBallotsQuery({ identityId: did, now, includeVoted }, size, start),
      'corporateBallots'
    );

    const ballots = nodes
      // the middleware has no Corporate Action for a Ballot when it did not index its creation
      .filter(({ corporateAction }) => corporateAction)
      .map(node => {
        const { asset, corporateAction } = node as Ensured<
          MiddlewareCorporateBallot,
          'asset' | 'corporateAction'
        >;
        const { localId } = corporateAction;
        const assetSummary = middlewareAssetToAssetSummary(asset, context);

        return {
          ballot: new CorporateBallot(
            {
              id: new BigNumber(localId),
              assetId: assetSummary.asset.id,
              ...middlewareCorporateActionToCorporateActionParams(corporateAction, context),
            },
            context
          ),
          details: middlewareBallotToCorporateBallotDetails(node),
          assetSummary,
          hasVoted: node.votes.totalCount > 0,
        };
      })
      .filter(({ ballot: { targets } }) =>
        xor(
          targets.identities.some(identity => identity.isEqual(this)),
          targets.treatment === TargetTreatment.Exclude
        )
      );

    const powers = await Promise.all(ballots.map(({ ballot }) => this.getVotingPower(ballot)));

    return ballots
      .map((row, index) => ({ ...row, votingPower: powers[index]! }))
      .filter(({ votingPower }) => votingPower.gt(0));
  }

  /**
   * @hidden
   *
   * What this Identity can vote with in a Ballot. The chain uses the balance at the record date, or
   *   the current one for as long as its Checkpoint does not exist
   *
   * @note zero if the Corporate Action was removed and the middleware has not processed that yet
   */
  private async getVotingPower(ballot: CorporateBallot): Promise<BigNumber> {
    let checkpoint;

    try {
      checkpoint = await ballot.checkpoint();
    } catch (err) {
      if (err instanceof PolymeshError && err.code === ErrorCode.DataUnavailable) {
        return new BigNumber(0);
      }

      throw err;
    }

    return checkpoint instanceof Checkpoint
      ? checkpoint.balance({ identity: this })
      : this.getAssetBalance({ assetId: ballot.asset.id });
  }

  /**
   * Retrieve the staking rewards the chain has paid to the stash Accounts of this Identity, a page
   *   at a time. A reward counts for the Identity the stash had when it was paid
   *
   * @param opts - the eras and the validator to keep the rewards of, the page and the order, newest
   *   first by default: see `StakingRewardsOptions`
   *
   * @note uses the middleware V2
   * @note supports pagination
   */
  public getStakingRewards(opts: StakingRewardsOptions = {}): Promise<ResultSet<StakingReward>> {
    return getStakingRewards(this.context, { identityId: this.did }, opts);
  }

  /**
   * Add up the staking rewards the chain has paid to the stash Accounts of this Identity, in all and
   *   by era and validator. A reward counts for the Identity the stash had when it was paid
   *
   * @param opts.eras - only the rewards for the eras in this range
   * @param opts.validator - only the rewards of this validator's payouts
   *
   * @note uses the middleware V2
   */
  public getStakingRewardTotals(
    opts: Pick<StakingRewardsOptions, 'eras' | 'validator'> = {}
  ): Promise<StakingRewardTotals> {
    return getStakingRewardTotals(this.context, { identityId: this.did }, opts);
  }

  /**
   * Retrieve the payments this Identity has received from Dividend Distributions, across every
   *   Asset, each with the terms of its distribution
   *
   * @param opts - the Asset, distribution and currency to keep the payments of, the page and the
   *   order, newest first by default: see `ReceivedDistributionPaymentsOptions`
   *
   * @throws if `distributionId` is passed without `asset`
   *
   * @note a reclaim of what a distribution had left, which the middleware stores as a payment to the
   *   agent who took it back, is not a payment to a holder and is left out
   * @note uses the middleware V2
   * @note supports pagination
   */
  public async getDistributionPayments(
    opts: ReceivedDistributionPaymentsOptions = {}
  ): Promise<ResultSet<ReceivedDistributionPayment>> {
    const { context, did } = this;
    const {
      size,
      start,
      orderBy = DistributionPaymentsOrderBy.IdDesc,
      asset,
      distributionId,
      currency,
    } = opts;

    if (distributionId && !asset) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'A distribution ID is only unique within its Asset: pass the Asset too',
      });
    }

    // an empty Asset or currency is not given, as in holder history
    const [assetId, currencyId] = await Promise.all([
      asset ? getAssetIdForMiddleware(asset, context) : undefined,
      currency ? getAssetIdForMiddleware(currency, context) : undefined,
    ]);

    // a distribution's middleware ID is `<asset>/<local ID>`, which also names its Asset
    const filters = distributionId
      ? { targetId: did, distributionId: `${assetId}/${distributionId.toString()}`, currencyId }
      : { targetId: did, assetId, currencyId };

    const {
      data: {
        distributionPayments: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'distributionPayments'>>(
      distributionPaymentsQuery(filters, size, start, orderBy)
    );

    const count = new BigNumber(totalCount);
    const data = nodes.map(node =>
      middlewareDistributionPaymentToReceivedDistributionPayment(node, context)
    );

    return {
      data,
      next: calculateNextKey(count, data.length, start),
      count,
    };
  }

  /**
   * Get the list of secondary Accounts related to the Identity
   *
   * @param paginationOpts - Options for pagination
   *
   * @returns Promise that resolves to a paginated result of secondary accounts
   *
   * @note supports pagination
   */
  public async getSecondaryAccounts(
    paginationOpts?: PaginationOptions
  ): Promise<ResultSet<PermissionedAccount>>;

  /**
   * Get the list of secondary Accounts related to the Identity (with subscription support)
   *
   * @param callback - Callback function that receives secondary account updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public async getSecondaryAccounts(
    callback: SubCallback<PermissionedAccount[]>
  ): Promise<UnsubCallback>;

  /**
   * Get the list of secondary Accounts related to the Identity (with pagination and subscription support)
   *
   * @param paginationOpts - Options for pagination
   * @param callback - Callback function that receives secondary account updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note supports pagination
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getSecondaryAccounts(
    paginationOpts: PaginationOptions,
    callback: SubCallback<PermissionedAccount[]>
  ): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async getSecondaryAccounts(
    args?: PaginationOptions | SubCallback<PermissionedAccount[]>,
    callback?: SubCallback<PermissionedAccount[]>
  ): Promise<ResultSet<PermissionedAccount> | UnsubCallback> {
    const {
      did,
      context,
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
    } = this;

    let opts;
    let cb: SubCallback<PermissionedAccount[]> | undefined = callback;
    switch (typeof args) {
      case 'undefined': {
        break;
      }
      case 'function': {
        cb = args;
        break;
      }
      default: {
        opts = args;
        break;
      }
    }

    const { entries: keys, lastKey: next } = await requestPaginated(identity.didKeys, {
      arg: did,
      paginationOpts: opts,
    });
    const accounts = await getAccounts(
      keys.map(([key]) => accountIdToString(key.args[1])),
      context
    );

    if (cb) {
      context.assertSupportsSubscription();

      return getSecondaryAccountPermissions({ accounts }, context, cb);
    }

    const data = await getSecondaryAccountPermissions({ accounts }, context);
    return {
      data,
      next,
    };
  }

  /**
   * Determine whether this Identity exists on chain
   *
   * @note asset Identities aren't considered to exist for this check
   */
  public async exists(): Promise<boolean> {
    const { did, context } = this;

    const didRecord = await context.polymeshApi.query.identity.didRecords(
      stringToIdentityId(did, context)
    );

    if (didRecord.isNone) {
      return false;
    }

    const record = didRecord.unwrap();

    if (record.primaryKey.isNone) {
      return false;
    }

    return true;
  }

  /**
   * Return the Identity's DID
   */
  public toHuman(): string {
    return this.did;
  }

  /**
   * Retrieve all Instructions this Identity is a party to, newest first unless `filter.orderBy` says
   *   otherwise
   *
   * @param filter.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   * @param filter.size - page size
   * @param filter.start - page offset
   *
   * @note Instructions this Identity is only involved in as the custodian of a portfolio are not
   *   included (see {@link api/client/types!HistoricalInstructionFilters.party | party})
   * @note uses the middleware V2
   * @note supports pagination
   */
  public async getHistoricalInstructions(
    filter?: Omit<HistoricalInstructionFilters, 'identity'>
  ): Promise<ResultSet<HistoricInstruction>> {
    const { context, did } = this;

    const query = await historicalInstructionsQuery(
      { ...filter, identity: did },
      context,
      filter?.orderBy
    );

    const {
      data: {
        instructions: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'instructions'>>(query);

    const instructionsResult = await withAllLegsAndAffirmations(nodes, context);

    const count = new BigNumber(totalCount);
    const next = calculateNextKey(count, instructionsResult.length, filter?.start);

    return {
      data: instructionsResult.map(instruction =>
        middlewareInstructionToHistoricInstruction(instruction, context)
      ),
      next,
      count,
    };
  }

  /**
   * Returns a list of all assets this Identity has pre-approved. These assets will not require affirmation when being received in settlements
   */
  public async preApprovedAssets(paginationOpts?: PaginationOptions): Promise<ResultSet<Asset>> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
    } = this;

    const rawDid = stringToIdentityId(this.did, context);

    const { entries, lastKey: next } = await requestPaginated(asset.preApprovedAsset, {
      arg: rawDid,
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
   * Returns whether or not this Identity has pre-approved a particular asset
   */
  public async isAssetPreApproved(asset: BaseAsset | string): Promise<boolean> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { asset: assetQuery },
        },
      },
    } = this;

    const baseAsset = await asBaseAsset(asset, context);
    const rawAssetId = assetToMeshAssetId(baseAsset, context);

    const rawDid = stringToIdentityId(this.did, context);

    const rawIsApproved = await assetQuery.preApprovedAsset(rawDid, rawAssetId);

    return boolToBoolean(rawIsApproved);
  }

  /**
   * Returns whether or not this Identity has opted in to mandatory receiver affirmation.
   * When `true`, the identity must explicitly affirm incoming asset transfer in settlements
   * unless an asset level or portfolio level exemption applies.
   */
  public async isMandatoryReceiverAffirmationEnabled(): Promise<boolean> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
    } = this;

    const rawDid = stringToIdentityId(this.did, context);

    const rawValue = await settlement.mandatoryReceiverAffirmation(rawDid);

    return boolToBoolean(rawValue);
  }

  /**
   * Enable or disable mandatory receiver affirmation for incoming settlement transfers.
   * When enabled (`ReceiverAffirmationRequirement.Required`), the signing identity must explicitly affirm
   * any incoming asset transfer unless an asset level or portfolio level exemption applies.
   * When disabled (`ReceiverAffirmationRequirement.Automatic`), all incoming transfers are auto-affirmed.
   */
  public setMandatoryReceiverAffirmation: ProcedureMethod<
    { requirement: ReceiverAffirmationRequirement },
    void
  >;

  /**
   * Retrieve a page of the MultiSigs this Identity created or is the admin of, with what a list
   *   needs to show about each, newest first by default
   *
   * @param opts.orderBy - order of the results
   * @param opts.size - page size
   * @param opts.start - page offset
   *
   * @note uses the middlewareV2, except for the admin and the payer, which are read from the chain
   * @note supports pagination
   * @note only the Identity that created a MultiSig can be its payer, so this covers every MultiSig
   *   that {@link getMultiSigSigners} finds, and also those this Identity created and no longer
   *   pays for
   */
  public async getMultiSigs(
    opts: MiddlewarePaginationOptions & { orderBy?: MultiSigsOrderBy | MultiSigsOrderBy[] } = {}
  ): Promise<ResultSet<MultiSigSummary>> {
    const {
      did,
      context,
      context: {
        polymeshApi: {
          query: { multiSig },
        },
      },
    } = this;
    const { size, start, orderBy } = opts;

    const {
      data: {
        multiSigs: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'multiSigs'>>(
      multiSigsQuery({ identityId: did }, size, start, orderBy)
    );

    const rawAddresses = nodes.map(({ accountId }) => stringToAccountId(accountId, context));
    const [rawAdmins, rawPayers] = nodes.length
      ? await Promise.all([
          multiSig.adminDid.multi(rawAddresses),
          multiSig.payingDid.multi(rawAddresses),
        ])
      : [[], []];

    const toIdentity = (rawDid: Option<PolymeshPrimitivesIdentityId>): Identity | null =>
      rawDid.isSome ? new Identity({ did: identityIdToString(rawDid.unwrap()) }, context) : null;

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map((node, index) => ({
        ...middlewareMultiSigToMultiSigSummary(node, context),
        admin: toIdentity(rawAdmins[index]!),
        payer: toIdentity(rawPayers[index]!),
      })),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Returns the list of MultiSig accounts along with their signatories this identity has responsibility for.
   * The roles possible are:
   * - Admin: The identity is able to unilaterally modify the MultiSig properties, such as the signers and signatures required for a proposal
   * - Payer: The identity's primary key will be deducted any POLYX fees the MultiSig may incur
   *
   * @note this query can be potentially **SLOW** depending on the number of MultiSigs present on the chain
   */
  public async getMultiSigSigners(): Promise<MultiSigSigners[]> {
    const {
      context,
      context: {
        polymeshApi: { query },
      },
      did,
    } = this;

    type Entry = [{ args: [AccountId32] }, Option<PolymeshPrimitivesIdentityId>];
    const rawAdmins = await query.multiSig.adminDid.entries();

    const adminForMultiSigs = rawAdmins
      .filter(([, rawIdentityId]: Entry) => {
        const identity = identityIdToString(rawIdentityId.unwrap());
        return identity === did;
      })
      .map(
        ([
          {
            args: [rawMultiSigAccount],
          },
        ]) => {
          return accountIdToString(rawMultiSigAccount);
        }
      );

    const rawPayers = await query.multiSig.payingDid.entries();
    const payerForMultiSigs = rawPayers
      .filter(([, rawIdentityId]: Entry) => {
        const identity = identityIdToString(rawIdentityId.unwrap());
        return identity === did;
      })
      .map(
        ([
          {
            args: [rawMultiSigAccount],
          },
        ]) => {
          return accountIdToString(rawMultiSigAccount);
        }
      );

    const multiSigs = [...new Set([...adminForMultiSigs, ...payerForMultiSigs])].map(
      address => new MultiSig({ address }, context)
    );

    const signers = await Promise.all(
      multiSigs.map(async ({ address }) => {
        const rawAccountId = stringToAccountId(address, context);

        const rawSigners = await query.multiSig.multiSigSigners.entries(rawAccountId);

        return rawSigners.map(
          ([
            {
              args: [, rawAddress],
            },
          ]) => {
            const signerAddress = accountIdToString(rawAddress);

            return new Account({ address: signerAddress }, context);
          }
        );
      })
    );

    return multiSigs.map((multiSig, i) => ({
      signerFor: multiSig,
      signers: signers[i]!,
      isAdmin: adminForMultiSigs.some(address => address === multiSig.address),
      isPayer: payerForMultiSigs.some(address => address === multiSig.address),
    }));
  }

  /**
   * Returns the off chain authorization nonce for this Identity
   */
  public async getOffChainAuthorizationNonce(): Promise<BigNumber> {
    const {
      context,
      context: {
        polymeshApi: {
          query: {
            identity: { offChainAuthorizationNonce },
          },
        },
      },
      did,
    } = this;

    const rawDid = stringToIdentityId(did, context);

    const rawNonce = await offChainAuthorizationNonce(rawDid);

    return u64ToBigNumber(rawNonce);
  }
}
