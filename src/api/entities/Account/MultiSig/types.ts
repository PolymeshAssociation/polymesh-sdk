import BigNumber from 'bignumber.js';

import { Account, Identity, MultiSig, MultiSigProposal } from '~/internal';
import { AnyJson, EventIdentifier, MultiSigProposalVote, ProposalStatus, TxTag } from '~/types';

export interface MultiSigDetails {
  signers: Account[];
  requiredSignatures: BigNumber;
}

/**
 * What a list of MultiSigs needs to show about each of them
 */
export interface MultiSigSummary extends MultiSigDetails {
  multiSig: MultiSig;
  /**
   * Accounts that were asked to be signers and have not accepted yet. An Identity, which could be a
   *   signer before 7.0, is in neither list of signers
   */
  pendingSigners: Account[];
  /**
   * the Identity of the key that created the MultiSig, or null if the key had none
   */
  creator: Identity | null;
  /**
   * the Identity that can change the MultiSig without a proposal, if there is one
   */
  admin: Identity | null;
  /**
   * the Identity whose primary key pays the MultiSig's fees, or null if the MultiSig pays its own
   */
  payer: Identity | null;
  /**
   * when and where the MultiSig was created
   */
  createdAt: EventIdentifier;
}

export interface MultiSigSigners {
  signerFor: MultiSig;
  signers: Account[];
  isAdmin: boolean;
  isPayer: boolean;
}

/**
 * Why a MultiSig proposal's execution failed
 */
export interface MultiSigProposalFailureReason {
  /**
   * the dispatch error: `section.Name` for a pallet's error, such as `asset.InsufficientBalance`,
   *   otherwise the error's own name, such as `BadOrigin`
   */
  errorType: string;
  /**
   * the error's documentation, or what the error carries; null when it has neither
   */
  details: string | null;
}

export interface HistoricalMultiSigProposal {
  proposal: MultiSigProposal;
  /**
   * `Active` while the proposal is open, and `Expired` once its expiry has passed without it
   *   closing, compared with this machine's clock when the page was read. `Invalid` when a change
   *   to the MultiSig's signers or signatures required invalidated it (from 7.0), or a runtime
   *   upgrade cleared it
   */
  status: ProposalStatus;
  approvalAmount: BigNumber;
  rejectionAmount: BigNumber;
  expiry: Date | null;
  /**
   * the proposed call. For a batch, the batch's own tag, such as `utility.batchAll`, which says
   *   how it handles a failing call; a bridge proposal is `bridge.handleBridgeTx`
   *
   * @note null when the middleware doesn't know the proposed call: one made by an extrinsic whose
   *   call proposing to this MultiSig can't be told apart
   */
  txTag: TxTag | null;
  /**
   * the proposed call's arguments, as an object keyed by argument name. For a batch, a
   *   `{ txTag, args }` entry for each call it dispatches, in order
   *
   * Arguments are in the middleware's encoding: integers (balances included, in their smallest
   *   unit) are decimal strings, Accounts are SS58 addresses, Identities, Asset IDs and other fixed
   *   size bytes are `0x` hex, text is text, struct fields are camelCase, and an enum is
   *   `{ Variant: value }` or the bare variant name. Keys are camelCase too. This is not the
   *   encoding of `args` from {@link MultiSigProposal.details}, which reads the chain: see
   *   {@link api/entities/MultiSigProposal/types!MultiSigProposalDetails.args | MultiSigProposalDetails.args}
   *   for how the two differ
   *
   * @note null when `txTag` is, and when the middleware could not encode the call's arguments.
   *   Inside a batch, an entry's `args` is null for the same reason
   */
  args: AnyJson | null;
  /**
   * the Account that created the proposal
   *
   * @note null for a proposal the middleware seeded from chain storage, which keeps no creator
   */
  creator: Account | null;
  /**
   * the event that created the proposal
   *
   * @note for a proposal the middleware seeded from chain storage, the block it started at, with
   *   an `eventIndex` of -1
   */
  createdAt: EventIdentifier;
  /**
   * the event that last changed the proposal: a vote, its execution or rejection, the change to
   *   the MultiSig's signers or signatures required that invalidated it, or the runtime upgrade
   *   that cleared it
   */
  updatedAt: EventIdentifier;
  /**
   * the index, within its block, of the extrinsic that created the proposal
   *
   * @note null for a proposal the middleware seeded from chain storage
   */
  extrinsicIndex: BigNumber | null;
  /**
   * every vote cast on the proposal, oldest first, as {@link MultiSigProposal.votes} returns them
   */
  votes: MultiSigProposalVote[];
  /**
   * why the proposal's execution failed
   *
   * @note null unless `status` is `Failed`, and for a proposal executed before 7.0, whose chain
   *   event carried no error
   */
  failureReason: MultiSigProposalFailureReason | null;
}
