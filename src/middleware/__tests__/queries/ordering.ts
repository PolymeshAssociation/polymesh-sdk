import BigNumber from 'bignumber.js';
import { print } from 'graphql';

import {
  assetTransactionQuery,
  fungibleHoldersQuery,
  holdingsQuery,
  nftCollectionHolders,
} from '~/middleware/queries/assets';
import { authorizationsQuery } from '~/middleware/queries/authorizations';
import { customClaimTypeQuery } from '~/middleware/queries/claims';
import { distributionPaymentsQuery } from '~/middleware/queries/distributions';
import { eventsByArgs } from '~/middleware/queries/events';
import {
  assetAgentActionsQuery,
  assetAgentHistoryQuery,
} from '~/middleware/queries/externalAgents';
import { extrinsicsByArgs } from '~/middleware/queries/extrinsics';
import { multiSigProposalsQuery } from '~/middleware/queries/multisigs';
import { polyxTransactionsQuery } from '~/middleware/queries/polyxTransactions';
import { instructionAffirmationsQuery } from '~/middleware/queries/settlements';
import { erasQuery } from '~/middleware/queries/staking';
import { investmentsQuery } from '~/middleware/queries/stos';
import {
  AssetAgentActionsOrderBy,
  AssetAgentHistoriesOrderBy,
  AssetHoldersOrderBy,
  AssetTransactionsOrderBy,
  AuthorizationsOrderBy,
  DistributionPaymentsOrderBy,
  ErasOrderBy,
  EventIdEnum,
  EventsOrderBy,
  ExtrinsicsOrderBy,
  HoldingsOrderBy,
  InstructionAffirmationsOrderBy,
  InvestmentsOrderBy,
  ModuleIdEnum,
  MultiSigProposalsOrderBy,
} from '~/middleware/types';

const assetId = 'someAsset';
const multisigId = 'someAddress';
const stoId = `${assetId}/1`;
const eventType = { moduleId: ModuleIdEnum.Asset, eventId: EventIdEnum.AssetCreated };

const ID_ASC = 'orderBy: [ID_ASC]';
const ID_DESC = 'orderBy: [ID_DESC]';

const AFFIRMATIONS = 'instructionAffirmationsQuery';
const CUSTOM_CLAIM_TYPES = 'customClaimTypeQuery';
const PROPOSALS = 'multiSigProposalsQuery';

/**
 * A paginated query needs an order that is both defined and unique, or `first`/`offset` can repeat
 * and skip rows. The indexer zero-pads block-derived ids, so `id` sorts as a number; an id that is
 * not block-derived is only ever a tiebreaker.
 */
