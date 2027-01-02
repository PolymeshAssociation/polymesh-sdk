import { SubmittableExtrinsic } from '@polkadot/api/types';
import { Hash } from '@polkadot/types/interfaces';
import { AnyJson, ISubmittableResult } from '@polkadot/types/types';
import { compactToU8a, isHex, u8aConcat } from '@polkadot/util';
import { HexString } from '@polkadot/util/types';
import BigNumber from 'bignumber.js';

import { ethTransactKeccakMatcher } from '~/base/ethTransaction';
import {
  buildScanTimeoutError,
  buildUnreadableOutcomeError,
  describeScanTimeout,
  extrinsicHashMatcher,
  ExtrinsicMatcher,
  findTxWithMiddleware,
  getExtrinsicFailure,
  pollForTransactionFinalization,
  ScanProgress,
  subscribeForTransactionFinalization,
  TransactionInclusionInfo,
} from '~/base/utils';
import { Account, Context, MultiSigProposal, PolymeshError, transferPolyx } from '~/internal';
import { eventsByArgs } from '~/middleware/queries/events';
import { extrinsicByHash, feesByExtrinsic } from '~/middleware/queries/extrinsics';
import { EventIdEnum, EventsOrderBy, ModuleIdEnum, Query } from '~/middleware/types';
import {
  ErrorCode,
  EventIdentifier,
  ExtrinsicDataWithFees,
  MiddlewareMetadata,
  MiddlewarePaginationOptions,
  NetworkProperties,
  ProcedureMethod,
  ProtocolFees,
  SubCallback,
  SubmissionDetails,
  SubmissionOpts,
  TransactionArgument,
  TransactionInclusion,
  TransactionPayloadInput,
  TransferPolyxParams,
  TxTag,
  UnsubCallback,
} from '~/types';
import { Ensured } from '~/types/utils';
import { isFullOfflinePayload, isRawPayload } from '~/utils';
import { TREASURY_MODULE_ADDRESS } from '~/utils/constants';
import {
  accountIdToString,
  balanceToBigNumber,
  extrinsicIdentifierToTxTag,
  hashToString,
  middlewareDateToDate,
  middlewareEventToEventIdentifier,
  moduleAddressToString,
  textToString,
  transactionHexToTxTag,
  u32ToBigNumber,
  u64ToBigNumber,
} from '~/utils/conversion';
import {
  createProcedureMethod,
  filterEventRecords,
  MAX_TIMER_DELAY,
  optionize,
  withTimeout,
} from '~/utils/internal';

/**
 * @hidden
 *
 * How long the middleware has to say where a transaction is before the chain is searched as well, in
 *   milliseconds
 */
const MIDDLEWARE_HEAD_START = 1000;

/**
 * @hidden
 *
 * Translate a failure to submit an already signed transaction. No signer is involved at this point,
 *   so this is never a refusal by the user. The original error is kept in `data`, along with the
 *   node's RPC code, so callers can tell refusals apart without parsing the message
 */
const toSubmissionError = (err: unknown): PolymeshError =>
  new PolymeshError({
    code: ErrorCode.UnexpectedError,
    message: err instanceof Error ? err.message : String(err),
    data: { error: err, rpcCode: (err as { code?: unknown } | undefined)?.code },
  });

/**
 * @hidden
 *
 * How long a timed out submission waits for the block read it started alongside, so the error can
 *   say which block to resume tracking from
 */
const STARTING_BLOCK_GRACE = 1000;

/**
 * @hidden
 */
const buildBroadcastTimeoutError = (data: Record<string, unknown>): PolymeshError =>
  new PolymeshError({
    code: ErrorCode.TransactionTimeout,
    message:
      'The transaction was not broadcast within the allotted time. It was not cancelled — whether it ends up being submitted is unknown, so check before submitting again, or the same transaction may be submitted twice',
    data,
  });

/**
 * @hidden
 */
const buildWatchTimeoutError = (
  data: Record<string, unknown>,
  progress: ScanProgress = {}
): PolymeshError =>
  buildScanTimeoutError(
    'The transaction was broadcast but was not found in a finalized block within the allotted time. It has not been cancelled and may still be included — it can be tracked by hash with `network.watchTransaction`',
    progress,
    data
  );

/**
 * @hidden
 *
 * Read the MultiSig proposal a transaction created, if it created one
 */
const receiptToProposal = (
  receipt: ISubmittableResult,
  context: Context
): { proposal?: MultiSigProposal } => {
  const [proposalAdded] = filterEventRecords(receipt, 'multiSig', 'ProposalAdded', true);

  if (!proposalAdded) {
    return {};
  }

  const [, multiSig, id] = proposalAdded.data;

  return {
    proposal: new MultiSigProposal(
      { multiSigAddress: accountIdToString(multiSig), id: u64ToBigNumber(id) },
      context
    ),
  };
};

