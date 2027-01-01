import { OperationVariables, QueryOptions } from '@apollo/client/core';
import { Bytes, u32 } from '@polkadot/types';
import { AccountId, DigestItem, EventRecord, Moment } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesIdentityClaimClaimType,
  PolymeshPrimitivesIdentityId,
  PolymeshPrimitivesSecondaryKeyKeyRecord,
  PolymeshPrimitivesStatisticsStatOpType,
  PolymeshPrimitivesStatisticsStatType,
} from '@polkadot/types/lookup';
import { ISubmittableResult } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';
import { when } from 'jest-when';
import { noop } from 'lodash';

import {
  Account,
  Context,
  FungibleAsset,
  Identity,
  MultiSig,
  Nft,
  NftCollection,
  PolymeshError,
  Procedure,
} from '~/internal';
import { latestSqVersionQuery } from '~/middleware/queries/common';
import { Claim as MiddlewareClaim, ClaimTypeEnum } from '~/middleware/types';
import { ClaimScopeTypeEnum } from '~/middleware/typesV1';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import {
  createMockStatisticsStatClaim,
  getApiInstance,
  getAtMock,
  getQueryMultiMock,
  getWebSocketInstance,
  MockCodec,
  MockContext,
  MockWebSocket,
} from '~/testUtils/mocks/dataSources';
import {
  AssetStat,
  Authorization,
  AuthorizationRequest,
  AuthorizationType,
  CaCheckpointType,
  Claim,
  ClaimType,
  Condition,
  ConditionTarget,
  ConditionType,
  CorporateBallotParams,
  CountryCode,
  ErrorCode,
  ModuleName,
  OptionalArgsProcedureMethod,
  PermissionedAccount,
  ProcedureMethod,
  ScopedClaim,
  ScopeType,
  StatType,
  SubCallback,
  TransferRestriction,
  TransferRestrictionType,
  TxTags,
} from '~/types';
import { MiddlewarePermissions, PolymeshTx, TxWithArgs } from '~/types/internal';
import { tuple } from '~/types/utils';
import { hexToUuid, uuidToHex } from '~/utils';
import {
  CONFIDENTIAL_ASSETS_SUPPORTED_CALL,
  DUMMY_ACCOUNT_ID,
  MAX_TICKER_LENGTH,
  MINIMUM_SQ_VERSION,
  PRIVATE_SUPPORTED_SPEC_SEMVER,
  STATE_RUNTIME_VERSION_CALL,
  SUPPORTED_SPEC_SEMVER,
} from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';
import {
  allInOrder,
  areSameAccounts,
  areSameClaims,
  asAccount,
  asAsset,
  asBaseAsset,
  asDid,
  asFungibleAsset,
  asNftId,
  assembleAssetQuery,
  assembleBatchTransactions,
  assembleHolderBalance,
  assertAddressValid,
  assertBallotNotStarted,
  assertDeclarationDate,
  assertExpectedChainVersion,
  assertIdentityExists,
  assertIsInteger,
  assertIsPositive,
  assertMetaLength,
  assertNoPendingAuthorizationExists,
  assertStatIsSet,
  assertTickerLengthValid,
  assertTickerValid,
  balanceEntriesByAssetId,
  calculateNextKey,
  calculateRawStakingPayee,
  checkTxType,
  compareTransferRestrictionToStat,
  conditionsAreEqual,
  createClaim,
  createProcedureMethod,
  defusePromise,
  delay,
  extractProtocol,
  filterEventRecords,
  getAccount,
  getAccounts,
  getAllowedMajors,
  getApiAtBlock,
  getAssetIdAndTicker,
  getAssetIdForMiddleware,
  getAssetIdForTicker,
  getAssetIdFromMiddleware,
  getAssetSummaries,
  getCheckpointValue,
  getCorporateActionWithDescription,
  getCorporateBallotDetailsOrNull,
  getCorporateBallotDetailsOrThrow,
  getDid,
  getExemptedIds,
  getIdentity,
  getIdentityFromKeyRecord,
  getPortfolioIdsByName,
  getSecondaryAccountPermissions,
  getSlotAtBlock,
  getTickerForAsset,
  groupHeldNfts,
  hasSameElements,
  isAllowedCharacters,
  isMiddlewareV6Extrinsic,
  isModuleOrTagMatch,
  isPrintableAscii,
  mergeReceipts,
  neededStatTypeForRestrictionInput,
  optionize,
  padString,
  prepareStorageForCustomType,
  queryAllMiddlewarePages,
  queryMiddlewarePages,
  removePadding,
  requestAtBlock,
  requestMulti,
  requestPaginated,
  segmentEventsByTransaction,
  serialize,
  settleAll,
  sliceBatchReceipt,
  toHumanReadable,
  unserialize,
  unwrapSettled,
  warnUnexpectedSqVersion,
  withTimeout,
  xor,
} from '~/utils/internal';

jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);

jest.mock(
  '~/api/entities/Asset/Base/BaseAsset',
  require('~/testUtils/mocks/entities').mockBaseAssetModule('~/api/entities/Asset/Base/BaseAsset')
);
jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftCollectionModule('~/api/entities/Asset/NonFungible')
);
jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);
jest.mock('ws', require('~/testUtils/mocks/dataSources').mockWebSocketModule());

describe('delay', () => {
  beforeAll(() => {
    jest.useFakeTimers({
      legacyFakeTimers: true,
    });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('should resolve after the supplied timeout', async () => {
    const delayPromise = delay(5000);

    jest.advanceTimersByTime(5000);

    expect(await delayPromise).toBeUndefined();
  });
});

describe('settleAll and unwrapSettled', () => {
  it('should settle every promise in input order, and unwrap each value or throw its error', async () => {
    const error = new Error('failed');

    const settled = await settleAll([Promise.resolve(1), Promise.reject(error)]);

    expect(settled).toEqual([
      { isOk: true, value: 1 },
      { isOk: false, error },
    ]);
    expect(unwrapSettled(settled[0]!)).toBe(1);
    expect(() => unwrapSettled(settled[1]!)).toThrow(error);
  });
});

describe('allInOrder', () => {
  it('should resolve every value in input order', () => {
    return expect(allInOrder([Promise.resolve('a'), Promise.resolve('b')])).resolves.toEqual([
      'a',
      'b',
    ]);
  });

  it('should throw the error of the first promise in input order to reject, not the first in time', () => {
    const first = new Error('first in input order');
    const second = new Error('first in time');

    const slow = new Promise<never>((_resolve, reject) => setImmediate(() => reject(first)));

    return expect(allInOrder([slow, Promise.reject(second)])).rejects.toBe(first);
  });
});

describe('queryAllMiddlewarePages', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const buildQuery = (size: BigNumber, start: BigNumber): QueryOptions<OperationVariables> => ({
    query: gql`
      query TestQuery($size: Int, $start: Int) {
        assetHolders(first: $size, offset: $start) {
          totalCount
          nodes {
            identityId
          }
        }
      }
    `,
    variables: { size: size.toNumber(), start: start.toNumber() },
  });

  const page = (from: number, to: number, totalCount: number): unknown => ({
    assetHolders: {
      nodes: Array.from({ length: to - from }, (_, i) => ({ identityId: `${from + i}` })),
      totalCount,
    },
  });

  it('should read every page, in order', async () => {
    const context = dsMockUtils.getContextInstance();

    dsMockUtils.createApolloMultipleQueriesMock([
      { query: buildQuery(new BigNumber(100), new BigNumber(0)), returnData: page(0, 100, 250) },
      {
        query: buildQuery(new BigNumber(100), new BigNumber(100)),
        returnData: page(100, 200, 250),
      },
      {
        query: buildQuery(new BigNumber(100), new BigNumber(200)),
        returnData: page(200, 250, 250),
      },
    ]);

    const result = await queryAllMiddlewarePages(context, buildQuery, 'assetHolders');

    expect(result.map(({ identityId }) => identityId)).toEqual(
      Array.from({ length: 250 }, (_, i) => `${i}`)
    );
  });

  it('should read once when one page holds every row', async () => {
    const context = dsMockUtils.getContextInstance();

    dsMockUtils.createApolloQueryMock(
      buildQuery(new BigNumber(100), new BigNumber(0)),
      page(0, 100, 100)
    );

    const result = await queryAllMiddlewarePages(context, buildQuery, 'assetHolders');

    expect(result).toHaveLength(100);
    expect(context.queryMiddleware).toHaveBeenCalledTimes(1);
  });

  it('should read every row when the indexer returns fewer rows a request than asked for', async () => {
    const context = dsMockUtils.getContextInstance();

    dsMockUtils.createApolloMultipleQueriesMock([
      { query: buildQuery(new BigNumber(100), new BigNumber(0)), returnData: page(0, 50, 120) },
      {
        query: buildQuery(new BigNumber(100), new BigNumber(50)),
        returnData: page(50, 100, 120),
      },
      {
        query: buildQuery(new BigNumber(100), new BigNumber(100)),
        returnData: page(100, 120, 120),
      },
    ]);

    const result = await queryAllMiddlewarePages(context, buildQuery, 'assetHolders');

    expect(result.map(({ identityId }) => identityId)).toEqual(
      Array.from({ length: 120 }, (_, i) => `${i}`)
    );
  });

  it('should throw when a page comes back empty before the reported end', () => {
    const context = dsMockUtils.getContextInstance();

    dsMockUtils.createApolloMultipleQueriesMock([
      { query: buildQuery(new BigNumber(100), new BigNumber(0)), returnData: page(0, 100, 150) },
      {
        query: buildQuery(new BigNumber(100), new BigNumber(100)),
        returnData: page(100, 100, 150),
      },
    ]);

    return expect(queryAllMiddlewarePages(context, buildQuery, 'assetHolders')).rejects.toThrow(
      'The middleware returned fewer rows than it reported'
    );
  });
});

describe('queryMiddlewarePages', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const buildQuery = (size: BigNumber, start: BigNumber): QueryOptions<OperationVariables> => ({
    query: gql`
      query TestQuery($size: Int, $start: Int) {
        assetHolders(first: $size, offset: $start) {
          totalCount
          nodes {
            identityId
          }
        }
      }
    `,
    variables: { size: size.toNumber(), start: start.toNumber() },
  });

  it('should ask for no more rows than the limit, and return the total count', async () => {
    const context = dsMockUtils.getContextInstance();

    dsMockUtils.createApolloQueryMock(buildQuery(new BigNumber(25), new BigNumber(0)), {
      assetHolders: {
        nodes: Array.from({ length: 25 }, (_, i) => ({ identityId: `${i}` })),
        totalCount: 300,
      },
    });

    const result = await queryMiddlewarePages(
      context,
      buildQuery,
      'assetHolders',
      new BigNumber(25)
    );

    expect(result.nodes).toHaveLength(25);
    expect(result.totalCount).toBe(300);
    expect(context.queryMiddleware).toHaveBeenCalledTimes(1);
  });
});

describe('withTimeout', () => {
  const buildError = (): PolymeshError =>
    new PolymeshError({ code: ErrorCode.TransactionTimeout, message: 'gave up waiting' });

  beforeAll(() => {
    jest.useFakeTimers({
      legacyFakeTimers: true,
    });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('should return the promise untouched when no timeout is given', async () => {
    const promise = Promise.resolve('resolved');

    const result = withTimeout(promise, undefined, buildError);

    expect(result).toBe(promise);
    await expect(result).resolves.toBe('resolved');
  });

  it('should wait indefinitely when the timeout is longer than a timer can wait', () => {
    const promise = new Promise<string>(noop);

    // a timer given either of these would fire at once
    expect(withTimeout(promise, Infinity, buildError)).toBe(promise);
    expect(withTimeout(promise, 2 ** 31, buildError)).toBe(promise);
  });

  it('should resolve with the value if it settles before the timeout', async () => {
    const result = withTimeout(Promise.resolve('resolved'), 5000, buildError);

    await expect(result).resolves.toBe('resolved');
  });

  it('should reject with the built error once the timeout elapses', async () => {
    // never settles, standing in for a wallet prompt that is never answered
    const result = withTimeout(new Promise<string>(noop), 5000, buildError);

    jest.advanceTimersByTime(5000);

    await expect(result).rejects.toThrow(
      expect.objectContaining({ code: ErrorCode.TransactionTimeout, message: 'gave up waiting' })
    );
  });

  it('should propagate a rejection that happens before the timeout', async () => {
    const result = withTimeout(Promise.reject(new Error('failed')), 5000, buildError);

    await expect(result).rejects.toThrow('failed');
  });

  it('should swallow a rejection arriving after the timeout, rather than leaving it unhandled', async () => {
    let rejectLate: (err: Error) => void = noop;
    const late = new Promise<string>((_resolve, reject) => {
      rejectLate = reject;
    });

    const result = withTimeout(late, 5000, buildError);

    jest.advanceTimersByTime(5000);

    await expect(result).rejects.toThrow('gave up waiting');

    /*
     * the abandoned work is still running and may fail later. Were that rejection not handled, it
     *   would take down a Node consumer
     */
    rejectLate(new Error('failed long after we stopped waiting'));

    await expect(late).rejects.toThrow('failed long after we stopped waiting');
  });
});

describe('serialize and unserialize', () => {
  const entityType = 'someEntity';

  const pojo1 = {
    foo: 'Foo',
    bar: 'Bar',
  };

  const inversePojo1 = {
    bar: 'Bar',
    foo: 'Foo',
  };

  const pojo2 = {
    baz: 'baz',
  };

  describe('serialize', () => {
    it('should return the same unique id for the same pojo', () => {
      expect(serialize(entityType, pojo1)).toBe(serialize(entityType, pojo1));
      expect(serialize(entityType, pojo1)).toBe(serialize(entityType, inversePojo1));
    });

    it('should return a different unique id for different pojos', () => {
      expect(serialize(entityType, pojo1)).not.toBe(serialize(entityType, pojo2));
    });
  });

  describe('unserialize', () => {
    it('should recover the serialized object', () => {
      expect(unserialize(serialize(entityType, pojo1))).toEqual(pojo1);
      expect(unserialize(serialize(entityType, inversePojo1))).toEqual(pojo1);
    });

    const errorMsg = 'Wrong ID format';

    it('should throw an error if the argument has an incorrect format', () => {
      expect(() => unserialize('unformatted')).toThrowError(errorMsg);
    });

    it('should throw an error if the serialized string is not valid JSON', () => {
      const fakeSerialized = Buffer.from('someEntity:nonJsonString').toString('base64');
      expect(() => unserialize(fakeSerialized)).toThrowError(errorMsg);
    });
  });
});

describe('getDid', () => {
  let context: Context;
  let did: string;

  beforeAll(() => {
    dsMockUtils.initMocks();
    did = 'aDid';
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should extract the DID from an Identity', async () => {
    entityMockUtils.initMocks();
    const result = await getDid(entityMockUtils.getIdentityInstance({ did }), context);

    expect(result).toBe(did);
  });

  it('should return the passed DID', async () => {
    const result = await getDid(did, context);

    expect(result).toBe(did);
  });

  it('should return the signing Identity DID if nothing is passed', async () => {
    const result = await getDid(undefined, context);

    expect(result).toBe((await context.getSigningIdentity()).did);
  });
});

describe('asAccount', () => {
  let context: Context;
  let address: string;
  let account: Account;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    address = DUMMY_ACCOUNT_ID;
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    account = new Account({ address }, context);
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return Account for given address', () => {
    const result = asAccount(address, context);

    expect(result).toEqual(expect.objectContaining({ address }));
  });

  it('should return the passed Account', () => {
    const result = asAccount(account, context);

    expect(result).toBe(account);
  });
});

describe('asDid', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return the DID string unchanged', () => {
    expect(asDid('0xplainDid')).toBe('0xplainDid');
  });

  it('should return the did from an Identity instance', () => {
    const identity = entityMockUtils.getIdentityInstance({ did: 'fromIdentity' });
    expect(asDid(identity)).toBe('fromIdentity');
  });
});

describe('filterEventRecords', () => {
  const filterRecordsMock = jest.fn();
  const mockReceipt = {
    filterRecords: filterRecordsMock,
  } as unknown as ISubmittableResult;

  afterEach(() => {
    filterRecordsMock.mockReset();
  });

  it('should return the corresponding Event Record', () => {
    const mod = 'asset';
    const eventName = 'TickerRegistered';
    const fakeResult = 'event';
    when(filterRecordsMock)
      .calledWith(mod, eventName)
      .mockReturnValue([{ event: fakeResult }]);

    const eventRecord = filterEventRecords(mockReceipt, mod, eventName);

    expect(eventRecord[0]).toBe(fakeResult);
  });

  it("should throw an error if the Event wasn't fired", () => {
    const mod = 'asset';
    const eventName = 'TickerRegistered';
    when(filterRecordsMock).calledWith(mod, eventName).mockReturnValue([]);

    expect(() => filterEventRecords(mockReceipt, mod, eventName)).toThrow(
      `Event "${mod}.${eventName}" wasn't fired even though the corresponding transaction was completed. Please report this to the Polymesh team`
    );
  });
});

