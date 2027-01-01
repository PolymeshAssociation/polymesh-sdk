import { hexAddPrefix, hexStripPrefix, stringToHex } from '@polkadot/util';
import BigNumber from 'bignumber.js';

import { MultiSig } from '~/api/entities/Account/MultiSig';
import {
  acceptPrimaryKeyRotation,
  acceptSubsidy,
  Account,
  addSecondaryAccounts,
  AuthorizationRequest,
  Context,
  createMultiSigAccount,
  inviteAccount,
  leaveIdentity,
  modifySignerPermissions,
  modifySignerPermissionsStorage,
  recoverEvmPolyx,
  removeSecondaryAccounts,
  revokeSubsidy,
  subsidizeAccount,
  Subsidy,
  toggleEvmAccountMapping,
  toggleFreezeSecondaryAccounts,
} from '~/internal';
import {
  AcceptPrimaryKeyRotationParams,
  AcceptSubsidyParams,
  AccountBalance,
  AddSecondaryAccountsParams,
  CreateMultiSigParams,
  Identity,
  InviteAccountParams,
  ModifySignerPermissionsParams,
  NoArgsProcedureMethod,
  PermissionType,
  ProcedureMethod,
  RemoveSecondaryAccountsParams,
  RevokeSubsidyParams,
  SubCallback,
  SubsidizeAccountParams,
  UnsubCallback,
} from '~/types';
import {
  accountIdToString,
  balanceToBigNumber,
  bigNumberToU64,
  dateToMoment,
  stringToIdentityId,
} from '~/utils/conversion';
import { ss58FromEthAddress } from '~/utils/eth';
import {
  asAccount,
  asIdentity,
  assertAddressValid,
  createProcedureMethod,
  getAccount,
} from '~/utils/internal';

/**
 * @hidden
 *
 * size of the entry the chain stores to map an Account: a 20 byte address and a 32 byte Account ID
 */
const EVM_MAPPING_BYTES = 52;

/**
 * Handles functionality related to Account Management
 */
export class AccountManagement {
  private readonly context: Context;

  /**
   * @hidden
   */
  constructor(context: Context) {
    this.context = context;

    this.leaveIdentity = createProcedureMethod(
      { getProcedureAndArgs: () => [leaveIdentity, undefined], voidArgs: true },
      context
    );
    this.removeSecondaryAccounts = createProcedureMethod(
      {
        getProcedureAndArgs: args => [removeSecondaryAccounts, { ...args }],
      },
      context
    );

    this.addSecondaryAccounts = createProcedureMethod(
      {
        getProcedureAndArgs: args => [addSecondaryAccounts, { ...args }],
      },
      context
    );
    this.revokePermissions = createProcedureMethod<
      { secondaryAccounts: (string | Account)[] },
      ModifySignerPermissionsParams,
      void,
      modifySignerPermissionsStorage
    >(
      {
        getProcedureAndArgs: args => {
          const { secondaryAccounts } = args;
          const accounts = secondaryAccounts.map(account => {
            return {
              account,
              permissions: {
                assets: { type: PermissionType.Include, values: [] },
                transactions: { type: PermissionType.Include, values: [] },
                portfolios: { type: PermissionType.Include, values: [] },
              },
            };
          });
          return [modifySignerPermissions, { secondaryAccounts: accounts }];
        },
      },
      context
    );
    this.modifyPermissions = createProcedureMethod(
      { getProcedureAndArgs: args => [modifySignerPermissions, { ...args }] },
      context
    );
    this.inviteAccount = createProcedureMethod(
      { getProcedureAndArgs: args => [inviteAccount, { ...args }] },
      context
    );
    this.freezeSecondaryAccounts = createProcedureMethod(
      {
        getProcedureAndArgs: () => [toggleFreezeSecondaryAccounts, { freeze: true }],
        voidArgs: true,
      },
      context
    );
    this.unfreezeSecondaryAccounts = createProcedureMethod(
      {
        getProcedureAndArgs: () => [toggleFreezeSecondaryAccounts, { freeze: false }],
        voidArgs: true,
      },
      context
    );
    this.mapEvmAccount = createProcedureMethod(
      {
        getProcedureAndArgs: () => [toggleEvmAccountMapping, { map: true }],
        voidArgs: true,
      },
      context
    );
    this.unmapEvmAccount = createProcedureMethod(
      {
        getProcedureAndArgs: () => [toggleEvmAccountMapping, { map: false }],
        voidArgs: true,
      },
      context
    );
    this.recoverEvmPolyx = createProcedureMethod(
      { getProcedureAndArgs: () => [recoverEvmPolyx, undefined], voidArgs: true },
      context
    );
    this.acceptSubsidy = createProcedureMethod(
      { getProcedureAndArgs: args => [acceptSubsidy, args] },
      context
    );
    this.revokeSubsidy = createProcedureMethod(
      { getProcedureAndArgs: args => [revokeSubsidy, args] },
      context
    );
    this.approveSubsidy = createProcedureMethod(
      { getProcedureAndArgs: args => [subsidizeAccount, { ...args }] },
      context
    );
    this.createMultiSigAccount = createProcedureMethod(
      { getProcedureAndArgs: args => [createMultiSigAccount, args] },
      context
    );
    this.acceptPrimaryKey = createProcedureMethod(
      { getProcedureAndArgs: args => [acceptPrimaryKeyRotation, args] },
      context
    );
  }

