import { expect, test, type Locator } from '@playwright/test';

/** The layers of a computed box-shadow (commas inside rgba() don't split). */
const layers = (shadow: string) => shadow.split(/,(?![^(]*\))/);
const style = (el: Locator, prop: string) =>
  el.evaluate((node, p) => getComputedStyle(node).getPropertyValue(p), prop);

test('the tile title links home on every page', async ({ page }) => {
  for (const route of ['/#/about', '/#/level/shapes-01']) {
    await page.goto(route);
    const title = page.getByTestId('title-tiles');
    await expect(title).toHaveAttribute('href', '#/');
    await expect(title).toHaveAttribute('aria-label', 'einops.game');
    await expect(title.getByTestId('title-tile')).toHaveText([
      'e',
      'i',
      'n',
      'o',
      'p',
      's',
    ]);
    await title.click();
    await expect(page.getByTestId('level-link-shapes-01')).toBeVisible();
  }
});

test('course map shows mode and chapter color', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('level-mode-shapes-01')).toHaveText('Learn');
  await expect(page.getByTestId('level-mode-merge-02')).toHaveText('Puzzle');
  await expect(page.getByTestId('chapter-shapes')).toHaveAttribute(
    'data-op',
    'rearrange',
  );
});

test('the display font ships with the site', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await expect(page.getByTestId('title-tiles')).toBeVisible();
  const font = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      check: document.fonts.check('600 16px "Fredoka Variable"'),
      loaded: [...document.fonts].some(
        (f) =>
          f.family.replace(/"/g, '') === 'Fredoka Variable' &&
          f.status === 'loaded',
      ),
    };
  });
  expect(font).toEqual({ check: true, loaded: true });
  const origin = new URL(page.url()).origin;
  const offsite = urls.filter(
    (u) => !u.startsWith('data:') && new URL(u).origin !== origin,
  );
  expect(offsite).toEqual([]);
});

test('pieces are shaded inside, containers are flat', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  for (const id of ['chip-h', 'commit-btn', 'op-tab-rearrange']) {
    const shadow = await style(page.getByTestId(id), 'box-shadow');
    expect(shadow, id).not.toBe('none');
    for (const layer of layers(shadow)) expect(layer, id).toContain('inset');
  }
  const panels = await page.getByTestId('tensor-panel').all();
  expect(panels.length).toBeGreaterThanOrEqual(2);
  for (const el of [...panels, page.getByTestId('workspace')]) {
    expect(await style(el, 'box-shadow')).toBe('none');
  }
});

test('reduced motion turns animation off', async ({ page }) => {
  await page.goto('/');
  const tile = page.getByTestId('title-tile').first();
  await expect(tile).toBeVisible();
  // The tiles do animate without the preference.
  expect(await style(tile, 'animation-name')).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await style(tile, 'animation-name')).toBe('none');
});

test('keyboard focus is visible', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  const chip = page.getByTestId('chip-h');
  await expect(chip).toBeVisible();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    if (await chip.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(chip).toBeFocused();
  expect(await style(chip, 'outline-style')).not.toBe('none');
});

test('a dragged chip keeps its color', async ({ page }) => {
  // The ghost lives in <body>, outside the workspace that sets the op colors.
  await page.goto('/#/level/shapes-01');
  const chip = page.getByTestId('chip-h');
  await chip.scrollIntoViewIfNeeded(); // the mouse can't scroll
  const box = await chip.boundingBox();
  if (!box) throw new Error('chip-h has no box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, {
    steps: 4,
  });
  const ghost = page.locator('body > button[aria-hidden="true"]');
  await expect(ghost).toHaveCount(1);
  for (const prop of ['background-color', 'color']) {
    expect(await style(ghost, prop), prop).toBe(await style(chip, prop));
  }
  await page.mouse.up();
});

test('incomplete step shows plain text, not code', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  const line = page.getByTestId('code-line');
  await expect(line).toBeVisible();
  expect(await style(line, 'font-family')).not.toMatch(/mono|menlo/i);
  await expect(
    page.getByText('code:', { exact: true }).filter({ visible: true }),
  ).toHaveCount(0);
});

test('complete step shows the code bar', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  for (const id of ['w', 'h']) {
    await page.getByTestId(`chip-${id}`).click();
    await page.getByTestId('output-zone').click();
  }
  const line = page.getByTestId('code-line');
  await expect(line).toHaveText("rearrange(x, 'h w -> w h')");
  expect(await style(line, 'font-family')).toMatch(/monospace/);
  expect(await style(line, 'background-color')).toBe('rgb(31, 42, 85)');
});

test('selection ring is inside the chip', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  const chip = page.getByTestId('chip-h');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  const shadow = layers(await style(chip, 'box-shadow'));
  for (const layer of shadow) expect(layer).toContain('inset');
  expect(shadow.some((l) => l.includes('rgb(255, 200, 61)'))).toBe(true);
  // A mouse click gives no keyboard focus, so there is no outline ring.
  expect(await chip.evaluate((el) => el.matches(':focus-visible'))).toBe(false);
  expect(await style(chip, 'outline-style')).toBe('none');
});