describe('segmentEventsByTransaction', () => {
  it('should correctly segment events based on utility.ItemCompleted', () => {
    // Mock some event data
    const mockEvent1 = { event: { section: 'asset', method: 'AssetCreated' } };
    const mockEvent2 = { event: { section: 'protocolFee', method: 'FeeCharged' } };
    const mockEventItemCompleted = { event: { section: 'utility', method: 'ItemCompleted' } };

    const events = [
      mockEvent1,
      mockEvent2,
      mockEventItemCompleted,
      mockEvent1,
      mockEvent2,
    ] as EventRecord[];
    const result = segmentEventsByTransaction(events);

    expect(result).toEqual([
      [mockEvent1, mockEvent2],
      [mockEvent1, mockEvent2],
    ]);
  });

  it('should not include utility.ItemCompleted in the segments', () => {
    const mockEventItemCompleted = { event: { section: 'utility', method: 'ItemCompleted' } };
    const events = [mockEventItemCompleted] as EventRecord[];
    const result = segmentEventsByTransaction(events);

    expect(result).toEqual([]);
  });

  it('should handle cases where there are no utility.ItemCompleted events', () => {
    const mockEvent1 = { event: { section: 'asset', method: 'AssetCreated' } };
    const mockEvent2 = { event: { section: 'protocolFee', method: 'FeeCharged' } };

    const events = [mockEvent1, mockEvent2] as EventRecord[];
    const result = segmentEventsByTransaction(events);

    expect(result).toEqual([[mockEvent1, mockEvent2]]);
  });
});

describe('sliceBatchReceipt', () => {
  const filterRecordsMock = jest.fn();
  const events = [
    { event: { section: 'asset', method: 'AssetCreated' } },
    { event: { section: 'protocolFee', method: 'FeeCharged' } },
    { event: { section: 'utility', method: 'ItemCompleted' } },
    { event: { section: 'asset', method: 'AssetDeleted' } },
    { event: { section: 'utility', method: 'ItemCompleted' } },
    { event: { section: 'utility', method: 'BatchCompleted' } },
  ];
  const mockReceipt = {
    filterRecords: filterRecordsMock,
    events,
    findRecord: jest.fn(),
    toHuman: jest.fn(),
  } as unknown as ISubmittableResult;

  beforeEach(() => {
    when(filterRecordsMock).calledWith('utility', 'BatchCompleted').mockReturnValue([1]);
  });

  it('should return the cloned receipt with a subset of events', () => {
    const slicedReceipt = sliceBatchReceipt(mockReceipt, 0, 1);
    expect(slicedReceipt.events).toEqual([
      { event: { section: 'asset', method: 'AssetCreated' } },
      { event: { section: 'protocolFee', method: 'FeeCharged' } },
    ]);
  });

  it('should throw an error if the transaction indexes are out of bounds', () => {
    expect(() => sliceBatchReceipt(mockReceipt, -1, 2)).toThrow(
      'Transaction index range out of bounds. Please report this to the Polymesh team'
    );

    expect(() => sliceBatchReceipt(mockReceipt, 2, 5)).toThrow(
      'Transaction index range out of bounds. Please report this to the Polymesh team'
    );
  });
});

describe('mergeReceipts', () => {
  let bigNumberToU32Spy: jest.SpyInstance;
  let receipts: ISubmittableResult[];
  let context: Context;

  let eventsPerTransaction: u32[];

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    eventsPerTransaction = [
      dsMockUtils.createMockU32(new BigNumber(2)),
      dsMockUtils.createMockU32(new BigNumber(1)),
      dsMockUtils.createMockU32(new BigNumber(3)),
    ];
    bigNumberToU32Spy = jest.spyOn(utilsConversionModule, 'bigNumberToU32');
    when(bigNumberToU32Spy)
      .calledWith(new BigNumber(2), context)
      .mockReturnValue(eventsPerTransaction[0]);
    when(bigNumberToU32Spy)
      .calledWith(new BigNumber(1), context)
      .mockReturnValue(eventsPerTransaction[1]);
    when(bigNumberToU32Spy)
      .calledWith(new BigNumber(3), context)
      .mockReturnValue(eventsPerTransaction[2]);

    receipts = [
      {
        filterRecords: jest.fn(),
        events: ['tx0event0', 'tx0event1'],
        findRecord: jest.fn(),
        toHuman: jest.fn(),
      },
      {
        filterRecords: jest.fn(),
        events: ['tx1event0'],
        findRecord: jest.fn(),
        toHuman: jest.fn(),
      },
      {
        filterRecords: jest.fn(),
        events: ['tx2event0', 'tx2event1', 'tx2event2'],
        findRecord: jest.fn(),
        toHuman: jest.fn(),
      },
    ] as unknown as ISubmittableResult[];
  });

  afterEach(() => {
    dsMockUtils.reset();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return a receipt with all the combined events in order', () => {
    const itemCompleted = { event: { section: 'utility', method: 'ItemCompleted', data: [] } };
    const result = mergeReceipts(receipts, context);

    expect(result.events).toEqual([
      'tx0event0',
      'tx0event1',
      itemCompleted,
      'tx1event0',
      itemCompleted,
      'tx2event0',
      'tx2event1',
      'tx2event2',
      itemCompleted,
      {
        event: {
          section: 'utility',
          method: 'BatchCompleted',
          data: [eventsPerTransaction],
        },
      },
    ]);
  });
});

describe('mergeReceipts and sliceBatchReceipt', () => {
  it('should keep apart the events of transactions that were not sent as a batch', () => {
    dsMockUtils.initMocks();
    const context = dsMockUtils.getContextInstance();
    const receipt = (...methods: string[]): ISubmittableResult => {
      const events = methods.map(method => ({ event: { section: 'asset', method, data: [] } }));

      return { events } as unknown as ISubmittableResult;
    };
    const merged = mergeReceipts([receipt('A1', 'A2'), receipt('B1'), receipt('C1')], context);
    // only the search for `BatchCompleted` is needed here
    merged.filterRecords = ((_: string, method: string) =>
      merged.events.filter(({ event }) => event.method === method)) as typeof merged.filterRecords;

    const methodsOf = (from: number, to: number): string[] =>
      sliceBatchReceipt(merged, from, to).events.map(({ event }) => event.method);

    expect(methodsOf(0, 1)).toEqual(['A1', 'A2']);
    expect(methodsOf(1, 3)).toEqual(['B1', 'C1']);
    dsMockUtils.cleanup();
  });
});

describe('createClaim', () => {
  it('should create Claim objects from claims data provided by middleware', () => {
    let type = 'Jurisdiction';
    const jurisdiction = 'CL';
    let scope = { type: ClaimScopeTypeEnum.Identity, value: 'someScope' };

    let result = createClaim(type, jurisdiction, scope, null, null);
    expect(result).toEqual({
      type: ClaimType.Jurisdiction,
      code: CountryCode.Cl,
      scope,
    });

    type = 'BuyLockup';
    scope = { type: ClaimScopeTypeEnum.Identity, value: 'someScope' };

    result = createClaim(type, null, scope, null, null);
    expect(result).toEqual({
      type: ClaimType.BuyLockup,
      scope,
    });

    type = 'CustomerDueDiligence';
    const id = 'someId';

    result = createClaim(type, null, null, id, null);
    expect(result).toEqual({
      type: ClaimType.CustomerDueDiligence,
      id,
    });

    type = 'Custom';
    const customClaimTypeId = new BigNumber(1);

    result = createClaim(type, null, scope, id, customClaimTypeId);
    expect(result).toEqual({
      type: ClaimType.Custom,
      customClaimTypeId,
      scope,
    });

    result = createClaim(type, null, null, null, customClaimTypeId);
    expect(result).toStrictEqual({
      type: ClaimType.Custom,
      customClaimTypeId,
      scope: undefined,
    });
  });

  it('should throw if customClaimTypeId not provided for CustomClaim', () => {
    const scope = { type: ClaimScopeTypeEnum.Identity, value: 'someScope' };
    const id = 'someId';
    const type = 'Custom';

    expect(() => createClaim(type, null, scope, id, null)).toThrow(
      'Custom claim type ID is required'
    );
  });
});

describe('padString', () => {
  it('should pad a string on the right side to cover the supplied length', () => {
    const value = 'someString';
    const fakeResult = `${value}\0\0`;

    const result = padString(value, 12);

    expect(result).toBe(fakeResult);
  });
});

describe('removePadding', () => {
  it('should remove all null character padding from the input', () => {
    const expected = 'someString';

    const result = removePadding(`${expected}\0\0\0`);

    expect(result).toBe(expected);
  });
});

describe('requestPaginated', () => {
  it('should fetch and return entries and the hex value of the last key', async () => {
    const entries = [
      tuple(['ticker0'], dsMockUtils.createMockU32(new BigNumber(0))),
      tuple(['ticker1'], dsMockUtils.createMockU32(new BigNumber(1))),
      tuple(['ticker2'], dsMockUtils.createMockU32(new BigNumber(2))),
    ];
    const queryMock = dsMockUtils.createQueryMock('asset', 'uniqueTickerRegistration', {
      entries,
    });

    let res = await requestPaginated(queryMock, {});

    expect(res.lastKey).toBeNull();
    expect(queryMock.entries).toHaveBeenCalledTimes(1);

    jest.clearAllMocks();

    res = await requestPaginated(queryMock, {
      paginationOpts: { size: new BigNumber(3) },
    });

    expect(typeof res.lastKey).toBe('string');
    expect(queryMock.entriesPaged).toHaveBeenCalledTimes(1);

    jest.clearAllMocks();

    res = await requestPaginated(queryMock, {
      paginationOpts: { size: new BigNumber(4), start: '0' },
      arg: 'something',
    });

    expect(res.lastKey).toBeNull();
    expect(queryMock.entriesPaged).toHaveBeenCalledTimes(1);
  });
});

describe('getApiAtBlock', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if the node is not archive', () => {
    const context = dsMockUtils.getContextInstance({
      isCurrentNodeArchive: false,
    });

    return expect(getApiAtBlock(context, 'blockHash')).rejects.toThrow(
      'Cannot query previous blocks in a non-archive node'
    );
  });

  it('should return corresponding API state at given block', async () => {
    const context = dsMockUtils.getContextInstance();

    const result = await getApiAtBlock(context, 'blockHash');

    expect(result).toEqual(getApiInstance());
    expect(getAtMock()).toHaveBeenCalledTimes(1);
  });
});

describe('requestAtBlock', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should fetch and return the value at a certain block (current if left empty)', async () => {
    const context = dsMockUtils.getContextInstance({
      isCurrentNodeArchive: true,
    });
    const returnValue = dsMockUtils.createMockU32(new BigNumber(5));
    const queryMock = dsMockUtils.createQueryMock('asset', 'uniqueTickerRegistration', {
      returnValue,
    });
    const apiAtMock = getAtMock();

    const blockHash = 'someBlockHash';
    const ticker = 'ticker';

    let res = await requestAtBlock(
      'asset',
      'uniqueTickerRegistration',
      {
        blockHash,
        args: [ticker],
      },
      context
    );

    expect(apiAtMock).toHaveBeenCalledTimes(1);
    expect(queryMock).toHaveBeenCalledWith(ticker);
    expect(res).toBe(returnValue);

    apiAtMock.mockClear();

    res = await requestAtBlock(
      'asset',
      'uniqueTickerRegistration',
      {
        args: [ticker],
      },
      context
    );

    expect(apiAtMock).toHaveBeenCalledTimes(0);
    expect(queryMock).toHaveBeenCalledWith(ticker);
    expect(res).toBe(returnValue);
  });
});

describe('calculateNextKey', () => {
  it('should return NextKey as null when all elements are returned', () => {
    const totalCount = new BigNumber(20);
    const nextKey = calculateNextKey(totalCount, 20);

    expect(nextKey).toBeNull();
  });

  it('should return NextKey null as it is the last page', () => {
    const totalCount = new BigNumber(50);
    const resultSize = 30;
    const currentStart = new BigNumber(31);
    const nextKey = calculateNextKey(totalCount, resultSize, currentStart);

    expect(nextKey).toBeNull();
  });

  it('should return NextKey', () => {
    const totalCount = new BigNumber(50);
    const resultSize = 30;
    const currentStart = new BigNumber(0);
    const nextKey = calculateNextKey(totalCount, resultSize, currentStart);

    expect(nextKey).toEqual(new BigNumber(30));
  });
});

describe('isPrintableAscii', () => {
  it('should return true if the string only contains printable ASCII characters', () => {
    expect(isPrintableAscii('TICKER')).toBe(true);
  });

  it("should return false if the string doesn't contain only printable ASCII characters", () => {
    expect(isPrintableAscii(String.fromCodePoint(65533))).toBe(false);
  });
});

describe('createProcedureMethod', () => {
  let context: Context;
  let prepare: jest.Mock;
  let checkAuthorization: jest.Mock;
  let transformer: jest.Mock;
  let fakeProcedure: () => Procedure<number, void>;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    prepare = jest.fn();
    checkAuthorization = jest.fn();
    transformer = jest.fn();
    fakeProcedure = (): Procedure<number, void> =>
      ({
        prepare,
        checkAuthorization,
      } as unknown as Procedure<number, void>);
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return a ProcedureMethod object', async () => {
    const method: ProcedureMethod<number, void> = createProcedureMethod(
      { getProcedureAndArgs: args => [fakeProcedure, args], transformer },
      context
    );

    const procArgs = 1;
    await method(procArgs);

    expect(prepare).toHaveBeenCalledWith({ args: procArgs, transformer }, context, {});

    await method.checkAuthorization(procArgs);

    expect(checkAuthorization).toHaveBeenCalledWith(procArgs, context, {});
  });

  it('should return a OptionalArgsProcedureMethod object', async () => {
    const method: OptionalArgsProcedureMethod<number, void> = createProcedureMethod(
      {
        getProcedureAndArgs: (args?: number) => [fakeProcedure, args],
        transformer,
        optionalArgs: true,
      },
      context
    );

    await method();

    expect(prepare).toHaveBeenCalledWith({ args: undefined, transformer }, context, {});

    await method.checkAuthorization(undefined);

    expect(checkAuthorization).toHaveBeenCalledWith(undefined, context, {});

    const procArgs = 1;
    await method(procArgs);

    expect(prepare).toHaveBeenCalledWith({ args: procArgs, transformer }, context, {});

    await method.checkAuthorization(procArgs);

    expect(checkAuthorization).toHaveBeenCalledWith(procArgs, context, {});
  });

  it('should return a NoArgsProcedureMethod object', async () => {
    const noArgsFakeProcedure = (): Procedure<void, void> =>
      ({
        prepare,
        checkAuthorization,
      } as unknown as Procedure<void, void>);

    const method = createProcedureMethod(
      { getProcedureAndArgs: () => [noArgsFakeProcedure, undefined], transformer, voidArgs: true },
      context
    );

    await method();

    expect(prepare).toHaveBeenCalledWith({ transformer, args: undefined }, context, {});

    await method.checkAuthorization();

    expect(checkAuthorization).toHaveBeenCalledWith(undefined, context, {});
  });
});

describe('assertIsInteger', () => {
  it('should not throw if the argument is an integer', () => {
    expect(() => assertIsInteger(new BigNumber(1))).not.toThrow();
  });

  it('should throw an error if the argument is not an integer', () => {
    expect(() => assertIsInteger(new BigNumber('noInteger'))).toThrow(
      'The number must be an integer'
    );

    expect(() => assertIsInteger(new BigNumber(1.2))).toThrow('The number must be an integer');
  });
});

describe('assertIsPositive', () => {
  it('should not throw an error if the argument is positive', () => {
    expect(() => assertIsPositive(new BigNumber(43))).not.toThrow();
  });
  it('should throw an error if the argument is negative', () => {
    expect(() => assertIsPositive(new BigNumber(-3))).toThrow('The number must be positive');
  });
});

describe('assertAddressValid', () => {
  const ss58Format = new BigNumber(42);

  it('should throw an error if the address is not a valid ss58 address', () => {
    expect(() =>
      // cSpell: disable-next-line
      assertAddressValid('foo', ss58Format)
    ).toThrow('The supplied address is not a valid SS58 address');
  });

  it('should throw an error if the address is prefixed with an invalid ss58', () => {
    expect(() =>
      // cSpell: disable-next-line
      assertAddressValid('ajYMsCKsEAhEvHpeA4XqsfiA9v1CdzZPrCfS6pEfeGHW9j8', ss58Format)
    ).toThrow("The supplied address is not encoded with the chain's SS58 format");
  });

  it('should not throw if the address is valid and prefixed with valid ss58', () => {
    expect(() =>
      assertAddressValid('5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY', ss58Format)
    ).not.toThrow();
  });
});

