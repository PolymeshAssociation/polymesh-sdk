import { bool, Bytes, Option, Text, u8, U8aFixed, u16, u32, u64, u128, Vec } from '@polkadot/types';
import {
  AccountId,
  Balance,
  BlockHash,
  ExtrinsicStatus,
  Hash,
  Perbill,
  Permill,
  RewardDestination,
} from '@polkadot/types/interfaces';
import { AccountId32, H512 } from '@polkadot/types/interfaces/runtime';
import { DispatchError } from '@polkadot/types/interfaces/system';
import {
  PalletCorporateActionsBallotBallotMeta,
  PalletCorporateActionsBallotBallotTimeRange,
  PalletCorporateActionsBallotBallotVote,
  PalletCorporateActionsBallotMotion,
  PalletCorporateActionsCaId,
  PalletCorporateActionsCaKind,
  PalletCorporateActionsCorporateAction,
  PalletCorporateActionsDistribution,
  PalletCorporateActionsInitiateCorporateActionArgs,
  PalletCorporateActionsRecordDateSpec,
  PalletCorporateActionsTargetIdentities,
  PalletIdentityClaim1stKey,
  PalletIdentityClaim2ndKey,
  PalletStakingActiveEraInfo,
  PalletStakingNominations,
  PalletStakingStakingLedger,
  PalletStakingValidatorPrefs,
  PalletStoFundingMethod,
  PalletStoFundraiser,
  PalletStoFundraiserTier,
  PalletStoPriceTier,
  PolymeshPrimitivesAgentAgentGroup,
  PolymeshPrimitivesAssetAssetHolder,
  PolymeshPrimitivesAssetAssetHolderKind,
  PolymeshPrimitivesAssetAssetId,
  PolymeshPrimitivesAssetAssetType,
  PolymeshPrimitivesAssetIdentifier,
  PolymeshPrimitivesAssetMetadataAssetMetadataKey,
  PolymeshPrimitivesAssetMetadataAssetMetadataSpec,
  PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail,
  PolymeshPrimitivesAssetNonFungibleType,
  PolymeshPrimitivesAuthorizationAuthorizationData,
  PolymeshPrimitivesCddId,
  PolymeshPrimitivesCheckpointScheduleCheckpoints,
  PolymeshPrimitivesComplianceManagerComplianceRequirement,
  PolymeshPrimitivesCondition,
  PolymeshPrimitivesConditionConditionType,
  PolymeshPrimitivesConditionTargetIdentity,
  PolymeshPrimitivesConditionTrustedIssuer,
  PolymeshPrimitivesDocument,
  PolymeshPrimitivesDocumentHash,
  PolymeshPrimitivesIdentityClaim,
  PolymeshPrimitivesIdentityClaimClaim,
  PolymeshPrimitivesIdentityClaimClaimType,
  PolymeshPrimitivesIdentityClaimScope,
  PolymeshPrimitivesIdentityId,
  PolymeshPrimitivesIdentityIdPortfolioId,
  PolymeshPrimitivesIdentitySecondaryKeyWithAuth,
  PolymeshPrimitivesJurisdictionCountryCode,
  PolymeshPrimitivesMemo,
  PolymeshPrimitivesMultisigProposalState,
  PolymeshPrimitivesNftNftMetadataAttribute,
  PolymeshPrimitivesNftNftOwnerStatus,
  PolymeshPrimitivesNftNfTs,
  PolymeshPrimitivesPortfolioFund,
  PolymeshPrimitivesPortfolioFundDescription,
  PolymeshPrimitivesPosRatio,
  PolymeshPrimitivesProtocolFeeProtocolOp,
  PolymeshPrimitivesSecondaryKey,
  PolymeshPrimitivesSecondaryKeyExtrinsicPermissions,
  PolymeshPrimitivesSecondaryKeyPermissions,
  PolymeshPrimitivesSecondaryKeySignatory,
  PolymeshPrimitivesSettlementAffirmationRequirement,
  PolymeshPrimitivesSettlementAffirmationStatus,
  PolymeshPrimitivesSettlementAssetCount,
  PolymeshPrimitivesSettlementInstructionStatus,
  PolymeshPrimitivesSettlementLeg,
  PolymeshPrimitivesSettlementLegStatus,
  PolymeshPrimitivesSettlementMediatorAffirmationStatus,
  PolymeshPrimitivesSettlementReceiptDetails,
  PolymeshPrimitivesSettlementReceiptMetadata,
  PolymeshPrimitivesSettlementSettlementType,
  PolymeshPrimitivesSettlementVenueType,
  PolymeshPrimitivesStatisticsStat1stKey,
  PolymeshPrimitivesStatisticsStat2ndKey,
  PolymeshPrimitivesStatisticsStatClaim,
  PolymeshPrimitivesStatisticsStatOpType,
  PolymeshPrimitivesStatisticsStatType,
  PolymeshPrimitivesStatisticsStatUpdate,
  PolymeshPrimitivesStoFundraiserReceiptDetails,
  PolymeshPrimitivesTicker,
  PolymeshPrimitivesTransferComplianceAssetTransferCompliance,
  PolymeshPrimitivesTransferComplianceTransferCondition,
  PolymeshPrimitivesTransferComplianceTransferConditionExemptKey,
  SpRuntimeMultiSignature,
} from '@polkadot/types/lookup';
import type { IsError } from '@polkadot/types/metadata/decorate/types';
import { ITuple } from '@polkadot/types/types';
import { BTreeSet, Result } from '@polkadot/types-codec';
import {
  hexHasPrefix,
  hexToString,
  hexToU8a,
  isHex,
  stringLowerFirst,
  stringToU8a,
  stringUpperFirst,
  u8aConcat,
  u8aFixLength,
  u8aToHex,
  u8aToString,
} from '@polkadot/util';
import { blake2AsHex, blake2AsU8a, decodeAddress, encodeAddress } from '@polkadot/util-crypto';
import {
  AuthorizationType as MeshAuthorizationType,
  ComplianceReport,
  PolymeshMoment as Moment,
  RequirementReport,
  TransferCondition,
} from '@polymeshassociation/polymesh-types/polkadot/polymesh';
import BigNumber from 'bignumber.js';
import { computeWithoutCheck } from 'iso-7064';
import { camelCase, forEach, groupBy, map, range, rangeRight, snakeCase, uniqWith } from 'lodash';

import {
  BallotMeta,
  BallotMotion,
  CorporateBallotDetails,
  CorporateBallotStatus,
} from '~/api/entities/CorporateBallot/types';
import { assertCaTaxWithholdingsValid, UnreachableCaseError } from '~/api/procedures/utils';
import {
  Account,
  BaseAsset,
  Checkpoint,
  CheckpointSchedule,
  Context,
  CustomPermissionGroup,
  DefaultPortfolio,
  FungibleAsset,
  Identity,
  KnownPermissionGroup,
  MultiSig,
  Nft,
  NftCollection,
  NumberedPortfolio,
  PolymeshError,
  Portfolio,
  Subsidy,
  Venue,
} from '~/internal';
import {
  AffirmStatusEnum,
  Asset as MiddlewareAsset,
  AssetAllowance as MiddlewareAssetAllowance,
  AssetTransaction as MiddlewareAssetTransaction,
  AuthTypeEnum,
  CallIdEnum,
  Claim as MiddlewareClaim,
  ClaimTypeEnum,
  CorporateAction as MiddlewareCorporateAction,
  CorporateBallot as MiddlewareCorporateBallot,
  CustomClaimType as MiddlewareCustomClaimType,
  DistributionPayment as MiddlewareDistributionPayment,
  Era as MiddlewareEra,
  Event as MiddlewareEvent,
  HolderKind,
  Holding,
  Instruction as MiddlewareInstruction,
  InstructionAffirmation as MiddlewareInstructionAffirmation,
  InstructionEvent as MiddlewareInstructionEvent,
  InstructionStatusEnum,
  InstructionTypeEnum,
  Leg as MiddlewareLeg,
  LegTypeEnum,
  ModuleIdEnum,
  MultiSig as MiddlewareMultiSig,
  MultiSigProposalVote as MiddlewareMultiSigProposalVote,
  MultiSigSignerStatusEnum,
  Portfolio as MiddlewarePortfolio,
  SignerTypeEnum,
  Slash as MiddlewareSlash,
  StakingEvent as MiddlewareStakingEvent,
  Subsidy as MiddlewareSubsidy,
  ValidatorEra as MiddlewareValidatorEra,
  Venue as MiddlewareVenue,
} from '~/middleware/types';
import {
  ClaimScopeTypeEnum,
  MiddlewareScope,
  MultiSigProposalStatusEnum,
} from '~/middleware/typesV1';
import {
  AccountWithSignature,
  ActiveEraInfo,
  ActiveTransferRestrictions,
  AddBalanceStatInput,
  AddBalanceStatParams,
  AddClaimBalanceStatParams,
  AddClaimCountStatParams,
  AddCountStatInput,
  AddCountStatParams,
  AffirmationStatus,
  AssetDocument,
  AssetDocumentWithId,
  AssetHolder,
  AssetHolderId,
  AssetHolderLike,
  AssetHolding,
  AssetStat,
  AssetSummary,
  Authorization,
  AuthorizationType,
  BaseHistoricAssetTransaction,
  Claim,
  ClaimBalanceStatInput,
  ClaimCountRestrictionValue,
  ClaimCountStatInput,
  ClaimData,
  ClaimPercentageRestrictionValue,
  ClaimType,
  Compliance,
  Condition,
  ConditionCompliance,
  ConditionTarget,
  ConditionType,
  CorporateActionKind,
  CorporateActionParams,
  CorporateActionTargets,
  CountryCode,
  CreateAssetParams,
  CreateNftCollectionParams,
  CustomClaimTypeWithDid,
  DistributionPayment,
  DividendDistributionParams,
  ErrorCode,
  EventIdentifier,
  ExternalAgentCondition,
  FungiblePortfolioMovement,
  HistoricHolderTransaction,
  HistoricInstruction,
  HistoricInstructionEvent,
  IdentityCondition,
  IdentityWithClaims,
  InputCondition,
  InputCorporateActionTargets,
  InputCorporateActionTaxWithholdings,
  InputRequirement,
  InputStatClaim,
  InputStatType,
  InputTrustedClaimIssuer,
  InstructionAffirmation,
  InstructionEndCondition,
  InstructionExecutionError,
  InstructionFailureReason,
  InstructionStatus,
  InstructionType,
  KnownAssetType,
  KnownNftType,
  Leg,
  LegStatus,
  LegStatusType,
  MediatorAffirmation,
  MetadataKeyId,
  MetadataLockStatus,
  MetadataSpec,
  MetadataType,
  MetadataValue,
  MetadataValueDetails,
  ModuleName,
  MultiClaimCondition,
  MultiSigProposalVote,
  MultiSigSummary,
  NftMetadataInput,
  NftOwnerStatus,
  NonFungiblePortfolioMovement,
  OffChainAffirmationReceipt,
  OffChainFundingReceipt,
  OfferingBalanceStatus,
  OfferingDetails,
  OfferingSaleStatus,
  OfferingTier,
  OfferingTimingStatus,
  PermissionedAccount,
  PermissionGroupType,
  Permissions,
  PermissionsLike,
  PermissionType,
  PortfolioId,
  PortfolioLike,
  PortfolioSummary,
  ProposalStatus,
  ReceivedApproval,
  ReceivedApprovalType,
  ReceivedDistributionPayment,
  ReceiverAffirmationRequirement,
  Requirement,
  RequirementCompliance,
  Scope,
  ScopeType,
  SectionPermissions,
  SecurityIdentifier,
  SecurityIdentifierType,
  Signer,
  SignerKeyRingType,
  SignerType,
  SignerValue,
  SingleClaimCondition,
  StakingCommission,
  StakingEraSummary,
  StakingLedger,
  StakingNomination,
  StakingPayee,
  StakingReward,
  StakingSlash,
  StakingUnlockingEntry,
  StatClaimIssuer,
  StatClaimType,
  StatType,
  SubsidySummary,
  TargetTreatment,
  Tier,
  TransactionPermissions,
  TransferBreakdown,
  TransferError,
  TransferExemptKey,
  TransferRestriction,
  TransferRestrictionResult,
  TransferRestrictionType,
  TrustedClaimIssuer,
  TrustedFor,
  TX_GROUP_TO_TAGS_MAP,
  TxGroup,
  TxTag,
  TxTags,
  UNGROUPED_PERMISSIONABLE_TX_TAGS,
  ValidatorEraSummary,
  VenueSummary,
  VenueType,
} from '~/types';
import {
  CorporateActionIdentifier,
  CustomTypeData,
  ExemptKey,
  ExtrinsicGroup,
  ExtrinsicIdentifier,
  InstructionStatus as InternalInstructionStatus,
  InternalAssetType,
  InternalNftType,
  MeshTickerOrAssetId,
  MiddlewarePermissions,
  PalletPermissions,
  PermissionGroupIdentifier,
  PermissionsEnum,
  PolymeshTx,
  StatClaimInputType,
} from '~/types/internal';
import { tuple } from '~/types/utils';
import { hexToUuid } from '~/utils';
import {
  IGNORE_CHECKSUM,
  MAX_BALANCE,
  MAX_DECIMALS,
  MAX_MEMO_LENGTH,
  MAX_MODULE_LENGTH,
  MAX_OFF_CHAIN_METADATA_LENGTH,
  MAX_TICKER_LENGTH,
  MODULE_NAMES,
  TX_TAG_VALUES,
  UNLIMITED_ALLOWANCE,
} from '~/utils/constants';
import {
  allInOrder,
  asAccount,
  asAssetId,
  asBaseAsset,
  asDid,
  asIdentity,
  asNftId,
  assertAddressValid,
  assertIsInteger,
  assertIsPositive,
  assertMetaLength,
  assertTickerValid,
  conditionsAreEqualExceptTarget,
  countryCodeToMeshCountryCode,
  createClaim,
  getAssetIdAndTicker,
  getAssetIdForMiddleware,
  getAssetIdFromMiddleware,
  isMiddlewareV6Extrinsic,
  isModuleOrTagMatch,
  meshCountryCodeToCountryCode,
  optionize,
  padString,
  removePadding,
  requestMulti,
} from '~/utils/internal';
import { isSnakeCase, startsWithCapital, uuidToHex } from '~/utils/strings';
import {
  isIdentityCondition,
  isMultiClaimCondition,
  isSingleClaimCondition,
} from '~/utils/typeguards';

export * from '~/generated/utils';

/**
 * Generate an Asset's DID from a ticker
 */
export function tickerToDid(ticker: string): string {
  return blake2AsHex(
    u8aConcat(stringToU8a('SECURITY_TOKEN:'), u8aFixLength(stringToU8a(ticker), 96, true))
  );
}

/**
 * @hidden
 */
export function booleanToBool(value: boolean, context: Context): bool {
  return context.createType('bool', value);
}

/**
 * @hidden
 */
export function boolToBoolean(value: bool): boolean {
  return value.isTrue;
}

/**
 * @hidden
 */
export function stringToBytes(bytes: string, context: Context): Bytes {
  return context.createType('Bytes', bytes);
}

/**
 * @hidden
 */
export function bytesToString(bytes: Bytes): string {
  return u8aToString(bytes);
}

/**
 * @hidden
 */
export function stringToTicker(ticker: string, context: Context): PolymeshPrimitivesTicker {
  assertTickerValid(ticker);

  return context.createType('PolymeshPrimitivesTicker', padString(ticker, MAX_TICKER_LENGTH));
}

/**
 * @hidden
 */
export function stringToAssetId(assetId: string, context: Context): PolymeshPrimitivesAssetAssetId {
  return context.createType('PolymeshPrimitivesAssetAssetId', uuidToHex(assetId));
}

/**
 * @hidden
 */
export function tickerToString(ticker: PolymeshPrimitivesTicker): string {
  return removePadding(u8aToString(ticker));
}

/**
 * @hidden
 */
export function assetIdToString(assetId: PolymeshPrimitivesAssetAssetId): string {
  return hexToUuid(assetId.toString());
}

/**
 * @hidden
 */
export function assetToMeshAssetId(
  { id }: BaseAsset,
  context: Context
): PolymeshPrimitivesAssetAssetId {
  return stringToAssetId(id, context);
}

/**
 * @hidden
 */
export function stringToU8aFixed(value: string, context: Context): U8aFixed {
  return context.createType('U8aFixed', value);
}

/**
 * @hidden
 */
export function stringToH512(value: string, context: Context): H512 {
  return context.createType('H512', value);
}

/**
 * @hidden
 */
export function dateToMoment(date: Date, context: Context): Moment {
  return context.createType('u64', date.getTime());
}

/**
 * @hidden
 */
export function momentToDate(moment: Moment): Date {
  return new Date(moment.toNumber());
}

/**
 * @hidden
 */
export function stringToAccountId(accountId: string, context: Context): AccountId {
  assertAddressValid(accountId, context.ss58Format);

  return context.createType('AccountId', accountId);
}

/**
 * @hidden
 */
export function accountIdToString(accountId: AccountId): string {
  return accountId.toString();
}

/**
 * @hidden
 */
export function hashToString(hash: Hash): string {
  return hash.toString();
}

/**
 * @hidden
 */
export function stringToHash(hash: string, context: Context): Hash {
  return context.createType('Hash', hash);
}

/**
 * @hidden
 */
export function stringToBlockHash(blockHash: string, context: Context): BlockHash {
  return context.createType('BlockHash', blockHash);
}

/**
 * @hidden
 */
export function stringToIdentityId(
  identityId: string,
  context: Context
): PolymeshPrimitivesIdentityId {
  return context.createType('PolymeshPrimitivesIdentityId', identityId);
}

/**
 * @hidden
 */
export function identityIdToString(identityId: PolymeshPrimitivesIdentityId): string {
  return identityId.toString();
}

/**
 * @hidden
 */
export function signerValueToSignatory(
  signer: SignerValue,
  context: Context
): PolymeshPrimitivesSecondaryKeySignatory {
  return context.createType('PolymeshPrimitivesSecondaryKeySignatory', {
    [signer.type]: signer.value,
  });
}

/**
 * @hidden
 */
function createSignerValue(type: SignerType, value: string): SignerValue {
  return {
    type,
    value,
  };
}

/**
 * @hidden
 */
export function signatoryToSignerValue(
  signatory: PolymeshPrimitivesSecondaryKeySignatory
): SignerValue {
  if (signatory.isAccount) {
    return createSignerValue(SignerType.Account, accountIdToString(signatory.asAccount));
  }

  return createSignerValue(SignerType.Identity, identityIdToString(signatory.asIdentity));
}

/**
 * @hidden
 */
export function signerToSignerValue(signer: Signer): SignerValue {
  if (signer instanceof Account) {
    return createSignerValue(SignerType.Account, signer.address);
  }

  return createSignerValue(SignerType.Identity, signer.did);
}

/**
 * @hidden
 */
export function signerValueToSigner(signerValue: SignerValue, context: Context): Signer {
  const { type, value } = signerValue;

  if (type === SignerType.Account) {
    return new Account({ address: value }, context);
  }

  return new Identity({ did: value }, context);
}

/**
 * @hidden
 */
export function signerToSignatory(
  signer: Signer,
  context: Context
): PolymeshPrimitivesSecondaryKeySignatory {
  return signerValueToSignatory(signerToSignerValue(signer), context);
}

/**
 * @hidden
 */
export function signerToString(signer: string | Signer): string {
  if (typeof signer === 'string') {
    return signer;
  }

  return signerToSignerValue(signer).value;
}

/**
 * @hidden
 */
export function u64ToBigNumber(value: u64): BigNumber {
  return new BigNumber(value.toString());
}

/**
 * @hidden
 */
export function u128ToBigNumber(value: u128): BigNumber {
  return new BigNumber(value.toString());
}

/**
 * @hidden
 *
 * Converts a u128 value to BigNumber with proper balance/count formatting
 * Balance and ScopedBalance types are shifted by -6 decimal places
 * Count and ScopedCount types are kept as whole numbers
 */
export function u128ToStatValue(value: u128, statType: StatType): BigNumber {
  const rawValue = u128ToBigNumber(value);
  return statType === StatType.Count || statType === StatType.ScopedCount
    ? rawValue
    : rawValue.shiftedBy(-6);
}

/**
 * @hidden
 */
export function bigNumberToU16(value: BigNumber, context: Context): u16 {
  assertIsInteger(value);
  assertIsPositive(value);
  return context.createType('u16', value.toString());
}

/**
 * @hidden
 */
export function bigNumberToU64(value: BigNumber, context: Context): u64 {
  assertIsInteger(value);
  assertIsPositive(value);
  return context.createType('u64', value.toString());
}
/**
 * @hidden
 */
export function bigNumberToU128(value: BigNumber, context: Context): u128 {
  assertIsInteger(value);
  assertIsPositive(value);
  /*
   * `toString` switches to exponential notation from 1e21, which the codec rejects. A `u128` holds
   *   values far above that, so the digits have to be spelled out
   */
  return context.createType('u128', value.toFixed());
}

/**
 * @hidden
 */
export function percentageToPermill(value: BigNumber, context: Context): Permill {
  assertIsPositive(value);

  if (value.gt(100)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: "Percentage shouldn't exceed 100",
    });
  }

  return context.createType('Permill', value.shiftedBy(4).toString()); // (value : 100) * 10^6
}

/**
 * @hidden
 *
 * @note returns a percentage value ([0, 100])
 */
export function permillToBigNumber(value: Permill): BigNumber {
  return new BigNumber(value.toString()).shiftedBy(-4); // (value : 10^6) * 100
}

/**
 * @hidden
 *
 * @note returns a percentage value ([0, 100])
 */
export function perbillToBigNumber(value: Perbill): BigNumber {
  return new BigNumber(value.toString()).shiftedBy(-7); // (value : 10^9) * 100
}

/**
 *  @hidden
 */
export function meshClaimToInputStatClaim(
  claim: PolymeshPrimitivesStatisticsStatClaim
): InputStatClaim {
  if (claim.isAccredited) {
    return {
      type: ClaimType.Accredited,
      accredited: boolToBoolean(claim.asAccredited),
    };
  } else if (claim.isAffiliate) {
    return {
      type: ClaimType.Affiliate,
      affiliate: boolToBoolean(claim.asAffiliate),
    };
  } else {
    return {
      type: ClaimType.Jurisdiction,
      countryCode: claim.asJurisdiction.isSome
        ? meshCountryCodeToCountryCode(claim.asJurisdiction.unwrap())
        : undefined,
    };
  }
}

/**
 * @hidden
 */
export function claimCountToClaimCountRestrictionValue(
  value: ITuple<
    [PolymeshPrimitivesStatisticsStatClaim, PolymeshPrimitivesIdentityId, u64, Option<u64>]
  >,
  context: Context
): ClaimCountRestrictionValue {
  const [claim, issuer, min, max] = value;
  return {
    claim: meshClaimToInputStatClaim(claim),
    issuer: new Identity({ did: identityIdToString(issuer) }, context),
    min: u64ToBigNumber(min),
    max: max.isSome ? u64ToBigNumber(max.unwrap()) : undefined,
  };
}

/**
 * @hidden
 */
export function claimPercentageToClaimPercentageRestrictionValue(
  value: ITuple<
    [PolymeshPrimitivesStatisticsStatClaim, PolymeshPrimitivesIdentityId, Permill, Permill]
  >,
  context: Context
): ClaimPercentageRestrictionValue {
  const [claim, issuer, min, max] = value;
  return {
    claim: meshClaimToInputStatClaim(claim),
    issuer: new Identity({ did: identityIdToString(issuer) }, context),
    min: permillToBigNumber(min),
    max: permillToBigNumber(max),
  };
}

/**
 * @hidden
 */
export function meshPortfolioIdToPortfolio(
  portfolioId: PolymeshPrimitivesIdentityIdPortfolioId,
  context: Context
): DefaultPortfolio | NumberedPortfolio {
  const { did, kind } = portfolioId;
  const identityId = identityIdToString(did);

  if (kind.isDefault) {
    return new DefaultPortfolio({ did: identityId }, context);
  }
  return new NumberedPortfolio({ did: identityId, id: u64ToBigNumber(kind.asUser) }, context);
}

/**
 * @hidden
 */
export function meshAssetHolderToAssetHolder(
  rawAccountHolder: PolymeshPrimitivesAssetAssetHolder,
  context: Context
): Account | DefaultPortfolio | NumberedPortfolio {
  if (rawAccountHolder.isPortfolio) {
    return meshPortfolioIdToPortfolio(rawAccountHolder.asPortfolio, context);
  }
  return new Account({ address: rawAccountHolder.asAccount.toString() }, context);
}

/**
 * @hidden
 */
export function portfolioToPortfolioId(
  portfolio: DefaultPortfolio | NumberedPortfolio
): PortfolioId {
  const {
    owner: { did },
  } = portfolio;

  if (portfolio instanceof DefaultPortfolio) {
    return { did };
  } else {
    const { id: number } = portfolio;

    return { did, number };
  }
}

/**
 * @hidden
 */
export function portfolioLikeToPortfolioId(value: PortfolioLike): PortfolioId {
  let did: string;
  let number: BigNumber | undefined;

  if (typeof value === 'string') {
    did = value;
  } else if (value instanceof Identity) {
    ({ did } = value);
  } else if (value instanceof Portfolio) {
    ({ did, number } = portfolioToPortfolioId(value));
  } else {
    const { identity: valueIdentity } = value;
    ({ id: number } = value);

    did = asDid(valueIdentity);
  }

  return { did, number: number?.gt(0) ? number : undefined };
}

/**
 * @hidden
 */
export function assetHolderLikeToAssetHolderId(value: AssetHolderLike): AssetHolderId {
  if (typeof value === 'string') {
    if (hexHasPrefix(value)) {
      return portfolioLikeToPortfolioId(value);
    }
    return value;
  }

  if (value instanceof Account) {
    return value.address;
  }

  return portfolioLikeToPortfolioId(value);
}

/**
 * @hidden
 */
export function portfolioIdToPortfolio(
  portfolioId: PortfolioId,
  context: Context
): DefaultPortfolio | NumberedPortfolio {
  const { did, number } = portfolioId;
  return number
    ? new NumberedPortfolio({ did, id: number }, context)
    : new DefaultPortfolio({ did }, context);
}

/**
 * @hidden
 */
export function portfolioLikeToPortfolio(
  value: PortfolioLike,
  context: Context
): DefaultPortfolio | NumberedPortfolio {
  return portfolioIdToPortfolio(portfolioLikeToPortfolioId(value), context);
}

/**
 * @hidden
 */
