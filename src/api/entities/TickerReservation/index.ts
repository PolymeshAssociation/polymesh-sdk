import {
  PalletAssetAssetDetails,
  PalletAssetTickerRegistration,
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesIdentityId,
} from '@polkadot/types/lookup';
import { Option } from '@polkadot/types-codec';

import { subscribeWithRetry } from '~/base/utils';
import {
  AuthorizationRequest,
  Context,
  createAsset,
  Entity,
  FungibleAsset,
  Identity,
  reserveTicker,
  transferTickerOwnership,
} from '~/internal';
import {
  CreateAssetParams,
  NoArgsProcedureMethod,
  ProcedureMethod,
  SubCallback,
  TickerReservationDetails,
  TickerReservationStatus,
  TransferTickerOwnershipParams,
  UnsubCallback,
} from '~/types';
import {
  assetIdToString,
  identityIdToString,
  momentToDate,
  stringToTicker,
} from '~/utils/conversion';
import { assertTickerValid, createProcedureMethod, requestMulti } from '~/utils/internal';

/**
 * Properties that uniquely identify a TickerReservation
 */
export interface UniqueIdentifiers {
  ticker: string;
}

/**
 * Represents a reserved Asset symbol in the Polymesh blockchain. Ticker reservations expire
 *   after a set length of time, after which they can be reserved by another Identity.
 *   A Ticker must be previously reserved by an Identity for that Identity to be able create an Asset with it
 */
export class TickerReservation extends Entity<UniqueIdentifiers, string> {
  /**
   * @hidden
   * Check if a value is of type {@link UniqueIdentifiers}
   */
  public static override isUniqueIdentifiers(identifier: unknown): identifier is UniqueIdentifiers {
    const { ticker } = identifier as UniqueIdentifiers;

    return typeof ticker === 'string';
  }

  /**
   * reserved ticker
   */
  public ticker: string;

  /**
   * @hidden
   */
  constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    const { ticker } = identifiers;

    assertTickerValid(ticker);

    this.ticker = ticker;

    this.extend = createProcedureMethod(
      {
        getProcedureAndArgs: () => [reserveTicker, { ticker, extendPeriod: true }],
        voidArgs: true,
      },
      context
    );

    this.createAsset = createProcedureMethod(
      {
        getProcedureAndArgs: args => [createAsset, { ...args, ticker, reservationRequired: true }],
      },
      context
    );

