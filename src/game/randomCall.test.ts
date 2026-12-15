import { describe, expect, it } from 'vitest';
import { parsePattern, type Step } from '../engine';
import { toStep, type BuilderState } from './builder';
import {
  complexity,
  describeCall,
  randomCall,
  type CallShape,
  type CallSpec,
} from './randomCall';
import { makeRng } from './rng';

const AXES = [
  { name: 'b', size: 2 },
  { name: 'h', size: 4 },
  { name: 'w', size: 6 },
];
const SEEDS = Array.from({ length: 200 }, (_, i) => `c${i}`);
const built = (spec: CallSpec, axes = AXES) =>
  SEEDS.map((s) => randomCall(makeRng(s), axes, spec));
const stepOf = (s: BuilderState) => {
  const r = toStep(s);
  if (!r.ok) throw new Error(r.message);
  return r.value;
};
const steps = (spec: CallSpec, axes = AXES) =>
  built(spec, axes)
    .filter((s): s is BuilderState => s !== null)
    .map(stepOf);

const CASES: [Step, Omit<CallShape, 'op'>, number][] = [
  [
    { op: 'rearrange', pattern: 'b h w -> h (b w)' },
    { splits: 0, merges: 1, reordered: true, binned: [], newAxes: [] },
    2,
  ],
  [
    {
      op: 'reduce',
      pattern: '(h h2) (w w2) -> h w',
      reduction: 'max',
      sizes: { h2: 2, w2: 2 },
    },
    {
      splits: 2,
      merges: 0,
      reordered: false,
      binned: ['h2', 'w2'],
      newAxes: [],
    },
    3,
  ],
  [
    { op: 'repeat', pattern: 'h w -> (h r) w', sizes: { r: 2 } },
    { splits: 0, merges: 1, reordered: false, binned: [], newAxes: ['r'] },
    2,
  ],
];

describe('describeCall and complexity', () => {
  it.each(CASES)('%j', (step, shape, n) => {
    expect(describeCall(step)).toEqual({ op: step.op, ...shape });
    expect(complexity(describeCall(step))).toBe(n);
  });
});

describe('randomCall', () => {
  it('honors the spec or returns null', () => {
    const spec: CallSpec = {
      op: 'rearrange',
      splits: 1,
      merges: 1,
      reorder: true,
    };
    const all = built(spec);
    expect(all.filter((s) => s !== null).length).toBeGreaterThanOrEqual(150);
    for (const step of steps(spec)) {
      const shape = describeCall(step);
      expect(shape.splits).toBe(1);
      expect(shape.merges).toBe(1);
      expect(shape.reordered).toBe(true);
    }
  });

  it('reduces as asked', () => {
    const all = built({ op: 'reduce', bin: 2, reduction: 'max' });
    expect(all.every((s) => s !== null)).toBe(true);
    for (const step of steps({ op: 'reduce', bin: 2, reduction: 'max' })) {
      expect(describeCall(step).binned).toHaveLength(2);
      expect(step.op === 'reduce' && step.reduction).toBe('max');
    }
  });

  it('repeats as asked', () => {
    const all = built({ op: 'repeat', newAxes: 1 });
    expect(all.every((s) => s !== null)).toBe(true);
    for (const step of steps({ op: 'repeat', newAxes: 1 })) {
      const { newAxes } = describeCall(step);
      expect(newAxes).toHaveLength(1);
      const size = step.sizes?.[newAxes[0]];
      expect(size).toBeGreaterThanOrEqual(2);
      expect(size).toBeLessThanOrEqual(4);
    }
  });

  it('keeps output rank from 1 to 4', () => {
    const found = steps({
      op: 'rearrange',
      splits: 2,
      merges: 1,
      reorder: true,
    });
    expect(found.length).toBeGreaterThan(0);
    for (const step of found) {
      const rank = parsePattern(step.pattern).right.length;
      expect(rank).toBeGreaterThanOrEqual(1);
      expect(rank).toBeLessThanOrEqual(4);
    }
  });

  it('returns null when the output rank would exceed 4', () => {
    // Two splits make five elementary axes and nothing merges them.
    expect(built({ op: 'rearrange', splits: 2 }).every((s) => s === null)).toBe(
      true,
    );
  });

  it('never undoes its own split', () => {
    const found = steps({ op: 'rearrange', splits: 1, merges: 1 });
    expect(found.length).toBeGreaterThan(0);
    for (const step of found) {
      const { left, right } = parsePattern(step.pattern);
      const names = (g: (typeof left)[number]) =>
        g.map((t) => (t.kind === 'named' ? t.name : '')).join(' ');
      const splitGroups = left.filter((g) => g.length === 2).map(names);
      for (const g of right) expect(splitGroups).not.toContain(names(g));
    }
  });

  it('honors forcedSplits and forcedGroup', () => {
    const grouped = steps({ op: 'rearrange', forcedGroup: ['h', 'w'] });
    expect(grouped.length).toBeGreaterThan(0);
    for (const step of grouped) expect(step.pattern).toMatch(/-> .*\(h w\)/);

    const forced = steps({
      op: 'rearrange',
      forcedSplits: [{ axis: 'w', sizes: [3, 2] }],
      reorder: true,
    });
    expect(forced.length).toBeGreaterThan(0);
    for (const step of forced) {
      expect(step.pattern.split('->')[0]).toContain('(w1 w2)');
      expect(step.sizes).toEqual({ w1: 3, w2: 2 });
    }
  });

  it("returns null when the spec can't be met", () => {
    const prime = [
      { name: 'a', size: 2 },
      { name: 'b', size: 3 },
    ];
    expect(built({ op: 'rearrange', splits: 1 }, prime).every((s) => !s)).toBe(
      true,
    );
    const one = [{ name: 'a', size: 4 }];
    expect(
      built({ op: 'rearrange', reorder: true }, one).every((s) => !s),
    ).toBe(true);
  });

  it('is deterministic per seed', () => {
    const spec: CallSpec = {
      op: 'repeat',
      splits: 1,
      merges: 1,
      reorder: true,
    };
    expect(built(spec)).toEqual(built(spec));
  });
});
