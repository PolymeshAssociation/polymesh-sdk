import { AccountId } from '@polkadot/types/interfaces';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  assertNoDataChange,
  assertRemovalsLeaveEnoughSigners,
  assertRequiredSignersExceedsSigners,
  assertValidRequiredSignatures,
  modifyMultiSig,
  prepareModifyMultiSig,
  prepareStorage,
} from '~/api/procedures/modifyMultiSig';
import {
  Context,
  Identity,
  ModifyMultiSigStorage,
  MultiSig,
  PolymeshError,
  Procedure,
} from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { getAccountInstance, getIdentityInstance, MockMultiSig } from '~/testUtils/mocks/entities';
import { Mocked } from '~/testUtils/types';
import { ErrorCode, ModifyMultiSigParams } from '~/types';
import { DUMMY_ACCOUNT_ID } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Account/MultiSig',
  require('~/testUtils/mocks/entities').mockMultiSigModule('~/api/entities/Account/MultiSig')
);

describe('modifyMultiSig procedure', () => {
  let mockContext: Mocked<Context>;
  let rawAccountId: AccountId;
  let stringToAccountIdSpy: jest.SpyInstance<AccountId, [string, Context]>;
  let signerToSignatorySpy: jest.SpyInstance;

  const oldSigner1 = getAccountInstance({ address: 'abc' });
  const oldSigner2 = getAccountInstance({ address: 'def' });
  const newSigner1 = getAccountInstance({ address: 'xyz' });
  const newSigner2 = getAccountInstance({ address: 'jki' });
  // a current signer that equals the signing Account
  const memberSigner = getAccountInstance({ address: 'member', isEqual: true });
  // a current signer that is not the signing Account
  const otherSigner = getAccountInstance({ address: 'other', isEqual: false });

  /**
   * An admin Identity the signing Account belongs to, by default as its primary Account
   */
  const getAdmin = (
    primaryAddress = mockContext.getSigningAccount().address
  ): ReturnType<typeof getIdentityInstance> =>
    getIdentityInstance({
      did: 'adminDid',
      isEqual: true,
      getPrimaryAccount: {
        account: getAccountInstance({ address: primaryAddress }),
        permissions: {
          assets: null,
          portfolios: null,
          transactions: null,
          transactionGroups: [],
        },
      },
    });

  let rawOldSigner1: AccountId;
  let rawOldSigner2: AccountId;
  let rawNewSigner1: AccountId;
  let rawNewSigner2: AccountId;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    stringToAccountIdSpy = jest
      .spyOn(utilsConversionModule, 'stringToAccountId')
      .mockImplementation();

    signerToSignatorySpy = jest
      .spyOn(utilsConversionModule, 'signerToSignatory')
      .mockImplementation();
  });

  beforeEach(() => {
    entityMockUtils.configureMocks({
      multiSigOptions: {
        getCreator: getIdentityInstance({ did: 'abc' }),
      },
    });
    rawAccountId = dsMockUtils.createMockAccountId(DUMMY_ACCOUNT_ID);
    rawOldSigner1 = dsMockUtils.createMockAccountId(oldSigner1.address);
    rawOldSigner2 = dsMockUtils.createMockAccountId(oldSigner2.address);
    rawNewSigner1 = dsMockUtils.createMockAccountId(newSigner1.address);
    rawNewSigner2 = dsMockUtils.createMockAccountId(newSigner1.address);

    mockContext = dsMockUtils.getContextInstance();
    when(stringToAccountIdSpy)
      .calledWith(DUMMY_ACCOUNT_ID, mockContext)
      .mockReturnValue(rawAccountId);

    when(signerToSignatorySpy).calledWith(oldSigner1, mockContext).mockReturnValue('oldOne');
    when(signerToSignatorySpy).calledWith(oldSigner2, mockContext).mockReturnValue('oldTwo');
    when(signerToSignatorySpy).calledWith(newSigner1, mockContext).mockReturnValue('newOne');
    when(signerToSignatorySpy).calledWith(newSigner2, mockContext).mockReturnValue('newTwo');

    when(stringToAccountIdSpy)
      .calledWith(oldSigner1.address, mockContext)
      .mockReturnValue(rawOldSigner1);
    when(stringToAccountIdSpy)
      .calledWith(oldSigner2.address, mockContext)
      .mockReturnValue(rawOldSigner2);
    when(stringToAccountIdSpy)
      .calledWith(newSigner1.address, mockContext)
      .mockReturnValue(rawNewSigner1);
    when(stringToAccountIdSpy)
      .calledWith(newSigner2.address, mockContext)
      .mockReturnValue(rawNewSigner2);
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

  it('should throw an error if the supplied type signers are the same as the current ones', () => {
    const signers = [getAccountInstance({ address: 'abc' })];

    const args = {
      multiSig: entityMockUtils.getMultiSigInstance({
        details: {
          signers,
          requiredSignatures: new BigNumber(1),
        },
      }),
      signers,
    };

    const proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [],
        signersToRemove: [],
        requiredSignatures: new BigNumber(2),
        currentSignerCount: 2,
        currentSigners: [otherSigner],
        admin: getAdmin(),
      }
    );

    const expectedError = new PolymeshError({
      code: ErrorCode.NoDataChange,
      message:
        'The given signers are equal to the current signers. At least one signer should be added or removed',
    });

    return expect(prepareModifyMultiSig.call(proc, args)).rejects.toThrowError(expectedError);
  });

  it('should add update and remove signer transactions to the queue', async () => {
    const multiSig = entityMockUtils.getMultiSigInstance({
      address: DUMMY_ACCOUNT_ID,
      getCreator: getIdentityInstance(),
    });

    const args = {
      multiSig,
      signers: [newSigner1, newSigner2],
    };

    const addTransaction = dsMockUtils.createTxMock('multiSig', 'addMultisigSignersViaAdmin');
    const removeTransaction = dsMockUtils.createTxMock('multiSig', 'removeMultisigSignersViaAdmin');

    const proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [newSigner1, newSigner2],
        signersToRemove: [oldSigner1, oldSigner2],
        requiredSignatures: new BigNumber(2),
        currentSignerCount: 4,
        currentSigners: [otherSigner],
        admin: getAdmin(),
      }
    );

    const result = await prepareModifyMultiSig.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: addTransaction,
          args: [rawAccountId, [rawNewSigner1, rawNewSigner2]],
        },
        {
          transaction: removeTransaction,
          args: [rawAccountId, [rawOldSigner1, rawOldSigner2]],
        },
      ],
    });
  });

  it('should only add an add signers transaction if no signers are to be removed', async () => {
    const multiSig = entityMockUtils.getMultiSigInstance({
      address: DUMMY_ACCOUNT_ID,
      getCreator: getIdentityInstance(),
    });

    const args = {
      multiSig,
      signers: [oldSigner1, oldSigner2, newSigner1, newSigner2],
    };

    const addTransactionAdmin = dsMockUtils.createTxMock('multiSig', 'addMultisigSignersViaAdmin');

    when(signerToSignatorySpy).calledWith(newSigner1, mockContext).mockReturnValue('newOne');
    when(signerToSignatorySpy).calledWith(newSigner2, mockContext).mockReturnValue('newTwo');

    let proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [newSigner1, newSigner2],
        signersToRemove: [],
        requiredSignatures: new BigNumber(2),
        currentSignerCount: 2,
        currentSigners: [otherSigner],
        admin: getAdmin(),
      }
    );

    let result = await prepareModifyMultiSig.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: addTransactionAdmin,
          args: [rawAccountId, [rawNewSigner1, rawNewSigner2]],
        },
      ],
    });

    const addTransaction = dsMockUtils.createTxMock('multiSig', 'addMultisigSigners');

    proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [newSigner1, newSigner2],
        signersToRemove: [],
        requiredSignatures: new BigNumber(2),
        currentSignerCount: 2,
        currentSigners: [memberSigner],
        admin: entityMockUtils.getIdentityInstance({ isEqual: false }),
      }
    );

    result = await prepareModifyMultiSig.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: addTransaction,
          args: [[rawNewSigner1, rawNewSigner2]],
        },
      ],
    });
  });

  it('should add only a remove transaction to the queue if there are no signers to add', async () => {
    const multiSig = entityMockUtils.getMultiSigInstance({
      address: DUMMY_ACCOUNT_ID,
      getCreator: getIdentityInstance(),
    });

    const args = {
      multiSig,
      signers: [oldSigner1],
    };

    const removeTransactionAdmin = dsMockUtils.createTxMock(
      'multiSig',
      'removeMultisigSignersViaAdmin'
    );

    let proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [],
        signersToRemove: [oldSigner2],
        requiredSignatures: new BigNumber(1),
        currentSignerCount: 2,
        currentSigners: [otherSigner],
        admin: getAdmin(),
      }
    );

    let result = await prepareModifyMultiSig.call(proc, args);

    expect(result).toEqual({
      resolver: undefined,
      transactions: [
        { transaction: removeTransactionAdmin, args: [rawAccountId, [rawOldSigner2]] },
      ],
    });

    const removeTransaction = dsMockUtils.createTxMock('multiSig', 'removeMultisigSigners');

    proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [],
        signersToRemove: [oldSigner2],
        requiredSignatures: new BigNumber(1),
        currentSignerCount: 2,
        currentSigners: [memberSigner],
        admin: entityMockUtils.getIdentityInstance({ isEqual: false }),
      }
    );

    result = await prepareModifyMultiSig.call(proc, args);

    expect(result).toEqual({
      resolver: undefined,
      transactions: [{ transaction: removeTransaction, args: [[rawOldSigner2]] }],
    });
  });

  it('should modify the requiredSignatures', async () => {
    const multiSig = entityMockUtils.getMultiSigInstance({
      address: DUMMY_ACCOUNT_ID,
      getCreator: getIdentityInstance(),
    });
    const bigNumberToU64Spy = jest.spyOn(utilsConversionModule, 'bigNumberToU64');

    const newRequiredSignatures = new BigNumber(2);

    const args: ModifyMultiSigParams = {
      multiSig,
      requiredSignatures: newRequiredSignatures,
    };

    const changeSigsRequiredAdminTx = dsMockUtils.createTxMock(
      'multiSig',
      'changeSigsRequiredViaAdmin'
    );

    let proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [],
        signersToRemove: [],
        requiredSignatures: new BigNumber(1),
        currentSignerCount: 3,
        currentSigners: [otherSigner],
        admin: getAdmin(),
      }
    );

    const rawSigsRequired = dsMockUtils.createMockU64(new BigNumber(2));
    when(bigNumberToU64Spy)
      .calledWith(newRequiredSignatures, mockContext)
      .mockReturnValue(rawSigsRequired);

    let result = await prepareModifyMultiSig.call(proc, args);

    expect(result).toEqual({
      transactions: [
        { transaction: changeSigsRequiredAdminTx, args: [rawAccountId, rawSigsRequired] },
      ],
    });

    const changeSigsRequiredTx = dsMockUtils.createTxMock('multiSig', 'changeSigsRequired');

    proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [],
        signersToRemove: [],
        requiredSignatures: new BigNumber(1),
        currentSignerCount: 3,
        currentSigners: [memberSigner],
        admin: null,
      }
    );

    result = await prepareModifyMultiSig.call(proc, args);

    expect(result).toEqual({
      transactions: [{ transaction: changeSigsRequiredTx, args: [rawSigsRequired] }],
    });
  });

  describe('who can modify the MultiSig', () => {
    let multiSig: MultiSig;
    const rawSigsRequired = dsMockUtils.createMockU64(new BigNumber(1));

    const prepare = (
      storage: Pick<ModifyMultiSigStorage, 'currentSigners' | 'admin'>
    ): ReturnType<typeof prepareModifyMultiSig> => {
      const proc = procedureMockUtils.getInstance<
        ModifyMultiSigParams,
        void,
        ModifyMultiSigStorage
      >(mockContext, {
        signersToAdd: [],
        signersToRemove: [],
        requiredSignatures: new BigNumber(2),
        currentSignerCount: 2,
        ...storage,
      });

      return prepareModifyMultiSig.call(proc, { multiSig, requiredSignatures: new BigNumber(1) });
    };

    beforeEach(() => {
      multiSig = entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID });
      jest.spyOn(utilsConversionModule, 'bigNumberToU64').mockReturnValue(rawSigsRequired);
    });

    it.each([
      ['there is no admin', (): null => null, null],
      [
        'the admin is another Identity',
        (): Identity => getIdentityInstance({ did: 'adminDid', isEqual: false }),
        'adminDid',
      ],
      [
        'it is a secondary Account of the admin',
        (): Identity => getAdmin('primaryAddress'),
        'adminDid',
      ],
    ])('should refuse an Account that is not a signer if %s', async (_, admin, adminDid) => {
      await expect(
        prepare({ currentSigners: [otherSigner], admin: admin() })
      ).rejects.toMatchObject({
        code: ErrorCode.ValidationError,
        message:
          "The signing Account is neither the primary Account of the MultiSig's admin nor one of its signers. Only the admin's primary Account, or a signer as a proposal, can modify a MultiSig",
        data: {
          signingAccount: mockContext.getSigningAccount().address,
          multiSig: DUMMY_ACCOUNT_ID,
          admin: adminDid,
        },
      });
    });

    it('should let the primary Account of the admin modify it without being a signer', async () => {
      const transaction = dsMockUtils.createTxMock('multiSig', 'changeSigsRequiredViaAdmin');

      const result = await prepare({ currentSigners: [otherSigner], admin: getAdmin() });

      expect(result.transactions).toEqual([{ transaction, args: [rawAccountId, rawSigsRequired] }]);
    });

    it('should let a signer of the MultiSig that is the primary Account of the admin modify it', async () => {
      const transaction = dsMockUtils.createTxMock('multiSig', 'changeSigsRequiredViaAdmin');
      mockContext.getActingAccount.mockResolvedValue(
        getAccountInstance({ address: 'adminMultiSig' })
      );

      const result = await prepare({
        currentSigners: [otherSigner],
        admin: getAdmin('adminMultiSig'),
      });

      expect(result.transactions).toEqual([{ transaction, args: [rawAccountId, rawSigsRequired] }]);
    });

    it("should send a signer's change as the MultiSig when its own Identity is the admin", async () => {
      const transaction = dsMockUtils.createTxMock('multiSig', 'changeSigsRequired');

      const result = await prepare({
        currentSigners: [memberSigner],
        admin: getAdmin('primaryAddress'),
      });

      expect(result.transactions).toEqual([{ transaction, args: [rawSigsRequired] }]);
    });
  });

  it('should throw an error if swapping a signer of a 2 of 2 MultiSig would leave one signer', () => {
    const args = {
      multiSig: entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID }),
      signers: [oldSigner1, newSigner1],
    };

    const proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [newSigner1],
        signersToRemove: [oldSigner2],
        requiredSignatures: new BigNumber(2),
        currentSignerCount: 2,
        currentSigners: [otherSigner],
        admin: getAdmin(),
      }
    );

    return expect(prepareModifyMultiSig.call(proc, args)).rejects.toThrow(
      expect.objectContaining({
        code: ErrorCode.ValidationError,
        data: {
          currentSignerCount: 2,
          signersToRemoveCount: 1,
          remainingSignerCount: 1,
          requiredSignatures: new BigNumber(2),
        },
      })
    );
  });

  it('should swap a signer of a 2 of 2 MultiSig if the required signatures are lowered first', async () => {
    const bigNumberToU64Spy = jest.spyOn(utilsConversionModule, 'bigNumberToU64');
    const newRequiredSignatures = new BigNumber(1);
    const rawSigsRequired = dsMockUtils.createMockU64(newRequiredSignatures);
    when(bigNumberToU64Spy)
      .calledWith(newRequiredSignatures, mockContext)
      .mockReturnValue(rawSigsRequired);

    const args = {
      multiSig: entityMockUtils.getMultiSigInstance({ address: DUMMY_ACCOUNT_ID }),
      signers: [oldSigner1, newSigner1],
      requiredSignatures: newRequiredSignatures,
    };

    const changeSigsRequiredTx = dsMockUtils.createTxMock('multiSig', 'changeSigsRequiredViaAdmin');
    const addTransaction = dsMockUtils.createTxMock('multiSig', 'addMultisigSignersViaAdmin');
    const removeTransaction = dsMockUtils.createTxMock('multiSig', 'removeMultisigSignersViaAdmin');

    const proc = procedureMockUtils.getInstance<ModifyMultiSigParams, void, ModifyMultiSigStorage>(
      mockContext,
      {
        signersToAdd: [newSigner1],
        signersToRemove: [oldSigner2],
        requiredSignatures: new BigNumber(2),
        currentSignerCount: 2,
        currentSigners: [otherSigner],
        admin: getAdmin(),
      }
    );

    const result = await prepareModifyMultiSig.call(proc, args);

    expect(result).toEqual({
      transactions: [
        { transaction: changeSigsRequiredTx, args: [rawAccountId, rawSigsRequired] },
        { transaction: addTransaction, args: [rawAccountId, [rawNewSigner1]] },
        { transaction: removeTransaction, args: [rawAccountId, [rawOldSigner2]] },
      ],
    });
  });

  describe('prepareStorage', () => {
    it('should return the relevant data', async () => {
      const multiSig = new MultiSig({ address: 'abc' }, mockContext) as MockMultiSig;
      multiSig.details.mockResolvedValue({
        signers: [oldSigner1, oldSigner2],
        requiredSignatures: new BigNumber(3),
      });

      const admin = entityMockUtils.getIdentityInstance();

      const proc = procedureMockUtils.getInstance<
        ModifyMultiSigParams,
        void,
        ModifyMultiSigStorage
      >(mockContext, {
        signersToAdd: [],
        signersToRemove: [],
        requiredSignatures: new BigNumber(3),
        currentSignerCount: 2,
        currentSigners: [memberSigner],
        admin,
      });

      const boundFunc = prepareStorage.bind(proc);

      const result = await boundFunc({ signers: [newSigner1, newSigner2], multiSig });
      expect(result).toEqual({
        signersToRemove: [oldSigner1, oldSigner2],
        signersToAdd: [newSigner1, newSigner2],
        requiredSignatures: new BigNumber(3),
        currentSignerCount: 2,
        currentSigners: [oldSigner1, oldSigner2],
        admin: expect.objectContaining({ did: admin.did }),
      });
    });

    it('should return empty arrays for signersToAdd and signersToRemove if no signers provided', async () => {
      const multiSig = new MultiSig({ address: 'abc' }, mockContext) as MockMultiSig;
      multiSig.details.mockResolvedValue({
        signers: [oldSigner1, oldSigner2],
        requiredSignatures: new BigNumber(3),
      });

      const admin = entityMockUtils.getIdentityInstance();
      const proc = procedureMockUtils.getInstance<
        ModifyMultiSigParams,
        void,
        ModifyMultiSigStorage
      >(mockContext, {
        signersToAdd: [],
        signersToRemove: [],
        requiredSignatures: new BigNumber(3),
        currentSignerCount: 2,
        currentSigners: [memberSigner],
        admin,
      });

      const boundFunc = prepareStorage.bind(proc);

      const result = await boundFunc({ multiSig });
      expect(result).toEqual({
        signersToRemove: [],
        signersToAdd: [],
        requiredSignatures: new BigNumber(3),
        currentSignerCount: 2,
        currentSigners: [oldSigner1, oldSigner2],
        admin: expect.objectContaining({ did: admin.did }),
      });
    });
  });

  describe('assertRequiredSignersExceedsSigners', () => {
    it('should throw an error if the number of signatures required to be set exceeds the number of current signers', () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The number of required signatures should not exceed the number of signers',
      });

      expect(() =>
        assertRequiredSignersExceedsSigners(2, new BigNumber(2), undefined, new BigNumber(4))
      ).toThrow(expectedError);
    });

    it('should throw an error if the number of signers is less than required signatures', () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The number of signers should not be less than the number of required signatures',
      });

      expect(() =>
        assertRequiredSignersExceedsSigners(2, new BigNumber(3), [newSigner1, newSigner2])
      ).toThrow(expectedError);
    });

    it('should throw an error if the number of signers is less than required signatures to be set', () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The number of signers should not be less than the number of required signatures',
      });

      expect(() =>
        assertRequiredSignersExceedsSigners(
          2,
          new BigNumber(2),
          [newSigner1, newSigner2],
          new BigNumber(3)
        )
      ).toThrow(expectedError);
    });
  });

  describe('assertRemovalsLeaveEnoughSigners', () => {
    it('should throw an error if swapping a signer of a 2 of 2 MultiSig would leave one signer', () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          'Removing these signers would leave fewer signers than the required signatures. Signers being added only count once they accept their Authorization Request',
      });

      let error;
      try {
        assertRemovalsLeaveEnoughSigners(2, [oldSigner1], new BigNumber(2));
      } catch (err) {
        error = err;
      }

      expect(error).toEqual(expectedError);
      expect(error.data).toEqual({
        currentSignerCount: 2,
        signersToRemoveCount: 1,
        remainingSignerCount: 1,
        requiredSignatures: new BigNumber(2),
      });
    });

    it('should throw an error if the removals would leave fewer signers than the new required signatures', () => {
      expect(() =>
        assertRemovalsLeaveEnoughSigners(
          3,
          [oldSigner1, oldSigner2],
          new BigNumber(1),
          new BigNumber(2)
        )
      ).toThrow(
        expect.objectContaining({
          code: ErrorCode.ValidationError,
          data: expect.objectContaining({
            remainingSignerCount: 1,
            requiredSignatures: new BigNumber(2),
          }),
        })
      );
    });

    it('should not throw if a spare signer remains after the removals', () => {
      expect(() =>
        assertRemovalsLeaveEnoughSigners(3, [oldSigner1], new BigNumber(2))
      ).not.toThrow();
    });

    it('should not throw if the required signatures are lowered in the same call', () => {
      expect(() =>
        assertRemovalsLeaveEnoughSigners(2, [oldSigner1], new BigNumber(2), new BigNumber(1))
      ).not.toThrow();
    });

    it('should not throw if no signers are removed', () => {
      expect(() => assertRemovalsLeaveEnoughSigners(2, [], new BigNumber(3))).not.toThrow();
    });
  });

  describe('assertNoDataChange', () => {
    it('should throw an error if no signers are to be added/removed but were provided', () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.NoDataChange,
        message:
          'The given signers are equal to the current signers. At least one signer should be added or removed',
      });

      expect(() => assertNoDataChange(new BigNumber(2), [], [], [oldSigner1, oldSigner2])).toThrow(
        expectedError
      );
    });
    it('should throw an error if required signatures to be set equals current', () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.NoDataChange,
        message:
          'The given required signatures are equal to the current required signatures. The number of required signatures should be different',
      });

      expect(() =>
        assertNoDataChange(new BigNumber(2), [], [], undefined, new BigNumber(2))
      ).toThrow(expectedError);
    });
  });

  describe('assertValidRequiredSignatures', () => {
    it('should throw an error if required signatures to be set is less than 1', () => {
      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The number of required signatures should be at least 1',
      });

      expect(() => assertValidRequiredSignatures(new BigNumber(0))).toThrow(expectedError);
    });
  });

  describe('modifyMultiSig', () => {
    it('should return an instance of Procedure', () => {
      const result = modifyMultiSig();

      expect(result).toBeInstanceOf(Procedure);
    });
  });
});
