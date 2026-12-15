import { expect, test, type Page } from '@playwright/test';

/** Click-to-place: select a tray chip, then click a target. */
async function place(page: Page, chip: string, target = 'output-zone') {
  await page.getByTestId(`chip-${chip}`).click();
  await page.getByTestId(target).click();
}

test('solves merge-02 by clicking', async ({ page }) => {
  await page.goto('/#/level/merge-02');
  await place(page, 'h');
  await place(page, 'b');
  await page.getByTestId('chip-w').click();
  const b = page.getByTestId('out-chip-b');
  const box = await b.boundingBox();
  if (!box) throw new Error('out-chip-b has no box');
  await b.click({ position: { x: box.width * 0.8, y: box.height / 2 } });

  await expect(page.getByTestId('code-line')).toContainText(
    "rearrange(x, 'b h w -> h (b w)')",
  );
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('stars')).toHaveText('★★★');
  await expect(page.getByTestId('commit-btn')).toBeDisabled();
});

/** Builds `b h w -> h (b w)` on merge-02 without committing. */
async function buildMerge02(page: Page) {
  await place(page, 'h');
  await place(page, 'b');
  await page.getByTestId('chip-w').click();
  const b = page.getByTestId('out-chip-b');
  const box = await b.boundingBox();
  if (!box) throw new Error('out-chip-b has no box');
  await b.click({ position: { x: box.width * 0.8, y: box.height / 2 } });
}

/** The live result's heading (the puzzle note also says "your result"). */
const resultHeading = (page: Page) =>
  page.getByRole('heading', { name: /^Your result/ });

test('puzzle levels hide the live result', async ({ page }) => {
  await page.goto('/#/level/merge-02');
  await buildMerge02(page);
  await expect(page.getByTestId('code-line')).toContainText(
    "rearrange(x, 'b h w -> h (b w)')",
  );
  await expect(resultHeading(page)).toHaveCount(0);
  await expect(page.getByTestId('match-indicator')).toHaveCount(0);
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('stars')).toHaveText('★★★');
  await expect(page.getByTestId('solved-banner')).toContainText(
    'Solved in 1 commit (par 1)',
  );
});

test('puzzle levels say when your result shows', async ({ page }) => {
  await page.goto('/#/level/order-02');
  await expect(page.getByTestId('puzzle-note')).toHaveText(
    'Puzzle: your result shows when you commit.',
  );
  // A learning level shows the result itself, so it needs no note.
  await page.goto('/#/level/order-01');
  await expect(resultHeading(page)).toBeVisible();
  await expect(page.getByTestId('puzzle-note')).toHaveCount(0);
});

test('a puzzle level still shows an error', async ({ page }) => {
  await page.goto('/#/level/images-05');
  await page.getByTestId('op-tab-repeat').click();
  for (const id of ['b', 'h', 'w']) await place(page, id);
  // 6 × 8 × 8 pixels, times 8 × 8 × 8 copies, is past the element limit.
  await page.getByTestId('new-axis-size').fill('8');
  for (let i = 0; i < 3; i++) await page.getByTestId('new-axis-btn').click();
  await expect(page.getByTestId('match-indicator')).toHaveText(
    'The result would have 196608 elements, more than the limit of 100000.',
  );
  await expect(page.getByTestId('puzzle-note')).toBeVisible();
  await expect(page.getByTestId('commit-btn')).toBeDisabled();
});

test('learning levels show the live result', async ({ page }) => {
  await page.goto('/#/level/merge-01');
  await place(page, 'h');
  await page.getByTestId('chip-w').click();
  const h = page.getByTestId('out-chip-h');
  const box = await h.boundingBox();
  if (!box) throw new Error('out-chip-h has no box');
  await h.click({ position: { x: box.width * 0.8, y: box.height / 2 } });
  await expect(page.getByTestId('code-line')).toContainText('(h w)');
  await expect(page.getByTestId('match-indicator')).toHaveText(
    'Matches the target',
  );
});

