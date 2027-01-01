import { ISubmittableResult } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import { isEqual } from 'lodash';

import { getMissingPortfolioPermissions } from '~/api/entities/Account/helpers';
import {
  Account,
  AuthorizationRequest,
  BaseAsset,
  Checkpoint,
  CheckpointSchedule,
  Context,
  CustomPermissionGroup,
  DefaultPortfolio,
  Identity,
  Instruction,
  KnownPermissionGroup,
  Nft,
  NumberedPortfolio,
  PolymeshError,
  TickerReservation,
  Venue,
} from '~/internal';
import {
  AssetHolder,
  AssetHolderId,
  AssetHolderLike,
  Authorization,
  AuthorizationType,
  Condition,
  ConditionTarget,
  ConditionType,
  ErrorCode,
  GenericAuthorizationData,
  InputCondition,
  InputTaxWithholding,
  InstructionAffirmationOperation,
  InstructionDetails,
  InstructionFungibleLeg,
  InstructionNftLeg,
  InstructionStatus,
  InstructionType,
  PermissionedAccount,
  PermissionGroupType,
  Permissions,
  PortfolioId,
  PortfolioLike,
  Signer,
  TickerReservationStatus,
  TransactionPermissions,
  TxTag,
} from '~/types';
import {
  assetHolderLikeToAssetHolder,
  assetHolderLikeToAssetHolderId,
  assetIdToString,
  assetToMeshAssetId,
  bigNumberToU64,
  boolToBoolean,
  signerToSignerValue,
  signerValueToSignatory,
  stringToAccountId,
  u32ToBigNumber,
  u64ToBigNumber,
} from '~/utils/conversion';
import {
  areNftsFrozen,
  asAsset,
  asBaseAsset,
  asIdentity,
  asNftId,
  filterEventRecords,
  getHolderFreezeStatus,
} from '~/utils/internal';

/**
 * @hidden
 *
 * Once its end block is reached, the chain no longer takes an affirmation of a `SettleOnBlock`
 *   Instruction. It still takes a rejection, which is what releases the assets already affirmed
 */
export async function assertInstructionValid(
  instruction: Instruction,
  operation: InstructionAffirmationOperation,
  context: Context
): Promise<void> {
  const details = await instruction.detailsFromChain();
  const { status, type } = details;

  if (status === InstructionStatus.Success || status === InstructionStatus.Rejected) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The Instruction has already been executed',
    });
  }

  const isRejection =
    operation === InstructionAffirmationOperation.Reject ||
    operation === InstructionAffirmationOperation.RejectAsMediator;

  if (type === InstructionType.SettleOnBlock && !isRejection) {
    const latestBlock = await context.getLatestBlock();
    const { endBlock } = details;

    if (latestBlock.gte(endBlock)) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The Instruction cannot be modified; it has already reached its end block',
        data: {
          currentBlock: latestBlock,
          endBlock,
        },
      });
    }
  }
}

/**
 * @hidden
 */
function assertInstructionIsNotPruned(status: InstructionStatus): void {
  if (status === InstructionStatus.Success || status === InstructionStatus.Rejected) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The Instruction has already been executed',
      data: {
        currentStatus: status,
      },
    });
  }
}

/**
 * @hidden
 *
 * The chain's `AssetHolderKind::Account` carries no address: it always means the Account the call
 *   runs as (the MultiSig, for one of its signers). Redeeming from any other Account would check
 *   that Account's balance and then burn from the caller's
 */
export async function assertRedeemsFromActingAccount(
  fromAccount: Account,
  context: Context
): Promise<void> {
  const actingAccount = await context.getActingAccount();

  if (!actingAccount.isEqual(fromAccount)) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Assets can only be redeemed from the Account that sends the transaction',
      data: {
        fromAccount: fromAccount.address,
        actingAccount: actingAccount.address,
      },
    });
  }
}

/**
 * @hidden
 */
