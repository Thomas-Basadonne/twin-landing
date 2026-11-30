// Real-GPU usability probe of the Twin inspector in Explore.
// Usage: node scripts/probe-inspector.mjs <outDir> [baseUrl] [WxH]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? '.local/shots/inspector';
const base = process.argv[3] ?? 'http://127.0.0.1:4173/';
const [width, height] = (process.argv[4] ?? '1440x900').split('x').map(Number);
const touch = width < 700;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal'] });
const page = await browser.newPage({
  viewport: { width, height },
  hasTouch: touch,
  isMobile: touch,
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(base);
await page.waitForFunction(() => document.documentElement.dataset.scene === 'ready');
await page.locator('#explore').scrollIntoViewIfNeeded();
await page.waitForTimeout(2000);
const panel = page.getByLabel('Twin inspector');
const box = async () => {
  const r = await panel.boundingBox();
  const s = await panel.evaluate((el) => ({
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  return { ...r, ...s, pageY: await page.evaluate(() => scrollY) };
};
const log = (step, data) => console.log(step, JSON.stringify(data));
log('arrive', await box());
await page.screenshot({ path: `${out}/${width}-1-arrive.png` });

// Wheel over the panel: does the panel scroll, or does the page run away?
if (!touch) {
  const b = await panel.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (let i = 0; i < 4; i += 1) await page.mouse.wheel(0, 240);
  await page.waitForTimeout(900);
  log('after-wheel', await box());
  await page.screenshot({ path: `${out}/${width}-2-wheel.png` });
  await page.locator('#explore').scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
}

await panel.getByLabel('Find a symbol').fill('CatalogPlugin');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/${width}-3-search.png` });
await panel
  .getByRole('button', { name: /^CatalogPlugin/ })
  .first()
  .click();
await page.waitForTimeout(600);
log('selected', await box());
await page.screenshot({ path: `${out}/${width}-4-selected.png` });
const trace = panel.getByRole('button', { name: 'Trace potential impact' });
log(
  'trace-button-in-view',
  await trace.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const p = el.closest('section').getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, panelBottom: p.bottom, vh: innerHeight };
  }),
);
await trace.click();
await page.waitForTimeout(800);
log('traced', await box());
await page.screenshot({ path: `${out}/${width}-5-trace.png` });
console.log('errors', JSON.stringify(errors));
await browser.close();
