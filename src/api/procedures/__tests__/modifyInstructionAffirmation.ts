import { BTreeSet, u32, u64 } from '@polkadot/types';
import {
  PolymeshPrimitivesIdentityIdPortfolioId,
  PolymeshPrimitivesSettlementAffirmationStatus,
  PolymeshPrimitivesSettlementAssetCount,
} from '@polkadot/types/lookup';
import {
  AffirmationCount,
  ExecuteInstructionInfo,
} from '@polymeshassociation/polymesh-types/polkadot/polymesh';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  isParam,
  modifyInstructionAffirmation,
  prepareModifyInstructionAffirmation,
  prepareStorage,
  Storage,
} from '~/api/procedures/modifyInstructionAffirmation';
import * as procedureUtilsModule from '~/api/procedures/utils';
import { Context, DefaultPortfolio, Instruction, PolymeshError, Procedure } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import {
  createMockAssetCount,
  createMockExecuteInstructionInfo,
  createMockMediatorAffirmationStatus,
} from '~/testUtils/mocks/dataSources';
import { Mocked } from '~/testUtils/types';
import {
  AffirmationStatus,
  ErrorCode,
  Identity,
  InstructionAffirmationOperation,
  InstructionDetails,
  InstructionStatus,
  InstructionType,
  ModifyInstructionAffirmationParams,
  NumberedPortfolio,
  OffChainAffirmationReceipt,
  PermissionType,
  PortfolioId,
  SignerKeyRingType,
  TxTags,
} from '~/types';
import { DUMMY_ACCOUNT_ID } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

jest.mock(
  '~/api/entities/Instruction',
  require('~/testUtils/mocks/entities').mockInstructionModule('~/api/entities/Instruction')
);
jest.mock(
  '~/api/entities/DefaultPortfolio',
  require('~/testUtils/mocks/entities').mockDefaultPortfolioModule(
    '~/api/entities/DefaultPortfolio'
  )
);

