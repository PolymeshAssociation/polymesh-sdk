import { EntityKinds } from '~/base/EntityKinds';

describe('EntityKinds', () => {
  let kinds: EntityKinds;
  let now: number;
  let nowSpy: jest.SpyInstance;

  beforeEach(() => {
    kinds = new EntityKinds();
    now = 1000;
    nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    nowSpy.mockRestore();
  });

  it('should remember a MultiSig for good, and any other address for a block', () => {
    expect(kinds.isMultiSig('multi')).toBeUndefined();

    kinds.setIsMultiSig('multi', true);
    kinds.setIsMultiSig('plain', false);

    expect(kinds.isMultiSig('multi')).toBe(true);
    expect(kinds.isMultiSig('plain')).toBe(false);

    now += 6000;

    expect(kinds.isMultiSig('multi')).toBe(true);
    expect(kinds.isMultiSig('plain')).toBeUndefined();
  });

  it('should follow an address that becomes a MultiSig', () => {
    kinds.setIsMultiSig('address', false);
    kinds.setIsMultiSig('address', true);

    expect(kinds.isMultiSig('address')).toBe(true);
  });

  it('should drop the addresses it no longer remembers, going through them once per read', async () => {
    const read = jest.fn((unknown: string[]) => Promise.resolve(unknown.map(() => false)));
    const sweepSpy = jest.spyOn(Map.prototype, 'forEach');

    await kinds.areMultiSigs(['old', 'older', 'oldest'], read);
    now += 6000;
    await kinds.areMultiSigs(['new', 'newer', 'newest'], read);

    expect(sweepSpy).toHaveBeenCalledTimes(2);
    sweepSpy.mockRestore();
    now -= 6000;

    expect(kinds.isMultiSig('old')).toBeUndefined();
    expect(kinds.isMultiSig('new')).toBe(false);
  });

  it('should read only the addresses it does not know, once each', async () => {
    kinds.setIsMultiSig('known', true);
    const read = jest.fn().mockResolvedValue([false, true]);

    const [first, second] = await Promise.all([
      kinds.areMultiSigs(['a', 'known', 'b', 'a'], read),
      // this one is asked while the first is still being read
      kinds.areMultiSigs(['b'], read),
    ]);

    expect(first).toEqual([false, true, true, false]);
    expect(second).toEqual([true]);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(['a', 'b']);

    expect(await kinds.areMultiSigs(['a', 'b'], read)).toEqual([false, true]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('should read an address again after a read that failed', async () => {
    const read = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue([true]);

    await expect(kinds.areMultiSigs(['a'], read)).rejects.toThrow('offline');
    expect(await kinds.areMultiSigs(['a'], read)).toEqual([true]);
  });

  it('should remember the kind of an Asset', () => {
    expect(kinds.isCollection('id')).toBeUndefined();

    kinds.setIsCollection('id', false);
    expect(kinds.isCollection('id')).toBe(false);
  });
});
