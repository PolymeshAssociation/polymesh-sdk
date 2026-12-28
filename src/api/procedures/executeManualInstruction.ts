import BigNumber from 'bignumber.js';

import {
  assertHoldersNotFrozen,
  assertInstructionValidForManualExecution,
} from '~/api/procedures/utils';
import { Account, BaseAsset, Instruction, PolymeshError, Procedure } from '~/internal';
import {
  AssetHolder,
  ErrorCode,
  ExecuteManualInstructionParams,
  InstructionDetails,
  InstructionStatus,
  TxTags,
} from '~/types';
import { ExtrinsicParams, ProcedureAuthorization, TransactionSpec } from '~/types/internal';
import { tuple } from '~/types/utils';
import { isOffChainLeg, isPortfolioAssetHolder } from '~/utils';
import {
  assetHolderIdToMeshAssetHolder,
  assetHolderLikeToAssetHolder,
  assetHolderLikeToAssetHolderId,
  bigNumberToU64,
  u64ToBigNumber,
} from '~/utils/conversion';

export interface Storage {
  allowedAssetHolders: AssetHolder[];
  offChainParties: Set<string>;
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
    storage: {
      allowedAssetHolders,
      instructionDetails,
      signerDid,
      offChainParties,
      mediatorDids,
      senders,
    },
  } = this;

  const { id, skipAffirmationCheck } = args;

  const instruction = new Instruction({ id }, context);

  await assertInstructionValidForManualExecution(instructionDetails, context);

  if (instructionDetails.status === InstructionStatus.LockedForExecution) {
    await assertCanExecuteLocked(instruction, signerDid, mediatorDids);
  }

  if (!allowedAssetHolders.length) {
    const details = await instructionDetails.venue?.details();

    if (
      details?.owner.did !== signerDid &&
      !offChainParties.has(signerDid) &&
      !mediatorDids.includes(signerDid)
    ) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'The signer is not involved in this Instruction',
      });
    }
  }

  const rawInstructionId = bigNumberToU64(id, context);
  const rawAssetHolders = allowedAssetHolders.map(assetHolder =>
    assetHolderIdToMeshAssetHolder(assetHolderLikeToAssetHolderId(assetHolder), context)
  );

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
      rawAssetHolders.length ? rawAssetHolders[0] : null,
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
    storage: {
      allowedAssetHolders,
      instructionDetails: { status },
    },
  } = this;

  /*
   * a locked Instruction can only be executed by a mediator, whatever it holds:
   *   `assertCanExecuteLocked` checks that when preparing
   */
  const portfolios =
    status === InstructionStatus.LockedForExecution
      ? []
      : allowedAssetHolders.filter(isPortfolioAssetHolder);

  return {
    permissions: {
      portfolios,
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

  const [allowedHolders, offChainParties] = await legs.reduce<
    Promise<[AssetHolder[], Set<string>]>
  >(async (accPromise, leg) => {
    const [allowedAssetHolders, offChainDids] = await accPromise;

    const getAssetHolderIfAllowed = async (
      assetHolder: AssetHolder
    ): Promise<AssetHolder | null> => {
      if (assetHolder instanceof Account) {
        const identity = await assetHolder.getIdentity();
        if (identity?.did === did) {
          return assetHolder;
        }
        return null;
      }

      const isCustodied = await assetHolder.isCustodiedBy({ identity: did });

      if (isCustodied) {
        return assetHolder;
      }

      return null;
    };

    if (isOffChainLeg(leg)) {
      const { from, to } = leg;
      offChainDids.add(from.did);
      offChainDids.add(to.did);
    } else {
      const { from, to } = leg;
      const fromAssetHolder = assetHolderLikeToAssetHolder(from, context);
      const toAssetHolder = assetHolderLikeToAssetHolder(to, context);

      const [fromPortfolio, toPortfolio] = await Promise.all([
        getAssetHolderIfAllowed(fromAssetHolder),
        getAssetHolderIfAllowed(toAssetHolder),
      ]);

      if (fromPortfolio) {
        allowedAssetHolders.push(fromPortfolio);
      }

      if (toPortfolio) {
        allowedAssetHolders.push(toPortfolio);
      }
    }

    return tuple(allowedAssetHolders, offChainDids);
  }, Promise.resolve(tuple([], new Set<string>())));

  return {
    allowedAssetHolders: allowedHolders,
    instructionDetails: details,
    signerDid: did,
    offChainParties,
    mediatorDids,
    senders,
  };
}

/**
 * @hidden
 */
export const executeManualInstruction = (): Procedure<Params, Instruction, Storage> =>
  new Procedure(prepareExecuteManualInstruction, getAuthorization, prepareStorage);
