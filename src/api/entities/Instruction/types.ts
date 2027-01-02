import BigNumber from 'bignumber.js';

import {
  DefaultPortfolio,
  FungibleAsset,
  Identity,
  Instruction,
  Nft,
  NumberedPortfolio,
  Venue,
} from '~/internal';
import { InstructionEventEnum } from '~/middleware/types';
import { Account, EventIdentifier, NftCollection } from '~/types';

export enum InstructionStatus {
  Pending = 'Pending',
  Failed = 'Failed',
  Success = 'Success',
  Rejected = 'Rejected',
  LockedForExecution = 'LockedForExecution',
}

export enum InstructionType {
  SettleOnAffirmation = 'SettleOnAffirmation',
  SettleOnBlock = 'SettleOnBlock',
  SettleManual = 'SettleManual',
  SettleAfterLock = 'SettleAfterLock',
}

export type InstructionEndCondition =
  | {
      type: InstructionType.SettleOnAffirmation;
    }
  | {
      type: InstructionType.SettleOnBlock;
      endBlock: BigNumber;
    }
  | {
      type: InstructionType.SettleManual;
      endAfterBlock: BigNumber;
    }
  | {
      type: InstructionType.SettleAfterLock;
    };

export type InstructionDetails = {
  status: InstructionStatus;
  /**
   * Date at which the instruction was created
   * @note this value becomes null once the Instruction has been executed.
   */
  createdAt: Date | null;
  /**
   * Date at which the trade was agreed upon (optional, for offchain trades)
   */
  tradeDate: Date | null;
  /**
   * Date at which the trade was executed (optional, for offchain trades)
   */
  valueDate: Date | null;
  /**
   * Venue to which the Instruction belongs to
   * @note Instructions can be created without a Venue, hence the possible null value.
   */
  venue: Venue | null;
  memo: string | null;
} & InstructionEndCondition;

export type AssetHolder = DefaultPortfolio | NumberedPortfolio | Account;

export interface FungibleLeg {
  from: AssetHolder;
  to: AssetHolder;
  amount: BigNumber;
  asset: FungibleAsset;
}

export interface NftLeg {
  from: AssetHolder;
  to: AssetHolder;
  nfts: Nft[];
  asset: NftCollection;
}

export interface OffChainLeg {
  from: Identity;
  to: Identity;
  offChainAmount: BigNumber;
  /**
   * the ticker of the off chain asset
   */
  asset: string;
}

export type Leg = FungibleLeg | NftLeg | OffChainLeg;

export enum AffirmationStatus {
  Unknown = 'Unknown',
  Pending = 'Pending',
  Affirmed = 'Affirmed',
  Rejected = 'Rejected',
}

/**
 * What stops an Instruction being executed that
 *   {@link api/entities/Asset/types!TransferError | TransferError} does not cover. The values are the
 *   chain's own names for the errors
 */
export enum InstructionExecutionError {
  /**
   * occurs if a holder on the legs, a mediator or an off-chain receipt has yet to affirm
   */
  NotAllAffirmationsHaveBeenReceived = 'NotAllAffirmationsHaveBeenReceived',
  /**
   * occurs if the affirmation of a mediator has expired
   */
  MediatorAffirmationExpired = 'MediatorAffirmationExpired',
  /**
   * occurs if the sender of a leg has yet to affirm, so its Assets are not locked for the Instruction,
   *   or if an off-chain leg has no receipt
   */
  UnexpectedLegStatus = 'UnexpectedLegStatus',
  /**
   * occurs if an Asset only allows certain Venues, and the Instruction is not in one of them
   */
  UnauthorizedVenue = 'UnauthorizedVenue',
  /**
   * occurs if the sending or the receiving Portfolio of a leg was deleted. The chain doesn't say which
   */
  PortfolioDoesNotExist = 'PortfolioDoesNotExist',
  /**
   * occurs if the Instruction is neither pending nor failed, such as one that was executed or
   *   rejected, that is locked for execution, or that never existed
   */
  InvalidInstructionStatusForExecution = 'InvalidInstructionStatusForExecution',
}

export enum ReceiverAffirmationRequirement {
  Automatic = 'Automatic',
  Required = 'Required',
}

export enum LegStatusType {
  PendingTokenLock = 'PendingTokenLock',
  ExecutionPending = 'ExecutionPending',
  ExecutionToBeSkipped = 'ExecutionToBeSkipped',
}

export type LegStatus =
  | {
      type: LegStatusType.PendingTokenLock;
    }
  | {
      type: LegStatusType.ExecutionPending;
    }
  | {
      type: LegStatusType.ExecutionToBeSkipped;
      signer: Account;
      uid: BigNumber;
    };

/**
 * The affirmation of one holder on an Instruction's legs: a portfolio, or an Account
 */
