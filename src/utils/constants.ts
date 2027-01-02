import BigNumber from 'bignumber.js';
import { coerce } from 'semver';

import { ModuleName, TransactionArgumentType, TxTags } from '~/types';

/**
 * Maximum amount of decimals for on-chain values
 */
export const MAX_DECIMALS = 6;
export const MAX_TICKER_LENGTH = 12;
export const MAX_MODULE_LENGTH = 32;
export const MAX_MEMO_LENGTH = 32;
export const MAX_OFF_CHAIN_METADATA_LENGTH = 32;
export const MAX_BATCH_SIZE_SUPPORTING_SUBSIDY = 7;
/**
 * Bytes a transaction can have. This limit is not in the metadata
 */
export const MAX_TRANSACTION_SIZE = 4 * 1024 * 1024;
/**
 * Part of the limits on a transaction that a batch may use. The rest is for the approval of a MultiSig
 *   proposal, which weighs more than making it
 */
export const BATCH_CAPACITY_RATIO = 0.99;
export const MAX_META_LENGTH = 2048;
/**
 * Maximum amount of required mediators. See MESH-2156 to see if this is queryable instead
 */
export const MAX_ASSET_MEDIATORS = 4;
/**
 * Biggest possible number for on-chain balances
 */
export const MAX_BALANCE = new BigNumber(Math.pow(10, 12));

/**
 * @hidden
 *
 * The raw allowance the chain reads as unlimited — `Balance::MAX`. `spend_allowance` never deducts
 *   from an allowance of this size, so it does not run down as it is used
 */
export const UNLIMITED_ALLOWANCE = new BigNumber(2).exponentiatedBy(128).minus(1);
/**
 * Account ID used for certain calls that require it when the SDK is instanced without one
 */
export const DUMMY_ACCOUNT_ID = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
/**
 * Whether or not to ignore the checksum when encoding/decoding polkadot addresses
 */
export const IGNORE_CHECKSUM = true;
/**
 * Default SS58 format for encoding addresses (used when the chain doesn't specify one)
 */
export const DEFAULT_SS58_FORMAT = 42;
export const MAX_CONCURRENT_REQUESTS = 200;
export const TREASURY_MODULE_ADDRESS = 'modlpm/trsry';
export const DEFAULT_GQL_PAGE_SIZE = 25;
/**
 * Limit to the page size used when fetching large amounts of data from the chain (same goes for `.multi` calls)
 */
export const MAX_PAGE_SIZE = new BigNumber(1000);
/**
 * Rows to ask the middleware for in one request. The indexer may return fewer: it caps each
 * connection, top level or nested, at its `--query-limit` (100 by default) and does not report that cap
 */
export const MAX_MIDDLEWARE_PAGE_SIZE = new BigNumber(100);

/**
 * The number of blocks a transaction is valid for by default
 */
export const DEFAULT_LIFETIME_PERIOD = 64;

const didTypes = ['PolymeshPrimitivesIdentityId'];

const addressTypes = [
  'AccountId',
  'AccountIdOf',
  'LookupTarget',
  'Address',
  'AuthorityId',
  'SessionKey',
  'ValidatorId',
  'AuthorityId',
  'KeyType',
  'SessionKey',
];

const balanceTypes = ['Amount', 'AssetOf', 'Balance', 'BalanceOf'];

const numberTypes = ['u8', 'u16', 'u32', 'u64', 'u128', 'u256', 'U256', 'BlockNumber'];

const textTypes = ['String', 'Text', 'Ticker'];

const booleanTypes = ['bool'];

const dateTypes = ['Moment'];

const rootTypes: Record<
  string,
  | TransactionArgumentType.Did
  | TransactionArgumentType.Address
  | TransactionArgumentType.Balance
  | TransactionArgumentType.Number
  | TransactionArgumentType.Text
  | TransactionArgumentType.Boolean
  | TransactionArgumentType.Date
> = {};

didTypes.forEach(type => {
  rootTypes[type] = TransactionArgumentType.Did;
});
addressTypes.forEach(type => {
  rootTypes[type] = TransactionArgumentType.Address;
});
balanceTypes.forEach(type => {
  rootTypes[type] = TransactionArgumentType.Balance;
});
numberTypes.forEach(type => {
  rootTypes[type] = TransactionArgumentType.Number;
});
textTypes.forEach(type => {
  rootTypes[type] = TransactionArgumentType.Text;
});
booleanTypes.forEach(type => {
  rootTypes[type] = TransactionArgumentType.Boolean;
});
dateTypes.forEach(type => {
  rootTypes[type] = TransactionArgumentType.Date;
});

/**
 * Maps chain types to more human-readable `TransactionArgumentType`s
 */
export const ROOT_TYPES = rootTypes;

/**
 * The Polymesh chain spec version range that is compatible with this version of the SDK
 */
