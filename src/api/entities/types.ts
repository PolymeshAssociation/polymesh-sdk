import BigNumber from 'bignumber.js';

import { AssetSummary } from '~/api/entities/Asset/types';
import { CorporateBallotDetails } from '~/api/entities/CorporateBallot/types';
import {
  Account as AccountClass,
  AuthorizationRequest as AuthorizationRequestClass,
  BaseAsset,
  Checkpoint as CheckpointClass,
  CheckpointSchedule as CheckpointScheduleClass,
  CorporateAction as CorporateActionClass,
  CorporateBallot,
  CustomPermissionGroup as CustomPermissionGroupClass,
  DefaultPortfolio as DefaultPortfolioClass,
  DefaultTrustedClaimIssuer as DefaultTrustedClaimIssuerClass,
  DividendDistribution as DividendDistributionClass,
  FungibleAsset as FungibleAssetClass,
  Identity as IdentityClass,
  Instruction as InstructionClass,
  KnownPermissionGroup as KnownPermissionGroupClass,
  MetadataEntry as MetadataEntryClass,
  MultiSig as MultiSigClass,
  MultiSigProposal as MultiSigProposalClass,
  Nft as NftClass,
  NftCollection as NftCollectionClass,
  NumberedPortfolio as NumberedPortfolioClass,
  Offering as OfferingClass,
  Subsidy as SubsidyClass,
  TickerReservation as TickerReservationClass,
  Venue as VenueClass,
} from '~/internal';
import { DistributionPaymentsOrderBy } from '~/middleware/types';
import {
  CountryCode,
  DividendDistributionDetails,
  ModuleName,
  OfferingDetails,
  PortfolioBalance,
  PortfolioCollection,
  Role,
  ScheduleDetails,
  SubsidyData,
  TxGroup,
  TxTag,
} from '~/types';
import { Modify } from '~/types/utils';

export type Account = AccountClass;
export type MultiSig = MultiSigClass;
export type MultiSigProposal = MultiSigProposalClass;
export type AuthorizationRequest = AuthorizationRequestClass;
export type Checkpoint = CheckpointClass;
export type CheckpointSchedule = CheckpointScheduleClass;
export type CorporateAction = CorporateActionClass;
export type CustomPermissionGroup = CustomPermissionGroupClass;
export type DefaultPortfolio = DefaultPortfolioClass;
export type DefaultTrustedClaimIssuer = DefaultTrustedClaimIssuerClass;
export type DividendDistribution = DividendDistributionClass;
export type Identity = IdentityClass;
export type Instruction = InstructionClass;
export type KnownPermissionGroup = KnownPermissionGroupClass;
export type NumberedPortfolio = NumberedPortfolioClass;
export type FungibleAsset = FungibleAssetClass;
export type Nft = NftClass;
export type NftCollection = NftCollectionClass;
export type MetadataEntry = MetadataEntryClass;
export type Offering = OfferingClass;
export type TickerReservation = TickerReservationClass;
export type Venue = VenueClass;
export type Subsidy = SubsidyClass;

export * from './Account/MultiSig/types';
export * from './Account/types';
export * from './Asset/types';
export * from './CheckpointSchedule/types';
export * from './CorporateActionBase/types';
export * from './DividendDistribution/types';
export * from './Instruction/types';
export * from './MetadataEntry/types';
export * from './MultiSigProposal/types';
export * from './Offering/types';
export * from './Portfolio/types';
export * from './Subsidy/types';
export * from './TickerReservation/types';
export * from './Venue/types';

export type SubCallback<T> = (result: T) => void | Promise<void>;

export type UnsubCallback = () => void;

/**
 * Pagination options for a read that pages the chain. `start` is a storage key, so it is only ever
 *   a `next` returned by a previous call and cannot be constructed by hand
 */
export interface PaginationOptions {
  size: BigNumber;
  start?: string | undefined;
}

/**
 * Pagination options for a read that pages the middleware. `start` is an offset, so any page can be
 *   requested directly
 */
export interface MiddlewarePaginationOptions {
  /**
   * The number of results to return. Defaults to 25
   */
  size?: BigNumber | undefined;
  /**
   * The number of results to skip
   */
  start?: BigNumber | undefined;
}