describe('optionize', () => {
  it('should transform a conversion util into a version that returns null if the first input is falsy, passing along the rest if not', () => {
    const number = new BigNumber(1);

    const toString = (value: BigNumber, foo: string, bar: number): string =>
      `${value.toString()}${foo}${bar}`;

    let result = optionize(toString)(number, 'notNeeded', 1);
    expect(result).toBe(toString(number, 'notNeeded', 1));

    result = optionize(toString)(null, 'stillNotNeeded', 2);
    expect(result).toBeNull();
  });
});

describe('isModuleOrTagMatch', () => {
  it("should return true if two tags/modules are equal, or if one is the other one's module", () => {
    let result = isModuleOrTagMatch(TxTags.identity.AddInvestorUniquenessClaim, ModuleName.Sto);
    expect(result).toEqual(false);

    result = isModuleOrTagMatch(ModuleName.Sto, TxTags.identity.AddInvestorUniquenessClaim);
    expect(result).toEqual(false);

    result = isModuleOrTagMatch(
      TxTags.identity.AddInvestorUniquenessClaim,
      TxTags.identity.AddClaim
    );
    expect(result).toEqual(false);
  });
});

describe('getCheckpointValue', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return value as it is for valid params of type Checkpoint, CheckpointSchedule or Date', async () => {
    const mockCheckpointSchedule = entityMockUtils.getCheckpointScheduleInstance();
    const mockAsset = entityMockUtils.getFungibleAssetInstance();
    let result = await getCheckpointValue(mockCheckpointSchedule, mockAsset, context);
    expect(result).toEqual(mockCheckpointSchedule);

    const mockCheckpoint = entityMockUtils.getCheckpointInstance();
    result = await getCheckpointValue(mockCheckpoint, mockAsset, context);
    expect(result).toEqual(mockCheckpoint);

    const mockCheckpointDate = new Date();
    result = await getCheckpointValue(mockCheckpointDate, mockAsset, context);
    expect(result).toEqual(mockCheckpointDate);
  });

  it('should return Checkpoint instance for params with type `Existing`', async () => {
    const mockCheckpoint = entityMockUtils.getCheckpointInstance();
    const mockCaCheckpointTypeParams = {
      id: new BigNumber(1),
      type: CaCheckpointType.Existing,
    };
    const mockAsset = entityMockUtils.getFungibleAssetInstance({
      checkpointsGetOne: mockCheckpoint,
    });

    const result = await getCheckpointValue(mockCaCheckpointTypeParams, mockAsset, context);
    expect(result).toEqual(mockCheckpoint);
  });

  it('should return Checkpoint instance for params with type `Scheduled`', async () => {
    const mockCheckpointSchedule = entityMockUtils.getCheckpointScheduleInstance();
    const mockCaCheckpointTypeParams = {
      id: new BigNumber(1),
      type: CaCheckpointType.Schedule,
    };
    const mockAsset = entityMockUtils.getFungibleAssetInstance({
      checkpointsSchedulesGetOne: { schedule: mockCheckpointSchedule },
    });

    const result = await getCheckpointValue(mockCaCheckpointTypeParams, mockAsset, context);
    expect(result).toMatchObject({
      ...mockCheckpointSchedule,
      asset: expect.anything(),
      points: expect.any(Array),
    });
  });
});

describe('hasSameElements', () => {
  it('should use provided comparator for matching the elements ', () => {
    let result = hasSameElements(
      [
        { id: 1, name: 'X' },
        { id: 2, name: 'Y' },
      ],
      [
        { id: 1, name: 'X' },
        { id: 2, name: 'Z' },
      ],
      (a, b) => a.id === b.id
    );
    expect(result).toEqual(true);

    result = hasSameElements(
      [
        { id: 1, name: 'X' },
        { id: 2, name: 'Y' },
      ],
      [
        { id: 1, name: 'X' },
        { id: 3, name: 'Z' },
      ],
      (a, b) => a.id === b.id
    );
    expect(result).toEqual(false);
  });

  it('should use the lodash `isEqual` if no comparator is provided', () => {
    let result = hasSameElements([1, 2], [2, 1]);
    expect(result).toEqual(true);

    result = hasSameElements([1, 2], [2, 3]);
    expect(result).toEqual(false);
  });
});

describe('getPortfolioIdsByName', () => {
  let context: Context;
  let portfoliosMock: jest.Mock;
  let firstPortfolioName: MockCodec<Bytes>;
  let rawNames: Bytes[];
  let identityId: PolymeshPrimitivesIdentityId;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    firstPortfolioName = dsMockUtils.createMockBytes('someName');
    rawNames = [firstPortfolioName, dsMockUtils.createMockBytes('otherName')];
    identityId = dsMockUtils.createMockIdentityId('someDid');
    dsMockUtils.createQueryMock('portfolio', 'nameToNumber', {
      multi: [
        dsMockUtils.createMockOption(dsMockUtils.createMockU64(new BigNumber(1))),
        dsMockUtils.createMockOption(dsMockUtils.createMockU64(new BigNumber(2))),
        dsMockUtils.createMockOption(),
        dsMockUtils.createMockOption(),
      ],
    });
    portfoliosMock = dsMockUtils.createQueryMock('portfolio', 'portfolios');
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return portfolio numbers for given portfolio name, and null for names that do not exist', async () => {
    portfoliosMock.mockResolvedValue(firstPortfolioName);
    firstPortfolioName.eq = jest.fn();
    when(firstPortfolioName.eq).calledWith(rawNames[0]).mockReturnValue(true);
    const result = await getPortfolioIdsByName(
      identityId,
      [
        ...rawNames,
        dsMockUtils.createMockBytes('anotherName'),
        dsMockUtils.createMockBytes('yetAnotherName'),
      ],
      context
    );

    expect(result).toEqual([new BigNumber(1), new BigNumber(2), null, null]);
  });
});

describe('getIdentity', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return currentIdentity when given undefined value', async () => {
    const expectedIdentity = await context.getSigningIdentity();
    const result = await getIdentity(undefined, context);
    expect(result).toEqual(expectedIdentity);
  });

  it('should return an Identity if given an Identity', async () => {
    const identity = entityMockUtils.getIdentityInstance();
    const result = await getIdentity(identity, context);
    expect(result).toEqual(identity);
  });

  it('should return the Identity given its DID', async () => {
    const identity = entityMockUtils.getIdentityInstance();
    const result = await getIdentity(identity.did, context);
    expect(result.did).toEqual(identity.did);
  });
});

describe('getExemptedIds', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return a list of DIDs if the Asset does not support PUIS', () => {
    const dids = ['someDid', 'otherDid'];

    const result = getExemptedIds(dids, context);

    expect(result).toEqual(dids);
  });

  it('should throw an error if the exempted IDs have duplicates', () => {
    const dids = ['someDid', 'someDid'];

    return expect(() => getExemptedIds(dids, context)).toThrow(
      'One or more of the passed exempted Identities are repeated or have the same Scope ID'
    );
  });
});

describe('warnUnexpectedSqVersion', () => {
  let warnSpy: jest.SpyInstance;
  let context: MockContext;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockClear();
    dsMockUtils.reset();
  });

  afterAll(() => {
    warnSpy.mockRestore();
  });

  it.each(['20.0.0-alpha.6', '20.0.0', '20.1.2'])(
    'should not log a warning if SDK is initialized with the correct Middleware V2 version %s',
    async version => {
      dsMockUtils.createApolloQueryMock(latestSqVersionQuery(), {
        subqueryVersions: {
          nodes: [
            {
              version,
            },
          ],
        },
      });
      const promise = warnUnexpectedSqVersion(dsMockUtils.getContextInstance());

      await expect(promise).resolves.not.toThrow();

      expect(warnSpy).not.toHaveBeenCalled();
    }
  );

  it.each(['19.6.0', '20.0.0-alpha.0', '20.0.0-alpha.5', '9.6.0'])(
    'should log a warning for the older Middleware V2 version %s',
    async version => {
      dsMockUtils.createApolloQueryMock(latestSqVersionQuery(), {
        subqueryVersions: { nodes: [{ version }] },
      });

      await warnUnexpectedSqVersion(dsMockUtils.getContextInstance());

      expect(warnSpy).toHaveBeenCalledTimes(1);
    }
  );

  it('should log a warning for incompatible SubQuery version', async () => {
    dsMockUtils.createApolloQueryMock(latestSqVersionQuery(), {
      subqueryVersions: {
        nodes: [
          {
            version: '9.6.0',
          },
        ],
      },
    });
    await warnUnexpectedSqVersion(context);

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      `This version of the SDK supports Polymesh SubQuery version ${MINIMUM_SQ_VERSION} or higher. Please upgrade the MiddlewareV2`
    );

    warnSpy.mockReset();

    dsMockUtils.createApolloQueryMock(latestSqVersionQuery(), {
      subqueryVersions: {
        nodes: [],
      },
    });
    await warnUnexpectedSqVersion(context);

    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});

describe('assertExpectedChainVersion', () => {
  let client: MockWebSocket;
  let warnSpy: jest.SpyInstance;
  let originalWebSocket: unknown;

  const getSpecVersion = (version: string): string =>
    `${version
      .split('.')
      .map(number => `00${number}`.slice(-3))
      .join('')}`;

  const getMismatchedVersion = (version: string, versionIndex = 1): string =>
    version
      .split('.')
      .map((number, index) => (index === versionIndex ? +number + 4 : number))
      .join('.');

  beforeAll(() => {
    dsMockUtils.initMocks();
    originalWebSocket = (globalThis as unknown as { WebSocket: unknown }).WebSocket;
    // Node 18+ exposes a native WebSocket; remove it so ws:// tests exercise the Node ws fallback path
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = undefined as any;
  });

  beforeEach(() => {
    client = getWebSocketInstance();
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockClear();
    dsMockUtils.reset();
  });

  afterAll(() => {
    warnSpy.mockRestore();
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = originalWebSocket;
  });

  describe('with http:// connection', () => {
    const originalFetch = global.fetch;
    let fetchMock: jest.Mock;

    beforeAll(() => {
      fetchMock = jest.fn();
      global.fetch = fetchMock;
    });

    afterAll(() => {
      global.fetch = originalFetch;
    });

    it('should resolve if the versions are correct', () => {
      const url = 'http://example.com';
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const requestBase = { headers: { 'Content-Type': 'application/json' }, method: 'POST' };

      when(fetchMock)
        .calledWith(url, {
          ...requestBase,
          body: JSON.stringify(CONFIDENTIAL_ASSETS_SUPPORTED_CALL),
        })
        .mockResolvedValue({
          status: 200,
          json: () => ({
            result: null,
          }),
        } as unknown as Response);

      when(fetchMock)
        .calledWith(url, {
          ...requestBase,
          body: JSON.stringify(STATE_RUNTIME_VERSION_CALL),
        })
        .mockResolvedValue({
          status: 200,
          json: () => ({
            result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
          }),
        } as unknown as Response);

      const signal = assertExpectedChainVersion('http://example.com');

      return expect(signal).resolves.not.toThrow();
    });

    it('should return rejected if there is an error in confidential asset call', () => {
      const url = 'http://example.com';
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const requestBase = { headers: { 'Content-Type': 'application/json' }, method: 'POST' };

      when(fetchMock)
        .calledWith(url, {
          ...requestBase,
          body: JSON.stringify(CONFIDENTIAL_ASSETS_SUPPORTED_CALL),
        })
        .mockRejectedValueOnce({
          msg: 'some error',
        });

      const signal = assertExpectedChainVersion('http://example.com');

      return expect(signal).rejects.toThrow();
    });

    it('should be rejected if there is an error in spec version call', () => {
      const url = 'http://example.com';
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const requestBase = { headers: { 'Content-Type': 'application/json' }, method: 'POST' };

      when(fetchMock)
        .calledWith(url, {
          ...requestBase,
          body: JSON.stringify(STATE_RUNTIME_VERSION_CALL),
        })
        .mockRejectedValueOnce({
          msg: 'some error',
        });

      const signal = assertExpectedChainVersion('http://example.com');

      return expect(signal).rejects.toThrow();
    });
  });

  describe('with browser WebSocket', () => {
    let originalVersions: NodeJS.ProcessVersions;
    let savedWebSocket: unknown;
    let mockBrowserWs: {
      url: string;
      send: jest.Mock;
      close: jest.Mock;
      onopen?: () => void;
      onmessage?: (event: { data: unknown }) => void;
      onerror?: () => void;
    };

    beforeAll(() => {
      originalVersions = process.versions;
      savedWebSocket = (globalThis as unknown as { WebSocket: unknown }).WebSocket;

      Object.defineProperty(process, 'versions', {
        value: { ...originalVersions, node: undefined },
        configurable: true,
      });

      // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
      (globalThis as unknown as { WebSocket: unknown }).WebSocket = function (url: string) {
        mockBrowserWs = {
          url,
          send: jest.fn(),
          close: jest.fn(),
        };
        return mockBrowserWs;
      };
    });

    afterAll(() => {
      Object.defineProperty(process, 'versions', {
        value: originalVersions,
        configurable: true,
      });
      (globalThis as unknown as { WebSocket: unknown }).WebSocket = savedWebSocket;
    });

    it('should resolve if the versions are correct via browser WebSocket', async () => {
      const signal = assertExpectedChainVersion('ws://example.com');
      await new Promise(resolve => setImmediate(resolve)); // allow dynamic import / client setup

      // Simulate onopen
      mockBrowserWs.onopen!();

      expect(mockBrowserWs.send).toHaveBeenCalledTimes(2);

      // Simulate onmessage
      const confPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id,
        result: null,
      });
      const specPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: STATE_RUNTIME_VERSION_CALL.id,
        result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
      });

      mockBrowserWs.onmessage!({ data: confPayload });
      mockBrowserWs.onmessage!({ data: specPayload });

      await expect(signal).resolves.not.toThrow();
      expect(mockBrowserWs.close).toHaveBeenCalledTimes(1);
    });

    it('should throw an error if message data type is not string', async () => {
      const signal = assertExpectedChainVersion('ws://example.com');
      await new Promise(resolve => setImmediate(resolve));

      mockBrowserWs.onmessage!({ data: 123 }); // Not a string

      await expect(signal).rejects.toThrow(
        'Could not connect to the Polymesh node at ws://example.com'
      );
    });

    it('should handle WebSocket connection error', async () => {
      const signal = assertExpectedChainVersion('ws://example.com');
      await new Promise(resolve => setImmediate(resolve));

      mockBrowserWs.onerror!();

      await expect(signal).rejects.toThrow(
        'Could not connect to the Polymesh node at ws://example.com'
      );
      expect(mockBrowserWs.close).toHaveBeenCalledTimes(1);
    });

    it('should use browser WebSocket if process is undefined', async () => {
      const originalProcess = global.process;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      global.process = undefined as any;

      const signal = assertExpectedChainVersion('ws://example.com');
      await new Promise(resolve => setImmediate(resolve));

      mockBrowserWs.onopen!();
      expect(mockBrowserWs.send).toHaveBeenCalledTimes(2);

      const confPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id,
        result: null,
      });
      const specPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: STATE_RUNTIME_VERSION_CALL.id,
        result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
      });

      mockBrowserWs.onmessage!({ data: confPayload });
      mockBrowserWs.onmessage!({ data: specPayload });

      await expect(signal).resolves.not.toThrow();

      global.process = originalProcess;
    });

    it('should use browser WebSocket if process.versions is undefined', async () => {
      Object.defineProperty(process, 'versions', {
        value: undefined,
        configurable: true,
      });

      const signal = assertExpectedChainVersion('ws://example.com');
      await new Promise(resolve => setImmediate(resolve));

      mockBrowserWs.onopen!();
      expect(mockBrowserWs.send).toHaveBeenCalledTimes(2);

      const confPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id,
        result: null,
      });
      const specPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: STATE_RUNTIME_VERSION_CALL.id,
        result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
      });

      mockBrowserWs.onmessage!({ data: confPayload });
      mockBrowserWs.onmessage!({ data: specPayload });

      await expect(signal).resolves.not.toThrow();

      Object.defineProperty(process, 'versions', {
        value: originalVersions,
        configurable: true,
      });
    });

    it('should prefer native WebSocket over Node ws when both are available', async () => {
      Object.defineProperty(process, 'versions', {
        value: originalVersions,
        configurable: true,
      });

      mockBrowserWs.send.mockClear();
      const signal = assertExpectedChainVersion('ws://example.com');

      await new Promise(resolve => setImmediate(resolve));

      mockBrowserWs.onopen!();
      expect(mockBrowserWs.send).toHaveBeenCalledTimes(2);

      const confPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id,
        result: null,
      });
      const specPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: STATE_RUNTIME_VERSION_CALL.id,
        result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
      });

      mockBrowserWs.onmessage!({ data: confPayload });
      mockBrowserWs.onmessage!({ data: specPayload });

      await expect(signal).resolves.not.toThrow();

      Object.defineProperty(process, 'versions', {
        value: { ...originalVersions, node: undefined },
        configurable: true,
      });
    });
  });

  it('should resolve if it receives both expected RPC node and chain spec version', async () => {
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve)); // drain microtasks so the dynamic ws import resolves and the client is created
    client.triggerOpen();
    client.on('open', () => {});
    client.sendSpecVersion(getSpecVersion(SUPPORTED_SPEC_SEMVER));
    client.sendIsPrivateSupported(false);

    return expect(signal).resolves.not.toThrow();
  });

  it('should resolve if it receives both expected RPC node and chain spec version for a private node', async () => {
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve)); // drain microtasks so the dynamic ws import resolves and the client is created
    client.triggerOpen();
    client.on('open', () => {});
    client.sendSpecVersion(getSpecVersion(PRIVATE_SUPPORTED_SPEC_SEMVER));
    client.sendIsPrivateSupported(true);

    return expect(signal).resolves.not.toThrow();
  });

  it('should throw an error if protocol is not provided in the connection string', () => {
    const signal = assertExpectedChainVersion('example');

    const expectedError = new PolymeshError({
      code: ErrorCode.General,
      message: 'nodeUrl must start with protocol. http(s) and ws(s) are supported',
    });

    return expect(signal).rejects.toThrow(expectedError);
  });

  it('should throw an error given a major chain spec version mismatch', async () => {
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve)); // drain microtasks so the dynamic ws import resolves and the client is created
    client.triggerOpen();
    const mismatchedSpecVersion = getMismatchedVersion(SUPPORTED_SPEC_SEMVER, 0);
    client.sendSpecVersion(getSpecVersion(mismatchedSpecVersion));
    client.sendIsPrivateSupported(false);
    const expectedError = new PolymeshError({
      code: ErrorCode.FatalError,
      message: 'Unsupported Polymesh chain spec version. Please upgrade the SDK',
    });
    return expect(signal).rejects.toThrow(expectedError);
  });

  it('should resolve even with a patch chain spec version mismatch', async () => {
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve)); // drain microtasks so the dynamic ws import resolves and the client is created
    client.triggerOpen();
    const mockSpecVersion = getMismatchedVersion(SUPPORTED_SPEC_SEMVER, 2);
    client.sendSpecVersion(getSpecVersion(mockSpecVersion));
    client.sendIsPrivateSupported(false);
    await signal;
    expect(warnSpy).toHaveBeenCalledTimes(0);
  });

  it('should throw an error if the node cannot be reached', async () => {
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve)); // drain microtasks so the dynamic ws import resolves and the client is created
    client.triggerOpen();
    const expectedError = new PolymeshError({
      code: ErrorCode.FatalError,
      message: 'Could not connect to the Polymesh node at ws://example.com',
    });
    client.triggerError(new Error('could not connect'));
    return expect(signal).rejects.toThrow(expectedError);
  });

  it('should resolve via Node ws when message raw data is JSON strings', async () => {
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve));
    const confPayload = JSON.stringify({
      jsonrpc: '2.0',
      id: CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id,
      result: null,
    });
    const specPayload = JSON.stringify({
      jsonrpc: '2.0',
      id: STATE_RUNTIME_VERSION_CALL.id,
      result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
    });
    client.emitNodeStyleMessage(confPayload);
    client.emitNodeStyleMessage(specPayload);
    await expect(signal).resolves.not.toThrow();
  });

  it('should resolve via Node ws when message raw data is an ArrayBuffer', async () => {
    const toAb = (s: string): ArrayBuffer => {
      const buf = Buffer.from(s, 'utf8');
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    };
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve));
    client.emitNodeStyleMessage(
      toAb(
        JSON.stringify({
          jsonrpc: '2.0',
          id: CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id,
          result: null,
        })
      )
    );
    client.emitNodeStyleMessage(
      toAb(
        JSON.stringify({
          jsonrpc: '2.0',
          id: STATE_RUNTIME_VERSION_CALL.id,
          result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
        })
      )
    );
    await expect(signal).resolves.not.toThrow();
  });

  it('should resolve via Node ws when message raw data is a Buffer array', async () => {
    const split = (s: string): Buffer[] => {
      const b = Buffer.from(s, 'utf8');
      const mid = Math.max(1, Math.floor(b.length / 2));
      return [b.subarray(0, mid), b.subarray(mid)];
    };
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve));
    client.emitNodeStyleMessage(
      split(
        JSON.stringify({
          jsonrpc: '2.0',
          id: CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id,
          result: null,
        })
      )
    );
    client.emitNodeStyleMessage(
      split(
        JSON.stringify({
          jsonrpc: '2.0',
          id: STATE_RUNTIME_VERSION_CALL.id,
          result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
        })
      )
    );
    await expect(signal).resolves.not.toThrow();
  });

  it('should resolve via Node ws when message raw data relies on toString()', async () => {
    const signal = assertExpectedChainVersion('ws://example.com');
    await new Promise(resolve => setImmediate(resolve));
    const wrap = (json: string): { toString: () => string } => ({ toString: () => json });
    client.emitNodeStyleMessage(
      wrap(
        JSON.stringify({
          jsonrpc: '2.0',
          id: CONFIDENTIAL_ASSETS_SUPPORTED_CALL.id,
          result: null,
        })
      )
    );
    client.emitNodeStyleMessage(
      wrap(
        JSON.stringify({
          jsonrpc: '2.0',
          id: STATE_RUNTIME_VERSION_CALL.id,
          result: { specVersion: getSpecVersion(SUPPORTED_SPEC_SEMVER) },
        })
      )
    );
    await expect(signal).resolves.not.toThrow();
  });
});

