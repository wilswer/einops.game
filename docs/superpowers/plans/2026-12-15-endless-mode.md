# Endless Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use
> superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add endless practice to einops.game: seeded, procedurally generated
tile puzzles at three difficulties the player picks, with no par, the live
result as an on-demand hint, and generated puzzles checked against real einops
in tests.

**Architecture:** A deterministic generator in `src/game/` builds each puzzle's
solution through the existing builder API, so the drag interface can always
express it. It runs the solution through the existing engine and `resolveLevel`,
and rejects duds. Hard puzzles also pass a TypeScript port of the fixed one-call
search. A new `EndlessScreen` reuses the level screen's board and solved banner,
extracted into shared components. A fixed sample of seeds is exported to a
fixture, verified with real einops by a `tools/` script, and pinned by a Vitest
parity test.

**Tech Stack:** Svelte 5, TypeScript, Vite 8, Vitest 5, Playwright; Python 3.11+
with einops and numpy through uv.

**Spec:** `docs/superpowers/specs/2026-12-15-endless-mode-design.md`

## Global Constraints

- Work on branch `endless-mode`. Commit messages end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Every tensor in a puzzle (start, each intermediate result, target) has rank 1
  to 4 and at most 200 elements (`TILE_CAP = 200`, `MAX_RANK = 4`, as in
  `tools/levels_lib.py`).
- Tile puzzles only. Start tensors use the `arange` fill (no `fill` field).
- No par and no stars in endless mode. Nothing endless is written to
  localStorage; course progress (`einops.game/progress/v1`) is untouched.
- Static site, no new runtime dependencies. The endless fixtures are imported
  only by tests, never by app code.
- New-axis sizes stay within the builder's `MAX_NEW_AXIS_SIZE` (8); the
  generator uses 2 to 4.
- Seeds are 1 to 12 characters of `[0-9a-z]`; random seeds are 6 characters.
- Generation budget: easy and medium well under 50 ms on a phone, hard under
  about 200 ms.
- User-facing text in American English. Format TS and Svelte with prettier
  (`npm run format`), Python with `uvx ruff format tools`.

## Review Focus

- A hand-typed or stale puzzle URL (uppercase seed, 13+ characters, unknown
  difficulty, trailing slash, extra segment) shows "not found", never a crash.
  Tested in Task 7.
- Any seed generates a puzzle without throwing, including seeds no sample
  covers. Tested in Task 5 (200 extra seeds per difficulty).
- Undo after solving, then re-committing, counts the puzzle once; a puzzle
  solved after "Show answer" never counts. Tested in Task 7.
- "New puzzle" or a difficulty switch mid-build gives a fresh builder with the
  result and the answer hidden again. Tested in Task 9.
- Browser Back after "New puzzle" brings back the identical previous puzzle with
  its view reset. Tested in Tasks 5 (determinism) and 9 (e2e).

## File Map

| File                             | Responsibility                                            |
| -------------------------------- | --------------------------------------------------------- |
| `tools/par_search.py`            | One-call search (fixed: passes split sizes)               |
| `tools/check_endless.py`         | Verifies the endless sample with real einops              |
| `src/game/rng.ts`                | Seeded PRNG and random seeds                              |
| `src/game/oneStep.ts`            | TypeScript port of the one-call search                    |
| `src/game/randomCall.ts`         | One random call, built through the builder; call shapes   |
| `src/game/endless.ts`            | Difficulties, start shapes, families, filters, the puzzle |
| `src/game/endlessSample.ts`      | The fixed sample of seeded puzzles (tests only)           |
| `src/game/tally.ts`              | The in-memory solved count                                |
| `src/router.ts`                  | `#/endless` routes                                        |
| `src/ui/Board.svelte`            | Target mini, views and workspace (from LevelScreen)       |
| `src/ui/SolvedBanner.svelte`     | Solved banner with copy and next (from LevelScreen)       |
| `src/ui/EndlessScreen.svelte`    | The endless screen                                        |
| `fixtures/endless-sample.json`   | Sample exported from TypeScript                           |
| `fixtures/endless-verified.json` | The sample with targets from real einops                  |
| `e2e/endless.spec.ts`            | Desktop flows                                             |

---

### Task 1: Fix the one-call search in `tools/par_search.py`

**Files:**

- Modify: `tools/par_search.py` (`find_one_step` and its `try_call`)
- Test: `tools/tests/test_par_search.py`

**Interfaces:**

- Produces: `find_one_step(x, target, max_candidates=20_000) -> SearchResult`,
  signature unchanged. `SearchResult.found` now carries the split sizes as
  keyword arguments in left-to-right part order, e.g.
  `"rearrange(x, 'e0 (e1 e2) -> (e0 e1) e2', e1=2, e2=3)"`. Enumeration order
  and cap semantics stay exactly as they are (Task 3 ports them).

- [ ] **Step 1: Write the failing tests** (append to
      `tools/tests/test_par_search.py`)

```python
def test_finds_rearrange_that_needs_a_split():
    # Regression: split sizes were never passed to einops, so every candidate
    # with a split raised and was skipped, and this one-call solution was missed.
    x = _arange(2, 6)
    target = einops.rearrange(einops.rearrange(x, "a b -> (a b)"), "(p q) -> p q", p=4)
    result = find_one_step(x, target)
    assert result.found is not None
    got = eval(result.found, {"rearrange": einops.rearrange, "x": x})
    assert np.array_equal(got, target)


def test_finds_pooling_reduce():
    x = _arange(4, 4)
    target = einops.reduce(x, "(h h2) (w w2) -> h w", "max", h2=2, w2=2)
    result = find_one_step(x, target)
    assert result.found is not None and result.found.startswith("reduce(")
    got = eval(result.found, {"reduce": einops.reduce, "x": x})
    assert np.array_equal(got, target)


def test_misaligned_reshape_has_no_one_step():
    x = _arange(2, 6)
    target = einops.rearrange(einops.rearrange(x, "a b -> (a b)"), "(p q) -> p q", p=3)
    result = find_one_step(x, target)
    assert result.found is None
    assert result.exhausted
```