describe('modifyInstructionAffirmation procedure', () => {
  const id = new BigNumber(1);
  const rawInstructionId = dsMockUtils.createMockU64(new BigNumber(1));
  const rawPortfolioId = dsMockUtils.createMockPortfolioId({
    did: dsMockUtils.createMockIdentityId('someDid'),
    kind: dsMockUtils.createMockPortfolioKind('Default'),
  });
  const did = 'someDid';
  let signer: Identity;
  let portfolio: DefaultPortfolio;
  let legAmount: BigNumber;
  let rawLegAmount: u32;
  const portfolioId: PortfolioId = { did };
  const latestBlock = new BigNumber(100);
  let mockContext: Mocked<Context>;
  let assetHolderIdsToBtreeSetSpy: jest.SpyInstance;
  let bigNumberToU64Spy: jest.SpyInstance<u64, [BigNumber, Context]>;
  let bigNumberToU32Spy: jest.SpyInstance<u32, [BigNumber, Context]>;
  let assetHolderLikeToAssetHolderIdSpy: jest.SpyInstance;
  let assetHolderIdToMeshAssetHolderSpy: jest.SpyInstance;
  let meshAffirmationStatusToAffirmationStatusSpy: jest.SpyInstance<
    AffirmationStatus,
    [PolymeshPrimitivesSettlementAffirmationStatus]
  >;
  let assetCountToRawSpy: jest.SpyInstance;
  let mediatorAffirmationStatusToStatusSpy: jest.SpyInstance;
  let mockExecuteInfo: ExecuteInstructionInfo;
  let mockAffirmCount: AffirmationCount;
  let mockAssetCount: PolymeshPrimitivesSettlementAssetCount;
  let rawPortfolioIds: BTreeSet<PolymeshPrimitivesIdentityIdPortfolioId>;

  let assertHoldersNotFrozenSpy: jest.SpyInstance;
  let assertInstructionValidSpy: jest.SpyInstance;
  const { assertInstructionValid } = procedureUtilsModule;

  beforeAll(() => {
    dsMockUtils.initMocks({
      contextOptions: {
        latestBlock,
      },
    });
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();

    portfolio = entityMockUtils.getDefaultPortfolioInstance({ did: 'someDid ' });
    legAmount = new BigNumber(2);
    mockExecuteInfo = createMockExecuteInstructionInfo({
      fungibleTokens: dsMockUtils.createMockU32(new BigNumber(3)),
      nonFungibleTokens: dsMockUtils.createMockU32(new BigNumber(0)),
      offChainAssets: dsMockUtils.createMockU32(new BigNumber(1)),
      consumedWeight: dsMockUtils.createMockWeight(),
    });
    mockAffirmCount = dsMockUtils.createMockAffirmationCount();
    mockAssetCount = createMockAssetCount({
      fungible: dsMockUtils.createMockU32(new BigNumber(3)),
      nonFungible: dsMockUtils.createMockU32(new BigNumber(0)),
      offChain: dsMockUtils.createMockU32(new BigNumber(0)),
    });
    bigNumberToU64Spy = jest.spyOn(utilsConversionModule, 'bigNumberToU64');
    bigNumberToU32Spy = jest.spyOn(utilsConversionModule, 'bigNumberToU32');
    assetHolderLikeToAssetHolderIdSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToAssetHolderId'
    );
    assetHolderIdToMeshAssetHolderSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderIdToMeshAssetHolder'
    );
    meshAffirmationStatusToAffirmationStatusSpy = jest.spyOn(
      utilsConversionModule,
      'meshAffirmationStatusToAffirmationStatus'
    );
    assetCountToRawSpy = jest.spyOn(utilsConversionModule, 'assetCountToRaw');

    mediatorAffirmationStatusToStatusSpy = jest.spyOn(
      utilsConversionModule,
      'mediatorAffirmationStatusToStatus'
    );

    assertInstructionValidSpy = jest
      .spyOn(procedureUtilsModule, 'assertInstructionValid')
      .mockImplementation();

    assetHolderIdsToBtreeSetSpy = jest.spyOn(utilsConversionModule, 'assetHolderIdsToBtreeSet');
  });

  beforeEach(() => {
    assertHoldersNotFrozenSpy = jest
      .spyOn(procedureUtilsModule, 'assertHoldersNotFrozen')
      .mockResolvedValue(undefined);
    rawLegAmount = dsMockUtils.createMockU32(new BigNumber(2));
    dsMockUtils.createTxMock('settlement', 'affirmInstructionWithCount');
    dsMockUtils.createTxMock('settlement', 'rejectInstructionWithCount');
    dsMockUtils.createTxMock('settlement', 'affirmInstructionAsMediator');
    dsMockUtils.createTxMock('settlement', 'rejectInstructionAsMediator');
    dsMockUtils.createCallMock('settlementApi', 'getExecuteInstructionInfo', {
      returnValue: dsMockUtils.createMockOption(mockExecuteInfo),
    });
    dsMockUtils.createCallMock('settlementApi', 'getAffirmationCount', {
      returnValue: mockAffirmCount,
    });
    mockContext = dsMockUtils.getContextInstance({ getSigningIdentity: signer });
    bigNumberToU64Spy.mockReturnValue(rawInstructionId);
    bigNumberToU32Spy.mockReturnValue(rawLegAmount);
    assetCountToRawSpy.mockReturnValue(mockAssetCount);
    signer = entityMockUtils.getIdentityInstance({ did });
    when(assetHolderLikeToAssetHolderIdSpy).calledWith(portfolio).mockReturnValue(portfolioId);
    when(assetHolderIdToMeshAssetHolderSpy)
      .calledWith(portfolioId, mockContext)
      .mockReturnValue(rawPortfolioId);
    dsMockUtils.createQueryMock('settlement', 'instructionMediatorsAffirmations', {
      returnValue: dsMockUtils.createMockAffirmationStatus(AffirmationStatus.Unknown),
    });
    dsMockUtils.createQueryMock('settlement', 'affirmsReceived', {
      multi: [],
    });

    rawPortfolioIds = dsMockUtils.createMockBtreeSet([rawPortfolioId, rawPortfolioId]);

    when(assetHolderIdsToBtreeSetSpy)
      .calledWith([rawPortfolioId, rawPortfolioId], mockContext)
      .mockReturnValue(rawPortfolioIds);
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

  describe('the asset holders it is called with, when one is in two legs', () => {
    const inTwoLegs = DUMMY_ACCOUNT_ID;
    const notInvolved = 'accountNotInvolved';

    const prepareFor = (
      assetHolderParams: string[]
    ): ReturnType<typeof prepareModifyInstructionAffirmation> => {
      const holder = entityMockUtils.getAccountInstance({ address: inTwoLegs });
      dsMockUtils.createTxMock('settlement', 'rejectInstructionWithCount');
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, {
        allowedAssetHolders: [holder, holder],
        assetHolderParams,
        senderLegCount: legAmount,
        totalLegCount: legAmount,
        signer,
        offChainLegIndices: [],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      });

      return prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.Reject,
      });
    };

    it('should accept that one by itself', async () => {
      await expect(prepareFor([inTwoLegs])).resolves.toBeDefined();
    });

    it('should refuse it along with one that is not involved', async () => {
      await expect(prepareFor([inTwoLegs, notInvolved])).rejects.toThrow(
        expect.objectContaining({
          code: ErrorCode.UnmetPrerequisite,
          message: 'Some of the asset holders are not a involved in this instruction',
        })
      );
    });
  });

  it('should throw an error if the one or more portfolio params are not a part of the Instruction', () => {
    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [],
      assetHolderParams: ['someDid'],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    return expect(
      prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.Affirm,
      })
    ).rejects.toThrow('Some of the asset holders are not a involved in this instruction');
  });

  it('should throw an error if the signing Identity is not the custodian of any of the involved portfolios', () => {
    const rawAffirmationStatus = dsMockUtils.createMockAffirmationStatus('Affirmed');
    dsMockUtils.createQueryMock('settlement', 'affirmsReceived', {
      multi: [rawAffirmationStatus, rawAffirmationStatus],
    });
    when(meshAffirmationStatusToAffirmationStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue(AffirmationStatus.Affirmed);

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    return expect(
      prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.Affirm,
      })
    ).rejects.toThrow('The signer is not involved in this Instruction');
  });

  it("should throw an error if the operation is Affirm and all of the signing Identity's Portfolios are affirmed", () => {
    const rawAffirmationStatus = dsMockUtils.createMockAffirmationStatus('Affirmed');
    dsMockUtils.createQueryMock('settlement', 'affirmsReceived', {
      multi: [rawAffirmationStatus, rawAffirmationStatus],
    });
    when(meshAffirmationStatusToAffirmationStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue(AffirmationStatus.Affirmed);

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    return expect(
      prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.Affirm,
      })
    ).rejects.toThrow('The Instruction is already affirmed');
  });

  it('should return an affirm instruction transaction spec', async () => {
    const rawAffirmationStatus = dsMockUtils.createMockAffirmationStatus('Pending');
    dsMockUtils.createQueryMock('settlement', 'affirmsReceived', {
      multi: [rawAffirmationStatus, rawAffirmationStatus],
    });
    when(meshAffirmationStatusToAffirmationStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue(AffirmationStatus.Pending);

    // only a leg sent from a holder being affirmed is locked by affirming
    const senderAsset = entityMockUtils.getFungibleAssetInstance({ assetId: 'senderAssetId' });
    const otherHolder = entityMockUtils.getNumberedPortfolioInstance({ did: 'otherDid' });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [
        { holder: portfolio, asset: senderAsset },
        { holder: otherHolder, asset: senderAsset },
      ],
    });

    const transaction = dsMockUtils.createTxMock('settlement', 'affirmInstructionWithCount');

    const result = await prepareModifyInstructionAffirmation.call(proc, {
      id,
      operation: InstructionAffirmationOperation.Affirm,
    });

    expect(result).toEqual({
      transaction,
      feeMultiplier: new BigNumber(2),
      args: [rawInstructionId, rawPortfolioIds, mockAffirmCount],
      resolver: expect.objectContaining({ id }),
    });

    expect(assertHoldersNotFrozenSpy).toHaveBeenCalledWith(
      [{ holder: portfolio, asset: senderAsset }],
      mockContext
    );

    const frozenError = new Error('frozen');
    assertHoldersNotFrozenSpy.mockRejectedValue(frozenError);

    await expect(
      prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.Affirm,
      })
    ).rejects.toThrow(frozenError);
  });

  it('should only affirm the non-affirmed holders when some are already affirmed', async () => {
    const rawAffirmedStatus = dsMockUtils.createMockAffirmationStatus('Affirmed');
    const rawPendingStatus = dsMockUtils.createMockAffirmationStatus('Pending');

    // first holder is already Affirmed, second is still Pending
    dsMockUtils.createQueryMock('settlement', 'affirmsReceived', {
      multi: [rawAffirmedStatus, rawPendingStatus],
    });
    when(meshAffirmationStatusToAffirmationStatusSpy)
      .calledWith(rawAffirmedStatus)
      .mockReturnValue(AffirmationStatus.Affirmed);
    when(meshAffirmationStatusToAffirmationStatusSpy)
      .calledWith(rawPendingStatus)
      .mockReturnValue(AffirmationStatus.Pending);

    // validAssetHolders will only contain rawPortfolioId (index 1, the Pending one)
    const rawSinglePortfolioIds = dsMockUtils.createMockBtreeSet([rawPortfolioId]);
    when(assetHolderIdsToBtreeSetSpy)
      .calledWith([rawPortfolioId], mockContext)
      .mockReturnValue(rawSinglePortfolioIds);

    // the Affirmed holder's leg is already locked, so only the Pending holder's leg is checked
    const affirmedHolder = entityMockUtils.getNumberedPortfolioInstance({ did: 'affirmedDid' });
    when(assetHolderLikeToAssetHolderIdSpy).calledWith(affirmedHolder).mockReturnValue(portfolioId);
    const senderAsset = entityMockUtils.getFungibleAssetInstance({ assetId: 'senderAssetId' });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [affirmedHolder, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [
        { holder: affirmedHolder, asset: senderAsset },
        { holder: portfolio, asset: senderAsset },
      ],
    });

    const transaction = dsMockUtils.createTxMock('settlement', 'affirmInstructionWithCount');

    const result = await prepareModifyInstructionAffirmation.call(proc, {
      id,
      operation: InstructionAffirmationOperation.Affirm,
    });

    expect(result).toEqual({
      transaction,
      feeMultiplier: new BigNumber(2),
      args: [rawInstructionId, rawSinglePortfolioIds, mockAffirmCount],
      resolver: expect.objectContaining({ id }),
    });

    expect(assertHoldersNotFrozenSpy).toHaveBeenCalledWith(
      [{ holder: portfolio, asset: senderAsset }],
      mockContext
    );
  });

  describe('offchain settlement affirmation', () => {
    let receipt: OffChainAffirmationReceipt;
    let transaction: jest.Mock;
    let storage: Storage;
    let offChainAffirmationsQueryMock: jest.Mock;
    let receiptsUsedQueryMock: jest.Mock;

    beforeAll(() => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    });

    beforeEach(() => {
      offChainAffirmationsQueryMock = dsMockUtils.createQueryMock(
        'settlement',
        'offChainAffirmations'
      );

      receiptsUsedQueryMock = dsMockUtils.createQueryMock('settlement', 'receiptsUsed');

      transaction = dsMockUtils.createTxMock('settlement', 'affirmWithReceiptsWithCount');

      storage = {
        allowedAssetHolders: [],
        assetHolderParams: [],
        senderLegCount: new BigNumber(0),
        totalLegCount: legAmount,
        signer,
        offChainLegIndices: [0],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      };
      receipt = {
        legId: new BigNumber(0),
        uid: new BigNumber(1),
        signer: 'allowedSigner',
        signature: {
          type: SignerKeyRingType.Sr25519,
          value: '0xsignature',
        },
        metadata: 'Optional metadata',
        expiresAt: new Date('2030/01/01'),
      };

      offChainAffirmationsQueryMock.mockResolvedValue(
        dsMockUtils.createMockAffirmationStatus('Pending')
      );

      receiptsUsedQueryMock.mockResolvedValue(dsMockUtils.createMockBool(false));
    });

    it('should throw an error if receipts contains duplicate uid/legId', async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, { ...storage, offChainLegIndices: [0, 1] });

      await expect(
        prepareModifyInstructionAffirmation.call(proc, {
          id,
          operation: InstructionAffirmationOperation.Affirm,
          receipts: [
            receipt,
            {
              ...receipt,
              legId: new BigNumber(1),
            },
          ],
        })
      ).rejects.toThrow(
        'Incorrect receipt details. Note, each leg in the receipt should be mapped to unique uid'
      );

      await expect(
        prepareModifyInstructionAffirmation.call(proc, {
          id,
          operation: InstructionAffirmationOperation.Affirm,
          receipts: [
            receipt,
            {
              ...receipt,
              uid: new BigNumber(2),
            },
          ],
        })
      ).rejects.toThrow(
        'Incorrect receipt details. Note, each leg in the receipt should be mapped to unique uid'
      );
    });

    it('should throw an error if receipts contains invalid offchain legId', async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, storage);

      await expect(
        prepareModifyInstructionAffirmation.call(proc, {
          id,
          operation: InstructionAffirmationOperation.Affirm,
          receipts: [
            receipt,
            {
              ...receipt,
              legId: new BigNumber(1),
            },
          ],
        })
      ).rejects.toThrow(
        'Incorrect receipt details. Note, each leg in the receipt should be mapped to unique uid'
      );
    });

    it('should throw an error if signer is not an allowed signer', async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, storage);

      await expect(
        prepareModifyInstructionAffirmation.call(proc, {
          id,
          operation: InstructionAffirmationOperation.Affirm,
          receipts: [
            {
              ...receipt,
              signer: 'notAllowedSigner',
            },
          ],
        })
      ).rejects.toThrow('Some signers are not allowed to sign the receipt for this Instruction');

      entityMockUtils.configureMocks({
        instructionOptions: {
          detailsFromChain: {},
        },
      });
      await expect(
        prepareModifyInstructionAffirmation.call(proc, {
          id,
          operation: InstructionAffirmationOperation.Affirm,
          receipts: [
            {
              ...receipt,
              signer: 'notAllowedSigner',
            },
          ],
        })
      ).rejects.toThrow('Some signers are not allowed to sign the receipt for this Instruction');
    });

    it('should throw an error if offchain leg is already affirmed', async () => {
      const rawAffirmStatus = dsMockUtils.createMockAffirmationStatus('Affirmed');

      offChainAffirmationsQueryMock.mockResolvedValue(
        dsMockUtils.createMockAffirmationStatus('Affirmed')
      );

      when(meshAffirmationStatusToAffirmationStatusSpy)
        .calledWith(rawAffirmStatus)
        .mockReturnValue(AffirmationStatus.Affirmed);

      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, storage);

      await expect(
        prepareModifyInstructionAffirmation.call(proc, {
          id,
          operation: InstructionAffirmationOperation.Affirm,
          receipts: [receipt],
        })
      ).rejects.toThrow('Some of the legs have already been affirmed');
    });

    it('should throw an error if receipt is already used by the signer', async () => {
      receiptsUsedQueryMock.mockResolvedValue(dsMockUtils.createMockBool(true));

      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, storage);

      await expect(
        prepareModifyInstructionAffirmation.call(proc, {
          id,
          operation: InstructionAffirmationOperation.Affirm,
          receipts: [receipt],
        })
      ).rejects.toThrow('Some of the receipts have already been used by the receipts signers');
    });

    it('should return an affirm instruction with receipts transaction spec', async () => {
      const receiptDetailsToMeshReceiptDetailsSpy: jest.SpyInstance = jest.spyOn(
        utilsConversionModule,
        'receiptDetailsToMeshReceiptDetails'
      );
      receiptDetailsToMeshReceiptDetailsSpy.mockReturnValue([]);

      const emptySet = dsMockUtils.createMockBtreeSet([]);
      when(assetHolderIdsToBtreeSetSpy).calledWith([], mockContext).mockReturnValue(emptySet);

      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, storage);

      const result = await prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.Affirm,
        receipts: [receipt],
      });

      expect(result).toEqual({
        transaction,
        args: [rawInstructionId, [], emptySet, mockAffirmCount],
        resolver: expect.objectContaining({ id }),
      });
    });
  });

  it('should throw an error if affirmed by a mediator without a pending affirmation', () => {
    const rawAffirmationStatus = dsMockUtils.createMockAffirmationStatus('Unknown');
    dsMockUtils.createQueryMock('settlement', 'instructionMediatorsAffirmations', {
      returnValue: rawAffirmationStatus,
    });
    when(mediatorAffirmationStatusToStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue({ status: AffirmationStatus.Unknown });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The signer is not a mediator',
    });

    return expect(
      prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.AffirmAsMediator,
      })
    ).rejects.toThrow(expectedError);
  });

  it('should throw an error if expiry is set at a point in the future', () => {
    const rawAffirmationStatus = dsMockUtils.createMockAffirmationStatus('Pending');
    dsMockUtils.createQueryMock('settlement', 'instructionMediatorsAffirmations', {
      returnValue: rawAffirmationStatus,
    });
    when(mediatorAffirmationStatusToStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue({ status: AffirmationStatus.Pending });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The expiry must be in the future',
    });

    return expect(
      prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.AffirmAsMediator,
        expiry: new Date(1),
      })
    ).rejects.toThrow(expectedError);
  });

  it('should return an affirm as mediator instruction transaction spec', async () => {
    const transaction = dsMockUtils.createTxMock('settlement', 'affirmInstructionAsMediator');

    const rawAffirmationStatus = dsMockUtils.createMockAffirmationStatus('Pending');
    dsMockUtils.createQueryMock('settlement', 'instructionMediatorsAffirmations', {
      returnValue: rawAffirmationStatus,
    });

    when(mediatorAffirmationStatusToStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue({ status: AffirmationStatus.Pending });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    const result = await prepareModifyInstructionAffirmation.call(proc, {
      id,
      operation: InstructionAffirmationOperation.AffirmAsMediator,
    });

    expect(result).toEqual({
      transaction,
      args: [rawInstructionId, null],
      resolver: expect.objectContaining({ id }),
    });
  });

  it('should throw an error if operation is Reject and the current status of the instruction is LockedForExecution', async () => {
    const lockedAt = new Date();
    const unlocksAt = new Date(lockedAt.getTime() + 84400000);

    entityMockUtils.configureMocks({
      instructionOptions: {
        getLockedInfo: {
          isLocked: true,
          lockedAt,
          expiry: new BigNumber(84400000),
          unlocksAt,
        },
      },
    });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    await expect(
      prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.Reject,
      })
    ).rejects.toThrow('The instruction is locked for execution');
  });

  it('should return a reject instruction transaction spec', async () => {
    const rawAffirmationStatus = dsMockUtils.createMockAffirmationStatus('Pending');
    dsMockUtils.createQueryMock('settlement', 'affirmsReceived', {
      multi: [rawAffirmationStatus, rawAffirmationStatus],
    });
    when(meshAffirmationStatusToAffirmationStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue(AffirmationStatus.Pending);
    const transaction = dsMockUtils.createTxMock('settlement', 'rejectInstructionWithCount');

    const isCustodiedBySpy = jest
      .fn()
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false)
      .mockReturnValue(false);

    entityMockUtils.configureMocks({
      defaultPortfolioOptions: {
        isCustodiedBy: isCustodiedBySpy,
      },
    });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    const result = await prepareModifyInstructionAffirmation.call(proc, {
      id,
      operation: InstructionAffirmationOperation.Reject,
    });

    expect(result).toEqual({
      transaction,
      feeMultiplier: new BigNumber(2),
      args: [rawInstructionId, rawPortfolioId, mockAssetCount],
      resolver: expect.objectContaining({ id }),
    });
  });

  it('should throw an error if a non involved identity attempts to reject the transaction', () => {
    const rawAffirmationStatus = createMockMediatorAffirmationStatus(AffirmationStatus.Unknown);
    dsMockUtils.createQueryMock('settlement', 'instructionMediatorsAffirmations', {
      returnValue: rawAffirmationStatus,
    });
    when(mediatorAffirmationStatusToStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue({ status: AffirmationStatus.Unknown });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer: entityMockUtils.getIdentityInstance({ did: 'someOtherDid' }),
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The signer is not a mediator for the instruction',
    });

    return expect(
      prepareModifyInstructionAffirmation.call(proc, {
        id,
        operation: InstructionAffirmationOperation.RejectAsMediator,
      })
    ).rejects.toThrow(expectedError);
  });

  it('should return a reject as mediator instruction transaction spec', async () => {
    const rawAffirmationStatus = createMockMediatorAffirmationStatus(AffirmationStatus.Pending);
    dsMockUtils.createQueryMock('settlement', 'instructionMediatorsAffirmations', {
      returnValue: rawAffirmationStatus,
    });
    const transaction = dsMockUtils.createTxMock('settlement', 'rejectInstructionAsMediator');
    when(mediatorAffirmationStatusToStatusSpy)
      .calledWith(rawAffirmationStatus)
      .mockReturnValue({ status: AffirmationStatus.Pending });

    const proc = procedureMockUtils.getInstance<
      ModifyInstructionAffirmationParams,
      Instruction,
      Storage
    >(mockContext, {
      allowedAssetHolders: [portfolio, portfolio],
      assetHolderParams: [],
      senderLegCount: legAmount,
      totalLegCount: legAmount,
      signer,
      offChainLegIndices: [],
      instructionInfo: mockExecuteInfo,
      senderLegs: [],
    });

    const result = await prepareModifyInstructionAffirmation.call(proc, {
      id,
      operation: InstructionAffirmationOperation.RejectAsMediator,
    });

    expect(result).toEqual({
      transaction,
      args: [rawInstructionId, mockAssetCount],
      resolver: expect.objectContaining({ id }),
    });
  });

  describe('answering a SettleOnBlock Instruction once its end block is reached', () => {
    const endBlock = latestBlock;

    const prepare = (
      operation: InstructionAffirmationOperation,
      status: InstructionStatus
    ): ReturnType<typeof prepareModifyInstructionAffirmation> => {
      assertInstructionValidSpy.mockImplementationOnce(assertInstructionValid);
      entityMockUtils.configureMocks({
        instructionOptions: {
          detailsFromChain: {
            status,
            type: InstructionType.SettleOnBlock,
            endBlock,
          } as InstructionDetails,
          getLockedInfo: { isLocked: false, lockedAt: null, unlocksAt: null, expiry: null },
        },
      });
      const rawAffirmationStatus = dsMockUtils.createMockAffirmationStatus('Pending');
      dsMockUtils.createQueryMock('settlement', 'instructionMediatorsAffirmations', {
        returnValue: rawAffirmationStatus,
      });
      when(mediatorAffirmationStatusToStatusSpy)
        .calledWith(rawAffirmationStatus)
        .mockReturnValue({ status: AffirmationStatus.Pending });

      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, {
        allowedAssetHolders: [portfolio],
        assetHolderParams: [],
        senderLegCount: legAmount,
        totalLegCount: legAmount,
        signer,
        offChainLegIndices: [],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      });

      return prepareModifyInstructionAffirmation.call(proc, { id, operation });
    };

    it.each([InstructionStatus.Pending, InstructionStatus.Failed])(
      'should let a party reject a %s one',
      async status => {
        const transaction = dsMockUtils.createTxMock('settlement', 'rejectInstructionWithCount');

        const result = await prepare(InstructionAffirmationOperation.Reject, status);

        expect(result).toEqual(
          expect.objectContaining({
            transaction,
            args: [rawInstructionId, rawPortfolioId, mockAssetCount],
          })
        );
      }
    );

    it.each([InstructionStatus.Pending, InstructionStatus.Failed])(
      'should let a mediator reject a %s one',
      async status => {
        const transaction = dsMockUtils.createTxMock('settlement', 'rejectInstructionAsMediator');

        const result = await prepare(InstructionAffirmationOperation.RejectAsMediator, status);

        expect(result).toEqual(
          expect.objectContaining({ transaction, args: [rawInstructionId, mockAssetCount] })
        );
      }
    );

    it.each([
      InstructionAffirmationOperation.Affirm,
      InstructionAffirmationOperation.AffirmAsMediator,
    ])('should refuse to %s', operation =>
      expect(prepare(operation, InstructionStatus.Failed)).rejects.toThrow(
        'The Instruction cannot be modified; it has already reached its end block'
      )
    );

    it.each(
      Object.values(InstructionAffirmationOperation).flatMap(operation => [
        { operation, status: InstructionStatus.Success },
        { operation, status: InstructionStatus.Rejected },
      ])
    )('should refuse to $operation one in $status status', ({ operation, status }) =>
      expect(prepare(operation, status)).rejects.toThrow(
        'The Instruction has already been executed'
      )
    );
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      const args = {
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Affirm,
      };
      const from = entityMockUtils.getNumberedPortfolioInstance();
      const to = entityMockUtils.getDefaultPortfolioInstance();

      let proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, {
        allowedAssetHolders: [from, to],
        assetHolderParams: [],
        senderLegCount: legAmount,
        totalLegCount: legAmount,
        signer,
        offChainLegIndices: [],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      });
      let boundFunc = getAuthorization.bind(proc);

      let result = boundFunc(args);

      expect(result).toEqual({
        permissions: {
          assets: [],
          portfolios: [from, to],
          transactions: [TxTags.settlement.AffirmInstructionWithCount],
        },
      });

      proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, {
        allowedAssetHolders: [],
        assetHolderParams: [],
        senderLegCount: legAmount,
        totalLegCount: legAmount,
        signer,
        offChainLegIndices: [2],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      });

      boundFunc = getAuthorization.bind(proc);

      result = boundFunc({
        ...args,
        operation: InstructionAffirmationOperation.Affirm,
        receipts: ['receipts' as unknown as OffChainAffirmationReceipt],
      });

      expect(result).toEqual({
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.settlement.AffirmWithReceiptsWithCount],
        },
      });

      proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext, {
        allowedAssetHolders: [],
        assetHolderParams: [],
        senderLegCount: legAmount,
        totalLegCount: legAmount,
        signer,
        offChainLegIndices: [],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      });

      boundFunc = getAuthorization.bind(proc);

      result = boundFunc({ ...args, operation: InstructionAffirmationOperation.Reject });

      expect(result).toEqual({
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.settlement.RejectInstructionWithCount],
        },
      });

      result = boundFunc({
        ...args,
        operation: InstructionAffirmationOperation.AffirmAsMediator,
      });

      expect(result).toEqual({
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.settlement.AffirmInstructionAsMediator],
        },
      });

      result = boundFunc({
        ...args,
        operation: InstructionAffirmationOperation.RejectAsMediator,
      });

      expect(result).toEqual({
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.settlement.RejectInstructionAsMediator],
        },
      });
    });
  });

  describe('prepareStorage', () => {
    const fromDid = 'fromDid';
    const toDid = 'toDid';

    let from1 = entityMockUtils.getDefaultPortfolioInstance({
      did: fromDid,
      isCustodiedBy: true,
      exists: true,
    });
    const from2 = entityMockUtils.getNumberedPortfolioInstance({
      did: 'someOtherDid',
      id: new BigNumber(1),
      exists: false,
    });
    let to1 = entityMockUtils.getDefaultPortfolioInstance({
      did: toDid,
      isCustodiedBy: true,
      exists: true,
    });
    const to2 = entityMockUtils.getNumberedPortfolioInstance({
      did: 'someDid',
      id: new BigNumber(1),
      exists: false,
    });
    const sender = entityMockUtils.getIdentityInstance({ did: 'offChainSenderDid' });
    const receiver = entityMockUtils.getIdentityInstance({ did: 'offChainReceiverDid' });
    const offChainAsset = 'OFFCHAIN_ASSET';
    const amount = new BigNumber(1);
    const asset = entityMockUtils.getFungibleAssetInstance({ assetId: 'SOME_ASSET' });

    it('should return the portfolios for which to modify affirmation status', async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext);

      const boundFunc = prepareStorage.bind(proc);
      entityMockUtils.configureMocks({
        instructionOptions: {
          getLegsFromChain: {
            data: [
              { from: from1, to: to1, amount, asset },
              { from: from2, to: to2, amount, asset },
              { from: sender, to: receiver, offChainAmount: amount, asset: offChainAsset },
            ],
            next: null,
          },
        },
      });

      let result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Affirm,
      });

      expect(result).toEqual({
        allowedAssetHolders: [
          expect.objectContaining({ owner: expect.objectContaining({ did: fromDid }) }),
          expect.objectContaining({ owner: expect.objectContaining({ did: toDid }) }),
        ],
        assetHolderParams: [],
        senderLegCount: new BigNumber(1),
        totalLegCount: new BigNumber(3),
        signer: expect.objectContaining({ did: signer.did }),
        offChainLegIndices: [2],
        instructionInfo: mockExecuteInfo,
        senderLegs: [{ holder: from1, asset }],
      });

      result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Affirm,
        holders: [fromDid],
      });

      expect(result).toEqual({
        allowedAssetHolders: [],
        assetHolderParams: [fromDid],
        senderLegCount: new BigNumber(0),
        totalLegCount: new BigNumber(3),
        signer: expect.objectContaining({ did: signer.did }),
        offChainLegIndices: [2],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      });

      result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Reject,
        assetHolder: fromDid,
      });

      expect(result).toEqual({
        allowedAssetHolders: [],
        assetHolderParams: [fromDid],
        senderLegCount: new BigNumber(0),
        totalLegCount: new BigNumber(3),
        signer: expect.objectContaining({ did: signer.did }),
        offChainLegIndices: [2],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      });

      result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Reject,
      });

      expect(result.assetHolderParams).toEqual([]);
    });

    it('should return the portfolios for which to modify affirmation status when there is no sender legs', async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext);

      const boundFunc = prepareStorage.bind(proc);
      from1 = entityMockUtils.getDefaultPortfolioInstance({ did: fromDid, isCustodiedBy: false });
      to1 = entityMockUtils.getDefaultPortfolioInstance({ did: toDid, isCustodiedBy: false });

      entityMockUtils.configureMocks({
        instructionOptions: {
          getLegsFromChain: { data: [{ from: from1, to: to1, amount, asset }], next: null },
        },
      });

      const result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Affirm,
      });

      expect(result).toEqual({
        allowedAssetHolders: [],
        assetHolderParams: [],
        senderLegCount: new BigNumber(0),
        totalLegCount: new BigNumber(1),
        signer: expect.objectContaining({ did: signer.did }),
        offChainLegIndices: [],
        instructionInfo: mockExecuteInfo,
        senderLegs: [],
      });
    });

    it('should handle Account as asset holder in checkCustody, and include it if address matches signer address', async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext);

      const boundFunc = prepareStorage.bind(proc);
      const myAccount = entityMockUtils.getAccountInstance({
        address: 'signerAddress',
        exists: true,
      });
      const otherAccount = entityMockUtils.getAccountInstance({
        address: 'otherAddress',
        exists: true,
      });

      mockContext.getSigningAccount().address = 'signerAddress';

      entityMockUtils.configureMocks({
        instructionOptions: {
          getLegsFromChain: {
            data: [{ from: myAccount, to: otherAccount, amount, asset }],
            next: null,
          },
        },
      });

      const result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Affirm,
      });

      expect(result.allowedAssetHolders).toEqual([myAccount]);
      expect(result.senderLegCount).toEqual(new BigNumber(1));
      expect(result.senderLegs).toEqual([{ holder: myAccount, asset }]);
    });

    it("should answer for the MultiSig's Account, and not the signer's own, for a MultiSig signer", async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext);

      const boundFunc = prepareStorage.bind(proc);
      const multiSigAccount = entityMockUtils.getAccountInstance({ address: 'multiSigAddress' });
      const signerAccount = entityMockUtils.getAccountInstance({ address: 'signerAddress' });

      mockContext.getSigningAccount().address = 'signerAddress';
      mockContext.getActingAccount.mockResolvedValue(multiSigAccount);

      entityMockUtils.configureMocks({
        instructionOptions: {
          getLegsFromChain: {
            data: [{ from: multiSigAccount, to: signerAccount, amount, asset }],
            next: null,
          },
        },
      });

      const result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Affirm,
      });

      expect(result.allowedAssetHolders).toEqual([multiSigAccount]);
      expect(result.senderLegCount).toEqual(new BigNumber(1));
      expect(result.senderLegs).toEqual([{ holder: multiSigAccount, asset }]);
    });

    it("should leave out a Portfolio the MultiSig has no permission over, whatever the signer's", async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext);

      const boundFunc = prepareStorage.bind(proc);

      mockContext.getActingAccount.mockResolvedValue(
        entityMockUtils.getAccountInstance({
          address: 'multiSigAddress',
          getPermissions: {
            assets: null,
            transactions: null,
            transactionGroups: [],
            portfolios: { type: PermissionType.Include, values: [] },
          },
        })
      );

      from1 = entityMockUtils.getDefaultPortfolioInstance({ did: fromDid, isCustodiedBy: true });
      to1 = entityMockUtils.getDefaultPortfolioInstance({ did: toDid, isCustodiedBy: false });

      entityMockUtils.configureMocks({
        instructionOptions: {
          getLegsFromChain: { data: [{ from: from1, to: to1, amount, asset }], next: null },
        },
      });

      const result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Affirm,
      });

      expect(result.allowedAssetHolders).toEqual([]);
    });

    it('should include an NFT leg the signer sends, since locking an NFT checks the freeze', async () => {
      const proc = procedureMockUtils.getInstance<
        ModifyInstructionAffirmationParams,
        Instruction,
        Storage
      >(mockContext);

      const boundFunc = prepareStorage.bind(proc);
      const myAccount = entityMockUtils.getAccountInstance({
        address: 'signerAddress',
        exists: true,
      });
      const otherAccount = entityMockUtils.getAccountInstance({
        address: 'otherAddress',
        exists: true,
      });
      const collection = entityMockUtils.getNftCollectionInstance({ assetId: 'SOME_COLLECTION' });
      const nft = entityMockUtils.getNftInstance({
        assetId: 'SOME_COLLECTION',
        id: new BigNumber(1),
      });

      mockContext.getSigningAccount().address = 'signerAddress';

      entityMockUtils.configureMocks({
        instructionOptions: {
          getLegsFromChain: {
            data: [
              { from: myAccount, to: otherAccount, nfts: [nft], asset: collection },
              // sent to the signer, so affirming it locks nothing of the signer's
              { from: otherAccount, to: myAccount, nfts: [nft], asset: collection },
            ],
            next: null,
          },
        },
      });

      const result = await boundFunc({
        id: new BigNumber(1),
        operation: InstructionAffirmationOperation.Affirm,
      });

      expect(result.senderLegs).toEqual([{ holder: myAccount, asset: collection, nfts: [nft] }]);
    });
  });
});

