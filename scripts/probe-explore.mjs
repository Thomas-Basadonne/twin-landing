// Real-GPU probe of explore interaction: hover a well-connected node, then drag the twin.
// Usage: node scripts/probe-explore.mjs <outDir> [baseUrl] [WxH]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? '.local/shots/explore';
const base = process.argv[3] ?? 'http://127.0.0.1:4173/';
const [width, height] = (process.argv[4] ?? '1440x900').split('x').map(Number);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width, height } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?debug`);
await page.waitForFunction(() => document.documentElement.dataset.scene === 'ready');
await page.locator('#explore').scrollIntoViewIfNeeded();
await page.waitForTimeout(2500);
const target = await page.evaluate(() => {
  const stage = window.__twin;
  let best = null;
  for (let i = 0; i < 400; i += 1) {
    let p;
    try {
      p = stage.project(i);
    } catch {
      break;
    }
    if (!p.visible || p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight) continue;
    if (document.elementFromPoint(p.x, p.y)?.tagName !== 'CANVAS') continue;
    const score = Math.abs(p.x - innerWidth * 0.68) + Math.abs(p.y - innerHeight * 0.55);
    if (!best || score < best.score) best = { i, x: p.x, y: p.y, score };
  }
  return best;
});
console.log('target', JSON.stringify(target));
await page.mouse.move(target.x, target.y);
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/${width}-hover.png` });
console.log(
  'label',
  await page
    .locator('.stage-label--hover')
    .textContent()
    .catch(() => 'none'),
);
await page.mouse.move(target.x - 200, target.y + 60);
await page.mouse.down();
await page.mouse.move(target.x + 120, target.y - 40, { steps: 20 });
await page.mouse.up();
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/${width}-dragged.png` });
console.log('errors', JSON.stringify(errors));
await browser.close();
