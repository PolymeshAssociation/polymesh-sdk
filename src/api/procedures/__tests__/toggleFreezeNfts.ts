import { bool } from '@polkadot/types';
import {
  PolymeshPrimitivesAssetAssetHolder,
  PolymeshPrimitivesNftNfTs,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';

import {
  getAuthorization,
  Params,
  prepareToggleFreezeNfts,
} from '~/api/procedures/toggleFreezeNfts';
import * as proceduresUtilsModule from '~/api/procedures/utils';
import { Context, NftCollection } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { ErrorCode, TxTags } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftModule('~/api/entities/Asset/NonFungible')
);

describe('toggleFreezeNfts procedure', () => {
  const holder = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
  const nfts = [new BigNumber(1), new BigNumber(2)];

  let mockContext: Mocked<Context>;
  let collection: NftCollection;
  let rawHolder: PolymeshPrimitivesAssetAssetHolder;
  let rawNfts: PolymeshPrimitivesNftNfTs;
  let rawTrue: bool;
  let rawFalse: bool;
  let areNftsFrozenSpy: jest.SpyInstance;
  let assertAssetHolderExistsSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();

    rawHolder = dsMockUtils.createMockAssetHolder({
      Account: dsMockUtils.createMockAccountId(holder),
    });
    rawNfts = 'rawNfts' as unknown as PolymeshPrimitivesNftNfTs;
    rawTrue = dsMockUtils.createMockBool(true);
    rawFalse = dsMockUtils.createMockBool(false);
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    collection = entityMockUtils.getNftCollectionInstance({
      assetId: '0x12341234123412341234123412341234',
    });
    dsMockUtils.createTxMock('nft', 'setNftsFrozen');
    dsMockUtils.setConstMock('nft', 'maxNumberOfNFTsCount', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(2)),
    });

    jest.spyOn(utilsConversionModule, 'assetHolderIdToMeshAssetHolder').mockReturnValue(rawHolder);
    jest.spyOn(utilsConversionModule, 'nftToMeshNft').mockReturnValue(rawNfts);
    jest
      .spyOn(utilsConversionModule, 'booleanToBool')
      .mockImplementation(value => (value ? rawTrue : rawFalse));
    areNftsFrozenSpy = jest
      .spyOn(utilsInternalModule, 'areNftsFrozen')
      .mockResolvedValue([false, true]);
    assertAssetHolderExistsSpy = jest
      .spyOn(proceduresUtilsModule, 'assertAssetHolderExists')
      .mockResolvedValue();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    entityMockUtils.reset();
    procedureMockUtils.reset();
    dsMockUtils.reset();
  });

  afterAll(() => {
    procedureMockUtils.cleanup();
    dsMockUtils.cleanup();
  });

  const prepare = (args: Partial<Params>): ReturnType<typeof prepareToggleFreezeNfts> =>
    prepareToggleFreezeNfts.call(procedureMockUtils.getInstance<Params, void>(mockContext), {
      collection,
      holder,
      nfts,
      freeze: true,
      ...args,
    });

  it('should return a transaction spec that freezes the NFTs', async () => {
    entityMockUtils.configureMocks({ nftOptions: { exists: true } });

    const result = await prepare({});

    expect(assertAssetHolderExistsSpy).toHaveBeenCalledWith(holder, mockContext);
    expect(result).toEqual({
      transaction: mockContext.polymeshApi.tx.nft.setNftsFrozen,
      args: [rawHolder, rawNfts, rawTrue],
      resolver: undefined,
    });
  });

  it('should release NFTs without checking that they or the holder still exist', async () => {
    entityMockUtils.configureMocks({ nftOptions: { exists: false } });

    const result = await prepare({ freeze: false });

    expect(result.args).toEqual([rawHolder, rawNfts, rawFalse]);
    expect(assertAssetHolderExistsSpy).not.toHaveBeenCalled();
  });

  it('should throw if an NFT to freeze does not exist', () => {
    entityMockUtils.configureMocks({ nftOptions: { exists: false } });

    return expect(prepare({})).rejects.toMatchObject({
      code: ErrorCode.DataUnavailable,
      data: { missing: ['1', '2'] },
    });
  });

  it('should throw if nothing would change', async () => {
    entityMockUtils.configureMocks({ nftOptions: { exists: true } });

    areNftsFrozenSpy.mockResolvedValue([true, true]);
    await expect(prepare({})).rejects.toMatchObject({
      code: ErrorCode.NoDataChange,
      message: 'The NFTs are already frozen for the holder',
    });

    areNftsFrozenSpy.mockResolvedValue([false, false]);
    await expect(prepare({ freeze: false })).rejects.toMatchObject({
      code: ErrorCode.NoDataChange,
      message: 'The NFTs are not frozen for the holder',
    });
  });

  it('should throw if the list of NFTs is empty, repeats one or is too long', async () => {
    await expect(prepare({ nfts: [] })).rejects.toThrow('At least one NFT must be given');
    await expect(prepare({ nfts: [nfts[0]!, nfts[0]!] })).rejects.toThrow(
      'Each NFT can only be given once'
    );
    await expect(prepare({ nfts: [...nfts, new BigNumber(3)] })).rejects.toMatchObject({
      code: ErrorCode.LimitExceeded,
      data: { maxNfts: new BigNumber(2) },
    });
  });

  it('should throw if an NFT belongs to another collection', () =>
    expect(
      prepare({
        nfts: [
          entityMockUtils.getNftInstance({
            id: new BigNumber(1),
            collection: entityMockUtils.getNftCollectionInstance({ assetId: 'otherCollection' }),
          }),
        ],
      })
    ).rejects.toMatchObject({
      code: ErrorCode.ValidationError,
      message: 'An NFT belongs to a different collection than the one given',
    }));

  it('should throw NotSupported on a chain that cannot freeze NFTs', () => {
    dsMockUtils.reset();
    mockContext = dsMockUtils.getContextInstance();
    dsMockUtils.createTxMock('nft', 'approve');

    return expect(prepare({})).rejects.toMatchObject({ code: ErrorCode.NotSupported });
  });

  describe('getAuthorization', () => {
    it('should require the agent permission for the extrinsic over the collection', () => {
      const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

      expect(getAuthorization.call(proc, { collection, holder, nfts, freeze: true })).toEqual({
        permissions: {
          transactions: [TxTags.nft.SetNftsFrozen],
          assets: [collection],
          portfolios: [],
        },
      });
    });
  });
});
