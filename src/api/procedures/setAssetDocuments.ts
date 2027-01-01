import { u32 } from '@polkadot/types';
import { PolymeshPrimitivesDocument } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { isEqual } from 'lodash';

import { BaseAsset, PolymeshError, Procedure } from '~/internal';
import { ErrorCode, SetAssetDocumentsParams, TxTags } from '~/types';
import { BatchTransactionSpec, ProcedureAuthorization } from '~/types/internal';
import {
  assetDocumentToDocument,
  assetToMeshAssetId,
  documentToAssetDocument,
} from '~/utils/conversion';
import { checkTxType } from '~/utils/internal';

export interface Storage {
  idsToRemove: u32[];
  documentsToAdd: PolymeshPrimitivesDocument[];
}

/**
 * @hidden
 */
export type Params = SetAssetDocumentsParams & {
  asset: BaseAsset;
};

/**
 * @hidden
 */
export function prepareSetAssetDocuments(
  this: Procedure<Params, void, Storage>,
  args: Params
): Promise<BatchTransactionSpec<void, unknown[][]>> {
  const {
    context: {
      polymeshApi: { tx },
    },
    context,
    storage: { idsToRemove, documentsToAdd },
  } = this;
  const { asset } = args;

  if (!idsToRemove.length && !documentsToAdd.length) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: 'The supplied document list is equal to the current one',
    });
  }

  const rawAssetId = assetToMeshAssetId(asset, context);

  const transactions = [];

  if (idsToRemove.length) {
    transactions.push(
      checkTxType({
        transaction: tx.asset.removeDocuments,
        feeMultiplier: new BigNumber(idsToRemove.length),
        args: [idsToRemove, rawAssetId],
      })
    );
  }

  if (documentsToAdd.length) {
    transactions.push(
      checkTxType({
        transaction: tx.asset.addDocuments,
        feeMultiplier: new BigNumber(documentsToAdd.length),
        args: [documentsToAdd, rawAssetId],
      })
    );
  }

  return Promise.resolve({ transactions, resolver: undefined });
}

/**
 * @hidden
 */
export function getAuthorization(
  this: Procedure<Params, void, Storage>,
  { asset }: Params
): ProcedureAuthorization {
  const {
    storage: { idsToRemove, documentsToAdd },
  } = this;
  const transactions = [];

  if (documentsToAdd.length) {
    transactions.push(TxTags.asset.AddDocuments);
  }

  if (idsToRemove.length) {
    transactions.push(TxTags.asset.RemoveDocuments);
  }

  return {
    permissions: {
      assets: [asset],
      transactions,
      portfolios: [],
    },
  };
}

/**
 * @hidden
 *
 * Find what has to change. A document has a new ID each time it is added, and Corporate Actions are
 *   linked to documents by ID, so the ones that stay in the list are not touched
 */
export async function prepareStorage(
  this: Procedure<Params, void, Storage>,
  { asset, documents }: Params
): Promise<Storage> {
  const {
    context: {
      polymeshApi: { query },
    },
    context,
  } = this;

  const rawAssetId = assetToMeshAssetId(asset, context);

  const currentDocEntries = await query.asset.assetDocuments.entries(rawAssetId);

  // the new documents are read back from what would be stored, so that both sides have the same form
  const documentsToAdd = documents.map(document => {
    const rawDocument = assetDocumentToDocument(document, context);

    return { rawDocument, stored: documentToAssetDocument(rawDocument) };
  });
  const idsToRemove: u32[] = [];

  currentDocEntries.forEach(([key, doc]) => {
    if (doc.isNone) {
      return;
    }

    const current = documentToAssetDocument(doc.unwrap());
    const matchIndex = documentsToAdd.findIndex(({ stored }) => isEqual(stored, current));

    if (matchIndex >= 0) {
      documentsToAdd.splice(matchIndex, 1);
    } else {
      idsToRemove.push(key.args[1]);
    }
  });

  return {
    idsToRemove,
    documentsToAdd: documentsToAdd.map(({ rawDocument }) => rawDocument),
  };
}

/**
 * @hidden
 */
export const setAssetDocuments = (): Procedure<Params, void, Storage> =>
  new Procedure(prepareSetAssetDocuments, getAuthorization, prepareStorage);
