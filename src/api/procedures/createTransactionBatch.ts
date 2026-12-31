/* eslint-disable require-await */
import { SubmittableExtrinsic } from '@polkadot/api/types';
import { ISubmittableResult } from '@polkadot/types/types';
import { identity } from 'lodash';

import { isNoIdentityTx } from '~/base/utils';
import {
  Context,
  PolymeshError,
  PolymeshTransaction,
  PolymeshTransactionBase,
  PolymeshTransactionBatch,
  Procedure,
} from '~/internal';
import { CreateTransactionBatchParams, ErrorCode, TxTag, TxTags } from '~/types';
import {
  BaseTransactionSpec,
  BatchTransactionSpec,
  isResolverFunction,
  PreRunValidation,
  ProcedureAuthorization,
  ResolverFunction,
  TransactionSpec,
  TxWithArgs,
} from '~/types/internal';
import { isPolymeshTransaction } from '~/utils';
import { stringToAssetId, transactionToTxTag } from '~/utils/conversion';
import { sliceBatchReceipt } from '~/utils/internal';

export interface Storage {
  processedTransactions: TxWithArgs[];
  tags: TxTag[];
  resolvers: ResolverFunction<unknown>[];
  preRunValidations: (PreRunValidation | undefined)[];
  expiry?: Date | undefined;
}

/**
 * @hidden
 *
 * The batch is a single proposal, so it lapses as soon as any of the transactions in it would have
 */
const getEarliestExpiry = (transactions: readonly PolymeshTransactionBase[]): Date | undefined => {
  const expiries = transactions.flatMap(
    transaction =>
      PolymeshTransactionBase.toTransactionSpec(transaction).multiSigOpts!.expiry?.getTime() ?? []
  );

  return expiries.length ? new Date(Math.min(...expiries)) : undefined;
};

/**
 * @hidden
 *
 * Every Asset creation is prepared with the ID of the next Asset, so all those in a batch have the same one.
 *   Only the first Asset gets it, and steps that name it act on that Asset, whichever creation they came with
 *
 * @throws if a step after the second creation names that ID
 */
export async function assertStepsNameTheirOwnAsset(
  { processedTransactions, tags }: Storage,
  context: Context
): Promise<void> {
  const [, secondCreation] = tags.flatMap((tag, index) =>
    tag === TxTags.asset.CreateAsset || tag === TxTags.asset.CreateAssetWithCustomType ? index : []
  );

  if (secondCreation === undefined) {
    return;
  }

  const actingAccount = await context.getActingAccount();
  const assetId = await actingAccount.getNextAssetId();
  const rawAssetId = stringToAssetId(assetId, context).toString();

  const namesFirstAsset = processedTransactions
    .slice(secondCreation + 1)
    .some(({ args }) => args?.some(arg => String(arg) === rawAssetId));

  if (namesFirstAsset) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'Steps after the second Asset creation in a batch cannot use the ID the new Assets were prepared with, because it belongs to the first. Put steps for the first Asset before the second creation, and create any other Asset that needs steps, such as an initial supply or a ticker, separately',
    });
  }
}

/**
 * @hidden
 *
 * The chain takes the POLYX from the fallback Account of whoever signs, but the call names the Account it
 *   goes to, which is the one it was prepared for
 *
 * @throws if the batch would send the POLYX recovered for its own Account to another one
 */
async function assertRecoversOwnPolyx(
  { processedTransactions, tags }: Storage,
  context: Context
): Promise<void> {
  const recoveries = processedTransactions.filter(
    (_, index) => tags[index] === TxTags.revive.DispatchAsFallbackAccount
  );

  if (!recoveries.length) {
    return;
  }

  const { address } = await context.getActingAccount();

  const isForAnother = recoveries.some(({ args }) => {
    const [transferAll] = args as [SubmittableExtrinsic<'promise'>];
    const [destination] = transferAll.args;

    return destination!.toString() !== address;
  });

  if (isForAnother) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'The recovery of POLYX sent to an EVM address must be prepared for the same Account as the batch it is in',
      data: { address },
    });
  }
}

/**
 * @hidden
 *
 * A transaction is checked against the Account it was prepared to act as (a MultiSig, or its
 *   signer's own), so it can't be batched to run as the other
 */
function assertActsAsSameAccount(
  { actsAsSigningKey }: Pick<BaseTransactionSpec<unknown>, 'actsAsSigningKey'>,
  batchActsAsSigningKey: boolean
): void {
  if (!!actsAsSigningKey !== batchActsAsSigningKey) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'The `actAsSigningKey` option must be the same for a batch and for every transaction in it',
    });
  }
}

/**
 * @hidden
 */
export async function prepareCreateTransactionBatch<ReturnValues extends unknown[]>(
  this: Procedure<CreateTransactionBatchParams<ReturnValues>, ReturnValues, Storage>
): Promise<BatchTransactionSpec<ReturnValues, unknown[][]>> {
  const {
    processedTransactions: transactions,
    resolvers,
    preRunValidations,
    expiry,
  } = this.storage;

  await assertStepsNameTheirOwnAsset(this.storage, this.context);
  await assertRecoversOwnPolyx(this.storage, this.context);

  // Combine all preRunValidation functions into one
  const combinedPreRunValidation = preRunValidations.some(v => v !== undefined)
    ? async (args: Parameters<PreRunValidation>[0]): Promise<void> => {
        await Promise.all(
          preRunValidations.map(validation => {
            if (validation) {
              return validation(args);
            }
            return Promise.resolve();
          })
        );
      }
    : undefined;

  return {
    transactions,
    resolver: receipt =>
      Promise.all(resolvers.map(resolver => resolver(receipt))) as Promise<ReturnValues>,
    preRunValidation: combinedPreRunValidation,
    ...(expiry && { multiSigOpts: { expiry } }),
  };
}

