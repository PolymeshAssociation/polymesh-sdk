import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import {
  assetAgentActionsQuery,
  assetAgentHistoryQuery,
  assetAgentQuery,
} from '~/middleware/queries/externalAgents';
import { AssetAgentHistoriesOrderBy } from '~/middleware/types';
import { EventIdEnum } from '~/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';

describe('assetAgentQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      assetId: 'SOME_TICKER',
      identityId: 'someDid',
    };

    const result = assetAgentQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);
  });

  it("should filter by the agent's Identity as well as the Asset", () => {
    const { query } = assetAgentQuery({ assetId: 'SOME_TICKER', identityId: 'someDid' });

    expect(print(query)).toContain('identityId: {equalTo: $identityId}');
  });
});

describe('assetAgentHistoryQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      assetId: 'SOME_TICKER',
    };

    let result = assetAgentHistoryQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({ ...variables, size: DEFAULT_GQL_PAGE_SIZE, start: 0 });
    expect(print(result.query)).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');
    expect(print(result.query)).toContain('totalCount');
    expect(print(result.query)).toMatch(/nodes {\s+identityId\s+type\s+createdEvent {/);

    result = assetAgentHistoryQuery(variables, new BigNumber(100), new BigNumber(200));

    expect(result.variables).toEqual({ ...variables, size: 100, start: 200 });
  });

  it('should order as given, keeping the unique key behind it', () => {
    let result = assetAgentHistoryQuery(
      { assetId: 'SOME_TICKER' },
      undefined,
      undefined,
      AssetAgentHistoriesOrderBy.CreatedEventIdAsc
    );

    expect(print(result.query)).toContain('orderBy: [CREATED_EVENT_ID_ASC, ID_ASC]');

    result = assetAgentHistoryQuery({ assetId: 'SOME_TICKER' }, undefined, undefined, [
      AssetAgentHistoriesOrderBy.IdentityIdAsc,
      AssetAgentHistoriesOrderBy.IdAsc,
    ]);

    expect(print(result.query)).toContain('orderBy: [IDENTITY_ID_ASC, ID_ASC]');
  });
});

describe('assetAgentActionsQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    let result = assetAgentActionsQuery({});

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({ size: DEFAULT_GQL_PAGE_SIZE, start: 0 });
    expect(print(result.query)).toMatch(
      /nodes {\s+callerId\s+palletName\s+eventId\s+createdEvent {/
    );

    const variables = {
      assetId: 'SOME_TICKER',
      callerId: 'someDid',
      palletName: 'asset',
      eventId: EventIdEnum.ControllerTransfer,
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    };

    result = assetAgentActionsQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);

    result = assetAgentActionsQuery(variables, new BigNumber(1), new BigNumber(0));

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      ...variables,
      size: 1,
      start: 0,
    });
  });
});
