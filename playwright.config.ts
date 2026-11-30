import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['json', { outputFile: 'visual-review/playwright-record.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:4174/twin-landing/',
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    launchOptions: {
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    },
  },
  webServer: {
    // Served under the same sub-path GitHub Pages uses, to prove relative asset resolution.
    command: 'node scripts/serve-dist.mjs 4174 /twin-landing/',
    url: 'http://127.0.0.1:4174/twin-landing/',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
