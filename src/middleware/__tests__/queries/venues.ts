import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import { venuesQuery } from '~/middleware/queries/venues';
import { VenuesOrderBy } from '~/middleware/types';

describe('venuesQuery', () => {
  it('should read the Venues of an Identity, newest first', () => {
    const { query, variables } = venuesQuery(
      { ownerId: 'someDid' },
      new BigNumber(5),
      new BigNumber(10)
    );

    expect(print(query)).toContain('orderBy: [ID_DESC]');
    expect(variables).toEqual({ ownerId: 'someDid', size: 5, start: 10 });
  });

  it('should make any other order a total one', () => {
    const { query } = venuesQuery(
      { ownerId: 'someDid' },
      undefined,
      undefined,
      VenuesOrderBy.TypeDesc
    );

    expect(print(query)).toContain('orderBy: [TYPE_DESC, ID_DESC]');
  });
});
