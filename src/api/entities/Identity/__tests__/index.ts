import { StorageKey, u64 } from '@polkadot/types';
import { AccountId, Balance } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesIdentityDidRecord,
  PolymeshPrimitivesIdentityId,
  PolymeshPrimitivesSecondaryKeyKeyRecord,
  PolymeshPrimitivesSecondaryKeyPermissions,
} from '@polkadot/types/lookup';
import { bool } from '@polkadot/types/primitive';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import * as stakingRewardsModule from '~/api/entities/common/stakingRewards';
import {
  Account,
  Context,
  Entity,
  FungibleAsset,
  Identity,
  NftCollection,
  PolymeshError,
  PolymeshTransaction,
} from '~/internal';
import {
  assetHoldersQuery,
  heldNftsQuery,
  holdingsQuery,
  identityHoldingsQuery,
  nftHoldersQuery,
} from '~/middleware/queries/assets';
import { trustingAssetsQuery } from '~/middleware/queries/claims';
import { distributionPaymentsQuery } from '~/middleware/queries/distributions';
import { multiSigsQuery } from '~/middleware/queries/multisigs';
import { historicalInstructionsQuery } from '~/middleware/queries/settlements';
import { venuesQuery } from '~/middleware/queries/venues';
import {
  AssetHoldersOrderBy,
  DistributionPaymentsOrderBy,
  HolderKind,
  InstructionsOrderBy,
} from '~/middleware/types';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { MockContext } from '~/testUtils/mocks/dataSources';
import {
  DistributionWithDetails,
  ErrorCode,
  HistoricInstruction,
  IdentityRole,
  Instruction,
  PermissionedAccount,
  Permissions,
  PortfolioCustodianRole,
  ReceivedDistributionPayment,
  ReceiverAffirmationRequirement,
  Role,
  RoleType,
  TickerOwnerRole,
  VenueOwnerRole,
  VenueType,
} from '~/types';
import { tuple } from '~/types/utils';
import { uuidToHex } from '~/utils';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/TickerReservation',
  require('~/testUtils/mocks/entities').mockTickerReservationModule(
    '~/api/entities/TickerReservation'
  )
);
jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);
jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftCollectionModule('~/api/entities/Asset/NonFungible')
);

jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);
jest.mock(
  '~/api/entities/Venue',
  require('~/testUtils/mocks/entities').mockVenueModule('~/api/entities/Venue')
);
jest.mock(
  '~/api/entities/NumberedPortfolio',
  require('~/testUtils/mocks/entities').mockNumberedPortfolioModule(
    '~/api/entities/NumberedPortfolio'
  )
);
jest.mock(
  '~/api/entities/DefaultPortfolio',
  require('~/testUtils/mocks/entities').mockDefaultPortfolioModule(
    '~/api/entities/DefaultPortfolio'
  )
);
jest.mock(
  '~/api/entities/Instruction',
  require('~/testUtils/mocks/entities').mockInstructionModule('~/api/entities/Instruction')
);

jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

