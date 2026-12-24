import { Balance } from '@polkadot/types/interfaces';
import { PolymeshPrimitivesAssetAssetId } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  Params,
  prepareRedeemTokens,
  prepareStorage,
  redeemTokens,
  Storage,
} from '~/api/procedures/redeemTokens';
import * as procedureUtilsModule from '~/api/procedures/utils';
import { Context, NumberedPortfolio, PolymeshError, Procedure } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { ErrorCode, FungibleAsset, PortfolioBalance, TxTags } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);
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
  '~/api/entities/NumberedPortfolio',
  require('~/testUtils/mocks/entities').mockNumberedPortfolioModule(
    '~/api/entities/NumberedPortfolio'
  )
);
jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

describe('redeemTokens procedure', () => {
  let mockContext: Mocked<Context>;
  let assetId: string;
  let asset: FungibleAsset;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let amount: BigNumber;
  let rawAmount: Balance;
  let assetToMeshAssetIdSpy: jest.SpyInstance;
  let bigNumberToBalanceSpy: jest.SpyInstance<
    Balance,
    [BigNumber, Context, (boolean | undefined)?]
  >;

  let assertHoldersNotFrozenSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    assetId = '0x12341234123412341234123412341234';
    asset = entityMockUtils.getFungibleAssetInstance({ assetId, details: { isDivisible: true } });
    rawAssetId = dsMockUtils.createMockAssetId(assetId);
    amount = new BigNumber(100);
    rawAmount = dsMockUtils.createMockBalance(amount);
    assetToMeshAssetIdSpy = jest.spyOn(utilsConversionModule, 'assetToMeshAssetId');
    bigNumberToBalanceSpy = jest.spyOn(utilsConversionModule, 'bigNumberToBalance');
  });

  beforeEach(() => {
    assertHoldersNotFrozenSpy = jest
      .spyOn(procedureUtilsModule, 'assertHoldersNotFrozen')
      .mockResolvedValue(undefined);
    mockContext = dsMockUtils.getContextInstance();
    when(assetToMeshAssetIdSpy)
      .calledWith(expect.objectContaining({ id: assetId }), mockContext)
      .mockReturnValue(rawAssetId);
    when(bigNumberToBalanceSpy).calledWith(amount, mockContext, true).mockReturnValue(rawAmount);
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

  it('should return a redeem transaction spec', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      fromAssetHolder: entityMockUtils.getDefaultPortfolioInstance({
        getAssetBalances: [
          {
            asset,
            free: new BigNumber(500),
          } as unknown as PortfolioBalance,
        ],
      }),
    });

    const transaction = dsMockUtils.createTxMock('asset', 'redeem');

    const result = await prepareRedeemTokens.call(proc, {
      asset,
      amount,
    });

    expect(result).toEqual({ transaction, args: [rawAssetId, rawAmount], resolver: undefined });
    expect(assertHoldersNotFrozenSpy).toHaveBeenCalledWith(
      [expect.objectContaining({ asset })],
      mockContext
    );

    const frozenError = new Error('frozen');
    assertHoldersNotFrozenSpy.mockRejectedValue(frozenError);

    await expect(prepareRedeemTokens.call(proc, { asset, amount })).rejects.toThrow(frozenError);
  });

  it('should return a redeemFromPortfolio transaction spec', async () => {
    const from = entityMockUtils.getNumberedPortfolioInstance({
      id: new BigNumber(1),
      getAssetBalances: [
        {
          asset,
          free: new BigNumber(500),
        } as unknown as PortfolioBalance,
      ],
    });
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      fromAssetHolder: from,
    });

    const transaction = dsMockUtils.createTxMock('asset', 'redeem');

    const rawPortfolioHolderKind = dsMockUtils.createMockAssetHolderKind({
      UserPortfolio: dsMockUtils.createMockU64(new BigNumber(1)),
    });

    when(jest.spyOn(utilsConversionModule, 'assetHolderToAssetHolderKind'))
      .calledWith(from, mockContext)
      .mockReturnValue(rawPortfolioHolderKind);

    const result = await prepareRedeemTokens.call(proc, {
      asset,
      amount,
      from,
    });
    expect(result).toEqual({
      transaction,
      args: [rawAssetId, rawAmount, rawPortfolioHolderKind],
      resolver: undefined,
    });
  });

  it('should return a redeem transaction spec when from is an Account (fromAssetHolder instanceof Account)', async () => {
    const fromAccount = entityMockUtils.getAccountInstance({
      address: 'someAddress',
    });
    fromAccount.getAssetBalances = jest.fn().mockResolvedValue([
      {
        free: amount,
      },
    ]);

    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      fromAssetHolder: fromAccount,
    });

    const transaction = dsMockUtils.createTxMock('asset', 'redeem');

    const rawAssetHolderKind = dsMockUtils.createMockAssetHolderKind('Account');

    when(jest.spyOn(utilsConversionModule, 'assetHolderToAssetHolderKind'))
      .calledWith(fromAccount, mockContext)
      .mockReturnValue(rawAssetHolderKind);

    const result = await prepareRedeemTokens.call(proc, {
      asset,
      amount,
      fromAccount,
    });

    expect(result).toEqual({
      transaction,
      args: [rawAssetId, rawAmount, rawAssetHolderKind],
      resolver: undefined,
    });
  });

  it('should throw an error if the portfolio has not sufficient balance to redeem', () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      fromAssetHolder: entityMockUtils.getNumberedPortfolioInstance({
        getAssetBalances: [
          {
            asset,
            free: new BigNumber(0),
          } as unknown as PortfolioBalance,
        ],
      }),
    });

    return expect(
      prepareRedeemTokens.call(proc, {
        asset,
        amount,
      })
    ).rejects.toThrow('Insufficient free balance');
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      const someDid = 'someDid';

      dsMockUtils.getContextInstance({ did: someDid });

      const fromAssetHolder = entityMockUtils.getDefaultPortfolioInstance({
        did: someDid,
      });

      let proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        fromAssetHolder,
      });

      const params = {
        asset,
        amount,
      };
      let boundFunc = getAuthorization.bind(proc);

      let result = boundFunc(params);

      expect(result).toEqual({
        permissions: {
          transactions: [TxTags.asset.Redeem],
          assets: [expect.objectContaining({ id: assetId })],
          portfolios: [fromAssetHolder],
        },
      });

      const fromAccount = entityMockUtils.getAccountInstance({ address: 'someAddress' });

      proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        fromAssetHolder: fromAccount,
      });

      boundFunc = getAuthorization.bind(proc);

      result = boundFunc({ ...params, fromAccount });

      expect(result).toEqual({
        permissions: {
          transactions: [TxTags.asset.Redeem],
          assets: [expect.objectContaining({ id: assetId })],
          portfolios: [],
        },
      });

      const from = entityMockUtils.getNumberedPortfolioInstance();

      proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        fromAssetHolder,
      });

      boundFunc = getAuthorization.bind(proc);

      result = boundFunc({ ...params, from });

      expect(result).toEqual({
        permissions: {
          transactions: [TxTags.asset.Redeem],
          assets: [expect.objectContaining({ id: assetId })],
          portfolios: [fromAssetHolder],
        },
      });
    });
  });

  describe('prepareStorage', () => {
    it('should return the Portfolio from which the Assets will be redeemed', async () => {
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);
      let result = await boundFunc({} as Params);

      expect(result).toEqual({
        fromAssetHolder: expect.objectContaining({
          owner: expect.objectContaining({
            did: 'someDid',
          }),
        }),
      });

      result = await boundFunc({
        from: new BigNumber(1),
      } as Params);

      expect(result).toEqual({
        fromAssetHolder: expect.objectContaining({
          id: new BigNumber(1),
          owner: expect.objectContaining({
            did: 'someDid',
          }),
        }),
      });

      const from = new NumberedPortfolio({ did: 'someDid', id: new BigNumber(1) }, mockContext);
      result = await boundFunc({
        from,
      } as Params);

      expect(result).toEqual({
        fromAssetHolder: from,
      });
    });

    it('should throw if fromAccount is not the Account that sends the transaction', async () => {
      mockContext.getActingAccount.mockResolvedValue(
        entityMockUtils.getAccountInstance({ address: 'actingAddress', isEqual: false })
      );
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'Assets can only be redeemed from the Account that sends the transaction',
      });

      let error;
      try {
        await boundFunc({ fromAccount: '0xdummy' } as Params);
      } catch (err) {
        error = err;
      }

      expect(error).toEqual(expectedError);
      expect((error as PolymeshError).data).toEqual({
        fromAccount: '0xdummy',
        actingAccount: 'actingAddress',
      });
    });

    it('should throw if both from and fromAccount are provided', () => {
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      return expect(
        boundFunc({ from: new BigNumber(1), fromAccount: '0xdummy' } as Params)
      ).rejects.toThrow('Only one of `from` or `fromAccount` can be provided to redeem');
    });

    it('should return an Account-based asset holder when fromAccount is provided', async () => {
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      const result = await boundFunc({ fromAccount: '0xdummy' } as Params);

      expect(result).toEqual({
        fromAssetHolder: expect.objectContaining({ address: '0xdummy' }),
      });
    });
  });
});

describe('redeemTokens', () => {
  it('should be instance of Procedure', () => {
    expect(redeemTokens()).toBeInstanceOf(Procedure);
  });
});
