import BigNumber from 'bignumber.js';

import { MultiSigProposalVoteActionEnum } from '~/middleware/types';
import { Account, EventIdentifier, Signer, TxTag } from '~/types';

export enum ProposalStatus {
  /**
   * can no longer be voted on: a change to the MultiSig's signers or signatures required
   *   invalidated it (from 7.0), or a runtime upgrade cleared it
   */
  Invalid = 'Invalid',
  /**
   * open to votes
   */
  Active = 'Active',
  /**
   * still open on chain, but its expiry has passed, so the chain refuses any vote on it
   */
  Expired = 'Expired',
  Successful = 'ExecutionSuccessful',
  Failed = 'ExecutionFailed',
  Rejected = 'Rejected',
}

/**
 * Represents JSON serializable data. Used for cases when the value can take on many types, like args for a MultiSig proposal.
 */
export type AnyJson =
  | string
  | number
  | boolean
  | null
  | undefined
  | AnyJson[]
  | {
      [index: string]: AnyJson;
    };

export interface MultiSigProposalDetails {
  /**
   * The number of approvals this proposal has received
   */
  approvalAmount: BigNumber;
  /**
   * The number of rejections this proposal has received
   */
  rejectionAmount: BigNumber;
  /**
   * The current status of the proposal
   */
  status: ProposalStatus;
  /**
   * An optional time in which this proposal will expire if a decision isn't reached by then
   */
  expiry: Date | null;
  /**
   * Determines if the proposal will automatically be closed once a threshold of reject votes has been reached
   */
  autoClose: boolean;
  /**
   * The tag for the transaction being proposed for the MultiSig to execute
   */
  txTag: TxTag;
  /**
   * The arguments to be passed to the transaction for this proposal
   *
   * Arguments are the chain's JSON encoding of the call (polkadot.js `toJSON()`), which differs from
   *   the middleware's encoding that `multiSig.getHistoricalProposals()` returns:
   *   - the call's own argument names are snake_case, such as `sigs_required`, while fields
   *     nested in them are camelCase, such as `assetId`
   *   - integers are JSON numbers up to 2^53, and `0x` hex above it
   *   - an enum is `{ variant: value }` with a lower camelCase variant, and `{ variant: null }`
   *     when that variant carries no value. An enum none of whose variants carries a value is the
   *     bare variant name
   *   - tickers, memos and other fixed size bytes are `0x` hex, with their padding
   *   - a call inside a batch is `{ callIndex, args }`, where `callIndex` is the call's `0x` hex index
   *
   * @note to read an open proposal's arguments in the middleware's encoding instead, use
   *   `multiSig.getHistoricalProposals({ status: ProposalStatus.Active })`, which has a proposal
   *   once the middleware has indexed the block that created it
   */
  args: AnyJson;
  /**
   * Accounts of signing keys that have already voted on this proposal
   */
  voted: Account[];
}

export enum MultiSigProposalAction {
  Approve = 'approve',
  Reject = 'reject',
}

export type MultiSigProposalVote = EventIdentifier & {
  signer: Signer;
  /**
   * @note null for a vote the middleware seeded from chain storage: from 7.0 the chain keeps that
   *   a signer voted, not which way
   */
  action: MultiSigProposalVoteActionEnum | null;
};
