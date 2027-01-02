import {
  assertStepsNameTheirOwnAsset,
  prepareStorage,
  Storage,
} from '~/api/procedures/createTransactionBatch';
import { Context, PolymeshError, Procedure } from '~/internal';
import { CreateTransactionBatchParams, ErrorCode, ProcedureOpts, TransactionArray } from '~/types';
import { BatchTransactionSpec } from '~/types/internal';
import { isPolymeshTransaction } from '~/utils';

/**
 * @hidden
 *
 * All the transactions as one batch, which is only measured and never run. Preparing it as a Procedure
 *   gives it the signer, the MultiSig and the list of calls that the batches will have
 */
async function prepareMeasuredBatch(
  this: Procedure<CreateTransactionBatchParams<unknown[]>, unknown[], Storage>
): Promise<BatchTransactionSpec<unknown[], unknown[][]>> {
  const { processedTransactions: transactions, expiry } = this.storage;

  // it can't be left for when each group is batched, as the creations it compares can be in different groups
  await assertStepsNameTheirOwnAsset(this.storage, this.context);

  return {
    transactions,
    resolver: [],
    ...(expiry && { multiSigOpts: { expiry } }),
  };
}

/**
 * @hidden
 */
export async function splitForBatching<ReturnValues extends readonly [...unknown[]]>(
  args: CreateTransactionBatchParams<ReturnValues>,
  context: Context,
  opts?: Pick<ProcedureOpts, 'signingAccount' | 'actAsSigningKey'>
): Promise<TransactionArray<ReturnValues[number][]>[]> {
  const transactions: TransactionArray<ReturnValues[number][]> = [...args.transactions];

  const measuredBatch = await new Procedure<
    CreateTransactionBatchParams<unknown[]>,
    unknown[],
    Storage
  >(prepareMeasuredBatch, { permissions: true }, prepareStorage).prepare(
    { args: { transactions } },
    context,
    opts
  );

  // a batch in the list takes the place of all of its transactions
  const offsets = [0];

  transactions.forEach((transaction, index) => {
    const size = isPolymeshTransaction(transaction) ? 1 : transaction.transactions.length;

    offsets.push(offsets[index]! + size);
  });

  const groups: TransactionArray<ReturnValues[number][]>[] = [];
  let start = 0;

  while (start < transactions.length) {
    // where a group starts depends on where the last one ends
    const count = await measuredBatch.getFittingCount(offsets.slice(start)); // NOSONAR

    if (!count) {
      const transaction = transactions[start]!;

      throw new PolymeshError({
        code: ErrorCode.LimitExceeded,
        message: 'One of the transactions is too large to run, even by itself',
        data: {
          index: start,
          tags: isPolymeshTransaction(transaction)
            ? [transaction.tag]
            : transaction.transactions.map(({ tag }) => tag),
        },
      });
    }

    groups.push(transactions.slice(start, start + count));
    start += count;
  }

  return groups;
}
