import { isNoIdentityTx } from '~/base/utils';
import { TX_GROUP_TO_TAGS_MAP, TxTag, TxTags, UNGROUPED_PERMISSIONABLE_TX_TAGS } from '~/types';
import { isPermissionable } from '~/utils';

/**
 * Every transaction in `polymesh-types` that the chain runs without looking at the permissions of the
 *   key that signs it, by pallet. This includes what is only for governance, for the primary key or
 *   for validators, and what no longer exists on the chain.
 *
 * When a new version of `polymesh-types` makes these tests fail, find each new transaction in the
 *   chain's source. The comment at the top of `txGroupConstants.ts` says which checks look at
 *   permissions. A transaction with such a check goes in a group (or in
 *   `UNGROUPED_PERMISSIONABLE_TX_TAGS`), any other goes here. Then update `TX_GROUPS_SPEC_VERSION`.
 */
const NOT_PERMISSIONABLE: Record<string, string> = {
  system:
    'fillBlock remark setHeapPages setCode setCodeWithoutChecks setChangesTrieConfig setStorage killStorage killPrefix remarkWithEvent placeholderFillBlock authorizeUpgrade authorizeUpgradeWithoutChecks applyAuthorizedUpgrade',
  babe: 'reportEquivocation reportEquivocationUnsigned planConfigChange',
  timestamp: 'set',
  indices: 'claim transfer free forceTransfer freeze pokeDeposit',
  authorship: 'setUncles',
  balances:
    'transfer transferWithMemo depositBlockRewardReserveBalance setBalance forceTransfer burnAccountBalance transferAllowDeath transferKeepAlive transferAll forceUnreserve upgradeAccounts forceSetBalance forceAdjustTotalIssuance burn',
  identity:
    'invalidateCddClaims removeSecondaryKeys acceptPrimaryKey changeCddRequirementForMkRotation joinIdentityAsKey leaveIdentityAsKey setPermissionToSigner legacySetPermissionToSigner freezeSecondaryKeys unfreezeSecondaryKeys addSecondaryKeysWithAuthorization addInvestorUniquenessClaim gcAddCddClaim gcRevokeCddClaim addInvestorUniquenessClaimV2 rotatePrimaryKeyToSecondary removeSecondaryKeysOld placeholderLegacySetPermissionToSigner addSecondaryKeysWithAuthorizationOld setSecondaryKeyPermissions createChildIdentity createChildIdentities unlinkChildIdentity selfRegisterDid',
  cddServiceProviders:
    'setActiveMembersLimit disableMember addMember removeMember swapMember resetMembers abdicateMembership',
  polymeshCommittee: 'setVoteThreshold setReleaseCoordinator setExpiresAfter',
  committeeMembership:
    'setActiveMembersLimit disableMember addMember removeMember swapMember resetMembers abdicateMembership',
  technicalCommittee: 'setVoteThreshold setReleaseCoordinator setExpiresAfter',
  technicalCommitteeMembership:
    'setActiveMembersLimit disableMember addMember removeMember swapMember resetMembers abdicateMembership',
  upgradeCommittee: 'setVoteThreshold setReleaseCoordinator setExpiresAfter',
  upgradeCommitteeMembership:
    'setActiveMembersLimit disableMember addMember removeMember swapMember resetMembers abdicateMembership',
  multiSig:
    'createOrApproveProposalAsIdentity createOrApproveProposalAsKey createProposalAsIdentity createProposalAsKey approveAsIdentity approveAsKey rejectAsIdentity rejectAsKey acceptMultisigSignerAsIdentity acceptMultisigSignerAsKey addMultisigSigner removeMultisigSigner addMultisigSignersViaCreator removeMultisigSignersViaCreator changeSigsRequired makeMultisigSigner makeMultisigPrimary executeScheduledProposal makeMultisigSecondary changeSigsRequiredViaCreator removeCreatorControls createProposal approve reject acceptMultisigSigner addMultisigSigners removeMultisigSigners addMultisigSignersViaAdmin removeMultisigSignersViaAdmin changeSigsRequiredViaAdmin addAdmin removeAdminViaAdmin removePayer removePayerViaPayer approveJoinIdentity joinIdentity removeAdmin',
  bridge:
    'changeController changeAdmin changeTimelock freeze unfreeze changeBridgeLimit changeBridgeExempted forceHandleBridgeTx batchProposeBridgeTx proposeBridgeTx handleBridgeTx freezeTxs unfreezeTxs handleScheduledBridgeTx addFreezeAdmin removeFreezeAdmin removeTxs',
  staking:
    'bond bondExtra unbond withdrawUnbonded validate nominate chill setPayee setController setValidatorCount increaseValidatorCount scaleValidatorCount addPermissionedValidator removePermissionedValidator validateCddExpiryNominators setCommissionCap setMinBondThreshold forceNoEras forceNewEra setInvulnerables forceUnstake forceNewEraAlways cancelDeferredSlash payoutStakers rebond setHistoryDepth reapStash submitElectionSolution submitElectionSolutionUnsigned payoutStakersBySystem changeSlashingAllowedFor updatePermissionedValidatorIntendedCount chillFromGovernance kick setStakingConfigs chillOther forceApplyMinCommission setMinCommission payoutStakersByPage updatePayee deprecateControllerBatch restoreLedger migrateCurrency manualSlash',
  session: 'setKeys purgeKeys',
  grandpa: 'reportEquivocation reportEquivocationUnsigned noteStalled',
  imOnline: 'heartbeat',
  sudo: 'sudo sudoUncheckedWeight setKey sudoAs removeKey',
  asset:
    'registerTicker claimClassicTicker reserveClassicTicker registerAssetMetadataGlobalType redeemFromPortfolio exemptTickerAffirmation removeTickerAffirmationExemption preApproveTicker removeTickerPreApproval exemptAssetAffirmation removeAssetAffirmationExemption updateGlobalMetadataSpec',
  checkpoint: 'setSchedulesMaxComplexity',
  corporateAction: 'setMaxDetailsLength',
  pips: 'setPruneHistoricalPips setMinProposalDeposit setDefaultEnactmentPeriod setPendingPipExpiry setMaxPipSkipCount setActivePipLimit approveCommitteeProposal rejectProposal pruneProposal enactSnapshotResults executeScheduledPip expireScheduledPip',
  portfolio: 'movePortfolioFundsV2',
  protocolFee: 'changeCoefficient changeBaseFee',
  scheduler:
    'schedule cancel scheduleNamed cancelNamed scheduleAfter scheduleNamedAfter setRetry setRetryNamed cancelRetry cancelRetryNamed',
  settlement:
    'withdrawAffirmation claimReceipt unclaimReceipt changeReceiptValidity executeScheduledInstruction rescheduleInstruction addInstructionWithMemo addAndAffirmInstructionWithMemo placeholderClaimReceipt placeholderUnclaimReceipt addInstructionWithMemoV2 addAndAffirmInstructionWithMemoV2 affirmInstructionV2 withdrawAffirmationV2 rejectInstructionV2 executeScheduledInstructionV2 placeholderAddInstruction placeholderAddAndAffirmInstruction placeholderAffirmInstruction placeholderWithdrawAffirmation placeholderRejectInstruction placeholderAddInstructionWithMemo placeholderAddAndAffirmInstructionWithMemo executeScheduledInstructionV3 withdrawAffirmationWithCount withdrawAffirmationAsMediator',
  statistics: 'addTransferManager removeTransferManager addExemptedEntities removeExemptedEntities',
  treasury: 'disbursement',
  utility:
    'batch batchAtomic batchOptimistic relayTx batchAll dispatchAs forceBatch withWeight batchOld asDerivative',
  relayer:
    'setPayingKey acceptPayingKey removePayingKey updatePolyxLimit increasePolyxLimit decreasePolyxLimit approveSubsidy revokeSubsidy acceptSubsidy removeSubsidy relayTx',
  rewards: 'claimItnReward setItnRewardStatus',
  testUtils: 'registerDid mockCddRegisterDid getMyDid getCddOf',
  polymeshContracts:
    'call instantiateWithCode instantiate uploadCode removeCode instantiateWithCodePerms instantiateWithHashPerms updateCallRuntimeWhitelist instantiateWithCodeAsPrimaryKey instantiateWithHashAsPrimaryKey upgradeApi',
  preimage: 'notePreimage unnotePreimage requestPreimage unrequestPreimage ensureUpdated',
  contracts:
    'call instantiateWithCode instantiate uploadCode removeCode callOldWeight instantiateWithCodeOldWeight instantiateOldWeight setCode migrate',
  stateTrieMigration:
    'controlAutoMigration continueMigrate migrateCustomTop migrateCustomChild setSignedMaxLimits forceSetProgress',
  electionProviderMultiPhase:
    'submitUnsigned setMinimumUntrustedScore setEmergencyElectionResult submit governanceFallback',
  transactionPayment: 'setDisableFees',
  validators:
    'addPermissionedValidator removePermissionedValidator payoutStakersBySystem changeSlashingAllowedFor updatePermissionedValidatorIntendedCount chillFromGovernance setCommissionCap',
  didRegistrars:
    'setActiveMembersLimit disableMember addMember removeMember swapMember resetMembers abdicateMembership',
  polymeshTransactionPayment: 'setDisableFees',
  beefy:
    'reportDoubleVoting reportDoubleVotingUnsigned setNewGenesis reportForkVoting reportForkVotingUnsigned reportFutureBlockVoting reportFutureBlockVotingUnsigned',
  revive:
    'ethTransact call instantiate instantiateWithCode ethInstantiateWithCode ethCall ethSubstrateCall uploadCode removeCode setCode mapAccount unmapAccount dispatchAsFallbackAccount',
  multiBlockMigrations: 'forceSetCursor forceSetActiveCursor forceOnboardMbms clearHistoric',
  confidentialAssets:
    'createSettlement senderAffirmation receiverAffirmation mediatorAffirmation senderUpdateCounter senderRevertAffirmation receiverRevertAffirmation receiverClaim batchedSettlement submitBatchedProofs relayerSubmitBatchedProofs executeInstantSettlement instantSenderAffirmation instantReceiverAffirmation setRequiredClaim removeRequiredClaim',
  workerModules:
    'registerProtocol uploadProtocolModuleCode uploadProtocolModuleContext uploadProtocolModuleConfig',
  workerTesting: 'testVersion setProtocolVersion setEnableWorkSession submitWorkRequest',
};