export type NextKey = string | BigNumber | null;

export interface ResultSet<T> {
  data: T[];
  next: NextKey;
  /**
   * @note methods will have `count` defined when middleware is configured, but be undefined otherwise. This happens when the chain node is queried directly
   */
  count?: BigNumber | undefined;
}

export enum SignerType {
  /* eslint-disable @typescript-eslint/no-shadow */
  Identity = 'Identity',
  Account = 'Account',
  /* eslint-enable @typescript-eslint/no-shadow */
}

export interface SignerValue {
  /**
   * whether the signer is an Account or Identity
   */
  type: SignerType;
  /**
   * address or DID (depending on whether the signer is an Account or Identity)
   */
  value: string;
}

/**
 * Type of Authorization Request
 */
export enum AuthorizationType {
  AttestPrimaryKeyRotation = 'AttestPrimaryKeyRotation',
  RotatePrimaryKey = 'RotatePrimaryKey',
  TransferTicker = 'TransferTicker',
  AddMultiSigSigner = 'AddMultiSigSigner',
  TransferAssetOwnership = 'TransferAssetOwnership',
  JoinIdentity = 'JoinIdentity',
  PortfolioCustody = 'PortfolioCustody',
  BecomeAgent = 'BecomeAgent',
  OldAddRelayerPayingKey = 'OldAddRelayerPayingKey',
  RotatePrimaryKeyToSecondary = 'RotatePrimaryKeyToSecondary',
}

export enum ConditionTarget {
  Sender = 'Sender',
  Receiver = 'Receiver',
  Both = 'Both',
}

export enum ScopeType {
  // eslint-disable-next-line @typescript-eslint/no-shadow
  Identity = 'Identity',
  Asset = 'Asset',
  Custom = 'Custom',
}

export interface Scope {
  type: ScopeType;
  value: string;
}

export enum ClaimType {
  Accredited = 'Accredited',
  Affiliate = 'Affiliate',
  BuyLockup = 'BuyLockup',
  SellLockup = 'SellLockup',
  CustomerDueDiligence = 'CustomerDueDiligence',
  KnowYourCustomer = 'KnowYourCustomer',
  Jurisdiction = 'Jurisdiction',
  Exempted = 'Exempted',
  Blocked = 'Blocked',
  Custom = 'Custom',
}

export interface AccreditedClaim {
  type: ClaimType.Accredited;
  scope: Scope;
}

export interface AffiliateClaim {
  type: ClaimType.Affiliate;
  scope: Scope;
}

export interface BuyLockupClaim {
  type: ClaimType.BuyLockup;
  scope: Scope;
}

export interface SellLockupClaim {
  type: ClaimType.SellLockup;
  scope: Scope;
}

export interface CddClaim {
  type: ClaimType.CustomerDueDiligence;
  id: string;
}

export interface KycClaim {
  type: ClaimType.KnowYourCustomer;
  scope: Scope;
}

export interface JurisdictionClaim {
  type: ClaimType.Jurisdiction;
  code: CountryCode;
  scope: Scope;
}

export interface ExemptedClaim {
  type: ClaimType.Exempted;
  scope: Scope;
}

export interface CustomClaim {
  type: ClaimType.Custom;
  scope: Scope;
  customClaimTypeId: BigNumber;
}

export type CustomClaimWithoutScope = Omit<CustomClaim, 'scope'> & { scope: undefined };

export interface BlockedClaim {
  type: ClaimType.Blocked;
  scope: Scope;
}

export type ScopedClaim =
  | JurisdictionClaim
  | AccreditedClaim
  | AffiliateClaim
  | BuyLockupClaim
  | SellLockupClaim
  | KycClaim
  | ExemptedClaim
  | BlockedClaim
  | CustomClaim;

export type UnscopedClaim = CddClaim | CustomClaimWithoutScope;

export type Claim = ScopedClaim | UnscopedClaim;

export interface ClaimData<ClaimType = Claim> {
  target: Identity;
  issuer: Identity;
  issuedAt: Date;
  lastUpdatedAt: Date;
  expiry: Date | null;
  claim: ClaimType;
}

