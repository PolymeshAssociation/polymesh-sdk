import {
  ApolloClient,
  ApolloQueryResult,
  NormalizedCacheObject,
  OperationVariables,
  QueryOptions,
} from '@apollo/client/core';
import { ApiPromise } from '@polkadot/api';
import { UnsubscribePromise } from '@polkadot/api/types';
import { getTypeDef, Option } from '@polkadot/types';
import { Header } from '@polkadot/types/interfaces';
import {
  FrameSystemAccountInfo,
  PalletCorporateActionsCaId,
  PalletCorporateActionsDistribution,
  PalletRelayerSubsidy,
  PolymeshPrimitivesProtocolFeeProtocolOp,
} from '@polkadot/types/lookup';
import { CallFunction, Codec, DetectCodec, Signer as PolkadotSigner } from '@polkadot/types/types';
import { HexString } from '@polkadot/util/types';
import { cryptoWaitReady } from '@polkadot/util-crypto';
import { SigningManager } from '@polymeshassociation/signing-manager-types';
import BigNumber from 'bignumber.js';
import { chunk, clone, flattenDeep } from 'lodash';

import { HistoricPolyxTransaction } from '~/api/entities/Account/types';
import { EntityKinds } from '~/base/EntityKinds';
import { EthSigner } from '~/base/types';
import { processType } from '~/base/utils';
import {
  Account,
  DividendDistribution,
  FungibleAsset,
  Identity,
  PolymeshError,
  Subsidy,
} from '~/internal';
import { claimsQuery } from '~/middleware/queries/claims';
import { heartbeatQuery, metadataQuery } from '~/middleware/queries/common';
import { polyxTransactionsQuery } from '~/middleware/queries/polyxTransactions';
import { PolyxEntriesOrderBy, Query } from '~/middleware/types';
import {
  AccountBalance,
  ClaimData,
  ClaimType,
  ClaimTypeInput,
  CorporateActionParams,
  CustomClaimWithTypeId,
  DistributionWithDetails,
  ErrorCode,
  MiddlewareMetadata,
  MiddlewarePaginationOptions,
  ModuleName,
  PolkadotConfig,
  ProtocolFees,
  ResultSet,
  SubCallback,
  SubsidyWithAllowance,
  TransactionArgument,
  TxTag,
  UnsubCallback,
} from '~/types';
import { Ensured } from '~/types/utils';
import {
  DEFAULT_GQL_PAGE_SIZE,
  DESTINATION_PERMISSION_SPEC_VERSION,
  ETH_FEE_DELEGATION_SPEC_VERSION,
  MAX_CONCURRENT_REQUESTS,
  MAX_PAGE_SIZE,
} from '~/utils/constants';
import {
  accountIdToString,
  assetIdToString,
  assetToMeshAssetId,
  balanceToBigNumber,
  bigNumberToU32,
  boolToBoolean,
  claimTypeInputToMiddlewareClaimTypeDetails,
  claimTypeToMeshClaimType,
  corporateActionIdentifierToCaId,
  distributionToDividendDistributionParams,
  identityIdToString,
  meshCorporateActionToCorporateActionParams,
  meshIdentityClaimToClaimData,
  middlewareClaimToClaimData,
  middlewareEventToEventIdentifier,
  posRatioToBigNumber,
  signerToString,
  stringToAccountId,
  stringToHash,
  stringToIdentityId,
  textToString,
  txTagToProtocolOp,
  u16ToBigNumber,
  u32ToBigNumber,
  u64ToBigNumber,
} from '~/utils/conversion';
import { isEthDerivedAddress } from '~/utils/eth';
import {
  asAccount,
  asDid,
  assertAddressValid,
  calculateNextKey,
  delay,
  getApiAtBlock,
  getLatestSqVersion,
} from '~/utils/internal';
import { isEthSigningManager } from '~/utils/typeguards';

interface ConstructorParams {
  polymeshApi: ApiPromise;
  middlewareApiV2: ApolloClient<NormalizedCacheObject> | null;
  ss58Format: BigNumber;
  signingManager?: SigningManager | undefined;
}

/**
 * @hidden
 *
 * Context in which the SDK is being used
 *
 * - Holds the polkadot API instance
 * - Holds the middleware API instance (if any)
 * - Holds the middleware V2 API instance (if any)
 * - Holds the Signing Manager (if any)
 */
export class Context {
  // shared with every clone, which uses the same connection
  private readonly connection = { isDisconnected: false };

  /**
   * @hidden
   *
   * which kinds of entities this connection has already looked up
   */
  public readonly entityKinds = new EntityKinds();

  public polymeshApi: ApiPromise;

  public ss58Format: BigNumber;

  private readonly _middlewareApi: ApolloClient<NormalizedCacheObject> | null;

  private _signingManager?: SigningManager | undefined;

  private signingAddress?: string | undefined;

  private nonce?: BigNumber | undefined;

  /**
   * @hidden
   *
   * Whether the signing Account acts as itself although it is a MultiSig signer. Set by a Procedure
   *   on its own copy of the Context
   */
  public actsAsSigningKey = false;

  private _isArchiveNodeResult?: boolean;

  private _ethRuntimePalletsAddress?: Promise<HexString>;

  private _ethChainId?: BigNumber;

  public specVersion: number;

  public specName: string;

  private readonly unsubChainVersion: UnsubscribePromise;

