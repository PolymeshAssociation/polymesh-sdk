import { encodeAddress } from '@polkadot/util-crypto';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { AccountManagement } from '~/api/client/AccountManagement';
import { Account, AuthorizationRequest, MultiSig, PolymeshTransaction, Subsidy } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { MockContext } from '~/testUtils/mocks/dataSources';
import { AccountBalance, Identity, PermissionType, SubCallback } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';
import { ss58FromEthAddress } from '~/utils/eth';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);
jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

jest.mock(
  '~/api/entities/Subsidy',
  require('~/testUtils/mocks/entities').mockSubsidyModule('~/api/entities/Subsidy')
);

describe('AccountManagement class', () => {
  let context: MockContext;
  let accountManagement: AccountManagement;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    procedureMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    accountManagement = new AccountManagement(context);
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

  describe('method: leaveIdentity', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: undefined, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.leaveIdentity();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: removeSecondaryAccounts', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const accounts = [entityMockUtils.getAccountInstance({ address: 'someAccount' })];

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { accounts }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.removeSecondaryAccounts({ accounts });

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: revokePermissions', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const account = entityMockUtils.getAccountInstance({ address: 'someAccount' });
      const secondaryAccounts = [
        {
          account,
          permissions: {
            assets: { type: PermissionType.Include, values: [] },
            transactions: { type: PermissionType.Include, values: [] },
            portfolios: { type: PermissionType.Include, values: [] },
          },
        },
      ];

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { secondaryAccounts }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.revokePermissions({ secondaryAccounts: [account] });

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: modifyPermissions', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const secondaryAccounts = [
        {
          account: entityMockUtils.getAccountInstance({ address: 'someAccount' }),
          permissions: { assets: null, transactions: null, portfolios: null },
        },
      ];

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { secondaryAccounts }, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.modifyPermissions({ secondaryAccounts });

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: inviteAccount', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        targetAccount: 'someAccount',
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.inviteAccount(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: freezeSecondaryAccounts', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        freeze: true,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.freezeSecondaryAccounts();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: unfreezeSecondaryAccounts', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        freeze: false,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.unfreezeSecondaryAccounts();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: acceptSubsidy', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        subsidizer: 'someAccount',
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.acceptSubsidy(args);

      expect(tx).toEqual(expectedTransaction);
    });
  });

  describe('method: revokeSubsidy', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        beneficiary: 'someAccount',
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.revokeSubsidy(args);

      expect(tx).toEqual(expectedTransaction);
    });
  });

  describe('method: approveSubsidy', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        beneficiary: 'someAccount',
        allowance: new BigNumber(1000),
      };

      const expectedTransaction =
        'someTransaction' as unknown as PolymeshTransaction<AuthorizationRequest>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.approveSubsidy(args);

      expect(tx).toEqual(expectedTransaction);
    });
  });

  describe('method: mapEvmAccount', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        map: true,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.mapEvmAccount();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: unmapEvmAccount', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        map: false,
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.unmapEvmAccount();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: recoverEvmPolyx', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: undefined, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.recoverEvmPolyx();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: getAccountByEvmAddress', () => {
    const ss58Format = new BigNumber(42);
    const evmAddress = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';

    beforeEach(() => {
      context = dsMockUtils.getContextInstance({ ss58Format });
      accountManagement = new AccountManagement(context);

      dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
        returnValue: dsMockUtils.createMockU64(new BigNumber(0)),
      });
    });

    it('should return the Account that mapped the address', async () => {
      const mappedAddress = encodeAddress(new Uint8Array(32).fill(1), ss58Format.toNumber());

      const originalAccountMock = dsMockUtils.createQueryMock('revive', 'originalAccount', {
        returnValue: dsMockUtils.createMockOption(dsMockUtils.createMockAccountId(mappedAddress)),
      });

      const result = await accountManagement.getAccountByEvmAddress({ evmAddress });

      expect(originalAccountMock).toHaveBeenCalledWith(evmAddress);
      expect(result).toBeInstanceOf(Account);
      expect(result.address).toBe(mappedAddress);
    });

    it('should return the 0xEE padded fallback Account when the address is not mapped', async () => {
      dsMockUtils.createQueryMock('revive', 'originalAccount', {
        returnValue: dsMockUtils.createMockOption(),
      });

      const result = await accountManagement.getAccountByEvmAddress({ evmAddress });

      expect(result).toBeInstanceOf(Account);
      expect(result.address).toBe(ss58FromEthAddress(evmAddress, ss58Format));
    });

    it('should throw an error if the Ethereum address is not 20 bytes', () => {
      dsMockUtils.createQueryMock('revive', 'originalAccount', {
        returnValue: dsMockUtils.createMockOption(),
      });

      return expect(
        accountManagement.getAccountByEvmAddress({ evmAddress: '0x1234' })
      ).rejects.toThrow('The supplied Ethereum address must be 20 bytes long');
    });
  });

  describe('method: getAccount', () => {
    beforeAll(() => {
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockImplementation();
    });

    it('should return an Account object with the passed address', async () => {
      const params = { address: 'testAddress' };
      dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
        returnValue: dsMockUtils.createMockU64(new BigNumber(0)),
      });

      const result = await accountManagement.getAccount(params);

      expect(result).toBeInstanceOf(Account);
      expect(result.address).toBe(params.address);
    });

    it('should return a MultiSig instance if the address is for a MultiSig', async () => {
      const params = { address: 'testAddress' };
      dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
        returnValue: dsMockUtils.createMockU64(new BigNumber(2)),
      });

      const result = await accountManagement.getAccount(params);

      expect(result).toBeInstanceOf(MultiSig);
      expect(result.address).toBe(params.address);
    });
  });

  describe('method: getEvmMappingDeposit', () => {
    it('should return the deposit the chain takes to map an Account', () => {
      dsMockUtils.setConstMock('revive', 'depositPerItem', {
        returnValue: dsMockUtils.createMockBalance(new BigNumber(2_000_000)),
      });
      dsMockUtils.setConstMock('revive', 'depositPerByte', {
        returnValue: dsMockUtils.createMockBalance(new BigNumber(10_000)),
      });

      // one storage item, holding a 20 byte address and a 32 byte Account
      expect(accountManagement.getEvmMappingDeposit()).toEqual(new BigNumber(2.52));
    });
  });

  describe('method: getSigningAccount', () => {
    const stringToAccountIdSpy = jest.spyOn(utilsConversionModule, 'stringToAccountId');
    it('should return the signing Account', () => {
      const address = 'someAddress';
      const rawAddress = dsMockUtils.createMockAccountId(address);
      when(stringToAccountIdSpy).calledWith(address, context).mockReturnValue(rawAddress);
      dsMockUtils.configureMocks({ contextOptions: { signingAddress: address } });

      const result = accountManagement.getSigningAccount();

      expect(result?.address).toBe(address);
    });

    it('should return null if there is no set signing Account', () => {
      context.getSigningAccount.mockImplementation(() => {
        throw new Error('err');
      });

      const result = accountManagement.getSigningAccount();

      expect(result).toBeNull();
    });
  });

  describe('method: getAccountBalance', () => {
    const fakeBalance = {
      free: new BigNumber(100),
      locked: new BigNumber(0),
      total: new BigNumber(100),
    };
    it('should return the free and locked POLYX balance of the signing Account', async () => {
      dsMockUtils.configureMocks({ contextOptions: { balance: fakeBalance } });

      const result = await accountManagement.getAccountBalance();
      expect(result).toEqual(fakeBalance);
    });

    it('should return the free and locked POLYX balance of the supplied Account', async () => {
      entityMockUtils.configureMocks({ accountOptions: { getBalance: fakeBalance } });

      let result = await accountManagement.getAccountBalance({ account: 'someId' });
      expect(result).toEqual(fakeBalance);

      result = await accountManagement.getAccountBalance({
        account: new Account({ address: 'someId ' }, dsMockUtils.getContextInstance()),
      });
      expect(result).toEqual(fakeBalance);
    });

    it('should allow subscription (with and without a supplied Account id)', async () => {
      const unsubCallback = 'unsubCallback';
      dsMockUtils.configureMocks({ contextOptions: { balance: fakeBalance } });
      entityMockUtils.configureMocks({ accountOptions: { getBalance: fakeBalance } });

      let accountBalanceMock = (
        dsMockUtils.getContextInstance().getSigningAccount().getBalance as jest.Mock
      ).mockResolvedValue(unsubCallback);

      const callback = (() => 1 as unknown) as SubCallback<AccountBalance>;
      let result = await accountManagement.getAccountBalance(callback);
      expect(result).toEqual(unsubCallback);
      expect(accountBalanceMock).toBeCalledWith(callback);

      accountBalanceMock = jest.fn().mockResolvedValue(unsubCallback);
      entityMockUtils.configureMocks({
        accountOptions: {
          getBalance: accountBalanceMock,
        },
      });
      const account = 'someId';
      result = await accountManagement.getAccountBalance({ account }, callback);
      expect(result).toEqual(unsubCallback);
      expect(accountBalanceMock).toBeCalledWith(callback);
    });
  });

  describe('method: getSigningAccounts', () => {
    it('should return the list of signer Accounts associated to the SDK', async () => {
      const accounts = [entityMockUtils.getAccountInstance()];
      dsMockUtils.configureMocks({
        contextOptions: {
          getSigningAccounts: accounts,
        },
      });

      const result = await accountManagement.getSigningAccounts();

      expect(result).toEqual(accounts);
    });
  });

  describe('method: createMultiSigAccount', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction queue', async () => {
      const args = {
        signers: [entityMockUtils.getAccountInstance()],
        requiredSignatures: new BigNumber(1),
      };

      const expectedQueue = 'someQueue' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedQueue);

      const queue = await accountManagement.createMultiSigAccount(args);

      expect(queue).toBe(expectedQueue);
    });
  });

  describe('method: getSubsidy', () => {
    it('should return an Subsidy object with the passed beneficiary and subsidizer', () => {
      const params = { beneficiary: 'beneficiary', subsidizer: 'subsidizer' };

      const result = accountManagement.getSubsidy(params);

      expect(result).toBeInstanceOf(Subsidy);
    });
  });

  describe('method: validateAddress', () => {
    let assertAddressValidSpy: jest.SpyInstance;
    beforeAll(() => {
      assertAddressValidSpy = jest
        .spyOn(utilsInternalModule, 'assertAddressValid')
        .mockImplementation();
    });

    it('should return the false if assert address valid throws', () => {
      const expectedError = new Error('some error');

      assertAddressValidSpy.mockImplementationOnce(() => {
        throw expectedError;
      });

      const isValid = accountManagement.isValidAddress({ address: 'someAddress' });

      expect(isValid).toEqual(isValid);
    });

    it('should return true if assert address valid does not throw', () => {
      assertAddressValidSpy.mockReturnValue(undefined);

      const isValid = accountManagement.isValidAddress({ address: 'someAddress' });

      expect(isValid).toEqual(true);
    });
  });

  describe('method: acceptPrimaryKey', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const args = {
        ownerAuth: new BigNumber(1),
      };

      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.acceptPrimaryKey(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: addSecondaryAccounts', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<Identity>;

      const args = {
        accounts: [
          {
            secondaryAccount: {
              account: entityMockUtils.getAccountInstance({
                address: 'secondaryAccount',
                getIdentity: null,
              }),
              permissions: {
                assets: null,
                portfolios: null,
                transactions: null,
                transactionGroups: [],
              },
            },
            authSignature: '0xSignature',
          },
        ],
        expiresAt: new Date('2050/01/01'),
      };

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await accountManagement.addSecondaryAccounts(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('generateOffChainAuthSignature', () => {
    it('should generate off chain authorization signature for a specific signer targeting an Identity', async () => {
      const args = {
        signer: entityMockUtils.getAccountInstance({ address: 'signer' }),
        target: entityMockUtils.getIdentityInstance({ did: 'someTargetDid' }),
        expiry: new Date('2050/01/01'),
      };

      const rawTargetId = dsMockUtils.createMockIdentityId(args.target.did);

      const rawNonce = dsMockUtils.createMockU64(new BigNumber(0));
      const rawMoment = dsMockUtils.createMockMoment(new BigNumber(args.expiry.getTime()));

      jest.spyOn(utilsConversionModule, 'stringToIdentityId').mockReturnValue(rawTargetId);

      jest.spyOn(utilsConversionModule, 'bigNumberToU64').mockReturnValue(rawNonce);

      jest.spyOn(utilsConversionModule, 'dateToMoment').mockReturnValue(rawMoment);

      const result = await accountManagement.generateOffChainAuthSignature(args);

      expect(result).toEqual('0xsignature');

      expect(context.getSignature).toHaveBeenCalledWith({
        rawPayload: expect.stringMatching(/0x3c42797465733e(.*)3c2f42797465733e/),
        signer: args.signer,
      });
    });
  });
});
