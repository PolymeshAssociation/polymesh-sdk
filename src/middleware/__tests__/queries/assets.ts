import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import {
  assetHoldersQuery,
  assetQuery,
  assetsQuery,
  assetTransactionQuery,
  collectionNftsQuery,
  fungibleHoldersQuery,
  heldNftsQuery,
  holdingsQuery,
  identityHoldingsQuery,
  nftCollectionHolders,
  nftHoldersQuery,
} from '~/middleware/queries/assets';
import {
  AssetHoldersOrderBy,
  AssetsOrderBy,
  AssetTransactionsOrderBy,
  EventIdEnum,
} from '~/middleware/types';
import { HolderTransactionDirection } from '~/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';

describe('assetQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      id: '0x12341234123412341234123412341234',
    };

    const result = assetQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);
  });
});

describe('assetHoldersQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      identityId: 'someDid',
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    };

    let result = assetHoldersQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);

    result = assetHoldersQuery(variables, new BigNumber(1), new BigNumber(0));

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      ...variables,
      size: 1,
      start: 0,
    });
  });
});

describe('assetsQuery', () => {
  it('should list every Asset by name when there is nothing to search for', () => {
    const { query, variables } = assetsQuery({}, new BigNumber(5), new BigNumber(10));
    const text = print(query);

    expect(text).not.toContain('filter');
    expect(text).not.toContain('$search');
    expect(text).toContain('orderBy: [NAME_ASC, ID_ASC]');
    expect(variables).toEqual({ size: 5, start: 10 });
  });

  it('should search the name and the ticker', () => {
    const { query, variables } = assetsQuery(
      { search: 'abc' },
      undefined,
      undefined,
      AssetsOrderBy.TotalSupplyDesc
    );
    const text = print(query);

    expect(text).toContain('{name: {includesInsensitive: $search}}');
    expect(text).toContain('{ticker: {includesInsensitive: $search}}');
    expect(text).toContain('orderBy: [TOTAL_SUPPLY_DESC, ID_DESC]');
    expect(variables).toEqual({ search: 'abc', size: DEFAULT_GQL_PAGE_SIZE, start: 0 });
  });
});

describe('identityHoldingsQuery', () => {
  it('should list everything the Identity has held, by name', () => {
    const { query, variables } = identityHoldingsQuery({ identityId: 'someDid' });
    const text = print(query);

    expect(text).not.toContain('isNftCollection: {');
    expect(text).not.toContain('greaterThan');
    expect(text).not.toContain('$search');
    expect(text).toContain('orderBy: [NAME_ASC, ID_ASC]');
    expect(variables).toEqual({ identityId: 'someDid', size: DEFAULT_GQL_PAGE_SIZE, start: 0 });
  });

  it('should combine the search with leaving out what is no longer held', () => {
    const { query, variables } = identityHoldingsQuery(
      { identityId: 'someDid', heldNow: true, search: 'abc' },
      new BigNumber(1),
      new BigNumber(2),
      AssetsOrderBy.CreatedEventIdDesc
    );
    const text = print(query);

    expect(text).toContain('or: [{amount: {greaterThan: "0"}}, {nftCount: {greaterThan: 0}}]');
    expect(text).toContain('{name: {includesInsensitive: $search}}');
    expect(text).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');
    expect(variables).toEqual({ identityId: 'someDid', search: 'abc', size: 1, start: 2 });
  });
});

describe('holdingsQuery', () => {
  it('should read the holders of an Asset, or only those of one Identity', () => {
    const everyone = holdingsQuery({ assetId: '0x01' });
    const one = holdingsQuery({ assetId: '0x01', identityId: 'someDid' });

    expect(print(everyone.query)).not.toContain('$identityId');
    expect(everyone.variables).toEqual({ assetId: '0x01', size: DEFAULT_GQL_PAGE_SIZE, start: 0 });
    expect(print(one.query)).toContain('identityId: {equalTo: $identityId}');
    expect(print(one.query)).toContain('{nftCount: {greaterThan: 0}}');
    expect(one.variables).toEqual(expect.objectContaining({ identityId: 'someDid' }));
  });
});

describe('nftHoldersQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      identityId: 'someDid',
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    };

    let result = nftHoldersQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);

    result = nftHoldersQuery(variables, new BigNumber(1), new BigNumber(0));

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      ...variables,
      size: 1,
      start: 0,
    });
  });
});

