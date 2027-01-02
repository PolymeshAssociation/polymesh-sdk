import BigNumber from 'bignumber.js';

import {
  assertHoldersNotFrozen,
  assertInstructionValidForManualExecution,
  canAnswerForHolder,
} from '~/api/procedures/utils';
import { BaseAsset, Context, Instruction, PolymeshError, Procedure } from '~/internal';
import {
  AssetHolder,
  ErrorCode,
  ExecuteManualInstructionParams,
  InstructionDetails,
  InstructionStatus,
  InstructionType,
  Leg,
  TxTags,
} from '~/types';
import { ExtrinsicParams, ProcedureAuthorization, TransactionSpec } from '~/types/internal';
import { isOffChainLeg, isPortfolioAssetHolder } from '~/utils';
import {
  assetHolderIdToMeshAssetHolder,
  assetHolderLikeToAssetHolderId,
  bigNumberToU64,
  u64ToBigNumber,
} from '~/utils/conversion';

export interface Storage {
  /**
   * whether the caller can only execute the Instruction as one of the holders in its legs
   */
  needsHolder: boolean;
  callerHolder: AssetHolder | undefined;
  instructionDetails: InstructionDetails;
  signerDid: string;
  mediatorDids: string[];
  senders: { holder: AssetHolder; asset: BaseAsset }[];
}

/**
 * @hidden
 */
export type Params = ExecuteManualInstructionParams & {
  id: BigNumber;
};

/**
 * @hidden
 *
 * A locked Instruction can only be executed by one of its mediators, and only until its lock lapses.
 *   Its status on chain stays `LockedForExecution` after that
 */
async function assertCanExecuteLocked(
  instruction: Instruction,
  signerDid: string,
  mediatorDids: string[]
): Promise<void> {
  if (!mediatorDids.includes(signerDid)) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'Only a mediator can execute a locked Instruction',
    });
  }

  const { unlocksAt } = await instruction.getLockedInfo();

  if (unlocksAt && unlocksAt < new Date()) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The period in which the locked Instruction could be executed has ended',
      data: { unlocksAt },
    });
  }
}

/**
 * @hidden
 *
 * The chain takes the venue's owner, a mediator and a party to an off chain leg by their Identity. If
 *   such a caller names a holder, it is checked for that holder instead. A `SettleAfterLock`
 *   Instruction is executed by a mediator, which `assertCanExecuteLocked` checks
 */
async function isHolderNeeded(
  { type, venue }: InstructionDetails,
  legs: Leg[],
  signerDid: string,
  mediatorDids: string[]
): Promise<boolean> {
  const isOffChainParty = legs.some(
    leg => isOffChainLeg(leg) && [leg.from.did, leg.to.did].includes(signerDid)
  );

  if (
    type === InstructionType.SettleAfterLock ||
    mediatorDids.includes(signerDid) ||
    isOffChainParty
  ) {
    return false;
  }

  const venueDetails = await venue?.details();

  return venueDetails?.owner.did !== signerDid;
}

/**
 * @hidden
 *
 * Find a holder in the legs that the acting Account can answer for
 */
async function findCallerHolder(
  legs: Leg[],
  did: string,
  context: Context
): Promise<AssetHolder | undefined> {
  const actingAccount = await context.getActingAccount();
  const { portfolios: portfolioPermissions } = await actingAccount.getPermissions();
  const actor = { did, address: actingAccount.address, portfolioPermissions };

  const holders = legs.flatMap(leg => (isOffChainLeg(leg) ? [] : [leg.from, leg.to]));
  const areAnswerable = await Promise.all(holders.map(holder => canAnswerForHolder(holder, actor)));

  return holders.find((_, index) => areAnswerable[index]);
}

/**
 * @hidden
 */
export async function prepareExecuteManualInstruction(
  this: Procedure<Params, Instruction, Storage>,
  args: Params
): Promise<
  TransactionSpec<Instruction, ExtrinsicParams<'settlementTx', 'executeManualInstruction'>>
