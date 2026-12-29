import { PolymeshError, Procedure } from '~/internal';
import { ErrorCode } from '~/types';
import { ExtrinsicParams, ProcedureAuthorization, TransactionSpec } from '~/types/internal';
import { evmAddressFromSs58, isEthDerivedAddress } from '~/utils/eth';

export interface ToggleEvmAccountMappingParams {
  map: boolean;
}

/**
 * @hidden
 */
export async function prepareToggleEvmAccountMapping(
  this: Procedure<ToggleEvmAccountMappingParams, void>,
  args: ToggleEvmAccountMappingParams
): Promise<
  | TransactionSpec<void, ExtrinsicParams<'revive', 'mapAccount'>>
  | TransactionSpec<void, ExtrinsicParams<'revive', 'unmapAccount'>>
> {
  const { context } = this;
  const { map } = args;

  const {
    polymeshApi: {
      tx: { revive: reviveTx },
      query: { revive: reviveQuery },
    },
  } = context;

  // for a signer of a MultiSig the call is a proposal, so the mapping that changes is the MultiSig's
  const { address } = await context.getActingAccount();

  /*
   * The chain resolves an Ethereum-derived Account by stripping its `0xEE` padding, so there is
   *   nothing to map. `revive.mapAccount` rejects an `Address20` origin outright
   */
  if (isEthDerivedAddress(address, context.ss58Format)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'An Ethereum-derived Account cannot be mapped. The chain already resolves its Ethereum address by stripping the padding from the Account',
      data: { address },
    });
  }

  const evmAddress = evmAddressFromSs58(address, context.ss58Format);

  const rawOriginalAccount = await reviveQuery.originalAccount(evmAddress);

  if (map) {
    if (rawOriginalAccount.isSome) {
      throw new PolymeshError({
        code: ErrorCode.NoDataChange,
        message: 'The Account is already mapped to its Ethereum address',
        data: { address, evmAddress },
      });
    }

    return { transaction: reviveTx.mapAccount, resolver: undefined };
  }

  if (rawOriginalAccount.isNone) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The Account is not mapped to its Ethereum address',
      data: { address, evmAddress },
    });
  }

  return { transaction: reviveTx.unmapAccount, resolver: undefined };
}

/**
 * @hidden
 */
export function getAuthorization(
  this: Procedure<ToggleEvmAccountMappingParams, void>
): ProcedureAuthorization {
  return {
    /*
     * `revive.{map,unmap}_account` are gated by `ensure_signed` only, so the chain consults no
     *   `ExtrinsicPermissions` and accepts a signer with no Identity. `true` rather than empty
     *   arrays: an empty `SimplePermissions` still reads the key's permissions from chain, which
     *   throws for an Account with no Identity
     */
    permissions: true,
  };
}

/**
 * @hidden
 */
export const toggleEvmAccountMapping = (): Procedure<ToggleEvmAccountMappingParams, void> =>
  new Procedure(prepareToggleEvmAccountMapping, getAuthorization);
