import BigNumber from 'bignumber.js';

import {
  consumeAddMultiSigSignerAuthorization,
  ConsumeAddMultiSigSignerAuthorizationParams,
  consumeAuthorizationRequests,
  ConsumeAuthorizationRequestsParams,
  consumeJoinOrRotateAuthorization,
  ConsumeJoinOrRotateAuthorizationParams,
  Context,
  Entity,
  Identity,
  PolymeshError,
} from '~/internal';
import {
  Authorization,
  AuthorizationType,
  ErrorCode,
  NoArgsProcedureMethod,
  Signer,
  SignerType,
  SignerValue,
} from '~/types';
import { HumanReadableType } from '~/types/utils';
import { bigNumberToU64, signerToSignerValue, signerValueToSignatory } from '~/utils/conversion';
import {
  areAgentRequestsOutdated,
  createProcedureMethod,
  isAuthorizationOutdated,
  toHumanReadable,
} from '~/utils/internal';

export interface UniqueIdentifiers {
  authId: BigNumber;
}

export interface HumanReadable {
  issuer: HumanReadableType<Identity>;
  expiry: string | null;
  target: SignerValue;
  data: HumanReadableType<Authorization>;
  id: string;
}

export interface Params {
  target: Signer;
  issuer: Identity;
  expiry: Date | null;
  data: Authorization;
}

/**
 * Represents a request made by an Identity to another Identity (or Account) for some sort of authorization. This has multiple uses. For example, if Alice
 *   wants to transfer ownership of one of her Assets to Bob, this method emits an authorization request for Bob,
 *   who then has to accept it in order to complete the ownership transfer
 */
export class AuthorizationRequest extends Entity<UniqueIdentifiers, HumanReadable> {
  /**
   * @hidden
   * Check if a value is of type {@link UniqueIdentifiers}
   */
  public static override isUniqueIdentifiers(identifier: unknown): identifier is UniqueIdentifiers {
    const { authId } = identifier as UniqueIdentifiers;

    return BigNumber.isBigNumber(authId);
  }

  /**
   * Identity or Account to which the request was emitted
   */
  public target: Signer;

  /**
   * Identity that emitted the request
   */
  public issuer: Identity;

  /**
   * Authorization Request data corresponding to type of Authorization
   *
   * | Type                            | Data                            |
   * |---------------------------------|---------------------------------|
   * | Add Relayer Paying Key          | Beneficiary, Relayer, Allowance |
   * | Become Agent                    | Permission Group                |
   * | Attest Primary Key Rotation     | DID                             |
   * | Rotate Primary Key              | N/A                             |
   * | Rotate Primary Key to Secondary | Permissions                     |
   * | Transfer Ticker                 | Ticker                          |
   * | Add MultiSig Signer             | Account                         |
   * | Transfer Asset Ownership        | Ticker                          |
   * | Join Identity                   | Permissions                     |
   * | Portfolio Custody               | Portfolio                       |
   */
  public data: Authorization;

  /**
   * date at which the Authorization Request expires and can no longer be accepted.
   *   At this point, a new Authorization Request must be emitted. Null if the Request never expires
   */
  public expiry: Date | null;

  /**
   * internal identifier for the Request (used to accept/reject/cancel)
   */
  public authId: BigNumber;