> {
  const {
    context: {
      polymeshApi: {
        tx: { settlement: settlementTx },
        query: { settlement },
        call: { settlementApi },
      },
    },
    context,
    storage: { needsHolder, callerHolder, instructionDetails, signerDid, mediatorDids, senders },
  } = this;

  const { id, skipAffirmationCheck } = args;

  const instruction = new Instruction({ id }, context);

  await assertInstructionValidForManualExecution(instructionDetails, context);

  if (instructionDetails.status === InstructionStatus.LockedForExecution) {
    await assertCanExecuteLocked(instruction, signerDid, mediatorDids);
  }

  if (needsHolder && !callerHolder) {
    throw new PolymeshError({
      code: ErrorCode.UnmetPrerequisite,
      message: 'The signer is not involved in this Instruction',
    });
  }

  const rawInstructionId = bigNumberToU64(id, context);
  const rawCallerHolder = callerHolder
    ? assetHolderIdToMeshAssetHolder(assetHolderLikeToAssetHolderId(callerHolder), context)
    : null;

  if (!skipAffirmationCheck) {
    const pendingAffirmationsCount = await settlement.instructionAffirmsPending(rawInstructionId);
    if (!u64ToBigNumber(pendingAffirmationsCount).isZero()) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'Instruction needs to be affirmed by all parties before it can be executed',
        data: {
          pendingAffirmationsCount,
        },
      });
    }
  }

  await assertHoldersNotFrozen(senders, context);

  const rawInfo = await settlementApi.getExecuteInstructionInfo(rawInstructionId);

  const { fungibleTokens, nonFungibleTokens, offChainAssets, consumedWeight } =
    rawInfo.unwrapOrDefault();

  return {
    transaction: settlementTx.executeManualInstruction,
    resolver: instruction,
    args: [
      rawInstructionId,
      rawCallerHolder,
      fungibleTokens,
      nonFungibleTokens,
      offChainAssets,
      skipAffirmationCheck ? null : consumedWeight,
    ],
  };
}

/**
 * @hidden
 */
export function getAuthorization(
  this: Procedure<Params, Instruction, Storage>
): ProcedureAuthorization {
  const {
    storage: { callerHolder },
  } = this;

  return {
    permissions: {
      portfolios: callerHolder && isPortfolioAssetHolder(callerHolder) ? [callerHolder] : [],
      transactions: [TxTags.settlement.ExecuteManualInstruction],
      assets: [],
    },
  };
}

/**
 * @hidden
 */
export async function prepareStorage(
  this: Procedure<Params, Instruction, Storage>,
  { id }: Params
): Promise<Storage> {
  const { context } = this;

  const instruction = new Instruction({ id }, context);

  const [{ data: legs }, { did }, details, mediatorAffirmations] = await Promise.all([
    instruction.getLegsFromChain(),
    context.getSigningIdentity(),
    instruction.detailsFromChain(),
    instruction.getMediators(),
  ]);

  const mediatorDids = mediatorAffirmations.map(
    ({ identity: { did: mediatorDid } }) => mediatorDid
  );

  // executing refuses a frozen sender of any on chain leg, fungible or not
  const senders = legs.flatMap(leg =>
    isOffChainLeg(leg) ? [] : [{ holder: leg.from, asset: leg.asset }]
  );

  const needsHolder = await isHolderNeeded(details, legs, did, mediatorDids);
  const callerHolder = needsHolder ? await findCallerHolder(legs, did, context) : undefined;

  return {
    needsHolder,
    callerHolder,
    instructionDetails: details,
    signerDid: did,
    mediatorDids,
    senders,
  };
}

/**
 * @hidden
 */
export const executeManualInstruction = (): Procedure<Params, Instruction, Storage> =>
  new Procedure(prepareExecuteManualInstruction, getAuthorization, prepareStorage);