describe('isParam', () => {
  let defaultPortfolio: DefaultPortfolio;
  let numberedPortfolio: NumberedPortfolio;
  let assetHolderLikeToAssetHolderIdSpy: jest.SpyInstance;

  beforeAll(() => {
    assetHolderLikeToAssetHolderIdSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToAssetHolderId'
    );
  });

  beforeEach(() => {
    defaultPortfolio = entityMockUtils.getDefaultPortfolioInstance({ did: 'someDid' });
    numberedPortfolio = entityMockUtils.getNumberedPortfolioInstance({
      did: 'someDid',
      id: new BigNumber(1),
    });
    when(assetHolderLikeToAssetHolderIdSpy)
      .calledWith(defaultPortfolio)
      .mockReturnValue({ did: 'someDid' });
    when(assetHolderLikeToAssetHolderIdSpy)
      .calledWith(numberedPortfolio)
      .mockReturnValue({ did: 'someDid', number: new BigNumber(1) });
  });

  it('should return true when there are no portfolio parameters', () => {
    const result = isParam(defaultPortfolio, []);
    expect(result).toBe(true);
  });

  it('should return true when portfolio matches a parameter exactly', () => {
    const portfolioParams = [{ did: 'someDid' }];
    const result = isParam(defaultPortfolio, portfolioParams);
    expect(result).toBe(true);

    const numberedParams = [{ did: 'someDid', number: new BigNumber(1) }];
    const numberedResult = isParam(numberedPortfolio, numberedParams);
    expect(numberedResult).toBe(true);
  });

  it('should return false when portfolio does not match any parameters', () => {
    const portfolioParams = [{ did: 'otherDid' }];
    const result = isParam(defaultPortfolio, portfolioParams);
    expect(result).toBe(false);

    const numberedParams = [{ did: 'someDid', number: new BigNumber(2) }];
    const numberedResult = isParam(numberedPortfolio, numberedParams);
    expect(numberedResult).toBe(false);
  });

  it('should handle default portfolios correctly (number is null/0)', () => {
    const portfolioParams = [{ did: 'someDid', number: new BigNumber(0) }];
    const result = isParam(defaultPortfolio, portfolioParams);
    expect(result).toBe(true);

    const zeroNumberParams = [{ did: 'someDid', number: new BigNumber(0) }];
    const zeroNumberResult = isParam(defaultPortfolio, zeroNumberParams);
    expect(zeroNumberResult).toBe(true);
  });

  it('should handle numbered portfolios correctly', () => {
    const portfolioParams = [
      { did: 'someDid', number: new BigNumber(1) },
      { did: 'otherDid', number: new BigNumber(2) },
    ];
    const result = isParam(numberedPortfolio, portfolioParams);
    expect(result).toBe(true);

    const nonMatchingParams = [
      { did: 'someDid', number: new BigNumber(2) },
      { did: 'otherDid', number: new BigNumber(1) },
    ];
    const nonMatchingResult = isParam(numberedPortfolio, nonMatchingParams);
    expect(nonMatchingResult).toBe(false);
  });

  it('should return true when both are string and equal, or false when one is string and the other is not', () => {
    const account = entityMockUtils.getAccountInstance({ address: 'someAddress' });
    when(assetHolderLikeToAssetHolderIdSpy).calledWith(account).mockReturnValue('someAddress');

    const resultEqual = isParam(account, ['someAddress']);
    expect(resultEqual).toBe(true);

    const resultNotEqual = isParam(account, ['otherAddress']);
    expect(resultNotEqual).toBe(false);

    const resultMixed = isParam(account, [{ did: 'someDid' }]);
    expect(resultMixed).toBe(false);
  });
});

describe('modifyInstructionAffirmation', () => {
  it('should be instance of Procedure', () => {
    expect(modifyInstructionAffirmation()).toBeInstanceOf(Procedure);
  });
});
