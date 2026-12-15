# einops.game: endless mode

2026-12-15 · approved

## What it is and why

Endless mode is a practice mode: an endless run of puzzles generated in the
browser, one after another. It gives more practice with less hand-holding than
the course. Inside a course chapter the player knows which op the answer uses
(in "Reordering axes" it is a `rearrange`). In endless mode any puzzle can need
`rearrange`, `reduce` or `repeat`, and working out which is part of the puzzle.

Players: people who have done the course, or most of it, and want to keep
practicing. It also suits anyone who already knows some einops.

Success: a player can keep going puzzle after puzzle, at a difficulty they
choose, without meeting duds, broken puzzles, or a puzzle that leaves them stuck
with no way forward.

## Goals

- Puzzles generated in the browser, as many as the player wants.
- Mixed ops: all three ops are available in every puzzle, and nothing on the
  screen says which one the answer uses.
- Three difficulties the player picks: easy, medium, hard (defined below).
- No par and no stars.
- A hint that shows the live result of the call being built (see below).
- Never stuck: a new puzzle is always one click away, and the player can ask for
  the answer.
- Semantics identical to real einops, as in the rest of the game.

## Non-goals

- Par, stars, scores, saved progress or a record of past puzzles.
- A difficulty that ramps up by itself. The player picks the difficulty.
- Pixel (image) puzzles: generating start images is a separate problem. Tile
  puzzles only for now.
- Written hints like the course's.
- Leaderboards, accounts, a daily puzzle. (Seeded puzzles make a daily puzzle
  cheap to add later; it is not part of this work.)

## Anti-goals

These would make it a failure even if everything technically works:

- A puzzle the drag interface can't solve: every generated solution must be
  something the player can build with the chips.
- Duds: a target equal to the start, or a puzzle that is trivial for its
  difficulty.
- A hard puzzle that turns out to need only one call.
- Wrong semantics, or a target that differs from what real einops gives.
- A slower first load for the course: endless mode must not add a large
  download, and generating a puzzle must feel instant.
- Leaving the player stuck with no way forward.

## Constraints

- Static site, no backend (as in the main design).
- Every tensor in a puzzle (the start, each intermediate result and the target)
  has rank 4 or lower and at most 200 elements, the existing tile-level caps
  (`TILE_CAP`, `MAX_RANK` in `tools/levels_lib.py`).
- The TypeScript engine (`src/engine/`) is the only einops implementation in the
  browser. It is tested against real einops through the golden fixtures.
- Stack and conventions as in the rest of the repo: Svelte 5, TypeScript,
  Vitest, Playwright, prettier; Python in `tools/` with uv and `ruff format`.
- User-facing text in American English.

## Approaches considered

1. **Generate in the browser from rules (picked by the user).** A TypeScript
   generator picks a start shape and builds a random valid call (or two), the
   existing engine computes the target, and filters reject duds. Endless, no new
   download, and a seed in the URL replays a puzzle. The cost: "hard puzzles
   really need two calls" has to be guaranteed by how the generator combines
   calls, plus a test-time check with real einops.
2. **A prebuilt pool from Python.** A `tools/` script generates thousands of
   puzzles, checks each with real einops and the par search, and ships them as
   JSON loaded when endless mode opens. The strongest checking, but finite, an
   extra download, and the generator in Python while the game is in TypeScript.
3. **Templates.** Hand-written puzzle types ("swap two axes", "space to depth",
   "max pool, then zoom in") filled with random sizes and names. Every puzzle
   means something, but players would learn to recognize the templates, which is
   the hand-holding this mode is meant to remove.

The user picked 1: it is endless, keeps the first load fast, and reuses the
engine that is already tested against real einops.

## Decided with the user

- Purpose: practice with less hand-holding; the player works out which op to
  use.
- No par (and so no stars).
- The hint is the output of the call being built: the live result view.
- The player picks the difficulty from three levels.
- Puzzles are generated in the browser (approach 1).

## My calls (builder may revisit with reason)

These were proposed to the user, who didn't object; they can still be changed.

