import BigNumber from 'bignumber.js';

import {
  CustomPermissionGroup,
  DefaultPortfolio,
  FungibleAsset,
  Identity,
  KnownPermissionGroup,
  NftCollection,
  NumberedPortfolio,
} from '~/internal';
import {
  AgentHistoryType,
  AssetTransactionsOrderBy,
  EventIdEnum,
  ModuleIdEnum,
} from '~/middleware/types';
import {
  Account,
  ClaimType,
  Compliance,
  CountryCode,
  EventIdentifier,
  MetadataDetails,
  MetadataType,
  MiddlewarePaginationOptions,
  Nft,
  StatClaimIssuer,
  StatType,
  TransferRestriction,
  TrustedFor,
  Venue,
} from '~/types';

/**
 * Represents a generic asset on chain. Common functionality (e.g. documents) can be interacted with directly. For type specific functionality (e.g. issue) the type can
 * be narrowed via `instanceof` operator, or by using a more specific getter
 */
export type Asset = FungibleAsset | NftCollection;

export enum KnownAssetType {
  EquityCommon = 'EquityCommon',
  EquityPreferred = 'EquityPreferred',
  Commodity = 'Commodity',
  FixedIncome = 'FixedIncome',
  Reit = 'Reit',
  Fund = 'Fund',
  RevenueShareAgreement = 'RevenueShareAgreement',
  StructuredProduct = 'StructuredProduct',
  Derivative = 'Derivative',
  StableCoin = 'StableCoin',
}

export enum KnownNftType {
  Derivative = 'Derivative',
  FixedIncome = 'FixedIncome',
  Invoice = 'Invoice',
}

export enum SecurityIdentifierType {
  Isin = 'Isin',
  Cusip = 'Cusip',
  Cins = 'Cins',
  Lei = 'Lei',
  Figi = 'Figi',
}

// NOTE: query.asset.identifiers doesn’t support custom identifier types properly for now
// export type TokenIdentifierType = KnownTokenIdentifierType | { custom: string };

/**
 * Alphanumeric standardized security identifier
 */
export interface SecurityIdentifier {
  type: SecurityIdentifierType;
  value: string;
}

/**
 * Document attached to a token
 */
export interface AssetDocument {
  name: string;
  uri: string;
  /**
   * hex representation of the document (must be prefixed by "0x")
   */
  contentHash?: string;
  type?: string;
  filedAt?: Date;
}

/**
 * Asset Document with its on-chain identifier
 */
export interface AssetDocumentWithId extends AssetDocument {
  /**
   * Document ID as stored on-chain
   */
  id: BigNumber;
}

/**
 * Properties that uniquely identify an Asset
 */
export interface UniqueIdentifiers {
  /**
   * id of the Asset
   */
  assetId: string;
}

export interface AssetDetails {
  assetType: string;
  nonFungible: boolean;
  isDivisible: boolean;
  name: string;
  owner: Identity;
  totalSupply: BigNumber;
  fullAgents: Identity[];
  ticker?: string | undefined;
}

/**
 * What a list needs to show about an Asset. `asset.details()` also gives its agents
 */
export interface AssetSummary {
  asset: Asset;
  name: string;
  ticker: string | null;
  /**
   * a known type, or the name of a custom one
   */
  assetType: string;
  nonFungible: boolean;
  isDivisible: boolean;
  /**
   * whether transfers of the Asset are frozen
   */
  isFrozen: boolean;
  owner: Identity;
  /**
   * for an NFT collection, how many NFTs exist
   */
  totalSupply: BigNumber;
}

/**
 * An Asset held by an Identity, with how much of it is held
 */
export interface IdentityHolding extends AssetSummary {
  /**
   * the balance across the Identity's portfolios and Accounts. Always `0` for an NFT collection
   */
  amount: BigNumber;
  /**
   * how many of the collection's NFTs the Identity holds. Always `0` for a fungible Asset
   */
  nftCount: BigNumber;
}

/**
 * Represents the balance of an Asset Holder
 */
export interface IdentityBalance {
  identity: Identity;
  balance: BigNumber;
}

/**
 * Whether an Asset agent has frozen one holder of an NFT collection
 */
