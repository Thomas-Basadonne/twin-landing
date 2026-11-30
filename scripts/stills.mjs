// Renders the real scene on a GPU and stores one still per chapter and layout, used only when
// WebGL is unavailable. Page copy is hidden so the still never duplicates live text.
// Also renders public/share.jpg, the Open Graph card. Run against `pnpm preview`.
// Usage: node scripts/stills.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4173/';
const chapters = ['surface', 'read', 'twin', 'impact', 'unknowns', 'explore'];
const positions = [0, 1.3, 2.3, 3.3, 4.35, 5];
const layouts = [
  ['wide', 1600, 1000, 1],
  ['tall', 430, 932, 2],
];
mkdirSync('public/stills', { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal'] });
for (const [name, width, height, scale] of layouts) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.dataset.scene === 'ready');
  await page.addStyleTag({
    content: 'main, .nav, .close, .scene__veil { visibility: hidden !important; }',
  });
  for (const [i, s] of positions.entries()) {
    await page.evaluate((s) => {
      const story = document.querySelector('.story');
      scrollTo(
        0,
        story.getBoundingClientRect().top + scrollY + s * story.firstElementChild.offsetHeight,
      );
    }, s);
    await page.waitForTimeout(800);
    await page.screenshot({
      path: `public/stills/${chapters[i]}-${name}.jpg`,
      type: 'jpeg',
      quality: 80,
    });
  }
  await page.close();
}

// Open Graph image: the real hero, in English, at the 1200×630 card size.
const share = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  reducedMotion: 'reduce',
});
await share.goto(`${base}${base.includes('?') ? '&' : '?'}lang=en`, { waitUntil: 'networkidle' });
await share.waitForFunction(() => document.documentElement.dataset.scene === 'ready');
// A card, not a page: no navigation or buttons.
await share.addStyleTag({
  content: '.nav, .actions, .scroll-cue { visibility: hidden !important; }',
});
await share.waitForTimeout(1200);
await share.screenshot({ path: 'public/share.jpg', type: 'jpeg', quality: 85 });
await browser.close();
console.log('stills and share image written');