  /**
   * @hidden
   */
  public constructor(args: UniqueIdentifiers & Params, context: Context) {
    const { target, issuer, expiry, data, ...identifiers } = args;

    super(identifiers, context);

    const { authId } = identifiers;

    this.target = target;
    this.issuer = issuer;
    this.authId = authId;
    this.expiry = expiry;
    this.data = data;

    this.accept = createProcedureMethod<
      | ConsumeAuthorizationRequestsParams
      | ConsumeJoinOrRotateAuthorizationParams
      | ConsumeAddMultiSigSignerAuthorizationParams,
      void,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      any
    >(
      {
        getProcedureAndArgs: () => {
          switch (this.data.type) {
            case AuthorizationType.OldAddRelayerPayingKey: {
              throw new PolymeshError({
                code: ErrorCode.NotSupported,
                message:
                  'Accepting this type of Authorization Request is no longer supported. Use AccountManagement.approveSubsidy instead',
              });
            }
            case AuthorizationType.JoinIdentity:
            case AuthorizationType.RotatePrimaryKey:
            case AuthorizationType.RotatePrimaryKeyToSecondary: {
              return [consumeJoinOrRotateAuthorization, { authRequest: this, accept: true }];
            }
            case AuthorizationType.AddMultiSigSigner: {
              return [consumeAddMultiSigSignerAuthorization, { authRequest: this, accept: true }];
            }
            default: {
              return [consumeAuthorizationRequests, { authRequests: [this], accept: true }];
            }
          }
        },
        voidArgs: true,
      },
      context
    );

    this.remove = createProcedureMethod<
      | ConsumeAuthorizationRequestsParams
      | ConsumeJoinOrRotateAuthorizationParams
      | ConsumeAddMultiSigSignerAuthorizationParams,
      void,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      any
    >(
      {
        getProcedureAndArgs: () => {
          switch (this.data.type) {
            case AuthorizationType.JoinIdentity:
            case AuthorizationType.RotatePrimaryKey:
            case AuthorizationType.RotatePrimaryKeyToSecondary: {
              return [consumeJoinOrRotateAuthorization, { authRequest: this, accept: false }];
            }
            case AuthorizationType.AddMultiSigSigner: {
              return [consumeAddMultiSigSignerAuthorization, { authRequest: this, accept: false }];
            }
            default: {
              return [consumeAuthorizationRequests, { authRequests: [this], accept: false }];
            }
          }
        },
        voidArgs: true,
      },
      context
    );
  }

  /**
   * Accept the Authorization Request. You must be the target of the Request to be able to accept it
   *
   * @throws if the Authorization Request has expired, or is {@link isOutdated | outdated}
   */
  public accept: NoArgsProcedureMethod<void>;

  /**
   * Remove the Authorization Request
   *
   * - If you are the Request issuer, this will cancel the Authorization
   * - If you are the Request target, this will reject the Authorization
   *
   * @note an expired Request can be removed. Until it is, it counts towards the number of Requests
   *   its issuer can have open
   * @note when the target Account rejects a `JoinIdentity`, `RotatePrimaryKey`,
   *   `RotatePrimaryKeyToSecondary` or `AddMultiSigSigner` Request, its issuer pays the fee, unless
   *   the Request can no longer be accepted because it has expired or is {@link isOutdated | outdated}.
   *   The chain makes the target pay to remove one of those
   */
  public remove: NoArgsProcedureMethod<void>;

  /**
   * Returns whether the Authorization Request has expired
   */
  public isExpired(): boolean {
    const { expiry } = this;

    return expiry !== null && expiry < new Date();
  }

  /**
   * Returns whether the chain has voided the Authorization Request. When an Account is removed from an Identity or a MultiSig,
   *   every Request made to it so far can no longer be accepted, but stays on chain until it is removed. The same goes for
   *   every `BecomeAgent` Request for an Asset made to an Identity, when it stops being an Agent of that Asset
   *
   * @note no other Request made to an Identity can be outdated, and chains before 8.2 don't void `BecomeAgent` Requests
   * @note this is about Requests that are still on chain. It can be true of one that was accepted before the Account or Agent
   *   was removed
   */
  public async isOutdated(): Promise<boolean> {
    const { authId, target, context } = this;

    const targetValue = signerToSignerValue(target);

    if (targetValue.type === SignerType.Identity) {
      const [isOutdated] = await areAgentRequestsOutdated([this], context);

      return isOutdated!;
    }

    const rawOutdatedId = await context.polymeshApi.query.identity.outdatedAuthorizations(
      signerValueToSignatory(targetValue, context)
    );

    return isAuthorizationOutdated(authId, rawOutdatedId);
  }

  /**
   * Determine whether this Authorization Request exists on chain
   */
  public async exists(): Promise<boolean> {
    const { authId, target, context } = this;

    const auth = await context.polymeshApi.query.identity.authorizations(
      signerValueToSignatory(signerToSignerValue(target), context),
      bigNumberToU64(authId, context)
    );

    return auth.isSome;
  }

  /**
   * Return the Authorization's static data
   */
  public toHuman(): HumanReadable {
    const { data, issuer, target, expiry, authId } = this;

    return toHumanReadable({
      id: authId,
      expiry,
      data,
      issuer,
      target: signerToSignerValue(target),
    });
  }
}
