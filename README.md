# einops.game

A puzzle game that teaches [einops](https://github.com/arogozhnikov/einops).
Each level shows a start tensor and a target tensor. You build an einops call
(`rearrange`, `reduce` or `repeat`) by dragging axis chips around until the
output matches the target. The code under the board is real einops, and you can
copy it as Python.

Unofficial fan project, not affiliated with einops. See the
[einops repository](https://github.com/arogozhnikov/einops) and the
[einops documentation](https://einops.rocks).

It is a static site: no backend, no accounts, no analytics. Everything runs in
the browser, with a TypeScript port of the einops semantics that is tested
against real einops.

## The course

There is one course, `einops-basics`, with nine chapters and 41 levels. Shapes
and axes, reordering, merging, splitting, reducing and repeating come first,
then calls that combine them, then image levels where the tensors are small
pixel pictures.

- Learning levels show the live result and a match indicator. Every level in
  chapter 0 and the first level of each chapter is a learning level.
- Puzzle levels hide the live result: you work out the call yourself.
- Stars count the commits you make against the level's par (the length of the
  reference solution). Undo and reset do not give a commit back.
- The layout works on phones as well as desktop browsers.

### Endless practice

Below the chapters, the course map links to endless practice: random puzzles
made by a seeded generator, at a difficulty you pick (easy, medium or hard).
Easy is one simple call, medium is one call that combines several moves, and
hard is two calls. Like the course's puzzle levels, the live result is hidden,
so you work out the calls yourself. Show result reveals it for the current
puzzle, and Show answer prints a solution. A puzzle where you looked at the
answer does not count, even if you come back to it later. There is no par and
there are no stars. The number of puzzles solved is kept only while the page is
open: nothing is saved, and course progress is untouched. The seed is in the
URL, so a link brings back the same puzzle.

## Development

Requires Node.js 22 (22.12 or later), 24, or 26 and up, the versions that Vite 8
and Vitest 5 support (CI uses 22), and [uv](https://docs.astral.sh/uv/).

```sh
npm install
npm run dev        # dev server
npm run build      # production build into dist/
npm run preview    # serve the production build
npm test           # unit tests (Vitest), including the einops golden tests
npm run check      # svelte-check and tsc
npm run e2e        # Playwright: desktop Chromium and an iPhone 13 profile
npm run format     # prettier
```

The Python tooling lives in `tools/` and runs with uv:

```sh
uv run --project tools python tools/check_levels.py
uv run --project tools python tools/make_fixtures.py
uv run --project tools pytest tools/tests -q
```

- `check_levels.py` checks every level against real einops and, when no level
  has a problem, writes `fixtures/level-targets.json`.
- `make_fixtures.py` regenerates `fixtures/einops-golden.json`, the golden cases
  that the TypeScript engine is tested against.
- `tools/make_letters.py` regenerates the letter bitmaps used by the image
  levels.

Format Python with `uvx ruff format tools`.

After changing the endless puzzle generator, refresh its fixtures:

```sh
npm run endless:sample
uv run --project tools python tools/check_endless.py
npm test
```

`endless:sample` regenerates `fixtures/endless-sample.json`, `check_endless.py`
checks it against real einops and writes `fixtures/endless-verified.json`, and
the tests compare the generator with both. Commit both fixtures.

## Adding a level

1. Create `src/content/courses/einops-basics/levels/<id>.json`. The fields are
   defined by `LevelFile` in `src/game/types.ts`: `id`, `title`, `mode`, `start`
   (shape, axis names and an optional fill), `solution` (the reference steps),
   `allowed_ops`, `hints` and, optionally, `intro` and `renderer`. The target
   and the par are computed from the start tensor and the solution, so you do
   not write them.
2. List the id under its chapter in
   `src/content/courses/einops-basics/course.json`. The order there is the play
   order.
3. Set `mode` to `learn` for every level in chapter 0 and for the first level of
   every other chapter, and `puzzle` for the rest. The first level of a chapter
   also gets an `intro` that explains the new idea.
4. Run `uv run --project tools python tools/check_levels.py`. It runs the
   solution through real einops and flags a par that is not minimal (for levels
   with par 2 or more, it searches for a one-step solution). Only when no level
   has a problem does it rewrite `fixtures/level-targets.json`.
5. Run `npm test`. The parity test in `src/game/levelTargets.test.ts` checks
   that the TypeScript engine produces the same target as real einops for every
   level, so commit the updated `fixtures/level-targets.json` with the level.

Every tensor in a level (the start, the target and the result of each step of
the solution) has rank 4 or lower, on tile and pixel levels alike. Tile levels
keep each one at 200 elements or fewer; pixel levels allow up to 4096.

## Deploy

The site deploys to GitHub Pages from `main` with
`.github/workflows/deploy.yml`. It runs `npm test` and `npm run build`, then
publishes `dist/`. The build uses relative asset paths (`base: './'`), so the
same output works at `<user>.github.io/<repo>/` and at a domain root.

1. In the repo's Settings, Pages, set Source to "GitHub Actions". Free Pages
   needs a public repo.
2. Push to `main` (or run the workflow by hand from the Actions tab).

For the custom domain later, add `public/CNAME` containing `einops.game`, set
the DNS records that GitHub documents for apex domains, and turn on "Enforce
HTTPS" in the Pages settings.
