import BigNumber from 'bignumber.js';

import { BaseAsset } from '~/api/entities/Asset/Base';
import { FungibleSettlements } from '~/api/entities/Asset/Base/Settlements';
import { AssetHolders } from '~/api/entities/Asset/Fungible/AssetHolders';
import { Checkpoints } from '~/api/entities/Asset/Fungible/Checkpoints';
import { CorporateActions } from '~/api/entities/Asset/Fungible/CorporateActions';
import { Issuance } from '~/api/entities/Asset/Fungible/Issuance';
import { Offerings } from '~/api/entities/Asset/Fungible/Offerings';
import { TransferRestrictions } from '~/api/entities/Asset/Fungible/TransferRestrictions';
import { AccountLike, UniqueIdentifiers } from '~/api/entities/types';
import {
  Account,
  approveAllowance,
  Context,
  controllerTransfer,
  Identity,
  modifyFrozenTokens,
  redeemTokens,
} from '~/internal';
import { assetQuery, assetTransactionQuery } from '~/middleware/queries/assets';
import { assetAgentHistoryQuery } from '~/middleware/queries/externalAgents';
import { AssetAgentHistoriesOrderBy, AssetTransactionsOrderBy, Query } from '~/middleware/types';
import {
  ApproveAllowanceParams,
  AssetAllowance,
  AssetHolderLike,
  ControllerTransferParams,
  EventIdentifier,
  FrozenTokensParams,
  HistoricAgentOperation,
  HistoricAssetTransaction,
  MiddlewarePaginationOptions,
  ProcedureMethod,
  RedeemTokensParams,
  ResultSet,
} from '~/types';
import { Ensured } from '~/types/utils';
import { UNLIMITED_ALLOWANCE } from '~/utils/constants';
import {
  accountIdToString,
  assetHolderLikeToMiddlewareHolder,
  assetIdToString,
  assetToMeshAssetId,
  balanceToBigNumber,
  middlewareAssetTransactionToHistoricTransaction,
  middlewareEventToEventIdentifier,
  stringToAccountId,
  u128ToBigNumber,
} from '~/utils/conversion';
import { assetIdToPrecompileAddress } from '~/utils/eth';
import {
  asAccount,
  asDid,
  calculateNextKey,
  createProcedureMethod,
  getAssetIdForMiddleware,
  getAssetIdFromMiddleware,
  optionize,
  requestPaginated,
} from '~/utils/internal';

/**
 * Class used to manage all Fungible Asset functionality
 */
export class FungibleAsset extends BaseAsset {
  public settlements: FungibleSettlements;
  public assetHolders: AssetHolders;
  public issuance: Issuance;
  public transferRestrictions: TransferRestrictions;
  public offerings: Offerings;
  public checkpoints: Checkpoints;
  public corporateActions: CorporateActions;