describe('paginated query ordering', () => {
  const cases: [string, string][] = [
    ['assetTransactionQuery', print(assetTransactionQuery({ assetId }).query)],
    [CUSTOM_CLAIM_TYPES, print(customClaimTypeQuery().query)],
    ['distributionPaymentsQuery', print(distributionPaymentsQuery({ distributionId: '1' }).query)],
    ['eventsByArgs', print(eventsByArgs(eventType).query)],
    ['assetAgentActionsQuery', print(assetAgentActionsQuery({ assetId }).query)],
    ['extrinsicsByArgs', print(extrinsicsByArgs({}).query)],
    [PROPOSALS, print(multiSigProposalsQuery({ multisigId }).query)],
    ['polyxTransactionsQuery', print(polyxTransactionsQuery({}).query)],
    [AFFIRMATIONS, print(instructionAffirmationsQuery({ instructionId: new BigNumber(1) }).query)],
    ['investmentsQuery', print(investmentsQuery({ stoId }).query)],
  ];

  const queryFor = (name: string): string => {
    const found = cases.find(([caseName]) => caseName === name);

    if (!found) {
      throw new Error(`no case named ${name}`);
    }

    return found[1];
  };

  it.each(cases)('%s should order its results', (_name, query) => {
    expect(query).toContain('orderBy:');
  });

  it('should order by an id that is unique, not by block alone', () => {
    const expected: Record<string, string> = {
      assetTransactionQuery: ID_ASC,
      distributionPaymentsQuery: ID_ASC,
      eventsByArgs: ID_ASC,
      extrinsicsByArgs: ID_ASC,
      investmentsQuery: ID_ASC,
      polyxTransactionsQuery: ID_DESC,
      assetAgentActionsQuery: 'orderBy: [CREATED_EVENT_ID_DESC]',
    };

    Object.entries(expected).forEach(([name, order]) => expect(queryFor(name)).toContain(order));
  });

  it('should use a unique tiebreaker where the id is not block derived', () => {
    expect(queryFor(CUSTOM_CLAIM_TYPES)).toContain('orderBy: [CREATED_EVENT_ID_ASC, ID_ASC]');
  });

  it('should break ties between affirmations created by the same event', () => {
    // every holder's affirmation is created with the instruction, so they share `createdEventId`
    expect(queryFor(AFFIRMATIONS)).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');
  });

  it('should order MultiSig proposals numerically, since their id embeds an unpadded number', () => {
    // ordering by `id` would place proposal 10 before proposal 9
    expect(queryFor(PROPOSALS)).toContain('orderBy: [PROPOSAL_ID_DESC]');
    expect(queryFor(PROPOSALS)).not.toContain(ID_DESC);
  });

  it('should keep the unique key behind whatever ordering a caller asks for', () => {
    const withOrder: [string, string][] = [
      [
        print(
          assetTransactionQuery(
            { assetId },
            undefined,
            undefined,
            AssetTransactionsOrderBy.CreatedEventIdDesc
          ).query
        ),
        'orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]',
      ],
      [
        print(eventsByArgs(eventType, undefined, undefined, EventsOrderBy.BlockIdDesc).query),
        'orderBy: [BLOCK_ID_DESC, ID_DESC]',
      ],
      [
        print(
          multiSigProposalsQuery(
            { multisigId },
            undefined,
            undefined,
            MultiSigProposalsOrderBy.StatusAsc
          ).query
        ),
        'orderBy: [STATUS_ASC, PROPOSAL_ID_ASC]',
      ],
      [
        print(
          investmentsQuery({ stoId }, undefined, undefined, InvestmentsOrderBy.CreatedEventIdAsc)
            .query
        ),
        'orderBy: [CREATED_EVENT_ID_ASC, ID_ASC]',
      ],
    ];

    withOrder.forEach(([query, order]) => expect(query).toContain(order));
  });

  it('should order by every key a caller supplies, in the order they supplied them', () => {
    const query = print(
      investmentsQuery({ stoId }, undefined, undefined, [
        InvestmentsOrderBy.OfferingTokenAsc,
        InvestmentsOrderBy.CreatedEventIdDesc,
      ]).query
    );

    expect(query).toContain('orderBy: [OFFERING_TOKEN_ASC, CREATED_EVENT_ID_DESC, ID_ASC]');
  });

  it('should not append a key the caller already orders by, in either direction', () => {
    // the caller wants the newest first; appending `ID_ASC` behind it would say nothing, and
    // appending it *ahead* of their key would quietly ignore what they asked for
    const query = print(
      investmentsQuery({ stoId }, undefined, undefined, InvestmentsOrderBy.IdDesc).query
    );

    expect(query).toContain('orderBy: [ID_DESC]');
  });

  it('should order by the unique key alone when a caller supplies nothing', () => {
    expect(print(investmentsQuery({ stoId }).query)).toContain(ID_ASC);
  });

  it('should break ties in the direction of the key the caller orders by', () => {
    const asc = print(
      assetAgentHistoryQuery({ assetId }, undefined, undefined, [
        AssetAgentHistoriesOrderBy.CreatedEventIdAsc,
      ]).query
    );
    const desc = print(
      assetAgentHistoryQuery({ assetId }, undefined, undefined, [
        AssetAgentHistoriesOrderBy.CreatedEventIdDesc,
      ]).query
    );

    expect(asc).toContain('orderBy: [CREATED_EVENT_ID_ASC, ID_ASC]');
    expect(desc).toContain('orderBy: [CREATED_EVENT_ID_DESC, ID_DESC]');
  });
});

