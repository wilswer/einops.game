# einops.game: design

2026-12-14 · approved

## What it is and why

einops.game is a browser puzzle game for learning
[einops](https://github.com/arogozhnikov/einops). Each level shows a start
tensor and a target tensor. The player builds einops operations (`rearrange`,
`reduce`, `repeat`) by dragging axis chips around, and wins by turning the start
into the target in as few operations as possible.

The main goal is teaching; the second is fun. Difficulty climbs steadily: early
levels teach one idea each, the last ones are real puzzles.

Players:

- ML people who use numpy or PyTorch but haven't learned einops.
- People who want to learn to think in tensors, for whom shapes and axes may be
  new.

Success: someone who starts with no einops can finish the first course and then
write einops calls in their own code, and the later levels feel like puzzles
worth solving, not drills.

## Goals

- One complete course, "einops basics", from "what is an axis" to multi-step
  puzzles.
- Drag-and-drop building of operations, with the real einops code shown live as
  the player drags, so they learn the syntax without typing it.
- Live feedback: the player's result updates as they drag and is compared with
  the target.
- Teaching built in: each new idea gets a short explanation where it first
  appears, and every level has hints.
- Semantics identical to real einops. Any mismatch is a bug.
- Instant load: a static site, no server.

## Non-goals (first version)

- Accounts, leaderboards, analytics, multiplayer, any backend.
- Typed input of einops code (may come later as an advanced mode).
- `einsum`, `pack`/`unpack`, ellipsis (`...`).
- The "sentence to next-token prediction" course (a tensor's path through a
  GPT). It's planned for later, so the course and level format must make it
  cheap to add, but it isn't built now.
- ~~Phones.~~ Changed by the user (2026-12-14): phones are in scope, built after
  the content. A phone layout keeps the target in view while building, touch
  play is tested, and every level is checked at phone width.

## Anti-goals

These would make it a failure even if everything technically works:

- Teaching wrong semantics: anything a player learns here must work the same in
  real einops.
- A quiz with no teaching: players stuck with no explanation or path forward.
- A slow first load.
- A drag interface so fiddly that players fight it instead of thinking about
  tensors.

## Constraints

- einops is someone else's open-source project (MIT license, copyright Alex
  Rogozhnikov). The site must say it is an unofficial fan project, not
  affiliated with einops or its author, must link to the real project (GitHub
  repo and docs) in the footer and on an about page, and must not use the einops
  logo. The engine is written from einops' documented behavior; if any einops
  code or documentation text is adapted, its MIT notice goes in the repo with
  it.
- Tensors stay small: up to about 200 elements for numbered tiles, up to rank 4.
  Image levels can be larger (see below) because they draw pixels, not tiles.
- All user-facing text in American English.

## Approaches considered

The core decision was what computes the tensor operations in the browser.

- **A. Own einops engine in TypeScript (chosen).** A small engine implements
  `rearrange`, `reduce` and `repeat` for small tensors; the whole game is static
  files. Results update instantly while dragging, and we write the error
  messages, which serves teaching. The risk, drifting from real einops, is
  closed by tests: a Python script runs real einops on many patterns and the
  engine must reproduce every result, and the same tooling checks every level
  with real einops.
- **B. Real einops in the browser via Pyodide.** Exact semantics for free, but a
  10–15 MB download, several seconds before the first level, and einops' terse
  programmer-facing errors.
- **C. Python server running real einops.** Dropped: needs hosting, adds a
  network round trip to every drag, costs money, and buys nothing A's tests
  don't.

The user picked A.

## Decided with the user

### Screen and tensor display

- Tensors are drawn as **numbered tiles, slices side by side** (mockup option A,
  chosen over color-only tiles and stacked slices). Rank 1 is a row, rank 2 a
  grid, rank 3 a row of 2D grids labeled by the third axis (`b=0`, `b=1`), rank
  4 a grid of grids. Axis names label the edges (`w →`, `h ↓`).
- Every element keeps a color tied to its position in the level's start tensor
  (a hue ramp over the flat index), so the player can follow it through each
  step.
- The level screen follows the approved mockup
  (`.superpowers/brainstorm/*/content/tensor-look.html`, bottom half):
  - Header: course, chapter, level, par.
  - Start tensor and target tensor side by side, each with its shape. The target
    shows its shape but not its axis pattern (that would give the answer away).
  - Workspace: operation tabs (`rearrange` / `reduce` / `repeat`); a row of
    input axis chips taken from the current tensor, each showing its size; an
    output drop zone; the generated einops code, always visible.
  - The player's result, updating live, with a "matches target" indicator, on
    learning levels only (see Learning and puzzle levels).

