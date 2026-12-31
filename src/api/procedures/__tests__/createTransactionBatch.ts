import { ISubmittableResult } from '@polkadot/types/types';
import { PolkadotSigner } from '@polymeshassociation/signing-manager-types';

import {
  getAuthorization,
  prepareCreateTransactionBatch,
  prepareStorage,
  Storage,
} from '~/api/procedures/createTransactionBatch';
import { Context, PolymeshTransaction, PolymeshTransactionBatch } from '~/internal';
import {
  dsMockUtils,
  entityMockUtils,
  polymeshTransactionMockUtils,
  procedureMockUtils,
} from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { CreateTransactionBatchParams, ErrorCode, TxTag, TxTags } from '~/types';
import { BatchTransactionSpec, PolymeshTx, ProcedureAuthorization } from '~/types/internal';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

type ReturnValues = number[];
type SingleReturnValues = [number];

describe('createTransactionBatch procedure', () => {
  let mockContext: Mocked<Context>;
  let tx1: PolymeshTx, tx2: PolymeshTx, tx3: PolymeshTx;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    polymeshTransactionMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();

    tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
    tx2 = dsMockUtils.createTxMock('asset', 'createAsset');
    tx3 = dsMockUtils.createTxMock('portfolio', 'createPortfolio');
  });

  afterEach(() => {
    entityMockUtils.reset();
    procedureMockUtils.reset();
    dsMockUtils.reset();
  });

  afterAll(() => {
    procedureMockUtils.cleanup();
    dsMockUtils.cleanup();
  });

  it('should return a batch transaction spec with every transaction in the arguments', async () => {
    const processedTransactions = [
      {
        transaction: tx1,
        args: [],
      },
      {
        transaction: tx2,
        args: [],
      },
      {
        transaction: tx3,
        args: [],
      },
    ];

    const proc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<ReturnValues>,
      ReturnValues,
      Storage
    >(mockContext, {
      processedTransactions,
      tags: [
        TxTags.asset.RegisterUniqueTicker,
        TxTags.asset.CreateAsset,
        TxTags.portfolio.CreatePortfolio,
      ],
      resolvers: [(): number => 1, (): number => 2],
      preRunValidations: [],
    });

    const result = await prepareCreateTransactionBatch.call<
      typeof proc,
      never[],
      Promise<BatchTransactionSpec<ReturnValues, unknown[][]>>
    >(proc);

    expect(result).toEqual({
      transactions: processedTransactions,
      resolver: expect.any(Function),
    });

    expect(await (result.resolver as () => Promise<unknown>)()).toEqual([1, 2]);
  });

  describe('batches that create more than one Asset', () => {
    const {
      CreateAsset: create,
      CreateAssetWithCustomType: createWithCustomType,
      Issue: issue,
    } = TxTags.asset;
    const nextAssetId = '0x12341234123412341234123412341234';
    const otherAssetId = '0x56785678567856785678567856785678';

    beforeEach(() => {
      jest
        .spyOn(utilsConversionModule, 'stringToAssetId')
        .mockImplementation(assetId => dsMockUtils.createMockAssetId(assetId));

      // a signer of a MultiSig, which is the one that creates the Asset
      mockContext.getSigningAccount.mockReturnValue(
        entityMockUtils.getAccountInstance({ address: 'signer', getNextAssetId: otherAssetId })
      );
      mockContext.getActingAccount.mockResolvedValue(
        entityMockUtils.getAccountInstance({ address: 'multiSig', getNextAssetId: nextAssetId })
      );
    });

    const prepareBatch = (steps: [TxTag, string?][]): Promise<unknown> => {
      const transaction = dsMockUtils.createTxMock('asset', 'createAsset');
      const proc = procedureMockUtils.getInstance<
        CreateTransactionBatchParams<ReturnValues>,
        ReturnValues,
        Storage
      >(mockContext, {
        processedTransactions: steps.map(([, assetId]) => ({
          transaction,
          ...(assetId && { args: [dsMockUtils.createMockAssetId(assetId)] }),
        })) as unknown as Storage['processedTransactions'],
        tags: steps.map(([tag]) => tag),
        resolvers: [],
        preRunValidations: [],
      });

      return prepareCreateTransactionBatch.call<
        typeof proc,
        never[],
        Promise<BatchTransactionSpec<ReturnValues, unknown[][]>>
      >(proc);
    };

    it.each<[string, [TxTag, string?][]]>([
      ['one creation with later steps', [[create], [issue, nextAssetId]]],
      ['creations with no later steps', [[create], [createWithCustomType]]],
      ['later steps for the first creation only', [[create], [issue, nextAssetId], [create]]],
      [
        'steps for another Asset, or with no arguments, after the second creation',
        [[create], [create], [issue, otherAssetId], [TxTags.identity.LeaveIdentityAsKey]],
      ],
    ])('should allow %s', async (_, steps) => {
      await expect(prepareBatch(steps)).resolves.toBeDefined();
    });

    it.each<[string, [TxTag, string?][]]>([
      ['a second creation', [[create], [create], [issue, nextAssetId]]],
      [
        'a second creation with a custom type',
        [[create], [createWithCustomType], [issue, nextAssetId]],
      ],
    ])('should throw if a later step uses the ID after %s', async (_, steps) => {
      await expect(prepareBatch(steps)).rejects.toMatchObject({
        code: ErrorCode.ValidationError,
        message:
          'Steps after the second Asset creation in a batch cannot use the ID the new Assets were prepared with, because it belongs to the first. Put steps for the first Asset before the second creation, and create any other Asset that needs steps, such as an initial supply or a ticker, separately',
      });
    });

    it('should find the steps of batches within the batch', async () => {
      const batchOf = (...transactions: { transaction: PolymeshTx; args: unknown[] }[]): unknown =>
        new PolymeshTransactionBatch(
          {
            signingAddress: 'signer',
            signer: {} as PolkadotSigner,
            mortality: { immortal: false },
            resolver: 1,
            transactions,
          },
          mockContext
        );
      const creation = { transaction: tx2, args: ['name'] };
      const issuance = {
        transaction: dsMockUtils.createTxMock('asset', 'issue'),
        args: [dsMockUtils.createMockAssetId(nextAssetId)],
      };
      const prepareNested = (...transactions: unknown[]): Promise<unknown> => {
        const storage = prepareStorage.call(
          procedureMockUtils.getInstance(mockContext) as never,
          { transactions } as never
        );

        return prepareCreateTransactionBatch.call(
          procedureMockUtils.getInstance(mockContext, storage) as never
        );
      };

      await expect(
        prepareNested(batchOf(creation, issuance), batchOf(creation))
      ).resolves.toBeDefined();
      await expect(
        prepareNested(batchOf(creation), batchOf(creation, issuance))
      ).rejects.toMatchObject({ code: ErrorCode.ValidationError });
    });
  });

  describe('batches that recover POLYX sent to an EVM address', () => {
    const prepareRecovery = (destination: string): Promise<unknown> => {
      const accountId = dsMockUtils.createMockAccountId(destination);
      const proc = procedureMockUtils.getInstance<
        CreateTransactionBatchParams<ReturnValues>,
        ReturnValues,
        Storage
      >(mockContext, {
        processedTransactions: [
          { transaction: tx1, args: ['name'] },
          {
            transaction: dsMockUtils.createTxMock('revive', 'dispatchAsFallbackAccount'),
            args: [{ args: [accountId] }],
          },
        ] as unknown as Storage['processedTransactions'],
        tags: [TxTags.asset.RegisterUniqueTicker, TxTags.revive.DispatchAsFallbackAccount],
        resolvers: [],
        preRunValidations: [],
      });

      return prepareCreateTransactionBatch.call(proc as never);
    };

    beforeEach(() => {
      mockContext.getSigningAccount.mockReturnValue(
        entityMockUtils.getAccountInstance({ address: 'signer' })
      );
      mockContext.getActingAccount.mockResolvedValue(
        entityMockUtils.getAccountInstance({ address: 'multiSig' })
      );
    });

    it('should allow a recovery prepared for the Account the batch acts as', async () => {
      await expect(prepareRecovery('multiSig')).resolves.toBeDefined();
    });

    it('should throw if a recovery was prepared for another Account', async () => {
      await expect(prepareRecovery('signer')).rejects.toMatchObject({
        code: ErrorCode.ValidationError,
        message:
          'The recovery of POLYX sent to an EVM address must be prepared for the same Account as the batch it is in',
        data: { address: 'multiSig' },
      });
    });
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      const tags = [
        TxTags.asset.RegisterUniqueTicker,
        TxTags.asset.CreateAsset,
        TxTags.portfolio.CreatePortfolio,
      ];

      const proc = procedureMockUtils.getInstance<
        CreateTransactionBatchParams<ReturnValues>,
        ReturnValues,
        Storage
      >(mockContext, {
        processedTransactions: [],
        tags,
        resolvers: [],
        preRunValidations: [],
      });

      const boundFunc = (getAuthorization as (this: typeof proc) => ProcedureAuthorization).bind(
        proc
      );
      const result = boundFunc();

      expect(result).toEqual({
        permissions: {
          transactions: tags,
        },
      });
    });

    it('should ask for no permission for the transactions that need no Identity', () => {
      const getPermissions = (tags: TxTag[]): ProcedureAuthorization => {
        const proc = procedureMockUtils.getInstance<
          CreateTransactionBatchParams<ReturnValues>,
          ReturnValues,
          Storage
        >(mockContext, {
          processedTransactions: [],
          tags,
          resolvers: [],
          preRunValidations: [],
        });

        return (getAuthorization as (this: typeof proc) => ProcedureAuthorization).call(proc);
      };

      expect(
        getPermissions([TxTags.revive.MapAccount, TxTags.revive.DispatchAsFallbackAccount])
      ).toEqual({ permissions: true });
      expect(getPermissions([TxTags.staking.Bond, TxTags.staking.Nominate])).toEqual({
        permissions: true,
      });

      expect(getPermissions([TxTags.staking.Bond, TxTags.asset.CreateAsset])).toEqual({
        permissions: { transactions: [TxTags.asset.CreateAsset] },
      });
    });
  });

  describe('prepareStorage', () => {
    it('should return the DID of signing Identity', async () => {
      const transactions = [
        new PolymeshTransactionBatch(
          {
            transactions: [
              {
                transaction: tx1,
                args: ['foo'] as unknown[],
              },
              {
                transaction: tx2,
                args: ['bar'] as unknown[],
              },
            ],
            resolver: 1,
            signingAddress: 'someAddress',
            signer: {} as PolkadotSigner,
            mortality: { immortal: false },
          },
          mockContext
        ),
        new PolymeshTransaction(
          {
            transaction: tx3,
            args: ['baz'] as unknown[],
            resolver: (): number => 2,
            transformer: (val): number => val * 2,
            signingAddress: 'someAddress',
            signer: {} as PolkadotSigner,
            mortality: { immortal: false },
          },
          mockContext
        ),
      ] as const;
      const proc = procedureMockUtils.getInstance<
        CreateTransactionBatchParams<ReturnValues>,
        ReturnValues,
        Storage
      >(mockContext);
      const boundFunc = (
        prepareStorage as (
          this: typeof proc,
          args: CreateTransactionBatchParams<ReturnValues>
        ) => Storage
      ).bind(proc);
      const result = boundFunc({ transactions });

      expect(result).toEqual({
        processedTransactions: [
          {
            transaction: tx1,
            args: ['foo'],
            fee: undefined,
            feeMultiplier: undefined,
          },
          {
            transaction: tx2,
            args: ['bar'],
            fee: undefined,
            feeMultiplier: undefined,
          },
          {
            transaction: tx3,
            args: ['baz'],
            fee: undefined,
            feeMultiplier: undefined,
          },
        ],
        tags: [
          TxTags.asset.RegisterUniqueTicker,
          TxTags.asset.CreateAsset,
          TxTags.portfolio.CreatePortfolio,
        ],
        resolvers: [expect.any(Function), expect.any(Function)],
        preRunValidations: [undefined, undefined],
      });

      jest.spyOn(utilsInternalModule, 'sliceBatchReceipt').mockImplementation();

      await expect(result.resolvers[0]!({} as ISubmittableResult)).resolves.toBe(1);
      await expect(result.resolvers[1]!({} as ISubmittableResult)).resolves.toBe(4);
    });
  });

  describe('MultiSig signer acting as its own key', () => {
    const message =
      'The `actAsSigningKey` option must be the same for a batch and for every transaction in it';

    const storageFor = (
      actsAsSigningKey: boolean,
      ...transactions: PolymeshTransaction<number>[]
    ): Storage => {
      mockContext.actsAsSigningKey = actsAsSigningKey;
      const proc = procedureMockUtils.getInstance<
        CreateTransactionBatchParams<ReturnValues>,
        ReturnValues,
        Storage
      >(mockContext);

      return (
        prepareStorage as (
          this: typeof proc,
          args: CreateTransactionBatchParams<ReturnValues>
        ) => Storage
      ).call(proc, { transactions });
    };

    const getTransaction = (actsAsSigningKey?: boolean): PolymeshTransaction<number> =>
      new PolymeshTransaction(
        {
          transaction: tx3,
          resolver: 1,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
          actsAsSigningKey,
        },
        mockContext
      ) as unknown as PolymeshTransaction<number>;

    it('should batch transactions prepared in the same way as the batch', () => {
      const own = getTransaction(true);
      const { tags } = storageFor(true, own, own);

      expect(tags).toEqual([TxTags.portfolio.CreatePortfolio, TxTags.portfolio.CreatePortfolio]);
      expect(() => storageFor(true, own)).not.toThrow();
    });

    it('should refuse transactions prepared in a different way to the batch', () => {
      const own = getTransaction(true);
      const other = getTransaction();

      expect(() => storageFor(false, own)).toThrow(message);
      expect(() => storageFor(true, other)).toThrow(message);
      expect(() => storageFor(true, own, other)).toThrow(message);
    });
  });

  it('should handle a single transaction in batch', async () => {
    const transactions = [
      new PolymeshTransaction(
        {
          transaction: tx3,
          args: ['baz'] as unknown[],
          resolver: (): number => 2,
          transformer: (val): number => val * 2,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
        },
        mockContext
      ),
    ] as const;
    const proc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<SingleReturnValues>,
      SingleReturnValues,
      Storage
    >(mockContext);
    const boundFunc = (
      prepareStorage as (
        this: typeof proc,
        args: CreateTransactionBatchParams<SingleReturnValues>
      ) => Storage
    ).bind(proc);
    const result = boundFunc({ transactions });

    expect(result).toEqual({
      processedTransactions: [
        {
          transaction: tx3,
          args: ['baz'],
          fee: undefined,
          feeMultiplier: undefined,
        },
      ],
      tags: [TxTags.portfolio.CreatePortfolio],
      resolvers: [expect.any(Function)],
      preRunValidations: [undefined],
    });

    jest.spyOn(utilsInternalModule, 'sliceBatchReceipt').mockImplementation();

    await expect(result.resolvers[0]!({} as ISubmittableResult)).resolves.toBe(4);
  });

  it('should handle a single transaction in batch without resolver function', async () => {
    const transactions = [
      new PolymeshTransaction(
        {
          transaction: tx3,
          args: ['baz'] as unknown[],
          resolver: 5,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
        },
        mockContext
      ),
    ] as const;
    const proc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<SingleReturnValues>,
      SingleReturnValues,
      Storage
    >(mockContext);
    const boundFunc = (
      prepareStorage as (
        this: typeof proc,
        args: CreateTransactionBatchParams<SingleReturnValues>
      ) => Storage
    ).bind(proc);
    const result = boundFunc({ transactions });

    expect(result).toEqual({
      processedTransactions: [
        {
          transaction: tx3,
          args: ['baz'],
          fee: undefined,
          feeMultiplier: undefined,
        },
      ],
      tags: [TxTags.portfolio.CreatePortfolio],
      resolvers: [expect.any(Function)],
      preRunValidations: [undefined],
    });

    jest.spyOn(utilsInternalModule, 'sliceBatchReceipt').mockImplementation();

    await expect(result.resolvers[0]!({} as ISubmittableResult)).resolves.toBe(5);
  });

  it('should handle a single transaction in batch with identity transformer', async () => {
    const transactions = [
      new PolymeshTransaction(
        {
          transaction: tx3,
          args: ['baz'] as unknown[],
          resolver: (): number => 3,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
        },
        mockContext
      ),
    ] as const;
    const proc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<SingleReturnValues>,
      SingleReturnValues,
      Storage
    >(mockContext);
    const boundFunc = (
      prepareStorage as (
        this: typeof proc,
        args: CreateTransactionBatchParams<SingleReturnValues>
      ) => Storage
    ).bind(proc);
    const result = boundFunc({ transactions });

    expect(result).toEqual({
      processedTransactions: [
        {
          transaction: tx3,
          args: ['baz'],
          fee: undefined,
          feeMultiplier: undefined,
        },
      ],
      tags: [TxTags.portfolio.CreatePortfolio],
      resolvers: [expect.any(Function)],
      preRunValidations: [undefined],
    });

    jest.spyOn(utilsInternalModule, 'sliceBatchReceipt').mockImplementation();

    await expect(result!.resolvers[0]!({} as ISubmittableResult)).resolves.toBe(3);
  });

  it('should combine preRunValidation functions from multiple transactions', async () => {
    const validation1 = jest.fn().mockResolvedValue(undefined);
    const validation2 = jest.fn().mockResolvedValue(undefined);

    const transactions = [
      new PolymeshTransaction(
        {
          transaction: tx1,
          args: ['tx1'] as unknown[],
          resolver: 1,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
          preRunValidation: validation1,
        },
        mockContext
      ),
      new PolymeshTransaction(
        {
          transaction: tx2,
          args: ['tx2'] as unknown[],
          resolver: 2,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
          preRunValidation: validation2,
        },
        mockContext
      ),
    ] as const;

    const proc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<ReturnValues>,
      ReturnValues,
      Storage
    >(mockContext);

    const boundFunc = (
      prepareStorage as (
        this: typeof proc,
        args: CreateTransactionBatchParams<ReturnValues>
      ) => Storage
    ).bind(proc);

    const result = boundFunc({ transactions });

    expect(result.preRunValidations).toEqual([validation1, validation2]);

    // Test that prepareCreateTransactionBatch combines them
    const batchProc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<ReturnValues>,
      ReturnValues,
      Storage
    >(mockContext, result);

    const batchResult = await prepareCreateTransactionBatch.call<
      typeof batchProc,
      never[],
      Promise<BatchTransactionSpec<ReturnValues, unknown[][]>>
    >(batchProc);

    expect(batchResult.preRunValidation).toBeDefined();

    // Call the combined validation
    const validationArgs = { asProposal: true, getTotalFees: jest.fn() };

    await batchResult.preRunValidation!(validationArgs);

    expect(validation1).toHaveBeenCalledWith(validationArgs);
    expect(validation2).toHaveBeenCalledWith(validationArgs);
  });

  it('should handle mixed transactions with and without preRunValidation', async () => {
    const validation1 = jest.fn().mockResolvedValue(undefined);
    const validation2 = jest.fn().mockResolvedValue(undefined);

    const transactions = [
      new PolymeshTransaction(
        {
          transaction: tx1,
          args: ['tx1'] as unknown[],
          resolver: 1,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
          preRunValidation: validation1,
        },
        mockContext
      ),
      new PolymeshTransaction(
        {
          transaction: tx2,
          args: ['tx2'] as unknown[],
          resolver: 2,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
        },
        mockContext
      ),
      new PolymeshTransaction(
        {
          transaction: tx3,
          args: ['tx3'] as unknown[],
          resolver: 3,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
          preRunValidation: validation2,
        },
        mockContext
      ),
    ] as const;

    const proc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<ReturnValues>,
      ReturnValues,
      Storage
    >(mockContext);

    const boundFunc = (
      prepareStorage as (
        this: typeof proc,
        args: CreateTransactionBatchParams<ReturnValues>
      ) => Storage
    ).bind(proc);

    const result = boundFunc({ transactions });

    const batchProc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<ReturnValues>,
      ReturnValues,
      Storage
    >(mockContext, result);

    const batchResult = await prepareCreateTransactionBatch.call<
      typeof batchProc,
      never[],
      Promise<BatchTransactionSpec<ReturnValues, unknown[][]>>
    >(batchProc);

    expect(batchResult.preRunValidation).toBeDefined();

    const validationArgs = { asProposal: false, getTotalFees: jest.fn() };

    await batchResult.preRunValidation!(validationArgs);

    expect(validation1).toHaveBeenCalledWith(validationArgs);
    expect(validation2).toHaveBeenCalledWith(validationArgs);
  });

  describe('MultiSig proposal expiry', () => {
    const early = new Date('2050-01-01');
    const late = new Date('2060-01-01');

    const prepareBatch = (
      transactions: unknown[]
    ): Promise<BatchTransactionSpec<ReturnValues, unknown[][]>> => {
      const args = { transactions } as unknown as CreateTransactionBatchParams<ReturnValues>;
      const storage = prepareStorage.call(
        procedureMockUtils.getInstance(mockContext) as never,
        args as never
      );

      return prepareCreateTransactionBatch.call(
        procedureMockUtils.getInstance(mockContext, storage) as never
      ) as Promise<BatchTransactionSpec<ReturnValues, unknown[][]>>;
    };

    const construction = {
      signingAddress: 'someAddress',
      signer: {} as PolkadotSigner,
      mortality: { immortal: false } as const,
      resolver: 1,
    };
    const single = (expiry?: Date): unknown =>
      new PolymeshTransaction(
        {
          ...construction,
          transaction: tx1,
          args: ['foo'] as unknown[],
          ...(expiry && { multiSigOpts: { expiry } }),
        },
        mockContext
      );
    const batch = (expiry: Date): unknown =>
      new PolymeshTransactionBatch(
        {
          ...construction,
          transactions: [{ transaction: tx2, args: ['bar'] as unknown[] }],
          multiSigOpts: { expiry },
        },
        mockContext
      );

    it('should be the earliest among the transactions, including batches', async () => {
      await expect(prepareBatch([single(late), single(), batch(early)])).resolves.toEqual(
        expect.objectContaining({ multiSigOpts: { expiry: early } })
      );
      await expect(prepareBatch([single(early), batch(late)])).resolves.toEqual(
        expect.objectContaining({ multiSigOpts: { expiry: early } })
      );
    });

    it('should be kept for a batch of one transaction', async () => {
      await expect(prepareBatch([single(late)])).resolves.toEqual(
        expect.objectContaining({ multiSigOpts: { expiry: late } })
      );
    });

    it('should not be set if no transaction has one', async () => {
      const { multiSigOpts } = await prepareBatch([single(), single()]);

      expect(multiSigOpts).toBeUndefined();
    });
  });

  it('should not include preRunValidation if no transactions have it', async () => {
    const transactions = [
      new PolymeshTransaction(
        {
          transaction: tx1,
          args: ['tx1'] as unknown[],
          resolver: 1,
          signingAddress: 'someAddress',
          signer: {} as PolkadotSigner,
          mortality: { immortal: false },
        },
        mockContext
      ),
    ] as const;

    const proc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<SingleReturnValues>,
      SingleReturnValues,
      Storage
    >(mockContext);

    const boundFunc = (
      prepareStorage as (
        this: typeof proc,
        args: CreateTransactionBatchParams<SingleReturnValues>
      ) => Storage
    ).bind(proc);

    const result = boundFunc({ transactions });

    const batchProc = procedureMockUtils.getInstance<
      CreateTransactionBatchParams<SingleReturnValues>,
      SingleReturnValues,
      Storage
    >(mockContext, result);

    const batchResult = await prepareCreateTransactionBatch.call<
      typeof batchProc,
      never[],
      Promise<BatchTransactionSpec<SingleReturnValues, unknown[][]>>
    >(batchProc);

    expect(batchResult.preRunValidation).toBeUndefined();
  });
});