/**
 * What sets a claim apart from the others the same issuer made about the same Identity: its type and
 *   its scope. Any {@link Claim} can be passed as one. The country of a Jurisdiction claim is not
 *   part of it, since there can only be one per scope
 */
export type ClaimIdentifier =
  | { type: Exclude<ClaimType, ClaimType.CustomerDueDiligence | ClaimType.Custom>; scope: Scope }
  | { type: ClaimType.CustomerDueDiligence }
  | { type: ClaimType.Custom; customClaimTypeId: BigNumber; scope?: Scope | undefined };

export interface ClaimLookup {
  /**
   * Identity the claim is about
   */
  target: string | Identity;
  /**
   * Identity that made the claim
   */
  issuer: string | Identity;
  /**
   * which of the issuer's claims about the target
   */
  claim: ClaimIdentifier;
}

export type StatClaimType = ClaimType.Accredited | ClaimType.Affiliate | ClaimType.Jurisdiction;

export interface StatJurisdictionClaimInput {
  type: ClaimType.Jurisdiction;
  countryCode: CountryCode | undefined;
}

export interface StatAccreditedClaimInput {
  type: ClaimType.Accredited;
  accredited: boolean;
}

export interface StatAffiliateClaimInput {
  type: ClaimType.Affiliate;
  affiliate: boolean;
}

export type InputStatClaim =
  | StatJurisdictionClaimInput
  | StatAccreditedClaimInput
  | StatAffiliateClaimInput;

export type InputStatType =
  | {
      type: StatType.Count | StatType.Balance;
    }
  | {
      type: StatType.ScopedCount | StatType.ScopedBalance;
      claimIssuer: StatClaimIssuer;
    };

/**
 * Represents the StatType from the `statistics` module.
 *
 * @note the chain doesn't use "Scoped" types, but they are needed here to discriminate the input instead of having an optional input
 */
export enum StatType {
  Count = 'Count',
  Balance = 'Balance',
  /**
   * ScopedCount is an SDK only type, on chain it is `Count` with a claimType option present
   */
  ScopedCount = 'ScopedCount',
  /**
   * ScopedPercentage is an SDK only type, on chain it is `Balance` with a claimType option present
   */
  ScopedBalance = 'ScopedBalance',
}

export enum NewStatType {
  Count = 'Count',
  Balance = 'Balance',
}
export interface IdentityWithClaims {
  identity: Identity;
  claims: ClaimData[];
}

export interface ClaimScope {
  scope: Scope | null;
  assetId?: string | undefined;
}

export type CustomClaimWithTypeId = { type: ClaimType.Custom; customClaimTypeId: BigNumber };

export type TrustedFor = Exclude<ClaimType, ClaimType.Custom> | CustomClaimWithTypeId;

export type ClaimTypeInput = TrustedFor;

/**
 * @param IsDefault - whether the Identity is a default trusted claim issuer for an asset or just
 *   for a specific compliance condition. Defaults to false
 */
export interface TrustedClaimIssuer<IsDefault extends boolean = false> {
  identity: IsDefault extends true ? DefaultTrustedClaimIssuer : Identity;
  /**
   * a null value means that the issuer is trusted for all claim types
   */
  trustedFor: TrustedFor[] | null;
}

export type InputTrustedClaimIssuer = Modify<
  TrustedClaimIssuer,
  {
    identity: string | Identity;
  }
>;

export enum ConditionType {
  IsPresent = 'IsPresent',
  IsAbsent = 'IsAbsent',
  IsAnyOf = 'IsAnyOf',
  IsNoneOf = 'IsNoneOf',
  IsExternalAgent = 'IsExternalAgent',
  IsIdentity = 'IsIdentity',
}

export interface ConditionBase {
  target: ConditionTarget;
  /**
   * if undefined, the default trusted claim issuers for the Asset are used
   */
  trustedClaimIssuers?: TrustedClaimIssuer[];
}

export type InputConditionBase = Modify<
  ConditionBase,
  {
    /**
     * if undefined, the default trusted claim issuers for the Asset are used
     */
    trustedClaimIssuers?: InputTrustedClaimIssuer[];
  }
>;

