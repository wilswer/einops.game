import { expect, test, type Page } from '@playwright/test';

/** Click-to-place: select a tray chip, then click a target. */
async function place(page: Page, chip: string, target = 'output-zone') {
  await page.getByTestId(`chip-${chip}`).click();
  await page.getByTestId(target).click();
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