export interface InstructionAffirmation {
  /**
   * the Account holding the Assets, or the Identity owning `portfolio`. For a claimed off-chain
   *   receipt, the Identity that claimed it, with no `portfolio`
   */
  party: Identity | Account;
  /**
   * the portfolio holding the Assets, when the holder is a portfolio. An Identity affirms once
   *   for each of its portfolios on the legs, so it can appear in several entries
   */
  portfolio?: DefaultPortfolio | NumberedPortfolio;
  status: AffirmationStatus;
}

export interface OffChainAffirmation {
  legId: BigNumber;
  status: AffirmationStatus;
}

export type InstructionStatusResult =
  | {
      status: InstructionStatus.Pending;
    }
  | {
      status: Exclude<InstructionStatus, InstructionStatus.Pending>;
      /**
       * the event that set the status. `null` if the middleware is unavailable, or has not processed
       *   that event yet
       */
      eventIdentifier: EventIdentifier | null;
    };

export type MediatorAffirmation = {
  identity: Identity;
  status: AffirmationStatus;
  /**
   * Affirmations may have an expiration time
   */
  expiry?: Date | undefined;
};

/**
 * Why an execution of an Instruction failed
 */
export interface InstructionFailureReason {
  /**
   * the dispatch error: `section.Name` for a pallet's error, such as
   *   `settlement.FailedAssetTransferringConditions`, otherwise the error's own name, such as
   *   `BadOrigin`
   */
  errorType: string;
  /**
   * the error's documentation, or what the error carries; null when it has neither
   */
  details: string | null;
}

/**
 * Something that happened to an Instruction
 */
export interface HistoricInstructionEvent {
  /**
   * What happened, for example `InstructionEventEnum.InstructionAffirmed`
   */
  eventId: InstructionEventEnum;
  /**
   * The Identity that acted, or the mediator for an event about one. It can be the custodian of
   *   `holder` and not its owner. `null` if it was not done by an Identity
   */
  identity: Identity | null;
  /**
   * The Account that signed the transaction. `null` if there was none, as for a scheduled execution
   */
  signer: Account | null;
  /**
   * The portfolio or Account whose affirmation was given or withdrawn. `null` for any other event
   */
  holder: AssetHolder | null;
  /**
   * The receipt that affirmed an off-chain leg. `null` for any other event
   */
  offChainReceipt: { legId: BigNumber; uid: BigNumber; signer: Account } | null;
  /**
   * Why the execution failed. `null` for any other event
   */
  failureReason: InstructionFailureReason | null;
  /**
   * Where the event is on the chain
   */
  event: EventIdentifier;
}

export interface GroupedInstructions {
  /**
   * Instructions that have already been affirmed by the Identity
   */
  affirmed: Instruction[];
  /**
   * Instructions that still need to be affirmed/rejected by the Identity
   */
  pending: Instruction[];
  /**
   * Instructions that failed in their execution (can be rescheduled).
   *   This group supersedes the other three, so for example, a failed Instruction
   *   might also belong in the `affirmed` group, but it will only be included in this one
   */
  failed: Instruction[];
}

export type InstructionsByStatus = GroupedInstructions & {
  /**
   * Instructions that have one or more legs already affirmed, but still need to be one or more legs to be affirmed/rejected by the Identity
   */
  partiallyAffirmed: Instruction[];
};

export interface GroupedInvolvedInstructions {
  /**
   * Instructions where the Identity is the custodian of the leg portfolios
   */
  custodied: InstructionsByStatus;
  /**
   * Instructions where the Identity is the owner of the leg portfolios
   */
  owned: Omit<InstructionsByStatus, 'affirmed'>;
}

export interface InstructionRelockStatus {
  /**
   * The date and time when the instruction was last unlocked by a mediator, `null` if it has never been unlocked
   */
  unlockedAt: Date | null;
  /**
   * The number of times the instruction has been relocked
   */
  relockCount: BigNumber;
  /**
   * The maximum number of times the instruction can be relocked
   */
  maxRelockCount: BigNumber;
  /**
   * The date and time after which the instruction can be locked again: the relock cooldown after it
   *   was unlocked or, if it is still locked, after its lock runs out. `null` if it has never been
   *   locked
   */
  cooldownEndsAt: Date | null;
}

export interface InstructionLockedInfo {
  /**
   * Whether the instruction is locked for execution
   */
  isLocked: boolean;
  /**
   * The date and time when the instruction was locked for execution
   */
  lockedAt: Date | null;
  /**
   * Time in milliseconds after which the instruction will no longer be locked for execution
   */
  expiry: BigNumber | null;
  /**
   * The date when the instruction will no longer be locked for execution
   */
  unlocksAt: Date | null;
}
