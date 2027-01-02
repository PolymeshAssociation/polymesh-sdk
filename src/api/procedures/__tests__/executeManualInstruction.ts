import { u32, u64 } from '@polkadot/types';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  executeManualInstruction,
  getAuthorization,
  Params,
  prepareExecuteManualInstruction,
  prepareStorage,
  Storage,
} from '~/api/procedures/executeManualInstruction';
import * as procedureUtilsModule from '~/api/procedures/utils';
import {
  Account,
  Context,
  DefaultPortfolio,
  Instruction,
  PolymeshError,
  Procedure,
  Venue,
} from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import {
  AffirmationStatus,
  ErrorCode,
  InstructionAffirmationOperation,
  InstructionDetails,
  InstructionStatus,
  InstructionType,
  Leg,
  PermissionType,
  PortfolioId,
  TxTags,
} from '~/types';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Instruction',
  require('~/testUtils/mocks/entities').mockInstructionModule('~/api/entities/Instruction')
);
jest.mock(
  '~/api/entities/Venue',
  require('~/testUtils/mocks/entities').mockVenueModule('~/api/entities/Venue')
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
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

describe('executeManualInstruction procedure', () => {
  const id = new BigNumber(1);
  const rawInstructionId = dsMockUtils.createMockU64(id);
  const rawPortfolioHolderId = dsMockUtils.createMockAssetHolder({
    Portfolio: dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId('someDid'),
      kind: dsMockUtils.createMockPortfolioKind('Default'),
    }),
  });
  const fungibleTokens = dsMockUtils.createMockU32(new BigNumber(1));
  const nonFungibleTokens = dsMockUtils.createMockU32(new BigNumber(2));
  const offChainAssets = dsMockUtils.createMockU32(new BigNumber(3));
  const consumedWeight = dsMockUtils.createMockWeight({
    refTime: dsMockUtils.createMockCompact(dsMockUtils.createMockU64(new BigNumber(0))),
    proofSize: dsMockUtils.createMockCompact(
      dsMockUtils.createMockU64(new BigNumber('9455603734'))
    ),
  });

  const did = 'someDid';
  let portfolio: DefaultPortfolio;
  let legAmount: BigNumber;
  let rawLegAmount: u32;
  const portfolioId: PortfolioId = { did };
  const latestBlock = new BigNumber(100);
  let mockContext: Mocked<Context>;
  let bigNumberToU64Spy: jest.SpyInstance<u64, [BigNumber, Context]>;
  let bigNumberToU32Spy: jest.SpyInstance<u32, [BigNumber, Context]>;
  let assetHolderLikeToAssetHolderIdSpy: jest.SpyInstance;
  let assetHolderIdToMeshAssetHolderSpy: jest.SpyInstance;
  let instructionDetails: InstructionDetails;

  let assertHoldersNotFrozenSpy: jest.SpyInstance;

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

    jest
      .spyOn(procedureUtilsModule, 'assertInstructionValidForManualExecution')
      .mockImplementation();
  });

  beforeEach(() => {
    assertHoldersNotFrozenSpy = jest
      .spyOn(procedureUtilsModule, 'assertHoldersNotFrozen')
      .mockResolvedValue(undefined);
    rawLegAmount = dsMockUtils.createMockU32(legAmount);
    dsMockUtils.createTxMock('settlement', 'executeManualInstruction');
    mockContext = dsMockUtils.getContextInstance();
    when(bigNumberToU64Spy).calledWith(id, mockContext).mockReturnValue(rawInstructionId);
    when(bigNumberToU32Spy).calledWith(legAmount, mockContext).mockReturnValue(rawLegAmount);
    when(assetHolderLikeToAssetHolderIdSpy).calledWith(portfolio).mockReturnValue(portfolioId);
    when(assetHolderIdToMeshAssetHolderSpy)
      .calledWith(portfolioId, mockContext)
      .mockReturnValue(rawPortfolioHolderId);
    instructionDetails = {
      status: InstructionStatus.Pending,
      createdAt: new Date('2022/01/01'),
      tradeDate: null,
      valueDate: null,
      venue: new Venue({ id: new BigNumber(1) }, mockContext),
      memo: null,
      type: InstructionType.SettleManual,
      endAfterBlock: new BigNumber(1000),
    };

    dsMockUtils.createCallMock('settlementApi', 'getExecuteInstructionInfo', {
      returnValue: dsMockUtils.createMockOption(
        dsMockUtils.createMockExecuteInstructionInfo({
          fungibleTokens,
          nonFungibleTokens,
          offChainAssets,
          consumedWeight,
        })
      ),
    });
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

  it('should throw an error if the signer needs a holder and can answer for none', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
      needsHolder: true,
      callerHolder: undefined,
      instructionDetails,
      signerDid: 'someOtherDid',
      mediatorDids: [],
      senders: [],
    });

    await expect(
      prepareExecuteManualInstruction.call(proc, {
        id,
        skipAffirmationCheck: false,
      })
    ).rejects.toThrow('The signer is not involved in this Instruction');
  });

  it('should throw an error if a locked instruction is executed by an Identity that is not a mediator', () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
      needsHolder: true,
      callerHolder: portfolio,
      instructionDetails: {
        ...instructionDetails,
        status: InstructionStatus.LockedForExecution,
        type: InstructionType.SettleAfterLock,
      } as InstructionDetails,
      signerDid: did,
      mediatorDids: ['someOtherDid'],
      senders: [],
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Only a mediator can execute a locked Instruction',
    });

    return expect(
      prepareExecuteManualInstruction.call(proc, {
        id,
        skipAffirmationCheck: false,
      })
    ).rejects.toThrow(expectedError);
  });

  it('should throw an error if the lock of a locked instruction has lapsed', () => {
    const unlocksAt = new Date('2022/01/02');
    entityMockUtils.configureMocks({
      instructionOptions: {
        getLockedInfo: {
          isLocked: true,
          lockedAt: new Date('2022/01/01'),
          expiry: new BigNumber(24 * 60 * 60 * 1000),
          unlocksAt,
        },
      },
    });

    const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
      needsHolder: false,
      callerHolder: undefined,
      instructionDetails: {
        ...instructionDetails,
        status: InstructionStatus.LockedForExecution,
        type: InstructionType.SettleAfterLock,
      } as InstructionDetails,
      signerDid: did,
      mediatorDids: [did],
      senders: [],
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The period in which the locked Instruction could be executed has ended',
      data: { unlocksAt },
    });

    return expect(
      prepareExecuteManualInstruction.call(proc, { id, skipAffirmationCheck: false })
    ).rejects.toThrow(expectedError);
  });

  it('should return an execute manual instruction transaction spec for a locked instruction executed by a mediator', async () => {
    const transaction = dsMockUtils.createTxMock('settlement', 'executeManualInstruction');

    dsMockUtils.createQueryMock('settlement', 'instructionAffirmsPending', {
      returnValue: dsMockUtils.createMockU64(new BigNumber(0)),
    });

    const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
      needsHolder: false,
      callerHolder: undefined,
      instructionDetails: {
        ...instructionDetails,
        status: InstructionStatus.LockedForExecution,
        type: InstructionType.SettleAfterLock,
      } as InstructionDetails,
      signerDid: did,
      mediatorDids: [did],
      senders: [],
    });

    const result = await prepareExecuteManualInstruction.call(proc, {
      id,
      skipAffirmationCheck: false,
    });

    expect(result).toEqual({
      transaction,
      args: [
        rawInstructionId,
        null,
        fungibleTokens,
        nonFungibleTokens,
        offChainAssets,
        consumedWeight,
      ],
      resolver: expect.objectContaining({ id }),
    });
  });

  it('should throw an error if there are some pending affirmations', () => {
    dsMockUtils.createQueryMock('settlement', 'instructionAffirmsPending', {
      returnValue: dsMockUtils.createMockU64(new BigNumber(1)),
    });

    const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
      needsHolder: true,
      callerHolder: portfolio,
      instructionDetails,
      signerDid: did,
      mediatorDids: [],
      senders: [],
    });

    return expect(
      prepareExecuteManualInstruction.call(proc, {
        id,
        skipAffirmationCheck: false,
      })
    ).rejects.toThrow('Instruction needs to be affirmed by all parties before it can be executed');
  });

  it('should not throw an error if there are some pending affirmations but skipAffirmationCheck is `true`', () => {
    dsMockUtils.createQueryMock('settlement', 'instructionAffirmsPending', {
      returnValue: dsMockUtils.createMockU64(new BigNumber(1)),
    });

    const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
      needsHolder: true,
      callerHolder: portfolio,
      instructionDetails,
      signerDid: did,
      mediatorDids: [],
      senders: [],
    });

    return expect(
      prepareExecuteManualInstruction.call(proc, {
        id,
        skipAffirmationCheck: true,
      })
    ).resolves.not.toThrow();
  });

  it('should return an execute manual instruction transaction spec', async () => {
    const transaction = dsMockUtils.createTxMock('settlement', 'executeManualInstruction');

    dsMockUtils.createQueryMock('settlement', 'instructionAffirmsPending', {
      returnValue: dsMockUtils.createMockU64(new BigNumber(0)),
    });

    const senderAsset = entityMockUtils.getFungibleAssetInstance({ assetId: 'senderAssetId' });

    let proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
      needsHolder: true,
      callerHolder: portfolio,
      instructionDetails,
      signerDid: did,
      mediatorDids: [],
      senders: [{ holder: portfolio, asset: senderAsset }],
    });

    let result = await prepareExecuteManualInstruction.call(proc, {
      id,
      skipAffirmationCheck: false,
      operation: InstructionAffirmationOperation.Affirm,
    });

    expect(result).toEqual({
      transaction,
      args: [
        rawInstructionId,
        rawPortfolioHolderId,
        fungibleTokens,
        nonFungibleTokens,
        offChainAssets,
        consumedWeight,
      ],
      resolver: expect.objectContaining({ id }),
    });

    proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
      needsHolder: false,
      callerHolder: undefined,
      instructionDetails,
      signerDid: did,
      mediatorDids: [],
      senders: [],
    });

    result = await prepareExecuteManualInstruction.call(proc, {
      id,
      skipAffirmationCheck: false,
      operation: InstructionAffirmationOperation.Affirm,
    });

    expect(result).toEqual({
      transaction,
      args: [
        rawInstructionId,
        null,
        fungibleTokens,
        nonFungibleTokens,
        offChainAssets,
        consumedWeight,
      ],
      resolver: expect.objectContaining({ id }),
    });

    expect(assertHoldersNotFrozenSpy).toHaveBeenCalledWith(
      [{ holder: portfolio, asset: senderAsset }],
      mockContext
    );

    const frozenError = new Error('frozen');
    assertHoldersNotFrozenSpy.mockRejectedValue(frozenError);

    await expect(
      prepareExecuteManualInstruction.call(proc, {
        id,
        skipAffirmationCheck: false,
        operation: InstructionAffirmationOperation.Affirm,
      })
    ).rejects.toThrow(frozenError);
  });

  describe('getAuthorization', () => {
    it('should require permission over the Portfolio the call is made for', () => {
      const callerHolder = entityMockUtils.getNumberedPortfolioInstance();

      const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
        needsHolder: true,
        callerHolder,
        instructionDetails,
        signerDid: did,
        mediatorDids: [],
        senders: [],
      });

      expect(getAuthorization.call(proc)).toEqual({
        permissions: {
          assets: [],
          portfolios: [callerHolder],
          transactions: [TxTags.settlement.ExecuteManualInstruction],
        },
      });
    });

    it.each([
      ['the call is made for an Account', true],
      ['the call is made for no holder', false],
    ])('should not require permission over a Portfolio when %s', (_, needsHolder) => {
      const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext, {
        needsHolder,
        callerHolder: needsHolder ? entityMockUtils.getAccountInstance() : undefined,
        instructionDetails,
        signerDid: did,
        mediatorDids: [],
        senders: [],
      });

      expect(getAuthorization.call(proc)).toEqual({
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.settlement.ExecuteManualInstruction],
        },
      });
    });
  });

  describe('prepareStorage', () => {
    const amount = new BigNumber(1);
    const asset = entityMockUtils.getFungibleAssetInstance({
      assetId: '0x12341234123412341234123412341234',
    });
    const actingAddress = 'actingAddress';
    const offChainLeg = {
      from: entityMockUtils.getIdentityInstance({ did: 'offChainSender' }),
      to: entityMockUtils.getIdentityInstance({ did: 'offChainReceiver' }),
      offChainAmount: amount,
      asset: 'OFF_CHAIN_ASSET',
    };

    let otherKey: Account;
    let actingAccount: Account;
    let counterparty: DefaultPortfolio;

    const callPrepareStorage = (
      legs: Leg[],
      details: Partial<InstructionDetails> = {},
      mediatorDid?: string
    ): Promise<Storage> => {
      entityMockUtils.configureMocks({
        instructionOptions: {
          getLegsFromChain: { data: legs, next: null },
          detailsFromChain: {
            ...instructionDetails,
            venue: null,
            ...details,
          } as InstructionDetails,
          getMediators: mediatorDid
            ? [
                {
                  identity: entityMockUtils.getIdentityInstance({ did: mediatorDid }),
                  status: AffirmationStatus.Affirmed,
                },
              ]
            : [],
        },
      });
      const proc = procedureMockUtils.getInstance<Params, Instruction, Storage>(mockContext);

      return prepareStorage.call(proc, { id, skipAffirmationCheck: false });
    };

    beforeEach(() => {
      const getIdentity = entityMockUtils.getIdentityInstance({ did });
      otherKey = entityMockUtils.getAccountInstance({ address: 'otherAddress', getIdentity });
      actingAccount = entityMockUtils.getAccountInstance({ address: actingAddress, getIdentity });
      counterparty = entityMockUtils.getDefaultPortfolioInstance({
        did: 'counterpartyDid',
        isCustodiedBy: false,
      });

      // differs from the signing Account, as it does for a MultiSig signer
      mockContext.getActingAccount.mockResolvedValue(actingAccount);
    });

    it("should pick the acting Account, and not another key of the signer's Identity", async () => {
      const result = await callPrepareStorage([
        { from: otherKey, to: counterparty, amount, asset },
        offChainLeg,
        { from: counterparty, to: actingAccount, amount, asset },
      ]);

      expect(result).toEqual({
        needsHolder: true,
        callerHolder: actingAccount,
        instructionDetails: { ...instructionDetails, venue: null },
        signerDid: did,
        mediatorDids: [],
        senders: [
          { holder: otherKey, asset },
          { holder: counterparty, asset },
        ],
      });
    });

    it('should have the NFTs each leg sends', async () => {
      const collection = entityMockUtils.getNftCollectionInstance({ assetId: 'someCollection' });
      const nft = entityMockUtils.getNftInstance({ id: new BigNumber(1) });

      const { senders } = await callPrepareStorage([
        { from: counterparty, to: actingAccount, nfts: [nft], asset: collection },
      ]);

      expect(senders).toEqual([{ holder: counterparty, asset: collection, nfts: [nft] }]);
    });

    it('should pick a Portfolio in custody that the acting Account has permission over', async () => {
      const notAllowed = entityMockUtils.getNumberedPortfolioInstance({
        did,
        id: new BigNumber(1),
        isCustodiedBy: true,
      });
      const allowed = entityMockUtils.getNumberedPortfolioInstance({
        did,
        id: new BigNumber(2),
        isCustodiedBy: true,
      });
      mockContext.getActingAccount.mockResolvedValue(
        entityMockUtils.getAccountInstance({
          address: actingAddress,
          getPermissions: {
            assets: null,
            transactions: null,
            transactionGroups: [],
            portfolios: { type: PermissionType.Include, values: [allowed] },
          },
        })
      );

      const { callerHolder } = await callPrepareStorage([
        { from: notAllowed, to: counterparty, amount, asset },
        { from: allowed, to: counterparty, amount, asset },
      ]);

      expect(callerHolder).toBe(allowed);
    });

    it("should need a holder when the venue is another Identity's", async () => {
      const venue = entityMockUtils.getVenueInstance({
        details: { owner: entityMockUtils.getIdentityInstance({ did: 'venueOwnerDid' }) },
      });

      const result = await callPrepareStorage(
        [{ from: actingAccount, to: counterparty, amount, asset }],
        { venue }
      );

      expect(result).toEqual(
        expect.objectContaining({ needsHolder: true, callerHolder: actingAccount })
      );
    });

    it('should find no holder when the acting Account can answer for none', async () => {
      const result = await callPrepareStorage([
        { from: otherKey, to: counterparty, amount, asset },
      ]);

      expect(result).toEqual(
        expect.objectContaining({ needsHolder: true, callerHolder: undefined })
      );
    });

    it('should need no holder from the owner of the venue', async () => {
      const venue = entityMockUtils.getVenueInstance({
        details: { owner: entityMockUtils.getIdentityInstance({ did }) },
      });

      const result = await callPrepareStorage(
        [{ from: actingAccount, to: counterparty, amount, asset }],
        { venue }
      );

      expect(result).toEqual(
        expect.objectContaining({ needsHolder: false, callerHolder: undefined })
      );
    });

    it('should need no holder from a mediator', async () => {
      const result = await callPrepareStorage(
        [{ from: actingAccount, to: counterparty, amount, asset }],
        {},
        did
      );

      expect(result).toEqual(
        expect.objectContaining({
          needsHolder: false,
          callerHolder: undefined,
          mediatorDids: [did],
        })
      );
    });

    it.each(['from', 'to'])(
      "should need no holder from the '%s' party of an off chain leg",
      async side => {
        const result = await callPrepareStorage([
          { from: actingAccount, to: counterparty, amount, asset },
          { ...offChainLeg, [side]: entityMockUtils.getIdentityInstance({ did }) },
        ]);

        expect(result).toEqual(
          expect.objectContaining({ needsHolder: false, callerHolder: undefined })
        );
      }
    );

    it('should need no holder for a `SettleAfterLock` Instruction', async () => {
      const result = await callPrepareStorage(
        [{ from: actingAccount, to: counterparty, amount, asset }],
        { type: InstructionType.SettleAfterLock, status: InstructionStatus.LockedForExecution }
      );

      expect(result).toEqual(
        expect.objectContaining({ needsHolder: false, callerHolder: undefined })
      );
    });
  });
});

describe('executeManualInstruction', () => {
  it('should be instance of Procedure', () => {
    expect(executeManualInstruction()).toBeInstanceOf(Procedure);
  });
});
