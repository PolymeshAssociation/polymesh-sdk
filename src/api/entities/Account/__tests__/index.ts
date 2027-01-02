import { u64 } from '@polkadot/types';
import { Balance } from '@polkadot/types/interfaces';
import { hexToU8a } from '@polkadot/util';
import { encodeAddress, ethereumEncode, keccakAsU8a } from '@polkadot/util-crypto';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import {
  AccountIdentityRelation,
  AccountKeyType,
  EvmAddressType,
  HistoricPolyxTransaction,
} from '~/api/entities/Account/types';
import * as holderHistoryModule from '~/api/entities/common/holderTransactionHistory';
import { Account, Context, Entity, PolymeshError } from '~/internal';
import {
  nftApprovalsQuery,
  receivedApprovalCountsQuery,
  receivedApprovalsQuery,
} from '~/middleware/queries/approvals';
import { extrinsicsByArgs } from '~/middleware/queries/extrinsics';
import {
  AssetTransactionsOrderBy,
  CallIdEnum,
  ExtrinsicsOrderBy,
  ModuleIdEnum,
} from '~/middleware/types';
import { dsMockUtils, entityMockUtils, procedureMockUtils } from '~/testUtils/mocks';
import {
  createMockAccountId,
  createMockCall,
  createMockIdentityId,
  createMockOption,
  createMockU64,
} from '~/testUtils/mocks/dataSources';
import { Mocked } from '~/testUtils/types';
import {
  AccountBalance,
  ErrorCode,
  HistoricHolderTransaction,
  ModuleName,
  MultiSigTx,
  NftOwnerStatus,
  Permissions,
  PermissionType,
  ReceivedApprovalType,
  ResultSet,
  TxTags,
  UnsubCallback,
} from '~/types';
import { tuple } from '~/types/utils';
import { DUMMY_ACCOUNT_ID } from '~/utils/constants';
import * as utilsConversionModule from '~/utils/conversion';
import { ss58FromEthAddress } from '~/utils/eth';
import * as utilsInternalModule from '~/utils/internal';

jest.mock(
  '~/base/Procedure',
  require('~/testUtils/mocks/procedure').mockProcedureModule('~/base/Procedure')
);

