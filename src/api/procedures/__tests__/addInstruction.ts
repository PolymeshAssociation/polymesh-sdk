import { BTreeSet, u32, u64 } from '@polkadot/types';
import { Balance, Moment } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesAssetAssetHolder,
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesIdentityId,
  PolymeshPrimitivesMemo,
  PolymeshPrimitivesNftNfTs,
  PolymeshPrimitivesSettlementLeg,
  PolymeshPrimitivesSettlementSettlementType,
  PolymeshPrimitivesTicker,
} from '@polkadot/types/lookup';
import { ISubmittableResult } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  addInstruction,
  createAddInstructionResolver,
  getAuthorization,
  Params,
  prepareAddInstruction,
  prepareStorage,
  Storage,
} from '~/api/procedures/addInstruction';
import * as procedureUtilsModule from '~/api/procedures/utils';
import {
  BaseAsset,
  Context,
  DefaultPortfolio,
  Instruction,
  NumberedPortfolio,
  PolymeshError,
  Procedure,
} from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import {
  ErrorCode,
  Identity,
  InstructionEndCondition,
  InstructionType,
  OffChainLeg,
  PermissionType,
  PortfolioLike,
  RoleType,
  TickerReservationStatus,
  TxTags,
} from '~/types';
import { PolymeshTx } from '~/types/internal';
import { uuidToHex } from '~/utils';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/Venue',
  require('~/testUtils/mocks/entities').mockVenueModule('~/api/entities/Venue')
);
jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);
jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftCollectionModule('~/api/entities/Asset/NonFungible')
);
jest.mock(
  '~/api/entities/Asset/Base',
  require('~/testUtils/mocks/entities').mockBaseAssetModule('~/api/entities/Asset/Base')
);
jest.mock(
  '~/api/entities/Identity',
  require('~/testUtils/mocks/entities').mockIdentityModule('~/api/entities/Identity')
);
jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);