export function assetHolderLikeToAssetHolder(
  value: AssetHolderLike,
  context: Context
): Account | DefaultPortfolio | NumberedPortfolio {
  if (typeof value === 'string' && !hexHasPrefix(value)) {
    return new Account({ address: value }, context);
  }

  if (value instanceof Account) {
    return value;
  }

  return portfolioLikeToPortfolio(value, context);
}

/**
 * @hidden
 */
export function portfolioIdToMeshPortfolioId(
  portfolioId: PortfolioId,
  context: Context
): PolymeshPrimitivesIdentityIdPortfolioId {
  const { did, number } = portfolioId;
  return context.createType('PolymeshPrimitivesIdentityIdPortfolioId', {
    did: stringToIdentityId(did, context),
    kind: number ? { User: bigNumberToU64(number, context) } : 'Default',
  });
}

/**
 * @hidden
 */
export function assetHolderIdToMeshAssetHolder(
  assetHolderId: AssetHolderId,
  context: Context
): PolymeshPrimitivesAssetAssetHolder {
  if (typeof assetHolderId === 'string') {
    if (hexHasPrefix(assetHolderId)) {
      return context.createType<PolymeshPrimitivesAssetAssetHolder>(
        'PolymeshPrimitivesAssetAssetHolder',
        {
          Portfolio: portfolioIdToMeshPortfolioId({ did: assetHolderId }, context),
        }
      );
    }
    return context.createType<PolymeshPrimitivesAssetAssetHolder>(
      'PolymeshPrimitivesAssetAssetHolder',
      {
        Account: stringToAccountId(assetHolderId, context),
      }
    );
  }
  return context.createType<PolymeshPrimitivesAssetAssetHolder>(
    'PolymeshPrimitivesAssetAssetHolder',
    {
      Portfolio: portfolioIdToMeshPortfolioId(assetHolderId, context),
    }
  );
}
/**
 * @hidden
 */
export function assetHolderToAssetHolderKind(
  assetHolder: AssetHolder,
  context: Context
): PolymeshPrimitivesAssetAssetHolderKind {
  if (assetHolder instanceof Account) {
    return context.createType('PolymeshPrimitivesAssetAssetHolderKind', 'Account');
  }
  if (assetHolder instanceof DefaultPortfolio) {
    return context.createType('PolymeshPrimitivesAssetAssetHolderKind', 'DefaultPortfolio');
  }
  return context.createType('PolymeshPrimitivesAssetAssetHolderKind', {
    UserPortfolio: bigNumberToU64(assetHolder.id, context),
  });
}

/**
 * @hidden
 */
export function stringToText(text: string, context: Context): Text {
  return context.createType('Text', text);
}

/**
 * @hidden
 */
export function textToString(value: Text): string {
  return value.toString();
}

const permissionableTxTags = new Set<TxTag>([
  ...Object.values(TX_GROUP_TO_TAGS_MAP).flat(),
  ...UNGROUPED_PERMISSIONABLE_TX_TAGS,
]);

/**
 * Retrieve every Transaction Tag associated to a Transaction Group
 */
export function txGroupToTxTags(group: TxGroup): TxTag[] {
  return TX_GROUP_TO_TAGS_MAP[group];
}

/**
 * Whether the chain checks a key's transaction permissions before it runs a transaction. Allowing or
 *   excluding any other transaction in a key's permissions has no effect
 *
 * @note this is a list in the SDK, which describes the chain's spec version {@link TX_GROUPS_SPEC_VERSION}.
 *   It is `false` for a transaction that only a primary key or governance can run
 */
export function isPermissionable(tag: TxTag): boolean {
  return permissionableTxTags.has(tag);
}

/**
 * @hidden
 *
 * @note tags that don't belong to any group will be ignored.
 *   The same goes for tags that belong to a group that wasn't completed
 */
export function transactionPermissionsToTxGroups(
  permissions: TransactionPermissions | null
): TxGroup[] {
  if (!permissions) {
    return [];
  }

  const { values: transactionValues, type, exceptions = [] } = permissions;
  let includedTags: (TxTag | ModuleName)[];
  let excludedTags: (TxTag | ModuleName)[];
  if (type === PermissionType.Include) {
    includedTags = transactionValues;
    excludedTags = exceptions;
  } else {
    includedTags = exceptions;
    excludedTags = transactionValues;
  }

  return Object.values(TxGroup)
    .sort((a, b) => a.localeCompare(b))
    .filter(group => {
      const tagsInGroup = txGroupToTxTags(group);

      return tagsInGroup.every(tag => {
        const isExcluded = !!excludedTags.find(excluded => isModuleOrTagMatch(excluded, tag));

        if (isExcluded) {
          return false;
        }

        return !!includedTags.find(included => isModuleOrTagMatch(included, tag));
      });
    });
}

/**
 * @hidden
 */
function splitTag(tag: TxTag): { palletName: string; dispatchableName: string } {
  const [modName, txName] = tag.split('.');
  const palletName = stringUpperFirst(modName);
  const dispatchableName = snakeCase(txName);

  return { palletName, dispatchableName };
}

/**
 * @hidden
 *
 * Group transaction tags by pallet. A pallet named whole maps to `null`, and a pallet named by
 *   some of its transactions maps to their dispatchable names
 */
function initExtrinsicDict(txValues: (TxTag | ModuleName)[]): Record<string, string[] | null> {
  const extrinsicDict: Record<string, string[] | null> = {};

  [...new Set(txValues)]
    .sort((a, b) => a.localeCompare(b))
    .forEach(tag => {
      if (tag.includes('.')) {
        const { palletName, dispatchableName } = splitTag(tag as TxTag);
        let pallet = extrinsicDict[palletName];

        if (pallet === null) {
          throw new PolymeshError({
            code: ErrorCode.ValidationError,
            message:
              'Attempting to add permissions for specific transactions as well as the entire module',
            data: {
              module: palletName,
              transactions: [dispatchableName],
            },
          });
        } else pallet ??= extrinsicDict[palletName] = [];

        pallet.push(dispatchableName);
      } else {
        extrinsicDict[stringUpperFirst(tag)] = null;
      }
    });

  return extrinsicDict;
}

/**
 * @hidden
 *
 * Throw for transaction permissions that exclude transactions. The chain refuses `Except` extrinsic
 *   permissions, at the pallet and the extrinsic level, because a new extrinsic would silently widen
 *   them. Secondary keys have refused them since Polymesh 8.0, and agent groups and MultiSigs since 8.1.2
 */
function assertTransactionsNotExcluded({ type, exceptions = [] }: TransactionPermissions): void {
  if (type === PermissionType.Exclude || exceptions.length) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'Transaction permissions cannot exclude transactions. List the transactions to allow instead',
      data: { type, exceptions },
    });
  }
}

/**
 * @hidden
 */
function buildPalletPermissions(
  transactions: TransactionPermissions
): PermissionsEnum<PalletPermissions> {
  assertTransactionsNotExcluded(transactions);

  const extrinsicDict = initExtrinsicDict(transactions.values);

  const pallets: PalletPermissions = new Map();
  forEach(extrinsicDict, (tx, palletName) => {
    pallets.set(palletName, { extrinsics: tx === null ? 'Whole' : { These: tx } });
  });

  return { These: pallets };
}

/**
 * @hidden
 */
export function transactionPermissionsToExtrinsicPermissions(
  transactionPermissions: TransactionPermissions | null,
  context: Context
): PolymeshPrimitivesSecondaryKeyExtrinsicPermissions {
  return context.createType(
    'PolymeshPrimitivesSecondaryKeyExtrinsicPermissions',
    transactionPermissions ? buildPalletPermissions(transactionPermissions) : 'Whole'
  );
}

/**
 * @hidden
 */
export function permissionsToMeshPermissions(
  permissions: Permissions,
  context: Context
): PolymeshPrimitivesSecondaryKeyPermissions {
  const { assets, transactions, portfolios } = permissions;

  const extrinsic = transactionPermissionsToExtrinsicPermissions(transactions, context);

  let asset: PermissionsEnum<PolymeshPrimitivesTicker[]> = 'Whole';
  if (assets) {
    const { values: assetValues, type } = assets;
    assetValues.sort(({ id: assetIdA }, { id: assetIdB }) => assetIdA.localeCompare(assetIdB));
    const tickers = assetValues.map(assetValue => assetToMeshAssetId(assetValue, context));
    if (type === PermissionType.Include) {
      asset = {
        These: tickers,
      };
    } else {
      asset = {
        Except: tickers,
      };
    }
  }

  let portfolio: PermissionsEnum<PolymeshPrimitivesIdentityIdPortfolioId[]> = 'Whole';
  if (portfolios) {
    const { values: portfolioValues, type } = portfolios;
    const portfolioIds = portfolioValues.map(pValue =>
      portfolioIdToMeshPortfolioId(portfolioToPortfolioId(pValue), context)
    );

    if (type === PermissionType.Include) {
      portfolio = {
        These: portfolioIds,
      };
    } else {
      portfolio = {
        Except: portfolioIds,
      };
    }
  }

  const value = {
    asset,
    extrinsic,
    portfolio,
  };

  return context.createType('PolymeshPrimitivesSecondaryKeyPermissions', value);
}

const formatTxTag = (dispatchable: string, moduleName: string): TxTag => {
  return `${moduleName}.${camelCase(dispatchable)}` as TxTag;
};

const processDispatchName = (
  dispatch: BTreeSet<Text>
): {
  dispatchables: string[];
  unmatchedTags: string[];
} => {
  const allMethods = [...dispatch].map(name => textToString(name));

  return {
    dispatchables: allMethods.filter(name => isSnakeCase(name)),
    unmatchedTags: allMethods.filter(name => !isSnakeCase(name)),
  };
};

/**
 * @hidden
 */
export function extrinsicPermissionsToTransactionPermissions(
  permissions: PolymeshPrimitivesSecondaryKeyExtrinsicPermissions
): { permissions: TransactionPermissions | null; unmatched: string[] } {
  let extrinsicType: PermissionType;
  let pallets;
  if (permissions.isThese) {
    extrinsicType = PermissionType.Include;
    pallets = permissions.asThese;
  } else if (permissions.isExcept) {
    extrinsicType = PermissionType.Exclude;
    pallets = permissions.asExcept;
  }

  let txValues: (ModuleName | TxTag)[] = [];
  let exceptions: TxTag[] = [];
  const unmatched: string[] = [];

  if (pallets) {
    // Note if a pallet or extrinsic has incorrect casing it will get filtered here
    pallets.forEach(({ extrinsics: dispatchableNames }, palletName) => {
      const pallet = textToString(palletName);

      if (!startsWithCapital(pallet)) {
        unmatched.push(pallet);

        return; // skip incorrect cased pallets
      }
      const moduleName = stringLowerFirst(pallet);

      if (dispatchableNames.isExcept) {
        const { dispatchables, unmatchedTags } = processDispatchName(dispatchableNames.asExcept);

        if (unmatchedTags.length) {
          unmatched.push(`${pallet}.${unmatchedTags.join('.')}`);
        }

        exceptions = [...exceptions, ...dispatchables.map(name => formatTxTag(name, moduleName))];
        txValues = [...txValues, moduleName as ModuleName];
      } else if (dispatchableNames.isThese) {
        const { dispatchables, unmatchedTags } = processDispatchName(dispatchableNames.asThese);

        if (unmatchedTags.length) {
          unmatched.push(`${pallet}.${unmatchedTags.join('.')}`);
        }

        txValues = [...txValues, ...dispatchables.map(name => formatTxTag(name, moduleName))];
      } else {
        txValues = [...txValues, moduleName as ModuleName];
      }
    });

    const result = {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      type: extrinsicType!,
      values: txValues,
    };

    return { permissions: exceptions.length ? { ...result, exceptions } : result, unmatched };
  }

  return { permissions: null, unmatched };
}

/**
 * @hidden
 */
export function meshPermissionsToPermissions(
  permissions: PolymeshPrimitivesSecondaryKeyPermissions,
  context: Context
): Permissions {
  const { asset, extrinsic, portfolio } = permissions;

  let assets: SectionPermissions<FungibleAsset> | null = null;
  let transactions: TransactionPermissions | null = null;
  let portfolios: SectionPermissions<DefaultPortfolio | NumberedPortfolio> | null = null;

  let assetsType: PermissionType;
  let assetsPermissions;
  if (asset.isThese) {
    assetsType = PermissionType.Include;
    assetsPermissions = asset.asThese;
  } else if (asset.isExcept) {
    assetsType = PermissionType.Exclude;
    assetsPermissions = asset.asExcept;
  }

  if (assetsPermissions) {
    assets = {
      values: [...assetsPermissions].map(
        assetId => new FungibleAsset({ assetId: assetIdToString(assetId) }, context)
      ),
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      type: assetsType!,
    };
  }

  const { permissions: transactionPerms } = extrinsicPermissionsToTransactionPermissions(extrinsic);
  transactions = transactionPerms;

  let portfoliosType: PermissionType;
  let portfolioIds;

  if (portfolio.isThese) {
    portfoliosType = PermissionType.Include;
    portfolioIds = portfolio.asThese;
  } else if (portfolio.isExcept) {
    portfoliosType = PermissionType.Exclude;
    portfolioIds = portfolio.asExcept;
  }

  if (portfolioIds) {
    portfolios = {
      values: [...portfolioIds].map(portfolioId =>
        meshPortfolioIdToPortfolio(portfolioId, context)
      ),
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      type: portfoliosType!,
    };
  }

  return {
    assets,
    transactions,
    transactionGroups: transactions ? transactionPermissionsToTxGroups(transactions) : [],
    portfolios,
  };
}

/**
 * @hidden
 */
export async function meshPermissionsToPermissionsV2(
  account: Account | MultiSig,
  context: Context
): Promise<{ permissions: Permissions; unmatchedPermissions: string[] }> {
  const {
    polymeshApi: {
      query: {
        identity: { keyAssetPermissions, keyExtrinsicPermissions, keyPortfolioPermissions },
      },
    },
  } = context;
  const unmatchedPermissions: string[] = [];

  const rawAccountId = stringToAccountId(account.address, context);

  const multiResult = await requestMulti<
    [typeof keyAssetPermissions, typeof keyExtrinsicPermissions, typeof keyPortfolioPermissions]
  >(context, [
    [keyAssetPermissions, rawAccountId],
    [keyExtrinsicPermissions, rawAccountId],
    [keyPortfolioPermissions, rawAccountId],
  ]);

  const [asset, extrinsic, portfolio] = multiResult;

  let assets: SectionPermissions<FungibleAsset> | null = null;
  let transactions: TransactionPermissions | null = null;
  let portfolios: SectionPermissions<DefaultPortfolio | NumberedPortfolio> | null = null;

  let assetsType: PermissionType;
  let assetsPermissions;
  if (asset.isSome) {
    const rawAssetPermissions = asset.unwrap();
    if (rawAssetPermissions.isThese) {
      assetsType = PermissionType.Include;
      assetsPermissions = rawAssetPermissions.asThese;
    } else if (rawAssetPermissions.isExcept) {
      assetsType = PermissionType.Exclude;
      assetsPermissions = rawAssetPermissions.asExcept;
    }
  }

  if (assetsPermissions) {
    assets = {
      values: [...assetsPermissions].map(
        assetId => new FungibleAsset({ assetId: assetIdToString(assetId) }, context)
      ),
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      type: assetsType!,
    };
  }

  if (extrinsic.isSome) {
    const { permissions, unmatched } = extrinsicPermissionsToTransactionPermissions(
      extrinsic.unwrap()
    );

    transactions = permissions;

    if (unmatched.length) {
      unmatchedPermissions.push(...unmatched);
    }
  }

  let portfoliosType: PermissionType;
  let portfolioIds;
  if (portfolio.isSome) {
    const rawPortfolioPermissions = portfolio.unwrap();
    if (rawPortfolioPermissions.isThese) {
      portfoliosType = PermissionType.Include;
      portfolioIds = rawPortfolioPermissions.asThese;
    } else if (rawPortfolioPermissions.isExcept) {
      portfoliosType = PermissionType.Exclude;
      portfolioIds = rawPortfolioPermissions.asExcept;
    }
  }

  if (portfolioIds) {
    portfolios = {
      values: [...portfolioIds].map(portfolioId =>
        meshPortfolioIdToPortfolio(portfolioId, context)
      ),
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      type: portfoliosType!,
    };
  }

  // get transaction permissions values and check for undefined tx tags
  transactions?.values.forEach(value => {
    if (value.includes('.') && !TX_TAG_VALUES.includes(value)) {
      unmatchedPermissions.push(value);
    }

    if (!value.includes('.') && !MODULE_NAMES.includes(value)) {
      unmatchedPermissions.push(value);
    }
  });

  if (transactions?.exceptions) {
    transactions.exceptions.forEach(value => {
      if (!TX_TAG_VALUES.includes(value)) {
        unmatchedPermissions.push(value);
      }
    });
  }

  // Current permission conversion logic
  const permissions = {
    assets,
    transactions,
    transactionGroups: transactions ? transactionPermissionsToTxGroups(transactions) : [],
    portfolios,
  };

  return {
    permissions,
    unmatchedPermissions,
  };
}

/**
 * @hidden
 */
export function bigNumberToU32(value: BigNumber, context: Context): u32 {
  assertIsInteger(value);
  assertIsPositive(value);
  return context.createType('u32', value.toString());
}

/**
 * @hidden
 */
export function u32ToBigNumber(value: u32): BigNumber {
  return new BigNumber(value.toString());
}

/**
 * @hidden
 */
export function u16ToBigNumber(value: u16): BigNumber {
  return new BigNumber(value.toString());
}

/**
 * @hidden
 */
export function u8ToBigNumber(value: u8): BigNumber {
  return new BigNumber(value.toString());
}

/**
 * @hidden
 */
export function permissionGroupIdentifierToAgentGroup(
  permissionGroup: PermissionGroupIdentifier,
  context: Context
): PolymeshPrimitivesAgentAgentGroup {
  return context.createType(
    'PolymeshPrimitivesAgentAgentGroup',
    typeof permissionGroup !== 'object'
      ? permissionGroup
      : { Custom: bigNumberToU32(permissionGroup.custom, context) }
  );
}

/**
 * @hidden
 */
export function agentGroupToPermissionGroupIdentifier(
  agentGroup: PolymeshPrimitivesAgentAgentGroup
): PermissionGroupIdentifier {
  if (agentGroup.isFull) {
    return PermissionGroupType.Full;
  } else if (agentGroup.isExceptMeta) {
    return PermissionGroupType.ExceptMeta;
  } else if (agentGroup.isPolymeshV1CAA) {
    return PermissionGroupType.PolymeshV1Caa;
  } else if (agentGroup.isPolymeshV1PIA) {
    return PermissionGroupType.PolymeshV1Pia;
  } else {
    return { custom: u32ToBigNumber(agentGroup.asCustom) };
  }
}

/**
 * @hidden
 */
export function authorizationToAuthorizationData(
  auth: Authorization,
  context: Context
): PolymeshPrimitivesAuthorizationAuthorizationData {
  let value;

  const { type } = auth;

  if (type === AuthorizationType.AttestPrimaryKeyRotation) {
    value = stringToIdentityId(auth.value.did, context);
  } else if (type === AuthorizationType.RotatePrimaryKey) {
    value = null;
  } else if (type === AuthorizationType.JoinIdentity) {
    value = permissionsToMeshPermissions(auth.value, context);
  } else if (type === AuthorizationType.PortfolioCustody) {
    value = portfolioIdToMeshPortfolioId(portfolioToPortfolioId(auth.value), context);
  } else if (auth.type === AuthorizationType.TransferAssetOwnership) {
    value = stringToAssetId(auth.value, context);
  } else if (auth.type === AuthorizationType.TransferTicker) {
    value = stringToTicker(auth.value, context);
  } else if (type === AuthorizationType.RotatePrimaryKeyToSecondary) {
    value = permissionsToMeshPermissions(auth.value, context);
  } else if (type === AuthorizationType.BecomeAgent) {
    const assetId = assetToMeshAssetId(auth.value.asset, context);
    if (auth.value instanceof CustomPermissionGroup) {
      const { id } = auth.value;
      value = [assetId, permissionGroupIdentifierToAgentGroup({ custom: id }, context)];
    } else {
      const { type: groupType } = auth.value;
      value = [assetId, permissionGroupIdentifierToAgentGroup(groupType, context)];
    }
  } else {
    value = auth.value;
  }

  return context.createType('PolymeshPrimitivesAuthorizationAuthorizationData', {
    [type]: value,
  });
}

/**
 * @hidden
 */
export function authorizationTypeToMeshAuthorizationType(
  authorizationType: AuthorizationType,
  context: Context
): MeshAuthorizationType {
  return context.createType('AuthorizationType', authorizationType);
}

/**
 * @hidden
 */
export function authorizationTypeToMiddlewareAuthorizationType(
  authorizationType: AuthorizationType
): AuthTypeEnum {
  // the only type the middleware has under another name
  if (authorizationType === AuthorizationType.OldAddRelayerPayingKey) {
    return AuthTypeEnum.AddRelayerPayingKey;
  }

  // a caller without type checks can pass any string, and `undefined` would read as "every type"
  if (!(authorizationType in AuthTypeEnum)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Unknown Authorization type',
      data: { authorizationType },
    });
  }

  return AuthTypeEnum[authorizationType];
}

/**
 * @hidden
 */
export function bigNumberToBalance(value: BigNumber, context: Context, divisible = true): Balance {
  assertIsPositive(value);

  if (value.isGreaterThan(MAX_BALANCE)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The value exceeds the maximum possible balance',
      data: {
        currentValue: value,
        amountLimit: MAX_BALANCE,
      },
    });
  }

  if (divisible) {
    if ((value.decimalPlaces() ?? 0) > MAX_DECIMALS) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The value has more decimal places than allowed',
        data: {
          currentValue: value,
          decimalsLimit: MAX_DECIMALS,
        },
      });
    }
  } else if (value.decimalPlaces()) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The value has decimals but the Asset is indivisible',
    });
  }

  return context.createType('Balance', value.shiftedBy(6).toFixed());
}

/**
 * @hidden
 */
export function balanceToBigNumber(balance: Balance): BigNumber {
  return new BigNumber(balance.toString()).shiftedBy(-6);
}

/**
 * Assembles permissions group identifier + ticker into appropriate permission group based on group identifier
 */
function assemblePermissionGroup(
  permissionGroupIdentifier: PermissionGroupIdentifier,
  assetId: string,
  context: Context
): KnownPermissionGroup | CustomPermissionGroup {
  switch (permissionGroupIdentifier) {
    case PermissionGroupType.ExceptMeta:
    case PermissionGroupType.Full:
    case PermissionGroupType.PolymeshV1Caa:
    case PermissionGroupType.PolymeshV1Pia: {
      return new KnownPermissionGroup({ type: permissionGroupIdentifier, assetId }, context);
    }
    default: {
      const { custom: id } = permissionGroupIdentifier;
      return new CustomPermissionGroup({ id, assetId }, context);
    }
  }
}
/**
 * @hidden
 */
export function agentGroupToPermissionGroup(
  agentGroup: PolymeshPrimitivesAgentAgentGroup,
  assetId: string,
  context: Context
): KnownPermissionGroup | CustomPermissionGroup {
  const permissionGroupIdentifier = agentGroupToPermissionGroupIdentifier(agentGroup);
  return assemblePermissionGroup(permissionGroupIdentifier, assetId, context);
}

/**
 * @hidden
 */
export function authorizationDataToAuthorization(
  auth: PolymeshPrimitivesAuthorizationAuthorizationData,
  context: Context
): Authorization {
  if (auth.isAttestPrimaryKeyRotation) {
    return {
      type: AuthorizationType.AttestPrimaryKeyRotation,
      value: new Identity(
        {
          did: identityIdToString(auth.asAttestPrimaryKeyRotation),
        },
        context
      ),
    };
  }

  if (auth.isRotatePrimaryKey) {
    return {
      type: AuthorizationType.RotatePrimaryKey,
    };
  }

  if (auth.isTransferTicker) {
    return {
      type: AuthorizationType.TransferTicker,
      value: tickerToString(auth.asTransferTicker),
    };
  }

  if (auth.isAddMultiSigSigner) {
    return {
      type: AuthorizationType.AddMultiSigSigner,
      value: accountIdToString(auth.asAddMultiSigSigner),
    };
  }

  if (auth.isTransferAssetOwnership) {
    return {
      type: AuthorizationType.TransferAssetOwnership,
      value: assetIdToString(auth.asTransferAssetOwnership),
    };
  }

  if (auth.isPortfolioCustody) {
    return {
      type: AuthorizationType.PortfolioCustody,
      value: meshPortfolioIdToPortfolio(auth.asPortfolioCustody, context),
    };
  }

  if (auth.isJoinIdentity) {
    return {
      type: AuthorizationType.JoinIdentity,
      value: meshPermissionsToPermissions(auth.asJoinIdentity, context),
    };
  }

  if (auth.isOldAddRelayerPayingKey) {
    const [userKey, payingKey, polyxLimit] = auth.asOldAddRelayerPayingKey;

    const value = {
      beneficiary: new Account({ address: accountIdToString(userKey) }, context),
      subsidizer: new Account({ address: accountIdToString(payingKey) }, context),
      allowance: balanceToBigNumber(polyxLimit),
    };

    return {
      type: AuthorizationType.OldAddRelayerPayingKey,
      value,
    };
  }

  if (auth.isBecomeAgent) {
    const [assetId, agentGroup] = auth.asBecomeAgent;

    return {
      type: AuthorizationType.BecomeAgent,
      value: agentGroupToPermissionGroup(agentGroup, assetIdToString(assetId), context),
    };
  }

  if (auth.isRotatePrimaryKeyToSecondary) {
    return {
      type: AuthorizationType.RotatePrimaryKeyToSecondary,
      value: meshPermissionsToPermissions(auth.asRotatePrimaryKeyToSecondary, context),
    };
  }

  throw new PolymeshError({
    code: ErrorCode.UnexpectedError,
    message: 'Unsupported Authorization Type. Please contact the Polymesh team',
    data: {
      auth: JSON.stringify(auth, null, 2),
    },
  });
}

/**
 * @hidden
 */
function assertMemoValid(value: string): void {
  if (value.length > MAX_MEMO_LENGTH) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Max memo length exceeded',
      data: {
        maxLength: MAX_MEMO_LENGTH,
      },
    });
  }
}

/**
 * @hidden
 */
export function stringToMemo(value: string, context: Context): PolymeshPrimitivesMemo {
  assertMemoValid(value);

  return context.createType('PolymeshPrimitivesMemo', padString(value, MAX_MEMO_LENGTH));
}

/**
 * @hidden
 */
export function internalAssetTypeToAssetType(
  type: InternalAssetType,
  context: Context
): PolymeshPrimitivesAssetAssetType {
  return context.createType('PolymeshPrimitivesAssetAssetType', type);
}

