import BigNumber from 'bignumber.js';

import { BallotMeta, BallotVote } from '~/api/entities/CorporateBallot/types';
import {
  Account,
  AuthorizationRequest,
  CheckpointSchedule,
  CorporateActionBase,
  CorporateBallot,
  CustomPermissionGroup,
  DefaultPortfolio,
  FungibleAsset,
  Identity,
  KnownPermissionGroup,
  MultiSig,
  Nft,
  NumberedPortfolio,
  PolymeshTransaction,
  PolymeshTransactionBatch,
  Venue,
} from '~/internal';
import {
  AccountLike,
  AddCountStatInput,
  AGENT_TX_GROUP_VALUES,
  AssetDocument,
  AssetHolderLike,
  CheckPermissionsResult,
  CheckRolesResult,
  ClaimCountStatInput,
  ClaimTarget,
  ClaimType,
  CorporateActionKind,
  CorporateActionTargets,
  CountryCode,
  InputCaCheckpoint,
  InputCondition,
  InputStatClaim,
  InputStatType,
  InputTargets,
  InputTaxWithholding,
  InputTrustedClaimIssuer,
  KnownAssetType,
  KnownNftType,
  MetadataSpec,
  MetadataType,
  MetadataValueDetails,
  NftCollection,
  OffChainFundingReceipt,
  OfferingTier,
  PermissionedAccount,
  PermissionsLike,
  PortfolioLike,
  PortfolioMovement,
  Requirement,
  SecurityIdentifier,
  Signer,
  SignerType,
  StatType,
  TaxWithholding,
  TransactionPermissions,
  TxTag,
  VenueType,
} from '~/types';
import { Modify } from '~/types/utils';

export interface ProcedureAuthorizationStatus {
  /**
   * whether the Identity complies with all required Agent permissions
   */
  agentPermissions: CheckPermissionsResult<SignerType.Identity>;
  /**
   * whether the Account complies with all required Signer permissions
   */
  signerPermissions: CheckPermissionsResult<SignerType.Account>;
  /**
   * whether the Identity complies with all required Roles
   */
  roles: CheckRolesResult;
  /**
   * whether the Account is frozen, so it can't run the Procedure. Always `false` for one that doesn't act for the Identity, such as
   *   a transfer of the Account's own POLYX, staking or a subsidy, as the chain accepts those from a frozen Account
   */
  accountFrozen: boolean;
  /**
   * true only if the Procedure requires an Identity but the signing Account
   *   doesn't have one associated
   */
  noIdentity: boolean;
}

export interface SkipChecksOpt {
  /**
   * whether to skip the roles check
   */
  roles?: boolean;
  /**
   * whether to skip the signer permissions check
   */
  signerPermissions?: boolean;
  /**
   * whether to skip the agent permissions check
   */
  agentPermissions?: boolean;
  /**
   * whether to skip the account frozen check
   */
  accountFrozen?: boolean;
  /**
   * whether to skip the identity check (i.e. whether the signing Account has an associated Identity)
   */
  identity?: boolean;
}

export interface ProcedureOpts {
  /**
   * Account or address of a signing key to replace the current one (for this procedure only)
   */
  signingAccount?: string | Account;

  /**
   * nonce value for signing the transaction
   *
   * An {@link api/entities/Account!Account} can directly fetch its current nonce by calling {@link api/entities/Account!Account.getCurrentNonce | account.getCurrentNonce}. More information can be found at: https://polkadot.js.org/docs/api/cookbook/tx/#how-do-i-take-the-pending-tx-pool-into-account-in-my-nonce
   *
   * @note the passed value can be either the nonce itself or a function that returns the nonce. This allows, for example, passing a closure that increases the returned value every time it's called, or a function that fetches the nonce from the chain or a different source
   */
  nonce?: BigNumber | Promise<BigNumber> | (() => BigNumber | Promise<BigNumber>);

  /**
   * This option allows for transactions that never expire, aka "immortal". By default, a transaction is only valid for approximately 5 minutes (250 blocks) after its construction. Allows for transaction construction to be decoupled from its submission, such as requiring manual approval for the signing or providing "at least once" guarantees.
   *
   * More information can be found [here](https://wiki.polkadot.network/docs/build-protocol-info#transaction-mortality). Note the Polymesh chain will **never** reap Accounts, so the risk of a replay attack is mitigated.
   */
  mortality?: MortalityProcedureOpt;

  /**
   * These options will only apply when the `signingAccount` is a MultiSig signer and the transaction is being wrapped as a proposal
   */
  multiSigOpts?: MultiSigProcedureOpt;

  /**
   * Set to `true` for a MultiSig signer to act as its own Account, with its own POLYX, instead of proposing the transaction to the MultiSig. The transaction is then run with `.run` or `.broadcast`. Has no effect if the `signingAccount` is not a MultiSig signer
   *
   * @note a MultiSig signer has no Identity of its own, so this is only possible for transactions that need none: POLYX transfers, staking, subsidies, mapping the Account to its Ethereum address, recovering POLYX sent to that address, and batches of those. Preparing any other throws an error
   */
  actAsSigningKey?: boolean;

  /**
   * This option allows for skipping checks for the Procedure. By default, all checks are performed.
   *
   * This can be useful while batching transactions which could have failed due to insufficient roles or permissions individually, but you don't want to fail the entire batch.
   *
   * @note even if the checks are skipped from being validated on the SDK, they will still be validated on the chain
   */
  skipChecks?: SkipChecksOpt;

  /**
   * Bounds on how long the SDK will wait when submitting and tracking the transaction. See
   *   {@link SubmissionOpts} for what applies with none
   */
  submission?: SubmissionOpts;
}

/**
 * Bounds on how long the SDK waits while submitting a transaction and tracking it to a finalized
 *   block. With no `broadcastTimeout` the wait for the signer is indefinite. With no
 *   `watchTimeout` the wait is indefinite where the node reports on the transaction, while a scan
 *   of blocks for it gives up after about 10 finalized blocks, or 30 seconds over HTTP, with a
 *   `TransactionTimeout`. A `watchTimeout` of `Infinity` has that scan go on until the transaction
 *   is found
 *
 * @note a timeout only stops the SDK *waiting*. It never cancels the transaction — a transaction
 *   that was already handed to a signer or broadcast may still be included in a block afterwards.
 *   Use {@link api/client/Network!Network.watchTransaction | network.watchTransaction} to resume
 *   tracking one that timed out
 *
 * @note both apply where the SDK locates the transaction by scanning blocks: any connection without
 *   subscription support, and transactions broadcast by an Ethereum wallet. When the SDK submits
 *   over a subscription-capable connection, the node reports status directly:
 *   `transaction.run()` then uses neither bound, while
 *   {@link api/client/Network!Network.submitTransaction | network.submitTransaction} and
 *   {@link api/client/Network!Network.submitEthTransaction | network.submitEthTransaction} use
 *   both: `broadcastTimeout` until the node acknowledges the transaction, and `watchTimeout` over
 *   the whole call, covering both broadcasting and the wait for a finalized block
 */
export interface SubmissionOpts {
  /**
   * milliseconds to wait for the signer (or Ethereum wallet) to accept the transaction and
   *   broadcast it. This is the window that covers a wallet confirmation prompt, so it should be
   *   generous enough for a human to respond
   */
  broadcastTimeout?: number;

  /**
   * milliseconds to wait, after the transaction has been broadcast, for it to appear in a
   *   finalized block
   */
  watchTimeout?: number;
}

/**
 * This transaction will never expire
 */
export interface ImmortalProcedureOptValue {
  readonly immortal: true;
}

/**
 * This transaction will be rejected if not included in a block after a while (default: ~5 minutes)
 */
export interface MortalProcedureOptValue {
  readonly immortal: false;
  /**
   * The number of blocks the for which the transaction remains valid. Target block time is 6 seconds. The default should suffice for most use cases
   *
   * @note this value will get rounded up to the closest power of 2, e.g. `65` rounds up to `128`
   * @note this value should not exceed 4096, which is the chain's `BlockHashCount` as the lesser of the two will be used.
   */
  readonly lifetime?: BigNumber;
}

export interface MultiSigProcedureOpt {
  /**
   * when the proposal lapses if it has not been executed or rejected. It never does if not given
   */
  expiry?: Date;
}

