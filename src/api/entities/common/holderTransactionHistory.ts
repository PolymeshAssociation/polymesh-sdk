import BigNumber from 'bignumber.js';

import { Context } from '~/internal';
import { AssetTransactionFilters, assetTransactionQuery } from '~/middleware/queries/assets';
import { AssetTransactionsOrderBy, Query } from '~/middleware/types';
import { HistoricHolderTransaction, MiddlewarePaginationOptions, ResultSet } from '~/types';
import { Ensured } from '~/types/utils';
import { middlewareAssetTransactionToHistoricHolderTransaction } from '~/utils/conversion';
import { calculateNextKey, getAssetIdForMiddleware } from '~/utils/internal';

/**
 * @hidden
 *
 * The options the history of a holder's transactions is read with
 */
export type HolderTransactionHistoryOptions = MiddlewarePaginationOptions & {
  ticker?: string;
  assetId?: string;
  orderBy?: AssetTransactionsOrderBy | AssetTransactionsOrderBy[];
};

/**
 * @hidden
 *
 * Read one page of the transactions of a holder, newest first unless the caller orders them
 *   otherwise. `assetId` wins over `ticker` when it is not empty
 */
export async function getHolderTransactionHistory(
  context: Context,
  filters: Pick<AssetTransactionFilters, 'holder' | 'identityId' | 'signer'>,
  opts: HolderTransactionHistoryOptions = {}
): Promise<ResultSet<HistoricHolderTransaction>> {
  const { size, start, ticker, assetId, orderBy = AssetTransactionsOrderBy.IdDesc } = opts;

  const assetIdValue = assetId || ticker;
  const middlewareAssetId = assetIdValue
    ? await getAssetIdForMiddleware(assetIdValue, context)
    : undefined;

  const {
    data: {
      assetTransactions: { nodes, totalCount },
    },
  } = await context.queryMiddleware<Ensured<Query, 'assetTransactions'>>(
    assetTransactionQuery({ ...filters, assetId: middlewareAssetId }, size, start, orderBy)
  );

  const data = nodes.map(node =>
    middlewareAssetTransactionToHistoricHolderTransaction(node, context)
  );
  const count = new BigNumber(totalCount);

  return {
    data,
    next: calculateNextKey(count, data.length, start),
    count,
  };
}