export async function assertInstructionValidForManualExecution(
  details: InstructionDetails,
  context: Context
): Promise<void> {
  const { status, type } = details;

  assertInstructionIsNotPruned(status);

  // a locked instruction is executed by one of its mediators, whatever the block
  if (status === InstructionStatus.LockedForExecution) {
    return;
  }

  if (type === InstructionType.SettleAfterLock && status !== InstructionStatus.Failed) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: `An Instruction of type '${type}' must be locked before it can be executed`,
    });
  }

  if (type !== InstructionType.SettleManual && status !== InstructionStatus.Failed) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: `You cannot manually execute settlement of type '${type}'`,
    });
  }

  if (type === InstructionType.SettleManual) {
    const latestBlock = await context.getLatestBlock();
    const { endAfterBlock } = details;
    if (latestBlock.lt(endAfterBlock)) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The Instruction cannot be executed until the specified end after block',
        data: {
          currentBlock: latestBlock,
          endAfterBlock,
        },
      });
    }
  }
}

/**
 * @hidden
 *
 * Whether the issuer of an Authorization Request pays the fee when its target Account rejects it
 *
 * The chain looks for the payer of such a removal among the valid requests only. For one that has
 *   expired, that has no tries left, or that it has marked as outdated (all those a key was offered
 *   before it was removed from an Identity or a MultiSig), it finds none and refuses the
 *   transaction, so the target has to pay
 */
export async function issuerPaysForRejection(
  authRequest: AuthorizationRequest,
  context: Context
): Promise<boolean> {
  if (authRequest.isExpired()) {
    return false;
  }

  const { target, authId } = authRequest;

  const { identity } = context.polymeshApi.query;
  const rawSignatory = signerValueToSignatory(signerToSignerValue(target), context);

  const [isOutdated, rawAuthorization] = await Promise.all([
    authRequest.isOutdated(),
    identity.authorizations(rawSignatory, bigNumberToU64(authId, context)),
  ]);

  const hasNoTriesLeft =
    rawAuthorization.isSome && u32ToBigNumber(rawAuthorization.unwrap().count).isZero();

  return !isOutdated && !hasNoTriesLeft;
}

/**
 * @hidden
 */
export function assertInstructionValidForLocking(details: InstructionDetails): void {
  const { status, type } = details;

  assertInstructionIsNotPruned(status);

  if (type !== InstructionType.SettleAfterLock) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: `You cannot lock instruction of type '${type}'`,
    });
  }
}

/**
 * @hidden
 */
export function assertInstructionValidForUnlocking(details: InstructionDetails): void {
  const { status } = details;

  assertInstructionIsNotPruned(status);

  if (status !== InstructionStatus.LockedForExecution) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The Instruction is not locked for execution',
      data: {
        currentStatus: status,
      },
    });
  }
}

/**
 * @hidden
 *
 * Throw if the connected chain has no extrinsic for `tag`. For a procedure whose extrinsic was
 *   added in a later runtime than the oldest the SDK supports, so that an older chain refuses it
 *   with a clear error rather than failing to find the extrinsic
 *
 * @param sinceVersion - the first Polymesh release with the extrinsic, reported in the error
 *
 * @note this reads the chain's metadata, not its spec version, so it is also right for a runtime
 *   that is not on the public release line
 */
export function assertTxSupported(tag: TxTag, sinceVersion: string, context: Context): void {
  const [section, method] = tag.split('.') as [string, string];
  const { tx } = context.polymeshApi;

  if (!tx[section]?.[method]) {
    throw new PolymeshError({
      code: ErrorCode.NotSupported,
      message: `The connected chain does not support "${tag}", which requires Polymesh ${sinceVersion} or later`,
      data: { tag, specVersion: context.specVersion },
    });
  }
}

/**
 * @hidden
 */
export async function assertPortfolioExists(
  portfolioId: PortfolioId,
  context: Context
): Promise<void> {
  const { did, number } = portfolioId;

  if (number) {
    const numberedPortfolio = new NumberedPortfolio({ did, id: number }, context);
    const exists = await numberedPortfolio.exists();

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: "The Portfolio doesn't exist",
        data: {
          did,
          portfolioId: number,
        },
      });
    }
  }
}

/**
 * @hidden
 */
export async function assertAssetHolderExists(
  assetHolderId: AssetHolderId,
  context: Context
): Promise<void> {
  if (typeof assetHolderId !== 'string') {
    await assertPortfolioExists(assetHolderId, context);
  }
}

/**
 * @hidden
 *
 * The chain's `AssetHolderKind::Account` carries no address: it always means the Account the call
 *   runs as (the MultiSig, for one of its signers). Issuing to any other Account would deliver to
 *   the caller's instead
 */