export type MortalityProcedureOpt = ImmortalProcedureOptValue | MortalProcedureOptValue;

export interface CreateTransactionBatchProcedureMethod {
  <ReturnValues extends readonly [unknown, unknown, ...unknown[]]>(
    args: CreateTransactionBatchParams<ReturnValues>,
    opts?: ProcedureOpts
  ): Promise<PolymeshTransactionBatch<ReturnValues, ReturnValues>>;
  // a list of one transaction is not batched, and one of unknown length can have just one
  <ReturnValues extends readonly [...unknown[]]>(
    args: CreateTransactionBatchParams<ReturnValues>,
    opts?: ProcedureOpts
  ): Promise<GenericPolymeshTransaction<ReturnValues, ReturnValues>>;
  checkAuthorization: <ReturnValues extends [...unknown[]]>(
    args: CreateTransactionBatchParams<ReturnValues>,
    opts?: ProcedureOpts
  ) => Promise<ProcedureAuthorizationStatus>;
}

export interface ProcedureMethod<
  MethodArgs,
  ProcedureReturnValue,
  ReturnValue = ProcedureReturnValue
> {
  (args: MethodArgs, opts?: ProcedureOpts): Promise<
    GenericPolymeshTransaction<ProcedureReturnValue, ReturnValue>
  >;
  checkAuthorization: (
    args: MethodArgs,
    opts?: ProcedureOpts
  ) => Promise<ProcedureAuthorizationStatus>;
}

export interface OptionalArgsProcedureMethod<
  MethodArgs,
  ProcedureReturnValue,
  ReturnValue = ProcedureReturnValue
> {
  (args?: MethodArgs, opts?: ProcedureOpts): Promise<
    GenericPolymeshTransaction<ProcedureReturnValue, ReturnValue>
  >;
  checkAuthorization: (
    args?: MethodArgs,
    opts?: ProcedureOpts
  ) => Promise<ProcedureAuthorizationStatus>;
}

export interface NoArgsProcedureMethod<ProcedureReturnValue, ReturnValue = ProcedureReturnValue> {
  (opts?: ProcedureOpts): Promise<GenericPolymeshTransaction<ProcedureReturnValue, ReturnValue>>;
  checkAuthorization: (opts?: ProcedureOpts) => Promise<ProcedureAuthorizationStatus>;
}

/**
 * Targets of a corporate action in a flexible structure for input purposes
 */
export type InputCorporateActionTargets = Modify<
  CorporateActionTargets,
  {
    identities: (string | Identity)[];
  }
>;

/**
 * Per-Identity tax withholdings of a corporate action in a flexible structure for input purposes
 */
export type InputCorporateActionTaxWithholdings = Modify<
  TaxWithholding,
  {
    identity: string | Identity;
  }
>[];

export type GenericPolymeshTransaction<ProcedureReturnValue, ReturnValue> =
  | PolymeshTransaction<ProcedureReturnValue, ReturnValue>
  | PolymeshTransactionBatch<ProcedureReturnValue, ReturnValue>;

export type TransactionArray<ReturnValues extends readonly [...unknown[]]> = {
  // The type has to be any here to account for procedures with transformed return values
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [K in keyof ReturnValues]: GenericPolymeshTransaction<any, ReturnValues[K]>;
};

/**
 * Transaction data for display purposes
 */
export interface TxData<Args extends unknown[] = unknown[]> {
  /**
   * transaction string identifier
   */
  tag: TxTag;
  /**
   * arguments with which the transaction will be called
   */
  args: Args;
}

// Roles

export enum RoleType {
  TickerOwner = 'TickerOwner',
  VenueOwner = 'VenueOwner',
  PortfolioCustodian = 'PortfolioCustodian',
  CorporateActionsAgent = 'CorporateActionsAgent',
  // eslint-disable-next-line @typescript-eslint/no-shadow
  Identity = 'Identity',
  DidRegistrar = 'DidRegistrar',
}

export interface TickerOwnerRole {
  type: RoleType.TickerOwner;
  ticker: string;
}

export interface DidRegistrarRole {
  type: RoleType.DidRegistrar;
}

export interface VenueOwnerRole {
  type: RoleType.VenueOwner;
  venueId: BigNumber;
}

export interface PortfolioId {
  did: string;
  number?: BigNumber | undefined;
}

export type AssetHolderId = string | PortfolioId;

export interface PortfolioCustodianRole {
  type: RoleType.PortfolioCustodian;
  portfolioId: PortfolioId;
}

export interface IdentityRole {
  type: RoleType.Identity;
  did: string;
}

export type Role =
  | TickerOwnerRole
  | VenueOwnerRole
  | PortfolioCustodianRole
  | IdentityRole
  | DidRegistrarRole;

/**
 * Transaction Groups (for secondary key permissions purposes)
 * Includes all transactions that agents can perform plus secondary key specific transactions
 */
export enum TxGroup {
  /**
   * Advanced Asset Management operations
   * @see {@link types/txGroupConstants!ADVANCED_ASSET_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  AdvancedAssetManagement = 'AdvancedAssetManagement',

  /**
   * Asset management operations
   * @see {@link types/txGroupConstants!ASSET_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  AssetManagement = 'AssetManagement',

  /**
   * Asset Document Management operations
   * @see {@link types/txGroupConstants!ASSET_DOCUMENT_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  AssetDocumentManagement = 'AssetDocumentManagement',

  /**
   * Asset Metadata Management operations
   * @see {@link types/txGroupConstants!ASSET_METADATA_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  AssetMetadataManagement = 'AssetMetadataManagement',

  /**
   * Asset Registration operations
   * @see {@link types/txGroupConstants!ASSET_REGISTRATION_TX_TAGS} for the complete list of transactions
   */
  AssetRegistration = 'AssetRegistration',

  /**
   * Authorization Management operations
   * @see {@link types/txGroupConstants!AUTHORIZATION_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  AuthorizationManagement = 'AuthorizationManagement',

  /**
   * Capital distribution management
   * @see {@link types/txGroupConstants!CAPITAL_DISTRIBUTION_TX_TAGS} for the complete list of transactions
   */
  CapitalDistribution = 'CapitalDistribution',

  /**
   * CDD Registration operations
   * @see {@link types/txGroupConstants!CDD_REGISTRATION_TX_TAGS} for the complete list of transactions
   *
   * @deprecated as of chain v8 the underlying extrinsics are deprecated and no longer attach a
   *   `CustomerDueDiligence` claim. Use {@link TxGroup.DidRegistration} instead.
   */
  CddRegistration = 'CddRegistration',

  /**
   * DID Registration operations
   * @see {@link types/txGroupConstants!DID_REGISTRATION_TX_TAGS} for the complete list of transactions
   */
  DidRegistration = 'DidRegistration',

  /**
   * Instruction Mediation operations
   * @see {@link types/txGroupConstants!INSTRUCTION_MEDIATION_TX_TAGS} for the complete list of transactions
   */
  InstructionMediation = 'InstructionMediation',

  /**
   * Checkpoint management
   * @see {@link types/txGroupConstants!CHECKPOINT_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  CheckpointManagement = 'CheckpointManagement',

  /**
   * Claims Management operations
   * @see {@link types/txGroupConstants!CLAIMS_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  ClaimsManagement = 'ClaimsManagement',

  /**
   * Compliance management operations
   * @see {@link types/txGroupConstants!COMPLIANCE_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  ComplianceManagement = 'ComplianceManagement',

  /**
   * Corporate actions management
   * @see {@link types/txGroupConstants!CORPORATE_ACTIONS_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  CorporateActionsManagement = 'CorporateActionsManagement',

  /**
   * Corporate ballot management
   * @see {@link types/txGroupConstants!CORPORATE_BALLOT_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  CorporateBallotManagement = 'CorporateBallotManagement',

  /**
   * Corporate voting operations
   * @see {@link types/txGroupConstants!CORPORATE_VOTING_TX_TAGS} for the complete list of transactions
   */
  CorporateVoting = 'CorporateVoting',