- [ ] **Step 2: Run them**

Run: `uv run --project tools pytest tools/tests/test_par_search.py -q`

Expected: `test_finds_rearrange_that_needs_a_split` and
`test_finds_pooling_reduce` FAIL (`found` is `None`);
`test_misaligned_reshape_has_no_one_step` passes (it guards the fix against
over-matching).

- [ ] **Step 3: Pass the split sizes**

While building `lhs_str`, collect `sizes = {name: f}` for every part of a dim
split into two or more factors. Pass `**sizes` to `einops.rearrange` and
`einops.reduce`, and append `, name=size` for each entry to the returned call
string.

- [ ] **Step 4: Run the tests**

Run: `uv run --project tools pytest tools/tests -q`

Expected: all pass.

- [ ] **Step 5: Confirm the course's pars still stand**

Run:

```bash
uv run --project tools python tools/check_levels.py
git diff --exit-code fixtures/level-targets.json
```

Expected: `wrote 41 level targets to …`, no problem lines, and no diff. If a
level now reports `par is N but a 1-step solution exists`, stop and report it to
the user: a course level's par is wrong.

- [ ] **Step 6: Format and commit**

```bash
uvx ruff format tools
git add tools/par_search.py tools/tests/test_par_search.py
git commit -m "fix(tools): par search passes split sizes to einops"
```

---

### Task 2: Seeded random numbers

**Files:**

- Create: `src/game/rng.ts`
- Test: `src/game/rng.test.ts`

**Interfaces:**

- Produces:

```ts
export interface Rng {
  next(): number; // [0, 1)
  int(lo: number, hi: number): number; // inclusive at both ends
  chance(p: number): boolean; // next() < p
  pick<T>(xs: readonly T[]): T;
  shuffle<T>(xs: readonly T[]): T[]; // a new array (Fisher–Yates)
}
export const SEED_PATTERN: RegExp; // /^[0-9a-z]{1,12}$/
export function makeRng(seed: string): Rng;
export function randomSeed(): string; // 6 chars of [0-9a-z], crypto.getRandomValues
```

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- [ ] **Step 2: Run them**

Run: `npx vitest run src/game/rng.test.ts`

Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/game/rng.ts`**

The FNV-1a 32-bit hash of the seed string seeds mulberry32.
`int(lo, hi) = lo + Math.floor(next() * (hi - lo + 1))`.

- [ ] **Step 4: Run them**

Run: `npx vitest run src/game/rng.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/rng.ts src/game/rng.test.ts
git commit -m "feat(game): seeded random numbers"
```

---

### Task 3: One-call search in TypeScript

**Files:**

- Create: `src/game/oneStep.ts`
- Test: `src/game/oneStep.test.ts`

**Interfaces:**

- Consumes: `rearrange`, `reduce`, `tensorsEqual`, `EinopsError`, `Tensor`,
  `Step`, `Reduction` from `src/engine`.
- Produces:

```ts
export interface OneStepResult {
  found: Step | null;
  exhausted: boolean;
}
export const SEARCH_CAP = 20_000;
export function findOneStep(
  x: Tensor,
  target: Tensor,
  maxCandidates = SEARCH_CAP,
): OneStepResult;
```

A faithful port of the fixed `find_one_step` (Task 1). It must keep the same
factorizations, the same `e0, e1, …` names, the same greedy grouping (`_group`)
and the same order: itertools `product` order (last dim varies fastest), then
`permutations` and `combinations` in itertools index order, then the reductions
`mean, sum, max, min`. Counting is the same too (the cap is checked before each
candidate), and so is the early return for a growing target
(`{ found: null, exhausted: false }`). Sizes cover every part of a split dim.
Catch only `EinopsError` per candidate. The Python check (Task 6) re-runs the
Python search on puzzles this search passed, so both must agree on `exhausted`.

- [ ] **Step 1: Write the failing tests** (the cases of
      `tools/tests/test_par_search.py`)

```ts
const solves = (x: Tensor, t: Tensor, r: OneStepResult) =>
  r.found !== null && tensorsEqual(applyStep(x, r.found), t);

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
```

- [ ] **Step 2: Run them**

Run: `npx vitest run src/game/oneStep.test.ts`

Expected: FAIL (module not found).

- [ ] **Step 3: Implement `findOneStep` in `src/game/oneStep.ts`**

- [ ] **Step 4: Run them**

Run: `npx vitest run src/game/oneStep.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/oneStep.ts src/game/oneStep.test.ts
git commit -m "feat(game): one-call search in TypeScript"
```

---

### Task 4: Random calls built through the builder

**Files:**

- Create: `src/game/randomCall.ts`
- Test: `src/game/randomCall.test.ts`

**Interfaces:**

- Consumes: `Rng` (Task 2); `createBuilder`, `splitAxis`, `move`, `addNewAxis`,
  `setReduction`, `toStep`, `elementaryAxes`, `BuilderState` from
  `src/game/builder.ts`; `uniqueName` from `src/game/axisNames.ts`;
  `parsePattern` from `src/engine`.
- Produces:

```ts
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
export function randomCall(
  rng: Rng,
  axes: AxisInfo[],
  spec: CallSpec,
): BuilderState | null;