test('every commit counts', async ({ page }) => {
  await page.goto('/#/level/merge-02');
  await place(page, 'h');
  await place(page, 'b');
  await place(page, 'w');
  await page.getByTestId('commit-btn').click();
  await page.getByTestId('undo-btn').click();
  await buildMerge02(page);
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('stars')).toHaveText('★★☆');
  await expect(page.getByTestId('solved-banner')).toContainText(
    'Solved in 2 commits (par 1)',
  );
  await expect(page.getByTestId('step-count')).toHaveText('Commits: 2 · par 1');
});

test('a wrong step can be undone', async ({ page }) => {
  await page.goto('/#/level/order-01');
  await place(page, 'h');
  await place(page, 'b');
  await place(page, 'w');
  await expect(page.getByTestId('match-indicator')).toHaveText(
    "Doesn't match the target yet",
  );
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('step-count')).toHaveText('Commits: 1 · par 1');
  await expect(page.getByText('After step 1 · shape (3, 2, 4)')).toBeVisible();

  await page.getByTestId('undo-btn').click();
  await expect(page.getByTestId('step-count')).toHaveText('Commits: 1 · par 1');
  await expect(page.getByText('Start · shape (2, 3, 4)')).toBeVisible();
  await expect(page.getByTestId('chip-b')).toBeVisible();
});

test('drag and drop places a chip', async ({ page }) => {
  await page.goto('/#/level/merge-02');
  await page.getByTestId('chip-h').dragTo(page.getByTestId('output-zone'));
  await expect(
    page.getByTestId('output-zone').getByTestId('out-chip-h'),
  ).toBeVisible();
  await expect(page.getByTestId('chip-h')).toHaveCount(0);
});

/** Keyboard: focus an element and press a key, as Tab and Enter would. */
async function press(page: Page, testid: string, key = 'Enter') {
  await page.getByTestId(testid).focus();
  await page.keyboard.press(key);
}

test('keyboard places chips in the output zone and in a gap', async ({
  page,
}) => {
  await page.goto('/#/level/merge-02');
  await press(page, 'chip-h');
  await press(page, 'output-zone');
  await expect(page.getByTestId('out-chip-h')).toBeVisible();

  await press(page, 'chip-b');
  const gap0 = page.getByRole('button', {
    name: 'Insert a new group at position 1',
  });
  await gap0.focus();
  await page.keyboard.press('Space');
  await press(page, 'chip-w');
  await press(page, 'output-zone');
  await expect(page.getByTestId('code-line')).toHaveText(
    "rearrange(x, 'b h w -> b h w')",
  );
});

test('keyboard merges after an output chip', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  await place(page, 'w');
  await press(page, 'chip-h');
  await press(page, 'out-chip-w');
  await expect(page.getByTestId('code-line')).toHaveText(
    "rearrange(x, 'h w -> (w h)')",
  );
});

test('progress survives reload', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  await place(page, 'w');
  await place(page, 'h');
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();

  await page.goto('/#/');
  await page.reload();
  // The stars sit next to the link, in the same list item.
  const item = page.getByTestId('level-link-shapes-01').locator('..');
  await expect(item).toContainText('★★★');
});

test('a split shows its parts and errors inline', async ({ page }) => {
  await page.goto('/#/level/order-01');
  await page.getByTestId('split-btn-w').click();
  await page.getByTestId('split-size-0').fill('3');
  await page.getByTestId('split-ok').click();
  await expect(page.getByTestId('split-error')).toHaveText(
    "w has size 4, which can't split into 3 × something.",
  );

  await page.getByTestId('split-size-0').fill('2');
  await page.getByTestId('split-ok').click();
  await expect(page.getByTestId('chip-w1')).toContainText('2');
  await expect(page.getByTestId('chip-w2')).toContainText('2');
  for (const id of ['b', 'h', 'w1', 'w2']) await place(page, id);
  await expect(page.getByTestId('code-line')).toHaveText(
    "rearrange(x, 'b h (w1 w2) -> b h w1 w2', w1=2)",
  );

  await page.getByTestId('split-btn-w').click();
  await page.getByTestId('unsplit-btn').click();
  await expect(page.getByTestId('chip-w')).toBeVisible();
  await expect(page.getByTestId('out-chip-w1')).toHaveCount(0);
});

