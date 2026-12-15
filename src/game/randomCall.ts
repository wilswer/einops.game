import { parsePattern, type Op, type Reduction, type Step } from '../engine';
import { uniqueName } from './axisNames';
import {
  addNewAxis,
  createBuilder,
  elementaryAxes,
  move,
  setReduction,
  splitAxis,
  toStep,
  type BuilderState,
  type Place,
} from './builder';
import type { Rng } from './rng';
import type { AxisInfo } from './types';

export interface CallSpec {
  op: Op;
  splits?: number; // random two-way splits of distinct axes; default 0
  forcedSplits?: { axis: string; sizes: [number, number] }[];
  merges?: number; // output groups of exactly two elements; default 0
  forcedGroup?: [string, string]; // one output group: these two axes, in order
  reorder?: boolean; // true: input axes come out in another order; default false
  bin?: number; // reduce: elementary axes to reduce; default 1
  reduction?: Reduction; // reduce; default 'mean'
  newAxes?: number; // repeat: new axes, sizes 2 to 4; default 1
}

/** One output element before it goes through the builder. */
type Item =
  | { kind: 'axis'; id: string }
  | { kind: 'new'; size: number }
  | { kind: 'block'; ids: [string, string] }; // the forced group, kept whole

const MAX_OUTPUT_RANK = 4;
const RESHUFFLES = 10;
const MERGE_ATTEMPTS = 20;

/** Factor pairs [a, n / a] with both factors at least 2. */
function factorPairs(n: number): [number, number][] {
  const pairs: [number, number][] = [];
  for (let a = 2; a <= n / 2; a++) if (n % a === 0) pairs.push([a, n / a]);
  return pairs;
}

