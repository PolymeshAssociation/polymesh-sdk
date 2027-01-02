import BigNumber from 'bignumber.js';
import { uniqBy } from 'lodash';

import { assertAssetHolderExists, assertTxSupported } from '~/api/procedures/utils';
import { Nft, NftCollection, PolymeshError, Procedure } from '~/internal';
import { ErrorCode, FreezeNftsParams, TxTags } from '~/types';
import { ExtrinsicParams, ProcedureAuthorization, TransactionSpec } from '~/types/internal';
import {
  assetHolderIdToMeshAssetHolder,
  assetHolderLikeToAssetHolderId,
  booleanToBool,
  nftToMeshNft,
  u32ToBigNumber,
} from '~/utils/conversion';
import { areNftsFrozen, asNftId } from '~/utils/internal';

/**
 * @hidden
 */
export type Params = FreezeNftsParams & {
  collection: NftCollection;
  freeze: boolean;
};

/**
 * @hidden
 *
 * Mirror the chain's checks on the list itself
 */
function assertNftListValid(nftIds: BigNumber[], maxNfts: BigNumber): void {
  if (!nftIds.length) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'At least one NFT must be given',
    });
  }

  if (uniqBy(nftIds, id => id.toString()).length !== nftIds.length) {
    throw new PolymeshError({
      code: ErrorCode.ValidationError,
      message: 'Each NFT can only be given once',
    });
  }

  if (maxNfts.lt(nftIds.length)) {
    throw new PolymeshError({
      code: ErrorCode.LimitExceeded,
      message: 'Too many NFTs for one transaction',
      data: { maxNfts },
    });
  }
}

/**
 * @hidden
 */
export async function prepareToggleFreezeNfts(
  this: Procedure<Params, void>,
  args: Params
): Promise<TransactionSpec<void, ExtrinsicParams<'nft', 'setNftsFrozen'>>> {
  const {
    context: {
      polymeshApi: { tx, consts },
    },
    context,
  } = this;
  const { collection, holder, nfts: givenNfts, freeze } = args;

  assertTxSupported(TxTags.nft.SetNftsFrozen, '8.2', context);

  const nftIds = givenNfts.map(nft => asNftId(nft, collection.id));

  assertNftListValid(nftIds, u32ToBigNumber(consts.nft.maxNumberOfNFTsCount));

  const nfts = nftIds.map(id => new Nft({ assetId: collection.id, id }, context));
  const holderId = assetHolderLikeToAssetHolderId(holder);

  // the chain lets a freeze be lifted when the holder or the NFT is gone, so only a new one checks them
  const [areFrozen, areExisting] = await Promise.all([
    areNftsFrozen(holder, nfts, context),
    freeze ? Promise.all(nfts.map(nft => nft.exists())) : [],
    freeze && assertAssetHolderExists(holderId, context),
  ]);

  const missing = nftIds.filter((_, index) => areExisting[index] === false);

  if (missing.length) {
    throw new PolymeshError({
      code: ErrorCode.DataUnavailable,
      message: 'Some of the NFTs do not exist',
      data: { missing: missing.map(id => id.toString()) },
    });
  }

  if (areFrozen.every(isFrozen => isFrozen === freeze)) {
    throw new PolymeshError({
      code: ErrorCode.NoDataChange,
      message: freeze
        ? 'The NFTs are already frozen for the holder'
        : 'The NFTs are not frozen for the holder',
      data: { holder: holderId },
    });
  }

  return {
    transaction: tx.nft.setNftsFrozen,
    args: [
      assetHolderIdToMeshAssetHolder(holderId, context),
      nftToMeshNft(collection, nftIds, context),
      booleanToBool(freeze, context),
    ],
    resolver: undefined,
  };
}

/**
 * @hidden
 */
export function getAuthorization(
  this: Procedure<Params, void>,
  { collection }: Params
): ProcedureAuthorization {
  return {
    permissions: {
      transactions: [TxTags.nft.SetNftsFrozen],
      assets: [collection],
      portfolios: [],
    },
  };
}

/**
 * @hidden
 */
export const toggleFreezeNfts = (): Procedure<Params, void> =>
  new Procedure(prepareToggleFreezeNfts, getAuthorization);
