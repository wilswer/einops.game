import { describe, expect, it } from 'vitest';
import { applyStep, numel, tensorsEqual, type Tensor } from '../engine';
import { MAX_NEW_AXIS_SIZE } from './builder';
import {
  DIFFICULTIES,
  generateLevelFile,
  generatePuzzle,
  isDifficulty,
  misalignedSplits,
  type Difficulty,
} from './endless';
import { findOneStep } from './oneStep';
import { complexity, describeCall } from './randomCall';
import type { ResolvedLevel } from './types';

const SEEDS = Array.from({ length: 100 }, (_, i) => `s${i}`);
const EXTRA = Array.from({ length: 200 }, (_, i) => `r${i}`);
// Generating hard puzzles runs the one-call search: generate each once.
const cache = new Map<string, ResolvedLevel>();
const level = (d: Difficulty, s: string) => {
  const key = `${d}/${s}`;
  if (!cache.has(key)) cache.set(key, generatePuzzle(d, s));
  return cache.get(key)!;
};
/** The start, then each step's result. */
const tensors = (l: ResolvedLevel): Tensor[] =>
  l.file.solution.reduce<Tensor[]>(
    (ts, step) => [...ts, applyStep(ts[ts.length - 1], step)],
    [l.start],
  );
const lacksAStartValue = (l: ResolvedLevel) =>
  l.start.values.some(
    (v) => !l.target.values.some((t) => Math.abs(t - v) <= 1e-9),
  );

describe('misalignedSplits', () => {
  it.each([
    [2, 6, [[3, 4]]],
    [
      3,
      4,
      [
        [4, 3],
        [2, 6],
      ],
    ],
    [2, 3, [[3, 2]]],
    [2, 2, []],
  ])('(%i, %i)', (outer, inner, want) => {
    expect(misalignedSplits(outer, inner)).toEqual(want);
  });
});

describe('isDifficulty', () => {
  it('accepts the three difficulties', () => {
    for (const s of ['easy', 'medium', 'hard']) {
      expect(isDifficulty(s)).toBe(true);
    }
  });
  it('rejects anything else', () => {
    for (const s of ['Easy', 'insane', '']) expect(isDifficulty(s)).toBe(false);
  });
});

describe.each(DIFFICULTIES)('%s puzzles', (d) => {
  it('is deterministic', () => {
    expect(generateLevelFile(d, 'k3x9')).toEqual(generateLevelFile(d, 'k3x9'));
  });

  it('varies between seeds', () => {
    // generatePuzzle keeps generateLevelFile's object as `file`.
    const distinct = new Set(
      SEEDS.map((s) => JSON.stringify(level(d, s).file)),
    );
    expect(distinct.size).toBeGreaterThanOrEqual(80);
  });

  it('fills the level fields', () => {
    for (const s of SEEDS) {
      const f = level(d, s).file;
      expect(f.id).toBe(`endless-${d}-${s}`);
      expect(f.title).toBe('Endless practice');
      expect(f.mode).toBe('puzzle');
      expect(f.allowed_ops).toEqual(['rearrange', 'reduce', 'repeat']);
      expect(f.hints).toEqual([]);
      expect(f.start.fill).toBeUndefined();
    }
  });

  it('stays within the caps and changes something at every step', () => {
    for (const s of SEEDS) {
      const l = level(d, s);
      const ts = tensors(l);
      for (const t of ts) {
        expect(t.shape.length, s).toBeGreaterThanOrEqual(1);
        expect(t.shape.length, s).toBeLessThanOrEqual(4);
        expect(numel(t.shape), s).toBeLessThanOrEqual(200);
      }
      for (let i = 1; i < ts.length; i++) {
        expect(tensorsEqual(ts[i - 1], ts[i]), s).toBe(false);
      }
      expect(tensorsEqual(l.start, l.target), s).toBe(false);
    }
  });

  it('solutions use only what the builder builds', () => {
    for (const s of SEEDS) {
      for (const step of level(d, s).file.solution) {
        // No unit axes (`1`) and no anonymous axes (`2`).
        expect(step.pattern).not.toMatch(/(^|[\s(])\d+(?=[\s)]|$)/);
        if (step.op !== 'repeat') continue;
        for (const n of Object.values(step.sizes ?? {})) {
          expect(n).toBeLessThanOrEqual(MAX_NEW_AXIS_SIZE);
        }
      }
    }
  });

  it('any seed works', () => {
    for (const s of EXTRA) expect(() => generatePuzzle(d, s), s).not.toThrow();
  });
});

