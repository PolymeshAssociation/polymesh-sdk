import { print } from 'graphql';

import { subsidiesQuery } from '~/middleware/queries/subsidies';
import { SubsidiesOrderBy } from '~/middleware/types';

describe('subsidiesQuery', () => {
  it('should leave out the Subsidies that were removed', () => {
    const { query, variables } = subsidiesQuery({ payingAccountId: 'payer' });
    const text = print(query);

    expect(text).toContain('isRemoved: {equalTo: false}');
    expect(text).not.toContain('$isAccepted');
    expect(text).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');
    expect(variables).toEqual(expect.objectContaining({ payingAccountId: 'payer' }));
    expect(variables).not.toHaveProperty('isAccepted');
  });

  it('should filter by whether the offer was accepted, false included', () => {
    const { query, variables } = subsidiesQuery(
      { payingAccountId: 'payer', isAccepted: false },
      undefined,
      undefined,
      SubsidiesOrderBy.AllowanceAsc
    );

    expect(print(query)).toContain('isAccepted: {equalTo: $isAccepted}');
    expect(print(query)).toContain('orderBy: [ALLOWANCE_ASC, ID_ASC]');
    expect(variables).toEqual(expect.objectContaining({ isAccepted: false }));
  });
});
