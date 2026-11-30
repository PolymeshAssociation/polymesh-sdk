import { u64 } from '@polkadot/types';
import { Balance } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesIdentityIdPortfolioId,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import * as settlementHistoryModule from '~/api/entities/common/settlementHistory';
import {
  Context,
  Entity,
  FungibleAsset,
  NumberedPortfolio,
  PolymeshTransaction,
  Portfolio,
} from '~/internal';
import { portfolioMovementsQuery } from '~/middleware/queries/portfolios';
import { settlementsQuery } from '~/middleware/queries/settlements';
import { LegTypeEnum } from '~/middleware/types';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import {
  FungibleLeg,
  InstructionStatusEnum,
  MoveFundsParams,
  SettlementDirectionEnum,
} from '~/types';
import { tuple } from '~/types/utils';
import { hexToUuid, uuidToHex } from '~/utils';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/Identity',
  require('~/testUtils/mocks/entities').mockIdentityModule('~/api/entities/Identity')
);
jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);
jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftCollectionModule('~/api/entities/Asset/NonFungible')
);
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
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

let exists: boolean;

// eslint-disable-next-line require-jsdoc
class NonAbstract extends Portfolio {
  // eslint-disable-next-line require-jsdoc
  public exists(): Promise<boolean> {
    return Promise.resolve(exists);
  }
}