export interface CallShape {
  op: Op;
  splits: number; // left groups with two or more names
  merges: number; // right groups with two or more names
  reordered: boolean; // left names kept on the right appear in another order
  binned: string[]; // left names missing on the right
  newAxes: string[]; // right names missing on the left
}
export function describeCall(step: Step): CallShape;
// splits + merges + (reordered ? 1 : 0) + (op !== 'rearrange' ? 1 : 0)
export function complexity(shape: CallShape): number;
```

Rules for `randomCall`:

- It builds the state only through builder functions (`createBuilder`, then
  `splitAxis`, `setReduction` and `move` to the bin, then `addNewAxis` and
  `move` into place), never by writing `BuilderState` fields. If any builder
  `Result` fails, it returns `null`.
- Random splits pick axes whose size has a factor pair with both factors at
  least 2 (4 as 2 × 2, 6 as 2 × 3 or 3 × 2, and so on). Part names are
  `uniqueName(axis + '1')` and `uniqueName(axis + '2')` against every name in
  use.
- Output sequence: the kept elementary axes in input order, or in a different
  order when `reorder` is set (redraw a shuffle that equals input order, up to
  10 times, then `null`). New axes go in at random positions. Then `merges`
  disjoint adjacent pairs become groups, and the two `forcedGroup` axes are one
  adjacent group in the given order.
- It never puts the two parts of one split side by side in their original order
  in a group (that undoes the split).
- It returns `null` when the spec can't be met: too few splittable axes,
  `reorder` with fewer than two kept axes, output rank outside 1 to 4, a `bin`
  that leaves no kept axis, or too few adjacent pairs.

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- `describeCall` and `complexity`, as an `it.each` over:

```ts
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
// expect(describeCall(step)).toEqual({ op: step.op, ...shape });
// expect(complexity(describeCall(step))).toBe(n);
```

- `honors the spec or returns null`: for
  `{ op: 'rearrange', splits: 1, merges: 1, reorder: true }`, every non-null
  result gives `describeCall(stepOf(s))` with `splits` 1, `merges` 1,
  `reordered` true, and at least 150 of the 200 are non-null.
- `reduces as asked`: `{ op: 'reduce', bin: 2, reduction: 'max' }` is non-null
  for all 200, and each step has `binned.length === 2` and
  `reduction === 'max'`.
- `repeats as asked`: `{ op: 'repeat', newAxes: 1 }` is non-null for all 200;
  each step has one new axis, with size in `sizes` from 2 to 4.
- `keeps output rank from 1 to 4`: for
  `{ op: 'rearrange', splits: 2, reorder: true }`, every non-null result has
  `parsePattern(step.pattern).right.length` from 1 to 4.
- `never undoes its own split`: for `{ op: 'rearrange', splits: 1, merges: 1 }`,
  no right group is exactly a split's two parts in their original order.
- `honors forcedSplits and forcedGroup`:
  `{ op: 'rearrange', forcedGroup: ['h', 'w'] }` gives a right group `(h w)`.
  With `forcedSplits: [{ axis: 'w', sizes: [3, 2] }]` and `reorder: true`, the
  left side has the group `(w1 w2)` and `sizes` is `{ w1: 3, w2: 2 }`.
- `returns null when the spec can't be met`: `splits: 1` on
  `[{ name: 'a', size: 2 }, { name: 'b', size: 3 }]`, and `reorder: true` on
  `[{ name: 'a', size: 4 }]`.
- `is deterministic per seed`: two runs over `SEEDS` are `toEqual`.

- [ ] **Step 2: Run them**

Run: `npx vitest run src/game/randomCall.test.ts`

Expected: FAIL (module not found).

- [ ] **Step 3: Implement `randomCall`, `describeCall` and `complexity` in
      `src/game/randomCall.ts`**

- [ ] **Step 4: Run them**

Run: `npx vitest run src/game/randomCall.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/randomCall.ts src/game/randomCall.test.ts
git commit -m "feat(game): random calls built through the builder"
```

---

### Task 5: The puzzle generator

**Files:**

- Create: `src/game/endless.ts`
- Test: `src/game/endless.test.ts`

**Interfaces:**

- Consumes: `makeRng` (Task 2); `findOneStep` (Task 3); `randomCall`,
  `describeCall`, `complexity` (Task 4); `nextAxes`, `toStep`, `resolveLevel`,
  `applyStep`, `tensorsEqual`, `numel`.
- Produces:

```ts
export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: readonly Difficulty[]; // ['easy', 'medium', 'hard']
export function isDifficulty(s: string): s is Difficulty;
export const TILE_CAP = 200;
export const MAX_RANK = 4;
export const SIZES = [2, 3, 4, 6] as const;
export const AXIS_NAMES = ['b', 'c', 'h', 'w', 't', 'k', 'x', 'y'] as const;
export const MAX_ATTEMPTS = 500;
export function puzzleId(difficulty: Difficulty, seed: string): string; // `endless-${difficulty}-${seed}`
export function misalignedSplits(
  outer: number,
  inner: number,
): [number, number][];
export function generateLevelFile(
  difficulty: Difficulty,
  seed: string,
): LevelFile;
export function generatePuzzle(
  difficulty: Difficulty,
  seed: string,
): ResolvedLevel; // resolveLevel(generateLevelFile(…), 'tiles')
```

