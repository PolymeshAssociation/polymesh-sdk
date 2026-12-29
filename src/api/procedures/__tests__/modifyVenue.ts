import BigNumber from 'bignumber.js';

import {
  getAuthorization,
  Params,
  prepareModifyVenue,
  prepareStorage,
  Storage,
} from '~/api/procedures/modifyVenue';
import { Context, Venue } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { RoleType, TxTags, VenueType } from '~/types';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Venue',
  require('~/testUtils/mocks/entities').mockVenueModule('~/api/entities/Venue')
);

describe('modifyVenue procedure', () => {
  let mockContext: Mocked<Context>;
  let venueId: BigNumber;

  let venue: Venue;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    venueId = new BigNumber(1);
  });

  beforeEach(() => {
    entityMockUtils.configureMocks();
    mockContext = dsMockUtils.getContextInstance();

    venue = entityMockUtils.getVenueInstance({ id: venueId });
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

  it('should throw an error if none of the values change', () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {});

    expect(() => prepareModifyVenue.call(proc, { venue, description: 'someDescription' })).toThrow(
      'The Venue already has the given values'
    );
  });

  it('should add an update venue transaction to the batch', async () => {
    const description = 'someDetails';
    const type = VenueType.Exchange;

    const rawDetails = dsMockUtils.createMockBytes(description);
    const rawType = dsMockUtils.createMockVenueType(type);
    const rawId = dsMockUtils.createMockU64(venueId);

    const args = {
      venue,
      description,
      type,
    };

    jest.spyOn(utilsConversionModule, 'bigNumberToU64').mockReturnValue(rawId);
    jest.spyOn(utilsConversionModule, 'stringToBytes').mockReturnValue(rawDetails);
    jest.spyOn(utilsConversionModule, 'venueTypeToMeshVenueType').mockReturnValue(rawType);

    const updateVenueDetailsTransaction = dsMockUtils.createTxMock(
      'settlement',
      'updateVenueDetails'
    );
    const updateVenueTypeTransaction = dsMockUtils.createTxMock('settlement', 'updateVenueType');
    let proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      description,
      type,
    });

    let result = await prepareModifyVenue.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: updateVenueDetailsTransaction,
          args: [rawId, rawDetails],
        },
        {
          transaction: updateVenueTypeTransaction,
          args: [rawId, rawType],
        },
      ],
      resolver: undefined,
    });

    proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, { type });
    result = await prepareModifyVenue.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: updateVenueTypeTransaction,
          args: [rawId, rawType],
        },
      ],
      resolver: undefined,
    });

    proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, { description });
    result = await prepareModifyVenue.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: updateVenueDetailsTransaction,
          args: [rawId, rawDetails],
        },
      ],
      resolver: undefined,
    });
  });

  describe('prepareStorage', () => {
    const details = { description: 'someDescription', type: VenueType.Exchange };

    it('should return only the values that change', async () => {
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);
      const boundFunc = prepareStorage.bind(proc);
      const currentVenue = entityMockUtils.getVenueInstance({ id: venueId, details });

      await expect(boundFunc({ venue: currentVenue, ...details })).resolves.toEqual({});
      await expect(
        boundFunc({ venue: currentVenue, ...details, type: VenueType.Distribution })
      ).resolves.toEqual({ type: VenueType.Distribution });
      await expect(
        boundFunc({ venue: currentVenue, ...details, description: 'newDescription' })
      ).resolves.toEqual({ description: 'newDescription' });
    });

    it('should clear the description when given an empty one', async () => {
      const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext);

      await expect(
        prepareStorage.call(proc, {
          venue: entityMockUtils.getVenueInstance({ id: venueId, details }),
          description: '',
        })
      ).resolves.toEqual({ description: '' });
    });
  });

  describe('getAuthorization', () => {
    const getPermissions = (storage: Storage): ReturnType<typeof getAuthorization> =>
      getAuthorization.call(
        procedureMockUtils.getInstance<Params, void, Storage>(mockContext, storage),
        { venue, description: 'someDescription', type: VenueType.Distribution }
      );

    it('should only require the permissions for the values that change', () => {
      const roles = [{ type: RoleType.VenueOwner, venueId }];

      expect(getPermissions({ type: VenueType.Distribution })).toEqual({
        roles,
        permissions: {
          portfolios: [],
          transactions: [TxTags.settlement.UpdateVenueType],
          assets: [],
        },
      });

      expect(getPermissions({ description: 'someDescription' })).toEqual({
        roles,
        permissions: {
          portfolios: [],
          transactions: [TxTags.settlement.UpdateVenueDetails],
          assets: [],
        },
      });

      // clearing the description is an update too
      expect(getPermissions({ description: '' }).permissions).toEqual({
        portfolios: [],
        transactions: [TxTags.settlement.UpdateVenueDetails],
        assets: [],
      });
    });
  });
});
