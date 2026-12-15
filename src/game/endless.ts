// Endless mode's puzzle generator: a seed and a difficulty always give the same
// puzzle. Every step is built through the builder (via randomCall), so the
// player can build each solution step by dragging.
import {
  applyStep,
  arange,
  numel,
  tensorsEqual,
  type Op,
  type Reduction,
  type Step,
  type Tensor,
} from '../engine';
import { nextAxes } from './axisNames';
import { toStep, type BuilderState } from './builder';
import { resolveLevel } from './level';
import { findOneStep } from './oneStep';
import {
  complexity,
  describeCall,
  randomCall,
  type CallSpec,
} from './randomCall';
import { makeRng, type Rng } from './rng';
import type { AxisInfo, LevelFile, ResolvedLevel } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

export function isDifficulty(s: string): s is Difficulty {
  return (DIFFICULTIES as readonly string[]).includes(s);
}

// The course's caps (tools/levels_lib.py), for every tensor in a puzzle.
export const TILE_CAP = 200;
export const MAX_RANK = 4;
/** Start axis sizes: small, and they split nicely. */
export const SIZES = [2, 3, 4, 6] as const;
export const AXIS_NAMES = ['b', 'c', 'h', 'w', 't', 'k', 'x', 'y'] as const;
export const MAX_ATTEMPTS = 500;

const REDUCTIONS: readonly Reduction[] = ['mean', 'sum', 'max', 'min'];

// Tuning constants. Hard starts stay small: its one-call search grows fast
// with the start's size.
const STARTS: Record<
  Difficulty,
  { minRank: number; maxRank: number; cap: number }
> = {
  easy: { minRank: 2, maxRank: 3, cap: 48 },
  medium: { minRank: 2, maxRank: 4, cap: 144 },
  hard: { minRank: 2, maxRank: 3, cap: 96 },
};

export function puzzleId(difficulty: Difficulty, seed: string): string {
  return `endless-${difficulty}-${seed}`;
}

/**
 * Ways to split a merged (outer inner) axis as [n / q, q] where the inner
 * part q doesn't line up with the old inner axis: neither divides the other.
 */
export function misalignedSplits(
  outer: number,
  inner: number,
): [number, number][] {
  const n = outer * inner;
  const out: [number, number][] = [];
  for (let q = 2; q <= n / 2; q++) {
    if (n % q === 0 && q % inner !== 0 && inner % q !== 0) out.push([n / q, q]);
  }
  return out;
}

interface Candidate {
  start: AxisInfo[];
  steps: Step[];
}

/** Start axes of the given rank; sizes are redrawn while over the cap. */
function drawStart(rng: Rng, rank: number, cap: number): AxisInfo[] {
  let sizes: number[];
  do sizes = Array.from({ length: rank }, () => rng.pick(SIZES));
  while (numel(sizes) > cap);
  const names = rng.shuffle(AXIS_NAMES).slice(0, rank);
  return names.map((name, i) => ({ name, size: sizes[i] }));
}

function drawStartFor(rng: Rng, difficulty: Difficulty): AxisInfo[] {
  const { minRank, maxRank, cap } = STARTS[difficulty];
  return drawStart(rng, rng.int(minRank, maxRank), cap);
}

function stepOf(s: BuilderState): Step {
  const r = toStep(s);
  // randomCall returns only states that build.
  if (!r.ok) throw new Error(r.message);
  return r.value;
}

/** A random call on these axes: its step and the axes after it, or null. */
function call(
  rng: Rng,
  axes: AxisInfo[],
  spec: CallSpec,
): { step: Step; axes: AxisInfo[] } | null {
  const s = randomCall(rng, axes, spec);
  return s && { step: stepOf(s), axes: nextAxes(s) };
}

// Easy: one simple call, each kind equally likely.
const EASY_CALLS: ((rng: Rng) => CallSpec)[] = [
  () => ({ op: 'rearrange', reorder: true }),
  () => ({ op: 'rearrange', merges: 1 }),
  (rng) => ({ op: 'reduce', bin: 1, reduction: rng.pick(REDUCTIONS) }),
  () => ({ op: 'repeat', newAxes: 1 }),
];

function easy(rng: Rng): Candidate | null {
  const start = drawStartFor(rng, 'easy');
  const c = call(rng, start, rng.pick(EASY_CALLS)(rng));
  return c && { start, steps: [c.step] };
}

function medium(rng: Rng): Candidate | null {
  const start = drawStartFor(rng, 'medium');
  const u = rng.next();
  const op: Op = u < 0.4 ? 'rearrange' : u < 0.7 ? 'reduce' : 'repeat';
  const spec: CallSpec = {
    op,
    splits: rng.int(0, 2),
    merges: rng.int(0, 2),
    reorder: rng.chance(0.5),
  };
  if (op === 'reduce') {
    spec.bin = rng.int(1, 2);
    spec.reduction = rng.pick(REDUCTIONS);
  }
  if (op === 'repeat') spec.newAxes = rng.chance(0.2) ? 2 : 1;
  const c = call(rng, start, spec);
  if (!c) return null;
  // A rearrange without a split is easy's territory.
  const shape = describeCall(c.step);
  const rich =
    complexity(shape) >= 2 && (shape.splits >= 1 || op !== 'rearrange');
  return rich ? { start, steps: [c.step] } : null;
}

// Hard: two calls, from families that one call can't do (the one-call filter
// in `passes` rejects the pairs that still fold into one).

