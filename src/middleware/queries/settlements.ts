import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import { Context } from '~/internal';
import {
  createArgsAndFilters,
  eventIdentifierFields,
  getSizeAndOffset,
  orderByClause,
} from '~/middleware/queries/common';
import {
  AffirmStatusEnum,
  Instruction,
  InstructionAffirmationsOrderBy,
  InstructionEventEnum,
  InstructionEventsOrderBy,
  InstructionsOrderBy,
  InstructionStatusEnum,
  InstructionTypeEnum,
  LegsOrderBy,
  LegTypeEnum,
} from '~/middleware/types';
import { AssetHolderLike, HistoricalInstructionFilters, InstructionReadiness } from '~/types';
import { PaginatedQueryArgs } from '~/types/utils';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';
import {
  assetHolderLikeToMiddlewareHolder,
  bigNumberToMiddlewareSequenceId,
  momentToDate,
  u64ToBigNumber,
} from '~/utils/conversion';
import {
  allInOrder,
  asDid,
  getAssetIdForMiddleware,
  queryAllMiddlewarePages,
} from '~/utils/internal';

const legAttributes = `
            legIndex
            legType
            fromId
            fromPortfolioId
            fromAccountId
            toId
            toPortfolioId
            toAccountId
            assetId
            ticker
            amount
            nftIds
            addresses
            offChainReceipts {
              nodes {
                uid
                signerId
              }
            }
`;

const instructionAttributes = `
          id
          venueId
          status
          type
          endBlock
          endAfterBlock
          tradeDate
          valueDate
          mediators
          failureReason
          affirmations(orderBy: [${InstructionAffirmationsOrderBy.IdAsc}]) {
            totalCount
            nodes {
              identityId
              accountId
              portfolioId
              status
              isMediator
              expiry
            }
          }
          legs(orderBy: [${LegsOrderBy.LegIndexAsc}]) {
            totalCount
            nodes {
              ${legAttributes}
            }
          }
          memo
          createdEvent {
            ${eventIdentifierFields}
          }
          updatedEvent {
            ${eventIdentifierFields}
          }
`;

const instructionAffirmationAttributes = `
      id
      identityId
      accountId
      portfolioId
      affirmedById
      signerId
      offChainReceiptId
      offChainReceipt {
        leg {
          id
          legIndex
        }
        signerId
      }
      status
      isAutomaticallyAffirmed
      isMediator
      expiry
`;

/**
 * The filter keys that hold an Instruction or Venue id
 */
const sequenceIdKeys = new Set(['id', 'venueId', 'instructionId']);

/**
 * @hidden
 *
 * An Instruction or Venue id is the chain's sequence number. The builders take it as a number and
 *   pad it the way the middleware stores it, so a caller cannot pass a form that matches nothing.
 *   Only the id keys are padded, so another number in the filters is left as it is
 */
function withMiddlewareIds(filters: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(filters).map(([key, value]) => [
      key,
      sequenceIdKeys.has(key) && BigNumber.isBigNumber(value)
        ? bigNumberToMiddlewareSequenceId(value)
        : value,
    ])
  );
}

/**
 * @hidden
 */
export interface InstructionsQueryFilters {
  id?: BigNumber;
  venueId?: BigNumber;
  status?: InstructionStatusEnum;
}

/**
 * @hidden
 */
export interface InstructionEventsQueryFilters {
  instructionId: BigNumber;
  event?: InstructionEventEnum;
}

/**
 * @hidden
 */
export interface InstructionAffirmationsQueryFilters {
  instructionId: BigNumber;
  status?: AffirmStatusEnum;
  identityId?: string;
  isMediator?: boolean;
}

/**
 * @hidden
 */
export interface LegsQueryFilters {
  instructionId: BigNumber;
  legType?: LegTypeEnum;
  legIndex?: number;
}

type InstructionPartiesVariables = Partial<
  // `orderBy` is interpolated into the query, not sent as a variable, like `size` and `start`
  Record<
    | 'identity'
    | 'asset'
    | 'sender'
    | 'receiver'
    | 'senderHolder'
    | 'receiverHolder'
    | 'mediator'
    | 'party',
    string
  > & {
    status?: InstructionStatusEnum | InstructionStatusEnum[];
    size?: number;
    start?: number;
  }
>;

/**
 * Query to get event details about instruction events
 */
