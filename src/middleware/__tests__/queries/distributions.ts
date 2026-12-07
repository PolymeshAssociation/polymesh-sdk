import { distributionPaymentsQuery, distributionQuery } from '~/middleware/queries/distributions';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';

describe('distributionQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      assetId: 'TICKER',
      localId: 1,
    };

    const result = distributionQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);
  });
});

describe('distributionPaymentsQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      distributionId: 'SOME_TICKER/1',
    };

    const result = distributionPaymentsQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      ...variables,
      reclaimed: false,
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });
  });

  it('should leave out the reclaims', () => {
    const result = distributionPaymentsQuery({ distributionId: 'SOME_TICKER/1' });

    expect(result.query.loc?.source.body).toContain('reclaimed: { equalTo: $reclaimed }');
    expect(result.query.loc?.source.body).toContain('$reclaimed: Boolean!');
  });

  it('should read the payments an Identity received, across distributions', () => {
    const result = distributionPaymentsQuery({ targetId: 'someDid' });
    const body = result.query.loc?.source.body;

    expect(result.variables).toEqual({
      targetId: 'someDid',
      reclaimed: false,
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });
    expect(body).toContain('targetId: { equalTo: $targetId }');
    expect(body).not.toContain('$distributionId');
  });

  it("should read each payment's amount after tax and its distribution's terms", () => {
    const body = distributionPaymentsQuery({ targetId: 'someDid' }).query.loc?.source.body;

    expect(body).toContain('amountAfterTax');
    expect(body).toMatch(
      /distribution {\s+assetId\s+localId\s+currencyId\s+currency {\s+ticker\s+}\s+perShare\s+paymentAt\s+expiresAt\s+portfolioId\s+portfolio {\s+name\s+}\s+}/
    );
  });

  it("should keep only the payments of an Asset's distributions, or in a currency", () => {
    const result = distributionPaymentsQuery({
      targetId: 'someDid',
      assetId: '0x1234',
      currencyId: '0x5678',
    });
    const body = result.query.loc?.source.body;

    expect(result.variables).toEqual(
      expect.objectContaining({
        targetId: 'someDid',
        assetId: '0x1234',
        currencyId: '0x5678',
        reclaimed: false,
      })
    );
    expect(body).toContain('$assetId: String!');
    expect(body).toContain('$currencyId: String!');
    expect(body).toContain(
      'distribution: { assetId: { equalTo: $assetId }, currencyId: { equalTo: $currencyId } }'
    );
  });

  it('should leave the distribution filter out when neither is given', () => {
    const body = distributionPaymentsQuery({ targetId: 'someDid' }).query.loc?.source.body;

    expect(body).not.toContain('distribution: {');
    expect(body).not.toContain('$assetId');
  });
});