/**
 * @hidden
 */
export function getAuthorization<ReturnValues extends unknown[]>(
  this: Procedure<CreateTransactionBatchParams<ReturnValues>, ReturnValues, Storage>
): ProcedureAuthorization {
  const {
    storage: { tags },
  } = this;

  /*
   * `utility.batchAll` is not permission checked as the outer call - each batched call is
   * dispatched under its own metadata and checked individually, so only the inner tags matter.
   * Those that need no Identity ask for no permission, in a batch as on their own
   */
  const transactions = tags.filter(tag => !isNoIdentityTx(tag));

  // `true` and not an empty list, which would still require an Identity
  return { permissions: transactions.length ? { transactions } : true };
}

/**
 * @hidden
 */
export function prepareStorage<ReturnValues extends unknown[]>(
  this: Procedure<CreateTransactionBatchParams<ReturnValues>, ReturnValues, Storage>,
  args: CreateTransactionBatchParams<ReturnValues>
): Storage {
  const { transactions: inputTransactions } = args;
  const { actsAsSigningKey } = this.context;

  const resolvers: ResolverFunction<unknown>[] = [];
  const transactions: TxWithArgs[] = [];
  const tags: TxTag[] = [];
  const preRunValidations: (PreRunValidation | undefined)[] = [];
  const expiry = getEarliestExpiry(
    inputTransactions as unknown as readonly PolymeshTransactionBase[]
  );

  /*
   * We extract each transaction spec and build an array of all transactions (with args and fees), resolvers and transformers,
   *   to create a new batch spec that contains everything. We use the resolvers and transformers to
   *   create one big resolver that returns an array of the transformed results of each transaction
   *
   * We also get the tags of all transactions to check for permissions. This is necessary even though permissions were checked when
   *   building the individual transactions, since the specs don't carry what each one asked for
   */

  const [firstTx] = inputTransactions;

  if (inputTransactions.length === 1 && isPolymeshTransaction(firstTx)) {
    const spec = PolymeshTransaction.toTransactionSpec(firstTx);
    assertActsAsSameAccount(spec, actsAsSigningKey);

    const { transaction: tx, args: txArgs, fee, feeMultiplier, preRunValidation } = spec;

    transactions.push({
      transaction: tx,
      args: txArgs,
      fee,
      feeMultiplier,
    });

    tags.push(transactionToTxTag(tx));
    preRunValidations.push(preRunValidation);

    const { transformer = identity, resolver } = spec;

    resolvers.push(async (receipt: ISubmittableResult) => {
      let value;

      if (isResolverFunction(resolver)) {
        value = resolver(receipt);
      } else {
        value = resolver;
      }

      return transformer(value);
    });

    return {
      processedTransactions: transactions,
      resolvers,
      tags,
      preRunValidations,
      expiry,
    };
  }

  for (const transaction of inputTransactions) {
    let spec: TransactionSpec<unknown, unknown[]> | BatchTransactionSpec<unknown, unknown[][]>;

    const startIndex = transactions.length;

    if (isPolymeshTransaction(transaction)) {
      spec = PolymeshTransaction.toTransactionSpec(transaction);
      const { transaction: tx, args: txArgs, fee, feeMultiplier, preRunValidation } = spec;

      transactions.push({
        transaction: tx,
        args: txArgs,
        fee,
        feeMultiplier,
      });

      tags.push(transactionToTxTag(tx));
      preRunValidations.push(preRunValidation);
    } else {
      spec = PolymeshTransactionBatch.toTransactionSpec(transaction);
      const { transactions: batchTransactions, preRunValidation } = spec;

      for (const { transaction: tx, args: txArgs, fee, feeMultiplier } of batchTransactions) {
        transactions.push({
          transaction: tx,
          args: txArgs,
          fee,
          feeMultiplier,
        });

        tags.push(transactionToTxTag(tx));
      }

      preRunValidations.push(preRunValidation);
    }

    assertActsAsSameAccount(spec, actsAsSigningKey);

    const { transformer = identity, resolver } = spec;

    const endIndex = transactions.length;

    /*
     * We pass the subset of events to the resolver that only correspond to the
     * transactions added in this iteration, and pass the result through the transformer, if any
     */
    resolvers.push(async (receipt: ISubmittableResult) => {
      let value;

      if (isResolverFunction(resolver)) {
        value = resolver(sliceBatchReceipt(receipt, startIndex, endIndex));
      } else {
        value = resolver;
      }

      return transformer(value);
    });
  }

  return {
    processedTransactions: transactions,
    resolvers,
    tags,
    preRunValidations,
    expiry,
  };
}

/**
 * @hidden
 */
export const createTransactionBatch = <ReturnValues extends unknown[]>(): Procedure<
  CreateTransactionBatchParams<ReturnValues>,
  ReturnValues,
  Storage
> =>
  new Procedure<CreateTransactionBatchParams<ReturnValues>, ReturnValues, Storage>(
    prepareCreateTransactionBatch,
    getAuthorization,
    prepareStorage
  );
