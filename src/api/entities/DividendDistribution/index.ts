import { Option } from '@polkadot/types';
import { PalletCorporateActionsDistribution } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { chunk, flatten, remove } from 'lodash';

import {
  HumanReadable as CorporateActionHumanReadable,
  Params as CorporateActionParams,
  UniqueIdentifiers,
} from '~/api/entities/CorporateAction';
import { DistributionParticipant } from '~/api/entities/DividendDistribution/types';
import {
  Checkpoint,
  CheckpointSchedule,
  claimDividends,
  Context,
  CorporateActionBase,
  DefaultPortfolio,
  FungibleAsset,
  Identity,
  modifyCaCheckpoint,
  NumberedPortfolio,
  payDividends,
  PolymeshError,
  reclaimDividendDistributionFunds,
} from '~/internal';
import { distributionPaymentsQuery, distributionQuery } from '~/middleware/queries/distributions';
import { DistributionPaymentsOrderBy, Query } from '~/middleware/types';
import {
  CorporateActionKind,
  DistributionPayment,
  DividendDistributionDetails,
  ErrorCode,
  IdentityBalance,
  InputCaCheckpoint,
  MiddlewarePaginationOptions,
  ModifyCaCheckpointParams,
  NoArgsProcedureMethod,
  PayDividendsParams,
  ProcedureMethod,
  ResultSet,
  TargetTreatment,
} from '~/types';
import { ProcedureParams } from '~/types/internal';
import { Ensured, HumanReadableType, Modify, tuple } from '~/types/utils';
import { MAX_CONCURRENT_REQUESTS, MAX_DECIMALS, MAX_PAGE_SIZE } from '~/utils/constants';
import {
  balanceToBigNumber,
  boolToBoolean,
  corporateActionIdentifierToCaId,
  middlewareDistributionPaymentToDistributionPayment,
  stringToIdentityId,
} from '~/utils/conversion';
import {
  calculateNextKey,
  createProcedureMethod,
  getAssetIdForMiddleware,
  getIdentity,
  toHumanReadable,
  xor,
} from '~/utils/internal';

export interface HumanReadable extends CorporateActionHumanReadable {
  origin: HumanReadableType<DefaultPortfolio | NumberedPortfolio>;
  currency: string;
  perShare: string;
  maxAmount: string;
  expiryDate: string | null;
  paymentDate: string;
}

export interface DividendDistributionParams {
  origin: DefaultPortfolio | NumberedPortfolio;
  currency: string;
  perShare: BigNumber;
  maxAmount: BigNumber;
  expiryDate: null | Date;
  paymentDate: Date;
}

export type Params = CorporateActionParams & DividendDistributionParams;

const notExistsMessage = 'The Dividend Distribution no longer exists';

/**
 * Represents a Corporate Action via which an Asset issuer wishes to distribute dividends
 *   between a subset of the Asset Holders (targets)
 */
export class DividendDistribution extends CorporateActionBase {
  /**
   * Portfolio from which the dividends will be distributed
   */
  public origin: DefaultPortfolio | NumberedPortfolio;

  /**
   * Asset ID of the currency in which dividends are being distributed
   */
  public currency: string;

  /**
   * amount of `currency` to pay for each share held by the Asset Holders
   */
  public perShare: BigNumber;

  /**
   * maximum amount of `currency` to be distributed. Distributions are "first come, first served", so funds can be depleted before
   *   every Asset Holder receives their corresponding amount
   */
  public maxAmount: BigNumber;

  /**
   * date after which dividends can no longer be paid/reclaimed. A null value means the distribution never expires
   */
  public expiryDate: null | Date;

  /**
   * date starting from which dividends can be paid/reclaimed
   */
  public paymentDate: Date;

  /**
   * type of dividend distribution being represented. The chain enforces it to be either PredictableBenefit or UnpredictableBenefit
   */
  protected declare kind:
    | CorporateActionKind.UnpredictableBenefit
    | CorporateActionKind.PredictableBenefit;