/**
 * @hidden
 *
 * What went wrong with a transaction in the block a receipt is for
 *
 * This is checked again when that block is final, since the node may not have returned the block's
 *   events before. If it does not return them then either, the outcome is not known, and must not be
 *   taken for a success
 */
const getReceiptFailure = (
  receipt: ISubmittableResult,
  transactionHash: string
): PolymeshError | undefined => {
  if (receipt.isFinalized && receipt.internalError) {
    return buildUnreadableOutcomeError({
      error: receipt.internalError,
      transactionHash,
      blockHash: hashToString(receipt.status.asFinalized),
    });
  }

  /*
   * if the extrinsic failed due to an on-chain error, we should handle it in a special
   *   way. This also catches `revive.EthExtrinsicRevert`, emitted instead of
   *   `system.ExtrinsicFailed` when the transaction was signed by an Ethereum key
   */
  return getExtrinsicFailure(receipt);
};

/**
 * @hidden
 *
 * Settle a subscription submission from one of the node's status updates
 */
const handleReceipt = ({
  context,
  receipt,
  submissionDetails,
  gettingUnsub,
  resolve,
  reject,
}: {
  context: Context;
  receipt: ISubmittableResult;
  submissionDetails: SubmissionDetails;
  gettingUnsub: Promise<() => void>;
  resolve: (details: SubmissionDetails) => void;
  reject: (error: unknown) => void;
}): void => {
  const { status } = receipt;
  let unsubscribing = Promise.resolve();

  // isCompleted implies status is one of: isFinalized, isInBlock or isError
  if (receipt.isCompleted) {
    if (receipt.isInBlock) {
      const inBlockHash = status.asInBlock;
      submissionDetails.blockHash = hashToString(inBlockHash);
    }

    // not set if the node did not return the block's events
    if (receipt.txIndex !== undefined) {
      submissionDetails.transactionIndex = new BigNumber(receipt.txIndex);
    }

    const failureError = getReceiptFailure(receipt, submissionDetails.transactionHash);

    // nothing more to wait for if the extrinsic failed, or the status is isFinalized || isError
    if (failureError || !receipt.isInBlock) {
      unsubscribing = gettingUnsub.then(unsub => {
        unsub();
      });
    }

    /*
     * Promise chain that handles all sub-promises in this pass through the signAndSend callback.
     * Primarily for consistent error handling
     */
    let finishing = Promise.resolve();

    if (failureError) {
      finishing = Promise.all([unsubscribing]).then(() => {
        reject(failureError);
      });
    } else if (receipt.isFinalized) {
      submissionDetails.result = receipt;
      Object.assign(submissionDetails, receiptToProposal(receipt, context));
      finishing = Promise.all([unsubscribing]).then(() => {
        resolve(submissionDetails);
      });
    } else if (receipt.isError) {
      reject(new PolymeshError({ code: ErrorCode.TransactionAborted }));
    }

    finishing.catch((err: Error) => reject(err));
  }
};

/**
 * Handles all Network related functionality, including querying for historical events from middleware
 */
export class Network {
  private readonly context: Context;

  /**
   * @hidden
   */
  constructor(context: Context) {
    this.context = context;

    this.transferPolyx = createProcedureMethod(
      { getProcedureAndArgs: args => [transferPolyx, args] },
      context
    );
  }

  /**
   * Retrieve the number of the latest finalized block in the chain
   */
  public getLatestBlock(): Promise<BigNumber> {
    return this.context.getLatestBlock();
  }

  /**
   * Fetch the current network version (e.g. 3.1.0)
   */
  public getVersion(): Promise<string> {
    return this.context.getNetworkVersion();
  }

  /**
   * Retrieve the chain's SS58 format
   */
  public getSs58Format(): BigNumber {
    return this.context.ss58Format;
  }

  /**
   * Retrieve information for the current network
   */
  public async getNetworkProperties(): Promise<NetworkProperties> {
    const {
      context: {
        polymeshApi: {
          runtimeVersion: { specVersion },
          rpc: {
            system: { chain },
          },
          genesisHash,
        },
      },
    } = this;
    const name = await chain();

    return {
      name: textToString(name),
      version: u32ToBigNumber(specVersion),
      genesisHash: hashToString(genesisHash),
    };
  }

