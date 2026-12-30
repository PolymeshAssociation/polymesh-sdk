import { Account, PolymeshError, Procedure } from '~/internal';
import { ErrorCode, TransferPolyxParams } from '~/types';
import {
  ExtrinsicParams,
  PreRunValidation,
  ProcedureAuthorization,
  TransactionSpec,
} from '~/types/internal';
import {
  bigNumberToBalance,
  signerToString,
  stringToAccountId,
  stringToMemo,
} from '~/utils/conversion';
import { optionize } from '~/utils/internal';

/**
 * @hidden
 */
export function prepareTransferPolyx(
  this: Procedure<TransferPolyxParams>,
  args: TransferPolyxParams
): Promise<TransactionSpec<void, ExtrinsicParams<'balances', 'transferWithMemo'>>> {
  const {
    context: {
      polymeshApi: { tx },
    },
    context,
  } = this;

  const { to, amount, memo } = args;

  const rawAccountId = stringToAccountId(signerToString(to), context);
  const rawAmount = bigNumberToBalance(amount, context);

  const preRunValidation: PreRunValidation = async ({ asProposal, getTotalFees }) => {
    const signingAccount = context.getSigningAccount();
    let fromAccount: Account;

    if (asProposal) {
      // Running as proposal - use MultiSig account balance
      fromAccount = await context.getActingAccount();
    } else {
      // Running directly - use signing account balance
      fromAccount = signingAccount;
    }

    const { free: freeBalance } = await fromAccount.getBalance();

    if (amount.isGreaterThan(freeBalance)) {
      throw new PolymeshError({
        code: ErrorCode.InsufficientBalance,
        message: 'Insufficient free balance',
        data: {
          freeBalance,
          fromAccount: fromAccount.address,
        },
      });
    }

    const {
      fees: { total: fees },
      payingAccountData: { account: payingAccount },
    } = await getTotalFees();

    // the chain takes the fees first, and keeps them if what is left does not cover the transfer
    if (payingAccount.address === fromAccount.address && amount.plus(fees).gt(freeBalance)) {
      throw new PolymeshError({
        code: ErrorCode.InsufficientBalance,
        message: "Insufficient free balance to transfer the amount and pay the transaction's fees",
        data: {
          freeBalance,
          fees,
          fromAccount: fromAccount.address,
        },
      });
    }
  };

  return Promise.resolve({
    transaction: tx.balances.transferWithMemo,
    args: [rawAccountId, rawAmount, optionize(stringToMemo)(memo, context)],
    resolver: undefined,
    preRunValidation,
  });
}

/**
 * @hidden
 */
export function getAuthorization(): ProcedureAuthorization {
  return {
    signerPermissions: true,
  };
}

/**
 * @hidden
 */
export const transferPolyx = (): Procedure<TransferPolyxParams> =>
  new Procedure(prepareTransferPolyx, getAuthorization);
