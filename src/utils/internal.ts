import { OperationVariables, QueryOptions } from '@apollo/client/core';
import {
  ApiDecoration,
  AugmentedEvent,
  AugmentedQueries,
  AugmentedQuery,
  AugmentedQueryDoubleMap,
  DropLast,
  ObsInnerType,
} from '@polkadot/api/types';
import { Bytes, Option, StorageKey, u32, u64, u128 } from '@polkadot/types';
import { EventRecord, RewardDestination } from '@polkadot/types/interfaces';
import { BlockHash } from '@polkadot/types/interfaces/chain';
import {
  PalletAssetAssetDetails,
  PalletCorporateActionsCorporateAction,
  PolymeshPrimitivesAssetAssetHolder,
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesIdentityId,
  PolymeshPrimitivesSecondaryKeyKeyRecord,
  PolymeshPrimitivesStatisticsStatType,
  PolymeshPrimitivesTransferComplianceTransferCondition,
  SpConsensusBabeDigestsPreDigest,
} from '@polkadot/types/lookup';
import type { Callback, Codec, Observable } from '@polkadot/types/types';
import { AnyFunction, AnyTuple, IEvent, ISubmittableResult } from '@polkadot/types/types';
import { stringUpperFirst, u8aToString } from '@polkadot/util';
import { decodeAddress, encodeAddress } from '@polkadot/util-crypto';
import BigNumber from 'bignumber.js';
import stringify from 'json-stable-stringify';
import {
  chunk,
  differenceWith,
  flatMap,
  isEqual,
  mapValues,
  noop,
  padEnd,
  uniq,
  uniqBy,
} from 'lodash';
import { coerce, lt, major, satisfies } from 'semver';

import { CorporateBallotDetails } from '~/api/entities/CorporateBallot/types';
import {
  Account,
  BaseAsset,
  Checkpoint,
  CheckpointSchedule,
  Context,
  FungibleAsset,
  Identity,
  MultiSig,
  Nft,
  NftCollection,
  PolymeshError,
} from '~/internal';
import { latestSqVersionQuery } from '~/middleware/queries/common';
import { Claim as MiddlewareClaim, ClaimTypeEnum, Connection, Query } from '~/middleware/types';
import { MiddlewareScope } from '~/middleware/typesV1';
import {
  AffirmationStatus,
  Asset,
  AssetHolderLike,
  AssetStat,
  AssetSummary,
  AttestPrimaryKeyRotationAuthorizationData,
  Authorization,
  AuthorizationRequest,
  AuthorizationType,
  CaCheckpointType,
  Claim,
  ClaimType,
  Condition,
  ConditionType,
  CountryCode,
  DefaultPortfolio,
  ErrorCode,
  GenericAuthorizationData,
  GenericPolymeshTransaction,
  HolderFreezeStatus,
  InputCaCheckpoint,
  InputCondition,
  ModuleName,
  NextKey,
  NoArgsProcedureMethod,
  NumberedPortfolio,
  OptionalArgsProcedureMethod,
  PaginationOptions,
  PermissionedAccount,
  PortfolioBalance,
  PortfolioCollection,
  ProcedureAuthorizationStatus,
  ProcedureMethod,
  ProcedureOpts,
  Scope,
  StatClaimIssuer,
  StatType,
  SubCallback,
  TransferRestriction,
  TransferRestrictionType,
  TxTag,
  UnsubCallback,
} from '~/types';
import {
  Events,
  Falsyable,
  MapTxWithArgs,
  MiddlewarePermissions,
  MiddlewareV6Extrinsic,
  PolymeshTx,
  Queries,
  TxWithArgs,
} from '~/types/internal';
import {
  Ensured,
  HumanReadableType,
  ProcedureFunc,
  QueryFunction,
  tuple,
  UnionOfProcedureFuncs,
} from '~/types/utils';
import {
  BABE_ENGINE_ID,
  CONFIDENTIAL_ASSETS_SUPPORTED_CALL,
  MAX_META_LENGTH,
  MAX_MIDDLEWARE_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_TICKER_LENGTH,
  MINIMUM_SQ_VERSION,
  PRIVATE_SUPPORTED_SPEC_SEMVER,
  PRIVATE_SUPPORTED_SPEC_VERSION_RANGE,
  STATE_RUNTIME_VERSION_CALL,
  SUPPORTED_SPEC_SEMVER,
  SUPPORTED_SPEC_VERSION_RANGE,
} from '~/utils/constants';
import {
  assetHolderIdToMeshAssetHolder,
  assetHolderLikeToAssetHolderId,
  assetIdToString,
  assetToMeshAssetId,
  assetTypeToKnownOrId,
  balanceToBigNumber,
  bigNumberToU32,
  bigNumberToU64,
  boolToBoolean,
  bytesToString,
  claimIssuerToMeshClaimIssuer,
  corporateActionIdentifierToCaId,
  identityIdToString,
  meshAffirmationStatusToAffirmationStatus,
  meshCorporateBallotMetaToCorporateBallotMeta,
  meshPermissionsToPermissionsV2,
  middlewareScopeToScope,
  momentToDate,
  portfolioIdToMeshPortfolioId,
  signerToString,
  stakingRewardDestinationToRaw,
  statisticsOpTypeToStatType,
  statsClaimToStatClaimInputType,
  stringToAccountId,
  stringToAssetId,
  stringToBytes,
  stringToIdentityId,
  stringToTicker,
  tickerToString,
  transferRestrictionTypeToStatOpType,
  u8ToBigNumber,
  u32ToBigNumber,
  u64ToBigNumber,
} from '~/utils/conversion';
import { hexToUuid, isHexUuid, isUuid, uuidToHex } from '~/utils/strings';
import {
  isEntity,
  isMultiClaimCondition,
  isScopedClaim,
  isSingleClaimCondition,
} from '~/utils/typeguards';

export * from '~/generated/utils';

/**
 * @hidden
 * Promisified version of a timeout
 *
 * @param amount - time to wait
 */
export function delay(amount: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(() => {
      resolve();
    }, amount);
  });
}

/**
 * @hidden
 *
 * The longest delay a timer can be given. Given more, it fires at once
 */
export const MAX_TIMER_DELAY = 2 ** 31 - 1;

/**
 * @hidden
 * Reject with `buildError()` if `promise` has not settled within `timeout` milliseconds. Passing
 *   `undefined` as the timeout returns the promise untouched, so callers can hand a caller-supplied
 *   optional value straight through without branching
 *
 * @note this only stops the *waiting*. The underlying work is not cancelled — there is no way to
 *   recall a transaction handed to a wallet, or to abort an in-flight chain scan from here — so it
 *   keeps running in the background until it settles or reaches its own internal cap. Its rejection
 *   is swallowed for that reason: it may well reject long after this one has, and that must not
 *   surface as an unhandled rejection
 *
 * @param promise - the work to bound
 * @param timeout - milliseconds to wait. `undefined`, `Infinity` or anything longer than a timer
 *   can wait (about 24.8 days) waits indefinitely
 * @param buildError - builds the error to reject with. A function rather than a value so the
 *   message can describe state that is only known once the timeout has actually fired
 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeout: number | undefined,
  buildError: () => PolymeshError
): Promise<T> {
  // a timer cannot wait longer than this: given more, it fires at once
  if (timeout === undefined || timeout > MAX_TIMER_DELAY) {
    return promise;
  }

  // the losing promise may reject long after this one settles; that must not go unhandled
  promise.catch(noop);

  let timer: ReturnType<typeof setTimeout>;

  const timingOut = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(buildError());
    }, timeout);
  });

  return Promise.race([promise, timingOut]).finally(() => {
    clearTimeout(timer);
  });
}

/**
 * @hidden
 */
export type Settled<T> = { isOk: true; value: T } | { isOk: false; error: unknown };

/**
 * @hidden
 * Wait for every promise to settle, fulfilled or rejected, keeping input order
 *
 * @note `Promise.allSettled` is not in the `es2017` lib this package compiles against
 */
export function settleAll<T>(promises: Promise<T>[]): Promise<Settled<T>[]> {
  return Promise.all(
    promises.map(promise =>
      promise.then(
        (value): Settled<T> => ({ isOk: true, value }),
        (error: unknown): Settled<T> => ({ isOk: false, error })
      )
    )
  );
}

/**
 * @hidden
 * Return a settled promise's value, or throw the error it rejected with
 */
export function unwrapSettled<T>(settled: Settled<T>): T {
  if (!settled.isOk) {
    throw settled.error;
  }

  return settled.value;
}

/**
 * @hidden
 * Like `Promise.all`, but if several promises reject, throw the error of the first in input order
 *   rather than the first to reject in time. This keeps the error a caller sees the same as when
 *   the promises were awaited one at a time, and independent of which request happens to fail first
 */
export async function allInOrder<T>(promises: Promise<T>[]): Promise<T[]> {
  const settled = await settleAll(promises);

  return settled.map(unwrapSettled);
}

/**
 * @hidden
 *
 * The node type of a middleware connection
 */
type MiddlewareNode<Key extends keyof Query> = NonNullable<Query[Key]> extends Connection<
  infer Node
>
  ? Node
  : never;

/**
 * @hidden
 *
 * Read the first `limit` rows of a middleware connection, or all of them if `limit` is left out,
 *   with the connection's `totalCount`. The indexer caps the rows it returns a request at its
 *   `--query-limit` (100 by default, configurable, none with `--unsafe`) and does not report that
 *   cap, so each request starts where the rows read so far end. `buildQuery` must order the rows
 *   totally, or pages can overlap and skip rows
 *
 * @throws if the middleware returns no rows before the end it reported
 */
export async function queryMiddlewarePages<Key extends keyof Query>(
  context: Context,
  buildQuery: (
    size: BigNumber,
    start: BigNumber
  ) => QueryOptions<OperationVariables, Partial<Query>>,
  connectionKey: Key,
  limit?: BigNumber
): Promise<{ nodes: MiddlewareNode<Key>[]; totalCount: number }> {
  const size = limit ? BigNumber.min(limit, MAX_MIDDLEWARE_PAGE_SIZE) : MAX_MIDDLEWARE_PAGE_SIZE;

  const readPage = async (start: BigNumber): Promise<Connection<MiddlewareNode<Key>>> => {
    const { data } = await context.queryMiddleware<Ensured<Query, Key>>(
      buildQuery(size, start) as QueryOptions<OperationVariables, Ensured<Query, Key>>
    );

    return data[connectionKey] as unknown as Connection<MiddlewareNode<Key>>;
  };

  const nodes: MiddlewareNode<Key>[] = [];
  let totalCount = 0;
  let end = new BigNumber(Infinity);

  while (end.gt(nodes.length)) {
    // each request starts where the rows read so far end, so the requests can't run in parallel
    const page = await readPage(new BigNumber(nodes.length)); // NOSONAR

    totalCount = page.totalCount;
    end = limit ? BigNumber.min(limit, totalCount) : new BigNumber(totalCount);

    if (!page.nodes.length && end.gt(nodes.length)) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'The middleware returned fewer rows than it reported',
        data: { expected: end, received: nodes.length },
      });
    }

    nodes.push(...page.nodes);
  }

  return {
    nodes: nodes.slice(0, end.toNumber()),
    totalCount,
  };
}

/**
 * @hidden
 *
 * Read every row of a middleware connection. See `queryMiddlewarePages`
 */
export async function queryAllMiddlewarePages<Key extends keyof Query>(
  context: Context,
  buildQuery: (
    size: BigNumber,
    start: BigNumber
  ) => QueryOptions<OperationVariables, Partial<Query>>,
  connectionKey: Key
): Promise<MiddlewareNode<Key>[]> {
  const { nodes } = await queryMiddlewarePages(context, buildQuery, connectionKey);

  return nodes;
}

