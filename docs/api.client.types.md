[@polymeshassociation/polymesh-sdk](../wiki/README) / api/client/types

# api/client/types

## Enumerations

### ElectionPhase

Defined in: [api/client/types.ts:390](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L390)

The phase of the validator election

#### Enumeration Members

##### Emergency

> **Emergency**: `"Emergency"`

Defined in: [api/client/types.ts:406](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L406)

The election failed and is being resolved by governance

##### Off

> **Off**: `"Off"`

Defined in: [api/client/types.ts:394](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L394)

No election is in progress

##### Signed

> **Signed**: `"Signed"`

Defined in: [api/client/types.ts:398](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L398)

Signed solutions are being accepted

##### Unsigned

> **Unsigned**: `"Unsigned"`

Defined in: [api/client/types.ts:402](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L402)

Unsigned solutions are being accepted

***

### ErrorCode

Defined in: [api/client/types.ts:70](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L70)

Specifies possible types of errors in the SDK

#### Enumeration Members

##### DataUnavailable

> **DataUnavailable**: `"DataUnavailable"`

Defined in: [api/client/types.ts:112](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L112)

the data that is being fetched does not exist on-chain, or relies on non-existent data. There are
  some cases where the data did exist at some point, but has been deleted to save storage space

##### EntityInUse

> **EntityInUse**: `"EntityInUse"`

Defined in: [api/client/types.ts:134](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L134)

this type of error is thrown when attempting to delete/modify an entity which has other entities depending on it. For example, deleting
  a Portfolio that still holds assets, or removing a Checkpoint Schedule that is being referenced by a Corporate Action

##### FatalError

> **FatalError**: `"FatalError"`

Defined in: [api/client/types.ts:94](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L94)

error that should cause termination of the calling application

##### General

> **General**: `"General"`

Defined in: [api/client/types.ts:147](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L147)

general purpose errors that don't fit well into the other categories

##### InsufficientBalance

> **InsufficientBalance**: `"InsufficientBalance"`

Defined in: [api/client/types.ts:138](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L138)

one or more parties involved in the transaction do not have enough balance to perform it

##### LimitExceeded

> **LimitExceeded**: `"LimitExceeded"`

Defined in: [api/client/types.ts:122](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L122)

the data that is being written to the chain would result in some limit being exceeded. For example, adding a transfer
  restriction when the maximum possible amount has already been added

##### MiddlewareError

> **MiddlewareError**: `"MiddlewareError"`

Defined in: [api/client/types.ts:107](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L107)

errors encountered when interacting with the historic data middleware (GQL server)

##### NoDataChange

> **NoDataChange**: `"NoDataChange"`

Defined in: [api/client/types.ts:117](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L117)

the data that is being written to the chain is the same data that is already in place. This would result
  in a redundant/useless transaction being executed

##### NotAuthorized

> **NotAuthorized**: `"NotAuthorized"`

Defined in: [api/client/types.ts:103](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L103)

user does not have the required roles/permissions to perform an operation

##### NotSupported

> **NotSupported**: `"NotSupported"`

Defined in: [api/client/types.ts:151](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L151)

method not supported

##### TransactionAborted

> **TransactionAborted**: `"TransactionAborted"`

Defined in: [api/client/types.ts:74](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L74)

transaction removed from the tx pool

##### TransactionRejectedByUser

> **TransactionRejectedByUser**: `"TransactionRejectedByUser"`

Defined in: [api/client/types.ts:78](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L78)

user rejected the transaction in their wallet

##### TransactionReverted

> **TransactionReverted**: `"TransactionReverted"`

Defined in: [api/client/types.ts:84](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L84)

transaction failed due to an on-chain error. This is a business logic error,
  and it should be caught by the SDK before being sent to the chain.
  Please report it to the Polymesh team

##### TransactionTimeout

> **TransactionTimeout**: `"TransactionTimeout"`

Defined in: [api/client/types.ts:90](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L90)

the SDK stopped waiting for the transaction before it reached a conclusion. This is **not**
  a failure: the transaction may well have been broadcast, and may still be included in a
  block. Nothing about it was cancelled — only the waiting stopped

