[@polymeshassociation/polymesh-sdk](../wiki/README) / base/PolymeshTransactionBatch

# base/PolymeshTransactionBatch

## Classes

### PolymeshTransactionBatch

Defined in: [base/PolymeshTransactionBatch.ts:22](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBatch.ts#L22)

Wrapper class for a batch of Polymesh Transactions

#### Extends

- [`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase)\<`ReturnValue`, `TransformedReturnValue`\>

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| `ReturnValue` | - |
| `TransformedReturnValue` | `ReturnValue` |
| `Args` *extends* `unknown`[][] | `unknown`[][] |

#### Properties

##### blockHash?

> `optional` **blockHash?**: `string`

Defined in: [base/PolymeshTransactionBase.ts:140](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L140)

hash of the block where this transaction resides (status: `Succeeded`, `Failed`)

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`blockHash`](../wiki/base.PolymeshTransactionBase#blockhash)

##### blockNumber?

> `optional` **blockNumber?**: `BigNumber`

Defined in: [base/PolymeshTransactionBase.ts:145](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L145)

number of the block where this transaction resides (status: `Succeeded`, `Failed`)

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`blockNumber`](../wiki/base.PolymeshTransactionBase#blocknumber)

##### error?

> `optional` **error?**: [`PolymeshError`](../wiki/base.PolymeshError#polymesherror)

Defined in: [base/PolymeshTransactionBase.ts:109](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L109)

stores errors thrown while running the transaction (status: `Failed`, `Aborted`)

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`error`](../wiki/base.PolymeshTransactionBase#error)

##### ethTxHash?

> `optional` **ethTxHash?**: `string`

Defined in: [base/PolymeshTransactionBase.ts:130](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L130)

the Ethereum transaction hash, set only when this transaction was signed by an Ethereum key
  and the wallet broadcast it itself. `undefined` for the native path, and when the SDK
  submits the Ethereum transaction itself

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`ethTxHash`](../wiki/base.PolymeshTransactionBase#ethtxhash)

##### multiSig

> **multiSig**: [`MultiSig`](../wiki/api.entities.Account.MultiSig#multisig) \| `null`

Defined in: [base/PolymeshTransactionBase.ts:153](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L153)

This will be set if the signingAddress is a MultiSig signer, otherwise `null`

When set it indicates the transaction will be wrapped as a proposal for the MultiSig,
meaning `.runAsProposal` should be used instead of `.run`

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`multiSig`](../wiki/base.PolymeshTransactionBase#multisig)

##### receipt?

> `optional` **receipt?**: `ISubmittableResult`

Defined in: [base/PolymeshTransactionBase.ts:114](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L114)

stores the transaction receipt (if successful)

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`receipt`](../wiki/base.PolymeshTransactionBase#receipt)

##### status

> **status**: [`TransactionStatus`](../wiki/base.types#transactionstatus) = `TransactionStatus.Idle`

Defined in: [base/PolymeshTransactionBase.ts:104](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L104)

current status of the transaction

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`status`](../wiki/base.PolymeshTransactionBase#status)

##### txHash?

> `optional` **txHash?**: `string`

Defined in: [base/PolymeshTransactionBase.ts:123](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L123)

transaction hash (status: `Running`, `Succeeded`, `Failed`)

###### Note

when this transaction was signed by an Ethereum key and the wallet broadcast it
  itself, this is the Ethereum transaction hash, since that is the handle the user
  has and can look up in a block explorer

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`txHash`](../wiki/base.PolymeshTransactionBase#txhash)

##### txIndex?

> `optional` **txIndex?**: `BigNumber`

Defined in: [base/PolymeshTransactionBase.ts:135](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L135)

transaction index within its block (status: `Succeeded`, `Failed`)

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`txIndex`](../wiki/base.PolymeshTransactionBase#txindex)

#### Accessors

##### isSuccess

###### Get Signature

> **get** **isSuccess**(): `boolean`

Defined in: [base/PolymeshTransactionBase.ts:1558](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L1558)

returns true if transaction has completed successfully

###### Returns

`boolean`

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`isSuccess`](../wiki/base.PolymeshTransactionBase#issuccess)

##### result

###### Get Signature

> **get** **result**(): `TransformedReturnValue`

Defined in: [base/PolymeshTransactionBase.ts:1403](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L1403)

returns the transaction result - this is the same value as the Promise run returns

###### Note

it is generally preferable to `await` the `Promise` returned by [transaction.run()](../wiki/base.PolymeshTransactionBase#run) instead of reading this property

###### Throws

if the [transaction.isSuccess](../wiki/base.PolymeshTransactionBase#issuccess) property is false — be sure to check that before accessing!

###### Returns

`TransformedReturnValue`

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`result`](../wiki/base.PolymeshTransactionBase#result)

##### transactions

###### Get Signature

> **get** **transactions**(): [`MapTxData`](../wiki/base.types#maptxdata)\<`Args`\>

Defined in: [base/PolymeshTransactionBatch.ts:78](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBatch.ts#L78)

transactions in the batch with their respective arguments

###### Returns

[`MapTxData`](../wiki/base.types#maptxdata)\<`Args`\>

#### Methods

##### broadcast()

> **broadcast**(): `Promise`\<[`TransactionBroadcastHandle`](../wiki/base.types#transactionbroadcasthandle)\<`TransformedReturnValue`\>\>

Defined in: [base/PolymeshTransactionBase.ts:391](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L391)

Broadcast the transaction and return as soon as it has been accepted, without waiting for it
  to be included in a block. This is [run](../wiki/#run) split at its natural seam — the returned
  handle's `watch` performs the second half and yields the exact value `run` would have — so
  `await (await tx.broadcast()).watch()` is equivalent to `await tx.run()`

Use it when waiting is not wanted, or not safe to depend on: an Ethereum wallet that
  broadcasts on the user's behalf, a long finalization window a UI should not block on, or a
  flow that persists the hash and resumes tracking later via
  [network.watchTransaction](../wiki/api.client.Network#watchtransaction)

###### Returns

`Promise`\<[`TransactionBroadcastHandle`](../wiki/base.types#transactionbroadcasthandle)\<`TransformedReturnValue`\>\>

###### Note

this always submits without an extrinsic status subscription, since that channel cannot
  report a hash without also waiting for the result. The trade-off is that `Future` status
  reporting and in-pool `Aborted` detection are unavailable — those come from the node's
  status stream, which only [run](../wiki/#run) attaches to

###### Throws

if the transaction has already been run or broadcast

###### Throws

`NotSupported` if the signing Account is a MultiSig signer. Use `runAsProposal`, which
  needs the finalized receipt to report the resulting proposal

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`broadcast`](../wiki/base.PolymeshTransactionBase#broadcast)

##### getTotalFees()

> **getTotalFees**(`asProposal?`): `Promise`\<[`PayingAccountFees`](../wiki/base.types#payingaccountfees)\>

Defined in: [base/PolymeshTransactionBase.ts:1118](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L1118)

Retrieve a breakdown of the fees required to run this transaction, as well as the Account responsible for paying them

###### Parameters

| Parameter | Type | Default value | Description |
| ------ | ------ | ------ | ------ |
| `asProposal` | `boolean` | `true` | When `true` (default), treats the transaction as a MultiSig proposal if the signing account is a MultiSig signer. When `false`, treats the transaction as a direct transaction from the signing account, ignoring the MultiSig. |

###### Returns

`Promise`\<[`PayingAccountFees`](../wiki/base.types#payingaccountfees)\>

###### Note

these values might be inaccurate if the transaction is run at a later time. This can be due to a governance vote or other
  chain related factors (like modifications to a specific subsidizer relationship or a chain upgrade)

###### Note

for a transaction signed by an Ethereum key, the `gas` component is derived from
  `ethGas * gasPrice / nativeToEthRatio` (a dry run over the `revive` pallet) rather than
  `payment_queryInfo`, and so may differ slightly from the equivalent native call

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`getTotalFees`](../wiki/base.PolymeshTransactionBase#gettotalfees)

##### onProcessedByMiddleware()

> **onProcessedByMiddleware**(`listener`): [`UnsubCallback`](../wiki/api.entities.types#unsubcallback)

Defined in: [base/PolymeshTransactionBase.ts:1165](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L1165)

Subscribe to the results of this transaction being processed by the indexing service (and as such, available to the middleware)

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `listener` | (`err?`) => `void` | callback function that will be called whenever the middleware is updated with the latest data. If there is an error (timeout or middleware offline) it will be passed to this callback |

###### Returns

[`UnsubCallback`](../wiki/api.entities.types#unsubcallback)

unsubscribe function

###### Note

this event will be fired even if the queue fails

###### Throws

if the middleware wasn't enabled when instantiating the SDK client

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`onProcessedByMiddleware`](../wiki/base.PolymeshTransactionBase#onprocessedbymiddleware)

##### onStatusChange()

> **onStatusChange**(`listener`): [`UnsubCallback`](../wiki/api.entities.types#unsubcallback)

Defined in: [base/PolymeshTransactionBase.ts:1094](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L1094)

Subscribe to status changes

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `listener` | (`transaction`) => `void` | callback function that will be called whenever the status changes |

###### Returns

[`UnsubCallback`](../wiki/api.entities.types#unsubcallback)

unsubscribe function

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`onStatusChange`](../wiki/base.PolymeshTransactionBase#onstatuschange)

##### run()

> **run**(): `Promise`\<`TransformedReturnValue`\>

Defined in: [base/PolymeshTransactionBase.ts:337](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L337)

Run the transaction, update its status and return a result if applicable.
  Certain transactions create Entities on the blockchain, and those Entities are returned
  for convenience. For example, when running a transaction that creates an Asset, the Asset itself
  is returned

###### Returns

`Promise`\<`TransformedReturnValue`\>

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`run`](../wiki/base.PolymeshTransactionBase#run)

##### runAsProposal()

> **runAsProposal**(): `Promise`\<[`MultiSigProposal`](../wiki/api.entities.MultiSigProposal#multisigproposal)\>

Defined in: [base/PolymeshTransactionBase.ts:290](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L290)

Run the transaction as a multiSig proposal

###### Returns

`Promise`\<[`MultiSigProposal`](../wiki/api.entities.MultiSigProposal#multisigproposal)\>

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`runAsProposal`](../wiki/base.PolymeshTransactionBase#runasproposal)

##### splitTransactions()

> **splitTransactions**(): ([`PolymeshTransaction`](../wiki/base.PolymeshTransaction#polymeshtransaction)\<`void`, `void`, `unknown`[]\> \| [`PolymeshTransaction`](../wiki/base.PolymeshTransaction#polymeshtransaction)\<`ReturnValue`, `TransformedReturnValue`, `unknown`[]\>)[]

Defined in: [base/PolymeshTransactionBatch.ts:204](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBatch.ts#L204)

Splits this batch into its individual transactions to be run separately. This is useful if the caller is being subsidized,
  since batches cannot be run by subsidized Accounts

###### Returns

([`PolymeshTransaction`](../wiki/base.PolymeshTransaction#polymeshtransaction)\<`void`, `void`, `unknown`[]\> \| [`PolymeshTransaction`](../wiki/base.PolymeshTransaction#polymeshtransaction)\<`ReturnValue`, `TransformedReturnValue`, `unknown`[]\>)[]

###### Note

the transactions returned by this method must be run in the same order they appear in the array to guarantee the same behavior. If run out of order,
  an error will be thrown. The result that would be obtained by running the batch is returned by running the last transaction in the array

###### Example

```typescript
const createAssetTx = await sdk.assets.createAsset(...);

let ticker: string;

if (isPolymeshTransactionBatch<Asset>(createAssetTx)) {
  const transactions = createAssetTx.splitTransactions();

  for (let i = 0; i < length; i += 1) {
    const result = await transactions[i].run();

    if (isAsset(result)) {
      ({ticker} = result)
    }
  }
} else {
  ({ ticker } = await createAssetTx.run());
}

console.log(`New Asset created! Ticker: ${ticker}`);
```

##### supportsSubsidy()

> **supportsSubsidy**(): `boolean`

Defined in: [base/PolymeshTransactionBatch.ts:135](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBatch.ts#L135)

###### Returns

`boolean`

###### Note

batch can only be subsidized if -
  1. Number of transactions in the batch are not more than 7
  2. Every transaction in the batch can be subsidized

###### Overrides

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`supportsSubsidy`](../wiki/base.PolymeshTransactionBase#supportssubsidy)

##### toEthSignablePayload()

> **toEthSignablePayload**(`metadata?`, `opts?`): `Promise`\<[`EthTransactionPayload`](../wiki/base.types#ethtransactionpayload)\>

Defined in: [base/PolymeshTransactionBase.ts:1520](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L1520)

Returns a representation intended for offline/detached signing of a transaction signed by an
  Ethereum-derived Account. Unlocks Fireblocks / KMS / HSM / air-gapped custody flows: the
  caller signs the returned `transaction` and submits the raw signed bytes via
  [sdk.network.submitEthTransaction](../wiki/api.client.Network#submitethtransaction)

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `metadata` | `Record`\<`string`, `string`\> | Additional information attached to the payload, such as IDs or memos about the transaction |
| `opts` | \{ `eip1559?`: `boolean`; \} | - |
| `opts.eip1559?` | `boolean` | whether to build an EIP-1559 (type 2) transaction. Defaults to `true`; pass `false` for a custody service or hardware signer that can only encode legacy (type 0) transactions |

###### Returns

`Promise`\<[`EthTransactionPayload`](../wiki/base.types#ethtransactionpayload)\>

###### Note

no Signing Manager is required. The whole point of this method is detached signing, so
  it must work on an SDK instance connected without one — the payload is built entirely from
  chain state and the signing address

###### Note

every field of `transaction` is 0x-prefixed hex, never a number or bigint — the only
  encoding that survives being serialized and sent to a remote signer. ethers and viem both
  need it converted first; `@polymeshassociation/eth-signing-manager` exports
  `toEthersTransaction` / `toViemTransaction` for that, usable without the manager itself

###### Throws

`ValidationError` if the signing Account is not Ethereum-derived

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`toEthSignablePayload`](../wiki/base.PolymeshTransactionBase#toethsignablepayload)

##### toSignablePayload()

> **toSignablePayload**(`metadata?`, `asProposal?`): `Promise`\<[`TransactionPayload`](../wiki/base.types#transactionpayload)\>

Defined in: [base/PolymeshTransactionBase.ts:1428](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/PolymeshTransactionBase.ts#L1428)

Returns a representation intended for offline signers.

###### Parameters

| Parameter | Type | Default value | Description |
| ------ | ------ | ------ | ------ |
| `metadata` | `Record`\<`string`, `string`\> | `{}` | Additional information attached to the payload, such as IDs or memos about the transaction |
| `asProposal` | `boolean` | `true` | When `true` (default), treats the transaction as a MultiSig proposal if the signing account is a MultiSig signer. When `false`, treats the transaction as a direct transaction from the signing account, ignoring the MultiSig. |

###### Returns

`Promise`\<[`TransactionPayload`](../wiki/base.types#transactionpayload)\>

###### Note

Usually `.run()` should be preferred due to is simplicity.

###### Note

When using this method, details like account nonces, and transaction mortality require extra consideration. Generating a payload for offline sign implies asynchronicity. If using this API, be sure each procedure is created with the correct nonce, accounting for in flight transactions, and the lifetime is sufficient.

###### Inherited from

[`PolymeshTransactionBase`](../wiki/base.PolymeshTransactionBase#abstract-polymeshtransactionbase).[`toSignablePayload`](../wiki/base.PolymeshTransactionBase#tosignablepayload)
