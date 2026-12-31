import BigNumber from 'bignumber.js';
import { chunk, isEqual, uniqBy, uniqWith } from 'lodash';

import {
  Context,
  Identity,
  modifyClaims,
  PolymeshError,
  registerCustomClaimType,
} from '~/internal';
import {
  claimsGroupingQuery,
  claimsQuery,
  customClaimTypeQuery,
} from '~/middleware/queries/claims';
import { ClaimsOrderBy, CustomClaimTypesOrderBy, Query } from '~/middleware/types';
import {
  ClaimData,
  ClaimLookup,
  ClaimOperation,
  ClaimScope,
  ClaimType,
  ClaimTypeInput,
  CustomClaim,
  CustomClaimType,
  CustomClaimTypeWithDid,
  CustomClaimWithoutScope,
  ErrorCode,
  IdentityWithClaims,
  MiddlewarePaginationOptions,
  ModifyClaimsParams,
  NextKey,
  ProcedureMethod,
  RegisterCustomClaimTypeParams,
  ResultSet,
  Scope,
  ScopedClaim,
  ScopeType,
} from '~/types';
import { Ensured, tuple } from '~/types/utils';
import { DEFAULT_GQL_PAGE_SIZE, MAX_PAGE_SIZE } from '~/utils/constants';
import {
  bigNumberToU32,
  bytesToString,
  claimTypeInputToMiddlewareClaimTypeDetails,
  claimTypeToMeshClaimType,
  identityIdToString,
  meshClaimToClaim,
  middlewareClaimToClaimData,
  momentToDate,
  scopeToMeshScope,
  scopeToMiddlewareScope,
  signerToString,
  stringToIdentityId,
  toCustomClaimTypeWithIdentity,
  toIdentityWithClaimsArray,
  u32ToBigNumber,
} from '~/utils/conversion';
import {
  calculateNextKey,
  createProcedureMethod,
  getDid,
  queryAllMiddlewarePages,
} from '~/utils/internal';

/**
 * Handles all Claims related functionality
 */
export class Claims {
  private readonly context: Context;

  /**
   * @hidden
   */
  constructor(context: Context) {
    this.context = context;

    this.addClaims = createProcedureMethod<
      Omit<ModifyClaimsParams, 'operation'>,
      ModifyClaimsParams,
      void
    >(
      {
        getProcedureAndArgs: args => [
          modifyClaims,
          {
            ...args,
            operation: ClaimOperation.Add,
          } as ModifyClaimsParams,
        ],
      },
      context
    );

    this.editClaims = createProcedureMethod<
      Omit<ModifyClaimsParams, 'operation'>,
      ModifyClaimsParams,
      void
    >(
      {
        getProcedureAndArgs: args => [
          modifyClaims,
          {
            ...args,
            operation: ClaimOperation.Edit,
          } as ModifyClaimsParams,
        ],
      },
      context
    );

    this.revokeClaims = createProcedureMethod<
      Omit<ModifyClaimsParams, 'operation'>,
      ModifyClaimsParams,
      void
    >(
      {
        getProcedureAndArgs: args => [
          modifyClaims,
          {
            ...args,
            operation: ClaimOperation.Revoke,
          } as ModifyClaimsParams,
        ],
      },
      context
    );

    this.registerCustomClaimType = createProcedureMethod(
      { getProcedureAndArgs: args => [registerCustomClaimType, args] },
      context
    );
  }

  /**
   * Add claims to Identities
   *
   * @note required roles:
   *   - DID Registrar: if there is at least one CDD claim in the arguments
   */
  public addClaims: ProcedureMethod<Pick<ModifyClaimsParams, 'claims'>, void>;

  /**
   * Edit claims associated to Identities (only the expiry date can be modified)
   *
   * @note a claim can only be edited by the Identity that issued it
   *
   * @note required roles:
   *   - DID Registrar: if there is at least one CDD claim in the arguments
   */
  public editClaims: ProcedureMethod<Pick<ModifyClaimsParams, 'claims'>, void>;

  /**
   * Revoke claims from Identities
   *
   * @note a claim can only be revoked by the Identity that issued it
   */
  public revokeClaims: ProcedureMethod<Pick<ModifyClaimsParams, 'claims'>, void>;