  /**
   * External Agent Management operations
   * @see {@link types/txGroupConstants!EXTERNAL_AGENT_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  ExternalAgentManagement = 'ExternalAgentManagement',

  /**
   * External Agent Participation operations
   * @see {@link types/txGroupConstants!EXTERNAL_AGENT_PARTICIPATION_TX_TAGS} for the complete list of transactions
   */
  ExternalAgentParticipation = 'ExternalAgentParticipation',

  /**
   * Issuance operations
   * @see {@link types/txGroupConstants!ISSUANCE_TX_TAGS} for the complete list of transactions
   */
  Issuance = 'Issuance',

  /**
   * MultiSig account management
   * @see {@link types/txGroupConstants!MULTISIG_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  MultiSigManagement = 'MultiSigManagement',

  /**
   * Portfolio management operations
   * @see {@link types/txGroupConstants!PORTFOLIO_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  PortfolioManagement = 'PortfolioManagement',

  /**
   * Redemption operations
   * @see {@link types/txGroupConstants!REDEMPTION_TX_TAGS} for the complete list of transactions
   */
  Redemption = 'Redemption',

  /**
   * Settlement Management operations
   * @see {@link types/txGroupConstants!SETTLEMENT_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  SettlementManagement = 'SettlementManagement',

  /**
   * STO Management operations
   * @see {@link types/txGroupConstants!STO_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  StoManagement = 'StoManagement',

  /**
   * Trusted Claim Issuers Management operations
   * @see {@link types/txGroupConstants!TRUSTED_CLAIM_ISSUERS_MANAGEMENT_TX_TAGS} for the complete list of transactions
   */
  TrustedClaimIssuersManagement = 'TrustedClaimIssuersManagement',
}
/**
 * Type-level union of the `TxGroup` values that External Agents can use.
 *
 * - Derived from {@link types/txGroupConstants!AGENT_TX_GROUP_VALUES}
 * - For iteration or runtime checks, prefer the {@link types/txGroupConstants!AGENT_TX_GROUP_VALUES} constant.
 * - All transactions in these groups are available to both Agents and Secondary Keys.
 */
export type AgentTxGroup = (typeof AGENT_TX_GROUP_VALUES)[number];

export type SetTransferRestrictionParams =
  | CountTransferRestrictionInput
  | PercentageTransferRestrictionInput
  | ClaimCountTransferRestrictionInput
  | ClaimPercentageTransferRestrictionInput;

export type AddCountStatParams = AddCountStatInput & {
  type: StatType.Count;
};

export type AddBalanceStatInput = {
  /**
   * The total asset holder balance value for the stat
   *
   * @note If not provided when enabling a stat, it will default to zero.
   *   If not provided when updating stats, the current value will remain unchanged
   */
  balance?: BigNumber;
};

export type AddBalanceStatParams = AddBalanceStatInput & {
  type: StatType.Balance;
};

export type AddClaimCountStatParams = ClaimCountStatInput & {
  type: StatType.ScopedCount;
};

export type ClaimBalanceStatInput =
  | {
      issuer: Identity;
      claimType: ClaimType.Accredited;
      /**
       * The total balance values for token holder with the accredited and non-accredited claim
       *
       * @note If not provided when enabling a stat, values will default to zero.
       *   If not provided when updating stats, the current values will remain unchanged
       */
      value?: { accredited: BigNumber; nonAccredited: BigNumber };
    }
  | {
      issuer: Identity;
      claimType: ClaimType.Affiliate;
      /**
       * The total balance values for token holder with the affiliate and non-affiliate claim
       *
       * @note If not provided when enabling a stat, values will default to zero.
       *   If not provided when updating stats, the current values will remain unchanged
       */
      value?: { affiliate: BigNumber; nonAffiliate: BigNumber };
    }
  | {
      issuer: Identity;
      claimType: ClaimType.Jurisdiction;
      /**
       * The total balance values for token holder per jurisdiction claim
       *
       * @note If not provided when enabling a stat, values will default to zero.
       *   If not provided when updating stats, the current values will remain unchanged
       */
      value?: { countryCode: CountryCode | undefined; balance: BigNumber }[];
    };

export type AddClaimBalanceStatParams = ClaimBalanceStatInput & {
  type: StatType.ScopedBalance;
};

export type AddAssetStatParams = { asset: FungibleAsset } & (
  | AddCountStatParams
  | AddBalanceStatParams
  | AddClaimCountStatParams
  | AddClaimBalanceStatParams
);

export type SetTransferRestrictionStatParams = {
  stats: (
    | AddCountStatParams
    | AddBalanceStatParams
    | AddClaimCountStatParams
    | AddClaimBalanceStatParams
  )[];
};

export enum TransferRestrictionType {
  Count = 'Count',
  Percentage = 'Percentage',
  ClaimCount = 'ClaimCount',
  ClaimPercentage = 'ClaimPercentage',
}

export interface ClaimCountRestrictionValue {
  min: BigNumber;
  max?: BigNumber | undefined;
  issuer: Identity;
  claim: InputStatClaim;
}

export interface ClaimPercentageRestrictionValue {
  min: BigNumber;
  max: BigNumber;
  issuer: Identity;
  claim: InputStatClaim;
}

export type TransferRestriction =
  | {
      type: TransferRestrictionType.Count;
      value: BigNumber;
    }
  | { type: TransferRestrictionType.Percentage; value: BigNumber }
  | {
      type: TransferRestrictionType.ClaimCount;
      value: ClaimCountRestrictionValue;
    }
  | {
      type: TransferRestrictionType.ClaimPercentage;
      value: ClaimPercentageRestrictionValue;
    };

export interface TransferRestrictionInputCount {
  count: BigNumber;
  type: TransferRestrictionType.Count;
}

export interface CountTransferRestrictionInput {
  /**
   * limit on the amount of different (unique) investors that can hold the Asset at once
   */
  count: BigNumber;
  type: TransferRestrictionType.Count;
}

export interface PercentageTransferRestrictionInput {
  /**
   * maximum percentage (0-100) of the total supply of the Asset that can be held by a single investor at once
   */
  percentage: BigNumber;
  type: TransferRestrictionType.Percentage;
}

export interface ClaimCountTransferRestrictionInput {
  min: BigNumber;
  max?: BigNumber;
  issuer: Identity;
  claim: InputStatClaim;
  type: TransferRestrictionType.ClaimCount;
}
export interface ClaimPercentageTransferRestrictionInput {
  min: BigNumber;
  max: BigNumber;
  issuer: Identity;
  claim: InputStatClaim;
  type: TransferRestrictionType.ClaimPercentage;
}

export interface TransferRestrictionInputPercentage {
  percentage: BigNumber;
  type: TransferRestrictionType.Percentage;
}

export interface TransferRestrictionClaimCountInput {
  min: BigNumber;
  max?: BigNumber;
  issuer: Identity;
  claim: InputStatClaim;
  type: TransferRestrictionType.ClaimCount;
}
export interface TransferRestrictionInputClaimPercentage {
  min: BigNumber;
  max: BigNumber;
  issuer: Identity;
  claim: InputStatClaim;
  type: TransferRestrictionType.ClaimPercentage;
}

export type TransferRestrictionParams = {
  restrictions: (
    | TransferRestrictionInputCount
    | TransferRestrictionInputPercentage
    | TransferRestrictionClaimCountInput
    | TransferRestrictionInputClaimPercentage
  )[];
};

export type AddCountTransferRestrictionParams = CountTransferRestrictionInput & {
  type: TransferRestrictionType.Count;
};

export type TransferRestrictionExemptionParams = {
  type: StatType;
  identities: (Identity | string)[];
  claim?: ClaimType;
};

export interface SetCountTransferRestrictionsParams {
  /**
   * array of Count Transfer Restrictions with their corresponding exemptions (if applicable)
   */
  restrictions: CountTransferRestrictionInput[];
  type: TransferRestrictionType.Count;
}

export interface SetClaimCountTransferRestrictionsParams {
  restrictions: ClaimCountTransferRestrictionInput[];
  type: TransferRestrictionType.ClaimCount;
}

export interface SetClaimPercentageTransferRestrictionsParams {
  restrictions: ClaimPercentageTransferRestrictionInput[];
  type: TransferRestrictionType.ClaimPercentage;
}

export interface InviteAccountParams {
  targetAccount: string | Account;
  permissions?: PermissionsLike;
  expiry?: Date;
}

