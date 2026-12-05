import { Scalars } from '~/middleware/types';

export enum ClaimScopeTypeEnum {
  Identity = 'Identity',
  Asset = 'Asset',
  Custom = 'Custom',
}

export type MiddlewareScope = Scalars['JSON']['input'];

export enum SettlementDirectionEnum {
  None = 'None',
  Incoming = 'Incoming',
  Outgoing = 'Outgoing',
}

/**
 * Where the middleware says a MultiSig proposal stands. It is a string column, so the generated
 * types carry no enum for it
 */
export enum MultiSigProposalStatusEnum {
  /**
   * open to votes, unless its `expiresAt` has passed: the chain raises no event when it expires
   */
  Active = 'Active',
  Success = 'Success',
  Failed = 'Failed',
  Rejected = 'Rejected',
  /**
   * invalidated by a change to the MultiSig's signers or signatures required (from 7.0)
   */
  Invalidated = 'Invalidated',
  /**
   * cleared by a runtime upgrade that raised the transaction version
   */
  Deleted = 'Deleted',
}
