import BigNumber from 'bignumber.js';

import { Context } from '~/internal';
import { AssetTransactionFilters, assetTransactionQuery } from '~/middleware/queries/assets';
import { AssetTransactionsOrderBy, Query } from '~/middleware/types';
import { HistoricHolderTransaction, HolderTransactionHistoryOptions, ResultSet } from '~/types';
import { Ensured } from '~/types/utils';
import { middlewareAssetTransactionToHistoricHolderTransaction } from '~/utils/conversion';
import { calculateNextKey, getAssetIdForMiddleware } from '~/utils/internal';

/**
 * @hidden
 *
 * Read one page of the transactions of a holder, newest first unless the caller orders them
 *   otherwise, optionally of one Asset or kind of Asset, internal or not, made by an instruction or
 *   not, one way only, and of some kinds of event. `assetId` wins over `ticker` when it is not empty
 */
export async function getHolderTransactionHistory(
  context: Context,
  filters: Pick<AssetTransactionFilters, 'holder' | 'identityId' | 'signer'>,
  opts: HolderTransactionHistoryOptions = {}
): Promise<ResultSet<HistoricHolderTransaction>> {
  const {
    size,
    start,
    ticker,
    assetId,
    nonFungible,
    isInternalTransfer,
    hasInstruction,
    direction,
    eventIds,
    orderBy = AssetTransactionsOrderBy.IdDesc,
  } = opts;

  const assetIdValue = assetId || ticker;
  const middlewareAssetId = assetIdValue
    ? await getAssetIdForMiddleware(assetIdValue, context)
    : undefined;

  const {
    data: {
      assetTransactions: { nodes, totalCount },
    },
  } = await context.queryMiddleware<Ensured<Query, 'assetTransactions'>>(
    assetTransactionQuery(
      {
        ...filters,
        assetId: middlewareAssetId,
        nonFungible,
        isInternalTransfer,
        hasInstruction,
        direction,
        eventIds,
      },
      size,
      start,
      orderBy
    )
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
