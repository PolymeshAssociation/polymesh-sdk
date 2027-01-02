import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import {
  nftApprovalsQuery,
  receivedApprovalCountsQuery,
  receivedApprovalsQuery,
} from '~/middleware/queries/approvals';
import { NftApprovalsOrderBy } from '~/middleware/types';

describe('nftApprovalsQuery', () => {
  it('should read the latest approvals of an owner first', () => {
    const { query, variables } = nftApprovalsQuery('owner', new BigNumber(5), new BigNumber(1));

    expect(print(query)).toContain('orderBy: [UPDATED_EVENT_ID_DESC, ID_DESC]');
    expect(variables).toEqual({ ownerId: 'owner', size: 5, start: 1 });
  });

  it('should make any other order a total one', () => {
    const { query } = nftApprovalsQuery(
      'owner',
      undefined,
      undefined,
      NftApprovalsOrderBy.SpenderIdAsc
    );

    expect(print(query)).toContain('orderBy: [SPENDER_ID_ASC, ID_ASC]');
  });
});

describe('receivedApprovalCountsQuery & receivedApprovalsQuery', () => {
  it('should leave out the allowances with nothing left', () => {
    const variables = {
      spenderId: 'spender',
      allowanceSize: 1,
      allowanceStart: 0,
      nftSize: 2,
      nftStart: 0,
      operatorSize: 3,
      operatorStart: 0,
    };
    const counts = receivedApprovalCountsQuery('spender');
    const page = receivedApprovalsQuery(variables);

    [counts, page].forEach(({ query }) => {
      const text = print(query);

      expect(text).toContain('spenderId: {equalTo: $spenderId}, amount: {greaterThan: "0"}');
      expect(text).toContain('operatorId: {equalTo: $spenderId}');
    });
    expect(counts.variables).toEqual({ spenderId: 'spender' });
    expect(page.variables).toEqual(variables);
    expect(print(page.query)).toContain('orderBy: [APPROVED_EVENT_ID_DESC, ID_DESC]');
  });
});
