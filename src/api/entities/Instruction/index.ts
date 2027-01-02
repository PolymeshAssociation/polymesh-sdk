import { DispatchError } from '@polkadot/types/interfaces/system';
import {
  PolymeshPrimitivesSettlementInstructionStatus,
  PolymeshPrimitivesSettlementLeg,
} from '@polkadot/types/lookup';
import { Vec } from '@polkadot/types-codec';
import { hexAddPrefix, hexStripPrefix, stringToHex, u8aToHex } from '@polkadot/util';
import BigNumber from 'bignumber.js';

import {
  AffirmationStatus,
  HistoricInstructionEvent,
  InstructionAffirmation,
  InstructionDetails,
  InstructionExecutionError,
  InstructionRelockStatus,
  InstructionStatus,
  InstructionStatusResult,
  Leg,
  LegStatus,
  MediatorAffirmation,
  OffChainAffirmation,
} from '~/api/entities/Instruction/types';
import { executeManualInstruction } from '~/api/procedures/executeManualInstruction';
import { lockInstructionForExecution } from '~/api/procedures/lockInstructionForExecution';
import { unlockInstructionForExecution } from '~/api/procedures/unlockInstructionForExecution';
import {
  Account,
  Context,
  Entity,
  FungibleAsset,
  Identity,
  modifyInstructionAffirmation,
  Nft,
  NftCollection,
  PolymeshError,
  Venue,
} from '~/internal';
import {
  instructionAffirmationsQuery,
  instructionEventsQuery,
  instructionsQuery,
  legsQuery,
} from '~/middleware/queries/settlements';
import {
  Instruction as MiddlewareInstruction,
  InstructionEventEnum,
  InstructionEventsOrderBy,
  InstructionStatusEnum,
  Leg as MiddlewareLeg,
  LegTypeEnum,
  Query,
} from '~/middleware/types';
import {
  AffirmAsMediatorParams,
  AffirmInstructionParams,
  AssetHolder,
  AssetHolderLike,
  DefaultPortfolio,
  ErrorCode,
  ExecuteManualInstructionParams,
  InstructionAffirmationOperation,
  InstructionLockedInfo,
  MiddlewarePaginationOptions,
  NoArgsProcedureMethod,
  NumberedPortfolio,
  OffChainAffirmationReceipt,
  OptionalArgsProcedureMethod,
  PaginationOptions,
  RejectInstructionParams,
  ResultSet,
  SignerKeyRingType,
  SubCallback,
  TransferError,
  UnsubCallback,
} from '~/types';
import { InstructionStatus as InternalInstructionStatus } from '~/types/internal';
import { Ensured } from '~/types/utils';
import { isOffChainLeg } from '~/utils';
import {
  assetHolderIdToMeshAssetHolder,
  assetHolderLikeToAssetHolder,
  assetHolderLikeToAssetHolderId,
  assetIdToString,
  balanceToBigNumber,
  bigNumberToU64,
  dateToMoment,
  executionReportToErrors,
  identityIdToString,
  instructionMemoToString,
  mediatorAffirmationStatusToStatus,
  meshAffirmationStatusToAffirmationStatus,
  meshAssetHolderToAssetHolder,
  meshInstructionStatusToInstructionStatus,
  meshLegStatusToLegStatus,
  meshNftToNftId,
  meshSettlementTypeToEndCondition,
  middlewareAffirmationsToMediatorAffirmations,
  middlewareAffirmationToInstructionAffirmation,
  middlewareDateToDate,
  middlewareEventToEventIdentifier,
  middlewareInstructionEventToHistoricInstructionEvent,
  middlewareInstructionStatusToInstructionStatus,
  middlewareInstructionToInstructionEndCondition,
  middlewareLegToLeg,
  momentToDate,
  stringToBytes,
  tickerToString,
  u32ToBigNumber,
  u64ToBigNumber,
} from '~/utils/conversion';
import {
  calculateNextKey,
  createProcedureMethod,
  getHolderAffirmationStatuses,
  queryAllMiddlewarePages,
  requestMulti,
  requestPaginated,
} from '~/utils/internal';

export interface UniqueIdentifiers {
  id: BigNumber;
}

const executedMessage =
  'Instruction has already been executed/rejected and it was purged from chain';

/**
 * @hidden
 *
 * The SDK and middleware statuses of an Instruction the chain no longer has pending
 */
const settledStatuses = {
  [InternalInstructionStatus.Success]: {
    status: InstructionStatus.Success,
    middleware: InstructionStatusEnum.Executed,
  },
  [InternalInstructionStatus.Failed]: {
    status: InstructionStatus.Failed,
    middleware: InstructionStatusEnum.Failed,
  },
  [InternalInstructionStatus.Rejected]: {
    status: InstructionStatus.Rejected,
    middleware: InstructionStatusEnum.Rejected,
  },
  [InternalInstructionStatus.LockedForExecution]: {
    status: InstructionStatus.LockedForExecution,
    middleware: InstructionStatusEnum.Locked,
  },
} as const;

/**
 * @hidden
 *
 * An off-chain leg has no affirmation of its own in the middleware: claiming a receipt affirms it
 */
const offChainLegToAffirmationStatus = ({
  offChainReceipts,
}: Pick<MiddlewareLeg, 'offChainReceipts'>): AffirmationStatus =>
  offChainReceipts.nodes.length ? AffirmationStatus.Affirmed : AffirmationStatus.Pending;

/**
 * @hidden
 */
const holderToInstructionAffirmation = (
  holder: AssetHolder,
  status: AffirmationStatus
): InstructionAffirmation =>
  holder instanceof Account
    ? { party: holder, status }
    : { party: holder.owner, portfolio: holder, status };

/**
 * Represents a settlement Instruction to be executed on a certain Venue
 */
