/* eslint-disable simple-import-sort/imports */
import { EventEmitter } from 'events';

import { SubmittableExtrinsic } from '@polkadot/api/types';
import { ISubmittableResult, Signer as PolkadotSigner } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import { clamp, noop } from 'lodash';

import {
  buildDetachedEthTransactionRequest,
  buildSdkBroadcastSubmission,
  buildWalletBroadcastSubmission,
  buildEthTransactionRequest,
  calculateEthGasFee,
  dryRunEthTransaction,
  EthSubmissionStrategy,
  getEthSubmissionStrategy,
  getNativeToEthRatio,
} from '~/base/ethTransaction';
import { EthSigner, EthTransactionPayload, EthTransactionRequest } from '~/base/types';
import {
  buildScanTimeoutError,
  buildUnreadableOutcomeError,
  describeScanTimeout,
  extrinsicHashMatcher,
  ExtrinsicMatcher,
  getExtrinsicFailure,
  handleTransactionSubmissionError,
  isDisconnectedError,
  pollForTransactionFinalization,
  ScanProgress,
  sendWithStatusUpdates,
  subscribeForTransactionFinalization,
  TransactionInclusionInfo,
} from '~/base/utils';
import { Account, Context, Identity, MultiSigProposal, PolymeshError } from '~/internal';
import { latestBlockQuery } from '~/middleware/queries/common';
import { Query } from '~/middleware/types';
import {
  AnyJson,
  ErrorCode,
  GenericPolymeshTransaction,
  MortalityProcedureOpt,
  MultiSig,
  MultiSigProcedureOpt,
  PayingAccount,
  PayingAccountFees,
  PayingAccountType,
  SignableCall,
  SubmissionOpts,
  TransactionBroadcastHandle,
  TransactionPayload,
  TransactionStatus,
  UnsubCallback,
} from '~/types';
import {
  BaseTransactionSpec,
  isResolverFunction,
  MaybeResolverFunction,
  PollingSubmission,
  PreRunValidation,
  SubmittedTransaction,
  SubscriptionSubmission,
  TransactionConstructionData,
} from '~/types/internal';
import { Ensured } from '~/types/utils';
import {
  BATCH_CAPACITY_RATIO,
  DEFAULT_LIFETIME_PERIOD,
  MAX_TRANSACTION_SIZE,
} from '~/utils/constants';
import {
  balanceToBigNumber,
  dateToMoment,
  hashToString,
  stringToAccountId,
  transactionHexToTxTag,
  u32ToBigNumber,
  u64ToBigNumber,
  u128ToBigNumber,
} from '~/utils/conversion';
import { isEthDerivedAddress } from '~/utils/eth';
import { defusePromise, delay, filterEventRecords, optionize, withTimeout } from '~/utils/internal';

/**
 * @hidden
 */
enum Event {
  StatusChange = 'StatusChange',
  ProcessedByMiddleware = 'ProcessedByMiddleware',
}

/**
 * Wrapper class for a Polymesh Transaction
 */
export abstract class PolymeshTransactionBase<
  ReturnValue = void,
  TransformedReturnValue = ReturnValue
