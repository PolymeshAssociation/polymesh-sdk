[@polymeshassociation/polymesh-sdk](../wiki/README) / api/client/Polymesh

# api/client/Polymesh

## Classes

### Polymesh

Defined in: [api/client/Polymesh.ts:87](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L87)

Main entry point of the Polymesh SDK

#### Properties

##### accountManagement

> **accountManagement**: [`AccountManagement`](../wiki/api.client.AccountManagement#accountmanagement)

Defined in: [api/client/Polymesh.ts:111](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L111)

A set of methods for managing a Polymesh Identity's Accounts and their permissions

##### assets

> **assets**: [`Assets`](../wiki/api.client.Assets#assets)

Defined in: [api/client/Polymesh.ts:119](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L119)

A set of methods for interacting with Assets

##### claims

> **claims**: [`Claims`](../wiki/api.client.Claims#claims)

Defined in: [api/client/Polymesh.ts:95](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L95)

A set of methods to deal with Claims

##### identities

> **identities**: [`Identities`](../wiki/api.client.Identities#identities)

Defined in: [api/client/Polymesh.ts:115](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L115)

A set of methods for interacting with Polymesh Identities.

##### network

> **network**: [`Network`](../wiki/api.client.Network#network)

Defined in: [api/client/Polymesh.ts:99](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L99)

A set of methods to interact with the Polymesh network. This includes transferring POLYX, reading network properties and querying for historical events

##### settlements

> **settlements**: [`Settlements`](../wiki/api.client.Settlements#settlements)

Defined in: [api/client/Polymesh.ts:103](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L103)

A set of methods for exchanging Assets

##### staking

> **staking**: [`Staking`](../wiki/api.client.Staking#staking)

Defined in: [api/client/Polymesh.ts:107](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L107)

A set of methods for staking POLYX

#### Accessors

##### \_middlewareApiV2

###### Get Signature

> **get** **\_middlewareApiV2**(): `ApolloClient`\<`NormalizedCacheObject`\>

Defined in: [api/client/Polymesh.ts:356](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L356)

MiddlewareV2 client

###### Returns

`ApolloClient`\<`NormalizedCacheObject`\>

##### \_polkadotApi

###### Get Signature

> **get** **\_polkadotApi**(): `ApiPromise`

Defined in: [api/client/Polymesh.ts:340](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L340)

Polkadot client

###### Returns

`ApiPromise`

##### \_signingAddress

###### Get Signature

> **get** **\_signingAddress**(): `string`

Defined in: [api/client/Polymesh.ts:348](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L348)

signing address (to manually submit transactions with the polkadot API)

###### Returns

`string`

#### Methods

##### createTransactionBatch()

> **createTransactionBatch**\<`ReturnValues`\>(`args`, `opts?`): `Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`ReturnValues`, `ReturnValues`\>\>

Defined in: [api/client/Polymesh.ts:333](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L333)

Create a batch transaction from a list of separate transactions. The list can contain batch transactions as well.
  The result of running this transaction will be an array of the results of each transaction in the list, in the same order.
  Transactions with no return value will produce `undefined` in the resulting array

###### Type Parameters

| Type Parameter |
| ------ |
| `ReturnValues` *extends* readonly `unknown`[] |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `args` | [`CreateTransactionBatchParams`](../wiki/api.procedures.types#createtransactionbatchparams)\<`ReturnValues`\> |
| `opts?` | [`ProcedureOpts`](../wiki/api.procedures.types#procedureopts) |

###### Returns

`Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`ReturnValues`, `ReturnValues`\>\>

###### Examples

**Batching 3 ticker reservation transactions**

```typescript
const tx1 = await sdk.assets.reserveTicker({ ticker: 'FOO' });
const tx2 = await sdk.assets.reserveTicker({ ticker: 'BAR' });
const tx3 = await sdk.assets.reserveTicker({ ticker: 'BAZ' });

const batch = sdk.createTransactionBatch({ transactions: [tx1, tx2, tx3] as const });

const [res1, res2, res3] = await batch.run();
```

**Specifying the signer account for the whole batch**

```typescript
const batch = sdk.createTransactionBatch({ transactions: [tx1, tx2, tx3] as const }, { signingAccount: 'someAddress' });

const [res1, res2, res3] = await batch.run();
```

###### Note

it is mandatory to use the `as const` type assertion when passing in the transaction array to the method in order to get the correct types
  for the results of running the batch

###### Note

if a signing Account is not specified, the default one will be used (the one returned by `sdk.accountManagement.getSigningAccount()`)

###### Note

all fees in the resulting batch must be paid by the calling Account, regardless of any exceptions that would normally be made for
  the individual transactions (such as subsidies or accepting invitations to join an Identity)

###### Note

this method is of type [CreateTransactionBatchProcedureMethod](../wiki/api.procedures.types#createtransactionbatchproceduremethod), which means you can call [createTransactionBatch.checkAuthorization](../wiki/api.procedures.types#checkauthorization) on it to see whether the signing Account and Identity have the required roles and permissions to run it

##### disconnect()

> **disconnect**(): `Promise`\<`void`\>

Defined in: [api/client/Polymesh.ts:278](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L278)

Disconnect the client and close all open connections and subscriptions

###### Returns

`Promise`\<`void`\>

###### Note

the SDK will become unusable after this operation. It will throw an error when attempting to
  access any chain or middleware data. If you wish to continue using the SDK, you must
  create a new instance by calling [connect](../wiki/#connect)

##### getSigningIdentity()

> **getSigningIdentity**(): `Promise`\<[`Identity`](../wiki/api.entities.Identity#identity) \| `null`\>

Defined in: [api/client/Polymesh.ts:233](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L233)

Retrieve the Identity associated to the signing Account (null if there is none)

###### Returns

`Promise`\<[`Identity`](../wiki/api.entities.Identity#identity) \| `null`\>

###### Throws

if there is no signing Account associated to the SDK

##### onConnectionError()

> **onConnectionError**(`callback`): [`UnsubCallback`](../wiki/api.entities.types#unsubcallback)

Defined in: [api/client/Polymesh.ts:242](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L242)

Handle connection errors

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `callback` | (...`args`) => `unknown` |

###### Returns

[`UnsubCallback`](../wiki/api.entities.types#unsubcallback)

an unsubscribe callback

##### onDisconnect()

> **onDisconnect**(`callback`): [`UnsubCallback`](../wiki/api.entities.types#unsubcallback)

Defined in: [api/client/Polymesh.ts:259](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L259)

Handle disconnection

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `callback` | (...`args`) => `unknown` |

###### Returns

[`UnsubCallback`](../wiki/api.entities.types#unsubcallback)

an unsubscribe callback

##### setSigningAccount()

> **setSigningAccount**(`signer`): `void`

Defined in: [api/client/Polymesh.ts:287](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L287)

Set the SDK's signing Account to the provided one

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `signer` | `string` \| [`Account`](../wiki/api.entities.Account#account) |

###### Returns

`void`

###### Throws

if the passed Account is not present in the Signing Manager (or there is no Signing Manager)

##### setSigningManager()

> **setSigningManager**(`signingManager`): `Promise`\<`void`\>

Defined in: [api/client/Polymesh.ts:296](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L296)

Set the SDK's Signing Manager to the provided one.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `signingManager` | `SigningManager` \| `null` |

###### Returns

`Promise`\<`void`\>

###### Note

Pass `null` to unset the current signing manager

##### connect()

> `static` **connect**(`params`): `Promise`\<[`Polymesh`](../wiki/#polymesh)\>

Defined in: [api/client/Polymesh.ts:153](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L153)

Create an SDK instance and connect to a Polymesh node

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `params` | [`ConnectParams`](../wiki/#connectparams) |

###### Returns

`Promise`\<[`Polymesh`](../wiki/#polymesh)\>

## Interfaces

### ConnectParams

Defined in: [api/client/Polymesh.ts:36](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L36)

#### Properties

##### middlewareV2?

> `optional` **middlewareV2?**: [`MiddlewareConfig`](../wiki/api.client.types#middlewareconfig)

Defined in: [api/client/Polymesh.ts:50](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L50)

Allows for historical data to be queried. Required for some methods to work

##### nodeUrl

> **nodeUrl**: `string`

Defined in: [api/client/Polymesh.ts:42](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L42)

The websocket or http URL for the Polymesh node to connect to

###### Note

subscription features are not available if an http URL is provided

##### polkadot?

> `optional` **polkadot?**: [`PolkadotConfig`](../wiki/api.client.types#polkadotconfig)

Defined in: [api/client/Polymesh.ts:54](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L54)

Advanced options that will be used with the underling polkadot.js instance

##### signingManager?

> `optional` **signingManager?**: `SigningManager`

Defined in: [api/client/Polymesh.ts:46](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Polymesh.ts#L46)

Handles signing of transactions. Required to be set before submitting transactions
