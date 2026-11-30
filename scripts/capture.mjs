// Visual capture on a real GPU: one screenshot per story position and viewport.
// Usage: node scripts/capture.mjs <outDir> [baseUrl] [widths]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? '.local/shots';
const base = process.argv[3] ?? 'http://127.0.0.1:4173/';
const widths = (process.argv[4] ?? '1440x900,390x844')
  .split(',')
  .map((s) => s.split('x').map(Number));
const positions = (process.env.POSITIONS ?? '0,0.8,1.4,2.45,3.85,4.7,5').split(',').map(Number);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const record = [];
for (const [width, height] of widths) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: width < 600 ? 2 : 1,
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => ['ready', 'fallback'].includes(document.documentElement.dataset.scene ?? ''),
    null,
    { timeout: 30000 },
  );
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/a';
  });
  for (const s of positions) {
    await page.evaluate((s) => {
      const story = document.querySelector('.story');
      const first = story.firstElementChild;
      const top = story.getBoundingClientRect().top + scrollY;
      scrollTo(0, top + s * first.offsetHeight);
    }, s);
    await page.waitForTimeout(900);
    const file = `${out}/${width}-s${String(s).replace('.', '_')}.png`;
    await page.screenshot({ path: file });
  }
  for (const id of ['explore', 'engine', 'limits']) {
    await page.evaluate((id) => document.getElementById(id).scrollIntoView(), id);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${width}-${id}.png` });
  }
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${width}-close.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  record.push({
    width,
    height,
    gpu,
    scene: await page.evaluate(() => document.documentElement.dataset.scene),
    quality: await page.evaluate(() => document.documentElement.dataset.quality),
    overflow,
    errors,
  });
  await page.close();
}
await browser.close();
writeFileSync(`${out}/record.json`, JSON.stringify(record, null, 2));
console.log(JSON.stringify(record, null, 2));
