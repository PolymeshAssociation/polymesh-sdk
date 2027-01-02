import { DecoratedErrors } from '@polkadot/api/types';
import {
  bool,
  Bytes,
  Option,
  Text,
  TypeRegistry,
  U8aFixed,
  u16,
  u32,
  u64,
  u128,
  Vec,
} from '@polkadot/types';
import {
  AccountId,
  Balance,
  BlockHash,
  Call,
  ExtrinsicStatus,
  Hash,
  Moment,
  Permill,
} from '@polkadot/types/interfaces';
import { AccountId32 } from '@polkadot/types/interfaces/runtime';
import { DispatchError } from '@polkadot/types/interfaces/system';
import {
  PalletCorporateActionsBallotBallotMeta,
  PalletCorporateActionsBallotBallotTimeRange,
  PalletCorporateActionsBallotBallotVote,
  PalletCorporateActionsBallotMotion,
  PalletCorporateActionsCaId,
  PalletCorporateActionsCaKind,
  PalletCorporateActionsRecordDateSpec,
  PalletCorporateActionsTargetIdentities,
  PalletStakingRewardDestination,
  PalletStoFundingMethod,
  PalletStoPriceTier,
  PolymeshPrimitivesAgentAgentGroup,
  PolymeshPrimitivesAssetAssetHolder,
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
  PolymeshPrimitivesConditionTargetIdentity,
  PolymeshPrimitivesConditionTrustedIssuer,
  PolymeshPrimitivesDocument,
  PolymeshPrimitivesDocumentHash,
  PolymeshPrimitivesIdentityClaimClaim,
  PolymeshPrimitivesIdentityClaimClaimType,
  PolymeshPrimitivesIdentityClaimScope,
  PolymeshPrimitivesIdentityId,
  PolymeshPrimitivesIdentityIdPortfolioId,
  PolymeshPrimitivesIdentityIdPortfolioKind,
  PolymeshPrimitivesIdentitySecondaryKeyWithAuth,
  PolymeshPrimitivesMemo,
  PolymeshPrimitivesMultisigProposalState,
  PolymeshPrimitivesNftNftMetadataAttribute,
  PolymeshPrimitivesNftNfTs,
  PolymeshPrimitivesPortfolioFund,
  PolymeshPrimitivesPortfolioFundDescription,
  PolymeshPrimitivesProtocolFeeProtocolOp,
  PolymeshPrimitivesSecondaryKeyExtrinsicPermissions,
  PolymeshPrimitivesSecondaryKeySignatory,
  PolymeshPrimitivesSettlementAssetCount,
  PolymeshPrimitivesSettlementLeg,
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
  PolymeshPrimitivesTransferComplianceTransferCondition,
  SpRuntimeMultiSignature,
} from '@polkadot/types/lookup';
import { BTreeSet, Result } from '@polkadot/types-codec';
import type { ITuple } from '@polkadot/types-codec/types';
import { hexToU8a, stringToHex } from '@polkadot/util';
import {
  AuthorizationType as MeshAuthorizationType,
  ComplianceReport,
  ExtrinsicPermissions,
  Permissions as MeshPermissions,
  TransferCondition,
} from '@polymeshassociation/polymesh-types/polkadot/polymesh';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  AddBalanceStatParams,
  AddClaimBalanceStatParams,
  AddClaimCountStatParams,
  AddCountStatParams,
} from '~/api/procedures/types';
import { UnreachableCaseError } from '~/api/procedures/utils';
import {
  Account,
  Context,
  DefaultPortfolio,
  FungibleAsset,
  Identity,
  Nft,
  NftCollection,
  NumberedPortfolio,
  PolymeshError,
  Portfolio,
} from '~/internal';
import {
  AffirmStatusEnum,
  Asset as MiddlewareAsset,
  AssetTransaction,
  AuthTypeEnum,
  Block,
  CallIdEnum,
  Claim as MiddlewareClaim,
  ClaimTypeEnum,
  CorporateBallot as MiddlewareCorporateBallot,
  CustomClaimType as MiddlewareCustomClaimType,
  DistributionPayment as MiddlewareDistributionPayment,
  EventIdEnum,
  Instruction,
  InstructionStatusEnum,
  Leg as MiddlewareLeg,
  LegTypeEnum,
  ModuleIdEnum,
  Portfolio as MiddlewarePortfolio,
  StakingEvent as MiddlewareStakingEvent,
} from '~/middleware/types';
import { ClaimScopeTypeEnum, MultiSigProposalStatusEnum } from '~/middleware/typesV1';
import { dsMockUtils, entityMockUtils } from '~/testUtils/mocks';
import {
  createMockAssetHolder,
  createMockAssetId,
  createMockCorporateBallotMeta,
  createMockCorporateBallotMotion,
  createMockIdentityId,
  createMockNfts,
  createMockOption,
  createMockTicker,
  createMockU8,
  createMockU8aFixed,
  createMockU32,
  createMockU128,
  createMockVec,
} from '~/testUtils/mocks/dataSources';
import { Mocked } from '~/testUtils/types';
import {
  AccountWithSignature,
  AffirmationStatus,
  AssetDocument,
  AssetDocumentWithId,
  Authorization,
  AuthorizationType,
  Claim,
  ClaimType,
  Condition,
  ConditionCompliance,
  ConditionTarget,
  ConditionType,
  CorporateActionKind,
  CorporateActionParams,
  CountryCode,
  CustomClaimWithTypeId,
  DividendDistributionParams,
  ErrorCode,
  FungibleLeg,
  InputCondition,
  InstructionExecutionError,
  InstructionType,
  KnownAssetType,
  KnownNftType,
  Leg,
  LegStatusType,
  MetadataLockStatus,
  MetadataType,
  ModuleName,
  NftLeg,
  NftOwnerStatus,
  NonFungiblePortfolioMovement,
  OffChainAffirmationReceipt,
  OffChainFundingReceipt,
  OffChainLeg,
  OfferingBalanceStatus,
  OfferingSaleStatus,
  OfferingTier,
  OfferingTimingStatus,
  PermissionGroupType,
  Permissions,
  PermissionsLike,
  PermissionType,
  PortfolioMovement,
  ProposalStatus,
  ReceiverAffirmationRequirement,
  Scope,
  ScopeType,
  SecurityIdentifierType,
  Signer,
  SignerKeyRingType,
  SignerType,
  SignerValue,
  StatType,
  TargetTreatment,
  TransferError,
  TransferRestriction,
  TransferRestrictionType,
  TrustedClaimIssuer,
  TrustedFor,
  TxGroup,
  TxTags,
  VenueType,
} from '~/types';
import { InstructionStatus, PermissionGroupIdentifier } from '~/types/internal';
import { tuple } from '~/types/utils';
import { hexToUuid, uuidToHex } from '~/utils';
import { DUMMY_ACCOUNT_ID, MAX_BALANCE, MAX_DECIMALS, MAX_TICKER_LENGTH } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';
import {
  accountIdToString,
  activeEraStakingToActiveEraInfo,
  addressesToBtreeSet,
  addressToKey,
  affirmationRequirementToMesh,
  agentGroupToPermissionGroup,
  agentGroupToPermissionGroupIdentifier,
  assetComplianceReportToCompliance,
  assetComplianceToTransferRestrictions,
  assetCountToRaw,
  assetDispatchErrorToTransferError,
  assetDocumentToDocument,
  assetHolderIdsToBtreeSet,
  assetHolderIdToMeshAssetHolder,
  assetHolderLikeToAssetHolder,
  assetHolderLikeToAssetHolderId,
  assetHolderLikeToMiddlewareHolder,
  assetHolderToAssetHolderKind,
  assetIdentifierToSecurityIdentifier,
  assetIdToString,
  assetStatToStat,
  assetToMeshAssetId,
  assetTypeToKnownOrId,
  authorizationDataToAuthorization,
  authorizationToAuthorizationData,
  authorizationTypeToMeshAuthorizationType,
  authorizationTypeToMiddlewareAuthorizationType,
  balanceStatInputToStatUpdates,
  balanceToBigNumber,
  ballotVoteToMeshBallotVote,
  bigNumberToBalance,
  bigNumberToMiddlewareSequenceId,
  bigNumberToU16,
  bigNumberToU32,
  bigNumberToU64,
  bigNumberToU128,
  booleanToBool,
  boolToBoolean,
  bytesToString,
  caTaxWithholdingsToMeshTaxWithholdings,
  cddIdToString,
  checkpointToRecordDateSpec,
  claimBalanceStatInputToStatUpdates,
  claimCountStatInputToStatUpdates,
  claimCountToClaimCountRestrictionValue,
  claimToMeshClaim,
  claimTypeInputToMiddlewareClaimTypeDetails,
  claimTypeToMeshClaimType,
  coerceHexToString,
  collectionKeysToMetadataKeys,
  complianceConditionsToBtreeSet,
  complianceRequirementToRequirement,
  corporateActionIdentifierToCaId,
  corporateActionKindToCaKind,
  corporateActionParamsToMeshCorporateActionArgs,
  corporateBallotMetaToMeshCorporateBallotMeta,
  corporateBallotTimeRangeToMeshCorporateBallotTimeRange,
  corporateMotionToMeshCorporateMotion,
  countStatInputToStatUpdates,
  createRawExtrinsicStatus,
  createStat2ndKey,
  datesToScheduleCheckpoints,
  dateToMoment,
  distributionToDividendDistributionParams,
  documentHashToString,
  documentToAssetDocument,
  documentToAssetDocumentWithId,
  endConditionToSettlementType,
  executionReportToErrors,
  exemptionToTransferExemption,
  expiryToMoment,
  extrinsicIdentifierToTxTag,
  fundDetailsToMeshFund,
  fundingRoundToAssetFundingRound,
  fundingToRawFunding,
  fundraiserTierToTier,
  fundraiserToOfferingDetails,
  fungibleMovementToPortfolioFund,
  getInternalAssetType,
  getInternalNftType,
  getStat1stKey,
  getStat2ndKey,
  hashToString,
  identitiesSetToIdentities,
  identitiesToBtreeSet,
  identityIdToString,
  inputStatTypeToMeshStatType,
  instructionMemoToString,
  internalAssetTypeToAssetType,
  internalNftTypeToNftType,
  isCusipValid,
  isFigiValid,
  isIsinValid,
  isLeiValid,
  keyAndValueToStatUpdate,
  keyToAddress,
  legacyTickerToAssetId,
  legToFungibleLeg,
  legToNonFungibleLeg,
  legToOffChainLeg,
  mediatorAffirmationStatusToStatus,
  meshAffirmationStatusToAffirmationStatus,
  meshAssetHolderToAssetHolder,
  meshBallotDetailsToCorporateBallotDetails,
  meshClaimToClaim,
  meshClaimToClaimKeys,
  meshClaimToInputStatClaim,
  meshClaimTypeToClaimType,
  meshCorporateActionToCorporateActionParams,
  meshCorporateBallotMetaToCorporateBallotMeta,
  meshCorporateBallotMotionToCorporateBallotMotion,
  meshInstructionStatusToInstructionStatus,
  meshLegStatusToLegStatus,
  meshMetadataKeyToMetadataKey,
  meshMetadataSpecToMetadataSpec,
  meshMetadataValueToMetadataValue,
  meshNftOwnerStatusToNftOwnerStatus,
  meshNftToNftId,
  meshPermissionsToPermissions,
  meshPermissionsToPermissionsV2,
  meshProposalStateToProposalStatus,
  meshScopeToScope,
  meshSettlementTypeToEndCondition,
  meshStatToStatType,
  meshVenueTypeToVenueType,
  metadataSpecToMeshMetadataSpec,
  metadataToMeshMetadataKey,
  metadataValueDetailToMeshMetadataValueDetail,
  metadataValueToMeshMetadataValue,
  middlewareAgentGroupDataToPermissionGroup,
  middlewareAssetHolderToAssetHolder,
  middlewareAssetToAssetSummary,
  middlewareAssetTransactionToHistoricHolderTransaction,
  middlewareAssetTransactionToHistoricTransaction,
  middlewareAuthorizationDataToAuthorization,
  middlewareBallotToCorporateBallotDetails,
  middlewareClaimToClaimData,
  middlewareDateToDate,
  middlewareDistributionPaymentToReceivedDistributionPayment,
  middlewareEventToEventIdentifier,
  middlewareInstructionToHistoricInstruction,
  middlewareLegToLeg,
  middlewarePermissionsDataToPermissions,
  middlewarePortfolioDataToPortfolio,
  middlewarePortfolioToPortfolio,
  middlewareProposalStateToProposalStatus,
  middlewareScopeToScope,
  middlewareSideToAssetHolder,
  middlewareStakingEventToStakingReward,
  moduleAddressToString,
  momentToDate,
  nameToAssetName,
  nftDispatchErrorToTransferError,
  nftInputToNftMetadataVec,
  nftMovementToPortfolioFund,
  nftToMeshNft,
  offChainFundingReceiptDetailsToMeshReceiptDetails,
  offChainMetadataToMeshReceiptMetadata,
  offeringTierToPriceTier,
  percentageToPermill,
  permillToBigNumber,
  permissionGroupIdentifierToAgentGroup,
  permissionsLikeToPermissions,
  permissionsToMeshPermissions,
  portfolioIdStringToPortfolio,
  portfolioIdToMeshPortfolioId,
  portfolioLikeToPortfolio,
  portfolioLikeToPortfolioId,
  portfolioToMiddlewarePortfolioId,
  posRatioToBigNumber,
  rawNominationToStakingNomination,
  rawStakingLedgerToStakingLedgerEntry,
  rawValidatorPrefToCommission,
  receiptDetailsToMeshReceiptDetails,
  requirementToComplianceRequirement,
  scopeToMeshScope,
  scopeToMiddlewareScope,
  secondaryAccountToMeshSecondaryKey,
  secondaryAccountWithAuthToSecondaryKeyWithAuth,
  securityIdentifierToAssetIdentifier,
  signatoryToSignerValue,
  signatureToMeshRuntimeMultiSignature,
  signerToSignatory,
  signerToSignerValue,
  signerToString,
  signerValueToSignatory,
  signerValueToSigner,
  sortStatsByClaimType,
  sortTransferRestrictionByClaimValue,
  stakingRewardDestinationToRaw,
  statisticsOpTypeToStatType,
  statisticStatTypesToBtreeStatType,
  statParamsToMeshStatType,
  statsClaimToStatClaimInputType,
  statUpdatesToBtreeStatUpdate,
  stringToAccountId,
  stringToAssetId,
  stringToBlockHash,
  stringToBytes,
  stringToCddId,
  stringToDocumentHash,
  stringToHash,
  stringToIdentityId,
  stringToMemo,
  stringToText,
  stringToTicker,
  stringToU8aFixed,
  targetIdentitiesToCorporateActionTargets,
  targetsToTargetIdentities,
  textToString,
  tickerToDid,
  tickerToString,
  toCustomClaimTypeWithIdentity,
  toIdentityWithClaimsArray,
  transactionHexToTxTag,
  transactionPermissionsToExtrinsicPermissions,
  transactionPermissionsToTxGroups,
  transactionToTxTag,
  transferConditionsToBtreeTransferConditions,
  transferConditionToTransferRestriction,
  transferReportToTransferBreakdown,
  transferRestrictionToPolymeshTransferCondition,
  transferRestrictionTypeToStatOpType,
  trustedClaimIssuerToTrustedIssuer,
  txGroupToTxTags,
  txTagToExtrinsicIdentifier,
  txTagToProtocolOp,
  u8ToBigNumber,
  u16ToBigNumber,
  u32ToBigNumber,
  u64ToBigNumber,
  u128ToBigNumber,
  u128ToStatValue,
  venueTypeToMeshVenueType,
} from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';
import { padString } from '~/utils/internal';

jest.mock(
  '~/api/entities/Identity',
  require('~/testUtils/mocks/entities').mockIdentityModule('~/api/entities/Identity')
);
jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);
jest.mock(
  '~/api/entities/DefaultPortfolio',
  require('~/testUtils/mocks/entities').mockDefaultPortfolioModule(
    '~/api/entities/DefaultPortfolio'
  )
);
jest.mock(
  '~/api/entities/NumberedPortfolio',
  require('~/testUtils/mocks/entities').mockNumberedPortfolioModule(
    '~/api/entities/NumberedPortfolio'
  )
);
jest.mock(
  '~/api/entities/Venue',
  require('~/testUtils/mocks/entities').mockVenueModule('~/api/entities/Venue')
);
jest.mock(
  '~/api/entities/Account',
  require('~/testUtils/mocks/entities').mockAccountModule('~/api/entities/Account')
);
jest.mock(
  '~/api/entities/KnownPermissionGroup',
  require('~/testUtils/mocks/entities').mockKnownPermissionGroupModule(
    '~/api/entities/KnownPermissionGroup'
  )
);
jest.mock(
  '~/api/entities/CustomPermissionGroup',
  require('~/testUtils/mocks/entities').mockCustomPermissionGroupModule(
    '~/api/entities/CustomPermissionGroup'
  )
);

describe('tickerToDid', () => {
  it('should generate the ticker did', () => {
    let ticker = 'SOME_TICKER';
    let result = tickerToDid(ticker);

    expect(result).toBe('0x3a2c35c06ab681afb326a1a1110467c0a6d9138b76fc0e1e42d0d5b06dae8e3d');

    ticker = 'OTHER_TICKER';
    result = tickerToDid(ticker);

    expect(result).toBe('0xc8870af7d813b13964b99580b394649088275d2393a3cfdbb1f1689dfb6f3981');

    ticker = 'LAST_TICKER';
    result = tickerToDid(ticker);

    expect(result).toBe('0x8c2d4fa74d62ff136c267a80ec3738a0eea6d804386c8238a11d8f3cc465fa79');
  });
});

describe('booleanToBool and boolToBoolean', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('booleanToBool', () => {
    it('should convert a boolean to a polkadot bool object', () => {
      const value = true;
      const fakeResult = 'true' as unknown as bool;
      const context = dsMockUtils.getContextInstance();

      when(context.createType).calledWith('bool', value).mockReturnValue(fakeResult);

      const result = booleanToBool(value, context);

      expect(result).toEqual(fakeResult);
    });
  });

  describe('boolToBoolean', () => {
    it('should convert a polkadot bool object to a boolean', () => {
      const fakeResult = true;
      const mockBool = dsMockUtils.createMockBool(fakeResult);

      const result = boolToBoolean(mockBool);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('stringToBytes and bytesToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToBytes', () => {
    it('should convert a string to a polkadot Bytes object', () => {
      const value = 'someBytes';
      const fakeResult = 'convertedBytes' as unknown as Bytes;
      const context = dsMockUtils.getContextInstance();

      when(context.createType).calledWith('Bytes', value).mockReturnValue(fakeResult);

      const result = stringToBytes(value, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('bytesToString', () => {
    it('should convert a polkadot Bytes object to a string', () => {
      const fakeResult = 'someBytes';
      const bytes = dsMockUtils.createMockBytes(fakeResult);

      const result = bytesToString(bytes);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('fungibleMovementToPortfolioFund', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a portfolio item into a polkadot move portfolio item', async () => {
    const context = dsMockUtils.getContextInstance();
    const assetId = '12341234-1234-1234-1234-123412341234';
    const amount = new BigNumber(100);
    const memo = 'someMessage';
    const rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
    const rawAmount = dsMockUtils.createMockBalance(amount);
    const rawMemo = 'memo' as unknown as PolymeshPrimitivesMemo;
    const fakeResult =
      'PolymeshPrimitivesPortfolioFund' as unknown as PolymeshPrimitivesPortfolioFund;

    jest.spyOn(utilsInternalModule, 'asAssetId').mockResolvedValue(assetId);
    let portfolioMovement: PortfolioMovement = {
      asset: assetId,
      amount,
    };

    when(context.createType)
      .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(assetId))
      .mockReturnValue(rawAssetId);

    when(context.createType)
      .calledWith('Balance', portfolioMovement.amount.multipliedBy(Math.pow(10, 6)).toString())
      .mockReturnValue(rawAmount);

    when(context.createType)
      .calledWith('PolymeshPrimitivesPortfolioFund', {
        description: {
          Fungible: {
            amount: rawAmount,
            assetId: rawAssetId,
          },
        },
        memo: null,
      })
      .mockReturnValue(fakeResult);

    let result = await fungibleMovementToPortfolioFund(portfolioMovement, context);

    expect(result).toBe(fakeResult);

    portfolioMovement = {
      asset: assetId,
      amount,
    };

    result = await fungibleMovementToPortfolioFund(portfolioMovement, context);

    expect(result).toBe(fakeResult);

    when(context.createType)
      .calledWith('PolymeshPrimitivesMemo', padString(memo, 32))
      .mockReturnValue(rawMemo);

    when(context.createType)
      .calledWith('PolymeshPrimitivesPortfolioFund', {
        description: {
          Fungible: {
            assetId: rawAssetId,
            amount: rawAmount,
          },
        },
        memo: rawMemo,
      })
      .mockReturnValue(fakeResult);

    portfolioMovement = {
      asset: assetId,
      amount,
      memo,
    };

    result = await fungibleMovementToPortfolioFund(portfolioMovement, context);

    expect(result).toBe(fakeResult);
  });
});

describe('nftMovementToPortfolioFund', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a portfolio item into a polkadot move portfolio item', async () => {
    const context = dsMockUtils.getContextInstance();
    const assetId = '12341234-1234-1234-1234-123412341234';
    const id = new BigNumber(1);
    const memo = 'someMessage';
    const asset = entityMockUtils.getNftCollectionInstance({ assetId });
    const rawAssetId = dsMockUtils.createMockAssetId(assetId);
    const rawId = dsMockUtils.createMockU64(id);
    const rawMemo = 'memo' as unknown as PolymeshPrimitivesMemo;
    const fakeResult =
      'PolymeshPrimitivesPortfolioFund' as unknown as PolymeshPrimitivesPortfolioFund;

    jest.spyOn(utilsInternalModule, 'asAssetId').mockResolvedValue(assetId);
    let portfolioMovement: NonFungiblePortfolioMovement = {
      asset: assetId,
      nfts: [id],
    };

    when(context.createType)
      .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(assetId))
      .mockReturnValue(rawAssetId);

    when(context.createType).calledWith('u64', id.toString()).mockReturnValue(rawId);

    when(context.createType)
      .calledWith('PolymeshPrimitivesPortfolioFund', {
        description: {
          NonFungible: {
            assetId: rawAssetId,
            ids: [rawId],
          },
        },
        memo: null,
      })
      .mockReturnValue(fakeResult);

    let result = await nftMovementToPortfolioFund(portfolioMovement, context);

    expect(result).toBe(fakeResult);

    portfolioMovement = {
      asset,
      nfts: [id],
    };

    result = await nftMovementToPortfolioFund(portfolioMovement, context);

    expect(result).toBe(fakeResult);

    when(context.createType)
      .calledWith('PolymeshPrimitivesMemo', padString(memo, 32))
      .mockReturnValue(rawMemo);

    when(context.createType)
      .calledWith('PolymeshPrimitivesPortfolioFund', {
        description: {
          NonFungible: {
            assetId: rawAssetId,
            ids: [rawId],
          },
        },
        memo: rawMemo,
      })
      .mockReturnValue(fakeResult);

    portfolioMovement = {
      asset,
      nfts: [id],
      memo,
    };

    result = await nftMovementToPortfolioFund(portfolioMovement, context);

    expect(result).toBe(fakeResult);
  });
});

describe('stringToTicker and tickerToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToTicker', () => {
    let context: Mocked<Context>;

    beforeEach(() => {
      context = dsMockUtils.getContextInstance();
    });

    it('should convert a string to a polkadot Ticker object', () => {
      const value = 'SOME_TICKER';
      const fakeResult = 'convertedTicker' as unknown as PolymeshPrimitivesTicker;

      when(context.createType)
        .calledWith('PolymeshPrimitivesTicker', padString(value, 12))
        .mockReturnValue(fakeResult);

      const result = stringToTicker(value, context);

      expect(result).toBe(fakeResult);
    });

    it('should throw an error if the ticker does not have a length between 1 and 12 characters', () => {
      expect(() => stringToTicker('SOME_LONG_TICKER', context)).toThrow(
        'Ticker length must be between 1 and 12 characters'
      );
      expect(() => stringToTicker('', context)).toThrow(
        'Ticker length must be between 1 and 12 characters'
      );
    });

    it('should throw an error if the ticker is not printable ASCII', () => {
      expect(() => stringToTicker('TICKER\x80', context)).toThrow(
        'Only printable ASCII is allowed as ticker name'
      );
    });

    it('should throw an error if the ticker contains lowercase letters', () => {
      expect(() => stringToTicker('ticker', context)).toThrow(
        'Ticker cannot contain lower case letters'
      );
    });
  });

  describe('tickerToString', () => {
    it('should convert a polkadot Ticker object to a string', () => {
      const fakeResult = 'SOME_TICKER';
      const ticker = dsMockUtils.createMockTicker(fakeResult);

      const result = tickerToString(ticker);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('stringToAssetId and assetIdToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToAssetId', () => {
    it('should convert a string to a polkadot Ticker object', () => {
      const context = dsMockUtils.getContextInstance();

      const value = '12341234-1234-1234-1234-123412341234';
      const fakeResult =
        '0x12341234123412341234123412341234' as unknown as PolymeshPrimitivesAssetAssetId;

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(value))
        .mockReturnValue(fakeResult);

      const result = stringToAssetId(value, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('stringToAssetId', () => {
    it('should convert a polkadot AssetId object to a string', () => {
      const fakeResult = '0x12341234123412341234123412341234';
      const assetId = dsMockUtils.createMockAssetId(fakeResult);

      const result = assetIdToString(assetId);
      expect(result).toEqual(hexToUuid(fakeResult));
    });
  });
});

describe('assetIdToString and assetToMeshAssetId', () => {
  let context: Context;
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('assetIdToString', () => {
    it('should convert a mesh Ticker or AssetId to string value', () => {
      const assetId = '0x12341234123412341234123412341234';
      const mockAssetId = dsMockUtils.createMockAssetId(assetId);

      const result = assetIdToString(mockAssetId);
      expect(result).toBe(hexToUuid(assetId));
    });
  });

  describe('assetToMeshAssetId', () => {
    it('should call assetToMeshAssetId and return the result', () => {
      const value = '12341234-1234-1234-1234-123412341234';
      const fakeResult = 'fakeResult' as unknown as PolymeshPrimitivesAssetAssetId;

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(value))
        .mockReturnValue(fakeResult);

      const result = assetToMeshAssetId(
        entityMockUtils.getBaseAssetInstance({ assetId: value }),
        context
      );
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('dateToMoment and momentToDate', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('dateToMoment', () => {
    it('should convert a Date to a polkadot Moment object', () => {
      const value = new Date();
      const fakeResult = 10000 as unknown as Moment;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('u64', Math.round(value.getTime()))
        .mockReturnValue(fakeResult);

      const result = dateToMoment(value, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('momentToDate', () => {
    it('should convert a polkadot Moment object to a Date', () => {
      const fakeResult = 10000;
      const moment = dsMockUtils.createMockMoment(new BigNumber(fakeResult));

      const result = momentToDate(moment);
      expect(result).toEqual(new Date(fakeResult));
    });
  });
});

describe('stringToAccountId and accountIdToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToAccountId', () => {
    it('should convert a string to a polkadot AccountId object', () => {
      const value = '5EYCAe5ijAx5xEfZdpCna3grUpY1M9M5vLUH5vpmwV1EnaYR';
      const fakeResult = 'convertedAccountId' as unknown as AccountId;
      const context = dsMockUtils.getContextInstance();

      when(context.createType).calledWith('AccountId', value).mockReturnValue(fakeResult);

      const result = stringToAccountId(value, context);

      expect(result).toEqual(fakeResult);
    });

    it('should throw an error if the passed string is not a valid SS58 formatted address', () => {
      const value = 'notAnAddress';
      const context = dsMockUtils.getContextInstance();

      expect(() => stringToAccountId(value, context)).toThrow(
        'The supplied address is not a valid SS58 address'
      );
    });
  });

  describe('accountIdToString', () => {
    it('should convert a polkadot AccountId object to a string', () => {
      const fakeResult = 'someAccountId';
      const accountId = dsMockUtils.createMockAccountId(fakeResult);

      const result = accountIdToString(accountId);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('stringToHash and hashToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToHash', () => {
    it('should convert a string to a polkadot Hash object', () => {
      const value = 'someHash';
      const fakeResult = 'convertedHash' as unknown as Hash;
      const context = dsMockUtils.getContextInstance();

      when(context.createType).calledWith('Hash', value).mockReturnValue(fakeResult);

      const result = stringToHash(value, context);

      expect(result).toEqual(fakeResult);
    });
  });

  describe('hashToString', () => {
    it('should convert a polkadot Hash object to a string', () => {
      const fakeResult = 'someHash';
      const accountId = dsMockUtils.createMockHash(fakeResult);

      const result = hashToString(accountId);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('stringToBlockHash', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a block hash string into an BlockHash', () => {
    const blockHash = 'BlockHash';
    const fakeResult = 'type' as unknown as BlockHash;
    const context = dsMockUtils.getContextInstance();

    when(context.createType).calledWith('BlockHash', blockHash).mockReturnValue(fakeResult);

    const result = stringToBlockHash(blockHash, context);

    expect(result).toBe(fakeResult);
  });
});

describe('stringToIdentityId and identityIdToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToIdentityId', () => {
    it('should convert a did string into an PolymeshPrimitivesIdentityId', () => {
      const identity = 'IdentityObject';
      const fakeResult = 'type' as unknown as PolymeshPrimitivesIdentityId;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesIdentityId', identity)
        .mockReturnValue(fakeResult);

      const result = stringToIdentityId(identity, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('identityIdToString', () => {
    it('should convert an PolymeshPrimitivesIdentityId to a did string', () => {
      const fakeResult = 'IdentityString';
      const identityId = dsMockUtils.createMockIdentityId(fakeResult);

      const result = identityIdToString(identityId);
      expect(result).toBe(fakeResult);
    });
  });
});

describe('signerValueToSignatory and signatoryToSignerValue', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    jest.restoreAllMocks();
  });

  describe('signerValueToSignatory', () => {
    it('should convert a SignerValue to a polkadot PolymeshPrimitivesSecondaryKeySignatory object', () => {
      const value = {
        type: SignerType.Identity,
        value: 'someIdentity',
      };
      const fakeResult = 'SignatoryEnum' as unknown as PolymeshPrimitivesSecondaryKeySignatory;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesSecondaryKeySignatory', { [value.type]: value.value })
        .mockReturnValue(fakeResult);

      const result = signerValueToSignatory(value, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('signerToSignatory', () => {
    beforeAll(() => {
      dsMockUtils.initMocks();
      entityMockUtils.initMocks();
    });

    afterEach(() => {
      dsMockUtils.reset();
      entityMockUtils.reset();
    });

    afterAll(() => {
      dsMockUtils.cleanup();
      jest.restoreAllMocks();
    });
    it('should convert a Signer to a polkadot PolymeshPrimitivesSecondaryKeySignatory object', () => {
      const context = dsMockUtils.getContextInstance();
      const address = DUMMY_ACCOUNT_ID;
      const fakeResult = 'SignatoryEnum' as unknown as PolymeshPrimitivesSecondaryKeySignatory;
      const account = new Account({ address }, context);

      when(context.createType)
        .calledWith('PolymeshPrimitivesSecondaryKeySignatory', { [SignerType.Account]: address })
        .mockReturnValue(fakeResult);

      const result = signerToSignatory(account, context);
      expect(result).toEqual(fakeResult);
    });
  });

  describe('signatoryToSignerValue', () => {
    it('should convert a polkadot PolymeshPrimitivesSecondaryKeySignatory object to a SignerValue', () => {
      let fakeResult = {
        type: SignerType.Identity,
        value: 'someIdentity',
      };
      let signatory = dsMockUtils.createMockSignatory({
        Identity: dsMockUtils.createMockIdentityId(fakeResult.value),
      });

      let result = signatoryToSignerValue(signatory);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: SignerType.Account,
        value: 'someAccountId',
      };
      signatory = dsMockUtils.createMockSignatory({
        Account: dsMockUtils.createMockAccountId(fakeResult.value),
      });

      result = signatoryToSignerValue(signatory);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('signerToSignerValue and signerValueToSigner', () => {
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    jest.restoreAllMocks();
  });

  describe('signerToSignerValue', () => {
    it('should convert a Signer to a SignerValue', () => {
      const address = DUMMY_ACCOUNT_ID;
      let signer: Signer = new Account({ address }, context);

      let result = signerToSignerValue(signer);

      expect(result).toEqual({
        type: SignerType.Account,
        value: address,
      });

      const did = 'someDid';
      signer = new Identity({ did }, context);

      result = signerToSignerValue(signer);

      expect(result).toEqual({ type: SignerType.Identity, value: did });
    });
  });

  describe('signerValueToSigner', () => {
    it('should convert a SignerValue to a Signer', () => {
      let value = DUMMY_ACCOUNT_ID;
      let signerValue: SignerValue = { type: SignerType.Account, value };

      let result = signerValueToSigner(signerValue, context);

      expect((result as Account).address).toBe(value);

      value = 'someDid';

      signerValue = { type: SignerType.Identity, value };

      result = signerValueToSigner(signerValue, context);

      expect((result as Identity).did).toBe(value);
    });
  });
});

describe('signerToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    entityMockUtils.reset();
  });

  it('should return the Identity DID string', () => {
    const did = 'someDid';
    const context = dsMockUtils.getContextInstance();
    const identity = new Identity({ did }, context);

    const result = signerToString(identity);

    expect(result).toBe(did);
  });

  it('should return the Account address string', () => {
    const address = DUMMY_ACCOUNT_ID;
    const context = dsMockUtils.getContextInstance();

    const account = new Account({ address }, context);

    const result = signerToString(account);

    expect(result).toBe(address);
  });

  it('should return the same address string that it receives', () => {
    const address = DUMMY_ACCOUNT_ID;
    const result = signerToString(address);

    expect(result).toBe(address);
  });
});

describe('authorizationToAuthorizationData and authorizationDataToAuthorization', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('authorizationToAuthorizationData', () => {
    it('should convert an Authorization to a polkadot AuthorizationData object', () => {
      const ticker = 'TICKER_NAME';
      const assetId = '12341234-1234-1234-1234-123412341234';
      const context = dsMockUtils.getContextInstance();

      let value: Authorization = {
        type: AuthorizationType.AttestPrimaryKeyRotation,
        value: entityMockUtils.getIdentityInstance({ did: 'someIdentity' }),
      };

      const fakeResult =
        'AuthorizationDataEnum' as unknown as PolymeshPrimitivesAuthorizationAuthorizationData;

      const createTypeMock = context.createType;
      const rawIdentity = dsMockUtils.createMockIdentityId(value.value.did);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityId', value.value.did)
        .mockReturnValue(rawIdentity);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: rawIdentity,
        })
        .mockReturnValue(fakeResult);

      let result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      const fakeTicker = 'convertedTicker' as unknown as PolymeshPrimitivesTicker;
      const fakeAssetId =
        '0x12341234123412341234123412341234' as unknown as PolymeshPrimitivesAssetAssetId;
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesTicker', padString(ticker, 12))
        .mockReturnValue(fakeTicker);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(assetId))
        .mockReturnValue(fakeAssetId);

      value = {
        type: AuthorizationType.JoinIdentity,
        value: {
          assets: null,
          transactions: null,
          transactionGroups: [],
          portfolios: null,
        },
      };

      const rawPermissions = dsMockUtils.createMockPermissions({
        asset: dsMockUtils.createMockAssetPermissions('Whole'),
        portfolio: dsMockUtils.createMockPortfolioPermissions('Whole'),
        extrinsic: dsMockUtils.createMockExtrinsicPermissions('Whole'),
      });

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyPermissions', expect.anything())
        .mockReturnValue(rawPermissions);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: rawPermissions,
        })
        .mockReturnValue(fakeResult);

      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      const did = 'someDid';
      value = {
        type: AuthorizationType.PortfolioCustody,
        value: entityMockUtils.getDefaultPortfolioInstance({ did }),
      };

      const rawPortfolioId = dsMockUtils.createMockPortfolioId({
        did: dsMockUtils.createMockIdentityId(did),
        kind: dsMockUtils.createMockPortfolioKind('Default'),
      });

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityIdPortfolioId', expect.anything())
        .mockReturnValue(rawPortfolioId);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: rawPortfolioId,
        })
        .mockReturnValue(fakeResult);

      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      value = {
        type: AuthorizationType.RotatePrimaryKey,
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', { [value.type]: null })
        .mockReturnValue(fakeResult);

      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      const knownPermissionGroup = entityMockUtils.getKnownPermissionGroupInstance({
        assetId,
        type: PermissionGroupType.Full,
      });

      value = {
        type: AuthorizationType.BecomeAgent,
        value: knownPermissionGroup,
      };

      let rawAgentGroup = 'Full' as unknown as PolymeshPrimitivesAgentAgentGroup;
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAgentAgentGroup', knownPermissionGroup.type)
        .mockReturnValue(rawAgentGroup);

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: [fakeAssetId, rawAgentGroup],
        })
        .mockReturnValue(fakeResult);

      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      const id = new BigNumber(1);
      const customPermissionGroup = entityMockUtils.getCustomPermissionGroupInstance({
        assetId,
        id,
      });

      value = {
        type: AuthorizationType.BecomeAgent,
        value: customPermissionGroup,
      };

      rawAgentGroup = 'Full' as unknown as PolymeshPrimitivesAgentAgentGroup;
      when(createTypeMock)
        .calledWith('u32', id.toString())
        .mockReturnValue(id as unknown as u32);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAgentAgentGroup', { Custom: id })
        .mockReturnValue(rawAgentGroup);

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: [fakeAssetId, rawAgentGroup],
        })
        .mockReturnValue(fakeResult);
      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      value = {
        type: AuthorizationType.TransferAssetOwnership,
        value: assetId,
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: fakeAssetId,
        })
        .mockReturnValue(fakeResult);

      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      value = {
        type: AuthorizationType.TransferTicker,
        value: 'TICKER',
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesTicker', padString('TICKER', MAX_TICKER_LENGTH))
        .mockReturnValue(fakeTicker);

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: fakeTicker,
        })
        .mockReturnValue(fakeResult);

      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      value = {
        type: AuthorizationType.RotatePrimaryKeyToSecondary,
        value: {
          assets: null,
          transactions: null,
          transactionGroups: [],
          portfolios: null,
        },
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyPermissions', expect.anything())
        .mockReturnValue(rawPermissions);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: rawPermissions,
        })
        .mockReturnValue(fakeResult);

      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);

      value = {
        type: AuthorizationType.OldAddRelayerPayingKey,
        value: {
          beneficiary: new Account({ address: 'beneficiary' }, context),
          subsidizer: new Account({ address: 'subsidizer' }, context),
          allowance: new BigNumber(100),
        },
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAuthorizationAuthorizationData', {
          [value.type]: value.value,
        })
        .mockReturnValue(fakeResult);

      result = authorizationToAuthorizationData(value, context);
      expect(result).toBe(fakeResult);
    });
  });

  describe('authorizationDataToAuthorization', () => {
    it('should convert a polkadot AuthorizationData object to an Authorization', () => {
      const context = dsMockUtils.getContextInstance();
      let fakeResult: Authorization = {
        type: AuthorizationType.AttestPrimaryKeyRotation,
        value: expect.objectContaining({ did: 'someDid' }),
      };
      let authorizationData = dsMockUtils.createMockAuthorizationData({
        AttestPrimaryKeyRotation: dsMockUtils.createMockIdentityId('someDid'),
      });

      let result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: AuthorizationType.RotatePrimaryKey,
      };
      authorizationData = dsMockUtils.createMockAuthorizationData('RotatePrimaryKey');

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: AuthorizationType.TransferTicker,
        value: 'SOME_TICKER',
      };
      authorizationData = dsMockUtils.createMockAuthorizationData({
        TransferTicker: dsMockUtils.createMockTicker(fakeResult.value),
      });

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: AuthorizationType.AddMultiSigSigner,
        value: 'someAccount',
      };
      authorizationData = dsMockUtils.createMockAuthorizationData({
        AddMultiSigSigner: dsMockUtils.createMockAccountId(fakeResult.value),
      });

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: AuthorizationType.PortfolioCustody,
        value: expect.objectContaining({ owner: expect.objectContaining({ did: 'someDid' }) }),
      };
      authorizationData = dsMockUtils.createMockAuthorizationData({
        PortfolioCustody: dsMockUtils.createMockPortfolioId({
          did: dsMockUtils.createMockIdentityId('someDid'),
          kind: dsMockUtils.createMockPortfolioKind('Default'),
        }),
      });

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      const portfolioId = new BigNumber(1);
      fakeResult = {
        type: AuthorizationType.PortfolioCustody,
        value: expect.objectContaining({
          owner: expect.objectContaining({ did: 'someDid' }),
          id: portfolioId,
        }),
      };
      authorizationData = dsMockUtils.createMockAuthorizationData({
        PortfolioCustody: dsMockUtils.createMockPortfolioId({
          did: dsMockUtils.createMockIdentityId('someDid'),
          kind: dsMockUtils.createMockPortfolioKind({
            User: dsMockUtils.createMockU64(portfolioId),
          }),
        }),
      });

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      const assetId = '12341234-1234-1234-1234-123412341234';
      fakeResult = {
        type: AuthorizationType.TransferAssetOwnership,
        value: assetId,
      };
      authorizationData = dsMockUtils.createMockAuthorizationData({
        TransferAssetOwnership: dsMockUtils.createMockAssetId(uuidToHex(assetId)),
      });

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: AuthorizationType.JoinIdentity,
        value: { assets: null, portfolios: null, transactions: null, transactionGroups: [] },
      };
      authorizationData = dsMockUtils.createMockAuthorizationData({
        JoinIdentity: dsMockUtils.createMockPermissions({
          asset: dsMockUtils.createMockAssetPermissions('Whole'),
          portfolio: dsMockUtils.createMockPortfolioPermissions('Whole'),
          extrinsic: dsMockUtils.createMockExtrinsicPermissions('Whole'),
        }),
      });

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      const beneficiaryAddress = 'beneficiaryAddress';
      const relayerAddress = 'relayerAddress';
      const allowance = new BigNumber(1000);
      fakeResult = {
        type: AuthorizationType.OldAddRelayerPayingKey,
        value: {
          beneficiary: expect.objectContaining({ address: beneficiaryAddress }),
          subsidizer: expect.objectContaining({ address: relayerAddress }),
          allowance,
        },
      };
      authorizationData = dsMockUtils.createMockAuthorizationData({
        OldAddRelayerPayingKey: [
          dsMockUtils.createMockAccountId(beneficiaryAddress),
          dsMockUtils.createMockAccountId(relayerAddress),
          dsMockUtils.createMockBalance(allowance.shiftedBy(6)),
        ],
      });

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      const type = PermissionGroupType.Full;
      fakeResult = {
        type: AuthorizationType.BecomeAgent,
        value: expect.objectContaining({
          asset: expect.objectContaining({ id: assetId }),
          type,
        }),
      };

      authorizationData = dsMockUtils.createMockAuthorizationData({
        BecomeAgent: [
          dsMockUtils.createMockAssetId(uuidToHex(assetId)),
          dsMockUtils.createMockAgentGroup(type),
        ],
      });

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);

      authorizationData = dsMockUtils.createMockAuthorizationData({
        RotatePrimaryKeyToSecondary: dsMockUtils.createMockPermissions({
          asset: dsMockUtils.createMockAssetPermissions('Whole'),
          portfolio: dsMockUtils.createMockPortfolioPermissions('Whole'),
          extrinsic: dsMockUtils.createMockExtrinsicPermissions('Whole'),
        }),
      });
      fakeResult = {
        type: AuthorizationType.RotatePrimaryKeyToSecondary,
        value: { assets: null, portfolios: null, transactions: null, transactionGroups: [] },
      };

      result = authorizationDataToAuthorization(authorizationData, context);
      expect(result).toEqual(fakeResult);
    });

    it('should throw an error if the authorization has an unsupported type', () => {
      const context = dsMockUtils.getContextInstance();
      const authorizationData = dsMockUtils.createMockAuthorizationData(
        'Whatever' as 'RotatePrimaryKey'
      );

      expect(() => authorizationDataToAuthorization(authorizationData, context)).toThrow(
        'Unsupported Authorization Type. Please contact the Polymesh team'
      );
    });
  });
});

describe('permissionGroupIdentifierToAgentGroup and agentGroupToPermissionGroupIdentifier', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('permissionGroupIdentifierToAgentGroup', () => {
    it('should convert a PermissionGroupIdentifier to a polkadot PolymeshPrimitivesAgentAgentGroup object', () => {
      let value: PermissionGroupIdentifier = PermissionGroupType.PolymeshV1Pia;
      const fakeResult = 'convertedAgentGroup' as unknown as PolymeshPrimitivesAgentAgentGroup;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesAgentAgentGroup', value)
        .mockReturnValue(fakeResult);

      let result = permissionGroupIdentifierToAgentGroup(value, context);

      expect(result).toEqual(fakeResult);

      const custom = new BigNumber(100);
      value = { custom };

      const u32FakeResult = '100' as unknown as u32;

      when(context.createType).calledWith('u32', custom.toString()).mockReturnValue(u32FakeResult);
      when(context.createType)
        .calledWith('PolymeshPrimitivesAgentAgentGroup', { Custom: u32FakeResult })
        .mockReturnValue(fakeResult);

      result = permissionGroupIdentifierToAgentGroup(value, context);

      expect(result).toEqual(fakeResult);
    });
  });

  describe('agentGroupToPermissionGroupIdentifier', () => {
    it('should convert a polkadot PolymeshPrimitivesAgentAgentGroup object to a PermissionGroupIdentifier', () => {
      let agentGroup = dsMockUtils.createMockAgentGroup('Full');

      let result = agentGroupToPermissionGroupIdentifier(agentGroup);
      expect(result).toEqual(PermissionGroupType.Full);

      agentGroup = dsMockUtils.createMockAgentGroup('ExceptMeta');

      result = agentGroupToPermissionGroupIdentifier(agentGroup);
      expect(result).toEqual(PermissionGroupType.ExceptMeta);

      agentGroup = dsMockUtils.createMockAgentGroup('PolymeshV1CAA');

      result = agentGroupToPermissionGroupIdentifier(agentGroup);
      expect(result).toEqual(PermissionGroupType.PolymeshV1Caa);

      agentGroup = dsMockUtils.createMockAgentGroup('PolymeshV1PIA');

      result = agentGroupToPermissionGroupIdentifier(agentGroup);
      expect(result).toEqual(PermissionGroupType.PolymeshV1Pia);

      const id = new BigNumber(1);
      const rawAgId = dsMockUtils.createMockU32(id);
      agentGroup = dsMockUtils.createMockAgentGroup({ Custom: rawAgId });

      result = agentGroupToPermissionGroupIdentifier(agentGroup);
      expect(result).toEqual({ custom: id });
    });
  });
});

describe('authorizationTypeToMeshAuthorizationType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a AuthorizationType to a polkadot AuthorizationType object', () => {
    const value = AuthorizationType.TransferTicker;
    const fakeResult = 'convertedAuthorizationType' as unknown as MeshAuthorizationType;
    const context = dsMockUtils.getContextInstance();

    when(context.createType).calledWith('AuthorizationType', value).mockReturnValue(fakeResult);

    const result = authorizationTypeToMeshAuthorizationType(value, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('authorizationTypeToMiddlewareAuthorizationType', () => {
  it('should convert every AuthorizationType to the name the middleware has for it', () => {
    Object.values(AuthorizationType).forEach(type => {
      expect(authorizationTypeToMiddlewareAuthorizationType(type)).toBe(
        type === AuthorizationType.OldAddRelayerPayingKey ? AuthTypeEnum.AddRelayerPayingKey : type
      );
    });
  });

  it('should throw an error for a type it does not know', () => {
    expect(() =>
      authorizationTypeToMiddlewareAuthorizationType('Foo' as AuthorizationType)
    ).toThrow('Unknown Authorization type');
  });
});

describe('permissionsToMeshPermissions and meshPermissionsToPermissions', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('permissionsToMeshPermissions', () => {
    it('should convert a Permissions to a polkadot PolymeshPrimitivesSecondaryKeyPermissions object (ordering tx alphabetically)', () => {
      let value: Permissions = {
        assets: null,
        transactions: null,
        transactionGroups: [],
        portfolios: null,
      };
      const fakeResult = 'convertedPermission' as unknown as MeshPermissions;
      const context = dsMockUtils.getContextInstance();

      const createTypeMock = context.createType;

      let fakeExtrinsicPermissionsResult: unknown =
        'convertedExtrinsicPermissions' as unknown as ExtrinsicPermissions;
      when(context.createType)
        .calledWith('PolymeshPrimitivesSecondaryKeyExtrinsicPermissions', 'Whole')
        .mockReturnValue(
          fakeExtrinsicPermissionsResult as unknown as PolymeshPrimitivesSecondaryKeyExtrinsicPermissions
        );

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyPermissions', {
          asset: 'Whole',
          extrinsic: fakeExtrinsicPermissionsResult,
          portfolio: 'Whole',
        })
        .mockReturnValue(fakeResult);

      let result = permissionsToMeshPermissions(value, context);
      expect(result).toEqual(fakeResult);

      fakeExtrinsicPermissionsResult = {
        These: [
          {
            palletName: 'Identity',
            dispatchableNames: {
              These: ['add_claim'],
            },
          },
          {
            palletName: 'Sto',
            dispatchableNames: {
              These: ['create_fundraiser', 'invest'],
            },
          },
        ],
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyExtrinsicPermissions', expect.anything())
        .mockReturnValue(
          fakeExtrinsicPermissionsResult as unknown as PolymeshPrimitivesSecondaryKeyExtrinsicPermissions
        );

      const assetId = '12341234-1234-1234-1234-123412341234';
      const did = 'someDid';
      value = {
        assets: {
          values: [entityMockUtils.getFungibleAssetInstance({ assetId })],
          type: PermissionType.Include,
        },
        transactions: {
          values: [TxTags.sto.Invest, TxTags.identity.AddClaim, TxTags.sto.CreateFundraiser],
          type: PermissionType.Include,
        },
        transactionGroups: [],
        portfolios: {
          values: [entityMockUtils.getDefaultPortfolioInstance({ did })],
          type: PermissionType.Include,
        },
      };

      const rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
      const rawPortfolioId = dsMockUtils.createMockPortfolioId({
        did: dsMockUtils.createMockIdentityId(did),
        kind: dsMockUtils.createMockPortfolioKind('Default'),
      });
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyPermissions', {
          asset: {
            These: [rawAssetId],
          },
          extrinsic: fakeExtrinsicPermissionsResult,
          portfolio: {
            These: [rawPortfolioId],
          },
        })
        .mockReturnValue(fakeResult);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(assetId))
        .mockReturnValue(rawAssetId);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityIdPortfolioId', expect.anything())
        .mockReturnValue(rawPortfolioId);

      result = permissionsToMeshPermissions(value, context);
      expect(result).toEqual(fakeResult);

      // asset and portfolio permissions may still exclude; only transaction permissions may not
      fakeExtrinsicPermissionsResult = 'wholeStoPermissions';

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyExtrinsicPermissions', {
          These: new Map([['Sto', { extrinsics: 'Whole' }]]),
        })
        .mockReturnValue(
          fakeExtrinsicPermissionsResult as unknown as PolymeshPrimitivesSecondaryKeyExtrinsicPermissions
        );

      value = {
        assets: {
          values: [entityMockUtils.getFungibleAssetInstance({ assetId })],
          type: PermissionType.Exclude,
        },
        transactions: {
          values: [ModuleName.Sto],
          type: PermissionType.Include,
        },
        transactionGroups: [],
        portfolios: {
          values: [entityMockUtils.getDefaultPortfolioInstance({ did })],
          type: PermissionType.Exclude,
        },
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyPermissions', {
          asset: {
            Except: [rawAssetId],
          },
          extrinsic: fakeExtrinsicPermissionsResult,
          portfolio: {
            Except: [rawPortfolioId],
          },
        })
        .mockReturnValue(fakeResult);

      result = permissionsToMeshPermissions(value, context);
      expect(result).toEqual(fakeResult);

      fakeExtrinsicPermissionsResult = {
        These: [
          {
            palletName: 'Identity',
            dispatchableNames: {
              These: ['add_claim'],
            },
          },
        ],
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyExtrinsicPermissions', expect.anything())
        .mockReturnValue(
          fakeExtrinsicPermissionsResult as unknown as PolymeshPrimitivesSecondaryKeyExtrinsicPermissions
        );

      const assetIds = [
        '0x11111111111111111111111111111111',
        '0x00000000000000000000000000000000',
        '0x33333333333333333333333333333333',
      ];

      value = {
        assets: {
          values: assetIds.map(t =>
            entityMockUtils.getFungibleAssetInstance({ assetId: hexToUuid(t) })
          ),
          type: PermissionType.Include,
        },
        transactions: {
          values: [TxTags.identity.AddClaim],
          type: PermissionType.Include,
        },
        transactionGroups: [],
        portfolios: {
          values: [entityMockUtils.getDefaultPortfolioInstance({ did })],
          type: PermissionType.Include,
        },
      };

      const rawAssetIds = assetIds.map(t => dsMockUtils.createMockAssetId(t));
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesSecondaryKeyPermissions', {
          asset: { These: [rawAssetIds[1], rawAssetIds[0], rawAssetIds[2]] },
          extrinsic: fakeExtrinsicPermissionsResult,
          portfolio: { These: [rawPortfolioId] },
        })
        .mockReturnValue(fakeResult);

      assetIds.forEach((t, i) =>
        when(createTypeMock)
          .calledWith('PolymeshPrimitivesAssetAssetId', t)
          .mockReturnValue(rawAssetIds[i]!)
      );

      result = permissionsToMeshPermissions(value, context);
      expect(result).toEqual(fakeResult);
    });

    it('should throw an error if attempting to add permissions for specific transactions as well as the entire module', () => {
      const value: Permissions = {
        assets: null,
        transactions: {
          values: [TxTags.sto.Invest, ModuleName.Sto],
          type: PermissionType.Include,
        },
        transactionGroups: [],
        portfolios: null,
      };
      const context = dsMockUtils.getContextInstance();

      expect(() => permissionsToMeshPermissions(value, context)).toThrow(
        'Attempting to add permissions for specific transactions as well as the entire module'
      );
    });

    it('should refuse transaction permissions that exclude transactions', () => {
      const context = dsMockUtils.getContextInstance();
      const value: Permissions = {
        assets: null,
        transactions: {
          values: [ModuleName.Sto],
          type: PermissionType.Exclude,
        },
        transactionGroups: [],
        portfolios: null,
      };

      expect(() => permissionsToMeshPermissions(value, context)).toThrow(
        'Transaction permissions cannot exclude transactions. List the transactions to allow instead'
      );
    });
  });

  describe('meshPermissionsToPermissions', () => {
    it('should convert a polkadot Permissions object to a Permissions', () => {
      const context = dsMockUtils.getContextInstance();
      const assetId = '0x12341234123412341234123412341234';
      const did = 'someDid';
      const rawIdentityName = dsMockUtils.createMockText('Identity');
      const rawAuthorshipName = dsMockUtils.createMockText('Authorship');

      const rawIdentityPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          These: [dsMockUtils.createMockText('add_claim')],
        }),
      });

      const rawAuthorshipPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName('Whole'),
      });

      const permissionsMap = new Map();
      permissionsMap.set(rawIdentityName, rawIdentityPermissions);
      permissionsMap.set(rawAuthorshipName, rawAuthorshipPermissions);

      let fakeResult: Permissions = {
        assets: {
          values: [expect.objectContaining({ id: hexToUuid(assetId) })],
          type: PermissionType.Include,
        },
        transactions: {
          type: PermissionType.Include,
          values: [TxTags.identity.AddClaim, ModuleName.Authorship],
        },
        transactionGroups: [],
        portfolios: {
          values: [expect.objectContaining({ owner: expect.objectContaining({ did }) })],
          type: PermissionType.Include,
        },
      };
      let permissions = dsMockUtils.createMockPermissions({
        asset: dsMockUtils.createMockAssetPermissions({
          These: [dsMockUtils.createMockAssetId(assetId)],
        }),
        extrinsic: dsMockUtils.createMockExtrinsicPermissions({
          These: dsMockUtils.createMockBtreeMap(permissionsMap),
        }),
        portfolio: dsMockUtils.createMockPortfolioPermissions({
          These: [
            dsMockUtils.createMockPortfolioId({
              did: dsMockUtils.createMockIdentityId(did),
              kind: dsMockUtils.createMockPortfolioKind('Default'),
            }),
          ],
        }),
      });

      let result = meshPermissionsToPermissions(permissions, context);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        assets: null,
        transactions: null,
        transactionGroups: [],
        portfolios: null,
      };
      permissions = dsMockUtils.createMockPermissions({
        asset: dsMockUtils.createMockAssetPermissions('Whole'),
        portfolio: dsMockUtils.createMockPortfolioPermissions('Whole'),
        extrinsic: dsMockUtils.createMockExtrinsicPermissions('Whole'),
      });

      result = meshPermissionsToPermissions(permissions, context);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        assets: {
          values: [expect.objectContaining({ id: hexToUuid(assetId) })],
          type: PermissionType.Exclude,
        },
        transactions: {
          type: PermissionType.Exclude,
          values: [ModuleName.Identity],
          exceptions: [TxTags.identity.AddClaim],
        },
        transactionGroups: [],
        portfolios: {
          values: [expect.objectContaining({ owner: expect.objectContaining({ did }) })],
          type: PermissionType.Exclude,
        },
      };

      const rawIdentityExpectPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          Except: [dsMockUtils.createMockText('add_claim')],
        }),
      });

      const exceptPermissionsMap = new Map();
      exceptPermissionsMap.set(rawIdentityName, rawIdentityExpectPermissions);

      permissions = dsMockUtils.createMockPermissions({
        asset: dsMockUtils.createMockAssetPermissions({
          Except: [dsMockUtils.createMockAssetId(assetId)],
        }),
        extrinsic: dsMockUtils.createMockExtrinsicPermissions({
          Except: dsMockUtils.createMockBtreeMap(exceptPermissionsMap),
        }),
        portfolio: dsMockUtils.createMockPortfolioPermissions({
          Except: [
            dsMockUtils.createMockPortfolioId({
              did: dsMockUtils.createMockIdentityId(did),
              kind: dsMockUtils.createMockPortfolioKind('Default'),
            }),
          ],
        }),
      });

      result = meshPermissionsToPermissions(permissions, context);
      expect(result).toEqual(fakeResult);
    });
  });

  describe('meshPermissionsToPermissionsV2', () => {
    beforeEach(() => {
      dsMockUtils.createQueryMock('identity', 'keyAssetPermissions');
      dsMockUtils.createQueryMock('identity', 'keyExtrinsicPermissions');
      dsMockUtils.createQueryMock('identity', 'keyPortfolioPermissions');
    });

    it('should convert an Account object to a Permissions', async () => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
      dsMockUtils.createQueryMock('identity', 'keyAssetPermissions');
      dsMockUtils.createQueryMock('identity', 'keyExtrinsicPermissions');
      dsMockUtils.createQueryMock('identity', 'keyPortfolioPermissions');
      const context = dsMockUtils.getContextInstance();
      const assetId = '0x12341234123412341234123412341234';
      const did = 'someDid';

      const rawIdentityName = dsMockUtils.createMockText('Identity');
      const rawAuthorshipName = dsMockUtils.createMockText('Authorship');

      const rawIdentityPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          These: [dsMockUtils.createMockText('add_claim')],
        }),
      });

      const rawAuthorshipPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName('Whole'),
      });

      const permissionsMap = new Map();
      permissionsMap.set(rawIdentityName, rawIdentityPermissions);
      permissionsMap.set(rawAuthorshipName, rawAuthorshipPermissions);

      let fakeResult: Permissions = {
        assets: {
          values: [expect.objectContaining({ id: hexToUuid(assetId) })],
          type: PermissionType.Include,
        },
        transactions: {
          type: PermissionType.Include,
          values: [TxTags.identity.AddClaim, ModuleName.Authorship],
        },
        transactionGroups: [],
        portfolios: {
          values: [expect.objectContaining({ owner: expect.objectContaining({ did }) })],
          type: PermissionType.Include,
        },
      };

      dsMockUtils.getQueryMultiMock().mockResolvedValue([
        dsMockUtils.createMockOption(
          dsMockUtils.createMockAssetPermissions({
            These: [dsMockUtils.createMockAssetId(assetId)],
          })
        ),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockExtrinsicPermissions({
            These: dsMockUtils.createMockBtreeMap(permissionsMap),
          })
        ),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockPortfolioPermissions({
            These: [
              dsMockUtils.createMockPortfolioId({
                did: dsMockUtils.createMockIdentityId(did),
                kind: dsMockUtils.createMockPortfolioKind('Default'),
              }),
            ],
          })
        ),
      ]);

      let result = await meshPermissionsToPermissionsV2(
        entityMockUtils.getAccountInstance(),
        context
      );
      expect(result.permissions).toEqual(fakeResult);
      expect(result.unmatchedPermissions).toEqual([]);

      fakeResult = {
        assets: null,
        transactions: null,
        transactionGroups: [],
        portfolios: null,
      };

      dsMockUtils
        .getQueryMultiMock()
        .mockResolvedValue([
          dsMockUtils.createMockOption(),
          dsMockUtils.createMockOption(),
          dsMockUtils.createMockOption(),
        ]);

      result = await meshPermissionsToPermissionsV2(entityMockUtils.getMultiSigInstance(), context);
      expect(result.permissions).toEqual(fakeResult);
      expect(result.unmatchedPermissions).toEqual([]);

      fakeResult = {
        assets: {
          values: [expect.objectContaining({ id: hexToUuid(assetId) })],
          type: PermissionType.Exclude,
        },
        transactions: {
          type: PermissionType.Exclude,
          values: [ModuleName.Identity],
          exceptions: [TxTags.identity.AddClaim],
        },
        transactionGroups: [],
        portfolios: {
          values: [expect.objectContaining({ owner: expect.objectContaining({ did }) })],
          type: PermissionType.Exclude,
        },
      };

      const rawIdentityExpectPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          Except: [dsMockUtils.createMockText('add_claim')],
        }),
      });

      const exceptPermissionsMap = new Map();
      exceptPermissionsMap.set(rawIdentityName, rawIdentityExpectPermissions);

      dsMockUtils.getQueryMultiMock().mockResolvedValue([
        dsMockUtils.createMockOption(
          dsMockUtils.createMockAssetPermissions({
            Except: [dsMockUtils.createMockAssetId(assetId)],
          })
        ),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockExtrinsicPermissions({
            Except: dsMockUtils.createMockBtreeMap(exceptPermissionsMap),
          })
        ),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockPortfolioPermissions({
            Except: [
              dsMockUtils.createMockPortfolioId({
                did: dsMockUtils.createMockIdentityId(did),
                kind: dsMockUtils.createMockPortfolioKind('Default'),
              }),
            ],
          })
        ),
      ]);

      result = await meshPermissionsToPermissionsV2(entityMockUtils.getAccountInstance(), context);
      expect(result.permissions).toEqual(fakeResult);
      expect(result.unmatchedPermissions).toEqual([]);
    });

    it('should filter out incorrectly cased modules and extrinsics', async () => {
      const context = dsMockUtils.getContextInstance();
      const rawIdentityName = dsMockUtils.createMockText('identity');
      const rawAuthorshipName = dsMockUtils.createMockText('Asset');
      const rawUnknownModuleName = dsMockUtils.createMockText('UnknownModule');
      const rawKnownModuleName = dsMockUtils.createMockText('Checkpoint');

      const rawIdentityPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          These: [dsMockUtils.createMockText('add_claim')],
        }),
      });

      const rawAssetPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          These: [dsMockUtils.createMockText('createAsset')],
        }),
      });

      const rawWholePermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName('Whole'),
      });

      const rawUnknownExtrinsicPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          These: [dsMockUtils.createMockText('unknown_extrinsic')],
        }),
      });

      const permissionsMap = new Map();
      permissionsMap.set(rawIdentityName, rawIdentityPermissions);
      permissionsMap.set(rawAuthorshipName, rawAssetPermissions);
      permissionsMap.set(rawUnknownModuleName, rawWholePermissions);
      permissionsMap.set(rawKnownModuleName, rawUnknownExtrinsicPermissions);

      dsMockUtils.getQueryMultiMock().mockResolvedValue([
        dsMockUtils.createMockOption(),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockExtrinsicPermissions({
            These: dsMockUtils.createMockBtreeMap(permissionsMap),
          })
        ),
        dsMockUtils.createMockOption(),
      ]);

      const result = await meshPermissionsToPermissionsV2(
        entityMockUtils.getAccountInstance(),
        context
      );
      // we are not filtering out the unmatched extrinsics
      expect(result.permissions?.transactions?.values).toEqual([
        'unknownModule',
        'checkpoint.unknownExtrinsic',
      ]);
      expect(result.unmatchedPermissions).toEqual([
        'identity',
        'Asset.createAsset',
        // since the module and extrinsic follow the same naming convention, they are converted to lowercase and camel case
        'unknownModule',
        'checkpoint.unknownExtrinsic',
      ]);
    });

    it('should handle except case for dispatchable names', async () => {
      const context = dsMockUtils.getContextInstance();
      const rawIdentityName = dsMockUtils.createMockText('Identity');
      const rawAssetName = dsMockUtils.createMockText('Asset');

      // Create mock permissions with except case
      const rawIdentityPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          Except: [
            dsMockUtils.createMockText('add_claim'), // valid
            dsMockUtils.createMockText('some_tag'),
          ],
        }),
      });

      const rawAssetPermissions = dsMockUtils.createMockPalletPermissions({
        extrinsics: dsMockUtils.createMockExtrinsicName({
          Except: [dsMockUtils.createMockText('invalid_Tx')],
        }),
      });

      const permissionsMap = new Map();
      permissionsMap.set(rawIdentityName, rawIdentityPermissions);
      permissionsMap.set(rawAssetName, rawAssetPermissions);

      dsMockUtils.getQueryMultiMock().mockResolvedValue([
        dsMockUtils.createMockOption(),
        dsMockUtils.createMockOption(
          dsMockUtils.createMockExtrinsicPermissions({
            These: dsMockUtils.createMockBtreeMap(permissionsMap),
          })
        ),
        dsMockUtils.createMockOption(),
      ]);

      const result = await meshPermissionsToPermissionsV2(
        entityMockUtils.getAccountInstance(),
        context
      );

      // Verify exceptions are properly handled
      expect(result.permissions?.transactions?.exceptions).toEqual([
        'identity.addClaim',
        'identity.someTag',
      ]);

      // Verify unmatched permissions are properly concatenated with module name
      expect(result.unmatchedPermissions).toEqual(['Asset.invalid_Tx', 'identity.someTag']);

      // Verify module level permissions
      expect(result.permissions?.transactions?.values).toEqual(['identity', 'asset']);
    });
  });
});

describe('bigNumberToU64 and u64ToBigNumber', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('bigNumberToU64', () => {
    it('should convert a number to a polkadot u64 object', () => {
      const value = new BigNumber(100);
      const fakeResult = '100' as unknown as u64;
      const context = dsMockUtils.getContextInstance();

      when(context.createType).calledWith('u64', value.toString()).mockReturnValue(fakeResult);

      const result = bigNumberToU64(value, context);

      expect(result).toBe(fakeResult);
    });

    it('should throw an error if the number is negative', () => {
      const value = new BigNumber(-100);
      const context = dsMockUtils.getContextInstance();

      expect(() => bigNumberToU64(value, context)).toThrow();
    });

    it('should throw an error if the number is not an integer', () => {
      const value = new BigNumber(1.5);
      const context = dsMockUtils.getContextInstance();

      expect(() => bigNumberToU64(value, context)).toThrow();
    });
  });

  describe('u64ToBigNumber', () => {
    it('should convert a polkadot u64 object to a BigNumber', () => {
      const fakeResult = new BigNumber(100);
      const num = dsMockUtils.createMockU64(fakeResult);

      const result = u64ToBigNumber(num);
      expect(result).toEqual(new BigNumber(fakeResult));
    });
  });
});

describe('bigNumberToU16', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a number to a polkadot u16 object', () => {
    const value = new BigNumber(100);
    const fakeResult = '100' as unknown as u16;
    const context = dsMockUtils.getContextInstance();

    when(context.createType).calledWith('u16', value.toString()).mockReturnValue(fakeResult);

    const result = bigNumberToU16(value, context);

    expect(result).toBe(fakeResult);
  });

  it('should throw an error if the number is negative', () => {
    const value = new BigNumber(-100);
    const context = dsMockUtils.getContextInstance();

    expect(() => bigNumberToU16(value, context)).toThrow();
  });

  it('should throw an error if the number is not an integer', () => {
    const value = new BigNumber(1.5);
    const context = dsMockUtils.getContextInstance();

    expect(() => bigNumberToU16(value, context)).toThrow();
  });
});

describe('bigNumberToU32 and u32ToBigNumber', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('bigNumberToU32', () => {
    it('should convert a number to a polkadot u32 object', () => {
      const value = new BigNumber(100);
      const fakeResult = '100' as unknown as u32;
      const context = dsMockUtils.getContextInstance();

      when(context.createType).calledWith('u32', value.toString()).mockReturnValue(fakeResult);

      const result = bigNumberToU32(value, context);

      expect(result).toBe(fakeResult);
    });

    it('should throw an error if the number is negative', () => {
      const value = new BigNumber(-100);
      const context = dsMockUtils.getContextInstance();

      expect(() => bigNumberToU32(value, context)).toThrow();
    });

    it('should throw an error if the number is not an integer', () => {
      const value = new BigNumber(1.5);
      const context = dsMockUtils.getContextInstance();

      expect(() => bigNumberToU32(value, context)).toThrow();
    });
  });

  describe('u32ToBigNumber', () => {
    it('should convert a polkadot u32 object to a BigNumber', () => {
      const fakeResult = new BigNumber(100);
      const num = dsMockUtils.createMockU32(fakeResult);

      const result = u32ToBigNumber(num);
      expect(result).toEqual(new BigNumber(fakeResult));
    });
  });
});

describe('bigNumberToU128', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a number to a polkadot u128 object', () => {
    const value = new BigNumber(100);
    const fakeResult = '100' as unknown as u128;
    const context = dsMockUtils.getContextInstance();

    when(context.createType).calledWith('u128', value.toString()).mockReturnValue(fakeResult);

    const result = bigNumberToU128(value, context);

    expect(result).toBe(fakeResult);
  });

  it('should spell out a value too large for decimal notation', () => {
    // `Balance::MAX`; `toString` would give "3.40282366920938463463374607431768211455e+38"
    const value = new BigNumber(2).exponentiatedBy(128).minus(1);
    const fakeResult = 'max' as unknown as u128;
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('u128', '340282366920938463463374607431768211455')
      .mockReturnValue(fakeResult);

    const result = bigNumberToU128(value, context);

    expect(result).toBe(fakeResult);
  });

  it('should throw an error if the number is negative', () => {
    const value = new BigNumber(-100);
    const context = dsMockUtils.getContextInstance();

    expect(() => bigNumberToU128(value, context)).toThrow();
  });

  it('should throw an error if the number is not an integer', () => {
    const value = new BigNumber(1.5);
    const context = dsMockUtils.getContextInstance();

    expect(() => bigNumberToU128(value, context)).toThrow();
  });
});

describe('u128ToBigNumber', () => {
  it('should convert a polkadot u128 object to a BigNumber', () => {
    const fakeResult = new BigNumber(100);
    const num = dsMockUtils.createMockU128(fakeResult);

    const result = u128ToBigNumber(num);
    expect(result).toEqual(new BigNumber(fakeResult));
  });
});

describe('u128ToStatValue', () => {
  it('should convert u128 to BigNumber without shifting for Count stat types', () => {
    const fakeValue = new BigNumber(1000000);
    const num = dsMockUtils.createMockU128(fakeValue);

    const resultCount = u128ToStatValue(num, StatType.Count);
    const resultScopedCount = u128ToStatValue(num, StatType.ScopedCount);

    expect(resultCount).toEqual(fakeValue);
    expect(resultScopedCount).toEqual(fakeValue);
  });

  it('should convert u128 to BigNumber with -6 decimal shift for Balance stat types', () => {
    const fakeValue = new BigNumber(1000000);
    const num = dsMockUtils.createMockU128(fakeValue);

    const resultBalance = u128ToStatValue(num, StatType.Balance);
    const resultScopedBalance = u128ToStatValue(num, StatType.ScopedBalance);

    expect(resultBalance).toEqual(new BigNumber(1)); // 1000000 / 10^6 = 1
    expect(resultScopedBalance).toEqual(new BigNumber(1)); // 1000000 / 10^6 = 1
  });
});

describe('u16ToBigNumber', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('u16ToBigNumber', () => {
    it('should convert a polkadot u32 object to a BigNumber', () => {
      const fakeResult = new BigNumber(100);
      const num = dsMockUtils.createMockU16(fakeResult);

      const result = u16ToBigNumber(num);
      expect(result).toEqual(new BigNumber(fakeResult));
    });
  });
});

describe('u8ToBigNumber', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot u8 object to a BigNumber', () => {
    const fakeResult = new BigNumber(100);
    const num = dsMockUtils.createMockU8(fakeResult);

    const result = u8ToBigNumber(num);
    expect(result).toEqual(new BigNumber(fakeResult));
  });
});

describe('percentageToPermill and permillToBigNumber', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('percentageToPermill', () => {
    it('should convert a number to a polkadot Permill object', () => {
      const value = new BigNumber(49);
      const fakeResult = '100' as unknown as Permill;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('Permill', value.multipliedBy(Math.pow(10, 4)).toString())
        .mockReturnValue(fakeResult);

      const result = percentageToPermill(value, context);

      expect(result).toBe(fakeResult);
    });

    it('should throw an error if the number is negative', () => {
      const value = new BigNumber(-10);
      const context = dsMockUtils.getContextInstance();

      expect(() => percentageToPermill(value, context)).toThrow();
    });

    it('should throw an error if the number is greater than 100', () => {
      const value = new BigNumber(250);
      const context = dsMockUtils.getContextInstance();

      expect(() => percentageToPermill(value, context)).toThrow();
    });
  });

  describe('permillToBigNumber', () => {
    it('should convert a polkadot Permill object to a BigNumber', () => {
      const fakeResult = new BigNumber(490000);
      const permill = dsMockUtils.createMockPermill(fakeResult);

      const result = permillToBigNumber(permill);
      expect(result).toEqual(new BigNumber(49));
    });
  });
});

describe('bigNumberToBalance and balanceToBigNumber', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('bigNumberToBalance', () => {
    it('should convert a number to a polkadot Balance object', () => {
      let value = new BigNumber(100);
      const fakeResult = '100' as unknown as Balance;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('Balance', value.multipliedBy(Math.pow(10, 6)).toString())
        .mockReturnValue(fakeResult);

      let result = bigNumberToBalance(value, context, false);

      expect(result).toBe(fakeResult);

      value = new BigNumber(100.1);

      when(context.createType)
        .calledWith('Balance', value.multipliedBy(Math.pow(10, 6)).toString())
        .mockReturnValue(fakeResult);

      result = bigNumberToBalance(value, context);

      expect(result).toBe(fakeResult);

      value = new BigNumber('');

      when(context.createType)
        .calledWith('Balance', value.multipliedBy(Math.pow(10, 6)).toString())
        .mockReturnValue(fakeResult);

      expect(result).toBe(fakeResult);

      value = new BigNumber(Number.NaN);

      when(context.createType)
        .calledWith('Balance', value.multipliedBy(Math.pow(10, 6)).toString())
        .mockReturnValue(fakeResult);

      result = bigNumberToBalance(value, context);

      expect(result).toBe(fakeResult);
    });

    it('should throw an error if the value exceeds the max balance', () => {
      const value = new BigNumber(Math.pow(20, 15));
      const context = dsMockUtils.getContextInstance();

      let error;

      try {
        bigNumberToBalance(value, context);
      } catch (err) {
        error = err;
      }

      expect(error.message).toBe('The value exceeds the maximum possible balance');
      expect(error.data).toMatchObject({ currentValue: value, amountLimit: MAX_BALANCE });
    });

    it('should throw an error if the value has more decimal places than allowed', () => {
      const value = new BigNumber(50.1234567);
      const context = dsMockUtils.getContextInstance();

      let error;

      try {
        bigNumberToBalance(value, context);
      } catch (err) {
        error = err;
      }

      expect(error.message).toBe('The value has more decimal places than allowed');
      expect(error.data).toMatchObject({ currentValue: value, decimalsLimit: MAX_DECIMALS });
    });

    it('should throw an error if the value has decimals and the Asset is indivisible', () => {
      const value = new BigNumber(50.1234567);
      const context = dsMockUtils.getContextInstance();

      expect(() => bigNumberToBalance(value, context, false)).toThrow(
        'The value has decimals but the Asset is indivisible'
      );
    });
  });

  describe('balanceToBigNumber', () => {
    it('should convert a polkadot Balance object to a BigNumber', () => {
      const fakeResult = new BigNumber(100);
      const balance = dsMockUtils.createMockBalance(fakeResult);

      const result = balanceToBigNumber(balance);
      expect(result).toEqual(new BigNumber(fakeResult).shiftedBy(-6));
    });
  });
});

describe('isIsinValid, isCusipValid and isLeiValid', () => {
  describe('isIsinValid', () => {
    it('should return if the Isin value identifier is valid or not', () => {
      const correct = isIsinValid('US0378331005');
      let incorrect = isIsinValid('US0373431005');

      expect(correct).toBeTruthy();
      expect(incorrect).toBeFalsy();

      incorrect = isIsinValid('US0373431');
      expect(incorrect).toBeFalsy();
    });
  });

  describe('isCusipValid', () => {
    it('should return if the Cusip value identifier is valid or not', () => {
      const correct = isCusipValid('037833100');
      let incorrect = isCusipValid('037831200');

      expect(correct).toBeTruthy();
      expect(incorrect).toBeFalsy();

      incorrect = isCusipValid('037831');

      expect(incorrect).toBeFalsy();

      incorrect = isCusipValid('0378312CD');

      expect(incorrect).toBeFalsy();
    });
  });

  describe('isLeiValid', () => {
    it('should return if the Lei value identifier is valid or not', () => {
      const correct = isLeiValid('724500VKKSH9QOLTFR81');
      let incorrect = isLeiValid('969500T3MBS4SQAMHJ45');

      expect(correct).toBeTruthy();
      expect(incorrect).toBeFalsy();

      incorrect = isLeiValid('969500T3MS4SQAMHJ4');
      expect(incorrect).toBeFalsy();
    });
  });

  describe('isFigiValid', () => {
    it('should return if the Figi value identifier is valid or not', () => {
      const validIdentifiers = [
        'BBG000BLNQ16',
        'NRG92C84SB39',
        'BBG0013YWBF3',
        'BBG00H9NR574',
        'BBG00094DJF9',
        'BBG016V71XT0',
      ];

      validIdentifiers.forEach(identifier => expect(isFigiValid(identifier)).toBeTruthy());

      const invalidIdentifiers = [
        'BBG00024DJF9', // Bad check digit
        'BSG00024DJF9', // disallowed prefix
        'BBB00024DJF9', // 3rd char not G
        'BBG00024AEF9', // vowels not allowed
      ];

      invalidIdentifiers.forEach(identifier => expect(isFigiValid(identifier)).toBeFalsy());
    });
  });
});

describe('stringToMemo', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a string to a polkadot PolymeshPrimitivesMemo object', () => {
    const value = 'someDescription';
    const fakeResult = 'memoDescription' as unknown as PolymeshPrimitivesMemo;
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('PolymeshPrimitivesMemo', padString(value, 32))
      .mockReturnValue(fakeResult);

    const result = stringToMemo(value, context);

    expect(result).toEqual(fakeResult);
  });

  it('should throw an error if the value exceeds the maximum length', () => {
    const value = 'someVeryLongDescriptionThatIsDefinitelyLongerThanTheMaxLength';
    const context = dsMockUtils.getContextInstance();

    expect(() => stringToMemo(value, context)).toThrow('Max memo length exceeded');
  });
});

describe('internalSecurityTypeToAssetType and assetTypeToKnownOrId', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('internalAssetTypeToAssetType', () => {
    it('should convert an AssetType to a polkadot PolymeshPrimitivesAssetAssetType object', () => {
      const value = KnownAssetType.Commodity;
      const fakeResult = 'CommodityEnum' as unknown as PolymeshPrimitivesAssetAssetType;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetAssetType', value)
        .mockReturnValue(fakeResult);

      const result = internalAssetTypeToAssetType(value, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('internalNftTypeToNftType', () => {
    it('should convert an NftType to a polkadot PolymeshPrimitivesAssetAssetType object', () => {
      const value = KnownNftType.Derivative;
      const fakeResult = 'DerivativeEnum' as unknown as PolymeshPrimitivesAssetNonFungibleType;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetNonFungibleType', value)
        .mockReturnValue(fakeResult);

      const result = internalNftTypeToNftType(value, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('assetTypeToKnownOrId', () => {
    it('should convert a polkadot PolymeshPrimitivesAssetAssetType object to a string', () => {
      let fakeResult = KnownAssetType.Commodity;
      let assetType = dsMockUtils.createMockAssetType(fakeResult);

      let result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);
      expect(result.type).toEqual('Fungible');

      fakeResult = KnownAssetType.EquityCommon;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.EquityPreferred;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.Commodity;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.FixedIncome;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.Reit;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.Fund;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.RevenueShareAgreement;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.StructuredProduct;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.Derivative;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownAssetType.StableCoin;
      assetType = dsMockUtils.createMockAssetType(fakeResult);

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      assetType = dsMockUtils.createMockAssetType({
        Custom: dsMockUtils.createMockU32(new BigNumber(1)),
      });

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(new BigNumber(1));
    });

    it('should convert NFT type values', () => {
      let fakeResult = KnownNftType.Derivative;
      let assetType = dsMockUtils.createMockAssetType({
        NonFungible: dsMockUtils.createMockNftType(fakeResult),
      });

      let result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);
      expect(result.type).toEqual('NonFungible');

      fakeResult = KnownNftType.Invoice;
      assetType = dsMockUtils.createMockAssetType({
        NonFungible: dsMockUtils.createMockNftType(fakeResult),
      });

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      fakeResult = KnownNftType.FixedIncome;
      assetType = dsMockUtils.createMockAssetType({
        NonFungible: dsMockUtils.createMockNftType(fakeResult),
      });

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(fakeResult);

      assetType = dsMockUtils.createMockAssetType({
        NonFungible: dsMockUtils.createMockNftType({
          Custom: dsMockUtils.createMockU32(new BigNumber(2)),
        }),
      });

      result = assetTypeToKnownOrId(assetType);
      expect(result.value).toEqual(new BigNumber(2));
    });
  });
});

describe('posRatioToBigNumber', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot PolymeshPrimitivesPosRatio object to a BigNumber', () => {
    const numerator = new BigNumber(1);
    const denominator = new BigNumber(1);
    const balance = dsMockUtils.createMockPosRatio(numerator, denominator);

    const result = posRatioToBigNumber(balance);
    expect(result).toEqual(new BigNumber(numerator).dividedBy(new BigNumber(denominator)));
  });
});

describe('nameToAssetName', () => {
  let mockContext: Mocked<Context>;
  let nameMaxLength: BigNumber;
  let rawNameMaxLength: u32;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    nameMaxLength = new BigNumber(10);
    rawNameMaxLength = dsMockUtils.createMockU32(nameMaxLength);

    dsMockUtils.setConstMock('asset', 'assetNameMaxLength', {
      returnValue: rawNameMaxLength,
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if Asset name exceeds max length', () => {
    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Asset name length exceeded',
      data: {
        maxLength: nameMaxLength,
      },
    });

    expect(() => nameToAssetName('TOO_LONG_NAME', mockContext)).toThrowError(expectedError);
  });

  it('should convert Asset name to Bytes', () => {
    const name = 'SOME_NAME';
    const fakeName = 'fakeName' as unknown as Bytes;
    when(mockContext.createType).calledWith('Bytes', name).mockReturnValue(fakeName);

    const result = nameToAssetName(name, mockContext);
    expect(result).toEqual(fakeName);
  });
});

describe('fundingRoundToAssetFundingRound', () => {
  let mockContext: Mocked<Context>;
  let fundingRoundNameMaxLength: BigNumber;
  let rawFundingRoundNameMaxLength: u32;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    fundingRoundNameMaxLength = new BigNumber(10);
    rawFundingRoundNameMaxLength = dsMockUtils.createMockU32(fundingRoundNameMaxLength);

    dsMockUtils.setConstMock('asset', 'fundingRoundNameMaxLength', {
      returnValue: rawFundingRoundNameMaxLength,
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if funding round name exceeds max length', () => {
    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Asset funding round name length exceeded',
      data: {
        maxLength: fundingRoundNameMaxLength,
      },
    });

    expect(() =>
      fundingRoundToAssetFundingRound('TOO_LONG_FUNDING_ROUND_NAME', mockContext)
    ).toThrowError(expectedError);
  });

  it('should convert funding round name to Bytes', () => {
    const name = 'SOME_NAME';
    const fakeFundingRoundName = 'fakeFundingRoundName' as unknown as Bytes;
    when(mockContext.createType).calledWith('Bytes', name).mockReturnValue(fakeFundingRoundName);

    const result = fundingRoundToAssetFundingRound(name, mockContext);
    expect(result).toEqual(fakeFundingRoundName);
  });
});

describe('securityIdentifierToAssetIdentifier and assetIdentifierToSecurityIdentifier', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('securityIdentifierToAssetIdentifier', () => {
    it('should convert a SecurityIdentifier to a polkadot AssetIdentifier object', () => {
      const isinValue = 'US0378331005';
      // cSpell: disable-next-line
      const leiValue = '724500VKKSH9QOLTFR81';
      const cusipValue = '037833100';
      const figiValue = 'BBG00H9NR574';

      let value = { type: SecurityIdentifierType.Isin, value: isinValue };
      const fakeResult = 'IsinEnum' as unknown as PolymeshPrimitivesAssetIdentifier;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetIdentifier', {
          [SecurityIdentifierType.Isin]: isinValue,
        })
        .mockReturnValue(fakeResult);

      let result = securityIdentifierToAssetIdentifier(value, context);

      expect(result).toBe(fakeResult);

      value = { type: SecurityIdentifierType.Lei, value: leiValue };

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetIdentifier', { [SecurityIdentifierType.Lei]: leiValue })
        .mockReturnValue(fakeResult);

      result = securityIdentifierToAssetIdentifier(value, context);

      expect(result).toBe(fakeResult);

      value = { type: SecurityIdentifierType.Cusip, value: cusipValue };

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetIdentifier', {
          [SecurityIdentifierType.Cusip]: cusipValue,
        })
        .mockReturnValue(fakeResult);

      result = securityIdentifierToAssetIdentifier(value, context);

      expect(result).toBe(fakeResult);

      value = { type: SecurityIdentifierType.Figi, value: figiValue };

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetIdentifier', {
          [SecurityIdentifierType.Figi]: figiValue,
        })
        .mockReturnValue(fakeResult);

      result = securityIdentifierToAssetIdentifier(value, context);

      expect(result).toBe(fakeResult);
    });

    it('should throw an error if some identifier is invalid', () => {
      const context = dsMockUtils.getContextInstance();

      let identifier = { type: SecurityIdentifierType.Isin, value: 'US0373431005' };

      expect(() => securityIdentifierToAssetIdentifier(identifier, context)).toThrow(
        `Invalid security identifier ${identifier.value} of type Isin`
      );

      // cSpell: disable-next-line
      identifier = { type: SecurityIdentifierType.Lei, value: '969500T3MBS4SQAMHJ45' };

      expect(() => securityIdentifierToAssetIdentifier(identifier, context)).toThrow(
        `Invalid security identifier ${identifier.value} of type Lei`
      );

      identifier = { type: SecurityIdentifierType.Cusip, value: '037831200' };

      expect(() => securityIdentifierToAssetIdentifier(identifier, context)).toThrow(
        `Invalid security identifier ${identifier.value} of type Cusip`
      );

      identifier = { type: SecurityIdentifierType.Figi, value: 'BBB00024DJF9' };

      expect(() => securityIdentifierToAssetIdentifier(identifier, context)).toThrow(
        `Invalid security identifier ${identifier.value} of type Figi`
      );
    });
  });

  describe('assetIdentifierToSecurityIdentifier', () => {
    it('should convert a polkadot AssetIdentifier object to a SecurityIdentifier', () => {
      let fakeResult = { type: SecurityIdentifierType.Isin, value: 'someValue' };
      let identifier = dsMockUtils.createMockAssetIdentifier({
        [SecurityIdentifierType.Isin]: dsMockUtils.createMockU8aFixed('someValue'),
      });

      let result = assetIdentifierToSecurityIdentifier(identifier);
      expect(result).toEqual(fakeResult);

      fakeResult = { type: SecurityIdentifierType.Cusip, value: 'someValue' };
      identifier = dsMockUtils.createMockAssetIdentifier({
        [SecurityIdentifierType.Cusip]: dsMockUtils.createMockU8aFixed('someValue'),
      });

      result = assetIdentifierToSecurityIdentifier(identifier);
      expect(result).toEqual(fakeResult);

      fakeResult = { type: SecurityIdentifierType.Cins, value: 'someValue' };
      identifier = dsMockUtils.createMockAssetIdentifier({
        [SecurityIdentifierType.Cins]: dsMockUtils.createMockU8aFixed('someValue'),
      });

      result = assetIdentifierToSecurityIdentifier(identifier);
      expect(result).toEqual(fakeResult);

      fakeResult = { type: SecurityIdentifierType.Lei, value: 'someValue' };
      identifier = dsMockUtils.createMockAssetIdentifier({
        [SecurityIdentifierType.Lei]: dsMockUtils.createMockU8aFixed('someValue'),
      });

      result = assetIdentifierToSecurityIdentifier(identifier);
      expect(result).toEqual(fakeResult);

      fakeResult = { type: SecurityIdentifierType.Figi, value: 'someValue' };
      identifier = dsMockUtils.createMockAssetIdentifier({
        [SecurityIdentifierType.Figi]: dsMockUtils.createMockU8aFixed('someValue'),
      });

      result = assetIdentifierToSecurityIdentifier(identifier);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('stringToDocumentHash and documentHashToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToDocumentHash', () => {
    it('should throw if document hash is not prefixed with 0x', () => {
      expect(() => stringToDocumentHash('', dsMockUtils.getContextInstance())).toThrow(
        'Document hash must be a hexadecimal string prefixed by 0x'
      );
    });

    it('should throw if document hash is longer than 128 characters', () => {
      expect(() =>
        stringToDocumentHash('0x'.padEnd(131, '1'), dsMockUtils.getContextInstance())
      ).toThrow('Document hash exceeds max length');
    });

    it('should convert a string to a polkadot PolymeshPrimitivesDocumentHash object', () => {
      const fakeResult = 'convertedHash' as unknown as PolymeshPrimitivesDocumentHash;
      const context = dsMockUtils.getContextInstance();

      const createTypeMock = context.createType;

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', 'None')
        .mockReturnValue(fakeResult);

      let result = stringToDocumentHash(undefined, context);

      expect(result).toEqual(fakeResult);

      let value = '0x1';
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', { H128: hexToU8a(value.padEnd(34, '0')) })
        .mockReturnValue(fakeResult);

      result = stringToDocumentHash(value, context);

      expect(result).toEqual(fakeResult);

      value = value.padEnd(35, '1');
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', { H160: hexToU8a(value.padEnd(42, '0')) })
        .mockReturnValue(fakeResult);

      result = stringToDocumentHash(value, context);

      expect(result).toEqual(fakeResult);

      value = value.padEnd(43, '1');
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', { H192: hexToU8a(value.padEnd(50, '0')) })
        .mockReturnValue(fakeResult);

      result = stringToDocumentHash(value, context);

      expect(result).toEqual(fakeResult);

      value = value.padEnd(51, '1');
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', { H224: hexToU8a(value.padEnd(58, '0')) })
        .mockReturnValue(fakeResult);

      result = stringToDocumentHash(value, context);

      expect(result).toEqual(fakeResult);

      value = value.padEnd(59, '1');
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', { H256: hexToU8a(value.padEnd(66, '0')) })
        .mockReturnValue(fakeResult);

      result = stringToDocumentHash(value, context);

      expect(result).toEqual(fakeResult);

      value = value.padEnd(67, '1');
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', { H320: hexToU8a(value.padEnd(82, '0')) })
        .mockReturnValue(fakeResult);

      result = stringToDocumentHash(value, context);

      expect(result).toEqual(fakeResult);

      value = value.padEnd(83, '1');
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', { H384: hexToU8a(value.padEnd(98, '0')) })
        .mockReturnValue(fakeResult);

      result = stringToDocumentHash(value, context);

      expect(result).toEqual(fakeResult);

      value = value.padEnd(99, '1');
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesDocumentHash', { H512: hexToU8a(value.padEnd(130, '0')) })
        .mockReturnValue(fakeResult);

      result = stringToDocumentHash(value, context);

      expect(result).toEqual(fakeResult);
    });
  });

  describe('documentHashToString', () => {
    it('should convert a polkadot PolymeshPrimitivesDocumentHash object to a string', () => {
      const fakeResult = '0x01';
      let docHash = dsMockUtils.createMockDocumentHash({
        H128: dsMockUtils.createMockU8aFixed(fakeResult, true),
      });

      let result = documentHashToString(docHash);
      expect(result).toEqual(fakeResult);

      docHash = dsMockUtils.createMockDocumentHash({
        H160: dsMockUtils.createMockU8aFixed(fakeResult, true),
      });

      result = documentHashToString(docHash);
      expect(result).toEqual(fakeResult);

      docHash = dsMockUtils.createMockDocumentHash({
        H192: dsMockUtils.createMockU8aFixed(fakeResult, true),
      });

      result = documentHashToString(docHash);
      expect(result).toEqual(fakeResult);

      docHash = dsMockUtils.createMockDocumentHash({
        H224: dsMockUtils.createMockU8aFixed(fakeResult, true),
      });

      result = documentHashToString(docHash);
      expect(result).toEqual(fakeResult);

      docHash = dsMockUtils.createMockDocumentHash({
        H256: dsMockUtils.createMockU8aFixed(fakeResult, true),
      });

      result = documentHashToString(docHash);
      expect(result).toEqual(fakeResult);

      docHash = dsMockUtils.createMockDocumentHash({
        H320: dsMockUtils.createMockU8aFixed(fakeResult, true),
      });

      result = documentHashToString(docHash);
      expect(result).toEqual(fakeResult);

      docHash = dsMockUtils.createMockDocumentHash({
        H384: dsMockUtils.createMockU8aFixed(fakeResult, true),
      });

      result = documentHashToString(docHash);
      expect(result).toEqual(fakeResult);

      docHash = dsMockUtils.createMockDocumentHash({
        H512: dsMockUtils.createMockU8aFixed(fakeResult, true),
      });

      result = documentHashToString(docHash);
      expect(result).toEqual(fakeResult);

      docHash = dsMockUtils.createMockDocumentHash('None');

      result = documentHashToString(docHash);
      expect(result).toBeUndefined();
    });
  });
});

describe('assetDocumentToDocument and documentToAssetDocument', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('assetDocumentToDocument', () => {
    it('should convert an AssetDocument object to a polkadot Document object', () => {
      const uri = 'someUri';
      const contentHash = '0x01';
      const name = 'someName';
      const type = 'someType';
      const filedAt = new Date();
      const value = {
        uri,
        contentHash,
        name,
      };
      const fakeResult = 'convertedDocument' as unknown as PolymeshPrimitivesDocument;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesDocument', {
          uri: stringToBytes(uri, context),
          name: stringToBytes(name, context),
          contentHash: stringToDocumentHash(contentHash, context),
          docType: null,
          filingDate: null,
        })
        .mockReturnValue(fakeResult);

      let result = assetDocumentToDocument(value, context);
      expect(result).toEqual(fakeResult);

      when(context.createType)
        .calledWith('PolymeshPrimitivesDocument', {
          uri: stringToBytes(uri, context),
          name: stringToBytes(name, context),
          contentHash: stringToDocumentHash(contentHash, context),
          docType: stringToBytes(type, context),
          filingDate: dateToMoment(filedAt, context),
        })
        .mockReturnValue(fakeResult);

      result = assetDocumentToDocument({ ...value, filedAt, type }, context);
      expect(result).toEqual(fakeResult);
    });
  });

  describe('documentToAssetDocument', () => {
    it('should convert a polkadot Document object to an AssetDocument object', () => {
      const name = 'someName';
      const uri = 'someUri';
      const contentHash = '0x111111';
      const filedAt = new Date();
      const type = 'someType';
      let fakeResult: AssetDocument = {
        name,
        uri,
      };

      let doc = dsMockUtils.createMockDocument({
        uri: dsMockUtils.createMockBytes(uri),
        name: dsMockUtils.createMockBytes(name),
        contentHash: dsMockUtils.createMockDocumentHash('None'),
        docType: dsMockUtils.createMockOption(),
        filingDate: dsMockUtils.createMockOption(),
      });

      let result = documentToAssetDocument(doc);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        ...fakeResult,
        contentHash,
        filedAt,
        type,
      };

      doc = dsMockUtils.createMockDocument({
        uri: dsMockUtils.createMockBytes(uri),
        name: dsMockUtils.createMockBytes(name),
        contentHash: dsMockUtils.createMockDocumentHash({
          H128: dsMockUtils.createMockU8aFixed(contentHash, true),
        }),
        docType: dsMockUtils.createMockOption(dsMockUtils.createMockBytes(type)),
        filingDate: dsMockUtils.createMockOption(
          dsMockUtils.createMockMoment(new BigNumber(filedAt.getTime()))
        ),
      });

      result = documentToAssetDocument(doc);
      expect(result).toEqual(fakeResult);
    });
  });

  describe('documentToAssetDocumentWithId', () => {
    it('should convert a polkadot Document object with ID to an AssetDocumentWithId object', () => {
      const name = 'someName';
      const uri = 'someUri';
      const contentHash = '0x111111';
      const filedAt = new Date();
      const type = 'someType';
      const docId = new BigNumber(42);
      const mockId = dsMockUtils.createMockU32(docId);

      let fakeResult: AssetDocumentWithId = {
        name,
        uri,
        id: docId,
      };

      let doc = dsMockUtils.createMockDocument({
        uri: dsMockUtils.createMockBytes(uri),
        name: dsMockUtils.createMockBytes(name),
        contentHash: dsMockUtils.createMockDocumentHash('None'),
        docType: dsMockUtils.createMockOption(),
        filingDate: dsMockUtils.createMockOption(),
      });

      let result = documentToAssetDocumentWithId({ document: doc, id: mockId });
      expect(result).toEqual(fakeResult);

      fakeResult = {
        ...fakeResult,
        contentHash,
        filedAt,
        type,
      };

      doc = dsMockUtils.createMockDocument({
        uri: dsMockUtils.createMockBytes(uri),
        name: dsMockUtils.createMockBytes(name),
        contentHash: dsMockUtils.createMockDocumentHash({
          H128: dsMockUtils.createMockU8aFixed(contentHash, true),
        }),
        docType: dsMockUtils.createMockOption(dsMockUtils.createMockBytes(type)),
        filingDate: dsMockUtils.createMockOption(
          dsMockUtils.createMockMoment(new BigNumber(filedAt.getTime()))
        ),
      });

      result = documentToAssetDocumentWithId({ document: doc, id: mockId });
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('transferReportToTransferBreakdown', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot transfer report to a TransferBreakdown', () => {
    const context = dsMockUtils.getContextInstance();

    let result = transferReportToTransferBreakdown(
      undefined,
      undefined,
      dsMockUtils.createMockDispatchResult({
        Ok: dsMockUtils.createMockAssetComplianceReport({
          pausedCompliance: true,
          anyRequirementSatisfied: true,
          requirements: [],
        }),
      }) as unknown as Result<ComplianceReport, DispatchError>,
      dsMockUtils.createMockDispatchResult({
        Ok: dsMockUtils.createMockVec(),
      }) as unknown as Result<Vec<TransferCondition>, DispatchError>,
      context
    );

    expect(result).toEqual({
      general: [],
      compliance: {
        requirements: [],
        complies: true,
      },
      restrictions: [],
      result: true,
    });

    context.polymeshApi.errors.nft = {
      DuplicatedNFTId: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferComplianceFailure: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferFrozenAsset: { is: jest.fn().mockReturnValue(true) },
      InvalidNFTTransferInsufficientCount: { is: jest.fn().mockReturnValue(false) },
      NFTNotFound: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferNFTNotOwned: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferSamePortfolio: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferSenderDidMatchesReceiverDid: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferCollectionNotFound: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferCountOverflow: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferInvalidReceiverDID: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferNFTIsLocked: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['nft'];

    context.polymeshApi.errors.asset = {
      InvalidGranularity: { is: jest.fn().mockReturnValue(false) },
      SenderSameAsReceiver: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferInvalidReceiverCDD: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferInvalidSenderCDD: { is: jest.fn().mockReturnValue(false) },
      InsufficientBalance: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferFrozenAsset: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferComplianceFailure: { is: jest.fn().mockReturnValue(false) },
      InvalidTransfer: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferInvalidReceiverDID: { is: jest.fn().mockReturnValue(false) },
      NoSuchAsset: { is: jest.fn().mockReturnValue(false) },
      BalanceOverflow: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['asset'];

    context.polymeshApi.errors.portfolio = {
      PortfolioDoesNotExist: { is: jest.fn().mockReturnValue(false) },
      InsufficientPortfolioBalance: { is: jest.fn().mockReturnValue(true) },
      InvalidTransferSenderIdMatchesReceiverId: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['portfolio'];

    context.polymeshApi.errors.statistics = {
      InvalidTransfer: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['statistics'];

    result = transferReportToTransferBreakdown(
      [
        dsMockUtils.createMockDispatchResult({
          Err: { index: createMockU8(), module: createMockU8aFixed() },
        }).asErr,
      ] as Vec<DispatchError>,
      [
        dsMockUtils.createMockDispatchResult({
          Err: { index: createMockU8(), module: createMockU8aFixed() },
        }).asErr,
      ] as Vec<DispatchError>,
      dsMockUtils.createMockDispatchResult({
        Ok: dsMockUtils.createMockAssetComplianceReport({
          pausedCompliance: false,
          anyRequirementSatisfied: false,
          requirements: [],
        }),
      }) as unknown as Result<ComplianceReport, DispatchError>,
      dsMockUtils.createMockDispatchResult({
        Ok: dsMockUtils.createMockVec([
          dsMockUtils.createMockTransferCondition({
            MaxInvestorCount: dsMockUtils.createMockU64(new BigNumber(100)),
          }),
        ]),
      }) as unknown as Result<Vec<TransferCondition>, DispatchError>,
      context
    );

    expect(result).toEqual({
      general: [TransferError.TransfersFrozen, TransferError.InsufficientPortfolioBalance],
      compliance: {
        requirements: [],
        complies: false,
      },
      restrictions: [
        {
          restriction: { type: TransferRestrictionType.Count, value: new BigNumber(100) },
          result: false,
        },
      ],
      result: false,
    });
  });
});

describe('assetDispatchErrorToTransferError', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should process errors', () => {
    const context = dsMockUtils.getContextInstance();

    context.polymeshApi.errors.asset = {
      InvalidGranularity: { is: jest.fn().mockReturnValue(false) },
      SenderSameAsReceiver: { is: jest.fn().mockReturnValue(false) },
      InsufficientBalance: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferFrozenAsset: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferComplianceFailure: { is: jest.fn().mockReturnValue(false) },
      InvalidTransfer: { is: jest.fn().mockReturnValue(false) },
      NoSuchAsset: { is: jest.fn().mockReturnValue(false) },
      BalanceOverflow: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['asset'];

    context.polymeshApi.errors.portfolio = {
      PortfolioDoesNotExist: { is: jest.fn().mockReturnValue(false) },
      InsufficientPortfolioBalance: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['portfolio'];

    context.polymeshApi.errors.statistics = {
      InvalidTransfer: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['statistics'];

    const mockError = dsMockUtils.createMockDispatchResult({
      Err: { index: createMockU8(), module: createMockU8aFixed() },
    }).asErr;

    dsMockUtils.setErrorMock('asset', 'InvalidGranularity', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    let result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InvalidGranularity);

    dsMockUtils.setErrorMock('asset', 'SenderSameAsReceiver', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.SelfTransfer);

    dsMockUtils.setErrorMock('asset', 'InsufficientBalance', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InsufficientBalance);

    dsMockUtils.setErrorMock('asset', 'NoSuchAsset', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.AssetDoesNotExists);

    dsMockUtils.setErrorMock('asset', 'BalanceOverflow', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.BalanceOverflow);

    dsMockUtils.setErrorMock('asset', 'InvalidTransferFrozenAsset', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.TransfersFrozen);

    dsMockUtils.setErrorMock('asset', 'InvalidTransferSenderIsFrozen', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.SenderFrozen);

    dsMockUtils.setErrorMock('asset', 'InvalidTransferComplianceFailure', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.ComplianceFailure);

    dsMockUtils.setErrorMock('asset', 'InvalidTransfer', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.ComplianceFailure);

    dsMockUtils.setErrorMock('asset', 'InvalidTransferInvalidReceiverDID', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InvalidReceiverIdentity);

    dsMockUtils.setErrorMock('portfolio', 'PortfolioDoesNotExist', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InvalidSenderPortfolio);

    dsMockUtils.setErrorMock('portfolio', 'InsufficientPortfolioBalance', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InsufficientPortfolioBalance);

    dsMockUtils.setErrorMock('statistics', 'InvalidTransferStatisticsFailure', {
      returnValue: { is: jest.fn().mockReturnValueOnce(true) },
    });

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.TransferNotAllowed);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (mockError.asModule as any).registry = {
      findMetaError: jest.fn().mockReturnValue({ name: 'SomeCustomErrorName' }),
    };

    result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual('SomeCustomErrorName');

    // Remove the registry mock so it falls through to the throw
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (mockError.asModule as any).registry;

    return expect(() => assetDispatchErrorToTransferError(mockError, context)).toThrow(
      new PolymeshError({
        code: ErrorCode.UnexpectedError,
        message: 'Received unknown Asset can transfer status',
      })
    );
  });

  it('should skip a record entry whose module error is not defined on the runtime', () => {
    const context = dsMockUtils.getContextInstance();

    context.polymeshApi.errors.asset = {
      // NoSuchAsset intentionally omitted to simulate a runtime that lacks this module error
      InvalidGranularity: { is: jest.fn().mockReturnValue(false) },
      SenderSameAsReceiver: { is: jest.fn().mockReturnValue(false) },
      InsufficientBalance: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferFrozenAsset: { is: jest.fn().mockReturnValue(false) },
      InvalidTransferComplianceFailure: { is: jest.fn().mockReturnValue(false) },
      InvalidTransfer: { is: jest.fn().mockReturnValue(false) },
      BalanceOverflow: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['asset'];

    context.polymeshApi.errors.portfolio = {
      PortfolioDoesNotExist: { is: jest.fn().mockReturnValue(false) },
      InsufficientPortfolioBalance: { is: jest.fn().mockReturnValue(true) },
    } as unknown as DecoratedErrors<'promise'>['portfolio'];

    context.polymeshApi.errors.statistics = {
      InvalidTransfer: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['statistics'];

    const mockError = dsMockUtils.createMockDispatchResult({
      Err: { index: createMockU8(), module: createMockU8aFixed() },
    }).asErr;

    const result = assetDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InsufficientPortfolioBalance);
  });
});

describe('nftDispatchErrorToTransferError', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should process errors', () => {
    const context = dsMockUtils.getContextInstance();

    context.polymeshApi.errors.nft = {
      BalanceOverflow: { is: jest.fn().mockReturnValue(false) },
      BalanceUnderflow: { is: jest.fn().mockReturnValue(false) },
      DuplicatedNFTId: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferComplianceFailure: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferFrozenAsset: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferInsufficientCount: { is: jest.fn().mockReturnValue(false) },
      NFTNotFound: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferNFTNotOwned: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferSamePortfolio: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferSenderDidMatchesReceiverDid: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferCollectionNotFound: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferCountOverflow: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferInvalidReceiverDID: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferNFTIsLocked: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['nft'];

    const mockError = dsMockUtils.createMockDispatchResult({
      Err: { index: createMockU8(), module: createMockU8aFixed() },
    }).asErr;

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferNFTIsLocked', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    let result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InsufficientPortfolioBalance);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferNFTIsLocked', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferFrozenAsset', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.TransfersFrozen);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferFrozenAsset', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferComplianceFailure', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.ComplianceFailure);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferComplianceFailure', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferSamePortfolio', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.SelfTransfer);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferSamePortfolio', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferSenderDidMatchesReceiverDid', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.SelfTransfer);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferSenderDidMatchesReceiverDid', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferNFTNotOwned', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InsufficientPortfolioBalance);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferNFTNotOwned', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferCollectionNotFound', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.AssetDoesNotExists);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferCollectionNotFound', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferCountOverflow', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.BalanceOverflow);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferCountOverflow', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferInvalidReceiverDID', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.InvalidReceiverIdentity);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferInvalidReceiverDID', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });
    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferNFTIsFrozen', {
      returnValue: { is: jest.fn().mockReturnValue(true) },
    });

    result = nftDispatchErrorToTransferError(mockError, context);

    expect(result).toEqual(TransferError.NftFrozen);

    dsMockUtils.setErrorMock('nft', 'InvalidNFTTransferNFTIsFrozen', {
      returnValue: { is: jest.fn().mockReturnValue(false) },
    });

    return expect(() => nftDispatchErrorToTransferError(mockError, context)).toThrow(
      new PolymeshError({
        code: ErrorCode.General,
        message: 'Received unknown NFT can transfer status',
      })
    );
  });

  it('should return the chain error name for an NFT error with no TransferError equivalent', () => {
    const context = dsMockUtils.getContextInstance();

    context.polymeshApi.errors.nft = {
      DuplicatedNFTId: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferComplianceFailure: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferFrozenAsset: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferInsufficientCount: { is: jest.fn().mockReturnValue(false) },
      NFTNotFound: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferNFTNotOwned: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferSamePortfolio: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferSenderDidMatchesReceiverDid: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferCollectionNotFound: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferCountOverflow: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferInvalidReceiverDID: { is: jest.fn().mockReturnValue(false) },
      InvalidNFTTransferNFTIsLocked: { is: jest.fn().mockReturnValue(false) },
    } as unknown as DecoratedErrors<'promise'>['nft'];

    const mockError = dsMockUtils.createMockDispatchResult({
      Err: { index: createMockU8(), module: createMockU8aFixed() },
    }).asErr;

    (mockError.asModule as unknown as { registry: unknown }).registry = {
      findMetaError: (): { name: string } => ({ name: 'MaxNumberOfNFTsPerLegExceeded' }),
    };

    expect(nftDispatchErrorToTransferError(mockError, context)).toBe(
      'MaxNumberOfNFTsPerLegExceeded'
    );
  });
});

describe('executionReportToErrors', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const createError = (section: string, name: string): DispatchError => {
    const error = dsMockUtils.createMockDispatchResult({
      Err: { index: createMockU8(), module: createMockU8aFixed() },
    }).asErr;

    (error.asModule as unknown as { registry: unknown }).registry = {
      findMetaError: (): { section: string; name: string } => ({ section, name }),
    };

    return error;
  };

  it('should convert the errors of each pallet, and list each once', () => {
    const context = dsMockUtils.getContextInstance();

    const frozenAsset = createError('asset', 'InvalidTransferFrozenAsset');
    const lostNft = createError('nft', 'InvalidNFTTransferNFTNotOwned');
    const pending = createError('settlement', 'NotAllAffirmationsHaveBeenReceived');
    const deletedPortfolio = createError('portfolio', 'PortfolioDoesNotExist');

    const isError = (name: string): { is: jest.Mock } => ({
      is: jest.fn(mod => mod.registry.findMetaError(mod).name === name),
    });

    context.polymeshApi.errors.asset = {
      InvalidTransferFrozenAsset: isError('InvalidTransferFrozenAsset'),
    } as unknown as DecoratedErrors<'promise'>['asset'];
    context.polymeshApi.errors.portfolio = {
      PortfolioDoesNotExist: isError('PortfolioDoesNotExist'),
    } as unknown as DecoratedErrors<'promise'>['portfolio'];
    context.polymeshApi.errors.statistics =
      {} as unknown as DecoratedErrors<'promise'>['statistics'];
    context.polymeshApi.errors.nft = {
      DuplicatedNFTId: isError('DuplicatedNFTId'),
      InvalidNFTTransferInsufficientCount: isError('InvalidNFTTransferInsufficientCount'),
      NFTNotFound: isError('NFTNotFound'),
      InvalidNFTTransferNFTNotOwned: isError('InvalidNFTTransferNFTNotOwned'),
      InvalidNFTTransferNFTIsLocked: isError('InvalidNFTTransferNFTIsLocked'),
    } as unknown as DecoratedErrors<'promise'>['nft'];

    const result = executionReportToErrors(
      dsMockUtils.createMockVec([
        pending,
        pending,
        frozenAsset,
        lostNft,
        deletedPortfolio,
      ]) as Vec<DispatchError>,
      context
    );

    expect(result).toEqual([
      InstructionExecutionError.NotAllAffirmationsHaveBeenReceived,
      TransferError.TransfersFrozen,
      TransferError.InsufficientPortfolioBalance,
      InstructionExecutionError.PortfolioDoesNotExist,
    ]);
  });

  it('should throw if an error is not from a pallet', () => {
    const context = dsMockUtils.getContextInstance();
    const other = { isModule: false } as unknown as DispatchError;

    context.polymeshApi.errors.asset = {} as unknown as DecoratedErrors<'promise'>['asset'];
    context.polymeshApi.errors.portfolio = {} as unknown as DecoratedErrors<'promise'>['portfolio'];
    context.polymeshApi.errors.statistics =
      {} as unknown as DecoratedErrors<'promise'>['statistics'];

    expect(() =>
      executionReportToErrors([other] as unknown as Vec<DispatchError>, context)
    ).toThrow('Received unknown Asset can transfer status');
  });
});

describe('scopeToMeshScope and meshScopeToScope', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('scopeToMeshScope', () => {
    it('should convert a Custom type Scope into a polkadot Scope object', async () => {
      const context = dsMockUtils.getContextInstance();
      const value: Scope = {
        type: ScopeType.Custom,
        value: 'someValue',
      };
      const fakeResult = { [ScopeType.Custom]: 'someValue' };

      const result = await scopeToMeshScope(value, context);

      expect(result).toEqual(fakeResult);
    });

    it('should convert a Identity type Scope into a polkadot Scope object', async () => {
      const context = dsMockUtils.getContextInstance();
      const value: Scope = {
        type: ScopeType.Identity,
        value: '0x51a5fed99b9d305ef26e6af92dd3dcb181a30a07dc5f075e260b82a92d48913c',
      };
      const fakeIdentityId =
        '0x51a5fed99b9d305ef26e6af92dd3dcb181a30a07dc5f075e260b82a92d48913c' as unknown as PolymeshPrimitivesIdentityId;
      const fakeResult = { [value.type]: fakeIdentityId };

      when(context.createType)
        .calledWith('PolymeshPrimitivesIdentityId', value.value)
        .mockReturnValue(fakeIdentityId);

      const result = await scopeToMeshScope(value, context);

      expect(result).toEqual(fakeResult);
    });

    it('should convert a Asset type Scope into a polkadot Scope object', async () => {
      const context = dsMockUtils.getContextInstance();
      const value: Scope = {
        type: ScopeType.Asset,
        value: '12341234-1234-1234-1234-123412341234',
      };
      jest
        .spyOn(utilsInternalModule, 'asBaseAsset')
        .mockResolvedValue(entityMockUtils.getBaseAssetInstance({ assetId: value.value }));

      const fakeAssetId =
        '0x12341234123412341234123412341234' as unknown as PolymeshPrimitivesAssetAssetId;

      const fakeResult = {
        [value.type]: fakeAssetId,
      };

      when(context.createType)
        .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(value.value))
        .mockReturnValue(fakeAssetId);

      const result = await scopeToMeshScope(value, context);

      expect(result).toEqual(fakeResult);
    });
  });

  describe('meshScopeToScope', () => {
    it('should convert a polkadot Scope object into a Scope', () => {
      let fakeResult: Scope = {
        type: ScopeType.Identity,
        value: 'someDid',
      };
      let scope = dsMockUtils.createMockScope({
        Identity: dsMockUtils.createMockIdentityId(fakeResult.value),
      });

      let result = meshScopeToScope(scope);
      expect(result).toEqual(fakeResult);

      const assetId = '0x12341234123412341234123412341234';
      const uuidAssetId = hexToUuid(assetId);
      fakeResult = {
        type: ScopeType.Asset,
        value: uuidAssetId,
      };
      scope = dsMockUtils.createMockScope({
        Asset: dsMockUtils.createMockAssetId(assetId),
      });

      result = meshScopeToScope(scope);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: ScopeType.Custom,
        value: 'something',
      };
      scope = dsMockUtils.createMockScope({
        Custom: dsMockUtils.createMockBytes(fakeResult.value),
      });

      result = meshScopeToScope(scope);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('claimToMeshClaim and meshClaimToClaim', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('claimToMeshClaim', () => {
    it('should convert a Claim to a polkadot PolymeshPrimitivesIdentityClaimClaim object', async () => {
      const context = dsMockUtils.getContextInstance();
      let value: Claim = {
        type: ClaimType.Jurisdiction,
        code: CountryCode.Cl,
        scope: { type: ScopeType.Identity, value: 'SOME_TICKER_DID' },
      };
      const fakeResult = 'meshClaim' as unknown as PolymeshPrimitivesIdentityClaimClaim;
      const fakeScope = 'scope' as unknown as PolymeshPrimitivesIdentityClaimScope;

      const createTypeMock = context.createType;

      when(createTypeMock).calledWith('Scope', expect.anything()).mockReturnValue(fakeScope);
      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityClaimClaim', {
          [value.type]: [value.code, await scopeToMeshScope(value.scope, context)],
        })
        .mockReturnValue(fakeResult);

      let result = await claimToMeshClaim(value, context);

      expect(result).toBe(fakeResult);

      value = {
        type: ClaimType.Exempted,
        scope: { type: ScopeType.Identity, value: 'SOME_TICKERDid' },
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityClaimClaim', {
          [value.type]: await scopeToMeshScope(value.scope, context),
        })
        .mockReturnValue(fakeResult);

      result = await claimToMeshClaim(value, context);

      expect(result).toBe(fakeResult);

      value = {
        type: ClaimType.CustomerDueDiligence,
        id: 'someCddId',
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityClaimClaim', {
          [value.type]: stringToCddId(value.id, context),
        })
        .mockReturnValue(fakeResult);

      result = await claimToMeshClaim(value, context);

      expect(result).toBe(fakeResult);

      value = {
        type: ClaimType.Custom,
        customClaimTypeId: new BigNumber(1),
        scope: { type: ScopeType.Identity, value: 'SOME_TICKERDid' },
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityClaimClaim', {
          [value.type]: [
            bigNumberToU32(value.customClaimTypeId, context),
            await scopeToMeshScope(value.scope, context),
          ],
        })
        .mockReturnValue(fakeResult);

      result = await claimToMeshClaim(value, context);

      expect(result).toBe(fakeResult);

      value = {
        type: ClaimType.Custom,
        customClaimTypeId: new BigNumber(1),
        scope: undefined,
      };

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityClaimClaim', {
          [value.type]: [bigNumberToU32(value.customClaimTypeId, context)],
        })
        .mockReturnValue(fakeResult);

      result = await claimToMeshClaim(value, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('meshClaimToClaim', () => {
    it('should convert a polkadot Claim object to a Claim', () => {
      let scope = { type: ScopeType.Asset, value: '0x12341234123412341234123412341234' };

      let fakeResult: Claim = {
        type: ClaimType.Accredited,
        scope: { type: ScopeType.Asset, value: hexToUuid(scope.value) },
      };

      let claim = dsMockUtils.createMockClaim({
        Accredited: dsMockUtils.createMockScope({
          Asset: dsMockUtils.createMockAssetId(scope.value),
        }),
      });

      let result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      scope = { type: ScopeType.Identity, value: 'someDid' };

      fakeResult = {
        type: ClaimType.Affiliate,
        scope,
      };
      claim = dsMockUtils.createMockClaim({
        Affiliate: dsMockUtils.createMockScope({
          Identity: dsMockUtils.createMockIdentityId(scope.value),
        }),
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: ClaimType.Blocked,
        scope,
      };
      claim = dsMockUtils.createMockClaim({
        Blocked: dsMockUtils.createMockScope({
          Identity: dsMockUtils.createMockIdentityId(scope.value),
        }),
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: ClaimType.BuyLockup,
        scope,
      };
      claim = dsMockUtils.createMockClaim({
        BuyLockup: dsMockUtils.createMockScope({
          Identity: dsMockUtils.createMockIdentityId(scope.value),
        }),
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: ClaimType.CustomerDueDiligence,
        id: 'someId',
      };
      claim = dsMockUtils.createMockClaim({
        CustomerDueDiligence: dsMockUtils.createMockCddId(fakeResult.id),
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: ClaimType.Jurisdiction,
        code: CountryCode.Cl,
        scope,
      };

      claim = dsMockUtils.createMockClaim({
        Jurisdiction: [
          dsMockUtils.createMockCountryCode(fakeResult.code),
          dsMockUtils.createMockScope({ Identity: dsMockUtils.createMockIdentityId(scope.value) }),
        ],
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: ClaimType.KnowYourCustomer,
        scope,
      };
      claim = dsMockUtils.createMockClaim({
        KnowYourCustomer: dsMockUtils.createMockScope({
          Identity: dsMockUtils.createMockIdentityId(scope.value),
        }),
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: ClaimType.SellLockup,
        scope,
      };
      claim = dsMockUtils.createMockClaim({
        SellLockup: dsMockUtils.createMockScope({
          Identity: dsMockUtils.createMockIdentityId(scope.value),
        }),
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      fakeResult = {
        type: ClaimType.Exempted,
        scope,
      };
      claim = dsMockUtils.createMockClaim({
        Exempted: dsMockUtils.createMockScope({
          Identity: dsMockUtils.createMockIdentityId(scope.value),
        }),
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);

      const customClaimTypeId = new BigNumber(1);
      fakeResult = {
        type: ClaimType.Custom,
        customClaimTypeId,
        scope,
      };

      claim = dsMockUtils.createMockClaim({
        Custom: [
          dsMockUtils.createMockU32(customClaimTypeId),
          dsMockUtils.createMockOption(
            dsMockUtils.createMockScope({ Identity: dsMockUtils.createMockIdentityId(scope.value) })
          ),
        ],
      });

      result = meshClaimToClaim(claim);
      expect(result).toEqual(fakeResult);
    });
  });

  it('should throw an error with an unknown type', () => {
    expect(() => meshClaimToClaim({} as PolymeshPrimitivesIdentityClaimClaim)).toThrow(
      UnreachableCaseError
    );
  });
});

describe('corporateActionParamsToMeshCorporateActionArgs', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    dsMockUtils.setConstMock('corporateAction', 'maxTargetIds', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(10)),
    });
    dsMockUtils.setConstMock('corporateAction', 'maxDidWhts', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(10)),
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a list of corporate action parameters to a polkadot PalletCorporateActionsInitiateCorporateActionArgs object', () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const kind = CorporateActionKind.UnpredictableBenefit;
    const declarationDate = new Date();
    const checkpoint = new Date(Date.now() + 10000);
    const description = 'someDescription';
    const targets = {
      identities: ['someDid'],
      treatment: TargetTreatment.Exclude,
    };
    const defaultTaxWithholding = new BigNumber(10);
    const taxWithholdings = [
      {
        identity: 'someDid',
        percentage: new BigNumber(20),
      },
    ];

    const rawCheckpointDate = dsMockUtils.createMockMoment(new BigNumber(checkpoint.getTime()));
    const recordDateValue = {
      Scheduled: rawCheckpointDate,
    };
    const declarationDateValue = new BigNumber(declarationDate.getTime());

    const context = dsMockUtils.getContextInstance();
    const createTypeMock = context.createType;

    const rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
    const rawKind = dsMockUtils.createMockCaKind(kind);
    const rawDeclDate = dsMockUtils.createMockMoment(declarationDateValue);
    const rawRecordDate = dsMockUtils.createMockRecordDateSpec(recordDateValue);
    const rawDetails = dsMockUtils.createMockBytes(description);
    const rawTargetTreatment = dsMockUtils.createMockTargetTreatment(targets.treatment);
    const rawTargets = dsMockUtils.createMockTargetIdentities(targets);
    const rawTax = dsMockUtils.createMockPermill(defaultTaxWithholding);

    const { identity, percentage } = taxWithholdings[0]!;
    const rawIdentityId = dsMockUtils.createMockIdentityId(identity);
    const rawPermill = dsMockUtils.createMockPermill(percentage);

    const fakeResult = dsMockUtils.createMockInitiateCorporateActionArgs({
      assetId,
      kind,
      declDate: declarationDateValue,
      recordDate: dsMockUtils.createMockOption(rawRecordDate),
      details: description,
      targets: dsMockUtils.createMockOption(rawTargets),
      defaultWithholdingTax: dsMockUtils.createMockOption(rawTax),
      withholdingTax: [[rawIdentityId, rawPermill]],
    });

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(assetId))
      .mockReturnValue(rawAssetId);
    when(createTypeMock).calledWith('PalletCorporateActionsCaKind', kind).mockReturnValue(rawKind);
    when(createTypeMock).calledWith('u64', declarationDate.getTime()).mockReturnValue(rawDeclDate);
    when(createTypeMock).calledWith('u64', checkpoint.getTime()).mockReturnValue(rawCheckpointDate);
    when(createTypeMock)
      .calledWith('PalletCorporateActionsRecordDateSpec', recordDateValue)
      .mockReturnValue(rawRecordDate);
    when(createTypeMock).calledWith('Bytes', description).mockReturnValue(rawDetails);
    when(createTypeMock)
      .calledWith('PalletCorporateActionsTargetTreatment', targets.treatment)
      .mockReturnValue(rawTargetTreatment);
    when(createTypeMock)
      .calledWith('PalletCorporateActionsTargetIdentities', {
        identities: [rawIdentityId],
        treatment: rawTargetTreatment,
      })
      .mockReturnValue(rawTargets);
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityId', identity)
      .mockReturnValue(rawIdentityId);
    when(createTypeMock)
      .calledWith('Permill', percentage.shiftedBy(4).toString())
      .mockReturnValue(rawPermill);
    when(createTypeMock)
      .calledWith('Permill', defaultTaxWithholding.shiftedBy(4).toString())
      .mockReturnValue(rawTax);

    when(createTypeMock)
      .calledWith('PalletCorporateActionsInitiateCorporateActionArgs', {
        assetId: rawAssetId,
        kind: rawKind,
        declDate: rawDeclDate,
        recordDate: rawRecordDate,
        details: rawDetails,
        targets: rawTargets,
        defaultWithholdingTax: rawTax,
        withholdingTax: [[rawIdentityId, rawPermill]],
      })
      .mockReturnValue(fakeResult);

    expect(
      corporateActionParamsToMeshCorporateActionArgs(
        {
          asset: entityMockUtils.getFungibleAssetInstance({ assetId }),
          kind,
          declarationDate,
          checkpoint,
          description,
          targets,
          defaultTaxWithholding,
          taxWithholdings,
        },
        context
      )
    ).toEqual(fakeResult);
  });
});

describe('meshClaimTypeToClaimType and claimTypeToMeshClaimType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('meshClaimTypeToClaimType', () => {
    it('should convert a polkadot ClaimType object to a ClaimType', () => {
      let fakeResult: ClaimType = ClaimType.Accredited;

      let claimType = dsMockUtils.createMockClaimType(fakeResult);

      let result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      fakeResult = ClaimType.Affiliate;

      claimType = dsMockUtils.createMockClaimType(fakeResult);

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      fakeResult = ClaimType.Blocked;

      claimType = dsMockUtils.createMockClaimType(fakeResult);

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      fakeResult = ClaimType.BuyLockup;

      claimType = dsMockUtils.createMockClaimType(fakeResult);

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      fakeResult = ClaimType.CustomerDueDiligence;

      claimType = dsMockUtils.createMockClaimType(fakeResult);

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      fakeResult = ClaimType.Exempted;

      claimType = dsMockUtils.createMockClaimType(fakeResult);

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      fakeResult = ClaimType.Jurisdiction;

      claimType = dsMockUtils.createMockClaimType(fakeResult);

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      fakeResult = ClaimType.KnowYourCustomer;

      claimType = dsMockUtils.createMockClaimType(fakeResult);

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      fakeResult = ClaimType.SellLockup;

      claimType = dsMockUtils.createMockClaimType(fakeResult);

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual(fakeResult);

      claimType = dsMockUtils.createMockClaimType(ClaimType.Custom, new BigNumber(1));

      result = meshClaimTypeToClaimType(claimType);
      expect(result).toEqual({ type: ClaimType.Custom, customClaimTypeId: new BigNumber(1) });
    });

    it('should throw an error if it un-parses an unknown type', () => {
      expect(() =>
        meshClaimTypeToClaimType({} as unknown as PolymeshPrimitivesIdentityClaimClaimType)
      ).toThrow(UnreachableCaseError);
    });
  });

  describe('claimTypeToMeshClaimType', () => {
    it('should convert different standard ClaimTypes to a polkadot ClaimType', () => {
      const context = dsMockUtils.getContextInstance();
      const testCases = [
        ClaimType.Affiliate,
        ClaimType.BuyLockup,
        ClaimType.SellLockup,
        ClaimType.CustomerDueDiligence,
        ClaimType.KnowYourCustomer,
        ClaimType.Jurisdiction,
        ClaimType.Exempted,
        ClaimType.Blocked,
        ClaimType.Accredited,
      ];

      testCases.forEach(claimType => {
        const mockClaim = dsMockUtils.createMockClaimType(claimType);
        when(context.createType)
          .calledWith('PolymeshPrimitivesIdentityClaimClaimType', claimType)
          .mockReturnValue(mockClaim);

        const result = claimTypeToMeshClaimType(claimType, context);
        expect(result).toEqual(mockClaim);
      });
    });

    it('should convert a custom Claim object to a polkadot ClaimType', () => {
      const context = dsMockUtils.getContextInstance();
      const customClaimTypeId = new BigNumber(42);
      const customClaim: CustomClaimWithTypeId = {
        type: ClaimType.Custom,
        customClaimTypeId,
      };
      const mockU32 = dsMockUtils.createMockU32(customClaimTypeId);
      const mockCustomClaim = dsMockUtils.createMockClaimType(ClaimType.Custom);

      when(context.createType)
        .calledWith('u32', customClaimTypeId.toString())
        .mockReturnValue(mockU32);
      when(context.createType)
        .calledWith('PolymeshPrimitivesIdentityClaimClaimType', { Custom: mockU32 })
        .mockReturnValue(mockCustomClaim);

      const result = claimTypeToMeshClaimType(customClaim, context);
      expect(result).toEqual(mockCustomClaim);
    });
  });
});

describe('meshClaimToClaimKeys', () => {
  let context: Mocked<Context>;
  let target: PolymeshPrimitivesIdentityId;
  let issuer: PolymeshPrimitivesIdentityId;
  let scope: PolymeshPrimitivesIdentityClaimScope;

  beforeAll(() => {
    dsMockUtils.initMocks();
    target = dsMockUtils.createMockIdentityId('targetDid');
    issuer = dsMockUtils.createMockIdentityId('issuerDid');
    scope = dsMockUtils.createMockScope({ Identity: dsMockUtils.createMockIdentityId('someDid') });
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    context.createType.mockImplementation(
      (_type, value) => value as unknown as ReturnType<typeof context.createType>
    );
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should key a CDD claim by its type with no scope', () => {
    const claim = dsMockUtils.createMockClaim({
      CustomerDueDiligence: dsMockUtils.createMockCddId('cddId'),
    });

    expect(meshClaimToClaimKeys(target, claim, issuer, context)).toEqual([
      { target, claimType: 'CustomerDueDiligence' },
      { issuer, scope: null },
    ]);
    expect(context.createType).toHaveBeenCalledWith('PalletIdentityClaim1stKey', {
      target,
      claimType: 'CustomerDueDiligence',
    });
    expect(context.createType).toHaveBeenCalledWith('PalletIdentityClaim2ndKey', {
      issuer,
      scope: null,
    });
  });

  it('should key a Jurisdiction claim by its scope', () => {
    const claim = dsMockUtils.createMockClaim({
      Jurisdiction: [dsMockUtils.createMockCountryCode(CountryCode.Ca), scope],
    });

    expect(meshClaimToClaimKeys(target, claim, issuer, context)).toEqual([
      { target, claimType: 'Jurisdiction' },
      { issuer, scope },
    ]);
  });

  it('should key a custom claim by its custom type and its scope, if any', () => {
    const customClaimTypeId = dsMockUtils.createMockU32(new BigNumber(1));

    let claim = dsMockUtils.createMockClaim({
      Custom: [customClaimTypeId, dsMockUtils.createMockOption(scope)],
    });

    expect(meshClaimToClaimKeys(target, claim, issuer, context)).toEqual([
      { target, claimType: { Custom: customClaimTypeId } },
      { issuer, scope },
    ]);

    claim = dsMockUtils.createMockClaim({
      Custom: [customClaimTypeId, dsMockUtils.createMockOption()],
    });

    expect(meshClaimToClaimKeys(target, claim, issuer, context)).toEqual([
      { target, claimType: { Custom: customClaimTypeId } },
      { issuer, scope: null },
    ]);
  });

  it('should key any other claim by its scope', () => {
    const claim = dsMockUtils.createMockClaim({ BuyLockup: scope });

    expect(meshClaimToClaimKeys(target, claim, issuer, context)).toEqual([
      { target, claimType: 'BuyLockup' },
      { issuer, scope },
    ]);
  });
});

describe('middlewareScopeToScope and scopeToMiddlewareScope', () => {
  let context: Context;
  beforeAll(() => {
    dsMockUtils.initMocks();
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('middlewareScopeToScope', () => {
    it('should convert a MiddlewareScope object to a Scope', () => {
      let result = middlewareScopeToScope({
        type: ClaimScopeTypeEnum.Asset,
        value: 'TICKER',
        assetId: '0x12341234123412341234123412341234',
      });

      expect(result).toEqual({
        type: ScopeType.Asset,
        value: '12341234-1234-1234-1234-123412341234',
      });

      result = middlewareScopeToScope({ type: ClaimScopeTypeEnum.Identity, value: 'someDid' });

      expect(result).toEqual({ type: ScopeType.Identity, value: 'someDid' });

      result = middlewareScopeToScope({ type: ClaimScopeTypeEnum.Custom, value: 'SOMETHING_ELSE' });

      expect(result).toEqual({ type: ScopeType.Custom, value: 'SOMETHING_ELSE' });

      result = middlewareScopeToScope({});

      expect(result).toBeUndefined();
    });

    it('should throw an error for invalid scope type', () => {
      expect(() =>
        middlewareScopeToScope({ type: 'RANDOM_TYPE', value: 'SOMETHING_ELSE' })
      ).toThrow('Unsupported Scope Type. Please contact the Polymesh team');
    });
  });

  describe('scopeToMiddlewareScope', () => {
    it('should convert a Scope to a MiddlewareScope object', async () => {
      let scope: Scope = { type: ScopeType.Identity, value: 'someDid' };
      let result = await scopeToMiddlewareScope(scope, context);
      expect(result).toEqual({ type: ClaimScopeTypeEnum.Identity, value: scope.value });

      const getAssetIdForMiddlewareSpy = jest.spyOn(utilsInternalModule, 'getAssetIdForMiddleware');
      scope = { type: ScopeType.Asset, value: '0x12341234123412341234123412341234' };
      getAssetIdForMiddlewareSpy.mockResolvedValue(scope.value);
      result = await scopeToMiddlewareScope(scope, context);
      expect(result).toEqual({
        type: ClaimScopeTypeEnum.Asset,
        assetId: '0x12341234123412341234123412341234',
      });

      scope = { type: ScopeType.Custom, value: 'customValue' };
      result = await scopeToMiddlewareScope(scope, context);
      expect(result).toEqual({ type: ClaimScopeTypeEnum.Custom, value: scope.value });
    });
  });
});

describe('middlewareLegToLeg', () => {
  it('should read an Account holder by its address, and a portfolio holder by its id', () => {
    const context = dsMockUtils.getContextInstance();
    const assetId = '0x12341234123412341234123412341234';

    const leg = middlewareLegToLeg(
      {
        legType: LegTypeEnum.Fungible,
        assetId,
        amount: '1000000',
        fromId: 'someDid',
        fromAccountId: 'someAddress',
        fromPortfolioId: null,
        toId: 'otherDid',
        toAccountId: null,
        toPortfolioId: 'otherDid/2',
      } as unknown as MiddlewareLeg,
      context
    ) as FungibleLeg;

    expect(leg.from).toEqual(expect.objectContaining({ address: 'someAddress' }));
    expect(leg.to).toEqual(
      expect.objectContaining({
        owner: expect.objectContaining({ did: 'otherDid' }),
        id: new BigNumber(2),
      })
    );
    expect(leg.amount).toEqual(new BigNumber(1));
  });
});

describe('assetHolderLikeToMiddlewareHolder', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should give an Account its address and a portfolio its middleware id', () => {
    const context = dsMockUtils.getContextInstance();

    expect(
      assetHolderLikeToMiddlewareHolder(
        entityMockUtils.getAccountInstance({ address: 'addr' }),
        context
      )
    ).toEqual({ accountId: 'addr' });
    expect(
      assetHolderLikeToMiddlewareHolder({ identity: 'someDid', id: new BigNumber(2) }, context)
    ).toEqual({ portfolioId: 'someDid/2' });
    const did = `0x${'ab'.repeat(32)}`;
    expect(assetHolderLikeToMiddlewareHolder(did, context)).toEqual({
      portfolioId: `${did}/0`,
    });
  });

  it('should read a SS58 address string as an Account', () => {
    const context = dsMockUtils.getContextInstance();

    expect(assetHolderLikeToMiddlewareHolder('someAddress', context)).toEqual({
      accountId: 'someAddress',
    });
  });

  it('should throw if a hex string is not a 32-byte DID', () => {
    const context = dsMockUtils.getContextInstance();
    const ethAddress = `0x${'ab'.repeat(20)}`;

    expect(() => assetHolderLikeToMiddlewareHolder(ethAddress, context)).toThrow(
      new PolymeshError({
        code: ErrorCode.ValidationError,
        message:
          "A hex string is read as an Identity's default portfolio, so it must be a 32-byte DID. An Ethereum Account must be passed as an Account",
        data: { value: ethAddress },
      })
    );
    expect(() => assetHolderLikeToMiddlewareHolder('0x1234', context)).toThrow(
      "A hex string is read as an Identity's default portfolio"
    );
  });
});

describe('middlewareAssetTransactionToHistoricTransaction', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const createdEvent = {
    eventIdx: 2,
    extrinsicIdx: 1,
    block: { blockId: 10, hash: 'someHash', datetime: '2024-01-01T00:00:00' },
  };

  it('should read both sides, their Identities and whether they are one', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareAssetTransactionToHistoricTransaction(
      {
        fromPortfolioId: 'someDid/1',
        fromIdentityId: 'someDid',
        toAccountId: 'someAddress',
        toIdentityId: 'someDid',
        isInternalTransfer: true,
        memo: 'rebalance',
        eventId: EventIdEnum.FundsMovedBetweenPortfolios,
        createdEvent,
      } as unknown as AssetTransaction,
      context
    );

    expect((result.from as NumberedPortfolio).id).toEqual(new BigNumber(1));
    expect(result.fromAccount).toBeNull();
    expect(result.fromIdentity!.did).toBe('someDid');
    expect(result.to).toBeNull();
    expect(result.toAccount!.address).toBe('someAddress');
    expect(result.toIdentity!.did).toBe('someDid');
    expect(result.isInternalTransfer).toBe(true);
    expect(result.memo).toBe('rebalance');
    expect(result.instructionId).toBeUndefined();
    expect(result.extrinsicIndex).toEqual(new BigNumber(1));
    expect(result.blockNumber).toEqual(new BigNumber(10));
  });

  it('should leave the missing side of an issuance null', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareAssetTransactionToHistoricTransaction(
      {
        toPortfolioId: 'someDid/0',
        toIdentityId: 'someDid',
        isInternalTransfer: null,
        memo: null,
        eventId: EventIdEnum.Issued,
        fundingRound: 'seed',
        instructionId: null,
        createdEvent: { ...createdEvent, extrinsicIdx: null },
      } as unknown as AssetTransaction,
      context
    );

    expect(result.from).toBeNull();
    expect(result.fromIdentity).toBeNull();
    expect(result.isInternalTransfer).toBeNull();
    expect(result.memo).toBeUndefined();
    expect(result.fundingRound).toBe('seed');
    expect(result.extrinsicIndex).toBeNull();
  });

  it('should read the instruction that made a transfer', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareAssetTransactionToHistoricTransaction(
      {
        fromPortfolioId: 'someDid/0',
        fromIdentityId: 'someDid',
        toPortfolioId: 'otherDid/0',
        toIdentityId: 'otherDid',
        isInternalTransfer: false,
        eventId: EventIdEnum.Transfer,
        instructionId: '0000000007',
        instructionMemo: 'trade',
        createdEvent,
      } as unknown as AssetTransaction,
      context
    );

    expect(result.isInternalTransfer).toBe(false);
    expect(result.instructionId).toEqual(new BigNumber(7));
    expect(result.instructionMemo).toBe('trade');
  });
});

describe('middlewareAssetTransactionToHistoricHolderTransaction', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const assetId = '0x12341234123412341234123412341234';
  const createdEvent = {
    eventIdx: 2,
    extrinsicIdx: 1,
    block: { blockId: 10, hash: 'someHash', datetime: '2024-01-01T00:00:00' },
  };
  const transaction = {
    id: '0000000010/00002',
    amount: '1500000',
    fromPortfolioId: 'someDid/0',
    fromIdentityId: 'someDid',
    toPortfolioId: 'otherDid/0',
    toIdentityId: 'otherDid',
    eventId: EventIdEnum.Transfer,
    instructionId: '0000000007',
    createdEvent,
  };

  it('should read a fungible transaction with its amount shifted', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareAssetTransactionToHistoricHolderTransaction(
      {
        ...transaction,
        asset: { id: assetId, isNftCollection: false },
      } as unknown as AssetTransaction,
      context
    );

    expect(result.asset).toBeInstanceOf(FungibleAsset);
    expect((result as { amount: BigNumber }).amount).toEqual(new BigNumber(1.5));
    expect(result.instructionId).toEqual(new BigNumber(7));
    expect(result.blockNumber).toEqual(new BigNumber(10));
  });

  it('should read an NFT transaction with its NFTs', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareAssetTransactionToHistoricHolderTransaction(
      {
        ...transaction,
        asset: { id: assetId, isNftCollection: true },
        nftIds: ['1', '2'],
      } as unknown as AssetTransaction,
      context
    );

    expect(result.asset).toBeInstanceOf(NftCollection);

    const { nfts } = result as { nfts: Nft[] };

    expect(nfts).toHaveLength(2);
    expect(nfts[0]).toBeInstanceOf(Nft);
    expect(nfts.map(({ id }) => id)).toEqual([new BigNumber(1), new BigNumber(2)]);
  });

  it('should throw if an NFT transaction has no NFT IDs', () => {
    const context = dsMockUtils.getContextInstance();

    expect(() =>
      middlewareAssetTransactionToHistoricHolderTransaction(
        {
          ...transaction,
          asset: { id: assetId, isNftCollection: true },
          nftIds: null,
        } as unknown as AssetTransaction,
        context
      )
    ).toThrow('The middleware returned a transaction of an NFT collection with no NFT IDs');
  });
});

describe('middlewareInstructionToHistoricInstruction', () => {
  it('should leave out of the parties an Account the middleware has no Identity for', () => {
    const { parties } = middlewareInstructionToHistoricInstruction(
      {
        id: '1',
        createdEvent: { block: { blockId: 1, hash: '0x01', datetime: '2026-01-01T00:00:00' } },
        status: InstructionStatusEnum.Executed,
        type: InstructionType.SettleOnAffirmation,
        legs: {
          nodes: [
            {
              legType: LegTypeEnum.Fungible,
              assetId: '0x12341234123412341234123412341234',
              amount: '1000000',
              fromId: null,
              fromAccountId: DUMMY_ACCOUNT_ID,
              toId: 'someDid',
              toPortfolioId: 'someDid/0',
            },
          ],
        },
        mediators: [],
        affirmations: { nodes: [] },
      } as unknown as Instruction,
      dsMockUtils.getContextInstance()
    );

    expect(parties.map(({ did }) => did)).toEqual(['someDid']);
  });

  it('should convert a middleware Instruction object to a HistoricInstruction', () => {
    const instructionId1 = new BigNumber(1);
    const instructionId2 = new BigNumber(2);
    const instructionId3 = new BigNumber(3);
    const blockNumber = new BigNumber(1234);
    const blockHash = 'someHash';
    const memo = 'memo';
    const assetId = '0x12341234123412341234123412341234';
    const ticker = 'SOME_TICKER';
    const amount1 = new BigNumber(10);
    const nftId = new BigNumber(5);
    const amount3 = new BigNumber(100);
    const venueId = new BigNumber(1);
    const createdAt = new Date('2022/01/01');
    const status = InstructionStatusEnum.Executed;
    const portfolioDid1 = 'portfolioDid1';
    const portfolioKind1 = 'Default';

    const portfolioDid2 = 'portfolioDid2';
    const portfolioKind2 = '10';
    const type1 = InstructionType.SettleOnAffirmation;
    const type2 = InstructionType.SettleOnBlock;
    const endBlock = new BigNumber(1238);
    const type3 = InstructionType.SettleManual;
    const endAfterBlock = new BigNumber(10);

    const legs1 = [
      {
        legType: LegTypeEnum.Fungible,
        assetId,
        ticker,
        amount: amount1.shiftedBy(6).toString(),
        fromPortfolioId: `${portfolioDid1}/${portfolioKind1}`,
        fromId: portfolioDid1,
        toPortfolioId: `${portfolioDid2}/${portfolioKind2}`,
        toId: portfolioDid2,
      },
    ];
    const legs2 = [
      {
        legType: LegTypeEnum.NonFungible,
        assetId,
        ticker,
        nftIds: [nftId.toString()],
        fromPortfolioId: `${portfolioDid2}/${portfolioKind2}`,
        fromId: portfolioDid2,
        toPortfolioId: `${portfolioDid1}/${portfolioKind1}`,
        toId: portfolioDid1,
      },
    ];
    const legs3 = [
      {
        legType: LegTypeEnum.OffChain,
        assetId,
        ticker,
        amount: amount3.shiftedBy(6).toString(),
        fromId: portfolioDid2,
        toId: portfolioDid1,
      },
    ];

    const context = dsMockUtils.getContextInstance();

    let instruction = {
      id: instructionId1.toString(),
      createdEvent: {
        block: {
          blockId: blockNumber.toNumber(),
          hash: blockHash,
          datetime: createdAt.toISOString(),
        },
      },
      status,
      memo,
      venueId: venueId.toString(),
      settlementType: type1,
      legs: {
        nodes: legs1,
      },
      mediators: [],
      affirmations: { nodes: [] },
    } as unknown as Instruction;

    let resultLeg: Leg;
    let result = middlewareInstructionToHistoricInstruction(instruction, context);

    expect(result.id).toEqual(instructionId1);
    expect(result.blockHash).toEqual(blockHash);
    expect(result.blockNumber).toEqual(blockNumber);
    expect(result.status).toEqual(status);
    expect(result.memo).toEqual(memo);
    expect(result.type).toEqual(InstructionType.SettleOnAffirmation);
    expect(result.venueId).toEqual(venueId);
    expect(result.createdAt).toEqual(createdAt);
    resultLeg = result.legs[0] as FungibleLeg;
    expect(resultLeg.asset.id).toBe(hexToUuid(assetId));
    expect(resultLeg.amount).toEqual(amount1);
    expect((resultLeg.from as Portfolio).owner.did).toBe(portfolioDid1);
    expect((resultLeg.to as Portfolio).owner.did).toBe(portfolioDid2);
    expect((result.legs[0]!.to as NumberedPortfolio).id).toEqual(new BigNumber(portfolioKind2));

    instruction = {
      id: instructionId2.toString(),
      createdEvent: {
        block: {
          blockId: blockNumber.toNumber(),
          hash: blockHash,
          datetime: createdAt.toISOString(),
        },
      },
      status,
      type: type2,
      endBlock: endBlock.toString(),
      venueId: undefined,
      legs: {
        nodes: legs2,
      },
      mediators: [],
      affirmations: { nodes: [] },
    } as unknown as Instruction;

    result = middlewareInstructionToHistoricInstruction(instruction, context);

    expect(result.id).toEqual(instructionId2);
    expect(result.memo).toBeNull();
    expect(result.type).toEqual(InstructionType.SettleOnBlock);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result as any).endBlock).toEqual(endBlock);
    expect(result.venueId).toBeUndefined();
    expect(result.createdAt).toEqual(createdAt);
    resultLeg = result.legs[0] as NftLeg;
    expect(resultLeg.asset.id).toBe(hexToUuid(assetId));
    expect(resultLeg.nfts).toEqual([
      expect.objectContaining({
        id: nftId,
      }),
    ]);
    expect((resultLeg.from as Portfolio).owner.did).toBe(portfolioDid2);
    expect((resultLeg.to as Portfolio).owner.did).toBe(portfolioDid1);
    expect((result.legs[0]!.from as NumberedPortfolio).id).toEqual(new BigNumber(portfolioKind2));

    instruction = {
      id: instructionId3.toString(),
      createdEvent: {
        block: {
          blockId: blockNumber.toNumber(),
          hash: blockHash,
          datetime: createdAt.toISOString(),
        },
      },
      status,
      type: type3,
      endAfterBlock: endAfterBlock.toString(),
      venueId: venueId.toString(),
      legs: {
        nodes: legs3,
      },
      mediators: [],
      affirmations: { nodes: [] },
    } as unknown as Instruction;

    result = middlewareInstructionToHistoricInstruction(instruction, context);

    expect(result.id).toEqual(instructionId3);
    expect(result.memo).toBeNull();
    expect(result.type).toEqual(InstructionType.SettleManual);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result as any).endAfterBlock).toEqual(endAfterBlock);
    expect(result.venueId).toEqual(venueId);
    expect(result.createdAt).toEqual(createdAt);
    resultLeg = result.legs[0] as OffChainLeg;
    expect(resultLeg.asset).toEqual(ticker);
    expect(resultLeg.offChainAmount).toEqual(amount3);
    expect(resultLeg.from.did).toBe(portfolioDid2);
    expect(resultLeg.to.did).toBe(portfolioDid1);
  });

  it('should read the trade and value dates as UTC Dates, and an absent one as null', () => {
    const context = dsMockUtils.getContextInstance();
    const instruction = {
      id: '1',
      createdEvent: {
        block: { blockId: 1, hash: 'someHash', datetime: '2024-03-01T00:00:00' },
      },
      status: InstructionStatusEnum.Created,
      settlementType: InstructionType.SettleOnAffirmation,
      tradeDate: '2024-03-05T10:00:00',
      valueDate: null,
      legs: { nodes: [] },
      mediators: [],
      affirmations: { nodes: [] },
    } as unknown as Instruction;

    let result = middlewareInstructionToHistoricInstruction(instruction, context);

    expect(result.tradeDate).toEqual(new Date('2024-03-05T10:00:00Z'));
    expect(result.valueDate).toBeNull();

    result = middlewareInstructionToHistoricInstruction(
      { ...instruction, tradeDate: null, valueDate: '2024-03-06T12:30:00' } as Instruction,
      context
    );

    expect(result.tradeDate).toBeNull();
    expect(result.valueDate).toEqual(new Date('2024-03-06T12:30:00Z'));
  });

  it('should give the parties, affirmations, mediators and failure reason', () => {
    const context = dsMockUtils.getContextInstance();
    const instruction = {
      id: '1',
      createdEvent: {
        block: { blockId: 1, hash: 'someHash', datetime: '2024-03-01T00:00:00' },
      },
      status: InstructionStatusEnum.Failed,
      type: InstructionType.SettleOnAffirmation,
      failureReason: { errorType: 'settlement.FailedToExecute', details: '' },
      mediators: ['mediator1', 'mediator2', 'mediator3'],
      legs: {
        nodes: [
          {
            legType: LegTypeEnum.OffChain,
            ticker: 'TICKER',
            amount: '1000000',
            fromId: 'sender',
            toId: 'receiver',
          },
        ],
      },
      affirmations: {
        nodes: [
          {
            identityId: 'sender',
            portfolioId: 'sender/2',
            status: AffirmStatusEnum.Affirmed,
            isMediator: false,
          },
          {
            identityId: 'owner',
            accountId: DUMMY_ACCOUNT_ID,
            status: AffirmStatusEnum.Pending,
            isMediator: false,
          },
          // a claimed off-chain receipt
          { identityId: 'claimer', status: AffirmStatusEnum.Affirmed, isMediator: false },
          {
            identityId: 'mediator1',
            status: AffirmStatusEnum.Affirmed,
            isMediator: true,
            expiry: '2024-03-06T12:30:00',
          },
          { identityId: 'mediator2', status: AffirmStatusEnum.Pending, isMediator: true },
        ],
      },
    } as unknown as Instruction;

    const result = middlewareInstructionToHistoricInstruction(instruction, context);

    expect(result.parties.map(({ did }) => did)).toEqual([
      'sender',
      'receiver',
      'owner',
      'claimer',
    ]);
    expect(result.affirmations).toEqual([
      {
        party: expect.objectContaining({ did: 'sender' }),
        portfolio: expect.objectContaining({ id: new BigNumber(2) }),
        status: AffirmationStatus.Affirmed,
      },
      {
        party: expect.objectContaining({ address: DUMMY_ACCOUNT_ID }),
        status: AffirmationStatus.Pending,
      },
      {
        party: expect.objectContaining({ did: 'claimer' }),
        status: AffirmationStatus.Affirmed,
      },
    ]);
    expect(result.mediators).toEqual([
      {
        identity: expect.objectContaining({ did: 'mediator1' }),
        status: AffirmationStatus.Affirmed,
        expiry: new Date('2024-03-06T12:30:00Z'),
      },
      {
        identity: expect.objectContaining({ did: 'mediator2' }),
        status: AffirmationStatus.Pending,
        expiry: undefined,
      },
      {
        identity: expect.objectContaining({ did: 'mediator3' }),
        status: AffirmationStatus.Pending,
        expiry: undefined,
      },
    ]);
    expect(result.failureReason).toEqual({
      errorType: 'settlement.FailedToExecute',
      details: null,
    });
    expect(
      middlewareInstructionToHistoricInstruction(
        { ...instruction, failureReason: null } as Instruction,
        context
      ).failureReason
    ).toBeNull();
  });
});

describe('portfolioToMiddlewarePortfolioId', () => {
  it('should build the id the middleware stores a portfolio under', () => {
    expect(portfolioToMiddlewarePortfolioId('someDid', new BigNumber(2))).toBe('someDid/2');
    expect(portfolioToMiddlewarePortfolioId('someDid', 3)).toBe('someDid/3');
    expect(portfolioToMiddlewarePortfolioId('someDid')).toBe('someDid/0');
  });

  it('should be the reverse of portfolioIdStringToPortfolio', () => {
    expect(portfolioIdStringToPortfolio(portfolioToMiddlewarePortfolioId('someDid', 5))).toEqual({
      identityId: 'someDid',
      number: 5,
    });
  });
});

describe('bigNumberToMiddlewareSequenceId', () => {
  it('should zero pad a sequence number to the 10 digits the middleware stores', () => {
    expect(bigNumberToMiddlewareSequenceId(new BigNumber(1590))).toBe('0000001590');
    expect(bigNumberToMiddlewareSequenceId(new BigNumber(0))).toBe('0000000000');
  });
});

describe('middlewareDateToDate', () => {
  it('should read a date-time with no zone marker as UTC', () => {
    expect(middlewareDateToDate('2021-11-05T13:56:36')).toEqual(
      new Date(Date.UTC(2021, 10, 5, 13, 56, 36))
    );
    expect(middlewareDateToDate('2025-08-17T08:07:44.638')).toEqual(
      new Date(Date.UTC(2025, 7, 17, 8, 7, 44, 638))
    );
  });

  it('should keep a zone marker the value already has', () => {
    expect(middlewareDateToDate('2021-11-05T13:56:36Z')).toEqual(
      new Date(Date.UTC(2021, 10, 5, 13, 56, 36))
    );
    expect(middlewareDateToDate('2021-11-05T13:56:36+02:00')).toEqual(
      new Date(Date.UTC(2021, 10, 5, 11, 56, 36))
    );
  });

  it('should read a space separated date-time with no zone marker as UTC', () => {
    expect(middlewareDateToDate('2024-01-01 10:00:00')).toEqual(
      new Date(Date.UTC(2024, 0, 1, 10, 0, 0))
    );
    expect(middlewareDateToDate('2024-01-01 10:00:00.5')).toEqual(
      new Date(Date.UTC(2024, 0, 1, 10, 0, 0, 500))
    );
  });

  it('should read a whole hour zone marker, as Postgres writes it', () => {
    const utc = new Date(Date.UTC(2024, 4, 1, 10, 0, 0));

    expect(middlewareDateToDate('2024-05-01 10:00:00+00')).toEqual(utc);
    expect(middlewareDateToDate('2024-05-01T05:00:00-05')).toEqual(utc);
    expect(middlewareDateToDate('2024-05-01T15:30:00+0530')).toEqual(utc);
    expect(middlewareDateToDate('2024-05-01T10:00:00.123456')).toEqual(
      new Date(Date.UTC(2024, 4, 1, 10, 0, 0, 123))
    );
  });

  it('should read a date with no time as UTC midnight', () => {
    expect(middlewareDateToDate('2020-10-10')).toEqual(new Date(Date.UTC(2020, 9, 10)));
  });
});

describe('middlewareEventToEventIdentifier', () => {
  it('should convert a middleware Event to an EventIdentifier', () => {
    const block = {
      blockId: 3000,
      hash: 'someHash',
      datetime: new Date('10/14/1987').toISOString(),
    } as Block;

    expect(middlewareEventToEventIdentifier({ block, eventIdx: 3 })).toEqual({
      blockNumber: new BigNumber(3000),
      blockDate: new Date('10/14/1987'),
      blockHash: 'someHash',
      eventIndex: new BigNumber(3),
    });
  });

  it("should keep the seed event's index of -1", () => {
    const block = {
      blockId: 0,
      hash: 'genesisHash',
      datetime: new Date('10/14/1987').toISOString(),
    } as Block;

    expect(middlewareEventToEventIdentifier({ block, eventIdx: -1 }).eventIndex).toEqual(
      new BigNumber(-1)
    );
  });
});

describe('middlewareClaimToClaimData', () => {
  let createClaimSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    createClaimSpy = jest.spyOn(utilsInternalModule, 'createClaim');
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert CustomClaim to ClaimData', () => {
    const context = dsMockUtils.getContextInstance();
    const issuanceDate = new Date('10/14/1987');
    const lastUpdateDate = new Date('10/14/1987');
    const expiry = new Date('10/10/1988');
    const middlewareClaim = {
      targetId: 'targetId',
      issuerId: 'issuerId',
      issuanceDate: issuanceDate.getTime(),
      lastUpdateDate: lastUpdateDate.getTime(),
      expiry: null,
      cddId: 'someCddId',
      type: 'Custom',
      customClaimTypeId: '1',
      nodeId: '1',
    } as unknown as MiddlewareClaim;
    const claim = {
      type: ClaimType.Custom,
      id: 'someCddId',
      customClaimTypeId: new BigNumber('1'),
    };
    createClaimSpy.mockReturnValue(claim);

    const fakeResult = {
      target: expect.objectContaining({ did: 'targetId' }),
      issuer: expect.objectContaining({ did: 'issuerId' }),
      issuedAt: issuanceDate,
      lastUpdatedAt: lastUpdateDate,
      expiry: null,
      claim,
    };

    expect(middlewareClaimToClaimData(middlewareClaim, context)).toEqual(fakeResult);

    expect(
      middlewareClaimToClaimData(
        {
          ...middlewareClaim,
          expiry: expiry.getTime(),
        },
        context
      )
    ).toEqual({
      ...fakeResult,
      expiry,
    });
  });

  it('should convert middleware Claim to ClaimData', () => {
    const context = dsMockUtils.getContextInstance();
    const issuanceDate = new Date('10/14/1987');
    const lastUpdateDate = new Date('10/14/1987');
    const expiry = new Date('10/10/1988');
    const middlewareClaim = {
      targetId: 'targetId',
      issuerId: 'issuerId',
      issuanceDate: issuanceDate.getTime(),
      lastUpdateDate: lastUpdateDate.getTime(),
      expiry: null,
      cddId: 'someCddId',
      type: 'CustomerDueDiligence',
    } as MiddlewareClaim;
    const claim = {
      type: ClaimType.CustomerDueDiligence,
      id: 'someCddId',
    };
    createClaimSpy.mockReturnValue(claim);

    const fakeResult = {
      target: expect.objectContaining({ did: 'targetId' }),
      issuer: expect.objectContaining({ did: 'issuerId' }),
      issuedAt: issuanceDate,
      lastUpdatedAt: lastUpdateDate,
      expiry: null,
      claim,
    };

    expect(middlewareClaimToClaimData(middlewareClaim, context)).toEqual(fakeResult);

    expect(
      middlewareClaimToClaimData(
        {
          ...middlewareClaim,
          expiry: expiry.getTime(),
        },
        context
      )
    ).toEqual({
      ...fakeResult,
      expiry,
    });
  });
});

describe('toIdentityWithClaimsArray', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return an IdentityWithClaims array object', () => {
    const context = dsMockUtils.getContextInstance();
    const targetDid = 'someTargetDid';
    const issuerDid = 'someIssuerDid';
    const cddId = 'someCddId';
    const date = 1589816265000;
    const customerDueDiligenceType = ClaimTypeEnum.CustomerDueDiligence;
    const claim = {
      target: expect.objectContaining({ did: targetDid }),
      issuer: expect.objectContaining({ did: issuerDid }),
      issuedAt: new Date(date),
      lastUpdatedAt: new Date(date),
    };
    const fakeResult = [
      {
        identity: expect.objectContaining({ did: targetDid }),
        claims: [
          {
            ...claim,
            expiry: new Date(date),
            claim: {
              type: customerDueDiligenceType,
              id: cddId,
            },
          },
          {
            ...claim,
            expiry: null,
            claim: {
              type: customerDueDiligenceType,
              id: cddId,
            },
          },
        ],
      },
    ];
    const commonClaimData = {
      targetId: targetDid,
      issuerId: issuerDid,
      issuanceDate: date,
      lastUpdateDate: date,
      cddId,
    };
    const fakeMiddlewareClaims = [
      {
        ...commonClaimData,
        expiry: date,
        type: customerDueDiligenceType,
      },
      {
        ...commonClaimData,
        expiry: null,
        type: customerDueDiligenceType,
      },
    ] as MiddlewareClaim[];

    const result = toIdentityWithClaimsArray(fakeMiddlewareClaims, context, 'targetId');

    expect(result).toEqual(fakeResult);
  });
});

describe('stringToCddId and cddIdToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToCddId', () => {
    it('should convert a cdd id string into a PolymeshPrimitivesCddId', () => {
      const cddId = 'someId';
      const fakeResult = 'type' as unknown as PolymeshPrimitivesCddId;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesCddId', cddId)
        .mockReturnValue(fakeResult);

      const result = stringToCddId(cddId, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('cddIdToString', () => {
    it('should convert a PolymeshPrimitivesCddId to a cddId string', () => {
      const fakeResult = 'cddId';
      const cddId = dsMockUtils.createMockCddId(fakeResult);

      const result = cddIdToString(cddId);
      expect(result).toBe(fakeResult);
    });
  });
});

describe('identityIdToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a PolymeshPrimitivesIdentityId to a identityId string', () => {
    const fakeResult = 'scopeId';
    const scopeId = dsMockUtils.createMockIdentityId(fakeResult);

    const result = identityIdToString(scopeId);
    expect(result).toBe(fakeResult);
  });
});

describe('requirementToComplianceRequirement and complianceRequirementToRequirement', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('requirementToComplianceRequirement', () => {
    it('should throw if there are no conditions', async () => {
      await expect(
        requirementToComplianceRequirement(
          { conditions: [], id: new BigNumber(1) },
          dsMockUtils.getContextInstance()
        )
      ).rejects.toThrow(
        expect.objectContaining({
          code: ErrorCode.ValidationError,
          message: 'A Compliance Requirement must have at least one condition',
        })
      );
    });

    it.each([undefined, 'sender'])(
      'should throw if the target of a condition is %s',
      async target => {
        const context = dsMockUtils.getContextInstance();
        const condition = {
          type: ConditionType.IsExternalAgent,
          target,
        } as unknown as InputCondition;

        await expect(
          requirementToComplianceRequirement(
            { conditions: [condition], id: new BigNumber(1) },
            context
          )
        ).rejects.toThrow(
          expect.objectContaining({
            code: ErrorCode.ValidationError,
            message: 'The target of each condition must be one of: Sender, Receiver, Both',
            data: { condition },
          })
        );
      }
    );

    it('should convert a Requirement to a polkadot ComplianceRequirement object', async () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance();
      const conditions: InputCondition[] = [
        {
          type: ConditionType.IsPresent,
          target: ConditionTarget.Both,
          claim: {
            type: ClaimType.Exempted,
            scope: { type: ScopeType.Identity, value: 'SOME_TICKERDid' },
          },
          trustedClaimIssuers: [
            { identity: new Identity({ did }, context), trustedFor: null },
            { identity: new Identity({ did: 'otherDid' }, context), trustedFor: null },
          ],
        },
        {
          type: ConditionType.IsNoneOf,
          target: ConditionTarget.Sender,
          claims: [
            {
              type: ClaimType.Blocked,
              scope: { type: ScopeType.Identity, value: 'SOME_TICKERDid' },
            },
            {
              type: ClaimType.SellLockup,
              scope: { type: ScopeType.Identity, value: 'SOME_TICKERDid' },
            },
          ],
        },
        {
          type: ConditionType.IsAbsent,
          target: ConditionTarget.Receiver,
          claim: {
            type: ClaimType.Jurisdiction as const,
            scope: { type: ScopeType.Identity, value: 'SOME_TICKERDid' },
            code: CountryCode.Cl,
          },
        },
        {
          type: ConditionType.IsIdentity,
          target: ConditionTarget.Sender,
          identity: new Identity({ did }, context),
        },
        {
          type: ConditionType.IsExternalAgent,
          target: ConditionTarget.Receiver,
        },
      ];
      const value = {
        conditions,
        id: new BigNumber(1),
      };
      const fakeResult =
        'convertedComplianceRequirement' as unknown as PolymeshPrimitivesComplianceManagerComplianceRequirement;

      const createTypeMock = context.createType;

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesIdentityClaimClaim', expect.anything())
        .mockReturnValue('claim' as unknown as PolymeshPrimitivesIdentityClaimClaim);

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesConditionTargetIdentity', expect.anything())
        .mockReturnValue('targetIdentity' as unknown as PolymeshPrimitivesConditionTargetIdentity);

      conditions.forEach(({ type }) => {
        const meshType = type === ConditionType.IsExternalAgent ? ConditionType.IsIdentity : type;
        when(createTypeMock)
          .calledWith(
            'PolymeshPrimitivesCondition',
            expect.objectContaining({
              conditionType: {
                [meshType]: expect.anything(),
              },
            })
          )
          .mockReturnValue(`meshCondition${meshType}` as unknown as PolymeshPrimitivesCondition);
      });

      when(createTypeMock)
        .calledWith('PolymeshPrimitivesComplianceManagerComplianceRequirement', {
          senderConditions: [
            'meshConditionIsPresent',
            'meshConditionIsNoneOf',
            'meshConditionIsIdentity',
          ],
          receiverConditions: [
            'meshConditionIsPresent',
            'meshConditionIsAbsent',
            'meshConditionIsIdentity',
          ],
          id: bigNumberToU32(value.id, context),
        })
        .mockReturnValue(fakeResult);

      const result = await requirementToComplianceRequirement(value, context);

      expect(result).toEqual(fakeResult);
    });
  });

  describe('complianceRequirementToRequirement', () => {
    it('should convert a polkadot Compliance Requirement object to a Requirement', () => {
      const id = new BigNumber(1);
      const assetDid = 'someAssetDid';
      const cddId = 'someCddId';
      const issuerDids = [
        { identity: entityMockUtils.getIdentityInstance({ did: 'someDid' }) },
        { identity: entityMockUtils.getIdentityInstance({ did: 'otherDid' }) },
      ];
      const fakeIssuerDids = [
        { identity: expect.objectContaining({ did: 'someDid' }), trustedFor: null },
        { identity: expect.objectContaining({ did: 'otherDid' }), trustedFor: null },
      ];
      const targetIdentityDid = 'targetIdentityDid';
      const conditions: Condition[] = [
        {
          type: ConditionType.IsPresent,
          target: ConditionTarget.Both,
          claim: {
            type: ClaimType.KnowYourCustomer,
            scope: { type: ScopeType.Identity, value: assetDid },
          },
          trustedClaimIssuers: fakeIssuerDids,
        },
        {
          type: ConditionType.IsAbsent,
          target: ConditionTarget.Receiver,
          claim: {
            type: ClaimType.BuyLockup,
            scope: { type: ScopeType.Identity, value: assetDid },
          },
          trustedClaimIssuers: fakeIssuerDids,
        },
        {
          type: ConditionType.IsNoneOf,
          target: ConditionTarget.Sender,
          claims: [
            {
              type: ClaimType.Blocked,
              scope: { type: ScopeType.Identity, value: assetDid },
            },
            {
              type: ClaimType.SellLockup,
              scope: { type: ScopeType.Identity, value: assetDid },
            },
          ],
          trustedClaimIssuers: fakeIssuerDids,
        },
        {
          type: ConditionType.IsAnyOf,
          target: ConditionTarget.Both,
          claims: [
            {
              type: ClaimType.Exempted,
              scope: { type: ScopeType.Identity, value: assetDid },
            },
            {
              type: ClaimType.CustomerDueDiligence,
              id: cddId,
            },
          ],
          trustedClaimIssuers: fakeIssuerDids,
        },
        {
          type: ConditionType.IsIdentity,
          target: ConditionTarget.Sender,
          identity: expect.objectContaining({ did: targetIdentityDid }),
          trustedClaimIssuers: fakeIssuerDids,
        },
        {
          type: ConditionType.IsExternalAgent,
          target: ConditionTarget.Receiver,
          trustedClaimIssuers: fakeIssuerDids,
        },
      ];
      const fakeResult = {
        id,
        conditions,
      };

      const scope = dsMockUtils.createMockScope({
        Identity: dsMockUtils.createMockIdentityId(assetDid),
      });

      const issuers = issuerDids.map(({ identity }) =>
        dsMockUtils.createMockTrustedIssuer({
          issuer: dsMockUtils.createMockIdentityId(identity.did),
          trustedFor: dsMockUtils.createMockTrustedFor(),
        })
      );
      const rawConditions = [
        dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsPresent: dsMockUtils.createMockClaim({ KnowYourCustomer: scope }),
          }),
          issuers,
        }),
        dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsAbsent: dsMockUtils.createMockClaim({ BuyLockup: scope }),
          }),
          issuers,
        }),
        dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsNoneOf: [
              dsMockUtils.createMockClaim({ Blocked: scope }),
              dsMockUtils.createMockClaim({ SellLockup: scope }),
            ],
          }),
          issuers,
        }),
        dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsAnyOf: [
              dsMockUtils.createMockClaim({ Exempted: scope }),
              dsMockUtils.createMockClaim({
                CustomerDueDiligence: dsMockUtils.createMockCddId(cddId),
              }),
            ],
          }),
          issuers,
        }),
        dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsIdentity: dsMockUtils.createMockTargetIdentity({
              Specific: dsMockUtils.createMockIdentityId(targetIdentityDid),
            }),
          }),
          issuers,
        }),
        dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsIdentity: dsMockUtils.createMockTargetIdentity('ExternalAgent'),
          }),
          issuers,
        }),
      ];
      const complianceRequirement = dsMockUtils.createMockComplianceRequirement({
        senderConditions: [
          rawConditions[0]!,
          rawConditions[2]!,
          rawConditions[2]!,
          rawConditions[3]!,
          rawConditions[4]!,
        ],
        receiverConditions: [
          rawConditions[0]!,
          rawConditions[1]!,
          rawConditions[1]!,
          rawConditions[3]!,
          rawConditions[5]!,
        ],
        id: dsMockUtils.createMockU32(new BigNumber(1)),
      });

      const result = complianceRequirementToRequirement(
        complianceRequirement,
        dsMockUtils.getContextInstance()
      );
      expect(result.conditions).toEqual(expect.arrayContaining(fakeResult.conditions));
    });

    it('should only join the sender and receiver halves of the same condition', () => {
      const scope = { type: ScopeType.Identity, value: 'someAssetDid' };
      const rawClaim = dsMockUtils.createMockClaim({
        Accredited: dsMockUtils.createMockScope({
          Identity: dsMockUtils.createMockIdentityId('someAssetDid'),
        }),
      });
      const claim = { type: ClaimType.Accredited, scope };
      const [has, lacks, anyOf, noneOf] = [
        { IsPresent: rawClaim },
        { IsAbsent: rawClaim },
        { IsAnyOf: [rawClaim] },
        { IsNoneOf: [rawClaim] },
      ].map(conditionType =>
        dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType(conditionType),
          issuers: [],
        })
      );

      const { conditions } = complianceRequirementToRequirement(
        dsMockUtils.createMockComplianceRequirement({
          senderConditions: [has!, anyOf!],
          receiverConditions: [lacks!, noneOf!, anyOf!],
          id: dsMockUtils.createMockU32(new BigNumber(1)),
        }),
        dsMockUtils.getContextInstance()
      );

      expect(conditions).toEqual([
        { type: ConditionType.IsPresent, target: ConditionTarget.Sender, claim },
        { type: ConditionType.IsAnyOf, target: ConditionTarget.Both, claims: [claim] },
        { type: ConditionType.IsAbsent, target: ConditionTarget.Receiver, claim },
        { type: ConditionType.IsNoneOf, target: ConditionTarget.Receiver, claims: [claim] },
      ]);
    });
  });
});

describe('txTagToProtocolOp', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a TxTag to a polkadot PolymeshPrimitivesProtocolFeeProtocolOp object', () => {
    const fakeResult = 'convertedProtocolOp' as unknown as PolymeshPrimitivesProtocolFeeProtocolOp;
    const context = dsMockUtils.getContextInstance();

    const createTypeMock = context.createType;
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'AssetRegisterTicker')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.asset.RegisterUniqueTicker, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'AssetIssue')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.asset.Issue, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'AssetAddDocuments')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.asset.AddDocuments, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'AssetCreateAsset')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.asset.CreateAsset, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'CheckpointCreateSchedule')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.checkpoint.CreateSchedule, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith(
        'PolymeshPrimitivesProtocolFeeProtocolOp',
        'ComplianceManagerAddComplianceRequirement'
      )
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.complianceManager.AddComplianceRequirement, context)).toEqual(
      fakeResult
    );

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'IdentityRegisterDid')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.identity.CddRegisterDid, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'IdentityAddClaim')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.identity.AddClaim, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith(
        'PolymeshPrimitivesProtocolFeeProtocolOp',
        'IdentityAddSecondaryKeysWithAuthorization'
      )
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.identity.AddSecondaryKeysWithAuthorization, context)).toEqual(
      fakeResult
    );

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'PipsPropose')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.pips.Propose, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'CorporateBallotAttachBallot')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.corporateBallot.AttachBallot, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'CapitalDistributionDistribute')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.capitalDistribution.Distribute, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'NFTMint')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.nft.IssueNft, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'NFTCreateCollection')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.nft.CreateNftCollection, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'IdentityRegisterDid')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.identity.RegisterDid, context)).toEqual(fakeResult);
  });

  it('should map extrinsics that bill under a delegated ProtocolOp', () => {
    const fakeResult = 'convertedProtocolOp' as unknown as PolymeshPrimitivesProtocolFeeProtocolOp;
    const context = dsMockUtils.getContextInstance();

    const createTypeMock = context.createType;

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'AssetCreateAsset')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.asset.CreateAssetWithCustomType, context)).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'CapitalDistributionDistribute')
      .mockReturnValue(fakeResult);
    expect(
      txTagToProtocolOp(TxTags.corporateAction.InitiateCorporateActionAndDistribute, context)
    ).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'CorporateBallotAttachBallot')
      .mockReturnValue(fakeResult);
    expect(
      txTagToProtocolOp(TxTags.corporateAction.InitiateCorporateActionAndBallot, context)
    ).toEqual(fakeResult);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesProtocolFeeProtocolOp', 'IdentityRegisterDid')
      .mockReturnValue(fakeResult);
    expect(txTagToProtocolOp(TxTags.identity.CddRegisterDidWithCdd, context)).toEqual(fakeResult);
    expect(txTagToProtocolOp(TxTags.identity.SelfRegisterDid, context)).toEqual(fakeResult);
  });

  it('should throw for a tag whose extrinsic no longer exists on chain', () => {
    const context = dsMockUtils.getContextInstance();

    expect(() => txTagToProtocolOp(TxTags.asset.RegisterTicker, context)).toThrow(
      'AssetRegisterTicker does not match any PolymeshPrimitivesProtocolFeeProtocolOp'
    );
  });

  it('should throw an error if tag does not match any PolymeshPrimitivesProtocolFeeProtocolOp', () => {
    const value = TxTags.asset.MakeDivisible;
    const context = dsMockUtils.getContextInstance();
    const mockTag = 'AssetMakeDivisible';

    expect(() => txTagToProtocolOp(value, context)).toThrow(
      `${mockTag} does not match any PolymeshPrimitivesProtocolFeeProtocolOp`
    );
  });
});

describe('txTagToExtrinsicIdentifier and extrinsicIdentifierToTxTag', () => {
  describe('txTagToExtrinsicIdentifier', () => {
    it('should convert a TxTag enum to a ExtrinsicIdentifier object', () => {
      let result = txTagToExtrinsicIdentifier(TxTags.identity.CddRegisterDid);

      expect(result).toEqual({
        moduleId: ModuleIdEnum.Identity,
        callId: CallIdEnum.CddRegisterDid,
      });

      result = txTagToExtrinsicIdentifier(TxTags.babe.ReportEquivocation);

      expect(result).toEqual({
        moduleId: ModuleIdEnum.Babe,
        callId: CallIdEnum.ReportEquivocation,
      });
    });
  });

  describe('extrinsicIdentifierToTxTag', () => {
    it('should convert a ExtrinsicIdentifier object to a TxTag', () => {
      let result = extrinsicIdentifierToTxTag({
        moduleId: ModuleIdEnum.Identity,
        callId: CallIdEnum.CddRegisterDid,
      });

      expect(result).toEqual(TxTags.identity.CddRegisterDid);

      result = extrinsicIdentifierToTxTag({
        moduleId: ModuleIdEnum.Babe,
        callId: CallIdEnum.ReportEquivocation,
      });

      expect(result).toEqual(TxTags.babe.ReportEquivocation);
    });

    it('should keep the module id of a module that is not in TxTags', () => {
      const result = extrinsicIdentifierToTxTag({
        moduleId: 'newpallet' as ModuleIdEnum,
        callId: 'do_thing' as CallIdEnum,
      });

      expect(result).toEqual('newpallet.doThing');
    });
  });

  it('should convert a ExtrinsicIdentifier object to a TxTag', () => {
    let result = extrinsicIdentifierToTxTag({
      moduleId: ModuleIdEnum.Identity,
      callId: CallIdEnum.CddRegisterDid,
    });

    expect(result).toEqual(TxTags.identity.CddRegisterDid);

    result = extrinsicIdentifierToTxTag({
      moduleId: ModuleIdEnum.Babe,
      callId: CallIdEnum.ReportEquivocation,
    });

    expect(result).toEqual(TxTags.babe.ReportEquivocation);
  });
});

describe('txTagToExtrinsicIdentifier', () => {
  it('should convert a TxTag enum to a ExtrinsicIdentifier object', () => {
    let result = txTagToExtrinsicIdentifier(TxTags.identity.CddRegisterDid);

    expect(result).toEqual({
      moduleId: ModuleIdEnum.Identity,
      callId: CallIdEnum.CddRegisterDid,
    });

    result = txTagToExtrinsicIdentifier(TxTags.babe.ReportEquivocation);

    expect(result).toEqual({
      moduleId: ModuleIdEnum.Babe,
      callId: CallIdEnum.ReportEquivocation,
    });
  });
});

describe('stringToText and textToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToText', () => {
    it('should convert a string to a polkadot Text object', () => {
      const value = 'someText';
      const fakeResult = 'convertedText' as unknown as Text;
      const context = dsMockUtils.getContextInstance();

      when(context.createType).calledWith('Text', value).mockReturnValue(fakeResult);

      const result = stringToText(value, context);

      expect(result).toEqual(fakeResult);
    });
  });

  describe('textToString', () => {
    it('should convert polkadot Text object to string', () => {
      const text = 'someText';
      const mockText = dsMockUtils.createMockText(text);

      const result = textToString(mockText);
      expect(result).toEqual(text);
    });
  });
});

describe('portfolioIdToMeshPortfolioId', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a portfolio id into a polkadot portfolio id', () => {
    const portfolioId = {
      did: 'someDid',
    };
    const number = new BigNumber(1);
    const rawIdentityId = dsMockUtils.createMockIdentityId(portfolioId.did);
    const rawU64 = dsMockUtils.createMockU64(number);
    const fakeResult = 'PortfolioId' as unknown as PolymeshPrimitivesIdentityIdPortfolioId;
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('PolymeshPrimitivesIdentityId', portfolioId.did)
      .mockReturnValue(rawIdentityId);

    when(context.createType)
      .calledWith('PolymeshPrimitivesIdentityIdPortfolioId', {
        did: rawIdentityId,
        kind: 'Default',
      })
      .mockReturnValue(fakeResult);

    let result = portfolioIdToMeshPortfolioId(portfolioId, context);

    expect(result).toBe(fakeResult);

    when(context.createType).calledWith('u64', number.toString()).mockReturnValue(rawU64);

    when(context.createType)
      .calledWith('PolymeshPrimitivesIdentityIdPortfolioId', {
        did: rawIdentityId,
        kind: { User: rawU64 },
      })
      .mockReturnValue(fakeResult);

    result = portfolioIdToMeshPortfolioId({ ...portfolioId, number }, context);

    expect(result).toBe(fakeResult);
  });
});

describe('assetComplianceReportToCompliance', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot ComplianceReport object to a RequirementCompliance', () => {
    const id = new BigNumber(1);
    const assetDid = 'someAssetDid';
    const cddId = 'someCddId';
    const context = dsMockUtils.getContextInstance();
    const issuerDids = [
      { identity: new Identity({ did: 'someDid' }, context), trustedFor: null },
      { identity: new Identity({ did: 'otherDid' }, context), trustedFor: null },
    ];
    const fakeIssuerDids = [
      { identity: expect.objectContaining({ did: 'someDid' }), trustedFor: null },
      { identity: expect.objectContaining({ did: 'otherDid' }), trustedFor: null },
    ];
    const conditions: ConditionCompliance[] = [
      {
        condition: {
          type: ConditionType.IsPresent,
          target: ConditionTarget.Both,
          claim: {
            type: ClaimType.KnowYourCustomer,
            scope: { type: ScopeType.Identity, value: assetDid },
          },
          trustedClaimIssuers: fakeIssuerDids,
        },
        complies: true,
      },
      {
        condition: {
          type: ConditionType.IsAbsent,
          target: ConditionTarget.Receiver,
          claim: {
            type: ClaimType.BuyLockup,
            scope: { type: ScopeType.Identity, value: assetDid },
          },
          trustedClaimIssuers: fakeIssuerDids,
        },
        complies: false,
      },
      {
        condition: {
          type: ConditionType.IsNoneOf,
          target: ConditionTarget.Sender,
          claims: [
            {
              type: ClaimType.Blocked,
              scope: { type: ScopeType.Identity, value: assetDid },
            },
            {
              type: ClaimType.SellLockup,
              scope: { type: ScopeType.Identity, value: assetDid },
            },
          ],
          trustedClaimIssuers: fakeIssuerDids,
        },
        complies: true,
      },
      {
        condition: {
          type: ConditionType.IsAnyOf,
          target: ConditionTarget.Both,
          claims: [
            {
              type: ClaimType.Exempted,
              scope: { type: ScopeType.Identity, value: assetDid },
            },
            {
              type: ClaimType.CustomerDueDiligence,
              id: cddId,
            },
          ],
          trustedClaimIssuers: fakeIssuerDids,
        },
        complies: false,
      },
    ];
    const fakeResult = {
      id,
      conditions,
    };

    const scope = dsMockUtils.createMockScope({
      Identity: dsMockUtils.createMockIdentityId(assetDid),
    });
    const issuers = issuerDids.map(({ identity: { did } }) =>
      dsMockUtils.createMockTrustedIssuer({
        issuer: dsMockUtils.createMockIdentityId(did),
        trustedFor: dsMockUtils.createMockTrustedFor(),
      })
    );
    const rawConditions = [
      dsMockUtils.createMockConditionReport({
        condition: dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsPresent: dsMockUtils.createMockClaim({ KnowYourCustomer: scope }),
          }),
          issuers,
        }),
        satisfied: dsMockUtils.createMockBool(true),
      }),
      dsMockUtils.createMockConditionReport({
        condition: dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsAbsent: dsMockUtils.createMockClaim({ BuyLockup: scope }),
          }),
          issuers,
        }),
        satisfied: dsMockUtils.createMockBool(false),
      }),
      dsMockUtils.createMockConditionReport({
        condition: dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsNoneOf: [
              dsMockUtils.createMockClaim({ Blocked: scope }),
              dsMockUtils.createMockClaim({ SellLockup: scope }),
            ],
          }),
          issuers,
        }),
        satisfied: dsMockUtils.createMockBool(true),
      }),
      dsMockUtils.createMockConditionReport({
        condition: dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType({
            IsAnyOf: [
              dsMockUtils.createMockClaim({ Exempted: scope }),
              dsMockUtils.createMockClaim({
                CustomerDueDiligence: dsMockUtils.createMockCddId(cddId),
              }),
            ],
          }),
          issuers,
        }),
        satisfied: dsMockUtils.createMockBool(false),
      }),
    ];

    const rawRequirements = dsMockUtils.createMockComplianceRequirementReport({
      senderConditions: [rawConditions[0], rawConditions[2], rawConditions[3]],
      receiverConditions: [rawConditions[0], rawConditions[1], rawConditions[3]],
      id: dsMockUtils.createMockU32(new BigNumber(1)),
      requirementSatisfied: dsMockUtils.createMockBool(false),
    });

    let assetComplianceReport = dsMockUtils.createMockAssetComplianceReport({
      pausedCompliance: dsMockUtils.createMockBool(true),
      requirements: [rawRequirements],
      anyRequirementSatisfied: dsMockUtils.createMockBool(true),
    });

    let result = assetComplianceReportToCompliance(
      dsMockUtils.createMockDispatchResult({
        Ok: assetComplianceReport,
      }) as unknown as Result<ComplianceReport, DispatchError>,
      context
    );
    expect(result.requirements[0]!.conditions).toEqual(
      expect.arrayContaining(fakeResult.conditions)
    );
    expect(result.complies).toBe(true);

    assetComplianceReport = dsMockUtils.createMockAssetComplianceReport({
      pausedCompliance: dsMockUtils.createMockBool(false),
      requirements: [rawRequirements],
      anyRequirementSatisfied: dsMockUtils.createMockBool(true),
    });

    result = assetComplianceReportToCompliance(
      dsMockUtils.createMockDispatchResult({
        Ok: assetComplianceReport,
      }) as unknown as Result<ComplianceReport, DispatchError>,
      context
    );
    expect(result.complies).toBe(true);
  });

  it('should only join the sender and receiver halves of the same condition', () => {
    const rawClaim = dsMockUtils.createMockClaim({
      Accredited: dsMockUtils.createMockScope({
        Identity: dsMockUtils.createMockIdentityId('someAssetDid'),
      }),
    });
    const claim = {
      type: ClaimType.Accredited,
      scope: { type: ScopeType.Identity, value: 'someAssetDid' },
    };
    const [has, lacks, anyOf] = [
      { IsPresent: rawClaim },
      { IsAbsent: rawClaim },
      { IsAnyOf: [rawClaim] },
    ].map(conditionType =>
      dsMockUtils.createMockConditionReport({
        condition: dsMockUtils.createMockCondition({
          conditionType: dsMockUtils.createMockConditionType(conditionType),
          issuers: [],
        }),
        satisfied: dsMockUtils.createMockBool(true),
      })
    );

    const { requirements } = assetComplianceReportToCompliance(
      dsMockUtils.createMockDispatchResult({
        Ok: dsMockUtils.createMockAssetComplianceReport({
          pausedCompliance: dsMockUtils.createMockBool(false),
          requirements: [
            dsMockUtils.createMockComplianceRequirementReport({
              senderConditions: [has, anyOf],
              receiverConditions: [lacks, anyOf],
              id: dsMockUtils.createMockU32(new BigNumber(1)),
              requirementSatisfied: dsMockUtils.createMockBool(true),
            }),
          ],
          anyRequirementSatisfied: dsMockUtils.createMockBool(true),
        }),
      }) as unknown as Result<ComplianceReport, DispatchError>,
      dsMockUtils.getContextInstance()
    );

    const common = { trustedClaimIssuers: [] };
    expect(requirements[0]!.conditions).toEqual([
      {
        condition: {
          ...common,
          type: ConditionType.IsPresent,
          target: ConditionTarget.Sender,
          claim,
        },
        complies: true,
      },
      {
        condition: {
          ...common,
          type: ConditionType.IsAnyOf,
          target: ConditionTarget.Both,
          claims: [claim],
        },
        complies: true,
      },
      {
        condition: {
          ...common,
          type: ConditionType.IsAbsent,
          target: ConditionTarget.Receiver,
          claim,
        },
        complies: true,
      },
    ]);
  });
});

describe('moduleAddressToString', () => {
  const context = dsMockUtils.getContextInstance();

  it('should convert a module address to a string', () => {
    const moduleAddress = 'someModuleName';

    const result = moduleAddressToString(moduleAddress, context);
    expect(result).toBe('5Eg4TucMsdiyc9LjA3BT7VXioUqMoQ4vLn1VSUDsYsiJMdbN');
  });
});

describe('keyToAddress and addressToKey', () => {
  const address = DUMMY_ACCOUNT_ID;
  const publicKey = '0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d';
  const context = dsMockUtils.getContextInstance();

  describe('addressToKey', () => {
    it('should decode an address into a public key', () => {
      const result = addressToKey(address, context);

      expect(result).toBe(publicKey);
    });
  });

  describe('keyToAddress', () => {
    it('should encode a public key into an address', () => {
      let result = keyToAddress(publicKey, context);

      expect(result).toBe(address);

      result = keyToAddress(publicKey.substring(2), context);
      expect(result).toBe(address);
    });
  });
});

describe('coerceHexToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a hex string to string', () => {
    const hex = '0x41434D450000000000000000';
    const mockResult = 'ACME';

    let result = coerceHexToString(hex);
    expect(result).toEqual(mockResult);

    result = coerceHexToString(mockResult);
    expect(result).toEqual(mockResult);
  });
});

describe('transactionHexToTxTag', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a hex string to a TxTag', () => {
    const hex = '0x110000';
    const fakeResult = TxTags.treasury.Disbursement;
    const mockResult = {
      method: 'disbursement',
      section: 'treasury',
    } as unknown as Call;

    const context = dsMockUtils.getContextInstance();

    when(context.createType).calledWith('Call', hex).mockReturnValue(mockResult);

    const result = transactionHexToTxTag(hex, context);
    expect(result).toEqual(fakeResult);
  });
});

describe('transactionToTxTag', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a transaction to a TxTag', () => {
    const tx = dsMockUtils.createTxMock('asset', 'unfreeze');
    const fakeResult = TxTags.asset.Unfreeze;

    const result = transactionToTxTag(tx);
    expect(result).toEqual(fakeResult);
  });
});

describe('affirmationRequirementToMesh', () => {
  let mockContext: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert an ReceiverAffirmationRequirement to a polkadot ReceiverAffirmationRequirement', () => {
    const automaticResult = dsMockUtils.createMockAffirmationRequirement('Automatic');
    const requiredResult = dsMockUtils.createMockAffirmationRequirement('Required');

    when(mockContext.createType)
      .calledWith(
        'PolymeshPrimitivesSettlementAffirmationRequirement',
        ReceiverAffirmationRequirement.Automatic
      )
      .mockReturnValue(automaticResult);
    when(mockContext.createType)
      .calledWith(
        'PolymeshPrimitivesSettlementAffirmationRequirement',
        ReceiverAffirmationRequirement.Required
      )
      .mockReturnValue(requiredResult);

    expect(
      affirmationRequirementToMesh(ReceiverAffirmationRequirement.Automatic, mockContext)
    ).toBe(automaticResult);
    expect(affirmationRequirementToMesh(ReceiverAffirmationRequirement.Required, mockContext)).toBe(
      requiredResult
    );
  });
});

describe('meshAffirmationStatusToAffirmationStatus', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot AffirmationStatus object to a AffirmationStatus', () => {
    let fakeResult = AffirmationStatus.Affirmed;
    let permission = dsMockUtils.createMockAffirmationStatus(fakeResult);

    let result = meshAffirmationStatusToAffirmationStatus(permission);
    expect(result).toEqual(fakeResult);

    fakeResult = AffirmationStatus.Pending;
    permission = dsMockUtils.createMockAffirmationStatus(fakeResult);

    result = meshAffirmationStatusToAffirmationStatus(permission);
    expect(result).toEqual(fakeResult);

    result = meshAffirmationStatusToAffirmationStatus(permission);
    expect(result).toEqual(fakeResult);

    fakeResult = AffirmationStatus.Unknown;
    permission = dsMockUtils.createMockAffirmationStatus(fakeResult);

    result = meshAffirmationStatusToAffirmationStatus(permission);
    expect(result).toEqual(fakeResult);
  });
});

describe('secondaryAccountToMeshSecondaryKey', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a SecondaryAccount to a polkadot SecondaryKey', () => {
    jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    const address = 'someAccount';
    const context = dsMockUtils.getContextInstance();
    const secondaryAccount = {
      account: entityMockUtils.getAccountInstance(),
      permissions: {
        assets: null,
        transactions: null,
        transactionGroups: [],
        portfolios: null,
      },
    };
    const mockAccountId = dsMockUtils.createMockAccountId(address);
    const mockSignatory = dsMockUtils.createMockSignatory({ Account: mockAccountId });
    const mockPermissions = dsMockUtils.createMockPermissions({
      asset: dsMockUtils.createMockAssetPermissions('Whole'),
      portfolio: dsMockUtils.createMockPortfolioPermissions('Whole'),
      extrinsic: dsMockUtils.createMockExtrinsicPermissions('Whole'),
    });
    const fakeResult = dsMockUtils.createMockSecondaryKey({
      signer: mockSignatory,
      permissions: mockPermissions,
    });

    when(context.createType)
      .calledWith('PolymeshPrimitivesSecondaryKey', {
        key: stringToAccountId(address, context),
        permissions: permissionsToMeshPermissions(secondaryAccount.permissions, context),
      })
      .mockReturnValue(fakeResult);

    const result = secondaryAccountToMeshSecondaryKey(secondaryAccount, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('venueTypeToMeshVenueType and meshVenueTypeToVenueType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('venueTypeToMeshVenueType', () => {
    it('should convert a VenueType to a polkadot PolymeshPrimitivesSettlementVenueType object', () => {
      const value = VenueType.Other;
      const fakeResult = 'Other' as unknown as PolymeshPrimitivesSettlementVenueType;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesSettlementVenueType', value)
        .mockReturnValue(fakeResult);

      const result = venueTypeToMeshVenueType(value, context);

      expect(result).toBe(fakeResult);
    });
  });

  describe('meshVenueTypeToVenueType', () => {
    it('should convert a polkadot PalletSettlementVenueType object to a VenueType', () => {
      let fakeResult = VenueType.Other;
      let venueType = dsMockUtils.createMockVenueType(fakeResult);

      let result = meshVenueTypeToVenueType(venueType);
      expect(result).toEqual(fakeResult);

      fakeResult = VenueType.Distribution;
      venueType = dsMockUtils.createMockVenueType(fakeResult);

      result = meshVenueTypeToVenueType(venueType);
      expect(result).toEqual(fakeResult);

      fakeResult = VenueType.Sto;
      venueType = dsMockUtils.createMockVenueType(fakeResult);

      result = meshVenueTypeToVenueType(venueType);
      expect(result).toEqual(fakeResult);

      fakeResult = VenueType.Exchange;
      venueType = dsMockUtils.createMockVenueType(fakeResult);

      result = meshVenueTypeToVenueType(venueType);
      expect(result).toEqual(fakeResult);
    });
  });
});

describe('meshInstructionStatusToInstructionStatus', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot InstructionStatus object to an InstructionStatus', () => {
    let fakeResult = InstructionStatus.Pending;
    let instructionStatus = dsMockUtils.createMockInstructionStatus(fakeResult);

    let result = meshInstructionStatusToInstructionStatus(instructionStatus);
    expect(result).toEqual(fakeResult);

    fakeResult = InstructionStatus.Failed;
    instructionStatus = dsMockUtils.createMockInstructionStatus(fakeResult);

    result = meshInstructionStatusToInstructionStatus(instructionStatus);
    expect(result).toEqual(fakeResult);

    fakeResult = InstructionStatus.Rejected;
    instructionStatus = dsMockUtils.createMockInstructionStatus('Rejected');

    result = meshInstructionStatusToInstructionStatus(instructionStatus);
    expect(result).toEqual(fakeResult);

    instructionStatus = dsMockUtils.createMockInstructionStatus('Success');
    fakeResult = InstructionStatus.Success;

    result = meshInstructionStatusToInstructionStatus(instructionStatus);
    expect(result).toEqual(fakeResult);

    fakeResult = InstructionStatus.Unknown;
    instructionStatus = dsMockUtils.createMockInstructionStatus(fakeResult);

    result = meshInstructionStatusToInstructionStatus(instructionStatus);
    expect(result).toEqual(fakeResult);
  });
});

describe('meshAffirmationStatusToAffirmationStatus', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot AffirmationStatus object to a AffirmationStatus', () => {
    let fakeResult = AffirmationStatus.Unknown;
    let authorizationStatus = dsMockUtils.createMockAffirmationStatus(fakeResult);

    let result = meshAffirmationStatusToAffirmationStatus(authorizationStatus);
    expect(result).toEqual(fakeResult);

    result = meshAffirmationStatusToAffirmationStatus(authorizationStatus);
    expect(result).toEqual(fakeResult);

    fakeResult = AffirmationStatus.Pending;
    authorizationStatus = dsMockUtils.createMockAffirmationStatus(fakeResult);

    result = meshAffirmationStatusToAffirmationStatus(authorizationStatus);
    expect(result).toEqual(fakeResult);

    fakeResult = AffirmationStatus.Affirmed;
    authorizationStatus = dsMockUtils.createMockAffirmationStatus(fakeResult);

    result = meshAffirmationStatusToAffirmationStatus(authorizationStatus);
    expect(result).toEqual(fakeResult);
  });
});

describe('meshLegStatusToLegStatus', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot LegStatus object to a LegStatus', () => {
    const context = dsMockUtils.getContextInstance();

    let legStatus = dsMockUtils.createMockLegStatus('PendingTokenLock');

    let result = meshLegStatusToLegStatus(legStatus, context);
    expect(result).toEqual({ type: LegStatusType.PendingTokenLock });

    legStatus = dsMockUtils.createMockLegStatus('ExecutionPending');

    result = meshLegStatusToLegStatus(legStatus, context);
    expect(result).toEqual({ type: LegStatusType.ExecutionPending });

    const address = DUMMY_ACCOUNT_ID;
    const uid = new BigNumber(10);

    legStatus = dsMockUtils.createMockLegStatus({
      ExecutionToBeSkipped: [
        dsMockUtils.createMockAccountId(address),
        dsMockUtils.createMockU64(uid),
      ],
    });

    result = meshLegStatusToLegStatus(legStatus, context);
    expect(result).toEqual(
      expect.objectContaining({
        type: LegStatusType.ExecutionToBeSkipped,
        uid,
      })
    );
    expect((result as { signer: Account }).signer).toBeInstanceOf(Account);
    expect((result as { signer: Account }).signer.address).toBe(address);
  });
});

describe('meshSettlementTypeToEndCondition', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert polkadot PalletSettlementSettlementType to an InstructionEndCondition object', () => {
    let result = meshSettlementTypeToEndCondition(
      dsMockUtils.createMockSettlementType('SettleOnAffirmation')
    );

    expect(result.type).toEqual(InstructionType.SettleOnAffirmation);

    const block = new BigNumber(123);

    result = meshSettlementTypeToEndCondition(
      dsMockUtils.createMockSettlementType({ SettleOnBlock: createMockU32(block) })
    );

    expect(result).toEqual(
      expect.objectContaining({
        type: InstructionType.SettleOnBlock,
        endBlock: block,
      })
    );

    result = meshSettlementTypeToEndCondition(
      dsMockUtils.createMockSettlementType({ SettleManual: createMockU32(block) })
    );

    expect(result).toEqual(
      expect.objectContaining({
        type: InstructionType.SettleManual,
        endAfterBlock: block,
      })
    );
  });
});

describe('endConditionToSettlementType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert an end condition to a polkadot PolymeshPrimitivesSettlementSettlementType object', () => {
    const fakeResult = 'type' as unknown as PolymeshPrimitivesSettlementSettlementType;
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementSettlementType', InstructionType.SettleOnAffirmation)
      .mockReturnValue(fakeResult);

    let result = endConditionToSettlementType(
      { type: InstructionType.SettleOnAffirmation },
      context
    );

    expect(result).toBe(fakeResult);

    const blockNumber = new BigNumber(10);
    const rawBlockNumber = dsMockUtils.createMockU32(blockNumber);

    when(context.createType)
      .calledWith('u32', blockNumber.toString())
      .mockReturnValue(rawBlockNumber);
    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementSettlementType', {
        [InstructionType.SettleOnBlock]: rawBlockNumber,
      })
      .mockReturnValue(fakeResult);

    result = endConditionToSettlementType(
      { type: InstructionType.SettleOnBlock, endBlock: blockNumber },
      context
    );

    expect(result).toBe(fakeResult);

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementSettlementType', {
        [InstructionType.SettleManual]: rawBlockNumber,
      })
      .mockReturnValue(fakeResult);

    result = endConditionToSettlementType(
      { type: InstructionType.SettleManual, endAfterBlock: blockNumber },
      context
    );

    expect(result).toBe(fakeResult);

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementSettlementType', InstructionType.SettleAfterLock)
      .mockReturnValue(fakeResult);

    result = endConditionToSettlementType({ type: InstructionType.SettleAfterLock }, context);

    expect(result).toBe(fakeResult);
  });
});

describe('portfolioLikeToPortfolioId', () => {
  let did: string;
  let number: BigNumber;
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();

    did = 'someDid';
    number = new BigNumber(1);
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a DID string to a PolymeshPrimitivesIdentityIdPortfolioId', () => {
    const result = portfolioLikeToPortfolioId(did);

    expect(result).toEqual({ did, number: undefined });
  });

  it('should convert an Identity to a PolymeshPrimitivesIdentityIdPortfolioId', () => {
    const identity = entityMockUtils.getIdentityInstance({ did });

    const result = portfolioLikeToPortfolioId(identity);

    expect(result).toEqual({ did, number: undefined });
  });

  it('should convert a NumberedPortfolio to a PolymeshPrimitivesIdentityIdPortfolioId', () => {
    const portfolio = new NumberedPortfolio({ did, id: number }, context);

    const result = portfolioLikeToPortfolioId(portfolio);

    expect(result).toEqual({ did, number });
  });

  it('should convert a DefaultPortfolio to a PolymeshPrimitivesIdentityIdPortfolioId', () => {
    const portfolio = new DefaultPortfolio({ did }, context);

    const result = portfolioLikeToPortfolioId(portfolio);

    expect(result).toEqual({ did, number: undefined });
  });

  it('should convert a Portfolio identifier object to a PolymeshPrimitivesIdentityIdPortfolioId', () => {
    let result = portfolioLikeToPortfolioId({ identity: did, id: number });
    expect(result).toEqual({ did, number });

    result = portfolioLikeToPortfolioId({
      identity: entityMockUtils.getIdentityInstance({ did }),
      id: number,
    });
    expect(result).toEqual({ did, number });
  });
});

describe('portfolioLikeToPortfolio', () => {
  let did: string;
  let id: BigNumber;
  let context: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();

    did = 'someDid';
    id = new BigNumber(1);
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a PortfolioLike to a DefaultPortfolio instance', () => {
    const result = portfolioLikeToPortfolio(did, context);
    expect(result).toBeInstanceOf(DefaultPortfolio);
  });

  it('should convert a PortfolioLike to a NumberedPortfolio instance', () => {
    const result = portfolioLikeToPortfolio({ identity: did, id }, context);
    expect(result).toBeInstanceOf(NumberedPortfolio);
  });
});

describe('trustedClaimIssuerToTrustedIssuer and trustedIssuerToTrustedClaimIssuer', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('trustedClaimIssuerToTrustedIssuer', () => {
    let context: Context;
    let did: string;
    let fakeResult: PolymeshPrimitivesConditionTrustedIssuer;

    beforeEach(() => {
      context = dsMockUtils.getContextInstance();
      did = 'someDid';
      fakeResult = 'type' as unknown as PolymeshPrimitivesConditionTrustedIssuer;
    });

    it('should handle null trustedFor', () => {
      const issuer: TrustedClaimIssuer = {
        identity: entityMockUtils.getIdentityInstance({ did }),
        trustedFor: null,
      };

      when(context.createType)
        .calledWith('PolymeshPrimitivesConditionTrustedIssuer', {
          issuer: stringToIdentityId(did, context),
          trustedFor: 'Any',
        })
        .mockReturnValue(fakeResult);

      const result = trustedClaimIssuerToTrustedIssuer(issuer, context);
      expect(result).toBe(fakeResult);
    });

    it('should handle array of claim types', () => {
      const issuer: TrustedClaimIssuer = {
        identity: entityMockUtils.getIdentityInstance({ did }),
        trustedFor: [ClaimType.Accredited, ClaimType.Blocked],
      };

      when(context.createType)
        .calledWith('PolymeshPrimitivesConditionTrustedIssuer', {
          issuer: stringToIdentityId(did, context),
          trustedFor: { Specific: [ClaimType.Accredited, ClaimType.Blocked] },
        })
        .mockReturnValue(fakeResult);

      const result = trustedClaimIssuerToTrustedIssuer(issuer, context);
      expect(result).toBe(fakeResult);
    });

    it('should handle custom claim type', () => {
      const customClaimTypeId = new BigNumber(1);
      const issuer: TrustedClaimIssuer = {
        identity: entityMockUtils.getIdentityInstance({ did }),
        trustedFor: [{ type: ClaimType.Custom, customClaimTypeId }],
      };

      const mockTrustedFor = 'Custom' as unknown as PolymeshPrimitivesIdentityClaimClaimType;

      when(context.createType)
        .calledWith('PolymeshPrimitivesIdentityClaimClaimType', {
          Custom: bigNumberToU32(customClaimTypeId, context),
        })
        .mockReturnValue(mockTrustedFor);

      when(context.createType)
        .calledWith('PolymeshPrimitivesConditionTrustedIssuer', {
          issuer: stringToIdentityId(did, context),
          trustedFor: { Specific: [mockTrustedFor] },
        })
        .mockReturnValue(fakeResult);

      const result = trustedClaimIssuerToTrustedIssuer(issuer, context);

      expect(result).toBe(fakeResult);
    });
  });
});

describe('permissionsLikeToPermissions', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a PermissionsLike into a Permissions', () => {
    const context = dsMockUtils.getContextInstance();
    let args: PermissionsLike = { assets: null, transactions: null, portfolios: null };
    let result = permissionsLikeToPermissions(args, context);
    expect(result).toEqual({
      assets: null,
      transactions: null,
      transactionGroups: [],
      portfolios: null,
    });

    const firstAssetId = '0x1111';
    const firstAsset = entityMockUtils.getFungibleAssetInstance({ assetId: firstAssetId });
    const secondAssetId = '0x2222';
    const did = 'someDid';
    const portfolio = entityMockUtils.getDefaultPortfolioInstance({ did });

    args = {
      assets: {
        values: [firstAsset, secondAssetId],
        type: PermissionType.Include,
      },
      transactions: {
        values: [TxTags.asset.MakeDivisible],
        type: PermissionType.Include,
      },
      transactionGroups: [TxGroup.ComplianceManagement],
      portfolios: {
        values: [portfolio],
        type: PermissionType.Include,
      },
    };

    const fakeFirstAsset = expect.objectContaining({ id: firstAssetId });
    const fakeSecondAsset = expect.objectContaining({ id: secondAssetId });
    const fakePortfolio = expect.objectContaining({ owner: expect.objectContaining({ did }) });

    result = permissionsLikeToPermissions(args, context);
    expect(result).toEqual({
      assets: {
        values: [fakeFirstAsset, fakeSecondAsset],
        type: PermissionType.Include,
      },
      transactions: {
        values: [TxTags.asset.MakeDivisible],
        type: PermissionType.Include,
      },
      transactionGroups: [],
      portfolios: {
        values: [fakePortfolio],
        type: PermissionType.Include,
      },
    });

    result = permissionsLikeToPermissions({}, context);
    expect(result).toEqual({
      assets: {
        values: [],
        type: PermissionType.Include,
      },
      transactions: {
        values: [],
        type: PermissionType.Include,
      },
      transactionGroups: [],
      portfolios: {
        values: [],
        type: PermissionType.Include,
      },
    });

    result = permissionsLikeToPermissions(
      {
        transactionGroups: [TxGroup.ComplianceManagement],
      },
      context
    );
    expect(result).toEqual({
      assets: {
        values: [],
        type: PermissionType.Include,
      },
      transactions: {
        values: [
          TxTags.asset.AddMandatoryMediators,
          TxTags.asset.RemoveMandatoryMediators,
          TxTags.complianceManager.AddComplianceRequirement,
          TxTags.complianceManager.ChangeComplianceRequirement,
          TxTags.complianceManager.PauseAssetCompliance,
          TxTags.complianceManager.RemoveComplianceRequirement,
          TxTags.complianceManager.ReplaceAssetCompliance,
          TxTags.complianceManager.ResetAssetCompliance,
          TxTags.complianceManager.ResumeAssetCompliance,
          TxTags.settlement.AllowVenues,
          TxTags.settlement.DisallowVenues,
          TxTags.settlement.SetVenueFiltering,
          TxTags.statistics.BatchUpdateAssetStats,
          TxTags.statistics.SetActiveAssetStats,
          TxTags.statistics.SetAssetTransferCompliance,
          TxTags.statistics.SetEntitiesExempt,
        ],
        type: PermissionType.Include,
      },
      transactionGroups: [TxGroup.ComplianceManagement],
      portfolios: {
        values: [],
        type: PermissionType.Include,
      },
    });

    args = {
      assets: null,
      transactions: {
        values: [TxTags.balances.SetBalance, TxTags.asset.MakeDivisible],
        type: PermissionType.Include,
      },
      transactionGroups: [],
      portfolios: null,
    };

    result = permissionsLikeToPermissions(args, context);
    expect(result).toEqual({
      assets: null,
      transactions: {
        values: [TxTags.asset.MakeDivisible, TxTags.balances.SetBalance],
        type: PermissionType.Include,
      },
      transactionGroups: [],
      portfolios: null,
    });
  });
});

describe('middlewarePortfolioToPortfolio', () => {
  it('should convert a MiddlewarePortfolio into a Portfolio', () => {
    const context = dsMockUtils.getContextInstance();
    let middlewarePortfolio = {
      identityId: 'someDid',
      number: 0,
    } as MiddlewarePortfolio;

    let result = middlewarePortfolioToPortfolio(middlewarePortfolio, context);
    expect(result).toBeInstanceOf(DefaultPortfolio);

    middlewarePortfolio = {
      identityId: 'someDid',
      number: 10,
    } as MiddlewarePortfolio;

    result = middlewarePortfolioToPortfolio(middlewarePortfolio, context);
    expect(result).toBeInstanceOf(NumberedPortfolio);
  });
});

describe('middlewareAssetHolderToAssetHolder', () => {
  it('should convert a MiddlewareAssetHolder into an Account if account is present', () => {
    const context = dsMockUtils.getContextInstance();
    const middlewareAssetHolder = {
      account: 'someAccount',
    };

    const result = middlewareAssetHolderToAssetHolder(middlewareAssetHolder, context);
    expect(result).toBeInstanceOf(Account);
    expect((result as Account).address).toBe('someAccount');
  });

  it('should convert a MiddlewareAssetHolder into a Portfolio if account is not present', () => {
    const context = dsMockUtils.getContextInstance();
    let middlewareAssetHolder: { identityId?: string; number?: number } = {
      identityId: 'someDid',
      number: 0,
    };

    let result = middlewareAssetHolderToAssetHolder(middlewareAssetHolder, context);
    expect(result).toBeInstanceOf(DefaultPortfolio);

    middlewareAssetHolder = {
      identityId: 'someDid',
      number: 10,
    };

    result = middlewareAssetHolderToAssetHolder(middlewareAssetHolder, context);
    expect(result).toBeInstanceOf(NumberedPortfolio);
  });
});

describe('transferRestrictionToPolymeshTransferCondition', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    jest.restoreAllMocks();
  });

  it('should convert a Transfer Restriction to a PolymeshTransferCondition object', () => {
    const count = new BigNumber(10);
    let value: TransferRestriction = {
      type: TransferRestrictionType.Count,
      value: count,
    };
    const fakeResult =
      'TransferConditionEnum' as unknown as PolymeshPrimitivesTransferComplianceTransferCondition;
    const context = dsMockUtils.getContextInstance();

    const rawCount = dsMockUtils.createMockU64(count);

    const createTypeMock = context.createType;
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesTransferComplianceTransferCondition', {
        MaxInvestorCount: rawCount,
      })
      .mockReturnValue(fakeResult);

    when(createTypeMock).calledWith('u64', count.toString()).mockReturnValue(rawCount);

    let result = transferRestrictionToPolymeshTransferCondition(value, context);

    expect(result).toBe(fakeResult);

    const percentage = new BigNumber(49);
    const rawPercentage = dsMockUtils.createMockPermill(percentage.multipliedBy(10000));
    value = {
      type: TransferRestrictionType.Percentage,
      value: percentage,
    };

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesTransferComplianceTransferCondition', {
        MaxInvestorOwnership: rawPercentage,
      })
      .mockReturnValue(fakeResult);

    when(createTypeMock)
      .calledWith('Permill', percentage.multipliedBy(10000).toString())
      .mockReturnValue(rawPercentage);

    result = transferRestrictionToPolymeshTransferCondition(value, context);

    expect(result).toBe(fakeResult);

    const did = 'someDid';
    const min = new BigNumber(10);
    const max = new BigNumber(20);
    const issuer = entityMockUtils.getIdentityInstance({ did });
    const countryCode = CountryCode.Ca;
    const rawCountryCode = dsMockUtils.createMockCountryCode(CountryCode.Ca);
    const rawMinCount = dsMockUtils.createMockU64(min);
    const rawMaxCount = dsMockUtils.createMockOption(dsMockUtils.createMockU64(max));
    const rawMinPercent = dsMockUtils.createMockPermill(min);
    const rawMaxPercent = dsMockUtils.createMockPermill(max);
    const rawIssuerId = dsMockUtils.createMockIdentityId(did);
    const rawClaimValue = { Jurisdiction: rawCountryCode };

    const claimCount = {
      min,
      max,
      issuer,
      claim: { type: ClaimType.Jurisdiction as const, countryCode },
    };
    value = {
      type: TransferRestrictionType.ClaimCount,
      value: claimCount,
    };

    when(createTypeMock).calledWith('u64', min.toString()).mockReturnValue(rawMinCount);
    when(createTypeMock).calledWith('u64', max.toString()).mockReturnValue(rawMaxCount);
    when(createTypeMock)
      .calledWith('Permill', min.shiftedBy(4).toString())
      .mockReturnValue(rawMinPercent);
    when(createTypeMock)
      .calledWith('Permill', max.shiftedBy(4).toString())
      .mockReturnValue(rawMaxPercent);
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesJurisdictionCountryCode', CountryCode.Ca)
      .mockReturnValue(rawCountryCode);
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityId', did)
      .mockReturnValue(rawIssuerId);
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesTransferComplianceTransferCondition', {
        ClaimCount: [rawClaimValue, rawIssuerId, rawMinCount, rawMaxCount],
      })
      .mockReturnValue(fakeResult);

    result = transferRestrictionToPolymeshTransferCondition(value, context);

    expect(result).toBe(fakeResult);

    const claimPercentage = {
      min,
      max,
      issuer,
      claim: {
        type: ClaimType.Affiliate as const,
        affiliate: true,
      },
    };
    value = {
      type: TransferRestrictionType.ClaimPercentage,
      value: claimPercentage,
    };
    const rawTrue = dsMockUtils.createMockBool(true);
    const rawOwnershipClaim = { Affiliate: rawTrue };

    when(createTypeMock).calledWith('bool', true).mockReturnValue(rawTrue);
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesTransferComplianceTransferCondition', {
        ClaimOwnership: [rawOwnershipClaim, rawIssuerId, rawMinPercent, rawMaxPercent],
      })
      .mockReturnValue(fakeResult);

    result = transferRestrictionToPolymeshTransferCondition(value, context);

    expect(result).toBe(fakeResult);

    const claimPercentageAccredited = {
      min,
      max,
      issuer,
      claim: {
        type: ClaimType.Accredited as const,
        accredited: true,
      },
    };
    value = {
      type: TransferRestrictionType.ClaimPercentage,
      value: claimPercentageAccredited,
    };
    const rawOwnershipClaimAccredited = { Accredited: rawTrue };

    when(createTypeMock).calledWith('bool', true).mockReturnValue(rawTrue);
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesTransferComplianceTransferCondition', {
        ClaimOwnership: [rawOwnershipClaimAccredited, rawIssuerId, rawMinPercent, rawMaxPercent],
      })
      .mockReturnValue(fakeResult);

    result = transferRestrictionToPolymeshTransferCondition(value, context);

    expect(result).toBe(fakeResult);
  });

  it('should throw if there is an unknown transfer type', () => {
    const context = dsMockUtils.getContextInstance();
    const value = {
      type: 'Unknown',
      value: new BigNumber(3),
    } as unknown as TransferRestriction;

    const expectedError = new PolymeshError({
      code: ErrorCode.UnexpectedError,
      message:
        'Unexpected transfer restriction type: "Unknown". Please report this to the Polymesh team',
    });

    return expect(() =>
      transferRestrictionToPolymeshTransferCondition(value, context)
    ).toThrowError(expectedError);
  });
});

describe('transferConditionToTransferRestriction', () => {
  it('should convert a TransferRestriction to a PolymeshPrimitivesTransferComplianceTransferCondition', () => {
    const mockContext = dsMockUtils.getContextInstance();
    const count = new BigNumber(10);
    let fakeResult = {
      type: TransferRestrictionType.Count,
      value: count,
    };
    let transferCondition = dsMockUtils.createMockTransferCondition({
      MaxInvestorCount: dsMockUtils.createMockU64(count),
    });

    let result = transferConditionToTransferRestriction(transferCondition, mockContext);
    expect(result).toEqual(fakeResult);

    const percentage = new BigNumber(49);
    fakeResult = {
      type: TransferRestrictionType.Percentage,
      value: percentage,
    };
    transferCondition = dsMockUtils.createMockTransferCondition({
      MaxInvestorOwnership: dsMockUtils.createMockPermill(percentage.multipliedBy(10000)),
    });

    result = transferConditionToTransferRestriction(transferCondition, mockContext);
    expect(result).toEqual(fakeResult);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (transferCondition as any).isMaxInvestorOwnership = false;
    const expectedError = new PolymeshError({
      code: ErrorCode.FatalError,
      message: 'Unexpected transfer condition type',
    });

    expect(() =>
      transferConditionToTransferRestriction(transferCondition, mockContext)
    ).toThrowError(expectedError);

    transferCondition = dsMockUtils.createMockTransferCondition({
      ClaimCount: [
        dsMockUtils.createMockStatisticsStatClaim({ Accredited: dsMockUtils.createMockBool() }),
        dsMockUtils.createMockIdentityId('someDid'),
        dsMockUtils.createMockU64(),
        dsMockUtils.createMockOption(),
      ],
    });

    result = transferConditionToTransferRestriction(transferCondition, mockContext);
    expect(result).toEqual(
      expect.objectContaining({
        type: TransferRestrictionType.ClaimCount,
      })
    );

    transferCondition = dsMockUtils.createMockTransferCondition({
      ClaimOwnership: [
        dsMockUtils.createMockStatisticsStatClaim({ Accredited: dsMockUtils.createMockBool() }),
        dsMockUtils.createMockIdentityId('someDid'),
        dsMockUtils.createMockPermill(),
        dsMockUtils.createMockPermill(),
      ],
    });

    result = transferConditionToTransferRestriction(transferCondition, mockContext);
    expect(result).toEqual(
      expect.objectContaining({
        type: TransferRestrictionType.ClaimPercentage,
      })
    );
  });
});

describe('offeringTierToPriceTier', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert an Offering Tier into a polkadot PalletStoPriceTier object', () => {
    const context = dsMockUtils.getContextInstance();
    const total = new BigNumber(100);
    const price = new BigNumber(1000);
    const rawTotal = dsMockUtils.createMockBalance(total);
    const rawPrice = dsMockUtils.createMockBalance(price);
    const fakeResult = 'PalletStoPriceTier' as unknown as PalletStoPriceTier;

    const offeringTier: OfferingTier = {
      price,
      amount: total,
    };

    const createTypeMock = context.createType;

    when(createTypeMock)
      .calledWith('Balance', total.multipliedBy(Math.pow(10, 6)).toString())
      .mockReturnValue(rawTotal);
    when(createTypeMock)
      .calledWith('Balance', price.multipliedBy(Math.pow(10, 6)).toString())
      .mockReturnValue(rawPrice);

    when(createTypeMock)
      .calledWith('PalletStoPriceTier', {
        total: rawTotal,
        price: rawPrice,
      })
      .mockReturnValue(fakeResult);

    const result = offeringTierToPriceTier(offeringTier, context);

    expect(result).toBe(fakeResult);
  });
});

describe('txGroupToTxTags', () => {
  it('should return the corresponding group of TxTags for all transaction groups', () => {
    // Import the mapping to test against the source of truth
    const { TX_GROUP_TO_TAGS_MAP } = require('~/types/txGroupConstants');

    // Test all transaction groups dynamically
    Object.values(TxGroup).forEach(group => {
      const result = txGroupToTxTags(group);
      const expected = TX_GROUP_TO_TAGS_MAP[group];

      expect(result).toEqual(expected);
      expect(result).toBeInstanceOf(Array);
      expect(result.length).toBeGreaterThan(0);

      // Ensure all returned values are strings
      result.forEach(tag => {
        expect(typeof tag).toBe('string');
      });
    });
  });

  it('should handle specific transaction groups correctly', () => {
    // Test specific groups with hardcoded expected values to ensure functionality
    const assetManagementResult = txGroupToTxTags(TxGroup.AssetManagement);
    const expectedAssetManagement = [
      TxTags.asset.LinkTickerToAssetId,
      TxTags.asset.MakeDivisible,
      TxTags.asset.RenameAsset,
      TxTags.asset.SetFundingRound,
      TxTags.asset.UnlinkTickerFromAssetId,
      TxTags.asset.UpdateAssetType,
      TxTags.asset.UpdateIdentifiers,
    ];
    expect(assetManagementResult).toEqual(expectedAssetManagement);

    const complianceResult = txGroupToTxTags(TxGroup.ComplianceManagement);
    const expectedCompliance = [
      TxTags.asset.AddMandatoryMediators,
      TxTags.asset.RemoveMandatoryMediators,
      TxTags.complianceManager.AddComplianceRequirement,
      TxTags.complianceManager.ChangeComplianceRequirement,
      TxTags.complianceManager.PauseAssetCompliance,
      TxTags.complianceManager.RemoveComplianceRequirement,
      TxTags.complianceManager.ReplaceAssetCompliance,
      TxTags.complianceManager.ResetAssetCompliance,
      TxTags.complianceManager.ResumeAssetCompliance,
      TxTags.settlement.AllowVenues,
      TxTags.settlement.DisallowVenues,
      TxTags.settlement.SetVenueFiltering,
      TxTags.statistics.BatchUpdateAssetStats,
      TxTags.statistics.SetActiveAssetStats,
      TxTags.statistics.SetAssetTransferCompliance,
      TxTags.statistics.SetEntitiesExempt,
    ];
    expect(complianceResult).toEqual(expectedCompliance);

    const corporateVotingResult = txGroupToTxTags(TxGroup.CorporateVoting);
    const expectedCorporateVoting = [TxTags.corporateBallot.Vote];
    expect(corporateVotingResult).toEqual(expectedCorporateVoting);

    const portfolioManagementResult = txGroupToTxTags(TxGroup.PortfolioManagement);
    const expectedPortfolioManagement = [
      TxTags.portfolio.AcceptPortfolioCustody,
      TxTags.portfolio.AllowIdentityToCreatePortfolios,
      TxTags.portfolio.CreateCustodyPortfolio,
      TxTags.portfolio.CreatePortfolio,
      TxTags.portfolio.DeletePortfolio,
      TxTags.portfolio.MovePortfolioFunds,
      TxTags.portfolio.QuitPortfolioCustody,
      TxTags.portfolio.RenamePortfolio,
      TxTags.portfolio.RevokeCreatePortfoliosPermission,
    ];
    expect(portfolioManagementResult).toEqual(expectedPortfolioManagement);
  });
});

describe('transactionPermissionsToTxGroups', () => {
  it('should return all completed groups in the tag array', () => {
    expect(
      transactionPermissionsToTxGroups({
        values: [
          TxTags.portfolio.AcceptPortfolioCustody,
          TxTags.portfolio.AllowIdentityToCreatePortfolios,
          TxTags.portfolio.CreateCustodyPortfolio,
          TxTags.portfolio.CreatePortfolio,
          TxTags.portfolio.DeletePortfolio,
          TxTags.portfolio.MovePortfolioFunds,
          TxTags.portfolio.QuitPortfolioCustody,
          TxTags.portfolio.RenamePortfolio,
          TxTags.portfolio.RevokeCreatePortfoliosPermission,
        ],
        type: PermissionType.Include,
      })
    ).toEqual([TxGroup.PortfolioManagement]);

    expect(
      transactionPermissionsToTxGroups({
        values: [
          TxTags.asset.AddMandatoryMediators,
          TxTags.asset.RemoveMandatoryMediators,
          TxTags.complianceManager.AddComplianceRequirement,
          TxTags.complianceManager.ChangeComplianceRequirement,
          TxTags.complianceManager.PauseAssetCompliance,
          TxTags.complianceManager.RemoveComplianceRequirement,
          TxTags.complianceManager.ReplaceAssetCompliance,
          TxTags.complianceManager.ResetAssetCompliance,
          TxTags.complianceManager.ResumeAssetCompliance,
          TxTags.settlement.AllowVenues,
          TxTags.settlement.DisallowVenues,
          TxTags.settlement.SetVenueFiltering,
          TxTags.statistics.BatchUpdateAssetStats,
          TxTags.statistics.SetActiveAssetStats,
          TxTags.statistics.SetAssetTransferCompliance,
          TxTags.statistics.SetEntitiesExempt,
        ],
        type: PermissionType.Include,
      })
    ).toEqual([TxGroup.ComplianceManagement]);

    expect(
      transactionPermissionsToTxGroups({
        values: [TxTags.nft.CreateNftCollection, TxTags.nft.IssueNft],
        type: PermissionType.Exclude,
      })
    ).toEqual([]);

    expect(transactionPermissionsToTxGroups(null)).toEqual([]);
  });
});

describe('fundraiserTierToTier', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot PalletStoFundraiserTier object to a Tier', () => {
    const amount = new BigNumber(5);
    const price = new BigNumber(5);
    const remaining = new BigNumber(5);

    const fundraiserTier = dsMockUtils.createMockFundraiserTier({
      total: dsMockUtils.createMockBalance(amount),
      price: dsMockUtils.createMockBalance(price),
      remaining: dsMockUtils.createMockBalance(remaining),
    });

    const result = fundraiserTierToTier(fundraiserTier);
    expect(result).toEqual({
      amount: amount.shiftedBy(-6),
      price: price.shiftedBy(-6),
      remaining: remaining.shiftedBy(-6),
    });
  });
});

describe('fundraiserToOfferingDetails', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot Fundraiser object to a StoDetails', () => {
    const context = dsMockUtils.getContextInstance();

    const someDid = 'someDid';
    const name = 'someSto';
    const assetId = '0x12341234123412341234123412341234';
    const otherDid = 'otherDid';
    const raisingCurrency = '0x09000000000000000000000000000000';
    const amount = new BigNumber(10000);
    const priceA = new BigNumber(1000);
    const priceB = new BigNumber(2000);
    const remaining = new BigNumber(7000);
    const tiers = [
      {
        amount: amount.shiftedBy(-6),
        price: priceA.shiftedBy(-6),
        remaining: remaining.shiftedBy(-6),
      },
      {
        amount: amount.shiftedBy(-6),
        price: priceB.shiftedBy(-6),
        remaining: remaining.shiftedBy(-6),
      },
    ];
    const startDate = new Date();
    startDate.setTime(startDate.getTime() - 10);
    const endDate = new Date(startDate.getTime() + 100000);
    const minInvestmentValue = new BigNumber(1);

    const fakeResult = {
      creator: expect.objectContaining({ did: someDid }),
      name,
      offeringPortfolio: expect.objectContaining({
        owner: expect.objectContaining({ did: someDid }),
      }),
      raisingPortfolio: expect.objectContaining({
        owner: expect.objectContaining({ did: otherDid }),
      }),
      raisingCurrency: hexToUuid(raisingCurrency),
      tiers,
      venue: expect.objectContaining({ id: new BigNumber(1) }),
      start: startDate,
      end: endDate,
      status: {
        timing: OfferingTimingStatus.Started,
        balance: OfferingBalanceStatus.Available,
        sale: OfferingSaleStatus.Live,
      },
      minInvestment: minInvestmentValue.shiftedBy(-6),
      totalAmount: amount.multipliedBy(2).shiftedBy(-6),
      totalRemaining: remaining.multipliedBy(2).shiftedBy(-6),
    };

    const creator = dsMockUtils.createMockIdentityId(someDid);
    const rawName = dsMockUtils.createMockBytes(name);
    const offeringPortfolio = dsMockUtils.createMockPortfolioId({
      did: creator,
      kind: dsMockUtils.createMockPortfolioKind('Default'),
    });
    const offeringAsset = dsMockUtils.createMockAssetId(assetId);
    const raisingPortfolio = dsMockUtils.createMockPortfolioId({
      did: dsMockUtils.createMockIdentityId(otherDid),
      kind: dsMockUtils.createMockPortfolioKind('Default'),
    });
    const raisingAsset = dsMockUtils.createMockAssetId(raisingCurrency);
    const rawTiers = [
      dsMockUtils.createMockFundraiserTier({
        total: dsMockUtils.createMockBalance(amount),
        price: dsMockUtils.createMockBalance(priceA),
        remaining: dsMockUtils.createMockBalance(remaining),
      }),
      dsMockUtils.createMockFundraiserTier({
        total: dsMockUtils.createMockBalance(amount),
        price: dsMockUtils.createMockBalance(priceB),
        remaining: dsMockUtils.createMockBalance(remaining),
      }),
    ];
    const venueId = dsMockUtils.createMockU64(new BigNumber(1));
    const start = dsMockUtils.createMockMoment(new BigNumber(startDate.getTime()));
    const end = dsMockUtils.createMockOption(
      dsMockUtils.createMockMoment(new BigNumber(endDate.getTime()))
    );
    const status = dsMockUtils.createMockFundraiserStatus('Live');
    const minInvestment = dsMockUtils.createMockBalance(minInvestmentValue);

    let fundraiser = dsMockUtils.createMockFundraiser({
      creator,
      offeringPortfolio,
      offeringAsset,
      raisingPortfolio,
      raisingAsset,
      tiers: rawTiers,
      venueId,
      start,
      end,
      status,
      minimumInvestment: minInvestment,
    });

    let result = fundraiserToOfferingDetails(fundraiser, rawName, context);

    expect(result).toEqual(fakeResult);

    const futureStart = new Date(startDate.getTime() + 50000);

    fundraiser = dsMockUtils.createMockFundraiser({
      creator,
      offeringPortfolio,
      offeringAsset,
      raisingPortfolio,
      raisingAsset,
      tiers: rawTiers,
      venueId,
      start: dsMockUtils.createMockMoment(new BigNumber(futureStart.getTime())),
      end: dsMockUtils.createMockOption(),
      status: dsMockUtils.createMockFundraiserStatus('Closed'),
      minimumInvestment: minInvestment,
    });

    result = fundraiserToOfferingDetails(fundraiser, rawName, context);

    expect(result).toEqual({
      ...fakeResult,
      name,
      status: {
        ...fakeResult.status,
        timing: OfferingTimingStatus.NotStarted,
        sale: OfferingSaleStatus.Closed,
      },
      start: futureStart,
      end: null,
    });

    fundraiser = dsMockUtils.createMockFundraiser({
      creator,
      offeringPortfolio,
      offeringAsset,
      raisingPortfolio,
      raisingAsset,
      tiers: rawTiers,
      venueId,
      start,
      end: dsMockUtils.createMockOption(),
      status: dsMockUtils.createMockFundraiserStatus('ClosedEarly'),
      minimumInvestment: minInvestment,
    });

    result = fundraiserToOfferingDetails(fundraiser, rawName, context);

    expect(result).toEqual({
      ...fakeResult,
      name,
      status: {
        ...fakeResult.status,
        timing: OfferingTimingStatus.Started,
        sale: OfferingSaleStatus.ClosedEarly,
      },
      end: null,
    });

    fundraiser = dsMockUtils.createMockFundraiser({
      creator,
      offeringPortfolio,
      offeringAsset,
      raisingPortfolio,
      raisingAsset,
      tiers: [
        dsMockUtils.createMockFundraiserTier({
          total: dsMockUtils.createMockBalance(amount),
          price: dsMockUtils.createMockBalance(priceA),
          remaining: dsMockUtils.createMockBalance(new BigNumber(0)),
        }),
      ],
      venueId,
      start,
      end: dsMockUtils.createMockOption(),
      status: dsMockUtils.createMockFundraiserStatus('Frozen'),
      minimumInvestment: minInvestment,
    });

    result = fundraiserToOfferingDetails(fundraiser, rawName, context);

    expect(result).toEqual({
      ...fakeResult,
      name,
      tiers: [{ ...tiers[0], remaining: new BigNumber(0) }],
      status: {
        balance: OfferingBalanceStatus.SoldOut,
        timing: OfferingTimingStatus.Started,
        sale: OfferingSaleStatus.Frozen,
      },
      end: null,
      totalRemaining: new BigNumber(0),
      totalAmount: amount.shiftedBy(-6),
    });

    const pastEnd = new Date(startDate.getTime() - 50000);
    const pastStart = new Date(startDate.getTime() - 100000);

    fundraiser = dsMockUtils.createMockFundraiser({
      creator,
      offeringPortfolio,
      offeringAsset,
      raisingPortfolio,
      raisingAsset,
      tiers: [
        dsMockUtils.createMockFundraiserTier({
          total: dsMockUtils.createMockBalance(amount),
          price: dsMockUtils.createMockBalance(priceA),
          remaining: dsMockUtils.createMockBalance(new BigNumber(1)),
        }),
      ],
      venueId,
      start: dsMockUtils.createMockMoment(new BigNumber(pastStart.getTime())),
      end: dsMockUtils.createMockOption(
        dsMockUtils.createMockMoment(new BigNumber(pastEnd.getTime()))
      ),
      status: dsMockUtils.createMockFundraiserStatus('Frozen'),
      minimumInvestment: minInvestment,
    });

    result = fundraiserToOfferingDetails(fundraiser, rawName, context);

    expect(result).toEqual({
      ...fakeResult,
      name,
      tiers: [{ ...tiers[0], remaining: new BigNumber(1).shiftedBy(-6) }],
      status: {
        balance: OfferingBalanceStatus.Residual,
        timing: OfferingTimingStatus.Expired,
        sale: OfferingSaleStatus.Frozen,
      },
      start: pastStart,
      end: pastEnd,
      totalRemaining: new BigNumber(1).shiftedBy(-6),
      totalAmount: amount.shiftedBy(-6),
    });
  });
});

describe('meshCorporateActionToCorporateActionParams', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot CorporateAction object to a CorporateActionParams object', () => {
    const kind = CorporateActionKind.UnpredictableBenefit;
    const declarationDate = new Date('10/14/1987');
    const description = 'someDescription';
    const dids = ['someDid', 'otherDid'];
    const defaultTaxWithholding = new BigNumber(10);
    const taxWithholdings = [
      {
        identity: entityMockUtils.getIdentityInstance({ did: dids[0]! }),
        percentage: new BigNumber(30),
      },
    ];

    const context = dsMockUtils.getContextInstance();

    const fakeResult: CorporateActionParams = {
      kind,
      declarationDate,
      targets: {
        identities: [
          expect.objectContaining({ did: dids[0] }),
          expect.objectContaining({ did: dids[1] }),
        ],
        treatment: TargetTreatment.Include,
      },
      description,
      defaultTaxWithholding,
      taxWithholdings: [
        {
          identity: expect.objectContaining({ did: dids[0] }),
          percentage: new BigNumber(30),
        },
      ],
    };

    const params = {
      kind,
      declDate: new BigNumber(declarationDate.getTime()),
      recordDate: null,
      targets: {
        identities: dids,
        treatment: TargetTreatment.Include,
      },
      defaultWithholdingTax: defaultTaxWithholding.shiftedBy(4),
      withholdingTax: [tuple(dids[0], taxWithholdings[0]!.percentage.shiftedBy(4))],
    };

    let corporateAction = dsMockUtils.createMockCorporateAction(params);
    const details = dsMockUtils.createMockBytes(description);

    let result = meshCorporateActionToCorporateActionParams(corporateAction, details, context);

    expect(result).toEqual(fakeResult);

    corporateAction = dsMockUtils.createMockCorporateAction({
      ...params,
      targets: {
        identities: dids,
        treatment: TargetTreatment.Exclude,
      },
      kind: dsMockUtils.createMockCaKind('IssuerNotice'),
    });

    result = meshCorporateActionToCorporateActionParams(corporateAction, details, context);

    expect(result).toEqual({
      ...fakeResult,
      kind: CorporateActionKind.IssuerNotice,
      targets: { ...fakeResult.targets, treatment: TargetTreatment.Exclude },
    });

    corporateAction = dsMockUtils.createMockCorporateAction({
      ...params,
      kind: dsMockUtils.createMockCaKind('PredictableBenefit'),
    });

    result = meshCorporateActionToCorporateActionParams(corporateAction, details, context);

    expect(result).toEqual({ ...fakeResult, kind: CorporateActionKind.PredictableBenefit });

    corporateAction = dsMockUtils.createMockCorporateAction({
      ...params,
      kind: dsMockUtils.createMockCaKind('Other'),
    });

    result = meshCorporateActionToCorporateActionParams(corporateAction, details, context);

    expect(result).toEqual({ ...fakeResult, kind: CorporateActionKind.Other });

    corporateAction = dsMockUtils.createMockCorporateAction({
      ...params,
      kind: dsMockUtils.createMockCaKind('Reorganization'),
    });

    result = meshCorporateActionToCorporateActionParams(corporateAction, details, context);

    expect(result).toEqual({ ...fakeResult, kind: CorporateActionKind.Reorganization });
  });
});

describe('distributionToDividendDistributionParams', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot Distribution object to a DividendDistributionParams object', () => {
    const from = new BigNumber(1);
    const did = 'someDid';
    const currency = '0x12341234123412341234123412341234';
    const perShare = new BigNumber(100);
    const maxAmount = new BigNumber(10000);
    const paymentDate = new Date('10/14/2022');
    const expiryDate = new Date('10/14/2024');

    const context = dsMockUtils.getContextInstance();

    const fakeResult: DividendDistributionParams = {
      origin: expect.objectContaining({ id: from, owner: expect.objectContaining({ did }) }),
      currency: hexToUuid(currency),
      perShare,
      maxAmount,
      paymentDate,
      expiryDate,
    };

    const params = {
      from: { did, kind: { User: dsMockUtils.createMockU64(from) } },
      currency,
      perShare: perShare.shiftedBy(6),
      amount: maxAmount.shiftedBy(6),
      remaining: new BigNumber(9000).shiftedBy(6),
      reclaimed: false,
      paymentAt: new BigNumber(paymentDate.getTime()),
      expiresAt: dsMockUtils.createMockOption(
        dsMockUtils.createMockMoment(new BigNumber(expiryDate.getTime()))
      ),
    };

    let distribution = dsMockUtils.createMockDistribution(params);

    let result = distributionToDividendDistributionParams(distribution, context);

    expect(result).toEqual(fakeResult);

    distribution = dsMockUtils.createMockDistribution({
      ...params,
      expiresAt: dsMockUtils.createMockOption(),
    });

    result = distributionToDividendDistributionParams(distribution, context);

    expect(result).toEqual({ ...fakeResult, expiryDate: null });
  });
});

describe('corporateActionKindToCaKind', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a string to a polkadot PalletCorporateActionsCaKind object', () => {
    const value = CorporateActionKind.IssuerNotice;
    const fakeResult = 'issuerNotice' as unknown as PalletCorporateActionsCaKind;
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('PalletCorporateActionsCaKind', value)
      .mockReturnValue(fakeResult);

    const result = corporateActionKindToCaKind(value, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('checkpointToRecordDateSpec', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return null if the checkpoint is null', () => {
    const value = null;
    const context = dsMockUtils.getContextInstance();
    const result = checkpointToRecordDateSpec(value, context);
    expect(result).toBeNull();
  });

  it('should convert a Checkpoint to a polkadot PalletCorporateActionsRecordDateSpec', () => {
    const id = new BigNumber(1);
    const value = entityMockUtils.getCheckpointInstance({ id });

    const fakeResult = 'recordDateSpec' as unknown as PalletCorporateActionsRecordDateSpec;
    const rawId = dsMockUtils.createMockU64(id);
    const context = dsMockUtils.getContextInstance();
    const createTypeMock = context.createType;

    when(createTypeMock).calledWith('u64', id.toString()).mockReturnValue(rawId);
    when(createTypeMock)
      .calledWith('PalletCorporateActionsRecordDateSpec', { Existing: rawId })
      .mockReturnValue(fakeResult);

    const result = checkpointToRecordDateSpec(value, context);

    expect(result).toEqual(fakeResult);
  });

  it('should convert a Date to a polkadot PalletCorporateActionsRecordDateSpec', () => {
    const value = new Date('10/14/2022');

    const fakeResult = 'recordDateSpec' as unknown as PalletCorporateActionsRecordDateSpec;
    const rawDate = dsMockUtils.createMockMoment(new BigNumber(value.getTime()));
    const context = dsMockUtils.getContextInstance();
    const createTypeMock = context.createType;

    when(createTypeMock).calledWith('u64', value.getTime()).mockReturnValue(rawDate);
    when(createTypeMock)
      .calledWith('PalletCorporateActionsRecordDateSpec', { Scheduled: rawDate })
      .mockReturnValue(fakeResult);

    const result = checkpointToRecordDateSpec(value, context);

    expect(result).toEqual(fakeResult);
  });

  it('should convert a CheckpointSchedule to a polkadot PalletCorporateActionsRecordDateSpec', () => {
    const id = new BigNumber(1);
    const value = entityMockUtils.getCheckpointScheduleInstance({ id });

    const fakeResult = 'recordDateSpec' as unknown as PalletCorporateActionsRecordDateSpec;
    const rawId = dsMockUtils.createMockU64(id);
    const context = dsMockUtils.getContextInstance();
    const createTypeMock = context.createType;

    when(createTypeMock).calledWith('u64', id.toString()).mockReturnValue(rawId);
    when(createTypeMock)
      .calledWith('PalletCorporateActionsRecordDateSpec', { ExistingSchedule: rawId })
      .mockReturnValue(fakeResult);

    const result = checkpointToRecordDateSpec(value, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('targetIdentitiesToCorporateActionTargets', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot PalletCorporateActionsTargetIdentities object to a CorporateActionTargets object', () => {
    const fakeResult = {
      identities: [expect.objectContaining({ did: 'someDid' })],
      treatment: TargetTreatment.Include,
    };
    const context = dsMockUtils.getContextInstance();
    let targetIdentities = dsMockUtils.createMockTargetIdentities({
      identities: ['someDid'],
      treatment: 'Include',
    });

    let result = targetIdentitiesToCorporateActionTargets(targetIdentities, context);
    expect(result).toEqual(fakeResult);

    fakeResult.treatment = TargetTreatment.Exclude;
    targetIdentities = dsMockUtils.createMockTargetIdentities({
      identities: ['someDid'],
      treatment: 'Exclude',
    });

    result = targetIdentitiesToCorporateActionTargets(targetIdentities, context);
    expect(result).toEqual(fakeResult);
  });
});

describe('targetsToTargetIdentities', () => {
  const did = 'someDid';
  const treatment = TargetTreatment.Include;
  const value = { identities: [entityMockUtils.getIdentityInstance({ did })], treatment };

  let context: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    dsMockUtils.setConstMock('corporateAction', 'maxTargetIds', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(1)),
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a CorporateActionTargets object to a polkadot PalletCorporateActionsTargetIdentities object', () => {
    const fakeResult = 'targetIdentities' as unknown as PalletCorporateActionsTargetIdentities;
    const createTypeMock = context.createType;

    const rawDid = dsMockUtils.createMockIdentityId(did);
    const rawTreatment = dsMockUtils.createMockTargetTreatment();

    when(createTypeMock).calledWith('PolymeshPrimitivesIdentityId', did).mockReturnValue(rawDid);
    when(createTypeMock)
      .calledWith('PalletCorporateActionsTargetTreatment', treatment)
      .mockReturnValue(rawTreatment);
    when(createTypeMock)
      .calledWith('PalletCorporateActionsTargetIdentities', {
        identities: [rawDid],
        treatment: rawTreatment,
      })
      .mockReturnValue(fakeResult);

    const result = targetsToTargetIdentities(value, context);

    expect(result).toEqual(fakeResult);
  });

  it('should throw an error if there are more targets than the max allowed amount', () => {
    expect(() =>
      targetsToTargetIdentities(
        { identities: ['someDid', 'otherDid'], treatment: TargetTreatment.Exclude },
        context
      )
    ).toThrow('Too many target Identities');
  });

  it('should not throw an error if there are less or equal targets than the max allowed amount', () => {
    expect(() => targetsToTargetIdentities(value, context)).not.toThrow();
  });
});

describe('caTaxWithholdingsToMeshTaxWithholdings', () => {
  let context: Mocked<Context>;

  const withholdings = [
    {
      identity: 'someDid',
      percentage: new BigNumber(50),
    },
    {
      identity: 'otherDid',
      percentage: new BigNumber(10),
    },
  ];

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    dsMockUtils.setConstMock('corporateAction', 'maxDidWhts', {
      returnValue: dsMockUtils.createMockU32(new BigNumber(1)),
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if the tax withholding entries are more than the max allowed', () => {
    expect(() => caTaxWithholdingsToMeshTaxWithholdings(withholdings, context)).toThrow();
  });

  it('should convert a set of tax withholding entries to a set of polkadot tax withholding entry', () => {
    const createTypeMock = context.createType;

    const { identity, percentage } = withholdings[0]!;
    const rawIdentityId = dsMockUtils.createMockIdentityId(identity);
    const rawPermill = dsMockUtils.createMockPermill(percentage);
    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityId', identity)
      .mockReturnValue(rawIdentityId);
    when(createTypeMock)
      .calledWith('Permill', percentage.shiftedBy(4).toString())
      .mockReturnValue(rawPermill);

    expect(caTaxWithholdingsToMeshTaxWithholdings([withholdings[0]!], context)).toEqual([
      [rawIdentityId, rawPermill],
    ]);
  });
});

describe('corporateActionIdentifierToCaId', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a CorporateActionIdentifier object to a polkadot PalletCorporateActionsCaId object', () => {
    const context = dsMockUtils.getContextInstance();
    const args = {
      assetId: '12341234-1234-1234-1234-123412341234',
      localId: new BigNumber(1),
    };
    const rawAssetId = dsMockUtils.createMockAssetId(args.assetId);
    const rawLocalId = dsMockUtils.createMockU32(args.localId);
    const fakeResult = 'CAId' as unknown as PalletCorporateActionsCaId;

    when(context.createType)
      .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(args.assetId))
      .mockReturnValue(rawAssetId);
    when(context.createType).calledWith('u32', args.localId.toString()).mockReturnValue(rawLocalId);

    when(context.createType)
      .calledWith('PalletCorporateActionsCaId', {
        assetId: rawAssetId,
        localId: rawLocalId,
      })
      .mockReturnValue(fakeResult);

    const result = corporateActionIdentifierToCaId(
      {
        ...args,
        asset: entityMockUtils.getFungibleAssetInstance({ assetId: args.assetId }),
      },
      context
    );
    expect(result).toEqual(fakeResult);
  });
});

describe('stringToU8aFixed', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a string to a polkadot U8aFixed object', () => {
    const value = 'someValue';
    const fakeResult = 'result' as unknown as U8aFixed;
    const context = dsMockUtils.getContextInstance();

    when(context.createType).calledWith('U8aFixed', value).mockReturnValue(fakeResult);

    const result = stringToU8aFixed(value, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('transactionPermissionsToExtrinsicPermissions', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a TransactionPermissions to a polkadot ExtrinsicPermissions object', () => {
    const value = {
      values: [TxTags.sto.Invest],
      type: PermissionType.Include,
    };
    const context = dsMockUtils.getContextInstance();

    const fakeResult = 'convertedExtrinsicPermissions' as unknown as ExtrinsicPermissions;

    when(context.createType)
      .calledWith('PolymeshPrimitivesSecondaryKeyExtrinsicPermissions', {
        These: new Map([['Sto', { extrinsics: { These: ['invest'] } }]]),
      })
      .mockReturnValue(fakeResult);

    let result = transactionPermissionsToExtrinsicPermissions(value, context);

    expect(result).toEqual(fakeResult);

    when(context.createType)
      .calledWith('PolymeshPrimitivesSecondaryKeyExtrinsicPermissions', 'Whole')
      .mockReturnValue(fakeResult);

    result = transactionPermissionsToExtrinsicPermissions(null, context);

    expect(result).toEqual(fakeResult);
  });

  it('should refuse permissions that exclude transactions, which the chain refuses', () => {
    const context = dsMockUtils.getContextInstance();
    const message =
      'Transaction permissions cannot exclude transactions. List the transactions to allow instead';

    expect(() =>
      transactionPermissionsToExtrinsicPermissions(
        { values: [ModuleName.Sto], type: PermissionType.Exclude },
        context
      )
    ).toThrow(
      expect.objectContaining({
        code: ErrorCode.ValidationError,
        message,
        data: { type: PermissionType.Exclude, exceptions: [] },
      })
    );

    expect(() =>
      transactionPermissionsToExtrinsicPermissions(
        { values: [ModuleName.Sto], type: PermissionType.Include, exceptions: [TxTags.sto.Stop] },
        context
      )
    ).toThrow(
      expect.objectContaining({
        code: ErrorCode.ValidationError,
        message,
        data: { type: PermissionType.Include, exceptions: [TxTags.sto.Stop] },
      })
    );
  });

  it('should allow an empty list of exceptions', () => {
    const context = dsMockUtils.getContextInstance();
    const fakeResult = 'convertedExtrinsicPermissions' as unknown as ExtrinsicPermissions;

    when(context.createType)
      .calledWith('PolymeshPrimitivesSecondaryKeyExtrinsicPermissions', {
        These: new Map([['Sto', { extrinsics: 'Whole' }]]),
      })
      .mockReturnValue(fakeResult);

    const result = transactionPermissionsToExtrinsicPermissions(
      { values: [ModuleName.Sto], type: PermissionType.Include, exceptions: [] },
      context
    );

    expect(result).toEqual(fakeResult);
  });
});

describe('agentGroupToPermissionGroup', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a polkadot PolymeshPrimitivesAgentAgentGroup object to a PermissionGroup entity', () => {
    const assetId = '0x12341234123412341234123412341234';
    const context = dsMockUtils.getContextInstance();

    let agentGroup = dsMockUtils.createMockAgentGroup('Full');
    let result = agentGroupToPermissionGroup(agentGroup, assetId, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetId }),
        type: PermissionGroupType.Full,
      })
    );

    agentGroup = dsMockUtils.createMockAgentGroup('ExceptMeta');

    result = agentGroupToPermissionGroup(agentGroup, assetId, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetId }),
        type: PermissionGroupType.ExceptMeta,
      })
    );

    agentGroup = dsMockUtils.createMockAgentGroup('PolymeshV1CAA');
    result = agentGroupToPermissionGroup(agentGroup, assetId, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetId }),
        type: PermissionGroupType.PolymeshV1Caa,
      })
    );

    agentGroup = dsMockUtils.createMockAgentGroup('PolymeshV1PIA');

    result = agentGroupToPermissionGroup(agentGroup, assetId, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetId }),
        type: PermissionGroupType.PolymeshV1Pia,
      })
    );

    const id = new BigNumber(1);
    const rawAgId = dsMockUtils.createMockU32(id);
    agentGroup = dsMockUtils.createMockAgentGroup({ Custom: rawAgId });

    result = agentGroupToPermissionGroup(agentGroup, assetId, context);
    expect(result).toEqual(
      expect.objectContaining({ asset: expect.objectContaining({ id: assetId }), id })
    );
  });

  describe('identitiesSetToIdentities', () => {
    it('should convert Identities to a BTreeSet<IdentityId>', () => {
      const did = 'someDid';
      const context = dsMockUtils.getContextInstance();
      const mockSet = dsMockUtils.createMockBtreeSet<PolymeshPrimitivesIdentityId>([
        dsMockUtils.createMockIdentityId(did),
      ]);

      const result = identitiesSetToIdentities(mockSet, context);

      expect(result).toEqual([expect.objectContaining({ did })]);
    });
  });

  describe('identitiesSetToIdentities', () => {
    it('should convert BTreeSet<IdentityId>', () => {
      const context = dsMockUtils.getContextInstance();
      const ids = [{ did: 'b' }, { did: 'a' }, { did: 'c' }] as unknown as Identity[];
      ids.forEach(({ did }) =>
        when(context.createType)
          .calledWith('PolymeshPrimitivesIdentityId', did)
          .mockReturnValue(did as unknown as PolymeshPrimitivesIdentityId)
      );

      when(context.createType)
        .calledWith('BTreeSet<PolymeshPrimitivesIdentityId>', ['b', 'a', 'c'])
        .mockReturnValue(['a', 'b', 'c'] as unknown as BTreeSet<PolymeshPrimitivesIdentityId>);

      const result = identitiesToBtreeSet(ids, context);
      expect(result).toEqual(['a', 'b', 'c']);
    });
  });

  describe('addressesToBtreeSet', () => {
    it('should convert BTreeSet<AccountId32>', () => {
      jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
      const context = dsMockUtils.getContextInstance();
      const addresses = ['someAddress', 'someAddress2'];
      addresses.forEach(address =>
        when(context.createType)
          .calledWith('AccountId', address)
          .mockReturnValue(address as unknown as AccountId)
      );

      const mockResult = ['rawAddress', 'rawAddress2'];
      when(context.createType)
        .calledWith('BTreeSet<AccountId32>', ['someAddress', 'someAddress2'])
        .mockReturnValue(mockResult as unknown as BTreeSet<AccountId32>);

      const result = addressesToBtreeSet(addresses, context);
      expect(result).toEqual(mockResult);
    });
  });

  describe('statisticsOpTypeToStatType', () => {
    it('should return a statType', () => {
      const operationType = 'MaxInvestorCount' as unknown as PolymeshPrimitivesStatisticsStatOpType;
      const context = dsMockUtils.getContextInstance();
      when(context.createType)
        .calledWith('PolymeshPrimitivesStatisticsStatType', {
          operationType,
        })
        .mockReturnValue('statType' as unknown as PolymeshPrimitivesStatisticsStatType);

      const result = statisticsOpTypeToStatType({ operationType }, context);

      expect(result).toEqual('statType');
    });
  });

  describe('transferRestrictionTypeToStatOpType', () => {
    it('should return the appropriate StatType for the TransferRestriction', () => {
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.Count)
        .mockReturnValue('countType' as unknown as PolymeshPrimitivesStatisticsStatOpType);

      when(context.createType)
        .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.Balance)
        .mockReturnValue('percentType' as unknown as PolymeshPrimitivesStatisticsStatOpType);

      let result = transferRestrictionTypeToStatOpType(TransferRestrictionType.Count, context);
      expect(result).toEqual('countType');

      result = transferRestrictionTypeToStatOpType(TransferRestrictionType.ClaimCount, context);
      expect(result).toEqual('countType');

      result = transferRestrictionTypeToStatOpType(TransferRestrictionType.Percentage, context);
      expect(result).toEqual('percentType');

      result = transferRestrictionTypeToStatOpType(
        TransferRestrictionType.ClaimPercentage,
        context
      );
      expect(result).toEqual('percentType');
    });
  });

  describe('statUpdate', () => {
    it('should return a statUpdate', () => {
      const key2 = 'key2' as unknown as PolymeshPrimitivesStatisticsStat2ndKey;
      const value = createMockU128(new BigNumber(3));
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesStatisticsStatUpdate', { key2, value })
        .mockReturnValue('statUpdate' as unknown as PolymeshPrimitivesStatisticsStatUpdate);

      const result = keyAndValueToStatUpdate(key2, value, context);

      expect(result).toEqual('statUpdate');
    });
  });

  describe('meshStatToStat', () => {
    beforeAll(() => {
      dsMockUtils.initMocks();
    });

    afterEach(() => {
      dsMockUtils.reset();
    });

    afterAll(() => {
      dsMockUtils.cleanup();
    });

    it('should return Count', () => {
      const rawStat = {
        operationType: { type: 'Count' },
        claimIssuer: createMockOption(),
      } as unknown as PolymeshPrimitivesStatisticsStatType;

      const result = meshStatToStatType(rawStat);

      expect(result).toEqual(StatType.Count);
    });

    it('should return Balance', () => {
      const rawStat = {
        operationType: { type: 'Balance' },
        claimIssuer: createMockOption(),
      } as unknown as PolymeshPrimitivesStatisticsStatType;

      const result = meshStatToStatType(rawStat);

      expect(result).toEqual(StatType.Balance);
    });

    it('should return ScopedCount', () => {
      const rawStat = {
        operationType: { type: 'Count' },
        claimIssuer: createMockOption(dsMockUtils.createMockIdentityId()),
      } as unknown as PolymeshPrimitivesStatisticsStatType;

      const result = meshStatToStatType(rawStat);

      expect(result).toEqual(StatType.ScopedCount);
    });

    it('should return ScopedBalance', () => {
      const rawStat = {
        operationType: { type: 'Balance' },
        claimIssuer: createMockOption(dsMockUtils.createMockIdentityId()),
      } as unknown as PolymeshPrimitivesStatisticsStatType;

      const result = meshStatToStatType(rawStat);

      expect(result).toEqual(StatType.ScopedBalance);
    });
  });

  describe('createStat2ndKey', () => {
    beforeAll(() => {
      dsMockUtils.initMocks();
    });

    afterEach(() => {
      dsMockUtils.reset();
    });

    afterAll(() => {
      dsMockUtils.cleanup();
    });

    it('should return a NoClaimStat 2nd key', () => {
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', 'NoClaimStat')
        .mockReturnValue('2ndKey' as unknown as PolymeshPrimitivesStatisticsStat2ndKey);

      const result = createStat2ndKey('NoClaimStat', context);

      expect(result).toEqual('2ndKey');
    });

    it('should return a scoped second key', () => {
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
          claim: { [ClaimType.Jurisdiction]: CountryCode.Ca },
        })
        .mockReturnValue('Scoped2ndKey' as unknown as PolymeshPrimitivesStatisticsStat2ndKey);

      const result = createStat2ndKey(ClaimType.Jurisdiction, context, CountryCode.Ca);

      expect(result).toEqual('Scoped2ndKey');
    });
  });
});

describe('statUpdatesToBtreeStatUpdate', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert stat updates to a sorted BTreeSet', () => {
    const context = dsMockUtils.getContextInstance();
    const key2 = dsMockUtils.createMock2ndKey();
    const stat1 = dsMockUtils.createMockStatUpdate({
      key2,
      value: dsMockUtils.createMockOption(dsMockUtils.createMockU128(new BigNumber(1))),
    });
    const stat2 = dsMockUtils.createMockStatUpdate({
      key2,
      value: dsMockUtils.createMockOption(dsMockUtils.createMockU128(new BigNumber(2))),
    });

    const input = [stat1, stat2];
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', input)
      .mockReturnValue([
        stat1,
        stat2,
      ] as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>);

    const result = statUpdatesToBtreeStatUpdate(input, context);
    expect(result).toEqual([stat1, stat2]);
  });
});

describe('complianceConditionsToBtreeSet', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert transfer conditions to a sorted BTreeSet', () => {
    const context = dsMockUtils.getContextInstance();
    const condition1 = dsMockUtils.createMockTransferCondition();
    const condition2 = dsMockUtils.createMockTransferCondition();

    const input = [condition2, condition1];
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition>', input)
      .mockReturnValue([
        condition1,
        condition2,
      ] as unknown as BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition>);

    const result = complianceConditionsToBtreeSet(input, context);
    expect(result).toEqual([condition1, condition2]);
  });
});

describe('statisticStatTypesToBtreeStatType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert an array of PolymeshPrimitivesStatisticsStatType to a BTreeSet', () => {
    const context = dsMockUtils.getContextInstance();
    const stat = dsMockUtils.createMockStatisticsStatType();

    const btreeSet = dsMockUtils.createMockBtreeSet([stat]);

    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatType>', [stat])
      .mockReturnValue(btreeSet);

    const result = statisticStatTypesToBtreeStatType([stat], context);

    expect(result).toEqual(btreeSet);
  });
});

describe('transferConditionsToBtreeTransferConditions', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert an array of PolymeshPrimitivesStatisticsStatType to a BTreeSet', () => {
    const context = dsMockUtils.getContextInstance();
    const condition = dsMockUtils.createMockTransferCondition();

    const btreeSet = dsMockUtils.createMockBtreeSet([condition]);

    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesTransferComplianceTransferCondition>', [condition])
      .mockReturnValue(btreeSet);

    const result = transferConditionsToBtreeTransferConditions([condition], context);

    expect(result).toEqual(btreeSet);
  });
});

describe('meshClaimToInputStatClaim', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a meshClaimStat to StatClaimUserInput', () => {
    let args = dsMockUtils.createMockStatisticsStatClaim({
      Accredited: dsMockUtils.createMockBool(true),
    });
    let result = meshClaimToInputStatClaim(args);
    expect(result).toEqual({
      accredited: true,
      type: ClaimType.Accredited,
    });

    args = dsMockUtils.createMockStatisticsStatClaim({
      Affiliate: dsMockUtils.createMockBool(true),
    });
    result = meshClaimToInputStatClaim(args);
    expect(result).toEqual({
      affiliate: true,
      type: ClaimType.Affiliate,
    });

    args = dsMockUtils.createMockStatisticsStatClaim({
      Jurisdiction: dsMockUtils.createMockOption(),
    });
    result = meshClaimToInputStatClaim(args);
    expect(result).toEqual({
      countryCode: undefined,
      type: ClaimType.Jurisdiction,
    });

    args = dsMockUtils.createMockStatisticsStatClaim({
      Jurisdiction: dsMockUtils.createMockOption(dsMockUtils.createMockCountryCode(CountryCode.Ca)),
    });
    result = meshClaimToInputStatClaim(args);
    expect(result).toEqual({
      countryCode: CountryCode.Ca,
      type: ClaimType.Jurisdiction,
    });
  });
});

describe('claimCountToClaimCountRestrictionValue', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const did = 'someDid';

  it('should return a ClaimRestrictionValue', () => {
    const context = dsMockUtils.getContextInstance();
    const min = new BigNumber(10);
    const max = new BigNumber(20);
    const rawMin = dsMockUtils.createMockU64(min);
    const rawMax = dsMockUtils.createMockU64(max);
    const maxOption = dsMockUtils.createMockOption(rawMax);
    const issuer = entityMockUtils.getIdentityInstance({ did });
    const rawIssuerId = dsMockUtils.createMockIdentityId(did);
    const rawClaim = dsMockUtils.createMockStatisticsStatClaim({
      Accredited: dsMockUtils.createMockBool(true),
    });
    let result = claimCountToClaimCountRestrictionValue(
      [rawClaim, rawIssuerId, rawMin, maxOption] as unknown as ITuple<
        [PolymeshPrimitivesStatisticsStatClaim, PolymeshPrimitivesIdentityId, u64, Option<u64>]
      >,
      context
    );
    expect(JSON.stringify(result)).toEqual(
      JSON.stringify({
        claim: {
          type: ClaimType.Accredited,
          accredited: true,
        },
        issuer,
        min,
        max,
      })
    );

    result = claimCountToClaimCountRestrictionValue(
      [rawClaim, rawIssuerId, rawMin, dsMockUtils.createMockOption()] as unknown as ITuple<
        [PolymeshPrimitivesStatisticsStatClaim, PolymeshPrimitivesIdentityId, u64, Option<u64>]
      >,
      context
    );
    expect(JSON.stringify(result)).toEqual(
      JSON.stringify({
        claim: {
          type: ClaimType.Accredited,
          accredited: true,
        },
        issuer,
        min,
        max: undefined,
      })
    );
  });
});

describe('statsClaimToStatClaimUserType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a stats claim to a Claim', () => {
    const accreditedClaim = dsMockUtils.createMockStatisticsStatClaim({
      Accredited: dsMockUtils.createMockBool(true),
    });
    let result = statsClaimToStatClaimInputType(accreditedClaim);
    expect(result).toEqual({ type: ClaimType.Accredited });

    const affiliateClaim = dsMockUtils.createMockStatisticsStatClaim({
      Affiliate: dsMockUtils.createMockBool(false),
    });
    result = statsClaimToStatClaimInputType(affiliateClaim);
    expect(result).toEqual({ type: ClaimType.Affiliate });

    const jurisdictionClaim = dsMockUtils.createMockStatisticsStatClaim({
      Jurisdiction: dsMockUtils.createMockOption(dsMockUtils.createMockCountryCode(CountryCode.Ca)),
    });
    result = statsClaimToStatClaimInputType(jurisdictionClaim);
    expect(result).toEqual({ type: ClaimType.Jurisdiction });
  });
});

describe('claimCountStatInputToStatUpdates', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return stat update values', () => {
    const context = dsMockUtils.getContextInstance();
    const yes = new BigNumber(12);
    const no = new BigNumber(14);
    const canadaCount = new BigNumber(7);
    const usCount = new BigNumber(10);
    const rawYes = dsMockUtils.createMockU64(yes);
    const rawNo = dsMockUtils.createMockU64(no);
    const rawCanadaCount = dsMockUtils.createMockU64(canadaCount);
    const rawUsCount = dsMockUtils.createMockU64(usCount);
    const rawYesKey = dsMockUtils.createMock2ndKey();
    const rawNoKey = dsMockUtils.createMock2ndKey();
    const rawCountryKey = dsMockUtils.createMockCountryCode(CountryCode.Ca);
    const fakeYesUpdate = 'fakeYes';
    const fakeNoUpdate = 'fakeNo';
    const fakeJurisdictionUpdate = 'fakeJurisdiction';
    const issuer = entityMockUtils.getIdentityInstance();

    when(context.createType).calledWith('u128', yes.toString()).mockReturnValue(rawYes);
    when(context.createType).calledWith('u128', no.toString()).mockReturnValue(rawNo);
    when(context.createType)
      .calledWith('u128', canadaCount.toString())
      .mockReturnValue(rawCanadaCount);
    when(context.createType).calledWith('u128', usCount.toString()).mockReturnValue(rawUsCount);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { [ClaimType.Affiliate]: true },
      })
      .mockReturnValue(rawYesKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { [ClaimType.Affiliate]: false },
      })
      .mockReturnValue(rawNoKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { [ClaimType.Accredited]: true },
      })
      .mockReturnValue(rawYesKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { [ClaimType.Accredited]: false },
      })
      .mockReturnValue(rawNoKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { [ClaimType.Jurisdiction]: CountryCode.Ca },
      })
      .mockReturnValue(rawCountryKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { [ClaimType.Jurisdiction]: CountryCode.Us },
      })
      .mockReturnValue(rawCountryKey as unknown as PolymeshPrimitivesStatisticsStat2ndKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', { key2: rawYesKey, value: rawYes })
      .mockReturnValue(fakeYesUpdate as unknown as PolymeshPrimitivesStatisticsStatUpdate);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', { key2: rawNoKey, value: rawNo })
      .mockReturnValue(fakeNoUpdate as unknown as PolymeshPrimitivesStatisticsStatUpdate);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', {
        key2: rawCountryKey,
        value: rawCanadaCount,
      })
      .mockReturnValue(fakeJurisdictionUpdate as unknown as PolymeshPrimitivesStatisticsStatUpdate);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', {
        key2: rawCountryKey,
        value: rawUsCount,
      })
      .mockReturnValue(fakeJurisdictionUpdate as unknown as PolymeshPrimitivesStatisticsStatUpdate);
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [fakeYesUpdate, fakeNoUpdate])
      .mockReturnValue(
        'yesNoBtreeSet' as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>
      );
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [
        fakeJurisdictionUpdate,
        fakeJurisdictionUpdate,
      ])
      .mockReturnValue(
        'jurisdictionBtreeSet' as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>
      );

    let result = claimCountStatInputToStatUpdates(
      {
        issuer,
        claimType: ClaimType.Affiliate,
        value: { affiliate: yes, nonAffiliate: no },
      },
      context
    );
    expect(result).toEqual('yesNoBtreeSet');

    result = claimCountStatInputToStatUpdates(
      {
        issuer,
        claimType: ClaimType.Accredited,
        value: { accredited: yes, nonAccredited: no },
      },
      context
    );
    expect(result).toEqual('yesNoBtreeSet');

    const countryValue = [
      {
        countryCode: CountryCode.Ca,
        count: canadaCount,
      },
      {
        countryCode: CountryCode.Us,
        count: usCount,
      },
    ];
    result = claimCountStatInputToStatUpdates(
      {
        issuer,
        claimType: ClaimType.Jurisdiction,
        value: countryValue,
      },
      context
    );
    expect(result).toEqual('jurisdictionBtreeSet');
  });

  it('should return empty BTreeSet when value is undefined', () => {
    const context = dsMockUtils.getContextInstance();
    const issuer = entityMockUtils.getIdentityInstance();

    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [])
      .mockReturnValue(
        'emptyResult' as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>
      );

    const result = claimCountStatInputToStatUpdates(
      {
        issuer,
        claimType: ClaimType.Accredited,
      },
      context
    );
    expect(result).toEqual('emptyResult');
  });
});

describe('countStatInputToStatUpdates', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert input parameters into an StatUpdate', () => {
    const context = dsMockUtils.getContextInstance();
    const count = new BigNumber(3);
    const rawCount = dsMockUtils.createMockU128(count);

    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', 'NoClaimStat')
      .mockReturnValue('2ndKey' as unknown as PolymeshPrimitivesStatisticsStat2ndKey);
    when(context.createType).calledWith('u128', count.toString()).mockReturnValue(rawCount);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', { key2: '2ndKey', value: rawCount })
      .mockReturnValue('statUpdate' as unknown as PolymeshPrimitivesStatisticsStatUpdate);
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', ['statUpdate'])
      .mockReturnValue('fakeResult' as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>);

    const result = countStatInputToStatUpdates({ count }, context);
    expect(result).toEqual('fakeResult');
  });

  it('should return empty BTreeSet when count is undefined', () => {
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [])
      .mockReturnValue(
        'emptyResult' as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>
      );

    const result = countStatInputToStatUpdates({}, context);
    expect(result).toEqual('emptyResult');
  });
});

describe('balanceStatInputToStatUpdates', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert balance input into a StatUpdate', () => {
    const context = dsMockUtils.getContextInstance();
    const balance = new BigNumber(1000);
    const shiftedBalance = balance.shiftedBy(6);

    const mockBalance = dsMockUtils.createMockBalance(shiftedBalance);
    const mockU128 = dsMockUtils.createMockU128(shiftedBalance);
    const mock2ndKey = dsMockUtils.createMock2ndKey();
    const mockStatUpdate = dsMockUtils.createMockStatUpdate({
      key2: mock2ndKey,
      value: dsMockUtils.createMockOption(mockU128),
    });
    const mockBtreeSet = dsMockUtils.createMockBtreeSet([mockStatUpdate]);

    when(context.createType)
      .calledWith('Balance', shiftedBalance.toString())
      .mockReturnValue(mockBalance);
    when(context.createType).calledWith('u128', mockBalance.toString()).mockReturnValue(mockU128);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', 'NoClaimStat')
      .mockReturnValue(mock2ndKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', {
        key2: mock2ndKey,
        value: mockU128,
      })
      .mockReturnValue(mockStatUpdate);
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [mockStatUpdate])
      .mockReturnValue(mockBtreeSet);

    const result = balanceStatInputToStatUpdates({ balance }, context);

    expect(result).toBe(mockBtreeSet);
    expect(result.size).toBe(1);
    const statUpdate = [...result][0]!;
    expect(statUpdate.value.unwrap().toString()).toBe(shiftedBalance.toString());
  });

  it('should return empty BTreeSet when balance is undefined', () => {
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [])
      .mockReturnValue(
        'emptyResult' as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>
      );

    const result = balanceStatInputToStatUpdates({}, context);
    expect(result).toEqual('emptyResult');
  });
});

describe('claimBalanceStatInputToStatUpdates', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert Accredited claim balance input into StatUpdates', () => {
    const context = dsMockUtils.getContextInstance();
    const issuer = entityMockUtils.getIdentityInstance();
    const accredited = new BigNumber(100);
    const nonAccredited = new BigNumber(200);
    const shiftedAccredited = accredited.shiftedBy(6);
    const shiftedNonAccredited = nonAccredited.shiftedBy(6);

    const mockAccreditedBalance = dsMockUtils.createMockBalance(shiftedAccredited);
    const mockNonAccreditedBalance = dsMockUtils.createMockBalance(shiftedNonAccredited);
    const mockAccreditedU128 = dsMockUtils.createMockU128(shiftedAccredited);
    const mockNonAccreditedU128 = dsMockUtils.createMockU128(shiftedNonAccredited);
    const mockYes2ndKey = dsMockUtils.createMock2ndKey();
    const mockNo2ndKey = dsMockUtils.createMock2ndKey();
    const mockYesUpdate = dsMockUtils.createMockStatUpdate({
      key2: mockYes2ndKey,
      value: dsMockUtils.createMockOption(mockAccreditedU128),
    });
    const mockNoUpdate = dsMockUtils.createMockStatUpdate({
      key2: mockNo2ndKey,
      value: dsMockUtils.createMockOption(mockNonAccreditedU128),
    });
    const mockBtreeSet = dsMockUtils.createMockBtreeSet([mockYesUpdate, mockNoUpdate]);

    when(context.createType)
      .calledWith('Balance', shiftedAccredited.toString())
      .mockReturnValue(mockAccreditedBalance);
    when(context.createType)
      .calledWith('Balance', shiftedNonAccredited.toString())
      .mockReturnValue(mockNonAccreditedBalance);
    when(context.createType)
      .calledWith('u128', mockAccreditedBalance.toString())
      .mockReturnValue(mockAccreditedU128);
    when(context.createType)
      .calledWith('u128', mockNonAccreditedBalance.toString())
      .mockReturnValue(mockNonAccreditedU128);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { Accredited: true },
      })
      .mockReturnValue(mockYes2ndKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { Accredited: false },
      })
      .mockReturnValue(mockNo2ndKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', expect.objectContaining({}))
      .mockReturnValueOnce(mockYesUpdate)
      .mockReturnValueOnce(mockNoUpdate);
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [mockYesUpdate, mockNoUpdate])
      .mockReturnValue(mockBtreeSet);

    const result = claimBalanceStatInputToStatUpdates(
      {
        issuer,
        claimType: ClaimType.Accredited,
        value: { accredited, nonAccredited },
      },
      context
    );

    expect(result).toBe(mockBtreeSet);
    expect(result.size).toBe(2);
    const updates = [...result];
    const values = updates.map(update => update.value.unwrap().toString());
    expect(values).toContain(shiftedAccredited.toString());
    expect(values).toContain(shiftedNonAccredited.toString());
  });

  it('should convert Affiliate claim balance input into StatUpdates', () => {
    const context = dsMockUtils.getContextInstance();
    const issuer = entityMockUtils.getIdentityInstance();
    const affiliate = new BigNumber(50);
    const nonAffiliate = new BigNumber(150);
    const shiftedAffiliate = affiliate.shiftedBy(6);
    const shiftedNonAffiliate = nonAffiliate.shiftedBy(6);

    const mockAffiliateBalance = dsMockUtils.createMockBalance(shiftedAffiliate);
    const mockNonAffiliateBalance = dsMockUtils.createMockBalance(shiftedNonAffiliate);
    const mockAffiliateU128 = dsMockUtils.createMockU128(shiftedAffiliate);
    const mockNonAffiliateU128 = dsMockUtils.createMockU128(shiftedNonAffiliate);
    const mockYes2ndKey = dsMockUtils.createMock2ndKey();
    const mockNo2ndKey = dsMockUtils.createMock2ndKey();
    const mockYesUpdate = dsMockUtils.createMockStatUpdate({
      key2: mockYes2ndKey,
      value: dsMockUtils.createMockOption(mockAffiliateU128),
    });
    const mockNoUpdate = dsMockUtils.createMockStatUpdate({
      key2: mockNo2ndKey,
      value: dsMockUtils.createMockOption(mockNonAffiliateU128),
    });
    const mockBtreeSet = dsMockUtils.createMockBtreeSet([mockYesUpdate, mockNoUpdate]);

    when(context.createType)
      .calledWith('Balance', shiftedAffiliate.toString())
      .mockReturnValue(mockAffiliateBalance);
    when(context.createType)
      .calledWith('Balance', shiftedNonAffiliate.toString())
      .mockReturnValue(mockNonAffiliateBalance);
    when(context.createType)
      .calledWith('u128', mockAffiliateBalance.toString())
      .mockReturnValue(mockAffiliateU128);
    when(context.createType)
      .calledWith('u128', mockNonAffiliateBalance.toString())
      .mockReturnValue(mockNonAffiliateU128);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { Affiliate: true },
      })
      .mockReturnValue(mockYes2ndKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { Affiliate: false },
      })
      .mockReturnValue(mockNo2ndKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', expect.objectContaining({}))
      .mockReturnValueOnce(mockYesUpdate)
      .mockReturnValueOnce(mockNoUpdate);
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [mockYesUpdate, mockNoUpdate])
      .mockReturnValue(mockBtreeSet);

    const result = claimBalanceStatInputToStatUpdates(
      {
        issuer,
        claimType: ClaimType.Affiliate,
        value: { affiliate, nonAffiliate },
      },
      context
    );

    expect(result).toBe(mockBtreeSet);
    expect(result.size).toBe(2);
    const updates = [...result];
    const values = updates.map(update => update.value.unwrap().toString());
    expect(values).toContain(shiftedAffiliate.toString());
    expect(values).toContain(shiftedNonAffiliate.toString());
  });

  it('should convert Jurisdiction claim balance input into StatUpdates', () => {
    const context = dsMockUtils.getContextInstance();
    const issuer = entityMockUtils.getIdentityInstance();
    const usBalance = new BigNumber(300);
    const caBalance = new BigNumber(400);
    const shiftedUsBalance = usBalance.shiftedBy(6);
    const shiftedCaBalance = caBalance.shiftedBy(6);

    const mockUsBalance = dsMockUtils.createMockBalance(shiftedUsBalance);
    const mockCaBalance = dsMockUtils.createMockBalance(shiftedCaBalance);
    const mockUsU128 = dsMockUtils.createMockU128(shiftedUsBalance);
    const mockCaU128 = dsMockUtils.createMockU128(shiftedCaBalance);
    const mockUs2ndKey = dsMockUtils.createMock2ndKey();
    const mockCa2ndKey = dsMockUtils.createMock2ndKey();
    const mockUsUpdate = dsMockUtils.createMockStatUpdate({
      key2: mockUs2ndKey,
      value: dsMockUtils.createMockOption(mockUsU128),
    });
    const mockCaUpdate = dsMockUtils.createMockStatUpdate({
      key2: mockCa2ndKey,
      value: dsMockUtils.createMockOption(mockCaU128),
    });
    const mockBtreeSet = dsMockUtils.createMockBtreeSet([mockUsUpdate, mockCaUpdate]);

    when(context.createType)
      .calledWith('Balance', shiftedUsBalance.toString())
      .mockReturnValue(mockUsBalance);
    when(context.createType)
      .calledWith('Balance', shiftedCaBalance.toString())
      .mockReturnValue(mockCaBalance);
    when(context.createType)
      .calledWith('u128', mockUsBalance.toString())
      .mockReturnValue(mockUsU128);
    when(context.createType)
      .calledWith('u128', mockCaBalance.toString())
      .mockReturnValue(mockCaU128);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { Jurisdiction: CountryCode.Us },
      })
      .mockReturnValue(mockUs2ndKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { Jurisdiction: CountryCode.Ca },
      })
      .mockReturnValue(mockCa2ndKey);
    when(context.createType)
      .calledWith('PolymeshPrimitivesStatisticsStatUpdate', expect.objectContaining({}))
      .mockReturnValueOnce(mockUsUpdate)
      .mockReturnValueOnce(mockCaUpdate);
    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [mockUsUpdate, mockCaUpdate])
      .mockReturnValue(mockBtreeSet);

    const result = claimBalanceStatInputToStatUpdates(
      {
        issuer,
        claimType: ClaimType.Jurisdiction,
        value: [
          { countryCode: CountryCode.Us, balance: usBalance },
          { countryCode: CountryCode.Ca, balance: caBalance },
        ],
      },
      context
    );

    expect(result).toBe(mockBtreeSet);
    expect(result.size).toBe(2);
    const updates = [...result];
    const values = updates.map(update => update.value.unwrap().toString());
    expect(values).toContain(shiftedUsBalance.toString());
    expect(values).toContain(shiftedCaBalance.toString());
  });

  it('should return empty BTreeSet when value is undefined', () => {
    const context = dsMockUtils.getContextInstance();
    const issuer = entityMockUtils.getIdentityInstance();

    when(context.createType)
      .calledWith('BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>', [])
      .mockReturnValue(
        'emptyResult' as unknown as BTreeSet<PolymeshPrimitivesStatisticsStatUpdate>
      );

    const result = claimBalanceStatInputToStatUpdates(
      {
        issuer,
        claimType: ClaimType.Accredited,
      },
      context
    );
    expect(result).toEqual('emptyResult');
  });
});

describe('sortStatsByClaimType', () => {
  it('should sort by claim type', () => {
    const issuer = dsMockUtils.createMockIdentityId('did');
    type ClaimTypeTuple = [PolymeshPrimitivesIdentityClaimClaimType, PolymeshPrimitivesIdentityId];
    const accreditedIssuer: ClaimTypeTuple = [
      dsMockUtils.createMockClaimType(ClaimType.Accredited),
      issuer,
    ];
    const affiliateIssuer: ClaimTypeTuple = [
      dsMockUtils.createMockClaimType(ClaimType.Affiliate),
      issuer,
    ];
    const jurisdictionIssuer: ClaimTypeTuple = [
      dsMockUtils.createMockClaimType(ClaimType.Jurisdiction),
      issuer,
    ];
    const nonStatIssuer: ClaimTypeTuple = [
      dsMockUtils.createMockClaimType(ClaimType.Blocked),
      issuer,
    ];
    const operationType = dsMockUtils.createMockStatisticsOpType(StatType.Count);
    const accreditedStat = dsMockUtils.createMockStatisticsStatType({
      operationType,
      claimIssuer: dsMockUtils.createMockOption(accreditedIssuer),
    });

    const affiliateStat = dsMockUtils.createMockStatisticsStatType({
      operationType,
      claimIssuer: dsMockUtils.createMockOption(affiliateIssuer),
    });

    const jurisdictionStat = dsMockUtils.createMockStatisticsStatType({
      operationType,
      claimIssuer: dsMockUtils.createMockOption(jurisdictionIssuer),
    });

    const nonStat = dsMockUtils.createMockStatisticsStatType({
      operationType,
      claimIssuer: dsMockUtils.createMockOption(nonStatIssuer),
    });

    const countStat = dsMockUtils.createMockStatisticsStatType({
      operationType,
      claimIssuer: dsMockUtils.createMockOption(),
    });

    let result = sortStatsByClaimType([jurisdictionStat, accreditedStat, affiliateStat, countStat]);

    expect(result).toEqual([accreditedStat, affiliateStat, jurisdictionStat, countStat]);

    result = sortStatsByClaimType([
      nonStat,
      jurisdictionStat,
      nonStat,
      countStat,
      nonStat,
      jurisdictionStat,
      countStat,
      affiliateStat,
      countStat,
    ]);

    expect(result).toEqual([
      affiliateStat,
      jurisdictionStat,
      jurisdictionStat,
      nonStat,
      nonStat,
      nonStat,
      countStat,
      countStat,
      countStat,
    ]);
  });
});

describe('sortTransferRestrictionByClaimValue', () => {
  it('should sort conditions', () => {
    const countRestriction = dsMockUtils.createMockTransferCondition({
      MaxInvestorCount: dsMockUtils.createMockU64(new BigNumber(10)),
    });
    const percentRestriction = dsMockUtils.createMockTransferCondition({
      MaxInvestorOwnership: dsMockUtils.createMockU64(new BigNumber(10)),
    });
    const accreditedRestriction = dsMockUtils.createMockTransferCondition({
      ClaimCount: [
        dsMockUtils.createMockStatisticsStatClaim({ Accredited: dsMockUtils.createMockBool(true) }),
        dsMockUtils.createMockIdentityId(),
        dsMockUtils.createMockU64(new BigNumber(10)),
        dsMockUtils.createMockOption(),
      ],
    });
    const affiliatedRestriction = dsMockUtils.createMockTransferCondition({
      ClaimCount: [
        dsMockUtils.createMockStatisticsStatClaim({ Affiliate: dsMockUtils.createMockBool(true) }),
        dsMockUtils.createMockIdentityId(),
        dsMockUtils.createMockU64(new BigNumber(10)),
        dsMockUtils.createMockOption(),
      ],
    });
    const canadaRestriction = dsMockUtils.createMockTransferCondition({
      ClaimCount: [
        dsMockUtils.createMockStatisticsStatClaim({
          Jurisdiction: dsMockUtils.createMockOption(
            dsMockUtils.createMockCountryCode(CountryCode.Ca)
          ),
        }),
        dsMockUtils.createMockIdentityId(),
        dsMockUtils.createMockU64(new BigNumber(10)),
        dsMockUtils.createMockOption(),
      ],
    });
    const usRestriction = dsMockUtils.createMockTransferCondition({
      ClaimCount: [
        dsMockUtils.createMockStatisticsStatClaim({
          Jurisdiction: dsMockUtils.createMockOption(
            dsMockUtils.createMockCountryCode(CountryCode.Us)
          ),
        }),
        dsMockUtils.createMockIdentityId(),
        dsMockUtils.createMockU64(new BigNumber(10)),
        dsMockUtils.createMockOption(),
      ],
    });
    const jurisdictionRestriction = dsMockUtils.createMockTransferCondition({
      ClaimOwnership: [
        dsMockUtils.createMockStatisticsStatClaim({
          Jurisdiction: dsMockUtils.createMockOption(),
        }),
        dsMockUtils.createMockIdentityId(),
        dsMockUtils.createMockPermill(new BigNumber(10)),
        dsMockUtils.createMockPermill(new BigNumber(20)),
      ],
    });
    const ownershipAffiliateRestriction = dsMockUtils.createMockTransferCondition({
      ClaimOwnership: [
        dsMockUtils.createMockStatisticsStatClaim({
          Affiliate: dsMockUtils.createMockBool(true),
        }),
        dsMockUtils.createMockIdentityId(),
        dsMockUtils.createMockPermill(new BigNumber(10)),
        dsMockUtils.createMockPermill(new BigNumber(20)),
      ],
    });

    let result = sortTransferRestrictionByClaimValue([
      countRestriction,
      percentRestriction,
      accreditedRestriction,
      affiliatedRestriction,
      ownershipAffiliateRestriction,
      canadaRestriction,
      usRestriction,
      jurisdictionRestriction,
    ]);
    expect(result).toEqual([
      jurisdictionRestriction,
      canadaRestriction,
      usRestriction,
      countRestriction,
      percentRestriction,
      accreditedRestriction,
      affiliatedRestriction,
      ownershipAffiliateRestriction,
    ]);

    result = sortTransferRestrictionByClaimValue([
      canadaRestriction,
      jurisdictionRestriction,
      accreditedRestriction,
      affiliatedRestriction,
      usRestriction,
      jurisdictionRestriction,
      canadaRestriction,
    ]);
    expect(result).toEqual([
      jurisdictionRestriction,
      jurisdictionRestriction,
      canadaRestriction,
      canadaRestriction,
      usRestriction,
      accreditedRestriction,
      affiliatedRestriction,
    ]);
  });
});

describe('inputStatTypeToMeshStatType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert InputStatType to PolymeshPrimitivesStatisticsStatType', () => {
    const mockContext = dsMockUtils.getContextInstance();
    const createTypeMock = mockContext.createType;
    const fakeOp = 'fakeOp' as unknown as PolymeshPrimitivesStatisticsStatOpType;
    const fakeIssuer = 'fakeIssuer' as unknown as PolymeshPrimitivesIdentityId;
    const fakeClaimType = 'fakeClaimType' as unknown as PolymeshPrimitivesIdentityClaimClaimType;
    const fakeStatistic = 'fakeStatistic' as unknown as PolymeshPrimitivesStatisticsStatType;
    const did = 'did';

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.Count)
      .mockReturnValue(fakeOp);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.Balance)
      .mockReturnValue(fakeOp);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: fakeOp,
        claimIssuer: undefined,
      })
      .mockReturnValue(fakeStatistic);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityClaimClaimType', ClaimType.Accredited)
      .mockReturnValue(fakeClaimType);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityId', did)
      .mockReturnValue(fakeIssuer);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: fakeOp,
        claimIssuer: [fakeClaimType, fakeIssuer],
      })
      .mockReturnValue(fakeStatistic);

    const unscopedInput = { type: StatType.Count } as const;
    let result = inputStatTypeToMeshStatType(unscopedInput, mockContext);
    expect(result).toEqual(fakeStatistic);

    const scopedInput = {
      type: StatType.ScopedBalance,
      claimIssuer: {
        issuer: entityMockUtils.getIdentityInstance({ did }),
        claimType: ClaimType.Accredited,
      },
    } as const;
    result = inputStatTypeToMeshStatType(scopedInput, mockContext);
    expect(result).toEqual(fakeStatistic);
  });
});

describe('statParamsToMeshStatType', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert Count stat params to mesh stat type', () => {
    const fakeStatType = 'fakeStatType' as unknown as PolymeshPrimitivesStatisticsStatType;
    const fakeOp = 'fakeOp' as unknown as PolymeshPrimitivesStatisticsStatOpType;
    const createTypeMock = mockContext.createType;

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.Count)
      .mockReturnValue(fakeOp);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: fakeOp,
        claimIssuer: undefined,
      })
      .mockReturnValue(fakeStatType);

    const countParams: AddCountStatParams = {
      type: StatType.Count,
      count: new BigNumber(10),
    };

    const result = statParamsToMeshStatType(countParams, mockContext);

    expect(result).toBe(fakeStatType);
  });

  it('should convert Balance stat params to mesh stat type', () => {
    const fakeStatType = 'fakeStatType' as unknown as PolymeshPrimitivesStatisticsStatType;
    const fakeOp = 'fakeOp' as unknown as PolymeshPrimitivesStatisticsStatOpType;
    const createTypeMock = mockContext.createType;

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.Balance)
      .mockReturnValue(fakeOp);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: fakeOp,
        claimIssuer: undefined,
      })
      .mockReturnValue(fakeStatType);

    const balanceParams: AddBalanceStatParams = {
      type: StatType.Balance,
      balance: new BigNumber(1000),
    };

    const result = statParamsToMeshStatType(balanceParams, mockContext);

    expect(result).toBe(fakeStatType);
  });

  it('should convert ScopedCount stat params to mesh stat type', () => {
    const fakeStatType = 'fakeStatType' as unknown as PolymeshPrimitivesStatisticsStatType;
    const fakeOp = 'fakeOp' as unknown as PolymeshPrimitivesStatisticsStatOpType;
    const fakeIssuer = 'fakeIssuer' as unknown as PolymeshPrimitivesIdentityId;
    const fakeClaimType = 'fakeClaimType' as unknown as PolymeshPrimitivesIdentityClaimClaimType;
    const createTypeMock = mockContext.createType;
    const did = 'someDid';
    const issuer = entityMockUtils.getIdentityInstance({ did });

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.ScopedCount)
      .mockReturnValue(fakeOp);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityClaimClaimType', ClaimType.Accredited)
      .mockReturnValue(fakeClaimType);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityId', did)
      .mockReturnValue(fakeIssuer);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: fakeOp,
        claimIssuer: [fakeClaimType, fakeIssuer],
      })
      .mockReturnValue(fakeStatType);

    const scopedCountParams: AddClaimCountStatParams = {
      type: StatType.ScopedCount,
      issuer,
      claimType: ClaimType.Accredited,
      value: { accredited: new BigNumber(5), nonAccredited: new BigNumber(3) },
    };

    const result = statParamsToMeshStatType(scopedCountParams, mockContext);

    expect(result).toBe(fakeStatType);
  });

  it('should convert ScopedBalance stat params to mesh stat type', () => {
    const fakeStatType = 'fakeStatType' as unknown as PolymeshPrimitivesStatisticsStatType;
    const fakeOp = 'fakeOp' as unknown as PolymeshPrimitivesStatisticsStatOpType;
    const fakeIssuer = 'fakeIssuer' as unknown as PolymeshPrimitivesIdentityId;
    const fakeClaimType = 'fakeClaimType' as unknown as PolymeshPrimitivesIdentityClaimClaimType;
    const createTypeMock = mockContext.createType;
    const did = 'someDid';
    const issuer = entityMockUtils.getIdentityInstance({ did });

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatOpType', StatType.ScopedBalance)
      .mockReturnValue(fakeOp);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityClaimClaimType', ClaimType.Affiliate)
      .mockReturnValue(fakeClaimType);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesIdentityId', did)
      .mockReturnValue(fakeIssuer);

    when(createTypeMock)
      .calledWith('PolymeshPrimitivesStatisticsStatType', {
        operationType: fakeOp,
        claimIssuer: [fakeClaimType, fakeIssuer],
      })
      .mockReturnValue(fakeStatType);

    const scopedBalanceParams: AddClaimBalanceStatParams = {
      type: StatType.ScopedBalance,
      issuer,
      claimType: ClaimType.Affiliate,
      value: { affiliate: new BigNumber(2000), nonAffiliate: new BigNumber(1000) },
    };

    const result = statParamsToMeshStatType(scopedBalanceParams, mockContext);

    expect(result).toBe(fakeStatType);
  });
});

describe('meshProposalStateToProposalStatus', () => {
  it('should convert raw statuses to the correct ProposalStatus', () => {
    let result = meshProposalStateToProposalStatus(
      dsMockUtils.createMockProposalState({
        Active: {
          until: dsMockUtils.createMockOption(),
        },
      })
    );
    expect(result).toEqual(ProposalStatus.Active);

    result = meshProposalStateToProposalStatus(
      dsMockUtils.createMockProposalState({
        Active: {
          until: dsMockUtils.createMockOption(
            dsMockUtils.createMockU64(new BigNumber(Date.now() + 1000000))
          ),
        },
      })
    );
    expect(result).toEqual(ProposalStatus.Active);

    result = meshProposalStateToProposalStatus(
      dsMockUtils.createMockProposalState({
        Active: {
          until: dsMockUtils.createMockOption(
            dsMockUtils.createMockU64(new BigNumber(Date.now() - 1000000))
          ),
        },
      })
    );
    expect(result).toEqual(ProposalStatus.Expired);

    result = meshProposalStateToProposalStatus(
      dsMockUtils.createMockProposalState('ExecutionSuccessful')
    );
    expect(result).toEqual(ProposalStatus.Successful);

    result = meshProposalStateToProposalStatus(
      dsMockUtils.createMockProposalState('ExecutionFailed')
    );
    expect(result).toEqual(ProposalStatus.Failed);

    result = meshProposalStateToProposalStatus(dsMockUtils.createMockProposalState('Rejected'));
    expect(result).toEqual(ProposalStatus.Rejected);
  });

  it('should throw an error if it receives an unknown status', () => {
    return expect(() =>
      meshProposalStateToProposalStatus({
        type: 'UnknownStatus',
      } as unknown as PolymeshPrimitivesMultisigProposalState)
    ).toThrowError('Unreachable case: "UnknownStatus"');
  });
});

describe('metadataSpecToMeshMetadataSpec', () => {
  let mockContext: Mocked<Context>;
  let typeDefMaxLength: BigNumber;
  let rawTypeDefMaxLength: u32;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    typeDefMaxLength = new BigNumber(15);
    rawTypeDefMaxLength = dsMockUtils.createMockU32(typeDefMaxLength);

    dsMockUtils.setConstMock('asset', 'assetMetadataTypeDefMaxLength', {
      returnValue: rawTypeDefMaxLength,
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if typeDef exceeds max length', () => {
    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: '"typeDef" length exceeded for given Asset Metadata spec',
      data: {
        maxLength: typeDefMaxLength,
      },
    });

    expect(() =>
      metadataSpecToMeshMetadataSpec({ typeDef: 'INCORRECT_TYPEDEF_VALUE' }, mockContext)
    ).toThrowError(expectedError);
  });

  it('should convert metadataSpec to PolymeshPrimitivesAssetMetadataAssetMetadataSpec', () => {
    const fakeMetadataSpec =
      'fakeMetadataSpec' as unknown as PolymeshPrimitivesAssetMetadataAssetMetadataSpec;

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataSpec', {
        url: null,
        description: null,
        typeDef: null,
      })
      .mockReturnValue(fakeMetadataSpec);

    let result = metadataSpecToMeshMetadataSpec({}, mockContext);
    expect(result).toEqual(fakeMetadataSpec);

    const url = 'SOME_URL';
    const fakeUrl = 'fakeUrl' as unknown as Bytes;
    const description = 'SOME_DESCRIPTION';
    const fakeDescription = 'fakeDescription' as unknown as Bytes;
    const typeDef = 'SOME_TYPE_DEF';
    const fakeTypeDef = 'fakeTypeDef' as unknown as Bytes;

    when(mockContext.createType).calledWith('Bytes', url).mockReturnValue(fakeUrl);
    when(mockContext.createType).calledWith('Bytes', description).mockReturnValue(fakeDescription);
    when(mockContext.createType).calledWith('Bytes', typeDef).mockReturnValue(fakeTypeDef);

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataSpec', {
        url: fakeUrl,
        description: fakeDescription,
        typeDef: fakeTypeDef,
      })
      .mockReturnValue(fakeMetadataSpec);

    result = metadataSpecToMeshMetadataSpec({ url, description, typeDef }, mockContext);
    expect(result).toEqual(fakeMetadataSpec);
  });
});

describe('meshMetadataSpecToMetadataSpec', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a meshMetadataSpec to MetadataSpec', () => {
    let result = meshMetadataSpecToMetadataSpec();
    expect(result).toEqual({});

    result = meshMetadataSpecToMetadataSpec(dsMockUtils.createMockOption());
    expect(result).toEqual({});

    let rawSpecs = dsMockUtils.createMockOption(dsMockUtils.createMockAssetMetadataSpec());

    result = meshMetadataSpecToMetadataSpec(rawSpecs);
    expect(result).toEqual({});

    rawSpecs = dsMockUtils.createMockOption(
      dsMockUtils.createMockAssetMetadataSpec({
        url: dsMockUtils.createMockOption(dsMockUtils.createMockBytes('SOME_URL')),
        description: dsMockUtils.createMockOption(dsMockUtils.createMockBytes('SOME_DESC')),
        typeDef: dsMockUtils.createMockOption(dsMockUtils.createMockBytes('SOME_TYPEDEF')),
      })
    );

    result = meshMetadataSpecToMetadataSpec(rawSpecs);
    expect(result).toEqual({
      url: 'SOME_URL',
      description: 'SOME_DESC',
      typeDef: 'SOME_TYPEDEF',
    });
  });
});

describe('metadataToMeshMetadataKey', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert MetadataType and ID to PolymeshPrimitivesAssetMetadataAssetMetadataKey', () => {
    const context = dsMockUtils.getContextInstance();
    const id = new BigNumber(1);
    const rawId = dsMockUtils.createMockU64(id);
    when(context.createType).calledWith('u64', id.toString()).mockReturnValue(rawId);

    const fakeResult = 'metadataKey' as unknown as PolymeshPrimitivesAssetMetadataAssetMetadataKey;

    when(context.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataKey', {
        Local: rawId,
      })
      .mockReturnValue(fakeResult);

    let result = metadataToMeshMetadataKey(MetadataType.Local, id, context);

    expect(result).toBe(fakeResult);

    when(context.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataKey', {
        Global: rawId,
      })
      .mockReturnValue(fakeResult);

    result = metadataToMeshMetadataKey(MetadataType.Global, id, context);

    expect(result).toBe(fakeResult);
  });
});

describe('meshMetadataValueToMetadataValue', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a optional Bytes and PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail to MetadataValue', () => {
    let result = meshMetadataValueToMetadataValue(
      dsMockUtils.createMockOption(),
      dsMockUtils.createMockOption()
    );
    expect(result).toEqual({
      value: undefined,
      lockStatus: undefined,
    });

    const rawValue = dsMockUtils.createMockOption(dsMockUtils.createMockBytes('SOME_VALUE'));

    result = meshMetadataValueToMetadataValue(rawValue, dsMockUtils.createMockOption());
    expect(result).toEqual({
      value: 'SOME_VALUE',
      expiry: null,
      lockStatus: MetadataLockStatus.Unlocked,
    });

    let rawDetails = dsMockUtils.createMockOption(
      dsMockUtils.createMockAssetMetadataValueDetail({
        lockStatus: dsMockUtils.createMockAssetMetadataLockStatus({ lockStatus: 'Locked' }),
        expire: dsMockUtils.createMockOption(),
      })
    );
    result = meshMetadataValueToMetadataValue(rawValue, rawDetails);
    expect(result).toEqual({
      value: 'SOME_VALUE',
      expiry: null,
      lockStatus: MetadataLockStatus.Locked,
    });

    const expiry = new Date('2030/01/01');

    const lockedUntil = new Date('2025/01/01');

    rawDetails = dsMockUtils.createMockOption(
      dsMockUtils.createMockAssetMetadataValueDetail({
        lockStatus: dsMockUtils.createMockAssetMetadataLockStatus({
          lockStatus: 'LockedUntil',
          lockedUntil,
        }),
        expire: dsMockUtils.createMockOption(
          dsMockUtils.createMockU64(new BigNumber(expiry.getTime()))
        ),
      })
    );

    result = meshMetadataValueToMetadataValue(rawValue, rawDetails);
    expect(result).toEqual({
      value: 'SOME_VALUE',
      expiry,
      lockStatus: MetadataLockStatus.LockedUntil,
      lockedUntil,
    });
  });
});

describe('metadataValueToMeshMetadataValue', () => {
  let mockContext: Mocked<Context>;
  let valueMaxLength: BigNumber;
  let rawValueMaxLength: u32;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    valueMaxLength = new BigNumber(15);
    rawValueMaxLength = dsMockUtils.createMockU32(valueMaxLength);

    dsMockUtils.setConstMock('asset', 'assetMetadataValueMaxLength', {
      returnValue: rawValueMaxLength,
    });
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if value exceeds max length', () => {
    const expectedError = new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Asset Metadata value length exceeded',
      data: {
        maxLength: valueMaxLength,
      },
    });

    expect(() =>
      metadataValueToMeshMetadataValue('INCORRECT_VALUE_LENGTH', mockContext)
    ).toThrowError(expectedError);
  });

  it('should convert value to Bytes', () => {
    const value = 'SOME_VALUE';
    const fakeValue = 'fakeValue' as unknown as Bytes;
    when(mockContext.createType).calledWith('Bytes', value).mockReturnValue(fakeValue);

    const result = metadataValueToMeshMetadataValue(value, mockContext);
    expect(result).toEqual(fakeValue);
  });
});

describe('metadataValueDetailToMeshMetadataValueDetail', () => {
  let mockContext: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if expiry date is in the past', () => {
    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Expiry date must be in the future',
    });

    expect(() =>
      metadataValueDetailToMeshMetadataValueDetail(
        { lockStatus: MetadataLockStatus.Locked, expiry: new Date('10/14/1987') },
        mockContext
      )
    ).toThrowError(expectedError);
  });

  it('should throw an error if locked until date is in the past', () => {
    const expectedError = new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Locked until date must be in the future',
    });

    expect(() =>
      metadataValueDetailToMeshMetadataValueDetail(
        {
          expiry: null,
          lockStatus: MetadataLockStatus.LockedUntil,
          lockedUntil: new Date('10/14/1987'),
        },
        mockContext
      )
    ).toThrowError(expectedError);
  });

  it('should convert value details to PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail', () => {
    const fakeValueDetail =
      'fakeValueDetail' as unknown as PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail;

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail', {
        expire: null,
        lockStatus: MetadataLockStatus.Unlocked,
      })
      .mockReturnValue(fakeValueDetail);

    let result = metadataValueDetailToMeshMetadataValueDetail(
      {
        lockStatus: MetadataLockStatus.Unlocked,
        expiry: null,
      },
      mockContext
    );

    expect(result).toEqual(fakeValueDetail);

    const date = new Date('2030/01/01');
    const fakeTime = 'fakeTime' as unknown as u64;
    when(mockContext.createType).calledWith('u64', date.getTime()).mockReturnValue(fakeTime);

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail', {
        lockStatus: MetadataLockStatus.Locked,
        expire: fakeTime,
      })
      .mockReturnValue(fakeValueDetail);

    result = metadataValueDetailToMeshMetadataValueDetail(
      {
        lockStatus: MetadataLockStatus.Locked,
        expiry: date,
      },
      mockContext
    );

    expect(result).toEqual(fakeValueDetail);

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataValueDetail', {
        expire: null,
        lockStatus: { LockedUntil: fakeTime },
      })
      .mockReturnValue(fakeValueDetail);

    result = metadataValueDetailToMeshMetadataValueDetail(
      {
        lockStatus: MetadataLockStatus.LockedUntil,
        lockedUntil: date,
        expiry: null,
      },
      mockContext
    );

    expect(result).toEqual(fakeValueDetail);
  });
});

describe('stringToInstructionMemo and instructionMemoToString', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('stringToMemo', () => {
    it('should convert a string to a polkadot PalletSettlementInstructionMemo object', () => {
      const value = 'someDescription';
      const fakeResult = 'memoDescription' as unknown as PolymeshPrimitivesMemo;
      const context = dsMockUtils.getContextInstance();

      when(context.createType)
        .calledWith('PolymeshPrimitivesMemo', padString(value, 32))
        .mockReturnValue(fakeResult);

      const result = stringToMemo(value, context);

      expect(result).toEqual(fakeResult);
    });
  });

  describe('instructionMemoToString', () => {
    it('should convert an InstructionMemo to string', () => {
      const fakeResult = 'memoDescription';
      const rawMemo = dsMockUtils.createMockMemo(stringToHex(fakeResult));

      const result = instructionMemoToString(rawMemo);
      expect(result).toBe(fakeResult);
    });
  });
});

describe('expiryToMoment', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if the expiry date is in the past', () => {
    const value = new Date('01/01/2023');
    const context = dsMockUtils.getContextInstance();
    expect(() => expiryToMoment(value, context)).toThrow('Expiry date must be in the future');
  });

  it('should convert a expiry Date to a polkadot Moment object', () => {
    const value = new Date('01/01/2040');
    const fakeResult = 10000 as unknown as Moment;
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('u64', Math.round(value.getTime()))
      .mockReturnValue(fakeResult);

    const result = expiryToMoment(value, context);

    expect(result).toBe(fakeResult);
  });
});

describe('middlewareAssetToAssetSummary', () => {
  const base = {
    id: '0x12341234123482348234123412341234',
    name: 'Some name',
    ticker: 'TICKER',
    type: 'EquityCommon',
    isNftCollection: false,
    isDivisible: true,
    isFrozen: false,
    ownerId: 'someDid',
    totalSupply: '5000000',
  };

  it('should convert a fungible Asset', () => {
    const context = dsMockUtils.getContextInstance();
    const result = middlewareAssetToAssetSummary(base as unknown as MiddlewareAsset, context);

    expect(result.asset).toBeInstanceOf(FungibleAsset);
    expect(result.asset.id).toBe('12341234-1234-8234-8234-123412341234');
    expect(result.owner.did).toBe('someDid');
    expect(result).toEqual(
      expect.objectContaining({
        name: 'Some name',
        ticker: 'TICKER',
        assetType: 'EquityCommon',
        nonFungible: false,
        isDivisible: true,
        isFrozen: false,
        totalSupply: new BigNumber(5),
      })
    );
  });

  it("should give a REIT the SDK's name, not the chain's", () => {
    const context = dsMockUtils.getContextInstance();
    const { assetType } = middlewareAssetToAssetSummary(
      { ...base, type: 'REIT' } as unknown as MiddlewareAsset,
      context
    );

    expect(assetType).toBe(KnownAssetType.Reit);
  });

  it('should count the NFTs of a collection, and fill in what the middleware lacks', () => {
    const context = dsMockUtils.getContextInstance();
    const result = middlewareAssetToAssetSummary(
      {
        ...base,
        isNftCollection: true,
        name: null,
        ticker: null,
        type: null,
        totalSupply: '3',
      } as unknown as MiddlewareAsset,
      context
    );

    expect(result.asset).toBeInstanceOf(NftCollection);
    expect(result).toEqual(
      expect.objectContaining({
        name: '',
        ticker: null,
        assetType: '',
        nonFungible: true,
        totalSupply: new BigNumber(3),
      })
    );
  });
});

describe('middlewarePortfolioDataToPortfolio', () => {
  it('should convert middleware portfolio like data into a Portfolio', () => {
    const context = dsMockUtils.getContextInstance();
    const defaultPortfolioData = {
      did: 'someDid',
      kind: { default: null },
    };

    let result = middlewarePortfolioDataToPortfolio(defaultPortfolioData, context);
    expect(result).toBeInstanceOf(DefaultPortfolio);

    const numberedPortfolioData = {
      did: 'someDid',
      kind: { user: 10 },
    };

    result = middlewarePortfolioDataToPortfolio(numberedPortfolioData, context);
    expect(result).toBeInstanceOf(NumberedPortfolio);
  });
});

describe('middlewareAgentGroupDataToPermissionGroup', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a middleware agent group data object to a PermissionGroup entity', () => {
    const assetId = '0x12341234123412341234123412341234';
    const assetUuid = hexToUuid(assetId);
    const context = dsMockUtils.getContextInstance();

    let agentGroup: Record<string, null | number> = { full: null };
    let result = middlewareAgentGroupDataToPermissionGroup(assetId, agentGroup, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetUuid }),
        type: PermissionGroupType.Full,
      })
    );

    agentGroup = { exceptMeta: null };

    result = middlewareAgentGroupDataToPermissionGroup(assetId, agentGroup, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetUuid }),
        type: PermissionGroupType.ExceptMeta,
      })
    );

    agentGroup = { polymeshV1CAA: null };
    result = middlewareAgentGroupDataToPermissionGroup(assetId, agentGroup, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetUuid }),
        type: PermissionGroupType.PolymeshV1Caa,
      })
    );

    agentGroup = { polymeshV1PIA: null };

    result = middlewareAgentGroupDataToPermissionGroup(assetId, agentGroup, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetUuid }),
        type: PermissionGroupType.PolymeshV1Pia,
      })
    );

    agentGroup = { custom: 1 };

    result = middlewareAgentGroupDataToPermissionGroup(assetId, agentGroup, context);
    expect(result).toEqual(
      expect.objectContaining({
        asset: expect.objectContaining({ id: assetUuid }),
        id: new BigNumber(1),
      })
    );
  });
});

describe('middlewarePermissionsDataToPermissions', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a middleware permissions data to a Permissions', () => {
    const context = dsMockUtils.getContextInstance();
    const assetId = '0x12341234123412341234123412341234';
    const rawAssetId = '0x12341234123412341234123412341234';
    const did = 'someDid';
    let fakeResult: Permissions = {
      assets: {
        values: [expect.objectContaining({ id: assetId })],
        type: PermissionType.Include,
      },
      transactions: {
        type: PermissionType.Include,
        values: [TxTags.identity.AddClaim, ModuleName.Authorship],
      },
      transactionGroups: [],
      portfolios: {
        values: [expect.objectContaining({ owner: expect.objectContaining({ did }) })],
        type: PermissionType.Include,
      },
    };
    let permissions: Record<string, unknown> = {
      asset: { these: [rawAssetId] },
      extrinsic: {
        these: [
          {
            palletName: 'Identity',
            dispatchableNames: {
              these: ['add_claim'],
            },
          },
          {
            palletName: 'Authorship',
            dispatchableNames: {
              whole: null,
            },
          },
        ],
      },
      portfolio: {
        these: [
          {
            did,
            kind: { default: null },
          },
        ],
      },
    };

    let result = middlewarePermissionsDataToPermissions(JSON.stringify(permissions), context);
    expect(result).toEqual(fakeResult);

    fakeResult = {
      assets: null,
      transactions: null,
      transactionGroups: [],
      portfolios: null,
    };
    permissions = {
      asset: { whole: null },
      portfolio: { whole: null },
      extrinsic: { whole: null },
    };

    result = middlewarePermissionsDataToPermissions(JSON.stringify(permissions), context);
    expect(result).toEqual(fakeResult);

    fakeResult = {
      assets: {
        values: [expect.objectContaining({ id: assetId })],
        type: PermissionType.Exclude,
      },
      transactions: {
        type: PermissionType.Exclude,
        values: [ModuleName.Identity],
        exceptions: [TxTags.identity.AddClaim],
      },
      transactionGroups: [],
      portfolios: {
        values: [expect.objectContaining({ owner: expect.objectContaining({ did }) })],
        type: PermissionType.Exclude,
      },
    };

    permissions = {
      asset: {
        except: [rawAssetId],
      },
      extrinsic: {
        except: [
          {
            palletName: 'Identity',
            dispatchableNames: {
              except: ['add_claim'],
            },
          },
        ],
      },
      portfolio: {
        except: [
          {
            did,
            kind: { default: null },
          },
        ],
      },
    };

    result = middlewarePermissionsDataToPermissions(JSON.stringify(permissions), context);
    expect(result).toEqual(fakeResult);

    result = middlewarePermissionsDataToPermissions(
      JSON.stringify({
        ...permissions,
        asset: { these: ['TICKER'] },
      }),
      dsMockUtils.getContextInstance()
    );
    expect(result).toEqual({
      ...fakeResult,
      assets: {
        values: [expect.objectContaining({ id: 'TICKER' })],
        type: PermissionType.Include,
      },
    });

    permissions = {
      asset: { whole: null },
      extrinsic: {
        these: {
          Asset: { extrinsics: { these: ['register_custom_asset_type'] } },
          Nft: { extrinsics: { these: ['issue_nft'] } },
        },
      },
      portfolio: { whole: null },
    };

    result = middlewarePermissionsDataToPermissions(JSON.stringify(permissions), context);
    expect(result).toEqual({
      assets: null,
      portfolios: null,
      transactions: {
        type: PermissionType.Include,
        values: ['asset.registerCustomAssetType', 'nft.issueNft'],
      },
      transactionGroups: [],
    });
  });

  it('should keep pallets given whole, or with exceptions, in the per-pallet form', () => {
    const context = dsMockUtils.getContextInstance();

    // the middleware writes every row in this form, whatever the chain version that set it
    const permissions = {
      asset: { whole: null },
      extrinsic: {
        except: {
          Asset: { extrinsics: { these: ['create_asset', 'register_ticker'] } },
          Portfolio: { extrinsics: { except: ['create_portfolio', 'delete_portfolio'] } },
          Authorship: { extrinsics: { whole: null } },
        },
      },
      portfolio: { whole: null },
    };

    const result = middlewarePermissionsDataToPermissions(JSON.stringify(permissions), context);

    expect(result.transactions).toEqual({
      type: PermissionType.Exclude,
      values: [
        TxTags.asset.CreateAsset,
        TxTags.asset.RegisterTicker,
        ModuleName.Portfolio,
        ModuleName.Authorship,
      ],
      exceptions: [TxTags.portfolio.CreatePortfolio, TxTags.portfolio.DeletePortfolio],
    });
  });
});

describe('middlewareAuthorizationDataToAuthorization', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert the JSON encoded data of every middleware Authorization type', () => {
    const context = dsMockUtils.getContextInstance();
    const convert = (type: AuthTypeEnum, data?: string): Authorization =>
      middlewareAuthorizationDataToAuthorization(context, type, data);

    const did = `0x${'0'.repeat(64)}`;
    expect(convert(AuthTypeEnum.AttestPrimaryKeyRotation, JSON.stringify(did))).toEqual({
      type: AuthorizationType.AttestPrimaryKeyRotation,
      value: expect.objectContaining({ did }),
    });

    expect(convert(AuthTypeEnum.RotatePrimaryKey, 'null')).toEqual({
      type: AuthorizationType.RotatePrimaryKey,
    });
    expect(convert(AuthTypeEnum.RotatePrimaryKey)).toEqual({
      type: AuthorizationType.RotatePrimaryKey,
    });

    expect(
      convert(
        AuthTypeEnum.RotatePrimaryKeyToSecondary,
        '{"asset":{"these":[]},"extrinsic":{"these":{}},"portfolio":{"these":[]}}'
      )
    ).toEqual({
      type: AuthorizationType.RotatePrimaryKeyToSecondary,
      value: {
        assets: { type: PermissionType.Include, values: [] },
        portfolios: { type: PermissionType.Include, values: [] },
        transactions: { type: PermissionType.Include, values: [] },
        transactionGroups: [],
      },
    });

    expect(
      convert(
        AuthTypeEnum.JoinIdentity,
        '{"asset":{"whole":null},"extrinsic":{"whole":null},"portfolio":{"whole":null}}'
      )
    ).toEqual({
      type: AuthorizationType.JoinIdentity,
      value: { assets: null, portfolios: null, transactions: null, transactionGroups: [] },
    });

    const address = '5ET9iXQiPYuvAD4zVyXZSHCu7F74wKDPisu8pyWV5pmxS6no';
    expect(convert(AuthTypeEnum.AddMultiSigSigner, JSON.stringify(address))).toEqual({
      type: AuthorizationType.AddMultiSigSigner,
      value: address,
    });

    const beneficiary = '5CRyBeneficiary';
    const subsidizer = '5FucSubsidizer';
    expect(
      convert(AuthTypeEnum.AddRelayerPayingKey, JSON.stringify([beneficiary, subsidizer, 20000000]))
    ).toEqual({
      type: AuthorizationType.OldAddRelayerPayingKey,
      value: {
        beneficiary: expect.objectContaining({ address: beneficiary }),
        subsidizer: expect.objectContaining({ address: subsidizer }),
        allowance: new BigNumber(20),
      },
    });
    // the middleware writes the limit as a decimal string at any size, past what a JSON number holds
    expect(
      convert(
        AuthTypeEnum.AddRelayerPayingKey,
        JSON.stringify([beneficiary, subsidizer, '10000000000000000123'])
      )
    ).toEqual({
      type: AuthorizationType.OldAddRelayerPayingKey,
      value: {
        beneficiary: expect.objectContaining({ address: beneficiary }),
        subsidizer: expect.objectContaining({ address: subsidizer }),
        allowance: new BigNumber('10000000000000.000123'),
      },
    });
    expect(() => convert(AuthTypeEnum.AddRelayerPayingKey, '["a","b"]')).toThrow(
      'Invalid data string passed.'
    );

    expect(convert(AuthTypeEnum.TransferTicker, '"0x543120202020202020202020"')).toEqual({
      type: AuthorizationType.TransferTicker,
      value: 'T1',
    });
    expect(convert(AuthTypeEnum.TransferTicker, '"0x534F4D455F5449434B455200"')).toEqual({
      type: AuthorizationType.TransferTicker,
      value: 'SOME_TICKER',
    });

    expect(
      convert(AuthTypeEnum.TransferAssetOwnership, '"0xd1e3a27af4768005b076457f9705565e"')
    ).toEqual({
      type: AuthorizationType.TransferAssetOwnership,
      value: hexToUuid('0xd1e3a27af4768005b076457f9705565e'),
    });

    expect(
      convert(
        AuthTypeEnum.PortfolioCustody,
        JSON.stringify({ did: 'someDid', kind: { default: null } })
      )
    ).toEqual({
      type: AuthorizationType.PortfolioCustody,
      value: expect.objectContaining({ owner: expect.objectContaining({ did: 'someDid' }) }),
    });
    expect(
      convert(AuthTypeEnum.PortfolioCustody, JSON.stringify({ did: 'someDid', kind: { user: 1 } }))
    ).toEqual({
      type: AuthorizationType.PortfolioCustody,
      value: expect.objectContaining({
        owner: expect.objectContaining({ did: 'someDid' }),
        id: new BigNumber(1),
      }),
    });
  });

  it('should throw if an AddRelayerPayingKey Authorization holds no data', () => {
    const context = dsMockUtils.getContextInstance();

    expect(() =>
      middlewareAuthorizationDataToAuthorization(context, AuthTypeEnum.AddRelayerPayingKey)
    ).toThrow('Invalid data string passed.');
  });

  it('should throw if the Authorization type is unknown', () => {
    const context = dsMockUtils.getContextInstance();

    expect(() =>
      middlewareAuthorizationDataToAuthorization(context, 'Unknown' as AuthTypeEnum, '"data"')
    ).toThrow('Unsupported Authorization Type');
  });

  it('should throw if the data of an Authorization is not valid JSON', () => {
    const context = dsMockUtils.getContextInstance();

    expect.assertions(3);

    try {
      middlewareAuthorizationDataToAuthorization(context, AuthTypeEnum.BecomeAgent, '{not json');
    } catch (error) {
      expect(error).toBeInstanceOf(PolymeshError);
      expect((error as PolymeshError).message).toContain('not valid JSON');
      expect((error as PolymeshError).data).toEqual({
        type: AuthTypeEnum.BecomeAgent,
        data: '{not json',
      });
    }
  });

  it('should throw a clear error if the data of an Authorization has the wrong shape', () => {
    const context = dsMockUtils.getContextInstance();

    const cases: [AuthTypeEnum, string | undefined][] = [
      [AuthTypeEnum.AttestPrimaryKeyRotation, undefined],
      [AuthTypeEnum.AttestPrimaryKeyRotation, 'null'],
      [AuthTypeEnum.AttestPrimaryKeyRotation, '1'],
      [AuthTypeEnum.RotatePrimaryKeyToSecondary, undefined],
      [AuthTypeEnum.RotatePrimaryKeyToSecondary, 'null'],
      [AuthTypeEnum.RotatePrimaryKeyToSecondary, '[]'],
      [AuthTypeEnum.RotatePrimaryKeyToSecondary, '{"asset":{"whole":null}}'],
      [AuthTypeEnum.JoinIdentity, 'null'],
      [AuthTypeEnum.JoinIdentity, '"data"'],
      [AuthTypeEnum.AddMultiSigSigner, 'null'],
      [AuthTypeEnum.AddMultiSigSigner, '["a"]'],
      [AuthTypeEnum.BecomeAgent, undefined],
      [AuthTypeEnum.BecomeAgent, 'null'],
      [AuthTypeEnum.BecomeAgent, '"data"'],
      [AuthTypeEnum.BecomeAgent, '[]'],
      [AuthTypeEnum.BecomeAgent, '[1,{"full":null}]'],
      [AuthTypeEnum.BecomeAgent, '["0x3175523d22098ba7904b26051fbe7ed6",null]'],
      [AuthTypeEnum.BecomeAgent, '["0x3175523d22098ba7904b26051fbe7ed6",[]]'],
      [AuthTypeEnum.TransferTicker, 'null'],
      [AuthTypeEnum.TransferTicker, '5'],
      [AuthTypeEnum.TransferAssetOwnership, undefined],
      [AuthTypeEnum.TransferAssetOwnership, 'null'],
      [AuthTypeEnum.TransferAssetOwnership, '["0xd1e3a27af4768005b076457f9705565e"]'],
      [AuthTypeEnum.PortfolioCustody, undefined],
      [AuthTypeEnum.PortfolioCustody, 'null'],
      [AuthTypeEnum.PortfolioCustody, '"data"'],
      [AuthTypeEnum.PortfolioCustody, '{"did":"someDid"}'],
      [AuthTypeEnum.PortfolioCustody, '{"did":1,"kind":{"default":null}}'],
    ];

    cases.forEach(([type, data]) => {
      let error: PolymeshError | undefined;
      try {
        middlewareAuthorizationDataToAuthorization(context, type, data);
      } catch (err) {
        error = err as PolymeshError;
      }

      expect(error).toBeInstanceOf(PolymeshError);
      expect(error?.message).toBe(
        `The middleware returned data of an unexpected shape for an Authorization of type ${type}`
      );
      expect(error?.data).toEqual({ type, data });
    });

    ['null', '"data"', '5'].forEach(data => {
      expect(() =>
        middlewareAuthorizationDataToAuthorization(context, AuthTypeEnum.AddRelayerPayingKey, data)
      ).toThrow('Invalid data string passed.');
    });
  });

  it('should convert every agent group of a BecomeAgent Authorization', () => {
    const context = dsMockUtils.getContextInstance();
    const assetId = '0x3175523d22098ba7904b26051fbe7ed6';
    const assetUuid = hexToUuid(assetId);

    const groups: [Record<string, null | number>, PermissionGroupType][] = [
      [{ full: null }, PermissionGroupType.Full],
      [{ exceptMeta: null }, PermissionGroupType.ExceptMeta],
      [{ polymeshV1CAA: null }, PermissionGroupType.PolymeshV1Caa],
      [{ polymeshV1PIA: null }, PermissionGroupType.PolymeshV1Pia],
    ];

    groups.forEach(([group, groupType]) => {
      const result = middlewareAuthorizationDataToAuthorization(
        context,
        AuthTypeEnum.BecomeAgent,
        JSON.stringify([assetId, group])
      );
      expect(result).toEqual({
        type: AuthorizationType.BecomeAgent,
        value: expect.objectContaining({
          asset: expect.objectContaining({ id: assetUuid }),
          type: groupType,
        }),
      });
    });

    const result = middlewareAuthorizationDataToAuthorization(
      context,
      AuthTypeEnum.BecomeAgent,
      JSON.stringify([assetId, { custom: 3 }])
    );
    expect(result).toEqual({
      type: AuthorizationType.BecomeAgent,
      value: expect.objectContaining({
        asset: expect.objectContaining({ id: assetUuid }),
        id: new BigNumber(3),
      }),
    });
  });
});

describe('legacyTickerToAssetId', () => {
  it('should derive the Asset ID the chain gave the ticker', () => {
    // the Asset ID that the chain holds for the ticker TICKLE
    expect(legacyTickerToAssetId('0x5449434b4c45000000000000')).toBe(
      'db21151a-6d43-848a-87d2-eadbc55c10d7'
    );
  });

  it('should derive a distinct, valid v8 UUID for each ticker', () => {
    const first = legacyTickerToAssetId('0x50524f544f41535345543100');
    const second = legacyTickerToAssetId('0x5449434b4c45000000000000');

    expect(first).not.toEqual(second);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('middlewareAuthorizationDataToAuthorization of a legacy ticker', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const tickleTicker = '0x5449434b4c45000000000000';
  const tickleAssetId = 'db21151a-6d43-848a-87d2-eadbc55c10d7';

  it('should give the Asset of the ticker the Asset ID derived from it', () => {
    const context = dsMockUtils.getContextInstance();

    expect(
      middlewareAuthorizationDataToAuthorization(
        context,
        AuthTypeEnum.TransferAssetOwnership,
        JSON.stringify(tickleTicker)
      )
    ).toEqual({ type: AuthorizationType.TransferAssetOwnership, value: tickleAssetId });

    expect(
      middlewareAuthorizationDataToAuthorization(
        context,
        AuthTypeEnum.BecomeAgent,
        JSON.stringify([tickleTicker, { full: null }])
      )
    ).toEqual({
      type: AuthorizationType.BecomeAgent,
      value: expect.objectContaining({
        asset: expect.objectContaining({ id: tickleAssetId }),
        type: PermissionGroupType.Full,
      }),
    });

    expect(
      middlewareAuthorizationDataToAuthorization(
        context,
        AuthTypeEnum.BecomeAgent,
        JSON.stringify([tickleTicker, { custom: 2 }])
      )
    ).toEqual({
      type: AuthorizationType.BecomeAgent,
      value: expect.objectContaining({
        asset: expect.objectContaining({ id: tickleAssetId }),
        id: new BigNumber(2),
      }),
    });
  });
});

describe('legToFungibleLeg', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should make a fungible leg', () => {
    const context = dsMockUtils.getContextInstance();
    const fakeResult = 'fakeResult' as unknown as PolymeshPrimitivesSettlementLeg;

    const value = {
      sender: createMockAssetHolder(),
      receiver: createMockAssetHolder(),
      assetId: createMockAssetId(),
      amount: createMockU128(),
    } as const;

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementLeg', { Fungible: value })
      .mockReturnValue(fakeResult);

    const result = legToFungibleLeg(value, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('legToNonFungibleLeg', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should make a non-fungible leg', () => {
    const context = dsMockUtils.getContextInstance();
    const fakeResult = 'fakeResult' as unknown as PolymeshPrimitivesSettlementLeg;

    const value = {
      sender: createMockAssetHolder(),
      receiver: createMockAssetHolder(),
      nfts: createMockNfts(),
    } as const;

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementLeg', { NonFungible: value })
      .mockReturnValue(fakeResult);

    const result = legToNonFungibleLeg(value, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('legToOffChainLeg', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should make a offchain leg', () => {
    const context = dsMockUtils.getContextInstance();
    const fakeResult = 'fakeResult' as unknown as PolymeshPrimitivesSettlementLeg;

    const value = {
      senderIdentity: createMockIdentityId(),
      receiverIdentity: createMockIdentityId(),
      ticker: createMockTicker(),
      amount: createMockU128(),
    } as const;

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementLeg', { OffChain: value })
      .mockReturnValue(fakeResult);

    const result = legToOffChainLeg(value, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('datesToScheduleCheckpoints', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should make a BtreeSet<Moment>', () => {
    const context = dsMockUtils.getContextInstance();

    const fakeMoment = 'fakeMoment' as unknown as Moment;

    const fakeBtree = 'fakeBtree' as unknown as BTreeSet<Moment>;

    const fakeResult = 'fakeResult' as unknown as PolymeshPrimitivesCheckpointScheduleCheckpoints;

    const input = [new Date()];

    when(context.createType).calledWith('u64', input[0]!.getTime()).mockReturnValue(fakeMoment);
    when(context.createType)
      .calledWith('BTreeSet<Moment>', [fakeMoment])
      .mockReturnValue(fakeBtree);

    when(context.createType)
      .calledWith('PolymeshPrimitivesCheckpointScheduleCheckpoints', {
        pending: fakeBtree,
      })
      .mockReturnValue(fakeResult);

    const result = datesToScheduleCheckpoints(input, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('collectionKeysToMetadataKeys', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should create collection keys', () => {
    const context = dsMockUtils.getContextInstance();
    const id = new BigNumber(1);
    const keys = [{ type: MetadataType.Local, id }];

    const fakeKey = 'fakeKey' as unknown as PolymeshPrimitivesAssetMetadataAssetMetadataKey;
    const fakeResult =
      'fakeMetadataKeys' as unknown as Vec<PolymeshPrimitivesAssetMetadataAssetMetadataKey>;

    when(context.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataKey', {
        Local: bigNumberToU64(id, context),
      })
      .mockReturnValue(fakeKey);

    when(context.createType)
      .calledWith('Vec<PolymeshPrimitivesAssetMetadataAssetMetadataKey>', [fakeKey])
      .mockReturnValue(fakeResult);

    const result = collectionKeysToMetadataKeys(keys, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('meshMetadataKeyToMetadataKey', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert local metadata', async () => {
    const localId = new BigNumber(1);
    const assetId = '0x12341234123412341234123412341234';
    const rawKey = dsMockUtils.createMockAssetMetadataKey({
      Local: dsMockUtils.createMockU64(localId),
    });
    const ticker = 'SOME_TICKER';

    jest.spyOn(utilsInternalModule, 'getAssetIdAndTicker').mockResolvedValue({
      assetId,
      ticker,
    });

    const result = await meshMetadataKeyToMetadataKey(
      rawKey,
      entityMockUtils.getBaseAssetInstance({ assetId }),
      dsMockUtils.getContextInstance()
    );

    expect(result).toEqual({ type: MetadataType.Local, id: localId, assetId, ticker });
  });

  it('should convert Global metadata', async () => {
    const globalId = new BigNumber(2);
    const rawKey = dsMockUtils.createMockAssetMetadataKey({
      Global: dsMockUtils.createMockU64(globalId),
    });

    const result = await meshMetadataKeyToMetadataKey(
      rawKey,
      entityMockUtils.getBaseAssetInstance(),
      dsMockUtils.getContextInstance()
    );

    expect(result).toEqual({ type: MetadataType.Global, id: globalId });
  });
});

describe('meshNftToNftId', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });
  it('should convert a set of NFTs', () => {
    const assetId = '0x12341234123412341234123412341234';

    const mockNft = dsMockUtils.createMockNfts({
      assetId: dsMockUtils.createMockAssetId(assetId),
      ids: [
        dsMockUtils.createMockU64(new BigNumber(1)),
        dsMockUtils.createMockU64(new BigNumber(2)),
      ],
    });

    const result = meshNftToNftId(mockNft);

    expect(result).toEqual({
      assetId: hexToUuid(assetId),
      ids: [new BigNumber(1), new BigNumber(2)],
    });
  });
});

describe('nftInputToNftMetadataAttribute', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert NFT input into a raw attribute', () => {
    const context = dsMockUtils.getContextInstance();
    const id = new BigNumber(1);
    const rawId = dsMockUtils.createMockU64(id);
    const value = 'testValue';

    const mockKey = 'mockKey' as unknown as PolymeshPrimitivesAssetMetadataAssetMetadataKey;
    const mockValue = 'mockValue' as unknown as Bytes;
    const mockAttribute = 'mockAttribute' as unknown as PolymeshPrimitivesNftNftMetadataAttribute;
    const mockResult = 'mockResult' as unknown as Vec<PolymeshPrimitivesNftNftMetadataAttribute>;

    dsMockUtils.setConstMock('asset', 'assetMetadataValueMaxLength', {
      returnValue: dsMockUtils.createMockU64(new BigNumber(255)),
    });

    when(context.createType).calledWith('u64', id.toString()).mockReturnValue(rawId);

    when(context.createType)
      .calledWith('PolymeshPrimitivesAssetMetadataAssetMetadataKey', {
        Local: rawId,
      })
      .mockReturnValue(mockKey);

    when(context.createType).calledWith('Bytes', value).mockReturnValue(mockValue);

    when(context.createType)
      .calledWith('PolymeshPrimitivesNftNftMetadataAttribute', {
        key: mockKey,
        value: mockValue,
      })
      .mockReturnValue(mockAttribute);

    when(context.createType)
      .calledWith('Vec<PolymeshPrimitivesNftNftMetadataAttribute>', [mockAttribute])
      .mockReturnValue(mockResult);

    const input = [{ type: MetadataType.Local, id, value }];

    const result = nftInputToNftMetadataVec(input, context);

    expect(result).toEqual(mockResult);
  });
});

describe('nftToMeshNft', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should converts Nft input', () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
    const id = new BigNumber(1);
    const rawId = dsMockUtils.createMockU64(id);
    const context = dsMockUtils.getContextInstance();

    const mockResult = 'mockResult' as unknown as PolymeshPrimitivesNftNfTs;

    when(context.createType)
      .calledWith('PolymeshPrimitivesAssetAssetId', uuidToHex(assetId))
      .mockReturnValue(rawAssetId);
    when(context.createType).calledWith('u64', id.toString()).mockReturnValue(rawId);
    when(context.createType)
      .calledWith('PolymeshPrimitivesNftNfTs', {
        assetId: rawAssetId,
        ids: [rawId],
      })
      .mockReturnValue(mockResult);

    const result = nftToMeshNft(entityMockUtils.getBaseAssetInstance({ assetId }), [id], context);

    expect(result).toEqual(mockResult);
  });
});

describe('toCustomClaimTypeWithIdentity', () => {
  it('should correctly convert MiddlewareCustomClaimType array to CustomClaimTypeWithDid array', () => {
    const middlewareCustomClaimTypeArray = [
      { name: 'name1', id: '1', identityId: 'did1' },
      { name: 'name2', id: '2', identityId: 'did2' },
      { name: 'name3', id: '3', identityId: undefined },
    ];

    const result = toCustomClaimTypeWithIdentity(
      middlewareCustomClaimTypeArray as MiddlewareCustomClaimType[]
    );

    expect(result).toEqual([
      { name: 'name1', id: new BigNumber(1), did: 'did1' },
      { name: 'name2', id: new BigNumber(2), did: 'did2' },
      { name: 'name3', id: new BigNumber(3), did: undefined },
    ]);
  });
});

describe('mediatorAffirmationStatusToStatus', () => {
  it('should convert mediator affirmation status', () => {
    let input = dsMockUtils.createMockMediatorAffirmationStatus('Pending');
    let result = mediatorAffirmationStatusToStatus(input);
    expect(result).toEqual({ status: AffirmationStatus.Pending });

    input = dsMockUtils.createMockMediatorAffirmationStatus('Unknown');
    result = mediatorAffirmationStatusToStatus(input);
    expect(result).toEqual({ status: AffirmationStatus.Unknown });

    input = dsMockUtils.createMockMediatorAffirmationStatus({
      Affirmed: {
        expiry: dsMockUtils.createMockOption(dsMockUtils.createMockMoment(new BigNumber(1))),
      },
    });
    result = mediatorAffirmationStatusToStatus(input);
    expect(result).toEqual({ status: AffirmationStatus.Affirmed, expiry: new Date(1) });

    input = dsMockUtils.createMockMediatorAffirmationStatus({
      Affirmed: {
        expiry: dsMockUtils.createMockOption(),
      },
    });
    result = mediatorAffirmationStatusToStatus(input);
    expect(result).toEqual({ status: AffirmationStatus.Affirmed, expiry: undefined });
  });

  it('should throw an error if it encounters an unexpected case', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(() => mediatorAffirmationStatusToStatus({ type: 'notAType' } as any)).toThrow(
      UnreachableCaseError
    );
  });
});

describe('assetCountToRaw', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert raw amounts to the raw type', () => {
    const context = dsMockUtils.getContextInstance();

    const input = {
      fungible: dsMockUtils.createMockU32(new BigNumber(1)),
      nonFungible: dsMockUtils.createMockU32(new BigNumber(0)),
      offChain: dsMockUtils.createMockU32(new BigNumber(0)),
    };

    const fakeResult = 'fakeResult' as unknown as PolymeshPrimitivesSettlementAssetCount;

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementAssetCount', input)
      .mockReturnValue(fakeResult);

    const result = assetCountToRaw(input, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('extrinsicStatus', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return a raw extrinsic status', () => {
    const context = dsMockUtils.getContextInstance();

    const fakeResult = 'fakeResult' as unknown as ExtrinsicStatus;

    when(context.createType)
      .calledWith('ExtrinsicStatus', { Finalized: 'someHash' })
      .mockReturnValue(fakeResult);

    const result = createRawExtrinsicStatus('Finalized', 'someHash' as unknown as Hash, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('signatureToMeshRuntimeMultiSignature', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return a SpRuntimeMultiSignature', () => {
    const context = dsMockUtils.getContextInstance();

    const fakeResult = 'SpCoreEcdsaSignature' as unknown as SpRuntimeMultiSignature;

    const signature = 'someSignature';

    const fakeEcdsaSignature = 'fakeEcdsaSignature' as unknown as U8aFixed;
    const fakeOtherSignature = 'fakeOtherSignature' as unknown as U8aFixed;

    when(context.createType).calledWith('[u8;65]', signature).mockReturnValue(fakeEcdsaSignature);
    when(context.createType).calledWith('[u8;64]', signature).mockReturnValue(fakeOtherSignature);

    when(context.createType)
      .calledWith('SpRuntimeMultiSignature', { Ecdsa: fakeEcdsaSignature })
      .mockReturnValue(fakeResult);

    let result = signatureToMeshRuntimeMultiSignature(SignerKeyRingType.Ecdsa, signature, context);

    expect(result).toEqual(fakeResult);

    when(context.createType)
      .calledWith('SpRuntimeMultiSignature', { Ed25519: fakeOtherSignature })
      .mockReturnValue(fakeResult);

    result = signatureToMeshRuntimeMultiSignature(SignerKeyRingType.Ed25519, signature, context);

    expect(result).toEqual(fakeResult);

    when(context.createType)
      .calledWith('SpRuntimeMultiSignature', { Sr25519: fakeOtherSignature })
      .mockReturnValue(fakeResult);

    result = signatureToMeshRuntimeMultiSignature(SignerKeyRingType.Sr25519, signature, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('offChainMetadataToMeshReceiptMetadata', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a string to a polkadot PolymeshPrimitivesSettlementReceiptMetadata object', () => {
    const value = 'someMetadata';
    const fakeResult = 'fakeMetadata' as unknown as PolymeshPrimitivesSettlementReceiptMetadata;
    const context = dsMockUtils.getContextInstance();

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementReceiptMetadata', padString(value, 32))
      .mockReturnValue(fakeResult);

    const result = offChainMetadataToMeshReceiptMetadata(value, context);

    expect(result).toEqual(fakeResult);
  });

  it('should throw an error if the value exceeds the maximum length', () => {
    const value = 'someVeryLongDescriptionThatIsDefinitelyLongerThanTheMaxLength';
    const context = dsMockUtils.getContextInstance();

    expect(() => offChainMetadataToMeshReceiptMetadata(value, context)).toThrow(
      'Max metadata length exceeded'
    );
  });
});

describe('receiptDetailsToMeshReceiptDetails', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should create receipt details with expiresAt forwarded', () => {
    const context = dsMockUtils.getContextInstance();
    const instructionId = new BigNumber(1);
    const expiresAt = new Date('2030/01/01');
    const receipt: OffChainAffirmationReceipt = {
      uid: new BigNumber(1),
      legId: new BigNumber(0),
      signer: '5EYCAe5ijAx5xEfZdpCna3grUpY1M9M5vLUH5vpmwV1EnaYR',
      signature: {
        type: SignerKeyRingType.Sr25519,
        value: '0xsomevalue',
      },
      metadata: 'Random metadata',
      expiresAt,
    };
    const fakeKey = 'fakeKey' as unknown as PolymeshPrimitivesSettlementReceiptDetails;
    const fakeResult =
      'fakeMetadataKeys' as unknown as Vec<PolymeshPrimitivesSettlementReceiptDetails>;

    when(context.createType)
      .calledWith('PolymeshPrimitivesSettlementReceiptDetails', {
        uid: bigNumberToU64(receipt.uid, context),
        instructionId: bigNumberToU64(instructionId, context),
        legId: bigNumberToU64(receipt.legId, context),
        signer: stringToAccountId(receipt.signer as string, context),
        signature: signatureToMeshRuntimeMultiSignature(
          receipt.signature.type,
          receipt.signature.value,
          context
        ),
        expiresAt: dateToMoment(expiresAt, context),
        metadata: offChainMetadataToMeshReceiptMetadata(receipt.metadata as string, context),
      })
      .mockReturnValue(fakeKey);

    when(context.createType)
      .calledWith('Vec<PolymeshPrimitivesSettlementReceiptDetails>', [fakeKey])
      .mockReturnValue(fakeResult);

    const result = receiptDetailsToMeshReceiptDetails([receipt], instructionId, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('portfolioIdStringToPortfolio', () => {
  test('should convert a valid id string to MiddlewarePortfolio object', () => {
    const id = '12345/678';
    const expectedOutput = { identityId: '12345', number: 678 };

    expect(portfolioIdStringToPortfolio(id)).toEqual(expectedOutput);
  });

  test('should return NaN for invalid number part', () => {
    const id = '12345/abc';
    const result = portfolioIdStringToPortfolio(id);

    expect(result.identityId).toBe('12345');
    expect(result.number).toBeNaN();
  });
});

describe('middlewareSideToAssetHolder', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should read an Account side, and otherwise a portfolio side', () => {
    const context = dsMockUtils.getContextInstance();

    const account = middlewareSideToAssetHolder(
      null,
      '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY',
      context
    );
    expect(account).toEqual(
      expect.objectContaining({ address: '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY' })
    );

    const portfolio = middlewareSideToAssetHolder('someDid/1', null, context);
    expect(portfolio).toEqual(
      expect.objectContaining({ owner: expect.objectContaining({ did: 'someDid' }) })
    );
  });

  it('should throw when a side has neither a portfolio nor an Account', () => {
    const context = dsMockUtils.getContextInstance();

    expect(() => middlewareSideToAssetHolder(null, null, context)).toThrow(
      new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'The middleware returned a transfer side with neither a portfolio nor an Account',
      })
    );
  });
});

describe('secondaryAccountWithAuthToSecondaryKeyWithAuth', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should create additional keys', () => {
    jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();
    const context = dsMockUtils.getContextInstance();

    const accounts = [
      {
        secondaryAccount: {
          account: entityMockUtils.getAccountInstance({
            address: 'secondaryAccount',
            getIdentity: null,
          }),
          permissions: {
            assets: null,
            portfolios: null,
            transactions: null,
          },
        },
        authSignature: '0xSignature',
      },
    ] as unknown as AccountWithSignature[];

    const fakeResult =
      'fakeSecondaryKeysWithAuth' as unknown as Vec<PolymeshPrimitivesIdentitySecondaryKeyWithAuth>;

    when(context.createType)
      .calledWith('Vec<PolymeshPrimitivesIdentitySecondaryKeyWithAuth>', expect.any(Object))
      .mockReturnValue(fakeResult);

    const result = secondaryAccountWithAuthToSecondaryKeyWithAuth(accounts, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('getInternalAssetType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return custom asset type with raw ID when customTypeData is provided', () => {
    const customTypeData = {
      rawId: dsMockUtils.createMockU32(new BigNumber(1)),
      rawValue: dsMockUtils.createMockBytes('Custom Type'),
      isAlreadyCreated: true,
    };
    const assetType = KnownAssetType.EquityCommon;

    const result = getInternalAssetType(customTypeData, assetType);

    expect(result).toEqual({ Custom: customTypeData.rawId });
  });

  it('should return known asset type when customTypeData is null', () => {
    const customTypeData = null;
    const assetType = KnownAssetType.EquityCommon;

    const result = getInternalAssetType(customTypeData, assetType);

    expect(result).toEqual(assetType);
  });
});

describe('getInternalNftType', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return custom nft type with raw ID when customTypeData is provided', () => {
    const customTypeData = {
      rawId: dsMockUtils.createMockU32(new BigNumber(1)),
      rawValue: dsMockUtils.createMockBytes('Custom Type'),
      isAlreadyCreated: true,
    };
    const assetType = KnownAssetType.EquityCommon;

    const result = getInternalNftType(customTypeData, assetType);

    expect(result).toEqual({ Custom: customTypeData.rawId });
  });

  it('should return known nft type when customTypeData is null', () => {
    const customTypeData = null;
    const assetType = KnownNftType.Derivative;

    const result = getInternalNftType(customTypeData, assetType);

    expect(result).toEqual(assetType);
  });
});

describe('middlewareProposalStateToProposalStatus', () => {
  const now = new Date('2026-12-05T12:00:00Z');

  it.each([
    [MultiSigProposalStatusEnum.Active, null, ProposalStatus.Active],
    [MultiSigProposalStatusEnum.Active, new Date('2026-12-05T12:00:01Z'), ProposalStatus.Active],
    [MultiSigProposalStatusEnum.Active, now, ProposalStatus.Expired],
    [MultiSigProposalStatusEnum.Success, null, ProposalStatus.Successful],
    [MultiSigProposalStatusEnum.Failed, null, ProposalStatus.Failed],
    [MultiSigProposalStatusEnum.Rejected, null, ProposalStatus.Rejected],
    [MultiSigProposalStatusEnum.Invalidated, null, ProposalStatus.Invalid],
    [MultiSigProposalStatusEnum.Deleted, null, ProposalStatus.Invalid],
    ['Unknown' as MultiSigProposalStatusEnum, null, ProposalStatus.Invalid],
  ])('should convert %s, expiring at %s, to %s', (state, expiresAt, status) => {
    expect(middlewareProposalStateToProposalStatus(state, expiresAt, now)).toBe(status);
  });

  it('should report an executed proposal by its outcome, whatever its expiry', () => {
    expect(
      middlewareProposalStateToProposalStatus(
        MultiSigProposalStatusEnum.Success,
        new Date('2026-12-01T00:00:00Z'),
        now
      )
    ).toBe(ProposalStatus.Successful);
  });
});

describe('stakingRewardDestinationToRaw', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  it('should return the stash account', () => {
    const expectedResult = 'expectedStash' as unknown as PalletStakingRewardDestination;
    when(mockContext.createType)
      .calledWith('RewardDestination', { Stash: true })
      .mockReturnValue(expectedResult);

    const result = stakingRewardDestinationToRaw({ stash: true }, mockContext);

    expect(result).toEqual(expectedResult);
  });

  it('should return auto staked', () => {
    const expectedResult = 'expectedStaked' as unknown as PalletStakingRewardDestination;
    when(mockContext.createType)
      .calledWith('RewardDestination', { Staked: true })
      .mockReturnValue(expectedResult);

    const result = stakingRewardDestinationToRaw({ staked: true }, mockContext);

    expect(result).toEqual(expectedResult);
  });

  it('should return an account', () => {
    const expectedResult = 'expectedDestination' as unknown as PalletStakingRewardDestination;

    const address = DUMMY_ACCOUNT_ID;
    const rawAddress = dsMockUtils.createMockAccountId(address);
    const destination = entityMockUtils.getAccountInstance({ address });

    when(mockContext.createType).calledWith('AccountId', address).mockReturnValue(rawAddress);
    when(mockContext.createType)
      .calledWith('RewardDestination', { Account: rawAddress })
      .mockReturnValue(expectedResult);

    const result = stakingRewardDestinationToRaw({ account: destination }, mockContext);

    expect(result).toEqual(expectedResult);
  });
});

describe('activeEraStakingToActiveEraInfo', () => {
  it('should return active era info', () => {
    const rawEraInfo = dsMockUtils.createMockActiveEraInfo({
      start: dsMockUtils.createMockOption(dsMockUtils.createMockU64(new BigNumber(1))),
      index: dsMockUtils.createMockU32(new BigNumber(2)),
    });

    const result = activeEraStakingToActiveEraInfo(rawEraInfo);

    expect(result).toEqual({
      start: new BigNumber(1),
      index: new BigNumber(2),
    });
  });

  it('should handle none start value', () => {
    const rawEraInfo = dsMockUtils.createMockActiveEraInfo({
      start: dsMockUtils.createMockOption(),
      index: dsMockUtils.createMockU32(new BigNumber(2)),
    });

    const result = activeEraStakingToActiveEraInfo(rawEraInfo);

    expect(result).toEqual({
      start: new BigNumber(0),
      index: new BigNumber(2),
    });
  });
});

describe('rawNominationToStakingNomination', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return nomination info', () => {
    const mockContext = dsMockUtils.getContextInstance();

    const rawNomination = dsMockUtils.createMockStakingNominations({
      targets: createMockVec([dsMockUtils.createMockAccountId(DUMMY_ACCOUNT_ID)]),
      submittedIn: dsMockUtils.createMockU32(new BigNumber(1)),
      suppressed: dsMockUtils.createMockBool(false),
    });

    const result = rawNominationToStakingNomination(rawNomination, mockContext);

    expect(result).toEqual({
      targets: expect.arrayContaining([expect.any(Account)]),
      submittedInEra: new BigNumber(1),
      suppressed: false,
    });
  });
});

describe('rawStakingLedgerToStakingLedgerEntry', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should return nomination info', () => {
    const mockContext = dsMockUtils.getContextInstance();

    const rawNomination = dsMockUtils.createMockStakingLedger({
      total: dsMockUtils.createMockCompact(
        dsMockUtils.createMockU128(new BigNumber(10).times(10 ** 6))
      ),
      active: dsMockUtils.createMockCompact(
        dsMockUtils.createMockU128(new BigNumber(5).times(10 ** 6))
      ),
      unlocking: dsMockUtils.createMockVec([
        dsMockUtils.createMockUnlockChunk({
          value: dsMockUtils.createMockCompact(dsMockUtils.createMockU128(new BigNumber(8))),
          era: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(new BigNumber(9))),
        }),
      ]),
      legacyClaimedRewards: dsMockUtils.createMockVec([
        dsMockUtils.createMockU32(new BigNumber(7)),
      ]),
      stash: dsMockUtils.createMockAccountId(DUMMY_ACCOUNT_ID),
    });

    const result = rawStakingLedgerToStakingLedgerEntry(rawNomination, mockContext);

    expect(result).toEqual({
      stash: expect.any(Account),
      total: new BigNumber(10),
      active: new BigNumber(5),
      unlocking: expect.arrayContaining([]),
      claimedRewards: expect.arrayContaining([new BigNumber(7)]),
    });
  });
});

describe('rawValidatorPrefToCommission', () => {
  it('should return validator preferences', () => {
    const rawPref = dsMockUtils.createMockValidatorPref({
      blocked: dsMockUtils.createMockBool(false),
      commission: dsMockUtils.createMockCompact(
        dsMockUtils.createMockU128(new BigNumber(1).times(10 ** 7))
      ),
    });

    const result = rawValidatorPrefToCommission(rawPref);

    expect(result).toEqual({
      blocked: false,
      commission: new BigNumber(1),
    });
  });
});

describe('meshCorporateBallotMotionToCorporateBallotMotion', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a mesh ballot motion to a ballot motion', () => {
    const mockBallotMotion = {
      title: 'Test Motion Title',
      infoLink: 'https://example.com',
      choices: ['Yes', 'No', 'Abstain'],
    };

    const result = meshCorporateBallotMotionToCorporateBallotMotion(
      createMockCorporateBallotMotion(mockBallotMotion)
    );

    expect(result).toEqual(mockBallotMotion);
  });
});

describe('meshCorporateBallotMetaToCorporateBallotMeta', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert mesh ballot meta to ballot meta', () => {
    const mockBallotMeta = {
      title: 'Test Ballot',
      motions: [
        {
          title: 'Motion 1',
          infoLink: 'https://example.com/1',
          choices: ['Approve', 'Reject'],
        },
        {
          title: 'Motion 2',
          infoLink: 'https://example.com/2',
          choices: ['Yes', 'No'],
        },
      ],
    };

    const result = meshCorporateBallotMetaToCorporateBallotMeta(
      createMockCorporateBallotMeta(mockBallotMeta)
    );

    expect(result).toEqual(mockBallotMeta);
  });
});

describe('corporateBallotTimeRangeToMeshCorporateBallotTimeRange', () => {
  let mockContext: Context;
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should throw an error if start date is before declaration date', () => {
    const declarationDate = new Date('2023-01-01');
    const startDate = new Date('2022-12-31');
    const endDate = new Date('2023-01-02');

    expect(() =>
      corporateBallotTimeRangeToMeshCorporateBallotTimeRange(
        declarationDate,
        startDate,
        endDate,
        mockContext
      )
    ).toThrow('Voting start date must be after declaration date');
  });

  it('should throw an error if end date is before start date', () => {
    const declarationDate = new Date('2023-01-01');
    const startDate = new Date('2023-01-02');
    const endDate = new Date('2023-01-01');

    expect(() =>
      corporateBallotTimeRangeToMeshCorporateBallotTimeRange(
        declarationDate,
        startDate,
        endDate,
        mockContext
      )
    ).toThrow('End date must be after or same as start date');
  });

  it('should throw an error if end date is in the past', () => {
    const declarationDate = new Date('2023-01-01');
    const startDate = new Date('2023-01-02');
    const endDate = new Date('2023-01-03');
    const mockCurrentDate = new Date('2023-01-04');

    // Mock current date
    jest.useFakeTimers();
    jest.setSystemTime(mockCurrentDate);

    expect(() =>
      corporateBallotTimeRangeToMeshCorporateBallotTimeRange(
        declarationDate,
        startDate,
        endDate,
        mockContext
      )
    ).toThrow('End date must be in the future');

    jest.useRealTimers();
  });

  it('should convert valid dates to mesh ballot time range', () => {
    const declarationDate = new Date();
    const startDate = new Date(declarationDate.getTime() + 24 * 60 * 60 * 1000);
    const endDate = new Date(declarationDate.getTime() + 48 * 60 * 60 * 1000);
    const mockStart = dsMockUtils.createMockMoment(new BigNumber(startDate.getTime()));
    const mockEnd = dsMockUtils.createMockMoment(new BigNumber(endDate.getTime()));

    when(mockContext.createType).calledWith('u64', startDate.getTime()).mockReturnValue(mockStart);
    when(mockContext.createType).calledWith('u64', endDate.getTime()).mockReturnValue(mockEnd);

    const mockTimeRange = 'MOCK_TIME_RANGE';

    when(mockContext.createType)
      .calledWith('PalletCorporateActionsBallotBallotTimeRange', {
        start: mockStart,
        end: mockEnd,
      })
      .mockReturnValue(mockTimeRange as unknown as PalletCorporateActionsBallotBallotTimeRange);

    const result = corporateBallotTimeRangeToMeshCorporateBallotTimeRange(
      declarationDate,
      startDate,
      endDate,
      mockContext
    );

    expect(result).toBe(mockTimeRange);
  });
});

describe('corporateMotionToMeshCorporateMotion', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert a ballot motion to a mesh ballot motion', () => {
    const mockContext = dsMockUtils.getContextInstance();
    const motion = {
      title: 'Test Motion',
      infoLink: 'https://example.com',
      choices: ['Yes', 'No', 'Abstain'],
    };

    const mockTitleBytes = 'MOCK_TITLE_BYTES';
    const mockInfoLinkBytes = 'MOCK_INFO_LINK_BYTES';
    const mockChoiceBytes = ['MOCK_CHOICE_1', 'MOCK_CHOICE_2', 'MOCK_CHOICE_3'];
    const mockMeshMotion = 'MOCK_MESH_MOTION';

    when(mockContext.createType)
      .calledWith('Bytes', motion.title)
      .mockReturnValue(mockTitleBytes as unknown as Bytes);

    when(mockContext.createType)
      .calledWith('Bytes', motion.infoLink)
      .mockReturnValue(mockInfoLinkBytes as unknown as Bytes);

    motion.choices.forEach((choice, index) => {
      when(mockContext.createType)
        .calledWith('Bytes', choice)
        .mockReturnValue(mockChoiceBytes[index] as unknown as Bytes);
    });

    when(mockContext.createType)
      .calledWith('PalletCorporateActionsBallotMotion', {
        title: mockTitleBytes,
        infoLink: mockInfoLinkBytes,
        choices: mockChoiceBytes,
      })
      .mockReturnValue(mockMeshMotion as unknown as PalletCorporateActionsBallotMotion);

    const result = corporateMotionToMeshCorporateMotion(motion, mockContext);

    expect(result).toBe(mockMeshMotion);
  });

  it('should call assertMetaLength for title, infoLink and choices', () => {
    const mockContext = dsMockUtils.getContextInstance();
    const motion = {
      title: 'Test Motion',
      infoLink: 'https://example.com',
      choices: ['Yes', 'No', 'Abstain'],
    };

    const assertMetaLengthSpy = jest.spyOn(utilsInternalModule, 'assertMetaLength');

    corporateMotionToMeshCorporateMotion(motion, mockContext);

    expect(assertMetaLengthSpy).toHaveBeenCalledWith(motion.title);
    expect(assertMetaLengthSpy).toHaveBeenCalledWith(motion.infoLink);
    motion.choices.forEach(choice => {
      expect(assertMetaLengthSpy).toHaveBeenCalledWith(choice);
    });
  });
});

describe('corporateBallotMetaToMeshCorporateBallotMeta', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  it('should convert ballot meta to mesh ballot meta', () => {
    const motion = {
      title: 'Motion 1',
      infoLink: 'https://example.com/1',
      choices: ['Yes', 'No'],
    };

    const meta = {
      title: 'Test Ballot',
      motions: [motion],
    };

    const mockTitleBytes = 'MOCK_TITLE_BYTES';
    const mockMeshMotion = 'MOCK_MOTION_1';
    const mockMeshMeta = 'MOCK_MESH_META';

    when(mockContext.createType)
      .calledWith('Bytes', meta.title)
      .mockReturnValue(mockTitleBytes as unknown as Bytes);

    when(mockContext.createType)
      .calledWith('PalletCorporateActionsBallotMotion', expect.anything())
      .mockReturnValue(mockMeshMotion as unknown as PalletCorporateActionsBallotMotion);

    when(mockContext.createType)
      .calledWith(
        'PalletCorporateActionsBallotBallotMeta',
        expect.objectContaining({
          title: mockTitleBytes,
          motions: expect.arrayContaining([mockMeshMotion]),
        })
      )
      .mockReturnValue(mockMeshMeta as unknown as PalletCorporateActionsBallotBallotMeta);

    const result = corporateBallotMetaToMeshCorporateBallotMeta(meta, mockContext);

    expect(result).toBe(mockMeshMeta);
  });

  it('should call assertMetaLength for title', () => {
    const meta = {
      title: 'Test Ballot',
      motions: [],
    };

    const assertMetaLengthSpy = jest.spyOn(utilsInternalModule, 'assertMetaLength');

    corporateBallotMetaToMeshCorporateBallotMeta(meta, mockContext);

    expect(assertMetaLengthSpy).toHaveBeenCalledWith(meta.title);
  });
});

describe('ballotVoteToMeshBallotVote', () => {
  let mockContext: Context;
  const fallback = new BigNumber(0);
  const power = new BigNumber('1.5');
  const rawPower = dsMockUtils.createMockBalance(new BigNumber(1500000));
  const rawFallback = dsMockUtils.createMockU16(fallback);
  const mockMeshVote = 'MOCK_MESH_VOTE';

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    // the chain takes the power in millionths, as it does every balance
    when(mockContext.createType).calledWith('Balance', '1500000').mockReturnValue(rawPower);
    when(mockContext.createType).calledWith('u16', '0').mockReturnValue(rawFallback);
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  it('should convert a ballot vote with fallback to a mesh ballot vote', () => {
    when(mockContext.createType)
      .calledWith('PalletCorporateActionsBallotBallotVote', {
        power: rawPower,
        fallback: rawFallback,
      })
      .mockReturnValue(mockMeshVote as unknown as PalletCorporateActionsBallotBallotVote);

    const result = ballotVoteToMeshBallotVote(power, fallback, true, mockContext);

    expect(result).toBe(mockMeshVote);
  });

  it('should convert a ballot vote without fallback to a mesh ballot vote', () => {
    when(mockContext.createType)
      .calledWith('PalletCorporateActionsBallotBallotVote', {
        power: rawPower,
        fallback: undefined,
      })
      .mockReturnValue(mockMeshVote as unknown as PalletCorporateActionsBallotBallotVote);

    const result = ballotVoteToMeshBallotVote(power, undefined, true, mockContext);

    expect(result).toBe(mockMeshVote);
  });

  it('should throw if the power has more decimals than a balance can', () => {
    expect(() =>
      ballotVoteToMeshBallotVote(new BigNumber('0.0000001'), undefined, true, mockContext)
    ).toThrow('The value has more decimal places than allowed');
  });

  it('should throw if the power has decimals and the Asset is indivisible', () => {
    expect(() =>
      ballotVoteToMeshBallotVote(new BigNumber('0.5'), undefined, false, mockContext)
    ).toThrow('The value has decimals but the Asset is indivisible');
  });
});

describe('meshBallotDetailsToCorporateBallotDetails', () => {
  it('should convert a mesh ballot details to a corporate ballot details', () => {
    const start = new BigNumber(1);
    const end = new BigNumber(2);
    const mockRawStartDate = dsMockUtils.createMockMoment(start);
    const mockRawEndDate = dsMockUtils.createMockMoment(end);

    const rawTimeRange = {
      start: mockRawStartDate,
      end: mockRawEndDate,
    } as unknown as PalletCorporateActionsBallotBallotTimeRange;
    const mockBallotMeta = {
      title: 'Test Ballot',
      motions: [],
    };

    const startDate = new Date(start.toNumber());
    const endDate = new Date(end.toNumber());

    const rawMeta = createMockCorporateBallotMeta(mockBallotMeta);
    const rawRcv = dsMockUtils.createMockBool(true);

    const result = meshBallotDetailsToCorporateBallotDetails(rawTimeRange, rawMeta, rawRcv);

    expect(result).toEqual({
      startDate,
      endDate,
      meta: mockBallotMeta,
      rcv: true,
    });
  });
});

describe('fundingToRawFunding', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  it('should convert a funding to a raw funding', () => {
    const mockResult = 'mockResult' as unknown as PalletStoFundingMethod;

    const mockPortfolio = dsMockUtils.createMockPortfolioId();

    when(mockContext.createType)
      .calledWith('PalletStoFundingMethod', {
        OnChain: mockPortfolio,
      })
      .mockReturnValue(mockResult);

    let result = fundingToRawFunding(mockContext, {
      portfolioId: mockPortfolio,
    });

    expect(result).toBe(mockResult);

    const mockReceiptDetails =
      'receipt' as unknown as PolymeshPrimitivesStoFundraiserReceiptDetails;

    when(mockContext.createType)
      .calledWith('PalletStoFundingMethod', {
        OffChain: mockReceiptDetails,
      })
      .mockReturnValue(mockResult);

    result = fundingToRawFunding(mockContext, {
      receiptDetails: mockReceiptDetails,
    });

    expect(result).toBe(mockResult);
  });
});

describe('getStat1stKey', () => {
  let mockContext: Context;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let statType: PolymeshPrimitivesStatisticsStatType;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    rawAssetId = dsMockUtils.createMockAssetId();
    statType = 'Count' as unknown as PolymeshPrimitivesStatisticsStatType;
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  it('should create a stat 1st key', () => {
    const mockResult = 'mockStat1stKey' as unknown as PolymeshPrimitivesStatisticsStat1stKey;
    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat1stKey', {
        assetId: rawAssetId,
        statType,
      })
      .mockReturnValue(mockResult);

    const result = getStat1stKey(rawAssetId, statType, mockContext);

    expect(result).toBe(mockResult);
  });
});

describe('getStat2ndKey', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should create a stat 2nd key with claim type and value', () => {
    const claimType = ClaimType.Jurisdiction;
    const claimValue = CountryCode.Us;
    const mockResult = 'stat2ndKey' as unknown as PolymeshPrimitivesStatisticsStat2ndKey;

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { [claimType]: claimValue },
      })
      .mockReturnValue(mockResult);

    const result = getStat2ndKey(mockContext, claimType, claimValue);

    expect(result).toBe(mockResult);
  });

  it('should create a stat 2nd key with boolean claim value', () => {
    const claimType = ClaimType.Accredited;
    const claimValue = true;
    const mockResult = 'stat2ndKey' as unknown as PolymeshPrimitivesStatisticsStat2ndKey;

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', {
        claim: { [claimType]: claimValue },
      })
      .mockReturnValue(mockResult);

    const result = getStat2ndKey(mockContext, claimType, claimValue);

    expect(result).toBe(mockResult);
  });

  it('should create a stat 2nd key without claim when no claimType provided', () => {
    const mockResult = 'noClaimStat2ndKey' as unknown as PolymeshPrimitivesStatisticsStat2ndKey;

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesStatisticsStat2ndKey', 'NoClaimStat')
      .mockReturnValue(mockResult);

    const result = getStat2ndKey(mockContext);

    expect(result).toBe(mockResult);
  });
});

describe('assetComplianceToTransferRestrictions', () => {
  let mockContext: Context;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert asset compliance to transfer restrictions', () => {
    const mockTransferCondition = dsMockUtils.createMockTransferCondition({
      MaxInvestorCount: dsMockUtils.createMockU64(new BigNumber(100)),
    });
    const mockComplianceValue = dsMockUtils.createMockAssetTransferCompliance({
      paused: dsMockUtils.createMockBool(false),
      requirements: [mockTransferCondition],
    });

    const mockTransferRestriction: TransferRestriction = {
      type: TransferRestrictionType.Count,
      value: new BigNumber(100),
    };

    jest
      .spyOn(utilsConversionModule, 'transferConditionToTransferRestriction')
      .mockReturnValue(mockTransferRestriction);

    const result = assetComplianceToTransferRestrictions(mockComplianceValue, mockContext);

    expect(result).toEqual({
      paused: false,
      restrictions: [mockTransferRestriction],
    });
  });

  it('should handle paused compliance', () => {
    const mockComplianceValue = dsMockUtils.createMockAssetTransferCompliance({
      paused: dsMockUtils.createMockBool(true),
      requirements: [],
    });

    const result = assetComplianceToTransferRestrictions(mockComplianceValue, mockContext);

    expect(result).toEqual({
      paused: true,
      restrictions: [],
    });
  });
});

describe('assetStatToStat', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  it('should convert asset stat with Count operation and no claim issuer to Count stat type', () => {
    const context = dsMockUtils.getContextInstance();
    const mockStatType = dsMockUtils.createMockStatisticsStatType({
      operationType: dsMockUtils.createMockStatisticsOpType(StatType.Count),
      claimIssuer: dsMockUtils.createMockOption(), // None
    });

    const result = assetStatToStat(mockStatType, context);

    expect(result).toEqual({
      type: StatType.Count,
    });
  });

  it('should convert asset stat with Balance operation and no claim issuer to Balance stat type', () => {
    const context = dsMockUtils.getContextInstance();
    const mockStatType = dsMockUtils.createMockStatisticsStatType({
      operationType: dsMockUtils.createMockStatisticsOpType(StatType.Balance),
      claimIssuer: dsMockUtils.createMockOption(), // None
    });

    const result = assetStatToStat(mockStatType, context);

    expect(result).toEqual({
      type: StatType.Balance,
    });
  });

  it('should convert asset stat with Count operation different standard claim types to ScopedCount stat type', () => {
    const context = dsMockUtils.getContextInstance();
    const did = 'testIdentityId';
    const testCases = [
      ClaimType.BuyLockup,
      ClaimType.SellLockup,
      ClaimType.CustomerDueDiligence,
      ClaimType.KnowYourCustomer,
      ClaimType.Jurisdiction,
      ClaimType.Exempted,
      ClaimType.Blocked,
    ];

    testCases.forEach(claimType => {
      const mockClaimType = dsMockUtils.createMockClaimType(claimType);
      const mockIdentityId = dsMockUtils.createMockIdentityId(did);
      const claimIssuer = [mockClaimType, mockIdentityId] as [
        typeof mockClaimType,
        typeof mockIdentityId
      ];
      const mockClaimIssuer = dsMockUtils.createMockOption(claimIssuer);

      const mockStatType = dsMockUtils.createMockStatisticsStatType({
        operationType: dsMockUtils.createMockStatisticsOpType(StatType.Count),
        claimIssuer: mockClaimIssuer,
      });

      const result = assetStatToStat(mockStatType, context);

      expect(result).toEqual({
        type: StatType.ScopedCount,
        claimIssuer: {
          issuer: expect.objectContaining({ did }),
          claimType,
        },
      });
    });
  });

  it('should convert asset stat with Balance operation different standard claim types to ScopedCount stat type', () => {
    const context = dsMockUtils.getContextInstance();
    const did = 'testIdentityId';
    const testCases = [
      ClaimType.BuyLockup,
      ClaimType.SellLockup,
      ClaimType.CustomerDueDiligence,
      ClaimType.KnowYourCustomer,
      ClaimType.Jurisdiction,
      ClaimType.Exempted,
      ClaimType.Blocked,
    ];

    testCases.forEach(claimType => {
      const mockClaimType = dsMockUtils.createMockClaimType(claimType);
      const mockIdentityId = dsMockUtils.createMockIdentityId(did);
      const claimIssuer = [mockClaimType, mockIdentityId] as [
        typeof mockClaimType,
        typeof mockIdentityId
      ];
      const mockClaimIssuer = dsMockUtils.createMockOption(claimIssuer);

      const mockStatType = dsMockUtils.createMockStatisticsStatType({
        operationType: dsMockUtils.createMockStatisticsOpType(StatType.Balance),
        claimIssuer: mockClaimIssuer,
      });

      const result = assetStatToStat(mockStatType, context);

      expect(result).toEqual({
        type: StatType.ScopedBalance,
        claimIssuer: {
          issuer: expect.objectContaining({ did }),
          claimType,
        },
      });
    });
  });

  it('should convert asset stat with Count operation and custom claim issuer to ScopedCount stat type', () => {
    const context = dsMockUtils.getContextInstance();
    const did = 'customClaimDid';
    const customClaimTypeId = new BigNumber(789);

    const mockCustomClaimType = dsMockUtils.createMockClaimType(
      ClaimType.Custom,
      customClaimTypeId
    );

    const mockIdentityId = dsMockUtils.createMockIdentityId(did);
    const claimIssuer = [mockCustomClaimType, mockIdentityId] as [
      typeof mockCustomClaimType,
      typeof mockIdentityId
    ];
    const mockClaimIssuer = dsMockUtils.createMockOption(claimIssuer);

    const mockStatType = dsMockUtils.createMockStatisticsStatType({
      operationType: dsMockUtils.createMockStatisticsOpType(StatType.Count),
      claimIssuer: mockClaimIssuer,
    });

    const result = assetStatToStat(mockStatType, context);

    expect(result).toEqual({
      type: StatType.ScopedCount,
      claimIssuer: {
        issuer: expect.objectContaining({ did }),
        claimType: {
          type: ClaimType.Custom,
          customClaimTypeId,
        },
      },
    });
  });

  it('should convert asset stat with Balance operation and custom claim issuer to ScopedBalance stat type', () => {
    const context = dsMockUtils.getContextInstance();
    const did = 'customBalanceDid';
    const customClaimTypeId = new BigNumber(999);

    const mockCustomClaimType = dsMockUtils.createMockClaimType(
      ClaimType.Custom,
      customClaimTypeId
    );

    const mockIdentityId = dsMockUtils.createMockIdentityId(did);
    const claimIssuer = [mockCustomClaimType, mockIdentityId] as [
      typeof mockCustomClaimType,
      typeof mockIdentityId
    ];
    const mockClaimIssuer = dsMockUtils.createMockOption(claimIssuer);

    const mockStatType = dsMockUtils.createMockStatisticsStatType({
      operationType: dsMockUtils.createMockStatisticsOpType(StatType.Balance),
      claimIssuer: mockClaimIssuer,
    });

    const result = assetStatToStat(mockStatType, context);

    expect(result).toEqual({
      type: StatType.ScopedBalance,
      claimIssuer: {
        issuer: expect.objectContaining({ did }),
        claimType: {
          type: ClaimType.Custom,
          customClaimTypeId,
        },
      },
    });
  });
});

describe('exemptionToTransferExemption', () => {
  it('should convert exemption to transfer exemption with Count operation and Some claim type', () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const mockExemption = dsMockUtils.createMockExemptKey({
      assetId: dsMockUtils.createMockAssetId(uuidToHex(assetId)),
      op: dsMockUtils.createMockStatisticsOpType(StatType.Count),
      claimType: dsMockUtils.createMockOption(
        dsMockUtils.createMockClaimType(ClaimType.Accredited)
      ),
    });

    const result = exemptionToTransferExemption(mockExemption);

    expect(result).toEqual({
      assetId,
      opType: StatType.Count,
      claimType: ClaimType.Accredited,
    });
  });

  it('should convert exemption to transfer exemption with Balance operation and None claim type', () => {
    const assetId = '12341234-1234-1234-1234-123412341234';
    const mockExemption = dsMockUtils.createMockExemptKey({
      assetId: dsMockUtils.createMockAssetId(uuidToHex(assetId)),
      op: dsMockUtils.createMockStatisticsOpType(StatType.Balance),
      claimType: dsMockUtils.createMockOption(),
    });

    const result = exemptionToTransferExemption(mockExemption);

    expect(result).toEqual({
      assetId,
      opType: StatType.Balance,
      claimType: null,
    });
  });

  it('should convert exemption with Jurisdiction claim type', () => {
    const assetId = '87654321-4321-4321-4321-876543218765';
    const mockExemption = dsMockUtils.createMockExemptKey({
      assetId: dsMockUtils.createMockAssetId(uuidToHex(assetId)),
      op: dsMockUtils.createMockStatisticsOpType(StatType.Count),
      claimType: dsMockUtils.createMockOption(
        dsMockUtils.createMockClaimType(ClaimType.Jurisdiction)
      ),
    });

    const result = exemptionToTransferExemption(mockExemption);

    expect(result).toEqual({
      assetId,
      opType: StatType.Count,
      claimType: ClaimType.Jurisdiction,
    });
  });
});

describe('offChainFundingReceiptDetailsToMeshReceiptDetails', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  it('should convert off chain funding receipt details to mesh receipt details', () => {
    const context = dsMockUtils.getContextInstance();
    jest.spyOn(utilsInternalModule, 'assertAddressValid').mockImplementation();

    const expiresAt = new Date('2030/01/01');
    const fakeResult = 'fakeResult' as unknown as PolymeshPrimitivesStoFundraiserReceiptDetails;

    const mockReceiptDetails: OffChainFundingReceipt = {
      uid: new BigNumber(1),
      signer: 'someSigner',
      signature: {
        type: SignerKeyRingType.Sr25519,
        value: '0xsignature',
      },
      metadata: 'testMetadata',
      expiresAt,
    };

    when(context.createType)
      .calledWith('PolymeshPrimitivesStoFundraiserReceiptDetails', {
        uid: bigNumberToU64(mockReceiptDetails.uid, context),
        signer: stringToAccountId(mockReceiptDetails.signer as string, context),
        signature: signatureToMeshRuntimeMultiSignature(
          mockReceiptDetails.signature.type,
          mockReceiptDetails.signature.value,
          context
        ),
        expiresAt: dateToMoment(expiresAt, context),
        metadata: offChainMetadataToMeshReceiptMetadata(
          mockReceiptDetails.metadata as string,
          context
        ),
      })
      .mockReturnValue(fakeResult);

    const result = offChainFundingReceiptDetailsToMeshReceiptDetails(mockReceiptDetails, context);

    expect(result).toEqual(fakeResult);
  });
});

describe('claimTypeInputToMiddlewareClaimTypeDetails', () => {
  it('should return empty object when claimTypes is undefined or empty array', () => {
    let result = claimTypeInputToMiddlewareClaimTypeDetails();
    expect(result).toEqual({});
    result = claimTypeInputToMiddlewareClaimTypeDetails([]);
    expect(result).toEqual({});
  });

  it('should handle standard claim types', () => {
    const claimTypes: TrustedFor[] = [
      ClaimType.Accredited,
      ClaimType.Affiliate,
      ClaimType.Blocked,
      ClaimType.BuyLockup,
      ClaimType.CustomerDueDiligence,
      ClaimType.Exempted,
      ClaimType.Jurisdiction,
      ClaimType.KnowYourCustomer,
      ClaimType.SellLockup,
    ];

    const result = claimTypeInputToMiddlewareClaimTypeDetails(claimTypes);

    expect(result).toEqual({
      claimTypes: [
        ClaimTypeEnum.Accredited,
        ClaimTypeEnum.Affiliate,
        ClaimTypeEnum.Blocked,
        ClaimTypeEnum.BuyLockup,
        ClaimTypeEnum.CustomerDueDiligence,
        ClaimTypeEnum.Exempted,
        ClaimTypeEnum.Jurisdiction,
        ClaimTypeEnum.KnowYourCustomer,
        ClaimTypeEnum.SellLockup,
      ],
    });
    expect(result.customClaimTypeIds).toBeUndefined();
  });

  it('should handle custom claim types', () => {
    const customClaimTypeId1 = new BigNumber(123);
    const customClaimTypeId2 = new BigNumber(456);

    const claimTypes: TrustedFor[] = [
      { type: ClaimType.Custom, customClaimTypeId: customClaimTypeId1 },
      { type: ClaimType.Custom, customClaimTypeId: customClaimTypeId2 },
    ];

    const result = claimTypeInputToMiddlewareClaimTypeDetails(claimTypes);

    expect(result).toEqual({
      customClaimTypeIds: ['123', '456'],
    });
    expect(result.claimTypes).toBeUndefined();
  });

  it('should handle duplicate claim types by removing duplicates', () => {
    const customClaimTypeId = new BigNumber(123);

    const claimTypes: TrustedFor[] = [
      ClaimType.Accredited,
      ClaimType.Accredited,
      ClaimType.Blocked,
      ClaimType.Blocked,
      { type: ClaimType.Custom, customClaimTypeId },
      { type: ClaimType.Custom, customClaimTypeId },
      { type: ClaimType.Custom, customClaimTypeId: new BigNumber(1000) },
    ];

    const result = claimTypeInputToMiddlewareClaimTypeDetails(claimTypes);

    expect(result).toEqual({
      claimTypes: [ClaimTypeEnum.Accredited, ClaimTypeEnum.Blocked],
      customClaimTypeIds: ['123', '1000'],
    });
  });
});

describe('asset holder conversion helpers', () => {
  const did = '0x6ba7b8109dad11d180b400c04fd430c8';
  let context: Mocked<Context>;

  const stubMeshAssetHolderCreateTypes = (ctx: Mocked<Context>): void => {
    (ctx.createType as jest.Mock).mockImplementation((type: string, args?: string) => {
      if (type === 'PolymeshPrimitivesIdentityId') {
        return createMockIdentityId(args);
      }
      if (type === 'u64') {
        return dsMockUtils.createMockU64(new BigNumber(String(args)));
      }
      if (type === 'PolymeshPrimitivesIdentityIdPortfolioId') {
        return dsMockUtils.createMockPortfolioId();
      }
      if (type === 'PolymeshPrimitivesAssetAssetHolder') {
        return createMockAssetHolder();
      }
      if (type === 'AccountId') {
        return dsMockUtils.createMockAccountId(args);
      }
      return {};
    });
  };

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  describe('meshAssetHolderToAssetHolder', () => {
    it('should map a portfolio holder to a portfolio entity', () => {
      const rawPortfolioId = dsMockUtils.createMockPortfolioId({
        did: createMockIdentityId('holderDid'),
        kind: dsMockUtils.createMockPortfolioKind('Default'),
      });
      const raw = createMockAssetHolder({ Portfolio: rawPortfolioId });
      const result = meshAssetHolderToAssetHolder(raw, context);
      expect(result).toBeInstanceOf(DefaultPortfolio);
      expect((result as DefaultPortfolio).owner.did).toBe('holderDid');
    });

    it('should map an account holder to an Account', () => {
      const raw = createMockAssetHolder({
        Account: dsMockUtils.createMockAccountId(DUMMY_ACCOUNT_ID),
      });
      const result = meshAssetHolderToAssetHolder(raw, context);
      expect(result).toBeInstanceOf(Account);
      expect((result as Account).address).toBe(DUMMY_ACCOUNT_ID);
    });
  });

  describe('assetHolderLikeToAssetHolderId', () => {
    it('should map hex-prefixed strings through portfolioLikeToPortfolioId', () => {
      const result = assetHolderLikeToAssetHolderId(did);
      expect(result).toEqual({ did, number: undefined });
    });

    it('should return a plain string id when it is not hex', () => {
      expect(assetHolderLikeToAssetHolderId(DUMMY_ACCOUNT_ID)).toBe(DUMMY_ACCOUNT_ID);
    });

    it('should return an Account address', () => {
      const account = new Account({ address: DUMMY_ACCOUNT_ID }, context);
      expect(assetHolderLikeToAssetHolderId(account)).toBe(DUMMY_ACCOUNT_ID);
    });

    it('should map portfolio-like values', () => {
      const id = new BigNumber(2);
      expect(assetHolderLikeToAssetHolderId({ identity: 'portDid', id })).toEqual({
        did: 'portDid',
        number: id,
      });
    });
  });

  describe('assetHolderLikeToAssetHolder', () => {
    it('should map a non-hex string to an Account', () => {
      const result = assetHolderLikeToAssetHolder(DUMMY_ACCOUNT_ID, context);
      expect(result).toBeInstanceOf(Account);
      expect((result as Account).address).toBe(DUMMY_ACCOUNT_ID);
    });

    it('should map a hex string to a portfolio entity', () => {
      const result = assetHolderLikeToAssetHolder(did, context);
      expect(result).toBeInstanceOf(DefaultPortfolio);
    });

    it('should return the same Account instance', () => {
      const account = new Account({ address: DUMMY_ACCOUNT_ID }, context);
      expect(assetHolderLikeToAssetHolder(account, context)).toBe(account);
    });

    it('should map portfolio-like input to a portfolio entity', () => {
      const result = assetHolderLikeToAssetHolder(
        { identity: entityMockUtils.getIdentityInstance({ did: 'pDid' }), id: new BigNumber(3) },
        context
      );
      expect(result).toBeInstanceOf(NumberedPortfolio);
      expect((result as NumberedPortfolio).owner.did).toBe('pDid');
      expect((result as NumberedPortfolio).id).toEqual(new BigNumber(3));
    });
  });

  describe('assetHolderIdToMeshAssetHolder', () => {
    it('should map a hex DID string', () => {
      const mockContext = dsMockUtils.getContextInstance();
      stubMeshAssetHolderCreateTypes(mockContext);
      const result = assetHolderIdToMeshAssetHolder(did, mockContext);
      expect(result).toBeDefined();
      expect(mockContext.createType).toHaveBeenCalledWith(
        'PolymeshPrimitivesAssetAssetHolder',
        expect.objectContaining({ Portfolio: expect.anything() })
      );
    });

    it('should map a plain address string', () => {
      const mockContext = dsMockUtils.getContextInstance();
      stubMeshAssetHolderCreateTypes(mockContext);
      const result = assetHolderIdToMeshAssetHolder(DUMMY_ACCOUNT_ID, mockContext);
      expect(result).toBeDefined();
      expect(mockContext.createType).toHaveBeenCalledWith(
        'PolymeshPrimitivesAssetAssetHolder',
        expect.objectContaining({ Account: expect.anything() })
      );
    });

    it('should map a portfolio id object', () => {
      const mockContext = dsMockUtils.getContextInstance();
      stubMeshAssetHolderCreateTypes(mockContext);
      const portfolioId = { did: 'pid', number: new BigNumber(1) };
      const result = assetHolderIdToMeshAssetHolder(portfolioId, mockContext);
      expect(result).toBeDefined();
      expect(mockContext.createType).toHaveBeenCalledWith(
        'PolymeshPrimitivesAssetAssetHolder',
        expect.objectContaining({ Portfolio: expect.anything() })
      );
    });
  });

  describe('assetHolderToAssetHolderKind', () => {
    it('should map Account and portfolio variants', () => {
      const mockContext = dsMockUtils.getContextInstance();
      const fakeKind = 'kind' as unknown as PolymeshPrimitivesIdentityIdPortfolioKind;

      when(mockContext.createType)
        .calledWith('PolymeshPrimitivesAssetAssetHolderKind', 'Account')
        .mockReturnValue(fakeKind);
      expect(
        assetHolderToAssetHolderKind(
          new Account({ address: DUMMY_ACCOUNT_ID }, mockContext),
          mockContext
        )
      ).toBe(fakeKind);

      when(mockContext.createType)
        .calledWith('PolymeshPrimitivesAssetAssetHolderKind', 'DefaultPortfolio')
        .mockReturnValue(fakeKind);
      expect(
        assetHolderToAssetHolderKind(new DefaultPortfolio({ did: 'd' }, mockContext), mockContext)
      ).toBe(fakeKind);

      const numbered = new NumberedPortfolio({ did: 'd', id: new BigNumber(4) }, mockContext);
      const rawU64 = dsMockUtils.createMockU64(new BigNumber(4));
      when(mockContext.createType).calledWith('u64', '4').mockReturnValue(rawU64);
      when(mockContext.createType)
        .calledWith('PolymeshPrimitivesAssetAssetHolderKind', { UserPortfolio: rawU64 })
        .mockReturnValue(fakeKind);
      expect(assetHolderToAssetHolderKind(numbered, mockContext)).toBe(fakeKind);
    });
  });

  describe('assetHolderIdsToBtreeSet', () => {
    it('should create a BTreeSet of asset holders', () => {
      const mockContext = dsMockUtils.getContextInstance();
      const raw = createMockAssetHolder({
        Account: dsMockUtils.createMockAccountId(DUMMY_ACCOUNT_ID),
      });
      const fakeSet = {} as BTreeSet<PolymeshPrimitivesAssetAssetHolder>;
      when(mockContext.createType)
        .calledWith('BTreeSet<PolymeshPrimitivesAssetAssetHolder>', expect.anything())
        .mockReturnValue(fakeSet);
      expect(assetHolderIdsToBtreeSet([raw, raw], mockContext)).toBe(fakeSet);
    });

    it('should keep each holder once, comparing real codec values', () => {
      // mocks are plain objects, so they don't show how real codecs compare
      const registry = new TypeRegistry();
      registry.register({
        PolymeshPrimitivesIdentityId: '[u8; 32]',
        PolymeshPrimitivesIdentityIdPortfolioKind: { _enum: { Default: 'Null', User: 'u64' } },
        PolymeshPrimitivesIdentityIdPortfolioId: {
          did: 'PolymeshPrimitivesIdentityId',
          kind: 'PolymeshPrimitivesIdentityIdPortfolioKind',
        },
        PolymeshPrimitivesAssetAssetHolder: {
          _enum: { Portfolio: 'PolymeshPrimitivesIdentityIdPortfolioId', Account: 'AccountId32' },
        },
      });
      const registryContext = {
        createType: registry.createType.bind(registry),
      } as unknown as Context;
      const createHolder = (value: unknown): PolymeshPrimitivesAssetAssetHolder =>
        registry.createType<PolymeshPrimitivesAssetAssetHolder>(
          'PolymeshPrimitivesAssetAssetHolder',
          value
        );

      const firstDid = `0x${'01'.repeat(32)}`;
      const otherDid = `0x${'02'.repeat(32)}`;
      const holders = [
        { Portfolio: { did: firstDid, kind: 'Default' } },
        { Portfolio: { did: firstDid, kind: { User: 1 } } },
        { Portfolio: { did: firstDid, kind: { User: 2 } } },
        { Portfolio: { did: otherDid, kind: 'Default' } },
        { Account: `0x${'03'.repeat(32)}` },
        { Account: `0x${'04'.repeat(32)}` },
      ];

      const result = assetHolderIdsToBtreeSet(
        [...holders, ...holders].map(createHolder),
        registryContext
      );

      expect([...result].map(holder => holder.toHex())).toEqual(
        holders.map(holder => createHolder(holder).toHex())
      );
    });
  });
});

describe('meshNftOwnerStatusToNftOwnerStatus', () => {
  it('should convert PolymeshPrimitivesNftNftOwnerStatus to NftOwnerStatus', () => {
    let rawStatus = dsMockUtils.createMockNftOwnerStatus(NftOwnerStatus.NotOwned);
    let result = meshNftOwnerStatusToNftOwnerStatus(rawStatus);
    expect(result).toBe(NftOwnerStatus.NotOwned);

    rawStatus = dsMockUtils.createMockNftOwnerStatus(NftOwnerStatus.Owner);
    result = meshNftOwnerStatusToNftOwnerStatus(rawStatus);
    expect(result).toBe(NftOwnerStatus.Owner);

    rawStatus = dsMockUtils.createMockNftOwnerStatus(NftOwnerStatus.OwnerLocked);
    result = meshNftOwnerStatusToNftOwnerStatus(rawStatus);
    expect(result).toBe(NftOwnerStatus.OwnerLocked);
  });

  it('should throw an error if an unknown status is provided', () => {
    const rawStatus = dsMockUtils.createMockNftOwnerStatus('Unknown' as unknown as NftOwnerStatus); // NOSONAR

    expect(() => meshNftOwnerStatusToNftOwnerStatus(rawStatus)).toThrow(
      'Unsupported Nft Owner Status. Please contact the Polymesh team'
    );
  });
});

describe('fundDetailsToMeshFund', () => {
  let mockContext: Mocked<Context>;

  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  it('should convert Fungible fund details to PolymeshPrimitivesPortfolioFund', () => {
    const rawFundDescription =
      'rawFungibleDescription' as unknown as PolymeshPrimitivesPortfolioFundDescription;
    const rawFund = 'rawFund' as unknown as PolymeshPrimitivesPortfolioFund;
    const rawAssetId = dsMockUtils.createMockAssetId('0x1234');
    const amount = dsMockUtils.createMockU128(new BigNumber(100));

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesPortfolioFundDescription', {
        Fungible: { assetId: rawAssetId, amount },
      })
      .mockReturnValue(rawFundDescription);

    when(mockContext.createType)
      .calledWith(
        'PolymeshPrimitivesPortfolioFund',
        expect.objectContaining({
          description: rawFundDescription,
        })
      )
      .mockReturnValue(rawFund);

    const result = fundDetailsToMeshFund({ assetId: rawAssetId, amount }, 'someMemo', mockContext);

    expect(result).toBe(rawFund);
  });

  it('should convert NonFungible fund details to PolymeshPrimitivesPortfolioFund', () => {
    const rawFundDescription =
      'rawNonFungibleDescription' as unknown as PolymeshPrimitivesPortfolioFundDescription;
    const rawFund = 'rawFund' as unknown as PolymeshPrimitivesPortfolioFund;
    const nfts = dsMockUtils.createMockNfts({
      assetId: dsMockUtils.createMockAssetId('0x1234'),
      ids: [dsMockUtils.createMockU64(new BigNumber(1))],
    });

    when(mockContext.createType)
      .calledWith('PolymeshPrimitivesPortfolioFundDescription', {
        NonFungible: nfts,
      })
      .mockReturnValue(rawFundDescription);

    when(mockContext.createType)
      .calledWith(
        'PolymeshPrimitivesPortfolioFund',
        expect.objectContaining({
          description: rawFundDescription,
        })
      )
      .mockReturnValue(rawFund);

    const result = fundDetailsToMeshFund(nfts, undefined, mockContext);

    expect(result).toBe(rawFund);
  });
});

describe('middlewareDistributionPaymentToReceivedDistributionPayment', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const payment = {
    targetId: 'someDid',
    amount: '10000000',
    amountAfterTax: '9000000',
    tax: '100000',
    createdEvent: {
      eventIdx: 4,
      block: { blockId: 5, hash: 'someHash', datetime: '2024-02-03T04:05:06' },
    },
    distribution: {
      assetId: '0x12341234123412341234123412341234',
      localId: 3,
      currencyId: '0x56785678567856785678567856785678',
      perShare: '2500000',
      paymentAt: '1700000000000',
      expiresAt: '1800000000000',
      portfolioId: 'agentDid/2',
      currency: { ticker: 'USDC' },
      portfolio: { name: 'Dividends' },
    },
  } as unknown as MiddlewareDistributionPayment;

  it('should convert a payment with the terms of its distribution', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareDistributionPaymentToReceivedDistributionPayment(payment, context);

    expect(result.blockNumber).toEqual(new BigNumber(5));
    expect(result.blockHash).toBe('someHash');
    expect(result.date).toEqual(new Date('2024-02-03T04:05:06Z'));
    expect(result.eventIndex).toEqual(new BigNumber(4));
    expect(result.target.did).toBe('someDid');
    expect(result.amount).toEqual(new BigNumber(10));
    expect(result.amountAfterTax).toEqual(new BigNumber(9));
    expect(result.withheldTax).toEqual(new BigNumber(10));
    expect(result.asset.id).toBe('12341234-1234-1234-1234-123412341234');
    expect(result.distributionId).toEqual(new BigNumber(3));
    expect(result.currency).toBe('56785678-5678-5678-5678-567856785678');
    expect(result.currencyTicker).toBe('USDC');
    expect(result.originName).toBe('Dividends');
    expect(result.perShare).toEqual(new BigNumber(2.5));
    expect(result.origin.owner.did).toBe('agentDid');
    expect((result.origin as NumberedPortfolio).id).toEqual(new BigNumber(2));
    expect(result.paymentDate).toEqual(new Date(1700000000000));
    expect(result.expiryDate).toEqual(new Date(1800000000000));
  });

  it('should give a null expiry for a distribution that never expires', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareDistributionPaymentToReceivedDistributionPayment(
      {
        ...payment,
        distribution: { ...payment.distribution!, expiresAt: '253402194600000' },
      },
      context
    );

    expect(result.expiryDate).toBeNull();
  });

  it.each([
    [{ ticker: null }, { name: '' }],
    [null, null],
  ])('should give a null ticker and origin name when there is none', (currency, portfolio) => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareDistributionPaymentToReceivedDistributionPayment(
      {
        ...payment,
        distribution: { ...payment.distribution!, currency, portfolio },
      } as unknown as MiddlewareDistributionPayment,
      context
    );

    expect(result.currencyTicker).toBeNull();
    expect(result.originName).toBeNull();
  });

  it('should throw if the payment has no distribution', () => {
    const context = dsMockUtils.getContextInstance();

    expect(() =>
      middlewareDistributionPaymentToReceivedDistributionPayment(
        { ...payment, distribution: null } as unknown as MiddlewareDistributionPayment,
        context
      )
    ).toThrow('The middleware returned a distribution payment with no distribution');
  });
});

describe('middlewareStakingEventToStakingReward', () => {
  beforeAll(() => {
    dsMockUtils.initMocks();
  });

  afterEach(() => {
    dsMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
  });

  const reward = {
    stashId: 'stashAddress',
    identityId: 'someDid',
    amount: '2500000',
    eraIndex: 42,
    validatorId: 'validatorAddress',
    rewardDestinationAccountId: 'payeeAddress',
    createdEvent: {
      eventIdx: 7,
      block: { blockId: 100, hash: 'someHash', datetime: '2024-02-03T04:05:06' },
    },
  } as unknown as MiddlewareStakingEvent;

  it('should convert a staking reward', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareStakingEventToStakingReward(reward, context);

    expect(result.blockNumber).toEqual(new BigNumber(100));
    expect(result.blockHash).toBe('someHash');
    expect(result.blockDate).toEqual(new Date('2024-02-03T04:05:06Z'));
    expect(result.eventIndex).toEqual(new BigNumber(7));
    expect(result.stash.address).toBe('stashAddress');
    expect(result.identity!.did).toBe('someDid');
    expect(result.amount).toEqual(new BigNumber(2.5));
    expect(result.era).toEqual(new BigNumber(42));
    expect(result.validator!.address).toBe('validatorAddress');
    expect(result.payee!.address).toBe('payeeAddress');
  });

  it('should give null for what the middleware does not know', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareStakingEventToStakingReward(
      {
        ...reward,
        identityId: null,
        eraIndex: null,
        validatorId: null,
        rewardDestinationAccountId: null,
      } as unknown as MiddlewareStakingEvent,
      context
    );

    expect(result.identity).toBeNull();
    expect(result.era).toBeNull();
    expect(result.validator).toBeNull();
    expect(result.payee).toBeNull();
  });

  it('should read era 0 as an era', () => {
    const context = dsMockUtils.getContextInstance();

    const result = middlewareStakingEventToStakingReward(
      { ...reward, eraIndex: 0 } as unknown as MiddlewareStakingEvent,
      context
    );

    expect(result.era).toEqual(new BigNumber(0));
  });

  it('should throw if the reward has no stash or no amount', () => {
    const context = dsMockUtils.getContextInstance();
    const message = 'The middleware returned a staking reward with no stash or no amount';

    expect(() =>
      middlewareStakingEventToStakingReward(
        { ...reward, stashId: null } as unknown as MiddlewareStakingEvent,
        context
      )
    ).toThrow(message);
    expect(() =>
      middlewareStakingEventToStakingReward(
        { ...reward, amount: null } as unknown as MiddlewareStakingEvent,
        context
      )
    ).toThrow(message);
  });
});

describe('middlewareBallotToCorporateBallotDetails', () => {
  it('should give an empty title and no motions when the middleware has none', () => {
    const { meta } = middlewareBallotToCorporateBallotDetails({
      startDate: '2026-05-01T00:00:00',
      endDate: '2026-07-01T00:00:00',
      meta: null,
      rcv: false,
    } as unknown as MiddlewareCorporateBallot);

    expect(meta).toEqual({ title: '', motions: [] });
  });
});
