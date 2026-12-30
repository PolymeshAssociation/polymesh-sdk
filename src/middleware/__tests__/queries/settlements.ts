import BigNumber from 'bignumber.js';
import { print } from 'graphql';
import { when } from 'jest-when';

import { Context } from '~/internal';
import {
  buildHistoricalInstructionsQueryFilter,
  historicalInstructionsQuery,
  instructionAffirmationsQuery,
  instructionEventsQuery,
  instructionsQuery,
  legsQuery,
  withAllLegsAndAffirmations,
} from '~/middleware/queries/settlements';
import {
  InstructionAffirmationsOrderBy,
  InstructionEventEnum,
  InstructionEventsOrderBy,
  InstructionsOrderBy,
  InstructionStatusEnum,
  LegTypeEnum,
} from '~/middleware/types';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { InstructionReadiness } from '~/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

describe('instructionsQuery', () => {
  it('should pass the variables to the grapqhl query, with ids padded as the middleware stores them', () => {
    let result = instructionsQuery({
      status: InstructionStatusEnum.Executed,
      id: new BigNumber(1),
    });

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      status: InstructionStatusEnum.Executed,
      id: '0000000001',
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });

    result = instructionsQuery({ venueId: new BigNumber(12) }, new BigNumber(10), new BigNumber(2));

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      venueId: '0000000012',
      size: 10,
      start: 2,
    });
  });

  it("should list an instruction's legs in leg index order", () => {
    // a leg's id is `<instruction>/<leg index>` unpadded, so id order puts leg 10 before leg 2
    const printed = print(instructionsQuery({ id: new BigNumber(1) }).query);

    expect(printed).toContain('legs(orderBy: [LEG_INDEX_ASC])');
  });

  it('should read the affirmations and the failure reason of each instruction', () => {
    const printed = print(instructionsQuery({ id: new BigNumber(1) }).query);

    expect(printed).toContain('affirmations(orderBy: [ID_ASC])');
    expect(printed).toContain('failureReason');
  });
});

describe('instructionAffirmationsQuery', () => {
  it('should pad the instruction id, and keep the other filters', () => {
    const result = instructionAffirmationsQuery(
      { instructionId: new BigNumber(1590), isMediator: false },
      new BigNumber(5),
      new BigNumber(1)
    );

    expect(result.variables).toEqual({
      instructionId: '0000001590',
      isMediator: false,
      size: 5,
      start: 1,
    });
    expect(print(result.query)).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');
  });
});

describe('legsQuery', () => {
  it('should pad only the id keys, and leave another number in the filters as it is', () => {
    const legIndex = new BigNumber(2);
    const result = legsQuery({
      instructionId: new BigNumber(3),
      legIndex: legIndex as unknown as number,
    });

    expect(result.variables).toMatchObject({ instructionId: '0000000003', legIndex });
  });

  it('should pad the instruction id, and keep the leg filters as they are', () => {
    const result = legsQuery({
      instructionId: new BigNumber(3),
      legType: LegTypeEnum.OffChain,
      legIndex: 2,
    });

    expect(result.variables).toEqual({
      instructionId: '0000000003',
      legType: LegTypeEnum.OffChain,
      legIndex: 2,
    });
  });
});