// Only this order: a repeat then a reduce that leaves the new axes alone gives
// the same targets as some reduce then repeat. Players may solve either way.
function reduceThenRepeat(rng: Rng): Candidate | null {
  const start = drawStartFor(rng, 'hard');
  const first = call(rng, start, {
    op: 'reduce',
    splits: rng.int(0, 1),
    bin: rng.int(1, 2),
    reduction: rng.pick(REDUCTIONS),
  });
  if (!first) return null;
  const second = call(rng, first.axes, {
    op: 'repeat',
    merges: rng.int(0, 1),
    newAxes: 1,
  });
  return second && { start, steps: [first.step, second.step] };
}

// Ordered pairs of different reductions. Two of the same kind fold into one
// call, and mean with sum is only a scaled sum over both axes.
const REDUCTION_PAIRS: [Reduction, Reduction][] = REDUCTIONS.flatMap((r1) =>
  REDUCTIONS.filter(
    (r2) =>
      r2 !== r1 &&
      !(r1 === 'mean' && r2 === 'sum') &&
      !(r1 === 'sum' && r2 === 'mean'),
  ).map((r2): [Reduction, Reduction] => [r1, r2]),
);

function twoReductions(rng: Rng): Candidate | null {
  const start = drawStart(rng, 3, STARTS.hard.cap);
  const [r1, r2] = rng.pick(REDUCTION_PAIRS);
  const first = call(rng, start, {
    op: 'reduce',
    splits: rng.int(0, 1),
    bin: 1,
    reduction: r1,
  });
  if (!first) return null;
  const second = call(rng, first.axes, {
    op: 'reduce',
    splits: rng.int(0, 1),
    bin: 1,
    reduction: r2,
  });
  return second && { start, steps: [first.step, second.step] };
}

// Merge A and B (B directly after A), then split the merged axis at a boundary
// that doesn't line up with A and B.
function misalignedReshape(rng: Rng): Candidate | null {
  const start = drawStartFor(rng, 'hard');
  const at = start
    .slice(1)
    .map((_, i) => i)
    .filter(
      (i) => misalignedSplits(start[i].size, start[i + 1].size).length > 0,
    );
  if (at.length === 0) return null;
  const i = rng.pick(at);
  const [a, b] = [start[i], start[i + 1]];
  // No reorder and no other merges: a plain merge of A and B.
  const first = call(rng, start, {
    op: 'rearrange',
    forcedGroup: [a.name, b.name],
  });
  if (!first) return null;
  const merged = first.axes[i]; // the merged block sits where A was
  const op: Op = rng.chance(0.7) ? 'rearrange' : 'reduce';
  const spec: CallSpec = {
    op,
    forcedSplits: [
      {
        axis: merged.name,
        sizes: rng.pick(misalignedSplits(a.size, b.size)),
      },
    ],
    reorder: true,
    merges: rng.int(0, 1),
  };
  if (op === 'reduce') {
    spec.bin = 1;
    spec.reduction = rng.pick(REDUCTIONS);
  }
  const second = call(rng, first.axes, spec);
  return second && { start, steps: [first.step, second.step] };
}

const HARD_FAMILIES = [reduceThenRepeat, twoReductions, misalignedReshape];

const RECIPES: Record<Difficulty, (rng: Rng) => Candidate | null> = {
  easy,
  medium,
  hard: (rng) => rng.pick(HARD_FAMILIES)(rng),
};

const withinCaps = (t: Tensor) =>
  t.shape.length >= 1 &&
  t.shape.length <= MAX_RANK &&
  numel(t.shape) <= TILE_CAP;

const lacksAStartValue = (start: Tensor, target: Tensor) =>
  start.values.some((v) => !target.values.some((t) => Math.abs(t - v) <= 1e-9));

/** The filters; the one-call search runs last, as it costs the most. */
function passes(difficulty: Difficulty, c: Candidate): boolean {
  const ts = [arange(c.start.map((a) => a.size))];
  for (const step of c.steps) ts.push(applyStep(ts[ts.length - 1], step));
  if (!ts.every(withinCaps)) return false;
  for (let i = 1; i < ts.length; i++) {
    if (tensorsEqual(ts[i - 1], ts[i])) return false;
  }
  const start = ts[0];
  const target = ts[ts.length - 1];
  if (tensorsEqual(start, target)) return false;
  if (difficulty !== 'hard') return true;

  if (numel(target.shape) <= numel(start.shape)) {
    const r = findOneStep(start, target);
    return r.found === null && r.exhausted;
  }
  // A growing target: no reduce makes it, and a single repeat or rearrange
  // keeps every start value. So it must have lost one, through the reduce.
  const ops = c.steps.map((s) => s.op).join(',');
  return ops === 'reduce,repeat' && lacksAStartValue(start, target);
}

export function generateLevelFile(
  difficulty: Difficulty,
  seed: string,
): LevelFile {
  const rng = makeRng(`${difficulty}/${seed}`);
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const c = RECIPES[difficulty](rng);
    if (!c || !passes(difficulty, c)) continue;
    return {
      id: puzzleId(difficulty, seed),
      title: 'Endless practice',
      mode: 'puzzle',
      start: {
        shape: c.start.map((a) => a.size),
        axes: c.start.map((a) => a.name),
      },
      solution: c.steps,
      allowed_ops: ['rearrange', 'reduce', 'repeat'],
      hints: [],
    };
  }
  throw new Error(`no ${difficulty} puzzle for seed ${seed}`);
}

export function generatePuzzle(
  difficulty: Difficulty,
  seed: string,
): ResolvedLevel {
  return resolveLevel(generateLevelFile(difficulty, seed), 'tiles');
}
