[@polymeshassociation/polymesh-sdk](../wiki/README) / api/client/Claims

# api/client/Claims

## Classes

### Claims

Defined in: [api/client/Claims.ts:55](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L55)

Handles all Claims related functionality

#### Methods

##### addClaims()

> **addClaims**(`args`, `opts?`): `Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`void`, `void`\>\>

Defined in: [api/client/Claims.ts:127](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L127)

Add claims to Identities

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `args` | `Pick`\<[`ModifyClaimsParams`](../wiki/api.procedures.types#modifyclaimsparams), `"claims"`\> |
| `opts?` | [`ProcedureOpts`](../wiki/api.procedures.types#procedureopts) |

###### Returns

`Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`void`, `void`\>\>

###### Note

required roles:
  - DID Registrar: if there is at least one CDD claim in the arguments

###### Note

this method is of type [ProcedureMethod](../wiki/api.procedures.types#proceduremethod), which means you can call [addClaims.checkAuthorization](../wiki/api.procedures.types#checkauthorization-3) on it to see whether the signing Account and Identity have the required roles and permissions to run it

##### editClaims()

> **editClaims**(`args`, `opts?`): `Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`void`, `void`\>\>

Defined in: [api/client/Claims.ts:135](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L135)

Edit claims associated to Identities (only the expiry date can be modified)

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `args` | `Pick`\<[`ModifyClaimsParams`](../wiki/api.procedures.types#modifyclaimsparams), `"claims"`\> |
| `opts?` | [`ProcedureOpts`](../wiki/api.procedures.types#procedureopts) |

###### Returns

`Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`void`, `void`\>\>

###### Note

required roles:
  - DID Registrar: if there is at least one CDD claim in the arguments

###### Note

this method is of type [ProcedureMethod](../wiki/api.procedures.types#proceduremethod), which means you can call [editClaims.checkAuthorization](../wiki/api.procedures.types#checkauthorization-3) on it to see whether the signing Account and Identity have the required roles and permissions to run it

##### getAllCustomClaimTypes()

> **getAllCustomClaimTypes**(`opts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`CustomClaimTypeWithDid`](../wiki/api.client.types#customclaimtypewithdid)\>\>

Defined in: [api/client/Claims.ts:562](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L562)

Retrieve registered CustomClaimTypes

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `opts` | [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions) & `object` |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`CustomClaimTypeWithDid`](../wiki/api.client.types#customclaimtypewithdid)\>\>

###### Note

supports pagination

###### Note

uses the middlewareV2 (Required)

##### getClaimScopes()

> **getClaimScopes**(`opts?`): `Promise`\<[`ClaimScope`](../wiki/api.entities.types#claimscope)[]\>

Defined in: [api/client/Claims.ts:270](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L270)

Retrieve all scopes in which claims have been made for the target Identity.
  If the scope is an asset DID, the corresponding ticker is returned as well

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `opts` | \{ `target?`: `string` \| [`Identity`](../wiki/api.entities.Identity#identity); \} | - |
| `opts.target?` | `string` \| [`Identity`](../wiki/api.entities.Identity#identity) | Identity for which to fetch claim scopes (optional, defaults to the signing Identity) |

###### Returns

`Promise`\<[`ClaimScope`](../wiki/api.entities.types#claimscope)[]\>

###### Note

in order for scopes to include scopes for custom claims, middlewareV2 is required

##### getCustomClaimTypeById()

> **getCustomClaimTypeById**(`id`): `Promise`\<[`CustomClaimType`](../wiki/api.client.types#customclaimtype) \| `null`\>

Defined in: [api/client/Claims.ts:534](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L534)

Retrieves a custom claim type based on its ID

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `id` | `BigNumber` | The ID of the custom claim type to retrieve |

###### Returns

`Promise`\<[`CustomClaimType`](../wiki/api.client.types#customclaimtype) \| `null`\>

##### getCustomClaimTypeByName()

> **getCustomClaimTypeByName**(`name`): `Promise`\<[`CustomClaimType`](../wiki/api.client.types#customclaimtype) \| `null`\>

Defined in: [api/client/Claims.ts:511](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L511)

Retrieves a custom claim type based on its name

###### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `name` | `string` | The name of the custom claim type to retrieve |

###### Returns

`Promise`\<[`CustomClaimType`](../wiki/api.client.types#customclaimtype) \| `null`\>

##### getIdentitiesWithClaims()

> **getIdentitiesWithClaims**(`opts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`IdentityWithClaims`](../wiki/api.entities.types#identitywithclaims)\>\>

Defined in: [api/client/Claims.ts:186](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L186)

Retrieve a list of Identities with claims associated to them. Can be filtered using parameters

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `opts` | [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions) & `object` |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`IdentityWithClaims`](../wiki/api.entities.types#identitywithclaims)\>\>

###### Note

supports pagination

###### Note

uses the middleware V2

##### getIssuedClaims()

> **getIssuedClaims**(`opts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`ClaimData`](../wiki/api.entities.types#claimdata)\<[`Claim`](../wiki/api.entities.types#claim-5)\>\>\>

Defined in: [api/client/Claims.ts:153](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L153)

Retrieve all claims issued by an Identity

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `opts` | [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions) & `object` |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`ClaimData`](../wiki/api.entities.types#claimdata)\<[`Claim`](../wiki/api.entities.types#claim-5)\>\>\>

###### Note

supports pagination

###### Note

uses the middlewareV2

##### getTargetingClaims()

> **getTargetingClaims**(`opts?`): `Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`IdentityWithClaims`](../wiki/api.entities.types#identitywithclaims)\>\>

Defined in: [api/client/Claims.ts:421](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L421)

Retrieve all claims issued about an Identity, grouped by claim issuer

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `opts` | [`MiddlewarePaginationOptions`](../wiki/api.entities.types#middlewarepaginationoptions) & `object` |

###### Returns

`Promise`\<[`ResultSet`](../wiki/api.entities.types#resultset)\<[`IdentityWithClaims`](../wiki/api.entities.types#identitywithclaims)\>\>

###### Note

supports pagination

###### Note

uses the middlewareV2 (optional)

##### registerCustomClaimType()

> **registerCustomClaimType**(`args`, `opts?`): `Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`BigNumber`, `BigNumber`\>\>

Defined in: [api/client/Claims.ts:504](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L504)

Creates a custom claim type using the `name` and returns the `id` of the created claim type

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `args` | [`RegisterCustomClaimTypeParams`](../wiki/api.procedures.types#registercustomclaimtypeparams) |
| `opts?` | [`ProcedureOpts`](../wiki/api.procedures.types#procedureopts) |

###### Returns

`Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`BigNumber`, `BigNumber`\>\>

###### Throws

if
 - the `name` is longer than allowed
 - a custom claim type with the same `name` already exists

###### Note

this method is of type [ProcedureMethod](../wiki/api.procedures.types#proceduremethod), which means you can call [registerCustomClaimType.checkAuthorization](../wiki/api.procedures.types#checkauthorization-3) on it to see whether the signing Account and Identity have the required roles and permissions to run it

##### revokeClaims()

> **revokeClaims**(`args`, `opts?`): `Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`void`, `void`\>\>

Defined in: [api/client/Claims.ts:142](https://github.com/PolymeshAssociation/polymesh-sdk/blob/b5eb9c6b995194465b5276fc6b595a44718fa29b/src/api/client/Claims.ts#L142)

Revoke claims from Identities

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `args` | `Pick`\<[`ModifyClaimsParams`](../wiki/api.procedures.types#modifyclaimsparams), `"claims"`\> |
| `opts?` | [`ProcedureOpts`](../wiki/api.procedures.types#procedureopts) |

###### Returns

`Promise`\<[`GenericPolymeshTransaction`](../wiki/api.procedures.types#genericpolymeshtransaction)\<`void`, `void`\>\>

###### Note

a claim can only be revoked by the Identity that issued it

###### Note

this method is of type [ProcedureMethod](../wiki/api.procedures.types#proceduremethod), which means you can call [revokeClaims.checkAuthorization](../wiki/api.procedures.types#checkauthorization-3) on it to see whether the signing Account and Identity have the required roles and permissions to run it
