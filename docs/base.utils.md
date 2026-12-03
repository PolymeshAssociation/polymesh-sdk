[@polymeshassociation/polymesh-sdk](../wiki/README) / base/utils

# base/utils

## Functions

### dispatchErrorToMessage()

> **dispatchErrorToMessage**(`error`): `string`

Defined in: [base/utils.ts:156](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/utils.ts#L156)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `error` | `DispatchError` \| `SpRuntimeDispatchError` |

#### Returns

`string`

***

### handleTransactionSubmissionError()

> **handleTransactionSubmissionError**(`err`): [`PolymeshError`](../wiki/base.PolymeshError#polymesherror)

Defined in: [base/utils.ts:271](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/utils.ts#L271)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `err` | `Error` |

#### Returns

[`PolymeshError`](../wiki/base.PolymeshError#polymesherror)

***

### pollForTransactionFinalization()

> **pollForTransactionFinalization**(`matcher`, `startingBlock`, `context`, `pollOptions?`, `onInBlock?`): `Promise`\<`SubmittableResult`\>

Defined in: [base/utils.ts:486](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/utils.ts#L486)

#### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `matcher` | `ExtrinsicMatcher` | `undefined` |
| `startingBlock` | `BigNumber` | `undefined` |
| `context` | `Context` | `undefined` |
| `pollOptions` | \{ `delayMs`: `number`; `maxAttempts`: `number`; \} | `DEFAULT_POLL_OPTIONS` |
| `pollOptions.delayMs` | `number` | `3000` |
| `pollOptions.maxAttempts?` | `number` | `10` |
| `onInBlock?` | (`info`) => `void` | `undefined` |

#### Returns

`Promise`\<`SubmittableResult`\>

***

### processType()

> **processType**(`rawType`, `name`): [`TransactionArgument`](../wiki/base.types#transactionargument)

Defined in: [base/utils.ts:68](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/base/utils.ts#L68)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `rawType` | `TypeDef` |
| `name` | `string` |

#### Returns

[`TransactionArgument`](../wiki/base.types#transactionargument)