describe('buildHistoricalInstructionsQueryFilter', () => {
  let context: Context;
  let getAssetIdForMiddlewareSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    getAssetIdForMiddlewareSpy = jest
      .spyOn(utilsInternalModule, 'getAssetIdForMiddleware')
      .mockImplementation((a): Promise<string> => {
        return Promise.resolve(typeof a === 'string' ? a : a.id);
      });
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should give the identity and the party a clause each, since a filter names a field once', async () => {
    const result = await buildHistoricalInstructionsQueryFilter(
      { identity: 'someDid', party: 'otherDid' },
      context
    );

    expect(result.filter).toBe(
      'filter: { and: [{ parties: { some: { identityId: { equalTo: $identity } } } }, { parties: { some: { identityId: { equalTo: $party } } } }] }'
    );
    expect(result.variables).toMatchObject({ identity: 'someDid', party: 'otherDid' });
  });

  it('should match a sending and a receiving holder on the same leg', async () => {
    const senderHolder = { identity: 'someDid', id: new BigNumber(2) };
    const receiverHolder = 'someAddress';
    const toMiddlewareHolderSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToMiddlewareHolder'
    );
    when(toMiddlewareHolderSpy)
      .calledWith(senderHolder, context)
      .mockReturnValue({ portfolioId: 'someDid/2' });
    when(toMiddlewareHolderSpy)
      .calledWith(receiverHolder, context)
      .mockReturnValue({ accountId: 'someAddress' });

    const result = await buildHistoricalInstructionsQueryFilter(
      { sender: 'someDid', senderHolder, receiverHolder },
      context
    );

    expect(result.filter).toBe(
      'filter: { legs: { some: { fromId: { equalTo: $sender }, fromPortfolioId: { equalTo: $senderHolder }, toAccountId: { equalTo: $receiverHolder } } } }'
    );
    expect(result.args).toContain('$senderHolder: String!');
    expect(result.args).toContain('$receiverHolder: String!');
    expect(result.variables).toMatchObject({
      sender: 'someDid',
      senderHolder: 'someDid/2',
      receiverHolder: 'someAddress',
    });

    toMiddlewareHolderSpy.mockRestore();
  });

  it('should match a sending Account and a receiving portfolio', async () => {
    const toMiddlewareHolderSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToMiddlewareHolder'
    );
    when(toMiddlewareHolderSpy)
      .calledWith('someAddress', context)
      .mockReturnValue({ accountId: 'someAddress' });
    when(toMiddlewareHolderSpy)
      .calledWith('otherDid', context)
      .mockReturnValue({ portfolioId: 'otherDid/0' });

    const result = await buildHistoricalInstructionsQueryFilter(
      { senderHolder: 'someAddress', receiverHolder: 'otherDid' },
      context
    );

    expect(result.filter).toBe(
      'filter: { legs: { some: { fromAccountId: { equalTo: $senderHolder }, toPortfolioId: { equalTo: $receiverHolder } } } }'
    );
    expect(result.variables).toMatchObject({
      senderHolder: 'someAddress',
      receiverHolder: 'otherDid/0',
    });

    toMiddlewareHolderSpy.mockRestore();
  });

  it('should create the correct graphql filter with identity', async () => {
    const result = await buildHistoricalInstructionsQueryFilter({ identity: 'someDid' }, context);

    expect(result.args).toBe('($start: Int,$size: Int,$identity: String!)');
    expect(result.filter).toBe(
      'filter: { parties: { some: { identityId: { equalTo: $identity } } } }'
    );
  });

  it('should create the correct graphql filter with identity as Identity object', async () => {
    const did = 'someDid';
    const mockIdentity = entityMockUtils.getIdentityInstance({ did });
    const result = await buildHistoricalInstructionsQueryFilter(
      { identity: mockIdentity },
      context
    );

    expect(result.args).toBe('($start: Int,$size: Int,$identity: String!)');
    expect(result.filter).toBe(
      'filter: { parties: { some: { identityId: { equalTo: $identity } } } }'
    );
    expect(result.variables.identity).toBe(did);
  });

  it('should create the correct graphql filter with status', async () => {
    const result = await buildHistoricalInstructionsQueryFilter(
      { status: InstructionStatusEnum.Executed },
      context
    );

    expect(result.args).toBe('($start: Int,$size: Int,$status: InstructionStatusEnum!)');
    expect(result.filter).toBe('filter: { status: { equalTo: $status } }');
  });

  it('should match any of several statuses', async () => {
    const status = [InstructionStatusEnum.Failed, InstructionStatusEnum.Locked];
    const result = await buildHistoricalInstructionsQueryFilter({ status }, context);

    expect(result.args).toBe('($start: Int,$size: Int,$status: [InstructionStatusEnum!]!)');
    expect(result.filter).toBe('filter: { status: { in: $status } }');
    expect(result.variables.status).toEqual(status);
  });

  it('should find what an Identity still has to affirm, as custodian or as owner, only while it can be affirmed', async () => {
    const result = await buildHistoricalInstructionsQueryFilter(
      { pendingParty: 'someDid' },
      context
    );

    expect(result.args).toBe('($start: Int,$size: Int,$pendingParty: String!)');
    // a rejected instruction keeps its pending affirmations in the middleware, and so does one that
    //   failed at its end block, which can only be rejected
    expect(result.filter).toBe(
      'filter: { and: [{ or: [{ status: { in: [Created, Locked] } }, { status: { equalTo: Failed }, type: { notEqualTo: SettleOnBlock } }] }, { affirmations: { some: { isMediator: { equalTo: false }, status: { equalTo: Pending }, or: [{ portfolio: { custodianId: { equalTo: $pendingParty } } }, { identityId: { equalTo: $pendingParty }, not: { portfolio: { custodianId: { isNull: false } } } }] } } }] }'
    );
    expect(result.variables).toMatchObject({ pendingParty: 'someDid' });
  });

  it('should find what a holder, or any of several, still has to affirm', async () => {
    const toMiddlewareHolderSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToMiddlewareHolder'
    );
    when(toMiddlewareHolderSpy)
      .calledWith('someAddress', context)
      .mockReturnValue({ accountId: 'someAddress' });
    when(toMiddlewareHolderSpy)
      .calledWith('otherDid', context)
      .mockReturnValue({ portfolioId: 'otherDid/0' });

    const expectedFilter =
      'filter: { and: [{ or: [{ status: { in: [Created, Locked] } }, { status: { equalTo: Failed }, type: { notEqualTo: SettleOnBlock } }] }, { affirmations: { some: { isMediator: { equalTo: false }, status: { equalTo: Pending }, or: [{ portfolioId: { in: $pendingPortfolios } }, { accountId: { in: $pendingAccounts } }] } } }] }';

    let result = await buildHistoricalInstructionsQueryFilter(
      { pendingHolder: ['someAddress', 'otherDid'] },
      context
    );

    expect(result.args).toBe(
      '($start: Int,$size: Int,$pendingPortfolios: [String!]!,$pendingAccounts: [String!]!)'
    );
    expect(result.filter).toBe(expectedFilter);
    expect(result.variables).toMatchObject({
      pendingPortfolios: ['otherDid/0'],
      pendingAccounts: ['someAddress'],
    });

    result = await buildHistoricalInstructionsQueryFilter(
      { pendingHolder: 'someAddress' },
      context
    );

    expect(result.filter).toBe(expectedFilter);
    expect(result.variables).toMatchObject({
      pendingPortfolios: [],
      pendingAccounts: ['someAddress'],
    });

    toMiddlewareHolderSpy.mockRestore();
  });

  describe('filters that depend on the time', () => {
    const now = new Date('2026-01-01T12:00:00.000Z');

    beforeEach(() => {
      // the clock of this computer is a day ahead of the chain's
      jest.useFakeTimers({ now: now.getTime() + 24 * 60 * 60 * 1000 });
      dsMockUtils.createQueryMock('timestamp', 'now', {
        returnValue: dsMockUtils.createMockMoment(new BigNumber(now.getTime())),
      });
      dsMockUtils.setConstMock('settlement', 'maximumLockPeriod', {
        returnValue: dsMockUtils.createMockU64(new BigNumber(60 * 60 * 1000)),
      });
      dsMockUtils.setConstMock('settlement', 'relockCooldown', {
        returnValue: dsMockUtils.createMockU64(new BigNumber(10 * 60 * 1000)),
      });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const allAffirmed =
      '{ affirmations: { none: { or: [{ status: { equalTo: Pending } }, { isMediator: { equalTo: true }, expiry: { lessThanOrEqualTo: $now } }] } } }, { legs: { none: { legType: { equalTo: OffChain }, offChainReceiptsExist: false } } }';

    it('should count a mediator whose affirmation has expired as still owing it', async () => {
      const result = await buildHistoricalInstructionsQueryFilter(
        { pendingMediator: 'someDid' },
        context
      );

      expect(result.args).toBe(
        '($start: Int,$size: Int,$pendingMediator: String!,$now: Datetime!)'
      );
      expect(result.filter).toBe(
        'filter: { and: [{ or: [{ status: { in: [Created, Locked] } }, { status: { equalTo: Failed }, type: { notEqualTo: SettleOnBlock } }] }, { affirmations: { some: { isMediator: { equalTo: true }, identityId: { equalTo: $pendingMediator }, or: [{ status: { equalTo: Pending } }, { expiry: { lessThanOrEqualTo: $now } }] } } }] }'
      );
      expect(result.variables).toMatchObject({
        pendingMediator: 'someDid',
        now: '2026-01-01T12:00:00.000',
      });
    });

    it('should find the instructions that can be executed', async () => {
      const result = await buildHistoricalInstructionsQueryFilter(
        { readyFor: InstructionReadiness.Execution },
        context
      );

      expect(result.args).toBe(
        '($start: Int,$size: Int,$now: Datetime!,$latestBlock: BigFloat!,$lockedAfter: Datetime!)'
      );
      expect(result.filter).toBe(
        `filter: { and: [{ or: [{ and: [{ or: [{ status: { equalTo: Failed } }, { status: { equalTo: Created }, type: { equalTo: SettleManual }, endAfterBlock: { lessThanOrEqualTo: $latestBlock } }] }, ${allAffirmed}] }, { status: { equalTo: Locked }, updatedEvent: { block: { datetime: { greaterThan: $lockedAfter } } } }] }] }`
      );
      expect(result.variables).toMatchObject({
        now: '2026-01-01T12:00:00.000',
        latestBlock: '100',
        lockedAfter: '2026-01-01T11:00:00.000',
      });
    });

    it('should find the instructions that can be locked', async () => {
      const result = await buildHistoricalInstructionsQueryFilter(
        { readyFor: InstructionReadiness.Lock },
        context
      );

      expect(result.args).toBe(
        '($start: Int,$size: Int,$now: Datetime!,$unlockedAfter: Datetime!,$lockedBefore: Datetime!)'
      );
      expect(result.filter).toBe(
        `filter: { and: [{ type: { equalTo: SettleAfterLock } }, { or: [{ status: { in: [Created, Failed] }, events: { none: { event: { equalTo: InstructionUnlocked }, createdEvent: { block: { datetime: { greaterThan: $unlockedAfter } } } } } }, { status: { equalTo: Locked }, updatedEvent: { block: { datetime: { lessThanOrEqualTo: $lockedBefore } } } }] }, ${allAffirmed}] }`
      );
      expect(result.variables).toMatchObject({
        now: '2026-01-01T12:00:00.000',
        unlockedAfter: '2026-01-01T11:50:00.000',
        lockedBefore: '2026-01-01T10:50:00.000',
      });
    });

    it('should only read the time of the chain for the filters that need it', async () => {
      const nowMock = dsMockUtils.createQueryMock('timestamp', 'now', {
        returnValue: dsMockUtils.createMockMoment(new BigNumber(now.getTime())),
      });
      nowMock.mockClear();

      await buildHistoricalInstructionsQueryFilter({ pendingParty: 'someDid' }, context);
      expect(nowMock).not.toHaveBeenCalled();

      await buildHistoricalInstructionsQueryFilter(
        { pendingMediator: 'someDid', readyFor: InstructionReadiness.Lock },
        context
      );
      expect(nowMock).toHaveBeenCalledTimes(1);
    });

    it('should declare what two filters share only once', async () => {
      const { args } = await buildHistoricalInstructionsQueryFilter(
        { pendingMediator: 'someDid', readyFor: InstructionReadiness.Lock },
        context
      );

      expect(args.match(/\$now:/g)).toHaveLength(1);
    });
  });

  it('should create the correct graphql filter with mediator', async () => {
    const result = await buildHistoricalInstructionsQueryFilter(
      { mediator: 'someMediator' },
      context
    );

    expect(result.args).toBe('($start: Int,$size: Int,$mediator: String!)');
    expect(result.filter).toBe('filter: { mediators: { containsKey: $mediator } }');
  });

  it('should create the correct graphql filter with party', async () => {
    const result = await buildHistoricalInstructionsQueryFilter({ party: 'someParty' }, context);

    expect(result.args).toBe('($start: Int,$size: Int,$party: String!)');
    expect(result.filter).toBe(
      'filter: { parties: { some: { identityId: { equalTo: $party } } } }'
    );
  });

  it('should create the correct graphql filter with assetId', async () => {
    const result = await buildHistoricalInstructionsQueryFilter({ asset: 'TICKER' }, context);

    expect(result.args).toBe('($start: Int,$size: Int,$asset: String!)');
    expect(result.filter).toBe('filter: { legs: { some: { assetId: { equalTo: $asset } } } }');
  });

  it("should filter by the asset in the middleware's hex form, given an Asset object", async () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const mockAsset = entityMockUtils.getFungibleAssetInstance({ assetId });
    when(getAssetIdForMiddlewareSpy)
      .calledWith(mockAsset, context)
      .mockResolvedValue('0x12341234123412341234123412341234');

    const result = await buildHistoricalInstructionsQueryFilter({ asset: mockAsset }, context);

    expect(result.args).toBe('($start: Int,$size: Int,$asset: String!)');
    expect(result.filter).toBe('filter: { legs: { some: { assetId: { equalTo: $asset } } } }');
    // the middleware stores a leg's asset id as hex, not as the SDK's UUID
    expect(result.variables.asset).toBe('0x12341234123412341234123412341234');
  });

  it('should create the correct graphql filter with sender', async () => {
    const result = await buildHistoricalInstructionsQueryFilter({ sender: 'someSender' }, context);

    expect(result.args).toBe('($start: Int,$size: Int,$sender: String!)');
    expect(result.filter).toBe('filter: { legs: { some: { fromId: { equalTo: $sender } } } }');
  });

  it('should create the correct graphql filter with receiver', async () => {
    const result = await buildHistoricalInstructionsQueryFilter(
      { receiver: 'someReceiver' },
      context
    );

    expect(result.args).toBe('($start: Int,$size: Int,$receiver: String!)');
    expect(result.filter).toBe('filter: { legs: { some: { toId: { equalTo: $receiver } } } }');
  });

  it('should create the correct graphql filter with multiple parameters', async () => {
    const result = await buildHistoricalInstructionsQueryFilter(
      {
        identity: 'someDid',
        status: InstructionStatusEnum.Executed,
        asset: 'TICKER',
        sender: 'someSender',
      },
      context
    );

    expect(result.args).toBe(
      '($start: Int,$size: Int,$identity: String!,$status: InstructionStatusEnum!,$asset: String!,$sender: String!)'
    );
    expect(result.filter).toBe(
      'filter: { status: { equalTo: $status }, legs: { some: { assetId: { equalTo: $asset }, fromId: { equalTo: $sender } } }, parties: { some: { identityId: { equalTo: $identity } } } }'
    );
  });

  it('should return empty filter with default pagination when no parameters are provided', async () => {
    const result = await buildHistoricalInstructionsQueryFilter({}, context);

    expect(result.args).toBe('($start: Int,$size: Int)');
    expect(result.filter).toBe('');
    expect(result.variables.size).toBe(DEFAULT_GQL_PAGE_SIZE);
    expect(result.variables.start).toBe(0);
  });
});

