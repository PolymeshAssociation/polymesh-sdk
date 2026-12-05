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
