[@polymeshassociation/polymesh-sdk](../wiki/README) / api/entities/Account

# api/entities/Account

## Classes

### Account

Defined in: [api/entities/Account/index.ts:112](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L112)

Represents an Account in the Polymesh blockchain. Accounts can hold POLYX, control Identities and vote on proposals (among other things)

#### Extends

- [`Entity`](../wiki/api.entities.Entity#abstract-entity)\<`UniqueIdentifiers`, `string`\>

#### Extended by

- [`MultiSig`](../wiki/api.entities.Account.MultiSig#multisig)

#### Properties

##### address

> **address**: `string`

Defined in: [api/entities/Account/index.ts:126](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L126)

Polymesh-specific address of the Account. Serves as an identifier

##### authorizations

> **authorizations**: [`Authorizations`](../wiki/api.entities.common.namespaces.Authorizations#authorizations)\<[`Account`](../wiki/#account)\>

Defined in: [api/entities/Account/index.ts:135](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L135)

##### key

> **key**: `string`

Defined in: [api/entities/Account/index.ts:132](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L132)

A hex representation of the cryptographic public key of the Account. This is consistent across
Substrate chains, while the address depends on the chain as well.

##### staking

> **staking**: [`Staking`](../wiki/api.entities.Account.Staking#staking)

Defined in: [api/entities/Account/index.ts:137](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L137)

##### subsidies

> **subsidies**: [`Subsidies`](../wiki/api.entities.Subsidies#subsidies)

Defined in: [api/entities/Account/index.ts:136](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L136)

##### uuid

> **uuid**: `string`

Defined in: [api/entities/Entity.ts:46](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Entity.ts#L46)

###### Inherited from

[`Entity`](../wiki/api.entities.Entity#abstract-entity).[`uuid`](../wiki/api.entities.Entity#uuid)

#### Accessors

##### ethAddress

###### Get Signature

> **get** **ethAddress**(): `string` \| `null`

Defined in: [api/entities/Account/index.ts:160](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L160)

The Ethereum address controlling this Account, or `null` if it is not an Ethereum-derived
  Account (i.e. the last 12 bytes of its decoded `AccountId32` are not `0xEE`)

###### Returns

`string` \| `null`

##### evmAddress

###### Get Signature

> **get** **evmAddress**(): `string`

Defined in: [api/entities/Account/index.ts:184](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L184)

The Ethereum address the chain associates with this Account, mirroring the `revive` pallet's
  address mapper

- for an Ethereum-derived Account, this is the Ethereum key controlling it, and is the same
  value as [ethAddress](../wiki/#ethaddress)
- for any other Account, it is derived by hashing: `keccak256(<32-byte AccountId32>)[12..]`

###### Note

this is what the address *would* be. Because hashing is one way, the chain can only
  resolve a derived address back to this Account once the Account has called
  [mapEvmAccount](../wiki/api.client.AccountManagement#mapevmaccount) —
  until then, anything sent to it is credited elsewhere. Use [getEvmAddressDetails](../wiki/#getevmaddressdetails) to
  check before advertising this address

###### Returns

`string`

#### Methods

##### checkPermissions()

> **checkPermissions**(`permissions`): `Promise`\<[`CheckPermissionsResult`](../wiki/api.entities.types#checkpermissionsresult)\<[`Account`](../wiki/api.entities.types#account)\>\>

Defined in: [api/entities/Account/index.ts:508](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L508)

Check if this Account possesses certain Permissions to act on behalf of its corresponding Identity

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `permissions` | [`SimplePermissions`](../wiki/api.entities.types#simplepermissions) |

###### Returns

`Promise`\<[`CheckPermissionsResult`](../wiki/api.entities.types#checkpermissionsresult)\<[`Account`](../wiki/api.entities.types#account)\>\>

which permissions the Account is missing (if any) and the final result

##### exists()

> **exists**(): `Promise`\<`boolean`\>

Defined in: [api/entities/Account/index.ts:591](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L591)

Determine whether this Account exists on chain

###### Returns

`Promise`\<`boolean`\>

###### Overrides

[`Entity`](../wiki/api.entities.Entity#abstract-entity).[`exists`](../wiki/api.entities.Entity#exists)

##### getAllowances()

> **getAllowances**(`paginationOpts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`AssetAllowance`](../wiki/api.entities.Asset.types#assetallowance)\>\>

Defined in: [api/entities/Account/index.ts:801](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L801)

Retrieve the Asset allowances this Account has approved — what each spender may transfer on
  its behalf, and for which Asset

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `paginationOpts?` | [`PaginationOptions`](../wiki/api.entities.types#paginationoptions) |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`AssetAllowance`](../wiki/api.entities.Asset.types#assetallowance)\>\>

###### Note

revoking an allowance removes it, so every entry returned is live. An Account with no
  approvals returns an empty set

###### Note

the chain cannot be asked the reverse question, "who has approved *me*", because the
  spender is not the key this map is ordered by

##### getAssetBalances()

> **getAssetBalances**(`args?`): `Promise`\<[`PortfolioBalance`](../wiki/api.entities.Portfolio.types#portfoliobalance)[]\>

Defined in: [api/entities/Account/index.ts:893](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L893)

Retrieve the balances of all fungible assets in this Account

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `args?` | \{ `assets`: (`string` \| [`FungibleAsset`](../wiki/api.entities.Asset.Fungible#fungibleasset))[]; \} | - |
| `args.assets?` | (`string` \| [`FungibleAsset`](../wiki/api.entities.Asset.Fungible#fungibleasset))[] | array of FungibleAssets (or tickers) for which to fetch balances (optional, all balances are retrieved if not passed) |

###### Returns

`Promise`\<[`PortfolioBalance`](../wiki/api.entities.Portfolio.types#portfoliobalance)[]\>

###### Note

`free` excludes tokens an Asset agent has frozen, as well as locked tokens. See
  [AssetHolderBalance](../wiki/api.entities.types#assetholderbalance)

##### getBalance()

###### Call Signature

> **getBalance**(): `Promise`\<[`AccountBalance`](../wiki/api.entities.Account.types#accountbalance)\>

Defined in: [api/entities/Account/index.ts:246](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L246)

Get the free/locked POLYX balance of the Account

###### Returns

`Promise`\<[`AccountBalance`](../wiki/api.entities.Account.types#accountbalance)\>

Promise that resolves to the Account's POLYX balance information

###### Call Signature

> **getBalance**(`callback`): `Promise`\<[`UnsubCallback`](../wiki/api.entities.types#unsubcallback)\>

Defined in: [api/entities/Account/index.ts:257](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L257)

Get the free/locked POLYX balance of the Account (with subscription support)

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `callback` | [`SubCallback`](../wiki/api.entities.types#subcallback)\<[`AccountBalance`](../wiki/api.entities.Account.types#accountbalance)\> | Callback function that receives balance updates |

###### Returns

`Promise`\<[`UnsubCallback`](../wiki/api.entities.types#unsubcallback)\>

Promise that resolves to an unsubscribe function

###### Note

can be subscribed to, if connected to node using a web socket

##### getCollections()

> **getCollections**(`args?`): `Promise`\<[`PortfolioCollection`](../wiki/api.entities.Portfolio.types#portfoliocollection)[]\>

Defined in: [api/entities/Account/index.ts:963](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L963)

Retrieve the NFTs held in this Account

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `args?` | \{ `collections`: (`string` \| [`NftCollection`](../wiki/api.entities.Asset.NonFungible.NftCollection#nftcollection))[]; \} | - |
| `args.collections?` | (`string` \| [`NftCollection`](../wiki/api.entities.Asset.NonFungible.NftCollection#nftcollection))[] | array of NftCollection (or tickers) for which to fetch holdings (optional, all holdings are retrieved if not passed) |

###### Returns

`Promise`\<[`PortfolioCollection`](../wiki/api.entities.Portfolio.types#portfoliocollection)[]\>

##### getCurrentNonce()

> **getCurrentNonce**(): `Promise`\<`BigNumber`\>

Defined in: [api/entities/Account/index.ts:605](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L605)

Retrieve the current nonce for this Account

###### Returns

`Promise`\<`BigNumber`\>

##### getEvmAddressDetails()

> **getEvmAddressDetails**(): `Promise`\<[`EvmAddressDetails`](../wiki/api.entities.Account.types#evmaddressdetails)\>

Defined in: [api/entities/Account/index.ts:198](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L198)

Retrieve the Ethereum address the chain associates with this Account, together with whether
  the chain can currently resolve that address back to this Account, and the fallback Account
  credited whenever it cannot

###### Returns

`Promise`\<[`EvmAddressDetails`](../wiki/api.entities.Account.types#evmaddressdetails)\>

###### Note

for a derived address the fallback Account is reported even once the Account is mapped,
  since mapping does not move funds that arrived beforehand

##### getIdentity()

> **getIdentity**(): `Promise`\<[`Identity`](../wiki/api.entities.Identity#identity) \| `null`\>

Defined in: [api/entities/Account/index.ts:276](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L276)

Retrieve the Identity associated to this Account (null if there is none)

###### Returns

`Promise`\<[`Identity`](../wiki/api.entities.Identity#identity) \| `null`\>

##### getMultiSig()

> **getMultiSig**(): `Promise`\<[`MultiSig`](../wiki/api.entities.Account.MultiSig#multisig) \| `null`\>

Defined in: [api/entities/Account/index.ts:563](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L563)

Fetch the MultiSig this Account is part of. If this Account is not a signer on any MultiSig, return null

###### Returns

`Promise`\<[`MultiSig`](../wiki/api.entities.Account.MultiSig#multisig) \| `null`\>

##### getNextAssetId()

> **getNextAssetId**(): `Promise`\<`string`\>

Defined in: [api/entities/Account/index.ts:749](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L749)

Returns next assetID that will be generated for this Identity

###### Returns

`Promise`\<`string`\>

##### getNftOperators()

> **getNftOperators**(`paginationOpts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`NftOperatorApproval`](../wiki/api.entities.Asset.types#nftoperatorapproval)\>\>

Defined in: [api/entities/Account/index.ts:846](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L846)

Retrieve the operators this Account has approved: Accounts that may transfer any of its NFTs in
  a collection, set with
  [collection.approveOperator](../wiki/api.entities.Asset.NonFungible.NftCollection#approveoperator)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `paginationOpts?` | [`PaginationOptions`](../wiki/api.entities.types#paginationoptions) |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`NftOperatorApproval`](../wiki/api.entities.Asset.types#nftoperatorapproval)\>\>

###### Note

revoking an operator removes it, so every entry returned is live. Unlike a per-NFT
  approval, an operator approval is not used up, and survives the NFTs changing hands

###### Note

always empty before Polymesh 8.1.1, which has no NFT approvals

##### getOffChainReceipts()

> **getOffChainReceipts**(): `Promise`\<`BigNumber`[]\>

Defined in: [api/entities/Account/index.ts:722](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L722)

Returns all off chain receipts used by this Account

###### Returns

`Promise`\<`BigNumber`[]\>

##### getPendingProposals()

> **getPendingProposals**(): `Promise`\<[`MultiSigProposal`](../wiki/api.entities.MultiSigProposal#multisigproposal)[]\>

Defined in: [api/entities/Account/index.ts:706](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L706)

Returns pending MultiSig proposals for this Account

###### Returns

`Promise`\<[`MultiSigProposal`](../wiki/api.entities.MultiSigProposal#multisigproposal)[]\>

###### Note

uses the middleware

###### Throws

if the Account is not a signer on any MultiSig

##### getPermissions()

> **getPermissions**(): `Promise`\<[`Permissions`](../wiki/api.entities.types#permissions-1)\>

Defined in: [api/entities/Account/index.ts:455](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L455)

Retrieve the Permissions this Account has as a Permissioned Account for its corresponding Identity

###### Returns

`Promise`\<[`Permissions`](../wiki/api.entities.types#permissions-1)\>

###### Throws

if there is no Identity associated with the Account

##### getPolyxTransactions()

> **getPolyxTransactions**(`filters`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`HistoricPolyxTransaction`](../wiki/api.entities.Account.types#historicpolyxtransaction)\>\>

Defined in: [api/entities/Account/index.ts:687](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L687)

Returns POLYX transactions associated with this account

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `filters` | [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions) & `object` |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`HistoricPolyxTransaction`](../wiki/api.entities.Account.types#historicpolyxtransaction)\>\>

###### Note

uses the middleware

##### getTransactionHistory()

> **getTransactionHistory**(`filters?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`ExtrinsicData`](../wiki/api.client.types#extrinsicdata)\>\>

Defined in: [api/entities/Account/index.ts:318](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L318)

Retrieve a list of transactions signed by this Account. Can be filtered using parameters

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `filters` | [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions) & `object` |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`ExtrinsicData`](../wiki/api.client.types#extrinsicdata)\>\>

###### Note

if both `blockNumber` and `blockHash` are passed, only `blockNumber` is taken into account.
Also, for ordering by block_id, one should pass `ExtrinsicsOrderBy.BlockIdAsc` or `ExtrinsicsOrderBy.BlockIdDesc`
in order of their choice (since block ID is a string field in middleware v2)

###### Note

uses the middleware v2

###### Throws

`NotSupported` if this Account is Ethereum-derived: the indexer records a
  `revive.ethTransact` extrinsic with `address: null`, so it cannot attribute any history to
  the Ethereum-derived Account. Returning an empty result set would be indistinguishable from
  "no history" and read as a bug in the caller's code

##### getTypeInfo()

> **getTypeInfo**(): `Promise`\<[`AccountTypeInfo`](../wiki/api.entities.Account.types#accounttypeinfo)\>

Defined in: [api/entities/Account/index.ts:626](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L626)

Retrieve the type of Account, and its relation to an Identity, if applicable

###### Returns

`Promise`\<[`AccountTypeInfo`](../wiki/api.entities.Account.types#accounttypeinfo)\>

##### isEqual()

> **isEqual**(`entity`): `boolean`

Defined in: [api/entities/Entity.ts:61](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Entity.ts#L61)

Determine whether this Entity is the same as another one

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `entity` | [`Entity`](../wiki/api.entities.Entity#abstract-entity)\<`unknown`, `unknown`\> |

###### Returns

`boolean`

###### Inherited from

[`Entity`](../wiki/api.entities.Entity#abstract-entity).[`isEqual`](../wiki/api.entities.Entity#isequal)

##### isFrozen()

> **isFrozen**(): `Promise`\<`boolean`\>

Defined in: [api/entities/Account/index.ts:434](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L434)

Check whether this Account is frozen. If frozen, it cannot perform any Identity related action until the primary Account of the Identity unfreezes all secondary Accounts

###### Returns

`Promise`\<`boolean`\>

###### Note

returns false if the Account isn't associated to any Identity

##### toHuman()

> **toHuman**(): `string`

Defined in: [api/entities/Account/index.ts:598](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/index.ts#L598)

Return the Account's address

###### Returns

`string`

###### Overrides

[`Entity`](../wiki/api.entities.Entity#abstract-entity).[`toHuman`](../wiki/api.entities.Entity#tohuman)

##### generateUuid()

> `static` **generateUuid**\<`Identifiers`\>(`identifiers`): `string`

Defined in: [api/entities/Entity.ts:14](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Entity.ts#L14)

Generate the Entity's UUID from its identifying properties

###### Type Parameters

| Type Parameter |
| ------ |
| `Identifiers` |

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `identifiers` | `Identifiers` | - |

###### Returns

`string`

###### Inherited from

[`Entity`](../wiki/api.entities.Entity#abstract-entity).[`generateUuid`](../wiki/api.entities.Entity#generateuuid)

##### unserialize()

> `static` **unserialize**\<`Identifiers`\>(`serialized`): `Identifiers`

Defined in: [api/entities/Entity.ts:23](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Entity.ts#L23)

Unserialize a UUID into its Unique Identifiers

###### Type Parameters

| Type Parameter |
| ------ |
| `Identifiers` |

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `serialized` | `string` | UUID to unserialize |

###### Returns

`Identifiers`

###### Inherited from

[`Entity`](../wiki/api.entities.Entity#abstract-entity).[`unserialize`](../wiki/api.entities.Entity#unserialize)
