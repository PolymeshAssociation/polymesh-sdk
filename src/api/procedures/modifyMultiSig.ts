import { AccountId } from '@polkadot/types/interfaces';
import BigNumber from 'bignumber.js';

import { Context, MultiSig, PolymeshError, Procedure } from '~/internal';
import { Account, ErrorCode, Identity, ModifyMultiSigParams, Signer } from '~/types';
import { BatchTransactionSpec } from '~/types/internal';
import { bigNumberToU64, signerToString, stringToAccountId } from '~/utils/conversion';
import { checkTxType } from '~/utils/internal';

export interface Storage {
  signersToAdd: Account[];
  signersToRemove: Account[];
  currentSigners: Account[];
  currentSignerCount: number;
  requiredSignatures: BigNumber;
  admin: Identity | null;
}

/**
 * @hidden
 */
function calculateSignerDelta(
  current: Account[],
  target?: Account[]
): Pick<Storage, 'signersToAdd' | 'signersToRemove'> {
  if (!target) {
    return { signersToAdd: [], signersToRemove: [] };
  }

  const currentSet = new Set(current.map(signerToString));
  const targetSet = new Set(target.map(signerToString));

  const newSigners = new Set([...target].filter(s => !currentSet.has(signerToString(s))));
  const removedSigners = new Set([...current].filter(s => !targetSet.has(signerToString(s))));

  return { signersToAdd: Array.from(newSigners), signersToRemove: Array.from(removedSigners) };
}

/**
 * @hidden
 */
export function assertRequiredSignersExceedsSigners(
  currentSignerCount: number,
  requiredSignatures: BigNumber,
  inputSigners?: Signer[],
  newRequiredSignatures?: BigNumber
): void {
  if (
    (inputSigners && requiredSignatures.gt(inputSigners.length) && !newRequiredSignatures) ||
    (inputSigners && newRequiredSignatures?.gt(inputSigners.length))
  ) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The number of signers should not be less than the number of required signatures',
    });
  } else if (newRequiredSignatures?.gt(currentSignerCount)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The number of required signatures should not exceed the number of signers',
    });
  }
}

/**
 * @hidden
 *
 * The chain removes signers in a step of its own, after any change to the required signatures and
 * after new signers are invited. Invited signers only count once they accept their Authorization
 * Request, so the removals must leave at least as many of the current signers as the required
 * signatures in force at that point: the new value if one is given, else the current one
 */
export function assertRemovalsLeaveEnoughSigners(
  currentSignerCount: number,
  signersToRemove: Signer[],
  requiredSignatures: BigNumber,
  newRequiredSignatures?: BigNumber
): void {
  const remainingSignerCount = currentSignerCount - signersToRemove.length;
  const requiredAfterChange = newRequiredSignatures ?? requiredSignatures;

  if (signersToRemove.length && requiredAfterChange.gt(remainingSignerCount)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        'Removing these signers would leave fewer signers than the required signatures. Signers being added only count once they accept their Authorization Request',
      data: {
        currentSignerCount,
        signersToRemoveCount: signersToRemove.length,
        remainingSignerCount,
        requiredSignatures: requiredAfterChange,
      },
    });
  }
}

/**
 * @hidden
 */
export function assertNoDataChange(
  requiredSignatures: BigNumber,
  signersToAdd: Signer[],
  signersToRemove: Signer[],
  inputSigners?: Signer[],
  newRequiredSignatures?: BigNumber
): void {
  if (inputSigners && !signersToAdd.length && !signersToRemove.length) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message:
        'The given signers are equal to the current signers. At least one signer should be added or removed',
    });
  }

  if (newRequiredSignatures && requiredSignatures.eq(newRequiredSignatures)) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message:
        'The given required signatures are equal to the current required signatures. The number of required signatures should be different',
    });
  }
}

/**
 * @hidden
 */
export function assertValidRequiredSignatures(newRequiredSignatures?: BigNumber): void {
  if (newRequiredSignatures?.lt(1)) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'The number of required signatures should be at least 1',
    });
  }
}

/**
 * @hidden
 *
 * Throws unless the signing Account can modify the MultiSig, and returns whether it does so as the
 * admin, through the `*_via_admin` extrinsics
 */
export async function assertCanModify(
  context: Context,
  multiSig: MultiSig,
  currentSigners: Account[],
  admin: Identity | null
): Promise<boolean> {
  const signingIdentity = await context.getSigningIdentity();

  const signingAccount = context.getSigningAccount();
  const isSigner = currentSigners.some(signer => signer.isEqual(signingAccount));

  /*
   * The chain only accepts the `*_via_admin` extrinsics from the primary key of the admin Identity.
   * That key can be another MultiSig, so it is compared with the acting Account. Signers are checked
   * first, because a signer resolves to the MultiSig's own Identity, which can be the admin, while
   * the MultiSig is only one of its secondary keys
   */
  let isAdmin = false;

  if (!isSigner && admin?.isEqual(signingIdentity)) {
    const [{ account: primaryAccount }, actingAccount] = await Promise.all([
      admin.getPrimaryAccount(),
      context.getActingAccount(),
    ]);

    isAdmin = primaryAccount.address === actingAccount.address;
  }

  /*
   * Without the admin, the plain extrinsics are sent, which only the MultiSig itself can call. They
   * reach the chain that way only as a proposal of this MultiSig, which is what one of its signers
   * sends
   */
  if (!isSigner && !isAdmin) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message:
        "The signing Account is neither the primary Account of the MultiSig's admin nor one of its signers. Only the admin's primary Account, or a signer as a proposal, can modify a MultiSig",
      data: {
        signingAccount: signingAccount.address,
        multiSig: multiSig.address,
        admin: admin?.did ?? null,
      },
    });
  }

  return isAdmin;
}

