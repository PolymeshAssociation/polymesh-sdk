import { u64 } from '@polkadot/types';
import { PolymeshPrimitivesAssetAssetId } from '@polkadot/types/lookup';
import { ISubmittableResult } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';

import {
  addManualFees,
  assertAuthorizationRequestValid,
  assertCaCheckpointValid,
  assertCaTaxWithholdingsValid,
  assertControllerTransferDestinationAccepted,
  assertDistributionDatesValid,
  assertGroupDoesNotExist,
  assertHoldersNotFrozen,
  assertInstructionValid,
  assertInstructionValidForLocking,
  assertInstructionValidForManualExecution,
  assertInstructionValidForUnlocking,
  assertPortfolioExists,
  assertRequirementsNotTooComplex,
  assertSecondaryAccounts,
  assertTxSupported,
  canAnswerForHolder,
  createAuthorizationResolver,
  createCreateGroupResolver,
  getAssetHolderDid,
  getControllerTransferOrigin,
  getGroupFromPermissions,
  getHolderActor,
  legToOutgoingHolding,
  UnreachableCaseError,
} from '~/api/procedures/utils';
import {
  AuthorizationRequest,
  BaseAsset,
  CheckpointSchedule,
  Context,
  CustomPermissionGroup,
  FungibleAsset,
  Identity,
  Instruction,
  Nft,
  PolymeshError,
} from '~/internal';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import { createMockAccountId, createMockIdentityId } from '~/testUtils/mocks/dataSources';
import { Mocked } from '~/testUtils/types';
import {
  Authorization,
  AuthorizationType,
  Condition,
  ConditionTarget,
  ConditionType,
  ErrorCode,
  InstructionAffirmationOperation,
  InstructionDetails,
  InstructionStatus,
  InstructionType,
  PermissionGroupType,
  PermissionType,
  Signer,
  SignerType,
  SignerValue,
  TickerReservationStatus,
  TrustedClaimIssuer,
  TxTags,
} from '~/types';
import { hexToUuid } from '~/utils';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/NumberedPortfolio',
  require('~/testUtils/mocks/entities').mockNumberedPortfolioModule(
    '~/api/entities/NumberedPortfolio'
  )
);

jest.mock(
  '~/api/entities/Identity',
  require('~/testUtils/mocks/entities').mockIdentityModule('~/api/entities/Identity')
);

jest.mock(
  '~/api/entities/KnownPermissionGroup',
  require('~/testUtils/mocks/entities').mockKnownPermissionGroupModule(
    '~/api/entities/KnownPermissionGroup'
  )
);

jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);

jest.mock(
  '~/api/entities/Asset/NonFungible/NftCollection',
  require('~/testUtils/mocks/entities').mockNftCollectionModule(
    '~/api/entities/Asset/NonFungible/NftCollection'
  )
);

jest.mock(
  '~/api/entities/TickerReservation',
  require('~/testUtils/mocks/entities').mockTickerReservationModule(
    '~/api/entities/TickerReservation'
  )
);

jest.mock(
  '~/api/entities/Venue',
  require('~/testUtils/mocks/entities').mockVenueModule('~/api/entities/Venue')
);

