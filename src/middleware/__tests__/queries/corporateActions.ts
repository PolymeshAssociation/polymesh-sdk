import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import { corporateActionsQuery, openBallotsQuery } from '~/middleware/queries/corporateActions';
import { CorporateActionKind, CorporateActionsOrderBy } from '~/middleware/types';

describe('corporateActionsQuery', () => {
  it('should read the Corporate Actions that were not removed, the latest first', () => {
    const { query, variables } = corporateActionsQuery(
      { assetId: 'asset' },
      new BigNumber(1),
      new BigNumber(2)
    );

    expect(print(query)).toContain('isRemoved: {equalTo: $isRemoved}');
    expect(print(query)).toContain('orderBy: [LOCAL_ID_DESC]');
    expect(print(query)).not.toContain('$kind');
    expect(variables).toEqual({ assetId: 'asset', isRemoved: false, size: 1, start: 2 });
  });

  it('should filter by kind, and make any order a total one', () => {
    const { query, variables } = corporateActionsQuery(
      { assetId: 'asset', kind: CorporateActionKind.Other },
      undefined,
      undefined,
      CorporateActionsOrderBy.KindAsc
    );

    expect(print(query)).toContain('$kind: CorporateActionKind!');
    expect(print(query)).toContain('kind: {equalTo: $kind}');
    expect(print(query)).toContain('orderBy: [KIND_ASC, LOCAL_ID_ASC]');
    expect(variables).toEqual(expect.objectContaining({ kind: CorporateActionKind.Other }));
  });
});

describe('openBallotsQuery', () => {
  const filters = { identityId: 'did', now: '2026-06-01T00:00:00.000Z' };
  const notVoted = 'votes: {none: {voterId: {equalTo: $identityId}}}';

  it('should read the open Ballots the Identity has not voted in, the first to close first', () => {
    const { query, variables } = openBallotsQuery(filters);
    const text = print(query);

    expect(text).toContain('startDate: {lessThanOrEqualTo: $now}');
    expect(text).toContain('endDate: {greaterThan: $now}');
    expect(text).toContain('asset: {holders: {some: {identityId: {equalTo: $identityId}}}}');
    expect(text).toContain(notVoted);
    expect(text).toContain('orderBy: [END_DATE_ASC, ID_ASC]');
    expect(variables).toEqual(expect.objectContaining(filters));
  });

  it('should read the ones it voted in as well', () => {
    expect(print(openBallotsQuery({ ...filters, includeVoted: true }).query)).not.toContain(
      notVoted
    );
  });
});
