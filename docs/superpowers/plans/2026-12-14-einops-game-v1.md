# einops.game v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use
> superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static browser game that teaches einops: drag axis chips to build
`rearrange` / `reduce` / `repeat` calls that turn a start tensor into a target,
across one ~41-level course.

**Architecture:** A pure TypeScript einops engine (no UI) is held to real einops
by golden fixtures generated in Python. A pure game layer (levels, the
drag-builder state model, sessions, progress, code generation) sits on the
engine. Svelte 5 components render it. Levels are JSON files that a Python
checker runs through real einops.

**Tech Stack:** Vite, TypeScript, Svelte 5 (runes), Vitest, Playwright,
Prettier; Python 3.11+ with `uv`, `einops>=0.8.2`, `numpy`, `pytest`, `ruff`.

**Spec:** `docs/superpowers/specs/2026-12-14-einops-game-design.md`

## Global Constraints

- Semantics identical to real einops: the golden test (Task 4) and the level
  target test (Task 6) pass at every commit once they exist.
- Static site only: no backend, accounts, analytics, or runtime network calls.
- Out of scope: typed code input, `einsum`, `pack`/`unpack`, ellipsis `...` (the
  parser rejects it with code `unsupported`), the GPT course. Phones are in
  scope from Task 18b (user decision 2026-12-14).
- Every tensor is float. Copied Python builds float arrays (`np.arange(24.0)`,
  `np.array([...], dtype=float)`).
- Tile levels: start, target and every intermediate of the reference solution
  have at most 200 elements and rank ≤ 4. Pixel levels: at most 4096 elements.
- Footer on every page: "Unofficial fan project, not affiliated with einops."
  with links to <https://github.com/arogozhnikov/einops> and
  <https://einops.rocks>, and an About link. No einops logo anywhere.
- User-facing text in American English.
- Python runs with `uv`; format with `uvx ruff format tools`. Format TS and
  Svelte with `npx prettier --write .`.
- Never name a directory with the word "data" (the user's guard hook prompts on
  it). Fixtures live in `fixtures/`, content in `src/content/`.
- Local port binding is blocked in this sandbox: `npm run dev`,
  `npm run preview` and `npm run e2e` fail with EPERM inside it. Run that one
  command unsandboxed, or ask the user to set
  `sandbox.network.allowLocalBinding: true`.
- Every level has `mode`: `learn` (all of chapter 0 and each chapter's first
  level) or `puzzle` (the rest). Puzzle levels never show the live result or the
  match indicator. Stars count every commit made; undo and reset don't give one
  back (spec: Learning and puzzle levels; added by the user 2026-12-14).
- From Task 15d on, the look follows
  `docs/superpowers/specs/2026-12-14-visual-style-design.md` (approved by the
  user): operation colors, depth shaded inside pieces only, flat containers with
  a soft tinted outline, and its text-color rule for contrast.
- One commit per task on branch `build/v1`; messages end with the
  `Co-Authored-By` line from the session's attribution reminder.

## Review Focus

1. A player makes a huge tensor with `repeat`: new-axis sizes are 1–8, the
   engine refuses results over 100,000 elements, and views over the draw cap
   show "Too big to draw" instead of freezing (Tasks 3, 9, 12).
2. localStorage holds corrupt JSON or throws (Safari private mode): progress
   starts empty and the game keeps working in memory (Task 10).
3. A merged axis name clashes with another axis or a Python keyword (`i` + `f`
   gives `if`): it gets the smallest numeric suffix from 2 up, so generated code
   stays valid (Task 9).
4. A split with bad sizes (non-divisor, 0, negative, fractional, two blanks,
   wrong product, duplicate or invalid part names): a plain-words message and no
   state change (Task 8).
5. A URL names a level that doesn't exist: "Level not found" with a link to the
   course map (Task 15). A course listing a missing level file fails the checker
   (Task 6).

## File Map

```text
package.json vite.config.ts tsconfig.json svelte.config.js playwright.config.ts
.prettierrc .gitignore index.html README.md
src/main.ts src/App.svelte src/router.ts
src/engine/   tensor.ts errors.ts pattern.ts ops.ts index.ts  (+ *.test.ts)
src/game/     types.ts level.ts course.ts builder.ts axisNames.ts session.ts
              progress.ts codegen.ts  (+ *.test.ts)
src/ui/       format.ts colors.ts layout.ts (+ tests) dnd.ts
              TensorView TileGrid PixelGrid Chip Workspace SplitDialog
              LevelScreen CourseMap About Footer NotFound  (.svelte)
src/content/  courses/einops-basics/course.json
              courses/einops-basics/levels/<id>.json
              assets/letters.json
tools/        pyproject.toml levels_lib.py golden_cases.py make_fixtures.py
              check_levels.py par_search.py make_letters.py
              tests/test_check_levels.py tests/test_par_search.py
fixtures/     einops-golden.json level-targets.json   (generated, committed)
e2e/          smoke.spec.ts play.spec.ts teaching.spec.ts
```

Unit tests sit next to their module and run in Vitest's node environment. Svelte
components get no unit tests; Playwright covers them. In test tables, `A` is
`arange`, and a row's name is the test's name.

---

### Task 1: Repository and toolchain

**Files:** Create the app scaffold (`package.json`, `vite.config.ts`,
`tsconfig.json`, `svelte.config.js`, `index.html`, `src/main.ts`,
`src/App.svelte`, `.prettierrc`, `.gitignore`), `tools/pyproject.toml`,
`src/engine/tensor.ts`, `src/engine/tensor.test.ts`

**Interfaces:**

- Produces (`src/engine/tensor.ts`):

  ```ts
  export interface Tensor {
    readonly shape: readonly number[];
    readonly values: readonly number[]; // row-major
    readonly origins: readonly number[]; // flat index in the level's start tensor, or NO_ORIGIN
  }
  export const NO_ORIGIN = -1;
  export function numel(shape: readonly number[]): number; // [] → 1
  export function arange(shape: readonly number[]): Tensor; // values = origins = 0..n-1
  export function fromValues(
    shape: readonly number[],
    values: readonly number[],
  ): Tensor; // throws on length mismatch
  export function tensorsEqual(a: Tensor, b: Tensor, tol?: number): boolean; // shape + values, tol 1e-9; ignores origins
  ```

- [ ] **Step 1: Initialize git.** `git init -b main` writes `.git/config`, so
      run that one command unsandboxed. Commit `docs/` on `main` as "docs:
      design and plan", then `git switch -c build/v1`.
- [ ] **Step 2: Scaffold.** The root isn't empty: run create-vite with the
      `svelte-ts` template in the scratchpad and copy its files in. Then:

  ```sh
  npm install -D vitest @playwright/test prettier prettier-plugin-svelte svelte-check
  ```

  Scripts: `dev`, `build`, `preview`, `test` (`vitest run`), `check`
  (`svelte-check`), `e2e` (`playwright test`), `format`. Vitest:
  `include: ['src/**/*.test.ts']`, `environment: 'node'`. `.gitignore`:
  `node_modules`, `dist`, `.superpowers`, `test-results`, `playwright-report`,
  `tools/.venv`, `__pycache__`.

- [ ] **Step 3: Python tooling.** `tools/pyproject.toml`: project
      `einops-game-tools`, `requires-python = ">=3.11"`, deps `einops>=0.8.2`
      and `numpy>=2`, dev dep `pytest`, `[tool.uv] package = false`,
      `[tool.pytest.ini_options] pythonpath = ["."]`. Verify that
      `uv run --project tools python -c "import einops"` succeeds.
- [ ] **Step 4: Write the failing tests** (`tensor.test.ts`):

  | test                                   | expect                                                                                   |
  | -------------------------------------- | ---------------------------------------------------------------------------------------- |
  | arange fills values and origins        | `A([2,3])`: shape `[2,3]`, values and origins `[0..5]`                                   |
  | numel of a scalar shape is 1           | `numel([]) === 1`                                                                        |
  | fromValues rejects a length mismatch   | `fromValues([2,2],[1,2,3])` throws                                                       |
  | tensorsEqual ignores origins, tol 1e-9 | `[1,2]` equals `[1+1e-12,2]` with origins `[-1,-1]`; shape `[2]` vs `[1,2]` is not equal |

- [ ] **Step 5:** `npm test` → FAIL (module missing).
- [ ] **Step 6:** Implement `tensor.ts`.
- [ ] **Step 7:** `npm test` → PASS; `npm run build` succeeds; `npm run check` →
      0 errors.
- [ ] **Step 8: Commit** "chore: scaffold app, tooling, tensor type".

### Task 2: Pattern parser

**Files:** Create `src/engine/errors.ts`, `src/engine/pattern.ts`,
`src/engine/pattern.test.ts`

**Interfaces:**