export async function assertIssuedToActingAccount(
  account: string,
  context: Context
): Promise<void> {
  const { address: actingAccount } = await context.getActingAccount();

  if (account !== actingAccount) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message:
        'Assets can only be issued to the Account the transaction runs as, the MultiSig for one of its signers',
      data: { account, actingAccount },
    });
  }
}

/**
 * @hidden
 */
export async function assertVenueExists(venueId: BigNumber, context: Context): Promise<void> {
  const venue = new Venue({ id: venueId }, context);
  const exists = await venue.exists();

  if (!exists) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: "The Venue doesn't exist",
      data: {
        venueId,
      },
    });
  }
}

/**
 * @hidden
 */
export function assertSecondaryAccounts(
  accounts: Account[],
  secondaryAccounts: PermissionedAccount[]
): void {
  const addresses = accounts.map(({ address }) => address);
  const secondaryAddresses = secondaryAccounts.map(({ account: { address } }) => address);
  const notInTheList = addresses.filter(address => !secondaryAddresses.includes(address));

  if (notInTheList.length) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'One of the Accounts is not a secondary Account for the Identity',
      data: {
        missing: notInTheList,
      },
    });
  }
}

/**
 * @hidden
 *
 * Assert that the chain would let every Account leave its Identity. It keeps count of the Assets with a
 *   balance and the NFTs each one holds, and of the validators it runs, and refuses while there are any
 */
export async function assertAccountsNotInUse(accounts: Account[], context: Context): Promise<void> {
  const rawCounts = await context.polymeshApi.query.identity.accountKeyRefCount.multi(
    accounts.map(({ address }) => stringToAccountId(address, context))
  );

  const inUse = accounts.filter((_, index) => !rawCounts[index]!.isZero());

  if (inUse.length) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message:
        "An Account can't be removed from its Identity while it holds Assets or NFTs, or runs a validator",
      data: { accounts: inUse.map(({ address }) => address) },
    });
  }
}

/**
 * @hidden
 */
export function assertDistributionOpen(paymentDate: Date, expiryDate: Date | null): void {
  const now = new Date();

  if (paymentDate > now) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: "The Distribution's payment date hasn't been reached",
      data: { paymentDate },
    });
  }

  if (expiryDate && expiryDate < now) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The Distribution has already expired',
      data: {
        expiryDate,
      },
    });
  }
}

/**
 * @hidden
 */
export function assertCaTaxWithholdingsValid(
  taxWithholdings: InputTaxWithholding[],
  context: Context
): void {
  const { maxDidWhts } = context.polymeshApi.consts.corporateAction;

  const maxWithholdingEntries = u32ToBigNumber(maxDidWhts);

  if (maxWithholdingEntries.lt(taxWithholdings.length)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Too many tax withholding entries',
      data: {
        maxWithholdingEntries,
      },
    });
  }

  const didSet = new Set();

  for (const { identity } of taxWithholdings) {
    const did = asIdentity(identity, context).did;

    if (didSet.has(did)) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'Identity included more than once in the tax withholding list',
        data: {
          identity,
        },
      });
    }

    didSet.add(did);
  }
}

/**
 * @hidden
 */
export async function assertCaCheckpointValid(
  checkpoint: Checkpoint | CheckpointSchedule | Date
): Promise<void> {
  if (checkpoint instanceof Date) {
    if (checkpoint <= new Date()) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'Checkpoint date must be in the future',
      });
    }
  } else {
    const exists = await checkpoint.exists();

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message:
          checkpoint instanceof Checkpoint
            ? "Checkpoint doesn't exist"
            : "Checkpoint Schedule doesn't exist",
      });
    }
  }
}

/**
 * @hidden
 */
export async function assertDistributionDatesValid(
  checkpoint: CheckpointSchedule | Date,
  paymentDate: Date,
  expiryDate: Date | null
): Promise<void> {
  let checkpointDate: Date;

  await assertCaCheckpointValid(checkpoint);

  if (checkpoint instanceof Date) {
    checkpointDate = checkpoint;
  } else {
    ({ nextCheckpointDate: checkpointDate } = await checkpoint.details());
  }

  if (paymentDate <= checkpointDate) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Payment date must be after the Checkpoint date',
    });
  }

  if (expiryDate && expiryDate < checkpointDate) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Expiry date must be after the Checkpoint date',
    });
  }
}