describe('difficulty shapes', () => {
  it('easy is one simple call', () => {
    for (const s of SEEDS) {
      const { solution } = level('easy', s).file;
      expect(solution).toHaveLength(1);
      const shape = describeCall(solution[0]);
      expect(shape.splits, s).toBe(0);
      expect(complexity(shape), s).toBe(1);
    }
  });

  it('medium is one richer call', () => {
    for (const s of SEEDS) {
      const { solution } = level('medium', s).file;
      expect(solution).toHaveLength(1);
      const shape = describeCall(solution[0]);
      expect(complexity(shape), s).toBeGreaterThanOrEqual(2);
      expect(shape.splits >= 1 || shape.op !== 'rearrange', s).toBe(true);
    }
  });

  it('hard is two calls from the three families', () => {
    const families = [
      ['reduce', 'repeat'],
      ['reduce', 'reduce'],
      ['rearrange', 'rearrange'],
      ['rearrange', 'reduce'],
    ];
    for (const s of SEEDS) {
      const { solution } = level('hard', s).file;
      expect(solution).toHaveLength(2);
      expect(families, s).toContainEqual(solution.map((step) => step.op));
      const [a, b] = solution;
      if (a.op === 'reduce' && b.op === 'reduce') {
        expect(a.reduction, s).not.toBe(b.reduction);
        expect([a.reduction, b.reduction].sort(), s).not.toEqual([
          'mean',
          'sum',
        ]);
      }
    }
  });

  it('easy draws all four kinds of call', () => {
    const kinds = new Set<string>();
    for (const s of SEEDS) {
      const shape = describeCall(level('easy', s).file.solution[0]);
      if (shape.op !== 'rearrange') kinds.add(shape.op);
      else kinds.add(shape.merges > 0 ? 'merge' : 'reorder');
    }
    expect([...kinds].sort()).toEqual(['merge', 'reduce', 'reorder', 'repeat']);
  });

  it('hard draws every family', () => {
    const ops = new Set(
      SEEDS.map((s) =>
        level('hard', s)
          .file.solution.map((step) => step.op)
          .join(),
      ),
    );
    expect(ops).toContain('reduce,repeat');
    expect(ops).toContain('reduce,reduce');
    expect([...ops].some((o) => o.startsWith('rearrange'))).toBe(true);
  });

  it('no hard puzzle fits in one call', () => {
    for (const s of SEEDS) {
      const l = level('hard', s);
      if (numel(l.target.shape) <= numel(l.start.shape)) {
        expect(findOneStep(l.start, l.target), s).toEqual({
          found: null,
          exhausted: true,
        });
      } else {
        // Growing targets: no one call makes them (see the spec).
        expect(l.file.solution.map((step) => step.op)).toEqual([
          'reduce',
          'repeat',
        ]);
        expect(lacksAStartValue(l), s).toBe(true);
      }
    }
  });
});

describe('generation time', () => {
  // Last, so the engine is warm, as it is after the player's first puzzle.
  it.each(DIFFICULTIES)('%s generates fast enough', (d) => {
    const seeds = SEEDS.slice(0, 30);
    const t0 = performance.now();
    for (const s of seeds) generatePuzzle(d, s);
    const mean = (performance.now() - t0) / seeds.length;
    expect(mean).toBeLessThan(d === 'hard' ? 100 : 15);
  });
});