The `LevelFile`: `id: puzzleId(…)`, `title: 'Endless practice'`,
`mode: 'puzzle'`, `start: { shape, axes }` (no `fill`), the solution steps,
`allowed_ops: ['rearrange', 'reduce', 'repeat']`, `hints: []`.

Generation uses one `makeRng(`${difficulty}/${seed}`)`. Each attempt draws a
start, then the steps (each from `randomCall` and `toStep`, where step 2 works
on `nextAxes` of step 1). The first candidate that passes the filters wins.
After `MAX_ATTEMPTS`, throw `Error(`no ${difficulty} puzzle for seed ${seed}`)`.

Start: rank and element cap by difficulty. Easy is rank 2 to 3 with at most 48
elements, medium rank 2 to 4 with at most 144, hard rank 2 to 3 with at most 96.
These are tuning constants; lower hard's cap if the timing test fails. Sizes are
drawn from `SIZES` and redrawn while over the cap. Names are the first `rank` of
a shuffled `AXIS_NAMES`.

Recipes:

- **Easy:** one of, equally likely: `{ op: 'rearrange', reorder: true }`;
  `{ op: 'rearrange', merges: 1 }`;
  `{ op: 'reduce', bin: 1, reduction: pick of the four }`;
  `{ op: 'repeat', newAxes: 1 }`.
- **Medium:** the op is rearrange 0.4, reduce 0.3 or repeat 0.3.
  `splits = int(0, 2)`, `merges = int(0, 2)`, `reorder = chance(0.5)`. For
  reduce, `bin = int(1, 2)` and the reduction is picked. For repeat, `newAxes`
  is 1, or 2 with chance 0.2. Keep the call only if `describeCall` gives
  complexity ≥ 2 and (`splits ≥ 1` or op ≠ rearrange).
- **Hard:** the three families equally likely.
  - Reduce and repeat: step 1 is `reduce` with `splits` int(0, 1), `bin`
    int(1, 2) and a picked reduction. Step 2 is `repeat` with `merges` int(0, 1)
    and `newAxes` 1. Only this order is generated: a repeat-then-reduce that
    leaves the new axes alone gives the same targets as some reduce-then-repeat
    and adds no new puzzles. Players may still solve either way.
  - Two reductions: the start has rank exactly 3. Step 1 is `reduce` with `bin`
    1 and reduction r1; step 2 is `reduce` with `bin` 1 and r2. r2 ≠ r1, and
    {r1, r2} ≠ {mean, sum}. Either step may have `splits` int(0, 1).
  - Misaligned reshape: pick start axes A (outer) and B (inner) with
    `misalignedSplits(size(A), size(B))` non-empty, B directly after A in the
    start's axis order. Step 1 is `rearrange` with `forcedGroup: [A, B]` and
    everything else in order, so it is a plain merge. Step 2 is rearrange (0.7)
    or reduce (0.3). Its `forcedSplits` splits the merged axis (its name from
    `nextAxes`) into `pick(misalignedSplits(…))`, with `reorder: true`, `merges`
    int(0, 1), and for reduce `bin` 1.

`misalignedSplits(outer, inner)`: for n = outer × inner, all `[n / q, q]` for
divisors q of n with 2 ≤ q ≤ n / 2, `q % inner !== 0` and `inner % q !== 0`, in
increasing q.

