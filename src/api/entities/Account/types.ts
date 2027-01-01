import BigNumber from 'bignumber.js';

import { Account, Identity } from '~/internal';
import {
  CallIdEnum,
  EntryDirection,
  EventIdEnum,
  HoldReason,
  ModuleIdEnum,
  MovementKind,
  PolyxPool,
  SlashesOrderBy,
  StakingEventsOrderBy,
  ValidatorErasOrderBy,
} from '~/middleware/types';
import { EventIdentifier, MiddlewarePaginationOptions } from '~/types';

export interface Balance {
  /**
   * balance available for transferring
   */
  free: BigNumber;
  /**
   * unavailable balance, locked for some purpose (e.g. pending settlement instructions)
   */
  locked: BigNumber;
  /**
   * free + locked
   */
  total: BigNumber;
}

/**
 * POLYX balance of an Account
 */
export interface AccountBalance {
  /**
   * balance that is guaranteed to be spendable on transfers and transaction fees. Calculated according
   *   to the chain's rules as `chain free - max(frozen - reserved, existential deposit)`
   *
   * @note this differs from the chain's raw `free` value, which still includes frozen funds, and the
   *   existential deposit, which is given apart as `existentialDeposit`
   * @note a transaction's fees come out of this as well, if the Account pays them. The most it can
   *   transfer is this value less those fees
   */
  free: BigNumber;
  /**
   * balance that is unavailable for spending. Made up of funds on hold (`reserved`, e.g. bonded for
   *   staking) and frozen funds not covered by holds (`frozen`)
   */
  locked: BigNumber;
  /**
   * what is held back from `free` so that the Account is not removed from the chain. Nothing locks it:
   *   the chain lets it be sent by closing the Account, but `network.transferPolyx()` refuses to. It is
   *   the chain's existential deposit (0.000001 POLYX), less what frozen funds already keep in the
   *   Account, so it can be zero
   */
  existentialDeposit: BigNumber;
  /**
   * total balance owned by the Account, including unavailable funds. Equal to the chain's
   *   `free + reserved`, and to `free + locked + existentialDeposit` as returned here
   */
  total: BigNumber;
  /**
   * balance placed on hold by the protocol, e.g. POLYX bonded for staking. Held funds are not part
   *   of the chain's `free` balance and cannot be spent until released (e.g. unbonded and withdrawn).
   *   Corresponds to the chain's raw `reserved` value
   */
  reserved: BigNumber;
  /**
   * minimum balance (out of `total`) that must remain in the Account due to freezes/locks.
   *   Frozen funds may overlap with `reserved` funds. Corresponds to the chain's raw `frozen` value
   */
  frozen: BigNumber;
}

/**
 * Distinguishes MultiSig and Smart Contract accounts
 */
export enum AccountKeyType {
  /**
   * Account is a standard type (e.g. corresponds to the public key of a sr25519 pair)
   */
  Normal = '',
  /**
   * Account is a MultiSig. (i.e. multiple signatures are required to authorize transactions)
   */
  MultiSig = 'MultiSig',
  /**
   * Account represents a smart contract
   */
  SmartContract = 'SmartContract',
  /**
   * Account is controlled by an Ethereum key (the last 12 bytes of its decoded `AccountId32`
   *   are `0xEE`). If the Account is also a MultiSig signer, `MultiSig` takes priority, since
   *   that is the flag that changes control flow (`run` vs `runAsProposal`)
   */
  Ethereum = 'Ethereum',
}

/**
 * Represents the how an Account is associated to an Identity
 */
export enum AccountIdentityRelation {
  /**
   * The Account is not associated to any Identity
   */
  Unassigned = 'Unassigned',
  /**
   * The Account is the Identity's primary key (i.e. it has full permission)
   */
  Primary = 'Primary',
  /**
   * The Account is a Secondary account. There are associated permissions that may limit what transactions it may authorize for the Identity
   */
  Secondary = 'Secondary',
  /**
   * The Account is one of many signers for a MultiSig
   */
  MultiSigSigner = 'MultiSigSigner',
}

