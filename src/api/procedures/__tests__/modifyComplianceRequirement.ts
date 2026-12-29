import {
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesComplianceManagerComplianceRequirement,
  PolymeshPrimitivesCondition,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  Params,
  prepareModifyComplianceRequirement,
} from '~/api/procedures/modifyComplianceRequirement';
import { BaseAsset, Context } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import {
  ClaimType,
  Condition,
  ConditionTarget,
  ConditionType,
  InputRequirement,
  ScopeType,
  TxTags,
} from '~/types';
import { PolymeshTx } from '~/types/internal';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);

describe('modifyComplianceRequirement procedure', () => {
  let mockContext: Mocked<Context>;
  let assetToMeshAssetIdSpy: jest.SpyInstance<PolymeshPrimitivesAssetAssetId, [BaseAsset, Context]>;
  let requirementToComplianceRequirementSpy: jest.SpyInstance<
    Promise<PolymeshPrimitivesComplianceManagerComplianceRequirement>,
    [InputRequirement, Context]
  >;
  let assetId: string;
  let asset: BaseAsset;
  let conditions: Condition[];
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let args: Params;
  let modifyComplianceRequirementTransaction: PolymeshTx<[PolymeshPrimitivesAssetAssetId]>;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    assetToMeshAssetIdSpy = jest.spyOn(utilsConversionModule, 'assetToMeshAssetId');
    requirementToComplianceRequirementSpy = jest.spyOn(
      utilsConversionModule,
      'requirementToComplianceRequirement'
    );
    assetId = '12341234-1234-1234-1234-123412341234';
    conditions = [
      {
        type: ConditionType.IsIdentity,
        identity: entityMockUtils.getIdentityInstance(),
        target: ConditionTarget.Both,
      },
      {
        type: ConditionType.IsExternalAgent,
        target: ConditionTarget.Both,
      },
    ];
  });

  beforeEach(() => {
    dsMockUtils.setConstMock('complianceManager', 'maxConditionComplexity', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(50)),
    });

    modifyComplianceRequirementTransaction = dsMockUtils.createTxMock(
      'complianceManager',
      'changeComplianceRequirement'
    );

    mockContext = dsMockUtils.getContextInstance();
    rawAssetId = dsMockUtils.createMockAssetId(assetId);

    asset = entityMockUtils.getBaseAssetInstance({
      assetId,
      complianceRequirementsGet: {
        requirements: [
          {
            conditions,
            id: new BigNumber(1),
          },
        ],
        defaultTrustedClaimIssuers: [],
      },
    });

    when(assetToMeshAssetIdSpy)
      .calledWith(expect.objectContaining({ id: assetId }), mockContext)
      .mockReturnValue(rawAssetId);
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

  it('should throw an error if the supplied requirement id does not belong to the Asset', () => {
    const fakeConditions = ['condition'] as unknown as Condition[];
    args = {
      asset,
      id: new BigNumber(2),
      conditions: fakeConditions,
    };
    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    return expect(prepareModifyComplianceRequirement.call(proc, args)).rejects.toThrow(
      'The Compliance Requirement does not exist'
    );
  });

  it('should throw an error if the supplied requirement conditions have no change', () => {
    args = {
      asset,
      id: new BigNumber(1),
      conditions,
    };
    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    return expect(prepareModifyComplianceRequirement.call(proc, args)).rejects.toThrow(
      'The supplied condition list is equal to the current one'
    );
  });

  it('should return a modify compliance requirement transaction spec', async () => {
    const fakeConditions = [{ claim: '' }] as unknown as Condition[];
    const fakeSenderConditions = 'senderConditions' as unknown as PolymeshPrimitivesCondition[];
    const fakeReceiverConditions = 'receiverConditions' as unknown as PolymeshPrimitivesCondition[];

    const rawComplianceRequirement = dsMockUtils.createMockComplianceRequirement({
      senderConditions: fakeSenderConditions,
      receiverConditions: fakeReceiverConditions,
      id: dsMockUtils.createMockU32(new BigNumber(1)),
    });

    when(requirementToComplianceRequirementSpy)
      .calledWith({ conditions: fakeConditions, id: new BigNumber(1) }, mockContext)
      .mockResolvedValue(rawComplianceRequirement);

    args = {
      asset,
      id: new BigNumber(1),
      conditions: fakeConditions,
    };

    const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

    const result = await prepareModifyComplianceRequirement.call(proc, args);

    expect(result).toEqual({
      transaction: modifyComplianceRequirementTransaction,
      args: [rawAssetId, rawComplianceRequirement],
      resolver: undefined,
    });
  });

  describe('a condition that only differs in its type or target', () => {
    const current: Condition = {
      type: ConditionType.IsPresent,
      claim: {
        type: ClaimType.Accredited,
        scope: { type: ScopeType.Identity, value: 'someDid' },
      },
      target: ConditionTarget.Both,
    };

    it.each<[string, Condition]>([
      ['type', { ...current, type: ConditionType.IsAbsent }],
      ['target', { ...current, target: ConditionTarget.Sender }],
    ])('should accept a change of %s', async (_, changed) => {
      const rawRequirement = dsMockUtils.createMockComplianceRequirement();
      when(requirementToComplianceRequirementSpy)
        .calledWith({ conditions: [changed], id: new BigNumber(1) }, mockContext)
        .mockResolvedValue(rawRequirement);
      const proc = procedureMockUtils.getInstance<Params, void>(mockContext);

      const result = await prepareModifyComplianceRequirement.call(proc, {
        asset: entityMockUtils.getBaseAssetInstance({
          assetId,
          complianceRequirementsGet: {
            requirements: [{ conditions: [current], id: new BigNumber(1) }],
            defaultTrustedClaimIssuers: [],
          },
        }),
        id: new BigNumber(1),
        conditions: [changed],
      });

      expect(result).toEqual({
        transaction: modifyComplianceRequirementTransaction,
        args: [rawAssetId, rawRequirement],
        resolver: undefined,
      });
    });
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      const proc = procedureMockUtils.getInstance<Params, void>(mockContext);
      const boundFunc = getAuthorization.bind(proc);
      const params = {
        asset,
      } as Params;

      expect(boundFunc(params)).toEqual({
        permissions: {
          transactions: [TxTags.complianceManager.ChangeComplianceRequirement],
          assets: [expect.objectContaining({ id: assetId })],
          portfolios: [],
        },
      });
    });
  });
});