  /**
   * @hidden
   */
  public constructor(args: UniqueIdentifiers & Params, context: Context) {
    const {
      origin,
      currency,
      perShare,
      maxAmount,
      expiryDate,
      paymentDate,
      ...corporateActionArgs
    } = args;

    super({ ...corporateActionArgs }, context);

    this.origin = origin;
    this.currency = currency;
    this.perShare = perShare;
    this.maxAmount = maxAmount;
    this.expiryDate = expiryDate;
    this.paymentDate = paymentDate;

    this.pay = createProcedureMethod(
      {
        getProcedureAndArgs: payDividendsArgs => [
          payDividends,
          { ...payDividendsArgs, distribution: this },
        ],
      },
      context
    );

    this.claim = createProcedureMethod(
      { getProcedureAndArgs: () => [claimDividends, { distribution: this }], voidArgs: true },
      context
    );

    this.modifyCheckpoint = createProcedureMethod<
      Modify<
        ModifyCaCheckpointParams,
        {
          checkpoint: InputCaCheckpoint;
        }
      >,
      ProcedureParams<typeof modifyCaCheckpoint>,
      void
    >(
      {
        getProcedureAndArgs: modifyCheckpointArgs => [
          modifyCaCheckpoint,
          { corporateAction: this, ...modifyCheckpointArgs },
        ],
      },
      context
    );

    this.reclaimFunds = createProcedureMethod(
      {
        getProcedureAndArgs: () => [reclaimDividendDistributionFunds, { distribution: this }],
        voidArgs: true,
      },
      context
    );
  }

  /**
   * Claim the Dividends corresponding to the signing Identity
   *
   * @note if `currency` is indivisible, the Identity's share will be rounded down to the nearest integer (after taxes are withheld)
   */
  public claim: NoArgsProcedureMethod<void>;

  /**
   * Modify the Distribution's Checkpoint
   */
  public modifyCheckpoint: ProcedureMethod<
    Modify<
      ModifyCaCheckpointParams,
      {
        checkpoint: InputCaCheckpoint;
      }
    >,
    void
  >;

  /**
   * Transfer the corresponding share of the dividends to a list of Identities
   *
   * @note due to performance issues, we do not validate that the distribution has enough remaining funds to pay the corresponding amount to the supplied Identities
   * @note if `currency` is indivisible, the Identity's share will be rounded down to the nearest integer (after taxes are withheld)
   */
  public pay: ProcedureMethod<PayDividendsParams, void>;

  /**
   * Reclaim any remaining funds back to the origin Portfolio. This can only be done after the Distribution has expired
   *
   * @note withheld taxes are also reclaimed in the same transaction
   *
   * @note required roles:
   *   - Origin Portfolio Custodian
   */
  public reclaimFunds: NoArgsProcedureMethod<void>;

