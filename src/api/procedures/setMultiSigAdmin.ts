import { PolymeshError, Procedure } from '~/internal';
import { ErrorCode, MultiSig, SetMultiSigAdminParams } from '~/types';
import { ExtrinsicParams, TransactionSpec } from '~/types/internal';
import { stringToAccountId, stringToIdentityId } from '~/utils/conversion';
import { asIdentity } from '~/utils/internal';

/**
 * @hidden
 */
export type Params = { multiSig: MultiSig } & SetMultiSigAdminParams;

/**
 * @hidden
 */
export async function prepareSetMultiSigAdmin(
  this: Procedure<Params>,
  args: Params
): Promise<
  | TransactionSpec<void, ExtrinsicParams<'multiSig', 'addAdmin'>>
  | TransactionSpec<void, ExtrinsicParams<'multiSig', 'removeAdmin'>>
  | TransactionSpec<void, ExtrinsicParams<'multiSig', 'removeAdminViaAdmin'>>
> {
  const {
    context: {
      polymeshApi: { tx },
    },
    context,
  } = this;

  const { admin, multiSig } = args;

  const signingAccount = context.getSigningAccount();

  const [currentAdmin, { signers }] = await Promise.all([multiSig.getAdmin(), multiSig.details()]);

  const isMultiSigSigner = signers.some(signer => signer.isEqual(signingAccount));

  if (admin) {
    const identity = asIdentity(admin, context);

    if (currentAdmin && identity.isEqual(currentAdmin)) {
      throw new PolymeshError({
        code: ErrorCode.NoDataChange,
        message: 'The identity is already the admin of the MultiSig',
        data: { multiSig: multiSig.address, admin: currentAdmin.did },
      });
    }

    if (!isMultiSigSigner) {
      throw new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The signing account is not part of the MultiSig',
        data: { signingAccount: signingAccount.address, multiSig: multiSig.address },
      });
    }

    const rawAdminDid = stringToIdentityId(identity.did, context);

    return {
      transaction: tx.multiSig.addAdmin,
      args: [rawAdminDid],
      resolver: undefined,
    };
  } else {
    if (!currentAdmin) {
      throw new PolymeshError({
        code: ErrorCode.NoDataChange,
        message: 'The multiSig does not have an admin set currently',
        data: { multiSig: multiSig.address },
      });
    }

    // the MultiSig itself has to make this call, so it is sent as a proposal
    if (isMultiSigSigner) {
      return {
        transaction: tx.multiSig.removeAdmin,
        args: undefined,
        resolver: undefined,
      };
    }

    // the chain takes this from the primary key of the admin only, which can be another MultiSig
    const [{ account: primaryAccount }, actingAccount] = await Promise.all([
      currentAdmin.getPrimaryAccount(),
      context.getActingAccount(),
    ]);

    if (primaryAccount.address !== actingAccount.address) {
      throw new PolymeshError({
        code: ErrorCode.General,
        message:
          "Only the primary Account of the current admin's Identity, or a signer of the MultiSig, can remove the admin",
        data: {
          multiSig: multiSig.address,
          currentAdmin: currentAdmin.did,
          signingAccount: signingAccount.address,
        },
      });
    }

    const rawMultiSigAddress = stringToAccountId(multiSig.address, context);
    return {
      transaction: tx.multiSig.removeAdminViaAdmin,
      args: [rawMultiSigAddress],
      resolver: undefined,
    };
  }
}

/**
 * @hidden
 */
export const setMultiSigAdmin = (): Procedure<Params> =>
  new Procedure(prepareSetMultiSigAdmin, {
    permissions: {
      // `multiSig.add_admin` and `multiSig.remove_admin` are gated by `ensure_signed`, and
      // `multiSig.remove_admin_via_admin` by `ensure_ms_admin` -> `ensure_primary_key`. None
      // consults `ExtrinsicPermissions`, so no permission grant can satisfy these tags and declaring
      // them would only make pre-flight stricter than the chain.
      transactions: [],
    },
  });