describe('assertInstructionValid', () => {
  const latestBlock = new BigNumber(100);
  let mockContext: Mocked<Context>;
  let instruction: Instruction;

  beforeAll(() => {
    dsMockUtils.initMocks({
      contextOptions: {
        latestBlock,
      },
    });
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    entityMockUtils.reset();
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if instruction is not in pending or failed state', () => {
    entityMockUtils.configureMocks({
      instructionOptions: {
        detailsFromChain: {
          status: InstructionStatus.Success,
        } as InstructionDetails,
      },
    });

    instruction = entityMockUtils.getInstructionInstance();

    return expect(
      assertInstructionValid(instruction, InstructionAffirmationOperation.Affirm, mockContext)
    ).rejects.toThrow('The Instruction has already been executed');
  });

  it('should throw an error if the instruction can not be modified', async () => {
    const endBlock = new BigNumber(10);

    entityMockUtils.configureMocks({
      instructionOptions: {
        detailsFromChain: {
          status: InstructionStatus.Pending,
          type: InstructionType.SettleOnBlock,
          tradeDate: new Date('10/10/2010'),
          endBlock,
        } as InstructionDetails,
      },
    });

    instruction = entityMockUtils.getInstructionInstance();

    let error;

    try {
      await assertInstructionValid(
        instruction,
        InstructionAffirmationOperation.Affirm,
        mockContext
      );
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe(
      'The Instruction cannot be modified; it has already reached its end block'
    );
    expect(error.data.currentBlock).toBe(latestBlock);
    expect(error.data.endBlock).toEqual(endBlock);
  });

  it('should not throw an error', async () => {
    entityMockUtils.configureMocks({
      instructionOptions: {
        details: {
          status: InstructionStatus.Pending,
          type: InstructionType.SettleOnAffirmation,
        } as InstructionDetails,
      },
    });

    instruction = entityMockUtils.getInstructionInstance();

    let result = await assertInstructionValid(
      instruction,
      InstructionAffirmationOperation.Affirm,
      mockContext
    );

    expect(result).toBeUndefined();

    entityMockUtils.configureMocks({
      instructionOptions: {
        details: {
          status: InstructionStatus.Failed,
          type: InstructionType.SettleOnAffirmation,
        } as InstructionDetails,
      },
    });

    instruction = entityMockUtils.getInstructionInstance();

    result = await assertInstructionValid(
      instruction,
      InstructionAffirmationOperation.Affirm,
      mockContext
    );

    expect(result).toBeUndefined();

    entityMockUtils.configureMocks({
      instructionOptions: {
        details: {
          status: InstructionStatus.Pending,
          type: InstructionType.SettleOnBlock,
          endBlock: new BigNumber(1000000),
        } as InstructionDetails,
      },
    });

    instruction = entityMockUtils.getInstructionInstance();

    result = await assertInstructionValid(
      instruction,
      InstructionAffirmationOperation.Affirm,
      mockContext
    );

    expect(result).toBeUndefined();
  });
});

describe('assertInstructionValidForLocking', () => {
  it('should throw an error if instruction is not in pending or failed state', () => {
    expect(() =>
      assertInstructionValidForLocking({
        status: InstructionStatus.Success,
      } as InstructionDetails)
    ).toThrow('The Instruction has already been executed');

    expect(() =>
      assertInstructionValidForLocking({
        status: InstructionStatus.Rejected,
      } as InstructionDetails)
    ).toThrow('The Instruction has already been executed');
  });

  it('should throw an error if the instruction is not of type SettleAfterLock', () => {
    expect(() =>
      assertInstructionValidForLocking({
        status: InstructionStatus.Pending,
        type: InstructionType.SettleOnAffirmation,
      } as InstructionDetails)
    ).toThrow("You cannot lock instruction of type 'SettleOnAffirmation'");
  });

  it('should not throw an error for valid instruction', () => {
    expect(() =>
      assertInstructionValidForLocking({
        status: InstructionStatus.Pending,
        type: InstructionType.SettleAfterLock,
      } as InstructionDetails)
    ).not.toThrow();
  });
});

describe('assertInstructionValidForUnlocking', () => {
  it('should throw an error if instruction is not in pending or failed state', () => {
    expect(() =>
      assertInstructionValidForUnlocking({
        status: InstructionStatus.Success,
      } as InstructionDetails)
    ).toThrow('The Instruction has already been executed');

    expect(() =>
      assertInstructionValidForUnlocking({
        status: InstructionStatus.Rejected,
      } as InstructionDetails)
    ).toThrow('The Instruction has already been executed');
  });

  it('should throw an error if the instruction is not locked for execution', () => {
    expect(() =>
      assertInstructionValidForUnlocking({
        status: InstructionStatus.Pending,
      } as InstructionDetails)
    ).toThrow('The Instruction is not locked for execution');
  });

  it('should not throw an error for valid instruction', () => {
    expect(() =>
      assertInstructionValidForUnlocking({
        status: InstructionStatus.LockedForExecution,
      } as InstructionDetails)
    ).not.toThrow();
  });
});

describe('assertInstructionValidForManualExecution', () => {
  const latestBlock = new BigNumber(200);
  let mockContext: Mocked<Context>;
  let instructionDetails: InstructionDetails;

  beforeAll(() => {
    dsMockUtils.initMocks({
      contextOptions: {
        latestBlock,
      },
    });
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    instructionDetails = {
      status: InstructionStatus.Pending,
      type: InstructionType.SettleManual,
      endAfterBlock: new BigNumber(100),
    } as InstructionDetails;
  });

  afterEach(() => {
    entityMockUtils.reset();
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if instruction is already Executed', () => {
    return expect(
      assertInstructionValidForManualExecution(
        {
          ...instructionDetails,
          status: InstructionStatus.Success,
        },
        mockContext
      )
    ).rejects.toThrow('The Instruction has already been executed');
  });

  it('should throw an error if the instruction is not of type SettleManual', () => {
    return expect(
      assertInstructionValidForManualExecution(
        {
          ...instructionDetails,
          type: InstructionType.SettleOnAffirmation,
        },
        mockContext
      )
    ).rejects.toThrow("You cannot manually execute settlement of type 'SettleOnAffirmation'");
  });

  it('should throw an error if the instruction is being executed before endAfterBlock', () => {
    const endAfterBlock = latestBlock.plus(1);

    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The Instruction cannot be executed until the specified end after block',
      data: {
        currentBlock: latestBlock,
        endAfterBlock,
      },
    });
    return expect(
      assertInstructionValidForManualExecution(
        {
          ...instructionDetails,
          endAfterBlock,
        } as InstructionDetails,
        mockContext
      )
    ).rejects.toThrow(expectedError);
  });

  it('should not throw an error for a SettleManual instruction at its end block', () => {
    return expect(
      assertInstructionValidForManualExecution(
        {
          ...instructionDetails,
          endAfterBlock: latestBlock,
        } as InstructionDetails,
        mockContext
      )
    ).resolves.not.toThrow();
  });

  it('should throw an error if a SettleAfterLock instruction has not been locked', () => {
    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: "An Instruction of type 'SettleAfterLock' must be locked before it can be executed",
    });

    return expect(
      assertInstructionValidForManualExecution(
        {
          ...instructionDetails,
          type: InstructionType.SettleAfterLock,
        } as InstructionDetails,
        mockContext
      )
    ).rejects.toThrow(expectedError);
  });

  it('should not throw an error for a locked SettleAfterLock instruction', () => {
    return expect(
      assertInstructionValidForManualExecution(
        {
          ...instructionDetails,
          status: InstructionStatus.LockedForExecution,
          type: InstructionType.SettleAfterLock,
        } as InstructionDetails,
        mockContext
      )
    ).resolves.not.toThrow();
  });

  it('should not throw an error', async () => {
    // executing instruction of type SettleManual
    await expect(
      assertInstructionValidForManualExecution(instructionDetails, mockContext)
    ).resolves.not.toThrow();

    // executing failed instruction
    await expect(
      assertInstructionValidForManualExecution(
        {
          ...instructionDetails,
          status: InstructionStatus.Failed,
          type: InstructionType.SettleOnAffirmation,
        },
        mockContext
      )
    ).resolves.not.toThrow();
  });
});

describe('assertTxSupported', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should not throw if the chain has the extrinsic', () => {
    dsMockUtils.createTxMock('asset', 'setFrozenTokens');
    const context = dsMockUtils.getContextInstance();

    expect(() => assertTxSupported(TxTags.asset.SetFrozenTokens, '8.1.1', context)).not.toThrow();
  });

  it('should throw NotSupported if the chain lacks the extrinsic', () => {
    dsMockUtils.createTxMock('asset', 'freeze');
    const context = dsMockUtils.getContextInstance();

    const expectedError = new PolymeshError({
      code: ErrorCode.NotSupported,
      message:
        'The connected chain does not support "asset.setFrozenTokens", which requires Polymesh 8.1.1 or later',
    });

    expect(() => assertTxSupported(TxTags.asset.SetFrozenTokens, '8.1.1', context)).toThrow(
      expectedError
    );
  });

  it('should throw NotSupported if the chain lacks the whole pallet', () => {
    const context = dsMockUtils.getContextInstance();

    expect(() => assertTxSupported(TxTags.nft.Approve, '8.1.1', context)).toThrow(
      expect.objectContaining({ code: ErrorCode.NotSupported })
    );
  });
});

describe('getControllerTransferOrigin', () => {
  it('should return `origin`', () => {
    expect(getControllerTransferOrigin({ origin: 'someAddress' })).toBe('someAddress');
  });

  it('should return the deprecated `originPortfolio`', () => {
    expect(getControllerTransferOrigin({ originPortfolio: 'someDid' })).toBe('someDid');
  });

  it('should throw if both are passed', () => {
    expect(() =>
      getControllerTransferOrigin({ origin: 'someAddress', originPortfolio: 'someDid' })
    ).toThrow(
      expect.objectContaining({
        code: ErrorCode.ValidationError,
        message: 'Pass "origin" or the deprecated "originPortfolio", not both',
      })
    );
  });

  it('should throw if neither is passed', () => {
    expect(() => getControllerTransferOrigin({})).toThrow(
      expect.objectContaining({
        code: ErrorCode.ValidationError,
        message: 'Pass "origin", the Portfolio or Account to transfer from',
      })
    );
  });
});