describe('assetTransactionQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    let result = assetTransactionQuery({ assetId: 'SOME_TICKER' });

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      assetId: 'SOME_TICKER',
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });

    const printed = print(result.query);
    expect(printed).toContain('fromAccountId');
    expect(printed).toContain('toAccountId');
    expect(printed).toContain('isInternalTransfer');
    expect(printed).toContain('memo');
    expect(printed).toContain('createdEvent {');
    expect(printed).toContain('extrinsicIdx');
    expect(printed).not.toContain('and:');

    result = assetTransactionQuery({ assetId: 'SOME_TICKER' }, new BigNumber(1), new BigNumber(0));

    expect(result.variables).toEqual({ assetId: 'SOME_TICKER', size: 1, start: 0 });
  });

  it('should match a portfolio or an Account holder on either side', () => {
    let result = assetTransactionQuery({
      assetId: 'SOME_TICKER',
      holder: { portfolioId: 'someDid/1' },
    });

    expect(result.variables).toEqual(expect.objectContaining({ holder: 'someDid/1' }));
    expect(print(result.query)).toContain(
      'and: [{or: [{fromPortfolioId: {equalTo: $holder}}, {toPortfolioId: {equalTo: $holder}}]}]'
    );

    result = assetTransactionQuery({
      assetId: 'SOME_TICKER',
      holder: { accountId: 'someAddress' },
    });

    expect(result.variables).toEqual(expect.objectContaining({ holder: 'someAddress' }));
    expect(print(result.query)).toContain(
      '{or: [{fromAccountId: {equalTo: $holder}}, {toAccountId: {equalTo: $holder}}]}'
    );
  });

  it('should match an Identity on either side, together with a holder', () => {
    const result = assetTransactionQuery({
      assetId: 'SOME_TICKER',
      holder: { portfolioId: 'someDid/0' },
      identityId: 'someDid',
    });

    expect(result.variables).toEqual({
      assetId: 'SOME_TICKER',
      holder: 'someDid/0',
      identityId: 'someDid',
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });

    const printed = print(result.query);
    expect(printed).toContain('$identityId: String!');
    expect(printed).toContain(
      '{or: [{fromIdentityId: {equalTo: $identityId}}, {toIdentityId: {equalTo: $identityId}}]}]'
    );
  });

  it('should leave out the Asset filter when there is no Asset ID', () => {
    const result = assetTransactionQuery({ identityId: 'someDid' });

    expect(result.variables).toEqual({
      identityId: 'someDid',
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });

    const printed = print(result.query);
    expect(printed).not.toContain('$assetId');
    expect(printed).toContain('isNftCollection');

    expect(print(assetTransactionQuery({}).query)).toContain('filter: {}');
  });

  it('should match the Account that signed the extrinsic of the event', () => {
    const result = assetTransactionQuery({ assetId: 'SOME_TICKER', signer: 'someSigner' });

    expect(result.variables).toEqual({
      assetId: 'SOME_TICKER',
      signer: 'someSigner',
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });

    const printed = print(result.query);
    expect(printed).toContain('$signer: String!');
    expect(printed).toContain('createdEvent: {extrinsic: {address: {equalTo: $signer}}}');
  });

  it('should keep only fungible or only NFT transactions', () => {
    let result = assetTransactionQuery({ nonFungible: true });

    expect(result.variables).toEqual({
      nonFungible: true,
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    });

    let printed = print(result.query);
    expect(printed).toContain('$nonFungible: Boolean!');
    expect(printed).toContain('asset: {isNftCollection: {equalTo: $nonFungible}}');

    result = assetTransactionQuery({ nonFungible: false });

    expect(result.variables).toEqual(expect.objectContaining({ nonFungible: false }));

    printed = print(assetTransactionQuery({}).query);
    expect(printed).not.toContain('$nonFungible');
  });

  it('should keep only internal transfers, or only the others', () => {
    let result = assetTransactionQuery({ isInternalTransfer: true });

    expect(result.variables).toEqual({ size: DEFAULT_GQL_PAGE_SIZE, start: 0 });
    expect(print(result.query)).toContain('isInternalTransfer: {equalTo: true}');

    // an issuance or a redemption has one side only: its column is null, and it is kept
    result = assetTransactionQuery({ isInternalTransfer: false });

    expect(print(result.query)).toContain('isInternalTransfer: {distinctFrom: true}');
    expect(print(assetTransactionQuery({}).query)).not.toContain('isInternalTransfer: {');
  });

  it('should keep only the transactions an instruction executed, or only the others', () => {
    let result = assetTransactionQuery({ hasInstruction: true });

    expect(result.variables).toEqual({ size: DEFAULT_GQL_PAGE_SIZE, start: 0 });
    expect(print(result.query)).toContain('instructionId: {isNull: false}');

    result = assetTransactionQuery({ hasInstruction: false });

    expect(print(result.query)).toContain('instructionId: {isNull: true}');
    expect(print(assetTransactionQuery({}).query)).not.toContain('instructionId: {');
  });

  it("should read each transaction's Asset name", () => {
    const printed = print(assetTransactionQuery({}).query);

    expect(printed).toMatch(/asset {\s+id\s+ticker\s+name\s+isNftCollection/);
  });

  it("should read the name of each side's portfolio", () => {
    const printed = print(assetTransactionQuery({}).query);

    expect(printed).toMatch(/fromPortfolio {\s+name\s+}/);
    expect(printed).toMatch(/toPortfolio {\s+name\s+}/);
  });

  it('should order by id ascending by default, and as given otherwise', () => {
    expect(print(assetTransactionQuery({}).query)).toContain('orderBy: [ID_ASC]');

    const result = assetTransactionQuery({}, undefined, undefined, AssetTransactionsOrderBy.IdDesc);

    expect(print(result.query)).toContain('orderBy: [ID_DESC]');
  });
});

