import { QueryOptions } from '@apollo/client/core';
import { ApiPromise } from '@polkadot/api';
import { Signer as PolkadotSigner } from '@polkadot/types/types';
import { cryptoWaitReady } from '@polkadot/util-crypto';
// eslint-disable-next-line import/order
import BigNumber from 'bignumber.js';
// eslint-disable-next-line import/order
import { EventEmitter } from 'events';
import { when } from 'jest-when';

import { Account, Context, PolymeshError } from '~/internal';
import { claimsQuery } from '~/middleware/queries/claims';
import { heartbeatQuery, metadataQuery } from '~/middleware/queries/common';
import { polyxTransactionsQuery } from '~/middleware/queries/polyxTransactions';
import {
  CallIdEnum,
  ClaimTypeEnum,
  EntryDirection,
  EventIdEnum,
  HoldReason,
  ModuleIdEnum,
  MovementKind,
  PolyxEntriesOrderBy,
  PolyxPool,
} from '~/middleware/types';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { createMockAccountId, getAtMock } from '~/testUtils/mocks/dataSources';
import {
  ClaimType,
  CorporateActionKind,
  ErrorCode,
  TargetTreatment,
  TransactionArgumentType,
  TxTags,
} from '~/types';
import { tuple } from '~/types/utils';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '@polkadot/api',
  require('~/testUtils/mocks/dataSources').mockPolkadotModule('@polkadot/api')
);
jest.mock('@polkadot/util-crypto', () => ({
  ...jest.requireActual('@polkadot/util-crypto'),
  cryptoWaitReady: jest.fn(),
}));
jest.mock(
  '~/api/entities/Identity',
  require('~/testUtils/mocks/entities').mockIdentityModule('~/api/entities/Identity')
);
jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);
jest.mock(
  '~/api/entities/DividendDistribution',
  require('~/testUtils/mocks/entities').mockDividendDistributionModule(
    '~/api/entities/DividendDistribution'
  )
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
  '~/api/entities/Subsidy',
  require('~/testUtils/mocks/entities').mockSubsidyModule('~/api/entities/Subsidy')
);

// ss58 (format 42) address of an Ethereum-derived Account (the last 12 bytes of the decoded
//   AccountId32 are 0xEE)
const ethSs58Address = '5FwyDndroq7u9jGc1WHAohCyYPS8xoPmiKYxJQQujkBgpP79';
// a validly encoded, non Ethereum-derived ss58 (format 42) address
const nativeSs58Address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';