### The screen

- Route `#/endless` opens endless mode on the last difficulty used this visit
  (easy the first time) with a fresh puzzle. Each puzzle has its own URL,
  `#/endless/<difficulty>/<seed>`, so reloading keeps the puzzle and a link
  replays it. Links hold only until the generator changes: the URL carries no
  generator version, so after a change an old link opens a different (still
  valid) puzzle. Tuning stays free, and no old generator code has to ship.
- The course map gets an "Endless practice" card below the course, always
  available (not locked behind finishing the course). Its line says the puzzles
  mix everything from the course.
- The screen reuses the level screen's parts: the start/current view, the target
  view, `TargetMini`, `Workspace` and the commit list. There is no intro, no
  written hints, no chapter header, no par line and no stars. The header shows
  "Endless practice", the difficulty, and the count of puzzles solved.
- A difficulty switch (easy / medium / hard) sits on the screen. Changing it
  starts a new puzzle at that difficulty.
- Every puzzle starts with the live result hidden, as on a course puzzle level
  (`mode: 'puzzle'`). A "Show result" button switches the workspace to the
  learning view (`mode: 'learn'`) for the rest of that puzzle: the live result
  of the call being built and the match line. It costs nothing.
- "New puzzle" is always there and moves to a fresh seed at the same difficulty.
- "Show answer" reveals the generated solution as code (`answerHint` in
  `src/game/codegen.ts` already formats it). The puzzle then doesn't count as
  solved; the player can still build it or move on.
- On solving: a banner with "Copy as Python" (as on course levels) and "Next
  puzzle". Any correct path counts, in any number of commits.
- The solved count lives in memory for the visit; nothing is written to
  localStorage. Course progress is untouched.

### Difficulties

- **Easy:** one call. Start rank 2 or 3, no splits. The call is one of: reorder
  axes, merge two axes, reduce one axis, repeat along one new axis. Each op
  about equally likely.
- **Medium:** one call, the range of chapters 1–7. Start rank 2 to 4. The call
  can split one or two axes, reorder, merge, and reduce or repeat in the same
  call (pooling, zooming, space to depth and the like).
- **Hard:** two calls, from three families that one call can't do. Pairs that
  always fold into one call (two plain rearranges, two reductions of the same
  kind, a rearrange next to anything whose grouping lines up, a repeat next to a
  rearrange) are never generated.
  - **Reduce and repeat**, in either order, as in "replace each value with its
    row's mean". The reduce never touches the axes the repeat adds: pooling over
    the copies folds into one call (repeating 4 copies, then taking the mean of
    pairs, equals repeating 2 copies; checked with real einops).
  - **Two different reductions** over different axes, such as the mean of each
    row and then the largest of those means (as in `multi-03`).
  - **Misaligned reshape:** two calls from `rearrange` and `reduce`, where the
    second splits an axis at a boundary that doesn't line up with how the first
    grouped it (merge a 2 × 6 into 12, then split it as 3 × 4). Many such pairs
    still fit one call once reordering is allowed: in the review, two of three
    hand-built examples did. So this family relies on the one-call filter below,
    not on the construction rule alone.
- **The one-call filter.** Every hard candidate whose target is no larger than
  its start goes through a one-call search in the browser. This is a TypeScript
  port of `tools/par_search.py` (after its fix, below), using the game's engine,
  and a candidate it can solve in one call is rejected. A hard target larger
  than its start is allowed only from the reduce-and-repeat family. No one call
  can make it: a reduce can't grow a tensor, and a single repeat or rearrange
  keeps every start value. A reduce over two or more distinct `arange` values
  changes or drops at least one of them.

### Generator

- Lives in `src/game/` (e.g. `src/game/endless.ts`), with unit tests next to it.
- Seeded and deterministic: a small seeded PRNG (mulberry32 or similar), so a
  seed and difficulty always give the same puzzle in every browser. Seeds are
  short base-36 strings.
- It produces a `LevelFile`-shaped object (id `endless-<difficulty>-<seed>`,
  `mode: 'puzzle'`, all three `allowed_ops`, no hints) and runs it through the
  existing `resolveLevel`. Session, workspace and codegen then work unchanged.
