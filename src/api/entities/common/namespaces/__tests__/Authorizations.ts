import { bool } from '@polkadot/types';
import { PolymeshPrimitivesSecondaryKeySignatory } from '@polkadot/types/lookup';
import { decodeAddress, encodeAddress } from '@polkadot/util-crypto';
import { AuthorizationType as MeshAuthorizationType } from '@polymeshassociation/polymesh-types/polkadot/polymesh';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { Context, Namespace } from '~/internal';
import {
  authorizationsQuery,
  receivedAuthorizationsQuery,
} from '~/middleware/queries/authorizations';
import { AuthorizationsOrderBy, AuthorizationStatusEnum, AuthTypeEnum } from '~/middleware/types';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { AuthorizationType, Identity, SignerValue } from '~/types';
import { hexToUuid } from '~/utils';
import { DUMMY_ACCOUNT_ID } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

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

      const withExpired = await authsNamespace.getReceived({ includeExpired: true });

      expect(callMock).toHaveBeenLastCalledWith(rawSignatory, rawTrue, null);
      expect(withExpired).toHaveLength(1);

      callMock.mockResolvedValue([]);

      const withoutExpired = await authsNamespace.getReceived();

      expect(callMock).toHaveBeenLastCalledWith(rawSignatory, rawFalse, null);
      expect(withoutExpired).toEqual([]);
    });

    it('should leave out the requests the chain has voided unless asked for them', async () => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
      const context = dsMockUtils.getContextInstance();
      const account = entityMockUtils.getAccountInstance({
        address: '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY',
      });
      const authsNamespace = new Authorizations(account, context);
      const rawSignatory = dsMockUtils.createMockSignatory();

      signerValueToSignatorySpy.mockReturnValue(rawSignatory);

      dsMockUtils.createCallMock('identityApi', 'getFilteredAuthorizations').mockResolvedValue(
        [1, 2, 3].map(id =>
          dsMockUtils.createMockAuthorization({
            authId: dsMockUtils.createMockU64(new BigNumber(id)),
            expiry: dsMockUtils.createMockOption(),
            authorizationData: dsMockUtils.createMockAuthorizationData('RotatePrimaryKey'),
            authorizedBy: dsMockUtils.createMockIdentityId('alice'),
          })
        )
      );

      const outdatedMock = dsMockUtils.createQueryMock('identity', 'outdatedAuthorizations');
      outdatedMock.multi.mockResolvedValue([
        dsMockUtils.createMockOption(dsMockUtils.createMockU64(new BigNumber(2))),
      ]);

      const withOutdated = await authsNamespace.getReceived({ includeOutdated: true });

      expect(withOutdated).toHaveLength(3);
      expect(outdatedMock.multi).not.toHaveBeenCalled();

      const withoutOutdated = await authsNamespace.getReceived();

      expect(withoutOutdated.map(({ authId }) => authId)).toEqual([new BigNumber(3)]);
      expect(outdatedMock.multi).toHaveBeenCalledTimes(1);
      expect(outdatedMock.multi).toHaveBeenCalledWith([rawSignatory]);
    });

    it('should leave out the requests voided when the Identity was removed as an Agent', async () => {
      const context = dsMockUtils.getContextInstance();
      const identity = entityMockUtils.getIdentityInstance({ did: 'someDid' });
      const authsNamespace = new Authorizations(identity, context);

      signerValueToSignatorySpy.mockReturnValue(dsMockUtils.createMockSignatory());
      jest
        .spyOn(utilsConversionModule, 'authorizationDataToAuthorization')
        .mockReturnValueOnce({ type: AuthorizationType.RotatePrimaryKey })
        .mockReturnValue({
          type: AuthorizationType.BecomeAgent,
          value: entityMockUtils.getKnownPermissionGroupInstance(),
        });
      jest
        .spyOn(utilsConversionModule, 'assetToMeshAssetId')
        .mockReturnValue(dsMockUtils.createMockAssetId());
      jest
        .spyOn(utilsConversionModule, 'stringToIdentityId')
        .mockReturnValue(dsMockUtils.createMockIdentityId('someDid'));

      dsMockUtils.createCallMock('identityApi', 'getFilteredAuthorizations').mockResolvedValue(
        [1, 2, 3].map(id =>
          dsMockUtils.createMockAuthorization({
            authId: dsMockUtils.createMockU64(new BigNumber(id)),
            expiry: dsMockUtils.createMockOption(),
            authorizationData: dsMockUtils.createMockAuthorizationData('RotatePrimaryKey'),
            authorizedBy: dsMockUtils.createMockIdentityId('alice'),
          })
        )
      );
      const cutoffMock = dsMockUtils.createQueryMock('externalAgents', 'agentAuthCutoff', {
        multi: [2, 2].map(id => dsMockUtils.createMockU64(new BigNumber(id))),
      });

      const requests = await authsNamespace.getReceived();

      expect(requests.map(({ authId }) => authId.toNumber())).toEqual([1, 3]);
      expect(cutoffMock.multi).toHaveBeenCalledTimes(1);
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

    it('should give the Asset of a legacy ticker the Asset ID derived from it', async () => {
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
                type: AuthTypeEnum.TransferAssetOwnership,
                data: JSON.stringify('0x5449434b4c45000000000000'),
              },
            ],
            totalCount: new BigNumber(1),
          },
        }
      );

      const result = await authsNamespace.getHistoricalAuthorizations();

      expect(result.data.map(({ data }) => data)).toEqual([
        {
          type: AuthorizationType.TransferAssetOwnership,
          value: 'db21151a-6d43-848a-87d2-eadbc55c10d7',
        },
      ]);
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

  describe('method: getReceivedPage', () => {
    const did = 'someDid';
    const middlewareAuth = { type: 'RotatePrimaryKey', data: null, fromId: 'issuer', expiry: null };
    let authsNamespace: Authorizations<Identity>;
    let dataSpy: jest.SpyInstance;
    let outdatedMock: { multi: jest.Mock };

    beforeEach(() => {
      const context = dsMockUtils.getContextInstance({ did });
      jest.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
      authsNamespace = new Authorizations(entityMockUtils.getIdentityInstance({ did }), context);
      dataSpy = jest
        .spyOn(utilsConversionModule, 'middlewareAuthorizationDataToAuthorization')
        .mockReturnValue({ type: AuthorizationType.RotatePrimaryKey });
      jest
        .spyOn(utilsConversionModule, 'signerValueToSignatory')
        .mockImplementation(
          ({ value }) => value as unknown as PolymeshPrimitivesSecondaryKeySignatory
        );
      outdatedMock = dsMockUtils.createQueryMock('identity', 'outdatedAuthorizations', {
        multi: [dsMockUtils.createMockOption()],
      });
    });

    afterEach(() => {
      dataSpy.mockRestore();
      jest.useRealTimers();
    });

    it('should list the requests for this Signer and the others together', async () => {
      dsMockUtils.createApolloQueryMock(
        receivedAuthorizationsQuery(
          {
            dids: [did, '0x02'],
            addresses: [DUMMY_ACCOUNT_ID, 'otherAddress'],
            now: '2026-01-01T00:00:00.000Z',
          },
          new BigNumber(2),
          new BigNumber(0)
        ),
        {
          authorizations: {
            totalCount: 3,
            nodes: [
              { ...middlewareAuth, id: '1', toId: did },
              { ...middlewareAuth, id: '2', toAccountId: DUMMY_ACCOUNT_ID },
            ],
          },
        }
      );

      const { data, next, count } = await authsNamespace.getReceivedPage({
        alsoFor: [
          '0x02',
          DUMMY_ACCOUNT_ID,
          DUMMY_ACCOUNT_ID,
          entityMockUtils.getAccountInstance({ address: 'otherAddress' }),
        ],
        size: new BigNumber(2),
        start: new BigNumber(0),
      });

      expect(data.map(({ authId }) => authId.toNumber())).toEqual([1, 2]);
      expect(data[0]!.target).toEqual(expect.objectContaining({ did }));
      expect(data[1]!.target).toEqual(expect.objectContaining({ address: DUMMY_ACCOUNT_ID }));
      expect(next).toEqual(new BigNumber(2));
      expect(count).toEqual(new BigNumber(3));
    });

    it('should leave out the requests the chain has voided unless asked for them', async () => {
      const removed = DUMMY_ACCOUNT_ID;
      const other = '5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty';
      dsMockUtils.createApolloQueryMock(
        receivedAuthorizationsQuery(
          {
            dids: [did],
            addresses: [removed, other],
            now: '2026-01-01T00:00:00.000Z',
          },
          new BigNumber(4)
        ),
        {
          authorizations: {
            totalCount: 6,
            nodes: [
              { ...middlewareAuth, id: '1', toId: did },
              { ...middlewareAuth, id: '2', toAccountId: removed },
              { ...middlewareAuth, id: '3', toAccountId: removed },
              { ...middlewareAuth, id: '1', toAccountId: other },
            ],
          },
        }
      );
      outdatedMock.multi.mockResolvedValue([
        dsMockUtils.createMockOption(dsMockUtils.createMockU64(new BigNumber(2))),
        dsMockUtils.createMockOption(),
      ]);
      const opts = {
        alsoFor: [removed, other].map(address => entityMockUtils.getAccountInstance({ address })),
        size: new BigNumber(4),
      };
      const idsOf = (requests: { authId: BigNumber }[]): number[] =>
        requests.map(({ authId }) => authId.toNumber());

      const all = await authsNamespace.getReceivedPage({ ...opts, includeOutdated: true });

      expect(idsOf(all.data)).toEqual([1, 2, 3, 1]);
      expect(outdatedMock.multi).not.toHaveBeenCalled();

      const { data, next, count } = await authsNamespace.getReceivedPage(opts);

      expect(idsOf(data)).toEqual([1, 3, 1]);
      expect(outdatedMock.multi).toHaveBeenCalledTimes(1);
      expect(outdatedMock.multi).toHaveBeenCalledWith([removed, other]);
      // the next page starts after the requests that were read, not after the ones returned
      expect(next).toEqual(new BigNumber(4));
      expect(count).toEqual(new BigNumber(6));
    });

    it('should refuse an address the middleware could not match', async () => {
      await expect(authsNamespace.getReceivedPage({ alsoFor: ['nonsense'] })).rejects.toThrow(
        'The supplied address is not a valid SS58 address'
      );
      // the key of DUMMY_ACCOUNT_ID with prefix 0
      await expect(
        authsNamespace.getReceivedPage({
          alsoFor: [encodeAddress(decodeAddress(DUMMY_ACCOUNT_ID), 0)],
        })
      ).rejects.toThrow("The supplied address is not encoded with the chain's SS58 format");
    });

    it('should filter by type, as the middleware names it', async () => {
      dsMockUtils.createApolloQueryMock(
        receivedAuthorizationsQuery({
          dids: [did],
          addresses: [],
          type: AuthTypeEnum.AddRelayerPayingKey,
          now: '2026-01-01T00:00:00.000Z',
        }),
        {
          authorizations: {
            totalCount: 1,
            nodes: [{ ...middlewareAuth, id: '1', type: 'AddRelayerPayingKey', toId: did }],
          },
        }
      );

      const { data } = await authsNamespace.getReceivedPage({
        type: AuthorizationType.OldAddRelayerPayingKey,
      });

      expect(data.map(({ authId }) => authId.toNumber())).toEqual([1]);
    });

    it('should not filter by expiry when the expired ones are included', async () => {
      dsMockUtils.createApolloQueryMock(
        receivedAuthorizationsQuery({ dids: [did], addresses: [] }),
        { authorizations: { totalCount: 0, nodes: [] } }
      );

      expect(await authsNamespace.getReceivedPage({ includeExpired: true })).toEqual({
        data: [],
        next: null,
        count: new BigNumber(0),
      });
    });

    it('should list the requests of this Signer alone by default', async () => {
      dsMockUtils.createApolloQueryMock(
        receivedAuthorizationsQuery({
          dids: [did],
          addresses: [],
          now: '2026-01-01T00:00:00.000Z',
        }),
        { authorizations: { totalCount: 0, nodes: [] } }
      );

      expect((await authsNamespace.getReceivedPage()).data).toEqual([]);
    });
  });
});
