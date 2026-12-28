import { bool, BTreeSet, Bytes } from '@polkadot/types';
import { Balance } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesAssetAssetHolderKind,
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesAssetAssetType,
  PolymeshPrimitivesAssetIdentifier,
  PolymeshPrimitivesDocument,
  PolymeshPrimitivesStatisticsStatType,
  PolymeshPrimitivesTicker,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  Params,
  prepareCreateAsset,
  prepareStorage,
  Storage,
} from '~/api/procedures/createAsset';
import { Context, FungibleAsset, Portfolio } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { MockCodec } from '~/testUtils/mocks/dataSources';
import {
  EntityGetter,
  MockDefaultPortfolio,
  MockNumberedPortfolio,
} from '~/testUtils/mocks/entities';
import { Mocked } from '~/testUtils/types';
import {
  AssetDocument,
  ClaimType,
  Identity,
  KnownAssetType,
  RoleType,
  SecurityIdentifier,
  SecurityIdentifierType,
  StatType,
  TickerReservationStatus,
  TxTags,
} from '~/types';
import { InternalAssetType, InternalNftType, PolymeshTx } from '~/types/internal';
import { uuidToHex } from '~/utils';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/TickerReservation',
  require('~/testUtils/mocks/entities').mockTickerReservationModule(
    '~/api/entities/TickerReservation'
  )
);
jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);