> {
  /**
   * @hidden
   */
  public static toTransactionSpec<R, T>(
    transaction: PolymeshTransactionBase<R, T>
  ): BaseTransactionSpec<R, T> {
    const {
      resolver,
      transformer,
      paidForBy,
      multiSig,
      actsAsSigningKey,
      preRunValidation,
      multiSigOpts,
    } = transaction;

    return {
      resolver,
      transformer,
      paidForBy,
      multiSig,
      actsAsSigningKey,
      preRunValidation,
      multiSigOpts,
    };
  }

  /**
   * current status of the transaction
   */
  public status: TransactionStatus = TransactionStatus.Idle;

  /**
   * stores errors thrown while running the transaction (status: `Failed`, `Aborted`, `Rejected`).
   *   A `TransactionTimeout` is not stored: it is thrown to the caller, and the status and this
   *   error stay as they were
   *
   * Also set while the status is `InBlock` if the chain refused the transaction in that block, with
   *   the `TransactionReverted` error the transaction will fail with once the block is final. If it
   *   is not set when `InBlock` is reported, the transaction succeeded in that block. Neither is
   *   certain until then, since a block that isn't final can still be replaced
   */
  public error?: PolymeshError | undefined;

  /**
   * whether the chain executed the transaction successfully in the block it is in (status:
   *   `InBlock`, `Succeeded`, `Failed`). Not set before the transaction is found in a block, or if
   *   the node did not return its outcome there
   *
   * For a MultiSig proposal this is about creating the proposal. If that was enough to execute it,
   *   which it is when a single signature is required, the proposed transaction can have failed all
   *   the same. {@link api/entities/MultiSigProposal!MultiSigProposal.status | The proposal's status}
   *   says whether it did
   *
   * While the status is `InBlock` this is what happened in a block that isn't final yet, so it can
   *   still change: `InBlock` is reported again if the transaction ends up in a different block
   */
  public succeededInBlock?: boolean | undefined;

  /**
   * stores the transaction receipt (if successful)
   */
  public receipt?: ISubmittableResult | undefined;

  /**
   * transaction hash (status: `Running`, `Succeeded`, `Failed`)
   *
   * @note when this transaction was signed by an Ethereum key and the wallet broadcast it
   *   itself, this is the Ethereum transaction hash, since that is the handle the user
   *   has and can look up in a block explorer
   */
  public txHash?: string | undefined;

  /**
   * the Ethereum transaction hash, set only when this transaction was signed by an Ethereum key
   *   and the wallet broadcast it itself. `undefined` for the native path, and when the SDK
   *   submits the Ethereum transaction itself
   */
  public ethTxHash?: string | undefined;

  /**
   * transaction index within its block (status: `Succeeded`, `Failed`)
   */
  public txIndex?: BigNumber | undefined;

  /**
   * hash of the block where this transaction resides (status: `Succeeded`, `Failed`)
   */
  public blockHash?: string | undefined;

  /**
   * number of the block where this transaction resides (status: `Succeeded`, `Failed`)
   */
  public blockNumber?: BigNumber | undefined;

  /**
   * This will be set if the signingAddress is a MultiSig signer, otherwise `null`
   *
   * When set it indicates the transaction will be wrapped as a proposal for the MultiSig,
   * meaning `.runAsProposal` should be used instead of `.run`
   */
  public multiSig: null | MultiSig;

  /**
   * @hidden
   *
   * whether the signing Account is a MultiSig signer acting as its own key
   */
  protected actsAsSigningKey: boolean;

  /**
   * @hidden
   *
   * Identity, or Account, that will pay for this transaction's fees. This value overrides any
   *   subsidy, and is seen as having infinite allowance (but still constrained by its current
   *   balance). An Identity pays through its primary key; an Account pays itself, which is what
   *   the chain does for a key named by the call, such as the paying key of a subsidy being
   *   accepted
   */
  protected paidForBy?: Identity | Account | undefined;

  /**
   * @hidden
   *
   * function that transforms the transaction's return value before returning it after it is run
   */
  protected resolver: MaybeResolverFunction<ReturnValue>;

  /**
   * @hidden
   *
   * internal event emitter to handle status changes
   */
  protected emitter = new EventEmitter();

  /**
   * @hidden
   *
   * Account that will sign the transaction
   */
  protected signingAddress: string;

  /**
   * @hidden
   *
   * Mortality of the transactions
   */
  protected mortality: MortalityProcedureOpt;

  /**
   * @hidden
   *
   * MultiSig proposal options
   */
  protected multiSigOpts: MultiSigProcedureOpt;

  /**
   * @hidden
   *
   * Bounds on how long to wait while broadcasting and tracking this transaction
   */
  protected submissionOpts: SubmissionOpts;

  /**
   * @hidden
   *
   * object that performs the payload signing logic
   */
  protected signer?: PolkadotSigner | undefined;

  /**
   * @hidden
   *
   * function that transforms the return value to another type. Useful when using the same
   *   Procedure for different endpoints which are supposed to return different values
   */
  protected transformer?:
    | undefined
    | ((result: ReturnValue) => Promise<TransformedReturnValue> | TransformedReturnValue);

  /**
   * @hidden
   *
   * Optional validation function that runs before the transaction. Receives an object indicating whether it's running as a proposal.
   */
  protected preRunValidation?: PreRunValidation | undefined;

  protected context: Context;

  /**
   * @hidden
   * whether the queue has run or not (prevents re-running)
   */
  private hasRun = false;

  /**
   * @hidden
   * the result that was returned from this transaction after being successfully ran
   */
  private _result: TransformedReturnValue | undefined;

  /**
   * @hidden
   * in-flight `watch` call started by {@link broadcast}, used to reject overlapping calls. Cleared
   *   once it settles, so a `watch` that timed out can simply be retried
   */
  private watching: Promise<unknown> | undefined;

  /**
   * @hidden
   * the value a `watch` call resolved with, kept so that watching again does not scan again
   */
  private watched: { value: unknown } | undefined;

  /**
   * @hidden
   * set when the node reports that the broadcast transaction is invalid, or was replaced by
   *   another, while nothing is watching it. The next `watch` call rejects with it and clears it
   */
  private poolAbortError: PolymeshError | undefined;

  /**
   * @hidden
   * rejects the `watch` call in flight, if there is one
   */
  private abortWatch: ((error: PolymeshError) => void) | undefined;

  /**
   * @hidden
   * stops the node's status updates for the broadcast transaction, while they are being received
   */
  private stopPoolUpdates: UnsubCallback | undefined;

  /**
   * @hidden
   */
  private poolUpdatesEnded = false;

  /**
   * @hidden
   */
  constructor(
    transactionSpec: BaseTransactionSpec<ReturnValue, TransformedReturnValue> &
      TransactionConstructionData,
    context: Context
  ) {
    const {
      resolver,
      transformer,
      signingAddress,
      signer,
      paidForBy,
      mortality,
      multiSig,
      multiSigOpts,
      actsAsSigningKey,
      submission,
      preRunValidation,
    } = transactionSpec;

    this.signingAddress = signingAddress;
    this.multiSig = multiSig ?? null;
    this.actsAsSigningKey = actsAsSigningKey ?? false;
    this.mortality = mortality;
    this.multiSigOpts = multiSigOpts ?? {};
    this.submissionOpts = submission ?? {};
    this.signer = signer;
    this.context = context;
    this.paidForBy = paidForBy;
    this.transformer = transformer;
    this.resolver = resolver;
    this.preRunValidation = preRunValidation;
  }

  /**
   * Run the transaction as a multiSig proposal
   *
   * @param opts.expiry - when the proposal lapses if it has not been executed or rejected. Replaces
   *   any `multiSigOpts.expiry` the transaction was prepared with, which applies if this is left out
   *
   * @throws if the expiry is not a valid date in the future
   */
  public async runAsProposal(opts?: MultiSigProcedureOpt): Promise<MultiSigProposal> {
    if (this.hasRun) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message: 'Cannot re-run a Transaction',
      });
    }

    const { multiSig } = this;

    if (!multiSig) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          '`.run` should be used instead. Either the signing account is not a MultiSig signer, or the transaction is to approve or reject a MultiSig proposal',
        data: { signingAddress: this.signingAddress },
      });
    }

    this.multiSigOpts = this.getProposalOpts(opts);

    let receipt: ISubmittableResult;

    try {
      await this.assertCanRun(true);

      receipt = await this.internalRun();
    } catch (err) {
      this.handleRunError(err);
    } finally {
      this.markAsRan();
    }

    return this.resolveProposal(receipt, multiSig);
  }

  /**
   * @hidden
   *
   * The options given when proposing, over those the transaction was prepared with
   *
   * @throws if the chain would not accept a proposal with the resulting expiry
   */
  private getProposalOpts(opts: MultiSigProcedureOpt | undefined): MultiSigProcedureOpt {
    const { multiSigOpts } = this;
    const expiry = opts?.expiry ?? multiSigOpts.expiry;

    if (!expiry) {
      return multiSigOpts;
    }

    this.assertProposalExpiryValid(expiry);

    return { ...multiSigOpts, expiry };
  }

  /**
   * @hidden
   *
   * @throws if the chain would not accept a proposal with this expiry
   */
  private assertProposalExpiryValid(expiry: Date): void {
    if (Number.isNaN(expiry.getTime())) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The expiry of a MultiSig proposal must be a valid date',
      });
    }

    if (expiry <= new Date()) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The expiry of a MultiSig proposal must be in the future',
        data: { expiry },
      });
    }
  }

  /**
   * @hidden
   *
   * Check the expiry the transaction was prepared with, if it is going to be a proposal. A payload
   *   for offline signing is built from it, and the chain would only refuse it once submitted
   */
  private assertPreparedExpiryValid(): void {
    const {
      multiSig,
      multiSigOpts: { expiry },
    } = this;

    if (multiSig && expiry) {
      this.assertProposalExpiryValid(expiry);
    }
  }

  /**
   * @hidden
   *
   * Read the proposal a finalized transaction created, recording the receipt and moving the
   *   transaction to `Succeeded`. Shared by `runAsProposal` and by the `watch` returned from
   *   {@link broadcastAsProposal}
   */
  private resolveProposal(receipt: ISubmittableResult, multiSig: MultiSig): MultiSigProposal {
    this.receipt = receipt;

    const [proposalAddedEvent] = filterEventRecords(receipt, 'multiSig', 'ProposalAdded');

    const id = u64ToBigNumber(proposalAddedEvent!.data[2]);

    this.updateStatus(TransactionStatus.Succeeded);

    return new MultiSigProposal({ multiSigAddress: multiSig.address, id }, this.context);
  }

  /**
   * Run the transaction, update its status and return a result if applicable.
   *   Certain transactions create Entities on the blockchain, and those Entities are returned
   *   for convenience. For example, when running a transaction that creates an Asset, the Asset itself
   *   is returned
   *
   * @note over a connection that supports subscriptions, this rejects as soon as the transaction
   *   fails in a block, without waiting for that block to be final. In the rare case that the block
   *   is then replaced, the transaction can end differently in the block that replaces it. Use
   *   {@link broadcast}, whose `watch` settles on the finalized block alone, where that matters
   */
  public async run(): Promise<TransformedReturnValue> {
    if (this.hasRun) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message: 'Cannot re-run a Transaction',
      });
    }

    if (this.multiSig) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          '`.run` cannot be used with a MultiSig signer. `.runAsProposal` should be called instead',
        data: { signingAddress: this.signingAddress, multiSigAddress: this.multiSig.address },
      });
    }

    try {
      await this.assertCanRun(false);

      const receipt = await this.internalRun();

      // it is final by now, so its own block is where to find it
      return await this.followBroadcast(this.blockNumber, () => this.resolveResult(receipt));
    } catch (err) {
      this.handleRunError(err);
    } finally {
      this.markAsRan();
    }
  }

  /**
   * Broadcast the transaction and return as soon as it has been accepted, without waiting for it
   *   to be included in a block. This is {@link run} split at its natural seam — the returned
   *   handle's `watch` performs the second half and yields the exact value `run` would have — so
   *   `await (await tx.broadcast()).watch()` is equivalent to `await tx.run()`
   *
   * Use it when waiting is not wanted, or not safe to depend on: an Ethereum wallet that
   *   broadcasts on the user's behalf, a long finalization window a UI should not block on, or a
   *   flow that persists the hash and resumes tracking later via
   *   {@link api/client/Network!Network.watchTransaction | network.watchTransaction}
   *
   * @note `Aborted` is not final. It says that the node submitted to dropped the transaction from its
   *   pool, found it invalid or replaced it with another. A node it had already passed the
   *   transaction to can still include it, so `watch` can be called again to look for it, and the
   *   status moves on from `Aborted` if it is found. Look for it before submitting it again with a
   *   new nonce, or both can be included
   *
   * @note if the connection is lost once the node has the transaction, this still returns, but the
   *   node's status updates end there. If the node had not answered yet, it throws, and whether the
   *   node has the transaction is unknown
   *
   * @note a signer's optional `update` hook is not called for a transaction broadcast this way
   *   over a connection that supports subscriptions. {@link run} still calls it
   *
   * @note the `Future` status, and `Aborted` for a transaction the node drops from its pool, come
   *   from the node's status stream. They are reported while the SDK itself submits the transaction
   *   over a connection that supports subscriptions. They are not reported when an Ethereum wallet
   *   broadcasts the transaction, over HTTP, or once tracking is resumed by hash with
   *   `network.watchTransaction`: such a transaction stays `Running` until it is found in a block
   *   or the watch times out
   *
   * @throws if the transaction has already been run or broadcast
   * @throws `NotSupported` if the signing Account is a MultiSig signer. Use
   *   {@link broadcastAsProposal} instead
   */
  public async broadcast(): Promise<TransactionBroadcastHandle<TransformedReturnValue>> {
    if (this.multiSig) {
      throw new PolymeshError({
        code: ErrorCode.NotSupported,
        message:
          '`.broadcast` cannot be used with a MultiSig signer. `.broadcastAsProposal` should be called instead',
        data: { signingAddress: this.signingAddress, multiSigAddress: this.multiSig.address },
      });
    }

    return await this.broadcastAndTrack(false, receipt => this.resolveResult(receipt));
  }

  /**
   * Broadcast the transaction as a MultiSig proposal and return as soon as it has been accepted.
   *   This is {@link runAsProposal} split the way {@link broadcast} splits {@link run}: the returned
   *   handle's `watch` resolves to the proposal `runAsProposal` would have returned
   *
   * @param opts.expiry - when the proposal lapses if it has not been executed or rejected. Replaces
   *   any `multiSigOpts.expiry` the transaction was prepared with, which applies if this is left out
   *
   * @throws if the expiry is not a valid date in the future
   * @throws if the transaction has already been run or broadcast
   * @throws if the signing Account is not a MultiSig signer, or the transaction is to approve or
   *   reject a proposal. Use {@link broadcast} instead
   */
  public async broadcastAsProposal(
    opts?: MultiSigProcedureOpt
  ): Promise<TransactionBroadcastHandle<MultiSigProposal>> {
    const { multiSig } = this;

    if (!multiSig) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          '`.broadcast` should be used instead. Either the signing account is not a MultiSig signer, or the transaction is to approve or reject a MultiSig proposal',
        data: { signingAddress: this.signingAddress },
      });
    }

    this.multiSigOpts = this.getProposalOpts(opts);

    return await this.broadcastAndTrack(true, receipt =>
      Promise.resolve(this.resolveProposal(receipt, multiSig))
    );
  }

  /**
   * @hidden
   *
   * Validate and broadcast the transaction, returning the handle its result is watched through
   *
   * @param resolve - turns the finalized receipt into the value `watch` resolves with
   */
  private async broadcastAndTrack<Value>(
    asProposal: boolean,
    resolve: (receipt: ISubmittableResult) => Promise<Value>
  ): Promise<TransactionBroadcastHandle<Value>> {
    const { context } = this;

    if (this.hasRun) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message: 'Cannot re-run a Transaction',
      });
    }

    try {
      await this.assertCanRun(asProposal);

      const startingBlock = await context.getLatestBlock();

      /*
       * the node can report a status before the broadcast is recorded here. Those are held back so
       *   that they are applied on top of `Running`, in the order they arrived
       */
      const heldBack: ISubmittableResult[] = [];
      let onPoolStatus = (receipt: ISubmittableResult): void => {
        heldBack.push(receipt);
      };

      const { matcher, stopStatusUpdates } = await this.broadcastToChain(
        await this.buildPollingSubmission(),
        receipt => onPoolStatus(receipt)
      );

      this.stopPoolUpdates = stopStatusUpdates;
      onPoolStatus = (receipt): void => this.handlePoolStatus(receipt);
      heldBack.forEach(onPoolStatus);

      return {
        // set by `broadcastToChain`, which cannot succeed without it
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        txHash: this.txHash!,
        ...(this.ethTxHash !== undefined ? { ethTxHash: this.ethTxHash } : {}),
        startingBlock,
        watch: opts => this.watchBroadcast(matcher, startingBlock, resolve, opts?.timeout),
      };
    } catch (err) {
      this.handleRunError(err);
    } finally {
      /*
       * marked here rather than via `markAsRan`, which would also start the middleware sync. There
       *   is nothing for the middleware to have synced until `watch` sees a block, so that emit
       *   waits until then
       */
      this.hasRun = true;
    }
  }

  /**
   * @hidden
   *
   * The second half of {@link broadcast}: wait for inclusion, then produce the same value `run`
   *   would have. Retryable after a timeout, since nothing is resubmitted — the block scan simply
   *   starts over from the same point
   */
  private async watchBroadcast<Value>(
    matcher: ExtrinsicMatcher,
    startingBlock: BigNumber,
    resolve: (receipt: ISubmittableResult) => Promise<Value>,
    timeout?: number | undefined
  ): Promise<Value> {
    if (this.watched) {
      // already watched to completion; scanning again would only rediscover the same block
      return this.watched.value as Value;
    }

    const { poolAbortError } = this;

    if (poolAbortError) {
      /*
       * the status and error were set when the node reported it. This is only that node's view, and
       *   another can still include the transaction, so it is reported once and the call after this
       *   one searches for it
       */
      this.poolAbortError = undefined;

      throw poolAbortError;
    }

    if (this.watching) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message:
          'This transaction is already being watched. Await the promise returned by the previous `watch` call instead of starting another',
      });
    }

    const watching = (async (): Promise<Value> => {
      try {
        const value = await this.followBroadcast(startingBlock, async () =>
          resolve(await this.watchForInclusion(matcher, startingBlock, timeout))
        );

        this.watched = { value };
        this.startMiddlewareSync();

        return value;
      } catch (err) {
        this.handleRunError(err);
      }
    })();

    this.watching = watching;

    try {
      return await watching;
    } finally {
      this.watching = undefined;
    }
  }

  /**
   * @hidden
   *
   * Apply a status the node reports for the broadcast transaction while it is in the pool. What
   *   happens to it in a block is left to the block scan, which is the only thing a `watch` call
   *   needs and the only thing available once tracking is resumed by hash
   */
  private handlePoolStatus({ status }: ISubmittableResult): void {
    if (this.poolUpdatesEnded) {
      return;
    }

    if (status.isFuture) {
      this.updateStatus(TransactionStatus.Future);
    } else if (status.isReady && this.status === TransactionStatus.Future) {
      this.updateStatus(TransactionStatus.Running);
    } else if (status.isDropped || status.isInvalid || status.isUsurped) {
      this.releasePoolUpdates();

      const error = new PolymeshError({ code: ErrorCode.TransactionAborted });

      /*
       * none of these is the last word on the transaction. They are how this node sees it, and a
       *   node it was already passed to can still include it, so a later `watch` is let through to
       *   look
       */
      if (this.abortWatch) {
        // the `watch` in flight rejects with it, which sets the status
        this.abortWatch(error);
      } else {
        // the next `watch` is the first chance to say that it was refused, not just moved along
        if (!status.isDropped) {
          this.poolAbortError = error;
        }

        this.error = error;
        this.updateStatus(TransactionStatus.Aborted);
      }
    } else if (status.isFinalized || status.isFinalityTimeout) {
      // the node sends nothing after these
      this.releasePoolUpdates();
    }
  }

  /**
   * @hidden
   */
  private releasePoolUpdates(): void {
    this.poolUpdatesEnded = true;
    this.stopPoolUpdates?.();
    this.stopPoolUpdates = undefined;
  }

  /**
   * @hidden
   *
   * Route to the polling-style submission for whichever signing path this transaction uses. The
   *   returned function is what actually touches the signer, so that {@link broadcastToChain} can
   *   bound it
   */
  private async buildPollingSubmission(): Promise<() => Promise<PollingSubmission>> {
    const { signingAddress, context } = this;

    await context.assertHasSigningAddress(signingAddress);

    if (isEthDerivedAddress(signingAddress, context.ss58Format)) {
      const { ethSigner, request } = await this.buildEthRequest();

      return this.buildEthPollingSubmission(getEthSubmissionStrategy(ethSigner), request);
    }

    const { txWithArgs, signerOptions } = this.buildNativeSignerData();

    return () => Promise.resolve(this.buildNativePollingSubmission(txWithArgs, signerOptions));
  }

  /**
   * @hidden
   *
   * Turn a finalized receipt into the value the caller gets back, recording it and moving the
   *   transaction to `Succeeded`. Shared by `run` and by the `watch` returned from
   *   {@link broadcast}, so that both produce the same value for the same transaction
   */
  private async resolveResult(receipt: ISubmittableResult): Promise<TransformedReturnValue> {
    this.receipt = receipt;

    const {
      resolver,
      transformer = (val): Promise<TransformedReturnValue> =>
        Promise.resolve(val as unknown as TransformedReturnValue),
    } = this;

    let value: ReturnValue;

    if (isResolverFunction(resolver)) {
      value = await resolver(receipt);
    } else {
      value = resolver;
    }

    this._result = await transformer(value);
    this.updateStatus(TransactionStatus.Succeeded);

    return this._result;
  }

  /**
   * @hidden
   */
  private handleRunError(err: PolymeshError): never {
    const error: PolymeshError = err;

    /*
     * a timeout says nothing about the transaction, so it leaves `error` alone along with the
     *   status. For a transaction that is `InBlock`, `error` goes on saying whether the chain
     *   refused it in that block
     */
    if (error.code !== ErrorCode.TransactionTimeout) {
      this.error = err;
    }

    switch (error.code) {
      case ErrorCode.TransactionAborted: {
        this.updateStatus(TransactionStatus.Aborted);
        break;
      }
      case ErrorCode.TransactionRejectedByUser: {
        this.updateStatus(TransactionStatus.Rejected);
        break;
      }
      case ErrorCode.TransactionTimeout: {
        /*
         * the transaction was not cancelled, the SDK merely stopped waiting for it. Moving to
         *   `Failed` would assert something untrue — it may still be included in a block — so the
         *   last observed status (`Running`, or `InBlock` if it was already seen) stands
         */
        break;
      }
      case ErrorCode.TransactionReverted:
      case ErrorCode.FatalError:
      default: {
        this.updateStatus(TransactionStatus.Failed);
        break;
      }
    }

    throw error;
  }

  /**
   * @hidden
   */
  private markAsRan(): void {
    this.hasRun = true;

    this.startMiddlewareSync();
  }

  /**
   * @hidden
   *
   * Kick off the middleware sync notification. Separate from {@link markAsRan} because
   *   {@link broadcast} marks the transaction as ran without having waited for a block — there is
   *   nothing for the middleware to have synced yet at that point, so the emit waits until `watch`
   *   completes
   */
  private startMiddlewareSync(): void {
    /*
     * We do not await this promise because it is supposed to run in the background, and
     * any errors encountered are emitted. If the user isn't listening, they shouldn't
     * care about middleware (or other) errors anyway
     */
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    this.emitWhenMiddlewareIsSynced();
  }

  /**
   * @hidden
   *
   * Execute the underlying transaction, updating the status where applicable and
   *   throwing any pertinent errors
   */
  private async internalRun(): Promise<ISubmittableResult> {
    const { signingAddress, context } = this;

    await context.assertHasSigningAddress(signingAddress);

    if (isEthDerivedAddress(signingAddress, context.ss58Format)) {
      return this.internalRunEth();
    }

    const { txWithArgs, signerOptions } = this.buildNativeSignerData();

    if (context.supportsSubscription()) {
      return this.runViaSubscription({
        subscribe: callback => txWithArgs.signAndSend(signingAddress, signerOptions, callback),
        getTxHash: () => txWithArgs.hash.toString(),
      });
    }

    return this.runViaPolling(() =>
      Promise.resolve(this.buildNativePollingSubmission(txWithArgs, signerOptions))
    );
  }

  /**
   * @hidden
   *
   * Compose the transaction and assemble the options the native signer is called with. Also moves
   *   the transaction into `Unapproved`, since from here on the signer is what everything waits on
   */
  private buildNativeSignerData(): {
    txWithArgs: SubmittableExtrinsic<'promise', ISubmittableResult>;
    signerOptions: Record<string, unknown>;
  } {
    const { signer, mortality, context } = this;

    // era is how many blocks the transaction remains valid for, `undefined` for default
    const era = mortality.immortal ? 0 : mortality.lifetime?.toNumber();
    const nonce = context.getNonce().toNumber();

    this.updateStatus(TransactionStatus.Unapproved);

    const txWithArgs = this.composeTx();

    const signerOptions = {
      nonce,
      /*
       * allows signers (e.g. Ledger devices signing via the generic app) to return a modified
       *   `signedTransaction`, which is required when signed extensions like `CheckMetadataHash` alter the payload
       */
      withSignedTransaction: true,
      /*
       * a returned `signedTransaction` may only alter signed extensions (e.g. `mode`, `metadataHash`).
       *   The API will reject any submission where the signer changed the call data itself
       */
      allowCallDataAlteration: false,
      ...(signer && { signer }),
      ...(era !== undefined ? { era } : {}),
    };

    return { txWithArgs, signerOptions };
  }

  /**
   * @hidden
   *
   * The native "send once and correlate by hash" submission. Used when the connection has no
   *   subscription support, and by {@link broadcast}, which cannot use the callback-driven
   *   subscription at all since that never yields control back before the transaction resolves
   */
  private buildNativePollingSubmission(
    txWithArgs: SubmittableExtrinsic<'promise', ISubmittableResult>,
    signerOptions: Record<string, unknown>
  ): PollingSubmission {
    const { signingAddress, context } = this;

    return {
      send: async (onPoolStatus): Promise<SubmittedTransaction> => {
        if (onPoolStatus && context.supportsSubscription()) {
          /*
           * signed first, so that the hash is read from the extrinsic that is submitted. A signer
           *   may return a modified `signedTransaction`, whose hash differs from the composed one
           */
          const signedTx = await txWithArgs.signAsync(signingAddress, signerOptions);
          const stopStatusUpdates = await sendWithStatusUpdates(signedTx, onPoolStatus, context);

          return {
            txHash: signedTx.hash.toString(),
            matcher: extrinsicHashMatcher(signedTx.hash),
            ...(stopStatusUpdates && { stopStatusUpdates }),
          };
        }

        /*
         * the resolved hash is used instead of `txWithArgs.hash` because a signer may return a modified
         *   `signedTransaction` (e.g. Ledger devices signing via the generic app), in which case the
         *   submitted extrinsic's hash can differ from the locally composed one
         */
        const submittedTxHash = await txWithArgs.signAndSend(signingAddress, signerOptions);

        return {
          txHash: submittedTxHash.toString(),
          matcher: extrinsicHashMatcher(submittedTxHash),
        };
      },
    };
  }

  /**
   * @hidden
   *
   * @throws `ValidationError` if the caller explicitly requested a mortality setting.
   *   Ethereum transactions have no era; replay protection comes from the nonce and chain id, so
   *   `ProcedureOpts.mortality` is meaningless on this path and silently ignoring a request for
   *   immortality that the transport cannot honour would be worse than a clear error
   */
  private assertMortalitySupportedForEth(): void {
    const { mortality } = this;

    const wasExplicitlySet = mortality.immortal || mortality.lifetime !== undefined;

    if (wasExplicitlySet) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          'Mortality cannot be set for a transaction signed by an Ethereum key. Ethereum transactions have no era; replay protection comes from the nonce and chain id, so they are effectively immortal until the nonce is consumed',
      });
    }
  }

  /**
   * @hidden
   *
   * Ethereum submission strategy: build the request (performing the mandatory dry run
   *   pre-flight), then either broadcast a raw signed transaction from the SDK, or let the
   *   wallet broadcast and correlate the result by scanning blocks for a matching
   *   `revive.ethTransact` extrinsic
   */
  private async internalRunEth(): Promise<ISubmittableResult> {
    const { context } = this;

    const { ethSigner, request } = await this.buildEthRequest();

    const strategy = getEthSubmissionStrategy(ethSigner);

    if (strategy.mode === 'sdkBroadcast' && context.supportsSubscription()) {
      const rawSignedTx = await strategy.signTransaction(request);

      const { subscription } = buildSdkBroadcastSubmission(context, rawSignedTx);

      return this.runViaSubscription(subscription);
    }

    return this.runViaPolling(this.buildEthPollingSubmission(strategy, request));
  }

  /**
   * @hidden
   *
   * The eager half of the Ethereum path: validate, compose the call and perform the mandatory dry
   *   run pre-flight. Deliberately kept out of the broadcast phase — it is chain RPC work, not a
   *   signer interaction, so a failure here is a real error rather than something a timeout should
   *   describe as "state unknown"
   */
  private async buildEthRequest(): Promise<{
    ethSigner: EthSigner;
    request: EthTransactionRequest;
  }> {
    const { context, signingAddress } = this;

    this.assertMortalitySupportedForEth();

    const ethSigner = context.getEthSigner();

    if (!ethSigner) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message:
          'There is no Ethereum signer associated with the SDK instance. Please report this to the Polymesh team',
      });
    }

    this.updateStatus(TransactionStatus.Unapproved);

    const composedTx = this.composeTx();

    const nonceValue = context.getNonce();
    const nonceOverride = nonceValue.isNegative() ? undefined : nonceValue;

    const { request } = await buildEthTransactionRequest({
      context,
      signingAddress,
      composedTx,
      ethSigner,
      ...(nonceOverride ? { nonce: nonceOverride } : {}),
    });

    return { ethSigner, request };
  }

  /**
   * @hidden
   *
   * The deferred half of the Ethereum path. Everything that touches the signer lives in here, so
   *   that the broadcast timeout covers the wallet confirmation prompt in both modes: the raw
   *   signing in `sdkBroadcast`, and the sign-and-send in `walletBroadcast`
   */
  private buildEthPollingSubmission(
    strategy: EthSubmissionStrategy,
    request: EthTransactionRequest
  ): () => Promise<PollingSubmission> {
    const { context } = this;

    if (strategy.mode === 'sdkBroadcast') {
      const { signTransaction } = strategy;

      return async () => {
        const rawSignedTx = await signTransaction(request);

        return buildSdkBroadcastSubmission(context, rawSignedTx).polling;
      };
    }

    /*
     * The wallet broadcasts and returns the Ethereum transaction hash. The SDK submitted
     *   nothing, so there is no extrinsic-status subscription to attach to and the result has to
     *   be located by scanning blocks for the matching `revive.ethTransact` extrinsic
     */
    const walletBroadcastSubmission = buildWalletBroadcastSubmission(
      strategy.sendTransaction,
      request
    );

    return () =>
      Promise.resolve({
        send: async (): Promise<SubmittedTransaction> => {
          const result = await walletBroadcastSubmission.send();
          // set as soon as the hash is known, even if the transaction later reverts or is not found
          this.ethTxHash = result.txHash;

          return result;
        },
      });
  }

  /**
   * @hidden
   *
   * Submit the transaction and track it through a subscription, updating the transaction's
   *   status and block data as the node reports progress. All lifecycle bookkeeping lives here,
   *   so the only thing a submission strategy has to provide is *how* the transaction reaches
   *   the chain
   */
  private runViaSubscription(submission: SubscriptionSubmission): Promise<ISubmittableResult> {
    const { subscribe, getTxHash } = submission;
    // read up front, as the Context throws while a disconnection waits for what is pending
    const { polymeshApi } = this.context;

    return new Promise((resolve, reject) => {
      let settingBlockData = Promise.resolve();
      const gettingUnsub = subscribe(receipt => {
        const { status } = receipt;
        let isLastCallback = false;
        let unsubscribing = Promise.resolve();
        let failureError: PolymeshError | undefined;

        if (status.isFuture) {
          this.updateStatus(TransactionStatus.Future);
        } else if (receipt.isCompleted) {
          // isCompleted implies status is one of: isFinalized, isInBlock or isError
          if (receipt.isInBlock) {
            const inBlockHash = status.asInBlock;
            // if the extrinsic failed due to an on-chain error, we should handle it in a special way
            const inBlockError = this.getReceiptFailure(receipt);
            failureError = inBlockError;
            /*
             * this must be done to ensure that the block hash and number are set before the success event
             *   is emitted, and at the same time. We do not resolve or reject the containing promise until this
             *   one resolves
             */
            settingBlockData = defusePromise(
              polymeshApi.rpc.chain.getBlock(inBlockHash).then(({ block }) => {
                this.blockHash = hashToString(inBlockHash);
                this.blockNumber = u32ToBigNumber(block.header.number.unwrap());

                // we know that the index has to be set by the time the transaction is included in a block
                // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
                this.txIndex = new BigNumber(receipt.txIndex!);
                this.error = inBlockError;
                // with no events to go by, the lack of an error does not mean that it succeeded
                this.succeededInBlock = receipt.internalError ? undefined : !inBlockError;
                this.updateStatus(TransactionStatus.InBlock);
              })
            );

            // extrinsic failed so we can unsubscribe
            isLastCallback = !!failureError;
          } else {
            // isFinalized || isError so we know we can unsubscribe
            isLastCallback = true;
            failureError = receipt.isFinalized ? this.getFinalizedFailure(receipt) : undefined;
          }

          if (isLastCallback) {
            unsubscribing = gettingUnsub.then((unsub: UnsubCallback) => {
              unsub();
            });
          }

          /*
           * Promise chain that handles all sub-promises in this pass through the signAndSend callback.
           * Primarily for consistent error handling
           */
          let finishing = Promise.resolve();

          if (failureError) {
            const error = failureError;

            finishing = Promise.all([settingBlockData, unsubscribing]).then(() => {
              // not a failure if the outcome could not be read
              if (error.code !== ErrorCode.TransactionTimeout) {
                this.succeededInBlock = false;
              }

              reject(error);
            });
          } else if (receipt.isFinalized) {
            finishing = Promise.all([settingBlockData, unsubscribing]).then(() => {
              this.succeededInBlock = true;
              this.handleExtrinsicSuccess(resolve, reject, receipt);
            });
          } else if (receipt.isError) {
            reject(new PolymeshError({ code: ErrorCode.TransactionAborted }));
          }

          finishing.catch((err: Error) => reject(err));
        }
      });

      gettingUnsub
        .then(() => {
          // tx approved by signer
          this.setIsRunningStatus(getTxHash());
        })
        .catch((err: Error) => {
          const error = handleTransactionSubmissionError(err);
          reject(new PolymeshError(error));
        });
    });
  }

  /**
   * @hidden
   *
   * What went wrong with a transaction in its finalized block. This was already reported when the
   *   transaction was first in a block, unless the node did not return the block's events then
   */
  private getFinalizedFailure(receipt: ISubmittableResult): PolymeshError | undefined {
    if (receipt.internalError) {
      return buildUnreadableOutcomeError({
        error: receipt.internalError,
        txHash: this.txHash,
        blockHash: hashToString(receipt.status.asFinalized),
      });
    }

    return this.getReceiptFailure(receipt);
  }

  /**
   * @hidden
   *
   * Submit the transaction, then locate it by scanning the chain's blocks. Used when there is no
   *   extrinsic status subscription to attach to — either because the connection does not support
   *   subscriptions, or because the transaction was broadcast by an Ethereum wallet rather than
   *   by the SDK
   */
  private async runViaPolling(
    getSubmission: () => Promise<PollingSubmission>
  ): Promise<ISubmittableResult> {
    const startingBlock = await this.context.getLatestBlock();

    const { matcher } = await this.broadcastToChain(getSubmission);

    return this.followBroadcast(startingBlock, () =>
      this.watchForInclusion(matcher, startingBlock)
    );
  }

  /**
   * @hidden
   *
   * Do what is left once the transaction has been broadcast. The client being disconnected says nothing
   *   about the transaction, which can still be included, so that is reported as running out of time is:
   *   with what it takes to find the transaction, and without moving it to `Failed`
   *
   * @throws `TransactionTimeout` if the client is disconnected first
   */
  private async followBroadcast<Value>(
    startingBlock: BigNumber | undefined,
    follow: () => Promise<Value>
  ): Promise<Value> {
    try {
      return await follow();
    } catch (err) {
      if (!isDisconnectedError(err)) {
        throw err;
      }

      throw buildScanTimeoutError(
        'The client was disconnected before the result of the transaction was known. It has not been cancelled and may still be included — it can be tracked by hash with `network.watchTransaction` from a new client',
        { lastError: err },
        {
          txHash: this.txHash,
          ethTxHash: this.ethTxHash,
          // not known if the block of a final transaction could not be read
          ...(startingBlock && { startingBlock }),
        }
      );
    }
  }

  /**
   * @hidden
   *
   * Hand the transaction to its signer and get it broadcast, yielding the hash it can be looked up
   *   by and the predicate that recognizes it in a block. This is the phase a wallet confirmation
   *   prompt happens in, so it is what `submission.broadcastTimeout` bounds
   *
   * @throws `TransactionTimeout` if the signer does not broadcast in time. Note this says nothing
   *   about whether the transaction was broadcast — only that the SDK gave up waiting to hear
   */
  private async broadcastToChain(
    getSubmission: () => Promise<PollingSubmission>,
    onPoolStatus?: (receipt: ISubmittableResult) => void
  ): Promise<SubmittedTransaction> {
    const {
      submissionOpts: { broadcastTimeout },
    } = this;

    const sending = (async (): Promise<SubmittedTransaction> => {
      const submission = await getSubmission();

      return submission.send(onPoolStatus);
    })();

    /*
     * if the signer answers after the wait for it has ended, nothing is left to hear what the node
     *   reports about the transaction, so the subscription that came with it is closed
     */
    let hasGivenUp = false;
    sending
      .then(({ stopStatusUpdates }) => {
        if (hasGivenUp) {
          stopStatusUpdates?.();
        }
      })
      .catch(noop);

    const result = await withTimeout(
      sending,
      broadcastTimeout,
      () =>
        new PolymeshError({
          code: ErrorCode.TransactionTimeout,
          message:
            'The signer did not broadcast the transaction within the allotted time. It was not cancelled — whether it ends up being broadcast is unknown, so check before submitting again, or the same transaction may be submitted twice',
          data: { broadcastTimeout },
        })
    ).catch((err: Error) => {
      /*
       * a timeout is already a well formed error describing exactly what happened. Only genuine
       *   submission failures need translating (e.g. a signer cancellation)
       */
      if (err instanceof PolymeshError && err.code === ErrorCode.TransactionTimeout) {
        hasGivenUp = true;

        throw err;
      }

      throw handleTransactionSubmissionError(err);
    });

    this.setIsRunningStatus(result.txHash);

    return result;
  }

  /**
   * @hidden
   *
   * Locate the broadcast transaction by scanning blocks, updating this transaction's block data as
   *   it goes. Bounded by `submission.watchTimeout`, or by the `timeout` passed to the `watch`
   *   returned from {@link broadcast}, which takes precedence
   *
   * @throws `TransactionTimeout` if the transaction is not found in time. The transaction is
   *   unaffected by this and may still be included in a block afterwards
   */
  private async watchForInclusion(
    matcher: ExtrinsicMatcher,
    startingBlock: BigNumber,
    timeout?: number | undefined
  ): Promise<ISubmittableResult> {
    const { context, submissionOpts } = this;

    const watchTimeout = timeout ?? submissionOpts.watchTimeout;

    /*
     * report inclusion, and whether the transaction failed, as soon as it lands in a block, rather
     *   than leaving the caller with no feedback for the whole finalization window. This matters
     *   most for an Ethereum transaction the wallet broadcast, where block scanning is the only
     *   signal available
     *
     * the scan is stopped when the wait ends, but a read already under way then still completes.
     *   What it finds is ignored, or a retried `watch` would have two scans reporting the same block
     */
    let isWatching = true;

    const onInBlock = ({
      blockHash,
      blockNumber,
      txIndex,
      error,
    }: TransactionInclusionInfo): void => {
      if (!isWatching) {
        return;
      }

      this.blockHash = blockHash;
      this.blockNumber = blockNumber;
      this.txIndex = new BigNumber(txIndex);
      // cleared if the transaction moved from a block where it failed to one where it did not
      this.error = error;
      this.succeededInBlock = !error;
      this.updateStatus(TransactionStatus.InBlock);
    };

    // rejects if the node reports that it dropped the transaction from its pool
    const aborting = new Promise<never>((_resolve, reject) => {
      this.abortWatch = reject;
    });

    /*
     * subscribing is strictly better where the connection allows it: blocks arrive as they are
     *   produced instead of on a poll tick, and it removes a repeating `getHeader`/`getBlock`
     *   cycle per in-flight transaction. Polling remains the fallback for HTTP connections, which
     *   is what it was always intended for
     */
    /*
     * a timeout the caller chose is the only bound on the scan, which is stopped when the wait
     *   ends. With none, the scan gives up by itself after its default wait
     */
    const stopScanning = new AbortController();
    const { signal } = stopScanning;
    const isBounded = watchTimeout !== undefined;
    const progress: ScanProgress = {};

    const scan = context.supportsSubscription()
      ? subscribeForTransactionFinalization(matcher, startingBlock, context, onInBlock, {
          signal,
          progress,
          ...(isBounded && { maxFinalizedBlocks: Infinity }),
        })
      : pollForTransactionFinalization(
          matcher,
          startingBlock,
          context,
          { signal, progress, ...(isBounded && { maxAttempts: Infinity }) },
          onInBlock
        );

    // however the wait ends, the error says where tracking can be resumed from
    const buildTimeoutError = (): PolymeshError =>
      buildScanTimeoutError(
        'The transaction was broadcast but was not found in a finalized block within the allotted time. It has not been cancelled and may still be included — it can be tracked by hash with `network.watchTransaction`',
        progress,
        {
          txHash: this.txHash,
          ethTxHash: this.ethTxHash,
          startingBlock,
          watchTimeout,
        }
      );

    const scanning = describeScanTimeout(scan, buildTimeoutError);

    const finalizedReceipt = await withTimeout(
      Promise.race([scanning, aborting]),
      watchTimeout,
      buildTimeoutError
    ).finally(() => {
      isWatching = false;
      this.abortWatch = undefined;
      stopScanning.abort();
    });

    this.releasePoolUpdates();

    this.blockHash = hashToString(finalizedReceipt.status.asFinalized);
    this.blockNumber = u32ToBigNumber(finalizedReceipt.blockNumber!);
    this.txIndex = new BigNumber(finalizedReceipt.txIndex!);

    // if the extrinsic failed due to an on-chain error, we should handle it in a special way
    const failureError = this.getReceiptFailure(finalizedReceipt);
    this.succeededInBlock = !failureError;

    if (failureError) {
      throw failureError;
    }

    // a failure seen in a block that was later replaced does not apply to the finalized one
    this.error = undefined;

    return finalizedReceipt;
  }

  /**
   * @hidden
   *
   * Inspect a receipt for an on-chain failure, returning the corresponding error if the
   *   transaction did not succeed. Checks both `system.ExtrinsicFailed` (the native path) and
   *   `revive.EthExtrinsicRevert` (the Ethereum signing path, where the outer extrinsic reports
   *   success even when the inner dispatch failed)
   */
  protected getReceiptFailure(receipt: ISubmittableResult): PolymeshError | undefined {
    return getExtrinsicFailure(receipt);
  }

  /**
   * Subscribe to status changes
   *
   * @param listener - callback function that will be called whenever the status changes
   *
   * @returns unsubscribe function
   */
  public onStatusChange(
    listener: (transaction: GenericPolymeshTransaction<ReturnValue, TransformedReturnValue>) => void
  ): UnsubCallback {
    const { emitter } = this;

    emitter.on(Event.StatusChange, listener);

    return (): void => {
      emitter.removeListener(Event.StatusChange, listener);
    };
  }

  /**
   * Retrieve a breakdown of the fees required to run this transaction, as well as the Account responsible for paying them
   *
   * @param asProposal - When `true` (default), treats the transaction as a MultiSig proposal if the signing account is a MultiSig signer.
   *   When `false`, treats the transaction as a direct transaction from the signing account, ignoring the MultiSig.
   *
   * @note these values might be inaccurate if the transaction is run at a later time. This can be due to a governance vote or other
   *   chain related factors (like modifications to a specific subsidizer relationship or a chain upgrade)
   * @note for a transaction signed by an Ethereum key, the `gas` component is derived from
   *   `ethGas * gasPrice / nativeToEthRatio` (a dry run over the `revive` pallet) rather than
   *   `payment_queryInfo`, and so may differ slightly from the equivalent native call
   */
  public async getTotalFees(asProposal = true): Promise<PayingAccountFees> {
    const { signingAddress, context } = this;

    const composedTx = this.composeTxForFees(asProposal);

    const isEthSigner = isEthDerivedAddress(signingAddress, context.ss58Format);

    const gettingGas: Promise<BigNumber> = isEthSigner
      ? dryRunEthTransaction(context, signingAddress, composedTx).then(({ rawEthGas, gasPrice }) =>
          calculateEthGasFee(rawEthGas, gasPrice, getNativeToEthRatio(context))
        )
      : composedTx
          .paymentInfo(signingAddress)
          .then(({ partialFee }) => balanceToBigNumber(partialFee));

    const getPayingAccountData = async (): Promise<PayingAccountFees['payingAccountData']> => {
      const payingAccount = await this.getPayingAccount(asProposal);
      const { free: balance } = await payingAccount.account.getBalance();

      return { ...payingAccount, balance };
    };

    // awaited together, since a rejection that comes while another is awaited would be unhandled
    const [gas, protocol, payingAccountData] = await Promise.all([
      gettingGas,
      this.getProtocolFees(),
      getPayingAccountData(),
    ]);

    return {
      fees: {
        protocol,
        gas,
        total: protocol.plus(gas),
      },
      payingAccountData,
    };
  }

  /**
   * Subscribe to the results of this transaction being processed by the indexing service (and as such, available to the middleware)
   *
   * @param listener - callback function that will be called whenever the middleware is updated with the latest data.
   *   If there is an error (timeout or middleware offline) it will be passed to this callback
   *
   * @note this event will be fired even if the queue fails
   * @returns unsubscribe function
   * @throws if the middleware wasn't enabled when instantiating the SDK client
   */
  public onProcessedByMiddleware(listener: (err?: PolymeshError) => void): UnsubCallback {
    const { context, emitter } = this;

    if (!context.isMiddlewareEnabled()) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message: 'Cannot subscribe without an enabled middleware connection',
      });
    }

    emitter.on(Event.ProcessedByMiddleware, listener);

    return (): void => {
      emitter.removeListener(Event.ProcessedByMiddleware, listener);
    };
  }

  /**
   * @hidden
   */
  private setIsRunningStatus(txHash: string): void {
    this.txHash = txHash;
    this.updateStatus(TransactionStatus.Running);
  }

  /**
   * Get the latest processed block from the database
   *
   * @note uses the middleware
   */
  private async getLatestBlockFromMiddleware(): Promise<BigNumber> {
    const { context } = this;

    const {
      data: {
        blocks: { nodes },
      },
    } = await context.queryMiddleware<Ensured<Query, 'blocks'>>(latestBlockQuery());

    const block = nodes[0]!;

    const { blockId: processedBlock } = block;

    return new BigNumber(processedBlock);
  }

  /**
   * Poll the middleware every 2 seconds to see if it has already processed the
   *   block that reflects the changes brought on by this transaction being run. If so,
   *   emit the corresponding event. After 5 retries (or if the middleware can't be reached),
   *   the event is emitted with an error
   *
   * @note uses the middleware
   */
  private async emitWhenMiddlewareIsSynced(): Promise<void> {
    const { context, emitter } = this;

    try {
      if (!context.isMiddlewareEnabled()) {
        return;
      }

      const blockNumber = await context.getLatestBlock();

      for (let i = 0; i < 6; i++) {
        // polls the middleware, waiting between attempts, so the attempts run one after another
        const processedBlock = await this.getLatestBlockFromMiddleware(); // NOSONAR
        if (blockNumber.lte(processedBlock)) {
          emitter.emit(Event.ProcessedByMiddleware);
          break;
        }

        if (i === 5) {
          emitter.emit(
            Event.ProcessedByMiddleware,
            new PolymeshError({
              code: ErrorCode.MiddlewareError,
              message: `Middleware has not synced after ${i} attempts`,
            })
          );
        }

        await delay(2000); // NOSONAR
      }
    } catch (err) {
      /* istanbul ignore next: extreme edge case */
      emitter.emit(
        Event.ProcessedByMiddleware,
        new PolymeshError({
          code: ErrorCode.UnexpectedError,
          message: err.message || 'Unexpected error',
        })
      );
    }
  }

  /**
   * @hidden
   */
  protected updateStatus(status: TransactionStatus): void {
    const { emitter } = this;
    this.status = status;

    /* eslint-disable default-case */
    switch (status) {
      case TransactionStatus.Idle:
      case TransactionStatus.Unapproved:
      case TransactionStatus.Running:
      case TransactionStatus.InBlock:
      case TransactionStatus.Future:
      case TransactionStatus.Succeeded: {
        emitter.emit(Event.StatusChange, this);
        return;
      }
      case TransactionStatus.Rejected:
      case TransactionStatus.Aborted:
      case TransactionStatus.Failed: {
        emitter.emit(Event.StatusChange, this, this.error);
      }
    }
    /* eslint-enable default-case */
  }

  /**
   * Return whether the transaction can be subsidized. If the result is false
   *   AND the caller is being subsidized by a third party, the transaction can't be executed and trying
   *   to do so will result in an error
   *
   * @note this depends on the type of transaction itself (e.g. `staking.bond` can't be subsidized, but `asset.createAsset` can).
   *   A MultiSig proposal always can, whatever it proposes
   */
  public abstract supportsSubsidy(): void;

  /**
   * @hidden
   *
   * Asserts whether the transaction can be subsidized.
   *
   * @throws if transaction cannot be subsidized
   */
  protected abstract assertTransactionSupportsSubsidy(): void;

  /**
   * @hidden
   *
   * Compose a Transaction Object with arguments that can be signed
   */
  protected abstract composeTx(): SubmittableExtrinsic<'promise', ISubmittableResult>;

  /* istanbul ignore next: there is no way of reaching this path currently */
  /**
   * @hidden
   *
   * Return whether the transaction ignores any existing subsidizer relationships, so that the
   *   Account that would pay without them always does
   */
  protected ignoresSubsidy(): boolean {
    /*
     * since we don't know anything about the transaction, a safe default is
     *   to assume it doesn't ignore subsidies
     */
    return false;
  }

  /**
   * Return this transaction's protocol fees. These are extra fees charged for
   *   specific operations on the chain. Not to be confused with network fees (which
   *   depend on the complexity of the operation), protocol fees are set by governance and/or
   *   chain upgrades
   */
  public abstract getProtocolFees(): Promise<BigNumber>;

  /**
   * @hidden
   */
  protected handleExtrinsicSuccess(
    resolve: (value: ISubmittableResult | PromiseLike<ISubmittableResult>) => void,
    _reject: (reason?: unknown) => void,
    receipt: ISubmittableResult
  ): void {
    resolve(receipt);
  }

  /**
   * @hidden
   *
   * Run the procedure's own last checks, and check that the fees are covered
   */
  private async assertCanRun(asProposal: boolean): Promise<void> {
    let gettingFees: Promise<PayingAccountFees> | undefined;

    // read once, and not before the procedure's checks ask for them
    const getTotalFees = (): Promise<PayingAccountFees> => {
      gettingFees ??= this.getTotalFees();

      return gettingFees;
    };

    await this.preRunValidation?.({ asProposal, getTotalFees });

    this.assertFeesCovered(await getTotalFees());
  }

  /**
   * @hidden
   *
   * Check if balances and allowances (both third party and signing Account)
   *   are sufficient to cover this transaction's fees
   */
  private assertFeesCovered({ fees: { total }, payingAccountData }: PayingAccountFees): void {
    const { type, balance } = payingAccountData;

    if (type === PayingAccountType.Subsidy) {
      const { allowance } = payingAccountData;

      this.assertTransactionSupportsSubsidy();

      if (allowance.lt(total)) {
        throw new PolymeshError({
          code: ErrorCode.UnmetPrerequisite,
          message: "Insufficient subsidy allowance to pay this transaction's fees",
          data: {
            allowance,
            fees: total,
          },
        });
      }
    }

    const accountDescriptions = {
      [PayingAccountType.Caller]: 'caller',
      [PayingAccountType.Other]: 'paying third party',
      [PayingAccountType.Subsidy]: 'subsidizer',
      [PayingAccountType.MultiSigCreator]: "MultiSig creator's primary",
    };

    if (balance.lt(total)) {
      throw new PolymeshError({
        code: ErrorCode.InsufficientBalance,
        message: `The ${accountDescriptions[type]} Account does not have enough POLYX balance to pay this transaction's fees`,
        data: {
          balance: balance.toString(),
          fees: total.toString(),
          address: payingAccountData.account.address,
        },
      });
    }
  }

  /**
   * returns the transaction result - this is the same value as the Promise run returns
   * @note it is generally preferable to `await` the `Promise` returned by { @link base/PolymeshTransactionBase!PolymeshTransactionBase.run | transaction.run() } instead of reading this property
   *
   * @throws if the { @link base/PolymeshTransactionBase!PolymeshTransactionBase.isSuccess | transaction.isSuccess } property is false — be sure to check that before accessing!
   */
  get result(): TransformedReturnValue {
    if (this.isSuccess && !this.multiSig) {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      return this._result!;
    } else {
      throw new PolymeshError({
        code: ErrorCode.General,
        message:
          'The result of the transaction was checked before it has been completed. property `result` should only be read if transaction `isSuccess` property is true',
      });
    }
  }

  /**
   * Returns the call the signer will be asked to sign, so it can be shown before the transaction is
   *   run. A batch is one call that has the others in it, and so is a MultiSig proposal
   *
   * @param opts.expiry - the expiry that will be given to {@link runAsProposal} or
   *   {@link broadcastAsProposal}, since it is part of the call. If left out, any
   *   `multiSigOpts.expiry` the transaction was prepared with applies, as it does there. Has no
   *   effect if the transaction is not a proposal, or has already been run
   *
   * @throws if the transaction is a proposal, and its expiry is not a valid date in the future
   *
   * @note a MultiSig signer's transaction is returned as the proposal {@link runAsProposal} makes, unless it is
   *   to approve or reject a proposal, which the signer sends itself. For the call the signer makes as its own
   *   key, prepare the transaction with the `actAsSigningKey` option
   * @note the nonce, mortality and tip are not part of the call. Use {@link toSignablePayload} or
   *   {@link toEthSignablePayload} for something that can be signed
   */
  public async toSignableCall(opts?: MultiSigProcedureOpt): Promise<SignableCall> {
    const { context, hasRun, multiSig, multiSigOpts, signingAddress } = this;

    // the expiry of a proposal that was already made can have passed, and can no longer be changed
    const { method } = this.wrapProposalIfNeeded(
      this.getBaseTransaction(),
      multiSig && !hasRun ? this.getProposalOpts(opts) : multiSigOpts
    );

    return {
      humanReadable: method.toHuman() as AnyJson,
      data: method.toHex(),
      to: isEthDerivedAddress(signingAddress, context.ss58Format)
        ? await context.getEthRuntimePalletsAddress()
        : null,
    };
  }

  /**
   * Returns a representation intended for offline signers.
   *
   * @param metadata - Additional information attached to the payload, such as IDs or memos about the transaction
   * @param asProposal - When `true` (default), treats the transaction as a MultiSig proposal if the signing account is a MultiSig signer.
   *   `false` is only for a transaction that isn't one
   *
   * @throws if `asProposal` is `false` and the transaction was prepared for a MultiSig. Whom a transaction is for is decided
   *   when it is prepared: pass `actAsSigningKey` there to get one that the signing Account makes as itself
   * @throws if the transaction is a proposal prepared with a `multiSigOpts.expiry` that is not in the future
   *
   * @note Usually `.run()` should be preferred due to is simplicity.
   *
   * @note When using this method, details like account nonces, and transaction mortality require extra consideration. Generating a payload for offline sign implies asynchronicity. If using this API, be sure each procedure is created with the correct nonce, accounting for in flight transactions, and the lifetime is sufficient.
   *
   */
  public async toSignablePayload(
    metadata: Record<string, string> = {},
    asProposal = true
  ): Promise<TransactionPayload> {
    const {
      mortality,
      signingAddress,
      multiSig,
      context,
      context: { polymeshApi },
    } = this;

    if (multiSig && !asProposal) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          'The transaction was prepared for a MultiSig, so it can only be signed as a proposal. To have the signing Account make it as itself, prepare it with the `actAsSigningKey` option',
        data: { signingAddress, multiSigAddress: multiSig.address },
      });
    }

    if (isEthDerivedAddress(signingAddress, context.ss58Format)) {
      throw new PolymeshError({
        code: ErrorCode.NotSupported,
        message:
          'A SCALE `SignerPayload` cannot be produced for a transaction signed by an Ethereum key, since an Ethereum key cannot sign it. Use `toEthSignablePayload` instead',
        data: { signingAddress },
      });
    }

    if (asProposal) {
      this.assertPreparedExpiryValid();
    }

    const tx = this.composeTxForFees(asProposal);

    const [tipHash, latestBlockNumber] = await Promise.all([
      polymeshApi.rpc.chain.getFinalizedHead(),
      context.getLatestBlock(),
    ]);

    let nonce: number = context.getNonce().toNumber();
    if (nonce < 0) {
      const nextIndex = await polymeshApi.call.accountNonceApi.accountNonce(signingAddress);
      nonce = nextIndex.toNumber();
    }

    let era;
    let blockHash;
    if (mortality.immortal) {
      blockHash = polymeshApi.genesisHash.toString();
      era = '0x00';
    } else {
      era = context.createType('ExtrinsicEra', {
        current: latestBlockNumber.toNumber(),
        period: mortality.lifetime?.toNumber() ?? DEFAULT_LIFETIME_PERIOD,
      });

      blockHash = tipHash.toString();
    }

    const payloadData = {
      address: signingAddress,
      method: tx,
      nonce,
      genesisHash: polymeshApi.genesisHash.toString(),
      blockHash,
      specVersion: polymeshApi.runtimeVersion.specVersion,
      transactionVersion: polymeshApi.runtimeVersion.transactionVersion,
      runtimeVersion: polymeshApi.runtimeVersion,
      version: polymeshApi.extrinsicVersion,
      era,
    };

    const rawSignerPayload = context.createType('SignerPayload', payloadData);

    return {
      payload: rawSignerPayload.toPayload(),
      rawPayload: rawSignerPayload.toRaw(),
      method: tx.toHex(),
      metadata,
      multiSig: multiSig?.address ?? null,
    };
  }

  /**
   * Returns a representation intended for offline/detached signing of a transaction signed by an
   *   Ethereum-derived Account. Unlocks Fireblocks / KMS / HSM / air-gapped custody flows: the
   *   caller signs the returned `transaction` and submits the raw signed bytes via
   *   {@link api/client/Network!Network.submitEthTransaction | sdk.network.submitEthTransaction}
   *
   * @param metadata - Additional information attached to the payload, such as IDs or memos about the transaction
   * @param opts.eip1559 - whether to build an EIP-1559 (type 2) transaction. Defaults to `true`;
   *   pass `false` for a custody service or hardware signer that can only encode legacy (type 0)
   *   transactions
   *
   * @note no Signing Manager is required. The whole point of this method is detached signing, so
   *   it must work on an SDK instance connected without one — the payload is built entirely from
   *   chain state and the signing address
   * @note every field of `transaction` is 0x-prefixed hex, never a number or bigint — the only
   *   encoding that survives being serialized and sent to a remote signer. ethers and viem both
   *   need it converted first; `@polymeshassociation/eth-signing-manager` exports
   *   `toEthersTransaction` / `toViemTransaction` for that, usable without the manager itself
   *
   * @throws `ValidationError` if the signing Account is not Ethereum-derived
   * @throws if the transaction is a proposal prepared with a `multiSigOpts.expiry` that is not in the future
   */
  public async toEthSignablePayload(
    metadata: Record<string, string> = {},
    opts: { eip1559?: boolean } = {}
  ): Promise<EthTransactionPayload> {
    const { signingAddress, context } = this;
    const { eip1559 = true } = opts;

    if (!isEthDerivedAddress(signingAddress, context.ss58Format)) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          '`toEthSignablePayload` can only be used for a transaction signed by an Ethereum-derived Account. Use `toSignablePayload` instead',
        data: { signingAddress },
      });
    }

    this.assertPreparedExpiryValid();

    const composedTx = this.composeTxForFees(true);

    const nonceValue = context.getNonce();
    const nonceOverride = nonceValue.isNegative() ? undefined : nonceValue;

    const transaction = await buildDetachedEthTransactionRequest(
      context,
      signingAddress,
      composedTx,
      eip1559,
      nonceOverride
    );

    const tag = transactionHexToTxTag(transaction.data, context);
    const args = context.getTransactionArguments({ tag });

    return { transaction, tag, args, metadata };
  }

  /**
   * returns true if transaction has completed successfully
   */
  get isSuccess(): boolean {
    return this.status === TransactionStatus.Succeeded;
  }

  /**
   * @hidden
   *
   * Retrieve the Account that would pay fees for the transaction if it was run at this moment, as well as the total amount that can be
   *   charged to it (allowance) in case of a subsidy
   *
   * @param asProposal - When `true` (default), uses MultiSig payer if the signing account is a MultiSig signer.
   *   When `false`, uses the signing account directly, ignoring the MultiSig.
   *
   * @note the paying Account might change if, before running the transaction, the caller Account enters (or leaves)
   *   a subsidizer relationship. A governance vote or chain upgrade could also cause the value to change between the time
   *   this method is called and the time the transaction is run
   */
  private async getPayingAccount(asProposal: boolean): Promise<PayingAccount> {
    const { paidForBy, multiSig, context, signingAddress } = this;

    /*
     * The chain charges for a proposal by its `multiSig.createProposal` call, whatever is proposed:
     *   to the MultiSig's payer, or the MultiSig itself if it has none. Neither who would pay for
     *   the proposed transaction nor a subsidy of the signer has a part in it
     */
    if (multiSig && asProposal) {
      return this.applySubsidy(await this.getMultiSigPayingAccount(multiSig));
    }

    /*
     * Before Polymesh 8.1.1 an Ethereum-derived Account always paid its own fees: `revive.ethTransact`
     *   is a bare extrinsic, so neither `paidForBy` nor a subsidy reached the chain's fee pipeline.
     *   From 8.1.1 the runtime puts an Ethereum transaction through that pipeline, attributing its
     *   fee exactly as it would a native transaction's
     */
    const paysOwnFees =
      isEthDerivedAddress(signingAddress, context.ss58Format) &&
      !context.supportsEthFeeDelegation();

    let payingAccount: PayingAccount = {
      account: context.getSigningAccount(),
      type: PayingAccountType.Caller,
    };

    if (paysOwnFees) {
      return payingAccount;
    }

    if (paidForBy) {
      const account =
        paidForBy instanceof Account ? paidForBy : (await paidForBy.getPrimaryAccount()).account;

      payingAccount = { type: PayingAccountType.Other, account };
    }

    return this.ignoresSubsidy() ? payingAccount : this.applySubsidy(payingAccount);
  }

  /**
   * @hidden
   *
   * The chain looks for a subsidy of whichever Account a transaction is charged to, which isn't always
   *   the caller. If there is one its subsidizer pays, even when the allowance left is too small
   */
  private async applySubsidy(payingAccount: PayingAccount): Promise<PayingAccount> {
    const subsidyWithAllowance = await this.context.accountSubsidy(payingAccount.account);

    if (!subsidyWithAllowance) {
      return payingAccount;
    }

    const {
      subsidy: { subsidizer: account },
      allowance,
    } = subsidyWithAllowance;

    return {
      type: PayingAccountType.Subsidy,
      account,
      allowance,
    };
  }

  /**
   * @hidden
   *
   * Retrieve the Account that pays for a proposal made to `multiSig`: its payer's primary key,
   *   falling back to the MultiSig itself when there is no payer, or the payer has no primary
   *   Account to charge (e.g. no Identity)
   */
  private async getMultiSigPayingAccount(multiSig: MultiSig): Promise<PayingAccount> {
    const payingAccount: PayingAccount = {
      type: PayingAccountType.Caller,
      account: multiSig,
    };

    const multiId = await multiSig.getPayer();

    if (!multiId) {
      return payingAccount;
    }

    try {
      const { account } = await multiId.getPrimaryAccount();

      return {
        account,
        type: PayingAccountType.MultiSigCreator,
      };
    } catch {
      return payingAccount;
    }
  }

  /**
   * Wrap a transaction with a multiSig proposal if the signer is a multiSig signer
   */
  protected wrapProposalIfNeeded(
    tx: SubmittableExtrinsic<'promise', ISubmittableResult>,
    multiSigOpts = this.multiSigOpts
  ): SubmittableExtrinsic<'promise', ISubmittableResult> {
    const {
      context,
      context: {
        polymeshApi: {
          tx: { multiSig },
        },
      },
      multiSig: actingMultiSig,
      signingAddress,
    } = this;

    if (actingMultiSig) {
      /*
       * Before Polymesh 8.1.1 the chain did not attribute an Ethereum transaction's fee to the
       *   MultiSig's payer, which `getPayingAccount` reports for a proposal, so an Ethereum key
       *   could not sign for a MultiSig on the terms the SDK describes
       */
      if (
        isEthDerivedAddress(signingAddress, context.ss58Format) &&
        !context.supportsEthFeeDelegation()
      ) {
        throw new PolymeshError({
          code: ErrorCode.NotSupported,
          message:
            'Using an Ethereum-derived Account as a MultiSig signer requires Polymesh 8.1.1 or later',
        });
      }

      const rawMultiSigId = stringToAccountId(actingMultiSig.address, context);
      const rawExpiry = optionize(dateToMoment)(multiSigOpts.expiry, context);

      return multiSig.createProposal(rawMultiSigId, tx, rawExpiry);
    }

    return tx;
  }

  /**
   * @hidden
   *
   * Compose a transaction for fee calculation or payload generation, conditionally wrapping as a proposal
   *
   * @param asProposal - When `true` (default), wraps the transaction as a proposal if the signing account is a MultiSig signer.
   *   When `false`, returns the unwrapped transaction.
   */
  protected composeTxForFees(
    asProposal: boolean
  ): SubmittableExtrinsic<'promise', ISubmittableResult> {
    // Get the base transaction without wrapping
    const baseTx = this.getBaseTransaction();

    if (asProposal) {
      return this.wrapProposalIfNeeded(baseTx);
    }

    return baseTx;
  }

  /**
   * @hidden
   *
   * Get the base transaction without any proposal wrapping
   *
   * @param start - in a batch, index of the first of its transactions to include
   * @param end - in a batch, index after the last of its transactions to include
   */
  protected abstract getBaseTransaction(
    start?: number,
    end?: number
  ): SubmittableExtrinsic<'promise', ISubmittableResult>;

  /**
   * @hidden
   *
   * Get how many parts of this transaction, counting from the first one given, fit in one transaction
   *
   * @param offsets - where each part starts among the transactions of a batch, and where the last one
   *   ends. A part is counted whole or not at all
   */
  public async getFittingCount(offsets: number[]): Promise<number> {
    let fitting = 0;
    let ceiling = offsets.length - 1;
    // most batches fit whole, so that is tried first
    let size = ceiling;
    let attempts = 0;

    while (fitting < ceiling) {
      // each size to try depends on what the last one uses
      const usage = await this.getCapacityUsage(offsets[0]!, offsets[size]!); // NOSONAR
      attempts += 1;

      if (usage.lte(1)) {
        fitting = size;
      } else {
        ceiling = size - 1;
      }

      /*
       * if the parts are alike, each uses the same and a few estimates find the answer. If they are
       *   not, halving what is left does
       */
      const next =
        attempts <= 3
          ? new BigNumber(size).dividedToIntegerBy(usage).toNumber()
          : Math.ceil((fitting + ceiling) / 2);

      size = clamp(next, fitting + 1, ceiling);
    }

    return fitting;
  }

  /**
   * @hidden
   *
   * How much of what the chain has room for in one transaction is used, where more than 1 does not fit
   */
  private async getCapacityUsage(start: number, end: number): Promise<BigNumber> {
    const {
      signingAddress,
      context: {
        ss58Format,
        polymeshApi: {
          consts: { system, revive: reviveConsts, utility: utilityConsts },
          tx: { revive, utility },
        },
      },
    } = this;

    const callsUsage = new BigNumber(end - start).div(
      u32ToBigNumber(utilityConsts.batchedCallsLimit)
    );

    // there is no need to compose it, which takes long for a very large batch
    if (callsUsage.gt(1)) {
      return callsUsage;
    }

    const composedTx = this.wrapProposalIfNeeded(this.getBaseTransaction(start, end));

    const lengthUsage = new BigNumber(composedTx.encodedLength).div(
      MAX_TRANSACTION_SIZE * BATCH_CAPACITY_RATIO
    );

    // there is no need to have the node measure it
    if (lengthUsage.gt(1)) {
      return lengthUsage;
    }

    const parts = [composedTx];
    let ratio = new BigNumber(BATCH_CAPACITY_RATIO);

    if (isEthDerivedAddress(signingAddress, ss58Format)) {
      /*
       * the call that carries it on chain weighs more the longer it is. That is measured around an empty
       *   batch, so that the transactions are not sent to the node twice in one request
       */
      parts.push(revive.ethSubstrateCall(utility.batchAll([]), composedTx.method.toHex()));
      ratio = ratio.times(u128ToBigNumber(reviveConsts.maxEthExtrinsicWeight).shiftedBy(-18));
    }

    const measured = await Promise.all(parts.map(part => part.paymentInfo(signingAddress)));

    // set for every class but `mandatory`, which only the block producer uses
    const maxWeight = system.blockWeights.perClass.normal.maxExtrinsic.unwrap();

    const weightUsages = (['refTime', 'proofSize'] as const).map(dimension =>
      BigNumber.sum(
        ...measured.map(({ weight }) => u64ToBigNumber(weight[dimension].unwrap()))
      ).div(u64ToBigNumber(maxWeight[dimension].unwrap()).times(ratio))
    );

    return BigNumber.max(callsUsage, lengthUsage, ...weightUsages);
  }
}
