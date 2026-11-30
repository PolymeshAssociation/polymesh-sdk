import { StorageKey, u64 } from '@polkadot/types';
import { PolymeshPrimitivesIdentityId } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import * as settlementHistoryModule from '~/api/entities/common/settlementHistory';
import { Portfolios } from '~/api/entities/Identity/Portfolios';
import {
  Context,
  DefaultPortfolio,
  Identity,
  Namespace,
  NumberedPortfolio,
  PolymeshTransaction,
} from '~/internal';
import { portfoliosMovementsQuery } from '~/middleware/queries/portfolios';
import { settlementsForAllPortfoliosQuery } from '~/middleware/queries/settlements';
import { InstructionStatusEnum, LegTypeEnum } from '~/middleware/types';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { FungibleLeg, SettlementDirectionEnum } from '~/types';
import { tuple } from '~/types/utils';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/NumberedPortfolio',
  require('~/testUtils/mocks/entities').mockNumberedPortfolioModule(
    '~/api/entities/NumberedPortfolio'
  )
);
jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

describe('Portfolios class', () => {
  const did = 'someDid';
  const rawIdentityId = dsMockUtils.createMockIdentityId(did);
  const numberedPortfolioId = new BigNumber(1);
  const rawNumberedPortfolioId = dsMockUtils.createMockU64(numberedPortfolioId);
  let mockContext: Mocked<Context>;
  let stringToIdentityIdSpy: jest.SpyInstance<PolymeshPrimitivesIdentityId, [string, Context]>;
  let u64ToBigNumberSpy: jest.SpyInstance<BigNumber, [u64]>;
  let portfolios: Portfolios;
  let identity: Identity;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    procedureMockUtils.initMocks();
    stringToIdentityIdSpy = jest.spyOn(utilsConversionModule, 'stringToIdentityId');
    u64ToBigNumberSpy = jest.spyOn(utilsConversionModule, 'u64ToBigNumber');
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    identity = new Identity({ did }, mockContext);
    portfolios = new Portfolios(identity, mockContext);
  });

  afterEach(() => {
    entityMockUtils.reset();
    dsMockUtils.reset();
    procedureMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    procedureMockUtils.cleanup();
  });

  it('should extend namespace', () => {
    expect(Portfolios.prototype).toBeInstanceOf(Namespace);
  });

  describe('method: getPortfolios', () => {
    it('should retrieve all the portfolios for the Identity', async () => {
      dsMockUtils.createQueryMock('portfolio', 'portfolios', {
        entries: [
          tuple(
            [dsMockUtils.createMockIdentityId(did), rawNumberedPortfolioId],
            dsMockUtils.createMockBytes()
          ),
        ],
      });

      when(stringToIdentityIdSpy).calledWith(did, mockContext).mockReturnValue(rawIdentityId);
      u64ToBigNumberSpy.mockReturnValue(numberedPortfolioId);

      const result = await portfolios.getPortfolios();
      expect(result).toHaveLength(2);
      expect(result[0] instanceof DefaultPortfolio).toBe(true);
      expect(result[1] instanceof NumberedPortfolio).toBe(true);
      expect(result[0].owner.did).toEqual(did);
      expect(result[1]!.id).toEqual(numberedPortfolioId);
    });
  });

  describe('method: getCustodiedPortfolios', () => {
    it('should retrieve all the Portfolios custodied by the Identity', async () => {
      dsMockUtils.createQueryMock('portfolio', 'portfoliosInCustody');

      const entries = [
        tuple(
          {
            args: [
              rawIdentityId,
              dsMockUtils.createMockPortfolioId({
                did: rawIdentityId,
                kind: dsMockUtils.createMockPortfolioKind('Default'),
              }),
            ],
          } as unknown as StorageKey,
          dsMockUtils.createMockBool(true)
        ),
        tuple(
          {
            args: [
              rawIdentityId,
              dsMockUtils.createMockPortfolioId({
                did: rawIdentityId,
                kind: dsMockUtils.createMockPortfolioKind({ User: rawNumberedPortfolioId }),
              }),
            ],
          } as unknown as StorageKey,
          dsMockUtils.createMockBool(true)
        ),
      ];

      jest
        .spyOn(utilsInternalModule, 'requestPaginated')
        .mockResolvedValue({ entries, lastKey: null });

      when(stringToIdentityIdSpy).calledWith(did, mockContext).mockReturnValue(rawIdentityId);
      u64ToBigNumberSpy.mockReturnValue(numberedPortfolioId);

      const { data } = await portfolios.getCustodiedPortfolios();
      expect(data).toHaveLength(2);
      expect(data[0] instanceof DefaultPortfolio).toBe(true);
      expect(data[1] instanceof NumberedPortfolio).toBe(true);
      expect(data[0]!.owner.did).toEqual(did);
      expect((data[1] as NumberedPortfolio).id).toEqual(numberedPortfolioId);
    });
  });

  describe('method: getPortfolio', () => {
    it('should return the default portfolio for the signing Identity', async () => {
      const result = await portfolios.getPortfolio();
      expect(result instanceof DefaultPortfolio).toBe(true);
      expect(result.owner.did).toEqual(did);
    });

    it('should return a numbered portfolio', async () => {
      const portfolioId = new BigNumber(1);

      const result = await portfolios.getPortfolio({ portfolioId });

      expect(result instanceof NumberedPortfolio).toBe(true);
      expect(result.id).toEqual(portfolioId);
    });

    it("should throw an error if a numbered portfolio doesn't exist", () => {
      const portfolioId = new BigNumber(1);

      entityMockUtils.configureMocks({
        numberedPortfolioOptions: {
          exists: false,
        },
      });

      return expect(portfolios.getPortfolio({ portfolioId })).rejects.toThrow(
        "The Portfolio doesn't exist"
      );
    });
  });

  describe('method: getPortfolioByName', () => {
    it('should return a numbered portfolio', async () => {
      const portfolioId = new BigNumber(1);

      dsMockUtils.createQueryMock('portfolio', 'nameToNumber', {
        returnValue: dsMockUtils.createMockOption(dsMockUtils.createMockU64(portfolioId)),
      });

      const result = await portfolios.getPortfolioByName({ name: 'PF-1' });

      expect(result instanceof NumberedPortfolio).toBe(true);
      expect(result.id).toEqual(portfolioId);
    });

    it("should throw an error if a numbered portfolio doesn't exist with given name", () => {
      dsMockUtils.createQueryMock('portfolio', 'nameToNumber', {
        returnValue: dsMockUtils.createMockOption(),
      });

      return expect(portfolios.getPortfolioByName({ name: 'PF-2' })).rejects.toThrow(
        "No Portfolio exists with the name 'PF-2'"
      );
    });
  });

  describe('method: delete', () => {
    it('should prepare the procedure and return the resulting transaction', async () => {
      const portfolioId = new BigNumber(5);
      const expectedTransaction = 'someTransaction' as unknown as PolymeshTransaction<void>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args: { id: portfolioId, did }, transformer: undefined }, mockContext, {})
        .mockResolvedValue(expectedTransaction);

      let tx = await portfolios.delete({ portfolio: portfolioId });

      expect(tx).toBe(expectedTransaction);

      tx = await portfolios.delete({
        portfolio: new NumberedPortfolio({ id: portfolioId, did }, mockContext),
      });

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: getTransactionHistory', () => {
    const account = 'someAccount';

    const blockNumber1 = new BigNumber(1);
    const blockNumber2 = new BigNumber(2);

    const blockHash1 = 'someHash';
    const blockHash2 = 'otherHash';
    const blockHash3 = 'hash3';

    const assetId1 = '0x11111111111181111111111111111111';
    const ticker1 = 'TICKER_1';
    const assetId2 = '0x22222222222222222222222222222222';
    const ticker2 = 'TICKER_2';

    const amount1 = new BigNumber(1000);
    const amount2 = new BigNumber(2000);

    const portfolioDid1 = 'portfolioDid1';
    const portfolioNumber1 = '0';

    const portfolioDid2 = 'someDid';
    const portfolioNumber2 = '1';

    const portfolioId2 = new BigNumber(portfolioNumber2);

    afterAll(() => {
      jest.restoreAllMocks();
    });

    it('should return a list of transactions', async () => {
      const getAssetIdFromMiddlewareSpy = jest.spyOn(
        utilsInternalModule,
        'getAssetIdFromMiddleware'
      );
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId1).mockReturnValue(assetId1);
      when(getAssetIdFromMiddlewareSpy).calledWith(assetId2).mockReturnValue(assetId2);

      const legs1 = [
        {
          legType: LegTypeEnum.Fungible,
          assetId: assetId1,
          ticker: ticker1,
          amount: amount1,
          direction: SettlementDirectionEnum.Incoming,
          addresses: ['5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'],
          fromPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
          fromId: portfolioDid1,
          toPortfolioId: `${did}/${portfolioNumber2}`,
          toId: did,
        },
      ];
      const legs2 = [
        {
          legType: LegTypeEnum.Fungible,
          assetId: assetId2,
          ticker: ticker2,
          amount: amount2,
          direction: SettlementDirectionEnum.Outgoing,
          addresses: ['5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'],
          fromPortfolioId: `${did}/${portfolioNumber2}`,
          fromId: did,
          toPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
          toId: portfolioDid1,
        },
      ];

      const legs3 = [
        {
          legType: LegTypeEnum.Fungible,
          assetId: assetId2,
          ticker: ticker2,
          amount: amount2,
          direction: SettlementDirectionEnum.None,
          addresses: ['5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'],
          fromPortfolioId: `${did}/${portfolioNumber2}`,
          fromId: did,
          toPortfolioId: `${did}/${portfolioNumber1}`,
          toId: did,
        },
      ];

      const legs4 = [
        {
          legType: LegTypeEnum.Fungible,
          assetId: assetId2,
          ticker: ticker2,
          amount: amount2,
          direction: SettlementDirectionEnum.None,
          addresses: ['5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'],
          fromPortfolioId: `${did}/${portfolioNumber1}`,
          fromId: did,
          toPortfolioId: `${did}/${portfolioNumber1}`,
          toId: did,
        },
      ];

      const settlementsResponse = {
        nodes: [
          {
            id: '0000000001',
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: blockNumber1.toNumber(),
                hash: blockHash1,
              },
            },
            status: InstructionStatusEnum.Executed,
            legs: { nodes: legs1, totalCount: legs1.length },
          },
          {
            id: '0000000002',
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: blockNumber2.toNumber(),
                hash: blockHash2,
              },
            },
            status: InstructionStatusEnum.Executed,
            legs: { nodes: legs2, totalCount: legs2.length },
          },
          {
            id: '0000000003',
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: blockNumber2.toNumber(),
                hash: blockHash3,
              },
            },
            status: InstructionStatusEnum.Executed,
            legs: { nodes: legs3, totalCount: legs3.length },
          },
          {
            id: '0000000004',
            createdEvent: {
              eventIdx: 0,
              block: {
                blockId: blockNumber2.toNumber(),
                hash: blockHash3,
              },
            },
            status: InstructionStatusEnum.Executed,
            legs: { nodes: legs4, totalCount: legs4.length },
          },
        ],
        totalCount: 4,
      };

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: settlementsForAllPortfoliosQuery(
            {
              identityId: did,
              address: account,
              assetId: '0x12341234123412341234123412341234',
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            instructions: settlementsResponse,
          },
        },
        {
          query: portfoliosMovementsQuery(
            {
              identityId: did,
              address: account,
              assetId: '0x12341234123412341234123412341234',
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            assetTransactions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
      ]);

      const getAssetIdForMiddlewareSpy = jest.spyOn(utilsInternalModule, 'getAssetIdForMiddleware');
      when(getAssetIdForMiddlewareSpy)
        .calledWith('0x12341234123412341234123412341234', mockContext)
        .mockResolvedValue('0x12341234123412341234123412341234');

      let result = await identity.portfolios.getTransactionHistory({
        account,
        assetId: '0x12341234123412341234123412341234',
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[1]!.blockNumber).toEqual(blockNumber2);
      expect(result.data[0]!.blockHash).toBe(blockHash1);
      expect(result.data[1]!.blockHash).toBe(blockHash2);
      expect((result.data[0]!.legs[0] as FungibleLeg).asset.id).toBe(assetId1);
      expect((result.data[1]!.legs[0] as FungibleLeg).asset.id).toBe(assetId2);
      expect((result.data[0]!.legs[0] as FungibleLeg).amount).toEqual(amount1.div(Math.pow(10, 6)));
      expect((result.data[1]!.legs[0] as FungibleLeg).amount).toEqual(amount2.div(Math.pow(10, 6)));
      expect(((result.data[0]!.legs[0] as FungibleLeg).from as DefaultPortfolio).owner.did).toBe(
        portfolioDid1
      );
      expect(((result.data[0]!.legs[0] as FungibleLeg).to as NumberedPortfolio).owner.did).toBe(
        portfolioDid2
      );
      expect((result.data[0]!.legs[0]!.to as NumberedPortfolio).id).toEqual(portfolioId2);
      expect(((result.data[1]!.legs[0] as FungibleLeg).from as NumberedPortfolio).owner.did).toBe(
        portfolioDid2
      );
      expect((result.data[1]!.legs[0]!.from as NumberedPortfolio).id).toEqual(portfolioId2);
      expect(((result.data[1]!.legs[0] as FungibleLeg).to as DefaultPortfolio).owner.did).toBe(
        portfolioDid1
      );
      expect(result.data[2]!.legs[0]!.direction).toEqual(SettlementDirectionEnum.None);
      expect(result.data[3]!.legs[0]!.direction).toEqual(SettlementDirectionEnum.None);

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: settlementsForAllPortfoliosQuery(
            {
              identityId: did,
              assetId: '0x12341234123412341234123412341234',
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            instructions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
        {
          query: portfoliosMovementsQuery(
            {
              identityId: did,
              assetId: '0x12341234123412341234123412341234',
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            assetTransactions: {
              nodes: [
                {
                  createdEvent: {
                    eventIdx: 0,
                    block: {
                      blockId: blockNumber1.toNumber(),
                      hash: 'someHash',
                    },
                  },
                  assetId: assetId2,
                  amount: amount2,
                  address: '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY',
                  fromPortfolioId: `${portfolioDid1}/${portfolioNumber1}`,
                  toPortfolioId: `${portfolioDid1}/${portfolioNumber2}`,
                },
              ],
              totalCount: 1,
            },
          },
        },
      ]);

      when(getAssetIdForMiddlewareSpy)
        .calledWith('SOME_TICKER', mockContext)
        .mockResolvedValue('0x12341234123412341234123412341234');

      result = await identity.portfolios.getTransactionHistory({
        ticker: 'SOME_TICKER',
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[0]!.blockHash).toBe(blockHash1);
      expect((result.data[0]!.legs[0] as FungibleLeg).asset.id).toBe(assetId2);
      expect((result.data[0]!.legs[0] as FungibleLeg).amount).toEqual(amount2.div(Math.pow(10, 6)));
      expect(((result.data[0]!.legs[0] as FungibleLeg).from as DefaultPortfolio).owner.did).toBe(
        portfolioDid1
      );
      expect(((result.data[0]!.legs[0] as FungibleLeg).to as NumberedPortfolio).owner.did).toBe(
        portfolioDid1
      );
      expect((result.data[0]!.legs[0]!.to as NumberedPortfolio).id).toEqual(portfolioId2);

      dsMockUtils.createApolloMultipleQueriesMock([
        {
          query: settlementsForAllPortfoliosQuery(
            {
              identityId: did,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            instructions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
        {
          query: portfoliosMovementsQuery(
            {
              identityId: did,
            },
            new BigNumber(25),
            new BigNumber(0)
          ),
          returnData: {
            assetTransactions: {
              nodes: [],
              totalCount: 0,
            },
          },
        },
      ]);
      await expect(identity.portfolios.getTransactionHistory()).resolves.not.toThrow();
    });

    it('should filter by the ticker when the Asset ID is empty', async () => {
      const getSettlementHistorySpy = jest
        .spyOn(settlementHistoryModule, 'getSettlementHistory')
        .mockResolvedValue({ data: [], next: null });
      const getAssetIdForMiddlewareSpy = jest
        .spyOn(utilsInternalModule, 'getAssetIdForMiddleware')
        .mockResolvedValue('0x1234');

      await identity.portfolios.getTransactionHistory({ assetId: '', ticker: 'SOME_TICKER' });

      expect(getAssetIdForMiddlewareSpy).toHaveBeenCalledWith('SOME_TICKER', mockContext);
      expect(
        getSettlementHistorySpy.mock.calls[0]![1].instructions(new BigNumber(100), new BigNumber(0))
      ).toEqual(
        settlementsForAllPortfoliosQuery(
          { identityId: did, assetId: '0x1234' },
          new BigNumber(100),
          new BigNumber(0)
        )
      );

      getSettlementHistorySpy.mockRestore();
      getAssetIdForMiddlewareSpy.mockRestore();
    });
  });
});
