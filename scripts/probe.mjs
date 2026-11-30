// Probe: scroll to story positions and dump the stage's camera state.
// Usage: node scripts/probe.mjs [url-with-?debug] [positions] [WxH]
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4173/?debug';
const positions = (process.argv[3] ?? '0,1.25,2.2').split(',').map(Number);
const [width, height] = (process.argv[4] ?? '1440x900').split('x').map(Number);
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
page.on('console', (m) => console.log('console:', m.type(), m.text()));
await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForFunction(() => document.documentElement.dataset.scene === 'ready');
for (const s of positions) {
  await page.evaluate((s) => {
    const story = document.querySelector('.story');
    const top = story.getBoundingClientRect().top + scrollY;
    scrollTo(0, top + s * story.firstElementChild.offsetHeight);
  }, s);
  await page.waitForTimeout(600);
  console.log(s, JSON.stringify(await page.evaluate(() => window.__twin.debug())));
}
await browser.close();