export function instructionEventsQuery(
  filters: InstructionEventsQueryFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: InstructionEventsOrderBy | InstructionEventsOrderBy[]
): QueryOptions<PaginatedQueryArgs<Record<string, unknown>>> {
  const variables = withMiddlewareIds({ ...filters });
  const { args, filter } = createArgsAndFilters(variables, {
    event: 'InstructionEventEnum',
  });

  // the mediators of an instruction are one event with a row each, so `createdEventId` ties and
  //   `id` decides
  const ordering = orderByClause(
    orderBy,
    [InstructionEventsOrderBy.IdDesc],
    [InstructionEventsOrderBy.CreatedEventIdDesc, InstructionEventsOrderBy.IdDesc]
  );

  const query = gql`
    query InstructionEventsQuery
      ${args}
      {
      instructionEvents(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          id
          event
          identityId
          accountId
          portfolioId
          signerId
          failureReason
          offChainReceiptId
          offChainReceipt {
            legId
            signerId
            uid
          }
          createdEvent {
            ${eventIdentifierFields}
          }
        }
      }
    }
  `;

  return {
    query,
    variables: { ...variables, ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 *
 * Get a specific instruction within a venue for a specific event
 */
export function instructionsQuery(
  filters: InstructionsQueryFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: InstructionsOrderBy | InstructionsOrderBy[]
): QueryOptions<PaginatedQueryArgs<Record<string, unknown>>> {
  const variables = withMiddlewareIds({ ...filters });
  const { args, filter } = createArgsAndFilters(variables, {
    status: 'InstructionStatusEnum',
  });

  // `createdEventId` is `<block>/<event index>`, zero padded: block order, and unique
  const ordering = orderByClause(orderBy, [InstructionsOrderBy.CreatedEventIdDesc]);

  const query = gql`
    query InstructionsQuery
      ${args}
      {
      instructions(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          ${instructionAttributes}
        }
      }
    }
  `;

  return {
    query,
    variables: { ...variables, ...getSizeAndOffset(size, start) },
  };
}

/**
 * @hidden
 *
 * Get a specific instruction within a venue for a specific event
 */
export function instructionAffirmationsQuery(
  filters: InstructionAffirmationsQueryFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: InstructionAffirmationsOrderBy | InstructionAffirmationsOrderBy[]
): QueryOptions<PaginatedQueryArgs<Record<string, unknown>>> {
  const variables = withMiddlewareIds({ ...filters });
  const { args, filter } = createArgsAndFilters(variables, {
    status: 'AffirmStatusEnum',
    isMediator: 'Boolean',
  });

  // every holder's row is created with the instruction, so `createdEventId` ties and `id` decides
  const ordering = orderByClause(
    orderBy,
    [InstructionAffirmationsOrderBy.IdDesc],
    [InstructionAffirmationsOrderBy.CreatedEventIdDesc, InstructionAffirmationsOrderBy.IdDesc]
  );

  const query = gql`
    query InstructionAffirmationsQuery
      ${args}
      {
      instructionAffirmations(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          ${instructionAffirmationAttributes}
        }
      }
    }
  `;

  return {
    query,
    variables: {
      ...variables,
      ...(size ? { size: size.toNumber() } : {}),
      ...(start ? { start: start.toNumber() } : {}),
    },
  };
}

/**
 * @hidden
 *
 * Get a specific instruction within a venue for a specific event
 */
export function legsQuery(
  filters: LegsQueryFilters,
  size?: BigNumber,
  start?: BigNumber,
  orderBy?: LegsOrderBy | LegsOrderBy[]
): QueryOptions<PaginatedQueryArgs<Record<string, unknown>>> {
  const variables = withMiddlewareIds({ ...filters });
  const { args, filter } = createArgsAndFilters(variables, {
    legType: 'LegTypeEnum',
    legIndex: 'Int',
  });

  // `legIndex` is unique within the instruction this query always filters by
  const ordering = orderByClause(orderBy, [LegsOrderBy.LegIndexAsc]);
  const query = gql`
    query LegsQuery
      ${args}
      {
      legs(
        ${filter}
        first: $size
        offset: $start
        orderBy: [${ordering}]
      ) {
        totalCount
        nodes {
          ${legAttributes}
        }
      }
    }
  `;

  return {
    query,
    variables: {
      ...variables,
      ...(size ? { size: size.toNumber() } : {}),
      ...(start ? { start: start.toNumber() } : {}),
    },
  };
}

/**
 * @hidden
 *
 * Give each instruction all of its legs and affirmations. The middleware returns at most 100 of each
 *   inside an instruction. An instruction can have up to 120 legs (10 fungible, 100 NFT and 10
 *   off-chain) with a holder on each side, so those of an instruction with more are read on their own
 */
export function withAllLegsAndAffirmations<
  InstructionNode extends Pick<Instruction, 'id' | 'legs' | 'affirmations'>
>(instructions: InstructionNode[], context: Context): Promise<InstructionNode[]> {
  return allInOrder(
    instructions.map(async instruction => {
      const { id, legs, affirmations } = instruction;
      const instructionId = new BigNumber(id);

      const [allLegs, allAffirmations] = await Promise.all([
        legs.totalCount <= legs.nodes.length
          ? legs.nodes
          : queryAllMiddlewarePages(
              context,
              (size, start) => legsQuery({ instructionId }, size, start),
              'legs'
            ),
        affirmations.totalCount <= affirmations.nodes.length
          ? affirmations.nodes
          : queryAllMiddlewarePages(
              context,
              (size, start) =>
                instructionAffirmationsQuery(
                  { instructionId },
                  size,
                  start,
                  InstructionAffirmationsOrderBy.IdAsc
                ),
              'instructionAffirmations'
            ),
      ]);

      return {
        ...instruction,
        legs: { ...legs, nodes: allLegs },
        affirmations: { ...affirmations, nodes: allAffirmations },
      };
    })
  );
}

/**
 * @hidden
 *
 * A condition on an instruction, with the variables it uses
 */
interface InstructionConditions {
  clauses: string[];
  /**
   * the type and value of each variable, by name
   */
  variables: Record<string, { type: string; value: unknown }>;
}

/**
 * The instructions that can still be affirmed. A rejected one keeps its pending affirmations in the
 *   middleware, and so does one that failed at its end block, which can only be rejected. A mediator
 *   can affirm a locked one again, which it has to if its affirmation expires before a relock
 */
const affirmableClause = `{ or: [{ status: { in: [${InstructionStatusEnum.Created}, ${InstructionStatusEnum.Locked}] } }, { status: { equalTo: ${InstructionStatusEnum.Failed} }, type: { notEqualTo: ${InstructionTypeEnum.SettleOnBlock} } }] }`;

/**
 * @hidden
 *
 * A moment, as the middleware compares its dates: in UTC with no zone marker
 */
function middlewareMoment(time: number): { type: string; value: string } {
  return { type: 'Datetime!', value: new Date(time).toISOString().replace(/Z$/, '') };
}

/**
 * @hidden
 *
 * The time by the chain, which is what it compares locks and expiries with. This computer's clock can
 *   be off. It is only read for the filters that compare with it, and 0 for the rest
 */
async function chainTime(
  { readyFor, pendingMediator }: HistoricalInstructionFilters,
  context: Context
): Promise<number> {
  if (!readyFor && !pendingMediator) {
    return 0;
  }

  return momentToDate(await context.polymeshApi.query.timestamp.now()).getTime();
}

/**
 * @hidden
 *
 * The conditions for an affirmation that is still owed
 */
function pendingAffirmationConditions(
  { pendingParty, pendingHolder, pendingMediator }: HistoricalInstructionFilters,
  now: number,
  context: Context
): InstructionConditions {
  const clauses: string[] = [];
  const variables: InstructionConditions['variables'] = {};
  const pendingStatus = `status: { equalTo: ${AffirmStatusEnum.Pending} }`;
  const holderPending = `isMediator: { equalTo: false }, ${pendingStatus}`;

  if (pendingParty) {
    // the chain asks a portfolio's custodian to affirm, and its owner only if it has none
    clauses.push(
      `{ affirmations: { some: { ${holderPending}, or: [{ portfolio: { custodianId: { equalTo: $pendingParty } } }, { identityId: { equalTo: $pendingParty }, not: { portfolio: { custodianId: { isNull: false } } } }] } } }`
    );
    variables.pendingParty = { type: 'String!', value: asDid(pendingParty) };
  }

  if (pendingHolder) {
    const holders = (Array.isArray(pendingHolder) ? pendingHolder : [pendingHolder]).map(holder =>
      assetHolderLikeToMiddlewareHolder(holder, context)
    );

    clauses.push(
      `{ affirmations: { some: { ${holderPending}, or: [{ portfolioId: { in: $pendingPortfolios } }, { accountId: { in: $pendingAccounts } }] } } }`
    );
    variables.pendingPortfolios = {
      type: '[String!]!',
      value: holders.flatMap(holder => ('portfolioId' in holder ? [holder.portfolioId] : [])),
    };
    variables.pendingAccounts = {
      type: '[String!]!',
      value: holders.flatMap(holder => ('accountId' in holder ? [holder.accountId] : [])),
    };
  }

  if (pendingMediator) {
    clauses.push(
      `{ affirmations: { some: { isMediator: { equalTo: true }, identityId: { equalTo: $pendingMediator }, or: [{ ${pendingStatus} }, { expiry: { lessThanOrEqualTo: $now } }] } } }`
    );
    variables.pendingMediator = { type: 'String!', value: asDid(pendingMediator) };
    variables.now = middlewareMoment(now);
  }

  return { clauses: clauses.length ? [affirmableClause, ...clauses] : [], variables };
}

/**
 * @hidden
 *
 * The conditions the chain checks before it executes or locks an instruction, as far as the
 *   middleware holds what they need
 */
async function readinessConditions(
  readyFor: InstructionReadiness,
  now: number,
  context: Context
): Promise<InstructionConditions> {
  const {
    polymeshApi: {
      consts: {
        settlement: { maximumLockPeriod, relockCooldown },
      },
    },
  } = context;
  const lockPeriod = u64ToBigNumber(maximumLockPeriod).toNumber();

  // an off-chain leg has no affirmation of its own: it is affirmed once its receipt is claimed
  const allAffirmed = `{ affirmations: { none: { or: [{ status: { equalTo: ${AffirmStatusEnum.Pending} } }, { isMediator: { equalTo: true }, expiry: { lessThanOrEqualTo: $now } }] } } }, { legs: { none: { legType: { equalTo: ${LegTypeEnum.OffChain} }, offChainReceiptsExist: false } } }`;
  // nothing updates a locked instruction until it is unlocked or executed, so its last update is
  //   when it was locked
  const locked = (moment: string): string =>
    `{ status: { equalTo: ${InstructionStatusEnum.Locked} }, updatedEvent: { block: { datetime: ${moment} } } }`;

  if (readyFor === InstructionReadiness.Execution) {
    const latestBlock = await context.getLatestBlock();
    const unlockedReady = `{ or: [{ status: { equalTo: ${InstructionStatusEnum.Failed} } }, { status: { equalTo: ${InstructionStatusEnum.Created} }, type: { equalTo: ${InstructionTypeEnum.SettleManual} }, endAfterBlock: { lessThanOrEqualTo: $latestBlock } }] }`;

    return {
      clauses: [
        `{ or: [{ and: [${unlockedReady}, ${allAffirmed}] }, ${locked(
          '{ greaterThan: $lockedAfter }'
        )}] }`,
      ],
      variables: {
        now: middlewareMoment(now),
        latestBlock: { type: 'BigFloat!', value: latestBlock.toString() },
        lockedAfter: middlewareMoment(now - lockPeriod),
      },
    };
  }

  const cooldown = u64ToBigNumber(relockCooldown).toNumber();
  const notCoolingDown = `events: { none: { event: { equalTo: ${InstructionEventEnum.InstructionUnlocked} }, createdEvent: { block: { datetime: { greaterThan: $unlockedAfter } } } } }`;

  return {
    clauses: [
      `{ type: { equalTo: ${InstructionTypeEnum.SettleAfterLock} } }`,
      `{ or: [{ status: { in: [${InstructionStatusEnum.Created}, ${
        InstructionStatusEnum.Failed
      }] }, ${notCoolingDown} }, ${locked('{ lessThanOrEqualTo: $lockedBefore }')}] }`,
      allAffirmed,
    ],
    variables: {
      now: middlewareMoment(now),
      unlockedAfter: middlewareMoment(now - cooldown),
      lockedBefore: middlewareMoment(now - lockPeriod - cooldown),
    },
  };
}

/**
 * @hidden
 *
 */
export const buildHistoricalInstructionsQueryFilter = async (
  filters: HistoricalInstructionFilters,
  context: Context
): Promise<{
  args: string;
  filter: string;
  variables: InstructionPartiesVariables;
}> => {
  const {
    identity,
    asset,
    status,
    sender,
    receiver,
    senderHolder,
    receiverHolder,
    mediator,
    party,
    readyFor,
    size = new BigNumber(DEFAULT_GQL_PAGE_SIZE),
    start = new BigNumber(0),
  } = filters;

  const args = ['$start: Int', '$size: Int'];
  const baseFilter = [];
  const clauses: string[] = [];
  const legsFilter = [];
  const variables: InstructionPartiesVariables = {};

  if (identity) {
    args.push('$identity: String!');
    clauses.push('{ parties: { some: { identityId: { equalTo: $identity } } } }');
    variables.identity = asDid(identity);
  }

  if (mediator) {
    args.push('$mediator: String!');
    baseFilter.push('mediators: { containsKey: $mediator }');
    variables.mediator = asDid(mediator);
  }

  if (status) {
    const [type, operator] = Array.isArray(status)
      ? ['[InstructionStatusEnum!]!', 'in']
      : ['InstructionStatusEnum!', 'equalTo'];
    args.push(`$status: ${type}`);
    baseFilter.push(`status: { ${operator}: $status }`);
    variables.status = status;
  }

  if (party) {
    args.push('$party: String!');
    clauses.push('{ parties: { some: { identityId: { equalTo: $party } } } }');
    variables.party = asDid(party);
  }

  if (asset) {
    args.push('$asset: String!');
    legsFilter.push('assetId: { equalTo: $asset }');
    variables.asset = await getAssetIdForMiddleware(asset, context);
  }

  if (sender) {
    args.push('$sender: String!');
    legsFilter.push('fromId: { equalTo: $sender }');
    variables.sender = asDid(sender);
  }

  if (receiver) {
    args.push('$receiver: String!');
    legsFilter.push('toId: { equalTo: $receiver }');
    variables.receiver = asDid(receiver);
  }

  const holderFilters: ['from' | 'to', AssetHolderLike | undefined][] = [
    ['from', senderHolder],
    ['to', receiverHolder],
  ];
  holderFilters.forEach(([side, holder]) => {
    if (!holder) {
      return;
    }
    const middlewareHolder = assetHolderLikeToMiddlewareHolder(holder, context);
    const [column, value] =
      'portfolioId' in middlewareHolder
        ? ['PortfolioId', middlewareHolder.portfolioId]
        : ['AccountId', middlewareHolder.accountId];
    const variable = side === 'from' ? 'senderHolder' : 'receiverHolder';

    args.push(`$${variable}: String!`);
    legsFilter.push(`${side}${column}: { equalTo: $${variable} }`);
    variables[variable] = value;
  });

  if (legsFilter.length) {
    baseFilter.push(`legs: { some: { ${legsFilter.join(', ')} } }`);
  }

  const now = await chainTime(filters, context);
  const conditions = [
    pendingAffirmationConditions(filters, now, context),
    ...(readyFor ? [await readinessConditions(readyFor, now, context)] : []),
  ];
  // two filters can need the same variable, such as the time
  const conditionVariables = Object.entries(
    Object.assign(
      {},
      ...conditions.map(condition => condition.variables)
    ) as InstructionConditions['variables']
  );
  clauses.push(...conditions.flatMap(condition => condition.clauses));
  args.push(...conditionVariables.map(([name, { type }]) => `$${name}: ${type}`));

  // an input object can name a field only once, so more than one of these are a clause each
  if (clauses.length === 1 && !conditionVariables.length) {
    baseFilter.push(clauses[0]!.slice(2, -2));
  } else if (clauses.length) {
    baseFilter.push(`and: [${clauses.join(', ')}]`);
  }

  return {
    args: `(${args.join()})`,
    filter: baseFilter.length ? `filter: { ${baseFilter.join(', ')} }` : '',
    variables: {
      ...variables,
      ...Object.fromEntries(conditionVariables.map(([name, { value }]) => [name, value])),
      ...getSizeAndOffset(size, start),
    },
  };
};

/**
 * @hidden
 *
 * Get Instructions where an identity is involved
 */
export async function historicalInstructionsQuery(
  filters: HistoricalInstructionFilters,
  context: Context,
  orderBy?: InstructionsOrderBy | InstructionsOrderBy[]
): Promise<
  QueryOptions<PaginatedQueryArgs<Omit<HistoricalInstructionFilters, 'size' | 'start' | 'orderBy'>>>
> {
  const { args, filter, variables } = await buildHistoricalInstructionsQueryFilter(
    filters,
    context
  );

  // `createdEventId` is `<block>/<event index>`, zero padded: block order, and unique
  const ordering = orderByClause(orderBy, [InstructionsOrderBy.CreatedEventIdDesc]);

  const query = gql`
    query InstructionsQuery
    ${args}
     {
      instructions(
        ${filter}
        orderBy: [${ordering}]
        first: $size
        offset: $start
      ) {
        nodes {
            ${instructionAttributes}
        }
        totalCount
      }
    }
  `;

  return {
    query,
    variables,
  };
}
