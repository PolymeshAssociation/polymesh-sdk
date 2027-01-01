import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import {
  authorizationsQuery,
  receivedAuthorizationsQuery,
} from '~/middleware/queries/authorizations';
import { AuthorizationStatusEnum, AuthTypeEnum } from '~/middleware/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';

describe('authorizationsQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    let result = authorizationsQuery({});

    expect(result.query).toBeDefined();

    const variables = {
      fromId: 'someId',
      toId: 'someOtherId',
      toKey: 'someKey',
      type: AuthTypeEnum.RotatePrimaryKey,
      status: AuthorizationStatusEnum.Consumed,
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    };

    result = authorizationsQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);

    result = authorizationsQuery(variables, new BigNumber(1), new BigNumber(0));

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      ...variables,
      size: 1,
      start: 0,
    });
  });
});

describe('receivedAuthorizationsQuery', () => {
  it('should read the requests of any of the targets that have not expired', () => {
    const { query, variables } = receivedAuthorizationsQuery(
      {
        dids: ['someDid'],
        addresses: ['someAddress'],
        type: AuthTypeEnum.JoinIdentity,
        now: '2026-01-01T00:00:00.000Z',
      },
      new BigNumber(1),
      new BigNumber(0)
    );
    const text = print(query);

    expect(text).toContain('{or: [{toId: {in: $dids}}, {toAccountId: {in: $addresses}}]}');
    expect(text).toContain('{status: {equalTo: Pending}}');
    expect(text).toContain('{or: [{expiry: {isNull: true}}, {expiry: {greaterThan: $now}}]}');
    expect(text).toContain('orderBy: [CREATED_EVENT_ID_DESC]');
    expect(variables).toEqual({
      dids: ['someDid'],
      addresses: ['someAddress'],
      type: AuthTypeEnum.JoinIdentity,
      now: '2026-01-01T00:00:00.000Z',
      size: 1,
      start: 0,
    });
  });

  it('should leave out what is not filtered on', () => {
    const { query, variables } = receivedAuthorizationsQuery({ dids: [], addresses: ['a'] });
    const text = print(query);

    expect(text).not.toContain('$dids');
    expect(text).not.toContain('$type');
    expect(text).not.toContain('$now');
    expect(variables).not.toHaveProperty('dids');

    expect(print(receivedAuthorizationsQuery({ dids: ['d'] }).query)).not.toContain('$addresses');
  });
});
