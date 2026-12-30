import { StorageKey } from '@polkadot/types';
import { PolymeshPrimitivesSecondaryKeySignatory } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { IdentityAuthorizations } from '~/api/entities/Identity/IdentityAuthorizations';
import { Authorizations, Identity, Namespace } from '~/internal';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { AuthorizationType } from '~/types';
import { tuple } from '~/types/utils';
import { hexToUuid } from '~/utils';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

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

describe('IdentityAuthorizations class', () => {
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
    expect(IdentityAuthorizations.prototype instanceof Namespace).toBe(true);
  });

  describe('method: getSent', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should retrieve all pending authorizations sent by the Identity', async () => {
      jest.spyOn(utilsConversionModule, 'signerValueToSignatory').mockImplementation();
      dsMockUtils.createQueryMock('identity', 'authorizationsGiven');

      const requestPaginatedSpy = jest.spyOn(utilsInternalModule, 'requestPaginated');

      const did = 'someDid';

      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new IdentityAuthorizations(identity, context);

      const authParams = [
        {
          authId: new BigNumber(1),
          expiry: null,
          data: {
            type: AuthorizationType.TransferAssetOwnership,
            value: '0x12341234123412341234123412341234',
          },
          target: entityMockUtils.getIdentityInstance({ did: 'alice' }),
          issuer: identity,
        } as const,
        {
          authId: new BigNumber(2),
          expiry: new Date('10/14/3040'),
          data: {
            type: AuthorizationType.TransferAssetOwnership,
            value: '0x00000000000000000000000000000001',
          },
          target: entityMockUtils.getIdentityInstance({ did: 'bob' }),
          issuer: identity,
        } as const,
      ];

      const authorizations = authParams.map(({ authId, expiry, data }) =>
        dsMockUtils.createMockAuthorization({
          authId: dsMockUtils.createMockU64(authId),
          expiry: dsMockUtils.createMockOption(
            expiry ? dsMockUtils.createMockMoment(new BigNumber(expiry.getTime())) : expiry
          ),
          authorizationData: dsMockUtils.createMockAuthorizationData({
            TransferAssetOwnership: dsMockUtils.createMockAssetId(data.value),
          }),
          authorizedBy: dsMockUtils.createMockIdentityId(did),
        })
      );

      const authorizationsGivenEntries = authorizations.map(
        ({ authorizedBy: issuer, authId }, index) =>
          tuple(
            { args: [issuer, authId] } as unknown as StorageKey,
            dsMockUtils.createMockSignatory({
              Identity: dsMockUtils.createMockIdentityId(authParams[index]!.target.did),
            })
          )
      );

      requestPaginatedSpy.mockResolvedValue({
        entries: authorizationsGivenEntries,
        lastKey: null,
      });

      const authsMultiArgs = authorizationsGivenEntries.map(([keys, signatory]) =>
        tuple(signatory, keys.args[1])
      );

      const authorizationsMock = dsMockUtils.createQueryMock('identity', 'authorizations');
      when(authorizationsMock.multi)
        .calledWith(authsMultiArgs)
        .mockResolvedValue(authorizations.map(dsMockUtils.createMockOption));

      const expectedAuthorizations = authParams.map(({ authId, target, issuer, expiry, data }) =>
        entityMockUtils.getAuthorizationRequestInstance({
          authId,
          issuer,
          target,
          expiry,
          data: { type: data.type, value: hexToUuid(data.value) },
        })
      );

      const result = await authsNamespace.getSent();

      result.data.forEach(({ issuer, authId, target, expiry, data }, index) => {
        const {
          issuer: expectedIssuer,
          authId: expectedAuthId,
          target: expectedTarget,
          expiry: expectedExpiry,
          data: expectedData,
        } = expectedAuthorizations[index]!;

        expect(issuer.did).toBe(expectedIssuer.did);
        expect(utilsConversionModule.signerToString(target)).toBe(
          utilsConversionModule.signerToString(expectedTarget)
        );
        expect(authId).toEqual(expectedAuthId);
        expect(expiry).toEqual(expectedExpiry);
        expect(data).toEqual(expectedData);
      });
      expect(result.next).toBeNull();

      await authsNamespace.getSent({ size: new BigNumber(1) });
      expect(requestPaginatedSpy).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          arg: undefined,
          paginationOpts: expect.objectContaining({
            size: new BigNumber(1),
          }),
        })
      );
    });
  });

  describe('method: getSent', () => {
    it('should leave out expired requests unless asked for them, and keep the cursor', async () => {
      jest.spyOn(utilsConversionModule, 'signerValueToSignatory').mockImplementation();
      dsMockUtils.createQueryMock('identity', 'authorizationsGiven');

      const requestPaginatedSpy = jest.spyOn(utilsInternalModule, 'requestPaginated');

      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new IdentityAuthorizations(identity, context);

      entityMockUtils.configureMocks({ authorizationRequestOptions: { isExpired: true } });

      const rawAuthorization = dsMockUtils.createMockAuthorization({
        authId: dsMockUtils.createMockU64(new BigNumber(1)),
        expiry: dsMockUtils.createMockOption(
          dsMockUtils.createMockMoment(new BigNumber(new Date('10/14/1987').getTime()))
        ),
        authorizationData: dsMockUtils.createMockAuthorizationData({
          TransferAssetOwnership: dsMockUtils.createMockAssetId(
            '0x12341234123412341234123412341234'
          ),
        }),
        authorizedBy: dsMockUtils.createMockIdentityId(did),
      });

      requestPaginatedSpy.mockResolvedValue({
        entries: [
          tuple(
            {
              args: [rawAuthorization.authorizedBy, rawAuthorization.authId],
            } as unknown as StorageKey,
            dsMockUtils.createMockSignatory({
              Identity: dsMockUtils.createMockIdentityId('alice'),
            })
          ),
        ],
        lastKey: 'someKey',
      });

      const authorizationsMock = dsMockUtils.createQueryMock('identity', 'authorizations');
      authorizationsMock.multi.mockResolvedValue([dsMockUtils.createMockOption(rawAuthorization)]);

      let result = await authsNamespace.getSent({ size: new BigNumber(1) });

      expect(result.data).toEqual([]);
      expect(result.next).toBe('someKey');

      result = await authsNamespace.getSent({
        size: new BigNumber(1),
        start: 'startKey',
        includeExpired: true,
      });

      expect(result.data).toHaveLength(1);
      expect(result.next).toBe('someKey');
      expect(requestPaginatedSpy).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({
          paginationOpts: { size: new BigNumber(1), start: 'startKey' },
        })
      );

      result = await authsNamespace.getSent({ includeExpired: true });

      expect(result.data).toHaveLength(1);
      expect(requestPaginatedSpy).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ paginationOpts: undefined })
      );

      requestPaginatedSpy.mockRestore();
    });

    it('should leave out the requests the chain has voided unless asked for them', async () => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
      jest
        .spyOn(utilsConversionModule, 'signerValueToSignatory')
        .mockImplementation(
          ({ value }) => value as unknown as PolymeshPrimitivesSecondaryKeySignatory
        );
      dsMockUtils.createQueryMock('identity', 'authorizationsGiven');

      const requestPaginatedSpy = jest.spyOn(utilsInternalModule, 'requestPaginated');

      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new IdentityAuthorizations(identity, context);

      const aliceAddress = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
      const bobAddress = '5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty';
      const alice = dsMockUtils.createMockSignatory({
        Account: dsMockUtils.createMockAccountId(aliceAddress),
      });
      const bob = dsMockUtils.createMockSignatory({
        Account: dsMockUtils.createMockAccountId(bobAddress),
      });
      const charlie = dsMockUtils.createMockSignatory({
        Identity: dsMockUtils.createMockIdentityId('charlieDid'),
      });

      const targets = [alice, bob, charlie, alice];
      const rawAuthorizations = targets.map((_, index) =>
        dsMockUtils.createMockAuthorization({
          authId: dsMockUtils.createMockU64(new BigNumber(index + 1)),
          expiry: dsMockUtils.createMockOption(),
          authorizationData: dsMockUtils.createMockAuthorizationData('RotatePrimaryKey'),
          authorizedBy: dsMockUtils.createMockIdentityId(did),
        })
      );

      requestPaginatedSpy.mockResolvedValue({
        entries: targets.map((target, index) =>
          tuple(
            {
              args: [rawAuthorizations[index]!.authorizedBy, rawAuthorizations[index]!.authId],
            } as unknown as StorageKey,
            target
          )
        ),
        lastKey: null,
      });

      dsMockUtils
        .createQueryMock('identity', 'authorizations')
        .multi.mockResolvedValue(rawAuthorizations.map(dsMockUtils.createMockOption));

      const outdatedMock = dsMockUtils.createQueryMock('identity', 'outdatedAuthorizations');
      outdatedMock.multi.mockResolvedValue([
        dsMockUtils.createMockOption(dsMockUtils.createMockU64(new BigNumber(3))),
        dsMockUtils.createMockOption(),
      ]);

      const withOutdated = await authsNamespace.getSent({ includeOutdated: true });

      expect(withOutdated.data).toHaveLength(4);
      expect(outdatedMock.multi).not.toHaveBeenCalled();

      const { data } = await authsNamespace.getSent();

      // only the first one was made to `alice` before the chain voided hers
      expect(data.map(({ authId }) => authId.toNumber())).toEqual([2, 3, 4]);
      expect(outdatedMock.multi).toHaveBeenCalledTimes(1);
      expect(outdatedMock.multi).toHaveBeenCalledWith([aliceAddress, bobAddress]);

      requestPaginatedSpy.mockRestore();
    });

    it('should throw if a start key is passed without a page size', () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new IdentityAuthorizations(identity, context);

      return expect(authsNamespace.getSent({ start: 'startKey' })).rejects.toThrow(
        'A start key needs a page size'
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

    it('should return the requested Authorization Request issued by the parent Identity', async () => {
      const did = 'someDid';
      const targetDid = 'alice';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });

      const identityAuthorization = new IdentityAuthorizations(identity, context);
      const id = new BigNumber(1);

      const assetId = '0x12341234123412341234123412341234';
      const data = {
        type: AuthorizationType.TransferAssetOwnership,
        value: hexToUuid(assetId),
      } as const;

      dsMockUtils.createQueryMock('identity', 'authorizationsGiven', {
        returnValue: dsMockUtils.createMockSignatory({
          Identity: dsMockUtils.createMockIdentityId(targetDid),
        }),
      });

      dsMockUtils.createQueryMock('identity', 'authorizations', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockAuthorization({
            authId: dsMockUtils.createMockU64(id),
            authorizationData: dsMockUtils.createMockAuthorizationData({
              TransferAssetOwnership: dsMockUtils.createMockAssetId(assetId),
            }),
            expiry: dsMockUtils.createMockOption(),
            authorizedBy: dsMockUtils.createMockIdentityId(did),
          })
        ),
      });

      const result = await identityAuthorization.getOne({ id });

      expect(result.authId).toEqual(id);
      expect(result.expiry).toBeNull();
      expect(result.data).toEqual(data);
      expect((result.target as Identity).did).toEqual(targetDid);
      expect(result.issuer.did).toEqual(did);
    });

    it('should return the requested Authorization Request targeting the parent Identity', async () => {
      const did = 'someDid';
      const issuerDid = 'alice';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });

      const identityAuthorization = new IdentityAuthorizations(identity, context);
      const id = new BigNumber(1);

      const data = {
        type: AuthorizationType.TransferAssetOwnership,
        value: '0x12341234123412341234123412341234',
      } as const;

      dsMockUtils.createQueryMock('identity', 'authorizationsGiven', {
        returnValue: dsMockUtils.createMockSignatory(),
      });

      const authParams = {
        authId: id,
        expiry: null,
        data,
        target: identity,
        issuer: entityMockUtils.getIdentityInstance({ did: issuerDid }),
      };
      const mockAuthRequest = entityMockUtils.getAuthorizationRequestInstance(authParams);

      const spy = jest.spyOn(Authorizations.prototype, 'getOne').mockResolvedValue(mockAuthRequest);

      const result = await identityAuthorization.getOne({ id });

      expect(result).toBe(mockAuthRequest);
      spy.mockRestore();
    });

    it('should return an expired Authorization Request issued by the parent Identity', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new IdentityAuthorizations(identity, context);
      const id = new BigNumber(1);

      entityMockUtils.configureMocks({ authorizationRequestOptions: { isExpired: true } });

      dsMockUtils.createQueryMock('identity', 'authorizationsGiven', {
        returnValue: dsMockUtils.createMockSignatory({
          Identity: dsMockUtils.createMockIdentityId('alice'),
        }),
      });

      dsMockUtils.createQueryMock('identity', 'authorizations', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockAuthorization({
            authId: dsMockUtils.createMockU64(id),
            authorizationData: dsMockUtils.createMockAuthorizationData({
              TransferAssetOwnership: dsMockUtils.createMockAssetId(
                '0x12341234123412341234123412341234'
              ),
            }),
            expiry: dsMockUtils.createMockOption(
              dsMockUtils.createMockMoment(new BigNumber(new Date('10/14/1987').getTime()))
            ),
            authorizedBy: dsMockUtils.createMockIdentityId(did),
          })
        ),
      });

      const result = await authsNamespace.getOne({ id });

      expect(result.authId).toEqual(id);
      expect(result.isExpired()).toBe(true);
    });

    it('should throw an error if the Authorization Request does not exist', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance({ did });
      const identity = entityMockUtils.getIdentityInstance({ did });
      const authsNamespace = new IdentityAuthorizations(identity, context);
      const id = new BigNumber(1);

      dsMockUtils.createQueryMock('identity', 'authorizationsGiven', {
        returnValue: dsMockUtils.createMockSignatory(),
      });

      const spy = jest
        .spyOn(Authorizations.prototype, 'getOne')
        .mockRejectedValue(new Error('The Authorization Request does not exist'));

      await expect(authsNamespace.getOne({ id })).rejects.toThrow(
        'The Authorization Request does not exist'
      );
      spy.mockRestore();
    });
  });
});