  /**
   * Retrieve the Checkpoint associated with this Dividend Distribution. If the Checkpoint is scheduled and has not been created yet,
   *   the corresponding CheckpointSchedule is returned instead
   */
  public override async checkpoint(): Promise<Checkpoint | CheckpointSchedule> {
    const exists = await this.exists();

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: notExistsMessage,
      });
    }

    const checkpoint = await super.checkpoint();

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    return checkpoint!;
  }

  /**
   * Retrieve whether the Distribution exists
   */
  public override async exists(): Promise<boolean> {
    const distribution = await this.fetchDistribution();

    return distribution.isSome;
  }

  /**
   * Retrieve details associated with this Dividend Distribution
   */
  public async details(): Promise<DividendDistributionDetails> {
    const distribution = await this.fetchDistribution();

    if (distribution.isNone) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: notExistsMessage,
      });
    }

    const { reclaimed, remaining } = distribution.unwrap();

    return {
      remainingFunds: balanceToBigNumber(remaining),
      fundsReclaimed: boolToBoolean(reclaimed),
    };
  }

  /**
   * Retrieve a comprehensive list of all Identities that are entitled to dividends in this Distribution (participants),
   *   the amount they are entitled to and whether they have been paid or not
   *
   * @note this request can take a lot of time with large amounts of Asset Holders
   * @note until the record date has passed, the result will be an empty array, as the participants
   *   are the Asset's holders at that moment. Once it has passed they are read from its Checkpoint,
   *   or from current balances while that Checkpoint has not been created (it is created when the
   *   Asset next moves)
   */
  public async getParticipants(): Promise<DistributionParticipant[]> {
    const {
      asset,
      targets: { identities: targetIdentities, treatment },
      paymentDate,
    } = this;

    const balances = await this.readAsOfRecordDate(async source => {
      const read: IdentityBalance[] = [];
      let allFetched = false;
      let start: string | undefined;

      while (!allFetched) {
        // each page starts where the previous one ended, so the pages are read one after another
        const page =
          source === 'current'
            ? asset.assetHolders.get({ size: MAX_PAGE_SIZE, start })
            : source.allBalances({ size: MAX_PAGE_SIZE, start });
        const { data, next } = await page; // NOSONAR
        start = (next as string) || undefined;
        allFetched = !next;
        read.push(...data);
      }

      return read;
    });

    if (!balances) {
      return [];
    }

    const isExclusion = treatment === TargetTreatment.Exclude;

    const isCurrencyDivisible = await this.isCurrencyDivisible();

    const participants: DistributionParticipant[] = [];
    const clonedTargets = [...targetIdentities];

    balances.forEach(({ identity, balance }) => {
      const isTarget = !!remove(clonedTargets, target => identity.isEqual(target)).length;
      if (balance.gt(0) && xor(isTarget, isExclusion)) {
        participants.push(this.assembleParticipant(identity, balance, isCurrencyDivisible));
      }
    });

    // participants can't be paid before the payment date
    if (paymentDate > new Date()) {
      return participants;
    }

    const paidStatuses = await this.getParticipantStatuses(participants);

    return paidStatuses.map((paid, index) => {
      const participant = participants[index] as DistributionParticipant;
      return {
        identity: participant.identity,
        amount: participant.amount,
        taxWithholdingPercentage: participant.taxWithholdingPercentage,
        amountAfterTax: participant.amountAfterTax,
        paid,
      };
    });
  }

  /**
   * Retrieve an Identity that is entitled to dividends in this Distribution (participant),
   *   the amount it is entitled to and whether it has been paid or not
   *
   * @param args.identity - defaults to the signing Identity
   *
   * @note until the record date has passed, the result will be null, as the payment depends on the
   *   balance held at that moment. Once it has passed the balance is read from its Checkpoint, or is
   *   the current balance while that Checkpoint has not been created (it is created when the Asset
   *   next moves)
   */
  public async getParticipant(args?: {
    identity: string | Identity;
  }): Promise<DistributionParticipant | null> {
    const {
      asset,
      targets: { identities: targetIdentities, treatment },
      paymentDate,
      context,
    } = this;

    const holding = await this.readAsOfRecordDate(async source => {
      const identity = await getIdentity(args?.identity, context);
      const balance = await (source === 'current'
        ? identity.getAssetBalance({ assetId: asset.id })
        : source.balance({ identity }));

      return { identity, balance };
    });

    if (!holding) {
      return null;
    }

    const { identity, balance } = holding;

    const isTarget = !!targetIdentities.find(target => identity.isEqual(target));

    let participant: DistributionParticipant;

    const isExclusion = treatment === TargetTreatment.Exclude;

    if (balance.gt(0) && xor(isTarget, isExclusion)) {
      participant = this.assembleParticipant(identity, balance, await this.isCurrencyDivisible());
    } else {
      return null;
    }

    // participant can't be paid before the payment date
    if (paymentDate > new Date()) {
      return participant;
    }

    return { ...participant, paid: await this.isPaidTo(identity) };
  }

  /**
   * @hidden
   *
   * Whether the Identity has already been paid
   */
  public async isPaidTo(identity: Identity): Promise<boolean> {
    const {
      id: localId,
      asset,
      context,
      context: {
        polymeshApi: { query },
      },
    } = this;

    const rawDid = stringToIdentityId(identity.did, context);
    const rawCaId = corporateActionIdentifierToCaId({ asset, localId }, context);

    return boolToBoolean(await query.capitalDistribution.holderPaid([rawCaId, rawDid]));
  }

  /**
   * @hidden
   *
   * Where the balances this Distribution pays on are read from, as the chain decides it
   *   (`record_date_cp` and `balance_at_cp`): the record date's Checkpoint if it has been created;
   *   `'current'` if the record date has passed and it has not, as a Checkpoint is only created
   *   when the Asset next moves; `null` while the record date is still ahead
   */
  private async balancesAsOfRecordDate(): Promise<Checkpoint | 'current' | null> {
    const checkpoint = await this.checkpoint();

    if (!(checkpoint instanceof CheckpointSchedule)) {
      return checkpoint;
    }

    const recordDate = await this.recordDate();

    return recordDate && recordDate <= new Date() ? 'current' : null;
  }

  /**
   * @hidden
   *
   * Read balances from wherever {@link balancesAsOfRecordDate} says they are, or return `null`
   *   without reading if the record date is still ahead
   *
   * Current balances stop being the ones paid on as soon as the Asset moves, which is also when the
   *   Checkpoint is created. If that happened during the read, it is done again from the Checkpoint
   */
  private async readAsOfRecordDate<T>(
    read: (source: Checkpoint | 'current') => Promise<T>
  ): Promise<T | null> {
    const source = await this.balancesAsOfRecordDate();

    if (!source) {
      return null;
    }

    const result = await read(source);

    if (source !== 'current') {
      return result;
    }

    const latestSource = await this.balancesAsOfRecordDate();

    return latestSource && latestSource !== 'current' ? read(latestSource) : result;
  }

  /**
   * @hidden
   */
  private async isCurrencyDivisible(): Promise<boolean> {
    const { currency, context } = this;

    const { isDivisible } = await new FungibleAsset({ assetId: currency }, context).details();

    return isDivisible;
  }

  /**
   * @hidden
   *
   * Calculates the amounts as the chain does when it pays the participant, so that they match what
   *   is received
   */
  private assembleParticipant(
    identity: Identity,
    balance: BigNumber,
    isCurrencyDivisible: boolean
  ): DistributionParticipant {
    const { defaultTaxWithholding, taxWithholdings, perShare } = this;

    let taxWithholdingPercentage = defaultTaxWithholding;

    const taxWithholding = taxWithholdings.find(({ identity: taxIdentity }) =>
      identity.isEqual(taxIdentity)
    );
    if (taxWithholding) {
      taxWithholdingPercentage = taxWithholding.percentage;
    }

    const amount = balance.multipliedBy(perShare).decimalPlaces(MAX_DECIMALS, BigNumber.ROUND_DOWN);

    const withheldTax = amount
      .multipliedBy(taxWithholdingPercentage)
      .dividedBy(100)
      .decimalPlaces(MAX_DECIMALS, BigNumber.ROUND_HALF_DOWN);

    // an indivisible currency is paid in whole units
    const amountAfterTax = amount
      .minus(withheldTax)
      .decimalPlaces(isCurrencyDivisible ? MAX_DECIMALS : 0, BigNumber.ROUND_DOWN);

    return {
      identity,
      amount,
      taxWithholdingPercentage,
      amountAfterTax,
      paid: false,
    };
  }

  /**
   * @hidden
   */
  private fetchDistribution(): Promise<Option<PalletCorporateActionsDistribution>> {
    const { asset, id, context } = this;

    return context.polymeshApi.query.capitalDistribution.distributions(
      corporateActionIdentifierToCaId({ asset, localId: id }, context)
    );
  }

  /**
   * Retrieve the amount of taxes that have been withheld up to this point in this Distribution
   *
   * @note uses the middlewareV2
   */
  public async getWithheldTax(): Promise<BigNumber> {
    const {
      id,
      asset: { id: assetId },
      context,
    } = this;

    const middlewareAssetId = await getAssetIdForMiddleware(assetId, context);

    const taxPromise = context.queryMiddleware<Ensured<Query, 'distributions'>>(
      distributionQuery({
        assetId: middlewareAssetId,
        localId: id.toNumber(),
      })
    );

    const [
      exists,
      {
        data: {
          distributions: { nodes },
        },
      },
    ] = await Promise.all([this.exists(), taxPromise]);

    if (!exists || !nodes[0]) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: notExistsMessage,
      });
    }

    return new BigNumber(nodes[0].taxes).shiftedBy(-6);
  }

  /**
   * Retrieve the payment history for this Distribution, newest first unless `opts.orderBy` says
   *   otherwise
   *
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results, newest first by default
   *   (`DistributionPaymentsOrderBy.IdDesc`): one key, or several to decide the rows a single key
   *   leaves tied. The read's own unique key is appended to whatever is passed, so that paging
   *   cannot repeat or skip a row
   *
   * @note uses the middleware V2
   * @note supports pagination
   */
  public async getPaymentHistory(
    opts: MiddlewarePaginationOptions & {
      orderBy?: DistributionPaymentsOrderBy | DistributionPaymentsOrderBy[];
    } = {}
  ): Promise<ResultSet<DistributionPayment>> {
    const {
      id,
      asset: { id: assetId },
      context,
    } = this;
    const { size, start, orderBy = DistributionPaymentsOrderBy.IdDesc } = opts;

    const middlewareAssetId = await getAssetIdForMiddleware(assetId, context);

    const paymentsPromise = context.queryMiddleware<Ensured<Query, 'distributionPayments'>>(
      distributionPaymentsQuery(
        {
          distributionId: `${middlewareAssetId}/${id.toString()}`,
        },
        size,
        start,
        orderBy
      )
    );

    const [exists, result] = await Promise.all([this.exists(), paymentsPromise]);

    if (!exists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: notExistsMessage,
      });
    }

    const {
      data: {
        distributionPayments: { nodes, totalCount },
      },
    } = result;

    const count = new BigNumber(totalCount);
    const data = nodes.map(node =>
      middlewareDistributionPaymentToDistributionPayment(node, context)
    );

    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * @hidden
   */
  private async getParticipantStatuses(
    participants: DistributionParticipant[]
  ): Promise<boolean[]> {
    const {
      asset,
      id: localId,
      context: {
        polymeshApi: {
          query: { capitalDistribution },
        },
      },
      context,
    } = this;

    /*
     * For optimization, we separate the participants into chunks that can fit into one multi call
     * and then sequentially perform bunches of said multi requests in parallel
     */
    const participantChunks = chunk(participants, MAX_PAGE_SIZE.toNumber());
    const parallelCallChunks = chunk(participantChunks, MAX_CONCURRENT_REQUESTS);

    let paidStatuses: boolean[] = [];

    const caId = corporateActionIdentifierToCaId({ localId, asset }, context);

    for (const callChunk of parallelCallChunks) {
      const parallelMultiCalls = callChunk.map(participantChunk => {
        const multiParams = participantChunk.map(({ identity: { did } }) =>
          tuple(caId, stringToIdentityId(did, context))
        );

        return capitalDistribution.holderPaid.multi(multiParams);
      });

      // each bunch waits for the last, so no more than MAX_CONCURRENT_REQUESTS reads are in flight
      const results = await Promise.all(parallelMultiCalls); // NOSONAR

      paidStatuses = [...paidStatuses, ...flatten(results).map(paid => boolToBoolean(paid))];
    }

    return paidStatuses;
  }

  /**
   * Return the Dividend Distribution's static data
   */
  public override toHuman(): HumanReadable {
    const { origin, currency, perShare, maxAmount, expiryDate, paymentDate } = this;

    const parentReadable = super.toHuman();

    return {
      ...toHumanReadable({ origin, currency, perShare, maxAmount, expiryDate, paymentDate }),
      ...parentReadable,
    };
  }
}