describe('assertControllerTransferDestinationAccepted', () => {
  const caller = { did: 'callerDid', address: 'callerAddress' };

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    jest
      .spyOn(utilsConversionModule, 'assetToMeshAssetId')
      .mockReturnValue(dsMockUtils.createMockAssetId('0x12341234123412341234123412341234'));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const setExempt = (isExempt: boolean): void => {
    dsMockUtils.createQueryMock('asset', 'assetsExemptFromAffirmation', {
      returnValue: dsMockUtils.createMockBool(isExempt),
    });
  };

  const receiver = (opts: {
    requiresAffirmation: boolean;
    isAssetPreApproved?: boolean;
    did?: string;
  }): Identity =>
    entityMockUtils.getIdentityInstance({
      did: opts.did ?? 'receiverDid',
      isMandatoryReceiverAffirmationEnabled: opts.requiresAffirmation,
      isAssetPreApproved: opts.isAssetPreApproved ?? false,
    });

  it("should accept the caller's own Account without reading anything else", async () => {
    const context = dsMockUtils.getContextInstance();
    const identity = receiver({ requiresAffirmation: true });
    const destination = entityMockUtils.getAccountInstance({
      address: caller.address,
      getIdentity: identity,
    });

    await expect(
      assertControllerTransferDestinationAccepted(
        destination,
        entityMockUtils.getFungibleAssetInstance(),
        caller,
        context
      )
    ).resolves.not.toThrow();
    expect(identity.isMandatoryReceiverAffirmationEnabled).not.toHaveBeenCalled();
  });

  it("should accept a Portfolio in the caller's custody", async () => {
    const context = dsMockUtils.getContextInstance();
    const destination = entityMockUtils.getNumberedPortfolioInstance({
      getCustodian: receiver({ requiresAffirmation: true, did: caller.did }),
    });

    await expect(
      assertControllerTransferDestinationAccepted(
        destination,
        entityMockUtils.getFungibleAssetInstance(),
        caller,
        context
      )
    ).resolves.not.toThrow();
  });

  it.each([
    ['does not require affirmation', { requiresAffirmation: false }, false],
    ['is exempt from affirmation', { requiresAffirmation: true }, true],
    ['has been pre-approved', { requiresAffirmation: true, isAssetPreApproved: true }, false],
  ])('should accept a receiver whose Asset %s', async (_, receiverOpts, isExempt) => {
    const context = dsMockUtils.getContextInstance();
    setExempt(isExempt);
    const destination = entityMockUtils.getAccountInstance({
      address: 'receiverAddress',
      getIdentity: receiver(receiverOpts),
    });

    await expect(
      assertControllerTransferDestinationAccepted(
        destination,
        entityMockUtils.getFungibleAssetInstance(),
        caller,
        context
      )
    ).resolves.not.toThrow();
  });

  it('should accept a Portfolio that has pre-approved the Asset', async () => {
    const context = dsMockUtils.getContextInstance();
    setExempt(false);
    const destination = entityMockUtils.getNumberedPortfolioInstance({
      getCustodian: receiver({ requiresAffirmation: true }),
      isAssetPreApproved: true,
    });

    await expect(
      assertControllerTransferDestinationAccepted(
        destination,
        entityMockUtils.getFungibleAssetInstance(),
        caller,
        context
      )
    ).resolves.not.toThrow();
  });

  it('should throw if the receiver would have to affirm the transfer', () => {
    const context = dsMockUtils.getContextInstance();
    setExempt(false);
    const destination = entityMockUtils.getNumberedPortfolioInstance({
      getCustodian: receiver({ requiresAffirmation: true }),
      isAssetPreApproved: false,
    });

    return expect(
      assertControllerTransferDestinationAccepted(
        destination,
        entityMockUtils.getFungibleAssetInstance(),
        caller,
        context
      )
    ).rejects.toThrow(
      new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message:
          'The destination must affirm incoming transfers of this Asset, which a controller transfer cannot do. It must pre-approve the Asset first',
      })
    );
  });

  it('should throw if the destination Account has no Identity', () => {
    const context = dsMockUtils.getContextInstance();
    const destination = entityMockUtils.getAccountInstance({
      address: 'receiverAddress',
      getIdentity: null,
    });

    return expect(
      assertControllerTransferDestinationAccepted(
        destination,
        entityMockUtils.getFungibleAssetInstance(),
        caller,
        context
      )
    ).rejects.toThrow('The destination Account has no Identity to receive the Asset');
  });
});

describe('assertPortfolioExists', () => {
  it("should throw an error if the portfolio doesn't exist", async () => {
    entityMockUtils.configureMocks({ numberedPortfolioOptions: { exists: false } });

    const context = dsMockUtils.getContextInstance();

    let error;
    try {
      await assertPortfolioExists({ did: 'someDid', number: new BigNumber(10) }, context);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe("The Portfolio doesn't exist");
  });

  it('should not throw an error if the portfolio exists', async () => {
    entityMockUtils.configureMocks({ numberedPortfolioOptions: { exists: true } });

    const context = dsMockUtils.getContextInstance();

    let error;
    try {
      await assertPortfolioExists({ did: 'someDid', number: new BigNumber(10) }, context);
      await assertPortfolioExists({ did: 'someDid' }, context);
    } catch (err) {
      error = err;
    }

    expect(error).toBeUndefined();
  });
});

describe('assertSecondaryAccounts', () => {
  let signerToSignerValueSpy: jest.SpyInstance<SignerValue, [Signer]>;

  beforeAll(() => {
    signerToSignerValueSpy = jest.spyOn(utilsConversionModule, 'signerToSignerValue');
  });

  it('should not throw an error if all signers are secondary Accounts', () => {
    const address = 'someAddress';
    const account = entityMockUtils.getAccountInstance({ address });
    const secondaryAccounts = [
      {
        account,
        permissions: {
          assets: null,
          transactions: null,
          transactionGroups: [],
          portfolios: null,
        },
      },
    ];

    const result = assertSecondaryAccounts([account], secondaryAccounts);
    expect(result).toBeUndefined();
  });

  it('should throw an error if one of the Accounts is not a Secondary Account for the Identity', () => {
    const address = 'someAddress';
    const secondaryAccounts = [
      {
        account: entityMockUtils.getAccountInstance({ address }),
        permissions: {
          assets: null,
          transactions: null,
          transactionGroups: [],
          portfolios: null,
        },
      },
    ];
    const accounts = [
      entityMockUtils.getAccountInstance({ address: 'otherAddress', isEqual: false }),
    ];

    signerToSignerValueSpy.mockReturnValue({ type: SignerType.Account, value: address });

    let error;

    try {
      assertSecondaryAccounts(accounts, secondaryAccounts);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('One of the Accounts is not a secondary Account for the Identity');
    expect(error.data.missing).toEqual([accounts[0]!.address]);
  });
});

describe('assertCaTaxWithholdingsValid', () => {
  let mockContext: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    dsMockUtils.setConstMock('corporateAction', 'maxDidWhts', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(2)),
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if there are more target Identities than the maximum', () => {
    expect(() =>
      assertCaTaxWithholdingsValid(
        [
          { identity: 'someDid', percentage: new BigNumber(15) },
          { identity: 'otherDid', percentage: new BigNumber(16) },
          { identity: 'thirdDid', percentage: new BigNumber(17) },
        ],
        mockContext
      )
    ).toThrow('Too many tax withholding entries');
  });

  it('should throw an error if the identity has already been added to the tax withholding list', () => {
    expect(() =>
      assertCaTaxWithholdingsValid(
        [
          { identity: 'someDid', percentage: new BigNumber(15) },
          { identity: 'someDid', percentage: new BigNumber(16) },
        ],
        mockContext
      )
    ).toThrow('Identity included more than once in the tax withholding list');
  });

  it('should not throw an error if the number of target Identities is appropriate', () => {
    expect(() =>
      assertCaTaxWithholdingsValid(
        [
          { identity: 'someDid', percentage: new BigNumber(15) },
          { identity: 'otherDid', percentage: new BigNumber(16) },
        ],
        mockContext
      )
    ).not.toThrow();
  });
});

