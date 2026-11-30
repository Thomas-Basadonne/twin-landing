import AxeBuilder from '@axe-core/playwright';
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
});
const page = await context.newPage();
await page.goto(process.argv[2] ?? 'http://127.0.0.1:4173/');
await page.waitForFunction(() =>
  ['ready', 'fallback'].includes(document.documentElement.dataset.scene ?? ''),
);
for (const scope of [null, '#explore']) {
  if (scope) await page.locator(scope).scrollIntoViewIfNeeded();
  const builder = new AxeBuilder({ page }).withRules(['color-contrast']);
  const result = await (scope ? builder.include(scope) : builder).analyze();
  for (const v of result.violations)
    for (const n of v.nodes)
      console.log(scope ?? 'page', n.target.join(' '), '|', n.any[0]?.message);
}
await browser.close();
