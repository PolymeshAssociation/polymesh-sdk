import { SpRuntimeDispatchError } from '@polkadot/types/lookup';
import { Codec, ISubmittableResult, TypeDef } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  describeScanTimeout,
  dispatchErrorToMessage,
  extrinsicHashMatcher,
  findTxWithMiddleware,
  getExtrinsicFailure,
  handleTransactionSubmissionError,
  pollForTransactionFinalization,
  processType,
  subscribeForTransactionFinalization,
} from '~/base/utils';
import { PolymeshError } from '~/internal';
import { extrinsicByHash } from '~/middleware/queries/extrinsics';
import { fakePromise } from '~/testUtils';
import { dsMockUtils } from '~/testUtils/mocks';
import {
  createMockEventRecord,
  createMockSystemPhase,
  MockContext,
} from '~/testUtils/mocks/dataSources';
import { ErrorCode, TransactionArgumentType } from '~/types';

describe('Process Type', () => {
  it('should be a function', () => {
    expect(processType).toBeInstanceOf(Function);
  });

  it('should return unknown type if info contains previously unknown type', () => {
    const rawType = { info: 1000 } as unknown as TypeDef;
    const name = 'foo';

    const result = processType(rawType, name);

    expect(result.type).toBe(TransactionArgumentType.Unknown);
  });
});

describe('dispatchErrorToMessage', () => {
  /**
   * Build a `SpRuntimeDispatchError`-shaped mock for a given variant
   */
  const buildDispatchError = (
    variant: string,
    extra: Record<string, unknown> = {}
  ): SpRuntimeDispatchError =>
    ({
      isModule: false,
      isBadOrigin: false,
      isCannotLookup: false,
      isToken: false,
      isArithmetic: false,
      isTransactional: false,
      type: variant,
      ...extra,
    } as unknown as SpRuntimeDispatchError);

  it('should resolve a Module error through chain metadata', () => {
    const error = buildDispatchError('Module', {
      isModule: true,
      asModule: {
        registry: {
          findMetaError: (): unknown => ({
            section: 'identity',
            name: 'AlreadyLinked',
            docs: ['One secondary or primary key can only belong to one DID'],
          }),
        },
      },
    });

    expect(dispatchErrorToMessage(error)).toBe(
      'identity.AlreadyLinked: One secondary or primary key can only belong to one DID'
    );
  });

  it('should name a Token error rather than reporting it as unknown', () => {
    // the common failure when an Account cannot cover a transfer
    const error = buildDispatchError('Token', {
      isToken: true,
      asToken: { type: 'FundsUnavailable' },
    });

    expect(dispatchErrorToMessage(error)).toBe('Token error: FundsUnavailable');
  });

  it('should name Arithmetic and Transactional errors', () => {
    expect(
      dispatchErrorToMessage(
        buildDispatchError('Arithmetic', {
          isArithmetic: true,
          asArithmetic: { type: 'Overflow' },
        })
      )
    ).toBe('Arithmetic error: Overflow');

    expect(
      dispatchErrorToMessage(
        buildDispatchError('Transactional', {
          isTransactional: true,
          asTransactional: { type: 'LimitReached' },
        })
      )
    ).toBe('Transactional error: LimitReached');
  });

  it('should report BadOrigin and CannotLookup', () => {
    expect(dispatchErrorToMessage(buildDispatchError('BadOrigin', { isBadOrigin: true }))).toBe(
      'Bad origin'
    );
    expect(
      dispatchErrorToMessage(buildDispatchError('CannotLookup', { isCannotLookup: true }))
    ).toBe('Could not lookup information required to validate the transaction');
  });

  it('should fall back to the variant name for any other error', () => {
    // a variant with no dedicated handling still produces something actionable
    expect(dispatchErrorToMessage(buildDispatchError('Exhausted'))).toBe(
      'Dispatch error: Exhausted'
    );
  });

  it('should only report "Unknown error" when there is genuinely nothing to report', () => {
    expect(dispatchErrorToMessage(buildDispatchError(''))).toBe('Unknown error');
  });
});

describe('handleTransactionSubmissionError', () => {
  it('should map a Polkadot signer cancellation, which reports rejection in the message', () => {
    const error = handleTransactionSubmissionError(new Error('Error: Cancelled'));

    expect(error.code).toBe(ErrorCode.TransactionRejectedByUser);
  });

  it('should map an EIP-1193 rejection, which reports it as code 4001', () => {
    const rejection = Object.assign(new Error('User rejected the request'), { code: 4001 });

    const error = handleTransactionSubmissionError(rejection);

    expect(error.code).toBe(ErrorCode.TransactionRejectedByUser);
  });

  it('should map a WalletConnect rejection, which reports it as code 5000', () => {
    const rejection = Object.assign(new Error('User rejected.'), { code: 5000 });

    const error = handleTransactionSubmissionError(rejection);

    expect(error.code).toBe(ErrorCode.TransactionRejectedByUser);
    expect(error.data).toEqual({ error: rejection });
  });

  it('should not treat another provider error code as a rejection', () => {
    const disconnected = Object.assign(new Error('The wallet is disconnected'), { code: 4900 });

    const error = handleTransactionSubmissionError(disconnected);

    expect(error.code).toBe(ErrorCode.UnexpectedError);
    expect(error.message).toBe('The wallet is disconnected');
    expect(error.data).toEqual({ error: disconnected });
  });

  it('should report anything else as an unexpected error', () => {
    const error = handleTransactionSubmissionError(new Error('something broke'));

    expect(error.code).toBe(ErrorCode.UnexpectedError);
    expect(error.message).toBe('something broke');
  });
});

describe('getExtrinsicFailure', () => {
  /**
   * Build a receipt whose `filterRecords` answers for the given `module.event` keys only
   */
  const buildReceipt = ({
    extrinsicFailed,
    ethExtrinsicRevert,
  }: {
    extrinsicFailed?: SpRuntimeDispatchError;
    ethExtrinsicRevert?: SpRuntimeDispatchError;
  }): ISubmittableResult =>
    ({
      filterRecords: (mod: string, eventName: string) => {
        const error =
          mod === 'system' && eventName === 'ExtrinsicFailed'
            ? extrinsicFailed
            : ethExtrinsicRevert;

        return error ? [{ event: { data: [error] } }] : [];
      },
    } as unknown as ISubmittableResult);

  const badOrigin = {
    isModule: false,
    isBadOrigin: true,
    isCannotLookup: false,
    isToken: false,
    isArithmetic: false,
    isTransactional: false,
    type: 'BadOrigin',
  } as unknown as SpRuntimeDispatchError;

  it('should return undefined when the receipt carries neither failure event', () => {
    expect(getExtrinsicFailure(buildReceipt({}))).toBeUndefined();
  });

  it('should report a native `system.ExtrinsicFailed`', () => {
    const error = getExtrinsicFailure(buildReceipt({ extrinsicFailed: badOrigin }));

    expect(error?.code).toBe(ErrorCode.TransactionReverted);
    expect(error?.message).toBe('Bad origin');
  });

  it('should report a `revive.EthExtrinsicRevert`, which the Ethereum path emits instead', () => {
    const error = getExtrinsicFailure(buildReceipt({ ethExtrinsicRevert: badOrigin }));

    expect(error?.code).toBe(ErrorCode.TransactionReverted);
    expect(error?.message).toBe('Bad origin');
  });
});

