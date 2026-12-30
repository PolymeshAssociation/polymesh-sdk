/* istanbul ignore file */
import {
  AugmentedEvents,
  AugmentedSubmittable,
  DecoratedRpc,
  QueryableCalls,
  QueryableConsts,
  QueryableStorage,
  SubmittableExtrinsic,
  SubmittableExtrinsics,
} from '@polkadot/api/types';
import { RpcInterface } from '@polkadot/rpc-core/types';
import { Bytes, u32 } from '@polkadot/types';
import {
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesStatisticsStatOpType,
  PolymeshPrimitivesTicker,
} from '@polkadot/types/lookup';
import { ISubmittableResult, Signer as PolkadotSigner } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';

import { ExtrinsicMatcher } from '~/base/utils';
import { Account, Identity, Procedure } from '~/internal';
import { CallIdEnum, ModuleIdEnum } from '~/middleware/types';
import {
  ClaimType,
  FungibleAsset,
  InputStatClaim,
  KnownAssetType,
  KnownNftType,
  MortalityProcedureOpt,
  MultiSig,
  MultiSigProcedureOpt,
  PayingAccountFees,
  PermissionGroupType,
  Role,
  SignerValue,
  SimplePermissions,
  SubmissionOpts,
  TxData,
  UnsubCallback,
} from '~/types';

/**
 * Polkadot's `tx` submodule
 */
export type Extrinsics = SubmittableExtrinsics<'promise'>;

/**
 * Parameter list for a specific extrinsic
 *
 * @param ModuleName - pallet name (e.g. 'asset')
 * @param TransactionName - extrinsic name (e.g. 'registerUniqueTicker')
 */
export type ExtrinsicParams<
  ModuleName extends keyof Extrinsics,
  TransactionName extends keyof Extrinsics[ModuleName]
> = Parameters<Extrinsics[ModuleName][TransactionName]>;

/**
 * Polkadot's events
 */
export type Events = AugmentedEvents<'promise'>;

/**
 * Polkadot's `query` submodule
 */
export type Queries = QueryableStorage<'promise'>;

/**
 * Polkadot's `call` submodule
 */
export type Calls = QueryableCalls<'promise'>;

/**
 * Polkadot's `consts` submodule
 */
export type Consts = QueryableConsts<'promise'>;

export type Rpcs = DecoratedRpc<'promise', RpcInterface>;

/**
 * Low level transaction method in the polkadot API
 *
 * @param Args - arguments of the transaction
 */
export type PolymeshTx<Args extends Readonly<unknown[]> = Readonly<unknown[]>> =
  AugmentedSubmittable<(...args: Args) => SubmittableExtrinsic<'promise'>>;

interface BaseTx<Args extends unknown[] = unknown[]> {
  /**
   * underlying polkadot transaction object
   */
  transaction: PolymeshTx<Args>;
  /**
   * amount by which the protocol fees should be multiplied (only applicable to transactions where the input size impacts the total fees)
   */
  feeMultiplier?: BigNumber | undefined;
  /**
   * protocol fees associated with running the transaction (not gas). If not passed, they will be fetched from the chain. This is used for
   *   special cases where the fees aren't trivially derived from the extrinsic type
   */
  fee?: BigNumber | undefined;
}

/**
 * Object containing a low level transaction and its respective arguments
 */
export type TxWithArgs<Args extends unknown[] = unknown[]> = BaseTx<Args> &
  (Args extends []
    ? {
        args?: undefined; // this ugly hack is so that tx args don't have to be passed for transactions that don't take args
      }
    : {
        args: Args;
      });

export type TxDataWithFees<Args extends unknown[] = unknown[]> = TxData<Args> &
  Omit<TxWithArgs<Args>, 'args'>;

/**
 * Apply the {@link PolymeshTx} type to all args in an array
 */