  /**
   * Disassociate the signing Account from its Identity. This operation can only be done if the signing Account is a secondary Account
   *
   * @throws if the signing Account holds Assets or NFTs, or runs a validator. The Assets have to be moved out first,
   *   in an earlier transaction
   */
  public leaveIdentity: NoArgsProcedureMethod<void>;

  /**
   * Remove a list of secondary Accounts associated with the signing Identity
   *
   * @throws if one of the Accounts holds Assets or NFTs, or runs a validator. The Assets have to be moved out first,
   *   in an earlier transaction
   */
  public removeSecondaryAccounts: ProcedureMethod<RemoveSecondaryAccountsParams, void>;

  /**
   * Adds a list of secondary Accounts to the signing Identity
   *
   * @throws if the signing Account is not the primary Account of the Identity
   */
  public addSecondaryAccounts: ProcedureMethod<AddSecondaryAccountsParams, Identity>;

  /**
   * Revoke all permissions of a list of secondary Accounts associated with the signing Identity
   *
   * @throws if the signing Account is not the primary Account of the Identity whose secondary Account permissions are being revoked
   */
  public revokePermissions: ProcedureMethod<{ secondaryAccounts: (string | Account)[] }, void>;

  /**
   * Modify all permissions of a list of secondary Accounts associated with the signing Identity
   *
   * @throws if the signing Account is not the primary Account of the Identity whose secondary Account permissions are being modified
   */
  public modifyPermissions: ProcedureMethod<ModifySignerPermissionsParams, void>;

  /**
   * Send an invitation to an Account to join the signing Identity as a secondary Account
   *
   * @note this will create an {@link AuthorizationRequest | Authorization Request} which has to be accepted by the `targetAccount`.
   *   An {@link Account} or {@link Identity} can fetch its pending Authorization Requests by calling {@link api/entities/common/namespaces/Authorizations!Authorizations.getReceived | authorizations.getReceived}.
   *   Also, an Account or Identity can directly fetch the details of an Authorization Request by calling {@link api/entities/common/namespaces/Authorizations!Authorizations.getOne | authorizations.getOne}
   */
  public inviteAccount: ProcedureMethod<InviteAccountParams, AuthorizationRequest>;

  /**
   * Freeze all of the secondary Accounts in the signing Identity. Until they are unfrozen via {@link unfreezeSecondaryAccounts}, they
   *   can't perform any operation that acts for the Identity
   *
   * @note this does not freeze the POLYX the Accounts hold. A frozen Account can still sign a transfer of its own POLYX, which the chain
   *   accepts, so freezing does not protect the balance of an Account whose key was stolen
   */
  public freezeSecondaryAccounts: NoArgsProcedureMethod<void>;