export interface SingleClaimCondition {
  type: ConditionType.IsPresent | ConditionType.IsAbsent;
  claim: Claim;
}

export interface MultiClaimCondition {
  type: ConditionType.IsAnyOf | ConditionType.IsNoneOf;
  claims: Claim[];
}

export interface IdentityCondition {
  type: ConditionType.IsIdentity;
  identity: Identity;
}

export interface ExternalAgentCondition {
  type: ConditionType.IsExternalAgent;
}

export type Condition = (
  | SingleClaimCondition
  | MultiClaimCondition
  | IdentityCondition
  | ExternalAgentCondition
) &
  ConditionBase;

export type InputCondition = (
  | SingleClaimCondition
  | MultiClaimCondition
  | Modify<
      IdentityCondition,
      {
        identity: string | Identity;
      }
    >
  | ExternalAgentCondition
) &
  InputConditionBase;

export interface Requirement {
  id: BigNumber;
  conditions: Condition[];
}

export interface ComplianceRequirements {
  requirements: Requirement[];
  /**
   * used for conditions where no trusted claim issuers were specified
   */
  defaultTrustedClaimIssuers: TrustedClaimIssuer[];
}

export type InputRequirement = Modify<Requirement, { conditions: InputCondition[] }>;

export interface ConditionCompliance {
  condition: Condition;
  complies: boolean;
}

export interface RequirementCompliance {
  id: BigNumber;
  conditions: ConditionCompliance[];
  complies: boolean;
}

export interface Compliance {
  requirements: RequirementCompliance[];
  complies: boolean;
}

export interface ClaimTarget {
  target: string | Identity;
  claim: Claim;
  expiry?: Date;
}

export type AttestPrimaryKeyRotationAuthorizationData = {
  type: AuthorizationType.AttestPrimaryKeyRotation;
  value: Identity;
};

export type RotatePrimaryKeyAuthorizationData = {
  type: AuthorizationType.RotatePrimaryKey;
};

export type RotatePrimaryKeyToSecondaryData = {
  type: AuthorizationType.RotatePrimaryKeyToSecondary;
  value: Permissions;
};

export type JoinIdentityAuthorizationData = {
  type: AuthorizationType.JoinIdentity;
  value: Permissions;
};

export type PortfolioCustodyAuthorizationData = {
  type: AuthorizationType.PortfolioCustody;
  value: NumberedPortfolio | DefaultPortfolio;
};

export type BecomeAgentAuthorizationData = {
  type: AuthorizationType.BecomeAgent;
  value: KnownPermissionGroup | CustomPermissionGroup;
};

export type OldAddRelayerPayingKeyAuthorizationData = {
  type: AuthorizationType.OldAddRelayerPayingKey;
  value: SubsidyData;
};

export type GenericAuthorizationData = {
  type: Exclude<
    AuthorizationType,
    | AuthorizationType.RotatePrimaryKey
    | AuthorizationType.JoinIdentity
    | AuthorizationType.PortfolioCustody
    | AuthorizationType.BecomeAgent
    | AuthorizationType.OldAddRelayerPayingKey
    | AuthorizationType.RotatePrimaryKeyToSecondary
    | AuthorizationType.AttestPrimaryKeyRotation
  >;
  value: string;
};
/**
 * Authorization request data corresponding to type
 */
export type Authorization =
  | AttestPrimaryKeyRotationAuthorizationData
  | RotatePrimaryKeyAuthorizationData
  | JoinIdentityAuthorizationData
  | PortfolioCustodyAuthorizationData
  | BecomeAgentAuthorizationData
  | OldAddRelayerPayingKeyAuthorizationData
  | RotatePrimaryKeyToSecondaryData
  | GenericAuthorizationData;

interface TransferRestrictionBase {
  /**
   * array of Identity IDs that are exempted from the Restriction
   */
  exemptedIds?: string[];
}

export interface CountTransferRestriction extends TransferRestrictionBase {
  count: BigNumber;
}

