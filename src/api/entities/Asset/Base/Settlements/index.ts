import { DispatchError } from '@polkadot/types/interfaces/system';
import { Result, Vec } from '@polkadot/types-codec';
import {
  ComplianceReport,
  TransferCondition,
} from '@polymeshassociation/polymesh-types/polkadot/polymesh';
import BigNumber from 'bignumber.js';

import { assertAssetHolderExists, getAssetHolderDid } from '~/api/procedures/utils';
import {
  BaseAsset,
  Context,
  FungibleAsset,
  Namespace,
  Nft,
  PolymeshError,
  toggleAssetPreApproval,
} from '~/internal';
import {
  AssetHolderLike,
  ErrorCode,
  NftCollection,
  NoArgsProcedureMethod,
  TransferBreakdown,
  TransferError,
} from '~/types';
import { isFungibleAsset } from '~/utils';
import {
  assetHolderIdToMeshAssetHolder,
  assetHolderLikeToAssetHolderId,
  assetToMeshAssetId,
  bigNumberToBalance,
  booleanToBool,
  nftToMeshNft,
  stringToIdentityId,
  transferReportToTransferBreakdown,
} from '~/utils/conversion';
import {
  createProcedureMethod,
  getHolderFreezeStatus,
  isReceiverAffirmationRequired,
} from '~/utils/internal';

/**
 * @hidden
 *
 * Add a frozen sender to a transfer breakdown. On Polymesh 8.1.1 the chain's NFT transfer report
 *   does not check whether the sender is frozen, although the transfer itself refuses a frozen sender,
 *   so the SDK checks it separately. From 8.1.2 the report checks it too, and the error is not repeated
 */
function withFrozenSender(breakdown: TransferBreakdown): TransferBreakdown {
  const { general } = breakdown;

  return {
    ...breakdown,
    general: general.includes(TransferError.SenderFrozen)
      ? general
      : [...general, TransferError.SenderFrozen],
    result: false,
  };
}

/**
 * @hidden
 */
class BaseSettlements<T extends BaseAsset> extends Namespace<T> {
  /**
   * Pre-approves receiving this asset for the signing identity. Receiving this asset in a settlement will not require manual affirmation
   */
  public preApprove: NoArgsProcedureMethod<void>;

  /**
   * Removes pre-approval for this asset
   */
  public removePreApproval: NoArgsProcedureMethod<void>;

  /**
   * @hidden
   */
  constructor(parent: T, context: Context) {
    super(parent, context);

    this.preApprove = createProcedureMethod(
      {
        getProcedureAndArgs: () => [toggleAssetPreApproval, { asset: parent, preApprove: true }],
        voidArgs: true,
      },
      context
    );

    this.removePreApproval = createProcedureMethod(
      {
        getProcedureAndArgs: () => [toggleAssetPreApproval, { asset: parent, preApprove: false }],
        voidArgs: true,
      },
      context
    );
  }

  /**
   * Check whether a receiver would have to affirm a transfer of this Asset before it can settle. If not, the chain affirms for the receiver
   *
   * @param args.to - receiver (Portfolio or Account)
   *
   * @note a receiver only has to affirm if its Identity (the custodian's, for a Portfolio) has asked to, neither the Identity nor the
   *   Portfolio has pre-approved this Asset, and the chain does not exempt this Asset
   * @note the answer is for a transfer from another Identity. Nobody has to affirm one within an Identity, and a sender who can affirm for the
   *   receiver does so in the same transaction when using `assets.transferFunds()`
   * @note this does not check that the receiver can hold the Asset: the answer is `false` for an Account with no Identity. {@link canTransfer} does
   */
  public isReceiverAffirmationRequired(args: { to: AssetHolderLike }): Promise<boolean> {
    const { parent, context } = this;

    return isReceiverAffirmationRequired(args.to, parent.id, context);
  }