export interface AcceptPrimaryKeyRotationParams {
  /**
   * Authorization from the owner who initiated the change
   */
  ownerAuth: BigNumber | AuthorizationRequest;
}

export interface ModifySignerPermissionsParams {
  /**
   * list of secondary Accounts
   */
  secondaryAccounts: Modify<
    PermissionedAccount,
    { account: string | Account; permissions: PermissionsLike }
  >[];
}

export interface RemoveSecondaryAccountsParams {
  accounts: Account[];
}

export interface AccountWithSignature {
  /**
   * The secondary Account along with its permissions to be added
   *
   * @note This account should not be linked to any other Identity
   */
  secondaryAccount: Modify<
    PermissionedAccount,
    { account: string | Account; permissions: PermissionsLike }
  >;
  /**
   * Off-chain authorization signature generated by `secondaryAccount` signing of the target Id authorization
   *
   * Target Id authorization consists of the target Identity (to which the secondary account will be added),
   * off chain authorization nonce of the target Identity and expiry date (same as `expiresAt` value) until which the off chain authorization will be valid.
   * Signature has to be generated encoding the target Id authorization value in the specified order.
   *
   * @note Nonce value can be fetched using {@link api/entities/Identity!Identity.getOffChainAuthorizationNonce | Identity.getOffChainAuthorizationNonce }
   * Signature can also be generated using the method {@link api/client/AccountManagement!AccountManagement.generateOffChainAuthSignature | accountManagement.generateOffChainAuthSignature }
   */
  authSignature: string;
}

export interface AddSecondaryAccountsParams {
  /**
   * Expiry date until which all the off chain authorizations received from each account is valid
   */
  expiresAt: Date;

  /**
   * List of accounts to be added as secondary accounts along with their off chain authorization signatures
   */
  accounts: AccountWithSignature[];
}

export interface AcceptSubsidyParams {
  /**
   * Account providing the subsidy
   */
  subsidizer: string | Account;
}

export interface RevokeSubsidyParams {
  /**
   * Account whose pending subsidy will be revoked
   */
  beneficiary: string | Account;
}

export interface SubsidizeAccountParams {
  /**
   * Account to subsidize
   */
  beneficiary: string | Account;
  /**
   * amount of POLYX to be subsidized. This can be increased/decreased later on
   */
  allowance: BigNumber;
}

export interface CreateAssetParams {
  name: string;
  /**
   * Amount of Asset tokens to be minted on creation (optional; by default, no tokens are minted).
   */
  initialSupply?: BigNumber;
  /**
   * Portfolio to which the Asset tokens will be issued on creation (optional; defaults to the default portfolio).
   */
  portfolioId?: BigNumber;
  /**
   * Whether a single Asset token can be divided into decimal parts.
   */
  isDivisible: boolean;
  /**
   * Type of security that the Asset represents (e.g., Equity, Debt, Commodity). Common values are included in the
   *   {@link types!KnownAssetType} enum, but custom values can be used as well. Custom values must be registered on-chain the first time
   *   they're used, requiring an additional transaction. They aren't tied to a specific Asset.
   *   If using a custom type, it can be provided as a string (representing name) or a BigNumber (representing the custom type ID).
   */
  assetType: KnownAssetType | string | BigNumber;
  /**
   * Array of domestic or international alphanumeric security identifiers for the Asset (e.g., ISIN, CUSIP, FIGI).
   */
  securityIdentifiers?: SecurityIdentifier[];
  /**
   * (Optional) funding round in which the Asset currently is (e.g., Series A, Series B).
   */
  fundingRound?: string;
  documents?: AssetDocument[];

  /**
   * (Optional) type of statistics that should be enabled for the Asset.
   *
   * Enabling statistics allows for TransferRestrictions to be made. For example, the SEC requires registration for a company that
   * has either more than 2000 investors or more than 500 non-accredited investors. To prevent crossing this limit, two restrictions are
   * needed: a `Count` of 2000, and a `ScopedCount` of non-accredited with a maximum of 500. [source](https://www.sec.gov/info/smallbus/secg/jobs-act-section-12g-small-business-compliance-guide.htm)
   *
   * These restrictions require a `Count` and `ScopedCount` statistic to be created. Although they can be created after the Asset is made, it is recommended to create statistics
   * before the Asset is circulated. Count statistics made after Asset creation need their initial value set, so it is simpler to create them before investors hold the Asset.
   * If you need to create a stat for an Asset after creation, you can use the {@link api/entities/Asset/Fungible/TransferRestrictions!TransferRestrictions.setStats | TransferRestrictions.setStats } method in the {@link api/entities/Asset/Fungible/TransferRestrictions!TransferRestrictions | TransferRestrictions} namespace.
   */
  initialStatistics?: InputStatType[];
}

export interface IssueTokensParams {
  /**
   * amount of Asset tokens to be issued
   */
  amount: BigNumber;
  /**
   * portfolio to which the Asset tokens will be issued (optional, default is the default portfolio)
   */
  portfolioId?: BigNumber;

  /**
   * (optional) Account to which the Asset tokens will be issued
   *
   * @note only one of `portfolioId` or `account` can be provided. If both are not provided, assets are issued in default portfolio
   * @note it can only be the Account that sends the transaction. For a signer of a MultiSig that is the MultiSig, not its own Account
   */
  account?: string;
}

export interface CreateAssetWithTickerParams extends CreateAssetParams {
  /**
   * (optional) ticker to be linked with the Asset
   */
  ticker?: string;
}

export interface GlobalCollectionKeyInput {
  type: MetadataType.Global;
  id: BigNumber;
}

export interface LocalCollectionKeyInput {
  type: MetadataType.Local;
  name: string;
  spec: MetadataSpec;
}

/**
 * Global key must be registered. local keys must provide a specification as they are created with the NftCollection
 */
export type CollectionKeyInput = GlobalCollectionKeyInput | LocalCollectionKeyInput;

export interface CreateNftCollectionParams {
  /**
   * The ID of the asset to be used to create the collection.
   * If no assetId is provided, a new asset with `NonFungible` asset type will be created
   */
  assetId?: string;
  /**
   * The primary identifier for the collection.
   * The ticker must either be free, or the signer has appropriate permissions if reserved.
   *
   * This value (if provided) is then linked to the `assetId` asset.
   */
  ticker?: string;
  /**
   * The collection name. defaults to `ticker`
   */
  name?: string;
  /**
   * @throws if provided string that does not have a custom type
   * @throws if provided a BigNumber that does not correspond to a custom type
   */
  nftType: KnownNftType | string | BigNumber;
  /**
   * array of domestic or international alphanumeric security identifiers for the Asset (e.g. ISIN, CUSIP, FIGI)
   */
  securityIdentifiers?: SecurityIdentifier[];
  /**
   * The required metadata values each NFT in the collection will have
   *
   * @note Images — Most Polymesh networks (mainnet, testnet, etc.) have global metadata keys registered to help standardize displaying images
   * If `imageUri` is specified as a collection key, then each token will need to be issued with an image URI.
   */
  collectionKeys: CollectionKeyInput[];
  /**
   * Links to off chain documents related to the NftCollection
   */
  documents?: AssetDocument[];

  /**
   * A optional field that can be used to provide information about the funding state of the asset
   */
  fundingRound?: string;
}

export interface ReserveTickerParams {
  /**
   * ticker symbol to reserve
   */
  ticker: string;
  extendPeriod?: boolean;
}

export enum ClaimOperation {
  Revoke = 'Revoke',
  Add = 'Add',
  Edit = 'Edit',
}

export interface AddClaimsParams {
  /**
   * array of claims to be added
   */
  claims: ClaimTarget[];
  operation: ClaimOperation.Add;
}

export interface EditClaimsParams {
  /**
   * array of claims to be edited
   */
  claims: ClaimTarget[];
  operation: ClaimOperation.Edit;
}

export interface RevokeClaimsParams {
  /**
   * array of claims to be revoked
   */
  claims: Omit<ClaimTarget, 'expiry'>[];
  operation: ClaimOperation.Revoke;
}

export type ModifyClaimsParams = AddClaimsParams | EditClaimsParams | RevokeClaimsParams;