/**
 * @hidden
 * Convert an entity type and its unique Identifiers to a base64 string
 */
export function serialize<UniqueIdentifiers>(
  entityType: string,
  uniqueIdentifiers: UniqueIdentifiers
): string {
  return Buffer.from(`${entityType}:${stringify(uniqueIdentifiers)}`).toString('base64');
}

/**
 * @hidden
 * Convert a uuid string to an Identifier object
 */
export function unserialize<UniqueIdentifiers>(id: string): UniqueIdentifiers {
  const unserialized = Buffer.from(id, 'base64').toString('utf8');

  const matched = unserialized.match(/^.*?:(.*)/);

  const errorMsg = 'Wrong ID format';

  if (!matched?.[1]) {
    throw new Error(errorMsg);
  }

  const [, jsonString] = matched;

  try {
    return JSON.parse(jsonString);
  } catch (err) {
    throw new Error(errorMsg);
  }
}

/**
 * @hidden
 * Extract the DID from an Identity, or return the DID of the signing Identity if no Identity is passed
 */
export async function getDid(
  value: string | Identity | undefined,
  context: Context
): Promise<string> {
  let did;
  if (value) {
    did = signerToString(value);
  } else {
    ({ did } = await context.getSigningIdentity());
  }

  return did;
}

/**
 * @hidden
 * Given a DID return the corresponding Identity, given an Identity return the Identity
 */
export function asIdentity(value: string | Identity, context: Context): Identity {
  return typeof value === 'string' ? new Identity({ did: value }, context) : value;
}

/**
 * @hidden
 * Given an address return the corresponding Account, given an Account return the Account
 */
export function asAccount(value: string | Account, context: Context): Account {
  return typeof value === 'string' ? new Account({ address: value }, context) : value;
}

/**
 * @hidden
 * DID | Identity -> DID
 */
export function asDid(value: string | Identity): string {
  return typeof value === 'string' ? value : value.did;
}

/**
 * @hidden
 * Given an Identity, return the Identity, given a DID returns the corresponding Identity, if value is falsy, then return currentIdentity
 */
export function getIdentity(
  value: string | Identity | undefined,
  context: Context
): Promise<Identity> {
  if (!value) {
    return context.getSigningIdentity();
  } else {
    return Promise.resolve(asIdentity(value, context));
  }
}

/**
 * @hidden
 */
export function createClaim(
  claimType: string,
  jurisdiction: Falsyable<string>,
  middlewareScope: Falsyable<MiddlewareScope>,
  cddId: Falsyable<string>,
  customClaimTypeId: Falsyable<BigNumber>
): Claim {
  const type = claimType as ClaimType;
  // only a custom claim can have none, and its type allows for it
  const scope = (middlewareScope ? middlewareScopeToScope(middlewareScope) : undefined) as Scope;

  switch (type) {
    case ClaimType.Jurisdiction: {
      return {
        type,
        // this assertion is necessary because CountryCode is not in the middleware types
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        code: stringUpperFirst(jurisdiction!.toLowerCase()) as CountryCode,
        scope,
      };
    }
    case ClaimType.CustomerDueDiligence: {
      return {
        type,
        id: cddId as string,
      };
    }
    case ClaimType.Custom: {
      if (!customClaimTypeId) {
        throw new PolymeshError({
          code: ErrorCode.ValidationError,
          message: 'Custom claim type ID is required',
        });
      }

      return {
        type,
        customClaimTypeId,
        scope,
      };
    }
  }

  return { type, scope };
}

/**
 * @hidden
 */
type EventData<Event> = Event extends AugmentedEvent<'promise', infer Data> ? Data : never;

/**
 * @hidden
 * Find every occurrence of a specific event inside a receipt
 *
 * @param skipError - optional. If true, no error will be thrown if the event is not found,
 *   and the function will return an empty array
 */
export function filterEventRecords<
  ModuleName extends keyof Events,
  EventName extends keyof Events[ModuleName]
>(
  receipt: ISubmittableResult,
  mod: ModuleName,
  eventName: EventName,
  skipError?: true
): IEvent<EventData<Events[ModuleName][EventName]>>[] {
  const eventRecords = receipt.filterRecords(mod, eventName as string);
  if (!eventRecords.length && !skipError) {
    throw new PolymeshError({
      code: ErrorCode.UnexpectedError,
      message: `Event "${mod}.${String(
        eventName
      )}" wasn't fired even though the corresponding transaction was completed. Please report this to the Polymesh team`,
    });
  }

  return eventRecords.map(
    eventRecord => eventRecord.event as unknown as IEvent<EventData<Events[ModuleName][EventName]>>
  );
}

/**
 * Return a clone of a transaction receipt with the passed events
 */
function cloneReceipt(receipt: ISubmittableResult, events: EventRecord[]): ISubmittableResult {
  const { filterRecords, findRecord, toHuman } = receipt;

  const clone: ISubmittableResult = {
    ...receipt,
    events,
  };

  clone.filterRecords = filterRecords;
  clone.findRecord = findRecord;
  clone.toHuman = toHuman;

  return clone;
}

/**
 * @hidden
 *
 *   Segment a batch transaction receipt's events into arrays, each representing a specific extrinsic's
 *   associated events. This is useful for scenarios where we need to isolate and process events
 *   for individual extrinsics in a batch.
 *
 *   In a batch transaction receipt, events corresponding to multiple extrinsics are listed sequentially.
 *   This function identifies boundaries between these event sequences, typically demarcated by
 *   events like 'utility.ItemCompleted', to segment events into individual arrays.
 *
 *   A key use case is when we want to slice or filter events for a subset of the extrinsics. By
 *   segmenting events this way, it becomes simpler to apply operations or analyses to events
 *   corresponding to specific extrinsics in the batch.
 *
 * @param events - array of events from a batch transaction receipt
 *
 * @returns an array of arrays, where each inner array contains events specific to an extrinsic in the batch.
 *
 * @note this function does not mutate the input events
 */
export function segmentEventsByTransaction(events: EventRecord[]): EventRecord[][] {
  const segments: EventRecord[][] = [];
  let currentSegment: EventRecord[] = [];

  events.forEach(eventRecord => {
    if (eventRecord.event.method === 'ItemCompleted' && eventRecord.event.section === 'utility') {
      if (currentSegment.length) {
        segments.push(currentSegment);
        currentSegment = [];
      }
    } else {
      currentSegment.push(eventRecord);
    }
  });

  // If there are events left after processing, add them to a new segment
  if (currentSegment.length) {
    segments.push(currentSegment);
  }

  return segments;
}

/**
 * @hidden
 *
 * Return a clone of a batch transaction receipt that only contains events for a subset of the
 *   extrinsics in the batch. This is useful when a batch has several extrinsics that emit
 *   the same events and we want `filterEventRecords` to only search among the events emitted by
 *   some of them.
 *
 * A good example of this is when merging similar batches together. If we wish to preserve the return
 *   value of each batch, this is a good way of ensuring that the resolver function of a batch has
 *   access to the events that correspond only to the extrinsics in said batch
 *
 * @param from - index of the first transaction in the subset
 * @param to - end index of the subset (not included)
 *
 * @note this function does not mutate the original receipt
 */
export function sliceBatchReceipt(
  receipt: ISubmittableResult,
  from: number,
  to: number
): ISubmittableResult {
  // checking if the batch was completed (will throw an error if not)
  filterEventRecords(receipt, 'utility', 'BatchCompleted');

  const { events } = receipt;

  const segmentedEvents = segmentEventsByTransaction(events);

  if (from < 0 || to > segmentedEvents.length) {
    throw new PolymeshError({
      code: ErrorCode.UnexpectedError,
      message: 'Transaction index range out of bounds. Please report this to the Polymesh team',
      data: {
        to,
        from,
      },
    });
  }

  const slicedEvents = segmentedEvents.slice(from, to).flat();

  return cloneReceipt(receipt, slicedEvents);
}

/**
 * Return a clone of the last receipt in the passes array, containing the accumulated events
 *   of all receipts
 */
export function mergeReceipts(
  receipts: ISubmittableResult[],
  context: Context
): ISubmittableResult {
  const eventsPerTransaction: u32[] = [];
  const allEvents: EventRecord[] = [];

  receipts.forEach(({ events }) => {
    eventsPerTransaction.push(bigNumberToU32(new BigNumber(events.length), context));
    // separate transactions don't emit this, and it is what tells their events apart in a batch
    allEvents.push(...events, {
      event: { section: 'utility', method: 'ItemCompleted', data: [] },
    } as unknown as EventRecord);
  });

  const lastReceipt = receipts[receipts.length - 1]!;

  /*
   * Here we simulate a `BatchCompleted` event with the amount of events of
   * each transaction. That way, if some psychopath user decides to merge a bunch of transactions
   * into a batch and then split it again, we won't lose track of which events correspond to which
   * transaction
   *
   * NOTE: this is a bit fragile since we might want to use more functionalities of the event object in the future,
   * but attempting to instantiate a real polkadot `GenericEvent` would be way more messy. It might come to that
   * in the future though. It's also worth considering that this is an extreme edge case, since (hopefully) no one
   * in their right mind would create a batch only to split it back up again
   */

  return cloneReceipt(lastReceipt, [
    ...allEvents,
    {
      event: {
        section: 'utility',
        method: 'BatchCompleted',
        data: [eventsPerTransaction],
      },
    } as unknown as EventRecord,
  ]);
}

/**
 * @hidden
 */
export function padString(value: string, length: number): string {
  return padEnd(value, length, '\0');
}

/**
 * @hidden
 */
export function removePadding(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/\u0000/g, '');
}

/**
 * @hidden
 *
 * Return whether the string is fully printable ASCII
 */
export function isPrintableAscii(value: string): boolean {
  // eslint-disable-next-line no-control-regex
  return /^[\x00-\x7F]*$/.test(value);
}

/**
 * @hidden
 *
 * Return whether the string contains alphanumeric values or _ - . /
 */
export function isAllowedCharacters(value: string): boolean {
  return /^[0-9a-zA-Z_\-./]*$/.test(value);
}

/**
 * @hidden
 *
 * Makes an entries request to the chain. If pagination options are supplied,
 *  the request will be paginated. Otherwise, all entries will be requested at once
 */
export async function requestPaginated<F extends AnyFunction, T extends AnyTuple>(
  query: AugmentedQuery<'promise', F, T> | AugmentedQueryDoubleMap<'promise', F, T>,
  opts: {
    paginationOpts?: PaginationOptions | undefined;
    arg?: Parameters<F>[0];
  }
): Promise<{
  entries: [StorageKey<T>, ObsInnerType<ReturnType<F>>][];
  lastKey: NextKey;
}> {
  const { arg, paginationOpts } = opts;
  let entries: [StorageKey<T>, ObsInnerType<ReturnType<F>>][];
  let lastKey: NextKey = null;

  const args = arg ? [arg] : [];

  if (paginationOpts) {
    const { size: pageSize, start: startKey } = paginationOpts;
    entries = await query.entriesPaged({
      args,
      pageSize: pageSize.toNumber(),
      ...(startKey && { startKey }),
    });

    const lastEntry = entries[entries.length - 1];
    if (pageSize.eq(entries.length) && lastEntry) {
      lastKey = lastEntry[0].toHex();
    }
  } else {
    /*
     * NOTE @monitz87: this assertion is required because types
     *   are inconsistent in the polkadot repo
     */
    entries = await query.entries(...(args as DropLast<Parameters<F>>));
  }

  return {
    entries,
    lastKey,
  };
}