describe('nftCollectionHoldersQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const ticker = 'TICKER';
    let result = nftCollectionHolders('TICKER');

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({ assetId: 'TICKER', size: DEFAULT_GQL_PAGE_SIZE, start: 0 });

    result = nftCollectionHolders(ticker, new BigNumber(1), new BigNumber(0));

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      assetId: ticker,
      size: 1,
      start: 0,
    });
  });
});

describe('heldNftsQuery', () => {
  it('should read the NFTs an Identity holds in one collection', () => {
    const filters = { identityId: 'someDid', assetId: '0x01' };

    const result = heldNftsQuery(filters, new BigNumber(10), new BigNumber(20));

    expect(print(result.query)).toContain('assetId: {equalTo: $assetId}');
    expect(print(result.query)).toContain('holding: {identityId: {equalTo: $identityId}}');
    expect(print(result.query)).toContain('orderBy: [NFT_ID_ASC]');
    expect(print(result.query)).toContain('totalCount');
    expect(result.variables).toEqual({ ...filters, size: 10, start: 20 });
  });
});

describe('holder queries', () => {
  const identityId = 'someDid';

  it('should select the amount held, which callers need to tell a live holding from a spent one', () => {
    expect(print(assetHoldersQuery({ identityId }).query)).toContain('amount');
  });

  it('should exclude zero balances in the query, so totalCount and the cursor stay honest', () => {
    const { query, variables } = assetHoldersQuery({ identityId, amount: '0' });

    expect(print(query)).toContain('amount: {greaterThan: $amount}');
    expect(print(query)).toContain('$amount: BigFloat!');
    expect(variables).toMatchObject({ amount: '0' });
  });

  it('should leave out NFT collections, which share the holding table', () => {
    expect(print(assetHoldersQuery({ identityId }).query)).toContain(
      'asset: {isNftCollection: {equalTo: false}}'
    );
    expect(print(assetHoldersQuery({ identityId, amount: '0' }).query)).toContain(
      'asset: {isNftCollection: {equalTo: false}}'
    );
  });

  it('should omit the amount filter when it is not asked for', () => {
    expect(print(assetHoldersQuery({ identityId }).query)).not.toContain('greaterThan');
  });

  it('should map the createdAt orderings onto event order, which the indexer exposes', () => {
    expect(
      print(
        assetHoldersQuery({ identityId }, undefined, undefined, AssetHoldersOrderBy.CreatedAtAsc)
          .query
      )
    ).toContain('orderBy: [CREATED_EVENT_ID_ASC, ASSET_ID_ASC]');
    expect(
      print(
        assetHoldersQuery({ identityId }, undefined, undefined, AssetHoldersOrderBy.CreatedAtDesc)
          .query
      )
    ).toContain('orderBy: [CREATED_EVENT_ID_DESC, ASSET_ID_DESC]');
    expect(
      print(
        nftHoldersQuery({ identityId }, undefined, undefined, AssetHoldersOrderBy.CreatedAtAsc)
          .query
      )
    ).toContain('orderBy: [CREATED_EVENT_ID_ASC, ASSET_ID_ASC]');
    expect(
      print(
        nftHoldersQuery({ identityId }, undefined, undefined, AssetHoldersOrderBy.CreatedAtDesc)
          .query
      )
    ).toContain('orderBy: [CREATED_EVENT_ID_DESC, ASSET_ID_DESC]');
  });

  it('should only read NFT collections', () => {
    expect(print(nftHoldersQuery({ identityId }).query)).toContain(
      'asset: {isNftCollection: {equalTo: true}}'
    );
  });

  it('should exclude collections held down to nothing in the query', () => {
    const { query, variables } = nftHoldersQuery({ identityId, heldNow: true });

    expect(print(query)).toContain('nftCount: {greaterThan: 0}');
    expect(variables).toEqual({ identityId, size: DEFAULT_GQL_PAGE_SIZE, start: 0 });
    expect(print(nftHoldersQuery({ identityId }).query)).not.toContain('nftCount: {');
  });
});

