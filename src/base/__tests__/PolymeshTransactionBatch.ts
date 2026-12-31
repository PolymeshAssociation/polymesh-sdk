import { ISubmittableResult, Signer as PolkadotSigner } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';
import { noop } from 'lodash';

import { Context, MultiSig, PolymeshTransaction, PolymeshTransactionBatch } from '~/internal';
import { fakePromise } from '~/testUtils';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { SubmissionOpts, TransactionStatus, TxTags } from '~/types';
import { PolymeshTx } from '~/types/internal';
import { tuple } from '~/types/utils';
import { DUMMY_ACCOUNT_ID } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

describe('Polymesh Transaction Batch class', () => {
  let context: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance({
      balance: {
        free: new BigNumber(100000),
        locked: new BigNumber(0),
        total: new BigNumber(100000),
      },
    });
  });

  const txSpec = {
    signingAddress: 'signingAddress',
    signer: 'signer' as PolkadotSigner,
    mortality: { immortal: false } as const,
  };

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  describe('method: toTransactionSpec', () => {
    it('should return the tx spec of a transaction', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('FOO');
      const resolver = (): number => 1;
      const transformer = (): number => 2;
      const paidForBy = entityMockUtils.getIdentityInstance();

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions: [
            { transaction, args, fee: new BigNumber(100), feeMultiplier: new BigNumber(10) },
          ],
          resolver,
          transformer,
          paidForBy,
        },
        context
      );

      expect(PolymeshTransactionBatch.toTransactionSpec(tx)).toEqual({
        multiSigOpts: {},
        actsAsSigningKey: false,
        resolver,
        transformer,
        multiSig: null,
        paidForBy,
        transactions: [
          {
            transaction,
            args,
            feeMultiplier: new BigNumber(10),
            fee: new BigNumber(100),
          },
        ],
      });
    });
  });

  describe('get: transactions', () => {
    it('should return transactions and their arguments', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('A_TICKER');

      const transactions = [
        {
          transaction,
          args,
        },
      ];

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions,
          resolver: undefined,
        },
        context
      );

      const expectedResult = [
        {
          tag: TxTags.asset.RegisterUniqueTicker,
          args,
        },
      ];

      expect(tx.transactions).toEqual(expectedResult);
    });
  });

  describe('method: run', () => {
    beforeAll(() => {
      dsMockUtils.createRpcMock('chain', 'getBlock', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: {
            header: {
              number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(1))),
              parentHash: 'hash',
              stateRoot: 'hash',
              extrinsicsRoot: 'hash',
            },
            extrinsics: undefined,
          },
        }),
      });
    });
    it('should execute the underlying transaction with the provided arguments, setting the tx and block hash when finished', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const batchMock = dsMockUtils.createTxMock('utility', 'batchAll', { autoResolve: false });
      const args = tuple('A_TICKER');

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions: [
            {
              transaction,
              args,
            },
          ],
          resolver: undefined,
        },
        context
      );

      tx.run().catch(noop);

      await fakePromise(2);

      dsMockUtils.updateTxStatus(batchMock, dsMockUtils.MockTxStatus.InBlock);

      await fakePromise();

      dsMockUtils.updateTxStatus(batchMock, dsMockUtils.MockTxStatus.Succeeded);

      await fakePromise();

      expect(transaction).toHaveBeenCalledWith(...args);
      expect(tx.blockHash).toBeDefined();
      expect(tx.blockNumber).toBeDefined();
      expect(tx.txHash).toBeDefined();
      expect(tx.status).toBe(TransactionStatus.Succeeded);
    });

    it('should throw an error when one of the transactions in the batch fails', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const batchMock = dsMockUtils.createTxMock('utility', 'batchAll', {
        autoResolve: false,
      });
      const args = tuple('ANOTHER_TICKER');

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions: [
            {
              transaction,
              args,
            },
          ],
          resolver: undefined,
        },
        context
      );
      const runPromise = tx.run();

      await fakePromise(2);

      dsMockUtils.updateTxStatus(batchMock, dsMockUtils.MockTxStatus.BatchInterrupted);

      await expect(runPromise).rejects.toThrow('Unknown error');
      expect(tx.status).toBe(TransactionStatus.Failed);
    });
  });

  describe('method: supportsSubsidy', () => {
    it('should return true if all batch transaction can be subsidized', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('A_TICKER');

      const transactions = [
        {
          transaction,
          args,
        },
      ];

      context.supportsSubsidy.mockReturnValueOnce(true);

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions,
          resolver: undefined,
        },
        context
      );

      expect(tx.supportsSubsidy()).toBe(true);
    });

    it('should return false if batch has more than permissible max length', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('A_TICKER');

      const transactions = [
        {
          transaction,
          args,
        },
        {
          transaction,
          args,
        },
        {
          transaction,
          args,
        },
        {
          transaction,
          args,
        },
        {
          transaction,
          args,
        },
        {
          transaction,
          args,
        },
        {
          transaction,
          args,
        },
        {
          transaction,
          args,
        },
      ];

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions,
          resolver: undefined,
        },
        context
      );

      expect(tx.supportsSubsidy()).toBe(false);
    });

    it('should return false if one or more transactions in the batch cannot be subsidized', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('A_TICKER');

      const transactions = [
        {
          transaction,
          args,
        },
        {
          transaction: dsMockUtils.createTxMock('multisig', 'addAdmin'),
          args: tuple('SOME_DID'),
        },
      ];

      context.supportsSubsidy.mockReturnValueOnce(true).mockReturnValueOnce(false);

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions,
          resolver: undefined,
        },
        context
      );

      expect(tx.supportsSubsidy()).toBe(false);
    });

    describe('when the batch manages subsidies', () => {
      const buildBatch = (multiSig: MultiSig | null = null): PolymeshTransactionBatch<void> => {
        dsMockUtils.createTxMock('utility', 'batchAll');

        return new PolymeshTransactionBatch<void>(
          {
            ...txSpec,
            transactions: [
              {
                transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
                args: tuple('A_TICKER'),
              },
              {
                transaction: dsMockUtils.createTxMock('relayer', 'approveSubsidy'),
                args: tuple('someAddress', 1),
              },
            ],
            resolver: undefined,
            multiSig,
          },
          context
        );
      };

      beforeEach(() => {
        const balance = {
          free: new BigNumber(100000),
          locked: new BigNumber(0),
          total: new BigNumber(100000),
        };
        entityMockUtils.configureMocks({ accountOptions: { getBalance: balance } });
        context = dsMockUtils.getContextInstance({
          balance,
          subsidy: {
            subsidy: entityMockUtils.getSubsidyInstance(),
            allowance: new BigNumber(1000),
          },
        });
      });

      it('should return false, and running it should name the transactions that do', async () => {
        const tx = buildBatch();

        expect(tx.supportsSubsidy()).toBe(false);

        await expect(tx.run()).rejects.toMatchObject({
          message: 'Some of the transactions cannot be run by a subsidized Account',
          data: { transactions: [{ tag: TxTags.relayer.ApproveSubsidy }] },
        });
      });

      it('should still run once split', async () => {
        const [first, second] = buildBatch().splitTransactions();

        await first!.run();
        await second!.run();

        expect(second!.status).toBe(TransactionStatus.Succeeded);
      });

      it('should return true for a proposal, and only check the allowance when it is made', async () => {
        dsMockUtils.createTxMock('multiSig', 'createProposal', {
          gas: dsMockUtils.createMockBalance(new BigNumber(2000000000)),
        });
        const tx = buildBatch(entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID }));

        expect(tx.supportsSubsidy()).toBe(true);
        await expect(tx.runAsProposal()).rejects.toThrow(
          "Insufficient subsidy allowance to pay this transaction's fees"
        );
      });
    });
  });

  describe('method: splitTransactions', () => {
    it('should return an array of the individual transactions in the batch', async () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const tx2 = dsMockUtils.createTxMock('asset', 'createAsset');
      const args = tuple('A_TICKER');

      const transactions = [
        {
          transaction: tx1,
          args,
        },
        {
          transaction: tx2,
          args,
        },
      ];

      const batch1 = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions,
          resolver: (): number => 1,
        },
        context
      );

      const splitTransactions1 = batch1.splitTransactions();

      expect(splitTransactions1.length).toBe(2);

      const result1a = await splitTransactions1[0]!.run();
      const result1b = await splitTransactions1[1]!.run();

      expect(result1a).toBe(undefined);
      expect(result1b).toBe(1);

      const batch2 = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions,
          resolver: 'foo',
          transformer: (): string => 'bar',
        },
        context
      );

      const splitTransactions2 = batch2.splitTransactions();

      expect(splitTransactions2.length).toBe(2);

      const result2a = await splitTransactions2[0]!.run();
      const result2b = await splitTransactions2[1]!.run();

      expect(result2a).toBe(undefined);
      expect(result2b).toBe('bar');
    });

    it('should keep whether a MultiSig signer acts as its own key', () => {
      const transaction = dsMockUtils.createTxMock('staking', 'chill');

      const batch = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions: [
            { transaction, args: [] },
            { transaction, args: [] },
          ],
          resolver: undefined,
          actsAsSigningKey: true,
        },
        context
      );

      const specs = batch
        .splitTransactions()
        .map(tx => PolymeshTransaction.toTransactionSpec(tx as PolymeshTransaction<unknown>));

      expect(specs.map(({ actsAsSigningKey }) => actsAsSigningKey)).toEqual([true, true]);
    });

    it('should ensure transactions are run in the same order as they come in the batch', () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const tx2 = dsMockUtils.createTxMock('asset', 'createAsset');
      const args = tuple('A_TICKER');

      const transactions = [
        {
          transaction: tx1,
          args,
        },
        {
          transaction: tx2,
          args,
        },
      ];

      const batch = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions,
          resolver: (): number => 1,
        },
        context
      );

      const splitTransactions = batch.splitTransactions();

      expect(() => splitTransactions[1]!.run()).toThrow(
        'Transactions resulting from splitting a batch must be run in order'
      );
    });

    describe('when broadcasting, or with options given to the batch', () => {
      const makeBatch = (
        opts: { submission?: SubmissionOpts; preRunValidation?: jest.Mock } = {}
      ): PolymeshTransactionBatch<number, number, [[string], [string]]> =>
        new PolymeshTransactionBatch(
          {
            ...txSpec,
            ...opts,
            transactions: [
              {
                transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
                args: tuple('A_TICKER'),
              },
              {
                transaction: dsMockUtils.createTxMock('asset', 'createAsset'),
                args: tuple('A_TICKER'),
              },
            ],
            resolver: (): number => 1,
          },
          context
        );

      it('should ensure transactions are broadcast in the same order as they come in the batch', async () => {
        const [first, second] = makeBatch().splitTransactions();

        await expect(second!.broadcast()).rejects.toThrow(
          'Transactions resulting from splitting a batch must be run in order'
        );

        await first!.run();

        const handle = { txHash: '0x01', watch: jest.fn() };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        jest.spyOn(second as any, 'broadcastAndTrack').mockResolvedValue(handle);

        await expect(second!.broadcast()).resolves.toBe(handle);
      });

      it('should keep the submission options of the batch', () => {
        const submission = { broadcastTimeout: 1000, watchTimeout: 2000 };

        makeBatch({ submission })
          .splitTransactions()
          .forEach(tx => expect(tx).toHaveProperty('submissionOpts', submission));
      });

      it('should run the validation of the batch once, before the first transaction', async () => {
        const preRunValidation = jest.fn().mockResolvedValue(undefined);
        const [first, second] = makeBatch({ preRunValidation }).splitTransactions();

        await first!.run();

        expect(preRunValidation).toHaveBeenCalledTimes(1);
        expect(preRunValidation).toHaveBeenCalledWith({
          asProposal: false,
          getTotalFees: expect.any(Function),
        });

        await second!.run();

        expect(preRunValidation).toHaveBeenCalledTimes(1);
      });

      it('should not run any transaction if the validation of the batch fails', async () => {
        const preRunValidation = jest.fn().mockRejectedValue(new Error('not enough balance'));
        const [first, second] = makeBatch({ preRunValidation }).splitTransactions();

        await expect(first!.run()).rejects.toThrow('not enough balance');
        expect(() => second!.run()).toThrow(
          'Transactions resulting from splitting a batch must be run in order'
        );
      });
    });

    describe('when the signing Account is a MultiSig signer', () => {
      const expiry = new Date('2100-01-01');
      let multiSig: MultiSig;
      let createProposal: PolymeshTx<unknown[]>;
      let batch: PolymeshTransactionBatch<number, number, [[string], [string]]>;

      beforeEach(() => {
        multiSig = entityMockUtils.getMultiSigInstance({
          address: DUMMY_ACCOUNT_ID,
          getPayer: entityMockUtils.getIdentityInstance({
            getPrimaryAccount: {
              account: entityMockUtils.getAccountInstance({
                getBalance: {
                  total: new BigNumber(1000),
                  free: new BigNumber(1000),
                  locked: new BigNumber(0),
                },
              }),
            },
          }),
        });
        createProposal = dsMockUtils.createTxMock('multiSig', 'createProposal');

        const filterEventRecordsSpy: jest.SpyInstance = jest.spyOn(
          utilsInternalModule,
          'filterEventRecords'
        );
        when(filterEventRecordsSpy)
          .calledWith(expect.anything(), 'multiSig', 'ProposalExecuted', true)
          .mockReturnValue([]);
        when(filterEventRecordsSpy)
          .calledWith(expect.anything(), 'multiSig', 'ProposalAdded')
          .mockReturnValue([
            dsMockUtils.createMockIEvent([
              undefined,
              undefined,
              dsMockUtils.createMockU64(new BigNumber(3)),
            ]),
          ]);

        batch = new PolymeshTransactionBatch(
          {
            ...txSpec,
            multiSig,
            multiSigOpts: { expiry },
            transactions: [
              {
                transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
                args: tuple('A_TICKER'),
              },
              {
                transaction: dsMockUtils.createTxMock('asset', 'createAsset'),
                args: tuple('A_TICKER'),
              },
            ],
            resolver: (): number => 1,
          },
          context
        );
      });

      afterEach(() => {
        jest.restoreAllMocks();
      });

      it('should return transactions that are proposals to the MultiSig', async () => {
        const rawExpiry = dsMockUtils.createMockMoment(new BigNumber(expiry.getTime()));
        jest.spyOn(utilsConversionModule, 'dateToMoment').mockReturnValue(rawExpiry);
        const rawMultiSigAddress = dsMockUtils.createMockAccountId(DUMMY_ACCOUNT_ID);
        jest.spyOn(utilsConversionModule, 'stringToAccountId').mockReturnValue(rawMultiSigAddress);

        const splitTransactions = batch.splitTransactions();

        expect(splitTransactions.every(tx => tx.multiSig === multiSig)).toBe(true);

        await expect(splitTransactions[0]!.run()).rejects.toThrow(
          '`.run` cannot be used with a MultiSig signer. `.runAsProposal` should be called instead'
        );

        const proposal = await batch.splitTransactions()[0]!.runAsProposal();

        expect(proposal.id).toEqual(new BigNumber(3));
        expect(createProposal).toHaveBeenCalledWith(
          rawMultiSigAddress,
          expect.anything(),
          rawExpiry
        );
      });

      it('should ensure the proposals are made in the same order as they come in the batch', async () => {
        const [first, second] = batch.splitTransactions();

        await expect(second!.runAsProposal()).rejects.toThrow(
          'Transactions resulting from splitting a batch must be run in order'
        );

        await first!.runAsProposal();

        await expect(second!.runAsProposal()).resolves.toBeDefined();
      });

      describe('when one signature is enough, so a proposal is also executed', () => {
        const orderError = 'Transactions resulting from splitting a batch must be run in order';

        const mockExecution = (isErr: boolean): void => {
          when(utilsInternalModule.filterEventRecords as unknown as jest.SpyInstance)
            .calledWith(expect.anything(), 'multiSig', 'ProposalExecuted', true)
            .mockReturnValue([
              dsMockUtils.createMockIEvent([undefined, undefined, undefined, { isErr }]),
            ]);
        };

        it('should refuse the next one if it failed', async () => {
          mockExecution(true);
          const [first, second] = batch.splitTransactions();

          await expect(first!.runAsProposal()).resolves.toBeDefined();
          await expect(second!.runAsProposal()).rejects.toThrow(orderError);
        });

        it('should refuse the next one if it was broadcast and failed', async () => {
          mockExecution(true);
          const [first, second] = batch.splitTransactions();
          const watch = jest.fn().mockResolvedValue(entityMockUtils.getMultiSigProposalInstance());
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          jest.spyOn(first as any, 'broadcastAndTrack').mockResolvedValue({ watch });
          first!.receipt = {} as ISubmittableResult;

          await (await first!.broadcastAsProposal()).watch();
          await expect(second!.runAsProposal()).rejects.toThrow(orderError);
        });

        it('should allow the next one if it succeeded', async () => {
          mockExecution(false);
          const [first, second] = batch.splitTransactions();

          await first!.runAsProposal();
          await expect(second!.runAsProposal()).resolves.toBeDefined();
        });
      });

      it('should ensure the proposals are broadcast in the same order as they come in the batch', async () => {
        const [, second] = batch.splitTransactions();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const broadcastSpy = jest.spyOn(second as any, 'broadcastAndTrack').mockResolvedValue({});

        await expect(second!.broadcastAsProposal()).rejects.toThrow(
          'Transactions resulting from splitting a batch must be run in order'
        );
        expect(broadcastSpy).not.toHaveBeenCalled();
      });

      it('should count a proposal that was broadcast once it has been watched', async () => {
        const [first, second] = batch.splitTransactions();
        const proposal = entityMockUtils.getMultiSigProposalInstance();
        const watch = jest.fn().mockResolvedValue(proposal);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        jest.spyOn(first as any, 'broadcastAndTrack').mockResolvedValue({ txHash: '0x01', watch });

        const handle = await first!.broadcastAsProposal();

        await expect(second!.runAsProposal()).rejects.toThrow(
          'Transactions resulting from splitting a batch must be run in order'
        );

        await expect(handle.watch({ timeout: 5000 })).resolves.toBe(proposal);
        expect(watch).toHaveBeenCalledWith({ timeout: 5000 });

        await expect(second!.runAsProposal()).resolves.toBeDefined();
      });
    });
  });
});