/**
 * @hidden
 */
export function isFullGroupType(group: KnownPermissionGroup | CustomPermissionGroup): boolean {
  return group instanceof KnownPermissionGroup && group.type === PermissionGroupType.Full;
}

/**
 * @hidden
 *
 * @note based on the complexity calculation done by the chain
 * @note conditions have already been "injected" with the default trusted claim issuers when they reach this point
 */
export function assertRequirementsNotTooComplex(
  conditions: (Condition | InputCondition)[],
  defaultClaimIssuerLength: BigNumber,
  context: Context
): void {
  const { maxConditionComplexity: maxComplexity } = context.polymeshApi.consts.complianceManager;
  let complexitySum = new BigNumber(0);

  conditions.forEach(condition => {
    let conditionComplexitySum = new BigNumber(0);
    const { target, trustedClaimIssuers = [] } = condition;
    switch (condition.type) {
      case ConditionType.IsPresent:
      case ConditionType.IsIdentity:
      case ConditionType.IsAbsent:
        // single claim conditions add one to the complexity
        conditionComplexitySum = conditionComplexitySum.plus(1);
        break;
      case ConditionType.IsAnyOf:
      case ConditionType.IsNoneOf:
        // multi claim conditions add one to the complexity per each claim
        conditionComplexitySum = conditionComplexitySum.plus(condition.claims.length);
        break;
    }

    // if the condition affects both, it actually represents two conditions on chain
    if (target === ConditionTarget.Both) {
      conditionComplexitySum = conditionComplexitySum.multipliedBy(2);
    }

    // if there are no specific trusted claim issuers or default, 1 must be used for calculation
    const claimIssuerLength =
      trustedClaimIssuers.length || defaultClaimIssuerLength.toNumber() || 1;
    conditionComplexitySum = conditionComplexitySum.multipliedBy(claimIssuerLength);

    complexitySum = complexitySum.plus(conditionComplexitySum);
  });

  if (u32ToBigNumber(maxComplexity).lt(complexitySum)) {
    throw new PolymeshError({
      code: ErrorCode.LimitExceeded,
      message: 'Compliance Requirement complexity limit exceeded',
      data: { limit: maxComplexity },
    });
  }
}

/**
 * @hidden
 *
 * Asserts valid primary key rotation authorization
 */
export async function assertPrimaryKeyRotationAuthorizationValid(
  authRequest: AuthorizationRequest,
  context: Context
): Promise<void> {
  if (authRequest.target instanceof Identity) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'An Identity can not become the primary Account of another Identity',
    });
  }

  // the Account that is replaced leaves the Identity
  const { account: oldPrimaryAccount } = await authRequest.issuer.getPrimaryAccount();

  await assertAccountsNotInUse([oldPrimaryAccount], context);
}

/**
 * @hidden
 *
 * Asserts valid attest primary key authorization
 */
export async function assertAttestPrimaryKeyAuthorizationValid(
  authRequest: AuthorizationRequest
): Promise<void> {
  const isDidRegistrar = await authRequest.issuer.isDidRegistrar();
  if (!isDidRegistrar) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Issuer must be a DID Registrar',
    });
  }
}

/**
 * @hidden
 *
 * Asserts transfer ticker authorization is valid
 */
export async function assertTransferTickerAuthorizationValid(
  data: GenericAuthorizationData,
  context: Context
): Promise<void> {
  const reservation = new TickerReservation({ ticker: data.value }, context);
  const { status } = await reservation.details();
  if (status === TickerReservationStatus.Free) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The Ticker is not reserved',
    });
  }
  if (status === TickerReservationStatus.AssetCreated) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The Ticker has already been used to create an Asset',
    });
  }
}

/**
 * @hidden
 *
 * Asserts valid add multisig signer authorization
 */
export async function assertMultiSigSignerAuthorizationValid(
  data: GenericAuthorizationData,
  target: Signer,
  context: Context
): Promise<void> {
  if (target instanceof Account) {
    const { address } = target;
    if (address === data.value) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'A multisig cannot be its own signer',
      });
    }

    const identityRecord = await context.polymeshApi.query.identity.keyRecords(address);

    if (identityRecord.isSome) {
      const record = identityRecord.unwrap();
      if (record.isPrimaryKey || record.isSecondaryKey) {
        throw new PolymeshError({
          code: ErrorCode.ValidationError,
          message: 'The target Account is already part of an Identity',
        });
      }

      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The target Account is already associated to a multisig address',
      });
    }
  }
}