  /**
   * Unfreeze all of the secondary Accounts in the signing Identity. This will restore their permissions as they were before being frozen
   */
  public unfreezeSecondaryAccounts: NoArgsProcedureMethod<void>;

  /**
   * Register the signing Account against its derived Ethereum address, so that the chain can
   *   resolve that address back to the Account
   *
   * The derived address (see {@link api/entities/Account!Account.evmAddress | Account.evmAddress})
   *   is `keccak256` of the Account, which the chain cannot invert on its own. Until it is mapped,
   *   anything sent to the address is credited to the fallback Account reported by
   *   {@link api/entities/Account!Account.getEvmAddressDetails | Account.getEvmAddressDetails}
   *   instead. Map the Account *before* advertising the address or receiving funds at it. Mapping
   *   does not move POLYX that arrived earlier, which {@link recoverEvmPolyx} does
   *
   * @note this takes a deposit from the signing Account. It can't be recovered while the chain
   *   refuses to unmap Accounts, as Polymesh 8.2.1 does (see {@link unmapEvmAccount}). Its amount is
   *   returned by {@link getEvmMappingDeposit}
   *
   * @throws if the signing Account is Ethereum-derived — the chain resolves its address by
   *   stripping the padding, so there is nothing to map
   * @throws if the signing Account is already mapped
   */
  public mapEvmAccount: NoArgsProcedureMethod<void>;

  /**
   * Unregister the signing Account from its derived Ethereum address
   *
   * @note Polymesh 8.2.1 does not support this: the chain refuses every call with
   *   `UnmapAccountDisabled`, so the Account stays mapped and the deposit taken by
   *   {@link mapEvmAccount} is not released
   *
   * @note after this, the chain can no longer resolve the derived address back to the Account, so
   *   anything sent to it is credited to the fallback Account instead. Only do this for an Account
   *   that will no longer be used
   *
   * @throws if the signing Account is not mapped
   */
  public unmapEvmAccount: NoArgsProcedureMethod<void>;

  /**
   * Move the POLYX sent to the signing Account's derived Ethereum address while it was not mapped to
   *   the signing Account
   *
   * Such POLYX is held by the fallback Account reported by
   *   {@link api/entities/Account!Account.getEvmAddressDetails | Account.getEvmAddressDetails}, whose
   *   balance is what this recovers. All of its free balance is moved, whether or not the signing
   *   Account has been mapped since
   *
   * @note the signing Account pays the fees from the POLYX it already has, not from what is
   *   recovered. The chain refuses this from an Account that has a subsidizer, so the subsidy has to
   *   be removed first
   *
   * @note signed by a signer of a MultiSig, this is a proposal to recover the POLYX of the MultiSig.
   *   Pass `actAsSigningKey: true` to recover the signer's own
   *
   * @note in a batch, prepare this with the same signing Account as the batch
   *
   * @throws if the signing Account is Ethereum-derived — it has no fallback Account
   * @throws if the fallback Account has no free POLYX
   */
  public recoverEvmPolyx: NoArgsProcedureMethod<void>;

  /**
   * Approves a subsidy request
   *
   * This is to be called in by the paying key to approve allowance with respect to a beneficiary key.
   *
   * @note this will create a pending subsidies entry, which has to be accepted by the `beneficiary` Account. Pending subsidies for a beneficiary can be fetched by calling {@link api/entities/Subsidies!Subsidies.getPendingSubsidies | subsidies.getPendingSubsidies}.
   *
   * @throws if same allowance amount is pending for acceptance with respect to same beneficiary
   */
  public approveSubsidy: ProcedureMethod<SubsidizeAccountParams, void>;

  /**
   * Accepts a pending subsidy request from subsidizer
   *
   * @note Only the beneficiary can accept an already approved subsidy request. Pending subsidies for a beneficiary can be fetched by calling {@link api/entities/Subsidies!Subsidies.getPendingSubsidies | subsidies.getPendingSubsidies}.
   */
  public acceptSubsidy: ProcedureMethod<AcceptSubsidyParams, void>;

