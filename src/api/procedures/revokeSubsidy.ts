import { PolymeshError, Procedure } from '~/internal';
import { ErrorCode, RevokeSubsidyParams } from '~/types';
import { ExtrinsicParams, TransactionSpec } from '~/types/internal';
import { stringToAccountId } from '~/utils/conversion';
import { asAccount } from '~/utils/internal';

/**
 * @hidden
 */
export async function prepareRevokeSubsidy(
  this: Procedure<RevokeSubsidyParams, void>,
  args: RevokeSubsidyParams
): Promise<TransactionSpec<void, ExtrinsicParams<'relayer', 'revokeSubsidy'>>> {
  const {
    context: {
      polymeshApi: { tx },
    },
    context,
  } = this;

  const { beneficiary } = args;

  const beneficiaryAccount = asAccount(beneficiary, context);
  const { address: beneficiaryAddress } = beneficiaryAccount;

  const actingAccount = await context.getActingAccount();

  const [pendingSubsidy] = await context.getPendingSubsidies(beneficiaryAccount, [actingAccount]);

  if (!pendingSubsidy) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'There is no pending subsidy to revoke',
    });
  }

  const rawBeneficiary = stringToAccountId(beneficiaryAddress, context);

  return {
    transaction: tx.relayer.revokeSubsidy,
    args: [rawBeneficiary],
    resolver: undefined,
  };
}

/**
 * @hidden
 */
export const revokeSubsidy = (): Procedure<RevokeSubsidyParams, void> =>
  new Procedure(prepareRevokeSubsidy, {
    /*
     * every `relayer` extrinsic is gated by `ensure_signed` alone, so the chain consults no
     *   `ExtrinsicPermissions` and accepts a signer with no Identity. `true` rather than empty
     *   arrays: an empty `SimplePermissions` still reads the key's permissions from chain, which
     *   throws for an Account with no Identity. No `roles` for the same reason: even an empty list
     *   requires an Identity
     */
    permissions: true,
  });