/**
 * @hidden
 *
 * Gets Polymesh API instance at a particular block
 */
export async function getApiAtBlock(
  context: Context,
  blockHash: string | BlockHash
): Promise<ApiDecoration<'promise'>> {
  const { polymeshApi } = context;

  const isArchiveNode = await context.isCurrentNodeArchive();

  if (!isArchiveNode) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'Cannot query previous blocks in a non-archive node',
    });
  }

  return polymeshApi.at(blockHash);
}

export type QueryMultiParam<T extends AugmentedQuery<'promise', AnyFunction>[]> = {
  [index in keyof T]: T[index] extends AugmentedQuery<'promise', infer Fun>
    ? Fun extends (firstArg: infer First, ...restArg: infer Rest) => ReturnType<Fun>
      ? Rest extends never[]
        ? [T[index], First]
        : [T[index], Parameters<Fun>]
      : never
    : never;
};

type QueryMultiReturnType<T extends AugmentedQuery<'promise', AnyFunction>[]> = {
  [index in keyof T]: T[index] extends AugmentedQuery<'promise', infer Fun>
    ? ReturnType<Fun> extends Observable<infer R>
      ? R
      : never
    : never;
};

/**
 * @hidden
 *
 * Makes an multi request to the chain
 */
export async function requestMulti<T extends AugmentedQuery<'promise', AnyFunction>[]>(
  context: Context,
  queries: QueryMultiParam<T>
): Promise<QueryMultiReturnType<T>>;
export async function requestMulti<T extends AugmentedQuery<'promise', AnyFunction>[]>(
  context: Context,
  queries: QueryMultiParam<T>,
  callback: Callback<QueryMultiReturnType<T>>
): Promise<UnsubCallback>;
// eslint-disable-next-line require-jsdoc
export function requestMulti<T extends AugmentedQuery<'promise', AnyFunction>[]>(
  context: Context,
  queries: QueryMultiParam<T>,
  callback?: Callback<QueryMultiReturnType<T>>
): Promise<QueryMultiReturnType<T> | UnsubCallback> {
  const {
    polymeshApi: { queryMulti },
  } = context;

  if (callback) {
    return queryMulti(queries, callback as unknown as Callback<Codec[]>);
  }
  return queryMulti(queries) as unknown as Promise<QueryMultiReturnType<T>>;
}

/**
 * @hidden
 *
 * Makes a request to the chain. If a block hash is supplied,
 *   the request will be made at that block. Otherwise, the most recent block will be queried
 */
export async function requestAtBlock<
  ModuleName extends keyof AugmentedQueries<'promise'>,
  QueryName extends keyof AugmentedQueries<'promise'>[ModuleName]
>(
  moduleName: ModuleName,
  queryName: QueryName,
  opts: {
    blockHash?: string | BlockHash;
    args: Parameters<QueryFunction<ModuleName, QueryName>>;
  },
  context: Context
): Promise<ObsInnerType<ReturnType<QueryFunction<ModuleName, QueryName>>>> {
  const { blockHash, args } = opts;

  let query: Queries;
  if (blockHash) {
    ({ query } = await getApiAtBlock(context, blockHash));
  } else {
    ({ query } = context.polymeshApi);
  }

  const queryMethod = query[moduleName][queryName] as unknown as QueryFunction<
    typeof moduleName,
    typeof queryName
  >;
  return queryMethod(...args);
}

/**
 * @hidden
 *
 * Calculates next page number for paginated GraphQL ResultSet.
 * Returns null if there is no next page.
 *
 * @param size - page size requested
 * @param start - start index requested
 * @param totalCount - total amount of elements returned by query
 *
 * @hidden
 *
 */
export function calculateNextKey(totalCount: BigNumber, size: number, start?: BigNumber): NextKey {
  const next = (start ?? new BigNumber(0)).plus(size);
  return totalCount.gt(next) ? next : null;
}

/**
 * Create a method that prepares a procedure
 */
export function createProcedureMethod<
  ProcedureArgs,
  ProcedureReturnValue,
  Storage = Record<string, unknown>
>(
  args: {
    getProcedureAndArgs: () => [
      (
        | UnionOfProcedureFuncs<ProcedureArgs, ProcedureReturnValue, Storage>
        | ProcedureFunc<ProcedureArgs, ProcedureReturnValue, Storage>
      ),
      ProcedureArgs
    ];
    voidArgs: true;
  },
  context: Context
): NoArgsProcedureMethod<ProcedureReturnValue, ProcedureReturnValue>;
export function createProcedureMethod<
  ProcedureArgs,
  ProcedureReturnValue,
  ReturnValue,
  Storage = Record<string, unknown>
>(
  args: {
    getProcedureAndArgs: () => [
      (
        | UnionOfProcedureFuncs<ProcedureArgs, ProcedureReturnValue, Storage>
        | ProcedureFunc<ProcedureArgs, ProcedureReturnValue, Storage>
      ),
      ProcedureArgs
    ];
    voidArgs: true;
    transformer: (value: ProcedureReturnValue) => ReturnValue | Promise<ReturnValue>;
  },
  context: Context
): NoArgsProcedureMethod<ProcedureReturnValue, ReturnValue>;
export function createProcedureMethod<
  // eslint-disable-next-line @typescript-eslint/ban-types
  MethodArgs,
  ProcedureArgs,
  ProcedureReturnValue,
  Storage = Record<string, unknown>
>(
  args: {
    getProcedureAndArgs: (
      methodArgs?: MethodArgs
    ) => [
      (
        | UnionOfProcedureFuncs<ProcedureArgs, ProcedureReturnValue, Storage>
        | ProcedureFunc<ProcedureArgs, ProcedureReturnValue, Storage>
      ),
      ProcedureArgs
    ];
    optionalArgs: true;
  },
  context: Context
): OptionalArgsProcedureMethod<MethodArgs, ProcedureReturnValue, ProcedureReturnValue>;
export function createProcedureMethod<
  // eslint-disable-next-line @typescript-eslint/ban-types
  MethodArgs,
  ProcedureArgs,
  ProcedureReturnValue,
  ReturnValue,
  Storage = Record<string, unknown>
>(
  args: {
    getProcedureAndArgs: (
      methodArgs: MethodArgs
    ) => [
      (
        | UnionOfProcedureFuncs<ProcedureArgs, ProcedureReturnValue, Storage>
        | ProcedureFunc<ProcedureArgs, ProcedureReturnValue, Storage>
      ),
      ProcedureArgs
    ];
    optionalArgs: true;
    transformer: (value: ProcedureReturnValue) => ReturnValue | Promise<ReturnValue>;
  },
  context: Context
): OptionalArgsProcedureMethod<MethodArgs, ProcedureReturnValue, ReturnValue>;
export function createProcedureMethod<
  // eslint-disable-next-line @typescript-eslint/ban-types
  MethodArgs extends {},
  ProcedureArgs,
  ProcedureReturnValue,
  Storage = Record<string, unknown>
>(
  args: {
    getProcedureAndArgs: (
      methodArgs: MethodArgs
    ) => [
      (
        | UnionOfProcedureFuncs<ProcedureArgs, ProcedureReturnValue, Storage>
        | ProcedureFunc<ProcedureArgs, ProcedureReturnValue, Storage>
      ),
      ProcedureArgs
    ];
  },
  context: Context
): ProcedureMethod<MethodArgs, ProcedureReturnValue, ProcedureReturnValue>;
export function createProcedureMethod<
  // eslint-disable-next-line @typescript-eslint/ban-types
  MethodArgs extends {},
  ProcedureArgs,
  ProcedureReturnValue,
  ReturnValue,
  Storage = Record<string, unknown>
>(
  args: {
    getProcedureAndArgs: (
      methodArgs: MethodArgs
    ) => [
      (
        | UnionOfProcedureFuncs<ProcedureArgs, ProcedureReturnValue, Storage>
        | ProcedureFunc<ProcedureArgs, ProcedureReturnValue, Storage>
      ),
      ProcedureArgs
    ];
    transformer: (value: ProcedureReturnValue) => ReturnValue | Promise<ReturnValue>;
  },
  context: Context
): ProcedureMethod<MethodArgs, ProcedureReturnValue, ReturnValue>;
// eslint-disable-next-line require-jsdoc
export function createProcedureMethod<
  MethodArgs,
  ProcedureArgs,
  ProcedureReturnValue,
  ReturnValue = ProcedureReturnValue,
  Storage = Record<string, unknown>
>(
  args: {
    getProcedureAndArgs: (
      methodArgs?: MethodArgs
    ) => [
      (
        | UnionOfProcedureFuncs<ProcedureArgs, ProcedureReturnValue, Storage>
        | ProcedureFunc<ProcedureArgs, ProcedureReturnValue, Storage>
      ),
      ProcedureArgs
    ];
    transformer?: (value: ProcedureReturnValue) => ReturnValue | Promise<ReturnValue>;
    voidArgs?: true;
    optionalArgs?: true;
  },
  context: Context
):
  | ProcedureMethod<MethodArgs, ProcedureReturnValue, ReturnValue>
  | OptionalArgsProcedureMethod<MethodArgs, ProcedureReturnValue, ReturnValue>
  | NoArgsProcedureMethod<ProcedureReturnValue, ReturnValue> {
  const { getProcedureAndArgs, transformer, voidArgs, optionalArgs } = args;

  const prepareArgs = (
    procArgs: ProcedureArgs
  ): {
    args: ProcedureArgs;
    transformer?: undefined | ((value: ProcedureReturnValue) => ReturnValue | Promise<ReturnValue>);
  } => ({
    args: procArgs,
    transformer,
  });

  if (voidArgs) {
    const voidMethod = (
      opts: ProcedureOpts = {}
    ): Promise<GenericPolymeshTransaction<ProcedureReturnValue, ReturnValue>> => {
      const [proc, procArgs] = getProcedureAndArgs();
      return proc().prepare(prepareArgs(procArgs), context, opts);
    };

    voidMethod.checkAuthorization = (
      opts: ProcedureOpts = {}
    ): Promise<ProcedureAuthorizationStatus> => {
      const [proc, procArgs] = getProcedureAndArgs();

      return proc().checkAuthorization(procArgs, context, opts);
    };

    return voidMethod;
  }

  if (optionalArgs) {
    const methodWithOptionalArgs = (
      methodArgs?: MethodArgs,
      opts: ProcedureOpts = {}
    ): Promise<GenericPolymeshTransaction<ProcedureReturnValue, ReturnValue>> => {
      const [proc, procArgs] = getProcedureAndArgs(methodArgs);
      return proc().prepare(prepareArgs(procArgs), context, opts);
    };

    methodWithOptionalArgs.checkAuthorization = (
      methodArgs?: MethodArgs,
      opts: ProcedureOpts = {}
    ): Promise<ProcedureAuthorizationStatus> => {
      const [proc, procArgs] = getProcedureAndArgs(methodArgs);

      return proc().checkAuthorization(procArgs, context, opts);
    };

    return methodWithOptionalArgs;
  }

  const method = (
    methodArgs: MethodArgs,
    opts: ProcedureOpts = {}
  ): Promise<GenericPolymeshTransaction<ProcedureReturnValue, ReturnValue>> => {
    const [proc, procArgs] = getProcedureAndArgs(methodArgs);
    return proc().prepare(prepareArgs(procArgs), context, opts);
  };

  method.checkAuthorization = (
    methodArgs: MethodArgs,
    opts: ProcedureOpts = {}
  ): Promise<ProcedureAuthorizationStatus> => {
    const [proc, procArgs] = getProcedureAndArgs(methodArgs);

    return proc().checkAuthorization(procArgs, context, opts);
  };

  return method;
}

