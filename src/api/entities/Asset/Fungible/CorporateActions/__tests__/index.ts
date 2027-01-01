import { PolymeshPrimitivesAssetAssetId } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { CorporateActions } from '~/api/entities/Asset/Fungible/CorporateActions';
import {
  Context,
  CorporateAction,
  FungibleAsset,
  Namespace,
  PolymeshTransaction,
} from '~/internal';
import { corporateActionsQuery } from '~/middleware/queries/corporateActions';
import {
  CorporateActionKind as MiddlewareCorporateActionKind,
  CorporateActionsOrderBy,
} from '~/middleware/types';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { CorporateActionKind, InitiateCorporateActionParams, TargetTreatment } from '~/types';
import { tuple } from '~/types/utils';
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
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

describe('CorporateActions class', () => {
  let context: Context;
  let assetId: string;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let asset: FungibleAsset;
  let corporateActions: CorporateActions;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    procedureMockUtils.initMocks();

    assetId = '12341234-1234-1234-1234-123412341234';

    when(jest.spyOn(utilsConversionModule, 'stringToAssetId'))
      .calledWith(assetId, context)
      .mockReturnValue(rawAssetId);
  });

  beforeEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
    procedureMockUtils.reset();

    context = dsMockUtils.getContextInstance();
    rawAssetId = dsMockUtils.createMockAssetId(assetId);
    asset = entityMockUtils.getFungibleAssetInstance();
    corporateActions = new CorporateActions(asset, context);
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    procedureMockUtils.cleanup();
  });

  it('should extend namespace', () => {
    expect(CorporateActions.prototype instanceof Namespace).toBe(true);
  });

  describe('method: get', () => {
    const middlewareAssetId = '0x12341234123412341234123412341234';
    const node = {
      assetId: middlewareAssetId,
      localId: 3,
      kind: MiddlewareCorporateActionKind.IssuerNotice,
      declarationDate: '2026-01-01T00:00:00',
      recordDate: '2026-02-01T00:00:00',
      details: 'description',
      targetIdentities: ['someDid'],
      targetTreatment: 'Include',
      defaultWithholdingTax: '150000',
      didWithholdingTax: [{ did: 'otherDid', tax: '20000' }],
      corporateBallots: { totalCount: 1 },
      distributions: { totalCount: 0 },
      createdEvent: {
        eventIdx: 1,
        block: { blockId: 5, hash: '0x05', datetime: '2026-01-01T00:00:00' },
      },
    };
    let assetIdSpy: jest.SpyInstance;

    beforeEach(() => {
      assetIdSpy = jest
        .spyOn(utilsInternalModule, 'getAssetIdForMiddleware')
        .mockResolvedValue(middlewareAssetId);
    });

    afterEach(() => {
      assetIdSpy.mockRestore();
    });

    it('should list the Corporate Actions of every kind', async () => {
      dsMockUtils.createApolloQueryMock(corporateActionsQuery({ assetId: middlewareAssetId }), {
        corporateActions: {
          totalCount: 30,
          nodes: [
            node,
            {
              ...node,
              kind: MiddlewareCorporateActionKind.PredictableBenefit,
              recordDate: null,
              details: null,
              targetIdentities: null,
              targetTreatment: null,
              defaultWithholdingTax: null,
              didWithholdingTax: null,
              corporateBallots: { totalCount: 0 },
              distributions: { totalCount: 1 },
            },
          ],
        },
      });

      const { data, next, count } = await corporateActions.get();
      const [ballot, distribution] = data;

      expect(ballot).toEqual(
        expect.objectContaining({
          kind: CorporateActionKind.IssuerNotice,
          recordDate: new Date('2026-02-01T00:00:00Z'),
          hasBallot: true,
          hasDistribution: false,
          createdAt: expect.objectContaining({ blockNumber: new BigNumber(5) }),
        })
      );
      expect(ballot!.corporateAction.id).toEqual(new BigNumber(3));
      expect(ballot!.corporateAction.description).toBe('description');
      expect(ballot!.corporateAction.targets).toEqual({
        identities: [expect.objectContaining({ did: 'someDid' })],
        treatment: TargetTreatment.Include,
      });
      expect(ballot!.corporateAction.defaultTaxWithholding).toEqual(new BigNumber(15));
      expect(ballot!.corporateAction.taxWithholdings).toEqual([
        { identity: expect.objectContaining({ did: 'otherDid' }), percentage: new BigNumber(2) },
      ]);
      expect(distribution).toEqual(
        expect.objectContaining({
          kind: CorporateActionKind.PredictableBenefit,
          recordDate: null,
          hasBallot: false,
          hasDistribution: true,
        })
      );
      expect(distribution!.corporateAction.description).toBe('');
      expect(distribution!.corporateAction.targets).toEqual({
        identities: [],
        treatment: TargetTreatment.Exclude,
      });
      expect(distribution!.corporateAction.defaultTaxWithholding).toEqual(new BigNumber(0));
      expect(next).toEqual(new BigNumber(2));
      expect(count).toEqual(new BigNumber(30));
    });

    it('should filter by kind, page and order them', async () => {
      dsMockUtils.createApolloQueryMock(
        corporateActionsQuery(
          { assetId: middlewareAssetId, kind: MiddlewareCorporateActionKind.Other },
          new BigNumber(1),
          new BigNumber(0),
          CorporateActionsOrderBy.LocalIdAsc
        ),
        { corporateActions: { totalCount: 0, nodes: [] } }
      );

      expect(
        await corporateActions.get({
          kind: CorporateActionKind.Other,
          size: new BigNumber(1),
          start: new BigNumber(0),
          orderBy: CorporateActionsOrderBy.LocalIdAsc,
        })
      ).toEqual({ data: [], next: null, count: new BigNumber(0) });
    });
  });

  describe('method: setDefaultConfig', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const targets = {
        identities: ['someDid'],
        treatment: TargetTreatment.Exclude,
      };
      const defaultTaxWithholding = new BigNumber(15);
      const taxWithholdings = [
        {
          identity: 'someDid',
          percentage: new BigNumber(20),
        },
      ];
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith(
          {
            args: { asset, targets, taxWithholdings, defaultTaxWithholding },
            transformer: undefined,
          },
          context,
          {}
        )
        .mockResolvedValue(expectedTransaction);

      const tx = await corporateActions.setDefaultConfig({
        targets,
        taxWithholdings,
        defaultTaxWithholding,
      });

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: setIdentityTaxWithholding', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = { identity: 'someDid', percentage: new BigNumber(20) };
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { asset, ...args }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await corporateActions.setIdentityTaxWithholding(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: remove', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;
      const corporateAction = new BigNumber(100);

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { corporateAction, asset }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await corporateActions.remove({ corporateAction });

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: getAgents', () => {
    it('should retrieve a list of agent Identities', async () => {
      const did = 'someDid';
      const otherDid = 'otherDid';
      const fakeAssetId = '0x9999';

      dsMockUtils.createQueryMock('externalAgents', 'groupOfAgent', {
        entries: [
          tuple(
            [dsMockUtils.createMockAssetId(fakeAssetId), dsMockUtils.createMockIdentityId(did)],
            dsMockUtils.createMockOption(dsMockUtils.createMockAgentGroup('PolymeshV1CAA'))
          ),
          tuple(
            [
              dsMockUtils.createMockAssetId(fakeAssetId),
              dsMockUtils.createMockIdentityId(otherDid),
            ],
            dsMockUtils.createMockOption(dsMockUtils.createMockAgentGroup('PolymeshV1PIA'))
          ),
        ],
      });

      const result = await corporateActions.getAgents();

      expect(result).toEqual([expect.objectContaining({ did })]);
    });
  });

  describe('method: getDefaultConfig', () => {
    it("should retrieve the Asset's Corporate Actions Default Config", async () => {
      const dids = ['someDid', 'otherDid'];
      const defaultTaxWithholding = new BigNumber(10);

      dsMockUtils.createQueryMock('corporateAction', 'defaultTargetIdentities');
      dsMockUtils.createQueryMock('corporateAction', 'defaultWithholdingTax');
      dsMockUtils.createQueryMock('corporateAction', 'didWithholdingTax');

      dsMockUtils.getQueryMultiMock().mockResolvedValue([
        dsMockUtils.createMockTargetIdentities({
          identities: dids,
          treatment: 'Include',
        }),
        dsMockUtils.createMockPermill(new BigNumber(10 * 10000)),
        [
          [
            dsMockUtils.createMockIdentityId(dids[0]),
            dsMockUtils.createMockPermill(new BigNumber(15 * 10000)),
          ],
        ],
      ]);

      const result = await corporateActions.getDefaultConfig();

      expect(result).toEqual({
        targets: {
          identities: dids.map(did => expect.objectContaining({ did })),
          treatment: TargetTreatment.Include,
        },
        defaultTaxWithholding,
        taxWithholdings: [
          {
            identity: expect.objectContaining({ did: dids[0] }),
            percentage: new BigNumber(15),
          },
        ],
      });
    });
  });

  describe('method: initiate', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = { id: 'bar' } as unknown as InitiateCorporateActionParams;

      const expectedTransaction =
        'someTransaction' as unknown as PolymeshTransaction<CorporateAction>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { asset, ...args }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await corporateActions.initiate(args);

      expect(tx).toBe(expectedTransaction);
    });
  });
});
