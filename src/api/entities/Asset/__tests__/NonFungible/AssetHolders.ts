import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { AssetHolders } from '~/api/entities/Asset/NonFungible/AssetHolders';
import { Context, Namespace } from '~/internal';
import { holdingsQuery, nftCollectionHolders } from '~/middleware/queries/assets';
import { HolderKind, HoldingsOrderBy } from '~/middleware/types';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { NftCollection } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftCollectionModule('~/api/entities/Asset/NonFungible')
);
jest.mock(
  '~/api/entities/Identity',
  require('~/testUtils/mocks/entities').mockIdentityModule('~/api/entities/Identity')
);

describe('AssetHolder class', () => {
  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    entityMockUtils.reset();
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should extend namespace', () => {
    expect(AssetHolders.prototype instanceof Namespace).toBe(true);
  });

  describe('method: get', () => {
    const assetId = '0x12341234123412341234123412341234';
    let assetHolders: AssetHolders;
    let collection: NftCollection;
    let context: Context;
    let getAssetIdForMiddlewareSpy: jest.SpyInstance;

    beforeAll(() => {
      dsMockUtils.initMocks();
      getAssetIdForMiddlewareSpy = jest.spyOn(utilsInternalModule, 'getAssetIdForMiddleware');
    });

    beforeEach(() => {
      context = dsMockUtils.getContextInstance();
      collection = entityMockUtils.getNftCollectionInstance({ assetId });
      assetHolders = new AssetHolders(collection, context);
      when(getAssetIdForMiddlewareSpy).calledWith(assetId, context).mockResolvedValue(assetId);

      dsMockUtils.createApolloQueryMock(
        nftCollectionHolders(assetId, new BigNumber(2), new BigNumber(0)),
        {
          assetHolders: {
            nodes: [
              { identityId: 'someDid', nftCount: 2 },
              { identityId: 'anotherDid', nftCount: 1 },
            ],
            totalCount: 2,
          },
        }
      );
    });

    afterEach(() => {
      dsMockUtils.reset();
    });

    afterAll(() => {
      dsMockUtils.cleanup();
    });

    it('should retrieve the first page when called with no options', async () => {
      dsMockUtils.createApolloQueryMock(nftCollectionHolders(assetId), {
        assetHolders: { nodes: [{ identityId: 'someDid', nftCount: 2 }], totalCount: 1 },
      });

      await expect(assetHolders.get()).resolves.toEqual({
        data: [
          {
            identity: expect.objectContaining({ did: 'someDid' }),
            nftCount: new BigNumber(2),
          },
        ],
        next: null,
        count: new BigNumber(1),
      });
    });

    it('should retrieve the NFT holders with how many NFTs each holds', async () => {
      const result = await assetHolders.get({ size: new BigNumber(2), start: new BigNumber(0) });

      expect(result).toEqual({
        data: [
          {
            identity: expect.objectContaining({ did: 'someDid' }),
            nftCount: new BigNumber(2),
          },
          {
            identity: expect.objectContaining({ did: 'anotherDid' }),
            nftCount: new BigNumber(1),
          },
        ],
        next: null,
        count: new BigNumber(2),
      });
    });

    it('should return an empty page of holders', async () => {
      dsMockUtils.createApolloQueryMock(
        nftCollectionHolders(assetId, new BigNumber(2), new BigNumber(10)),
        { assetHolders: { nodes: [], totalCount: 2 } }
      );

      const result = await assetHolders.get({ size: new BigNumber(2), start: new BigNumber(10) });

      expect(result).toEqual({ data: [], next: null, count: new BigNumber(2) });
    });
  });

  describe('method: getFreezeStatus', () => {
    beforeAll(() => {
      dsMockUtils.initMocks();
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should report whether the holder is frozen, without a frozen amount', async () => {
      const context = dsMockUtils.getContextInstance();
      const collection = entityMockUtils.getNftCollectionInstance();
      const holder = entityMockUtils.getAccountInstance();

      const getHolderFreezeStatusSpy = jest
        .spyOn(utilsInternalModule, 'getHolderFreezeStatus')
        .mockResolvedValue({ isFrozen: true, frozen: new BigNumber(0) });
      dsMockUtils.createQueryMock('nft', 'nftHolder');

      const assetHolders = new AssetHolders(collection, context);

      // a chain before Polymesh 8.2 has no storage for frozen NFTs
      await expect(assetHolders.getFreezeStatus({ holder })).resolves.toEqual({
        isFrozen: true,
        frozenNfts: [],
      });
      expect(getHolderFreezeStatusSpy).toHaveBeenCalledWith(holder, collection, context);
    });

    it('should list the NFTs that are frozen for the holder', async () => {
      const context = dsMockUtils.getContextInstance();
      const collection = entityMockUtils.getNftCollectionInstance();
      const holder = entityMockUtils.getAccountInstance();
      const rawAssetId = dsMockUtils.createMockAssetId(collection.id);
      const rawHolder = dsMockUtils.createMockAssetHolder({
        Account: dsMockUtils.createMockAccountId(holder.address),
      });

      jest.spyOn(utilsConversionModule, 'assetToMeshAssetId').mockReturnValue(rawAssetId);
      jest
        .spyOn(utilsConversionModule, 'assetHolderIdToMeshAssetHolder')
        .mockReturnValue(rawHolder);
      jest
        .spyOn(utilsInternalModule, 'getHolderFreezeStatus')
        .mockResolvedValue({ isFrozen: false, frozen: new BigNumber(0) });
      const frozenNftMock = dsMockUtils.createQueryMock('nft', 'frozenNFT', {
        entries: [
          [
            [rawAssetId, rawHolder, dsMockUtils.createMockU64(new BigNumber(3))],
            dsMockUtils.createMockBool(true),
          ],
        ],
      });

      const { isFrozen, frozenNfts } = await new AssetHolders(collection, context).getFreezeStatus({
        holder,
      });

      expect(isFrozen).toBe(false);
      expect(frozenNfts).toEqual([expect.objectContaining({ id: new BigNumber(3) })]);
      expect(frozenNftMock.entries).toHaveBeenCalledWith(rawAssetId, rawHolder);
    });
  });

  describe('method: getHoldings', () => {
    const assetId = '0x12341234123412341234123412341234';
    const node = {
      holderKind: HolderKind.Portfolio,
      portfolioId: 'someDid/2',
      accountId: null,
      identityId: 'someDid',
      amount: '0',
      frozen: '0',
      nftCount: 3,
      frozenNftCount: 2,
    };

    it('should list each portfolio and Account with how many NFTs it holds', async () => {
      const context = dsMockUtils.getContextInstance();
      const assetHolders = new AssetHolders(
        entityMockUtils.getNftCollectionInstance({ assetId }),
        context
      );
      const getAssetIdForMiddlewareSpy = jest
        .spyOn(utilsInternalModule, 'getAssetIdForMiddleware')
        .mockResolvedValue(assetId);

      dsMockUtils.createApolloQueryMock(
        holdingsQuery({ assetId }, undefined, undefined, HoldingsOrderBy.NftCountDesc),
        { holdings: { totalCount: 1, nodes: [{ ...node, frozenSince: null }] } }
      );

      const { data, next, count } = await assetHolders.getHoldings();

      expect(data).toEqual([
        {
          holder: expect.objectContaining({ id: new BigNumber(2) }),
          identity: expect.objectContaining({ did: 'someDid' }),
          nftCount: new BigNumber(3),
          frozenNftCount: new BigNumber(2),
          frozenSince: null,
        },
      ]);
      expect(next).toBeNull();
      expect(count).toEqual(new BigNumber(1));

      dsMockUtils.createApolloQueryMock(
        holdingsQuery(
          { assetId, frozenOnly: true },
          undefined,
          undefined,
          HoldingsOrderBy.FrozenSinceAsc
        ),
        {
          holdings: { totalCount: 1, nodes: [{ ...node, frozenSince: '2024-01-02T03:04:05' }] },
        }
      );

      const frozen = await assetHolders.getHoldings({
        frozenOnly: true,
        orderBy: HoldingsOrderBy.FrozenSinceAsc,
      });

      expect(frozen.data[0]!.frozenSince).toEqual(new Date('2024-01-02T03:04:05Z'));

      getAssetIdForMiddlewareSpy.mockRestore();
    });
  });
});
