import { bool } from '@polkadot/types';
import {
  PolymeshPrimitivesSecondaryKeySignatory,
  PolymeshPrimitivesTicker,
} from '@polkadot/types/lookup';
import { AuthorizationType as MeshAuthorizationType } from '@polymeshassociation/polymesh-types/polkadot/polymesh';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { Context, Namespace } from '~/internal';
import { authorizationsQuery } from '~/middleware/queries/authorizations';
import { AuthorizationsOrderBy, AuthorizationStatusEnum, AuthTypeEnum } from '~/middleware/types';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { AuthorizationType, Identity, SignerValue } from '~/types';
import { hexToUuid } from '~/utils';
import { DUMMY_ACCOUNT_ID } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';

// eslint-disable-next-line import/order
import { Authorizations } from '../Authorizations';

jest.mock(
  '~/api/entities/Identity',
  require('~/testUtils/mocks/entities').mockIdentityModule('~/api/entities/Identity')
);
jest.mock(
  '~/api/entities/AuthorizationRequest',
  require('~/testUtils/mocks/entities').mockAuthorizationRequestModule(
    '~/api/entities/AuthorizationRequest'
  )
);

describe('Authorizations class', () => {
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
    expect(Authorizations.prototype).toBeInstanceOf(Namespace);
  });

  describe('method: getReceived', () => {
    let signerValueToSignatorySpy: jest.SpyInstance<
      PolymeshPrimitivesSecondaryKeySignatory,
      [SignerValue, Context]
    >;
    let booleanToBoolSpy: jest.SpyInstance<bool, [boolean, Context]>;
    let authorizationTypeToMeshAuthorizationTypeSpy: jest.SpyInstance<
      MeshAuthorizationType,
      [AuthorizationType, Context]
    >;

    afterAll(() => {
      jest.restoreAllMocks();
    });

    beforeAll(() => {
      signerValueToSignatorySpy = jest.spyOn(utilsConversionModule, 'signerValueToSignatory');
      booleanToBoolSpy = jest.spyOn(utilsConversionModule, 'booleanToBool');
      authorizationTypeToMeshAuthorizationTypeSpy = jest.spyOn(
        utilsConversionModule,
        'authorizationTypeToMeshAuthorizationType'
      );
    });

    it('should retrieve all pending authorizations received by the Identity', async () => {
      const did = 'someDid';
      const filter = AuthorizationType.RotatePrimaryKey;
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);
      const rawSignatory = dsMockUtils.createMockSignatory();
      const rawAuthorizationType = dsMockUtils.createMockAuthorizationType(filter);

      const authParams = [
        {
          authId: new BigNumber(1),
          expiry: null,
          data: {
            type: AuthorizationType.TransferAssetOwnership,
            value: '0x12341234123412341234123412341234',
          },
          target: identity,
          issuer: entityMockUtils.getIdentityInstance({ did: 'alice' }),
        } as const,
        {
          authId: new BigNumber(2),
          expiry: new Date('10/14/3040'),
          data: {
            type: AuthorizationType.TransferAssetOwnership,
            value: '0x12341234123412341234123412341234',
          },
          target: identity,
          issuer: entityMockUtils.getIdentityInstance({ did: 'bob' }),
        } as const,
      ];

      when(signerValueToSignatorySpy).mockReturnValue(rawSignatory);
      when(booleanToBoolSpy)
        .calledWith(true, context)
        .mockReturnValue(dsMockUtils.createMockBool(true));
      when(booleanToBoolSpy)
        .calledWith(false, context)
        .mockReturnValue(dsMockUtils.createMockBool(false));
      when(authorizationTypeToMeshAuthorizationTypeSpy)
        .calledWith(filter, context)
        .mockReturnValue(rawAuthorizationType);

      const fakeRpcAuthorizations = authParams.map(({ authId, expiry, issuer, data }) =>
        dsMockUtils.createMockAuthorization({
          authId: dsMockUtils.createMockU64(authId),
          expiry: dsMockUtils.createMockOption(
            expiry ? dsMockUtils.createMockMoment(new BigNumber(expiry.getTime())) : expiry
          ),
          authorizationData: dsMockUtils.createMockAuthorizationData({
            TransferAssetOwnership: dsMockUtils.createMockAssetId(data.value),
          }),
          authorizedBy: dsMockUtils.createMockIdentityId(issuer.did),
        })
      );

      dsMockUtils
        .createCallMock('identityApi', 'getFilteredAuthorizations')
        .mockResolvedValue(fakeRpcAuthorizations);

      const expectedAuthorizations = authParams.map(({ authId, target, issuer, expiry, data }) =>
        entityMockUtils.getAuthorizationRequestInstance({
          authId,
          issuer,
          target,
          expiry,
          data: { type: data.type, value: hexToUuid(data.value) },
        })
      );

      let result = await authsNamespace.getReceived();

      expect(JSON.stringify(result)).toBe(JSON.stringify(expectedAuthorizations));

      result = await authsNamespace.getReceived({
        type: AuthorizationType.RotatePrimaryKey,
        includeExpired: false,
      });

      expect(JSON.stringify(result)).toBe(JSON.stringify(expectedAuthorizations));
    });

    it('should leave the expiry filter to the chain and return what it sends back', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);

      const rawSignatory = dsMockUtils.createMockSignatory();
      const rawTrue = dsMockUtils.createMockBool(true);
      const rawFalse = dsMockUtils.createMockBool(false);

      when(signerValueToSignatorySpy).mockReturnValue(rawSignatory);
      when(booleanToBoolSpy).calledWith(true, context).mockReturnValue(rawTrue);
      when(booleanToBoolSpy).calledWith(false, context).mockReturnValue(rawFalse);

      const expiredAuth = dsMockUtils.createMockAuthorization({
        authId: dsMockUtils.createMockU64(new BigNumber(1)),
        expiry: dsMockUtils.createMockOption(
          dsMockUtils.createMockMoment(new BigNumber(new Date('10/14/1987').getTime()))
        ),
        authorizationData: dsMockUtils.createMockAuthorizationData({
          TransferAssetOwnership: dsMockUtils.createMockAssetId(
            '0x12341234123412341234123412341234'
          ),
        }),
        authorizedBy: dsMockUtils.createMockIdentityId('alice'),
      });

      const callMock = dsMockUtils.createCallMock('identityApi', 'getFilteredAuthorizations');

      /*
       * `getFilteredAuthorizations` applies the expiry filter itself, so an expired request coming
       * back means the chain meant to send it. It must not be dropped a second time client-side
       */
      callMock.mockResolvedValue([expiredAuth]);

      const withExpired = await authsNamespace.getReceived();

      expect(callMock).toHaveBeenLastCalledWith(rawSignatory, rawTrue, null);
      expect(withExpired).toHaveLength(1);

      callMock.mockResolvedValue([]);

      const withoutExpired = await authsNamespace.getReceived({ includeExpired: false });

      expect(callMock).toHaveBeenLastCalledWith(rawSignatory, rawFalse, null);
      expect(withoutExpired).toEqual([]);
    });

    it('should fetch authorizations of the OldAddRelayerPayingKey type', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);
      const rawSignatory = dsMockUtils.createMockSignatory();
      const rawAuthorizationType = dsMockUtils.createMockAuthorizationType();

      when(signerValueToSignatorySpy).mockReturnValue(rawSignatory);
      when(booleanToBoolSpy)
        .calledWith(true, context)
        .mockReturnValue(dsMockUtils.createMockBool(true));
      when(authorizationTypeToMeshAuthorizationTypeSpy)
        .calledWith(AuthorizationType.OldAddRelayerPayingKey, context)
        .mockReturnValue(rawAuthorizationType);

      dsMockUtils.createCallMock('identityApi', 'getFilteredAuthorizations').mockResolvedValue([]);

      await authsNamespace.getReceived({
        type: AuthorizationType.OldAddRelayerPayingKey,
      });

      expect(authorizationTypeToMeshAuthorizationTypeSpy).toHaveBeenCalledWith(
        AuthorizationType.OldAddRelayerPayingKey,
        context
      );
    });
  });
  describe('method: getOne', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    beforeAll(() => {
      jest.spyOn(utilsConversionModule, 'signerValueToSignatory').mockImplementation();
      jest.spyOn(utilsConversionModule, 'bigNumberToU64').mockImplementation();
    });

    it('should return the requested Authorization Request', async () => {
      const did = 'someDid';
      const issuerDid = 'alice';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);
      const id = new BigNumber(1);

      const authId = new BigNumber(1);
      const data = {
        type: AuthorizationType.TransferAssetOwnership,
        value: '0x12341234123412341234123412341234',
      } as const;

      dsMockUtils.createQueryMock('identity', 'authorizations', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockAuthorization({
            authId: dsMockUtils.createMockU64(authId),
            authorizationData: dsMockUtils.createMockAuthorizationData({
              TransferAssetOwnership: dsMockUtils.createMockAssetId(data.value),
            }),
            expiry: dsMockUtils.createMockOption(),
            authorizedBy: dsMockUtils.createMockIdentityId(issuerDid),
          })
        ),
      });

      const result = await authsNamespace.getOne({ id });

      expect(result.authId).toEqual(authId);
      expect(result.expiry).toBeNull();
      expect(result.data).toEqual({
        type: AuthorizationType.TransferAssetOwnership,
        value: hexToUuid(data.value),
      });
      expect((result.target as Identity).did).toEqual(did);
      expect(result.issuer.did).toEqual(issuerDid);
    });

    it('should return an expired Authorization Request, rather than undefined', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);

      const expiry = new Date('10/14/1987');

      entityMockUtils.configureMocks({ authorizationRequestOptions: { isExpired: true } });

      dsMockUtils.createQueryMock('identity', 'authorizations', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockAuthorization({
            authId: dsMockUtils.createMockU64(new BigNumber(1)),
            authorizationData: dsMockUtils.createMockAuthorizationData({
              TransferAssetOwnership: dsMockUtils.createMockAssetId(
                '0x12341234123412341234123412341234'
              ),
            }),
            expiry: dsMockUtils.createMockOption(
              dsMockUtils.createMockMoment(new BigNumber(expiry.getTime()))
            ),
            authorizedBy: dsMockUtils.createMockIdentityId('alice'),
          })
        ),
      });

      const result = await authsNamespace.getOne({ id: new BigNumber(1) });

      expect(result.authId).toEqual(new BigNumber(1));
      expect(result.expiry).toEqual(expiry);
      expect(result.isExpired()).toBe(true);
    });

    it('should throw an error if the Authorization Request does not exist', () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);
      const id = new BigNumber(1);

      dsMockUtils.createQueryMock('identity', 'authorizations', {
        returnValue: dsMockUtils.createMockOption(),
      });

      return expect(authsNamespace.getOne({ id })).rejects.toThrow(
        'The Authorization Request does not exist'
      );
    });
  });

  describe('method: getHistoricalAuthorizations', () => {
    it('should retrieve all historical authorizations with given filters', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);

      const authParams = [
        {
          authId: new BigNumber(1),
          expiry: null,
          data: {
            type: AuthorizationType.TransferAssetOwnership,
            value: '12341234-1234-1234-1234-123412341234',
          },
          target: identity,
          issuer: entityMockUtils.getIdentityInstance({ did: 'alice' }),
        } as const,
        {
          authId: new BigNumber(2),
          expiry: new Date('10/14/3040'),
          data: {
            type: AuthorizationType.TransferAssetOwnership,
            value: '56785678-5678-5678-5678-567856785678',
          },
          target: identity,
          issuer: entityMockUtils.getIdentityInstance({ did: 'bob' }),
        } as const,
      ];

      const fakeAuths = authParams.map(({ authId, expiry, issuer, data }) => ({
        id: authId,
        // the middleware serialises UTC with no zone marker
        expiry: expiry ? expiry.toISOString().replace('Z', '') : null,
        type: data.type,
        // the middleware stores the data JSON encoded, with the Asset ID as hex
        data: JSON.stringify(`0x${data.value.replace(/-/g, '')}`),
        fromId: issuer.did,
        toId: did,
      }));

      dsMockUtils.createApolloQueryMock(
        authorizationsQuery(
          { toId: did },
          undefined,
          undefined,
          AuthorizationsOrderBy.CreatedEventIdDesc
        ),
        {
          authorizations: {
            nodes: fakeAuths,
            totalCount: new BigNumber(10),
          },
        }
      );

      const expectedAuthorizations = authParams.map(({ authId, target, issuer, expiry, data }) =>
        entityMockUtils.getAuthorizationRequestInstance({
          authId,
          issuer,
          target,
          expiry,
          data,
        })
      );

      let result = await authsNamespace.getHistoricalAuthorizations();

      expect(JSON.stringify(result.data)).toBe(JSON.stringify(expectedAuthorizations));
      expect(result.next).toEqual(new BigNumber(2));
      expect(result.count).toEqual(new BigNumber(10));

      const account = entityMockUtils.getAccountInstance({ address: DUMMY_ACCOUNT_ID });
      const accountAuthsNamespace = new Authorizations(account, context);

      const accountAuth = {
        id: new BigNumber(3),
        expiry: null,
        type: AuthorizationType.RotatePrimaryKey,
        data: 'null',
        toAccountId: DUMMY_ACCOUNT_ID,
        fromId: did,
      };
      dsMockUtils.createApolloQueryMock(
        authorizationsQuery(
          {
            type: AuthTypeEnum.RotatePrimaryKey,
            status: AuthorizationStatusEnum.Consumed,
            toAccountId: DUMMY_ACCOUNT_ID,
          },
          new BigNumber(10),
          new BigNumber(3),
          AuthorizationsOrderBy.CreatedEventIdDesc
        ),
        {
          authorizations: {
            nodes: [accountAuth],
            totalCount: new BigNumber(4),
          },
        }
      );

      result = await accountAuthsNamespace.getHistoricalAuthorizations({
        type: AuthTypeEnum.RotatePrimaryKey,
        status: AuthorizationStatusEnum.Consumed,
        start: new BigNumber(3),
        size: new BigNumber(10),
      });

      expect(result.data).toEqual([
        expect.objectContaining({
          authId: accountAuth.id,
          issuer: expect.objectContaining({ did }),
          target: expect.objectContaining({ address: DUMMY_ACCOUNT_ID }),
          expiry: null,
          data: { type: AuthorizationType.RotatePrimaryKey },
        }),
      ]);
      expect(result.next).toBeNull();
      expect(result.count).toEqual(new BigNumber(4));
    });

    it('should resolve the legacy tickers of the page to Asset IDs in one read', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);

      const protoTicker = '0x50524f544f41535345543100';
      const tickleTicker = '0x5449434b4c45000000000000';
      const missingTicker = '0x4d495353494e4700000000' + '00';
      const newAssetHex = '0xd1e3a27af4768005b076457f9705565e';
      const protoAssetHex = '0x12341234123412341234123412341234';
      const tickleAssetHex = '0x56785678567856785678567856785678';

      const rawProto = 'rawProto' as unknown as PolymeshPrimitivesTicker;
      const rawTickle = 'rawTickle' as unknown as PolymeshPrimitivesTicker;
      when(context.createType)
        .calledWith('PolymeshPrimitivesTicker', protoTicker)
        .mockReturnValue(rawProto);
      when(context.createType)
        .calledWith('PolymeshPrimitivesTicker', tickleTicker)
        .mockReturnValue(rawTickle);

      const { multi } = dsMockUtils.createQueryMock('asset', 'tickerAssetId', {
        multi: [
          dsMockUtils.createMockOption(dsMockUtils.createMockAssetId(protoAssetHex)),
          dsMockUtils.createMockOption(dsMockUtils.createMockAssetId(tickleAssetHex)),
        ],
      });

      const rows = [
        { type: AuthTypeEnum.BecomeAgent, data: JSON.stringify([protoTicker, { full: null }]) },
        { type: AuthTypeEnum.TransferAssetOwnership, data: JSON.stringify(tickleTicker) },
        { type: AuthTypeEnum.TransferAssetOwnership, data: JSON.stringify(newAssetHex) },
        // the same ticker twice is read once
        { type: AuthTypeEnum.TransferAssetOwnership, data: JSON.stringify(protoTicker) },
        { type: AuthTypeEnum.RotatePrimaryKey, data: 'null' },
      ];

      dsMockUtils.createApolloQueryMock(
        authorizationsQuery(
          { toId: did },
          undefined,
          undefined,
          AuthorizationsOrderBy.CreatedEventIdDesc
        ),
        {
          authorizations: {
            nodes: rows.map((row, index) => ({
              id: new BigNumber(index + 1),
              expiry: null,
              fromId: 'alice',
              toId: did,
              ...row,
            })),
            totalCount: new BigNumber(rows.length),
          },
        }
      );

      const result = await authsNamespace.getHistoricalAuthorizations();

      expect(multi).toHaveBeenCalledTimes(1);
      expect(multi).toHaveBeenCalledWith([rawProto, rawTickle]);

      expect(result.data.map(({ data }) => data)).toEqual([
        {
          type: AuthorizationType.BecomeAgent,
          value: expect.objectContaining({
            asset: expect.objectContaining({ id: hexToUuid(protoAssetHex) }),
          }),
        },
        { type: AuthorizationType.TransferAssetOwnership, value: hexToUuid(tickleAssetHex) },
        { type: AuthorizationType.TransferAssetOwnership, value: hexToUuid(newAssetHex) },
        { type: AuthorizationType.TransferAssetOwnership, value: hexToUuid(protoAssetHex) },
        { type: AuthorizationType.RotatePrimaryKey },
      ]);

      // a ticker with no Asset fails the read
      const missingRaw = 'rawMissing' as unknown as PolymeshPrimitivesTicker;
      when(context.createType)
        .calledWith('PolymeshPrimitivesTicker', missingTicker)
        .mockReturnValue(missingRaw);
      dsMockUtils.createQueryMock('asset', 'tickerAssetId', {
        multi: [dsMockUtils.createMockOption()],
      });
      dsMockUtils.createApolloQueryMock(
        authorizationsQuery(
          { toId: did },
          new BigNumber(5),
          undefined,
          AuthorizationsOrderBy.CreatedEventIdDesc
        ),
        {
          authorizations: {
            nodes: [
              {
                id: new BigNumber(9),
                expiry: null,
                fromId: 'alice',
                toId: did,
                type: AuthTypeEnum.TransferAssetOwnership,
                data: JSON.stringify(missingTicker),
              },
            ],
            totalCount: new BigNumber(1),
          },
        }
      );

      await expect(
        authsNamespace.getHistoricalAuthorizations({ size: new BigNumber(5) })
      ).rejects.toThrow('there is no Asset with that ticker');
    });

    it('should read an authorization row which holds no data', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);

      dsMockUtils.createApolloQueryMock(
        authorizationsQuery(
          { toId: did },
          undefined,
          undefined,
          AuthorizationsOrderBy.CreatedEventIdDesc
        ),
        {
          authorizations: {
            nodes: [
              {
                id: new BigNumber(1),
                expiry: null,
                fromId: 'alice',
                toId: did,
                type: AuthTypeEnum.RotatePrimaryKey,
              },
            ],
            totalCount: new BigNumber(1),
          },
        }
      );

      const result = await authsNamespace.getHistoricalAuthorizations();

      expect(result.data.map(({ data }) => data)).toEqual([
        { type: AuthorizationType.RotatePrimaryKey },
      ]);
    });

    it('should order the authorizations as asked', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new Authorizations(identity, context);

      dsMockUtils.createApolloQueryMock(
        authorizationsQuery(
          { toId: did },
          undefined,
          undefined,
          AuthorizationsOrderBy.CreatedEventIdAsc
        ),
        { authorizations: { nodes: [], totalCount: new BigNumber(0) } }
      );

      const result = await authsNamespace.getHistoricalAuthorizations({
        orderBy: AuthorizationsOrderBy.CreatedEventIdAsc,
      });

      expect(result.data).toEqual([]);
    });
  });
});