/**
 * @hidden
 */
export function assertIsInteger(value: BigNumber): void {
  if (!value.isInteger()) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The number must be an integer',
    });
  }
}

/**
 * @hidden
 */
export function assertIsPositive(value: BigNumber): void {
  if (value.isNegative()) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The number must be positive',
    });
  }
}

/**
 * @hidden
 */
export function assertAddressValid(address: string, ss58Format: BigNumber): void {
  let encodedAddress: string;
  try {
    encodedAddress = encodeAddress(decodeAddress(address), ss58Format.toNumber());
  } catch (err) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The supplied address is not a valid SS58 address',
      data: { address, expectedFormat: ss58Format.toString() },
    });
  }

  if (address !== encodedAddress) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: "The supplied address is not encoded with the chain's SS58 format",
      data: {
        ss58Format: ss58Format.toString(),
      },
    });
  }
}

/**
 * @hidden
 *
 * Validates a ticker value
 */
export function assertTickerValid(ticker: string): void {
  if (!ticker.length || ticker.length > MAX_TICKER_LENGTH) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: `Ticker length must be between 1 and ${MAX_TICKER_LENGTH} characters`,
    });
  }

  if (!isPrintableAscii(ticker)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Only printable ASCII is allowed as ticker name',
    });
  }

  if (ticker !== ticker.toUpperCase()) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Ticker cannot contain lower case letters',
    });
  }
}

/**
 * @hidden
 *
 * Validates a ticker's length against the chain's current ticker registration rules.
 *
 * @note this is distinct from {@link assertTickerValid}, which enforces the fixed 12 byte
 *   width of the on chain `Ticker` type. `maxTickerLength` is a separate, governance
 *   configurable ceiling (never greater than 12) used to validate new ticker registrations
 */
export async function assertTickerLengthValid(ticker: string, context: Context): Promise<void> {
  const {
    polymeshApi: {
      query: {
        asset: { tickerConfig },
      },
    },
  } = context;

  const { maxTickerLength: rawMaxTickerLength } = await tickerConfig();
  const maxTickerLength = u8ToBigNumber(rawMaxTickerLength);

  if (!ticker.length || maxTickerLength.lt(ticker.length)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: `Ticker length must be between 1 and ${maxTickerLength.toString()} characters`,
      data: { maxTickerLength },
    });
  }
}

/**
 * @hidden
 */
export async function getTickerForAsset(id: string, context: Context): Promise<string | undefined> {
  const {
    polymeshApi: {
      query: { asset },
    },
  } = context;
  let ticker;
  const rawAssetId = stringToAssetId(id, context);
  const rawTicker = await asset.assetIdTicker(rawAssetId);
  if (rawTicker.isSome) {
    ticker = tickerToString(rawTicker.unwrap());
  }
  return ticker;
}

/**
 * @hidden
 */
export async function getAssetIdForTicker(ticker: string, context: Context): Promise<string> {
  const {
    polymeshApi: {
      query: { asset },
    },
  } = context;
  assertTickerValid(ticker);
  const rawTicker = stringToTicker(ticker, context);
  const rawAssetId = await asset.tickerAssetId(rawTicker);
  if (rawAssetId.isNone) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: `There is no Asset with ticker: "${ticker}"`,
    });
  }
  return assetIdToString(rawAssetId.unwrap());
}

/**
 * @hidden
 */
export async function getAssetIdAndTicker(
  assetId: string,
  context: Context
): Promise<{
  ticker?: string | undefined;
  assetId: string;
}> {
  const ticker = await getTickerForAsset(assetId, context);

  return {
    ticker,
    assetId,
  };
}

/**
 * @hidden
 */
export function asUuid(id: string): string {
  if (isHexUuid(id)) {
    return hexToUuid(id);
  }

  return id;
}

/**
 * @hidden
 */
export async function asBaseAsset(asset: string | BaseAsset, context: Context): Promise<BaseAsset> {
  if (asset instanceof BaseAsset) {
    return asset;
  }

  if (isUuid(asset) || isHexUuid(asset)) {
    return new BaseAsset({ assetId: asUuid(asset) }, context);
  }

  assertTickerValid(asset);
  const id = await getAssetIdForTicker(asset, context);
  return new BaseAsset({ assetId: id }, context);
}

/**
 * @hidden
 */
export async function asAssetId(asset: string | BaseAsset, context: Context): Promise<string> {
  if (asset instanceof BaseAsset) {
    return asset.id;
  }

  const base = await asBaseAsset(asset, context);

  return base.id;
}

/**
 * @hidden
 *
 * Assemble a holder's balance of a fungible Asset. `free` is what the holder can send, since the
 *   chain moves neither locked nor frozen tokens on the holder's behalf. It is clamped at zero,
 *   because an agent can set the frozen amount above the balance
 */
export function assembleHolderBalance(
  asset: FungibleAsset,
  total: BigNumber,
  locked: BigNumber,
  frozen: BigNumber
): PortfolioBalance {
  return {
    asset,
    total,
    locked,
    frozen,
    free: BigNumber.max(total.minus(locked).minus(frozen), 0),
  };
}

/**
 * @hidden
 *
 * Read a storage map at any number of keys. A `.multi` read takes at most `MAX_PAGE_SIZE` of them, so
 *   more are split over several
 *
 * @param readKeys - reads the values of the keys it is given with `.multi`
 *
 * @returns the values in the order of the keys. Nothing is requested if there are none
 */
export async function readMulti<Key, Value>(
  readKeys: (keys: Key[]) => Promise<Value[]>,
  keys: Key[]
): Promise<Value[]> {
  const values = await Promise.all(
    chunk(keys, MAX_PAGE_SIZE.toNumber()).map(keyChunk => readKeys(keyChunk))
  );

  return values.flat();
}

/**
 * @hidden
 *
 * Read the balances of a holder at a known set of storage keys, one for each Asset
 *
 * @param storage.totals - what the holder has of each Asset, or where to read it
 * @param storage.frozen - absent before Polymesh 8.1.1, where nothing can be frozen
 */
export async function getHolderBalances<Key>(
  assets: FungibleAsset[],
  keys: Key[],
  storage: {
    totals: u128[] | { multi: (keys: Key[]) => Promise<u128[]> };
    locked: { multi: (keys: Key[]) => Promise<u128[]> };
    frozen: { multi: (keys: Key[]) => Promise<u128[]> } | undefined;
  }
): Promise<PortfolioBalance[]> {
  const { totals, locked, frozen } = storage;

  const [rawTotals, rawLocked, rawFrozen] = await Promise.all([
    Array.isArray(totals) ? totals : readMulti(rawKeys => totals.multi(rawKeys), keys),
    readMulti(rawKeys => locked.multi(rawKeys), keys),
    frozen ? readMulti(rawKeys => frozen.multi(rawKeys), keys) : [],
  ]);

  return assets.map((asset, index) => {
    const frozenAmount = rawFrozen[index];

    return assembleHolderBalance(
      asset,
      balanceToBigNumber(rawTotals[index]!),
      balanceToBigNumber(rawLocked[index]!),
      frozenAmount ? balanceToBigNumber(frozenAmount) : new BigNumber(0)
    );
  });
}

/**
 * @hidden
 *
 * Type a chain API member as possibly absent
 *
 * The augmented types describe the newest runtime the SDK supports, so a storage entry or extrinsic
 *   added in a later release is typed as always present — even when connected to a chain that
 *   predates it, where it is `undefined` at runtime. Assigning through this keeps the guard
 *   honest to the type system, which would otherwise narrow it away
 */
export function asOptionalApi<T>(member: T): T | undefined {
  return member;
}

/**
 * @hidden
 *
 * Read how an Asset agent has frozen one holder of an Asset: whether it is frozen outright, and how
 *   much of its balance is frozen. An Account's freeze is kept by the Asset pallet, a Portfolio's by
 *   the Portfolio pallet
 *
 * @note reports an unfrozen holder before Polymesh 8.1.1, whose metadata has none of this storage
 */
export async function getHolderFreezeStatus(
  holder: AssetHolderLike,
  asset: BaseAsset,
  context: Context
): Promise<HolderFreezeStatus> {
  const {
    polymeshApi: {
      query: { asset: assetQuery, portfolio: portfolioQuery },
    },
  } = context;

  const holderId = assetHolderLikeToAssetHolderId(holder);
  const rawAssetId = assetToMeshAssetId(asset, context);

  let rawIsFrozen;
  let rawFrozen;

  if (typeof holderId === 'string') {
    const rawAccountId = stringToAccountId(holderId, context);

    [rawIsFrozen, rawFrozen] = await Promise.all([
      asOptionalApi(assetQuery.frozenAccounts)?.(rawAccountId, rawAssetId),
      asOptionalApi(assetQuery.frozenBalance)?.(rawAccountId, rawAssetId),
    ]);
  } else {
    const rawPortfolioId = portfolioIdToMeshPortfolioId(holderId, context);

    [rawIsFrozen, rawFrozen] = await Promise.all([
      asOptionalApi(portfolioQuery.frozenPortfolios)?.(rawPortfolioId, rawAssetId),
      asOptionalApi(portfolioQuery.portfolioFrozenAssets)?.(rawPortfolioId, rawAssetId),
    ]);
  }

  return {
    isFrozen: rawIsFrozen ? boolToBoolean(rawIsFrozen) : false,
    frozen: rawFrozen ? balanceToBigNumber(rawFrozen) : new BigNumber(0),
  };
}

/**
 * @hidden
 *
 * Ask the chain whether a receiver would have to affirm a transfer of an Asset. Its rule weighs the
 *   setting of the Identity that governs the receiver (a Portfolio's custodian, else the owner), what
 *   that Identity and the Portfolio have pre-approved, and the Assets exempt from affirmation
 */
export async function isReceiverAffirmationRequired(
  receiver: AssetHolderLike,
  assetId: string,
  context: Context
): Promise<boolean> {
  const { settlementApi } = context.polymeshApi.call;

  const { isAutomatic } = await settlementApi.getReceiverAffirmationRequirement(
    assetHolderIdToMeshAssetHolder(assetHolderLikeToAssetHolderId(receiver), context),
    stringToAssetId(assetId, context)
  );

  return !isAutomatic;
}

/**
 * @hidden
 *
 * Read from the chain, in one request, how each holder stands on an Instruction. A holder that is not
 *   on the legs, or whose Instruction was pruned, is `Unknown`
 */
export async function getHolderAffirmationStatuses(
  affirmations: [PolymeshPrimitivesAssetAssetHolder, u64][],
  context: Context
): Promise<AffirmationStatus[]> {
  const { settlement } = context.polymeshApi.query;

  const rawStatuses = await settlement.userAffirmations.multi(affirmations);

  return rawStatuses.map(meshAffirmationStatusToAffirmationStatus);
}

/**
 * @hidden
 *
 * Read which NFTs an Asset agent has frozen for a holder, in the order they are given
 *
 * @note reports none before Polymesh 8.2, whose metadata doesn't have this storage
 */
export async function areNftsFrozen(
  holder: AssetHolderLike,
  nfts: Nft[],
  context: Context
): Promise<boolean[]> {
  const frozenNft = asOptionalApi(context.polymeshApi.query.nft.frozenNFT);

  if (!frozenNft) {
    return nfts.map(() => false);
  }

  const rawHolder = assetHolderIdToMeshAssetHolder(assetHolderLikeToAssetHolderId(holder), context);
  const keys = nfts.map(({ collection, id }) =>
    tuple(assetToMeshAssetId(collection, context), rawHolder, bigNumberToU64(id, context))
  );

  const rawFrozen = await readMulti(rawKeys => frozenNft.multi(rawKeys), keys);

  return rawFrozen.map(boolToBoolean);
}

