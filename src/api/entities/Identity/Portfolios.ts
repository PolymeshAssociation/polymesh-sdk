import BigNumber from 'bignumber.js';

import { getHolderTransactionHistory } from '~/api/entities/common/holderTransactionHistory';
import {
  Context,
  DefaultPortfolio,
  deletePortfolio,
  Identity,
  Namespace,
  NumberedPortfolio,
  PolymeshError,
} from '~/internal';
import {
  ErrorCode,
  HistoricHolderTransaction,
  HolderTransactionHistoryFilters,
  PaginationOptions,
  ProcedureMethod,
  ResultSet,
} from '~/types';
import {
  identityIdToString,
  stringToBytes,
  stringToIdentityId,
  u64ToBigNumber,
} from '~/utils/conversion';
import { createProcedureMethod, requestPaginated } from '~/utils/internal';

/**
 * Handles all Portfolio related functionality on the Identity side
 */
export class Portfolios extends Namespace<Identity> {
  /**
   * @hidden
   */
  constructor(parent: Identity, context: Context) {
    super(parent, context);

    const { did } = parent;

    this.delete = createProcedureMethod(
      {
        getProcedureAndArgs: args => {
          const { portfolio } = args;
          const id = BigNumber.isBigNumber(portfolio) ? portfolio : portfolio.id;

          return [deletePortfolio, { id, did }];
        },
      },
      context
    );
  }

  /**
   * Retrieve all the Portfolios owned by this Identity
   *
   * @returns An array where the first item is always the Default Portfolio, followed by any Numbered Portfolios owned by this Identity
   */
  public async getPortfolios(): Promise<[DefaultPortfolio, ...NumberedPortfolio[]]> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
      parent: { did },
    } = this;

    const identityId = stringToIdentityId(did, context);
    const rawPortfolios = await portfolio.portfolios.entries(identityId);

    const portfolios: [DefaultPortfolio, ...NumberedPortfolio[]] = [
      new DefaultPortfolio({ did }, context),
    ];
    rawPortfolios.forEach(([key]) => {
      portfolios.push(new NumberedPortfolio({ id: u64ToBigNumber(key.args[1]), did }, context));
    });

    return portfolios;
  }

  /**
   * Retrieve all Portfolios custodied by this Identity.
   * This only includes portfolios owned by a different Identity but custodied by this one.
   * To fetch Portfolios owned by this Identity, use {@link getPortfolios}
   *
   * @param paginationOpts - Optional pagination options
   *
   * @returns A ResultSet of portfolios (Default or Numbered) and pagination metadata
   * @note supports pagination
   */
  public async getCustodiedPortfolios(
    paginationOpts?: PaginationOptions
  ): Promise<ResultSet<DefaultPortfolio | NumberedPortfolio>> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { portfolio },
        },
      },
      parent: { did: custodianDid },
    } = this;

    const custodian = stringToIdentityId(custodianDid, context);
    const { entries: portfolioEntries, lastKey: next } = await requestPaginated(
      portfolio.portfoliosInCustody,
      {
        arg: custodian,
        paginationOpts,
      }
    );

    const data = portfolioEntries.map(([{ args }]) => {
      const { did: ownerDid, kind } = args[1];

      const did = identityIdToString(ownerDid);

      if (kind.isDefault) {
        return new DefaultPortfolio({ did }, context);
      }

      const id = u64ToBigNumber(kind.asUser);

      return new NumberedPortfolio({ did, id }, context);
    });

    return {
      data,
      next,
    };
  }

  /**
   * Retrieve the Default Portfolio for this Identity
   *
   * @returns Promise that resolves to the Default Portfolio
   */
  public async getPortfolio(): Promise<DefaultPortfolio>;

  /**
   * Retrieve a Numbered Portfolio by its ID
   *
   * @param args.portfolioId - ID of the Portfolio to retrieve
   * @returns Promise that resolves to the requested Numbered Portfolio
   */
  public async getPortfolio(args: { portfolioId: BigNumber }): Promise<NumberedPortfolio>;

  // eslint-disable-next-line require-jsdoc
  public async getPortfolio(args?: {
    portfolioId: BigNumber;
  }): Promise<DefaultPortfolio | NumberedPortfolio> {
    const {
      context,
      parent: { did },
    } = this;

    const portfolioId = args?.portfolioId;

    if (!portfolioId) {
      return new DefaultPortfolio({ did }, context);
    }

    const numberedPortfolio = new NumberedPortfolio({ id: portfolioId, did }, context);
    const exists = await numberedPortfolio.exists();

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: "The Portfolio doesn't exist",
      });
    }

    return numberedPortfolio;
  }

  /**
   * Retrieve a Numbered Portfolio by its name
   *
   * @param args.name - Name of the Portfolio to fetch
   * @returns Promise that resolves to the Portfolio with the given name
   * @throws if no Portfolio exists with the given name
   */
  public async getPortfolioByName(args: { name: string }): Promise<NumberedPortfolio> {
    const {
      context,
      context: {
        polymeshApi: {
          query: {
            portfolio: { nameToNumber },
          },
        },
      },
      parent: { did },
    } = this;

    const rawDid = stringToIdentityId(did, context);
    const rawName = stringToBytes(args.name, context);

    const rawId = await nameToNumber(rawDid, rawName);

    if (rawId.isNone) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: `No Portfolio exists with the name '${args.name}'`,
      });
    }

    const portfolioId = u64ToBigNumber(rawId.unwrap());
    return new NumberedPortfolio({ id: portfolioId, did }, context);
  }

  /**
   * Delete a Portfolio by ID
   *
   * @note The calling Identity must be the custodian of the Portfolio
   *
   * @param args.portfolio - Portfolio instance or portfolio ID to delete
   */
  public delete: ProcedureMethod<{ portfolio: BigNumber | NumberedPortfolio }, void>;

  /**
   * Retrieve the transfers of assets from or to any holder of this Identity, newest first by
   *   default: its portfolios and, from Polymesh 8.0, its Accounts. Every transfer is one row: the
   *   legs of settlements (which carry their `instructionId`), the transfers no instruction made,
   *   such as a movement between two of its holders, and the issuances and redemptions of Assets. A
   *   row is dated by its own event and holds a fungible Asset or an NFT collection, which `asset`
   *   tells apart
   *
   * @param filters.signer - only the transfers whose event was emitted by an extrinsic this
   *   Account signed. A transfer no extrinsic made, such as one the scheduler executed, never
   *   matches, and for a settlement that is executed when its last affirmation is received only
   *   the Account of that last affirmation matches. It does not select the Account as a holder
   * @param filters.ticker - ticker involved in the transaction
   * @param filters.assetId - Asset ID to filter by (overrides ticker if both provided)
   * @param filters.size - page size
   * @param filters.start - page offset
   * @param filters.orderBy - how to order the rows, `AssetTransactionsOrderBy.IdDesc` (newest
   *   first) by default. `id` is the block and the index of the event in it, so it is chain order
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note to read settlements with their outcome, including failed, rejected and unexecuted
   *   Instructions, the other legs of an Instruction and its off-chain legs, use
   *   `settlements.getHistoricalInstructions` with this Identity as its `identity` filter
   */
  public getTransactionHistory(
    filters: HolderTransactionHistoryFilters = {}
  ): Promise<ResultSet<HistoricHolderTransaction>> {
    const {
      context,
      parent: { did: identityId },
    } = this;

    const { signer, ...opts } = filters;

    return getHolderTransactionHistory(context, { identityId, signer }, opts);
  }
}