describe('createAsset procedure', () => {
  let mockContext: Mocked<Context>;
  let stringToTickerSpy: jest.SpyInstance<PolymeshPrimitivesTicker, [string, Context]>;
  let stringToAssetIdSpy: jest.SpyInstance;
  let bigNumberToBalanceSpy: jest.SpyInstance;
  let stringToBytesSpy: jest.SpyInstance<Bytes, [string, Context]>;
  let nameToAssetNameSpy: jest.SpyInstance<Bytes, [string, Context]>;
  let fundingRoundToAssetFundingRoundSpy: jest.SpyInstance<Bytes, [string, Context]>;
  let booleanToBoolSpy: jest.SpyInstance<bool, [boolean, Context]>;
  let assetHolderKindToAssetHolderKindSpy: jest.SpyInstance;
  let statisticStatTypesToBtreeStatTypeSpy: jest.SpyInstance<
    BTreeSet<PolymeshPrimitivesStatisticsStatType>,
    [PolymeshPrimitivesStatisticsStatType[], Context]
  >;
  let internalAssetTypeToAssetTypeSpy: jest.SpyInstance<
    PolymeshPrimitivesAssetAssetType,
    [InternalAssetType | { NonFungible: InternalNftType }, Context]
  >;
  let securityIdentifierToAssetIdentifierSpy: jest.SpyInstance<
    PolymeshPrimitivesAssetIdentifier,
    [SecurityIdentifier, Context]
  >;
  let assetDocumentToDocumentSpy: jest.SpyInstance<
    PolymeshPrimitivesDocument,
    [AssetDocument, Context]
  >;
  let ticker: string;
  let assetId: string;
  let signingIdentity: Identity;
  let name: string;
  let initialSupply: BigNumber;
  let isDivisible: boolean;
  let assetType: string;
  let securityIdentifiers: SecurityIdentifier[];
  let fundingRound: string;
  let documents: AssetDocument[];
  let rawTicker: PolymeshPrimitivesTicker;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let rawName: Bytes;
  let rawInitialSupply: Balance;
  let rawIsDivisible: bool;
  let rawType: PolymeshPrimitivesAssetAssetType;
  let rawIdentifiers: PolymeshPrimitivesAssetIdentifier[];
  let rawFundingRound: Bytes;
  let rawDocuments: PolymeshPrimitivesDocument[];
  let args: Params;
  let protocolFees: BigNumber[];
  let defaultPortfolioId: BigNumber;
  let numberedPortfolioId: BigNumber;
  let defaultPortfolioHolderKind: MockCodec<PolymeshPrimitivesAssetAssetHolderKind>;
  let numberedPortfolioHolderKind: MockCodec<PolymeshPrimitivesAssetAssetHolderKind>;
  let mockDefaultPortfolio: MockDefaultPortfolio;
  let mockNumberedPortfolio: MockNumberedPortfolio;

  const getPortfolio: EntityGetter<Portfolio> = jest.fn();

  beforeAll(() => {
    dsMockUtils.initMocks({
      contextOptions: {
        balance: {
          free: new BigNumber(1000),
          locked: new BigNumber(0),
          total: new BigNumber(1000),
        },
      },
    });
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    stringToTickerSpy = jest.spyOn(utilsConversionModule, 'stringToTicker');
    bigNumberToBalanceSpy = jest.spyOn(utilsConversionModule, 'bigNumberToBalance');
    stringToBytesSpy = jest.spyOn(utilsConversionModule, 'stringToBytes');
    nameToAssetNameSpy = jest.spyOn(utilsConversionModule, 'nameToAssetName');
    fundingRoundToAssetFundingRoundSpy = jest.spyOn(
      utilsConversionModule,
      'fundingRoundToAssetFundingRound'
    );
    booleanToBoolSpy = jest.spyOn(utilsConversionModule, 'booleanToBool');
    stringToAssetIdSpy = jest.spyOn(utilsConversionModule, 'stringToAssetId');
    statisticStatTypesToBtreeStatTypeSpy = jest.spyOn(
      utilsConversionModule,
      'statisticStatTypesToBtreeStatType'
    );
    assetHolderKindToAssetHolderKindSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderToAssetHolderKind'
    );
    internalAssetTypeToAssetTypeSpy = jest.spyOn(
      utilsConversionModule,
      'internalAssetTypeToAssetType'
    );
    securityIdentifierToAssetIdentifierSpy = jest.spyOn(
      utilsConversionModule,
      'securityIdentifierToAssetIdentifier'
    );
    assetDocumentToDocumentSpy = jest.spyOn(utilsConversionModule, 'assetDocumentToDocument');
    ticker = 'TICKER';
    assetId = '12341234-1234-1234-1234-123412341234';
    name = 'someName';
    signingIdentity = entityMockUtils.getIdentityInstance({
      portfoliosGetPortfolio: getPortfolio,
    });
    initialSupply = new BigNumber(100);
    isDivisible = false;
    assetType = KnownAssetType.EquityCommon;
    securityIdentifiers = [
      {
        type: SecurityIdentifierType.Isin,
        value: '12345',
      },
    ];
    fundingRound = 'Series A';
    documents = [
      {
        name: 'someDocument',
        uri: 'someUri',
        contentHash: 'someHash',
      },
    ];
    rawTicker = dsMockUtils.createMockTicker(ticker);
    rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
    rawName = dsMockUtils.createMockBytes(name);
    rawInitialSupply = dsMockUtils.createMockBalance(initialSupply);
    rawIsDivisible = dsMockUtils.createMockBool(isDivisible);
    rawType = dsMockUtils.createMockAssetType(assetType as KnownAssetType);
    rawIdentifiers = securityIdentifiers.map(({ type, value }) =>
      dsMockUtils.createMockAssetIdentifier({
        [type as 'Lei']: dsMockUtils.createMockU8aFixed(value),
      })
    );
    rawDocuments = documents.map(({ uri, contentHash, name: docName, type, filedAt }) =>
      dsMockUtils.createMockDocument({
        name: dsMockUtils.createMockBytes(docName),
        uri: dsMockUtils.createMockBytes(uri),
        contentHash: dsMockUtils.createMockDocumentHash({
          H128: dsMockUtils.createMockU8aFixed(contentHash),
        }),
        docType: dsMockUtils.createMockOption(type ? dsMockUtils.createMockBytes(type) : null),
        filingDate: dsMockUtils.createMockOption(
          filedAt ? dsMockUtils.createMockMoment(new BigNumber(filedAt.getTime())) : null
        ),
      })
    );
    rawFundingRound = dsMockUtils.createMockBytes(fundingRound);
    args = {
      ticker,
      name,
      isDivisible,
      assetType,
      securityIdentifiers,
      fundingRound,
      reservationRequired: true,
    };
    protocolFees = [new BigNumber(250), new BigNumber(150), new BigNumber(100)];

    defaultPortfolioId = new BigNumber(0);
    numberedPortfolioId = new BigNumber(1);
  });

  let createAssetTransaction: PolymeshTx;
  let linkTickerToAssetIdTx: PolymeshTx;
  let registerUniqueTickerTx: PolymeshTx;

  beforeEach(() => {
    dsMockUtils.createQueryMock('asset', 'tickerConfig', {
      returnValue: dsMockUtils.createMockTickerRegistrationConfig(),
    });

    createAssetTransaction = dsMockUtils.createTxMock('asset', 'createAsset');
    linkTickerToAssetIdTx = dsMockUtils.createTxMock('asset', 'linkTickerToAssetId');
    registerUniqueTickerTx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

    mockContext = dsMockUtils.getContextInstance({
      withSigningManager: true,
      getNextAssetId: assetId,
    });

    when(stringToTickerSpy).calledWith(ticker, mockContext).mockReturnValue(rawTicker);
    when(stringToAssetIdSpy).calledWith(assetId, mockContext).mockReturnValue(rawAssetId);
    when(bigNumberToBalanceSpy)
      .calledWith(initialSupply, mockContext, isDivisible)
      .mockReturnValue(rawInitialSupply);
    when(nameToAssetNameSpy).calledWith(name, mockContext).mockReturnValue(rawName);
    when(booleanToBoolSpy).calledWith(isDivisible, mockContext).mockReturnValue(rawIsDivisible);
    when(internalAssetTypeToAssetTypeSpy)
      .calledWith(assetType as KnownAssetType, mockContext)
      .mockReturnValue(rawType);
    when(securityIdentifierToAssetIdentifierSpy)
      .calledWith(securityIdentifiers[0]!, mockContext)
      .mockReturnValue(rawIdentifiers[0]!);
    when(fundingRoundToAssetFundingRoundSpy)
      .calledWith(fundingRound, mockContext)
      .mockReturnValue(rawFundingRound);
    when(assetDocumentToDocumentSpy)
      .calledWith(
        {
          uri: documents[0]!.uri,
          contentHash: documents[0]!.contentHash,
          name: documents[0]!.name,
        } as AssetDocument,
        mockContext
      )
      .mockReturnValue(rawDocuments[0]!);

    when(mockContext.getProtocolFees)
      .calledWith({ tags: [TxTags.asset.CreateAsset] })
      .mockResolvedValue([{ tag: TxTags.asset.CreateAsset, fees: protocolFees[1]! }]);

    defaultPortfolioHolderKind = dsMockUtils.createMockAssetHolderKind('DefaultPortfolio');
    numberedPortfolioHolderKind = dsMockUtils.createMockAssetHolderKind({
      UserPortfolio: dsMockUtils.createMockU64(numberedPortfolioId),
    });

    mockDefaultPortfolio = entityMockUtils.getDefaultPortfolioInstance();
    mockNumberedPortfolio = entityMockUtils.getNumberedPortfolioInstance({
      did: 'did',
      id: numberedPortfolioId,
    });

    when(assetHolderKindToAssetHolderKindSpy)
      .calledWith(mockDefaultPortfolio, mockContext)
      .mockReturnValue(defaultPortfolioHolderKind);
    when(assetHolderKindToAssetHolderKindSpy)
      .calledWith(mockNumberedPortfolio, mockContext)
      .mockReturnValue(numberedPortfolioHolderKind);

    when(getPortfolio)
      .calledWith()
      .mockResolvedValue(mockDefaultPortfolio)
      .calledWith({ portfolioId: defaultPortfolioId })
      .mockResolvedValue(mockDefaultPortfolio)
      .calledWith({ portfolioId: numberedPortfolioId })
      .mockResolvedValue(mockNumberedPortfolio);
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

  it('should throw an error if an Asset with that ticker has already been launched', () => {
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.AssetCreated,
      signingIdentity,
    });

    return expect(prepareCreateAsset.call(proc, args)).rejects.toThrow(
      `An Asset with ticker "${ticker}" already exists`
    );
  });

  it("should throw an error if that ticker hasn't been reserved and reservation is required", () => {
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Free,
      signingIdentity,
    });

    return expect(prepareCreateAsset.call(proc, args)).rejects.toThrow(
      `You must first reserve ticker "${ticker}" in order to create an Asset with it`
    );
  });

  it('should throw an error if the ticker contains non numeric characters', () => {
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });

    return expect(
      prepareCreateAsset.call(proc, { ...args, ticker: 'SOME_TICKER!' })
    ).rejects.toThrow('New Tickers can only contain alphanumeric values "_", "-", ".", and "/"');
  });

  it("should link the ticker to the MultiSig's next Asset, and not the signer's, for a MultiSig signer", async () => {
    const multiSigAssetId = '56785678-5678-5678-5678-567856785678';
    const rawMultiSigAssetId = dsMockUtils.createMockAssetId(uuidToHex(multiSigAssetId));

    mockContext.getActingAccount.mockResolvedValue(
      entityMockUtils.getAccountInstance({
        address: 'multiSigAddress',
        getNextAssetId: multiSigAssetId,
      })
    );
    when(stringToAssetIdSpy)
      .calledWith(multiSigAssetId, mockContext)
      .mockReturnValue(rawMultiSigAssetId);

    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });

    const result = await prepareCreateAsset.call(proc, args);

    expect(result.transactions).toContainEqual({
      transaction: linkTickerToAssetIdTx,
      args: [rawTicker, rawMultiSigAssetId],
    });
    expect(result.resolver).toEqual(expect.objectContaining({ id: multiSigAssetId }));
  });

  it('should add an Asset creation transaction to the batch', async () => {
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });

    let result = await prepareCreateAsset.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTransaction,
          args: [rawName, rawIsDivisible, rawType, rawIdentifiers, rawFundingRound],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
      ],
      fee: undefined,
      resolver: expect.objectContaining({ id: assetId }),
    });

    result = await prepareCreateAsset.call(proc, {
      ...args,
      initialSupply: new BigNumber(0),
      securityIdentifiers: undefined,
      fundingRound: undefined,
      // @ts-expect-error Testing with undefined values and duplicate property
      requireInvestorUniqueness: false,
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTransaction,
          args: [rawName, rawIsDivisible, rawType, [], null],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
      ],
      fee: undefined,
      resolver: expect.objectContaining({ id: assetId }),
    });

    result = await prepareCreateAsset.call(proc, {
      ...args,
      initialSupply: new BigNumber(0),
      securityIdentifiers: undefined,
      fundingRound: undefined,
      // @ts-expect-error Testing with undefined values and duplicate property
      requireInvestorUniqueness: false,
      ticker: undefined,
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTransaction,
          args: [rawName, rawIsDivisible, rawType, [], null],
        },
      ],
      fee: undefined,
      resolver: expect.objectContaining({ id: assetId }),
    });
  });

  it('should issue Asset to the default portfolio if initial supply is provided', async () => {
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });
    const issueTransaction = dsMockUtils.createTxMock('asset', 'issue');

    const result = await prepareCreateAsset.call(proc, { ...args, initialSupply });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTransaction,
          args: [rawName, rawIsDivisible, rawType, rawIdentifiers, rawFundingRound],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
        {
          transaction: issueTransaction,
          args: [rawAssetId, rawInitialSupply, defaultPortfolioHolderKind],
        },
      ],
      fee: undefined,
      resolver: expect.objectContaining({ id: assetId }),
    });
  });

  it('should issue Asset to the default portfolio if initial supply is provided and portfolioId is Default', async () => {
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });
    const issueTransaction = dsMockUtils.createTxMock('asset', 'issue');

    const result = await prepareCreateAsset.call(proc, {
      ...args,
      initialSupply,
      portfolioId: defaultPortfolioId,
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTransaction,
          args: [rawName, rawIsDivisible, rawType, rawIdentifiers, rawFundingRound],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
        {
          transaction: issueTransaction,
          args: [rawAssetId, rawInitialSupply, defaultPortfolioHolderKind],
        },
      ],
      fee: undefined,
      resolver: expect.objectContaining({ id: assetId }),
    });
  });

  it('should issue Asset to the Numbered portfolio if initial supply is provided and portfolioId is Numbered', async () => {
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });
    const issueTransaction = dsMockUtils.createTxMock('asset', 'issue');

    const result = await prepareCreateAsset.call(proc, {
      ...args,
      initialSupply,
      portfolioId: numberedPortfolioId,
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTransaction,
          args: [rawName, rawIsDivisible, rawType, rawIdentifiers, rawFundingRound],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
        {
          transaction: issueTransaction,
          args: [rawAssetId, rawInitialSupply, numberedPortfolioHolderKind],
        },
      ],
      fee: undefined,
      resolver: expect.objectContaining({ id: assetId }),
    });
  });

  it('should add an Asset creation transaction to the batch when reservationRequired is false', async () => {
    let proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });

    let result = await prepareCreateAsset.call(proc, {
      ...args,
      reservationRequired: false,
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTransaction,
          args: [rawName, rawIsDivisible, rawType, rawIdentifiers, rawFundingRound],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
      ],
      fee: undefined,
      resolver: expect.objectContaining({ id: assetId }),
    });

    proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Free,
      signingIdentity,
    });

    result = await prepareCreateAsset.call(proc, {
      ...args,
      reservationRequired: false,
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTransaction,
          fee: protocolFees[1],
          args: [rawName, rawIsDivisible, rawType, rawIdentifiers, rawFundingRound],
        },
        {
          transaction: registerUniqueTickerTx,
          args: [rawTicker],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
      ],
      resolver: expect.objectContaining({ id: assetId }),
    });
  });

  it('should add a document add transaction to the batch', async () => {
    const rawValue = dsMockUtils.createMockBytes('something');
    const rawTypeId = dsMockUtils.createMockU32(new BigNumber(10));
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: {
        rawValue,
        rawId: rawTypeId,
        isAlreadyCreated: true,
      },
      status: TickerReservationStatus.Free,
      signingIdentity,
    });
    const createAssetTx = dsMockUtils.createTxMock('asset', 'createAsset');
    const addDocumentsTx = dsMockUtils.createTxMock('asset', 'addDocuments');

    when(internalAssetTypeToAssetTypeSpy)
      .calledWith({ Custom: rawTypeId }, mockContext)
      .mockReturnValue(rawType);
    const result = await prepareCreateAsset.call(proc, {
      ...args,
      documents,
      reservationRequired: false,
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTx,
          args: [rawName, rawIsDivisible, rawType, rawIdentifiers, rawFundingRound],
          fee: protocolFees[1],
        },
        {
          transaction: registerUniqueTickerTx,
          args: [rawTicker],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
        {
          transaction: addDocumentsTx,
          feeMultiplier: new BigNumber(rawDocuments.length),
          args: [rawDocuments, rawAssetId],
        },
      ],
      resolver: expect.objectContaining({ id: assetId }),
    });
  });

  it('should add a set statistics transaction to the batch', async () => {
    const mockStatsBtree = dsMockUtils.createMockBtreeSet<PolymeshPrimitivesStatisticsStatType>([]);

    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: null,
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });
    const createAssetTx = dsMockUtils.createTxMock('asset', 'createAsset');
    const addStatsTx = dsMockUtils.createTxMock('statistics', 'setActiveAssetStats');
    const issuer = entityMockUtils.getIdentityInstance();
    statisticStatTypesToBtreeStatTypeSpy.mockReturnValue(mockStatsBtree);

    const result = await prepareCreateAsset.call(proc, {
      ...args,
      initialStatistics: [
        { type: StatType.Balance },
        { type: StatType.ScopedCount, claimIssuer: { claimType: ClaimType.Accredited, issuer } },
      ],
    });

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetTx,
          args: [rawName, rawIsDivisible, rawType, rawIdentifiers, rawFundingRound],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
        {
          transaction: addStatsTx,
          args: [rawAssetId, mockStatsBtree],
        },
      ],
      resolver: expect.objectContaining({ id: assetId }),
    });
  });

  it('should add a create asset with custom type transaction to the batch', async () => {
    const rawValue = dsMockUtils.createMockBytes('something');
    const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
      customTypeData: {
        rawId: dsMockUtils.createMockU32(),
        rawValue,
        isAlreadyCreated: false,
      },
      status: TickerReservationStatus.Reserved,
      signingIdentity,
    });
    const createAssetWithCustomTypeTx = dsMockUtils.createTxMock(
      'asset',
      'createAssetWithCustomType'
    );

    const result = await prepareCreateAsset.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: createAssetWithCustomTypeTx,
          args: [rawName, rawIsDivisible, rawValue, rawIdentifiers, rawFundingRound],
        },
        {
          transaction: linkTickerToAssetIdTx,
          args: [rawTicker, rawAssetId],
        },
      ],
      resolver: expect.objectContaining({ id: assetId }),
    });
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      let proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
        customTypeData: null,
        status: TickerReservationStatus.Reserved,
        signingIdentity,
      });

      let boundFunc = getAuthorization.bind(proc);

      let result = boundFunc(args);

      expect(result).toEqual({
        roles: [{ type: RoleType.TickerOwner, ticker }],
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.asset.CreateAsset, TxTags.asset.LinkTickerToAssetId],
        },
      });

      proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
        customTypeData: {
          rawId: dsMockUtils.createMockU32(),
          rawValue: dsMockUtils.createMockBytes('something'),
          isAlreadyCreated: false,
        },
        status: TickerReservationStatus.Reserved,
        signingIdentity,
      });

      boundFunc = getAuthorization.bind(proc);

      result = boundFunc({
        ...args,
        documents: [{ uri: 'www.doc.com', name: 'myDoc' }],
        initialSupply: new BigNumber(100),
        initialStatistics: [{ type: StatType.Count }],
      });

      expect(result).toEqual({
        roles: [{ type: RoleType.TickerOwner, ticker }],
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [
            TxTags.asset.CreateAssetWithCustomType,
            TxTags.asset.LinkTickerToAssetId,
            TxTags.asset.AddDocuments,
            TxTags.asset.Issue,
            TxTags.statistics.SetActiveAssetStats,
          ],
        },
      });

      proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
        customTypeData: {
          rawId: dsMockUtils.createMockU32(new BigNumber(10)),
          rawValue: dsMockUtils.createMockBytes('something'),
          isAlreadyCreated: true,
        },
        status: TickerReservationStatus.Reserved,
        signingIdentity,
      });

      boundFunc = getAuthorization.bind(proc);

      result = boundFunc({ ...args, documents: [] });

      expect(result).toEqual({
        roles: [{ type: RoleType.TickerOwner, ticker }],
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [TxTags.asset.CreateAsset, TxTags.asset.LinkTickerToAssetId],
        },
      });

      proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext, {
        customTypeData: {
          rawId: dsMockUtils.createMockU32(new BigNumber(10)),
          rawValue: dsMockUtils.createMockBytes('something'),
          isAlreadyCreated: true,
        },
        status: TickerReservationStatus.Free,
        signingIdentity,
      });

      boundFunc = getAuthorization.bind(proc);

      result = boundFunc({ ...args, documents: [], reservationRequired: false });

      expect(result).toEqual({
        permissions: {
          assets: [],
          portfolios: [],
          transactions: [
            TxTags.asset.CreateAsset,
            TxTags.asset.RegisterUniqueTicker,
            TxTags.asset.LinkTickerToAssetId,
          ],
        },
      });
    });
  });

  describe('prepareStorage', () => {
    beforeEach(() => {
      mockContext.getSigningIdentity.mockResolvedValue(signingIdentity);
    });

    it('should return the custom asset type ID and bytes representation along with ticker reservation status', async () => {
      const proc = procedureMockUtils.getInstance<Params, FungibleAsset, Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);

      // @ts-expect-error Testing with undefined values and duplicate property
      let result = await boundFunc({
        assetType: KnownAssetType.EquityCommon,
        ticker: undefined,
      } as Params);

      expect(result).toEqual({
        customTypeData: null,
        status: undefined,
        signingIdentity,
      });

      entityMockUtils.configureMocks({
        tickerReservationOptions: {
          details: {
            owner: entityMockUtils.getIdentityInstance(),
            expiryDate: null,
            status: TickerReservationStatus.Reserved,
          },
        },
      });

      result = await boundFunc({ assetType: KnownAssetType.EquityCommon, ticker } as Params);

      expect(result).toEqual({
        customTypeData: null,
        status: TickerReservationStatus.Reserved,
        signingIdentity,
      });

      const rawValue = dsMockUtils.createMockBytes('something');
      when(stringToBytesSpy).calledWith('something', mockContext).mockReturnValue(rawValue);
      let id = dsMockUtils.createMockU32();

      const customTypesMock = dsMockUtils.createQueryMock('asset', 'customTypesInverse', {
        returnValue: dsMockUtils.createMockOption(id),
      });

      result = await boundFunc({ assetType: 'something', ticker } as Params);

      expect(result).toEqual({
        customTypeData: {
          isAlreadyCreated: true,
          rawValue,
          rawId: id,
        },
        status: TickerReservationStatus.Reserved,
        signingIdentity,
      });

      id = dsMockUtils.createMockU32(new BigNumber(10));
      customTypesMock.mockResolvedValue(dsMockUtils.createMockOption(id));

      result = await boundFunc({ assetType: 'something', ticker } as Params);

      expect(result).toEqual({
        customTypeData: {
          rawValue,
          rawId: id,
          isAlreadyCreated: true,
        },
        status: TickerReservationStatus.Reserved,
        signingIdentity,
      });
    });
  });
});
