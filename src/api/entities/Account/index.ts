import { StorageKey, u64 } from '@polkadot/types';
import { AccountId32, Balance } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesNftNftOwnerStatus,
} from '@polkadot/types/lookup';
import { hexAddPrefix, hexStripPrefix, stringToHex, u8aToHex } from '@polkadot/util';
import { blake2AsU8a } from '@polkadot/util-crypto';
import BigNumber from 'bignumber.js';

import {
  getMissingAssetPermissions,
  getMissingPortfolioPermissions,
  getMissingTransactionPermissions,
} from '~/api/entities/Account/helpers';
import {
  AccountIdentityRelation,
  AccountKeyType,
  AccountTypeInfo,
  EvmAddressDetails,
  EvmAddressType,
  HistoricPolyxTransaction,
} from '~/api/entities/Account/types';
import { getHolderTransactionHistory } from '~/api/entities/common/holderTransactionHistory';
import { Subsidies } from '~/api/entities/Subsidies';
import {
  Authorizations,
  Context,
  Entity,
  FungibleAsset,
  Identity,
  MultiSig,
  MultiSigProposal,
  Nft,
  NftCollection,
  PolymeshError,
  Staking,
} from '~/internal';
import {
  nftApprovalsQuery,
  receivedApprovalCountsQuery,
  receivedApprovalsQuery,
} from '~/middleware/queries/approvals';
import { extrinsicsByArgs } from '~/middleware/queries/extrinsics';
import {
  ExtrinsicsOrderBy,
  NftApprovalsOrderBy,
  PolyxEntriesOrderBy,
  Query,
} from '~/middleware/types';
import {
  AccountBalance,
  AccountCollection,
  AssetAllowance,
  AssetHolderBalance,
  CheckPermissionsResult,
  ErrorCode,
  ExtrinsicData,
  HistoricHolderTransaction,
  HolderTransactionHistoryOptions,
  MiddlewarePaginationOptions,
  MultiSigTx,
  NftApproval,
  NftOperatorApproval,
  NftOwnerStatus,
  PaginationOptions,
  Permissions,
  PermissionType,
  PortfolioCollection,
  ReceivedApproval,
  ReceivedApprovalType,
  ResultSet,
  SignerType,
  SimplePermissions,
  SubCallback,
  TxTag,
  UnsubCallback,
} from '~/types';
import { Ensured, tuple } from '~/types/utils';
import { hexToUuid } from '~/utils';
import { ASSET_ID_PREFIX, DEFAULT_GQL_PAGE_SIZE, UNLIMITED_ALLOWANCE } from '~/utils/constants';
import {
  accountIdToString,
  addressToKey,
  assetIdToString,
  balanceToBigNumber,
  bigNumberToMiddlewareSequenceId,
  extrinsicIdentifierToTxTag,
  meshNftOwnerStatusToNftOwnerStatus,
  middlewareAllowanceToReceivedApproval,
  middlewareApprovalToNft,
  middlewareDateToDate,
  middlewareEventToEventIdentifier,
  stringToAccountId,
  stringToAssetId,
  stringToHash,
  txTagToExtrinsicIdentifier,
  u32ToBigNumber,
  u64ToBigNumber,
  u128ToBigNumber,
} from '~/utils/conversion';
import {
  ethAddressFromSs58,
  evmAddressFromSs58,
  isEthDerivedAddress,
  ss58FromEthAddress,
} from '~/utils/eth';
import {
  areSameAccounts,
  asAssetId,
  asFungibleAsset,
  asOptionalApi,
  assembleHolderBalance,
  assertAddressValid,
  balanceEntriesByAssetId,
  calculateNextKey,
  getAssetIdFromMiddleware,
  getIdentityFromKeyRecord,
  getSecondaryAccountPermissions,
  groupHeldNfts,
  requestMulti,
  requestPaginated,
} from '~/utils/internal';

/**
 * @hidden
 */
export interface UniqueIdentifiers {
  address: string;
}

/**
 * Represents an Account in the Polymesh blockchain. Accounts can hold POLYX, control Identities and vote on proposals (among other things)
 */
export class Account extends Entity<UniqueIdentifiers, string> {
  /**
   * @hidden
   * Check if a value is of type {@link UniqueIdentifiers}
   */
  public static override isUniqueIdentifiers(identifier: unknown): identifier is UniqueIdentifiers {
    const { address } = identifier as UniqueIdentifiers;

    return typeof address === 'string';
  }

  /**
   * Polymesh-specific address of the Account. Serves as an identifier
   */
  public address: string;

  /**
   * A hex representation of the cryptographic public key of the Account. This is consistent across
   * Substrate chains, while the address depends on the chain as well.
   */
  public key: string;

  // Namespaces
  public authorizations: Authorizations<Account>;
  public subsidies: Subsidies;
  public staking: Staking;

  /**
   * @hidden
   */
  public constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    const { address } = identifiers;

    assertAddressValid(address, context.ss58Format);