export type MapPolymeshTx<ArgsArray extends unknown[][]> = {
  [K in keyof ArgsArray]: ArgsArray[K] extends unknown[] ? PolymeshTx<ArgsArray[K]> : never;
};

/**
 * Apply the {@link TxWithArgs} type to all args in an array
 */
export type MapTxWithArgs<ArgsArray extends unknown[][]> = {
  [K in keyof ArgsArray]: ArgsArray[K] extends unknown[] ? TxWithArgs<ArgsArray[K]> : never;
};

/**
 * Apply the {@link TxDataWithFees} type to all args in an array
 */
export type MapTxDataWithFees<ArgsArray extends unknown[][]> = {
  [K in keyof ArgsArray]: ArgsArray[K] extends unknown[] ? TxDataWithFees<ArgsArray[K]> : never;
};

/**
 * Transform a tuple of types into an array of resolver functions. For each type in the tuple, the corresponding resolver function returns that type wrapped in a promise
 */
export type ResolverFunctionArray<Values extends unknown[]> = {
  [K in keyof Values]: (receipt: ISubmittableResult) => Promise<Values[K]> | Values[K];
};

/**
 * Function that returns a value (or promise that resolves to a value) from a transaction receipt
 */
export type ResolverFunction<ReturnValue> = (
  receipt: ISubmittableResult
) => Promise<ReturnValue> | ReturnValue;

/**
 * Representation of the value that will be returned by a Procedure after it is run
 *
 * It can be:
 *   - a plain value
 *   - a resolver function that returns either a value or a promise that resolves to a value
 */
export type MaybeResolverFunction<ReturnValue> = ResolverFunction<ReturnValue> | ReturnValue;

/**
 * @hidden
 */
export function isResolverFunction<ReturnValue>(
  value: MaybeResolverFunction<ReturnValue>
): value is ResolverFunction<ReturnValue> {
  return typeof value === 'function';
}

/**
 * Validation that runs just before a transaction is sent
 */
export type PreRunValidation = (args: {
  /**
   * whether the transaction will run as a MultiSig proposal
   */
  asProposal: boolean;
  /**
   * the fees of the whole transaction, and who pays them. They are only read from the chain if this is called
   */
  getTotalFees: () => Promise<PayingAccountFees>;
}) => Promise<void>;

/**
 * Base Transaction Schema
 */
export interface BaseTransactionSpec<ReturnValue, TransformedReturnValue = ReturnValue> {
  /**
   * third party that will pay for the transaction (for example when joining an Identity/multisig as a secondary key).
   *   This is separate from a subsidy, and takes precedence over it. If the signing Account is being subsidized and
   *   they try to execute a transaction with `paidForBy` set, the fees will be paid for by the `paidForBy` party
   *
   * @note an Identity pays through its primary key. Pass an Account where the chain charges the key
   *   the call names, rather than an Identity, as it does for the paying key of a subsidy being accepted
   */
  paidForBy?: Identity | Account | undefined;

  /**
   * If present that means the current transaction is a MultiSigProposal and the `signingAccount` is a signer for this MultiSig
   *
   * The proposal will be executed on chain after enough signers have approved the transaction
   */
  multiSig?: MultiSig | null | undefined;

  /**
   * Set if the signing Account is a MultiSig signer acting as its own key, so this is not a proposal
   */
  actsAsSigningKey?: boolean | undefined;

  /**
   * Optional validation function that runs before the transaction is executed.
   * This allows procedures to defer validation logic (like balance checks) until the execution method is known.
   */
  preRunValidation?: PreRunValidation | undefined;

  /**
   * options for the MultiSig proposal, used where the caller does not give their own
   */
  multiSigOpts?: MultiSigProcedureOpt | undefined;

  /**
   * value that the transaction will return once it has run, or a function that returns that value
   */
  resolver: MaybeResolverFunction<ReturnValue>;
  /**
   * function that transforms the transaction's return value before returning it after it is run
   */
  transformer?:
    | ((result: ReturnValue) => Promise<TransformedReturnValue> | TransformedReturnValue)
    | undefined;
}

