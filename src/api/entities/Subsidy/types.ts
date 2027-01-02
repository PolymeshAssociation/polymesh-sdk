import BigNumber from 'bignumber.js';

import { Account, Subsidy } from '~/internal';
import { EventIdentifier } from '~/types';

export interface SubsidyData {
  /**
   * Account whose transactions are being paid for
   */
  beneficiary: Account;
  /**
   * Account that is paying for the transactions
   */
  subsidizer: Account;
  /**
   * amount of POLYX to be subsidized. This can be increased/decreased later on
   */
  allowance: BigNumber;
}

export interface SubsidyWithAllowance {
  subsidy: Subsidy;
  allowance: BigNumber;
}

/**
 * What a list of Subsidies needs to show about each of them
 */
export interface SubsidySummary extends SubsidyWithAllowance {
  /**
   * false while the beneficiary has not accepted the offer
   */
  isAccepted: boolean;
  /**
   * the allowance of a further offer the subsidizer made while this Subsidy is in force, which
   *   replaces `allowance` if the beneficiary accepts it. Null if there is none
   */
  pendingAllowance: BigNumber | null;
  /**
   * POLYX the subsidizer has paid, counted from Polymesh 8.0, which was the first to record it. Null
   *   for an older Subsidy that has paid nothing since
   */
  totalPaid: BigNumber | null;
  /**
   * when and where the Subsidy was offered
   */
  createdAt: EventIdentifier;
}
