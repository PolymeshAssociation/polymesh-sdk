[@polymeshassociation/polymesh-sdk](../wiki/README) / api/entities/Asset/NonFungible/AssetHolders

# api/entities/Asset/NonFungible/AssetHolders

## Classes

### AssetHolders

Defined in: [api/entities/Asset/NonFungible/AssetHolders/index.ts:24](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Asset/NonFungible/AssetHolders/index.ts#L24)

Handles all NFT Holders related functionality

#### Extends

- `Namespace`\<[`NftCollection`](../wiki/api.entities.types#nftcollection)\>

#### Methods

##### get()

> **get**(`opts`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`IdentityHeldNfts`](../wiki/api.entities.Asset.types#identityheldnfts)\>\>

Defined in: [api/entities/Asset/NonFungible/AssetHolders/index.ts:30](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Asset/NonFungible/AssetHolders/index.ts#L30)

Retrieve all the NFT Holders with their holdings

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `opts` | [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions) |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`IdentityHeldNfts`](../wiki/api.entities.Asset.types#identityheldnfts)\>\>

###### Note

uses the middlewareV2

##### getFreezeStatus()

> **getFreezeStatus**(`args`): `Promise`\<[`NftHolderFreezeStatus`](../wiki/api.entities.Asset.types#nftholderfreezestatus)\>

Defined in: [api/entities/Asset/NonFungible/AssetHolders/index.ts:72](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Asset/NonFungible/AssetHolders/index.ts#L72)

Retrieve whether an Asset agent has frozen one holder of this collection, in which case it
  cannot send any of the collection's NFTs

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `args` | \{ `holder`: [`AssetHolderLike`](../wiki/api.entities.types#assetholderlike); \} | - |
| `args.holder` | [`AssetHolderLike`](../wiki/api.entities.types#assetholderlike) | an Account or a Portfolio. Freezing applies to the holder given, not to its Identity: freezing one of an Identity's Accounts leaves its other Accounts and its Portfolios free |

###### Returns

`Promise`\<[`NftHolderFreezeStatus`](../wiki/api.entities.Asset.types#nftholderfreezestatus)\>

###### Note

always reports an unfrozen holder before Polymesh 8.1.1, which cannot freeze one