/**
 * @hidden
 */
export function internalNftTypeToNftType(
  type: InternalNftType,
  context: Context
): PolymeshPrimitivesAssetNonFungibleType {
  return context.createType('PolymeshPrimitivesAssetNonFungibleType', type);
}

/**
 * @hidden
 */
export function getInternalNftType(
  customTypeData: CustomTypeData | null,
  nftType: CreateNftCollectionParams['nftType']
): InternalNftType {
  return customTypeData ? { Custom: customTypeData.rawId } : (nftType as KnownNftType);
}

/**
 * @hidden
 */
export function getInternalAssetType(
  customTypeData: CustomTypeData | null,
  assetType: CreateAssetParams['assetType']
): InternalAssetType {
  return customTypeData ? { Custom: customTypeData.rawId } : (assetType as KnownAssetType);
}

/**
 * @hidden
 */
export function assetTypeToKnownOrId(
  assetType: PolymeshPrimitivesAssetAssetType
):
  | { type: 'Fungible'; value: KnownAssetType | BigNumber }
  | { type: 'NonFungible'; value: KnownNftType | BigNumber } {
  if (assetType.isNonFungible) {
    const type = 'NonFungible';
    const rawNftType = assetType.asNonFungible;
    if (rawNftType.isDerivative) {
      return { type, value: KnownNftType.Derivative };
    } else if (rawNftType.isFixedIncome) {
      return { type, value: KnownNftType.FixedIncome };
    } else if (rawNftType.isInvoice) {
      return { type, value: KnownNftType.Invoice };
    }
    return { type, value: u32ToBigNumber(rawNftType.asCustom) };
  }
  const type = 'Fungible';
  if (assetType.isEquityCommon) {
    return { type, value: KnownAssetType.EquityCommon };
  }
  if (assetType.isEquityPreferred) {
    return { type, value: KnownAssetType.EquityPreferred };
  }
  if (assetType.isCommodity) {
    return { type, value: KnownAssetType.Commodity };
  }
  if (assetType.isFixedIncome) {
    return { type, value: KnownAssetType.FixedIncome };
  }
  if (assetType.isReit) {
    return { type, value: KnownAssetType.Reit };
  }
  if (assetType.isFund) {
    return { type, value: KnownAssetType.Fund };
  }
  if (assetType.isRevenueShareAgreement) {
    return { type, value: KnownAssetType.RevenueShareAgreement };
  }
  if (assetType.isStructuredProduct) {
    return { type, value: KnownAssetType.StructuredProduct };
  }
  if (assetType.isDerivative) {
    return { type, value: KnownAssetType.Derivative };
  }
  if (assetType.isStableCoin) {
    return { type, value: KnownAssetType.StableCoin };
  }

  return { type, value: u32ToBigNumber(assetType.asCustom) };
}

/**
 * @hidden
 */
export function posRatioToBigNumber(postRatio: PolymeshPrimitivesPosRatio): BigNumber {
  const [numerator, denominator] = postRatio.map(u32ToBigNumber);
  return numerator!.dividedBy(denominator!);
}

/**
 * @hidden
 */
export function nameToAssetName(value: string, context: Context): Bytes {
  const {
    polymeshApi: {
      consts: {
        asset: { assetNameMaxLength },
      },
    },
  } = context;

  const nameMaxLength = u32ToBigNumber(assetNameMaxLength);

  if (nameMaxLength.lt(value.length)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Asset name length exceeded',
      data: {
        maxLength: nameMaxLength,
      },
    });
  }
  return stringToBytes(value, context);
}

/**
 * @hidden
 */
export function fundingRoundToAssetFundingRound(value: string, context: Context): Bytes {
  const {
    polymeshApi: {
      consts: {
        asset: { fundingRoundNameMaxLength },
      },
    },
  } = context;

  const nameMaxLength = u32ToBigNumber(fundingRoundNameMaxLength);

  if (nameMaxLength.lt(value.length)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Asset funding round name length exceeded',
      data: {
        maxLength: nameMaxLength,
      },
    });
  }
  return stringToBytes(value, context);
}

/**
 * @hidden
 */
export function isIsinValid(isin: string): boolean {
  isin = isin.toUpperCase();

  if (!/^[0-9A-Z]{12}$/.test(isin)) {
    return false;
  }

  const v: number[] = [];

  rangeRight(11).forEach(i => {
    const c = parseInt(isin.charAt(i));
    if (isNaN(c)) {
      const letterCode = isin.charCodeAt(i) - 55;
      v.push(letterCode % 10);
      v.push(Math.floor(letterCode / 10));
    } else {
      v.push(Number(c));
    }
  });

  let sum = 0;

  range(v.length).forEach(i => {
    if (i % 2 === 0) {
      const d = v[i]! * 2;
      sum += Math.floor(d / 10);
      sum += d % 10;
    } else {
      sum += v[i]!;
    }
  });

  return (10 - (sum % 10)) % 10 === Number(isin[isin.length - 1]);
}

/**
 * @hidden
 */
function validateCusipChecksum(cusip: string): boolean {
  let sum = 0;

  // cSpell: disable-next-line
  const cusipChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ*@#'.split('');

  const cusipLength = cusip.length - 1;

  range(cusipLength).forEach(i => {
    const item = cusip[i]!;
    const code = item.charCodeAt(0);

    let num;

    if (code >= 'A'.charCodeAt(0) && code <= 'Z'.charCodeAt(0)) {
      num = cusipChars.indexOf(item) + 10;
    } else {
      num = Number(item);
    }

    if (i % 2 !== 0) {
      num *= 2;
    }

    num = (num % 10) + Math.floor(num / 10);
    sum += num;
  });

  return (10 - (sum % 10)) % 10 === Number(cusip[cusip.length - 1]);
}

/**
 * @hidden
 *
 * @note CINS and CUSIP use the same validation
 */
export function isCusipValid(cusip: string): boolean {
  cusip = cusip.toUpperCase();

  if (!/^[0-9A-Z@#*]{9}$/.test(cusip)) {
    return false;
  }

  return validateCusipChecksum(cusip);
}

/**
 * @hidden
 */
export function isLeiValid(lei: string): boolean {
  lei = lei.toUpperCase();

  if (!/^[0-9A-Z]{18}\d{2}$/.test(lei)) {
    return false;
  }

  return computeWithoutCheck(lei) === 1;
}

/**
 * Check if given string is a valid FIGI identifier
 *
 * A FIGI consists of three parts:
 *   - a two-character prefix which is a combination of upper case consonants with the following exceptions: BS, BM, GG, GB, GH, KY, VG
 *   - a 'G' as the third character;
 *   - an eight-character combination of upper case consonants and the numerals 0 – 9
 *   - a single check digit
 * @hidden
 */
export function isFigiValid(figi: string): boolean {
  figi = figi.toUpperCase();

  if (
    ['BS', 'BM', 'GG', 'GB', 'GH', 'KY', 'VG'].includes(figi.substring(0, 2)) ||
    !/^[B-DF-HJ-NP-TV-Z]{2}G[B-DF-HJ-NP-TV-Z0-9]{8}\d$/.test(figi)
  ) {
    return false;
  }

  return validateCusipChecksum(figi);
}

/**
 * @hidden
 */
export function securityIdentifierToAssetIdentifier(
  identifier: SecurityIdentifier,
  context: Context
): PolymeshPrimitivesAssetIdentifier {
  const { type, value } = identifier;

  let error = false;

  switch (type) {
    case SecurityIdentifierType.Isin: {
      if (!isIsinValid(value)) {
        error = true;
      }
      break;
    }
    case SecurityIdentifierType.Lei: {
      if (!isLeiValid(value)) {
        error = true;
      }
      break;
    }
    case SecurityIdentifierType.Figi: {
      if (!isFigiValid(value)) {
        error = true;
      }
      break;
    }
    // CINS and CUSIP use the same validation
    default: {
      if (!isCusipValid(value)) {
        error = true;
      }
    }
  }

  if (error) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: `Invalid security identifier ${value} of type ${type}`,
    });
  }

  return context.createType('PolymeshPrimitivesAssetIdentifier', { [type]: value });
}

/**
 * @hidden
 */
export function assetIdentifierToSecurityIdentifier(
  identifier: PolymeshPrimitivesAssetIdentifier
): SecurityIdentifier {
  if (identifier.isCusip) {
    return {
      type: SecurityIdentifierType.Cusip,
      value: u8aToString(identifier.asCusip),
    };
  }
  if (identifier.isIsin) {
    return {
      type: SecurityIdentifierType.Isin,
      value: u8aToString(identifier.asIsin),
    };
  }
  if (identifier.isCins) {
    return {
      type: SecurityIdentifierType.Cins,
      value: u8aToString(identifier.asCins),
    };
  }

  if (identifier.isFigi) {
    return {
      type: SecurityIdentifierType.Figi,
      value: u8aToString(identifier.asFigi),
    };
  }

  return {
    type: SecurityIdentifierType.Lei,
    value: u8aToString(identifier.asLei),
  };
}

/**
 * @hidden
 */
export function stringToDocumentHash(
  docHash: string | undefined,
  context: Context
): PolymeshPrimitivesDocumentHash {
  if (docHash === undefined) {
    return context.createType('PolymeshPrimitivesDocumentHash', 'None');
  }

  if (!isHex(docHash, -1, true)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Document hash must be a hexadecimal string prefixed by 0x',
    });
  }

  const { length } = docHash;

  // array of Hash types (H128, H160, etc) and their corresponding hex lengths
  const hashTypes = [32, 40, 48, 56, 64, 80, 96, 128].map(max => ({
    maxLength: max + 2,
    key: `H${max * 4}`,
  }));

  const type = hashTypes.find(({ maxLength: max }) => length <= max);

  if (!type) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Document hash exceeds max length',
    });
  }

  const { maxLength, key } = type;

  return context.createType('PolymeshPrimitivesDocumentHash', {
    [key]: hexToU8a(docHash.padEnd(maxLength, '0')),
  });
}

/**
 * @hidden
 */
export function documentHashToString(docHash: PolymeshPrimitivesDocumentHash): string | undefined {
  if (docHash.isNone) {
    return;
  }

  if (docHash.isH128) {
    return u8aToHex(docHash.asH128);
  }

  if (docHash.isH160) {
    return u8aToHex(docHash.asH160);
  }

  if (docHash.isH192) {
    return u8aToHex(docHash.asH192);
  }

  if (docHash.isH224) {
    return u8aToHex(docHash.asH224);
  }

  if (docHash.isH256) {
    return u8aToHex(docHash.asH256);
  }

  if (docHash.isH320) {
    return u8aToHex(docHash.asH320);
  }

  if (docHash.isH384) {
    return u8aToHex(docHash.asH384);
  }

  return u8aToHex(docHash.asH512);
}

/**
 * @hidden
 */
export function assetDocumentToDocument(
  { uri, contentHash, name, filedAt, type }: AssetDocument,
  context: Context
): PolymeshPrimitivesDocument {
  return context.createType('PolymeshPrimitivesDocument', {
    uri: stringToBytes(uri, context),
    name: stringToBytes(name, context),
    contentHash: stringToDocumentHash(contentHash, context),
    docType: optionize(stringToBytes)(type, context),
    filingDate: optionize(dateToMoment)(filedAt, context),
  });
}

/**
 * @hidden
 */
export function documentToAssetDocument({
  uri,
  contentHash: hash,
  name,
  docType,
  filingDate,
}: PolymeshPrimitivesDocument): AssetDocument {
  const filedAt = filingDate.unwrapOr(undefined);
  const type = docType.unwrapOr(undefined);
  const contentHash = documentHashToString(hash);

  let doc: AssetDocument = {
    uri: bytesToString(uri),
    name: bytesToString(name),
  };

  if (contentHash) {
    doc = { ...doc, contentHash };
  }

  if (filedAt) {
    doc = { ...doc, filedAt: momentToDate(filedAt) };
  }

  if (type) {
    doc = { ...doc, type: bytesToString(type) };
  }

  return doc;
}

/**
 * @hidden
 * Convert a Document and its ID to an AssetDocumentWithId
 */
export function documentToAssetDocumentWithId({
  document,
  id,
}: {
  document: PolymeshPrimitivesDocument;
  id: u32;
}): AssetDocumentWithId {
  const assetDoc = documentToAssetDocument(document);
  return {
    ...assetDoc,
    id: u32ToBigNumber(id),
  };
}

/**
 * @hidden
 */
export async function scopeToMeshScope(
  scope: Scope,
  context: Context
): Promise<PolymeshPrimitivesIdentityClaimScope> {
  const { type, value } = scope;

  const scopeType = type;
  let baseAsset: BaseAsset;

  let scopeValue: U8aFixed | PolymeshPrimitivesIdentityId | string;
  switch (type) {
    case ScopeType.Asset:
      baseAsset = await asBaseAsset(value, context);
      scopeValue = assetToMeshAssetId(baseAsset, context);
      break;
    case ScopeType.Identity:
      scopeValue = stringToIdentityId(value, context);
      break;
    default:
      scopeValue = value;
      break;
  }

  return { [scopeType]: scopeValue } as unknown as PolymeshPrimitivesIdentityClaimScope;
}

/**
 * @hidden
 */
export function meshScopeToScope(scope: PolymeshPrimitivesIdentityClaimScope): Scope {
  if (scope.isAsset) {
    return {
      type: ScopeType.Asset,
      value: assetIdToString(scope.asAsset),
    };
  }

  if (scope.isIdentity) {
    return {
      type: ScopeType.Identity,
      value: identityIdToString(scope.asIdentity),
    };
  }

  return {
    type: ScopeType.Custom,
    value: u8aToString(scope.asCustom),
  };
}

/**
 * @hidden
 */
export function stringToCddId(cddId: string, context: Context): PolymeshPrimitivesCddId {
  return context.createType('PolymeshPrimitivesCddId', cddId);
}

/**
 * @hidden
 */
export function cddIdToString(cddId: PolymeshPrimitivesCddId): string {
  return cddId.toString();
}

/**
 * @hidden
 */
export async function claimToMeshClaim(
  claim: Claim,
  context: Context
): Promise<PolymeshPrimitivesIdentityClaimClaim> {
  let value;

  switch (claim.type) {
    case ClaimType.CustomerDueDiligence: {
      value = stringToCddId(claim.id, context);
      break;
    }
    case ClaimType.Jurisdiction: {
      const { code, scope } = claim;
      value = tuple(code, await scopeToMeshScope(scope, context));
      break;
    }
    case ClaimType.Custom: {
      const { customClaimTypeId } = claim;
      if (claim.scope) {
        const { scope } = claim;

        value = tuple(
          bigNumberToU32(customClaimTypeId, context),
          await scopeToMeshScope(scope, context)
        );
      } else {
        value = tuple(bigNumberToU32(customClaimTypeId, context));
      }
      break;
    }
    default: {
      value = await scopeToMeshScope(claim.scope, context);
    }
  }

  return context.createType('PolymeshPrimitivesIdentityClaimClaim', {
    [claim.type]: value,
  }) as unknown as PolymeshPrimitivesIdentityClaimClaim;
}

/**
 * @hidden
 *
 * The keys `identity.claims` stores a claim under, when `issuer` issued it to `target`
 */
export function meshClaimToClaimKeys(
  target: PolymeshPrimitivesIdentityId,
  claim: PolymeshPrimitivesIdentityClaimClaim,
  issuer: PolymeshPrimitivesIdentityId,
  context: Context
): [PalletIdentityClaim1stKey, PalletIdentityClaim2ndKey] {
  let claimType: string | { Custom: u32 } = claim.type;
  let scope: PolymeshPrimitivesIdentityClaimScope | null;

  if (claim.isCustomerDueDiligence) {
    scope = null;
  } else if (claim.isJurisdiction) {
    [, scope] = claim.asJurisdiction;
  } else if (claim.isCustom) {
    const [customClaimTypeId, optScope] = claim.asCustom;

    claimType = { Custom: customClaimTypeId };
    scope = optScope.unwrapOr(null);
  } else {
    // every other claim is its scope alone
    scope = (claim as unknown as Record<string, PolymeshPrimitivesIdentityClaimScope>)[
      `as${claim.type}`
    ]!;
  }

  return [
    context.createType('PalletIdentityClaim1stKey', { target, claimType }),
    context.createType('PalletIdentityClaim2ndKey', { issuer, scope }),
  ];
}

/**
 * @hidden
 */
export function middlewareScopeToScope(scope: MiddlewareScope): Scope | void {
  const { type, value, assetId } = scope;

  switch (type) {
    case ClaimScopeTypeEnum.Asset:
      return {
        type: ScopeType.Asset,
        value: getAssetIdFromMiddleware(assetId),
      };
    case ClaimScopeTypeEnum.Identity:
    case ClaimScopeTypeEnum.Custom:
      return { type: scope.type as ScopeType, value };
  }

  if (!type && !value) {
    return;
  }

  throw new PolymeshError({
    code: ErrorCode.UnexpectedError,
    message: 'Unsupported Scope Type. Please contact the Polymesh team',
    data: {
      scope,
    },
  });
}

/**
 * @hidden
 */
export async function scopeToMiddlewareScope(
  scope: Scope,
  context: Context
): Promise<MiddlewareScope> {
  const { type, value } = scope;

  switch (type) {
    case ScopeType.Asset:
      return {
        type: ClaimScopeTypeEnum.Asset,
        assetId: await getAssetIdForMiddleware(value, context),
      };
    case ScopeType.Identity:
    case ScopeType.Custom:
      return { type: ClaimScopeTypeEnum[scope.type], value };
  }
}

/**
 * @hidden
 *
 * Convert a chain sequence number (an Instruction, Venue or Authorization id, or a block number)
 *   into the id the middleware stores it under: zero padded to 10 digits, so that ordering by id is
 *   numeric
 */
export function bigNumberToMiddlewareSequenceId(id: BigNumber): string {
  return id.toString().padStart(10, '0');
}

/**
 * @hidden
 *
 * Convert a middleware date into a Date. The middleware stores UTC and serialises it with no zone
 *   marker, which `new Date` would read as local time
 */
export function middlewareDateToDate(value: string): Date {
  // a date with no time is already read as UTC. A date-time may come `T` or space separated, with a
  // `±HH` zone marker (Postgres' form for a whole hour offset), and `new Date` is only sure to read
  // the `T` form, with an `±HH:MM` marker if any
  const dateTime = value.replace(' ', 'T').replace(/(T[\d:.]+[+-]\d{2})$/, '$1:00');
  const isLocalDateTime =
    /\dT\d{2}:\d{2}/.test(dateTime) && !/(Z|[+-]\d{2}:?\d{2})$/.test(dateTime);

  return new Date(isLocalDateTime ? `${dateTime}Z` : dateTime);
}

/**
 * @hidden
 *
 * Convert a middleware event (usually an entity's `createdEvent` or `updatedEvent`) selected with
 * `eventIdentifierFields` into an EventIdentifier
 */
export function middlewareEventToEventIdentifier(
  event: Pick<MiddlewareEvent, 'eventIdx' | 'block'>
): EventIdentifier {
  const { eventIdx } = event;
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const { blockId, datetime, hash } = event.block!;

  return {
    blockNumber: new BigNumber(blockId),
    blockHash: hash,
    blockDate: middlewareDateToDate(datetime),
    eventIndex: new BigNumber(eventIdx),
  };
}

/**
 * @hidden
 */
export function middlewareMultiSigProposalVoteToMultiSigProposalVote(
  vote: Pick<MiddlewareMultiSigProposalVote, 'action' | 'signer' | 'createdEvent'>,
  context: Context
): MultiSigProposalVote {
  const { action, signer, createdEvent } = vote;
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const { signerType, signerValue } = signer!;

  return {
    signer: signerValueToSigner(
      { type: signerType as unknown as SignerType, value: signerValue },
      context
    ),
    action: action ?? null,
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    ...middlewareEventToEventIdentifier(createdEvent!),
  };
}

/**
 * @hidden
 */
export function meshClaimToClaim(claim: PolymeshPrimitivesIdentityClaimClaim): Claim {
  const type = claim.type;
  if (type === 'Jurisdiction') {
    const [code, scope] = claim.asJurisdiction;
    return {
      type: ClaimType.Jurisdiction,
      code: meshCountryCodeToCountryCode(code),
      scope: meshScopeToScope(scope),
    };
  }

  if (type === 'Accredited') {
    return {
      type: ClaimType.Accredited,
      scope: meshScopeToScope(claim.asAccredited),
    };
  }

  if (type === 'Affiliate') {
    return {
      type: ClaimType.Affiliate,
      scope: meshScopeToScope(claim.asAffiliate),
    };
  }

  if (type === 'BuyLockup') {
    return {
      type: ClaimType.BuyLockup,
      scope: meshScopeToScope(claim.asBuyLockup),
    };
  }

  if (type === 'SellLockup') {
    return {
      type: ClaimType.SellLockup,
      scope: meshScopeToScope(claim.asSellLockup),
    };
  }

  if (type === 'CustomerDueDiligence') {
    return {
      type: ClaimType.CustomerDueDiligence,
      id: cddIdToString(claim.asCustomerDueDiligence),
    };
  }

  if (type === 'KnowYourCustomer') {
    return {
      type: ClaimType.KnowYourCustomer,
      scope: meshScopeToScope(claim.asKnowYourCustomer),
    };
  }

  if (type === 'Exempted') {
    return {
      type: ClaimType.Exempted,
      scope: meshScopeToScope(claim.asExempted),
    };
  }

  if (type === 'Custom') {
    const [rawId, scope] = claim.asCustom;
    return {
      type: ClaimType.Custom,
      scope: scope.isSome ? meshScopeToScope(scope.unwrap()) : undefined,
      customClaimTypeId: u32ToBigNumber(rawId),
    };
  }

  if (type === 'Blocked') {
    return {
      type: ClaimType.Blocked,
      scope: meshScopeToScope(claim.asBlocked),
    };
  }

  throw new UnreachableCaseError(type);
}

/**
 * @hidden
 */
export function statsClaimToStatClaimInputType(
  claim: PolymeshPrimitivesStatisticsStatClaim
): StatClaimInputType {
  if (claim.isJurisdiction) {
    return {
      type: ClaimType.Jurisdiction,
    };
  } else if (claim.isAccredited) {
    return { type: ClaimType.Accredited };
  } else {
    return { type: ClaimType.Affiliate };
  }
}

/**
 * @hidden
 */
export function stringToTargetIdentity(
  did: string | null,
  context: Context
): PolymeshPrimitivesConditionTargetIdentity {
  return context.createType(
    'PolymeshPrimitivesConditionTargetIdentity',
    did ? { Specific: stringToIdentityId(did, context) } : 'ExternalAgent'
  );
}

/**
 * @hidden
 */
export function meshClaimTypeToClaimType(
  claimType: PolymeshPrimitivesIdentityClaimClaimType
): TrustedFor {
  const type = claimType.type;
  if (type === 'Jurisdiction') {
    return ClaimType.Jurisdiction;
  }

  if (type === 'Accredited') {
    return ClaimType.Accredited;
  }

  if (type === 'Affiliate') {
    return ClaimType.Affiliate;
  }

  if (type === 'BuyLockup') {
    return ClaimType.BuyLockup;
  }

  if (type === 'SellLockup') {
    return ClaimType.SellLockup;
  }

  if (type === 'CustomerDueDiligence') {
    return ClaimType.CustomerDueDiligence;
  }

  if (type === 'KnowYourCustomer') {
    return ClaimType.KnowYourCustomer;
  }

  if (type === 'Exempted') {
    return ClaimType.Exempted;
  }

  if (type === 'Custom') {
    const claim = claimType.asCustom;

    return { type: ClaimType.Custom, customClaimTypeId: u32ToBigNumber(claim) };
  }

  if (type === 'Blocked') {
    return ClaimType.Blocked;
  }

  throw new UnreachableCaseError(type);
}

/**
 * @hidden
 */
export function trustedIssuerToTrustedClaimIssuer(
  trustedIssuer: PolymeshPrimitivesConditionTrustedIssuer,
  context: Context
): TrustedClaimIssuer {
  const { issuer, trustedFor: claimTypes } = trustedIssuer;

  const identity = new Identity({ did: identityIdToString(issuer) }, context);

  let trustedFor: TrustedFor[] | null = null;

  if (claimTypes.isSpecific) {
    trustedFor = claimTypes.asSpecific.map(meshClaimTypeToClaimType);
  }

  return {
    identity,
    trustedFor,
  };
}

/**
 * @hidden
 */
export function trustedClaimIssuerToTrustedIssuer(
  issuer: InputTrustedClaimIssuer,
  context: Context
): PolymeshPrimitivesConditionTrustedIssuer {
  const { trustedFor: claimTypes, identity } = issuer;
  const did = signerToString(identity);

  let trustedFor;

  if (!claimTypes) {
    trustedFor = 'Any';
  } else {
    trustedFor = {
      Specific: claimTypes.map(claimType => {
        if (typeof claimType === 'object' && claimType.customClaimTypeId) {
          // Create a proper Custom enum value
          return context.createType('PolymeshPrimitivesIdentityClaimClaimType', {
            Custom: bigNumberToU32(claimType.customClaimTypeId, context),
          });
        }
        // For non-custom claim types
        return claimType;
      }),
    };
  }

  return context.createType('PolymeshPrimitivesConditionTrustedIssuer', {
    issuer: stringToIdentityId(did, context),
    trustedFor,
  });
}

/**
 * @hidden
 */
