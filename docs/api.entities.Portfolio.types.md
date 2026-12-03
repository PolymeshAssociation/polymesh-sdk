[@polymeshassociation/polymesh-sdk](../wiki/README) / api/entities/Portfolio/types

# api/entities/Portfolio/types

## Interfaces

### HistoricSettlement

Defined in: [api/entities/Portfolio/types.ts:49](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L49)

#### Properties

##### accounts

> **accounts**: [`Account`](../wiki/api.entities.Account#account)[]

Defined in: [api/entities/Portfolio/types.ts:56](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L56)

Array of Accounts that participated by affirming the settlement

##### blockHash

> **blockHash**: `string`

Defined in: [api/entities/Portfolio/types.ts:51](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L51)

##### blockNumber

> **blockNumber**: `BigNumber`

Defined in: [api/entities/Portfolio/types.ts:50](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L50)

##### instruction?

> `optional` **instruction?**: [`Instruction`](../wiki/api.entities.Instruction#instruction)

Defined in: [api/entities/Portfolio/types.ts:61](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L61)

This value is null when depicting portfolio movements

##### legs

> **legs**: [`SettlementLeg`](../wiki/#settlementleg)[]

Defined in: [api/entities/Portfolio/types.ts:57](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L57)

##### status

> **status**: [`InstructionStatusEnum`](../wiki/api.client.types#instructionstatusenum)

Defined in: [api/entities/Portfolio/types.ts:52](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L52)

***

### PortfolioBalance

Defined in: [api/entities/Portfolio/types.ts:17](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L17)

A holder's balance of a fungible Asset

#### Note

`free` is what the holder can send, i.e. `total - locked - frozen` (never below zero).
  Transfers by the holder can move neither locked nor frozen tokens, but a controller transfer
  ignores frozen tokens, so it can move `free + frozen`

#### Note

a holder can also be frozen outright, which stops it sending anything whatever `free`
  reports. Read that with
  [asset.assetHolders.getFreezeStatus](../wiki/api.entities.Asset.Fungible.AssetHolders#getfreezestatus)

#### Extends

- [`Balance`](../wiki/api.entities.Account.types#balance)

#### Properties

##### asset

> **asset**: [`FungibleAsset`](../wiki/api.entities.Asset.Fungible#fungibleasset)

Defined in: [api/entities/Portfolio/types.ts:18](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L18)

##### free

> **free**: `BigNumber`

Defined in: [api/entities/Account/types.ts:11](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L11)

balance available for transferring

###### Inherited from

[`Balance`](../wiki/api.entities.Account.types#balance).[`free`](../wiki/api.entities.Account.types#free-1)

##### frozen

> **frozen**: `BigNumber`

Defined in: [api/entities/Portfolio/types.ts:26](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L26)

tokens an Asset agent has frozen, which the holder cannot send. Always zero before
  Polymesh 8.1.1

###### Note

the frozen amount can be set above the holder's balance, in which case `free` is zero
  and `frozen` may exceed `total`

##### locked

> **locked**: `BigNumber`

Defined in: [api/entities/Account/types.ts:15](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L15)

unavailable balance, locked for some purpose (e.g. pending settlement instructions)

###### Inherited from

[`Balance`](../wiki/api.entities.Account.types#balance).[`locked`](../wiki/api.entities.Account.types#locked-1)

##### total

> **total**: `BigNumber`

Defined in: [api/entities/Account/types.ts:19](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L19)

free + locked

###### Inherited from

[`Balance`](../wiki/api.entities.Account.types#balance).[`total`](../wiki/api.entities.Account.types#total-1)

***

### PortfolioCollection

Defined in: [api/entities/Portfolio/types.ts:29](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L29)

#### Properties

##### collection

> **collection**: [`NftCollection`](../wiki/api.entities.Asset.NonFungible.NftCollection#nftcollection)

Defined in: [api/entities/Portfolio/types.ts:30](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L30)

##### free

> **free**: [`Nft`](../wiki/api.entities.Asset.NonFungible.Nft#nft)[]

Defined in: [api/entities/Portfolio/types.ts:34](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L34)

NFTs available for transferring

##### locked

> **locked**: [`Nft`](../wiki/api.entities.Asset.NonFungible.Nft#nft)[]

Defined in: [api/entities/Portfolio/types.ts:38](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L38)

NFTs that are locked, such as being involved in a pending instruction

##### total

> **total**: `BigNumber`

Defined in: [api/entities/Portfolio/types.ts:42](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L42)

Total number of NFTs held for a collection

## Type Aliases

### SettlementLeg

> **SettlementLeg** = [`Leg`](../wiki/api.entities.Instruction.types#leg) & `object`

Defined in: [api/entities/Portfolio/types.ts:45](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Portfolio/types.ts#L45)

#### Type Declaration

##### direction

> **direction**: [`SettlementDirectionEnum`](../wiki/types#settlementdirectionenum)
