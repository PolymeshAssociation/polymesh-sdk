import {
  PolymeshPrimitivesIdentityIdPortfolioId,
  PolymeshPrimitivesPortfolioFund,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { getAuthorization, Params, prepareMoveFunds } from '~/api/procedures/moveFunds';
import * as procedureUtilsModule from '~/api/procedures/utils';
import {
  BaseAsset,
  Context,
  DefaultPortfolio,
  Nft,
  NftCollection,
  NumberedPortfolio,
  PolymeshError,
} from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import {
  ErrorCode,
  FungibleAsset,
  FungiblePortfolioMovement,
  NonFungiblePortfolioMovement,
  PortfolioBalance,
  PortfolioId,
  PortfolioMovement,
  RoleType,
  TxTags,
} from '~/types';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/NumberedPortfolio',
  require('~/testUtils/mocks/entities').mockNumberedPortfolioModule(
    '~/api/entities/NumberedPortfolio'
  )
);

jest.mock(
  '~/api/entities/DefaultPortfolio',
  require('~/testUtils/mocks/entities').mockDefaultPortfolioModule(
    '~/api/entities/DefaultPortfolio'
  )
);

jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);
jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftCollectionModule('~/api/entities/Asset/NonFungible')
);

describe('moveFunds procedure', () => {
  let mockContext: Mocked<Context>;
  let portfolioIdToMeshPortfolioIdSpy: jest.SpyInstance<
    PolymeshPrimitivesIdentityIdPortfolioId,
    [PortfolioId, Context]
  >;
  let fungiblePortfolioMovementToMovePortfolioFundSpy: jest.SpyInstance<
    Promise<PolymeshPrimitivesPortfolioFund>,
    [FungiblePortfolioMovement, Context]
  >;
  let nftMovementToMovePortfolioFundSpy: jest.SpyInstance<
    Promise<PolymeshPrimitivesPortfolioFund>,
    [NonFungiblePortfolioMovement, Context]
  >;
  let portfolioLikeToPortfolioIdSpy: jest.SpyInstance;
  let assertPortfolioExistsSpy: jest.SpyInstance;

  let assertHoldersNotFrozenSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    portfolioIdToMeshPortfolioIdSpy = jest.spyOn(
      utilsConversionModule,
      'portfolioIdToMeshPortfolioId'
    );
    fungiblePortfolioMovementToMovePortfolioFundSpy = jest.spyOn(
      utilsConversionModule,
      'fungibleMovementToPortfolioFund'
    );
    nftMovementToMovePortfolioFundSpy = jest.spyOn(
      utilsConversionModule,
      'nftMovementToPortfolioFund'
    );
    portfolioLikeToPortfolioIdSpy = jest.spyOn(utilsConversionModule, 'portfolioLikeToPortfolioId');
    assertPortfolioExistsSpy = jest.spyOn(procedureUtilsModule, 'assertPortfolioExists');
  });

  beforeEach(() => {
    assertHoldersNotFrozenSpy = jest
      .spyOn(procedureUtilsModule, 'assertHoldersNotFrozen')
      .mockResolvedValue(undefined);
    mockContext = dsMockUtils.getContextInstance();
    entityMockUtils.configureMocks({
      numberedPortfolioOptions: {
        isOwnedBy: true,
      },
    });
    assertPortfolioExistsSpy.mockReturnValue(true);
    jest.spyOn(utilsInternalModule, 'asBaseAsset').mockImplementation((a): Promise<BaseAsset> => {
      return Promise.resolve(
        typeof a === 'string' ? entityMockUtils.getBaseAssetInstance({ assetId: a }) : a
      );
    });
    jest.spyOn(utilsInternalModule, 'asAssetId').mockImplementation((a): Promise<string> => {
      return Promise.resolve(typeof a === 'string' ? a : a.id);
    });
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

  it('should throw an error if both portfolios do not have the same owner', () => {
    const fromId = new BigNumber(1);
    const fromDid = 'someDid';
    const toId = new BigNumber(2);
    const toDid = 'otherDid';
    const fromPortfolio = new NumberedPortfolio({ id: fromId, did: fromDid }, mockContext);
    const toPortfolio = entityMockUtils.getNumberedPortfolioInstance({
      id: toId,
      did: toDid,
    });
    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    when(portfolioLikeToPortfolioIdSpy)
      .calledWith(fromPortfolio)
      .mockReturnValue({ did: fromDid, number: toId });
    when(portfolioLikeToPortfolioIdSpy)
      .calledWith(toPortfolio)
      .mockReturnValue({ did: toDid, number: toId });

    return expect(
      prepareMoveFunds.call(proc, {
        from: fromPortfolio,
        to: toPortfolio,
        items: [],
      })
    ).rejects.toThrow('Both portfolios should have the same owner');
  });

  it('should throw an error if both portfolios are the same', () => {
    const id = new BigNumber(1);
    const did = 'someDid';
    const samePortfolio = new NumberedPortfolio({ id, did }, mockContext);
    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);
    const fakePortfolioId = { did, number: id };

    when(portfolioLikeToPortfolioIdSpy).calledWith(samePortfolio).mockReturnValue(fakePortfolioId);
    when(portfolioLikeToPortfolioIdSpy).calledWith(samePortfolio).mockReturnValue(fakePortfolioId);

    return expect(
      prepareMoveFunds.call(proc, {
        from: samePortfolio,
        to: samePortfolio,
        items: [],
      })
    ).rejects.toThrow('Origin and destination should be different Portfolios');
  });

  it('should throw an error if an Asset is specified more than once', () => {
    const fromId = new BigNumber(1);
    const fromDid = 'someDid';
    const id = new BigNumber(1);
    const did = 'someDid';
    const toPortfolio = new NumberedPortfolio({ id, did }, mockContext);
    const fromPortfolio = new NumberedPortfolio({ id: fromId, did: fromDid }, mockContext);
    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);
    const toPortfolioId = { did, number: id };

    entityMockUtils.configureMocks({
      fungibleAssetOptions: {
        exists: true,
      },
      nftCollectionOptions: {
        exists: false,
      },
    });

    when(portfolioLikeToPortfolioIdSpy).calledWith(toPortfolio).mockReturnValue(toPortfolioId);
    when(portfolioLikeToPortfolioIdSpy).calledWith(toPortfolio).mockReturnValue(fromId);

    return expect(
      prepareMoveFunds.call(proc, {
        from: fromPortfolio,
        to: toPortfolio,
        items: [
          { asset: '0x12341234123412341234123412341234', amount: new BigNumber(10) },
          { asset: '0x12341234123412341234123412341234', amount: new BigNumber(20) },
        ],
      })
    ).rejects.toThrow('Portfolio movements cannot contain any Asset more than once');
  });

  it('should throw an error if some of the amount Asset to move exceeds its balance', async () => {
    const fromId = new BigNumber(1);
    const toId = new BigNumber(2);
    const did = 'someDid';
    const asset1 = entityMockUtils.getFungibleAssetInstance({
      assetId: '0x12341234123412341234123412341234',
    });
    const asset2 = entityMockUtils.getFungibleAssetInstance({
      assetId: '0x22341234123412341234123412341234',
    });

    entityMockUtils.configureMocks({
      nftCollectionOptions: { exists: false },
    });
    const items: PortfolioMovement[] = [
      {
        asset: asset1.id,
        amount: new BigNumber(100),
      },
      {
        asset: asset2,
        amount: new BigNumber(20),
      },
    ];

    entityMockUtils.configureMocks({
      numberedPortfolioOptions: {
        getAssetBalances: [
          // 140 of asset1 are unlocked, enough for the move, but 60 of those are frozen
          {
            asset: asset1,
            total: new BigNumber(150),
            locked: new BigNumber(10),
            frozen: new BigNumber(60),
            free: new BigNumber(80),
          },
          {
            asset: asset2,
            total: new BigNumber(10),
            locked: new BigNumber(0),
            frozen: new BigNumber(0),
            free: new BigNumber(10),
          },
        ] as unknown as PortfolioBalance[],
      },
    });

    // the Assets each movement resolves to, so their ids match the balances above
    const asAssetSpy = jest
      .spyOn(utilsInternalModule, 'asAsset')
      .mockResolvedValueOnce(asset1)
      .mockResolvedValueOnce(asset2);

    const from = entityMockUtils.getNumberedPortfolioInstance({ id: fromId, did });
    const to = entityMockUtils.getNumberedPortfolioInstance({ id: toId, did });

    when(portfolioLikeToPortfolioIdSpy).calledWith(from).mockReturnValue({ did, number: fromId });
    when(portfolioLikeToPortfolioIdSpy).calledWith(to).mockReturnValue({ did, number: toId });

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    let error;

    try {
      await prepareMoveFunds.call(proc, {
        from,
        to,
        items,
      });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe(
      "Some of the amounts being transferred exceed the Portfolio's balance"
    );
    expect(error.data.balanceExceeded).toMatchObject(items);

    asAssetSpy.mockRestore();
  });

  it('should throw if the NFT is not owned', async () => {
    const fromId = new BigNumber(1);
    const toId = new BigNumber(2);
    const did = 'someDid';
    const assetId = '0x12341234123412341234123412341234';
    const context = dsMockUtils.getContextInstance();

    const asset = new NftCollection({ assetId }, context);

    entityMockUtils.configureMocks({
      fungibleAssetOptions: {
        exists: false,
      },
      nftCollectionOptions: {
        exists: true,
      },
      numberedPortfolioOptions: {
        did,
        getAssetBalances: [],
        getCollections: [],
      },
      defaultPortfolioOptions: {
        did,
        getAssetBalances: [],
        getCollections: [],
      },
    });

    const items: PortfolioMovement[] = [
      {
        asset,
        nfts: [new BigNumber(100)],
      },
    ];

    const from = entityMockUtils.getNumberedPortfolioInstance({ id: fromId, did });
    const to = entityMockUtils.getNumberedPortfolioInstance({ id: toId, did });

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    const expectedError = new PolymeshError({
      code: ErrorCode.InsufficientBalance,
      message: 'Some of the NFTs are not available in the sending portfolio',
    });

    await expect(
      prepareMoveFunds.call(proc, {
        from,
        to,
        items,
      })
    ).rejects.toThrow(expectedError);
  });

  it('should throw an error if "amount" is not given for a fungible asset', async () => {
    const fromId = new BigNumber(1);
    const toId = new BigNumber(2);
    const did = 'someDid';
    const assetId = '0x12341234123412341234123412341234';

    entityMockUtils.configureMocks({
      fungibleAssetOptions: {
        exists: true,
      },
      nftCollectionOptions: {
        exists: false,
      },
    });

    const items: PortfolioMovement[] = [
      {
        asset: assetId,
        nfts: [new BigNumber(100)],
      },
    ];

    const from = entityMockUtils.getNumberedPortfolioInstance({ id: fromId, did });
    const to = entityMockUtils.getNumberedPortfolioInstance({ id: toId, did });

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The key "amount" should be present in a fungible portfolio movement',
    });

    await expect(
      prepareMoveFunds.call(proc, {
        from,
        to,
        items,
      })
    ).rejects.toThrow(expectedError);
  });

  it("should throw an earlier movement's error before a later movement's missing Asset", async () => {
    const did = 'someDid';
    const fungible = entityMockUtils.getFungibleAssetInstance({
      assetId: '0x12341234123412341234123412341234',
    });

    const notFound = new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'No asset exists with asset ID: "0x22341234123412341234123412341234"',
    });

    // the later movement's Asset is found missing first, as a parallel read may be
    const asAssetSpy = jest
      .spyOn(utilsInternalModule, 'asAsset')
      .mockImplementationOnce(
        () => new Promise(resolve => setImmediate(() => resolve(fungible)))
      )
      .mockRejectedValueOnce(notFound);

    const items: PortfolioMovement[] = [
      { asset: fungible.id, nfts: [new BigNumber(100)] },
      { asset: '0x22341234123412341234123412341234', amount: new BigNumber(1) },
    ];

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    await expect(
      prepareMoveFunds.call(proc, {
        from: entityMockUtils.getNumberedPortfolioInstance({ id: new BigNumber(1), did }),
        to: entityMockUtils.getNumberedPortfolioInstance({ id: new BigNumber(2), did }),
        items,
      })
    ).rejects.toThrow('The key "amount" should be present in a fungible portfolio movement');

    asAssetSpy.mockRestore();
  });

  it('should throw an error if "nfts" is not given for a collection', async () => {
    const fromId = new BigNumber(1);
    const toId = new BigNumber(2);
    const did = 'someDid';
    const assetId = '0x12341234123412341234123412341234';

    entityMockUtils.configureMocks({
      fungibleAssetOptions: {
        exists: false,
      },
      nftCollectionOptions: {
        exists: true,
      },
    });

    const items: PortfolioMovement[] = [
      {
        asset: assetId,
        amount: new BigNumber(100),
      },
    ];

    const from = entityMockUtils.getNumberedPortfolioInstance({ id: fromId, did });
    const to = entityMockUtils.getNumberedPortfolioInstance({ id: toId, did });

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The key "nfts" should be present in an NFT portfolio movement',
    });

    await expect(
      prepareMoveFunds.call(proc, {
        from,
        to,
        items,
      })
    ).rejects.toThrow(expectedError);
  });

  it('should throw if given an asset that does not exist', async () => {
    const fromId = new BigNumber(1);
    const toId = new BigNumber(2);
    const did = 'someDid';
    const assetId = '0x12341234123412341234123412341234';

    entityMockUtils.configureMocks({
      fungibleAssetOptions: { exists: false },
      nftCollectionOptions: { exists: false },
    });
    const items: PortfolioMovement[] = [
      {
        asset: assetId,
        amount: new BigNumber(100),
      },
    ];

    const from = entityMockUtils.getNumberedPortfolioInstance({ id: fromId, did });
    const to = entityMockUtils.getNumberedPortfolioInstance({ id: toId, did });

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    const expectedError = new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'No asset exists with asset ID: "12341234-1234-1234-1234-123412341234"',
    });

    await expect(
      prepareMoveFunds.call(proc, {
        from,
        to,
        items,
      })
    ).rejects.toThrow(expectedError);
  });

  it('should return a move portfolio funds transaction spec', async () => {
    const fromId = new BigNumber(1);
    const toId = new BigNumber(2);
    const did = 'someDid';
    const asset = entityMockUtils.getFungibleAssetInstance({
      assetId: '0x12341234123412341234123412341234',
    });
    entityMockUtils.configureMocks({
      nftCollectionOptions: { exists: false },
    });

    const items: FungiblePortfolioMovement[] = [
      {
        asset: asset.id,
        amount: new BigNumber(100),
      },
    ];

    entityMockUtils.configureMocks({
      numberedPortfolioOptions: {
        did,
        getAssetBalances: [
          {
            asset,
            total: new BigNumber(150),
            locked: new BigNumber(0),
            frozen: new BigNumber(0),
            free: new BigNumber(150),
          },
        ] as unknown as PortfolioBalance[],
        getCollections: [],
      },
      defaultPortfolioOptions: {
        did,
        getAssetBalances: [
          {
            asset,
            total: new BigNumber(150),
            locked: new BigNumber(0),
            frozen: new BigNumber(0),
            free: new BigNumber(150),
          },
        ] as unknown as PortfolioBalance[],
        getCollections: [],
      },
    });

    const from = entityMockUtils.getNumberedPortfolioInstance({ id: fromId, did });
    const to = entityMockUtils.getNumberedPortfolioInstance({ id: toId, did });

    let fromPortfolioId: { did: string; number?: BigNumber } = { did, number: fromId };
    let toPortfolioId: { did: string; number?: BigNumber } = { did, number: toId };

    when(portfolioLikeToPortfolioIdSpy).calledWith(from).mockReturnValue(fromPortfolioId);
    when(portfolioLikeToPortfolioIdSpy).calledWith(to).mockReturnValue(toPortfolioId);
    when(portfolioLikeToPortfolioIdSpy)
      .calledWith(expect.objectContaining({ owner: expect.objectContaining({ did }), id: toId }))
      .mockReturnValue(toPortfolioId);

    let rawFromMeshPortfolioId = dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId(did),
      kind: dsMockUtils.createMockPortfolioKind({
        User: dsMockUtils.createMockU64(fromId),
      }),
    });
    when(portfolioIdToMeshPortfolioIdSpy)
      .calledWith(fromPortfolioId, mockContext)
      .mockReturnValue(rawFromMeshPortfolioId);

    let rawToMeshPortfolioId = dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId(did),
      kind: dsMockUtils.createMockPortfolioKind({
        User: dsMockUtils.createMockU64(toId),
      }),
    });
    when(portfolioIdToMeshPortfolioIdSpy)
      .calledWith(toPortfolioId, mockContext)
      .mockReturnValue(rawToMeshPortfolioId);

    const rawMovePortfolioItem = dsMockUtils.createMockMovePortfolioItemAsFungible({
      assetId: dsMockUtils.createMockAssetId((items[0]!.asset as FungibleAsset).id),
      amount: dsMockUtils.createMockBalance(items[0]!.amount),
    });
    when(fungiblePortfolioMovementToMovePortfolioFundSpy)
      .calledWith(items[0]!, mockContext)
      .mockResolvedValue(rawMovePortfolioItem);

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    const transaction = dsMockUtils.createTxMock('portfolio', 'movePortfolioFunds');

    let result = await prepareMoveFunds.call(proc, {
      from,
      to: toId,
      items,
    });

    expect(result).toEqual({
      transaction,
      args: [rawFromMeshPortfolioId, rawToMeshPortfolioId, [rawMovePortfolioItem]],
      resolver: undefined,
    });

    toPortfolioId = { did };

    when(portfolioLikeToPortfolioIdSpy)
      .calledWith(
        expect.objectContaining({ owner: expect.objectContaining({ did }), id: undefined })
      )
      .mockReturnValue(toPortfolioId);

    rawToMeshPortfolioId = dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId(did),
      kind: dsMockUtils.createMockPortfolioKind('Default'),
    });
    when(portfolioIdToMeshPortfolioIdSpy)
      .calledWith(toPortfolioId, mockContext)
      .mockReturnValue(rawToMeshPortfolioId);

    result = await prepareMoveFunds.call(proc, {
      from,
      items,
    });

    expect(result).toEqual({
      transaction,
      args: [rawFromMeshPortfolioId, rawToMeshPortfolioId, [rawMovePortfolioItem]],
      resolver: undefined,
    });

    const defaultFrom = entityMockUtils.getDefaultPortfolioInstance({ did });

    fromPortfolioId = { did };
    toPortfolioId = { did, number: toId };

    when(portfolioLikeToPortfolioIdSpy).calledWith(defaultFrom).mockReturnValue(fromPortfolioId);
    when(portfolioLikeToPortfolioIdSpy).calledWith(to).mockReturnValue(toPortfolioId);

    rawFromMeshPortfolioId = dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId(did),
      kind: dsMockUtils.createMockPortfolioKind('Default'),
    });
    when(portfolioIdToMeshPortfolioIdSpy)
      .calledWith(fromPortfolioId, mockContext)
      .mockReturnValue(rawFromMeshPortfolioId);

    rawToMeshPortfolioId = dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId(did),
      kind: dsMockUtils.createMockPortfolioKind({
        User: dsMockUtils.createMockU64(toId),
      }),
    });
    when(portfolioIdToMeshPortfolioIdSpy)
      .calledWith(toPortfolioId, mockContext)
      .mockReturnValue(rawToMeshPortfolioId);

    result = await prepareMoveFunds.call(proc, {
      from: defaultFrom,
      to,
      items,
    });

    expect(result).toEqual({
      transaction,
      args: [rawFromMeshPortfolioId, rawToMeshPortfolioId, [rawMovePortfolioItem]],
      resolver: undefined,
    });

    expect(assertHoldersNotFrozenSpy).toHaveBeenCalledWith(
      [{ holder: defaultFrom, asset: asset.id }],
      mockContext
    );

    const frozenError = new Error('frozen');
    assertHoldersNotFrozenSpy.mockRejectedValue(frozenError);

    await expect(prepareMoveFunds.call(proc, { from: defaultFrom, to, items })).rejects.toThrow(
      frozenError
    );
  });

  it('should handle NFT movements', async () => {
    const fromId = new BigNumber(1);
    const toId = new BigNumber(2);
    const did = 'someDid';
    const assetId = '12341234-1234-1234-1234-123412341234';
    const context = dsMockUtils.getContextInstance();
    const asset = entityMockUtils.getNftCollectionInstance({
      assetId: '12341234-1234-1234-1234-123412341234',
    });
    const assetTwo = entityMockUtils.getNftCollectionInstance({
      assetId: '22341234-1234-1234-1234-123412341234',
    });

    entityMockUtils.configureMocks({
      nftCollectionOptions: { exists: true },
    });
    const nftOne = new Nft({ assetId, id: new BigNumber(1) }, context);
    const nftTwo = new Nft({ assetId: assetTwo.id, id: new BigNumber(2) }, context);

    const items: NonFungiblePortfolioMovement[] = [
      {
        asset: asset.id,
        nfts: [nftOne.id],
      },
      {
        asset: assetTwo,
        nfts: [nftTwo],
      },
    ];

    entityMockUtils.configureMocks({
      numberedPortfolioOptions: {
        did,
        getAssetBalances: [],
        getCollections: [
          { collection: asset, free: [nftOne], locked: [], frozen: [], total: new BigNumber(1) },
          { collection: assetTwo, free: [nftTwo], locked: [], frozen: [], total: new BigNumber(1) },
        ],
      },
      defaultPortfolioOptions: {
        did,
        getAssetBalances: [],
        getCollections: [],
      },
    });

    const from = entityMockUtils.getNumberedPortfolioInstance({ id: fromId, did });
    const to = entityMockUtils.getNumberedPortfolioInstance({ id: toId, did });

    const fromPortfolioId: { did: string; number?: BigNumber } = { did, number: fromId };
    const toPortfolioId: { did: string; number?: BigNumber } = { did, number: toId };

    when(portfolioLikeToPortfolioIdSpy).calledWith(from).mockReturnValue(fromPortfolioId);
    when(portfolioLikeToPortfolioIdSpy).calledWith(to).mockReturnValue(toPortfolioId);
    when(portfolioLikeToPortfolioIdSpy)
      .calledWith(expect.objectContaining({ owner: expect.objectContaining({ did }), id: toId }))
      .mockReturnValue(toPortfolioId);

    const rawFromMeshPortfolioId = dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId(did),
      kind: dsMockUtils.createMockPortfolioKind({
        User: dsMockUtils.createMockU64(fromId),
      }),
    });
    when(portfolioIdToMeshPortfolioIdSpy)
      .calledWith(fromPortfolioId, mockContext)
      .mockReturnValue(rawFromMeshPortfolioId);

    const rawToMeshPortfolioId = dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId(did),
      kind: dsMockUtils.createMockPortfolioKind({
        User: dsMockUtils.createMockU64(toId),
      }),
    });
    when(portfolioIdToMeshPortfolioIdSpy)
      .calledWith(toPortfolioId, mockContext)
      .mockReturnValue(rawToMeshPortfolioId);

    const rawMovePortfolioItem = 'mockItem' as unknown as PolymeshPrimitivesPortfolioFund;
    when(nftMovementToMovePortfolioFundSpy)
      .calledWith(items[0]!, mockContext)
      .mockResolvedValue(rawMovePortfolioItem);

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    const transaction = dsMockUtils.createTxMock('portfolio', 'movePortfolioFunds');

    const result = await prepareMoveFunds.call(proc, {
      from,
      to: toId,
      items,
    });

    expect(result).toEqual({
      transaction,
      args: [rawFromMeshPortfolioId, rawToMeshPortfolioId, [rawMovePortfolioItem]],
      resolver: undefined,
    });
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      const proc = procedureMockUtils.getInstance<Params, void>(mockContext);
      const boundFunc = getAuthorization.bind(proc);
      const fromId = new BigNumber(1);
      const toId = new BigNumber(10);
      const did = 'someDid';
      let from: DefaultPortfolio | NumberedPortfolio = entityMockUtils.getNumberedPortfolioInstance(
        { did, id: fromId }
      );
      const to = entityMockUtils.getNumberedPortfolioInstance({ did, id: toId });

      let args = {
        from,
      } as unknown as Params;

      let portfolioId: PortfolioId = { did, number: fromId };

      expect(boundFunc(args)).toEqual({
        roles: [{ type: RoleType.PortfolioCustodian, portfolioId }],
        permissions: {
          transactions: [TxTags.portfolio.MovePortfolioFunds],
          portfolios: [
            expect.objectContaining({ owner: expect.objectContaining({ did }), id: fromId }),
            expect.objectContaining({ owner: expect.objectContaining({ did }) }),
          ],
          assets: [],
        },
      });

      from = entityMockUtils.getDefaultPortfolioInstance({ did });

      args = {
        from,
        to: toId,
      } as unknown as Params;

      portfolioId = { did };

      expect(boundFunc(args)).toEqual({
        roles: [{ type: RoleType.PortfolioCustodian, portfolioId }],
        permissions: {
          transactions: [TxTags.portfolio.MovePortfolioFunds],
          portfolios: [
            expect.objectContaining({ owner: expect.objectContaining({ did }) }),
            expect.objectContaining({ owner: expect.objectContaining({ did }), id: toId }),
          ],
          assets: [],
        },
      });

      args = {
        from,
        to,
      } as unknown as Params;

      portfolioId = { did };

      expect(boundFunc(args)).toEqual({
        roles: [{ type: RoleType.PortfolioCustodian, portfolioId }],
        permissions: {
          transactions: [TxTags.portfolio.MovePortfolioFunds],
          portfolios: [
            expect.objectContaining({ owner: expect.objectContaining({ did }) }),
            expect.objectContaining({ owner: expect.objectContaining({ did }), id: toId }),
          ],
          assets: [],
        },
      });
    });
  });
});