/**
 * @hidden
 *
 * Assert the target is an Account
 */
function assertIsAccount(target: Signer): asserts target is Account {
  if (target instanceof Identity) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The target cannot be an Identity',
    });
  }
}

/**
 * @hidden
 *
 * Asserts valid authorization for JoinIdentity and RotatePrimaryKeyToSecondary types
 */
async function assertJoinOrRotateAuthorizationValid(
  authRequest: AuthorizationRequest
): Promise<void> {
  const { issuer, target } = authRequest;
  const issuerExists = await issuer.exists();
  if (!issuerExists) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Issuing Identity does not exist',
      data: { issuer: issuer.did },
    });
  }

  assertIsAccount(target);

  const targetIdentity = await target.getIdentity();

  if (targetIdentity && !targetIdentity.isEqual(issuer)) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The target Account already has an associated Identity',
      data: { associatedIdentity: targetIdentity.did },
    });
  }
}

/**
 * @hidden
 *
 * Helper class to ensure a code path is unreachable. For example this can be used for ensuring switch statements are exhaustive
 */
export class UnreachableCaseError extends Error {
  /** This should never be called */
  constructor(val: never) {
    super(`Unreachable case: ${JSON.stringify(val)}`);
  }
}

/**
 * @hidden
 */
export async function assertAuthorizationRequestValid(
  authRequest: AuthorizationRequest,
  context: Context
): Promise<void> {
  const exists = await authRequest.exists();
  if (!exists) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The Authorization Request no longer exists',
    });
  }
  if (authRequest.isExpired()) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The Authorization Request has expired',
      data: {
        expiry: authRequest.expiry,
      },
    });
  }
  if (await authRequest.isOutdated()) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message:
        'The Authorization Request can no longer be accepted, because its target has been removed from an Identity or a MultiSig, or as an Agent of the Asset, since it was made. A new one is needed',
    });
  }
  const { data, target } = authRequest;
  switch (data.type) {
    case AuthorizationType.RotatePrimaryKey:
      return assertPrimaryKeyRotationAuthorizationValid(authRequest, context);
    case AuthorizationType.AttestPrimaryKeyRotation:
      return assertAttestPrimaryKeyAuthorizationValid(authRequest);
    case AuthorizationType.TransferTicker:
      return assertTransferTickerAuthorizationValid(data, context);
    case AuthorizationType.TransferAssetOwnership:
      await asAsset(data.value, context);
      return;
    case AuthorizationType.BecomeAgent:
      // no additional checks
      return;
    case AuthorizationType.AddMultiSigSigner:
      return assertMultiSigSignerAuthorizationValid(data, target, context);
    case AuthorizationType.PortfolioCustody:
      // no additional checks
      return;
    case AuthorizationType.JoinIdentity:
      return assertJoinOrRotateAuthorizationValid(authRequest);
    case AuthorizationType.OldAddRelayerPayingKey:
      // legacy auths can only be removed, never accepted, so there is nothing to validate
      return;
    case AuthorizationType.RotatePrimaryKeyToSecondary:
      return assertJoinOrRotateAuthorizationValid(authRequest);
    default:
      throw new UnreachableCaseError(data); // ensures switch statement covers all values
  }
}

/**
 * @hidden
 *
 * Retrieve the Permission Group that has the same permissions as the ones passed as input, or undefined if
 *   there is no matching group
 */
export async function getGroupFromPermissions(
  asset: BaseAsset,
  permissions: TransactionPermissions | null
): Promise<(CustomPermissionGroup | KnownPermissionGroup) | undefined> {
  const { custom, known } = await asset.permissions.getGroups();
  const allGroups = [...custom, ...known];

  const currentGroupPermissions = await Promise.all(allGroups.map(group => group.getPermissions()));

  const duplicatedGroupIndex = currentGroupPermissions.findIndex(
    ({ transactions: transactionPermissions }) => isEqual(transactionPermissions, permissions)
  );

  return allGroups[duplicatedGroupIndex];
}