/**
 * @hidden
 *
 * Group the NFTs of a holder by the collection they belong to, in the order the collections come up
 */
export async function groupHeldNfts(
  holder: AssetHolderLike,
  held: { nft: Nft; isLocked: boolean }[],
  context: Context
): Promise<PortfolioCollection[]> {
  const grouped = new Map<string, PortfolioCollection>();

  const areFrozen = await areNftsFrozen(
    holder,
    held.map(({ nft }) => nft),
    context
  );

  held.forEach(({ nft, isLocked }, index) => {
    const assetId = nft.collection.id;
    const group = grouped.get(assetId) ?? {
      collection: new NftCollection({ assetId }, context),
      free: [],
      locked: [],
      frozen: [],
      total: new BigNumber(0),
    };
    const isFrozen = areFrozen[index]!;

    if (isLocked) {
      group.locked.push(nft);
    }

    if (isFrozen) {
      group.frozen.push(nft);
    }

    if (!isLocked && !isFrozen) {
      group.free.push(nft);
    }

    grouped.set(assetId, { ...group, total: group.total.plus(1) });
  });

  return [...grouped.values()];
}

/**
 * @hidden
 *
 * Index balance storage entries keyed `(holder, AssetId)` by Asset ID, for a holder whose entries
 *   were read with a prefix scan
 */
export function balanceEntriesByAssetId(
  entries: [StorageKey<[Codec, PolymeshPrimitivesAssetAssetId]>, u128][]
): Record<string, BigNumber> {
  const balances: Record<string, BigNumber> = {};

  entries.forEach(([key, balance]) => {
    balances[assetIdToString(key.args[1])] = balanceToBigNumber(balance);
  });

  return balances;
}

/**
 * @hidden
 *
 * @note alternatively {@link asBaseAsset} returns a generic `BaseAsset`, but is synchronous
 */
export async function asAsset(asset: string | Asset, context: Context): Promise<Asset> {
  const assetId = typeof asset === 'string' ? await asAssetId(asset, context) : asset.id;

  const fungible = new FungibleAsset({ assetId }, context);
  const collection = new NftCollection({ assetId }, context);

  const [isAsset, isCollection] = await Promise.all([fungible.exists(), collection.exists()]);

  if (isCollection) {
    return collection;
  }
  if (isAsset) {
    return fungible;
  }

  throw new PolymeshError({
    code: ErrorCode.DataUnavailable,
    message: `No asset exists with asset ID: "${assetId}"`,
  });
}

/**
 * @hidden
 * Transforms asset or ticker into a `FungibleAsset` entity
 */
export async function asFungibleAsset(
  asset: string | BaseAsset,
  context: Context
): Promise<FungibleAsset> {
  if (asset instanceof FungibleAsset) {
    return asset;
  }

  const assetId = await asAssetId(asset, context);

  return new FungibleAsset({ assetId }, context);
}

/**
 * @hidden
 */
export function xor(a: boolean, b: boolean): boolean {
  return a !== b;
}

/**
 * @hidden
 * Transform a conversion util into a version that returns null if the input is falsy
 */
export function optionize<InputType, OutputType, RestType extends unknown[]>(
  converter: (input: InputType, ...rest: RestType) => OutputType
): (val: InputType | null | undefined, ...rest: RestType) => OutputType | null {
  return (value: InputType | null | undefined, ...rest: RestType): OutputType | null => {
    const data = value ?? null;
    return data && converter(data, ...rest);
  };
}

/**
 * @hidden
 * Compare two tags/modules and return true if they are equal, or if one is the other one's module
 */
export function isModuleOrTagMatch(a: TxTag | ModuleName, b: TxTag | ModuleName): boolean {
  const aIsTag = a.includes('.');
  const bIsTag = b.includes('.');

  // a tag b module
  if (aIsTag && !bIsTag) {
    return a.split('.')[0] === b;
  }

  // a module b tag
  if (!aIsTag && bIsTag) {
    return a === b.split('.')[0];
  }

  // both tags or both modules
  return a === b;
}

/**
 * @hidden
 *
 * Recursively convert a value into a human readable (JSON compliant) version:
 *   - Entities are converted via their `.toHuman` method
 *   - Dates are converted to ISO strings
 *   - BigNumbers are converted to numerical strings
 */
export function toHumanReadable<T>(obj: T): HumanReadableType<T> {
  if (isEntity<unknown, HumanReadableType<T>>(obj)) {
    return obj.toHuman();
  }

  if (BigNumber.isBigNumber(obj)) {
    return obj.toString() as HumanReadableType<T>;
  }

  if (obj instanceof Date) {
    return obj.toISOString() as HumanReadableType<T>;
  }

  if (Array.isArray(obj)) {
    return obj.map(toHumanReadable) as HumanReadableType<T>;
  }

  if (obj && typeof obj === 'object') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return mapValues(obj as any, val => toHumanReadable(val)) as HumanReadableType<T>;
  }

  return obj as HumanReadableType<T>;
}

/**
 * @hidden
 *
 * Return whether the two arrays have same elements.
 * It uses a `comparator` function to check if elements are equal.
 * If no comparator function is provided, it uses `isEqual` function of `lodash`
 */
export function hasSameElements<T>(
  first: T[],
  second: T[],
  comparator: (a: T, b: T) => boolean = isEqual
): boolean {
  return !differenceWith(first, second, comparator).length && first.length === second.length;
}

/**
 * @hidden
 *
 * Perform a deep comparison between two compliance conditions, whichever side of a transfer each is about.
 *   Used to join the sender and receiver halves of a condition, which the chain stores separately
 */
export function conditionsAreEqualExceptTarget(
  a: Condition | InputCondition,
  b: Condition | InputCondition
): boolean {
  let equalClaims = false;
  const { type: aType, trustedClaimIssuers: aClaimIssuers = [] } = a;
  const { type: bType, trustedClaimIssuers: bClaimIssuers = [] } = b;

  if (isSingleClaimCondition(a) && isSingleClaimCondition(b)) {
    equalClaims = isEqual(a.claim, b.claim);
  } else if (isMultiClaimCondition(a) && isMultiClaimCondition(b)) {
    const { claims: aClaims } = a;
    const { claims: bClaims } = b;

    equalClaims = hasSameElements(aClaims, bClaims);
  } else if (aType === ConditionType.IsIdentity && bType === ConditionType.IsIdentity) {
    equalClaims = signerToString(a.identity) === signerToString(b.identity);
  } else if (aType === ConditionType.IsExternalAgent && bType === ConditionType.IsExternalAgent) {
    equalClaims = true;
  }

  const equalClaimIssuers = hasSameElements(
    aClaimIssuers,
    bClaimIssuers,
    (
      { identity: aIdentity, trustedFor: aTrustedFor },
      { identity: bIdentity, trustedFor: bTrustedFor }
    ) =>
      signerToString(aIdentity) === signerToString(bIdentity) &&
      hasSameElements(aTrustedFor || [], bTrustedFor || [])
  );

  return aType === bType && equalClaims && equalClaimIssuers;
}

/**
 * @hidden
 *
 * Perform a deep comparison between two compliance conditions
 */
export function conditionsAreEqual(
  a: Condition | InputCondition,
  b: Condition | InputCondition
): boolean {
  return a.target === b.target && conditionsAreEqualExceptTarget(a, b);
}

/**
 * @hidden
 *
 * Transforms `InputCACheckpoint` values to `Checkpoint | CheckpointSchedule | Date` for easier processing
 */
export async function getCheckpointValue(
  checkpoint: InputCaCheckpoint,
  asset: string | FungibleAsset,
  context: Context
): Promise<Checkpoint | CheckpointSchedule | Date> {
  if (
    checkpoint instanceof Checkpoint ||
    checkpoint instanceof CheckpointSchedule ||
    checkpoint instanceof Date
  ) {
    return checkpoint;
  }
  const assetEntity = await asFungibleAsset(asset, context);
  const { type, id } = checkpoint;
  if (type === CaCheckpointType.Existing) {
    return assetEntity.checkpoints.getOne({ id });
  } else {
    return (
      await assetEntity.checkpoints.schedules.getOne({
        id,
      })
    ).schedule;
  }
}

/**
 * @hidden
 */
export interface TxAndArgsArray<Args extends Readonly<unknown[]> = Readonly<unknown[]>> {
  transaction: PolymeshTx<Args>;
  argsArray: Args[];
}

type MapTxAndArgsArray<Args extends Readonly<unknown[][]>> = {
  [K in keyof Args]: Args[K] extends unknown[] ? TxAndArgsArray<Args[K]> : never;
};

/**
 * @hidden
 */
function mapArgs<Args extends unknown[] | []>({
  transaction,
  argsArray,
}: TxAndArgsArray<Args>): MapTxWithArgs<Args[]> {
  return argsArray.map(args => ({
    transaction,
    args,
  })) as unknown as MapTxWithArgs<Args[]>;
}

/**
 * Assemble the `transactions` array that is expected in a `BatchTransactionSpec` from a set of parameter arrays with their
 *   respective transaction
 *
 * @note This method ensures type safety for batches with a variable amount of transactions
 */
export function assembleBatchTransactions<ArgsArray extends Readonly<unknown[][]>>(
  txsAndArgs: MapTxAndArgsArray<ArgsArray>
): MapTxWithArgs<unknown[][]> {
  return flatMap(txsAndArgs, mapArgs) as unknown as MapTxWithArgs<unknown[][]>;
}

/**
 * @hidden
 *
 * Returns portfolio numbers for a set of portfolio names
 */
export async function getPortfolioIdsByName(
  rawIdentityId: PolymeshPrimitivesIdentityId,
  rawNames: Bytes[],
  context: Context
): Promise<(BigNumber | null)[]> {
  const {
    polymeshApi: {
      query: { portfolio },
    },
  } = context;

  const rawPortfolioNumbers = await portfolio.nameToNumber.multi(
    rawNames.map<[PolymeshPrimitivesIdentityId, Bytes]>(name => [rawIdentityId, name])
  );

  return rawPortfolioNumbers.map(number => {
    const rawPortfolioId = number.unwrapOr(null);
    return optionize(u64ToBigNumber)(rawPortfolioId);
  });
}

/**
 * @hidden
 *
 * Check if a transaction matches the type of its args. Returns the same value but stripped of the types. This function has no logic, it's strictly
 *   for type safety when returning a `BatchTransactionSpec` with a variable amount of transactions
 */
export function checkTxType<Args extends unknown[]>(tx: TxWithArgs<Args>): TxWithArgs<unknown[]> {
  return tx as unknown as TxWithArgs<unknown[]>;
}

/**
 * @hidden
 *
 * Add an empty handler to a promise to avoid false positive unhandled promise errors. The original promise
 *   is returned, so rejections are still bubbled up and caught properly. This is an ugly hack and should be used
 *   sparingly and only if you KNOW that rejections will be handled properly down the line
 *
 * More info:
 *
 * - https://github.com/facebook/jest/issues/6028#issuecomment-567851031
 * - https://stackoverflow.com/questions/59060508/how-to-handle-an-unhandled-promise-rejection-asynchronously
 * - https://stackoverflow.com/questions/40920179/should-i-refrain-from-handling-promise-rejection-asynchronously/40921505#40921505
 */
export function defusePromise<T>(promise: Promise<T>): Promise<T> {
  promise.catch(noop);

  return promise;
}

