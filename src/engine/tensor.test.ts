import { describe, expect, it } from 'vitest';
import { arange, fromValues, numel, tensorsEqual } from './tensor';

describe('tensor', () => {
  it('arange fills values and origins', () => {
    const t = arange([2, 3]);
    expect(t.shape).toEqual([2, 3]);
    expect(t.values).toEqual([0, 1, 2, 3, 4, 5]);
    expect(t.origins).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('numel of a scalar shape is 1', () => {
    expect(numel([])).toBe(1);
  });

  it('fromValues rejects a length mismatch', () => {
    expect(() => fromValues([2, 2], [1, 2, 3])).toThrow();
  });

  it('tensorsEqual ignores origins, tol 1e-9', () => {
    const a = fromValues([2], [1, 2]);
    const b = { ...fromValues([2], [1 + 1e-12, 2]), origins: [-1, -1] };
    expect(tensorsEqual(a, b)).toBe(true);
    expect(tensorsEqual(a, fromValues([1, 2], [1, 2]))).toBe(false);
  });
});