export interface PercentageTransferRestriction extends TransferRestrictionBase {
  /**
   * maximum percentage (0-100) of the total supply of the Asset that can be held by a single investor at once
   */
  percentage: BigNumber;
}
export interface ClaimCountTransferRestriction extends TransferRestrictionBase {
  /**
   * The type of investors this restriction applies to. e.g. non-accredited
   */
  claim: InputStatClaim;
  /**
   * The minimum amount of investors the must meet the Claim criteria
   */
  min: BigNumber;
  /**
   * The maximum amount of investors that must meet the Claim criteria
   */
  max?: BigNumber;

  issuer: Identity;
}
export interface ClaimPercentageTransferRestriction extends TransferRestrictionBase {
  /**
   * The type of investors this restriction applies to. e.g. Canadian investor
   */
  claim: InputStatClaim;
  /**
   * The minimum percentage of the total supply that investors meeting the Claim criteria must hold
   */
  min: BigNumber;
  /**
   * The maximum percentage of the total supply that investors meeting the Claim criteria must hold
   */
  max: BigNumber;

  issuer: Identity;
}

export interface AddCountStatInput {
  /**
   * The token holder count value for the stat
   *
   * @note If not provided when enabling a stat, it will default to zero.
   *   If not provided when updating stats, the current value will remain unchanged
   */
  count?: BigNumber;
}

export interface StatClaimIssuer {
  issuer: Identity;
  claimType: TrustedFor;
}

export type ClaimCountStatInput =
  | {
      issuer: Identity;
      claimType: ClaimType.Accredited;
      /**
       * The count values for token holders with the accredited and non-accredited claim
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
       * The count values for token holders with the affiliate and non-affiliate claim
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
       * The count values for token holders per jurisdiction claim
       *
       * @note If not provided when enabling a stat, values will default to zero.
       *   If not provided when updating stats, the current values will remain unchanged
       */
      value?: { countryCode: CountryCode | undefined; count: BigNumber }[];
    };

export interface ScheduleWithDetails {
  schedule: CheckpointSchedule;
  details: ScheduleDetails;
}

export interface DistributionWithDetails {
  distribution: DividendDistribution;
  details: DividendDistributionDetails;
}

export interface CorporateBallotWithDetails {
  ballot: CorporateBallot;
  details: CorporateBallotDetails;
}

/**
 * A Ballot that is open, and that an Identity can vote in
 */
export interface OpenBallot extends CorporateBallotWithDetails {
  /**
   * the Asset whose holders vote
   */
  assetSummary: AssetSummary;
  /**
   * the most the Identity can vote with on each motion: its balance at the record date
   */
  votingPower: BigNumber;
  /**
   * whether the Identity has voted. A vote can be changed for as long as the Ballot is open
   */
  hasVoted: boolean;
}

export interface DistributionPayment {
  blockNumber: BigNumber;
  blockHash: string;
  date: Date;
  /**
   * index of the payment's event within its block
   */
  eventIndex: BigNumber;
  target: Identity;
  amount: BigNumber;
  /**
   * percentage (0-100) of tax withholding for the `target` identity
   */
  withheldTax: BigNumber;
  /**
   * `amount` less the tax withheld: what the `target` Identity received
   */
  amountAfterTax: BigNumber;
}

/**
 * The options the Dividend Distribution payments an Identity received are read with
 */
export type ReceivedDistributionPaymentsOptions = MiddlewarePaginationOptions & {
  /**
   * (optional) only the payments of the distributions of this Asset, by its ID, its ticker or the
   *   Asset itself
   */
  asset?: string | FungibleAssetClass;
  /**
   * (optional) only the payments of this distribution of `asset`. A distribution's ID is only
   *   unique within its Asset, so `asset` is required with it
   */
  distributionId?: BigNumber;
  /**
   * (optional) only the payments of distributions paid in this Asset, by its ID, its ticker or the
   *   Asset itself
   */
  currency?: string | FungibleAssetClass;
  /**
   * (optional) how to order the rows. `id` is the block and the index of the event in it, so it is
   *   chain order. Newest first (`DistributionPaymentsOrderBy.IdDesc`) by default: one key, or
   *   several to decide the rows a single key leaves tied. The read's own unique key is appended to
   *   whatever is passed, so that paging cannot repeat or skip a row
   */
  orderBy?: DistributionPaymentsOrderBy | DistributionPaymentsOrderBy[];
};

/**
 * A payment an Identity received from a Dividend Distribution, with the terms of that distribution
 */
