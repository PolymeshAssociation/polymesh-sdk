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
   * POLYX the subsidizer has paid so far, or null for a Subsidy from before Polymesh 8.0, which did
   *   not record it
   */
  totalPaid: BigNumber | null;
  /**
   * when and where the Subsidy was offered
   */
  createdAt: EventIdentifier;
}
