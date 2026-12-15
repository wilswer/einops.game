import { expect, test, type Page } from '@playwright/test';

/** Click-to-place: select a tray chip, then click a target. */
async function place(page: Page, chip: string, target = 'output-zone') {
  await page.getByTestId(`chip-${chip}`).click();
  await page.getByTestId(target).click();
}

/** Click-to-place a chip on the right half of an output chip: merges after it. */
async function mergeAfter(page: Page, chip: string, onto: string) {
  await page.getByTestId(`chip-${chip}`).click();
  const target = page.getByTestId(`out-chip-${onto}`);
  const box = await target.boundingBox();
  if (!box) throw new Error(`out-chip-${onto} has no box`);
  await target.click({ position: { x: box.width * 0.8, y: box.height / 2 } });
}

test('a unit axis solves order-04', async ({ page }) => {
  await page.goto('/#/level/order-04');
  // The unit lands at the end of the output: add it first so it leads.
  await page.getByTestId('unit-btn').click();
  await place(page, 'h');
  await place(page, 'w');
  await expect(page.getByTestId('code-line')).toHaveText(
    "rearrange(x, 'h w -> 1 h w')",
  );
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('stars')).toHaveText('★★★');
});

test('an inferred split size solves split-02', async ({ page }) => {
  await page.goto('/#/level/split-02');
  await page.getByTestId('split-btn-i').click();
  await expect(page.getByTestId('split-size-0')).toHaveValue('');
  await page.getByTestId('split-size-1').fill('4');
  await page.getByTestId('split-ok').click();
  // The tray shows the size einops infers for the blank part.
  await expect(page.getByTestId('chip-i1')).toContainText('3');
  await expect(page.getByTestId('chip-i2')).toContainText('4');
  await place(page, 'i1');
  await place(page, 'i2');
  await expect(page.getByTestId('code-line')).toHaveText(
    "rearrange(x, '(i1 i2) -> i1 i2', i2=4)",
  );
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('stars')).toHaveText('★★★');
});

test('a reduce bin solves reduce-01', async ({ page }) => {
  await page.goto('/#/level/reduce-01');
  await page.getByTestId('reduction-sum').click();
  await expect(page.getByTestId('reduction-sum')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await place(page, 'w', 'bin');
  await expect(page.getByTestId('bin-chip-w')).toBeVisible();
  await place(page, 'h');
  await expect(page.getByTestId('code-line')).toHaveText(
    "reduce(x, 'h w -> h', 'sum')",
  );
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('stars')).toHaveText('★★★');
});

test('a new axis solves repeat-01', async ({ page }) => {
  await page.goto('/#/level/repeat-01');
  await page.getByTestId('new-axis-size').fill('2');
  // The new axis lands at the end of the output: place i first so it leads.
  await place(page, 'i');
  await page.getByTestId('new-axis-btn').click();
  await expect(page.getByTestId('out-chip-r')).toBeVisible();
  await expect(page.getByTestId('code-line')).toHaveText(
    "repeat(x, 'i -> i r', r=2)",
  );
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('stars')).toHaveText('★★★');
});

test('a pixel level solves images-01', async ({ page }) => {
  await page.goto('/#/level/images-01');
  // The start (six 8 × 8 letters) is drawn as pixels, not number tiles.
  const start = page.getByTestId('tensor-view').first();
  await expect(start.locator('.image > div')).toHaveCount(6 * 8 * 8);
  await expect(start.getByTestId('tile')).toHaveCount(0);
  await place(page, 'h');
  await place(page, 'b');
  await mergeAfter(page, 'w', 'b');
  await expect(page.getByTestId('code-line')).toHaveText(
    "rearrange(x, 'b h w -> h (b w)')",
  );
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('stars')).toHaveText('★★★');
});

test('pixel views say which values white and black stand for', async ({
  page,
}) => {
  const caption = (panel: number) =>
    page.getByTestId('tensor-panel').nth(panel).getByTestId('pixel-range');
  await page.goto('/#/level/images-05');
  await expect(caption(0)).toHaveText('white 0 · black 1');
  await expect(caption(1)).toHaveText('white 0 · black 0.83');
  // A sum draws the same picture as the target's mean, but not its range.
  await page.getByTestId('op-tab-reduce').click();
  await page.getByTestId('reduction-sum').click();
  await place(page, 'b', 'bin');
  await place(page, 'h');
  await place(page, 'w');
  await page.getByTestId('commit-btn').click();
  await expect(page.getByText('After step 1 · shape (8, 8)')).toBeVisible();
  await expect(caption(0)).toHaveText('white 0 · black 5');
  await expect(page.getByTestId('solved-banner')).toHaveCount(0);

  // The live result on a learning level has one too.
  await page.goto('/#/level/images-01');
  await place(page, 'h');
  await place(page, 'b');
  await mergeAfter(page, 'w', 'b');
  await expect(caption(2)).toHaveText('white 0 · black 1');
});

test('a two-step level solves multi-01', async ({ page }) => {
  await page.goto('/#/level/multi-01');
  await page.getByTestId('op-tab-reduce').click();
  await page.getByTestId('reduction-mean').click();
  await place(page, 'w', 'bin');
  await place(page, 'h');
  await expect(page.getByTestId('code-line')).toHaveText(
    "reduce(x, 'h w -> h', 'mean')",
  );
  await page.getByTestId('commit-btn').click();
  // The next step starts from the result: its only axis is h.
  await expect(page.getByText('After step 1 · shape (3,)')).toBeVisible();
  await expect(page.getByTestId('chip-h')).toBeVisible();
  await expect(page.getByTestId('chip-w')).toHaveCount(0);
  await page.getByTestId('op-tab-repeat').click();
  await page.getByTestId('new-axis-size').fill('4');
  // The new axis lands at the end of the output: place h first so it leads.
  await place(page, 'h');
  await page.getByTestId('new-axis-btn').click();
  await expect(page.getByTestId('code-line')).toHaveText(
    "repeat(x, 'h -> h r', r=4)",
  );
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('stars')).toHaveText('★★★');
  await expect(page.getByTestId('solved-banner')).toContainText(
    'Solved in 2 commits (par 2)',
  );
});

test('a multi-step answer chains its steps', async ({ page }) => {
  await page.goto('/#/level/multi-01');
  const btn = page.getByTestId('hint-btn');
  while (await btn.count()) await btn.click();
  // Three teaching hints, then the answer.
  const answer = page.getByTestId('hint-text-3');
  await expect(answer).toBeVisible();
  // innerText follows the rendered line breaks, so this checks the style too.
  expect(await answer.innerText()).toBe(
    [
      'Answer:',
      "x = reduce(x, 'h w -> h', 'mean')",
      "x = repeat(x, 'h -> h r', r=4)",
    ].join('\n'),
  );
});

test('small pixel images draw larger', async ({ page }) => {
  await page.goto('/#/level/images-05');
  const target = page
    .getByTestId('tensor-panel')
    .nth(1)
    .getByTestId('tensor-view');
  const box = await target.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(96);
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(sideways).toBeLessThanOrEqual(0);
});
