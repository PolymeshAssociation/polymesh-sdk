import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import { portfolioQuery, portfoliosQuery } from '~/middleware/queries/portfolios';
import { PortfoliosOrderBy } from '~/middleware/types';

describe('portfolioQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      identityId: 'someDid',
      number: 1,
    };

    const result = portfolioQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);
  });
});

describe('portfoliosQuery', () => {
  it('should read the Portfolios an Identity owns, by number', () => {
    const { query, variables } = portfoliosQuery({ identityId: 'someDid' });
    const text = print(query);

    expect(text).toContain('deletedAt: {isNull: true}, identityId: {equalTo: $identityId}');
    expect(text).toContain('orderBy: [IDENTITY_ID_ASC, NUMBER_ASC]');
    expect(variables).toEqual(expect.objectContaining({ identityId: 'someDid' }));
    expect(variables).not.toHaveProperty('search');
  });

  it('should search the names of the Portfolios in custody', () => {
    const { query, variables } = portfoliosQuery(
      { custodianId: 'someDid', search: 'abc' },
      new BigNumber(1),
      new BigNumber(2),
      PortfoliosOrderBy.NameDesc
    );
    const text = print(query);

    expect(text).toContain('custodianId: {equalTo: $custodianId}');
    expect(text).toContain('name: {includesInsensitive: $search}');
    expect(text).toContain('orderBy: [NAME_DESC, IDENTITY_ID_DESC, NUMBER_DESC]');
    expect(variables).toEqual({ custodianId: 'someDid', search: 'abc', size: 1, start: 2 });
  });
});
