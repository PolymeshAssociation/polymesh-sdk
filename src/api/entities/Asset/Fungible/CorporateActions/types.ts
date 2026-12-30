import BigNumber from 'bignumber.js';

import { CorporateActionsOrderBy } from '~/middleware/types';
import {
  CorporateAction,
  CorporateActionKind,
  CorporateActionTargets,
  EventIdentifier,
  MiddlewarePaginationOptions,
  TaxWithholding,
} from '~/types';

export interface CorporateActionDefaultConfig {
  targets: CorporateActionTargets;
  defaultTaxWithholding: BigNumber;
  taxWithholdings: TaxWithholding[];
}

/**
 * A Corporate Action, with what a list needs to show about it. The entity has its description,
 *   declaration date, targets and tax withholdings
 */
export interface CorporateActionSummary {
  corporateAction: CorporateAction;
  kind: CorporateActionKind;
  /**
   * when the balances that count for the Corporate Action are, or were, taken. Null when it has none
   */
  recordDate: Date | null;
  /**
   * whether it has a Ballot. Read it with `corporateActions.ballots.getOne`, by the ID of the
   *   Corporate Action
   */
  hasBallot: boolean;
  /**
   * whether it has a Dividend Distribution. Read it with `corporateActions.distributions.getOne`, by
   *   the ID of the Corporate Action
   */
  hasDistribution: boolean;
  createdAt: EventIdentifier;
}

export interface CorporateActionsOptions extends MiddlewarePaginationOptions {
  /**
   * only the Corporate Actions of this kind
   */
  kind?: CorporateActionKind;
  /**
   * how to order the results. Defaults to the latest first
   */
  orderBy?: CorporateActionsOrderBy | CorporateActionsOrderBy[];
}