/**
 * Schema of a transaction batch
 *
 * @param Args - tuple where each value represents the type of the arguments of one of the transactions
 *   in the batch. There are cases where it is impossible to know this type beforehand. For example, if
 *   the amount (or type) of transactions in the batch depends on an argument or the chain state. For those cases,
 *   `unknown[][]` should be used, and extra care must be taken to ensure the correct transactions (and arguments)
 *   are being returned
 */
export interface BatchTransactionSpec<
  ReturnValue,
  ArgsArray extends unknown[][],
  TransformedReturnValue = ReturnValue
> extends BaseTransactionSpec<ReturnValue, TransformedReturnValue> {
  /**
   * transactions in the batch with their respective arguments
   */
  transactions: MapTxWithArgs<ArgsArray>;
}

/**
 * Schema of a specific transaction
 *
 * @param Args - arguments of the transaction
 */
export type TransactionSpec<
  ReturnValue,
  Args extends unknown[],
  TransformedReturnValue = ReturnValue
> = BaseTransactionSpec<ReturnValue, TransformedReturnValue> & TxWithArgs<Args>;

/**
 * Helper type that represents either type of transaction spec
 */
export type GenericTransactionSpec<ReturnValue> =
  | BatchTransactionSpec<ReturnValue, unknown[][]>
  | TransactionSpec<ReturnValue, unknown[]>;

/**
 * Additional information for constructing the final transaction
 */
export interface TransactionConstructionData {
  /**
   * address of the key that will sign the transaction
   */
  signingAddress: string;
  /**
   * object that handles the payload signing logic
   */
  signer?: PolkadotSigner | undefined;
  /**
   * how long the transaction should be valid for
   */
  mortality: MortalityProcedureOpt;
  /**
   * options that specify details for MultiSig proposals
   */
  multiSigOpts?: MultiSigProcedureOpt | undefined;
  /**
   * bounds on how long to wait when submitting and tracking the transaction
   */
  submission?: SubmissionOpts | undefined;
}

/**
 * How a transaction is delivered to the chain when the connection supports subscriptions.
 *
 * `PolymeshTransactionBase` owns all of the lifecycle bookkeeping (status transitions, block
 *   data, on-chain failure handling); a submission only describes *how* the transaction reaches
 *   the node
 */
export interface SubscriptionSubmission {
  /**
   * submit the transaction, invoking `callback` on every status update. Resolves to the
   *   unsubscribe function once the transaction has been accepted
   */
  subscribe: (callback: (receipt: ISubmittableResult) => void) => Promise<UnsubCallback>;
  /**
   * the hash to report via `transaction.txHash` once the transaction has been accepted
   */
  getTxHash: () => string;
}

/**
 * How a transaction is delivered to the chain when the connection does not support
 *   subscriptions and the result has to be located by polling
 */
export interface PollingSubmission {
  /**
   * submit the transaction. Resolves once it has been accepted, yielding the hash to report via
   *   `transaction.txHash` and a predicate that recognizes the extrinsic in a block's body
   *
   * @param onPoolStatus - called with each status the node reports for the transaction, where the
   *   SDK submits it over a connection that supports subscriptions. Ignored otherwise
   */
  send: (onPoolStatus?: (receipt: ISubmittableResult) => void) => Promise<SubmittedTransaction>;
}

/**
 * A transaction that has been accepted for broadcast
 */
export interface SubmittedTransaction {
  txHash: string;
  matcher: ExtrinsicMatcher;
  /**
   * stops the node's status updates. Only set if they were asked for and are available
   */
  stopStatusUpdates?: UnsubCallback;
}

export interface AuthTarget {
  target: SignerValue;
  authId: BigNumber;
}

export enum TrustedClaimIssuerOperation {
  Remove = 'Remove',
  Add = 'Add',
  Set = 'Set',
}