export async function requirementToComplianceRequirement(
  requirement: InputRequirement,
  context: Context
): Promise<PolymeshPrimitivesComplianceManagerComplianceRequirement> {
  // every transfer passes compliance on an empty requirement, whatever the other requirements are
  if (!requirement.conditions.length) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'A Compliance Requirement must have at least one condition',
    });
  }

  const targets = Object.values(ConditionTarget);

  // one with no valid target would be put on neither side, and so be dropped
  requirement.conditions.forEach(condition => {
    if (!targets.includes(condition.target)) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: `The target of each condition must be one of: ${targets.join(', ')}`,
        data: { condition },
      });
    }
  });

  const senderConditions: PolymeshPrimitivesCondition[] = [];
  const receiverConditions: PolymeshPrimitivesCondition[] = [];

  const toMeshCondition = async (
    condition: InputCondition
  ): Promise<PolymeshPrimitivesCondition> => {
    let conditionContent:
      | PolymeshPrimitivesIdentityClaimClaim
      | PolymeshPrimitivesIdentityClaimClaim[]
      | PolymeshPrimitivesConditionTargetIdentity;
    let { type } = condition;
    if (isSingleClaimCondition(condition)) {
      const { claim } = condition;
      conditionContent = await claimToMeshClaim(claim, context);
    } else if (isMultiClaimCondition(condition)) {
      const { claims } = condition;
      conditionContent = await Promise.all(claims.map(claim => claimToMeshClaim(claim, context)));
    } else if (isIdentityCondition(condition)) {
      const { identity } = condition;
      conditionContent = stringToTargetIdentity(signerToString(identity), context);
    } else {
      // IsExternalAgent does not exist as a condition type in Polymesh, it's SDK sugar
      type = ConditionType.IsIdentity;
      conditionContent = stringToTargetIdentity(null, context);
    }

    const { trustedClaimIssuers = [] } = condition;

    return context.createType<PolymeshPrimitivesCondition>('PolymeshPrimitivesCondition', {
      conditionType: {
        [type]: conditionContent,
      },
      issuers: trustedClaimIssuers.map(issuer =>
        trustedClaimIssuerToTrustedIssuer(issuer, context)
      ),
    });
  };

  const meshConditions = await allInOrder(requirement.conditions.map(toMeshCondition));

  requirement.conditions.forEach(({ target }, index) => {
    const meshCondition = meshConditions[index]!;

    if ([ConditionTarget.Both, ConditionTarget.Receiver].includes(target)) {
      receiverConditions.push(meshCondition);
    }

    if ([ConditionTarget.Both, ConditionTarget.Sender].includes(target)) {
      senderConditions.push(meshCondition);
    }
  });

  return context.createType('PolymeshPrimitivesComplianceManagerComplianceRequirement', {
    senderConditions,
    receiverConditions,
    id: bigNumberToU32(requirement.id, context),
  }) as unknown as PolymeshPrimitivesComplianceManagerComplianceRequirement;
}

/**
 * @hidden
 */
function meshConditionTypeToCondition(
  meshConditionType: PolymeshPrimitivesConditionConditionType,
  context: Context
):
  | Pick<SingleClaimCondition, 'type' | 'claim'>
  | Pick<MultiClaimCondition, 'type' | 'claims'>
  | Pick<IdentityCondition, 'type' | 'identity'>
  | Pick<ExternalAgentCondition, 'type'> {
  if (meshConditionType.isIsPresent) {
    return {
      type: ConditionType.IsPresent,
      claim: meshClaimToClaim(meshConditionType.asIsPresent),
    };
  }

  if (meshConditionType.isIsAbsent) {
    return {
      type: ConditionType.IsAbsent,
      claim: meshClaimToClaim(meshConditionType.asIsAbsent),
    };
  }

  if (meshConditionType.isIsAnyOf) {
    return {
      type: ConditionType.IsAnyOf,
      claims: meshConditionType.asIsAnyOf.map(claim => meshClaimToClaim(claim)),
    };
  }

  if (meshConditionType.isIsIdentity) {
    const target = meshConditionType.asIsIdentity;

    if (target.isExternalAgent) {
      return {
        type: ConditionType.IsExternalAgent,
      };
    }

    return {
      type: ConditionType.IsIdentity,
      identity: new Identity({ did: identityIdToString(target.asSpecific) }, context),
    };
  }

  return {
    type: ConditionType.IsNoneOf,
    claims: meshConditionType.asIsNoneOf.map(claim => meshClaimToClaim(claim)),
  };
}

/**
 * @hidden
 */
export function complianceRequirementReportToRequirementCompliance(
  complianceRequirement: RequirementReport,
  context: Context
): RequirementCompliance {
  const conditions: ConditionCompliance[] = [];

  const conditionCompliancesAreEqual = (
    { condition: aCondition, complies: aComplies }: ConditionCompliance,
    { condition: bCondition, complies: bComplies }: ConditionCompliance
  ): boolean => conditionsAreEqualExceptTarget(aCondition, bCondition) && aComplies === bComplies;

  complianceRequirement.senderConditions.forEach(
    ({ condition: { conditionType, issuers }, satisfied }) => {
      const newCondition = {
        condition: {
          ...meshConditionTypeToCondition(conditionType, context),
          target: ConditionTarget.Sender,
          trustedClaimIssuers: issuers.map(trustedIssuer =>
            trustedIssuerToTrustedClaimIssuer(trustedIssuer, context)
          ),
        },
        complies: boolToBoolean(satisfied),
      };

      const existingCondition = conditions.some(condition =>
        conditionCompliancesAreEqual(condition, newCondition)
      );

      if (!existingCondition) {
        conditions.push(newCondition);
      }
    }
  );

  complianceRequirement.receiverConditions.forEach(
    ({ condition: { conditionType, issuers }, satisfied }) => {
      const newCondition = {
        condition: {
          ...meshConditionTypeToCondition(conditionType, context),
          target: ConditionTarget.Receiver,
          trustedClaimIssuers: issuers.map(trustedIssuer =>
            trustedIssuerToTrustedClaimIssuer(trustedIssuer, context)
          ),
        },
        complies: boolToBoolean(satisfied),
      };

      const existingCondition = conditions.find(condition =>
        conditionCompliancesAreEqual(condition, newCondition)
      );

      if (existingCondition && existingCondition.condition.target === ConditionTarget.Sender) {
        existingCondition.condition.target = ConditionTarget.Both;
      } else {
        conditions.push(newCondition);
      }
    }
  );

  return {
    id: u32ToBigNumber(complianceRequirement.id),
    conditions,
    complies: boolToBoolean(complianceRequirement.requirementSatisfied),
  };
}

/**
 * @hidden
 */
export function complianceRequirementToRequirement(
  complianceRequirement: PolymeshPrimitivesComplianceManagerComplianceRequirement,
  context: Context
): Requirement {
  const conditions: Condition[] = [];

  complianceRequirement.senderConditions.forEach(({ conditionType, issuers }) => {
    const newCondition: Condition = {
      ...meshConditionTypeToCondition(conditionType, context),
      target: ConditionTarget.Sender,
    };

    if (issuers.length) {
      newCondition.trustedClaimIssuers = issuers.map(trustedIssuer =>
        trustedIssuerToTrustedClaimIssuer(trustedIssuer, context)
      );
    }

    const existingCondition = conditions.some(condition =>
      conditionsAreEqualExceptTarget(condition, newCondition)
    );

    if (!existingCondition) {
      conditions.push(newCondition);
    }
  });

  complianceRequirement.receiverConditions.forEach(({ conditionType, issuers }) => {
    const newCondition: Condition = {
      ...meshConditionTypeToCondition(conditionType, context),
      target: ConditionTarget.Receiver,
    };

    if (issuers.length) {
      newCondition.trustedClaimIssuers = issuers.map(trustedIssuer =>
        trustedIssuerToTrustedClaimIssuer(trustedIssuer, context)
      );
    }

    const existingCondition = conditions.find(condition =>
      conditionsAreEqualExceptTarget(condition, newCondition)
    );

    if (existingCondition && existingCondition.target === ConditionTarget.Sender) {
      existingCondition.target = ConditionTarget.Both;
    } else {
      conditions.push(newCondition);
    }
  });

  return {
    id: u32ToBigNumber(complianceRequirement.id),
    conditions,
  };
}

/**
 * @hidden
 */
export function txTagToProtocolOp(
  tag: TxTag,
  context: Context
): PolymeshPrimitivesProtocolFeeProtocolOp {
  /*
   * NOTE: a tag cannot be translated into a `ProtocolOp` mechanically, for two reasons:
   *
   * - the variant names do not always match the extrinsic they bill for. Several kept their pre-v8
   *   names through extrinsic renames, so `asset.registerUniqueTicker` is still billed as
   *   `AssetRegisterTicker`. Deriving the variant from the tag string produces names the runtime
   *   does not know.
   * - several extrinsics bill under a variant named after a *different* extrinsic, because they
   *   delegate to it. `corporateAction.initiateCorporateActionAndDistribute` charges
   *   `CapitalDistributionDistribute`, and every DID registration variant charges
   *   `IdentityRegisterDid`.
   *
   * The mapping is therefore explicit, and mirrors the runtime's `charge_fee` call sites.
   */
  const protocolOpTags = new Map<TxTag, string>([
    [TxTags.asset.RegisterUniqueTicker, 'AssetRegisterTicker'],
    [TxTags.asset.Issue, 'AssetIssue'],
    [TxTags.asset.AddDocuments, 'AssetAddDocuments'],
    [TxTags.asset.CreateAsset, 'AssetCreateAsset'],
    // registers the custom type inline, and bills only the one asset creation fee
    [TxTags.asset.CreateAssetWithCustomType, 'AssetCreateAsset'],
    [TxTags.capitalDistribution.Distribute, 'CapitalDistributionDistribute'],
    [TxTags.corporateAction.InitiateCorporateActionAndDistribute, 'CapitalDistributionDistribute'],
    [TxTags.checkpoint.CreateSchedule, 'CheckpointCreateSchedule'],
    [
      TxTags.complianceManager.AddComplianceRequirement,
      'ComplianceManagerAddComplianceRequirement',
    ],
    [TxTags.identity.CddRegisterDid, 'IdentityRegisterDid'],
    [TxTags.identity.CddRegisterDidWithCdd, 'IdentityRegisterDid'],
    [TxTags.identity.RegisterDid, 'IdentityRegisterDid'],
    [TxTags.identity.SelfRegisterDid, 'IdentityRegisterDid'],
    [TxTags.identity.AddClaim, 'IdentityAddClaim'],
    [
      TxTags.identity.AddSecondaryKeysWithAuthorization,
      'IdentityAddSecondaryKeysWithAuthorization',
    ],
    [TxTags.pips.Propose, 'PipsPropose'],
    [TxTags.corporateBallot.AttachBallot, 'CorporateBallotAttachBallot'],
    [TxTags.corporateAction.InitiateCorporateActionAndBallot, 'CorporateBallotAttachBallot'],
    [TxTags.nft.CreateNftCollection, 'NFTCreateCollection'],
    [TxTags.nft.IssueNft, 'NFTMint'],
  ]);

  const value = protocolOpTags.get(tag);

  if (!value) {
    const [moduleName, extrinsicName] = tag.split('.');

    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: `${stringUpperFirst(moduleName)}${stringUpperFirst(
        extrinsicName
      )} does not match any PolymeshPrimitivesProtocolFeeProtocolOp`,
    });
  }

  return context.createType('PolymeshPrimitivesProtocolFeeProtocolOp', value);
}

/**
 * @hidden
 *
 * @note a module that is not in `TxTags`, such as a pallet added after this release, keeps the
 *   middleware's lowercase module id, just as a call added to a known module keeps its name
 */
export function extrinsicIdentifierToTxTag(extrinsicIdentifier: ExtrinsicIdentifier): TxTag {
  const { moduleId, callId } = extrinsicIdentifier;
  const moduleName =
    Object.keys(TxTags).find(txTagModule => txTagModule.toLowerCase() === moduleId) ?? moduleId;

  return `${moduleName}.${camelCase(callId)}` as TxTag;
}

/**
 * @hidden
 */
export function txTagToExtrinsicIdentifier(tag: TxTag): ExtrinsicIdentifier {
  const [moduleName, extrinsicName] = tag.split('.');

  return {
    moduleId: moduleName!.toLowerCase() as ModuleIdEnum,
    callId: snakeCase(extrinsicName) as CallIdEnum,
  };
}

/**
 * @hidden
 */
export function assetComplianceReportToCompliance(
  assetComplianceReport: Result<ComplianceReport, DispatchError>,
  context: Context
): Compliance {
  const report = assetComplianceReport.asOk;

  const {
    requirements: rawRequirements,
    anyRequirementSatisfied: result,
    pausedCompliance: paused,
  } = report;
  const requirements = rawRequirements.map(requirement =>
    complianceRequirementReportToRequirementCompliance(requirement, context)
  );

  return {
    requirements,
    complies: boolToBoolean(paused) || boolToBoolean(result),
  };
}

/**
 * @hidden
 */
export function moduleAddressToString(moduleAddress: string, context: Context): string {
  return encodeAddress(
    stringToU8a(padString(moduleAddress, MAX_MODULE_LENGTH)),
    context.ss58Format.toNumber()
  );
}

/**
 * @hidden
 */
export function keyToAddress(key: string, context: Context): string {
  if (!key.startsWith('0x')) {
    key = `0x${key}`;
  }
  return encodeAddress(key, context.ss58Format.toNumber());
}

/**
 * @hidden
 */
export function addressToKey(address: string, context: Context): string {
  return u8aToHex(decodeAddress(address, IGNORE_CHECKSUM, context.ss58Format.toNumber()));
}

/**
 *
 */
export const coerceHexToString = (input: string): string => {
  if (hexHasPrefix(input)) {
    return removePadding(hexToString(input));
  }
  return input;
};

/**
 * @hidden
 */
export function transactionHexToTxTag(bytes: string, context: Context): TxTag {
  const { section, method } = context.createType('Call', bytes);

  return extrinsicIdentifierToTxTag({
    moduleId: section.toLowerCase() as ModuleIdEnum,
    callId: method as CallIdEnum,
  });
}

/**
 * @hidden
 */
export function transactionToTxTag<Args extends unknown[]>(tx: PolymeshTx<Args>): TxTag {
  return `${tx.section}.${tx.method}` as TxTag;
}

/**
 * @hidden
 */
export function secondaryAccountToMeshSecondaryKey(
  secondaryKey: PermissionedAccount,
  context: Context
): PolymeshPrimitivesSecondaryKey {
  const {
    account: { address },
    permissions,
  } = secondaryKey;

  return context.createType('PolymeshPrimitivesSecondaryKey', {
    key: stringToAccountId(address, context),
    permissions: permissionsToMeshPermissions(permissions, context),
  });
}

/**
 * @hidden
 */
export function meshVenueTypeToVenueType(type: PolymeshPrimitivesSettlementVenueType): VenueType {
  if (type.isOther) {
    return VenueType.Other;
  }

  if (type.isDistribution) {
    return VenueType.Distribution;
  }

  if (type.isSto) {
    return VenueType.Sto;
  }

  return VenueType.Exchange;
}

/**
 * @hidden
 */
export function venueTypeToMeshVenueType(
  type: VenueType,
  context: Context
): PolymeshPrimitivesSettlementVenueType {
  return context.createType('PolymeshPrimitivesSettlementVenueType', type);
}

/**
 * @hidden
 */
export function meshInstructionStatusToInstructionStatus(
  instruction: PolymeshPrimitivesSettlementInstructionStatus
): InternalInstructionStatus {
  if (instruction.isPending) {
    return InternalInstructionStatus.Pending;
  }

  if (instruction.isFailed) {
    return InternalInstructionStatus.Failed;
  }

  if (instruction.isRejected) {
    return InternalInstructionStatus.Rejected;
  }

  if (instruction.isSuccess) {
    return InternalInstructionStatus.Success;
  }

  if (instruction.isLockedForExecution) {
    return InternalInstructionStatus.LockedForExecution;
  }

  return InternalInstructionStatus.Unknown;
}

/**
 * @hidden
 */
export function affirmationRequirementToMesh(
  requirement: ReceiverAffirmationRequirement,
  context: Context
): PolymeshPrimitivesSettlementAffirmationRequirement {
  return context.createType('PolymeshPrimitivesSettlementAffirmationRequirement', requirement);
}

/**
 * @hidden
 */
export function meshAffirmationStatusToAffirmationStatus(
  status: PolymeshPrimitivesSettlementAffirmationStatus
): AffirmationStatus {
  if (status.isUnknown) {
    return AffirmationStatus.Unknown;
  }

  if (status.isPending) {
    return AffirmationStatus.Pending;
  }

  return AffirmationStatus.Affirmed;
}

/**
 * @hidden
 */
export function meshLegStatusToLegStatus(
  status: PolymeshPrimitivesSettlementLegStatus,
  context: Context
): LegStatus {
  if (status.isPendingTokenLock) {
    return { type: LegStatusType.PendingTokenLock };
  }

  if (status.isExecutionPending) {
    return { type: LegStatusType.ExecutionPending };
  }

  const [rawSigner, rawUid] = status.asExecutionToBeSkipped;

  return {
    type: LegStatusType.ExecutionToBeSkipped,
    signer: new Account({ address: accountIdToString(rawSigner) }, context),
    uid: u64ToBigNumber(rawUid),
  };
}

/**
 * @hidden
 */
export function meshSettlementTypeToEndCondition(
  type: PolymeshPrimitivesSettlementSettlementType
): InstructionEndCondition {
  if (type.isSettleOnBlock) {
    return { type: InstructionType.SettleOnBlock, endBlock: u32ToBigNumber(type.asSettleOnBlock) };
  }

  if (type.isSettleManual) {
    return {
      type: InstructionType.SettleManual,
      endAfterBlock: u32ToBigNumber(type.asSettleManual),
    };
  }

  if (type.isSettleAfterLock) {
    return { type: InstructionType.SettleAfterLock };
  }

  return { type: InstructionType.SettleOnAffirmation };
}

/**
 * @hidden
 */
export function endConditionToSettlementType(
  endCondition: InstructionEndCondition,
  context: Context
): PolymeshPrimitivesSettlementSettlementType {
  let value;

  const { type } = endCondition;

  switch (type) {
    case InstructionType.SettleOnBlock:
      value = { [InstructionType.SettleOnBlock]: bigNumberToU32(endCondition.endBlock, context) };
      break;
    case InstructionType.SettleManual:
      value = {
        [InstructionType.SettleManual]: bigNumberToU32(endCondition.endAfterBlock, context),
      };
      break;
    case InstructionType.SettleAfterLock:
      value = InstructionType.SettleAfterLock;
      break;
    default:
      value = InstructionType.SettleOnAffirmation;
  }

  return context.createType('PolymeshPrimitivesSettlementSettlementType', value);
}

/**
 * @hidden
 */
export function middlewareClaimToClaimData(claim: MiddlewareClaim, context: Context): ClaimData {
  const {
    targetId,
    issuerId,
    issuanceDate,
    lastUpdateDate,
    expiry,
    type,
    jurisdiction,
    scope,
    cddId,
    customClaimTypeId,
  } = claim;
  return {
    target: new Identity({ did: targetId }, context),
    issuer: new Identity({ did: issuerId }, context),
    issuedAt: new Date(parseFloat(issuanceDate)),
    lastUpdatedAt: new Date(parseFloat(lastUpdateDate)),
    expiry: expiry ? new Date(parseFloat(expiry)) : null,
    claim: createClaim(
      type,
      jurisdiction,
      scope,
      cddId,
      customClaimTypeId ? new BigNumber(customClaimTypeId) : undefined
    ),
  };
}

/**
 * @hidden
 */
export function meshIdentityClaimToClaimData(
  targetDid: string,
  rawClaim: PolymeshPrimitivesIdentityClaim,
  context: Context
): ClaimData {
  const { claimIssuer, issuanceDate, lastUpdateDate, expiry, claim } = rawClaim;

  return {
    target: new Identity({ did: targetDid }, context),
    issuer: new Identity({ did: identityIdToString(claimIssuer) }, context),
    issuedAt: momentToDate(issuanceDate),
    lastUpdatedAt: momentToDate(lastUpdateDate),
    expiry: expiry.isSome ? momentToDate(expiry.unwrap()) : null,
    claim: meshClaimToClaim(claim),
  };
}

/**
 * @hidden
 */
export function toIdentityWithClaimsArray(
  data: MiddlewareClaim[],
  context: Context,
  groupByAttribute: string
): IdentityWithClaims[] {
  const groupedData = groupBy(data, groupByAttribute);

  return map(groupedData, (claims, did) => ({
    identity: new Identity({ did }, context),
    claims: claims.map(claim => middlewareClaimToClaimData(claim, context)),
  }));
}

/**
 * @hidden
 */
export function nftToMeshNft(
  { id }: BaseAsset,
  nfts: (Nft | BigNumber)[],
  context: Context
): PolymeshPrimitivesNftNfTs {
  return context.createType('PolymeshPrimitivesNftNfTs', {
    assetId: stringToAssetId(id, context),
    ids: nfts.map(nft => bigNumberToU64(asNftId(nft, id), context)),
  });
}

/**
 * @hidden
 */
export async function fungibleMovementToPortfolioFund(
  portfolioItem: FungiblePortfolioMovement,
  context: Context
): Promise<PolymeshPrimitivesPortfolioFund> {
  const { asset, amount, memo } = portfolioItem;

  const assetId = await asAssetId(asset, context);

  return context.createType('PolymeshPrimitivesPortfolioFund', {
    description: {
      Fungible: {
        amount: bigNumberToBalance(amount, context),
        assetId: stringToAssetId(assetId, context),
      },
    },
    memo: optionize(stringToMemo)(memo, context),
  }) as unknown as PolymeshPrimitivesPortfolioFund;
}

/**
 * @hidden
 */
export async function nftMovementToPortfolioFund(
  portfolioItem: NonFungiblePortfolioMovement,
  context: Context
): Promise<PolymeshPrimitivesPortfolioFund> {
  const { asset, nfts, memo } = portfolioItem;

  const assetId = await asAssetId(asset, context);

  return context.createType('PolymeshPrimitivesPortfolioFund', {
    description: {
      NonFungible: {
        assetId: stringToAssetId(assetId, context),
        ids: nfts.map(nftId => bigNumberToU64(asNftId(nftId, assetId), context)),
      },
    },
    memo: optionize(stringToMemo)(memo, context),
  }) as unknown as PolymeshPrimitivesPortfolioFund;
}

/**
 * @hidden
 */
export function claimTypeToMeshClaimType(
  claimType: ClaimType | TrustedFor,
  context: Context
): PolymeshPrimitivesIdentityClaimClaimType {
  if (
    typeof claimType === 'object' &&
    claimType.type === ClaimType.Custom &&
    claimType.customClaimTypeId
  ) {
    return context.createType('PolymeshPrimitivesIdentityClaimClaimType', {
      Custom: bigNumberToU32(claimType.customClaimTypeId, context),
    });
  }

  return context.createType('PolymeshPrimitivesIdentityClaimClaimType', claimType);
}

/**
 * @hidden
 */
export function claimIssuerToMeshClaimIssuer(
  claimIssuer: StatClaimIssuer,
  context: Context
): [PolymeshPrimitivesIdentityClaimClaimType, PolymeshPrimitivesIdentityId] {
  const issuerId = asIdentity(claimIssuer.issuer, context);

  const claimType = claimTypeToMeshClaimType(claimIssuer.claimType, context);
  const identityId = stringToIdentityId(issuerId.did, context);
  return [claimType, identityId];
}

/**
 * @hidden
 */
export function transferRestrictionToPolymeshTransferCondition(
  restriction: TransferRestriction,
  context: Context
): PolymeshPrimitivesTransferComplianceTransferCondition {
  const { type, value } = restriction;
  let restrictionType: string;
  let restrictionValue;

  const extractClaimValue = (
    claim: InputStatClaim
  ): bool | PolymeshPrimitivesJurisdictionCountryCode | null => {
    if (claim.type === ClaimType.Accredited) {
      return booleanToBool(claim.accredited, context);
    } else if (claim.type === ClaimType.Affiliate) {
      return booleanToBool(claim.affiliate, context);
    } else {
      return optionize(countryCodeToMeshCountryCode)(claim.countryCode, context);
    }
  };

  if (type === TransferRestrictionType.Count) {
    restrictionType = 'MaxInvestorCount';
    restrictionValue = bigNumberToU64(value, context);
  } else if (type === TransferRestrictionType.Percentage) {
    restrictionType = 'MaxInvestorOwnership';
    restrictionValue = percentageToPermill(value, context);
  } else if (
    type === TransferRestrictionType.ClaimCount ||
    type === TransferRestrictionType.ClaimPercentage
  ) {
    let rawMin;
    let rawMax;
    const { min, max, claim, issuer } = value;
    if (type === TransferRestrictionType.ClaimCount) {
      restrictionType = 'ClaimCount';
      rawMin = bigNumberToU64(min, context);
      rawMax = optionize(bigNumberToU64)(max, context);
    } else {
      // i.e. TransferRestrictionType.ClaimPercentage
      restrictionType = 'ClaimOwnership';
      rawMin = percentageToPermill(min, context);
      rawMax = percentageToPermill(value.max, context);
    }
    const val = extractClaimValue(claim);
    const claimValue = {
      [claim.type]: val,
    };
    const rawIdentityId = stringToIdentityId(issuer.did, context);
    restrictionValue = [claimValue, rawIdentityId, rawMin, rawMax];
  } else {
    throw new PolymeshError({
      code: ErrorCode.UnexpectedError,
      message: `Unexpected transfer restriction type: "${type}". Please report this to the Polymesh team`,
    });
  }
  return context.createType('PolymeshPrimitivesTransferComplianceTransferCondition', {
    [restrictionType]: restrictionValue,
  });
}

/**
 * @hidden
 */
export function identitiesToBtreeSet(
  identities: Identity[],
  context: Context
): BTreeSet<PolymeshPrimitivesIdentityId> {
  const rawIds = identities.map(({ did }) => stringToIdentityId(did, context));

  return context.createType(
    'BTreeSet<PolymeshPrimitivesIdentityId>',
    rawIds
  ) as unknown as BTreeSet<PolymeshPrimitivesIdentityId>;
}

/**
 * @hidden
 */
export function addressesToBtreeSet(addresses: string[], context: Context): BTreeSet<AccountId32> {
  const rawIds = addresses.map(address => stringToAccountId(address, context));

  return context.createType('BTreeSet<AccountId32>', rawIds) as unknown as BTreeSet<AccountId32>;
}

/**
 * @hidden
 */
export function assetHolderIdsToBtreeSet(
  rawAssetHolderIds: PolymeshPrimitivesAssetAssetHolder[],
  context: Context
): BTreeSet<PolymeshPrimitivesAssetAssetHolder> {
  return context.createType(
    'BTreeSet<PolymeshPrimitivesAssetAssetHolder>',
    uniqWith(rawAssetHolderIds, (a, b) => a.eq(b))
  ) as unknown as BTreeSet<PolymeshPrimitivesAssetAssetHolder>;
}

/**
 * @hidden
 */
export function identitiesSetToIdentities(
  identitySet: BTreeSet<PolymeshPrimitivesIdentityId>,
  context: Context
): Identity[] {
  return [...identitySet].map(rawId => new Identity({ did: identityIdToString(rawId) }, context));
}

/**
 * @hidden
 */
