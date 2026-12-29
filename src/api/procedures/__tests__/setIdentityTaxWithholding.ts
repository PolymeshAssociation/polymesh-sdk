import { TypeRegistry } from '@polkadot/types';
import { Permill } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesIdentityId,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  Params,
  prepareSetIdentityTaxWithholding,
} from '~/api/procedures/setIdentityTaxWithholding';
import { Context, FungibleAsset } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { ErrorCode, TxTags } from '~/types';
import { PolymeshTx } from '~/types/internal';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);

describe('setIdentityTaxWithholding procedure', () => {
  const assetId = '0x12341234123412341234123412341234';
  const did = 'someDid';
  const percentage = new BigNumber(15);

  let mockContext: Mocked<Context>;
  let asset: FungibleAsset;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let rawDid: PolymeshPrimitivesIdentityId;
  let rawPercentage: Permill;
  let transaction: PolymeshTx<unknown[]>;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    rawAssetId = dsMockUtils.createMockAssetId(assetId);
    rawDid = dsMockUtils.createMockIdentityId(did);
    rawPercentage = dsMockUtils.createMockPermill(percentage.shiftedBy(4));
    transaction = dsMockUtils.createTxMock('corporateAction', 'setDidWithholdingTax');
    dsMockUtils.setConstMock('corporateAction', 'maxDidWhts', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(2)),
    });

    jest.spyOn(utilsConversionModule, 'assetToMeshAssetId').mockReturnValue(rawAssetId);
    when(jest.spyOn(utilsConversionModule, 'stringToIdentityId'))
      .calledWith(did, mockContext)
      .mockReturnValue(rawDid);
    when(jest.spyOn(utilsConversionModule, 'percentageToPermill'))
      .calledWith(percentage, mockContext)
      .mockReturnValue(rawPercentage);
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

  const prepare = (
    current: Record<string, number>,
    args: Omit<Params, 'asset'>
  ): ReturnType<typeof prepareSetIdentityTaxWithholding> => {
    asset = entityMockUtils.getFungibleAssetInstance({
      assetId,
      corporateActionsGetDefaultConfig: {
        taxWithholdings: Object.entries(current).map(([currentDid, rate]) => ({
          identity: entityMockUtils.getIdentityInstance({ did: currentDid }),
          percentage: new BigNumber(rate),
        })),
      },
    });

    return prepareSetIdentityTaxWithholding.call(
      procedureMockUtils.getInstance<Params, void>(mockContext),
      { asset, ...args }
    );
  };

  it('should add a percentage for an Identity that has none', async () => {
    await expect(prepare({ otherDid: 10 }, { identity: did, percentage })).resolves.toEqual({
      transaction,
      args: [rawAssetId, rawDid, rawPercentage],
      resolver: undefined,
    });
  });

  it('should change the percentage of an Identity, even when the list is full', async () => {
    const identity = entityMockUtils.getIdentityInstance({ did });

    await expect(prepare({ otherDid: 10, [did]: 20 }, { identity, percentage })).resolves.toEqual({
      transaction,
      args: [rawAssetId, rawDid, rawPercentage],
      resolver: undefined,
    });
  });

  it('should remove the percentage of an Identity', async () => {
    await expect(prepare({ [did]: 20 }, { identity: did, percentage: null })).resolves.toEqual({
      transaction,
      args: [rawAssetId, rawDid, null],
      resolver: undefined,
    });
  });

  it('should throw if the percentage is the same as the current one', async () => {
    await expect(prepare({ [did]: 15 }, { identity: did, percentage })).rejects.toThrow(
      expect.objectContaining({
        code: ErrorCode.NoDataChange,
        message: 'The tax withholding percentage of the Identity is already the one supplied',
      })
    );
  });

  it('should throw if there is no percentage to remove', async () => {
    await expect(prepare({ otherDid: 15 }, { identity: did, percentage: null })).rejects.toThrow(
      expect.objectContaining({
        code: ErrorCode.NoDataChange,
        message: 'The Identity has no tax withholding percentage to remove',
      })
    );
  });

  it('should throw if the list is full and the Identity is not in it', async () => {
    await expect(
      prepare({ otherDid: 10, anotherDid: 10 }, { identity: did, percentage })
    ).rejects.toThrow(
      expect.objectContaining({
        code: ErrorCode.LimitExceeded,
        message: 'The Asset already has the maximum number of per-Identity tax withholdings',
        data: { maxWithholdingEntries: new BigNumber(2) },
      })
    );
  });

  it('should throw rather than remove the percentage if it is left out', async () => {
    const args = { identity: did } as unknown as Omit<Params, 'asset'>;

    await expect(prepare({ [did]: 20 }, args)).rejects.toThrow(
      expect.objectContaining({
        code: ErrorCode.ValidationError,
        message: 'A tax withholding percentage must be supplied, or `null` to remove it',
      })
    );
  });

  it('should find the percentage of an Identity whose DID is written in upper case', async () => {
    const lowerCaseDid = `0x${'ab'.repeat(32)}`;
    const upperCaseDid = `0x${'AB'.repeat(32)}`;
    // a real codec, since a mock keeps the case it is given
    const realDid = new TypeRegistry().createType('[u8; 32]', upperCaseDid);
    when(jest.spyOn(utilsConversionModule, 'stringToIdentityId'))
      .calledWith(upperCaseDid, mockContext)
      .mockReturnValue(realDid as unknown as PolymeshPrimitivesIdentityId);

    await expect(
      prepare({ [lowerCaseDid]: 20 }, { identity: upperCaseDid, percentage: null })
    ).resolves.toEqual({ transaction, args: [rawAssetId, realDid, null], resolver: undefined });
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      const proc = procedureMockUtils.getInstance<Params, void>(mockContext);
      asset = entityMockUtils.getFungibleAssetInstance({ assetId });

      expect(getAuthorization.call(proc, { asset, identity: did, percentage })).toEqual({
        permissions: {
          transactions: [TxTags.corporateAction.SetDidWithholdingTax],
          portfolios: [],
          assets: [asset],
        },
      });
    });
  });
});
