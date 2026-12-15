// One-call search: a port of tools/par_search.py's find_one_step. The Python
// check re-runs that search on puzzles this one passed, so both must visit
// candidates in the same order and count them the same way (itertools order,
// cap checked before each candidate); otherwise they disagree on `exhausted`.
import {
  EinopsError,
  numel,
  rearrange,
  reduce,
  tensorsEqual,
  type Reduction,
  type Sizes,
  type Step,
  type Tensor,
} from '../engine';

export interface OneStepResult {
  found: Step | null;
  exhausted: boolean;
}

export const SEARCH_CAP = 20_000;

const REDUCTIONS: readonly Reduction[] = ['mean', 'sum', 'max', 'min'];

class CapReached extends Error {}

// itertools.product: the last list varies fastest.
export function* product<T>(lists: readonly (readonly T[])[]): Generator<T[]> {
  const pick: T[] = [];
  function* go(i: number): Generator<T[]> {
    if (i === lists.length) {
      yield [...pick];
      return;
    }
    for (const item of lists[i]) {
      pick[i] = item;
      yield* go(i + 1);
    }
  }
  yield* go(0);
}

// itertools.permutations (full length): lexicographic by index.
export function* permutations<T>(items: readonly T[]): Generator<T[]> {
  const used: boolean[] = items.map(() => false);
  const pick: T[] = [];
  function* go(): Generator<T[]> {
    if (pick.length === items.length) {
      yield [...pick];
      return;
    }
    for (let i = 0; i < items.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      pick.push(items[i]);
      yield* go();
      pick.pop();
      used[i] = false;
    }
  }
  yield* go();
}

// itertools.combinations: increasing index tuples, lexicographic.
export function* combinations<T>(
  items: readonly T[],
  k: number,
): Generator<T[]> {
  const pick: T[] = [];
  function* go(start: number): Generator<T[]> {
    if (pick.length === k) {
      yield [...pick];
      return;
    }
    for (let i = start; i < items.length; i++) {
      pick.push(items[i]);
      yield* go(i + 1);
      pick.pop();
    }
  }
  yield* go(0);
}

// Ordered factorizations of n into factors > 1 (n === 1 gives [[]]).
function factorizations(n: number): number[][] {
  if (n === 1) return [[]];
  const out: number[][] = [];
  for (let f = 2; f <= n; f++) {
    if (n % f === 0) {
      for (const rest of factorizations(n / f)) out.push([f, ...rest]);
    }
  }
  return out;
}

interface Axis {
  name: string;
  size: number;
}

// Greedily group consecutive axes into the target dims, or null.
function group(axes: readonly Axis[], targetShape: readonly number[]) {
  const parts: string[] = [];
  let i = 0;
  for (const dim of targetShape) {
    if (dim === 1) {
      parts.push('1');
      continue;
    }
    const names: string[] = [];
    let prod = 1;
    while (i < axes.length && prod < dim) {
      names.push(axes[i].name);
      prod *= axes[i].size;
      i++;
    }
    if (prod !== dim) return null;
    parts.push(names.length === 1 ? names[0] : `(${names.join(' ')})`);
  }
  return i === axes.length ? parts.join(' ') : null;
}

export function findOneStep(
  x: Tensor,
  target: Tensor,
  maxCandidates = SEARCH_CAP,
): OneStepResult {
  const xSize = numel(x.shape);
  const targetSize = numel(target.shape);
  if (targetSize > xSize) {
    // Neither rearrange nor reduce can grow a tensor, and repeat isn't
    // searched: the search can't rule out a one-step solution.
    return { found: null, exhausted: false };
  }
  let count = 0;

  function tryCall(
    pattern: string,
    reduction: Reduction | null,
    sizes: Sizes,
  ): Step | null {
    if (count >= maxCandidates) throw new CapReached();
    count++;
    const step: Step =
      reduction === null
        ? { op: 'rearrange', pattern, sizes }
        : { op: 'reduce', pattern, reduction, sizes };
    try {
      const y =
        reduction === null
          ? rearrange(x, pattern, sizes)
          : reduce(x, pattern, reduction, sizes);
      return tensorsEqual(y, target) ? step : null;
    } catch (e) {
      if (e instanceof EinopsError) return null; // an invalid candidate is skipped
      throw e;
    }
  }

  try {
    for (const split of product(x.shape.map(factorizations))) {
      const axes: Axis[] = [];
      const lhs: string[] = [];
      const sizes: Record<string, number> = {};
      for (const factors of split) {
        const names: string[] = [];
        for (const f of factors) {
          const name = `e${axes.length}`;
          names.push(name);
          axes.push({ name, size: f });
          if (factors.length > 1) sizes[name] = f;
        }
        if (names.length === 0) lhs.push('1');
        else if (names.length === 1) lhs.push(names[0]);
        else lhs.push(`(${names.join(' ')})`);
      }
      const lhsStr = lhs.join(' ');

      if (xSize === targetSize) {
        for (const perm of permutations(axes)) {
          const rhs = group(perm, target.shape);
          if (rhs === null) continue;
          const hit = tryCall(`${lhsStr} -> ${rhs}`, null, sizes);
          if (hit) return { found: hit, exhausted: true };
        }
      } else {
        // targetSize < xSize here
        const indices = axes.map((_, i) => i);
        for (let k = 1; k <= axes.length; k++) {
          for (const dropped of combinations(indices, k)) {
            const kept = axes.filter((_, i) => !dropped.includes(i));
            if (kept.reduce((p, a) => p * a.size, 1) !== targetSize) continue;
            for (const perm of permutations(kept)) {
              const rhs = group(perm, target.shape);
              if (rhs === null) continue;
              for (const red of REDUCTIONS) {
                const hit = tryCall(`${lhsStr} -> ${rhs}`, red, sizes);
                if (hit) return { found: hit, exhausted: true };
              }
            }
          }
        }
      }
    }
  } catch (e) {
    if (e instanceof CapReached) return { found: null, exhausted: false };
    throw e;
  }
  return { found: null, exhausted: true };
}