- Produces:

  ```ts
  // errors.ts
  export type EinopsErrorCode =
    | "syntax" | "rank" | "unknown-axis" | "missing-axis"
    | "duplicate-axis" | "size" | "unsupported" | "too-big";
  export class EinopsError extends Error {
    constructor(readonly code: EinopsErrorCode, message: string);
  }
  // pattern.ts
  export type AxisTerm = { kind: "named"; name: string } | { kind: "anon"; size: number }; // anon size ≥ 2
  export type Group = AxisTerm[]; // `1` and `()` → []; a `1` inside a group is dropped
  export interface ParsedPattern { left: Group[]; right: Group[] }
  export function parsePattern(pattern: string): ParsedPattern;
  export function isValidAxisName(name: string): boolean; // /^[A-Za-z](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/
  ```

- [ ] **Step 1: Write the failing tests** (`N(x)` = `{kind:'named',name:x}`):

  | test                     | input                                                                                | expect                                                                     |
  | ------------------------ | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
  | groups, units, anonymous | `'b (h w) 1 -> (h 2) () b w'`                                                        | left `[[N(b)],[N(h),N(w)],[]]`, right `[[N(h),{anon 2}],[],[N(b)],[N(w)]]` |
  | empty right side         | `'h w ->'`                                                                           | right `[]`                                                                 |
  | rejects (`test.each`)    | `'h w'`, `'h -> w -> h'`, `'(h w -> h w'`, `'((h)) -> h'`, `'2x -> x'`, `'h_ -> h_'` | `EinopsError` code `syntax`                                                |
  | rejects duplicates       | `'h h -> h'`                                                                         | code `duplicate-axis`                                                      |
  | rejects ellipsis         | `'... h -> h'`                                                                       | code `unsupported`                                                         |

- [ ] **Step 2:** `npx vitest run src/engine/pattern.test.ts` → FAIL.
- [ ] **Step 3:** Implement a tokenizer (identifiers, integers, `(`, `)`, `->`,
      `...`) and a parser. Messages name the problem plainly, e.g. "Parentheses
      can't be nested." or "h appears twice on the left side."
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** "feat(engine): pattern parser".

### Task 3: rearrange, reduce, repeat

**Files:** Create `src/engine/ops.ts`, `src/engine/index.ts`,
`src/engine/ops.test.ts`

**Interfaces:**

- Consumes: Task 1's `tensor.ts`; Task 2's `parsePattern`, `EinopsError`.
- Produces (`index.ts` re-exports tensor, errors, pattern, ops):

  ```ts
  export type Op = 'rearrange' | 'reduce' | 'repeat';
  export type Reduction = 'mean' | 'sum' | 'max' | 'min';
  export type Sizes = Readonly<Record<string, number>>;
  export type Step =
    | { op: 'rearrange'; pattern: string; sizes?: Sizes }
    | { op: 'reduce'; pattern: string; reduction: Reduction; sizes?: Sizes }
    | { op: 'repeat'; pattern: string; sizes?: Sizes };
  export const MAX_ELEMENTS = 100_000;
  export function rearrange(x: Tensor, pattern: string, sizes?: Sizes): Tensor;
  export function reduce(
    x: Tensor,
    pattern: string,
    reduction: Reduction,
    sizes?: Sizes,
  ): Tensor;
  export function repeat(x: Tensor, pattern: string, sizes?: Sizes): Tensor;
  export function applyStep(x: Tensor, step: Step): Tensor;
  export function applySteps(x: Tensor, steps: readonly Step[]): Tensor;
  ```