export interface NftHolderFreezeStatus {
  /**
   * whether the holder is frozen outright, in which case it cannot send any of the Asset
   */
  isFrozen: boolean;
  /**
   * the NFTs that are frozen one by one for this holder. Always empty before Polymesh 8.2
   *
   * @note an agent can freeze an NFT for a holder that doesn't have it, so this can have NFTs that
   *   the holder has yet to receive, or that were redeemed
   */
  frozenNfts: Nft[];
}

/**
 * How an Asset agent has frozen one holder of a fungible Asset
 */
export interface HolderFreezeStatus {
  /**
   * whether the holder is frozen outright, in which case it cannot send any of the Asset
   */
  isFrozen: boolean;
  /**
   * the part of the holder's balance that is frozen, which it cannot send. It can exceed the
   *   balance, since an agent can set it above what the holder holds
   */
  frozen: BigNumber;
}

/**
 * A portfolio or an Account holding a fungible Asset
 */
export interface AssetHolding {
  holder: Account | DefaultPortfolio | NumberedPortfolio;
  /**
   * the holder's Identity, or null for an Account with no known Identity
   */
  identity: Identity | null;
  amount: BigNumber;
  /**
   * the part of `amount` the Asset's agents froze. It can exceed `amount`, since an agent can set
   *   it above what the holder holds
   */
  frozen: BigNumber;
  /**
   * when the Asset's agents froze this holder against all transfers of the Asset, or null while it
   *   is not frozen
   */
  frozenSince: Date | null;
}

/**
 * The part of an Identity's holding that one of its portfolios or Accounts has
 */
export interface IdentityHoldingPart extends AssetHolding {
  /**
   * how many NFTs of the collection the holder has. Always `0` for a fungible Asset, as `amount`
   *   and `frozen` are for a collection
   */
  nftCount: BigNumber;
  /**
   * how many of those NFTs the Asset's agents froze one by one. An NFT frozen for a holder that
   *   does not hold it yet is not counted
   */
  frozenNftCount: BigNumber;
}

/**
 * A portfolio or an Account holding NFTs of a collection
 */
export interface CollectionHolding
  extends Pick<AssetHolding, 'holder' | 'identity' | 'frozenSince'>,
    Pick<IdentityHoldingPart, 'frozenNftCount'> {
  nftCount: BigNumber;
}

/**
 * An NFT of a collection, with what holds it
 */
export interface NftWithHolder extends Pick<AssetHolding, 'holder' | 'identity' | 'frozenSince'> {
  nft: Nft;
  /**
   * whether the Asset's agents froze this NFT for its holder. `frozenSince` is about the holder
   *   instead: while it is set, the holder cannot send any NFT of the collection, frozen or not
   */
  isFrozen: boolean;
}

/**
 * An Identity holding NFTs of a collection
 */
export interface IdentityHeldNfts {
  identity: Identity;
  /**
   * how many of the collection's NFTs the Identity holds. `identity.getHeldNftsOfCollection` lists
   *   them
   */
  nftCount: BigNumber;
}

export interface TransferRestrictionResult {
  restriction: TransferRestriction;
  result: boolean;
}

/**
 * Object containing every reason why a specific Asset transfer would fail
 */
export interface TransferBreakdown {
  /**
   * list of general transfer errors
   */
  general: (TransferError | string)[];
  /**
   * how the transfer adheres to the asset's compliance rules
   */
  compliance: Compliance;
  /**
   * the transfer restrictions this transfer would break. The chain reports only those, so `result`
   *   is `false` on each. A restriction the transfer satisfies is not listed
   */
  restrictions: TransferRestrictionResult[];
  /**
   * true if the transfer is possible
   */
  result: boolean;
}

export interface AgentWithGroup {
  agent: Identity;
  group: KnownPermissionGroup | CustomPermissionGroup;
}

export interface BaseHistoricAssetTransaction extends EventIdentifier {
  /**
   * Origin portfolio involved in the transaction. This value will be null when the `event` value is `Issued`
   */
  from: DefaultPortfolio | NumberedPortfolio | null;

