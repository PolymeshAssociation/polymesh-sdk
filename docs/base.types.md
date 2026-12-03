[@polymeshassociation/polymesh-sdk](../wiki/README) / base/types

# base/types

## Enumerations

### PayingAccountType

Defined in: [base/types.ts:165](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L165)

Type of relationship between a paying account and a beneficiary

#### Enumeration Members

##### Caller

> **Caller**: `"Caller"`

Defined in: [base/types.ts:179](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L179)

the caller Account is responsible of paying the fees

##### MultiSigCreator

> **MultiSigCreator**: `"MultiSigCreator"`

Defined in: [base/types.ts:183](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L183)

The creator of the MultiSig is responsible for paying the fees

##### Other

> **Other**: `"Other"`

Defined in: [base/types.ts:175](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L175)

the paying Account is paying for a specific transaction because of
  chain-specific constraints (e.g. the caller is accepting an invitation to an Identity
  and cannot have any funds to pay for it by definition)

##### Subsidy

> **Subsidy**: `"Subsidy"`

Defined in: [base/types.ts:169](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L169)

the paying Account is currently subsidizing the caller

***

### TransactionArgumentType

Defined in: [base/types.ts:105](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L105)

#### Enumeration Members

##### Address

> **Address**: `"Address"`

Defined in: [base/types.ts:107](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L107)

##### Array

> **Array**: `"Array"`

Defined in: [base/types.ts:113](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L113)

##### Balance

> **Balance**: `"Balance"`

Defined in: [base/types.ts:111](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L111)

##### Boolean

> **Boolean**: `"Boolean"`

Defined in: [base/types.ts:109](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L109)

##### Date

> **Date**: `"Date"`

Defined in: [base/types.ts:112](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L112)

##### Did

> **Did**: `"Did"`

Defined in: [base/types.ts:106](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L106)

##### Null

> **Null**: `"Null"`

Defined in: [base/types.ts:119](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L119)

##### Number

> **Number**: `"Number"`

Defined in: [base/types.ts:110](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L110)

##### Object

> **Object**: `"Object"`

Defined in: [base/types.ts:117](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L117)

##### RichEnum

> **RichEnum**: `"RichEnum"`

Defined in: [base/types.ts:116](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L116)

##### SimpleEnum

> **SimpleEnum**: `"SimpleEnum"`

Defined in: [base/types.ts:115](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L115)

##### Text

> **Text**: `"Text"`

Defined in: [base/types.ts:108](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L108)

##### Tuple

> **Tuple**: `"Tuple"`

Defined in: [base/types.ts:114](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L114)

##### Unknown

> **Unknown**: `"Unknown"`

Defined in: [base/types.ts:118](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L118)

***

### TransactionStatus

Defined in: [base/types.ts:65](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L65)

#### Enumeration Members

##### Aborted

> **Aborted**: `"Aborted"`

Defined in: [base/types.ts:102](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L102)

the transaction couldn't be broadcast. It was either dropped, usurped or invalidated
see https://github.com/paritytech/substrate/blob/master/primitives/transaction-pool/src/pool.rs#L58-L110

##### Failed

> **Failed**: `"Failed"`

Defined in: [base/types.ts:97](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L97)

the transaction's execution failed due to a an on-chain validation error, insufficient balance for fees, or other such reasons

##### Future

> **Future**: `"Future"`

Defined in: [base/types.ts:85](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L85)

the transaction is scheduled for the future

##### Idle

> **Idle**: `"Idle"`

Defined in: [base/types.ts:69](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L69)

the transaction is prepped to run

##### InBlock

> **InBlock**: `"InBlock"`

Defined in: [base/types.ts:81](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L81)

the transaction is in a block

##### Rejected

> **Rejected**: `"Rejected"`

Defined in: [base/types.ts:89](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L89)

the transaction was rejected by the signer

##### Running

> **Running**: `"Running"`

Defined in: [base/types.ts:77](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L77)

the transaction is being executed

##### Succeeded

> **Succeeded**: `"Succeeded"`