- Builds each step in builder terms (which axes split and into what, the output
  groups, the reduced axes, the new axes) and turns it into a `Step` with
  `toStep` from `src/game/builder.ts`. That way every solution is one the drag
  interface can express.
- Start tensors use the `arange` fill, so tiles carry their origin colors and
  rearrange puzzles stay readable.
- Axis sizes come from a small set that splits nicely (2, 3, 4, 6). Start axis
  names are distinct letters from a small pool, like the course's (`b`, `c`,
  `h`, `w`, ...). No unit axes and no anonymous axes in generated solutions.
- Filters, retried with the next PRNG draw until a puzzle passes: every tensor
  within the caps; the target differs from the start in shape or values; every
  step changes its input.
- Generating an easy or medium puzzle takes well under 50 ms on a phone. Hard
  puzzles also run the one-call search, so they may take longer. Keep them under
  about 200 ms on a phone, or generate the next puzzle while the player works on
  the current one.

### First: fix the one-call search

`find_one_step` in `tools/par_search.py` can't find any one-call solution that
needs a split. It never passes the split sizes to einops, so every candidate
like `e0 (e1 e2) -> ...` raises an error and is skipped. Reproduced: with
`x = arange(12).reshape(2, 6)`, merging and splitting back as 4 × 3 equals
`rearrange(x, 'a (b1 b2) -> (a b1) b2', b1=2)`, yet the search returns
`found=None, exhausted=True`. The course's par check (`levels_lib.py`, for
levels with par 2 or more) has the same blind spot.

- Fix it by passing the split sizes, with a regression test in
  `tools/tests/test_par_search.py` that fails before the fix (the 2 × 6 case
  above).
- Re-run `check_levels.py` to confirm the course's pars still stand. The
  reviewer's scratch run of the fixed search found no one-call solution for
  `multi-01` to `multi-05`.
- This comes before the endless work: the TypeScript port and the sample check
  both depend on it.

### Checking against real einops

The pattern mirrors `check_levels.py` and `fixtures/level-targets.json`:

- A script exports a fixed sample of seeded puzzles per difficulty (a few
  hundred in all): the start, the solution steps, and the TypeScript target.
- A `tools/` script recomputes each target with real einops and checks the caps.
  For hard puzzles whose target is no larger than the start, it runs the fixed
  `par_search.find_one_step` and fails if it finds a one-call solution or isn't
  exhausted. This also cross-checks the TypeScript search, which passed the same
  puzzles. A hard puzzle whose target grows must come from the reduce-and-repeat
  family and must lack at least one start value: the par search doesn't search
  `repeat`, so the check confirms the argument above instead. Only when every
  puzzle passes does it write the verified fixture.
- A Vitest test regenerates the same seeds and checks that they still match the
  verified fixture. A generator change then fails `npm test` until the sample
  has been re-checked with real einops.

### Tests

- Unit tests for the generator: determinism per seed, the caps, the dud filters,
  each difficulty's shape (one call for easy and medium, two for hard, with the
  allowed combinations), and that every generated step round-trips through the
  builder.
- Unit tests for the TypeScript one-call search, with the same cases as
  `tools/tests/test_par_search.py`, including the split case from the fix.
- Router tests for the new routes, including a bad difficulty or seed (which
  goes to "not found").
- A Playwright flow on desktop and the iPhone profile: open endless mode from
  the course map, show the result, solve a puzzle with a known seed, get the
  next one; switch difficulty; show the answer.

## Left to the builder

- Whether to extract the shared parts of `LevelScreen.svelte` into a component
  both screens use, or compose the endless screen from the existing pieces.
- Exact weights inside each difficulty, the axis-name pool, and the size set,
  within the rules above. Tune by playing a few dozen puzzles per level.
- Wording and layout of the buttons and the endless card, in the existing visual
  style.
- How to export the sample from TypeScript for the Python check (a Vitest test
  that writes it, or a small node script).