export interface ExtrinsicIdentifier {
  moduleId: ModuleIdEnum;
  callId: CallIdEnum;
}

export interface CorporateActionIdentifier {
  localId: BigNumber;
  asset: FungibleAsset;
}

/**
 * Represents the permissions that a signer must have in order to run a Procedure. In some cases, this must be determined
 *   in a special way for the specific Procedure. In those cases, the resulting value will either be `true` if the signer can
 *   run the procedure, or a string message indicating why the signer *CAN'T* run the Procedure
 */
export interface ProcedureAuthorization {
  /**
   * general permissions that apply to both Secondary Key Accounts and External
   *   Agent Identities. Overridden by `signerPermissions` and `agentPermissions` respectively
   *
   * @note give `true` only for transactions the chain accepts from an Account with no Identity. An Account that is frozen can
   *   run those, so its freeze is not checked. It is if this and `signerPermissions` are left out
   */
  permissions?: SimplePermissions | true | string | undefined;
  /**
   * permissions specific to secondary Accounts. This value takes precedence over `permissions` for
   *   secondary Accounts
   */
  signerPermissions?: SimplePermissions | true | string;
  /**
   * permissions specific to External Agent Identities. This value takes precedence over `permissions` for
   *   External Agents
   */
  agentPermissions?: Omit<SimplePermissions, 'portfolios'> | true | string;
  roles?: Role[] | true | string | undefined;
}

export type Falsyable<T> = T | null | undefined;

export type PermissionsEnum<P> =
  | 'Whole'
  | {
      These: P;
    }
  | {
      Except: P;
    };

export type PalletPermissions = Map<
  string,
  {
    extrinsics: PermissionsEnum<string[]>;
  }
>;

export enum InstructionStatus {
  Pending = 'Pending',
  Unknown = 'Unknown',
  Failed = 'Failed',
  Success = 'Success',
  Rejected = 'Rejected',
  LockedForExecution = 'LockedForExecution',
}

/**
 * Determines the subset of permissions an Agent has over an Asset
 */
export type PermissionGroupIdentifier = PermissionGroupType | { custom: BigNumber };

export type InternalNftType = KnownNftType | { Custom: u32 };
export type InternalAssetType = KnownAssetType | { Custom: u32 } | { NonFungible: InternalNftType };

/**
 * Infer Procedure parameters parameters from a Procedure function
 */
export type ProcedureParams<ProcedureFunction extends (...args: unknown[]) => unknown> =
  ReturnType<ProcedureFunction> extends Procedure<infer Params> ? Params : never;

export type ExemptKey = {
  op: PolymeshPrimitivesStatisticsStatOpType;
  claimType?: ClaimType | undefined;
  assetId: PolymeshPrimitivesAssetAssetId;
};

export type StatClaimInputType = Omit<InputStatClaim, 'affiliate' | 'accredited'>;

export type MeshTickerOrAssetId =
  | {
      ticker: PolymeshPrimitivesTicker;
    }
  | {
      assetId: PolymeshPrimitivesAssetAssetId;
    };

export type CustomTypeData = {
  rawId: u32;
  rawValue: Bytes;
  isAlreadyCreated?: boolean;
};

/**
 * Chain v6 and below permission model
 */
export type MiddlewareV6Extrinsic = Record<
  string,
  {
    palletName: string;
    dispatchableNames: Record<string, string[]>;
  }[]
>;

export type ExtrinsicGroup =
  | {
      whole: null;
    }
  | {
      these: string[];
    }
  | {
      except: string[];
    };

/**
 * Chain v7 and above permission model
 */
export type MiddlewareV7Extrinsic = {
  extrinsic: {
    these: {
      [key: string]: {
        extrinsics: ExtrinsicGroup;
      };
    };
  };
};

export type MiddlewarePermissions = MiddlewareV6Extrinsic | MiddlewareV7Extrinsic;