describe('addInstruction procedure', () => {
  let mockContext: Mocked<Context>;
  let assetHolderIdToMeshAssetHolderSpy: jest.SpyInstance;
  let assetHolderLikeToAssetHolderIdSpy: jest.SpyInstance;
  let assetHolderLikeToAssetHolderSpy: jest.SpyInstance;
  let getCustodianMock: jest.Mock;
  let stringToAssetIdSpy: jest.SpyInstance<PolymeshPrimitivesAssetAssetId, [string, Context]>;
  let stringToTickerSpy: jest.SpyInstance<PolymeshPrimitivesTicker, [string, Context]>;
  let bigNumberToU64Spy: jest.SpyInstance<u64, [BigNumber, Context]>;
  let bigNumberToBalanceSpy: jest.SpyInstance<
    Balance,
    [BigNumber, Context, (boolean | undefined)?]
  >;
  let endConditionToSettlementTypeSpy: jest.SpyInstance<
    PolymeshPrimitivesSettlementSettlementType,
    [InstructionEndCondition, Context]
  >;
  let dateToMomentSpy: jest.SpyInstance<Moment, [Date, Context]>;
  let stringToInstructionMemoSpy: jest.SpyInstance;
  let legToFungibleLegSpy: jest.SpyInstance;
  let legToNonFungibleLegSpy: jest.SpyInstance;
  let legToOffChainLegSpy: jest.SpyInstance;
  let identityToBtreeSetSpy: jest.SpyInstance;
  let assetHolderIdsToBtreeSetSpy: jest.SpyInstance;
  let getAssetHolderDidSpy: jest.SpyInstance;
  let assertAssetHolderExistsSpy: jest.SpyInstance;
  let venueId: BigNumber;
  let amount: BigNumber;
  let from: PortfolioLike;
  let to: PortfolioLike;
  let sender: Identity;
  let receiver: Identity;
  let fromDid: string;
  let toDid: string;
  let mediatorDid: string;
  let fromPortfolio: DefaultPortfolio | NumberedPortfolio;
  let toPortfolio: DefaultPortfolio | NumberedPortfolio;
  let asset: string;
  let nftAsset: string;
  let offChainTicker: string;
  let tradeDate: Date;
  let valueDate: Date;
  let endBlock: BigNumber;
  let memo: string;
  let args: Params;

  let rawVenueId: u64;
  let rawAmount: Balance;
  let rawFromHolder: PolymeshPrimitivesAssetAssetHolder;
  let rawToHolder: PolymeshPrimitivesAssetAssetHolder;
  let rawSenderIdentity: PolymeshPrimitivesIdentityId;
  let rawReceiverIdentity: PolymeshPrimitivesIdentityId;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let rawNftAssetId: PolymeshPrimitivesAssetAssetId;
  let rawOffChainTicker: PolymeshPrimitivesTicker;
  let rawTradeDate: Moment;
  let rawValueDate: Moment;
  let rawEndBlock: u32;
  let rawInstructionMemo: PolymeshPrimitivesMemo;
  let rawAfterLockSettlementType: PolymeshPrimitivesSettlementSettlementType;
  let rawAuthSettlementType: PolymeshPrimitivesSettlementSettlementType;
  let rawBlockSettlementType: PolymeshPrimitivesSettlementSettlementType;
  let rawManualSettlementType: PolymeshPrimitivesSettlementSettlementType;
  let rawNfts: PolymeshPrimitivesNftNfTs;
  let rawLeg: PolymeshPrimitivesSettlementLeg;
  let rawNftLeg: PolymeshPrimitivesSettlementLeg;
  let rawOffChainLeg: PolymeshPrimitivesSettlementLeg;
  let rawMediatorSet: BTreeSet<PolymeshPrimitivesIdentityId>;
  let rawEmptyMediatorSet: BTreeSet<PolymeshPrimitivesIdentityId>;
  let rawAssetHolderIds: BTreeSet<PolymeshPrimitivesAssetAssetHolder>;

  let assertHoldersNotFrozenSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks({
      contextOptions: {
        balance: {
          free: new BigNumber(500),
          locked: new BigNumber(0),
          total: new BigNumber(500),
        },
      },
    });
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();

    assetHolderIdToMeshAssetHolderSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderIdToMeshAssetHolder'
    );
    assetHolderLikeToAssetHolderIdSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToAssetHolderId'
    );
    assetHolderLikeToAssetHolderSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderLikeToAssetHolder'
    );
    getCustodianMock = jest.fn();
    stringToAssetIdSpy = jest.spyOn(utilsConversionModule, 'stringToAssetId');
    stringToTickerSpy = jest.spyOn(utilsConversionModule, 'stringToTicker');
    bigNumberToU64Spy = jest.spyOn(utilsConversionModule, 'bigNumberToU64');
    bigNumberToBalanceSpy = jest.spyOn(utilsConversionModule, 'bigNumberToBalance');
    endConditionToSettlementTypeSpy = jest.spyOn(
      utilsConversionModule,
      'endConditionToSettlementType'
    );
    dateToMomentSpy = jest.spyOn(utilsConversionModule, 'dateToMoment');
    stringToInstructionMemoSpy = jest.spyOn(utilsConversionModule, 'stringToMemo');
    legToFungibleLegSpy = jest.spyOn(utilsConversionModule, 'legToFungibleLeg');
    legToNonFungibleLegSpy = jest.spyOn(utilsConversionModule, 'legToNonFungibleLeg');
    legToOffChainLegSpy = jest.spyOn(utilsConversionModule, 'legToOffChainLeg');
    identityToBtreeSetSpy = jest.spyOn(utilsConversionModule, 'identitiesToBtreeSet');
    assetHolderIdsToBtreeSetSpy = jest.spyOn(utilsConversionModule, 'assetHolderIdsToBtreeSet');
    getAssetHolderDidSpy = jest.spyOn(procedureUtilsModule, 'getAssetHolderDid');
    assertAssetHolderExistsSpy = jest.spyOn(procedureUtilsModule, 'assertAssetHolderExists');

    venueId = new BigNumber(1);
    amount = new BigNumber(100);
    from = 'fromDid';
    to = 'toDid';
    fromDid = 'fromDid';
    toDid = 'toDid';
    mediatorDid = 'mediatorDid';
    fromPortfolio = entityMockUtils.getNumberedPortfolioInstance({
      did: fromDid,
      id: new BigNumber(1),
    });
    toPortfolio = entityMockUtils.getNumberedPortfolioInstance({
      did: toDid,
      id: new BigNumber(2),
    });
    asset = '12341234-1234-1234-1234-123412341234';
    nftAsset = '22222222-1234-1234-1234-123412341234';
    offChainTicker = 'SOME_TICKER';
    const now = new Date();
    tradeDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    valueDate = new Date(now.getTime() + 24 * 60 * 60 * 1000 + 1);
    endBlock = new BigNumber(1000);
    memo = 'SOME_MEMO';
    rawVenueId = dsMockUtils.createMockU64(venueId);
    rawAmount = dsMockUtils.createMockBalance(amount);
    rawFromHolder = dsMockUtils.createMockAssetHolder({
      Portfolio: dsMockUtils.createMockPortfolioId({
        did: dsMockUtils.createMockIdentityId(from),
        kind: dsMockUtils.createMockPortfolioKind('Default'),
      }),
    });
    rawToHolder = dsMockUtils.createMockAssetHolder({
      Portfolio: dsMockUtils.createMockPortfolioId({
        did: dsMockUtils.createMockIdentityId(to),
        kind: dsMockUtils.createMockPortfolioKind('Default'),
      }),
    });
    rawAssetHolderIds = dsMockUtils.createMockBtreeSet([rawFromHolder, rawToHolder]);
    sender = entityMockUtils.getIdentityInstance({ did: 'sender' });
    receiver = entityMockUtils.getIdentityInstance({ did: 'receiver' });
    rawSenderIdentity = dsMockUtils.createMockIdentityId(sender.did);
    rawReceiverIdentity = dsMockUtils.createMockIdentityId(receiver.did);
    rawMediatorSet = dsMockUtils.createMockBtreeSet([
      dsMockUtils.createMockIdentityId(mediatorDid),
    ]);
    rawEmptyMediatorSet = dsMockUtils.createMockBtreeSet([]);
    rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(asset));
    rawNftAssetId = dsMockUtils.createMockAssetId(uuidToHex(nftAsset));
    rawOffChainTicker = dsMockUtils.createMockTicker(offChainTicker);
    rawTradeDate = dsMockUtils.createMockMoment(new BigNumber(tradeDate.getTime()));
    rawValueDate = dsMockUtils.createMockMoment(new BigNumber(valueDate.getTime()));
    rawEndBlock = dsMockUtils.createMockU32(endBlock);
    rawInstructionMemo = dsMockUtils.createMockMemo(memo);
    rawAuthSettlementType = dsMockUtils.createMockSettlementType('SettleOnAffirmation');
    rawAfterLockSettlementType = dsMockUtils.createMockSettlementType('SettleAfterLock');
    rawBlockSettlementType = dsMockUtils.createMockSettlementType({ SettleOnBlock: rawEndBlock });
    rawManualSettlementType = dsMockUtils.createMockSettlementType({ SettleManual: rawEndBlock });
    rawNfts = dsMockUtils.createMockNfts({
      assetId: rawNftAssetId,
      ids: [dsMockUtils.createMockU64()],
    });
    rawLeg = dsMockUtils.createMockInstructionLeg({
      Fungible: {
        sender: rawFromHolder,
        receiver: rawToHolder,
        amount: rawAmount,
        assetId: rawAssetId,
      },
    });
    rawNftLeg = dsMockUtils.createMockInstructionLeg({
      NonFungible: {
        sender: rawFromHolder,
        receiver: rawToHolder,
        nfts: rawNfts,
      },
    });
    rawOffChainLeg = dsMockUtils.createMockInstructionLeg({
      OffChain: {
        senderIdentity: rawSenderIdentity,
        receiverIdentity: rawReceiverIdentity,
        amount: rawAmount,
        ticker: rawOffChainTicker,
      },
    });
  });

  let addAndAffirmWithMediatorsTransaction: PolymeshTx;
  let addWithMediatorsTransaction: PolymeshTx;

  beforeEach(() => {
    assertHoldersNotFrozenSpy = jest
      .spyOn(procedureUtilsModule, 'assertHoldersNotFrozen')
      .mockResolvedValue(undefined);
    jest.spyOn(utilsInternalModule, 'asBaseAsset').mockImplementation((a): Promise<BaseAsset> => {
      return Promise.resolve(
        typeof a === 'string' ? entityMockUtils.getBaseAssetInstance({ assetId: a }) : a
      );
    });

    jest.spyOn(utilsInternalModule, 'asAssetId').mockImplementation((a): Promise<string> => {
      return Promise.resolve(typeof a === 'string' ? a : a.id);
    });

    const tickerReservationDetailsMock = jest.fn();
    tickerReservationDetailsMock.mockResolvedValue({
      owner: entityMockUtils.getIdentityInstance(),
      expiryDate: null,
      status: TickerReservationStatus.Free,
    });

    addAndAffirmWithMediatorsTransaction = dsMockUtils.createTxMock(
      'settlement',
      'addAndAffirmWithMediators'
    );
    addWithMediatorsTransaction = dsMockUtils.createTxMock(
      'settlement',
      'addInstructionWithMediators'
    );

    mockContext = dsMockUtils.getContextInstance({ withSigningManager: true });

    assertAssetHolderExistsSpy.mockResolvedValue(undefined);

    when(assetHolderLikeToAssetHolderIdSpy).calledWith(from).mockReturnValue({ did: fromDid });
    when(assetHolderLikeToAssetHolderIdSpy).calledWith(to).mockReturnValue({ did: toDid });
    when(assetHolderLikeToAssetHolderIdSpy)
      .calledWith(fromPortfolio)
      .mockReturnValue({ did: fromDid });
    when(assetHolderLikeToAssetHolderIdSpy).calledWith(toPortfolio).mockReturnValue({ did: toDid });
    when(assetHolderLikeToAssetHolderSpy)
      .calledWith(from, mockContext)
      .mockReturnValue(fromPortfolio);
    when(assetHolderLikeToAssetHolderSpy).calledWith(to, mockContext).mockReturnValue(toPortfolio);
    when(assetHolderIdToMeshAssetHolderSpy)
      .calledWith({ did: fromDid }, mockContext)
      .mockReturnValue(rawFromHolder);
    when(assetHolderIdToMeshAssetHolderSpy)
      .calledWith({ did: toDid }, mockContext)
      .mockReturnValue(rawToHolder);
    getCustodianMock.mockReturnValueOnce({ did: fromDid }).mockReturnValue({ did: toDid });
    entityMockUtils.configureMocks({
      numberedPortfolioOptions: {
        getCustodian: getCustodianMock,
      },
      tickerReservationOptions: {
        details: tickerReservationDetailsMock,
      },
    });
    when(stringToAssetIdSpy).calledWith(asset, mockContext).mockReturnValue(rawAssetId);
    when(stringToTickerSpy)
      .calledWith(offChainTicker, mockContext)
      .mockReturnValue(rawOffChainTicker);
    when(bigNumberToU64Spy).calledWith(venueId, mockContext).mockReturnValue(rawVenueId);
    when(bigNumberToBalanceSpy).calledWith(amount, mockContext).mockReturnValue(rawAmount);
    when(endConditionToSettlementTypeSpy)
      .calledWith({ type: InstructionType.SettleOnBlock, endBlock }, mockContext)
      .mockReturnValue(rawBlockSettlementType);
    when(endConditionToSettlementTypeSpy)
      .calledWith({ type: InstructionType.SettleManual, endAfterBlock: endBlock }, mockContext)
      .mockReturnValue(rawManualSettlementType);
    when(endConditionToSettlementTypeSpy)
      .calledWith({ type: InstructionType.SettleOnAffirmation }, mockContext)
      .mockReturnValue(rawAuthSettlementType);
    when(endConditionToSettlementTypeSpy)
      .calledWith({ type: InstructionType.SettleAfterLock }, mockContext)
      .mockReturnValue(rawAfterLockSettlementType);
    when(dateToMomentSpy).calledWith(tradeDate, mockContext).mockReturnValue(rawTradeDate);
    when(dateToMomentSpy).calledWith(valueDate, mockContext).mockReturnValue(rawValueDate);
    when(stringToInstructionMemoSpy)
      .calledWith(memo, mockContext)
      .mockReturnValue(rawInstructionMemo);

    when(legToFungibleLegSpy.mockReturnValue(rawLeg))
      .calledWith({ from, to, asset, amount }, mockContext)
      .mockReturnValue(rawLeg);

    when(legToNonFungibleLegSpy)
      .calledWith({ from, to, asset, nfts: [] }, mockContext)
      .mockReturnValue(rawNftLeg);

    legToOffChainLegSpy.mockReturnValue(rawOffChainLeg);

    when(identityToBtreeSetSpy)
      .calledWith(
        expect.arrayContaining([expect.objectContaining({ did: mediatorDid })]),
        mockContext
      )
      .mockReturnValue(rawMediatorSet);

    when(identityToBtreeSetSpy).calledWith([], mockContext).mockReturnValue(rawEmptyMediatorSet);

    when(assetHolderIdsToBtreeSetSpy)
      .calledWith([rawFromHolder, rawToHolder], mockContext)
      .mockReturnValue(rawAssetHolderIds);

    when(getAssetHolderDidSpy).calledWith(from, mockContext).mockResolvedValue(fromDid);
    when(getAssetHolderDidSpy).calledWith(to, mockContext).mockResolvedValue(toDid);

    args = {
      venueId,
      instructions: [
        {
          mediators: [entityMockUtils.getIdentityInstance({ did: mediatorDid })],
          legs: [
            {
              from,
              to,
              asset,
              amount,
            },
          ],
        },
      ],
    };
  });

  afterEach(() => {
    entityMockUtils.reset();
    procedureMockUtils.reset();
    dsMockUtils.reset();
    jest.resetAllMocks();
  });

  afterAll(() => {
    procedureMockUtils.cleanup();
    dsMockUtils.cleanup();
  });

  it('should throw an error if the instructions array is empty', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    let error;

    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('The Instructions array cannot be empty');
    expect(error.code).toBe(ErrorCode.ValidationError);
  });

  it('should throw an error if the legs array is empty', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
    });

    let error;

    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [{ legs: [] }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe("The legs array can't be empty");
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it('should throw an error if any instruction contains leg with zero amount', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
      fungibleAssetOptions: { exists: true },
      nftCollectionOptions: { exists: false },
    });

    let error;
    const legs = Array(2).fill({
      from,
      to,
      amount: new BigNumber(0),
      asset: entityMockUtils.getFungibleAssetInstance({ assetId: asset }),
    });
    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [{ legs }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Instruction legs cannot have zero amount');
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it('should throw an error if any instruction of type SettleAfterLock has no mediators', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
      fungibleAssetOptions: { exists: true },
      nftCollectionOptions: { exists: false },
    });

    let error;
    const legs = new Array(2).fill({
      from,
      to,
      amount: new BigNumber(10),
      asset: entityMockUtils.getFungibleAssetInstance({ assetId: asset }),
    });
    try {
      await prepareAddInstruction.call(proc, {
        venueId,
        instructions: [{ legs, endAfterLock: true }],
      });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Instruction must have at least one mediator');
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it('should throw an error if any instruction contains leg with zero NFTs', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
      fungibleAssetOptions: { exists: false },
      nftCollectionOptions: { exists: true },
    });

    let error;
    const legs = Array(2).fill({
      from,
      to,
      nfts: [],
      asset: entityMockUtils.getNftCollectionInstance({ assetId: asset }),
    });
    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [{ legs }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Instruction legs cannot have zero amount');
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it('should throw an error if any instruction contains off chain leg with zero amount', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
    });

    let error;
    const legs = Array(2).fill({
      from: sender,
      to: receiver,
      offChainAmount: new BigNumber(0),
      asset: offChainTicker,
    } as OffChainLeg);

    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [{ legs }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Instruction legs cannot have zero amount');
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it('should throw an error if any instruction contains off chain leg without a venue', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    let error;
    const legs = Array(2).fill({
      from: sender,
      to: receiver,
      offChainAmount: new BigNumber(1),
      asset: offChainTicker,
    } as OffChainLeg);

    try {
      await prepareAddInstruction.call(proc, { instructions: [{ legs }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Instruction legs cannot be offchain without a venue');
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it('should throw an error if given an string asset that does not exist', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
      fungibleAssetOptions: {
        exists: false,
      },
      nftCollectionOptions: {
        exists: false,
      },
    });

    let error;
    const legs = Array(2).fill({
      from,
      to,
      amount: new BigNumber(0),
      asset,
    });
    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [{ legs }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe(
      'No asset exists with asset ID: "12341234-1234-1234-1234-123412341234"'
    );
    expect(error.code).toBe(ErrorCode.DataUnavailable);
  });

  it('should throw an error if any instruction contains leg with transferring Assets within same Identity portfolios', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
      fungibleAssetOptions: { exists: true },
      nftCollectionOptions: { exists: false },
    });

    let error;
    const legs = Array(2).fill({
      from: to,
      to,
      amount: new BigNumber(10),
      asset: entityMockUtils.getFungibleAssetInstance({ assetId: asset }),
    });
    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [{ legs }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Instruction leg cannot transfer Assets between same asset holders');
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it('should throw an error if any instruction contains offchain leg with transferring offchain Asset within same Identity', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
    });

    let error;
    const legs = Array(2).fill({
      from: sender,
      to: sender,
      offChainAmount: new BigNumber(10),
      asset: offChainTicker,
    });
    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [{ legs }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Instruction leg cannot transfer Assets between same asset holders');
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it("should throw an error if the Venue doesn't exist", async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: false },
    });

    let error;

    try {
      await prepareAddInstruction.call(proc, args);
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe("The Venue doesn't exist");
    expect(error.code).toBe(ErrorCode.DataUnavailable);
  });

  it('should throw an error if the legs array exceeds limit', async () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
      fungibleAssetOptions: { exists: true },
      nftCollectionOptions: { exists: false },
    });

    let error;

    const legs = Array(11).fill({
      from,
      to,
      amount,
      asset: entityMockUtils.getFungibleAssetInstance({ assetId: asset }),
    });

    try {
      await prepareAddInstruction.call(proc, { venueId, instructions: [{ legs }] });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('The legs array exceeds the maximum allowed length');
    expect(error.code).toBe(ErrorCode.LimitExceeded);
  });

  it('should throw an error if the specified venue is not valid for any asset', () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    const legOne = {
      from,
      to,
      amount,
      asset: entityMockUtils.getFungibleAssetInstance({
        assetId: asset,
        getVenueFilteringDetails: {
          isEnabled: true,
          allowedVenues: [
            entityMockUtils.getVenueInstance({ id: new BigNumber(1) }),
            entityMockUtils.getVenueInstance({ id: new BigNumber(2) }),
          ],
        },
      }),
    };

    const legTwo = {
      from,
      to,
      amount,
      asset: entityMockUtils.getFungibleAssetInstance({
        assetId: asset,
        getVenueFilteringDetails: {
          isEnabled: true,
          allowedVenues: [entityMockUtils.getVenueInstance({ id: new BigNumber(2) })],
        },
      }),
    };

    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'One or more assets are not allowed to be traded at this venue',
    });

    return expect(
      prepareAddInstruction.call(proc, {
        venueId,
        instructions: [{ legs: [legOne, legTwo] }],
      })
    ).rejects.toThrow(expectedError);
  });

  it('should throw an error if no venue is specified and an asset has filtering enabled', () => {
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    const legOne = {
      from,
      to,
      amount,
      asset: entityMockUtils.getFungibleAssetInstance({
        assetId: asset,
        getVenueFilteringDetails: {
          isEnabled: true,
          allowedVenues: [entityMockUtils.getVenueInstance({ id: new BigNumber(1) })],
        },
      }),
    };

    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'One or more of the assets must be traded at a venue',
    });

    return expect(
      prepareAddInstruction.call(proc, {
        instructions: [{ legs: [legOne] }],
      })
    ).rejects.toThrow(expectedError);
  });

  it('should throw an error if the end block is in the past', async () => {
    dsMockUtils.configureMocks({ contextOptions: { latestBlock: new BigNumber(1000) } });

    entityMockUtils.configureMocks({
      venueOptions: {
        exists: true,
      },
      fungibleAssetOptions: { exists: true },
      nftCollectionOptions: { exists: false },
    });

    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'End block must be a future block',
      data: { failedInstructionIndexes: [0] },
    });

    await expect(
      prepareAddInstruction.call(proc, {
        venueId,
        instructions: [
          {
            legs: [
              {
                from,
                to,
                amount,
                asset: entityMockUtils.getFungibleAssetInstance({ assetId: asset }),
              },
            ],
            endBlock: new BigNumber(100),
          },
        ],
      })
    ).rejects.toThrowError(expectedError);
  });

  it('should throw an error if the value date is before the trade date', async () => {
    dsMockUtils.configureMocks({ contextOptions: { latestBlock: new BigNumber(1000) } });
    entityMockUtils.configureMocks({
      venueOptions: {
        exists: true,
      },
      nftCollectionOptions: {
        exists: false,
      },
    });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [],
    });

    let error;

    try {
      await prepareAddInstruction.call(proc, {
        venueId,
        instructions: [
          {
            legs: [
              {
                from,
                to,
                asset,
                amount,
              },
            ],
            tradeDate: new Date(valueDate.getTime() + 1),
            valueDate,
          },
        ],
      });
    } catch (err) {
      error = err;
    }

    expect(error.message).toBe('Value date must be after trade date');
    expect(error.code).toBe(ErrorCode.ValidationError);
    expect(error.data.failedInstructionIndexes[0]).toBe(0);
  });

  it('should return an add and authorize instruction transaction spec', async () => {
    dsMockUtils.configureMocks({ contextOptions: { did: fromDid } });
    entityMockUtils.configureMocks({
      venueOptions: {
        exists: true,
      },
      nftCollectionOptions: {
        exists: false,
      },
    });
    getCustodianMock.mockReturnValue({ did: fromDid });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[fromPortfolio, toPortfolio]],
    });

    const result = await prepareAddInstruction.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: addAndAffirmWithMediatorsTransaction,
          args: [
            rawVenueId,
            rawAuthSettlementType,
            null,
            null,
            [rawLeg],
            rawAssetHolderIds,
            null,
            rawMediatorSet,
          ],
        },
      ],
      resolver: expect.any(Function),
    });

    // the leg is sent from `from`, which is the Portfolio being affirmed
    expect(assertHoldersNotFrozenSpy).toHaveBeenCalledWith([{ holder: from, asset }], mockContext);

    const frozenError = new Error('frozen');
    assertHoldersNotFrozenSpy.mockRejectedValue(frozenError);

    await expect(prepareAddInstruction.call(proc, args)).rejects.toThrow(frozenError);
  });

  it('should throw an error if key "amount" is not in a fungible leg', async () => {
    dsMockUtils.configureMocks({ contextOptions: { did: fromDid } });
    entityMockUtils.configureMocks({
      venueOptions: {
        exists: true,
      },
      fungibleAssetOptions: {
        exists: true,
      },
      nftCollectionOptions: {
        exists: false,
      },
    });
    getCustodianMock.mockReturnValue({ did: fromDid });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[fromPortfolio, toPortfolio]],
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The key "amount" should be present in a fungible leg',
    });

    await expect(
      prepareAddInstruction.call(proc, {
        venueId: args.venueId!,
        instructions: [{ legs: [{ from, to, asset, nfts: [new BigNumber(1)] }] }],
      })
    ).rejects.toThrow(expectedError);
  });

  it("should throw an earlier instruction's error before a later one's, whichever read fails first", async () => {
    entityMockUtils.configureMocks({ venueOptions: { exists: true } });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[], []],
    });

    const earlierError = new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'No asset exists with asset ID: "AAA"',
    });
    const laterError = new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'No asset exists with asset ID: "BBB"',
    });

    // the later instruction's Asset is found missing first, as a parallel read may be
    const asAssetSpy = jest
      .spyOn(utilsInternalModule, 'asAsset')
      .mockImplementationOnce(
        () => new Promise((_resolve, reject) => setImmediate(() => reject(earlierError)))
      )
      .mockRejectedValueOnce(laterError);

    await expect(
      prepareAddInstruction.call(proc, {
        venueId,
        instructions: [
          { legs: [{ from, to, amount, asset: 'AAA' }] },
          { legs: [{ from, to, amount, asset: 'BBB' }] },
        ],
      })
    ).rejects.toBe(earlierError);

    asAssetSpy.mockRestore();
  });

  it("should throw a later instruction's validation error before building an earlier one", async () => {
    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
      fungibleAssetOptions: { exists: true },
      nftCollectionOptions: { exists: false },
    });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[], []],
    });

    // building the first instruction would fail, but no instruction is built once any is invalid
    assertAssetHolderExistsSpy.mockRejectedValue(new Error('The sender does not exist'));

    await expect(
      prepareAddInstruction.call(proc, {
        venueId,
        instructions: [
          {
            legs: [
              {
                from,
                to,
                amount: new BigNumber(1),
                asset: entityMockUtils.getFungibleAssetInstance({ assetId: asset }),
              },
            ],
          },
          { legs: [] },
        ],
      })
    ).rejects.toThrow("The legs array can't be empty");
  });

  it('should throw an error if key "nfts" is not in an NFT leg', async () => {
    dsMockUtils.configureMocks({ contextOptions: { did: fromDid } });
    entityMockUtils.configureMocks({
      venueOptions: {
        exists: true,
      },
      fungibleAssetOptions: {
        exists: false,
      },
      nftCollectionOptions: {
        exists: true,
      },
    });
    getCustodianMock.mockReturnValue({ did: fromDid });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[fromPortfolio, toPortfolio]],
    });

    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The key "nfts" should be present in an NFT leg',
    });

    await expect(
      prepareAddInstruction.call(proc, {
        venueId: args.venueId!,
        instructions: [{ legs: [{ from, to, asset, amount: new BigNumber(1) }] }],
      })
    ).rejects.toThrow(expectedError);
  });

  it('should handle NFT legs', async () => {
    entityMockUtils.configureMocks({
      venueOptions: {
        exists: true,
      },
      nftCollectionOptions: {
        exists: true,
      },
    });
    getCustodianMock.mockReturnValue({ did: fromDid });

    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[fromPortfolio, toPortfolio]],
    });

    const result = await prepareAddInstruction.call(proc, {
      venueId: args.venueId!,
      instructions: [{ legs: [{ from, to, asset, nfts: [new BigNumber(1)] }] }],
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: addAndAffirmWithMediatorsTransaction,
          args: [
            rawVenueId,
            rawAuthSettlementType,
            null,
            null,
            [undefined],
            new Set([rawFromHolder, rawToHolder]),
            null,
            rawEmptyMediatorSet,
          ],
        },
      ],
      resolver: expect.any(Function),
    });

    // affirming locks the NFT in `from`, which the chain refuses for a frozen sender or a frozen NFT
    expect(assertHoldersNotFrozenSpy).toHaveBeenCalledWith(
      [{ holder: from, asset, nfts: [new BigNumber(1)] }],
      mockContext
    );
  });

  it('should not check the NFTs of a sender it does not affirm for', async () => {
    entityMockUtils.configureMocks({
      venueOptions: { exists: true },
      nftCollectionOptions: { exists: true },
    });
    getCustodianMock.mockReturnValue({ did: toDid });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[toPortfolio]],
    });

    await prepareAddInstruction.call(proc, {
      venueId: args.venueId!,
      instructions: [{ legs: [{ from, to, asset, nfts: [new BigNumber(1)] }] }],
    });

    expect(assertHoldersNotFrozenSpy).toHaveBeenCalledWith([], mockContext);
  });

  it('should return an add instruction transaction spec', async () => {
    dsMockUtils.configureMocks({ contextOptions: { did: fromDid } });
    entityMockUtils.configureMocks({
      venueOptions: {
        exists: true,
      },
      nftCollectionOptions: { exists: false },
      fungibleAssetOptions: { exists: true },
    });
    getCustodianMock.mockReturnValue({ did: toDid });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[]],
    });

    const instructionDetails = {
      legs: [
        {
          from,
          to,
          amount,
          asset: entityMockUtils.getFungibleAssetInstance({ assetId: asset }),
        },
      ],
      tradeDate,
      valueDate,
      memo,
    };

    let result = await prepareAddInstruction.call(proc, {
      venueId,
      instructions: [
        {
          ...instructionDetails,
          endBlock,
        },
      ],
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: addWithMediatorsTransaction,
          args: [
            rawVenueId,
            rawBlockSettlementType,
            rawTradeDate,
            rawValueDate,
            [rawLeg],
            rawInstructionMemo,
            rawEmptyMediatorSet,
          ],
        },
      ],
      resolver: expect.any(Function),
    });

    result = await prepareAddInstruction.call(proc, {
      venueId,
      instructions: [
        {
          ...instructionDetails,
          endAfterBlock: endBlock,
        },
      ],
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: addWithMediatorsTransaction,
          args: [
            rawVenueId,
            rawManualSettlementType,
            rawTradeDate,
            rawValueDate,
            [rawLeg],
            rawInstructionMemo,
            rawEmptyMediatorSet,
          ],
        },
      ],
      resolver: expect.any(Function),
    });

    result = await prepareAddInstruction.call(proc, {
      venueId,
      instructions: [
        {
          ...instructionDetails,
          endAfterLock: true,
          mediators: [mediatorDid],
        },
      ],
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: addWithMediatorsTransaction,
          args: [
            rawVenueId,
            rawAfterLockSettlementType,
            rawTradeDate,
            rawValueDate,
            [rawLeg],
            rawInstructionMemo,
            rawMediatorSet,
          ],
        },
      ],
      resolver: expect.any(Function),
    });
  });

  it('should handle offchain leg', async () => {
    dsMockUtils.configureMocks({ contextOptions: { did: sender.did } });
    entityMockUtils.configureMocks({
      venueOptions: {
        exists: true,
      },
    });
    const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
      assetHoldersToAffirm: [[]],
    });

    const result = await prepareAddInstruction.call(proc, {
      venueId: args.venueId!,
      instructions: [
        {
          legs: [
            {
              from: sender,
              to: receiver,
              offChainAmount: amount,
              asset: offChainTicker,
            },
          ],
        },
      ],
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: addWithMediatorsTransaction,
          args: [
            rawVenueId,
            rawAuthSettlementType,
            null,
            null,
            [rawOffChainLeg],
            null,
            rawEmptyMediatorSet,
          ],
        },
      ],
      resolver: expect.any(Function),
    });
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      let proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
        assetHoldersToAffirm: [[fromPortfolio, toPortfolio]],
      });
      let boundFunc = getAuthorization.bind(proc);

      let result = boundFunc({
        venueId,
        instructions: [
          {
            mediators: [mediatorDid],
            legs: [{ from: fromPortfolio, to: toPortfolio, amount, asset: '0x1111' }],
          },
        ],
      });

      expect(result).toEqual({
        roles: [{ type: RoleType.VenueOwner, venueId }],
        permissions: {
          assets: [],
          portfolios: [fromPortfolio, toPortfolio],
          transactions: [TxTags.settlement.AddAndAffirmWithMediators],
        },
      });

      proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext, {
        assetHoldersToAffirm: [[]],
      });
      boundFunc = getAuthorization.bind(proc);

      result = boundFunc({
        venueId,
        instructions: [
          {
            mediators: [mediatorDid],
            legs: [{ from: fromPortfolio, to: toPortfolio, amount, asset: '0x1111' }],
          },
        ],
      });

      expect(result).toEqual({
        roles: [{ type: RoleType.VenueOwner, venueId }],
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.settlement.AddInstructionWithMediators],
        },
      });

      result = boundFunc({
        instructions: [
          {
            mediators: [mediatorDid],
            legs: [{ from: fromPortfolio, to: toPortfolio, amount, asset: '0x1111' }],
          },
        ],
      });

      expect(result).toEqual({
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.settlement.AddInstructionWithMediators],
        },
      });
    });
  });

  describe('prepareStorage', () => {
    it('should return the list of portfolios that will be affirmed', async () => {
      const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      fromPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: true });
      toPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: true });

      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(from, mockContext)
        .mockReturnValue(fromPortfolio);
      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(to, mockContext)
        .mockReturnValue(toPortfolio);

      // Receiver has opted into mandatory affirmation with no exemptions, so they must affirm explicitly
      dsMockUtils.createCallMock('settlementApi', 'getReceiverAffirmationRequirement', {
        returnValue: { isAutomatic: false },
      });

      let result = await boundFunc(args);

      expect(result).toEqual({
        assetHoldersToAffirm: [[fromPortfolio, toPortfolio]],
      });

      fromPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: false });
      toPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: false });

      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(from, mockContext)
        .mockReturnValue(fromPortfolio);
      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(to, mockContext)
        .mockReturnValue(toPortfolio);

      result = await boundFunc(args);

      expect(result).toEqual({
        assetHoldersToAffirm: [[]],
      });
    });

    it("should include only the signer's own Account key in the affirmation set", async () => {
      const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      // signingAddress is '0xdummy' in the mock context
      const signerAccount = entityMockUtils.getAccountInstance({ address: '0xdummy' });
      const otherAccount = entityMockUtils.getAccountInstance({ address: 'someOtherAddress' });

      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(from, mockContext)
        .mockReturnValue(signerAccount);
      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(to, mockContext)
        .mockReturnValue(otherAccount);

      const result = await boundFunc(args);

      // Only the signer's own account should be included; the other account must be excluded
      expect(result).toEqual({
        assetHoldersToAffirm: [[signerAccount]],
      });
    });

    it('should exclude Account holders whose address differs from the signing address', async () => {
      const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      const otherFromAccount = entityMockUtils.getAccountInstance({ address: 'senderAddress' });
      const otherToAccount = entityMockUtils.getAccountInstance({ address: 'receiverAddress' });

      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(from, mockContext)
        .mockReturnValue(otherFromAccount);
      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(to, mockContext)
        .mockReturnValue(otherToAccount);

      const result = await boundFunc(args);

      // Neither account matches the signer, so the affirmation set must be empty
      expect(result).toEqual({
        assetHoldersToAffirm: [[]],
      });
    });

    it('should leave out a Portfolio that the permissions of the acting Account do not cover', async () => {
      const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      fromPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: true });
      toPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: true });

      mockContext.getActingAccount.mockResolvedValue(
        entityMockUtils.getAccountInstance({
          getPermissions: {
            assets: null,
            transactions: null,
            transactionGroups: [],
            portfolios: { type: PermissionType.Include, values: [] },
          },
        })
      );

      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(from, mockContext)
        .mockReturnValue(fromPortfolio);
      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(to, mockContext)
        .mockReturnValue(toPortfolio);

      const result = await boundFunc(args);

      expect(result).toEqual({ assetHoldersToAffirm: [[]] });
    });

    it("should include the MultiSig's Account, and not the signer's own, for a MultiSig signer", async () => {
      const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      const multiSigAccount = entityMockUtils.getAccountInstance({ address: 'multiSigAddress' });
      const signerAccount = entityMockUtils.getAccountInstance({ address: '0xdummy' });

      mockContext.getActingAccount.mockResolvedValue(multiSigAccount);

      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(from, mockContext)
        .mockReturnValue(multiSigAccount);
      when(assetHolderLikeToAssetHolderSpy)
        .calledWith(to, mockContext)
        .mockReturnValue(signerAccount);

      const result = await boundFunc(args);

      expect(result).toEqual({ assetHoldersToAffirm: [[multiSigAccount]] });
    });

    describe('auto-affirmation checks for Portfolio receiver', () => {
      beforeEach(() => {
        fromPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: true });
        toPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: true });

        when(assetHolderLikeToAssetHolderSpy)
          .calledWith(from, mockContext)
          .mockReturnValue(fromPortfolio);
        when(assetHolderLikeToAssetHolderSpy)
          .calledWith(to, mockContext)
          .mockReturnValue(toPortfolio);
      });

      it('should exclude a receiver Portfolio that is auto-affirmed', async () => {
        const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
        const boundFunc = prepareStorage.bind(proc);

        dsMockUtils.createCallMock('settlementApi', 'getReceiverAffirmationRequirement', {
          returnValue: { isAutomatic: true },
        });

        const result = await boundFunc(args);

        expect(result).toEqual({ assetHoldersToAffirm: [[fromPortfolio]] });
      });

      it('should include a receiver Portfolio when affirmation is explicitly required', async () => {
        const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
        const boundFunc = prepareStorage.bind(proc);

        dsMockUtils.createCallMock('settlementApi', 'getReceiverAffirmationRequirement', {
          returnValue: { isAutomatic: false },
        });

        const result = await boundFunc(args);

        expect(result).toEqual({ assetHoldersToAffirm: [[fromPortfolio, toPortfolio]] });
      });
    });

    describe('auto-affirmation checks for Account receiver', () => {
      let signerAccount: ReturnType<typeof entityMockUtils.getAccountInstance>;

      beforeEach(() => {
        fromPortfolio = entityMockUtils.getNumberedPortfolioInstance({ isCustodiedBy: true });
        signerAccount = entityMockUtils.getAccountInstance({ address: '0xdummy' });

        when(assetHolderLikeToAssetHolderSpy)
          .calledWith(from, mockContext)
          .mockReturnValue(fromPortfolio);
        when(assetHolderLikeToAssetHolderSpy)
          .calledWith(to, mockContext)
          .mockReturnValue(signerAccount);
      });

      it('should exclude an Account receiver that is auto-affirmed', async () => {
        const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
        const boundFunc = prepareStorage.bind(proc);

        dsMockUtils.createCallMock('settlementApi', 'getReceiverAffirmationRequirement', {
          returnValue: { isAutomatic: true },
        });

        const result = await boundFunc(args);

        expect(result).toEqual({ assetHoldersToAffirm: [[fromPortfolio]] });
      });

      it('should include an Account receiver when affirmation is explicitly required', async () => {
        const proc = procedureMockUtils.getInstance<Params, Instruction[], Storage>(mockContext);
        const boundFunc = prepareStorage.bind(proc);

        dsMockUtils.createCallMock('settlementApi', 'getReceiverAffirmationRequirement', {
          returnValue: { isAutomatic: false },
        });

        const result = await boundFunc(args);

        expect(result).toEqual({ assetHoldersToAffirm: [[fromPortfolio, signerAccount]] });
      });
    });
  });
});

