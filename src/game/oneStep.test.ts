import { describe, expect, it } from 'vitest';
import {
  applyStep,
  arange,
  fromValues,
  rearrange,
  reduce,
  repeat,
  tensorsEqual,
  type Tensor,
} from '../engine';
import {
  combinations,
  findOneStep,
  permutations,
  product,
  type OneStepResult,
} from './oneStep';

const solves = (x: Tensor, t: Tensor, r: OneStepResult) =>
  r.found !== null && tensorsEqual(applyStep(x, r.found), t);

describe('itertools order helpers', () => {
  it('product varies the last list fastest', () => {
    expect([
      ...product([
        [1, 2],
        [3, 4, 5],
      ]),
    ]).toEqual([
      [1, 3],
      [1, 4],
      [1, 5],
      [2, 3],
      [2, 4],
      [2, 5],
    ]);
  });
  it('product of no lists is one empty tuple', () => {
    expect([...product([])]).toEqual([[]]);
  });
  it('permutations follow itertools index order', () => {
    expect([...permutations([0, 1, 2])]).toEqual([
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ]);
  });
  it('permutations of nothing is one empty tuple', () => {
    expect([...permutations([])]).toEqual([[]]);
  });
  it('combinations follow itertools index order', () => {
    expect([...combinations([0, 1, 2, 3], 2)]).toEqual([
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 2],
      [1, 3],
      [2, 3],
    ]);
  });
  it('combinations with k above n is empty', () => {
    expect([...combinations([0, 1], 3)]).toEqual([]);
  });
});

describe('findOneStep', () => {
  it('finds a merged rearrange', () => {
    const x = arange([2, 3, 4]);
    const t = rearrange(x, 'b h w -> h (b w)');
    const r = findOneStep(x, t);
    expect(r.found?.op).toBe('rearrange');
    expect(solves(x, t, r)).toBe(true);
  });
  it('finds a one-step reduce', () => {
    const x = arange([2, 3, 4]);
    const r = findOneStep(x, reduce(x, 'b h w -> b h', 'sum'));
    expect(r.found?.op).toBe('reduce');
  });
  it('finds a rearrange that needs a split', () => {
    const x = arange([2, 6]);
    const t = rearrange(rearrange(x, 'a b -> (a b)'), '(p q) -> p q', { p: 4 });
    expect(solves(x, t, findOneStep(x, t))).toBe(true);
  });
  it('finds a pooling reduce', () => {
    const x = arange([4, 4]);
    const t = reduce(x, '(h h2) (w w2) -> h w', 'max', { h2: 2, w2: 2 });
    const r = findOneStep(x, t);
    expect(r.found?.op).toBe('reduce');
    expect(solves(x, t, r)).toBe(true);
  });
  it('finds no one step for reduce then repeat', () => {
    const x = fromValues([3, 4], [1, 2, 3, 6, 0, 0, 4, 4, 2, 2, 2, 2]);
    const t = repeat(reduce(x, 'h w -> h', 'mean'), 'h -> h w', { w: 4 });
    expect(findOneStep(x, t)).toEqual({ found: null, exhausted: true });
  });
  it('finds no one step for a misaligned reshape', () => {
    const x = arange([2, 6]);
    const t = rearrange(rearrange(x, 'a b -> (a b)'), '(p q) -> p q', { p: 3 });
    expect(findOneStep(x, t)).toEqual({ found: null, exhausted: true });
  });
  it('reports not exhausted at the cap', () => {
    const x = arange([2, 3, 4]);
    const flat = [...rearrange(x, 'b h w -> (h b w)').values].reverse();
    [flat[0], flat[9]] = [flat[9], flat[0]]; // [0, 0] <-> [1, 1] of a 3 × 8 grid
    expect(findOneStep(x, fromValues([3, 8], flat), 1)).toEqual({
      found: null,
      exhausted: false,
    });
  });
  it('reports not exhausted for a growing target', () => {
    const x = arange([2, 3]);
    const t = repeat(x, 'h w -> h w c', { c: 2 });
    expect(findOneStep(x, t)).toEqual({ found: null, exhausted: false });
  });
});
