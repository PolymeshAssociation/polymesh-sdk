import { SubmittableResult } from '@polkadot/api';
import { Balance } from '@polkadot/types/interfaces';
import { Signer as PolkadotSigner } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';
import { noop } from 'lodash';

import * as baseUtils from '~/base/utils';
import {
  Context,
  MultiSigProposal,
  PolymeshError,
  PolymeshTransaction,
  PolymeshTransactionBase,
  PolymeshTransactionBatch,
} from '~/internal';
import { latestBlockQuery } from '~/middleware/queries/common';
import { fakePromise, fakePromises } from '~/testUtils';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { createMockSigningPayload, MockTxStatus } from '~/testUtils/mocks/dataSources';
import { Mocked } from '~/testUtils/types';
import {
  Account,
  ErrorCode,
  Identity,
  MultiSig,
  PayingAccountType,
  TransactionStatus,
  TxTags,
} from '~/types';
import { tuple } from '~/types/utils';
import { DUMMY_ACCOUNT_ID, MAX_BATCH_SIZE_SUPPORTING_SUBSIDY } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

describe('Polymesh Transaction Base class', () => {
  let context: Mocked<Context>;

  beforeAll(() => {
    jest.useFakeTimers({
      legacyFakeTimers: true,
    });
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
    isCritical: false,
    fee: new BigNumber(100),
    mortality: { immortal: false } as const,
  };

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
    /*
     * several tests stub `~/base/utils` module functions (`getExtrinsicFailure`,
     *   `pollForTransactionFinalization`). Without this those stubs, and their call counts, leak
     *   into every test that runs afterwards
     */
    jest.restoreAllMocks();
  });

  afterAll(() => {
    jest.useRealTimers();
    dsMockUtils.cleanup();
  });

  describe('method: toTransactionSpec', () => {
    it('should return the base tx spec of a transaction', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('FOO');
      const resolver = (): number => 1;
      const transformer = (): number => 2;
      const paidForBy = entityMockUtils.getIdentityInstance();

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver,
          transformer,
          feeMultiplier: new BigNumber(10),
          paidForBy,
        },
        context
      );

      expect(PolymeshTransactionBase.toTransactionSpec(tx)).toEqual({
        multiSigOpts: {},
        actsAsSigningKey: false,
        multiSig: null,
        resolver,
        transformer,
        paidForBy,
        preRunValidation: undefined,
      });
    });

    it('should include preRunValidation in the returned spec', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('BAR');
      const resolver = (): number => 1;
      const preRunValidation = jest.fn().mockResolvedValue(undefined);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver,
          preRunValidation,
        },
        context
      );

      expect(PolymeshTransactionBase.toTransactionSpec(tx)).toEqual({
        multiSigOpts: {},
        actsAsSigningKey: false,
        multiSig: null,
        resolver,
        transformer: undefined,
        paidForBy: undefined,
        preRunValidation,
      });
    });
  });

  describe('method: run', () => {
    let getBlockMock: jest.Mock;

    beforeEach(() => {
      getBlockMock = dsMockUtils.createRpcMock('chain', 'getBlock');
      getBlockMock.mockResolvedValue(
        dsMockUtils.createMockSignedBlock({
          block: {
            header: {
              number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(1))),
              parentHash: 'hash',
              stateRoot: 'hash',
              extrinsicsRoot: 'hash',
            },
            extrinsics: undefined,
          },
        })
      );
    });

    it('should execute the underlying transaction with the provided arguments, setting the tx and block hash when finished', async () => {
      const transaction = dsMockUtils.createTxMock('utility', 'batchAll', {
        autoResolve: false,
      });
      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('A_TICKER');

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions: [{ transaction: underlyingTx, args }],
          resolver: 3,
        },
        context
      );

      const runPromise = tx.run().catch(noop);

      await fakePromise();

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.InBlock);

      await fakePromise();

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.Succeeded);

      await fakePromise();

      expect(underlyingTx).toHaveBeenCalledWith(...args);
      expect(tx.blockHash).toBeDefined();
      expect(tx.blockNumber).toBeDefined();
      expect(tx.txHash).toBeDefined();
      expect(tx.txIndex).toBeDefined();
      expect(tx.status).toBe(TransactionStatus.Succeeded);

      const result = await runPromise;

      expect(result).toBe(3);
    });

    it('should update the transaction status', async () => {
      const transaction = dsMockUtils.createTxMock('utility', 'batchAll', {
        autoResolve: false,
      });
      const args = tuple('ANOTHER_TICKER');

      const statuses: TransactionStatus[] = [];

      const tx = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions: [
            { transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'), args },
          ],
          resolver: undefined,
        },
        context
      );

      tx.onStatusChange(txr => {
        statuses.push(txr.status);
      });

      expect(tx.status).toBe(TransactionStatus.Idle);

      tx.run().catch(noop);

      await fakePromise();

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.Ready);

      await fakePromise();

      expect(tx.status).toBe(TransactionStatus.Running);

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.Intermediate);

      await fakePromise();

      expect(tx.status).toBe(TransactionStatus.Running);

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.Future);

      await fakePromise();

      expect(tx.status).toBe(TransactionStatus.Future);

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.InBlock);

      await fakePromise();

      expect(tx.status).toBe(TransactionStatus.InBlock);

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.Succeeded);

      expect(statuses).toEqual([
        TransactionStatus.Unapproved,
        TransactionStatus.Running,
        TransactionStatus.Future,
        TransactionStatus.InBlock,
      ]);
    });

    it('should resolve the result if it is a resolver function', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('YET_ANOTHER_TICKER');
      const resolverMock = jest.fn().mockResolvedValue(1);
      const balance = {
        free: new BigNumber(1000000),
        locked: new BigNumber(0),
        total: new BigNumber(1000000),
      };

      const subsidy = entityMockUtils.getSubsidyInstance();
      subsidy.subsidizer = entityMockUtils.getAccountInstance({
        getBalance: balance,
      });

      context = dsMockUtils.getContextInstance({
        subsidy: {
          subsidy,
          allowance: new BigNumber(10000),
        },
        balance,
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: resolverMock,
        },
        context
      );

      await tx.run();

      expect(resolverMock).toHaveBeenCalledTimes(1);
    });

    it('should throw an error if attempting to run a transaction that has already run', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('HOW_MANY_TICKERS_DO_I_NEED');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await tx.run();

      await fakePromise();

      return expect(tx.run()).rejects.toThrow('Cannot re-run a Transaction');
    });

    it('should throw an error when the transaction is aborted', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: dsMockUtils.MockTxStatus.Aborted,
      });
      const args = tuple('IT_HURTS');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
          paidForBy: entityMockUtils.getIdentityInstance({
            getPrimaryAccount: {
              account: entityMockUtils.getAccountInstance({
                getBalance: {
                  free: new BigNumber(10000),
                  locked: new BigNumber(0),
                  total: new BigNumber(10000),
                },
              }),
            },
          }),
        },
        context
      );

      await expect(tx.run()).rejects.toThrow(
        'The transaction was removed from the transaction pool. This might mean that it was malformed (nonce too large/nonce too small/duplicated or invalid transaction)'
      );
      expect(tx.status).toBe(TransactionStatus.Aborted);
    });

    /**
     * A Context that throws on any use of it once `disconnect` is called, as that of a disconnected client does
     */
    const buildClosingContext = (): { closingContext: Context; disconnect: () => void } => {
      let isDisconnected = false;

      return {
        closingContext: new Proxy(context, {
          get: (target, prop: keyof Context): unknown => {
            if (isDisconnected) {
              throw new PolymeshError({ code: ErrorCode.FatalError, message: 'Disconnected' });
            }

            return target[prop];
          },
        }),
        disconnect: (): void => {
          isDisconnected = true;
        },
      };
    };

    it('should still report the block of a transaction that lands in one while the client disconnects', async () => {
      const { closingContext, disconnect } = buildClosingContext();
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      const tx = new PolymeshTransaction(
        { ...txSpec, transaction, args: tuple('LANDS_LATE'), resolver: undefined },
        closingContext
      );

      tx.run().catch(noop);
      await fakePromise(3);

      disconnect();
      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.InBlock);
      await fakePromise();

      expect(tx.status).toBe(TransactionStatus.InBlock);
      expect(tx.blockHash).toBeDefined();
    });

    describe('when the client is disconnected once the transaction was broadcast', () => {
      const disconnected = {
        code: ErrorCode.TransactionTimeout,
        message: expect.stringContaining('The client was disconnected'),
        data: expect.objectContaining({ txHash: expect.any(String) }),
      };
      const buildTx = (
        closingContext: Context,
        resolver: string | (() => Promise<string>)
      ): PolymeshTransaction<string, string, [string]> =>
        new PolymeshTransaction<string, string, [string]>(
          {
            ...txSpec,
            transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
            args: tuple('CLOSES'),
            resolver,
          },
          closingContext
        );

      it('should not call it failed when it is watched afterwards', async () => {
        context.supportsSubscription.mockReturnValue(false);
        const { closingContext, disconnect } = buildClosingContext();
        const tx = buildTx(closingContext, 'value');

        const { watch, txHash, startingBlock } = await tx.broadcast();
        disconnect();

        await expect(watch()).rejects.toMatchObject({
          ...disconnected,
          data: expect.objectContaining({ txHash, startingBlock }),
        });
        expect(tx.status).toBe(TransactionStatus.Running);
        expect(tx.error).toBeUndefined();
      });

      it('should not call it failed while its result is read', async () => {
        const { closingContext, disconnect } = buildClosingContext();
        const tx = buildTx(closingContext, () => {
          disconnect();

          return Promise.resolve(closingContext.ss58Format.toString());
        });

        await expect(tx.run()).rejects.toMatchObject(disconnected);
        expect(tx.status).not.toBe(TransactionStatus.Failed);
        expect(tx.error).toBeUndefined();
      });
    });

    it('should report the failure in the block before rejecting with it', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      const tx = new PolymeshTransaction(
        { ...txSpec, transaction, args: tuple('FAILS_IN_BLOCK'), resolver: undefined },
        context
      );
      const seen: unknown[] = [];
      tx.onStatusChange(({ status, succeededInBlock, error }) =>
        seen.push([status, succeededInBlock, error?.message])
      );

      const runPromise = tx.run();
      await fakePromise(3);

      dsMockUtils.updateTxStatus(
        transaction,
        dsMockUtils.MockTxStatus.Failed,
        dsMockUtils.TxFailReason.BadOrigin
      );

      await expect(runPromise).rejects.toThrow('Bad origin');
      expect(seen.slice(-2)).toEqual([
        [TransactionStatus.InBlock, false, 'Bad origin'],
        [TransactionStatus.Failed, false, 'Bad origin'],
      ]);
    });

    describe('when the node does not return the events of the block', () => {
      const internalError = new Error('bad gateway');

      /**
       * Run a transaction, reporting it in a block with no events and then as final
       */
      const runUnreadable = async (
        finalizedReceipt: Record<string, unknown>
      ): Promise<{
        tx: PolymeshTransaction<undefined, undefined, [string]>;
        seen: unknown[];
        running: Promise<unknown>;
      }> => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
          autoResolve: false,
        });
        const tx = new PolymeshTransaction(
          { ...txSpec, transaction, args: tuple('UNREADABLE'), resolver: undefined },
          context
        );
        const seen: unknown[] = [];
        tx.onStatusChange(({ status, succeededInBlock }) => seen.push([status, succeededInBlock]));

        const running = tx.run();
        running.catch(noop);
        await fakePromise(3);

        const [[, , report]] = (transaction().signAndSend as unknown as jest.Mock).mock.calls;
        const receipt = {
          isCompleted: true,
          txIndex: 1,
          filterRecords: (): unknown[] => [],
          findRecord: (): undefined => undefined,
        };

        report({
          ...receipt,
          isInBlock: true,
          status: { isInBlock: true, asInBlock: 'blockHash' },
          internalError,
        });
        await fakePromise();
        report({
          ...receipt,
          isFinalized: true,
          status: { isFinalized: true, asFinalized: 'blockHash' },
          ...finalizedReceipt,
        });

        return { tx, seen, running };
      };

      it('should not say that it succeeded until the events of the finalized block do', async () => {
        const { tx, seen, running } = await runUnreadable({});

        await expect(running).resolves.toBeUndefined();
        expect(seen).toContainEqual([TransactionStatus.InBlock, undefined]);
        expect(tx.status).toBe(TransactionStatus.Succeeded);
        expect(tx.succeededInBlock).toBe(true);
      });

      it('should reject with a failure first seen in the finalized block', async () => {
        const { tx, running } = await runUnreadable({
          filterRecords: (): unknown[] => [{ event: { data: [{ isBadOrigin: true }] } }],
        });

        await expect(running).rejects.toThrow('Bad origin');
        expect(tx.status).toBe(TransactionStatus.Failed);
        expect(tx.succeededInBlock).toBe(false);
      });

      it('should neither succeed nor fail if the finalized block can not be read either', async () => {
        const { tx, running } = await runUnreadable({ internalError });

        await expect(running).rejects.toThrow(
          expect.objectContaining({
            code: ErrorCode.TransactionTimeout,
            message: expect.stringContaining('is in a finalized block'),
            data: expect.objectContaining({ error: internalError, blockHash: 'blockHash' }),
          })
        );
        expect(tx.status).toBe(TransactionStatus.InBlock);
        expect(tx.succeededInBlock).toBeUndefined();
        expect(tx.error).toBeUndefined();
      });
    });

    it('should throw an error when the transaction fails', async () => {
      let transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      const args = tuple('PLEASE_MAKE_IT_STOP');

      let tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );
      let runPromise = tx.run();

      await fakePromise(3);

      dsMockUtils.updateTxStatus(
        transaction,
        dsMockUtils.MockTxStatus.Failed,
        dsMockUtils.TxFailReason.BadOrigin
      );

      await expect(runPromise).rejects.toThrow('Bad origin');
      expect(tx.status).toBe(TransactionStatus.Failed);

      transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );
      runPromise = tx.run();

      await fakePromise(1);

      dsMockUtils.updateTxStatus(
        transaction,
        dsMockUtils.MockTxStatus.Failed,
        dsMockUtils.TxFailReason.CannotLookup
      );

      await expect(runPromise).rejects.toThrow(
        'Could not lookup information required to validate the transaction'
      );
      expect(tx.status).toBe(TransactionStatus.Failed);

      transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );
      runPromise = tx.run();

      await fakePromise(1);

      dsMockUtils.updateTxStatus(
        transaction,
        dsMockUtils.MockTxStatus.Failed,
        dsMockUtils.TxFailReason.Other
      );

      await expect(runPromise).rejects.toThrow('Unknown error');
      expect(tx.status).toBe(TransactionStatus.Failed);

      transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );
      runPromise = tx.run();

      await fakePromise(1);

      dsMockUtils.updateTxStatus(
        transaction,
        dsMockUtils.MockTxStatus.Failed,
        dsMockUtils.TxFailReason.Module
      );

      await expect(runPromise).rejects.toThrow('someModule.SomeError: This is very bad');
      expect(tx.status).toBe(TransactionStatus.Failed);
    });

    it('should throw an error if there is a problem fetching block data', async () => {
      const message = 'Something went wrong';
      getBlockMock.mockRejectedValue(new Error(message));

      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      const args = tuple('HERE WE ARE AGAIN');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );
      const runPromise = tx.run();

      await fakePromise(1);

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.InBlock);

      await fakePromise();

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.Succeeded);

      return expect(runPromise).rejects.toThrow(message);
    });

    it('should throw an error if there is a problem unsubscribing', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      const args = tuple('I HATE TESTING THESE THINGS');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );
      const runPromise = tx.run();

      await fakePromise(1);

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.InBlock);

      await fakePromise();

      dsMockUtils.updateTxStatus(transaction, dsMockUtils.MockTxStatus.FailedToUnsubscribe);

      return expect(runPromise).rejects.toThrow();
    });

    it('should throw an error when the transaction is rejected', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: dsMockUtils.MockTxStatus.Rejected,
      });
      const args = tuple('THIS_IS_THE_LAST_ONE_I_SWEAR');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await expect(tx.run()).rejects.toThrow('The user canceled the transaction signature');
      expect(tx.status).toBe(TransactionStatus.Rejected);
    });

    it('should throw an error if trying to run a transaction that cannot be subsidized', async () => {
      const notSupportedTransaction = dsMockUtils.createTxMock('staking', 'bond', {
        autoResolve: MockTxStatus.Succeeded,
      });
      const randomArgs = tuple('JUST_KIDDING');

      context = dsMockUtils.getContextInstance({
        subsidy: {
          subsidy: entityMockUtils.getSubsidyInstance(),
          allowance: new BigNumber(1000),
        },
        supportsSubsidy: false,
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: notSupportedTransaction,
          args: randomArgs,
          resolver: undefined,
        },
        context
      );

      await expect(tx.run()).rejects.toThrow(
        'This transaction cannot be run by a subsidized Account'
      );
      expect(tx.status).toBe(TransactionStatus.Failed);

      dsMockUtils.createTxMock('utility', 'batchAll');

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

      const tooLongBatchTransaction = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions,
          resolver: undefined,
        },
        context
      );

      await expect(tooLongBatchTransaction.run()).rejects.toThrow(
        `Batch transactions can only be subsidized with a maximum of ${MAX_BATCH_SIZE_SUPPORTING_SUBSIDY} batched calls`
      );

      const batchWithNotSupportedTransaction = new PolymeshTransactionBatch(
        {
          ...txSpec,
          transactions: [
            {
              transaction: notSupportedTransaction,
              args: randomArgs,
            },
          ],
          resolver: undefined,
        },
        context
      );

      await expect(batchWithNotSupportedTransaction.run()).rejects.toThrow(
        'Some of the transactions cannot be run by a subsidized Account'
      );
    });

    it('should throw an error if the subsidy does not have enough allowance', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', {
        autoResolve: MockTxStatus.Succeeded,
      });
      const args = tuple('JUST_KIDDING');

      context = dsMockUtils.getContextInstance({
        subsidy: {
          subsidy: entityMockUtils.getSubsidyInstance(),
          allowance: new BigNumber(10),
        },
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await expect(tx.run()).rejects.toThrow(
        "Insufficient subsidy allowance to pay this transaction's fees"
      );
      expect(tx.status).toBe(TransactionStatus.Failed);
    });

    it('should throw an error if the paying account does not have enough balance', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', {
        autoResolve: MockTxStatus.Succeeded,
      });
      const args = tuple('JUST_KIDDING');

      context = dsMockUtils.getContextInstance({
        balance: {
          free: new BigNumber(0),
          locked: new BigNumber(0),
          total: new BigNumber(0),
        },
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await expect(tx.run()).rejects.toThrow(
        "The caller Account does not have enough POLYX balance to pay this transaction's fees"
      );
      expect(tx.status).toBe(TransactionStatus.Failed);
    });

    it('should throw error if the signing address is not available in the Context', () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', {
        autoResolve: MockTxStatus.Succeeded,
      });
      const args = tuple('JUST_KIDDING');

      const expectedError = new PolymeshError({
        code: ErrorCode.General,
        message: 'The Account is not part of the Signing Manager attached to the ',
      });
      context = dsMockUtils.getContextInstance();
      context.assertHasSigningAddress.mockRejectedValue(expectedError);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      return expect(() => tx.run()).rejects.toThrow(expectedError);
    });

    it('should call signAndSend with era 0 when given an immortal mortality option', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond');
      const args = tuple('FOO');
      const txWithArgsMock = transaction(...args);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          mortality: { immortal: true },
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await tx.run();
      expect(txWithArgsMock.signAndSend).toHaveBeenCalledWith(
        txSpec.signingAddress,
        expect.objectContaining({
          era: 0,
          withSignedTransaction: true,
          allowCallDataAlteration: false,
        }),
        expect.any(Function)
      );
    });

    it('should call signAndSend with the lifetime when given a mortal mortality option', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond');
      const args = tuple('FOO');
      const txWithArgsMock = transaction(...args);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          mortality: { immortal: false, lifetime: new BigNumber(7) },
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await tx.run();
      expect(txWithArgsMock.signAndSend).toHaveBeenCalledWith(
        txSpec.signingAddress,
        expect.objectContaining({ era: 7 }),
        expect.any(Function)
      );
    });

    it('should call signAndSend with no era when given a mortal mortality option with no lifetime', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond');
      const args = tuple('FOO');
      const txWithArgsMock = transaction(...args);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          mortality: { immortal: false },
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await tx.run();
      expect(txWithArgsMock.signAndSend).toHaveBeenCalledWith(
        txSpec.signingAddress,
        expect.not.objectContaining({ era: expect.anything() }),
        expect.any(Function)
      );
    });

    it('should use polling when subscription is not enabled', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', { autoResolve: false });
      context.supportsSubscription.mockReturnValue(false);

      const fakeReceipt = new SubmittableResult({
        blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
        status: dsMockUtils.createMockExtrinsicStatus({
          Finalized: dsMockUtils.createMockHash('blockHash'),
        }),
        txHash: dsMockUtils.createMockHash('bond'),
        txIndex: 1,
      });

      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

      const args = tuple('FOO');
      const txWithArgsMock = transaction(...args);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: 'pollingResult',
        },
        context
      );

      const result = await tx.run();
      expect(txWithArgsMock.signAndSend).toHaveBeenCalledWith(
        txSpec.signingAddress,
        expect.objectContaining({
          nonce: -1,
          signer: 'signer',
          withSignedTransaction: true,
          allowCallDataAlteration: false,
        })
      );

      expect(tx.blockHash).toEqual('blockHash');
      expect(tx.blockNumber).toEqual(new BigNumber(101));
      expect(tx.txHash).toEqual('bond');
      expect(tx.txIndex).toEqual(new BigNumber(1));
      expect(tx.status).toBe(TransactionStatus.Succeeded);
      expect(tx.receipt).toBeDefined();

      expect(result).toBe('pollingResult');
    });

    it('should broadcast a natively signed transaction without waiting for it', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', { autoResolve: false });
      context.supportsSubscription.mockReturnValue(false);

      const fakeReceipt = new SubmittableResult({
        blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
        status: dsMockUtils.createMockExtrinsicStatus({
          Finalized: dsMockUtils.createMockHash('blockHash'),
        }),
        txHash: dsMockUtils.createMockHash('bond'),
        txIndex: 1,
      });

      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

      const args = tuple('FOO');
      const txWithArgsMock = transaction(...args);

      const tx = new PolymeshTransaction(
        { ...txSpec, transaction, args, resolver: 'pollingResult' },
        context
      );

      const handle = await tx.broadcast();

      // the native signer data path: signed and sent, with no Ethereum signer involved
      expect(txWithArgsMock.signAndSend).toHaveBeenCalledWith(
        txSpec.signingAddress,
        expect.objectContaining({ signer: 'signer' })
      );
      expect(handle.ethTxHash).toBeUndefined();
      expect(tx.status).toBe(TransactionStatus.Running);

      await expect(handle.watch()).resolves.toBe('pollingResult');
      expect(tx.status).toBe(TransactionStatus.Succeeded);
    });

    it('should throw an error when polling if the finalized receipt contains an extrinsic failure', () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', { autoResolve: false });
      context.supportsSubscription.mockReturnValue(false);

      const fakeReceipt = new SubmittableResult({
        blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
        status: dsMockUtils.createMockExtrinsicStatus({
          Finalized: dsMockUtils.createMockHash('blockHash'),
        }),
        txHash: dsMockUtils.createMockHash('bond'),
        txIndex: 1,
      });
      fakeReceipt.filterRecords = jest.fn().mockReturnValue([{ event: { data: ['some error'] } }]);

      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

      const args = tuple('FOO');

      const expectedError = new PolymeshError({
        code: ErrorCode.UnexpectedError,
        message: 'Unknown error',
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      return expect(tx.run()).rejects.toThrow(expectedError);
    });

    it('should handle era=0 correctly when subscription is not enabled', async () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', { autoResolve: false });
      context.supportsSubscription.mockReturnValue(false);

      const fakeReceipt = new SubmittableResult({
        blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
        status: dsMockUtils.createMockExtrinsicStatus({
          Finalized: dsMockUtils.createMockHash('blockHash'),
        }),
        txHash: dsMockUtils.createMockHash('bond'),
        txIndex: 1,
      });

      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

      const args = tuple('FOO');
      const txWithArgsMock = transaction(...args);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          mortality: { immortal: true },
          transaction,
          args,
          resolver: 'pollingResult',
        },
        context
      );

      await tx.run();
      expect(txWithArgsMock.signAndSend).toHaveBeenCalledWith(
        txSpec.signingAddress,
        expect.objectContaining({
          nonce: -1,
          signer: 'signer',
          era: 0,
          withSignedTransaction: true,
          allowCallDataAlteration: false,
        })
      );
    });

    it('should throw an error when polling if there is an extrinsic failure', () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', { autoResolve: false });
      context.supportsSubscription.mockReturnValue(false);

      const fakeReceipt = new SubmittableResult({
        blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
        status: dsMockUtils.createMockExtrinsicStatus({
          Finalized: dsMockUtils.createMockHash('blockHash'),
        }),
        txHash: dsMockUtils.createMockHash('bond'),
        txIndex: 1,
      });
      fakeReceipt.filterRecords = jest.fn().mockReturnValue([{ event: { data: ['some error'] } }]);

      jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

      const args = tuple('FOO');

      const expectedError = new PolymeshError({
        code: ErrorCode.UnexpectedError,
        message: 'Unknown error',
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      return expect(tx.run()).rejects.toThrow(expectedError);
    });

    it('should throw an error when polling if there is an error submitting the transaction', () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', { autoResolve: false });
      context.supportsSubscription.mockReturnValue(false);

      const args = tuple('FOO');
      const txWithArgsMock = transaction(...args);

      txWithArgsMock.signAndSend.mockRejectedValue(new Error('some error'));

      const expectedError = new PolymeshError({
        code: ErrorCode.UnexpectedError,
        message: 'some error',
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: 'pollingResult',
        },
        context
      );

      return expect(tx.run()).rejects.toThrow(expectedError);
    });

    it('should throw an error if called with a multiSig signer', () => {
      const transaction = dsMockUtils.createTxMock('staking', 'bond', { autoResolve: false });
      context.supportsSubscription.mockReturnValue(false);

      const args = tuple('FOO');
      const txWithArgsMock = transaction(...args);

      txWithArgsMock.signAndSend.mockRejectedValue(new Error('some error'));

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          '`.run` cannot be used with a MultiSig signer. `.runAsProposal` should be called instead',
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          multiSig: entityMockUtils.getMultiSigInstance(),
          resolver: undefined,
        },
        context
      );

      return expect(tx.run()).rejects.toThrow(expectedError);
    });

    it('should call preRunValidation with false before running the transaction', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('VALIDATION_TEST');
      const preRunValidation = jest.fn().mockResolvedValue(undefined);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
          preRunValidation,
        },
        context
      );

      await tx.run();

      expect(preRunValidation).toHaveBeenCalledWith({
        asProposal: false,
        getTotalFees: expect.any(Function),
      });
      expect(transaction).toHaveBeenCalledWith(...args);
    });

    it('should give preRunValidation the fees, and read them only once', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const preRunValidation = jest.fn();

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args: tuple('FEES_TEST'),
          resolver: undefined,
          preRunValidation,
        },
        context
      );

      const expectedFees = await tx.getTotalFees();
      const getTotalFeesSpy = jest.spyOn(tx, 'getTotalFees');

      preRunValidation.mockImplementation(async ({ getTotalFees }) => {
        await expect(getTotalFees()).resolves.toEqual(expectedFees);
      });

      await tx.run();

      expect(preRunValidation).toHaveBeenCalledTimes(1);
      expect(getTotalFeesSpy).toHaveBeenCalledTimes(1);
    });

    it('should throw an error if preRunValidation fails', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('VALIDATION_FAILURE_TEST');
      const validationError = new PolymeshError({
        code: ErrorCode.InsufficientBalance,
        message: 'Insufficient balance',
      });
      const preRunValidation = jest.fn().mockRejectedValue(validationError);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
          preRunValidation,
        },
        context
      );

      await expect(tx.run()).rejects.toThrow(validationError);
      expect(preRunValidation).toHaveBeenCalledWith({
        asProposal: false,
        getTotalFees: expect.any(Function),
      });
      expect(transaction).not.toHaveBeenCalled();
    });

    it('should not call preRunValidation if it is not provided', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('NO_VALIDATION_TEST');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await tx.run();

      expect(transaction).toHaveBeenCalledWith(...args);
      expect(tx.status).toBe(TransactionStatus.Succeeded);
    });
  });

  describe('method: runAsProposal', () => {
    let getBlockMock: jest.Mock;
    let multiSig: MultiSig;
    let filterEventRecordsSpy: jest.SpyInstance;

    beforeEach(() => {
      getBlockMock = dsMockUtils.createRpcMock('chain', 'getBlock');
      getBlockMock.mockResolvedValue(
        dsMockUtils.createMockSignedBlock({
          block: {
            header: {
              number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(1))),
              parentHash: 'hash',
              stateRoot: 'hash',
              extrinsicsRoot: 'hash',
            },
            extrinsics: undefined,
          },
        })
      );

      const proposalId = new BigNumber(2);
      const rawProposalId = dsMockUtils.createMockU64(proposalId);

      filterEventRecordsSpy = jest.spyOn(utilsInternalModule, 'filterEventRecords');
      when(filterEventRecordsSpy)
        .calledWith(expect.any(Object), 'multiSig', 'ProposalAdded')
        .mockReturnValue([dsMockUtils.createMockIEvent([undefined, undefined, rawProposalId])]);

      multiSig = entityMockUtils.getMultiSigInstance({
        address: DUMMY_ACCOUNT_ID,
        getPayer: entityMockUtils.getIdentityInstance({
          getPrimaryAccount: {
            account: entityMockUtils.getAccountInstance({
              getBalance: { total: new BigNumber(1000), free: new BigNumber(1000) },
            }),
          },
        }),
      });
    });

    it('should execute the underlying transaction with the provided arguments, setting the tx and block hash when finished', async () => {
      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = [dsMockUtils.createMockText('A_TICKER')];

      const transaction = dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: underlyingTx,
          args,
          resolver: 3,
          multiSig,
        },
        context
      );

      const runAsProposalPromise = tx.runAsProposal();

      const result = await runAsProposalPromise;

      expect(underlyingTx).toHaveBeenCalledWith(...args);
      expect(transaction).toHaveBeenCalled();

      expect(result).toBeInstanceOf(MultiSigProposal);
      expect(tx.status).toEqual(TransactionStatus.Succeeded);
      expect(() => tx.result).toThrow(PolymeshError); // MultiSig Proposal would mess up the type
    });

    it('should handle when MultiSig does not have a payer', async () => {
      multiSig = entityMockUtils.getMultiSigInstance({
        address: DUMMY_ACCOUNT_ID,
        getPayer: null,
        getBalance: { total: new BigNumber(1000), free: new BigNumber(1000) },
      });

      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = [dsMockUtils.createMockText('A_TICKER')];

      const transaction = dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: underlyingTx,
          args,
          resolver: 3,
          multiSig,
        },
        context
      );

      const runAsProposalPromise = tx.runAsProposal();

      const result = await runAsProposalPromise;

      expect(underlyingTx).toHaveBeenCalledWith(...args);
      expect(transaction).toHaveBeenCalled();

      expect(result).toBeInstanceOf(MultiSigProposal);
      expect(tx.status).toEqual(TransactionStatus.Succeeded);
    });

    it('should use multiSigOpts.expiry if it is provided', async () => {
      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = [dsMockUtils.createMockText('A_TICKER')];

      dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const expiry = new Date(Date.now() + 60000);

      const dateToMomentSpy = jest.spyOn(utilsConversionModule, 'dateToMoment');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: underlyingTx,
          args,
          resolver: 3,
          multiSig,
          multiSigOpts: { expiry },
        },
        context
      );

      await tx.runAsProposal();

      expect(dateToMomentSpy).toHaveBeenCalledWith(expiry, context);
    });

    it('should use the expiry it is given over the one the transaction was prepared with', async () => {
      const createProposal = dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const preparedExpiry = new Date(Date.now() + 60000);
      const expiry = new Date(Date.now() + 120000);
      const rawExpiry = dsMockUtils.createMockMoment(new BigNumber(expiry.getTime()));

      when(jest.spyOn(utilsConversionModule, 'dateToMoment'))
        .calledWith(expiry, context)
        .mockReturnValue(rawExpiry);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          args: tuple('A_TICKER'),
          resolver: 3,
          multiSig,
          multiSigOpts: { expiry: preparedExpiry },
        },
        context
      );

      await tx.runAsProposal({ expiry });

      expect(createProposal).toHaveBeenLastCalledWith(undefined, expect.anything(), rawExpiry);
    });

    it('should leave the call it proposed readable once the expiry has passed', async () => {
      dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Succeeded,
      });
      const expiry = new Date(Date.now() + 60000);

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          args: tuple('A_TICKER'),
          resolver: 3,
          multiSig,
        },
        context
      );

      await tx.runAsProposal({ expiry });
      // stands in for the time that goes by
      expiry.setTime(Date.now() - 60000);

      const { humanReadable } = await tx.toSignableCall();

      expect(humanReadable).toEqual({ section: 'multiSig', method: 'createProposal', args: {} });
    });

    it.each([
      { problem: 'has passed', bad: new Date('10/14/1987'), reason: 'must be in the future' },
      { problem: 'is not a date', bad: new Date('nonsense'), reason: 'must be a valid date' },
    ])(
      'should refuse an expiry that $problem, and let the transaction be proposed with another',
      async args => {
        const { bad, reason } = args;
        dsMockUtils.createTxMock('multiSig', 'createProposal', {
          autoResolve: MockTxStatus.Succeeded,
        });

        const tx = new PolymeshTransaction(
          {
            ...txSpec,
            transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
            args: tuple('A_TICKER'),
            resolver: 3,
            multiSig,
          },
          context
        );

        await expect(tx.runAsProposal({ expiry: bad })).rejects.toThrow(
          `The expiry of a MultiSig proposal ${reason}`
        );
        expect(tx.status).toBe(TransactionStatus.Idle);

        await expect(
          tx.runAsProposal({ expiry: new Date(Date.now() + 60000) })
        ).resolves.toBeInstanceOf(MultiSigProposal);
      }
    );

    it('should throw an error if trying to run a transaction that already ran', async () => {
      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = [dsMockUtils.createMockText('A_TICKER')];

      dsMockUtils.createTxMock('multiSig', 'createProposal', {});

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: underlyingTx,
          args,
          resolver: 3,
          multiSig,
        },
        context
      );

      await tx.runAsProposal();

      const expectedError = new PolymeshError({
        code: ErrorCode.General,
        message: 'Cannot re-run a Transaction',
      });

      return expect(tx.runAsProposal()).rejects.toThrow(expectedError);
    });

    it('should not wrap the transaction in a proposal if its to approve a proposal', () => {
      const transaction = dsMockUtils.createTxMock('multiSig', 'approve');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args: [],
          resolver: 3,
          multiSig,
        },
        context
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          '`.run` should be used instead. Either the signing account is not a MultiSig signer, or the transaction is to approve or reject a MultiSig proposal',
      });

      return expect(tx.runAsProposal()).rejects.toThrow(expectedError);
    });

    it('should throw an error from running the transaction', async () => {
      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

      dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Aborted,
      });
      const args = [dsMockUtils.createMockText('A_TICKER')];

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: underlyingTx,
          args,
          resolver: 3,
          multiSig,
        },
        context
      );

      await expect(tx.runAsProposal()).rejects.toThrow(PolymeshError);
    });

    it('should call preRunValidation with true before running as proposal', async () => {
      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = [dsMockUtils.createMockText('VALIDATION_PROPOSAL_TEST')];
      const preRunValidation = jest.fn().mockResolvedValue(undefined);

      dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: underlyingTx,
          args,
          resolver: 3,
          multiSig,
          preRunValidation,
        },
        context
      );

      await tx.runAsProposal();

      expect(preRunValidation).toHaveBeenCalledWith({
        asProposal: true,
        getTotalFees: expect.any(Function),
      });
      expect(underlyingTx).toHaveBeenCalledWith(...args);
    });

    it('should throw an error if preRunValidation fails when running as proposal', async () => {
      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = [dsMockUtils.createMockText('VALIDATION_FAILURE_PROPOSAL_TEST')];
      const validationError = new PolymeshError({
        code: ErrorCode.InsufficientBalance,
        message: 'MultiSig has insufficient balance',
      });
      const preRunValidation = jest.fn().mockRejectedValue(validationError);

      dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: underlyingTx,
          args,
          resolver: 3,
          multiSig,
          preRunValidation,
        },
        context
      );

      await expect(tx.runAsProposal()).rejects.toThrow(validationError);
      expect(preRunValidation).toHaveBeenCalledWith({
        asProposal: true,
        getTotalFees: expect.any(Function),
      });
      expect(underlyingTx).not.toHaveBeenCalled();
    });

    it('should not call preRunValidation if it is not provided when running as proposal', async () => {
      const underlyingTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = [dsMockUtils.createMockText('NO_VALIDATION_PROPOSAL_TEST')];

      const transaction = dsMockUtils.createTxMock('multiSig', 'createProposal', {
        autoResolve: MockTxStatus.Succeeded,
      });

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: underlyingTx,
          args,
          resolver: 3,
          multiSig,
        },
        context
      );

      const result = await tx.runAsProposal();

      expect(underlyingTx).toHaveBeenCalledWith(...args);
      expect(transaction).toHaveBeenCalled();
      expect(result).toBeInstanceOf(MultiSigProposal);
      expect(tx.status).toBe(TransactionStatus.Succeeded);
    });

    describe('method: broadcastAsProposal', () => {
      const finalizedReceipt = (): SubmittableResult =>
        new SubmittableResult({
          blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
          status: dsMockUtils.createMockExtrinsicStatus({
            Finalized: dsMockUtils.createMockHash('blockHash'),
          }),
          txHash: dsMockUtils.createMockHash('txHash'),
          txIndex: 1,
        });

      const buildProposalTx = (): PolymeshTransaction<number, number, [string]> => {
        dsMockUtils.createTxMock('multiSig', 'createProposal');

        return new PolymeshTransaction(
          {
            ...txSpec,
            transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
            args: tuple('A_TICKER'),
            resolver: 3,
            multiSig,
          },
          context
        );
      };

      beforeEach(() => {
        context.supportsSubscription.mockReturnValue(false);
      });

      it('should return a handle whose watch resolves to the proposal', async () => {
        const tx = buildProposalTx();
        const pollSpy = jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockResolvedValue(finalizedReceipt());

        const handle = await tx.broadcastAsProposal();

        expect(handle.txHash).toBeDefined();
        expect(handle.startingBlock).toEqual(new BigNumber(100));
        expect(tx.status).toBe(TransactionStatus.Running);
        expect(pollSpy).not.toHaveBeenCalled();

        const proposal = await handle.watch();

        expect(proposal).toBeInstanceOf(MultiSigProposal);
        expect(proposal.id).toEqual(new BigNumber(2));
        expect(proposal.multiSig.address).toBe(DUMMY_ACCOUNT_ID);
        expect(tx.status).toBe(TransactionStatus.Succeeded);
        expect(tx.blockHash).toBe('blockHash');

        // watching again returns the same proposal without scanning again
        await expect(handle.watch()).resolves.toBe(proposal);
        expect(pollSpy).toHaveBeenCalledTimes(1);
      });

      it('should return the hash if the connection is lost before the first status', async () => {
        context.supportsSubscription.mockReturnValue(true);
        const tx = buildProposalTx();
        const createProposal = dsMockUtils.createTxMock('multiSig', 'createProposal');
        (createProposal().send as unknown as jest.Mock).mockReturnValue(new Promise(noop));

        const broadcasting = tx.broadcastAsProposal();
        await fakePromises();
        expect(tx.status).toBe(TransactionStatus.Unapproved);

        (context.polymeshApi as unknown as { emit: (event: string) => void }).emit('disconnected');
        jest.advanceTimersByTime(1);

        expect((await broadcasting).txHash).toBe(createProposal().hash.toString());
        expect(tx.status).toBe(TransactionStatus.Running);
      });

      it('should propose with the expiry it is given', async () => {
        const dateToMomentSpy = jest.spyOn(utilsConversionModule, 'dateToMoment');
        const expiry = new Date(Date.now() + 60000);

        await buildProposalTx().broadcastAsProposal({ expiry });

        expect(dateToMomentSpy).toHaveBeenCalledWith(expiry, context);
      });

      it('should run preRunValidation as a proposal', async () => {
        const preRunValidation = jest.fn().mockResolvedValue(undefined);
        dsMockUtils.createTxMock('multiSig', 'createProposal');
        const tx = new PolymeshTransaction(
          {
            ...txSpec,
            transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
            args: tuple('A_TICKER'),
            resolver: 3,
            multiSig,
            preRunValidation,
          },
          context
        );

        await tx.broadcastAsProposal();

        expect(preRunValidation).toHaveBeenCalledWith({
          asProposal: true,
          getTotalFees: expect.any(Function),
        });
      });

      it('should throw if the signing Account is not a MultiSig signer', async () => {
        const tx = new PolymeshTransaction(
          {
            ...txSpec,
            transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
            args: tuple('A_TICKER'),
            resolver: 3,
          },
          context
        );

        await expect(tx.broadcastAsProposal()).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.ValidationError })
        );
      });

      it('should throw if the transaction has already been broadcast', async () => {
        const tx = buildProposalTx();

        await tx.broadcastAsProposal();

        await expect(tx.broadcastAsProposal()).rejects.toThrow('Cannot re-run a Transaction');
      });
    });
  });

  describe('method: onStatusChange', () => {
    it("should execute a callback when the transaction's status changes", async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('I_HAVE_LOST_THE_WILL_TO_LIVE');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      const listenerMock = jest.fn();

      tx.onStatusChange(t => listenerMock(t.status));

      await tx.run();

      expect(listenerMock.mock.calls[0][0]).toBe(TransactionStatus.Unapproved);
      expect(listenerMock.mock.calls[1][0]).toBe(TransactionStatus.Running);
      expect(listenerMock.mock.calls[2][0]).toBe(TransactionStatus.Succeeded);
    });

    it('should emit an Idle status change without an error', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args: tuple('IDLE'),
          resolver: undefined,
        },
        context
      );

      const listenerMock = jest.fn();

      tx.onStatusChange(listenerMock);

      /*
       * `Idle` is the status a transaction is constructed with, so nothing drives it through
       *   `updateStatus` on its own. It is still emitted as a non-error status, which is what
       *   this asserts
       */
      (tx as unknown as { updateStatus: (status: TransactionStatus) => void }).updateStatus(
        TransactionStatus.Idle
      );

      expect(tx.status).toBe(TransactionStatus.Idle);
      // called with the transaction alone — an error argument is reserved for the failure statuses
      expect(listenerMock).toHaveBeenCalledWith(tx);
    });

    it('should return an unsubscribe function', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        autoResolve: false,
      });
      const args = tuple('THE_ONLY_THING_THAT_KEEPS_ME_GOING_IS_THE_HOPE_OF_FULL_COVERAGE');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      const listenerMock = jest.fn();

      const unsub = tx.onStatusChange(t => listenerMock(t.status));

      tx.run().catch(noop);

      await fakePromise();

      unsub();

      expect(listenerMock.mock.calls[0][0]).toBe(TransactionStatus.Unapproved);
      expect(listenerMock.mock.calls[1][0]).toBe(TransactionStatus.Running);
      expect(listenerMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('method: getTotalFees', () => {
    let balanceToBigNumberSpy: jest.SpyInstance<BigNumber, [Balance]>;
    let protocolFees: BigNumber[];
    let gasFees: BigNumber[];
    let rawGasFees: Balance[];

    beforeAll(() => {
      balanceToBigNumberSpy = jest.spyOn(utilsConversionModule, 'balanceToBigNumber');
      protocolFees = [new BigNumber(250), new BigNumber(150)];
      gasFees = [new BigNumber(5), new BigNumber(10)];
      rawGasFees = gasFees.map(dsMockUtils.createMockBalance);
    });

    beforeEach(() => {
      when(context.getProtocolFees)
        .calledWith(expect.objectContaining({ tags: [TxTags.asset.RegisterUniqueTicker] }))
        .mockResolvedValue([
          {
            tag: TxTags.asset.RegisterUniqueTicker,
            fees: protocolFees[0]!,
          },
        ]);
      when(context.getProtocolFees)
        .calledWith(expect.objectContaining({ tags: [TxTags.asset.CreateAsset] }))
        .mockResolvedValue([
          {
            tag: TxTags.asset.CreateAsset,
            fees: protocolFees[1]!,
          },
        ]);
      rawGasFees.forEach((rawGasFee, index) =>
        when(balanceToBigNumberSpy)
          .calledWith(rawGasFee)
          .mockReturnValue(new BigNumber(gasFees[index]!))
      );
    });

    it('should fetch (if missing) and return transaction fees', async () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        gas: rawGasFees[0]!,
      });
      const tx2 = dsMockUtils.createTxMock('asset', 'createAsset', { gas: rawGasFees[1]! });
      dsMockUtils.createTxMock('utility', 'batchAll', { gas: rawGasFees[1]! });

      const args = tuple('OH_GOD_NO_IT_IS_BACK');

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { fee, ...rest } = txSpec;
      let tx: PolymeshTransactionBase = new PolymeshTransaction<void>(
        {
          ...rest,
          transaction: tx1,
          args,
          resolver: undefined,
        },
        context
      );

      let { fees, payingAccountData } = await tx.getTotalFees();

      expect(context.getProtocolFees).toHaveBeenCalledWith(
        expect.objectContaining({ tags: [TxTags.asset.RegisterUniqueTicker] })
      );
      expect(fees.protocol).toEqual(new BigNumber(250));
      expect(fees.gas).toEqual(new BigNumber(5));
      expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      expect(payingAccountData.account.address).toBe('0xdummy');
      expect(payingAccountData.balance).toEqual(new BigNumber(100000));

      tx = new PolymeshTransaction<void>(
        {
          ...rest,
          transaction: tx1,
          args,
          feeMultiplier: new BigNumber(2),
          resolver: undefined,
        },
        context
      );

      ({ fees, payingAccountData } = await tx.getTotalFees());

      expect(fees.protocol).toEqual(new BigNumber(500));
      expect(fees.gas).toEqual(new BigNumber(5));
      expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      expect(payingAccountData.account.address).toBe('0xdummy');
      expect(payingAccountData.balance).toEqual(new BigNumber(100000));

      tx = new PolymeshTransaction<void>(
        {
          ...rest,
          fee: new BigNumber(protocolFees[1]!),
          transaction: tx2,
          args,
          resolver: undefined,
        },
        context
      );

      ({ fees, payingAccountData } = await tx.getTotalFees());

      expect(fees.protocol).toEqual(new BigNumber(150));
      expect(fees.gas).toEqual(new BigNumber(10));
      expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      expect(payingAccountData.account.address).toBe('0xdummy');
      expect(payingAccountData.balance).toEqual(new BigNumber(100000));

      tx = new PolymeshTransaction<void>(
        {
          ...txSpec,
          fee: new BigNumber(protocolFees[1]!),
          transaction: tx2,
          args,
          resolver: undefined,
        },
        context
      );

      ({ fees, payingAccountData } = await tx.getTotalFees());

      expect(fees.protocol).toEqual(new BigNumber(150));
      expect(fees.gas).toEqual(new BigNumber(10));
      expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      expect(payingAccountData.account.address).toBe('0xdummy');
      expect(payingAccountData.balance).toEqual(new BigNumber(100000));

      tx = new PolymeshTransactionBatch<void>(
        {
          ...rest,
          transactions: [
            {
              transaction: tx1,
              args,
            },
            {
              transaction: tx2,
              args,
            },
          ],
          resolver: undefined,
        },
        context
      );

      ({ fees, payingAccountData } = await tx.getTotalFees());

      expect(fees.protocol).toEqual(new BigNumber(400));
      expect(fees.gas).toEqual(new BigNumber(10));
      expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      expect(payingAccountData.account.address).toBe('0xdummy');
      expect(payingAccountData.balance).toEqual(new BigNumber(100000));
    });

    it('should charge an Account named as the payer directly, without resolving a primary key', async () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        gas: rawGasFees[0]!,
      });
      // a subsidy's paying key pays for its own acceptance, and need not be a primary key
      const payingKey = entityMockUtils.getAccountInstance({
        address: 'payingKey',
        getBalance: {
          free: new BigNumber(50000),
          locked: new BigNumber(0),
          total: new BigNumber(50000),
        },
      });

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { fee, ...rest } = txSpec;
      const tx = new PolymeshTransaction<void>(
        {
          ...rest,
          transaction: tx1,
          args: tuple('TEST'),
          resolver: undefined,
          paidForBy: payingKey,
        },
        context
      );

      const { payingAccountData } = await tx.getTotalFees();

      expect(payingAccountData.type).toBe(PayingAccountType.Other);
      expect(payingAccountData.account.address).toBe('payingKey');
    });

    it('should use MultiSig payer when asProposal is true and signing account is MultiSig signer', async () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        gas: rawGasFees[0]!,
      });
      dsMockUtils.createTxMock('multiSig', 'createProposal');

      const multiSig = entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID });
      const payerIdentity = entityMockUtils.getIdentityInstance({ did: 'payerDid' });
      const payerAccount = entityMockUtils.getAccountInstance({ address: 'payerAddress' });

      multiSig.getPayer = jest.fn().mockResolvedValue(payerIdentity);
      payerIdentity.getPrimaryAccount = jest.fn().mockResolvedValue({ account: payerAccount });
      payerAccount.getBalance = jest.fn().mockResolvedValue({
        free: new BigNumber(50000),
        locked: new BigNumber(0),
        total: new BigNumber(50000),
      });

      const args = tuple('TEST');
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { fee, ...rest } = txSpec;

      const tx = new PolymeshTransaction<void>(
        {
          ...rest,
          transaction: tx1,
          args,
          resolver: undefined,
          multiSig,
        },
        context
      );

      // Test with explicit true to cover that path
      const { payingAccountData } = await tx.getTotalFees(true);

      expect(payingAccountData.type).toBe(PayingAccountType.MultiSigCreator);
      expect(payingAccountData.account.address).toBe('payerAddress');
      expect(multiSig.getPayer).toHaveBeenCalled();

      // Test with default parameter (no argument) to cover default assignment in getPayingAccount
      const { payingAccountData: payingAccountDataDefault } = await tx.getTotalFees();
      expect(payingAccountDataDefault.type).toBe(PayingAccountType.MultiSigCreator);
      expect(payingAccountDataDefault.account.address).toBe('payerAddress');
    });

    const mockSubsidyOf = (beneficiary: string, subsidizer: string, allowance = 1000): void => {
      (context.accountSubsidy as jest.Mock).mockImplementation(({ address }: Account) =>
        Promise.resolve(
          address === beneficiary
            ? {
                subsidy: entityMockUtils.getSubsidyInstance({ subsidizer }),
                allowance: new BigNumber(allowance),
              }
            : null
        )
      );
    };

    describe('when the Account that is charged has a subsidy', () => {
      const payer = (): Identity =>
        entityMockUtils.getIdentityInstance({
          did: 'payerDid',
          getPrimaryAccount: {
            account: entityMockUtils.getAccountInstance({ address: 'payerAddress' }),
            permissions: null as never,
          },
        });

      const buildTx = (
        spec: { multiSig?: MultiSig; paidForBy?: Identity },
        transaction: ReturnType<typeof dsMockUtils.createTxMock> = dsMockUtils.createTxMock(
          'identity',
          'joinIdentityAsKey',
          { gas: rawGasFees[0]! }
        )
      ): PolymeshTransaction<void> => {
        dsMockUtils.createTxMock('multiSig', 'createProposal');

        return new PolymeshTransaction<void>(
          { ...txSpec, transaction, args: [] as never, resolver: undefined, ...spec },
          context
        );
      };

      const multiSigPaidBy = (getPayer: Identity | null): MultiSig =>
        entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID, getPayer });

      it.each([
        [
          'a MultiSig with no payer',
          DUMMY_ACCOUNT_ID,
          (): object => ({ multiSig: multiSigPaidBy(null) }),
        ],
        [
          "a MultiSig's payer",
          'payerAddress',
          (): object => ({ multiSig: multiSigPaidBy(payer()) }),
        ],
        ['a third party', 'payerAddress', (): object => ({ paidForBy: payer() })],
      ])('should name the subsidizer of %s', async (_, beneficiary, getSpec) => {
        mockSubsidyOf(beneficiary, 'subsidizer');

        const { payingAccountData } = await buildTx(getSpec()).getTotalFees();

        expect(payingAccountData).toMatchObject({
          type: PayingAccountType.Subsidy,
          account: { address: 'subsidizer' },
          allowance: new BigNumber(1000),
        });
      });

      it('should check the allowance for a proposal, but not whether what is proposed can be subsidized', async () => {
        mockSubsidyOf(DUMMY_ACCOUNT_ID, 'subsidizer', 1);
        context.supportsSubsidy.mockReturnValue(false);

        const tx = buildTx({ multiSig: multiSigPaidBy(null) });

        expect(tx.supportsSubsidy()).toBe(true);
        await expect(tx.runAsProposal()).rejects.toThrow(
          "Insufficient subsidy allowance to pay this transaction's fees"
        );
      });

      it('should charge the caller for managing subsidies', async () => {
        mockSubsidyOf('0xdummy', 'subsidizer');

        const { payingAccountData } = await buildTx(
          {},
          dsMockUtils.createTxMock('relayer', 'approveSubsidy', { gas: rawGasFees[0]! })
        ).getTotalFees();

        expect(payingAccountData.type).toBe(PayingAccountType.Caller);
        expect(payingAccountData.account.address).toBe('0xdummy');
      });
    });

    it('should fail as soon as the gas can not be read, whatever else is being read', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const refusal = new Error('refused');
      transaction.mockReturnValue({ paymentInfo: jest.fn().mockRejectedValue(refusal) } as never);
      context.getProtocolFees.mockReturnValue(new Promise(() => {}));

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { fee, ...rest } = txSpec;
      const tx = new PolymeshTransaction<void>(
        { ...rest, transaction, args: tuple('TEST'), resolver: undefined },
        context
      );

      await expect(tx.getTotalFees()).rejects.toBe(refusal);
    });

    it.each(['paidForBy', 'subsidy'])(
      "should use the MultiSig's payer for a proposal, and not the signer's %s",
      async other => {
        const transaction = dsMockUtils.createTxMock('identity', 'removeAuthorization', {
          gas: rawGasFees[0]!,
        });
        dsMockUtils.createTxMock('multiSig', 'createProposal');

        const otherPayer = entityMockUtils.getAccountInstance({ address: 'otherPayer' });
        const payerAccount = entityMockUtils.getAccountInstance({ address: 'payerAddress' });
        const multiSig = entityMockUtils.getMultiSigInstance({
          address: DUMMY_ACCOUNT_ID,
          getPayer: entityMockUtils.getIdentityInstance({
            did: 'payerDid',
            getPrimaryAccount: { account: payerAccount, permissions: null as never },
          }),
        });

        if (other === 'subsidy') {
          mockSubsidyOf('0xdummy', otherPayer.address);
        }

        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { fee, ...rest } = txSpec;
        const tx = new PolymeshTransaction<void>(
          {
            ...rest,
            transaction,
            args: [] as never,
            resolver: undefined,
            multiSig,
            ...(other === 'paidForBy' && { paidForBy: otherPayer }),
          },
          context
        );

        const { payingAccountData: asProposal } = await tx.getTotalFees(true);
        expect(asProposal.type).toBe(PayingAccountType.MultiSigCreator);
        expect(asProposal.account.address).toBe('payerAddress');

        const { payingAccountData: direct } = await tx.getTotalFees(false);
        expect(direct.account.address).toBe('otherPayer');
      }
    );

    it('should use signing account when asProposal is false even if MultiSig is set', async () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        gas: rawGasFees[0]!,
      });

      const multiSig = entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID });

      const args = tuple('TEST');
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { fee, ...rest } = txSpec;

      const tx = new PolymeshTransaction<void>(
        {
          ...rest,
          transaction: tx1,
          args,
          resolver: undefined,
          multiSig,
        },
        context
      );

      // Mock createProposal to verify it's not called when asProposal is false
      const createProposalMock = dsMockUtils.createTxMock('multiSig', 'createProposal');

      const { payingAccountData } = await tx.getTotalFees(false);

      expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      expect(payingAccountData.account.address).toBe('0xdummy');
      // getPayer should not be called when asProposal is false
      if (multiSig.getPayer) {
        expect(multiSig.getPayer).not.toHaveBeenCalled();
      }
      // createProposal should not be called when asProposal is false
      expect(createProposalMock).not.toHaveBeenCalled();
    });

    it('should fall back to MultiSig account when payer primary account has no identity', async () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        gas: rawGasFees[0]!,
      });
      dsMockUtils.createTxMock('multiSig', 'createProposal');

      const multiSig = entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID });
      const payerIdentity = entityMockUtils.getIdentityInstance({ did: 'payerDid' });

      // Mock getPayer to return an identity
      multiSig.getPayer = jest.fn().mockResolvedValue(payerIdentity);

      // Mock getPrimaryAccount to throw an error (simulating no identity on primary account)
      payerIdentity.getPrimaryAccount = jest.fn().mockRejectedValue(
        new PolymeshError({
          code: ErrorCode.DataUnavailable,
          message: 'There is no Identity associated with this Account',
        })
      );

      const args = tuple('TEST');
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { fee, ...rest } = txSpec;

      const tx = new PolymeshTransaction<void>(
        {
          ...rest,
          transaction: tx1,
          args,
          resolver: undefined,
          multiSig,
        },
        context
      );

      const { payingAccountData } = await tx.getTotalFees(true);

      // Should fall back to using MultiSig account directly
      expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      expect(payingAccountData.account.address).toBe(DUMMY_ACCOUNT_ID);
      expect(multiSig.getPayer).toHaveBeenCalled();
      expect(payerIdentity.getPrimaryAccount).toHaveBeenCalled();
    });

    it('should use MultiSig account when payer is null', async () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        gas: rawGasFees[0]!,
      });
      dsMockUtils.createTxMock('multiSig', 'createProposal');

      const multiSig = entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID });

      // Mock getPayer to return null (no payer set)
      multiSig.getPayer = jest.fn().mockResolvedValue(null);
      multiSig.getBalance = jest.fn().mockResolvedValue({
        free: new BigNumber(100000),
        locked: new BigNumber(0),
        total: new BigNumber(100000),
      });

      const args = tuple('TEST');
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { fee, ...rest } = txSpec;

      const tx = new PolymeshTransaction<void>(
        {
          ...rest,
          transaction: tx1,
          args,
          resolver: undefined,
          multiSig,
        },
        context
      );

      const { payingAccountData } = await tx.getTotalFees(true);

      // Should use MultiSig account directly when payer is null
      expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      expect(payingAccountData.account.address).toBe(DUMMY_ACCOUNT_ID);
      expect(multiSig.getPayer).toHaveBeenCalled();
    });
  });

  describe('method: onProcessedByMiddleware', () => {
    let blockNumber: BigNumber;

    beforeEach(() => {
      blockNumber = new BigNumber(100);
      context = dsMockUtils.getContextInstance({
        latestBlock: blockNumber,
        middlewareEnabled: true,
        balance: {
          free: new BigNumber(100000),
          locked: new BigNumber(0),
          total: new BigNumber(100000),
        },
      });
    });

    it("should execute a callback when the queue's data has been processed by middleware V2", async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('MAKE_IT_STOP');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        dsMockUtils.getContextInstance({
          latestBlock: blockNumber,
          middlewareEnabled: true,
          balance: {
            free: new BigNumber(100000),
            locked: new BigNumber(0),
            total: new BigNumber(100000),
          },
        })
      );

      const listenerMock = jest.fn();
      tx.onProcessedByMiddleware(err => listenerMock(err));

      const mock = dsMockUtils.createApolloQueryMock(latestBlockQuery(), {
        blocks: { nodes: [{ blockId: blockNumber.minus(1).toNumber() }] },
      });

      when(mock)
        .calledWith(latestBlockQuery())
        .mockResolvedValue({
          data: {
            blocks: { nodes: [{ blockId: blockNumber.toNumber() }] },
          },
        });

      await tx.run();

      await fakePromises();

      expect(listenerMock).toHaveBeenCalledWith(undefined);
    });

    it('should execute a callback with an error if 10 seconds pass without the data being processed by middleware ', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('THE_PAIN_IS_UNBEARABLE');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        dsMockUtils.getContextInstance({
          latestBlock: blockNumber,
          middlewareEnabled: true,
          balance: {
            free: new BigNumber(100000),
            locked: new BigNumber(0),
            total: new BigNumber(100000),
          },
        })
      );

      const listenerMock = jest.fn();
      tx.onProcessedByMiddleware(err => listenerMock(err));

      dsMockUtils.createApolloQueryMock(latestBlockQuery(), {
        blocks: { nodes: [{ blockId: blockNumber.minus(1).toNumber() }] },
      });

      await tx.run();

      await fakePromises();

      expect(listenerMock.mock.calls[0][0].message).toBe(
        'Middleware has not synced after 5 attempts'
      );
    });

    it('should throw an error if both middleware v1 and v2 are not enabled', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('PLEASE_NO_MORE');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        dsMockUtils.getContextInstance({
          middlewareEnabled: false,
          balance: {
            free: new BigNumber(100000),
            locked: new BigNumber(0),
            total: new BigNumber(100000),
          },
        })
      );

      const listenerMock = jest.fn();

      await tx.run();
      expect(() => tx.onProcessedByMiddleware(err => listenerMock(err))).toThrow(
        'Cannot subscribe without an enabled middleware connection'
      );
    });

    it('should return an unsubscribe function', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple("I'M_DONE");

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      const listenerMock = jest.fn();
      const unsub = tx.onProcessedByMiddleware(err => listenerMock(err));

      dsMockUtils.createApolloQueryMock(latestBlockQuery(), {
        blocks: { nodes: [{ blockId: blockNumber.minus(1).toNumber() }] },
      });

      await tx.run();

      await fakePromises();

      unsub();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (tx as any).emitter.emit('ProcessedByMiddleware');

      expect(listenerMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('getter: result', () => {
    it('should return a result if the transaction was successful', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const resolver = (): number => 1;
      const transformer = (): number => 2;
      const args = tuple('FOO');
      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver,
          transformer,
        },
        context
      );

      await tx.run();

      expect(tx.result).toEqual(2);
    });

    it('should throw an error is the transaction was not successful', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('FOO');
      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.General,
        message:
          'The result of the transaction was checked before it has been completed. property `result` should only be read if transaction `isSuccess` property is true',
      });

      expect(() => tx.result).toThrowError(expectedError);
    });
  });

  describe('getter: isSuccess', () => {
    it('should be true if the transaction status is TransactionStatus.Success', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('FOO');
      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      await tx.run();

      expect(tx.isSuccess).toEqual(true);
    });

    it('should be false otherwise', () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('FOO');
      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
        },
        context
      );

      expect(tx.isSuccess).toEqual(false);
    });
  });

  describe('method: toSignableCall', () => {
    const preparedExpiry = new Date(Date.now() + 60000);
    const rawPreparedExpiry = dsMockUtils.createMockMoment(new BigNumber(preparedExpiry.getTime()));
    const laterExpiry = new Date(Date.now() + 120000);
    const rawLaterExpiry = dsMockUtils.createMockMoment(new BigNumber(laterExpiry.getTime()));

    const buildTx = (
      spec: Partial<ConstructorParameters<typeof PolymeshTransaction<void>>[0]> = {}
    ): PolymeshTransaction<void> =>
      new PolymeshTransaction<void>(
        {
          ...txSpec,
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          args: tuple('FOO'),
          resolver: undefined,
          ...spec,
        },
        context
      );

    let multiSig: MultiSig;

    beforeEach(() => {
      multiSig = entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID });

      const dateToMomentSpy = jest.spyOn(utilsConversionModule, 'dateToMoment');
      when(dateToMomentSpy)
        .calledWith(preparedExpiry, context)
        .mockReturnValue(rawPreparedExpiry)
        .calledWith(laterExpiry, context)
        .mockReturnValue(rawLaterExpiry);
    });

    it('should return the call decoded and as bytes', async () => {
      await expect(buildTx().toSignableCall()).resolves.toEqual({
        humanReadable: { section: 'asset', method: 'registerUniqueTicker', args: {} },
        data: '0x02',
        to: null,
      });
    });

    it('should return the batch of a batch transaction', async () => {
      const batchAll = dsMockUtils.createTxMock('utility', 'batchAll');
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const tx = new PolymeshTransactionBatch<void>(
        {
          ...txSpec,
          transactions: [
            { transaction, args: tuple('FOO') },
            { transaction, args: tuple('BAR') },
          ],
          resolver: undefined,
        },
        context
      );

      const { humanReadable } = await tx.toSignableCall();

      expect(humanReadable).toEqual({ section: 'utility', method: 'batchAll', args: {} });
      expect(batchAll).toHaveBeenCalledWith([transaction('FOO'), transaction('BAR')]);
    });

    it('should return the proposal of a MultiSig signer, with the expiry it was prepared with', async () => {
      const createProposal = dsMockUtils.createTxMock('multiSig', 'createProposal');
      const tx = buildTx({
        multiSig,
        multiSigOpts: { expiry: preparedExpiry },
      });

      const { humanReadable } = await tx.toSignableCall();

      expect(humanReadable).toEqual({ section: 'multiSig', method: 'createProposal', args: {} });
      expect(createProposal).toHaveBeenCalledWith(undefined, expect.anything(), rawPreparedExpiry);
    });

    it('should return the proposal with the expiry it is given, and leave the transaction as it was', async () => {
      const createProposal = dsMockUtils.createTxMock('multiSig', 'createProposal');
      const tx = buildTx({
        multiSig,
        multiSigOpts: { expiry: preparedExpiry },
      });

      await tx.toSignableCall({ expiry: laterExpiry });
      expect(createProposal).toHaveBeenLastCalledWith(undefined, expect.anything(), rawLaterExpiry);

      await tx.toSignableCall();
      expect(createProposal).toHaveBeenLastCalledWith(
        undefined,
        expect.anything(),
        rawPreparedExpiry
      );
    });

    it('should refuse an expiry the proposal could not be made with', async () => {
      const tx = buildTx({ multiSig });

      await expect(tx.toSignableCall({ expiry: new Date('10/14/1987') })).rejects.toThrow(
        'The expiry of a MultiSig proposal must be in the future'
      );
    });

    it('should ignore an expiry if the transaction is not a proposal', async () => {
      const { humanReadable } = await buildTx().toSignableCall({ expiry: new Date('10/14/1987') });

      expect(humanReadable).toEqual({ section: 'asset', method: 'registerUniqueTicker', args: {} });
    });
  });

  describe('toSignablePayload', () => {
    it('should return the payload', async () => {
      const mockBlockNumber = dsMockUtils.createMockU32(new BigNumber(1));

      dsMockUtils.configureMocks({
        contextOptions: {
          nonce: new BigNumber(3),
        },
      });

      dsMockUtils.createRpcMock('chain', 'getFinalizedHead', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: {
            header: {
              parentHash: 'hash',
              number: dsMockUtils.createMockCompact(mockBlockNumber),
              extrinsicsRoot: 'hash',
              stateRoot: 'hash',
            },
            extrinsics: undefined,
          },
        }),
      });

      const genesisHash = '0x12341234123412341234123412341234';
      jest.spyOn(context.polymeshApi.genesisHash, 'toString').mockReturnValue(genesisHash);

      const era = dsMockUtils.createMockExtrinsicsEra();

      const mockSignerPayload = createMockSigningPayload();

      when(context.createType)
        .calledWith('SignerPayload', expect.objectContaining({ genesisHash }))
        .mockReturnValue(mockSignerPayload);

      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('FOO');

      let tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
          mortality: { immortal: true },
        },
        context
      );

      const result = await tx.toSignablePayload();

      expect(result).toMatchObject(
        expect.objectContaining({
          payload: 'fakePayload',
          rawPayload: 'fakeRawPayload',
          method: expect.stringContaining('0x'),
          metadata: {},
          multiSig: null,
        })
      );

      when(context.createType)
        .calledWith(
          'ExtrinsicEra',
          expect.objectContaining({ current: expect.any(Number), period: expect.any(Number) })
        )
        .mockReturnValue(era);

      dsMockUtils.createTxMock('multiSig', 'createProposal');

      tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
          mortality: { immortal: false, lifetime: new BigNumber(32) },
          multiSig: entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID }),
        },
        context
      );

      const { multiSig } = await tx.toSignablePayload();

      expect(multiSig).toEqual(DUMMY_ACCOUNT_ID);

      expect(context.createType).toHaveBeenCalledWith(
        'ExtrinsicEra',
        expect.objectContaining({ current: expect.any(Number), period: expect.any(Number) })
      );

      tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
          mortality: { immortal: false },
        },
        context
      );

      context.getNonce.mockReturnValue(new BigNumber(-1));
      const mockIndex = dsMockUtils.createMockIndex(new BigNumber(3));

      const mockNextIndex = dsMockUtils.createCallMock('accountNonceApi', 'accountNonce', {
        returnValue: mockIndex,
      });

      await tx.toSignablePayload();

      expect(mockNextIndex).toHaveBeenCalled();
    });

    it('should refuse a proposal whose expiry has passed', async () => {
      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          args: tuple('FOO'),
          resolver: undefined,
          multiSig: entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID }),
          multiSigOpts: { expiry: new Date('10/14/1987') },
        },
        context
      );

      await expect(tx.toSignablePayload()).rejects.toThrow(
        'The expiry of a MultiSig proposal must be in the future'
      );
    });

    it('should set multiSig to null for a transaction that is not for a MultiSig, whatever asProposal is', async () => {
      const mockBlockNumber = dsMockUtils.createMockU32(new BigNumber(1));

      dsMockUtils.configureMocks({
        contextOptions: {
          nonce: new BigNumber(3),
        },
      });

      dsMockUtils.createRpcMock('chain', 'getFinalizedHead', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: {
            header: {
              parentHash: 'hash',
              number: dsMockUtils.createMockCompact(mockBlockNumber),
              extrinsicsRoot: 'hash',
              stateRoot: 'hash',
            },
            extrinsics: undefined,
          },
        }),
      });

      const genesisHash = '0x12341234123412341234123412341234';
      jest.spyOn(context.polymeshApi.genesisHash, 'toString').mockReturnValue(genesisHash);

      dsMockUtils.createMockExtrinsicsEra();
      const mockSignerPayload = createMockSigningPayload();

      when(context.createType)
        .calledWith('SignerPayload', expect.objectContaining({ genesisHash }))
        .mockReturnValue(mockSignerPayload);

      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('FOO');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
          mortality: { immortal: true },
        },
        context
      );

      await expect(tx.toSignablePayload({}, false)).resolves.toMatchObject({ multiSig: null });
      await expect(tx.toSignablePayload()).resolves.toMatchObject({ multiSig: null });
    });

    it('should refuse to sign a transaction prepared for a MultiSig as anything but a proposal', async () => {
      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          args: tuple('FOO'),
          resolver: undefined,
          multiSig: entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID }),
        },
        context
      );

      await expect(tx.toSignablePayload({}, false)).rejects.toMatchObject({
        code: ErrorCode.ValidationError,
        message: expect.stringContaining('`actAsSigningKey`'),
        data: { signingAddress: txSpec.signingAddress, multiSigAddress: DUMMY_ACCOUNT_ID },
      });
    });

    it('should set multiSig address when asProposal is true and MultiSig is set', async () => {
      const mockBlockNumber = dsMockUtils.createMockU32(new BigNumber(1));

      dsMockUtils.configureMocks({
        contextOptions: {
          nonce: new BigNumber(3),
        },
      });

      dsMockUtils.createRpcMock('chain', 'getFinalizedHead', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: {
            header: {
              parentHash: 'hash',
              number: dsMockUtils.createMockCompact(mockBlockNumber),
              extrinsicsRoot: 'hash',
              stateRoot: 'hash',
            },
            extrinsics: undefined,
          },
        }),
      });

      const genesisHash = '0x12341234123412341234123412341234';
      jest.spyOn(context.polymeshApi.genesisHash, 'toString').mockReturnValue(genesisHash);

      dsMockUtils.createMockExtrinsicsEra();
      const mockSignerPayload = createMockSigningPayload();

      when(context.createType)
        .calledWith('SignerPayload', expect.objectContaining({ genesisHash }))
        .mockReturnValue(mockSignerPayload);

      dsMockUtils.createTxMock('multiSig', 'createProposal');

      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const args = tuple('FOO');

      const tx = new PolymeshTransaction(
        {
          ...txSpec,
          transaction,
          args,
          resolver: undefined,
          mortality: { immortal: true },
          multiSig: entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID }),
        },
        context
      );

      const result = await tx.toSignablePayload({}, true);

      expect(result.multiSig).toEqual(DUMMY_ACCOUNT_ID);
    });
  });

  describe('Ethereum signing path', () => {
    /**
     * SS58 (format 42) encoding of `<ALITH_H160> ++ [0xEE; 12]` — the Account the `revive` pallet
     *   dispatches as for Alith's Ethereum key
     */
    const ethSs58Address = '5HYRCKHYJN9z5xUtfFkyMj4JUhsAwWyvuU8vKB1FcnYTf9ZQ';
    const sentinelAddress = '0x6d6f646c70792f70616464720000000000000000';

    /**
     * `signTransaction` / `sendTransaction` control whether the signer *implements* that method,
     *   since that is what the SDK derives its submission mode from
     */
    const buildEthSigner = ({
      signTransaction = true,
      sendTransaction = false,
      eip1559,
    }: {
      signTransaction?: boolean;
      sendTransaction?: boolean;
      eip1559?: boolean;
    } = {}): {
      capabilities: { eip1559?: boolean };
      signTransaction?: jest.Mock;
      sendTransaction?: jest.Mock;
    } => ({
      capabilities: eip1559 === undefined ? {} : { eip1559 },
      ...(signTransaction ? { signTransaction: jest.fn().mockResolvedValue('0xrawsigned') } : {}),
      ...(sendTransaction ? { sendTransaction: jest.fn().mockResolvedValue('0xethtxhash') } : {}),
    });

    /**
     * The signer's `sendTransaction` mock, for tests that built a broadcasting signer. Throws
     *   rather than asserting non-null, so a helper misuse fails as itself instead of as an
     *   inscrutable "cannot read property of undefined"
     */
    const sendMockOf = (signer: ReturnType<typeof buildEthSigner>): jest.Mock => {
      const { sendTransaction } = signer;

      if (!sendTransaction) {
        throw new Error('expected the signer to implement sendTransaction');
      }

      return sendTransaction;
    };

    const mockReviveApi = (): void => {
      dsMockUtils.createCallMock('reviveApi', 'gasPrice', {
        returnValue: { toString: () => '100000000000000' },
      });
      dsMockUtils.createCallMock('reviveApi', 'nonce', {
        returnValue: { toString: () => '0' },
      });
      dsMockUtils.createCallMock('reviveApi', 'ethTransactWithConfig', {
        returnValue: { isErr: false, asOk: { ethGas: { toString: () => '1842' } } },
      });
      dsMockUtils.setConstMock('revive', 'nativeToEthRatio', {
        returnValue: dsMockUtils.createMockU64(new BigNumber(1000000000000)),
      });
    };

    const ethTxSpec = { ...txSpec, signingAddress: ethSs58Address };

    beforeEach(() => {
      context = dsMockUtils.getContextInstance({
        // the gas-derived fee on this path is ~184,200 base units, so fund well past it
        balance: {
          free: new BigNumber(10000000),
          locked: new BigNumber(0),
          total: new BigNumber(10000000),
        },
        getEthSigner: buildEthSigner() as never,
        getEthRuntimePalletsAddress: sentinelAddress,
        getEthChainId: new BigNumber(1641818),
      });
      context.ss58Format = new BigNumber(42);
      mockReviveApi();

      dsMockUtils.createRpcMock('chain', 'getBlock').mockResolvedValue(
        dsMockUtils.createMockSignedBlock({
          block: {
            header: {
              number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(1))),
              parentHash: 'hash',
              stateRoot: 'hash',
              extrinsicsRoot: 'hash',
            },
            extrinsics: undefined,
          },
        })
      );
    });

    describe('routing', () => {
      it('should throw if no Ethereum signer is attached to the SDK instance', async () => {
        context.getEthSigner.mockReturnValue(undefined);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        await expect(tx.run()).rejects.toThrow(
          'There is no Ethereum signer associated with the SDK instance'
        );
      });

      it('should fall back to polling when the connection has no subscription support', async () => {
        context.supportsSubscription.mockReturnValue(false);
        dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

        const fakeReceipt = new SubmittableResult({
          blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
          status: dsMockUtils.createMockExtrinsicStatus({
            Finalized: dsMockUtils.createMockHash('blockHash'),
          }),
          txHash: dsMockUtils.createMockHash('txHash'),
          txIndex: 1,
        });

        // these exercise wallet-broadcast mechanics, not the scan strategy
        context.supportsSubscription.mockReturnValue(false);
        jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        await tx.run();

        expect(tx.status).toBe(TransactionStatus.Succeeded);
      });

      it('should attribute fees to the caller even when a third party is set to pay them', async () => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          {
            ...ethTxSpec,
            paidForBy: entityMockUtils.getIdentityInstance(),
            transaction,
            args: tuple('FOO'),
            resolver: undefined,
          },
          context
        );

        const { payingAccountData } = await tx.getTotalFees();

        expect(payingAccountData.type).toBe(PayingAccountType.Caller);
      });

      it('should throw a NotSupported error when acting as a MultiSig signer', async () => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          {
            ...ethTxSpec,
            multiSig: entityMockUtils.getMultiSigInstance(),
            transaction,
            args: tuple('FOO'),
            resolver: undefined,
          },
          context
        );

        await expect(tx.runAsProposal()).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.NotSupported })
        );
      });

      describe('from Polymesh 8.1.1, where the chain delegates Ethereum fees', () => {
        beforeEach(() => {
          context.supportsEthFeeDelegation.mockReturnValue(true);
        });

        it('should attribute fees to a third party set to pay them', async () => {
          const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
          const payerAccount = entityMockUtils.getAccountInstance({ address: 'payerAddress' });
          const payer = entityMockUtils.getIdentityInstance({
            getPrimaryAccount: {
              account: payerAccount,
              permissions: {
                assets: null,
                portfolios: null,
                transactions: null,
                transactionGroups: [],
              },
            },
          });
          const tx = new PolymeshTransaction(
            {
              ...ethTxSpec,
              paidForBy: payer,
              transaction,
              args: tuple('FOO'),
              resolver: undefined,
            },
            context
          );

          const { payingAccountData } = await tx.getTotalFees();

          expect(payingAccountData.type).toBe(PayingAccountType.Other);
          expect(payingAccountData.account.address).toBe('payerAddress');
        });

        it('should attribute fees to a subsidizer', async () => {
          const subsidizer = entityMockUtils.getAccountInstance({ address: 'subsidizer' });
          (context.accountSubsidy as jest.Mock).mockResolvedValue({
            subsidy: entityMockUtils.getSubsidyInstance({ subsidizer: 'subsidizer' }),
            allowance: new BigNumber(1000),
          });
          const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
          const tx = new PolymeshTransaction(
            { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
            context
          );

          const { payingAccountData } = await tx.getTotalFees();

          expect(payingAccountData.type).toBe(PayingAccountType.Subsidy);
          expect(payingAccountData.account.address).toBe(subsidizer.address);
        });

        it("should let an Ethereum key sign for a MultiSig, attributing fees to the MultiSig's payer", async () => {
          const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
          dsMockUtils.createTxMock('multiSig', 'createProposal');

          const multiSig = entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID });
          const payerIdentity = entityMockUtils.getIdentityInstance({ did: 'payerDid' });
          const payerAccount = entityMockUtils.getAccountInstance({ address: 'payerAddress' });
          multiSig.getPayer = jest.fn().mockResolvedValue(payerIdentity);
          payerIdentity.getPrimaryAccount = jest.fn().mockResolvedValue({ account: payerAccount });

          const tx = new PolymeshTransaction(
            { ...ethTxSpec, multiSig, transaction, args: tuple('FOO'), resolver: undefined },
            context
          );

          const { payingAccountData } = await tx.getTotalFees();

          expect(payingAccountData.type).toBe(PayingAccountType.MultiSigCreator);
          expect(payingAccountData.account.address).toBe('payerAddress');
        });
      });

      it('should throw a ValidationError if mortality was explicitly set', async () => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          {
            ...ethTxSpec,
            mortality: { immortal: true },
            transaction,
            args: tuple('FOO'),
            resolver: undefined,
          },
          context
        );

        await expect(tx.run()).rejects.toThrow(
          'Mortality cannot be set for a transaction signed by an Ethereum key'
        );
      });
    });

    describe('when the SDK broadcasts', () => {
      it('should sign, submit as a bare revive.ethTransact and track it like a native transaction', async () => {
        const ethSigner = buildEthSigner();
        context.getEthSigner.mockReturnValue(ethSigner);

        const ethTransact = dsMockUtils.createTxMock('revive', 'ethTransact', {
          autoResolve: false,
        });
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        const runPromise = tx.run().catch(noop);

        await fakePromises();

        dsMockUtils.updateTxStatus(ethTransact, MockTxStatus.InBlock);
        await fakePromise();
        dsMockUtils.updateTxStatus(ethTransact, MockTxStatus.Succeeded);
        await fakePromise();
        await runPromise;

        expect(ethSigner.signTransaction).toHaveBeenCalledWith(
          expect.objectContaining({
            to: sentinelAddress,
            value: '0x0',
            chainId: '0x190d5a',
            nonce: '0x0',
            type: '0x2',
          })
        );
        expect(ethTransact).toHaveBeenCalledWith('0xrawsigned');
        expect(tx.status).toBe(TransactionStatus.Succeeded);
        // the SDK submitted this itself, so there is no separate Ethereum hash to expose
        expect(tx.ethTxHash).toBeUndefined();
      });

      it('should sign with the nonce set through `ProcedureOpts` rather than the on-chain one', async () => {
        const ethSigner = buildEthSigner();
        context.getEthSigner.mockReturnValue(ethSigner);
        context.getNonce.mockReturnValue(new BigNumber(9));

        const ethTransact = dsMockUtils.createTxMock('revive', 'ethTransact', {
          autoResolve: false,
        });
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        const runPromise = tx.run().catch(noop);

        await fakePromises();

        dsMockUtils.updateTxStatus(ethTransact, MockTxStatus.InBlock);
        await fakePromise();
        dsMockUtils.updateTxStatus(ethTransact, MockTxStatus.Succeeded);
        await fakePromise();
        await runPromise;

        // the caller's nonce is used verbatim, rather than the `0x0` the chain reports
        expect(ethSigner.signTransaction).toHaveBeenCalledWith(
          expect.objectContaining({ nonce: '0x9' })
        );
      });
    });

    describe('when the wallet broadcasts', () => {
      it('should broadcast through the wallet and expose the Ethereum transaction hash', async () => {
        const ethSigner = buildEthSigner({ signTransaction: false, sendTransaction: true });
        context.getEthSigner.mockReturnValue(ethSigner);
        dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

        const fakeReceipt = new SubmittableResult({
          blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
          status: dsMockUtils.createMockExtrinsicStatus({
            Finalized: dsMockUtils.createMockHash('blockHash'),
          }),
          txHash: dsMockUtils.createMockHash('txHash'),
          txIndex: 1,
        });

        // these exercise wallet-broadcast mechanics, not the scan strategy
        context.supportsSubscription.mockReturnValue(false);
        jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        await tx.run();

        expect(ethSigner.sendTransaction).toHaveBeenCalled();
        // the wallet owns the nonce in this mode
        expect(sendMockOf(ethSigner).mock.calls[0][0].nonce).toBeUndefined();
        expect(tx.ethTxHash).toBe('0xethtxhash');
        expect(tx.txHash).toBe('0xethtxhash');
        expect(tx.status).toBe(TransactionStatus.Succeeded);
      });

      it('should surface a reverted inner dispatch as an error rather than a success', async () => {
        /*
         * the outer `revive.ethTransact` extrinsic emits `ExtrinsicSuccess` even when the inner
         *   call failed, so without the `EthExtrinsicRevert` check this would resolve successfully
         */
        const ethSigner = buildEthSigner({ signTransaction: false, sendTransaction: true });
        context.getEthSigner.mockReturnValue(ethSigner);
        dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

        const fakeReceipt = new SubmittableResult({
          blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
          status: dsMockUtils.createMockExtrinsicStatus({
            Finalized: dsMockUtils.createMockHash('blockHash'),
          }),
          txHash: dsMockUtils.createMockHash('txHash'),
          txIndex: 1,
        });

        const revertError = new PolymeshError({
          code: ErrorCode.TransactionReverted,
          message:
            'identity.AlreadyLinked: One secondary or primary key can only belong to one DID',
        });

        // these exercise wallet-broadcast mechanics, not the scan strategy
        context.supportsSubscription.mockReturnValue(false);
        jest.spyOn(baseUtils, 'pollForTransactionFinalization').mockResolvedValue(fakeReceipt);
        jest.spyOn(baseUtils, 'getExtrinsicFailure').mockReturnValue(revertError);

        const resolver = jest.fn();
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver },
          context
        );

        await expect(tx.run()).rejects.toThrowError(revertError);

        expect(tx.status).toBe(TransactionStatus.Failed);
        // the resolver must not run for a transaction that actually failed
        expect(resolver).not.toHaveBeenCalled();
      });
    });

    describe('submission timeouts', () => {
      /**
       * A wallet-broadcast transaction with a never-answered confirmation prompt — the case a
       *   broadcast timeout exists for
       */
      const buildStalledBroadcast = (
        submission: { broadcastTimeout?: number; watchTimeout?: number } = {}
      ): PolymeshTransaction<undefined, void, [string]> => {
        const ethSigner = buildEthSigner({ signTransaction: false, sendTransaction: true });
        sendMockOf(ethSigner).mockReturnValue(new Promise(noop));
        context.getEthSigner.mockReturnValue(ethSigner);
        context.supportsSubscription.mockReturnValue(false);
        dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

        return new PolymeshTransaction(
          { ...ethTxSpec, submission, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );
      };

      it('should throw a TransactionTimeout if the wallet does not broadcast in time', async () => {
        const tx = buildStalledBroadcast({ broadcastTimeout: 5000 });

        const runPromise = tx.run();

        await fakePromise();
        jest.advanceTimersByTime(5000);

        await expect(runPromise).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.TransactionTimeout })
        );
      });

      it('should close the status subscription of a broadcast that completes after the timeout', async () => {
        context.supportsSubscription.mockReturnValue(true);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
          autoResolve: false,
        });
        const unsub = jest.fn();
        let acknowledge: (unsub: () => void) => void = noop;
        (transaction().send as unknown as jest.Mock).mockReturnValue(
          new Promise(resolve => {
            acknowledge = resolve;
          })
        );
        const tx = new PolymeshTransaction(
          {
            ...txSpec,
            submission: { broadcastTimeout: 5000 },
            transaction,
            args: tuple('FOO'),
            resolver: undefined,
          },
          context
        );

        const broadcasting = tx.broadcast();
        broadcasting.catch(noop);

        // let the broadcast reach the node, which is slow to acknowledge it
        await fakePromise(40);
        expect(transaction().send).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(5000);
        await expect(broadcasting).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.TransactionTimeout })
        );
        expect(unsub).not.toHaveBeenCalled();

        acknowledge(unsub);
        await fakePromise();
        await fakePromise();

        // nothing is listening any more
        expect(unsub).toHaveBeenCalledTimes(1);
      });

      it('should ignore a wallet that broadcasts after the timeout', async () => {
        const tx = buildStalledBroadcast({ broadcastTimeout: 5000 });
        let answer: (hash: string) => void = noop;
        const ethSigner = buildEthSigner({ signTransaction: false, sendTransaction: true });
        sendMockOf(ethSigner).mockReturnValue(
          new Promise(resolve => {
            answer = resolve;
          })
        );
        context.getEthSigner.mockReturnValue(ethSigner);

        const broadcasting = tx.broadcast();
        broadcasting.catch(noop);
        await fakePromise(40);
        expect(sendMockOf(ethSigner)).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(5000);
        await expect(broadcasting).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.TransactionTimeout })
        );
        const { status } = tx;

        // a wallet's broadcast has no status subscription to close
        answer('0xlatehash');
        await fakePromise(40);

        expect(tx.status).toBe(status);
        expect(tx.txHash).toBeUndefined();
      });

      it('should wait indefinitely for the broadcast when no timeout is set', async () => {
        const tx = buildStalledBroadcast();
        let settled = false;

        const runPromise = tx.run().catch(noop);
        // eslint-disable-next-line @typescript-eslint/no-floating-promises
        runPromise.then(() => {
          settled = true;
        });

        await fakePromise();
        jest.advanceTimersByTime(600000);
        await fakePromise();

        expect(settled).toBe(false);
      });

      it('should throw a TransactionTimeout if the transaction is not found in time', async () => {
        const ethSigner = buildEthSigner({ signTransaction: false, sendTransaction: true });
        context.getEthSigner.mockReturnValue(ethSigner);
        context.supportsSubscription.mockReturnValue(false);
        dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

        // the transaction is broadcast, but never turns up in a block
        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockReturnValue(new Promise(noop) as never);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          {
            ...ethTxSpec,
            submission: { watchTimeout: 5000 },
            transaction,
            args: tuple('FOO'),
            resolver: undefined,
          },
          context
        );

        const runPromise = tx.run();

        await fakePromise();
        jest.advanceTimersByTime(5000);

        await expect(runPromise).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.TransactionTimeout })
        );

        /*
         * the transaction was broadcast and may still be included — reporting `Failed` would
         *   assert something untrue, so the last observed status has to stand
         */
        expect(tx.status).toBe(TransactionStatus.Running);
        expect(tx.ethTxHash).toBe('0xethtxhash');
      });
    });

    describe('method: broadcast', () => {
      const buildWalletBroadcastTx = <T>(
        resolver: T,
        preRunValidation?: jest.Mock
      ): {
        tx: PolymeshTransaction<T, T, [string]>;
        ethSigner: ReturnType<typeof buildEthSigner>;
      } => {
        const ethSigner = buildEthSigner({ signTransaction: false, sendTransaction: true });
        context.getEthSigner.mockReturnValue(ethSigner);
        context.supportsSubscription.mockReturnValue(false);
        dsMockUtils.createTxMock('revive', 'ethTransact', { autoResolve: false });

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver, preRunValidation },
          context
        );

        return { tx, ethSigner };
      };

      const fakeReceipt = (): SubmittableResult =>
        new SubmittableResult({
          blockNumber: dsMockUtils.createMockU32(new BigNumber(101)),
          status: dsMockUtils.createMockExtrinsicStatus({
            Finalized: dsMockUtils.createMockHash('blockHash'),
          }),
          txHash: dsMockUtils.createMockHash('txHash'),
          txIndex: 1,
        });

      it('should return the hashes without waiting for the transaction to be included', async () => {
        const { tx, ethSigner } = buildWalletBroadcastTx(undefined);

        const pollSpy = jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockReturnValue(new Promise(noop) as never);

        const handle = await tx.broadcast();

        expect(ethSigner.sendTransaction).toHaveBeenCalled();
        expect(handle.txHash).toBe('0xethtxhash');
        expect(handle.ethTxHash).toBe('0xethtxhash');
        expect(handle.startingBlock).toEqual(new BigNumber(100));
        expect(tx.status).toBe(TransactionStatus.Running);
        // the whole point: no block scan was started
        expect(pollSpy).not.toHaveBeenCalled();
      });

      it('should return from watch the same value run would have', async () => {
        const { tx } = buildWalletBroadcastTx('resolved value');

        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockResolvedValue(fakeReceipt() as never);

        const handle = await tx.broadcast();

        await expect(handle.watch()).resolves.toBe('resolved value');

        expect(tx.status).toBe(TransactionStatus.Succeeded);
        expect(tx.result).toBe('resolved value');
        expect(tx.blockHash).toBe('blockHash');
        expect(tx.txIndex).toEqual(new BigNumber(1));
      });

      it('should allow watch to be retried after it times out', async () => {
        const { tx } = buildWalletBroadcastTx('resolved value');

        const pollSpy = jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockReturnValue(new Promise(noop) as never);

        const handle = await tx.broadcast();

        const timingOut = handle.watch({ timeout: 5000 });

        await fakePromise();
        jest.advanceTimersByTime(5000);

        await expect(timingOut).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.TransactionTimeout })
        );

        // the timeout was the only bound on the scan, which was stopped when it expired
        const [, , , pollOptions] = pollSpy.mock.calls[0] ?? [];
        expect(pollOptions?.maxAttempts).toBe(Infinity);
        expect(pollOptions?.signal?.aborted).toBe(true);

        // nothing is resubmitted on a retry — the scan simply starts again
        pollSpy.mockResolvedValue(fakeReceipt() as never);

        await expect(handle.watch()).resolves.toBe('resolved value');
        expect(tx.status).toBe(TransactionStatus.Succeeded);
        // with no timeout the scan keeps its default wait
        expect(pollSpy.mock.calls[1]?.[3]?.maxAttempts).toBeUndefined();
      });

      it('should say what the last failed read threw when the timeout asked for expires', async () => {
        const { tx } = buildWalletBroadcastTx('resolved value');

        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockImplementation((_matcher, _startingBlock, _context, opts) => {
            opts!.progress!.lastError = 'bad gateway';

            return new Promise(noop);
          });

        const { watch } = await tx.broadcast();

        const timingOut = watch({ timeout: 5000 });
        timingOut.catch(noop);
        await fakePromise();
        jest.advanceTimersByTime(5000);

        await expect(timingOut).rejects.toThrow(
          expect.objectContaining({
            code: ErrorCode.TransactionTimeout,
            data: expect.objectContaining({ error: 'bad gateway', watchTimeout: 5000 }),
          })
        );
      });

      it('should leave the status alone when the scan gives up after its default wait', async () => {
        const { tx } = buildWalletBroadcastTx('resolved value');

        const pollSpy = jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockImplementation((_matcher, _startingBlock, _context, opts) => {
            opts!.progress!.lastError = 'bad gateway';

            return Promise.reject(
              new PolymeshError({ code: ErrorCode.TransactionTimeout, message: 'not found' })
            );
          });

        const handle = await tx.broadcast();

        const error = await handle.watch().catch((err: PolymeshError) => err);

        // the error says where to resume from, as it does when a timeout that was asked for expires
        expect(error).toEqual(
          expect.objectContaining({
            code: ErrorCode.TransactionTimeout,
            message: expect.stringContaining('network.watchTransaction'),
            data: expect.objectContaining({
              txHash: handle.txHash,
              startingBlock: handle.startingBlock,
              error: 'bad gateway',
            }),
          })
        );
        // it may still be included, so it has not failed
        expect(tx.status).toBe(TransactionStatus.Running);
        expect(tx.error).toBeUndefined();

        pollSpy.mockResolvedValue(fakeReceipt() as never);

        await expect(handle.watch()).resolves.toBe('resolved value');
      });

      it('should watch without a bound when the timeout is Infinity', async () => {
        const { tx } = buildWalletBroadcastTx('resolved value');

        const pollSpy = jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockResolvedValue(fakeReceipt() as never);

        const handle = await tx.broadcast();

        // a timer given `Infinity` fires at once, which would reject this
        await expect(handle.watch({ timeout: Infinity })).resolves.toBe('resolved value');
        expect(pollSpy.mock.calls[0]?.[3]?.maxAttempts).toBe(Infinity);
      });

      it('should throw if watch is called while a previous call is still in flight', async () => {
        const { tx } = buildWalletBroadcastTx(undefined);

        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockReturnValue(new Promise(noop) as never);

        const handle = await tx.broadcast();

        // still scanning, since the mocked poll never settles
        const inFlight = handle.watch();
        inFlight.catch(noop);

        await expect(handle.watch()).rejects.toThrow('already being watched');
      });

      it('should throw if the transaction has already been broadcast', async () => {
        const { tx } = buildWalletBroadcastTx(undefined);

        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockReturnValue(new Promise(noop) as never);

        await tx.broadcast();

        await expect(tx.broadcast()).rejects.toThrow('Cannot re-run a Transaction');
        await expect(tx.run()).rejects.toThrow('Cannot re-run a Transaction');
      });

      it('should run preRunValidation before anything is submitted', async () => {
        const preRunValidation = jest.fn().mockResolvedValue(undefined);
        const { tx, ethSigner } = buildWalletBroadcastTx(undefined, preRunValidation);

        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockReturnValue(new Promise(noop) as never);

        await tx.broadcast();

        expect(preRunValidation).toHaveBeenCalledWith({
          asProposal: false,
          getTotalFees: expect.any(Function),
        });
        expect(ethSigner.sendTransaction).toHaveBeenCalled();
      });

      it('should mark the transaction as failed if the broadcast itself fails', async () => {
        const validationError = new PolymeshError({
          code: ErrorCode.InsufficientBalance,
          message: 'Insufficient balance',
        });
        const preRunValidation = jest.fn().mockRejectedValue(validationError);
        const { tx, ethSigner } = buildWalletBroadcastTx(undefined, preRunValidation);

        await expect(tx.broadcast()).rejects.toThrow(validationError);

        expect(tx.status).toBe(TransactionStatus.Failed);
        expect(ethSigner.sendTransaction).not.toHaveBeenCalled();
      });

      it('should report inclusion as soon as the transaction lands in a block', async () => {
        const { tx } = buildWalletBroadcastTx(undefined);

        jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockImplementation((_matcher, _startingBlock, _context, _pollOptions, onInBlock) => {
            onInBlock?.({
              blockHash: 'inBlockHash',
              blockNumber: new BigNumber(100),
              txIndex: 3,
            });

            // the finalized result never arrives, leaving the transaction at its InBlock state
            return new Promise(noop);
          });

        const handle = await tx.broadcast();

        handle.watch().catch(noop);
        await fakePromise();

        expect(tx.status).toBe(TransactionStatus.InBlock);
        expect(tx.blockHash).toBe('inBlockHash');
        expect(tx.blockNumber).toEqual(new BigNumber(100));
        expect(tx.txIndex).toEqual(new BigNumber(3));
      });

      describe('outcome while in a block', () => {
        const revertError = new PolymeshError({
          code: ErrorCode.TransactionReverted,
          message: 'Bad origin',
        });
        const failedInclusion = {
          blockHash: 'firstHash',
          blockNumber: new BigNumber(100),
          txIndex: 3,
          error: revertError,
        };

        /**
         * Start watching a broadcast transaction, with control over what the block scan reports
         */
        const startWatching = async (
          timeout?: number
        ): Promise<{
          tx: PolymeshTransaction<string, string, [string]>;
          watching: Promise<string>;
          reportInBlock: (info: baseUtils.TransactionInclusionInfo) => void;
          finalize: (receipt: SubmittableResult) => void;
          seen: unknown[];
        }> => {
          const { tx } = buildWalletBroadcastTx('resolved value');
          let reportInBlock: (info: baseUtils.TransactionInclusionInfo) => void = noop;
          let finalize: (receipt: SubmittableResult) => void = noop;

          jest
            .spyOn(baseUtils, 'pollForTransactionFinalization')
            .mockImplementation((_matcher, _startingBlock, _context, _pollOptions, onInBlock) => {
              reportInBlock = onInBlock ?? noop;

              return new Promise(resolve => {
                finalize = resolve;
              });
            });

          const seen: unknown[] = [];
          const { watch } = await tx.broadcast();
          tx.onStatusChange(({ status, blockHash, error, succeededInBlock }) =>
            seen.push({ status, blockHash, error, succeededInBlock })
          );

          const watching = watch(timeout ? { timeout } : {});
          watching.catch(noop);

          return { tx, watching, reportInBlock, finalize, seen };
        };

        it('should set the error if the transaction failed, without rejecting', async () => {
          const { tx, watching, reportInBlock, seen } = await startWatching();
          const settled = jest.fn();
          watching.then(settled, settled);

          reportInBlock(failedInclusion);
          await fakePromise();

          expect(tx.status).toBe(TransactionStatus.InBlock);
          expect(seen).toEqual([
            {
              status: TransactionStatus.InBlock,
              blockHash: 'firstHash',
              error: revertError,
              succeededInBlock: false,
            },
          ]);
          expect(settled).not.toHaveBeenCalled();
        });

        it('should report again, without the error, if a later block has it succeed', async () => {
          const { reportInBlock, seen } = await startWatching();

          reportInBlock(failedInclusion);
          reportInBlock({
            blockHash: 'secondHash',
            blockNumber: new BigNumber(101),
            txIndex: 1,
          });

          expect(seen).toEqual([
            {
              status: TransactionStatus.InBlock,
              blockHash: 'firstHash',
              error: revertError,
              succeededInBlock: false,
            },
            {
              status: TransactionStatus.InBlock,
              blockHash: 'secondHash',
              error: undefined,
              succeededInBlock: true,
            },
          ]);
        });

        it('should clear the error if the transaction succeeded in the final block', async () => {
          const { tx, watching, reportInBlock, finalize } = await startWatching();

          reportInBlock(failedInclusion);
          finalize(fakeReceipt());

          await expect(watching).resolves.toBe('resolved value');
          expect(tx.status).toBe(TransactionStatus.Succeeded);
          expect(tx.error).toBeUndefined();
          expect(tx.succeededInBlock).toBe(true);
        });

        it('should ignore what the scan finds after the watch has timed out', async () => {
          const { tx, watching, reportInBlock, seen } = await startWatching(5000);

          await fakePromise();
          jest.advanceTimersByTime(5000);
          await expect(watching).rejects.toThrow(
            expect.objectContaining({ code: ErrorCode.TransactionTimeout })
          );

          reportInBlock(failedInclusion);

          expect(seen).toEqual([]);
          expect(tx.status).toBe(TransactionStatus.Running);
        });

        it('should keep the outcome in the block when the watch then times out', async () => {
          const { tx, watching, reportInBlock } = await startWatching(5000);

          reportInBlock({ blockHash: 'firstHash', blockNumber: new BigNumber(100), txIndex: 3 });

          await fakePromise();
          jest.advanceTimersByTime(5000);
          await expect(watching).rejects.toThrow(
            expect.objectContaining({ code: ErrorCode.TransactionTimeout })
          );

          // the timeout is thrown, not stored: the transaction did not fail in that block
          expect(tx.status).toBe(TransactionStatus.InBlock);
          expect(tx.succeededInBlock).toBe(true);
          expect(tx.error).toBeUndefined();
        });

        it('should keep the error from the block when the watch then times out', async () => {
          const { tx, watching, reportInBlock } = await startWatching(5000);

          reportInBlock(failedInclusion);

          await fakePromise();
          jest.advanceTimersByTime(5000);
          await expect(watching).rejects.toThrow(
            expect.objectContaining({ code: ErrorCode.TransactionTimeout })
          );

          expect(tx.status).toBe(TransactionStatus.InBlock);
          expect(tx.succeededInBlock).toBe(false);
          expect(tx.error).toBe(revertError);
        });
      });

      it('should leave a subscribed block scan bounded only by the timeout given', async () => {
        const { tx } = buildWalletBroadcastTx('resolved value');
        context.supportsSubscription.mockReturnValue(true);

        const subscribeSpy = jest
          .spyOn(baseUtils, 'subscribeForTransactionFinalization')
          .mockResolvedValue(fakeReceipt() as never);

        const handle = await tx.broadcast();

        await expect(handle.watch({ timeout: 5000 })).resolves.toBe('resolved value');

        expect(subscribeSpy.mock.lastCall?.[4]?.maxFinalizedBlocks).toBe(Infinity);
      });

      it('should subscribe for the block scan where the connection supports it', async () => {
        const { tx } = buildWalletBroadcastTx('resolved value');
        context.supportsSubscription.mockReturnValue(true);

        const subscribeSpy = jest
          .spyOn(baseUtils, 'subscribeForTransactionFinalization')
          .mockResolvedValue(fakeReceipt() as never);
        const pollSpy = jest.spyOn(baseUtils, 'pollForTransactionFinalization');

        const handle = await tx.broadcast();

        await expect(handle.watch()).resolves.toBe('resolved value');

        expect(subscribeSpy).toHaveBeenCalled();
        expect(pollSpy).not.toHaveBeenCalled();
      });

      it('should return the result already watched to completion rather than scanning again', async () => {
        const { tx } = buildWalletBroadcastTx('resolved value');

        const pollSpy = jest
          .spyOn(baseUtils, 'pollForTransactionFinalization')
          .mockResolvedValue(fakeReceipt() as never);

        const handle = await tx.broadcast();

        await expect(handle.watch()).resolves.toBe('resolved value');
        await expect(handle.watch()).resolves.toBe('resolved value');

        expect(pollSpy).toHaveBeenCalledTimes(1);
      });

      describe('status from the node', () => {
        type Report = (receipt: { status: Record<string, boolean> }) => void;

        /**
         * Broadcast a native transaction over a connection that supports subscriptions
         */
        const startBroadcast = async (): Promise<{
          tx: PolymeshTransaction<string, string, [string]>;
          watch: () => Promise<string>;
          report: Report;
          unsub: jest.Mock;
          finalize: (receipt: SubmittableResult) => void;
          statuses: TransactionStatus[];
          transaction: jest.Mock;
        }> => {
          context.supportsSubscription.mockReturnValue(true);

          const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
            autoResolve: false,
          });
          const tx = new PolymeshTransaction(
            { ...txSpec, transaction, args: tuple('FOO'), resolver: 'resolved value' },
            context
          );

          let finalize: (receipt: SubmittableResult) => void = noop;
          jest.spyOn(baseUtils, 'subscribeForTransactionFinalization').mockReturnValue(
            new Promise(resolve => {
              finalize = resolve;
            })
          );

          const statuses: TransactionStatus[] = [];
          tx.onStatusChange(({ status }) => statuses.push(status));

          const { watch } = await tx.broadcast();

          const sendMock = transaction().send as unknown as jest.Mock;
          const [[report]] = sendMock.mock.calls;
          const unsub = await sendMock.mock.results[0]?.value;

          return { tx, watch, report, unsub, finalize, statuses, transaction };
        };

        it('should sign first and submit with a status subscription', async () => {
          const { tx, transaction } = await startBroadcast();
          const extrinsic = transaction();

          expect(extrinsic.signAsync).toHaveBeenCalledTimes(1);
          expect(extrinsic.signAndSend).not.toHaveBeenCalled();
          expect(tx.txHash).toBe(extrinsic.hash.toString());
          expect(tx.status).toBe(TransactionStatus.Running);
        });

        it('should report Future, and Running once the node has the transaction ready', async () => {
          const { tx, report, statuses } = await startBroadcast();

          report({ status: { isFuture: true } });
          expect(tx.status).toBe(TransactionStatus.Future);

          report({ status: { isReady: true } });

          expect(statuses.slice(-3)).toEqual([
            TransactionStatus.Running,
            TransactionStatus.Future,
            TransactionStatus.Running,
          ]);
        });

        it('should apply a status the node reported before the broadcast returned', async () => {
          context.supportsSubscription.mockReturnValue(true);

          const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
            autoResolve: false,
          });
          (transaction().send as unknown as jest.Mock).mockImplementation((report: Report) => {
            report({ status: { isFuture: true } });

            return Promise.resolve(jest.fn());
          });
          const tx = new PolymeshTransaction(
            { ...txSpec, transaction, args: tuple('FOO'), resolver: undefined },
            context
          );
          const statuses: TransactionStatus[] = [];
          tx.onStatusChange(({ status }) => statuses.push(status));

          await tx.broadcast();

          expect(statuses.slice(-2)).toEqual([TransactionStatus.Running, TransactionStatus.Future]);
        });

        describe('when the connection is lost before the first status', () => {
          /**
           * A transaction whose submission is settled by the test, once it has been signed and sent
           */
          const sendTransaction = (): {
            tx: PolymeshTransaction<string, string, [string]>;
            refuse: (err: Error) => void;
          } => {
            context.supportsSubscription.mockReturnValue(true);

            let refuse: (err: Error) => void = noop;
            const sending = new Promise((_resolve, reject) => {
              refuse = reject;
            });
            const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
            (transaction().send as unknown as jest.Mock).mockReturnValue(
              // polkadot passes a refusal through several promises, so it comes some turns later
              Array.from({ length: 10 }).reduce<Promise<unknown>>(
                promise => promise.then(value => value),
                sending
              )
            );

            const tx = new PolymeshTransaction(
              { ...txSpec, transaction, args: tuple('FOO'), resolver: 'resolved value' },
              context
            );

            return { tx, refuse };
          };

          const loseConnection = async (): Promise<void> => {
            (context.polymeshApi as unknown as { emit: (event: string) => void }).emit(
              'disconnected'
            );
            await fakePromises();
            jest.advanceTimersByTime(1);
          };

          it('should return the hash and a watch that looks for the transaction', async () => {
            const { tx } = sendTransaction();
            jest
              .spyOn(baseUtils, 'subscribeForTransactionFinalization')
              .mockResolvedValue(fakeReceipt());

            const broadcasting = tx.broadcast();
            await fakePromises();
            expect(tx.status).toBe(TransactionStatus.Unapproved);

            await loseConnection();
            const { txHash, startingBlock, watch } = await broadcasting;

            expect(txHash).toBe(tx.txHash);
            expect(txHash).toBeDefined();
            expect(startingBlock).toEqual(new BigNumber(100));
            expect(tx.status).toBe(TransactionStatus.Running);
            await expect(watch()).resolves.toBe('resolved value');
          });

          it('should reject if the node had not answered the submission', async () => {
            const { tx, refuse } = sendTransaction();

            const broadcasting = tx.broadcast();
            broadcasting.catch(noop);
            await fakePromises();

            // the order polkadot does it in: what is unanswered is refused, then the event is sent
            refuse(new Error('disconnected from ws://node: 1006:: Abnormal Closure'));
            await loseConnection();

            await expect(broadcasting).rejects.toThrow('disconnected from ws://node');
            expect(tx.status).toBe(TransactionStatus.Failed);
          });
        });

        it.each(['isInvalid', 'isUsurped'])(
          'should reject the watch in flight as aborted when the status %s, and look for it again on a later watch',
          async flag => {
            const { tx, watch, report, unsub, finalize } = await startBroadcast();

            const watching = watch();
            watching.catch(noop);
            await fakePromise();

            report({ status: { [flag]: true } });

            await expect(watching).rejects.toThrow(
              expect.objectContaining({ code: ErrorCode.TransactionAborted })
            );
            expect(tx.status).toBe(TransactionStatus.Aborted);
            expect(unsub).toHaveBeenCalledTimes(1);

            // that was one node's view, and another can still include it
            const watchingAgain = watch();
            await fakePromise();
            finalize(fakeReceipt());

            await expect(watchingAgain).resolves.toBe('resolved value');
            expect(tx.status).toBe(TransactionStatus.Succeeded);
          }
        );

        it('should reject the watch in flight when the node drops the transaction, and look for it again on a later watch', async () => {
          const { tx, watch, report, unsub, finalize, statuses } = await startBroadcast();

          const watching = watch();
          watching.catch(noop);
          await fakePromise();

          report({ status: { isDropped: true } });

          await expect(watching).rejects.toThrow(
            expect.objectContaining({ code: ErrorCode.TransactionAborted })
          );
          expect(tx.status).toBe(TransactionStatus.Aborted);
          expect(tx.error?.code).toBe(ErrorCode.TransactionAborted);
          expect(unsub).toHaveBeenCalledTimes(1);

          // another node can still include it, so it is searched for rather than refused
          const watchingAgain = watch();
          await fakePromise();
          finalize(fakeReceipt());

          await expect(watchingAgain).resolves.toBe('resolved value');
          expect(tx.status).toBe(TransactionStatus.Succeeded);
          expect(tx.error).toBeUndefined();
          expect(statuses.slice(-2)).toEqual([
            TransactionStatus.Aborted,
            TransactionStatus.Succeeded,
          ]);
        });

        it('should move to Aborted when nothing is watching, and reject only the next watch', async () => {
          const { tx, watch, report, statuses, finalize } = await startBroadcast();

          report({ status: { isInvalid: true } });

          expect(tx.status).toBe(TransactionStatus.Aborted);
          expect(tx.error?.code).toBe(ErrorCode.TransactionAborted);

          await expect(watch()).rejects.toThrow(
            expect.objectContaining({ code: ErrorCode.TransactionAborted })
          );
          // reported once
          expect(statuses.filter(status => status === TransactionStatus.Aborted)).toHaveLength(1);

          const watchingAgain = watch();
          await fakePromise();
          finalize(fakeReceipt());

          await expect(watchingAgain).resolves.toBe('resolved value');
        });

        it('should leave the outcome in a block to the block scan', async () => {
          const { tx, report } = await startBroadcast();

          report({ status: { isInBlock: true } });
          report({ status: { isRetracted: true } });

          expect(tx.status).toBe(TransactionStatus.Running);
        });

        it('should stop the status updates once the transaction is final', async () => {
          const { tx, watch, report, unsub, finalize } = await startBroadcast();

          const watching = watch();
          await fakePromise();
          finalize(fakeReceipt());

          await expect(watching).resolves.toBe('resolved value');
          expect(unsub).toHaveBeenCalledTimes(1);

          report({ status: { isDropped: true } });

          expect(tx.status).toBe(TransactionStatus.Succeeded);
        });

        it('should stop the status updates when the node reports the transaction final', async () => {
          const { tx, report, unsub } = await startBroadcast();

          report({ status: { isFinalized: true } });
          report({ status: { isFuture: true } });

          expect(unsub).toHaveBeenCalledTimes(1);
          expect(tx.status).toBe(TransactionStatus.Running);
        });
      });

      it('should throw a NotSupported error for a MultiSig signer', async () => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          {
            ...txSpec,
            multiSig: entityMockUtils.getMultiSigInstance(),
            transaction,
            args: tuple('FOO'),
            resolver: undefined,
          },
          context
        );

        await expect(tx.broadcast()).rejects.toThrow(
          expect.objectContaining({
            code: ErrorCode.NotSupported,
            message: expect.stringContaining('`.broadcastAsProposal` should be called instead'),
          })
        );
      });
    });

    describe('method: getTotalFees', () => {
      it('should derive the gas fee from the dry run rather than payment_queryInfo', async () => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        const { fees } = await tx.getTotalFees();

        // 1842 gas * 10^14 wei / 10^12 ratio = 184,200 base units = 0.1842 POLYX
        expect(fees.gas).toEqual(new BigNumber(0.1842));
      });

      it('should report the gas fee in the same units as the native path', async () => {
        /*
         * the unit contract between the two branches: the Ethereum branch derives a base-unit
         *   figure from the dry run while the native branch goes through `balanceToBigNumber`.
         *   Both must end up as display POLYX, since `getTotalFees` sums the result with protocol
         *   fees and `assertFeesCovered` compares it against an Account balance, both of which are
         *   display values
         */
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
          // price the same call natively: 1842 gas * 10^14 / 10^12 = 184,200 base units
          gas: dsMockUtils.createMockBalance(new BigNumber(184200)),
        });

        const ethTx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );
        const { fees: ethFees } = await ethTx.getTotalFees();

        const nativeContext = dsMockUtils.getContextInstance({
          balance: {
            free: new BigNumber(10000000),
            locked: new BigNumber(0),
            total: new BigNumber(10000000),
          },
        });
        nativeContext.ss58Format = new BigNumber(42);

        const nativeTx = new PolymeshTransaction(
          { ...txSpec, transaction, args: tuple('FOO'), resolver: undefined },
          nativeContext
        );
        const { fees: nativeFees } = await nativeTx.getTotalFees();

        expect(ethFees.gas).toEqual(nativeFees.gas);
      });
    });

    describe('method: toSignablePayload', () => {
      it('should throw NotSupported, since an Ethereum key cannot sign a SCALE payload', async () => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        await expect(tx.toSignablePayload()).rejects.toThrow(
          'A SCALE `SignerPayload` cannot be produced for a transaction signed by an Ethereum key'
        );
      });
    });

    describe('method: toSignableCall', () => {
      it('should return the address the wallet sends the call to', async () => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        await expect(tx.toSignableCall()).resolves.toEqual({
          humanReadable: { section: 'asset', method: 'registerUniqueTicker', args: {} },
          data: '0x02',
          to: sentinelAddress,
        });
      });
    });

    describe('method: toEthSignablePayload', () => {
      it('should build a detached payload carrying the request and the decoded call', async () => {
        const tag = TxTags.asset.RegisterUniqueTicker;
        jest.spyOn(utilsConversionModule, 'transactionHexToTxTag').mockReturnValue(tag);
        context.getTransactionArguments.mockReturnValue([]);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        const result = await tx.toEthSignablePayload();

        expect(result.transaction).toEqual(
          expect.objectContaining({
            to: sentinelAddress,
            value: '0x0',
            // a detached signer cannot own the nonce, so it is always resolved
            nonce: '0x0',
          })
        );
        expect(result.tag).toBe(tag);
      });

      it('should refuse a proposal whose expiry has passed', async () => {
        const tx = new PolymeshTransaction(
          {
            ...ethTxSpec,
            transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
            args: tuple('FOO'),
            resolver: undefined,
            multiSig: entityMockUtils.getMultiSigInstance(),
            multiSigOpts: { expiry: new Date('10/14/1987') },
          },
          context
        );

        await expect(tx.toEthSignablePayload()).rejects.toThrow(
          'The expiry of a MultiSig proposal must be in the future'
        );
      });

      it('should build the payload with no Ethereum signer attached, since detached signing is the point', async () => {
        context.getEthSigner.mockReturnValue(undefined);
        jest
          .spyOn(utilsConversionModule, 'transactionHexToTxTag')
          .mockReturnValue(TxTags.asset.RegisterUniqueTicker);
        context.getTransactionArguments.mockReturnValue([]);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        const result = await tx.toEthSignablePayload();

        expect(result.transaction).toEqual(
          expect.objectContaining({ to: sentinelAddress, type: '0x2' })
        );
      });

      it('should default to an EIP-1559 transaction', async () => {
        jest
          .spyOn(utilsConversionModule, 'transactionHexToTxTag')
          .mockReturnValue(TxTags.asset.RegisterUniqueTicker);
        context.getTransactionArguments.mockReturnValue([]);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        const { transaction: request } = await tx.toEthSignablePayload();

        expect(request.type).toBe('0x2');
        expect(request.maxFeePerGas).toBeDefined();
        expect(request.gasPrice).toBeUndefined();
      });

      it('should build a legacy transaction when the caller asks for one', async () => {
        jest
          .spyOn(utilsConversionModule, 'transactionHexToTxTag')
          .mockReturnValue(TxTags.asset.RegisterUniqueTicker);
        context.getTransactionArguments.mockReturnValue([]);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        const { transaction: request } = await tx.toEthSignablePayload({}, { eip1559: false });

        expect(request.type).toBe('0x0');
        expect(request.gasPrice).toBeDefined();
        expect(request.maxFeePerGas).toBeUndefined();
      });

      it('should carry the nonce set through `ProcedureOpts` rather than the on-chain one', async () => {
        jest
          .spyOn(utilsConversionModule, 'transactionHexToTxTag')
          .mockReturnValue(TxTags.asset.RegisterUniqueTicker);
        context.getTransactionArguments.mockReturnValue([]);
        context.getNonce.mockReturnValue(new BigNumber(7));

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...ethTxSpec, transaction, args: tuple('FOO'), resolver: undefined },
          context
        );

        const { transaction: request } = await tx.toEthSignablePayload();

        expect(request.nonce).toBe('0x7');
      });

      it('should throw a ValidationError for a native signing Account', async () => {
        const nativeContext = dsMockUtils.getContextInstance();
        nativeContext.ss58Format = new BigNumber(42);

        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const tx = new PolymeshTransaction(
          { ...txSpec, transaction, args: tuple('FOO'), resolver: undefined },
          nativeContext
        );

        await expect(tx.toEthSignablePayload()).rejects.toThrow(
          '`toEthSignablePayload` can only be used for a transaction signed by an Ethereum-derived Account'
        );
      });
    });
  });
});