export interface RegisterIdentityParams {
  /**
   * The Account that should function as the primary key of the newly created Identity. Can be ss58 encoded address or an instance of Account
   */
  targetAccount: string | Account;
  /**
   * (optional) secondary accounts for the new Identity with their corresponding permissions.
   * @note Each Account will need to accept the generated authorizations before being linked to the Identity
   */
  secondaryAccounts?: Modify<PermissionedAccount, { permissions: PermissionsLike }>[];
  /**
   * (optional) also issue a CDD claim for the created DID, completing the onboarding process for the Account
   *
   * @note as of chain v8, `cdd_register_did`/`cdd_register_did_with_cdd` are deprecated and no
   *   longer attach a `CustomerDueDiligence` claim, so this flag no longer has any on-chain effect
   */
  createCdd?: boolean;
  /**
   * (optional) when the generated CDD claim should expire, `createCdd` must be true if specified
   *
   * @note as of chain v8, this no longer has any on-chain effect (see `createCdd`)
   */
  expiry?: Date;
}

export interface RegisterDidParams {
  /**
   * The Account that should function as the primary key of the newly created Identity. Can be ss58 encoded address or an instance of Account
   */
  targetAccount: string | Account;
}

export interface AttestPrimaryKeyRotationParams {
  /**
   * The Account that will be attested to become the primary key of the `identity`. Can be ss58 encoded address or an instance of Account
   */
  targetAccount: string | Account;

  /**
   * Identity or the DID of the Identity that is to be rotated
   */
  identity: string | Identity;

  /**
   * (optional) when the generated authorization should expire
   */
  expiry?: Date;
}

export interface RotatePrimaryKeyParams {
  /**
   * The Account that should function as the primary key of the newly created Identity. Can be ss58 encoded address or an instance of Account
   */
  targetAccount: string | Account;

  /**
   * (optional) when the generated authorization should expire
   */
  expiry?: Date;
}

export type RotatePrimaryKeyToSecondaryParams = {
  permissions: PermissionsLike;
  /**
   * The Account that should function as the primary key of the newly created Identity. Can be ss58 encoded address or an instance of Account
   */
  targetAccount: string | Account;
  /**
   * (optional) when the generated authorization should expire
   */
  expiry?: Date;
};

export interface TransferPolyxParams {
  /**
   * Account that will receive the POLYX
   */
  to: string | Account;
  /**
   * amount of POLYX to be transferred
   */
  amount: BigNumber;
  /**
   * identifier string to help differentiate transfers
   */
  memo?: string;
}

export interface InstructionFungibleLeg {
  amount: BigNumber;
  from: AssetHolderLike;
  to: AssetHolderLike;
  asset: string | FungibleAsset;
}

export interface InstructionNftLeg {
  nfts: (BigNumber | Nft)[];
  from: AssetHolderLike;
  to: AssetHolderLike;
  asset: string | NftCollection;
}

export interface InstructionOffChainLeg {
  from: string | Identity;
  to: string | Identity;
  /**
   * the ticker of the off chain asset
   */
  asset: string;
  offChainAmount: BigNumber;
}

export type InstructionLeg = InstructionFungibleLeg | InstructionNftLeg | InstructionOffChainLeg;

export type AddInstructionParams = {
  /**
   * array of Asset movements
   */
  legs: InstructionLeg[];
  /**
   * date at which the trade was agreed upon (optional, for off chain trades)
   */
  tradeDate?: Date;
  /**
   * date at which the trade was executed (optional, for off chain trades)
   */
  valueDate?: Date;
  /**
   * identifier string to help differentiate instructions
   */
  memo?: string;
  /**
   * additional identities that must affirm the instruction
   *
   * @note mediators are mandatory if settlement is to be locked for execution (providing `endAfterLock`)
   */
  mediators?: (string | Identity)[];
} & (
  | {
      /**
       * block at which the Instruction will be executed automatically (optional, the Instruction will be executed when all participants have authorized it if not supplied)
       */
      endBlock?: BigNumber;
    }
  | {
      /**
       * block after which the Instruction can be manually executed (optional, the Instruction will be executed when all participants have authorized it if not supplied)
       */
      endAfterBlock?: BigNumber;
    }
  | {
      /**
       * the Instruction will be executed when all the parties have given their affirmation and the lock is released
       */
      endAfterLock?: true;
    }
);

export interface AddInstructionsParams {
  /**
   * array of Instructions to be added in the Venue
   */
  instructions: AddInstructionParams[];
}

export type AddInstructionWithVenueIdParams = AddInstructionParams & {
  venueId: BigNumber | undefined;
};

export interface InstructionIdParams {
  id: BigNumber;
}

export enum InstructionAffirmationOperation {
  Affirm = 'Affirm',
  Reject = 'Reject',
  AffirmAsMediator = 'AffirmAsMediator',
  RejectAsMediator = 'RejectAsMediator',
}

export type RejectInstructionParams = {
  /**
   * (optional) Asset holder that the signer controls and wants to reject the instruction
   */
  assetHolder?: AssetHolderLike;
};

export enum SignerKeyRingType {
  Ed25519 = 'Ed25519',
  Sr25519 = 'Sr25519',
  Ecdsa = 'Ecdsa',
}

export interface OffChainSignature {
  type: SignerKeyRingType;
  /**
   * The off chain signature value.
   * NOTE: The off chain payload should be wrapped with bytes before signing. For e.g. `<Bytes>Off chain payload</Bytes>` should be signed to get the signature value
   */
  value: `0x${string}`;
}

export interface OffChainAffirmationReceipt {
  /**
   * Unique receipt number set by the signer for their receipts
   */
  uid: BigNumber;
  /**
   * Index of the off chain leg within the instruction to be affirmed
   */
  legId: BigNumber;
  /**
   * Signer of this receipt
   */
  signer: string | Account;
  /**
   * Signature confirming the receipt details
   */
  signature: OffChainSignature;
  /**
   * (optional) Metadata value that can be used to attach messages to the receipt
   */
  metadata: string | undefined;
  /**
   * Timestamp at which the receipt expires
   */
  expiresAt: Date;
}

export type AffirmInstructionParams = {
  /**
   * (optional) Asset holders that the signer controls and wants to affirm the instruction
   *
   * @note if empty, all the legs containing any custodied portfolios or accounts of of the signer will be affirmed
   */
  holders?: AssetHolderLike[];

  /**
   * (optional) list of offchain receipts required for affirming offchain legs(if any) in the instruction
   *
   * Receipt can be generated using {@link api/entities/Instruction!Instruction.generateOffChainAffirmationReceipt | generateOffChainAffirmationReceipt} method
   */
  receipts?: OffChainAffirmationReceipt[];
};

export type AffirmAsMediatorParams = {
  expiry?: Date;
};

export type ModifyInstructionAffirmationParams = InstructionIdParams &
  (
    | ({
        operation: InstructionAffirmationOperation.Affirm;
      } & AffirmInstructionParams)
    | ({
        operation: InstructionAffirmationOperation.Reject;
      } & RejectInstructionParams)
    | ({
        operation: InstructionAffirmationOperation.AffirmAsMediator;
      } & AffirmAsMediatorParams)
    | {
        operation: InstructionAffirmationOperation.RejectAsMediator;
      }
  );

export interface ExecuteManualInstructionParams {
  /**
   * (optional) Set to `true` to skip affirmation check, useful for batch transactions
   */
  skipAffirmationCheck?: boolean;
}

export interface CreateVenueParams {
  description: string;
  type: VenueType;
  /**
   * (optional) list of signers that are allowed to sign receipts for this venue
   */
  signers?: (string | Account)[];
}

export interface UpdateVenueSignersParams {
  signers: (string | Account)[];
}

export interface ControllerTransferParams {
  /**
   * portfolio (or portfolio ID) or account from which Assets will be transferred. One of `origin`
   *   or `originPortfolio` is required
   */
  origin?: AssetHolderLike;
  /**
   * portfolio (or portfolio ID) from which Assets will be transferred
   *
   * @deprecated in favour of `origin`, which means the same thing and also accepts an Account.
   *   Passing both throws. This will be removed in the next major version
   */
  originPortfolio?: PortfolioLike;
  /**
   * amount of Asset tokens to transfer
   */
  amount: BigNumber;