Rules (einops' own; Task 4's fixtures settle any doubt): the left side has one
group per tensor axis. In each left group at most one size is unknown and is
inferred; otherwise the product must equal the dimension. `sizes` values are
positive integers. `rearrange`: the same named axes on both sides, no anonymous
axes of size ≥ 2. `reduce`: right ⊆ left, with anonymous axes allowed on the
left only. `repeat`: left ⊆ right; new right axes need a size or are anonymous;
no anonymous axes on the left. Origins: `rearrange` and `repeat` carry them over
(copies keep their source's). A `reduce` output keeps the origin only when
exactly one element was reduced into it; otherwise it gets `NO_ORIGIN`. If the
result would exceed `MAX_ELEMENTS`, throw `too-big` before computing anything.

- [ ] **Step 1: Write the failing tests:**

  | test                   | call                                                           | shape     | values / expect                                                                  |
  | ---------------------- | -------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------- |
  | transpose              | `rearrange(A([2,3]), 'h w -> w h')`                            | `[3,2]`   | `[0,3,1,4,2,5]`                                                                  |
  | merge b-major          | `rearrange(A([2,3,4]), 'b h w -> h (b w)')`                    | `[3,8]`   | first 8: `[0,1,2,3,12,13,14,15]`                                                 |
  | split and swap         | `rearrange(A([12]), '(a b) -> b a', {a:3})`                    | `[4,3]`   | `[0,4,8,1,5,9,2,6,10,3,7,11]`                                                    |
  | inferred split         | `rearrange(A([6]), '(a b) -> a b', {b:3})`                     | `[2,3]`   | `[0..5]`                                                                         |
  | unit axis              | `rearrange(A([2,3]), 'h w -> 1 h w')`                          | `[1,2,3]` | `[0..5]`                                                                         |
  | merge order            | `rearrange(A([2,3]), 'h w -> (w h)')`                          | `[6]`     | `[0,3,1,4,2,5]`                                                                  |
  | sum rows               | `reduce(A([2,3]), 'h w -> h', 'sum')`                          | `[2]`     | `[3,12]`                                                                         |
  | scalar                 | `reduce(A([2,3]), 'h w ->', 'sum')`                            | `[]`      | `[15]`                                                                           |
  | max pool               | `reduce(A([4,4]), '(h h2) (w w2) -> h w', 'max', {h2:2,w2:2})` | `[2,2]`   | `[5,7,13,15]`                                                                    |
  | anonymous pool         | `reduce(A([4,4]), '(h 2) (w 2) -> h w', 'min')`                | `[2,2]`   | `[0,2,8,10]`                                                                     |
  | batch mean             | `reduce(A([2,3,4]), 'b h w -> h w', 'mean')`                   | `[3,4]`   | value i is `i+6`                                                                 |
  | repeat new axis        | `repeat(A([3]), 'i -> i r', {r:2})`                            | `[3,2]`   | `[0,0,1,1,2,2]`, origins the same                                                |
  | repeat anonymous       | `repeat(A([2,3]), 'h w -> (h 2) w')`                           | `[4,3]`   | `[0,1,2,0,1,2,3,4,5,3,4,5]`                                                      |
  | reduce origins         | `reduce(A([2,3]), 'h w -> h', 'sum')`                          |           | origins `[-1,-1]`                                                                |
  | single-element reduce  | `reduce(A([1,3]), 'a w -> w', 'max')`                          |           | origins `[0,1,2]`                                                                |
  | rank error message     | `rearrange(A([2,3]), 'b h w -> w h b')`                        |           | code `rank`, message "The pattern's left side has 3 axes, but the tensor has 2." |
  | split error message    | `rearrange(A([4]), '(a b) -> a b', {a:3})`                     |           | code `size`, message "(a b) has size 4, which can't split into 3 × something."   |
  | missing axis           | `rearrange(A([2,3]), 'h w -> h')`                              |           | code `missing-axis`                                                              |
  | unknown axis           | `rearrange(A([2,3]), 'h w -> h w c')`                          |           | code `unknown-axis`                                                              |
  | two unknowns           | `rearrange(A([6]), '(a b) -> a b')`                            |           | code `size`                                                                      |
  | zero size              | `rearrange(A([6]), '(a b) -> a b', {a:0})`                     |           | code `size`                                                                      |
  | new axis without size  | `repeat(A([2]), 'h -> h c')`                                   |           | code `size`                                                                      |
  | reduce unknown axis    | `reduce(A([2,3]), 'h w -> h c', 'sum')`                        |           | code `unknown-axis`                                                              |
  | anonymous in rearrange | `rearrange(A([2,3]), 'h w -> (h 2) w')`                        |           | code `unsupported`                                                               |
  | too big                | `repeat(A([200]), 'i -> i a b c', {a:8,b:8,c:8})`              |           | code `too-big`                                                                   |

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Approach: resolve every elementary axis size. Then,
      for each output position, decode its elementary index and map it to an
      input elementary index (new `repeat` axes are ignored); for `reduce`, loop
      over the reduced axes. Plain loops are fine for tiny tensors. Other
      messages follow the same style: name the axis and the sizes in plain
      words.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** "feat(engine): rearrange, reduce, repeat".

### Task 4: Golden fixtures from real einops

**Files:** Create `tools/golden_cases.py`, `tools/make_fixtures.py`,
`fixtures/einops-golden.json` (generated), `src/engine/golden.test.ts`

**Interfaces:**

- Produces `fixtures/einops-golden.json`:

  ```json
  {
    "einops_version": "0.8.2",
    "cases": [
      {
        "name": "transpose",
        "shape": [2, 3],
        "fill": "arange",
        "step": { "op": "rearrange", "pattern": "h w -> w h", "sizes": {} },
        "expect": { "shape": [3, 2], "values": [0, 3, 1, 4, 2, 5] }
      }
    ]
  }
  ```

  `fill` is `arange` or `scrambled`, where value i is `(i * 37 + 11) % 101`.
  `expect` is either `{shape, values}` or `{error: "<einops message>"}`.

- [ ] **Step 1:** In `golden_cases.py`, write about 60 hand cases: every row of
      Task 3's table, every rule in its rules paragraph, size-1 axes, scalars,
      unit axes in each op, inferred sizes, `sizes` naming an axis absent from
      the pattern, and an axis name used on both sides of `repeat`.
- [ ] **Step 2:** In `make_fixtures.py`, add 300 cases generated from
      `random.Random(1234)`. Shapes have rank 1–4, dims from {1, 2, 3, 4, 6} and
      ≤ 200 elements. Build valid patterns by random split, permute and merge,
      plus a random reduced subset for `reduce` and new axes of size 1–4 for
      `repeat`. Corrupt about 15% (drop an axis, duplicate a name, wrong size).
      Run real einops on float64 input and record the result or `str(error)`.
      Write with sorted keys. Verify that
      `uv run --project tools python tools/make_fixtures.py` writes about 360
      cases and that a second run is byte-identical.
- [ ] **Step 3: Write the test** `golden.test.ts`: `test.each` over the cases.
      Build the input from `fill` and run `applyStep`. Expect a throw of
      `EinopsError` for error cases; otherwise compare the shape exactly and the
      values within 1e-9.
- [ ] **Step 4:** `npx vitest run src/engine/golden.test.ts`. Fix the engine,
      never the fixtures, until it passes. Each fix a fixture forced gets a
      named row in `ops.test.ts`.
- [ ] **Step 5: Commit** "test(engine): golden parity with real einops".

### Task 5: Levels, courses, letters, chapter 0

**Files:** Create `src/game/types.ts`, `src/game/level.ts`,
`src/game/course.ts`, `src/game/level.test.ts`, `tools/make_letters.py`,
`src/content/assets/letters.json`,
`src/content/courses/einops-basics/course.json`, levels `shapes-01..03.json`

**Interfaces:**

- Consumes: engine `Step`, `Op`, `applySteps`, `arange`, `fromValues`.
- Produces:

  ```ts
  // types.ts
  export interface AxisInfo {
    name: string;
    size: number;
  }
  export type Renderer = 'tiles' | 'pixels';
  export type Fill = 'arange' | { values: number[] } | { image: 'letters' };
  export interface LevelFile {
    id: string;
    title: string;
    start: { shape: number[]; axes: string[]; fill?: Fill };
    solution: Step[];
    allowed_ops: Op[];
    intro?: string;
    hints: string[];
    renderer?: Renderer;
  }
  export interface ChapterFile {
    id: string;
    title: string;
    levels: string[];
  }
  export interface CourseFile {
    id: string;
    title: string;
    renderer: Renderer;
    chapters: ChapterFile[];
  }
  export interface ResolvedLevel {
    file: LevelFile;
    start: Tensor;
    startAxes: AxisInfo[];
    target: Tensor;
    par: number; // solution.length
    renderer: Renderer; // level's, else course's
  }
  // level.ts
  export function makeStart(start: LevelFile['start']): Tensor;
  export function resolveLevel(
    file: LevelFile,
    courseRenderer: Renderer,
  ): ResolvedLevel;
  // course.ts — eager import.meta.glob over src/content/courses
  export interface Course {
    file: CourseFile;
    levels: Map<string, ResolvedLevel>;
  }
  export interface LevelRef {
    course: Course;
    chapterIndex: number;
    levelIndex: number;
    level: ResolvedLevel;
  }
  export function loadCourses(): Course[];
  export function findLevel(
    courses: Course[],
    id: string,
  ): LevelRef | undefined;
  export function nextLevelId(course: Course, id: string): string | undefined; // crosses chapters
  ```

  `letters.json` is `{ "shape": [6, 8, 8], "values": [...] }` with 0/1 values:
  the letters e i n o p s as 8×8 bitmaps (font left to the builder).

- [ ] **Step 1: Write the failing tests:**

  | test                             | expect                                                                                                 |
  | -------------------------------- | ------------------------------------------------------------------------------------------------------ |
  | arange start                     | `makeStart({shape:[2,3],axes:['h','w']}).values` is `[0..5]`                                           |
  | explicit values match the shape  | `fill: {values:[1]}` with shape `[2,2]` throws                                                         |
  | letters image                    | `fill: {image:'letters'}`, shape `[6,8,8]`: values are exactly the set {0, 1}                          |
  | resolveLevel derives target, par | `shapes-01`: par 1, target shape `[3,2]`, startAxes `[{h,2},{w,3}]`                                    |
  | level renderer wins              | `resolveLevel({...file, renderer:'pixels'}, 'tiles').renderer === 'pixels'`                            |
  | course wiring                    | one course `einops-basics`; `nextLevelId(c,'shapes-01') === 'shapes-02'`; after the last → `undefined` |

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Write and run `make_letters.py` (bitmaps as string art).
      Implement `level.ts` and `course.ts`. Write `course.json` (title "einops
      basics", renderer `tiles`, chapter ids and titles from the Task 16 table,
      with only chapter 0's levels listed) and the three chapter 0 levels from
      that table. `shapes-01` has an `intro`; each level has at least one
      teaching hint and `allowed_ops: ["rearrange"]`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** "feat(game): level and course loading, chapter 0".

### Task 6: Level checker and target parity

**Files:** Create `tools/levels_lib.py`, `tools/check_levels.py`,
`tools/tests/test_check_levels.py`, `fixtures/level-targets.json` (generated),
`src/game/levelTargets.test.ts`

**Interfaces:**

- Produces (Python):

  ```python
  def make_start(start: dict, assets_dir: Path) -> np.ndarray: ...  # float64, same fills as makeStart
  def apply_steps(x: np.ndarray, steps: list[dict]) -> list[np.ndarray]: ...  # each intermediate, real einops
  def check_course(course_dir: Path, assets_dir: Path) -> tuple[list[str], dict[str, dict]]: ...
  # returns (problems, {level_id: {"shape": [...], "values": [...]}})
  ```

  CLI: `uv run --project tools python tools/check_levels.py` checks every course
  and writes `fixtures/level-targets.json`. It prints one line per problem and
  exits 1 if there are any.

Checks: course ids and level files match 1:1 and each file name is its id; ids
are unique; the length of `start.axes` equals the rank; the solution runs in
real einops; solution ops ⊆ `allowed_ops`; `hints` is non-empty; each chapter's
first level has an `intro`; the Global Constraints element caps and rank ≤ 4
hold for the start, every intermediate and the target; the target differs from
the start.

- [ ] **Step 1: Write the failing pytest tests**, each on a temp course and each
      asserting that `problems` holds a line naming the level id:
      `test_valid_course_passes` (no problems), `test_missing_level_file_fails`,
      `test_unlisted_level_file_fails`, `test_solution_op_not_allowed_fails`,
      `test_first_level_without_intro_fails`, `test_tile_cap_exceeded_fails`,
      `test_target_equal_to_start_fails`,
      `test_failing_solution_reports_einops_error`.
- [ ] **Step 2:** `uv run --project tools pytest tools/tests -q` → FAIL.
- [ ] **Step 3:** Implement. Run the CLI → exit 0 and targets written.
- [ ] **Step 4: Write the TS parity test** `levelTargets.test.ts`: the level ids
      from `loadCourses()` equal the keys of `level-targets.json`, and each
      resolved target matches its fixture (shape exact, values within 1e-9).
- [ ] **Step 5:** `npm test` and pytest → PASS; `uvx ruff format tools`.
- [ ] **Step 6: Commit** "feat(tools): level checker with real einops".

### Task 7: Shorter-solution search

**Files:** Create `tools/par_search.py`, `tools/tests/test_par_search.py`;
modify `tools/check_levels.py`, `tools/tests/test_check_levels.py`

**Interfaces:**

- Produces:

  ```python
  @dataclass
  class SearchResult:
      found: str | None  # e.g. "rearrange(x, 'b h w -> h (b w)')"
      exhausted: bool  # False when max_candidates was hit

  def find_one_step(x: np.ndarray, target: np.ndarray, max_candidates: int = 20_000) -> SearchResult: ...
  ```

Algorithm: split each input dim into every ordered factorization with factors
greater than 1 (a dim of 1 contributes nothing), which gives the elementary
axes. **Rearrange**, when the element counts match: for each distinct
permutation, greedily group consecutive axes into the target dims (a target dim
of 1 becomes `1`), build the pattern, and compare real einops output with
`np.allclose`. **Reduce**, when the target is smaller: for each non-empty subset
of axes to drop and each of mean, sum, max and min, permute and group the rest
the same way. `repeat` isn't searched. Each einops call counts as one candidate.

- [ ] **Step 1: Write the failing tests:**

  | test                                      | setup                                                                           | expect                        |
  | ----------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------- |
  | `test_finds_merged_rearrange`             | arange (2,3,4); target from `b h w -> h (b w)`                                  | `found` reproduces the target |
  | `test_finds_one_step_reduce`              | arange (2,3,4); target = sum over `w`                                           | `found` is a `reduce(` call   |
  | `test_reduce_then_repeat_has_no_one_step` | values `[[1,2,3,6],[0,0,4,4],[2,2,2,2]]`; `h w -> h` mean, then `h -> h w`, w=4 | `found is None and exhausted` |
  | `test_cap_reports_not_exhausted`          | first case with `max_candidates=1`                                              | `exhausted is False`          |

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4:** For levels with par ≥ 2, `check_course` reports
      `<id>: par is <n> but a 1-step solution exists: <found>` as a problem, and
      prints `<id>: shorter-solution search hit its cap` as a warning (not a
      failure). Add `test_par_two_level_with_one_step_solution_fails`.
- [ ] **Step 5:** pytest → PASS; ruff format. **Commit** "feat(tools): flag
      levels whose par isn't minimal".

### Task 8: Builder model, rearrange

**Files:** Create `src/game/builder.ts`, `src/game/builder.test.ts`

**Interfaces:**

- Consumes: `AxisInfo`; engine `Op`, `Reduction`, `Step`, `isValidAxisName`.
- Produces:

  ```ts
  export type Elem =
    | { kind: 'axis'; id: string } // id = elementary axis name (unsplit axis or split part)
    | { kind: 'new'; id: string; size: number } // repeat only (Task 9)
    | { kind: 'unit'; id: string }; // printed as `1`; ids u1, u2, … are internal
  export interface SplitPart {
    name: string;
    size: number | null;
  } // null = inferred
  export interface BuilderState {
    op: Op;
    axes: AxisInfo[]; // the current tensor's axes
    splits: Record<string, SplitPart[]>; // input axis name → parts
    output: Elem[][]; // groups in output order
    binned: string[]; // reduce only (Task 9)
    reduction: Reduction; // default "mean"
  }
  export type Place =
    | { to: 'group'; group: number; index: number } // insert into an existing group
    | { to: 'gap'; at: number } // new group at this position
    | { to: 'tray' }
    | { to: 'bin' };
  export type Result<T> =
    { ok: true; value: T } | { ok: false; message: string };
  export function createBuilder(axes: AxisInfo[], op: Op): BuilderState;
  export function elementaryAxes(s: BuilderState): AxisInfo[]; // splits applied, inferred sizes resolved
  export function trayIds(s: BuilderState): string[]; // elementary axes in neither output nor bin
  export function move(s: BuilderState, id: string, place: Place): BuilderState; // empty groups vanish; units never join groups
  export function splitAxis(
    s: BuilderState,
    axis: string,
    parts: SplitPart[],
  ): Result<BuilderState>;
  export function unsplitAxis(s: BuilderState, axis: string): BuilderState; // parts leave output and bin
  export function addUnit(s: BuilderState, at: number): BuilderState;
  export function toStep(s: BuilderState): Result<Step>; // always includes sizes, possibly {}
  ```

  Pattern text: the left side lists input axes, with splits written `(w1 w2)`.
  The right side lists groups: one element bare, several in parentheses, a unit
  as `1`. An empty right side is written `'h w ->'`. `sizes` holds the split
  parts that have a size, plus new axes.

- [ ] **Step 1: Write the failing tests** (axes `b`:2, `h`:3, `w`:4):

  | test                            | actions                                | expect                                                                                                        |
  | ------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
  | builds h (b w)                  | h→gap 0; b→gap 1; w→group 1 index 1    | `{ok:true, value:{op:'rearrange', pattern:'b h w -> h (b w)', sizes:{}}}`                                     |
  | order inside a group            | as above but w→group 1 index 0         | pattern `'b h w -> h (w b)'`                                                                                  |
  | incomplete                      | nothing placed                         | `{ok:false, message:'Place every axis in the output.'}`                                                       |
  | last chip out removes the group | builds h (b w), then h→tray            | output has 1 group; `trayIds` is `['h']`                                                                      |
  | split with an inferred part     | split w into w1:2, w2:null             | `elementaryAxes` ends `[{w1,2},{w2,2}]`; placing b h w1 w2 gives `'b h (w1 w2) -> b h w1 w2'`, sizes `{w1:2}` |
  | unsplit returns the axis        | split w, place w1, then unsplit w      | w1 gone from output; `trayIds` includes `w`                                                                   |
  | unit axis                       | axes h:2 w:3; addUnit at 0; place h, w | pattern `'h w -> 1 h w'`                                                                                      |

  Plus `test.each` "splitAxis rejects" on `w` (size 4), each returning
  `{ok:false, message}` with the state unchanged:

  | parts            | message                                               |
  | ---------------- | ----------------------------------------------------- |
  | w1:3, w2:null    | `w has size 4, which can't split into 3 × something.` |
  | w1:0, w2:null    | `Sizes must be whole numbers of 1 or more.`           |
  | w1:1.5, w2:null  | `Sizes must be whole numbers of 1 or more.`           |
  | w1:null, w2:null | `Leave at most one size blank.`                       |
  | w1:2, w2:3       | `2 × 3 = 6, but w has size 4.`                        |
  | h:2, w2:null     | `h is already used.`                                  |
  | 2x:2, w2:null    | `2x isn't a valid axis name.`                         |
  | w1:4             | `Split into at least two parts.`                      |

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** "feat(game): builder model for rearrange".

### Task 9: Builder for reduce and repeat; axis names after a step

**Files:** Modify `src/game/builder.ts` and its test; create
`src/game/axisNames.ts`, `src/game/axisNames.test.ts`

**Interfaces:**

- Produces:

  ```ts
  // builder.ts
  export const MAX_NEW_AXIS_SIZE = 8;
  export function addNewAxis(
    s: BuilderState,
    size: number,
    place: Place,
  ): Result<BuilderState>; // names r, r2, r3… skipping taken
  export function setReduction(s: BuilderState, r: Reduction): BuilderState;
  export function setOp(s: BuilderState, op: Op): BuilderState; // leaving repeat drops new axes; leaving reduce returns binned to tray
  // axisNames.ts
  export const PYTHON_KEYWORDS: ReadonlySet<string>; // Python's 35 hard keywords (keyword.kwlist)
  export function uniqueName(base: string, taken: ReadonlySet<string>): string; // base, else base2, base3…; never a keyword
  export function nextAxes(s: BuilderState): AxisInfo[]; // the result tensor's axes after toStep(s)
  ```

  `nextAxes`: each output group joins its non-unit ids (`(b w)` → `bw`, `(h r)`
  → `hr`); a unit-only group is named `u`. Names pass through `uniqueName` left
  to right; each size is the product of its group's sizes.

- [ ] **Step 1: Write the failing tests** (axes `b`:2, `h`:3, `w`:4 unless
      noted):

  | test                      | actions                                                                        | expect                                                                 |
  | ------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
  | reduce with the bin       | reduce; b→bin; h→gap 0; w→gap 1; setReduction max                              | `{op:'reduce', pattern:'b h w -> h w', reduction:'max', sizes:{}}`     |
  | reduce incomplete         | reduce, nothing placed                                                         | message `Put every axis in the output or the bin.`                     |
  | reduce to a scalar        | reduce; b, h, w → bin                                                          | pattern `'b h w ->'`                                                   |
  | repeat with new axes      | axes h:3 w:4; repeat; place h, w; addNewAxis 3 at gap 2; addNewAxis 2 at gap 3 | pattern `'h w -> h w r r2'`, sizes `{r:3, r2:2}`                       |
  | addNewAxis rejects (each) | sizes 0, 9, 2.5                                                                | `{ok:false, message:'Pick a size from 1 to 8.'}`                       |
  | setOp cleans up           | repeat with r placed → rearrange; reduce with b binned → rearrange             | r gone from output; b back in `trayIds`                                |
  | nextAxes after h (b w)    | the Task 8 "builds h (b w)" state                                              | `[{h,3},{bw,8}]`                                                       |
  | nextAxes inferred sizes   | split w into w1:2, w2:null; place b h w1 w2                                    | `[{b,2},{h,3},{w1,2},{w2,2}]`                                          |
  | unit group is named u     | axes h:2 w:3; addUnit at 0; place h w                                          | `[{u,1},{h,2},{w,3}]`                                                  |
  | keyword clash             | axes i:2 f:3; output `(i f)`                                                   | `[{if2,6}]`; `uniqueName('if', new Set()) === 'if2'`                   |
  | name clash                | axes bw:2 b:2 w:3; output `bw`, `(b w)`                                        | names `bw`, `bw2`; `uniqueName('bw', new Set(['bw','bw2'])) === 'bw3'` |

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** "feat(game): reduce and repeat builder, axis naming".

### Task 10: Session, scoring, progress

**Files:** Create `src/game/session.ts`, `src/game/progress.ts`, and a test for
each

**Interfaces:**

- Consumes: `ResolvedLevel`, `AxisInfo`; `BuilderState`, `toStep`, `nextAxes`;
  engine `applyStep`, `tensorsEqual`, `EinopsError`.
- Produces:

  ```ts
  // session.ts
  export interface Committed {
    step: Step;
    result: Tensor;
    axes: AxisInfo[];
  }
  export interface Session {
    level: ResolvedLevel;
    committed: Committed[];
  }
  export type Preview =
    | {
        ok: true;
        step: Step;
        tensor: Tensor;
        axes: AxisInfo[];
        matches: boolean;
      }
    | { ok: false; message: string }; // builder message or EinopsError message
  export function startSession(level: ResolvedLevel): Session;
  export function current(s: Session): { tensor: Tensor; axes: AxisInfo[] };
  export function preview(s: Session, b: BuilderState): Preview;
  export function commit(s: Session, b: BuilderState): Session; // throws EinopsError, s unchanged
  export function undo(s: Session): Session;
  export function reset(s: Session): Session;
  export function isSolved(s: Session): boolean; // tensorsEqual(current, target)
  export function stars(steps: number, par: number): 1 | 2 | 3; // ≤ par → 3; par + 1 → 2; else 1
  // progress.ts
  export const PROGRESS_KEY = 'einops.game/progress/v1';
  export interface LevelProgress {
    bestSteps: number;
    stars: 1 | 2 | 3;
  }
  export interface ProgressStore {
    get(id: string): LevelProgress | undefined;
    record(id: string, steps: number, par: number): LevelProgress; // keeps the fewest steps
    all(): Record<string, LevelProgress>;
  }
  export function createProgressStore(
    storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  ): ProgressStore;
  ```

- [ ] **Step 1: Write the failing tests.** The session tests use a level built
      inline with `resolveLevel`: start `b`:2 `h`:3 `w`:4, solution
      `b h w -> h (b w)`.

  | test                           | expect                                                                                 |
  | ------------------------------ | -------------------------------------------------------------------------------------- |
  | one correct step solves at par | `isSolved`; `stars(1,1) === 3`                                                         |
  | a two-step path also solves    | `b h w -> h b w`, then (builder on `nextAxes`) `h b w -> h (b w)`: solved, 2 committed |
  | stars                          | `stars(2,1) === 2`, `stars(3,1) === 1`, `stars(1,2) === 3`                             |
  | undo and reset                 | undo pops one step; reset empties `committed`                                          |
  | incomplete commit throws       | `commit` of an empty builder throws; the session is unchanged                          |
  | preview reports messages       | empty builder → builder message; ok builder → `matches` true for the solution          |
  | record keeps the best          | record 3 then 1 then 2 steps (par 1) → `{bestSteps:1, stars:3}`                        |
  | survives corrupt JSON          | storage returns `'{nope'`: `all()` is `{}`, then `record` works                        |
  | works when storage throws      | getItem/setItem throw: `record` then `get` works in memory                             |
  | works with null storage        | same, with `null`                                                                      |
  | persists under PROGRESS_KEY    | a fake storage receives `setItem(PROGRESS_KEY, json)`                                  |

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** "feat(game): sessions, stars, saved progress".

### Task 11: Python code generation

**Files:** Create `src/game/codegen.ts`, `src/game/codegen.test.ts`

**Interfaces:**

- Produces:

  ```ts
  export function stepToPython(step: Step, varName?: string): string; // default "x"
  export function solutionToPython(
    level: ResolvedLevel,
    steps: readonly Step[],
  ): string;
  ```

- [ ] **Step 1: Write the failing tests:**

  | test                    | input                                                                               | expect                                                    |
  | ----------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------- |
  | rearrange               | `{op:'rearrange', pattern:'b h w -> h (b w)'}`                                      | `rearrange(x, 'b h w -> h (b w)')`                        |
  | kwargs in pattern order | `{op:'reduce', pattern:'(h h2) (w w2) -> h w', reduction:'max', sizes:{w2:2,h2:2}}` | `reduce(x, '(h h2) (w w2) -> h w', 'max', h2=2, w2=2)`    |
  | repeat                  | `{op:'repeat', pattern:'h w -> h w c', sizes:{c:3}}`                                | `repeat(x, 'h w -> h w c', c=3)`                          |
  | full solution           | arange (2,3,4) level; the rearrange step                                            | the block below                                           |
  | rank-1 start            | arange (6)                                                                          | start line `x = np.arange(6.0)`                           |
  | explicit values         | values `[3,1,2.5,5]`, shape (2,2)                                                   | `x = np.array([3, 1, 2.5, 5], dtype=float).reshape(2, 2)` |
  | imports only used ops   | a reduce step and a repeat step                                                     | `from einops import reduce, repeat`                       |

  ```python
  import numpy as np
  from einops import rearrange

  x = np.arange(24.0).reshape(2, 3, 4)
  x = rearrange(x, 'b h w -> h (b w)')
  ```

  (The string ends with a newline; import order is rearrange, reduce, repeat.)

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** "feat(game): Python code generation".

### Task 12: Tensor views

**Files:** Create `src/ui/format.ts`, `src/ui/colors.ts`, `src/ui/layout.ts` and
their tests, `src/ui/TensorView.svelte`, `src/ui/TileGrid.svelte`,
`src/ui/PixelGrid.svelte`

**Interfaces:**

- Produces:

  ```ts
  export function formatValue(v: number): string; // whole within 1e-9 → integer text (-0 → "0"); else ≤ 2 decimals, zeros trimmed
  export function originColor(origin: number, count: number): string; // hsl(265→30 70% 72%) over 0..count-1; NO_ORIGIN → "hsl(0 0% 82%)"
  export interface TileLayout {
    gridRows: number;
    gridCols: number;
    rows: number;
    cols: number;
  }
  export function tileLayout(shape: readonly number[]): TileLayout;
  export function tileIndex(
    l: TileLayout,
    gr: number,
    gc: number,
    r: number,
    c: number,
  ): number;
  export const DRAW_CAP: Record<Renderer, number>; // { tiles: 400, pixels: 4096 }
  export function tooBig(shape: readonly number[], renderer: Renderer): boolean;
  ```

  `TensorView.svelte` props:
  `{ tensor, axes?: string[], originCount: number, renderer }`. It lays slices
  side by side as in the approved mockup: rank 3 is a row of slices labeled
  `b=0`, `b=1`; rank 4 is a grid of slices; edge labels `w →` and `h ↓` appear
  when `axes` is given. Tiles show `formatValue` on `originColor`. Pixels are
  grayscale, min white and max black. Over the cap the view shows "Too big to
  draw: N elements".

- [ ] **Step 1: Write the failing tests:**

  | test        | expect                                                                                                         |
  | ----------- | -------------------------------------------------------------------------------------------------------------- |
  | formatValue | `3`→`'3'`, `-0`→`'0'`, `2.5`→`'2.5'`, `1/3`→`'0.33'`, `3+1e-12`→`'3'`                                          |
  | originColor | `(0,24)`→`'hsl(265 70% 72%)'`, `(23,24)`→`'hsl(30 70% 72%)'`, `(0,1)` has hue 265, `(-1,24)`→`'hsl(0 0% 82%)'` |
  | tileLayout  | `[]`→1,1,1,1; `[5]`→1,1,1,5; `[2,3]`→1,1,2,3; `[2,3,4]`→1,2,3,4; `[2,2,3,4]`→2,2,3,4                           |
  | tileIndex   | `tileIndex(tileLayout([2,3,4]),0,1,0,0) === 12`                                                                |
  | tooBig      | `[20,20,20]` tiles → true; `[6,8,8]` pixels → false; `[6,8,8]` tiles → true                                    |

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement the helpers and components.
- [ ] **Step 4:** `npm test` → PASS; `npm run check` → 0 errors.
- [ ] **Step 5: Commit** "feat(ui): tensor views".

### Task 13: App shell, course map, level page, about

**Files:** Create `src/router.ts` and its test, `src/ui/CourseMap.svelte`,
`src/ui/LevelScreen.svelte` (static part), `src/ui/About.svelte`,
`src/ui/Footer.svelte`, `src/ui/NotFound.svelte`, `playwright.config.ts`,
`e2e/smoke.spec.ts`; replace `src/App.svelte`

**Interfaces:**

- Produces:

  ```ts
  export type Route =
    | { page: 'map' }
    | { page: 'level'; id: string }
    | { page: 'about' }
    | { page: 'notFound' };
  export function parseRoute(hash: string): Route; // "", "#", "#/" → map; "#/level/<id>"; "#/about"; else notFound
  ```

  The level header has the form
  `einops basics · Chapter 0: Shapes and axes · Level 1 · par 1` (chapter index
  from 0, level number from 1). The start is labeled `Start · shape (2, 3, 4)`
  and shows axis names; the target is labeled `Target · shape (3, 8)` without
  them. The course map lists chapters and level links
  (`data-testid="level-link-<id>"`) with stars from progress. The About page
  explains what einops is, says "einops is by Alex Rogozhnikov (MIT license)",
  repeats the unofficial statement, and links the repo and docs.

- [ ] **Step 1: Write failing tests:** `parseRoute` rows for each case above. In
      `smoke.spec.ts`: the home page shows "einops basics" and "Shapes and
      axes"; `#/level/shapes-01` shows the header
      `einops basics · Chapter 0: Shapes and axes · Level 1 · par 1` and the
      texts `shape (2, 3)` and `shape (3, 2)`; the footer has the exact
      unofficial sentence and both links; `#/about` has both links.
      `playwright.config.ts`: Chromium only, with webServer
      `npm run build && npm run preview -- --port 4173 --strictPort`.
- [ ] **Step 2:** `npx playwright install chromium`; `npm test` and
      `npm run e2e` (unsandboxed) → FAIL.
- [ ] **Step 3:** Implement. **Step 4:** Both suites → PASS.
- [ ] **Step 5: Commit** "feat(ui): shell, course map, level page, about".

### Task 14: Workspace and the play loop

**Files:** Create `src/ui/dnd.ts`, `src/ui/Chip.svelte`,
`src/ui/Workspace.svelte`, `src/ui/SplitDialog.svelte`, `e2e/play.spec.ts`,
levels `merge-02.json` and `order-01.json` (from the Task 16 table); modify
`src/ui/LevelScreen.svelte` and `course.json`

**Interfaces:**

- Consumes: everything in `src/game/`.
- Produces this DOM contract (`data-testid`): `op-tab-<op>` (allowed ops only),
  tray chips `chip-<id>`, output chips `out-chip-<id>`, `output-zone`, gaps
  `gap-<i>`, `bin` and `reduction-<r>` (reduce only), `new-axis-btn` and its
  size input (repeat only), `unit-btn`, `split-btn-<axis>`, `code-line`,
  `match-indicator`, `commit-btn`, `undo-btn`, `reset-btn`, `step-count`,
  `solved-banner`, `stars`.

Behavior: each step starts with an empty builder on the first allowed op.
Clicking a chip selects it for click-to-place, so splitting goes through a small
split button on each input chip (`split-btn-<axis>`, opening SplitDialog) rather
than a click on the chip itself as the spec sketched. Click-to-place: click a
chip to select it, then click a target. The output zone appends a new group; a
gap makes a new group there; a chip merges into its group (before it on its left
half, after it on its right half); the tray removes; the bin bins. Pointer drag
(mouse and touch) drops on the same targets with the same rules. `code-line`
shows `stepToPython(step)` when the builder is complete and the builder message
otherwise. `match-indicator` shows "Matches the target", "Doesn't match the
target yet", or the preview message. A commit that solves the level records
progress and shows the banner: stars as `★★★`, `★★☆` or `★☆☆`, and steps against
par. The workspace stays disabled until undo or reset.

- [ ] **Step 1: Write failing e2e tests** (`play.spec.ts`):
  - `solves merge-02 by clicking`: chip-h → output-zone, chip-b → output-zone,
    chip-w → right half of out-chip-b. `code-line` contains
    `rearrange(x, 'b h w -> h (b w)')`, the indicator says "Matches the target",
    and after commit the banner shows `★★★`.
  - `a wrong step can be undone`: on order-01, commit a wrong permutation
    (`step-count` is 1); undo brings it to 0.
  - `drag and drop places a chip`: `page.dragTo` from chip-h to output-zone puts
    out-chip-h in the output.
  - `progress survives reload`: solve shapes-01, reload `#/`, and
    `level-link-shapes-01` shows `★★★`.
- [ ] **Step 2:** `npm run e2e` → FAIL.
- [ ] **Step 3:** Implement. `dnd.ts` provides Svelte actions
      `draggable(node, id)` and `dropTarget(node, { onDrop(id, event) })` over
      pointer events; the click selection lives in a store the actions share.
- [ ] **Step 4:** `npm run e2e`, `npm test` and `check_levels.py` → PASS.
- [ ] **Step 5: Commit** "feat(ui): drag workspace and play loop".

### Task 15: Teaching: intros, hints, copy, next, not found

**Files:** Modify `src/ui/LevelScreen.svelte`, `src/App.svelte`; create
`e2e/teaching.spec.ts`

Behavior: a level with an `intro` shows it in a dismissible panel above the
workspace. `hint-btn` reveals the file's hints one at a time (`hint-text-<i>`),
then one generated final hint: the word "Answer:", a space, and `stepToPython`
of each solution step, joined by newlines. Level files hold only teaching hints,
never the answer. The banner's `copy-btn` puts
`solutionToPython(level, playerSteps)` on the clipboard; `next-btn` opens
`nextLevelId` and is hidden after the last level. An unknown id shows NotFound
with "Level not found" and a link to `#/`.

- [ ] **Step 1: Write failing e2e tests:**
      `intro shows on a chapter's first     level`;
      `hints reveal one at a time and end with the answer` (on merge-02 the last
      hint reads `Answer: rearrange(x, 'b h w -> h (b w)')`);
      `copy puts runnable Python on the clipboard` (grant clipboard permissions;
      the text starts with `import numpy as np`);
      `next goes to     the following level` (shapes-01 → `#/level/shapes-02`);
      `unknown level` (`#/level/nope` shows "Level not found" and a link to the
      map).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** "feat(ui): intros, hints, copy, next level".

### Task 15b: Learning and puzzle levels; every commit counts

Added at the user's request after the first playtest (spec: Learning and puzzle
levels).

**Files:** Modify `src/game/types.ts`, `src/game/session.ts`,
`src/game/progress.ts` and their tests, `src/ui/Workspace.svelte`,
`src/ui/LevelScreen.svelte`, `e2e/play.spec.ts`, `tools/levels_lib.py`,
`tools/tests/test_check_levels.py`, and the six existing level files.

**Interfaces:**

- Produces: `LevelFile.mode: 'learn' | 'puzzle'` (required).
  `Session.commits: number`, the commits made in the session, which `undo` and
  `reset` never lower. `stars(commits, par)` keeps its thresholds.
  `ProgressStore.record(id, commits, par)` keeps the fewest commits, and
  `LevelProgress` becomes `{ bestCommits, stars }`. Stored entries in the old
  `{ bestSteps, stars }` shape are dropped on load (pre-release); the key stays
  `einops.game/progress/v1`.
- DOM: on puzzle levels the "Your result" view is not rendered, and
  `match-indicator` appears only to show a preview error message, never "Matches
  the target" or "Doesn't match the target yet". On every level, `step-count`
  reads `Commits: <c> · par <par>`, and the banner reads
  `Solved in <c> commit(s) (par <par>)`, with "commit" for 1.

Behavior: chapter 0 levels and each chapter's first level are `learn`; the rest
are `puzzle`. Today that makes shapes-01 to shapes-03, order-01 and merge-01
`learn`, and merge-02 `puzzle`. The checker reports a missing or unknown `mode`
as a problem. The committed-steps list still shows the steps left standing.

- [ ] **Step 1: Write failing tests:**
  - `session.test.ts`: `commits counts every commit, even undone ones` (commit,
    undo, commit: 1 step, `commits` 2; then reset: 0 steps, `commits` 2).
  - `progress.test.ts`: `record keeps the fewest commits` (record 3 then 2 at
    par 1: `bestCommits` 2, stars 2);
    `entries in the old bestSteps shape are dropped`.
  - `test_check_levels.py`: `test_missing_mode_is_a_problem`,
    `test_unknown_mode_is_a_problem`.
  - `play.spec.ts`:
    - `puzzle levels hide the live result`: on merge-02, build the right step;
      `code-line` shows `rearrange(x, 'b h w -> h (b w)')`, no "Your result"
      text and no `match-indicator`; commit, and the banner shows `★★★` and
      `Solved in 1 commit (par 1)`.
    - `learning levels show the live result`: on merge-01, build `(h w)`;
      `match-indicator` says "Matches the target".
    - `every commit counts`: on merge-02, commit `h b w`, undo, then commit the
      right step; the banner shows `★★☆` and `Solved in 2 commits (par 1)`, and
      `step-count` reads `Commits: 2 · par 1`.
    - Update `solves merge-02 by clicking` (merge-02 no longer shows the
      indicator) and `a wrong step can be undone` (after undo, `step-count`
      reads `Commits: 1 · par 1` and the left label is back to
      `Start · shape (2, 3, 4)`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement, and add `mode` to the six level files.
- [ ] **Step 4:** `npm test`, `npm run e2e`, `check_levels.py` and pytest →
      PASS.
- [ ] **Step 5: Commit** "feat: learning and puzzle levels; every commit
      counts".

### Task 15c: Drag polish

Added at the user's request. Placement hints show during a pointer drag, and a
split or unsplit clears the selection. Done; the brief is in the plan's
workspace (`task-15c-brief.md`).

### Task 15d: Visual style

Added at the user's request. The spec for this task is
`docs/superpowers/specs/2026-12-14-visual-style-design.md`; its colors, depth
rule, type, motion and text-color rule are exact values.

**Files:** Create `src/app.css`, `src/ui/theme.ts`, `src/ui/TitleTiles.svelte`,
`e2e/style.spec.ts`. Modify `package.json` (add `@fontsource-variable/fredoka`),
`src/main.ts` (import the font and `app.css`), `src/App.svelte` (a header with
the title tiles; global styles move to `app.css`), `src/ui/colors.ts`,
`src/ui/ui.test.ts`, and the scoped CSS of every component in `src/ui/`.

**Interfaces:**

- Consumes: `Op` from `src/engine`; `ChapterFile` and level files from
  `src/game/types.ts`; the components from Tasks 12–15c.
- Produces:
  `chapterColor(ops: Op[]): 'rearrange' | 'reduce' | 'repeat' | 'mixed'` in
  `src/ui/theme.ts`, which is the op when `ops` (the union of a chapter's
  `allowed_ops`) has exactly one entry, else `'mixed'`. Also
  `contrast(fg: string, bg: string): number`, the WCAG 2 ratio for `#rrggbb`
  colors. CSS custom properties in `app.css`: `--ink`, `--page`, `--dot`,
  `--outline`, `--gold`, `--<family>`, `--<family>-dark`, `--<family>-tint` for
  each of rearrange, reduce, repeat and mixed, `--piece-shade`, and
  `--font-display`.
- `originColor` returns `hsl(<hue> 90% 84%)`; the hue ramp and the `NO_ORIGIN`
  gray are unchanged.
- DOM additions: `title-tiles`, a link to `#/` with aria-label "einops.game"
  holding six tiles e, i, n, o, p, s; `chapter-<id>` with `data-op="<family>"`;
  `level-mode-<id>` reading "Learn" or "Puzzle"; `workspace` on the workspace's
  container; `tensor-panel` on the container around each tensor view.

- [ ] **Step 1: Write failing tests:**
  - `ui.test.ts`:
    - `chapterColor`: `['rearrange']` → `'rearrange'`, `['reduce']` →
      `'reduce'`, `['repeat']` → `'repeat'`, `['rearrange', 'reduce']` →
      `'mixed'`, `['rearrange', 'reduce', 'repeat']` → `'mixed'`.
    - `text on filled pieces passes AA`: `contrast` ≥ 4.5 for white on `#4e60fa`
      and `#7c4dff`, and for ink `#1f2a55` on `#ff8b42`, `#1fb57a`, `#ffc83d`
      and each tint.
    - `originColor(0, 24)` is `hsl(265 90% 84%)` and `originColor(23, 24)` is
      `hsl(30 90% 84%)`.
  - `style.spec.ts`:
    - `the tile title links home on every page`: on `#/about` and
      `#/level/shapes-01`, `title-tiles` holds six tiles reading e i n o p s;
      clicking it shows the course map.
    - `course map shows mode and chapter color`: `level-mode-shapes-01` reads
      "Learn", `level-mode-merge-02` reads "Puzzle", and `chapter-shapes` has
      `data-op="rearrange"`.
    - `the display font ships with the site`: after `document.fonts.ready`,
      `document.fonts.check('600 16px "Fredoka Variable"')` is true, and every
      request the page made went to the preview server's origin.
    - `pieces are shaded inside, containers are flat`: every layer of the
      computed `box-shadow` of `chip-h`, `commit-btn` and `op-tab-rearrange`
      contains `inset`; the computed `box-shadow` of every `tensor-panel` and of
      `workspace` is `none`.
    - `reduced motion turns animation off`: with
      `page.emulateMedia({ reducedMotion: 'reduce' })`, the first title tile's
      computed `animation-name` is `none`.
    - `keyboard focus is visible`: Tab to `chip-h`; its computed `outline-style`
      is not `none`.
- [ ] **Step 2:** `npx vitest run src/ui` and `npm run e2e` → the new tests
      FAIL.
- [ ] **Step 3:** Implement. Tokens and base styles go in `app.css`, and each
      component restyles with scoped CSS on top of them. The three animations
      and their timing are in the spec for this task, and the mockup files it
      names show the intended look.
- [ ] **Step 4:** `npm test`, `npm run e2e`, `npm run check` and `npm run build`
      → PASS. Record in the report the gzipped size of the built JS and CSS, and
      the font file size.
- [ ] **Step 5:** Take screenshots at 1280 × 900 and 820 × 1000 of the course
      map, shapes-01, merge-02 with a step half built, a solved banner and
      About. Save them in the plan's workspace (`shots-15d/`) and list the paths
      in the report.
- [ ] **Step 6: Commit** "style: colorful block theme".

### Task 15e: Visual polish

Added at the user's request after the Task 15d review. The code bar holds only
code, groups get a deeper tint, the empty result slot is dashed, tile numbers
are 12px, the selection ring sits inside the chip, and there is no squish under
reduced motion. Done; the brief is in the plan's workspace
(`task-15e-brief.md`).

### Task 16: Content, chapters 1–3

**Files:** Create the chapter 1–3 level files below; modify `course.json`;
regenerate `fixtures/level-targets.json`

Content table for the whole course. Starts are written `axis:size`; fills are
arange unless marked "values". Each chapter's first level gets an `intro`, and
every level gets one to three teaching hints. `mode` is `learn` for every
chapter 0 level and each chapter's first level, and `puzzle` for every other
level. Choose explicit values so results read well (whole numbers or .5 for
means) and so that no shorter path works by coincidence.

| Ch  | Chapter (allowed ops)                                           | Levels: `id` title: start → solution                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Shapes and axes (rearrange)                                     | `shapes-01` Turn it sideways: h:2 w:3 → `h w -> w h`. `shapes-02` One row: h:1 w:5 → `h w -> w h`. `shapes-03` Same shape, new order: h:3 w:3 → `h w -> w h`                                                                                                                                                                                                                                                                                                                                                                       |
| 1   | Reordering axes (rearrange)                                     | `order-01` Swap the last two: b:2 h:3 w:4 → `b h w -> b w h`. `order-02` Batch to the middle: b:2 h:3 w:4 → `b h w -> h b w`. `order-03` Channels last: b:2 c:2 h:3 w:2 → `b c h w -> b h w c`. `order-04` A batch of one: h:2 w:3 → `h w -> 1 h w`                                                                                                                                                                                                                                                                                |
| 2   | Merging axes (rearrange)                                        | `merge-01` Flatten: h:2 w:3 → `h w -> (h w)`. `merge-02` Side by side: b:2 h:3 w:4 → `b h w -> h (b w)`. `merge-03` Stacked: b:2 h:3 w:4 → `b h w -> (b h) w`. `merge-04` Order inside the group: h:2 w:3 → `h w -> (w h)`. `merge-05` Interleave: b:2 h:3 w:4 → `b h w -> h (w b)`                                                                                                                                                                                                                                                |
| 3   | Splitting axes (rearrange)                                      | `split-01` Fold a row: i:6 → `(a b) -> a b`, a=2. `split-02` Let einops do the math: i:12 → `(a b) -> a b`, b=4. `split-03` Split and swap: i:12 → `(a b) -> b a`, a=3. `split-04` Unflatten images: b:2 i:12 → `b (h w) -> b h w`, h=3                                                                                                                                                                                                                                                                                            |
| 4   | Reducing (reduce)                                               | `reduce-01` Row sums: h:2 w:3 → `h w -> h` sum. `reduce-02` Average over the batch: b:2 h:3 w:4 → `b h w -> h w` mean. `reduce-03` Tallest in each column: h:3 w:4 values → `h w -> w` max. `reduce-04` Smallest per image: b:2 h:3 w:4 values → `b h w -> b` min. `reduce-05` Max pooling: h:4 w:4 values → `(h h2) (w w2) -> h w` max, h2=2 w2=2                                                                                                                                                                                 |
| 5   | Repeating (repeat)                                              | `repeat-01` Copy into columns: i:3 → `i -> i r`, r=2. `repeat-02` Gray to RGB: h:2 w:3 → `h w -> h w c`, c=3. `repeat-03` Tile it: h:2 w:3 → `h w -> (r h) w`, r=2. `repeat-04` Stretch: h:2 w:3 → `h w -> h (w r)`, r=2. `repeat-05` Zoom in: h:2 w:2 → `h w -> (h r1) (w r2)`, r1=2 r2=2                                                                                                                                                                                                                                         |
| 6   | All in one call (rearrange)                                     | `combo-01` Image grid: b:4 h:2 w:2 → `(b1 b2) h w -> (b1 h) (b2 w)`, b1=2. `combo-02` Space to depth: h:4 w:4 → `(h h2) (w w2) -> (h2 w2) h w`, h2=2 w2=2. `combo-03` Depth to space: c:4 h:2 w:2 → `(h2 w2) h w -> (h h2) (w w2)`, h2=2 w2=2. `combo-04` Weave: b:2 h:3 w:4 → `b h (w1 w2) -> (b w1) (h w2)`, w1=2. `combo-05` Shuffle the blocks: h:6 w:4 → `(h1 h2) (w1 w2) -> (w1 h1) (h2 w2)`, h1=2 w1=2                                                                                                                      |
| 7   | Images (all three; renderer pixels; start b:6 h:8 w:8, letters) | `images-01` Spell it out: `b h w -> h (b w)`. `images-02` Two rows of three: `(b1 b2) h w -> (b1 h) (b2 w)`, b1=2. `images-03` Transposed letters: `b h w -> b w h`. `images-04` Pixelate: `b (h h2) (w w2) -> h (b w)` max, h2=2 w2=2. `images-05` The average letter: `b h w -> h w` mean                                                                                                                                                                                                                                        |
| 8   | Multi-step puzzles (all three)                                  | `multi-01` Fill each row with its mean: h:3 w:4 values → `h w -> h` mean; `h -> h w`, w=4. `multi-02` Blocky: h:4 w:4 values → `(h h2) (w w2) -> h w` max, h2=2 w2=2; `h w -> (h h2) (w w2)`, h2=2 w2=2. `multi-03` Best average: b:2 h:3 w:4 values → `b h w -> b h` mean; `b h -> b` max. `multi-04` Best average, everywhere: multi-03's start and steps; `b -> b h`, h=3. `multi-05` Pool, blend, zoom: b:2 h:4 w:4 values → `b (h h2) (w w2) -> b h w` max, h2=2 w2=2; `b h w -> h w` mean; `h w -> (h h2) (w w2)`, h2=2 w2=2 |

- [ ] **Step 1:** Write the chapter 1–3 levels (merge-02 and order-01 exist from
      Task 14) and list them in `course.json`.
- [ ] **Step 2:** `uv run --project tools python tools/check_levels.py` → exit
      0, with no warnings for these chapters.
- [ ] **Step 3:** `npm test` → PASS (the parity test covers the new levels).
- [ ] **Step 4:** Play each new level once in `npm run dev` (unsandboxed) and
      fix any hint that misleads.
- [ ] **Step 5: Commit** "content: chapters 1–3".

### Task 17: Content, chapters 4–6

Same steps as Task 16, for chapters 4–6. Commit "content: chapters 4–6".

### Task 18: Content, chapters 7–8

Same steps as Task 16, for chapters 7–8. The images levels set
`"renderer": "pixels"` and `"fill": { "image": "letters" }`. The par search must
report no 1-step solution for multi-01 to multi-05. Commit "content: chapters
7–8".

### Task 18b: Phone support

Added at the user's request; runs after the content so every level is checked.

**Files:** Modify `playwright.config.ts` (a second project `phone` using
`devices['iPhone 13']` that runs only `e2e/phone.spec.ts`, which the desktop
project ignores), `src/ui/LevelScreen.svelte`, `src/ui/Workspace.svelte`,
`src/ui/TensorView.svelte`, `src/ui/TileGrid.svelte`, `src/ui/PixelGrid.svelte`,
`src/app.css`. Create `src/ui/TargetMini.svelte`, `e2e/phone.spec.ts`.

**Interfaces:**

- Produces: `target-mini`, a compact copy of the target that is sticky at the
  top of the viewport on screens up to 600px wide once the full target panel has
  scrolled out of view. Its tiles scale to fit the column, and its height is at
  most 30% of the viewport. It is not rendered above 600px.
- A tensor wider than its column scrolls inside its own panel
  (`overflow-x: auto`); the page itself never scrolls sideways.

- [ ] **Step 1: Write failing tests** (`phone.spec.ts`, phone project):
  - `no level scrolls sideways`: for every level id in the course, open it;
    `document.documentElement.scrollWidth` ≤ `window.innerWidth`.
  - `the target stays in view while building`: on merge-02, scroll the
    `workspace` into view; `target-mini` is visible inside the viewport.
  - `tap to place solves shapes-01`: `tap` chip-w, `tap` output-zone, `tap`
    chip-h, `tap` output-zone, `tap` commit-btn; the banner shows.
  - `touch drag places a chip`: on shapes-01, dispatch `pointerdown`, two
    `pointermove`s 30px apart and `pointerup` with `pointerType: 'touch'` from
    chip-h to output-zone; `out-chip-h` exists, and `window.scrollY` is
    unchanged by the drag.
  - `tap targets are at least 44px tall`: every chip, op tab, `commit-btn`,
    `undo-btn`, `reset-btn` and `hint-btn` on merge-02.
- [ ] **Step 2:** `npm run e2e` → the new tests FAIL.
- [ ] **Step 3:** Implement. Keep the desktop layout unchanged above 600px; the
      desktop e2e suite must stay green unmodified.
- [ ] **Step 4:** `npm test`, `npm run e2e`, `npm run check` → PASS. Take phone
      screenshots of the course map, one level per chapter, and one solved
      banner into the plan's workspace (`shots-18b/`), and list them in the
      report.
- [ ] **Step 5: Commit** "feat(ui): phone layout".

### Task 19: Ship check

**Files:** Create `README.md`

- [ ] **Step 1:** Write `README.md`: what the game is, the unofficial statement
      with links, the dev commands (npm scripts and the three `uv run`
      commands), and how to add a level (format, checker, parity test).
- [ ] **Step 2:** Full verification, all passing: `npm test`, `npm run check`,
      `npm run e2e`, pytest, `check_levels.py`, and `make_fixtures.py` followed
      by `git diff --exit-code fixtures/` (fixtures are current).
- [ ] **Step 3:** `npm run build`; the gzipped size of `dist/assets/*.js` and
      `*.css` together is under 200,000 bytes (instant load).
- [ ] **Step 4: Commit** "docs: README; v1 ship check".

### Task 20: GitHub Pages deployment prep

Added at the user's request. No `CNAME` yet: the site first deploys at
`<user>.github.io/<repo>/`. Nothing is pushed or published by this task.

**Files:** Modify `vite.config.ts`, `README.md`; create
`.github/workflows/deploy.yml`

- [ ] **Step 1:** Set `base: './'` in `vite.config.ts` so every asset path is
      relative and the same build works under a repo subpath and at a domain
      root.
- [ ] **Step 2:** `npm run build`, then check that `dist/index.html` references
      assets as `./assets/...` (no leading `/`). Run `npm run e2e` (unsandboxed)
      → PASS.
- [ ] **Step 3:** Write `.github/workflows/deploy.yml`, which runs on push to
      `main` and on `workflow_dispatch`, with
      `permissions: contents: read,     pages: write, id-token: write` and
      `concurrency: pages`. Job `build`: `actions/checkout`,
      `actions/setup-node` (Node 22, npm cache), `npm ci`, `npm test`,
      `npm run build`, `actions/upload-pages-artifact` with `path: dist`. Job
      `deploy` needs `build` and uses `actions/deploy-pages` with environment
      `github-pages`. Use the current major version of each action.
- [ ] **Step 4:** Add a "Deploy" section to `README.md`: in the repo's Settings
      → Pages, set Source to "GitHub Actions". Free Pages needs a public repo.
      For the custom domain later, add `public/CNAME` containing `einops.game`,
      set the DNS records GitHub documents for apex domains, and turn on
      "Enforce HTTPS".
- [ ] **Step 5: Commit** "ci: deploy to GitHub Pages".