describe('transaction groups', () => {
  const allTags: string[] = Object.values(TxTags).flatMap(tags => Object.values(tags));
  const groupedTags: string[] = Object.values(TX_GROUP_TO_TAGS_MAP).flat();
  const permissionable = [...groupedTags, ...UNGROUPED_PERMISSIONABLE_TX_TAGS];
  const notPermissionable = Object.entries(NOT_PERMISSIONABLE).flatMap(([pallet, names]) =>
    names.split(' ').map(name => `${pallet}.${name}`)
  );

  it('should account for every transaction in polymesh-types', () => {
    const known = new Set([...permissionable, ...notPermissionable]);

    expect(allTags.filter(tag => !known.has(tag))).toEqual([]);
  });

  it('should not name a transaction that polymesh-types does not have', () => {
    const existing = new Set(allTags);

    expect([...permissionable, ...notPermissionable].filter(tag => !existing.has(tag))).toEqual([]);
  });

  it('should keep the lists apart', () => {
    const grouped = new Set(groupedTags);

    expect(UNGROUPED_PERMISSIONABLE_TX_TAGS.filter(tag => grouped.has(tag))).toEqual([]);
    expect(notPermissionable.filter(tag => permissionable.includes(tag))).toEqual([]);
  });

  it('should ask for no permission where the chain asks for no Identity', () => {
    const noIdentityTags = (allTags as TxTag[]).filter(isNoIdentityTx);

    expect(noIdentityTags).not.toEqual([]);
    expect(noIdentityTags.filter(isPermissionable)).toEqual([]);
  });

  it('should tell which transactions need a permission', () => {
    expect(isPermissionable(TxTags.asset.Issue)).toBe(true);
    expect(isPermissionable(TxTags.nft.SetNftsFrozen)).toBe(true);
    // in no group
    expect(isPermissionable(TxTags.pips.Vote)).toBe(true);
    // anyone can send POLYX, and only a primary key can remove a secondary one
    expect(isPermissionable(TxTags.balances.TransferWithMemo)).toBe(false);
    expect(isPermissionable(TxTags.identity.RemoveSecondaryKeys)).toBe(false);
  });
});
