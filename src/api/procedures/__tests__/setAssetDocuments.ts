import { Option, u32, Vec } from '@polkadot/types';
import { PolymeshPrimitivesAssetAssetId, PolymeshPrimitivesDocument } from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  getAuthorization,
  Params,
  prepareSetAssetDocuments,
  prepareStorage,
  Storage,
} from '~/api/procedures/setAssetDocuments';
import { BaseAsset, Context } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { Mocked } from '~/testUtils/types';
import { AssetDocument, ErrorCode, TxTags } from '~/types';
import { PolymeshTx } from '~/types/internal';
import { tuple } from '~/types/utils';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/api/entities/Asset/Fungible',
  require('~/testUtils/mocks/entities').mockFungibleAssetModule('~/api/entities/Asset/Fungible')
);

describe('setAssetDocuments procedure', () => {
  let mockContext: Mocked<Context>;
  let assetToMeshAssetIdSpy: jest.SpyInstance;
  let assetDocumentToDocumentSpy: jest.SpyInstance<
    PolymeshPrimitivesDocument,
    [AssetDocument, Context]
  >;
  let assetId: string;
  let asset: BaseAsset;
  let documents: AssetDocument[];
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let rawDocuments: PolymeshPrimitivesDocument[];
  let documentEntries: [
    [PolymeshPrimitivesAssetAssetId, u32],
    Option<PolymeshPrimitivesDocument>
  ][];
  let args: Params;

  beforeAll(() => {
    dsMockUtils.initMocks({
      contextOptions: {
        balance: {
          free: new BigNumber(500),
          locked: new BigNumber(0),
          total: new BigNumber(500),
        },
      },
    });
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    assetToMeshAssetIdSpy = jest.spyOn(utilsConversionModule, 'assetToMeshAssetId');
    jest.spyOn(utilsConversionModule, 'signerValueToSignatory');
    assetDocumentToDocumentSpy = jest.spyOn(utilsConversionModule, 'assetDocumentToDocument');
    assetId = '0x12341234123412341234123412341234';
    asset = entityMockUtils.getBaseAssetInstance({ assetId });
    documents = [
      {
        name: 'someDocument',
        uri: 'someUri',
        contentHash: '0x01',
      },
      {
        name: 'otherDocument',
        uri: 'otherUri',
        contentHash: '0x02',
      },
    ];
    rawAssetId = dsMockUtils.createMockAssetId(assetId);
    rawDocuments = documents.map(({ name, uri, contentHash, type, filedAt }) =>
      dsMockUtils.createMockDocument({
        name: dsMockUtils.createMockBytes(name),
        uri: dsMockUtils.createMockBytes(uri),
        contentHash: dsMockUtils.createMockDocumentHash({
          H128: dsMockUtils.createMockU8aFixed(contentHash, true),
        }),
        docType: dsMockUtils.createMockOption(type ? dsMockUtils.createMockBytes(type) : null),
        filingDate: dsMockUtils.createMockOption(
          filedAt ? dsMockUtils.createMockMoment(new BigNumber(filedAt.getTime())) : null
        ),
      })
    );
    documentEntries = rawDocuments.map((doc, index) =>
      tuple(
        [rawAssetId, dsMockUtils.createMockU32(new BigNumber(index))],
        dsMockUtils.createMockOption(doc)
      )
    );
    args = {
      asset,
      documents,
    };
  });

  let removeDocumentsTransaction: PolymeshTx<[Vec<u32>, PolymeshPrimitivesAssetAssetId]>;
  let addDocumentsTransaction: PolymeshTx<[Vec<u32>, PolymeshPrimitivesAssetAssetId]>;

  beforeEach(() => {
    dsMockUtils.createQueryMock('asset', 'assetDocuments', {
      entries: [documentEntries[0]!],
    });

    removeDocumentsTransaction = dsMockUtils.createTxMock('asset', 'removeDocuments');
    addDocumentsTransaction = dsMockUtils.createTxMock('asset', 'addDocuments');

    mockContext = dsMockUtils.getContextInstance();

    when(assetToMeshAssetIdSpy).calledWith(asset, mockContext).mockReturnValue(rawAssetId);
    documents.forEach((doc, index) => {
      when(assetDocumentToDocumentSpy)
        .calledWith(doc, mockContext)
        .mockReturnValue(rawDocuments[index]!);
    });
  });

  afterEach(() => {
    entityMockUtils.reset();
    procedureMockUtils.reset();
    dsMockUtils.reset();
  });

  afterAll(() => {
    procedureMockUtils.cleanup();
    dsMockUtils.cleanup();
  });

  it('should throw an error if the new list is the same as the current one', () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      idsToRemove: [],
      documentsToAdd: [],
    });

    return expect(() => prepareSetAssetDocuments.call(proc, args)).toThrow(
      'The supplied document list is equal to the current one'
    );
  });

  it('should remove and add documents in one batch', async () => {
    const idsToRemove = [documentEntries[0]![0][1]];
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      idsToRemove,
      documentsToAdd: rawDocuments,
    });

    const result = await prepareSetAssetDocuments.call(proc, args);

    expect(result).toEqual({
      transactions: [
        {
          transaction: removeDocumentsTransaction,
          feeMultiplier: new BigNumber(1),
          args: [idsToRemove, rawAssetId],
        },
        {
          transaction: addDocumentsTransaction,
          feeMultiplier: new BigNumber(rawDocuments.length),
          args: [rawDocuments, rawAssetId],
        },
      ],
      resolver: undefined,
    });
  });

  it('should not add a remove documents transaction if there is nothing to remove', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      idsToRemove: [],
      documentsToAdd: rawDocuments,
    });

    const { transactions } = await prepareSetAssetDocuments.call(proc, args);

    expect(transactions).toEqual([
      expect.objectContaining({ transaction: addDocumentsTransaction }),
    ]);
  });

  it('should not add an add documents transaction if there is nothing to add', async () => {
    const proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
      idsToRemove: [documentEntries[0]![0][1]],
      documentsToAdd: [],
    });

    const { transactions } = await prepareSetAssetDocuments.call(proc, args);

    expect(transactions).toEqual([
      expect.objectContaining({ transaction: removeDocumentsTransaction }),
    ]);
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      let proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        idsToRemove: [documentEntries[0]![0][1]],
        documentsToAdd: rawDocuments,
      });
      let boundFunc = getAuthorization.bind(proc);

      expect(boundFunc(args)).toEqual({
        permissions: {
          assets: [expect.objectContaining({ id: assetId })],
          transactions: [TxTags.asset.AddDocuments, TxTags.asset.RemoveDocuments],
          portfolios: [],
        },
      });

      proc = procedureMockUtils.getInstance<Params, void, Storage>(mockContext, {
        idsToRemove: [],
        documentsToAdd: [],
      });
      boundFunc = getAuthorization.bind(proc);

      expect(boundFunc(args)).toEqual({
        permissions: {
          assets: [expect.objectContaining({ id: assetId })],
          transactions: [],
          portfolios: [],
        },
      });
    });
  });

  describe('prepareStorage', () => {
    const setCurrentDocuments = (
      entries: [[PolymeshPrimitivesAssetAssetId, u32], Option<PolymeshPrimitivesDocument>][]
    ): void => {
      dsMockUtils.createQueryMock('asset', 'assetDocuments', { entries });
    };
    const getStorage = (newDocuments: AssetDocument[]): Promise<Storage> =>
      prepareStorage.call(procedureMockUtils.getInstance<Params, void, Storage>(mockContext), {
        asset,
        documents: newDocuments,
      });

    it('should leave the documents that stay in the list alone', async () => {
      setCurrentDocuments([documentEntries[0]!]);

      await expect(getStorage(documents)).resolves.toEqual({
        idsToRemove: [],
        documentsToAdd: [rawDocuments[1]],
      });
    });

    it('should remove the documents that are not in the list', async () => {
      setCurrentDocuments(documentEntries);

      await expect(getStorage([documents[1]!])).resolves.toEqual({
        idsToRemove: [documentEntries[0]![0][1]],
        documentsToAdd: [],
      });
    });

    it('should find nothing to change in the same documents in another order', async () => {
      setCurrentDocuments(documentEntries);

      await expect(getStorage([documents[1]!, documents[0]!])).resolves.toEqual({
        idsToRemove: [],
        documentsToAdd: [],
      });
    });

    it('should refuse a content hash that is not valid', async () => {
      setCurrentDocuments([]);
      const invalid = { name: 'invalid', uri: 'someUri', contentHash: 'notHex' };

      await expect(getStorage([invalid])).rejects.toMatchObject({
        code: ErrorCode.ValidationError,
      });
    });

    it('should count a document that is in the list twice', async () => {
      setCurrentDocuments(documentEntries);

      await expect(getStorage([documents[0]!, documents[0]!])).resolves.toEqual({
        idsToRemove: [documentEntries[1]![0][1]],
        documentsToAdd: [rawDocuments[0]],
      });
    });

    it('should ignore an entry that has no document', async () => {
      setCurrentDocuments([[documentEntries[0]![0], dsMockUtils.createMockOption()]]);

      await expect(getStorage([])).resolves.toEqual({ idsToRemove: [], documentsToAdd: [] });
    });
  });
});