export class Instruction extends Entity<UniqueIdentifiers, string> {
  /**
   * @hidden
   * Check if a value is of type {@link UniqueIdentifiers}
   */
  public static override isUniqueIdentifiers(identifier: unknown): identifier is UniqueIdentifiers {
    const { id } = identifier as UniqueIdentifiers;

    return BigNumber.isBigNumber(id);
  }

  /**
   * Unique identifier number of the instruction
   */
  public id: BigNumber;

  /**
   * @hidden
   */
  public constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    const { id } = identifiers;

    this.id = id;

    this.reject = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          modifyInstructionAffirmation,
          { id, operation: InstructionAffirmationOperation.Reject, ...args },
        ],
        optionalArgs: true,
      },
      context
    );

    this.affirm = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          modifyInstructionAffirmation,
          { id, operation: InstructionAffirmationOperation.Affirm, ...args },
        ],
        optionalArgs: true,
      },
      context
    );

    this.rejectAsMediator = createProcedureMethod(
      {
        getProcedureAndArgs: () => [
          modifyInstructionAffirmation,
          { id, operation: InstructionAffirmationOperation.RejectAsMediator },
        ],
        voidArgs: true,
      },
      context
    );

    this.affirmAsMediator = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          modifyInstructionAffirmation,
          { id, operation: InstructionAffirmationOperation.AffirmAsMediator, ...args },
        ],
        optionalArgs: true,
      },
      context
    );

    this.executeManually = createProcedureMethod(
      {
        getProcedureAndArgs: args => [executeManualInstruction, { id, ...args }],
        optionalArgs: true,
      },
      context
    );

    this.lockForExecution = createProcedureMethod(
      {
        getProcedureAndArgs: () => [lockInstructionForExecution, { id }],
        voidArgs: true,
      },
      context
    );

    this.unlockForExecution = createProcedureMethod(
      {
        getProcedureAndArgs: () => [unlockInstructionForExecution, { id }],
        voidArgs: true,
      },
      context
    );
  }

  /**
   * Retrieve whether the Instruction has already been executed and pruned from
   *   the chain.
   */
  public async isExecuted(): Promise<boolean> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      id,
      context,
    } = this;

    const [status, exists] = await Promise.all([
      settlement.instructionStatuses(bigNumberToU64(id, context)),
      this.exists(),
    ]);

    const statusResult = meshInstructionStatusToInstructionStatus(status);

    return (
      (statusResult === InternalInstructionStatus.Unknown ||
        statusResult === InternalInstructionStatus.Success ||
        statusResult === InternalInstructionStatus.Rejected) &&
      exists
    );
  }

  /**
   * Get the number of affirmations pending before instruction can be executed
   *
   * @note The count is returned as 0 for pruned instructions as well
   */
  public async getPendingAffirmationCount(): Promise<BigNumber> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      id,
      context,
    } = this;

    const rawPendingAffirmations = await settlement.instructionAffirmsPending(
      bigNumberToU64(id, context)
    );

    return u64ToBigNumber(rawPendingAffirmations);
  }

  /**
   * Retrieve whether the Instruction is still pending on chain
   */
  public async isPending(): Promise<boolean> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      id,
      context,
    } = this;

    const status = await settlement.instructionStatuses(bigNumberToU64(id, context));

    const statusResult = meshInstructionStatusToInstructionStatus(status);

    return statusResult === InternalInstructionStatus.Pending;
  }

  /**
   * Retrieve whether the Instruction is locked for execution on chain
   */
  public async getLockedInfo(): Promise<InstructionLockedInfo> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
          consts: {
            settlement: { maximumLockPeriod },
          },
        },
      },
      id,
      context,
    } = this;

    const rawId = bigNumberToU64(id, context);

    const [rawStatus, rawLockedTimestamp] = await requestMulti<
      [typeof settlement.instructionStatuses, typeof settlement.lockedTimestamp]
    >(context, [
      [settlement.instructionStatuses, rawId],
      [settlement.lockedTimestamp, rawId],
    ]);

    const statusResult = meshInstructionStatusToInstructionStatus(rawStatus);

    if (statusResult === InternalInstructionStatus.LockedForExecution) {
      if (rawLockedTimestamp.isSome) {
        const lockedAt = momentToDate(rawLockedTimestamp.unwrap());
        const expiry = u64ToBigNumber(maximumLockPeriod);
        const unlocksAt = new Date(lockedAt.getTime() + expiry.toNumber());
        return {
          isLocked: true,
          lockedAt,
          expiry,
          unlocksAt,
        };
      }
    }

    return {
      isLocked: false,
      lockedAt: null,
      expiry: null,
      unlocksAt: null,
    };
  }

  /**
   * Retrieve the relock cooldown status of the Instruction
   *
   * @note After a mediator unlocks an Instruction, they must wait for the relock cooldown period to
   *   end before locking it again. If it was never unlocked, the cooldown starts when its lock runs
   *   out. `maxRelockCount` limits the total number of times an Instruction can be relocked.
   */
  public async getRelockStatus(): Promise<InstructionRelockStatus> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
          consts: {
            settlement: { relockCooldown, maxRelockCount, maximumLockPeriod },
          },
        },
      },
      id,
      context,
    } = this;

    const rawId = bigNumberToU64(id, context);

    const [rawUnlockedTimestamp, rawRelockCount, rawLockedTimestamp] = await requestMulti<
      [
        typeof settlement.unlockedTimestamp,
        typeof settlement.instructionRelockCount,
        typeof settlement.lockedTimestamp
      ]
    >(context, [
      [settlement.unlockedTimestamp, rawId],
      [settlement.instructionRelockCount, rawId],
      [settlement.lockedTimestamp, rawId],
    ]);

    const relockCount = u32ToBigNumber(rawRelockCount);
    const maxRelockCountValue = u32ToBigNumber(maxRelockCount);
    const cooldown = u64ToBigNumber(relockCooldown);

    if (rawUnlockedTimestamp.isSome) {
      const unlockedAt = momentToDate(rawUnlockedTimestamp.unwrap());
      const cooldownEndsAt = new Date(unlockedAt.getTime() + cooldown.toNumber());

      return {
        unlockedAt,
        relockCount,
        maxRelockCount: maxRelockCountValue,
        cooldownEndsAt,
      };
    }

    // the chain keeps the lock's timestamp until the Instruction is unlocked, even once it runs out
    const cooldownEndsAt = rawLockedTimestamp.isSome
      ? new Date(
          momentToDate(rawLockedTimestamp.unwrap()).getTime() +
            u64ToBigNumber(maximumLockPeriod).plus(cooldown).toNumber()
        )
      : null;

    return {
      unlockedAt: null,
      relockCount,
      maxRelockCount: maxRelockCountValue,
      cooldownEndsAt,
    };
  }

  /**
   * Retrieve current status of the Instruction. This can be subscribed to know if instruction fails
   *
   * @note can be subscribed to, if connected to node using a web socket
   * @note current status as `Executed` means that the Instruction has been executed/rejected and pruned from
   *   the chain.
   */
  public onStatusChange(callback: SubCallback<InstructionStatus>): Promise<UnsubCallback> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      id,
      context,
    } = this;

    context.assertSupportsSubscription();

    const assembleResult = (
      rawStatus: PolymeshPrimitivesSettlementInstructionStatus
    ): InstructionStatus => {
      const internalStatus = meshInstructionStatusToInstructionStatus(rawStatus);
      const status = this.internalToExternalStatus(internalStatus);

      if (!status) {
        throw new Error('Unknown instruction status');
      }

      return status;
    };

    return settlement.instructionStatuses(bigNumberToU64(id, context), status => {
      return callback(assembleResult(status));
    });
  }

  /**
   * Determine whether this Instruction exists on chain (or existed and was pruned)
   */
  public async exists(): Promise<boolean> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      id,
    } = this;

    const instructionCounter = await settlement.instructionCounter();

    return id.gt(new BigNumber(0)) && id.lt(u64ToBigNumber(instructionCounter));
  }

  /**
   * This method verifies whether the instruction exists and returns if middleware is available.
   *
   * @throws if instruction does not exists
   */
  private async getMiddlewareInfoAndCheckIfInstructionExists(): Promise<boolean> {
    const { context } = this;

    const [isMiddlewareAvailable, exists] = await Promise.all([
      context.isMiddlewareAvailable(),
      this.exists(),
    ]);

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'Instruction does not exists',
        data: {
          instructionId: this.id,
        },
      });
    }
    return isMiddlewareAvailable;
  }

  /**
   * @hidden
   *
   * @throws if the Instruction was executed or rejected, as the chain then deletes its legs and affirmations
   */
  private async assertNotPruned(): Promise<void> {
    if (await this.isExecuted()) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'Instruction has already been executed/rejected and it was purged from chain',
      });
    }
  }

  /**
   * @hidden
   *
   * Fetches the instruction details from middleware
   *
   * @throws if instruction data is not yet processed by the middleware
   */
  private async getInstructionFromMiddleware(): Promise<MiddlewareInstruction> {
    const instruction = await this.findInstructionInMiddleware();

    if (!instruction) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'Instruction is not yet processed by the middleware',
      });
    }

    return instruction;
  }

  /**
   * @hidden
   *
   * Fetches the instruction details from middleware, or `undefined` if it has not processed it yet
   */
  private async findInstructionInMiddleware(): Promise<MiddlewareInstruction | undefined> {
    const { context, id } = this;

    const {
      data: {
        instructions: {
          nodes: [instruction],
        },
      },
    } = await context.queryMiddleware<Ensured<Query, 'instructions'>>(
      instructionsQuery({
        id,
      })
    );

    return instruction;
  }

  /**
   * Asserts that start value of pagination options based on middleware availability
   */
  private assertPaginationStart(
    isMiddlewareAvailable: boolean,
    paginationOpts?: PaginationOptions | MiddlewarePaginationOptions
  ): void {
    if (!paginationOpts) {
      return;
    }
    if (isMiddlewareAvailable) {
      if (typeof paginationOpts.start === 'string') {
        throw new PolymeshError({
          code: ErrorCode.ValidationError,
          message: '`start` should be of type BigNumber to query the data from middleware',
        });
      }
    } else if (typeof paginationOpts.start !== 'string') {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: '`start` should be of type string to query the data from chain',
      });
    }
  }

  /**
   * @hidden
   *
   * Retrieve information specific to this Instruction from chain
   *
   * @throws if instruction is executed/rejected and was pruned from chain
   */
  public async detailsFromChain(): Promise<InstructionDetails> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      id,
      context,
    } = this;

    const rawId = bigNumberToU64(id, context);

    const [{ createdAt, tradeDate, valueDate, settlementType: type, venueId }, rawStatus, memo] =
      await requestMulti<
        [
          typeof settlement.instructionDetails,
          typeof settlement.instructionStatuses,
          typeof settlement.instructionMemos
        ]
      >(context, [
        [settlement.instructionDetails, rawId],
        [settlement.instructionStatuses, rawId],
        [settlement.instructionMemos, rawId],
      ]);

    const internalStatus = meshInstructionStatusToInstructionStatus(rawStatus);

    const status = this.internalToExternalStatus(internalStatus);
    if (!status) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: executedMessage,
      });
    }

    return {
      status,
      createdAt: createdAt.isSome ? momentToDate(createdAt.unwrap()) : null,
      tradeDate: tradeDate.isSome ? momentToDate(tradeDate.unwrap()) : null,
      valueDate: valueDate.isSome ? momentToDate(valueDate.unwrap()) : null,
      venue: venueId.isSome ? new Venue({ id: u64ToBigNumber(venueId.unwrap()) }, context) : null,
      memo: memo.isSome ? instructionMemoToString(memo.unwrap()) : null,
      ...meshSettlementTypeToEndCondition(type),
    };
  }

  /**
   * Retrieve information specific to this Instruction
   *
   * @note uses middleware (if available) to retrieve information, otherwise directly queries from the chain
   *
   * @throws if
   *  - instruction does not exists
   *  - instruction is not yet processed by the middleware (when querying from middleware)
   *  - instruction is executed/rejected and was pruned from chain (when querying from chain)
   */
  public async details(): Promise<InstructionDetails> {
    const { context } = this;

    const isMiddlewareAvailable = await this.getMiddlewareInfoAndCheckIfInstructionExists();

    if (isMiddlewareAvailable) {
      const instruction = await this.getInstructionFromMiddleware();

      const endCondition = middlewareInstructionToInstructionEndCondition(instruction);

      const { status, tradeDate, valueDate, venueId, memo, createdEvent } = instruction;

      return {
        status: middlewareInstructionStatusToInstructionStatus(status),
        createdAt: middlewareDateToDate(createdEvent!.block!.datetime),
        tradeDate: tradeDate ? middlewareDateToDate(tradeDate) : null,
        valueDate: valueDate ? middlewareDateToDate(valueDate) : null,
        venue: venueId ? new Venue({ id: new BigNumber(venueId) }, context) : null,
        memo: memo ?? null,
        ...endCondition,
      };
    }

    return this.detailsFromChain();
  }

  /**
   * Retrieve every authorization generated by this Instruction (status and authorizing Identity or Account)
   *
   * @note supports pagination.
   * @note uses middleware (if available) to retrieve information, otherwise directly queries from the chain
   *
   * @throws if
   *  - instruction does not exists
   *  - instruction is executed/rejected and was pruned from chain (when querying from chain)
   */
  public async getAffirmations(
    paginationOpts?: PaginationOptions | MiddlewarePaginationOptions
  ): Promise<ResultSet<InstructionAffirmation>> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      id,
      context,
    } = this;

    const isMiddlewareAvailable = await this.getMiddlewareInfoAndCheckIfInstructionExists();

    this.assertPaginationStart(isMiddlewareAvailable, paginationOpts);

    if (isMiddlewareAvailable) {
      const start = paginationOpts?.start as BigNumber;
      const {
        data: {
          instructionAffirmations: { nodes: affirmations, totalCount },
        },
      } = await context.queryMiddleware<Ensured<Query, 'instructionAffirmations'>>(
        instructionAffirmationsQuery(
          {
            instructionId: id,
            isMediator: false,
          },
          paginationOpts?.size,
          start
        )
      );

      const count = new BigNumber(totalCount);

      const data = affirmations.map(affirmation =>
        middlewareAffirmationToInstructionAffirmation(affirmation, context)
      );

      const next = calculateNextKey(count, data.length, start);
      return {
        data,
        count,
        next,
      };
    }

    const isExecuted = await this.isExecuted();

    if (isExecuted) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: executedMessage,
      });
    }

    const { entries, lastKey: next } = await requestPaginated(settlement.affirmsReceived, {
      arg: bigNumberToU64(id, context),
      paginationOpts: paginationOpts as PaginationOptions,
    });

    const data = entries.map(([{ args }, meshAffirmationStatus]) => {
      const [, rawAccountHolder] = args;

      return holderToInstructionAffirmation(
        meshAssetHolderToAssetHolder(rawAccountHolder, context),
        meshAffirmationStatusToAffirmationStatus(meshAffirmationStatus)
      );
    });

    return {
      data,
      next,
    };
  }

  /**
   * Retrieve the affirmations of the given holders from the chain, in the order the holders are given
   *
   * @param args.holders - Portfolios or Accounts on the legs of this Instruction
   *
   * @note the status of a holder that is not on the legs is `Unknown`
   * @note {@link getAffirmations} uses the middleware when there is one, so an affirmation made moments
   *   ago can be missing from it
   *
   * @throws if the Instruction was executed or rejected, as the chain then deletes its affirmations
   */
  public async getHolderAffirmations(args: {
    holders: AssetHolderLike[];
  }): Promise<InstructionAffirmation[]> {
    const { id, context } = this;

    const rawId = bigNumberToU64(id, context);
    const holders = args.holders.map(holder => assetHolderLikeToAssetHolder(holder, context));

    const [statuses] = await Promise.all([
      getHolderAffirmationStatuses(
        holders.map(holder => [
          assetHolderIdToMeshAssetHolder(assetHolderLikeToAssetHolderId(holder), context),
          rawId,
        ]),
        context
      ),
      this.assertNotPruned(),
    ]);

    return holders.map((holder, index) => holderToInstructionAffirmation(holder, statuses[index]!));
  }

  /**
   * @hidden
   *
   * Retrieve all legs of this Instruction from chain
   *
   * @note supports pagination
   *
   * @throws if the instruction is executed/rejected and was pruned from chain
   */
  public async getLegsFromChain(paginationOpts?: PaginationOptions): Promise<ResultSet<Leg>> {
    const {
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      context,
      id,
    } = this;

    const instruction = new Instruction({ id }, context);
    const isExecuted = await instruction.isExecuted();

    if (isExecuted) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'Instruction has already been executed/rejected and it was purged from chain',
      });
    }

    const { entries: legs, lastKey: next } = await requestPaginated(settlement.instructionLegs, {
      arg: bigNumberToU64(id, context),
      paginationOpts: paginationOpts as PaginationOptions,
    });

    const data = [...legs]
      .sort((a, b) => u64ToBigNumber(a[0].args[1]).minus(u64ToBigNumber(b[0].args[1])).toNumber())
      .map(([, leg]) => {
        if (leg.isSome) {
          const legValue: PolymeshPrimitivesSettlementLeg = leg.unwrap();
          if (legValue.isFungible) {
            const { sender, receiver, amount, assetId: rawAssetId } = legValue.asFungible;

            const assetId = assetIdToString(rawAssetId);
            const from = meshAssetHolderToAssetHolder(sender, context);
            const to = meshAssetHolderToAssetHolder(receiver, context);

            return {
              from,
              to,
              amount: balanceToBigNumber(amount),
              asset: new FungibleAsset({ assetId }, context),
            };
          } else if (legValue.isNonFungible) {
            const { sender, receiver, nfts } = legValue.asNonFungible;

            const from = meshAssetHolderToAssetHolder(sender, context);
            const to = meshAssetHolderToAssetHolder(receiver, context);
            const { assetId, ids } = meshNftToNftId(nfts);

            return {
              from,
              to,
              nfts: ids.map(nftId => new Nft({ assetId, id: nftId }, context)),
              asset: new NftCollection({ assetId }, context),
            };
          } else {
            const {
              senderIdentity,
              receiverIdentity,
              amount,
              ticker: rawTicker,
            } = legValue.asOffChain;

            const ticker = tickerToString(rawTicker);
            const from = identityIdToString(senderIdentity);
            const to = identityIdToString(receiverIdentity);

            return {
              from: new Identity({ did: from }, context),
              to: new Identity({ did: to }, context),
              offChainAmount: balanceToBigNumber(amount),
              asset: ticker,
            };
          }
        } else {
          throw new Error(
            'Instruction has already been executed/rejected and it was purged from chain'
          );
        }
      });

    return {
      data,
      next,
    };
  }

  /**
   * Retrieve all legs of this Instruction
   *
   * @note supports pagination
   * @note uses middleware (if available) to retrieve information, otherwise directly queries from the chain
   *
   * @throws if
   *  - instruction does not exists
   *  - instruction is not yet processed by the middleware (when querying from middleware)
   *  - instruction is executed/rejected and was pruned from chain (when querying from chain)
   */
  public async getLegs(
    paginationOpts?: PaginationOptions | MiddlewarePaginationOptions
  ): Promise<ResultSet<Leg>> {
    const { id, context } = this;

    const isMiddlewareAvailable = await this.getMiddlewareInfoAndCheckIfInstructionExists();

    this.assertPaginationStart(isMiddlewareAvailable, paginationOpts);
    if (isMiddlewareAvailable) {
      const start = paginationOpts?.start as BigNumber;

      const {
        data: {
          legs: { nodes, totalCount },
        },
      } = await context.queryMiddleware<Ensured<Query, 'legs'>>(
        legsQuery(
          {
            instructionId: id,
          },
          paginationOpts?.size,
          start
        )
      );

      const data = nodes.map(leg => middlewareLegToLeg(leg, context));

      const count = new BigNumber(totalCount);

      const next = calculateNextKey(count, data.length, start);
      return {
        data,
        count,
        next,
      };
    }

    return this.getLegsFromChain(paginationOpts as PaginationOptions);
  }

  /**
   * Retrieve current status of this Instruction
   *
   * @note the status is read from the chain, and the event that set it from the middleware. The
   *   `eventIdentifier` is `null` if the middleware is unavailable or has not processed it yet
   *
   * @throws if the Instruction does not exist, or if it was settled before the chain kept statuses
   *   (before Polymesh 6.0) and the middleware can't supply its status
   */
  public async getStatus(): Promise<InstructionStatusResult> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
      id,
    } = this;

    // the chain's status decides wherever it has one; the middleware supplies the event
    const rawStatus = await settlement.instructionStatuses(bigNumberToU64(id, context));
    const status = meshInstructionStatusToInstructionStatus(rawStatus);

    if (status === InternalInstructionStatus.Pending) {
      return { status: InstructionStatus.Pending };
    }

    if (status === InternalInstructionStatus.Unknown && !(await this.exists())) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: "The Instruction doesn't exist",
      });
    }

    if (status === InternalInstructionStatus.Unknown) {
      const { status: middlewareStatus, updatedEvent } = await this.getInstructionFromMiddleware();

      // an instruction settled before the chain kept statuses apart from its pruned details has
      // none, so the middleware's decides
      const settled = Object.values(settledStatuses).find(
        ({ middleware }) => middleware === middlewareStatus
      );

      if (!settled) {
        throw new PolymeshError({
          code: ErrorCode.DataUnavailable,
          message: "It isn't possible to determine the current status of this Instruction",
          data: { middlewareStatus },
        });
      }

      return {
        status: settled.status,
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        eventIdentifier: middlewareEventToEventIdentifier(updatedEvent!),
      };
    }

    const { status: sdkStatus, middleware } = settledStatuses[status];

    const instruction = (await context.isMiddlewareAvailable())
      ? await this.findInstructionInMiddleware()
      : undefined;

    // every status change sets the row's `updatedEvent`, so a matching status means it is that event
    let eventIdentifier =
      instruction?.status === middleware
        ? middlewareEventToEventIdentifier(instruction.updatedEvent!)
        : null;

    // except that a lock can be renewed with no change of status, so it can be an earlier lock's
    if (eventIdentifier && status === InternalInstructionStatus.LockedForExecution) {
      const rawLockedAt = await settlement.lockedTimestamp(bigNumberToU64(id, context));

      if (rawLockedAt.isSome && eventIdentifier.blockDate < momentToDate(rawLockedAt.unwrap())) {
        eventIdentifier = null;
      }
    }

    return {
      status: sdkStatus,
      eventIdentifier,
    };
  }

  /**
   * Reject this instruction
   *
   * @note reject on `SettleOnAffirmation` will execute the settlement and it will fail immediately.
   * @note reject on `SettleOnBlock` behaves just like unauthorize
   * @note reject on `SettleManual` behaves just like unauthorize
   */
  public reject: OptionalArgsProcedureMethod<RejectInstructionParams, Instruction>;

  /**
   * Affirm this instruction (authorize)
   */
  public affirm: OptionalArgsProcedureMethod<AffirmInstructionParams, Instruction>;

  /**
   * Reject this instruction as a mediator
   *
   * @note reject on `SettleOnAffirmation` will execute the settlement and it will fail immediately.
   * @note reject on `SettleOnBlock` behaves just like unauthorize
   * @note reject on `SettleManual` behaves just like unauthorize
   */
  public rejectAsMediator: NoArgsProcedureMethod<Instruction>;

  /**
   * Affirm this instruction as a mediator (authorize)
   */
  public affirmAsMediator: OptionalArgsProcedureMethod<AffirmAsMediatorParams, Instruction>;

  /**
   * Executes an Instruction of type `SettleManual`, one that has `Failed`, or one of type
   *   `SettleAfterLock` that is locked for execution
   *
   * @note a locked Instruction can only be executed by one of its mediators, and only until its lock
   *   lapses (see {@link getLockedInfo})
   */
  public executeManually: OptionalArgsProcedureMethod<ExecuteManualInstructionParams, Instruction>;

  /**
   * Locks an Instruction of type `SettleAfterLock` for execution. Only a mediator of the instruction can lock the instruction.
   *
   * @note An Instruction can only be locked if
   *  - it has been affirmed by all parties
   *  - it is pending or has failed at least one time
   *  - all mediator affirmations are valid
   *  - all assets are in allowed venue list
   *  - all senders have the right amount of assets being transferred
   *  - all senders and receivers are compliant
   *  - all assets' statistics are still valid
   *  - there are no frozen assets
   *
   * @throws if any of the above conditions are not met
   */
  public lockForExecution: NoArgsProcedureMethod<Instruction>;

  /**
   * Unlocks an Instruction that is currently `LockedForExecution`, moving it back to `Pending`. Only a mediator of the instruction can unlock it.
   *
   * @note After unlocking, the mediator must wait for the relock cooldown period (see {@link getRelockStatus}) before locking the instruction again. This gives other parties time to reject the instruction if they wish to back out.
   */
  public unlockForExecution: NoArgsProcedureMethod<Instruction>;

  /**
   * Return the Instruction's ID
   */
  public toHuman(): string {
    return this.id.toString();
  }

  /**
   * Retrieve all the involved portfolios in this Instruction where the given identity is a custodian of
   */
  public async getInvolvedPortfolios(args: {
    did: string;
  }): Promise<(DefaultPortfolio | NumberedPortfolio)[]> {
    const { did } = args;
    const { id, context } = this;

    const { data: firstLegs, count } = await this.getLegs();
    let legs = firstLegs;

    // the middleware returns at most its `--query-limit` legs a request (100 by default), but an
    // instruction can have up to 120 (10 fungible, 10 off-chain, 100 NFT). The chain read is never short
    if (count?.gt(legs.length)) {
      const nodes = await queryAllMiddlewarePages(
        context,
        (size, start) => legsQuery({ instructionId: id }, size, start),
        'legs'
      );
      legs = nodes.map(leg => middlewareLegToLeg(leg, context));
    }

    const getPortfoliosFromLeg = async (
      leg: Leg
    ): Promise<(DefaultPortfolio | NumberedPortfolio)[]> => {
      const involvedPortfolios: (DefaultPortfolio | NumberedPortfolio)[] = [];

      if (!isOffChainLeg(leg)) {
        const { from, to } = leg;

        const checkCustody = async (assetHolder: AssetHolder): Promise<void> => {
          if (assetHolder instanceof Account) {
            return;
          }
          const exists = await assetHolder.exists();
          if (exists) {
            const isCustodied = await assetHolder.isCustodiedBy({ identity: did });
            if (isCustodied) {
              involvedPortfolios.push(assetHolder);
            }
          } else if (assetHolder.owner.did === did) {
            involvedPortfolios.push(assetHolder);
          }
        };

        await Promise.all([checkCustody(from), checkCustody(to)]);
      }

      return involvedPortfolios;
    };

    const allPortfoliosArrays = await Promise.all(legs.map(leg => getPortfoliosFromLeg(leg)));
    const portfolios = allPortfoliosArrays.flat();

    return portfolios;
  }

  /**
   * Returns the mediators for the Instruction, along with their affirmation status
   *
   * @note uses middleware (if available) to retrieve information, otherwise directly queries from the chain
   *
   * @throws if
   *  - instruction does not exists
   *  - instruction is not yet processed by the middleware (when querying from middleware)
   *  - instruction is executed/rejected and was pruned from chain (when querying from chain)
   */
  public async getMediators(): Promise<MediatorAffirmation[]> {
    const {
      id,
      context,
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
    } = this;

    const isMiddlewareAvailable = await this.getMiddlewareInfoAndCheckIfInstructionExists();

    if (isMiddlewareAvailable) {
      const [
        { mediators },
        {
          data: {
            instructionAffirmations: { nodes: mediatorAffirmations },
          },
        },
      ] = await Promise.all([
        this.getInstructionFromMiddleware(),
        // an instruction has at most 4 mediators, so their affirmations fit in one page
        context.queryMiddleware<Ensured<Query, 'instructionAffirmations'>>(
          instructionAffirmationsQuery({
            instructionId: id,
            isMediator: true,
          })
        ),
      ]);

      return middlewareAffirmationsToMediatorAffirmations(
        mediators as string[],
        mediatorAffirmations,
        context
      );
    }

    const rawId = bigNumberToU64(id, context);

    const rawAffirms = await settlement.instructionMediatorsAffirmations.entries(rawId);

    return rawAffirms.map(([key, affirmStatus]) => {
      const rawDid = key.args[1];
      const did = identityIdToString(rawDid);
      const identity = new Identity({ did }, context);

      const { status, expiry } = mediatorAffirmationStatusToStatus(affirmStatus);

      return { identity, status, expiry };
    });
  }

  /**
   * Retrieve what has happened to this Instruction, such as it being created, affirmed, locked or
   *   executed: one row per event, with who did it. Newest first unless `opts.orderBy` says otherwise
   *
   * @param opts.eventId - filters results by event
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note naming the mediators gives one row for each of them
   * @note uses the middleware V2
   * @note supports pagination
   */
  public async getHistory(
    opts: MiddlewarePaginationOptions & {
      eventId?: InstructionEventEnum;
      orderBy?: InstructionEventsOrderBy | InstructionEventsOrderBy[];
    } = {}
  ): Promise<ResultSet<HistoricInstructionEvent>> {
    const { context, id } = this;
    const { eventId, size, start, orderBy } = opts;

    const {
      data: {
        instructionEvents: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'instructionEvents'>>(
      instructionEventsQuery(
        { instructionId: id, ...(eventId ? { event: eventId } : {}) },
        size,
        start,
        orderBy
      )
    );

    const data = nodes.map(node =>
      middlewareInstructionEventToHistoricInstructionEvent(node, context)
    );

    const count = new BigNumber(totalCount);

    return {
      data,
      next: calculateNextKey(count, data.length, start),
      count,
    };
  }

  /**
   * Returns affirmation statuses for offchain legs in this Instruction
   *
   * @note uses middleware (if available) to retrieve information, otherwise directly queries from the chain
   *
   * @throws if
   *  - instruction does not exists
   *  - instruction is not yet processed by the middleware (when querying from middleware)
   *  - instruction is executed/rejected and was pruned from chain (when querying from chain)
   */
  public async getOffChainAffirmations(): Promise<OffChainAffirmation[]> {
    const {
      id,
      context,
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
    } = this;

    const isMiddlewareAvailable = await this.getMiddlewareInfoAndCheckIfInstructionExists();

    if (isMiddlewareAvailable) {
      const {
        data: {
          legs: { nodes: legs },
        },
      } = await context.queryMiddleware<Ensured<Query, 'legs'>>(
        // an instruction has at most 10 off-chain legs, so they fit in one middleware page
        legsQuery({ instructionId: id, legType: LegTypeEnum.OffChain })
      );

      if (!legs.length) {
        // throws if the middleware has not processed the Instruction
        await this.getInstructionFromMiddleware();
      }

      return legs.map(leg => ({
        legId: new BigNumber(leg.legIndex),
        status: offChainLegToAffirmationStatus(leg),
      }));
    }

    await this.assertNotPruned();

    const rawId = bigNumberToU64(id, context);

    const rawAffirms = await settlement.offChainAffirmations.entries(rawId);

    return rawAffirms.map(
      ([
        {
          args: [, rawLegId],
        },
        affirmStatus,
      ]) => {
        const legId = u64ToBigNumber(rawLegId);
        const status = meshAffirmationStatusToAffirmationStatus(affirmStatus);

        return { legId, status };
      }
    );
  }

  /**
   * Returns affirmation status for a specific offchain leg in this Instruction
   *
   * @param args.legId index of the leg whose affirmation status is to be fetched
   *
   * @note uses middleware (if available) to retrieve information, otherwise directly queries from the chain
   *
   * @throws if
   *  - instruction does not exists
   *  - legId provided is not an off-chain leg
   *  - instruction is not yet processed by the middleware (when querying from middleware)
   *  - instruction is executed/rejected and was pruned from chain (when querying from chain)
   */
  public async getOffChainAffirmationForLeg(args: {
    legId: BigNumber;
  }): Promise<AffirmationStatus> {
    const {
      id,
      context,
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
    } = this;

    const { legId } = args;

    const isMiddlewareAvailable = await this.getMiddlewareInfoAndCheckIfInstructionExists();

    if (isMiddlewareAvailable) {
      const {
        data: {
          legs: {
            nodes: [leg],
          },
        },
      } = await context.queryMiddleware<Ensured<Query, 'legs'>>(
        legsQuery({
          instructionId: id,
          legIndex: legId.toNumber(),
          legType: LegTypeEnum.OffChain,
        })
      );

      if (!leg) {
        // throws if the middleware has not processed the Instruction
        await this.getInstructionFromMiddleware();

        throw new PolymeshError({
          code: ErrorCode.DataUnavailable,
          message: 'The given leg ID is not an off-chain leg',
        });
      }

      return offChainLegToAffirmationStatus(leg);
    }

    await this.assertNotPruned();

    const rawId = bigNumberToU64(id, context);

    const rawLegId = bigNumberToU64(legId, context);

    const rawAffirmStatus = await settlement.offChainAffirmations(rawId, rawLegId);

    return meshAffirmationStatusToAffirmationStatus(rawAffirmStatus);
  }

  /**
   * Returns the execution status of a specific leg in this Instruction
   *
   * @param args.legId index of the leg whose status is to be fetched
   */
  public async getLegStatus(args: { legId: BigNumber }): Promise<LegStatus> {
    const {
      id,
      context,
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
    } = this;

    const { legId } = args;

    const rawId = bigNumberToU64(id, context);

    const rawLegId = bigNumberToU64(legId, context);

    const rawLegStatus = await settlement.instructionLegStatus(rawId, rawLegId);

    return meshLegStatusToLegStatus(rawLegStatus, context);
  }

  /**
   * Retrieve the reasons the chain finds, in its current state, not to execute this Instruction
   *
   * @note an empty list does not guarantee that the Instruction will execute. The chain checks each leg
   *   by itself, against the balances and investor counts of now, but executes the legs in order. Two
   *   legs that each pass can together break a limit on the number of investors, and a leg reported
   *   here can pass once an earlier one has made room for it
   * @note not checked: who executes the Instruction, whether its end block was reached, and whether
   *   one made with `endAfterLock` has been locked, without which the chain won't execute it
   * @note also not checked: whether the two holders of a fungible leg now belong to the same Identity, which
   *   can happen if an Account joined the other holder's Identity since the Instruction was added. The
   *   chain refuses to execute such a leg. {@link api/client/Assets!Assets.transferFunds | assets.transferFunds}
   *   moves Assets between two holders of one Identity without an Instruction
   * @note the reasons are those of the Instruction as a whole, and are not told apart by leg. Check a
   *   leg by itself with `asset.settlements.canTransfer()`
   * @note tokens and NFTs that are locked count as available, since an affirmed leg locks its own. For
   *   a sender that has yet to affirm, `canTransfer()` says whether they are free
   * @note an Instruction locked for execution is reported as `InvalidInstructionStatusForExecution`,
   *   although a mediator can execute it until its lock lapses (see {@link getLockedInfo}). The chain
   *   checks less when executing one, so other reasons may not stop it either
   * @note on Polymesh 8.1.1, tokens or a holder that an Asset agent has frozen are not reported, though
   *   the chain refuses the transfer
   */
  public async getExecutionReport(): Promise<
    (TransferError | InstructionExecutionError | string)[]
  > {
    const {
      id,
      context,
      context: {
        polymeshApi: {
          call: { settlementApi },
        },
      },
    } = this;

    const rawReport = await settlementApi.getExecuteInstructionReport<Vec<DispatchError>>(
      bigNumberToU64(id, context)
    );

    return executionReportToErrors(rawReport, context);
  }

  /**
   * @hidden
   */
  private internalToExternalStatus(status: InternalInstructionStatus): InstructionStatus | null {
    switch (status) {
      case InternalInstructionStatus.Pending:
        return InstructionStatus.Pending;
      case InternalInstructionStatus.Failed:
        return InstructionStatus.Failed;
      case InternalInstructionStatus.Success:
        return InstructionStatus.Success;
      case InternalInstructionStatus.Rejected:
        return InstructionStatus.Rejected;
      case InternalInstructionStatus.LockedForExecution:
        return InstructionStatus.LockedForExecution;
    }

    return null;
  }

  /**
   * Generate an offchain affirmation receipt for a specific leg and UID
   *
   * @param args.legId index of the offchain leg in this instruction
   * @param args.uid UID of the receipt
   * @param args.metadata (optional) metadata to be associated with the receipt
   * @param args.signer (optional) Signer to be used to generate receipt signature. Defaults to signing Account associated with the SDK
   * @param args.signerKeyRingType (optional) keyring type of the signer. Defaults to 'Sr25519'
   * @param args.expiresAt timestamp at which the receipt expires and can no longer be used to affirm
   */
  public async generateOffChainAffirmationReceipt(args: {
    legId: BigNumber;
    uid: BigNumber;
    metadata?: string;
    signer?: string | Account;
    signerKeyRingType?: SignerKeyRingType;
    expiresAt: Date;
  }): Promise<OffChainAffirmationReceipt> {
    const {
      id,
      context,
      context: {
        polymeshApi: {
          query: { settlement },
        },
      },
    } = this;

    const {
      legId,
      uid,
      metadata,
      signer,
      signerKeyRingType = SignerKeyRingType.Sr25519,
      expiresAt,
    } = args;

    const rawId = bigNumberToU64(id, context);
    const rawLegId = bigNumberToU64(legId, context);

    const rawOptionalLeg = await settlement.instructionLegs(rawId, rawLegId);

    if (rawOptionalLeg.isNone) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: 'Leg does not exist',
      });
    }

    const rawLeg = rawOptionalLeg.unwrap();

    if (!rawLeg.isOffChain) {
      throw new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'Receipt payload can only be generated for offchain legs',
      });
    }

    const { senderIdentity, receiverIdentity, ticker, amount } = rawLeg.asOffChain;

    const rawUid = bigNumberToU64(uid, context);

    const payloadStrings: string[] = [
      stringToHex('<Bytes>'),
      context.polymeshApi.genesisHash.toHex(),
      rawUid.toHex(true),
      // the chain encodes the label as a SCALE `&[u8]`, which is length
      // prefixed - `Bytes.toHex()` strips that prefix, so `toU8a()` (the
      // full wire encoding) has to be used instead
      u8aToHex(stringToBytes('Polymesh Settlement Receipt', context).toU8a()),
      dateToMoment(expiresAt, context).toHex(true),
      rawId.toHex(true),
      rawLegId.toHex(true),
      senderIdentity.toHex(),
      receiverIdentity.toHex(),
      ticker.toHex(),
      amount.toHex(true),
      stringToHex('</Bytes>'),
    ];

    const rawPayload = hexAddPrefix(payloadStrings.map(e => hexStripPrefix(e)).join(''));

    const signatureValue = await context.getSignature({
      rawPayload,
      signer,
    });

    return {
      uid,
      legId,
      signer: signer || context.getSigningAccount(),
      signature: {
        type: signerKeyRingType,
        value: signatureValue,
      },
      metadata,
      expiresAt,
    };
  }
}
