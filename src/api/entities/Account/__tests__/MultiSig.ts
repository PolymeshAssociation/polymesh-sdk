import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { Account, Context, MultiSig, PolymeshError, PolymeshTransaction } from '~/internal';
import { multiSigProposalsQuery } from '~/middleware/queries/multisigs';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import {
  createMockAccountId,
  createMockBool,
  createMockCall,
  createMockIdentityId,
  createMockMoment,
  createMockOption,
  createMockSignatory,
  createMockU64,
} from '~/testUtils/mocks/dataSources';
import { Mocked } from '~/testUtils/types';
import {
  AssetTx,
  BalancesTx,
  BridgeTx,
  ErrorCode,
  HistoricalMultiSigProposal,
  MultiSigProposalVoteActionEnum,
  ProposalStatus,
  SystemTx,
  UtilityTx,
} from '~/types';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/MultiSigProposal',
  require('~/testUtils/mocks/entities').mockMultiSigProposalModule(
    '~/api/entities/MultiSigProposal'
  )
);

jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

describe('MultiSig class', () => {
  let context: Mocked<Context>;

  let address: string;
  let multiSig: MultiSig;

  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    jest.spyOn(utilsConversionModule, 'addressToKey').mockImplementation();

    address = 'someAddress';
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    multiSig = new MultiSig({ address }, context);
  });

  afterEach(() => {
    entityMockUtils.reset();
    dsMockUtils.reset();
    procedureMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    procedureMockUtils.cleanup();
    jest.restoreAllMocks();
  });

  it('should extend Account', () => {
    expect(MultiSig.prototype).toBeInstanceOf(Account);
  });

  describe('method: details', () => {
    it('should return the details of the MultiSig', async () => {
      dsMockUtils.createQueryMock('multiSig', 'multiSigSigners', {
        entries: [
          [
            [
              createMockAccountId(),
              createMockSignatory({
                Identity: createMockIdentityId('def'),
              }),
            ],
            createMockBool(true),
          ],
          [
            [
              createMockAccountId(),
              createMockSignatory({
                Account: createMockAccountId('abc'),
              }),
            ],
            createMockBool(true),
          ],
        ],
      });

      dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
        returnValue: 2,
      });
      const result = await multiSig.details();

      expect(result).toBeDefined();
    });
  });

  describe('method: getProposal', () => {
    const id = new BigNumber(1);

    it('should return a proposal', async () => {
      entityMockUtils.configureMocks({
        multiSigProposalOptions: { exists: true },
      });
      const result = await multiSig.getProposal({ id });
      expect(result).toMatchObject({
        id,
        multiSig: expect.objectContaining({ address }),
      });
    });

    it("should throw if the proposal doesn't exist", () => {
      entityMockUtils.configureMocks({
        multiSigProposalOptions: { exists: false },
      });

      const expectedError = new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'Proposal with ID "1" was not found',
      });
      return expect(multiSig.getProposal({ id })).rejects.toThrowError(expectedError);
    });
  });

  describe('method: getProposals', () => {
    const id = new BigNumber(10);
    const invalidId = new BigNumber(2);

    it('should get valid proposals', async () => {
      dsMockUtils.createQueryMock('multiSig', 'lastInvalidProposal', {
        returnValue: createMockOption(createMockU64(new BigNumber(5))),
      });
      dsMockUtils.createQueryMock('multiSig', 'proposals', {
        entries: [
          [
            [dsMockUtils.createMockAccountId(address), dsMockUtils.createMockU64(id)],
            createMockOption(createMockCall()),
          ],
          [
            [dsMockUtils.createMockAccountId(address), dsMockUtils.createMockU64(invalidId)],
            createMockOption(createMockCall()),
          ],
        ],
      });

      dsMockUtils.createQueryMock('multiSig', 'proposalStates', {
        multi: [
          dsMockUtils.createMockOption(
            dsMockUtils.createMockProposalState({
              Active: {
                until: createMockOption(createMockMoment(new BigNumber(Date.now() + 10000))),
              },
            })
          ),
          dsMockUtils.createMockOption(
            dsMockUtils.createMockProposalState({
              Active: {
                until: createMockOption(createMockMoment(new BigNumber(Date.now() + 10000))),
              },
            })
          ),
        ],
      });

      const result = await multiSig.getProposals();

      expect(result).toMatchObject([{ multiSig: expect.objectContaining({ address }), id }]);
    });

    it('should return an empty array if no proposals are pending', async () => {
      dsMockUtils.createQueryMock('multiSig', 'lastInvalidProposal', {
        returnValue: createMockOption(),
      });
      dsMockUtils.createQueryMock('multiSig', 'proposals', {
        entries: [],
      });

      const result = await multiSig.getProposals();

      expect(result).toEqual([]);
    });

    it('should filter out non pending proposals', async () => {
      dsMockUtils.createQueryMock('multiSig', 'lastInvalidProposal', {
        returnValue: createMockOption(),
      });
      dsMockUtils.createQueryMock('multiSig', 'proposals', {
        entries: [
          [
            [dsMockUtils.createMockAccountId(address), dsMockUtils.createMockU64(id)],
            createMockOption(createMockCall()),
          ],
        ],
      });

      dsMockUtils.createQueryMock('multiSig', 'proposalVoteCounts', {
        multi: [
          dsMockUtils.createMockProposalVoteCount({
            approvals: new BigNumber(1),
            rejections: new BigNumber(1),
          }),
        ],
      });

      dsMockUtils.createQueryMock('multiSig', 'proposalStates', {
        multi: [
          dsMockUtils.createMockProposalState({
            Active: {
              until: createMockOption(createMockMoment(new BigNumber(3))),
            },
          }),
        ],
      });

      const result = await multiSig.getProposals();

      expect(result).toMatchObject([]);
    });
  });

  describe('method: getHistoricalProposals', () => {
    const creatorAddress = 'creatorAddress';
    const signerAddress = 'signerAddress';

    const middlewareEvent = (blockId: number, eventIdx: number): Record<string, unknown> => ({
      eventIdx,
      block: {
        blockId: blockId.toString(),
        hash: `0x${blockId}`,
        datetime: '2026-12-01T10:00:00',
      },
    });

    const eventIdentifier = (blockNumber: number, eventIndex: number): Record<string, unknown> => ({
      blockNumber: new BigNumber(blockNumber),
      blockHash: `0x${blockNumber}`,
      blockDate: new Date('2026-12-01T10:00:00Z'),
      eventIndex: new BigNumber(eventIndex),
    });

    // a proposal row as the middleware returns it, made by an extrinsic and voted on once
    const proposalNode = (params: Record<string, unknown>): Record<string, unknown> => ({
      proposalId: 1,
      status: 'Pending',
      approvalCount: 1,
      rejectionCount: 0,
      params: { isBridge: false, isBatch: false, ...params },
      creatorAccountId: creatorAddress,
      createdEvent: middlewareEvent(100, 3),
      updatedEvent: middlewareEvent(105, 7),
      extrinsic: { extrinsicIdx: 2 },
      votes: {
        nodes: [
          {
            action: 'Approved',
            signer: { signerType: 'Account', signerValue: signerAddress },
            createdEvent: middlewareEvent(105, 7),
          },
        ],
      },
    });

    // reads one page holding `node`, and returns the proposal read from it
    const readProposal = async (
      node: Record<string, unknown>
    ): Promise<HistoricalMultiSigProposal> => {
      dsMockUtils.createApolloQueryMock(
        multiSigProposalsQuery({ multisigId: address }, new BigNumber(1), new BigNumber(0)),
        { multiSigProposals: { totalCount: 1, nodes: [node] } }
      );

      const { data } = await multiSig.getHistoricalProposals({
        size: new BigNumber(1),
        start: new BigNumber(0),
      });

      expect(data).toHaveLength(1);

      return data[0]!;
    };

    beforeEach(() => {
      const middlewareProposalStateToProposalStatusSpy: jest.SpyInstance = jest.spyOn(
        utilsConversionModule,
        'middlewareProposalStateToProposalStatus'
      );
      when(middlewareProposalStateToProposalStatusSpy)
        .calledWith('Pending')
        .mockReturnValue(ProposalStatus.Active);
    });

    it('should get historical proposals with pagination params', async () => {
      const args = {
        ticker: 'MULTITOKEN1',
        divisible: false,
        assetType: 'EquityPreferred',
        fundingRound: null,
      };
      const node = proposalNode({
        proposals: [{ module: 'asset', call: 'create_asset', args }],
      });

      dsMockUtils.createApolloQueryMock(
        multiSigProposalsQuery({ multisigId: address }, new BigNumber(1), new BigNumber(0)),
        { multiSigProposals: { totalCount: 2, nodes: [node] } }
      );

      const { data, next, count } = await multiSig.getHistoricalProposals({
        size: new BigNumber(1),
        start: new BigNumber(0),
      });

      expect(next).toEqual(new BigNumber(1));
      expect(count).toEqual(new BigNumber(2));
      expect(data).toEqual([
        {
          proposal: expect.objectContaining({
            id: new BigNumber(1),
            multiSig: expect.objectContaining({ address }),
          }),
          status: ProposalStatus.Active,
          approvalAmount: new BigNumber(1),
          rejectionAmount: new BigNumber(0),
          expiry: null,
          txTag: AssetTx.CreateAsset,
          args,
          creator: expect.objectContaining({ address: creatorAddress }),
          createdAt: eventIdentifier(100, 3),
          updatedAt: eventIdentifier(105, 7),
          extrinsicIndex: new BigNumber(2),
          votes: [
            {
              signer: expect.objectContaining({ address: signerAddress }),
              action: MultiSigProposalVoteActionEnum.Approved,
              ...eventIdentifier(105, 7),
            },
          ],
        },
      ]);
    });

    it('should get historical proposals without pagination params', async () => {
      const expiry = new Date('2050-01-01T00:00:00Z');
      const transfers = [
        { dest: '5DnuhGGm5PVgSWasCbUo3xknTDEeYjdEUAHEzgd93YohhjrQ', value: '100000000' },
        {
          dest: '5EvJiD9RDfiW7MUg3aPsUmnxzbogNpAmnHvz7nzvREEwEGZp',
          value: '200000000',
          memo: '0x4d454d4f00000000000000000000000000000000000000000000000000000000',
        },
      ];

      dsMockUtils.createApolloQueryMock(multiSigProposalsQuery({ multisigId: address }), {
        multiSigProposals: {
          totalCount: 1,
          nodes: [
            proposalNode({
              expiry: expiry.getTime().toString(),
              isBatch: true,
              batchCall: 'batch_all',
              proposals: [
                { module: 'balances', call: 'transfer', args: transfers[0] },
                { module: 'balances', call: 'transfer_with_memo', args: transfers[1] },
              ],
            }),
          ],
        },
      });

      const { data, next, count } = await multiSig.getHistoricalProposals();

      expect(next).toBeNull();
      expect(count).toEqual(new BigNumber(1));
      expect(data[0]).toMatchObject({
        expiry,
        txTag: UtilityTx.BatchAll,
        args: [
          { txTag: BalancesTx.Transfer, args: transfers[0] },
          { txTag: BalancesTx.TransferWithMemo, args: transfers[1] },
        ],
      });
    });

    it.each([
      ['batch', UtilityTx.Batch],
      ['batch_atomic', UtilityTx.BatchAtomic],
      ['force_batch', UtilityTx.ForceBatch],
    ])('should report a %s proposal as that batch', async (batchCall, txTag) => {
      const proposal = await readProposal(
        proposalNode({
          isBatch: true,
          batchCall,
          proposals: [{ module: 'system', call: 'remark', args: { remark: 'hi' } }],
        })
      );

      expect(proposal.txTag).toBe(txTag);
      expect(proposal.args).toEqual([{ txTag: SystemTx.Remark, args: { remark: 'hi' } }]);
    });

    it('should report the bridge tx a bridge proposal handles', async () => {
      const bridgeTx = {
        nonce: '7',
        recipient: '5DnuhGGm5PVgSWasCbUo3xknTDEeYjdEUAHEzgd93YohhjrQ',
        amount: '10669555990',
        txHash: '0x01',
      };

      const proposal = await readProposal(
        proposalNode({
          isBridge: true,
          proposals: [{ module: 'bridge', call: 'handle_bridge_tx', args: { bridgeTx } }],
        })
      );

      expect(proposal.txTag).toBe(BridgeTx.HandleBridgeTx);
      expect(proposal.args).toEqual({ bridgeTx });
    });

    it('should report the call of a proposal whose args the middleware could not encode', async () => {
      const proposal = await readProposal(
        proposalNode({ proposals: [{ module: 'asset', call: 'create_asset', args: null }] })
      );

      expect(proposal.txTag).toBe(AssetTx.CreateAsset);
      expect(proposal.args).toBeNull();
    });

    it.each([
      ['an unidentified proposing call', {}],
      ['no proposed calls', { proposals: [] }],
    ])('should report no call for %s, and keep the rest of the page', async (_, params) => {
      const proposal = await readProposal(proposalNode(params));

      expect(proposal.txTag).toBeNull();
      expect(proposal.args).toBeNull();
    });

    it('should report no creator, extrinsic or vote action for a seeded proposal', async () => {
      const proposal = await readProposal({
        ...proposalNode({ proposals: [{ module: 'system', call: 'remark', args: {} }] }),
        creatorAccountId: null,
        createdEvent: middlewareEvent(100, -1),
        extrinsic: null,
        votes: {
          nodes: [
            {
              action: null,
              signer: { signerType: 'Account', signerValue: signerAddress },
              createdEvent: middlewareEvent(100, -1),
            },
          ],
        },
      });

      expect(proposal.creator).toBeNull();
      expect(proposal.createdAt).toEqual(eventIdentifier(100, -1));
      expect(proposal.extrinsicIndex).toBeNull();
      expect(proposal.votes).toEqual([
        {
          signer: expect.objectContaining({ address: signerAddress }),
          action: null,
          ...eventIdentifier(100, -1),
        },
      ]);
    });
  });

  describe('method: getAdmin', () => {
    it('should return the Identity of the creator of the MultiSig', async () => {
      const expectedDid = 'abc';
      dsMockUtils.createQueryMock('multiSig', 'adminDid', {
        returnValue: createMockOption(createMockIdentityId(expectedDid)),
      });

      const result = await multiSig.getAdmin();
      return expect(result?.did).toEqual(expectedDid);
    });

    it('should return null if there is no admin', () => {
      dsMockUtils.createQueryMock('multiSig', 'adminDid', {
        returnValue: createMockOption(),
      });

      return expect(multiSig.getAdmin()).resolves.toBeNull();
    });
  });

  describe('method: getPayer', () => {
    it('should return the Identity of the payer of the MultiSig', async () => {
      const expectedDid = 'abc';
      dsMockUtils.createQueryMock('multiSig', 'payingDid', {
        returnValue: createMockOption(createMockIdentityId(expectedDid)),
      });

      const result = await multiSig.getPayer();
      return expect(result?.did).toEqual(expectedDid);
    });

    it('should return null if there is no admin', () => {
      dsMockUtils.createQueryMock('multiSig', 'payingDid', {
        returnValue: createMockOption(),
      });

      return expect(multiSig.getPayer()).resolves.toBeNull();
    });
  });

  describe('method: modify', () => {
    const account = entityMockUtils.getAccountInstance({ address });
    it('should prepare the procedure and return the resulting procedure', async () => {
      const expectedTransaction = 'someQueue' as unknown as PolymeshTransaction<void>;
      const args = {
        signers: [account],
      };

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { multiSig, ...args }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const procedure = await multiSig.modify(args);

      expect(procedure).toBe(expectedTransaction);
    });
  });

  describe('method: setAdmin', () => {
    it('should prepare the procedure and return the resulting procedure', async () => {
      const did = 'someDid';
      const admin = entityMockUtils.getIdentityInstance({ did });

      const expectedTransaction = 'someQueue' as unknown as PolymeshTransaction<void>;
      const args = {
        admin,
      };

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { multiSig, ...args }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const procedure = await multiSig.setAdmin(args);

      expect(procedure).toBe(expectedTransaction);
    });
  });

  describe('method: removePayer', () => {
    it('should prepare the procedure and return the resulting procedure', async () => {
      const expectedTransaction = 'someQueue' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { multiSig }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const procedure = await multiSig.removePayer();

      expect(procedure).toBe(expectedTransaction);
    });
  });
});
