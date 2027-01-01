import { Balance } from '@polkadot/types/interfaces';
import {
  PolymeshPrimitivesPosRatio,
  PolymeshPrimitivesProtocolFeeProtocolOp,
} from '@polkadot/types/lookup';
import BigNumber from 'bignumber.js';
import { when } from 'jest-when';

import { Context, Procedure } from '~/internal';
import {
  dsMockUtils,
  entityMockUtils,
  polymeshTransactionMockUtils,
  procedureMockUtils,
} from '~/testUtils/mocks';
import { MockContext } from '~/testUtils/mocks/dataSources';
import { Role, RoleType, TxTag, TxTags } from '~/types';
import { BatchTransactionSpec, ProcedureAuthorization, TransactionSpec } from '~/types/internal';
import * as utilsConversionModule from '~/utils/conversion';

jest.mock(
  '~/base/PolymeshTransaction',
  require('~/testUtils/mocks/polymeshTransaction').mockPolymeshTransactionModule(
    '~/base/PolymeshTransaction'
  )
);
jest.mock(
  '~/base/PolymeshTransactionBatch',
  require('~/testUtils/mocks/polymeshTransaction').mockPolymeshTransactionBatchModule(
    '~/base/PolymeshTransactionBatch'
  )
);

const ticker = 'MY_ASSET';
const secondaryAccounts = ['0x1', '0x2'];
const procArgs = {
  ticker,
  secondaryAccounts,
};
const returnValue = 'good';