describe('historicalInstructionsQuery', () => {
  let context: Context;

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  it('should pass the variables to the grapqhl query', async () => {
    const result = await historicalInstructionsQuery(
      {
        identity: 'someDid',
        size: new BigNumber(10),
        start: new BigNumber(2),
      },
      context
    );
    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      identity: 'someDid',
      size: 10,
      start: 2,
    });
  });

  it('should order newest first by default, and as given otherwise', async () => {
    let result = await historicalInstructionsQuery({}, context);

    expect(print(result.query)).toContain('orderBy: [CREATED_EVENT_ID_DESC]');

    result = await historicalInstructionsQuery({}, context, InstructionsOrderBy.CreatedEventIdAsc);

    expect(print(result.query)).toContain('orderBy: [CREATED_EVENT_ID_ASC]');
  });
});

describe('instructionEventsQuery', () => {
  it('should pass the variables to the grapqhl query, with the instruction id padded', () => {
    let result = instructionEventsQuery({
      event: InstructionEventEnum.InstructionExecuted,
      instructionId: new BigNumber(1),
    });
    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      event: InstructionEventEnum.InstructionExecuted,
      instructionId: '0000000001',
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });

    result = instructionEventsQuery(
      {
        event: InstructionEventEnum.InstructionFailed,
        instructionId: new BigNumber(10),
      },
      new BigNumber(10),
      new BigNumber(2)
    );

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      event: InstructionEventEnum.InstructionFailed,
      instructionId: '0000000010',
      size: 10,
      start: 2,
    });
  });

  it('should read who acted, and decide the order of the rows one event creates', () => {
    const instructionId = new BigNumber(1);
    let printed = print(instructionEventsQuery({ instructionId }).query);

    expect(printed).toContain('signerId');
    expect(printed).toContain('failureReason');
    // the mediators of an instruction are one event and a row each, so `createdEventId` ties
    expect(printed).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');

    printed = print(
      instructionEventsQuery(
        { instructionId },
        undefined,
        undefined,
        InstructionEventsOrderBy.CreatedEventIdAsc
      ).query
    );

    expect(printed).toContain('orderBy: [CREATED_EVENT_ID_ASC, ID_ASC]');
  });
});