/**
 * @hidden
 */
export async function assertGroupDoesNotExist(
  asset: BaseAsset,
  permissions: TransactionPermissions | null
): Promise<void> {
  const matchingGroup = await getGroupFromPermissions(asset, permissions);

  if (matchingGroup) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'There already exists a group with the exact same permissions',
      data: {
        groupId:
          matchingGroup instanceof CustomPermissionGroup ? matchingGroup.id : matchingGroup.type,
      },
    });
  }
}

/**
 * @hidden
 */
export const createAuthorizationResolver =
  (
    auth: Authorization,
    issuer: Identity,
    target: Identity | Account,
    expiry: Date | null,
    context: Context
  ) =>
  (receipt: ISubmittableResult): AuthorizationRequest => {
    const [record] = filterEventRecords(receipt, 'identity', 'AuthorizationAdded');

    const { data } = record!;
    const authId = u64ToBigNumber(data[3]);
    return new AuthorizationRequest({ authId, expiry, issuer, target, data: auth }, context);
  };

/**
 * @hidden
 */
export const createCreateGroupResolver =
  (context: Context) =>
  (receipt: ISubmittableResult): CustomPermissionGroup => {
    const [record] = filterEventRecords(receipt, 'externalAgents', 'GroupCreated');

    const { data } = record!;

    return new CustomPermissionGroup(
      { id: u32ToBigNumber(data[2]), assetId: assetIdToString(data[1]) },
      context
    );
  };

/**
 * Add protocol fees for specific tags to the current accumulated total
 *
 * @returns undefined if fees aren't being calculated manually
 */
export async function addManualFees(
  currentFee: BigNumber | undefined,
  tags: TxTag[],
  context: Context
): Promise<BigNumber | undefined> {
  if (!currentFee) {
    return undefined;
  }

  const fees = await context.getProtocolFees({
    tags,
  });

  return fees.reduce((prev, { fees: nextFees }) => prev.plus(nextFees), currentFee);
}

/**
 * @hidden
 */
export async function assertBallotRecordDateValid(
  checkpoint: CheckpointSchedule | Date,
  startDate: Date
): Promise<void> {
  let checkpointDate: Date;

  await assertCaCheckpointValid(checkpoint);

  if (checkpoint instanceof Date) {
    checkpointDate = checkpoint;
  } else {
    ({ nextCheckpointDate: checkpointDate } = await checkpoint.details());
  }

  if (startDate <= checkpointDate) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The record date cannot be after the ballot start date',
      data: {
        checkpointDate,
        startDate,
      },
    });
  }
}

/**
 * @hidden
 *
 * The storage a controller transfer keeps about where it delivers, shared by the fungible and NFT
 *   procedures
 */
export interface ControllerTransferDestination {
  did: string;
  actingAddress: string;
  destinationAssetHolder: Account | DefaultPortfolio | NumberedPortfolio;
  /**
   * whether the destination is somewhere `controllerTransfer` can deliver to, i.e. the acting
   *   Account itself or a Portfolio of the signing Identity. Anywhere else takes
   *   `controllerTransferTo`, available from Polymesh 8.1.1
   */
  isDestinationCallers: boolean;
}

/**
 * @hidden
 *
 * Resolve where a controller transfer delivers, defaulting to the signing Identity's default
 *   Portfolio, and decide which of the chain's two extrinsics can reach it
 */
export async function getControllerTransferDestination(
  destination: AssetHolderLike | undefined,
  context: Context
): Promise<ControllerTransferDestination> {
  const [{ did }, { address: actingAddress }] = await Promise.all([
    context.getSigningIdentity(),
    context.getActingAccount(),
  ]);

  const destinationAssetHolder = destination
    ? assetHolderLikeToAssetHolder(destination, context)
    : new DefaultPortfolio({ did }, context);

  /*
   * `controller_transfer` names only the kind of destination, and resolves an Account kind to the
   *   caller's own Account. So an Account destination is the caller's only if it is the acting
   *   Account, even when another Account of the same Identity is named
   */
  const isDestinationCallers =
    destinationAssetHolder instanceof Account
      ? destinationAssetHolder.address === actingAddress
      : destinationAssetHolder.owner.did === did;

  return {
    did,
    actingAddress,
    destinationAssetHolder,
    isDestinationCallers,
  };
}

