import { AccountId, Balance } from '@polkadot/types/interfaces';
import { PalletStakingRewardDestination } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  Params,
  prepareBondPolyx,
  prepareStorage,
  Storage,
} from '~/api/procedures/bondPolyx';
import { Account, Context, PolymeshError } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { ErrorCode } from '~/types';
import { PolymeshTx } from '~/types/internal';
import { DUMMY_ACCOUNT_ID } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';

describe('bondPolyx procedure', () => {
  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
  });

  const amount = new BigNumber(100);
  const actingBalance = {
    free: new BigNumber(100),
    locked: new BigNumber(0),
    total: new BigNumber(100),
  };

  let mockContext: Mocked<Context>;
  let bondTx: PolymeshTx<[AccountId, Balance, AccountId]>;
  let actingAccount: Account;
  let rawAccountId: AccountId;
  let rawAmount: Balance;
  let rewardDestination: PalletStakingRewardDestination;

  let bigNumberToBalanceSpy: jest.SpyInstance;
  let stringToAccountIdSpy: jest.SpyInstance;
  let stakingRewardDestinationToRawSpy: jest.SpyInstance;

  let storage: Storage;

  beforeEach(() => {
    bondTx = dsMockUtils.createTxMock('staking', 'bond');
    mockContext = dsMockUtils.getContextInstance();
    actingAccount = entityMockUtils.getAccountInstance({ address: DUMMY_ACCOUNT_ID });
    rawAccountId = dsMockUtils.createMockAccountId(actingAccount.address);
    rawAmount = dsMockUtils.createMockBalance(amount);
    rewardDestination = dsMockUtils.createMockAccountId(
      'someRewardDestination'
    ) as unknown as PalletStakingRewardDestination;

    bigNumberToBalanceSpy = jest.spyOn(utilsConversionModule, 'bigNumberToBalance');
    stringToAccountIdSpy = jest.spyOn(utilsConversionModule, 'stringToAccountId');
    stakingRewardDestinationToRawSpy = jest.spyOn(
      utilsConversionModule,
      'stakingRewardDestinationToRaw'
    );

    when(bigNumberToBalanceSpy).calledWith(amount, mockContext).mockReturnValue(rawAmount);
    when(stringToAccountIdSpy)
      .calledWith(actingAccount.address, mockContext)
      .mockReturnValue(rawAccountId);

    when(stakingRewardDestinationToRawSpy)
      .calledWith({ stash: true }, mockContext)
      .mockReturnValue(rewardDestination);

    storage = {
      actingBalance,
      actingAccount,
      currentController: null,
      controlledLedger: null,
    };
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

  it('should throw an error if the stash is already bonded', () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      ...storage,
      currentController: entityMockUtils.getAccountInstance(),
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The stash account is already bonded. Use bondExtra to add to the existing bond',
    });

    expect(() =>
      prepareBondPolyx.call(proc, { payee: actingAccount, autoStake: false, amount })
    ).toThrow(expectedError);
  });

  it('should throw an error if the account already controls another stash', () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      ...storage,
      controlledLedger: {
        stash: entityMockUtils.getAccountInstance(),
        total: new BigNumber(10),
        active: new BigNumber(10),
        unlocking: [],
        claimedRewards: [],
      },
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The account is a controller for another stash, so it cannot become a stash itself',
    });

    expect(() =>
      prepareBondPolyx.call(proc, { payee: actingAccount, autoStake: false, amount })
    ).toThrow(expectedError);
  });

  it('should throw an error if there is insufficient free balance', () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, storage);

    const expectedError = new PolymeshError({
      code: ErrorCode.InsufficientBalance,
      message: 'The stash account has insufficient POLYX to bond',
    });

    expect(() =>
      prepareBondPolyx.call(proc, {
        amount: new BigNumber(900),
        payee: actingAccount,
        autoStake: false,
      })
    ).toThrow(expectedError);
  });

  it('should accept a payee with no Identity', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, storage);
    const payee = entityMockUtils.getAccountInstance({ getIdentity: null, isEqual: false });

    when(stakingRewardDestinationToRawSpy)
      .calledWith({ account: payee }, mockContext)
      .mockReturnValue(rewardDestination);

    const result = await prepareBondPolyx.call(proc, { amount, payee, autoStake: false });

    expect(stakingRewardDestinationToRawSpy).toHaveBeenCalledWith({ account: payee }, mockContext);
    expect(result).toEqual({
      transaction: bondTx,
      args: [rawAmount, rewardDestination],
      resolver: undefined,
    });
  });

  it('should throw an error auto staked is true with a non stash destination', () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, storage);

    const payeeAccount = entityMockUtils.getAccountInstance({ isEqual: false });

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'autoStake requires the stash to be the payee',
    });

    expect(() =>
      prepareBondPolyx.call(proc, {
        amount: new BigNumber(3),
        payee: payeeAccount,
        autoStake: true,
      })
    ).toThrow(expectedError);
  });

  it('should return a bond transaction spec', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      ...storage,
      actingAccount,
    });

    const args = {
      payee: actingAccount,
      rewardDestination: actingAccount,
      amount,
      autoStake: false,
    };

    const result = await prepareBondPolyx.call(proc, args);

    expect(result).toEqual({
      transaction: bondTx,
      args: [rawAmount, rewardDestination],
      resolver: undefined,
    });
  });

  it('should handle auto stake', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      ...storage,
      actingAccount: entityMockUtils.getAccountInstance({
        isEqual: false,
        address: actingAccount.address,
      }),
    });

    const args = {
      payee: actingAccount,
      rewardDestination: actingAccount,
      amount,
      autoStake: true,
    };

    await prepareBondPolyx.call(proc, args);

    expect(stakingRewardDestinationToRawSpy).toHaveBeenCalledWith({ staked: true }, mockContext);
  });

  it('should handle different an account destination', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      ...storage,
      actingAccount: entityMockUtils.getAccountInstance({
        isEqual: false,
        address: actingAccount.address,
      }),
    });

    const destination = entityMockUtils.getAccountInstance({
      address: '5GREnjoNggSyKfD3Jhmzg2jdBi1Zb7y2r58nqo4QzxDHHhsW',
      isEqual: false,
    });

    const args = {
      payee: destination,
      amount,
      autoStake: false,
    };

    await prepareBondPolyx.call(proc, args);

    expect(stakingRewardDestinationToRawSpy).toHaveBeenCalledWith(
      { account: destination },
      mockContext
    );
  });

  describe('getAuthorization', () => {
    it('should require no permissions', () => {
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      const boundFunc = getAuthorization.bind(proc);

      /*
       * `true`, not empty arrays: the staking pallet consults no `ExtrinsicPermissions`, and an
       *   empty `SimplePermissions` would still read the key's permissions from chain — which
       *   throws for an Account with no Identity
       */
      expect(boundFunc()).toEqual({ permissions: true });
    });
  });

  describe('prepareStorage', () => {
    it('should return the storage', () => {
      actingAccount = entityMockUtils.getAccountInstance({
        getBalance: { free: new BigNumber(27) },
      });
      mockContext.getActingAccount.mockResolvedValue(actingAccount);

      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      return expect(boundFunc()).resolves.toEqual(
        expect.objectContaining({
          actingBalance: {
            free: new BigNumber(27),
          },
          actingAccount: expect.objectContaining({ address: 'someAddress' }),
        })
      );
    });
  });
});
