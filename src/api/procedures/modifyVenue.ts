import { PolymeshError, Procedure, Venue } from '~/internal';
import { ErrorCode, ModifyVenueParams, RoleType, TxTags } from '~/types';
import { BatchTransactionSpec, ProcedureAuthorization } from '~/types/internal';
import { bigNumberToU64, stringToBytes, venueTypeToMeshVenueType } from '~/utils/conversion';
import { checkTxType } from '~/utils/internal';

/**
 * @hidden
 */
export type Params = { venue: Venue } & ModifyVenueParams;

/**
 * @hidden
 *
 * The values that differ from the current ones
 */
export type Storage = Partial<ModifyVenueParams>;

/**
 * @hidden
 */
export function prepareModifyVenue(
  this: Procedure<Params, void, Storage>,
  args: Params
): Promise<BatchTransactionSpec<void, unknown[][]>> {
  const {
    context: {
      polymeshApi: { tx },
    },
    context,
    storage: { description, type },
  } = this;

  const {
    venue: { id: venueId },
  } = args;

  const transactions = [];

  if (description !== undefined) {
    transactions.push(
      checkTxType({
        transaction: tx.settlement.updateVenueDetails,
        args: [bigNumberToU64(venueId, context), stringToBytes(description, context)],
      })
    );
  }

  if (type !== undefined) {
    transactions.push(
      checkTxType({
        transaction: tx.settlement.updateVenueType,
        args: [bigNumberToU64(venueId, context), venueTypeToMeshVenueType(type, context)],
      })
    );
  }

  if (!transactions.length) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The Venue already has the given values',
    });
  }

  return Promise.resolve({ transactions, resolver: undefined });
}

/**
 * @hidden
 */
export function getAuthorization(
  this: Procedure<Params, void, Storage>,
  { venue: { id: venueId } }: Params
): ProcedureAuthorization {
  const {
    storage: { description, type },
  } = this;

  const transactions = [];

  if (description !== undefined) {
    transactions.push(TxTags.settlement.UpdateVenueDetails);
  }

  if (type !== undefined) {
    transactions.push(TxTags.settlement.UpdateVenueType);
  }

  return {
    roles: [{ type: RoleType.VenueOwner, venueId }],
    permissions: {
      assets: [],
      portfolios: [],
      transactions,
    },
  };
}

/**
 * @hidden
 */
export async function prepareStorage(
  this: Procedure<Params, void, Storage>,
  { venue, description, type }: Params
): Promise<Storage> {
  const { description: currentDescription, type: currentType } = await venue.details();

  return {
    // an empty description is a valid one: it clears the current one
    ...(description !== undefined && description !== currentDescription && { description }),
    ...(type !== undefined && type !== currentType && { type }),
  };
}

/**
 * @hidden
 */
export const modifyVenue = (): Procedure<Params, void, Storage> =>
  new Procedure(prepareModifyVenue, getAuthorization, prepareStorage);