/**
 * @hidden
 *
 * Read where a controller transfer takes from, given as `origin` or as the deprecated
 *   `originPortfolio`. The two mean the same thing, so passing both says nothing about which was
 *   meant
 */
export function getControllerTransferOrigin(args: {
  origin?: AssetHolderLike;
  originPortfolio?: PortfolioLike;
}): AssetHolderLike {
  const { origin, originPortfolio } = args;

  if (origin !== undefined && originPortfolio !== undefined) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Pass "origin" or the deprecated "originPortfolio", not both',
    });
  }

  const holder = origin ?? originPortfolio;

  if (holder === undefined) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Pass "origin", the Portfolio or Account to transfer from',
    });
  }

  return holder;
}

/**
 * @hidden
 *
 * Mirror the chain's receiver affirmation check on a controller transfer to a named destination
 *   (`controller_transfer_to`). A forced transfer cannot affirm on the receiver's behalf, so a
 *   destination that would have to affirm the incoming transfer is accepted only if the caller
 *   controls it: the caller's own Account, or a Portfolio in the caller's custody
 *
 * A destination has to affirm when the Identity governing it (a Portfolio's custodian, else the
 *   Account's or Portfolio's owner) has opted in to mandatory receiver affirmation, unless the
 *   Asset is exempt from affirmation or has been pre-approved by that Identity or, for a Portfolio,
 *   by the Portfolio itself
 *
 * @param caller.did - Identity the extrinsic is dispatched for
 * @param caller.address - Account the extrinsic is dispatched from
 */
export async function assertControllerTransferDestinationAccepted(
  destination: Account | NumberedPortfolio | DefaultPortfolio,
  asset: BaseAsset,
  caller: { did: string; address: string },
  context: Context
): Promise<void> {
  let governingIdentity: Identity | null;
  let isControlledByCaller: boolean;
  let isPortfolioPreApproved = false;

  if (destination instanceof Account) {
    governingIdentity = await destination.getIdentity();
    isControlledByCaller = destination.address === caller.address;
  } else {
    [governingIdentity, isPortfolioPreApproved] = await Promise.all([
      destination.getCustodian(),
      destination.isAssetPreApproved(asset),
    ]);
    isControlledByCaller = governingIdentity.did === caller.did;
  }

  if (isControlledByCaller) {
    return;
  }

  if (!governingIdentity) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The destination Account has no Identity to receive the Asset',
    });
  }

  const rawAssetId = assetToMeshAssetId(asset, context);

  const [requiresAffirmation, rawIsExempt, isIdentityPreApproved] = await Promise.all([
    governingIdentity.isMandatoryReceiverAffirmationEnabled(),
    context.polymeshApi.query.asset.assetsExemptFromAffirmation(rawAssetId),
    governingIdentity.isAssetPreApproved(asset),
  ]);

  if (
    requiresAffirmation &&
    !boolToBoolean(rawIsExempt) &&
    !isIdentityPreApproved &&
    !isPortfolioPreApproved
  ) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message:
        'The destination must affirm incoming transfers of this Asset, which a controller transfer cannot do. It must pre-approve the Asset first',
      data: { receiverIdentity: governingIdentity.did },
    });
  }
}

/**
 * @hidden
 */
export async function getAssetHolderDid(
  assetHolderLike: AssetHolderLike,
  context: Context
): Promise<string | undefined> {
  const assetHolderId = assetHolderLikeToAssetHolderId(assetHolderLike);
  if (typeof assetHolderId === 'string') {
    const account = new Account({ address: assetHolderId }, context);
    const identity = await account.getIdentity();
    return identity?.did;
  } else {
    return assetHolderId.did;
  }
}

/**
 * @hidden
 */
export interface HolderActor {
  did: string;
  /**
   * address of the Account the call runs as, which is the MultiSig for one of its signers
   */
  address: string;
  portfolioPermissions: Permissions['portfolios'];
}

/**
 * @hidden
 *
 * Get who answers for the asset holders of an Instruction. The call runs as the MultiSig for one of its
 *   signers, so it is the acting Account, and not the signing one, whose address and permissions count
 */
