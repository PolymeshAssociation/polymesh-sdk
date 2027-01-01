import BigNumber from 'bignumber.js';

import { Ballots } from '~/api/entities/Asset/Fungible/CorporateActions/Ballots';
import { Distributions } from '~/api/entities/Asset/Fungible/CorporateActions/Distributions';
import { CorporateActionDefaultConfig } from '~/api/entities/Asset/Fungible/CorporateActions/types';
import { initiateCorporateAction } from '~/api/procedures/initiateCorporateAction';
import {
  Context,
  CorporateAction,
  FungibleAsset,
  Identity,
  modifyCaDefaultConfig,
  Namespace,
  removeCorporateAction,
  setIdentityTaxWithholding,
} from '~/internal';
import { corporateActionsQuery } from '~/middleware/queries/corporateActions';
import { CorporateActionKind as MiddlewareCorporateActionKind, Query } from '~/middleware/types';
import {
  CorporateActionsOptions,
  CorporateActionSummary,
  InitiateCorporateActionParams,
  ModifyCaDefaultConfigParams,
  ProcedureMethod,
  RemoveCorporateActionParams,
  ResultSet,
  SetIdentityTaxWithholdingParams,
} from '~/types';
import { Ensured } from '~/types/utils';
import {
  assetToMeshAssetId,
  identityIdToString,
  middlewareCorporateActionToCorporateActionParams,
  middlewareDateToDate,
  middlewareEventToEventIdentifier,
  permillToBigNumber,
  targetIdentitiesToCorporateActionTargets,
} from '~/utils/conversion';
import {
  calculateNextKey,
  createProcedureMethod,
  getAssetIdForMiddleware,
  requestMulti,
} from '~/utils/internal';

/**
 * Handles all Asset Corporate Actions related functionality
 */
export class CorporateActions extends Namespace<FungibleAsset> {
  public distributions: Distributions;
  public ballots: Ballots;

  /**
   * @hidden
   */
  constructor(parent: FungibleAsset, context: Context) {
    super(parent, context);

    this.distributions = new Distributions(parent, context);
    this.ballots = new Ballots(parent, context);

    this.setDefaultConfig = createProcedureMethod(
      { getProcedureAndArgs: args => [modifyCaDefaultConfig, { asset: parent, ...args }] },
      context
    );

    this.setIdentityTaxWithholding = createProcedureMethod(
      { getProcedureAndArgs: args => [setIdentityTaxWithholding, { asset: parent, ...args }] },
      context
    );

    this.remove = createProcedureMethod(
      { getProcedureAndArgs: args => [removeCorporateAction, { asset: parent, ...args }] },
      context
    );

    this.initiate = createProcedureMethod(
      { getProcedureAndArgs: args => [initiateCorporateAction, { asset: parent, ...args }] },
      context
    );
  }

  /**
   * Assign default config values(targets, global tax withholding percentage and per-Identity tax withholding percentages)
   *
   * @note These config values are applied to every Corporate Action that is created until they are modified. Modifying these values
   *   does not impact existing Corporate Actions.
   *   When creating a Corporate Action, values passed explicitly will override these default config values
   *
   * @note `taxWithholdings` replaces the current list. An Identity left out of it goes back to the default tax withholding
   *   percentage, and an empty list removes every per-Identity percentage. Use {@link setIdentityTaxWithholding} to change one
   *   and keep the rest
   */
  public setDefaultConfig: ProcedureMethod<ModifyCaDefaultConfigParams, void>;

  /**
   * Add, change or remove the default tax withholding percentage of one Identity. Those of other Identities are not affected
   *
   * @note this applies to Corporate Actions created from then on. It does not impact existing ones
   *
   * @throws if the Identity already has that percentage, or has none to remove
   * @throws if the Identity has none yet and the Asset already has the maximum number of them
   */
  public setIdentityTaxWithholding: ProcedureMethod<SetIdentityTaxWithholdingParams, void>;

