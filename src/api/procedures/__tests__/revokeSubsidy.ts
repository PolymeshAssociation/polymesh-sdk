import { AccountId } from '@polkadot/types/interfaces';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { prepareRevokeSubsidy, revokeSubsidy } from '~/api/procedures/revokeSubsidy';
import { Account, Context, Procedure } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { RevokeSubsidyParams, SubsidyWithAllowance } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

describe('revokeSubsidy procedure', () => {
  let mockContext: Mocked<Context>;
  let stringToAccountIdSpy: jest.SpyInstance<AccountId, [string, Context]>;
  let args: RevokeSubsidyParams;
  const beneficiaryAddress = 'beneficiary';
  let rawBeneficiaryAccount: AccountId;
  let actingAccount: Account;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    stringToAccountIdSpy = jest.spyOn(utilsConversionModule, 'stringToAccountId');
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    actingAccount = entityMockUtils.getAccountInstance({ address: 'actingAccount' });
    mockContext.getActingAccount.mockResolvedValue(actingAccount);

    args = { beneficiary: beneficiaryAddress };

    rawBeneficiaryAccount = dsMockUtils.createMockAccountId(beneficiaryAddress);

    when(stringToAccountIdSpy)
      .calledWith(beneficiaryAddress, mockContext)
      .mockReturnValue(rawBeneficiaryAccount);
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

  it('should throw an error if no pending subsidy exists', () => {
    dsMockUtils.configureMocks({
      contextOptions: {
        getPendingSubsidies: [],
      },
    });

    const proc = procedureMockUtils.getInstance<RevokeSubsidyParams, void>(mockContext);

    return expect(prepareRevokeSubsidy.call(proc, args)).rejects.toThrow(
      'There is no pending subsidy to revoke'
    );
  });

  it('should return a revokeSubsidy transaction spec when a subsidy is pending', async () => {
    dsMockUtils.configureMocks({
      contextOptions: {
        getPendingSubsidies: [
          {
            allowance: new BigNumber(100),
          } as SubsidyWithAllowance,
        ],
      },
    });

    const proc = procedureMockUtils.getInstance<RevokeSubsidyParams, void>(mockContext);

    const revokeSubsidyTransaction = dsMockUtils.createTxMock('relayer', 'revokeSubsidy');

    const result = await prepareRevokeSubsidy.call(proc, args);

    expect(result).toEqual({
      transaction: revokeSubsidyTransaction,
      args: [rawBeneficiaryAccount],
      resolver: undefined,
    });
  });

  describe('revokeSubsidy', () => {
    it('should be instance of Procedure', () => {
      expect(revokeSubsidy()).toBeInstanceOf(Procedure);
    });

    it('should authorize a signing Account with no Identity', async () => {
      const signingAccount = entityMockUtils.getAccountInstance({ getIdentity: null });
      // reading the permissions of an Account with no Identity throws
      signingAccount.checkPermissions.mockRejectedValue(
        new Error('There is no Identity associated with this Account')
      );
      mockContext.getSigningAccount.mockReturnValue(signingAccount);
      mockContext.getActingAccount.mockResolvedValue(signingAccount);

      const result = await revokeSubsidy().checkAuthorization(args, mockContext);

      expect(result).toEqual({
        roles: { result: true },
        signerPermissions: { result: true },
        agentPermissions: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });
      expect(signingAccount.checkPermissions).not.toHaveBeenCalled();
    });
  });
});