describe('assertTickerValid', () => {
  it('should throw an error if the string is empty', () => {
    const ticker = '';

    expect(() => assertTickerValid(ticker)).toThrow(
      `Ticker length must be between 1 and ${MAX_TICKER_LENGTH} character`
    );
  });

  it('should throw an error if the string length exceeds the max ticker length', () => {
    const ticker = 'VERY_LONG_TICKER';

    expect(() => assertTickerValid(ticker)).toThrow(
      `Ticker length must be between 1 and ${MAX_TICKER_LENGTH} character`
    );
  });

  it('should throw an error if the string contains unreadable characters', () => {
    const ticker = `ILLEGAL_${String.fromCodePoint(65533)}`;

    expect(() => assertTickerValid(ticker)).toThrow(
      'Only printable ASCII is allowed as ticker name'
    );
  });

  it('should throw an error if the string is not in upper case', () => {
    const ticker = 'FakeTicker';

    expect(() => assertTickerValid(ticker)).toThrow('Ticker cannot contain lower case letters');
  });

  it('should throw an error if the ticker contains a emoji', () => {
    const ticker = '💎';

    expect(() => assertTickerValid(ticker)).toThrow(
      'Only printable ASCII is allowed as ticker name'
    );
  });

  it('should not throw an error', () => {
    const ticker = 'FAKE_TICKER';

    expect(() => assertTickerValid(ticker)).not.toThrow();
  });
});

describe('assertTickerLengthValid', () => {
  it('should throw an error if the ticker length exceeds the chain configured max ticker length', async () => {
    const context = dsMockUtils.getContextInstance();
    const maxTickerLength = new BigNumber(6);

    dsMockUtils.createQueryMock('asset', 'tickerConfig', {
      returnValue: dsMockUtils.createMockTickerRegistrationConfig({
        maxTickerLength: dsMockUtils.createMockU8(maxTickerLength),
        registrationLength: dsMockUtils.createMockOption(),
      }),
    });

    await expect(assertTickerLengthValid('TOO_LONG', context)).rejects.toThrow(
      `Ticker length must be between 1 and ${maxTickerLength.toString()} characters`
    );
  });

  it('should throw an error if the ticker is empty', async () => {
    const context = dsMockUtils.getContextInstance();

    dsMockUtils.createQueryMock('asset', 'tickerConfig', {
      returnValue: dsMockUtils.createMockTickerRegistrationConfig({
        maxTickerLength: dsMockUtils.createMockU8(new BigNumber(12)),
        registrationLength: dsMockUtils.createMockOption(),
      }),
    });

    await expect(assertTickerLengthValid('', context)).rejects.toThrow(
      'Ticker length must be between 1 and 12 characters'
    );
  });

  it('should not throw an error if the ticker length is within the chain configured max ticker length', async () => {
    const context = dsMockUtils.getContextInstance();

    dsMockUtils.createQueryMock('asset', 'tickerConfig', {
      returnValue: dsMockUtils.createMockTickerRegistrationConfig({
        maxTickerLength: dsMockUtils.createMockU8(new BigNumber(12)),
        registrationLength: dsMockUtils.createMockOption(),
      }),
    });

    await expect(assertTickerLengthValid('FAKE_TICKER', context)).resolves.not.toThrow();
  });
});

describe('neededStatTypeForRestrictionInput', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return a raw StatType based on the given TransferRestrictionType', () => {
    const context = dsMockUtils.getContextInstance();
    const mockClaimIssuer: [
      PolymeshPrimitivesIdentityClaimClaimType,
      PolymeshPrimitivesIdentityId
    ] = [dsMockUtils.createMockClaimType(), dsMockUtils.createMockIdentityId()];

    jest
      .spyOn(utilsConversionModule, 'claimIssuerToMeshClaimIssuer')
      .mockReturnValue(mockClaimIssuer);

    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.Count)
      .mockReturnValue('Count' as unknown as PolymeshPrimitivesStatisticsStatOpType);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.Balance)
      .mockReturnValue('Balance' as unknown as PolymeshPrimitivesStatisticsStatOpType);

    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: 'Count',
        claimIssuer: undefined,
      })
      .mockReturnValue('CountStat' as unknown as PolymeshPrimitivesStatisticsStatType);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: 'Balance',
        claimIssuer: undefined,
      })
      .mockReturnValue('BalanceStat' as unknown as PolymeshPrimitivesStatisticsStatType);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: 'Balance',
        claimIssuer: mockClaimIssuer,
      })
      .mockReturnValue('ScopedBalanceStat' as unknown as PolymeshPrimitivesStatisticsStatType);

    let result = neededStatTypeForRestrictionInput(
      { type: TransferRestrictionType.Count },
      context
    );

    expect(result).toEqual('CountStat');

    result = neededStatTypeForRestrictionInput(
      { type: TransferRestrictionType.Percentage },
      context
    );
    expect(result).toEqual('BalanceStat');

    result = neededStatTypeForRestrictionInput(
      {
        type: TransferRestrictionType.ClaimPercentage,
        claimIssuer: {
          claimType: ClaimType.Jurisdiction,
          issuer: entityMockUtils.getIdentityInstance(),
        },
      },
      context
    );
    expect(result).toEqual('ScopedBalanceStat');
  });
});

describe('compareTransferRestrictionToStat', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });
  const did = 'someDid';
  const min = new BigNumber(10);
  const max = new BigNumber(20);
  const issuer = entityMockUtils.getIdentityInstance({ did });
  const rawMax = dsMockUtils.createMockU64(max);
  const optionMax = dsMockUtils.createMockOption(rawMax);
  const rawMin = dsMockUtils.createMockU64(min);
  const rawIssuerId = dsMockUtils.createMockIdentityId(did);
  const rawClaim = createMockStatisticsStatClaim({ Accredited: dsMockUtils.createMockBool(true) });

  it('should return true when a transfer restriction matches a stat', () => {
    const countCondition = dsMockUtils.createMockTransferCondition({ MaxInvestorCount: rawMax });
    let result = compareTransferRestrictionToStat(countCondition, StatType.Count);
    expect(result).toEqual(true);

    const percentCondition = dsMockUtils.createMockTransferCondition({
      MaxInvestorOwnership: rawMax,
    });
    result = compareTransferRestrictionToStat(percentCondition, StatType.Balance);
    expect(result).toEqual(true);

    const claimCountCondition = dsMockUtils.createMockTransferCondition({
      ClaimCount: [rawClaim, rawIssuerId, rawMin, optionMax],
    });
    result = compareTransferRestrictionToStat(claimCountCondition, StatType.ScopedCount, {
      claimType: ClaimType.Accredited,
      issuer,
    });
    expect(result).toEqual(true);

    const claimPercentageCondition = dsMockUtils.createMockTransferCondition({
      ClaimOwnership: [rawClaim, rawIssuerId, rawMin, rawMax],
    });
    result = compareTransferRestrictionToStat(claimPercentageCondition, StatType.ScopedBalance, {
      claimType: ClaimType.Accredited,
      issuer,
    });
    expect(result).toEqual(true);
  });

  it('should return false when a transfer restriction does not match the given stat', () => {
    const countCondition = dsMockUtils.createMockTransferCondition({ MaxInvestorCount: rawMax });
    let result = compareTransferRestrictionToStat(countCondition, StatType.Balance);
    expect(result).toEqual(false);

    const percentCondition = dsMockUtils.createMockTransferCondition({
      MaxInvestorOwnership: rawMax,
    });
    result = compareTransferRestrictionToStat(percentCondition, StatType.Count);
    expect(result).toEqual(false);

    const claimCountCondition = dsMockUtils.createMockTransferCondition({
      ClaimCount: [rawClaim, rawIssuerId, rawMin, optionMax],
    });
    result = compareTransferRestrictionToStat(claimCountCondition, StatType.ScopedCount, {
      claimType: ClaimType.Affiliate,
      issuer,
    });
    expect(result).toEqual(false);

    const claimPercentageCondition = dsMockUtils.createMockTransferCondition({
      ClaimOwnership: [rawClaim, rawIssuerId, rawMin, rawMax],
    });
    result = compareTransferRestrictionToStat(claimPercentageCondition, StatType.ScopedBalance, {
      claimType: ClaimType.Accredited,
      issuer: entityMockUtils.getIdentityInstance({ did: 'otherDid' }),
    });
    expect(result).toEqual(false);
  });
});

describe('method: getSecondaryAccountPermissions', () => {
  const accountId = DUMMY_ACCOUNT_ID;
  const did = 'someDid';

  let account: Account;
  let fakeResult: PermissionedAccount[];

  let rawPrimaryKeyRecord: PolymeshPrimitivesSecondaryKeyKeyRecord;
  let rawSecondaryKeyRecord: PolymeshPrimitivesSecondaryKeyKeyRecord;
  let rawMultiSigKeyRecord: PolymeshPrimitivesSecondaryKeyKeyRecord;
  let identityIdToStringSpy: jest.SpyInstance<string, [PolymeshPrimitivesIdentityId]>;
  let stringToAccountIdSpy: jest.SpyInstance<AccountId, [string, Context]>;
  let meshPermissionsToPermissionsSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    account = entityMockUtils.getAccountInstance({ address: accountId });
    meshPermissionsToPermissionsSpy = jest.spyOn(
      utilsConversionModule,
      'meshPermissionsToPermissionsV2'
    );
    stringToAccountIdSpy = jest.spyOn(utilsConversionModule, 'stringToAccountId');
    identityIdToStringSpy = jest.spyOn(utilsConversionModule, 'identityIdToString');
    fakeResult = [
      {
        account,
        permissions: {
          assets: null,
          portfolios: null,
          transactions: null,
          transactionGroups: [],
        },
        unmatchedPermissions: [],
      },
    ];

    rawPrimaryKeyRecord = dsMockUtils.createMockKeyRecord({
      PrimaryKey: dsMockUtils.createMockIdentityId(did),
    });
    rawSecondaryKeyRecord = dsMockUtils.createMockKeyRecord({
      SecondaryKey: dsMockUtils.createMockIdentityId(did),
    });
    rawMultiSigKeyRecord = dsMockUtils.createMockKeyRecord({
      MultiSigSignerKey: dsMockUtils.createMockAccountId('someMultiAddress'),
    });

    meshPermissionsToPermissionsSpy.mockReturnValue({
      permissions: {
        assets: null,
        portfolios: null,
        transactions: null,
        transactionGroups: [],
      },
      unmatchedPermissions: [],
    });
    stringToAccountIdSpy.mockReturnValue(dsMockUtils.createMockAccountId(accountId));
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  it('should return a list of Accounts', async () => {
    const context = dsMockUtils.getContextInstance();
    dsMockUtils.createQueryMock('identity', 'keyRecords', {
      multi: [
        dsMockUtils.createMockOption(rawPrimaryKeyRecord),
        dsMockUtils.createMockOption(rawSecondaryKeyRecord),
        dsMockUtils.createMockOption(rawMultiSigKeyRecord),
      ],
    });
    identityIdToStringSpy.mockReturnValue('someDid');
    const identity = new Identity({ did: 'someDid' }, context);

    const result = await getSecondaryAccountPermissions(
      {
        accounts: [
          entityMockUtils.getAccountInstance({
            address: '5Fs4Azv4K6y8BxDkXXQpJkxdRBvXQeg8SsQRqg9cTnv3bfec',
          }),
          account,
          entityMockUtils.getAccountInstance({
            address: '5Fk31JFH3QcnwxHt6NDnRHEt5T7mWu6cW6xubArmMxVcB7Yq',
          }),
        ],
        identity,
      },
      context
    );

    expect(result).toEqual(fakeResult);
  });

  it('should filter out Accounts if they do not belong to the given identity', async () => {
    const mockContext = dsMockUtils.getContextInstance();
    const otherSecondaryKey = dsMockUtils.createMockKeyRecord({
      SecondaryKey: dsMockUtils.createMockIdentityId(did),
    });
    dsMockUtils.createQueryMock('identity', 'keyRecords', {
      multi: [
        dsMockUtils.createMockOption(rawPrimaryKeyRecord),
        dsMockUtils.createMockOption(otherSecondaryKey),
        dsMockUtils.createMockOption(),
        dsMockUtils.createMockOption(rawMultiSigKeyRecord),
      ],
    });
    identityIdToStringSpy.mockReturnValue('someDid');
    const identity = new Identity({ did: 'otherDid' }, mockContext);

    const result = await getSecondaryAccountPermissions(
      {
        accounts: [
          entityMockUtils.getAccountInstance(),
          account,
          entityMockUtils.getAccountInstance(),
        ],
        identity,
      },
      mockContext
    );
    expect(result).toEqual([]);
  });

  it('should allow for subscription', async () => {
    const mockContext = dsMockUtils.getContextInstance();
    const callback: SubCallback<PermissionedAccount[]> = jest.fn().mockImplementation();
    const unsubCallback = 'unsubCallBack';

    const keyRecordsMock = dsMockUtils.createQueryMock('identity', 'keyRecords');
    keyRecordsMock.multi.mockImplementation((_, cbFunc) => {
      cbFunc([
        dsMockUtils.createMockOption(rawPrimaryKeyRecord),
        dsMockUtils.createMockOption(rawSecondaryKeyRecord),
        dsMockUtils.createMockOption(rawMultiSigKeyRecord),
      ]);
      return unsubCallback;
    });

    identityIdToStringSpy.mockReturnValue('someDid');
    const identity = new Identity({ did }, mockContext);

    const result = await getSecondaryAccountPermissions(
      {
        accounts: [
          entityMockUtils.getAccountInstance(),
          account,
          entityMockUtils.getAccountInstance(),
        ],
        identity,
      },
      mockContext,
      callback
    );

    await new Promise(setImmediate);

    expect(callback).toHaveBeenCalledWith(fakeResult);
    expect(result).toEqual(unsubCallback);
  });
});