describe('Procedure class', () => {
  let context: MockContext;

  beforeAll(() => {
    dsMockUtils.initMocks();
    entityMockUtils.initMocks();
    procedureMockUtils.initMocks();
    polymeshTransactionMockUtils.initMocks();
  });

  beforeEach(() => {
    context = dsMockUtils.getContextInstance();
  });

  afterEach(() => {
    dsMockUtils.reset();
    entityMockUtils.reset();
    procedureMockUtils.reset();
    polymeshTransactionMockUtils.mockReset();
  });

  afterAll(() => {
    dsMockUtils.cleanup();
    procedureMockUtils.cleanup();
  });

  describe('method: checkAuthorization', () => {
    it('should return whether the current user has sufficient authorization to run the procedure', async () => {
      const prepareFunc = jest.fn();
      const authFunc = jest.fn();
      const authorization: ProcedureAuthorization = {
        roles: true,
        permissions: true,
      };
      authFunc.mockResolvedValue(authorization);
      let procedure = new Procedure(prepareFunc, authFunc);

      const args = 'args';

      let result = await procedure.checkAuthorization(args, context);
      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });

      context = dsMockUtils.getContextInstance({
        checkRoles: {
          result: false,
          missingRoles: [{ type: RoleType.TickerOwner, ticker: 'ticker' }],
        },
        checkPermissions: {
          result: false,
          missingPermissions: {
            assets: null,
            portfolios: null,
            transactions: null,
          },
        },
      });
      authFunc.mockResolvedValue({
        roles: [{ type: RoleType.TickerOwner, ticker: 'ticker' }],
        permissions: {
          assets: null,
          portfolios: null,
          transactions: null,
        },
      });

      result = await procedure.checkAuthorization(args, context);
      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: {
          result: false,
          missingPermissions: {
            assets: null,
            portfolios: null,
            transactions: null,
          },
        },
        roles: { result: false, missingRoles: [{ type: RoleType.TickerOwner, ticker: 'ticker' }] },
        accountFrozen: false,
        noIdentity: false,
      });

      // should skip signer permissions check
      result = await procedure.checkAuthorization(args, context, {
        skipChecks: {
          signerPermissions: true,
          roles: true,
        },
      });

      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });

      context = dsMockUtils.getContextInstance({ hasAssetPermissions: true });
      authFunc.mockResolvedValue({
        roles: [{ type: RoleType.TickerOwner, ticker: 'ticker' }],
        permissions: {
          assets: [entityMockUtils.getFungibleAssetInstance({ ticker: 'SOME_TICKER' })],
          portfolios: null,
          transactions: [TxTags.asset.Redeem],
        },
      });

      result = await procedure.checkAuthorization(args, context);
      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });

      authFunc.mockResolvedValue({
        roles: [{ type: RoleType.TickerOwner, ticker: 'ticker' }],
        permissions: {
          assets: [entityMockUtils.getFungibleAssetInstance({ ticker: 'SOME_TICKER' })],
          portfolios: null,
          transactions: [TxTags.asset.Redeem],
        },
        agentPermissions: 'Some Message',
        signerPermissions: 'Another Message',
      });

      result = await procedure.checkAuthorization(args, context);
      expect(result).toEqual({
        agentPermissions: {
          result: false,
          message: 'Some Message',
        },
        signerPermissions: { result: false, message: 'Another Message' },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });

      result = await procedure.checkAuthorization(args, context, {
        skipChecks: {
          agentPermissions: true,
          signerPermissions: true,
        },
      });

      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });

      authFunc.mockResolvedValue({
        roles: [{ type: RoleType.TickerOwner, ticker: 'ticker' }],
        signerPermissions: {
          assets: [entityMockUtils.getFungibleAssetInstance({ ticker: 'SOME_TICKER' })],
          portfolios: null,
          transactions: [TxTags.asset.Redeem],
        },
        agentPermissions: {
          assets: [entityMockUtils.getFungibleAssetInstance({ ticker: 'SOME_TICKER' })],
          portfolios: null,
          transactions: [TxTags.asset.Redeem],
        },
      });

      result = await procedure.checkAuthorization(args, context);
      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });

      authFunc.mockResolvedValue({
        roles: [{ type: RoleType.TickerOwner, ticker: 'ticker' }],
        permissions: {
          assets: [entityMockUtils.getFungibleAssetInstance({ ticker: 'SOME_TICKER' })],
          portfolios: null,
        },
      });

      result = await procedure.checkAuthorization(args, context);
      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });

      context = dsMockUtils.getContextInstance();
      context.getSigningAccount.mockReturnValue(
        entityMockUtils.getAccountInstance({
          getIdentity: null,
          isFrozen: true,
        })
      );

      result = await procedure.checkAuthorization(args, context);
      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: false, missingRoles: [{ type: RoleType.TickerOwner, ticker: 'ticker' }] },
        accountFrozen: true,
        noIdentity: true,
      });

      result = await procedure.checkAuthorization(args, context, {
        skipChecks: {
          roles: true,
          identity: true,
          accountFrozen: true,
        },
      });
      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });

      context.getSigningAccount.mockReturnValue(
        entityMockUtils.getAccountInstance({
          getIdentity: null,
          isFrozen: false,
        })
      );
      procedure = new Procedure(prepareFunc, { permissions: true, roles: true });

      result = await procedure.checkAuthorization(args, context);
      expect(result).toEqual({
        agentPermissions: { result: true },
        signerPermissions: { result: true },
        roles: { result: true },
        accountFrozen: false,
        noIdentity: false,
      });
    });

    it('should only check whether the Account is frozen if the procedure acts for its Identity', async () => {
      const isFrozen = jest.fn().mockResolvedValue(true);
      const account = entityMockUtils.getAccountInstance();
      context.getSigningAccount.mockReturnValue({
        ...account,
        isFrozen,
      } as unknown as ReturnType<typeof context.getSigningAccount>);

      const isReportedFrozen = async (authorization: ProcedureAuthorization): Promise<boolean> => {
        const { accountFrozen } = await new Procedure<void, void>(
          jest.fn(),
          authorization
        ).checkAuthorization(undefined, context);

        return accountFrozen;
      };

      await expect(isReportedFrozen({ permissions: true })).resolves.toBe(false);
      await expect(isReportedFrozen({ signerPermissions: true })).resolves.toBe(false);
      expect(isFrozen).not.toHaveBeenCalled();

      await expect(isReportedFrozen({})).resolves.toBe(true);
      await expect(isReportedFrozen({ roles: true })).resolves.toBe(true);
      await expect(
        isReportedFrozen({ permissions: true, signerPermissions: { transactions: [] } })
      ).resolves.toBe(true);
    });

    it('should throw an error if the Procedure requires permissions over more than one Asset', () => {
      const prepareFunc = jest.fn();
      const authFunc = jest.fn();
      authFunc.mockResolvedValue({
        permissions: {
          assets: [
            entityMockUtils.getFungibleAssetInstance({ ticker: 'SOME_TICKER' }),
            entityMockUtils.getFungibleAssetInstance({ ticker: 'OTHER_TICKER' }),
          ],
          transactions: [TxTags.asset.Freeze],
        },
      });
      const procedure = new Procedure(prepareFunc, authFunc);

      const args = 'args';

      return expect(procedure.checkAuthorization(args, context)).rejects.toThrow(
        'Procedures cannot require permissions for more than one Asset. Please contact the Polymesh team'
      );
    });
  });

  describe('method: prepare', () => {
    let posRatioToBigNumberSpy: jest.SpyInstance<BigNumber, [PolymeshPrimitivesPosRatio]>;
    let balanceToBigNumberSpy: jest.SpyInstance<BigNumber, [Balance]>;
    let txTagToProtocolOpSpy: jest.SpyInstance<
      PolymeshPrimitivesProtocolFeeProtocolOp,
      [TxTag, Context]
    >;
    let txTags: TxTag[];
    let fees: BigNumber[];
    let rawCoefficient: PolymeshPrimitivesPosRatio;
    let rawFees: Balance[];
    let numerator: BigNumber;
    let denominator: BigNumber;
    let coefficient: BigNumber;

    beforeAll(() => {
      posRatioToBigNumberSpy = jest.spyOn(utilsConversionModule, 'posRatioToBigNumber');
      balanceToBigNumberSpy = jest.spyOn(utilsConversionModule, 'balanceToBigNumber');
      txTagToProtocolOpSpy = jest.spyOn(utilsConversionModule, 'txTagToProtocolOp');
      txTags = [TxTags.asset.RegisterUniqueTicker, TxTags.identity.CddRegisterDid];
      fees = [new BigNumber(250), new BigNumber(0)];
      numerator = new BigNumber(7);
      denominator = new BigNumber(3);
      rawCoefficient = dsMockUtils.createMockPosRatio(numerator, denominator);
      rawFees = fees.map(dsMockUtils.createMockBalance);
      coefficient = new BigNumber(numerator).dividedBy(new BigNumber(denominator));
    });

    beforeEach(() => {
      dsMockUtils.createQueryMock('protocolFee', 'coefficient', {
        returnValue: rawCoefficient,
      });
      when(dsMockUtils.createQueryMock('protocolFee', 'baseFees'))
        .calledWith('AssetRegisterUniqueTicker')
        .mockResolvedValue(rawFees[0]);
      when(dsMockUtils.createQueryMock('protocolFee', 'baseFees'))
        .calledWith('IdentityRegisterDid')
        .mockResolvedValue(rawFees[1]);

      when(posRatioToBigNumberSpy).calledWith(rawCoefficient).mockReturnValue(coefficient);
      txTags.forEach(txTag =>
        when(txTagToProtocolOpSpy)
          .calledWith(txTag, context)
          .mockReturnValue(txTag as unknown as PolymeshPrimitivesProtocolFeeProtocolOp)
      );

      rawFees.forEach((rawFee, index) =>
        when(balanceToBigNumberSpy).calledWith(rawFee).mockReturnValue(new BigNumber(fees[index]!))
      );
    });

    it('should pass the submission options through to the transaction', async () => {
      const tx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

      const func = function (
        this: Procedure<typeof procArgs, string>,
        args: typeof procArgs
      ): Promise<TransactionSpec<string, [string]>> {
        return Promise.resolve({
          transaction: tx,
          args: [args.ticker],
          resolver: returnValue,
        });
      };

      const submission = { broadcastTimeout: 30000, watchTimeout: 60000 };

      await new Procedure(func).prepare({ args: procArgs }, context, {
        signingAccount: entityMockUtils.getAccountInstance(),
        submission,
      });

      expect(polymeshTransactionMockUtils.getTransactionConstructorMock()).toHaveBeenCalledWith(
        expect.objectContaining({ submission }),
        expect.anything()
      );
    });

    it('should leave the submission options undefined when none are given', async () => {
      const tx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

      const func = function (
        this: Procedure<typeof procArgs, string>,
        args: typeof procArgs
      ): Promise<TransactionSpec<string, [string]>> {
        return Promise.resolve({
          transaction: tx,
          args: [args.ticker],
          resolver: returnValue,
        });
      };

      await new Procedure(func).prepare({ args: procArgs }, context, {
        signingAccount: entityMockUtils.getAccountInstance(),
      });

      expect(polymeshTransactionMockUtils.getTransactionConstructorMock()).toHaveBeenCalledWith(
        expect.objectContaining({ submission: undefined }),
        expect.anything()
      );
    });

    it('should pass the MultiSig proposal options on to the transaction', async () => {
      const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const multiSigOpts = { expiry: new Date() };

      const proc = new Procedure<typeof procArgs, string>(() =>
        Promise.resolve({ transaction, args: [ticker], resolver: returnValue })
      );

      await proc.prepare({ args: procArgs }, context, { multiSigOpts });

      expect(polymeshTransactionMockUtils.getTransactionConstructorMock()).toHaveBeenLastCalledWith(
        expect.objectContaining({ multiSigOpts }),
        expect.anything()
      );
    });

    describe('when the procedure returns MultiSig proposal options', () => {
      const returned = { expiry: new Date('2050-01-01') };
      const given = { expiry: new Date('2060-01-01') };

      it.each([
        ['use them if it is given none', {}, returned],
        ['use them if it is given no expiry', { multiSigOpts: {} }, returned],
        ['use the expiry it is given instead', { multiSigOpts: given }, given],
      ])('should %s', async (_description, opts, multiSigOpts) => {
        const transaction = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
        const proc = new Procedure<typeof procArgs, string>(() =>
          Promise.resolve({
            transaction,
            args: [ticker],
            resolver: returnValue,
            multiSigOpts: returned,
          })
        );

        await proc.prepare({ args: procArgs }, context, opts);

        expect(
          polymeshTransactionMockUtils.getTransactionConstructorMock()
        ).toHaveBeenLastCalledWith(expect.objectContaining({ multiSigOpts }), expect.anything());
      });
    });

    it('should prepare and return a transaction spec with the corresponding transactions, arguments, fees and return value', async () => {
      const tx1 = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');
      const tx2 = dsMockUtils.createTxMock('identity', 'cddRegisterDid');

      const func1 = function (
        this: Procedure<typeof procArgs, string>,
        args: typeof procArgs
      ): Promise<BatchTransactionSpec<string, [[string], [string[]]]>> {
        return Promise.resolve({
          transactions: [
            { transaction: tx1, args: [args.ticker] },
            { transaction: tx2, args: [args.secondaryAccounts] },
          ],
          resolver: returnValue,
        });
      };

      const proc1 = new Procedure(func1);

      const transaction = await proc1.prepare({ args: procArgs }, context, {
        signingAccount: entityMockUtils.getAccountInstance(),
        nonce: new BigNumber(15),
      });

      const batchConstructorMock =
        polymeshTransactionMockUtils.getTransactionBatchConstructorMock();

      expect(transaction).toMatchObject({
        transactions: [
          { transaction: tx1, args: [ticker] },
          { transaction: tx2, args: [secondaryAccounts] },
        ],
      });

      expect(batchConstructorMock).toHaveBeenCalledWith(
        expect.objectContaining({
          transactions: expect.objectContaining([
            expect.objectContaining({ transaction: tx1, args: [ticker] }),
            expect.objectContaining({ transaction: tx2, args: [secondaryAccounts] }),
          ]),
        }),
        { ...context, signingAddress: 'someAddress', nonce: new BigNumber(15) }
      );
      expect(context.setSigningAddress).toHaveBeenCalledWith('someAddress');
      expect(context.setNonce).toHaveBeenCalledWith(new BigNumber(15));

      const func2 = function (
        this: Procedure<typeof procArgs, string>,
        args: typeof procArgs
      ): Promise<TransactionSpec<string, [string]>> {
        return Promise.resolve({
          transaction: tx1,
          args: [args.ticker],
          resolver: returnValue,
        });
      };

      const proc2 = new Procedure(func2);

      const transaction2 = await proc2.prepare({ args: procArgs }, context, {
        signingAccount: entityMockUtils.getAccountInstance(),
      });

      const constructorMock = polymeshTransactionMockUtils.getTransactionConstructorMock();

      expect(transaction2).toMatchObject({
        transaction: tx1,
        args: [ticker],
      });
      expect(constructorMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: tx1, args: [ticker] }),
        {
          ...context,
          signingAddress: 'someAddress',
          nonce: new BigNumber(-1),
        }
      );
      expect(context.setSigningAddress).toHaveBeenCalledWith('someAddress');

      const func3 = function (
        this: Procedure<typeof procArgs, string>,
        args: typeof procArgs
      ): Promise<BatchTransactionSpec<string, [[string]]>> {
        return Promise.resolve({
          transactions: [{ transaction: tx1, args: [args.ticker] }],
          resolver: returnValue,
        });
      };

      const proc3 = new Procedure(func3);

      const transaction3 = await proc3.prepare({ args: procArgs }, context, {
        signingAccount: entityMockUtils.getAccountInstance(),
        nonce: () => new BigNumber(10),
      });

      expect(transaction3).toMatchObject({
        transaction: tx1,
        args: [ticker],
      });
      expect(constructorMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: tx1, args: [ticker] }),
        {
          ...context,
          signingAddress: 'someAddress',
          nonce: new BigNumber(10),
        }
      );
      expect(context.setSigningAddress).toHaveBeenCalledWith('someAddress');
      expect(context.setNonce).toHaveBeenCalledWith(new BigNumber(10));

      constructorMock.mockReset();

      const nonce = (): Promise<BigNumber> => Promise.resolve(new BigNumber(15));

      await proc3.prepare({ args: procArgs }, context, {
        signingAccount: entityMockUtils.getAccountInstance(),
        nonce,
      });

      expect(constructorMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: tx1, args: [ticker] }),
        {
          ...context,
          signingAddress: 'someAddress',
          nonce: new BigNumber(15),
        }
      );

      expect(context.setNonce).toHaveBeenCalledWith(new BigNumber(15));

      constructorMock.mockReset();

      await proc3.prepare({ args: procArgs }, context, {
        signingAccount: entityMockUtils.getAccountInstance(),
        nonce: Promise.resolve(new BigNumber(12)),
      });

      expect(constructorMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: tx1, args: [ticker] }),
        {
          ...context,
          signingAddress: 'someAddress',
          nonce: new BigNumber(12),
        }
      );

      expect(context.setNonce).toHaveBeenCalledWith(new BigNumber(12));
    });

    it('should detect when signer is a MultiSig signer', async () => {
      const tx = dsMockUtils.createTxMock('asset', 'registerUniqueTicker');

      const constructorMock = polymeshTransactionMockUtils.getTransactionConstructorMock();

      const func = function (
        this: Procedure<typeof procArgs, string>,
        args: typeof procArgs
      ): Promise<BatchTransactionSpec<string, [[string]]>> {
        return Promise.resolve({
          transactions: [{ transaction: tx, args: [args.ticker] }],
          resolver: returnValue,
        });
      };

      const proc = new Procedure(func);

      await proc.prepare({ args: procArgs }, context, {
        signingAccount: entityMockUtils.getAccountInstance({
          getMultiSig: entityMockUtils.getMultiSigInstance({ address: 'someMultiSigAddress' }),
        }),
        nonce: Promise.resolve(new BigNumber(12)),
      });

      expect(constructorMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: tx, args: [ticker] }),
        {
          ...context,
          signingAddress: 'someAddress',
          nonce: new BigNumber(12),
        }
      );
    });

    describe('option: actAsSigningKey', () => {
      const multiSig = (): ReturnType<typeof entityMockUtils.getMultiSigInstance> =>
        entityMockUtils.getMultiSigInstance({ address: 'someMultiSigAddress' });

      const getProcedure = (
        tx: ReturnType<typeof dsMockUtils.createTxMock>,
        authorization: ProcedureAuthorization = { permissions: true }
      ): Procedure<void, void> =>
        new Procedure<void, void>(
          () => Promise.resolve({ transaction: tx, args: [], resolver: undefined }),
          authorization
        );

      const lastSpec = (): unknown =>
        polymeshTransactionMockUtils.getTransactionConstructorMock().mock.lastCall[0];

      const lastContext = (): unknown =>
        polymeshTransactionMockUtils.getTransactionConstructorMock().mock.lastCall[1];

      it('should prepare a MultiSig signer to send the transaction itself', async () => {
        const signingAccount = entityMockUtils.getAccountInstance({ getMultiSig: multiSig() });
        const proc = getProcedure(dsMockUtils.createTxMock('staking', 'chill'));

        await proc.prepare({ args: undefined }, context, { signingAccount, actAsSigningKey: true });

        expect(lastContext()).toHaveProperty('actsAsSigningKey', true);
        expect(lastSpec()).toEqual(
          expect.objectContaining({ multiSig: null, actsAsSigningKey: true })
        );

        // the copy of the Context may come from one that was used with the option
        await proc.prepare({ args: undefined }, context, { signingAccount });

        expect(lastContext()).toHaveProperty('actsAsSigningKey', false);
        expect(lastSpec()).toEqual(
          expect.objectContaining({
            multiSig: expect.objectContaining({ address: 'someMultiSigAddress' }),
            actsAsSigningKey: false,
          })
        );
      });

      it('should have no effect if the signer is not a MultiSig signer', async () => {
        const proc = getProcedure(dsMockUtils.createTxMock('asset', 'freeze'));

        await proc.prepare({ args: undefined }, context, {
          signingAccount: entityMockUtils.getAccountInstance({ getMultiSig: null }),
          actAsSigningKey: true,
        });

        expect(lastSpec()).toEqual(
          expect.objectContaining({ multiSig: null, actsAsSigningKey: false })
        );
      });

      it('should allow voting on a proposal, which a signer always does itself', async () => {
        const signingAccount = entityMockUtils.getAccountInstance({ getMultiSig: multiSig() });
        const approve = dsMockUtils.createTxMock('multiSig', 'approve');

        await expect(
          getProcedure(approve).prepare({ args: undefined }, context, {
            signingAccount,
            actAsSigningKey: true,
          })
        ).resolves.toBeDefined();
      });

      it('should refuse transactions that require an Identity', async () => {
        const opts = {
          signingAccount: entityMockUtils.getAccountInstance({ getMultiSig: multiSig() }),
          actAsSigningKey: true,
        };
        const freeze = dsMockUtils.createTxMock('asset', 'freeze');
        const chill = dsMockUtils.createTxMock('staking', 'chill');

        const message =
          'A MultiSig signer cannot act as its own key for a transaction that requires an Identity. Propose it to the MultiSig instead';

        await expect(
          getProcedure(freeze).prepare({ args: undefined }, context, opts)
        ).rejects.toMatchObject({ message, data: { transactions: [TxTags.asset.Freeze] } });

        const batch = new Procedure<void, void>(
          () =>
            Promise.resolve({
              transactions: [{ transaction: chill }, { transaction: freeze }],
              resolver: undefined,
            }),
          { permissions: true }
        );

        await expect(batch.prepare({ args: undefined }, context, opts)).rejects.toMatchObject({
          message,
          data: { transactions: [TxTags.asset.Freeze] },
        });
      });

      it("should check authorization without the MultiSig's Identity", async () => {
        const isFrozen = jest.fn().mockResolvedValue(true);
        const getIdentity = jest.fn();
        const checkPermissions = jest.fn();

        const signingAccount = entityMockUtils.getAccountInstance({ getMultiSig: multiSig() });
        context.getSigningAccount.mockReturnValue({
          ...signingAccount,
          isFrozen,
          getIdentity,
          checkPermissions,
        } as unknown as ReturnType<typeof context.getSigningAccount>);

        const check = (
          authorization: ProcedureAuthorization
        ): ReturnType<Procedure<void, void>['checkAuthorization']> =>
          getProcedure(
            dsMockUtils.createTxMock('staking', 'chill'),
            authorization
          ).checkAuthorization(undefined, context, { signingAccount, actAsSigningKey: true });

        // what a batch asks for
        await expect(
          check({ permissions: { transactions: [TxTags.staking.Chill] } })
        ).resolves.toEqual({
          agentPermissions: { result: true },
          signerPermissions: { result: true },
          roles: { result: true },
          accountFrozen: false,
          noIdentity: false,
        });

        // these ask for no specific permission, but still require an Identity
        await expect(check({ permissions: {} })).resolves.toMatchObject({
          signerPermissions: { result: false, missingPermissions: { transactions: [] } },
        });

        await expect(check({ permissions: { transactions: [] } })).resolves.toMatchObject({
          signerPermissions: { result: false, missingPermissions: { transactions: [] } },
        });

        await expect(check({ permissions: { transactions: null } })).resolves.toMatchObject({
          signerPermissions: { result: false, missingPermissions: { transactions: null } },
        });

        const role: Role = { type: RoleType.TickerOwner, ticker };

        await expect(
          check({
            roles: [role],
            permissions: {
              assets: [entityMockUtils.getFungibleAssetInstance()],
              transactions: [TxTags.staking.Chill, TxTags.asset.Freeze],
            },
          })
        ).resolves.toEqual({
          agentPermissions: {
            result: false,
            missingPermissions: [TxTags.staking.Chill, TxTags.asset.Freeze],
          },
          signerPermissions: {
            result: false,
            missingPermissions: { transactions: [TxTags.asset.Freeze] },
            message: 'A MultiSig signer has no Identity of its own to act for',
          },
          roles: { result: false, missingRoles: [role] },
          accountFrozen: false,
          noIdentity: true,
        });

        expect(isFrozen).not.toHaveBeenCalled();
        expect(getIdentity).not.toHaveBeenCalled();
        expect(checkPermissions).not.toHaveBeenCalled();
      });
    });

    it('should throw any errors encountered during preparation', () => {
      const errorMsg = 'failed';
      const func = function (
        this: Procedure<typeof procArgs, string>
      ): Promise<TransactionSpec<string, [unknown]>> {
        throw new Error(errorMsg);
      };

      const proc = new Procedure(func);

      return expect(proc.prepare({ args: procArgs }, context)).rejects.toThrow(errorMsg);
    });

    it("should throw an error if the caller doesn't have the appropriate roles", async () => {
      const func = function (
        this: Procedure<typeof procArgs, string>
      ): Promise<TransactionSpec<string, [string]>> {
        return Promise.resolve({
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          args: [ticker],
          resolver: 'success',
        });
      };

      let proc = new Procedure(func, {
        roles: [{ type: 'FakeRole' } as unknown as Role],
      });

      context = dsMockUtils.getContextInstance({
        isFrozen: false,
        checkRoles: {
          result: false,
          missingRoles: [{ type: 'FakeRole' } as unknown as Role],
        },
        checkPermissions: {
          result: false,
        },
        checkAssetPermissions: {
          result: false,
        },
      });

      await expect(proc.prepare({ args: procArgs }, context)).rejects.toThrow(
        "The signing Identity doesn't have the required roles to execute this procedure"
      );

      proc = new Procedure(func, {
        permissions: {
          assets: [],
          transactions: [],
          portfolios: [],
        },
      });

      await expect(proc.prepare({ args: procArgs }, context)).rejects.toThrow(
        "The signing Account doesn't have the required permissions to execute this procedure"
      );

      proc = new Procedure(func, {
        permissions: {
          assets: [entityMockUtils.getFungibleAssetInstance({ ticker: 'SOME_TICKER' })],
          transactions: [TxTags.asset.Freeze],
          portfolios: [],
        },
      });

      context = dsMockUtils.getContextInstance({
        checkAssetPermissions: { result: false, missingPermissions: [TxTags.asset.Freeze] },
      });

      await expect(proc.prepare({ args: procArgs }, context)).rejects.toThrow(
        "The signing Identity doesn't have the required permissions to execute this procedure"
      );

      context = dsMockUtils.getContextInstance();

      context.getSigningAccount.mockReturnValue(
        entityMockUtils.getAccountInstance({
          getIdentity: null,
        })
      );

      await expect(proc.prepare({ args: procArgs }, context)).rejects.toThrow(
        'This procedure requires the signing Account to have an associated Identity'
      );

      proc = new Procedure(func, {
        permissions: 'Some Failure Message',
      });

      await expect(proc.prepare({ args: procArgs }, context)).rejects.toThrow(
        "The signing Account doesn't have the required permissions to execute this procedure"
      );

      proc = new Procedure(func, () => ({ roles: 'Failed just because' }));

      await expect(proc.prepare({ args: procArgs }, context)).rejects.toThrow(
        "The signing Identity doesn't have the required roles to execute this procedure"
      );

      context = dsMockUtils.getContextInstance({ isFrozen: true });

      await expect(proc.prepare({ args: procArgs }, context)).rejects.toThrow(
        "The signing Account can't execute this procedure because it is frozen"
      );
    });
  });

  describe('method: storage', () => {
    let proc: Procedure<void, undefined, { something: string }>;

    beforeAll(() => {
      proc = new Procedure(() =>
        Promise.resolve({
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          resolver: undefined,
          args: ['TICKER'],
        })
      );
    });

    it('should return the storage', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (proc as any)._storage = { something: 'yeah' };

      expect(proc.storage).toEqual({ something: 'yeah' });
    });

    it("should throw an error if the storage hasn't been set", () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (proc as any)._storage = null;

      expect(() => proc.storage).toThrow('Attempt to access storage before it was set');
    });
  });

  describe('method: context', () => {
    let proc: Procedure<void, undefined>;

    beforeAll(() => {
      proc = new Procedure(() =>
        Promise.resolve({
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          resolver: undefined,
          args: ['TICKER'],
        })
      );
    });

    it('should return the context', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (proc as any)._context = 'context';

      expect(proc.context).toBe('context');
    });

    it("should throw an error if the context hasn't been set", () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (proc as any)._context = null;

      expect(() => proc.context).toThrow('Attempt to access context before it was set');
    });
  });

  describe('method: requiredAuthorizations', () => {
    it('should return the required authorizations for the Procedure', async () => {
      const func = function (
        this: Procedure<typeof procArgs, string>
      ): Promise<TransactionSpec<string, [string]>> {
        return Promise.resolve({
          transaction: dsMockUtils.createTxMock('asset', 'registerUniqueTicker'),
          args: [procArgs.ticker],
          resolver: 'success',
        });
      };

      const proc = new Procedure(func, {
        roles: [{ type: 'FakeRole' } as unknown as Role],
        permissions: {
          transactions: [TxTags.asset.RegisterUniqueTicker],
          assets: [],
          portfolios: [],
        },
      });

      const result = await proc.requiredAuthorizations(procArgs);
      expect(result).toEqual({
        roles: [{ type: 'FakeRole' }],
        permissions: {
          transactions: [TxTags.asset.RegisterUniqueTicker],
          assets: [],
          portfolios: [],
        },
      });
    });
  });
});