  /**
   * Revokes an already approved subsidy request
   *
   * @note Only the subsidizer can revoke an already approved subsidy request. Pending subsidies for a beneficiary can be fetched by calling {@link api/entities/Subsidies!Subsidies.getPendingSubsidies | subsidies.getPendingSubsidies}.
   */
  public revokeSubsidy: ProcedureMethod<RevokeSubsidyParams, void>;

  /**
   * Create a MultiSig Account
   *
   * @note this will create an {@link AuthorizationRequest | Authorization Request} for each signing Account which will have to be accepted before they can approve transactions. None of the signing Accounts can be associated with an Identity when accepting the Authorization
   *   An {@link Account} or {@link Identity} can fetch its pending Authorization Requests by calling {@link api/entities/common/namespaces/Authorizations!Authorizations.getReceived | authorizations.getReceived}.
   *   Also, an Account or Identity can directly fetch the details of an Authorization Request by calling {@link api/entities/common/namespaces/Authorizations!Authorizations.getOne | authorizations.getOne}
   */
  public createMultiSigAccount: ProcedureMethod<CreateMultiSigParams, MultiSig>;

  /**
   * Get the free/locked POLYX balance of an Account
   *
   * @param args.account - The account to get balance for (defaults to the signing Account)
   * @returns The account's POLYX balance information
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getAccountBalance(args?: { account: string | Account }): Promise<AccountBalance>;

  /**
   * Get the free/locked POLYX balance of the signing Account (with subscription)
   *
   * @param callback - Callback function to receive balance updates
   * @returns An unsubscribe function
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getAccountBalance(callback: SubCallback<AccountBalance>): Promise<UnsubCallback>;

  /**
   * Get the free/locked POLYX balance of an Account (with subscription)
   *
   * @param args.account - The account to get balance for
   * @param callback - Callback function to receive balance updates
   * @returns An unsubscribe function
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getAccountBalance(
    args: { account: string | Account },
    callback: SubCallback<AccountBalance>
  ): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public getAccountBalance(
    args?: { account: string | Account } | SubCallback<AccountBalance>,
    callback?: SubCallback<AccountBalance>
  ): Promise<AccountBalance | UnsubCallback> {
    const { context } = this;
    let account: string | Account | undefined;
    let cb: SubCallback<AccountBalance> | undefined = callback;

    switch (typeof args) {
      case 'undefined': {
        break;
      }
      case 'function': {
        cb = args;
        break;
      }
      default: {
        ({ account } = args);
        break;
      }
    }

    if (!account) {
      account = context.getSigningAccount();
    } else {
      account = asAccount(account, context);
    }

    if (cb) {
      context.assertSupportsSubscription();

      return account.getBalance(cb);
    }

    return account.getBalance();
  }

  /**
   * Return an Account instance from an address. If the Account has multiSig signers, the returned value will be a {@link MultiSig} instance
   *
   * @note an address that is not a MultiSig is remembered for 6 seconds, about one block. If another client creates a MultiSig there,
   *   an {@link Account} can still be returned for up to that long
   */
  public getAccount(args: { address: string }): Promise<Account | MultiSig> {
    return getAccount(args, this.context);
  }

  /**
   * Return the Account the chain credits for an Ethereum (H160) address, mirroring the `revive`
   *   pallet's address mapper
   *
   * - if the address has been mapped via {@link mapEvmAccount}, this is the Account that mapped it
   * - otherwise it is the fallback Account `ss58(<address> ++ [0xEE; 12])`, which is also the
   *   Account controlled by the Ethereum key itself when `address` is a native Ethereum address
   *
   * @param args.evmAddress - 20 byte hex encoded Ethereum address. Checksummed or not
   *
   * @note this always resolves to an Account, so the result alone does not say whether a mapping
   *   exists. Use {@link api/entities/Account!Account.getEvmAddressDetails |
   *   Account.getEvmAddressDetails} on the Account you expect for that
   *
   * @throws if `evmAddress` is not a 20 byte hex encoded address
   */
  public async getAccountByEvmAddress(args: { evmAddress: string }): Promise<Account | MultiSig> {
    const { context } = this;
    const { evmAddress } = args;

    // validates `evmAddress`, so the storage query below is never handed a malformed key
    const fallbackAddress = ss58FromEthAddress(evmAddress, context.ss58Format);

    const rawOriginalAccount = await context.polymeshApi.query.revive.originalAccount(evmAddress);

    const address = rawOriginalAccount.isSome
      ? accountIdToString(rawOriginalAccount.unwrap())
      : fallbackAddress;

    return getAccount({ address }, context);
  }

