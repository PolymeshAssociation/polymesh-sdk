import BigNumber from 'bignumber.js';

import { getHolderTransactionHistory } from '~/api/entities/common/holderTransactionHistory';
import { assetTransactionQuery } from '~/middleware/queries/assets';
import { AssetTransaction, AssetTransactionsOrderBy, EventIdEnum } from '~/middleware/types';
import { dsMockUtils } from '~/testUtils/mocks';
import { HolderTransactionDirection } from '~/types';
import * as utilsInternalModule from '~/utils/internal';

describe('getHolderTransactionHistory', () => {
  const fungibleAssetId = '0x12341234123412341234123412341234';
  const nftAssetId = '0x56785678567856785678567856785678';
  const holder = { portfolioId: 'someDid/0' };

  const createdEvent = {
    eventIdx: 2,
    extrinsicIdx: 1,
    block: { blockId: 10, hash: 'someHash', datetime: '2024-01-01T00:00:00' },
  };
  const row = {
    amount: '1000000',
    fromPortfolioId: 'someDid/0',
    fromIdentityId: 'someDid',
    toPortfolioId: 'otherDid/0',
    toIdentityId: 'otherDid',
    eventId: EventIdEnum.Transfer,
    instructionId: '0000000007',
    createdEvent,
  };
  const fungibleRow = {
    ...row,
    asset: { id: fungibleAssetId, ticker: 'TICKER', isNftCollection: false },
  };
  const nftRow = {
    ...row,
    amount: '0',
    asset: { id: nftAssetId, ticker: 'NFT', isNftCollection: true },
    nftIds: ['1', '2'],
  };

  let context: ReturnType<typeof dsMockUtils.getContextInstance>;
  let getAssetIdForMiddlewareSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    getAssetIdForMiddlewareSpy = jest
      .spyOn(utilsInternalModule, 'getAssetIdForMiddleware')
      .mockResolvedValue('0x1234');
  });

  afterEach(() => {
    getAssetIdForMiddlewareSpy.mockRestore();
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const mockPage = (
    query: ReturnType<typeof assetTransactionQuery>,
    nodes: unknown[],
    totalCount: number
  ): void => {
    dsMockUtils.createApolloQueryMock(query, { assetTransactions: { nodes, totalCount } });
  };

  it('should read the newest rows first, fungible and NFT ones alike', async () => {
    mockPage(
      assetTransactionQuery({ holder }, undefined, undefined, AssetTransactionsOrderBy.IdDesc),
      [fungibleRow, nftRow] as unknown as AssetTransaction[],
      2
    );

    const result = await getHolderTransactionHistory(context, { holder });

    expect(getAssetIdForMiddlewareSpy).not.toHaveBeenCalled();
    expect(result.count).toEqual(new BigNumber(2));
    expect(result.next).toBeNull();
    expect(result.data).toHaveLength(2);

    const [fungible, nft] = result.data;

    expect(fungible!.asset.id).toBe('12341234-1234-1234-1234-123412341234');
    expect((fungible as { amount: BigNumber }).amount).toEqual(new BigNumber(1));
    expect(fungible!.instructionId).toEqual(new BigNumber(7));
    expect(nft!.asset.id).toBe('56785678-5678-5678-5678-567856785678');
    expect((nft as { nfts: unknown[] }).nfts).toHaveLength(2);
  });

  it('should page the rows and give the next start', async () => {
    mockPage(
      assetTransactionQuery(
        { holder },
        new BigNumber(1),
        new BigNumber(0),
        AssetTransactionsOrderBy.IdDesc
      ),
      [fungibleRow] as unknown as AssetTransaction[],
      3
    );

    const result = await getHolderTransactionHistory(
      context,
      { holder },
      {
        size: new BigNumber(1),
        start: new BigNumber(0),
      }
    );

    expect(result.count).toEqual(new BigNumber(3));
    expect(result.next).toEqual(new BigNumber(1));
  });

  it('should pass the order, the Identity and the signer on', async () => {
    mockPage(
      assetTransactionQuery({ identityId: 'someDid', signer: 'someSigner' }, undefined, undefined, [
        AssetTransactionsOrderBy.AmountDesc,
        AssetTransactionsOrderBy.IdAsc,
      ]),
      [],
      0
    );

    const result = await getHolderTransactionHistory(
      context,
      { identityId: 'someDid', signer: 'someSigner' },
      { orderBy: [AssetTransactionsOrderBy.AmountDesc, AssetTransactionsOrderBy.IdAsc] }
    );

    expect(result.data).toEqual([]);
  });

  it('should filter by the Asset of a ticker, and by an Asset ID over a ticker', async () => {
    mockPage(
      assetTransactionQuery(
        { holder, assetId: '0x1234' },
        undefined,
        undefined,
        AssetTransactionsOrderBy.IdDesc
      ),
      [],
      0
    );

    await getHolderTransactionHistory(context, { holder }, { ticker: 'TICKER' });

    expect(getAssetIdForMiddlewareSpy).toHaveBeenLastCalledWith('TICKER', context);

    await getHolderTransactionHistory(context, { holder }, { ticker: 'TICKER', assetId: '0x5678' });

    expect(getAssetIdForMiddlewareSpy).toHaveBeenLastCalledWith('0x5678', context);

    // an empty Asset ID does not win
    await getHolderTransactionHistory(context, { holder }, { ticker: 'TICKER', assetId: '' });

    expect(getAssetIdForMiddlewareSpy).toHaveBeenLastCalledWith('TICKER', context);
  });

  it('should pass the kind of Asset, internal transfer and instruction filters on', async () => {
    mockPage(
      assetTransactionQuery(
        { holder, nonFungible: false, isInternalTransfer: true, hasInstruction: false },
        undefined,
        undefined,
        AssetTransactionsOrderBy.IdDesc
      ),
      [{ ...fungibleRow, asset: { ...fungibleRow.asset, name: 'Some Asset' } }],
      1
    );

    const result = await getHolderTransactionHistory(
      context,
      { holder },
      { nonFungible: false, isInternalTransfer: true, hasInstruction: false }
    );

    expect(result.data[0]!.assetName).toBe('Some Asset');
  });

  it('should give a null Asset name when the middleware has none', async () => {
    mockPage(
      assetTransactionQuery({ holder }, undefined, undefined, AssetTransactionsOrderBy.IdDesc),
      [nftRow] as unknown as AssetTransaction[],
      1
    );

    const result = await getHolderTransactionHistory(context, { holder });

    expect(result.data[0]!.assetName).toBeNull();
  });

  it("should give the Asset's ticker and each side's portfolio name", async () => {
    mockPage(
      assetTransactionQuery({ holder }, undefined, undefined, AssetTransactionsOrderBy.IdDesc),
      [{ ...fungibleRow, fromPortfolio: { name: 'Origin' }, toPortfolio: { name: 'Destination' } }],
      1
    );

    const { data } = await getHolderTransactionHistory(context, { holder });

    expect(data[0]!.assetTicker).toBe('TICKER');
    expect(data[0]!.fromPortfolioName).toBe('Origin');
    expect(data[0]!.toPortfolioName).toBe('Destination');
  });

  it('should give a null ticker or portfolio name when there is none', async () => {
    mockPage(
      assetTransactionQuery({ holder }, undefined, undefined, AssetTransactionsOrderBy.IdDesc),
      [
        {
          ...fungibleRow,
          asset: { ...fungibleRow.asset, ticker: null },
          fromPortfolio: { name: '' },
          toPortfolio: { name: null },
        },
        {
          ...fungibleRow,
          fromPortfolioId: null,
          fromPortfolio: null,
          toPortfolioId: null,
          toPortfolio: null,
        },
      ],
      2
    );

    const { data } = await getHolderTransactionHistory(context, { holder });

    expect(data[0]!.assetTicker).toBeNull();
    data.forEach(({ fromPortfolioName, toPortfolioName }) => {
      expect(fromPortfolioName).toBeNull();
      expect(toPortfolioName).toBeNull();
    });
  });

  it('should throw if a row of an NFT collection has no NFT IDs', async () => {
    mockPage(
      assetTransactionQuery({ holder }, undefined, undefined, AssetTransactionsOrderBy.IdDesc),
      [{ ...nftRow, nftIds: null }] as unknown as AssetTransaction[],
      1
    );

    await expect(getHolderTransactionHistory(context, { holder })).rejects.toThrow(
      'The middleware returned a transaction of an NFT collection with no NFT IDs'
    );
  });

  it('should pass the direction and the kinds of event on', async () => {
    const filters = {
      direction: HolderTransactionDirection.In,
      eventIds: [EventIdEnum.Issued],
    };

    mockPage(
      assetTransactionQuery(
        { holder, ...filters },
        undefined,
        undefined,
        AssetTransactionsOrderBy.IdDesc
      ),
      [fungibleRow],
      1
    );

    const { count } = await getHolderTransactionHistory(context, { holder }, filters);

    expect(count).toEqual(new BigNumber(1));
  });
});