/**
 * @hidden
 *
 * Transform an array of Identities into exempted IDs for Transfer Managers.
 *
 * @note even though the signature for `addExemptedEntities` requires `ScopeId`s as parameters,
 *   it accepts and handles `PolymeshPrimitivesIdentityId` parameters as well. Nothing special has to be done typing-wise since they're both aliases
 *   for `U8aFixed`
 *
 * @throws
 *   - if there are duplicated Identities/ScopeIDs
 */
export function getExemptedIds(identities: (string | Identity)[], context: Context): string[] {
  const exemptedIds: string[] = [];

  const identityEntities = identities.map(identity => asIdentity(identity, context));

  exemptedIds.push(...identityEntities.map(identity => asDid(identity)));
  const hasDuplicates = uniq(exemptedIds).length !== exemptedIds.length;

  if (hasDuplicates) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'One or more of the passed exempted Identities are repeated or have the same Scope ID',
    });
  }

  return exemptedIds;
}

/**
 * @hidden
 *
 * Get the allowed majors for a given range and supported spec semver
 */
export const getAllowedMajors = (range: string, supportedSpecSemver: string): string[] => {
  const lowMajor = major(supportedSpecSemver).toString();
  const versions = range.split('||');
  if (versions.length === 1) {
    return [lowMajor];
  }
  const higherAllowedSpec = versions[versions.length - 1]!.trim();
  if (!higherAllowedSpec) {
    return [lowMajor];
  }
  const higherVersion = coerce(higherAllowedSpec)?.version;
  if (!higherVersion) {
    return [lowMajor];
  }
  const highMajor = major(higherVersion).toString();
  return [lowMajor, highMajor];
};

/**
 * @hidden
 *
 * Add a dot to a number every three digits from right to left
 */
function addDotSeparator(value: number): string {
  let result = '';

  value
    .toString()
    .split('')
    .reverse()
    .forEach((char, index) => {
      if ((index + 1) % 3 === 1 && index !== 0) {
        result = `.${result}`;
      }

      result = `${char}${result}`;
    });

  return result;
}

/**
 * @hidden
 */
function assertExpectedSpecVersion(
  data: { result: { specVersion: number } },
  reject: (reason?: unknown) => void,
  isPrivateSupported: boolean
): void {
  const {
    result: { specVersion },
  } = data;

  /*
   * the spec version number comes as a single number (e.g. 5000000). It should be parsed as xxx_yyy_zzz
   * where xxx is the major version, yyy is the minor version, and zzz is the patch version. So for example, 5001023
   * would be version 5.1.23
   */
  const specVersionAsSemver = addDotSeparator(specVersion)
    .split('.')
    // remove leading zeroes, for example 020 becomes 20, 000 becomes 0
    .map((ver: string) => ver.replace(/^0+(?!$)/g, ''))
    .join('.');

  const supportedSemver = isPrivateSupported
    ? PRIVATE_SUPPORTED_SPEC_SEMVER
    : SUPPORTED_SPEC_SEMVER;

  const supportedSpecVersionRange = isPrivateSupported
    ? PRIVATE_SUPPORTED_SPEC_VERSION_RANGE
    : SUPPORTED_SPEC_VERSION_RANGE;

  const neededMajors = getAllowedMajors(supportedSpecVersionRange, supportedSemver);

  if (neededMajors.every(neededMajor => !satisfies(specVersionAsSemver, neededMajor))) {
    const error = new PolymeshError({
      code: ErrorCode.FatalError,
      message: 'Unsupported Polymesh chain spec version. Please upgrade the SDK',
      data: {
        specVersion: specVersionAsSemver,
        supportedVersionRange: supportedSemver,
      },
    });

    reject(error);
  }
}

/**
 * @hidden
 *
 * Get latest SQ version
 */
export async function getLatestSqVersion(context: Context): Promise<string> {
  const {
    data: {
      subqueryVersions: {
        nodes: [sqVersion],
      },
    },
  } = await context.queryMiddleware<Ensured<Query, 'subqueryVersions'>>(latestSqVersionQuery());

  return sqVersion?.version || '1.0.0';
}

/**
 * @hidden
 *
 * Checks SQ version compatibility with the SDK
 */
export async function warnUnexpectedSqVersion(context: Context): Promise<void> {
  const sqVersion = await getLatestSqVersion(context);
  if (lt(sqVersion, MINIMUM_SQ_VERSION)) {
    console.warn(
      `This version of the SDK supports Polymesh SubQuery version ${MINIMUM_SQ_VERSION} or higher. Please upgrade the MiddlewareV2`
    );
  }
}

/**
 * @hidden
 *
 * @returns protocol present in `url`, or `undefined` if one is not found
 */
export function extractProtocol(url: string): string | undefined {
  const matcher = /^(https?|wss?):\/\//;

  return matcher.exec(url)?.[1];
}

/**
 * @hidden
 */
function nodeWsDataToString(data: import('ws').RawData): string {
  if (typeof data === 'string') {
    return data;
  }

  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString();
  }

  if (Array.isArray(data)) {
    return Buffer.concat(data).toString();
  }

  return data.toString();
}

/**
 * @hidden
 *
 * Checks chain version. This function uses a websocket/fetch as it's intended to be called during initialization
 * @param nodeUrl - URL for the chain node
 * @returns A promise that resolves if the version is in the expected range, otherwise it will reject
 */
export async function assertExpectedChainVersion(nodeUrl: string): Promise<number> {
  const protocol = extractProtocol(nodeUrl);

  if (!protocol) {
    throw new PolymeshError({
      code: ErrorCode.General,
      message: 'nodeUrl must start with protocol. http(s) and ws(s) are supported',
      data: { nodeUrl, protocol },
    });
  }

  // Prefer the native WebSocket when available (browser, Cloudflare Workers, Node 18+).
  // Only fall back to the Node ws package when no native implementation exists.
  // eslint-disable-next-line @typescript-eslint/naming-convention
  const NodeWs =
    protocol.startsWith('ws') && typeof globalThis.WebSocket !== 'function'
      ? (await import('ws')).default
      : null;

  return new Promise<number>((resolve, reject) => {
    let confidentialAssetsSupported: boolean;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let specResponse: any;

    const checkResponses = (cleanup?: () => void): void => {
      if (specResponse && typeof confidentialAssetsSupported !== 'undefined') {
        assertExpectedSpecVersion(specResponse, reject, confidentialAssetsSupported);

        if (cleanup) {
          cleanup();
        }

        resolve(specResponse.result.specVersion);
      }
    };

    const handleError = (error: Error): void => {
      const err = new PolymeshError({
        code: ErrorCode.FatalError,
        message: `Could not connect to the Polymesh node at ${nodeUrl}`,
        data: { error },
      });
      reject(err);
    };

    const parseWsResponse = (payload: string): void => {
      const data = JSON.parse(payload);
      const { id } = data;

      if (id === CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id) {
        confidentialAssetsSupported = !!data.result;
      } else {
        specResponse = data;
      }
    };

    if (protocol.startsWith('ws')) {
      if (NodeWs === null) {
        const client = new globalThis.WebSocket(nodeUrl);

        client.onopen = (): void => {
          client.send(JSON.stringify(CONFIDENTIAL_ASSETS_SUPPORTED_CALL));
          client.send(JSON.stringify(STATE_RUNTIME_VERSION_CALL));
        };

        client.onmessage = (event): void => {
          const { data } = event;
          if (typeof data !== 'string') {
            handleError(new Error('Unexpected WebSocket message data type'));
            return;
          }

          parseWsResponse(data);
          checkResponses(() => client.close());
        };

        client.onerror = (): void => {
          client.close();
          handleError(new Error('WebSocket connection error'));
        };
      } else {
        const client = new NodeWs(nodeUrl);

        client.on('open', (): void => {
          client.send(JSON.stringify(CONFIDENTIAL_ASSETS_SUPPORTED_CALL));
          client.send(JSON.stringify(STATE_RUNTIME_VERSION_CALL));
        });

        client.on('message', (rawData): void => {
          parseWsResponse(nodeWsDataToString(rawData));
          checkResponses(() => client.close());
        });

        client.on('error', (error: Error): void => {
          client.close();
          handleError(error);
        });
      }
    } else {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const headers = { 'Content-Type': 'application/json' };

      fetch(nodeUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(CONFIDENTIAL_ASSETS_SUPPORTED_CALL),
      })
        .then(response => response.json())
        .then(data => {
          confidentialAssetsSupported = !!data.result;
          checkResponses();
        })
        .catch(error => handleError(error));

      fetch(nodeUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(STATE_RUNTIME_VERSION_CALL),
      })
        .then(response => response.json())
        .then(data => {
          specResponse = data;
          checkResponses();
        })
        .catch(error => handleError(error));
    }
  });
}

/**
 * @hidden
 * @returns true if the given StatType is able to track the data for the given transfer condition
 */
export function compareTransferRestrictionToStat(
  transferCondition: PolymeshPrimitivesTransferComplianceTransferCondition,
  type: StatType,
  claimIssuer?: StatClaimIssuer
): boolean {
  if (
    (type === StatType.Count && transferCondition.isMaxInvestorCount) ||
    (type === StatType.Balance && transferCondition.isMaxInvestorOwnership)
  ) {
    return true;
  }

  if (!claimIssuer) {
    return false;
  }

  const {
    issuer: { did: issuerDid },
    claimType,
  } = claimIssuer;

  let rawClaim, issuer;
  if (transferCondition.isClaimCount) {
    [rawClaim, issuer] = transferCondition.asClaimCount;
  } else if (transferCondition.isClaimOwnership) {
    [rawClaim, issuer] = transferCondition.asClaimOwnership;
  }
  if (rawClaim && issuer) {
    const restrictionIssuerDid = identityIdToString(issuer);
    const claim = statsClaimToStatClaimInputType(rawClaim);
    if (restrictionIssuerDid === issuerDid && claim.type === claimType) {
      return true;
    }
  }

  return false;
}

/**
 * @hidden
 * @param args.type TransferRestriction type that was given
 * @param args.claimIssuer optional Issuer and ClaimType for the scope of the Stat
 * @param context
 * @returns encoded StatType needed for the TransferRestriction to be enabled
 */
export function neededStatTypeForRestrictionInput(
  args: { type: TransferRestrictionType; claimIssuer?: StatClaimIssuer | undefined },
  context: Context
): PolymeshPrimitivesStatisticsStatType {
  const { type, claimIssuer } = args;

  const rawOp = transferRestrictionTypeToStatOpType(type, context);

  const rawIssuer = claimIssuer ? claimIssuerToMeshClaimIssuer(claimIssuer, context) : undefined;
  return statisticsOpTypeToStatType(
    {
      operationType: rawOp,
      claimIssuer: rawIssuer,
    },
    context
  );
}

/**
 * @hidden
 * @throws if stat is not found in the given set
 */
export function assertStatIsSet(currentStats: AssetStat[], restriction: TransferRestriction): void {
  const matches = currentStats.some(stat => {
    switch (restriction.type) {
      case TransferRestrictionType.Count:
        return stat.type === StatType.Count;
      case TransferRestrictionType.Percentage:
        return stat.type === StatType.Balance;
      case TransferRestrictionType.ClaimCount: {
        if (stat.type !== StatType.ScopedCount || !stat.claimIssuer) {
          return false;
        }
        const { issuer, claim } = restriction.value;
        return (
          stat.claimIssuer.issuer.did === issuer.did && stat.claimIssuer.claimType === claim.type
        );
      }
      case TransferRestrictionType.ClaimPercentage: {
        if (stat.type !== StatType.ScopedBalance || !stat.claimIssuer) {
          return false;
        }
        const { issuer, claim } = restriction.value;
        return (
          stat.claimIssuer.issuer.did === issuer.did && stat.claimIssuer.claimType === claim.type
        );
      }
      default:
        return false;
    }
  });

  if (!matches) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The appropriate stat type for this restriction is not set',
    });
  }
}

