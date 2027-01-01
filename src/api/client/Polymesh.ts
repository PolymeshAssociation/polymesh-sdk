import {
  ApolloClient,
  createHttpLink,
  InMemoryCache,
  NormalizedCacheObject,
} from '@apollo/client/core';
import { ApiPromise, HttpProvider, WsProvider } from '@polkadot/api';
import { DefinitionsCall } from '@polkadot/types/types';
import schema from '@polymeshassociation/polymesh-types/polkadot/schema';
import { SigningManager } from '@polymeshassociation/signing-manager-types';

import { AccountManagement } from '~/api/client/AccountManagement';
import { Assets } from '~/api/client/Assets';
import { Claims } from '~/api/client/Claims';
import { Identities } from '~/api/client/Identities';
import { Network } from '~/api/client/Network';
import { Settlements } from '~/api/client/Settlements';
import { Staking } from '~/api/client/Staking';
import {
  Account,
  Context,
  createTransactionBatch,
  Identity,
  PolymeshError,
  splitForBatching,
} from '~/internal';
import {
  CreateTransactionBatchParams,
  CreateTransactionBatchProcedureMethod,
  ErrorCode,
  MiddlewareConfig,
  MiddlewareMetadata,
  PolkadotConfig,
  ProcedureOpts,
  TransactionArray,
  UnsubCallback,
} from '~/types';
import { signerToString } from '~/utils/conversion';
import {
  assertExpectedChainVersion,
  createProcedureMethod,
  extractProtocol,
  warnUnexpectedSqVersion,
} from '~/utils/internal';

export interface ConnectParams {
  /**
   * The websocket or http URL for the Polymesh node to connect to
   *
   * @note subscription features are not available if an http URL is provided
   */
  nodeUrl: string;
  /**
   * Handles signing of transactions. Required to be set before submitting transactions
   */
  signingManager?: SigningManager;
  /**
   * Allows for historical data to be queried. Required for some methods to work
   */
  middlewareV2?: MiddlewareConfig;
  /**
   * Advanced options that will be used with the underling polkadot.js instance
   */
  polkadot?: PolkadotConfig;
}

/**
 * @hidden
 */
function createMiddlewareApi(
  middleware?: MiddlewareConfig
): ApolloClient<NormalizedCacheObject> | null {
  return middleware
    ? new ApolloClient({
        link: createHttpLink({
          uri: middleware.link,
          fetch,
          // eslint-disable-next-line @typescript-eslint/naming-convention
          headers: middleware.key ? { 'x-api-key': middleware.key } : {},
        }),
        cache: new InMemoryCache(),
        defaultOptions: {
          watchQuery: {
            fetchPolicy: 'no-cache',
          },
          query: {
            fetchPolicy: 'no-cache',
          },
        },
      })
    : null;
}

/**
 * Main entry point of the Polymesh SDK
 */
export class Polymesh {
  protected context: Context = {} as Context;

  // Namespaces

  /**
   * A set of methods to deal with Claims
   */
  public claims: Claims;
  /**
   * A set of methods to interact with the Polymesh network. This includes transferring POLYX, reading network properties and querying for historical events
   */
  public network: Network;
  /**
   * A set of methods for exchanging Assets
   */
  public settlements: Settlements;
  /**
   * A set of methods for staking POLYX
   */
  public staking: Staking;
  /**
   * A set of methods for managing a Polymesh Identity's Accounts and their permissions
   */
  public accountManagement: AccountManagement;
  /**
   * A set of methods for interacting with Polymesh Identities.
   */
  public identities: Identities;
  /**
   * A set of methods for interacting with Assets
   */
  public assets: Assets;

  /**
   * @hidden
   */
  protected constructor(context: Context) {
    this.context = context;

    this.claims = new Claims(context);
    this.network = new Network(context);
    this.settlements = new Settlements(context);
    this.accountManagement = new AccountManagement(context);
    this.identities = new Identities(context);
    this.assets = new Assets(context);
    this.staking = new Staking(context);

    this.createTransactionBatch = createProcedureMethod(
      {
        getProcedureAndArgs: args => [createTransactionBatch, { ...args }],
      },
      context
    ) as CreateTransactionBatchProcedureMethod;
  }

