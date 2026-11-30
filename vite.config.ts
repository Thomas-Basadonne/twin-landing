import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // Two chunks are knowingly above Vite's 500 kB default (minified, before gzip):
    // - the page shell (~570 kB / ~138 kB gzip): React, GSAP, Lenis and the bundled specimen,
    //   which the inspector needs even without WebGL;
    // - TwinStage (~630 kB / ~158 kB gzip): three.js and postprocessing, loaded lazily after
    //   first paint and never on the WebGL fallback path.
    // The limit sits just above them, so any further growth still warns.
    chunkSizeWarningLimit: 660,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['./tests/**/*.test.ts', './tests/**/*.test.tsx'],
  },
});