  /**
   * Remove a Corporate Action
   */
  public remove: ProcedureMethod<RemoveCorporateActionParams, void>;

  /**
   * Retrieve the Corporate Actions of this Asset, of every kind, the latest first by default. Those
   *   that were removed are left out
   *
   * @note uses the middleware V2
   * @note supports pagination
   */
  public async get(opts: CorporateActionsOptions = {}): Promise<ResultSet<CorporateActionSummary>> {
    const { parent, context } = this;
    const { kind, size, start, orderBy } = opts;

    const assetId = await getAssetIdForMiddleware(parent, context);

    const {
      data: {
        corporateActions: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'corporateActions'>>(
      corporateActionsQuery(
        { assetId, kind: kind && MiddlewareCorporateActionKind[kind] },
        size,
        start,
        orderBy
      )
    );

    const count = new BigNumber(totalCount);

    return {
      data: nodes.map(node => {
        const params = middlewareCorporateActionToCorporateActionParams(node, context);
        const { localId, recordDate, corporateBallots, distributions, createdEvent } = node;

        return {
          corporateAction: new CorporateAction(
            { id: new BigNumber(localId), assetId: parent.id, ...params },
            context
          ),
          kind: params.kind,
          recordDate: recordDate ? middlewareDateToDate(recordDate) : null,
          hasBallot: corporateBallots.totalCount > 0,
          hasDistribution: distributions.totalCount > 0,
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          createdAt: middlewareEventToEventIdentifier(createdEvent!),
        };
      }),
      next: calculateNextKey(count, nodes.length, start),
      count,
    };
  }

  /**
   * Retrieve a list of agent Identities
   */
  public async getAgents(): Promise<Identity[]> {
    const {
      context: {
        polymeshApi: {
          query: { externalAgents },
        },
      },
      parent,
      context,
    } = this;

    const rawAssetId = assetToMeshAssetId(parent, context);
    const groupOfAgent = await externalAgents.groupOfAgent.entries(rawAssetId);

    const agentIdentities: Identity[] = [];

    groupOfAgent.forEach(([storageKey, agentGroup]) => {
      const rawAgentGroup = agentGroup.unwrap();
      if (rawAgentGroup.isPolymeshV1CAA) {
        agentIdentities.push(
          new Identity({ did: identityIdToString(storageKey.args[1]) }, context)
        );
      }
    });

    return agentIdentities;
  }

  /**
   * Retrieve default config comprising of targets, global tax withholding percentage and per-Identity tax withholding percentages.
   *
   *
   * @note This config is applied to every Corporate Action that is created until they are modified. Modifying the default config
   *   does not impact existing Corporate Actions.
   *   When creating a Corporate Action, values passed explicitly will override this default config
   */
  public async getDefaultConfig(): Promise<CorporateActionDefaultConfig> {
    const {
      parent,
      context: {
        polymeshApi: {
          query: { corporateAction },
        },
      },
      context,
    } = this;

    const rawAssetId = assetToMeshAssetId(parent, context);

    const [targets, defaultTaxWithholding, taxWithholdings] = await requestMulti<
      [
        typeof corporateAction.defaultTargetIdentities,
        typeof corporateAction.defaultWithholdingTax,
        typeof corporateAction.didWithholdingTax
      ]
    >(context, [
      [corporateAction.defaultTargetIdentities, rawAssetId],
      [corporateAction.defaultWithholdingTax, rawAssetId],
      [corporateAction.didWithholdingTax, rawAssetId],
    ]);

    return {
      targets: targetIdentitiesToCorporateActionTargets(targets, context),
      defaultTaxWithholding: permillToBigNumber(defaultTaxWithholding),
      taxWithholdings: taxWithholdings.map(([identity, tax]) => ({
        identity: new Identity({ did: identityIdToString(identity) }, context),
        percentage: permillToBigNumber(tax),
      })),
    };
  }

  public initiate: ProcedureMethod<InitiateCorporateActionParams, CorporateAction>;
}
