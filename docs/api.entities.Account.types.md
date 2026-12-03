[@polymeshassociation/polymesh-sdk](../wiki/README) / api/entities/Account/types

# api/entities/Account/types

## Enumerations

### AccountIdentityRelation

Defined in: [api/entities/Account/types.ts:86](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L86)

Represents the how an Account is associated to an Identity

#### Enumeration Members

##### MultiSigSigner

> **MultiSigSigner**: `"MultiSigSigner"`

Defined in: [api/entities/Account/types.ts:102](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L102)

The Account is one of many signers for a MultiSig

##### Primary

> **Primary**: `"Primary"`

Defined in: [api/entities/Account/types.ts:94](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L94)

The Account is the Identity's primary key (i.e. it has full permission)

##### Secondary

> **Secondary**: `"Secondary"`

Defined in: [api/entities/Account/types.ts:98](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L98)

The Account is a Secondary account. There are associated permissions that may limit what transactions it may authorize for the Identity

##### Unassigned

> **Unassigned**: `"Unassigned"`

Defined in: [api/entities/Account/types.ts:90](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L90)

The Account is not associated to any Identity

***

### AccountKeyType

Defined in: [api/entities/Account/types.ts:62](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L62)

Distinguishes MultiSig and Smart Contract accounts

#### Enumeration Members

##### Ethereum

> **Ethereum**: `"Ethereum"`

Defined in: [api/entities/Account/types.ts:80](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L80)

Account is controlled by an Ethereum key (the last 12 bytes of its decoded `AccountId32`
  are `0xEE`). If the Account is also a MultiSig signer, `MultiSig` takes priority, since
  that is the flag that changes control flow (`run` vs `runAsProposal`)

##### MultiSig

> **MultiSig**: `"MultiSig"`

Defined in: [api/entities/Account/types.ts:70](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L70)

Account is a MultiSig. (i.e. multiple signatures are required to authorize transactions)

##### Normal

> **Normal**: `""`

Defined in: [api/entities/Account/types.ts:66](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L66)

Account is a standard type (e.g. corresponds to the public key of a sr25519 pair)

##### SmartContract

> **SmartContract**: `"SmartContract"`

Defined in: [api/entities/Account/types.ts:74](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L74)

Account represents a smart contract

***

### EvmAddressType

Defined in: [api/entities/Account/types.ts:108](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L108)

How an Account's Ethereum (H160) address relates to the Account itself

#### Enumeration Members

##### Derived

> **Derived**: `"Derived"`

Defined in: [api/entities/Account/types.ts:120](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L120)

The Account is a native Polymesh Account, so its Ethereum address is derived by hashing:
  `keccak256(<32-byte AccountId32>)[12..]`. Hashing is one way, so the chain can only resolve
  this address back to the Account once the Account has called `revive.mapAccount`

##### Native

> **Native**: `"Native"`

Defined in: [api/entities/Account/types.ts:114](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L114)

The Account is padded from a native Ethereum key (`<h160> ++ [0xEE; 12]`), so its Ethereum
  address is that key. The chain can always resolve this address back to the Account, and
  `revive.mapAccount` neither applies nor is needed

## Interfaces

### AccountBalance

Defined in: [api/entities/Account/types.ts:25](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L25)

POLYX balance of an Account

#### Properties

##### free

> **free**: `BigNumber`

Defined in: [api/entities/Account/types.ts:34](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L34)

balance that is guaranteed to be spendable on transfers and transaction fees. Calculated according
  to the chain's rules as `chain free - max(frozen - reserved, existential deposit)`

###### Note

this differs from the chain's raw `free` value, which still includes frozen funds. The
  existential deposit (0.000001 POLYX) is always treated as unspendable, so this value is a
  lower bound on what the Account can spend without risk of the transaction failing

##### frozen

> **frozen**: `BigNumber`

Defined in: [api/entities/Account/types.ts:56](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L56)

minimum balance (out of `total`) that must remain in the Account due to freezes/locks.
  Frozen funds may overlap with `reserved` funds. Corresponds to the chain's raw `frozen` value

##### locked

> **locked**: `BigNumber`

Defined in: [api/entities/Account/types.ts:40](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L40)

balance that is unavailable for spending. Made up of funds on hold (`reserved`, e.g. bonded for
  staking), frozen funds not covered by holds (`frozen`) and the existential
  deposit. Always equal to `total - free`

##### reserved

> **reserved**: `BigNumber`

Defined in: [api/entities/Account/types.ts:51](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L51)

balance placed on hold by the protocol, e.g. POLYX bonded for staking. Held funds are not part
  of the chain's `free` balance and cannot be spent until released (e.g. unbonded and withdrawn).
  Corresponds to the chain's raw `reserved` value

##### total

> **total**: `BigNumber`

Defined in: [api/entities/Account/types.ts:45](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L45)

total balance owned by the Account, including unavailable funds. Equal to the chain's
  `free + reserved`, and to `free + locked` as returned here

***

### AccountTypeInfo