describe('assertCaCheckpointValid', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if date is in the past', async () => {
    let checkpoint = new Date(Date.now() - 100000);

    let error;
    try {
      await assertCaCheckpointValid(checkpoint);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Checkpoint date must be in the future');

    checkpoint = new Date(Date.now() + 100000);

    return expect(assertCaCheckpointValid(checkpoint)).resolves.not.toThrow();
  });

  it('should throw an error if the checkpoint does not exist', async () => {
    let checkpoint = entityMockUtils.getCheckpointInstance({
      exists: false,
    });

    let error;
    try {
      await assertCaCheckpointValid(checkpoint);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe("Checkpoint doesn't exist");

    checkpoint = entityMockUtils.getCheckpointInstance({
      exists: true,
    });

    return expect(assertCaCheckpointValid(checkpoint)).resolves.not.toThrow();
  });

  it('should throw an error if checkpoint schedule no longer exists', async () => {
    const checkpoint = entityMockUtils.getCheckpointScheduleInstance({
      exists: false,
    });

    let error;
    try {
      await assertCaCheckpointValid(checkpoint);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe("Checkpoint Schedule doesn't exist");
  });
});

describe('assertCaCheckpointValid', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if the payment date is earlier than the Checkpoint date', async () => {
    const date = new Date(Date.now() + 10000);

    let checkpoint: CheckpointSchedule | Date = date;
    const paymentDate = new Date(Date.now() - 100000);
    const expiryDate = new Date();

    let error;
    try {
      await assertDistributionDatesValid(checkpoint, paymentDate, expiryDate);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Payment date must be after the Checkpoint date');

    checkpoint = entityMockUtils.getCheckpointScheduleInstance({
      details: {
        nextCheckpointDate: date,
      },
    });
    try {
      await assertDistributionDatesValid(checkpoint, paymentDate, expiryDate);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Payment date must be after the Checkpoint date');
  });

  it('should throw an error if the expiry date is earlier than the Checkpoint date', async () => {
    const date = new Date(Date.now() + 10000);

    let checkpoint: CheckpointSchedule | Date = date;
    const paymentDate = new Date(Date.now() + 20000);
    const expiryDate = new Date(Date.now() - 200000);

    let error;
    try {
      await assertDistributionDatesValid(checkpoint, paymentDate, expiryDate);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Expiry date must be after the Checkpoint date');

    checkpoint = entityMockUtils.getCheckpointScheduleInstance({
      details: {
        nextCheckpointDate: date,
      },
    });

    try {
      await assertDistributionDatesValid(checkpoint, paymentDate, expiryDate);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Expiry date must be after the Checkpoint date');

    checkpoint = entityMockUtils.getCheckpointScheduleInstance({
      details: {
        nextCheckpointDate: new Date(Date.now() - 300000),
      },
    });

    return expect(
      assertDistributionDatesValid(checkpoint, paymentDate, expiryDate)
    ).resolves.not.toThrow();
  });
});

describe('assertRequirementsNotTooComplex', () => {
  let mockContext: Mocked<Context>;

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if the total added complexity is greater than max condition complexity', () => {
    dsMockUtils.setConstMock('complianceManager', 'maxConditionComplexity', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(2)),
    });
    expect(() =>
      assertRequirementsNotTooComplex(
        [
          {
            type: ConditionType.IsPresent,
            target: ConditionTarget.Both,
            trustedClaimIssuers: ['issuer' as unknown as TrustedClaimIssuer],
          },
          {
            type: ConditionType.IsAnyOf,
            claims: [dsMockUtils.createMockClaim(), dsMockUtils.createMockClaim()],
            target: ConditionTarget.Sender,
          },
        ] as Condition[],
        new BigNumber(1),
        mockContext
      )
    ).toThrow('Compliance Requirement complexity limit exceeded');

    expect(() =>
      assertRequirementsNotTooComplex(
        [
          {
            type: ConditionType.IsPresent,
            target: ConditionTarget.Both,
          },
          {
            type: ConditionType.IsAbsent,
            target: ConditionTarget.Receiver,
          },
        ] as Condition[],
        new BigNumber(0),
        mockContext
      )
    ).toThrow('Compliance Requirement complexity limit exceeded');
  });

  it('should not throw an error if the complexity is less than the max condition complexity', () => {
    dsMockUtils.setConstMock('complianceManager', 'maxConditionComplexity', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(50)),
    });
    expect(() =>
      assertRequirementsNotTooComplex(
        [{ type: ConditionType.IsPresent, target: ConditionTarget.Receiver }] as Condition[],
        new BigNumber(1),
        mockContext
      )
    ).not.toThrow();

    expect(() =>
      assertRequirementsNotTooComplex(
        [
          {
            type: ConditionType.IsPresent,
            target: ConditionTarget.Both,
          },
          {
            type: ConditionType.IsAbsent,
            target: ConditionTarget.Sender,
          },
          {
            type: ConditionType.IsAbsent,
            target: ConditionTarget.Receiver,
          },
          {
            type: ConditionType.IsAnyOf,
            claims: [
              dsMockUtils.createMockClaim(),
              dsMockUtils.createMockClaim(),
              dsMockUtils.createMockClaim(),
              dsMockUtils.createMockClaim(),
            ],
            target: ConditionTarget.Both,
          },
        ] as Condition[],
        new BigNumber(2),
        mockContext
      )
    ).not.toThrow();
  });
});