  /**
   * @hidden
   */
  private constructor(params: ConstructorParams) {
    const { polymeshApi, middlewareApiV2, ss58Format } = params;

    this._middlewareApi = middlewareApiV2;
    this.polymeshApi = polymeshApi;
    this.ss58Format = ss58Format;

    this.specVersion = polymeshApi.runtimeVersion.specVersion.toNumber();
    this.specName = polymeshApi.runtimeVersion.specName.toString();

    this.unsubChainVersion = polymeshApi.query.system.lastRuntimeUpgrade(upgrade => {
      if (upgrade.isSome) {
        this.specVersion = upgrade.unwrap().specVersion.toNumber();
      }
    });
  }

  /**
   * @hidden
   *
   * Create the Context instance
   */
  static async create(params: {
    polymeshApi: ApiPromise;
    middlewareApiV2: ApolloClient<NormalizedCacheObject> | null;
    signingManager?: SigningManager;
    polkadot?: PolkadotConfig;
  }): Promise<Context> {
    const { polymeshApi, middlewareApiV2, signingManager } = params;

    const ss58Format: BigNumber = u16ToBigNumber(polymeshApi.consts.system.ss58Prefix);

    const context = new Context({
      polymeshApi,
      middlewareApiV2,
      signingManager,
      ss58Format,
    });

    if (signingManager) {
      await context.setSigningManager(signingManager);
    }

    return Context.throwOnceDisconnected(context);
  }

  /**
   * @hidden
   *
   * Wrap a Context so that any use of it throws once the client is disconnected
   */
  private static throwOnceDisconnected(context: Context): Context {
    return new Proxy(context, {
      get: (target, prop: keyof Context): Context[keyof Context] => {
        if (target.connection.isDisconnected) {
          throw new PolymeshError({
            code: ErrorCode.FatalError,
            message: 'Client disconnected. Please create a new instance via "Polymesh.connect()"',
          });
        }

        return target[prop];
      },
    });
  }

  /**
   * @hidden
   *
   * checks if current node is archive by querying the balance at genesis block
   *
   * @note caches first successful result to avoid repeated network calls
   */
  public async isCurrentNodeArchive(): Promise<boolean> {
    const {
      polymeshApi: {
        query: { system },
      },
      polymeshApi,
    } = this;

    if (typeof this._isArchiveNodeResult !== 'undefined') {
      return this._isArchiveNodeResult;
    }

    try {
      const blockHash = await system.blockHash(bigNumberToU32(new BigNumber(0), this));

      const apiAt = await polymeshApi.at(blockHash);

      const balance = await apiAt.query.balances.totalIssuance();

      this._isArchiveNodeResult = balanceToBigNumber(balance).gt(new BigNumber(0));

      return this._isArchiveNodeResult;
    } catch (e) {
      return false;
    }
  }

  /**
   * @hidden
   *
   * @note the signing Account will be set to the Signing Manager's first Account. If the Signing Manager has
   *   no Accounts yet, the signing Account will be left empty
   *
   * @note this initializes the WASM crypto backend, which is a no-op once it is up
   */
  public async setSigningManager(signingManager: SigningManager | null): Promise<void> {
    if (signingManager === null) {
      this._signingManager = undefined;
      this.signingAddress = undefined;
      this.polymeshApi.setSigner(undefined);

      return;
    }

    // polkadot initializes the WASM backend lazily via this call, and `sr25519` has no JS fallback
    if (!(await cryptoWaitReady())) {
      console.warn(
        'The WASM crypto backend could not be initialized in this environment. Signing with an sr25519 key will not work'
      );
    }

    this._signingManager = signingManager;
    this.polymeshApi.setSigner(signingManager.getExternalSigner());

    signingManager.setSs58Format(this.ss58Format.toNumber());

    // this could be undefined
    const [firstAccount] = await signingManager.getAccounts();
    if (!firstAccount) {
      this.signingAddress = undefined;
    } else {
      return this.setSigningAddress(firstAccount);
    }
  }

  /**
   * @hidden
   */
  private get signingManager(): SigningManager | undefined {
    const { _signingManager: manager } = this;

    return manager;
  }

  /**
   * @hidden
   *
   * Retrieve a list of Accounts that can sign transactions
   */
  public async getSigningAccounts(): Promise<Account[]> {
    const { signingManager } = this;

    if (!signingManager) {
      return [];
    }

    const accounts = await signingManager.getAccounts();

    return accounts.map(address => new Account({ address }, this));
  }

  /**
   * @hidden
   *
   * Set the signing Account from among the existing ones in the Signing Manager
   *
   * @throws if the passed address isn't valid
   */
  public setSigningAddress(signingAddress: string): void {
    assertAddressValid(signingAddress, this.ss58Format);

    this.signingAddress = signingAddress;
  }