  /**
   * Retrieve all claims issued by an Identity
   *
   * @param opts.target - Identity (optional, defaults to the signing Identity)
   * @param opts.includeExpired - whether to include expired claims. Defaults to true
   *
   * @note supports pagination
   * @note uses the middlewareV2
   */
  public async getIssuedClaims(
    opts: MiddlewarePaginationOptions & {
      target?: string | Identity;
      includeExpired?: boolean;
    } = {}
  ): Promise<ResultSet<ClaimData>> {
    const { context } = this;
    const { target, includeExpired = true, size, start } = opts;

    const did = await getDid(target, context);

    return context.getIdentityClaimsFromMiddleware({
      trustedClaimIssuers: [did],
      includeExpired,
      size,
      start,
    });
  }

  /**
   * Retrieve claims as a flat list, the latest first. {@link getIdentitiesWithClaims} groups them by
   *   target instead, and {@link getTargetingClaims} by issuer
   *
   * @param opts.targets - only the claims about these Identities
   * @param opts.issuers - only the claims these Identities made
   * @param opts.scope - only the claims with this scope
   * @param opts.claimTypes - only the claims of these types
   * @param opts.includeExpired - whether to include expired claims. Defaults to true
   * @param opts.orderBy - how to order the results. The read's own unique key is appended to whatever
   *   is passed, so paging cannot repeat or skip a row
   *
   * @note supports pagination, and `count` is the number of claims
   * @note uses the middlewareV2
   * @note revoked claims are left out. An empty list of targets or issuers matches no claim
   */
  public async getClaims(
    opts: MiddlewarePaginationOptions & {
      targets?: (string | Identity)[];
      issuers?: (string | Identity)[];
      scope?: Scope;
      claimTypes?: ClaimTypeInput[];
      includeExpired?: boolean;
      orderBy?: ClaimsOrderBy | ClaimsOrderBy[];
    } = {}
  ): Promise<ResultSet<ClaimData>> {
    const { context } = this;
    const {
      targets,
      issuers,
      scope,
      claimTypes,
      includeExpired = true,
      orderBy = [ClaimsOrderBy.CreatedEventIdDesc, ClaimsOrderBy.IdDesc],
      size,
      start,
    } = opts;

    // the query drops a filter with an empty list, and would read every claim
    if ([targets, issuers, claimTypes].some(filter => filter?.length === 0)) {
      return { data: [], next: null, count: new BigNumber(0) };
    }

    const {
      data: {
        claims: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'claims'>>(
      claimsQuery(
        {
          dids: targets?.map(signerToString),
          trustedClaimIssuers: issuers?.map(signerToString),
          scope: scope ? await scopeToMiddlewareScope(scope, context) : undefined,
          includeExpired,
          ...claimTypeInputToMiddlewareClaimTypeDetails(claimTypes),
        },
        size,
        start,
        orderBy
      )
    );

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map(claim => middlewareClaimToClaimData(claim, context)),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Retrieve a list of Identities with claims associated to them. Can be filtered using parameters
   *
   * @param opts.targets - Identities (or Identity IDs) for which to fetch targeting claims. Defaults to all targets
   * @param opts.trustedClaimIssuers - Identity IDs of claim issuers. Defaults to all claim issuers
   * @param opts.scope - scope of the claims to fetch. Defaults to any scope
   * @param opts.claimTypes - types of the claims to fetch. Defaults to any type
   * @param opts.includeExpired - whether to include expired claims. Defaults to true
   * @param opts.size - page size
   * @param opts.start - page offset
   *
   * @note supports pagination
   * @note uses the middleware V2
   */
  public async getIdentitiesWithClaims(
    opts: MiddlewarePaginationOptions & {
      targets?: (string | Identity)[];
      trustedClaimIssuers?: (string | Identity)[];
      scope?: Scope;
      claimTypes?: ClaimTypeInput[];
      includeExpired?: boolean;
    } = {}
  ): Promise<ResultSet<IdentityWithClaims>> {
    const { context } = this;

    const {
      targets,
      trustedClaimIssuers,
      scope,
      claimTypes,
      includeExpired = true,
      size = new BigNumber(DEFAULT_GQL_PAGE_SIZE),
      start = new BigNumber(0),
    } = opts;

    let targetIssuers;

    const filters = {
      scope: scope ? await scopeToMiddlewareScope(scope, context) : undefined,
      trustedClaimIssuers: trustedClaimIssuers?.map(trustedClaimIssuer =>
        signerToString(trustedClaimIssuer)
      ),
      includeExpired,
      ...claimTypeInputToMiddlewareClaimTypeDetails(claimTypes),
    };

    if (targets) {
      targetIssuers = targets.map(target => signerToString(target));
    } else {
      const {
        data: {
          claims: { groupedAggregates: groupedTargets },
        },
      } = await context.queryMiddleware<Ensured<Query, 'claims'>>(
        claimsGroupingQuery({
          ...filters,
        })
      );

      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      targetIssuers = groupedTargets!.map(groupedTarget => groupedTarget.keys!).flat();
    }

    // note: pagination count is based on the target issuers and not the claims count
    const count = new BigNumber(targetIssuers.length);

    // tooling-gql does pagination based on sorted target issuers, hence the explicit `sort()` function (as graphql doesn't sort the final data)
    targetIssuers.sort((a, b) => a.localeCompare(b));
    targetIssuers = targetIssuers.slice(start.toNumber(), size.plus(start).toNumber());

    // a page of targets can hold any number of claims. An empty page must not be queried: with no
    // `dids`, claimsQuery drops the target filter and would read every claim
    if (!targetIssuers.length) {
      return { data: [], next: null, count };
    }

    const nodes = await queryAllMiddlewarePages(
      context,
      (claimsSize, claimsStart) =>
        claimsQuery({ dids: targetIssuers, ...filters }, claimsSize, claimsStart),
      'claims'
    );

    const data = toIdentityWithClaimsArray(nodes, context, 'targetId');
    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * Retrieve all scopes in which claims have been made for the target Identity.
   *   If the scope is an asset DID, the corresponding ticker is returned as well
   *
   * @param opts.target - Identity for which to fetch claim scopes (optional, defaults to the signing Identity)
   * @note in order for scopes to include scopes for custom claims, middlewareV2 is required
   */
  public async getClaimScopes(opts: { target?: string | Identity } = {}): Promise<ClaimScope[]> {
    const { context } = this;
    const { target } = opts;
    const size = new BigNumber(DEFAULT_GQL_PAGE_SIZE);

    const [did, isMiddlewareAvailable] = await Promise.all([
      getDid(target, context),
      context.isMiddlewareAvailable(),
    ]);

    const customClaimScopeList: ClaimScope[] = [];

    if (isMiddlewareAvailable) {
      const { data, count, next } = await this.getIdentitiesWithClaims({
        targets: [did],
        includeExpired: false,
        size,
        start: new BigNumber(0),
      });

      const getClaimScopeFromClaim = (
        claim: ClaimData<CustomClaim | CustomClaimWithoutScope>
      ): ClaimScope => {
        if (claim.claim.scope) {
          return {
            scope: claim.claim.scope,
            assetId:
              claim.claim.scope.type === ScopeType.Asset ? claim.claim.scope.value : undefined,
          };
        }

        return { scope: null };
      };

      data.forEach(record => {
        const { claims: claimData } = record as {
          claims: ClaimData<CustomClaim | CustomClaimWithoutScope>[];
        };

        customClaimScopeList.push(...claimData.map(getClaimScopeFromClaim));
      });

      if (next && count && new BigNumber(next).gt(0) && count.gt(0)) {
        // fetch remaining scopes
        const promises = [];

        let start: NextKey = next;

        while (start && BigNumber.isBigNumber(start) && new BigNumber(start).gt(0)) {
          promises.push(
            this.getIdentitiesWithClaims({
              targets: [did],
              includeExpired: false,
              start,
              size,
            })
          );

          start = calculateNextKey(count, size.toNumber(), start);
        }

        const results: ResultSet<IdentityWithClaims>[] = await Promise.all(promises);

        results.forEach(record => {
          record.data.forEach(result => {
            const { claims: claimData } = result as { claims: ClaimData<CustomClaim>[] };

            customClaimScopeList.push(...claimData.map(getClaimScopeFromClaim));
          });
        });
      }
    }

    const identityClaimsFromChain = await context.getIdentityClaimsFromChain({
      targets: [did],
      includeExpired: true,
    });

    const claimScopeList = identityClaimsFromChain
      // @ts-expect-error - only Scoped Claims were fetched so this assertion is reasonable
      .filter(claim => claim.claim.scope)
      .map(({ claim }) => {
        // only Scoped Claims were fetched so this assertion is reasonable
        const {
          scope: { type, value },
        } = claim as ScopedClaim;

        let assetId: string | undefined;

        if (type === ScopeType.Asset) {
          assetId = value;
        }

        return {
          scope: {
            type,
            value,
          },
          assetId,
        };
      });

    return uniqWith(
      [...claimScopeList, ...customClaimScopeList.filter(scope => scope.scope)],
      isEqual
    );
  }

  /**
   * @hidden
   */
  private async getTargetingClaimsFromChain(
    context: Context,
    did: string,
    trustedClaimIssuers: (string | Identity)[] | undefined,
    includeExpired: boolean
  ): Promise<ResultSet<IdentityWithClaims>> {
    const identityClaimsFromChain = await context.getIdentityClaimsFromChain({
      targets: [did],
      trustedClaimIssuers: trustedClaimIssuers
        ? trustedClaimIssuers.map(signerToString)
        : undefined,
      includeExpired,
    });

    const issuers = uniqBy(
      identityClaimsFromChain.map(i => i.issuer),
      identity => identity.did
    );

    const identitiesWithClaims = issuers.map(identity => ({
      identity,
      claims: identityClaimsFromChain.filter(({ issuer }) => issuer.isEqual(identity)),
    }));

    return {
      data: identitiesWithClaims,
      next: null,
      count: new BigNumber(identitiesWithClaims.length),
    };
  }

  /**
   * Retrieve all claims issued about an Identity, grouped by claim issuer
   *
   * @param opts.target - Identity for which to fetch targeting claims (optional, defaults to the signing Identity)
   * @param opts.includeExpired - whether to include expired claims. Defaults to true
   *
   * @note supports pagination
   * @note uses the middlewareV2 (optional)
   */
  public async getTargetingClaims(
    opts: MiddlewarePaginationOptions & {
      target?: string | Identity;
      scope?: Scope;
      trustedClaimIssuers?: (string | Identity)[];
      includeExpired?: boolean;
    } = {}
  ): Promise<ResultSet<IdentityWithClaims>> {
    const { context } = this;

    const {
      target,
      trustedClaimIssuers,
      scope,
      includeExpired = true,
      size = new BigNumber(DEFAULT_GQL_PAGE_SIZE),
      start = new BigNumber(0),
    } = opts;

    const did = await getDid(target, context);

    const isMiddlewareAvailable = await context.isMiddlewareAvailable();

    if (isMiddlewareAvailable) {
      const filters = {
        dids: [did],
        scope: scope ? await scopeToMiddlewareScope(scope, context) : undefined,
        includeExpired,
      };

      let claimIssuers;
      if (trustedClaimIssuers) {
        claimIssuers = trustedClaimIssuers.map(signerToString);
      } else {
        const {
          data: {
            claims: { groupedAggregates: groupedIssuers },
          },
        } = await context.queryMiddleware<Ensured<Query, 'claims'>>(
          claimsGroupingQuery(filters, ClaimsOrderBy.IssuerIdAsc, 'ISSUER_ID')
        );

        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        claimIssuers = groupedIssuers!.map(groupedAggregate => groupedAggregate.keys!).flat();
      }

      // note: pagination count is based on the claim issuers and not the claims count
      const count = new BigNumber(claimIssuers.length);

      claimIssuers.sort((a, b) => a.localeCompare(b));
      claimIssuers = claimIssuers.slice(start.toNumber(), size.plus(start).toNumber());

      // a page of issuers can hold any number of claims. An empty page must not be queried: with no
      // issuers, claimsQuery drops the issuer filter and would read every issuer's claims
      if (!claimIssuers.length) {
        return { data: [], next: null, count };
      }

      const nodes = await queryAllMiddlewarePages(
        context,
        (claimsSize, claimsStart) =>
          claimsQuery({ trustedClaimIssuers: claimIssuers, ...filters }, claimsSize, claimsStart),
        'claims'
      );

      const data = toIdentityWithClaimsArray(nodes, context, 'issuerId');
      const next = calculateNextKey(count, data.length, start);

      return {
        data,
        next,
        count,
      };
    }

    return this.getTargetingClaimsFromChain(context, did, trustedClaimIssuers, includeExpired);
  }

  /**
   * Read one or several claims from the chain, each by the Identity it is about, its issuer, its type and
   *   its scope. A claim that was just added, edited or revoked is up to date, which it may not be yet in the
   *   reads that use the middleware
   *
   * @returns the claims in the order they were asked for, with `null` for each one that doesn't exist
   *
   * @note expired claims are included. `expiry` says when a claim expires
   */
  public async getClaimsFromChain(args: { claims: ClaimLookup[] }): Promise<(ClaimData | null)[]> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
    } = this;

    const keys = await Promise.all(
      args.claims.map(async ({ target, issuer, claim }) => {
        const scope = claim.type === ClaimType.CustomerDueDiligence ? undefined : claim.scope;

        return tuple(
          {
            target: stringToIdentityId(signerToString(target), context),
            claimType: claimTypeToMeshClaimType(
              claim.type === ClaimType.Custom ? claim : claim.type,
              context
            ),
          },
          {
            issuer: stringToIdentityId(signerToString(issuer), context),
            scope: scope ? await scopeToMeshScope(scope, context) : null,
          }
        );
      })
    );

    // a `.multi` read takes at most MAX_PAGE_SIZE keys
    const rawClaims = await Promise.all(
      chunk(keys, MAX_PAGE_SIZE.toNumber()).map(keyChunk => identity.claims.multi(keyChunk))
    );

    return rawClaims.flat().map((rawClaim, index) => {
      if (rawClaim.isNone) {
        return null;
      }

      const { claimIssuer, issuanceDate, lastUpdateDate, expiry, claim } = rawClaim.unwrap();

      return {
        target: new Identity({ did: signerToString(args.claims[index]!.target) }, context),
        issuer: new Identity({ did: identityIdToString(claimIssuer) }, context),
        issuedAt: momentToDate(issuanceDate),
        lastUpdatedAt: momentToDate(lastUpdateDate),
        expiry: expiry.isSome ? momentToDate(expiry.unwrap()) : null,
        claim: meshClaimToClaim(claim),
      };
    });
  }

  /**
   * Creates a custom claim type using the `name` and returns the `id` of the created claim type
   *
   * @throws if
   *  - the `name` is longer than allowed
   *  - a custom claim type with the same `name` already exists
   */
  public registerCustomClaimType: ProcedureMethod<RegisterCustomClaimTypeParams, BigNumber>;

  /**
   * Retrieves a custom claim type based on its name
   *
   * @param name - The name of the custom claim type to retrieve
   */
  public async getCustomClaimTypeByName(name: string): Promise<CustomClaimType | null> {
    const {
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
    } = this;

    const customClaimTypeIdOpt = await identity.customClaimsInverse(name);

    if (customClaimTypeIdOpt.isEmpty) {
      return null;
    }

    return { id: u32ToBigNumber(customClaimTypeIdOpt.value), name };
  }

  /**
   * Retrieves a custom claim type based on its ID
   *
   * @param id - The ID of the custom claim type to retrieve
   */
  public async getCustomClaimTypeById(id: BigNumber): Promise<CustomClaimType | null> {
    const { context } = this;
    const {
      polymeshApi: {
        query: { identity },
      },
    } = context;

    const customClaimTypeIdOpt = await identity.customClaims(bigNumberToU32(id, context));

    if (customClaimTypeIdOpt.isEmpty) {
      return null;
    }

    return { id, name: bytesToString(customClaimTypeIdOpt.value) };
  }

  /**
   * Retrieve registered CustomClaimTypes
   *
   * @param opts.dids - Fetch CustomClaimTypes issued by the given `dids`
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note supports pagination
   * @note uses the middlewareV2 (Required)
   */
  public async getAllCustomClaimTypes(
    opts: MiddlewarePaginationOptions & {
      dids?: string[];
      orderBy?: CustomClaimTypesOrderBy | CustomClaimTypesOrderBy[];
    } = {}
  ): Promise<ResultSet<CustomClaimTypeWithDid>> {
    const { context } = this;

    const isMiddlewareAvailable = await context.isMiddlewareAvailable();

    if (!isMiddlewareAvailable) {
      throw new PolymeshError({
        code: ErrorCode.MiddlewareError,
        message: 'Cannot perform this action without an active middleware V2 connection',
      });
    }

    const {
      size = new BigNumber(DEFAULT_GQL_PAGE_SIZE),
      start = new BigNumber(0),
      dids,
      orderBy,
    } = opts;

    const {
      data: {
        customClaimTypes: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'customClaimTypes'>>(
      customClaimTypeQuery(size, start, dids, orderBy)
    );

    const count = new BigNumber(totalCount);
    const next = calculateNextKey(new BigNumber(totalCount), nodes.length, start);

    return {
      data: toCustomClaimTypeWithIdentity(nodes),
      next,
      count,
    };
  }
}