export const SUPPORTED_SPEC_VERSION_RANGE = '8.0 || 8.1 || 8.2';

/**
 * The Polymesh private chain spec version range that is compatible with this version of the SDK
 */
export const PRIVATE_SUPPORTED_SPEC_VERSION_RANGE = '1.0 || 1.1 || 2.0';

// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
export const SUPPORTED_SPEC_SEMVER = coerce(SUPPORTED_SPEC_VERSION_RANGE)!.version;

// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
export const PRIVATE_SUPPORTED_SPEC_SEMVER = coerce(PRIVATE_SUPPORTED_SPEC_VERSION_RANGE)!.version;

export const STATE_RUNTIME_VERSION_CALL = {
  jsonrpc: '2.0',
  method: 'state_getRuntimeVersion',
  params: [],
  id: 'specVersion',
};

export const CONFIDENTIAL_ASSETS_SUPPORTED_CALL = {
  jsonrpc: '2.0',
  method: 'state_getStorage',
  params: ['0xf6afad37710306d11e7d6ebd45ca59f8751e9d00f07967cf7f57d464b264066c'],
  id: 'confidentialAssetsSupported',
};
/**
 * @hidden
 *
 * First spec version (Polymesh 8.1.1) whose runtime attributes the fee of a transaction signed by
 *   an Ethereum key the way it does a native one's, so a subsidy, the issuer of an authorization
 *   being accepted, or a MultiSig's payer can pay it
 */
export const ETH_FEE_DELEGATION_SPEC_VERSION = 8_001_010;

/**
 * @hidden
 *
 * First spec version (Polymesh 8.1.3) whose runtime requires a secondary key that moves assets
 *   within an Identity to have permission over the destination Portfolio
 */
export const DESTINATION_PERMISSION_SPEC_VERSION = 8_001_030;

/**
 * Maximum amount of legs allowed in a single instruction
 */
export const MAX_LEGS_LENGTH = 10;

/**
 * Default CDD ID associated with an Identity on chain. Used for Identities onboarded without PUIS
 */
export const DEFAULT_CDD_ID = '0x0000000000000000000000000000000000000000000000000000000000000000';

/**
 * Address of the `IPolymeshRuntime` precompile, which exposes Asset creation, ticker registration,
 *   DID onboarding and external agent authorization to EVM contracts. The address is the same on
 *   every network
 *
 * @note available from Polymesh 8.1.1. Every one of its methods changes state, so it cannot be
 *   simulated with a read-only `eth_call`
 */
export const POLYMESH_RUNTIME_PRECOMPILE_ADDRESS = '0x00000000000000000000000000000000ffFF0000';

/**
 * Minimum version of Middleware V2 GraphQL Service (SubQuery) that is compatible with this version of the SDK
 */
export const MINIMUM_SQ_VERSION = 'v20.0.0-alpha.6';

/**
 * Global metadata key used to conventionally register an NFT image
 */
export const GLOBAL_IMAGE_URI_NAME = 'imageUri';

/**
 * Global metadata key used to conventionally register an NFT collection base image
 */
export const GLOBAL_BASE_IMAGE_URI_NAME = 'baseImageUri';

/**
 * Global metadata key used to conventionally register token information
 */
export const GLOBAL_TOKEN_URI_NAME = 'tokenUri';

/**
 * Global metadata key used to conventionally register token information
 */
export const GLOBAL_BASE_TOKEN_URI_NAME = 'baseTokenUri';

export const ASSET_ID_PREFIX = 'modlpy/pallet_asset';

export const TX_TAG_VALUES: string[] = Object.values(TxTags).flatMap(v => Object.values(v));

export const MODULE_NAMES: string[] = Object.values(ModuleName);

/**
 * Milliseconds in a year, as the chain counts one: the Julian year of 365.25 days
 *
 * @note the reward calculation in `pallets/validators/src/inflation.rs` uses
 *   `1000 * 3600 * 24 * 36525 / 100`, so anything annualised against a 365 day year overstates the
 *   result by 0.0685%
 */
export const MILLISECONDS_PER_YEAR = new BigNumber(1000 * 3600 * 24 * 36525).dividedBy(100);

/**
 * The consensus engine id BABE stamps on the pre-runtime digest of every block it authors
 *
 * @note the slot a block was produced in is only recorded there — it is not in state
 */
export const BABE_ENGINE_ID = 'BABE';

/**
 * How much of an epoch the chain's unsigned election phase runs for
 *
 * @note the runtimes set `UnsignedPhase = EPOCH_DURATION_IN_BLOCKS / 4` and it is not a
 *   `#[pallet::constant]`, so it never reaches metadata and has to be carried here. The mainnet,
 *   testnet and develop runtimes all agree on it, and `SignedPhase` is `0`, so the unsigned phase
 *   is the whole election window
 */
export const UNSIGNED_ELECTION_PHASE_EPOCH_FRACTION = new BigNumber(4);