describe('authorization request validations', () => {
  let mockContext: Context;
  let target: Identity;
  let issuer: Identity;
  let expiry: Date;

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    issuer = entityMockUtils.getIdentityInstance();
    target = entityMockUtils.getIdentityInstance();
    expiry = new Date(Date.now() + 10000000);
    dsMockUtils.createQueryMock('identity', 'outdatedAuthorizations', {
      returnValue: dsMockUtils.createMockOption(),
    });
    dsMockUtils.createQueryMock('identity', 'authorizations', {
      returnValue: dsMockUtils.createMockOption(
        dsMockUtils.createMockAuthorization({
          authorizationData: dsMockUtils.createMockAuthorizationData('RotatePrimaryKey'),
          authId: new BigNumber(1),
          authorizedBy: 'someDid',
          expiry: dsMockUtils.createMockOption(),
        })
      ),
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('assertAuthorizationRequestValid', () => {
    it('should throw with an expired request', () => {
      const auth = entityMockUtils.getAuthorizationRequestInstance({
        isExpired: true,
        exists: true,
      });

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The Authorization Request has expired',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should throw with an outdated request', () => {
      const auth = entityMockUtils.getAuthorizationRequestInstance({
        isExpired: false,
        isOutdated: true,
        exists: true,
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toMatchObject({
        code: ErrorCode.UnmetPrerequisite,
        message:
          'The Authorization Request can no longer be accepted, because its target has been removed from an Identity or a MultiSig, or as an Agent of the Asset, since it was made. A new one is needed',
      });
    });

    it('should throw with an Authorization that does not exist', () => {
      const auth = entityMockUtils.getAuthorizationRequestInstance({ exists: false });

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The Authorization Request no longer exists',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });
  });

  describe('assertPrimaryKeyRotationValid', () => {
    const data = { type: AuthorizationType.RotatePrimaryKey } as Authorization;

    beforeEach(() => {
      jest
        .spyOn(utilsConversionModule, 'stringToAccountId')
        .mockImplementation(address => dsMockUtils.createMockAccountId(address));
      dsMockUtils.createQueryMock('identity', 'accountKeyRefCount', {
        multi: [dsMockUtils.createMockU64(new BigNumber(0))],
      });
    });

    it('should not throw with a valid request', () => {
      const goodTarget = entityMockUtils.getAccountInstance({ getIdentity: null });
      const auth = new AuthorizationRequest(
        { authId: new BigNumber(1), target: goodTarget, issuer, expiry, data },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });

    it('should throw if the primary Account being replaced is in use', async () => {
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: entityMockUtils.getAccountInstance({ getIdentity: null }),
          issuer: entityMockUtils.getIdentityInstance({
            getPrimaryAccount: {
              account: entityMockUtils.getAccountInstance({ address: 'oldPrimary' }),
              permissions: {
                assets: null,
                transactions: null,
                transactionGroups: [],
                portfolios: null,
              },
            },
          }),
          expiry,
          data,
        },
        mockContext
      );
      const refCountMock = dsMockUtils.createQueryMock('identity', 'accountKeyRefCount', {
        multi: [dsMockUtils.createMockU64(new BigNumber(1))],
      });

      await expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toMatchObject({
        code: ErrorCode.UnmetPrerequisite,
        data: { accounts: ['oldPrimary'] },
      });
      expect(refCountMock.multi).toHaveBeenCalledTimes(1);
    });

    it('should throw with target that is an Identity', () => {
      const badTarget = entityMockUtils.getIdentityInstance();
      const auth = new AuthorizationRequest(
        { authId: new BigNumber(1), target: badTarget, issuer, expiry, data },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'An Identity can not become the primary Account of another Identity',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });
  });

  describe('assertAttestPrimaryKeyAuthorizationValid', () => {
    const data: Authorization = {
      type: AuthorizationType.AttestPrimaryKeyRotation,
      value: entityMockUtils.getIdentityInstance(),
    };

    it('should not throw with a valid request', () => {
      const mockIssuer = entityMockUtils.getIdentityInstance({ isDidRegistrar: true });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer: mockIssuer,
          expiry,
          data,
        },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });

    it('should throw with non DID Registrar Issuer', () => {
      const mockIssuer = entityMockUtils.getIdentityInstance({ isDidRegistrar: false });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer: mockIssuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'Issuer must be a DID Registrar',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });
  });

  describe('assertTransferTickerAuthorizationValid', () => {
    it('should not throw with a valid request', () => {
      entityMockUtils.configureMocks({
        tickerReservationOptions: { details: { status: TickerReservationStatus.Reserved } },
      });
      const data: Authorization = {
        type: AuthorizationType.TransferTicker,
        value: '0x12341234123412341234123412341234',
      };
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer,
          expiry,
          data,
        },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });

    it('should throw with an unreserved assetId', () => {
      entityMockUtils.configureMocks({
        tickerReservationOptions: { details: { status: TickerReservationStatus.Free } },
      });
      const data: Authorization = {
        type: AuthorizationType.TransferTicker,
        value: '0x12341234123412341234123412341234',
      };
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The Ticker is not reserved',
      });
      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should throw with an already used assetId', () => {
      entityMockUtils.configureMocks({
        tickerReservationOptions: { details: { status: TickerReservationStatus.AssetCreated } },
      });
      const data: Authorization = {
        type: AuthorizationType.TransferTicker,
        value: '0x12341234123412341234123412341234',
      };
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The Ticker has already been used to create an Asset',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });
  });

  describe('assertTransferAssetOwnershipAuthorizationValid', () => {
    it('should not throw with a valid request', async () => {
      entityMockUtils.configureMocks({
        fungibleAssetOptions: { exists: true },
      });
      const data: Authorization = {
        type: AuthorizationType.TransferAssetOwnership,
        value: '0x12341234123412341234123412341234',
      };
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          issuer,
          target,
          expiry,
          data,
        },
        mockContext
      );

      await expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();

      entityMockUtils.configureMocks({
        fungibleAssetOptions: { exists: false },
        nftCollectionOptions: { exists: true },
      });
      const nftData: Authorization = {
        type: AuthorizationType.TransferAssetOwnership,
        value: '0x12341234123412341234123412341234',
      };
      const nftAuth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          issuer,
          target,
          expiry,
          data: nftData,
        },
        mockContext
      );

      await expect(assertAuthorizationRequestValid(nftAuth, mockContext)).resolves.not.toThrow();
    });

    it('should throw with a Asset that does not exist', () => {
      entityMockUtils.configureMocks({
        fungibleAssetOptions: { exists: false },
        nftCollectionOptions: { exists: false },
      });
      const data: Authorization = {
        type: AuthorizationType.TransferAssetOwnership,
        value: '0x12341234123412341234123412341234',
      };
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          issuer,
          target,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'No asset exists with asset ID: "12341234-1234-1234-1234-123412341234"',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });
  });

  describe('assertPortfolioCustodyAuthorizationValid', () => {
    it('should throw with a valid request', () => {
      const data: Authorization = {
        type: AuthorizationType.PortfolioCustody,
        value: entityMockUtils.getNumberedPortfolioInstance(),
      };
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer,
          expiry,
          data,
        },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });
  });

  describe('OldAddRelayerPayingKey authorizations', () => {
    it('should not throw, since a legacy authorization can only be removed', () => {
      const data: Authorization = {
        type: AuthorizationType.OldAddRelayerPayingKey,
        value: {
          beneficiary: entityMockUtils.getAccountInstance(),
          subsidizer: entityMockUtils.getAccountInstance(),
          allowance: new BigNumber(100),
        },
      };
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer,
          expiry,
          data,
        },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });
  });

  describe('assertJoinOrRotateAuthorizationValid', () => {
    const permissions = {
      assets: null,
      transactions: null,
      transactionGroups: [],
      portfolios: null,
    };
    const data: Authorization = {
      type: AuthorizationType.JoinIdentity,
      value: permissions,
    };
    it('should not throw with a valid request', () => {
      const mockTarget = entityMockUtils.getAccountInstance({ getIdentity: null });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: mockTarget,
          issuer,
          expiry,
          data,
        },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });

    it('should throw when the issuer Identity does not exist', () => {
      const mockIssuer = entityMockUtils.getIdentityInstance({ exists: false });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer: mockIssuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'Issuing Identity does not exist',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should throw when the target is an Identity', () => {
      const mockIssuer = entityMockUtils.getIdentityInstance({ exists: true });
      const mockTarget = entityMockUtils.getIdentityInstance();
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: mockTarget,
          issuer: mockIssuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The target cannot be an Identity',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should throw if the target already has an Identity', () => {
      const mockIssuer = entityMockUtils.getIdentityInstance({ exists: true });
      const mockTarget = entityMockUtils.getAccountInstance({
        getIdentity: entityMockUtils.getIdentityInstance({ isEqual: false }),
      });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: mockTarget,
          issuer: mockIssuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The target Account already has an associated Identity',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should not throw if the target is already associated to the identity', () => {
      const mockIssuer = entityMockUtils.getIdentityInstance({ exists: true });
      const mockTarget = entityMockUtils.getAccountInstance({
        getIdentity: entityMockUtils.getIdentityInstance({ isEqual: true }),
      });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: mockTarget,
          issuer: mockIssuer,
          expiry,
          data,
        },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });
  });

  describe('assertMultiSigSignerAuthorizationValid', () => {
    beforeAll(() => {
      dsMockUtils.initMocks();
    });

    afterAll(() => {
      dsMockUtils.cleanup();
    });

    it('should not throw with a valid request', () => {
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer,
          expiry,
          data: {
            type: AuthorizationType.AddMultiSigSigner,
            value: 'multisigAddress',
          },
        },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });

    it('should throw if the multisig is being added as its own signer', () => {
      const address = 'multiSigAddress';

      const badTarget = entityMockUtils.getAccountInstance({
        address,
        getIdentity: null,
      });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: badTarget,
          issuer,
          expiry,
          data: {
            type: AuthorizationType.AddMultiSigSigner,
            value: address,
          },
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'A multisig cannot be its own signer',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should throw if the target Account is already associated to an Identity', () => {
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: entityMockUtils.getAccountInstance(),
          issuer,
          expiry,
          data: {
            type: AuthorizationType.AddMultiSigSigner,
            value: 'address',
          },
        },
        mockContext
      );

      dsMockUtils
        .createQueryMock('identity', 'keyRecords')
        .mockResolvedValue(
          dsMockUtils.createMockOption(
            dsMockUtils.createMockKeyRecord({ PrimaryKey: createMockIdentityId('someDid') })
          )
        );

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The target Account is already part of an Identity',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should throw if the target Account is already associated to a multisig', () => {
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: entityMockUtils.getAccountInstance({ getIdentity: null }),
          issuer,
          expiry,
          data: {
            type: AuthorizationType.AddMultiSigSigner,
            value: 'address',
          },
        },
        mockContext
      );

      dsMockUtils.createQueryMock('identity', 'keyRecords').mockReturnValue(
        dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            MultiSigSignerKey: createMockAccountId('someAddress'),
          })
        )
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The target Account is already associated to a multisig address',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });
  });

  describe('assertRotatePrimaryKeyToSecondaryAuthorization', () => {
    beforeAll(() => {
      dsMockUtils.initMocks();
    });

    afterAll(() => {
      dsMockUtils.cleanup();
    });

    const permissions = {
      assets: null,
      transactions: null,
      transactionGroups: [],
      portfolios: null,
    };
    const data: Authorization = {
      type: AuthorizationType.RotatePrimaryKeyToSecondary,
      value: permissions,
    };

    it('should not throw with a valid request', () => {
      const validTarget = entityMockUtils.getAccountInstance({ getIdentity: null });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: validTarget,
          issuer,
          expiry,
          data,
        },
        mockContext
      );

      return expect(assertAuthorizationRequestValid(auth, mockContext)).resolves.not.toThrow();
    });

    it('should throw when the issuer Identity does not exist', () => {
      const noCddIssuer = entityMockUtils.getIdentityInstance({ exists: false });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target,
          issuer: noCddIssuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'Issuing Identity does not exist',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should throw when the target is an Identity', () => {
      const mockIssuer = entityMockUtils.getIdentityInstance({ exists: true });
      const identityTarget = entityMockUtils.getIdentityInstance();
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: identityTarget,
          issuer: mockIssuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The target cannot be an Identity',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });

    it('should throw if the target already has an Identity', () => {
      const mockIssuer = entityMockUtils.getIdentityInstance({ exists: true });
      const unavailableTarget = entityMockUtils.getAccountInstance({
        getIdentity: entityMockUtils.getIdentityInstance({ isEqual: false }),
      });
      const auth = new AuthorizationRequest(
        {
          authId: new BigNumber(1),
          target: unavailableTarget,
          issuer: mockIssuer,
          expiry,
          data,
        },
        mockContext
      );

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The target Account already has an associated Identity',
      });

      return expect(assertAuthorizationRequestValid(auth, mockContext)).rejects.toThrow(
        expectedError
      );
    });
  });

  describe('unreachable code', () => {
    it('should throw an error with an any assertion', () => {
      const expectedError = new UnreachableCaseError({ type: 'FAKE_TYPE' } as never);
      return expect(
        assertAuthorizationRequestValid(
          {
            data: { type: 'FAKE_TYPE' },
            isExpired: () => false,
            isOutdated: () => false,
            exists: () => true,
          } as never,
          mockContext
        )
      ).rejects.toThrow(expectedError);
    });
  });
});