  /**
   * (optional) portfolio (or portfolio ID) or account to which Assets will be transferred to. Defaults to the caller's default portfolio.
   *   From Polymesh 8.1.1 it can be any portfolio or account; before, it must be one of the caller's own portfolios or the signing account
   */
  destination?: AssetHolderLike;
}

export interface NftControllerTransferParams {
  /**
   * portfolio (or portfolio ID) or account from which NFTs will be transferred. One of `origin`
   *   or `originPortfolio` is required
   */
  origin?: AssetHolderLike;
  /**
   * portfolio (or portfolio ID) from which NFTs will be transferred
   *
   * @deprecated in favour of `origin`, which means the same thing and also accepts an Account.
   *   Passing both throws. This will be removed in the next major version
   */
  originPortfolio?: PortfolioLike;
  /**
   * The NFTs to transfer
   */
  nfts: (Nft | BigNumber)[];

  /**
   * (optional) portfolio (or portfolio ID) or account to which NFTs will be transferred to. Defaults to the caller's default portfolio.
   *   From Polymesh 8.1.1 it can be any portfolio or account; before, it must be one of the caller's own portfolios or the signing account
   */
  destination?: AssetHolderLike;
}

export type ModifyAssetParams =
  | {
      /**
       * makes an indivisible Asset divisible
       */
      makeDivisible?: true;
      name: string;
      fundingRound?: string;
      identifiers?: SecurityIdentifier[];
      assetType?: KnownAssetType | string | BigNumber;
    }
  | {
      makeDivisible: true;
      name?: string;
      fundingRound?: string;
      identifiers?: SecurityIdentifier[];
      assetType?: KnownAssetType | string | BigNumber;
    }
  | {
      makeDivisible?: true;
      name?: string;
      fundingRound: string;
      identifiers?: SecurityIdentifier[];
      assetType?: KnownAssetType | string | BigNumber;
    }
  | {
      makeDivisible?: true;
      name?: string;
      fundingRound?: string;
      identifiers: SecurityIdentifier[];
      assetType?: KnownAssetType | string | BigNumber;
    }
  | {
      makeDivisible?: true;
      name?: string;
      fundingRound?: string;
      identifiers?: SecurityIdentifier[];
      assetType: KnownAssetType | string | BigNumber;
    };

export type NftMetadataInput = {
  type: MetadataType;
  id: BigNumber;
  value: string;
};

export type IssueNftParams = {
  metadata: NftMetadataInput[];
  /**
   * portfolio to which the NFTCollection will be issued (optional, default is the default portfolio)
   */
  portfolioId?: BigNumber;

  /**
   * (optional) Account to which the NFT will be issued
   *
   * @note only one of `portfolioId` or `account` can be provided. If both are not provided, the NFT is issued in the default portfolio
   * @note it can only be the Account that sends the transaction. For a signer of a MultiSig that is the MultiSig, not its own Account
   */
  account?: string;
};

export type BatchIssueNftParams = {
  /**
   * List of metadata for each NFT to be issued
   */
  metadataList: NftMetadataInput[][];
  /**
   * portfolio to which the NFTCollection will be issued (optional, default is the default portfolio)
   */
  portfolioId?: BigNumber;

  /**
   * (optional) Account to which the NFTs will be issued
   *
   * @note only one of `portfolioId` or `account` can be provided. If both are not provided, the NFTs are issued in the default portfolio
   * @note it can only be the Account that sends the transaction. For a signer of a MultiSig that is the MultiSig, not its own Account
   */
  account?: string;
};

export interface RedeemTokensParams {
  /**
   * amount of Asset tokens to be redeemed
   */
  amount: BigNumber;
  /**
   * portfolio (or portfolio ID) from which Assets will be redeemed (optional, defaults to the default Portfolio)
   *
   * @note only one of `from` or `fromAccount` can be provided
   */
  from?: BigNumber | DefaultPortfolio | NumberedPortfolio;

  /**
   * (optional) Account from which Assets will be redeemed. It must be the Account that sends the
   *   transaction: the signing Account, or the MultiSig when the signing Account is one of its signers
   *
   * @note only one of `from` or `fromAccount` can be provided. If none are provided, defaults to the default Portfolio
   */
  fromAccount?: string | Account;
}

export interface RedeemNftParams {
  /**
   * portfolio (or portfolio ID) from which Assets will be redeemed (optional, defaults to the default Portfolio)
   *
   * @note only one of `from` or `fromAccount` can be provided
   */
  from?: BigNumber | DefaultPortfolio | NumberedPortfolio;

  /**
   * (optional) Account from which Assets will be redeemed. It must be the Account that sends the
   *   transaction: the signing Account, or the MultiSig when the signing Account is one of its signers
   *
   * @note only one of `from` or `fromAccount` can be provided. If none are provided, defaults to the default Portfolio
   */
  fromAccount?: string | Account;
}

export interface TransferAssetOwnershipParams {
  target: string | Identity;
  /**
   * date at which the authorization request for transfer expires (optional)
   */
  expiry?: Date;
}

export interface CreateCheckpointScheduleParams {
  /**
   * The points in time in the future for which to create checkpoints for
   */
  points: Date[];
}

export interface RemoveCheckpointScheduleParams {
  /**
   * schedule (or ID) of the schedule to be removed
   */
  schedule: CheckpointSchedule | BigNumber;
}

export interface AddAssetRequirementParams {
  /**
   * array of conditions that form the requirement that must be added.
   *   Conditions within a requirement are *AND* between them. This means that in order
   *   for a transfer to comply with this requirement, it must fulfill *ALL* conditions
   */
  conditions: InputCondition[];
}

export type ModifyComplianceRequirementParams = {
  /**
   * ID of the Compliance Requirement
   */
  id: BigNumber;
  /**
   * array of conditions to replace the existing array of conditions for the requirement (identified by `id`).
   *   Conditions within a requirement are *AND* between them. This means that in order
   *   for a transfer to comply with this requirement, it must fulfill *ALL* conditions
   */
  conditions: InputCondition[];
};

export interface RemoveAssetRequirementParams {
  requirement: BigNumber | Requirement;
}

export interface SetAssetRequirementsParams {
  /**
   * array of array of conditions. For a transfer to be successful, it must comply with all the conditions of at least one of the arrays.
   *   In other words, higher level arrays are *OR* between them, while conditions inside each array are *AND* between them
   */
  requirements: InputCondition[][];
}

export interface ModifyAssetTrustedClaimIssuersAddSetParams {
  claimIssuers: InputTrustedClaimIssuer[];
}

export interface ModifyAssetTrustedClaimIssuersRemoveParams {
  /**
   * array of Identities (or DIDs) of the default claim issuers
   */
  claimIssuers: (string | Identity)[];
}

export interface RemoveCorporateActionParams {
  corporateAction: CorporateActionBase | BigNumber;
}

export type ModifyCaDefaultConfigParams =
  | {
      targets?: InputTargets;
      defaultTaxWithholding: BigNumber;
      taxWithholdings?: InputTaxWithholding[];
    }
  | {
      targets: InputTargets;
      defaultTaxWithholding?: BigNumber;
      taxWithholdings?: InputTaxWithholding[];
    }
  | {
      targets?: InputTargets;
      defaultTaxWithholding?: BigNumber;
      taxWithholdings: InputTaxWithholding[];
    };

export interface SetIdentityTaxWithholdingParams {
  identity: string | Identity;
  /**
   * percentage to withhold from the Identity (between 0 and 100). `null` removes it, so that the Asset's default tax withholding
   *   percentage applies to the Identity again
   */
  percentage: BigNumber | null;
}