describe('isAllowedCharacters', () => {
  it('should return true for alphanumeric strings', () => {
    const alphaNumericStrings = ['abc', 'TICKER', '123XYZ99', 'T-A/z.1'];

    expect(alphaNumericStrings.every(input => isAllowedCharacters(input))).toBe(true);
  });

  it('should return false for non alphanumeric strings', () => {
    const alphaNumericStrings = ['**abc**', 'TICKER$Z', '💎'];

    expect(alphaNumericStrings.some(input => isAllowedCharacters(input))).toBe(false);
  });
});

describe('getIdentityFromKeyRecord', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return the associated Identity', async () => {
    const did = 'someDid';
    const secondaryDid = 'secondaryDid';
    const multiDid = 'multiDid';

    const mockContext = dsMockUtils.getContextInstance();

    const primaryKeyRecord = dsMockUtils.createMockKeyRecord({
      PrimaryKey: dsMockUtils.createMockIdentityId(did),
    });

    let identity = await getIdentityFromKeyRecord(primaryKeyRecord, mockContext);

    expect(identity?.did).toEqual(did);

    const secondaryKeyRecord = dsMockUtils.createMockKeyRecord({
      SecondaryKey: dsMockUtils.createMockIdentityId(secondaryDid),
    });

    identity = await getIdentityFromKeyRecord(secondaryKeyRecord, mockContext);

    expect(identity?.did).toEqual(secondaryDid);

    const multiSigKeyRecord = dsMockUtils.createMockKeyRecord({
      MultiSigSignerKey: dsMockUtils.createMockAccountId(
        dsMockUtils.createMockAccountId('someAddress')
      ),
    });

    const multiKeyRecord = dsMockUtils.createMockKeyRecord({
      PrimaryKey: dsMockUtils.createMockIdentityId(multiDid),
    });

    const mockKeyRecords = dsMockUtils.createQueryMock('identity', 'keyRecords');
    mockKeyRecords.mockResolvedValue(dsMockUtils.createMockOption(multiKeyRecord));

    identity = await getIdentityFromKeyRecord(multiSigKeyRecord, mockContext);

    expect(identity?.did).toEqual(multiDid);
  });

  it('should return null if the record is unassigned', async () => {
    const mockContext = dsMockUtils.getContextInstance();

    const unassignedKeyRecord = dsMockUtils.createMockKeyRecord({
      MultiSigSignerKey: dsMockUtils.createMockAccountId(
        dsMockUtils.createMockAccountId('someAddress')
      ),
    });

    const mockKeyRecords = dsMockUtils.createQueryMock('identity', 'keyRecords');
    mockKeyRecords.mockResolvedValue(dsMockUtils.createMockOption());

    const result = await getIdentityFromKeyRecord(unassignedKeyRecord, mockContext);

    expect(result).toBeNull();
  });
});

describe('asFungibleAsset', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return a given FungibleAsset', async () => {
    const mockContext = dsMockUtils.getContextInstance();
    const input = entityMockUtils.getFungibleAssetInstance();

    const result = await asFungibleAsset(input, mockContext);

    expect(result).toEqual(input);
  });

  it('should create a new FungibleAsset given an asset ID', async () => {
    const mockContext = dsMockUtils.getContextInstance();
    const assetId = '0x12341234123412341234123412341234';

    dsMockUtils
      .createQueryMock('asset', 'assetIdTicker')
      .mockResolvedValue(dsMockUtils.createMockTicker('TICKER'));

    const result = await asFungibleAsset(assetId, mockContext);

    expect(result).toEqual(expect.objectContaining({ id: hexToUuid(assetId) }));
  });

  it('should create a new FungibleAsset given a BaseAsset', async () => {
    const mockContext = dsMockUtils.getContextInstance();
    const assetId = '0x12341234123412341234123412341234';
    const baseAsset = entityMockUtils.getBaseAssetInstance({ assetId });

    const result = await asFungibleAsset(baseAsset, mockContext);

    expect(result).toEqual(expect.objectContaining({ id: assetId }));
  });
});

describe('asNftId', () => {
  it('should return a BigNumber when given an NFT', () => {
    const context = dsMockUtils.getContextInstance();
    const id = new BigNumber(1);
    const assetId = '0x12341234123412341234123412341234';
    const nft = new Nft({ id, assetId }, context);

    const result = asNftId(nft, assetId);

    expect(result).toEqual(id);
  });

  it('should return a BigNumber when given a BigNumber', () => {
    const id = new BigNumber(1);

    const result = asNftId(id, '0x12341234123412341234123412341234');

    expect(result).toEqual(id);
  });

  it('should throw an error if the NFT belongs to another collection', () => {
    const context = dsMockUtils.getContextInstance();
    const id = new BigNumber(1);
    const nftCollectionId = '0x12341234123412341234123412341234';
    const collectionId = '0x43214321432143214321432143214321';
    const nft = new Nft({ id, assetId: nftCollectionId }, context);

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'An NFT belongs to a different collection than the one given',
      data: { nftId: id, nftCollectionId, collectionId },
    });

    expect(() => asNftId(nft, collectionId)).toThrow(expectedError);
  });
});

describe('areSameClaims', () => {
  it('should return true if same claims are provided', () => {
    const firstClaim: ScopedClaim = {
      type: ClaimType.Custom,
      customClaimTypeId: new BigNumber(1),
      scope: {
        type: ScopeType.Identity,
        value: '1',
      },
    };

    const secondClaim = { ...firstClaim } as unknown as MiddlewareClaim;

    const result = areSameClaims(firstClaim, secondClaim);

    expect(result).toBeTruthy();
  });

  it('should return a false if different scopes provided for scoped Claim', () => {
    const firstClaim: ScopedClaim = {
      type: ClaimType.Accredited,
      scope: {
        type: ScopeType.Identity,
        value: '1',
      },
    };

    const secondClaim = {
      ...firstClaim,
      scope: {
        type: ScopeType.Asset,
        assetId: '0x12341234123412341234123412341234',
        value: '0x12341234123412341234123412341234',
      },
    } as unknown as MiddlewareClaim;

    const result = areSameClaims(firstClaim, secondClaim);

    expect(result).toBeFalsy();
  });

  it('should return a false if different customClaimTypeId provided for CustomClaim', () => {
    const firstClaim: ScopedClaim = {
      type: ClaimType.Custom,
      customClaimTypeId: new BigNumber(1),
      scope: {
        type: ScopeType.Identity,
        value: '1',
      },
    };

    const secondClaim = {
      ...firstClaim,
      customClaimTypeId: new BigNumber(2),
    } as unknown as MiddlewareClaim;

    const result = areSameClaims(firstClaim, secondClaim);

    expect(result).toBeFalsy();
  });
});

describe('assertNoPendingAuthorizationExists', () => {
  let mockMessage: string;
  let mockAuthorization: Partial<Authorization>;
  let issuer: Identity;
  let target: Identity;
  let otherIssuer: Identity;
  let otherTarget: Identity;
  let authReqBase: Pick<AuthorizationRequest, 'authId' | 'expiry' | 'issuer' | 'target' | 'data'>;
  const assetId = '0x12341234123412341234123412341234';
  const ticker = 'TICKER';

  beforeEach(() => {
    // Initialize your mock data here
    mockMessage = 'Test message';
    mockAuthorization = { type: AuthorizationType.TransferTicker };
    issuer = entityMockUtils.getIdentityInstance({ did: 'issuer' });
    target = entityMockUtils.getIdentityInstance({ did: 'target' });
    otherIssuer = entityMockUtils.getIdentityInstance({ did: 'otherIssuer' });
    otherTarget = entityMockUtils.getIdentityInstance({ did: 'otherTarget' });
    authReqBase = {
      issuer,
      target,
      authId: new BigNumber(1),
      expiry: null,
      data: { type: AuthorizationType.TransferTicker, value: ticker },
    };
  });

  it('should not throw an error if there are no authorization requests', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [],
        message: mockMessage,
        authorization: mockAuthorization,
        issuer,
        target,
      });
    }).not.toThrow();
  });

  it('should not throw an error if there are no pending authorizations', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [],
        message: mockMessage,
        authorization: mockAuthorization,
      });
    }).not.toThrow();
  });

  it('should not throw an error if the authorization has expired', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [
          entityMockUtils.getAuthorizationRequestInstance({ isExpired: true }),
        ],
        message: mockMessage,
        authorization: mockAuthorization,
      });
    }).not.toThrow();
  });

  it('should not throw an error if the authorization is for other target', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [
          entityMockUtils.getAuthorizationRequestInstance({
            ...authReqBase,
            target: otherTarget,
          }),
        ],
        message: mockMessage,
        authorization: mockAuthorization,
        target,
      });
    }).not.toThrow();
  });

  it('should not throw an error if the authorization is by other issuer', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [entityMockUtils.getAuthorizationRequestInstance(authReqBase)],
        message: mockMessage,
        authorization: mockAuthorization,
        issuer: otherIssuer,
      });
    }).not.toThrow();
  });

  it('should not throw an error if the authorization of other type', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [
          entityMockUtils.getAuthorizationRequestInstance({
            ...authReqBase,
            data: { type: AuthorizationType.TransferAssetOwnership, value: assetId },
          }),
        ],
        message: mockMessage,
        authorization: mockAuthorization,
      });
    }).not.toThrow();
  });

  it('should not throw an error if the authorization is AuthorizationType.PortfolioCustody and for different Portfolio', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [
          entityMockUtils.getAuthorizationRequestInstance({
            ...authReqBase,
            data: {
              type: AuthorizationType.PortfolioCustody,
              value: entityMockUtils.getDefaultPortfolioInstance({ isEqual: false }),
            },
          }),
        ],
        message: mockMessage,
        authorization: {
          type: AuthorizationType.PortfolioCustody,
          value: entityMockUtils.getDefaultPortfolioInstance(),
        },
      });
    }).not.toThrow();
  });

  it('should not throw an error if the authorization is AuthorizationType.AttestPrimaryKeyRotation and for different Portfolio', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [
          entityMockUtils.getAuthorizationRequestInstance({
            target,
            issuer,
            authId: new BigNumber(1),
            expiry: null,
            data: {
              type: AuthorizationType.AttestPrimaryKeyRotation,
              value: entityMockUtils.getIdentityInstance({ isEqual: false }),
            },
          }),
        ],
        message: mockMessage,
        authorization: { type: AuthorizationType.AttestPrimaryKeyRotation, value: target },
      });
    }).not.toThrow();
  });

  it('should not throw an error if the authorization value is not equal', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [
          entityMockUtils.getAuthorizationRequestInstance({
            ...authReqBase,
            data: { type: AuthorizationType.TransferTicker, value: 'ticker' },
          }),
        ],
        message: mockMessage,
        authorization: { type: AuthorizationType.TransferTicker, value: 'otherTicker' },
      });
    }).not.toThrow();
  });

  it('should throw a PolymeshError if there is a pending authorization', () => {
    expect(() => {
      assertNoPendingAuthorizationExists({
        authorizationRequests: [entityMockUtils.getAuthorizationRequestInstance(authReqBase)],
        message: mockMessage,
        authorization: mockAuthorization,
        issuer,
        target,
      });
    }).toThrow(PolymeshError);
  });

  it('should throw a PolymeshError with the correct message and error code', () => {
    const expectedError = new PolymeshError({ message: mockMessage, code: ErrorCode.NoDataChange });
    expect(() =>
      assertNoPendingAuthorizationExists({
        authorizationRequests: [entityMockUtils.getAuthorizationRequestInstance(authReqBase)],
        message: mockMessage,
        authorization: mockAuthorization,
        issuer,
        target,
      })
    ).toThrow(expectedError);
  });
});

describe('assertIdentityExists', () => {
  it('should resolve if the identity exists', () => {
    const identity = entityMockUtils.getIdentityInstance({ exists: true });

    return expect(assertIdentityExists(identity)).resolves.not.toThrow();
  });

  it('should throw an error if an identity does not exist', () => {
    const identity = entityMockUtils.getIdentityInstance({ exists: false });

    const expectedError = new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The identity does not exists',
    });

    return expect(assertIdentityExists(identity)).rejects.toThrow(expectedError);
  });
});

describe('extractProtocol', () => {
  it('should return the protocol from a URL string', () => {
    let result = extractProtocol('http://example.com');
    expect(result).toEqual('http');

    result = extractProtocol('https://example.com');
    expect(result).toEqual('https');

    result = extractProtocol('ws://example.com');
    expect(result).toEqual('ws');

    result = extractProtocol('wss://example.com');
    expect(result).toEqual('wss');
  });

  it('should return undefined if no protocol is present', () => {
    const result = extractProtocol('someString');

    expect(result).toBeUndefined();
  });
});

describe('getTickerForAsset', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return the ticker for an asset ID', async () => {
    const assetIdTickerMock = dsMockUtils.createQueryMock('asset', 'assetIdTicker');

    const assetId = '12341234-1234-1234-1234-123412341234';
    const rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));

    jest.spyOn(utilsConversionModule, 'stringToAssetId').mockReturnValue(rawAssetId);
    const ticker = 'SOME_TICKER';
    const rawTicker = dsMockUtils.createMockTicker(ticker);
    when(assetIdTickerMock)
      .calledWith(rawAssetId)
      .mockResolvedValue(dsMockUtils.createMockOption(rawTicker));

    let result = await getTickerForAsset(assetId, context);

    expect(result).toEqual(ticker);

    when(assetIdTickerMock).calledWith(rawAssetId).mockResolvedValue(dsMockUtils.createMockOption);

    result = await getTickerForAsset(assetId, context);

    expect(result).toBeUndefined();
  });
});

describe('getAssetIdForTicker', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });
  it('should return the assetId for a ticker', async () => {
    const tickerAssetIdMock = dsMockUtils.createQueryMock('asset', 'tickerAssetId');

    const assetId = '0x12341234123412341234123412341234';
    const rawAssetId = dsMockUtils.createMockAssetId(assetId);

    const ticker = 'SOME_TICKER';
    const rawTicker = dsMockUtils.createMockTicker(ticker);

    jest.spyOn(utilsConversionModule, 'stringToTicker').mockReturnValue(rawTicker);

    when(tickerAssetIdMock)
      .calledWith(rawTicker)
      .mockResolvedValue(dsMockUtils.createMockOption(rawAssetId));

    const result = await getAssetIdForTicker(ticker, context);

    expect(result).toEqual(hexToUuid(assetId));

    when(tickerAssetIdMock).calledWith(rawTicker).mockResolvedValue(dsMockUtils.createMockOption());

    await expect(getAssetIdForTicker(ticker, context)).rejects.toThrow(
      `There is no Asset with ticker: "${ticker}"`
    );
  });
});