describe('Unreachable error case', () => {
  it('should throw error if called via type assertion', () => {
    const message = 'Should never happen' as never;
    const error = new UnreachableCaseError(message);
    expect(error.message).toEqual(`Unreachable case: "${message}"`);
  });
});

describe('createAuthorizationResolver', () => {
  let mockContext: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const filterRecords = (): unknown => [
    { event: { data: [undefined, undefined, undefined, '3', undefined] } },
  ];

  it('should return a function that creates an AuthorizationRequest', () => {
    const authData: Authorization = {
      type: AuthorizationType.RotatePrimaryKey,
    };

    const resolver = createAuthorizationResolver(
      authData,
      entityMockUtils.getIdentityInstance(),
      entityMockUtils.getIdentityInstance(),
      null,
      mockContext
    );
    const authRequest = resolver({
      filterRecords,
    } as unknown as ISubmittableResult);
    expect(authRequest.authId).toEqual(new BigNumber(3));
  });
});

describe('createCreateGroupResolver', () => {
  const agId = new BigNumber(1);
  const assetId = '0x12341234123412341234123412341234';

  let rawAgId: u64;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;

  let mockContext: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();

    rawAgId = dsMockUtils.createMockU64(agId);
    rawAssetId = dsMockUtils.createMockAssetId(assetId);
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return the new CustomPermissionGroup', () => {
    const filterRecords = (): unknown => [{ event: { data: ['someDid', rawAssetId, rawAgId] } }];

    const resolver = createCreateGroupResolver(mockContext);
    const result = resolver({
      filterRecords,
    } as unknown as ISubmittableResult);

    expect(result.id).toEqual(agId);
    expect(result.asset.id).toEqual(hexToUuid(assetId));
  });
});

