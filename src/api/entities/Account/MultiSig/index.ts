import { AccountId32 } from '@polkadot/types/interfaces';
import { u64 } from '@polkadot/types-codec';
import BigNumber from 'bignumber.js';

import { UniqueIdentifiers } from '~/api/entities/Account';
import { MultiSigProposal } from '~/api/entities/MultiSigProposal';
import { setMultiSigAdmin } from '~/api/procedures/setMultiSigAdmin';
import {
  Account,
  Context,
  Identity,
  modifyMultiSig,
  PolymeshError,
  removeMultiSigPayer,
} from '~/internal';
import { multiSigProposalsQuery } from '~/middleware/queries/multisigs';
import { CallIdEnum, ModuleIdEnum, MultiSigProposalsOrderBy, Query } from '~/middleware/types';
import { MultiSigProposalStatusEnum } from '~/middleware/typesV1';
import {
  AnyJson,
  ErrorCode,
  HistoricalMultiSigProposal,
  MiddlewarePaginationOptions,
  ModifyMultiSigParams,
  MultiSigDetails,
  NoArgsProcedureMethod,
  ProcedureMethod,
  ProposalStatus,
  ResultSet,
  SetMultiSigAdminParams,
  TxTag,
} from '~/types';
import { Ensured } from '~/types/utils';
import {
  accountIdToString,
  addressToKey,
  extrinsicIdentifierToTxTag,
  identityIdToString,
  meshProposalStateToProposalStatus,
  middlewareDateToDate,
  middlewareEventToEventIdentifier,
  middlewareMultiSigProposalVoteToMultiSigProposalVote,
  middlewareProposalStateToProposalStatus,
  stringToAccountId,
  u64ToBigNumber,
} from '~/utils/conversion';
import { asAccount, calculateNextKey, createProcedureMethod, optionize } from '~/utils/internal';

/**
 * @hidden
 *
 * One call a proposal dispatches, as the middleware stores it in `MultiSigProposal.params`
 */
interface MiddlewareProposedCall {
  /**
   * the pallet, lowercased
   */
  module: string;
  /**
   * the call's name, in snake_case
   */
  call: string;
  /**
   * null when the middleware could not encode them
   */
  args: { [key: string]: AnyJson } | null;
}

/**
 * @hidden
 *
 * The parts of `MultiSigProposal.params` the SDK reads: what a proposal dispatches. The middleware
 *   also stores `isBridge`, which the call shows, `expiry`, which the `expiresAt` column holds,
 *   and `autoClose`, which only runtimes before 7.0 had
 */
interface MiddlewareProposalParams {
  isBatch: boolean;
  /**
   * the batch's call name in snake_case, such as `batch_all`. Null when the proposal is not a batch
   */
  batchCall?: string | null;
  /**
   * null when the middleware can't tell which call proposed to the MultiSig
   */
  proposals?: MiddlewareProposedCall[] | null;
}

/**
 * @hidden
 */
function proposedCallToTxTagAndArgs({ module, call, args }: MiddlewareProposedCall): {
  txTag: TxTag;
  args: AnyJson | null;
} {
  return {
    txTag: extrinsicIdentifierToTxTag({
      moduleId: module as ModuleIdEnum,
      callId: call as CallIdEnum,
    }),
    args,
  };
}

/**
 * @hidden
 *
 * The call a proposal dispatches, or for a batch, the batch and each call in it
 */
function proposalParamsToTxTagAndArgs(
  params: MiddlewareProposalParams
): Pick<HistoricalMultiSigProposal, 'txTag' | 'args'> {
  const { isBatch, batchCall, proposals } = params;

  if (isBatch && proposals) {
    return {
      txTag: extrinsicIdentifierToTxTag({
        moduleId: ModuleIdEnum.Utility,
        callId: (batchCall ?? CallIdEnum.Batch) as CallIdEnum,
      }),
      args: proposals.map(proposedCallToTxTagAndArgs),
    };
  }

  const [proposed] = proposals ?? [];

  // the middleware can't tell which call proposed to the MultiSig
  if (!proposed) {
    return { txTag: null, args: null };
  }

  return proposedCallToTxTagAndArgs(proposed);
}

/**
 * Represents a MultiSig Account. A MultiSig Account is composed of one or more signing Accounts. In order to submit a transaction, a specific amount of those signing Accounts must approve it first
 */
export class MultiSig extends Account {
  /**
   * @hidden
   */
  public constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    this.modify = createProcedureMethod(
      {
        getProcedureAndArgs: modifyArgs => [modifyMultiSig, { multiSig: this, ...modifyArgs }],
      },
      context
    );

    this.setAdmin = createProcedureMethod(
      { getProcedureAndArgs: adminArgs => [setMultiSigAdmin, { multiSig: this, ...adminArgs }] },
      context
    );

