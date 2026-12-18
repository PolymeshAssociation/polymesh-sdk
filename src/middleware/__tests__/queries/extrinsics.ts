import {
  extrinsicByHash,
  extrinsicsByArgs,
  feesByExtrinsic,
} from '~/middleware/queries/extrinsics';
import { CallIdEnum, ModuleIdEnum } from '~/middleware/types';
import { DEFAULT_GQL_PAGE_SIZE } from '~/utils/constants';

describe('extrinsicByHash', () => {
  it('should pass the variables to the grapqhl query', () => {
    const variables = {
      extrinsicHash: 'someHash',
    };

    const result = extrinsicByHash(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);
  });
});

describe('feesByExtrinsic', () => {
  it('should narrow both reads to the block of the transaction', () => {
    const result = feesByExtrinsic({
      extrinsicId: '0000000001/0000000002',
      blockId: '0000000001',
    });

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({
      extrinsicId: '0000000001/0000000002',
      blockId: '0000000001',
      firstEntry: '0000000001/0000000000',
      lastEntry: '0000000001/9999999999',
    });
  });
});

describe('extrinsicsByArgs', () => {
  it('should pass the variables to the grapqhl query', () => {
    let result = extrinsicsByArgs({});

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual({ size: DEFAULT_GQL_PAGE_SIZE, start: 0 });

    const variables = {
      blockId: '123',
      address: 'someAddress',
      moduleId: ModuleIdEnum.Asset,
      callId: CallIdEnum.CreateAsset,
      success: 1,
      size: DEFAULT_GQL_PAGE_SIZE,
      start: 0,
    };

    result = extrinsicsByArgs(variables);

    expect(result.query).toBeDefined();
    expect(result.variables).toEqual(variables);
  });
});
