/* istanbul ignore file: already being tested somewhere else */

import { SignerPayloadJSON, SignerPayloadRaw, TypeDef } from '@polkadot/types/types';
import { HexString } from '@polkadot/util/types';
import { EthTransactionRequest } from '@polymeshassociation/signing-manager-types';
import BigNumber from 'bignumber.js';

import { PolymeshError as PolymeshErrorClass } from '~/base/PolymeshError';
import { PolymeshTransaction as PolymeshTransactionClass } from '~/base/PolymeshTransaction';
import { PolymeshTransactionBatch as PolymeshTransactionBatchClass } from '~/base/PolymeshTransactionBatch';
import { Account } from '~/internal';
import { AnyJson, Fees, TxData, TxTag } from '~/types';

/**
 * Apply the {@link TxData} type to all args in an array
 */
export type MapTxData<ArgsArray extends unknown[][]> = {
  [K in keyof ArgsArray]: ArgsArray[K] extends unknown[] ? TxData<ArgsArray[K]> : never;
};

/**
 * Handle to a transaction that has been broadcast but is not being tracked. Returned by
 *   {@link base/PolymeshTransactionBase!PolymeshTransactionBase.broadcast | transaction.broadcast},
 *   which is `run` split at its natural seam: the transaction is on its way to the chain, and
 *   whether to wait for it is now the caller's decision
 */
export interface TransactionBroadcastHandle<ReturnValue> {
  /**
   * the hash the transaction can be looked up by. Normally the Substrate extrinsic hash, but the
   *   Ethereum transaction hash when an Ethereum wallet broadcast it, since that is the handle the
   *   user has and can find in a block explorer
   */
  txHash: string;

  /**
   * the Ethereum transaction hash, set only when an Ethereum wallet broadcast the transaction
   *   itself. `undefined` otherwise
   */
  ethTxHash?: string;

  /**
   * the block height the search for this transaction has to start from. Persist this alongside
   *   `txHash` to resume tracking later via
   *   {@link api/client/Network!Network.watchTransaction | network.watchTransaction}, for example
   *   after a page reload, when `watch` itself is long gone
   */
  startingBlock: BigNumber;

  /**
   * Wait for the transaction to be included in a finalized block and return the same value
   *   `run` would have returned, or `runAsProposal` for a MultiSig proposal
   *
   * Safe to retry if it times out — nothing is resubmitted, the search simply resumes. Calling it
   *   while a previous call is still in flight throws
   *
   * The transaction moves to `InBlock` as soon as it is in a block, before that block is final, with
   *   its `succeededInBlock` saying whether it worked and its `error` set if not. This still waits
   *   for the finalized block before returning or throwing, since the earlier block can be replaced
   *
   * @param opts.timeout - milliseconds to wait before giving up. Overrides `submission.watchTimeout`
   *   from the Procedure options. With neither, the search gives up after about 10 finalized
   *   blocks, or 30 seconds over HTTP. Pass `Infinity` to search until the transaction is found
   *
   * @throws `TransactionTimeout` if the transaction is not found in time. The transaction was still
   *   broadcast and may yet be included — this reports only that the SDK stopped looking. Also if it
   *   is found in a finalized block but the node can't return its outcome there, in which case the
   *   error's `data` has the `blockHash`
   * @throws `TransactionAborted` if the node reports that it dropped, refused or replaced the
   *   transaction. Another node can still include it, and calling this again looks for it
   */
  watch: (opts?: { timeout?: number }) => Promise<ReturnValue>;
}

export enum TransactionStatus {
  /**
   * the transaction is prepped to run
   */
  Idle = 'Idle',
  /**
   * the transaction is waiting for the user's signature
   */
  Unapproved = 'Unapproved',
  /**
   * the transaction is being executed
   */
  Running = 'Running',
  /**
   * the transaction is in a block, which isn't final yet. The transaction's `succeededInBlock`
   *   says whether the chain executed it successfully there, and its `error` is set if not. For a
   *   MultiSig proposal that covers creating the proposal, not executing it.
   *   Reported again if the block is replaced and the transaction is found in a different one.
   *   It is not withdrawn in between: until then the status, `succeededInBlock` and `error`
   *   describe the last block the transaction was seen in, even if that block is gone
   */
  InBlock = 'InBlock',
  /**
   * the transaction is scheduled for the future
   */
  Future = 'Future',
  /**
   * the transaction was rejected by the signer
   */
  Rejected = 'Rejected',
  /**
   * the transaction was run successfully
   */
  Succeeded = 'Succeeded',
  /**
   * the transaction's execution failed due to a an on-chain validation error, insufficient balance for fees, or other such reasons
   */
  Failed = 'Failed',
  /**
   * the node reported that the transaction was either dropped, usurped or invalidated. If it had
   *   already passed the transaction on, another node can still include it: see {@link base/PolymeshTransactionBase!PolymeshTransactionBase.broadcast | broadcast}
   * see https://github.com/paritytech/substrate/blob/master/primitives/transaction-pool/src/pool.rs#L58-L110
   */
  Aborted = 'Aborted',
}

