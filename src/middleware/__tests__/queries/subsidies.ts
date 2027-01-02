import { print } from 'graphql';

import { subsidiesQuery } from '~/middleware/queries/subsidies';
import { SubsidiesOrderBy } from '~/middleware/types';

describe('subsidiesQuery', () => {
  it('should leave out the Subsidies that were removed', () => {
    const { query, variables } = subsidiesQuery({ payingAccountId: 'payer' });
    const text = print(query);

    expect(text).toContain('isRemoved: {equalTo: false}');
    expect(text).not.toContain('isAccepted:');
    expect(text).toContain('pendingAllowance');
    expect(text).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');
    expect(variables).toEqual(expect.objectContaining({ payingAccountId: 'payer' }));
    expect(variables).not.toHaveProperty('isAccepted');
  });

  it('should read those in force', () => {
    const { query } = subsidiesQuery({ payingAccountId: 'payer', isAccepted: true });

    expect(print(query)).toContain('isAccepted: {equalTo: true}');
    expect(print(query)).not.toContain('or:');
  });

  it('should read the open offers, those that would replace a Subsidy in force included', () => {
    const { query, variables } = subsidiesQuery(
      { payingAccountId: 'payer', isAccepted: false },
      undefined,
      undefined,
      SubsidiesOrderBy.AllowanceAsc
    );

    expect(print(query)).toContain(
      'or: [{isAccepted: {equalTo: false}}, {pendingAllowance: {isNull: false}}]'
    );
    expect(print(query)).toContain('orderBy: [ALLOWANCE_ASC, ID_ASC]');
    expect(variables).not.toHaveProperty('isAccepted');
  });
});