describe('getAssetIdAndTicker', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return both assetId and ticker for an assetId', async () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const ticker = 'TICKER';

    dsMockUtils
      .createQueryMock('asset', 'assetIdTicker')
      .mockResolvedValue(dsMockUtils.createMockOption(dsMockUtils.createMockTicker(ticker)));
    const result = await getAssetIdAndTicker(assetId, context);

    expect(result).toEqual({
      assetId,
      ticker,
    });
  });
});

describe('asBaseAsset', () => {
  let context: Context;
  let assetIdTickerMock: jest.Mock;
  let tickerAssetIdMock: jest.Mock;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    context = dsMockUtils.getContextInstance();

    assetIdTickerMock = dsMockUtils.createQueryMock('asset', 'assetIdTicker');
    tickerAssetIdMock = dsMockUtils.createQueryMock('asset', 'tickerAssetId');
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return BaseAsset when an instance of it is already provided', async () => {
    const baseAsset = entityMockUtils.getBaseAssetInstance();
    const result = await asBaseAsset(baseAsset, context);

    expect(result).toBe(baseAsset);
  });

  it('should return BaseAsset when asset ID is provided', async () => {
    const baseAsset = '12341234-1234-8234-8234-123412341234';
    const ticker = 'SOME_TICKER;';

    assetIdTickerMock.mockResolvedValue(
      dsMockUtils.createMockOption(dsMockUtils.createMockTicker(ticker))
    );
    const result = await asBaseAsset(baseAsset, context);

    expect(result.id).toEqual(baseAsset);
  });

  it('should return BaseAsset when asset ID is provided in hex format', async () => {
    const baseAsset = '0x12341234123482348234123412341234';
    const ticker = 'SOME_TICKER;';

    assetIdTickerMock.mockResolvedValue(
      dsMockUtils.createMockOption(dsMockUtils.createMockTicker(ticker))
    );
    const result = await asBaseAsset(baseAsset, context);

    expect(result.id).toEqual('12341234-1234-8234-8234-123412341234');
  });

  it('should return BaseAsset when ticker is provided', async () => {
    const assetId = '0x12341234123412341234123412341234';
    const ticker = 'SOME_TICKER;';

    tickerAssetIdMock.mockResolvedValue(
      dsMockUtils.createMockOption(dsMockUtils.createMockAssetId(assetId))
    );
    const result = await asBaseAsset(ticker, context);

    expect(result.id).toEqual(hexToUuid(assetId));
  });
});

describe('getAssetIdForMiddleware', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return asset ID compatible with middleware', async () => {
    const baseAsset = entityMockUtils.getBaseAssetInstance({
      assetId: '12341234-1234-8234-8234-123412341234',
    });
    const result = await getAssetIdForMiddleware(baseAsset, context);

    expect(result).toEqual('0x12341234123482348234123412341234');
  });
});

describe('getAssetIdFromMiddleware', () => {
  it('should return asset ID from middleware', () => {
    const assetId = '0x12341234123412341234123412341234';
    const result = getAssetIdFromMiddleware(assetId);

    expect(result).toEqual('12341234-1234-1234-1234-123412341234');
  });

  it('should throw an error if the asset ID is not provided', () => {
    expect(() => getAssetIdFromMiddleware(undefined)).toThrow(
      'Cannot convert assetId to UUID for undefined asset'
    );
  });
});

describe('areSameAccounts', () => {
  let context: Context;
  let address1: string;
  let account1: Account;
  let address2: string;
  let account2: Account;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    address1 = DUMMY_ACCOUNT_ID;
    address2 = '5Fs4Azv4K6y8BxDkXXQpJkxdRBvXQeg8SsQRqg9cTnv3bfec';
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return true when comparing two Accounts with the same address', () => {
    account1 = new Account({ address: address1 }, context);
    account2 = new Account({ address: address1 }, context);
    let result = areSameAccounts(account1, account2);

    expect(result).toBe(true);

    account2 = new MultiSig({ address: address1 }, context);
    result = areSameAccounts(account1, account2);

    expect(result).toBe(true);
  });

  it('should return false when comparing two Accounts with different addresses', () => {
    account1 = new Account({ address: address1 }, context);
    account2 = new Account({ address: address2 }, context);
    let result = areSameAccounts(account1, account2);

    expect(result).toBe(false);

    account2 = new MultiSig({ address: address2 }, context);
    result = areSameAccounts(account1, account2);

    expect(result).toBe(false);
  });
});

describe('assertMetaLength', () => {
  it('should throw an error if meta length exceeds maximum', () => {
    const longMeta = 'a'.repeat(2049);

    expect(() => assertMetaLength(longMeta)).toThrow(
      'Meta length must be less than 2048 characters'
    );
  });

  it('should not throw an error if meta length is within limit', () => {
    const validMeta = 'a'.repeat(2048);

    expect(() => assertMetaLength(validMeta)).not.toThrow();
  });
});

describe('assertDeclarationDate', () => {
  it('should throw an error if declaration date is in the future', () => {
    const futureDate = new Date(Date.now() + 1000 * 60 * 60 * 24);

    expect(() => assertDeclarationDate(futureDate)).toThrow('Declaration date must be in the past');
  });

  it('should not throw an error if declaration date is in the past', () => {
    const pastDate = new Date(Date.now() - 1000 * 60 * 60 * 24);

    expect(() => assertDeclarationDate(pastDate)).not.toThrow();
  });
});

describe('assertBallotNotStarted', () => {
  it('should throw an error if ballot has already started', () => {
    const pastDate = new Date(Date.now() - 1000 * 60 * 60 * 24);

    expect(() => assertBallotNotStarted({ startDate: pastDate } as CorporateBallotParams)).toThrow(
      'The ballot has already started'
    );
  });

  it('should not throw an error if ballot has not started yet', () => {
    const futureDate = new Date(Date.now() + 1000 * 60 * 60 * 24);

    expect(() =>
      assertBallotNotStarted({ startDate: futureDate } as CorporateBallotParams)
    ).not.toThrow();
  });
});

describe('getCorporateBallotDetailsOrThrow', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    mockContext = dsMockUtils.getContextInstance();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if the ballot does not exist', () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const id = new BigNumber(1);

    const assetToMeshAssetIdSpy = jest.spyOn(utilsConversionModule, 'assetToMeshAssetId');
    const bigNumberToU32Spy = jest.spyOn(utilsConversionModule, 'bigNumberToU32');
    const corporateActionIdentifierToCaIdSpy = jest.spyOn(
      utilsConversionModule,
      'corporateActionIdentifierToCaId'
    );

    assetToMeshAssetIdSpy.mockReturnValue(dsMockUtils.createMockAssetId(assetId));
    bigNumberToU32Spy.mockReturnValue(dsMockUtils.createMockU32(id));
    corporateActionIdentifierToCaIdSpy.mockReturnValue(
      dsMockUtils.createMockCaId({
        assetId: '0x9999',
        localId: new BigNumber(5),
      })
    );

    dsMockUtils.createQueryMock('corporateAction', 'corporateActions', {
      returnValue: dsMockUtils.createMockOption(),
    });

    dsMockUtils.createQueryMock('corporateAction', 'details', {
      returnValue: dsMockUtils.createMockBytes(),
    });

    dsMockUtils.createQueryMock('corporateBallot', 'timeRanges', {
      returnValue: dsMockUtils.createMockOption(),
    });

    dsMockUtils.createQueryMock('corporateBallot', 'metas', {
      returnValue: dsMockUtils.createMockOption(),
    });

    dsMockUtils.createQueryMock('corporateBallot', 'rcv', {
      returnValue: dsMockUtils.createMockBool(),
    });

    const asset = entityMockUtils.getFungibleAssetInstance({ assetId });

    return expect(() => getCorporateBallotDetailsOrThrow(asset, id, mockContext)).rejects.toThrow(
      'The CorporateBallot does not exist'
    );
  });
});

describe('getCorporateActionWithDescription', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    mockContext = dsMockUtils.getContextInstance();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return the corporate action with the description', async () => {
    const asset = entityMockUtils.getFungibleAssetInstance();
    const id = new BigNumber(1);

    const corporateAction = dsMockUtils.createMockCorporateAction();

    const caQueryResult = dsMockUtils.createMockOption(corporateAction);
    const description = dsMockUtils.createMockBytes();

    dsMockUtils.createQueryMock('corporateAction', 'details');
    dsMockUtils.createQueryMock('corporateAction', 'corporateActions');
    dsMockUtils.getQueryMultiMock().mockResolvedValue([caQueryResult, description]);

    const result = await getCorporateActionWithDescription(asset, id, mockContext);

    expect(result.corporateAction).toEqual(corporateAction);
    expect(result.description).toEqual(description);
  });

  it('should throw an error if the corporate action does not exist', () => {
    const asset = entityMockUtils.getFungibleAssetInstance();
    const id = new BigNumber(1);

    const caQueryResult = dsMockUtils.createMockOption();
    const description = dsMockUtils.createMockBytes();

    dsMockUtils.createQueryMock('corporateAction', 'details');
    dsMockUtils.createQueryMock('corporateAction', 'corporateActions');
    dsMockUtils.getQueryMultiMock().mockResolvedValue([caQueryResult, description]);

    return expect(() => getCorporateActionWithDescription(asset, id, mockContext)).rejects.toThrow(
      'The CorporateAction does not exist'
    );
  });
});

describe('assertStatIsSet', () => {
  const expectedError = new PolymeshError({
    code: ErrorCode.UnmetPrerequisite,
    message: 'The appropriate stat type for this restriction is not set',
  });

  it('should throw when no matching stat exists', () => {
    const stats: AssetStat[] = [{ type: StatType.Count }];
    const restriction: TransferRestriction = {
      type: TransferRestrictionType.Percentage,
      value: new BigNumber(10),
    };

    expect(() => assertStatIsSet(stats, restriction)).toThrow(expectedError);
  });

  it('should not throw when a matching scoped stat exists', () => {
    const issuer = entityMockUtils.getIdentityInstance({ did: 'issuerDid' });
    const stats: AssetStat[] = [
      {
        type: StatType.ScopedCount,
        claimIssuer: {
          issuer,
          claimType: ClaimType.Accredited,
        },
      },
    ];
    const restriction: TransferRestriction = {
      type: TransferRestrictionType.ClaimCount,
      value: {
        min: new BigNumber(1),
        claim: { type: ClaimType.Accredited, accredited: true },
        issuer,
      },
    };

    expect(() => assertStatIsSet(stats, restriction)).not.toThrow();
  });

  it('should not throw when a matching Count stat exists', () => {
    const stats: AssetStat[] = [{ type: StatType.Count }];
    const restriction: TransferRestriction = {
      type: TransferRestrictionType.Count,
      value: new BigNumber(10),
    };

    expect(() => assertStatIsSet(stats, restriction)).not.toThrow();
  });

  it('should not throw when a matching ClaimPercentage stat exists', () => {
    const issuer = entityMockUtils.getIdentityInstance({ did: 'issuerDid' });
    const stats: AssetStat[] = [
      {
        type: StatType.ScopedBalance,
        claimIssuer: {
          issuer,
          claimType: ClaimType.Accredited,
        },
      },
    ];
    const restriction: TransferRestriction = {
      type: TransferRestrictionType.ClaimPercentage,
      value: {
        min: new BigNumber(1),
        max: new BigNumber(100),
        claim: { type: ClaimType.Accredited, accredited: true },
        issuer,
      },
    };

    expect(() => assertStatIsSet(stats, restriction)).not.toThrow();
  });

  it('should throw when restriction type is not supported', () => {
    const stats: AssetStat[] = [{ type: StatType.Count }];
    const restriction = {
      type: 'UnsupportedType' as TransferRestrictionType,
      value: new BigNumber(10),
    } as TransferRestriction;

    expect(() => assertStatIsSet(stats, restriction)).toThrow(expectedError);
  });

  it('should throw when ClaimCount stat has wrong type or missing claimIssuer', () => {
    const stats: AssetStat[] = [
      { type: StatType.Count }, // Wrong type
      { type: StatType.ScopedCount }, // Missing claimIssuer
    ];
    const issuer = entityMockUtils.getIdentityInstance({ did: 'issuerDid' });
    const restriction: TransferRestriction = {
      type: TransferRestrictionType.ClaimCount,
      value: {
        min: new BigNumber(1),
        claim: { type: ClaimType.Accredited, accredited: true },
        issuer,
      },
    };

    expect(() => assertStatIsSet(stats, restriction)).toThrow(expectedError);
  });

  it('should throw when ClaimPercentage stat has wrong type or missing claimIssuer', () => {
    const stats: AssetStat[] = [
      { type: StatType.Balance }, // Wrong type
      { type: StatType.ScopedBalance }, // Missing claimIssuer
    ];
    const issuer = entityMockUtils.getIdentityInstance({ did: 'issuerDid' });
    const restriction: TransferRestriction = {
      type: TransferRestrictionType.ClaimPercentage,
      value: {
        min: new BigNumber(1),
        max: new BigNumber(100),
        claim: { type: ClaimType.Accredited, accredited: true },
        issuer,
      },
    };

    expect(() => assertStatIsSet(stats, restriction)).toThrow(expectedError);
  });
});

describe('getAllowedMajors', () => {
  it('should return the allowed majors for a single version range', () => {
    const result = getAllowedMajors('1.0.0', '1.0.0');
    expect(result).toEqual(['1']);
  });

  it('should return the allowed majors for a multi-version range', () => {
    const result = getAllowedMajors('7.0 || 7.1 || 7.2', '7.0.0');
    expect(result).toEqual(['7', '7']);
  });

  it('should handle empty version ranges (resulting in undefined array access)', () => {
    // When split by ||, this creates an empty array [], so versions[versions.length - 1] is undefined
    const result = getAllowedMajors('', '1.0.0');
    expect(result).toEqual(['1']);
  });

  it('should handle version ranges with whitespace', () => {
    const result = getAllowedMajors('  7.0  ||  7.1  ||  7.2  ', '7.0.0');
    expect(result).toEqual(['7', '7']);
  });

  it('should handle version ranges with different major versions', () => {
    const result = getAllowedMajors('7.0 || 8.0', '7.0.0');
    expect(result).toEqual(['7', '8']);
  });

  it('should handle version ranges ending with empty version', () => {
    const result = getAllowedMajors('7.0 || ', '7.0.0');
    expect(result).toEqual(['7']);
  });

  it('should handle version ranges with invalid version format', () => {
    const result = getAllowedMajors('7.0 || invalid', '7.0.0');
    expect(result).toEqual(['7']);
  });
});

describe('requestMulti', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should pass callback through to queryMulti when provided', async () => {
    const unsub = jest.fn();
    jest.spyOn(context.polymeshApi, 'queryMulti').mockImplementation(((
      _queries: unknown,
      cb: (result: unknown) => void
    ) => {
      cb([]);
      return unsub;
    }) as unknown as typeof context.polymeshApi.queryMulti);

    const cb = jest.fn();
    const result = await requestMulti(context, [] as never, cb);

    expect(result).toBe(unsub);
  });
});

describe('xor', () => {
  it('should return true when exactly one argument is true', () => {
    expect(xor(true, false)).toBe(true);
    expect(xor(false, true)).toBe(true);
  });

  it('should return false when both arguments match', () => {
    expect(xor(false, false)).toBe(false);
    expect(xor(true, true)).toBe(false);
  });
});

describe('assembleHolderBalance', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should exclude both locked and frozen tokens from the free balance', () => {
    const asset = new FungibleAsset(
      { assetId: '12341234-1234-1234-1234-123412341234' },
      dsMockUtils.getContextInstance()
    );

    expect(
      assembleHolderBalance(asset, new BigNumber(100), new BigNumber(10), new BigNumber(30))
    ).toEqual({
      asset,
      total: new BigNumber(100),
      locked: new BigNumber(10),
      frozen: new BigNumber(30),
      free: new BigNumber(60),
    });
  });

  it('should not report a negative free balance when more is frozen than is available', () => {
    const asset = new FungibleAsset(
      { assetId: '12341234-1234-1234-1234-123412341234' },
      dsMockUtils.getContextInstance()
    );

    const { free } = assembleHolderBalance(
      asset,
      new BigNumber(100),
      new BigNumber(10),
      new BigNumber(500)
    );

    expect(free).toEqual(new BigNumber(0));
  });
});