export interface ReceivedDistributionPayment extends DistributionPayment {
  /**
   * the Asset whose holders the distribution paid
   */
  asset: FungibleAssetClass;
  /**
   * ID of the distribution, unique within `asset`. `asset.corporateActions.distributions.getOne({ id })`
   *   reads the distribution itself while it is still on chain
   */
  distributionId: BigNumber;
  /**
   * Asset ID of the currency the distribution paid in
   */
  currency: string;
  /**
   * ticker linked to `currency` now, according to the middleware. Null when it has none
   */
  currencyTicker: string | null;
  /**
   * amount of `currency` paid for each share held
   */
  perShare: BigNumber;
  /**
   * portfolio the distribution paid from
   */
  origin: DefaultPortfolioClass | NumberedPortfolioClass;
  /**
   * name of `origin`, as the middleware has it now: a later rename shows here, and a deleted
   *   portfolio keeps its last name. Null for a default portfolio, which has no name
   */
  originName: string | null;
  /**
   * date from which the distribution could be claimed
   */
  paymentDate: Date;
  /**
   * date after which the distribution could no longer be claimed. Null when it never expires
   */
  expiryDate: Date | null;
}

export enum PermissionType {
  Include = 'Include',
  Exclude = 'Exclude',
}

/**
 * Signer/agent permissions for a specific type
 *
 * @param T - type of Permissions (Asset, Transaction, Portfolio, etc)
 */
export interface SectionPermissions<T> {
  /**
   * Values to be included/excluded
   */
  values: T[];
  /**
   * Whether the permissions are inclusive or exclusive
   */
  type: PermissionType;
}

/**
 * Permissions related to Transactions. Can include/exclude individual transactions or entire modules
 *
 * @note the chain refuses transaction permissions that exclude anything, because a transaction added
 *   in a later runtime would silently fall inside them. A `type` of `Exclude`, or any `exceptions`, can
 *   be read back from permissions already on chain, but passing either when setting permissions throws
 *   a `ValidationError`. Name the modules and transactions to allow instead
 */
export interface TransactionPermissions extends SectionPermissions<TxTag | ModuleName> {
  /**
   * Transactions exempted from a module included in `values`. For example, permissions over the whole
   *   `asset` module except `asset.registerUniqueTicker` read back as the `asset` module in `values` and
   *   `TxTags.asset.RegisterUniqueTicker` in `exceptions`
   *
   * @note read only: setting permissions with `exceptions` throws. See {@link TransactionPermissions}
   */
  exceptions?: TxTag[];
}

/**
 * Permissions a Secondary Key has over the Identity. A null value means the key has
 *   all permissions of that type (e.g. if `assets` is null, the key has permissions over all
 *   of the Identity's Assets)
 */
export interface Permissions {
  /**
   * Assets over which this key has permissions
   */
  assets: SectionPermissions<FungibleAsset> | null;
  /**
   * Transactions this key can execute
   */
  transactions: TransactionPermissions | null;
  /**
   * list of Transaction Groups this key can execute. Having permissions over a TxGroup
   *   means having permissions over every TxTag in said group. Partial group permissions are not
   *   covered by this value. For a full picture of transaction permissions, see the `transactions` property
   *
   * NOTE: If transactions is null, ignore this value
   */
  transactionGroups: TxGroup[];
  /* list of Portfolios over which this key has permissions */
  portfolios: SectionPermissions<DefaultPortfolio | NumberedPortfolio> | null;
}

/**
 * Asset permissions shared by agents in a group
 */
export type GroupPermissions = Pick<Permissions, 'transactions' | 'transactionGroups'>;

/**
 * All Permission Groups of a specific Asset, separated by `known` and `custom`
 */
export interface PermissionGroups {
  known: KnownPermissionGroup[];
  custom: CustomPermissionGroup[];
}

/**
 * This represents positive permissions (i.e. only "includes"). It is used
 *   for specifying procedure requirements and querying if an Account has certain
 *   permissions. Null values represent full permissions in that category
 */
