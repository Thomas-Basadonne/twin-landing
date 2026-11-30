/**
 * Copies the synthetic fixture files that back the 3D "surface" into a bounded, audited JSON.
 *
 * Usage: node scripts/prepare-sources.ts /absolute/path/to/twin/tests/fixtures
 *
 * Only files that carry nodes of the bundled specimen and live under the synthetic Acme Magento
 * module or the synthetic PWA sources are copied. Every line is checked against forbidden markers
 * before anything is written.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

interface SpecimenNode {
  evidence?: { file?: string };
}

const fixtures = process.argv[2];
if (!fixtures) {
  console.error('usage: node scripts/prepare-sources.ts <twin>/tests/fixtures');
  process.exit(2);
}

const root = resolve(import.meta.dirname, '..');
const specimen = JSON.parse(readFileSync(join(root, 'src/data/specimen.json'), 'utf8')) as {
  nodes: SpecimenNode[];
};

const SURFACE = /^(magento\/app\/code\/Acme\/|pwa\/src\/)/;
const FORBIDDEN = [
  /jakala/i,
  /\/Users\//,
  /password\s*=/i,
  /secret/i,
  /token\s*=/i,
  /@[a-z0-9-]+\.(com|it|net)/i,
];

const files = [
  ...new Set(
    specimen.nodes
      .map((node) => node.evidence?.file)
      .filter((file): file is string => typeof file === 'string' && SURFACE.test(file)),
  ),
].sort();

const out = files.map((path) => {
  const text = readFileSync(join(fixtures, path), 'utf8').replace(/\r\n/g, '\n').trimEnd();
  const lines = text.split('\n');
  for (const [index, line] of lines.entries()) {
    for (const pattern of FORBIDDEN) {
      if (pattern.test(line)) {
        throw new Error(`forbidden marker ${pattern} in ${path}:${index + 1}`);
      }
    }
  }
  if (lines.length > 32) throw new Error(`${path} has ${lines.length} lines; the sheet holds 32`);
  return { path, lines };
});

writeFileSync(join(root, 'src/data/sources.json'), `${JSON.stringify({ files: out }, null, 1)}\n`);
console.log(
  JSON.stringify({ files: out.length, lines: out.reduce((n, f) => n + f.lines.length, 0) }),
);