describe('describeScanTimeout', () => {
  const described = new PolymeshError({
    code: ErrorCode.TransactionTimeout,
    message: 'described',
    data: { txHash: '0x01' },
  });
  const buildError = (): PolymeshError => described;

  it('should pass on what the scan resolves to', async () => {
    await expect(describeScanTimeout(Promise.resolve('found'), buildError)).resolves.toBe('found');
  });

  it("should replace the scan's own timeout", async () => {
    const scanTimeout = new PolymeshError({
      code: ErrorCode.TransactionTimeout,
      message: 'not found',
    });

    await expect(describeScanTimeout(Promise.reject(scanTimeout), buildError)).rejects.toBe(
      described
    );
  });

  it('should pass on any other rejection', async () => {
    const other = new PolymeshError({ code: ErrorCode.TransactionReverted, message: 'reverted' });

    await expect(describeScanTimeout(Promise.reject(other), buildError)).rejects.toBe(other);
    await expect(
      describeScanTimeout(Promise.reject(new Error('unrelated')), buildError)
    ).rejects.toThrow('unrelated');
  });
});

describe('pollForTransactionFinalization', () => {
  const txHash = dsMockUtils.createMockHash('txHash');
  when(txHash.eq).calledWith(txHash).mockReturnValue(true);
  const startingBlock = new BigNumber(1);

  let context: MockContext;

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

  it('should return finalized transaction info', async () => {
    context.getLatestBlock.mockResolvedValue(new BigNumber(2));
    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
    });

    dsMockUtils.createRpcMock('chain', 'getBlock', {
      returnValue: dsMockUtils.createMockSignedBlock({
        block: dsMockUtils.createMockBlock({
          header: dsMockUtils.createMockHeader(),
          extrinsics: dsMockUtils.createMockExtrinsics([
            { toHex: (): string => '0x', hash: txHash },
          ]),
        }),
      }),
    });

    dsMockUtils.createQueryMock('system', 'events', {
      returnValue: [
        createMockEventRecord({
          phase: createMockSystemPhase({ Initialization: dsMockUtils.createMockBool(true) }),
          data: [],
        }),
        createMockEventRecord({
          phase: createMockSystemPhase({
            ApplyExtrinsic: dsMockUtils.createMockU32(new BigNumber(2)),
          }),
          data: [],
        }),
        createMockEventRecord({
          phase: createMockSystemPhase({
            ApplyExtrinsic: dsMockUtils.createMockU32(new BigNumber(0)),
          }),
          data: [],
        }),
      ],
    });

    const result = await pollForTransactionFinalization(
      extrinsicHashMatcher(txHash),
      startingBlock,
      context
    );

    expect(result).toEqual(
      expect.objectContaining({
        txIndex: 0,
        txHash,
        events: [],
      })
    );
  });

  it('should locate the extrinsic with an arbitrary matcher and read its hash back', async () => {
    const otherHash = dsMockUtils.createMockHash('otherHash');

    context.getLatestBlock.mockResolvedValue(new BigNumber(2));
    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
    });

    dsMockUtils.createRpcMock('chain', 'getBlock', {
      returnValue: dsMockUtils.createMockSignedBlock({
        block: dsMockUtils.createMockBlock({
          header: dsMockUtils.createMockHeader(),
          extrinsics: dsMockUtils.createMockExtrinsics([
            { toHex: (): string => '0x', hash: txHash },
            { toHex: (): string => '0x', hash: otherHash },
          ]),
        }),
      }),
    });

    dsMockUtils.createQueryMock('system', 'events', {
      returnValue: [],
    });

    const result = await pollForTransactionFinalization(
      extrinsic => extrinsic.hash.toString() === 'otherHash',
      startingBlock,
      context
    );

    expect(result).toEqual(
      expect.objectContaining({
        txIndex: 1,
        txHash: otherHash,
        events: [],
      })
    );
  });

  it('should report inclusion before finalization, without letting it decide the result', async () => {
    /*
     * the extrinsic lands in block 2 while only block 1 is finalized, so inclusion is reported
     *   straight away but the returned result must still wait for block 2 to be finalized
     */
    context.getLatestBlock
      .mockResolvedValueOnce(new BigNumber(1))
      .mockResolvedValue(new BigNumber(2));

    dsMockUtils.createRpcMock('chain', 'getHeader', {
      returnValue: dsMockUtils.createMockHeader({
        parentHash: dsMockUtils.createMockHash(),
        number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(2))),
        stateRoot: dsMockUtils.createMockHash(),
        extrinsicsRoot: dsMockUtils.createMockHash(),
      }),
    });

    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
    });

    dsMockUtils.createRpcMock('chain', 'getBlock', {
      returnValue: dsMockUtils.createMockSignedBlock({
        block: dsMockUtils.createMockBlock({
          header: dsMockUtils.createMockHeader(),
          extrinsics: dsMockUtils.createMockExtrinsics([
            { toHex: (): string => '0x', hash: txHash },
          ]),
        }),
      }),
    });

    dsMockUtils.createQueryMock('system', 'events', { returnValue: [] });

    const onInBlock = jest.fn();

    const result = await pollForTransactionFinalization(
      extrinsicHashMatcher(txHash),
      startingBlock,
      context,
      { delayMs: 0, maxAttempts: 10 },
      onInBlock
    );

    expect(onInBlock).toHaveBeenCalledTimes(1);
    expect(onInBlock).toHaveBeenCalledWith(
      expect.objectContaining({ blockNumber: new BigNumber(2), txIndex: 0 })
    );
    // the returned result is still the finalized one
    expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
  });

  it('should skip a block whose hash cannot be resolved yet, rather than fetching it', async () => {
    /*
     * the `system.blockHash` storage map only records a block's hash once its child is
     *   initialized, so the current best block can read back as the zero hash. An unresolvable
     *   hash must be skipped and retried on a later pass rather than fetched
     */
    context.getLatestBlock.mockResolvedValue(new BigNumber(1));

    dsMockUtils.createRpcMock('chain', 'getHeader', {
      returnValue: dsMockUtils.createMockHeader({
        parentHash: dsMockUtils.createMockHash(),
        number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(2))),
        stateRoot: dsMockUtils.createMockHash(),
        extrinsicsRoot: dsMockUtils.createMockHash(),
      }),
    });

    // the head block's hash is not yet readable
    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockBlockHash(),
    });

    const getBlockMock = dsMockUtils.createRpcMock('chain', 'getBlock');

    dsMockUtils.createQueryMock('system', 'events', { returnValue: [] });

    await expect(
      pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
        delayMs: 0,
        maxAttempts: 2,
      })
    ).rejects.toThrow(
      'The transaction was not found in a finalized block within the allotted time'
    );

    expect(getBlockMock).not.toHaveBeenCalled();
  });

  it('should not report inclusion when the containing block is already finalized', async () => {
    context.getLatestBlock.mockResolvedValue(new BigNumber(2));

    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
    });

    dsMockUtils.createRpcMock('chain', 'getBlock', {
      returnValue: dsMockUtils.createMockSignedBlock({
        block: dsMockUtils.createMockBlock({
          header: dsMockUtils.createMockHeader(),
          extrinsics: dsMockUtils.createMockExtrinsics([
            { toHex: (): string => '0x', hash: txHash },
          ]),
        }),
      }),
    });

    dsMockUtils.createQueryMock('system', 'events', { returnValue: [] });

    const onInBlock = jest.fn();

    await pollForTransactionFinalization(
      extrinsicHashMatcher(txHash),
      startingBlock,
      context,
      { delayMs: 0, maxAttempts: 10 },
      onInBlock
    );

    expect(onInBlock).not.toHaveBeenCalled();
  });

  describe('subscribeForTransactionFinalization', () => {
    /**
     * Drive a head subscription, invoking its callback with each of the given block numbers
     */
    const mockHeadSubscription = (
      rpcName: 'subscribeNewHeads' | 'subscribeFinalizedHeads',
      blockNumbers: BigNumber[]
    ): jest.Mock => {
      const unsub = jest.fn();
      const mock = dsMockUtils.createRpcMock('chain', rpcName);

      mock.mockImplementation((callback: (header: unknown) => void) => {
        blockNumbers.forEach(blockNumber =>
          setImmediate(() =>
            callback({
              number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(blockNumber)),
            })
          )
        );

        return Promise.resolve(unsub);
      });

      return unsub;
    };

    const mockBlockWithTx = (): void => {
      dsMockUtils.createRpcMock('chain', 'getBlockHash', {
        returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
      });

      dsMockUtils.createRpcMock('chain', 'getBlock', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: dsMockUtils.createMockBlock({
            header: dsMockUtils.createMockHeader(),
            extrinsics: dsMockUtils.createMockExtrinsics([
              { toHex: (): string => '0x', hash: txHash },
            ]),
          }),
        }),
      });

      dsMockUtils.createQueryMock('system', 'events', { returnValue: [] });
    };

    it('should resolve from a finalized block and report inclusion beforehand', async () => {
      mockBlockWithTx();

      // seen at the best head first, finalized a moment later
      const unsubNew = mockHeadSubscription('subscribeNewHeads', [new BigNumber(2)]);
      const unsubFinalized = mockHeadSubscription('subscribeFinalizedHeads', [new BigNumber(2)]);

      const onInBlock = jest.fn();

      const result = await subscribeForTransactionFinalization(
        extrinsicHashMatcher(txHash),
        startingBlock,
        context,
        onInBlock
      );

      expect(onInBlock).toHaveBeenCalledWith(
        expect.objectContaining({ blockNumber: new BigNumber(2), txIndex: 0 })
      );
      expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));

      // both subscriptions must be torn down once the transaction settles
      expect(unsubNew).toHaveBeenCalled();
      expect(unsubFinalized).toHaveBeenCalled();
    });

    it('should ignore any head that arrives after the transaction has settled', async () => {
      mockBlockWithTx();

      // a second head of each kind arrives once the transaction has already been located
      const unsubNew = mockHeadSubscription('subscribeNewHeads', [
        new BigNumber(2),
        new BigNumber(3),
      ]);
      mockHeadSubscription('subscribeFinalizedHeads', [new BigNumber(2), new BigNumber(3)]);

      const onInBlock = jest.fn();

      const result = await subscribeForTransactionFinalization(
        extrinsicHashMatcher(txHash),
        startingBlock,
        context,
        onInBlock
      );

      // let the trailing callbacks drain, so a second settle would be observed if it happened
      await fakePromise(3);

      expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
      // inclusion is reported exactly once, no matter how many best heads follow
      expect(onInBlock).toHaveBeenCalledTimes(1);
      expect(unsubNew).toHaveBeenCalledTimes(1);
    });

    it('should not scan the best head when no inclusion callback was passed', async () => {
      mockBlockWithTx();

      mockHeadSubscription('subscribeNewHeads', [new BigNumber(2)]);
      mockHeadSubscription('subscribeFinalizedHeads', [new BigNumber(2)]);

      const result = await subscribeForTransactionFinalization(
        extrinsicHashMatcher(txHash),
        startingBlock,
        context
      );

      expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
    });

    it('should keep scanning the best head while it does not carry the transaction', async () => {
      dsMockUtils.createRpcMock('chain', 'getBlockHash', {
        returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
      });

      dsMockUtils.createRpcMock('chain', 'getBlock', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: dsMockUtils.createMockBlock({
            header: dsMockUtils.createMockHeader(),
            extrinsics: dsMockUtils.createMockExtrinsics([
              { toHex: (): string => '0x', hash: dsMockUtils.createMockHash('someOtherTx') },
            ]),
          }),
        }),
      });

      dsMockUtils.createQueryMock('system', 'events', { returnValue: [] });

      mockHeadSubscription('subscribeNewHeads', [new BigNumber(2)]);
      const unsubNew = mockHeadSubscription('subscribeFinalizedHeads', [new BigNumber(2)]);

      const onInBlock = jest.fn();

      await expect(
        subscribeForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          onInBlock,
          { maxFinalizedBlocks: 1 }
        )
      ).rejects.toThrow(
        'The transaction was not found in a finalized block within the allotted time'
      );

      // the best head moved on without the transaction, so nothing was reported as included
      expect(onInBlock).not.toHaveBeenCalled();
      expect(unsubNew).toHaveBeenCalled();
    });

    it('should report inclusion from a later head after a read of the chain fails', async () => {
      mockBlockWithTx();
      (
        dsMockUtils.getApiInstance().rpc.chain.getBlockHash as unknown as jest.Mock
      ).mockRejectedValueOnce(new Error('bad gateway'));

      // the read for the first best head fails. The second head reads the same blocks again
      mockHeadSubscription('subscribeNewHeads', [new BigNumber(2), new BigNumber(3)]);
      mockHeadSubscription('subscribeFinalizedHeads', [new BigNumber(3)]);

      const onInBlock = jest.fn();

      const result = await subscribeForTransactionFinalization(
        extrinsicHashMatcher(txHash),
        startingBlock,
        context,
        onInBlock
      );

      expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
      expect(onInBlock).toHaveBeenCalledTimes(1);
    });

    it('should resolve from a later finalized head after a read of the chain fails', async () => {
      mockBlockWithTx();
      (
        dsMockUtils.getApiInstance().rpc.chain.getBlockHash as unknown as jest.Mock
      ).mockRejectedValueOnce(new Error('bad gateway'));

      mockHeadSubscription('subscribeNewHeads', []);
      mockHeadSubscription('subscribeFinalizedHeads', [new BigNumber(2), new BigNumber(3)]);

      const result = await subscribeForTransactionFinalization(
        extrinsicHashMatcher(txHash),
        startingBlock,
        context
      );

      expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
    });

    it('should give up as a timeout that carries the error if reads keep failing', async () => {
      const scanError = new Error('the node went away');

      dsMockUtils.createRpcMock('chain', 'getBlockHash').mockRejectedValue(scanError);

      mockHeadSubscription('subscribeNewHeads', []);
      const unsubFinalized = mockHeadSubscription('subscribeFinalizedHeads', [
        new BigNumber(2),
        new BigNumber(3),
      ]);

      await expect(
        subscribeForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          undefined,
          { maxFinalizedBlocks: 2 }
        )
      ).rejects.toThrow(
        expect.objectContaining({ code: ErrorCode.TransactionTimeout, data: { error: scanError } })
      );

      expect(unsubFinalized).toHaveBeenCalled();
    });

    it('should read the outcome again, but not the blocks, if only that read fails', async () => {
      mockBlockWithTx();
      dsMockUtils
        .createQueryMock('system', 'events')
        .mockRejectedValueOnce(new Error('bad gateway'))
        .mockResolvedValue([]);
      mockHeadSubscription('subscribeNewHeads', []);
      mockHeadSubscription('subscribeFinalizedHeads', [new BigNumber(2), new BigNumber(3)]);

      const result = await subscribeForTransactionFinalization(
        extrinsicHashMatcher(txHash),
        startingBlock,
        context
      );

      expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
      expect(dsMockUtils.getApiInstance().rpc.chain.getBlock).toHaveBeenCalledTimes(1);
    });

    it('should stop when the outcome in a finalized block stays unreadable, saying where it is', async () => {
      const readError = new Error('State already discarded');
      mockBlockWithTx();
      const eventsMock = dsMockUtils
        .createQueryMock('system', 'events')
        .mockRejectedValue(readError);
      mockHeadSubscription(
        'subscribeNewHeads',
        [3, 4].map(n => new BigNumber(n))
      );
      mockHeadSubscription(
        'subscribeFinalizedHeads',
        [2, 3, 4, 5, 6, 7, 8].map(n => new BigNumber(n))
      );

      await expect(
        subscribeForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          undefined,
          { maxFinalizedBlocks: Infinity }
        )
      ).rejects.toThrow(
        expect.objectContaining({
          code: ErrorCode.TransactionTimeout,
          message: expect.stringContaining('is in a finalized block'),
          data: {
            error: readError,
            blockHash: 'someBlockHash',
            blockNumber: new BigNumber(2),
            transactionIndex: new BigNumber(0),
          },
        })
      );
      expect(eventsMock).toHaveBeenCalledTimes(5);
      expect(dsMockUtils.getApiInstance().rpc.chain.getBlock).toHaveBeenCalledTimes(1);
    });

    describe('when heads can not be subscribed to', () => {
      const subscribeError = new Error('WebSocket is not connected');

      it('should subscribe again, and find the transaction once it can', async () => {
        mockBlockWithTx();
        mockHeadSubscription('subscribeNewHeads', [new BigNumber(2)]);
        mockHeadSubscription('subscribeFinalizedHeads', [new BigNumber(2)]);
        const { chain } = dsMockUtils.getApiInstance().rpc;
        const subscribeMocks = [chain.subscribeNewHeads, chain.subscribeFinalizedHeads].map(
          mock => mock as unknown as jest.Mock
        );
        subscribeMocks.forEach(mock =>
          mock.mockRejectedValueOnce(subscribeError).mockRejectedValueOnce(subscribeError)
        );

        const result = await subscribeForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          jest.fn(),
          { maxFinalizedBlocks: Infinity, retryDelayMs: 0 }
        );

        expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
        subscribeMocks.forEach(mock => expect(mock).toHaveBeenCalledTimes(3));
      });

      it('should give up after as many attempts as finalized blocks it would wait for', async () => {
        dsMockUtils.createRpcMock('chain', 'subscribeNewHeads').mockResolvedValue(jest.fn());
        const subscribeMock = dsMockUtils
          .createRpcMock('chain', 'subscribeFinalizedHeads')
          .mockRejectedValue(subscribeError);

        await expect(
          subscribeForTransactionFinalization(
            extrinsicHashMatcher(txHash),
            startingBlock,
            context,
            undefined,
            { maxFinalizedBlocks: 3, retryDelayMs: 0 }
          )
        ).rejects.toThrow(
          expect.objectContaining({
            code: ErrorCode.TransactionTimeout,
            data: { error: subscribeError },
          })
        );
        expect(subscribeMock).toHaveBeenCalledTimes(3);
      });

      it('should stop trying once the client is disconnected', async () => {
        const disconnected = new PolymeshError({
          code: ErrorCode.FatalError,
          message: 'Client disconnected',
        });
        const mocks = (['subscribeNewHeads', 'subscribeFinalizedHeads'] as const).map(name =>
          dsMockUtils.createRpcMock('chain', name).mockRejectedValue(disconnected)
        );

        await expect(
          subscribeForTransactionFinalization(
            extrinsicHashMatcher(txHash),
            startingBlock,
            context,
            jest.fn(),
            { maxFinalizedBlocks: Infinity, retryDelayMs: 0 }
          )
        ).rejects.toMatchObject({
          code: ErrorCode.TransactionTimeout,
          data: { error: disconnected },
        });
        await new Promise(resolve => setTimeout(resolve, 20));
        mocks.forEach(mock => expect(mock).toHaveBeenCalledTimes(1));
      });

      it('should stop trying when the signal is aborted', async () => {
        const mocks = (['subscribeNewHeads', 'subscribeFinalizedHeads'] as const).map(name =>
          dsMockUtils.createRpcMock('chain', name).mockRejectedValue(subscribeError)
        );
        const stopScanning = new AbortController();

        const scanning = subscribeForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          undefined,
          { maxFinalizedBlocks: Infinity, retryDelayMs: 10, signal: stopScanning.signal }
        );
        stopScanning.abort();

        await expect(scanning).rejects.toThrow(
          expect.objectContaining({ code: ErrorCode.TransactionTimeout })
        );
        await new Promise(resolve => setTimeout(resolve, 40));
        mocks.forEach(mock => expect(mock).toHaveBeenCalledTimes(1));
      });
    });

    it('should throw and unsubscribe if the transaction is never found', async () => {
      dsMockUtils.createRpcMock('chain', 'getBlockHash', {
        returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
      });

      // blocks are produced, but none of them carry the transaction
      dsMockUtils.createRpcMock('chain', 'getBlock', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: dsMockUtils.createMockBlock({
            header: dsMockUtils.createMockHeader(),
            extrinsics: dsMockUtils.createMockExtrinsics([
              { toHex: (): string => '0x', hash: dsMockUtils.createMockHash('someOtherTx') },
            ]),
          }),
        }),
      });

      mockHeadSubscription('subscribeNewHeads', []);
      const unsubFinalized = mockHeadSubscription(
        'subscribeFinalizedHeads',
        // more finalized blocks than the search is willing to wait for
        [1, 2, 3].map(n => new BigNumber(n + 1))
      );

      await expect(
        subscribeForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          undefined,
          { maxFinalizedBlocks: 3 }
        )
      ).rejects.toMatchObject({
        code: ErrorCode.TransactionTimeout,
        message: expect.stringContaining('was not found in a finalized block'),
        data: { lastCheckedBlock: new BigNumber(4) },
      });

      expect(unsubFinalized).toHaveBeenCalled();
    });
  });

  describe('a long range of blocks', () => {
    const headNumber = startingBlock.plus(25);
    let inFlight: number;
    let mostInFlight: number;
    let readBlocks: number[];
    let failAt: number | undefined;

    const track = async <T>(result: T): Promise<T> => {
      inFlight += 1;
      mostInFlight = Math.max(mostInFlight, inFlight);
      await new Promise(resolve => setImmediate(resolve));
      inFlight -= 1;

      return result;
    };

    const headerOf = (blockNumber: BigNumber): ReturnType<typeof dsMockUtils.createMockHeader> =>
      dsMockUtils.createMockHeader({
        parentHash: dsMockUtils.createMockHash(),
        number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(blockNumber)),
        stateRoot: dsMockUtils.createMockHash(),
        extrinsicsRoot: dsMockUtils.createMockHash(),
      });

    beforeEach(() => {
      inFlight = 0;
      mostInFlight = 0;
      readBlocks = [];
      // the first read of this block is refused
      failAt = startingBlock.plus(15).toNumber();

      context.createType.mockImplementation((_type, value) => value as Codec);

      dsMockUtils
        .createRpcMock('chain', 'getBlockHash')
        .mockImplementation((raw: { toString: () => string }) =>
          track(dsMockUtils.createMockBlockHash(raw.toString()))
        );
      dsMockUtils
        .createRpcMock('chain', 'getBlock')
        .mockImplementation((hash: { toString: () => string }) => {
          const blockNumber = Number(hash.toString());
          readBlocks.push(blockNumber);

          if (blockNumber === failAt) {
            failAt = undefined;

            // refused once the reads alongside it are done, so that they don't count towards the next step
            return track(undefined)
              .then(() => track(undefined))
              .then(() => Promise.reject(new Error('Too many requests')));
          }

          return track(
            dsMockUtils.createMockSignedBlock({
              block: dsMockUtils.createMockBlock({
                header: headerOf(new BigNumber(blockNumber)),
                extrinsics: dsMockUtils.createMockExtrinsics([
                  {
                    toHex: (): string => '0x',
                    hash: headNumber.eq(blockNumber)
                      ? txHash
                      : dsMockUtils.createMockHash('someOtherTx'),
                  },
                ]),
              }),
            })
          );
        });
      dsMockUtils.createQueryMock('system', 'events', { returnValue: [] });
    });

    /*
     * 25 blocks in steps of 10. The second step fails, so only that one is read again
     */
    const expectBoundedReads = (): void => {
      expect(mostInFlight).toBeLessThanOrEqual(10);
      const timesRead = (offset: number): number =>
        readBlocks.filter(blockNumber => startingBlock.plus(offset).eq(blockNumber)).length;

      expect(timesRead(1)).toBe(1);
      expect(timesRead(10)).toBe(1);
      expect(timesRead(15)).toBe(2);
      expect(timesRead(25)).toBe(1);
    };

    it('should be read in steps over a subscription, going on from the last one that worked', async () => {
      dsMockUtils.createRpcMock('chain', 'subscribeNewHeads').mockResolvedValue(jest.fn());
      dsMockUtils
        .createRpcMock('chain', 'subscribeFinalizedHeads')
        .mockImplementation((callback: (header: unknown) => void) => {
          [1, 2].forEach(() => setImmediate(() => callback(headerOf(headNumber))));

          return Promise.resolve(jest.fn());
        });

      await subscribeForTransactionFinalization(
        extrinsicHashMatcher(txHash),
        startingBlock,
        context
      );

      expectBoundedReads();
    });

    it('should be read in steps when polling, going on from the last one that worked', async () => {
      context.getLatestBlock.mockResolvedValue(headNumber);
      dsMockUtils.createRpcMock('chain', 'getHeader', { returnValue: headerOf(headNumber) });

      await pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
        delayMs: 0,
      });

      expectBoundedReads();
    });

    describe('when the node has no hash for one of them', () => {
      const allOffsets = Array.from({ length: 25 }, (_, index) => index + 1);
      const readOffsets = (): number[] =>
        readBlocks.map(blockNumber => startingBlock.minus(blockNumber).negated().toNumber());

      const mockEmptyHash = (offset: number, times: number): jest.Mock => {
        let timesLeft = times;

        return dsMockUtils
          .createRpcMock('chain', 'getBlockHash')
          .mockImplementation((raw: { toString: () => string }) => {
            const isEmpty = startingBlock.plus(offset).eq(raw.toString()) && timesLeft > 0;
            timesLeft -= isEmpty ? 1 : 0;

            return track(dsMockUtils.createMockBlockHash(isEmpty ? undefined : raw.toString()));
          });
      };

      const mockHeads = (amount: number): void => {
        dsMockUtils.createRpcMock('chain', 'subscribeNewHeads').mockResolvedValue(jest.fn());
        dsMockUtils
          .createRpcMock('chain', 'subscribeFinalizedHeads')
          .mockImplementation((callback: (header: unknown) => void) => {
            Array.from({ length: amount }).forEach(() =>
              setImmediate(() => callback(headerOf(headNumber)))
            );

            return Promise.resolve(jest.fn());
          });
      };

      beforeEach(() => {
        failAt = undefined;
        context.getLatestBlock.mockResolvedValue(headNumber);
        dsMockUtils.createRpcMock('chain', 'getHeader', { returnValue: headerOf(headNumber) });
      });

      const positions: [string, number][] = [
        ['start', 11],
        ['middle', 15],
        ['end', 20],
      ];

      it.each(positions)(
        'should read every block over a subscription, with it at the %s of a step',
        async (_, offset) => {
          mockEmptyHash(offset, 1);
          mockHeads(2);

          await subscribeForTransactionFinalization(
            extrinsicHashMatcher(txHash),
            startingBlock,
            context
          );

          expect(readOffsets()).toEqual(allOffsets);
        }
      );

      it.each(positions)(
        'should read every block when polling, with it at the %s of a step',
        async (_, offset) => {
          mockEmptyHash(offset, 1);

          await pollForTransactionFinalization(
            extrinsicHashMatcher(txHash),
            startingBlock,
            context,
            { delayMs: 0 }
          );

          expect(readOffsets()).toEqual(allOffsets);
        }
      );

      /*
       * the two steps up to the missing hash, and then one more try for each pass that is left
       */
      const expectStoppedBefore15 = async (
        scanning: Promise<unknown>,
        getBlockHash: jest.Mock
      ): Promise<void> => {
        await expect(scanning).rejects.toMatchObject({
          code: ErrorCode.TransactionTimeout,
          data: { lastCheckedBlock: startingBlock.plus(14) },
        });

        expect(readOffsets()).toEqual(allOffsets.slice(0, 14));
        expect(getBlockHash).toHaveBeenCalledTimes(40);
      };

      it('should give up before it over a subscription if it stays missing', async () => {
        const getBlockHash = mockEmptyHash(15, Infinity);
        mockHeads(3);

        await expectStoppedBefore15(
          subscribeForTransactionFinalization(
            extrinsicHashMatcher(txHash),
            startingBlock,
            context,
            undefined,
            { maxFinalizedBlocks: 3 }
          ),
          getBlockHash
        );
      });

      it('should give up before it when polling if it stays missing', async () => {
        const getBlockHash = mockEmptyHash(15, Infinity);

        await expectStoppedBefore15(
          pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
            delayMs: 0,
            maxAttempts: 3,
          }),
          getBlockHash
        );
      });
    });

    it('should not be polled for further once the signal is aborted', async () => {
      failAt = undefined;
      const stopScanning = new AbortController();
      context.getLatestBlock.mockResolvedValue(headNumber);
      dsMockUtils.createRpcMock('chain', 'getHeader', { returnValue: headerOf(headNumber) });
      setImmediate(() => stopScanning.abort());

      await expect(
        pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
          delayMs: 0,
          signal: stopScanning.signal,
        })
      ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));

      expect(readBlocks.length).toBeLessThanOrEqual(10);
    });

    it('should not be read further once the signal is aborted', async () => {
      failAt = undefined;
      const stopScanning = new AbortController();
      dsMockUtils.createRpcMock('chain', 'subscribeNewHeads').mockResolvedValue(jest.fn());
      dsMockUtils
        .createRpcMock('chain', 'subscribeFinalizedHeads')
        .mockImplementation((callback: (header: unknown) => void) => {
          setImmediate(() => {
            callback(headerOf(headNumber));
            setImmediate(() => stopScanning.abort());
          });

          return Promise.resolve(jest.fn());
        });

      await expect(
        subscribeForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          undefined,
          { signal: stopScanning.signal }
        )
      ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));
      await fakePromise(10);

      expect(readBlocks.length).toBeLessThanOrEqual(10);
    });
  });

  describe('a chain that re-organises', () => {
    interface FakeBlock {
      hash: string;
      /* not set if the block doesn't carry the transaction */
      outcome?: 'success' | 'failure';
    }

    /* blocks by height. Assigning a height again replaces the block there, as a re-org does */
    let blocks: Record<string, FakeBlock>;
    let sendBestHead: (height: number) => Promise<void>;
    let sendFinalizedHead: (height: number) => Promise<void>;
    let onInBlock: jest.Mock;

    const failedEvent = {
      phase: {
        isApplyExtrinsic: true,
        asApplyExtrinsic: { eq: (index: number): boolean => index === 0 },
      },
      event: {
        section: 'system',
        method: 'ExtrinsicFailed',
        data: [{ isBadOrigin: true, type: 'BadOrigin' }],
      },
    };

    const findByHash = (hash: unknown): FakeBlock =>
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      Object.values(blocks).find(block => block.hash === String(hash))!;

    const toHeader = (height: number): unknown => ({
      number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(height))),
    });

    const captureHeads = (
      rpcName: 'subscribeNewHeads' | 'subscribeFinalizedHeads'
    ): ((height: number) => Promise<void>) => {
      let callback: (header: unknown) => void;

      dsMockUtils.createRpcMock('chain', rpcName).mockImplementation((cb): Promise<jest.Mock> => {
        callback = cb;

        return Promise.resolve(jest.fn());
      });

      return async (height): Promise<void> => {
        callback(toHeader(height));
        await fakePromise(5);
      };
    };

    beforeEach(() => {
      blocks = {};
      onInBlock = jest.fn();

      context.createType.mockImplementation((_type, value) => value as Codec);

      dsMockUtils
        .createRpcMock('chain', 'getBlockHash')
        .mockImplementation((height: string) =>
          Promise.resolve(dsMockUtils.createMockBlockHash(blocks[height]?.hash))
        );

      dsMockUtils.createRpcMock('chain', 'getBlock').mockImplementation((hash: unknown) =>
        Promise.resolve({
          block: {
            header: { hash, number: { unwrap: (): BigNumber => new BigNumber(0) } },
            extrinsics: findByHash(hash).outcome ? [{ hash: txHash }] : [],
          },
        })
      );

      dsMockUtils.getApiInstance().at = jest.fn().mockImplementation((hash: unknown) => {
        const events = findByHash(hash).outcome === 'failure' ? [failedEvent] : [];

        return Promise.resolve({ query: { system: { events: () => Promise.resolve(events) } } });
      });

      sendBestHead = captureHeads('subscribeNewHeads');
      sendFinalizedHead = captureHeads('subscribeFinalizedHeads');
    });

    describe('over a subscription', () => {
      let watching: Promise<unknown>;

      beforeEach(() => {
        watching = subscribeForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          onInBlock
        );
      });

      it('should report the failure of a transaction before its block is final', async () => {
        blocks[2] = { hash: '2a', outcome: 'failure' };
        await sendBestHead(2);

        expect(onInBlock).toHaveBeenCalledTimes(1);
        expect(onInBlock).toHaveBeenCalledWith({
          blockHash: '2a',
          blockNumber: new BigNumber(2),
          txIndex: 0,
          error: expect.objectContaining({
            code: ErrorCode.TransactionReverted,
            message: 'Bad origin',
          }),
        });

        await sendFinalizedHead(2);
        await watching;
      });

      it('should go on to the finalized block if the callback throws', async () => {
        onInBlock.mockImplementation(() => {
          throw new Error('the callback is broken');
        });
        blocks[2] = { hash: '2a', outcome: 'success' };
        await sendBestHead(2);

        expect(onInBlock).toHaveBeenCalledTimes(1);

        await sendFinalizedHead(2);

        await expect(watching).resolves.toEqual(expect.objectContaining({ txIndex: 0 }));
      });

      it('should not report an error if the transaction succeeded', async () => {
        blocks[2] = { hash: '2a', outcome: 'success' };
        await sendBestHead(2);

        expect(onInBlock.mock.calls).toEqual([
          [{ blockHash: '2a', blockNumber: new BigNumber(2), txIndex: 0 }],
        ]);
        expect(onInBlock.mock.calls[0][0]).not.toHaveProperty('error');
      });

      it('should report again when the transaction moves to a different block', async () => {
        blocks[2] = { hash: '2a', outcome: 'failure' };
        await sendBestHead(2);

        // replaced by a longer fork that has the transaction one block later, where it succeeds
        blocks[2] = { hash: '2b' };
        blocks[3] = { hash: '3b', outcome: 'success' };
        await sendBestHead(3);

        expect(onInBlock).toHaveBeenCalledTimes(2);
        expect(onInBlock).toHaveBeenLastCalledWith({
          blockHash: '3b',
          blockNumber: new BigNumber(3),
          txIndex: 0,
        });
      });

      it('should report again when the block is replaced by one at the same height', async () => {
        blocks[2] = { hash: '2a', outcome: 'success' };
        await sendBestHead(2);

        blocks[2] = { hash: '2b', outcome: 'success' };
        await sendBestHead(2);

        expect(onInBlock.mock.calls.map(([{ blockHash }]) => blockHash)).toEqual(['2a', '2b']);
      });

      it('should report once while the block stays on the chain, or returns to it', async () => {
        blocks[2] = { hash: '2a', outcome: 'success' };
        await sendBestHead(2);

        blocks[3] = { hash: '3a' };
        await sendBestHead(3);

        blocks[2] = { hash: '2b' };
        await sendBestHead(2);

        blocks[2] = { hash: '2a', outcome: 'success' };
        await sendBestHead(3);

        expect(onInBlock).toHaveBeenCalledTimes(1);
      });

      it('should find a transaction in a replacement for a block already checked', async () => {
        blocks[2] = { hash: '2a' };
        await sendBestHead(2);

        blocks[2] = { hash: '2b', outcome: 'success' };
        blocks[3] = { hash: '3b' };
        await sendBestHead(3);

        expect(onInBlock).toHaveBeenCalledTimes(1);
        expect(onInBlock).toHaveBeenCalledWith(expect.objectContaining({ blockHash: '2b' }));
      });

      it('should not read a block again while it is still on the chain', async () => {
        const getBlockMock = dsMockUtils.getApiInstance().rpc.chain
          .getBlock as unknown as jest.Mock;

        blocks[2] = { hash: '2a' };
        await sendBestHead(2);

        blocks[3] = { hash: '3a' };
        await sendBestHead(3);

        expect(getBlockMock.mock.calls.map(([hash]) => String(hash))).toEqual(['2a', '3a']);
      });

      it('should hold the report back until the outcome can be read', async () => {
        const atMock = dsMockUtils.getApiInstance().at as unknown as jest.Mock;
        atMock.mockRejectedValueOnce(new Error('state not available'));

        blocks[2] = { hash: '2a', outcome: 'failure' };
        await sendBestHead(2);

        // reporting inclusion alone would read as a success
        expect(onInBlock).not.toHaveBeenCalled();

        blocks[3] = { hash: '3a' };
        await sendBestHead(3);

        expect(onInBlock).toHaveBeenCalledTimes(1);
        expect(onInBlock).toHaveBeenCalledWith(
          expect.objectContaining({
            blockHash: '2a',
            error: expect.objectContaining({ code: ErrorCode.TransactionReverted }),
          })
        );
      });
    });

    describe('when polling', () => {
      /**
       * Poll the chain, applying one step before each pass
       */
      const poll = (
        steps: {
          best: number;
          finalized: number;
          changes?: [height: number, block: FakeBlock][];
        }[],
        reportsInclusion = true
      ): Promise<unknown> => {
        const pending = [...steps];
        let best = 0;

        context.getLatestBlock.mockImplementation(() => {
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          const step = pending.shift()!;
          step.changes?.forEach(([height, block]) => {
            blocks[height] = block;
          });
          best = step.best;

          return Promise.resolve(new BigNumber(step.finalized));
        });

        dsMockUtils
          .createRpcMock('chain', 'getHeader')
          .mockImplementation(() => Promise.resolve(toHeader(best)));

        return pollForTransactionFinalization(
          extrinsicHashMatcher(txHash),
          startingBlock,
          context,
          { delayMs: 0, maxAttempts: steps.length },
          reportsInclusion ? onInBlock : undefined
        );
      };

      it('should go on to the finalized block if the callback throws', async () => {
        onInBlock.mockImplementation(() => {
          throw new Error('the callback is broken');
        });

        await expect(
          poll([
            { best: 2, finalized: 1, changes: [[2, { hash: '2a', outcome: 'success' }]] },
            { best: 2, finalized: 2 },
          ])
        ).resolves.toEqual(expect.objectContaining({ txIndex: 0 }));
        expect(onInBlock).toHaveBeenCalledTimes(1);
      });

      it('should wait for the finalized block when no callback was passed', async () => {
        const result = await poll(
          [
            { best: 2, finalized: 1, changes: [[2, { hash: '2a', outcome: 'success' }]] },
            { best: 2, finalized: 2 },
          ],
          false
        );

        expect(result).toEqual(expect.objectContaining({ txIndex: 0 }));
        // it was in a block after the first pass, but only the second found that block final
        expect(context.getLatestBlock).toHaveBeenCalledTimes(2);
        expect(onInBlock).not.toHaveBeenCalled();
      });

      it('should report the outcome in each block the transaction is found in', async () => {
        await poll([
          { best: 2, finalized: 1, changes: [[2, { hash: '2a', outcome: 'failure' }]] },
          { best: 2, finalized: 1 },
          {
            best: 3,
            finalized: 1,
            changes: [
              [2, { hash: '2b' }],
              [3, { hash: '3b', outcome: 'success' }],
            ],
          },
          { best: 3, finalized: 3 },
        ]);

        expect(onInBlock.mock.calls).toEqual([
          [
            {
              blockHash: '2a',
              blockNumber: new BigNumber(2),
              txIndex: 0,
              error: expect.objectContaining({ code: ErrorCode.TransactionReverted }),
            },
          ],
          [{ blockHash: '3b', blockNumber: new BigNumber(3), txIndex: 0 }],
        ]);
      });

      it('should find a transaction in a replacement for a block already checked', async () => {
        const result = await poll([
          {
            best: 3,
            finalized: 1,
            changes: [
              [2, { hash: '2a' }],
              [3, { hash: '3a' }],
            ],
          },
          {
            best: 3,
            finalized: 3,
            changes: [
              [2, { hash: '2b', outcome: 'success' }],
              [3, { hash: '3b' }],
            ],
          },
        ]);

        expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
      });
    });
  });

  it('should report running out of time as a timeout, since the transaction may still be included', async () => {
    await expect(
      pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
        delayMs: 0,
        maxAttempts: 0,
      })
    ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));
  });

  it('should keep polling after a read of the chain fails', async () => {
    const readError = new Error('bad gateway');
    context.getLatestBlock.mockRejectedValueOnce(readError).mockResolvedValue(new BigNumber(2));
    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
    });
    dsMockUtils.createRpcMock('chain', 'getBlock', {
      returnValue: dsMockUtils.createMockSignedBlock({
        block: dsMockUtils.createMockBlock({
          header: dsMockUtils.createMockHeader(),
          extrinsics: dsMockUtils.createMockExtrinsics([
            { toHex: (): string => '0x', hash: txHash },
          ]),
        }),
      }),
    });
    dsMockUtils.createQueryMock('system', 'events', { returnValue: [] });

    const result = await pollForTransactionFinalization(
      extrinsicHashMatcher(txHash),
      startingBlock,
      context,
      { delayMs: 0, maxAttempts: 2 }
    );

    expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
  });

  describe('when polling can not read the outcome in a finalized block', () => {
    const readError = new Error('bad gateway');
    let getBlockMock: jest.Mock;

    beforeEach(() => {
      context.getLatestBlock.mockResolvedValue(new BigNumber(2));
      dsMockUtils.createRpcMock('chain', 'getBlockHash', {
        returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
      });
      getBlockMock = dsMockUtils.createRpcMock('chain', 'getBlock', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: dsMockUtils.createMockBlock({
            header: dsMockUtils.createMockHeader(),
            extrinsics: dsMockUtils.createMockExtrinsics([
              { toHex: (): string => '0x', hash: txHash },
            ]),
          }),
        }),
      });
    });

    it('should read the outcome again, but not the blocks', async () => {
      dsMockUtils
        .createQueryMock('system', 'events')
        .mockRejectedValueOnce(readError)
        .mockResolvedValue([]);

      const result = await pollForTransactionFinalization(
        extrinsicHashMatcher(txHash),
        startingBlock,
        context,
        { delayMs: 0 }
      );

      expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash }));
      expect(getBlockMock).toHaveBeenCalledTimes(1);
    });

    it('should stop after a few reads, saying where the transaction is', async () => {
      const eventsMock = dsMockUtils
        .createQueryMock('system', 'events')
        .mockRejectedValue(readError);

      await expect(
        pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
          delayMs: 0,
          maxAttempts: Infinity,
        })
      ).rejects.toThrow(
        expect.objectContaining({
          code: ErrorCode.TransactionTimeout,
          message: expect.stringContaining('is in a finalized block'),
          data: expect.objectContaining({ error: readError, blockHash: 'someBlockHash' }),
        })
      );
      expect(eventsMock).toHaveBeenCalledTimes(5);
      expect(getBlockMock).toHaveBeenCalledTimes(1);
    });
  });

  it('should give up polling as a timeout that carries the error if reads keep failing', async () => {
    const readError = new Error('the node went away');
    context.getLatestBlock.mockRejectedValue(readError);

    await expect(
      pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
        delayMs: 0,
        maxAttempts: 2,
      })
    ).rejects.toThrow(
      expect.objectContaining({ code: ErrorCode.TransactionTimeout, data: { error: readError } })
    );
  });

  it('should stop polling when the signal is aborted', async () => {
    context.getLatestBlock.mockResolvedValue(new BigNumber(1));
    const stopPolling = new AbortController();
    const getHeaderMock = dsMockUtils.createRpcMock('chain', 'getHeader', {
      returnValue: dsMockUtils.createMockHeader(),
    });
    getHeaderMock.mockImplementation(() => {
      // stopped during the third pass
      if (getHeaderMock.mock.calls.length === 3) {
        stopPolling.abort();
      }

      return Promise.resolve(
        dsMockUtils.createMockHeader({
          parentHash: dsMockUtils.createMockHash(),
          number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(1))),
          stateRoot: dsMockUtils.createMockHash(),
          extrinsicsRoot: dsMockUtils.createMockHash(),
        })
      );
    });

    await expect(
      pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
        delayMs: 0,
        maxAttempts: Infinity,
        signal: stopPolling.signal,
      })
    ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.TransactionTimeout }));

    expect(getHeaderMock).toHaveBeenCalledTimes(3);
  });

  it('should stop a subscription scan and unsubscribe when the signal is aborted', async () => {
    const unsub = jest.fn();
    dsMockUtils.createRpcMock('chain', 'subscribeNewHeads').mockResolvedValue(unsub);
    dsMockUtils.createRpcMock('chain', 'subscribeFinalizedHeads').mockResolvedValue(unsub);
    const stopScanning = new AbortController();

    const scanning = subscribeForTransactionFinalization(
      extrinsicHashMatcher(txHash),
      startingBlock,
      context,
      undefined,
      { maxFinalizedBlocks: Infinity, signal: stopScanning.signal }
    );

    stopScanning.abort();

    await expect(scanning).rejects.toThrow(
      expect.objectContaining({ code: ErrorCode.TransactionTimeout })
    );
    await fakePromise();
    expect(unsub).toHaveBeenCalledTimes(2);
  });

  it('should say up to which finalized block it polled, and not count one that can still change', async () => {
    context.getLatestBlock.mockResolvedValue(startingBlock.plus(2));
    dsMockUtils.createRpcMock('chain', 'getHeader', {
      returnValue: dsMockUtils.createMockHeader({
        number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(startingBlock.plus(3))),
        parentHash: 'hash',
        stateRoot: 'hash',
        extrinsicsRoot: 'hash',
      }),
    });
    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
    });
    dsMockUtils.createRpcMock('chain', 'getBlock', {
      returnValue: dsMockUtils.createMockSignedBlock({
        block: dsMockUtils.createMockBlock({
          header: dsMockUtils.createMockHeader(),
          extrinsics: dsMockUtils.createMockExtrinsics([
            { toHex: (): string => '0x', hash: dsMockUtils.createMockHash('someOtherTx') },
          ]),
        }),
      }),
    });

    await expect(
      pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
        delayMs: 0,
        maxAttempts: 2,
      })
    ).rejects.toMatchObject({
      code: ErrorCode.TransactionTimeout,
      data: { lastCheckedBlock: startingBlock.plus(2) },
    });
  });

  it('should throw an error if transaction location is not found within polling window', () => {
    const expectedError = new PolymeshError({
      code: ErrorCode.TransactionTimeout,
      message:
        'The transaction was not found in a finalized block within the allotted time. It has not been cancelled and may still be included',
    });

    return expect(
      pollForTransactionFinalization(extrinsicHashMatcher(txHash), startingBlock, context, {
        delayMs: 0,
        maxAttempts: 0,
      })
    ).rejects.toThrow(expectedError);
  });
});

