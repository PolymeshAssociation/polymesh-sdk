import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  Checkpoint,
  CheckpointSchedule,
  Context,
  CorporateBallot,
  Identity,
  PolymeshError,
} from '~/internal';
import { openBallotsQuery } from '~/middleware/queries/corporateActions';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { ErrorCode } from '~/types';
import { MAX_MIDDLEWARE_PAGE_SIZE } from '~/utils/constants';

describe('Identity class: getPendingBallots', () => {
  const did = 'someDid';
  const now = new Date('2026-06-01T00:00:00.000Z');
  const assetId = '12341234-1234-1234-1234-123412341234';
  const meta = { title: 'Ballot', motions: [{ title: 'one', infoLink: '', choices: ['yes'] }] };

  const node = (
    localId: number,
    targets: { targetIdentities: string[] | null; targetTreatment: string | null },
    votes = 0
  ): Record<string, unknown> => ({
    startDate: '2026-05-01T00:00:00',
    endDate: '2026-07-01T00:00:00',
    meta: JSON.stringify(meta),
    rcv: false,
    asset: {
      id: '0x12341234123412341234123412341234',
      name: 'Asset',
      ticker: null,
      type: 'EquityCommon',
      isNftCollection: false,
      isDivisible: true,
      isFrozen: false,
      ownerId: 'owner',
      totalSupply: '1000000',
    },
    corporateAction: {
      assetId: '0x12341234123412341234123412341234',
      localId,
      kind: 'IssuerNotice',
      declarationDate: '2026-04-01T00:00:00',
      details: 'description',
      defaultWithholdingTax: '0',
      didWithholdingTax: [],
      ...targets,
    },
    votes: { totalCount: votes },
  });
  const everyone = { targetIdentities: [], targetTreatment: 'Exclude' };

  let context: Context;
  let identity: Identity;
  let checkpointSpy: jest.SpyInstance;
  let recordedSpy: jest.SpyInstance;
  let currentSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    jest.useFakeTimers({ now });
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    identity = new Identity({ did }, context);
    checkpointSpy = jest
      .spyOn(CorporateBallot.prototype, 'checkpoint')
      .mockResolvedValue(new Checkpoint({ id: new BigNumber(1), assetId }, context));
    recordedSpy = jest.spyOn(Checkpoint.prototype, 'balance').mockResolvedValue(new BigNumber(10));
    // the last overload of `getAssetBalance` takes a callback, and that is the one `spyOn` types
    currentSpy = jest.spyOn(identity, 'getAssetBalance') as jest.SpyInstance;
    currentSpy.mockResolvedValue(new BigNumber(3));
  });

  afterEach(() => {
    [checkpointSpy, recordedSpy, currentSpy].forEach(spy => spy.mockRestore());
    dsMockUtils.reset();
  });

  afterAll(() => {
    jest.useRealTimers();
    dsMockUtils.cleanup();
  });

  const mockPage = (
    nodes: unknown[],
    totalCount: number,
    start = 0,
    includeVoted?: boolean
  ): jest.Mock =>
    dsMockUtils.createApolloQueryMock(
      openBallotsQuery(
        { identityId: did, now: now.toISOString(), includeVoted },
        MAX_MIDDLEWARE_PAGE_SIZE,
        new BigNumber(start)
      ),
      { corporateBallots: { nodes, totalCount } }
    );

  it('should list the Ballots that target the Identity', async () => {
    mockPage(
      [
        node(1, everyone),
        node(2, { targetIdentities: [did], targetTreatment: 'Exclude' }),
        node(3, { targetIdentities: [did], targetTreatment: 'Include' }),
        node(4, { targetIdentities: ['other'], targetTreatment: 'Include' }),
        node(5, { targetIdentities: null, targetTreatment: null }),
        { ...node(6, everyone), corporateAction: null },
      ],
      6
    );

    const ballots = await identity.getPendingBallots();

    expect(ballots.map(({ ballot: { id } }) => id.toNumber())).toEqual([1, 3, 5]);
    expect(ballots[0]).toEqual(
      expect.objectContaining({
        details: {
          startDate: new Date('2026-05-01T00:00:00Z'),
          endDate: new Date('2026-07-01T00:00:00Z'),
          meta,
          rcv: false,
        },
        assetSummary: expect.objectContaining({ name: 'Asset' }),
        votingPower: new BigNumber(10),
        hasVoted: false,
      })
    );
    expect(ballots[0]!.ballot.asset.id).toBe(assetId);
    expect(ballots[0]!.ballot.description).toBe('description');
  });

  it('should use the current balance while there is no Checkpoint, and leave out no power', async () => {
    mockPage([node(1, everyone), node(2, everyone), node(3, everyone)], 3);
    checkpointSpy
      .mockResolvedValueOnce(
        new CheckpointSchedule({ id: new BigNumber(1), assetId, pendingPoints: [now] }, context)
      )
      .mockResolvedValueOnce(null);
    recordedSpy.mockResolvedValue(new BigNumber(0));

    const ballots = await identity.getPendingBallots();

    expect(ballots.map(({ votingPower }) => votingPower.toNumber())).toEqual([3, 3]);
    expect(currentSpy).toHaveBeenCalledWith({ assetId });
  });

  it('should read every page, and the ones voted in when asked to', async () => {
    const page = Array.from({ length: MAX_MIDDLEWARE_PAGE_SIZE.toNumber() }, (_, id) =>
      node(id, everyone)
    );
    const mock = mockPage(page, page.length + 1, 0, true);

    when(mock)
      .calledWith(
        openBallotsQuery(
          { identityId: did, now: now.toISOString(), includeVoted: true },
          MAX_MIDDLEWARE_PAGE_SIZE,
          MAX_MIDDLEWARE_PAGE_SIZE
        )
      )
      .mockResolvedValue({
        data: {
          corporateBallots: { nodes: [node(9999, everyone, 1)], totalCount: page.length + 1 },
        },
      });

    const ballots = await identity.getPendingBallots({ includeVoted: true });

    expect(ballots).toHaveLength(page.length + 1);
    expect(ballots[0]!.hasVoted).toBe(false);
    expect(ballots[page.length]!.hasVoted).toBe(true);
  });

  it('should leave out a Ballot whose Corporate Action has just been removed', async () => {
    mockPage([node(1, everyone), node(2, everyone)], 2);
    checkpointSpy.mockRejectedValueOnce(
      new PolymeshError({ code: ErrorCode.DataUnavailable, message: 'It no longer exists' })
    );

    const ballots = await identity.getPendingBallots();

    expect(ballots.map(({ ballot: { id } }) => id.toNumber())).toEqual([2]);
  });

  it('should let any other error through', async () => {
    const message = 'disconnected';
    const errors = [
      new Error(message),
      new PolymeshError({ code: ErrorCode.UnexpectedError, message }),
    ];

    for (const error of errors) {
      mockPage([node(1, everyone)], 1);
      checkpointSpy.mockRejectedValueOnce(error);
      await expect(identity.getPendingBallots()).rejects.toThrow(message);
    }
  });

  it('should stop if the middleware returns fewer Ballots than it counts', async () => {
    mockPage([], 5);

    await expect(identity.getPendingBallots()).rejects.toThrow(
      'The middleware returned fewer rows than it reported'
    );
  });

  it('should return nothing when no Ballot is open', async () => {
    mockPage([], 0);

    expect(await identity.getPendingBallots()).toEqual([]);
    expect(checkpointSpy).not.toHaveBeenCalled();
  });
});
