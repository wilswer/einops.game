import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';

// Runs in the phone project only (iPhone 13: 390 px wide, touch).

interface CourseFile {
  chapters: { title: string; levels: string[] }[];
}
const course: CourseFile = JSON.parse(
  fs.readFileSync(
    new URL(
      '../src/content/courses/einops-basics/course.json',
      import.meta.url,
    ),
    'utf8',
  ),
);
const levels = course.chapters.flatMap((chapter, ci) =>
  chapter.levels.map((id, li) => ({
    id,
    header: `Chapter ${ci}: ${chapter.title} · Level ${li + 1}`,
  })),
);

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
// A one-step reorder: solved by placing chips alone.
const reorder = entries.find(
  (e) =>
    e.difficulty === 'easy' &&
    e.solution.length === 1 &&
    e.solution[0].op === 'rearrange' &&
    !e.solution[0].pattern.includes('('),
);
if (!reorder) throw new Error('no easy reorder in the fixture');
const outOrder = reorder.solution[0].pattern.split('->')[1].trim().split(' ');

/** How far the page sticks out past the screen's right edge, in px. */
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function openLevel(page: Page, level: (typeof levels)[number]) {
  await page.goto(`/#/level/${level.id}`);
  await expect(page.getByTestId('level-header')).toContainText(level.header);
}

async function center(el: Locator) {
  const box = await el.boundingBox();
  if (!box) throw new Error('no box');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('no level scrolls sideways', async ({ page }) => {
  expect(levels.length).toBeGreaterThan(0);
  for (const level of levels) {
    await openLevel(page, level);
    expect(await sideways(page), level.id).toBeLessThanOrEqual(0);
  }
});

test('hints never push the page sideways', async ({ page }) => {
  for (const level of levels) {
    await openLevel(page, level);
    const btn = page.getByTestId('hint-btn');
    while (await btn.count()) await btn.click();
    expect(await sideways(page), level.id).toBeLessThanOrEqual(0);
  }
});

test('small pixel images draw larger', async ({ page }) => {
  await page.goto('/#/level/images-05');
  const target = page
    .getByTestId('tensor-panel')
    .nth(1)
    .getByTestId('tensor-view');
  const box = await target.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(96);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test('the target stays in view while building', async ({ page }) => {
  await page.goto('/#/level/merge-02');
  const mini = page.getByTestId('target-mini');
  // While the full target is on screen, there is no copy.
  await expect(page.getByTestId('tensor-panel').nth(1)).toBeInViewport();
  await expect(mini).toBeHidden();
  await page.getByTestId('workspace').scrollIntoViewIfNeeded();
  await expect(mini).toBeInViewport();
  // The copy is the target: the same tiles.
  const tiles = (el: Locator) => el.getByTestId('tile').allTextContents();
  expect(await tiles(mini)).toEqual(
    await tiles(page.getByTestId('tensor-panel').nth(1)),
  );
  // It stands apart from the white workspace card it covers, and stays flat.
  const look = await mini.evaluate((el) => {
    const style = getComputedStyle(el);
    return { background: style.backgroundColor, shadow: style.boxShadow };
  });
  expect(look.background).not.toBe('rgb(255, 255, 255)');
  expect(look.shadow).toBe('none');
});

test('the course map lists levels in one full-width column', async ({
  page,
}) => {
  await page.goto('/');
  const links = page.locator('[data-testid^="level-link-"]');
  await expect(links).toHaveCount(levels.length);
  // How much narrower each level block is than its chapter's list, in px.
  const short = await links.evaluateAll((els) =>
    els.map(
      (el) => el.closest('ul')!.clientWidth - el.getBoundingClientRect().width,
    ),
  );
  for (const px of short) expect(px).toBeLessThanOrEqual(1);
});

test('the target copy takes at most 30% of the screen', async ({ page }) => {
  for (const level of levels) {
    await openLevel(page, level);
    await page.getByTestId('workspace').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 200));
    const mini = page.getByTestId('target-mini');
    await expect(mini, level.id).toBeInViewport();
    const box = await mini.boundingBox();
    const screen = page.viewportSize()!;
    expect(box!.height, level.id).toBeLessThanOrEqual(0.3 * screen.height);
    expect(await sideways(page), level.id).toBeLessThanOrEqual(0);
  }
});

test('the target copy is not rendered above 600px', async ({ page }) => {
  await page.setViewportSize({ width: 601, height: 664 });
  await page.goto('/#/level/merge-02');
  await page.getByTestId('workspace').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200));
  await expect(page.getByTestId('target-mini')).toHaveCount(0);
});

test('tap to place solves shapes-01', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  await page.getByTestId('chip-w').tap();
  await page.getByTestId('output-zone').tap();
  await page.getByTestId('chip-h').tap();
  await page.getByTestId('output-zone').tap();
  await page.getByTestId('commit-btn').tap();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
  // The banner's link is as easy to tap as its button.
  for (const id of ['copy-btn', 'next-btn']) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box?.height, id).toBeGreaterThanOrEqual(44);
  }
  // On a line of their own, the buttons start at the left, under the stars.
  const stars = await page.getByTestId('stars').boundingBox();
  const copy = await page.getByTestId('copy-btn').boundingBox();
  expect(Math.abs(copy!.x - stars!.x)).toBeLessThanOrEqual(1);
});

