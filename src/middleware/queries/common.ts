import { QueryOptions } from '@apollo/client/core';
import BigNumber from 'bignumber.js';
import gql from 'graphql-tag';

import { BlocksOrderBy, SubqueryVersionsOrderBy } from '~/middleware/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';

/**
 * @hidden
 *
 * The fields of an `Event` relation (such as `createdEvent` or `updatedEvent`) needed to build an
 * EventIdentifier with `middlewareEventToEventIdentifier`
 */
export const eventIdentifierFields = `
  eventIdx
  block {
    blockId
    hash
    datetime
  }
`;

/**
 * @hidden
 *
 * Get the latest processed block number
 */
export function latestBlockQuery(): QueryOptions {
  const query = gql`
    query latestBlock {
      blocks(first: 1, orderBy: [${BlocksOrderBy.BlockIdDesc}]) {
        nodes {
          blockId
        }
      }
    }
  `;

  return {
    query,
  };
}

/**
 * @hidden
 *
 * Middleware V2 heartbeat
 */
export function heartbeatQuery(): QueryOptions {
  const query = gql`
    query heartbeat {
      blocks(filter: { blockId: { equalTo: 1 } }) {
        nodes {
          blockId
        }
      }
    }
  `;

  return {
    query,
  };
}

/**
 * @hidden
 *
 * Get details about the SubQuery indexer
 */
export function metadataQuery(): QueryOptions {
  const query = gql`
    query Metadata {
      _metadata {
        chain
        specName
        genesisHash
        lastProcessedHeight
        lastProcessedTimestamp
        targetHeight
        indexerHealthy
        indexerNodeVersion
        queryNodeVersion
        dynamicDatasources
      }
    }
  `;

  return {
    query,
  };
}

/**
 * @hidden
 *
 * Get details about the latest Subquery version
 */
export function latestSqVersionQuery(): QueryOptions {
  const query = gql`
    query SubqueryVersions {
      subqueryVersions(orderBy: [${SubqueryVersionsOrderBy.IdDesc}], first: 1) {
        nodes {
          id
          version
        }
      }
    }
  `;

  return {
    query,
  };
}

/**
 * @hidden
 *
 * How a filter attribute is turned into a GQL variable and comparison
 */
export interface FilterSpec {
  /**
   * GQL type of the variable. Defaults to `String`
   */
  type?: string;
  /**
   * GQL comparison to apply. Defaults to `equalTo`
   */
  operator?: string;
  /**
   * the column to compare, when the filter is not named after it. Several filters can share one
   */
  column?: string;
}

/**
 * @hidden
 *
 * Build the GQL argument list and `filter:` block for the attributes actually supplied
 *
 * @param filters - filters to be applied
 * @param typeMap - the type of each attribute, or how it is compared. One that is missing is a `String`
 *   compared with `equalTo`
 * @param opts.clauses - conditions that always apply, as GQL. They must not name a column that is also
 *   filtered on
 * @param opts.paged - whether the query takes `$start` and `$size`. Defaults to true
 */
export function createArgsAndFilters(
  filters: Record<string, unknown>,
  typeMap: Record<string, string | FilterSpec>,
  { clauses = [], paged = true }: { clauses?: string[]; paged?: boolean } = {}
): {
  args: string;
  filter: string;
} {
  const args: string[] = paged ? ['$start: Int', '$size: Int'] : [];
  const conditions = new Map<string, string[]>();

  Object.keys(filters).forEach(attribute => {
    /*
     * a supplied value is filtered on even when it is falsy: `success: 0` means "only the failed
     * ones", and dropping it returned everything instead
     */
    if (filters[attribute] === undefined || filters[attribute] === null) {
      return;
    }

    const spec = typeMap[attribute] ?? {};
    const {
      type = 'String',
      operator = 'equalTo',
      column = attribute,
    }: FilterSpec = typeof spec === 'string' ? { type: spec } : spec;

    args.push(`$${attribute}: ${type}!`);
    conditions.set(column, [...(conditions.get(column) ?? []), `${operator}: $${attribute}`]);
  });

  const gqlFilters = [
    ...clauses,
    ...[...conditions].map(([column, checks]) => `${column}: { ${checks.join()} }`),
  ];

  return {
    args: args.length ? `(${args.join()})` : '',
    filter: gqlFilters.length ? `filter: { ${gqlFilters.join()} }` : '',
  };
}

/**
 * @hidden
 *
 * The column an ordering key names, without its direction
 */
function orderByColumn(key: string): string {
  return key.replace(/_(ASC|DESC)$/, '');
}

/**
 * @hidden
 *
 * Read an ordering the caller may have given as one key or as several
 */
export function toOrderByList<Key>(orderBy?: Key | Key[]): Key[] {
  if (orderBy === undefined) {
    return [];
  }

  return Array.isArray(orderBy) ? orderBy : [orderBy];
}

/**
 * @hidden
 *
 * Build a paginated query's `orderBy` list from the ordering the caller supplied.
 *
 * What a caller asks for comes first, and the keys that make the order unique follow it, rather
 * than being replaced by it: `first`/`offset` paging over an order that does not decide every row
 * repeats and skips rows. Those keys are left out where the caller already orders by their column,
 * and they run in the direction of the first key the caller gave, so that rows tied on what the
 * caller asked for come back in the order the caller asked for
 *
 * When the caller supplies no ordering at all, `defaultOrder` is used as is
 *
 * The indexer exposes no `CREATED_AT` ordering, which the SDK adds to every enum. It is read as the
 * column that holds when a row was created, before anything else looks at the ordering
 *
 * @param orderBy - ordering the caller supplied, if any
 * @param unique - the keys that make this query's order unique, in the direction it reads by default
 * @param defaultOrder - the ordering when the caller supplies none, which is `unique` unless passed
 * @param createdColumn - the column that orders the rows by creation, if they have no created event
 */
export function orderByClause<Key extends string>(
  orderBy: Key | Key[] | undefined,
  unique: Key[],
  defaultOrder: Key[] = unique,
  createdColumn = 'CREATED_EVENT_ID'
): string {
  const supplied = toOrderByList(orderBy).map(
    key => key.replace(/^CREATED_AT_/, `${createdColumn}_`) as Key
  );

  if (!supplied.length) {
    return defaultOrder.join(', ');
  }

  const orderedColumns = new Set(supplied.map(orderByColumn));
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const direction = /_(ASC|DESC)$/.exec(supplied[0]!)?.[1];

  const tiebreaker = unique
    .filter(key => !orderedColumns.has(orderByColumn(key)))
    .map(key => (direction ? (`${orderByColumn(key)}_${direction}` as Key) : key));

  return [...supplied, ...tiebreaker].join(', ');
}

/**
 * Create args and filters to be supplied to GQL query
 *
 * @param size - size of the page
 * @param start - offset of the page
 *
 * @hidden
 */
export function getSizeAndOffset(
  size?: BigNumber,
  start?: BigNumber
): { size: number; start: number } {
  return {
    size: size?.toNumber() ?? DEFAULT_GQL_PAGE_SIZE,
    start: start?.toNumber() ?? 0,
  };
}

/**
 * Remove undefined values from the variables object
 *
 * @param variables - variables to be supplied to GQL query
 *
 * @hidden
 */
export function removeUndefinedValues(
  variables: Record<string | number | symbol, unknown>
): Record<string | number | symbol, unknown> {
  return Object.fromEntries(Object.entries(variables).filter(([, value]) => value !== undefined));
}