describe('createAddInstructionResolver', () => {
  const filterEventRecordsSpy = jest.spyOn(utilsInternalModule, 'filterEventRecords');
  const id = new BigNumber(10);
  const rawId = dsMockUtils.createMockU64(id);

  beforeAll(() => {
    entityMockUtils.initMocks({
      instructionOptions: {
        id,
      },
    });
  });

  beforeEach(() => {
    filterEventRecordsSpy.mockReturnValue([
      dsMockUtils.createMockIEvent(['did', 'venueId', rawId]),
    ]);
  });

  afterEach(() => {
    filterEventRecordsSpy.mockReset();
  });

  it('should return the new Instruction', () => {
    const fakeContext = {} as Context;

    const result = createAddInstructionResolver(fakeContext)({} as ISubmittableResult);

    expect(result[0]!.id).toEqual(id);

    expect(filterEventRecordsSpy).toHaveBeenCalledWith(
      expect.anything(),
      'settlement',
      'InstructionCreated',
      undefined
    );
  });

  it('should forward skipError to filterEventRecords, returning an empty array when no event was emitted', () => {
    filterEventRecordsSpy.mockReturnValue([]);
    const fakeContext = {} as Context;

    const result = createAddInstructionResolver(fakeContext, true)({} as ISubmittableResult);

    expect(result).toEqual([]);
    expect(filterEventRecordsSpy).toHaveBeenCalledWith(
      expect.anything(),
      'settlement',
      'InstructionCreated',
      true
    );
  });
});

describe('addInstruction', () => {
  it('should be instance of Procedure', () => {
    expect(addInstruction()).toBeInstanceOf(Procedure);
  });
});
