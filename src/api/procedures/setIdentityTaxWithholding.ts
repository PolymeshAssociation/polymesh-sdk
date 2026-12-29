import { FungibleAsset, PolymeshError, Procedure } from '~/internal';
import { ErrorCode, SetIdentityTaxWithholdingParams, TxTags } from '~/types';
import { ExtrinsicParams, ProcedureAuthorization, TransactionSpec } from '~/types/internal';
import {
  assetToMeshAssetId,
  identityIdToString,
  percentageToPermill,
  stringToIdentityId,
  u32ToBigNumber,
} from '~/utils/conversion';
import { asDid, optionize } from '~/utils/internal';

/**
 * @hidden
 */
export type Params = { asset: FungibleAsset } & SetIdentityTaxWithholdingParams;

/**
 * @hidden
 */
export async function prepareSetIdentityTaxWithholding(
  this: Procedure<Params, void>,
  args: Params
): Promise<TransactionSpec<void, ExtrinsicParams<'corporateAction', 'setDidWithholdingTax'>>> {
  const {
    context: {
      polymeshApi: { tx, consts },
    },
    context,
  } = this;
  const { asset, identity, percentage } = args;

  // left out by a caller that is not type checked, it would remove the current percentage
  if (percentage === undefined) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'A tax withholding percentage must be supplied, or `null` to remove it',
    });
  }

  const rawDid = stringToIdentityId(asDid(identity), context);
  // read back from the codec, since the DID supplied can be in upper case
  const did = identityIdToString(rawDid);

  const { taxWithholdings } = await asset.corporateActions.getDefaultConfig();
  const current = taxWithholdings.find(({ identity: { did: currentDid } }) => currentDid === did);

  if (!percentage && !current) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The Identity has no tax withholding percentage to remove',
    });
  }

  if (percentage && current?.percentage.eq(percentage)) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The tax withholding percentage of the Identity is already the one supplied',
    });
  }

  const maxWithholdingEntries = u32ToBigNumber(consts.corporateAction.maxDidWhts);

  // changing or removing a percentage does not make the list longer
  if (!current && maxWithholdingEntries.lte(taxWithholdings.length)) {
    throw new PolymeshError({
      code: ErrorCode.LimitExceeded,
      message: 'The Asset already has the maximum number of per-Identity tax withholdings',
      data: { maxWithholdingEntries },
    });
  }

  return {
    transaction: tx.corporateAction.setDidWithholdingTax,
    args: [
      assetToMeshAssetId(asset, context),
      rawDid,
      optionize(percentageToPermill)(percentage, context),
    ],
    resolver: undefined,
  };
}

/**
 * @hidden
 */
export function getAuthorization(
  this: Procedure<Params, void>,
  { asset }: Params
): ProcedureAuthorization {
  return {
    permissions: {
      transactions: [TxTags.corporateAction.SetDidWithholdingTax],
      portfolios: [],
      assets: [asset],
    },
  };
}

/**
 * @hidden
 */
export const setIdentityTaxWithholding = (): Procedure<Params, void> =>
  new Procedure(prepareSetIdentityTaxWithholding, getAuthorization);