describe('balanceEntriesByAssetId', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should index balance entries by Asset ID', () => {
    const rawHolder = dsMockUtils.createMockAccountId('someAccount');
    const entry = (assetId: string, amount: BigNumber): unknown => [
      { args: [rawHolder, dsMockUtils.createMockAssetId(assetId)] },
      dsMockUtils.createMockBalance(amount.shiftedBy(6)),
    ];

    const result = balanceEntriesByAssetId([
      entry('0x11111111111111111111111111111111', new BigNumber(1)),
      entry('0x22222222222222222222222222222222', new BigNumber(2)),
    ] as Parameters<typeof balanceEntriesByAssetId>[0]);

    expect(Object.keys(result)).toHaveLength(2);
    expect(result['11111111-1111-1111-1111-111111111111']).toEqual(new BigNumber(1));
    expect(result['22222222-2222-2222-2222-222222222222']).toEqual(new BigNumber(2));
  });
});

describe('asAsset', () => {
  beforeEach(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return an asset with the same id when passed an existing Asset instance', async () => {
    const context = dsMockUtils.getContextInstance();
    const fungible = entityMockUtils.getFungibleAssetInstance({ assetId: 'same' });
    const result = await asAsset(fungible, context);
    expect(result.id).toEqual(fungible.id);
  });

  it('should resolve to NFT collection, fungible, or throw based on chain existence checks', async () => {
    const context = dsMockUtils.getContextInstance();

    entityMockUtils.configureMocks({
      fungibleAssetOptions: { exists: false },
      nftCollectionOptions: { exists: true },
    });
    const asCollection = await asAsset(
      entityMockUtils.getFungibleAssetInstance({ assetId: 'x' }),
      context
    );
    expect(asCollection).toBeInstanceOf(NftCollection);

    entityMockUtils.configureMocks({
      fungibleAssetOptions: { exists: true },
      nftCollectionOptions: { exists: false },
    });
    const asFungible = await asAsset(
      entityMockUtils.getFungibleAssetInstance({ assetId: 'y' }),
      context
    );
    expect(asFungible).toBeInstanceOf(FungibleAsset);

    entityMockUtils.configureMocks({
      fungibleAssetOptions: { exists: false },
      nftCollectionOptions: { exists: false },
    });
    await expect(
      asAsset(entityMockUtils.getFungibleAssetInstance({ assetId: 'z' }), context)
    ).rejects.toThrow('No asset exists with asset ID: "z"');
  });

  it('should resolve using asAssetId when passed a string UUID asset id', async () => {
    const context = dsMockUtils.getContextInstance();
    const assetUuid = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
    entityMockUtils.configureMocks({
      fungibleAssetOptions: { exists: true },
      nftCollectionOptions: { exists: false },
    });
    const result = await asAsset(assetUuid, context);
    expect(result).toBeInstanceOf(FungibleAsset);
    expect(result.id).toBe(assetUuid);
  });
});

describe('toHumanReadable', () => {
  it('should map primitives, dates, BigNumbers, arrays, entities, and plain objects', () => {
    const identity = entityMockUtils.getIdentityInstance({ did: 'humanDid' });
    jest.spyOn(identity, 'toHuman').mockReturnValue('humanDid');

    const d = new Date('2020-01-01T00:00:00.000Z');
    const nested = {
      n: new BigNumber(2),
      d,
      id: identity,
      arr: [new BigNumber(3)],
      plain: { x: 1 },
    };

    const result = toHumanReadable(nested);
    expect(result).toEqual({
      n: '2',
      d: d.toISOString(),
      id: 'humanDid',
      arr: ['3'],
      plain: { x: 1 },
    });
  });
});

describe('conditionsAreEqual', () => {
  it('should compare IsIdentity and IsExternalAgent condition pairs', () => {
    const a = entityMockUtils.getIdentityInstance({ did: 'same' });
    const b = entityMockUtils.getIdentityInstance({ did: 'same' });
    const c = entityMockUtils.getIdentityInstance({ did: 'other' });

    expect(
      conditionsAreEqual(
        {
          type: ConditionType.IsIdentity,
          identity: a,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        },
        {
          type: ConditionType.IsIdentity,
          identity: b,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        }
      )
    ).toBe(true);

    expect(
      conditionsAreEqual(
        {
          type: ConditionType.IsIdentity,
          identity: a,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        },
        {
          type: ConditionType.IsIdentity,
          identity: c,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        }
      )
    ).toBe(false);

    expect(
      conditionsAreEqual(
        {
          type: ConditionType.IsExternalAgent,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        },
        {
          type: ConditionType.IsExternalAgent,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        }
      )
    ).toBe(true);
  });

  it('should compare single-claim, multi-claim, and trusted issuer trustedFor lists', () => {
    const claim = {
      type: ClaimType.Accredited,
      accredited: true,
      scope: { type: ScopeType.Identity, value: 'x' },
    } as Claim;
    expect(
      conditionsAreEqual(
        {
          type: ConditionType.IsPresent,
          claim,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        },
        {
          type: ConditionType.IsPresent,
          claim,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        }
      )
    ).toBe(true);

    expect(
      conditionsAreEqual(
        {
          type: ConditionType.IsAnyOf,
          claims: [claim],
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        },
        {
          type: ConditionType.IsAnyOf,
          claims: [claim],
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [],
        }
      )
    ).toBe(true);

    const issuerA = entityMockUtils.getIdentityInstance({ did: 'issuer' });
    expect(
      conditionsAreEqual(
        {
          type: ConditionType.IsPresent,
          claim,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [
            { identity: issuerA, trustedFor: [ClaimType.Accredited, ClaimType.Blocked] },
          ],
        },
        {
          type: ConditionType.IsPresent,
          claim,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [
            { identity: issuerA, trustedFor: [ClaimType.Blocked, ClaimType.Accredited] },
          ],
        }
      )
    ).toBe(true);

    expect(
      conditionsAreEqual(
        {
          type: ConditionType.IsPresent,
          claim,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [{ identity: issuerA, trustedFor: null }],
        },
        {
          type: ConditionType.IsPresent,
          claim,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [{ identity: issuerA, trustedFor: [] }],
        }
      )
    ).toBe(true);

    expect(
      conditionsAreEqual(
        {
          type: ConditionType.IsPresent,
          claim,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [{ identity: issuerA, trustedFor: [] }],
        },
        {
          type: ConditionType.IsPresent,
          claim,
          target: ConditionTarget.Sender,
          trustedClaimIssuers: [{ identity: issuerA, trustedFor: null }],
        }
      )
    ).toBe(true);
  });

  it('should default omitted trustedClaimIssuers to empty arrays', () => {
    const claim = {
      type: ClaimType.Accredited,
      accredited: true,
      scope: { type: ScopeType.Identity, value: 'u1' },
    } as Claim;
    const a = {
      type: ConditionType.IsPresent,
      claim,
      target: ConditionTarget.Both,
    } as unknown as Condition;
    const b = {
      type: ConditionType.IsPresent,
      claim,
      target: ConditionTarget.Both,
    } as unknown as Condition;
    expect(conditionsAreEqual(a, b)).toBe(true);
  });

  describe('conditions that differ in one part', () => {
    const claim: Claim = {
      type: ClaimType.Accredited,
      scope: { type: ScopeType.Identity, value: 'someDid' },
    };
    const single: Condition = {
      type: ConditionType.IsPresent,
      claim,
      target: ConditionTarget.Both,
    };
    const multi: Condition = {
      type: ConditionType.IsAnyOf,
      claims: [claim],
      target: ConditionTarget.Both,
    };
    const withoutTarget = { ...single, target: undefined } as unknown as Condition;

    it('should tell apart whether the claims are required or forbidden', () => {
      expect(conditionsAreEqual(single, { ...single, type: ConditionType.IsAbsent })).toBe(false);
      expect(conditionsAreEqual(multi, { ...multi, type: ConditionType.IsNoneOf })).toBe(false);
    });

    it.each([ConditionTarget.Sender, ConditionTarget.Receiver])(
      'should tell a condition on both sides from one on the %s',
      side => {
        expect(conditionsAreEqual(single, { ...single, target: side })).toBe(false);
        expect(conditionsAreEqual({ ...single, target: side }, single)).toBe(false);
      }
    );

    it('should not take a missing target for both sides', () => {
      expect(conditionsAreEqual(withoutTarget, single)).toBe(false);
      expect(conditionsAreEqual(single, withoutTarget)).toBe(false);
    });
  });
});

describe('assembleBatchTransactions', () => {
  it('should flatten transaction argument arrays', () => {
    const transaction = {} as PolymeshTx<[string, number]>;
    const result = assembleBatchTransactions([
      { transaction, argsArray: [['a', 1] as [string, number], ['b', 2] as [string, number]] },
    ]);

    expect(result).toEqual([
      { transaction, args: ['a', 1] },
      { transaction, args: ['b', 2] },
    ]);
  });
});

describe('checkTxType', () => {
  it('should return the same reference with widened args type', () => {
    const tx = { transaction: {} as PolymeshTx<[string]>, args: ['x'] } as TxWithArgs<[string]>;
    expect(checkTxType(tx)).toBe(tx);
  });
});

describe('defusePromise', () => {
  it('should attach a noop catch handler without changing the promise', async () => {
    const p = Promise.resolve(1);
    const catchSpy = jest.spyOn(p, 'catch');
    const out = defusePromise(p);
    expect(out).toBe(p);
    expect(catchSpy).toHaveBeenCalled();
    await expect(p).resolves.toBe(1);
  });
});

describe('optionize edge cases', () => {
  it('should short-circuit on falsy primitive without calling the converter', () => {
    const converter = jest.fn();
    expect(optionize(converter as (x: string) => string)('')).toBe('');
    expect(converter).not.toHaveBeenCalled();
  });
});

describe('assembleAssetQuery', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should map asset details to FungibleAsset or NftCollection based on asset type', () => {
    const context = dsMockUtils.getContextInstance();
    const fungibleDetails = dsMockUtils.createMockOption(
      dsMockUtils.createMockSecurityToken({
        assetType: dsMockUtils.createMockAssetType('EquityCommon'),
      } as unknown as Parameters<typeof dsMockUtils.createMockSecurityToken>[0])
    );
    const nftDetails = dsMockUtils.createMockOption(
      dsMockUtils.createMockSecurityToken({
        assetType: dsMockUtils.createMockAssetType({
          NonFungible: dsMockUtils.createMockNftType('Derivative'),
        } as unknown as Parameters<typeof dsMockUtils.createMockAssetType>[0]),
      } as unknown as Parameters<typeof dsMockUtils.createMockSecurityToken>[0])
    );

    const [f, n] = assembleAssetQuery([fungibleDetails, nftDetails], ['id1', 'id2'], context);

    expect(f).toBeInstanceOf(FungibleAsset);
    expect(n).toBeInstanceOf(NftCollection);
  });
});

describe('getAssetSummaries', () => {
  const ids = [
    '12341234-1234-8234-8234-123412341234',
    '22341234-1234-8234-8234-123412341234',
    '32341234-1234-8234-8234-123412341234',
    '42341234-1234-8234-8234-123412341234',
  ];
  const [fungibleId, customId, collectionId, missingId] = ids as [string, string, string, string];

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should read each kind of data once, and keep the order the Assets were passed in', async () => {
    const context = dsMockUtils.getContextInstance();
    const some = dsMockUtils.createMockOption;
    const token = (
      assetType: Parameters<typeof dsMockUtils.createMockAssetType>[0],
      totalSupply: number
    ): ReturnType<typeof dsMockUtils.createMockSecurityToken> =>
      dsMockUtils.createMockSecurityToken({
        ownerDid: dsMockUtils.createMockIdentityId('someDid'),
        totalSupply: dsMockUtils.createMockBalance(new BigNumber(totalSupply)),
        divisible: dsMockUtils.createMockBool(true),
        assetType: dsMockUtils.createMockAssetType(assetType),
      });
    const customType = { Custom: dsMockUtils.createMockU32(new BigNumber(7)) };

    const assetsMock = dsMockUtils.createQueryMock('asset', 'assets', {
      multi: [
        some(token('EquityCommon', 5000000)),
        some(token(customType, 1000000)),
        some(token({ NonFungible: dsMockUtils.createMockNftType('Derivative') }, 0)),
        some(),
      ],
    });
    dsMockUtils.createQueryMock('asset', 'assetNames', {
      multi: [
        some(dsMockUtils.createMockBytes('Fungible')),
        some(dsMockUtils.createMockBytes('Custom')),
        some(),
        some(),
      ],
    });
    dsMockUtils.createQueryMock('asset', 'assetIdTicker', {
      multi: [some(), some(dsMockUtils.createMockTicker('TICKER')), some(), some()],
    });
    dsMockUtils.createQueryMock('asset', 'frozen', {
      multi: [true, false, false, false].map(dsMockUtils.createMockBool),
    });
    dsMockUtils.createQueryMock('nft', 'nfTsInCollection', {
      multi: [0, 0, 3, 0].map(count => dsMockUtils.createMockU64(new BigNumber(count))),
    });
    const customTypesMock = dsMockUtils.createQueryMock('asset', 'customTypes', {
      multi: [dsMockUtils.createMockBytes('MyType')],
    });
    const tickerMock = dsMockUtils.createQueryMock('asset', 'tickerAssetId', {
      multi: [some(dsMockUtils.createMockAssetId(customId.replace(/-/g, ''))), some()],
    });
    jest.spyOn(utilsConversionModule, 'assetIdToString').mockReturnValue(customId);

    const result = await getAssetSummaries(
      [
        new FungibleAsset({ assetId: fungibleId }, context),
        'TICKER',
        collectionId,
        missingId,
        'NONE',
        customId,
        'TICKER',
      ],
      context
    );

    expect(result.map(summary => summary?.asset.id ?? null)).toEqual([
      fungibleId,
      customId,
      collectionId,
      null,
      null,
      customId,
      customId,
    ]);
    expect(assetsMock.multi).toHaveBeenCalledTimes(1);
    expect(assetsMock.multi.mock.calls[0][0]).toHaveLength(4);
    expect(customTypesMock.multi).toHaveBeenCalledTimes(1);
    expect(tickerMock.multi.mock.calls[0][0]).toHaveLength(2);

    // a mocked type has no flag for the kinds it isn't
    expect(result[0]!.nonFungible).toBeFalsy();
    expect(result[0]).toEqual(
      expect.objectContaining({
        name: 'Fungible',
        ticker: null,
        assetType: 'EquityCommon',
        isDivisible: true,
        isFrozen: true,
        totalSupply: new BigNumber(5),
      })
    );
    expect(result[1]).toEqual(
      expect.objectContaining({ name: 'Custom', ticker: 'TICKER', assetType: 'MyType' })
    );
    expect(result[2]!.asset).toBeInstanceOf(NftCollection);
    expect(result[2]).toEqual(
      expect.objectContaining({
        name: '',
        assetType: 'Derivative',
        nonFungible: true,
        totalSupply: new BigNumber(3),
      })
    );

    jest.restoreAllMocks();
  });

  it('should name no custom type when no Asset has one', async () => {
    const context = dsMockUtils.getContextInstance();
    dsMockUtils.createQueryMock('asset', 'assets', {
      multi: [
        dsMockUtils.createMockOption(
          dsMockUtils.createMockSecurityToken({
            ownerDid: dsMockUtils.createMockIdentityId('someDid'),
            totalSupply: dsMockUtils.createMockBalance(new BigNumber(0)),
            divisible: dsMockUtils.createMockBool(true),
            assetType: dsMockUtils.createMockAssetType('EquityCommon'),
          })
        ),
      ],
    });
    ['assetNames', 'assetIdTicker'].forEach(name =>
      dsMockUtils.createQueryMock('asset', name as 'assetNames', {
        multi: [dsMockUtils.createMockOption()],
      })
    );
    dsMockUtils.createQueryMock('asset', 'frozen', { multi: [dsMockUtils.createMockBool(false)] });
    dsMockUtils.createQueryMock('nft', 'nfTsInCollection', {
      multi: [dsMockUtils.createMockU64(new BigNumber(0))],
    });
    dsMockUtils.createQueryMock('asset', 'tickerAssetId', { multi: [] });
    dsMockUtils.createQueryMock('asset', 'customTypes', { multi: [] });

    const [summary] = await getAssetSummaries([fungibleId], context);

    expect(summary!.assetType).toBe('EquityCommon');
  });

  it('should not read the Assets when there are none to read', async () => {
    const context = dsMockUtils.getContextInstance();
    dsMockUtils.createQueryMock('nft', 'nfTsInCollection');
    const assetsMock = dsMockUtils.createQueryMock('asset', 'assets');
    dsMockUtils.createQueryMock('asset', 'tickerAssetId', {
      multi: [dsMockUtils.createMockOption()],
    });

    expect(await getAssetSummaries([], context)).toEqual([]);
    expect(await getAssetSummaries(['NONE'], context)).toEqual([null]);
    expect(assetsMock.multi).not.toHaveBeenCalled();
  });
});

describe('areSameClaims deprecated middleware types', () => {
  it('should return false for deprecated middleware claim type enums', () => {
    const claim = { type: ClaimType.Accredited, accredited: true } as unknown as Claim;
    const middlewareClaim: MiddlewareClaim = {
      type: ClaimTypeEnum.NoType,
      scope: null,
    } as MiddlewareClaim;

    expect(areSameClaims(claim, middlewareClaim)).toBe(false);
  });
});