describe('findTxWithMiddleware', () => {
  const rawHash = dsMockUtils.createMockHash('txHash');
  const matcher = jest.fn();
  const startingBlock = new BigNumber(1);

  let context: MockContext;

  const mockBlocks = (...blockIds: string[]): void => {
    dsMockUtils.createApolloQueryMock(extrinsicByHash({ extrinsicHash: '0x01' }), {
      extrinsics: { nodes: blockIds.map(blockId => ({ blockId })) },
    });
  };

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance({ middlewareEnabled: true });
    context.getLatestBlock.mockResolvedValue(new BigNumber(100));
    matcher.mockReset().mockReturnValue(true);
    dsMockUtils.createRpcMock('chain', 'getBlockHash', {
      returnValue: dsMockUtils.createMockBlockHash('someBlockHash'),
    });
    dsMockUtils.createRpcMock('chain', 'getBlock', {
      returnValue: dsMockUtils.createMockSignedBlock({
        block: dsMockUtils.createMockBlock({
          header: dsMockUtils.createMockHeader(),
          extrinsics: dsMockUtils.createMockExtrinsics([
            { toHex: (): string => '0x', hash: rawHash },
          ]),
        }),
      }),
    });
    dsMockUtils.createQueryMock('system', 'events', { returnValue: [] });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should read only the block the middleware names', async () => {
    mockBlocks('0000000050');

    const result = await findTxWithMiddleware('0x01', matcher, startingBlock, context);

    expect(result).toEqual(expect.objectContaining({ txIndex: 0, txHash: rawHash }));
    expect(context.polymeshApi.rpc.chain.getBlock).toHaveBeenCalledTimes(1);
  });

  it('should not ask without a middleware', async () => {
    context.isMiddlewareEnabled.mockReturnValue(false);

    expect(await findTxWithMiddleware('0x01', matcher, startingBlock, context)).toBeUndefined();
    expect(context.queryMiddleware).not.toHaveBeenCalled();
  });

  it('should leave out a block that is not final, or not after the starting block', async () => {
    mockBlocks('0000000001', '0000000101');

    expect(await findTxWithMiddleware('0x01', matcher, startingBlock, context)).toBeUndefined();
    expect(context.polymeshApi.rpc.chain.getBlock).not.toHaveBeenCalled();
  });

  it('should not take a block that does not have the transaction', async () => {
    mockBlocks('0000000050');
    matcher.mockReturnValue(false);

    expect(await findTxWithMiddleware('0x01', matcher, startingBlock, context)).toBeUndefined();
  });

  it('should find nothing when the middleware fails', async () => {
    context.queryMiddleware.mockRejectedValue(new Error('offline'));

    expect(await findTxWithMiddleware('0x01', matcher, startingBlock, context)).toBeUndefined();
  });

  it('should stop waiting for a middleware that does not answer', async () => {
    jest.useFakeTimers();
    context.queryMiddleware.mockReturnValue(new Promise(() => undefined));

    const finding = findTxWithMiddleware('0x01', matcher, startingBlock, context);
    jest.advanceTimersByTime(5000);

    expect(await finding).toBeUndefined();
    jest.useRealTimers();
  });
});