export async function getHolderActor(context: Context): Promise<HolderActor> {
  const [{ did }, actingAccount] = await Promise.all([
    context.getSigningIdentity(),
    context.getActingAccount(),
  ]);

  const { portfolios: portfolioPermissions } = await actingAccount.getPermissions();

  return { did, address: actingAccount.address, portfolioPermissions };
}

/**
 * @hidden
 *
 * Whether an Account can answer for an asset holder in an Instruction. The chain lets it do so for
 *   itself, though not for another Account of its Identity, and for the Portfolios in its Identity's
 *   custody that its permissions allow
 */
export async function canAnswerForHolder(
  holder: AssetHolder,
  { did, address, portfolioPermissions }: HolderActor
): Promise<boolean> {
  if (holder instanceof Account) {
    return holder.address === address;
  }

  if (getMissingPortfolioPermissions([holder], portfolioPermissions)) {
    return false;
  }

  // the custodian of a Portfolio that was deleted can't be read
  return (await holder.exists()) && holder.isCustodiedBy({ identity: did });
}

/**
 * @hidden
 *
 * What a holder would send of an Asset
 */
export interface OutgoingHolding {
  holder: AssetHolderLike;
  asset: string | BaseAsset;
  /**
   * the NFTs it would send, to check those as well
   */
  nfts?: (BigNumber | Nft)[] | undefined;
}

/**
 * @hidden
 *
 * Get what the sender of an on chain leg would send, with its NFTs, so that `assertHoldersNotFrozen`
 *   checks them too
 */
export function legToOutgoingHolding<Holder extends AssetHolderLike>(
  leg: (InstructionFungibleLeg | InstructionNftLeg) & { from: Holder }
): OutgoingHolding & { holder: Holder } {
  return { holder: leg.from, asset: leg.asset, nfts: 'nfts' in leg ? leg.nfts : undefined };
}

/**
 * @hidden
 *
 * Throw if any holder is frozen outright for the Asset it would send, or if an NFT it would send is
 *   frozen on its own. The chain refuses to move either out of the holder by any route but a controller
 *   transfer. In an Instruction it refuses when the sender affirms, which locks the NFT, and again when
 *   the Instruction is executed, as an NFT can be frozen after it was locked. It doesn't look at either
 *   freeze when the Instruction is added, so a sender that isn't affirmed for should not be passed
 *
 * @note the chain also refuses to let a mediator lock an Instruction for execution, as it tries the whole
 *   transfer first. `lockInstructionForExecution` asks the chain to do the same, so it doesn't call this
 * @note `data.frozenHolders` and `data.frozenNfts` have an entry for each holding that is frozen, so a
 *   holder that sends the same Asset in two legs can be in them twice
 * @note the frozen part of a balance is already netted out of `free`, so it is not checked
 * @note NFTs are only checked if they are passed. `moveFunds` and `transferFunds` leave them out, because
 *   they check each NFT along with the other reasons it can't be sent
 */
export async function assertHoldersNotFrozen(
  holdings: OutgoingHolding[],
  context: Context
): Promise<void> {
  const statuses = await Promise.all(
    holdings.map(async ({ holder, asset, nfts = [] }) => {
      const baseAsset = await asBaseAsset(asset, context);
      const { id: assetId } = baseAsset;
      const ids = nfts.map(nft => asNftId(nft, assetId));

      const [{ isFrozen }, areFrozen] = await Promise.all([
        getHolderFreezeStatus(holder, baseAsset, context),
        areNftsFrozen(
          holder,
          ids.map(id => new Nft({ id, assetId }, context)),
          context
        ),
      ]);

      return { holder, assetId, isFrozen, frozenIds: ids.filter((_, index) => areFrozen[index]) };
    })
  );

  const frozenHolders = statuses
    .filter(({ isFrozen }) => isFrozen)
    .map(({ holder, assetId }) => ({ holder, assetId }));

  if (frozenHolders.length) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'A sender is frozen for the Asset it would send',
      data: { frozenHolders },
    });
  }

  const frozenNfts = statuses
    .filter(({ frozenIds }) => frozenIds.length)
    .map(({ holder, assetId, frozenIds }) => ({ holder, assetId, ids: frozenIds }));

  if (frozenNfts.length) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Some of the NFTs a sender would send are frozen',
      data: { frozenNfts },
    });
  }
}