Defined in: [api/entities/Account/types.ts:163](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L163)

The type of account, and its relation to an Identity

#### Properties

##### keyType

> **keyType**: [`AccountKeyType`](../wiki/#accountkeytype)

Defined in: [api/entities/Account/types.ts:167](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L167)

The type of Account

##### relation

> **relation**: [`AccountIdentityRelation`](../wiki/#accountidentityrelation)

Defined in: [api/entities/Account/types.ts:171](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L171)

How or if the account is associated to an Identity

***

### ActiveEraInfo

Defined in: [api/entities/Account/types.ts:229](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L229)

#### Properties

##### index

> **index**: `BigNumber`

Defined in: [api/entities/Account/types.ts:239](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L239)

The era number

###### Note

an era is roughly 1 day on most chains (dev chains may have shorter eras)

##### start

> **start**: `BigNumber`

Defined in: [api/entities/Account/types.ts:233](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L233)

The moment this era became active, as milliseconds since the Unix epoch

***

### Balance

Defined in: [api/entities/Account/types.ts:7](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L7)

#### Extended by

- [`PortfolioBalance`](../wiki/api.entities.Portfolio.types#portfoliobalance)

#### Properties

##### free

> **free**: `BigNumber`

Defined in: [api/entities/Account/types.ts:11](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L11)

balance available for transferring

##### locked

> **locked**: `BigNumber`

Defined in: [api/entities/Account/types.ts:15](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L15)

unavailable balance, locked for some purpose (e.g. pending settlement instructions)

##### total

> **total**: `BigNumber`

Defined in: [api/entities/Account/types.ts:19](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L19)

free + locked

***

### EvmAddressDetails

Defined in: [api/entities/Account/types.ts:127](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L127)

The Ethereum address the chain associates with an Account, and whether the chain can resolve it
  back to that Account

#### Properties

##### address

> **address**: `string`

Defined in: [api/entities/Account/types.ts:131](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L131)

The checksummed (EIP-55) `0x`-prefixed Ethereum address

##### fallbackAccount

> **fallbackAccount**: [`Account`](../wiki/api.entities.Account#account) \| `null`

Defined in: [api/entities/Account/types.ts:157](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L157)

The Account credited when the chain cannot resolve `address` back to this Account, i.e. the
  Account `ss58(<address> ++ [0xEE; 12])`. `null` only for [EvmAddressType.Native](../wiki/#native),
  where this Account *is* the one the Ethereum key controls, so there is no separate fallback

###### Note

always populated for [EvmAddressType.Derived](../wiki/#derived), including once `isMapped` is
  `true`. Mapping does not move funds that arrived before it, so this remains the place to
  look for anything sent to `address` while it was still unmapped

###### Note

the chain's `revive.dispatchAsFallbackAccount` can dispatch on this Account's behalf,
  which is how funds sent to an unmapped address are recovered

##### isMapped

> **isMapped**: `boolean`

Defined in: [api/entities/Account/types.ts:144](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L144)

Whether the chain can resolve `address` back to this Account. Always `true` for
  [EvmAddressType.Native](../wiki/#native); for [EvmAddressType.Derived](../wiki/#derived) it reflects whether the
  Account has called `revive.mapAccount`

###### Note

while this is `false`, anything sent to `address` is credited to `fallbackAccount`
  instead of to this Account

##### type

> **type**: [`EvmAddressType`](../wiki/#evmaddresstype)

Defined in: [api/entities/Account/types.ts:135](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L135)

Whether `address` is the Account's own Ethereum key or is derived from it by hashing

***

### HistoricPolyxTransaction

Defined in: [api/entities/Account/types.ts:174](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L174)

#### Extends

- [`EventIdentifier`](../wiki/api.client.types#eventidentifier)

#### Properties

##### amount

> **amount**: `BigNumber`

Defined in: [api/entities/Account/types.ts:196](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L196)

##### blockDate

> **blockDate**: `Date`

Defined in: [api/client/types.ts:212](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L212)

###### Inherited from

[`EventIdentifier`](../wiki/api.client.types#eventidentifier).[`blockDate`](../wiki/api.client.types#blockdate)

##### blockHash

> **blockHash**: `string`

Defined in: [api/client/types.ts:211](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L211)

###### Inherited from

[`EventIdentifier`](../wiki/api.client.types#eventidentifier).[`blockHash`](../wiki/api.client.types#blockhash)

##### blockNumber

> **blockNumber**: `BigNumber`

Defined in: [api/client/types.ts:210](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L210)

###### Inherited from

[`EventIdentifier`](../wiki/api.client.types#eventidentifier).[`blockNumber`](../wiki/api.client.types#blocknumber)

##### callId

> **callId**: [`CallIdEnum`](../wiki/types#callidenum) \| `undefined`

Defined in: [api/entities/Account/types.ts:204](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L204)

##### eventId

> **eventId**: [`EventIdEnum`](../wiki/types#eventidenum)

Defined in: [api/entities/Account/types.ts:206](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L206)

##### eventIndex

> **eventIndex**: `BigNumber`

Defined in: [api/client/types.ts:213](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L213)

###### Inherited from

[`EventIdentifier`](../wiki/api.client.types#eventidentifier).[`eventIndex`](../wiki/api.client.types#eventindex)

##### extrinsicIdx

> **extrinsicIdx**: `BigNumber` \| `undefined`

Defined in: [api/entities/Account/types.ts:202](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L202)

##### fromAccount

> **fromAccount**: [`Account`](../wiki/api.entities.Account#account) \| `undefined`

Defined in: [api/entities/Account/types.ts:184](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L184)

Account from which the POLYX transaction has been initiated/deducted in case of a transfer.

###### Note

this can be null in cases where some balance are endowed/transferred from treasury

##### fromIdentity

> **fromIdentity**: [`Identity`](../wiki/api.entities.Identity#identity) \| `undefined`

Defined in: [api/entities/Account/types.ts:179](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L179)

Identity from which the POLYX transaction has been initiated/deducted in case of a transfer.

###### Note

this can be null in cases where some balance are endowed/transferred from treasury

##### memo

> **memo**: `string` \| `undefined`

Defined in: [api/entities/Account/types.ts:201](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L201)

identifier string to help differentiate transfers

##### moduleId

> **moduleId**: [`ModuleIdEnum`](../wiki/types#moduleidenum)

Defined in: [api/entities/Account/types.ts:205](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L205)

##### toAccount

> **toAccount**: [`Account`](../wiki/api.entities.Account#account) \| `undefined`

Defined in: [api/entities/Account/types.ts:194](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L194)

Account in which the POLYX amount was deposited.

###### Note

this can be null in case when account balance was burned

##### toIdentity

> **toIdentity**: [`Identity`](../wiki/api.entities.Identity#identity) \| `undefined`

Defined in: [api/entities/Account/types.ts:189](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L189)

Identity in which the POLYX amount was deposited.

###### Note

this can be null in case when account balance was burned

##### type

> **type**: [`BalanceTypeEnum`](../wiki/types#balancetypeenum)

Defined in: [api/entities/Account/types.ts:197](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L197)

***

### StakingCommission

Defined in: [api/entities/Account/types.ts:263](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L263)

#### Properties

##### account

> **account**: [`Account`](../wiki/api.entities.Account#account)

Defined in: [api/entities/Account/types.ts:267](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L267)

The account of the validator

##### blocked

> **blocked**: `boolean`

Defined in: [api/entities/Account/types.ts:277](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L277)

`true` if the validator has been blocked

##### commission

> **commission**: `BigNumber`

Defined in: [api/entities/Account/types.ts:272](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L272)

The commission as a percentage (0-100)

***

### StakingLedger

Defined in: [api/entities/Account/types.ts:247](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L247)

#### Properties

##### active

> **active**: `BigNumber`

Defined in: [api/entities/Account/types.ts:250](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L250)

##### claimedRewards

> **claimedRewards**: `BigNumber`[]

Defined in: [api/entities/Account/types.ts:252](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L252)

##### stash

> **stash**: [`Account`](../wiki/api.entities.Account#account)

Defined in: [api/entities/Account/types.ts:248](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L248)

##### total

> **total**: `BigNumber`

Defined in: [api/entities/Account/types.ts:249](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L249)

##### unlocking

> **unlocking**: [`StakingUnlockingEntry`](../wiki/#stakingunlockingentry)[]

Defined in: [api/entities/Account/types.ts:251](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L251)

***

### StakingNomination

Defined in: [api/entities/Account/types.ts:209](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L209)

#### Properties

##### submittedInEra

> **submittedInEra**: `BigNumber`

Defined in: [api/entities/Account/types.ts:219](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L219)

The era in which the nomination was submitted

###### Note

nominations only effect future eras (1 era is approximately 1 day)

##### suppressed

> **suppressed**: `boolean`

Defined in: [api/entities/Account/types.ts:226](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L226)

Nominations maybe suppressed if they fail to meet the minimum bond or validators are over subscribed

###### Note

nominations are rarely suppressed on Polymesh

##### targets

> **targets**: [`Account`](../wiki/api.entities.Account#account)[]

Defined in: [api/entities/Account/types.ts:213](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L213)

The nominated validators

***

### StakingPayee

Defined in: [api/entities/Account/types.ts:255](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L255)

#### Properties

##### account

> **account**: [`Account`](../wiki/api.entities.Account#account)

Defined in: [api/entities/Account/types.ts:256](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L256)

##### autoStaked

> **autoStaked**: `boolean`

Defined in: [api/entities/Account/types.ts:260](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L260)

If true then rewards will be auto staked

***

### StakingUnlockingEntry

Defined in: [api/entities/Account/types.ts:242](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L242)

#### Properties

##### era

> **era**: `BigNumber`

Defined in: [api/entities/Account/types.ts:244](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L244)

##### value

> **value**: `BigNumber`

Defined in: [api/entities/Account/types.ts:243](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Account/types.ts#L243)
