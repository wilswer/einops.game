# einops.game visual style

2026-12-14 · approved by the user after three mockup rounds. Short design note;
the main design is `2026-12-14-einops-game-design.md`.

## Intent

The first build looked plain. The user wants it colorful and a little whimsical,
with a nod to Scratch (chunky, colorful building blocks) and Wordle (a tile
grid, a tile title). It is a nod only: no Scratch notched block shapes, no
Wordle green, yellow and gray scheme, no copied logos or fonts.

The look should make the game feel like a toy you build with, while the tensors
stay easy to read, because reading them is the lesson.

## Decided by the user

- **Look:** mockup A, "Snap blocks": chunky colored pieces on a light periwinkle
  page with a faint dot grid.
- **Title:** the B/C tile title: the letters of "einops" each on a colored tile,
  followed by ".game".
- **Depth (variant 3):** no colored edge outside any shape. Shapes you can press
  or grab are shaded inside (a darker band along the bottom, a light line along
  the top), like candy or keycaps. Containers (tensor panels, the workspace,
  chapter cards) are flat white with a soft tinted outline. The user rejected a
  solid edge under every box because it reads as a generated-design tell.
- Mockups (git-ignored, kept for reference):
  `.superpowers/brainstorm/79484-1797258693/content/visual-style-v2.html`
  (course map, level screen, colors, motion) and `visual-style-v3.html`, row 3
  (edges).

## Design (my calls inside the user's choices, marked)

- **Color carries the operation.** rearrange blue `#4e60fa` (dark `#3342c8`,
  tints `#e3e7ff`, `#c9d0ff`), reduce orange `#ff8b42` (dark `#d9661e`, tint
  `#ffe3cf`), repeat green `#1fb57a` (dark `#138a5a`, tint `#d3f3e4`). Chapters
  that use more than one operation are violet `#7c4dff` (dark `#5a2fd6`, tint
  `#ece4ff`), my call. Axis chips take the color of the selected operation tab.
  A chapter's color is derived from its levels' `allowed_ops`, with no new level
  field (my call). The blue is a touch darker than the mockup's `#5465ff`, and
  the violet replaces `#8b5cf6`, so that white text on them passes contrast.
- **Text on filled pieces:** white on blue and violet (4.8:1), ink on orange,
  green and gold (5.2:1 or more), and ink on every tint. White on orange or
  green fails contrast (2.3:1 and 2.6:1), so it is never used.
- **Base:** ink `#1f2a55` for text and the code bar. Page `#e9eeff` with
  `#d0d9fb` dots every 18 px. Container outline 2 px `#c9d1f7`, radius 18 px.
  Gold `#ffc83d` for the par badge and the solved banner. On the code bar,
  function names are `#a9b6ff` and strings `#ffd27a`.
- **Pieces** are the chips, tabs, buttons, level blocks, chapter number badges,
  title tiles and par badge. Inside shading:
  `inset 0 -4px 0 rgba(0,0,0,.25), inset 0 2px 0 rgba(255,255,255,.3)`. On
  press, the band shrinks.
- **Tiles** in tensors stay flat (they are read, not grabbed): pastel
  `hsl(<origin hue> 90% 84%)`, radius 7 px, ink numbers. The origin hue ramp is
  unchanged, so each number can still be followed through a step.
- **Type:** Fredoka (SIL Open Font License, bundled through
  `@fontsource-variable/fredoka`, latin subset) for the title, headings, chips,
  tabs, buttons and the banner, my call. Body text uses the system UI font, and
  code is monospace.
- **Course map:** tile title, course title, a one-line lede ("Move axes around
  until your tensor matches the target. Fewer commits, more stars."). Each
  chapter is a card with its number badge in the chapter color. Level blocks are
  tinted when unsolved and filled with the chapter color when solved, and each
  shows the title, "Learn" or "Puzzle", and the stars.
- **Header:** the tile title on every page, linking to the course map.
- **Motion** (only these three, each answering something): the title tiles turn
  over once when a page opens; on commit, the output pieces squish and the new
  current tensor pops in; the solved banner drops in. `prefers-reduced-motion`
  turns all of it off.
- **Accessibility:** text contrast at least WCAG AA, a visible focus ring on
  every focusable element, and the keyboard paths from Task 14 unchanged.

## Constraints

- No CSS framework. Shared tokens are CSS custom properties in one global
  stylesheet, and components keep scoped CSS on top of them.
- The site still makes no runtime network calls (the font ships with it), and
  the bundle cap still holds.
- Every `data-testid`, and every text the tests and the spec fix, stays as it
  is.

## Non-goals

Dark mode, a mascot, sound, a Wordle-style share grid, and any change to layout
or game flow.

## Left to the builder

Exact spacing and sizes, and how About, Not found, the footer, SplitDialog, the
intro panel, hints and the pixel renderer's frame use the tokens.