  /**
   * @hidden
   *
   * @throws if the passed address isn't present in the signing manager
   */
  public async assertHasSigningAddress(address: string): Promise<void> {
    const { signingManager } = this;

    if (!signingManager) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message: 'There is no Signing Manager attached to the SDK',
      });
    }

    const accounts = await signingManager.getAccounts();

    const hasSigningAddress = accounts.includes(address);

    if (!hasSigningAddress) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message: 'The Account is not part of the Signing Manager attached to the SDK',
        data: { address },
      });
    }
  }

  /**
   * @hidden
   *
   * Retrieve the Account POLYX balance
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public accountBalance(account?: string | Account): Promise<AccountBalance>;
  public accountBalance(
    account: string | Account | undefined,
    callback: SubCallback<AccountBalance>
  ): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async accountBalance(
    account?: string | Account,
    callback?: SubCallback<AccountBalance>
  ): Promise<AccountBalance | UnsubCallback> {
    const {
      polymeshApi: {
        query: { system },
      },
    } = this;
    let address: string;

    if (account) {
      address = signerToString(account);
    } else {
      ({ address } = this.getSigningAccount());
    }

    const rawAddress = stringToAccountId(address, this);

    const assembleResult = ({ data }: FrameSystemAccountInfo): AccountBalance => {
      const { free: rawFree, frozen: rawFrozen, reserved: rawReserved } = data;
      const {
        consts: {
          balances: { existentialDeposit },
        },
      } = this.polymeshApi;
      /*
       * The chain's "free" balance still includes frozen funds, while funds on hold (e.g. bonded
       * for staking) are tracked in "reserved". Frozen funds can overlap with funds on hold, so
       * the spendable balance is calculated as per the chain's rules:
       *   transferable = free - max(frozen - reserved, ED)
       */
      const reserved = balanceToBigNumber(rawReserved);
      const chainFree = balanceToBigNumber(rawFree);
      const total = chainFree.plus(reserved);
      const frozen = balanceToBigNumber(rawFrozen);
      const frozenOverReserved = BigNumber.max(frozen.minus(reserved), 0);
      const untouchable = BigNumber.max(frozenOverReserved, balanceToBigNumber(existentialDeposit));
      const free = BigNumber.max(chainFree.minus(untouchable), 0);
      const locked = reserved.plus(BigNumber.min(frozenOverReserved, chainFree));
      return {
        total,
        locked,
        existentialDeposit: total.minus(free).minus(locked),
        free,
        reserved,
        frozen,
      };
    };

    if (callback) {
      this.assertSupportsSubscription();

      return system.account(rawAddress, info => {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(assembleResult(info));
      });
    }

    const accountInfo = await system.account(rawAddress);

    return assembleResult(accountInfo);
  }

  /**
   * @hidden
   *
   * Retrieve the Account subsidizer relationship. If there is no such relationship, return null
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public accountSubsidy(account?: string | Account): Promise<SubsidyWithAllowance | null>;
  public accountSubsidy(
    account: string | Account | undefined,
    callback: SubCallback<SubsidyWithAllowance | null>
  ): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async accountSubsidy(
    account?: string | Account,
    callback?: SubCallback<SubsidyWithAllowance | null>
  ): Promise<SubsidyWithAllowance | null | UnsubCallback> {
    const {
      polymeshApi: {
        query: { relayer },
      },
    } = this;
    let address: string;

    if (account) {
      address = signerToString(account);
    } else {
      ({ address } = this.getSigningAccount());
    }

    const rawAddress = stringToAccountId(address, this);

    const assembleResult = (
      meshSubsidy: Option<PalletRelayerSubsidy>
    ): SubsidyWithAllowance | null => {
      if (meshSubsidy.isNone) {
        return null;
      }
      const { payingKey, remaining } = meshSubsidy.unwrap();
      const allowance = balanceToBigNumber(remaining);
      const subsidy = new Subsidy(
        { beneficiary: address, subsidizer: accountIdToString(payingKey) },
        this
      );

      return {
        subsidy,
        allowance,
      };
    };

    if (callback) {
      this.assertSupportsSubscription();

      return relayer.subsidies(rawAddress, subsidy => {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(assembleResult(subsidy));
      });
    }

    const subsidies = await relayer.subsidies(rawAddress);

    return assembleResult(subsidies);
  }

  /**
   * @hidden
   *
   * Retrieve all pending subsidies for approval
   */
  public async getPendingSubsidies(
    beneficiaryAccount?: string | Account,
    payingAccounts?: (string | Account)[]
  ): Promise<SubsidyWithAllowance[]> {
    const {
      polymeshApi: {
        query: { relayer },
      },
    } = this;
    let address: string;

    if (beneficiaryAccount) {
      address = signerToString(beneficiaryAccount);
    } else {
      ({ address } = this.getSigningAccount());
    }

    const rawAddress = stringToAccountId(address, this);

    if (payingAccounts?.length) {
      const payingAddresses = payingAccounts.map(account => signerToString(account));
      const rawKeys = payingAddresses.map(account => [
        rawAddress,
        stringToAccountId(account, this),
      ]);

      const entries = await relayer.pendingSubsidies.multi(rawKeys);

      return entries.map((rawAllowance, idx) => {
        const subsidy = new Subsidy(
          { beneficiary: address, subsidizer: payingAddresses[idx]! },
          this
        );

        if (rawAllowance.isEmpty) {
          return { subsidy, allowance: new BigNumber(0) };
        }

        const allowance = balanceToBigNumber(rawAllowance.unwrap());
        return { subsidy, allowance };
      });
    }

    const rawEntries = await relayer.pendingSubsidies.entries(rawAddress);

    return rawEntries.map(
      ([
        {
          args: [, rawSubsidizer],
        },
        rawAllowance,
      ]) => {
        const subsidy = new Subsidy(
          { beneficiary: address, subsidizer: accountIdToString(rawSubsidizer) },
          this
        );
        const allowance = balanceToBigNumber(rawAllowance.unwrap());
        return { subsidy, allowance };
      }
    );
  }

  /**
   * @hidden
   *
   * Retrieve the account that will sign the transaction
   *
   * @throws if there is no signing Account associated to the SDK instance
   */
  public getSigningAccount(): Account {
    const address = this.getSigningAddress();

    return new Account({ address }, this);
  }

  /**
   * @hidden
   *
   * Retrieve the account that is acting. Like `getSigningAccount`, except this method will consider MultiSig signers
   * and return the acting MultiSig account instead. This should be used when the account is involved in the extrinsic,
   * such as accepting a "join identity" authorization.
   *
   * @note this is the signing Account for a MultiSig signer that was asked to act as its own key
   *
   * @throws if there is no signing Account associated to the SDK instance
   */
  public async getActingAccount(): Promise<Account> {
    const signingAccount = this.getSigningAccount();

    if (this.actsAsSigningKey) {
      return signingAccount;
    }

    const multiSig = await signingAccount.getMultiSig();

    // Return as Account to ensure consistent comparison via uuid
    return multiSig ? new Account({ address: multiSig.address }, this) : signingAccount;
  }

  /**
   * @hidden
   *
   * Retrieve the signing Identity
   *
   * @throws if there is no Identity associated to the signing Account (or there is no signing Account associated to the SDK instance)
   */
  public async getSigningIdentity(): Promise<Identity> {
    const account = this.getSigningAccount();

    const identity = await account.getIdentity();

    if (identity === null) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'The signing Account does not have an associated Identity',
      });
    }

    return identity;
  }

  /**
   * @hidden
   *
   * Retrieve the polkadot.js promise client
   */
  public getPolymeshApi(): ApiPromise {
    return this.polymeshApi;
  }

  /**
   * @hidden
   *
   * Retrieve the signing address
   *
   * @throws if there is no signing Account associated to the SDK instance
   */
  public getSigningAddress(): string {
    const { signingAddress } = this;

    if (!signingAddress) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message: 'There is no signing Account associated with the SDK instance',
      });
    }

    return signingAddress;
  }

  /**
   * @hidden
   *
   * Retrieve the external signer from the Signing Manager
   */
  public getExternalSigner(): PolkadotSigner | undefined {
    const { signingManager } = this;

    return signingManager?.getExternalSigner();
  }

  /**
   * @hidden
   *
   * Retrieve the Ethereum signer from the Signing Manager, if it has one
   *
   * @returns `undefined` if there is no Signing Manager attached, or it isn't capable of signing
   *   Ethereum transactions
   */
  public getEthSigner(): EthSigner | undefined {
    const { signingManager } = this;

    if (!signingManager || !isEthSigningManager(signingManager)) {
      return undefined;
    }

    return signingManager.getEthSigner();
  }

  /**
   * @hidden
   *
   * Retrieve the sentinel address used to dispatch runtime calls through the `revive` pallet,
   *   i.e. `reviveApi.runtimePalletsAddress()`
   *
   * @note cached for the connection's lifetime; it cannot change without a runtime upgrade, and a
   *   reconnect rebuilds the Context anyway
   */
  public getEthRuntimePalletsAddress(): Promise<HexString> {
    if (!this._ethRuntimePalletsAddress) {
      this._ethRuntimePalletsAddress = this.polymeshApi.call.reviveApi
        .runtimePalletsAddress()
        .then(address => address.toHex());
    }

    return this._ethRuntimePalletsAddress;
  }

  /**
   * @hidden
   *
   * Retrieve the EIP-155 chain ID used to sign Ethereum transactions, i.e. `consts.revive.chainId`
   *
   * @note cached for the connection's lifetime; it cannot change without a runtime upgrade
   */
  public getEthChainId(): BigNumber {
    if (!this._ethChainId) {
      this._ethChainId = u64ToBigNumber(this.polymeshApi.consts.revive.chainId);
    }

    return this._ethChainId;
  }

  /**
   * @hidden
   *
   * Whether the chain attributes the fee of a transaction signed by an Ethereum key the way it does
   *   a native one's: a subsidy, the issuer of an authorization being accepted, or a MultiSig's
   *   payer can pay it, and an Ethereum key can sign for a MultiSig. From Polymesh 8.1.1
   *
   * @note this is runtime behaviour with nothing to detect in the metadata, so it reads the spec
   *   version
   */
  public supportsEthFeeDelegation(): boolean {
    return this.specVersion >= ETH_FEE_DELEGATION_SPEC_VERSION;
  }

  /**
   * @hidden
   *
   * Whether `settlement.transferFunds` between two holders of one Identity needs permission over the
   *   destination Portfolio, and not just the source. From Polymesh 8.1.3
   *
   * @note this is runtime behaviour with nothing to detect in the metadata, so it reads the spec
   *   version
   */
  public requiresDestinationPermission(): boolean {
    return this.specVersion >= DESTINATION_PERMISSION_SPEC_VERSION;
  }

  /**
   * @hidden
   *
   * Check whether a set of Identities exist
   */
  public async getInvalidDids(identities: (string | Identity)[]): Promise<string[]> {
    const {
      polymeshApi: {
        query: { identity },
      },
    } = this;

    const dids = identities.map(signerToString);
    const rawIdentities = dids.map(did => stringToIdentityId(did, this));
    const records = await identity.didRecords.multi(rawIdentities);

    const invalidDids: string[] = [];

    records.forEach((record, index) => {
      const did = dids[index];
      if (record.isNone && did) {
        invalidDids.push(did);
      }
    });

    return invalidDids;
  }

  /**
   * @hidden
   *
   * Returns an Identity when given a DID string
   *
   * @throws if the Identity does not exist
   */
  public async getIdentity(identity: Identity | string): Promise<Identity> {
    if (identity instanceof Identity) {
      return identity;
    }
    const id = new Identity({ did: identity }, this);
    const exists = await id.exists();

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message:
          'The passed DID does not correspond to an on-chain user Identity. It may correspond to an Asset Identity',
      });
    }

    return id;
  }

  /**
   * @hidden
   *
   * Retrieve the protocol fees associated with running specific transactions
   *
   * @param tags - list of transaction tags (e.g. [TxTags.asset.CreateAsset, TxTags.asset.RegisterUniqueTicker] or ["asset.createAsset", "asset.registerTicker"])
   * @param blockHash - optional hash of the block to get the protocol fees at that block
   */
  public async getProtocolFees({
    tags,
    blockHash,
  }: {
    tags: TxTag[];
    blockHash?: string;
  }): Promise<ProtocolFees[]> {
    const {
      polymeshApi: {
        query: {
          protocolFee: { baseFees, coefficient },
        },
      },
    } = this;

    const tagsMap = new Map<TxTag, PolymeshPrimitivesProtocolFeeProtocolOp | undefined>();

    tags.forEach(tag => {
      try {
        tagsMap.set(tag, txTagToProtocolOp(tag, this));
      } catch (err) {
        tagsMap.set(tag, undefined);
      }
    });

    let baseFeesQuery;
    if (blockHash) {
      ({
        query: {
          protocolFee: { baseFees: baseFeesQuery },
        },
      } = await getApiAtBlock(this, stringToHash(blockHash, this)));
    } else {
      baseFeesQuery = baseFees;
    }

    const [baseFeesEntries, coefficientValue] = await Promise.all([
      baseFeesQuery.entries(),
      coefficient(),
    ]);

    const assembleResult = (
      rawProtocolOp: PolymeshPrimitivesProtocolFeeProtocolOp | undefined
    ): BigNumber => {
      const baseFeeEntry = baseFeesEntries.find(
        ([
          {
            args: [protocolOp],
          },
        ]) => protocolOp.eq(rawProtocolOp)
      );

      let fee = new BigNumber(0);

      if (baseFeeEntry) {
        const [, balance] = baseFeeEntry;
        fee = balanceToBigNumber(balance).multipliedBy(posRatioToBigNumber(coefficientValue));
      }

      return fee;
    };

    const protocolFees: ProtocolFees[] = [];

    tagsMap.forEach((rawProtocolOp, txTag) => {
      protocolFees.push({
        tag: txTag,
        fees: assembleResult(rawProtocolOp),
      });
    });

    return protocolFees;
  }

  /**
   * @hidden
   *
   * Return whether the passed transaction can be subsidized
   */
  public supportsSubsidy({ tag }: { tag: TxTag }): boolean {
    const moduleName = tag.split('.')[0] as ModuleName;

    return [
      ModuleName.Asset,
      ModuleName.Balances,
      ModuleName.CapitalDistribution,
      ModuleName.Checkpoint,
      ModuleName.ComplianceManager,
      ModuleName.CorporateAction,
      ModuleName.CorporateBallot,
      ModuleName.ExternalAgents,
      ModuleName.Identity,
      ModuleName.MultiSig,
      ModuleName.Nft,
      ModuleName.Portfolio,
      ModuleName.Settlement,
      ModuleName.Statistics,
      ModuleName.Staking,
      ModuleName.Sto,
      ModuleName.Relayer,
    ].includes(moduleName);
  }

  /**
   * Retrieve the types of arguments that a certain transaction requires to be run
   *
   * @param args.tag - tag associated with the transaction that will be executed if the proposal passes
   */
  public getTransactionArguments({ tag }: { tag: TxTag }): TransactionArgument[] {
    const {
      polymeshApi: { tx },
    } = this;

    const sectionMethod = tag.split('.');
    const section = sectionMethod[0]!;
    const method = sectionMethod[1]!;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((tx as any)[section][method] as CallFunction).meta.args.map(({ name, type }) => {
      const typeDef = getTypeDef(type.toString());
      const argName = textToString(name);

      return processType(typeDef, argName);
    });
  }

  /**
   * @hidden
   */
  public async getDividendDistributionsForAssets(args: {
    assets: FungibleAsset[];
  }): Promise<DistributionWithDetails[]> {
    const {
      polymeshApi: {
        query: { corporateAction: corporateActionQuery, capitalDistribution },
      },
    } = this;
    const { assets } = args;
    const distributionsMultiParams: PalletCorporateActionsCaId[] = [];
    const corporateActionParams: CorporateActionParams[] = [];
    const corporateActionIds: BigNumber[] = [];
    const assetIds: string[] = [];

    const assetChunks = chunk(assets, MAX_CONCURRENT_REQUESTS);

    for (const assetChunk of assetChunks) {
      // each chunk waits for the last, so no more than MAX_CONCURRENT_REQUESTS reads are in flight
      const corporateActionsRequest = Promise.all(
        assetChunk.map(assetValue =>
          corporateActionQuery.corporateActions.entries(assetToMeshAssetId(assetValue, this))
        )
      );
      const corporateActions = await corporateActionsRequest; // NOSONAR
      const eligibleCas = corporateActions.flat().filter(([, action]) => {
        const kind = action.unwrap().kind;

        return kind.isUnpredictableBenefit || kind.isPredictableBenefit;
      });

      const corporateActionDataRequest = Promise.all(
        eligibleCas.map(
          async ([
            {
              args: [rawAssetId, rawId],
            },
            corporateAction,
          ]) => {
            const localId = u32ToBigNumber(rawId);
            const assetId = assetIdToString(rawAssetId);
            const caId = corporateActionIdentifierToCaId(
              { asset: new FungibleAsset({ assetId }, this), localId },
              this
            );
            const details = await corporateActionQuery.details(caId);
            const action = corporateAction.unwrap();

            return {
              assetId,
              localId,
              caId,
              corporateAction: meshCorporateActionToCorporateActionParams(action, details, this),
            };
          }
        )
      );
      const corporateActionData = await corporateActionDataRequest; // NOSONAR

      corporateActionData.forEach(({ assetId, localId, caId, corporateAction }) => {
        assetIds.push(assetId);
        corporateActionIds.push(localId);
        distributionsMultiParams.push(caId);
        corporateActionParams.push(corporateAction);
      });
    }

    /*
     * Divide the requests to account for practical limits
     */
    const paramChunks = chunk(distributionsMultiParams, MAX_PAGE_SIZE.toNumber());
    const requestChunks = chunk(paramChunks, MAX_CONCURRENT_REQUESTS);
    const distributions = [];
    for (const requestChunk of requestChunks) {
      // each chunk waits for the last, so no more than MAX_CONCURRENT_REQUESTS reads are in flight
      const innerRequest = Promise.all(
        requestChunk.map(paramChunk => capitalDistribution.distributions.multi(paramChunk))
      );
      const innerResults = await innerRequest; // NOSONAR
      distributions.push(innerResults);
    }

    const result: DistributionWithDetails[] = [];

    flattenDeep<Option<PalletCorporateActionsDistribution>>(distributions).forEach(
      (distribution, index) => {
        if (distribution.isNone) {
          return;
        }

        const dist = distribution.unwrap();

        const { reclaimed, remaining } = dist;

        const assetId = assetIds[index]!;
        const id = corporateActionIds[index]!;
        const caParams = corporateActionParams[index]!;

        result.push({
          distribution: new DividendDistribution(
            {
              assetId,
              id,
              ...caParams,
              ...distributionToDividendDistributionParams(dist, this),
            },
            this
          ),
          details: {
            remainingFunds: balanceToBigNumber(remaining),
            fundsReclaimed: boolToBoolean(reclaimed),
          },
        });
      }
    );

    return result;
  }

  /**
   * @hidden
   *
   * @note no claimTypes value means ALL claim types
   */
  public async getIdentityClaimsFromChain(args: {
    targets: (string | Identity)[];
    claimTypes?: ClaimTypeInput[] | undefined;
    trustedClaimIssuers?: (string | Identity)[] | undefined;
    includeExpired: boolean;
  }): Promise<ClaimData[]> {
    const {
      polymeshApi: {
        query: { identity },
      },
    } = this;

    const { targets, claimTypes, trustedClaimIssuers, includeExpired } = args;

    let claimTypesInput: ClaimTypeInput[];

    if (claimTypes) {
      claimTypesInput = claimTypes;
    } else {
      const customClaimTypes = await identity.customClaims.entries();
      claimTypesInput = [
        ...Object.values(ClaimType).filter(claimType => claimType !== ClaimType.Custom),
        ...customClaimTypes.map(entry => {
          return {
            type: ClaimType.Custom,
            customClaimTypeId: u32ToBigNumber(entry[0].args[0]),
          } as CustomClaimWithTypeId;
        }),
      ];
    }

    const claim1stKeys = targets.flatMap(target =>
      claimTypesInput.map(claimType => {
        return {
          target: signerToString(target),
          claimType: claimTypeToMeshClaimType(claimType, this),
        };
      })
    );

    const claimIssuerDids = trustedClaimIssuers?.map(trustedClaimIssuer =>
      signerToString(trustedClaimIssuer)
    );

    const claimDataPromises = claim1stKeys.map(async claim1stKey => {
      const entries = await identity.claims.entries(claim1stKey);
      const data: ClaimData[] = [];
      entries.forEach(([key, optClaim]) => {
        const { target } = key.args[0];

        const claim = meshIdentityClaimToClaimData(
          identityIdToString(target),
          optClaim.unwrap(),
          this
        );

        if (includeExpired || claim.expiry === null || claim.expiry > new Date()) {
          data.push(claim);
        }
      });
      return data;
    });

    const claimData = await Promise.all(claimDataPromises);

    return claimData
      .flat()
      .filter(({ issuer }) => (claimIssuerDids ? claimIssuerDids.includes(issuer.did) : true));
  }

  /**
   * @hidden
   */
  public async getIdentityClaimsFromMiddleware(
    args: MiddlewarePaginationOptions & {
      targets?: (string | Identity)[] | undefined;
      trustedClaimIssuers?: (string | Identity)[] | undefined;
      claimTypes?: ClaimTypeInput[] | undefined;
      includeExpired?: boolean | undefined;
    }
  ): Promise<ResultSet<ClaimData>> {
    const {
      targets,
      claimTypes,
      trustedClaimIssuers,
      includeExpired,
      size = new BigNumber(DEFAULT_GQL_PAGE_SIZE),
      start = new BigNumber(0),
    } = args;

    const {
      data: {
        claims: { nodes: claimsList, totalCount },
      },
    } = await this.queryMiddleware<Ensured<Query, 'claims'>>(
      claimsQuery(
        {
          dids: targets?.map(target => signerToString(target)),
          trustedClaimIssuers: trustedClaimIssuers?.map(trustedClaimIssuer =>
            signerToString(trustedClaimIssuer)
          ),
          ...claimTypeInputToMiddlewareClaimTypeDetails(claimTypes),
          includeExpired,
        },
        size,
        start
      )
    );

    const count = new BigNumber(totalCount);

    const data = claimsList.map(claim => middlewareClaimToClaimData(claim, this));

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * @hidden
   *
   * Retrieve a list of claims. Can be filtered using parameters
   *
   * @param opts.targets - Identities (or Identity IDs) for which to fetch claims (targets). Defaults to all targets
   * @param opts.trustedClaimIssuers - Identity IDs of claim issuers. Defaults to all claim issuers
   * @param opts.claimTypes - types of the claims to fetch. Defaults to any type
   * @param opts.includeExpired - whether to include expired claims. Defaults to true
   * @param opts.size - page size
   * @param opts.start - page offset
   *
   * @note uses the middleware V2 (optional)
   */
  public async issuedClaims(
    opts: MiddlewarePaginationOptions & {
      targets?: (string | Identity)[];
      trustedClaimIssuers?: (string | Identity)[];
      claimTypes?: ClaimTypeInput[];
      includeExpired?: boolean;
    } = {}
  ): Promise<ResultSet<ClaimData>> {
    const { targets, trustedClaimIssuers, claimTypes, includeExpired = true, size, start } = opts;

    const isMiddlewareAvailable = await this.isMiddlewareAvailable();

    if (isMiddlewareAvailable) {
      return this.getIdentityClaimsFromMiddleware({
        targets,
        trustedClaimIssuers,
        claimTypes,
        includeExpired,
        size,
        start,
      });
    }

    if (!targets) {
      throw new PolymeshError({
        code: ErrorCode.MiddlewareError,
        message: 'Cannot perform this action without an active middleware V2 connection',
      });
    }

    const identityClaimsFromChain = await this.getIdentityClaimsFromChain({
      targets,
      claimTypes,
      trustedClaimIssuers,
      includeExpired,
    });

    return {
      data: identityClaimsFromChain,
      next: null,
    };
  }

  /**
   * Retrieve the middleware client
   *
   * @throws if the middleware V2 is not enabled
   */
  public get middlewareApi(): ApolloClient<NormalizedCacheObject> {
    const { _middlewareApi: api } = this;

    if (!api) {
      throw new PolymeshError({
        code: ErrorCode.MiddlewareError,
        message: 'Cannot perform this action without an active middleware v2 connection',
      });
    }
    return api;
  }

  /**
   * @hidden
   *
   * Make a query to the middleware V2 server using the apollo client
   */
  public async queryMiddleware<Result extends Partial<Query>>(
    query: QueryOptions<OperationVariables, Result>
  ): Promise<ApolloQueryResult<Result>> {
    let result: ApolloQueryResult<Result>;
    try {
      result = await this.middlewareApi.query(query);
    } catch (err) {
      const resultMessage = err.networkError?.result?.message;
      const { message: errorMessage, stack } = err;
      const message = resultMessage ?? errorMessage;
      throw new PolymeshError({
        code: ErrorCode.MiddlewareError,
        message: `Error in middleware V2 query: ${message}`,
        stack,
      });
    }

    return result;
  }

  /**
   * @hidden
   *
   * Return whether the middleware V2 was enabled at startup
   */
  public isMiddlewareEnabled(): boolean {
    return !!this._middlewareApi;
  }

  /**
   * @hidden
   *
   * Return whether the middleware V2 is enabled and online
   */
  public async isMiddlewareAvailable(): Promise<boolean> {
    try {
      await this.middlewareApi.query(heartbeatQuery());
    } catch (err) {
      return false;
    }

    return true;
  }

  /**
   * @hidden
   *
   * Retrieve the number of the latest finalized block
   */
  public async getLatestBlock(): Promise<BigNumber> {
    const { chain } = this.polymeshApi.rpc;

    if (this.supportsSubscription()) {
      /*
       * This is faster than calling `getFinalizedHead` and then `getHeader`.
       * We're promisifying a callback subscription to the latest finalized block
       * and unsubscribing as soon as we get the first result
       */
      const gettingHeader = new Promise<Header>((resolve, reject) => {
        const gettingUnsub = chain.subscribeFinalizedHeads(header => {
          gettingUnsub
            .then(unsub => {
              unsub();
              resolve(header);
            })
            .catch(err => reject(err)); // NOSONAR
        });
      });

      const { number } = await gettingHeader;

      return u32ToBigNumber(number.unwrap());
    } else {
      /**
       * Without subscriptions we need to resort to the slower method
       */
      const finalizedHead = await chain.getFinalizedHead();
      const { number } = await chain.getHeader(finalizedHead);

      return u32ToBigNumber(number.unwrap());
    }
  }

  /**
   * @hidden
   *
   * Retrieve the network version
   */
  public async getNetworkVersion(): Promise<string> {
    const version = await this.polymeshApi.rpc.system.version();

    return textToString(version);
  }

  /**
   * @hidden
   *
   * Disconnect the Polkadot API, middleware, and render this instance and its clones unusable
   *
   * @note after disconnecting, trying to access any property in this object will result
   *   in an error
   */
  public async disconnect(): Promise<void> {
    const { polymeshApi } = this;
    let middlewareApi;

    if (this.isMiddlewareEnabled()) {
      ({ middlewareApi } = this);
    }

    this.connection.isDisconnected = true;

    if (middlewareApi) {
      middlewareApi.stop();
    }

    await delay(500); // allow pending requests to complete

    return polymeshApi.disconnect();
  }

  /**
   * @hidden
   *
   * Returns a (shallow) clone of this instance. Useful for providing a separate
   *   Context to Procedures with different signing Accounts
   *
   * @note a clone shares the connection, so disconnecting either one disconnects both
   */
  public clone(): Context {
    return Context.throwOnceDisconnected(clone(this));
  }

  /* eslint-disable @typescript-eslint/no-explicit-any */
  /**
   *  @hidden
   *
   * Creates an instance of a type as registered in the polymeshApi instance
   */
  public createType<T extends Codec = Codec, K extends string = string>(
    type: K,
    params: unknown
  ): DetectCodec<T, K> {
    try {
      return this.polymeshApi.createType(type, params);
    } catch (error) {
      throw new PolymeshError({
        code: ErrorCode.UnexpectedError,
        message: `Could not create internal Polymesh type: "${type}". Please report this error to the Polymesh team`,
        data: { type, params, error },
      });
    }
  }

  /**
   * @hidden
   *
   * Set the nonce value
   */
  public setNonce(nonce?: BigNumber): void {
    this.nonce = nonce;
  }

  /**
   * @hidden
   *
   * Retrieve the nonce value
   */
  public getNonce(): BigNumber {
    // nonce: -1 takes pending transactions into consideration.
    // More information can be found at: https://polkadot.js.org/docs/api/cookbook/tx/#how-do-i-take-the-pending-tx-pool-into-account-in-my-nonce
    return new BigNumber(this.nonce || -1);
  }

  /**
   * Retrieve middleware metadata.
   * Returns null if middleware V2 is disabled
   *
   * @note uses the middleware V2
   */
  public async getMiddlewareMetadata(): Promise<MiddlewareMetadata | null> {
    if (!this.isMiddlewareEnabled()) {
      return null;
    }

    const {
      data: {
        _metadata: {
          chain,
          specName,
          genesisHash,
          targetHeight,
          lastProcessedHeight,
          lastProcessedTimestamp,
          indexerHealthy,
        },
      },
    } = await this.queryMiddleware<Ensured<Query, '_metadata'>>(metadataQuery());

    const sqVersion = await getLatestSqVersion(this);

    /* eslint-disable @typescript-eslint/no-non-null-assertion */
    return {
      chain: chain!,
      specName: specName!,
      genesisHash: genesisHash!,
      targetHeight: new BigNumber(targetHeight!),
      lastProcessedHeight: new BigNumber(lastProcessedHeight!),
      lastProcessedTimestamp: new Date(parseInt(lastProcessedTimestamp)),
      indexerHealthy: Boolean(indexerHealthy),
      sqVersion,
    };
    /* eslint-enable @typescript-eslint/no-non-null-assertion */
  }

  /**
   * @hidden
   *
   * Retrieve POLYX transactions for a given identity or list of accounts
   *
   * @note uses the middleware V2
   * @note supports pagination
   */
  public async getPolyxTransactions(
    args: MiddlewarePaginationOptions & {
      identity?: string | Identity;
      accounts?: (string | Account)[];
      orderBy?: PolyxEntriesOrderBy | PolyxEntriesOrderBy[];
    }
  ): Promise<ResultSet<HistoricPolyxTransaction>> {
    const {
      identity,
      accounts,
      size = new BigNumber(DEFAULT_GQL_PAGE_SIZE),
      start = new BigNumber(0),
      orderBy,
    } = args;

    const {
      data: {
        polyxEntries: { nodes: transactions, totalCount },
      },
    } = await this.queryMiddleware<Ensured<Query, 'polyxEntries'>>(
      polyxTransactionsQuery(
        {
          identityId: identity ? asDid(identity) : undefined,
          addresses: accounts?.map(account => signerToString(account)),
        },
        size,
        start,
        orderBy
      )
    );

    const count = new BigNumber(totalCount);

    const data: HistoricPolyxTransaction[] = transactions.map(transaction => {
      const {
        accountId,
        identityId,
        counterpartyAddress,
        counterpartyIdentityId,
        amountAbs,
        direction,
        kind,
        pool,
        memo,
        movementId,
        holdReason,
        freeAfter,
        reservedAfter,
        frozenAfter,
        createdEvent,
        callId,
        eventId,
        moduleId,
        extrinsic,
      } = transaction;

      return {
        account: new Account({ address: accountId }, this),
        identity: identityId ? new Identity({ did: identityId }, this) : undefined,
        counterpartyAccount: counterpartyAddress
          ? new Account({ address: counterpartyAddress }, this)
          : undefined,
        counterpartyIdentity: counterpartyIdentityId
          ? new Identity({ did: counterpartyIdentityId }, this)
          : undefined,
        amount: new BigNumber(amountAbs).shiftedBy(-6),
        direction,
        kind,
        pool,
        memo: memo ?? undefined,
        movementId,
        holdReason: holdReason ?? undefined,
        balanceAfter: {
          free: new BigNumber(freeAfter).shiftedBy(-6),
          reserved: new BigNumber(reservedAfter).shiftedBy(-6),
          frozen: new BigNumber(frozenAfter).shiftedBy(-6),
        },
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        ...middlewareEventToEventIdentifier(createdEvent!),
        callId: callId ?? undefined,
        eventId,
        moduleId: moduleId ?? undefined,
        extrinsicIdx: extrinsic ? new BigNumber(extrinsic.extrinsicIdx) : undefined,
      };
    });

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * @hidden
   */
  public supportsSubscription(): boolean {
    return this.polymeshApi.hasSubscriptions;
  }

  /**
   * @hidden
   */
  public assertSupportsSubscription(): void {
    if (!this.supportsSubscription()) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message:
          'Subscriptions are not supported over http. SDK must be initialized with a ws connection in order to subscribe',
      });
    }
  }

  /**
   * Get signature for a raw payload string
   *
   * @throws if the resolved signer is an Ethereum-derived Account: `verify_any_signature` only
   *   accepts sr25519 and ed25519, so no Ethereum key can produce a valid off-chain signature
   */
  public async getSignature(args: {
    rawPayload: `0x${string}`;
    signer?: string | Account | undefined;
  }): Promise<`0x${string}`> {
    const { rawPayload, signer } = args;

    const externalSigner = this.getExternalSigner();

    if (!externalSigner?.signRaw) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message:
          'There is no signer associated with the SDK instance or the signer does not supporting raw payload',
      });
    }

    let account: string | Account;
    if (signer) {
      account = signer;
    } else {
      account = this.getSigningAddress();
    }

    const { address } = asAccount(account, this);

    if (isEthDerivedAddress(address, this.ss58Format)) {
      throw new PolymeshError({
        code: ErrorCode.NotSupported,
        message:
          'Off-chain signatures are not supported for Ethereum-derived Accounts. The chain only accepts sr25519 and ed25519 signatures for this operation',
        data: { address },
      });
    }

    const result = await externalSigner.signRaw({
      address,
      data: rawPayload,
      type: 'bytes',
    });

    return result.signature;
  }
}
