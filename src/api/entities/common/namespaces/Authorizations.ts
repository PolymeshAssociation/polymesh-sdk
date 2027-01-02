import { Vec } from '@polkadot/types/codec';
import { PolymeshPrimitivesAuthorization } from '@polkadot/types/lookup';
import { isHex } from '@polkadot/util';
import BigNumber from 'bignumber.js';

import { Account, AuthorizationRequest, Identity, Namespace, PolymeshError } from '~/internal';
import {
  AuthorizationArgs,
  authorizationsQuery,
  receivedAuthorizationsQuery,
} from '~/middleware/queries/authorizations';
import {
  Authorization as MiddlewareAuthorization,
  AuthorizationsOrderBy,
  AuthorizationStatusEnum,
  AuthTypeEnum,
  Query,
} from '~/middleware/types';
import {
  AuthorizationType,
  ErrorCode,
  MiddlewarePaginationOptions,
  ResultSet,
  Signer,
  SignerType,
  SignerValue,
} from '~/types';
import { Ensured, QueryArgs } from '~/types/utils';
import {
  authorizationDataToAuthorization,
  authorizationTypeToMeshAuthorizationType,
  authorizationTypeToMiddlewareAuthorizationType,
  bigNumberToU64,
  booleanToBool,
  identityIdToString,
  middlewareAuthorizationDataToAuthorization,
  middlewareDateToDate,
  momentToDate,
  signerToSignerValue,
  signerValueToSignatory,
  signerValueToSigner,
  u64ToBigNumber,
} from '~/utils/conversion';
import {
  areAgentRequestsOutdated,
  asAccount,
  asIdentity,
  calculateNextKey,
  isAuthorizationOutdated,
} from '~/utils/internal';

/**
 * Handles all Authorization related functionality
 */
export class Authorizations<Parent extends Signer> extends Namespace<Parent> {
  /**
   * Fetch all pending Authorization Requests for which this Signer is the target
   *
   * @param opts.type - fetch only authorizations of this type. Fetches all types if not passed
   * @param opts.includeExpired - whether to include expired authorizations. Defaults to false.
   *   The chain applies this filter, against the timestamp of the last block
   * @param opts.includeOutdated - whether to include the authorizations that the chain has voided because this Account
   *   has been removed from an Identity or a MultiSig since, or this Identity as an Agent of the Asset. Defaults to false
   *
   * @note an expired Authorization Request can't be accepted, but stays on chain until it is removed.
   *   When included, it can be told apart with {@link api/entities/AuthorizationRequest!AuthorizationRequest.isExpired | isExpired}.
   *   The same goes for an outdated one, with {@link api/entities/AuthorizationRequest!AuthorizationRequest.isOutdated | isOutdated}
   * @note `isExpired()` and `accept()` compare the expiry with this machine's clock, not the last block's
   *   timestamp. Within a few seconds of its expiry, a request listed here can still be refused by `accept()`
   */
  public async getReceived(opts?: {
    type?: AuthorizationType;
    includeExpired?: boolean;
    includeOutdated?: boolean;
  }): Promise<AuthorizationRequest[]> {
    const {
      context,
      parent,
      context: {
        polymeshApi: { call },
      },
    } = this;

    const { identityApi } = call;

    const signerValue = signerToSignerValue(parent);
    const signatory = signerValueToSignatory(signerValue, context);
    const rawBoolean = booleanToBool(opts?.includeExpired ?? false, context);

    let result: Vec<PolymeshPrimitivesAuthorization>;

    if (opts?.type) {
      result = await identityApi.getFilteredAuthorizations(
        signatory,
        rawBoolean,
        authorizationTypeToMeshAuthorizationType(opts.type, context)
      );
    } else {
      result = await identityApi.getFilteredAuthorizations(signatory, rawBoolean, null);
    }

    const requests = this.createAuthorizationRequests(
      result.map(auth => ({ auth, target: signerValue }))
    );

    return opts?.includeOutdated ? requests : this.excludeOutdated(requests);
  }

