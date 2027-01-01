import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import {
  multiSigProposalQuery,
  multiSigProposalsQuery,
  multiSigProposalVotesQuery,
  multiSigsQuery,
} from '~/middleware/queries/multisigs';
import { ProposalStatus } from '~/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';

describe('multiSigProposalQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      multisigId: 'multiSigAddress',
      proposalId: 1,
    };

    const result = multiSigProposalQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);
  });
});

describe('multiSigProposalVotesQuery', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      proposalId: 'multiSigAddress/1',
    };

    const result = multiSigProposalVotesQuery(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);
  });
});

describe('multiSigProposalsQuery', () => {
  const multisigId = 'someId';

  it('should return correct query and variables when size, start are not provided', () => {
    const result = multiSigProposalsQuery({ multisigId });
    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({ size: DEFAULT_GQL_PAGE_SIZE, start: 0, multisigId });
  });

  it('should return correct query and variables when size, start are provided', () => {
    const size = new BigNumber(10);
    const start = new BigNumber(0);
    const result = multiSigProposalsQuery({ multisigId }, size, start);
    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      size: size.toNumber(),
      start: start.toNumber(),
      multisigId,
    });
  });

  it('should filter by the statuses asked for, an open or expired proposal by its expiry', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');

    const result = multiSigProposalsQuery({
      multisigId,
      status: [
        ProposalStatus.Active,
        ProposalStatus.Expired,
        ProposalStatus.Successful,
        ProposalStatus.Invalid,
      ],
      now,
    });

    const query = print(result.query);

    expect(query).toContain('$statuses: [String!]!');
    expect(query).toContain('$now: Datetime!');
    expect(query).toContain(
      'filter: {multisigId: {equalTo: $multisigId}, or: [' +
        '{status: {equalTo: "Active"}, or: [{expiresAt: {isNull: true}}, {expiresAt: {greaterThan: $now}}]}, ' +
        '{status: {equalTo: "Active"}, expiresAt: {lessThanOrEqualTo: $now}}, ' +
        '{status: {in: $statuses}}]}'
    );
    expect(result.variables).toEqual({
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
      multisigId,
      statuses: ['Success', 'Invalidated', 'Deleted'],
      // the middleware's dates are UTC with no zone marker
      now: '2026-12-05T12:00:00.000',
    });
  });

  it('should leave out the parts of the filter no status asked for needs', () => {
    const result = multiSigProposalsQuery({
      multisigId,
      status: [ProposalStatus.Rejected, ProposalStatus.Failed],
      now: new Date(),
    });

    const query = print(result.query);

    expect(query).not.toContain('$now');
    expect(query).not.toContain('expiresAt: {');
    expect(result.variables).toEqual({
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
      multisigId,
      statuses: ['Rejected', 'Failed'],
    });
  });

  it('should not filter by status when none is asked for', () => {
    const result = multiSigProposalsQuery({ multisigId, status: [], now: new Date() });

    expect(print(result.query)).not.toContain('or:');
    expect(result.variables).toEqual({ size: DEFAULT_GQL_PAGE_SIZE, start: 0, multisigId });
  });
});

describe('multiSigsQuery', () => {
  it('should read the MultiSigs an Identity created or is the admin of', () => {
    const { query, variables } = multiSigsQuery({ identityId: 'someDid' });
    const text = print(query);

    expect(text).toContain('{creatorId: {equalTo: $identityId}}');
    expect(text).toContain('status: {equalTo: Authorized}');
    expect(text).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');
    expect(variables).toEqual(expect.objectContaining({ identityId: 'someDid' }));
  });
});

describe('multiSigProposalsQuery by ID', () => {
  it('should read one proposal, zero included', () => {
    const { query, variables } = multiSigProposalsQuery({ multisigId: 'address', proposalId: 0 });

    expect(print(query)).toContain('$proposalId: Int!');
    expect(print(query)).toContain('proposalId: {equalTo: $proposalId}');
    expect(variables).toEqual(expect.objectContaining({ multisigId: 'address', proposalId: 0 }));
  });
});
