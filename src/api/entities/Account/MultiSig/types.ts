import BigNumber from 'bignumber.js';

import { Account, MultiSig, MultiSigProposal } from '~/internal';
import { AnyJson, EventIdentifier, MultiSigProposalVote, ProposalStatus, TxTag } from '~/types';

export interface MultiSigDetails {
  signers: Account[];
  requiredSignatures: BigNumber;
}

export interface MultiSigSigners {
  signerFor: MultiSig;
  signers: Account[];
  isAdmin: boolean;
  isPayer: boolean;
}

export interface HistoricalMultiSigProposal {
  proposal: MultiSigProposal;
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
   * the event that last changed the proposal: a vote, its execution, or its closing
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
}