  /**
   * Create an SDK instance and connect to a Polymesh node
   *
   * @param params.nodeUrl - URL of the Polymesh node this instance will be connecting to
   * @param params.signingManager - object in charge of managing keys and signing transactions
   *   (optional, if not passed the SDK will not be able to submit transactions). Can be set later with
   *   `setSigningManager`
   * @param params.middlewareV2 - middleware V2 API URL (optional, used for historic queries)
   * @param params.polkadot - optional config for polkadot `ApiPromise`
   */
  static async connect(params: ConnectParams): Promise<Polymesh> {
    const { nodeUrl, signingManager, middlewareV2, polkadot } = params;
    let context: Context;
    let polymeshApi: ApiPromise;

    const { metadata, noInitWarn, typesBundle, initWasm } = polkadot ?? {};

    await assertExpectedChainVersion(nodeUrl);
    try {
      const { types, rpc, signedExtensions, runtime } = schema;

      const connectionProtocol = extractProtocol(nodeUrl)!;

      const provider = connectionProtocol.startsWith('http')
        ? new HttpProvider(nodeUrl)
        : new WsProvider(nodeUrl);

      polymeshApi = await ApiPromise.create({
        // @ts-expect-error - exactPropertyType causes provider from ttl?.
        provider,
        types,
        rpc,
        runtime: runtime as unknown as DefinitionsCall,
        signedExtensions,
        ...(metadata ? { metadata } : {}),
        ...(noInitWarn ? { noInitWarn } : {}),
        ...(typesBundle ? { typesBundle } : {}),
        /* `false` is the meaningful value, so this cannot be a truthiness check */
        ...(initWasm !== undefined ? { initWasm } : {}),
      });
      context = await Context.create({
        polymeshApi,
        middlewareApiV2: createMiddlewareApi(middlewareV2),
        ...(signingManager ? { signingManager } : {}),
      });
    } catch (err) {
      const { message, code } = err;
      throw new PolymeshError({
        code,
        message: `Error while connecting to "${nodeUrl}": "${
          message || 'The node couldn’t be reached'
        }"`,
      });
    }

    if (middlewareV2) {
      let middlewareMetadata: MiddlewareMetadata | null = null;

      const checkMiddleware = async (): Promise<void> => {
        try {
          middlewareMetadata = await context.getMiddlewareMetadata();
        } catch (err) {
          throw new PolymeshError({
            code: ErrorCode.FatalError,
            message: 'Could not query for middleware V2 metadata',
          });
        }

        if (
          !middlewareMetadata ||
          middlewareMetadata.genesisHash !== polymeshApi.genesisHash.toString()
        ) {
          throw new PolymeshError({
            code: ErrorCode.FatalError,
            message: 'Middleware V2 URL is for a different chain than the given node URL',
          });
        }
      };

      await Promise.all([checkMiddleware(), warnUnexpectedSqVersion(context)]);
    }

    return new Polymesh(context);
  }

  /**
   * Retrieve the Identity associated to the signing Account (null if there is none)
   *
   * @throws if there is no signing Account associated to the SDK
   */
  public getSigningIdentity(): Promise<Identity | null> {
    return this.context.getSigningAccount().getIdentity();
  }

  /**
   * Handle connection errors
   *
   * @returns an unsubscribe callback
   */
  public onConnectionError(callback: (...args: unknown[]) => unknown): UnsubCallback {
    const {
      context: { polymeshApi },
    } = this;

    polymeshApi.on('error', callback);

    return (): void => {
      polymeshApi.off('error', callback);
    };
  }

  /**
   * Handle disconnection
   *
   * @returns an unsubscribe callback
   */
  public onDisconnect(callback: (...args: unknown[]) => unknown): UnsubCallback {
    const {
      context: { polymeshApi },
    } = this;

    polymeshApi.on('disconnected', callback);

    return (): void => {
      polymeshApi.off('disconnected', callback);
    };
  }

  /**
   * Disconnect the client and close all open connections and subscriptions
   *
   * @note the SDK will become unusable after this operation. It will throw an error when attempting to
   *   access any chain or middleware data. If you wish to continue using the SDK, you must
   *   create a new instance by calling {@link connect}
   */
  public disconnect(): Promise<void> {
    return this.context.disconnect();
  }

  /**
   * Set the SDK's signing Account to the provided one
   *
   * @throws if the passed Account is not present in the Signing Manager (or there is no Signing Manager)
   */
  public setSigningAccount(signer: string | Account): void {
    return this.context.setSigningAddress(signerToString(signer));
  }

  /**
   * Set the SDK's Signing Manager to the provided one.
   *
   * @note Pass `null` to unset the current signing manager
   */
  public setSigningManager(signingManager: SigningManager | null): Promise<void> {
    return this.context.setSigningManager(signingManager);
  }