/**
 * How an Account's Ethereum (H160) address relates to the Account itself
 */
export enum EvmAddressType {
  /**
   * The Account is padded from a native Ethereum key (`<h160> ++ [0xEE; 12]`), so its Ethereum
   *   address is that key. The chain can always resolve this address back to the Account, and
   *   `revive.mapAccount` neither applies nor is needed
   */
  Native = 'Native',
  /**
   * The Account is a native Polymesh Account, so its Ethereum address is derived by hashing:
   *   `keccak256(<32-byte AccountId32>)[12..]`. Hashing is one way, so the chain can only resolve
   *   this address back to the Account once the Account has called `revive.mapAccount`
   */
  Derived = 'Derived',
}

/**
 * The Ethereum address the chain associates with an Account, and whether the chain can resolve it
 *   back to that Account
 */
export interface EvmAddressDetails {
  /**
   * The checksummed (EIP-55) `0x`-prefixed Ethereum address
   */
  address: string;
  /**
   * Whether `address` is the Account's own Ethereum key or is derived from it by hashing
   */
  type: EvmAddressType;
  /**
   * Whether the chain can resolve `address` back to this Account. Always `true` for
   *   {@link EvmAddressType.Native}; for {@link EvmAddressType.Derived} it reflects whether the
   *   Account has called `revive.mapAccount`
   *
   * @note while this is `false`, anything sent to `address` is credited to `fallbackAccount`
   *   instead of to this Account
   */
  isMapped: boolean;
  /**
   * The Account credited when the chain cannot resolve `address` back to this Account, i.e. the
   *   Account `ss58(<address> ++ [0xEE; 12])`. `null` only for {@link EvmAddressType.Native},
   *   where this Account *is* the one the Ethereum key controls, so there is no separate fallback
   *
   * @note always populated for {@link EvmAddressType.Derived}, including once `isMapped` is
   *   `true`. Mapping does not move funds that arrived before it, so this remains the place to
   *   look for anything sent to `address` while it was still unmapped
   *
   * @note its POLYX is recovered with
   *   {@link api/client/AccountManagement!AccountManagement.recoverEvmPolyx | recoverEvmPolyx}.
   *   Anything else it holds needs a `revive.dispatchAsFallbackAccount` call
   */
  fallbackAccount: Account | null;
}

/**
 * The type of account, and its relation to an Identity
 */
export interface AccountTypeInfo {
  /**
   * The type of Account
   */
  keyType: AccountKeyType;
  /**
   * How or if the account is associated to an Identity
   */
  relation: AccountIdentityRelation;
}

/**
 * One side of a POLYX balance movement: the change it made to one Account's balance
 */
export interface HistoricPolyxTransaction extends EventIdentifier {
  /**
   * Account whose balance changed
   */
  account: Account;
  /**
   * Identity of `account` when the movement happened, or null if it had none
   */
  identity: Identity | null;
  /**
   * Account on the other side of the movement, such as the receiver of a transfer
   * @note undefined for movements with no other side, such as fees, mints and burns
   */
  counterpartyAccount: Account | undefined;
  /**
   * Identity of `counterpartyAccount`, or null if it had none or there is no other side
   */
  counterpartyIdentity: Identity | null;
  /**
   * amount moved, always positive. `direction` says whether it was added or removed
   */
  amount: BigNumber;
  direction: EntryDirection;
  /**
   * what caused the movement
   */
  kind: MovementKind;
  /**
   * the part of the balance that changed
   */
  pool: PolyxPool;
  /**
   * identifier string to help differentiate transfers
   */
  memo: string | undefined;
  /**
   * shared by the entries of one movement, so the other side of a transfer can be found
   */
  movementId: string;
  /**
   * why the amount was held or released, for a movement that holds or releases part of the balance
   */
  holdReason: HoldReason | undefined;
  /**
   * the Account's balance right after this entry, so a balance over time needs no adding up
   */
  balanceAfter: {
    free: BigNumber;
    reserved: BigNumber;
    frozen: BigNumber;
  };
  extrinsicIdx: BigNumber | undefined;