  /**
   * Retrieve the protocol fees associated with running specific transactions
   *
   * @param args.tags - list of transaction tags (e.g. [TxTags.asset.CreateAsset, TxTags.asset.RegisterUniqueTicker] or ["asset.createAsset", "asset.registerTicker"])
   */
  public getProtocolFees(args: { tags: TxTag[] }): Promise<ProtocolFees[]> {
    return this.context.getProtocolFees(args);
  }

  /**
   * Get the treasury wallet address
   */
  public getTreasuryAccount(): Account {
    const { context } = this;
    return new Account(
      { address: moduleAddressToString(TREASURY_MODULE_ADDRESS, context) },
      context
    );
  }

  /**
   * Get the Treasury POLYX balance
   *
   * @returns Promise that resolves to the current Treasury balance
   */
  public getTreasuryBalance(): Promise<BigNumber>;

  /**
   * Get the Treasury POLYX balance (with subscription support)
   *
   * @param callback - Callback function that receives balance updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getTreasuryBalance(callback: SubCallback<BigNumber>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async getTreasuryBalance(
    callback?: SubCallback<BigNumber>
  ): Promise<BigNumber | UnsubCallback> {
    const account = this.getTreasuryAccount();

    if (callback) {
      this.context.assertSupportsSubscription();
      return account.getBalance(({ free: freeBalance }) => {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(freeBalance);
      });
    }

    const { free } = await account.getBalance();
    return free;
  }

  /**
   * Get the total POLYX in existence
   *
   * @returns Promise that resolves to the current total issuance
   *
   * @note this is every POLYX the chain has issued, not the circulating or staked amount. It is
   *   the denominator for a staking ratio, and one of the inputs to Polymesh's inflation curve —
   *   see {@link api/client/Staking!Staking.getConstants | staking.getConstants}
   */
  public getTotalIssuance(): Promise<BigNumber>;

  /**
   * Get the total POLYX in existence (with subscription support)
   *
   * @param callback - Callback function that receives issuance updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getTotalIssuance(callback: SubCallback<BigNumber>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async getTotalIssuance(
    callback?: SubCallback<BigNumber>
  ): Promise<BigNumber | UnsubCallback> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { balances },
        },
      },
    } = this;

    if (callback) {
      context.assertSupportsSubscription();

      return balances.totalIssuance(rawIssuance => {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
        callback(balanceToBigNumber(rawIssuance));
      });
    }

    return balanceToBigNumber(await balances.totalIssuance());
  }

  /**
   * Transfer an amount of POLYX to a specified Account
   *
   * @throws when run, if the free balance of the sending Account does not cover the amount, plus the fees if it pays them.
   *   The most an Account can send is its `free` balance less the fees given by `getTotalFees()`
   *
   * @note a MultiSig with no payer or subsidizer also pays for each approval its proposal still needs, before the transfer runs.
   *   That isn't checked, and the transfer fails if what is left doesn't cover the amount
   * @note each transfer is checked by itself. Several in one batch can pass and still fail on chain, if the Account can't cover them together
   */
  public transferPolyx: ProcedureMethod<TransferPolyxParams, void>;

  /**
   * Retrieve the first event of a type that involves the given Identities, Accounts, Assets or
   *   Portfolios, and has the given argument values
   *
   * @param opts.moduleId - type of the module to fetch
   * @param opts.eventId - type of the event to fetch
   * @param opts.refs - what the event must involve, in any of its arguments: each one of
   *   `identity:<did>`, `account:<SS58 address>`, `asset:<asset id>`, `ticker:<ticker>` or
   *   `portfolio:<did>/<number>`. An event matches when it involves every one given
   * @param opts.args - argument values the event must have, keyed by field name, such as
   *   `{ assetId: '0x…' }`. Integers are decimal strings and Accounts SS58 addresses
   *
   * @note uses the middlewareV2
   */
  public async getEventByIndexedArgs(opts: {
    moduleId: ModuleIdEnum;
    eventId: EventIdEnum;
    refs?: string[];
    args?: Record<string, unknown>;
  }): Promise<EventIdentifier | null> {
    const { context } = this;

    const { moduleId, eventId, refs, args } = opts;

    const {
      data: {
        events: {
          nodes: [event],
        },
      },
    } = await context.queryMiddleware<Ensured<Query, 'events'>>(
      eventsByArgs(
        {
          moduleId,
          eventId,
          refs,
          args,
        },
        new BigNumber(1)
      )
    );

    return optionize(middlewareEventToEventIdentifier)(event);
  }