test('Escape closes the split dialog', async ({ page }) => {
  await page.goto('/#/level/split-01');
  await page.getByTestId('split-btn-i').click();
  await expect(page.getByTestId('split-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('split-dialog')).toHaveCount(0);
  // Also while typing in it, and nothing is split.
  await page.getByTestId('split-btn-i').click();
  await page.getByTestId('split-size-0').fill('2');
  await page.getByTestId('split-size-0').press('Escape');
  await expect(page.getByTestId('split-dialog')).toHaveCount(0);
  await expect(page.getByTestId('chip-i')).toBeVisible();
});

test('an incomplete step says so once', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  await expect(page.getByText('Place every axis in the output.')).toHaveCount(
    1,
  );
  await expect(page.getByTestId('match-indicator')).toHaveCount(0);
  await place(page, 'w');
  await place(page, 'h');
  await expect(page.getByTestId('match-indicator')).toHaveText(
    'Matches the target',
  );
});

test('long tile values stay inside their tiles', async ({ page }) => {
  await page.goto('/#/level/multi-01');
  await page.getByTestId('op-tab-reduce').click();
  await place(page, 'h', 'bin');
  await place(page, 'w');
  const tiles = page.getByTestId('tensor-panel').nth(2).getByTestId('tile');
  await expect(tiles).toHaveText(['7', '4.67', '8', '6.33']);
  // How far each tile's text sticks out past the tile, in px.
  const spill = await tiles.evaluateAll((els) =>
    els.map((el) => {
      const text = document.createRange();
      text.selectNodeContents(el);
      return text.getBoundingClientRect().width - el.clientWidth;
    }),
  );
  for (const px of spill) expect(px).toBeLessThanOrEqual(0);
});

test('the map reads out the stars of each level', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  await place(page, 'w');
  await place(page, 'h');
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await page.goto('/#/');
  const stars = (id: string, name: string) =>
    page.getByTestId(`level-link-${id}`).getByRole('img', { name });
  await expect(stars('shapes-01', '3 of 3 stars')).toBeVisible();
  await expect(stars('shapes-02', 'not solved yet')).toBeVisible();
});

test('drag shows placement hints', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  const workspace = page.locator('.workspace');
  await expect(workspace).not.toHaveClass(/placing/);

  // The mouse can't scroll: bring the chip and the zone into one viewport.
  await page.getByTestId('output-zone').scrollIntoViewIfNeeded();
  const box = await page.getByTestId('chip-h').boundingBox();
  if (!box) throw new Error('chip-h has no box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2, {
    steps: 4,
  });
  await expect(workspace).toHaveClass(/placing/);

  const zone = await page.getByTestId('output-zone').boundingBox();
  if (!zone) throw new Error('output-zone has no box');
  await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  await expect(workspace).not.toHaveClass(/placing/);
  await expect(page.getByTestId('out-chip-h')).toBeVisible();
});

test('splitting clears the selection', async ({ page }) => {
  await page.goto('/#/level/merge-02');
  const workspace = page.locator('.workspace');
  await page.getByTestId('chip-w').click();
  await expect(workspace).toHaveClass(/placing/);

  await page.getByTestId('split-btn-w').click();
  await page.getByTestId('split-size-0').fill('2');
  await page.getByTestId('split-ok').click();
  await expect(page.getByTestId('chip-w1')).toBeVisible();
  await expect(workspace).not.toHaveClass(/placing/);
});
