import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectGraph, type RawGraph } from '../src/lib/graph.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const source = resolve(process.argv[2] ?? resolve(root, 'data/twin-fixture.source.json'));
const output = resolve(root, 'src/data/specimen.json');
const bytes = readFileSync(source);
const raw = JSON.parse(bytes.toString('utf8')) as RawGraph;

if (raw.schema_version !== 1 || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) {
  throw new Error('Expected a Twin schema_version 1 graph payload.');
}

const projected = projectGraph(raw, {
  scanner: 'Twin v0.8.0 · main@8e105d0',
  graphSha256: createHash('sha256').update(bytes).digest('hex'),
});
// Stable node order by identity, so regenerating the specimen never reshuffles the scene.
const graph = {
  ...projected,
  nodes: [...projected.nodes].sort((a, b) => a.id.localeCompare(b.id)),
};
const outputGraph = {
  schemaVersion: 1,
  ...graph,
  stats: {
    scannedNodes: raw.nodes.length,
    drawnNodes: graph.nodes.length,
    externalReferences: graph.nodes.length - raw.nodes.length,
    edges: graph.edges.length,
    unresolved: graph.gaps.length,
    relationTypes: new Set(graph.edges.map((edge) => edge.type)).size,
  },
};

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(outputGraph)}\n`, { mode: 0o644 });
console.log(
  JSON.stringify({
    source,
    output,
    bytes: Buffer.byteLength(JSON.stringify(outputGraph)),
    ...outputGraph.stats,
    graphSha256: graph.provenance.graphSha256,
  }),
);