  /**
   * Check whether it is possible to create a settlement instruction to transfer a certain amount of this asset between two Portfolios. Returns a breakdown of
   *   the transaction containing general errors (such as insufficient balance or invalid receiver), any broken transfer restrictions, and any compliance
   *   failures
   *
   * @note this takes locked tokens into account. For example, if portfolio A has 1000 tokens and this function is called to check if 700 of them can be
   *   transferred to portfolio B (assuming everything else checks out) the result will be success. If an instruction is created and authorized to transfer those 700 tokens,
   *   they would become locked. From that point, further calls to this function would return failed results because of the funds being locked, even though they haven't been
   *   transferred yet
   *
   * @param args.from - sender Portfolio (optional, defaults to the signing Identity's Default Portfolio)
   * @param args.to - receiver Portfolio
   * @param args.amount - amount of fungible tokens to transfer
   * @param args.nfts - the NFTs to transfer
   * @param args.skipLockedCheck - (optional) count locked tokens as available. Defaults to `false`
   *
   */
  protected async canTransferBase(
    args:
      | {
          from?: AssetHolderLike;
          to: AssetHolderLike;
          amount: BigNumber;
          skipLockedCheck?: boolean;
        }
      | {
          from?: AssetHolderLike;
          to: AssetHolderLike;
          nfts: (Nft | BigNumber)[];
          skipLockedCheck?: boolean;
        }
  ): Promise<TransferBreakdown> {
    const {
      parent,
      context: {
        polymeshApi: { call },
      },
      context,
    } = this;

    const { assetApi, nftApi, complianceApi, statisticsApi } = call;

    const { to, skipLockedCheck = false } = args;
    const from = args.from ?? (await context.getSigningIdentity());

    let isDivisible = false;
    let amount = new BigNumber(0);
    const fromAccountHolderId = assetHolderLikeToAssetHolderId(from);
    const toAccountHolderId = assetHolderLikeToAssetHolderId(to);

    await Promise.all([
      assertAssetHolderExists(fromAccountHolderId, context),
      assertAssetHolderExists(toAccountHolderId, context),
    ]);

    if (isFungibleAsset(parent)) {
      ({ isDivisible } = await parent.details());
    }

    const rawFromAccountHolder = assetHolderIdToMeshAssetHolder(fromAccountHolderId, context);
    const rawToAccountHolder = assetHolderIdToMeshAssetHolder(toAccountHolderId, context);

    const rawAssetId = assetToMeshAssetId(parent, context);
    const rawSkipLockedCheck = booleanToBool(skipLockedCheck, context);

    let granularResult: Vec<DispatchError> | undefined;
    let nftResult: Vec<DispatchError> | undefined;
    let isNftSenderFrozen = false;
    let complianceResult: Result<ComplianceReport, DispatchError>;
    let transferRestrictionsReport: Result<Vec<TransferCondition>, DispatchError>;

    const [fromDid, toDid] = await Promise.all([
      getAssetHolderDid(from, context),
      getAssetHolderDid(to, context),
    ]);

    if (!fromDid) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'No DID associated with `from` account holder',
      });
    }

    if (!toDid) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'No DID associated with `to` account holder',
      });
    }

    const rawFromDid = stringToIdentityId(fromDid, context);
    const rawToDid = stringToIdentityId(toDid, context);

    if ('amount' in args) {
      amount = args.amount;
      ({ isDivisible } = await parent.details());
      const rawAmount = bigNumberToBalance(amount, context, isDivisible);
      [granularResult, complianceResult, transferRestrictionsReport] = await Promise.all([
        assetApi.transferReport<Vec<DispatchError>>(
          rawFromAccountHolder,
          rawToAccountHolder,
          rawAssetId,
          rawAmount,
          rawSkipLockedCheck
        ),
        complianceApi.complianceReport<Result<ComplianceReport, DispatchError>>(
          rawAssetId,
          rawFromDid,
          rawToDid
        ),
        statisticsApi.transferRestrictionsReport<Result<Vec<TransferCondition>, DispatchError>>(
          rawAssetId,
          rawFromDid,
          rawToDid,
          rawAmount
        ),
      ]);
    } else {
      const rawNfts = nftToMeshNft(parent, args.nfts, context);
      const rawAmount = bigNumberToBalance(amount, context, isDivisible);
      [nftResult, complianceResult, transferRestrictionsReport, { isFrozen: isNftSenderFrozen }] =
        await Promise.all([
          nftApi.transferReport<Vec<DispatchError>>(
            rawFromAccountHolder,
            rawToAccountHolder,
            rawNfts,
            rawSkipLockedCheck
          ),
          complianceApi.complianceReport<Result<ComplianceReport, DispatchError>>(
            rawAssetId,
            rawFromDid,
            rawToDid
          ),
          statisticsApi.transferRestrictionsReport<Result<Vec<TransferCondition>, DispatchError>>(
            rawAssetId,
            rawFromDid,
            rawToDid,
            rawAmount
          ),
          getHolderFreezeStatus(from, parent, context),
        ]);
    }

    const breakdown = transferReportToTransferBreakdown(
      granularResult,
      nftResult,
      complianceResult,
      transferRestrictionsReport,
      context
    );

    return isNftSenderFrozen ? withFrozenSender(breakdown) : breakdown;
  }
}