export function assetDispatchErrorToTransferError(
  error: DispatchError,
  context: Context
): TransferError | string {
  const {
    asset: assetErrors,
    portfolio: portfolioErrors,
    statistics: statisticsError,
  } = context.polymeshApi.errors;

  type ErrorCase = [IsError, TransferError];

  const record: ErrorCase[] = [
    [assetErrors.NoSuchAsset, TransferError.AssetDoesNotExists],
    [assetErrors.InvalidGranularity, TransferError.InvalidGranularity],
    [assetErrors.SenderSameAsReceiver, TransferError.SelfTransfer],
    [assetErrors.BalanceOverflow, TransferError.BalanceOverflow],
    [assetErrors.InsufficientBalance, TransferError.InsufficientBalance],
    [assetErrors.InvalidTransferFrozenAsset, TransferError.TransfersFrozen],
    // absent before Polymesh 8.1.1, hence the optional chaining below
    [assetErrors.InvalidTransferSenderIsFrozen, TransferError.SenderFrozen],
    [portfolioErrors.PortfolioDoesNotExist, TransferError.InvalidSenderPortfolio],
    [portfolioErrors.InsufficientPortfolioBalance, TransferError.InsufficientPortfolioBalance],
    [assetErrors.InvalidTransferInvalidReceiverDID, TransferError.InvalidReceiverIdentity],
    [assetErrors.InvalidTransferComplianceFailure, TransferError.ComplianceFailure],
    [assetErrors.InvalidTransfer, TransferError.ComplianceFailure],
    [statisticsError.InvalidTransferStatisticsFailure, TransferError.TransferNotAllowed],
  ];

  if (error.isModule) {
    const moduleErr = error.asModule;

    const errorCase = record.find(([augmentedError]) => augmentedError?.is(moduleErr));
    if (errorCase) {
      return errorCase[1];
    } else {
      // Extract the actual error details from the registry metadata:

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const errorMeta = (moduleErr as any).registry?.findMetaError(moduleErr);
      if (errorMeta) {
        return errorMeta.name;
      }
    }
  }

  throw new PolymeshError({
    code: ErrorCode.UnexpectedError,
    message: 'Received unknown Asset can transfer status',
  });
}

/**
 * @hidden
 */
export function nftDispatchErrorToTransferError(
  error: DispatchError,
  context: Context
): TransferError | string {
  const {
    DuplicatedNFTId: duplicateErr,
    InvalidNFTTransferCollectionNotFound: collectionNotFoundErr,
    InvalidNFTTransferComplianceFailure: complianceErr,
    InvalidNFTTransferCountOverflow: countOverflowErr,
    InvalidNFTTransferFrozenAsset: frozenErr,
    InvalidNFTTransferInsufficientCount: insufficientErr,
    InvalidNFTTransferInvalidReceiverDID: invalidReceiverErr,
    NFTNotFound: notFoundErr,
    InvalidNFTTransferNFTNotOwned: notOwnedErr,
    InvalidNFTTransferSamePortfolio: samePortfolioErr,
    InvalidNFTTransferSenderDidMatchesReceiverDid: sameIdentityErr,
    InvalidNFTTransferNFTIsLocked: nftLockedErr,
    // absent before Polymesh 8.2, hence the optional chaining below
    InvalidNFTTransferNFTIsFrozen: nftFrozenErr,
  } = context.polymeshApi.errors.nft;

  if (error.isModule) {
    const moduleErr = error.asModule;
    if (
      [notOwnedErr, notFoundErr, insufficientErr, duplicateErr, nftLockedErr].some(err =>
        err.is(moduleErr)
      )
    ) {
      return TransferError.InsufficientPortfolioBalance;
    } else if (frozenErr.is(moduleErr)) {
      return TransferError.TransfersFrozen;
    } else if (complianceErr.is(moduleErr)) {
      return TransferError.ComplianceFailure;
    } else if ([samePortfolioErr, sameIdentityErr].some(err => err.is(moduleErr))) {
      return TransferError.SelfTransfer;
    } else if (collectionNotFoundErr.is(moduleErr)) {
      return TransferError.AssetDoesNotExists;
    } else if (countOverflowErr.is(moduleErr)) {
      return TransferError.BalanceOverflow;
    } else if (invalidReceiverErr.is(moduleErr)) {
      return TransferError.InvalidReceiverIdentity;
    } else if (nftFrozenErr?.is(moduleErr)) {
      return TransferError.NftFrozen;
    }

    // report the chain's own name for errors with no `TransferError` equivalent
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const errorMeta = (moduleErr as any).registry?.findMetaError(moduleErr);
    if (errorMeta) {
      return errorMeta.name;
    }
  }

  throw new PolymeshError({
    code: ErrorCode.UnexpectedError,
    message: 'Received unknown NFT can transfer status',
  });
}

/**
 * @hidden
 */
export function offeringTierToPriceTier(tier: OfferingTier, context: Context): PalletStoPriceTier {
  const { price, amount } = tier;
  return context.createType('PalletStoPriceTier', {
    total: bigNumberToBalance(amount, context),
    price: bigNumberToBalance(price, context),
  });
}

/**
 * @hidden
 */
export function permissionsLikeToPermissions(
  permissionsLike: PermissionsLike,
  context: Context
): Permissions {
  let assetPermissions: SectionPermissions<FungibleAsset> | null = {
    values: [],
    type: PermissionType.Include,
  };
  let transactionPermissions: TransactionPermissions | null = {
    values: [],
    type: PermissionType.Include,
  };
  let transactionGroupPermissions: TxGroup[] = [];
  let portfolioPermissions: SectionPermissions<DefaultPortfolio | NumberedPortfolio> | null = {
    values: [],
    type: PermissionType.Include,
  };

  let transactions: TransactionPermissions | null | undefined;
  let transactionGroups: TxGroup[] | undefined;

  if ('transactions' in permissionsLike) {
    ({ transactions } = permissionsLike);
  }

  if ('transactionGroups' in permissionsLike) {
    ({ transactionGroups } = permissionsLike);
  }

  const { assets, portfolios } = permissionsLike;

  if (assets === null) {
    assetPermissions = null;
  } else if (assets) {
    assetPermissions = {
      ...assets,
      values: assets.values.map(assetId =>
        typeof assetId !== 'string' ? assetId : new FungibleAsset({ assetId }, context)
      ),
    };
  }

  if (transactions !== undefined) {
    transactionPermissions = transactions;
  } else if (transactionGroups !== undefined) {
    transactionGroupPermissions = [...new Set(transactionGroups)];
    const groupTags = transactionGroups.map(txGroupToTxTags).flat();
    transactionPermissions = {
      ...transactionPermissions,
      values: groupTags,
    };
  }

  if (portfolios === null) {
    portfolioPermissions = null;
  } else if (portfolios) {
    portfolioPermissions = {
      ...portfolios,
      values: portfolios.values.map(portfolio => portfolioLikeToPortfolio(portfolio, context)),
    };
  }

  return {
    assets: assetPermissions,
    transactions: transactionPermissions && {
      ...transactionPermissions,
      values: [...transactionPermissions.values].sort((a, b) => a.localeCompare(b)),
    },
    transactionGroups: transactionGroupPermissions,
    portfolios: portfolioPermissions,
  };
}

/**
 * @hidden
 */
export function middlewarePortfolioToPortfolio(
  portfolio: MiddlewarePortfolio,
  context: Context
): DefaultPortfolio | NumberedPortfolio {
  const { identityId: did, number } = portfolio;

  if (number) {
    return new NumberedPortfolio({ did, id: new BigNumber(number) }, context);
  }

  return new DefaultPortfolio({ did }, context);
}

/**
 * @hidden
 */
export function middlewarePortfolioToPortfolioSummary(
  middlewarePortfolio: MiddlewarePortfolio,
  context: Context
): PortfolioSummary {
  const { name, custodianId, identityId, createdEvent } = middlewarePortfolio;

  return {
    portfolio: middlewarePortfolioToPortfolio(middlewarePortfolio, context),
    name: name ?? null,
    owner: new Identity({ did: identityId }, context),
    custodian: new Identity({ did: custodianId ?? identityId }, context),
    createdAt: middlewareEventToEventIdentifier(createdEvent!),
  };
}

/**
 * @hidden
 */
export function middlewareVenueToVenueSummary(
  middlewareVenue: MiddlewareVenue,
  context: Context
): VenueSummary {
  const { id, ownerId, type, details, signers, instructions, createdEvent } = middlewareVenue;

  return {
    venue: new Venue({ id: new BigNumber(id) }, context),
    type: type as VenueType,
    owner: new Identity({ did: ownerId }, context),
    description: details ?? '',
    allowedSigners: (signers as string[]).map(address => new Account({ address }, context)),
    instructionCount: new BigNumber(instructions.totalCount),
    createdAt: middlewareEventToEventIdentifier(createdEvent!),
  };
}

/**
 * @hidden
 */
export function middlewareSubsidyToSubsidySummary(
  middlewareSubsidy: MiddlewareSubsidy,
  context: Context
): SubsidySummary {
  const {
    beneficiaryAccountId: beneficiary,
    payingAccountId: subsidizer,
    allowance,
    pendingAllowance,
    totalDebited,
    isAccepted,
    createdEvent,
  } = middlewareSubsidy;

  return {
    subsidy: new Subsidy({ beneficiary, subsidizer }, context),
    allowance: new BigNumber(allowance).shiftedBy(-6),
    isAccepted,
    pendingAllowance: pendingAllowance ? new BigNumber(pendingAllowance).shiftedBy(-6) : null,
    totalPaid: totalDebited ? new BigNumber(totalDebited).shiftedBy(-6) : null,
    createdAt: middlewareEventToEventIdentifier(createdEvent!),
  };
}

/**
 * @hidden
 *
 * @note the middleware doesn't keep who pays for a MultiSig
 */
export function middlewareMultiSigToMultiSigSummary(
  middlewareMultiSig: MiddlewareMultiSig,
  context: Context
): Omit<MultiSigSummary, 'admin' | 'payer'> {
  const { accountId, creatorId, signaturesRequired, signers, createdEvent } = middlewareMultiSig;

  // before 7.0 an Identity could be a signer, and an entry for one can still be there
  const accountsWith = (wanted: MultiSigSignerStatusEnum): Account[] =>
    signers.nodes
      .filter(
        ({ signerType, status }) => signerType === SignerTypeEnum.Account && status === wanted
      )
      .map(({ signerValue: address }) => new Account({ address }, context));

  return {
    multiSig: new MultiSig({ address: accountId }, context),
    signers: accountsWith(MultiSigSignerStatusEnum.Approved),
    pendingSigners: accountsWith(MultiSigSignerStatusEnum.Authorized),
    requiredSignatures: new BigNumber(signaturesRequired),
    creator: creatorId ? new Identity({ did: creatorId }, context) : null,
    createdAt: middlewareEventToEventIdentifier(createdEvent!),
  };
}

/**
 * @hidden
 */
export function middlewareAssetHolderToAssetHolder(
  middlewareAssetHolder: {
    identityId?: string | undefined;
    number?: number | undefined;
    account?: string | undefined;
  },
  context: Context
): AssetHolder {
  const { account } = middlewareAssetHolder;

  if (account) {
    return new Account({ address: account }, context);
  }
  return middlewarePortfolioToPortfolio(middlewareAssetHolder as MiddlewarePortfolio, context);
}

/**
 * @hidden
 */
export function fundraiserTierToTier(fundraiserTier: PalletStoFundraiserTier): Tier {
  const { total, price, remaining } = fundraiserTier;
  return {
    amount: balanceToBigNumber(total),
    price: balanceToBigNumber(price),
    remaining: balanceToBigNumber(remaining),
  };
}

/**
 * @hidden
 */
export function fundraiserToOfferingDetails(
  fundraiser: PalletStoFundraiser,
  name: Bytes,
  context: Context
): OfferingDetails {
  const {
    creator,
    offeringPortfolio,
    raisingPortfolio,
    raisingAsset,
    tiers: rawTiers,
    venueId,
    start: rawStart,
    end: rawEnd,
    status: rawStatus,
    minimumInvestment: rawMinInvestment,
  } = fundraiser;

  const tiers: Tier[] = [];
  let totalRemaining = new BigNumber(0);
  let totalAmount = new BigNumber(0);
  let totalRemainingValue = new BigNumber(0);

  rawTiers.forEach(rawTier => {
    const tier = fundraiserTierToTier(rawTier);

    tiers.push(tier);
    const { amount, remaining, price } = tier;

    totalAmount = totalAmount.plus(amount);
    totalRemaining = totalRemaining.plus(remaining);
    totalRemainingValue = totalRemainingValue.plus(price.multipliedBy(remaining));
  });

  const start = momentToDate(rawStart);
  const end = rawEnd.isSome ? momentToDate(rawEnd.unwrap()) : null;
  const now = new Date();

  const isStarted = now > start;
  const isExpired = end && now > end;

  const minInvestment = balanceToBigNumber(rawMinInvestment);

  let timing: OfferingTimingStatus = OfferingTimingStatus.NotStarted;
  let balance: OfferingBalanceStatus = OfferingBalanceStatus.Available;
  let sale: OfferingSaleStatus = OfferingSaleStatus.Live;

  if (isExpired) {
    timing = OfferingTimingStatus.Expired;
  } else if (isStarted) {
    timing = OfferingTimingStatus.Started;
  }

  if (totalRemainingValue.isZero()) {
    balance = OfferingBalanceStatus.SoldOut;
  } else if (totalRemainingValue.lt(minInvestment)) {
    balance = OfferingBalanceStatus.Residual;
  }

  if (rawStatus.isClosedEarly) {
    sale = OfferingSaleStatus.ClosedEarly;
  } else if (rawStatus.isClosed) {
    sale = OfferingSaleStatus.Closed;
  } else if (rawStatus.isFrozen) {
    sale = OfferingSaleStatus.Frozen;
  }

  return {
    creator: new Identity({ did: identityIdToString(creator) }, context),
    name: bytesToString(name),
    offeringPortfolio: meshPortfolioIdToPortfolio(offeringPortfolio, context),
    raisingPortfolio: meshPortfolioIdToPortfolio(raisingPortfolio, context),
    raisingCurrency: assetIdToString(raisingAsset),
    tiers,
    venue: new Venue({ id: u64ToBigNumber(venueId) }, context),
    start,
    end,
    status: {
      timing,
      balance,
      sale,
    },
    minInvestment,
    totalAmount,
    totalRemaining,
  };
}

/**
 * @hidden
 */
export function middlewareCorporateActionToCorporateActionParams(
  {
    kind,
    declarationDate,
    details,
    targetIdentities,
    targetTreatment,
    defaultWithholdingTax,
    didWithholdingTax,
  }: MiddlewareCorporateAction,
  context: Context
): CorporateActionParams {
  // the chain counts taxes in parts per million
  const toPercentage = (tax: string | number): BigNumber => new BigNumber(tax).shiftedBy(-4);

  return {
    kind: CorporateActionKind[kind],
    declarationDate: middlewareDateToDate(declarationDate),
    description: details ?? '',
    targets: {
      identities: ((targetIdentities ?? []) as string[]).map(did => new Identity({ did }, context)),
      // the default of the chain: every holder but the ones listed
      treatment: targetTreatment ? TargetTreatment[targetTreatment] : TargetTreatment.Exclude,
    },
    defaultTaxWithholding: toPercentage(defaultWithholdingTax ?? 0),
    taxWithholdings: ((didWithholdingTax ?? []) as { did: string; tax: string }[]).map(
      ({ did, tax }) => ({
        identity: new Identity({ did }, context),
        percentage: toPercentage(tax),
      })
    ),
  };
}

/**
 * @hidden
 */
export function middlewareBallotToCorporateBallotDetails({
  startDate,
  endDate,
  meta,
  rcv,
}: MiddlewareCorporateBallot): CorporateBallotDetails {
  return {
    startDate: middlewareDateToDate(startDate),
    endDate: middlewareDateToDate(endDate),
    meta: meta ? (JSON.parse(meta) as BallotMeta) : { title: '', motions: [] },
    rcv,
  };
}

/**
 * @hidden
 */
export function meshCorporateActionToCorporateActionParams(
  corporateAction: PalletCorporateActionsCorporateAction,
  details: Bytes,
  context: Context
): CorporateActionParams {
  const {
    kind: rawKind,
    declDate,
    targets: { identities, treatment },
    defaultWithholdingTax,
    withholdingTax,
  } = corporateAction;

  let kind: CorporateActionKind;

  if (rawKind.isIssuerNotice) {
    kind = CorporateActionKind.IssuerNotice;
  } else if (rawKind.isPredictableBenefit) {
    kind = CorporateActionKind.PredictableBenefit;
  } else if (rawKind.isUnpredictableBenefit) {
    kind = CorporateActionKind.UnpredictableBenefit;
  } else if (rawKind.isReorganization) {
    kind = CorporateActionKind.Reorganization;
  } else {
    kind = CorporateActionKind.Other;
  }

  const targets = {
    identities: identities.map(
      identityId => new Identity({ did: identityIdToString(identityId) }, context)
    ),
    treatment: treatment.isExclude ? TargetTreatment.Exclude : TargetTreatment.Include,
  };

  const taxWithholdings = withholdingTax.map(([identityId, tax]) => ({
    identity: new Identity({ did: identityIdToString(identityId) }, context),
    percentage: permillToBigNumber(tax),
  }));

  return {
    kind,
    declarationDate: momentToDate(declDate),
    description: bytesToString(details),
    targets,
    defaultTaxWithholding: permillToBigNumber(defaultWithholdingTax),
    taxWithholdings,
  };
}

/**
 * @hidden
 */
export function corporateActionKindToCaKind(
  kind: CorporateActionKind,
  context: Context
): PalletCorporateActionsCaKind {
  return context.createType('PalletCorporateActionsCaKind', kind);
}

/**
 * @hidden
 */
export function checkpointToRecordDateSpec(
  checkpoint: Checkpoint | Date | CheckpointSchedule | null,
  context: Context
): PalletCorporateActionsRecordDateSpec | null {
  if (checkpoint === null) {
    return null;
  }

  let value;

  if (checkpoint instanceof Checkpoint) {
    value = { Existing: bigNumberToU64(checkpoint.id, context) };
  } else if (checkpoint instanceof Date) {
    value = { Scheduled: dateToMoment(checkpoint, context) };
  } else {
    value = { ExistingSchedule: bigNumberToU64(checkpoint.id, context) };
  }

  return context.createType(
    'PalletCorporateActionsRecordDateSpec',
    value
  ) as PalletCorporateActionsRecordDateSpec;
}

/**
 * @hidden
 */
export function targetIdentitiesToCorporateActionTargets(
  targetIdentities: PalletCorporateActionsTargetIdentities,
  context: Context
): CorporateActionTargets {
  const { identities, treatment } = targetIdentities;

  return {
    identities: identities.map(
      identity => new Identity({ did: identityIdToString(identity) }, context)
    ),
    treatment: treatment.isInclude ? TargetTreatment.Include : TargetTreatment.Exclude,
  };
}

/**
 * @hidden
 */
export function targetsToTargetIdentities(
  targets: Omit<CorporateActionTargets, 'identities'> & {
    identities: (string | Identity)[];
  },
  context: Context
): PalletCorporateActionsTargetIdentities {
  const { treatment, identities } = targets;
  const { maxTargetIds } = context.polymeshApi.consts.corporateAction;

  const maxTargets = u32ToBigNumber(maxTargetIds);

  if (maxTargets.lt(targets.identities.length)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Too many target Identities',
      data: {
        maxTargets,
      },
    });
  }

  return context.createType('PalletCorporateActionsTargetIdentities', {
    identities: identities.map(identity => stringToIdentityId(signerToString(identity), context)),
    treatment: context.createType('PalletCorporateActionsTargetTreatment', treatment),
  });
}

/**
 * @hidden
 */
export function caTaxWithholdingsToMeshTaxWithholdings(
  taxWithholdings: InputCorporateActionTaxWithholdings,
  context: Context
): [PolymeshPrimitivesIdentityId, Permill][] {
  assertCaTaxWithholdingsValid(taxWithholdings, context);

  return taxWithholdings.map(({ identity, percentage }) =>
    tuple(
      stringToIdentityId(signerToString(identity), context),
      percentageToPermill(percentage, context)
    )
  );
}

/**
 * @hidden
 */
export function distributionToDividendDistributionParams(
  distribution: PalletCorporateActionsDistribution,
  context: Context
): DividendDistributionParams {
  const {
    from,
    currency,
    perShare,
    amount,
    expiresAt: expiryDate,
    paymentAt: paymentDate,
  } = distribution;

  return {
    origin: meshPortfolioIdToPortfolio(from, context),
    currency: assetIdToString(currency),
    perShare: balanceToBigNumber(perShare),
    maxAmount: balanceToBigNumber(amount),
    expiryDate: expiryDate.isNone ? null : momentToDate(expiryDate.unwrap()),
    paymentDate: momentToDate(paymentDate),
  };
}

/**
 * @hidden
 */
export function corporateActionIdentifierToCaId(
  corporateActionIdentifier: CorporateActionIdentifier,
  context: Context
): PalletCorporateActionsCaId {
  const {
    asset: { id: assetId },
    localId,
  } = corporateActionIdentifier;
  return context.createType('PalletCorporateActionsCaId', {
    assetId: stringToAssetId(assetId, context),
    localId: bigNumberToU32(localId, context),
  });
}

/**
 * @hidden
 */
export function corporateActionParamsToMeshCorporateActionArgs(
  params: {
    asset: FungibleAsset;
    kind: CorporateActionKind;
    declarationDate: Date;
    checkpoint: Date | Checkpoint | CheckpointSchedule | null;
    description: string;
    targets: InputCorporateActionTargets | null;
    defaultTaxWithholding: BigNumber | null;
    taxWithholdings: InputCorporateActionTaxWithholdings | null;
  },
  context: Context
): PalletCorporateActionsInitiateCorporateActionArgs {
  const {
    asset: { id: assetId },
    kind,
    declarationDate,
    checkpoint,
    description,
    targets,
    defaultTaxWithholding,
    taxWithholdings,
  } = params;

  const rawKind = corporateActionKindToCaKind(kind, context);
  const rawDeclDate = dateToMoment(declarationDate, context);
  const rawRecordDate = optionize(checkpointToRecordDateSpec)(checkpoint, context);
  const rawDetails = stringToBytes(description, context);
  const rawTargets = optionize(targetsToTargetIdentities)(targets, context);
  const rawTax = optionize(percentageToPermill)(defaultTaxWithholding, context);
  const rawWithholdings = optionize(caTaxWithholdingsToMeshTaxWithholdings)(
    taxWithholdings,
    context
  );

  return context.createType('PalletCorporateActionsInitiateCorporateActionArgs', {
    assetId: stringToAssetId(assetId, context),
    kind: rawKind,
    declDate: rawDeclDate,
    recordDate: rawRecordDate,
    details: rawDetails,
    targets: rawTargets,
    defaultWithholdingTax: rawTax,
    withholdingTax: rawWithholdings,
  });
}

/**
 * @hidden
 */
export function statisticsOpTypeToStatType(
  args: {
    operationType: PolymeshPrimitivesStatisticsStatOpType;
    claimIssuer?:
      | [PolymeshPrimitivesIdentityClaimClaimType, PolymeshPrimitivesIdentityId]
      | undefined;
  },
  context: Context
): PolymeshPrimitivesStatisticsStatType {
  const { operationType, claimIssuer } = args;
  return context.createType('PolymeshPrimitivesStatisticsStatType', {
    operationType,
    claimIssuer,
  });
}

/**
 * @hidden
 *
 * The chain requires BTreeSets to be sorted, Polkadot.js will shallow sort elements when calling `createType`,
 * however it will not look deeper at claimType. This function works around this short fall by sorting based on `claimType`
 * `createType` built in sorting is relied on otherwise.
 */
export function sortStatsByClaimType(
  stats: PolymeshPrimitivesStatisticsStatType[]
): PolymeshPrimitivesStatisticsStatType[] {
  return [...stats].sort((a, b) => {
    if (a.claimIssuer.isNone && b.claimIssuer.isNone) {
      return 0;
    }
    if (a.claimIssuer.isNone) {
      return 1;
    }
    if (b.claimIssuer.isNone) {
      return -1;
    }

    const [aClaim] = a.claimIssuer.unwrap();
    const [bClaim] = b.claimIssuer.unwrap();
    return aClaim.index - bClaim.index;
  });
}

/**
 * @hidden
 */
export function statisticStatTypesToBtreeStatType(
  stats: PolymeshPrimitivesStatisticsStatType[],
  context: Context
): BTreeSet<PolymeshPrimitivesStatisticsStatType> {
  const sortedStats = sortStatsByClaimType(stats);
  return context.createType(
    'BTreeSet<PolymeshPrimitivesStatisticsStatType>',
    sortedStats
  ) as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatType>;
}

/**
 * @hidden
 */
export function transferConditionsToBtreeTransferConditions(
  conditions: PolymeshPrimitivesTransferComplianceTransferCondition[],
  context: Context
): BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition> {
  return context.createType(
    'BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition>',
    conditions
  ) as unknown as BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition>;
}

/**
 * @hidden
 */
export function keyAndValueToStatUpdate(
  key2: PolymeshPrimitivesStatisticsStat2ndKey,
  value: u128,
  context: Context
): PolymeshPrimitivesStatisticsStatUpdate {
  return context.createType('PolymeshPrimitivesStatisticsStatUpdate', { key2, value });
}

/**
 * @hidden
 */
export function statUpdatesToBtreeStatUpdate(
  statUpdates: PolymeshPrimitivesStatisticsStatUpdate[],
  context: Context
): BTreeSet<PolymeshPrimitivesStatisticsStatUpdate> {
  return context.createType(
    'BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>',
    statUpdates
  ) as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>;
}

/**
 * @hidden
 */
export function meshStatToStatType(rawStat: PolymeshPrimitivesStatisticsStatType): StatType {
  const claimIssuer = rawStat.claimIssuer;
  const type = rawStat.operationType.type;

  if (claimIssuer.isNone) {
    if (type === 'Count') {
      return StatType.Count;
    } else {
      return StatType.Balance;
    }
  }

  if (type === 'Count') {
    return StatType.ScopedCount;
  } else {
    return StatType.ScopedBalance;
  }
}

/**
 * @hidden
 */
export function statTypeToStatOpType(
  type: StatType,
  context: Context
): PolymeshPrimitivesStatisticsStatOpType {
  if (type === StatType.Count || type === StatType.ScopedCount) {
    return context.createType('PolymeshPrimitivesStatisticsStatOpType', StatType.Count);
  }
  return context.createType('PolymeshPrimitivesStatisticsStatOpType', StatType.Balance);
}

/**
 * @hidden
 */
export function transferRestrictionTypeToStatOpType(
  type: TransferRestrictionType,
  context: Context
): PolymeshPrimitivesStatisticsStatOpType {
  if (type === TransferRestrictionType.Count || type === TransferRestrictionType.ClaimCount) {
    return context.createType('PolymeshPrimitivesStatisticsStatOpType', StatType.Count);
  }

  return context.createType('PolymeshPrimitivesStatisticsStatOpType', StatType.Balance);
}