describe('Identity class', () => {
  const createdEvent = {
    eventIdx: 1,
    block: { blockId: 5, hash: '0x05', datetime: '2026-01-01T00:00:00' },
  };

  let context: MockContext;
  let stringToIdentityIdSpy: jest.SpyInstance<PolymeshPrimitivesIdentityId, [string, Context]>;
  let identityIdToStringSpy: jest.SpyInstance<string, [PolymeshPrimitivesIdentityId]>;
  let stringToAccountIdSpy: jest.SpyInstance<AccountId, [string, Context]>;
  let stringToAssetIdSpy: jest.SpyInstance;
  let u64ToBigNumberSpy: jest.SpyInstance<BigNumber, [u64]>;
  let getAccountSpy: jest.SpyInstance<Promise<Account>, [{ address: string }, Context]>;
  let getAssetIdFromMiddlewareSpy: jest.SpyInstance;
  let getAssetIdForMiddlewareSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    procedureMockUtils.initMocks();
    stringToIdentityIdSpy = jest.spyOn(utilsConversionModule, 'stringToIdentityId');
    identityIdToStringSpy = jest.spyOn(utilsConversionModule, 'identityIdToString');
    stringToAssetIdSpy = jest.spyOn(utilsConversionModule, 'stringToAssetId');
    u64ToBigNumberSpy = jest.spyOn(utilsConversionModule, 'u64ToBigNumber');
    getAssetIdFromMiddlewareSpy = jest.spyOn(utilsInternalModule, 'getAssetIdFromMiddleware');
    getAssetIdForMiddlewareSpy = jest.spyOn(utilsInternalModule, 'getAssetIdForMiddleware');
  });

  beforeEach(() => {
    stringToAccountIdSpy = jest.spyOn(utilsConversionModule, 'stringToAccountId');
    stringToAccountIdSpy.mockImplementation(accountId =>
      dsMockUtils.createMockAccountId(accountId)
    );
    context = dsMockUtils.getContextInstance({
      middlewareEnabled: true,
    });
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

  it('should extend Entity', () => {
    expect(Identity.prototype).toBeInstanceOf(Entity);
  });

  describe('constructor', () => {
    it('should assign did to instance', () => {
      const did = 'abc';
      const identity = new Identity({ did }, context);

      expect(identity.did).toBe(did);
    });
  });

  describe('method: isUniqueIdentifiers', () => {
    it('should return true if the object conforms to the interface', () => {
      expect(Identity.isUniqueIdentifiers({ did: 'someDid' })).toBe(true);
      expect(Identity.isUniqueIdentifiers({})).toBe(false);
      expect(Identity.isUniqueIdentifiers({ did: 3 })).toBe(false);
    });
  });

  describe('method: checkRoles', () => {
    beforeAll(() => {
      entityMockUtils.initMocks();
    });

    afterEach(() => {
      entityMockUtils.reset();
    });

    it('should return whether the Identity possesses all roles', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const roles: TickerOwnerRole[] = [
        { type: RoleType.TickerOwner, ticker: 'SOME_TICKER' },
        { type: RoleType.TickerOwner, ticker: 'otherTicker' },
      ];
      const spy = jest.spyOn(identity, 'isEqual').mockReturnValue(true);

      let result = await identity.checkRoles(roles);

      expect(result).toEqual({
        result: true,
      });

      const mock = jest.fn();

      mock
        .mockResolvedValueOnce({
          owner: identity,
        })
        .mockResolvedValue({
          owner: null,
        });

      entityMockUtils.configureMocks({
        tickerReservationOptions: {
          details: mock,
        },
      });

      result = await identity.checkRoles(roles);

      expect(result).toEqual({
        result: false,
        missingRoles: [{ type: RoleType.TickerOwner, ticker: 'otherTicker' }],
      });

      spy.mockRestore();
    });
  });

  describe('method: hasRole', () => {
    beforeAll(() => {
      entityMockUtils.initMocks();
    });

    afterEach(() => {
      entityMockUtils.reset();
    });

    it('should check whether the Identity has the Ticker Owner role', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const role: TickerOwnerRole = { type: RoleType.TickerOwner, ticker: 'SOME_TICKER' };
      const spy = jest.spyOn(identity, 'isEqual').mockReturnValue(true);

      let hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(true);

      identity.did = 'otherDid';
      spy.mockReturnValue(false);

      hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(false);
      spy.mockRestore();
    });

    it('should check whether the Identity has the DID Registrar role', async () => {
      const did = 'someDid';
      const identity = new Identity({ did }, context);
      const role: Role = { type: RoleType.DidRegistrar };
      const rawDid = dsMockUtils.createMockIdentityId(did);

      dsMockUtils.createQueryMock('didRegistrars', 'activeMembers').mockResolvedValue([rawDid]);

      when(identityIdToStringSpy).calledWith(rawDid).mockReturnValue(did);

      let hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(true);

      identity.did = 'otherDid';

      hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(false);
    });

    it('should check whether the Identity has the Venue Owner role', async () => {
      const did = 'someDid';
      const identity = new Identity({ did }, context);
      const role: VenueOwnerRole = { type: RoleType.VenueOwner, venueId: new BigNumber(10) };

      entityMockUtils.configureMocks({
        venueOptions: {
          details: {
            owner: new Identity({ did }, context),
            type: VenueType.Sto,
            description: 'aVenue',
          },
        },
      });

      const spy = jest.spyOn(identity, 'isEqual').mockReturnValue(true);
      let hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(true);

      identity.did = 'otherDid';

      spy.mockReturnValue(false);
      hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(false);
      spy.mockRestore();
    });

    it('should check whether the Identity has the Portfolio Custodian role', async () => {
      const did = 'someDid';
      const identity = new Identity({ did }, context);
      const portfolioId = {
        did,
        number: new BigNumber(1),
      };
      let role: PortfolioCustodianRole = { type: RoleType.PortfolioCustodian, portfolioId };

      entityMockUtils.configureMocks({
        numberedPortfolioOptions: { isCustodiedBy: true },
        defaultPortfolioOptions: { isCustodiedBy: false },
      });

      let hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(true);

      role = { type: RoleType.PortfolioCustodian, portfolioId: { did } };

      hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(false);
    });

    it('should check whether the Identity has the Identity role', async () => {
      const did = 'someDid';
      const identity = new Identity({ did }, context);
      const role: IdentityRole = { type: RoleType.Identity, did };

      let hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(true);

      identity.did = 'otherDid';

      hasRole = await identity.hasRole(role);

      expect(hasRole).toBe(false);
    });

    it('should throw an error if the role is not recognized', () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const type = 'Fake' as RoleType;
      const role = { type, ticker: 'SOME_TICKER' } as TickerOwnerRole;

      const hasRole = identity.hasRole(role);

      return expect(hasRole).rejects.toThrow(`Unrecognized role "${JSON.stringify(role)}"`);
    });
  });

  describe('method: getAssetBalance', () => {
    let assetId: string;
    let did: string;
    let rawAssetId: PolymeshPrimitivesAssetAssetId;
    let rawIdentityId: PolymeshPrimitivesIdentityId;
    let fakeValue: BigNumber;
    let fakeBalance: Balance;
    let mockContext: Context;
    let balanceOfMock: jest.Mock;
    let assetMock: jest.Mock;

    let identity: Identity;

    beforeAll(() => {
      assetId = '12341234-1234-1234-1234-123412341234';
      did = 'someDid';
      rawAssetId = dsMockUtils.createMockAssetId(assetId);
      rawIdentityId = dsMockUtils.createMockIdentityId(did);
      fakeValue = new BigNumber(100);
      fakeBalance = dsMockUtils.createMockBalance(fakeValue);
      mockContext = dsMockUtils.getContextInstance();
      balanceOfMock = dsMockUtils.createQueryMock('asset', 'balanceOf');
      assetMock = dsMockUtils.createQueryMock('asset', 'assets');

      when(stringToIdentityIdSpy).calledWith(did, mockContext).mockReturnValue(rawIdentityId);

      identity = new Identity({ did }, mockContext);

      jest
        .spyOn(utilsInternalModule, 'asBaseAsset')
        .mockResolvedValue(entityMockUtils.getBaseAssetInstance({ assetId }));

      when(jest.spyOn(utilsConversionModule, 'assetToMeshAssetId'))
        .calledWith(expect.objectContaining({ id: assetId }), mockContext)
        .mockReturnValue(rawAssetId);

      when(jest.spyOn(utilsConversionModule, 'balanceToBigNumber'))
        .calledWith(fakeBalance)
        .mockReturnValue(fakeValue);
    });

    beforeEach(() => {
      when(assetMock)
        .calledWith(rawAssetId)
        .mockResolvedValue(
          dsMockUtils.createMockSecurityToken({
            ownerDid: dsMockUtils.createMockIdentityId('tokenOwner'),
            totalSupply: dsMockUtils.createMockBalance(new BigNumber(3000)),
            divisible: dsMockUtils.createMockBool(true),
            assetType: dsMockUtils.createMockAssetType('EquityCommon'),
          })
        );
      jest
        .spyOn(utilsInternalModule, 'asAsset')
        .mockResolvedValue(entityMockUtils.getFungibleAssetInstance({ assetId }));
    });

    it('should return the balance of a given Asset', async () => {
      when(balanceOfMock).calledWith(rawAssetId, rawIdentityId).mockResolvedValue(fakeBalance);

      let result = await identity.getAssetBalance({ assetId });

      expect(result).toEqual(fakeValue);

      result = await identity.getAssetBalance({ ticker: 'SOME_TICKER' });

      expect(result).toEqual(fakeValue);
    });

    it('should allow subscription', async () => {
      const unsubCallback = 'unsubCallback';
      const callback = jest.fn();

      when(balanceOfMock)
        .calledWith(rawAssetId, rawIdentityId, expect.any(Function))
        .mockImplementation((_a, _b, cbFunc) => {
          cbFunc(fakeBalance);
          return unsubCallback;
        });

      const result = await identity.getAssetBalance({ assetId }, callback);

      expect(result).toEqual(unsubCallback);
      expect(callback).toBeCalledWith(fakeValue);
    });

    it("should throw an error if the Asset doesn't exist", async () => {
      when(assetMock).calledWith(rawAssetId).mockResolvedValue(dsMockUtils.createMockOption());

      let expectedError = new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: `There is no Asset with asset ID "${assetId}"`,
      });

      await expect(identity.getAssetBalance({ assetId })).rejects.toThrow(expectedError);

      expectedError = new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'There is no Asset with ticker "SOME_TICKER"',
      });

      await expect(identity.getAssetBalance({ ticker: 'SOME_TICKER' })).rejects.toThrow(
        expectedError
      );
    });
  });

  describe('method: isGcMember', () => {
    it('should return whether the Identity is GC member', async () => {
      const did = 'someDid';
      const rawDid = dsMockUtils.createMockIdentityId(did);
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      when(identityIdToStringSpy).calledWith(rawDid).mockReturnValue(did);

      dsMockUtils
        .createQueryMock('committeeMembership', 'activeMembers')
        .mockResolvedValue([rawDid, dsMockUtils.createMockIdentityId('otherDid')]);

      const result = await identity.isGcMember();

      expect(result).toBeTruthy();
    });
  });

  describe('method: isDidRegistrar', () => {
    it('should return whether the Identity is a DID Registrar', async () => {
      const did = 'someDid';
      const rawDid = dsMockUtils.createMockIdentityId(did);
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      when(identityIdToStringSpy).calledWith(rawDid).mockReturnValue(did);

      dsMockUtils
        .createQueryMock('didRegistrars', 'activeMembers')
        .mockResolvedValue([rawDid, dsMockUtils.createMockIdentityId('otherDid')]);

      const result = await identity.isDidRegistrar();

      expect(result).toBeTruthy();
    });
  });

  describe('method: getPrimaryAccount', () => {
    const did = 'someDid';
    const accountId = '5EYCAe5ijAx5xEfZdpCna3grUpY1M9M5vLUH5vpmwV1EnaYR';

    let accountIdToStringSpy: jest.SpyInstance<string, [AccountId]>;
    let didRecordsSpy: jest.Mock;
    let rawDidRecord: PolymeshPrimitivesIdentityDidRecord;

    beforeAll(() => {
      accountIdToStringSpy = jest.spyOn(utilsConversionModule, 'accountIdToString');
      accountIdToStringSpy.mockReturnValue(accountId);
      getAccountSpy = jest.spyOn(utilsInternalModule, 'getAccount');
    });

    beforeEach(() => {
      didRecordsSpy = dsMockUtils.createQueryMock('identity', 'didRecords');
      rawDidRecord = dsMockUtils.createMockIdentityDidRecord({
        primaryKey: dsMockUtils.createMockOption(dsMockUtils.createMockAccountId(accountId)),
      });
      when(getAccountSpy)
        .calledWith({ address: accountId }, context)
        // @ts-expect-error "Account not defined"
        .mockResolvedValue({ address: accountId });
    });

    it('should return a PrimaryAccount', async () => {
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      didRecordsSpy.mockReturnValue(dsMockUtils.createMockOption(rawDidRecord));

      const result = await identity.getPrimaryAccount();
      expect(result).toEqual({
        account: expect.objectContaining({ address: accountId }),
        permissions: {
          assets: null,
          transactions: null,
          portfolios: null,
          transactionGroups: [],
        },
      });
    });

    it('should allow subscription', async () => {
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      const unsubCallback = 'unsubCallBack';

      didRecordsSpy.mockImplementation((_, cbFunc) => {
        cbFunc(dsMockUtils.createMockOption(rawDidRecord));
        return unsubCallback;
      });

      const callback = jest.fn();
      const result = await identity.getPrimaryAccount(callback);

      expect(result).toBe(unsubCallback);
    });
  });

  describe('method: getTrustingAssets', () => {
    const did = 'someDid';
    const assetIds = ['0x12341234123412341234123412341234', '0x5678'];

    it('should return a list of Assets', async () => {
      const identity = new Identity({ did }, context);

      dsMockUtils.createApolloQueryMock(
        trustingAssetsQuery({ issuer: did }, new BigNumber(100), new BigNumber(0)),
        {
          trustedClaimIssuers: {
            nodes: assetIds.map((assetId, i) => ({
              asset: { id: assetId, isNftCollection: i === 1 },
            })),
            totalCount: assetIds.length,
          },
        }
      );

      assetIds.forEach(assetId =>
        when(getAssetIdFromMiddlewareSpy).calledWith(assetId).mockReturnValue(assetId)
      );

      const result = await identity.getTrustingAssets();

      expect(result[0]!.id).toBe(assetIds[0]);
      expect(result[0]).toBeInstanceOf(FungibleAsset);
      expect(result[1]!.id).toBe(assetIds[1]);
      expect(result[1]).toBeInstanceOf(NftCollection);
    });
  });

  describe('method: getHeldAssets', () => {
    const did = 'someDid';
    const assetIds = ['0x12341234123412341234123412341234', '0x5678'];

    it('should return a list of Assets', async () => {
      const identity = new Identity({ did }, context);

      assetIds.forEach(assetId =>
        when(getAssetIdFromMiddlewareSpy).calledWith({ id: assetId }).mockReturnValue(assetId)
      );
      dsMockUtils.createApolloQueryMock(assetHoldersQuery({ identityId: did }), {
        assetHolders: {
          nodes: assetIds.map(assetId => ({ asset: { id: assetId } })),
          totalCount: 2,
        },
      });

      let result = await identity.getHeldAssets();

      expect(result.data[0]!.id).toBe(assetIds[0]);
      expect(result.data[1]!.id).toBe(assetIds[1]);

      dsMockUtils.createApolloQueryMock(
        assetHoldersQuery(
          { identityId: did },
          new BigNumber(1),
          new BigNumber(0),
          AssetHoldersOrderBy.CreatedEventIdAsc
        ),
        {
          assetHolders: {
            nodes: assetIds.map(assetId => ({ asset: { id: assetId } })),
            totalCount: 2,
          },
        }
      );

      result = await identity.getHeldAssets({
        start: new BigNumber(0),
        size: new BigNumber(1),
        order: AssetHoldersOrderBy.CreatedEventIdAsc,
      });

      expect(result.data[0]!.id).toBe(assetIds[0]);
      expect(result.data[1]!.id).toBe(assetIds[1]);
    });
  });

  describe('method: getHoldingSummaries', () => {
    it('should list fungible Assets and collections together', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      getAssetIdFromMiddlewareSpy.mockImplementation(id => id);

      dsMockUtils.createApolloQueryMock(
        identityHoldingsQuery(
          { identityId: 'someDid', heldNow: true, search: 'some' },
          new BigNumber(2),
          new BigNumber(0)
        ),
        {
          assets: {
            totalCount: 3,
            nodes: [
              {
                id: '0x01',
                name: 'A',
                totalSupply: '0',
                holders: { nodes: [{ amount: '2000000', nftCount: 0 }] },
              },
              {
                id: '0x02',
                name: 'B',
                isNftCollection: true,
                totalSupply: '9',
                holders: { nodes: [{ amount: '0', nftCount: 4 }] },
              },
            ],
          },
        }
      );

      const { data, next, count } = await identity.getHoldingSummaries({
        search: 'some',
        heldNow: true,
        size: new BigNumber(2),
        start: new BigNumber(0),
      });

      expect(data.map(({ name, amount, nftCount }) => [name, +amount, +nftCount])).toEqual([
        ['A', 2, 0],
        ['B', 0, 4],
      ]);
      expect(next).toEqual(new BigNumber(2));
      expect(count).toEqual(new BigNumber(3));
    });

    it('should return an empty page for an Identity that has held nothing', async () => {
      const identity = new Identity({ did: 'someDid' }, context);

      dsMockUtils.createApolloQueryMock(identityHoldingsQuery({ identityId: 'someDid' }), {
        assets: { totalCount: 0, nodes: [] },
      });

      expect(await identity.getHoldingSummaries()).toEqual({
        data: [],
        next: null,
        count: new BigNumber(0),
      });
    });
  });

  describe('method: getHoldingBreakdown', () => {
    it('should return what each portfolio and Account holds', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      when(getAssetIdForMiddlewareSpy).calledWith('TICKER', context).mockResolvedValue('0x01');

      dsMockUtils.createApolloQueryMock(holdingsQuery({ assetId: '0x01', identityId: 'someDid' }), {
        holdings: {
          totalCount: 1,
          nodes: [
            {
              holderKind: HolderKind.Portfolio,
              portfolioId: 'someDid/2',
              accountId: null,
              identityId: 'someDid',
              amount: '5000000',
              nftCount: 0,
              frozen: '1000000',
              frozenSince: null,
            },
          ],
        },
      });

      const { data, next, count } = await identity.getHoldingBreakdown({ asset: 'TICKER' });

      expect(data[0]).toEqual(
        expect.objectContaining({
          amount: new BigNumber(5),
          nftCount: new BigNumber(0),
          frozen: new BigNumber(1),
          frozenSince: null,
        })
      );
      expect(next).toBeNull();
      expect(count).toEqual(new BigNumber(1));
    });
  });

  describe('method: getVenueSummaries', () => {
    it('should list the Venues the Identity owns', async () => {
      const identity = new Identity({ did: 'someDid' }, context);

      dsMockUtils.createApolloQueryMock(venuesQuery({ ownerId: 'someDid' }), {
        venues: {
          totalCount: 2,
          nodes: [
            {
              id: '0000000019',
              ownerId: 'someDid',
              type: 'Other',
              details: null,
              signers: ['someAddress'],
              instructions: { totalCount: 2 },
              createdEvent,
            },
            {
              id: '0000000018',
              ownerId: 'someDid',
              type: 'Other',
              details: 'some details',
              signers: [],
              instructions: { totalCount: 0 },
              createdEvent,
            },
          ],
        },
      });

      const { data, next, count } = await identity.getVenueSummaries();

      expect(data[0]).toEqual(
        expect.objectContaining({
          venue: expect.objectContaining({ id: new BigNumber(19) }),
          type: 'Other',
          description: '',
          instructionCount: new BigNumber(2),
        })
      );
      expect(data[0]!.allowedSigners.map(({ address }) => address)).toEqual(['someAddress']);
      expect(data[1]!.description).toBe('some details');
      expect(next).toBeNull();
      expect(count).toEqual(new BigNumber(2));
    });
  });

  describe('method: getMultiSigs', () => {
    it('should list the MultiSigs with the admin and payer the chain has', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const toRaw = (values: (string | undefined)[]): unknown[] =>
        values.map(value =>
          dsMockUtils.createMockOption(value ? dsMockUtils.createMockIdentityId(value) : undefined)
        );

      identityIdToStringSpy.mockImplementation(raw => raw.toString());
      jest
        .spyOn(utilsConversionModule, 'stringToAccountId')
        .mockImplementation(address => dsMockUtils.createMockAccountId(address));
      dsMockUtils.createQueryMock('multiSig', 'adminDid', { multi: toRaw(['admin', undefined]) });
      dsMockUtils.createQueryMock('multiSig', 'payingDid', {
        multi: toRaw([undefined, 'someDid']),
      });
      const node = {
        accountId: 'multi',
        signaturesRequired: 2,
        createdEvent,
        signers: {
          nodes: [
            { signerType: 'Account', signerValue: 'a', status: 'Approved' },
            { signerType: 'Account', signerValue: 'b', status: 'Authorized' },
            // an Identity could be a signer before 7.0
            { signerType: 'Identity', signerValue: '0x01', status: 'Approved' },
            { signerType: 'Identity', signerValue: '0x02', status: 'Authorized' },
          ],
        },
      };
      dsMockUtils.createApolloQueryMock(multiSigsQuery({ identityId: 'someDid' }), {
        multiSigs: {
          totalCount: 2,
          nodes: [
            { ...node, creatorId: null },
            { ...node, creatorId: 'someDid' },
          ],
        },
      });

      const { data, count } = await identity.getMultiSigs();

      expect(
        data.map(({ admin, payer, creator }) => [admin?.did, payer?.did, creator?.did])
      ).toEqual([
        ['admin', undefined, undefined],
        [undefined, 'someDid', 'someDid'],
      ]);
      expect(data[0]!.signers.map(({ address }) => address)).toEqual(['a']);
      expect(data[0]!.pendingSigners.map(({ address }) => address)).toEqual(['b']);
      expect(data[0]!.requiredSignatures).toEqual(new BigNumber(2));
      expect(count).toEqual(new BigNumber(2));
    });

    it('should not read the chain for an empty page', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const adminMock = dsMockUtils.createQueryMock('multiSig', 'adminDid');
      dsMockUtils.createApolloQueryMock(multiSigsQuery({ identityId: 'someDid' }), {
        multiSigs: { totalCount: 0, nodes: [] },
      });

      expect((await identity.getMultiSigs()).data).toEqual([]);
      expect(adminMock.multi).not.toHaveBeenCalled();
    });
  });

  describe('method: getAssetHoldings', () => {
    const did = 'someDid';
    const assetIds = ['0x12341234123412341234123412341234', '0x5678'];

    it('should return each Asset with the amount held', async () => {
      const identity = new Identity({ did }, context);

      assetIds.forEach(assetId =>
        when(getAssetIdFromMiddlewareSpy).calledWith({ id: assetId }).mockReturnValue(assetId)
      );

      dsMockUtils.createApolloQueryMock(assetHoldersQuery({ identityId: did }), {
        assetHolders: {
          nodes: [
            { asset: { id: assetIds[0] }, amount: '1000000' },
            { asset: { id: assetIds[1] }, amount: '0' },
          ],
          totalCount: 2,
        },
      });

      const result = await identity.getAssetHoldings();

      expect(result.data[0]!.asset.id).toBe(assetIds[0]);
      expect(result.data[0]!.amount).toEqual(new BigNumber(1));
      // a holding the Identity has transferred away in full is still returned, at zero
      expect(result.data[1]!.amount).toEqual(new BigNumber(0));
      expect(result.count).toEqual(new BigNumber(2));
    });

    it('should ask the indexer to exclude zero balances when heldNow is passed', async () => {
      const identity = new Identity({ did }, context);

      when(getAssetIdFromMiddlewareSpy)
        .calledWith({ id: assetIds[0] })
        .mockReturnValue(assetIds[0]!);

      dsMockUtils.createApolloQueryMock(
        assetHoldersQuery({ identityId: did, amount: '0' }, undefined, undefined, undefined),
        {
          assetHolders: {
            nodes: [{ asset: { id: assetIds[0] }, amount: '1000000' }],
            totalCount: 1,
          },
        }
      );

      const result = await identity.getAssetHoldings({ heldNow: true });

      expect(result.data).toHaveLength(1);
      expect(result.count).toEqual(new BigNumber(1));
    });
  });

  describe('method: getHeldNfts', () => {
    const did = 'someDid';
    const assetIds = ['0x12341234123412341234123412341234', '0x4321'];

    it('should return a list of HeldNfts with how many NFTs each collection holds', async () => {
      const identity = new Identity({ did }, context);

      assetIds.forEach(assetId =>
        when(getAssetIdFromMiddlewareSpy).calledWith(assetId).mockReturnValue(assetId)
      );

      dsMockUtils.createApolloQueryMock(nftHoldersQuery({ identityId: did }), {
        assetHolders: {
          nodes: assetIds.map((assetId, i) => ({ asset: { id: assetId }, nftCount: i * 3 })),
          totalCount: 2,
        },
      });

      let result = await identity.getHeldNfts();

      expect(result.data[0]!.collection.id).toBe(assetIds[0]);
      expect(result.data[0]!.nftCount).toEqual(new BigNumber(0));
      expect(result.data[1]!.collection.id).toBe(assetIds[1]);
      expect(result.data[1]!.nftCount).toEqual(new BigNumber(3));

      dsMockUtils.createApolloQueryMock(
        nftHoldersQuery(
          { identityId: did },
          new BigNumber(1),
          new BigNumber(0),
          AssetHoldersOrderBy.CreatedEventIdAsc
        ),
        {
          assetHolders: {
            nodes: [{ asset: { id: assetIds[0] }, nftCount: 2 }],
            totalCount: 2,
          },
        }
      );

      result = await identity.getHeldNfts({
        start: new BigNumber(0),
        size: new BigNumber(1),
        orderBy: AssetHoldersOrderBy.CreatedEventIdAsc,
      });

      expect(result.data).toEqual([
        { collection: expect.objectContaining({ id: assetIds[0] }), nftCount: new BigNumber(2) },
      ]);
      expect(result.next).toEqual(new BigNumber(1));
    });

    it('should ask the indexer to exclude collections held down to nothing', async () => {
      const identity = new Identity({ did }, context);

      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const assetId = assetIds[0]!;
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId).mockReturnValue(assetId);

      dsMockUtils.createApolloQueryMock(
        nftHoldersQuery({ identityId: did, heldNow: true }, undefined, undefined, undefined),
        {
          assetHolders: {
            nodes: [{ asset: { id: assetId }, nftCount: 1 }],
            totalCount: 1,
          },
        }
      );

      const result = await identity.getHeldNfts({ heldNow: true });

      expect(result.data).toHaveLength(1);
      expect(result.count).toEqual(new BigNumber(1));
    });

    it('should still order by the deprecated `order` it was published with', async () => {
      const identity = new Identity({ did }, context);

      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const assetId = assetIds[0]!;
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId).mockReturnValue(assetId);

      dsMockUtils.createApolloQueryMock(
        nftHoldersQuery(
          { identityId: did },
          undefined,
          undefined,
          AssetHoldersOrderBy.CreatedEventIdAsc
        ),
        {
          assetHolders: {
            nodes: [{ asset: { id: assetId }, nftCount: 1 }],
            totalCount: 1,
          },
        }
      );

      const result = await identity.getHeldNfts({ order: AssetHoldersOrderBy.CreatedEventIdAsc });

      expect(result.data).toHaveLength(1);
    });

    it('should throw when both `order` and `orderBy` are passed, since neither can be meant', () => {
      const identity = new Identity({ did }, context);

      return expect(
        identity.getHeldNfts({
          order: AssetHoldersOrderBy.CreatedEventIdAsc,
          orderBy: AssetHoldersOrderBy.CreatedEventIdDesc,
        })
      ).rejects.toThrow('Pass "orderBy" or the deprecated "order", not both');
    });
  });

  describe('method: getHeldNftsOfCollection', () => {
    const did = 'someDid';
    const assetId = '0x12341234123412341234123412341234';

    it('should return a page of the NFTs this Identity holds in a collection', async () => {
      const identity = new Identity({ did }, context);

      when(getAssetIdForMiddlewareSpy).calledWith(assetId, context).mockResolvedValue(assetId);
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId).mockReturnValue(assetId);

      dsMockUtils.createApolloQueryMock(
        heldNftsQuery({ identityId: did, assetId }, new BigNumber(2), new BigNumber(0)),
        {
          nfts: {
            nodes: [{ nftId: '1' }, { nftId: '3' }],
            totalCount: 5,
          },
        }
      );

      const result = await identity.getHeldNftsOfCollection({
        collection: assetId,
        size: new BigNumber(2),
        start: new BigNumber(0),
      });

      expect(result.data).toEqual([
        expect.objectContaining({
          id: new BigNumber(1),
          collection: expect.objectContaining({ id: assetId }),
        }),
        expect.objectContaining({ id: new BigNumber(3) }),
      ]);
      expect(result.count).toEqual(new BigNumber(5));
      expect(result.next).toEqual(new BigNumber(2));
    });

    it('should not check that an NftCollection is a collection', async () => {
      const identity = new Identity({ did }, context);
      const collection = entityMockUtils.getNftCollectionInstance({ assetId, exists: false });

      when(getAssetIdForMiddlewareSpy).calledWith(collection, context).mockResolvedValue(assetId);
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId).mockReturnValue(assetId);

      dsMockUtils.createApolloQueryMock(heldNftsQuery({ identityId: did, assetId }), {
        nfts: {
          nodes: [{ nftId: '1' }],
          totalCount: 1,
        },
      });

      const result = await identity.getHeldNftsOfCollection({ collection });

      expect(collection.exists).not.toHaveBeenCalled();
      expect(result.data).toEqual([expect.objectContaining({ id: new BigNumber(1) })]);
      expect(result.count).toEqual(new BigNumber(1));
    });

    it('should throw if the Asset ID names an Asset that is not an NFT collection', () => {
      const identity = new Identity({ did }, context);

      entityMockUtils.configureMocks({ nftCollectionOptions: { exists: false } });
      when(getAssetIdForMiddlewareSpy).calledWith(assetId, context).mockResolvedValue(assetId);
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId).mockReturnValue(assetId);

      return expect(identity.getHeldNftsOfCollection({ collection: assetId })).rejects.toThrow(
        'The Asset is not an NFT collection'
      );
    });
  });

  describe('method: getVenues', () => {
    let did: string;
    let venueId: BigNumber;

    let rawDid: PolymeshPrimitivesIdentityId;
    let rawVenueId: u64;

    beforeAll(() => {
      did = 'someDid';
      venueId = new BigNumber(10);

      rawDid = dsMockUtils.createMockIdentityId(did);
      rawVenueId = dsMockUtils.createMockU64(venueId);
    });

    beforeEach(() => {
      when(stringToIdentityIdSpy).calledWith(did, context).mockReturnValue(rawDid);
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return a list of Venues', async () => {
      when(u64ToBigNumberSpy).calledWith(rawVenueId).mockReturnValue(venueId);
      const mock = dsMockUtils.createQueryMock('settlement', 'userVenues');
      const mockStorageKey = { args: [rawDid, rawVenueId] };

      mock.keys = jest.fn().mockResolvedValue([mockStorageKey]);

      const identity = new Identity({ did }, context);

      const result = await identity.getVenues();
      expect(result[0]!.id).toEqual(venueId);
    });
  });

  describe('method: exists', () => {
    it('should return whether the Identity exists', async () => {
      const identity = new Identity({ did: 'someDid' }, context);

      dsMockUtils.createQueryMock('identity', 'didRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockIdentityDidRecord({
            primaryKey: dsMockUtils.createMockOption(dsMockUtils.createMockAccountId('someId')),
          })
        ),
      });

      await expect(identity.exists()).resolves.toBe(true);

      dsMockUtils.createQueryMock('identity', 'didRecords', {
        returnValue: dsMockUtils.createMockOption(),
      });

      await expect(identity.exists()).resolves.toBe(false);

      dsMockUtils.createQueryMock('identity', 'didRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockIdentityDidRecord({
            primaryKey: dsMockUtils.createMockOption(),
          })
        ),
      });

      return expect(identity.exists()).resolves.toBe(false);
    });
  });

  describe('method: getInstructions & getInvolvedInstructions', () => {
    let id1: BigNumber;
    let id2: BigNumber;
    let id3: BigNumber;
    let id4: BigNumber;
    let id5: BigNumber;
    let identity: Identity;

    afterAll(() => {
      jest.restoreAllMocks();
    });

    beforeEach(() => {
      id1 = new BigNumber(1);
      id2 = new BigNumber(2);
      id3 = new BigNumber(3);
      id4 = new BigNumber(4);
      id5 = new BigNumber(5);

      jest
        .spyOn(utilsConversionModule, 'stringToAccountId')
        .mockReturnValue(dsMockUtils.createMockAccountId('someAddress'));
      const did = 'someDid';
      identity = new Identity({ did }, context);
      identity.getPrimaryAccount = jest.fn().mockResolvedValue({
        account: entityMockUtils.getAccountInstance(),
        permissions: {
          assets: null,
          transactions: null,
          portfolios: null,
        },
      });
      identity.getSecondaryAccounts = jest.fn().mockResolvedValue({ data: [], next: null });

      const defaultPortfolioDid = 'someDid';
      const numberedPortfolioDid = 'someDid';
      const numberedPortfolioId = new BigNumber(1);
      const custodiedPortfolioDid = 'someOtherDid';
      const custodiedPortfolioId = new BigNumber(1);

      const defaultPortfolio = entityMockUtils.getDefaultPortfolioInstance({
        did: defaultPortfolioDid,
        isCustodiedBy: true,
      });

      const numberedPortfolio = entityMockUtils.getNumberedPortfolioInstance({
        did: numberedPortfolioDid,
        id: numberedPortfolioId,
        isCustodiedBy: false,
      });

      const custodiedPortfolio = entityMockUtils.getNumberedPortfolioInstance({
        did: custodiedPortfolioDid,
        id: custodiedPortfolioId,
      });

      identity.portfolios.getPortfolios = jest
        .fn()
        .mockResolvedValue([defaultPortfolio, numberedPortfolio]);

      identity.portfolios.getCustodiedPortfolios = jest
        .fn()
        .mockResolvedValue({ data: [custodiedPortfolio], next: null });

      const portfolioLikeToPortfolioIdSpy = jest.spyOn(
        utilsConversionModule,
        'portfolioLikeToPortfolioId'
      );

      when(portfolioLikeToPortfolioIdSpy)
        .calledWith(defaultPortfolio)
        .mockReturnValue({ did: defaultPortfolioDid, number: undefined });
      when(portfolioLikeToPortfolioIdSpy)
        .calledWith(numberedPortfolio)
        .mockReturnValue({ did: numberedPortfolioDid, number: numberedPortfolioId });

      const rawPortfolioHolder = dsMockUtils.createMockAssetHolder({
        Portfolio: dsMockUtils.createMockPortfolioId({
          did: dsMockUtils.createMockIdentityId(did),
          kind: dsMockUtils.createMockPortfolioKind('Default'),
        }),
      });

      const rawNumberedPortfolioHolder = dsMockUtils.createMockAssetHolder({
        Portfolio: dsMockUtils.createMockPortfolioId({
          did: dsMockUtils.createMockIdentityId(numberedPortfolioDid),
          kind: dsMockUtils.createMockPortfolioKind({
            User: dsMockUtils.createMockU64(numberedPortfolioId),
          }),
        }),
      });

      const rawCustodiedPortfolioHolder = dsMockUtils.createMockAssetHolder({
        Portfolio: dsMockUtils.createMockPortfolioId({
          did: dsMockUtils.createMockIdentityId(custodiedPortfolioDid),
          kind: dsMockUtils.createMockPortfolioKind({
            User: dsMockUtils.createMockU64(custodiedPortfolioId),
          }),
        }),
      });

      const rawAccountHolder = dsMockUtils.createMockAssetHolder({
        Account: dsMockUtils.createMockAccountId('someAddress'),
      });

      const assetHolderToMeshAssetHolderIdSpy = jest.spyOn(
        utilsConversionModule,
        'assetHolderIdToMeshAssetHolder'
      );

      when(assetHolderToMeshAssetHolderIdSpy)
        .calledWith({ did, number: undefined }, context)
        .mockReturnValue(rawPortfolioHolder);

      when(assetHolderToMeshAssetHolderIdSpy)
        .calledWith({ did: numberedPortfolioDid, number: numberedPortfolioId }, context)
        .mockReturnValue(rawNumberedPortfolioHolder);

      when(assetHolderToMeshAssetHolderIdSpy)
        .calledWith({ did: custodiedPortfolioDid, number: custodiedPortfolioId }, context)
        .mockReturnValue(rawCustodiedPortfolioHolder);

      when(assetHolderToMeshAssetHolderIdSpy)
        .calledWith('someAddress', context)
        .mockReturnValue(rawAccountHolder);

      const userAuthsMock = dsMockUtils.createQueryMock('settlement', 'userAffirmations');

      const rawId1 = dsMockUtils.createMockU64(id1);
      const rawId2 = dsMockUtils.createMockU64(id2);
      const rawId3 = dsMockUtils.createMockU64(id3);
      const rawId4 = dsMockUtils.createMockU64(id4);
      const rawId5 = dsMockUtils.createMockU64(id5);

      const entriesMock = jest.fn();
      when(entriesMock)
        .calledWith(rawPortfolioHolder)
        .mockResolvedValue([
          tuple(
            { args: [rawPortfolioHolder, rawId1] },
            dsMockUtils.createMockAffirmationStatus('Affirmed')
          ),
          tuple(
            { args: [rawPortfolioHolder, rawId2] },
            dsMockUtils.createMockAffirmationStatus('Pending')
          ),
          tuple(
            { args: [rawPortfolioHolder, rawId3] },
            dsMockUtils.createMockAffirmationStatus('Unknown')
          ),
          tuple(
            { args: [rawPortfolioHolder, rawId4] },
            dsMockUtils.createMockAffirmationStatus('Affirmed')
          ),
        ]);

      when(entriesMock).calledWith(rawAccountHolder).mockResolvedValue([]);

      when(entriesMock)
        .calledWith(rawCustodiedPortfolioHolder)
        .mockResolvedValue([
          tuple(
            { args: [rawCustodiedPortfolioHolder, rawId1] },
            dsMockUtils.createMockAffirmationStatus('Affirmed')
          ),
          tuple(
            { args: [rawCustodiedPortfolioHolder, rawId2] },
            dsMockUtils.createMockAffirmationStatus('Affirmed')
          ),
        ]);

      when(entriesMock)
        .calledWith(rawNumberedPortfolioHolder)
        .mockResolvedValue([
          tuple(
            { args: [rawNumberedPortfolioHolder, rawId5] },
            dsMockUtils.createMockAffirmationStatus('Pending')
          ),
        ]);

      userAuthsMock.entries = entriesMock;

      const instructionStatusesMock = dsMockUtils.createQueryMock(
        'settlement',
        'instructionStatuses',
        {
          multi: [],
        }
      );

      const multiMock = jest.fn();

      const rawInstructionStatuses = [
        dsMockUtils.createMockInstructionStatus('Pending'),
        dsMockUtils.createMockInstructionStatus('Pending'),
        dsMockUtils.createMockInstructionStatus('Unknown'),
        dsMockUtils.createMockInstructionStatus('Failed'),
      ];

      multiMock.mockResolvedValueOnce([
        ...rawInstructionStatuses,
        rawInstructionStatuses[0],
        rawInstructionStatuses[1],
      ]);
      multiMock.mockResolvedValueOnce([
        ...rawInstructionStatuses,
        rawInstructionStatuses[0],
        rawInstructionStatuses[1],
      ]);
      multiMock.mockResolvedValueOnce([
        dsMockUtils.createMockInstruction({
          instructionId: dsMockUtils.createMockU64(id5),
          venueId: dsMockUtils.createMockOption(dsMockUtils.createMockU64()),
          settlementType: dsMockUtils.createMockSettlementType('SettleOnAffirmation'),
          createdAt: dsMockUtils.createMockOption(),
          tradeDate: dsMockUtils.createMockOption(),
          valueDate: dsMockUtils.createMockOption(),
        }),
      ]);

      instructionStatusesMock.multi = multiMock;
    });

    it('should return all instructions in which the identity is involved, grouped by status', async () => {
      const result = await identity.getInstructions();

      expect(result).toEqual({
        affirmed: [expect.objectContaining({ id: id1 })],
        pending: [expect.objectContaining({ id: id2 })],
        failed: [expect.objectContaining({ id: id4 })],
      });
    });

    it('should return all instructions in which the identity is involved, grouped by role and status', async () => {
      const result = await identity.getInvolvedInstructions();

      // the type declares the group as well: this doesn't compile otherwise
      const partiallyAffirmed: Instruction[] = [
        ...result.owned.partiallyAffirmed,
        ...result.custodied.partiallyAffirmed,
      ];
      expect(partiallyAffirmed).toHaveLength(
        result.owned.partiallyAffirmed.length + result.custodied.partiallyAffirmed.length
      );
      expect(result).toEqual({
        owned: {
          affirmed: [],
          pending: [expect.objectContaining({ id: id5 })],
          failed: [],
          partiallyAffirmed: [],
        },
        custodied: {
          affirmed: [expect.objectContaining({ id: id1 })],
          pending: [],
          failed: [expect.objectContaining({ id: id4 })],
          partiallyAffirmed: [expect.objectContaining({ id: id2 })],
        },
      });
    });
  });

  describe('method: areSecondaryAccountsFrozen', () => {
    let frozenMock: jest.Mock;
    let boolValue: boolean;
    let rawBoolValue: bool;

    beforeAll(() => {
      boolValue = true;
      rawBoolValue = dsMockUtils.createMockBool(boolValue);
    });

    beforeEach(() => {
      frozenMock = dsMockUtils.createQueryMock('identity', 'isDidFrozen');
    });

    it('should return whether secondary key is frozen or not', async () => {
      const identity = new Identity({ did: 'someDid' }, context);

      frozenMock.mockResolvedValue(rawBoolValue);

      const result = await identity.areSecondaryAccountsFrozen();

      expect(result).toBe(boolValue);
    });

    it('should allow subscription', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const unsubCallback = 'unsubCallBack';

      frozenMock.mockImplementation((_, cbFunc) => {
        cbFunc(rawBoolValue);
        return unsubCallback;
      });

      const callback = jest.fn();
      const result = await identity.areSecondaryAccountsFrozen(callback);

      expect(result).toBe(unsubCallback);
      expect(callback).toBeCalledWith(boolValue);
    });
  });

  describe('method: getStakingRewards', () => {
    it("should read the rewards of the Identity's stashes", async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const expected = { data: [], next: null, count: new BigNumber(0) };
      const getStakingRewardsSpy = jest
        .spyOn(stakingRewardsModule, 'getStakingRewards')
        .mockResolvedValue(expected);

      const result = await identity.getStakingRewards();

      expect(getStakingRewardsSpy).toHaveBeenCalledWith(context, { identityId: 'someDid' }, {});
      expect(result).toBe(expected);

      getStakingRewardsSpy.mockRestore();
    });
  });

  describe('method: getStakingRewardTotals', () => {
    it("should add up the rewards of the Identity's stashes", async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const expected = { total: new BigNumber(0), count: new BigNumber(0), breakdown: [] };
      const totalsSpy = jest
        .spyOn(stakingRewardsModule, 'getStakingRewardTotals')
        .mockResolvedValue(expected);

      expect(await identity.getStakingRewardTotals()).toBe(expected);
      expect(totalsSpy).toHaveBeenCalledWith(context, { identityId: 'someDid' }, {});

      totalsSpy.mockRestore();
    });
  });

  describe('method: getDistributionPayments', () => {
    const did = 'someDid';
    const node = { targetId: did, amount: '1000000' };
    const payment = { amount: new BigNumber(1) } as unknown as ReceivedDistributionPayment;

    let conversionSpy: jest.SpyInstance;
    // its own spy: earlier tests restore every mock, the suite's spy included
    let assetIdSpy: jest.SpyInstance;

    beforeEach(() => {
      conversionSpy = jest
        .spyOn(utilsConversionModule, 'middlewareDistributionPaymentToReceivedDistributionPayment')
        .mockReturnValue(payment);
      assetIdSpy = jest.spyOn(utilsInternalModule, 'getAssetIdForMiddleware');
    });

    afterEach(() => {
      conversionSpy.mockRestore();
      assetIdSpy.mockRestore();
    });

    it("should return the Identity's payments, newest first", async () => {
      const identity = new Identity({ did }, context);

      dsMockUtils.createApolloQueryMock(
        distributionPaymentsQuery(
          { targetId: did },
          undefined,
          undefined,
          DistributionPaymentsOrderBy.IdDesc
        ),
        { distributionPayments: { nodes: [node], totalCount: 1 } }
      );

      const result = await identity.getDistributionPayments();

      expect(conversionSpy).toHaveBeenCalledWith(node, context);
      expect(result).toEqual({ data: [payment], next: null, count: new BigNumber(1) });
    });

    it('should page the payments and pass the order on', async () => {
      const identity = new Identity({ did }, context);
      const size = new BigNumber(1);
      const start = new BigNumber(0);

      dsMockUtils.createApolloQueryMock(
        distributionPaymentsQuery({ targetId: did }, size, start, [
          DistributionPaymentsOrderBy.AmountDesc,
        ]),
        { distributionPayments: { nodes: [node], totalCount: 3 } }
      );

      const result = await identity.getDistributionPayments({
        size,
        start,
        orderBy: [DistributionPaymentsOrderBy.AmountDesc],
      });

      expect(result.count).toEqual(new BigNumber(3));
      expect(result.next).toEqual(new BigNumber(1));
    });

    it("should keep only the payments of an Asset's distributions, or in a currency", async () => {
      const identity = new Identity({ did }, context);

      when(assetIdSpy).calledWith('TICKER', context).mockResolvedValue('0x1234');
      when(assetIdSpy).calledWith('USDC', context).mockResolvedValue('0x5678');

      dsMockUtils.createApolloQueryMock(
        distributionPaymentsQuery(
          { targetId: did, assetId: '0x1234', currencyId: '0x5678' },
          undefined,
          undefined,
          DistributionPaymentsOrderBy.IdDesc
        ),
        { distributionPayments: { nodes: [node], totalCount: 1 } }
      );

      const result = await identity.getDistributionPayments({ asset: 'TICKER', currency: 'USDC' });

      expect(result.data).toEqual([payment]);
    });

    it('should keep only the payments of one distribution of an Asset', async () => {
      const identity = new Identity({ did }, context);

      when(assetIdSpy).calledWith('TICKER', context).mockResolvedValue('0x1234');

      dsMockUtils.createApolloQueryMock(
        distributionPaymentsQuery(
          { targetId: did, distributionId: '0x1234/3' },
          undefined,
          undefined,
          DistributionPaymentsOrderBy.IdDesc
        ),
        { distributionPayments: { nodes: [node], totalCount: 1 } }
      );

      const result = await identity.getDistributionPayments({
        asset: 'TICKER',
        distributionId: new BigNumber(3),
      });

      expect(result.data).toEqual([payment]);
    });

    it('should ignore an empty Asset or currency, as holder history does', async () => {
      const identity = new Identity({ did }, context);

      dsMockUtils.createApolloQueryMock(
        distributionPaymentsQuery(
          { targetId: did },
          undefined,
          undefined,
          DistributionPaymentsOrderBy.IdDesc
        ),
        { distributionPayments: { nodes: [node], totalCount: 1 } }
      );

      const result = await identity.getDistributionPayments({ asset: '', currency: '' });

      expect(assetIdSpy).not.toHaveBeenCalled();
      expect(result.data).toEqual([payment]);
    });

    it('should throw if a distribution ID is given without its Asset', () => {
      const identity = new Identity({ did }, context);

      return expect(
        identity.getDistributionPayments({ distributionId: new BigNumber(3) })
      ).rejects.toThrow(
        new PolymeshError({
          code: ErrorCode.ValidationError,
          message: 'A distribution ID is only unique within its Asset: pass the Asset too',
        })
      );
    });
  });

  describe('method: getPendingDistributions', () => {
    let assets: FungibleAsset[];
    let distributions: DistributionWithDetails[];
    let expectedDistribution: DistributionWithDetails;

    beforeAll(() => {
      assets = [
        entityMockUtils.getFungibleAssetInstance({ assetId: '0x1111' }),
        entityMockUtils.getFungibleAssetInstance({ assetId: '0x2222' }),
      ];
      const distributionTemplate = {
        expiryDate: null,
        perShare: new BigNumber(1),
        checkpoint: entityMockUtils.getCheckpointInstance({
          balance: new BigNumber(1000),
        }),
        paymentDate: new Date('10/14/1987'),
      };
      const detailsTemplate = {
        remainingFunds: new BigNumber(10000),
        fundsReclaimed: false,
      };
      expectedDistribution = {
        distribution: entityMockUtils.getDividendDistributionInstance(distributionTemplate),
        details: detailsTemplate,
      };
      distributions = [
        expectedDistribution,
        {
          distribution: entityMockUtils.getDividendDistributionInstance({
            ...distributionTemplate,
            expiryDate: new Date('10/14/1987'),
          }),
          details: detailsTemplate,
        },
        {
          distribution: entityMockUtils.getDividendDistributionInstance({
            ...distributionTemplate,
            paymentDate: new Date(Date.now() + 3 * 60 * 1000),
          }),
          details: detailsTemplate,
        },
        {
          distribution: entityMockUtils.getDividendDistributionInstance({
            ...distributionTemplate,
            id: new BigNumber(5),
            assetId: '0x9999',
            isPaidTo: true,
          }),
          details: detailsTemplate,
        },
        // nothing is owed: not a target, or held none of the Asset on the record date
        {
          distribution: entityMockUtils.getDividendDistributionInstance({
            ...distributionTemplate,
            id: new BigNumber(6),
            getParticipant: null,
          }),
          details: detailsTemplate,
        },
      ];
    });

    beforeEach(() => {
      when(context.getDividendDistributionsForAssets)
        .calledWith({ assets })
        .mockResolvedValue(distributions);
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return all distributions where the Identity can claim funds', async () => {
      const identity = new Identity({ did: 'someDid' }, context);

      const assetHoldingsSpy = jest.spyOn(identity, 'getAssetHoldings');
      assetHoldingsSpy
        .mockResolvedValueOnce({
          data: [{ asset: assets[0]!, amount: new BigNumber(10) }],
          next: new BigNumber(1),
        })
        .mockResolvedValue({
          data: [{ asset: assets[1]!, amount: new BigNumber(20) }],
          next: null,
        });

      const result = await identity.getPendingDistributions();

      expect(result).toEqual([expectedDistribution]);
      // a paid one is left out without reading what it paid
      expect(distributions[3]!.distribution.getParticipant).not.toHaveBeenCalled();
      // asked about this Identity, not the signing one it defaults to
      expect(expectedDistribution.distribution.getParticipant).toHaveBeenCalledWith({ identity });
    });
  });

  describe('method: getSecondaryAccounts', () => {
    const accountId = 'someAccountId';

    let account: Account;
    let fakeResult: PermissionedAccount[];

    let rawPrimaryKeyRecord: PolymeshPrimitivesSecondaryKeyKeyRecord;
    let rawSecondaryKeyRecord: PolymeshPrimitivesSecondaryKeyKeyRecord;
    let rawMultiSigKeyRecord: PolymeshPrimitivesSecondaryKeyKeyRecord;
    let rawDidRecord: StorageKey;
    let meshPermissionsToPermissionsSpy: jest.SpyInstance<
      Permissions,
      [PolymeshPrimitivesSecondaryKeyPermissions, Context]
    >;
    let getSecondaryAccountPermissionsSpy: jest.SpyInstance;
    let getAccountsSpy: jest.SpyInstance;
    let accountIdToStringSpy: jest.SpyInstance<string, [AccountId]>;

    beforeAll(() => {
      account = entityMockUtils.getAccountInstance({ address: accountId });
      meshPermissionsToPermissionsSpy = jest.spyOn(
        utilsConversionModule,
        'meshPermissionsToPermissions'
      );
      getSecondaryAccountPermissionsSpy = jest.spyOn(
        utilsInternalModule,
        'getSecondaryAccountPermissions'
      );
      fakeResult = [
        {
          account,
          permissions: {
            assets: null,
            portfolios: null,
            transactions: null,
            transactionGroups: [],
          },
        },
      ];
      accountIdToStringSpy = jest.spyOn(utilsConversionModule, 'accountIdToString');
      accountIdToStringSpy.mockReturnValue(accountId);
      getAccountsSpy = jest.spyOn(utilsInternalModule, 'getAccounts');
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    beforeEach(() => {
      rawPrimaryKeyRecord = dsMockUtils.createMockKeyRecord({
        PrimaryKey: dsMockUtils.createMockIdentityId('someDid'),
      });
      rawSecondaryKeyRecord = dsMockUtils.createMockKeyRecord({
        SecondaryKey: dsMockUtils.createMockIdentityId(),
      });
      rawMultiSigKeyRecord = dsMockUtils.createMockKeyRecord({
        MultiSigSignerKey: dsMockUtils.createMockAccountId('someAddress'),
      });
      rawDidRecord = {
        args: [dsMockUtils.createMockIdentityId(), dsMockUtils.createMockAccountId(accountId)],
      } as unknown as StorageKey;
      const entriesMock = jest.fn();
      entriesMock.mockResolvedValue([[rawDidRecord]]);
      dsMockUtils.createQueryMock('identity', 'didKeys', {
        entries: [[rawDidRecord.args, true]],
      });
      when(getAccountsSpy).calledWith([accountId], context).mockResolvedValue([account]);

      meshPermissionsToPermissionsSpy.mockReturnValue({
        assets: null,
        portfolios: null,
        transactions: null,
        transactionGroups: [],
      });
    });

    it('should return a list of Accounts', async () => {
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        multi: [
          dsMockUtils.createMockOption(rawPrimaryKeyRecord),
          dsMockUtils.createMockOption(rawSecondaryKeyRecord),
          dsMockUtils.createMockOption(rawMultiSigKeyRecord),
        ],
      });

      getSecondaryAccountPermissionsSpy.mockReturnValue(fakeResult);
      const identity = new Identity({ did: 'someDid' }, context);

      let result = await identity.getSecondaryAccounts();
      expect(result).toEqual({ data: fakeResult, next: null });

      result = await identity.getSecondaryAccounts({ size: new BigNumber(20) });
      expect(result).toEqual({ data: fakeResult, next: null });
    });

    it('should allow subscription', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const unsubCallback = 'unsubCallBack';

      const callback = jest.fn();

      getSecondaryAccountPermissionsSpy.mockResolvedValue([
        {
          account,
          permissions: {
            assets: null,
            portfolios: null,
            transactions: null,
            transactionGroups: [],
          },
        },
      ]);
      getSecondaryAccountPermissionsSpy.mockReturnValue(unsubCallback);

      const result = await identity.getSecondaryAccounts(callback);

      expect(result).toBe(unsubCallback);
    });
  });

  describe('method: toHuman', () => {
    it('should return a human readable version of the entity', () => {
      const identity = new Identity({ did: 'someDid' }, context);
      expect(identity.toHuman()).toBe('someDid');
    });
  });

  describe('method: getHistoricalInstructions', () => {
    let calculateNextSpy: jest.SpyInstance;

    beforeAll(() => {
      calculateNextSpy = jest.spyOn(utilsInternalModule, 'calculateNextKey');
    });

    it('should return the list of all instructions where the Identity was involved', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const middlewareInstructionToHistoricInstructionSpy = jest.spyOn(
        utilsConversionModule,
        'middlewareInstructionToHistoricInstruction'
      );

      const instructionsResponse = {
        totalCount: 5,
        nodes: [
          {
            id: '1',
            legs: { nodes: [], totalCount: 0 },
            affirmations: { nodes: [], totalCount: 0 },
          },
        ],
      };

      const query = await historicalInstructionsQuery({ identity: identity.did }, context);

      dsMockUtils.createApolloQueryMock(query, {
        instructions: instructionsResponse,
      });

      const mockHistoricInstruction = 'mockData' as unknown as HistoricInstruction;

      middlewareInstructionToHistoricInstructionSpy.mockReturnValue(mockHistoricInstruction);

      const result = await identity.getHistoricalInstructions();

      expect(result).toEqual({
        data: [mockHistoricInstruction],
        next: new BigNumber(1),
        count: new BigNumber(5),
      });
      expect(calculateNextSpy).toHaveBeenCalledWith(new BigNumber(5), 1, undefined);
    });

    it('should return the list of all instructions where the Identity was involved when using pagination', async () => {
      const identity = new Identity({ did: 'someDid' }, context);
      const start = new BigNumber(0);

      const middlewareInstructionToHistoricInstructionSpy = jest.spyOn(
        utilsConversionModule,
        'middlewareInstructionToHistoricInstruction'
      );

      calculateNextSpy = jest.spyOn(utilsInternalModule, 'calculateNextKey');
      const instructionsResponse = {
        totalCount: 5,
        nodes: [
          {
            id: '1',
            legs: { nodes: [], totalCount: 0 },
            affirmations: { nodes: [], totalCount: 0 },
          },
        ],
      };

      const query = await historicalInstructionsQuery({ identity: identity.did }, context);

      dsMockUtils.createApolloQueryMock(query, {
        instructions: instructionsResponse,
      });

      const mockHistoricInstruction = 'mockData' as unknown as HistoricInstruction;

      middlewareInstructionToHistoricInstructionSpy.mockReturnValue(mockHistoricInstruction);

      const result = await identity.getHistoricalInstructions({ start });

      expect(result).toEqual({
        data: [mockHistoricInstruction],
        next: new BigNumber(1),
        count: new BigNumber(5),
      });
      expect(calculateNextSpy).toHaveBeenCalledWith(new BigNumber(5), 1, start);
    });

    it('should read the instructions in the order the filter asks for', async () => {
      const identity = new Identity({ did: 'someDid' }, context);

      jest
        .spyOn(utilsConversionModule, 'middlewareInstructionToHistoricInstruction')
        .mockReturnValue('mockData' as unknown as HistoricInstruction);

      const query = await historicalInstructionsQuery(
        { identity: identity.did },
        context,
        InstructionsOrderBy.CreatedEventIdAsc
      );

      dsMockUtils.createApolloQueryMock(query, {
        instructions: { totalCount: 0, nodes: [] },
      });

      const result = await identity.getHistoricalInstructions({
        orderBy: InstructionsOrderBy.CreatedEventIdAsc,
      });

      expect(result.count).toEqual(new BigNumber(0));
    });
  });

  describe('method: preApprovedAssets', () => {
    it('should the list of pre-approved assets for the identity', async () => {
      const did = 'someDid';
      const assetId = '12341234-1234-1234-1234-123412341234';
      const rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
      const rawDid = dsMockUtils.createMockIdentityId(did);
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      when(identityIdToStringSpy).calledWith(rawDid).mockReturnValue(did);

      dsMockUtils.createQueryMock('asset', 'preApprovedAsset', {
        entries: [tuple([rawDid, rawAssetId], dsMockUtils.createMockBool(true))],
      });

      const result = await identity.preApprovedAssets();

      expect(result).toEqual({
        data: [expect.objectContaining({ id: assetId })],
        next: null,
      });
    });
  });

  describe('method: isAssetPreApproved', () => {
    it('should return whether the asset is pre-approved or not', async () => {
      const did = 'someDid';
      const assetId = '12341234-1234-1234-1234-123412341234';
      const asset = entityMockUtils.getBaseAssetInstance({ assetId });
      const rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
      const rawDid = dsMockUtils.createMockIdentityId(did);
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      jest.spyOn(utilsInternalModule, 'asBaseAsset').mockResolvedValue(asset);
      when(stringToAssetIdSpy).calledWith(assetId, mockContext).mockReturnValue(rawAssetId);
      when(identityIdToStringSpy).calledWith(rawDid).mockReturnValue(did);

      dsMockUtils
        .createQueryMock('asset', 'preApprovedAsset')
        .mockResolvedValue(dsMockUtils.createMockBool(true));

      const result = await identity.isAssetPreApproved(assetId);

      expect(result).toBeTruthy();
    });
  });

  describe('method: isMandatoryReceiverAffirmationEnabled', () => {
    it('should return true when mandatory receiver affirmation is enabled', async () => {
      const did = 'someDid';
      const rawDid = dsMockUtils.createMockIdentityId(did);
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      when(stringToIdentityIdSpy).calledWith(did, mockContext).mockReturnValue(rawDid);

      dsMockUtils
        .createQueryMock('settlement', 'mandatoryReceiverAffirmation')
        .mockResolvedValue(dsMockUtils.createMockBool(true));

      const result = await identity.isMandatoryReceiverAffirmationEnabled();

      expect(result).toBe(true);
    });

    it('should return false when mandatory receiver affirmation is disabled', async () => {
      const did = 'someDid';
      const rawDid = dsMockUtils.createMockIdentityId(did);
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      when(stringToIdentityIdSpy).calledWith(did, mockContext).mockReturnValue(rawDid);

      dsMockUtils
        .createQueryMock('settlement', 'mandatoryReceiverAffirmation')
        .mockResolvedValue(dsMockUtils.createMockBool(false));

      const result = await identity.isMandatoryReceiverAffirmationEnabled();

      expect(result).toBe(false);
    });
  });

  describe('method: setMandatoryReceiverAffirmation', () => {
    it('should prepare the procedure and return the resulting transaction', async () => {
      const did = 'someDid';
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      const args = { requirement: ReceiverAffirmationRequirement.Required };

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { ...args, did }, transformer: undefined }, mockContext, {})
        .mockResolvedValue(expectedTransaction);

      const result = await identity.setMandatoryReceiverAffirmation(args);

      expect(result).toBe(expectedTransaction);
    });
  });

  describe('method: getMultiSigSigners', () => {
    it('should return the MultiSig signers associated with an Identity', async () => {
      dsMockUtils.createQueryMock('multiSig', 'adminDid', {
        entries: [
          tuple(
            [dsMockUtils.createMockAccountId('multiSig')],
            dsMockUtils.createMockOption(dsMockUtils.createMockIdentityId('someDid'))
          ),
          tuple(
            [dsMockUtils.createMockAccountId('multiSig2')],
            dsMockUtils.createMockOption(dsMockUtils.createMockIdentityId('randomDid'))
          ),
        ],
      });

      dsMockUtils.createQueryMock('multiSig', 'payingDid', {
        entries: [
          tuple(
            [dsMockUtils.createMockAccountId('multiSig')],
            dsMockUtils.createMockOption(dsMockUtils.createMockIdentityId('someDid'))
          ),
          tuple(
            [dsMockUtils.createMockAccountId('multiSig2')],
            dsMockUtils.createMockOption(dsMockUtils.createMockIdentityId('randomDid'))
          ),
        ],
      });

      dsMockUtils.createQueryMock('multiSig', 'multiSigSigners', {
        entries: [
          tuple(
            [
              dsMockUtils.createMockAccountId('multiSig'),
              dsMockUtils.createMockAccountId('signer'),
            ],
            dsMockUtils.createMockBool(true)
          ),
        ],
      });

      const did = 'someDid';
      const mockContext = dsMockUtils.getContextInstance();
      const identity = new Identity({ did }, mockContext);

      dsMockUtils
        .createQueryMock('asset', 'preApprovedAsset')
        .mockResolvedValue(dsMockUtils.createMockBool(true));

      const result = await identity.getMultiSigSigners();

      expect(result).toEqual([
        {
          signerFor: expect.objectContaining({
            address: 'multiSig',
          }),
          signers: [
            expect.objectContaining({
              address: 'signer',
            }),
          ],
          isAdmin: true,
          isPayer: true,
        },
      ]);
    });
  });

  describe('method: getOffChainAuthorizationNonce', () => {
    it('should return the off chain authorization nonce for an Identity', async () => {
      const did = 'someDid';
      const rawIdentityId = dsMockUtils.createMockIdentityId(did);
      const mockContext = dsMockUtils.getContextInstance();

      stringToIdentityIdSpy.mockReturnValue(rawIdentityId);

      const nonce = new BigNumber(2);
      const rawNonce = dsMockUtils.createMockU64(nonce);

      dsMockUtils
        .createQueryMock('identity', 'offChainAuthorizationNonce')
        .mockResolvedValue(rawNonce);

      when(u64ToBigNumberSpy).calledWith(rawNonce).mockReturnValue(nonce);

      const identity = new Identity({ did }, mockContext);

      const result = await identity.getOffChainAuthorizationNonce();

      expect(result).toEqual(nonce);
    });
  });
});