    this.removePayer = createProcedureMethod(
      {
        getProcedureAndArgs: () => [removeMultiSigPayer, { multiSig: this }],
        voidArgs: true,
      },
      context
    );
  }

  /**
   * Return details about this MultiSig such as the signing Accounts and the required number of signatures to execute a MultiSigProposal
   */
  public async details(): Promise<MultiSigDetails> {
    const {
      context: {
        polymeshApi: {
          query: { multiSig },
        },
      },
      context,
      address,
    } = this;

    const rawAddress = stringToAccountId(address, context);
    const [rawSigners, rawSignersRequired] = await Promise.all([
      multiSig.multiSigSigners.entries(rawAddress),
      multiSig.multiSigSignsRequired(rawAddress),
    ]);
    const signers = rawSigners.map(
      ([
        {
          args: [, signatory],
        },
      ]) => {
        const signerAddress = accountIdToString(signatory);
        return new Account({ address: signerAddress }, context);
      }
    );
    const requiredSignatures = u64ToBigNumber(rawSignersRequired);

    return { signers, requiredSignatures };
  }

  /**
   * Given an ID, fetch a {@link MultiSigProposal} for this MultiSig
   *
   * @throws if the MultiSigProposal is not found
   */
  public async getProposal(args: { id: BigNumber }): Promise<MultiSigProposal> {
    const { id } = args;
    const { address, context } = this;
    const proposal = new MultiSigProposal({ multiSigAddress: address, id }, context);

    const exists = await proposal.exists();

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: `Proposal with ID "${id}" was not found`,
      });
    }

    return proposal;
  }

  /**
   * Return all active {@link MultiSigProposal | MultiSig Proposals} for this MultiSig Account
   */
  public async getProposals(): Promise<MultiSigProposal[]> {
    const {
      context: {
        polymeshApi: {
          query: { multiSig },
        },
      },
      context,
      address,
    } = this;

    const rawAddress = stringToAccountId(address, context);

    const [rawProposalEntries, rawLastInvalidProposal] = await Promise.all([
      multiSig.proposals.entries(rawAddress),
      multiSig.lastInvalidProposal(rawAddress),
    ]);

    const lastInvalidProposal = rawLastInvalidProposal.isSome
      ? u64ToBigNumber(rawLastInvalidProposal.unwrap())
      : new BigNumber(-1);

    const validProposals: MultiSigProposal[] = [];

    const queries: (AccountId32 | u64)[][] = [];

    rawProposalEntries.forEach(
      ([
        {
          args: [rawKey, rawId],
        },
      ]) => {
        const id = u64ToBigNumber(rawId);
        if (id.gt(lastInvalidProposal)) {
          validProposals.push(new MultiSigProposal({ multiSigAddress: address, id }, context));
          queries.push([rawKey, rawId]);
        }
      }
    );

    if (!validProposals.length) {
      return [];
    }

    const details = await multiSig.proposalStates.multi(queries);

    const statuses = details.map(stateOpt => {
      if (stateOpt.isSome) {
        const state = stateOpt.unwrap();
        return meshProposalStateToProposalStatus(state);
      }
      return ProposalStatus.Invalid;
    });

    return validProposals.filter((_, index) => statuses[index] === ProposalStatus.Active);
  }

  /**
   * Return every {@link MultiSigProposal} this MultiSig Account has made, open or closed, newest
   *   first unless `orderBy` says otherwise
   *
   * @param opts.id - only the proposal with this ID, with its call and votes. No rows if there is none
   * @param opts.status - only the proposals in this status, or in any of these. The filter runs in
   *   the middleware, so `size`, `start` and `count` count only the proposals it keeps. An open
   *   proposal is `Active` until its expiry passes and `Expired` after, compared with this
   *   machine's clock. An empty list filters nothing out
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note {@link getProposals} reads the open proposals from the chain, so it includes any the
   *   middleware has not processed yet. `getHistoricalProposals({ status: ProposalStatus.Active })`
   *   lists them with their calls, creators and votes in one middleware request instead
   */
  public async getHistoricalProposals(
    opts?: MiddlewarePaginationOptions & {
      id?: BigNumber;
      status?: ProposalStatus | ProposalStatus[];
      orderBy?: MultiSigProposalsOrderBy | MultiSigProposalsOrderBy[];
    }
  ): Promise<ResultSet<HistoricalMultiSigProposal>> {
    const { context, address } = this;
    const { size, start, orderBy, id, status: statusFilter } = opts ?? {};

    // one moment for the filter and every row, so that a proposal can't be read as open by one and
    // expired by the other
    const now = new Date();

    const {
      data: {
        multiSigProposals: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'multiSigProposals'>>(
      multiSigProposalsQuery(
        {
          multisigId: address,
          proposalId: id?.toNumber(),
          status: statusFilter === undefined ? undefined : [statusFilter].flat(),
          now,
        },
        size,
        start,
        orderBy
      )
    );

    const data = nodes.map(
      ({
        proposalId,
        status,
        approvalCount,
        rejectionCount,
        params,
        expiresAt,
        failureReason,
        creatorAccountId,
        createdEvent,
        updatedEvent,
        extrinsic,
        votes,
      }): HistoricalMultiSigProposal => {
        const expiry = optionize(middlewareDateToDate)(expiresAt);

        return {
          proposal: new MultiSigProposal(
            { id: new BigNumber(proposalId), multiSigAddress: address },
            context
          ),
          status: middlewareProposalStateToProposalStatus(
            status as MultiSigProposalStatusEnum,
            expiry,
            now
          ),
          approvalAmount: new BigNumber(approvalCount),
          rejectionAmount: new BigNumber(rejectionCount),
          expiry,
          ...proposalParamsToTxTagAndArgs(params),
          creator: optionize(asAccount)(creatorAccountId, context),
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          createdAt: middlewareEventToEventIdentifier(createdEvent!),
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          updatedAt: middlewareEventToEventIdentifier(updatedEvent!),
          extrinsicIndex: extrinsic ? new BigNumber(extrinsic.extrinsicIdx) : null,
          failureReason: failureReason
            ? // a pallet error with no docs has empty details
              { errorType: failureReason.errorType, details: failureReason.details || null }
            : null,
          votes: votes.nodes.map(vote =>
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            middlewareMultiSigProposalVoteToMultiSigProposalVote(vote!, context)
          ),
        };
      }
    );

    const count = new BigNumber(totalCount);

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * Returns the Identity of the MultiSig admin. This Identity can add or remove signers directly without creating a MultiSigProposal first.
   */
  public async getAdmin(): Promise<Identity | null> {
    const {
      context: {
        polymeshApi: {
          query: { multiSig },
        },
      },
      context,
      address,
    } = this;

    const rawAddress = addressToKey(address, context);
    const rawAdminDid = await multiSig.adminDid(rawAddress);

    if (rawAdminDid.isNone) {
      return null;
    }

    const did = identityIdToString(rawAdminDid.unwrap());

    return new Identity({ did }, context);
  }

  /**
   * Returns the payer for the MultiSig, if set the primary account of the identity will pay for any fees the MultiSig may incur
   */
  public async getPayer(): Promise<Identity | null> {
    const {
      context: {
        polymeshApi: {
          query: { multiSig },
        },
      },
      context,
      address,
    } = this;

    const rawAddress = addressToKey(address, context);
    const rawPayingDid = await multiSig.payingDid(rawAddress);
    if (rawPayingDid.isNone) {
      return null;
    }

    const did = identityIdToString(rawPayingDid.unwrap());

    return new Identity({ did }, context);
  }

  /**
   * Modify the signers, or the number of signatures required, of the MultiSig
   *
   * @note signed by the primary Account of the MultiSig's admin Identity, the change is made directly.
   *   Signed by one of the MultiSig's signers, it is sent as a proposal of the MultiSig
   *   (`runAsProposal`), for its signers to approve. Either way, an added signer only joins the
   *   MultiSig once it accepts its Authorization Request, and signers are removed after any change
   *   to the required signatures is applied
   *
   * @throws if the signing Account is neither the primary Account of the admin Identity nor one of the
   *   MultiSig's signers
   * @throws if the signers being removed would leave fewer of the current signers than the required
   *   signatures (the new value if `requiredSignatures` is given, else the current one). For instance,
   *   swapping a signer of a 2 of 2 MultiSig is refused unless `requiredSignatures` is lowered to 1 in
   *   the same call
   */
  public modify: ProcedureMethod<
    Pick<ModifyMultiSigParams, 'signers' | 'requiredSignatures'>,
    void
  >;

  /**
   * Set an admin for the MultiSig, or remove it by passing `null`
   *
   * @note setting an admin must be signed by one of the MultiSig's signers, and sent as a proposal
   *   (`runAsProposal`). Removing one can be done the same way, or directly by the primary Account of
   *   the admin's Identity
   */
  public setAdmin: ProcedureMethod<SetMultiSigAdminParams, void>;

  /**
   * A MultiSig's creator is initially responsible for any fees the MultiSig may incur. This method allows for the
   * MultiSig to pay for it's own fees.
   *
   * @note This method must be called by one of the MultiSig signer's or by the paying identity.
   */
  public removePayer: NoArgsProcedureMethod<void>;
}