describe('Portfolio class', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    procedureMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    exists = true;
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

  it('should extend Entity', () => {
    expect(Portfolio.prototype).toBeInstanceOf(Entity);
  });

  describe('constructor', () => {
    it('should assign Identity to instance', () => {
      const did = 'someDid';
      const portfolio = new NonAbstract({ did, id: new BigNumber(0) }, context);

      expect(portfolio.owner.did).toBe(did);
    });
  });

  describe('method: isUniqueIdentifiers', () => {
    it('should return true if the object conforms to the interface', () => {
      expect(Portfolio.isUniqueIdentifiers({ did: 'someDid', id: new BigNumber(1) })).toBe(true);
      expect(Portfolio.isUniqueIdentifiers({ did: 'someDid' })).toBe(true);
      expect(Portfolio.isUniqueIdentifiers({})).toBe(false);
      expect(Portfolio.isUniqueIdentifiers({ did: 'someDid', id: 3 })).toBe(false);
      expect(Portfolio.isUniqueIdentifiers({ did: 1 })).toBe(false);
    });
  });

  describe('method: isOwnedBy', () => {
    let did: string;

    beforeAll(() => {
      did = 'signingIdentity';
      dsMockUtils.configureMocks({ contextOptions: { did } });
    });

    it('should return whether the signing Identity is the Portfolio owner', async () => {
      let portfolio = new NonAbstract({ did, id: new BigNumber(0) }, context);

      let result = await portfolio.isOwnedBy();

      expect(result).toBe(true);

      portfolio = new NonAbstract({ did: 'notTheSigningIdentity', id: new BigNumber(0) }, context);
      const spy = jest.spyOn(portfolio.owner, 'isEqual').mockReturnValue(false);

      result = await portfolio.isOwnedBy({ identity: did });

      expect(result).toBe(false);
      spy.mockRestore();
    });
  });

  describe('method: isCustodiedBy', () => {
    let did: string;
    let id: BigNumber;

    beforeAll(() => {
      did = 'someDid';
      id = new BigNumber(1);
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the custodian of the portfolio', async () => {
      const portfolio = new NonAbstract({ did, id }, context);
      const custodianDid = 'custodianDid';
      const signingIdentityDid = 'signingIdentity';
      const identityIdToStringSpy = jest.spyOn(utilsConversionModule, 'identityIdToString');
      const portfolioCustodianMock = dsMockUtils.createQueryMock('portfolio', 'portfolioCustodian');

      portfolioCustodianMock.mockReturnValue(
        dsMockUtils.createMockOption(dsMockUtils.createMockIdentityId(custodianDid))
      );
      identityIdToStringSpy.mockReturnValue(custodianDid);

      const spy = jest
        .spyOn(portfolio, 'getCustodian')
        .mockResolvedValue(entityMockUtils.getIdentityInstance({ isEqual: false }));

      let result = await portfolio.isCustodiedBy();
      expect(result).toEqual(false);

      portfolioCustodianMock.mockReturnValue(
        dsMockUtils.createMockOption(dsMockUtils.createMockIdentityId(signingIdentityDid))
      );
      identityIdToStringSpy.mockReturnValue(signingIdentityDid);
      spy.mockResolvedValue(entityMockUtils.getIdentityInstance({ isEqual: true }));

      result = await portfolio.isCustodiedBy({
        identity: entityMockUtils.getIdentityInstance({ isEqual: true }),
      });
      expect(result).toEqual(true);
      spy.mockRestore();
    });
  });

  describe('method: getAssetBalances', () => {
    let did: string;
    let id: BigNumber;
    let assetId0: string;
    let assetId1: string;
    let assetId2: string;
    let total0: BigNumber;
    let total1: BigNumber;
    let locked0: BigNumber;
    let locked1: BigNumber;
    let locked2: BigNumber;
    let rawAssetId0: PolymeshPrimitivesAssetAssetId;
    let rawAssetId1: PolymeshPrimitivesAssetAssetId;
    let rawAssetId2: PolymeshPrimitivesAssetAssetId;
    let assetId3: string;
    let rawAssetId3: PolymeshPrimitivesAssetAssetId;
    let total3: BigNumber;
    let rawTotal3: Balance;
    let rawTotal0: Balance;
    let rawTotal1: Balance;
    let rawLocked0: Balance;
    let rawLocked1: Balance;
    let rawLocked2: Balance;
    let rawPortfolioId: PolymeshPrimitivesIdentityIdPortfolioId;
    let asFungibleAssetSpy: jest.SpyInstance;

    beforeAll(() => {
      asFungibleAssetSpy = jest.spyOn(utilsInternalModule, 'asFungibleAsset');
      did = 'someDid';
      id = new BigNumber(1);
      assetId0 = '0x11111111111181111111111111111111';
      assetId1 = '0x22222222222222222222222222222222';
      assetId2 = '0x33333333333333333333333333333333';
      total0 = new BigNumber(100);
      total1 = new BigNumber(200);
      locked0 = new BigNumber(50);
      locked1 = new BigNumber(25);
      locked2 = new BigNumber(0);
      rawAssetId0 = dsMockUtils.createMockAssetId(assetId0);
      rawAssetId1 = dsMockUtils.createMockAssetId(assetId1);
      rawAssetId2 = dsMockUtils.createMockAssetId(assetId2);
      assetId3 = '0x44444444444444444444444444444444';
      rawAssetId3 = dsMockUtils.createMockAssetId(assetId3);
      total3 = new BigNumber(300);
      rawTotal3 = dsMockUtils.createMockBalance(total3.shiftedBy(6));
      rawTotal0 = dsMockUtils.createMockBalance(total0.shiftedBy(6));
      rawTotal1 = dsMockUtils.createMockBalance(total1.shiftedBy(6));
      rawLocked0 = dsMockUtils.createMockBalance(locked0.shiftedBy(6));
      rawLocked1 = dsMockUtils.createMockBalance(locked1.shiftedBy(6));
      rawLocked2 = dsMockUtils.createMockBalance(locked2.shiftedBy(6));
      rawPortfolioId = dsMockUtils.createMockPortfolioId({
        did: dsMockUtils.createMockIdentityId(did),
        kind: dsMockUtils.createMockPortfolioKind({
          User: dsMockUtils.createMockU64(id),
        }),
      });
      jest.spyOn(utilsConversionModule, 'portfolioIdToMeshPortfolioId').mockImplementation();
      dsMockUtils.configureMocks({ contextOptions: { did } });
    });

    beforeEach(() => {
      dsMockUtils.createQueryMock('portfolio', 'portfolioAssetBalances', {
        entries: [
          tuple([rawPortfolioId, rawAssetId0], rawTotal0),
          tuple([rawPortfolioId, rawAssetId1], rawTotal1),
          // held, but never locked, so it has no entry in the locked map at all
          tuple([rawPortfolioId, rawAssetId3], rawTotal3),
        ],
      });
      dsMockUtils.createQueryMock('portfolio', 'portfolioLockedAssets', {
        entries: [
          tuple([rawPortfolioId, rawAssetId0], rawLocked0),
          tuple([rawPortfolioId, rawAssetId1], rawLocked1),
          tuple([rawPortfolioId, rawAssetId2], rawLocked2),
        ],
      });
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it("should return all of the portfolio's assets and their balances", async () => {
      const portfolio = new NonAbstract({ did, id }, context);

      const result = await portfolio.getAssetBalances();

      expect(result[0]!.asset.id).toBe(hexToUuid(assetId0));
      expect(result[0]!.total).toEqual(total0);
      expect(result[0]!.locked).toEqual(locked0);
      expect(result[0]!.free).toEqual(total0.minus(locked0));
      expect(result[1]!.asset.id).toBe(hexToUuid(assetId1));
      expect(result[1]!.total).toEqual(total1);
      expect(result[1]!.locked).toEqual(locked1);
      expect(result[1]!.frozen).toEqual(new BigNumber(0));
      expect(result[1]!.free).toEqual(total1.minus(locked1));
      expect(result[2]!.asset.id).toBe(hexToUuid(assetId3));
      expect(result[2]!.locked).toEqual(new BigNumber(0));
      expect(result[2]!.free).toEqual(total3);
    });

    it('should subtract frozen tokens from the free balance, never going below zero', async () => {
      const portfolio = new NonAbstract({ did, id }, context);

      dsMockUtils.createQueryMock('portfolio', 'portfolioFrozenAssets', {
        entries: [
          tuple(
            [rawPortfolioId, rawAssetId0],
            dsMockUtils.createMockBalance(new BigNumber(80).shiftedBy(6))
          ),
          tuple(
            [rawPortfolioId, rawAssetId1],
            dsMockUtils.createMockBalance(new BigNumber(15).shiftedBy(6))
          ),
        ],
      });

      const result = await portfolio.getAssetBalances();

      // 100 total, 50 locked, 80 frozen: the frozen amount can exceed what is available
      expect(result[0]!.frozen).toEqual(new BigNumber(80));
      expect(result[0]!.free).toEqual(new BigNumber(0));
      // 200 total, 25 locked, 15 frozen
      expect(result[1]!.frozen).toEqual(new BigNumber(15));
      expect(result[1]!.free).toEqual(new BigNumber(160));
    });

    it('should subtract frozen tokens from the free balance of requested assets', async () => {
      const portfolio = new NonAbstract({ did, id }, context);

      when(asFungibleAssetSpy)
        .calledWith(hexToUuid(assetId0), context)
        .mockResolvedValue(
          entityMockUtils.getFungibleAssetInstance({ assetId: hexToUuid(assetId0) })
        );

      dsMockUtils.createQueryMock('portfolio', 'portfolioAssetBalances', { multi: [rawTotal0] });
      dsMockUtils.createQueryMock('portfolio', 'portfolioLockedAssets', { multi: [rawLocked0] });
      const frozenMock = dsMockUtils.createQueryMock('portfolio', 'portfolioFrozenAssets', {
        multi: [dsMockUtils.createMockBalance(new BigNumber(20).shiftedBy(6))],
      });

      const [balance] = await portfolio.getAssetBalances({ assets: [hexToUuid(assetId0)] });

      expect(frozenMock.entries).not.toHaveBeenCalled();
      expect(balance!.frozen).toEqual(new BigNumber(20));
      expect(balance!.free).toEqual(new BigNumber(30));
    });

    it('should look up only the requested assets, without scanning the whole portfolio', async () => {
      const portfolio = new NonAbstract({ did, id }, context);

      const otherAssetId = hexToUuid('0x99999999999999999999999999999999');
      const rawZero = dsMockUtils.createMockBalance(new BigNumber(0));

      when(asFungibleAssetSpy)
        .calledWith(hexToUuid(assetId0), context)
        .mockResolvedValue(
          entityMockUtils.getFungibleAssetInstance({ assetId: hexToUuid(assetId0) })
        );

      when(asFungibleAssetSpy)
        .calledWith(otherAssetId, context)
        .mockResolvedValue(entityMockUtils.getFungibleAssetInstance({ assetId: otherAssetId }));

      const totalsMock = dsMockUtils.createQueryMock('portfolio', 'portfolioAssetBalances', {
        multi: [rawTotal0, rawZero],
      });
      const lockedMock = dsMockUtils.createQueryMock('portfolio', 'portfolioLockedAssets', {
        multi: [rawLocked0, rawZero],
      });

      const result = await portfolio.getAssetBalances({
        assets: [hexToUuid(assetId0), new FungibleAsset({ assetId: otherAssetId }, context)],
      });

      expect(totalsMock.multi).toHaveBeenCalledTimes(1);
      expect(lockedMock.multi).toHaveBeenCalledTimes(1);
      expect(totalsMock.entries).not.toHaveBeenCalled();
      expect(lockedMock.entries).not.toHaveBeenCalled();

      expect(result).toHaveLength(2);
      expect(result[0]!.asset.id).toBe(hexToUuid(assetId0));
      expect(result[0]!.total).toEqual(total0);
      expect(result[0]!.locked).toEqual(locked0);
      expect(result[0]!.free).toEqual(total0.minus(locked0));
      expect(result[1]!.asset.id).toBe(otherAssetId);
      expect(result[1]!.total).toEqual(new BigNumber(0));
      expect(result[1]!.locked).toEqual(new BigNumber(0));
      expect(result[1]!.free).toEqual(new BigNumber(0));
    });

    it('should filter by the ticker when the Asset ID is empty', async () => {
      const getSettlementHistorySpy = jest
        .spyOn(settlementHistoryModule, 'getSettlementHistory')
        .mockResolvedValue({ data: [], next: null });
      const getAssetIdForMiddlewareSpy = jest
        .spyOn(utilsInternalModule, 'getAssetIdForMiddleware')
        .mockResolvedValue('0x1234');
      exists = true;

      const portfolio = new NonAbstract({ did, id }, context);
      await portfolio.getTransactionHistory({ assetId: '', ticker: 'SOME_TICKER' });

      expect(getAssetIdForMiddlewareSpy).toHaveBeenCalledWith('SOME_TICKER', context);
      expect(
        getSettlementHistorySpy.mock.calls[0]![1].instructions(new BigNumber(100), new BigNumber(0))
      ).toEqual(
        settlementsQuery(
          { identityId: did, portfolioId: id, assetId: '0x1234' },
          new BigNumber(100),
          new BigNumber(0)
        )
      );

      getSettlementHistorySpy.mockRestore();
      getAssetIdForMiddlewareSpy.mockRestore();
    });

    it('should throw an error if the portfolio does not exist', () => {
      const portfolio = new NonAbstract({ did, id }, context);
      exists = false;

      return expect(portfolio.getAssetBalances()).rejects.toThrow(
        "The Portfolio doesn't exist or was removed by its owner"
      );
    });

    it('should throw an error if the portfolio does not exist and assets were requested', async () => {
      const portfolio = new NonAbstract({ did, id }, context);
      exists = false;

      when(asFungibleAssetSpy)
        .calledWith(hexToUuid(assetId0), context)
        .mockResolvedValue(
          entityMockUtils.getFungibleAssetInstance({ assetId: hexToUuid(assetId0) })
        );

      dsMockUtils.createQueryMock('portfolio', 'portfolioAssetBalances', { multi: [rawTotal0] });
      dsMockUtils.createQueryMock('portfolio', 'portfolioLockedAssets', { multi: [rawLocked0] });

      await expect(portfolio.getAssetBalances({ assets: [hexToUuid(assetId0)] })).rejects.toThrow(
        "The Portfolio doesn't exist or was removed by its owner"
      );
    });
  });

  describe('method: getCollections', () => {
    let portfolioId: BigNumber;
    let did: string;
    let nftId: BigNumber;
    let secondNftId: BigNumber;
    let lockedNftId: BigNumber;
    let heldOnlyNftId: BigNumber;
    let lockedOnlyNftId: BigNumber;
    let assetId: string;
    let heldOnlyAssetId: string;
    let lockedOnlyAssetId: string;
    let rawAssetId: PolymeshPrimitivesAssetAssetId;
    let rawHeldOnlyAssetId: PolymeshPrimitivesAssetAssetId;
    let rawLockedOnlyAssetId: PolymeshPrimitivesAssetAssetId;
    let rawNftId: u64;
    let rawSecondId: u64;
    let rawLockedId: u64;
    let rawHeldOnlyId: u64;
    let rawLockedOnlyId: u64;
    let rawPortfolioId: PolymeshPrimitivesIdentityIdPortfolioId;
    const rawTrue = dsMockUtils.createMockBool(true);

    beforeAll(() => {
      did = 'someDid';
      portfolioId = new BigNumber(1);
      nftId = new BigNumber(11);
      secondNftId = new BigNumber(12);
      lockedNftId = new BigNumber(13);
      heldOnlyNftId = new BigNumber(20);
      lockedOnlyNftId = new BigNumber(30);
      assetId = '0x12341234123412341234123412341234';
      heldOnlyAssetId = '0x66666666666666666666666666666666';
      lockedOnlyAssetId = '0x77777777777777777777777777777777';
      rawAssetId = dsMockUtils.createMockAssetId(assetId);
      rawHeldOnlyAssetId = dsMockUtils.createMockAssetId(heldOnlyAssetId);
      rawLockedOnlyAssetId = dsMockUtils.createMockAssetId(lockedOnlyAssetId);
      rawNftId = dsMockUtils.createMockU64(nftId);
      rawSecondId = dsMockUtils.createMockU64(secondNftId);
      rawLockedId = dsMockUtils.createMockU64(lockedNftId);
      rawHeldOnlyId = dsMockUtils.createMockU64(heldOnlyNftId);
      rawLockedOnlyId = dsMockUtils.createMockU64(lockedOnlyNftId);
      rawPortfolioId = dsMockUtils.createMockPortfolioId({
        did: dsMockUtils.createMockIdentityId(did),
        kind: dsMockUtils.createMockPortfolioKind({
          User: dsMockUtils.createMockU64(portfolioId),
        }),
      });
      jest.spyOn(utilsConversionModule, 'portfolioIdToMeshPortfolioId').mockImplementation();
    });

    beforeEach(() => {
      dsMockUtils.configureMocks({ contextOptions: { did } });
      dsMockUtils.createQueryMock('portfolio', 'portfolioNFT', {
        entries: [
          tuple([rawPortfolioId, rawAssetId, rawNftId], rawTrue),
          tuple([rawPortfolioId, rawAssetId, rawSecondId], rawTrue),
          tuple([rawPortfolioId, rawAssetId, rawLockedId], rawTrue),
          tuple([rawPortfolioId, rawHeldOnlyAssetId, rawHeldOnlyId], rawTrue),
          tuple([rawPortfolioId, rawLockedOnlyAssetId, rawLockedOnlyId], rawTrue),
        ],
      });
      dsMockUtils.createQueryMock('portfolio', 'portfolioLockedNFT', {
        entries: [
          tuple([rawPortfolioId, [rawAssetId, rawLockedId]], rawTrue),
          tuple([rawPortfolioId, [rawLockedOnlyAssetId, rawLockedOnlyId]], rawTrue),
        ],
      });
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it("should return all of the portfolio's NFTs when no args are given", async () => {
      const portfolio = new NonAbstract({ did, id: portfolioId }, context);

      const result = await portfolio.getCollections();

      expect(result).toEqual(
        expect.arrayContaining([
          {
            collection: expect.objectContaining({ id: hexToUuid(assetId) }),
            free: expect.arrayContaining([
              expect.objectContaining({ id: nftId }),
              expect.objectContaining({ id: secondNftId }),
            ]),
            locked: expect.arrayContaining([expect.objectContaining({ id: lockedNftId })]),
            total: new BigNumber(3),
          },
          expect.objectContaining({
            collection: expect.objectContaining({ id: hexToUuid(heldOnlyAssetId) }),
            free: expect.arrayContaining([expect.objectContaining({ id: heldOnlyNftId })]),
            locked: [],
            total: new BigNumber(1),
          }),
          expect.objectContaining({
            collection: expect.objectContaining({ id: hexToUuid(lockedOnlyAssetId) }),
            free: [],
            locked: expect.arrayContaining([expect.objectContaining({ id: lockedOnlyNftId })]),
            total: new BigNumber(1),
          }),
        ])
      );
    });

    it('should read only the requested collections, without scanning the whole portfolio', async () => {
      const portfolio = new NonAbstract({ did, id: portfolioId }, context);

      jest.spyOn(utilsInternalModule, 'asAssetId').mockResolvedValue(hexToUuid(assetId));

      const rawFalse = dsMockUtils.createMockBool(false);

      const heldMock = dsMockUtils.createQueryMock('portfolio', 'portfolioNFT', {
        entries: [
          tuple([rawPortfolioId, rawAssetId, rawNftId], rawTrue),
          tuple([rawPortfolioId, rawAssetId, rawSecondId], rawTrue),
          tuple([rawPortfolioId, rawAssetId, rawLockedId], rawTrue),
        ],
      });

      const lockedMock = dsMockUtils.createQueryMock('portfolio', 'portfolioLockedNFT', {
        multi: [rawFalse, rawFalse, rawTrue],
      });

      const result = await portfolio.getCollections({ collections: [hexToUuid(assetId)] });

      // the held map is prefixed by collection, and only the NFTs found are checked for locks
      expect(heldMock.entries).toHaveBeenCalledTimes(1);
      expect(lockedMock.multi).toHaveBeenCalledTimes(1);
      expect(lockedMock.entries).not.toHaveBeenCalled();

      expect(result).toHaveLength(1);

      expect(result).toEqual(
        expect.arrayContaining([
          {
            collection: expect.objectContaining({ id: hexToUuid(assetId) }),
            free: expect.arrayContaining([
              expect.objectContaining({ id: nftId }),
              expect.objectContaining({ id: secondNftId }),
            ]),
            locked: expect.arrayContaining([expect.objectContaining({ id: lockedNftId })]),
            total: new BigNumber(3),
          },
        ])
      );
    });

    it('should not query locked NFTs when the requested collections hold none', async () => {
      const portfolio = new NonAbstract({ did, id: portfolioId }, context);

      jest.spyOn(utilsInternalModule, 'asAssetId').mockResolvedValue(hexToUuid(assetId));

      dsMockUtils.createQueryMock('portfolio', 'portfolioNFT', { entries: [] });
      const lockedMock = dsMockUtils.createQueryMock('portfolio', 'portfolioLockedNFT');

      const result = await portfolio.getCollections({ collections: [hexToUuid(assetId)] });

      expect(result).toEqual([]);
      expect(lockedMock.multi).not.toHaveBeenCalled();
    });

    it('should return a collection once even if it is asked for twice', async () => {
      const portfolio = new NonAbstract({ did, id: portfolioId }, context);

      jest.spyOn(utilsInternalModule, 'asAssetId').mockResolvedValue(hexToUuid(assetId));

      dsMockUtils.createQueryMock('portfolio', 'portfolioNFT', {
        entries: [tuple([rawPortfolioId, rawAssetId, rawNftId], rawTrue)],
      });
      dsMockUtils.createQueryMock('portfolio', 'portfolioLockedNFT', {
        multi: [dsMockUtils.createMockBool(false)],
      });

      const result = await portfolio.getCollections({
        collections: [hexToUuid(assetId), hexToUuid(assetId)],
      });

      expect(result).toHaveLength(1);
    });

    it('should throw an error if the portfolio does not exist', () => {
      const portfolio = new NonAbstract({ did, id: portfolioId }, context);
      exists = false;

      return expect(portfolio.getCollections()).rejects.toThrow(
        "The Portfolio doesn't exist or was removed by its owner"
      );
    });

    it('should throw an error if the portfolio does not exist and collections were requested', async () => {
      const portfolio = new NonAbstract({ did, id: portfolioId }, context);
      exists = false;

      jest.spyOn(utilsInternalModule, 'asAssetId').mockResolvedValue(hexToUuid(assetId));

      dsMockUtils.createQueryMock('portfolio', 'portfolioNFT', {
        entries: [tuple([rawPortfolioId, rawAssetId, rawNftId], rawTrue)],
      });

      await expect(portfolio.getCollections({ collections: [hexToUuid(assetId)] })).rejects.toThrow(
        "The Portfolio doesn't exist or was removed by its owner"
      );
    });
  });

  describe('method: getCustodian', () => {
    let did: string;
    let id: BigNumber;

    beforeAll(() => {
      did = 'someDid';
      id = new BigNumber(1);
      jest.spyOn(utilsConversionModule, 'portfolioIdToMeshPortfolioId').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the custodian of the portfolio', async () => {
      const custodianDid = 'custodianDid';
      const identityIdToStringSpy = jest.spyOn(utilsConversionModule, 'identityIdToString');

      dsMockUtils
        .createQueryMock('portfolio', 'portfolioCustodian')
        .mockReturnValue(
          dsMockUtils.createMockOption(dsMockUtils.createMockIdentityId(custodianDid))
        );

      identityIdToStringSpy.mockReturnValue(custodianDid);

      const portfolio = new NonAbstract({ did, id }, context);

      let result = await portfolio.getCustodian();
      expect(result.did).toEqual(custodianDid);

      dsMockUtils.createQueryMock('portfolio', 'portfolioCustodian').mockReturnValue({});

      identityIdToStringSpy.mockReturnValue(did);

      result = await portfolio.getCustodian();
      expect(result.did).toEqual(did);
    });

    it('should throw an error if the portfolio does not exist', () => {
      const portfolio = new NonAbstract({ did, id }, context);
      exists = false;
      dsMockUtils.createQueryMock('portfolio', 'portfolioCustodian');

      return expect(portfolio.getCustodian()).rejects.toThrow(
        "The Portfolio doesn't exist or was removed by its owner"
      );
    });
  });

  describe('method: isAssetPreApproved', () => {
    let did: string;
    let id: BigNumber;

    beforeAll(() => {
      did = 'someDid';
      id = new BigNumber(1);
      jest.spyOn(utilsConversionModule, 'portfolioIdToMeshPortfolioId').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return whether the asset is pre-approved or not', async () => {
      const assetId = '12341234-1234-1234-1234-123412341234';
      const asset = entityMockUtils.getBaseAssetInstance({ assetId });
      const rawAssetId = dsMockUtils.createMockAssetId(assetId);

      jest.spyOn(utilsInternalModule, 'asBaseAsset').mockResolvedValue(asset);
      const assetToMeshAssetIdSpy = jest.spyOn(utilsConversionModule, 'assetToMeshAssetId');
      when(assetToMeshAssetIdSpy)
        .calledWith(expect.objectContaining({ id: assetId }), context)
        .mockReturnValue(rawAssetId);

      dsMockUtils
        .createQueryMock('portfolio', 'preApprovedPortfolios')
        .mockResolvedValue(dsMockUtils.createMockBool(true));

      const portfolio = new NonAbstract({ did, id }, context);

      const result = await portfolio.isAssetPreApproved(assetId);

      expect(result).toBe(true);
    });
  });

  describe('method: preApprovedAssets', () => {
    let did: string;
    let id: BigNumber;

    beforeAll(() => {
      did = 'someDid';
      id = new BigNumber(1);
      jest.spyOn(utilsConversionModule, 'portfolioIdToMeshPortfolioId').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the list of pre-approved assets for the portfolio', async () => {
      const assetId = '12341234-1234-1234-1234-123412341234';
      const rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
      const rawPortfolioId = dsMockUtils.createMockPortfolioId({
        did: dsMockUtils.createMockIdentityId(did),
        kind: dsMockUtils.createMockPortfolioKind({
          User: dsMockUtils.createMockU64(id),
        }),
      });

      dsMockUtils.createQueryMock('portfolio', 'preApprovedPortfolios', {
        entries: [tuple([rawPortfolioId, rawAssetId], dsMockUtils.createMockBool(true))],
      });

      const portfolio = new NonAbstract({ did, id }, context);

      const result = await portfolio.preApprovedAssets();

      expect(result).toEqual({
        data: [expect.objectContaining({ id: assetId })],
        next: null,
      });
    });
  });

  describe('method: moveFunds', () => {
    it('should prepare the procedure and return the resulting transaction', async () => {
      const args: MoveFundsParams = {
        to: new NumberedPortfolio({ id: new BigNumber(1), did: 'someDid' }, context),
        items: [{ asset: 'someAsset', amount: new BigNumber(100) }],
      };
      const portfolio = new NonAbstract({ did: 'someDid', id: new BigNumber(0) }, context);
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { ...args, from: portfolio }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await portfolio.moveFunds(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: quitCustody', () => {
    it('should prepare the procedure and return the resulting transaction', async () => {
      const portfolio = new NonAbstract({ did: 'someDid', id: new BigNumber(0) }, context);
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { portfolio }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await portfolio.quitCustody();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: preApproveAsset', () => {
    it('should prepare the procedure and return the resulting transaction', async () => {
      const portfolio = new NonAbstract({ did: 'someDid', id: new BigNumber(0) }, context);
      const asset = entityMockUtils.getBaseAssetInstance({ assetId: 'SOME_ASSET' });
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith(
          { args: { asset, portfolio, preApprove: true }, transformer: undefined },
          context,
          {}
        )
        .mockResolvedValue(expectedTransaction);

      const tx = await portfolio.preApproveAsset({ asset });

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: removeAssetPreApproval', () => {
    it('should prepare the procedure and return the resulting transaction', async () => {
      const portfolio = new NonAbstract({ did: 'someDid', id: new BigNumber(0) }, context);
      const asset = entityMockUtils.getBaseAssetInstance({ assetId: 'SOME_ASSET' });
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith(
          { args: { asset, portfolio, preApprove: false }, transformer: undefined },
          context,
          {}
        )
        .mockResolvedValue(expectedTransaction);

      const tx = await portfolio.removeAssetPreApproval({ asset });

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: getTransactionHistory', () => {
    let did: string;
    let id: BigNumber;

    const account = 'someAccount';

    const blockNumber1 = new BigNumber(1);
    const blockNumber2 = new BigNumber(2);

    const blockHash1 = 'someHash';
    const blockHash2 = 'otherHash';

    const assetId1 = '0x1111';
    const ticker1 = 'TICKER_1';
    const assetId2 = '0x2222';
    const ticker2 = 'TICKER_2';

    const amount1 = new BigNumber(1000);
    const amount2 = new BigNumber(2000);

    const portfolioDid1 = 'portfolioDid1';
    const portfolioNumber1 = '0';

    const portfolioDid2 = 'someDid';
    const portfolioNumber2 = '1';

    const portfolioId2 = new BigNumber(portfolioNumber2);

    beforeAll(() => {
      did = 'someDid';
      id = new BigNumber(1);
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return a list of transactions', async () => {
      let portfolio = new NonAbstract({ id, did }, context);

      const getAssetIdFromMiddlewareSpy = jest.spyOn(
        utilsInternalModule,
        'getAssetIdFromMiddleware'
      );
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId1).mockReturnValue(assetId1);
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId2).mockReturnValue(assetId2);

      const legs1 = [
        {
          legType: LegTypeEnum.Fungible,
          assetId: assetId1,
          ticker: ticker1,
          amount: amount1,
          direction: SettlementDirectionEnum.Incoming,
          addresses: ['5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'],
          fromPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
          fromId: portfolioDid1,
          toPortfolioId: `${portfolioDid2}/${portfolioNumber2}`,
          toId: portfolioDid2,
        },
      ];
      const legs2 = [
        {
          legType: LegTypeEnum.Fungible,
          assetId: assetId2,
          ticker: ticker2,
          amount: amount2,
          direction: SettlementDirectionEnum.Outgoing,
          addresses: ['5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'],
          toPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
          toId: portfolioDid1,
          fromPortfolioId: `${portfolioDid2}/${portfolioNumber2}`,
          fromId: portfolioDid2,
        },
      ];

      const settlementsResponse = {
        nodes: [
          {
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: blockNumber1.toNumber(),
                hash: blockHash1,
              },
            },
            id: '1',
            status: InstructionStatusEnum.Executed,
            legs: { nodes: legs1, totalCount: legs1.length },
          },
          {
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: blockNumber2.toNumber(),
                hash: blockHash2,
              },
            },
            id: '2',
            status: InstructionStatusEnum.Executed,
            legs: { nodes: legs2, totalCount: legs2.length },
          },
        ],
        totalCount: 2,
      };

      const middlewareAssetId = '0x12341234123412341234123412341234';

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: settlementsQuery(
            {
              identityId: did,
              portfolioId: id,
              address: account,
              assetId: middlewareAssetId,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            instructions: settlementsResponse,
          },
        },
        {
          query: portfolioMovementsQuery(
            {
              identityId: did,
              portfolioId: id,
              address: account,
              assetId: middlewareAssetId,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            assetTransactions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
      ]);

      const getAssetIdForMiddlewareSpy = jest.spyOn(utilsInternalModule, 'getAssetIdForMiddleware');
      when(getAssetIdForMiddlewareSpy)
        .calledWith(middlewareAssetId, context)
        .mockResolvedValue(middlewareAssetId);

      let result = await portfolio.getTransactionHistory({
        account,
        assetId: middlewareAssetId,
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[1]!.blockNumber).toEqual(blockNumber2);
      expect(result.data[0]!.blockHash).toBe(blockHash1);
      expect(result.data[1]!.blockHash).toBe(blockHash2);
      expect((result.data[0]!.legs[0] as FungibleLeg).asset.id).toBe(assetId1);
      expect((result.data[1]!.legs[0] as FungibleLeg).asset.id).toBe(assetId2);
      expect((result.data[0]!.legs[0] as FungibleLeg).amount).toEqual(amount1.div(Math.pow(10, 6)));
      expect((result.data[1]!.legs[0] as FungibleLeg).amount).toEqual(amount2.div(Math.pow(10, 6)));
      expect(((result.data[0]!.legs[0] as FungibleLeg).from as Portfolio).owner.did).toBe(
        portfolioDid1
      );
      expect(((result.data[0]!.legs[0] as FungibleLeg).to as Portfolio).owner.did).toBe(
        portfolioDid2
      );
      expect((result.data[0]!.legs[0]!.to as NumberedPortfolio).id).toEqual(portfolioId2);
      expect(((result.data[1]!.legs[0] as FungibleLeg).from as Portfolio).owner.did).toBe(
        portfolioDid2
      );
      expect((result.data[1]!.legs[0]!.from as NumberedPortfolio).id).toEqual(portfolioId2);
      expect(((result.data[1]!.legs[0] as FungibleLeg).to as Portfolio).owner.did).toEqual(
        portfolioDid1
      );

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: settlementsQuery(
            {
              identityId: did,
              assetId: middlewareAssetId,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            instructions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
        {
          query: portfolioMovementsQuery(
            {
              identityId: did,
              assetId: middlewareAssetId,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            assetTransactions: {
              nodes: [
                {
                  createdEvent: {
                    eventIdx: 0,
                    block: {
                      blockId: blockNumber1.toNumber(),
                      hash: 'someHash',
                    },
                  },
                  assetId: assetId2,
                  amount: amount2,
                  address: '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY',
                  fromPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
                  toPortfolioId: `${portfolioDid1}/${portfolioNumber2}`,
                },
              ],
              totalCount: 1,
            },
          },
        },
      ]);

      when(getAssetIdForMiddlewareSpy)
        .calledWith('SOME_TICKER', context)
        .mockResolvedValue('0x12341234123412341234123412341234');

      portfolio = new NonAbstract({ did, id: new BigNumber(0) }, context);
      result = await portfolio.getTransactionHistory({
        ticker: 'SOME_TICKER',
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[0]!.blockHash).toBe(blockHash1);
      expect((result.data[0]!.legs[0] as FungibleLeg).asset.id).toBe(assetId2);
      expect((result.data[0]!.legs[0] as FungibleLeg).amount).toEqual(amount2.div(Math.pow(10, 6)));
      expect(((result.data[0]!.legs[0] as FungibleLeg).from as Portfolio).owner.did).toBe(
        portfolioDid1
      );
      expect(((result.data[0]!.legs[0] as FungibleLeg).to as Portfolio).owner.did).toBe(
        portfolioDid1
      );
      expect((result.data[0]!.legs[0]!.to as NumberedPortfolio).id).toEqual(portfolioId2);
    });

    it('should return a list of transactions when portfolioId is not provided', async () => {
      let portfolio = new NonAbstract({ did }, context);

      const getAssetIdFromMiddlewareSpy = jest.spyOn(
        utilsInternalModule,
        'getAssetIdFromMiddleware'
      );
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId1).mockReturnValue(assetId1);
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId2).mockReturnValue(assetId2);

      const legs1 = [
        {
          legType: LegTypeEnum.Fungible,
          assetId: assetId1,
          ticker: ticker1,
          amount: amount1,
          direction: SettlementDirectionEnum.Incoming,
          addresses: ['5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'],
          fromPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
          fromId: portfolioDid1,
          toPortfolioId: `${portfolioDid2}/${portfolioNumber2}`,
          toId: portfolioDid2,
        },
      ];
      const legs2 = [
        {
          legType: LegTypeEnum.Fungible,
          assetId: assetId2,
          ticker: ticker2,
          amount: amount2,
          direction: SettlementDirectionEnum.Outgoing,
          addresses: ['5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'],
          toPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
          toId: portfolioDid1,
          fromPortfolioId: `${portfolioDid2}/${portfolioNumber2}`,
          fromId: portfolioDid2,
        },
      ];

      const settlementsResponse = {
        nodes: [
          {
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: blockNumber1.toNumber(),
                hash: blockHash1,
              },
            },
            id: '1',
            status: InstructionStatusEnum.Executed,
            legs: { nodes: legs1, totalCount: legs1.length },
          },
          {
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: blockNumber2.toNumber(),
                hash: blockHash2,
              },
            },
            id: '2',
            status: InstructionStatusEnum.Executed,
            legs: { nodes: legs2, totalCount: legs2.length },
          },
        ],
        totalCount: 2,
      };

      const middlewareAssetId = '0x12341234123412341234123412341234';

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: settlementsQuery(
            {
              identityId: did,
              portfolioId: undefined,
              address: account,
              assetId: middlewareAssetId,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            instructions: settlementsResponse,
          },
        },
        {
          query: portfolioMovementsQuery(
            {
              identityId: did,
              portfolioId: undefined,
              address: account,
              assetId: middlewareAssetId,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            assetTransactions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
      ]);

      const getAssetIdForMiddlewareSpy = jest.spyOn(utilsInternalModule, 'getAssetIdForMiddleware');
      when(getAssetIdForMiddlewareSpy)
        .calledWith(middlewareAssetId, context)
        .mockResolvedValue(middlewareAssetId);

      let result = await portfolio.getTransactionHistory({
        account,
        assetId: middlewareAssetId,
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[1]!.blockNumber).toEqual(blockNumber2);
      expect(result.data[0]!.blockHash).toBe(blockHash1);
      expect(result.data[1]!.blockHash).toBe(blockHash2);
      expect((result.data[0]!.legs[0] as FungibleLeg).asset.id).toBe(assetId1);
      expect((result.data[1]!.legs[0] as FungibleLeg).asset.id).toBe(assetId2);
      expect((result.data[0]!.legs[0] as FungibleLeg).amount).toEqual(amount1.div(Math.pow(10, 6)));
      expect((result.data[1]!.legs[0] as FungibleLeg).amount).toEqual(amount2.div(Math.pow(10, 6)));
      expect(((result.data[0]!.legs[0] as FungibleLeg).from as Portfolio).owner.did).toBe(
        portfolioDid1
      );
      expect(((result.data[0]!.legs[0] as FungibleLeg).to as Portfolio).owner.did).toBe(
        portfolioDid2
      );
      expect((result.data[0]!.legs[0]!.to as NumberedPortfolio).id).toEqual(portfolioId2);
      expect(((result.data[1]!.legs[0] as FungibleLeg).from as Portfolio).owner.did).toBe(
        portfolioDid2
      );
      expect((result.data[1]!.legs[0]!.from as NumberedPortfolio).id).toEqual(portfolioId2);
      expect(((result.data[1]!.legs[0] as FungibleLeg).to as Portfolio).owner.did).toEqual(
        portfolioDid1
      );

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: settlementsQuery(
            {
              identityId: did,
              assetId: middlewareAssetId,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            instructions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
        {
          query: portfolioMovementsQuery(
            {
              identityId: did,
              assetId: middlewareAssetId,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            assetTransactions: {
              nodes: [
                {
                  createdEvent: {
                    eventIdx: 0,
                    block: {
                      blockId: blockNumber1.toNumber(),
                      hash: 'someHash',
                    },
                  },
                  assetId: assetId2,
                  amount: amount2,
                  address: '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY',
                  fromPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
                  toPortfolioId: `${portfolioDid1}/${portfolioNumber2}`,
                },
              ],
              totalCount: 1,
            },
          },
        },
      ]);

      when(getAssetIdForMiddlewareSpy)
        .calledWith('SOME_TICKER', context)
        .mockResolvedValue('0x12341234123412341234123412341234');

      portfolio = new NonAbstract({ did, id: new BigNumber(0) }, context);
      result = await portfolio.getTransactionHistory({
        ticker: 'SOME_TICKER',
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[0]!.blockHash).toBe(blockHash1);
      expect((result.data[0]!.legs[0] as FungibleLeg).asset.id).toBe(assetId2);
      expect((result.data[0]!.legs[0] as FungibleLeg).amount).toEqual(amount2.div(Math.pow(10, 6)));
      expect(((result.data[0]!.legs[0] as FungibleLeg).from as Portfolio).owner.did).toBe(
        portfolioDid1
      );
      expect(((result.data[0]!.legs[0] as FungibleLeg).to as Portfolio).owner.did).toBe(
        portfolioDid1
      );
      expect((result.data[0]!.legs[0]!.to as NumberedPortfolio).id).toEqual(portfolioId2);
    });

    it('should throw an error if the portfolio does not exist', () => {
      const portfolio = new NonAbstract({ did, id }, context);
      exists = false;

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: settlementsQuery(
            {
              identityId: did,
              portfolioId: id,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            instructions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
        {
          query: portfolioMovementsQuery(
            {
              identityId: did,
              portfolioId: id,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            assetTransactions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
      ]);

      return expect(portfolio.getTransactionHistory()).rejects.toThrow(
        "The Portfolio doesn't exist or was removed by its owner"
      );
    });
  });

  describe('method: toHuman', () => {
    it('should return a human readable version of the entity', () => {
      let portfolio = new NonAbstract({ did: 'someDid', id: new BigNumber(1) }, context);

      expect(portfolio.toHuman()).toEqual({
        did: 'someDid',
        id: '1',
      });

      portfolio = new NonAbstract({ did: 'someDid', id: new BigNumber(0) }, context);

      expect(portfolio.toHuman()).toEqual({
        did: 'someDid',
        id: '0',
      });

      portfolio = new NonAbstract({ did: 'someDid' }, context);

      expect(portfolio.toHuman()).toEqual({
        did: 'someDid',
      });
    });
  });
});