describe('assertGroupNotExists', () => {
  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
  });

  it('should throw an error if there already exists a group for the asset with exactly the same permissions as the ones passed', async () => {
    const assetId = '12341234-1234-1234-1234-123412341234';

    const transactions = {
      type: PermissionType.Include,
      values: [TxTags.sto.Invest, TxTags.asset.CreateAsset],
    };
    const customId = new BigNumber(1);

    let asset = entityMockUtils.getFungibleAssetInstance({
      assetId,
      permissionsGetGroups: {
        custom: [
          entityMockUtils.getCustomPermissionGroupInstance({
            assetId,
            id: customId,
            getPermissions: {
              transactions,
              transactionGroups: [],
            },
          }),
        ],
        known: [],
      },
    });

    let error;

    try {
      await assertGroupDoesNotExist(asset, transactions);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('There already exists a group with the exact same permissions');
    expect(error.data.groupId).toEqual(customId);

    asset = entityMockUtils.getFungibleAssetInstance({
      assetId,
      permissionsGetGroups: {
        custom: [],
        known: [
          entityMockUtils.getKnownPermissionGroupInstance({
            assetId,
            type: PermissionGroupType.Full,
            getPermissions: {
              transactions: null,
              transactionGroups: [],
            },
          }),
        ],
      },
    });

    error = undefined;

    try {
      await assertGroupDoesNotExist(asset, null);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('There already exists a group with the exact same permissions');
    expect(error.data.groupId).toEqual(PermissionGroupType.Full);

    error = undefined;

    try {
      await assertGroupDoesNotExist(asset, {
        type: PermissionType.Include,
        values: [TxTags.asset.AcceptAssetOwnershipTransfer],
      });
    } catch (err) {
      error = err;
    }

    expect(error).toBeUndefined();
  });
});

describe('getGroupFromPermissions', () => {
  const assetId = '0x12341234123412341234123412341234';

  const transactions = {
    type: PermissionType.Include,
    values: [TxTags.sto.Invest, TxTags.asset.CreateAsset],
  };
  const customId = new BigNumber(1);

  let asset: FungibleAsset;

  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    asset = entityMockUtils.getFungibleAssetInstance({
      assetId,
      permissionsGetGroups: {
        custom: [
          entityMockUtils.getCustomPermissionGroupInstance({
            assetId,
            id: customId,
            getPermissions: {
              transactions,
              transactionGroups: [],
            },
          }),
        ],
        known: [],
      },
    });
  });

  it('should return a Permission Group if there is one with the same permissions', async () => {
    const result = (await getGroupFromPermissions(asset, transactions)) as CustomPermissionGroup;

    expect(result.id).toEqual(customId);
  });

  it('should return undefined if there is no group with the passed permissions', async () => {
    const result = await getGroupFromPermissions(asset, {
      type: PermissionType.Exclude,
      values: [TxTags.authorship.SetUncles],
    });

    expect(result).toBeUndefined();
  });
});

describe('getAssetHolderDid', () => {
  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    entityMockUtils.reset();
    dsMockUtils.reset();
  });

  it('should return did if assetHolderId is an Account string and has an Identity', async () => {
    const context = dsMockUtils.getContextInstance();
    const mockIdentity = entityMockUtils.getIdentityInstance({ did: 'someDid' });
    entityMockUtils.configureMocks({
      accountOptions: {
        getIdentity: mockIdentity,
      },
    });

    const result = await getAssetHolderDid('someAccountAddress', context);
    expect(result).toBe('someDid');
  });

  it('should return undefined if assetHolderId is an Account string and has no Identity', async () => {
    const context = dsMockUtils.getContextInstance();
    entityMockUtils.configureMocks({
      accountOptions: {
        getIdentity: null,
      },
    });

    const result = await getAssetHolderDid('someAccountAddress', context);
    expect(result).toBeUndefined();
  });

  it('should return did if assetHolderId is a Portfolio', async () => {
    const context = dsMockUtils.getContextInstance();
    const portfolio = entityMockUtils.getNumberedPortfolioInstance({
      did: 'portfolioDid',
    });

    const result = await getAssetHolderDid(portfolio, context);
    expect(result).toBe('portfolioDid');
  });
});

describe('addManualFees', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return undefined when fees are not being calculated manually', async () => {
    const context = dsMockUtils.getContextInstance();

    const result = await addManualFees(undefined, [TxTags.asset.CreateAsset], context);

    expect(result).toBeUndefined();
    expect(context.getProtocolFees).not.toHaveBeenCalled();
  });

  it('should add the fees for the passed tags to the accumulated total', async () => {
    const context = dsMockUtils.getContextInstance();

    context.getProtocolFees.mockResolvedValue([
      { tag: TxTags.asset.CreateAsset, fees: new BigNumber(250) },
      { tag: TxTags.asset.Issue, fees: new BigNumber(100) },
    ]);

    const result = await addManualFees(
      new BigNumber(50),
      [TxTags.asset.CreateAsset, TxTags.asset.Issue],
      context
    );

    expect(result).toEqual(new BigNumber(400));
  });
});