  /**
   * Name of the `from` portfolio, as the middleware has it now: a later rename shows here, and a
   *   deleted portfolio keeps its last name. Null for a default portfolio, which has no name, and
   *   when `from` is null
   */
  fromPortfolioName: string | null;

  /**
   * Origin account involved in the transaction. This value will be null when the `event` value is `Issued` or when the origin asset holder is a Portfolio
   */
  fromAccount: Account | null;

  /**
   * Destination portfolio involved in the transaction . This value will be null when the `event` value is `Redeemed`
   */
  to: DefaultPortfolio | NumberedPortfolio | null;

  /**
   * Name of the `to` portfolio, as the middleware has it now: a later rename shows here, and a
   *   deleted portfolio keeps its last name. Null for a default portfolio, which has no name, and
   *   when `to` is null
   */
  toPortfolioName: string | null;

  /**
   * Destination account involved in this transcation. This value will be null when the `event` value is `Redeemed` or when the destination asset holder is a Portfolio
   */
  toAccount: Account | null;

  /**
   * Identity of the sender when the transaction happened. Null when there is no sender (an
   *   issuance) or when the sender is an Account the middleware knows no Identity for. Do not read
   *   a null alone as an issuance: check `event`
   */
  fromIdentity: Identity | null;

  /**
   * Identity of the receiver when the transaction happened. Null when there is no receiver (a
   *   redemption) or when the receiver is an Account the middleware knows no Identity for. Do not
   *   read a null alone as a redemption: check `event`
   */
  toIdentity: Identity | null;

  /**
   * Whether both sides belong to one Identity, as in a portfolio movement. Null for an issuance or
   *   a redemption, which have one side only
   */
  isInternalTransfer: boolean | null;

  /**
   * Memo of a portfolio movement or of a `settlement.transferFunds` call. The memo of an executed
   *   instruction is `instructionMemo`
   */
  memo: string | undefined;

  /**
   * Event identifying the type of transaction
   */
  event: EventIdEnum;

  /**
   * Name of the Asset, as the middleware has it now: a later rename shows here, not the name at the
   *   time of the transaction. Null when the Asset has no name
   */
  assetName: string | null;

  /**
   * Ticker linked to the Asset now, according to the middleware. Null when the Asset has none
   */
  assetTicker: string | null;

  /**
   * Index value of the extrinsic which led to the Asset transaction within the `blockNumber` block
   *
   * @note null when no extrinsic made it, such as a settlement executed by the chain at the start
   *   of a block
   */
  extrinsicIndex: BigNumber | null;

  /**
   * Name of the funding round (if provided while issuing the Asset). This value is present only when the value of `event` is `Issued`
   */
  fundingRound: string | undefined;
  /**
   * ID of the instruction being executed. This value is present only when the value of `event` is `Transfer`
   */
  instructionId?: BigNumber | undefined;
  /**
   * Memo provided against the executed instruction. This value is present only when the value of `event` is `Transfer`
   */
  instructionMemo?: string | undefined;
}

export interface HistoricAssetTransaction extends BaseHistoricAssetTransaction {
  asset: FungibleAsset;

  /**
   * Amount of the fungible tokens involved in the transaction
   */
  amount: BigNumber;
}

export interface HistoricNftTransaction extends BaseHistoricAssetTransaction {
  asset: NftCollection;

  /**
   * The specific NFTs involved in the transaction
   */
  nfts: Nft[];
}

/**
 * A transaction of a holder, who holds both fungible Assets and NFTs: `asset` tells the two apart
 */
export type HistoricHolderTransaction = HistoricAssetTransaction | HistoricNftTransaction;

/**
 * Which way a transaction moved an Asset, as seen by its holder
 */
export enum HolderTransactionDirection {
  /**
   * into the holder, issuances included
   */
  In = 'In',
  /**
   * out of the holder, redemptions included
   */
  Out = 'Out',
}

/**
 * The options the history of the transactions of a holder is read with
 */