    this.transferOwnership = createProcedureMethod(
      { getProcedureAndArgs: args => [transferTickerOwnership, { ticker, ...args }] },
      context
    );
  }

  /**
   * Retrieve the Reservation's owner, expiry date and status
   */
  public details(): Promise<TickerReservationDetails>;

  /**
   * Retrieve the Reservation's owner, expiry date and status
   *
   * @param callback - Callback function that can be used to listen for changes to the reservation details
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public details(callback: SubCallback<TickerReservationDetails>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public async details(
    callback?: SubCallback<TickerReservationDetails>
  ): Promise<TickerReservationDetails | UnsubCallback> {
    const {
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      ticker,
      context,
    } = this;

    const rawTicker = stringToTicker(ticker, context);

    const toIdentity = (rawDid: PolymeshPrimitivesIdentityId): Identity =>
      new Identity({ did: identityIdToString(rawDid) }, context);

    const assembleResult = (
      reservationOpt: Option<PalletAssetTickerRegistration>,
      tokenOpt: Option<PalletAssetAssetDetails>,
      assetId?: string
    ): TickerReservationDetails => {
      // an agent can link its own ticker to an Asset, so this is not always the Asset's owner
      const owner = reservationOpt.isSome ? toIdentity(reservationOpt.unwrap().owner) : null;
      let status = TickerReservationStatus.Free;
      let expiryDate: Date | null = null;

      if (tokenOpt.isSome) {
        return {
          owner,
          expiryDate,
          status: TickerReservationStatus.AssetCreated,
          assetId: assetId!,
          assetOwner: toIdentity(tokenOpt.unwrap().ownerDid),
        };
      }

      if (reservationOpt.isSome) {
        const { expiry } = reservationOpt.unwrap();

        expiryDate = expiry.isSome ? momentToDate(expiry.unwrap()) : null;
        if (!expiryDate || expiryDate > new Date()) {
          status = TickerReservationStatus.Reserved;
        }
      }

      return {
        owner,
        expiryDate,
        status,
      };
    };

    const toAssetId = (rawId: Option<PolymeshPrimitivesAssetAssetId>): string | undefined =>
      rawId.isSome ? assetIdToString(rawId.unwrap()) : undefined;

    const linkedAssetId = await asset.tickerAssetId(rawTicker);

    if (callback) {
      context.assertSupportsSubscription();

      let isStopped = false;
      let subscription: Promise<UnsubCallback | undefined>;
      const unwatch = (): Promise<void> => subscription.then(unsubscribe => unsubscribe?.());

      // the Asset to watch is the one the ticker is linked to, so a change of link needs a new subscription
      const watch = (
        rawWatchedId: Option<PolymeshPrimitivesAssetAssetId>
      ): Promise<UnsubCallback> => {
        const watchedId = toAssetId(rawWatchedId);
        let isReplaced = false;

        return requestMulti<
          [typeof asset.uniqueTickerRegistration, typeof asset.tickerAssetId, typeof asset.assets]
        >(
          context,
          [
            [asset.uniqueTickerRegistration, rawTicker],
            [asset.tickerAssetId, rawTicker],
            [asset.assets, rawWatchedId.unwrapOrDefault()],
          ],
          ([registration, rawCurrentId, token]) => {
            if (isStopped || isReplaced) {
              return;
            }

            if (toAssetId(rawCurrentId) !== watchedId) {
              isReplaced = true;
              // if the link changes again before this succeeds, the new subscription starts by saying so
              subscription = unwatch().then(() =>
                subscribeWithRetry(() => watch(rawCurrentId), { isStopped: () => isStopped })
              );

              return;
            }

            // eslint-disable-next-line @typescript-eslint/no-floating-promises -- callback errors should be handled by the caller
            callback(assembleResult(registration, token, watchedId));
          }
        );
      };

      subscription = watch(linkedAssetId);
      await subscription;

      return () => {
        isStopped = true;
        // eslint-disable-next-line @typescript-eslint/no-floating-promises -- only the first subscription can fail, and it has succeeded
        unwatch();
      };
    }

    const [tickerRegistration, meshAsset] = await requestMulti<
      [typeof asset.uniqueTickerRegistration, typeof asset.assets]
    >(context, [
      [asset.uniqueTickerRegistration, rawTicker],
      [asset.assets, linkedAssetId.unwrapOrDefault()],
    ]);

    return assembleResult(tickerRegistration, meshAsset, toAssetId(linkedAssetId));
  }

  /**
   * Extend the Reservation time period of the ticker for 60 days from now
   * to later use it in the creation of an Asset.
   *
   * @note required role:
   *   - Ticker Owner
   */
  public extend: NoArgsProcedureMethod<TickerReservation>;

  /**
   * Create an Asset using the reserved ticker
   *
   * @note required role:
   *   - Ticker Owner
   */
  public createAsset: ProcedureMethod<CreateAssetParams, FungibleAsset>;

  /**
   * Transfer ownership of the Ticker Reservation to another Identity. This generates an authorization request that must be accepted
   *   by the target
   *
   * @note this will create {@link AuthorizationRequest | Authorization Request} which has to be accepted by the `target` Identity.
   *   An {@link api/entities/Account!Account | Account} or {@link Identity} can fetch its pending Authorization Requests by calling {@link api/entities/common/namespaces/Authorizations!Authorizations.getReceived | authorizations.getReceived}.
   *   Also, an Account or Identity can directly fetch the details of an Authorization Request by calling {@link api/entities/common/namespaces/Authorizations!Authorizations.getOne | authorizations.getOne}
   *
   * @note required role:
   *   - Ticker Owner
   */
  public transferOwnership: ProcedureMethod<TransferTickerOwnershipParams, AuthorizationRequest>;

  /**
   * Determine whether this Ticker Reservation exists on chain
   */
  public async exists(): Promise<boolean> {
    const {
      ticker,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    const tickerSize = await asset.uniqueTickerRegistration.size(stringToTicker(ticker, context));

    return !tickerSize.isZero();
  }

  /**
   * Return the Reservation's ticker
   */
  public toHuman(): string {
    return this.ticker;
  }
}
