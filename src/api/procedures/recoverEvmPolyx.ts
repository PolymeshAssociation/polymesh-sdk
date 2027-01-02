import { PolymeshError, Procedure } from '~/internal';
import { ErrorCode } from '~/types';
import { ExtrinsicParams, ProcedureAuthorization, TransactionSpec } from '~/types/internal';
import { booleanToBool, stringToAccountId } from '~/utils/conversion';

/**
 * @hidden
 */
export async function prepareRecoverEvmPolyx(
  this: Procedure
): Promise<TransactionSpec<void, ExtrinsicParams<'revive', 'dispatchAsFallbackAccount'>>> {
  const { context } = this;

  const {
    polymeshApi: {
      tx: { balances, revive },
    },
  } = context;

  // for a signer of a MultiSig the call is a proposal, so the funds recovered are the MultiSig's
  const actingAccount = await context.getActingAccount();
  const { address } = actingAccount;

  const { fallbackAccount } = await actingAccount.getEvmAddressDetails();

  if (!fallbackAccount) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'An Ethereum-derived Account has no fallback Account. Anything sent to its Ethereum address is credited to the Account itself',
      data: { address },
    });
  }

  const { free } = await fallbackAccount.getBalance();

  if (free.isZero()) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The fallback Account has no POLYX to recover',
      data: { address, fallbackAccount: fallbackAccount.address },
    });
  }

  // an emptied Account needs no existential deposit: the next transfer to it creates it again
  const rawKeepAlive = booleanToBool(false, context);

  return {
    transaction: revive.dispatchAsFallbackAccount,
    args: [balances.transferAll(stringToAccountId(address, context), rawKeepAlive)],
    resolver: undefined,
  };
}

/**
 * @hidden
 */
export function getAuthorization(this: Procedure): ProcedureAuthorization {
  return {
    /*
     * `revive.dispatch_as_fallback_account` is gated by `ensure_signed` only, and the transfer inside
     *   it is signed by the fallback Account, so the chain consults no `ExtrinsicPermissions` and
     *   accepts a signer with no Identity. `true` rather than empty arrays: an empty
     *   `SimplePermissions` still reads the key's permissions from chain, which throws for an
     *   Account with no Identity
     */
    permissions: true,
  };
}

/**
 * @hidden
 */
export const recoverEvmPolyx = (): Procedure =>
  new Procedure(prepareRecoverEvmPolyx, getAuthorization);