/**
 * Handles all Asset Settlements related functionality
 */
export class FungibleSettlements extends BaseSettlements<FungibleAsset> {
  /**
   * Check whether it is possible to create a settlement instruction to transfer a certain amount of this asset between two Asset Holders. Returns a breakdown of
   *   the transaction containing general errors (such as insufficient balance or invalid receiver), any broken transfer restrictions, and any compliance
   *   failures
   *
   * @note this takes locked tokens into account. For example, if portfolio A has 1000 tokens and this function is called to check if 700 of them can be
   *   transferred to portfolio B (assuming everything else checks out) the result will be success. If an instruction is created and authorized to transfer those 700 tokens,
   *   they would become locked. From that point, further calls to this function would return failed results because of the funds being locked, even though they haven't been
   *   transferred yet. Pass `skipLockedCheck` to leave locks out
   * @note tokens that are locked and tokens the sender does not have are both reported as `InsufficientBalance`. If the error is gone with
   *   `skipLockedCheck`, the sender has the tokens and they are locked. On Polymesh 8.1.1 it is also gone if an Asset agent has frozen them
   *
   * @param args.from - sender (Portfolio or Account) (optional, defaults to the signing Identity's Default Portfolio)
   * @param args.to - receiver (Portfolio or Account)
   * @param args.amount - amount of tokens to transfer
   * @param args.skipLockedCheck - (optional) count locked tokens as available, for a transfer they are locked for, such as the leg of an
   *   Instruction the sender has affirmed. Tokens that an Asset agent has frozen still don't count, from Polymesh 8.1.2.
   *   Defaults to `false`
   *
   */
  public canTransfer(args: {
    from?: AssetHolderLike;
    to: AssetHolderLike;
    amount: BigNumber;
    skipLockedCheck?: boolean;
  }): Promise<TransferBreakdown> {
    return this.canTransferBase(args);
  }
}

/**
 * Handles all Asset Settlements related functionality
 */
export class NonFungibleSettlements extends BaseSettlements<NftCollection> {
  /**
   * Check whether it is possible to create a settlement instruction to transfer an NFT between two Asset Holders. Returns a breakdown of
   *   the transaction containing general errors (such as insufficient balance or invalid receiver), any broken transfer restrictions, and any compliance
   *   failures
   *
   * @note this takes locked tokens into account. For example, if portfolio A has NFTs 1, 2 and 3 of a collection and this function is called to check if 1 of them can be
   *   transferred to portfolio B (assuming everything else checks out) the result will be success. If an instruction is created and authorized to transfer that token,
   *   they would become locked. From that point, further calls to this function would return failed results because of the funds being locked, even though it hasn't been
   *   transferred yet. Pass `skipLockedCheck` to leave locks out
   * @note an NFT that is locked and one the sender does not have are both reported as `InsufficientPortfolioBalance`. If the error is gone with
   *   `skipLockedCheck`, the sender has the NFT and it is locked
   *
   * @param args.from - sender (Portfolio or Account) (optional, defaults to the signing Identity's Default Portfolio)
   * @param args.to - receiver (Portfolio or Account)
   * @param args.nfts - the NFTs to transfer
   * @param args.skipLockedCheck - (optional) count locked NFTs as available, for a transfer they are locked for, such as the leg of an
   *   Instruction the sender has affirmed. NFTs that an Asset agent has frozen are still reported, as `NftFrozen`. Defaults to `false`
   *
   */
  public canTransfer(args: {
    from?: AssetHolderLike;
    to: AssetHolderLike;
    nfts: (BigNumber | Nft)[];
    skipLockedCheck?: boolean;
  }): Promise<TransferBreakdown> {
    return this.canTransferBase(args);
  }
}