describe('withAllLegsAndAffirmations', () => {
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

  const legsUpTo = (count: number): { legIndex: number }[] =>
    Array.from({ length: count }, (_, legIndex) => ({ legIndex }));

  const affirmationsUpTo = (count: number): { identityId: string }[] =>
    Array.from({ length: count }, (_, index) => ({ identityId: `did${index}` }));

  it('should keep the rows of an instruction that the middleware returned whole', async () => {
    const instruction = {
      id: '0000000001',
      legs: { nodes: legsUpTo(2), totalCount: 2 },
      affirmations: { nodes: affirmationsUpTo(3), totalCount: 3 },
    };

    const result = await withAllLegsAndAffirmations([instruction] as never[], context);

    expect(result).toEqual([instruction]);
    expect(context.queryMiddleware).not.toHaveBeenCalled();
  });

  it('should read every leg and affirmation of an instruction the middleware cut short', async () => {
    const instructionId = new BigNumber(7);
    const whole = {
      id: '0000000001',
      legs: { nodes: legsUpTo(1), totalCount: 1 },
      affirmations: { nodes: affirmationsUpTo(2), totalCount: 2 },
    };
    const cut = {
      id: '0000000007',
      legs: { nodes: legsUpTo(100), totalCount: 120 },
      affirmations: { nodes: affirmationsUpTo(100), totalCount: 130 },
    };
    const pageSize = new BigNumber(100);

    dsMockUtils.createApolloMultipleQueriesMock([
      ...[0, 100].map(start => ({
        query: legsQuery({ instructionId }, pageSize, new BigNumber(start)),
        returnData: {
          legs: { nodes: legsUpTo(120).slice(start, start + 100), totalCount: 120 },
        },
      })),
      ...[0, 100].map(start => ({
        query: instructionAffirmationsQuery(
          { instructionId },
          pageSize,
          new BigNumber(start),
          InstructionAffirmationsOrderBy.IdAsc
        ),
        returnData: {
          instructionAffirmations: {
            nodes: affirmationsUpTo(130).slice(start, start + 100),
            totalCount: 130,
          },
        },
      })),
    ]);

    const result = await withAllLegsAndAffirmations([whole, cut] as never[], context);

    expect(result[0]).toEqual(whole);
    expect(result[1]).toEqual({
      ...cut,
      legs: { nodes: legsUpTo(120), totalCount: 120 },
      affirmations: { nodes: affirmationsUpTo(130), totalCount: 130 },
    });
  });
});