/**
 * @hidden
 *
 * Fetches Account permissions for the given secondary Accounts
 *
 * @note non secondary Accounts will be skipped, so there maybe less PermissionedAccounts returned than Accounts given
 *
 * @param args.accounts a list of accounts to fetch permissions for
 * @param args.identity optional. If passed, Accounts that are not part of the given Identity will be filtered out
 */
export async function getSecondaryAccountPermissions(
  args: { accounts: Account[]; identity?: Identity },
  context: Context,
  callback: SubCallback<PermissionedAccount[]>
): Promise<UnsubCallback>;

export async function getSecondaryAccountPermissions(
  args: { accounts: (Account | MultiSig)[]; identity?: Identity },
  context: Context
): Promise<PermissionedAccount[]>;
// eslint-disable-next-line require-jsdoc
export async function getSecondaryAccountPermissions(
  args: {
    accounts: (Account | MultiSig)[];
    identity?: Identity;
  },
  context: Context,
  callback?: SubCallback<PermissionedAccount[]>
): Promise<PermissionedAccount[] | UnsubCallback> {
  const {
    polymeshApi: {
      query: { identity: identityQuery },
    },
  } = context;

  const { accounts, identity } = args;

  const assembleResult = async (
    optKeyRecords: Option<PolymeshPrimitivesSecondaryKeyKeyRecord>[]
  ): Promise<PermissionedAccount[]> => {
    const permissionedAccounts = await allInOrder(
      optKeyRecords.map(async (optKeyRecord, index): Promise<PermissionedAccount | undefined> => {
        const account = accounts[index];

        if (!account || optKeyRecord.isNone) {
          return undefined;
        }

        const record = optKeyRecord.unwrap();

        if (
          !record.isSecondaryKey ||
          (identity && identityIdToString(record.asSecondaryKey) !== identity.did)
        ) {
          return undefined;
        }

        const { permissions, unmatchedPermissions } = await meshPermissionsToPermissionsV2(
          account,
          context
        );

        return { account, permissions, unmatchedPermissions };
      })
    );

    return permissionedAccounts.filter(
      (permissionedAccount): permissionedAccount is PermissionedAccount => !!permissionedAccount
    );
  };

  const identityKeys = accounts.map(({ address }) => stringToAccountId(address, context));
  if (callback) {
    return identityQuery.keyRecords.multi(identityKeys, async result => {
      const value = await assembleResult(result);
      await callback(value);
    });
  }
  const rawResults = await identityQuery.keyRecords.multi(identityKeys);

  return assembleResult(rawResults);
}

/**
 * @hidden
 */
export async function getIdentityFromKeyRecord(
  keyRecord: PolymeshPrimitivesSecondaryKeyKeyRecord,
  context: Context
): Promise<Identity | null> {
  const {
    polymeshApi: {
      query: { identity },
    },
  } = context;

  if (keyRecord.isPrimaryKey) {
    const did = identityIdToString(keyRecord.asPrimaryKey);
    return new Identity({ did }, context);
  } else if (keyRecord.isSecondaryKey) {
    const did = identityIdToString(keyRecord.asSecondaryKey);
    return new Identity({ did }, context);
  } else {
    const multiSigAddress = keyRecord.asMultiSigSignerKey;
    const optMultiSigKeyRecord = await identity.keyRecords(multiSigAddress);

    if (optMultiSigKeyRecord.isNone) {
      return null;
    }

    const multiSigKeyRecord = optMultiSigKeyRecord.unwrap();
    return getIdentityFromKeyRecord(multiSigKeyRecord, context);
  }
}

/**
 * @hidden
 *
 * helper to construct proper type asset
 *
 * @note `assetDetails` and `tickers` must have the same offset
 */
export function assembleAssetQuery(
  assetDetails: Option<PalletAssetAssetDetails>[],
  assetIds: string[],
  context: Context
): Asset[] {
  return assetDetails.map((rawDetails, index) => {
    const assetId = assetIds[index]!;
    const detail = rawDetails.unwrap();

    if (detail.assetType.isNonFungible) {
      return new NftCollection({ assetId }, context);
    } else {
      return new FungibleAsset({ assetId }, context);
    }
  });
}

/**
 * @hidden
 *
 * Read the summaries of many Assets from the chain, with one request for each kind of data rather
 *   than for each Asset
 *
 * @returns the summaries in the order of the Assets, with `null` for one that does not exist
 */
export async function getAssetSummaries(
  assets: (string | BaseAsset)[],
  context: Context
): Promise<(AssetSummary | null)[]> {
  const {
    polymeshApi: {
      query: { asset: assetQuery, nft },
    },
  } = context;

  const isTicker = (asset: string | BaseAsset): asset is string =>
    typeof asset === 'string' && !isUuid(asset) && !isHexUuid(asset);

  const tickers = [...new Set(assets.filter(isTicker))];
  tickers.forEach(ticker => assertTickerValid(ticker));
  const tickerIds = await readMulti(
    keys => assetQuery.tickerAssetId.multi(keys),
    tickers.map(ticker => stringToTicker(ticker, context))
  );
  const idByTicker = new Map(
    tickerIds.map((id, index) => [tickers[index], id.isSome ? assetIdToString(id.unwrap()) : null])
  );

  const requested = assets.map(asset => {
    if (typeof asset !== 'string') {
      return asset.id;
    }

    return isTicker(asset) ? idByTicker.get(asset) ?? null : asUuid(asset);
  });
  const assetIds = [...new Set(requested.filter((id): id is string => id !== null))];

  if (!assetIds.length) {
    return requested.map(() => null);
  }

  const rawIds = assetIds.map(id => stringToAssetId(id, context));
  const [details, names, rawTickers, frozen, nftCounts] = await Promise.all([
    readMulti(keys => assetQuery.assets.multi(keys), rawIds),
    readMulti(keys => assetQuery.assetNames.multi(keys), rawIds),
    readMulti(keys => assetQuery.assetIdTicker.multi(keys), rawIds),
    readMulti(keys => assetQuery.frozen.multi(keys), rawIds),
    readMulti(keys => nft.nfTsInCollection.multi(keys), rawIds),
  ]);

  const types = details.map(detail =>
    detail.isSome ? assetTypeToKnownOrId(detail.unwrap().assetType).value : null
  );
  const customIds = uniqBy(
    types.filter((type): type is BigNumber => BigNumber.isBigNumber(type)),
    id => id.toString()
  );
  const customNames = await readMulti(
    keys => assetQuery.customTypes.multi(keys),
    customIds.map(id => bigNumberToU32(id, context))
  );
  const customNameById = new Map(
    customNames.map((name, index) => [customIds[index]!.toString(), bytesToString(name)])
  );

  const summaries = new Map<string, AssetSummary>();
  details.forEach((detail, index) => {
    const type = types[index];

    if (detail.isNone || !type) {
      return;
    }

    const assetId = assetIds[index]!;
    const { totalSupply, divisible, ownerDid, assetType } = detail.unwrap();
    const nonFungible = assetType.isNonFungible;
    const name = names[index]!;
    const rawTicker = rawTickers[index]!;

    summaries.set(assetId, {
      asset: nonFungible
        ? new NftCollection({ assetId }, context)
        : new FungibleAsset({ assetId }, context),
      name: name.isSome ? bytesToString(name.unwrap()) : '',
      ticker: rawTicker.isSome ? tickerToString(rawTicker.unwrap()) : null,
      assetType: BigNumber.isBigNumber(type) ? customNameById.get(type.toString())! : type,
      nonFungible,
      isDivisible: boolToBoolean(divisible),
      isFrozen: boolToBoolean(frozen[index]!),
      owner: new Identity({ did: identityIdToString(ownerDid) }, context),
      // the chain keeps no supply for a collection
      totalSupply: nonFungible
        ? u64ToBigNumber(nftCounts[index]!)
        : balanceToBigNumber(totalSupply),
    });
  });

  return requested.map(id => (id && summaries.get(id)) || null);
}

/**
 * @hidden
 */
export function asNftId(nft: Nft | BigNumber): BigNumber {
  if (BigNumber.isBigNumber(nft)) {
    return nft;
  } else {
    return nft.id;
  }
}

/**
 * @hidden
 */
export function areSameClaims(
  claim: Claim,
  { scope, type, customClaimTypeId }: MiddlewareClaim
): boolean {
  // filter out deprecated claim types. The middleware does not index `NoData` or the investor
  // uniqueness claims at all
  if (type === ClaimTypeEnum.NoType) {
    return false;
  }

  if (isScopedClaim(claim) && scope && !isEqual(middlewareScopeToScope(scope), claim.scope)) {
    return false;
  }

  if (
    type === ClaimTypeEnum.Custom &&
    claim.type === ClaimType.Custom &&
    customClaimTypeId &&
    !claim.customClaimTypeId.isEqualTo(customClaimTypeId)
  ) {
    return false;
  }

  return ClaimType[type] === claim.type;
}

/**
 * @hidden
 *
 * Whether the chain has voided a request made to an Account
 *
 * @param rawOutdatedId - the last request the chain has voided for that Account. It voids all those made so far at once
 */
export function isAuthorizationOutdated(authId: BigNumber, rawOutdatedId: Option<u64>): boolean {
  return rawOutdatedId.isSome && authId.lte(u64ToBigNumber(rawOutdatedId.unwrap()));
}

/**
 * @hidden
 *
 * Whether the chain has voided each request to become an Agent of an Asset. It voids all those made so far
 *   to an Identity when that Identity stops being an Agent of the Asset. Any other request is `false`
 *
 * @note chains before 8.2 never void them
 */
export async function areAgentRequestsOutdated(
  requests: Pick<AuthorizationRequest, 'authId' | 'data' | 'target'>[],
  context: Context
): Promise<boolean[]> {
  const agentRequests = requests.flatMap(({ authId, data, target }, index) =>
    data.type === AuthorizationType.BecomeAgent && 'did' in target
      ? [{ index, authId, asset: data.value.asset, did: target.did }]
      : []
  );

  const outdated = requests.map(() => false);

  if (!agentRequests.length) {
    return outdated;
  }

  const agentAuthCutoff = asOptionalApi(context.polymeshApi.query.externalAgents.agentAuthCutoff);

  if (!agentAuthCutoff) {
    return outdated;
  }

  const rawCutoffs = await agentAuthCutoff.multi(
    agentRequests.map(({ asset, did }) =>
      tuple(assetToMeshAssetId(asset, context), stringToIdentityId(did, context))
    )
  );

  agentRequests.forEach(({ index, authId }, position) => {
    outdated[index] = authId.lte(u64ToBigNumber(rawCutoffs[position]!));
  });

  return outdated;
}

/**
 * @hidden
 */