function sameOrder(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

const flatIds = (items: Item[]): string[] =>
  items.flatMap((it) =>
    it.kind === 'axis' ? [it.id] : it.kind === 'block' ? it.ids : [],
  );

/** Splits the forced and random axes; null if a split can't be built. */
function applySplits(
  rng: Rng,
  s0: BuilderState,
  spec: CallSpec,
): { state: BuilderState; parts: [string, string][] } | null {
  let s = s0;
  const parts: [string, string][] = [];
  const taken = new Set(s.axes.map((a) => a.name));
  const forced = spec.forcedSplits ?? [];
  const forcedAxes = new Set(forced.map((f) => f.axis));

  const plan: { axis: string; sizes: [number, number] }[] = [...forced];
  const want = spec.splits ?? 0;
  const pool = rng.shuffle(
    s.axes.filter(
      (a) => !forcedAxes.has(a.name) && factorPairs(a.size).length > 0,
    ),
  );
  if (pool.length < want) return null;
  for (const a of pool.slice(0, want)) {
    plan.push({ axis: a.name, sizes: rng.pick(factorPairs(a.size)) });
  }

  for (const { axis, sizes } of plan) {
    const first = uniqueName(`${axis}1`, taken);
    taken.add(first);
    const second = uniqueName(`${axis}2`, taken);
    taken.add(second);
    const r = splitAxis(s, axis, [
      { name: first, size: sizes[0] },
      { name: second, size: sizes[1] },
    ]);
    if (!r.ok) return null;
    s = r.value;
    parts.push([first, second]);
  }
  return { state: s, parts };
}

/** Picks `count` disjoint adjacent positions from `candidates`, or null. */
function pickDisjoint(
  rng: Rng,
  candidates: number[],
  count: number,
): number[] | null {
  if (count === 0) return [];
  for (let attempt = 0; attempt < MERGE_ATTEMPTS; attempt++) {
    const chosen: number[] = [];
    for (const i of rng.shuffle(candidates)) {
      if (chosen.every((j) => Math.abs(i - j) > 1)) chosen.push(i);
      if (chosen.length === count) return chosen;
    }
  }
  return null;
}

/**
 * Builds a random call through the builder API only, so the player could build
 * the same step by dragging. Null when the spec can't be met.
 */
export function randomCall(
  rng: Rng,
  axes: AxisInfo[],
  spec: CallSpec,
): BuilderState | null {
  let s = createBuilder(axes, spec.op);

  const split = applySplits(rng, s, spec);
  if (!split) return null;
  s = split.state;

  const elems = elementaryAxes(s).map((a) => a.name);
  const group = spec.forcedGroup;
  if (group && !group.every((id) => elems.includes(id))) return null;

  if (spec.op === 'reduce') {
    s = setReduction(s, spec.reduction ?? 'mean');
    const pool = elems.filter((id) => !group?.includes(id));
    const bin = spec.bin ?? 1;
    if (pool.length < bin) return null;
    for (const id of rng.shuffle(pool).slice(0, bin)) {
      s = move(s, id, { to: 'bin' });
    }
  }
  const binned = new Set(s.binned);
  const kept = elems.filter((id) => !binned.has(id));
  if (kept.length === 0) return null;
  if (spec.reorder && kept.length < 2) return null;

  // The forced pair is one block, sitting where its first member would.
  const items: Item[] = [];
  for (const id of kept) {
    if (!group) items.push({ kind: 'axis', id });
    else if (id === group[0]) items.push({ kind: 'block', ids: group });
    else if (id !== group[1]) items.push({ kind: 'axis', id });
  }

  let order = items;
  if (spec.reorder) {
    let found = false;
    for (let i = 0; i < RESHUFFLES && !found; i++) {
      order = rng.shuffle(items);
      found = !sameOrder(flatIds(order), kept);
    }
    if (!found) return null;
  }

  const seq: Item[] = [...order];
  if (spec.op === 'repeat') {
    for (let i = 0; i < (spec.newAxes ?? 1); i++) {
      seq.splice(rng.int(0, seq.length), 0, {
        kind: 'new',
        size: rng.int(2, 4),
      });
    }
  }

  // Adjacent pairs that may merge: not blocks, not a split's parts side by
  // side in their original order (that would undo the split).
  const undoes = (a: Item, b: Item) =>
    a.kind === 'axis' &&
    b.kind === 'axis' &&
    split.parts.some(([p1, p2]) => a.id === p1 && b.id === p2);
  const candidates: number[] = [];
  for (let i = 0; i + 1 < seq.length; i++) {
    const [a, b] = [seq[i], seq[i + 1]];
    if (a.kind !== 'block' && b.kind !== 'block' && !undoes(a, b)) {
      candidates.push(i);
    }
  }
  const merged = pickDisjoint(rng, candidates, spec.merges ?? 0);
  if (!merged) return null;

  const groups: Item[][] = [];
  for (let i = 0; i < seq.length; i++) {
    if (merged.includes(i)) {
      groups.push([seq[i], seq[i + 1]]);
      i++;
    } else groups.push([seq[i]]);
  }
  if (groups.length < 1 || groups.length > MAX_OUTPUT_RANK) return null;

  // Place everything through the builder, group by group.
  for (let gi = 0; gi < groups.length; gi++) {
    const members = groups[gi].flatMap((it): (string | number)[] =>
      it.kind === 'block' ? it.ids : it.kind === 'axis' ? [it.id] : [it.size],
    );
    for (let index = 0; index < members.length; index++) {
      const m = members[index];
      const place: Place =
        index === 0 ? { to: 'gap', at: gi } : { to: 'group', group: gi, index };
      if (typeof m === 'number') {
        const r = addNewAxis(s, m, place);
        if (!r.ok) return null;
        s = r.value;
      } else {
        s = move(s, m, place);
      }
    }
  }

  const step = toStep(s);
  return step.ok ? s : null;
}

export interface CallShape {
  op: Op;
  splits: number; // left groups with two or more names
  merges: number; // right groups with two or more names
  reordered: boolean; // left names kept on the right appear in another order
  binned: string[]; // left names missing on the right
  newAxes: string[]; // right names missing on the left
}

const namesOf = (groups: { kind: string; name?: string }[][]): string[][] =>
  groups.map((g) => g.flatMap((t) => (t.kind === 'named' ? [t.name!] : [])));

export function describeCall(step: Step): CallShape {
  const { left, right } = parsePattern(step.pattern);
  const l = namesOf(left);
  const r = namesOf(right);
  const leftNames = l.flat();
  const rightNames = r.flat();
  const inRight = new Set(rightNames);
  const inLeft = new Set(leftNames);
  return {
    op: step.op,
    splits: l.filter((g) => g.length >= 2).length,
    merges: r.filter((g) => g.length >= 2).length,
    reordered: !sameOrder(
      leftNames.filter((n) => inRight.has(n)),
      rightNames.filter((n) => inLeft.has(n)),
    ),
    binned: leftNames.filter((n) => !inRight.has(n)),
    newAxes: rightNames.filter((n) => !inLeft.has(n)),
  };
}

export function complexity(shape: CallShape): number {
  return (
    shape.splits +
    shape.merges +
    (shape.reordered ? 1 : 0) +
    (shape.op !== 'rearrange' ? 1 : 0)
  );
}