/**
 * @hidden
 */
export async function prepareModifyMultiSig(
  this: Procedure<ModifyMultiSigParams, void, Storage>,
  args: ModifyMultiSigParams
): Promise<BatchTransactionSpec<void, unknown[][]>> {
  const {
    context: {
      polymeshApi: { tx },
    },
    storage: {
      signersToAdd,
      signersToRemove,
      requiredSignatures,
      currentSigners,
      currentSignerCount,
      admin,
    },
    context,
  } = this;
  const { signers, multiSig, requiredSignatures: newRequiredSignatures } = args;

  const isAdmin = await assertCanModify(context, multiSig, currentSigners, admin);

  const rawAddress = stringToAccountId(multiSig.address, context);

  assertValidRequiredSignatures(newRequiredSignatures);
  assertNoDataChange(
    requiredSignatures,
    signersToAdd,
    signersToRemove,
    signers,
    newRequiredSignatures
  );
  assertRequiredSignersExceedsSigners(
    currentSignerCount,
    requiredSignatures,
    signers,
    newRequiredSignatures
  );
  assertRemovalsLeaveEnoughSigners(
    currentSignerCount,
    signersToRemove,
    requiredSignatures,
    newRequiredSignatures
  );

  const transactions = [];

  const toRawSignerTx = (signer: Account): AccountId => stringToAccountId(signer.address, context);

  if (newRequiredSignatures) {
    const rawSignersRequired = bigNumberToU64(newRequiredSignatures, context);

    if (isAdmin) {
      transactions.push(
        checkTxType({
          transaction: tx.multiSig.changeSigsRequiredViaAdmin,
          args: [rawAddress, rawSignersRequired],
        })
      );
    } else {
      transactions.push(
        checkTxType({
          transaction: tx.multiSig.changeSigsRequired,
          args: [rawSignersRequired],
        })
      );
    }
  }

  if (signersToAdd.length > 0) {
    const rawAddedSigners = signersToAdd.map(signer => toRawSignerTx(signer));
    if (isAdmin) {
      transactions.push(
        checkTxType({
          transaction: tx.multiSig.addMultisigSignersViaAdmin,
          args: [rawAddress, rawAddedSigners],
        })
      );
    } else {
      transactions.push(
        checkTxType({
          transaction: tx.multiSig.addMultisigSigners,
          args: [rawAddedSigners],
        })
      );
    }
  }

  if (signersToRemove.length > 0) {
    const rawRemovedSigners = signersToRemove.map(signer => toRawSignerTx(signer));

    if (isAdmin) {
      transactions.push(
        checkTxType({
          transaction: tx.multiSig.removeMultisigSignersViaAdmin,
          args: [rawAddress, rawRemovedSigners],
        })
      );
    } else {
      transactions.push(
        checkTxType({ transaction: tx.multiSig.removeMultisigSigners, args: [rawRemovedSigners] })
      );
    }
  }

  return {
    transactions,
    resolver: undefined,
  };
}

/**
 * @hidden
 */
export async function prepareStorage(
  this: Procedure<ModifyMultiSigParams, void, Storage>,
  { signers, multiSig }: ModifyMultiSigParams
): Promise<Storage> {
  const [{ signers: currentSigners, requiredSignatures }, admin] = await Promise.all([
    multiSig.details(),
    multiSig.getAdmin(),
  ]);
  return {
    ...calculateSignerDelta(currentSigners, signers),
    requiredSignatures,
    currentSigners,
    currentSignerCount: currentSigners.length,
    admin,
  };
}

/**
 * @hidden
 */
export const modifyMultiSig = (): Procedure<ModifyMultiSigParams, void, Storage> =>
  new Procedure(
    prepareModifyMultiSig,
    {
      permissions: {
        /*
         * None of the extrinsics this procedure submits is permission-checked: the `*_via_admin`
         * variants resolve to `ensure_ms_admin` -> `ensure_primary_key`, and the plain
         * `add_multisig_signers` / `remove_multisig_signers` / `change_sigs_required` are
         * `ensure_signed` with the MultiSig account itself as the origin. None of them consults
         * `ExtrinsicPermissions`, so no permission grant can satisfy them and declaring the tags
         * would only make pre-flight stricter than the chain.
         */
        transactions: [],
      },
    },
    prepareStorage
  );