describe('Context class', () => {
  let polymeshApi: ApiPromise & jest.Mocked<ApiPromise> & EventEmitter;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    polymeshApi = dsMockUtils.getApiInstance();

    // These `any` casts allow mocking runtimeVersion fields
    /* eslint-disable @typescript-eslint/no-explicit-any */
    (polymeshApi as any).runtimeVersion.specVersion = dsMockUtils.createMockU64();
    (polymeshApi as any).runtimeVersion.specName = dsMockUtils.createMockText();
    /* eslint-enable @typescript-eslint/no-explicit-any */

    dsMockUtils.setConstMock('system', 'ss58Prefix', {
      returnValue: dsMockUtils.createMockU8(new BigNumber(42)),
    });
    dsMockUtils.createQueryMock('identity', 'didRecords', {
      returnValue: dsMockUtils.createMockIdentityDidRecord({
        primaryKey: dsMockUtils.createMockOption(dsMockUtils.createMockAccountId('someDid')),
      }),
    });
    const lastRuntimeUpgradeMock = dsMockUtils.createQueryMock('system', 'lastRuntimeUpgrade');
    lastRuntimeUpgradeMock.mockImplementation(cb => {
      if (typeof cb === 'function') {
        const specVersion = polymeshApi.runtimeVersion.specVersion.toNumber();
        const mockRuntimeUpgrade = dsMockUtils.createMockCodec(
          {
            specVersion: dsMockUtils.createMockU32(new BigNumber(specVersion)),
          },
          false
        );
        cb(dsMockUtils.createMockOption(mockRuntimeUpgrade));
      }
      return Promise.resolve(() => {});
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if accessing the middleware client without an active connection', async () => {
    const context = await Context.create({
      polymeshApi,
      middlewareApiV2: null,
    });

    expect(() => context.middlewareApi).toThrow(
      'Cannot perform this action without an active middleware v2 connection'
    );
  });

  it('should check if the middleware client is equal to the instance passed to the constructor', async () => {
    const middlewareApiV2 = dsMockUtils.getMiddlewareApi();

    const context = await Context.create({
      polymeshApi,
      middlewareApiV2,
    });

    expect(context.middlewareApi).toEqual(middlewareApiV2);
  });

  describe('method: create', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    beforeEach(() => {
      dsMockUtils.createQueryMock('balances', 'totalIssuance', {
        returnValue: dsMockUtils.createMockBalance(new BigNumber(100)),
      });
      dsMockUtils.createQueryMock('system', 'blockHash', {
        returnValue: dsMockUtils.createMockHash('someBlockHash'),
      });
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should create a Context object with a Signing Manager attached', async () => {
      const address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: [address],
        }),
      });

      expect(context.getSigningAddress()).toEqual(address);
    });

    it('should create a Context object without a Signing Manager attached', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(() => context.getSigningAddress()).toThrow(
        'There is no signing Account associated with the SDK instance'
      );
    });
  });

  describe('method: getSigningAccounts', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should retrieve an array of Accounts', async () => {
      const addresses = [
        '5GNWrbft4pJcYSak9tkvUy89e2AKimEwHb6CKaJq81KHEj8e',
        '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY',
      ];

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: addresses,
        }),
      });

      const result = await context.getSigningAccounts();
      expect(result[0]!.address).toBe(addresses[0]);
      expect(result[1]!.address).toBe(addresses[1]);
      expect(result[0]).toBeInstanceOf(Account);
      expect(result[1]).toBeInstanceOf(Account);
    });

    it('should return an empty array if signing manager is not set', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.getSigningAccounts();
      expect(result).toEqual([]);
    });
  });

  describe('method: setSigningAddress', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should set the passed value as signing address', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: ['someAddress', 'otherAddress'],
        }),
      });

      expect(context.getSigningAddress()).toBe('someAddress');

      context.setSigningAddress('otherAddress');

      expect(context.getSigningAddress()).toBe('otherAddress');
    });

    it('should allow setting an Ethereum-derived address as the signing address', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: ['someAddress', ethSs58Address],
        }),
      });

      expect(() => context.setSigningAddress(ethSs58Address)).not.toThrow();
      expect(context.getSigningAddress()).toBe(ethSs58Address);
    });
  });

  describe('method: setSigningManager', () => {
    const cryptoWaitReadyMock = cryptoWaitReady as jest.Mock;

    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    beforeEach(() => {
      cryptoWaitReadyMock.mockReset().mockResolvedValue(true);
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should initialize the WASM crypto backend', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      await context.setSigningManager(dsMockUtils.getSigningManagerInstance());

      expect(cryptoWaitReadyMock).toHaveBeenCalled();
    });

    it('should warn if the WASM crypto backend is unavailable', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      cryptoWaitReadyMock.mockResolvedValue(false);

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      await context.setSigningManager(dsMockUtils.getSigningManagerInstance());

      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('sr25519'));

      warnSpy.mockRestore();
    });

    it('should not initialize the WASM crypto backend when unsetting the Signing Manager', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      cryptoWaitReadyMock.mockClear();

      await context.setSigningManager(null);

      expect(cryptoWaitReadyMock).not.toHaveBeenCalled();
    });

    it('should set the passed value as Signing Manager', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((context as any).signingManager).toBeUndefined();

      const signingManager = dsMockUtils.getSigningManagerInstance({
        getExternalSigner: 'signer' as PolkadotSigner,
      });
      await context.setSigningManager(signingManager);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((context as any).signingManager).toEqual(signingManager);

      signingManager.getAccounts.mockResolvedValue([]);

      await context.setSigningManager(signingManager);

      const expectedError = new PolymeshError({
        code: ErrorCode.General,
        message: 'There is no signing Account associated with the SDK instance',
      });
      expect(() => context.getSigningAccount()).toThrowError(expectedError);
    });

    it('should set the external api on the polkadot instance', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });
      const signingManager = dsMockUtils.getSigningManagerInstance();
      const polkadotSigner = signingManager.getExternalSigner();

      await context.setSigningManager(signingManager);

      expect(polymeshApi.setSigner).toHaveBeenCalledWith(polkadotSigner);
    });

    it('should unset the SigningManager when given null', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const signingManager = dsMockUtils.getSigningManagerInstance({
        getExternalSigner: 'signer' as PolkadotSigner,
      });
      await context.setSigningManager(signingManager);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect(() => (context as any).signingManager).not.toThrow();

      await context.setSigningManager(null);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((context as any).signingManager).toBeUndefined();
    });
  });

  describe('method: assertHasSigningAddress', () => {
    let context: Context;
    const address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';

    beforeEach(async () => {
      const signingManager = dsMockUtils.getSigningManagerInstance({
        getAccounts: [address],
      });

      context = await Context.create({
        signingManager,
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });
    });

    it('should throw an error if the account is not present', async () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.General,
        message: 'The Account is not part of the Signing Manager attached to the SDK',
      });

      await expect(context.assertHasSigningAddress('otherAddress')).rejects.toThrow(expectedError);
    });

    it('should throw an error if there is not a signing manager set', async () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.General,
        message: 'There is no Signing Manager attached to the SDK',
      });

      await context.setSigningManager(null);

      await expect(context.assertHasSigningAddress(address)).rejects.toThrow(expectedError);
    });

    it('should not throw an error if the account is present', async () => {
      await expect(context.assertHasSigningAddress(address)).resolves.not.toThrow();
    });
  });

  describe('method: accountBalance', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    const free = new BigNumber(100);
    const reserved = new BigNumber(40);
    const frozen = new BigNumber(25);
    const existentialDeposit = new BigNumber(1);

    beforeEach(() => {
      dsMockUtils.setConstMock('balances', 'existentialDeposit', {
        returnValue: dsMockUtils.createMockBalance(existentialDeposit),
      });
    });

    it('should throw if there is no signing Account and no Account is passed', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      return expect(context.accountBalance()).rejects.toThrow(
        'There is no signing Account associated with the SDK instance'
      );
    });

    it('should return the signer Account POLYX balance if no address is passed', async () => {
      const returnValue = dsMockUtils.createMockAccountInfo({
        nonce: dsMockUtils.createMockIndex(),
        refcount: dsMockUtils.createMockRefCount(),
        data: dsMockUtils.createMockAccountData({
          free,
          reserved,
          frozen,
        }),
      });

      dsMockUtils.createQueryMock('system', 'account', { returnValue });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance(),
      });

      const result = await context.accountBalance();
      expect(result).toEqual({
        free: free.minus(existentialDeposit).shiftedBy(-6),
        locked: reserved.shiftedBy(-6),
        existentialDeposit: existentialDeposit.shiftedBy(-6),
        total: free.plus(reserved).shiftedBy(-6),
        reserved: reserved.shiftedBy(-6),
        frozen: frozen.shiftedBy(-6),
      });
    });

    it('should return the Account POLYX balance if an address is passed', async () => {
      const returnValue = dsMockUtils.createMockAccountInfo({
        nonce: dsMockUtils.createMockIndex(),
        refcount: dsMockUtils.createMockRefCount(),
        data: dsMockUtils.createMockAccountData({
          free,
          reserved,
          frozen,
        }),
      });

      dsMockUtils.createQueryMock('system', 'account', { returnValue });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.accountBalance('someAddress');
      expect(result).toEqual({
        free: free.minus(existentialDeposit).shiftedBy(-6),
        locked: reserved.shiftedBy(-6),
        existentialDeposit: existentialDeposit.shiftedBy(-6),
        total: free.plus(reserved).shiftedBy(-6),
        reserved: reserved.shiftedBy(-6),
        frozen: frozen.shiftedBy(-6),
      });
    });

    it('should deduct the frozen amount not covered by the reserved balance from the free balance', async () => {
      const frozenOverReserved = new BigNumber(75);
      const returnValue = dsMockUtils.createMockAccountInfo({
        nonce: dsMockUtils.createMockIndex(),
        refcount: dsMockUtils.createMockRefCount(),
        data: dsMockUtils.createMockAccountData({
          free,
          reserved,
          frozen: frozenOverReserved,
        }),
      });

      dsMockUtils.createQueryMock('system', 'account', { returnValue });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.accountBalance('someAddress');
      expect(result).toEqual({
        free: free.minus(frozenOverReserved.minus(reserved)).shiftedBy(-6),
        locked: reserved.plus(frozenOverReserved.minus(reserved)).shiftedBy(-6),
        existentialDeposit: new BigNumber(0),
        total: free.plus(reserved).shiftedBy(-6),
        reserved: reserved.shiftedBy(-6),
        frozen: frozenOverReserved.shiftedBy(-6),
      });
    });

    it.each([
      {
        description: 'the part the frozen balance does not cover',
        balances: { free: 100, reserved: 40, frozen: 43 },
        minimum: 10,
        expected: { free: 90, locked: 43, existentialDeposit: 7 },
      },
      {
        description: 'nothing when the frozen balance is the same amount',
        balances: { free: 100, reserved: 40, frozen: 50 },
        minimum: 10,
        expected: { free: 90, locked: 50, existentialDeposit: 0 },
      },
      {
        description: 'what there is when the balance is below it',
        balances: { free: 4, reserved: 0, frozen: 0 },
        minimum: 10,
        expected: { free: 0, locked: 0, existentialDeposit: 4 },
      },
      {
        description: 'nothing when more is frozen than the Account holds',
        balances: { free: 30, reserved: 0, frozen: 45 },
        minimum: 10,
        expected: { free: 0, locked: 30, existentialDeposit: 0 },
      },
    ])(
      'should count towards the existential deposit $description',
      async ({ balances, minimum, expected }) => {
        dsMockUtils.setConstMock('balances', 'existentialDeposit', {
          returnValue: dsMockUtils.createMockBalance(new BigNumber(minimum)),
        });
        dsMockUtils.createQueryMock('system', 'account', {
          returnValue: dsMockUtils.createMockAccountInfo({
            nonce: dsMockUtils.createMockIndex(),
            refcount: dsMockUtils.createMockRefCount(),
            data: dsMockUtils.createMockAccountData({
              free: new BigNumber(balances.free),
              reserved: new BigNumber(balances.reserved),
              frozen: new BigNumber(balances.frozen),
            }),
          }),
        });

        const context = await Context.create({
          polymeshApi,
          middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        });

        const result = await context.accountBalance('someAddress');

        expect(result).toMatchObject({
          free: new BigNumber(expected.free).shiftedBy(-6),
          locked: new BigNumber(expected.locked).shiftedBy(-6),
          existentialDeposit: new BigNumber(expected.existentialDeposit).shiftedBy(-6),
        });
        expect(result.free.plus(result.locked).plus(result.existentialDeposit)).toEqual(
          result.total
        );
      }
    );

    it('should return a zero free balance for a fully staked Account', async () => {
      const stakedFree = new BigNumber(1);
      const stakedReserved = new BigNumber(150909701126);
      const stakedFrozen = new BigNumber(133054349116);
      const returnValue = dsMockUtils.createMockAccountInfo({
        nonce: dsMockUtils.createMockIndex(),
        refcount: dsMockUtils.createMockRefCount(),
        data: dsMockUtils.createMockAccountData({
          free: stakedFree,
          reserved: stakedReserved,
          frozen: stakedFrozen,
        }),
      });

      dsMockUtils.createQueryMock('system', 'account', { returnValue });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.accountBalance('someAddress');
      expect(result).toEqual({
        free: new BigNumber(0),
        locked: stakedReserved.shiftedBy(-6),
        existentialDeposit: stakedFree.shiftedBy(-6),
        total: stakedFree.plus(stakedReserved).shiftedBy(-6),
        reserved: stakedReserved.shiftedBy(-6),
        frozen: stakedFrozen.shiftedBy(-6),
      });
    });

    it('should allow subscription', async () => {
      const unsubCallback = 'unsubCallback';

      const returnValue = dsMockUtils.createMockAccountInfo({
        nonce: dsMockUtils.createMockIndex(),
        refcount: dsMockUtils.createMockRefCount(),
        data: dsMockUtils.createMockAccountData({
          free,
          reserved,
          frozen,
        }),
      });

      dsMockUtils.createQueryMock('system', 'account').mockImplementation((_, cbFunc) => {
        cbFunc(returnValue);
        return unsubCallback;
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });
      jest.spyOn(context, 'supportsSubscription').mockReturnValue(true);

      const callback = jest.fn();
      const result = await context.accountBalance('someAddress', callback);

      expect(result).toEqual(unsubCallback);
      expect(callback).toHaveBeenCalledWith({
        free: free.minus(existentialDeposit).shiftedBy(-6),
        locked: reserved.shiftedBy(-6),
        existentialDeposit: existentialDeposit.shiftedBy(-6),
        total: free.plus(reserved).shiftedBy(-6),
        reserved: reserved.shiftedBy(-6),
        frozen: frozen.shiftedBy(-6),
      });
    });
  });

  describe('method: accountSubsidy', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it("should return the current signer Account's Subsidy with allowance if no address is passed", async () => {
      const allowance = dsMockUtils.createMockBalance(new BigNumber(100));
      const returnValue = dsMockUtils.createMockOption(
        dsMockUtils.createMockSubsidy({
          payingKey: dsMockUtils.createMockAccountId('payingKey'),
          remaining: allowance,
        })
      );

      dsMockUtils.createQueryMock('relayer', 'subsidies', { returnValue });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: ['beneficiary'],
        }),
      });

      const result = await context.accountSubsidy();
      expect(result).toEqual({
        subsidy: expect.objectContaining({
          beneficiary: expect.objectContaining({ address: 'beneficiary' }),
          subsidizer: expect.objectContaining({ address: 'payingKey' }),
        }),
        allowance: utilsConversionModule.balanceToBigNumber(allowance),
      });
    });

    it('should return the Account Subsidy and allowance if an address is passed', async () => {
      const allowance = dsMockUtils.createMockBalance(new BigNumber(100));
      const returnValue = dsMockUtils.createMockOption(
        dsMockUtils.createMockSubsidy({
          payingKey: dsMockUtils.createMockAccountId('payingKey'),
          remaining: allowance,
        })
      );

      dsMockUtils.createQueryMock('relayer', 'subsidies', { returnValue });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.accountSubsidy('someAddress');
      expect(result).toEqual({
        subsidy: expect.objectContaining({
          beneficiary: expect.objectContaining({ address: 'someAddress' }),
          subsidizer: expect.objectContaining({ address: 'payingKey' }),
        }),
        allowance: utilsConversionModule.balanceToBigNumber(allowance),
      });
    });

    it('should return null if the Account has no subsidizer', async () => {
      const returnValue = dsMockUtils.createMockOption();

      dsMockUtils.createQueryMock('relayer', 'subsidies', { returnValue });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance(),
      });

      const result = await context.accountSubsidy();
      expect(result).toBeNull();
    });

    it('should allow subscription', async () => {
      const unsubCallback = 'unsubCallback';
      const allowance = dsMockUtils.createMockBalance(new BigNumber(100));
      const returnValue = dsMockUtils.createMockOption(
        dsMockUtils.createMockSubsidy({
          payingKey: dsMockUtils.createMockAccountId('payingKey'),
          remaining: allowance,
        })
      );

      dsMockUtils.createQueryMock('relayer', 'subsidies').mockImplementation((_, cbFunc) => {
        cbFunc(returnValue);
        return unsubCallback;
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });
      jest.spyOn(context, 'supportsSubscription').mockReturnValue(true);

      const callback = jest.fn();
      const result = await context.accountSubsidy('accountId', callback);

      expect(result).toEqual(unsubCallback);
      expect(callback).toHaveBeenCalledWith(
        expect.objectContaining({
          subsidy: expect.objectContaining({
            beneficiary: expect.objectContaining({ address: 'accountId' }),
            subsidizer: expect.objectContaining({ address: 'payingKey' }),
          }),
          allowance: utilsConversionModule.balanceToBigNumber(allowance),
        })
      );
    });
  });

  describe('method: getPendingSubsidies', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return pending subsidies for the signing account when no account is passed', async () => {
      const beneficiaryAddress = 'beneficiary';
      const allowanceBalance = dsMockUtils.createMockBalance(new BigNumber(250));
      const rawAllowance = dsMockUtils.createMockOption(allowanceBalance);
      const secondAllowanceBalance = dsMockUtils.createMockBalance(new BigNumber(10));

      dsMockUtils.createQueryMock('relayer', 'pendingSubsidies', {
        entries: [
          tuple(
            [
              dsMockUtils.createMockAccountId(beneficiaryAddress),
              dsMockUtils.createMockAccountId('subsidizerOne'),
            ],
            rawAllowance
          ),
          tuple(
            [
              dsMockUtils.createMockAccountId(beneficiaryAddress),
              dsMockUtils.createMockAccountId('subsidizerTwo'),
            ],
            dsMockUtils.createMockOption(secondAllowanceBalance)
          ),
        ],
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: [beneficiaryAddress],
        }),
      });

      const result = await context.getPendingSubsidies();

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        subsidy: expect.objectContaining({
          beneficiary: expect.objectContaining({ address: beneficiaryAddress }),
          subsidizer: expect.objectContaining({ address: 'subsidizerOne' }),
        }),
        allowance: utilsConversionModule.balanceToBigNumber(allowanceBalance),
      });
      expect(result[1]).toEqual({
        subsidy: expect.objectContaining({
          beneficiary: expect.objectContaining({ address: beneficiaryAddress }),
          subsidizer: expect.objectContaining({ address: 'subsidizerTwo' }),
        }),
        allowance: utilsConversionModule.balanceToBigNumber(secondAllowanceBalance),
      });
    });

    it('should return pending subsidies when an address string is passed', async () => {
      const allowanceBalance = dsMockUtils.createMockBalance(new BigNumber(100));
      const rawAllowance = dsMockUtils.createMockOption(allowanceBalance);

      dsMockUtils.createQueryMock('relayer', 'pendingSubsidies', {
        entries: [
          tuple(
            [
              dsMockUtils.createMockAccountId('someAddress'),
              dsMockUtils.createMockAccountId('payingKey'),
            ],
            rawAllowance
          ),
        ],
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.getPendingSubsidies('someAddress');

      expect(result).toEqual([
        {
          subsidy: expect.objectContaining({
            beneficiary: expect.objectContaining({ address: 'someAddress' }),
            subsidizer: expect.objectContaining({ address: 'payingKey' }),
          }),
          allowance: utilsConversionModule.balanceToBigNumber(allowanceBalance),
        },
      ]);
    });

    it('should return pending subsidies when an Account is passed', async () => {
      const signerToStringSpy = jest
        .spyOn(utilsConversionModule, 'signerToString')
        .mockReturnValue('resolvedFromAccount');
      const allowanceBalance = dsMockUtils.createMockBalance(new BigNumber(50));
      const rawAllowance = dsMockUtils.createMockOption(allowanceBalance);

      dsMockUtils.createQueryMock('relayer', 'pendingSubsidies', {
        entries: [
          tuple(
            [
              dsMockUtils.createMockAccountId('resolvedFromAccount'),
              dsMockUtils.createMockAccountId('subsidizer'),
            ],
            rawAllowance
          ),
        ],
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const account = entityMockUtils.getAccountInstance({ address: 'ignored' });
      const result = await context.getPendingSubsidies(account);

      expect(signerToStringSpy).toHaveBeenCalledWith(account);
      expect(result).toEqual([
        {
          subsidy: expect.objectContaining({
            beneficiary: expect.objectContaining({ address: 'resolvedFromAccount' }),
            subsidizer: expect.objectContaining({ address: 'subsidizer' }),
          }),
          allowance: utilsConversionModule.balanceToBigNumber(allowanceBalance),
        },
      ]);
      signerToStringSpy.mockRestore();
    });

    it('should return pending subsidies when payingAccounts is passed', async () => {
      const allowanceBalance = dsMockUtils.createMockBalance(new BigNumber(50));
      const rawAllowance = dsMockUtils.createMockOption(allowanceBalance);

      dsMockUtils.createQueryMock('relayer', 'pendingSubsidies', {
        multi: [rawAllowance, dsMockUtils.createMockOption()],
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: ['beneficiary'],
        }),
      });

      const subsidizerTwo = entityMockUtils.getAccountInstance({ address: 'subsidizerTwo' });
      const result = await context.getPendingSubsidies(undefined, ['subsidizerOne', subsidizerTwo]);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        subsidy: expect.objectContaining({
          beneficiary: expect.objectContaining({ address: 'beneficiary' }),
          subsidizer: expect.objectContaining({ address: 'subsidizerOne' }),
        }),
        allowance: utilsConversionModule.balanceToBigNumber(allowanceBalance),
      });
      expect(result[1]).toEqual({
        subsidy: expect.objectContaining({
          beneficiary: expect.objectContaining({ address: 'beneficiary' }),
          subsidizer: expect.objectContaining({ address: 'subsidizerTwo' }),
        }),
        allowance: new BigNumber(0),
      });
    });

    it('should return an empty array when there are no pending subsidies', async () => {
      dsMockUtils.createQueryMock('relayer', 'pendingSubsidies', { entries: [] });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: ['beneficiary'],
        }),
      });

      await expect(context.getPendingSubsidies()).resolves.toEqual([]);
    });
  });

  describe('method: getSigningIdentity', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the signing Identity', async () => {
      const did = 'someDid';
      dsMockUtils.createQueryMock('identity', 'didRecords', {
        returnValue: dsMockUtils.createMockIdentityDidRecord({
          primaryKey: dsMockUtils.createMockOption(createMockAccountId(did)),
        }),
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance(),
      });

      const result = await context.getSigningIdentity();
      expect(result.did).toBe(did);
    });

    it('should throw an error if there is no Identity associated to the signing Account', async () => {
      entityMockUtils.configureMocks({
        accountOptions: {
          getIdentity: null,
        },
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance(),
      });

      return expect(context.getSigningIdentity()).rejects.toThrow(
        'The signing Account does not have an associated Identity'
      );
    });
  });

  describe('method: getSigningAccount', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the signing Account', async () => {
      const address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: [address],
        }),
      });

      const result = context.getSigningAccount();
      expect(result).toEqual(expect.objectContaining({ address }));
    });

    it('should throw an error if there is no Account associated with the SDK', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(() => context.getSigningAccount()).toThrow(
        'There is no signing Account associated with the SDK instance'
      );
    });
  });

  describe('method: getActingAccount', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the signing Account if its not a MultiSig signer', async () => {
      const address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: [address],
        }),
      });

      const result = await context.getActingAccount();
      expect(result).toEqual(expect.objectContaining({ address }));
    });

    it('should return the acting Account if the signer is a MultiSig signer', async () => {
      const address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: [address],
        }),
      });
      entityMockUtils.configureMocks({
        accountOptions: {
          getMultiSig: entityMockUtils.getMultiSigInstance({ address: 'someMultiAddress' }),
        },
      });

      const result = await context.getActingAccount();
      expect(result).toEqual(expect.objectContaining({ address: 'someMultiAddress' }));

      context.actsAsSigningKey = true;

      await expect(context.getActingAccount()).resolves.toEqual(
        expect.objectContaining({ address })
      );
    });

    it('should throw an error if there is no Account associated with the SDK', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(() => context.getSigningAccount()).toThrow(
        'There is no signing Account associated with the SDK instance'
      );
    });
  });

  describe('method: getIdentity', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    const did = 'someDid';

    it('should return an Identity if given an Identity', async () => {
      entityMockUtils.configureMocks({
        identityOptions: {
          did,
        },
      });
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const identity = entityMockUtils.getIdentityInstance();
      const result = await context.getIdentity(identity);
      expect(result).toEqual(expect.objectContaining({ did }));
    });

    it('should return an Identity if given a valid DID', async () => {
      entityMockUtils.configureMocks({
        identityOptions: {
          did,
          exists: true,
        },
      });
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.getIdentity(did);
      expect(result).toEqual(expect.objectContaining({ did }));
    });

    it('should throw if the Identity does not exist', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      entityMockUtils.configureMocks({
        identityOptions: {
          did,
          exists: false,
        },
      });

      let error;
      try {
        await context.getIdentity(did);
      } catch (err) {
        error = err;
      }
      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message:
          'The passed DID does not correspond to an on-chain user Identity. It may correspond to an Asset Identity',
      });
      expect(error).toEqual(expectedError);
    });
  });

  describe('method: getPolymeshApi', () => {
    it('should return the polkadot.js promise client', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(context.getPolymeshApi()).toBe(polymeshApi);
    });
  });

  describe('method: getSigningAddress', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the signing address', async () => {
      const address = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: [address, 'somethingElse'],
        }),
      });

      expect(context.getSigningAddress()).toBe(address);
    });
  });

  describe('method: getExternalSigner', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should get and return an external signer from the Signing Manager', async () => {
      const signer = 'signer' as PolkadotSigner;
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getExternalSigner: signer,
        }),
      });

      expect(context.getExternalSigner()).toBe(signer);
    });

    it('should return undefined when no signer is set', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(context.getExternalSigner()).toBeUndefined();
    });
  });

  describe('method: getInvalidDids', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return which DIDs in the input array are invalid', async () => {
      const inputDids = ['someDid', 'otherDid', 'invalidDid', 'otherInvalidDid'];
      dsMockUtils.createQueryMock('identity', 'didRecords', {
        multi: [
          dsMockUtils.createMockOption(
            dsMockUtils.createMockIdentityDidRecord({
              primaryKey: dsMockUtils.createMockOption(dsMockUtils.createMockAccountId('someId')),
            })
          ),
          dsMockUtils.createMockOption(
            dsMockUtils.createMockIdentityDidRecord({
              primaryKey: dsMockUtils.createMockOption(dsMockUtils.createMockAccountId('otherId')),
            })
          ),
          dsMockUtils.createMockOption(),
          dsMockUtils.createMockOption(),
        ],
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance(),
      });

      const invalidDids = await context.getInvalidDids(inputDids);

      expect(invalidDids).toEqual(inputDids.slice(2, 4));
    });
  });

  describe('method: getProtocolFees', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the fees associated to the supplied transaction', async () => {
      dsMockUtils.createQueryMock('protocolFee', 'coefficient', {
        returnValue: dsMockUtils.createMockPosRatio(new BigNumber(1), new BigNumber(2)),
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      jest.spyOn(context, 'isCurrentNodeArchive').mockResolvedValue(true);

      const rawProtocolOp = dsMockUtils.createMockProtocolOp('AssetCreateAsset');
      rawProtocolOp.eq = jest.fn();
      when(rawProtocolOp.eq).calledWith(rawProtocolOp).mockReturnValue(true);

      const txTagToProtocolOpSpy = jest
        .spyOn(utilsConversionModule, 'txTagToProtocolOp')
        .mockClear()
        .mockImplementation();

      when(txTagToProtocolOpSpy)
        .calledWith(TxTags.asset.CreateAsset, context)
        .mockReturnValue(rawProtocolOp);
      when(txTagToProtocolOpSpy)
        .calledWith(TxTags.asset.Freeze, context)
        .mockImplementation(() => {
          throw new Error('err');
        }); // transaction without fees

      dsMockUtils.createQueryMock('protocolFee', 'baseFees', {
        entries: [tuple([rawProtocolOp], dsMockUtils.createMockBalance(new BigNumber(500000000)))],
      });

      const mockResult = [
        {
          tag: TxTags.asset.CreateAsset,
          fees: new BigNumber(250),
        },
        {
          tag: TxTags.asset.Freeze,
          fees: new BigNumber(0),
        },
      ];
      const tags = [TxTags.asset.CreateAsset, TxTags.asset.Freeze];
      let result = await context.getProtocolFees({ tags });

      expect(result).toEqual(mockResult);

      result = await context.getProtocolFees({ tags, blockHash: '0x000' });
      expect(getAtMock()).toHaveBeenCalledTimes(1);
      expect(result).toEqual(mockResult);
    });
  });

  describe('method: getTransactionArguments', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return a representation of the arguments of a transaction', async () => {
      dsMockUtils.createQueryMock('protocolFee', 'coefficient', {
        returnValue: dsMockUtils.createMockPosRatio(new BigNumber(1), new BigNumber(2)),
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.createTxMock('asset', 'registerUniqueTicker', {
        meta: {
          args: [
            {
              type: 'Ticker',
              name: 'ticker',
            },
          ],
        },
      });

      expect(
        context.getTransactionArguments({ tag: TxTags.asset.RegisterUniqueTicker })
      ).toMatchObject([
        {
          name: 'ticker',
          type: TransactionArgumentType.Text,
          optional: false,
        },
      ]);

      dsMockUtils.createTxMock('identity', 'addClaim', {
        meta: {
          args: [
            {
              type: 'PolymeshPrimitivesIdentityId',
              name: 'target',
            },
            {
              type: 'PortfolioKind',
              name: 'portfolioKind',
            },
            {
              type: 'Option<Moment>',
              name: 'expiry',
            },
            {
              type: '(PolymeshPrimitivesIdentityId, u32)',
              name: 'identityPair',
            },
          ],
        },
      });

      expect(context.getTransactionArguments({ tag: TxTags.identity.AddClaim })).toMatchObject([
        {
          name: 'target',
          type: TransactionArgumentType.Did,
          optional: false,
        },
        {
          name: 'portfolioKind',
          type: TransactionArgumentType.RichEnum,
          optional: false,
          internal: [
            {
              name: 'Default',
              type: TransactionArgumentType.Null,
              optional: false,
            },
            {
              name: 'User',
              type: TransactionArgumentType.Number,
              optional: false,
            },
          ],
        },
        {
          name: 'expiry',
          type: TransactionArgumentType.Date,
          optional: true,
        },
        {
          name: 'identityPair',
          type: TransactionArgumentType.Tuple,
          optional: false,
          internal: [
            {
              name: '0',
              optional: false,
              type: TransactionArgumentType.Did,
            },
            {
              name: '1',
              optional: false,
              type: TransactionArgumentType.Number,
            },
          ],
        },
      ]);

      dsMockUtils.createTxMock('identity', 'cddRegisterDid', {
        meta: {
          args: [
            {
              type: 'Compact<Bytes>',
              name: 'someArg',
            },
          ],
        },
      });

      expect(
        context.getTransactionArguments({ tag: TxTags.identity.CddRegisterDid })
      ).toMatchObject([
        {
          type: TransactionArgumentType.Unknown,
          name: 'someArg',
          optional: false,
        },
      ]);

      dsMockUtils.createTxMock('asset', 'createAsset', {
        meta: {
          args: [
            {
              type: 'Vec<PolymeshPrimitivesIdentityId>',
              name: 'dids',
            },
          ],
        },
      });

      expect(context.getTransactionArguments({ tag: TxTags.asset.CreateAsset })).toMatchObject([
        {
          type: TransactionArgumentType.Array,
          name: 'dids',
          optional: false,
          internal: {
            name: '',
            type: TransactionArgumentType.Did,
            optional: false,
          },
        },
      ]);

      dsMockUtils.createTxMock('asset', 'updateIdentifiers', {
        meta: {
          args: [
            {
              type: '[u8;32]',
              name: 'someArg',
            },
          ],
        },
      });

      expect(
        context.getTransactionArguments({ tag: TxTags.asset.UpdateIdentifiers })
      ).toMatchObject([
        {
          type: TransactionArgumentType.Text,
          name: 'someArg',
          optional: false,
        },
      ]);

      dsMockUtils.createTxMock('asset', 'unfreeze', {
        meta: {
          args: [
            {
              type: 'VoteCountProposalFound',
              name: 'voteCountProposalFound',
            },
          ],
        },
      });

      expect(context.getTransactionArguments({ tag: TxTags.asset.Unfreeze })).toMatchObject([
        {
          type: TransactionArgumentType.Object,
          name: 'voteCountProposalFound',
          optional: false,
          internal: [
            {
              name: 'ayes',
              type: TransactionArgumentType.Number,
            },
            {
              name: 'nays',
              type: TransactionArgumentType.Number,
            },
          ],
        },
      ]);
    });
  });

  describe('method: issuedClaims', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return a result set of claims', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const targetDid = 'someTargetDid';
      const issuerDid = 'someIssuerDid';
      const cddId = 'someCddId';
      const date = 1589816265000;
      const customerDueDiligenceType = ClaimTypeEnum.CustomerDueDiligence;
      const customClaimType = ClaimTypeEnum.Custom;
      const customClaimTypeId = new BigNumber(1);
      const claim = {
        target: expect.objectContaining({ did: targetDid }),
        issuer: expect.objectContaining({ did: issuerDid }),
        issuedAt: new Date(date),
        lastUpdatedAt: new Date(date),
      };
      const fakeClaims = [
        {
          ...claim,
          expiry: new Date(date),
          claim: {
            type: customerDueDiligenceType,
            id: cddId,
          },
        },
        {
          ...claim,
          expiry: null,
          claim: {
            type: customClaimType,
            customClaimTypeId,
            scope: undefined,
          },
        },
      ];
      const commonClaimData = {
        targetId: targetDid,
        issuerId: issuerDid,
        issuanceDate: date,
        lastUpdateDate: date,
        cddId,
      };
      const claimsQueryResponse = {
        totalCount: 25,
        nodes: [
          {
            ...commonClaimData,
            expiry: date,
            type: customerDueDiligenceType,
          },
          {
            ...commonClaimData,
            expiry: null,
            type: customClaimType,
            customClaimTypeId,
            scope: undefined,
          },
        ],
      };

      dsMockUtils.createApolloQueryMock(
        claimsQuery(
          {
            dids: [targetDid],
            trustedClaimIssuers: [targetDid],
            claimTypes: [ClaimTypeEnum.CustomerDueDiligence],
            customClaimTypeIds: [customClaimTypeId.toString()],
            includeExpired: true,
          },
          new BigNumber(2),
          new BigNumber(0)
        ),
        {
          claims: claimsQueryResponse,
        }
      );

      let result = await context.issuedClaims({
        targets: [targetDid],
        trustedClaimIssuers: [targetDid],
        claimTypes: [
          ClaimType.CustomerDueDiligence,
          {
            type: ClaimType.Custom,
            customClaimTypeId,
          },
        ],
        includeExpired: true,
        size: new BigNumber(2),
        start: new BigNumber(0),
      });

      expect(result.data).toEqual(fakeClaims);
      expect(result.count).toEqual(new BigNumber(25));
      expect(result.next).toEqual(new BigNumber(2));

      dsMockUtils.createApolloQueryMock(
        claimsQuery(
          {
            includeExpired: true,
          },
          new BigNumber(25),
          new BigNumber(0)
        ),
        {
          claims: { nodes: [], totalCount: 0 },
        }
      );

      result = await context.issuedClaims();

      expect(result.data).toEqual([]);
      expect(result.count).toEqual(new BigNumber(0));
      expect(result.next).toBeNull();
    });

    it('should return a result set of claims from chain', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.throwOnMiddlewareQuery();

      const targetDid = 'someTargetDid';
      const issuerDid = 'someIssuerDid';
      const cddId = 'someCddId';
      const issuedAt = new Date('10/14/2019');
      const lastUpdatedAt = new Date('10/14/2019');
      const expiryOne = new Date('10/14/2020');
      const expiryTwo = new Date('10/14/2060');

      const claim1stKey = dsMockUtils.createMockClaim1stKey({
        target: dsMockUtils.createMockIdentityId(targetDid),
        claimType: dsMockUtils.createMockClaimType(ClaimType.CustomerDueDiligence),
      });

      const fakeClaims = [
        {
          target: expect.objectContaining({ did: targetDid }),
          issuer: expect.objectContaining({ did: issuerDid }),
          issuedAt,
          lastUpdatedAt,
          expiry: expiryOne,
          claim: {
            type: ClaimType.CustomerDueDiligence,
            id: cddId,
          },
        },
        {
          target: expect.objectContaining({ did: targetDid }),
          issuer: expect.objectContaining({ did: issuerDid }),
          issuedAt,
          lastUpdatedAt,
          expiry: null,
          claim: {
            type: ClaimType.CustomerDueDiligence,
            id: cddId,
          },
        },
        {
          target: expect.objectContaining({ did: targetDid }),
          issuer: expect.objectContaining({ did: issuerDid }),
          issuedAt,
          lastUpdatedAt,
          expiry: expiryTwo,
          claim: {
            type: ClaimType.CustomerDueDiligence,
            id: cddId,
          },
        },
      ];

      const entriesMock = jest.fn();
      entriesMock.mockResolvedValue([
        tuple(
          { args: [claim1stKey] },
          dsMockUtils.createMockOption(
            dsMockUtils.createMockIdentityClaim({
              claimIssuer: dsMockUtils.createMockIdentityId(issuerDid),
              issuanceDate: dsMockUtils.createMockMoment(new BigNumber(issuedAt.getTime())),
              lastUpdateDate: dsMockUtils.createMockMoment(new BigNumber(lastUpdatedAt.getTime())),
              claim: dsMockUtils.createMockClaim({
                CustomerDueDiligence: dsMockUtils.createMockCddId(cddId),
              }),
              expiry: dsMockUtils.createMockOption(
                dsMockUtils.createMockMoment(new BigNumber(expiryOne.getTime()))
              ),
            })
          )
        ),
        tuple(
          { args: [claim1stKey] },
          dsMockUtils.createMockOption(
            dsMockUtils.createMockIdentityClaim({
              claimIssuer: dsMockUtils.createMockIdentityId(issuerDid),
              issuanceDate: dsMockUtils.createMockMoment(new BigNumber(issuedAt.getTime())),
              lastUpdateDate: dsMockUtils.createMockMoment(new BigNumber(lastUpdatedAt.getTime())),
              claim: dsMockUtils.createMockClaim({
                CustomerDueDiligence: dsMockUtils.createMockCddId(cddId),
              }),
              expiry: dsMockUtils.createMockOption(),
            })
          )
        ),
        tuple(
          { args: [claim1stKey] },
          dsMockUtils.createMockOption(
            dsMockUtils.createMockIdentityClaim({
              claimIssuer: dsMockUtils.createMockIdentityId(issuerDid),
              issuanceDate: dsMockUtils.createMockMoment(new BigNumber(issuedAt.getTime())),
              lastUpdateDate: dsMockUtils.createMockMoment(new BigNumber(lastUpdatedAt.getTime())),
              claim: dsMockUtils.createMockClaim({
                CustomerDueDiligence: dsMockUtils.createMockCddId(cddId),
              }),
              expiry: dsMockUtils.createMockOption(
                dsMockUtils.createMockMoment(new BigNumber(expiryTwo.getTime()))
              ),
            })
          )
        ),
      ]);

      dsMockUtils.createQueryMock('identity', 'claims').entries = entriesMock;

      let result = await context.issuedClaims({
        targets: [targetDid],
        claimTypes: [ClaimType.CustomerDueDiligence],
      });

      expect(result.data).toEqual(fakeClaims);

      const { data } = await context.issuedClaims({
        targets: [targetDid],
        claimTypes: [ClaimType.CustomerDueDiligence],
        includeExpired: false,
      });

      expect(data).toHaveLength(2);
      expect(data[0]).toEqual(fakeClaims[1]);
      expect(data[1]).toEqual(fakeClaims[2]);

      jest.spyOn(utilsConversionModule, 'signerToString').mockClear().mockReturnValue(targetDid);

      result = await context.issuedClaims({
        targets: [targetDid],
        claimTypes: [ClaimType.CustomerDueDiligence],
        trustedClaimIssuers: [targetDid],
      });

      expect(result.data).toHaveLength(0);

      const customClaimTypeId = new BigNumber(1);

      dsMockUtils.createQueryMock('identity', 'customClaims', {
        entries: [
          tuple(
            [dsMockUtils.createMockU32(customClaimTypeId), dsMockUtils.createMockOption()],
            dsMockUtils.createMockOption(dsMockUtils.createMockBytes('custom Claim'))
          ),
        ],
      });

      result = await context.issuedClaims({
        targets: [targetDid],
        trustedClaimIssuers: [targetDid],
      });

      expect(result.data).toHaveLength(0);
    });

    it('should throw if the middleware V2 is not available and targets or claimTypes are not set', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.throwOnMiddlewareQuery();

      return expect(context.issuedClaims()).rejects.toThrow(
        'Cannot perform this action without an active middleware V2 connection'
      );
    });
  });

  describe('method: queryMiddleware', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should throw if the middleware V2 query fails', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.throwOnMiddlewareQuery({ message: 'Error' });

      await expect(context.queryMiddleware('query' as unknown as QueryOptions)).rejects.toThrow(
        'Error in middleware V2 query: Error'
      );

      dsMockUtils.throwOnMiddlewareQuery({ networkError: {}, message: 'Error' });

      await expect(context.queryMiddleware('query' as unknown as QueryOptions)).rejects.toThrow(
        'Error in middleware V2 query: Error'
      );

      dsMockUtils.throwOnMiddlewareQuery({
        networkError: { result: { message: 'Some Message' } },
      });

      return expect(context.queryMiddleware('query' as unknown as QueryOptions)).rejects.toThrow(
        'Error in middleware V2 query: Some Message'
      );
    });

    it('should perform a middleware V2 query and return the results', async () => {
      const fakeResult = 'res';
      const fakeQuery = 'fakeQuery' as unknown as QueryOptions;

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.createApolloQueryMock(fakeQuery, fakeResult);

      const res = await context.queryMiddleware(fakeQuery);

      expect(res.data).toBe(fakeResult);
    });
  });

  describe('method: getLatestBlock', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the latest block', async () => {
      const blockNumber = new BigNumber(100);

      const mock = dsMockUtils.createRpcMock('chain', 'subscribeFinalizedHeads');
      mock.mockImplementation(callback => {
        // Create a Promise that resolves immediately with the unsub function
        const unsubPromise = Promise.resolve(() => {
          // eslint-disable-next-line @typescript-eslint/no-empty-function
        });

        // Call the callback with the header data immediately
        setImmediate(() =>
          // eslint-disable-next-line n/no-callback-literal
          callback({
            number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(blockNumber)),
          })
        );

        return unsubPromise;
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.getLatestBlock();

      expect(result).toEqual(blockNumber);
    });

    it('should fallback when subscription is not supported', async () => {
      const blockNumber = new BigNumber(100);

      dsMockUtils.createRpcMock('chain', 'getFinalizedHead', {
        returnValue: 'someHash',
      });
      dsMockUtils.createRpcMock('chain', 'getHeader', {
        returnValue: {
          number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(blockNumber)),
        },
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });
      jest.spyOn(context, 'supportsSubscription').mockReturnValue(false);

      const result = await context.getLatestBlock();

      expect(result).toEqual(blockNumber);
    });

    it('should throw any errors encountered while fetching', async () => {
      const mock = dsMockUtils.createRpcMock('chain', 'subscribeFinalizedHeads');
      const err = new Error('Foo');
      mock.mockImplementation(callback => {
        setImmediate(() => {
          // eslint-disable-next-line n/no-callback-literal
          callback({});
        });
        return new Promise((_resolve, reject) => {
          setImmediate(() => reject(err));
        });
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      return expect(context.getLatestBlock()).rejects.toThrow(err);
    });
  });

  describe('method: getNetworkVersion', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the network version', async () => {
      const version = '1.0.0';

      dsMockUtils.createRpcMock('system', 'version', {
        returnValue: dsMockUtils.createMockText(version),
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = await context.getNetworkVersion();

      expect(result).toEqual(version);
    });
  });

  describe('method: isMiddlewareEnabled', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return true if the middleware V2 is enabled', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const result = context.isMiddlewareEnabled();

      expect(result).toBe(true);
    });

    it('should return false if the middleware V2 is not enabled', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: null,
      });

      const result = context.isMiddlewareEnabled();

      expect(result).toBe(false);
    });
  });

  describe('method: isMiddlewareAvailable', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return true if the middleware V2 is available', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.createApolloQueryMock(heartbeatQuery(), true);

      const result = await context.isMiddlewareAvailable();

      expect(result).toBe(true);
    });

    it('should return false if the middleware V2 is not enabled', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: null,
      });

      dsMockUtils.throwOnMiddlewareQuery();

      const result = await context.isMiddlewareAvailable();

      expect(result).toBe(false);
    });
  });

  describe('method: disconnect', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should disconnect everything and leave the instance unusable', async () => {
      const middlewareApiV2 = dsMockUtils.getMiddlewareApi();
      let context = await Context.create({
        polymeshApi,
        middlewareApiV2,
      });

      await context.disconnect();
      polymeshApi.emit('disconnected');

      expect(polymeshApi.disconnect).toHaveBeenCalledTimes(1);
      expect(middlewareApiV2.stop).toHaveBeenCalledTimes(1);

      expect(() => context.getSigningAccounts()).toThrow(
        'Client disconnected. Please create a new instance via "Polymesh.connect()"'
      );

      context = await Context.create({
        polymeshApi,
        middlewareApiV2: null,
      });

      await context.disconnect();
      polymeshApi.emit('disconnected');

      expect(polymeshApi.disconnect).toHaveBeenCalledTimes(2);
      expect(middlewareApiV2.stop).toHaveBeenCalledTimes(1);

      expect(() => context.getSigningAccounts()).toThrow(
        'Client disconnected. Please create a new instance via "Polymesh.connect()"'
      );
    });
  });

  describe('method: getDividendDistributionsForAssets', () => {
    let assetToMeshAssetIdSpy: jest.SpyInstance;
    let assetIdToStringSpy: jest.SpyInstance;

    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
      assetToMeshAssetIdSpy = jest.spyOn(utilsConversionModule, 'assetToMeshAssetId');
      assetIdToStringSpy = jest.spyOn(utilsConversionModule, 'assetIdToString');
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return all distributions associated to the passed assets', async () => {
      const assetIds = [
        '0x00000000000000000000000000000000',
        '0x11111111111181111111111111111111',
        '0x22222222222222222222222222222222',
      ];
      const rawAssetIds = assetIds.map(dsMockUtils.createMockAssetId);

      const middlewareApiV2 = dsMockUtils.getMiddlewareApi();

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2,
      });

      assetIds.forEach((assetId, index) => {
        when(assetToMeshAssetIdSpy)
          .calledWith(expect.objectContaining({ id: assetId }), context)
          .mockReturnValue(rawAssetIds[index]);

        when(assetIdToStringSpy).calledWith(rawAssetIds[index]).mockReturnValue(assetId);
      });

      const corporateActions = [
        dsMockUtils.createMockOption(
          dsMockUtils.createMockCorporateAction({
            kind: CorporateActionKind.PredictableBenefit,
            declDate: new BigNumber(new Date('10/14/1987').getTime()),
            recordDate: dsMockUtils.createMockRecordDate({
              date: new BigNumber(new Date('10/14/2019').getTime()),
              checkpoint: { Existing: dsMockUtils.createMockU64(new BigNumber(2)) },
            }),
            targets: {
              identities: ['someDid'],
              treatment: TargetTreatment.Exclude,
            },
            defaultWithholdingTax: new BigNumber(100000),
            withholdingTax: [tuple('someDid', new BigNumber(300000))],
          })
        ),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockCorporateAction({
            kind: CorporateActionKind.Reorganization,
            declDate: new BigNumber(new Date('10/14/1987').getTime()),
            recordDate: null,
            targets: {
              identities: [],
              treatment: TargetTreatment.Exclude,
            },
            defaultWithholdingTax: new BigNumber(0),
            withholdingTax: [],
          })
        ),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockCorporateAction({
            kind: CorporateActionKind.UnpredictableBenefit,
            declDate: new BigNumber(new Date('11/26/1989').getTime()),
            recordDate: dsMockUtils.createMockRecordDate({
              date: new BigNumber(new Date('11/26/2019').getTime()),
              checkpoint: { Existing: dsMockUtils.createMockU64(new BigNumber(5)) },
            }),
            targets: {
              identities: [],
              treatment: TargetTreatment.Exclude,
            },
            defaultWithholdingTax: new BigNumber(150000),
            withholdingTax: [tuple('someDid', new BigNumber(200000))],
          })
        ),
      ];

      const usdAssetId = dsMockUtils.createMockAssetId('0x00000000000080008000000000000001');
      const cadAssetId = dsMockUtils.createMockAssetId('0x00000000000080008000000000000002');
      const distributions = [
        dsMockUtils.createMockOption(
          dsMockUtils.createMockDistribution({
            from: { kind: 'Default', did: 'someDid' },
            currency: usdAssetId,
            perShare: new BigNumber(10000000),
            amount: new BigNumber(500000000000),
            remaining: new BigNumber(400000000000),
            reclaimed: false,
            paymentAt: new BigNumber(new Date('10/14/1987').getTime()),
            expiresAt: dsMockUtils.createMockOption(),
          })
        ),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockDistribution({
            from: { kind: { User: dsMockUtils.createMockU64(new BigNumber(2)) }, did: 'someDid' },
            currency: cadAssetId,
            perShare: new BigNumber(20000000),
            amount: new BigNumber(300000000000),
            remaining: new BigNumber(200000000000),
            reclaimed: false,
            paymentAt: new BigNumber(new Date('11/26/1989').getTime()),
            expiresAt: dsMockUtils.createMockOption(),
          })
        ),
        dsMockUtils.createMockOption(),
      ];

      when(assetIdToStringSpy).calledWith(usdAssetId).mockReturnValue('0xUSD');

      when(assetIdToStringSpy).calledWith(cadAssetId).mockReturnValue('0xCAD');

      const localIds = [new BigNumber(1), new BigNumber(2), new BigNumber(3)];
      const caIds = [
        dsMockUtils.createMockCaId({ assetId: rawAssetIds[0], localId: localIds[0] }),
        dsMockUtils.createMockCaId({ assetId: rawAssetIds[1], localId: localIds[1] }),
        dsMockUtils.createMockCaId({ assetId: rawAssetIds[1], localId: localIds[2] }),
      ];

      dsMockUtils.createQueryMock('corporateAction', 'corporateActions', {
        entries: [
          [[rawAssetIds[0], localIds[0]], corporateActions[0]],
          [[rawAssetIds[1], localIds[1]], corporateActions[1]],
          [[rawAssetIds[1], localIds[2]], corporateActions[2]],
        ],
      });
      const details = [
        dsMockUtils.createMockBytes('details1'),
        dsMockUtils.createMockBytes('details2'),
        dsMockUtils.createMockBytes('details3'),
      ];
      const corporateActionIdentifierToCaIdSpy = jest.spyOn(
        utilsConversionModule,
        'corporateActionIdentifierToCaId'
      );
      when(corporateActionIdentifierToCaIdSpy)
        .calledWith(
          {
            asset: expect.objectContaining({ id: assetIds[0] }),
            localId: new BigNumber(localIds[0]!),
          },
          context
        )
        .mockReturnValue(caIds[0]!);
      when(corporateActionIdentifierToCaIdSpy)
        .calledWith(
          {
            asset: expect.objectContaining({ id: assetIds[1] }),
            localId: new BigNumber(localIds[1]!),
          },
          context
        )
        .mockReturnValue(caIds[1]!);
      when(corporateActionIdentifierToCaIdSpy)
        .calledWith(
          {
            asset: expect.objectContaining({ id: assetIds[1] }),
            localId: new BigNumber(localIds[2]!),
          },
          context
        )
        .mockReturnValue(caIds[2]!);

      const detailsMock = dsMockUtils.createQueryMock('corporateAction', 'details');
      when(detailsMock).calledWith(caIds[0]!).mockResolvedValue(details[0]);
      when(detailsMock).calledWith(caIds[1]!).mockResolvedValue(details[1]);
      when(detailsMock).calledWith(caIds[2]!).mockResolvedValue(details[2]);

      dsMockUtils.createQueryMock('capitalDistribution', 'distributions', {
        multi: distributions,
      });

      const result = await context.getDividendDistributionsForAssets({
        assets: assetIds.map(assetId => entityMockUtils.getFungibleAssetInstance({ assetId })),
      });

      expect(result).toHaveLength(2);
      expect(result[0]!.details.fundsReclaimed).toBe(false);
      expect(result[0]!.details.remainingFunds).toEqual(new BigNumber(400000));
      expect(result[0]!.distribution.origin).toEqual(
        expect.objectContaining({ owner: expect.objectContaining({ did: 'someDid' }) })
      );
      expect(result[0]!.distribution.currency).toBe('00000000-0000-8000-8000-000000000001');
      expect(result[0]!.distribution.perShare).toEqual(new BigNumber(10));
      expect(result[0]!.distribution.maxAmount).toEqual(new BigNumber(500000));
      expect(result[0]!.distribution.expiryDate).toBeNull();
      expect(result[0]!.distribution.paymentDate).toEqual(new Date('10/14/1987'));

      expect(result[1]!.details.fundsReclaimed).toBe(false);
      expect(result[1]!.details.remainingFunds).toEqual(new BigNumber(200000));
      expect(result[1]!.distribution.origin).toEqual(
        expect.objectContaining({
          owner: expect.objectContaining({ did: 'someDid' }),
          id: new BigNumber(2),
        })
      );
      expect(result[1]!.distribution.currency).toBe('00000000-0000-8000-8000-000000000002');
      expect(result[1]!.distribution.perShare).toEqual(new BigNumber(20));
      expect(result[1]!.distribution.maxAmount).toEqual(new BigNumber(300000));
      expect(result[1]!.distribution.expiryDate).toBeNull();
      expect(result[1]!.distribution.paymentDate).toEqual(new Date('11/26/1989'));
    });
  });

  describe('method: clone', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return a cloned instance', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance(),
      });

      const cloned = context.clone();

      expect(cloned).toEqual(context);
    });

    it('should keep its own signing address and nonce', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: null,
        signingManager: dsMockUtils.getSigningManagerInstance({ getAccounts: ['someAddress'] }),
      });

      const cloned = context.clone();
      cloned.setSigningAddress('otherAddress');
      cloned.setNonce(new BigNumber(5));

      expect(cloned.getSigningAccount().address).toBe('otherAddress');
      expect(cloned.getNonce()).toEqual(new BigNumber(5));
      expect(context.getSigningAccount().address).toBe('someAddress');
      expect(context.getNonce()).toEqual(new BigNumber(-1));
    });

    it.each([
      ['the original', 0],
      ['a clone', 1],
      ['a clone of a clone', 2],
    ])('should leave every copy unusable once %s is disconnected', async (_, index) => {
      const context = await Context.create({ polymeshApi, middlewareApiV2: null });
      const cloned = context.clone();
      const copies = [context, cloned, cloned.clone()];

      await copies[index]!.disconnect();

      copies.forEach(copy => {
        expect(() => copy.polymeshApi).toThrow(
          expect.objectContaining({
            code: ErrorCode.FatalError,
            message: 'Client disconnected. Please create a new instance via "Polymesh.connect()"',
          })
        );
      });
    });
  });

  describe('method: supportsSubsidy', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return whether the specified transaction supports subsidies', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(context.supportsSubsidy({ tag: TxTags.system.FillBlock })).toBe(false);
      expect(context.supportsSubsidy({ tag: TxTags.asset.CreateAsset })).toBe(true);
      expect(context.supportsSubsidy({ tag: TxTags.multiSig.Approve })).toBe(true);
      expect(context.supportsSubsidy({ tag: TxTags.capitalDistribution.Distribute })).toBe(true);
      expect(context.supportsSubsidy({ tag: TxTags.checkpoint.CreateCheckpoint })).toBe(true);
      expect(context.supportsSubsidy({ tag: TxTags.corporateBallot.AttachBallot })).toBe(true);
    });
  });

  describe('method: createType', () => {
    it('should call polymeshApi and return the result', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      when(dsMockUtils.getCreateTypeMock()).calledWith('Bytes', 'abc').mockReturnValue('abc');

      const result = context.createType('Bytes', 'abc');
      expect(result).toEqual('abc');
    });

    it('should throw a PolymeshError if createType throws', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.getCreateTypeMock().mockImplementation(() => {
        throw new Error('Could not create Polymesh type');
      });

      const expectedError = new PolymeshError({
        code: ErrorCode.UnexpectedError,
        message:
          'Could not create internal Polymesh type: "Bytes". Please report this error to the Polymesh team',
      });

      expect(() => context.createType('Bytes', 'abc')).toThrowError(expectedError);
    });
  });

  describe('method: setNonce', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should set the passed value as nonce', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: ['someAddress', 'otherAddress'],
        }),
      });

      context.setNonce(new BigNumber(10));

      expect(context.getNonce()).toEqual(new BigNumber(10));
    });
  });

  describe('method: getNonce', () => {
    let context: Context;

    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    beforeEach(async () => {
      context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: ['someAddress', 'otherAddress'],
        }),
      });
    });

    it('should return -1 if no nonce is set', () => {
      expect(context.getNonce()).toEqual(new BigNumber(-1));
    });

    it('should return the nonce value', () => {
      context.setNonce(new BigNumber(10));
      expect(context.getNonce()).toEqual(new BigNumber(10));
    });
  });

  describe('method: getMiddlewareMetadata', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return the middleware metadata', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const sqVersion = '1.1.1';
      const metadata = {
        chain: 'Polymesh Testnet Develop',
        specName: 'polymesh_testnet',
        genesisHash: '0x3c3183f6d701500766ff7d147b79c4f10014a095eaaa98e960dcef6b3ead50ee',
        lastProcessedHeight: new BigNumber(6120220),
        lastProcessedTimestamp: new Date('01/06/2023'),
        targetHeight: new BigNumber(6120219),
        indexerHealthy: true,
        sqVersion,
      };

      dsMockUtils.createApolloQueryMock(metadataQuery(), {
        _metadata: {
          ...metadata,
          lastProcessedTimestamp: metadata.lastProcessedTimestamp.getTime().toString(),
          lastProcessedHeight: metadata.lastProcessedHeight.toString(),
          targetHeight: metadata.targetHeight.toString(),
        },
      });

      jest.spyOn(utilsInternalModule, 'getLatestSqVersion').mockResolvedValue(sqVersion);

      const result = await context.getMiddlewareMetadata();
      expect(result).toEqual(metadata);
    });

    it('should return null if middleware V2 is disabled', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: null,
      });

      const result = await context.getMiddlewareMetadata();
      expect(result).toBeNull();
    });
  });

  describe('method: getPolyxTransactions', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return a result set of POLYX transactions', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const date = new Date('2023/01/01');

      const fakeTxs = [
        expect.objectContaining({
          callId: CallIdEnum.CreateAsset,
          moduleId: ModuleIdEnum.Protocolfee,
          eventId: EventIdEnum.FeeCharged,
          extrinsicIdx: new BigNumber(3),
          eventIndex: new BigNumber(0),
          blockNumber: new BigNumber(123),
          blockHash: 'someHash',
          blockDate: new Date(date),
          pool: PolyxPool.Free,
          kind: MovementKind.Fee,
          direction: EntryDirection.Debit,
          amount: new BigNumber(3000).shiftedBy(-6),
          account: expect.objectContaining({ address: 'someAddress' }),
          identity: expect.objectContaining({ did: 'someDid' }),
          counterpartyAccount: undefined,
          counterpartyIdentity: undefined,
          memo: 'someMemo',
          movementId: '0000000123/0000000000',
          holdReason: undefined,
          balanceAfter: {
            free: new BigNumber(997000).shiftedBy(-6),
            reserved: new BigNumber(0),
            frozen: new BigNumber(0),
          },
        }),
        expect.objectContaining({
          callId: undefined,
          moduleId: undefined,
          eventId: EventIdEnum.Transfer,
          extrinsicIdx: undefined,
          eventIndex: new BigNumber(1),
          blockNumber: new BigNumber(124),
          blockHash: 'someHash2',
          blockDate: new Date(date),
          pool: PolyxPool.Free,
          kind: MovementKind.Transfer,
          direction: EntryDirection.Credit,
          amount: new BigNumber(876023429).shiftedBy(-6),
          account: expect.objectContaining({ address: 'someAddress' }),
          identity: undefined,
          counterpartyAccount: expect.objectContaining({ address: 'otherAddress' }),
          counterpartyIdentity: expect.objectContaining({ did: 'otherDid' }),
          memo: undefined,
          movementId: '0000000124/0000000001',
          holdReason: HoldReason.Staking,
          balanceAfter: {
            free: new BigNumber(1000000).shiftedBy(-6),
            reserved: new BigNumber(876023429).shiftedBy(-6),
            frozen: new BigNumber(500).shiftedBy(-6),
          },
        }),
      ];
      const transactionsQueryResponse = {
        totalCount: 2,
        nodes: [
          {
            callId: CallIdEnum.CreateAsset,
            moduleId: ModuleIdEnum.Protocolfee,
            eventId: EventIdEnum.FeeCharged,
            extrinsic: {
              extrinsicIdx: 3,
            },
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: '123',
                hash: 'someHash',
                datetime: date.toISOString(),
              },
            },
            pool: PolyxPool.Free,
            kind: MovementKind.Fee,
            direction: EntryDirection.Debit,
            amountAbs: '3000',
            accountId: 'someAddress',
            identityId: 'someDid',
            counterpartyAddress: null,
            counterpartyIdentityId: null,
            memo: 'someMemo',
            movementId: '0000000123/0000000000',
            holdReason: null,
            freeAfter: '997000',
            reservedAfter: '0',
            frozenAfter: '0',
          },
          {
            // an entry with no extrinsic, such as one made by a block hook, has no module or call
            callId: null,
            moduleId: null,
            eventId: EventIdEnum.Transfer,
            extrinsic: null,
            createdEvent: {
              eventIdx: 1,
              block: {
                blockId: '124',
                hash: 'someHash2',
                datetime: date.toISOString(),
              },
            },
            pool: PolyxPool.Free,
            kind: MovementKind.Transfer,
            direction: EntryDirection.Credit,
            amountAbs: '876023429',
            accountId: 'someAddress',
            identityId: null,
            counterpartyAddress: 'otherAddress',
            counterpartyIdentityId: 'otherDid',
            memo: null,
            movementId: '0000000124/0000000001',
            holdReason: HoldReason.Staking,
            freeAfter: '1000000',
            reservedAfter: '876023429',
            frozenAfter: '500',
          },
        ],
      };

      dsMockUtils.createApolloQueryMock(
        polyxTransactionsQuery(
          {
            identityId: 'someDid',
            addresses: ['someAddress'],
          },
          new BigNumber(2),
          new BigNumber(0)
        ),
        {
          polyxEntries: transactionsQueryResponse,
        }
      );

      let result = await context.getPolyxTransactions({
        identity: 'someDid',
        accounts: ['someAddress'],
        size: new BigNumber(2),
        start: new BigNumber(0),
      });

      expect(result.data[0]).toEqual(fakeTxs[0]);
      expect(result.data[1]).toEqual(fakeTxs[1]);
      expect(result.count).toEqual(new BigNumber(2));
      expect(result.next).toBeNull();

      dsMockUtils.createApolloQueryMock(
        polyxTransactionsQuery({}, new BigNumber(25), new BigNumber(0)),
        {
          polyxEntries: { nodes: [], totalCount: 0 },
        }
      );

      result = await context.getPolyxTransactions({});

      expect(result.data).toEqual([]);
      expect(result.count).toEqual(new BigNumber(0));
      expect(result.next).toBeNull();
    });

    it('should pass a requested ordering through to the query', async () => {
      const context = await Context.create({
        polymeshApi: dsMockUtils.getApiInstance(),
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance(),
      });

      dsMockUtils.createApolloQueryMock(
        polyxTransactionsQuery(
          {},
          new BigNumber(25),
          new BigNumber(0),
          PolyxEntriesOrderBy.CreatedEventIdAsc
        ),
        {
          polyxEntries: { nodes: [], totalCount: 0 },
        }
      );

      const result = await context.getPolyxTransactions({
        orderBy: PolyxEntriesOrderBy.CreatedEventIdAsc,
      });

      expect(result.data).toEqual([]);
    });
  });

  describe('method: isCurrentNodeArchive', () => {
    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return true if node is archive', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.createQueryMock('system', 'blockHash', { returnValue: 'fakeHash' });

      when(jest.spyOn(context.polymeshApi, 'at'))
        .calledWith('fakeHash')
        .mockResolvedValueOnce({
          query: {
            balances: {
              totalIssuance: jest
                .fn()
                .mockResolvedValue(dsMockUtils.createMockU128(new BigNumber(10000))),
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      let result = await context.isCurrentNodeArchive();

      expect(result).toEqual(true);

      // should read cached value
      result = await context.isCurrentNodeArchive();

      expect(result).toEqual(true);
    });

    it('should return false if node is archive', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.createQueryMock('system', 'blockHash', { returnValue: 'fakeHash' });

      when(jest.spyOn(context.polymeshApi, 'at'))
        .calledWith('fakeHash')
        .mockResolvedValueOnce({
          query: {
            balances: {
              totalIssuance: jest
                .fn()
                .mockResolvedValue(dsMockUtils.createMockU128(new BigNumber(0))),
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      const result = await context.isCurrentNodeArchive();

      expect(result).toEqual(false);
    });

    it('should return false if there is an error', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      dsMockUtils.createQueryMock('system', 'blockHash').mockRejectedValue('fakeError');

      const result = await context.isCurrentNodeArchive();

      expect(result).toEqual(false);
    });
  });

  describe('method: assertSupportsSubscription', () => {
    it('should return true if subscription is supported', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (polymeshApi as any).hasSubscriptions = true; // NOSONAR

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(() => context.assertSupportsSubscription()).not.toThrow();
    });

    it('should throw an error if subscription is not supported', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (polymeshApi as any).hasSubscriptions = false; // NOSONAR

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const expectedError = new PolymeshError({
        code: ErrorCode.General,
        message:
          'Subscriptions are not supported over http. SDK must be initialized with a ws connection in order to subscribe',
      });

      expect(() => context.assertSupportsSubscription()).toThrow(expectedError);
    });
  });

  describe('method: getSignature', () => {
    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should throw an error when no signer is set or signer has not signRaw method', async () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.General,
        message:
          'There is no signer associated with the SDK instance or the signer does not supporting raw payload',
      });

      let context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      await expect(
        context.getSignature({
          rawPayload: '0xSomePayload',
        })
      ).rejects.toThrow(expectedError);

      const signer = 'signer' as PolkadotSigner;
      context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getExternalSigner: signer,
        }),
      });

      await expect(
        context.getSignature({
          rawPayload: '0xSomePayload',
        })
      ).rejects.toThrow(expectedError);
    });

    it('should return the signature after signing the payload', async () => {
      const signer = {
        signRaw: jest.fn(() => {
          return Promise.resolve({
            id: 1,
            signature: '0xsignature',
          });
        }),
      } as PolkadotSigner;

      const address = 'someAddress';

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getExternalSigner: signer,
          getAccounts: [address],
        }),
      });

      const rawPayload = '0xRawPayload';

      let result = await context.getSignature({ rawPayload });

      expect(signer.signRaw).toHaveBeenCalledWith({
        address,
        data: rawPayload,
        type: 'bytes',
      });

      expect(signer.signRaw).toHaveBeenCalledTimes(1);

      expect(result).toEqual('0xsignature');

      result = await context.getSignature({ rawPayload, signer: 'someOtherSigner' });

      expect(signer.signRaw).toHaveBeenCalledWith({
        address: 'someOtherSigner',
        data: rawPayload,
        type: 'bytes',
      });

      expect(signer.signRaw).toHaveBeenCalledTimes(2);

      expect(result).toEqual('0xsignature');
    });

    it('should throw a NotSupported error for an Ethereum-derived signer', async () => {
      const signer = {
        signRaw: jest.fn(),
      } as unknown as PolkadotSigner;

      dsMockUtils.createTxMock('revive', 'ethTransact');
      dsMockUtils.createCallMock('reviveApi', 'ethTransactWithConfig');

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getExternalSigner: signer,
          getAccounts: [nativeSs58Address, ethSs58Address],
        }),
      });

      const expectedError = new PolymeshError({
        code: ErrorCode.NotSupported,
        message:
          'Off-chain signatures are not supported for Ethereum-derived Accounts. The chain only accepts sr25519 and ed25519 signatures for this operation',
        data: { address: ethSs58Address },
      });

      await expect(
        context.getSignature({ rawPayload: '0xRawPayload', signer: ethSs58Address })
      ).rejects.toThrow(expectedError);

      expect(signer.signRaw).not.toHaveBeenCalled();
    });
  });

  describe('method: getEthRuntimePalletsAddress', () => {
    it('should return the sentinel address, caching the runtime call after the first invocation', async () => {
      const sentinelAddress = '0x6d6f646c70792f70616464720000000000000000';

      const runtimePalletsAddressMock = dsMockUtils.createCallMock(
        'reviveApi',
        'runtimePalletsAddress',
        {
          returnValue: { toHex: () => sentinelAddress },
        }
      );

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      const first = await context.getEthRuntimePalletsAddress();
      const second = await context.getEthRuntimePalletsAddress();

      expect(first).toBe(sentinelAddress);
      expect(second).toBe(sentinelAddress);
      expect(runtimePalletsAddressMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('method: getEthChainId', () => {
    it('should return the chain id from consts.revive.chainId', async () => {
      dsMockUtils.setConstMock('revive', 'chainId', {
        returnValue: dsMockUtils.createMockU64(new BigNumber(1641818)),
      });

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(context.getEthChainId()).toEqual(new BigNumber(1641818));
    });
  });

  describe('method: supportsEthFeeDelegation', () => {
    it('should be true from spec version 8_001_010 (Polymesh 8.1.1)', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      context.specVersion = 8_001_000;
      expect(context.supportsEthFeeDelegation()).toBe(false);

      context.specVersion = 8_001_010;
      expect(context.supportsEthFeeDelegation()).toBe(true);

      context.specVersion = 8_002_000;
      expect(context.supportsEthFeeDelegation()).toBe(true);
    });
  });

  describe('method: requiresDestinationPermission', () => {
    it('should be true from spec version 8_001_030 (Polymesh 8.1.3)', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      context.specVersion = 8_001_020;
      expect(context.requiresDestinationPermission()).toBe(false);

      context.specVersion = 8_001_030;
      expect(context.requiresDestinationPermission()).toBe(true);
    });
  });

  describe('method: getEthSigner', () => {
    it('should return undefined if there is no Signing Manager attached', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
      });

      expect(context.getEthSigner()).toBeUndefined();
    });

    it('should return undefined if the Signing Manager is not eth capable', async () => {
      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        signingManager: dsMockUtils.getSigningManagerInstance({
          getAccounts: [nativeSs58Address],
        }),
      });

      expect(context.getEthSigner()).toBeUndefined();
    });

    it('should return the Ethereum signer if the Signing Manager provides one', async () => {
      const ethSigner = {
        capabilities: { eip1559: true },
        signTransaction: jest.fn(),
      };

      const signingManager = {
        getAccounts: jest.fn().mockResolvedValue([nativeSs58Address]),
        getExternalSigner: jest.fn().mockReturnValue('signer' as PolkadotSigner),
        setSs58Format: jest.fn(),
        getEthSigner: jest.fn().mockReturnValue(ethSigner),
      };

      const context = await Context.create({
        polymeshApi,
        middlewareApiV2: dsMockUtils.getMiddlewareApi(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        signingManager: signingManager as any,
      });

      expect(context.getEthSigner()).toBe(ethSigner);
    });
  });
});