  /**
   * Submits a transaction payload with its signature to the chain. `signature` should be hex encoded
   *
   * @param opts - bounds on how long to wait while broadcasting and tracking the transaction.
   *   See {@link api/procedures/types!SubmissionOpts | SubmissionOpts} for what applies with none
   *
   * @throws if the signature is not hex encoded
   * @throws `TransactionTimeout` if a bound in `opts` is exceeded. The transaction is not cancelled
   *   by this, and can be tracked afterwards with {@link watchTransaction}. Over a subscription
   *   `watchTimeout` also covers broadcasting, while `broadcastTimeout` bounds the wait for the node
   *   to acknowledge the transaction. The error's `data` says where to resume tracking from
   * @throws `UnexpectedError` if the node refuses the transaction (e.g. a bad signature, a stale
   *   nonce or fees that cannot be paid). The node's message, such as
   *   `1010: Invalid Transaction: ...`, is kept as the error message, with the original error in
   *   `data.error` and the RPC code in `data.rpcCode`. Codes 1012 (temporarily banned) and 1013
   *   (already imported) mean the same transaction may already be in flight
   */
  public async submitTransaction(
    txPayload: TransactionPayloadInput,
    signature: string,
    opts: SubmissionOpts = {}
  ): Promise<SubmissionDetails> {
    const { context } = this;

    let payload;
    let address: string;
    let extrinsic;

    if (isFullOfflinePayload(txPayload)) {
      payload = txPayload.payload;
      address = payload.address;
      extrinsic = context.createType('Extrinsic', payload);
    } else {
      address = txPayload.address;
      if (isRawPayload(txPayload)) {
        let data: string;
        ({ address, data } = txPayload);

        const call = context.createType('Call', data);

        extrinsic = context.createType('Extrinsic', call);

        // The payload must be prefixed with the SCALE encoded length of the payload
        payload = u8aConcat(compactToU8a(call.encodedLength), data);
      } else {
        payload = txPayload;
        extrinsic = context.createType('Extrinsic', payload);
      }
    }

    if (!signature.startsWith('0x')) {
      signature = `0x${signature}`;
    }

    if (!isHex(signature))
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: '`signature` should be a hex encoded string',
        data: { signature },
      });

    extrinsic.addSignature(address, signature, payload);

    const transaction = context.polymeshApi.tx(extrinsic);

    return await this.broadcastExtrinsic(transaction, opts);
  }

  /**
   * Submits a raw, signed Ethereum transaction that carries a Polymesh runtime call through the
   *   `revive` pallet's sentinel address. This is the SDK-broadcast submission step, reused
   *   here to unlock Fireblocks / KMS / HSM / air-gapped custody flows for Ethereum-derived
   *   Accounts: build the payload via
   *   {@link base/PolymeshTransactionBase!PolymeshTransactionBase.toEthSignablePayload | transaction.toEthSignablePayload},
   *   sign it externally, and submit the raw signed bytes here
   *
   * @param rawSignedTx - the raw signed Ethereum transaction, as returned by an `EthSigner`'s `signTransaction`
   * @param opts - bounds on how long to wait while broadcasting and tracking the transaction.
   *   See {@link api/procedures/types!SubmissionOpts | SubmissionOpts} for what applies with none
   *
   * @throws `TransactionTimeout` if a bound in `opts` is exceeded. The transaction is not cancelled
   *   by this, and can be tracked afterwards with {@link watchTransaction}. Over a subscription
   *   `watchTimeout` also covers broadcasting, while `broadcastTimeout` bounds the wait for the node
   *   to acknowledge the transaction. The error's `data` says where to resume tracking from
   * @throws `UnexpectedError` if the node refuses the transaction (e.g. a bad signature, a stale
   *   nonce or fees that cannot be paid). The node's message, such as
   *   `1010: Invalid Transaction: ...`, is kept as the error message, with the original error in
   *   `data.error` and the RPC code in `data.rpcCode`. Codes 1012 (temporarily banned) and 1013
   *   (already imported) mean the same transaction may already be in flight
   */
  public async submitEthTransaction(
    rawSignedTx: HexString,
    opts: SubmissionOpts = {}
  ): Promise<SubmissionDetails> {
    const { context } = this;

    const transaction = context.polymeshApi.tx.revive.ethTransact(rawSignedTx);

    return await this.broadcastExtrinsic(transaction, opts);
  }

  /**
   * Track a transaction that has already been broadcast, by its hash, and wait for it to be
   *   included in a finalized block
   *
   * Complements {@link base/PolymeshTransactionBase!PolymeshTransactionBase.broadcast | transaction.broadcast}
   *   and the timeouts on {@link submitTransaction} / {@link submitEthTransaction}: each of those
   *   can leave a transaction in flight but untracked. Since this needs nothing but a hash and a
   *   block height, tracking can be picked back up in a later session — after a page reload, for
   *   instance, where the original handle no longer exists
   *
   * Where there is a middleware it is asked first, so a transaction that is already final is found
   *   without reading the blocks up to it
   *
   * @param args.startingBlock - block height to start searching from. This must be at or before the
   *   block the transaction was submitted in, or it will not be found. `broadcast` returns the
   *   correct value to persist
   * @param args.txHash - hash of the transaction to look for
   * @param args.isEthTxHash - set to `true` when `txHash` is an Ethereum transaction hash, i.e. the
   *   transaction was broadcast by an Ethereum wallet. Those are carried on chain as an unsigned
   *   `revive.ethTransact` extrinsic, so they are matched by their payload rather than by the
   *   extrinsic hash
   * @param args.timeout - milliseconds to wait before giving up. With none, the search gives up
   *   after about 10 finalized blocks, or 30 seconds over HTTP. Pass `Infinity` to search until the
   *   transaction is found
   * @param args.onInBlock - called when the transaction is found in a block that isn't final yet,
   *   with its location there and, if the chain refused it, the error. Called again if that block is
   *   replaced and the transaction is found in a different one. The transaction's outcome is only
   *   certain once this method returns or throws. If the block is already final when the search
   *   reaches it, this may not be called, or may still be called for it
   *
   * @returns the transaction's location and raw result and, if it created a MultiSig proposal,
   *   that `proposal`
   *
   * @throws `TransactionTimeout` if the transaction is not found in time. It may still be included
   *   afterwards — this reports only that the search stopped. If any final blocks were read, `data` has the
   *   last one as `lastCheckedBlock`, which can be passed as the `startingBlock` of the next search to go on
   *   from there. Also thrown if it is found in a finalized
   *   block but the node can't return its outcome there, in which case `data` has the `blockHash`
   */
  public async watchTransaction(args: {
    startingBlock: BigNumber;
    txHash: string;
    isEthTxHash?: boolean;
    timeout?: number;
    onInBlock?: (inclusion: TransactionInclusion) => void;
  }): Promise<SubmissionDetails> {
    const { context } = this;
    const { startingBlock, txHash, isEthTxHash = false, timeout, onInBlock } = args;

    const rawHash: Hash = context.createType('Hash', txHash);
    const matcher: ExtrinsicMatcher = isEthTxHash
      ? ethTransactKeccakMatcher(txHash)
      : extrinsicHashMatcher(rawHash);

    // a read under way when the wait ends still completes. What it finds is not reported
    let isWatching = true;

    const reportInclusion =
      onInBlock &&
      (({ txIndex, ...inclusion }: TransactionInclusionInfo): void => {
        if (isWatching) {
          onInBlock({ ...inclusion, transactionIndex: new BigNumber(txIndex) });
        }
      });

    // a timeout the caller chose is the only bound on the scan, which is stopped when the wait ends
    const stopScanning = new AbortController();
    const { signal } = stopScanning;
    const isBounded = timeout !== undefined;
    const progress: ScanProgress = {};

    const searchChain = (): Promise<ISubmittableResult> =>
      context.supportsSubscription()
        ? subscribeForTransactionFinalization(matcher, startingBlock, context, reportInclusion, {
            signal,
            progress,
            ...(isBounded && { maxFinalizedBlocks: Infinity }),
          })
        : pollForTransactionFinalization(
            matcher,
            startingBlock,
            context,
            { signal, progress, ...(isBounded && { maxAttempts: Infinity }) },
            reportInclusion
          );

    // however the wait ends, the error says where tracking can be resumed from
    const buildTimeoutError = (): PolymeshError =>
      buildScanTimeoutError(
        'The transaction was not found in a finalized block within the allotted time. It has not been cancelled and may still be included, so this can be retried',
        progress,
        { txHash, startingBlock, timeout }
      );

    const search = async (): Promise<ISubmittableResult> => {
      // the middleware doesn't know an Ethereum transaction by the hash its wallet gave it
      if (isEthTxHash) {
        return searchChain();
      }

      // it compares the hash exactly, so it is asked for the one the chain would write
      const lookup = findTxWithMiddleware(hashToString(rawHash), matcher, startingBlock, context);

      // a short timeout is shared with the chain, or a slow middleware would use all of it
      const headStart = Math.min(MIDDLEWARE_HEAD_START, (timeout ?? Infinity) / 2);
      const found = await withTimeout(lookup, headStart, buildTimeoutError).catch(() => undefined);

      if (found) {
        return found;
      }

      const searching = searchChain();

      // the middleware may still answer first
      return Promise.race([searching, lookup.then(late => late ?? searching)]);
    };

    const result = await withTimeout(
      describeScanTimeout(search(), buildTimeoutError),
      timeout,
      buildTimeoutError
    ).finally(() => {
      isWatching = false;
      stopScanning.abort();
    });

    const failureError = getExtrinsicFailure(result);

    if (failureError) {
      throw failureError;
    }

    return {
      blockHash: hashToString(result.status.asFinalized),
      transactionHash: txHash,
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      transactionIndex: new BigNumber(result.txIndex!),
      result,
      ...receiptToProposal(result, context),
    };
  }

  /**
   * @hidden
   *
   * Broadcast an already-built extrinsic (either the offline-signed native extrinsic, or the
   *   bare `revive.ethTransact` wrapper around a raw signed Ethereum transaction) and track it
   *   through to finalization
   *
   * @note both bounds apply on both paths. `broadcastTimeout` bounds the wait for the node to accept
   *   the transaction. `watchTimeout` starts once it has been broadcast when polling, while over a
   *   subscription it covers broadcasting too, since the node reports both through one stream
   */
  private async broadcastExtrinsic(
    transaction: SubmittableExtrinsic<'promise', ISubmittableResult>,
    opts: SubmissionOpts
  ): Promise<SubmissionDetails> {
    if (this.context.supportsSubscription()) {
      return await this.submitBySubscription(transaction, opts);
    }

    return await this.pollForSubmission(transaction, opts);
  }

  /**
   * @hidden
   *
   * Subscription counterpart of {@link pollForSubmission}. `watchTimeout` bounds the whole of the
   *   submission and tracking here, since the node reports both through one status stream
   */
  private async submitBySubscription(
    transaction: SubmittableExtrinsic<'promise', ISubmittableResult>,
    opts: SubmissionOpts
  ): Promise<SubmissionDetails> {
    const { context } = this;
    const { broadcastTimeout, watchTimeout } = opts;
    const transactionHash = transaction.hash.toString();

    const submissionDetails: SubmissionDetails = {
      blockHash: '',
      transactionHash,
      transactionIndex: new BigNumber(-1),
    } as SubmissionDetails;

    /*
     * only needed for the timeout error, so it is skipped when there is no bound. It runs alongside
     *   the submission, so a slow or failed read can neither delay nor fail it
     */
    let startingBlock: BigNumber | undefined;
    const readingStartingBlock =
      watchTimeout === undefined && broadcastTimeout === undefined
        ? undefined
        : context.getLatestBlock().then(
            block => {
              startingBlock = block;

              return block;
            },
            () => undefined
          );

    let isSubmitted = false;
    let stopWatching = (): void => undefined;
    let broadcastTimer: ReturnType<typeof setTimeout> | undefined;

    const buildTimeoutData = (): Record<string, unknown> => ({
      transactionHash,
      startingBlock,
      // a hint only: the block is not finalized yet, so the transaction hash stays the key to track it by
      blockHash: submissionDetails.blockHash || undefined,
      broadcastTimeout,
      watchTimeout,
    });

    const watching = new Promise<SubmissionDetails>((resolve, reject) => {
      const gettingUnsub = transaction.send(receipt => {
        isSubmitted = true;
        handleReceipt({ context, receipt, submissionDetails, gettingUnsub, resolve, reject });
      });

      /*
       * if the node refuses the extrinsic outright (invalid signature, stale nonce, can't pay fees...)
       *   the status callback is never invoked and there is no subscription to clean up, so the
       *   rejection is the only signal we will get
       */
      gettingUnsub.then(
        () => {
          isSubmitted = true;
          clearTimeout(broadcastTimer);
        },
        (err: unknown) => reject(toSubmissionError(err))
      );

      stopWatching = (): void => {
        gettingUnsub.then(
          unsub => unsub(),
          // nothing to clean up, the subscription was never established
          () => undefined
        );
      };
    });

    // bounds the wait for the node to acknowledge the transaction, as it does when polling
    const broadcasting = new Promise<never>((_resolve, reject) => {
      // no timer can wait longer than the maximum, so a longer timeout means no bound
      if (broadcastTimeout === undefined || broadcastTimeout > MAX_TIMER_DELAY || isSubmitted) {
        return;
      }

      broadcastTimer = setTimeout(() => {
        if (!isSubmitted) {
          reject(buildBroadcastTimeoutError(buildTimeoutData()));
        }
      }, broadcastTimeout);
    });

    try {
      return await Promise.race([
        withTimeout(watching, watchTimeout, () =>
          isSubmitted
            ? buildWatchTimeoutError(buildTimeoutData())
            : buildBroadcastTimeoutError(buildTimeoutData())
        ),
        broadcasting,
      ]);
    } catch (error) {
      if (error instanceof PolymeshError && error.code === ErrorCode.TransactionTimeout) {
        // the node may keep reporting on the transaction, which nobody is listening to any more
        stopWatching();

        /*
         * the call has already failed, so it costs little to wait briefly for the block read and
         *   give the caller a block to resume tracking from
         */
        if (readingStartingBlock) {
          const block = await withTimeout(readingStartingBlock, STARTING_BLOCK_GRACE, () => {
            return new PolymeshError({ code: ErrorCode.TransactionTimeout });
          }).catch(() => undefined);

          error.data = { ...error.data, startingBlock: block };
        }
      }

      throw error;
    } finally {
      clearTimeout(broadcastTimer);
    }
  }

  /**
   * @hidden
   *
   * Polling counterpart of the subscription path in {@link broadcastExtrinsic}
   */
  private async pollForSubmission(
    transaction: SubmittableExtrinsic<'promise', ISubmittableResult>,
    opts: SubmissionOpts
  ): Promise<SubmissionDetails> {
    const { context } = this;
    const { broadcastTimeout, watchTimeout } = opts;
    const transactionHash = transaction.hash.toString();

    const startingBlock = await context.getLatestBlock();

    await withTimeout(
      transaction.send().catch((err: unknown) => {
        throw toSubmissionError(err);
      }),
      broadcastTimeout,
      () => buildBroadcastTimeoutError({ transactionHash, broadcastTimeout })
    );

    // a `watchTimeout` is the only bound on the scan, which is stopped when the wait ends
    const stopScanning = new AbortController();

    // however the wait ends, the error says where tracking can be resumed from
    const progress: ScanProgress = {};
    const buildTimeoutError = (): PolymeshError =>
      buildWatchTimeoutError({ transactionHash, startingBlock, watchTimeout }, progress);

    const result = await withTimeout(
      describeScanTimeout(
        pollForTransactionFinalization(
          extrinsicHashMatcher(transaction.hash),
          startingBlock,
          context,
          {
            signal: stopScanning.signal,
            progress,
            ...(watchTimeout !== undefined && { maxAttempts: Infinity }),
          }
        ),
        buildTimeoutError
      ),
      watchTimeout,
      buildTimeoutError
    ).finally(() => {
      stopScanning.abort();
    });

    const failureError = getExtrinsicFailure(result);

    if (failureError) {
      throw failureError;
    }

    return {
      blockHash: hashToString(result.status.asFinalized),
      transactionHash: hashToString(transaction.hash),
      transactionIndex: new BigNumber(result.txIndex!),
      result,
      ...receiptToProposal(result, context),
    };
  }

  /**
   * Decode the SCALE-encoded call carried by a `revive.ethTransact` transaction (or any other
   *   Polymesh call), so a dapp can render it next to a wallet's confirmation prompt. Does not
   *   fix in-wallet legibility (the wallet still shows raw bytes); it removes the worst of the
   *   opacity for a dapp that cares
   *
   * @param hex - SCALE-encoded call, e.g. `transaction.toEthSignablePayload()`'s `transaction.data`
   */
  public decodeCall(hex: HexString): {
    tag: TxTag;
    args: TransactionArgument[];
    humanReadable: AnyJson;
  } {
    const { context } = this;

    const tag = transactionHexToTxTag(hex, context);
    const args = context.getTransactionArguments({ tag });
    const humanReadable = context.createType('Call', hex).toHuman();

    return { tag, args, humanReadable };
  }

  /**
   * Retrieve a list of events. Can be filtered using parameters
   *
   * @deprecated
   * @param opts.moduleId - type of the module to fetch
   * @param opts.eventId - type of the event to fetch
   * @param opts.refs - what the event must involve, in any of its arguments: each one of
   *   `identity:<did>`, `account:<SS58 address>`, `asset:<asset id>`, `ticker:<ticker>` or
   *   `portfolio:<did>/<number>`. An event matches when it involves every one given
   * @param opts.args - argument values the event must have, keyed by field name, such as
   *   `{ assetId: '0x…' }`. Integers are decimal strings and Accounts SS58 addresses
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   */
  public async getEventsByIndexedArgs(
    opts: MiddlewarePaginationOptions & {
      moduleId: ModuleIdEnum;
      eventId: EventIdEnum;
      refs?: string[];
      args?: Record<string, unknown>;
      orderBy?: EventsOrderBy | EventsOrderBy[];
    }
  ): Promise<EventIdentifier[] | null> {
    const { context } = this;

    const { moduleId, eventId, refs, args, size, start, orderBy } = opts;

    const {
      data: {
        events: { nodes: events },
      },
    } = await context.queryMiddleware<Ensured<Query, 'events'>>(
      eventsByArgs(
        {
          moduleId,
          eventId,
          refs,
          args,
        },
        size,
        start,
        orderBy
      )
    );

    if (events.length) {
      return events.map(event => middlewareEventToEventIdentifier(event));
    }

    return null;
  }

  /**
   * Retrieve a transaction by hash
   *
   * @param opts.txHash - hash of the transaction
   *
   * @note uses the middlewareV2
   * @note the fees are the amounts charged, and the gas fee includes any tip. Runtimes before v5.4.0
   *   did not record the gas fee, so for their transactions the middleware works it out
   */
  public async getTransactionByHash(opts: {
    txHash: string;
  }): Promise<ExtrinsicDataWithFees | null> {
    const { context } = this;

    const {
      data: {
        extrinsics: {
          nodes: [transaction],
        },
      },
    } = await context.queryMiddleware<Ensured<Query, 'extrinsics'>>(
      extrinsicByHash({
        extrinsicHash: opts.txHash,
      })
    );

    if (transaction) {
      const {
        id: extrinsicId,
        blockId,
        extrinsicIdx,
        address: rawAddress,
        nonce,
        moduleId,
        callId,
        args: extrinsicArgs,
        success: txSuccess,
        specVersionId,
        extrinsicHash,
        block,
      } = transaction;

      const txTag = extrinsicIdentifierToTxTag({
        moduleId,
        callId,
      });

      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const { hash: blockHash, blockId: blockNumber, datetime } = block!;

      const {
        data: {
          events: { nodes: feeEvents },
          polyxEntries: { nodes: unannouncedFees },
        },
      } = await context.queryMiddleware<Ensured<Query, 'events' | 'polyxEntries'>>(
        feesByExtrinsic({ extrinsicId, blockId })
      );

      const sumAmounts = (amounts: string[]): BigNumber =>
        BigNumber.sum(0, ...amounts).shiftedBy(-6);

      const protocol = sumAmounts(
        feeEvents
          .filter(({ eventId }) => eventId === EventIdEnum.FeeCharged)
          .map(({ args }) => args.fee)
      );

      // a runtime before v5.4.0 emitted no event for the transaction fee, so the middleware's own
      // record of it is used
      const gas = sumAmounts([
        ...feeEvents
          .filter(({ eventId }) => eventId === EventIdEnum.TransactionFeePaid)
          .map(({ args }) => args.actualFee),
        ...unannouncedFees.map(({ amountAbs }) => amountAbs),
      ]);

      return {
        blockNumber: new BigNumber(blockNumber),
        blockHash,
        blockDate: middlewareDateToDate(datetime),
        extrinsicIdx: new BigNumber(extrinsicIdx),
        address: rawAddress ?? null,
        nonce: nonce ? new BigNumber(nonce) : null,
        txTag,
        params: extrinsicArgs ?? null,
        success: !!txSuccess,
        specVersionId: new BigNumber(specVersionId),
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        extrinsicHash: extrinsicHash!,
        fee: {
          gas,
          protocol,
          total: gas.plus(protocol),
        },
      };
    }

    return null;
  }

  /**
   * Retrieve middleware metadata.
   * Returns null if middleware is disabled
   *
   * @note uses the middleware V2
   */
  public getMiddlewareMetadata(): Promise<MiddlewareMetadata | null> {
    return this.context.getMiddlewareMetadata();
  }

  /**
   * Get the number of blocks the middleware needs to process to be synced with chain.
   * The lag can be around somewhere upto 15 blocks, but this can increase if the block size being processed by the Middleware is too large.
   * If the lag is too large, its recommended to check the indexer health to make sure the Middleware is processing the blocks.
   *
   * @note uses the middleware V2
   */
  public async getMiddlewareLag(): Promise<BigNumber> {
    let lastProcessedBlockFromMiddleware = new BigNumber(0);
    const [latestBlockFromChain, middlewareMetadata] = await Promise.all([
      this.context.getLatestBlock(),
      this.context.getMiddlewareMetadata(),
    ]);

    if (middlewareMetadata) {
      lastProcessedBlockFromMiddleware = middlewareMetadata.lastProcessedHeight;
    }

    return latestBlockFromChain.minus(lastProcessedBlockFromMiddleware);
  }

  /**
   * Returns whether or not the connected chain node as support for confidential assets
   */
  public supportsConfidentialAssets(): boolean {
    const {
      context: {
        polymeshApi: { query },
      },
    } = this;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return !!(query as any).confidentialAsset; // NOSONAR
  }

  /**
   * Returns if functions can be subscribed.
   *
   * @returns `true` if connected over ws(s)://, otherwise `false`
   */
  public supportsSubscription(): boolean {
    const { context } = this;

    return context.supportsSubscription();
  }
}
