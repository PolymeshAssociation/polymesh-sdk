import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  prepareRecoverEvmPolyx,
  recoverEvmPolyx,
} from '~/api/procedures/recoverEvmPolyx';
import { Context, PolymeshError } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { ErrorCode, EvmAddressType } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';

describe('recoverEvmPolyx procedure', () => {
  let mockContext: Mocked<Context>;

  const address = 'someKey';
  const fallbackAddress = 'fallbackAccount';

  const actAs = (actingAddress: string, free: BigNumber | null): void => {
    mockContext.getActingAccount.mockResolvedValue(
      entityMockUtils.getAccountInstance({
        address: actingAddress,
        getEvmAddressDetails: {
          address: '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd',
          type: free ? EvmAddressType.Derived : EvmAddressType.Native,
          isMapped: true,
          fallbackAccount:
            free &&
            entityMockUtils.getAccountInstance({ address: fallbackAddress, getBalance: { free } }),
        },
      })
    );
  };

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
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

  it('should have the fallback Account send all of its POLYX to the acting Account', async () => {
    // for a signer of a MultiSig the acting Account is the MultiSig
    const multiSigAddress = 'someMultiSig';
    actAs(multiSigAddress, new BigNumber(100));

    const rawAddress = dsMockUtils.createMockAccountId(multiSigAddress);
    const rawFalse = dsMockUtils.createMockBool(false);
    when(jest.spyOn(utilsConversionModule, 'stringToAccountId'))
      .calledWith(multiSigAddress, mockContext)
      .mockReturnValue(rawAddress);
    when(jest.spyOn(utilsConversionModule, 'booleanToBool'))
      .calledWith(false, mockContext)
      .mockReturnValue(rawFalse);

    const transferAll = 'transferAll' as unknown as ReturnType<
      typeof mockContext.polymeshApi.tx.balances.transferAll
    >;
    const transferAllMock = dsMockUtils.createTxMock('balances', 'transferAll');
    when(transferAllMock).calledWith(rawAddress, rawFalse).mockReturnValue(transferAll);
    const transaction = dsMockUtils.createTxMock('revive', 'dispatchAsFallbackAccount');

    const proc = procedureMockUtils.getInstance<void, void>(mockContext);

    const result = await prepareRecoverEvmPolyx.call(proc);

    expect(result).toEqual({ transaction, args: [transferAll], resolver: undefined });
  });

  it('should throw an error if the fallback Account has no free POLYX', () => {
    actAs(address, new BigNumber(0));

    const proc = procedureMockUtils.getInstance<void, void>(mockContext);

    const expectedError = new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The fallback Account has no POLYX to recover',
      data: { address, fallbackAccount: fallbackAddress },
    });

    return expect(prepareRecoverEvmPolyx.call(proc)).rejects.toThrow(expectedError);
  });

  it('should throw an error if the Account is Ethereum-derived', () => {
    actAs(address, null);

    const proc = procedureMockUtils.getInstance<void, void>(mockContext);

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'An Ethereum-derived Account has no fallback Account. Anything sent to its Ethereum address is credited to the Account itself',
      data: { address },
    });

    return expect(prepareRecoverEvmPolyx.call(proc)).rejects.toThrow(expectedError);
  });

  describe('authorization', () => {
    it('should require no permissions', () => {
      const proc = procedureMockUtils.getInstance<void, void>(mockContext);

      expect(getAuthorization.call(proc)).toEqual({ permissions: true });
    });

    it('should authorize a signing Account with no Identity', async () => {
      const signingAccount = entityMockUtils.getAccountInstance({ getIdentity: null });
      // reading the permissions of an Account with no Identity throws
      signingAccount.checkPermissions.mockRejectedValue(
        new Error('There is no Identity associated with this Account')
      );
      mockContext.getSigningAccount.mockReturnValue(signingAccount);
      mockContext.getActingAccount.mockResolvedValue(signingAccount);

      const result = await recoverEvmPolyx().checkAuthorization(undefined, mockContext);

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
