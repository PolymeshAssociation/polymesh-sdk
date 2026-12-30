import { StorageKey, u64 } from '@polkadot/types';
import { PolymeshPrimitivesIdentityId } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import * as holderHistoryModule from '~/api/entities/common/holderTransactionHistory';
import { Portfolios } from '~/api/entities/Identity/Portfolios';
import {
  Context,
  DefaultPortfolio,
  Identity,
  Namespace,
  NumberedPortfolio,
  PolymeshTransaction,
} from '~/internal';
import { portfoliosQuery } from '~/middleware/queries/portfolios';
import { AssetTransactionsOrderBy, PortfoliosOrderBy } from '~/middleware/types';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { HistoricHolderTransaction, ResultSet } from '~/types';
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
    let historySpy: jest.SpyInstance;
    const fakeResult = 'someHistory' as unknown as ResultSet<HistoricHolderTransaction>;

    beforeEach(() => {
      historySpy = jest
        .spyOn(holderHistoryModule, 'getHolderTransactionHistory')
        .mockResolvedValue(fakeResult);
    });

    afterEach(() => {
      historySpy.mockRestore();
    });

    it('should read the transactions with any holder of the Identity on either side', async () => {
      expect(await portfolios.getTransactionHistory()).toBe(fakeResult);
      expect(historySpy).toHaveBeenLastCalledWith(
        mockContext,
        { identityId: did, signer: undefined },
        {}
      );
    });

    it('should pass the signer, the Asset, the page and the order on', async () => {
      const opts = {
        ticker: 'SOME_TICKER',
        assetId: '',
        size: new BigNumber(10),
        start: new BigNumber(20),
        orderBy: AssetTransactionsOrderBy.IdAsc,
      };

      await portfolios.getTransactionHistory({ ...opts, signer: 'someSigner' });

      expect(historySpy).toHaveBeenLastCalledWith(
        mockContext,
        { identityId: did, signer: 'someSigner' },
        opts
      );
    });
  });

  describe('method: getSummaries & getCustodiedSummaries', () => {
    const createdEvent = {
      eventIdx: 1,
      block: { blockId: 5, hash: '0x05', datetime: '2026-01-01T00:00:00' },
    };

    beforeEach(() => {
      u64ToBigNumberSpy.mockReset();
    });

    it('should list the Portfolios the Identity owns', async () => {
      dsMockUtils.createApolloQueryMock(portfoliosQuery({ identityId: did }), {
        portfolios: {
          totalCount: 3,
          nodes: [
            { identityId: did, number: 0, name: null, custodianId: null, createdEvent },
            { identityId: did, number: 1, name: 'first', custodianId: 'otherDid', createdEvent },
          ],
        },
      });

      const { data, next, count } = await portfolios.getSummaries();

      expect(data[0]!.portfolio).toBeInstanceOf(DefaultPortfolio);
      expect(data[1]!.portfolio).toBeInstanceOf(NumberedPortfolio);
      expect(data.map(({ name, owner, custodian }) => [name, owner.did, custodian.did])).toEqual([
        [null, did, did],
        ['first', did, 'otherDid'],
      ]);
      expect(data[0]!.createdAt.blockNumber).toEqual(new BigNumber(5));
      expect(next).toEqual(new BigNumber(2));
      expect(count).toEqual(new BigNumber(3));
    });

    it('should list the Portfolios the Identity has custody of', async () => {
      dsMockUtils.createApolloQueryMock(
        portfoliosQuery(
          { custodianId: did, search: 'first' },
          new BigNumber(1),
          new BigNumber(0),
          PortfoliosOrderBy.NameAsc
        ),
        {
          portfolios: {
            totalCount: 1,
            nodes: [
              { identityId: 'owner', number: 1, name: 'first', custodianId: did, createdEvent },
            ],
          },
        }
      );

      const { data, next } = await portfolios.getCustodiedSummaries({
        search: 'first',
        size: new BigNumber(1),
        start: new BigNumber(0),
        orderBy: PortfoliosOrderBy.NameAsc,
      });

      expect(data[0]!.owner.did).toBe('owner');
      expect(data[0]!.custodian.did).toBe(did);
      expect(next).toBeNull();
    });

    it('should return an empty page when it has custody of none', async () => {
      dsMockUtils.createApolloQueryMock(portfoliosQuery({ custodianId: did }), {
        portfolios: { totalCount: 0, nodes: [] },
      });

      expect(await portfolios.getCustodiedSummaries()).toEqual({
        data: [],
        next: null,
        count: new BigNumber(0),
      });
    });
  });
});