describe('queries that read newest first', () => {
  const instructionId = new BigNumber(1);

  type Builder = (orderBy?: string) => string;

  // name, builder, default ordering, a column to order by, the unique key behind it
  const cases: [string, Builder, string, string, string][] = [
    [
      'assetAgentHistoryQuery',
      (orderBy?: string): string =>
        print(
          assetAgentHistoryQuery(
            { assetId },
            undefined,
            undefined,
            orderBy as AssetAgentHistoriesOrderBy
          ).query
        ),
      'CREATED_EVENT_ID_DESC, ID_DESC',
      'IDENTITY_ID',
      'ID',
    ],
    [
      'assetAgentActionsQuery',
      (orderBy?: string): string =>
        print(
          assetAgentActionsQuery(
            { assetId },
            undefined,
            undefined,
            orderBy as AssetAgentActionsOrderBy
          ).query
        ),
      'CREATED_EVENT_ID_DESC',
      'CALLER_ID',
      'CREATED_EVENT_ID',
    ],
    [
      'instructionAffirmationsQuery',
      (orderBy?: string): string =>
        print(
          instructionAffirmationsQuery(
            { instructionId },
            undefined,
            undefined,
            orderBy as InstructionAffirmationsOrderBy
          ).query
        ),
      'CREATED_EVENT_ID_DESC, ID_DESC',
      'IDENTITY_ID',
      'ID',
    ],
    [
      'authorizationsQuery',
      (orderBy?: string): string =>
        print(
          authorizationsQuery(
            { toId: 'someDid' },
            undefined,
            undefined,
            orderBy as AuthorizationsOrderBy
          ).query
        ),
      'CREATED_EVENT_ID_ASC',
      'DATA',
      'CREATED_EVENT_ID',
    ],
    [
      'investmentsQuery',
      (orderBy?: string): string =>
        print(
          investmentsQuery({ stoId }, undefined, undefined, orderBy as InvestmentsOrderBy).query
        ),
      'ID_ASC',
      'OFFERING_TOKEN',
      'ID',
    ],
    [
      'distributionPaymentsQuery',
      (orderBy?: string): string =>
        print(
          distributionPaymentsQuery(
            { distributionId: '1' },
            undefined,
            undefined,
            orderBy as DistributionPaymentsOrderBy
          ).query
        ),
      'ID_ASC',
      'AMOUNT',
      'ID',
    ],
    [
      'holdingsQuery',
      (orderBy?: string): string =>
        print(holdingsQuery({ assetId }, undefined, undefined, orderBy as HoldingsOrderBy).query),
      'AMOUNT_DESC, ID_DESC',
      'AMOUNT',
      'ID',
    ],
    [
      'assetTransactionQuery',
      (orderBy?: string): string =>
        print(
          assetTransactionQuery(
            { assetId },
            undefined,
            undefined,
            orderBy as AssetTransactionsOrderBy
          ).query
        ),
      'ID_ASC',
      'AMOUNT',
      'ID',
    ],
  ];

  it.each(cases)(
    '%s should read its default order, and tiebreak in the caller direction',
    (_name, build, defaultOrder, column, unique) => {
      expect(build()).toContain(`orderBy: [${defaultOrder}]`);
      expect(build(`${column}_ASC`)).toContain(`orderBy: [${column}_ASC, ${unique}_ASC]`);
      expect(build(`${column}_DESC`)).toContain(`orderBy: [${column}_DESC, ${unique}_DESC]`);
    }
  );
});

/**
 * The SDK adds `CREATED_AT_*` to every ordering enum, and the indexer rejects it
 */
describe('ordering by creation', () => {
  const newest = 'CREATED_AT_DESC';

  it.each<[string, string, string]>([
    [
      'fungibleHoldersQuery',
      print(
        fungibleHoldersQuery(assetId, undefined, undefined, newest as AssetHoldersOrderBy).query
      ),
      'CREATED_EVENT_ID_DESC, IDENTITY_ID_DESC',
    ],
    [
      'nftCollectionHolders',
      print(
        nftCollectionHolders(assetId, undefined, undefined, newest as AssetHoldersOrderBy).query
      ),
      'CREATED_EVENT_ID_DESC',
    ],
    [
      'erasQuery',
      print(erasQuery({}, undefined, undefined, newest as ErasOrderBy).query),
      'ERA_INDEX_DESC',
    ],
    [
      'eventsByArgs',
      print(eventsByArgs(eventType, undefined, undefined, newest as EventsOrderBy).query),
      'ID_DESC',
    ],
    [
      'extrinsicsByArgs',
      print(extrinsicsByArgs({}, undefined, undefined, newest as ExtrinsicsOrderBy).query),
      'ID_DESC',
    ],
  ])('%s should order by what the indexer has', (_name, query, order) => {
    expect(query).toContain(`orderBy: [${order}`);
    expect(query).not.toContain('CREATED_AT');
  });
});