export enum TransactionArgumentType {
  Did = 'Did',
  Address = 'Address',
  Text = 'Text',
  Boolean = 'Boolean',
  Number = 'Number',
  Balance = 'Balance',
  Date = 'Date',
  Array = 'Array',
  Tuple = 'Tuple',
  SimpleEnum = 'SimpleEnum',
  RichEnum = 'RichEnum',
  Object = 'Object',
  Unknown = 'Unknown',
  Null = 'Null',
}

export interface PlainTransactionArgument {
  type: Exclude<
    TransactionArgumentType,
    | TransactionArgumentType.Array
    | TransactionArgumentType.Tuple
    | TransactionArgumentType.SimpleEnum
    | TransactionArgumentType.RichEnum
    | TransactionArgumentType.Object
  >;
}

export interface ArrayTransactionArgument {
  type: TransactionArgumentType.Array;
  internal: TransactionArgument;
}

export interface SimpleEnumTransactionArgument {
  type: TransactionArgumentType.SimpleEnum;
  internal: string[];
}

export interface ComplexTransactionArgument {
  type:
    | TransactionArgumentType.RichEnum
    | TransactionArgumentType.Object
    | TransactionArgumentType.Tuple;
  internal: TransactionArgument[];
}

export type TransactionArgument = {
  name: string;
  optional: boolean;
  _rawType: TypeDef;
} & (
  | PlainTransactionArgument
  | ArrayTransactionArgument
  | SimpleEnumTransactionArgument
  | ComplexTransactionArgument
);

/**
 * Type of relationship between a paying account and a beneficiary
 */
export enum PayingAccountType {
  /**
   * the paying Account is currently subsidizing the caller, or whichever Account would otherwise pay,
   *   such as a MultiSig
   */
  Subsidy = 'Subsidy',
  /**
   * the paying Account is paying for a specific transaction because of
   *   chain-specific constraints (e.g. the caller is accepting an invitation to an Identity
   *   and cannot have any funds to pay for it by definition). This is also the type for a vote on a
   *   MultiSig proposal, paid for by the MultiSig's payer, or by the MultiSig itself if it has none
   */
  Other = 'Other',
  /**
   * the caller Account is responsible of paying the fees. For a MultiSig proposal, that is the MultiSig
   */
  Caller = 'Caller',
  /**
   * The creator of the MultiSig is responsible for paying the fees of a proposal
   */
  MultiSigCreator = 'MultiSigCreator',
}

/**
 * Data representing the Account responsible for paying fees for a transaction
 */
export type PayingAccount =
  | {
      type: PayingAccountType.Subsidy;
      /**
       * Account that pays for the transaction
       */
      account: Account;
      /**
       * total amount that can be paid for
       */
      allowance: BigNumber;
    }
  | {
      type: PayingAccountType.Caller | PayingAccountType.Other | PayingAccountType.MultiSigCreator;
      account: Account;
    };

/**
 * Breakdown of the fees that will be paid by a specific Account for a transaction, along
 *   with data associated to the Paying account
 */
export interface PayingAccountFees {
  /**
   * fees that will be paid by the Account
   */
  fees: Fees;
  /**
   * data related to the Account responsible of paying for the transaction
   */
  payingAccountData: PayingAccount & {
    /**
     * free balance of the Account
     */
    balance: BigNumber;
  };
}

/**
 * Unsigned transaction data in JSON a format
 */
export interface TransactionPayload {
  /**
   * This is what a Polkadot signer ".signPayload" method expects
   *
   * @note this field is recommended to be passed in with the signature when submitting a signed transaction
   */
  readonly payload: SignerPayloadJSON;

