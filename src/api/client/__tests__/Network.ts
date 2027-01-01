import { SubmittableResult } from '@polkadot/api';
import { GenericExtrinsic } from '@polkadot/types/extrinsic';
import { Codec } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';
import { noop } from 'lodash';

import { Network } from '~/api/client/Network';
import * as ethTransactionUtils from '~/base/ethTransaction';
import * as baseUtils from '~/base/utils';
import { Context, PolymeshError, PolymeshTransaction } from '~/internal';
import { eventsByArgs } from '~/middleware/queries/events';
import { extrinsicByHash, feesByExtrinsic } from '~/middleware/queries/extrinsics';
import { CallIdEnum, EventIdEnum, ModuleIdEnum } from '~/middleware/types';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { createMockCall, MockTxStatus } from '~/testUtils/mocks/dataSources';
import { Mocked } from '~/testUtils/types';
import {
  AccountBalance,
  ErrorCode,
  MiddlewareMetadata,
  TransactionArgument,
  TransactionPayload,
  TxTags,
} from '~/types';
import { DUMMY_ACCOUNT_ID } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);
jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

describe('Network Class', () => {
  let context: Mocked<Context>;
  let network: Network;
  let metadata: MiddlewareMetadata | null;

  beforeEach(async () => {
    context = dsMockUtils.getContextInstance();
    network = new Network(context);
    metadata = await context.getMiddlewareMetadata();
  });

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    procedureMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
    procedureMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    procedureMockUtils.cleanup();
  });

  describe('method: getLatestBlock', () => {
    it('should return the latest block number', async () => {
      const blockNumber = new BigNumber(100);

      dsMockUtils.configureMocks({
        contextOptions: { withSigningManager: true, latestBlock: blockNumber },
      });

      const result = await network.getLatestBlock();

      expect(result).toEqual(blockNumber);
    });
  });

  describe('method: getVersion', () => {
    it('should return the network version', async () => {
      const networkVersion = '1.0.0';

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true, networkVersion } });

      const result = await network.getVersion();

      expect(result).toEqual(networkVersion);
    });
  });

  describe('method: getSs58Format', () => {
    it("should return the chain's SS58 format", () => {
      const ss58Format = new BigNumber(42);

      dsMockUtils.configureMocks({ contextOptions: { ss58Format } });

      const result = network.getSs58Format();

      expect(result).toEqual(ss58Format);
    });
  });

  describe('method: getNetworkProperties', () => {
    it('should return current network information', async () => {
      const name = 'someName';
      const version = new BigNumber(1);
      const genesisHash = 'someGenesisHash';

      const fakeResult = {
        name,
        version,
        genesisHash,
      };

      dsMockUtils.setRuntimeVersion({ specVersion: dsMockUtils.createMockU32(version) });
      dsMockUtils
        .createRpcMock('system', 'chain')
        .mockResolvedValue(dsMockUtils.createMockText(name));
      const result = await network.getNetworkProperties();

      expect(result).toEqual(fakeResult);
    });
  });

  describe('method: getProtocolFees', () => {
    it('should return the fees associated to the supplied transaction', async () => {
      const mockResult = [
        {
          tag: TxTags.asset.CreateAsset,
          fees: new BigNumber(500),
        },
      ];
      dsMockUtils.configureMocks({
        contextOptions: {
          transactionFees: mockResult,
        },
      });
      const result = await network.getProtocolFees({ tags: [TxTags.asset.CreateAsset] });

      expect(result).toEqual(mockResult);
    });
  });

  describe('method: getTreasuryAccount', () => {
    it('should return the treasury Account', () => {
      const treasuryAddress = '5EYCAe5ijAx5xEfZdpCna3grUpY1M9M5vLUH5vpmwV1EnaYR';

      expect(network.getTreasuryAccount().address).toEqual(treasuryAddress);
    });
  });

  describe('method: getTreasuryBalance', () => {
    let fakeBalance: AccountBalance;

    beforeAll(() => {
      fakeBalance = {
        free: new BigNumber(500000),
        locked: new BigNumber(0),
        existentialDeposit: new BigNumber(0),
        total: new BigNumber(500000),
        reserved: new BigNumber(0),
        frozen: new BigNumber(0),
      };
      entityMockUtils.configureMocks({ accountOptions: { getBalance: fakeBalance } });
    });

    it('should return the POLYX balance of the treasury Account', async () => {
      const result = await network.getTreasuryBalance();
      expect(result).toEqual(fakeBalance.free);
    });

    it('should allow subscription', async () => {
      const unsubCallback = 'unsubCallback';

      entityMockUtils.configureMocks({
        accountOptions: {
          getBalance: jest.fn().mockImplementation(cbFunc => {
            cbFunc(fakeBalance);
            return unsubCallback;
          }),
        },
      });

      const callback = jest.fn();
      const result = await network.getTreasuryBalance(callback);
      expect(result).toEqual(unsubCallback);
      expect(callback).toBeCalledWith(fakeBalance.free);
    });
  });

  describe('method: getTotalIssuance', () => {
    it('should return the total POLYX in existence', async () => {
      dsMockUtils.createQueryMock('balances', 'totalIssuance', {
        returnValue: dsMockUtils.createMockBalance(new BigNumber(1_000_000_000)),
      });

      const result = await network.getTotalIssuance();

      // shifted from the chain's smallest unit into POLYX
      expect(result).toEqual(new BigNumber(1000));
    });

    it('should allow subscription', async () => {
      const unsubCallback = 'unsubCallback';
      const callback = jest.fn();

      dsMockUtils
        .createQueryMock('balances', 'totalIssuance')
        .mockImplementation((cb: (issuance: unknown) => void) => {
          cb(dsMockUtils.createMockBalance(new BigNumber(2_000_000_000)));

          return unsubCallback;
        });

      const result = await network.getTotalIssuance(callback);

      expect(result).toEqual(unsubCallback);
      expect(callback).toBeCalledWith(new BigNumber(2000));
    });
  });

  describe('method: transferPolyx', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        to: 'someAccount',
        amount: new BigNumber(50),
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await network.transferPolyx(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: getEventByIndexedArgs', () => {
    const variables = {
      moduleId: ModuleIdEnum.Asset,
      eventId: EventIdEnum.AssetCreated,
    };

    it('should return a single event', async () => {
      const blockNumber = new BigNumber(1234);
      const blockDate = new Date('4/14/2020');
      const eventIdx = new BigNumber(1);
      const blockHash = 'blockHash';
      const fakeResult = { blockNumber, blockDate, blockHash, eventIndex: eventIdx };

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });
      dsMockUtils.createApolloQueryMock(
        eventsByArgs(
          {
            ...variables,
          },
          new BigNumber(1)
        ),
        {
          events: {
            nodes: [
              {
                block: {
                  blockId: blockNumber.toNumber(),
                  datetime: blockDate.toISOString(),
                  hash: blockHash,
                },
                eventIdx: eventIdx.toNumber(),
              },
            ],
          },
        }
      );

      const result = await network.getEventByIndexedArgs(variables);
      expect(result).toEqual(fakeResult);
    });

    it('should return null if the query result is empty', async () => {
      dsMockUtils.createApolloQueryMock(
        eventsByArgs(
          {
            ...variables,
            refs: ['identity:someDid'],
          },
          new BigNumber(1)
        ),
        {
          events: {
            nodes: [],
          },
        }
      );
      const result = await network.getEventByIndexedArgs({
        ...variables,
        refs: ['identity:someDid'],
      });
      expect(result).toBeNull();
    });
  });

  describe('method: getEventsByIndexedArgs', () => {
    const variables = {
      moduleId: ModuleIdEnum.Asset,
      eventId: EventIdEnum.AssetCreated,
    };

    it('should return a list of events', async () => {
      const blockNumber = new BigNumber(1234);
      const blockDate = new Date('4/14/2020');
      const eventIdx = new BigNumber(1);
      const blockHash = 'blockHash';
      const start = new BigNumber(0);
      const size = new BigNumber(1);
      const fakeResult = [{ blockNumber, blockHash, blockDate, eventIndex: eventIdx }];

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      dsMockUtils.createApolloQueryMock(
        eventsByArgs(
          {
            ...variables,
          },
          size,
          start
        ),
        {
          events: {
            nodes: [
              {
                block: {
                  blockId: blockNumber.toNumber(),
                  datetime: blockDate.toISOString(),
                  hash: blockHash,
                },
                eventIdx: eventIdx.toNumber(),
              },
            ],
          },
        }
      );

      const result = await network.getEventsByIndexedArgs({
        ...variables,
        start,
        size,
      });
      expect(result).toEqual(fakeResult);
    });

    it('should return null if the query result is empty', async () => {
      dsMockUtils.createApolloQueryMock(
        eventsByArgs({
          ...variables,
          refs: ['identity:someDid'],
        }),
        {
          events: { nodes: [] },
        }
      );
      const result = await network.getEventsByIndexedArgs({
        ...variables,
        refs: ['identity:someDid'],
      });
      expect(result).toBeNull();
    });
  });

  describe('method: getTransactionByHash', () => {
    const variable = { txHash: 'someHash' };
    const extrinsicId = '0000000001/0000000000';
    const blockId = '0000000001';

    const transaction = {
      id: extrinsicId,
      blockId,
      moduleId: ModuleIdEnum.Asset,
      callId: CallIdEnum.RegisterTicker,
      extrinsicIdx: 0,
      specVersionId: 8002010,
      args: { ticker: 'TICKER' },
      address: 'someAddress',
      success: 1,
      extrinsicHash: variable.txHash,
      block: { blockId: 1, hash: 'blockHash', datetime: '2022-12-25T00:00:00.000' },
    };

    const mockTransaction = (
      overrides: Record<string, unknown>,
      feeEvents: unknown[],
      feeEntries: unknown[] = []
    ): void => {
      dsMockUtils.createApolloQueryMock(extrinsicByHash({ extrinsicHash: variable.txHash }), {
        extrinsics: { nodes: [{ ...transaction, ...overrides }] },
      });
      dsMockUtils.createApolloQueryMock(feesByExtrinsic({ extrinsicId, blockId }), {
        events: { nodes: feeEvents },
        polyxEntries: { nodes: feeEntries },
      });
    };

    const gasEvent = {
      eventId: EventIdEnum.TransactionFeePaid,
      args: { who: 'someAddress', actualFee: '328883', tip: '0' },
    };
    const protocolEvent = {
      eventId: EventIdEnum.FeeCharged,
      args: { account: 'someAddress', fee: '25000000' },
    };

    it('should return a transaction', async () => {
      mockTransaction({}, [gasEvent, protocolEvent]);

      const result = await network.getTransactionByHash(variable);

      expect(result).toEqual({
        blockNumber: new BigNumber(1),
        blockHash: 'blockHash',
        blockDate: new Date('2022-12-25T00:00:00Z'),
        extrinsicIdx: new BigNumber(0),
        address: 'someAddress',
        nonce: null,
        txTag: 'asset.registerTicker',
        params: { ticker: 'TICKER' },
        success: true,
        specVersionId: new BigNumber(8002010),
        extrinsicHash: variable.txHash,
        fee: {
          gas: new BigNumber('0.328883'),
          protocol: new BigNumber(25),
          total: new BigNumber('25.328883'),
        },
      });
    });

    it('should handle a transaction without an address or params', async () => {
      mockTransaction({ address: null, args: null, nonce: 12345 }, [gasEvent]);

      const result = await network.getTransactionByHash(variable);

      expect(result).toEqual(
        expect.objectContaining({ address: null, params: null, nonce: new BigNumber(12345) })
      );
    });

    it('should add up every protocol fee of a batch', async () => {
      mockTransaction({ moduleId: ModuleIdEnum.Utility, callId: CallIdEnum.BatchAll }, [
        protocolEvent,
        protocolEvent,
        gasEvent,
      ]);

      const result = await network.getTransactionByHash(variable);

      expect(result?.fee.protocol).toEqual(new BigNumber(50));
    });

    it('should not report a protocol fee that was not charged', async () => {
      mockTransaction({ success: 0 }, [gasEvent]);

      const result = await network.getTransactionByHash(variable);

      expect(result?.success).toBe(false);
      expect(result?.fee).toEqual({
        gas: new BigNumber('0.328883'),
        protocol: new BigNumber(0),
        total: new BigNumber('0.328883'),
      });
    });

    it("should use the middleware's record of a gas fee the chain emitted no event for", async () => {
      mockTransaction({ specVersionId: 3000 }, [protocolEvent], [{ amountAbs: '99576' }]);

      const result = await network.getTransactionByHash(variable);

      expect(result?.fee).toEqual({
        gas: new BigNumber('0.099576'),
        protocol: new BigNumber(25),
        total: new BigNumber('25.099576'),
      });
    });

    it('should return null if the query result is empty', async () => {
      dsMockUtils.createApolloQueryMock(
        extrinsicByHash({
          extrinsicHash: variable.txHash,
        }),
        { extrinsics: { nodes: [] } }
      );
      const result = await network.getTransactionByHash(variable);
      expect(result).toBeNull();
    });
  });

  describe('method: getMiddlewareMetadata', () => {
    it('should return the middleware metadata', async () => {
      const result = await network.getMiddlewareMetadata();
      expect(result).toEqual(metadata);
    });
  });

  describe('method: getMiddlewareLag', () => {
    it('should return the number of blocks by which middleware is lagged', async () => {
      dsMockUtils.configureMocks({
        contextOptions: {
          latestBlock: new BigNumber(10000),
        },
      });

      let result = await network.getMiddlewareLag();
      expect(result).toEqual(new BigNumber(0));

      dsMockUtils.configureMocks({
        contextOptions: {
          latestBlock: new BigNumber(10034),
        },
      });

      result = await network.getMiddlewareLag();
      expect(result).toEqual(new BigNumber(34));

      dsMockUtils.configureMocks({
        contextOptions: {
          latestBlock: new BigNumber(10000),
          getMiddlewareMetadata: undefined,
        },
      });
      result = await network.getMiddlewareLag();
      expect(result).toEqual(new BigNumber(10000));
    });
  });

  describe('method: submitTransaction', () => {
    const mockPayload = {
      payload: {},
      rawPayload: {
        data: '0x00randomdata',
        address: 'some_address',
      },
      method: '0x01',
      metadata: {},
    } as unknown as TransactionPayload;
    let extrinsic: GenericExtrinsic;

    beforeEach(() => {
      [extrinsic] = dsMockUtils.createMockExtrinsics([
        { toHex: (): string => '0x', hash: dsMockUtils.createMockHash('0x01') },
      ]) as unknown as [GenericExtrinsic];

      dsMockUtils.configureMocks();
      when(context.createType)
        .calledWith('Extrinsic', mockPayload.payload)
        .mockReturnValue(extrinsic);
    });

    it('should submit the transaction to the chain', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', {
        autoResolve: MockTxStatus.Succeeded,
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

      const signature = '0x01';
      const result = await network.submitTransaction(mockPayload, signature);

      expect(result).toEqual(
        expect.objectContaining({
          transactionHash: '0x01',
          result: expect.any(Object),
        })
      );
    });

    it('should support receiving only the inner payload', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', {
        autoResolve: MockTxStatus.Succeeded,
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

      const signature = '0x01';
      const result = await network.submitTransaction(mockPayload.payload, signature);

      expect(result).toEqual(
        expect.objectContaining({
          transactionHash: '0x01',
          result: expect.any(Object),
        })
      );
    });

    it('should support receiving only the inner raw payload', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const createTypeMock = context.createType;

      const mockCall = createMockCall({
        args: [{ autoResolve: MockTxStatus.Succeeded }],
        method: 'staking',
        section: 'bond',
      });

      when(createTypeMock)
        .calledWith('Call', mockPayload.rawPayload.data)
        .mockReturnValue(mockCall);

      when(createTypeMock).calledWith('Extrinsic', mockCall).mockReturnValue(extrinsic);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

      const signature = '0x01';
      const result = await network.submitTransaction(mockPayload.rawPayload, signature);

      expect(result).toEqual(
        expect.objectContaining({
          transactionHash: '0x01',
          result: expect.any(Object),
        })
      );
    });

    it('should handle non prefixed hex strings', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: MockTxStatus.Succeeded,
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

      const signature = '01';

      await expect(network.submitTransaction(mockPayload, signature)).resolves.not.toThrow();
    });

    it('should throw an error if the status is rejected', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

      const signature = '0x01';

      const submitPromise = network.submitTransaction(mockPayload, signature);

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.Failed);

      await expect(submitPromise).rejects.toThrow();
    });

    it('should throw an error if there is an error submitting', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

      const signature = '0x01';

      const submitPromise = network.submitTransaction(mockPayload, signature);

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.Aborted);

      await expect(submitPromise).rejects.toThrow();
    });

    it("should throw an error if signature isn't hex encoded", async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

      const signature = 'xyz';

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: '`signature` should be a hex encoded string',
      });

      await expect(network.submitTransaction(mockPayload, signature)).rejects.toThrow(
        expectedError
      );
    });

    it('should use polling when subscription is not enabled', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

      context.supportsSubscription.mockReturnValue(false);

      const fakeReceipt = new SubmittableResult({
        blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
        status: dsMockUtils.createMockExtrinsicStatus({
          Finalized: dsMockUtils.createMockHash('blockHash'),
        }),
        txHash: dsMockUtils.createMockHash('txHash'),
        txIndex: 1,
      });

      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

      const signature = '0x01';
      const result = await network.submitTransaction(mockPayload, signature);

      expect(result).toEqual({
        blockHash: 'blockHash',
        transactionHash: '0x01',
        transactionIndex: new BigNumber(1),
        result: fakeReceipt,
      });
    });
  });

  describe('offline submission failure handling', () => {
    it('should throw when the receipt carries a revive.EthExtrinsicRevert event', async () => {
      /*
       * on the Ethereum path the outer extrinsic still reports `ExtrinsicSuccess`, so the revert
       *   event is the only signal that the inner dispatch failed. Without this check a failed
       *   transaction would be reported as a success
       */
      context.supportsSubscription.mockReturnValue(false);

      dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

      const revertError = new PolymeshError({
        code: ErrorCode.TransactionReverted,
        message: 'identity.AlreadyLinked: One secondary or primary key can only belong to one DID',
      });

      const fakeReceipt = new SubmittableResult({
        blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
        status: dsMockUtils.createMockExtrinsicStatus({
          Finalized: dsMockUtils.createMockHash('blockHash'),
        }),
        txHash: dsMockUtils.createMockHash('txHash'),
        txIndex: 1,
      });

      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);
      jest.spyOn(baseUtils, 'getExtrinsicFailure').mockReturnValueOnce(revertError);

      await expect(network.submitEthTransaction('0xrawsigned')).rejects.toThrowError(revertError);
    });
  });

  describe('method: submitEthTransaction', () => {
    it('should submit the raw signed transaction as a bare revive.ethTransact extrinsic', async () => {
      const transaction = dsMockUtils.createTxMock('revive', 'ethTransact', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const result = await network.submitEthTransaction('0xrawsigned');

      expect(transaction).toHaveBeenCalledWith('0xrawsigned');
      expect(result).toEqual(
        expect.objectContaining({
          result: expect.any(Object),
        })
      );
    });
  });

  describe('submission timeouts', () => {
    beforeEach(() => {
      context.supportsSubscription.mockReturnValue(false);
    });

    it('should throw a TransactionTimeout if the transaction is not broadcast in time', async () => {
      const transaction = dsMockUtils.createTxMock('revive', 'ethTransact', {
        autoResolve: false,
      });
      /*
       * the mock returns the same extrinsic object on every call, so overriding `send` here is
       *   what `broadcastExtrinsic` will reach. Stands in for a node that accepts the connection
       *   but never acknowledges the submission
       */
      const extrinsic = transaction('0xrawsigned') as unknown as { send: jest.Mock };
      extrinsic.send = jest.fn().mockReturnValue(new Promise(noop));

      await expect(
        network.submitEthTransaction('0xrawsigned', { broadcastTimeout: 5 })
      ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));
    });

    it('should throw a TransactionTimeout if the transaction is not finalized in time', async () => {
      dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

      // broadcast fine, but never turns up in a block
      jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockReturnValue(new Promise(noop) as never);

      await expect(
        network.submitEthTransaction('0xrawsigned', { watchTimeout: 5 })
      ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));
    });

    it('should say where to resume from when the search gives up after its default wait', async () => {
      dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

      jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockRejectedValue(
          new PolymeshError({ code: ErrorCode.TransactionTimeout, message: 'not found' })
        );

      const error = await network
        .submitEthTransaction('0xrawsigned')
        .catch((err: PolymeshError) => err);

      expect(error).toEqual(
        expect.objectContaining({
          code: ErrorCode.TransactionTimeout,
          message: expect.stringContaining('network.watchTransaction'),
          data: expect.objectContaining({
            transactionHash: expect.any(String),
            startingBlock: expect.any(BigNumber),
          }),
        })
      );
    });
  });

  describe('node rejection of a broadcast', () => {
    const rejection = new Error('1010: Invalid Transaction: Transaction call is not expected');

    const expectNodeRejection = (error: unknown): void => {
      expect(error).toBeInstanceOf(PolymeshError);
      expect(error).toEqual(
        expect.objectContaining({
          code: ErrorCode.UnexpectedError,
          message: rejection.message,
        })
      );
    };

    it.each([true, false])(
      'should reject with the node message when submitEthTransaction is refused (subscription: %s)',
      async isSubscription => {
        context.supportsSubscription.mockReturnValue(isSubscription);

        const transaction = dsMockUtils.createTxMock('revive', 'ethTransact', {
          autoResolve: false,
        });
        // the node refuses the extrinsic outright, so the status callback is never invoked
        const extrinsic = transaction('0xrawsigned') as unknown as { send: jest.Mock };
        extrinsic.send = jest.fn().mockRejectedValue(rejection);

        const error = await network.submitEthTransaction('0xrawsigned').catch(err => err);

        expectNodeRejection(error);
      }
    );

    describe('method: submitTransaction', () => {
      const payload = {} as unknown as TransactionPayload;

      beforeEach(() => {
        context.supportsSubscription.mockReturnValue(true);

        const [extrinsic] = dsMockUtils.createMockExtrinsics([
          { toHex: (): string => '0x', hash: dsMockUtils.createMockHash('0x01') },
        ]) as unknown as [GenericExtrinsic];

        dsMockUtils.configureMocks();
        when(context.createType).calledWith('Extrinsic', payload).mockReturnValue(extrinsic);
      });

      it('should reject with the node message over a subscription provider', async () => {
        const transaction = dsMockUtils.createTxMock('staking', 'bond', {
          autoResolve: false,
        });
        (transaction as unknown as { send: jest.Mock }).send = jest
          .fn()
          .mockRejectedValue(rejection);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (context.polymeshApi as any).tx = jest.fn().mockReturnValue(transaction);

        const error = await network.submitTransaction(payload, '0x01').catch(err => err);

        expectNodeRejection(error);
      });
    });

    it('should keep the original error and the RPC code in the data', async () => {
      context.supportsSubscription.mockReturnValue(true);

      const refusal = Object.assign(new Error('1013: Transaction Already Imported'), {
        code: 1013,
      });
      const transaction = dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });
      const extrinsic = transaction('0xrawsigned') as unknown as { send: jest.Mock };
      extrinsic.send = jest.fn().mockRejectedValue(refusal);

      const error = await network.submitEthTransaction('0xrawsigned').catch(err => err);

      expect(error.data).toEqual({ error: refusal, rpcCode: 1013 });
    });

    it.each(['connection lost', undefined])(
      'should reject even if the node client rejects with %p rather than an Error',
      async reason => {
        context.supportsSubscription.mockReturnValue(true);

        const transaction = dsMockUtils.createTxMock('revive', 'ethTransact', {
          autoResolve: false,
        });
        const extrinsic = transaction('0xrawsigned') as unknown as { send: jest.Mock };
        extrinsic.send = jest.fn().mockRejectedValue(reason);

        await expect(network.submitEthTransaction('0xrawsigned')).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.UnexpectedError, message: String(reason) })
        );
      }
    );
  });

  describe('subscription watch timeout', () => {
    let extrinsic: { send: jest.Mock };

    beforeEach(() => {
      context.supportsSubscription.mockReturnValue(true);
      jest.spyOn(baseUtils, 'getExtrinsicFailure').mockReturnValue(undefined);

      const transaction = dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });
      extrinsic = transaction('0xrawsigned') as unknown as { send: jest.Mock };
    });

    it('should report a broadcast transaction that never finalizes, and stop listening', async () => {
      let unsubscribe = jest.fn();
      const unsubscribed = new Promise<void>(resolve => {
        unsubscribe = jest.fn(() => resolve());
      });
      // the node accepts the transaction, then the connection goes quiet before it is included
      extrinsic.send = jest.fn().mockResolvedValue(unsubscribe);

      await expect(
        network.submitEthTransaction('0xrawsigned', { watchTimeout: 5 })
      ).rejects.toThrow('was broadcast but was not found');

      await unsubscribed;

      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });

    it('should not claim the transaction was broadcast while the submission is still pending', async () => {
      extrinsic.send = jest.fn().mockReturnValue(new Promise(noop));

      await expect(
        network.submitEthTransaction('0xrawsigned', { watchTimeout: 5 })
      ).rejects.toThrow('was not broadcast');
    });

    it('should ignore a refusal that arrives after the timeout', async () => {
      let refuse: (err: Error) => void = noop;
      extrinsic.send = jest.fn().mockReturnValue(
        new Promise((_resolve, reject) => {
          refuse = reject;
        })
      );

      await expect(
        network.submitEthTransaction('0xrawsigned', { watchTimeout: 5 })
      ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));

      refuse(new Error('1010: Invalid Transaction'));
      // an unhandled rejection would fail the test run
      await new Promise(resolve => setImmediate(resolve));
    });

    it('should resolve as usual when the transaction finalizes in time', async () => {
      dsMockUtils.createTxMock('revive', 'ethTransact', {
        autoResolve: MockTxStatus.Succeeded,
      });

      await expect(
        network.submitEthTransaction('0xrawsigned', { watchTimeout: 1000 })
      ).resolves.toEqual(expect.objectContaining({ result: expect.any(Object) }));
    });

    it('should not let a failed read of the latest block stop the submission', async () => {
      dsMockUtils.createTxMock('revive', 'ethTransact', {
        autoResolve: MockTxStatus.Succeeded,
      });
      jest.spyOn(context, 'getLatestBlock').mockRejectedValueOnce(new Error('read failed'));

      await expect(
        network.submitEthTransaction('0xrawsigned', { watchTimeout: 1000 })
      ).resolves.toEqual(expect.objectContaining({ result: expect.any(Object) }));
    });

    it('should not read the latest block when there is no bound', async () => {
      dsMockUtils.createTxMock('revive', 'ethTransact', {
        autoResolve: MockTxStatus.Succeeded,
      });
      const getLatestBlock = jest.spyOn(context, 'getLatestBlock');
      getLatestBlock.mockClear();

      await network.submitEthTransaction('0xrawsigned');

      expect(getLatestBlock).not.toHaveBeenCalled();
    });

    it('should honour broadcastTimeout while the node has not acknowledged the transaction', async () => {
      extrinsic.send = jest.fn().mockReturnValue(new Promise(noop));

      const error = await network
        .submitEthTransaction('0xrawsigned', { broadcastTimeout: 5 })
        .catch(err => err);

      expect(error).toEqual(
        expect.objectContaining({
          code: ErrorCode.TransactionTimeout,
          message: expect.stringContaining('was not broadcast'),
        })
      );
      expect(error.data).toEqual(expect.objectContaining({ broadcastTimeout: 5 }));
    });

    it.each([Infinity, 2 ** 31])(
      'should wait for the node without a bound for a broadcastTimeout of %p, which no timer can wait',
      async broadcastTimeout => {
        extrinsic.send = jest.fn().mockReturnValue(new Promise(noop));

        const submitting = network
          .submitEthTransaction('0xrawsigned', { broadcastTimeout })
          .catch(err => err);
        const stillWaiting = new Promise(resolve => setTimeout(() => resolve('waiting'), 30));

        await expect(Promise.race([submitting, stillWaiting])).resolves.toBe('waiting');
      }
    );

    describe('when the node does not return the events of a block', () => {
      const internalError = new Error('State already discarded');
      const status = (type: 'InBlock' | 'Finalized'): SubmittableResult['status'] =>
        dsMockUtils.createMockExtrinsicStatus(
          type === 'InBlock'
            ? { InBlock: dsMockUtils.createMockHash('0xblock') }
            : { Finalized: dsMockUtils.createMockHash('0xblock') }
        );
      const receipt = (type: 'InBlock' | 'Finalized', error?: Error): SubmittableResult =>
        new SubmittableResult({
          status: status(type),
          txHash: dsMockUtils.createMockHash('0x01'),
          txIndex: 1,
          ...(error && { internalError: error }),
        });
      const mockReceipts = (...receipts: SubmittableResult[]): void => {
        extrinsic.send = jest.fn(callback => {
          receipts.forEach(result => setImmediate(() => callback(result)));

          return Promise.resolve(jest.fn());
        });
      };

      it.each([{}, { watchTimeout: 5000 }])(
        'should not report success if that is the finalized block: %p',
        async opts => {
          jest.spyOn(context, 'getLatestBlock').mockResolvedValue(new BigNumber(42));
          mockReceipts(receipt('InBlock', internalError), receipt('Finalized', internalError));

          const error = await network
            .submitEthTransaction('0xrawsigned', opts)
            .then(() => 'resolved')
            .catch(err => err);

          expect(error).toEqual(
            expect.objectContaining({
              code: ErrorCode.TransactionTimeout,
              message: expect.stringContaining('should not be submitted again'),
              data: expect.objectContaining({
                error: internalError,
                transactionHash: expect.any(String),
                blockHash: '0xblock',
                ...('watchTimeout' in opts && { startingBlock: new BigNumber(42) }),
              }),
            })
          );
        }
      );

      it('should return where the transaction is if only the finalized block could be read', async () => {
        jest.spyOn(baseUtils, 'getExtrinsicFailure').mockReturnValue(undefined);
        mockReceipts(receipt('InBlock', internalError), receipt('Finalized'));

        const { blockHash, transactionIndex } = await network.submitEthTransaction('0xrawsigned');

        expect(blockHash).toBe('0xblock');
        expect(transactionIndex).toEqual(new BigNumber(1));
      });

      it('should report a failure that is first seen in the finalized block', async () => {
        const failure = new PolymeshError({ code: ErrorCode.TransactionReverted });
        jest
          .spyOn(baseUtils, 'getExtrinsicFailure')
          .mockImplementation(({ isFinalized }) => (isFinalized ? failure : undefined));
        mockReceipts(receipt('InBlock', internalError), receipt('Finalized'));

        await expect(network.submitEthTransaction('0xrawsigned')).rejects.toThrow(failure);
      });
    });

    it('should stop applying broadcastTimeout once the node has acknowledged the transaction', async () => {
      extrinsic.send = jest.fn().mockResolvedValue(jest.fn());

      await expect(
        network.submitEthTransaction('0xrawsigned', { broadcastTimeout: 5, watchTimeout: 30 })
      ).rejects.toThrow('was broadcast but was not found');
    });

    it('should wait briefly for the block read so the timeout error says where to resume', async () => {
      extrinsic.send = jest.fn().mockResolvedValue(jest.fn());
      jest
        .spyOn(context, 'getLatestBlock')
        .mockReturnValueOnce(
          new Promise(resolve => setTimeout(() => resolve(new BigNumber(42)), 20))
        );

      const error = await network
        .submitEthTransaction('0xrawsigned', { watchTimeout: 5 })
        .catch(err => err);

      expect(error.data).toEqual(expect.objectContaining({ startingBlock: new BigNumber(42) }));
    });

    it('should give up on a stalled block read rather than delay the timeout error', async () => {
      jest.useFakeTimers();

      try {
        extrinsic.send = jest.fn().mockResolvedValue(jest.fn());
        jest.spyOn(context, 'getLatestBlock').mockReturnValueOnce(new Promise(noop));

        const submitting = network
          .submitEthTransaction('0xrawsigned', { watchTimeout: 5 })
          .catch(err => err);

        await jest.advanceTimersByTimeAsync(1005);

        const error = await submitting;

        expect(error.code).toBe(ErrorCode.TransactionTimeout);
        expect(error.data.startingBlock).toBeUndefined();
      } finally {
        jest.useRealTimers();
      }
    });

    it('should include the block hash as a hint once the transaction is in a block', async () => {
      dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: MockTxStatus.InBlock });

      const error = await network
        .submitEthTransaction('0xrawsigned', { watchTimeout: 30 })
        .catch(err => err);

      expect(error.message).toContain('was broadcast but was not found');
      expect(error.data.blockHash).toEqual(expect.any(String));
    });
  });

  describe('method: watchTransaction', () => {
    let findSpy: jest.SpyInstance;

    const fakeReceipt = new SubmittableResult({
      blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
      status: dsMockUtils.createMockExtrinsicStatus({
        Finalized: dsMockUtils.createMockHash('blockHash'),
      }),
      txHash: dsMockUtils.createMockHash('txHash'),
      txIndex: 1,
    });

    beforeEach(() => {
      context.supportsSubscription.mockReturnValue(false);
      jest.spyOn(baseUtils, 'getExtrinsicFailure').mockReturnValue(undefined);
      findSpy = jest
        .spyOn(baseUtils, 'findTxWithMiddleware')
        .mockClear()
        .mockResolvedValue(undefined);
      context.createType.mockImplementation((_, value) => value as Codec);
    });

    it('should not search the chain for a transaction the middleware found', async () => {
      findSpy.mockResolvedValue(fakeReceipt);
      const pollSpy = jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockClear()
        .mockResolvedValue(fakeReceipt);

      const result = await network.watchTransaction({
        startingBlock: new BigNumber(100),
        txHash: '0xtxhash',
      });

      expect(result.result).toBe(fakeReceipt);
      expect(pollSpy).not.toHaveBeenCalled();
    });

    it('should stop searching the chain once the wait has ended', async () => {
      findSpy.mockReturnValue(new Promise(noop));
      const pollSpy = jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockClear()
        .mockReturnValue(new Promise(noop));

      await expect(
        network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
          timeout: 10,
        })
      ).rejects.toThrow('not found in a finalized block');

      expect(pollSpy.mock.calls[0]![3]!.signal!.aborted).toBe(true);
    });

    describe('with a middleware that is slow to answer', () => {
      let answer: (value: unknown) => void;

      beforeEach(() => {
        jest.useFakeTimers();
        findSpy.mockReturnValue(
          new Promise(resolve => {
            answer = resolve;
          })
        );
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      it('should search the chain after a short head start', async () => {
        const pollSpy = jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockClear()
          .mockResolvedValue(fakeReceipt);

        const watching = network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
          timeout: 4500,
        });

        await jest.advanceTimersByTimeAsync(999);
        expect(pollSpy).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(1);
        expect((await watching).result).toBe(fakeReceipt);
      });

      it('should leave half of a short timeout to the chain', async () => {
        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockClear()
          .mockResolvedValue(fakeReceipt);

        const watching = network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
          timeout: 600,
        });

        await jest.advanceTimersByTimeAsync(300);

        expect((await watching).result).toBe(fakeReceipt);
      });

      it('should take a late answer if the chain has not found the transaction yet', async () => {
        const pollSpy = jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockClear()
          .mockReturnValue(new Promise(noop));

        const watching = network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
        });

        await jest.advanceTimersByTimeAsync(1000);
        answer(fakeReceipt);

        expect((await watching).result).toBe(fakeReceipt);
        expect(pollSpy.mock.calls[0]![3]!.signal!.aborted).toBe(true);
      });

      it('should keep searching the chain if the late answer has nothing', async () => {
        let find: (value: SubmittableResult) => void = noop;
        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockClear()
          .mockReturnValue(
            new Promise(resolve => {
              find = resolve;
            })
          );

        const watching = network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
        });

        await jest.advanceTimersByTimeAsync(1000);
        answer(undefined);
        await jest.advanceTimersByTimeAsync(1000);
        find(fakeReceipt);

        expect((await watching).result).toBe(fakeReceipt);
      });
    });

    it('should ask the middleware for the hash as the chain spells it', async () => {
      when(context.createType)
        .calledWith('Hash', '0xTXHASH')
        .mockReturnValue(dsMockUtils.createMockHash('0xtxhash'));
      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

      await network.watchTransaction({ startingBlock: new BigNumber(100), txHash: '0xTXHASH' });

      expect(findSpy.mock.calls.at(-1)![0]).toBe('0xtxhash');
    });

    it('should locate a native transaction by its extrinsic hash', async () => {
      const matcher = jest.fn();
      const hashMatcherSpy = jest.spyOn(baseUtils, 'extrinsicHashMatcher').mockReturnValue(matcher);
      const pollSpy = jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockResolvedValue(fakeReceipt);

      const result = await network.watchTransaction({
        startingBlock: new BigNumber(100),
        txHash: '0xtxhash',
      });

      expect(hashMatcherSpy).toHaveBeenCalled();
      expect(pollSpy).toHaveBeenCalledWith(
        matcher,
        new BigNumber(100),
        context,
        { signal: expect.any(AbortSignal), progress: {} },
        undefined
      );
      expect(result).toEqual({
        blockHash: 'blockHash',
        transactionHash: '0xtxhash',
        transactionIndex: new BigNumber(1),
        result: fakeReceipt,
      });
    });

    it('should match an Ethereum transaction by its payload rather than its extrinsic hash', async () => {
      /*
       * a wallet-broadcast transaction rides on chain as an unsigned `revive.ethTransact`, whose
       *   extrinsic hash the wallet never saw — only the keccak of the payload correlates it
       */
      const matcher = jest.fn();
      const keccakMatcherSpy = jest
        .spyOn(ethTransactionUtils, 'ethTransactKeccakMatcher')
        .mockReturnValue(matcher);
      // spies persist across tests in this file, so only calls made from here on count
      const hashMatcherSpy = jest.spyOn(baseUtils, 'extrinsicHashMatcher').mockClear();
      const pollSpy = jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockResolvedValue(fakeReceipt);

      await network.watchTransaction({
        startingBlock: new BigNumber(100),
        txHash: '0xethtxhash',
        isEthTxHash: true,
      });

      expect(keccakMatcherSpy).toHaveBeenCalledWith('0xethtxhash');
      expect(hashMatcherSpy).not.toHaveBeenCalled();
      expect(findSpy).not.toHaveBeenCalled();
      expect(pollSpy).toHaveBeenCalledWith(
        matcher,
        new BigNumber(100),
        context,
        { signal: expect.any(AbortSignal), progress: {} },
        undefined
      );
    });

    it('should subscribe rather than poll when the connection supports it', async () => {
      context.supportsSubscription.mockReturnValue(true);

      const subscribeSpy = jest
        .spyOn(baseUtils, 'subscribeForTransactionFinalization')
        .mockResolvedValue(fakeReceipt);

      await network.watchTransaction({
        startingBlock: new BigNumber(100),
        txHash: '0xtxhash',
      });

      expect(subscribeSpy).toHaveBeenCalled();
    });

    it('should return the MultiSig proposal the transaction created', async () => {
      const receipt = Object.assign(Object.create(fakeReceipt), {
        filterRecords: (mod: string, eventName: string) =>
          mod === 'multiSig' && eventName === 'ProposalAdded'
            ? [
                {
                  event: {
                    data: [
                      undefined,
                      dsMockUtils.createMockAccountId(DUMMY_ACCOUNT_ID),
                      dsMockUtils.createMockU64(new BigNumber(7)),
                    ],
                  },
                },
              ]
            : [],
      });
      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(receipt);

      const { proposal } = await network.watchTransaction({
        startingBlock: new BigNumber(100),
        txHash: '0xtxhash',
      });

      expect(proposal?.id).toEqual(new BigNumber(7));
      expect(proposal?.multiSig.address).toBe(DUMMY_ACCOUNT_ID);
    });

    it('should report each inclusion and its outcome to onInBlock', async () => {
      const error = new PolymeshError({ code: ErrorCode.TransactionReverted, message: 'failed' });
      const blockNumber = new BigNumber(100);

      jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockImplementation((_matcher, _startingBlock, _context, _pollOptions, report) => {
          report?.({ blockHash: 'firstHash', blockNumber, txIndex: 1, error });
          report?.({ blockHash: 'secondHash', blockNumber, txIndex: 2 });

          return Promise.resolve(fakeReceipt);
        });

      const onInBlock = jest.fn();

      await network.watchTransaction({
        startingBlock: new BigNumber(100),
        txHash: '0xtxhash',
        onInBlock,
      });

      expect(onInBlock.mock.calls).toEqual([
        [{ blockHash: 'firstHash', blockNumber, transactionIndex: new BigNumber(1), error }],
        [{ blockHash: 'secondHash', blockNumber, transactionIndex: new BigNumber(2) }],
      ]);
    });

    it('should bound the search by the timeout alone, and stop it when the timeout expires', async () => {
      const pollSpy = jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockReturnValue(new Promise(noop) as never);

      await expect(
        network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
          timeout: 5,
        })
      ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));

      const [, , , pollOptions] = pollSpy.mock.calls[pollSpy.mock.calls.length - 1] ?? [];

      expect(pollOptions?.maxAttempts).toBe(Infinity);
      expect(pollOptions?.signal?.aborted).toBe(true);
    });

    it('should not call onInBlock after it has timed out', async () => {
      let report: ((info: baseUtils.TransactionInclusionInfo) => void) | undefined;

      jest
        .spyOn(baseUtils, 'subscribeForTransactionFinalization')
        .mockImplementation((_matcher, _startingBlock, _context, reportInclusion) => {
          report = reportInclusion;

          return new Promise(noop);
        });
      context.supportsSubscription.mockReturnValue(true);

      const onInBlock = jest.fn();

      await expect(
        network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
          timeout: 5,
          onInBlock,
        })
      ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));

      expect(report).toBeDefined();
      report?.({ blockHash: 'someHash', blockNumber: new BigNumber(100), txIndex: 1 });

      expect(onInBlock).not.toHaveBeenCalled();
    });

    it('should throw a TransactionTimeout if the transaction is not found in time', async () => {
      jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockReturnValue(new Promise(noop) as never);

      await expect(
        network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
          timeout: 5,
        })
      ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));
    });

    it('should say where to resume from when the search gives up after its default wait', async () => {
      jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockImplementation((_matcher, _startingBlock, _context, opts) => {
          opts!.progress!.lastError = 'bad gateway';

          return Promise.reject(
            new PolymeshError({ code: ErrorCode.TransactionTimeout, message: 'not found' })
          );
        });

      const startingBlock = new BigNumber(100);

      const error = await network
        .watchTransaction({ startingBlock, txHash: '0xtxhash' })
        .catch((err: PolymeshError) => err);

      expect(error).toEqual(
        expect.objectContaining({
          code: ErrorCode.TransactionTimeout,
          data: { error: 'bad gateway', txHash: '0xtxhash', startingBlock, timeout: undefined },
        })
      );
    });

    it('should say how far it read when it stops', async () => {
      const lastCheckedBlock = new BigNumber(120);

      jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockImplementation((_matcher, _startingBlock, _context, opts) => {
          opts!.progress!.lastCheckedBlock = lastCheckedBlock;

          return new Promise(noop) as never;
        });

      await expect(
        network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
          timeout: 5,
        })
      ).rejects.toThrow(
        expect.objectContaining({ data: expect.objectContaining({ lastCheckedBlock }) })
      );
    });

    it('should search without a bound when the timeout is Infinity', async () => {
      const pollSpy = jest
        .spyOn(baseUtils, 'pollForTransactionFinalization')
        .mockResolvedValue(fakeReceipt);

      // a timer given `Infinity` fires at once, which would reject this
      await expect(
        network.watchTransaction({
          startingBlock: new BigNumber(100),
          txHash: '0xtxhash',
          timeout: Infinity,
        })
      ).resolves.toEqual(expect.objectContaining({ transactionHash: '0xtxhash' }));
      expect(pollSpy.mock.lastCall?.[3]?.maxAttempts).toBe(Infinity);
    });

    it('should throw if the located transaction failed on chain', async () => {
      const revertError = new PolymeshError({
        code: ErrorCode.TransactionReverted,
        message: 'identity.AlreadyLinked: One secondary or primary key can only belong to one DID',
      });

      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);
      jest.spyOn(baseUtils, 'getExtrinsicFailure').mockReturnValue(revertError);

      await expect(
        network.watchTransaction({ startingBlock: new BigNumber(100), txHash: '0xtxhash' })
      ).rejects.toThrowError(revertError);
    });
  });

  describe('method: decodeCall', () => {
    it('should decode a SCALE-encoded call into its tag, arguments and human readable form', () => {
      const tag = TxTags.identity.SelfRegisterDid;
      const args = [{ name: 'foo', type: 'Text' }] as unknown as TransactionArgument[];
      const humanReadable = { method: 'selfRegisterDid', section: 'identity' };

      jest.spyOn(utilsConversionModule, 'transactionHexToTxTag').mockReturnValue(tag);
      context.getTransactionArguments.mockReturnValue(args);
      when(context.createType)
        .calledWith('Call', '0x0719')
        .mockReturnValue({ toHuman: () => humanReadable } as unknown as GenericExtrinsic);

      const result = network.decodeCall('0x0719');

      expect(result).toEqual({ tag, args, humanReadable });
    });
  });

  describe('method: supportsConfidentialAssets', () => {
    it('should return false if confidentialAsset storage is not defined', () => {
      const result = network.supportsConfidentialAssets();

      expect(result).toEqual(false);
    });

    it('should return true if confidentialAsset storage is defined', () => {
      dsMockUtils.createQueryMock('confidentialAsset', 'someQuery');
      const result = network.supportsConfidentialAssets();

      expect(result).toEqual(true);
    });
  });

  describe('method: supportsSubscription', () => {
    it('should return if subscription is supported', () => {
      const result = network.supportsSubscription();

      expect(result).toEqual(true);
    });
  });
});