  /**
   * @hidden
   */
  constructor(identifiers: UniqueIdentifiers, context: Context) {
    super(identifiers, context);

    this.settlements = new FungibleSettlements(this, context);
    this.assetHolders = new AssetHolders(this, context);
    this.issuance = new Issuance(this, context);
    this.transferRestrictions = new TransferRestrictions(this, context);
    this.offerings = new Offerings(this, context);
    this.checkpoints = new Checkpoints(this, context);
    this.corporateActions = new CorporateActions(this, context);

    this.redeem = createProcedureMethod(
      { getProcedureAndArgs: args => [redeemTokens, { asset: this, ...args }] },
      context
    );
    this.controllerTransfer = createProcedureMethod(
      { getProcedureAndArgs: args => [controllerTransfer, { asset: this, ...args }] },
      context
    );

    this.approveAllowance = createProcedureMethod(
      { getProcedureAndArgs: args => [approveAllowance, { asset: this, ...args }] },
      context
    );

    this.setFrozenTokens = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          modifyFrozenTokens,
          { ...args, asset: this, operation: 'set' as const },
        ],
      },
      context
    );

    this.freezeTokens = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          modifyFrozenTokens,
          { ...args, asset: this, operation: 'increase' as const },
        ],
      },
      context
    );

    this.unfreezeTokens = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          modifyFrozenTokens,
          { ...args, asset: this, operation: 'decrease' as const },
        ],
      },
      context
    );
  }

  /**
   * Set how many of a holder's tokens are frozen, replacing whatever amount was frozen before. The
   *   holder cannot send frozen tokens
   *
   * @note absolute: setting 100 twice leaves 100 frozen. Use {@link freezeTokens} and
   *   {@link unfreezeTokens} to adjust the amount instead. Passing 0 unfreezes every token
   * @note the chain does not check this against the holder's balance, so more can be frozen than
   *   the holder holds, leaving nothing it can send
   * @note freezing applies to the holder given, not to its Identity
   * @note a controller transfer can still take frozen tokens
   * @note requires Polymesh 8.1.1 or later, and throws `NotSupported` on an older chain
   */
  public setFrozenTokens: ProcedureMethod<FrozenTokensParams, void>;

  /**
   * Freeze more of a holder's tokens, on top of whatever is already frozen. The holder cannot send
   *   frozen tokens
   *
   * @note relative: freezing 100 twice leaves 200 frozen
   * @throws if the frozen amount would exceed the holder's balance
   * @note requires Polymesh 8.1.1 or later, and throws `NotSupported` on an older chain
   */
  public freezeTokens: ProcedureMethod<FrozenTokensParams, void>;

  /**
   * Release some of a holder's frozen tokens
   *
   * @note relative: this reduces the frozen amount by `amount`
   * @throws if `amount` exceeds what is frozen
   * @note requires Polymesh 8.1.1 or later, and throws `NotSupported` on an older chain
   */
  public unfreezeTokens: ProcedureMethod<FrozenTokensParams, void>;

  /**
   * The address of the fungible precompile through which EVM contracts and Ethereum tooling can
   *   call this Asset, i.e. `0x<Asset ID>00080000`, EIP-55 checksummed
   *
   * @note every fungible Asset is exposed automatically, with nothing to deploy or register. Calls
   *   run the same checks as the equivalent extrinsic, so compliance, transfer restrictions and
   *   freezes still apply
   */
  public get evmAddress(): string {
    return assetIdToPrecompileAddress(this.id, 'fungible');
  }

  /**
   * Retrieve the identifier data (block number, date and event index) of the event that was emitted when the token was created
   *
   * @note uses the middlewareV2
   * @note there is a possibility that the data is not ready by the time it is requested. In that case, `null` is returned
   */
  public async createdAt(): Promise<EventIdentifier | null> {
    const { id, context } = this;

    const middlewareAssetId = await getAssetIdForMiddleware(id, context);

    const {
      data: {
        assets: {
          nodes: [asset],
        },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assets'>>(
      assetQuery({
        id: middlewareAssetId,
      })
    );

    return optionize(middlewareEventToEventIdentifier)(asset?.createdEvent);
  }

  /**
   * Redeem (burn) an amount of this Asset's tokens
   */
  public redeem: ProcedureMethod<RedeemTokensParams, void>;

  /**
   * Retrieve the amount of unique investors that hold this Asset
   */
  public async investorCount(): Promise<BigNumber> {
    const {
      context: {
        polymeshApi: {
          query: {
            asset: { balanceOf },
          },
        },
      },
      context,
    } = this;

    const rawAssetId = assetToMeshAssetId(this, context);

    const balanceEntries = await balanceOf.entries(rawAssetId);

    const assetBalances = balanceEntries.filter(
      ([, balance]) => !balanceToBigNumber(balance).isZero()
    );

    return new BigNumber(assetBalances.length);
  }

  /**
   * Force a transfer from a given Portfolio or Account, by default to the caller's default Portfolio
   *
   * @note from Polymesh 8.1.1 `destination` can be any Account or Portfolio, such as the rightful
   *   owner of seized tokens. Before 8.1.1 it must be the signing Account or one of the signing
   *   Identity's Portfolios
   * @note a destination the caller does not control must not require receiver affirmation for the
   *   Asset, since a forced transfer cannot affirm on its behalf
   * @note the transfer ignores holder freezes, so it can seize tokens an agent has frozen
   */
  public controllerTransfer: ProcedureMethod<ControllerTransferParams, void>;

  /**
   * Retrieve this Asset's Operation History: one row per operation, with the agent Identity that
   *   performed it and the event it triggered, newest first unless `opts.orderBy` says otherwise
   *
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   *
   * @note `identity.assetPermissions.getOperationHistory()` gives the operations of one agent
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async getOperationHistory(
    opts: MiddlewarePaginationOptions & {
      orderBy?: AssetAgentHistoriesOrderBy | AssetAgentHistoriesOrderBy[];
    } = {}
  ): Promise<ResultSet<HistoricAgentOperation>> {
    const { context, id: assetId } = this;
    const { size, start, orderBy } = opts;

    const middlewareAssetId = await getAssetIdForMiddleware(assetId, context);

    const {
      data: {
        assetAgentHistories: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetAgentHistories'>>(
      assetAgentHistoryQuery({ assetId: middlewareAssetId }, size, start, orderBy)
    );

    const data = nodes.map(({ identityId, createdEvent }) => ({
      identity: new Identity({ did: identityId }, context),
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      event: middlewareEventToEventIdentifier(createdEvent!),
    }));

    const count = new BigNumber(totalCount);

    return {
      data,
      next: calculateNextKey(count, data.length, start),
      count,
    };
  }

  /**
   * Retrieve this Asset's transaction history, newest first unless ordered otherwise
   *
   * @param opts.holder - only the transactions with this portfolio or Account on either side. A hex
   *   string means that Identity's default portfolio
   * @param opts.identity - only the transactions with this Identity on either side, whichever of
   *   its holders it was
   * @param opts.size - page size
   * @param opts.start - page offset
   * @param opts.orderBy - how to order the results, newest first by default
   *   (`AssetTransactionsOrderBy.IdDesc`): one key, or several to decide the rows a single key
   *   leaves tied. The read's own unique key is appended to whatever is passed, so that paging
   *   cannot repeat or skip a row
   *
   * @note uses the middlewareV2
   * @note supports pagination
   */
  public async getTransactionHistory(
    opts: MiddlewarePaginationOptions & {
      holder?: AssetHolderLike;
      identity?: string | Identity;
      orderBy?: AssetTransactionsOrderBy | AssetTransactionsOrderBy[];
    } = {}
  ): Promise<ResultSet<HistoricAssetTransaction>> {
    const { context, id } = this;
    const { size, start, orderBy = AssetTransactionsOrderBy.IdDesc, holder, identity } = opts;

    const middlewareAssetId = await getAssetIdForMiddleware(id, context);

    const {
      data: {
        assetTransactions: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'assetTransactions'>>(
      assetTransactionQuery(
        {
          assetId: middlewareAssetId,
          holder: holder ? assetHolderLikeToMiddlewareHolder(holder, context) : undefined,
          identityId: identity ? asDid(identity) : undefined,
        },
        size,
        start,
        orderBy
      )
    );

    /* eslint-disable @typescript-eslint/no-non-null-assertion */
    const data: HistoricAssetTransaction[] = nodes.map(node => ({
      ...middlewareAssetTransactionToHistoricTransaction(node, context),
      asset: new FungibleAsset({ assetId: getAssetIdFromMiddleware(node.asset!.id) }, context),
      amount: new BigNumber(node.amount).shiftedBy(-6),
    }));
    /* eslint-enable @typescript-eslint/no-non-null-assertion */

    const count = new BigNumber(totalCount);
    const next = calculateNextKey(count, data.length, start);

    return {
      data,
      next,
      count,
    };
  }

  /**
   * Determine whether this FungibleAsset exists on chain
   */
  public override async exists(): Promise<boolean> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { asset, nft },
        },
      },
    } = this;
    const rawAssetId = assetToMeshAssetId(this, context);

    const [tokenSize, nftId] = await Promise.all([
      asset.assets.size(rawAssetId),
      nft.collectionAsset(rawAssetId),
    ]);

    return !tokenSize.isZero() && nftId.isZero();
  }

  /**
   * Approve spender account allowance for transferring this Asset
   *
   * @note Replaces any existing allowance for this if an allowance already exists for spender account for this Asset.
   * Setting `amount` to 0 revokes the allowance.
   *
   * On every spend transaction, the spender account's allowance will be decremented by the amount transferred.
   */
  public approveAllowance: ProcedureMethod<ApproveAllowanceParams, void>;

  /**
   * Retrieve every allowance an Account has approved for this Asset — each spender and what it may
   *   transfer
   *
   * @param args.owner - the Account whose approvals to read
   *
   * @note not paginated: allowances are keyed by owner, spender and Asset in that order, so the
   *   Asset can only be filtered after reading. Bounded by how many approvals the owner has made
   *   across all Assets
   */
  public async getAllowances(args: { owner: AccountLike }): Promise<AssetAllowance[]> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
      id: assetId,
    } = this;

    const { address: ownerAddress } = asAccount(args.owner, context);

    const rawOwner = stringToAccountId(ownerAddress, context);

    const { entries } = await requestPaginated(asset.allowances, { arg: rawOwner });

    return entries
      .filter(([{ args: keys }]) => assetIdToString(keys[2]) === assetId)
      .map(([{ args: keys }, rawAmount]) => ({
        asset: this,
        spender: new Account({ address: accountIdToString(keys[1]) }, context),
        amount: balanceToBigNumber(rawAmount),
        unlimited: u128ToBigNumber(rawAmount).eq(UNLIMITED_ALLOWANCE),
      }));
  }

  /**
   * Retrieve the amount of allowance for a spender account as approved by owner
   */
  public async getAllowance(args: {
    owner: AccountLike;
    spender: AccountLike;
  }): Promise<BigNumber> {
    const {
      context,
      context: {
        polymeshApi: {
          query: { asset },
        },
      },
    } = this;

    const { owner, spender } = args;

    const rawAssetId = assetToMeshAssetId(this, context);

    const { address: ownerAddress } = asAccount(owner, context);
    const { address: spenderAddress } = asAccount(spender, context);

    const rawOwner = stringToAccountId(ownerAddress, context);
    const rawSpender = stringToAccountId(spenderAddress, context);

    const allowance = await asset.allowances(rawOwner, rawSpender, rawAssetId);

    return balanceToBigNumber(allowance);
  }
}
