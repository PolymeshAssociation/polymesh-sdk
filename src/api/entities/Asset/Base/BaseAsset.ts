import { Bytes, Option, StorageKey } from '@polkadot/types';
import {
  PalletAssetAssetDetails,
  PolymeshPrimitivesAgentAgentGroup,
  PolymeshPrimitivesAssetIdentifier,
  PolymeshPrimitivesIdentityId,
  PolymeshPrimitivesTicker,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';

import { Compliance } from '~/api/entities/Asset/Base/Compliance';
import { Documents } from '~/api/entities/Asset/Base/Documents';
import { Metadata } from '~/api/entities/Asset/Base/Metadata';
import { Permissions } from '~/api/entities/Asset/Base/Permissions';
import {
  addAssetMediators,
  Context,
  Entity,
  Identity,
  linkTickerToAsset,
  modifyAsset,
  PolymeshError,
  removeAssetMediators,
  setVenueFiltering,
  toggleFreezeHolder,
  toggleFreezeTransfers,
  transferAssetOwnership,
  unlinkTickerFromAsset,
  Venue,
} from '~/internal';
import {
  assetAgentActionsQuery,
  assetAgentHistoryQuery,
} from '~/middleware/queries/externalAgents';
import {
  AssetAgentActionsOrderBy,
  AssetAgentHistoriesOrderBy,
  EventIdEnum,
  ModuleIdEnum,
  Query,
} from '~/middleware/types';
import {
  Asset,
  AssetDetails,
  AssetMediatorParams,
  AuthorizationRequest,
  ErrorCode,
  FreezeHolderParams,
  HistoricAgentChange,
  HistoricAssetOperation,
  LinkTickerToAssetParams,
  MiddlewarePaginationOptions,
  ModifyAssetParams,
  NoArgsProcedureMethod,
  ProcedureMethod,
  ResultSet,
  SecurityIdentifier,
  SetVenueFilteringParams,
  SubCallback,
  TransferAssetOwnershipParams,
  UniqueIdentifiers,
  UnsubCallback,
  VenueFilteringDetails,
} from '~/types';
import { Ensured } from '~/types/utils';
import { uuidToHex } from '~/utils';
import {
  assetIdentifierToSecurityIdentifier,
  assetToMeshAssetId,
  assetTypeToKnownOrId,
  balanceToBigNumber,
  bigNumberToU32,
  boolToBoolean,
  bytesToString,
  fundingRoundToAssetFundingRound,
  identitiesSetToIdentities,
  identityIdToString,
  middlewareEventToEventIdentifier,
  tickerToString,
  u64ToBigNumber,
} from '~/utils/conversion';
import { calculateNextKey, createProcedureMethod, getAssetIdForMiddleware } from '~/utils/internal';

/**
 * Class used to manage functionality common to all assets.
 *
 */
export class BaseAsset extends Entity<UniqueIdentifiers, string> {
  // Namespaces
  public compliance: Compliance;
  public documents: Documents;
  public metadata: Metadata;
  public permissions: Permissions;

  /**
   * Unique ID of the Asset in UUID format
   */
  public id: string;

  /**
   * Unique ID of the Asset in hex format
   *
   * @note Although UUID format is the usual representation of asset IDs, generic polkadot/substrate tools usually expect it in hex format
   */
  public get rawId(): string {
    return uuidToHex(this.id);
  }

  /**
   * Transfer ownership of the Asset to another Identity. This generates an authorization request that must be accepted
   *   by the recipient
   *
   * @note the signing Identity must be an agent of this Asset holding `asset.acceptAssetOwnershipTransfer`
   *   permission — granted by `TxGroup.AdvancedAssetManagement` or `PermissionGroupType.Full`. The chain
   *   checks this when the `target` accepts, against the Identity that created the Authorization Request,
   *   so an offer sent without it can never be accepted
   *
   * @note this will create {@link AuthorizationRequest | Authorization Request} which has to be accepted by the `target` Identity.
   *   An {@link api/entities/Account!Account} or {@link Identity} can fetch its pending Authorization Requests by calling {@link api/entities/common/namespaces/Authorizations!Authorizations.getReceived | authorizations.getReceived}.
   *   Also, an Account or Identity can directly fetch the details of an Authorization Request by calling {@link api/entities/common/namespaces/Authorizations!Authorizations.getOne | authorizations.getOne}
   */
  public transferOwnership: ProcedureMethod<TransferAssetOwnershipParams, AuthorizationRequest>;

  /**
   * Enable/disable venue filtering for this Asset and/or set allowed/disallowed venues
   */
  public setVenueFiltering: ProcedureMethod<SetVenueFilteringParams, void>;

  /**
   * @hidden
   * Check if a value is of type {@link UniqueIdentifiers}
   */
  public static override isUniqueIdentifiers(identifier: unknown): identifier is UniqueIdentifiers {
    const { assetId } = identifier as UniqueIdentifiers;

    return typeof assetId === 'string';
  }

  /**
   * Modify some properties of the Asset
   *
   * @throws if the passed values result in no changes being made to the Asset
   * @throws if the passed assetType is not a known asset type or a custom type that has not been created on the chain
   * @throws if trying to modify an NftCollection's assetType
   */
  public modify: ProcedureMethod<ModifyAssetParams, Asset>;

  /**
   * @hidden
   *
   * @note It is generally preferable to instantiate `FungibleAsset` or `NftCollection`
   */
  constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    const { assetId } = identifiers;
    this.id = assetId;

    this.compliance = new Compliance(this, context);
    this.documents = new Documents(this, context);
    this.metadata = new Metadata(this, context);
    this.permissions = new Permissions(this, context);

    this.freeze = createProcedureMethod(
      {
        getProcedureAndArgs: () => [toggleFreezeTransfers, { asset: this, freeze: true }],
        voidArgs: true,
      },
      context
    );

    this.unfreeze = createProcedureMethod(
      {
        getProcedureAndArgs: () => [toggleFreezeTransfers, { asset: this, freeze: false }],
        voidArgs: true,
      },
      context
    );

    this.freezeHolder = createProcedureMethod(
      { getProcedureAndArgs: args => [toggleFreezeHolder, { ...args, asset: this, freeze: true }] },
      context
    );

    this.unfreezeHolder = createProcedureMethod(
      {
        getProcedureAndArgs: args => [toggleFreezeHolder, { ...args, asset: this, freeze: false }],
      },
      context
    );

    this.transferOwnership = createProcedureMethod(
      { getProcedureAndArgs: args => [transferAssetOwnership, { asset: this, ...args }] },
      context
    );

    this.addRequiredMediators = createProcedureMethod(
      {
        getProcedureAndArgs: args => [addAssetMediators, { asset: this, ...args }],
      },
      context
    );

    this.removeRequiredMediators = createProcedureMethod(
      {
        getProcedureAndArgs: args => [removeAssetMediators, { asset: this, ...args }],
      },
      context
    );

    this.setVenueFiltering = createProcedureMethod(
      { getProcedureAndArgs: args => [setVenueFiltering, { asset: this, ...args }] },
      context
    );

    this.modify = createProcedureMethod(
      { getProcedureAndArgs: args => [modifyAsset, { asset: this, ...args }] },
      context
    );

    this.linkTicker = createProcedureMethod(
      {
        getProcedureAndArgs: args => [linkTickerToAsset, { asset: this, ...args }],
      },
      context
    );
    this.unlinkTicker = createProcedureMethod(
      {
        getProcedureAndArgs: () => [unlinkTickerFromAsset, { asset: this }],
        voidArgs: true,
      },
      context
    );
  }

  /**
   * Freeze transfers of the Asset
   */
  public freeze: NoArgsProcedureMethod<void>;

  /**
   * Unfreeze transfers of the Asset
   */
  public unfreeze: NoArgsProcedureMethod<void>;

  /**
   * Freeze one holder of the Asset, an Account or a Portfolio, so that it cannot send any of it.
   *   Unlike {@link freeze}, every other holder can still transfer
   *
   * @note freezing applies to the holder given, not to its Identity. To stop an investor moving the
   *   Asset, freeze each Account and Portfolio that holds it
   * @note the holder can still receive the Asset, and a controller transfer can still take it from
   *   the holder, which is how an agent seizes from a frozen holder
   * @note requires Polymesh 8.1.1 or later, and throws `NotSupported` on an older chain
   */
  public freezeHolder: ProcedureMethod<FreezeHolderParams, void>;

  /**
   * Unfreeze a holder of the Asset that was frozen with {@link freezeHolder}
   *
   * @note leaves any frozen part of the holder's balance frozen. See
   *   {@link api/entities/Asset/Fungible!FungibleAsset.unfreezeTokens | unfreezeTokens}
   * @note requires Polymesh 8.1.1 or later, and throws `NotSupported` on an older chain
   */
  public unfreezeHolder: ProcedureMethod<FreezeHolderParams, void>;

  /**
   * Add required mediators. Mediators must approve any trades involving the asset
   */
  public addRequiredMediators: ProcedureMethod<AssetMediatorParams, void>;

  /**
   * Remove required mediators
   */
  public removeRequiredMediators: ProcedureMethod<AssetMediatorParams, void>;

  /**
   * Link ticker to the asset
   *
   * @note if ticker is already reserved, then required role:
   * - Ticker Owner
   */
  public linkTicker: ProcedureMethod<LinkTickerToAssetParams, void>;

  /**
   * Unlink ticker from the Asset
   *
   * @note only the Identity the ticker is registered to can unlink it, and only while it is an agent of the Asset. That is not the
   *   Asset's owner if an agent linked a ticker of its own. See `owner` in
   *   {@link api/entities/TickerReservation!TickerReservation.details | TickerReservation.details}
   *
   * @throws if there is no ticker to unlink
   */
  public unlinkTicker: NoArgsProcedureMethod<void>;

  /**
   * Retrieve the Asset's identifiers list
   *
   * @returns Promise that resolves to the list of security identifiers
   */
  public getIdentifiers(): Promise<SecurityIdentifier[]>;

  /**
   * Retrieve the Asset's identifiers list
   *
   * @param callback - Callback function that receives identifier updates
   *
   * @note can be subscribed to, if connected to node using a web socket
   * @returns Promise that resolves to an unsubscribe function
   */
  public getIdentifiers(callback?: SubCallback<SecurityIdentifier[]>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async getIdentifiers(
    callback?: SubCallback<SecurityIdentifier[]>
  ): Promise<SecurityIdentifier[] | UnsubCallback> {
    const {
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);

    if (callback) {
      context.assertSupportsSubscription();
      return asset.assetIdentifiers(
        rawAssetId,
        (identifiers: PolymeshPrimitivesAssetIdentifier[]) => {
          // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
          callback(identifiers.map(assetIdentifierToSecurityIdentifier));
        }
      );
    }

    const assetIdentifiers = await asset.assetIdentifiers(rawAssetId);

    return assetIdentifiers.map(assetIdentifierToSecurityIdentifier);
  }

  /**
   * Check whether transfers are frozen for the Asset
   *
   * @returns Promise that resolves to true if transfers are frozen, false otherwise
   */
  public isFrozen(): Promise<boolean>;

  /**
   * Check whether transfers are frozen for the Asset
   *
   * @param callback - Callback function that receives frozen status updates
   *
   * @note can be subscribed to, if connected to node using a web socket
   * @returns Promise that resolves to an unsubscribe function
   */
  public isFrozen(callback: SubCallback<boolean>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async isFrozen(callback?: SubCallback<boolean>): Promise<boolean | UnsubCallback> {
    const {
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);

    if (callback) {
      context.assertSupportsSubscription();
      return asset.frozen(rawAssetId, frozen => {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(boolToBoolean(frozen));
      });
    }

    const result = await asset.frozen(rawAssetId);

    return boolToBoolean(result);
  }

  /**
   * Retrieve the Asset's data
   *
   * @returns Promise that resolves to the Asset details
   */
  public details(): Promise<AssetDetails>;

  /**
   * Retrieve the Asset's data
   *
   * @param callback - Callback function that receives Asset details updates
   *
   * @note can be subscribed to, if connected to node using a web socket
   * @returns Promise that resolves to an unsubscribe function
   */
  public details(callback: SubCallback<AssetDetails>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async details(
    callback?: SubCallback<AssetDetails>
  ): Promise<AssetDetails | UnsubCallback> {
    const {
      context: {
        polymeshApi: {
          query: { asset, externalAgents },
        },
      },
      context,
    } = this;

    const assembleResult = async (
      optToken: Option<PalletAssetAssetDetails>,
      agentGroups: [
        StorageKey<[PolymeshPrimitivesTicker, PolymeshPrimitivesIdentityId]>,
        Option<PolymeshPrimitivesAgentAgentGroup>
      ][],
      assetName: Option<Bytes>,
      tickerValue: Option<PolymeshPrimitivesTicker>
    ): Promise<AssetDetails> => {
      const fullAgents: Identity[] = [];

      if (optToken.isNone) {
        throw new PolymeshError({
          message: 'Asset detail information not found',
          code: ErrorCode.DataUnavailable,
        });
      }

      const { totalSupply, divisible, ownerDid, assetType: rawAssetType } = optToken.unwrap();

      agentGroups.forEach(([storageKey, agentGroup]) => {
        const rawAgentGroup = agentGroup.unwrap();
        if (rawAgentGroup.isFull) {
          fullAgents.push(new Identity({ did: identityIdToString(storageKey.args[1]) }, context));
        }
      });

      const owner = new Identity({ did: identityIdToString(ownerDid) }, context);
      const { value, type } = assetTypeToKnownOrId(rawAssetType);

      let assetType: string;
      if (BigNumber.isBigNumber(value)) {
        const customType = await asset.customTypes(bigNumberToU32(value, context));
        assetType = bytesToString(customType);
      } else {
        assetType = value;
      }

      let ticker;
      if (tickerValue.isSome) {
        ticker = tickerToString(tickerValue.unwrap());
      }

      return {
        assetType,
        nonFungible: type === 'NonFungible',
        isDivisible: boolToBoolean(divisible),
        name: bytesToString(assetName.unwrap()),
        owner,
        totalSupply: balanceToBigNumber(totalSupply),
        fullAgents,
        ticker,
      };
    };

    const rawAssetId = assetToMeshAssetId(this, context);

    const groupOfAgentPromise = externalAgents.groupOfAgent.entries(rawAssetId);
    const namePromise = asset.assetNames(rawAssetId);
    const tickerPromise = asset.assetIdTicker(rawAssetId);

    if (callback) {
      context.assertSupportsSubscription();
      const groupEntries = await groupOfAgentPromise;
      const assetName = await namePromise;
      const tickerValue = await tickerPromise;

      return asset.assets(rawAssetId, async securityToken => {
        const result = await assembleResult(securityToken, groupEntries, assetName, tickerValue);

        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(result);
      });
    }

    const [token, groups, name, tickerValue] = await Promise.all([
      asset.assets(rawAssetId),
      groupOfAgentPromise,
      namePromise,
      tickerPromise,
    ]);
    return assembleResult(token, groups, name, tickerValue);
  }

  /**
   * Get required Asset mediators. These Identities must approve any Instruction involving the asset
   */
  public async getRequiredMediators(): Promise<Identity[]> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);

    const rawMediators = await asset.mandatoryMediators(rawAssetId);

    return identitiesSetToIdentities(rawMediators, context);
  }

  /**
   * Get venue filtering details
   */
  public async getVenueFilteringDetails(): Promise<VenueFilteringDetails> {
    const {
      context,
      context: {
        polymeshApi: { query },
      },
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);

    const [rawIsEnabled, venueEntries] = await Promise.all([
      query.settlement.venueFiltering(rawAssetId),
      query.settlement.venueAllowList.entries(rawAssetId),
    ]);

    const allowedVenues = venueEntries.map(([key]) => {
      const rawId = key.args[1];
      const venueId = u64ToBigNumber(rawId);

      return new Venue({ id: venueId }, context);
    });

    const isEnabled = boolToBoolean(rawIsEnabled);

    return {
      isEnabled,
      allowedVenues,
    };
  }

  /**
   * Retrieve the Asset's funding round
   *
   * @returns Promise that resolves to the current funding round name or null if not set
   */
  public currentFundingRound(): Promise<string | null>;

  /**
   * Retrieve the Asset's funding round
   *
   * @param callback - Callback function that receives funding round updates
   *
   * @note can be subscribed to, if connected to node using a web socket
   * @returns Promise that resolves to an unsubscribe function
   */
  public currentFundingRound(callback: SubCallback<string | null>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async currentFundingRound(
    callback?: SubCallback<string | null>
  ): Promise<string | null | UnsubCallback> {
    const {
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);

    const assembleResult = (roundName: Bytes): string | null => bytesToString(roundName) || null;

    if (callback) {
      context.assertSupportsSubscription();
      return asset.fundingRound(rawAssetId, round => {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(assembleResult(round));
      });
    }

    const fundingRound = await asset.fundingRound(rawAssetId);
    return assembleResult(fundingRound);
  }

  /**
   * Retrieve the total amount of the Asset issued in the given funding round
   *
   * @param fundingRound - name of the funding round to query
   */
  public async getIssuedInFundingRound(fundingRound: string): Promise<BigNumber> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);
    const rawFundingRound = fundingRoundToAssetFundingRound(fundingRound, context);

    const issued = await asset.issuedInFundingRound([rawAssetId, rawFundingRound]);

    return balanceToBigNumber(issued);
  }

  /**
   * Retrieve the operations performed on this Asset, such as issuing it, changing its compliance
   *   rules or adding a document: one row per event, with the Identity that performed it. Newest
   *   first unless `opts.orderBy` says otherwise
   *
   * @param opts.moduleId - filters results by module
   * @param opts.eventId - filters results by event
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note most are performed by the Asset's agents, but not all: an Identity accepting to become an
   *   agent is listed too
   * @note `identity.assetPermissions.getOperationHistory()` gives the operations of one Identity, and
   *   {@link getAgentHistory} the changes to who the agents are
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async getOperationHistory(
    opts: MiddlewarePaginationOptions & {
      moduleId?: ModuleIdEnum;
      eventId?: EventIdEnum;
      orderBy?: AssetAgentActionsOrderBy | AssetAgentActionsOrderBy[];
    } = {}
  ): Promise<ResultSet<HistoricAssetOperation>> {
    const { context, id } = this;
    const { moduleId: palletName, eventId, size, start, orderBy } = opts;

    const assetId = await getAssetIdForMiddleware(id, context);

    const {
      data: {
        assetAgentActions: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetAgentActions'>>(
      assetAgentActionsQuery({ assetId, palletName, eventId }, size, start, orderBy)
    );

    const data = nodes.map(({ callerId, createdEvent, ...node }) => ({
      identity: callerId ? new Identity({ did: callerId }, context) : null,
      moduleId: node.palletName as ModuleIdEnum,
      eventId: node.eventId,
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      event: middlewareEventToEventIdentifier(createdEvent!),
    }));

    const count = new BigNumber(totalCount);

    return {
      data,
      next: calculateNextKey(count, data.length, start),
      count,
    };
  }

  /**
   * Retrieve the changes to this Asset's agents: one row each time an Identity was made an agent,
   *   stopped being one, or was given different permissions. Newest first unless `opts.orderBy`
   *   says otherwise
   *
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note {@link getOperationHistory} gives what was done to the Asset
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async getAgentHistory(
    opts: MiddlewarePaginationOptions & {
      orderBy?: AssetAgentHistoriesOrderBy | AssetAgentHistoriesOrderBy[];
    } = {}
  ): Promise<ResultSet<HistoricAgentChange>> {
    const { context, id } = this;
    const { size, start, orderBy } = opts;

    const assetId = await getAssetIdForMiddleware(id, context);

    const {
      data: {
        assetAgentHistories: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetAgentHistories'>>(
      assetAgentHistoryQuery({ assetId }, size, start, orderBy)
    );

    const data = nodes.map(({ identityId, type, createdEvent }) => ({
      identity: new Identity({ did: identityId }, context),
      type,
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      event: middlewareEventToEventIdentifier(createdEvent!),
    }));

    const count = new BigNumber(totalCount);

    return {
      data,
      next: calculateNextKey(count, data.length, start),
      count,
    };
  }

  /**
   * @hidden
   */
  public async exists(): Promise<boolean> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { asset, nft },
        },
      },
    } = this;
    const rawAssetId = assetToMeshAssetId(this, context);

    const [tokenSize, nftId] = await Promise.all([
      asset.assets.size(rawAssetId),
      nft.collectionAsset(rawAssetId),
    ]);

    return !tokenSize.isZero() && nftId.isZero();
  }

  /**
   * Return the BaseAsset's ID
   */
  public toHuman(): string {
    return this.id;
  }
}
