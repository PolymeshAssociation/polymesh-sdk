import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  Account,
  AuthorizationRequest,
  Context,
  Entity,
  Identity,
  KnownPermissionGroup,
  PolymeshTransaction,
} from '~/internal';
import { dsMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Authorization, AuthorizationType, PermissionGroupType, SignerType } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

describe('AuthorizationRequest class', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    procedureMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    procedureMockUtils.cleanup();
  });

  it('should extend Entity', () => {
    expect(AuthorizationRequest.prototype).toBeInstanceOf(Entity);
  });

  describe('constructor', () => {
    it('should assign target did, issuer did, expiry and data to instance', () => {
      const targetDid = 'someDid';
      const issuerDid = 'otherDid';
      const targetIdentity = new Identity({ did: targetDid }, context);
      const issuerIdentity = new Identity({ did: issuerDid }, context);
      const expiry = new Date();
      const data = 'something' as unknown as Authorization;
      const authRequest = new AuthorizationRequest(
        { target: targetIdentity, issuer: issuerIdentity, expiry, data, authId: new BigNumber(1) },
        context
      );

      expect(authRequest.target).toEqual(targetIdentity);
      expect(authRequest.issuer).toEqual(issuerIdentity);
      expect(authRequest.expiry).toBe(expiry);
      expect(authRequest.data).toBe(data);
    });
  });

  describe('method: isUniqueIdentifiers', () => {
    it('should return true if the object conforms to the interface', () => {
      expect(AuthorizationRequest.isUniqueIdentifiers({ authId: new BigNumber(1) })).toBe(true);
      expect(AuthorizationRequest.isUniqueIdentifiers({})).toBe(false);
      expect(AuthorizationRequest.isUniqueIdentifiers({ authId: 3 })).toBe(false);
    });
  });

  describe('method: accept', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should prepare the consumeAuthorizationRequests procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: { type: AuthorizationType.TransferTicker, value: 'TICKER' },
        },
        context
      );

      const args = {
        accept: true,
        authRequests: [authorizationRequest],
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.accept();

      expect(tx).toBe(expectedTransaction);
    });

    it('should prepare the consumeJoinOrRotateAuthorization procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: {
            type: AuthorizationType.JoinIdentity,
            value: {
              assets: null,
              transactions: null,
              transactionGroups: [],
              portfolios: null,
            },
          },
        },
        context
      );

      const args = {
        authRequest: authorizationRequest,
        accept: true,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.accept();

      expect(tx).toBe(expectedTransaction);
    });

    it('should prepare the consumeJoinOrRotateAuthorization procedure with a RotatePrimaryKeyToSecondary auth and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: {
            type: AuthorizationType.RotatePrimaryKeyToSecondary,
            value: {
              assets: null,
              transactions: null,
              transactionGroups: [],
              portfolios: null,
            },
          },
        },
        context
      );

      const args = {
        authRequest: authorizationRequest,
        accept: true,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.accept();

      expect(tx).toBe(expectedTransaction);
    });

    it('should prepare the consumeAddMultiSigSignerAuthorization procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: {
            type: AuthorizationType.AddMultiSigSigner,
            value: 'someAddress',
          },
        },
        context
      );

      const args = {
        authRequest: authorizationRequest,
        accept: true,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.accept();

      expect(tx).toBe(expectedTransaction);
    });

    it('should throw an error when accepting an OldAddRelayerPayingKey Authorization Request', () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: {
            type: AuthorizationType.OldAddRelayerPayingKey,
            value: {
              beneficiary: new Account({ address: 'beneficiary' }, context),
              subsidizer: new Account({ address: 'subsidizer' }, context),
              allowance: new BigNumber(100),
            },
          },
        },
        context
      );

      expect(() => authorizationRequest.accept()).toThrow(
        'Accepting this type of Authorization Request is no longer supported. Use AccountManagement.approveSubsidy instead'
      );
    });
  });

  describe('method: remove', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should prepare the consumeAuthorizationRequest procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: { type: AuthorizationType.TransferTicker, value: 'TICKER' },
        },
        context
      );

      const args = {
        accept: false,
        authRequests: [authorizationRequest],
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.remove();

      expect(tx).toBe(expectedTransaction);
    });

    it('should prepare the consumeJoinOrRotateAuthorization procedure for a RotatePrimaryKey request', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: { type: AuthorizationType.RotatePrimaryKey },
        },
        context
      );

      const args = {
        authRequest: authorizationRequest,
        accept: false,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.remove();

      expect(tx).toBe(expectedTransaction);
    });

    it('should prepare the consumeJoinOrRotateAuthorization procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: {
            type: AuthorizationType.JoinIdentity,
            value: {
              assets: null,
              transactions: null,
              transactionGroups: [],
              portfolios: null,
            },
          },
        },
        context
      );

      const args = {
        authRequest: authorizationRequest,
        accept: false,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.remove();

      expect(tx).toBe(expectedTransaction);
    });

    it('should prepare the consumeAddMultiSigSignerAuthorization procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: {
            type: AuthorizationType.AddMultiSigSigner,
            value: 'someAddress',
          },
        },
        context
      );

      const args = {
        authRequest: authorizationRequest,
        accept: false,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.remove();

      expect(tx).toBe(expectedTransaction);
    });

    it('should prepare the consumeRotatePrimaryKeyToSecondary procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: {
            type: AuthorizationType.RotatePrimaryKeyToSecondary,
            value: {
              assets: null,
              transactions: null,
              transactionGroups: [],
              portfolios: null,
            },
          },
        },
        context
      );

      const args = {
        authRequest: authorizationRequest,
        accept: false,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.remove();

      expect(tx).toBe(expectedTransaction);
    });

    it('should prepare the consumeAuthorizationRequests procedure with an OldAddRelayerPayingKey auth and return the resulting transaction', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: null,
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: {
            type: AuthorizationType.OldAddRelayerPayingKey,
            value: {
              beneficiary: new Account({ address: 'beneficiary' }, context),
              subsidizer: new Account({ address: 'subsidizer' }, context),
              allowance: new BigNumber(100),
            },
          },
        },
        context
      );

      const args = {
        accept: false,
        authRequests: [authorizationRequest],
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await authorizationRequest.remove();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: isExpired', () => {
    it('should return whether the request has expired', () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: new Date('10/14/1987 UTC'),
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: { type: AuthorizationType.RotatePrimaryKey },
        },
        context
      );
      expect(authorizationRequest.isExpired()).toBe(true);

      authorizationRequest.expiry = null;
      expect(authorizationRequest.isExpired()).toBe(false);
    });
  });

  describe('method: isOutdated', () => {
    const makeRequest = (target: Account | Identity, authId: BigNumber): AuthorizationRequest =>
      new AuthorizationRequest(
        {
          authId,
          expiry: null,
          target,
          issuer: new Identity({ did: 'otherDid' }, context),
          data: { type: AuthorizationType.RotatePrimaryKey },
        },
        context
      );

    it('should return false for a request made to an Identity', async () => {
      const outdatedMock = dsMockUtils.createQueryMock('identity', 'outdatedAuthorizations');

      const request = makeRequest(new Identity({ did: 'someDid' }, context), new BigNumber(1));

      await expect(request.isOutdated()).resolves.toBe(false);
      expect(outdatedMock).not.toHaveBeenCalled();
    });

    describe('with a request to become an Agent, made to an Identity', () => {
      const assetId = '0x12341234123412341234123412341234';
      let request: AuthorizationRequest;

      beforeEach(() => {
        request = new AuthorizationRequest(
          {
            authId: new BigNumber(5),
            expiry: null,
            target: new Identity({ did: 'someDid' }, context),
            issuer: new Identity({ did: 'otherDid' }, context),
            data: {
              type: AuthorizationType.BecomeAgent,
              value: new KnownPermissionGroup({ type: PermissionGroupType.Full, assetId }, context),
            },
          },
          context
        );
      });

      it.each([
        { cutoff: new BigNumber(0), expected: false },
        { cutoff: new BigNumber(4), expected: false },
        { cutoff: new BigNumber(5), expected: true },
        { cutoff: new BigNumber(6), expected: true },
      ])(
        'should return $expected for request 5 when the last one voided is $cutoff',
        async ({ cutoff, expected }) => {
          const rawAssetId = dsMockUtils.createMockAssetId(assetId);
          const rawDid = dsMockUtils.createMockIdentityId('someDid');
          jest.spyOn(utilsConversionModule, 'assetToMeshAssetId').mockReturnValue(rawAssetId);
          jest.spyOn(utilsConversionModule, 'stringToIdentityId').mockReturnValue(rawDid);
          const cutoffMock = dsMockUtils.createQueryMock('externalAgents', 'agentAuthCutoff', {
            multi: [dsMockUtils.createMockU64(cutoff)],
          });

          await expect(request.isOutdated()).resolves.toBe(expected);
          expect(cutoffMock.multi).toHaveBeenCalledWith([[rawAssetId, rawDid]]);
        }
      );

      it('should return false on a chain that does not void them', async () => {
        // a module of the chain that lacks the storage added in 8.2
        dsMockUtils.createQueryMock('externalAgents', 'groupOfAgent');

        await expect(request.isOutdated()).resolves.toBe(false);
      });
    });

    it.each([
      { outdatedId: undefined, expected: false },
      { outdatedId: new BigNumber(4), expected: false },
      { outdatedId: new BigNumber(5), expected: true },
      { outdatedId: new BigNumber(6), expected: true },
    ])(
      'should return $expected for request 5 to an Account when the last one voided is $outdatedId',
      async ({ outdatedId, expected }) => {
        dsMockUtils.createQueryMock('identity', 'outdatedAuthorizations', {
          returnValue: dsMockUtils.createMockOption(
            outdatedId && dsMockUtils.createMockU64(outdatedId)
          ),
        });

        const request = makeRequest(
          new Account({ address: 'someAddress' }, context),
          new BigNumber(5)
        );

        await expect(request.isOutdated()).resolves.toBe(expected);
      }
    );
  });

  describe('method: exists', () => {
    it('should return whether the request exists', async () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: new Date('10/14/1987 UTC'),
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: { type: AuthorizationType.RotatePrimaryKey },
        },
        context
      );

      dsMockUtils.createQueryMock('identity', 'authorizations', {
        returnValue: dsMockUtils.createMockOption(),
      });
      await expect(authorizationRequest.exists()).resolves.toBe(false);

      dsMockUtils.createQueryMock('identity', 'authorizations', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockAuthorization({
            authId: new BigNumber(1),
            authorizationData: dsMockUtils.createMockAuthorizationData('RotatePrimaryKey'),
            authorizedBy: 'someDid',
            expiry: dsMockUtils.createMockOption(),
          })
        ),
      });
      return expect(authorizationRequest.exists()).resolves.toBe(true);
    });
  });

  describe('method: toHuman', () => {
    it('should return a human readable version of the entity', () => {
      const authorizationRequest = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          expiry: new Date('10/14/1987 UTC'),
          target: new Identity({ did: 'someDid' }, context),
          issuer: new Identity({ did: 'otherDid' }, context),
          data: { type: AuthorizationType.RotatePrimaryKey },
        },
        context
      );
      expect(authorizationRequest.toHuman()).toEqual({
        id: '1',
        expiry: '1987-10-14T00:00:00.000Z',
        target: {
          type: SignerType.Identity,
          value: 'someDid',
        },
        issuer: 'otherDid',
        data: { type: AuthorizationType.RotatePrimaryKey },
      });
    });
  });
});