### Learning and puzzle levels

Decided by the user after the first playtest (2026-12-14):

- Every level is either a learning level or a puzzle level (`mode` in the level
  file). Learning levels are all of chapter 0 plus each chapter's first level
  (the one with the intro). All other levels are puzzles.
- Learning levels show the player's result live, with the "matches target"
  indicator.
- Puzzle levels show neither: the player reads the einops code and predicts the
  result. The code line and any error message stay visible. Committing shows the
  result: the current tensor on the left updates, and the solved banner appears
  when it matches. There is no "show the output" hint.

### Drag interactions

- Drag input chips into the output zone; order in the zone is axis order.
- Drop a chip onto another to merge them into a group, e.g. `(b w)`. Order
  inside a group matters and can be changed by dragging. That `(b w)` and
  `(w b)` give different results is a key teaching point.
- Click a chip to split it, e.g. `w` (size 4) into `(w1 w2)` with sizes that
  multiply to 4.
- In `reduce`, drag a chip into a bin (mean / sum / max / min) to remove it.
- In `repeat`, a "new axis" chip appears that the player gives a size.
- **Axis names last one step, as in real einops** (decided by the user). After
  `b h w -> h (b w)`, the next step starts with chips `h` (3) and `bw` (8): a
  merged group becomes one axis named by joining its parts, and only its size is
  kept. To pull `b` and `w` apart again, the player splits `bw` into `(b w)`
  with `b=2`. This teaches that each einops call sees only a shape. My calls:
  name clashes get a numeric suffix (`bw2`), and players can't rename axes in
  the first version.

### Scoring and progression

- Each level has a **par**: the fewest operations it can be solved in. Matching
  par earns full marks; more operations still pass.
- A level is solved when the result's shape and values equal the target's. Any
  correct path counts, not just the reference solution.
- One-operation levels are about getting the pattern right; multi-operation
  levels come later, where one call can't do the job (e.g. replacing each value
  with its row's mean needs `reduce` then `repeat`).
- Progress is saved in the browser (localStorage).

### Courses

The game holds several courses; each is an ordered list of chapters, each an
ordered list of levels. Levels are data files, not code, so a new course (like
the GPT one) means writing data plus, at most, a new renderer.

## My calls (builder may revisit with reason)

### Stack

- Vite + TypeScript + Svelte 5 for the app; Vitest for unit tests; Playwright
  for a few end-to-end flows (solve a level, undo, reload keeps progress).
- Python tooling in `tools/`, run with `uv`, using real `einops` and `numpy`;
  formatted with `ruff format`.
- Output is a static `dist/` folder, deployable to any static host. Added at the
  user's request (2026-12-14): the build is prepared for GitHub Pages (relative
  asset paths, a GitHub Actions deploy workflow). The custom domain (`CNAME`,
  DNS) comes later; registering einops.game and pushing the repo are the user's
  steps.

### Engine

- A pure TypeScript module with no UI dependencies: parse a pattern, then apply
  `rearrange`, `reduce` (mean, sum, max, min) or `repeat` to a tensor stored as
  a flat array plus shape. Supports axis composition on both sides, axis sizes
  as named arguments (`h1=2`), one inferred size per group, unit axes (`1` or
  `()`), and numeric anonymous axes in `repeat` (`(h 2)`).
- Every tensor is floating point, drawn as whole numbers when its values are
  whole. Real einops refuses `mean` on integer tensors
  (`reduce_mean is not available for non-floating tensors`, checked with einops
  0.8.2), and getting from int to float isn't an einops operation, so integer
  tensors would either break `mean` levels or need an operation outside the
  game. The copied Python code builds float arrays (`np.arange(24.0)`), and the
  fixtures use floats.