  /**
   * Retrieve a single Authorization Request targeting this Signer by its ID
   *
   * @throws if there is no Authorization Request with the passed ID targeting this Signer
   *
   * @note an expired Authorization Request is still returned — it exists on chain until it is
   *   consumed or removed. Check {@link api/entities/AuthorizationRequest!AuthorizationRequest.isExpired | isExpired} before acting on it.
   *   The same goes for an {@link api/entities/AuthorizationRequest!AuthorizationRequest.isOutdated | outdated} one
   */
  public async getOne(args: { id: BigNumber }): Promise<AuthorizationRequest> {
    const {
      context,
      parent,
      context: {
        polymeshApi: { query },
      },
    } = this;
    const { id } = args;

    const signerValue = signerToSignerValue(parent);
    const signatory = signerValueToSignatory(signerValue, context);
    const rawId = bigNumberToU64(id, context);

    const auth = await query.identity.authorizations(signatory, rawId);

    if (auth.isNone) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'The Authorization Request does not exist',
      });
    }

    return this.createAuthorizationRequests([{ auth: auth.unwrap(), target: signerValue }])[0]!;
  }

  /**
   * @hidden
   *
   * Create an array of AuthorizationRequests from an array of on-chain Authorizations
   *
   * @note expired Authorizations are **not** filtered out here. Filtering made `getReceived`'s
   *   `includeExpired` inert (the chain already applies it), turned an expired `getOne` into an
   *   `undefined` behind a non-null assertion, and made `getSent` return short pages with a live cursor
   */
  protected createAuthorizationRequests(
    auths: { auth: PolymeshPrimitivesAuthorization; target: SignerValue }[]
  ): AuthorizationRequest[] {
    const { context } = this;

    return auths
      .map(auth => {
        const {
          auth: { expiry, authId, authorizationData: data, authorizedBy: issuer },
          target: rawTarget,
        } = auth;

        const target = signerValueToSigner(rawTarget, context);

        return {
          authId: u64ToBigNumber(authId),
          expiry: expiry.isSome ? momentToDate(expiry.unwrap()) : null,
          data: authorizationDataToAuthorization(data, context),
          target,
          issuer: new Identity({ did: identityIdToString(issuer) }, context),
        };
      })
      .map(args => {
        return new AuthorizationRequest(args, context);
      });
  }

  /**
   * @hidden
   *
   * Leave out the requests that the chain has voided, which are those made to an Account that was removed
   *   since, and those to become an Agent made to an Identity that was removed as one since
   */
  protected async excludeOutdated(
    requests: AuthorizationRequest[]
  ): Promise<AuthorizationRequest[]> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
    } = this;

    const addressOf = ({ target }: AuthorizationRequest): string[] => {
      const { type, value } = signerToSignerValue(target);

      return type === SignerType.Account ? [value] : [];
    };

    const addresses = [...new Set(requests.flatMap(addressOf))];

    const [rawOutdatedIds, areOutdatedForAgent] = await Promise.all([
      addresses.length
        ? identity.outdatedAuthorizations.multi(
            addresses.map(value =>
              signerValueToSignatory({ type: SignerType.Account, value }, context)
            )
          )
        : [],
      areAgentRequestsOutdated(requests, context),
    ]);

    return requests.filter((request, index) => {
      const [address] = addressOf(request);
      const rawOutdatedId = address && rawOutdatedIds[addresses.indexOf(address)];

      return (
        !areOutdatedForAgent[index] &&
        (!rawOutdatedId || !isAuthorizationOutdated(request.authId, rawOutdatedId))
      );
    });
  }

  /**
   * Fetch a page of the Authorization Requests this Signer can still act on, newest first by default
   *
   * @param opts.alsoFor - other Identities and Accounts whose requests to list together with this
   *   Signer's, such as an Identity's keys. The `target` of each request says who it is for. An
   *   address has to be in the chain's SS58 format
   * @param opts.type - fetch only authorizations of this type. Fetches all types if not passed
   * @param opts.includeExpired - whether to include expired authorizations. Defaults to false
   * @param opts.includeOutdated - whether to include the authorizations that the chain has voided because the
   *   Account they were sent to has been removed from an Identity or a MultiSig since, or the Identity as an Agent
   *   of the Asset. Defaults to false
   * @param opts.orderBy - order of the results
   * @param opts.size - page size
   * @param opts.start - page offset
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note outdated requests are left out after a page is read, so a page can hold fewer requests than `size`, or
   *   none, when more remain. Only a null `next` means that there are no more, and `count` includes the outdated ones
   * @note expiry is checked against this machine's clock, as `accept()` checks it
   * @note use {@link getReceived} to read them from the chain, all at once
   */
  public async getReceivedPage(
    opts: MiddlewarePaginationOptions & {
      alsoFor?: (string | Identity | Account)[];
      type?: AuthorizationType;
      includeExpired?: boolean;
      includeOutdated?: boolean;
      orderBy?: AuthorizationsOrderBy | AuthorizationsOrderBy[];
    } = {}
  ): Promise<ResultSet<AuthorizationRequest>> {
    const { context, parent } = this;
    const {
      alsoFor = [],
      type,
      includeExpired = false,
      includeOutdated = false,
      orderBy,
      size,
      start,
    } = opts;

    // an Account refuses an address the middleware could not match, such as one in another format
    const toSigner = (target: string | Identity | Account): Identity | Account => {
      if (typeof target !== 'string') {
        return target;
      }

      return isHex(target) ? asIdentity(target, context) : asAccount(target, context);
    };

    const targets = [
      signerToSignerValue(parent),
      ...alsoFor.map(target => signerToSignerValue(toSigner(target))),
    ];
    const valuesOf = (kind: SignerType): string[] => [
      ...new Set(targets.filter(target => target.type === kind).map(({ value }) => value)),
    ];

    const {
      data: {
        authorizations: { totalCount, nodes },
      },
    } = await context.queryMiddleware<Ensured<Query, 'authorizations'>>(
      receivedAuthorizationsQuery(
        {
          dids: valuesOf(SignerType.Identity),
          addresses: valuesOf(SignerType.Account),
          type: type && authorizationTypeToMiddlewareAuthorizationType(type),
          now: includeExpired ? undefined : new Date().toISOString(),
        },
        size,
        start,
        orderBy
      )
    );

    const requests = nodes.map(node => this.middlewareToAuthorizationRequest(node));
    const count = new BigNumber(totalCount);

    return {
      data: includeOutdated ? requests : await this.excludeOutdated(requests),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Fetch all historical Authorization Requests for which this Signer is the target, newest first
   *   unless `opts.orderBy` says otherwise
   *
   * @param opts.type - fetch only authorizations of this type. Fetches all types if not passed
   * @param opts.status - fetch only authorizations with this status. Fetches all statuses if not passed
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results, newest first by default
   *   (`AuthorizationsOrderBy.CreatedEventIdDesc`): one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note supports pagination
   * @note uses the middlewareV2
   */
  public async getHistoricalAuthorizations(
    opts: MiddlewarePaginationOptions & {
      status?: AuthorizationStatusEnum;
      type?: AuthTypeEnum;
      orderBy?: AuthorizationsOrderBy | AuthorizationsOrderBy[];
    } = {}
  ): Promise<ResultSet<AuthorizationRequest>> {
    const { context, parent } = this;

    const signerValue = signerToSignerValue(parent);

    const { status, type, start, size, orderBy = AuthorizationsOrderBy.CreatedEventIdDesc } = opts;

    const filters: QueryArgs<MiddlewareAuthorization, AuthorizationArgs> = {
      type,
      status,
    };
    if (signerValue.type === SignerType.Identity) {
      filters.toId = signerValue.value;
    } else {
      filters.toAccountId = signerValue.value;
    }

    const {
      data: {
        authorizations: { totalCount, nodes: authorizationResult },
      },
    } = await context.queryMiddleware<Ensured<Query, 'authorizations'>>(
      authorizationsQuery(filters, size, start, orderBy)
    );

    const data = authorizationResult.map(authorization =>
      this.middlewareToAuthorizationRequest(authorization)
    );

    const count = new BigNumber(totalCount);

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * @hidden
   */
  private middlewareToAuthorizationRequest(
    middlewareAuthorization: MiddlewareAuthorization
  ): AuthorizationRequest {
    const { context } = this;

    const {
      id,
      type: authType,
      data: authData,
      fromId,
      toAccountId,
      expiry,
    } = middlewareAuthorization;

    return new AuthorizationRequest(
      {
        authId: new BigNumber(id),
        expiry: expiry ? middlewareDateToDate(expiry) : null,
        data: middlewareAuthorizationDataToAuthorization(context, authType, authData),
        target: toAccountId
          ? new Account({ address: toAccountId }, context)
          : // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            new Identity({ did: middlewareAuthorization.toId! }, context),
        issuer: new Identity({ did: fromId }, context),
      },
      context
    );
  }
}