test('a level opened from the map starts at its top', async ({ page }) => {
  await page.goto('/');
  // Low on the map: the tap scrolls the map down to the link.
  await page.getByTestId('level-link-repeat-01').tap();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Copy into columns' }),
  ).toBeInViewport();
});

test('next level starts at its top, intro in view', async ({ page }) => {
  await page.goto('/#/level/shapes-03');
  for (const id of ['w', 'h']) {
    await page.getByTestId(`chip-${id}`).tap();
    await page.getByTestId('output-zone').tap();
  }
  await page.getByTestId('commit-btn').tap();
  await page.getByTestId('next-btn').tap();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Swap the last two' }),
  ).toBeInViewport();
  await expect(page.getByTestId('intro-panel')).toBeInViewport();
});

test('touch drag places a chip', async ({ page }) => {
  await page.goto('/#/level/shapes-01');
  const chip = page.getByTestId('chip-h');
  const zone = page.getByTestId('output-zone');
  await zone.scrollIntoViewIfNeeded();
  // The browser pans a touch only where touch-action lets it.
  expect(await chip.evaluate((el) => getComputedStyle(el).touchAction)).toBe(
    'none',
  );
  const from = await center(chip);
  const to = await center(zone);
  const before = await page.evaluate(() => window.scrollY);
  // A touch pointer stays captured by the chip it started on.
  const touch = (type: string, at: { x: number; y: number }, buttons = 1) =>
    chip.dispatchEvent(type, {
      pointerType: 'touch',
      pointerId: 7,
      isPrimary: true,
      button: 0,
      buttons,
      clientX: at.x,
      clientY: at.y,
    });
  await touch('pointerdown', from);
  await touch('pointermove', { x: to.x - 30, y: to.y });
  await touch('pointermove', to);
  await touch('pointerup', to, 0);
  await expect(page.getByTestId('out-chip-h')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test('the page listens for touches, so taps after a drag still click', async ({
  page,
}) => {
  // iPhone Safari skips the first click on a button with no touch listener
  // after a touch drag on a chip. Playwright can't reproduce Safari's touch
  // handling, so this checks the fix is installed: one passive touchstart
  // listener on window, added when the app starts.
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { touchListeners: string[] }).touchListeners = seen;
    const add = window.addEventListener.bind(window);
    window.addEventListener = ((type: string, listener, options) => {
      if (type === 'touchstart') seen.push(JSON.stringify(options ?? null));
      return add(type, listener, options);
    }) as typeof window.addEventListener;
  });
  await page.goto('/#/level/shapes-01');
  await expect(page.getByTestId('chip-h')).toBeVisible();
  const seen = await page.evaluate(
    () => (window as unknown as { touchListeners: string[] }).touchListeners,
  );
  expect(seen).toContain('{"passive":true}');
});

test('tap targets are at least 44px tall', async ({ page }) => {
  await page.goto('/#/level/merge-02');
  await page.getByTestId('chip-h').tap();
  await page.getByTestId('output-zone').tap();
  const targets = page.locator(
    [
      '[data-testid^="chip-"]',
      '[data-testid^="out-chip-"]',
      '[data-testid^="op-tab-"]',
      '[data-testid="commit-btn"]',
      '[data-testid="undo-btn"]',
      '[data-testid="reset-btn"]',
      '[data-testid="hint-btn"]',
    ].join(', '),
  );
  const all = await targets.all();
  expect(all.length).toBeGreaterThanOrEqual(7);
  for (const el of all) {
    const id = await el.getAttribute('data-testid');
    const box = await el.boundingBox();
    expect(box?.height, id!).toBeGreaterThanOrEqual(44);
  }
  const back = page.getByRole('link', { name: '← Course map' });
  expect((await back.boundingBox())?.height).toBeGreaterThanOrEqual(44);
});

test('inputs are big enough that iOS does not zoom in', async ({ page }) => {
  // iOS zooms the page when an input with text under 16 px gets focus.
  const fontSize = (id: string) =>
    page
      .getByTestId(id)
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await page.goto('/#/level/split-01');
  await page.getByTestId('split-btn-i').tap();
  for (const id of ['split-name-0', 'split-size-0']) {
    expect(await fontSize(id), id).toBeGreaterThanOrEqual(16);
  }
  await page.goto('/#/level/repeat-01');
  expect(await fontSize('new-axis-size')).toBeGreaterThanOrEqual(16);
});

test("the map's endless link is a tap target", async ({ page }) => {
  await page.goto('/');
  const box = await page.getByTestId('endless-link').boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
});

test('endless practice plays by tapping', async ({ page }) => {
  await page.goto('/#/endless/easy/' + reorder.seed);
  for (const id of [
    'show-result-btn',
    'show-answer-btn',
    'new-puzzle-btn',
    'difficulty-easy',
    'difficulty-medium',
    'difficulty-hard',
  ]) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box?.height, id).toBeGreaterThanOrEqual(44);
  }
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  for (const name of outOrder) {
    await page.getByTestId(`chip-${name}`).tap();
    await page.getByTestId('output-zone').tap();
  }
  await page.getByTestId('commit-btn').tap();
  await expect(page.getByTestId('solved-banner')).toBeVisible();
});