Filters for every difficulty: each tensor (the start and each step's result) has
rank 1 to `MAX_RANK` and at most `TILE_CAP` elements; each step's result differs
from its input (`tensorsEqual` false); the target differs from the start. Hard
only: when `numel(target) ≤ numel(start)`, `findOneStep(start, target)` must
return `{ found: null, exhausted: true }`. Otherwise the ops must be
`['reduce', 'repeat']` and the target must lack at least one start value.

- [ ] **Step 1: Write the failing tests**

```ts
const SEEDS = Array.from({ length: 100 }, (_, i) => `s${i}`);
const EXTRA = Array.from({ length: 200 }, (_, i) => `r${i}`);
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
```

- `misalignedSplits`: `(2, 6)` gives `[[3, 4]]`, `(3, 4)` gives
  `[[4, 3], [2, 6]]`, `(2, 3)` gives `[[3, 2]]`, `(2, 2)` gives `[]`.
- `isDifficulty`: true for `'easy'`, `'medium'` and `'hard'`; false for
  `'Easy'`, `'insane'` and `''`.
- `is deterministic`: for each difficulty, `generateLevelFile(d, 'k3x9')` is
  `toEqual` to a second call.
- `varies between seeds`: for each difficulty, at least 80 of the 100 `SEEDS`
  give distinct `JSON.stringify(generateLevelFile(d, s))`.
- `fills the level fields`: id `endless-${d}-${s}`, title `'Endless practice'`,
  mode `'puzzle'`, all three `allowed_ops`, `hints` `[]`, `start.fill`
  undefined.
- `stays within the caps and changes something at every step`: for each
  difficulty and seed, every tensor has rank 1 to 4 and at most 200 elements,
  consecutive tensors differ, and the target differs from the start.
- `easy is one simple call`: one step, `describeCall` with `splits` 0 and
  complexity 1.
- `medium is one richer call`: one step, complexity ≥ 2, and `splits ≥ 1` or op
  ≠ rearrange.
- `hard is two calls from the three families`: two steps, and the ops are one of
  `['reduce', 'repeat']`, `['reduce', 'reduce']`, `['rearrange', 'rearrange']`
  or `['rearrange', 'reduce']`. When both are reduce, the reductions differ and
  aren't `{mean, sum}`.
- `no hard puzzle fits in one call`: when the target is no larger than the
  start, `findOneStep(l.start, l.target)` is `{ found: null, exhausted: true }`.
  Otherwise the ops are `['reduce', 'repeat']` and `lacksAStartValue(l)` holds.
- `solutions use only what the builder builds`: no step pattern matches
  `/(^|[\s(])\d+(?=[\s)]|$)/` (unit or anonymous axes), and every repeat size in
  `sizes` is at most `MAX_NEW_AXIS_SIZE`.
- `any seed works`: for each difficulty, every seed in `EXTRA` generates without
  throwing.
- `generates fast enough`: over `s0`–`s29`, the mean `generatePuzzle` time
  (`performance.now()`, cache bypassed) is under 15 ms for easy and medium and
  under 100 ms for hard.

- [ ] **Step 2: Run them**

Run: `npx vitest run src/game/endless.test.ts`

Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/game/endless.ts`**

- [ ] **Step 4: Run them**

Run: `npx vitest run src/game/endless.test.ts`

Expected: PASS. If `generates fast enough` fails for hard, lower hard's start
cap (or its rank) and rerun. Don't loosen the bound.

- [ ] **Step 5: Commit**

```bash
git add src/game/endless.ts src/game/endless.test.ts
git commit -m "feat(game): endless puzzle generator"
```

---

### Task 6: The sample, verified with real einops

**Files:**

- Create: `tools/check_endless.py`, `tools/tests/test_check_endless.py`
- Create: `src/game/endlessSample.ts`, `src/game/endlessSample.test.ts`
- Create (generated): `fixtures/endless-sample.json`,
  `fixtures/endless-verified.json`
- Modify: `package.json` (script `endless:sample`)

**Interfaces:**

- Consumes: `generateLevelFile`, `generatePuzzle`, `DIFFICULTIES`, `Difficulty`
  (Task 5); `make_start`, `apply_step`, `TILE_CAP`, `MAX_RANK` from
  `tools/levels_lib.py`; `find_one_step` (Task 1).
- Produces:

```ts
export const SAMPLE_SEEDS: readonly string[]; // 'v0' … 'v99'
export interface SamplePuzzle {
  difficulty: Difficulty;
  seed: string;
  start: { shape: number[]; axes: string[] };
  solution: Step[];
}
export function samplePuzzles(): SamplePuzzle[]; // DIFFICULTIES × SAMPLE_SEEDS, in that order
```

```python
def check_puzzle(p: dict) -> tuple[list[str], dict | None]: ...
def write_verified(sample: Path, out: Path) -> int: ...  # 0 and writes only when clean
```

A verified entry is the sample entry plus
`"target": {"shape": [...], "values": [...]}` from real einops. `write_verified`
writes `json.dumps(entries, indent=1) + "\n"`. Its `main()` reads
`fixtures/endless-sample.json` and writes `fixtures/endless-verified.json`.

`check_puzzle` reports problems as `f"{difficulty}/{seed}: …"`. It checks that:

- shape and axes have the same length and there's no `fill`;
- easy and medium have one step and hard has two;
- each step runs in einops, each result has rank ≤ `MAX_RANK` and size ≤
  `TILE_CAP`, and each result differs from its input;
- the target differs from the start;
- for hard puzzles whose target is no larger than the start, `find_one_step`
  finds nothing (`"one call does it: …"`) and is exhausted
  (`"search incomplete"`);
- for hard puzzles whose target is larger, the ops are `["reduce", "repeat"]`
  and the target lacks a start value.

- [ ] **Step 1: Write the failing Python tests**
      (`tools/tests/test_check_endless.py`)

```python
def _p(difficulty, shape, axes, solution):
    return {"difficulty": difficulty, "seed": "t", "start": {"shape": shape, "axes": axes}, "solution": solution}

def test_good_easy_puzzle_passes_with_the_einops_target():
    problems, entry = check_puzzle(_p("easy", [2, 3], ["h", "w"], [{"op": "rearrange", "pattern": "h w -> w h", "sizes": {}}]))
    assert problems == []
    assert entry["target"] == {"shape": [3, 2], "values": [0.0, 3.0, 1.0, 4.0, 2.0, 5.0]}

def test_hard_puzzle_that_one_call_does_fails():
    steps = [{"op": "rearrange", "pattern": "a b -> (a b)", "sizes": {}},
             {"op": "rearrange", "pattern": "(p q) -> p q", "sizes": {"p": 4}}]
    problems, _ = check_puzzle(_p("hard", [2, 6], ["a", "b"], steps))
    assert any("one call does it" in p for p in problems)

def test_growing_hard_puzzle_must_reduce_then_repeat():
    steps = [{"op": "rearrange", "pattern": "h w -> w h", "sizes": {}},
             {"op": "repeat", "pattern": "w h -> w h r", "sizes": {"r": 2}}]
    problems, _ = check_puzzle(_p("hard", [2, 3], ["h", "w"], steps))
    assert problems

def test_step_that_changes_nothing_fails():
    problems, _ = check_puzzle(_p("easy", [2, 3], ["h", "w"], [{"op": "rearrange", "pattern": "h w -> h w", "sizes": {}}]))
    assert problems

def test_wrong_step_count_fails():
    steps = [{"op": "rearrange", "pattern": "h w -> w h", "sizes": {}}] * 2
    problems, _ = check_puzzle(_p("easy", [2, 3], ["h", "w"], steps))
    assert problems

def test_write_verified_writes_only_when_clean(tmp_path):
    good = _p("easy", [2, 3], ["h", "w"], [{"op": "rearrange", "pattern": "h w -> w h", "sizes": {}}])
    bad = _p("easy", [2, 3], ["h", "w"], [{"op": "rearrange", "pattern": "h w -> h w", "sizes": {}}])
    sample, out = tmp_path / "s.json", tmp_path / "v.json"
    sample.write_text(json.dumps([good, bad]))
    assert write_verified(sample, out) == 1 and not out.exists()
    sample.write_text(json.dumps([good]))
    assert write_verified(sample, out) == 0
    assert json.loads(out.read_text())[0]["target"]["shape"] == [3, 2]
```

- [ ] **Step 2: Run them**

Run: `uv run --project tools pytest tools/tests/test_check_endless.py -q`
Expected: FAIL (`ModuleNotFoundError: check_endless`).

- [ ] **Step 3: Implement `tools/check_endless.py`**

- [ ] **Step 4: Run them**

Run: `uv run --project tools pytest tools/tests -q`

Expected: all pass.

- [ ] **Step 5: Write the sample module and its test**

`src/game/endlessSample.test.ts`:

```ts
import verified from '../../fixtures/endless-verified.json';
type Verified = SamplePuzzle & {
  target: { shape: number[]; values: number[] };
};
const entries = verified as Verified[];

it('the sample file matches the generator', async () => {
  await expect(
    JSON.stringify(samplePuzzles(), null, 1) + '\n',
  ).toMatchFileSnapshot('../../fixtures/endless-sample.json');
});
it('real einops verified exactly this sample', () => {
  expect(entries.map(({ target: _t, ...rest }) => rest)).toEqual(
    samplePuzzles(),
  );
});
it.each(entries.map((e) => [e.difficulty, e.seed, e] as const))(
  '%s/%s: the engine gives the einops target',
  (d, seed, e) => {
    const t = generatePuzzle(d, seed).target;
    expect(t.shape).toEqual(e.target.shape);
    e.target.values.forEach((v, i) =>
      expect(Math.abs(t.values[i] - v)).toBeLessThanOrEqual(1e-9),
    );
  },
);
```

Add to `package.json` scripts:
`"endless:sample": "vitest run src/game/endlessSample.test.ts -u"`.

- [ ] **Step 6: Generate and verify the fixtures**

```bash
echo '[]' > fixtures/endless-verified.json   # placeholder so the import resolves
npm run endless:sample                        # writes fixtures/endless-sample.json; the other tests fail for now
uv run --project tools python tools/check_endless.py
```

Expected: the check prints `wrote 300 verified puzzles to …` and no problem
lines. A problem line is a generator bug: fix it in Task 5's code (with a test
in `endless.test.ts` that fails first), then repeat this step.

- [ ] **Step 7: Run the whole suite**

Run: `npm test && npm run check`

Expected: all pass.

- [ ] **Step 8: Format and commit**

```bash
uvx ruff format tools
git add tools/check_endless.py tools/tests/test_check_endless.py src/game/endlessSample.ts \
  src/game/endlessSample.test.ts fixtures/endless-sample.json fixtures/endless-verified.json package.json
git commit -m "test: verify an endless sample against real einops"
```

---

### Task 7: Routes, the solved count, and app state

**Files:**

- Modify: `src/router.ts`, `src/router.test.ts`
- Create: `src/game/tally.ts`, `src/game/tally.test.ts`
- Modify: `src/ui/appState.ts`

**Interfaces:**

- Consumes: `Difficulty`, `isDifficulty` (Task 5); `SEED_PATTERN` (Task 2).
- Produces:

```ts
// router.ts
export type Route =
  | … // existing
  | { page: 'endless'; puzzle?: { difficulty: Difficulty; seed: string } };
export function endlessHash(difficulty: Difficulty, seed: string): string; // `#/endless/${difficulty}/${seed}`
// tally.ts
export interface Tally {
  record(puzzleId: string, answerShown: boolean): void; // counts a puzzle once, never with answerShown
  count(): number;
}
export function createTally(): Tally;
// appState.ts
export const tally: Tally;
export const endlessPrefs: { difficulty: Difficulty }; // starts 'easy'; memory only
```

- [ ] **Step 1: Write the failing tests**

Add to the `parseRoute` table in `src/router.test.ts`:

```ts
['#/endless', { page: 'endless' }],
['#/endless/medium/k3x9', { page: 'endless', puzzle: { difficulty: 'medium', seed: 'k3x9' } }],
['#/endless/', { page: 'notFound' }],
['#/endless/easy', { page: 'notFound' }],
['#/endless/easy/', { page: 'notFound' }],
['#/endless/insane/k3x9', { page: 'notFound' }],
['#/endless/easy/K3X9', { page: 'notFound' }],
['#/endless/easy/a-b', { page: 'notFound' }],
['#/endless/easy/k3x9/x', { page: 'notFound' }],
[`#/endless/easy/${'a'.repeat(13)}`, { page: 'notFound' }],
```

Then `it('endlessHash round-trips through parseRoute')`:
`endlessHash('hard', 'abc')` is `'#/endless/hard/abc'`, and parsing it gives
`{ page: 'endless', puzzle: { difficulty: 'hard', seed: 'abc' } }`.

`src/game/tally.test.ts`:

- `counts a solved puzzle once`: `record('p1', false)` twice gives `count()` 1.
- `doesn't count a puzzle solved after showing its answer`: `record('p2', true)`
  gives 0.
- `counts a later solve without the answer`: `record('p2', true)` then
  `record('p2', false)` gives 1.
- `keeps tallies apart`: recording on one `createTally()` leaves another at 0.

- [ ] **Step 2: Run them**

Run: `npx vitest run src/router.test.ts src/game/tally.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement the routes, `endlessHash`, `createTally`, and the two
      exports in `src/ui/appState.ts`**

- [ ] **Step 4: Run them**

Run: `npx vitest run src/router.test.ts src/game/tally.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/router.ts src/router.test.ts src/game/tally.ts src/game/tally.test.ts src/ui/appState.ts
git commit -m "feat: endless routes and the solved count"
```

---

### Task 8: Share the board and the solved banner

A refactor with no change in behavior. The existing unit and e2e suites are the
gate.

**Files:**

- Create: `src/ui/Board.svelte`, `src/ui/SolvedBanner.svelte`
- Modify: `src/ui/LevelScreen.svelte`

**Interfaces:**

- Produces the props of the two components:

```ts
// Board.svelte
let {
  level,
  session,
  mode,
  oncommit,
  onundo,
  onreset,
}: {
  level: ResolvedLevel;
  session: Session;
  mode: Mode;
  oncommit: (b: BuilderState) => void;
  onundo: () => void;
  onreset: () => void;
} = $props();
// SolvedBanner.svelte
let {
  level,
  steps,
  commits,
  par,
  next,
}: {
  level: ResolvedLevel;
  steps: readonly Step[];
  commits: number;
  par?: number;
  next?: { href: string; label: string };
} = $props();
```

- `Board` renders, moved as is from LevelScreen: `TargetMini` (with its
  `targetPanel` binding), the start/current and target views (with the
  `columnWidth` binding and the `{#key play}` remount), and `Workspace`, keyed
  by `level.file.id`, with `disabled = isSolved(session)`.
- `SolvedBanner` renders the `solved-banner` paragraph: the stars only when
  `par` is given, "Solved in N commit(s)", " (par P)" only when `par` is given,
  the "Copy as Python" button (the copy state and timer move here from
  LevelScreen), and the `next-btn` link when `next` is given. The copy-failure
  alert and the `copy-fallback` pre follow the paragraph.
- LevelScreen keeps its back link, title, header, intro, `Hints` and steps list.
  It passes `next` as `href: '#/level/' + nextId` with the label `Next level →`.

- [ ] **Step 1: Record the baseline**

Run: `npm run check && npm test && npm run e2e`

Expected: all pass. Note the test counts.

- [ ] **Step 2: Extract the two components and switch LevelScreen to them**

- [ ] **Step 3: Run the same checks**

Run: `npm run check && npm test && npm run e2e`

Expected: all pass, with the same counts as Step 1.

- [ ] **Step 4: Commit**

```bash
git add src/ui/Board.svelte src/ui/SolvedBanner.svelte src/ui/LevelScreen.svelte
git commit -m "refactor(ui): share the board and the solved banner"
```

---

### Task 9: The endless screen

**Files:**

- Create: `src/ui/EndlessScreen.svelte`, `e2e/endless.spec.ts`
- Modify: `src/App.svelte`, `src/ui/CourseMap.svelte`

**Interfaces:**

- Consumes: `generatePuzzle`, `DIFFICULTIES`, `Difficulty` (Task 5);
  `randomSeed` (Task 2); `endlessHash` (Task 7); `tally`, `endlessPrefs` (Task
  7); `Board`, `SolvedBanner` (Task 8); `answerHint`, `stepToPython`;
  `startSession`, `commit`, `undo`, `reset`, `isSolved`.
- `EndlessScreen.svelte` props:
  `{ puzzle?: { difficulty: Difficulty; seed: string } }`. App renders it for
  `route.page === 'endless'`.

Behavior and test ids:

- Without `puzzle`: on mount,
  `location.replace(endlessHash(endlessPrefs.difficulty, randomSeed()))`, so
  Back doesn't bounce off the bare route.
- With `puzzle`: set `endlessPrefs.difficulty`. The level is
  `$derived(generatePuzzle(…))`, and if it throws, render
  `<NotFound message="Puzzle not found" />`. The session is a writable
  `$derived(startSession(level))`, as in LevelScreen. `showResult` and
  `answerShown` start false and reset when the puzzle changes; the page scrolls
  to the top.
- Back link "← Course map"; `<h1>Endless practice</h1>`; `endless-header` reads
  `Easy · 0 solved` (`Medium`, `Hard`; the count is a `$state` copy of
  `tally.count()`).
- Difficulty switch: a `role="group"` labeled "Difficulty" with buttons
  `difficulty-easy`, `difficulty-medium` and `difficulty-hard` (labels Easy,
  Medium, Hard), `aria-pressed` on the current one. A click sets
  `location.hash = endlessHash(d, randomSeed())`.
- `show-result-btn` "Show result": sets `showResult`, after which it's no longer
  rendered. `Board`'s `mode` is `showResult ? 'learn' : 'puzzle'`.
- `show-answer-btn` "Show answer": sets `answerShown`, after which it's no
  longer rendered, and shows
  `<pre data-testid="answer">{answerHint(level.file.solution)}</pre>`.
- `new-puzzle-btn` "New puzzle": `location.hash = endlessHash(d, randomSeed())`.
- On commit: when the session is solved,
  `tally.record(level.file.id, answerShown)` and refresh the count.
- Solved: `SolvedBanner` with no `par`. Its `next` has
  `href: endlessHash(d, nextSeed)`, with `nextSeed` drawn once per puzzle, and
  the label `Next puzzle →`.
- Steps list: `Commits: N` (`step-count`) and the committed calls, as in
  LevelScreen but without par.
- Course map: after the courses, a
  `<section class="chapter card" data-op="mixed" data-testid="endless-card">`
  with `<h2>Endless practice</h2>`, the line "Random puzzles that mix everything
  from the course. Pick easy, medium or hard. No par, no stars.", and
  `<a href="#/endless" data-testid="endless-link">Start practicing →</a>`.

- [ ] **Step 1: Write the failing e2e tests** (`e2e/endless.spec.ts`)

Helpers: read `fixtures/endless-verified.json` with `fs` (as `phone.spec.ts`
reads course.json). `reorder` is the first easy entry whose step is a rearrange
with no parentheses on either side. `outOrder` is its right-hand side split on
spaces. `solveReorder(page)` places `chip-<name>` on `output-zone` in
`outOrder`, then clicks `commit-btn`. `resultHeading` is as in `play.spec.ts`.
`url` is `'/#/endless/easy/' + reorder.seed`.

Tests:

- `the course map opens endless practice`: `goto('/')`, click `endless-link`;
  the URL matches `/#\/endless\/easy\/[0-9a-z]{6}$/` and `endless-header`
  contains `Easy · 0 solved`.
- `solves a puzzle and counts it`: `goto(url)`, `solveReorder`; `solved-banner`
  contains `Solved in 1 commit`; `stars` has count 0; `endless-header` contains
  `1 solved`; `localStorage.getItem('einops.game/progress/v1')` is `null`. Click
  `next-btn`: the URL changes, the banner is gone, and the header still says
  `1 solved`.
- `show result lasts for this puzzle only`: `goto(url)`; `resultHeading` has
  count 0; click `show-result-btn`; `resultHeading` is visible. Click
  `new-puzzle-btn`: `resultHeading` has count 0 and `show-result-btn` is
  visible.
- `show answer shows the solution, and the puzzle doesn't count`: `goto(url)`;
  click `show-answer-btn`; `answer` has text
  `Answer: rearrange(x, '${reorder.solution[0].pattern}')`. Then `solveReorder`:
  the banner is visible and the header contains `0 solved`.
- `the difficulty switch starts a puzzle at that difficulty`: `goto(url)`, click
  `difficulty-hard`; the URL matches `/#\/endless\/hard\/[0-9a-z]{6}$/`,
  `difficulty-hard` has `aria-pressed="true"`, and the header contains `Hard`.
- `Back brings the same puzzle back, reset`: `goto(url)`; save the target
  panel's text (the second `tensor-panel`); click `show-result-btn`, then
  `new-puzzle-btn`, then `page.goBack()`. The URL ends with `url`, the target
  panel has the saved text, and `show-result-btn` is visible.
- `bad puzzle URLs show not found`: `goto('/#/endless/easy/K3X9')` shows the
  not-found page (match `NotFound.svelte`'s text).

- [ ] **Step 2: Run them**

Run: `npx playwright test e2e/endless.spec.ts --project chromium`

Expected: FAIL (`endless-link` not found).

- [ ] **Step 3: Implement `EndlessScreen.svelte`, the App route and the map
      card**

- [ ] **Step 4: Run the checks**

Run:

```bash
npm run check && npm test
npx playwright test e2e/endless.spec.ts --project chromium
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/ui/EndlessScreen.svelte src/App.svelte src/ui/CourseMap.svelte e2e/endless.spec.ts
git commit -m "feat(ui): endless practice screen"
```

---

### Task 10: Phone flow, README, final checks

**Files:**

- Modify: `e2e/phone.spec.ts`, `README.md`

- [ ] **Step 1: Write the phone test** (in `e2e/phone.spec.ts`, with the same
      fixture helper as Task 9)

`endless practice plays by tapping`: `goto` the reorder puzzle. Before solving,
`show-result-btn`, `show-answer-btn`, `new-puzzle-btn` and the three difficulty
buttons are each at least 44 px tall, and `sideways(page)` ≤ 0. Then tap each
chip followed by `output-zone` in order, tap `commit-btn`, and expect
`solved-banner` to be visible.

- [ ] **Step 2: Run it**

Run: `npx playwright test e2e/phone.spec.ts --project phone`

Expected: PASS. If a button is under 44 px, fix its CSS in
`EndlessScreen.svelte` and rerun.

- [ ] **Step 3: Update the README**

Under "The course", add an "Endless practice" paragraph covering what is
generated, the three difficulties, Show result, Show answer, no par or stars,
and nothing saved. Under "Development", add the sample workflow: after changing
the generator, run `npm run endless:sample`, then
`uv run --project tools python tools/check_endless.py`, then `npm test`, and
commit both fixtures.

- [ ] **Step 4: Final verification**

Run:

```bash
npm run format && uvx ruff format tools
npm run check && npm test
uv run --project tools pytest tools/tests -q
npm run e2e
```

Expected: everything passes, and `git status` shows only the intended changes.

- [ ] **Step 5: Play it**

Run `npm run dev`, play about 10 puzzles per difficulty, and list any that felt
like duds or were wrong for their difficulty in the hand-off. (The spec leaves
tuning to play.) The phone timing budget (hard under about 200 ms) is a manual
check on a real phone, so leave it to the user.

- [ ] **Step 6: Commit**

```bash
git add e2e/phone.spec.ts README.md
git commit -m "docs: endless practice in the README; phone flow"
```
