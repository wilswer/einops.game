import { expect, test } from '@playwright/test';

const SENTENCE = 'Unofficial fan project, not affiliated with einops.';

async function expectFooter(page: import('@playwright/test').Page) {
  const footer = page.locator('footer');
  await expect(footer).toContainText(SENTENCE);
  await expect(
    footer.getByRole('link', { name: 'einops on GitHub' }),
  ).toHaveAttribute('href', 'https://github.com/arogozhnikov/einops');
  await expect(
    footer.getByRole('link', { name: 'einops docs' }),
  ).toHaveAttribute('href', 'https://einops.rocks');
}

test('home shows the course and chapter', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('einops basics').first()).toBeVisible();
  await expect(page.getByText('Shapes and axes')).toBeVisible();
  await expect(page.getByTestId('level-link-shapes-01')).toBeVisible();
  await expectFooter(page);
});

test('level page shows header, start and target shapes', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  await expect(page.getByTestId('level-header')).toHaveText(
    'einops basics · Chapter 0: Shapes and axes · Level 1 · par 1',
  );
  await expect(page.getByText('Start · shape (2, 3)')).toBeVisible();
  await expect(page.getByText('Target · shape (3, 2)')).toBeVisible();
  await expectFooter(page);
});

test('about page has the repo and docs links', async ({ page }) => {
  await page.goto('/#/about');
  await expect(
    page.getByText('einops is by Alex Rogozhnikov (MIT license)'),
  ).toBeVisible();
  const main = page.locator('main');
  await expect(
    main.getByRole('link', { name: 'einops on GitHub' }),
  ).toHaveAttribute('href', 'https://github.com/arogozhnikov/einops');
  await expect(main.getByRole('link', { name: 'einops docs' })).toHaveAttribute(
    'href',
    'https://einops.rocks',
  );
  await expectFooter(page);
});
