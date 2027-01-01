import BigNumber from 'bignumber.js';

import { AuthorizationRequest, Authorizations, Identity, PolymeshError } from '~/internal';
import { ErrorCode, PaginationOptions, ResultSet } from '~/types';
import { tuple } from '~/types/utils';
import { bigNumberToU64, signatoryToSignerValue, stringToIdentityId } from '~/utils/conversion';
import { defusePromise, requestPaginated } from '~/utils/internal';

/**
 * Handles all Identity Authorization related functionality
 */
export class IdentityAuthorizations extends Authorizations<Identity> {
  /**
   * Fetch all pending authorization requests issued by this Identity
   *
   * @param paginationOpts.includeExpired - whether to include expired authorizations. Defaults to false
   * @param paginationOpts.includeOutdated - whether to include the authorizations that the chain has voided because the
   *   Account they were sent to has been removed from an Identity or a MultiSig since, or the Identity as an Agent
   *   of the Asset. Defaults to false
   * @param paginationOpts.size - page size. Reads every request if not passed
   * @param paginationOpts.start - key to start the page from, which needs a `size`
   *
   * @throws if `start` is passed without `size`
   *
   * @note supports pagination
   * @note expired and outdated requests are left out after a page is read, so a page can hold fewer requests than
   *   `size`, or none, when more remain. Only a null `next` means that there are no more
   * @note expiry is checked against this machine's clock, as `accept()` checks it
   */
  public async getSent(
    paginationOpts: Partial<PaginationOptions> & {
      includeExpired?: boolean;
      includeOutdated?: boolean;
    } = {}
  ): Promise<ResultSet<AuthorizationRequest>> {
    const { includeExpired = false, includeOutdated = false, size, start } = paginationOpts;

    if (start && !size) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'A start key needs a page size',
        data: { start },
      });
    }

    const {
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
      context,
      parent: { did },
    } = this;

    const { entries, lastKey: next } = await requestPaginated(identity.authorizationsGiven, {
      arg: stringToIdentityId(did, context),
      paginationOpts: size && { size, start },
    });

    const authQueryParams = entries.map(([storageKey, signatory]) =>
      tuple(signatory, storageKey.args[1])
    );

    const authorizations = await identity.authorizations.multi(authQueryParams);

    const data = this.createAuthorizationRequests(
      authorizations.map((auth, index) => ({
        auth: auth.unwrap(),
        target: signatoryToSignerValue(authQueryParams[index]![0]),
      }))
    );

    const unexpired = includeExpired ? data : data.filter(request => !request.isExpired());

    return {
      data: includeOutdated ? unexpired : await this.excludeOutdated(unexpired),
      next,
    };
  }

  /**
   * Retrieve a single Authorization Request targeting or issued by this Identity by its ID
   *
   * @throws if there is no Authorization Request with the passed ID targeting or issued by this Identity
   *
   * @note an expired Authorization Request is still returned. Check
   *   {@link api/entities/AuthorizationRequest!AuthorizationRequest.isExpired | isExpired} before acting on it.
   *   The same goes for an {@link api/entities/AuthorizationRequest!AuthorizationRequest.isOutdated | outdated} one
   */
  public override async getOne(args: { id: BigNumber }): Promise<AuthorizationRequest> {
    const {
      context,
      parent: { did },
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
    } = this;

    const { id } = args;

    const rawId = bigNumberToU64(id, context);

    /*
     * We're using `defusePromise` here because if the id corresponds to a sent auth,
     * we don't care about the error, and if it doesn't, then we return the promise and
     * the error will be handled by the caller
     */
    const gettingReceivedAuth = defusePromise(super.getOne({ id }));

    /**
     * `authorizations` storage only returns results for the authorization target,
     * so `authorizationsGiven` needs to be queried first to find the relevant target if present
     */
    const targetSignatory = await identity.authorizationsGiven(
      stringToIdentityId(did, context),
      rawId
    );

    if (!targetSignatory.isEmpty) {
      const auth = await identity.authorizations(targetSignatory, rawId);
      const target = signatoryToSignerValue(targetSignatory);

      return this.createAuthorizationRequests([{ auth: auth.unwrap(), target }])[0]!;
    }

    return gettingReceivedAuth;
  }
}