describe('getAccount', () => {
  beforeEach(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return Account when the address requires no signatures', async () => {
    const context = dsMockUtils.getContextInstance();
    const address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
    dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
      returnValue: dsMockUtils.createMockU64(new BigNumber(0)),
    });

    const account = await getAccount({ address }, context);
    expect(account).toBeInstanceOf(Account);
  });

  it('should return MultiSig when no signer has accepted yet', async () => {
    const context = dsMockUtils.getContextInstance();
    const address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
    dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
      returnValue: dsMockUtils.createMockU64(new BigNumber(2)),
    });
    dsMockUtils.createQueryMock('multiSig', 'multiSigSigners', { entries: [] });

    const account = await getAccount({ address }, context);
    expect(account).toBeInstanceOf(MultiSig);
  });

  it('should read the chain once for several addresses', async () => {
    const context = dsMockUtils.getContextInstance();
    const addresses = [
      '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY',
      '5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty',
    ];
    const signsRequiredMock = dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
      multi: [0, 2].map(count => dsMockUtils.createMockU64(new BigNumber(count))),
    });

    const accounts = await getAccounts(addresses, context);

    expect(accounts.map(({ address }) => address)).toEqual(addresses);
    expect(accounts[0]).not.toBeInstanceOf(MultiSig);
    expect(accounts[1]).toBeInstanceOf(MultiSig);

    await getAccounts(addresses, context);
    expect(signsRequiredMock.multi).toHaveBeenCalledTimes(1);
  });
});

describe('prepareStorageForCustomType', () => {
  beforeEach(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return null for known string types', async () => {
    const context = dsMockUtils.getContextInstance();
    const result = await prepareStorageForCustomType(
      'EquityCommon',
      ['EquityCommon'],
      context,
      'm'
    );
    expect(result).toBeNull();
  });

  it('should return created custom type data when inverse lookup is empty', async () => {
    const context = dsMockUtils.getContextInstance();
    dsMockUtils
      .createQueryMock('asset', 'customTypesInverse')
      .mockResolvedValue(dsMockUtils.createMockOption(null));
    dsMockUtils
      .createQueryMock('asset', 'customTypeIdSequence')
      .mockResolvedValue(dsMockUtils.createMockU32(new BigNumber(3)));

    const created = await prepareStorageForCustomType('BrandNew', [], context, 'm');
    expect(created?.isAlreadyCreated).toBe(false);
  });

  it('should return existing custom type data when inverse lookup finds an id', async () => {
    const context = dsMockUtils.getContextInstance();
    dsMockUtils
      .createQueryMock('asset', 'customTypesInverse')
      .mockResolvedValue(dsMockUtils.createMockOption(dsMockUtils.createMockU32(new BigNumber(9))));

    const existing = await prepareStorageForCustomType('Exists', [], context, 'm');
    expect(existing?.isAlreadyCreated).toBe(true);
  });

  it('should return data for BigNumber custom type id when storage is non-empty', async () => {
    const context = dsMockUtils.getContextInstance();
    const customTypesMock = dsMockUtils.createQueryMock('asset', 'customTypes');
    customTypesMock.mockResolvedValue({
      isEmpty: false,
      unwrap: () => dsMockUtils.createMockBytes('value'),
    });

    const fromBn = await prepareStorageForCustomType(new BigNumber(5), [], context, 'testMethod');
    expect(fromBn?.isAlreadyCreated).toBe(true);
  });

  it('should throw when BigNumber id maps to empty custom type storage', async () => {
    const context = dsMockUtils.getContextInstance();
    dsMockUtils.createQueryMock('asset', 'customTypes').mockResolvedValue({
      isEmpty: true,
    });

    await expect(
      prepareStorageForCustomType(new BigNumber(1), [], context, 'registerMetadata')
    ).rejects.toThrow(
      'registerMetadata was given a custom type ID that does not have an corresponding value'
    );
  });
});

describe('isMiddlewareV6Extrinsic', () => {
  it('should detect legacy pallet-based permission entries', () => {
    expect(isMiddlewareV6Extrinsic({ whole: true } as unknown as MiddlewarePermissions)).toBe(
      false
    );
    expect(isMiddlewareV6Extrinsic({})).toBe(false);
    expect(
      isMiddlewareV6Extrinsic({
        a: { palletName: 'P', dispatchableNames: {} },
      } as unknown as MiddlewarePermissions)
    ).toBe(true);
    expect(
      isMiddlewareV6Extrinsic({
        x: [{ notPallet: true }],
      } as unknown as MiddlewarePermissions)
    ).toBe(false);
  });
});

describe('calculateRawStakingPayee', () => {
  beforeEach(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should accept a payee with no Identity', () => {
    const context = dsMockUtils.getContextInstance();
    const raw = dsMockUtils.createMockRewardDestination('None');
    const payee = entityMockUtils.getAccountInstance({ getIdentity: null, isEqual: false });
    const stash = entityMockUtils.getAccountInstance({ isEqual: false });
    const stakingSpy = jest
      .spyOn(utilsConversionModule, 'stakingRewardDestinationToRaw')
      .mockReturnValue(raw);

    expect(calculateRawStakingPayee(payee, stash, false, context)).toBe(raw);
    expect(stakingSpy).toHaveBeenCalledWith({ account: payee }, context);
    expect(payee.getIdentity).not.toHaveBeenCalled();
  });

  it('should throw when autoStake is true but stash is not the payee', () => {
    const context = dsMockUtils.getContextInstance();
    const payee = entityMockUtils.getAccountInstance({});
    const stash = entityMockUtils.getAccountInstance({});
    payee.isEqual = jest.fn().mockReturnValue(false);

    expect(() => calculateRawStakingPayee(payee, stash, true, context)).toThrow(
      'autoStake requires the stash to be the payee'
    );
  });

  it('should map staking reward destinations for each branch', () => {
    const context = dsMockUtils.getContextInstance();
    const payee = entityMockUtils.getAccountInstance({});
    const stash = entityMockUtils.getAccountInstance({});
    const raw = {} as unknown as import('@polkadot/types/interfaces').RewardDestination;
    const stakingSpy = jest
      .spyOn(utilsConversionModule, 'stakingRewardDestinationToRaw')
      .mockReturnValue(raw);

    payee.isEqual = jest.fn().mockImplementation((other: Account) => other === stash);
    calculateRawStakingPayee(payee, stash, true, context);
    expect(stakingSpy).toHaveBeenCalledWith({ staked: true }, context);

    calculateRawStakingPayee(payee, stash, false, context);
    expect(stakingSpy).toHaveBeenCalledWith({ stash: true }, context);

    payee.isEqual = jest.fn().mockReturnValue(false);
    calculateRawStakingPayee(payee, stash, false, context);
    expect(stakingSpy).toHaveBeenCalledWith({ account: payee }, context);
  });
});

describe('getCorporateBallotDetailsOrNull', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return null when ballot metas are empty', async () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const id = new BigNumber(1);
    const asset = entityMockUtils.getFungibleAssetInstance({ assetId });

    jest
      .spyOn(utilsConversionModule, 'assetToMeshAssetId')
      .mockReturnValue(dsMockUtils.createMockAssetId(assetId));
    jest
      .spyOn(utilsConversionModule, 'bigNumberToU32')
      .mockReturnValue(dsMockUtils.createMockU32(id));
    jest
      .spyOn(utilsConversionModule, 'corporateActionIdentifierToCaId')
      .mockReturnValue(dsMockUtils.createMockCaId({ assetId: '0x1', localId: id }));

    dsMockUtils.createQueryMock('corporateBallot', 'metas', {
      returnValue: dsMockUtils.createMockOption(),
    });

    const result = await getCorporateBallotDetailsOrNull(asset, id, mockContext);
    expect(result).toBeNull();
  });

  it('should return ballot details when metas exist', async () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const id = new BigNumber(1);
    const asset = entityMockUtils.getFungibleAssetInstance({ assetId });

    jest
      .spyOn(utilsConversionModule, 'assetToMeshAssetId')
      .mockReturnValue(dsMockUtils.createMockAssetId(assetId));
    jest
      .spyOn(utilsConversionModule, 'bigNumberToU32')
      .mockReturnValue(dsMockUtils.createMockU32(id));
    jest
      .spyOn(utilsConversionModule, 'corporateActionIdentifierToCaId')
      .mockReturnValue(dsMockUtils.createMockCaId({ assetId: '0x1', localId: id }));

    const rawMeta = dsMockUtils.createMockCorporateBallotMeta({ title: 'Ballot' });
    dsMockUtils.createQueryMock('corporateBallot', 'metas', {
      returnValue: dsMockUtils.createMockOption(rawMeta),
    });

    const start = dsMockUtils.createMockMoment(new BigNumber(1));
    const end = dsMockUtils.createMockMoment(new BigNumber(2));
    const timeRange = dsMockUtils.createMockCodec(
      {
        unwrap: () => ({ start, end }),
      },
      false
    );

    getQueryMultiMock().mockResolvedValue([dsMockUtils.createMockBool(false), timeRange]);

    jest
      .spyOn(utilsConversionModule, 'meshCorporateBallotMetaToCorporateBallotMeta')
      .mockReturnValue({
        title: 't',
        motions: [],
      });
    jest
      .spyOn(utilsConversionModule, 'momentToDate')
      .mockImplementation(m => new Date((m as Moment).toNumber()));
    jest.spyOn(utilsConversionModule, 'boolToBoolean').mockReturnValue(true);

    const result = await getCorporateBallotDetailsOrNull(asset, id, mockContext);

    expect(result).toMatchObject({
      meta: { title: 't' },
      rcv: true,
    });
    expect(result?.startDate).toBeInstanceOf(Date);
    expect(result?.endDate).toBeInstanceOf(Date);
  });
});

describe('getCorporateBallotDetailsOrThrow success', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return ballot details when the ballot exists', async () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const id = new BigNumber(1);
    const asset = entityMockUtils.getFungibleAssetInstance({ assetId });

    jest
      .spyOn(utilsConversionModule, 'assetToMeshAssetId')
      .mockReturnValue(dsMockUtils.createMockAssetId(assetId));
    jest
      .spyOn(utilsConversionModule, 'bigNumberToU32')
      .mockReturnValue(dsMockUtils.createMockU32(id));
    jest
      .spyOn(utilsConversionModule, 'corporateActionIdentifierToCaId')
      .mockReturnValue(dsMockUtils.createMockCaId({ assetId: '0x1', localId: id }));

    const rawMeta = dsMockUtils.createMockCorporateBallotMeta({ title: 'Ballot' });
    dsMockUtils.createQueryMock('corporateBallot', 'metas', {
      returnValue: dsMockUtils.createMockOption(rawMeta),
    });

    const start = dsMockUtils.createMockMoment(new BigNumber(1));
    const end = dsMockUtils.createMockMoment(new BigNumber(2));
    const timeRange = dsMockUtils.createMockCodec(
      {
        unwrap: () => ({ start, end }),
      },
      false
    );

    getQueryMultiMock().mockResolvedValue([dsMockUtils.createMockBool(false), timeRange]);

    jest
      .spyOn(utilsConversionModule, 'meshCorporateBallotMetaToCorporateBallotMeta')
      .mockReturnValue({
        title: 't',
        motions: [],
      });
    jest
      .spyOn(utilsConversionModule, 'momentToDate')
      .mockImplementation(m => new Date((m as Moment).toNumber()));
    jest.spyOn(utilsConversionModule, 'boolToBoolean').mockReturnValue(false);

    const result = await getCorporateBallotDetailsOrThrow(asset, id, mockContext);

    expect(result.meta).toEqual({ title: 't', motions: [] });
    expect(result.rcv).toBe(false);
  });
});

describe('getSlotAtBlock', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  /**
   * A header carrying one pre-runtime digest, stamped with `engineId` and holding `payload`
   */
  const mockHeaderWith = (logs: DigestItem[]): void => {
    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockHash('0xabc'),
    });
    dsMockUtils.createRpcMock('chain', 'getHeader', {
      returnValue: dsMockUtils.createMockHeader({
        parentHash: dsMockUtils.createMockHash(),
        number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(13000))),
        stateRoot: dsMockUtils.createMockHash(),
        extrinsicsRoot: dsMockUtils.createMockHash(),
        digest: { logs },
      }),
    });
  };

  const babeLog = (payload: Bytes): DigestItem =>
    dsMockUtils.createMockDigestItem({
      PreRuntime: dsMockUtils.createMockTupleCodec([
        dsMockUtils.createMockU8aFixed('BABE'),
        payload,
      ]),
    });

  it('should return the slot named by the BABE pre-runtime digest', async () => {
    const payload = dsMockUtils.createMockBytes('0x01');
    mockHeaderWith([babeLog(payload)]);

    when(mockContext.createType)
      .calledWith('SpConsensusBabeDigestsPreDigest', payload)
      .mockReturnValue(
        dsMockUtils.createMockBabePreDigest({
          Primary: {
            authorityIndex: dsMockUtils.createMockU32(new BigNumber(3)),
            slot: dsMockUtils.createMockU64(new BigNumber(41_000)),
          },
        })
      );

    const result = await getSlotAtBlock(mockContext, new BigNumber(13000));

    expect(result).toEqual(new BigNumber(41_000));
  });

  it('should read the slot from a secondary VRF claim as readily as a primary one', async () => {
    const payload = dsMockUtils.createMockBytes('0x02');
    mockHeaderWith([babeLog(payload)]);

    when(mockContext.createType)
      .calledWith('SpConsensusBabeDigestsPreDigest', payload)
      .mockReturnValue(
        dsMockUtils.createMockBabePreDigest({
          SecondaryVRF: {
            authorityIndex: dsMockUtils.createMockU32(new BigNumber(1)),
            slot: dsMockUtils.createMockU64(new BigNumber(41_001)),
          },
        })
      );

    const result = await getSlotAtBlock(mockContext, new BigNumber(13000));

    expect(result).toEqual(new BigNumber(41_001));
  });

  it('should throw where the header carries no pre-runtime digest', () => {
    mockHeaderWith([dsMockUtils.createMockDigestItem('RuntimeEnvironmentUpdated')]);

    return expect(getSlotAtBlock(mockContext, new BigNumber(13000))).rejects.toThrow(
      'The block header carries no consensus pre-runtime digest'
    );
  });

  it('should throw where the block was authored by another consensus engine', () => {
    mockHeaderWith([
      dsMockUtils.createMockDigestItem({
        PreRuntime: dsMockUtils.createMockTupleCodec([
          dsMockUtils.createMockU8aFixed('aura'),
          dsMockUtils.createMockBytes('0x03'),
        ]),
      }),
    ]);

    return expect(getSlotAtBlock(mockContext, new BigNumber(13000))).rejects.toThrow(
      'The block was not authored by BABE, so it names no slot'
    );
  });
});

describe('groupHeldNfts', () => {
  const holder = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
  const assetIds = ['11111111-1111-8111-8111-111111111111', '22222222-2222-8222-8222-222222222222'];
  let context: Context;

  const toHeld = (
    index: number,
    id: number,
    isLocked: boolean
  ): { nft: Nft; isLocked: boolean } => ({
    nft: new Nft({ assetId: assetIds[index]!, id: new BigNumber(id) }, context),
    isLocked,
  });
  const toIds = (nfts: Nft[]): number[] => nfts.map(({ id }) => id.toNumber());

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should leave frozen NFTs out of the free ones, and list one that is locked too in both', async () => {
    const frozenNftMock = dsMockUtils.createQueryMock('nft', 'frozenNFT', {
      multi: [false, true, true, false].map(isFrozen => dsMockUtils.createMockBool(isFrozen)),
    });

    const result = await groupHeldNfts(
      holder,
      [toHeld(0, 1, false), toHeld(0, 2, false), toHeld(1, 3, true), toHeld(1, 4, true)],
      context
    );

    expect(
      result.map(({ collection, free, locked, frozen, total }) => ({
        id: collection.id,
        free: toIds(free),
        locked: toIds(locked),
        frozen: toIds(frozen),
        total: total.toNumber(),
      }))
    ).toEqual([
      { id: assetIds[0], free: [1], locked: [], frozen: [2], total: 2 },
      { id: assetIds[1], free: [], locked: [3, 4], frozen: [3], total: 2 },
    ]);
    expect(frozenNftMock.multi).toHaveBeenCalledTimes(1);
  });

  it('should report nothing frozen on a chain that cannot freeze NFTs', async () => {
    dsMockUtils.createQueryMock('nft', 'nftHolder');

    const [group] = await groupHeldNfts(holder, [toHeld(0, 1, false)], context);

    expect(toIds(group!.free)).toEqual([1]);
    expect(group!.frozen).toEqual([]);
  });
});