    this.address = address;
    this.key = addressToKey(address, context);
    this.authorizations = new Authorizations(this, context);
    this.subsidies = new Subsidies(this, context);
    this.staking = new Staking(this, context);
  }

  /**
   * The Ethereum address controlling this Account, or `null` if it is not an Ethereum-derived
   *   Account (i.e. the last 12 bytes of its decoded `AccountId32` are not `0xEE`)
   */
  public get ethAddress(): string | null {
    const { address, context } = this;

    if (!isEthDerivedAddress(address, context.ss58Format)) {
      return null;
    }

    return ethAddressFromSs58(address, context.ss58Format);
  }

  /**
   * The Ethereum address the chain associates with this Account, mirroring the `revive` pallet's
   *   address mapper
   *
   * - for an Ethereum-derived Account, this is the Ethereum key controlling it, and is the same
   *   value as {@link ethAddress}
   * - for any other Account, it is derived by hashing: `keccak256(<32-byte AccountId32>)[12..]`
   *
   * @note this is what the address *would* be. Because hashing is one way, the chain can only
   *   resolve a derived address back to this Account once the Account has called
   *   {@link api/client/AccountManagement!AccountManagement.mapEvmAccount | mapEvmAccount} —
   *   until then, anything sent to it is credited elsewhere. Use {@link getEvmAddressDetails} to
   *   check before advertising this address
   */
  public get evmAddress(): string {
    const { address, context } = this;

    return evmAddressFromSs58(address, context.ss58Format);
  }

  /**
   * Retrieve the Ethereum address the chain associates with this Account, together with whether
   *   the chain can currently resolve that address back to this Account, and the fallback Account
   *   credited whenever it cannot
   *
   * @note for a derived address the fallback Account is reported even once the Account is mapped,
   *   since mapping does not move funds that arrived beforehand
   */
  public async getEvmAddressDetails(): Promise<EvmAddressDetails> {
    const { address, context } = this;

    const evmAddress = evmAddressFromSs58(address, context.ss58Format);

    /*
     * An Ethereum-derived Account's address is the Ethereum key it is padded from, which the chain
     *   inverts by stripping the padding — there is no stored mapping to look up, and none can be
     *   created (`revive.mapAccount` rejects an `Address20` origin)
     */
    if (isEthDerivedAddress(address, context.ss58Format)) {
      return {
        address: evmAddress,
        type: EvmAddressType.Native,
        isMapped: true,
        fallbackAccount: null,
      };
    }

    const rawOriginalAccount = await context.polymeshApi.query.revive.originalAccount(evmAddress);

    /*
     * The storage key is `keccak256` of this Account, so an entry can only have been created by
     *   this Account mapping itself — its presence alone answers the question
     */
    const isMapped = rawOriginalAccount.isSome;

    return {
      address: evmAddress,
      type: EvmAddressType.Derived,
      isMapped,
      /*
       * Reported whether or not the Account is mapped: mapping does not move funds that arrived
       *   at `evmAddress` beforehand, so this stays the only pointer to a balance stranded by the
       *   very situation mapping exists to prevent
       */
      fallbackAccount: new Account(
        { address: ss58FromEthAddress(evmAddress, context.ss58Format) },
        context
      ),
    };
  }

  /**
   * Get the free/locked POLYX balance of the Account
   *
   * @returns Promise that resolves to the Account's POLYX balance information
   */
  public getBalance(): Promise<AccountBalance>;

  /**
   * Get the free/locked POLYX balance of the Account (with subscription support)
   *
   * @param callback - Callback function that receives balance updates
   *
   * @returns Promise that resolves to an unsubscribe function
   *
   * @note can be subscribed to, if connected to node using a web socket
   */
  public getBalance(callback: SubCallback<AccountBalance>): Promise<UnsubCallback>;

  // eslint-disable-next-line require-jsdoc
  public getBalance(
    callback?: SubCallback<AccountBalance>
  ): Promise<AccountBalance | UnsubCallback> {
    const { context, address } = this;

    if (callback) {
      context.assertSupportsSubscription();
      return context.accountBalance(address, callback);
    }

    return context.accountBalance(address);
  }

  /**
   * Retrieve the Identity associated to this Account (null if there is none)
   */
  public async getIdentity(): Promise<Identity | null> {
    const {
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
      context,
      address,
    } = this;

    const optKeyRecord = await identity.keyRecords(stringToAccountId(address, context));

    if (optKeyRecord.isNone) {
      return null;
    }

    const keyRecord = optKeyRecord.unwrap();

    return getIdentityFromKeyRecord(keyRecord, context);
  }

  /**
   * Retrieve a list of transactions signed by this Account. Can be filtered using parameters
   *
   * @note if both `blockNumber` and `blockHash` are passed, only `blockNumber` is taken into account.
   * Also, for ordering by block_id, one should pass `ExtrinsicsOrderBy.BlockIdAsc` or `ExtrinsicsOrderBy.BlockIdDesc`
   * in order of their choice (since block ID is a string field in middleware v2)
   *
   * @param filters.tag - tag associated with the transaction
   * @param filters.success - whether the transaction was successful or not
   * @param filters.size - page size
   * @param filters.start - page offset
   * @param filters.orderBy - ordering of the results. Defaults to `ExtrinsicsOrderBy.IdDesc`, newest first
   *
   * @note uses the middleware v2
   * @note an Ethereum-derived Account's `revive.ethTransact` extrinsics are included: the middleware
   *   records them under the signer's padded SS58 address
   */
  public async getTransactionHistory(
    filters: MiddlewarePaginationOptions & {
      blockNumber?: BigNumber;
      blockHash?: string;
      tag?: TxTag;
      success?: boolean;
      orderBy?: ExtrinsicsOrderBy | ExtrinsicsOrderBy[];
    } = {}
  ): Promise<ResultSet<ExtrinsicData>> {
    const { tag, success, size, start, orderBy = ExtrinsicsOrderBy.IdDesc, blockHash } = filters;

    const { context, address } = this;

    let moduleId;
    let callId;
    if (tag) {
      ({ moduleId, callId } = txTagToExtrinsicIdentifier(tag));
    }

    let successFilter;
    if (success !== undefined) {
      successFilter = success ? 1 : 0;
    }

    let { blockNumber } = filters;

    if (!blockNumber && blockHash) {
      const {
        block: {
          header: { number },
        },
      } = await context.polymeshApi.rpc.chain.getBlock(stringToHash(blockHash, context));

      blockNumber = u32ToBigNumber(number.unwrap());
    }

    const {
      data: {
        extrinsics: { nodes: transactionList, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'extrinsics'>>(
      extrinsicsByArgs(
        {
          blockId: blockNumber && bigNumberToMiddlewareSequenceId(blockNumber),
          address,
          moduleId,
          callId,
          success: successFilter,
        },
        size,
        start,
        orderBy
      )
    );

    const count = new BigNumber(totalCount);

    /* eslint-disable @typescript-eslint/no-non-null-assertion */
    const data = transactionList.map(
      ({
        blockId,
        extrinsicIdx,
        address: signerAddress,
        nonce,
        moduleId: extrinsicModuleId,
        callId: extrinsicCallId,
        args: extrinsicArgs,
        success: txSuccess,
        specVersionId,
        extrinsicHash,
        block,
      }) => {
        const { hash, datetime } = block!;
        return {
          blockNumber: new BigNumber(blockId),
          blockHash: hash,
          blockDate: middlewareDateToDate(datetime),
          extrinsicIdx: new BigNumber(extrinsicIdx),
          address: signerAddress!,
          nonce: nonce ? new BigNumber(nonce) : null,
          txTag: extrinsicIdentifierToTxTag({
            moduleId: extrinsicModuleId,
            callId: extrinsicCallId,
          }),
          params: extrinsicArgs ?? null,
          success: !!txSuccess,
          specVersionId: new BigNumber(specVersionId),
          extrinsicHash: extrinsicHash!,
        };
      }
    );
    /* eslint-enable @typescript-eslint/no-non-null-assertion */

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * Check whether this Account is frozen. If frozen, it cannot perform any Identity related action until the primary Account of the Identity unfreezes all secondary Accounts
   *
   * @note returns false if the Account isn't associated to any Identity
   */
  public async isFrozen(): Promise<boolean> {
    const identity = await this.getIdentity();

    if (identity === null) {
      return false;
    }

    const { account } = await identity.getPrimaryAccount();

    if (areSameAccounts(this, account)) {
      return false;
    }

    return identity.areSecondaryAccountsFrozen();
  }

  /**
   * Retrieve the Permissions this Account has as a Permissioned Account for its corresponding Identity
   *
   * @throws if there is no Identity associated with the Account
   */
  public async getPermissions(): Promise<Permissions> {
    const { address, context } = this;

    const identity = await this.getIdentity();

    if (identity === null) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'There is no Identity associated with this Account',
        data: { address },
      });
    }

    const [
      {
        account: { address: primaryAccountAddress },
      },
      [permissionedAccount],
    ] = await Promise.all([
      identity.getPrimaryAccount(),
      getSecondaryAccountPermissions({ accounts: [this], identity }, context),
    ]);

    if (address === primaryAccountAddress) {
      return {
        assets: null,
        transactions: null,
        transactionGroups: [],
        portfolios: null,
      };
    }

    if (!permissionedAccount) {
      // this is true for multisig accounts
      return {
        assets: null,
        transactions: {
          type: PermissionType.Include,
          values: [MultiSigTx.CreateProposal, MultiSigTx.Approve, MultiSigTx.Reject],
        },
        transactionGroups: [],
        portfolios: null,
      };
    }

    return permissionedAccount.permissions;
  }

  /**
   * Check if this Account possesses certain Permissions to act on behalf of its corresponding Identity
   *
   * @returns which permissions the Account is missing (if any) and the final result
   */
  public async checkPermissions(
    permissions: SimplePermissions
  ): Promise<CheckPermissionsResult<SignerType.Account>> {
    const { assets, transactions, portfolios } = permissions;

    const {
      assets: currentAssets,
      transactions: currentTransactions,
      portfolios: currentPortfolios,
    } = await this.getPermissions();

    const missingPermissions: SimplePermissions = {};

    const missingAssetPermissions = getMissingAssetPermissions(assets, currentAssets);

    const hasAssets = missingAssetPermissions === undefined;
    if (!hasAssets) {
      missingPermissions.assets = missingAssetPermissions;
    }

    const missingTransactionPermissions = getMissingTransactionPermissions(
      transactions,
      currentTransactions
    );

    const hasTransactions = missingTransactionPermissions === undefined;
    if (!hasTransactions) {
      missingPermissions.transactions = missingTransactionPermissions;
    }

    const missingPortfolioPermissions = getMissingPortfolioPermissions(
      portfolios,
      currentPortfolios
    );

    const hasPortfolios = missingPortfolioPermissions === undefined;
    if (!hasPortfolios) {
      missingPermissions.portfolios = missingPortfolioPermissions;
    }

    const result = hasAssets && hasTransactions && hasPortfolios;

    if (result) {
      return { result };
    }

    return {
      result,
      missingPermissions,
    };
  }

  /**
   * Fetch the MultiSig this Account is part of. If this Account is not a signer on any MultiSig, return null
   */
  public async getMultiSig(): Promise<MultiSig | null> {
    const {
      context: {
        polymeshApi: {
          query: { identity },
        },
      },
      context,
      address,
    } = this;

    const rawAddress = stringToAccountId(address, context);

    const rawOptKeyRecord = await identity.keyRecords(rawAddress);
    if (rawOptKeyRecord.isNone) {
      return null;
    }
    const rawKeyRecord = rawOptKeyRecord.unwrap();
    if (!rawKeyRecord.isMultiSigSignerKey) {
      return null;
    }

    return new MultiSig({ address: accountIdToString(rawKeyRecord.asMultiSigSignerKey) }, context);
  }

  /**
   * Determine whether this Account exists on chain
   */
  public exists(): Promise<boolean> {
    return Promise.resolve(true);
  }

  /**
   * Return the Account's address
   */
  public toHuman(): string {
    return this.address;
  }

  /**
   * Retrieve the current nonce for this Account
   */
  public async getCurrentNonce(): Promise<BigNumber> {
    const {
      context: {
        polymeshApi: {
          call: {
            accountNonceApi: { accountNonce },
          },
        },
      },
      address,
      context,
    } = this;

    const index = await accountNonce(stringToAccountId(address, context));

    return u32ToBigNumber(index);
  }

  /**
   * Retrieve the type of Account, and its relation to an Identity, if applicable
   */
  public async getTypeInfo(): Promise<AccountTypeInfo> {
    const {
      context: {
        polymeshApi: {
          query: { identity, multiSig },
        },
      },
      context,
      address,
    } = this;

    const accountId = stringToAccountId(address, context);
    const [optKeyRecord, multiSignsRequired] = await requestMulti<
      [typeof identity.keyRecords, typeof multiSig.multiSigSignsRequired]
    >(context, [
      [identity.keyRecords, accountId],
      [multiSig.multiSigSignsRequired, accountId],
    ]);

    let keyType: AccountKeyType = AccountKeyType.Normal;
    if (!multiSignsRequired.isZero()) {
      keyType = AccountKeyType.MultiSig;
    } else if (isEthDerivedAddress(address, context.ss58Format)) {
      keyType = AccountKeyType.Ethereum;
    }

    if (optKeyRecord.isNone) {
      return {
        keyType,
        relation: AccountIdentityRelation.Unassigned,
      };
    }

    const keyRecord = optKeyRecord.unwrap();

    let relation: AccountIdentityRelation;
    if (keyRecord.isPrimaryKey) {
      relation = AccountIdentityRelation.Primary;
    } else if (keyRecord.isSecondaryKey) {
      relation = AccountIdentityRelation.Secondary;
    } else {
      relation = AccountIdentityRelation.MultiSigSigner;
    }

    return {
      keyType,
      relation,
    };
  }

  /**
   * Returns the changes POLYX movements made to this Account's balance, one entry per movement
   *
   * @param filters.size - page size
   * @param filters.start - page offset
   * @param filters.orderBy - ordering of the results. Defaults to `PolyxEntriesOrderBy.IdDesc`, newest first.
   *   The indexer's `id` is `<block number>/<event index>/<side>`, so it orders by block and then by position
   *   within the block — ordering by block alone leaves entries sharing a block in no defined order
   *
   * @note uses the middleware
   */
  public getPolyxTransactions(
    filters: MiddlewarePaginationOptions & {
      orderBy?: PolyxEntriesOrderBy | PolyxEntriesOrderBy[];
    }
  ): Promise<ResultSet<HistoricPolyxTransaction>> {
    const { context } = this;

    return context.getPolyxTransactions({
      accounts: [this],
      ...filters,
    });
  }

  /**
   * Retrieve the transfers of assets from or to this Account as a holder, newest first by default.
   *   Every transfer is one row: the legs of settlements (which carry their `instructionId`), the
   *   transfers no instruction made, such as a `settlement.transferFunds` between holders of its
   *   Identity, and the issuances and redemptions of Assets. A row is dated by its own event and
   *   holds a fungible Asset or an NFT collection, which `asset` tells apart
   *
   * @param filters - the Asset, the page and the order, see `HolderTransactionHistoryOptions`
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note this is the Account as a holder of assets. `getTransactionHistory` lists the extrinsics
   *   it signed
   * @note to read settlements with their outcome, including failed, rejected and unexecuted
   *   Instructions, the other legs of an Instruction and its off-chain legs, use
   *   `settlements.getHistoricalInstructions` with this Account as its `senderHolder` or
   *   `receiverHolder` filter
   */
  public getAssetTransactions(
    filters: HolderTransactionHistoryOptions = {}
  ): Promise<ResultSet<HistoricHolderTransaction>> {
    const { context, address } = this;

    return getHolderTransactionHistory(context, { holder: { accountId: address } }, filters);
  }

  /**
   * Returns pending MultiSig proposals for this Account
   *
   * @note uses the middleware
   * @throws if the Account is not a signer on any MultiSig
   */
  public async getPendingProposals(): Promise<MultiSigProposal[]> {
    const multiSig = await this.getMultiSig();

    if (!multiSig) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'This Account is not a signer on any MultiSig',
      });
    }

    return multiSig.getProposals();
  }

  /**
   * Returns all off chain receipts used by this Account
   */
  public async getOffChainReceipts(): Promise<BigNumber[]> {
    const {
      context: {
        polymeshApi: {
          query: {
            settlement: { receiptsUsed },
          },
        },
      },
      address,
      context,
    } = this;

    const rawReceiptEntries = await receiptsUsed.entries(stringToAccountId(address, context));

    return rawReceiptEntries.map(
      ([
        {
          args: [, rawReceiptUid],
        },
      ]) => u64ToBigNumber(rawReceiptUid)
    );
  }

  /**
   * Returns the ID the chain will give the next Asset this Account creates
   *
   * @note this is a prediction, not a reservation. If the Account creates another Asset first, that Asset gets this ID. Transactions
   *   prepared with it, such as issuing or linking a ticker, can then fail, or succeed and act on that other Asset without an error.
   *   This can happen with transactions prepared ahead, several creations in one batch, or open proposals of a MultiSig
   * @note a transaction sent by a signer of a MultiSig runs as the MultiSig, so the MultiSig's Account gives the ID of an Asset it creates
   */
  public async getNextAssetId(): Promise<string> {
    const {
      context: {
        polymeshApi: {
          query: {
            asset: { assetNonce },
          },
          genesisHash,
        },
      },
      context,
      address,
    } = this;

    const rawAccountId = stringToAccountId(address, context);
    const rawNonce = await assetNonce(rawAccountId);

    const prefix = stringToHex(ASSET_ID_PREFIX);

    const assetComponents = [
      prefix,
      genesisHash.toHex(),
      rawAccountId.toHex(),
      rawNonce.toHex(true),
    ];

    const data = hexAddPrefix(assetComponents.map(e => hexStripPrefix(e)).join(''));

    const rawBytes = blake2AsU8a(data, 128);

    const rawBytesSix = rawBytes[6]!;
    const rawBytesEight = rawBytes[8]!;

    // Need to override 6bits to make it a valid v8 UUID.
    rawBytes[6] = (rawBytesSix & 0x0f) | 0x80;

    // Set the RFC4122 variant (bits 10xx) in the 8th byte
    rawBytes[8] = (rawBytesEight & 0x3f) | 0x80;

    return hexToUuid(u8aToHex(rawBytes));
  }

  /**
   * Retrieve the Asset allowances this Account has approved — what each spender may transfer on
   *   its behalf, and for which Asset
   *
   * @note revoking an allowance removes it, so every entry returned is live. An Account with no
   *   approvals returns an empty set
   *
   * @note the chain cannot be asked the reverse question, "who has approved *me*", because the
   *   spender is not the key this map is ordered by
   */
  public async getAllowances(
    paginationOpts?: PaginationOptions
  ): Promise<ResultSet<AssetAllowance>> {
    const {
      address,
      context,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
    } = this;

    const rawAddress = stringToAccountId(address, context);

    const { entries, lastKey: next } = await requestPaginated(asset.allowances, {
      arg: rawAddress,
      paginationOpts,
    });

    const data = entries.map(([storageKey, rawAmount]) => {
      const {
        args: [, rawSpender, rawAssetId],
      } = storageKey;

      return {
        asset: new FungibleAsset({ assetId: assetIdToString(rawAssetId) }, context),
        spender: new Account({ address: accountIdToString(rawSpender) }, context),
        amount: balanceToBigNumber(rawAmount),
        unlimited: u128ToBigNumber(rawAmount).eq(UNLIMITED_ALLOWANCE),
      };
    });

    return { data, next };
  }

  /**
   * Retrieve the operators this Account has approved: Accounts that may transfer any of its NFTs in
   *   a collection, set with
   *   {@link api/entities/Asset/NonFungible/NftCollection!NftCollection.approveOperator | collection.approveOperator}
   *
   * @note revoking an operator removes it, so every entry returned is live. Unlike a per-NFT
   *   approval, an operator approval is not used up, and survives the NFTs changing hands
   * @note always empty before Polymesh 8.1.1, which has no NFT approvals
   */
  public async getNftOperators(
    paginationOpts?: PaginationOptions
  ): Promise<ResultSet<NftOperatorApproval>> {
    const {
      address,
      context,
      context: {
        polymeshApi: {
          query: { nft },
        },
      },
    } = this;

    // absent before Polymesh 8.1.1
    const operatorApproval = asOptionalApi(nft.operatorApproval);

    if (!operatorApproval) {
      return { data: [], next: null };
    }

    const { entries, lastKey: next } = await requestPaginated(operatorApproval, {
      arg: stringToAccountId(address, context),
      paginationOpts,
    });

    const data = entries.map(([storageKey]) => {
      const {
        args: [, rawOperator, rawAssetId],
      } = storageKey;

      return {
        collection: new NftCollection({ assetId: assetIdToString(rawAssetId) }, context),
        operator: new Account({ address: accountIdToString(rawOperator) }, context),
      };
    });

    return { data, next };
  }

  /**
   * Retrieve the NFTs of this Account that it has approved another to transfer, and to whom. The
   *   latest approvals come first unless `orderBy` is passed
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note an approval ends when it is used, revoked or replaced, or the NFT leaves this Account, so
   *   every entry returned is live
   * @note only an Account can approve one, so the NFTs in portfolios are never here. The operators
   *   approved for a whole collection are in {@link getNftOperators}
   */
  public async getNftApprovals(
    opts: MiddlewarePaginationOptions & {
      orderBy?: NftApprovalsOrderBy | NftApprovalsOrderBy[];
    } = {}
  ): Promise<ResultSet<NftApproval>> {
    const { address, context } = this;
    const { size, start, orderBy } = opts;

    const {
      data: {
        nftApprovals: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'nftApprovals'>>(
      nftApprovalsQuery(address, size, start, orderBy)
    );

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map(({ id, assetId, spenderId, updatedEvent }) => ({
        nft: middlewareApprovalToNft(id, assetId, context),
        spender: new Account({ address: spenderId }, context),
        // a replaced approval keeps the event it was created by
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        approvedAt: middlewareEventToEventIdentifier(updatedEvent!),
      })),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Retrieve what other Accounts have approved this one to transfer on their behalf: amounts of
   *   fungible Assets, single NFTs and whole collections, with the owner of each
   *
   * @note uses the middlewareV2
   * @note supports pagination
   * @note the allowances come first, then the NFTs, then the collections, each with the latest first
   * @note every entry returned is live, but that doesn't mean it can be used in full: an owner can
   *   approve more than it holds
   */
  public async getReceivedApprovals(
    opts: MiddlewarePaginationOptions = {}
  ): Promise<ResultSet<ReceivedApproval>> {
    const { address, context } = this;
    const size = opts.size?.toNumber() ?? DEFAULT_GQL_PAGE_SIZE;
    const start = opts.start?.toNumber() ?? 0;

    const { data: counts } = await context.queryMiddleware<
      Ensured<Query, 'assetAllowances' | 'nftApprovals' | 'nftOperatorApprovals'>
    >(receivedApprovalCountsQuery(address));

    const allowanceCount = counts.assetAllowances.totalCount;
    const nftCount = counts.nftApprovals.totalCount;
    const operatorCount = counts.nftOperatorApprovals.totalCount;

    // the part of the page that falls in a kind with `total` entries, after the `before` of others
    const slice = (before: number, total: number): { size: number; start: number } => {
      const from = Math.min(Math.max(start - before, 0), total);
      const to = Math.min(Math.max(start + size - before, 0), total);

      return { start: from, size: to - from };
    };

    const allowances = slice(0, allowanceCount);
    const nfts = slice(allowanceCount, nftCount);
    const operators = slice(allowanceCount + nftCount, operatorCount);

    const {
      data: { assetAllowances, nftApprovals, nftOperatorApprovals },
    } = await context.queryMiddleware<
      Ensured<Query, 'assetAllowances' | 'nftApprovals' | 'nftOperatorApprovals'>
    >(
      receivedApprovalsQuery({
        spenderId: address,
        // the middleware reads `first: 0` as no limit, so an empty slice asks for a row and drops it
        allowanceSize: Math.max(allowances.size, 1),
        allowanceStart: allowances.start,
        nftSize: Math.max(nfts.size, 1),
        nftStart: nfts.start,
        operatorSize: Math.max(operators.size, 1),
        operatorStart: operators.start,
      })
    );

    const data: ReceivedApproval[] = [
      ...assetAllowances.nodes
        .slice(0, allowances.size)
        .map(allowance => middlewareAllowanceToReceivedApproval(allowance, context)),
      ...nftApprovals.nodes.slice(0, nfts.size).map(({ id, assetId, ownerId, updatedEvent }) => ({
        type: ReceivedApprovalType.Token as const,
        nft: middlewareApprovalToNft(id, assetId, context),
        owner: new Account({ address: ownerId }, context),
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        approvedAt: middlewareEventToEventIdentifier(updatedEvent!),
      })),
      ...nftOperatorApprovals.nodes
        .slice(0, operators.size)
        .map(({ assetId, ownerId, createdEvent }) => ({
          type: ReceivedApprovalType.Operator as const,
          collection: new NftCollection({ assetId: getAssetIdFromMiddleware(assetId) }, context),
          owner: new Account({ address: ownerId }, context),
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          approvedAt: middlewareEventToEventIdentifier(createdEvent!),
        })),
    ];

    const count = new BigNumber(allowanceCount + nftCount + operatorCount);

    return { data, next: calculateNextKey(count, data.length, opts.start), count };
  }

  /**
   * Retrieve the balances of all fungible assets in this Account
   *
   * @param args.assets - array of FungibleAssets (or tickers) for which to fetch balances (optional, all balances are retrieved if not passed)
   *
   * @note `free` excludes tokens an Asset agent has frozen, as well as locked tokens. See
   *   {@link AssetHolderBalance}
   */
  public async getAssetBalances(args?: {
    assets: (string | FungibleAsset)[];
  }): Promise<AssetHolderBalance[]> {
    const {
      address,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    // absent before Polymesh 8.1.1, where nothing can be frozen
    const frozenBalance = asOptionalApi(asset.frozenBalance);

    const rawAccountId = stringToAccountId(address, context);
    if (args?.assets.length) {
      const queriedAssets = await Promise.all(
        args.assets.map(assetToQuery => asFungibleAsset(assetToQuery, context))
      );

      const multiParams = queriedAssets.map(({ id }) =>
        tuple(rawAccountId, stringToAssetId(id, context))
      );

      const [totalBalances, lockedBalances, frozenBalances] = await Promise.all([
        asset.assetBalance.multi(multiParams),
        asset.lockedBalance.multi(multiParams),
        frozenBalance?.multi(multiParams) ?? [],
      ]);

      return queriedAssets.map((queriedAsset, index) => {
        const rawFrozen = frozenBalances[index];

        return assembleHolderBalance(
          queriedAsset,
          balanceToBigNumber(totalBalances[index] as Balance),
          balanceToBigNumber(lockedBalances[index] as Balance),
          rawFrozen ? balanceToBigNumber(rawFrozen) : new BigNumber(0)
        );
      });
    }

    const [totalBalanceEntries, lockedBalanceEntries, frozenBalanceEntries] = await Promise.all([
      asset.assetBalance.entries(rawAccountId),
      asset.lockedBalance.entries(rawAccountId),
      frozenBalance?.entries(rawAccountId) ?? [],
    ]);

    const lockedByAsset = balanceEntriesByAssetId(lockedBalanceEntries);
    const frozenByAsset = balanceEntriesByAssetId(frozenBalanceEntries);

    return totalBalanceEntries.map(([key, balance]) => {
      const assetId = assetIdToString(key.args[1]);

      return assembleHolderBalance(
        new FungibleAsset({ assetId }, context),
        balanceToBigNumber(balance),
        lockedByAsset[assetId] ?? new BigNumber(0),
        frozenByAsset[assetId] ?? new BigNumber(0)
      );
    });
  }

  /**
   * Retrieve a page of the balances of the fungible Assets in this Account
   *
   * @param paginationOpts.size - page size
   * @param paginationOpts.start - key to start the page from
   *
   * @note supports pagination
   * @note the order is the chain's own, and has no meaning
   */
  public async getAssetBalancesPage(
    paginationOpts: PaginationOptions
  ): Promise<ResultSet<AssetHolderBalance>> {
    const {
      address,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      context,
    } = this;

    const rawAccountId = stringToAccountId(address, context);
    // absent before Polymesh 8.1.1, where nothing can be frozen
    const frozenBalance = asOptionalApi(asset.frozenBalance);

    const { entries, lastKey: next } = await requestPaginated(asset.assetBalance, {
      arg: rawAccountId,
      paginationOpts,
    });

    const keys = entries.map(([{ args }]) => tuple(rawAccountId, args[1]));
    const [locked, frozen] = keys.length
      ? await Promise.all([asset.lockedBalance.multi(keys), frozenBalance?.multi(keys) ?? []])
      : [[], []];

    return {
      data: entries.map(([{ args }, balance], index) => {
        const rawFrozen = frozen[index];

        return assembleHolderBalance(
          new FungibleAsset({ assetId: assetIdToString(args[1]) }, context),
          balanceToBigNumber(balance),
          balanceToBigNumber(locked[index]!),
          rawFrozen ? balanceToBigNumber(rawFrozen) : new BigNumber(0)
        );
      }),
      next,
    };
  }

  /**
   * Retrieve a page of the NFTs held in this Account, grouped by collection
   *
   * @param paginationOpts.size - how many NFTs to read
   * @param paginationOpts.start - key to start the page from
   *
   * @note supports pagination
   * @note the page is made of NFTs, not of collections. The last collection of a page can continue on
   *   the next one, and its `total` is how many of its NFTs are on this page
   */
  public async getCollectionsPage(
    paginationOpts: PaginationOptions
  ): Promise<ResultSet<AccountCollection>> {
    const {
      address,
      context: {
        polymeshApi: {
          query: { nft },
        },
      },
      context,
    } = this;

    const { entries, lastKey: next } = await requestPaginated(nft.nftHolder, {
      arg: stringToAccountId(address, context),
      paginationOpts,
    });

    const held = entries.map(([{ args }, rawStatus]) => ({
      nft: new Nft({ id: u64ToBigNumber(args[2]), assetId: assetIdToString(args[1]) }, context),
      isLocked: meshNftOwnerStatusToNftOwnerStatus(rawStatus) === NftOwnerStatus.OwnerLocked,
    }));

    return { data: groupHeldNfts(held, context), next };
  }

  /**
   * Retrieve the NFTs held in this Account
   *
   *  @param args.collections - array of NftCollection (or tickers) for which to fetch holdings (optional, all holdings are retrieved if not passed)
   */
  public async getCollections(args?: {
    collections: (string | NftCollection)[];
  }): Promise<AccountCollection[]> {
    const {
      context: {
        polymeshApi: {
          query: { nft },
        },
      },
      address,
      context,
    } = this;

    const rawAccountId = stringToAccountId(address, context);

    let queriedCollections: PolymeshPrimitivesAssetAssetId[] | undefined;

    if (args?.collections) {
      const assetIds = new Set(
        await Promise.all(args.collections.map(asset => asAssetId(asset, context)))
      );

      queriedCollections = [...assetIds].map(assetId => stringToAssetId(assetId, context));
    }

    const collectionEntries = queriedCollections
      ? (
          await Promise.all(
            queriedCollections.map(rawAssetId => nft.nftHolder.entries(rawAccountId, rawAssetId))
          )
        ).flat()
      : await (
          nft.nftHolder as unknown as {
            entries: (
              arg1: AccountId32 | string | Uint8Array
            ) => Promise<
              [
                StorageKey<[AccountId32, PolymeshPrimitivesAssetAssetId, u64]>,
                PolymeshPrimitivesNftNftOwnerStatus
              ][]
            >;
          }
        ).entries(rawAccountId);

    const seenAssetIds = new Set<string>();

    const processCollectionEntry = (
      collectionRecord: Record<string, Nft[]>,
      entry: (typeof collectionEntries)[0],
      status: NftOwnerStatus
    ): Record<string, Nft[]> => {
      const [
        {
          args: [, rawAssetId, rawNftId],
        },
        rawStatus,
      ] = entry;
      const ownerStatus = meshNftOwnerStatusToNftOwnerStatus(rawStatus);
      const assetId = assetIdToString(rawAssetId);
      const heldId = u64ToBigNumber(rawNftId);

      if (ownerStatus !== status) {
        return collectionRecord;
      }

      seenAssetIds.add(assetId);
      const heldNft = new Nft({ id: heldId, assetId }, context);

      if (collectionRecord[assetId]) {
        collectionRecord[assetId].push(heldNft);
      } else {
        collectionRecord[assetId] = [heldNft];
      }

      return collectionRecord;
    };

    const heldCollections: Record<string, Nft[]> = collectionEntries.reduce(
      (collection, entry) => processCollectionEntry(collection, entry, NftOwnerStatus.Owner),
      {}
    );

    const lockedCollections: Record<string, Nft[]> = collectionEntries.reduce(
      (collection, entry) => processCollectionEntry(collection, entry, NftOwnerStatus.OwnerLocked),
      {}
    );

    const collections: PortfolioCollection[] = [];
    seenAssetIds.forEach(assetId => {
      // an NFT is either `Owner` or `OwnerLocked`, so the two lists never overlap
      const free = heldCollections[assetId] ?? [];
      const locked = lockedCollections[assetId] ?? [];

      collections.push({
        collection: new NftCollection({ assetId }, context),
        free,
        locked,
        total: new BigNumber(free.length + locked.length),
      });
    });

    return collections;
  }
}
