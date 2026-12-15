import { expect, test, type Page } from '@playwright/test';

async function place(page: Page, chip: string, target = 'output-zone') {
  await page.getByTestId(`chip-${chip}`).click();
  await page.getByTestId(target).click();
}

/** Solves merge-02 by clicking. */
async function solveMerge02(page: Page) {
  await page.goto('/#/level/merge-02');
  await place(page, 'h');
  await place(page, 'b');
  await page.getByTestId('chip-w').click();
  const b = page.getByTestId('out-chip-b');
  const box = await b.boundingBox();
  if (!box) throw new Error('out-chip-b has no box');
  await b.click({ position: { x: box.width * 0.8, y: box.height / 2 } });
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
}

test("intro shows on a chapter's first level", async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  const panel = page.getByTestId('intro-panel');
  await expect(panel).toContainText('Welcome!');
  await page.getByTestId('intro-dismiss').click();
  await expect(panel).toHaveCount(0);
});

test('hints reveal one at a time and end with the answer', async ({ page }) => {
  await page.goto('/#/level/merge-02');
  const btn = page.getByTestId('hint-btn');
  await expect(btn).toHaveText('Show a hint');
  await btn.click();
  await expect(page.getByTestId('hint-text-0')).toBeVisible();
  await expect(page.getByTestId('hint-text-1')).toHaveCount(0);
  await expect(btn).toHaveText('Show another hint');
  await btn.click();
  await expect(page.getByTestId('hint-text-1')).toBeVisible();
  await btn.click();
  await expect(page.getByTestId('hint-text-2')).toHaveText(
    "Answer: rearrange(x, 'b h w -> h (b w)')",
  );
  await expect(btn).toHaveCount(0);
});

test('copy puts runnable Python on the clipboard', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await solveMerge02(page);
  await page.getByTestId('copy-btn').click();
  await expect(page.getByTestId('copy-btn')).toHaveText('Copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text.startsWith('import numpy as np')).toBe(true);
  expect(text).toContain("x = rearrange(x, 'b h w -> h (b w)')");
});

test('next goes to the following level', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  await place(page, 'w');
  await place(page, 'h');
  await page.getByTestId('commit-btn').click();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await page.getByTestId('next-btn').click();
  await expect(page).toHaveURL(/#\/level\/shapes-02$/);
});

test('a level opened from the map starts at its top', async ({ page }) => {
  await page.goto('/');
  // Low on the map: the click scrolls the map down to the link.
  await page.getByTestId('level-link-repeat-01').click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Copy into columns' }),
  ).toBeInViewport();
});

test('next level starts at its top, intro in view', async ({ page }) => {
  await page.goto('/#/level/shapes-03');
  await place(page, 'w');
  await place(page, 'h');
  await page.getByTestId('commit-btn').click();
  await page.getByTestId('next-btn').click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Swap the last two' }),
  ).toBeInViewport();
  await expect(page.getByTestId('intro-panel')).toBeInViewport();
});

test('unknown level', async ({ page }) => {
  await page.goto('/#/level/nope');
  await expect(page.getByText('Level not found')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Back to the course map' }),
  ).toHaveAttribute('href', '#/');
});