export interface ConfigureDividendDistributionParams {
  /**
   * date at which the issuer publicly declared the Dividend Distribution. Optional, defaults to the current date
   */
  declarationDate?: Date;
  description: string;
  /**
   * Asset Holder Identities to be included (or excluded) from the Dividend Distribution. Inclusion/exclusion is controlled by the `treatment`
   *   property. When the value is `Include`, all Asset Holders not present in the array are excluded, and vice-versa. If no value is passed,
   *   the default value for the Asset is used. If there is no default value, all Asset Holders will be part of the Dividend Distribution
   */
  targets?: InputCorporateActionTargets;
  /**
   * default percentage (0-100) of the Benefits to be held for tax purposes
   */
  defaultTaxWithholding?: BigNumber;
  /**
   * percentage (0-100) of the Benefits to be held for tax purposes from individual Asset Holder Identities.
   *   This overrides the value of `defaultTaxWithholding`
   */
  taxWithholdings?: InputCorporateActionTaxWithholdings;
  /**
   * checkpoint to be used to calculate Dividends. If a Schedule is passed, the next Checkpoint it creates will be used.
   *   If a Date is passed, a Checkpoint will be created at that date and used
   */
  checkpoint: InputCaCheckpoint;
  /**
   * portfolio from which the Dividends will be distributed. Optional, defaults to the Dividend Distributions Agent's Default Portfolio
   */
  originPortfolio?: NumberedPortfolio | BigNumber;
  /**
   * ticker of the currency in which Dividends will be distributed
   */
  currency: string;
  /**
   * amount of `currency` to distribute per each share of the Asset that a target holds
   */
  perShare: BigNumber;
  /**
   * maximum amount of `currency` to distribute in total
   */
  maxAmount: BigNumber;
  /**
   * date from which Asset Holders can claim their Dividends
   */
  paymentDate: Date;
  /**
   * optional, defaults to never expiring
   */
  expiryDate?: Date;
}

export interface SetAssetDocumentsParams {
  /**
   * list of documents
   */
  documents: AssetDocument[];
}

export interface AddAssetDocumentsParams {
  /**
   * documents to add to the asset
   */
  documents: AssetDocument[];
}

export interface RemoveAssetDocumentsParams {
  /**
   * IDs of documents to remove from the asset
   */
  documentIds: BigNumber[];
}

export interface LaunchOfferingParams {
  /**
   * portfolio in which the Asset tokens to be sold are stored
   */
  offeringPortfolio: PortfolioLike;
  /**
   * portfolio in which the raised funds will be stored
   */
  raisingPortfolio: PortfolioLike;
  /**
   * ticker symbol of the currency in which the funds are being raised (e.g. 'USD' or 'CAD').
   *   Other Assets can be used as currency as well
   */
  raisingCurrency: string;
  /**
   * venue through which all offering related trades will be settled
   *   (optional, defaults to the first `Sto` type Venue owned by the owner of the Offering Portfolio.
   *   If passed, it must be of type `Sto`)
   */
  venue?: Venue;
  name: string;
  /**
   * start date of the Offering (optional, defaults to right now)
   */
  start?: Date;
  /**
   * end date of the Offering (optional, defaults to never)
   */
  end?: Date;
  /**
   * array of sale tiers. Each tier consists of an amount of Assets to be sold at a certain price.
   *   Tokens in a tier can only be bought when all tokens in previous tiers have been bought
   */
  tiers: OfferingTier[];
  /**
   * minimum amount that can be spent on this offering
   */
  minInvestment: BigNumber;
}

export interface CreateGroupParams {
  permissions:
    | {
        transactions: TransactionPermissions;
      }
    | {
        transactionGroups: AgentTxGroup[];
      };
}

export interface InviteExternalAgentParams {
  target: string | Identity;
  permissions:
    | KnownPermissionGroup
    | CustomPermissionGroup
    | {
        transactions: TransactionPermissions | null;
      }
    | {
        transactionGroups: AgentTxGroup[];
      };
  /**
   * date at which the authorization request for invitation expires (optional)
   *
   * @note if expiry date is not set, the invitation will never expire
   * @note due to chain limitations, the expiry will be ignored if the passed `permissions` don't correspond to an existing Permission Group
   */
  expiry?: Date;
}

export interface RemoveExternalAgentParams {
  target: string | Identity;
}

export interface LinkCaDocsParams {
  /**
   * list of documents
   */
  documents: AssetDocument[];
}

export interface LinkTickerToAssetParams {
  /**
   * The ticker to attach
   */
  ticker: string;
}

export interface ModifyCaCheckpointParams {
  checkpoint: InputCaCheckpoint | null;
}

export interface SetGroupPermissionsParams {
  permissions:
    | {
        transactions: TransactionPermissions;
      }
    | {
        transactionGroups: AgentTxGroup[];
      };
}

export type ModifyVenueParams =
  | {
      description?: string;
      type: VenueType;
    }
  | {
      description: string;
      type?: VenueType;
    }
  | {
      description: string;
      type: VenueType;
    };

export interface TransferTickerOwnershipParams {
  target: string | Identity;
  /**
   * date at which the authorization request for transfer expires (optional)
   */
  expiry?: Date;
}

export enum AllowanceOperation {
  Set = 'Set',
  Increase = 'Increase',
  Decrease = 'Decrease',
}

export interface IncreaseAllowanceParams {
  /**
   * amount of POLYX to increase the allowance by
   */
  allowance: BigNumber;
  operation: AllowanceOperation.Increase;
}

export interface DecreaseAllowanceParams {
  /**
   * amount of POLYX to decrease the allowance by
   */
  allowance: BigNumber;
  operation: AllowanceOperation.Decrease;
}

export interface SetAllowanceParams {
  /**
   * amount of POLYX to set the allowance to
   */
  allowance: BigNumber;
  operation: AllowanceOperation.Set;
}

export type ModifyOfferingTimesParams =
  | {
      /**
       * new start time (optional, will be left the same if not passed)
       */
      start?: Date;
      /**
       * new end time (optional, will be left th same if not passed). A null value means the Offering doesn't end
       */
      end: Date | null;
    }
  | {
      start: Date;
      end?: Date | null;
    }
  | { start: Date; end: Date | null };

export type InvestInOfferingParams =
  | {
      /**
       * portfolio in which the purchased Asset tokens will be stored
       */
      purchasePortfolio: PortfolioLike;
      /**
       * amount of Asset tokens to purchase
       */
      purchaseAmount: BigNumber;
      /**
       * maximum average price to pay per Asset token (optional)
       */
      maxPrice?: BigNumber;
    } & (
      | {
          /**
           * portfolio from which funds will be withdrawn to pay for the Asset tokens
           */
          fundingPortfolio: PortfolioLike;
        }
      | {
          /**
           * ticker of the offchain funding asset
           */
          offChainTicker: string;
          /**
           * (optional) offchain receipts required for investing via off chain funding
           *
           * Receipt can be generated using {@link api/entities/Offering!Offering.generateOffChainFundingReceipt | generateOffChainFundingReceipt} method
           */
          offChainFundingReceipt: OffChainFundingReceipt;
        }
    );

export interface RenamePortfolioParams {
  name: string;
}

export interface WaivePermissionsParams {
  asset: string | FungibleAsset;
}

export interface AssetBase {
  /**
   * Asset over which the Identity will be granted permissions
   */
  asset: string | FungibleAsset;
}

export interface TransactionsParams extends AssetBase {
  /**
   * a null value means full permissions
   */
  transactions: TransactionPermissions | null;
}

export interface TxGroupParams extends AssetBase {
  transactionGroups: AgentTxGroup[];
}

/**
 * This procedure can be called with:
 *   - An Asset's existing Custom Permission Group. The Identity will be assigned as an Agent of that Group for that Asset
 *   - A Known Permission Group and an Asset. The Identity will be assigned as an Agent of that Group for that Asset
 *   - A set of Transaction Permissions and an Asset. If there is no Custom Permission Group with those permissions, a Custom Permission Group will be created for that Asset with those permissions, and
 *     the Identity will be assigned as an Agent of that Group for that Asset. Otherwise, the existing Group will be used
 *   - An array of {@link AgentTxGroup | Agent Transaction Groups} that represent a set of permissions. If there is no Custom Permission Group with those permissions, a Custom Permission Group will be created with those permissions, and
 *     the Identity will be assigned as an Agent of that Group for that Asset. Otherwise, the existing Group will be used
 */
export interface SetPermissionGroupParams {
  group: KnownPermissionGroup | CustomPermissionGroup | TransactionsParams | TxGroupParams;
}

export interface PayDividendsParams {
  targets: (string | Identity)[];
}

export interface SetCustodianParams {
  targetIdentity: string | Identity;
  expiry?: Date;
}

export interface MoveFundsParams {
  /**
   * portfolio (or portfolio ID) that will receive the funds. Optional, if no value is passed, the funds will be moved to the default Portfolio of this Portfolio's owner
   */
  to?: BigNumber | DefaultPortfolio | NumberedPortfolio;
  /**
   * list of Assets (and the corresponding token amounts) that will be moved
   */
  items: PortfolioMovement[];
}

