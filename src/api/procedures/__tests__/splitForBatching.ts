import { PolkadotSigner } from '@polymeshassociation/signing-manager-types';

import { splitForBatching } from '~/api/procedures/splitForBatching';
import {
  Context,
  PolymeshTransaction,
  PolymeshTransactionBase,
  PolymeshTransactionBatch,
} from '~/internal';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { ErrorCode, TxTags } from '~/types';
import { PolymeshTx } from '~/types/internal';
import * as utilsConversionModule from '~/utils/conversion';

describe('splitForBatching', () => {
  const txSpec = {
    signingAddress: 'someAddress',
    signer: {} as PolkadotSigner,
    mortality: { immortal: false } as const,
    resolver: undefined,
  };

  let context: Mocked<Context>;
  let fittingCountSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();

    // up to 3 calls fit
    fittingCountSpy = jest
      .spyOn(PolymeshTransactionBase.prototype, 'getFittingCount')
      .mockImplementation(([start, ...ends]) =>
        Promise.resolve(ends.filter(end => end - start! <= 3).length)
      );
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
    fittingCountSpy.mockRestore();
  });

  const createTransaction = ({
    tag = 'transferWithMemo',
    args = [],
    expiry,
    actsAsSigningKey = false,
  }: {
    tag?: 'createAsset' | 'issue' | 'transferWithMemo';
    args?: unknown[];
    expiry?: Date;
    actsAsSigningKey?: boolean;
  } = {}): PolymeshTransaction<void, void> =>
    new PolymeshTransaction<void, void>(
      {
        ...txSpec,
        transaction: (tag === 'transferWithMemo'
          ? dsMockUtils.createTxMock('balances', tag)
          : dsMockUtils.createTxMock('asset', tag)) as unknown as PolymeshTx,
        args,
        actsAsSigningKey,
        ...(expiry && { multiSigOpts: { expiry } }),
      },
      context
    );

  const createBatch = (size: number): PolymeshTransactionBatch<void> =>
    new PolymeshTransactionBatch<void>(
      {
        ...txSpec,
        transactions: Array.from({ length: size }, () => ({
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          args: [],
        })),
      },
      context
    );

  it('should return the transactions in order, in groups that fit', async () => {
    const transactions = Array.from({ length: 7 }, () => createTransaction());

    const groups = await splitForBatching({ transactions }, context);

    expect(groups.map(({ length }) => length)).toEqual([3, 3, 1]);
    expect(groups.flat()).toEqual(transactions);
    groups.flat().forEach((transaction, index) => expect(transaction).toBe(transactions[index]));
  });

  it('should not divide a batch in the list', async () => {
    const [first, batch, last] = [createTransaction(), createBatch(3), createTransaction()];

    const groups = await splitForBatching({ transactions: [first, batch, last] }, context);

    expect(groups).toHaveLength(3);
    expect(groups[1]![0]).toBe(batch);
    expect(fittingCountSpy).toHaveBeenNthCalledWith(1, [0, 1, 4, 5]);
  });

  it('should return no groups for an empty list', async () => {
    await expect(splitForBatching({ transactions: [] }, context)).resolves.toEqual([]);
  });

  describe('lists that create more than one Asset', () => {
    const assetId = '0x12341234123412341234123412341234';

    beforeEach(() => {
      jest
        .spyOn(utilsConversionModule, 'stringToAssetId')
        .mockImplementation(id => dsMockUtils.createMockAssetId(id));
      context.getActingAccount.mockResolvedValue(
        entityMockUtils.getAccountInstance({ getNextAssetId: assetId })
      );
    });

    // every creation is prepared with the same ID, so the steps of each of them name it
    const createCreation = (): PolymeshTransaction<void, void> =>
      createTransaction({ tag: 'createAsset' });
    const createStep = (): PolymeshTransaction<void, void> =>
      createTransaction({ tag: 'issue', args: [assetId] });

    it('should throw if a step after the second creation uses the ID of the first, even if they would be in different groups', async () => {
      const first = [createCreation(), createStep(), createStep()];
      const second = [createCreation(), createStep()];

      // by itself, nothing tells that the second group has the ID of another Asset
      await expect(splitForBatching({ transactions: second }, context)).resolves.toEqual([second]);

      await expect(
        splitForBatching({ transactions: [...first, ...second] }, context)
      ).rejects.toMatchObject({
        code: ErrorCode.ValidationError,
        message: expect.stringContaining('Steps after the second Asset creation'),
      });
    });

    it('should divide the steps of a single creation', async () => {
      const transactions = [createCreation(), createStep(), createStep(), createStep()];

      await expect(splitForBatching({ transactions }, context)).resolves.toEqual([
        transactions.slice(0, 3),
        transactions.slice(3),
      ]);
    });
  });

  it('should measure what the given Account would sign', async () => {
    const multiSig = entityMockUtils.getMultiSigInstance({ address: 'multiSig' });
    const signingAccount = entityMockUtils.getAccountInstance({
      address: 'otherAddress',
      getMultiSig: multiSig,
    });

    context.setSigningAddress.mockImplementation(address => {
      context.getSigningAddress.mockReturnValue(address);
    });

    await splitForBatching({ transactions: [createTransaction()] }, context, { signingAccount });

    const [asProposal] = fittingCountSpy.mock.contexts;
    expect(asProposal.signingAddress).toBe('otherAddress');
    expect(asProposal.multiSig).toBe(multiSig);

    const transactions = [createTransaction({ actsAsSigningKey: true })];

    await splitForBatching({ transactions }, context, { signingAccount, actAsSigningKey: true });

    const [, asOwnKey] = fittingCountSpy.mock.contexts;
    expect(asOwnKey.signingAddress).toBe('otherAddress');
    expect(asOwnKey.multiSig).toBeNull();
  });

  it('should measure with the expiry the proposal would have', async () => {
    const expiry = new Date('2050/01/01');

    await splitForBatching({ transactions: [createTransaction({ expiry })] }, context);

    const [measured] = fittingCountSpy.mock.contexts;
    expect(PolymeshTransactionBase.toTransactionSpec(measured).multiSigOpts).toEqual({ expiry });
  });

  it('should throw if a transaction does not fit by itself, and name it', async () => {
    await expect(
      splitForBatching({ transactions: [createTransaction(), createBatch(4)] }, context)
    ).rejects.toMatchObject({
      code: ErrorCode.LimitExceeded,
      message: 'One of the transactions is too large to run, even by itself',
      data: { index: 1, tags: new Array(4).fill(TxTags.asset.RegisterUniqueTicker) },
    });

    fittingCountSpy.mockResolvedValue(0);

    await expect(
      splitForBatching({ transactions: [createTransaction()] }, context)
    ).rejects.toMatchObject({ data: { index: 0, tags: [TxTags.balances.TransferWithMemo] } });
  });
});