  /**
   * An alternative representation of the payload for which Polkadot signers providing ".signRaw" expect.
   *
   * @note using the field `payload` is generally recommended. The raw version is included so any polkadot compliant signer can sign.
   * @note `signRaw` typically returns just the signature. However signatures must be prefixed with a byte to indicate the type. For ed25519 signatures prepend a zero byte (`0x00`), for sr25519 `0x01` byte to indicate sr25519 if the signer implementation does not already do so.
   */
  readonly rawPayload: SignerPayloadRaw;

  /**
   * A hex representation of the core extrinsic information. i.e. the extrinsic and args, but does not contain information about who is to sign the transaction.
   */
  readonly method: HexString;

  /**
   * Additional information attached to the payload, such as IDs or memos about the transaction.
   *
   * @note this is not chain data. Its for convenience for attaching a trace ID
   */
  readonly metadata: Record<string, string>;

  /**
   * The address of the MultiSig if the transaction is a proposal.
   *
   * Will be set only if the signing account is a MultiSig signer and the transaction is not approving or rejecting an existing proposal
   * @note null for a transaction prepared with `actAsSigningKey`, which the signer makes as itself
   */
  readonly multiSig: string | null;
}

/**
 * The call a transaction makes, as its signer is asked to sign it
 */
export interface SignableCall {
  /**
   * the call decoded, as `{ section, method, args }` with each argument under its name on chain. A
   *   call in a batch or a MultiSig proposal is decoded in the same way inside its arguments. Values are
   *   as the chain's types show them, which is not always fit for display. An amount is in the chain's
   *   smallest unit with thousands separators, such as `1,000,000` for 1 POLYX, and a date is in
   *   milliseconds. A memo or a ticker is hex, padded with zeros, and so are an Asset ID and any name
   *   that isn't plain ASCII
   */
  readonly humanReadable: AnyJson;
  /**
   * the same call as SCALE-encoded bytes. This is the `data` of the transaction an Ethereum key signs,
   *   and all that its wallet can show
   */
  readonly data: HexString;
  /**
   * the address an Ethereum key's wallet sends `data` to, which is the same for every Polymesh call.
   *   `null` if the signing Account is not Ethereum-derived
   */
  readonly to: HexString | null;
}

/**
 * The data needed for submitting an offline transaction.
 *
 * @note One of the following can be used to submit an offline transaction -
 *   1. Full payload
 *   2. Inner payload field
 *   3. Inner raw payload field
 */
export type TransactionPayloadInput =
  | TransactionPayload
  | TransactionPayload['payload']
  | TransactionPayload['rawPayload'];

export type PolymeshTransaction<
  ReturnValue = unknown,
  TransformedReturnValue = ReturnValue,
  Args extends unknown[] | [] = unknown[]
> = PolymeshTransactionClass<ReturnValue, TransformedReturnValue, Args>;
export type PolymeshTransactionBatch<
  ReturnValue = unknown,
  TransformedReturnValue = ReturnValue,
  Args extends unknown[][] = unknown[][]
> = PolymeshTransactionBatchClass<ReturnValue, TransformedReturnValue, Args>;
export type PolymeshError = PolymeshErrorClass;

/*
 * -------------------------------------------------------------------------------------------
 * Ethereum key signing
 *
 * The interfaces themselves live in `@polymeshassociation/signing-manager-types`, since a
 *   Signing Manager has to implement them without depending on the SDK. They are re-exported
 *   here so that consumers reach them from `~/types` alongside everything else.
 * -------------------------------------------------------------------------------------------
 */

export {
  EthSigner,
  EthSignerCapabilities,
  EthSigningManager,
} from '@polymeshassociation/signing-manager-types';
export { EthTransactionRequest };

/**
 * A representation of an Ethereum transaction intended for offline/detached signing, along with
 *   the decoded call for display
 */
export interface EthTransactionPayload {
  /**
   * the parameters that would be passed to `EthSigner.signTransaction` / `sendTransaction`
   *
   * @note every field is 0x-prefixed hex, never a number or bigint. ethers and viem both need it
   *   converted first — `@polymeshassociation/eth-signing-manager` exports `toEthersTransaction` /
   *   `toViemTransaction` for that, usable without the manager itself
   */
  transaction: EthTransactionRequest;
  /** the transaction tag identifying the underlying Polymesh call */
  tag: TxTag;
  /** argument metadata for the underlying Polymesh call */
  args: TransactionArgument[];
  /** additional information attached to the payload, such as IDs or memos about the transaction */
  metadata: Record<string, string>;
}
