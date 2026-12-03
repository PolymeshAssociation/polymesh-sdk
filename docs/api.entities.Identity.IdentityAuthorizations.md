[@polymeshassociation/polymesh-sdk](../wiki/README) / api/entities/Identity/IdentityAuthorizations

# api/entities/Identity/IdentityAuthorizations

## Classes

### IdentityAuthorizations

Defined in: [api/entities/Identity/IdentityAuthorizations.ts:12](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Identity/IdentityAuthorizations.ts#L12)

Handles all Identity Authorization related functionality

#### Extends

- [`Authorizations`](../wiki/api.entities.common.namespaces.Authorizations#authorizations)\<[`Identity`](../wiki/api.entities.Identity#identity)\>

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

###### Inherited from

[`Authorizations`](../wiki/api.entities.common.namespaces.Authorizations#authorizations).[`getHistoricalAuthorizations`](../wiki/api.entities.common.namespaces.Authorizations#gethistoricalauthorizations)

##### getOne()

> **getOne**(`args`): `Promise`\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)\>

Defined in: [api/entities/Identity/IdentityAuthorizations.ts:65](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Identity/IdentityAuthorizations.ts#L65)

Retrieve a single Authorization Request targeting or issued by this Identity by its ID

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `args` | \{ `id`: `BigNumber`; \} |
| `args.id` | `BigNumber` |

###### Returns

`Promise`\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)\>

###### Throws

if there is no Authorization Request with the passed ID targeting or issued by this Identity

###### Note

an expired Authorization Request is still returned. Check
  [isExpired](../wiki/api.entities.AuthorizationRequest#isexpired) before acting on it

###### Overrides

[`Authorizations`](../wiki/api.entities.common.namespaces.Authorizations#authorizations).[`getOne`](../wiki/api.entities.common.namespaces.Authorizations#getone)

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

###### Inherited from

[`Authorizations`](../wiki/api.entities.common.namespaces.Authorizations#authorizations).[`getReceived`](../wiki/api.entities.common.namespaces.Authorizations#getreceived)

##### getSent()

> **getSent**(`paginationOpts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)\>\>

Defined in: [api/entities/Identity/IdentityAuthorizations.ts:20](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/entities/Identity/IdentityAuthorizations.ts#L20)

Fetch all pending authorization requests issued by this Identity

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `paginationOpts?` | [`PaginationOptions`](../wiki/api.entities.types#paginationoptions) |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`AuthorizationRequest`](../wiki/api.entities.AuthorizationRequest#authorizationrequest)\>\>

###### Note

supports pagination

###### Note

expired requests are included, so that a page holds as many entries as it says it does.
  Use [isExpired](../wiki/api.entities.AuthorizationRequest#isexpired) to skip them