/**
 * Scoped stats are a map of maps, e.g. Jurisdiction has a counter for each CountryCode. a 2ndKey specifies what Country count to use
 * @hidden
 */
export function createStat2ndKey(
  type: 'NoClaimStat' | StatClaimType,
  context: Context,
  claimStat?: 'yes' | 'no' | CountryCode | undefined
): PolymeshPrimitivesStatisticsStat2ndKey {
  if (type === 'NoClaimStat') {
    return context.createType('PolymeshPrimitivesStatisticsStat2ndKey', type);
  } else {
    let value;
    if (claimStat === 'yes') {
      value = true;
    } else if (claimStat === 'no') {
      value = false;
    } else {
      value = claimStat;
    }
    return context.createType('PolymeshPrimitivesStatisticsStat2ndKey', {
      claim: { [type]: value },
    });
  }
}

/**
 * @hidden
 * The chain requires BTreeSets to be sorted. While polkadot.js createType will provide shallow sorting
 * it fails to consider the nested CountryCode values. This works around the shortfall, but relies on `createType`
 * sorting for otherwise
 */
export function sortTransferRestrictionByClaimValue(
  conditions: PolymeshPrimitivesTransferComplianceTransferCondition[]
): PolymeshPrimitivesTransferComplianceTransferCondition[] {
  const getJurisdictionValue = (
    condition: PolymeshPrimitivesTransferComplianceTransferCondition
  ): Option<PolymeshPrimitivesJurisdictionCountryCode> | undefined => {
    const { isClaimCount, isClaimOwnership } = condition;
    if (isClaimCount) {
      if (!condition.asClaimCount[0].isJurisdiction) {
        return undefined;
      } else {
        return condition.asClaimCount[0].asJurisdiction;
      }
    } else if (isClaimOwnership) {
      if (!condition.asClaimOwnership[0].isJurisdiction) {
        return undefined;
      }
      return condition.asClaimOwnership[0].asJurisdiction;
    } else {
      return undefined;
    }
  };

  return [...conditions].sort((a, b) => {
    const aClaim = getJurisdictionValue(a);
    if (!aClaim) {
      return 1;
    }
    const bClaim = getJurisdictionValue(b);
    if (!bClaim) {
      return -1;
    }

    if (aClaim.isNone && bClaim.isNone) {
      return 0;
    }
    if (aClaim.isNone) {
      return -1;
    }
    if (bClaim.isNone) {
      return 1;
    }
    const aCode = meshCountryCodeToCountryCode(aClaim.unwrap());
    const bCode = meshCountryCodeToCountryCode(bClaim.unwrap());

    const countryOrder = Object.values(CountryCode);
    return countryOrder.indexOf(aCode) - countryOrder.indexOf(bCode);
  });
}

/**
 * @hidden
 */
export function complianceConditionsToBtreeSet(
  conditions: PolymeshPrimitivesTransferComplianceTransferCondition[],
  context: Context
): BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition> {
  const sortedConditions = sortTransferRestrictionByClaimValue(conditions);
  return context.createType(
    'BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition>',
    sortedConditions
  ) as unknown as BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition>;
}

/**
 * @hidden
 */
export function toExemptKey(
  rawAssetId: PolymeshPrimitivesAssetAssetId,
  op: PolymeshPrimitivesStatisticsStatOpType,
  claimType?: ClaimType | undefined
): ExemptKey {
  return { assetId: rawAssetId, op, claimType };
}

/**
 * @hidden
 */
export function claimCountStatInputToStatUpdates(
  args: ClaimCountStatInput,
  context: Context
): BTreeSet<PolymeshPrimitivesStatisticsStatUpdate> {
  const { value, claimType: type } = args;

  if (!value) {
    // Return empty BTreeSet if no value provided
    return statUpdatesToBtreeStatUpdate([], context);
  }

  let updateArgs;

  if (type === ClaimType.Jurisdiction) {
    updateArgs = value.map(({ countryCode, count }) => {
      const rawSecondKey = createStat2ndKey(type, context, countryCode);
      return keyAndValueToStatUpdate(rawSecondKey, bigNumberToU128(count, context), context);
    });
  } else {
    let yes, no;
    if (type === ClaimType.Accredited) {
      ({ accredited: yes, nonAccredited: no } = value);
    } else {
      ({ affiliate: yes, nonAffiliate: no } = value);
    }
    const yes2ndKey = createStat2ndKey(type, context, 'yes');
    const yesCount = bigNumberToU128(yes, context);
    const no2ndKey = createStat2ndKey(type, context, 'no');
    const noCount = bigNumberToU128(no, context);
    updateArgs = [
      keyAndValueToStatUpdate(yes2ndKey, yesCount, context),
      keyAndValueToStatUpdate(no2ndKey, noCount, context),
    ];
  }
  return statUpdatesToBtreeStatUpdate(updateArgs, context);
}

/**
 * @hidden
 * transforms a non scoped count stat to a StatUpdate type
 */
export function countStatInputToStatUpdates(
  args: AddCountStatInput,
  context: Context
): BTreeSet<PolymeshPrimitivesStatisticsStatUpdate> {
  const { count } = args;

  if (!count) {
    // Return empty BTreeSet if no count provided
    return statUpdatesToBtreeStatUpdate([], context);
  }

  const secondKey = createStat2ndKey('NoClaimStat', context);
  const stat = keyAndValueToStatUpdate(secondKey, bigNumberToU128(count, context), context);
  return statUpdatesToBtreeStatUpdate([stat], context);
}

/**
 * @hidden
 * transforms a non scoped balance stat to a StatUpdate type
 */
export function balanceStatInputToStatUpdates(
  args: AddBalanceStatInput,
  context: Context
): BTreeSet<PolymeshPrimitivesStatisticsStatUpdate> {
  const { balance } = args;

  if (!balance) {
    // Return empty BTreeSet if no balance provided
    return statUpdatesToBtreeStatUpdate([], context);
  }

  const secondKey = createStat2ndKey('NoClaimStat', context);
  const rawBalance = bigNumberToBalance(balance, context);
  const rawValue = context.createType('u128', rawBalance.toString());
  const stat = keyAndValueToStatUpdate(secondKey, rawValue, context);
  return statUpdatesToBtreeStatUpdate([stat], context);
}

/**
 * @hidden
 * transforms a scoped balance stat to a StatUpdate type
 */
export function claimBalanceStatInputToStatUpdates(
  args: ClaimBalanceStatInput,
  context: Context
): BTreeSet<PolymeshPrimitivesStatisticsStatUpdate> {
  const { value, claimType: type } = args;

  if (!value) {
    // Return empty BTreeSet if no value provided
    return statUpdatesToBtreeStatUpdate([], context);
  }

  let updateArgs;

  if (type === ClaimType.Jurisdiction) {
    updateArgs = value.map(({ countryCode, balance }) => {
      const rawSecondKey = createStat2ndKey(type, context, countryCode);
      const rawBalance = bigNumberToBalance(balance, context);
      const rawValue = context.createType('u128', rawBalance.toString());
      return keyAndValueToStatUpdate(rawSecondKey, rawValue, context);
    });
  } else {
    let yes, no;
    if (type === ClaimType.Accredited) {
      ({ accredited: yes, nonAccredited: no } = value);
    } else {
      ({ affiliate: yes, nonAffiliate: no } = value);
    }
    const yes2ndKey = createStat2ndKey(type, context, 'yes');
    const yesBalance = bigNumberToBalance(yes, context);
    const yesValue = context.createType('u128', yesBalance.toString());
    const no2ndKey = createStat2ndKey(type, context, 'no');
    const noBalance = bigNumberToBalance(no, context);
    const noValue = context.createType('u128', noBalance.toString());
    updateArgs = [
      keyAndValueToStatUpdate(yes2ndKey, yesValue, context),
      keyAndValueToStatUpdate(no2ndKey, noValue, context),
    ];
  }
  return statUpdatesToBtreeStatUpdate(updateArgs, context);
}

/**
 * @hidden
 */
export function inputStatTypeToMeshStatType(
  input: InputStatType,
  context: Context
): PolymeshPrimitivesStatisticsStatType {
  const { type } = input;
  const op = statTypeToStatOpType(type, context);
  let claimIssuer;
  if (type === StatType.ScopedCount || type === StatType.ScopedBalance) {
    claimIssuer = claimIssuerToMeshClaimIssuer(input.claimIssuer, context);
  }
  return statisticsOpTypeToStatType(
    { operationType: op, ...(claimIssuer ? { claimIssuer } : {}) },
    context
  );
}

/**
 * @hidden
 * Converts stat params to InputStatType and then to mesh stat type
 */
export function statParamsToMeshStatType(
  stat:
    | AddCountStatParams
    | AddBalanceStatParams
    | AddClaimCountStatParams
    | AddClaimBalanceStatParams,
  context: Context
): PolymeshPrimitivesStatisticsStatType {
  const { type } = stat;
  const inputStatType =
    type === StatType.ScopedCount || type === StatType.ScopedBalance
      ? { type, claimIssuer: { issuer: stat.issuer, claimType: stat.claimType } }
      : { type };
  return inputStatTypeToMeshStatType(inputStatType, context);
}

/**
 * @hidden
 */
export function meshProposalStateToProposalStatus(
  status: PolymeshPrimitivesMultisigProposalState
): ProposalStatus {
  let expiry;
  const { type } = status;
  switch (type) {
    case 'Active':
      expiry = optionize(momentToDate)(status.asActive.until.unwrapOr(null));
      if (!expiry || expiry > new Date()) {
        return ProposalStatus.Active;
      } else {
        return ProposalStatus.Expired;
      }
    case 'ExecutionSuccessful':
      return ProposalStatus.Successful;
    case 'ExecutionFailed':
      return ProposalStatus.Failed;
    case 'Rejected':
      return ProposalStatus.Rejected;
    default:
      throw new UnreachableCaseError(type);
  }
}

/**
 * @hidden
 */
export function metadataSpecToMeshMetadataSpec(
  specs: MetadataSpec,
  context: Context
): PolymeshPrimitivesAssetMetadataAssetMetadataSpec {
  const { url, description, typeDef } = specs;

  const {
    polymeshApi: {
      consts: {
        asset: { assetMetadataTypeDefMaxLength },
      },
    },
  } = context;

  const metadataTypeDefMaxLength = u32ToBigNumber(assetMetadataTypeDefMaxLength);

  if (typeDef && metadataTypeDefMaxLength.lt(typeDef.length)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: '"typeDef" length exceeded for given Asset Metadata spec',
      data: {
        maxLength: metadataTypeDefMaxLength,
      },
    });
  }

  return context.createType('PolymeshPrimitivesAssetMetadataAssetMetadataSpec', {
    url: optionize(stringToBytes)(url, context),
    description: optionize(stringToBytes)(description, context),
    typeDef: optionize(stringToBytes)(typeDef, context),
  });
}

/**
 * @hidden
 */
export function meshMetadataSpecToMetadataSpec(
  rawSpecs?: Option<PolymeshPrimitivesAssetMetadataAssetMetadataSpec>
): MetadataSpec {
  const specs: MetadataSpec = {};

  if (rawSpecs?.isSome) {
    const { url: rawUrl, description: rawDescription, typeDef: rawTypeDef } = rawSpecs.unwrap();

    if (rawUrl.isSome) {
      specs.url = bytesToString(rawUrl.unwrap());
    }

    if (rawDescription.isSome) {
      specs.description = bytesToString(rawDescription.unwrap());
    }

    if (rawTypeDef.isSome) {
      specs.typeDef = bytesToString(rawTypeDef.unwrap());
    }
  }
  return specs;
}

/**
 * @hidden
 */
export function metadataToMeshMetadataKey(
  type: MetadataType,
  id: BigNumber,
  context: Context
): PolymeshPrimitivesAssetMetadataAssetMetadataKey {
  const rawId = bigNumberToU64(id, context);

  let metadataKey;
  if (type === MetadataType.Local) {
    metadataKey = { Local: rawId };
  } else {
    metadataKey = { Global: rawId };
  }

  return context.createType('PolymeshPrimitivesAssetMetadataAssetMetadataKey', metadataKey);
}

/**
 * @hidden
 */
export function meshMetadataValueToMetadataValue(
  rawValue: Option<Bytes>,
  rawDetails: Option<PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail>
): MetadataValue {
  if (rawValue.isNone) {
    return {
      value: undefined,
      lockStatus: undefined,
    };
  }

  let metadataValue: MetadataValue = {
    value: bytesToString(rawValue.unwrap()),
    lockStatus: MetadataLockStatus.Unlocked,
    expiry: null,
  };

  if (rawDetails.isSome) {
    const { lockStatus: rawLockStatus, expire } = rawDetails.unwrap();

    metadataValue = { ...metadataValue, expiry: optionize(momentToDate)(expire.unwrapOr(null)) };

    if (rawLockStatus.isLocked) {
      metadataValue = { ...metadataValue, lockStatus: MetadataLockStatus.Locked };
    }

    if (rawLockStatus.isLockedUntil) {
      metadataValue = {
        ...metadataValue,
        lockStatus: MetadataLockStatus.LockedUntil,
        lockedUntil: momentToDate(rawLockStatus.asLockedUntil),
      };
    }
  }
  return metadataValue;
}

/**
 * @hidden
 */
export function metadataValueToMeshMetadataValue(value: string, context: Context): Bytes {
  const {
    polymeshApi: {
      consts: {
        asset: { assetMetadataValueMaxLength },
      },
    },
  } = context;

  const metadataValueMaxLength = u32ToBigNumber(assetMetadataValueMaxLength);

  if (metadataValueMaxLength.lt(value.length)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Asset Metadata value length exceeded',
      data: {
        maxLength: metadataValueMaxLength,
      },
    });
  }
  return stringToBytes(value, context);
}

/**
 * @hidden
 */
export function metadataValueDetailToMeshMetadataValueDetail(
  details: MetadataValueDetails,
  context: Context
): PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail {
  const { lockStatus, expiry } = details;

  let meshLockStatus;
  if (lockStatus === MetadataLockStatus.LockedUntil) {
    const { lockedUntil } = details;

    if (lockedUntil < new Date()) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'Locked until date must be in the future',
      });
    }

    meshLockStatus = { LockedUntil: dateToMoment(lockedUntil, context) };
  } else {
    meshLockStatus = lockStatus;
  }

  if (expiry && expiry < new Date()) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Expiry date must be in the future',
    });
  }

  return context.createType('PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail', {
    expire: optionize(dateToMoment)(expiry, context),
    lockStatus: meshLockStatus,
  });
}

/**
 * @hidden
 */
export function instructionMemoToString(value: U8aFixed): string {
  return removePadding(hexToString(value.toString()));
}

/**
 * @hidden
 *
 * The id the middleware stores a portfolio under: `<did>/<number>`, the default portfolio being
 *   number 0. The reverse of `portfolioIdStringToPortfolio`
 */
export function portfolioToMiddlewarePortfolioId(
  identityId: string,
  portfolioNumber?: BigNumber | number
): string {
  return `${identityId}/${portfolioNumber?.toString() ?? '0'}`;
}

/**
 * @hidden
 *
 * The middleware column a holder is stored under: a portfolio by `<did>/<number>`, an Account by
 *   its address
 *
 * @throws if a hex string is not a 32-byte DID
 */
export function assetHolderLikeToMiddlewareHolder(
  value: AssetHolderLike,
  context: Context
): { portfolioId: string } | { accountId: string } {
  // a hex string is read as an Identity's default portfolio, so only a 32-byte DID can be one
  if (typeof value === 'string' && hexHasPrefix(value) && !/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        "A hex string is read as an Identity's default portfolio, so it must be a 32-byte DID. An Ethereum Account must be passed as an Account",
      data: { value },
    });
  }

  const holder = assetHolderLikeToAssetHolder(value, context);

  if (holder instanceof Account) {
    return { accountId: holder.address };
  }

  const { did, number } = portfolioToPortfolioId(holder);

  return { portfolioId: portfolioToMiddlewarePortfolioId(did, number) };
}

/**
 * @hidden
 */
export function portfolioIdStringToPortfolio(id: string): MiddlewarePortfolio {
  const [identityId, number] = id.split('/');

  return { identityId, number: parseInt(number!, 10) } as MiddlewarePortfolio;
}

/**
 * @hidden
 */
export function middlewareSideToAssetHolder(
  portfolioId: string | null | undefined,
  accountId: string | null | undefined,
  context: Context
): AssetHolder {
  // a side of a leg or a movement is an Account when the middleware names one, and otherwise a
  // portfolio (`<did>/<number>`)
  if (accountId) {
    return middlewareAssetHolderToAssetHolder({ account: accountId }, context);
  }

  if (!portfolioId) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The middleware returned a transfer side with neither a portfolio nor an Account',
    });
  }

  return middlewareAssetHolderToAssetHolder(portfolioIdStringToPortfolio(portfolioId), context);
}

/**
 * @hidden
 */
export function middlewareLegToLeg(leg: MiddlewareLeg, context: Context): Leg {
  const {
    legType,
    fromId,
    fromPortfolioId,
    fromAccountId,
    toId,
    toPortfolioId,
    toAccountId,
    assetId,
    ticker,
    nftIds,
    amount,
  } = leg;

  if (legType === LegTypeEnum.Fungible) {
    return {
      asset: new FungibleAsset({ assetId: getAssetIdFromMiddleware(assetId) }, context),
      amount: new BigNumber(amount).shiftedBy(-6),
      from: middlewareSideToAssetHolder(fromPortfolioId, fromAccountId, context),
      to: middlewareSideToAssetHolder(toPortfolioId, toAccountId, context),
    };
  }

  if (legType === LegTypeEnum.NonFungible) {
    const id = getAssetIdFromMiddleware(assetId);
    return {
      from: middlewareSideToAssetHolder(fromPortfolioId, fromAccountId, context),
      to: middlewareSideToAssetHolder(toPortfolioId, toAccountId, context),
      nfts: (nftIds as string[]).map(
        nftId => new Nft({ assetId: id, id: new BigNumber(nftId) }, context)
      ),
      asset: new NftCollection({ assetId: id }, context),
    };
  }

  // presume off chain
  return {
    from: new Identity({ did: fromId! }, context),
    to: new Identity({ did: toId! }, context),
    asset: ticker!,
    offChainAmount: new BigNumber(amount).shiftedBy(-6),
  };
}

/**
 * @hidden
 */
export function middlewareAffirmStatusToAffirmationStatus(
  status: AffirmStatusEnum
): AffirmationStatus {
  const affirmStatusMap = {
    [AffirmStatusEnum.Affirmed]: AffirmationStatus.Affirmed,
    [AffirmStatusEnum.Pending]: AffirmationStatus.Pending,
  };
  return affirmStatusMap[status];
}

/**
 * @hidden
 */
export function middlewareInstructionStatusToInstructionStatus(
  status: InstructionStatusEnum
): InstructionStatus {
  const middlewareStatusToInstructionStatusMap = {
    [InstructionStatusEnum.Created]: InstructionStatus.Pending,
    [InstructionStatusEnum.Executed]: InstructionStatus.Success,
    [InstructionStatusEnum.Rejected]: InstructionStatus.Rejected,
    [InstructionStatusEnum.Failed]: InstructionStatus.Failed,
    [InstructionStatusEnum.Locked]: InstructionStatus.LockedForExecution,
  };

  return middlewareStatusToInstructionStatusMap[status];
}

/**
 * @hidden
 */
export function middlewareInstructionToInstructionEndCondition(
  instruction: MiddlewareInstruction
): InstructionEndCondition {
  const { type, endBlock, endAfterBlock } = instruction;

  let typeDetails: InstructionEndCondition;

  if (type === InstructionTypeEnum.SettleManual) {
    typeDetails = {
      type: InstructionType.SettleManual,
      endAfterBlock: new BigNumber(endAfterBlock!),
    };
  } else if (type === InstructionTypeEnum.SettleOnBlock) {
    typeDetails = {
      type: InstructionType.SettleOnBlock,
      endBlock: new BigNumber(endBlock!),
    };
  } else if (type === InstructionTypeEnum.SettleAfterLock) {
    typeDetails = {
      type: InstructionType.SettleAfterLock,
    };
  } else {
    typeDetails = {
      type: InstructionType.SettleOnAffirmation,
    };
  }

  return typeDetails;
}

/**
 * @hidden
 */
export function middlewareAffirmationToInstructionAffirmation(
  affirmation: Pick<
    MiddlewareInstructionAffirmation,
    'identityId' | 'accountId' | 'portfolioId' | 'status'
  >,
  context: Context
): InstructionAffirmation {
  const { identityId, accountId, portfolioId } = affirmation;
  const status = middlewareAffirmStatusToAffirmationStatus(affirmation.status);

  if (accountId) {
    return { party: new Account({ address: accountId }, context), status };
  }

  // a claimed off-chain receipt is affirmed by an Identity, with no Account or portfolio
  return {
    party: new Identity({ did: identityId }, context),
    ...(portfolioId
      ? {
          portfolio: middlewarePortfolioToPortfolio(
            portfolioIdStringToPortfolio(portfolioId),
            context
          ),
        }
      : {}),
    status,
  };
}

/**
 * @hidden
 *
 * The affirmation of each of an Instruction's mediators. One with no affirmation in the middleware
 *   has not affirmed
 */
export function middlewareAffirmationsToMediatorAffirmations(
  mediators: string[],
  affirmations: Pick<MiddlewareInstructionAffirmation, 'identityId' | 'status' | 'expiry'>[],
  context: Context
): MediatorAffirmation[] {
  return mediators.map(did => {
    const affirmation = affirmations.find(({ identityId }) => identityId === did);

    return {
      identity: new Identity({ did }, context),
      status: affirmation
        ? middlewareAffirmStatusToAffirmationStatus(affirmation.status)
        : AffirmationStatus.Pending,
      expiry: affirmation?.expiry ? middlewareDateToDate(affirmation.expiry) : undefined,
    };
  });
}

/**
 * @hidden
 */
export function middlewareFailureReasonToInstructionFailureReason(
  // the middleware's type for a JSON column is `any`
  failureReason?: { errorType: string; details?: string | null } | null
): InstructionFailureReason | null {
  return failureReason
    ? { errorType: failureReason.errorType, details: failureReason.details || null }
    : null;
}

/**
 * @hidden
 */
export function middlewareInstructionEventToHistoricInstructionEvent(
  instructionEvent: MiddlewareInstructionEvent,
  context: Context
): HistoricInstructionEvent {
  const {
    event,
    identityId,
    signerId,
    portfolioId,
    accountId,
    offChainReceipt,
    failureReason,
    createdEvent,
  } = instructionEvent;

  return {
    eventId: event,
    identity: identityId ? new Identity({ did: identityId }, context) : null,
    signer: signerId ? new Account({ address: signerId }, context) : null,
    holder:
      portfolioId || accountId
        ? middlewareSideToAssetHolder(portfolioId, accountId, context)
        : null,
    offChainReceipt: offChainReceipt
      ? {
          // a leg's id is `<instruction>/<leg index>`
          legId: new BigNumber(offChainReceipt.legId!.split('/')[1]!),
          uid: new BigNumber(offChainReceipt.uid),
          signer: new Account({ address: offChainReceipt.signerId }, context),
        }
      : null,
    failureReason: middlewareFailureReasonToInstructionFailureReason(failureReason),
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    event: middlewareEventToEventIdentifier(createdEvent!),
  };
}

/**
 * @hidden
 */
export function middlewareInstructionToHistoricInstruction(
  instruction: MiddlewareInstruction,
  context: Context
): HistoricInstruction {
  /* eslint-disable @typescript-eslint/no-non-null-assertion */
  const {
    id: instructionId,
    status,
    tradeDate,
    valueDate,
    legs: { nodes: legs },
    memo,
    createdEvent,
    venueId,
    mediators,
    affirmations: { nodes: affirmations },
    failureReason,
  } = instruction;
  const { blockId, hash, datetime } = createdEvent!.block!;

  const holderAffirmations = affirmations.filter(({ isMediator }) => !isMediator);
  // the sides of an off-chain leg have no affirmation, and a receipt can be claimed by anyone
  const parties = new Set([
    // the middleware has no Identity for an Account it can't resolve to one
    ...legs.flatMap(({ fromId, toId }) => [fromId, toId]).filter((did): did is string => !!did),
    ...holderAffirmations.map(({ identityId }) => identityId),
  ]);

  return {
    id: new BigNumber(instructionId),
    blockNumber: new BigNumber(blockId),
    blockHash: hash,
    status,
    tradeDate: tradeDate ? middlewareDateToDate(tradeDate) : null,
    valueDate: valueDate ? middlewareDateToDate(valueDate) : null,
    ...middlewareInstructionToInstructionEndCondition(instruction),
    memo: memo ?? null,
    venueId: venueId ? new BigNumber(venueId) : undefined,
    createdAt: middlewareDateToDate(datetime),
    legs: legs.map(leg => middlewareLegToLeg(leg, context)),
    parties: [...parties].map(did => new Identity({ did }, context)),
    affirmations: holderAffirmations.map(affirmation =>
      middlewareAffirmationToInstructionAffirmation(affirmation, context)
    ),
    mediators: middlewareAffirmationsToMediatorAffirmations(
      mediators as string[],
      affirmations.filter(({ isMediator }) => isMediator),
      context
    ),
    failureReason: middlewareFailureReasonToInstructionFailureReason(failureReason),
  };
  /* eslint-enable @typescript-eslint/no-non-null-assertion */
}
/**
 * @hidden
 */
export function expiryToMoment(expiry: Date | undefined, context: Context): Moment | null {
  if (expiry && expiry <= new Date()) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Expiry date must be in the future',
    });
  }

  return optionize(dateToMoment)(expiry, context);
}

/**
 * @hidden
 *
 * The middleware keeps the chain's name of a known type, which is not the SDK's for a REIT
 */
function middlewareAssetTypeToAssetType(type: string | null | undefined): string {
  return type === 'REIT' ? KnownAssetType.Reit : type ?? '';
}

/**
 * @hidden
 */
export function middlewareAssetToAssetSummary(
  {
    id,
    name,
    ticker,
    type,
    isNftCollection,
    isDivisible,
    isFrozen,
    ownerId,
    totalSupply,
  }: MiddlewareAsset,
  context: Context
): AssetSummary {
  const assetId = getAssetIdFromMiddleware(id);
  const rawSupply = new BigNumber(totalSupply);

  return {
    asset: isNftCollection
      ? new NftCollection({ assetId }, context)
      : new FungibleAsset({ assetId }, context),
    name: name ?? '',
    ticker: ticker ?? null,
    assetType: middlewareAssetTypeToAssetType(type),
    nonFungible: isNftCollection,
    isDivisible,
    isFrozen,
    owner: new Identity({ did: ownerId }, context),
    // the middleware counts whole NFTs for a collection, and micro units for a fungible Asset
    totalSupply: isNftCollection ? rawSupply : rawSupply.shiftedBy(-6),
  };
}

