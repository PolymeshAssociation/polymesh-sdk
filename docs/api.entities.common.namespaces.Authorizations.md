[@polymeshassociation/polymesh-sdk](../wiki/README) / api/entities/common/namespaces/Authorizations

# api/entities/common/namespaces/Authorizations

## Classes

### Authorizations

Defined in: [api/entities/common/namespaces/Authorizations.ts:44](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/common/namespaces/Authorizations.ts#L44)

Handles all Authorization related functionality

#### Extends

- `Namespace`\<`Parent`\>

#### Extended by

- [`IdentityAuthorizations`](../wiki/api.entities.Identity.IdentityAuthorizations#identityauthorizations)

#### Type Parameters

| Type Parameter |
| ------ |
| `Parent` *extends* [`Signer`](../wiki/api.entities.types#signer) |

#### Methods

##### getHistoricalAuthorizations()

> **getHistoricalAuthorizations**(`opts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)\>\>

Defined in: [api/entities/common/namespaces/Authorizations.ts:171](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/common/namespaces/Authorizations.ts#L171)

Fetch all historical Authorization Requests for which this Signer is the target

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `opts` | [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions) & `object` |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)\>\>

###### Note

supports pagination

###### Note

uses the middlewareV2

##### getOne()

> **getOne**(`args`): `Promise`\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)\>

Defined in: [api/entities/common/namespaces/Authorizations.ts:95](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/common/namespaces/Authorizations.ts#L95)

Retrieve a single Authorization Request targeting this Signer by its ID

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `args` | \{ `id`: `BigNumber`; \} |
| `args.id` | `BigNumber` |

###### Returns

`Promise`\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)\>

###### Throws

if there is no Authorization Request with the passed ID targeting this Signer

###### Note

an expired Authorization Request is still returned — it exists on chain until it is
  consumed or removed. Check [isExpired](../wiki/api.entities.AuthorizationRequest#isexpired) before acting on it

##### getReceived()

> **getReceived**(`opts?`): `Promise`\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)[]\>

Defined in: [api/entities/common/namespaces/Authorizations.ts:54](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/common/namespaces/Authorizations.ts#L54)

Fetch all pending Authorization Requests for which this Signer is the target

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `opts?` | \{ `includeExpired?`: `boolean`; `type?`: [`AuthorizationType`](../wiki/api.entities.types#authorizationtype); \} | - |
| `opts.includeExpired?` | `boolean` | whether to include expired authorizations. Defaults to true. The chain applies this filter, against the timestamp of the last block |
| `opts.type?` | [`AuthorizationType`](../wiki/api.entities.types#authorizationtype) | fetch only authorizations of this type. Fetches all types if not passed |

###### Returns

`Promise`\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)[]\>

###### Note

expired Authorization Requests can be told apart with [isExpired](../wiki/api.entities.AuthorizationRequest#isexpired)