##### UnexpectedError

> **UnexpectedError**: `"UnexpectedError"`

Defined in: [api/client/types.ts:143](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L143)

errors that are the result of something unforeseen.
  These should generally be reported to the Polymesh team

##### UnmetPrerequisite

> **UnmetPrerequisite**: `"UnmetPrerequisite"`

Defined in: [api/client/types.ts:129](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L129)

one or more base prerequisites for a transaction to be successful haven't been met. For example, reserving a ticker requires
  said ticker to not be already reserved. Attempting to reserve a ticker without that prerequisite being met would result in this
  type of error. Attempting to create an entity that already exists would also fall into this category,
  if the entity in question is supposed to be unique

##### ValidationError

> **ValidationError**: `"ValidationError"`

Defined in: [api/client/types.ts:99](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L99)

user input error. This means that one or more inputs passed by the user
  do not conform to expected value ranges or types

***

### InstructionStatusEnum

Defined in: [middleware/types.ts:5282](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/middleware/types.ts#L5282)

#### Enumeration Members

##### Created

> **Created**: `"Created"`

Defined in: [middleware/types.ts:5283](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/middleware/types.ts#L5283)

##### Executed

> **Executed**: `"Executed"`

Defined in: [middleware/types.ts:5284](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/middleware/types.ts#L5284)

##### Failed

> **Failed**: `"Failed"`

Defined in: [middleware/types.ts:5285](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/middleware/types.ts#L5285)

##### Locked

> **Locked**: `"Locked"`

Defined in: [middleware/types.ts:5286](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/middleware/types.ts#L5286)

##### Rejected

> **Rejected**: `"Rejected"`

Defined in: [middleware/types.ts:5287](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/middleware/types.ts#L5287)

## Interfaces

### AccountExposure

Defined in: [api/client/types.ts:499](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L499)

#### Properties

##### validator

> **validator**: [`Account`](../wiki/api.entities.Account#account)

Defined in: [api/client/types.ts:503](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L503)

The validator the stake was assigned to

##### value

> **value**: `BigNumber`

Defined in: [api/client/types.ts:508](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L508)

The POLYX of this Account's stake that backed the validator in the era

***

### ElectionSchedule

Defined in: [api/client/types.ts:417](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L417)

When the next validator election opens and closes

#### Note

the election closes at the session rotation one session before the era ends, not at the
  era boundary, so it can be far closer than the era's own countdown suggests. The blocks are
  **projections** — the chain schedules the election in slots, and a slot that produces no block
  moves the block it lands on

#### Properties

##### closesAt

> **closesAt**: `BigNumber`

Defined in: [api/client/types.ts:429](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L429)

The block the election is expected to close on, which is when the next era's validator set is
  decided

##### closesIn

> **closesIn**: `BigNumber`

Defined in: [api/client/types.ts:441](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L441)

Projected milliseconds until the election closes

##### opensAt

> **opensAt**: `BigNumber`

Defined in: [api/client/types.ts:423](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L423)

The block the election is expected to open on

###### Note

in the past once the election is open

##### opensIn

> **opensIn**: `BigNumber`

Defined in: [api/client/types.ts:436](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L436)

Projected milliseconds until the election opens

###### Note

`0` once it has opened

***

### EraExposure

Defined in: [api/client/types.ts:459](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L459)

#### Properties

##### nominatorCount

> **nominatorCount**: `BigNumber`

Defined in: [api/client/types.ts:473](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L473)

How many Accounts nominated the validator in this era

##### own

> **own**: `BigNumber`

Defined in: [api/client/types.ts:468](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L468)

The POLYX the validator bonded itself

##### pageCount

> **pageCount**: `BigNumber`

Defined in: [api/client/types.ts:481](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L481)

How many pages the nominators are split across

###### Note

nominators are paged so a payout fits in a block. Use
  [getEraNominators](../wiki/api.client.Staking#geteranominators) to read one page

##### total

> **total**: `BigNumber`

Defined in: [api/client/types.ts:463](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L463)

The total POLYX backing the validator, its own stake included

***

### EraNominators

Defined in: [api/client/types.ts:484](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L484)

#### Properties

##### nominators

> **nominators**: `object`[]

Defined in: [api/client/types.ts:493](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L493)

The nominators on this page and what each of them staked

###### account

> **account**: [`Account`](../wiki/api.entities.Account#account)

###### value

> **value**: `BigNumber`

##### pageTotal

> **pageTotal**: `BigNumber`

Defined in: [api/client/types.ts:488](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L488)

The total POLYX nominated on this page

***

### EraProgress

Defined in: [api/client/types.ts:558](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L558)

A live view of where the chain is in the staking cycle

#### Note

an era is divided into sessions (BABE calls them epochs), and both advance every block.
  Subscribe with [eraProgress](../wiki/api.client.Staking#eraprogress) to drive a progress
  bar without polling

#### Properties

##### era

> **era**: `object`

Defined in: [api/client/types.ts:559](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L559)

###### index

> **index**: `BigNumber`

The active era — the one whose validator set is in force and whose rewards are being
  processed

###### planned

> **planned**: `BigNumber`

The latest era the chain has *planned*

###### Note

runs ahead of `index` between an election and the session rotation that brings the
  newly elected set into force, and equals it the rest of the time

###### progress

> **progress**: [`PeriodProgress`](../wiki/#periodprogress)

How far through the active era the chain is

###### start

> **start**: `Date` \| `null`

When the active era began

###### Note

`null` in the brief window between the chain creating the era at session rotation and
  recording its start on the following block. Progress is unaffected — it is counted in
  slots, which are always available

##### session

> **session**: `object`

Defined in: [api/client/types.ts:589](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L589)

###### index

> **index**: `BigNumber`

The absolute session index, counting from genesis

###### inEra

> **inEra**: `BigNumber`

Which session of the active era this is, counting from 1

###### perEra

> **perEra**: `BigNumber`

How many sessions there are in an era

###### progress

> **progress**: [`PeriodProgress`](../wiki/#periodprogress)

How far through the current session the chain is

***

### EraRewardPoints

Defined in: [api/client/types.ts:444](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L444)

#### Properties

##### individual

> **individual**: `object`[]

Defined in: [api/client/types.ts:453](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L453)

The points awarded to each validator that authored at least one block in the era

###### account

> **account**: [`Account`](../wiki/api.entities.Account#account)

###### points

> **points**: `BigNumber`

##### total

> **total**: `BigNumber`

Defined in: [api/client/types.ts:448](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L448)

The total points awarded across all validators in the era

***

### EventIdentifier

Defined in: [api/client/types.ts:209](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L209)

#### Extended by

- [`HistoricPolyxTransaction`](../wiki/api.entities.Account.types#historicpolyxtransaction)
- [`BaseHistoricAssetTransaction`](../wiki/api.entities.Asset.types#basehistoricassettransaction)

#### Properties

##### blockDate

> **blockDate**: `Date`

Defined in: [api/client/types.ts:212](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L212)

##### blockHash

> **blockHash**: `string`

Defined in: [api/client/types.ts:211](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L211)

##### blockNumber

> **blockNumber**: `BigNumber`

Defined in: [api/client/types.ts:210](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L210)

##### eventIndex

> **eventIndex**: `BigNumber`

Defined in: [api/client/types.ts:213](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L213)

***

### ExtrinsicData

Defined in: [api/client/types.ts:17](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L17)

#### Extended by

- [`ExtrinsicDataWithFees`](../wiki/#extrinsicdatawithfees)

#### Properties

##### address

> **address**: `string` \| `null`

Defined in: [api/client/types.ts:25](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L25)

public key of the signer. Unsigned transactions have no signer, in which case this value is null (example: an enacted governance proposal)

##### blockDate

> **blockDate**: `Date`

Defined in: [api/client/types.ts:20](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L20)

##### blockHash

> **blockHash**: `string`

Defined in: [api/client/types.ts:18](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L18)

##### blockNumber

> **blockNumber**: `BigNumber`

Defined in: [api/client/types.ts:19](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L19)

##### extrinsicHash

> **extrinsicHash**: `string`

Defined in: [api/client/types.ts:34](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L34)

##### extrinsicIdx

> **extrinsicIdx**: `BigNumber`

Defined in: [api/client/types.ts:21](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L21)

##### nonce

> **nonce**: `BigNumber` \| `null`

Defined in: [api/client/types.ts:29](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L29)

nonce of the transaction. Null for unsigned transactions where address is null

##### params

> **params**: `Record`\<`string`, `unknown`\>[]

Defined in: [api/client/types.ts:31](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L31)

##### specVersionId

> **specVersionId**: `BigNumber`

Defined in: [api/client/types.ts:33](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L33)

##### success

> **success**: `boolean`

Defined in: [api/client/types.ts:32](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L32)

##### txTag

> **txTag**: `TxTag`

Defined in: [api/client/types.ts:30](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L30)

***

### ExtrinsicDataWithFees

Defined in: [api/client/types.ts:37](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L37)

#### Extends

- [`ExtrinsicData`](../wiki/#extrinsicdata)

#### Properties

##### address

> **address**: `string` \| `null`

Defined in: [api/client/types.ts:25](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L25)

public key of the signer. Unsigned transactions have no signer, in which case this value is null (example: an enacted governance proposal)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`address`](../wiki/#address)

##### blockDate

> **blockDate**: `Date`

Defined in: [api/client/types.ts:20](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L20)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`blockDate`](../wiki/#blockdate-1)

##### blockHash

> **blockHash**: `string`

Defined in: [api/client/types.ts:18](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L18)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`blockHash`](../wiki/#blockhash-1)

##### blockNumber

> **blockNumber**: `BigNumber`

Defined in: [api/client/types.ts:19](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L19)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`blockNumber`](../wiki/#blocknumber-1)

##### extrinsicHash

> **extrinsicHash**: `string`

Defined in: [api/client/types.ts:34](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L34)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`extrinsicHash`](../wiki/#extrinsichash)

##### extrinsicIdx

> **extrinsicIdx**: `BigNumber`

Defined in: [api/client/types.ts:21](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L21)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`extrinsicIdx`](../wiki/#extrinsicidx)

##### fee

> **fee**: [`Fees`](../wiki/#fees)

Defined in: [api/client/types.ts:38](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L38)

##### nonce

> **nonce**: `BigNumber` \| `null`

Defined in: [api/client/types.ts:29](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L29)

nonce of the transaction. Null for unsigned transactions where address is null

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`nonce`](../wiki/#nonce)

##### params

> **params**: `Record`\<`string`, `unknown`\>[]

Defined in: [api/client/types.ts:31](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L31)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`params`](../wiki/#params)

##### specVersionId

> **specVersionId**: `BigNumber`

Defined in: [api/client/types.ts:33](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L33)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`specVersionId`](../wiki/#specversionid)

##### success

> **success**: `boolean`

Defined in: [api/client/types.ts:32](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L32)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`success`](../wiki/#success)

##### txTag

> **txTag**: `TxTag`

Defined in: [api/client/types.ts:30](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L30)

###### Inherited from

[`ExtrinsicData`](../wiki/#extrinsicdata).[`txTag`](../wiki/#txtag)

***

### Fees

Defined in: [api/client/types.ts:222](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L222)

#### Properties

##### gas

> **gas**: `BigNumber`

Defined in: [api/client/types.ts:230](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L230)

regular network fee

##### protocol

> **protocol**: `BigNumber`

Defined in: [api/client/types.ts:226](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L226)

bonus fee charged by certain transactions

##### total

> **total**: `BigNumber`

Defined in: [api/client/types.ts:234](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L234)

sum of the protocol and gas fees

***

### HistoricalInstructionFilters

Defined in: [api/client/types.ts:254](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L254)

Filters for instructions

#### Extends

- [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions)

#### Properties

##### asset?

> `optional` **asset?**: `string` \| [`Asset`](../wiki/api.entities.Asset.types#asset-5)

Defined in: [api/client/types.ts:262](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L262)

The asset ID to filter by

##### identity?

> `optional` **identity?**: `string` \| [`Identity`](../wiki/api.entities.Identity#identity)

Defined in: [api/client/types.ts:258](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L258)

The DID of the identity to filter by

##### mediator?

> `optional` **mediator?**: `string` \| [`Identity`](../wiki/api.entities.Identity#identity)

Defined in: [api/client/types.ts:278](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L278)

The mediator did to filter by

##### orderBy?

> `optional` **orderBy?**: `InstructionsOrderBy` \| `InstructionsOrderBy`[]

Defined in: [api/client/types.ts:286](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L286)

The ordering of the results. Defaults to oldest first

##### party?

> `optional` **party?**: `string` \| [`Identity`](../wiki/api.entities.Identity#identity)

Defined in: [api/client/types.ts:282](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L282)

The party did to filter by

##### receiver?

> `optional` **receiver?**: `string` \| [`Identity`](../wiki/api.entities.Identity#identity)

Defined in: [api/client/types.ts:274](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L274)

The receiver did to filter by

##### sender?

> `optional` **sender?**: `string` \| [`Identity`](../wiki/api.entities.Identity#identity)

Defined in: [api/client/types.ts:270](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L270)

The sender did to filter by

##### size?

> `optional` **size?**: `BigNumber`

Defined in: [api/entities/types.ts:106](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/types.ts#L106)

The number of results to return. Defaults to 25

###### Inherited from

[`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions).[`size`](../wiki/api.entities.types#size)

##### start?

> `optional` **start?**: `BigNumber`

Defined in: [api/entities/types.ts:110](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/types.ts#L110)

The number of results to skip

###### Inherited from

[`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions).[`start`](../wiki/api.entities.types#start)

##### status?

> `optional` **status?**: [`InstructionStatusEnum`](../wiki/#instructionstatusenum)

Defined in: [api/client/types.ts:266](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L266)

The status to filter by

***

### MiddlewareConfig

Defined in: [api/client/types.ts:154](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L154)

#### Properties

##### key?

> `optional` **key?**: `string`

Defined in: [api/client/types.ts:160](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L160)

API key for the middleware, sent as the `x-api-key` header. Optional: an indexer that
requires no authentication needs none, and the header is omitted rather than sent empty

##### link

> **link**: `string`

Defined in: [api/client/types.ts:155](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L155)

***

### MiddlewareMetadata

Defined in: [api/client/types.ts:46](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L46)

#### Properties

##### chain

> **chain**: `string`

Defined in: [api/client/types.ts:47](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L47)

##### genesisHash

> **genesisHash**: `string`

Defined in: [api/client/types.ts:48](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L48)

##### indexerHealthy

> **indexerHealthy**: `boolean`

Defined in: [api/client/types.ts:49](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L49)

##### lastProcessedHeight

> **lastProcessedHeight**: `BigNumber`

Defined in: [api/client/types.ts:50](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L50)

##### lastProcessedTimestamp

> **lastProcessedTimestamp**: `Date`

Defined in: [api/client/types.ts:51](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L51)

##### specName

> **specName**: `string`

Defined in: [api/client/types.ts:52](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L52)

##### sqVersion

> **sqVersion**: `string`

Defined in: [api/client/types.ts:54](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L54)

##### targetHeight

> **targetHeight**: `BigNumber`

Defined in: [api/client/types.ts:53](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L53)

***

### NetworkProperties

Defined in: [api/client/types.ts:216](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L216)

#### Properties

##### genesisHash

> **genesisHash**: `string`

Defined in: [api/client/types.ts:219](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L219)

##### name

> **name**: `string`

Defined in: [api/client/types.ts:217](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L217)

##### version

> **version**: `BigNumber`

Defined in: [api/client/types.ts:218](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L218)

***

### PeriodProgress

Defined in: [api/client/types.ts:519](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L519)

How far through a period the chain is

#### Note

`elapsed`, `total` and `progress` are **exact** — they are counted in slots, which is how
  the chain itself measures a period. `remaining` and `end` are **projections** from
  [StakingConstants.expectedBlockTime](../wiki/#expectedblocktime), so they move as block production drifts. Render a
  bar from `progress` and a countdown from `remaining`

#### Properties

##### elapsed

> **elapsed**: `BigNumber`

Defined in: [api/client/types.ts:523](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L523)

Slots elapsed so far

##### end

> **end**: `Date`

Defined in: [api/client/types.ts:548](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L548)

Projected moment the period ends

##### progress

> **progress**: `BigNumber`

Defined in: [api/client/types.ts:536](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L536)

How far through the period the chain is, from 0 to 1

###### Note

clamped to 1. A period that has run past its expected length has not ended — the chain
  rolls it over when it rolls over

##### remaining

> **remaining**: `BigNumber`

Defined in: [api/client/types.ts:543](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L543)

Projected milliseconds until the period ends

###### Note

`0` once the period has run past its expected length

##### total

> **total**: `BigNumber`

Defined in: [api/client/types.ts:528](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L528)

Slots in the whole period

***

### PolkadotConfig

Defined in: [api/client/types.ts:163](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L163)

#### Properties

##### initWasm?

> `optional` **initWasm?**: `boolean`

Defined in: [api/client/types.ts:199](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L199)

set to `false` to stop `ApiPromise` waiting on the WASM crypto backend before becoming ready

###### Note

runtimes that forbid WASM compilation (e.g. Cloudflare Workers) otherwise hang on
  connect, since `cryptoWaitReady()` resolves to `false` instead of rejecting

###### Note

this also leaves the backend uninitialized, since `cryptoWaitReady()` is what
  initializes it. Read only usage is unaffected, but `sr25519` has no JS fallback, so a
  signing manager using it must call `cryptoWaitReady()` itself (`LocalSigningManager` does)

##### metadata?

> `optional` **metadata?**: `Record`\<`string`, `` `0x${string}` ``\>

Defined in: [api/client/types.ts:182](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L182)

provide a locally saved metadata file for a modestly fast startup time (e.g. 1 second when provided, 1.5 seconds without).

###### Note

if not provided the SDK will read the needed data from chain during startup

###### Note

format is key as genesis hash and spec version and the value hex encoded chain metadata

###### Example

**creating valid metadata**

```ts
const meta = _polkadotApi.runtimeMetadata.toHex();
const genesisHash = _polkadotApi.genesisHash;
const specVersion = _polkadotApi.runtimeVersion.specVersion;

const metadata = {
 [`${genesisHash}-${specVersion}`]: meta,
};
```

##### noInitWarn?

> `optional` **noInitWarn?**: `boolean`

Defined in: [api/client/types.ts:187](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L187)

set to `true` to disable polkadot start up warnings

##### typesBundle?

> `optional` **typesBundle?**: `OverrideBundleType`

Defined in: [api/client/types.ts:206](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L206)

allows for types to be provided for multiple chain specs at once

###### Note

shouldn't be needed for most use cases

***

### ProtocolFees

Defined in: [api/client/types.ts:41](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L41)

#### Properties

##### fees

> **fees**: `BigNumber`

Defined in: [api/client/types.ts:43](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L43)

##### tag

> **tag**: `TxTag`

Defined in: [api/client/types.ts:42](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L42)

***

### StakingConstants

Defined in: [api/client/types.ts:328](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L328)

#### Properties

##### bondingDuration

> **bondingDuration**: `BigNumber`

Defined in: [api/client/types.ts:364](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L364)

The number of eras that must pass before unbonded POLYX can be withdrawn

##### eraDuration

> **eraDuration**: `BigNumber`

Defined in: [api/client/types.ts:351](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L351)

How long an era is expected to last, in milliseconds

###### Note

this is `expectedBlockTime * slotsPerSession * sessionsPerEra`. It is what an era is
  expected to take, not what any particular era took — the chain pays rewards against the
  duration an era actually ran for

##### erasPerYear

> **erasPerYear**: `BigNumber`

Defined in: [api/client/types.ts:359](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L359)

How many eras are expected in a year

###### Note

the year here is the Julian year of 365.25 days, which is what the chain's reward
  calculation uses

##### expectedBlockTime

> **expectedBlockTime**: `BigNumber`

Defined in: [api/client/types.ts:342](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L342)

The average time the chain is expected to take to produce a block, in milliseconds

##### fixedYearlyReward

> **fixedYearlyReward**: `BigNumber`

Defined in: [api/client/types.ts:378](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L378)

The amount of POLYX issued per year once total issuance reaches
  [StakingConstants.maxVariableInflationTotalIssuance](../wiki/#maxvariableinflationtotalissuance)

##### historyDepth

> **historyDepth**: `BigNumber`

Defined in: [api/client/types.ts:372](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L372)

How many past eras the chain keeps data for

###### Note

the per-era reads return `null` for anything older than this many eras before the active
  one, because the chain has pruned it

##### maxVariableInflationTotalIssuance

> **maxVariableInflationTotalIssuance**: `BigNumber`

Defined in: [api/client/types.ts:384](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L384)

The total issuance at which rewards stop following the inflation curve and become
  [StakingConstants.fixedYearlyReward](../wiki/#fixedyearlyreward)

##### sessionsPerEra

> **sessionsPerEra**: `BigNumber`

Defined in: [api/client/types.ts:332](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L332)

The number of sessions in an era

##### slotsPerSession

> **slotsPerSession**: `BigNumber`

Defined in: [api/client/types.ts:337](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L337)

The number of slots in a session

***

### StakingEraInfo

Defined in: [api/client/types.ts:292](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L292)

A conglomeration of staking storage related to the active era

#### Properties

##### activeEra

> **activeEra**: `BigNumber`

Defined in: [api/client/types.ts:300](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L300)

The era whose validator set is in force, and whose rewards and slashes are being processed

###### Note

this is the era to use for anything describing what the chain is doing *now*. It lags
  [currentEra](../wiki/#currentera) between an election and the session rotation
  that brings the newly elected set into force

##### activeEraStart

> **activeEraStart**: `BigNumber`

Defined in: [api/client/types.ts:308](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L308)

The moment the active era began, as milliseconds since the Unix epoch

###### Note

this is `0` where the chain holds no start for the active era. The chain creates the
  active era at session rotation and records its start on the following block, so the gap is
  brief — but it recurs at every era change, not only before the first era

##### currentEra

> **currentEra**: `BigNumber`

Defined in: [api/client/types.ts:317](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L317)

The latest era the chain has *planned*

###### Note

a validator set has been elected for this era, but the Session pallet may not have
  brought it into force yet, so this runs ahead of
  [activeEra](../wiki/#activeera) between the election and the rotation. The two
  are equal the rest of the time, and `currentEra` is never behind

##### plannedSession

> **plannedSession**: `BigNumber`

Defined in: [api/client/types.ts:321](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L321)

The planned session number. A session is a subdivision of an era

##### totalStaked

> **totalStaked**: `BigNumber`

Defined in: [api/client/types.ts:325](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L325)

The total amount of POLYX staked

***

### SubmissionDetails

Defined in: [api/client/types.ts:57](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L57)

#### Properties

##### blockHash

> **blockHash**: `string`

Defined in: [api/client/types.ts:58](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L58)

##### result

> **result**: `ISubmittableResult`

Defined in: [api/client/types.ts:64](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L64)

The raw result of the transaction. Contains event data for the transaction

##### transactionHash

> **transactionHash**: `string`

Defined in: [api/client/types.ts:60](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L60)

##### transactionIndex

> **transactionIndex**: `BigNumber`

Defined in: [api/client/types.ts:59](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L59)

## Type Aliases

### CustomClaimType

> **CustomClaimType** = `object`

Defined in: [api/client/types.ts:240](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L240)

CustomClaimType

#### Properties

##### id

> **id**: `BigNumber`

Defined in: [api/client/types.ts:242](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L242)

##### name

> **name**: `string`

Defined in: [api/client/types.ts:241](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L241)

***

### CustomClaimTypeWithDid

> **CustomClaimTypeWithDid** = [`CustomClaimType`](../wiki/#customclaimtype) & `object`

Defined in: [api/client/types.ts:248](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/types.ts#L248)

CustomClaimType with DID that registered the CustomClaimType

#### Type Declaration

##### did?

> `optional` **did?**: `string`