  /**
   * Create a batch transaction from a list of separate transactions. The list can contain batch transactions as well.
   *   The result of running this transaction will be an array of the results of each transaction in the list, in the same order.
   *   Transactions with no return value will produce `undefined` in the resulting array
   *
   * @param args.transactions - list of {@link base/PolymeshTransaction!PolymeshTransaction} or {@link base/PolymeshTransactionBatch!PolymeshTransactionBatch}
   *
   * @example Batching 3 ticker reservation transactions
   *
   * ```typescript
   * const tx1 = await sdk.assets.reserveTicker({ ticker: 'FOO' });
   * const tx2 = await sdk.assets.reserveTicker({ ticker: 'BAR' });
   * const tx3 = await sdk.assets.reserveTicker({ ticker: 'BAZ' });
   *
   * const batch = sdk.createTransactionBatch({ transactions: [tx1, tx2, tx3] as const });
   *
   * const [res1, res2, res3] = await batch.run();
   * ```
   *
   * @example Specifying the signer account for the whole batch
   *
   * ```typescript
   * const batch = sdk.createTransactionBatch({ transactions: [tx1, tx2, tx3] as const }, { signingAccount: 'someAddress' });
   *
   * const [res1, res2, res3] = await batch.run();
   * ```
   *
   * @note it is mandatory to use the `as const` type assertion when passing in the transaction array to the method in order to get the correct types
   *   for the results of running the batch
   * @note if a signing Account is not specified, the default one will be used (the one returned by `sdk.accountManagement.getSigningAccount()`)
   * @note all fees in the resulting batch must be paid by the calling Account, regardless of any exceptions that would normally be made for
   *   the individual transactions (such as accepting invitations to join an Identity). A subsidizer only pays for a batch that
   *   {@link base/PolymeshTransactionBatch!PolymeshTransactionBatch.supportsSubsidy | supports it}
   * @note if the batch is a MultiSig proposal and no expiry is given for it, it lapses on the earliest `multiSigOpts.expiry` the
   *   transactions in it were prepared with
   * @note transactions that create an Asset are all prepared with the ID of the next one, which only the first Asset in the batch gets. It throws if
   *   a step after the second creation uses that ID, such as issuing an initial supply, linking a ticker or creating an NFT collection. Put steps for
   *   the first Asset before the second creation. The results of the other creations are also the first Asset
   * @note prepare the creation of an Asset just before batching it. If the Account creates another Asset in between, that Asset has the ID, and
   *   the steps that use it can fail, or act on that Asset without an error
   * @note if the list has a single {@link base/PolymeshTransaction!PolymeshTransaction}, the result is also one, not a batch. Its type is only known to be
   *   a batch if the list is known to have two or more. Otherwise, use `isPolymeshTransactionBatch` before
   *   reading what only a batch has, such as `transactions`
   * @note a list that is too large for one transaction is never included in a block. Use {@link splitForBatching} to divide it
   * @note for a MultiSig signer to run a batch as its own Account, pass `actAsSigningKey: true` both here and when preparing each transaction
   */
  public createTransactionBatch: CreateTransactionBatchProcedureMethod;

  /**
   * Divide a list of transactions into groups that each fit in one batch, in the same order. To run them all, pass each group to
   *   {@link createTransactionBatch}. A list that fits is returned as one group
   *
   * @param args.transactions - list of {@link base/PolymeshTransaction!PolymeshTransaction} or {@link base/PolymeshTransactionBatch!PolymeshTransactionBatch}
   * @param opts - the options the batches will be created with. How much fits depends on who signs
   *
   * @throws if one of the transactions does not fit by itself
   * @throws if a step after the second Asset creation in the list uses the ID that the new Assets were prepared with, as {@link createTransactionBatch}
   *   does. Dividing the list doesn't change which Asset has that ID
   * @throws if `actAsSigningKey` is not the same as each transaction was prepared with, or is used with a transaction that needs an Identity
   *
   * @example
   *
   * ```typescript
   * const groups = await sdk.splitForBatching({ transactions });
   *
   * for (const group of groups) {
   *   const batch = await sdk.createTransactionBatch({ transactions: group });
   *
   *   await batch.run();
   * }
   * ```
   *
   * @note a batch runs completely or not at all, but that holds for each group and not for the whole list. If one fails, those before it have
   *   already been run. Steps that must stay together can be passed as a batch, which is never divided
   * @note run the groups in order, each after the one before it has finished, if any transaction depends on an earlier one
   * @note the result of every Asset creation after the first in the list is also the first Asset, even in another group, because each returns
   *   the ID it was prepared with. Create the others separately if their results are needed
   * @note the permissions of the signing Account are only checked when each batch is created
   * @note batches run by a subsidized Account have a much lower limit, which this doesn't consider. See
   *   {@link base/PolymeshTransactionBatch!PolymeshTransactionBatch.supportsSubsidy | supportsSubsidy}
   */
  public splitForBatching<ReturnValues extends readonly [...unknown[]]>(
    args: CreateTransactionBatchParams<ReturnValues>,
    opts?: Pick<ProcedureOpts, 'signingAccount' | 'actAsSigningKey'>
  ): Promise<TransactionArray<ReturnValues[number][]>[]> {
    return splitForBatching(args, this.context, opts);
  }

  /* eslint-disable @typescript-eslint/naming-convention */
  /* istanbul ignore next: not part of the official public API */
  /**
   * Polkadot client
   */
  public get _polkadotApi(): ApiPromise {
    return this.context.getPolymeshApi();
  }

  /* istanbul ignore next: not part of the official public API */
  /**
   * signing address (to manually submit transactions with the polkadot API)
   */
  public get _signingAddress(): string {
    return this.context.getSigningAddress();
  }

  /* istanbul ignore next: not part of the official public API */
  /**
   * MiddlewareV2 client
   */
  public get _middlewareApiV2(): ApolloClient<NormalizedCacheObject> {
    return this.context.middlewareApi;
  }
  /* eslint-enable @typescript-eslint/naming-convention */
}