export type HolderTransactionHistoryOptions = MiddlewarePaginationOptions & {
  /**
   * (optional) only the transactions of the Asset with this ticker
   */
  ticker?: string;
  /**
   * (optional) only the transactions of the Asset with this ID. It wins over `ticker` when it is
   *   not empty
   */
  assetId?: string;
  /**
   * (optional) only the transactions of NFT collections when true, and only those of fungible
   *   Assets when false
   */
  nonFungible?: boolean;
  /**
   * (optional) only the transfers between two sides of one Identity, such as portfolio movements,
   *   when true. When false, only the others, issuances and redemptions included
   */
  isInternalTransfer?: boolean;
  /**
   * (optional) only the transactions an executed instruction made when true, and only the others,
   *   such as issuances, redemptions, portfolio movements and direct transfers, when false
   */
  hasInstruction?: boolean;
  /**
   * (optional) only what the holder received, or only what it sent. A transfer between two sides of
   *   the holder itself, such as a portfolio movement in the history of an Identity, is neither
   */
  direction?: HolderTransactionDirection;
  /**
   * (optional) only the transactions of these kinds, by the event each was made with, such as
   *   `EventIdEnum.Issued`. An empty list filters nothing out
   */
  eventIds?: EventIdEnum[];
  /**
   * (optional) how to order the rows. `id` is the block and the index of the event in it, so it is
   *   chain order. Newest first (`AssetTransactionsOrderBy.IdDesc`) by default
   */
  orderBy?: AssetTransactionsOrderBy | AssetTransactionsOrderBy[];
};

/**
 * The options the history of the transactions of a portfolio or of an Identity is read with
 */
export type HolderTransactionHistoryFilters = HolderTransactionHistoryOptions & {
  /**
   * (optional) only the transfers whose event was emitted by an extrinsic this Account signed. A
   *   transfer no extrinsic made, such as one the scheduler executed, never matches, and for a
   *   settlement that is executed when its last affirmation is received only the Account of that
   *   last affirmation matches. It does not select the Account as a holder
   */
  signer?: string;
};

/**
 * The data needed to uniquely identify a metadata specification
 */
export type MetadataKeyId =
  | {
      type: MetadataType.Global;
      id: BigNumber;
    }
  | {
      type: MetadataType.Local;
      id: BigNumber;
      assetId: string;
    };

export interface NftMetadata {
  /**
   * The metadata key this value is intended for
   */
  key: MetadataKeyId;
  /**
   * The value the particular NFT has for the metadata
   */
  value: string;
}

export interface VenueFilteringDetails {
  /**
   * Whether or not Venue filtering is enabled. If enabled then only allowed the Venues are able to create instructions to trade the asset
   */
  isEnabled: boolean;
  /**
   * If `isEnabled` is true, then only these venues are allowed to create instructions involving the asset
   */
  allowedVenues: Venue[];
}

export interface TickerRegistrationConfig {
  /**
   * maximum allowed length for a ticker
   */
  maxTickerLength: BigNumber;
  /**
   * amount of time (in milliseconds) a ticker reservation is valid for before it expires, starting from the moment it is reserved. A null value means ticker reservations never expire
   */
  registrationLength: BigNumber | null;
}

/**
 * A metadata entry for which each NFT in the collection must have an entry for
 *
 * @note each NFT **must** have an entry for each metadata value, the entry **should** comply with the relevant spec
 */
export type CollectionKey = MetadataKeyId & MetadataDetails;

export * from './Fungible/Checkpoints/types';
export * from './Fungible/CorporateActions/types';

/**
 * Reasons a transfer would fail, as reported by the chain's transfer validation
 */
export enum TransferError {
  /**
   * occurs if attempting to transfer decimal amounts of a non-divisible token
   */
  InvalidGranularity = 'InvalidGranularity',
  /**
   * occurs if the origin and destination Identities are the same
   */
  SelfTransfer = 'SelfTransfer',
  /**
   * occurs if the receiving Identity is not active
   */
  InvalidReceiverIdentity = 'InvalidReceiverIdentity',
  /**
   * occurs if the sender Identity does not have enough balance to cover the amount. From Polymesh
   *   8.1.1 tokens an Asset agent has frozen do not count
   */
  InsufficientBalance = 'InsufficientBalance',
  /**
   * occurs if the Asset's transfers are frozen
   */
  TransfersFrozen = 'TransfersFrozen',
  /**
   * occurs if an Asset agent has frozen the sending Account or Portfolio for this Asset. Unlike
   *   {@link TransferError.TransfersFrozen}, other holders can still transfer
   */
  SenderFrozen = 'SenderFrozen',
  /**
   * occurs if an Asset agent has frozen one of the NFTs for its holder, from Polymesh 8.2. Unlike with
   *   {@link TransferError.SenderFrozen}, the holder can still transfer its other NFTs
   */
  NftFrozen = 'NftFrozen',
  /**
   * occurs if the sender Portfolio doesn't exist
   */
  InvalidSenderPortfolio = 'InvalidSenderPortfolio',
  /**
   * occurs if the sender Portfolio does not have enough balance to cover the amount
   */
  InsufficientPortfolioBalance = 'InsufficientPortfolioBalance',