export function assertNoPendingAuthorizationExists(params: {
  authorizationRequests: AuthorizationRequest[];
  message: string;
  authorization: Partial<Authorization>;
  issuer?: Identity;
  target?: string | Identity;
}): void {
  const {
    authorizationRequests,
    message,
    authorization,
    target: targetToCheck,
    issuer: issuerToCheck,
  } = params;

  if (authorizationRequests.length === 0) {
    return;
  }

  const pendingAuthorization = authorizationRequests.find(authorizationRequest => {
    const { issuer, target, data } = authorizationRequest;

    if (authorizationRequest.isExpired()) {
      return false;
    }

    if (targetToCheck && signerToString(target) !== signerToString(targetToCheck)) {
      return false;
    }

    if (issuerToCheck && signerToString(issuer) !== signerToString(issuerToCheck)) {
      return false;
    }

    if (authorization.type && data.type !== authorization.type) {
      return false;
    }

    if (authorization.type === AuthorizationType.PortfolioCustody && authorization.value) {
      const authorizationData = data as { value: NumberedPortfolio | DefaultPortfolio };

      return authorizationData.value.isEqual(authorization.value);
    }

    if (authorization.type === AuthorizationType.AttestPrimaryKeyRotation && authorization.value) {
      const authorizationData = data as AttestPrimaryKeyRotationAuthorizationData;

      return authorizationData.value.isEqual(authorization.value);
    }

    // last checks for authorizations that have string values
    const { value } = authorization as GenericAuthorizationData;
    const { value: authorizationValue } = data as GenericAuthorizationData;

    if (value && value !== authorizationValue) {
      return false;
    }

    return true;
  });

  if (pendingAuthorization) {
    const { issuer, target, data, authId } = pendingAuthorization;
    const { type: authorizationType } = data;
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message,
      data: { target, issuer, authorizationType, authId: authId.toString() },
    });
  }
}

/**
 * @hidden
 */
export async function assertIdentityExists(identity: Identity): Promise<void> {
  const exists = await identity.exists();

  if (!exists) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The identity does not exists',
      data: { did: identity.did },
    });
  }
}

/**
 * @hidden
 *
 * Get the Account or MultiSig behind each address, reading the chain once for all of them
 */
export async function getAccounts(
  addresses: string[],
  context: Context
): Promise<(Account | MultiSig)[]> {
  const {
    entityKinds,
    polymeshApi: {
      query: { multiSig },
    },
  } = context;

  // set when the MultiSig is created, while its signers are only stored as each of them accepts
  const { multiSigSignsRequired } = multiSig;

  const areMultiSigs = await entityKinds.areMultiSigs(addresses, async unknown => {
    const rawAddresses = unknown.map(address => stringToAccountId(address, context));
    const rawSignsRequired =
      rawAddresses.length === 1
        ? [await multiSigSignsRequired(rawAddresses[0]!)]
        : await multiSigSignsRequired.multi(rawAddresses);

    return rawSignsRequired.map(signsRequired => !signsRequired.isZero());
  });

  return addresses.map((address, index) =>
    areMultiSigs[index] ? new MultiSig({ address }, context) : new Account({ address }, context)
  );
}

/**
 * @hidden
 */
export async function getAccount(
  args: { address: string },
  context: Context
): Promise<Account | MultiSig> {
  const [account] = await getAccounts([args.address], context);

  return account!;
}

/**
 * @hidden
 *
 * Used for querying middleware which stores asset ID in hex format
 *
 * @returns assetId in hex format
 */
export async function getAssetIdForMiddleware(
  assetIdOrTicker: string | BaseAsset,
  context: Context
): Promise<string> {
  /**
   * For cases where a ticker is passed in, we make sure we get the assetId mapped to that ticker.
   * `asAssetId` creates a `BaseAsset` and returns its ID.
   */
  const assetId = await asAssetId(assetIdOrTicker, context);

  return uuidToHex(assetId);
}

/**
 * @hidden
 *
 * used for converting assetId from SQ format to SDK format
 *
 * @returns asset ID as UUID format
 */
export function getAssetIdFromMiddleware(id: string | undefined): string {
  if (!id) {
    throw new PolymeshError({
      code: ErrorCode.UnexpectedError,
      message: 'Cannot convert assetId to UUID for undefined asset',
    });
  }

  return hexToUuid(id);
}

/**
 * @hidden
 */
export async function prepareStorageForCustomType(
  customType: string | BigNumber,
  knownTypes: string[],
  context: Context,
  method: string
): Promise<Storage['customTypeData']> {
  let customTypeData: Storage['customTypeData'];

  if (BigNumber.isBigNumber(customType)) {
    const rawId = bigNumberToU32(customType, context);
    const rawValue = await context.polymeshApi.query.asset.customTypes(rawId);

    if (rawValue.isEmpty) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: `${method} was given a custom type ID that does not have an corresponding value`,
        data: { customType },
      });
    }

    customTypeData = {
      rawId,
      rawValue,
      isAlreadyCreated: true,
    };
  } else if (knownTypes.includes(customType)) {
    customTypeData = null;
  } else {
    const rawValue = stringToBytes(customType, context);
    const rawId = await context.polymeshApi.query.asset.customTypesInverse(rawValue);

    if (rawId.isNone) {
      const rawCustomAssetTypeId = await context.polymeshApi.query.asset.customTypeIdSequence();
      const nextCustomAssetTypeId = u32ToBigNumber(rawCustomAssetTypeId).plus(1);

      customTypeData = {
        rawId: bigNumberToU32(nextCustomAssetTypeId, context),
        rawValue,
        isAlreadyCreated: false,
      };
    } else {
      customTypeData = {
        rawId: rawId.unwrap(),
        rawValue,
        isAlreadyCreated: true,
      };
    }
  }

  return customTypeData;
}

/**
 * Determines the middleware permissions follows the legacy format
 */
export function isMiddlewareV6Extrinsic(
  permissions: MiddlewarePermissions
): permissions is MiddlewareV6Extrinsic {
  const keys = Object.keys(permissions);
  const vals = Object.values(permissions);

  // API is the same for "whole permissions" or no permissions
  if (keys.includes('whole') || vals.length === 0) {
    return false;
  }

  const firstVal = vals[0];

  if ('palletName' in firstVal || (firstVal[0] && 'palletName' in firstVal[0])) {
    return true;
  }

  return false;
}

/**
 * @hidden
 *
 * @throws if `autoStake` is set and the payee is not the stash
 *
 * @returns raw payee for staking extrinsics
 */
export function calculateRawStakingPayee(
  payee: Account,
  stash: Account,
  autoStake: boolean,
  context: Context
): RewardDestination {
  const isStash = payee.isEqual(stash);

  if (autoStake && !isStash) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'autoStake requires the stash to be the payee',
      data: { stash: stash.address, payee: payee.address },
    });
  }

  if (!isStash) {
    return stakingRewardDestinationToRaw({ account: payee }, context);
  }

  return stakingRewardDestinationToRaw(autoStake ? { staked: true } : { stash: true }, context);
}

/**
 * @hidden
 */
export function areSameAccounts(account1: Account, account2: Account): boolean {
  return account1.address === account2.address;
}

/**
 * @hidden
 */
export function assertMetaLength(meta: string): void {
  if (meta.length > MAX_META_LENGTH) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Meta length must be less than 2048 characters',
      data: { meta },
    });
  }
}

/**
 * @hidden
 */
export function assertDeclarationDate(declarationDate: Date): void {
  if (declarationDate >= new Date()) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Declaration date must be in the past',
      data: { declarationDate },
    });
  }
}

/**
 * @hidden
 */
export async function getCorporateBallotDetailsOrNull(
  asset: FungibleAsset,
  id: BigNumber,
  context: Context
): Promise<CorporateBallotDetails | null> {
  const rawCaId = corporateActionIdentifierToCaId({ asset, localId: id }, context);

  const {
    polymeshApi: {
      query: { corporateBallot },
    },
  } = context;

  const rawMetas = await corporateBallot.metas(rawCaId);

  if (rawMetas.isNone) {
    return null;
  }

  const [rawRcv, rawTimeRange] = await requestMulti<
    [typeof corporateBallot.rcv, typeof corporateBallot.timeRanges]
  >(context, [
    [corporateBallot.rcv, rawCaId],
    [corporateBallot.timeRanges, rawCaId],
  ]);

  const timeRange = rawTimeRange.unwrap();

  return {
    meta: meshCorporateBallotMetaToCorporateBallotMeta(rawMetas.unwrap()),
    startDate: momentToDate(timeRange.start),
    endDate: momentToDate(timeRange.end),
    rcv: boolToBoolean(rawRcv),
  };
}

/**
 * @hidden
 */
export async function getCorporateBallotDetailsOrThrow(
  asset: FungibleAsset,
  id: BigNumber,
  context: Context
): Promise<CorporateBallotDetails> {
  const corporateBallotWithDetails = await getCorporateBallotDetailsOrNull(asset, id, context);

  if (!corporateBallotWithDetails) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The CorporateBallot does not exist',
      data: { id },
    });
  }

  return corporateBallotWithDetails;
}

/**
 * @hidden
 */
export function assertBallotNotStarted({
  startDate,
}: Pick<CorporateBallotDetails, 'startDate'>): void {
  if (startDate <= new Date()) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The ballot has already started',
      data: { startDate },
    });
  }
}

/**
 * @hidden
 */
export async function getCorporateActionWithDescription(
  asset: FungibleAsset,
  id: BigNumber,
  context: Context
): Promise<{ corporateAction: PalletCorporateActionsCorporateAction; description: Bytes }> {
  const {
    polymeshApi: { query },
  } = context;

  const rawAssetId = assetToMeshAssetId(asset, context);
  const rawLocalId = bigNumberToU32(id, context);
  const rawCaId = corporateActionIdentifierToCaId({ asset, localId: id }, context);

  const [ca, description] = await requestMulti<
    [typeof query.corporateAction.corporateActions, typeof query.corporateAction.details]
  >(context, [
    [query.corporateAction.corporateActions, [rawAssetId, rawLocalId]],
    [query.corporateAction.details, rawCaId],
  ]);

  if (ca.isNone) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The CorporateAction does not exist',
      data: { id },
    });
  }

  return { corporateAction: ca.unwrap(), description };
}

/**
 * @hidden
 *
 * Read the BABE slot a block was authored in, from its header's pre-runtime digest
 *
 * @note the slot is not in state, so it cannot be read back with a storage query — but every
 *   authored block names it in its header, and headers survive state pruning. That makes this the
 *   only way to anchor a slot count inside a period rather than deriving it from the genesis slot
 */
export async function getSlotAtBlock(context: Context, blockNumber: BigNumber): Promise<BigNumber> {
  const {
    polymeshApi: {
      rpc: { chain },
    },
  } = context;

  const blockHash = await chain.getBlockHash(bigNumberToU32(blockNumber, context));
  const { digest } = await chain.getHeader(blockHash);

  const preRuntime = digest.logs.find(log => log.isPreRuntime)?.asPreRuntime;

  if (!preRuntime) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The block header carries no consensus pre-runtime digest',
      data: { blockNumber: blockNumber.toString() },
    });
  }

  const [engineId, payload] = preRuntime;

  if (u8aToString(engineId) !== BABE_ENGINE_ID) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The block was not authored by BABE, so it names no slot',
      data: { blockNumber: blockNumber.toString(), engineId: u8aToString(engineId) },
    });
  }

  const preDigest = context.createType<SpConsensusBabeDigestsPreDigest>(
    'SpConsensusBabeDigestsPreDigest',
    payload
  );

  /* every variant carries the slot; which one it is depends only on how the slot was claimed */
  let slot: u64;

  if (preDigest.isPrimary) {
    slot = preDigest.asPrimary.slot;
  } else if (preDigest.isSecondaryPlain) {
    slot = preDigest.asSecondaryPlain.slot;
  } else {
    slot = preDigest.asSecondaryVRF.slot;
  }

  return u64ToBigNumber(slot);
}

/**
 * @hidden
 *
 * Resolve an optional era argument to the era to query, defaulting to the active one
 *
 * @throws if no era is given and the chain has no active era
 */
export async function asRawEra(era: BigNumber | undefined, context: Context): Promise<u32> {
  const {
    polymeshApi: { query },
  } = context;

  if (era) {
    return bigNumberToU32(era, context);
  }

  const rawActiveEra = await query.staking.activeEra();

  if (rawActiveEra.isNone) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'There is no active staking era',
    });
  }

  return rawActiveEra.unwrap().index;
}
