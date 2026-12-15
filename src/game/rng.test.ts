import { describe, expect, it } from 'vitest';
import { SEED_PATTERN, makeRng, randomSeed, type Rng } from './rng';

describe('makeRng', () => {
  it('repeats its sequence for the same seed', () => {
    const a = makeRng('k3x9');
    const b = makeRng('k3x9');
    const draw = (r: Rng) => Array.from({ length: 10 }, () => r.next());
    expect(draw(a)).toEqual(draw(b));
  });
  it('differs between seeds', () => {
    expect(makeRng('a').next()).not.toBe(makeRng('b').next());
  });
  it('keeps next in [0, 1) and int inside its bounds, reaching both ends', () => {
    const r = makeRng('bounds');
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      seen.add(r.int(2, 4));
    }
    expect([...seen].sort()).toEqual([2, 3, 4]);
  });
  it('shuffles into a permutation and leaves the input alone', () => {
    const xs = [1, 2, 3, 4, 5];
    const out = makeRng('s').shuffle(xs);
    expect([...out].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(xs).toEqual([1, 2, 3, 4, 5]);
  });
});
describe('randomSeed', () => {
  it('makes 6-character seeds that match SEED_PATTERN', () => {
    for (let i = 0; i < 50; i++) {
      const s = randomSeed();
      expect(s).toHaveLength(6);
      expect(SEED_PATTERN.test(s)).toBe(true);
    }
  });
});
