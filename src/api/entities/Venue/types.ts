import BigNumber from 'bignumber.js';

import { Account, Identity, Venue } from '~/internal';
import { InstructionStatusEnum } from '~/middleware/types';
import {
  EventIdentifier,
  InstructionAffirmation,
  InstructionDetails,
  InstructionFailureReason,
  Leg,
  MediatorAffirmation,
} from '~/types';

export enum VenueType {
  /**
   * Default type
   */
  Other = 'Other',
  /**
   * Primary issuance
   */
  Distribution = 'Distribution',
  /**
   * Offering/Fundraise
   */
  Sto = 'Sto',
  Exchange = 'Exchange',
}

export interface VenueDetails {
  type: VenueType;
  owner: Identity;
  description: string;
}

/**
 * What a list of Venues needs to show about each of them
 */
export interface VenueSummary extends VenueDetails {
  venue: Venue;
  /**
   * Accounts allowed to sign receipts for the off-chain legs of the Venue's Instructions
   */
  allowedSigners: Account[];
  /**
   * how many Instructions have been created in the Venue, whatever became of them
   */
  instructionCount: BigNumber;
  /**
   * when and where the Venue was created
   */
  createdAt: EventIdentifier;
}

export type HistoricInstruction = Omit<InstructionDetails, 'status' | 'venue'> & {
  id: BigNumber;
  status: InstructionStatusEnum;
  venueId?: BigNumber | undefined;
  blockNumber: BigNumber;
  blockHash: string;
  legs: Leg[];
  /**
   * The Identities on the legs, and any other that claimed an off-chain receipt. Mediators are not
   *   included
   */
  parties: Identity[];
  /**
   * The affirmation of each portfolio and Account on the legs, and of each claimed off-chain
   *   receipt, as `instruction.getAffirmations` gives them
   */
  affirmations: InstructionAffirmation[];
  mediators: MediatorAffirmation[];
  /**
   * Why the last execution that failed did so. It is kept if the Instruction is later executed or
   *   rejected. `null` if none failed, or if the chain gave no reason
   */
  failureReason: InstructionFailureReason | null;
};