export interface SimplePermissions {
  /**
   * list of required Asset permissions
   */
  assets?: BaseAsset[] | null;
  /**
   * list of required Transaction permissions
   */
  transactions?: TxTag[] | null;
  /* list of required Portfolio permissions */
  portfolios?: (DefaultPortfolio | NumberedPortfolio)[] | null;
}

/**
 * Result of a `checkRoles` call
 */
export interface CheckRolesResult {
  /**
   * required roles which the Identity *DOESN'T* have. Only present if `result` is `false`
   */
  missingRoles?: Role[];
  /**
   * whether the signer possesses all the required roles or not
   */
  result: boolean;
  /**
   * optional message explaining the reason for failure in special cases
   */
  message?: string;
}

/**
 * Result of a `checkPermissions` call. If `Type` is `Account`, represents whether the Account
 *   has all the necessary secondary key Permissions. If `Type` is `Identity`, represents whether the
 *   Identity has all the necessary external agent Permissions
 */
export interface CheckPermissionsResult<Type extends SignerType> {
  /**
   * required permissions which the signer *DOESN'T* have. Only present if `result` is `false`
   */
  missingPermissions?: Type extends SignerType.Account ? SimplePermissions : TxTag[] | null;
  /**
   * whether the signer complies with the required permissions or not
   */
  result: boolean;
  /**
   * optional message explaining the reason for failure in special cases
   */
  message?: string;
}

export enum PermissionGroupType {
  /**
   * all transactions authorized
   */
  Full = 'Full',
  /**
   * not authorized:
   *   - externalAgents
   */
  ExceptMeta = 'ExceptMeta',
  /**
   * authorized:
   *   - corporateAction
   *   - corporateBallot
   *   - capitalDistribution
   */
  PolymeshV1Caa = 'PolymeshV1Caa',
  /**
   * authorized:
   *   - asset.issue
   *   - asset.redeem
   *   - asset.controllerTransfer
   *   - sto (except for sto.invest)
   */
  PolymeshV1Pia = 'PolymeshV1Pia',
}

export type Signer = Identity | Account;

export interface OfferingWithDetails {
  offering: Offering;
  details: OfferingDetails;
}

export interface CheckpointWithData {
  checkpoint: Checkpoint;
  createdAt: Date;
  totalSupply: BigNumber;
}

export interface PermissionedAccount {
  account: Account | MultiSig;
  permissions: Permissions;
  unmatchedPermissions?: string[];
}

export type PortfolioLike =
  | string
  | Identity
  | NumberedPortfolio
  | DefaultPortfolio
  | { identity: string | Identity; id: BigNumber };

export type AccountLike = string | Account;

export type AssetHolderLike = AccountLike | PortfolioLike;

export type AssetHolder = Account | NumberedPortfolio | DefaultPortfolio;

export type AssetHolderBalance = PortfolioBalance;

export type AccountCollection = PortfolioCollection;

/**
 * Permissions to grant to a Signer over an Identity
 *
 * {@link Permissions}
 *
 * @note TxGroups in the `transactionGroups` array will be transformed into their corresponding `TxTag`s
 */
export type PermissionsLike = {
  /**
   * Assets on which to grant permissions. A null value represents full permissions
   */
  assets?: SectionPermissions<string | FungibleAsset> | null;
  /**
   * Portfolios on which to grant permissions. A null value represents full permissions
   */
  portfolios?: SectionPermissions<PortfolioLike> | null;
  /**
   * transaction that the Secondary Key has permission to execute. A null value represents full permissions
   */
} & (
  | {
      transactions?: TransactionPermissions | null;
    }
  | {
      transactionGroups?: TxGroup[];
    }
);

export interface FungiblePortfolioMovement {
  asset: string | FungibleAsset;
  amount: BigNumber;
  /**
   * identifier string to help differentiate transfers
   */
  memo?: string;
}

export type NonFungiblePortfolioMovement = {
  asset: NftCollection | string;
  nfts: (Nft | BigNumber)[];
  /**
   * identifier string to help differentiate transfers
   */
  memo?: string;
};

export type PortfolioMovement = FungiblePortfolioMovement | NonFungiblePortfolioMovement;

export type ActiveStats = {
  isSet: boolean;
  claims: { claimType: ClaimType; issuer: Identity }[] | undefined;
};