export interface CreateTransactionBatchParams<ReturnValues extends readonly [...unknown[]]> {
  transactions: Readonly<TransactionArray<ReturnValues>>;
}

export interface CreateMultiSigParams {
  /**
   * @note Signer must be an Account
   */
  signers: Signer[];
  requiredSignatures: BigNumber;
  /**
   * Grants permissions to the MultiSig upon creation. The caller must be the primary key of the Identity for these to work
   */
  permissions?: PermissionsLike;
}

export interface ModifyMultiSigParams {
  /**
   * The MultiSig to be modified
   */
  multiSig: MultiSig;
  /**
   * The signer accounts to set for the MultiSig
   */
  signers?: Account[];
  /**
   * The required number of signatures for the MultiSig
   */
  requiredSignatures?: BigNumber;
}

export interface SetMultiSigAdminParams {
  /**
   * The identity to become an admin for the MultiSig. `null` will remove the current admin
   */
  admin: Identity | string | null;
}

export type SetMetadataParams =
  | { value: string; details?: MetadataValueDetails }
  | { details: MetadataValueDetails };

export type RegisterMetadataParams =
  | {
      name: string;
      specs: MetadataSpec;
    }
  | {
      name: string;
      specs: MetadataSpec;
      value: string;
      details?: MetadataValueDetails;
    };

export type SetVenueFilteringParams = {
  enabled?: boolean;
  allowedVenues?: BigNumber[];
  disallowedVenues?: BigNumber[];
};

export interface RegisterCustomClaimTypeParams {
  name: string;
}

export interface AssetMediatorParams {
  mediators: (Identity | string)[];
}

export type AllowIdentityToCreatePortfoliosParams = {
  did: Identity | string;
};

export type RevokeIdentityToCreatePortfoliosParams = {
  did: Identity | string;
};

export interface RegisterCustomAssetTypeParams {
  name: string;
}

export interface BondPolyxParams {
  /**
   * The account that should receive the stashing rewards
   */
  payee: Account | string;

  /**
   * Can be set to `true` if `rewardDestination` is the signing account. Auto stake will stake all rewards so the balance will compound
   */
  autoStake: boolean;

  /**
   * The amount of POLYX to bond (up to 6 decimals of precision)
   *
   * @note It is strongly recommended against bonding 100% an account's POLYX balance.
   * At the minimum a stash account needs enough POLYX to sign the unbond extrinsic ()
   */
  amount: BigNumber;
}

export interface SetStakingPayeeParams {
  /**
   * The account who will receive the staking rewards
   */
  payee: Account | string;

  /**
   * If set to true then rewards will be auto staked in order to compound
   * @note The payee must be the stash account in order to auto stake
   */
  autoStake: boolean;
}

export interface UpdatePolyxBondParams {
  /**
   * The amount of POLYX to bond, unbond or rebond, depending on the operation
   */
  amount: BigNumber;
}

export interface NominateValidatorsParams {
  validators: (Account | string)[];

  /**
   * (optional) The **total** POLYX that will be bonded when this executes, not an amount to add to
   *   the current bond. Pass it when bonding and nominating in one batch: the batch is prepared
   *   before the bond exists, so there is no ledger yet to check the nomination against, and the
   *   acting Account is not required to be a controller already
   */
  bonded?: BigNumber;
}

export interface CreateBallotParams {
  /**
   * Title and motions of the Ballot
   */
  meta: BallotMeta;

  /**
   * Date when Ballot voting starts
   */
  startDate: Date;

  /**
   * Date when Ballot voting ends
   */
  endDate: Date;

  /**
   * Description of the Corporate Action to which the Ballot is attached
   */
  description: string;

  /**
   * Asset Holder Identities to be included (or excluded) from the Ballot. Inclusion/exclusion is controlled by the `treatment`
   *   property. When the value is `Include`, all Asset Holders not present in the array are excluded, and vice-versa. If no value is passed,
   *   the default value for the Asset is used. If there is no default value, all Asset Holders will be part of the Ballot
   */
  targets?: InputCorporateActionTargets;

  /**
   * Date on which the Corporate Action is declared
   */
  declarationDate: Date;

  /**
   * Specifies whether Ranked Choice Voting (RCV) is enabled for this ballot.
   */
  rcv: boolean;
}

export type CorporateBallotParams = Omit<CreateBallotParams, 'declarationDate' | 'rcv'> & {
  rcv: boolean;
  declarationDate: Date;
};

export type ModifyCorporateBallotParams = Partial<
  Pick<CreateBallotParams, 'meta' | 'endDate' | 'rcv'>
> & {
  ballot: CorporateBallot | BigNumber;
};

/**
 * The changes to make to a Ballot. At least one of `meta`, `endDate` or `rcv` must be given
 */
export type ModifyCorporateBallotChanges =
  | (Pick<CreateBallotParams, 'meta'> & Partial<Pick<CreateBallotParams, 'endDate' | 'rcv'>>)
  | (Pick<CreateBallotParams, 'endDate'> & Partial<Pick<CreateBallotParams, 'meta' | 'rcv'>>)
  | (Pick<CreateBallotParams, 'rcv'> & Partial<Pick<CreateBallotParams, 'meta' | 'endDate'>>);

export type CastBallotVoteParams = {
  /**
   * The votes to be cast.
   * @note Votes for all motion choices must be provided.
   */
  votes: BallotVote[][];
};

export type InitiateCorporateActionParams = {
  /**
   * The kind of Corporate Action to initiate
   */
  kind: CorporateActionKind;

  /**
   * The date on which the Corporate Action is declared
   */
  declarationDate: Date;

  /**
   * The description of the Corporate Action
   */
  description: string;

  /**
   * The checkpoint of the Corporate Action (the record date on which the Corporate Action is applied)
   */
  checkpoint: InputCaCheckpoint | null;

  /**
   * The tax withholdings to be applied to the Corporate Action
   */
  taxWithholdings: InputTaxWithholding[];

  /**
   * The targets of the Corporate Action
   */
  targets: InputCorporateActionTargets | null;

  /**
   * The default tax withholding to be applied to the Corporate Action
   */
  defaultTaxWithholding: BigNumber | null;
};

export interface EnableOffChainFundingParams {
  /**
   * The ticker of the off-chain asset
   */
  offChainTicker: string;
}

export interface ApproveAllowanceParams {
  /**
   * Account authorized to spend the Asset
   */
  spender: AccountLike;

  /**
   * Maximum amount the `spender` may transfer. Passing `0` will revoke the approval
   *
   * @note required unless `unlimited` is passed
   */
  amount?: BigNumber;

  /**
   * Approve the `spender` without a limit. The chain never deducts from such an allowance, so it
   *   does not run down as it is used and only an explicit revocation ends it
   *
   * @note pass this instead of `amount`, not as well as it
   */
  unlimited?: boolean;
}

export type TransferFundsParams = (InstructionFungibleLeg | InstructionNftLeg) & {
  memo?: string;
};

export interface ApproveNftParams {
  /**
   * the Account that may transfer the NFT on its holder's behalf. It replaces any Account approved
   *   before, since an NFT has at most one
   */
  spender: AccountLike;
}

export interface NftOperatorParams {
  /**
   * the Account that may transfer any of the signing Account's NFTs in the collection
   */
  operator: AccountLike;
}

export interface FreezeHolderParams {
  /**
   * the Account or Portfolio to freeze or unfreeze. This holder alone is affected, not its
   *   Identity's other Accounts or Portfolios
   */
  holder: AssetHolderLike;
}

export interface FreezeNftsParams {
  /**
   * the Account or Portfolio the freeze applies to. This holder alone is affected, not its
   *   Identity's other Accounts or Portfolios
   */
  holder: AssetHolderLike;
  /**
   * NFTs of the collection (or their IDs)
   */
  nfts: (Nft | BigNumber)[];
}

export interface FrozenTokensParams {
  /**
   * the Account or Portfolio whose balance is frozen. This holder alone is affected, not its
   *   Identity's other Accounts or Portfolios
   */
  holder: AssetHolderLike;
  /**
   * number of tokens
   */
  amount: BigNumber;
}