  /**
   * occurs if some compliance rule would prevent the transfer
   */
  ComplianceFailure = 'ComplianceFailure',

  /**
   * occurs if some statistics transfer condition would prevent the transfer
   */
  TransferNotAllowed = 'TransferNotAllowed',

  /**
   * occurs if asset to be check for transfer, no longer exists
   */
  AssetDoesNotExists = 'AssetDoesNotExists',

  /**
   * occurs if receiver balance will overflow on receiving the transfer amount
   */
  BalanceOverflow = 'BalanceOverflow',
}

export interface AssetWithGroup extends AssetSummary {
  group: KnownPermissionGroup | CustomPermissionGroup;
}

/**
 * An operation performed on an Asset
 */
export interface HistoricAssetOperation {
  /**
   * Identity that performed the operation. `null` if it was not performed by an Identity
   */
  identity: Identity | null;
  /**
   * The module the event belongs to
   */
  moduleId: ModuleIdEnum;
  /**
   * What happened, for example `EventIdEnum.AssetFrozen`
   */
  eventId: EventIdEnum;
  /**
   * Where the event is on the chain
   */
  event: EventIdentifier;
}

/**
 * An operation one Identity performed on an Asset: where its event is on the chain, and what it was
 */
export type AgentOperation = EventIdentifier & Pick<HistoricAssetOperation, 'eventId' | 'moduleId'>;

/**
 * A change to who the agents of an Asset are, or to what one of them may do
 */
export interface HistoricAgentChange {
  /**
   * The agent Identity that was changed
   */
  identity: Identity;
  /**
   * What changed
   */
  type: AgentHistoryType;
  /**
   * Where the event is on the chain
   */
  event: EventIdentifier;
}

/**
 * An nft collection, along with a subset of its NFTs
 */
export interface HeldNfts {
  collection: NftCollection;
  /**
   * how many of the collection's NFTs the Identity holds. `identity.getHeldNftsOfCollection` lists
   *   them
   */
  nftCount: BigNumber;
}

/**
 * A fungible Asset held by an Identity, with the amount held
 */
export interface FungibleAssetHolding {
  asset: FungibleAsset;
  /**
   * amount of the Asset currently held. The indexer keeps a holding once it has existed, so this
   * is `0` for an Asset the Identity held at some point and has since transferred away in full
   */
  amount: BigNumber;
}

/**
 * An allowance an Account has approved, letting a spender transfer an Asset on its behalf
 */
export interface AssetAllowance {
  asset: FungibleAsset;
  /**
   * the Account permitted to spend
   */
  spender: Account;
  /**
   * the most the spender may transfer
   *
   * @note where `unlimited` is true this is the chain's maximum balance, which is not a meaningful
   *   figure to display. Check `unlimited` first
   */
  amount: BigNumber;
  /**
   * whether the spender may transfer without limit. The chain never deducts from such an
   *   allowance, so it does not run down as it is used
   */
  unlimited: boolean;
}

/**
 * A collection-wide operator approval an Account has granted
 */
export interface NftOperatorApproval {
  collection: NftCollection;
  /**
   * the Account that may transfer any of the approving Account's NFTs in `collection`
   */
  operator: Account;
}

/**
 * An NFT an Account has approved another to transfer
 */
export interface NftApproval {
  nft: Nft;
  /**
   * the Account that may transfer the NFT
   */
  spender: Account;
  /**
   * when `spender` was approved
   */
  approvedAt: EventIdentifier;
}