  callId: CallIdEnum | undefined;
  moduleId: ModuleIdEnum | undefined;
  eventId: EventIdEnum;
}

export interface StakingNomination {
  /**
   * The nominated validators
   */
  targets: Account[];
  /**
   * The era in which the nomination was submitted
   *
   * @note nominations only effect future eras (1 era is approximately 1 day)
   */
  submittedInEra: BigNumber;

  /**
   * Nominations maybe suppressed if they fail to meet the minimum bond or validators are over subscribed
   *
   * @note nominations are rarely suppressed on Polymesh
   */
  suppressed: boolean;
}

export interface ActiveEraInfo {
  /**
   * The moment this era became active, as milliseconds since the Unix epoch
   */
  start: BigNumber;

  /**
   * The era number
   * @note an era is roughly 1 day on most chains (dev chains may have shorter eras)
   */
  index: BigNumber;
}

export interface StakingUnlockingEntry {
  value: BigNumber;
  era: BigNumber;
}

export interface StakingLedger {
  stash: Account;
  total: BigNumber;
  active: BigNumber;
  unlocking: StakingUnlockingEntry[];
  claimedRewards: BigNumber[];
}

export interface StakingPayee {
  /**
   * The Account the rewards are paid to. Null if the stash is set to receive none
   */
  account: Account | null;
  /**
   * If true then rewards will be auto staked
   */
  autoStaked: boolean;
}

/**
 * A range of eras, both ends included. Without `from` it starts at the first era, and without `to`
 *   it has no end
 */
export interface EraRange {
  from?: BigNumber;
  to?: BigNumber;
}

/**
 * The options the staking rewards of a stash or of an Identity are read with
 */
export type StakingRewardsOptions = MiddlewarePaginationOptions & {
  /**
   * (optional) only the rewards for the eras in this range, which is one era if `from` and `to` are
   *   the same. A reward the middleware knows no era of never matches
   */
  eras?: EraRange;
  /**
   * (optional) only the rewards of this validator's payouts, by its stash address in the chain's
   *   SS58 format, or its Account. The middleware names the validator of a reward from 7.0, so an
   *   earlier reward never matches
   */
  validator?: string | Account;
  /**
   * (optional) how to order the rows. `id` is the block and the index of the event in it, so it is
   *   chain order. Newest first (`StakingEventsOrderBy.IdDesc`) by default: one key, or several to
   *   decide the rows a single key leaves tied. The read's own unique key is appended to whatever is
   *   passed, so that paging cannot repeat or skip a row
   */
  orderBy?: StakingEventsOrderBy | StakingEventsOrderBy[];
};

/**
 * A staking reward the chain paid to a stash
 */
export interface StakingReward extends EventIdentifier {
  /**
   * the stash Account the reward was for
   */
  stash: Account;
  /**
   * the Identity of the stash when the reward was paid. Null when the middleware knows none
   */
  identity: Identity | null;
  /**
   * the amount of POLYX paid
   */
  amount: BigNumber;
  /**
   * the era the reward was for. Null when the middleware could not tell
   */
  era: BigNumber | null;
  /**
   * the validator whose payout paid the reward. Null when the middleware could not tell
   */
  validator: Account | null;
  /**
   * the Account the reward was paid to: the stash itself when it was paid to the stash or bonded,
   *   the Account the stash names, or its controller. Null only for a reward before 8.0 whose
   *   payee the middleware could not read, or that was paid to no Account
   */
  payee: Account | null;
}

/**
 * What the chain paid for one era through one validator
 */
