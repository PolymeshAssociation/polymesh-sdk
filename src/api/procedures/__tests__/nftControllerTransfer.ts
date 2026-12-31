import {
  PolymeshPrimitivesAssetAssetHolder,
  PolymeshPrimitivesAssetAssetHolderKind,
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesNftNfTs,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  Params,
  prepareNftControllerTransfer,
  prepareStorage,
  Storage,
} from '~/api/procedures/nftControllerTransfer';
import * as proceduresUtilsModule from '~/api/procedures/utils';
import { Context, DefaultPortfolio, Nft } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { Account, ErrorCode, NftCollection, PortfolioBalance, RoleType, TxTags } from '~/types';
import { uuidToHex } from '~/utils';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftCollectionModule('~/api/entities/Asset/NonFungible')
);
jest.mock(
  '~/api/entities/DefaultPortfolio',
  require('~/testUtils/mocks/entities').mockDefaultPortfolioModule(
    '~/api/entities/DefaultPortfolio'
  )
);

jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

describe('nftControllerTransfer procedure', () => {
  let mockContext: Mocked<Context>;
  let assetHolderLikeToAssetHolderIdSpy: jest.SpyInstance;
  let assetHolderIdToMeshAssetHolderSpy: jest.SpyInstance;
  let stringToAssetIdSpy: jest.SpyInstance<PolymeshPrimitivesAssetAssetId, [string, Context]>;
  let nftToMeshNftSpy: jest.SpyInstance;
  let assetHolderToAssetHolderKindSpy: jest.SpyInstance;
  let assetHolderLikeToAssetHolderSpy: jest.SpyInstance;
  let assetId: string;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let originDid: string;
  let signerDid: string;
  let signerAddress: string;
  let rawPortfolioAssetHolder: PolymeshPrimitivesAssetAssetHolder;
  let rawDestinationPortfolioKind: PolymeshPrimitivesAssetAssetHolderKind;
  let originPortfolio: DefaultPortfolio;
  let destinationPortfolio: DefaultPortfolio;
  let destinationAccount: Account;
  let collection: NftCollection;
  let rawNfts: PolymeshPrimitivesNftNfTs;
  let nfts: Nft[];

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    assetHolderLikeToAssetHolderIdSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToAssetHolderId'
    );
    assetHolderIdToMeshAssetHolderSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderIdToMeshAssetHolder'
    );
    assetHolderToAssetHolderKindSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderToAssetHolderKind'
    );
    nftToMeshNftSpy = jest.spyOn(utilsConversionModule, 'nftToMeshNft');
    assetId = '12341234-1234-1234-1234-123412341234';
    collection = entityMockUtils.getNftCollectionInstance({ assetId });
    stringToAssetIdSpy = jest.spyOn(utilsConversionModule, 'stringToAssetId');
    rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
    originDid = 'fakeDid';
    signerDid = 'signerDid';
    signerAddress = 'someAddress';
    assetHolderLikeToAssetHolderSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToAssetHolder'
    );
    rawPortfolioAssetHolder = dsMockUtils.createMockAssetHolder({
      Portfolio: dsMockUtils.createMockPortfolioId({
        did: dsMockUtils.createMockIdentityId(originDid),
        kind: dsMockUtils.createMockPortfolioKind('Default'),
      }),
    });
    rawDestinationPortfolioKind = dsMockUtils.createMockAssetHolderKind('DefaultPortfolio');

    nfts = [new Nft({ id: new BigNumber(1), assetId }, mockContext)];
    rawNfts = dsMockUtils.createMockNfts({
      assetId: rawAssetId,
      ids: nfts.map(nft => dsMockUtils.createMockU64(nft.id)),
    });
    originPortfolio = entityMockUtils.getDefaultPortfolioInstance({
      did: originDid,
      getCollections: [{ collection, free: nfts, locked: [], frozen: [], total: new BigNumber(1) }],
    });
    destinationPortfolio = entityMockUtils.getDefaultPortfolioInstance({ did: signerDid });
    destinationAccount = entityMockUtils.getAccountInstance({ address: signerAddress });
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    stringToAssetIdSpy.mockReturnValue(rawAssetId);

    originPortfolio = entityMockUtils.getDefaultPortfolioInstance({
      did: originDid,
      getCollections: [{ collection, free: nfts, locked: [], frozen: [], total: new BigNumber(1) }],
    });

    when(assetHolderLikeToAssetHolderIdSpy)
      .calledWith({ did: originDid }, mockContext)
      .mockReturnValue(originPortfolio);

    when(assetHolderLikeToAssetHolderIdSpy)
      .calledWith({ did: signerDid }, mockContext)
      .mockReturnValue(destinationPortfolio);

    when(assetHolderToAssetHolderKindSpy)
      .calledWith(destinationPortfolio, mockContext)
      .mockReturnValue(rawDestinationPortfolioKind);

    when(nftToMeshNftSpy)
      .calledWith(
        collection,
        nfts.map(({ id }) => id),
        mockContext
      )
      .mockReturnValue(rawNfts);

    assetHolderIdToMeshAssetHolderSpy.mockReturnValue(rawPortfolioAssetHolder);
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

  it('should throw if the origin and destination belong to the same Identity', async () => {
    const selfPortfolio = entityMockUtils.getDefaultPortfolioInstance({
      did: signerDid,
      getAssetBalances: [{ free: new BigNumber(90) }] as PortfolioBalance[],
    });
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      did: signerDid,
      actingAddress: signerAddress,
      destinationAssetHolder: destinationPortfolio,
      isDestinationCallers: true,
    });

    await expect(
      prepareNftControllerTransfer.call(proc, {
        collection,
        originPortfolio: selfPortfolio,
        nfts,
      })
    ).rejects.toThrow('The origin and destination must belong to different Identities');
  });

  it("should throw NotSupported for another Identity's Portfolio before Polymesh 8.1.1", () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      did: signerDid,
      actingAddress: signerAddress,
      destinationAssetHolder: entityMockUtils.getDefaultPortfolioInstance({ did: 'strangerDid' }),
      isDestinationCallers: false,
    });

    return expect(
      prepareNftControllerTransfer.call(proc, {
        collection,
        originPortfolio,
        nfts,
      })
    ).rejects.toThrow(expect.objectContaining({ code: ErrorCode.NotSupported }));
  });

  it("should use controllerTransferTo for another Identity's Portfolio", async () => {
    const strangerPortfolio = entityMockUtils.getDefaultPortfolioInstance({ did: 'strangerDid' });
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      did: signerDid,
      actingAddress: signerAddress,
      destinationAssetHolder: strangerPortfolio,
      isDestinationCallers: false,
    });

    assetHolderLikeToAssetHolderSpy.mockReturnValueOnce(originPortfolio);
    const assertDestinationAcceptedSpy = jest
      .spyOn(proceduresUtilsModule, 'assertControllerTransferDestinationAccepted')
      .mockResolvedValue();
    jest.spyOn(proceduresUtilsModule, 'assertAssetHolderExists').mockResolvedValue();

    const transaction = dsMockUtils.createTxMock('nft', 'controllerTransferTo');

    const result = await prepareNftControllerTransfer.call(proc, {
      collection,
      originPortfolio,
      nfts,
    });

    expect(assertDestinationAcceptedSpy).toHaveBeenCalledWith(
      strangerPortfolio,
      collection,
      { did: signerDid, address: signerAddress },
      mockContext
    );
    expect(result).toEqual({
      transaction,
      args: [rawNfts, rawPortfolioAssetHolder, rawPortfolioAssetHolder],
      resolver: undefined,
    });

    assertDestinationAcceptedSpy.mockRestore();
  });

  it('should take a frozen NFT, but not one that is locked as well', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      did: signerDid,
      actingAddress: signerAddress,
      destinationAssetHolder: destinationPortfolio,
      isDestinationCallers: true,
    });
    const transaction = dsMockUtils.createTxMock('nft', 'controllerTransfer');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const getCollectionsMock = originPortfolio.getCollections as any;
    const held = { collection, free: [], locked: [], frozen: nfts, total: new BigNumber(1) };
    const args = { collection, originPortfolio, nfts };

    assetHolderLikeToAssetHolderSpy
      .mockReturnValueOnce(originPortfolio)
      .mockReturnValueOnce(originPortfolio);

    getCollectionsMock.mockResolvedValue([held]);
    await expect(prepareNftControllerTransfer.call(proc, args)).resolves.toEqual(
      expect.objectContaining({ transaction })
    );

    getCollectionsMock.mockResolvedValue([{ ...held, locked: nfts }]);
    await expect(prepareNftControllerTransfer.call(proc, args)).rejects.toThrow(
      'The origin does not have all of the requested NFTs'
    );
  });

  it('should throw an error if the Portfolio does not have enough balance to transfer', () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      did: signerDid,
      actingAddress: signerAddress,
      destinationAssetHolder: destinationPortfolio,
      isDestinationCallers: true,
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (originPortfolio.getCollections as any).mockResolvedValue([]);

    return expect(
      prepareNftControllerTransfer.call(proc, {
        collection,
        originPortfolio,
        nfts,
      })
    ).rejects.toThrow('The origin does not have all of the requested NFTs');
  });

  it('should return an nft controller transfer transaction spec', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      did: signerDid,
      actingAddress: signerAddress,
      destinationAssetHolder: destinationPortfolio,
      isDestinationCallers: true,
    });

    assetHolderLikeToAssetHolderSpy.mockReturnValue(originPortfolio);

    const transaction = dsMockUtils.createTxMock('nft', 'controllerTransfer');

    const result = await prepareNftControllerTransfer.call(proc, {
      collection,
      originPortfolio,
      nfts,
    });

    expect(result).toEqual({
      transaction,
      args: [rawNfts, rawPortfolioAssetHolder, rawDestinationPortfolioKind],
      resolver: undefined,
    });
  });

  describe('with an Account origin', () => {
    const investorAddress = 'investorAccount';
    let rawInvestorHolder: PolymeshPrimitivesAssetAssetHolder;

    beforeEach(() => {
      rawInvestorHolder = dsMockUtils.createMockAssetHolder({
        Account: dsMockUtils.createMockAccountId(investorAddress),
      });
      when(assetHolderIdToMeshAssetHolderSpy)
        .calledWith(investorAddress, mockContext)
        .mockReturnValue(rawInvestorHolder);
    });

    it('should seize NFTs from the Account', async () => {
      // `getAssetHolderDid` reads the Identity of a fresh Account instance
      entityMockUtils.configureMocks({
        accountOptions: { getIdentity: entityMockUtils.getIdentityInstance({ did: originDid }) },
      });
      const investorAccount = entityMockUtils.getAccountInstance({
        address: investorAddress,
        getCollections: [
          { collection, free: nfts, locked: [], frozen: [], total: new BigNumber(1) },
        ],
      });
      assetHolderLikeToAssetHolderSpy.mockReturnValueOnce(investorAccount);
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        did: signerDid,
        actingAddress: signerAddress,
        destinationAssetHolder: destinationPortfolio,
        isDestinationCallers: true,
      });

      const transaction = dsMockUtils.createTxMock('nft', 'controllerTransfer');

      const result = await prepareNftControllerTransfer.call(proc, {
        collection,
        origin: investorAccount,
        nfts,
      });

      expect(investorAccount.getCollections).toHaveBeenCalledWith({ collections: [collection] });
      expect(result).toEqual({
        transaction,
        args: [rawNfts, rawInvestorHolder, rawDestinationPortfolioKind],
        resolver: undefined,
      });
    });

    it('should throw if the Account and the destination belong to the same Identity', () => {
      // `getAssetHolderDid` reads the Identity of a fresh Account instance
      entityMockUtils.configureMocks({
        accountOptions: { getIdentity: entityMockUtils.getIdentityInstance({ did: signerDid }) },
      });
      const ownAccount = entityMockUtils.getAccountInstance({
        address: investorAddress,
      });
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        did: signerDid,
        actingAddress: signerAddress,
        destinationAssetHolder: destinationPortfolio,
        isDestinationCallers: true,
      });

      return expect(
        prepareNftControllerTransfer.call(proc, { collection, origin: ownAccount, nfts })
      ).rejects.toThrow('The origin and destination must belong to different Identities');
    });
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      const portfolioId = { did: signerDid };

      let proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        did: 'oneDid',
        actingAddress: signerAddress,
        destinationAssetHolder: destinationPortfolio,
        isDestinationCallers: true,
      });
      let boundFunc = getAuthorization.bind(proc);

      const roles = [
        {
          type: RoleType.PortfolioCustodian,
          portfolioId,
        },
      ];

      expect(boundFunc({ collection, originPortfolio, nfts })).toEqual({
        roles,
        permissions: {
          transactions: [TxTags.nft.ControllerTransfer],
          assets: [collection],
          portfolios: [
            expect.objectContaining({ owner: expect.objectContaining({ did: portfolioId.did }) }),
          ],
        },
      });

      proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        did: 'oneDid',
        actingAddress: signerAddress,
        destinationAssetHolder: destinationAccount,
        isDestinationCallers: true,
      });
      boundFunc = getAuthorization.bind(proc);

      expect(
        boundFunc({ collection, originPortfolio, nfts, destination: destinationAccount })
      ).toEqual({
        permissions: {
          transactions: [TxTags.nft.ControllerTransfer],
          assets: [collection],
          portfolios: [],
        },
      });
    });

    it('should require only the Asset permission for a named destination', () => {
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        did: 'oneDid',
        actingAddress: signerAddress,
        destinationAssetHolder: destinationPortfolio,
        isDestinationCallers: false,
      });
      const boundFunc = getAuthorization.bind(proc);

      expect(boundFunc({ collection, originPortfolio, nfts })).toEqual({
        permissions: {
          transactions: [TxTags.nft.ControllerTransferTo],
          assets: [collection],
          portfolios: [],
        },
      });
    });
  });

  describe('prepareStorage', () => {
    it('should return the DID and destination asset holder details', async () => {
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(destinationPortfolio, mockContext)
        .mockReturnValue(destinationPortfolio);

      const boundFunc = prepareStorage.bind(proc);
      let result = await boundFunc({
        collection,
        originPortfolio,
        nfts,
        destination: destinationPortfolio,
      });

      expect(result.did).toBe('someDid');
      expect(result.destinationAssetHolder).toBe(destinationPortfolio);
      // the mock signing Identity is `someDid`, which does not own `signerDid`'s Portfolio
      expect(result.isDestinationCallers).toBe(false);

      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(destinationAccount, mockContext)
        .mockReturnValue(destinationAccount);

      result = await boundFunc({
        collection,
        originPortfolio,
        nfts,
        destination: destinationAccount,
      });

      expect(result.destinationAssetHolder).toBe(destinationAccount);
      // `someAddress` is not the mock acting Account
      expect(result.isDestinationCallers).toBe(false);
    });

    it('should return the default portfolio if destination is not provided', async () => {
      mockContext.getSigningIdentity.mockResolvedValue(
        entityMockUtils.getIdentityInstance({ did: signerDid })
      );
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);
      const result = await boundFunc({ collection, originPortfolio, nfts });

      expect(result.did).toBe('signerDid');
      expect(JSON.stringify(result.destinationAssetHolder)).toEqual(
        JSON.stringify(destinationPortfolio)
      );
      expect(result.isDestinationCallers).toBe(true);
    });
  });
});
