import { SubmittableExtrinsic } from '@polkadot/api/types';
import { ISubmittableResult } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';

import { handleExtrinsicFailure, isSubsidyManagementTx } from '~/base/utils';
import {
  Context,
  MultiSigProposal,
  PolymeshError,
  PolymeshTransaction,
  PolymeshTransactionBase,
} from '~/internal';
import { ErrorCode, MapTxData, TransactionBroadcastHandle } from '~/types';
import {
  BatchTransactionSpec,
  isResolverFunction,
  MapTxDataWithFees,
  MapTxWithArgs,
  TransactionConstructionData,
  TxDataWithFees,
} from '~/types/internal';
import { MAX_BATCH_SIZE_SUPPORTING_SUBSIDY } from '~/utils/constants';
import { transactionToTxTag, u32ToBigNumber } from '~/utils/conversion';
import { filterEventRecords, mergeReceipts } from '~/utils/internal';

/**
 * Wrapper class for a batch of Polymesh Transactions
 */
export class PolymeshTransactionBatch<
  ReturnValue,
  TransformedReturnValue = ReturnValue,
  Args extends unknown[][] = unknown[][]
> extends PolymeshTransactionBase<ReturnValue, TransformedReturnValue> {
  /**
   * @hidden
   */
  public static override toTransactionSpec<R, A extends unknown[][], T>(
    inputTransaction: PolymeshTransactionBatch<R, T, A>
  ): BatchTransactionSpec<R, A, T> {
    const spec = PolymeshTransactionBase.toTransactionSpec(inputTransaction);
    const { transactionData } = inputTransaction;

    return {
      ...spec,
      transactions: transactionData.map(({ transaction, args, fee, feeMultiplier }) => ({
        transaction,
        args,
        fee,
        feeMultiplier,
      })) as MapTxWithArgs<A>,
    };
  }

  /**
   * @hidden
   *
   * underlying transactions to be batched, together with their arguments and other relevant data
   */
  private transactionData: MapTxDataWithFees<Args>;

  /**
   * @hidden
   */
  constructor(
    transactionSpec: BatchTransactionSpec<ReturnValue, Args, TransformedReturnValue> &
      TransactionConstructionData,
    context: Context
  ) {
    const { transactions, ...rest } = transactionSpec;

    super(rest, context);

    this.transactionData = transactions.map(({ transaction, args, feeMultiplier, fee }) => ({
      tag: transactionToTxTag(transaction),
      args,
      feeMultiplier,
      transaction,
      fee,
    })) as MapTxDataWithFees<Args>;
  }

  /**
   * transactions in the batch with their respective arguments
   */
  get transactions(): MapTxData<Args> {
    return this.transactionData.map(({ tag, args }) => ({
      tag,
      args,
    })) as MapTxData<Args>;
  }

  /**
   * @hidden
   */
  protected composeTx(): SubmittableExtrinsic<'promise', ISubmittableResult> {
    const baseTx = this.getBaseTransaction();

    return this.wrapProposalIfNeeded(baseTx);
  }

  /**
   * @hidden
   *
   * @param start - index of the first transaction to batch. Defaults to the first of all
   * @param end - index after the last transaction to batch. Defaults to the last of all
   */
  protected getBaseTransaction(
    start?: number,
    end?: number
  ): SubmittableExtrinsic<'promise', ISubmittableResult> {
    const {
      context: {
        polymeshApi: {
          tx: { utility },
        },
      },
    } = this;

    return utility.batchAll(
      this.transactionData.slice(start, end).map(({ transaction, args }) => transaction(...args))
    );
  }

  /**
   * @hidden
   */
  public async getProtocolFees(): Promise<BigNumber> {
    const { transactionData, context } = this;

    // read once for all the transactions, since a batch can have thousands with the same tag
    const tags = [...new Set(transactionData.filter(({ fee }) => !fee).map(({ tag }) => tag))];
    const protocolFees = tags.length ? await context.getProtocolFees({ tags }) : [];
    const feeByTag = new Map(protocolFees.map(({ tag, fees }) => [tag, fees]));

    return transactionData.reduce(
      (total, { tag, feeMultiplier = new BigNumber(1), fee }) =>
        total.plus((fee ?? feeByTag.get(tag)!).multipliedBy(feeMultiplier)),
      new BigNumber(0)
    );
  }

  /**
   * @note batch can only be subsidized if -
   *   1. Number of transactions in the batch are not more than 7
   *   2. Every transaction in the batch can be subsidized, and none of them manages subsidies
   *
   * @note a batch proposed to a MultiSig can always be subsidized
   */
  public supportsSubsidy(): boolean {
    return (
      !!this.multiSig ||
      (this.transactionData.length <= MAX_BATCH_SIZE_SUPPORTING_SUBSIDY &&
        !this.getUnsupportedTransactions().length)
    );
  }

  /**
   * @hidden
   *
   * The transactions that keep this batch from being subsidized
   */
  private getUnsupportedTransactions(): TxDataWithFees[] {
    return this.transactionData.filter(
      ({ tag }) => isSubsidyManagementTx(tag) || !this.context.supportsSubsidy({ tag })
    );
  }

  /**
   * @hidden
   *
   * @throws error if
   *   1. Number of transactions in the batch are more than 7
   *   2. Batch contains a transaction that cannot be subsidized
   */
  protected override assertTransactionSupportsSubsidy(): void {
    if (this.supportsSubsidy()) {
      return;
    }

    if (this.transactionData.length > MAX_BATCH_SIZE_SUPPORTING_SUBSIDY) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: `Batch transactions can only be subsidized with a maximum of ${MAX_BATCH_SIZE_SUPPORTING_SUBSIDY} batched calls`,
        data: {
          currentBatchLength: this.transactionData.length,
        },
      });
    }

    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Some of the transactions cannot be run by a subsidized Account',
      data: {
        transactions: this.getUnsupportedTransactions(),
      },
    });
  }

  /**
   * Splits this batch into its individual transactions to be run separately. This is useful if the caller is being subsidized
   *   and the batch can't be. See {@link supportsSubsidy}
   *
   * @note the transactions returned by this method must be run in the same order they appear in the array to guarantee the same behavior. If run out of order,
   *   an error will be thrown. One that was broadcast counts as run once its `watch` has resolved. The result that would be obtained by running the batch is returned by running the last transaction in the array
   *
   * @note if the signing Account is a MultiSig signer, each of the transactions is a separate proposal, to be made with
   *   {@link runAsProposal}. The MultiSig's signers have to approve them in that same order. If one signature is enough,
   *   making a proposal also executes it, and if that fails the transactions after it can't be run
   *
   * @note if `run` times out, the transactions after it can't be run, even if it is included later. Where that
   *   matters, use `broadcast` instead: its `watch` can be called again after a timeout
   *
   * @example
   *
   * ```typescript
   * const createAssetTx = await sdk.assets.createAsset(...);
   *
   * let ticker: string;
   *
   * if (isPolymeshTransactionBatch<Asset>(createAssetTx)) {
   *   const transactions = createAssetTx.splitTransactions();
   *
   *   for (let i = 0; i < length; i += 1) {
   *     const result = await transactions[i].run();
   *
   *     if (isAsset(result)) {
   *       ({ticker} = result)
   *     }
   *   }
   * } else {
   *   ({ ticker } = await createAssetTx.run());
   * }
   *
   * console.log(`New Asset created! Ticker: ${ticker}`);
   * ```
   */
  public splitTransactions(): (
    | PolymeshTransaction<void>
    | PolymeshTransaction<ReturnValue, TransformedReturnValue>
  )[] {
    const { signingAddress, signer, mortality, multiSigOpts, submissionOpts, context } = this;

    const { transactions, resolver, transformer, multiSig, actsAsSigningKey, preRunValidation } =
      PolymeshTransactionBatch.toTransactionSpec(this);

    const receipts: ISubmittableResult[] = [];
    const processedIndexes = new Set<number>();

    return transactions.map(({ transaction, args }, index) => {
      const isLast = index === transactions.length - 1;

      const spec = {
        signer,
        signingAddress,
        transaction,
        args,
        mortality,
        multiSig,
        actsAsSigningKey,
        multiSigOpts,
        submission: submissionOpts,
        // it checks the batch as a whole, so it runs once, before anything is sent
        preRunValidation: index === 0 ? preRunValidation : undefined,
      };

      let newTransaction;

      /*
       * the last transaction's resolver will pass the merged receipt with all events to the batch's original resolver.
       *   Other transactions will just add their receipts to the list to be merged
       */
      if (isLast) {
        newTransaction = new PolymeshTransaction(
          {
            ...spec,
            resolver: (receipt: ISubmittableResult): ReturnValue | Promise<ReturnValue> => {
              if (isResolverFunction(resolver)) {
                return resolver(mergeReceipts([...receipts, receipt], context));
              }

              return resolver;
            },
            transformer,
          },
          context
        );
      } else {
        newTransaction = new PolymeshTransaction(
          {
            ...spec,
            resolver: (receipt: ISubmittableResult): void => {
              processedIndexes.add(index);
              receipts.push(receipt);
            },
          },
          context
        );
      }

      // we throw an error if the transactions aren't being run in order
      const assertInOrder = (): void => {
        if (index > 0 && !processedIndexes.has(index - 1)) {
          throw new PolymeshError({
            code: ErrorCode.General,
            message: 'Transactions resulting from splitting a batch must be run in order',
          });
        }
      };

      const originalRun = newTransaction.run.bind(newTransaction);
      const originalRunAsProposal = newTransaction.runAsProposal.bind(newTransaction);
      const originalBroadcast = newTransaction.broadcast.bind(newTransaction);
      const originalBroadcastAsProposal = newTransaction.broadcastAsProposal.bind(newTransaction);

      newTransaction.run = ((): Promise<TransformedReturnValue> | Promise<void> => {
        assertInOrder();

        return originalRun();
      }) as (() => Promise<TransformedReturnValue>) | (() => Promise<void>);

      newTransaction.broadcast = (async (): Promise<
        TransactionBroadcastHandle<TransformedReturnValue> | TransactionBroadcastHandle<void>
      > => {
        assertInOrder();

        return await originalBroadcast();
      }) as
        | (() => Promise<TransactionBroadcastHandle<TransformedReturnValue>>)
        | (() => Promise<TransactionBroadcastHandle<void>>);

      const splitTransaction = newTransaction;

      /*
       * a proposal doesn't call the resolver, so it is recorded as processed once it is made. Where
       *   one signature is enough, making it also executes it, and that can fail
       */
      const recordProposal = (): void => {
        const { receipt } = splitTransaction;
        const [executed] = receipt
          ? filterEventRecords(receipt, 'multiSig', 'ProposalExecuted', true)
          : [];

        if (!executed?.data[3].isErr) {
          processedIndexes.add(index);
        }
      };

      newTransaction.runAsProposal = async (opts): Promise<MultiSigProposal> => {
        assertInOrder();

        const proposal = await originalRunAsProposal(opts);
        recordProposal();

        return proposal;
      };

      newTransaction.broadcastAsProposal = async (
        opts
      ): Promise<TransactionBroadcastHandle<MultiSigProposal>> => {
        assertInOrder();

        const handle = await originalBroadcastAsProposal(opts);

        return {
          ...handle,
          watch: async (watchOpts): Promise<MultiSigProposal> => {
            const proposal = await handle.watch(watchOpts);
            recordProposal();

            return proposal;
          },
        };
      };

      return newTransaction;
    });
  }

  /**
   * @hidden
   */
  protected override handleExtrinsicSuccess(
    resolve: (value: ISubmittableResult | PromiseLike<ISubmittableResult>) => void,
    reject: (reason?: unknown) => void,
    receipt: ISubmittableResult
  ): void {
    // If one of the transactions in the batch fails, this event gets emitted
    const [failed] = filterEventRecords(receipt, 'utility', 'BatchInterrupted', true);

    if (failed) {
      const {
        data: [, failedData],
      } = failed;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const failedIndex = u32ToBigNumber((failedData as any)[0]).toNumber();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dispatchError = (failedData as any)[1];

      const error = handleExtrinsicFailure(dispatchError, { failedIndex });
      reject(error);
    } else {
      resolve(receipt);
    }
  }
}
