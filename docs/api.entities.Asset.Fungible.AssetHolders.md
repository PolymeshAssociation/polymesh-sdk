[@polymeshassociation/polymesh-sdk](../wiki/README) / api/entities/Asset/Fungible/AssetHolders

# api/entities/Asset/Fungible/AssetHolders

## Classes

### AssetHolders

Defined in: [api/entities/Asset/Fungible/AssetHolders/index.ts:17](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Asset/Fungible/AssetHolders/index.ts#L17)

Handles all Asset Holders related functionality

#### Extends

- `Namespace`\<[`FungibleAsset`](../wiki/api.entities.Asset.Fungible#fungibleasset)\>

#### Methods

##### get()

> **get**(`paginationOpts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`IdentityBalance`](../wiki/api.entities.Asset.types#identitybalance)\>\>

Defined in: [api/entities/Asset/Fungible/AssetHolders/index.ts:23](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Asset/Fungible/AssetHolders/index.ts#L23)

Retrieve all the Asset Holders with their respective balance

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `paginationOpts?` | [`PaginationOptions`](../wiki/api.entities.types#paginationoptions) |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`IdentityBalance`](../wiki/api.entities.Asset.types#identitybalance)\>\>

###### Note

supports pagination

##### getFreezeStatus()

> **getFreezeStatus**(`args`): `Promise`\<[`HolderFreezeStatus`](../wiki/api.entities.Asset.types#holderfreezestatus)\>

Defined in: [api/entities/Asset/Fungible/AssetHolders/index.ts:63](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Asset/Fungible/AssetHolders/index.ts#L63)

Retrieve how an Asset agent has frozen one holder of this Asset: whether it is frozen outright,
  and how much of its balance is frozen

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `args` | \{ `holder`: [`AssetHolderLike`](../wiki/api.entities.types#assetholderlike); \} | - |
| `args.holder` | [`AssetHolderLike`](../wiki/api.entities.types#assetholderlike) | an Account or a Portfolio. Freezing applies to the holder given, not to its Identity: freezing one of an Identity's Accounts leaves its other Accounts and its Portfolios free |

###### Returns

`Promise`\<[`HolderFreezeStatus`](../wiki/api.entities.Asset.types#holderfreezestatus)\>

###### Note

a holder's balance already excludes the frozen amount from `free`. See
  [PortfolioBalance](../wiki/api.entities.Portfolio.types#portfoliobalance)

###### Note

always reports an unfrozen holder before Polymesh 8.1.1, which cannot freeze one
