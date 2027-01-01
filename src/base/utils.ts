import { SubmittableResult } from '@polkadot/api';
import { SubmittableExtrinsic } from '@polkadot/api/types';
import { GenericExtrinsic, getTypeDef, u32 } from '@polkadot/types';
import { DispatchError, Hash, Header, SignedBlock } from '@polkadot/types/interfaces';
import { SpRuntimeDispatchError } from '@polkadot/types/lookup';
import { ISubmittableResult, RegistryError, TypeDef, TypeDefInfo } from '@polkadot/types/types';
import { polymesh } from '@polymeshassociation/polymesh-types/polkadot/definitions';
import { BigNumber } from 'bignumber.js';
import { noop, takeWhile } from 'lodash';

import { Context, PolymeshError } from '~/internal';
import { extrinsicByHash } from '~/middleware/queries/extrinsics';
import { Query } from '~/middleware/types';
import {
  ArrayTransactionArgument,
  ComplexTransactionArgument,
  ErrorCode,
  ModuleName,
  MultiSigTx,
  PlainTransactionArgument,
  SimpleEnumTransactionArgument,
  TransactionArgument,
  TransactionArgumentType,
  TxTag,
  TxTags,
  UnsubCallback,
} from '~/types';
import { Ensured } from '~/types/utils';
import { ROOT_TYPES } from '~/utils/constants';
import { bigNumberToU32, createRawExtrinsicStatus, u32ToBigNumber } from '~/utils/conversion';
import { delay, filterEventRecords, withTimeout } from '~/utils/internal';

const { types } = polymesh;