export enum ReceivedApprovalType {
  /**
   * an amount of a fungible Asset
   */
  Allowance = 'Allowance',
  /**
   * a single NFT
   */
  Token = 'Token',
  /**
   * any NFT its owner holds in a collection
   */
  Operator = 'Operator',
}

/**
 * What an Account has been approved to transfer on behalf of another, by `type`
 */
export type ReceivedApproval = {
  /**
   * the Account whose Assets may be transferred
   */
  owner: Account;
  /**
   * when the approval was given. For an `Allowance`, when `owner` last set its amount
   */
  approvedAt: EventIdentifier;
} & (
  | {
      type: ReceivedApprovalType.Allowance;
      asset: FungibleAsset;
      /**
       * the most that may still be transferred
       *
       * @note where `unlimited` is true this is the chain's maximum balance, which is not a useful
       *   figure to display. Check `unlimited` first
       */
      amount: BigNumber;
      unlimited: boolean;
      /**
       * everything this Account has transferred from `owner` under an allowance for the Asset,
       *   those before this one included
       */
      totalSpent: BigNumber;
    }
  | { type: ReceivedApprovalType.Token; nft: Nft }
  | { type: ReceivedApprovalType.Operator; collection: NftCollection }
);

/**
 * For all claim types except Jurisdiction - tracks holders with and without the claim
 */
export type ClaimValue = {
  /**
   * The number of individual Asset holders that have the claim, or the total balance of tokens held by all holders with the claim
   */
  withClaim: BigNumber;

  /**
   * The number of individual Asset holders that do not have the claim, or the total balance of tokens held by all holders without the claim
   */
  withoutClaim: BigNumber;
};

/**
 * For Jurisdiction claims - tracks holders by country code and those without jurisdiction
 */
export type JurisdictionValue = {
  /**
   * The country code of the jurisdiction
   * @note null if the jurisdiction is not specified (no jurisdiction claim)
   */
  countryCode: CountryCode | null;

  /**
   * The number of individual Asset holders with this jurisdiction (or without any jurisdiction if countryCode is null), or the total balance of tokens held by all such holders
   */
  value: BigNumber;
};

/**
 * Maps claim types to their corresponding statistical value types
 */
export type ClaimStatValue<T extends TrustedFor> = T extends ClaimType.Jurisdiction
  ? JurisdictionValue[]
  : ClaimValue;

/**
 * Asset Stat along with its current value
 */
export interface TransferRestrictionStatValues {
  /**
   * The claim of the stat
   * @note for scoped stats, this is the claim of the stat
   * @note for count stats, this is undefined
   */
  claim?: {
    issuer: Identity;
    claimType: TrustedFor;
    value?: ClaimStatValue<TrustedFor>; // value is undefined for claim types not tracked onchain
  };

  /**
   * The type of the stat
   */
  type: StatType;
  /**
   * The total value of of the Asset Stat
   * @note for scoped stats, this is the total value of all claims
   * @note for count stats, this is the value of the stat
   */
  value: BigNumber;
}

/**
 * The active Transfer Restrictions enabled on an Asset
 */
export interface ActiveTransferRestrictions {
  paused: boolean;
  restrictions: TransferRestriction[];
}

/**
 * An enabled statistic on an Asset
 */
export interface AssetStat {
  type: StatType;
  claimIssuer?: StatClaimIssuer;
}

/**
 * An identifier that specifies the exact Transfer Restriction for an exemption
 */
export interface TransferExemptKey {
  assetId: string;
  opType: StatType;
  claimType: TrustedFor | null;
}

/**
 * Identities that are exempt from Transfer Restrictions.
 *
 * @note if these entities are removed from exemptions but are
 * in violation of any Transfer Restrictions then they will only
 * be able to trade in a manner that brings them more inline. e.g.
 * Exceeding a percentage restriction means tokens can only be sent
 * and not received
 */
export interface TransferRestrictionExemption {
  identity: Identity;
  exemptKey: TransferExemptKey;
}

export enum NftOwnerStatus {
  NotOwned = 'NotOwned',
  Owner = 'Owner',
  OwnerLocked = 'OwnerLocked',
}
