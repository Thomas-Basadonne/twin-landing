import { mkdirSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const viewports = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
];
const POSITIONS = [0, 0.7, 1.3, 2.25, 3.25, 4.3, 5];

async function sceneSettled(page: Page) {
  await page.waitForFunction(
    () => ['ready', 'fallback'].includes(document.documentElement.dataset.scene ?? ''),
    null,
    { timeout: 30_000 },
  );
}

async function scrollStory(page: Page, s: number) {
  await page.evaluate((s) => {
    const story = document.querySelector('.story') as HTMLElement;
    const first = story.firstElementChild as HTMLElement;
    window.scrollTo(0, story.getBoundingClientRect().top + window.scrollY + s * first.offsetHeight);
  }, s);
}

for (const viewport of viewports) {
  test(`walks the whole story at ${viewport.width}px without overflow or errors`, async ({
    page,
  }) => {
    // CI renders WebGL on the CPU (SwiftShader); a full-HD walk with screenshots needs more time
    // there than on a GPU. This test checks layout and errors, not frame time.
    test.setTimeout(process.env.CI ? 300_000 : 120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize(viewport);
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('has a twin.');
    await sceneSettled(page);
    const out = `visual-review/${viewport.width}`;
    mkdirSync(out, { recursive: true });
    const overflow: Array<{ at: string; width: number }> = [];
    const check = async (at: string) => {
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      if (width > 0) overflow.push({ at, width });
      await page.screenshot({ path: `${out}/${at}.png` });
    };
    for (const s of POSITIONS) {
      await scrollStory(page, s);
      await page.waitForTimeout(350);
      await check(`story-${s}`);
    }
    for (const id of ['explore', 'engine', 'limits']) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await check(id);
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await check('close');
    writeFileSync(`${out}/record.json`, JSON.stringify({ viewport, overflow, errors }, null, 2));
    expect(overflow).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('the scene renders when WebGL2 exists, and the page says which path it took', async ({
  page,
}) => {
  await page.goto('./');
  await sceneSettled(page);
  const webgl2 = await page.evaluate(
    () => document.createElement('canvas').getContext('webgl2') !== null,
  );
  await expect(page.locator('html')).toHaveAttribute('data-scene', webgl2 ? 'ready' : 'fallback');
  // This suite forces SwiftShader: a CPU rasterizer must get the constrained tier.
  if (webgl2) await expect(page.locator('html')).toHaveAttribute('data-quality', 'constrained');
});

test('explore opens on Catalog, then search, selection and impact work', async ({ page }) => {
  await page.goto('./');
  await sceneSettled(page);
  await scrollStory(page, 5);
  await page.locator('#explore').scrollIntoViewIfNeeded();
  const inspector = page.getByLabel('Twin inspector');
  await expect(inspector.getByRole('heading', { name: 'Catalog', exact: true })).toBeVisible();
  await expect(
    inspector.getByText(/final class Catalog implements CatalogInterface/),
  ).toBeVisible();
  await inspector.getByLabel('Find a symbol').fill('CatalogPlugin');
  await inspector
    .getByRole('button', { name: /^CatalogPlugin/ })
    .first()
    .click();
  await expect(
    inspector.getByRole('heading', { name: 'CatalogPlugin', exact: true }),
  ).toBeVisible();
  await inspector.getByRole('button', { name: 'Trace potential impact' }).click();
  await expect(inspector.getByText(/potential dependent/)).toBeVisible();
});

test('explore: the twin turns under a drag and a hovered node shows its name and relations', async ({
  page,
}) => {
  await page.goto('./?debug');
  await sceneSettled(page);
  test.skip(
    (await page.locator('html').getAttribute('data-scene')) !== 'ready',
    'needs WebGL to interact with the scene',
  );
  await scrollStory(page, 5);
  await page.locator('#explore').scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);

  type Stage = {
    project: (n: number) => { x: number; y: number; visible: boolean };
    debug: () => { camera: number[] };
  };
  // A visible node whose screen position really reaches the canvas (not the copy or the panel).
  const target = await page.evaluate(() => {
    const stage = (window as unknown as { __twin: Stage }).__twin;
    for (let i = 0; i < 400; i += 1) {
      let p: { x: number; y: number; visible: boolean };
      try {
        p = stage.project(i);
      } catch {
        break;
      }
      if (!p.visible) continue;
      if (p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight) continue;
      if (document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS') return { i, x: p.x, y: p.y };
    }
    return null;
  });
  expect(target, 'a node reachable by the pointer').not.toBeNull();
  if (!target) return;

  await page.mouse.move(target.x, target.y);
  const label = page.locator('.stage-label--hover');
  await expect(label).toBeVisible();
  await expect(label.locator('strong')).not.toBeEmpty();
  await expect(label.locator('.hover__rel').first()).toBeVisible();

  const before = await page.evaluate(
    () => (window as unknown as { __twin: Stage }).__twin.debug().camera,
  );
  await page.mouse.move(target.x - 140, target.y + 40);
  await page.mouse.down();
  await page.mouse.move(target.x + 60, target.y - 10, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = await page.evaluate(
    () => (window as unknown as { __twin: Stage }).__twin.debug().camera,
  );
  expect(Math.hypot(after[0] - before[0], after[2] - before[2])).toBeGreaterThan(0.5);
});

test('the inspector stays docked inside the viewport and scrolls on its own', async ({ page }) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('./');
    await sceneSettled(page);
    await scrollStory(page, 5);
    await page.locator('#explore').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(500);
    const inspector = page.getByLabel('Twin inspector');
    await expect(inspector.getByRole('heading', { name: 'Catalog', exact: true })).toBeVisible();
    const box = await inspector.boundingBox();
    expect(box).not.toBeNull();
    if (!box) continue;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
    const body = inspector.locator('.inspector__body');
    const overflowX = await body.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflowX).toBeLessThanOrEqual(0);
    const pageBefore = await page.evaluate(() => window.scrollY);
    await body.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    expect(await body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(pageBefore);
  }
});

test('English by default; Italian on request, remembered and linkable', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('has a twin.');

  await page.getByRole('button', { name: /Italiano/ }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ha un twin.');
  await expect(page).toHaveTitle(/il tuo codice ha un twin/);
  await expect(page).toHaveURL(/\?lang=it/);
  await expect(page.getByLabel('Cerca un simbolo')).toBeAttached();
  await sceneSettled(page);
  if ((await page.locator('html').getAttribute('data-scene')) === 'ready') {
    await expect(page.locator('.scene__labels')).toContainText('sotto il vetro');
  }

  // The choice survives a reload without the parameter, and a ?lang=en link wins over it.
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  await page.goto('./?lang=en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: /English/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('the page stays usable when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type.startsWith('webgl')) return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...args);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-scene', 'fallback');
  await expect(page.locator('.scene__still')).toBeVisible();
  await page.locator('#explore').scrollIntoViewIfNeeded();
  await page.getByLabel('Find a symbol').fill('acmeCatalog');
  await expect(page.getByRole('button', { name: /acmeCatalog/ }).first()).toBeVisible();
});

test('keyboard reaches the skip link first', async ({ page }) => {
  await page.goto('./');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
});

test('no serious or critical accessibility violations on the first screen and explore', async ({
  page,
}) => {
  await page.goto('./');
  await sceneSettled(page);
  const first = await new AxeBuilder({ page }).analyze();
  await page.locator('#explore').scrollIntoViewIfNeeded();
  const explore = await new AxeBuilder({ page }).include('#explore').analyze();
  const serious = [...first.violations, ...explore.violations].filter((v) =>
    ['serious', 'critical'].includes(v.impact ?? ''),
  );
  expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
