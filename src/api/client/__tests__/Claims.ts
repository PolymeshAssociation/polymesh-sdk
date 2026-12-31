import { Option } from '@polkadot/types';
import {
  PolymeshPrimitivesIdentityClaim,
  PolymeshPrimitivesIdentityClaimClaimType,
  PolymeshPrimitivesIdentityId,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { Claims } from '~/api/client/Claims';
import { Context, PolymeshTransaction } from '~/internal';
import {
  claimsGroupingQuery,
  claimsQuery,
  customClaimTypeQuery,
} from '~/middleware/queries/claims';
import {
  Claim,
  ClaimsOrderBy,
  ClaimTypeEnum,
  CustomClaimType as MiddlewareCustomClaimType,
} from '~/middleware/types';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import {
  ClaimData,
  ClaimOperation,
  ClaimTarget,
  ClaimType,
  CountryCode,
  IdentityWithClaims,
  ResultSet,
  Scope,
  ScopeType,
} from '~/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Identity',
  require('~/testUtils/mocks/entities').mockIdentityModule('~/api/entities/Identity')
);
jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

describe('Claims Class', () => {
  let context: Mocked<Context>;
  let claims: Claims;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    procedureMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    claims = new Claims(context);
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

  describe('method: getIssuedClaims', () => {
    it('should return a list of issued claims', async () => {
      const target = 'someDid';
      const getIdentityClaimsFromMiddleware: ResultSet<ClaimData> = {
        data: [
          {
            target: entityMockUtils.getIdentityInstance({ did: target }),
            issuer: entityMockUtils.getIdentityInstance({ did: 'otherDid' }),
            issuedAt: new Date(),
            lastUpdatedAt: new Date(),
            expiry: null,
            claim: {
              type: ClaimType.Accredited,
              scope: { type: ScopeType.Asset, value: '0x12341234123412341234123412341234' },
            },
          },
        ],
        next: new BigNumber(1),
        count: new BigNumber(1),
      };

      dsMockUtils.configureMocks({
        contextOptions: {
          getIdentityClaimsFromMiddleware,
        },
      });
      let result = await claims.getIssuedClaims();
      expect(result).toEqual(getIdentityClaimsFromMiddleware);

      result = await claims.getIssuedClaims({ target });
      expect(result).toEqual(getIdentityClaimsFromMiddleware);
    });
  });

  describe('method: getClaims', () => {
    const node = {
      targetId: 'someTarget',
      issuerId: 'someIssuer',
      issuanceDate: '1589816265000',
      lastUpdateDate: '1589816265000',
      expiry: null,
      type: ClaimTypeEnum.Accredited,
      jurisdiction: null,
      scope: { type: ScopeType.Identity, value: 'someScope' },
      cddId: null,
      customClaimTypeId: null,
    };

    it('should list the claims, the latest first', async () => {
      dsMockUtils.createApolloQueryMock(
        claimsQuery({ includeExpired: true }, undefined, undefined, [
          ClaimsOrderBy.CreatedEventIdDesc,
          ClaimsOrderBy.IdDesc,
        ]),
        { claims: { totalCount: 30, nodes: [node] } }
      );

      const { data, next, count } = await claims.getClaims();

      expect(data).toEqual([
        expect.objectContaining({
          target: expect.objectContaining({ did: 'someTarget' }),
          issuer: expect.objectContaining({ did: 'someIssuer' }),
          claim: {
            type: ClaimType.Accredited,
            scope: { type: ScopeType.Identity, value: 'someScope' },
          },
        }),
      ]);
      expect(next).toEqual(new BigNumber(1));
      expect(count).toEqual(new BigNumber(30));
    });

    it('should filter and order them', async () => {
      dsMockUtils.createApolloQueryMock(
        claimsQuery(
          {
            dids: ['someTarget'],
            trustedClaimIssuers: ['someIssuer'],
            scope: { type: ScopeType.Identity, value: 'someScope' },
            claimTypes: [ClaimTypeEnum.Accredited],
            includeExpired: true,
          },
          new BigNumber(1),
          new BigNumber(0),
          ClaimsOrderBy.ExpiryAsc
        ),
        { claims: { totalCount: 1, nodes: [node] } }
      );

      const { count } = await claims.getClaims({
        targets: ['someTarget'],
        issuers: [entityMockUtils.getIdentityInstance({ did: 'someIssuer' })],
        scope: { type: ScopeType.Identity, value: 'someScope' },
        claimTypes: [ClaimType.Accredited],
        orderBy: ClaimsOrderBy.ExpiryAsc,
        size: new BigNumber(1),
        start: new BigNumber(0),
      });

      expect(count).toEqual(new BigNumber(1));
    });

    it('should not read every claim when given no targets, issuers or types', async () => {
      const none = { data: [], next: null, count: new BigNumber(0) };

      expect(await claims.getClaims({ targets: [] })).toEqual(none);
      expect(await claims.getClaims({ issuers: [] })).toEqual(none);
      expect(await claims.getClaims({ claimTypes: [] })).toEqual(none);
      expect(context.queryMiddleware).not.toHaveBeenCalled();
    });
  });

  describe('method: getIdentitiesWithClaims', () => {
    beforeAll(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(2023, 4, 17));
    });

    afterAll(() => {
      jest.useRealTimers();
    });

    it('should return an empty page without reading claims when the page has no target', async () => {
      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      let result = await claims.getIdentitiesWithClaims({ targets: [] });

      expect(result).toEqual({ data: [], next: null, count: new BigNumber(0) });

      result = await claims.getIdentitiesWithClaims({
        targets: ['someTargetDid'],
        start: new BigNumber(1),
      });

      expect(result).toEqual({ data: [], next: null, count: new BigNumber(1) });
      expect(context.queryMiddleware).not.toHaveBeenCalled();
    });

    it('should return a list2 of Identities with claims associated to them', async () => {
      const targetDid = 'someTargetDid';
      const issuerDid = 'someIssuerDid';
      const date = 1589816265000;
      const customerDueDiligenceType = ClaimTypeEnum.CustomerDueDiligence;
      const cddId = 'someCddId';
      const claimData = {
        type: ClaimTypeEnum.CustomerDueDiligence,
        id: cddId,
      };

      const expectedClaims = [
        expect.objectContaining({
          identity: expect.objectContaining({ did: targetDid }),
          claims: expect.arrayContaining([
            expect.objectContaining({
              target: expect.objectContaining({ did: targetDid }),
              issuer: expect.objectContaining({ did: issuerDid }),
              expiry: new Date(date),
              claim: claimData,
            }),
            expect.objectContaining({
              target: expect.objectContaining({ did: targetDid }),
              issuer: expect.objectContaining({ did: issuerDid }),
              expiry: null,
              claim: claimData,
            }),
          ]),
        }),
      ];

      const commonClaimData = {
        targetId: targetDid,
        issuerId: issuerDid,
        issuanceDate: date,
        lastUpdateDate: date,
      };
      const claimsQueryResponse = {
        nodes: [
          {
            ...commonClaimData,
            expiry: date,
            type: customerDueDiligenceType,
            cddId,
          },
          {
            ...commonClaimData,
            expiry: null,
            type: customerDueDiligenceType,
            cddId,
          },
        ],
        totalCount: 2,
      };

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      dsMockUtils.createApolloQueryMock(
        claimsQuery(
          {
            dids: [targetDid],
            trustedClaimIssuers: [issuerDid],
            claimTypes: [ClaimTypeEnum.CustomerDueDiligence],
            includeExpired: false,
            scope: undefined,
          },
          new BigNumber(100),
          new BigNumber(0)
        ),
        {
          claims: claimsQueryResponse,
        }
      );

      let result = await claims.getIdentitiesWithClaims({
        targets: [targetDid],
        trustedClaimIssuers: [issuerDid],
        claimTypes: [ClaimType.CustomerDueDiligence],
        includeExpired: false,
        size: new BigNumber(1),
        start: new BigNumber(0),
      });

      expect(result.data).toEqual(expect.arrayContaining(expectedClaims));
      expect(result.count).toEqual(new BigNumber(1));
      expect(result.next).toBeNull();

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: claimsGroupingQuery({
            includeExpired: true,
          }),
          returnData: {
            claims: {
              groupedAggregates: [
                {
                  keys: [targetDid],
                },
              ],
            },
          },
        },
        {
          query: claimsQuery(
            {
              dids: [targetDid],
              includeExpired: true,
            },
            new BigNumber(100),
            new BigNumber(0)
          ),
          returnData: {
            claims: claimsQueryResponse,
          },
        },
      ]);

      result = await claims.getIdentitiesWithClaims();

      expect(result.data).toEqual(expect.arrayContaining(expectedClaims));
      expect(result.count).toEqual(new BigNumber(1));
      expect(result.next).toBeNull();
    });

    it('should return a list of Identities with claims associated to them filtered by scope', async () => {
      const targetDid = 'someTargetDid';
      const issuerDid = 'someIssuerDid';
      const scope: Scope = { type: ScopeType.Asset, value: '0x12341234123412341234123412341234' };
      const formattedScope: Scope = {
        type: ScopeType.Asset,
        value: '12341234-1234-1234-1234-123412341234',
      };
      jest.spyOn(utilsConversionModule, 'scopeToMiddlewareScope').mockResolvedValue(scope);
      const date = 1589816265000;
      const accreditedType = ClaimTypeEnum.Accredited;
      const expectedClaimData = expect.objectContaining({
        type: ClaimTypeEnum.Accredited,
        scope: formattedScope,
      });

      const expectedClaims = [
        expect.objectContaining({
          identity: expect.objectContaining({ did: targetDid }),
          claims: expect.arrayContaining([
            expect.objectContaining({
              target: expect.objectContaining({ did: targetDid }),
              issuer: expect.objectContaining({ did: issuerDid }),
              issuedAt: new Date(date),
              lastUpdatedAt: new Date(date),
              expiry: new Date(date),
              claim: expectedClaimData,
            }),
            expect.objectContaining({
              target: expect.objectContaining({ did: targetDid }),
              issuer: expect.objectContaining({ did: issuerDid }),
              issuedAt: new Date(date),
              lastUpdatedAt: new Date(date),
              expiry: null,
              claim: expectedClaimData,
            }),
          ]),
        }),
      ];
      const commonClaimData = {
        targetId: targetDid,
        issuerId: issuerDid,
        issuanceDate: date,
        lastUpdateDate: date,
      };
      const claimsQueryResponse = {
        nodes: [
          {
            ...commonClaimData,
            expiry: date,
            type: accreditedType,
            scope: {
              type: 'Asset',
              assetId: '0x12341234123412341234123412341234',
              value: 'TICKER',
            },
          },
          {
            ...commonClaimData,
            expiry: null,
            type: accreditedType,
            scope: {
              type: 'Asset',
              assetId: '0x12341234123412341234123412341234',
              value: 'TICKER',
            },
          },
        ],
        totalCount: 2,
      };

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      dsMockUtils.createApolloQueryMock(
        claimsQuery(
          {
            dids: [targetDid],
            scope: { type: 'Asset', value: '0x12341234123412341234123412341234' },
            trustedClaimIssuers: [issuerDid],
            claimTypes: [ClaimTypeEnum.Accredited],
            includeExpired: false,
          },
          new BigNumber(100),
          new BigNumber(0)
        ),
        {
          claims: claimsQueryResponse,
        }
      );

      const result = await claims.getIdentitiesWithClaims({
        targets: [targetDid],
        trustedClaimIssuers: [issuerDid],
        scope,
        claimTypes: [ClaimType.Accredited],
        includeExpired: false,
        size: new BigNumber(1),
        start: new BigNumber(0),
      });

      expect(result.data).toEqual(expect.arrayContaining(expectedClaims));
      expect(result.count).toEqual(new BigNumber(1));
      expect(result.next).toBeNull();
    });
  });

  describe('method: addClaims', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const targets: ClaimTarget[] = [
        {
          target: 'someDid',
          claim: {
            type: ClaimType.Accredited,
            scope: { type: ScopeType.Identity, value: 'someDid' },
          },
        },
      ];

      const args = { claims: targets };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith(
          { args: { ...args, operation: ClaimOperation.Add }, transformer: undefined },
          context,
          {}
        )
        .mockResolvedValue(expectedTransaction);

      const tx = await claims.addClaims(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: editClaims', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const targets: ClaimTarget[] = [
        {
          target: 'someDid',
          claim: {
            type: ClaimType.Accredited,
            scope: { type: ScopeType.Identity, value: 'someDid' },
          },
        },
      ];

      const args = { claims: targets };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith(
          { args: { ...args, operation: ClaimOperation.Edit }, transformer: undefined },
          context,
          {}
        )
        .mockResolvedValue(expectedTransaction);

      const tx = await claims.editClaims(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: revokeClaims', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const targets: ClaimTarget[] = [
        {
          target: 'someDid',
          claim: {
            type: ClaimType.Accredited,
            scope: { type: ScopeType.Identity, value: 'someDid' },
          },
        },
      ];

      const args = { claims: targets };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith(
          { args: { ...args, operation: ClaimOperation.Revoke }, transformer: undefined },
          context,
          {}
        )
        .mockResolvedValue(expectedTransaction);

      const tx = await claims.revokeClaims(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: getClaimScopes', () => {
    it('should return a list of scopes and asset IDs', async () => {
      const target = 'someTarget';
      const someDid = 'someDid';
      const fakeClaimData = [
        {
          claim: {
            type: ClaimType.Jurisdiction,
            scope: {
              type: ScopeType.Identity,
              value: someDid,
            },
          },
        },
        {
          claim: {
            type: ClaimType.Jurisdiction,
            scope: {
              type: ScopeType.Asset,
              value: '0x12341234123412341234123412341234',
            },
          },
        },
      ] as ClaimData[];

      dsMockUtils.configureMocks({
        contextOptions: {
          did: target,
          getIdentityClaimsFromChain: fakeClaimData,
          middlewareAvailable: false,
        },
      });

      let result = await claims.getClaimScopes({ target });

      expect(result[0]!.assetId).toBeUndefined();
      expect(result[0]!.scope).toEqual({ type: ScopeType.Identity, value: someDid });

      result = await claims.getClaimScopes();

      expect(result).toHaveLength(2);
    });

    it('should return a list of scopes and asset IDs with middleware enabled', async () => {
      const target = 'someTarget';
      const someDid = 'someDid';
      const assetId = '0x12341234123412341234123412341234';

      const fakeClaimData = [
        {
          claim: {
            type: ClaimType.Jurisdiction,
            scope: {
              type: ScopeType.Identity,
              value: someDid,
            },
          },
        },
        {
          claim: {
            type: ClaimType.Jurisdiction,
            scope: {
              type: ScopeType.Asset,
              value: '0x12341234123412341234123412341234',
            },
          },
        },
      ] as ClaimData[];

      dsMockUtils.configureMocks({
        contextOptions: {
          did: target,
          getIdentityClaimsFromChain: fakeClaimData,
          middlewareAvailable: true,
        },
      });

      const getIdentitiesWithClaimsSpy = jest.spyOn(claims, 'getIdentitiesWithClaims');

      const next = new BigNumber(4);

      when(getIdentitiesWithClaimsSpy)
        .calledWith({
          targets: [target],
          includeExpired: false,
          start: new BigNumber(0),
          size: new BigNumber(DEFAULT_GQL_PAGE_SIZE),
        })
        .mockResolvedValue({
          data: [
            {
              identity: entityMockUtils.getIdentityInstance({ did: someDid }),
              claims: [
                {
                  target: entityMockUtils.getIdentityInstance({ did: target }),
                  issuer: entityMockUtils.getIdentityInstance({ did: someDid }),
                  issuedAt: new Date(),
                  lastUpdatedAt: new Date(),
                  expiry: new Date(),
                  claim: {
                    type: ClaimType.Custom,
                    customClaimTypeId: new BigNumber(1),
                    scope: {
                      type: ScopeType.Identity,
                      value: someDid,
                    },
                  },
                },
              ],
            },
            {
              identity: entityMockUtils.getIdentityInstance({ did: someDid }),
              claims: [
                {
                  target: entityMockUtils.getIdentityInstance({ did: target }),
                  issuer: entityMockUtils.getIdentityInstance({ did: someDid }),
                  issuedAt: new Date(),
                  lastUpdatedAt: new Date(),
                  expiry: new Date(),
                  claim: {
                    type: ClaimType.Custom,
                    customClaimTypeId: new BigNumber(1),
                    scope: {
                      type: ScopeType.Asset,
                      value: assetId,
                    },
                  },
                },
              ],
            },
            {
              identity: entityMockUtils.getIdentityInstance({ did: someDid }),
              claims: [
                {
                  target: entityMockUtils.getIdentityInstance({ did: target }),
                  issuer: entityMockUtils.getIdentityInstance({ did: someDid }),
                  issuedAt: new Date(),
                  lastUpdatedAt: new Date(),
                  expiry: new Date(),
                  claim: {
                    type: ClaimType.Custom,
                    customClaimTypeId: new BigNumber(1),
                    scope: undefined,
                  },
                },
              ],
            },
          ],
          next,
          count: new BigNumber(6),
        });

      when(getIdentitiesWithClaimsSpy)
        .calledWith({
          targets: [target],
          includeExpired: false,
          start: next,
          size: new BigNumber(DEFAULT_GQL_PAGE_SIZE),
        })
        .mockResolvedValue({
          data: [
            {
              identity: entityMockUtils.getIdentityInstance({ did: someDid }),
              claims: [
                {
                  target: entityMockUtils.getIdentityInstance({ did: target }),
                  issuer: entityMockUtils.getIdentityInstance({ did: someDid }),
                  issuedAt: new Date(),
                  lastUpdatedAt: new Date(),
                  expiry: new Date(),
                  claim: {
                    type: ClaimType.Custom,
                    customClaimTypeId: new BigNumber(1),
                    scope: {
                      type: ScopeType.Identity,
                      value: someDid,
                    },
                  },
                },
              ],
            },
            {
              identity: entityMockUtils.getIdentityInstance({ did: someDid }),
              claims: [
                {
                  target: entityMockUtils.getIdentityInstance({ did: target }),
                  issuer: entityMockUtils.getIdentityInstance({ did: someDid }),
                  issuedAt: new Date(),
                  lastUpdatedAt: new Date(),
                  expiry: new Date(),
                  claim: {
                    type: ClaimType.Custom,
                    customClaimTypeId: new BigNumber(1),
                    scope: {
                      type: ScopeType.Asset,
                      value: assetId,
                    },
                  },
                },
              ],
            },
            {
              identity: entityMockUtils.getIdentityInstance({ did: someDid }),
              claims: [
                {
                  target: entityMockUtils.getIdentityInstance({ did: target }),
                  issuer: entityMockUtils.getIdentityInstance({ did: someDid }),
                  issuedAt: new Date(),
                  lastUpdatedAt: new Date(),
                  expiry: new Date(),
                  claim: {
                    type: ClaimType.Custom,
                    customClaimTypeId: new BigNumber(1),
                    scope: undefined,
                  },
                },
              ],
            },
          ],
          next: new BigNumber(0),
          count: new BigNumber(6),
        });

      const result = await claims.getClaimScopes({ target });

      expect(result[0]!.assetId).toBeUndefined();
      expect(result[0]!.scope).toEqual({ type: ScopeType.Identity, value: someDid });
      expect(result[1]!.assetId).toEqual(assetId);
      expect(result[1]!.scope).toEqual({ type: ScopeType.Asset, value: assetId });
      expect(result).toHaveLength(2);
      expect(getIdentitiesWithClaimsSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('method: getTargetingClaims', () => {
    beforeAll(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(2023, 4, 17));
    });

    afterAll(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it('should return an empty page without reading claims when the page has no issuer', async () => {
      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      const result = await claims.getTargetingClaims({
        target: 'someDid',
        trustedClaimIssuers: [],
      });

      expect(result).toEqual({ data: [], next: null, count: new BigNumber(0) });
      expect(context.queryMiddleware).not.toHaveBeenCalled();
    });

    it('should return a list of claims issued with an Identity as target', async () => {
      const did = 'someDid';
      const issuerDid = 'someIssuerDid';
      const date = 1589816265000;
      const scope = { type: ScopeType.Custom, value: 'someValue' };
      const claim = {
        target: entityMockUtils.getIdentityInstance({ did }),
        issuer: entityMockUtils.getIdentityInstance({ did: issuerDid }),
        issuedAt: new Date(date),
        lastUpdatedAt: new Date(date),
      };
      const fakeClaims: IdentityWithClaims[] = [
        {
          identity: entityMockUtils.getIdentityInstance({ did }),
          claims: [
            {
              ...claim,
              expiry: new Date(date),
              claim: {
                type: ClaimType.CustomerDueDiligence,
                id: 'someCddId',
              },
            },
          ],
        },
      ];

      const claimsQueryResponse = {
        nodes: [
          {
            targetId: did,
            issuerId: issuerDid,
            issuanceDate: date,
            lastUpdateDate: date,
            expiry: date,
            type: ClaimTypeEnum.CustomerDueDiligence,
          },
        ],
        totalCount: 1,
      };

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      when(jest.spyOn(utilsConversionModule, 'toIdentityWithClaimsArray'))
        .calledWith(claimsQueryResponse.nodes as unknown as Claim[], context, 'issuerId')
        .mockReturnValue(fakeClaims);

      dsMockUtils.createApolloQueryMock(
        claimsQuery(
          {
            dids: [did],
            scope,
            trustedClaimIssuers: [issuerDid],
            includeExpired: false,
          },
          new BigNumber(100),
          new BigNumber(0)
        ),
        {
          claims: claimsQueryResponse,
        }
      );

      let result = await claims.getTargetingClaims({
        target: did,
        trustedClaimIssuers: [issuerDid],
        scope,
        includeExpired: false,
        size: new BigNumber(1),
        start: new BigNumber(0),
      });

      expect(result.data).toEqual(fakeClaims);
      expect(result.count).toEqual(new BigNumber(1));
      expect(result.next).toBeNull();

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: claimsGroupingQuery(
            {
              dids: ['someDid'],
              includeExpired: true,
            },
            ClaimsOrderBy.IssuerIdAsc,
            'ISSUER_ID'
          ),
          returnData: {
            claims: {
              groupedAggregates: [
                {
                  keys: [issuerDid],
                },
              ],
            },
          },
        },
        {
          query: claimsQuery(
            {
              dids: ['someDid'],
              trustedClaimIssuers: [issuerDid],
              includeExpired: true,
            },
            new BigNumber(100),
            new BigNumber(0)
          ),
          returnData: {
            claims: claimsQueryResponse,
          },
        },
      ]);

      result = await claims.getTargetingClaims();

      expect(result.data).toEqual(fakeClaims);
      expect(result.count).toEqual(new BigNumber(1));
      expect(result.next).toBeNull();
    });

    it('should return a list of claims issued with an Identity as target from chain', async () => {
      const target = 'someTarget';
      const issuer = 'someIssuer';
      const otherIssuer = 'otherIssuer';

      const scope = {
        type: ScopeType.Identity,
        value: 'someIdentityScope',
      };

      const issuer1 = entityMockUtils.getIdentityInstance({ did: issuer });
      issuer1.isEqual = jest.fn();
      when(issuer1.isEqual).calledWith(issuer1).mockReturnValue(true);
      const issuer2 = entityMockUtils.getIdentityInstance({ did: issuer });
      issuer2.isEqual = jest.fn();
      when(issuer2.isEqual).calledWith(issuer1).mockReturnValue(true);
      const issuer3 = entityMockUtils.getIdentityInstance({ did: otherIssuer });
      issuer3.isEqual = jest.fn();
      when(issuer3.isEqual).calledWith(issuer3).mockReturnValue(true);

      const identityClaims: ClaimData[] = [
        {
          target: entityMockUtils.getIdentityInstance({ did: target }),
          issuer: issuer1,
          issuedAt: new Date(),
          lastUpdatedAt: new Date(),
          expiry: null,
          claim: {
            type: ClaimType.Accredited,
            scope,
          },
        },
        {
          target: entityMockUtils.getIdentityInstance({ did: target }),
          issuer: issuer2,
          issuedAt: new Date(),
          lastUpdatedAt: new Date(),
          expiry: null,
          claim: {
            type: ClaimType.Affiliate,
            scope,
          },
        },
        {
          target: entityMockUtils.getIdentityInstance({ did: target }),
          issuer: issuer3,
          issuedAt: new Date(),
          lastUpdatedAt: new Date(),
          expiry: null,
          claim: {
            type: ClaimType.Accredited,
            scope,
          },
        },
      ];

      dsMockUtils.configureMocks({
        contextOptions: {
          middlewareAvailable: false,
          getIdentityClaimsFromChain: identityClaims,
        },
      });

      let result = await claims.getTargetingClaims({
        target,
      });

      expect(result.data).toHaveLength(2);
      expect(result.data[0]!.identity.did).toEqual(issuer);
      expect(result.data[0]!.claims).toHaveLength(2);
      expect(result.data[0]!.claims[0]!.claim).toEqual(identityClaims[0]!.claim);
      expect(result.data[0]!.claims[1]!.claim).toEqual(identityClaims[1]!.claim);
      expect(result.data[1]!.identity.did).toEqual(otherIssuer);
      expect(result.data[1]!.claims).toHaveLength(1);
      expect(result.data[1]!.claims[0]!.claim).toEqual(identityClaims[2]!.claim);

      result = await claims.getTargetingClaims({
        target,
        trustedClaimIssuers: ['trusted'],
      });

      expect(result.data).toHaveLength(2);
    });
  });

  describe('method: getClaimsFromChain', () => {
    const target = 'targetDid';
    const issuer = 'issuerDid';
    const scope: Scope = { type: ScopeType.Identity, value: 'scopeDid' };
    const issuedAt = new Date('2026-01-01');
    const lastUpdatedAt = new Date('2026-02-01');
    const expiry = new Date('2020-01-01');
    // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
    const toMoment = (date: Date) => dsMockUtils.createMockMoment(new BigNumber(date.getTime()));
    const toRawClaim = (
      claim: Parameters<typeof dsMockUtils.createMockClaim>[0],
      expiresAt?: Date
    ): Option<PolymeshPrimitivesIdentityClaim> =>
      dsMockUtils.createMockOption(
        dsMockUtils.createMockIdentityClaim({
          claimIssuer: dsMockUtils.createMockIdentityId(issuer),
          issuanceDate: toMoment(issuedAt),
          lastUpdateDate: toMoment(lastUpdatedAt),
          expiry: dsMockUtils.createMockOption(expiresAt ? toMoment(expiresAt) : null),
          claim: dsMockUtils.createMockClaim(claim),
        })
      );
    const rawScope = dsMockUtils.createMockScope({
      Identity: dsMockUtils.createMockIdentityId(scope.value),
    });

    beforeEach(() => {
      jest
        .spyOn(utilsConversionModule, 'stringToIdentityId')
        .mockImplementation(did => `raw-${did}` as unknown as PolymeshPrimitivesIdentityId);
      jest
        .spyOn(utilsConversionModule, 'claimTypeToMeshClaimType')
        .mockImplementation(type => type as unknown as PolymeshPrimitivesIdentityClaimClaimType);
      jest.spyOn(utilsConversionModule, 'scopeToMeshScope').mockResolvedValue(rawScope);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should return each claim, with `null` for one that does not exist', async () => {
      const claimsMock = dsMockUtils.createQueryMock('identity', 'claims', {
        multi: [
          toRawClaim(
            { Jurisdiction: [dsMockUtils.createMockCountryCode(CountryCode.Ca), rawScope] },
            expiry
          ),
          dsMockUtils.createMockOption(),
          toRawClaim({
            Custom: [dsMockUtils.createMockU32(new BigNumber(1)), dsMockUtils.createMockOption()],
          }),
        ],
      });
      const customClaimTypeId = new BigNumber(1);
      const dates = { issuedAt, lastUpdatedAt };
      const dids = {
        target: expect.objectContaining({ did: target }),
        issuer: expect.objectContaining({ did: issuer }),
      };

      const result = await claims.getClaimsFromChain({
        claims: [
          { target, issuer, claim: { type: ClaimType.Jurisdiction, scope } },
          {
            target: entityMockUtils.getIdentityInstance({ did: target }),
            issuer: entityMockUtils.getIdentityInstance({ did: issuer }),
            claim: { type: ClaimType.CustomerDueDiligence },
          },
          { target, issuer, claim: { type: ClaimType.Custom, customClaimTypeId } },
        ],
      });

      expect(result).toEqual([
        {
          ...dids,
          ...dates,
          expiry,
          claim: { type: ClaimType.Jurisdiction, code: CountryCode.Ca, scope },
        },
        null,
        {
          ...dids,
          ...dates,
          expiry: null,
          claim: { type: ClaimType.Custom, customClaimTypeId, scope: undefined },
        },
      ]);

      const rawTarget = `raw-${target}`;
      const rawIssuer = `raw-${issuer}`;

      expect(claimsMock.multi).toHaveBeenCalledWith([
        [
          { target: rawTarget, claimType: ClaimType.Jurisdiction },
          { issuer: rawIssuer, scope: rawScope },
        ],
        [
          { target: rawTarget, claimType: ClaimType.CustomerDueDiligence },
          { issuer: rawIssuer, scope: null },
        ],
        [
          { target: rawTarget, claimType: { type: ClaimType.Custom, customClaimTypeId } },
          { issuer: rawIssuer, scope: null },
        ],
      ]);
    });

    it('should not read the chain for an empty list', async () => {
      const claimsMock = dsMockUtils.createQueryMock('identity', 'claims', { multi: [] });

      await expect(claims.getClaimsFromChain({ claims: [] })).resolves.toEqual([]);
      expect(claimsMock.multi).not.toHaveBeenCalled();
    });
  });

  describe('method: registerCustomClaimType', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        name: 'someClaimTypeName',
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<BigNumber>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await claims.registerCustomClaimType(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: getCustomClaimTypeByName', () => {
    const name = 'custom-claim-type';
    const id = new BigNumber(12);
    const rawId = dsMockUtils.createMockU32(id);

    beforeEach(() => {
      jest.spyOn(utilsConversionModule, 'u32ToBigNumber').mockClear().mockReturnValue(id);
      jest.spyOn(utilsConversionModule, 'bytesToString').mockClear().mockReturnValue(name);
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should fetch custom claim type by name', async () => {
      dsMockUtils.createQueryMock('identity', 'customClaimsInverse', {
        returnValue: dsMockUtils.createMockOption(dsMockUtils.createMockOption(rawId)),
      });

      const result = await claims.getCustomClaimTypeByName(name);
      expect(result).toEqual({ id, name });
    });

    it('should return null if custom claim type name does not exist', async () => {
      dsMockUtils.createQueryMock('identity', 'customClaimsInverse', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockOption(dsMockUtils.createMockOption())
        ),
      });

      const result = await claims.getCustomClaimTypeByName(name);
      expect(result).toBeNull();
    });
  });

  describe('method: getCustomClaimTypeById', () => {
    const name = 'custom-claim-type';
    const id = new BigNumber(12);
    const rawId = dsMockUtils.createMockU32(id);

    beforeEach(() => {
      jest.spyOn(utilsConversionModule, 'bigNumberToU32').mockClear().mockReturnValue(rawId);
      jest.spyOn(utilsConversionModule, 'bytesToString').mockClear().mockReturnValue(name);
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should fetch custom claim type by id', async () => {
      dsMockUtils.createQueryMock('identity', 'customClaims', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockOption(dsMockUtils.createMockBytes(name))
        ),
      });

      const result = await claims.getCustomClaimTypeById(id);
      expect(result).toEqual({ id, name });
    });

    it('should return null if custom claim type id does not exist', async () => {
      dsMockUtils.createQueryMock('identity', 'customClaims', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockOption(dsMockUtils.createMockOption())
        ),
      });

      const result = await claims.getCustomClaimTypeById(id);
      expect(result).toBeNull();
    });
  });

  describe('method: getAllCustomClaimTypes', () => {
    beforeAll(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(2023, 4, 17));
    });

    afterAll(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it('should return a list of CustomClaimType(s)', async () => {
      const did = 'someDid';

      const customClaimsTypeQueryResponse = {
        nodes: [
          {
            id: '1',
            name: 'Some Claim Type',
            identityId: did,
          },
        ],
        totalCount: 1,
      };

      const customClaimsTypeTransformed = [
        {
          id: new BigNumber(1),
          name: 'Some Claim Type',
          did,
        },
      ];

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      when(jest.spyOn(utilsConversionModule, 'toCustomClaimTypeWithIdentity'))
        .calledWith(customClaimsTypeQueryResponse.nodes as MiddlewareCustomClaimType[])
        .mockReturnValue(customClaimsTypeTransformed);

      dsMockUtils.createApolloQueryMock(customClaimTypeQuery(new BigNumber(1), new BigNumber(0)), {
        customClaimTypes: customClaimsTypeQueryResponse,
      });

      const result = await claims.getAllCustomClaimTypes({
        size: new BigNumber(1),
        start: new BigNumber(0),
      });

      expect(result.data).toEqual(customClaimsTypeTransformed);
      expect(result.count).toEqual(new BigNumber(1));
      expect(result.next).toBeNull();
    });

    it('should return a list of CustomClaimType(s) using default pagination', async () => {
      const did = 'someDid';

      const customClaimsTypeQueryResponse = {
        nodes: [
          {
            id: '1',
            name: 'Some Claim Type',
            identityId: did,
          },
        ],
        totalCount: 1,
      };

      const customClaimsTypeTransformed = [
        {
          id: new BigNumber(1),
          name: 'Some Claim Type',
          did,
        },
      ];

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      when(jest.spyOn(utilsConversionModule, 'toCustomClaimTypeWithIdentity'))
        .calledWith(customClaimsTypeQueryResponse.nodes as MiddlewareCustomClaimType[])
        .mockReturnValue(customClaimsTypeTransformed);

      dsMockUtils.createApolloQueryMock(
        customClaimTypeQuery(new BigNumber(DEFAULT_GQL_PAGE_SIZE), new BigNumber(0)),
        {
          customClaimTypes: customClaimsTypeQueryResponse,
        }
      );

      const result = await claims.getAllCustomClaimTypes();

      expect(result.data).toEqual(customClaimsTypeTransformed);
      expect(result.count).toEqual(new BigNumber(1));
      expect(result.next).toBeNull();
    });

    it('should throw an error if Middleware is not available', async () => {
      dsMockUtils.configureMocks({ contextOptions: { middlewareAvailable: false } });

      await expect(
        claims.getAllCustomClaimTypes({ size: new BigNumber(1), start: new BigNumber(0) })
      ).rejects.toThrow('Cannot perform this action without an active middleware V2 connection');
    });
  });
});