describe('canAnswerForHolder', () => {
  const did = 'someDid';
  const address = 'someAddress';
  const actor = { did, address, portfolioPermissions: null };

  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    entityMockUtils.reset();
    dsMockUtils.reset();
  });

  it('should return whether an Account is the acting one', async () => {
    const own = entityMockUtils.getAccountInstance({ address });
    const other = entityMockUtils.getAccountInstance({ address: 'otherAddress' });

    await expect(canAnswerForHolder(own, actor)).resolves.toBe(true);
    await expect(canAnswerForHolder(other, actor)).resolves.toBe(false);
  });

  it.each([true, false])(
    'should follow the custody of a Portfolio when it is %s',
    async isCustodiedBy => {
      const portfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy });

      await expect(canAnswerForHolder(portfolio, actor)).resolves.toBe(isCustodiedBy);
      expect(portfolio.isCustodiedBy).toHaveBeenCalledWith({ identity: did });
    }
  );

  it('should return false for a Portfolio the permissions of the Account leave out', async () => {
    const portfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: true });
    const portfolioPermissions = { type: PermissionType.Include, values: [] };

    await expect(canAnswerForHolder(portfolio, { ...actor, portfolioPermissions })).resolves.toBe(
      false
    );
  });

  it('should return false for a Portfolio that no longer exists', async () => {
    const portfolio = entityMockUtils.getNumberedPortfolioInstance({ exists: false });

    await expect(canAnswerForHolder(portfolio, actor)).resolves.toBe(false);
    expect(portfolio.isCustodiedBy).not.toHaveBeenCalled();
  });
});

describe('getHolderActor', () => {
  it('should be the acting Account, with the DID of the signing Identity', async () => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    const portfolioPermissions = { values: [], type: PermissionType.Include };
    const context = dsMockUtils.getContextInstance({ did: 'someDid' });
    context.getActingAccount.mockResolvedValue(
      entityMockUtils.getAccountInstance({
        address: 'multiSigAddress',
        getPermissions: {
          assets: null,
          transactions: null,
          transactionGroups: [],
          portfolios: portfolioPermissions,
        },
      })
    );

    await expect(getHolderActor(context)).resolves.toEqual({
      did: 'someDid',
      address: 'multiSigAddress',
      portfolioPermissions,
    });

    entityMockUtils.reset();
    dsMockUtils.reset();
  });
});

describe('legToOutgoingHolding', () => {
  it('should keep the NFTs of an NFT leg', () => {
    const nfts = [new BigNumber(1), new BigNumber(2)];

    expect(
      legToOutgoingHolding({ from: 'sender', to: 'receiver', asset: 'someAssetId', nfts })
    ).toEqual({ holder: 'sender', asset: 'someAssetId', nfts });
  });

  it('should give no NFTs for a fungible leg', () => {
    expect(
      legToOutgoingHolding({
        from: 'sender',
        to: 'receiver',
        asset: 'someAssetId',
        amount: new BigNumber(10),
      })
    ).toEqual({ holder: 'sender', asset: 'someAssetId', nfts: undefined });
  });
});

describe('assertHoldersNotFrozen', () => {
  let context: Mocked<Context>;
  let getHolderFreezeStatusSpy: jest.SpyInstance;
  let areNftsFrozenSpy: jest.SpyInstance;

  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    jest
      .spyOn(utilsInternalModule, 'asBaseAsset')
      .mockImplementation(
        (asset): Promise<BaseAsset> =>
          Promise.resolve(
            typeof asset === 'string'
              ? entityMockUtils.getBaseAssetInstance({ assetId: asset })
              : asset
          )
      );
    getHolderFreezeStatusSpy = jest.spyOn(utilsInternalModule, 'getHolderFreezeStatus');
    areNftsFrozenSpy = jest.spyOn(utilsInternalModule, 'areNftsFrozen').mockResolvedValue([]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    entityMockUtils.reset();
    dsMockUtils.reset();
  });

  it('should resolve if no holder is frozen for the Asset it would send', async () => {
    // a partly frozen balance does not stop a holder sending, so only `isFrozen` counts
    getHolderFreezeStatusSpy.mockResolvedValue({ isFrozen: false, frozen: new BigNumber(10) });

    await expect(
      assertHoldersNotFrozen([{ holder: 'someAccount', asset: 'someAssetId' }], context)
    ).resolves.toBeUndefined();
    expect(getHolderFreezeStatusSpy).toHaveBeenCalledWith(
      'someAccount',
      expect.objectContaining({ id: 'someAssetId' }),
      context
    );
  });

  it('should throw, naming each holder frozen for the Asset it would send', async () => {
    const portfolio = entityMockUtils.getDefaultPortfolioInstance({ did: 'someDid' });
    const asset = entityMockUtils.getFungibleAssetInstance({ assetId: 'frozenAssetId' });
    getHolderFreezeStatusSpy.mockImplementation(holder =>
      Promise.resolve({ isFrozen: holder === portfolio, frozen: new BigNumber(0) })
    );

    const error = await assertHoldersNotFrozen(
      [
        { holder: 'someAccount', asset: 'someAssetId' },
        { holder: portfolio, asset },
      ],
      context
    ).catch(err => err);

    expect(error).toBeInstanceOf(PolymeshError);
    expect(error.code).toBe(ErrorCode.UnmetPrerequisite);
    expect(error.message).toBe('A sender is frozen for the Asset it would send');
    expect(error.data).toEqual({
      frozenHolders: [{ holder: portfolio, assetId: 'frozenAssetId' }],
    });
  });

  it('should throw, naming the NFTs that are frozen on their own', async () => {
    const collection = entityMockUtils.getNftCollectionInstance({ assetId: 'someCollection' });
    const [frozenId, otherId] = [new BigNumber(1), new BigNumber(2)];
    getHolderFreezeStatusSpy.mockResolvedValue({ isFrozen: false, frozen: new BigNumber(0) });
    areNftsFrozenSpy.mockImplementation((holder: string, nfts: Nft[]) =>
      Promise.resolve(nfts.map(({ id }) => holder === 'someAccount' && id.eq(frozenId)))
    );
    const sentBy = (holder: string): Parameters<typeof assertHoldersNotFrozen>[0] => [
      // an NFT can be given as its ID
      {
        holder,
        asset: collection,
        nfts: [entityMockUtils.getNftInstance({ id: frozenId, collection }), otherId],
      },
    ];

    const error = await assertHoldersNotFrozen(
      [...sentBy('otherAccount'), ...sentBy('someAccount')],
      context
    ).catch(err => err);

    expect(error).toBeInstanceOf(PolymeshError);
    expect(error.code).toBe(ErrorCode.UnmetPrerequisite);
    expect(error.message).toBe('Some of the NFTs a sender would send are frozen');
    expect(error.data).toEqual({
      frozenNfts: [{ holder: 'someAccount', assetId: 'someCollection', ids: [frozenId] }],
    });
    expect(areNftsFrozenSpy).toHaveBeenCalledWith(
      'someAccount',
      [
        expect.objectContaining({
          id: frozenId,
          collection: expect.objectContaining({ id: 'someCollection' }),
        }),
        expect.objectContaining({ id: otherId }),
      ],
      context
    );

    // the same NFT is not frozen for another holder
    await expect(assertHoldersNotFrozen(sentBy('otherAccount'), context)).resolves.toBeUndefined();
  });
});