describe('fungibleHoldersQuery', () => {
  it('should read the Identities that hold something, the largest first', () => {
    const { query, variables } = fungibleHoldersQuery('0x01', new BigNumber(1), new BigNumber(2));
    const text = print(query);

    expect(text).toContain('amount: {greaterThan: "0"}');
    expect(text).toContain('orderBy: [AMOUNT_DESC, IDENTITY_ID_DESC]');
    expect(variables).toEqual({ assetId: '0x01', size: 1, start: 2 });
  });
});

describe('holdingsQuery', () => {
  it('should read the holders of NFTs too', () => {
    expect(print(holdingsQuery({ assetId: '0x01' }).query)).toContain('nftCount: {greaterThan: 0}');
  });

  it('should read the frozen holders alone', () => {
    const { query, variables } = holdingsQuery({ assetId: '0x01', frozenOnly: true });

    expect(print(query)).toContain(
      'or: [{frozen: {greaterThan: "0"}}, {frozenSince: {isNull: false}}]'
    );
    expect(variables).not.toHaveProperty('frozenOnly');
  });
});

describe('collectionNftsQuery', () => {
  it('should leave out the redeemed NFTs', () => {
    const text = print(collectionNftsQuery({ assetId: '0x01' }).query);

    expect(text).toContain('burnedEventId: {isNull: true}');
    expect(text).toContain('orderBy: [NFT_ID_ASC]');
    expect(text).not.toContain('holding: {');
  });

  it('should filter by the holder and its Identity', () => {
    const filters = { assetId: '0x01', identityId: 'did', accountId: 'address' };
    const { query, variables } = collectionNftsQuery(filters);

    expect(print(query)).toContain(
      'holding: {identityId: {equalTo: $identityId}, accountId: {equalTo: $accountId}}'
    );
    expect(variables).toEqual(expect.objectContaining(filters));
    expect(print(collectionNftsQuery({ assetId: '0x01', portfolioId: 'did/1' }).query)).toContain(
      'holding: {portfolioId: {equalTo: $portfolioId}}'
    );
  });
});

describe('assetTransactionQuery by direction and event', () => {
  const read = (filters: Parameters<typeof assetTransactionQuery>[0]): string =>
    print(assetTransactionQuery(filters).query);

  it('should keep an issuance, which has no sender, in what an Identity received', () => {
    expect(read({ identityId: 'did', direction: HolderTransactionDirection.In })).toContain(
      '{toIdentityId: {equalTo: $identityId}, fromIdentityId: {distinctFrom: $identityId}}'
    );
  });

  it('should filter by the side of a portfolio or an Account', () => {
    expect(
      read({ holder: { portfolioId: 'did/1' }, direction: HolderTransactionDirection.Out })
    ).toContain('{fromPortfolioId: {equalTo: $holder}, toPortfolioId: {distinctFrom: $holder}}');
    expect(
      read({ holder: { accountId: 'address' }, direction: HolderTransactionDirection.In })
    ).toContain('{toAccountId: {equalTo: $holder}, fromAccountId: {distinctFrom: $holder}}');
  });

  it('should filter by a set of events, and by none when the list is empty', () => {
    const eventIds = [EventIdEnum.Issued, EventIdEnum.Redeemed];

    expect(read({ eventIds })).toContain('eventId: {in: $eventIds}');
    expect(assetTransactionQuery({ eventIds }).variables).toEqual(
      expect.objectContaining({ eventIds })
    );
    expect(read({ eventIds: [] })).not.toContain('$eventIds');
  });
});