const getRootType = (
  type: string
):
  | PlainTransactionArgument
  | ArrayTransactionArgument
  | SimpleEnumTransactionArgument
  | ComplexTransactionArgument => {
  const rootType = ROOT_TYPES[type];

  if (rootType) {
    return {
      type: rootType,
    };
  }
  if (type === 'Null') {
    return {
      type: TransactionArgumentType.Null,
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const definition = (types as any)[type];

  if (!definition) {
    return {
      type: TransactionArgumentType.Unknown,
    };
  }

  const typeDef = getTypeDef(JSON.stringify(definition));

  if (typeDef.info === TypeDefInfo.Plain) {
    return getRootType(definition);
  }

  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  return processType(typeDef, '');
};

export const processType = (rawType: TypeDef, name: string): TransactionArgument => {
  const { type, info, sub } = rawType;

  const arg = {
    name,
    optional: false,
    _rawType: rawType,
  };

  switch (info) {
    case TypeDefInfo.Plain: {
      return {
        ...getRootType(type),
        ...arg,
      };
    }
    case TypeDefInfo.Compact: {
      return {
        ...processType(sub as TypeDef, name),
        ...arg,
      };
    }
    case TypeDefInfo.Option: {
      return {
        ...processType(sub as TypeDef, name),
        ...arg,
        optional: true,
      };
    }
    case TypeDefInfo.Tuple: {
      return {
        type: TransactionArgumentType.Tuple,
        ...arg,
        internal: (sub as TypeDef[]).map((def, index) => processType(def, `${index}`)),
      };
    }
    case TypeDefInfo.Vec: {
      return {
        type: TransactionArgumentType.Array,
        ...arg,
        internal: processType(sub as TypeDef, ''),
      };
    }
    case TypeDefInfo.VecFixed: {
      return {
        type: TransactionArgumentType.Text,
        ...arg,
      };
    }
    case TypeDefInfo.Enum: {
      const subTypes = sub as TypeDef[];

      const isSimple = subTypes.every(({ type: subType }) => subType === 'Null');

      /* istanbul ignore next */
      if (isSimple) {
        return {
          type: TransactionArgumentType.SimpleEnum,
          ...arg,
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          internal: subTypes.map(({ name: subName }) => subName!),
        };
      }

      return {
        type: TransactionArgumentType.RichEnum,
        ...arg,
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        internal: subTypes.map(def => processType(def, def.name!)),
      };
    }
    case TypeDefInfo.Struct: {
      return {
        type: TransactionArgumentType.Object,
        ...arg,
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        internal: (sub as TypeDef[]).map(def => processType(def, def.name!)),
      };
    }
    default: {
      return {
        type: TransactionArgumentType.Unknown,
        ...arg,
      };
    }
  }
};

export const dispatchErrorToMessage = (error: SpRuntimeDispatchError | DispatchError): string => {
  if (error.isModule) {
    // known error
    const mod = error.asModule;

    const { section, name, docs }: RegistryError = mod.registry.findMetaError(mod);

    return `${section}.${name}: ${docs.join(' ')}`;
  }

  if (error.isBadOrigin) {
    return 'Bad origin';
  }

  if (error.isCannotLookup) {
    return 'Could not lookup information required to validate the transaction';
  }

  /*
   * The remaining variants carry no metadata to resolve against, but their own names are
   *   meaningful. `Token(FundsUnavailable)` in particular is a common outcome — the Account
   *   cannot cover the amount it is trying to move
   */
  if (error.isToken) {
    return `Token error: ${error.asToken.type}`;
  }

  if (error.isArithmetic) {
    return `Arithmetic error: ${error.asArithmetic.type}`;
  }

  if (error.isTransactional) {
    return `Transactional error: ${error.asTransactional.type}`;
  }

  /*
   * anything else (`Exhausted`, `Corruption`, `Unavailable`, `RootNotAllowed`, `NoProviders`, …)
   *   is reported by name rather than swallowed, so a new runtime variant degrades to a useful
   *   message instead of an opaque one
   */
  return error.type ? `Dispatch error: ${error.type}` : 'Unknown error';
};

/**
 * @hidden
 */
export const handleExtrinsicFailure = (
  error: SpRuntimeDispatchError,
  data?: Record<string, unknown>
): PolymeshError => {
  // get revert message from event
  const message = dispatchErrorToMessage(error);

  return new PolymeshError({ code: ErrorCode.TransactionReverted, message, ...(data && { data }) });
};

/**
 * @hidden
 *
 * Inspect a transaction receipt for an on-chain failure and return the corresponding error, or
 *   `undefined` if the transaction succeeded
 *
 * Two distinct failure shapes feed into the same {@link handleExtrinsicFailure}:
 *
 * - `system.ExtrinsicFailed`, the native path's failure signal
 * - `revive.EthExtrinsicRevert`, emitted instead on the Ethereum signing path. There, the outer
 *   `revive.ethTransact` extrinsic still emits `system.ExtrinsicSuccess` even when the inner
 *   dispatch failed, so this check must run (and take priority) before the receipt is otherwise
 *   treated as a success
 */
export const getExtrinsicFailure = (receipt: ISubmittableResult): PolymeshError | undefined => {
  const [extrinsicFailedEvent] = filterEventRecords(receipt, 'system', 'ExtrinsicFailed', true);

  if (extrinsicFailedEvent) {
    return handleExtrinsicFailure(extrinsicFailedEvent.data[0]);
  }

  const [ethExtrinsicRevertEvent] = filterEventRecords(
    receipt,
    'revive',
    'EthExtrinsicRevert',
    true
  );

  if (ethExtrinsicRevertEvent) {
    return handleExtrinsicFailure(ethExtrinsicRevertEvent.data[0]);
  }

  return undefined;
};

/**
 * @hidden
 *
 * [EIP-1193](https://eips.ethereum.org/EIPS/eip-1193#provider-errors) code for "the user rejected
 *   the request". Every injected provider produces it, so it is the reliable signal on the
 *   Ethereum path — more so than the message, which is the wallet's to word
 */
const ETH_USER_REJECTED_CODE = 4001;

/**
 * @hidden
 *
 * WalletConnect's own code for a request the user rejected in the connected wallet
 */
const WALLET_CONNECT_USER_REJECTED_CODE = 5000;

/**
 * @hidden
 */
const userRejectedCodes = new Set<unknown>([
  ETH_USER_REJECTED_CODE,
  WALLET_CONNECT_USER_REJECTED_CODE,
]);

/**
 * @hidden
 *
 * Whether the error reports that the user declined to sign.
 *
 * Two signals, because the two signing paths report rejection differently. Polkadot signers throw
 *   a message containing `Cancelled`, while an {@link base/types!EthSigner} is specified to throw
 *   the EIP-1193 `code`. Checking the code as well means a third-party Ethereum signer that simply
 *   re-throws its provider's error is understood, rather than having to format its message to suit
 *   the SDK. A signer connected over WalletConnect, on either path, reports a code of its own
 */
const isRejectedByUser = (err: Error): boolean =>
  userRejectedCodes.has((err as Error & { code?: unknown }).code) ||
  err.message.includes('Cancelled');

export const handleTransactionSubmissionError = (err: Error): PolymeshError => {
  let error;

  if (isRejectedByUser(err)) {
    // tx rejected by signer
    error = { code: ErrorCode.TransactionRejectedByUser, data: { error: err } };
  } else {
    // unexpected error
    error = { code: ErrorCode.UnexpectedError, message: err.message, data: { error: err } };
  }

  return new PolymeshError(error);
};

/**
 * @hidden
 *
 * Predicate used to recognize a submitted transaction within a block's body. The native path
 *   matches on the extrinsic hash, while Ethereum signed transactions match on the keccak hash
 *   of the `revive.ethTransact` payload (since the extrinsic itself is unsigned and its hash is
 *   not known to the wallet that broadcast it)
 */
export type ExtrinsicMatcher = (extrinsic: GenericExtrinsic) => boolean;

/**
 * @hidden
 *
 * A transaction found within a block's body, along with where it was found. The height and hash
 *   come from the scanned range rather than the block header, since they are already known there
 *   and do not depend on the header being fully populated
 */
interface LocatedTransaction {
  block: SignedBlock;
  txIndex: number;
  blockNumber: BigNumber;
  blockHash: string;
}

/**
 * @hidden
 *
 * Build a matcher that recognizes an extrinsic by its hash. This is the native submission path
 */
export const extrinsicHashMatcher = (txHash: Hash): ExtrinsicMatcher => {
  return (extrinsic: GenericExtrinsic): boolean => txHash.eq(extrinsic.hash);
};

/**
 * @hidden
 *
 * Submit a signed transaction and receive the statuses the node reports for it
 *
 * @returns the function that stops the statuses, or `undefined` if the connection was lost before the
 *   first one. `send` only resolves with that first status, and the subscription is not resumed on a
 *   new connection, so it would never settle. By then the node has the transaction, which can be
 *   looked for by its hash
 *
 * @throws if the node refuses the transaction, or the connection is lost before it answers
 */
export const sendWithStatusUpdates = async (
  signedTx: SubmittableExtrinsic<'promise', ISubmittableResult>,
  onStatus: (receipt: ISubmittableResult) => void,
  { polymeshApi }: Context
): Promise<UnsubCallback | undefined> => {
  let onDisconnected: () => void = noop;
  const disconnected = new Promise<undefined>(resolve => {
    // on a later turn, so that a submission the lost connection left unanswered rejects first
    onDisconnected = (): void => {
      setTimeout(() => resolve(undefined), 0);
    };
  });

  polymeshApi.on('disconnected', onDisconnected);

  try {
    return await Promise.race([signedTx.send(onStatus), disconnected]);
  } finally {
    polymeshApi.off('disconnected', onDisconnected);
  }
};

/**
 * @hidden
 *
 * Where a transaction was found and whether it failed there, reported as soon as it is included in
 *   a block — before that block is finalized
 */
export interface TransactionInclusionInfo {
  blockHash: string;
  blockNumber: BigNumber;
  txIndex: number;
  /**
   * why the chain refused the extrinsic in this block. Not set if it succeeded
   */
  error?: PolymeshError;
}

/**
 * @hidden
 *
 * Number of the best (not necessarily finalized) block.
 *
 * {@link base/Context!Context.getLatestBlock | Context.getLatestBlock} deliberately reports the
 *   latest *finalized* block, which is the right floor for a result but lags inclusion by the
 *   finalization window
 */
const getBestBlockNumber = async (context: Context): Promise<BigNumber> => {
  const header = await context.polymeshApi.rpc.chain.getHeader();

  return u32ToBigNumber(header.number.unwrap());
};

/**
 * @hidden
 */
async function getLocationInfoForTx(
  matcher: ExtrinsicMatcher,
  context: Context,
  lastCheckedBlock: BigNumber,
  headBlockNumber: BigNumber
): Promise<{
  locationInfo: LocatedTransaction | undefined;
  latestBlockNumber: BigNumber;
  /* not set if no block was checked */
  latestBlockHash: string | undefined;
}> {
  let locationInfo: LocatedTransaction | undefined;
  let highestCheckedBlock = lastCheckedBlock;
  let highestCheckedHash: string | undefined;

  if (!headBlockNumber.eq(lastCheckedBlock)) {
    const blocksToCheck: u32[] = [];
    const numberOfCandidateBlocks = headBlockNumber.minus(lastCheckedBlock).toNumber();

    for (let i = 1; i <= numberOfCandidateBlocks; i++) {
      const blockNumber = lastCheckedBlock.plus(i);
      blocksToCheck.push(bigNumberToU32(blockNumber, context));
    }

    /*
     * `chain_getBlockHash` is used rather than the `system.blockHash` storage map because that map
     *   only records a block's hash once its *child* has been initialized, so the current best
     *   block reads back from storage as the zero hash. The RPC reads the client's block database
     *   and is correct for the best block
     */
    const blockHashesToCheck = await Promise.all(
      blocksToCheck.map(blockNumber => context.polymeshApi.rpc.chain.getBlockHash(blockNumber))
    );

    /*
     * a hash can still come back empty if the block went away between the two calls, or the node that
     *   answered is behind. Stop at the first one, whatever comes after it: only the highest block
     *   checked is kept, so the next pass has to start from the one that is missing
     */
    const candidates = takeWhile(
      blockHashesToCheck.map((hash, index) => ({
        hash,
        blockNumber: lastCheckedBlock.plus(index + 1),
      })),
      ({ hash }) => !hash.isEmpty
    );

    const newBlocks = await Promise.all(
      candidates.map(({ hash }) => context.polymeshApi.rpc.chain.getBlock(hash))
    );

    for (const [index, newBlock] of newBlocks.entries()) {
      const txIndex = newBlock.block.extrinsics.findIndex(value => matcher(value));
      if (txIndex >= 0) {
        /*
         * the height and hash come from the scanned range rather than the block header, since both
         *   are already known here and do not depend on the header being fully populated
         */
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        const { hash, blockNumber } = candidates[index]!;

        locationInfo = {
          txIndex,
          block: newBlock,
          blockNumber,
          blockHash: hash.toString(),
        };
        break;
      }
    }

    const [lastCandidate] = candidates.slice(-1);

    if (lastCandidate) {
      highestCheckedBlock = lastCandidate.blockNumber;
      highestCheckedHash = lastCandidate.hash.toString();
    }
  }

  return {
    locationInfo,
    latestBlockNumber: highestCheckedBlock,
    latestBlockHash: highestCheckedHash,
  };
}

/**
 * @hidden
 *
 * How many blocks a scan requests from the node at once
 */
const SCAN_STEP = 10;

/**
 * @hidden
 *
 * Look for a transaction in the blocks after `lastCheckedBlock`, up to the head. A long range is
 *   read a step at a time, so that the node isn't asked for all of it at once
 *
 * @param onChecked - called with the last block of each step that was read, before the next one is.
 *   If a later step fails, the caller can go on from there instead of reading everything again
 * @param isStopped - checked before each step
 */
const scanForTx = async (
  matcher: ExtrinsicMatcher,
  context: Context,
  { lastCheckedBlock, headBlock }: { lastCheckedBlock: BigNumber; headBlock: BigNumber },
  {
    onChecked,
    isStopped,
  }: {
    onChecked: (block: { blockNumber: BigNumber; blockHash: string }, hasTx: boolean) => void;
    isStopped: () => boolean;
  }
): Promise<LocatedTransaction | undefined> => {
  let cursor = lastCheckedBlock;
  let located: LocatedTransaction | undefined;
  let isDone = false;

  while (!isDone && cursor.lt(headBlock) && !isStopped()) {
    const target = BigNumber.min(cursor.plus(SCAN_STEP), headBlock);

    // one step at a time is the point, so they run one after another
    const step = await getLocationInfoForTx(matcher, context, cursor, target); // NOSONAR
    const { locationInfo, latestBlockNumber, latestBlockHash } = step;

    if (latestBlockHash) {
      onChecked({ blockNumber: latestBlockNumber, blockHash: latestBlockHash }, !!locationInfo);
    }

    located = locationInfo;
    cursor = latestBlockNumber;
    // blocks the node did not have yet are left for the next scan
    isDone = !!located || cursor.lt(target);
  }

  return located;
};

/**
 * @hidden
 *
 * Assemble the `SubmittableResult` for a transaction that has been located in a block, reading back
 *   the events belonging to it
 */
const buildLocatedResult = async (
  locationInfo: { block: SignedBlock; txIndex: number },
  status: 'InBlock' | 'Finalized',
  context: Context
): Promise<SubmittableResult> => {
  const queryAt = await context.polymeshApi.at(locationInfo.block.block.header.hash);
  const allEvents = await queryAt.query.system.events();

  const relatedEvents = allEvents.filter(event => {
    if (event.phase.isApplyExtrinsic) {
      return event.phase.asApplyExtrinsic.eq(locationInfo.txIndex);
    }

    return false;
  });

  const blockHash = locationInfo.block.block.header.hash;
  const rawStatus = createRawExtrinsicStatus(status, blockHash, context);

  /*
   * the hash is read back from the located extrinsic rather than taken from the caller, since
   *   an Ethereum signed transaction is correlated by its payload and the Substrate extrinsic
   *   hash is only known once the extrinsic has been found
   */
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const txHash = locationInfo.block.block.extrinsics[locationInfo.txIndex]!.hash;

  return new SubmittableResult({
    blockNumber: locationInfo.block.block.header.number.unwrap(),
    txIndex: locationInfo.txIndex,
    txHash,
    status: rawStatus,
    events: relatedEvents,
  });
};

/**
 * @hidden
 *
 * Build a function that reports where a transaction was included, along with its outcome there.
 *   It reports once per block, so finding the transaction in a different block after a re-org is
 *   reported again
 *
 * The outcome is part of what is reported, so when it can't be read nothing is reported and the
 *   function resolves to `false`: passing the location on by itself would read as a success. The
 *   block isn't final, so this is no reason to stop looking for the transaction
 */
const createInclusionReporter = (
  context: Context,
  onInBlock: (info: TransactionInclusionInfo) => void
): ((locationInfo: LocatedTransaction) => Promise<boolean>) => {
  let reportedHash: string | undefined;

  return async (locationInfo): Promise<boolean> => {
    const { blockHash, blockNumber, txIndex } = locationInfo;

    if (blockHash === reportedHash) {
      return true;
    }

    let error: PolymeshError | undefined;

    try {
      error = getExtrinsicFailure(await buildLocatedResult(locationInfo, 'InBlock', context));
    } catch {
      return false;
    }

    reportedHash = blockHash;
    onInBlock({ blockHash, blockNumber, txIndex, ...(error && { error }) });

    return true;
  };
};

/**
 * @hidden
 *
 * Build a function that scans up to a new best head, reporting the transaction's inclusion
 *
 * Best blocks can be re-organised away, so the hash of the last one checked is kept. While it is
 *   still on the chain so is everything below it, and only newer blocks need checking. Once it is
 *   not, the scan starts again from `finalizedBlock`, which can't have changed
 */
const createBestHeadScanner = (
  matcher: ExtrinsicMatcher,
  context: Context,
  onInBlock: (info: TransactionInclusionInfo) => void,
  isStopped: () => boolean
): ((headNumber: BigNumber, finalizedBlock: BigNumber) => Promise<void>) => {
  const reportInclusion = createInclusionReporter(context, onInBlock);
  let lastChecked: { blockNumber: BigNumber; blockHash: string; hasTx: boolean } | undefined;

  return async (headNumber, finalizedBlock): Promise<void> => {
    if (lastChecked) {
      const currentHash = await context.polymeshApi.rpc.chain.getBlockHash(
        bigNumberToU32(lastChecked.blockNumber, context)
      );

      if (currentHash.toString() !== lastChecked.blockHash) {
        lastChecked = undefined;
      } else if (lastChecked.hasTx) {
        return;
      }
    }

    const locationInfo = await scanForTx(
      matcher,
      context,
      { lastCheckedBlock: lastChecked?.blockNumber ?? finalizedBlock, headBlock: headNumber },
      {
        isStopped,
        onChecked: (block, hasTx) => {
          // the block the transaction is in only counts once its outcome is read, below
          lastChecked = hasTx ? lastChecked : { ...block, hasTx };
        },
      }
    );

    // if the outcome could not be read, the next head tries again
    if (locationInfo && (await reportInclusion(locationInfo))) {
      const { blockNumber, blockHash } = locationInfo;

      lastChecked = { blockNumber, blockHash, hasTx: true };
    }
  };
};

/**
 * @hidden
 *
 * How long to wait for the middleware to say where a transaction is, in milliseconds
 */
const MIDDLEWARE_LOOKUP_TIMEOUT = 5000;

/**
 * @hidden
 *
 * Ask the middleware where a transaction is, so that the blocks up to it don't have to be read.
 *
 * What it answers is checked against the chain: the block has to be final, be the one the chain has
 *   at that height, and contain the transaction. The middleware not knowing the transaction, being
 *   slow, out of reach or wrong all resolve to `undefined`, and the chain has to be searched
 *
 * @param startingBlock - only a block after this one counts, as in a search of the chain
 */
export const findTxWithMiddleware = (
  txHash: string,
  matcher: ExtrinsicMatcher,
  startingBlock: BigNumber,
  context: Context
): Promise<SubmittableResult | undefined> => {
  if (!context.isMiddlewareEnabled()) {
    return Promise.resolve(undefined);
  }

  const lookup = async (): Promise<SubmittableResult | undefined> => {
    const [{ data }, finalizedBlock] = await Promise.all([
      context.queryMiddleware<Ensured<Query, 'extrinsics'>>(
        extrinsicByHash({ extrinsicHash: txHash })
      ),
      context.getLatestBlock(),
    ]);

    const heights = data.extrinsics.nodes
      .map(({ blockId }) => new BigNumber(blockId))
      .filter(height => height.gt(startingBlock) && height.lte(finalizedBlock));

    if (!heights.length) {
      return undefined;
    }

    const blockNumber = BigNumber.min(...heights);
    const { locationInfo } = await getLocationInfoForTx(
      matcher,
      context,
      blockNumber.minus(1),
      blockNumber
    );

    return locationInfo && buildLocatedResult(locationInfo, 'Finalized', context);
  };

  return withTimeout(
    lookup(),
    MIDDLEWARE_LOOKUP_TIMEOUT,
    () => new PolymeshError({ code: ErrorCode.MiddlewareError, message: 'No answer in time' })
  ).catch(() => undefined);
};

/**
 * @hidden
 *
 * What a scan has learned so far. The caller passes it in, so that it can say how far the scan got
 *   when its own timeout ends the wait
 */
export interface ScanProgress {
  /**
   * where the transaction is, once it is found in a finalized block. That can't change any more, so
   *   from then on only its outcome is left to read
   */
  located?: LocatedTransaction | undefined;
  /**
   * the last finalized block that was read without finding the transaction. Not set if none was. A
   *   later search can start from it
   */
  lastCheckedBlock?: BigNumber;
  /**
   * what the last failed read of the chain threw. A failed read does not end the scan, so this is
   *   the only place it is reported
   */
  lastError?: unknown;
}

/**
 * @hidden
 *
 * How many times to try to read the outcome of a transaction found in a finalized block. A read
 *   that keeps failing usually means the node no longer has the state of that block, and trying
 *   again won't bring it back
 */
const MAX_OUTCOME_READS = 5;

/**
 * @hidden
 *
 * The error for a transaction that is in a finalized block, but whose outcome there could not be
 *   read. It has the code of a timeout because it means the same to the caller: the transaction was
 *   broadcast, whether it worked is not known, and it must not simply be submitted again
 */
export const buildUnreadableOutcomeError = (data: Record<string, unknown>): PolymeshError =>
  new PolymeshError({
    code: ErrorCode.TransactionTimeout,
    message:
      'The transaction is in a finalized block, but the node did not return its outcome there, so whether it succeeded is not known. It should not be submitted again. The outcome can be read by watching it again, through a node that keeps the state of that block',
    data,
  });

/**
 * @hidden
 *
 * The error for a scan that stopped, or was stopped, before it could return the transaction's
 *   outcome
 *
 * @param message - used if the transaction was not found. This says nothing about the transaction,
 *   which may still be included
 */
export const buildScanTimeoutError = (
  message: string,
  { located, lastCheckedBlock, lastError }: ScanProgress,
  data?: Record<string, unknown>
): PolymeshError => {
  const errorData = { ...(lastError !== undefined && { error: lastError }), ...data };

  if (located) {
    const { blockHash, blockNumber, txIndex } = located;

    return buildUnreadableOutcomeError({
      ...errorData,
      blockHash,
      blockNumber,
      transactionIndex: new BigNumber(txIndex),
    });
  }

  const searchData = { ...errorData, ...(lastCheckedBlock && { lastCheckedBlock }) };

  return new PolymeshError({
    code: ErrorCode.TransactionTimeout,
    message,
    ...(Object.keys(searchData).length && { data: searchData }),
  });
};

/**
 * @hidden
 */
const NOT_FOUND_MESSAGE =
  'The transaction was not found in a finalized block within the allotted time. It has not been cancelled and may still be included';

/**
 * @hidden
 *
 * Have a scan that gives up by itself reject with the caller's own timeout error, so that it
 *   carries what is needed to resume tracking. Any other rejection passes through
 */
export const describeScanTimeout = <T>(
  scanning: Promise<T>,
  buildError: () => PolymeshError
): Promise<T> =>
  scanning.catch((err: unknown) => {
    if (err instanceof PolymeshError && err.code === ErrorCode.TransactionTimeout) {
      throw buildError();
    }

    throw err;
  });

/**
 * @hidden
 *
 * Finalization is expected to take ~15 seconds, so the defaults allow for twice that
 */
const DEFAULT_POLL_OPTIONS = { delayMs: 3000, maxAttempts: 10 };

/**
 * @hidden
 *
 * given a way of recognizing a transaction, this will poll the chain until it is included in a
 *   finalized block
 *
 * @note this method should only be used when there is no subscription support for efficiency
 *
 * @throws if transaction is not found after a certain amount of time
 *
 * @param matcher Predicate that recognizes the submitted extrinsic in a block's body. Use
 *   {@link base/utils!extrinsicHashMatcher | extrinsicHashMatcher} for the native path
 * @param startingBlock The block number from before the transaction was submitted
 * @param context
 * @param pollOptions Controls max time to poll, defaults should be OK (finalization takes ~15 seconds).
 *   `signal` stops the polling when aborted. A caller that bounds the wait itself passes one along
 *   with `maxAttempts: Infinity`, so that its own timeout is the only limit on finding the
 *   transaction. `progress` is kept up to date with what the scan has learned
 * @param onInBlock Called with the transaction's location and outcome when it is found in a block
 *   that isn't final yet, and again if it is later found in a different one
 */
export const pollForTransactionFinalization = async (
  matcher: ExtrinsicMatcher,
  startingBlock: BigNumber,
  context: Context,
  pollOptions: {
    delayMs?: number;
    maxAttempts?: number;
    signal?: AbortSignal;
    progress?: ScanProgress;
  } = {},
  onInBlock?: (info: TransactionInclusionInfo) => void
): Promise<SubmittableResult> => {
  let lastCheckedBlock = startingBlock;
  let result: SubmittableResult | undefined;
  const reportInclusion = onInBlock && createInclusionReporter(context, onInBlock);

  const {
    delayMs = DEFAULT_POLL_OPTIONS.delayMs,
    maxAttempts = DEFAULT_POLL_OPTIONS.maxAttempts,
    signal,
    progress = {},
  } = pollOptions;

  /**
   * One pass over the blocks that are new, or that can still change
   */
  const scanOnce = async (): Promise<LocatedTransaction | undefined> => {
    /*
     * The scan runs against the *best* head rather than the finalized one, so that inclusion can
     *   be reported as soon as the transaction makes it into a block — roughly a block time,
     *   rather than the ~15 seconds finalization takes. The result is only ever *advisory*: the
     *   value this function returns still comes from a finalized block (see the wait below), so a
     *   best block that is later re-orged away can do no more than fire a progress callback early
     */
    const [finalizedBlockNumber, bestBlockNumber] = await Promise.all([
      context.getLatestBlock(),
      getBestBlockNumber(context),
    ]);

    const locationInfo = await scanForTx(
      matcher,
      context,
      {
        lastCheckedBlock,
        // never scan behind the finalized head, which is the authoritative floor
        headBlock: BigNumber.max(bestBlockNumber, finalizedBlockNumber),
      },
      {
        isStopped: () => !!signal?.aborted,
        /*
         * Blocks above the finalized head can still be re-organised away, so they are read again on
         *   the next pass, whether or not the transaction was in them. Skipping them would lose a
         *   transaction that moved to, or first appeared in, a different block at a height already
         *   seen
         */
        onChecked: ({ blockNumber }) => {
          lastCheckedBlock = BigNumber.max(
            lastCheckedBlock,
            BigNumber.min(blockNumber, finalizedBlockNumber)
          );
          progress.lastCheckedBlock = lastCheckedBlock;
        },
      }
    );

    // if the containing block is already finalized, this location is authoritative
    const isFinal = !!locationInfo && finalizedBlockNumber.gte(locationInfo.blockNumber);

    if (locationInfo && !isFinal) {
      await reportInclusion?.(locationInfo);
    }

    return isFinal ? locationInfo : undefined;
  };

  let attemptCounter = 0;
  let failedOutcomeReads = 0;

  /**
   * Look for the transaction if it hasn't been found yet, and read its outcome once it has
   */
  const readOnce = async (): Promise<SubmittableResult | undefined> => {
    progress.located = progress.located ?? (await scanOnce());

    return progress.located && buildLocatedResult(progress.located, 'Finalized', context);
  };

  while (
    !result &&
    attemptCounter < maxAttempts &&
    failedOutcomeReads < MAX_OUTCOME_READS &&
    !signal?.aborted
  ) {
    attemptCounter += 1;

    /*
     * a read of the chain that fails says nothing about the transaction, so it does not end the
     *   search: the next pass reads the same blocks again. Each pass depends on the one before, so
     *   they run one after another
     */
    try {
      result = await readOnce(); // NOSONAR
    } catch (err) {
      progress.lastError = err;
      failedOutcomeReads += progress.located ? 1 : 0;
    }

    if (!result) {
      await delay(delayMs);
    }
  }

  if (!result) {
    throw buildScanTimeoutError(NOT_FOUND_MESSAGE, progress);
  }

  return result;
};

/**
 * @hidden
 *
 * How many finalized blocks the scan is willing to wait for before giving up, and how long it waits
 *   to subscribe again after failing to
 */
const DEFAULT_SUBSCRIPTION_OPTIONS = { maxFinalizedBlocks: 10, retryDelayMs: 3000 };

/**
 * @hidden
 */
interface SubscriptionScanOptions {
  maxFinalizedBlocks?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
  progress?: ScanProgress;
}

/**
 * @hidden
 *
 * Whether an error is the one a `Context` throws for any use of it once the client is disconnected
 */
export const isDisconnectedError = (err: unknown): boolean =>
  err instanceof PolymeshError && err.code === ErrorCode.FatalError;

/**
 * @hidden
 *
 * Make a subscription, trying again after a delay for as long as it fails and is still wanted. The
 *   client being disconnected ends it, as long as `subscribe` reads what it needs from the `Context`
 *
 * @returns a function to unsubscribe with, or `undefined` if it was stopped before it succeeded
 */
export const subscribeWithRetry = async (
  subscribe: () => Promise<UnsubCallback>,
  {
    retryDelayMs = DEFAULT_SUBSCRIPTION_OPTIONS.retryDelayMs,
    isStopped,
    onFailure = noop,
  }: { retryDelayMs?: number; isStopped: () => boolean; onFailure?: (err: unknown) => void }
): Promise<UnsubCallback | undefined> => {
  let unsub: UnsubCallback | undefined;

  while (!unsub && !isStopped()) {
    // each attempt is only made if the one before failed, so they run one after another
    try {
      unsub = await subscribe(); // NOSONAR
    } catch (err) {
      onFailure(err);

      if (isDisconnectedError(err)) {
        return undefined;
      }

      await delay(retryDelayMs); // NOSONAR
    }
  }

  return unsub;
};

/**
 * @hidden
 *
 * Locate a submitted transaction by subscribing to the chain's blocks, rather than polling for
 *   them. Preferred whenever the connection supports subscriptions: inclusion is reported the
 *   moment the block arrives instead of on the next poll tick, and it removes a repeating
 *   `getHeader`/`getBlock` cycle per in-flight transaction
 *
 * Two independent scans run off two subscriptions:
 *
 * - **new heads** are advisory. They exist only to report inclusion and its outcome early, via
 *   `onInBlock`. A block seen here may still be re-organised away, in which case `onInBlock` is
 *   called again if the transaction turns up in a different one
 * - **finalized heads** are authoritative. The resolved result always comes from a finalized
 *   block, so a re-org cannot produce a wrong result — the transaction simply will not be found
 *   at that height on the canonical chain, and the scan continues
 *
 * A subscription that can't be made, as while the connection is being restored, is tried again after
 *   `retryDelayMs`. For finalized heads each failed attempt counts as a block that was waited for
 *
 * @throws `TransactionTimeout` if the transaction is not found within `maxFinalizedBlocks`
 *   finalized blocks, or `signal` is aborted first. A caller that bounds the wait itself passes
 *   `maxFinalizedBlocks: Infinity` along with a `signal`, so that its own timeout is the only limit
 */
export const subscribeForTransactionFinalization = (
  matcher: ExtrinsicMatcher,
  startingBlock: BigNumber,
  context: Context,
  onInBlock?: (info: TransactionInclusionInfo) => void,
  {
    maxFinalizedBlocks = DEFAULT_SUBSCRIPTION_OPTIONS.maxFinalizedBlocks,
    retryDelayMs = DEFAULT_SUBSCRIPTION_OPTIONS.retryDelayMs,
    signal,
    progress = {},
  }: SubscriptionScanOptions = {}
): Promise<SubmittableResult> => {
  return new Promise<SubmittableResult>((resolve, reject) => {
    let lastFinalizedBlock = startingBlock;
    let settled = false;
    const isStopped = (): boolean => settled;
    const scanBestHead = onInBlock && createBestHeadScanner(matcher, context, onInBlock, isStopped);
    let finalizedBlocksSeen = 0;
    let outcomeReads = 0;
    const unsubscribers: Promise<UnsubCallback | undefined>[] = [];

    /*
     * subscription callbacks can overlap, since each scan is asynchronous. Serializing them keeps
     *   the cursors consistent and stops the same block being scanned twice
     */
    let scanning: Promise<void> = Promise.resolve();
    const inTurn =
      (scan: (header: Header) => Promise<void>) =>
      (header: Header): void => {
        scanning = scanning.then(() => scan(header));
      };

    /**
     * Settle the promise, releasing both subscriptions first
     */
    const settle = (action: () => void): void => {
      settled = true;
      unsubscribers.forEach(getting => {
        getting.then(unsub => unsub?.()).catch(noop);
      });
      action();
    };

    /**
     * Stop before the transaction's outcome could be returned
     */
    const giveUp = (): void => {
      if (!settled) {
        settle(() => reject(buildScanTimeoutError(NOT_FOUND_MESSAGE, progress)));
      }
    };

    /**
     * Advisory scan of the best head — reports inclusion early and nothing more. A read that fails
     *   is left for the next head to try again
     */
    const scanBest = async (header: Header): Promise<void> => {
      if (settled || progress.located || !scanBestHead) {
        return;
      }

      await scanBestHead(u32ToBigNumber(header.number.unwrap()), lastFinalizedBlock).catch(noop);
    };

    /**
     * Look for the transaction if it hasn't been found yet, and settle with its outcome once it has
     */
    const readFinalized = async (header: Header): Promise<void> => {
      if (!progress.located) {
        progress.located = await scanForTx(
          matcher,
          context,
          {
            lastCheckedBlock: lastFinalizedBlock,
            headBlock: u32ToBigNumber(header.number.unwrap()),
          },
          {
            isStopped,
            onChecked: ({ blockNumber }) => {
              lastFinalizedBlock = blockNumber;
              progress.lastCheckedBlock = blockNumber;
            },
          }
        );
      }

      if (progress.located) {
        outcomeReads += 1;

        const result = await buildLocatedResult(progress.located, 'Finalized', context);

        settle(() => resolve(result));
      }
    };

    /**
     * Authoritative scan of the finalized head — the only thing that can resolve the transaction
     */
    const scanFinalized = async (header: Header): Promise<void> => {
      if (settled) {
        return;
      }

      finalizedBlocksSeen += 1;

      /*
       * a read of the chain that fails says nothing about the transaction, so it does not end the
       *   search. What it did not get to is read again when the next finalized head arrives
       */
      await readFinalized(header).catch((err: unknown) => {
        progress.lastError = err;
      });

      if (finalizedBlocksSeen >= maxFinalizedBlocks || outcomeReads >= MAX_OUTCOME_READS) {
        giveUp();
      }
    };

    /**
     * Without finalized heads the transaction can't be resolved, so an attempt counts as one
     */
    const onFinalizedFailure = (err: unknown): void => {
      progress.lastError = err;
      finalizedBlocksSeen += 1;

      if (finalizedBlocksSeen >= maxFinalizedBlocks || isDisconnectedError(err)) {
        giveUp();
      }
    };

    signal?.addEventListener('abort', giveUp);

    const retryOptions = { retryDelayMs, isStopped };

    unsubscribers.push(
      // the scan of best heads is advisory, so it goes on without them in the meantime
      subscribeWithRetry(
        () => context.polymeshApi.rpc.chain.subscribeNewHeads(inTurn(scanBest)),
        retryOptions
      ),
      subscribeWithRetry(
        () => context.polymeshApi.rpc.chain.subscribeFinalizedHeads(inTurn(scanFinalized)),
        { ...retryOptions, onFailure: onFinalizedFailure }
      )
    );
  });
};

/**
 * @hidden
 */
const multiSigNoWrapTxs: TxTag[] = [
  MultiSigTx.ApproveAsKey,
  MultiSigTx.RejectAsKey,
  MultiSigTx.Approve,
  MultiSigTx.Reject,
];

/**
 * @hidden
 * @returns `true` if a tag is an exception to the rule "All multiSig signer transactions should be wrapped as proposals"
 */
export const isMultiSigNoWrapTx = (tag: TxTag): boolean => {
  return multiSigNoWrapTxs.includes(tag);
};

/**
 * @hidden
 * @returns `true` if a transaction manages subsidies. The chain never charges one to a subsidy, and refuses one in a
 *   batch that would be
 */
export const isSubsidyManagementTx = (tag: TxTag): boolean =>
  (tag.split('.')[0] as ModuleName) === ModuleName.Relayer;

/**
 * @hidden
 *
 * Transactions the chain accepts from any signed Account, with or without an Identity. A batch and
 *   `actAsSigningKey` go by this list, and the procedure of a single transaction by its own
 *   `permissions: true` or `signerPermissions: true`, so a transaction whose procedure asks for no permission
 *   belongs here too
 *
 * @note not every transaction that can be sent without an Identity is here. `identity.selfRegisterDid` is
 *   refused in a batch, votes on a MultiSig proposal are covered by `isMultiSigNoWrapTx`, and accepting or
 *   removing an Authorization Request is decided by the `roles` of its procedure
 */
const noIdentityTxs = new Set<TxTag>([
  TxTags.balances.TransferWithMemo,
  TxTags.staking.Bond,
  TxTags.staking.BondExtra,
  TxTags.staking.Chill,
  TxTags.staking.Nominate,
  TxTags.staking.Rebond,
  TxTags.staking.SetController,
  TxTags.staking.SetPayee,
  TxTags.staking.Unbond,
  TxTags.staking.WithdrawUnbonded,
  TxTags.relayer.AcceptSubsidy,
  TxTags.relayer.ApproveSubsidy,
  TxTags.relayer.DecreasePolyxLimit,
  TxTags.relayer.IncreasePolyxLimit,
  TxTags.relayer.RemoveSubsidy,
  TxTags.relayer.RevokeSubsidy,
  TxTags.relayer.UpdatePolyxLimit,
  TxTags.revive.DispatchAsFallbackAccount,
  TxTags.revive.MapAccount,
  TxTags.revive.UnmapAccount,
]);

/**
 * @hidden
 * @returns `true` if the chain accepts the transaction from an Account with no Identity, and so asks for no permission
 */
export const isNoIdentityTx = (tag: TxTag): boolean => noIdentityTxs.has(tag);

/**
 * @hidden
 *
 * Filter out the transactions a MultiSig signer can send as its own key, leaving those it can't. It
 *   always sends its votes on a proposal that way, but can't send any that need an Identity, as it
 *   has no Identity of its own. The SDK resolves it to the MultiSig's, so a procedure's own checks
 *   can pass for a transaction the chain would refuse
 */
export const getTxsRequiringIdentity = (tags: TxTag[]): TxTag[] =>
  tags.filter(tag => !isNoIdentityTx(tag) && !isMultiSigNoWrapTx(tag));
