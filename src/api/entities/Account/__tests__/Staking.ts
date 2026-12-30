import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { Staking } from '~/api/entities/Account/Staking';
import * as stakingRewardsModule from '~/api/entities/common/stakingRewards';
import { Account, Context, Namespace, PolymeshError } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { ErrorCode } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);
jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

describe('Staking namespace', () => {
  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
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

  it('should extend namespace', () => {
    expect(Staking.prototype).toBeInstanceOf(Namespace);
  });

  const freeBalance = new BigNumber(100);

  let mockContext: Context;
  let account: Account;
  let staking: Staking;

  let rawAddress;

  let stringToAccountIdSpy: jest.SpyInstance;
  let accountIdToStringSpy: jest.SpyInstance;

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    account = entityMockUtils.getAccountInstance({
      getBalance: { free: freeBalance },
    });
    rawAddress = dsMockUtils.createMockAccountId(account.address);
    staking = new Staking(account, mockContext);
    stringToAccountIdSpy = jest.spyOn(utilsConversionModule, 'stringToAccountId');
    accountIdToStringSpy = jest.spyOn(utilsConversionModule, 'accountIdToString');

    when(stringToAccountIdSpy).calledWith(account.address, mockContext).mockReturnValue(rawAddress);
  });

  describe('method: getLedger', () => {
    it('should return the ledger info for the account', async () => {
      dsMockUtils.createQueryMock('staking', 'ledger', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockStakingLedger({
            stash: dsMockUtils.createMockAccountId('someId'),
            total: dsMockUtils.createMockCompact(
              dsMockUtils.createMockU128(new BigNumber(10).times(10 ** 6))
            ),
            active: dsMockUtils.createMockCompact(
              dsMockUtils.createMockU128(new BigNumber(5).times(10 ** 6))
            ),
            unlocking: dsMockUtils.createMockVec(),
            legacyClaimedRewards: dsMockUtils.createMockVec(),
          })
        ),
      });

      const result = await staking.getLedger();

      expect(result).toEqual({
        stash: expect.any(Account),
        total: new BigNumber(10),
        active: new BigNumber(5),
        unlocking: [],
        claimedRewards: [],
      });
    });

    it('should return null', async () => {
      dsMockUtils.createQueryMock('staking', 'ledger', {
        returnValue: dsMockUtils.createMockOption(),
      });

      const result = await staking.getLedger();

      expect(result).toBeNull();
    });
  });

  describe('method: getNominationQuota', () => {
    const mockLedger = (active: BigNumber): void => {
      dsMockUtils.createQueryMock('staking', 'ledger', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockStakingLedger({
            stash: dsMockUtils.createMockAccountId('someId'),
            total: dsMockUtils.createMockCompact(dsMockUtils.createMockU128(active.times(10 ** 6))),
            active: dsMockUtils.createMockCompact(
              dsMockUtils.createMockU128(active.times(10 ** 6))
            ),
            unlocking: dsMockUtils.createMockVec(),
            legacyClaimedRewards: dsMockUtils.createMockVec(),
          })
        ),
      });
    };

    it('should return how many validators the account may nominate', async () => {
      mockLedger(new BigNumber(5));

      dsMockUtils.createCallMock('stakingApi', 'nominationsQuota', {
        returnValue: dsMockUtils.createMockU32(new BigNumber(16)),
      });

      const bigNumberToBalanceSpy = jest.spyOn(utilsConversionModule, 'bigNumberToBalance');

      const result = await staking.getNominationQuota();

      expect(result).toEqual(new BigNumber(16));
      /* the runtime call takes raw units, not POLYX */
      expect(bigNumberToBalanceSpy).toHaveBeenCalledWith(new BigNumber(5), mockContext);
    });

    it('should answer for the minimum bond where the account has bonded nothing', async () => {
      dsMockUtils.createQueryMock('staking', 'ledger', {
        returnValue: dsMockUtils.createMockOption(),
      });
      dsMockUtils.createQueryMock('staking', 'minNominatorBond', {
        returnValue: dsMockUtils.createMockU128(new BigNumber(20).times(10 ** 6)),
      });
      dsMockUtils.createCallMock('stakingApi', 'nominationsQuota', {
        returnValue: dsMockUtils.createMockU32(new BigNumber(16)),
      });

      const bigNumberToBalanceSpy = jest.spyOn(utilsConversionModule, 'bigNumberToBalance');

      const result = await staking.getNominationQuota();

      expect(result).toEqual(new BigNumber(16));
      expect(bigNumberToBalanceSpy).toHaveBeenCalledWith(new BigNumber(20), mockContext);
    });

    it('should answer for a supplied amount rather than the bond in place', async () => {
      const ledgerMock = dsMockUtils.createQueryMock('staking', 'ledger');
      dsMockUtils.createCallMock('stakingApi', 'nominationsQuota', {
        returnValue: dsMockUtils.createMockU32(new BigNumber(16)),
      });

      const bigNumberToBalanceSpy = jest.spyOn(utilsConversionModule, 'bigNumberToBalance');

      const result = await staking.getNominationQuota({ bonded: new BigNumber(300) });

      expect(result).toEqual(new BigNumber(16));
      expect(bigNumberToBalanceSpy).toHaveBeenCalledWith(new BigNumber(300), mockContext);
      /* the supplied amount stands in for the ledger, so it should not be read */
      expect(ledgerMock).not.toHaveBeenCalled();
    });
  });

  describe('method: getPayee', () => {
    it('should return payee info for Staked', async () => {
      dsMockUtils.createQueryMock('staking', 'payee', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockRewardDestination('Staked')
        ),
      });

      jest
        .spyOn(staking, 'getController')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockResolvedValue(entityMockUtils.getAccountInstance() as any);

      const result = await staking.getPayee();

      expect(result).toEqual({
        account: expect.objectContaining({ address: 'someAddress' }),
        autoStaked: true,
      });
    });

    it('should return payee info for Stash', async () => {
      dsMockUtils.createQueryMock('staking', 'payee', {
        returnValue: dsMockUtils.createMockOption(dsMockUtils.createMockRewardDestination('Stash')),
      });

      jest
        .spyOn(staking, 'getController')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockResolvedValue(entityMockUtils.getAccountInstance() as any);

      const result = await staking.getPayee();

      expect(result).toEqual({
        account: expect.objectContaining({ address: 'someAddress' }),
        autoStaked: false,
      });
    });

    it('should return payee info for Controller', async () => {
      dsMockUtils.createQueryMock('staking', 'payee', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockRewardDestination('Controller')
        ),
      });

      jest.spyOn(staking, 'getController').mockResolvedValue(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        entityMockUtils.getAccountInstance({ address: 'controllerAddress' }) as any
      );

      const result = await staking.getPayee();

      expect(result).toEqual({
        account: expect.objectContaining({ address: 'controllerAddress' }),
        autoStaked: false,
      });
    });

    it('should return payee info for Account', async () => {
      dsMockUtils.createQueryMock('staking', 'payee', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockRewardDestination({
            Account: dsMockUtils.createMockAccountId('someAddress'),
          })
        ),
      });

      jest
        .spyOn(staking, 'getController')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockResolvedValue(entityMockUtils.getAccountInstance({ address: 'someAddress' }) as any);

      const result = await staking.getPayee();

      expect(result).toEqual({
        account: expect.objectContaining({ address: 'someAddress' }),
        autoStaked: false,
      });
    });

    it('should return no account for a stash whose rewards are not paid', async () => {
      dsMockUtils.createQueryMock('staking', 'payee', {
        returnValue: dsMockUtils.createMockOption(dsMockUtils.createMockRewardDestination('None')),
      });

      jest
        .spyOn(staking, 'getController')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockResolvedValue(entityMockUtils.getAccountInstance() as any);

      const result = await staking.getPayee();

      expect(result).toEqual({ account: null, autoStaked: false });
    });

    it('should return null for no controller', async () => {
      dsMockUtils.createQueryMock('staking', 'payee', {
        returnValue: dsMockUtils.createMockOption(dsMockUtils.createMockRewardDestination('Stash')),
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      jest.spyOn(staking, 'getController').mockResolvedValue(null as any);

      const result = await staking.getPayee();

      expect(result).toBeNull();
    });

    it('should return null when the Account has no payee set', async () => {
      dsMockUtils.createQueryMock('staking', 'payee', {
        returnValue: dsMockUtils.createMockOption(),
      });

      jest
        .spyOn(staking, 'getController')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockResolvedValue(entityMockUtils.getAccountInstance() as any);

      const result = await staking.getPayee();

      expect(result).toBeNull();
    });

    it('should support subscription', async () => {
      const callback = jest.fn();
      const controllerUnsub = jest.fn();
      const payeeUnsub = jest.fn();

      const payeeQueryMock = dsMockUtils.createQueryMock('staking', 'payee');

      payeeQueryMock.mockImplementation((rawAddr: unknown, cb: (arg: unknown) => void) => {
        cb(dsMockUtils.createMockOption(dsMockUtils.createMockRewardDestination('Stash')));

        return payeeUnsub;
      });

      jest
        .spyOn(staking, 'getController')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockImplementation(async (cb: any) => {
          await cb(entityMockUtils.getAccountInstance());

          return controllerUnsub;
        });

      const unsub = await staking.getPayee(callback);

      expect(callback).toHaveBeenCalled();
      expect(unsub).toBeInstanceOf(Function);

      expect(controllerUnsub).not.toHaveBeenCalled();
      expect(payeeUnsub).not.toHaveBeenCalled();

      expect(() => unsub()).not.toThrow();

      expect(controllerUnsub).toHaveBeenCalled();
      expect(payeeUnsub).toHaveBeenCalled();
    });
  });

  describe('method: getPayee, subscribed', () => {
    type Send = (value: unknown) => void;

    let sendController: Send;
    let sendPayee: Send;
    let callback: jest.Mock;

    beforeEach(async () => {
      callback = jest.fn();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      jest.spyOn(staking, 'getController').mockImplementation((cb: any) => {
        sendController = cb;

        return Promise.resolve(jest.fn());
      });
      dsMockUtils
        .createQueryMock('staking', 'payee')
        .mockImplementation((_: unknown, cb: Send): jest.Mock => {
          sendPayee = (value): void => cb(dsMockUtils.createMockOption(value as never));

          return jest.fn();
        });

      await staking.getPayee(callback);
    });

    it('should call back when the controller arrives after the payee', () => {
      sendPayee(dsMockUtils.createMockRewardDestination('Stash'));
      // whether it is a stash is not known yet
      expect(callback).not.toHaveBeenCalled();

      sendController(entityMockUtils.getAccountInstance());
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith({
        account: expect.objectContaining({ address: 'someAddress' }),
        autoStaked: false,
      });
    });

    it('should call back when only the controller changes', () => {
      sendController(entityMockUtils.getAccountInstance({ address: 'first' }));
      sendPayee(dsMockUtils.createMockRewardDestination('Controller'));
      sendController(entityMockUtils.getAccountInstance({ address: 'second' }));

      expect(callback.mock.calls.map(([payee]) => payee.account.address)).toEqual([
        'first',
        'second',
      ]);
    });

    it('should end with the payee when an Account bonds, in either order', () => {
      sendController(null);
      sendPayee(undefined);
      expect(callback).toHaveBeenLastCalledWith(null);

      sendPayee(dsMockUtils.createMockRewardDestination('Stash'));
      sendController(entityMockUtils.getAccountInstance());
      expect(callback).toHaveBeenLastCalledWith(expect.objectContaining({ autoStaked: false }));
    });
  });

  describe('method: getNomination', () => {
    it('should return the nomination info', async () => {
      const targetAccountId = dsMockUtils.createMockAccountId('someId');

      dsMockUtils.createQueryMock('staking', 'nominators', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockStakingNominations({
            targets: dsMockUtils.createMockVec([targetAccountId]),
            submittedIn: dsMockUtils.createMockU32(new BigNumber(1)),
            suppressed: dsMockUtils.createMockBool(false),
          })
        ),
      });

      const result = await staking.getNomination();

      expect(result).toEqual({
        targets: expect.arrayContaining([expect.any(Account)]),
        submittedInEra: new BigNumber(1),
        suppressed: false,
      });
    });

    it('should support subscription', async () => {
      const callback = jest.fn();
      const targetAccountId = dsMockUtils.createMockAccountId('someId');

      const rawNominators = dsMockUtils.createMockOption(
        dsMockUtils.createMockStakingNominations({
          targets: dsMockUtils.createMockVec([targetAccountId]),
          submittedIn: dsMockUtils.createMockU32(new BigNumber(1)),
          suppressed: dsMockUtils.createMockBool(false),
        })
      );

      const nominatorsQueryMock = dsMockUtils.createQueryMock('staking', 'nominators');

      nominatorsQueryMock.mockImplementation(
        async (rawAddr: unknown, cb: (arg: typeof rawNominators) => Promise<void>) => {
          await cb(rawNominators);

          return jest.fn();
        }
      );

      const unsub = await staking.getNomination(callback);

      expect(callback).toHaveBeenCalledWith({
        targets: expect.arrayContaining([expect.any(Account)]),
        submittedInEra: new BigNumber(1),
        suppressed: false,
      });

      expect(() => unsub()).not.toThrow();
    });

    it('should return null', async () => {
      dsMockUtils.createQueryMock('staking', 'nominators', {
        returnValue: dsMockUtils.createMockOption(),
      });

      const result = await staking.getNomination();

      expect(result).toBeNull();
    });
  });

  describe('method: getController', () => {
    const controllerAddress = 'controllerAddress';
    const rawControllerAddress = dsMockUtils.createMockOption(
      dsMockUtils.createMockAccountId(controllerAddress)
    );

    it('should return the controller account', async () => {
      dsMockUtils.createQueryMock('staking', 'bonded', {
        returnValue: rawControllerAddress,
      });

      when(accountIdToStringSpy)
        .calledWith(rawControllerAddress)
        .mockReturnValue(controllerAddress);

      const controller = await staking.getController();

      expect(controller).toEqual(expect.objectContaining({ address: controllerAddress }));
    });

    it('should return null if there is no controller', async () => {
      dsMockUtils.createQueryMock('staking', 'bonded', {
        returnValue: dsMockUtils.createMockOption(),
      });

      const controller = await staking.getController();

      expect(controller).toBeNull();
    });

    it('should support subscription', async () => {
      const callback = jest.fn();

      const bondedQueryMock = dsMockUtils.createQueryMock('staking', 'bonded');

      bondedQueryMock.mockImplementation(
        async (rawAddr: unknown, cb: (arg: typeof rawControllerAddress) => Promise<void>) => {
          await cb(rawControllerAddress);

          return jest.fn();
        }
      );

      const unsub = await staking.getController(callback);

      expect(callback).toHaveBeenCalledWith(
        expect.objectContaining({
          address: controllerAddress,
        })
      );

      expect(() => unsub()).not.toThrow();
    });
  });

  describe('method: getCommission', () => {
    it('should return commission info if the account wants to be a validator', async () => {
      dsMockUtils.createQueryMock('staking', 'validators', {
        size: new BigNumber(2),
        returnValue: dsMockUtils.createMockValidatorPref({
          blocked: dsMockUtils.createMockBool(false),
          commission: dsMockUtils.createMockCompact(
            dsMockUtils.createMockPerbill(new BigNumber(100000000))
          ),
        }),
      });

      const result = await staking.getCommission();

      expect(result).toEqual({
        account: expect.objectContaining({ address: account.address }),
        blocked: false,
        commission: new BigNumber(10),
      });
    });

    // the chain answers with this default for a key that has no entry, so only the size tells them apart
    const defaultPrefs = (): ReturnType<typeof dsMockUtils.createMockValidatorPref> =>
      dsMockUtils.createMockValidatorPref({
        blocked: dsMockUtils.createMockBool(false),
        commission: dsMockUtils.createMockCompact(dsMockUtils.createMockPerbill(new BigNumber(0))),
      });

    it('should return null if the account is not an operator', async () => {
      dsMockUtils.createQueryMock('staking', 'validators', {
        size: new BigNumber(0),
        returnValue: defaultPrefs(),
      });

      const result = await staking.getCommission();

      expect(result).toBeNull();
    });

    it('should return the settings of an operator that charges no commission', async () => {
      dsMockUtils.createQueryMock('staking', 'validators', {
        size: new BigNumber(2),
        returnValue: defaultPrefs(),
      });

      const result = await staking.getCommission();

      expect(result).toEqual({
        account: expect.objectContaining({ address: account.address }),
        blocked: false,
        commission: new BigNumber(0),
      });
    });

    it('should read the commission the account was elected on when an era is given', async () => {
      const erasPrefsMock = dsMockUtils.createQueryMock('staking', 'erasValidatorPrefs', {
        size: new BigNumber(2),
        returnValue: dsMockUtils.createMockValidatorPref({
          blocked: dsMockUtils.createMockBool(false),
          commission: dsMockUtils.createMockCompact(
            dsMockUtils.createMockPerbill(new BigNumber(250000000))
          ),
        }),
      });

      const currentPrefsMock = dsMockUtils.createQueryMock('staking', 'validators');

      const result = await staking.getCommission({ era: new BigNumber(7131) });

      expect(result).toEqual({
        account: expect.objectContaining({ address: account.address }),
        blocked: false,
        commission: new BigNumber(25),
      });
      expect(erasPrefsMock).toHaveBeenCalled();
      // the historical read must not fall back to what the account advertises now
      expect(currentPrefsMock).not.toHaveBeenCalled();
    });

    it('should return null for an era the account was not in the validator set for', async () => {
      dsMockUtils.createQueryMock('staking', 'erasValidatorPrefs', {
        size: new BigNumber(0),
        returnValue: defaultPrefs(),
      });

      const result = await staking.getCommission({ era: new BigNumber(7131) });

      expect(result).toBeNull();
    });
  });
  describe('method: getExposure', () => {
    const era = new BigNumber(7201);
    const rawEra = dsMockUtils.createMockU32(era);

    beforeEach(() => {
      when(jest.spyOn(utilsConversionModule, 'bigNumberToU32'))
        .calledWith(era, mockContext)
        .mockReturnValue(rawEra);
    });

    const exposurePage = (
      others: { address: string; value: BigNumber }[]
    ): ReturnType<typeof dsMockUtils.createMockOption> =>
      dsMockUtils.createMockOption(
        dsMockUtils.createMockExposurePage({
          pageTotal: dsMockUtils.createMockCompact(dsMockUtils.createMockU128(new BigNumber(0))),
          others: others.map(({ address, value }) =>
            dsMockUtils.createMockIndividualExposure({
              who: dsMockUtils.createMockAccountId(address),
              value: dsMockUtils.createMockCompact(
                dsMockUtils.createMockU128(value.times(10 ** 6))
              ),
            })
          ),
        })
      );

    const rawPage = (page: number): ReturnType<typeof dsMockUtils.createMockU32> =>
      dsMockUtils.createMockU32(new BigNumber(page));

    it('should return the operators the Account is exposed to in the active era', async () => {
      dsMockUtils.createQueryMock('staking', 'activeEra', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockActiveEraInfo({
            index: rawEra,
            start: dsMockUtils.createMockOption(),
          })
        ),
      });

      dsMockUtils.createQueryMock('staking', 'erasStakersPaged', {
        entries: [
          [
            [
              rawEra,
              dsMockUtils.createMockAccountId('validatorOne'),
              dsMockUtils.createMockU32(new BigNumber(0)),
            ],
            exposurePage([
              { address: 'someOtherNominator', value: new BigNumber(7) },
              { address: account.address, value: new BigNumber(100) },
            ]),
          ],
        ],
      });

      const result = await staking.getExposure();

      expect(result).toEqual([
        {
          validator: expect.objectContaining({ address: 'validatorOne' }),
          value: new BigNumber(100),
        },
      ]);
    });

    it('should throw if the era has no exposure recorded at all', async () => {
      dsMockUtils.createQueryMock('staking', 'erasStakersPaged', { entries: [] });

      const expectedError = new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'No exposure is recorded for that era',
        data: { era: expect.any(String) },
      });

      await expect(staking.getExposure({ era })).rejects.toThrow(expectedError);
    });

    it('should return an empty array where the Account backed nobody in the era', async () => {
      dsMockUtils.createQueryMock('staking', 'erasStakersPaged', {
        entries: [
          [
            [rawEra, dsMockUtils.createMockAccountId('validatorOne'), rawPage(0)],
            exposurePage([{ address: 'someOtherNominator', value: new BigNumber(7) }]),
          ],
        ],
      });

      const result = await staking.getExposure({ era });

      expect(result).toEqual([]);
    });

    it('should find the Account across validators even when it sits on different pages', async () => {
      dsMockUtils.createQueryMock('staking', 'erasStakersPaged', {
        entries: [
          [
            [rawEra, dsMockUtils.createMockAccountId('validatorOne'), rawPage(0)],
            exposurePage([{ address: account.address, value: new BigNumber(100) }]),
          ],
          [
            [rawEra, dsMockUtils.createMockAccountId('validatorTwo'), rawPage(0)],
            exposurePage([{ address: 'someOtherNominator', value: new BigNumber(7) }]),
          ],
          [
            [rawEra, dsMockUtils.createMockAccountId('validatorThree'), rawPage(1)],
            exposurePage([{ address: account.address, value: new BigNumber(50) }]),
          ],
        ],
      });

      const result = await staking.getExposure({ era });

      expect(result).toEqual([
        {
          validator: expect.objectContaining({ address: 'validatorOne' }),
          value: new BigNumber(100),
        },
        {
          validator: expect.objectContaining({ address: 'validatorThree' }),
          value: new BigNumber(50),
        },
      ]);
    });

    it('should not read the active era when one is given', async () => {
      const activeEraMock = dsMockUtils.createQueryMock('staking', 'activeEra');

      dsMockUtils.createQueryMock('staking', 'erasStakersPaged', {
        entries: [
          [
            [rawEra, dsMockUtils.createMockAccountId('validatorOne'), rawPage(0)],
            exposurePage([{ address: account.address, value: new BigNumber(100) }]),
          ],
        ],
      });

      await staking.getExposure({ era });

      expect(activeEraMock).not.toHaveBeenCalled();
    });
  });

  describe('method: getRewards', () => {
    it('should read the rewards of this Account as a stash', async () => {
      const opts = { size: new BigNumber(1) };
      const expected = { data: [], next: null, count: new BigNumber(0) };
      const getStakingRewardsSpy = jest
        .spyOn(stakingRewardsModule, 'getStakingRewards')
        .mockResolvedValue(expected);

      const result = await staking.getRewards(opts);

      expect(getStakingRewardsSpy).toHaveBeenCalledWith(
        mockContext,
        { stashId: account.address },
        opts
      );
      expect(result).toBe(expected);

      getStakingRewardsSpy.mockRestore();
    });

    it('should read every reward when no options are given', async () => {
      const expected = { data: [], next: null, count: new BigNumber(0) };
      const getStakingRewardsSpy = jest
        .spyOn(stakingRewardsModule, 'getStakingRewards')
        .mockResolvedValue(expected);

      await staking.getRewards();

      expect(getStakingRewardsSpy).toHaveBeenCalledWith(
        mockContext,
        { stashId: account.address },
        {}
      );

      getStakingRewardsSpy.mockRestore();
    });
  });

  describe('methods: getRewardTotals, getSlashes & getValidatorEras', () => {
    it('should read them for this Account', async () => {
      const page = { data: [], next: null, count: new BigNumber(0) };
      const totals = { total: new BigNumber(0), count: new BigNumber(0), breakdown: [] };
      const opts = { eras: { from: new BigNumber(1) } };
      const spies = [
        jest.spyOn(stakingRewardsModule, 'getStakingRewardTotals').mockResolvedValue(totals),
        jest.spyOn(stakingRewardsModule, 'getSlashes').mockResolvedValue(page),
        jest.spyOn(stakingRewardsModule, 'getValidatorEras').mockResolvedValue(page),
      ];

      expect(await staking.getRewardTotals(opts)).toBe(totals);
      expect(await staking.getSlashes(opts)).toBe(page);
      expect(await staking.getValidatorEras(opts)).toBe(page);
      expect(spies.map(spy => spy.mock.calls[0])).toEqual([
        [mockContext, { stashId: account.address }, opts],
        [mockContext, account.address, opts],
        [mockContext, account.address, opts],
      ]);

      await staking.getRewardTotals();
      await staking.getSlashes();
      await staking.getValidatorEras();
      expect(spies.map(spy => spy.mock.calls[1]![2])).toEqual([{}, {}, {}]);

      spies.forEach(spy => spy.mockRestore());
    });
  });
});
