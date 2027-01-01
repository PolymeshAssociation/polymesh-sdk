import { BaseAsset } from '~/api/entities/Asset/Base/BaseAsset';
import {
  addAssetDocuments,
  Context,
  Namespace,
  removeAssetDocuments,
  setAssetDocuments,
} from '~/internal';
import {
  AddAssetDocumentsParams,
  AssetDocumentWithId,
  PaginationOptions,
  ProcedureMethod,
  RemoveAssetDocumentsParams,
  ResultSet,
  SetAssetDocumentsParams,
} from '~/types';
import { assetToMeshAssetId, documentToAssetDocumentWithId } from '~/utils/conversion';
import { createProcedureMethod, requestPaginated } from '~/utils/internal';

/**
 * Handles all Asset Document related functionality
 */
export class Documents extends Namespace<BaseAsset> {
  /**
   * @hidden
   */
  constructor(parent: BaseAsset, context: Context) {
    super(parent, context);

    this.set = createProcedureMethod(
      { getProcedureAndArgs: args => [setAssetDocuments, { asset: parent, ...args }] },
      context
    );

    this.add = createProcedureMethod(
      { getProcedureAndArgs: args => [addAssetDocuments, { asset: parent, ...args }] },
      context
    );

    this.remove = createProcedureMethod(
      { getProcedureAndArgs: args => [removeAssetDocuments, { asset: parent, ...args }] },
      context
    );
  }

  /**
   * Make the Asset's list of documents the one passed in the parameters. Documents that aren't in the
   *   list are removed, and those the Asset doesn't have yet are added
   *
   * @note a document that is in both lists is not touched, so it keeps its ID and the Corporate Actions
   *   linked to it. One that changed in any way is removed and added again, with a new ID, so Corporate
   *   Actions that were linked to it have to be linked to the new one
   *
   * @note if the Asset has several equal documents and the list has fewer of them, the ones that stay are not
   *   chosen by ID. Use `remove` with the IDs to choose which of them to keep
   *
   * @note `checkAuthorization` compares the lists as well, since the permissions needed depend on whether
   *   documents are added, removed or both. It throws a `ValidationError` if a `contentHash` is not valid
   */
  public set: ProcedureMethod<SetAssetDocumentsParams, void>;

  /**
   * Add documents to the Asset's existing list of documents
   */
  public add: ProcedureMethod<AddAssetDocumentsParams, void>;

  /**
   * Remove specific documents from the Asset by their IDs
   */
  public remove: ProcedureMethod<RemoveAssetDocumentsParams, void>;

  /**
   * Retrieve all documents linked to the Asset
   *
   * @note supports pagination
   * @note returns documents with their on-chain IDs which can be used with the `remove` method
   */
  public async get(paginationOpts?: PaginationOptions): Promise<ResultSet<AssetDocumentWithId>> {
    const {
      context: {
        polymeshApi: { query },
      },
      context,
      parent,
    } = this;

    const rawAssetId = assetToMeshAssetId(parent, context);
    const { entries, lastKey: next } = await requestPaginated(query.asset.assetDocuments, {
      arg: rawAssetId,
      paginationOpts,
    });

    const data: AssetDocumentWithId[] = entries.map(([key, doc]) => {
      const [, id] = key.args;
      return documentToAssetDocumentWithId({ document: doc.unwrap(), id });
    });

    return {
      data,
      next,
    };
  }
}