Defined in: [base/types.ts:93](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L93)

the transaction was run successfully

##### Unapproved

> **Unapproved**: `"Unapproved"`

Defined in: [base/types.ts:73](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L73)

the transaction is waiting for the user's signature

## Interfaces

### ArrayTransactionArgument

Defined in: [base/types.ts:133](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L133)

#### Properties

##### internal

> **internal**: [`TransactionArgument`](../wiki/#transactionargument)

Defined in: [base/types.ts:135](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L135)

##### type

> **type**: [`Array`](../wiki/#array)

Defined in: [base/types.ts:134](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L134)

***

### ComplexTransactionArgument

Defined in: [base/types.ts:143](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L143)

#### Properties

##### internal

> **internal**: [`TransactionArgument`](../wiki/#transactionargument)[]

Defined in: [base/types.ts:148](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L148)

##### type

> **type**: [`Tuple`](../wiki/#tuple) \| [`RichEnum`](../wiki/#richenum) \| [`Object`](../wiki/#object)

Defined in: [base/types.ts:144](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L144)

***

### EthTransactionPayload

Defined in: [base/types.ts:312](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L312)

A representation of an Ethereum transaction intended for offline/detached signing, along with
  the decoded call for display

#### Properties

##### args

> **args**: [`TransactionArgument`](../wiki/#transactionargument)[]

Defined in: [base/types.ts:324](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L324)

argument metadata for the underlying Polymesh call

##### metadata

> **metadata**: `Record`\<`string`, `string`\>

Defined in: [base/types.ts:326](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L326)

additional information attached to the payload, such as IDs or memos about the transaction

##### tag

> **tag**: `TxTag`

Defined in: [base/types.ts:322](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L322)

the transaction tag identifying the underlying Polymesh call

##### transaction

> **transaction**: `EthTransactionRequest`

Defined in: [base/types.ts:320](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L320)

the parameters that would be passed to `EthSigner.signTransaction` / `sendTransaction`

###### Note

every field is 0x-prefixed hex, never a number or bigint. ethers and viem both need it
  converted first — `@polymeshassociation/eth-signing-manager` exports `toEthersTransaction` /
  `toViemTransaction` for that, usable without the manager itself

***

### PayingAccountFees

Defined in: [base/types.ts:210](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L210)

Breakdown of the fees that will be paid by a specific Account for a transaction, along
  with data associated to the Paying account

#### Properties

##### fees

> **fees**: [`Fees`](../wiki/api.client.types#fees)

Defined in: [base/types.ts:214](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L214)

fees that will be paid by the Account

##### payingAccountData

> **payingAccountData**: [`PayingAccount`](../wiki/#payingaccount) & `object`

Defined in: [base/types.ts:218](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L218)

data related to the Account responsible of paying for the transaction

###### Type Declaration

###### balance

> **balance**: `BigNumber`

free balance of the Account

***

### PlainTransactionArgument

Defined in: [base/types.ts:122](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L122)

#### Properties

##### type

> **type**: [`Did`](../wiki/#did) \| [`Address`](../wiki/#address) \| [`Text`](../wiki/#text) \| [`Boolean`](../wiki/#boolean) \| [`Number`](../wiki/#number) \| [`Balance`](../wiki/#balance) \| [`Date`](../wiki/#date) \| [`Unknown`](../wiki/#unknown) \| [`Null`](../wiki/#null)

Defined in: [base/types.ts:123](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L123)

***

### SimpleEnumTransactionArgument

Defined in: [base/types.ts:138](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L138)

#### Properties

##### internal

> **internal**: `string`[]

Defined in: [base/types.ts:140](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L140)

##### type

> **type**: [`SimpleEnum`](../wiki/#simpleenum)

Defined in: [base/types.ts:139](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L139)

***

### TransactionBroadcastHandle

Defined in: [base/types.ts:27](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L27)

Handle to a transaction that has been broadcast but is not being tracked. Returned by
  [transaction.broadcast](../wiki/base.PolymeshTransactionBase#broadcast),
  which is `run` split at its natural seam: the transaction is on its way to the chain, and
  whether to wait for it is now the caller's decision

#### Type Parameters

| Type Parameter |
| ------ |
| `ReturnValue` |

#### Properties

##### ethTxHash?

> `optional` **ethTxHash?**: `string`

Defined in: [base/types.ts:39](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L39)

the Ethereum transaction hash, set only when an Ethereum wallet broadcast the transaction
  itself. `undefined` otherwise

##### startingBlock

> **startingBlock**: `BigNumber`

Defined in: [base/types.ts:47](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L47)

the block height the search for this transaction has to start from. Persist this alongside
  `txHash` to resume tracking later via
  [network.watchTransaction](../wiki/api.client.Network#watchtransaction), for example
  after a page reload, when `watch` itself is long gone

##### txHash

> **txHash**: `string`

Defined in: [base/types.ts:33](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L33)

the hash the transaction can be looked up by. Normally the Substrate extrinsic hash, but the
  Ethereum transaction hash when an Ethereum wallet broadcast it, since that is the handle the
  user has and can find in a block explorer

##### watch

> **watch**: (`opts?`) => `Promise`\<`ReturnValue`\>

Defined in: [base/types.ts:62](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L62)

Wait for the transaction to be included in a finalized block and return the same value
  `run` would have returned

Safe to retry if it times out — nothing is resubmitted, the search simply resumes. Calling it
  while a previous call is still in flight throws

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `opts?` | \{ `timeout?`: `number`; \} | - |
| `opts.timeout?` | `number` | milliseconds to wait before giving up. Overrides `submission.watchTimeout` from the Procedure options. Defaults to waiting indefinitely |

###### Returns

`Promise`\<`ReturnValue`\>

###### Throws

`TransactionTimeout` if the transaction is not found in time. The transaction was still
  broadcast and may yet be included — this reports only that the SDK stopped looking

***

### TransactionPayload

Defined in: [base/types.ts:229](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L229)

Unsigned transaction data in JSON a format

#### Properties

##### metadata

> `readonly` **metadata**: `Record`\<`string`, `string`\>

Defined in: [base/types.ts:255](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L255)

Additional information attached to the payload, such as IDs or memos about the transaction.

###### Note

this is not chain data. Its for convenience for attaching a trace ID

##### method

> `readonly` **method**: `` `0x${string}` ``

Defined in: [base/types.ts:248](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L248)

A hex representation of the core extrinsic information. i.e. the extrinsic and args, but does not contain information about who is to sign the transaction.

##### multiSig

> `readonly` **multiSig**: `string` \| `null`

Defined in: [base/types.ts:263](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L263)

The address of the MultiSig if the transaction is a proposal.

Will be set only if the signing account is a MultiSig signer, the transaction is not approving or rejecting an existing proposal,

###### Note

`asProposal: false` will force this to be null, even if the signing account is a MultiSig signer

##### payload

> `readonly` **payload**: `SignerPayloadJSON`

Defined in: [base/types.ts:235](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L235)

This is what a Polkadot signer ".signPayload" method expects

###### Note

this field is recommended to be passed in with the signature when submitting a signed transaction

##### rawPayload

> `readonly` **rawPayload**: `SignerPayloadRaw`

Defined in: [base/types.ts:243](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L243)

An alternative representation of the payload for which Polkadot signers providing ".signRaw" expect.

###### Note

using the field `payload` is generally recommended. The raw version is included so any polkadot compliant signer can sign.

###### Note

`signRaw` typically returns just the signature. However signatures must be prefixed with a byte to indicate the type. For ed25519 signatures prepend a zero byte (`0x00`), for sr25519 `0x01` byte to indicate sr25519 if the signer implementation does not already do so.

## Type Aliases

### MapTxData

> **MapTxData**\<`ArgsArray`\> = `{ [K in keyof ArgsArray]: ArgsArray[K] extends unknown[] ? TxData<ArgsArray[K]> : never }`

Defined in: [base/types.ts:17](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L17)

Apply the [TxData](../wiki/api.procedures.types#txdata) type to all args in an array

#### Type Parameters

| Type Parameter |
| ------ |
| `ArgsArray` *extends* `unknown`[][] |

***

### PayingAccount

> **PayingAccount** = \{ `account`: [`Account`](../wiki/api.entities.Account#account); `allowance`: `BigNumber`; `type`: [`Subsidy`](../wiki/#subsidy); \} \| \{ `account`: [`Account`](../wiki/api.entities.Account#account); `type`: [`Caller`](../wiki/#caller) \| [`Other`](../wiki/#other) \| [`MultiSigCreator`](../wiki/#multisigcreator); \}

Defined in: [base/types.ts:189](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L189)

Data representing the Account responsible for paying fees for a transaction

#### Union Members

##### Type Literal

\{ `account`: [`Account`](../wiki/api.entities.Account#account); `allowance`: `BigNumber`; `type`: [`Subsidy`](../wiki/#subsidy); \}

###### account

> **account**: [`Account`](../wiki/api.entities.Account#account)

Account that pays for the transaction

###### allowance

> **allowance**: `BigNumber`

total amount that can be paid for

###### type

> **type**: [`Subsidy`](../wiki/#subsidy)

***

##### Type Literal

\{ `account`: [`Account`](../wiki/api.entities.Account#account); `type`: [`Caller`](../wiki/#caller) \| [`Other`](../wiki/#other) \| [`MultiSigCreator`](../wiki/#multisigcreator); \}

***

### PolymeshError

> **PolymeshError** = [`PolymeshError`](../wiki/base.PolymeshError#polymesherror)

Defined in: [base/types.ts:289](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L289)

***

### PolymeshTransaction

> **PolymeshTransaction**\<`ReturnValue`, `TransformedReturnValue`, `Args`\> = [`PolymeshTransaction`](../wiki/base.PolymeshTransaction#polymeshtransaction)\<`ReturnValue`, `TransformedReturnValue`, `Args`\>

Defined in: [base/types.ts:279](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L279)

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| `ReturnValue` | `unknown` |
| `TransformedReturnValue` | `ReturnValue` |
| `Args` *extends* `unknown`[] \| \[\] | `unknown`[] |

***

### PolymeshTransactionBatch

> **PolymeshTransactionBatch**\<`ReturnValue`, `TransformedReturnValue`, `Args`\> = [`PolymeshTransactionBatch`](../wiki/base.PolymeshTransactionBatch#polymeshtransactionbatch)\<`ReturnValue`, `TransformedReturnValue`, `Args`\>

Defined in: [base/types.ts:284](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L284)

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| `ReturnValue` | `unknown` |
| `TransformedReturnValue` | `ReturnValue` |
| `Args` *extends* `unknown`[][] | `unknown`[][] |

***

### TransactionArgument

> **TransactionArgument** = `object` & [`PlainTransactionArgument`](../wiki/#plaintransactionargument) \| [`ArrayTransactionArgument`](../wiki/#arraytransactionargument) \| [`SimpleEnumTransactionArgument`](../wiki/#simpleenumtransactionargument) \| [`ComplexTransactionArgument`](../wiki/#complextransactionargument)

Defined in: [base/types.ts:151](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L151)

#### Type Declaration

##### \_rawType

> **\_rawType**: `TypeDef`

##### name

> **name**: `string`

##### optional

> **optional**: `boolean`

***

### TransactionPayloadInput

> **TransactionPayloadInput** = [`TransactionPayload`](../wiki/#transactionpayload) \| [`TransactionPayload`](../wiki/#transactionpayload)\[`"payload"`\] \| [`TransactionPayload`](../wiki/#transactionpayload)\[`"rawPayload"`\]

Defined in: [base/types.ts:274](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/types.ts#L274)

The data needed for submitting an offline transaction.

#### Note

One of the following can be used to submit an offline transaction -
  1. Full payload
  2. Inner payload field
  3. Inner raw payload field