/**
 * @hidden
 */
export function middlewareHoldingToAssetHolding(
  { holderKind, portfolioId, accountId, identityId, amount, frozen, frozenSince }: Holding,
  context: Context
): AssetHolding {
  const isAccount = holderKind === HolderKind.Account;
  const holderId = isAccount ? accountId : portfolioId;

  if (!holderId) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: `The middleware returned a holding with no ${
        isAccount ? 'Account' : 'portfolio'
      } for its holder kind`,
      data: { holderKind, portfolioId, accountId, identityId },
    });
  }

  return {
    holder: isAccount
      ? new Account({ address: holderId }, context)
      : middlewarePortfolioToPortfolio(portfolioIdStringToPortfolio(holderId), context),
    identity: identityId ? new Identity({ did: identityId }, context) : null,
    amount: new BigNumber(amount).shiftedBy(-6),
    frozen: new BigNumber(frozen).shiftedBy(-6),
    frozenSince: frozenSince ? middlewareDateToDate(frozenSince) : null,
  };
}

/**
 * @hidden
 *
 * The NFT an approval row is for: its id is `<asset id>/<nft id>`, the NFT's padded with zeros
 */
export function middlewareApprovalToNft(id: string, assetId: string, context: Context): Nft {
  return new Nft(
    {
      id: new BigNumber(id.slice(id.indexOf('/') + 1)),
      assetId: getAssetIdFromMiddleware(assetId),
    },
    context
  );
}

/**
 * @hidden
 */
export function middlewareAllowanceToReceivedApproval(
  { assetId, ownerId, amount, totalSpent, approvedEvent }: MiddlewareAssetAllowance,
  context: Context
): ReceivedApproval {
  const rawAmount = new BigNumber(amount);

  return {
    type: ReceivedApprovalType.Allowance,
    asset: new FungibleAsset({ assetId: getAssetIdFromMiddleware(assetId) }, context),
    owner: new Account({ address: ownerId }, context),
    amount: rawAmount.shiftedBy(-6),
    unlimited: rawAmount.eq(UNLIMITED_ALLOWANCE),
    totalSpent: new BigNumber(totalSpent).shiftedBy(-6),
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    approvedAt: middlewareEventToEventIdentifier(approvedEvent!),
  };
}

/**
 * @hidden
 * Note: currently only supports fungible legs
 */
export function middlewarePortfolioDataToPortfolio(
  data: {
    did: string;
    kind: { default: null } | { user: number };
  },
  context: Context
): DefaultPortfolio | NumberedPortfolio {
  const { did, kind } = data;

  if ('default' in kind) {
    return new DefaultPortfolio({ did }, context);
  }
  return new NumberedPortfolio({ did, id: new BigNumber(kind.user) }, context);
}

/**
 * @hidden
 */
export function legToFungibleLeg(
  leg: {
    sender: PolymeshPrimitivesAssetAssetHolder;
    receiver: PolymeshPrimitivesAssetAssetHolder;
    amount: Balance;
  } & MeshTickerOrAssetId,
  context: Context
): PolymeshPrimitivesSettlementLeg {
  return context.createType('PolymeshPrimitivesSettlementLeg', { Fungible: leg });
}

/**
 * @hidden
 */
export function legToNonFungibleLeg(
  leg: {
    sender: PolymeshPrimitivesAssetAssetHolder;
    receiver: PolymeshPrimitivesAssetAssetHolder;
    nfts: PolymeshPrimitivesNftNfTs;
  },
  context: Context
): PolymeshPrimitivesSettlementLeg {
  return context.createType('PolymeshPrimitivesSettlementLeg', { NonFungible: leg });
}

/**
 * @hidden
 */
export function legToOffChainLeg(
  leg: {
    senderIdentity: PolymeshPrimitivesIdentityId;
    receiverIdentity: PolymeshPrimitivesIdentityId;
    ticker: PolymeshPrimitivesTicker;
    amount: Balance;
  },
  context: Context
): PolymeshPrimitivesSettlementLeg {
  return context.createType('PolymeshPrimitivesSettlementLeg', { OffChain: leg });
}

/**
 * @hidden
 *
 * Rows created before the chain had Asset IDs hold the 12 byte ticker of the Asset instead of its ID
 */
export function isLegacyTickerHex(value: string): boolean {
  return /^0x[0-9a-fA-F]{24}$/.test(value);
}

/**
 * @hidden
 *
 * The Asset ID the chain gave to the Asset of a ticker when Asset IDs were introduced. The chain
 *   derived it from the ticker alone (the first 16 bytes of the blake2 hash of `legacy_ticker`
 *   followed by the 12 byte ticker, marked as a version 8 UUID), so it can be computed with no read
 *   of the chain, and it holds for tickers that have been unlinked from their Asset since
 *
 * @param tickerHex - the 12 byte ticker, as a hex string
 */
export function legacyTickerToAssetId(tickerHex: string): string {
  const rawBytes = blake2AsU8a(u8aConcat(stringToU8a('legacy_ticker'), hexToU8a(tickerHex)), 128);

  // override the version bits to make it a valid v8 UUID
  rawBytes[6] = (rawBytes[6]! & 0x0f) | 0x80;
  // set the RFC4122 variant (bits 10xx)
  rawBytes[8] = (rawBytes[8]! & 0x3f) | 0x80;

  return hexToUuid(u8aToHex(rawBytes));
}

/**
 * @hidden
 *
 * Read the Asset ID of an authorization row. An Asset ID is read as is, and a legacy ticker is
 *   given the Asset ID that the chain derived from it
 */
export function middlewareAssetValueToAssetId(value: string): string {
  return isLegacyTickerHex(value) ? legacyTickerToAssetId(value) : getAssetIdFromMiddleware(value);
}

/**
 * @hidden
 */
export function middlewareAgentGroupDataToPermissionGroup(
  middlewareAssetId: string,
  agentGroup: Record<string, null | number>,
  context: Context
): KnownPermissionGroup | CustomPermissionGroup {
  const asset = middlewareAssetValueToAssetId(middlewareAssetId);

  let permissionGroupIdentifier: PermissionGroupIdentifier;
  if ('full' in agentGroup) {
    permissionGroupIdentifier = PermissionGroupType.Full;
  } else if ('exceptMeta' in agentGroup) {
    permissionGroupIdentifier = PermissionGroupType.ExceptMeta;
  } else if ('polymeshV1CAA' in agentGroup) {
    permissionGroupIdentifier = PermissionGroupType.PolymeshV1Caa;
  } else if ('polymeshV1PIA' in agentGroup) {
    permissionGroupIdentifier = PermissionGroupType.PolymeshV1Pia;
  } else {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    permissionGroupIdentifier = { custom: new BigNumber(agentGroup.custom!) };
  }

  return assemblePermissionGroup(permissionGroupIdentifier, asset, context);
}

/**
 * @hidden
 */
function middlewareExtrinsicPermissionsDataToTransactionPermissions(
  permissions: MiddlewarePermissions
): TransactionPermissions | null {
  const isLegacy = isMiddlewareV6Extrinsic(permissions);

  let extrinsicType: PermissionType = 'nullish' as unknown as PermissionType;
  let rawPallets;
  if ('these' in permissions) {
    extrinsicType = PermissionType.Include;
    rawPallets = permissions.these;
  } else if ('except' in permissions) {
    extrinsicType = PermissionType.Exclude;
    rawPallets = permissions.except;
  }

  if (!rawPallets) {
    return null;
  }

  let pallets: {
    palletName: string;
    dispatchableNames: Record<string, string[]>;
  }[] = rawPallets;

  if (!isLegacy) {
    pallets = [];

    // the 7.0 form, which the middleware uses for every row, keys each pallet by name, with the
    // pallet's extrinsics as `these`, `except` or `whole`
    for (const [key, rawBody] of Object.entries(rawPallets)) {
      const { extrinsics } = rawBody as unknown as { extrinsics: ExtrinsicGroup };

      if ('these' in extrinsics && extrinsics.these) {
        pallets.push({ palletName: key, dispatchableNames: { these: extrinsics.these } });
      } else if ('except' in extrinsics && extrinsics.except) {
        pallets.push({ palletName: key, dispatchableNames: { except: extrinsics.except } });
      } else {
        pallets.push({ palletName: key, dispatchableNames: {} });
      }
    }
  }

  let txValues: (ModuleName | TxTag)[] = [];
  let exceptions: TxTag[] = [];

  pallets.forEach(({ palletName, dispatchableNames }) => {
    const moduleName = stringLowerFirst(coerceHexToString(palletName));
    if ('except' in dispatchableNames) {
      const dispatchables = [...dispatchableNames.except!];
      exceptions = [
        ...exceptions,
        ...dispatchables.map(name => formatTxTag(coerceHexToString(name), moduleName)),
      ];
      txValues = [...txValues, moduleName as ModuleName];
    } else if ('these' in dispatchableNames) {
      const dispatchables = [...dispatchableNames.these!];
      txValues = [
        ...txValues,
        ...dispatchables.map(name => formatTxTag(coerceHexToString(name), moduleName)),
      ];
    } else {
      txValues = [...txValues, moduleName as ModuleName];
    }
  });

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const result = {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    type: extrinsicType!,
    values: txValues,
  };

  return exceptions.length ? { ...result, exceptions } : result;
}

/**
 * @hidden
 */
export function datesToScheduleCheckpoints(
  points: Date[],
  context: Context
): PolymeshPrimitivesCheckpointScheduleCheckpoints {
  const rawPoints = points.map(point => dateToMoment(point, context));

  const pending = context.createType('BTreeSet<Moment>', rawPoints);

  return context.createType('PolymeshPrimitivesCheckpointScheduleCheckpoints', { pending });
}

/**
 * @hidden
 */
export function middlewarePermissionsDataToPermissions(
  permissionsData: string,
  context: Context
): Permissions {
  const { asset, extrinsic, portfolio } = JSON.parse(permissionsData);

  let assets: SectionPermissions<FungibleAsset> | null = null;
  let transactions: TransactionPermissions | null = null;
  let portfolios: SectionPermissions<DefaultPortfolio | NumberedPortfolio> | null = null;

  let assetsType: PermissionType;
  let assetsPermissions;
  if ('these' in asset) {
    assetsType = PermissionType.Include;
    assetsPermissions = asset.these;
  } else if ('except' in asset) {
    assetsType = PermissionType.Exclude;
    assetsPermissions = asset.except;
  }

  if (assetsPermissions) {
    assets = {
      values: [...assetsPermissions].map(assetId => new FungibleAsset({ assetId }, context)),
      type: assetsType!,
    };
  }

  transactions = middlewareExtrinsicPermissionsDataToTransactionPermissions(extrinsic);

  let portfoliosType: PermissionType;
  let portfolioIds;
  if ('these' in portfolio) {
    portfoliosType = PermissionType.Include;
    portfolioIds = portfolio.these;
  } else if ('except' in portfolio) {
    portfoliosType = PermissionType.Exclude;
    portfolioIds = portfolio.except;
  }

  if (portfolioIds) {
    portfolios = {
      values: [...portfolioIds].map(portfolioId =>
        middlewarePortfolioDataToPortfolio(portfolioId, context)
      ),
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      type: portfoliosType!,
    };
  }

  return {
    assets,
    transactions,
    transactionGroups: transactions ? transactionPermissionsToTxGroups(transactions) : [],
    portfolios,
  };
}

/**
 * @hidden
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @hidden
 *
 * @throws always, with the row the middleware returned
 */
function throwInvalidAuthorizationData(type: AuthTypeEnum, data: string | undefined): never {
  throw new PolymeshError({
    code: ErrorCode.UnexpectedError,
    message: `The middleware returned data of an unexpected shape for an Authorization of type ${type}`,
    data: { type, data },
  });
}

/**
 * @hidden
 */
function parseMiddlewareAuthorizationData(type: AuthTypeEnum, data?: string): unknown {
  if (data === undefined) {
    return null;
  }

  try {
    return JSON.parse(data);
  } catch {
    throw new PolymeshError({
      code: ErrorCode.UnexpectedError,
      message: `The middleware returned data that is not valid JSON for an Authorization of type ${type}`,
      data: { type, data },
    });
  }
}

/**
 * @hidden
 */
function middlewareAddRelayerPayingKeyDataToAuthorization(
  parsed: unknown,
  data: string | undefined,
  context: Context
): Authorization {
  // data is received as ["<beneficiary>","<subsidizer>","<POLYX limit>"], the limit a decimal
  // string in the smallest unit, so that it keeps its precision at any size
  const [beneficiary, subsidizer, allowance] = Array.isArray(parsed) ? parsed : [];

  if (!beneficiary || !subsidizer || allowance === undefined) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Invalid data string passed.',
      data: {
        data,
      },
    });
  }

  return {
    type: AuthorizationType.OldAddRelayerPayingKey,
    value: {
      beneficiary: new Account({ address: beneficiary }, context),
      subsidizer: new Account({ address: subsidizer }, context),
      allowance: new BigNumber(allowance).shiftedBy(-6),
    },
  };
}

/**
 * @hidden
 */
function middlewareBecomeAgentDataToAuthorization(
  parsed: unknown,
  invalid: () => never,
  context: Context
): Authorization {
  // data is received in the format - ["<asset id>",{"full":null}]
  if (!Array.isArray(parsed)) {
    return invalid();
  }

  const [assetId, agentGroup] = parsed;

  if (typeof assetId !== 'string' || !isObject(agentGroup)) {
    return invalid();
  }

  return {
    type: AuthorizationType.BecomeAgent,
    value: middlewareAgentGroupDataToPermissionGroup(
      assetId,
      agentGroup as Record<string, null | number>,
      context
    ),
  };
}

/**
 * @hidden
 */
function middlewarePortfolioCustodyDataToAuthorization(
  parsed: unknown,
  invalid: () => never,
  context: Context
): Authorization {
  if (!isObject(parsed) || typeof parsed.did !== 'string' || !isObject(parsed.kind)) {
    return invalid();
  }

  return {
    type: AuthorizationType.PortfolioCustody,
    value: middlewarePortfolioDataToPortfolio(
      parsed as { did: string; kind: { default: null } | { user: number } },
      context
    ),
  };
}

/**
 * @hidden
 */
function middlewarePermissionsAuthorizationData(
  type: AuthorizationType.JoinIdentity | AuthorizationType.RotatePrimaryKeyToSecondary,
  parsed: unknown,
  data: string | undefined,
  invalid: () => never,
  context: Context
): Authorization {
  // data is received in the format - {"asset":{"whole":null},"extrinsic":{"whole":null},"portfolio":{"whole":null}}
  if (
    !isObject(parsed) ||
    !isObject(parsed.asset) ||
    !isObject(parsed.extrinsic) ||
    !isObject(parsed.portfolio)
  ) {
    return invalid();
  }

  return {
    type,
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    value: middlewarePermissionsDataToPermissions(data!, context),
  };
}

/**
 * @hidden
 */
export function middlewareAuthorizationDataToAuthorization(
  context: Context,
  type: AuthTypeEnum,
  data?: string
): Authorization {
  // the middleware stores the data of every authorization type JSON encoded
  const parsed = parseMiddlewareAuthorizationData(type, data);

  const invalid = (): never => throwInvalidAuthorizationData(type, data);
  const assertString = (value: unknown): string => (typeof value === 'string' ? value : invalid());

  switch (type) {
    case AuthTypeEnum.AttestPrimaryKeyRotation:
      return {
        type: AuthorizationType.AttestPrimaryKeyRotation,
        value: new Identity({ did: assertString(parsed) }, context),
      };
    case AuthTypeEnum.RotatePrimaryKey: {
      return {
        type: AuthorizationType.RotatePrimaryKey,
      };
    }
    case AuthTypeEnum.RotatePrimaryKeyToSecondary:
      return middlewarePermissionsAuthorizationData(
        AuthorizationType.RotatePrimaryKeyToSecondary,
        parsed,
        data,
        invalid,
        context
      );
    case AuthTypeEnum.JoinIdentity:
      return middlewarePermissionsAuthorizationData(
        AuthorizationType.JoinIdentity,
        parsed,
        data,
        invalid,
        context
      );
    case AuthTypeEnum.AddMultiSigSigner:
      return {
        type: AuthorizationType.AddMultiSigSigner,
        value: assertString(parsed),
      };
    case AuthTypeEnum.AddRelayerPayingKey:
      return middlewareAddRelayerPayingKeyDataToAuthorization(parsed, data, context);
    case AuthTypeEnum.BecomeAgent:
      return middlewareBecomeAgentDataToAuthorization(parsed, invalid, context);
    case AuthTypeEnum.TransferTicker:
      return {
        type: AuthorizationType.TransferTicker,
        // the middleware keeps the ticker right padded with spaces
        value: coerceHexToString(assertString(parsed)).trimEnd(),
      };
    case AuthTypeEnum.TransferAssetOwnership: {
      return {
        type: AuthorizationType.TransferAssetOwnership,
        value: middlewareAssetValueToAssetId(assertString(parsed)),
      };
    }
    case AuthTypeEnum.PortfolioCustody:
      return middlewarePortfolioCustodyDataToAuthorization(parsed, invalid, context);
  }

  throw new PolymeshError({
    code: ErrorCode.UnexpectedError,
    message: 'Unsupported Authorization Type. Please contact the Polymesh team',
    data: {
      auth: data,
    },
  });
}

/**
 * @hidden
 */
export function collectionKeysToMetadataKeys(
  keys: { type: MetadataType; id: BigNumber }[],
  context: Context
): Vec<PolymeshPrimitivesAssetMetadataAssetMetadataKey> {
  const metadataKeys = keys.map(({ type, id }) => {
    return metadataToMeshMetadataKey(type, id, context);
  });

  return context.createType('Vec<PolymeshPrimitivesAssetMetadataAssetMetadataKey>', metadataKeys);
}

/**
 * @hidden
 */
export async function meshMetadataKeyToMetadataKey(
  rawKey: PolymeshPrimitivesAssetMetadataAssetMetadataKey,
  asset: BaseAsset,
  context: Context
): Promise<MetadataKeyId> {
  if (rawKey.isGlobal) {
    return { type: MetadataType.Global, id: u64ToBigNumber(rawKey.asGlobal) };
  } else {
    const assetIdParams = await getAssetIdAndTicker(asset.id, context);
    return {
      type: MetadataType.Local,
      id: u64ToBigNumber(rawKey.asLocal),
      ...assetIdParams,
    };
  }
}

/**
 * @hidden
 */
export function meshNftToNftId(rawInfo: PolymeshPrimitivesNftNfTs): {
  assetId: string;
  ids: BigNumber[];
} {
  const { assetId: rawTicker, ids: rawIds } = rawInfo;

  return {
    assetId: assetIdToString(rawTicker),
    ids: rawIds.map(rawId => u64ToBigNumber(rawId)),
  };
}

/**
 * @hidden
 */
export function nftInputToNftMetadataAttribute(
  nftInfo: NftMetadataInput,
  context: Context
): PolymeshPrimitivesNftNftMetadataAttribute {
  const { type, id, value } = nftInfo;

  const rawKey = metadataToMeshMetadataKey(type, id, context);
  const rawValue = metadataValueToMeshMetadataValue(value, context);

  return context.createType('PolymeshPrimitivesNftNftMetadataAttribute', {
    key: rawKey,
    value: rawValue,
  });
}

/**
 * @hidden
 */
export function nftInputToNftMetadataVec(
  nftInfo: NftMetadataInput[],
  context: Context
): Vec<PolymeshPrimitivesNftNftMetadataAttribute> {
  const rawItems = nftInfo.map(item => nftInputToNftMetadataAttribute(item, context));

  return context.createType('Vec<PolymeshPrimitivesNftNftMetadataAttribute>', rawItems);
}

/**
 * @hidden
 */
export function toCustomClaimTypeWithIdentity(
  data: MiddlewareCustomClaimType[]
): CustomClaimTypeWithDid[] {
  return data.map(({ id, name, identityId: did }) => ({
    id: new BigNumber(id),
    name,
    did,
  }));
}

/**
 * @hidden
 *
 * The fields an Asset's transaction has whether the Asset is fungible or an NFT collection
 */
export function middlewareAssetTransactionToHistoricTransaction(
  transaction: MiddlewareAssetTransaction,
  context: Context
): BaseHistoricAssetTransaction {
  const {
    asset,
    fromPortfolioId,
    fromPortfolio,
    fromAccountId,
    fromIdentityId,
    toPortfolioId,
    toPortfolio: middlewareToPortfolio,
    toAccountId,
    toIdentityId,
    isInternalTransfer,
    memo,
    createdEvent,
    eventId,
    fundingRound,
    instructionId,
    instructionMemo,
  } = transaction;

  const toPortfolio = (
    id: string | null | undefined
  ): DefaultPortfolio | NumberedPortfolio | null =>
    id ? middlewarePortfolioToPortfolio(portfolioIdStringToPortfolio(id), context) : null;
  const toAccount = (address: string | null | undefined): Account | null =>
    address ? new Account({ address }, context) : null;
  const toIdentity = (did: string | null | undefined): Identity | null =>
    did ? new Identity({ did }, context) : null;

  /* eslint-disable @typescript-eslint/no-non-null-assertion */
  return {
    event: eventId,
    assetName: asset?.name ?? null,
    assetTicker: asset?.ticker ?? null,
    from: toPortfolio(fromPortfolioId),
    // the middleware can store a portfolio with no name as an empty one
    fromPortfolioName: fromPortfolio?.name || null,
    fromAccount: toAccount(fromAccountId),
    fromIdentity: toIdentity(fromIdentityId),
    to: toPortfolio(toPortfolioId),
    toPortfolioName: middlewareToPortfolio?.name || null,
    toAccount: toAccount(toAccountId),
    toIdentity: toIdentity(toIdentityId),
    isInternalTransfer: isInternalTransfer ?? null,
    memo: memo ?? undefined,
    fundingRound,
    instructionId: instructionId ? new BigNumber(instructionId) : undefined,
    instructionMemo,
    // an event emitted outside any extrinsic, such as at the start of a block, has none
    extrinsicIndex:
      createdEvent!.extrinsicIdx === null || createdEvent!.extrinsicIdx === undefined
        ? null
        : new BigNumber(createdEvent!.extrinsicIdx),
    ...middlewareEventToEventIdentifier(createdEvent!),
  };
  /* eslint-enable @typescript-eslint/no-non-null-assertion */
}

/**
 * @hidden
 *
 * The NFTs a transaction of an NFT collection moved
 *
 * @throws if the middleware gave no NFT IDs for the transaction
 */
export function middlewareAssetTransactionToNfts(
  transaction: MiddlewareAssetTransaction,
  assetId: string,
  context: Context
): Nft[] {
  const { nftIds, id } = transaction;

  if (!nftIds) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The middleware returned a transaction of an NFT collection with no NFT IDs',
      data: { id, assetId },
    });
  }

  return (nftIds as string[]).map(nftId => new Nft({ assetId, id: new BigNumber(nftId) }, context));
}

/**
 * @hidden
 *
 * A transaction of a holder, which is of a fungible Asset or of an NFT collection
 *
 * @throws if the transaction is of an NFT collection but the middleware gave no NFT IDs
 */
export function middlewareAssetTransactionToHistoricHolderTransaction(
  transaction: MiddlewareAssetTransaction,
  context: Context
): HistoricHolderTransaction {
  const { asset } = transaction;

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const { id: middlewareAssetId, isNftCollection } = asset!;
  const assetId = getAssetIdFromMiddleware(middlewareAssetId);
  const base = middlewareAssetTransactionToHistoricTransaction(transaction, context);

  if (isNftCollection) {
    return {
      ...base,
      asset: new NftCollection({ assetId }, context),
      nfts: middlewareAssetTransactionToNfts(transaction, assetId, context),
    };
  }

  return {
    ...base,
    asset: new FungibleAsset({ assetId }, context),
    amount: new BigNumber(transaction.amount).shiftedBy(-6),
  };
}

/**
 * @hidden
 */
export function mediatorAffirmationStatusToStatus(
  rawStatus: PolymeshPrimitivesSettlementMediatorAffirmationStatus
): Omit<MediatorAffirmation, 'identity'> {
  switch (rawStatus.type) {
    case 'Unknown':
      return { status: AffirmationStatus.Unknown };
    case 'Pending':
      return { status: AffirmationStatus.Pending };
    case 'Affirmed': {
      const rawExpiry = rawStatus.asAffirmed.expiry;
      const expiry = rawExpiry.isSome ? momentToDate(rawExpiry.unwrap()) : undefined;
      return { status: AffirmationStatus.Affirmed, expiry };
    }
    default:
      throw new UnreachableCaseError(rawStatus.type);
  }
}

/**
 * @hidden
 */
export function assetCountToRaw(
  counts: {
    fungible: u32;
    nonFungible: u32;
    offChain: u32;
  },
  context: Context
): PolymeshPrimitivesSettlementAssetCount {
  return context.createType('PolymeshPrimitivesSettlementAssetCount', counts);
}

/**
 * @hidden
 */
export function createRawExtrinsicStatus(
  status: ExtrinsicStatus['type'],
  value: Hash,
  context: Context
): ExtrinsicStatus {
  return context.createType('ExtrinsicStatus', { [status]: value });
}

/**
 * @hidden
 */
export function signatureToMeshRuntimeMultiSignature(
  type: SignerKeyRingType,
  value: string,
  context: Context
): SpRuntimeMultiSignature {
  let rawValue;
  if (type === SignerKeyRingType.Ecdsa) {
    // Ecdsa signatures are 65 bytes (64 byte signature + 1 byte recovery ID)
    rawValue = context.createType('[u8;65]', value);
  } else {
    // Ed25519 and Sr25519 signatures are both 64 bytes. A bare 'U8aFixed' does
    // not resolve against chain v8's metadata-derived type registry.
    rawValue = context.createType('[u8;64]', value);
  }

  return context.createType('SpRuntimeMultiSignature', {
    [type]: rawValue,
  });
}

/**
 * @hidden
 */
export function offChainMetadataToMeshReceiptMetadata(
  metadata: string,
  context: Context
): PolymeshPrimitivesSettlementReceiptMetadata {
  if (metadata.length > MAX_OFF_CHAIN_METADATA_LENGTH) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Max metadata length exceeded',
      data: {
        maxLength: MAX_OFF_CHAIN_METADATA_LENGTH,
      },
    });
  }

  return context.createType(
    'PolymeshPrimitivesSettlementReceiptMetadata',
    padString(metadata, MAX_OFF_CHAIN_METADATA_LENGTH)
  );
}

/**
 * @hidden
 */