describe('Account class', () => {
  let context: Mocked<Context>;

  let address: string;
  let account: Account;
  let assertAddressValidSpy: jest.SpyInstance;
  let getSecondaryAccountPermissionsSpy: jest.SpyInstance;
  let txTagToExtrinsicIdentifierSpy: jest.SpyInstance;

  beforeAll(() => {
    entityMockUtils.initMocks();
    dsMockUtils.initMocks();
    procedureMockUtils.initMocks();
    assertAddressValidSpy = jest
      .spyOn(utilsInternalModule, 'assertAddressValid')
      .mockImplementation();
    jest.spyOn(utilsConversionModule, 'addressToKey').mockImplementation();
    getSecondaryAccountPermissionsSpy = jest.spyOn(
      utilsInternalModule,
      'getSecondaryAccountPermissions'
    );
    txTagToExtrinsicIdentifierSpy = jest.spyOn(utilsConversionModule, 'txTagToExtrinsicIdentifier');

    address = 'someAddress';
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
    account = new Account({ address }, context);
  });

  afterEach(() => {
    entityMockUtils.reset();
    dsMockUtils.reset();
    procedureMockUtils.reset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    procedureMockUtils.cleanup();
    jest.restoreAllMocks();
  });

  it('should extend Entity', () => {
    expect(Account.prototype).toBeInstanceOf(Entity);
  });

  it('should throw an error if the supplied address is not encoded with the correct SS58 format', () => {
    assertAddressValidSpy.mockImplementationOnce(() => {
      throw new Error('err');
    });

    expect(
      () => new Account({ address: '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY' }, context)
    ).toThrow();
  });

  describe('method: isUniqueIdentifiers', () => {
    it('should return true if the object conforms to the interface', () => {
      expect(Account.isUniqueIdentifiers({ address: 'someAddress' })).toBe(true);
      expect(Account.isUniqueIdentifiers({})).toBe(false);
      expect(Account.isUniqueIdentifiers({ address: 3 })).toBe(false);
    });
  });

  describe('method: getBalance', () => {
    let fakeResult: AccountBalance;

    beforeAll(() => {
      fakeResult = {
        free: new BigNumber(100),
        locked: new BigNumber(9),
        existentialDeposit: new BigNumber(1),
        total: new BigNumber(110),
        reserved: new BigNumber(0),
        frozen: new BigNumber(0),
      };
    });

    beforeEach(() => {
      context = dsMockUtils.getContextInstance({ balance: fakeResult });
      account = new Account({ address }, context);
    });

    it("should return the Account's balance", async () => {
      const result = await account.getBalance();

      expect(result).toEqual(fakeResult);
    });

    it('should allow subscription', async () => {
      const unsubCallback = 'unsubCallback' as unknown as Promise<UnsubCallback>;
      const callback = jest.fn();

      context.accountBalance = jest.fn();
      context.accountBalance.mockImplementation((_, cbFunc: (balance: AccountBalance) => void) => {
        cbFunc(fakeResult);
        return unsubCallback;
      });

      const result = await account.getBalance(callback);

      expect(result).toEqual(unsubCallback);
      expect(callback).toBeCalledWith(fakeResult);
    });
  });

  describe('method: getIdentity', () => {
    it('should return the Identity associated to the Account', async () => {
      const did = 'someDid';
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            PrimaryKey: createMockIdentityId(did),
          })
        ),
      });

      let result = await account.getIdentity();
      expect(result?.did).toBe(did);

      const secondaryDid = 'secondaryDid';
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            SecondaryKey: dsMockUtils.createMockIdentityId(secondaryDid),
          })
        ),
      });
      result = await account.getIdentity();
      expect(result?.did).toBe(secondaryDid);

      const multiDid = 'multiDid';
      const keyRecordsMock = dsMockUtils.createQueryMock('identity', 'keyRecords');

      keyRecordsMock.mockReturnValueOnce(
        dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            MultiSigSignerKey: createMockAccountId('someAddress'),
          })
        )
      );

      keyRecordsMock.mockReturnValueOnce(
        dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            PrimaryKey: createMockIdentityId(did),
          })
        )
      );

      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            PrimaryKey: createMockIdentityId(did),
          })
        ),
      });

      dsMockUtils.createQueryMock('multiSig', 'adminDid', {
        returnValue: multiDid,
      });

      result = await account.getIdentity();
      expect(result?.did).toBe(did);
    });

    it('should return null if there is no Identity associated to the Account', async () => {
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(null),
      });

      const result = await account.getIdentity();

      expect(result).toBe(null);
    });
  });

  describe('method: getTransactionHistory', () => {
    it('should return a list of transactions', async () => {
      const tag = TxTags.identity.CddRegisterDid;
      const moduleId = ModuleIdEnum.Identity;
      const callId = CallIdEnum.CddRegisterDid;
      const blockNumber1 = new BigNumber(1);
      const blockNumber2 = new BigNumber(2);
      const blockHash1 = 'someHash';
      const blockHash2 = 'otherHash';
      const blockDate1 = new Date('2022-12-25T00:00:00Z');
      const blockDate2 = new Date('2022-12-25T12:00:00Z');
      // `getTransactionHistory` defaults to newest first
      const order = ExtrinsicsOrderBy.IdDesc;

      when(txTagToExtrinsicIdentifierSpy).calledWith(tag).mockReturnValue({
        moduleId,
        callId,
      });

      const extrinsicsQueryResponse = {
        totalCount: 20,
        nodes: [
          {
            moduleId: ModuleIdEnum.Asset,
            callId: CallIdEnum.RegisterTicker,
            extrinsicIdx: 2,
            specVersionId: 2006,
            args: { ticker: 'TICKER' },
            blockId: blockNumber1.toNumber(),
            address,
            nonce: 1,
            success: 0,
            signedbyAddress: 1,
            block: {
              hash: blockHash1,
              datetime: blockDate1.toISOString().replace('Z', ''),
            },
          },
          {
            moduleId: ModuleIdEnum.Asset,
            callId: CallIdEnum.RegisterTicker,
            extrinsicIdx: 2,
            specVersionId: 2006,
            args: null,
            blockId: blockNumber2.toNumber(),
            success: 1,
            signedbyAddress: 1,
            block: {
              hash: blockHash2,
              id: blockNumber2.toNumber(),
              datetime: blockDate2.toISOString().replace('Z', ''),
            },
          },
        ],
      };

      dsMockUtils.configureMocks({ contextOptions: { withSigningManager: true } });

      dsMockUtils.createApolloQueryMock(
        extrinsicsByArgs(
          {
            blockId: '0000000001',
            address,
            moduleId,
            callId,
          },
          new BigNumber(2),
          new BigNumber(1),
          order
        ),
        {
          extrinsics: extrinsicsQueryResponse,
        }
      );

      dsMockUtils.createRpcMock('chain', 'getBlock', {
        returnValue: dsMockUtils.createMockSignedBlock({
          block: {
            header: {
              parentHash: 'hash',
              number: dsMockUtils.createMockCompact(dsMockUtils.createMockU32(blockNumber1)),
              extrinsicsRoot: 'hash',
              stateRoot: 'hash',
            },
            extrinsics: undefined,
          },
        }),
      });

      let result = await account.getTransactionHistory({
        blockNumber: blockNumber1,
        tag,
        size: new BigNumber(2),
        start: new BigNumber(1),
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[1]!.blockNumber).toEqual(blockNumber2);
      expect(result.data[0]!.blockHash).toEqual(blockHash1);
      expect(result.data[1]!.blockHash).toEqual(blockHash2);
      expect(result.data[0]!.blockDate).toEqual(blockDate1);
      expect(result.data[1]!.blockDate).toEqual(blockDate2);
      expect(result.data[0]!.params).toEqual({ ticker: 'TICKER' });
      expect(result.data[1]!.params).toBeNull();
      expect(result.data[0]!.address).toEqual(address);
      expect(result.data[1]!.address).toBeUndefined();
      expect(result.data[0]!.nonce).toEqual(new BigNumber(1));
      expect(result.data[1]!.nonce).toBeNull();
      expect(result.data[0]!.success).toBeFalsy();
      expect(result.data[1]!.success).toBeTruthy();
      expect(result.count).toEqual(new BigNumber(20));
      expect(result.next).toEqual(new BigNumber(3));

      dsMockUtils.createApolloQueryMock(
        extrinsicsByArgs(
          {
            blockId: '0000000001',
            address,
            moduleId,
            callId,
            success: 0,
          },
          new BigNumber(2),
          new BigNumber(1),
          order
        ),
        {
          extrinsics: extrinsicsQueryResponse,
        }
      );

      result = await account.getTransactionHistory({
        blockHash: blockHash1,
        tag,
        success: false,
        size: new BigNumber(2),
        start: new BigNumber(1),
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[1]!.blockNumber).toEqual(blockNumber2);
      expect(result.data[0]!.blockHash).toEqual(blockHash1);
      expect(result.data[1]!.blockHash).toEqual(blockHash2);
      expect(result.data[0]!.blockDate).toEqual(blockDate1);
      expect(result.data[1]!.blockDate).toEqual(blockDate2);
      expect(result.data[0]!.address).toEqual(address);
      expect(result.data[1]!.address).toBeUndefined();
      expect(result.data[0]!.success).toBeFalsy();
      expect(result.data[1]!.success).toBeTruthy();
      expect(result.count).toEqual(new BigNumber(20));
      expect(result.next).toEqual(new BigNumber(3));

      dsMockUtils.createApolloQueryMock(
        extrinsicsByArgs(
          {
            address,
            success: 1,
          },
          undefined,
          undefined,
          ExtrinsicsOrderBy.ModuleIdAsc
        ),
        {
          extrinsics: extrinsicsQueryResponse,
        }
      );

      result = await account.getTransactionHistory({
        success: true,
        orderBy: ExtrinsicsOrderBy.ModuleIdAsc,
      });

      expect(result.data[0]!.blockNumber).toEqual(blockNumber1);
      expect(result.data[0]!.address).toEqual(address);
      expect(result.data[0]!.success).toBeFalsy();
      expect(result.count).toEqual(new BigNumber(20));
      expect(result.next).toEqual(new BigNumber(result.data.length));

      dsMockUtils.createApolloQueryMock(
        extrinsicsByArgs(
          {
            address,
          },
          undefined,
          undefined,
          order
        ),
        {
          extrinsics: { nodes: [] },
        }
      );

      result = await account.getTransactionHistory();
      expect(result.data).toEqual([]);
      expect(result.next).toBeNull();
    });
  });

  describe('method: isFrozen', () => {
    beforeAll(() => {
      dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
        returnValue: dsMockUtils.createMockU64(new BigNumber(0)),
      });
    });

    it('should return if the Account is frozen or not', async () => {
      const didRecordsMock = dsMockUtils.createQueryMock('identity', 'didRecords');

      const keyRecordsMock = dsMockUtils.createQueryMock('identity', 'keyRecords').mockReturnValue(
        dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            SecondaryKey: dsMockUtils.createMockIdentityId('someDid'),
          })
        )
      );

      didRecordsMock.mockReturnValue(
        dsMockUtils.createMockOption(
          dsMockUtils.createMockIdentityDidRecord({
            primaryKey: dsMockUtils.createMockOption(dsMockUtils.createMockAccountId(address)),
          })
        )
      );

      const isDidFrozenMock = dsMockUtils.createQueryMock('identity', 'isDidFrozen', {
        returnValue: dsMockUtils.createMockBool(false),
      });

      let result = await account.isFrozen();
      expect(result).toBe(false);

      const otherAddress = 'otherAddress';
      account = new Account({ address: otherAddress }, context);

      result = await account.isFrozen();
      expect(result).toBe(false);

      isDidFrozenMock.mockResolvedValue(dsMockUtils.createMockBool(true));

      result = await account.isFrozen();
      expect(result).toBe(true);

      keyRecordsMock.mockResolvedValue(dsMockUtils.createMockOption());

      result = await account.isFrozen();
      expect(result).toBe(false);
    });
  });

  describe('method: toHuman', () => {
    it('should return a human readable version of the entity', () => {
      expect(account.toHuman()).toBe(account.address);
    });
  });

  describe('method: exists', () => {
    it('should return true', () => {
      return expect(account.exists()).resolves.toBe(true);
    });
  });

  describe('method: getPermissions', () => {
    it('should throw if no Identity is associated with the Account', async () => {
      context = dsMockUtils.getContextInstance();

      account = new Account({ address }, context);

      const getIdentitySpy = jest.spyOn(account, 'getIdentity').mockResolvedValue(null);

      await expect(() => account.getPermissions()).rejects.toThrowError(
        'There is no Identity associated with this Account'
      );

      getIdentitySpy.mockRestore();
    });

    it('should return full permissions if the Account is the primary Account', async () => {
      getSecondaryAccountPermissionsSpy.mockReturnValue([]);
      const identity = entityMockUtils.getIdentityInstance({
        getPrimaryAccount: {
          account: entityMockUtils.getAccountInstance({ address }),
        },
      });

      account = new Account({ address }, context);

      const getIdentitySpy = jest.spyOn(account, 'getIdentity').mockResolvedValue(identity);

      const result = await account.getPermissions();

      expect(result).toEqual({
        assets: null,
        transactions: null,
        transactionGroups: [],
        portfolios: null,
      });

      getIdentitySpy.mockRestore();
    });

    it('should return the permissions if the Account is the MultiSig Account', async () => {
      const identity = entityMockUtils.getIdentityInstance({
        getPrimaryAccount: {
          account: entityMockUtils.getAccountInstance({ address: 'multisigAddress' }),
        },
      });

      account = new Account({ address }, context);

      const getIdentitySpy = jest.spyOn(account, 'getIdentity').mockResolvedValue(identity);

      getSecondaryAccountPermissionsSpy.mockResolvedValue([]);

      const result = await account.getPermissions();

      expect(result).toEqual({
        assets: null,
        transactions: {
          type: PermissionType.Include,
          values: [MultiSigTx.CreateProposal, MultiSigTx.Approve, MultiSigTx.Reject],
        },
        transactionGroups: [],
        portfolios: null,
      });

      getIdentitySpy.mockRestore();
    });

    it("should return the Account's permissions if it is a secondary Account", async () => {
      const permissions = {
        assets: null,
        transactions: {
          values: [TxTags.identity.AcceptPrimaryKey],
          type: PermissionType.Include,
        },
        transactionGroups: [],
        portfolios: null,
      };

      getSecondaryAccountPermissionsSpy.mockReturnValue([
        {
          account: entityMockUtils.getAccountInstance({ address: 'otherAddress' }),
          permissions,
        },
      ]);

      const identity = entityMockUtils.getIdentityInstance({});

      account = new Account({ address: 'otherAddress' }, context);

      const getIdentitySpy = jest.spyOn(account, 'getIdentity').mockResolvedValue(identity);

      const result = await account.getPermissions();

      expect(result).toEqual(permissions);

      getIdentitySpy.mockRestore();
    });
  });

  describe('method: checkPermissions', () => {
    it('should return whether the Account has the passed permissions', async () => {
      const getPermissionsSpy = jest.spyOn(account, 'getPermissions');

      let permissions: Permissions = {
        assets: null,
        transactions: null,
        transactionGroups: [],
        portfolios: null,
      };

      getPermissionsSpy.mockResolvedValue(permissions);

      let result = await account.checkPermissions({
        assets: null,
        portfolios: null,
        transactions: null,
      });
      expect(result).toEqual({
        result: true,
      });

      const asset = entityMockUtils.getFungibleAssetInstance({ ticker: 'SOME_ASSET' });
      permissions = {
        assets: { values: [asset], type: PermissionType.Include },
        transactions: { values: [TxTags.asset.CreateAsset], type: PermissionType.Include },
        transactionGroups: [],
        portfolios: {
          values: [entityMockUtils.getDefaultPortfolioInstance({ did: 'someDid' })],
          type: PermissionType.Include,
        },
      };

      getPermissionsSpy.mockResolvedValue(permissions);

      const portfolio = entityMockUtils.getDefaultPortfolioInstance({ did: 'otherDid' });

      result = await account.checkPermissions({
        assets: [asset],
        portfolios: [portfolio],
        transactions: [TxTags.asset.CreateAsset],
      });

      expect(result).toEqual({
        result: false,
        missingPermissions: {
          portfolios: [portfolio],
        },
      });

      permissions = {
        assets: { values: [asset], type: PermissionType.Exclude },
        transactions: { values: [TxTags.asset.CreateAsset], type: PermissionType.Exclude },
        transactionGroups: [],
        portfolios: {
          values: [entityMockUtils.getDefaultPortfolioInstance({ did: 'someDid' })],
          type: PermissionType.Exclude,
        },
      };

      getPermissionsSpy.mockResolvedValue(permissions);

      result = await account.checkPermissions({
        assets: [asset],
        portfolios: null,
        transactions: null,
      });

      expect(result).toEqual({
        result: false,
        missingPermissions: {
          assets: [asset],
          portfolios: null,
          transactions: null,
        },
      });

      result = await account.checkPermissions({
        assets: null,
        portfolios: [],
        transactions: [TxTags.asset.CreateAsset],
      });

      expect(result).toEqual({
        result: false,
        missingPermissions: {
          assets: null,
          transactions: [TxTags.asset.CreateAsset],
        },
      });

      result = await account.checkPermissions({
        assets: [],
        portfolios: [entityMockUtils.getDefaultPortfolioInstance({ did: 'otherDid' })],
        transactions: [],
      });

      expect(result).toEqual({
        result: true,
      });

      result = await account.checkPermissions({});

      expect(result).toEqual({
        result: true,
      });

      permissions = {
        assets: { values: [asset], type: PermissionType.Exclude },
        transactions: {
          values: [ModuleName.Identity, TxTags.identity.LeaveIdentityAsKey],
          type: PermissionType.Exclude,
          exceptions: [TxTags.identity.AddClaim],
        },
        transactionGroups: [],
        portfolios: {
          values: [entityMockUtils.getDefaultPortfolioInstance({ did: 'someDid' })],
          type: PermissionType.Exclude,
        },
      };

      getPermissionsSpy.mockResolvedValue(permissions);

      result = await account.checkPermissions({
        assets: [],
        portfolios: null,
        transactions: [TxTags.identity.AcceptPrimaryKey, TxTags.identity.LeaveIdentityAsKey],
      });

      expect(result).toEqual({
        result: false,
        missingPermissions: {
          portfolios: null,
          transactions: [TxTags.identity.AcceptPrimaryKey],
        },
      });

      permissions = {
        assets: { values: [asset], type: PermissionType.Exclude },
        transactions: {
          values: [ModuleName.Identity],
          type: PermissionType.Include,
          exceptions: [TxTags.identity.AddClaim],
        },
        transactionGroups: [],
        portfolios: {
          values: [entityMockUtils.getDefaultPortfolioInstance({ did: 'someDid' })],
          type: PermissionType.Exclude,
        },
      };

      getPermissionsSpy.mockResolvedValue(permissions);

      result = await account.checkPermissions({
        assets: [],
        portfolios: null,
        transactions: [TxTags.identity.AddClaim],
      });

      expect(result).toEqual({
        result: false,
        missingPermissions: {
          portfolios: null,
          transactions: [TxTags.identity.AddClaim],
        },
      });
      getPermissionsSpy.mockRestore();
    });

    it('should exempt certain transactions from requiring permissions', async () => {
      const permissions: Permissions = {
        assets: null,
        transactions: null,
        transactionGroups: [],
        portfolios: null,
      };

      const getPermissionsSpy = jest
        .spyOn(account, 'getPermissions')
        .mockResolvedValue(permissions);

      const result = await account.checkPermissions({
        assets: [],
        portfolios: [],
        transactions: [
          TxTags.balances.Transfer,
          TxTags.balances.TransferWithMemo,
          TxTags.staking.AddPermissionedValidator,
          TxTags.sudo.SetKey,
          TxTags.session.PurgeKeys,
        ],
      });

      expect(result).toEqual({
        result: true,
      });
      getPermissionsSpy.mockRestore();
    });
  });

  describe('method: getCurrentNonce', () => {
    it('should return the current nonce of the Account', async () => {
      const nonce = new BigNumber(123);
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockImplementation();
      dsMockUtils
        .createCallMock('accountNonceApi', 'accountNonce')
        .mockResolvedValue(dsMockUtils.createMockU32(nonce));

      const result = await account.getCurrentNonce();
      expect(result).toEqual(nonce);
    });
  });

  describe('method: getMultiSig', () => {
    it('should return null if the Account is not a MultiSig signer', async () => {
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            PrimaryKey: dsMockUtils.createMockAccountId(),
          })
        ),
      });
      account = new Account({ address }, context);

      let result = await account.getMultiSig();

      expect(result).toBeNull();

      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(),
      });

      result = await account.getMultiSig();
      expect(result).toBeNull();
    });

    it('should return the MultiSig the Account is a signer for', async () => {
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            MultiSigSignerKey: dsMockUtils.createMockAccountId('multiAddress'),
          })
        ),
      });

      account = new Account({ address }, context);

      const result = await account.getMultiSig();

      expect(result?.address).toEqual('multiAddress');
    });
  });

  describe('method: getAccountInfo', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let mockQueryMulti: any;
    beforeEach(() => {
      mockQueryMulti = context.polymeshApi.queryMulti;
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: createMockOption(),
      });
      dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
        returnValue: createMockU64(new BigNumber(0)),
      });

      dsMockUtils.createQueryMock('contracts', 'contractInfoOf', {
        returnValue: dsMockUtils.createMockOption(),
      });
    });

    it('should return unassigned', async () => {
      mockQueryMulti.mockResolvedValue([
        dsMockUtils.createMockOption(),
        dsMockUtils.createMockU64(new BigNumber(0)),
        dsMockUtils.createMockOption(),
      ]);

      const result = await account.getTypeInfo();

      expect(result).toEqual({
        keyType: AccountKeyType.Normal,
        relation: AccountIdentityRelation.Unassigned,
      });
    });

    it('should return the type for a normal primary key', async () => {
      mockQueryMulti.mockResolvedValue([
        dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            PrimaryKey: createMockAccountId('multiSigAddress'),
          })
        ),
        dsMockUtils.createMockU64(new BigNumber(0)),
      ]);

      const result = await account.getTypeInfo();

      expect(result).toEqual({
        keyType: AccountKeyType.Normal,
        relation: AccountIdentityRelation.Primary,
      });
    });

    it('should return the type for a MultiSig secondary key', async () => {
      mockQueryMulti.mockResolvedValue([
        dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            SecondaryKey: createMockIdentityId('secondaryAddress'),
          })
        ),
        dsMockUtils.createMockU64(new BigNumber(2)),
      ]);

      const result = await account.getTypeInfo();

      expect(result).toEqual({
        keyType: AccountKeyType.MultiSig,
        relation: AccountIdentityRelation.Secondary,
      });
    });

    it('should return the relation as MultSigSigner', async () => {
      mockQueryMulti.mockResolvedValue([
        dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            MultiSigSignerKey: createMockAccountId('multiSigAddress'),
          })
        ),
        dsMockUtils.createMockU64(new BigNumber(1)),
      ]);

      const result = await account.getTypeInfo();

      expect(result).toEqual({
        keyType: AccountKeyType.MultiSig,
        relation: AccountIdentityRelation.MultiSigSigner,
      });
    });
  });

  describe('method: getPolyxTransactions', () => {
    it('should return the polyx transactions for the current Account', async () => {
      const fakeResult = 'someTransactions' as unknown as ResultSet<HistoricPolyxTransaction>;
      context = dsMockUtils.getContextInstance({
        getPolyxTransactions: fakeResult,
      });
      account = new Account({ address }, context);
      const result = await account.getPolyxTransactions({});

      expect(result).toEqual(fakeResult);
    });
  });

  describe('method: getAssetTransactions', () => {
    it('should read the transactions with the Account on either side, newest first', async () => {
      const fakeResult = 'someHistory' as unknown as ResultSet<HistoricHolderTransaction>;
      const historySpy = jest
        .spyOn(holderHistoryModule, 'getHolderTransactionHistory')
        .mockResolvedValue(fakeResult);

      account = new Account({ address }, context);

      let result = await account.getAssetTransactions();

      expect(result).toBe(fakeResult);
      expect(historySpy).toHaveBeenLastCalledWith(context, { holder: { accountId: address } }, {});

      const opts = {
        ticker: 'TICKER',
        assetId: '',
        size: new BigNumber(10),
        start: new BigNumber(20),
        orderBy: AssetTransactionsOrderBy.IdAsc,
      };
      result = await account.getAssetTransactions(opts);

      expect(result).toBe(fakeResult);
      expect(historySpy).toHaveBeenLastCalledWith(
        context,
        { holder: { accountId: address } },
        opts
      );

      historySpy.mockRestore();
    });
  });

  describe('method: getPendingProposals', () => {
    it('should return the MultiSig the Account is a signer for', async () => {
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            MultiSigSignerKey: dsMockUtils.createMockAccountId('multiAddress'),
          })
        ),
      });

      account = new Account({ address }, context);

      const id = new BigNumber(0);

      dsMockUtils.createQueryMock('multiSig', 'proposals', {
        entries: [
          [
            [dsMockUtils.createMockAccountId(address), dsMockUtils.createMockU64(id)],
            createMockOption(createMockCall()),
          ],
        ],
      });

      dsMockUtils.createQueryMock('multiSig', 'lastInvalidProposal', {
        returnValue: dsMockUtils.createMockOption(),
      });

      dsMockUtils.createQueryMock('multiSig', 'proposalStates', {
        multi: [
          dsMockUtils.createMockOption(
            dsMockUtils.createMockProposalState({
              Active: {
                until: createMockOption(),
              },
            })
          ),
        ],
      });

      const result = await account.getPendingProposals();

      expect(result).toMatchObject([
        { multiSig: expect.objectContaining({ address: 'multiAddress' }), id },
      ]);
    });

    it('should throw an error if Account is not part of MultiSig', () => {
      dsMockUtils.createQueryMock('identity', 'keyRecords', {
        returnValue: dsMockUtils.createMockOption(
          dsMockUtils.createMockKeyRecord({
            PrimaryKey: dsMockUtils.createMockAccountId(),
          })
        ),
      });

      account = new Account({ address }, context);

      const expectedError = new PolymeshError({
        code: ErrorCode.UnmetPrerequisite,
        message: 'This Account is not a signer on any MultiSig',
      });

      return expect(account.getPendingProposals()).rejects.toThrow(expectedError);
    });
  });

  describe('method: getOffChainReceipts', () => {
    it('should return the list of off chain receipts redeemed by the Account', async () => {
      const mockResult = [new BigNumber(1), new BigNumber(2)];

      const accountId = dsMockUtils.createMockAccountId(address);
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockReturnValue(accountId);

      const u64ToBigNumberSpy = jest.spyOn(utilsConversionModule, 'u64ToBigNumber');
      mockResult.forEach(uid => {
        when(u64ToBigNumberSpy).calledWith(dsMockUtils.createMockU64(uid)).mockReturnValue(uid);
      });

      dsMockUtils.createQueryMock('settlement', 'receiptsUsed', {
        entries: mockResult.map(uid =>
          tuple([accountId, dsMockUtils.createMockU64(uid)], dsMockUtils.createMockBool(true))
        ),
      });

      const result = await account.getOffChainReceipts();
      expect(result).toEqual(mockResult);
    });
  });

  describe('method: getNextAssetId', () => {
    it('should return the next AssetId for the Account', async () => {
      const accountId = dsMockUtils.createMockAccountId(address);
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockReturnValue(accountId);

      const mockNonce = dsMockUtils.createMockU64(new BigNumber(1));

      const assetNonceMock = dsMockUtils.createQueryMock('asset', 'assetNonce');
      when(assetNonceMock).calledWith(accountId).mockResolvedValue(mockNonce);

      const result = await account.getNextAssetId();
      expect(result).toEqual('a45321d7-a653-836d-8b83-d1152cab085a');
    });
  });

  describe('method: getAssetBalances', () => {
    it('should return the balances for specific assets', async () => {
      const assetId1 = '11111111-1111-1111-1111-111111111111';
      const assetId2 = '22222222-2222-2222-2222-222222222222';
      const asset1 = entityMockUtils.getFungibleAssetInstance({ assetId: assetId1 });
      const asset2 = entityMockUtils.getFungibleAssetInstance({ assetId: assetId2 });

      const asFungibleAssetSpy = jest.spyOn(utilsInternalModule, 'asFungibleAsset');

      when(asFungibleAssetSpy).calledWith(asset1, context).mockResolvedValue(asset1);
      when(asFungibleAssetSpy).calledWith('TICKER1', context).mockResolvedValue(asset1);
      when(asFungibleAssetSpy).calledWith(asset2, context).mockResolvedValue(asset2);

      const rawAccountId = dsMockUtils.createMockAccountId(address);
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockReturnValue(rawAccountId);

      const rawAssetId1 = dsMockUtils.createMockAssetId(assetId1);
      const rawAssetId2 = dsMockUtils.createMockAssetId(assetId2);
      const stringToAssetIdSpy = jest.spyOn(utilsConversionModule, 'stringToAssetId');
      when(stringToAssetIdSpy).calledWith(assetId1, context).mockReturnValue(rawAssetId1);
      when(stringToAssetIdSpy).calledWith(assetId2, context).mockReturnValue(rawAssetId2);

      const totalBalance1 = dsMockUtils.createMockBalance(new BigNumber(100));
      const totalBalance2 = dsMockUtils.createMockBalance(new BigNumber(200));
      const lockedBalance1 = dsMockUtils.createMockBalance(new BigNumber(10));
      const lockedBalance2 = dsMockUtils.createMockBalance(new BigNumber(20));

      const balanceToBigNumberSpy = jest.spyOn(utilsConversionModule, 'balanceToBigNumber');
      when(balanceToBigNumberSpy).calledWith(totalBalance1).mockReturnValue(new BigNumber(100));
      when(balanceToBigNumberSpy).calledWith(totalBalance2).mockReturnValue(new BigNumber(200));
      when(balanceToBigNumberSpy).calledWith(lockedBalance1).mockReturnValue(new BigNumber(10));
      when(balanceToBigNumberSpy).calledWith(lockedBalance2).mockReturnValue(new BigNumber(20));

      jest.fn().mockResolvedValue([totalBalance1, totalBalance2]);
      jest.fn().mockResolvedValue([lockedBalance1, lockedBalance2]);

      dsMockUtils.createQueryMock('asset', 'assetBalance', {
        multi: [totalBalance1, totalBalance2],
      });
      dsMockUtils.createQueryMock('asset', 'lockedBalance', {
        multi: [lockedBalance1, lockedBalance2],
      });

      // no `frozenBalance` mock: the storage is absent before Polymesh 8.1.1
      const result = await account.getAssetBalances({ assets: ['TICKER1', asset2] });

      expect(result).toEqual([
        {
          asset: asset1,
          total: new BigNumber(100),
          locked: new BigNumber(10),
          frozen: new BigNumber(0),
          free: new BigNumber(90),
        },
        {
          asset: asset2,
          total: new BigNumber(200),
          locked: new BigNumber(20),
          frozen: new BigNumber(0),
          free: new BigNumber(180),
        },
      ]);

      const frozenBalance1 = dsMockUtils.createMockBalance(new BigNumber(30));
      // frozen above the available balance, which `set_frozen_tokens` allows
      const frozenBalance2 = dsMockUtils.createMockBalance(new BigNumber(500));
      when(balanceToBigNumberSpy).calledWith(frozenBalance1).mockReturnValue(new BigNumber(30));
      when(balanceToBigNumberSpy).calledWith(frozenBalance2).mockReturnValue(new BigNumber(500));

      dsMockUtils.createQueryMock('asset', 'frozenBalance', {
        multi: [frozenBalance1, frozenBalance2],
      });

      const frozenResult = await account.getAssetBalances({ assets: ['TICKER1', asset2] });

      expect(frozenResult).toEqual([
        {
          asset: asset1,
          total: new BigNumber(100),
          locked: new BigNumber(10),
          frozen: new BigNumber(30),
          free: new BigNumber(60),
        },
        {
          asset: asset2,
          total: new BigNumber(200),
          locked: new BigNumber(20),
          frozen: new BigNumber(500),
          free: new BigNumber(0),
        },
      ]);
    });

    it('should return all asset balances', async () => {
      const assetId1 = '11111111-1111-1111-1111-111111111111';
      const assetId2 = '22222222-2222-2222-2222-222222222222';
      const rawAccountId = dsMockUtils.createMockAccountId(address);
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockReturnValue(rawAccountId);

      const rawAssetId1 = dsMockUtils.createMockAssetId(assetId1);
      const rawAssetId2 = dsMockUtils.createMockAssetId(assetId2);

      const totalBalance1 = dsMockUtils.createMockBalance(new BigNumber(100));
      const totalBalance2 = dsMockUtils.createMockBalance(new BigNumber(200));
      const lockedBalance1 = dsMockUtils.createMockBalance(new BigNumber(10));

      const balanceToBigNumberSpy = jest.spyOn(utilsConversionModule, 'balanceToBigNumber');
      when(balanceToBigNumberSpy).calledWith(totalBalance1).mockReturnValue(new BigNumber(100));
      when(balanceToBigNumberSpy).calledWith(totalBalance2).mockReturnValue(new BigNumber(200));
      when(balanceToBigNumberSpy).calledWith(lockedBalance1).mockReturnValue(new BigNumber(10));

      const assetIdToStringSpy = jest.spyOn(utilsConversionModule, 'assetIdToString');
      when(assetIdToStringSpy).calledWith(rawAssetId1).mockReturnValue(assetId1);
      when(assetIdToStringSpy).calledWith(rawAssetId2).mockReturnValue(assetId2);

      const totalEntries = [
        tuple([rawAccountId, rawAssetId1], totalBalance1),
        tuple([rawAccountId, rawAssetId2], totalBalance2),
      ];

      // the second Asset has never been locked, so it has no entry in the locked map at all
      const lockedEntries = [tuple([rawAccountId, rawAssetId1], lockedBalance1)];

      dsMockUtils.createQueryMock('asset', 'assetBalance', {
        entries: totalEntries,
      });
      dsMockUtils.createQueryMock('asset', 'lockedBalance', {
        entries: lockedEntries,
      });

      const result = await account.getAssetBalances();

      expect(result[0]!.asset.id).toEqual(assetId1);
      expect(result[0]!.total).toEqual(new BigNumber(100));
      expect(result[0]!.locked).toEqual(new BigNumber(10));
      expect(result[0]!.free).toEqual(new BigNumber(90));

      expect(result[1]!.asset.id).toEqual(assetId2);
      expect(result[1]!.total).toEqual(new BigNumber(200));
      expect(result[1]!.locked).toEqual(new BigNumber(0));
      expect(result[1]!.frozen).toEqual(new BigNumber(0));
      expect(result[1]!.free).toEqual(new BigNumber(200));

      const frozenBalance2 = dsMockUtils.createMockBalance(new BigNumber(50));
      when(balanceToBigNumberSpy).calledWith(frozenBalance2).mockReturnValue(new BigNumber(50));

      dsMockUtils.createQueryMock('asset', 'frozenBalance', {
        entries: [tuple([rawAccountId, rawAssetId2], frozenBalance2)],
      });

      const frozenResult = await account.getAssetBalances();

      expect(frozenResult[0]!.frozen).toEqual(new BigNumber(0));
      expect(frozenResult[0]!.free).toEqual(new BigNumber(90));
      expect(frozenResult[1]!.frozen).toEqual(new BigNumber(50));
      expect(frozenResult[1]!.free).toEqual(new BigNumber(150));
    });
  });

  describe('method: getNftOperators', () => {
    const operator = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';

    it('should return the operators the Account has approved, with their collection', async () => {
      dsMockUtils.createQueryMock('nft', 'operatorApproval', {
        entries: [
          [
            [
              createMockAccountId(address),
              createMockAccountId(operator),
              dsMockUtils.createMockAssetId('0x11111111111111111111111111111111'),
            ],
            dsMockUtils.createMockBool(true),
          ],
        ],
      });

      const { data, next } = await new Account({ address }, context).getNftOperators();

      expect(data).toHaveLength(1);
      expect(data[0]!.operator.address).toBe(operator);
      expect(data[0]!.collection.id).toBe('11111111-1111-1111-1111-111111111111');
      expect(next).toBeNull();
    });

    it('should return an empty set on a chain without NFT approvals', async () => {
      dsMockUtils.createQueryMock('nft', 'owner');

      const result = await new Account({ address }, context).getNftOperators();

      expect(result).toEqual({ data: [], next: null });
    });
  });

  describe('method: getAllowances', () => {
    const spenderOne = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY';
    const spenderTwo = '5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty';
    const assetIdOne = '0x11111111111111111111111111111111';
    const assetIdTwo = '0x22222222222222222222222222222222';
    const uuidOne = '11111111-1111-1111-1111-111111111111';
    const uuidTwo = '22222222-2222-2222-2222-222222222222';

    const allowanceEntry = (
      spender: string,
      assetId: string,
      amount: BigNumber
    ): [unknown[], unknown] => [
      [
        createMockAccountId(address),
        createMockAccountId(spender),
        dsMockUtils.createMockAssetId(assetId),
      ],
      dsMockUtils.createMockBalance(amount),
    ];

    it('should return the allowances the Account has approved', async () => {
      dsMockUtils.createQueryMock('asset', 'allowances', {
        entries: [
          allowanceEntry(spenderOne, assetIdOne, new BigNumber(1000).times(10 ** 6)),
          allowanceEntry(spenderTwo, assetIdTwo, new BigNumber(50).times(10 ** 6)),
        ],
      });

      const allowanceAccount = new Account({ address }, context);

      const { data, next } = await allowanceAccount.getAllowances();

      expect(data).toHaveLength(2);

      expect(data[0]!.asset.id).toBe(uuidOne);
      expect(data[0]!.spender.address).toBe(spenderOne);
      expect(data[0]!.amount).toEqual(new BigNumber(1000));
      expect(data[0]!.unlimited).toBe(false);

      expect(data[1]!.asset.id).toBe(uuidTwo);
      expect(data[1]!.spender.address).toBe(spenderTwo);
      expect(data[1]!.amount).toEqual(new BigNumber(50));

      expect(next).toBeNull();
    });

    it('should flag an allowance the chain treats as unlimited', async () => {
      const max = new BigNumber(2).exponentiatedBy(128).minus(1);

      dsMockUtils.createQueryMock('asset', 'allowances', {
        entries: [allowanceEntry(spenderOne, assetIdOne, max)],
      });

      const allowanceAccount = new Account({ address }, context);

      const { data } = await allowanceAccount.getAllowances();

      expect(data[0]!.unlimited).toBe(true);
    });

    it('should return an empty set where the Account has approved nothing', async () => {
      dsMockUtils.createQueryMock('asset', 'allowances', { entries: [] });

      const allowanceAccount = new Account({ address }, context);

      const { data, next } = await allowanceAccount.getAllowances();

      expect(data).toEqual([]);
      expect(next).toBeNull();
    });

    it('should page the scan when pagination options are passed', async () => {
      dsMockUtils.createQueryMock('asset', 'allowances', {
        entries: [allowanceEntry(spenderOne, assetIdOne, new BigNumber(1000).times(10 ** 6))],
      });

      const allowanceAccount = new Account({ address }, context);

      const { data, next } = await allowanceAccount.getAllowances({ size: new BigNumber(1) });

      expect(data).toHaveLength(1);
      // a full page means there may be more, so the cursor stays live
      expect(next).not.toBeNull();
    });
  });

  describe('method: getCollections', () => {
    it('should return collections held by the Account', async () => {
      const rawAccountId = dsMockUtils.createMockAccountId(address);
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockReturnValue(rawAccountId);

      const assetId1 = '11111111-1111-1111-1111-111111111111';
      const assetId2 = '22222222-2222-2222-2222-222222222222';
      const rawAssetId1 = dsMockUtils.createMockAssetId(assetId1);
      const rawAssetId2 = dsMockUtils.createMockAssetId(assetId2);
      const rawNftId1 = dsMockUtils.createMockU64(new BigNumber(1));
      const rawStatus1 = 'someStatus1';
      const rawNftId2 = dsMockUtils.createMockU64(new BigNumber(2));
      const rawStatus2 = 'someStatus2';
      const rawNftId3 = dsMockUtils.createMockU64(new BigNumber(3));
      const rawNftId4 = dsMockUtils.createMockU64(new BigNumber(4));

      const asAssetIdSpy = jest.spyOn(utilsInternalModule, 'asAssetId');
      when(asAssetIdSpy).calledWith(assetId1, context).mockResolvedValue(assetId1);
      when(asAssetIdSpy).calledWith(assetId2, context).mockResolvedValue(assetId2);

      const stringToAssetIdSpy = jest.spyOn(utilsConversionModule, 'stringToAssetId');
      when(stringToAssetIdSpy).calledWith(assetId1, context).mockReturnValue(rawAssetId1);

      const meshNftOwnerStatusToNftOwnerStatusSpy = jest.spyOn(
        utilsConversionModule,
        'meshNftOwnerStatusToNftOwnerStatus'
      );
      when(meshNftOwnerStatusToNftOwnerStatusSpy)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .calledWith(rawStatus1 as any)
        .mockReturnValue(NftOwnerStatus.Owner);
      when(meshNftOwnerStatusToNftOwnerStatusSpy)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .calledWith(rawStatus2 as any)
        .mockReturnValue(NftOwnerStatus.OwnerLocked);

      const assetIdToStringSpy = jest.spyOn(utilsConversionModule, 'assetIdToString');
      when(assetIdToStringSpy).calledWith(rawAssetId1).mockReturnValue(assetId1);
      when(assetIdToStringSpy).calledWith(rawAssetId2).mockReturnValue(assetId2);

      const u64ToBigNumberSpy = jest.spyOn(utilsConversionModule, 'u64ToBigNumber');
      when(u64ToBigNumberSpy).calledWith(rawNftId1).mockReturnValue(new BigNumber(1));
      when(u64ToBigNumberSpy).calledWith(rawNftId2).mockReturnValue(new BigNumber(2));
      when(u64ToBigNumberSpy).calledWith(rawNftId3).mockReturnValue(new BigNumber(3));
      when(u64ToBigNumberSpy).calledWith(rawNftId4).mockReturnValue(new BigNumber(4));

      const nftHolderQueryMock = dsMockUtils.createQueryMock('nft', 'nftHolder');
      const entriesSpy = nftHolderQueryMock.entries;

      const allEntries = [
        tuple([rawAccountId, rawAssetId1, rawNftId1], rawStatus1),
        tuple([rawAccountId, rawAssetId1, rawNftId2], rawStatus2),
        tuple([rawAccountId, rawAssetId1, rawNftId3], rawStatus1),
        tuple([rawAccountId, rawAssetId2, rawNftId4], rawStatus1),
      ];

      const allEntryResults = allEntries.map(([keys, value], index) => [
        { args: keys, toHex: (): string => `key${index}` },
        value,
      ]);

      const assetId1EntryResults = allEntryResults.slice(0, 3);

      when(entriesSpy)
        .calledWith(rawAccountId)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockResolvedValue(allEntryResults as any);
      when(entriesSpy)
        .calledWith(rawAccountId, rawAssetId1)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .mockResolvedValue(assetId1EntryResults as any);

      // 1. Without passing specific collections
      let result = await account.getCollections();
      expect(result).toHaveLength(2);
      expect(result[0]!.collection.id).toEqual(assetId1);
      expect(result[0]!.free).toHaveLength(2);
      expect(result[0]!.free[0]!.id).toEqual(new BigNumber(1));
      expect(result[0]!.free[1]!.id).toEqual(new BigNumber(3));
      expect(result[0]!.locked).toHaveLength(1);
      expect(result[0]!.locked[0]!.id).toEqual(new BigNumber(2));
      expect(result[0]!.total).toEqual(new BigNumber(3));

      expect(result[1]!.collection.id).toEqual(assetId2);
      expect(result[1]!.free).toHaveLength(1);
      expect(result[1]!.free[0]!.id).toEqual(new BigNumber(4));
      expect(result[1]!.locked).toHaveLength(0);
      expect(result[1]!.total).toEqual(new BigNumber(1));

      // 2. Passing specific collections, naming one twice
      entriesSpy.mockClear();
      result = await account.getCollections({ collections: [assetId1, assetId1] });
      expect(result).toHaveLength(1);
      expect(result[0]!.collection.id).toEqual(assetId1);
      expect(result[0]!.total).toEqual(new BigNumber(3));
      expect(entriesSpy).toHaveBeenCalledTimes(1);
      expect(entriesSpy).toHaveBeenCalledWith(rawAccountId, rawAssetId1);
    });

    it('should return a collection whose every NFT held by the Account is locked', async () => {
      const rawAccountId = dsMockUtils.createMockAccountId(address);
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockReturnValue(rawAccountId);

      const assetId = '11111111-1111-1111-1111-111111111111';
      const rawAssetId = dsMockUtils.createMockAssetId(assetId);
      const rawNftId = dsMockUtils.createMockU64(new BigNumber(1));
      const rawStatus = 'someLockedStatus';

      jest.spyOn(utilsConversionModule, 'assetIdToString').mockReturnValue(assetId);
      jest.spyOn(utilsConversionModule, 'u64ToBigNumber').mockReturnValue(new BigNumber(1));
      jest
        .spyOn(utilsConversionModule, 'meshNftOwnerStatusToNftOwnerStatus')
        .mockReturnValue(NftOwnerStatus.OwnerLocked);

      const nftHolderQueryMock = dsMockUtils.createQueryMock('nft', 'nftHolder');
      nftHolderQueryMock.entries.mockResolvedValue([
        [{ args: [rawAccountId, rawAssetId, rawNftId] }, rawStatus],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ] as any);

      const result = await account.getCollections();

      expect(result).toHaveLength(1);
      expect(result[0]!.free).toEqual([]);
      expect(result[0]!.locked).toHaveLength(1);
      expect(result[0]!.locked[0]!.id).toEqual(new BigNumber(1));
      expect(result[0]!.total).toEqual(new BigNumber(1));
    });
  });

  describe('EVM address mapping', () => {
    const ss58Format = new BigNumber(42);

    const nativeAccountId = new Uint8Array(32).fill(1);
    const nativeAddress = encodeAddress(nativeAccountId, ss58Format.toNumber());
    const derivedEvmAddress = ethereumEncode(keccakAsU8a(nativeAccountId).subarray(12));

    const h160 = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';
    const ethAccountId = new Uint8Array(32);
    ethAccountId.set(hexToU8a(h160), 0);
    ethAccountId.set(new Uint8Array(12).fill(0xee), 20);
    const ethDerivedAddress = encodeAddress(ethAccountId, ss58Format.toNumber());

    beforeEach(() => {
      context = dsMockUtils.getContextInstance({ ss58Format });
    });

    describe('getter: evmAddress', () => {
      it('should return the hashed address for a native Account', () => {
        const nativeAccount = new Account({ address: nativeAddress }, context);

        expect(nativeAccount.evmAddress).toBe(derivedEvmAddress);
      });

      it('should return the padded Ethereum key for an Ethereum-derived Account', () => {
        const ethAccount = new Account({ address: ethDerivedAddress }, context);

        expect(ethAccount.evmAddress).toBe(ethereumEncode(hexToU8a(h160)));
        expect(ethAccount.evmAddress).toBe(ethAccount.ethAddress);
      });
    });

    describe('getter: ethAddress', () => {
      it('should return null for an Account that is not Ethereum-derived', () => {
        const nativeAccount = new Account({ address: nativeAddress }, context);

        expect(nativeAccount.ethAddress).toBeNull();
      });

      it('should return the controlling Ethereum address for an Ethereum-derived Account', () => {
        const ethAccount = new Account({ address: ethDerivedAddress }, context);

        expect(ethAccount.ethAddress).toBe(ethereumEncode(hexToU8a(h160)));
      });
    });

    describe('method: getTransactionHistory', () => {
      it('should read the extrinsics an Ethereum-derived Account signed', async () => {
        // the indexer records a `revive.eth_transact` under its signer's 0xEE padded address
        const ethAccount = new Account({ address: ethDerivedAddress }, context);

        dsMockUtils.createApolloQueryMock(
          extrinsicsByArgs(
            { address: ethDerivedAddress },
            undefined,
            undefined,
            ExtrinsicsOrderBy.IdDesc
          ),
          {
            extrinsics: {
              totalCount: 1,
              nodes: [
                {
                  blockId: '0000000005',
                  extrinsicIdx: 0,
                  address: ethDerivedAddress,
                  moduleId: ModuleIdEnum.Revive,
                  callId: CallIdEnum.EthTransact,
                  args: {},
                  success: 1,
                  specVersionId: 8002000,
                  extrinsicHash: '0xhash',
                  block: { hash: '0xblockHash', datetime: '2026-01-01T00:00:00' },
                },
              ],
            },
          }
        );

        const result = await ethAccount.getTransactionHistory();

        expect(result.count).toEqual(new BigNumber(1));
        expect(result.data[0]).toMatchObject({
          blockNumber: new BigNumber(5),
          address: ethDerivedAddress,
          success: true,
        });
      });
    });

    describe('method: getTypeInfo', () => {
      it('should report an Ethereum-derived Account as an Ethereum key', async () => {
        dsMockUtils.createQueryMock('identity', 'keyRecords', { returnValue: createMockOption() });
        dsMockUtils.createQueryMock('multiSig', 'multiSigSignsRequired', {
          returnValue: createMockU64(new BigNumber(0)),
        });

        (context.polymeshApi.queryMulti as unknown as jest.Mock).mockResolvedValue([
          createMockOption(),
          createMockU64(new BigNumber(0)),
        ]);

        const ethAccount = new Account({ address: ethDerivedAddress }, context);

        const result = await ethAccount.getTypeInfo();

        expect(result).toEqual({
          keyType: AccountKeyType.Ethereum,
          relation: AccountIdentityRelation.Unassigned,
        });
      });
    });

    describe('method: getEvmAddressDetails', () => {
      it('should report a native Account as unmapped, with the fallback Account that is credited', async () => {
        const originalAccountMock = dsMockUtils.createQueryMock('revive', 'originalAccount', {
          returnValue: createMockOption(),
        });

        const nativeAccount = new Account({ address: nativeAddress }, context);

        const result = await nativeAccount.getEvmAddressDetails();

        expect(originalAccountMock).toHaveBeenCalledWith(derivedEvmAddress);
        expect(result.address).toBe(derivedEvmAddress);
        expect(result.type).toBe(EvmAddressType.Derived);
        expect(result.isMapped).toBe(false);
        expect(result.fallbackAccount?.address).toBe(
          ss58FromEthAddress(derivedEvmAddress, ss58Format)
        );
      });

      it('should report a native Account as mapped once it has an entry', async () => {
        dsMockUtils.createQueryMock('revive', 'originalAccount', {
          returnValue: createMockOption(createMockAccountId(nativeAddress)),
        });

        const nativeAccount = new Account({ address: nativeAddress }, context);

        const result = await nativeAccount.getEvmAddressDetails();

        expect(result.address).toBe(derivedEvmAddress);
        expect(result.type).toBe(EvmAddressType.Derived);
        expect(result.isMapped).toBe(true);
      });

      it('should still report the fallback Account once mapped, since mapping does not move funds sent beforehand', async () => {
        dsMockUtils.createQueryMock('revive', 'originalAccount', {
          returnValue: createMockOption(createMockAccountId(nativeAddress)),
        });

        const nativeAccount = new Account({ address: nativeAddress }, context);

        const result = await nativeAccount.getEvmAddressDetails();

        expect(result.isMapped).toBe(true);
        expect(result.fallbackAccount?.address).toBe(
          ss58FromEthAddress(derivedEvmAddress, ss58Format)
        );
      });

      it('should report an Ethereum-derived Account as natively mapped without hitting the chain', async () => {
        const originalAccountMock = dsMockUtils.createQueryMock('revive', 'originalAccount', {
          returnValue: createMockOption(),
        });

        const ethAccount = new Account({ address: ethDerivedAddress }, context);

        const result = await ethAccount.getEvmAddressDetails();

        expect(result).toEqual({
          address: ethereumEncode(hexToU8a(h160)),
          type: EvmAddressType.Native,
          isMapped: true,
          fallbackAccount: null,
        });
        // the chain strips the padding, so there is no stored mapping to look up
        expect(originalAccountMock).not.toHaveBeenCalled();
      });
    });
  });

  describe('method: getAssetBalancesPage & getCollectionsPage', () => {
    const assetIds = ['0x11111111111181118111111111111111', '0x22222222222282228222222222222222'];
    const paging = { size: new BigNumber(2) };
    const rawHolder = dsMockUtils.createMockAccountId(DUMMY_ACCOUNT_ID);
    const rawAssetIds = assetIds.map(assetId => dsMockUtils.createMockAssetId(assetId));
    const balance = (amount: number): Balance =>
      dsMockUtils.createMockBalance(new BigNumber(amount).shiftedBy(6));

    let subject: Account;

    beforeEach(() => {
      // earlier tests leave these mocked
      (
        [
          'balanceToBigNumber',
          'assetIdToString',
          'u64ToBigNumber',
          'meshNftOwnerStatusToNftOwnerStatus',
        ] as const
      ).forEach(name => jest.spyOn(utilsConversionModule, name).mockRestore());
      subject = new Account({ address: DUMMY_ACCOUNT_ID }, context);
      jest.spyOn(utilsConversionModule, 'stringToAccountId').mockReturnValue(rawHolder);
    });

    it('should read the locked and frozen amounts of the page alone', async () => {
      dsMockUtils.createQueryMock('asset', 'assetBalance', {
        entries: [
          tuple([rawHolder, rawAssetIds[0]], balance(100)),
          tuple([rawHolder, rawAssetIds[1]], balance(7)),
        ],
      });
      const lockedMock = dsMockUtils.createQueryMock('asset', 'lockedBalance', {
        multi: [balance(30), balance(0)],
      });
      dsMockUtils.createQueryMock('asset', 'frozenBalance', { multi: [balance(20), balance(0)] });

      const { data, next } = await subject.getAssetBalancesPage(paging);

      expect(
        data.map(({ total, locked, frozen, free }) => [+total, +locked, +frozen, +free])
      ).toEqual([
        [100, 30, 20, 50],
        [7, 0, 0, 7],
      ]);
      expect(lockedMock.multi.mock.calls[0][0]).toHaveLength(2);
      // the page is full, so there may be more
      expect(next).not.toBeNull();
    });

    it('should return nothing as frozen on a chain that cannot freeze', async () => {
      dsMockUtils.createQueryMock('asset', 'assetBalance', {
        entries: [tuple([rawHolder, rawAssetIds[0]], balance(100))],
      });
      dsMockUtils.createQueryMock('asset', 'lockedBalance', { multi: [balance(30)] });

      const { data } = await subject.getAssetBalancesPage(paging);

      expect(data.map(({ frozen, free }) => [+frozen, +free])).toEqual([[0, 70]]);
    });

    it('should read nothing more for an empty page', async () => {
      const balancesMock = dsMockUtils.createQueryMock('asset', 'assetBalance', { entries: [] });
      dsMockUtils.createQueryMock('asset', 'lockedBalance', { multi: [] });
      const nftsMock = dsMockUtils.createQueryMock('nft', 'nftHolder', { entries: [] });

      expect(await subject.getAssetBalancesPage(paging)).toEqual({ data: [], next: null });
      expect(await subject.getCollectionsPage(paging)).toEqual({ data: [], next: null });
      expect(balancesMock.entriesPaged).toHaveBeenCalledTimes(1);
      expect(nftsMock.entriesPaged).toHaveBeenCalledTimes(1);
    });

    it('should group the NFTs of the page by collection', async () => {
      const held = [
        [0, 1],
        [0, 2],
        [1, 1],
      ] as const;
      const rawId = (id: number): u64 => dsMockUtils.createMockU64(new BigNumber(id));
      dsMockUtils.createQueryMock('nft', 'nftHolder', {
        entries: held.map(([asset, id], index) =>
          tuple(
            [rawHolder, rawAssetIds[asset]!, rawId(id)],
            dsMockUtils.createMockNftOwnerStatus(
              index === 1 ? NftOwnerStatus.OwnerLocked : NftOwnerStatus.Owner
            )
          )
        ),
      });

      const { data } = await subject.getCollectionsPage({ size: new BigNumber(5) });

      expect(
        data.map(({ free, locked, total }) => [
          free.map(({ id }) => +id),
          locked.map(({ id }) => +id),
          +total,
        ])
      ).toEqual([
        [[1], [2], 2],
        [[1], [], 1],
      ]);
    });
  });

  describe('method: getNftApprovals & getReceivedApprovals', () => {
    const assetId = '0x12341234123412341234123412341234';
    const event = (blockId: number): unknown => ({
      eventIdx: 1,
      block: { blockId, hash: '0x05', datetime: '2026-01-01T00:00:00' },
    });
    const token = (id: number): Record<string, unknown> => ({
      id: `${assetId}/000000000${id}`,
      assetId,
      ownerId: 'owner',
      spenderId: 'spender',
      updatedEvent: event(id),
    });

    it('should list the NFTs approved, with when and to whom', async () => {
      dsMockUtils.createApolloQueryMock(nftApprovalsQuery(address), {
        nftApprovals: { totalCount: 1, nodes: [token(7)] },
      });

      const { data, next, count } = await account.getNftApprovals();

      expect(data[0]!.nft.id).toEqual(new BigNumber(7));
      expect(data[0]!.nft.collection.id).toBe('12341234-1234-1234-1234-123412341234');
      expect(data[0]!.spender.address).toBe('spender');
      expect(data[0]!.approvedAt.blockNumber).toEqual(new BigNumber(7));
      expect(next).toBeNull();
      expect(count).toEqual(new BigNumber(1));
    });

    it('should list a page across the three kinds of approval', async () => {
      const page = {
        spenderId: address,
        allowanceSize: 1,
        allowanceStart: 1,
        nftSize: 2,
        nftStart: 0,
        operatorSize: 1,
        operatorStart: 0,
      };
      const counts = dsMockUtils.createApolloQueryMock(receivedApprovalCountsQuery(address), {
        assetAllowances: { totalCount: 2 },
        nftApprovals: { totalCount: 2 },
        nftOperatorApprovals: { totalCount: 3 },
      });
      const operator = { assetId, ownerId: 'owner', createdEvent: event(1) };

      when(counts)
        .calledWith(receivedApprovalsQuery(page))
        .mockResolvedValue({
          data: {
            assetAllowances: {
              nodes: [
                {
                  assetId,
                  ownerId: 'owner',
                  amount: '5000000',
                  totalSpent: '1000000',
                  approvedEvent: event(6),
                },
              ],
            },
            nftApprovals: { nodes: [token(4), token(3)] },
            nftOperatorApprovals: { nodes: [operator] },
          },
        });

      const { data, next, count } = await account.getReceivedApprovals({
        size: new BigNumber(4),
        start: new BigNumber(1),
      });

      expect(data.map(({ type, owner }) => [type, owner.address])).toEqual([
        [ReceivedApprovalType.Allowance, 'owner'],
        [ReceivedApprovalType.Token, 'owner'],
        [ReceivedApprovalType.Token, 'owner'],
        [ReceivedApprovalType.Operator, 'owner'],
      ]);
      expect(data.map(({ approvedAt }) => approvedAt.blockNumber.toNumber())).toEqual([6, 4, 3, 1]);
      expect(data[0]).toEqual(
        expect.objectContaining({
          amount: new BigNumber(5),
          totalSpent: new BigNumber(1),
          unlimited: false,
        })
      );
      expect(next).toEqual(new BigNumber(5));
      expect(count).toEqual(new BigNumber(7));
    });

    it('should read no more than the middleware returns at once, so that no page leaves any out', async () => {
      const allowances = Array.from({ length: 100 }, () => ({
        assetId,
        ownerId: 'owner',
        amount: '5000000',
        totalSpent: '0',
        approvedEvent: event(1),
      }));
      const mock = dsMockUtils.createApolloQueryMock(receivedApprovalCountsQuery(address), {
        assetAllowances: { totalCount: 150 },
        nftApprovals: { totalCount: 50 },
        nftOperatorApprovals: { totalCount: 0 },
      });

      when(mock)
        .calledWith(
          receivedApprovalsQuery({
            spenderId: address,
            allowanceSize: 100,
            allowanceStart: 0,
            nftSize: 1,
            nftStart: 0,
            operatorSize: 1,
            operatorStart: 0,
          })
        )
        .mockResolvedValue({
          data: {
            assetAllowances: { nodes: allowances },
            nftApprovals: { nodes: [token(4)] },
            nftOperatorApprovals: { nodes: [] },
          },
        });

      const { data, next } = await account.getReceivedApprovals({ size: new BigNumber(200) });

      expect(data).toHaveLength(100);
      expect(data.every(({ type }) => type === ReceivedApprovalType.Allowance)).toBe(true);
      expect(next).toEqual(new BigNumber(100));
    });

    it('should leave out a kind of approval that the page does not reach', async () => {
      const operator = { assetId, ownerId: 'owner', createdEvent: event(1) };
      const counts = dsMockUtils.createApolloQueryMock(receivedApprovalCountsQuery(address), {
        assetAllowances: { totalCount: 1 },
        nftApprovals: { totalCount: 1 },
        nftOperatorApprovals: { totalCount: 1 },
      });

      // the middleware takes a size of 0 as no limit
      when(counts)
        .calledWith(
          receivedApprovalsQuery({
            spenderId: address,
            allowanceSize: 1,
            allowanceStart: 1,
            nftSize: 1,
            nftStart: 0,
            operatorSize: 1,
            operatorStart: 0,
          })
        )
        .mockResolvedValue({
          data: {
            assetAllowances: { nodes: [] },
            nftApprovals: { nodes: [token(4)] },
            nftOperatorApprovals: { nodes: [operator] },
          },
        });

      const { data, next } = await account.getReceivedApprovals({
        size: new BigNumber(1),
        start: new BigNumber(1),
      });

      expect(data.map(({ type }) => type)).toEqual([ReceivedApprovalType.Token]);
      expect(next).toEqual(new BigNumber(2));
    });

    it('should return an empty page when nothing was approved', async () => {
      const none = { totalCount: 0, nodes: [] };
      const mock = dsMockUtils.createApolloQueryMock(receivedApprovalCountsQuery(address), {
        assetAllowances: none,
        nftApprovals: none,
        nftOperatorApprovals: none,
      });

      mock.mockResolvedValue({
        data: { assetAllowances: none, nftApprovals: none, nftOperatorApprovals: none },
      });

      expect(await account.getReceivedApprovals()).toEqual({
        data: [],
        next: null,
        count: new BigNumber(0),
      });
    });
  });
});