- Each element carries its origin (flat index in the level's start tensor)
  alongside its value, for coloring. `repeat` copies keep their source's origin;
  `reduce` outputs have no single origin and get a neutral tile color.
- Errors are written for learners, naming the problem in tensor terms (e.g. "the
  pattern names 3 axes but the tensor has 4"; "`w` has size 4, which can't split
  into 3 × something").
- **Golden tests:** `tools/make_fixtures.py` runs real einops on a broad set of
  patterns, shapes and sizes, including expected errors, and writes JSON
  fixtures; a Vitest suite requires the engine to match every one.

### Level format

A level file holds the start tensor and a reference solution; the target and par
are derived from it, so a level can't have a target nobody can reach.

```json
{
  "id": "merge-02",
  "title": "Side by side",
  "start": { "shape": [2, 3, 4], "axes": ["b", "h", "w"], "fill": "arange" },
  "solution": [{ "op": "rearrange", "pattern": "b h w -> h (b w)" }],
  "allowed_ops": ["rearrange"],
  "mode": "puzzle",
  "intro": "Optional Markdown shown the first time an idea appears.",
  "hints": ["First hint", "Second hint", "Last hint shows the answer"]
}
```

- `target = apply(solution, start)`; `par = len(solution)`.
- `allowed_ops` limits the tabs per level, which keeps early chapters focused.
- `mode` is required: `learn` or `puzzle` (see Learning and puzzle levels).
- `fill` is `arange` (0.0, 1.0, 2.0, ...) by default; also explicit values, or
  an image asset for image levels.
- Room for the GPT course, without building for it: the `op` field already tells
  step types apart, and a `renderer` field on a level or course (`tiles`,
  `pixels`) picks how tensors are drawn. Steps the game applies itself
  (embedding lookup, matrix multiply, softmax), elements labeled with token
  strings and larger tensors are left to that course's own design. Saved
  progress is keyed by level id only, so a later format change doesn't wipe it.
- `tools/check_levels.py` runs every level's solution with real einops and
  checks that it runs and that the engine's target matches. The author is
  responsible for par being truly minimal; where cheap, the checker should
  search for shorter solutions (e.g. any 1-step solution for a par-2 level) and
  flag them.

### First course: einops basics (about 35–40 levels)

| #   | Chapter            | Teaches                                                               |
| --- | ------------------ | --------------------------------------------------------------------- |
| 0   | Shapes and axes    | What an axis and a shape are; reading shapes; 2D transpose            |
| 1   | Reordering axes    | Permuting 3D and 4D tensors                                           |
| 2   | Merging axes       | `(h w)`; why order in a group matters                                 |
| 3   | Splitting axes     | `(h1 h2)` with sizes; inferred sizes                                  |
| 4   | Reducing           | mean / sum / max / min over axes; pooling with splits                 |
| 5   | Repeating          | new axes, tiling, upsampling `(h 2)`                                  |
| 6   | All in one call    | split + merge + permute together (image grids, space-to-depth)        |
| 7   | Images             | a batch of letter images spelling "einops": strips, grids, pixelation |
| 8   | Multi-step puzzles | chains where one call can't do it                                     |

- Each chapter's first level has an `intro`. Chapters 6–8 are the puzzle end.
- Image levels draw tensors as pixel images instead of tiles; the letter bitmaps
  are a small generated asset (e.g. 6 × 8 × 8).

### Smaller calls

- Steps: the player builds an operation (seeing the live preview on learning
  levels) and commits it as a step; undo and reset are always available.
- Every commit counts, on every level (decided by the user, 2026-12-14): undo
  and reset don't give a commit back. Commits made, not steps left standing, are
  what's counted against par. Each visit to a level is a new attempt that starts
  at 0 commits, and only the best result is saved (also decided by the user).
- Stars: 3 at or under par, 2 at par + 1, 1 for any solve (counted in commits).
  On a one-step level: right on the first commit is 3 stars, one wrong commit
  first is 2, more is 1.
- Hints are revealed one at a time; the last reveals the solution.
- No hard locks: the recommended order is shown with progress checkmarks, but
  any level can be opened.
- Drag uses pointer events (mouse and touch), with click-to-select-then-place as
  a fallback for precision and accessibility.
- A copy button puts the solution's Python code on the clipboard.
- Footer: "Unofficial fan project, not affiliated with einops."

## Left to the builder

- Project layout, component structure, and the drag-and-drop implementation (a
  library or hand-written).
- Exact visual styling beyond the mockup and the visual style note
  (`2026-12-14-visual-style-design.md`, decided by the user): spacing and sizes.
- The letter bitmap font and image rendering details.
- Writing the levels themselves within the chapter plan above, including
  explanations and hints.
- How floats from `mean` are displayed (rounding), and choosing level values so
  results stay readable.