export function receiptDetailsToMeshReceiptDetails(
  receiptDetails: OffChainAffirmationReceipt[],
  instructionId: BigNumber,
  context: Context
): Vec<PolymeshPrimitivesSettlementReceiptDetails> {
  const rawInstructionId = bigNumberToU64(instructionId, context);
  const rawReceiptDetails = receiptDetails.map(
    ({ legId, uid, signer, signature, metadata, expiresAt }) => {
      const { address: signerAddress } = asAccount(signer, context);

      return context.createType('PolymeshPrimitivesSettlementReceiptDetails', {
        uid: bigNumberToU64(uid, context),
        instructionId: rawInstructionId,
        legId: bigNumberToU64(legId, context),
        signer: stringToAccountId(signerAddress, context),
        signature: signatureToMeshRuntimeMultiSignature(signature.type, signature.value, context),
        expiresAt: dateToMoment(expiresAt, context),
        metadata: optionize(offChainMetadataToMeshReceiptMetadata)(metadata, context),
      });
    }
  );

  return context.createType('Vec<PolymeshPrimitivesSettlementReceiptDetails>', rawReceiptDetails);
}

/**
 * @hidden
 */
export function secondaryAccountWithAuthToSecondaryKeyWithAuth(
  accounts: AccountWithSignature[],
  context: Context
): Vec<PolymeshPrimitivesIdentitySecondaryKeyWithAuth> {
  const keyWithAuths = accounts.map(({ secondaryAccount, authSignature }) => {
    const { account, permissions } = secondaryAccount;
    return {
      secondaryKey: secondaryAccountToMeshSecondaryKey(
        {
          account: asAccount(account, context),
          permissions: permissionsLikeToPermissions(permissions, context),
          unmatchedPermissions: [],
        },
        context
      ),
      authSignature: stringToH512(authSignature, context),
    };
  });

  return context.createType('Vec<PolymeshPrimitivesIdentitySecondaryKeyWithAuth>', keyWithAuths);
}

/**
 * @hidden
 */
export function middlewareProposalStateToProposalStatus(
  state: MultiSigProposalStatusEnum,
  expiresAt: Date | null,
  now: Date
): ProposalStatus {
  switch (state) {
    case MultiSigProposalStatusEnum.Active:
      // the chain raises no event when a proposal expires, so the middleware keeps it `Active`
      return expiresAt && expiresAt <= now ? ProposalStatus.Expired : ProposalStatus.Active;
    case MultiSigProposalStatusEnum.Success:
      return ProposalStatus.Successful;
    case MultiSigProposalStatusEnum.Failed:
      return ProposalStatus.Failed;
    case MultiSigProposalStatusEnum.Rejected:
      return ProposalStatus.Rejected;
    default:
      // `Invalidated` and `Deleted`: the chain refuses any vote on it, or no longer has it
      return ProposalStatus.Invalid;
  }
}

/**
 * @hidden
 */
export function stakingRewardDestinationToRaw(
  destination: { staked: true } | { stash: true } | { account: Account },
  context: Context
): RewardDestination {
  if ('staked' in destination) {
    return context.createType('RewardDestination', { Staked: true });
  } else if ('stash' in destination) {
    return context.createType('RewardDestination', { Stash: true });
  } else {
    const rawId = stringToAccountId(destination.account.address, context);
    return context.createType('RewardDestination', { Account: rawId });
  }
}

/**
 * @hidden
 */
export function activeEraStakingToActiveEraInfo(
  activeEra: PalletStakingActiveEraInfo
): ActiveEraInfo {
  const start = activeEra.start.isSome
    ? u64ToBigNumber(activeEra.start.unwrap())
    : new BigNumber(0);

  const index = u32ToBigNumber(activeEra.index);

  return {
    start,
    index,
  };
}

/**
 * @hidden
 */
export function rawNominationToStakingNomination(
  nomination: PalletStakingNominations,
  context: Context
): StakingNomination {
  const targets = nomination.targets.map(target => {
    const address = accountIdToString(target);

    return new Account({ address }, context);
  });

  const submittedIn = u32ToBigNumber(nomination.submittedIn);
  const suppressed = boolToBoolean(nomination.suppressed);

  return {
    targets,
    submittedInEra: submittedIn,
    suppressed,
  };
}

/**
 * @hidden
 */
export function rewardDestinationToPayee(
  destination: RewardDestination,
  stash: Account,
  controller: Account,
  context: Context
): StakingPayee {
  const { type } = destination;

  switch (type) {
    case 'Staked':
      return { account: stash, autoStaked: true };
    case 'Stash':
      return { account: stash, autoStaked: false };
    case 'Controller':
      return { account: controller, autoStaked: false };
    case 'Account':
      return {
        account: new Account({ address: accountIdToString(destination.asAccount) }, context),
        autoStaked: false,
      };
    case 'None':
      return { account: null, autoStaked: false };
    /* istanbul ignore next: TS will error if a case is missed */
    default:
      throw new UnreachableCaseError(type);
  }
}

/**
 * @hidden
 */
export function rawStakingLedgerToStakingLedgerEntry(
  ledger: PalletStakingStakingLedger,
  context: Context
): StakingLedger {
  const {
    total: rawTotal,
    active: rawActive,
    unlocking: rawUnlocking,
    legacyClaimedRewards: rawClaimedRewards,
    stash: rawStash,
  } = ledger;

  const total = balanceToBigNumber(rawTotal.unwrap());
  const active = balanceToBigNumber(rawActive.unwrap());
  const unlocking: StakingUnlockingEntry[] = rawUnlocking.map(unlock => ({
    value: balanceToBigNumber(unlock.value.unwrap()),
    era: u32ToBigNumber(unlock.era.unwrap()),
  }));

  const claimedRewards = rawClaimedRewards.map(id => u32ToBigNumber(id));
  const stashAddress = accountIdToString(rawStash);

  const stash = new Account({ address: stashAddress }, context);

  return {
    stash,
    total,
    active,
    unlocking,
    claimedRewards,
  };
}

/**
 * @hidden
 */
export function rawValidatorPrefToCommission(
  rawValidator: PalletStakingValidatorPrefs
): Omit<StakingCommission, 'account'> {
  const blocked = boolToBoolean(rawValidator.blocked);
  const commission = perbillToBigNumber(rawValidator.commission.unwrap());

  return {
    blocked,
    commission,
  };
}

/**
 * @hidden
 */
export function meshCorporateBallotMotionToCorporateBallotMotion(
  rawMotion: PalletCorporateActionsBallotMotion
): BallotMotion {
  const title = bytesToString(rawMotion.title);
  const infoLink = bytesToString(rawMotion.infoLink);
  const choices = rawMotion.choices.map(bytesToString);

  return {
    title,
    infoLink,
    choices,
  };
}

/**
 * @hidden
 */
export function meshCorporateBallotMetaToCorporateBallotMeta(
  rawMeta: PalletCorporateActionsBallotBallotMeta
): BallotMeta {
  const title = bytesToString(rawMeta.title);

  return {
    title,
    motions: rawMeta.motions.map(meshCorporateBallotMotionToCorporateBallotMotion),
  };
}

/**
 * @hidden
 * Ensure that `start <= end`, `now <= end`, and `record_date <= voting start`
 */
export function corporateBallotTimeRangeToMeshCorporateBallotTimeRange(
  declarationDate: Date,
  startDate: Date,
  endDate: Date,
  context: Context
): PalletCorporateActionsBallotBallotTimeRange {
  const now = new Date();

  if (startDate < declarationDate) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Voting start date must be after declaration date',
      data: {
        recordDate: declarationDate,
        startDate,
      },
    });
  }

  if (endDate < startDate) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'End date must be after or same as start date',
      data: {
        startDate,
        endDate,
      },
    });
  }

  if (endDate <= now) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'End date must be in the future',
      data: {
        now,
        endDate,
      },
    });
  }

  const start = dateToMoment(startDate, context);
  const end = dateToMoment(endDate, context);

  return context.createType('PalletCorporateActionsBallotBallotTimeRange', {
    start,
    end,
  });
}

/**
 * @hidden
 */
export function corporateMotionToMeshCorporateMotion(
  motion: BallotMotion,
  context: Context
): PalletCorporateActionsBallotMotion {
  const { title, infoLink, choices } = motion;

  assertMetaLength(title);
  assertMetaLength(infoLink);

  choices.forEach(choice => {
    assertMetaLength(choice);
  });

  return context.createType('PalletCorporateActionsBallotMotion', {
    title: stringToBytes(title, context),
    infoLink: stringToBytes(infoLink, context),
    choices: choices.map(choice => stringToBytes(choice, context)),
  });
}

/**
 * @hidden
 */
export function corporateBallotMetaToMeshCorporateBallotMeta(
  meta: BallotMeta,
  context: Context
): PalletCorporateActionsBallotBallotMeta {
  assertMetaLength(meta.title);

  const title = stringToBytes(meta.title, context);
  const motions = meta.motions.map(motion => corporateMotionToMeshCorporateMotion(motion, context));

  return context.createType('PalletCorporateActionsBallotBallotMeta', {
    title,
    motions,
  });
}

/**
 * @hidden
 */
export function ballotDetailsToBallotStatus(
  details: Pick<CorporateBallotDetails, 'startDate' | 'endDate'>
): CorporateBallotStatus {
  const { startDate, endDate } = details;

  const now = new Date();

  if (now < startDate) {
    return CorporateBallotStatus.Pending;
  }

  if (now < endDate) {
    return CorporateBallotStatus.Active;
  }

  return CorporateBallotStatus.Closed;
}

/**
 * @hidden
 */
export function ballotVoteToMeshBallotVote(
  power: BigNumber,
  fallback: BigNumber | undefined,
  isDivisible: boolean,
  context: Context
): PalletCorporateActionsBallotBallotVote {
  return context.createType('PalletCorporateActionsBallotBallotVote', {
    power: bigNumberToBalance(power, context, isDivisible),
    fallback: fallback ? bigNumberToU16(new BigNumber(fallback), context) : undefined,
  });
}

/**
 * @hidden
 */
export function meshBallotDetailsToCorporateBallotDetails(
  rawTimeRange: PalletCorporateActionsBallotBallotTimeRange,
  rawMeta: PalletCorporateActionsBallotBallotMeta,
  rawRcv: bool
): CorporateBallotDetails {
  return {
    startDate: momentToDate(rawTimeRange.start),
    endDate: momentToDate(rawTimeRange.end),
    meta: meshCorporateBallotMetaToCorporateBallotMeta(rawMeta),
    rcv: boolToBoolean(rawRcv),
  };
}

/**
 * @hidden
 */
export function getStat1stKey(
  rawAssetId: PolymeshPrimitivesAssetAssetId,
  statType: PolymeshPrimitivesStatisticsStatType,
  context: Context
): PolymeshPrimitivesStatisticsStat1stKey {
  return context.createType('PolymeshPrimitivesStatisticsStat1stKey', {
    assetId: rawAssetId,
    statType,
  });
}

/**
 * @hidden
 */
export function getStat2ndKey(
  context: Context,
  claimType?: ClaimType,
  claimValue?: boolean | CountryCode
): PolymeshPrimitivesStatisticsStat2ndKey {
  if (!claimType) {
    return context.createType('PolymeshPrimitivesStatisticsStat2ndKey', 'NoClaimStat');
  }

  return context.createType('PolymeshPrimitivesStatisticsStat2ndKey', {
    claim: { [claimType]: claimValue },
  });
}

/**
 * @hidden
 */
export function transferConditionToTransferRestriction(
  transferCondition: PolymeshPrimitivesTransferComplianceTransferCondition,
  context: Context
): TransferRestriction {
  if (transferCondition.isMaxInvestorCount) {
    return {
      type: TransferRestrictionType.Count,
      value: u64ToBigNumber(transferCondition.asMaxInvestorCount),
    };
  } else if (transferCondition.isMaxInvestorOwnership) {
    return {
      type: TransferRestrictionType.Percentage,
      value: permillToBigNumber(transferCondition.asMaxInvestorOwnership),
    };
  } else if (transferCondition.isClaimCount) {
    return {
      type: TransferRestrictionType.ClaimCount,
      value: claimCountToClaimCountRestrictionValue(transferCondition.asClaimCount, context),
    };
  } else if (transferCondition.isClaimOwnership) {
    return {
      type: TransferRestrictionType.ClaimPercentage,
      value: claimPercentageToClaimPercentageRestrictionValue(
        transferCondition.asClaimOwnership,
        context
      ),
    };
  } else {
    throw new PolymeshError({
      code: ErrorCode.FatalError,
      message: 'Unexpected transfer condition type',
    });
  }
}

/**
 * @hidden
 */
export function assetComplianceToTransferRestrictions(
  value: PolymeshPrimitivesTransferComplianceAssetTransferCompliance,
  context: Context
): ActiveTransferRestrictions {
  const paused = boolToBoolean(value.paused);
  const restrictions = [...value.requirements].map(req => {
    return transferConditionToTransferRestriction(req, context);
  });

  return { paused, restrictions };
}

/**
 * @hidden
 */
export function assetStatToStat(
  value: PolymeshPrimitivesStatisticsStatType,
  context: Context
): AssetStat {
  if (value.claimIssuer.isSome) {
    const [rawClaimType, rawIssuer] = value.claimIssuer.unwrap();
    const trustedFor = meshClaimTypeToClaimType(rawClaimType);

    const type = value.operationType.isCount ? StatType.ScopedCount : StatType.ScopedBalance;
    const claimIssuer = {
      issuer: new Identity({ did: identityIdToString(rawIssuer) }, context),
      claimType: trustedFor,
    };
    return { type, claimIssuer };
  }
  const type = value.operationType.isCount ? StatType.Count : StatType.Balance;
  return { type };
}

/**
 * @hidden
 */
export function exemptionToTransferExemption(
  exemption: PolymeshPrimitivesTransferComplianceTransferConditionExemptKey
): TransferExemptKey {
  const { assetId, op, claimType } = exemption;

  const opType = op.isCount ? StatType.Count : StatType.Balance;
  const claim = claimType.isSome ? meshClaimTypeToClaimType(claimType.unwrap()) : null;

  return {
    assetId: assetIdToString(assetId),
    opType,
    claimType: claim,
  };
}

/**
 * @hidden
 */
export function transferReportToTransferBreakdown(
  result: Vec<DispatchError> | undefined,
  validateNftResult: Vec<DispatchError> | undefined,
  complianceResult: Result<ComplianceReport, DispatchError>,
  transferRestrictionsReport: Result<Vec<TransferCondition>, DispatchError>,
  context: Context
): TransferBreakdown {
  let general: (TransferError | string)[] = [];
  let canTransfer = true;

  if (validateNftResult?.length) {
    const errors = validateNftResult.map(error => nftDispatchErrorToTransferError(error, context));
    general = Array.from(new Set([...general, ...errors]));
    canTransfer = false;
  }

  if (result?.length) {
    const errors = result.map(error => assetDispatchErrorToTransferError(error, context));
    general = Array.from(new Set([...general, ...errors]));
    canTransfer = false;
  }

  let restrictions: TransferRestrictionResult[] = [];
  const transferRestrictions = transferRestrictionsReport.asOk;
  if (transferRestrictions.length) {
    restrictions = transferRestrictions.map(condition => ({
      restriction: transferConditionToTransferRestriction(condition, context),
      // the chain reports only the conditions the transfer would break
      result: false,
    }));
    canTransfer = false;
  }

  return {
    general,
    compliance: assetComplianceReportToCompliance(complianceResult, context),
    restrictions,
    result: canTransfer,
  };
}

/**
 * @hidden
 *
 * The report covers every leg at once, so the same error can be in it more than once
 */
export function executionReportToErrors(
  report: Vec<DispatchError>,
  context: Context
): (TransferError | InstructionExecutionError | string)[] {
  const { portfolio: portfolioErrors } = context.polymeshApi.errors;

  const errors = report.map(error => {
    if (error.isModule) {
      const moduleErr = error.asModule;

      // the chain gives this one for either side of a leg, unlike `TransferError.InvalidSenderPortfolio`
      if (portfolioErrors.PortfolioDoesNotExist.is(moduleErr)) {
        return InstructionExecutionError.PortfolioDoesNotExist;
      }

      if (moduleErr.registry.findMetaError(moduleErr).section === 'nft') {
        return nftDispatchErrorToTransferError(error, context);
      }
    }

    return assetDispatchErrorToTransferError(error, context);
  });

  return Array.from(new Set(errors));
}

/**
 * @hidden
 */
export function fundingToRawFunding(
  context: Context,
  args:
    | {
        portfolioId: PolymeshPrimitivesIdentityIdPortfolioId;
      }
    | {
        receiptDetails: PolymeshPrimitivesStoFundraiserReceiptDetails;
      }
): PalletStoFundingMethod {
  if ('portfolioId' in args) {
    return context.createType('PalletStoFundingMethod', {
      OnChain: args.portfolioId,
    });
  }

  return context.createType('PalletStoFundingMethod', {
    OffChain: args.receiptDetails,
  });
}

/**
 * @hidden
 */
export function offChainFundingReceiptDetailsToMeshReceiptDetails(
  receiptDetails: OffChainFundingReceipt,
  context: Context
): PolymeshPrimitivesStoFundraiserReceiptDetails {
  const { uid, signer, signature, metadata, expiresAt } = receiptDetails;
  const { address: signerAddress } = asAccount(signer, context);

  return context.createType('PolymeshPrimitivesStoFundraiserReceiptDetails', {
    uid: bigNumberToU64(uid, context),
    signer: stringToAccountId(signerAddress, context),
    signature: signatureToMeshRuntimeMultiSignature(signature.type, signature.value, context),
    expiresAt: dateToMoment(expiresAt, context),
    metadata: optionize(offChainMetadataToMeshReceiptMetadata)(metadata, context),
  });
}

/**
 * @hidden
 */
export function claimTypeInputToMiddlewareClaimTypeDetails(claimTypes?: TrustedFor[]): {
  claimTypes?: ClaimTypeEnum[] | undefined;
  customClaimTypeIds?: string[] | undefined;
} {
  const result: {
    claimTypes?: ClaimTypeEnum[] | undefined;
    customClaimTypeIds?: string[] | undefined;
  } = {};

  if (Array.isArray(claimTypes)) {
    const claimTypesSet = new Set<ClaimTypeEnum>();
    const customClaimTypeIdsSet = new Set<string>();

    claimTypes.forEach(ct => {
      if (typeof ct !== 'string') {
        // case when custom claim type is provided
        customClaimTypeIdsSet.add(ct.customClaimTypeId.toString());
      } else {
        claimTypesSet.add(ClaimTypeEnum[ct]);
      }
    });

    if (claimTypesSet.size > 0) {
      result.claimTypes = Array.from(claimTypesSet);
    }
    if (customClaimTypeIdsSet.size > 0) {
      result.customClaimTypeIds = Array.from(customClaimTypeIdsSet);
    }
  }

  return result;
}

/**
 * @hidden
 */
export function meshNftOwnerStatusToNftOwnerStatus(
  rawStatus: PolymeshPrimitivesNftNftOwnerStatus
): NftOwnerStatus {
  if (rawStatus.isNotOwned) {
    return NftOwnerStatus.NotOwned;
  }

  if (rawStatus.isOwner) {
    return NftOwnerStatus.Owner;
  }

  if (rawStatus.isOwnerLocked) {
    return NftOwnerStatus.OwnerLocked;
  }

  throw new PolymeshError({
    code: ErrorCode.UnexpectedError,
    message: 'Unsupported Nft Owner Status. Please contact the Polymesh team',
    data: {
      rawStatus,
    },
  });
}

/**
 * @hidden
 */
export function fundDetailsToMeshFund(
  description:
    | { assetId: PolymeshPrimitivesAssetAssetId; amount: u128 }
    | PolymeshPrimitivesNftNfTs,
  memo: string | undefined,
  context: Context
): PolymeshPrimitivesPortfolioFund {
  let rawDescription: PolymeshPrimitivesPortfolioFundDescription;

  if ('amount' in description) {
    rawDescription = context.createType('PolymeshPrimitivesPortfolioFundDescription', {
      Fungible: description,
    });
  } else {
    rawDescription = context.createType('PolymeshPrimitivesPortfolioFundDescription', {
      NonFungible: description,
    });
  }

  return context.createType('PolymeshPrimitivesPortfolioFund', {
    description: rawDescription,
    memo: optionize(stringToMemo)(memo, context),
  });
}

/**
 * @hidden
 *
 * The middleware's date for a distribution that never expires, the chain's `None`: Unix
 *   milliseconds for 9999-12-30T18:30:00Z, the indexer's `END_OF_TIME`
 */
const MIDDLEWARE_END_OF_TIME = '253402194600000';

/**
 * @hidden
 *
 * Convert a payment of a Dividend Distribution read from the middleware
 */
export function middlewareDistributionPaymentToDistributionPayment(
  payment: Pick<
    MiddlewareDistributionPayment,
    'targetId' | 'amount' | 'amountAfterTax' | 'tax' | 'createdEvent'
  >,
  context: Context
): DistributionPayment {
  const { targetId: did, amount, amountAfterTax, tax, createdEvent } = payment;
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const { eventIdx, block } = createdEvent!;
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const { blockId, hash, datetime } = block!;

  return {
    blockNumber: new BigNumber(blockId),
    blockHash: hash,
    date: middlewareDateToDate(datetime),
    eventIndex: new BigNumber(eventIdx),
    target: new Identity({ did }, context),
    amount: new BigNumber(amount).shiftedBy(-6),
    amountAfterTax: new BigNumber(amountAfterTax).shiftedBy(-6),
    // the tax is a `Permill`: shifting it by -4 gives a percentage (0-100)
    withheldTax: new BigNumber(tax).shiftedBy(-4),
  };
}

/**
 * @hidden
 *
 * Convert a payment an Identity received, read from the middleware with its distribution's terms
 */
export function middlewareDistributionPaymentToReceivedDistributionPayment(
  payment: Pick<
    MiddlewareDistributionPayment,
    'targetId' | 'amount' | 'amountAfterTax' | 'tax' | 'createdEvent' | 'distribution'
  >,
  context: Context
): ReceivedDistributionPayment {
  const { distribution } = payment;

  if (!distribution) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The middleware returned a distribution payment with no distribution',
    });
  }

  const {
    assetId,
    localId,
    currencyId,
    currency,
    perShare,
    paymentAt,
    expiresAt,
    portfolioId,
    portfolio,
  } = distribution;

  return {
    ...middlewareDistributionPaymentToDistributionPayment(payment, context),
    asset: new FungibleAsset({ assetId: getAssetIdFromMiddleware(assetId) }, context),
    distributionId: new BigNumber(localId),
    currency: getAssetIdFromMiddleware(currencyId),
    currencyTicker: currency?.ticker ?? null,
    perShare: new BigNumber(perShare).shiftedBy(-6),
    origin: middlewarePortfolioToPortfolio(portfolioIdStringToPortfolio(portfolioId), context),
    // the middleware can store a portfolio with no name as an empty one
    originName: portfolio?.name || null,
    paymentDate: new Date(Number(paymentAt)),
    expiryDate:
      expiresAt && expiresAt !== MIDDLEWARE_END_OF_TIME ? new Date(Number(expiresAt)) : null,
  };
}

/**
 * @hidden
 */
const optionalPolyx = optionize((amount: string) => new BigNumber(amount).shiftedBy(-6));

/**
 * @hidden
 */
function optionalNumber(value: number | null | undefined): BigNumber | null {
  // not `optionize`, which passes a zero through as it is
  return typeof value === 'number' ? new BigNumber(value) : null;
}

/**
 * @hidden
 */
export function middlewareSlashToStakingSlash(
  { accountId, validatorId, amount, eraIndex, offenceEraIndex, createdEvent }: MiddlewareSlash,
  context: Context
): StakingSlash {
  return {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    ...middlewareEventToEventIdentifier(createdEvent!),
    stash: new Account({ address: accountId }, context),
    validator: validatorId ? new Account({ address: validatorId }, context) : null,
    amount: new BigNumber(amount).shiftedBy(-6),
    era: optionalNumber(eraIndex),
    offenceEra: optionalNumber(offenceEraIndex),
  };
}

/**
 * @hidden
 */
export function middlewareEraToStakingEraSummary({
  eraIndex,
  validatorPayout,
  totalStaked,
  validatorCount,
  totalPoints,
  startEvent,
  endEvent,
}: MiddlewareEra): StakingEraSummary {
  return {
    era: new BigNumber(eraIndex),
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    electedAt: middlewareEventToEventIdentifier(startEvent!),
    endedAt: optionize(middlewareEventToEventIdentifier)(endEvent),
    validatorReward: optionalPolyx(validatorPayout),
    totalStaked: optionalPolyx(totalStaked),
    validatorCount: optionalNumber(validatorCount),
    totalPoints: optionalNumber(totalPoints),
  };
}

/**
 * @hidden
 */
export function middlewareValidatorEraToValidatorEraSummary(
  {
    eraIndex,
    validatorId,
    ownStake,
    totalStake,
    nominatorCount,
    commission,
    blocked,
    points,
  }: MiddlewareValidatorEra,
  context: Context
): ValidatorEraSummary {
  return {
    era: new BigNumber(eraIndex),
    validator: new Account({ address: validatorId }, context),
    ownStake: new BigNumber(ownStake).shiftedBy(-6),
    totalStake: new BigNumber(totalStake).shiftedBy(-6),
    nominatorCount: new BigNumber(nominatorCount),
    // the chain counts it in parts per billion
    commission: optionize((value: string) => new BigNumber(value).shiftedBy(-7))(commission),
    blocked: blocked ?? null,
    points: optionalNumber(points),
  };
}

/**
 * @hidden
 *
 * Convert a staking reward read from the middleware
 */
export function middlewareStakingEventToStakingReward(
  event: Pick<
    MiddlewareStakingEvent,
    | 'stashId'
    | 'identityId'
    | 'amount'
    | 'eraIndex'
    | 'validatorId'
    | 'rewardDestinationAccountId'
    | 'createdEvent'
  >,
  context: Context
): StakingReward {
  const { stashId, identityId, amount, eraIndex, validatorId, rewardDestinationAccountId } = event;

  if (!stashId || amount === null || amount === undefined) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'The middleware returned a staking reward with no stash or no amount',
    });
  }

  const toAccount = (address: string | null | undefined): Account | null =>
    address ? new Account({ address }, context) : null;

  return {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    ...middlewareEventToEventIdentifier(event.createdEvent!),
    stash: new Account({ address: stashId }, context),
    identity: identityId ? new Identity({ did: identityId }, context) : null,
    amount: new BigNumber(amount).shiftedBy(-6),
    era: eraIndex === null || eraIndex === undefined ? null : new BigNumber(eraIndex),
    validator: toAccount(validatorId),
    payee: toAccount(rewardDestinationAccountId),
  };
}