  /**
   * Return the POLYX deposit that {@link mapEvmAccount} takes from the Account it maps
   */
  public getEvmMappingDeposit(): BigNumber {
    const { depositPerItem, depositPerByte } = this.context.polymeshApi.consts.revive;

    return balanceToBigNumber(depositPerByte)
      .multipliedBy(EVM_MAPPING_BYTES)
      .plus(balanceToBigNumber(depositPerItem));
  }

  /**
   * Return the signing Account, or null if no signing Account has been set
   */
  public getSigningAccount(): Account | null {
    try {
      return this.context.getSigningAccount();
    } catch (err) {
      return null;
    }
  }

  /**
   * Return a list that contains all the signing Accounts associated to the SDK instance's Signing Manager
   *
   * @throws — if there is no Signing Manager attached to the SDK
   */
  public getSigningAccounts(): Promise<Account[]> {
    return this.context.getSigningAccounts();
  }

  /**
   * Return an Subsidy instance for a pair of beneficiary and subsidizer Account
   */
  public getSubsidy(args: {
    beneficiary: string | Account;
    subsidizer: string | Account;
  }): Subsidy {
    const { context } = this;

    const { beneficiary, subsidizer } = args;

    const { address: beneficiaryAddress } = asAccount(beneficiary, context);
    const { address: subsidizerAddress } = asAccount(subsidizer, context);

    return new Subsidy({ beneficiary: beneficiaryAddress, subsidizer: subsidizerAddress }, context);
  }

  /**
   * Returns `true` @param args.address is a valid ss58 address for the connected network
   */
  public isValidAddress(args: { address: string }): boolean {
    try {
      assertAddressValid(args.address, this.context.ss58Format);
    } catch (error) {
      return false;
    }

    return true;
  }

  /**
   * Accepts the authorization to become the new primary key of the issuing identity.
   *
   * If a CDD service provider approved this change (or this is not required), primary key of the Identity is updated.
   *
   * @note The caller (new primary key) must be either a secondary key of the issuing identity, or
   * unlinked to any identity.
   */
  public acceptPrimaryKey: ProcedureMethod<AcceptPrimaryKeyRotationParams, void>;

  /**
   * Generate an offchain authorization signature with a specified signer
   *
   * @param args.signer Signer to be used to generate the off chain auth signature
   * @param args.target DID of the identity to which signer is targeting the authorization
   * @param args.expiry date after which the authorization expires
   */
  public async generateOffChainAuthSignature(args: {
    signer: string | Account;
    target: string | Identity;
    expiry: Date;
  }): Promise<`0x${string}`> {
    const { context } = this;

    const { target, signer, expiry } = args;

    const targetIdentity = asIdentity(target, context);

    const offChainAuthNonce = await targetIdentity.getOffChainAuthorizationNonce();

    const rawTargetDid = stringToIdentityId(targetIdentity.did, context);
    const rawNonce = bigNumberToU64(offChainAuthNonce, context);
    const rawExpiry = dateToMoment(expiry, context);

    const payloadStrings = [
      stringToHex('<Bytes>'),
      rawTargetDid.toHex(),
      rawNonce.toHex(true),
      rawExpiry.toHex(true),
      stringToHex('</Bytes>'),
    ];

    const rawPayload = hexAddPrefix(payloadStrings.map(e => hexStripPrefix(e)).join(''));

    return context.getSignature({ rawPayload, signer });
  }
}
