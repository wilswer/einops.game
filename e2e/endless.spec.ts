import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

interface Entry {
  difficulty: string;
  seed: string;
  solution: { op: string; pattern: string }[];
}
const entries: Entry[] = JSON.parse(
  fs.readFileSync(
    new URL('../fixtures/endless-verified.json', import.meta.url),
    'utf8',
  ),
);

// A one-step reorder: the output is the input's axes in another order, so the
// puzzle is solved by placing chips alone.
const reorder = entries.find(
  (e) =>
    e.difficulty === 'easy' &&
    e.solution.length === 1 &&
    e.solution[0].op === 'rearrange' &&
    !e.solution[0].pattern.includes('('),
);
if (!reorder) throw new Error('no easy reorder in the fixture');
const outOrder = reorder.solution[0].pattern.split('->')[1].trim().split(' ');
const url = '/#/endless/easy/' + reorder.seed;

async function solveReorder(page: Page) {
  for (const name of outOrder) {
    await page.getByTestId(`chip-${name}`).click();
    await page.getByTestId('output-zone').click();
  }
  await page.getByTestId('commit-btn').click();
}

/** The live result's heading (the puzzle note also says "your result"). */
const resultHeading = (page: Page) =>
  page.getByRole('heading', { name: /^Your result/ });

test('the course map opens endless practice', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('endless-link').click();
  await expect(page).toHaveURL(/#\/endless\/easy\/[0-9a-z]{6}$/);
  await expect(page.getByTestId('endless-header')).toContainText(
    'Easy · 0 solved',
  );
});

test('solves a puzzle and counts it', async ({ page }) => {
  await page.goto(url);
  await solveReorder(page);
  await expect(page.getByTestId('solved-banner')).toContainText(
    'Solved in 1 commit',
  );
  await expect(page.getByTestId('stars')).toHaveCount(0);
  await expect(page.getByTestId('endless-header')).toContainText('1 solved');
  expect(
    await page.evaluate(() => localStorage.getItem('einops.game/progress/v1')),
  ).toBeNull();
  const before = page.url();
  await page.getByTestId('next-btn').click();
  await expect(page).not.toHaveURL(before);
  await expect(page.getByTestId('solved-banner')).toHaveCount(0);
  await expect(page.getByTestId('endless-header')).toContainText('1 solved');
});

test('show result lasts for this puzzle only', async ({ page }) => {
  await page.goto(url);
  await expect(resultHeading(page)).toHaveCount(0);
  await page.getByTestId('show-result-btn').click();
  await expect(resultHeading(page)).toBeVisible();
  await page.getByTestId('new-puzzle-btn').click();
  await expect(resultHeading(page)).toHaveCount(0);
  await expect(page.getByTestId('show-result-btn')).toBeVisible();
});

test('New puzzle mid-build gives a fresh builder, answer hidden', async ({
  page,
}) => {
  await page.goto(url);
  await page.getByTestId('show-answer-btn').click();
  await page.getByTestId(`chip-${outOrder[0]}`).click();
  await page.getByTestId('output-zone').click();
  await expect(page.getByTestId(`out-chip-${outOrder[0]}`)).toBeVisible();
  await page.getByTestId('new-puzzle-btn').click();
  await expect(page).not.toHaveURL(new RegExp(`${url}$`));
  await expect(page.getByTestId('answer')).toHaveCount(0);
  await expect(page.getByTestId('show-answer-btn')).toBeVisible();
  await expect(
    page.getByTestId('output-zone').locator('[data-testid^="out-chip-"]'),
  ).toHaveCount(0);
});

test('a click on the current difficulty keeps the build', async ({ page }) => {
  await page.goto(url);
  await page.getByTestId(`chip-${outOrder[0]}`).click();
  await page.getByTestId('output-zone').click();
  await expect(page.getByTestId(`out-chip-${outOrder[0]}`)).toBeVisible();
  await page.getByTestId('difficulty-easy').click();
  await expect(page).toHaveURL(new RegExp(`${url}$`));
  await expect(page.getByTestId(`out-chip-${outOrder[0]}`)).toBeVisible();
});

test('Back from the bare route lands on the map', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('endless-link').click();
  await expect(page).toHaveURL(/#\/endless\/easy\/[0-9a-z]{6}$/);
  await page.goBack();
  await expect(page.getByTestId('endless-link')).toBeVisible();
});

test('the route remembers the last difficulty', async ({ page }) => {
  await page.goto(url);
  await page.getByTestId('difficulty-hard').click();
  await expect(page).toHaveURL(/#\/endless\/hard\/[0-9a-z]{6}$/);
  await page.getByRole('link', { name: '← Course map' }).click();
  await page.getByTestId('endless-link').click();
  await expect(page).toHaveURL(/#\/endless\/hard\/[0-9a-z]{6}$/);
});

test("show answer shows the solution, and the puzzle doesn't count", async ({
  page,
}) => {
  await page.goto(url);
  await page.getByTestId('show-answer-btn').click();
  await expect(page.getByTestId('answer')).toHaveText(
    `Answer: rearrange(x, '${reorder.solution[0].pattern}')`,
  );
  await solveReorder(page);
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('endless-header')).toContainText('0 solved');
});

test('a puzzle whose answer was shown never counts, even after Back', async ({
  page,
}) => {
  await page.goto(url);
  const target = page.getByTestId('tensor-panel').nth(1);
  const saved = (await target.textContent()) ?? '';
  await page.getByTestId('show-answer-btn').click();
  await page.getByTestId('new-puzzle-btn').click();
  await expect(page).not.toHaveURL(new RegExp(`${url}$`));
  await page.getByTestId('show-answer-btn').waitFor();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${url}$`));
  await expect(page.getByTestId('tensor-panel').nth(1)).toHaveText(saved);
  await solveReorder(page);
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  await expect(page.getByTestId('endless-header')).toContainText('0 solved');
});

test('the difficulty switch starts a puzzle at that difficulty', async ({
  page,
}) => {
  await page.goto(url);
  await page.getByTestId('difficulty-hard').click();
  await expect(page).toHaveURL(/#\/endless\/hard\/[0-9a-z]{6}$/);
  await expect(page.getByTestId('difficulty-hard')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('endless-header')).toContainText('Hard');
});

test('Back brings the same puzzle back, reset', async ({ page }) => {
  await page.goto(url);
  const target = page.getByTestId('tensor-panel').nth(1);
  const saved = (await target.textContent()) ?? '';
  expect(saved).not.toBe('');
  await page.getByTestId('show-result-btn').click();
  await page.getByTestId('new-puzzle-btn').click();
  // Let the new puzzle show first: App reads the live hash on each
  // hashchange, so a Back before the page has left this puzzle looks like no
  // change at all.
  await expect(page).not.toHaveURL(new RegExp(`${url}$`));
  await page.getByTestId('show-result-btn').waitFor();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${url}$`));
  await expect(page.getByTestId('tensor-panel').nth(1)).toHaveText(saved);
  await expect(page.getByTestId('show-result-btn')).toBeVisible();
});

test('bad puzzle URLs show not found', async ({ page }) => {
  await page.goto('/#/endless/easy/K3X9');
  await expect(
    page.getByRole('heading', { name: 'Page not found' }),
  ).toBeVisible();
});