export interface StakingRewardTotal {
  /**
   * null for the rewards the middleware knows no era or no validator of
   */
  era: BigNumber | null;
  /**
   * null for the rewards the middleware knows no era or no validator of, such as those before 7.0
   */
  validator: Account | null;
  /**
   * the amount of POLYX paid
   */
  amount: BigNumber;
}

export interface StakingRewardTotals {
  /**
   * the amount of POLYX paid in all
   */
  total: BigNumber;
  /**
   * how many rewards `total` is the sum of
   */
  count: BigNumber;
  /**
   * `total` split by era and validator, the earliest era first. The rewards the middleware knows no era
   *   or no validator of are added up in one row, before the others, with both null
   */
  breakdown: StakingRewardTotal[];
}

export type StakingSlashesOptions = MiddlewarePaginationOptions & {
  /**
   * (optional) only the slashes applied in the eras of this range
   */
  eras?: EraRange;
  /**
   * (optional) only the slashes for the offences of this validator, by its stash address in the
   *   chain's SS58 format, or its Account
   */
  validator?: string | Account;
  /**
   * (optional) how to order the rows. Newest first (`SlashesOrderBy.IdDesc`) by default
   */
  orderBy?: SlashesOrderBy | SlashesOrderBy[];
};

/**
 * POLYX the chain took from a stash because a validator it backed, or was, misbehaved
 */
export interface StakingSlash extends EventIdentifier {
  /**
   * the stash that lost the POLYX: the validator itself, or one of its nominators
   */
  stash: Account;
  /**
   * the validator that misbehaved. Null when the middleware could not tell
   */
  validator: Account | null;
  amount: BigNumber;
  /**
   * the era the slash was applied in. Null when the middleware could not tell
   */
  era: BigNumber | null;
  /**
   * the era of the offence. Null before 7.0, where the chain keeps only the era it was reported in
   */
  offenceEra: BigNumber | null;
}

/**
 * An era of the network
 */
export interface StakingEraSummary {
  era: BigNumber;
  /**
   * when the validators of the era were elected, which is one session before it starts. It starts when
   *   the era before it ends
   */
  electedAt: EventIdentifier;
  /**
   * null while the era is still active, or has been elected but has yet to start
   */
  endedAt: EventIdentifier | null;
  /**
   * the POLYX due to the era's validators and nominators. Null until the era ends
   */
  validatorReward: BigNumber | null;
  /**
   * the POLYX staked in the era. Null when the middleware does not know it yet
   */
  totalStaked: BigNumber | null;
  validatorCount: BigNumber | null;
  /**
   * the reward points of all its validators. Null until the era is paid
   */
  totalPoints: BigNumber | null;
}

export type ValidatorErasOptions = MiddlewarePaginationOptions & {
  /**
   * (optional) only the eras in this range
   */
  eras?: EraRange;
  /**
   * (optional) how to order the rows. The latest era first by default
   */
  orderBy?: ValidatorErasOrderBy | ValidatorErasOrderBy[];
};

/**
 * A validator in one era
 */
export interface ValidatorEraSummary {
  era: BigNumber;
  validator: Account;
  /**
   * the POLYX the validator had at stake itself
   */
  ownStake: BigNumber;
  /**
   * the POLYX at stake behind the validator, its own included
   */
  totalStake: BigNumber;
  nominatorCount: BigNumber;
  /**
   * the commission as a percentage (0-100). Null when the middleware could not tell
   */
  commission: BigNumber | null;
  /**
   * whether the validator refused new nominators. Null when the middleware could not tell
   */
  blocked: boolean | null;
  /**
   * the reward points the validator earned. Null until the era is paid
   */
  points: BigNumber | null;
}

export interface StakingCommission {
  /**
   * The account of the validator
   */
  account: Account;

  /**
   * The commission as a percentage (0-100)
   */
  commission: BigNumber;

  /**
   * `true` if the validator has been blocked
   */
  blocked: boolean;
}
