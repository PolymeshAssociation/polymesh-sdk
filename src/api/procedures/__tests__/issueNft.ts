import { PolymeshPrimitivesAssetAssetId } from '@polkadot/types/lookup';
import { ISubmittableResult } from '@polkadot/types/types';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { Nft } from '~/api/entities/Asset/NonFungible/Nft';
import {
  getAuthorization,
  issuedNftsResolver,
  Params,
  prepareIssueNft,
} from '~/api/procedures/issueNft';
import { Context, PolymeshError, Portfolio } from '~/internal';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import { EntityGetter } from '~/testUtils/mocks/entities';
import { Mocked } from '~/testUtils/types';
import { ErrorCode, MetadataType, NftCollection, TxTags } from '~/types';
import { uuidToHex } from '~/utils';
import * as utilsConversionModule from '~/utils/conversion';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftCollectionModule('~/api/entities/Asset/NonFungible')
);
jest.mock(
  '~/api/entities/Asset/NonFungible',
  require('~/testUtils/mocks/entities').mockNftModule('~/api/entities/Asset/NonFungible')
);

describe('issueNft procedure', () => {
  let mockContext: Mocked<Context>;
  let assetToMeshAssetIdSpySpy: jest.SpyInstance;
  let assetId: string;
  let collection: NftCollection;
  let rawAssetId: PolymeshPrimitivesAssetAssetId;
  let assetHolderToAssetHolderKindSpy: jest.SpyInstance;
  let nftInputToMetadataValueSpy: jest.SpyInstance;
  let asAccountSpy: jest.SpyInstance;

  beforeAll(() => {
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    entityMockUtils.initMocks();
    assetToMeshAssetIdSpySpy = jest.spyOn(utilsConversionModule, 'assetToMeshAssetId');
    nftInputToMetadataValueSpy = jest.spyOn(utilsConversionModule, 'nftInputToNftMetadataVec');
    assetHolderToAssetHolderKindSpy = jest.spyOn(
      utilsConversionModule,
      'assetHolderToAssetHolderKind'
    );
    asAccountSpy = jest.spyOn(utilsInternalModule, 'asAccount');
    assetId = '12341234-1234-1234-1234-123412341234';
    collection = entityMockUtils.getNftCollectionInstance({ assetId });
    rawAssetId = dsMockUtils.createMockAssetId(uuidToHex(assetId));
  });

  beforeEach(() => {
    mockContext = dsMockUtils.getContextInstance();
    when(assetToMeshAssetIdSpySpy).calledWith(collection, mockContext).mockReturnValue(rawAssetId);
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

  describe('issue NFT', () => {
    const defaultPortfolioId = new BigNumber(0);
    const numberedPortfolioId = new BigNumber(1);

    const defaultPortfolioHolderKind = dsMockUtils.createMockAssetHolderKind('DefaultPortfolio');
    const numberedPortfolioHolderKind = dsMockUtils.createMockAssetHolderKind({
      UserPortfolio: dsMockUtils.createMockU64(numberedPortfolioId),
    });

    const signingAddress = '0xdummy';
    const accountHolderKind = dsMockUtils.createMockAssetHolderKind('Account');

    const getPortfolio: EntityGetter<Portfolio> = jest.fn();
    const mockDefaultPortfolio = entityMockUtils.getDefaultPortfolioInstance();
    const mockNumberedPortfolio = entityMockUtils.getNumberedPortfolioInstance({
      did: 'did',
      id: numberedPortfolioId,
    });
    const mockAccount = entityMockUtils.getAccountInstance({ address: signingAddress });

    beforeEach(() => {
      when(asAccountSpy).calledWith(signingAddress, mockContext).mockReturnValue(mockAccount);

      when(getPortfolio)
        .calledWith()
        .mockResolvedValue(mockDefaultPortfolio)
        .calledWith({ portfolioId: defaultPortfolioId })
        .mockResolvedValue(mockDefaultPortfolio)
        .calledWith({ portfolioId: numberedPortfolioId })
        .mockResolvedValue(mockNumberedPortfolio);

      when(assetHolderToAssetHolderKindSpy)
        .calledWith(mockDefaultPortfolio, mockContext)
        .mockReturnValue(defaultPortfolioHolderKind)
        .calledWith(mockNumberedPortfolio, mockContext)
        .mockReturnValue(numberedPortfolioHolderKind)
        .calledWith(mockAccount, mockContext)
        .mockReturnValue(accountHolderKind);
    });

    it('should return an issueNft transaction spec', async () => {
      const args = {
        metadataList: [[]],
        collection,
        portfolioId: defaultPortfolioId,
      };
      nftInputToMetadataValueSpy.mockReturnValue([]);
      mockContext.getSigningIdentity.mockResolvedValue(
        entityMockUtils.getIdentityInstance({
          portfoliosGetPortfolio: getPortfolio,
        })
      );

      const transaction = dsMockUtils.createTxMock('nft', 'issueNft');
      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);

      const result = await prepareIssueNft.call(proc, args);
      expect(result).toEqual({
        transactions: [
          {
            transaction,
            args: [rawAssetId, [], defaultPortfolioHolderKind],
          },
        ],
        resolver: expect.any(Function),
      });
    });

    it('should issue tokens to Default portfolio if portfolioId is not specified', async () => {
      const args = {
        metadataList: [[]],
        collection,
      };
      mockContext.getSigningIdentity.mockResolvedValue(
        entityMockUtils.getIdentityInstance({ portfoliosGetPortfolio: getPortfolio })
      );
      nftInputToMetadataValueSpy.mockReturnValue([]);
      const transaction = dsMockUtils.createTxMock('nft', 'issueNft');
      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);
      const result = await prepareIssueNft.call(proc, args);

      expect(result).toEqual({
        transactions: [
          {
            transaction,
            args: [rawAssetId, [], defaultPortfolioHolderKind],
          },
        ],
        resolver: expect.any(Function),
      });
    });

    it('should issue tokens to Default portfolio if default portfolioId is provided', async () => {
      const args = {
        metadataList: [[]],
        collection,
        portfolioId: defaultPortfolioId,
      };
      mockContext.getSigningIdentity.mockResolvedValue(
        entityMockUtils.getIdentityInstance({ portfoliosGetPortfolio: getPortfolio })
      );
      nftInputToMetadataValueSpy.mockReturnValue([]);
      const transaction = dsMockUtils.createTxMock('nft', 'issueNft');
      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);
      const result = await prepareIssueNft.call(proc, args);

      expect(result).toEqual({
        transactions: [
          {
            transaction,
            args: [rawAssetId, [], defaultPortfolioHolderKind],
          },
        ],
        resolver: expect.any(Function),
      });
    });

    it('should issue the Nft to the Numbered portfolio that is specified', async () => {
      const args = {
        metadataList: [[]],
        collection,
        portfolioId: numberedPortfolioId,
      };
      mockContext.getSigningIdentity.mockResolvedValue(
        entityMockUtils.getIdentityInstance({ portfoliosGetPortfolio: getPortfolio })
      );

      nftInputToMetadataValueSpy.mockReturnValue([]);

      const transaction = dsMockUtils.createTxMock('nft', 'issueNft');
      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);
      const result = await prepareIssueNft.call(proc, args);

      expect(result).toEqual({
        transactions: [
          {
            transaction,
            args: [rawAssetId, [], numberedPortfolioHolderKind],
          },
        ],
        resolver: expect.any(Function),
      });
    });

    it('should throw an error if both portfolioId and account are provided', () => {
      const args = {
        metadataList: [[]],
        collection,
        portfolioId: numberedPortfolioId,
        account: signingAddress,
      };

      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'Only one of portfolioId or account can be provided to issue NFTs',
      });

      return expect(prepareIssueNft.call(proc, args)).rejects.toThrow(expectedError);
    });

    it('should throw an error if account is provided but does not match the signing account', () => {
      const args = {
        metadataList: [[]],
        collection,
        account: 'someOtherAddress',
      };

      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message:
          'Assets can only be issued to the Account the transaction runs as, the MultiSig for one of its signers',
      });

      return expect(prepareIssueNft.call(proc, args)).rejects.toThrow(expectedError);
    });

    it('should issue to the MultiSig, and refuse the key of the signer, for a MultiSig signer', async () => {
      mockContext.getActingAccount.mockResolvedValue(
        entityMockUtils.getAccountInstance({ address: 'multiSigAddress' })
      );
      const multiSigAccount = entityMockUtils.getAccountInstance({ address: 'multiSigAddress' });
      const holderKind = dsMockUtils.createMockAssetHolderKind('Account');
      when(asAccountSpy)
        .calledWith('multiSigAddress', mockContext)
        .mockReturnValue(multiSigAccount);
      when(assetHolderToAssetHolderKindSpy)
        .calledWith(multiSigAccount, mockContext)
        .mockReturnValue(holderKind);
      nftInputToMetadataValueSpy.mockReturnValue([]);

      const transaction = dsMockUtils.createTxMock('nft', 'issueNft');
      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);

      const result = await prepareIssueNft.call(proc, {
        metadataList: [[]],
        collection,
        account: 'multiSigAddress',
      });

      expect(result.transactions).toEqual([{ transaction, args: [rawAssetId, [], holderKind] }]);

      await expect(
        prepareIssueNft.call(proc, { metadataList: [[]], collection, account: signingAddress })
      ).rejects.toThrow(
        'Assets can only be issued to the Account the transaction runs as, the MultiSig for one of its signers'
      );
    });

    it('should issue the Nft to the signing Account when account is provided', async () => {
      const args = {
        metadataList: [[]],
        collection,
        account: signingAddress,
      };

      nftInputToMetadataValueSpy.mockReturnValue([]);

      const transaction = dsMockUtils.createTxMock('nft', 'issueNft');
      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);

      const result = await prepareIssueNft.call(proc, args);

      expect(asAccountSpy).toHaveBeenCalledWith(signingAddress, mockContext);
      expect(mockContext.getSigningIdentity).not.toHaveBeenCalled();
      expect(result).toEqual({
        transactions: [
          {
            transaction,
            args: [rawAssetId, [], accountHolderKind],
          },
        ],
        resolver: expect.any(Function),
      });
    });

    it('should throw if unneeded metadata is provided', () => {
      const args = {
        metadataList: [[{ type: MetadataType.Local, id: new BigNumber(1), value: 'test' }]],
        collection,
      };
      nftInputToMetadataValueSpy.mockReturnValue([]);
      mockContext.getSigningIdentity.mockResolvedValue(entityMockUtils.getIdentityInstance());

      dsMockUtils.createTxMock('nft', 'issueNft');

      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'A metadata value was given that is not required for this collection',
      });

      return expect(prepareIssueNft.call(proc, args)).rejects.toThrow(expectedError);
    });

    it('should throw if not all needed metadata is given', () => {
      const args = {
        metadataList: [[]],
        collection: entityMockUtils.getNftCollectionInstance({
          collectionKeys: [
            { type: MetadataType.Global, id: new BigNumber(1), specs: {}, name: 'Example Global' },
          ],
          assetId,
        }),
      };
      nftInputToMetadataValueSpy.mockReturnValue([]);
      mockContext.getSigningIdentity.mockResolvedValue(entityMockUtils.getIdentityInstance());

      dsMockUtils.createTxMock('nft', 'issueNft');

      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);

      const expectedError = new PolymeshError({
        code: ErrorCode.ValidationError,
        message: 'The collection requires metadata that was not provided',
      });

      return expect(prepareIssueNft.call(proc, args)).rejects.toThrow(expectedError);
    });

    it('should not throw when all required metadata is provided', () => {
      const args = {
        metadataList: [
          [
            { type: MetadataType.Local, id: new BigNumber(1), value: 'local' },
            { type: MetadataType.Global, id: new BigNumber(2), value: 'global' },
          ],
        ],
        collection: entityMockUtils.getNftCollectionInstance({
          collectionKeys: [
            {
              type: MetadataType.Local,
              id: new BigNumber(1),
              assetId,
              name: 'Example Local',
              specs: {},
            },
            { type: MetadataType.Global, id: new BigNumber(2), specs: {}, name: 'Example Global' },
          ],
          assetId,
        }),
      };
      nftInputToMetadataValueSpy.mockReturnValue([]);
      mockContext.getSigningIdentity.mockResolvedValue(entityMockUtils.getIdentityInstance());

      dsMockUtils.createTxMock('nft', 'issueNft');

      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);

      return expect(prepareIssueNft.call(proc, args)).resolves.not.toThrow();
    });
  });

  describe('getAuthorization', () => {
    it('should return the appropriate roles and permissions', () => {
      const proc = procedureMockUtils.getInstance<Params, Nft[]>(mockContext);
      const boundFunc = getAuthorization.bind(proc);

      expect(boundFunc({ collection } as unknown as Params)).toEqual({
        permissions: {
          transactions: [TxTags.nft.IssueNft],
          assets: [collection],
          portfolios: [],
        },
      });
    });
  });

  describe('issueNftResolver', () => {
    const filterEventRecordsSpy = jest.spyOn(utilsInternalModule, 'filterEventRecords');
    const id = new BigNumber(1);

    beforeEach(() => {
      const mockNft = dsMockUtils.createMockNfts({
        assetId: dsMockUtils.createMockAssetId(uuidToHex(assetId)),
        ids: [dsMockUtils.createMockU64(id)],
      });
      filterEventRecordsSpy.mockReturnValue([dsMockUtils.createMockIEvent(['someDid', mockNft])]);
    });

    afterEach(() => {
      filterEventRecordsSpy.mockReset();
    });

    it('should create an NFT entity', () => {
      const context = dsMockUtils.getContextInstance();
      const result = issuedNftsResolver(context)({} as ISubmittableResult);

      expect(result[0]!.collection).toEqual(expect.objectContaining({ id: assetId }));
      expect(result[0]!.id).toEqual(id);
    });
  });
});
