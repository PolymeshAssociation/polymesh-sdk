import BigNumber from 'bignumber.js';

import { Account, Namespace, Subsidy } from '~/internal';
import { subsidiesQuery } from '~/middleware/queries/subsidies';
import { Query, SubsidiesOrderBy } from '~/middleware/types';
import {
  MiddlewarePaginationOptions,
  ResultSet,
  SubCallback,
  SubsidySummary,
  SubsidyWithAllowance,
  UnsubCallback,
} from '~/types';
import { Ensured } from '~/types/utils';
import {
  accountIdToString,
  balanceToBigNumber,
  middlewareSubsidyToSubsidySummary,
  stringToAccountId,
} from '~/utils/conversion';
import { calculateNextKey } from '~/utils/internal';

/**
 * Handles all Account Subsidies related functionality
 */
export class Subsidies extends Namespace<Account> {
  /**
   * Get the list of Subsidy relationship along with their subsidized amount for which this Account is the subsidizer
   */
  public async getBeneficiaries(): Promise<SubsidyWithAllowance[]> {
    const {
      context: {
        polymeshApi: {
          query: {
            relayer: { subsidies },
          },
        },
      },
      context,
      parent: { address: subsidizer },
    } = this;

    const rawSubsidizer = stringToAccountId(subsidizer, context);

    const entries = await subsidies.entries();

    return entries.reduce<SubsidyWithAllowance[]>(
      (
        result,
        [
          {
            args: [rawBeneficiary],
          },
          rawSubsidy,
        ]
      ) => {
        const { payingKey, remaining } = rawSubsidy.unwrap();

        if (rawSubsidizer.eq(payingKey)) {
          const beneficiary = accountIdToString(rawBeneficiary);
          const subsidy = new Subsidy({ beneficiary, subsidizer }, context);
          const allowance = balanceToBigNumber(remaining);

          return [...result, { subsidy, allowance }];
        }

        return result;
      },
      []
    );
  }

  /**
   * Retrieve a page of the Subsidies this Account pays for or has offered, with what a list needs to
   *   show about each, newest first by default
   *
   * @param opts.isAccepted - only those the beneficiary has accepted, or only those with an offer
   *   still to be accepted. A Subsidy in force with a further offer (`pendingAllowance`) is in both.
   *   Everything if not passed
   * @param opts.orderBy - order of the results
   * @param opts.size - page size
   * @param opts.start - page offset
   *
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async getBeneficiarySummaries(
    opts: MiddlewarePaginationOptions & {
      isAccepted?: boolean;
      orderBy?: SubsidiesOrderBy | SubsidiesOrderBy[];
    } = {}
  ): Promise<ResultSet<SubsidySummary>> {
    const {
      context,
      parent: { address },
    } = this;
    const { isAccepted, size, start, orderBy } = opts;

    const {
      data: {
        subsidies: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'subsidies'>>(
      subsidiesQuery({ payingAccountId: address, isAccepted }, size, start, orderBy)
    );

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map(node => middlewareSubsidyToSubsidySummary(node, context)),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Get the Subsidy relationship along with the subsidized amount for this Account is the beneficiary.
   *
   * @returns the Subsidy relationship, or null if this Account isn't being subsidized
   */
  public getSubsidizer(): Promise<SubsidyWithAllowance | null>;

  /**
   * Get the Subsidy relationship along with the subsidized amount for this Account is the beneficiary.
   *
   * @param callback - Callback function that can be used to listen for changes to the subsidy relationship
   *
   * @note can be subscribed to, if connected to node using a web socket
   * @returns the Subsidy relationship, or null if this Account isn't being subsidized
   */
  public getSubsidizer(callback: SubCallback<SubsidyWithAllowance | null>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public getSubsidizer(
    callback?: SubCallback<SubsidyWithAllowance | null>
  ): Promise<SubsidyWithAllowance | null | UnsubCallback> {
    const {
      context,
      parent: { address },
    } = this;

    if (callback) {
      context.assertSupportsSubscription();
      return context.accountSubsidy(address, callback);
    }

    return context.accountSubsidy(address);
  }

  /**
   * Get pending subsidies (for which this Account is the beneficiary) that have been authorised but not yet accepted.
   */
  public getPendingSubsidies(): Promise<SubsidyWithAllowance[]> {
    const {
      context,
      parent: { address },
    } = this;

    return context.getPendingSubsidies(address);
  }
}
