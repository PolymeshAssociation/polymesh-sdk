import {
  PalletAssetAssetDetails,
  PalletAssetTickerRegistration,
  PolymeshPrimitivesAssetAssetId,
} from '@polkadot/types/lookup';
import { Option } from '@polkadot/types-codec';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  Context,
  Entity,
  FungibleAsset,
  PolymeshError,
  PolymeshTransaction,
  TickerReservation,
} from '~/internal';
import { dsMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import {
  ErrorCode,
  KnownAssetType,
  SecurityIdentifierType,
  TickerReservationStatus,
  UnsubCallback,
} from '~/types';
import { hexToUuid } from '~/utils';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

describe('TickerReservation class', () => {
  const ticker = 'FAKE_TICKER';
  let assertTickerValidSpy: jest.SpyInstance;
  let context: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    assertTickerValidSpy = jest.spyOn(utilsInternalModule, 'assertTickerValid');
  });

  afterEach(() => {
    dsMockUtils.reset();
    procedureMockUtils.reset();
    context = dsMockUtils.getContextInstance();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    procedureMockUtils.cleanup();
  });

  it('should extend Entity', () => {
    expect(TickerReservation.prototype instanceof Entity).toBe(true);
  });

  describe('constructor', () => {
    it('should throw an error if the supplied ticker is invalid', () => {
      assertTickerValidSpy.mockImplementation(() => {
        throw new Error('err');
      });

      expect(() => new TickerReservation({ ticker: 'some_ticker' }, context)).toThrow();

      jest.restoreAllMocks();
    });

    it('should assign ticker to instance', () => {
      const tickerReservation = new TickerReservation({ ticker }, context);

      expect(tickerReservation.ticker).toBe(ticker);
    });
  });

  describe('method: isUniqueIdentifiers', () => {
    it('should return true if the object conforms to the interface', () => {
      expect(TickerReservation.isUniqueIdentifiers({ ticker: 'SOME_TICKER' })).toBe(true);
      expect(TickerReservation.isUniqueIdentifiers({})).toBe(false);
      expect(TickerReservation.isUniqueIdentifiers({ ticker: 3 })).toBe(false);
    });
  });

  describe('method: details', () => {
    let queryMultiMock: jest.Mock;

    const registeredTo = (did: string): Option<PalletAssetTickerRegistration> =>
      dsMockUtils.createMockOption(
        dsMockUtils.createMockTickerRegistration({
          owner: dsMockUtils.createMockIdentityId(did),
          expiry: dsMockUtils.createMockOption(),
        })
      );

    const ownedBy = (did: string): Option<PalletAssetAssetDetails> =>
      dsMockUtils.createMockOption(
        dsMockUtils.createMockSecurityToken({
          ownerDid: dsMockUtils.createMockIdentityId(did),
          assetType: dsMockUtils.createMockAssetType('EquityCommon'),
          divisible: dsMockUtils.createMockBool(true),
          totalSupply: dsMockUtils.createMockBalance(new BigNumber(1000)),
        })
      );

    beforeEach(() => {
      dsMockUtils.createQueryMock('asset', 'uniqueTickerRegistration');
      dsMockUtils.createQueryMock('asset', 'assets');
      dsMockUtils
        .createQueryMock('asset', 'tickerAssetId')
        .mockResolvedValue(
          dsMockUtils.createMockOption(
            dsMockUtils.createMockAssetId('0x12341234123412341234123412341234')
          )
        );
      queryMultiMock = dsMockUtils.getQueryMultiMock();
    });

    it('should return details for a free ticker', async () => {
      const tickerReservation = new TickerReservation({ ticker }, context);

      queryMultiMock.mockResolvedValue([
        dsMockUtils.createMockOption(),
        dsMockUtils.createMockOption(),
      ]);

      const details = await tickerReservation.details();

      expect(details).toMatchObject({
        owner: null,
        expiryDate: null,
        status: TickerReservationStatus.Free,
      });
    });

    it('should return details for a reserved ticker', async () => {
      const ownerDid = 'someDid';
      const expiryDate = new Date(Date.now() + 100000);

      const tickerReservation = new TickerReservation({ ticker }, context);

      queryMultiMock.mockResolvedValue([
        dsMockUtils.createMockOption(
          dsMockUtils.createMockTickerRegistration({
            owner: dsMockUtils.createMockIdentityId(ownerDid),
            expiry: dsMockUtils.createMockOption(
              dsMockUtils.createMockMoment(new BigNumber(expiryDate.getTime()))
            ),
          })
        ),
        dsMockUtils.createMockOption(),
      ]);

      const details = await tickerReservation.details();

      expect(details).toMatchObject({
        owner: { did: ownerDid },
        expiryDate,
        status: TickerReservationStatus.Reserved,
      });
    });

    it('should return details for a permanently reserved ticker', async () => {
      const ownerDid = 'someDid';
      const expiryDate = null;

      const tickerReservation = new TickerReservation({ ticker }, context);

      queryMultiMock.mockResolvedValue([
        dsMockUtils.createMockOption(
          dsMockUtils.createMockTickerRegistration({
            owner: dsMockUtils.createMockIdentityId(ownerDid),
            expiry: dsMockUtils.createMockOption(), // null expiry
          })
        ),
        dsMockUtils.createMockOption(),
      ]);

      const details = await tickerReservation.details();

      expect(details).toMatchObject({
        owner: { did: ownerDid },
        expiryDate,
        status: TickerReservationStatus.Reserved,
      });
    });

    it('should return details for a ticker for which a reservation expired', async () => {
      const ownerDid = 'someDid';
      const expiryDate = new Date(Date.now() - 100000);

      const tickerReservation = new TickerReservation({ ticker }, context);

      queryMultiMock.mockResolvedValue([
        dsMockUtils.createMockOption(
          dsMockUtils.createMockTickerRegistration({
            owner: dsMockUtils.createMockIdentityId(ownerDid),
            expiry: dsMockUtils.createMockOption(
              dsMockUtils.createMockMoment(new BigNumber(expiryDate.getTime()))
            ),
          })
        ),
        dsMockUtils.createMockOption(),
      ]);

      const details = await tickerReservation.details();

      expect(details).toMatchObject({
        owner: { did: ownerDid },
        expiryDate,
        status: TickerReservationStatus.Free,
      });
    });

    describe('for a ticker linked to an Asset', () => {
      const expiryDate = null;
      const assetId = '12341234-1234-1234-1234-123412341234';

      it('should return the owner of both', async () => {
        const tickerReservation = new TickerReservation({ ticker }, context);

        queryMultiMock.mockResolvedValue([registeredTo('someDid'), ownedBy('someDid')]);

        const details = await tickerReservation.details();

        expect(details).toMatchObject({
          owner: { did: 'someDid' },
          expiryDate,
          status: TickerReservationStatus.AssetCreated,
          assetId,
          assetOwner: { did: 'someDid' },
        });
      });

      it('should tell the Identity the ticker is registered to from the owner of the Asset', async () => {
        const tickerReservation = new TickerReservation({ ticker }, context);

        queryMultiMock.mockResolvedValue([registeredTo('agentDid'), ownedBy('assetOwnerDid')]);

        const details = await tickerReservation.details();

        expect(details).toMatchObject({
          owner: { did: 'agentDid' },
          expiryDate,
          status: TickerReservationStatus.AssetCreated,
          assetId,
          assetOwner: { did: 'assetOwnerDid' },
        });
      });
    });

    describe('subscription', () => {
      type Values = [
        Option<PalletAssetTickerRegistration>,
        Option<PolymeshPrimitivesAssetAssetId>,
        Option<PalletAssetAssetDetails>
      ];

      const firstId = '0x11111111111111111111111111111111';
      const secondId = '0x22222222222222222222222222222222';

      const rawLink = (id: string): Option<PolymeshPrimitivesAssetAssetId> =>
        dsMockUtils.createMockOption(dsMockUtils.createMockAssetId(id));
      const rawNone = dsMockUtils.createMockOption<never>();

      // every subscription opened, in order
      let subscriptions: { emit: (values: Values) => void; unsub: jest.Mock }[];
      let callback: jest.Mock;

      const flush = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

      const subscribe = (
        initialLink: Option<PolymeshPrimitivesAssetAssetId>
      ): Promise<UnsubCallback> => {
        dsMockUtils.createQueryMock('asset', 'tickerAssetId').mockResolvedValue(initialLink);

        return new TickerReservation({ ticker }, context).details(callback);
      };

      beforeEach(() => {
        subscriptions = [];
        callback = jest.fn();

        queryMultiMock.mockImplementation((_, emit) => {
          const unsub = jest.fn();
          subscriptions.push({ emit, unsub });

          return Promise.resolve(unsub);
        });
      });

      it('should report the details as they change, until unsubscribed', async () => {
        const unsub = await subscribe(rawNone);

        subscriptions[0]!.emit([rawNone, rawNone, rawNone]);

        expect(callback).toHaveBeenLastCalledWith({
          owner: null,
          expiryDate: null,
          status: TickerReservationStatus.Free,
        });

        subscriptions[0]!.emit([registeredTo('someDid'), rawNone, rawNone]);

        expect(callback).toHaveBeenLastCalledWith(
          expect.objectContaining({ status: TickerReservationStatus.Reserved })
        );

        unsub();
        await flush();

        expect(subscriptions).toHaveLength(1);
        expect(subscriptions[0]!.unsub).toHaveBeenCalledTimes(1);

        subscriptions[0]!.emit([rawNone, rawNone, rawNone]);

        expect(callback).toHaveBeenCalledTimes(2);
      });

      it('should report a ticker as free once it is unlinked from its Asset', async () => {
        await subscribe(rawLink(firstId));

        subscriptions[0]!.emit([registeredTo('agentDid'), rawLink(firstId), ownedBy('ownerDid')]);

        expect(callback).toHaveBeenLastCalledWith(
          expect.objectContaining({
            status: TickerReservationStatus.AssetCreated,
            assetId: hexToUuid(firstId),
          })
        );

        // the Asset is still there
        subscriptions[0]!.emit([rawNone, rawNone, ownedBy('ownerDid')]);
        subscriptions[0]!.emit([rawNone, rawNone, ownedBy('otherDid')]);
        await flush();

        expect(callback).toHaveBeenCalledTimes(1);
        expect(subscriptions).toHaveLength(2);
        expect(subscriptions[0]!.unsub).toHaveBeenCalledTimes(1);

        subscriptions[1]!.emit([rawNone, rawNone, rawNone]);

        expect(callback).toHaveBeenCalledTimes(2);
        expect(callback).toHaveBeenLastCalledWith({
          owner: null,
          expiryDate: null,
          status: TickerReservationStatus.Free,
        });
      });

      it('should follow the ticker to the Asset it is linked to', async () => {
        await subscribe(rawNone);

        subscriptions[0]!.emit([registeredTo('someDid'), rawLink(secondId), rawNone]);
        await flush();
        subscriptions[1]!.emit([registeredTo('someDid'), rawLink(secondId), ownedBy('ownerDid')]);

        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith({
          owner: expect.objectContaining({ did: 'someDid' }),
          expiryDate: null,
          status: TickerReservationStatus.AssetCreated,
          assetId: hexToUuid(secondId),
          assetOwner: expect.objectContaining({ did: 'ownerDid' }),
        });
      });

      it('should stop the new subscription if unsubscribed while it is being made', async () => {
        const unsub = await subscribe(rawLink(firstId));

        let open: (unsubscribe: UnsubCallback) => void;
        queryMultiMock.mockReturnValueOnce(
          new Promise(resolve => {
            open = resolve;
          })
        );

        subscriptions[0]!.emit([rawNone, rawNone, ownedBy('ownerDid')]);
        await flush();
        unsub();

        const stop = jest.fn();
        open!(stop);
        await flush();

        expect(subscriptions[0]!.unsub).toHaveBeenCalledTimes(1);
        expect(stop).toHaveBeenCalledTimes(1);

        const [, emit] = queryMultiMock.mock.calls[1]!;
        emit([rawNone, rawNone, rawNone]);

        expect(callback).not.toHaveBeenCalled();
      });

      describe('when the new subscription fails', () => {
        beforeEach(() => {
          jest.useFakeTimers({ doNotFake: ['setImmediate'] });
        });

        afterEach(() => {
          jest.useRealTimers();
        });

        const failToFollow = async (): Promise<UnsubCallback> => {
          const unsub = await subscribe(rawLink(firstId));

          queryMultiMock.mockRejectedValueOnce(new Error('WebSocket is not connected'));
          subscriptions[0]!.emit([rawNone, rawNone, ownedBy('ownerDid')]);
          await flush();

          expect(subscriptions).toHaveLength(1);

          return unsub;
        };

        it('should try again, and follow a link that changed in the meantime', async () => {
          await failToFollow();

          await jest.advanceTimersByTimeAsync(3000);

          expect(subscriptions).toHaveLength(2);

          subscriptions[1]!.emit([registeredTo('someDid'), rawLink(secondId), rawNone]);
          await flush();
          subscriptions[2]!.emit([registeredTo('someDid'), rawLink(secondId), ownedBy('newDid')]);

          expect(callback).toHaveBeenCalledTimes(1);
          expect(callback).toHaveBeenCalledWith(
            expect.objectContaining({
              status: TickerReservationStatus.AssetCreated,
              assetId: hexToUuid(secondId),
            })
          );
          expect(subscriptions.map(({ unsub }) => unsub.mock.calls.length)).toEqual([1, 1, 0]);
        });

        it('should not try again once the client is disconnected', async () => {
          const unsub = await failToFollow();
          const attempts = queryMultiMock.mock.calls.length;

          queryMultiMock.mockRejectedValue(
            new PolymeshError({ code: ErrorCode.FatalError, message: 'Client disconnected' })
          );
          await jest.advanceTimersByTimeAsync(9000);
          unsub();

          expect(queryMultiMock).toHaveBeenCalledTimes(attempts + 1);
          expect(jest.getTimerCount()).toBe(0);
        });

        it('should not try again once unsubscribed', async () => {
          const unsub = await failToFollow();

          unsub();
          await jest.advanceTimersByTimeAsync(3000);

          expect(subscriptions).toHaveLength(1);
          expect(subscriptions[0]!.unsub).toHaveBeenCalledTimes(1);
        });
      });
    });
  });

  describe('method: extend', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const tickerReservation = new TickerReservation({ ticker }, context);

      const args = {
        ticker,
        extendPeriod: true,
      };

      const expectedTransaction =
        'someTransaction' as unknown as PolymeshTransaction<TickerReservation>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await tickerReservation.extend();

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: createAsset', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const tickerReservation = new TickerReservation({ ticker }, context);

      const args = {
        ticker,
        name: 'TEST',
        totalSupply: new BigNumber(100),
        isDivisible: true,
        assetType: KnownAssetType.EquityCommon,
        securityIdentifiers: [{ type: SecurityIdentifierType.Isin, value: '12345' }],
        fundingRound: 'Series A',
        requireInvestorUniqueness: false,
        reservationRequired: true,
      };

      const expectedTransaction =
        'someTransaction' as unknown as PolymeshTransaction<FungibleAsset>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await tickerReservation.createAsset(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: transferOwnership', () => {
    it('should prepare the procedure with the correct arguments and context, and return the resulting transaction', async () => {
      const tickerReservation = new TickerReservation({ ticker }, context);
      const target = 'someOtherDid';
      const expiry = new Date('10/10/2022');

      const args = {
        ticker,
        target,
        expiry,
      };

      const expectedTransaction =
        'someTransaction' as unknown as PolymeshTransaction<FungibleAsset>;

      when(procedureMockUtils.getPrepareMock())
        .calledWith({ args, transformer: undefined }, context, {})
        .mockResolvedValue(expectedTransaction);

      const tx = await tickerReservation.transferOwnership(args);

      expect(tx).toBe(expectedTransaction);
    });
  });

  describe('method: exists', () => {
    it('should return whether the Reservation exists', async () => {
      const tickerRes = new TickerReservation({ ticker: 'SOME_TICKER' }, context);

      dsMockUtils.createQueryMock('asset', 'uniqueTickerRegistration', {
        size: new BigNumber(10),
      });

      let result = await tickerRes.exists();
      expect(result).toBe(true);

      dsMockUtils.createQueryMock('asset', 'uniqueTickerRegistration', {
        size: new BigNumber(0),
      });

      result = await tickerRes.exists();
      expect(result).toBe(false);
    });
  });

  describe('method: toHuman', () => {
    it('should return a human readable version of the entity', () => {
      const tickerRes = new TickerReservation({ ticker: 'SOME_TICKER' }, context);

      expect(tickerRes.toHuman()).toBe('SOME_TICKER');
    });
  });
});
