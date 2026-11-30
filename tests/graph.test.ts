import { describe, expect, it } from 'vitest';
import { computeImpact, projectGraph } from '../src/lib/graph';

describe('projectGraph', () => {
  it('preserves directed evidence and materializes external references as explicit stubs', () => {
    const result = projectGraph(
      {
        schema_version: 1,
        nodes: [
          {
            id: 'php:class:Acme\\Catalog',
            kind: 'class',
            name: 'Catalog',
            evidence: { file: 'src/Catalog.php', line: 3 },
          },
        ],
        edges: [
          {
            id: 'CALLS|catalog|gateway|src/Catalog.php:8',
            type: 'CALLS',
            source: 'php:class:Acme\\Catalog',
            target: 'Acme\\External\\PaymentGateway',
            resolution: 'declared',
            external: true,
            evidence: { file: 'src/Catalog.php', line: 8 },
          },
        ],
        unresolved: [
          {
            reason: 'dynamic_receiver_call',
            evidence: { file: 'src/Catalog.php', line: 11 },
          },
        ],
      },
      { scanner: 'Twin v0.8.0', graphSha256: 'abc123' },
    );

    expect(result.nodes).toHaveLength(2);
    expect(result.nodes[1]).toMatchObject({
      id: 'Acme\\External\\PaymentGateway',
      kind: 'external',
      external: true,
    });
    expect(result.edges[0]).toMatchObject({
      source: 'php:class:Acme\\Catalog',
      target: 'Acme\\External\\PaymentGateway',
      type: 'CALLS',
      evidence: { file: 'src/Catalog.php', line: 8 },
    });
    expect(result.gaps[0]).toMatchObject({
      reason: 'dynamic_receiver_call',
      evidence: { file: 'src/Catalog.php', line: 11 },
    });
    expect(result.provenance).toEqual({ scanner: 'Twin v0.8.0', graphSha256: 'abc123' });
  });
});

describe('computeImpact', () => {
  it('follows dependents inbound and preserves the real witness direction', () => {
    const graph = projectGraph(
      {
        schema_version: 1,
        nodes: [
          { id: 'Repository', kind: 'class', name: 'Repository' },
          { id: 'Service', kind: 'class', name: 'Service' },
          { id: 'Gateway', kind: 'class', name: 'Gateway' },
        ],
        edges: [
          {
            id: 'service-calls-repository',
            type: 'CALLS',
            source: 'Service',
            target: 'Repository',
            evidence: { file: 'src/Service.php', line: 12 },
          },
          {
            id: 'repository-calls-gateway',
            type: 'CALLS',
            source: 'Repository',
            target: 'Gateway',
          },
        ],
        unresolved: [],
      },
      { scanner: 'test', graphSha256: 'test' },
    );

    const result = computeImpact(graph, 'Repository', { depth: 1, limit: 20 });

    expect(result.hits).toHaveLength(1);
    expect(result.hits[0]).toMatchObject({ id: 'Service', distance: 1 });
    expect(result.hits[0].witness.map((node) => node.id)).toEqual(['Repository', 'Service']);
    expect(result.hits[0].witnessRelations).toEqual([
      { edge: 'service-calls-repository', relation: 'CALLS', direction: 'in' },
    ]);
    expect(result.hits.some((hit) => hit.id === 'Gateway')).toBe(false);
  });

  it('walks from a dispatcher to its event and then to observers', () => {
    const graph = projectGraph(
      {
        schema_version: 1,
        nodes: [
          { id: 'Emitter', kind: 'class', name: 'Emitter' },
          { id: 'Event', kind: 'event', name: 'order_submitted' },
          { id: 'Observer', kind: 'class', name: 'Observer' },
        ],
        edges: [
          { id: 'dispatches', type: 'DISPATCHES', source: 'Emitter', target: 'Event' },
          { id: 'listens', type: 'LISTENS_TO', source: 'Observer', target: 'Event' },
        ],
        unresolved: [],
      },
      { scanner: 'test', graphSha256: 'test' },
    );

    const result = computeImpact(graph, 'Emitter', { depth: 2, limit: 20 });

    expect(result.hits.map((hit) => hit.id)).toEqual(['Event', 'Observer']);
    expect(result.hits[1].witness.map((node) => node.id)).toEqual(['Emitter', 'Event', 'Observer']);
    expect(result.hits[1].witnessRelations.map((step) => step.direction)).toEqual(['out', 'in']);
  });

  it.each([
    ['CALLS', ['in']],
    ['DEPENDS_ON', ['in']],
    ['EXTENDS', ['in']],
    ['IMPLEMENTS', ['in']],
    ['USES_TRAIT', ['in']],
    ['CREATES', ['in']],
    ['EXPOSES', ['in']],
    ['CONSUMES', ['in']],
    ['SPREADS', ['in']],
    ['DECORATES', ['in']],
    ['IMPLEMENTED_BY', ['in']],
    ['LISTENS_TO', ['in']],
    ['PREFERS', ['in', 'out']],
    ['CONFIGURED_AS', ['in', 'out']],
    ['RESOLVES', ['in', 'out']],
    ['DISPATCHES', ['out']],
  ])('applies the released policy for %s', (relation, directions) => {
    const graph = projectGraph(
      {
        schema_version: 1,
        nodes: [
          { id: 'A', kind: 'class', name: 'A' },
          { id: 'B', kind: 'class', name: 'B' },
        ],
        edges: [{ id: 'relation', type: relation, source: 'A', target: 'B' }],
        unresolved: [],
      },
      { scanner: 'test', graphSha256: 'test' },
    );

    for (const [start, direction, expected] of [
      ['B', 'in', 'A'],
      ['A', 'out', 'B'],
    ] as const) {
      const hits = computeImpact(graph, start, { depth: 1, limit: 20 }).hits;
      expect(hits.some((hit) => hit.id === expected)).toBe(directions.includes(direction));
    }
  });

  it('excludes disabled declarations instead of reporting them as involved', () => {
    const graph = projectGraph(
      {
        schema_version: 1,
        nodes: [
          { id: 'Catalog', kind: 'class', name: 'Catalog' },
          { id: 'Plugin', kind: 'plugin', name: 'DisabledPlugin' },
        ],
        edges: [
          {
            id: 'disabled-plugin',
            type: 'DECORATES',
            source: 'Plugin',
            target: 'Catalog',
            disabled: true,
            evidence: { file: 'etc/di.xml', line: 12 },
          },
        ],
        unresolved: [],
      },
      { scanner: 'test', graphSha256: 'test' },
    );

    const result = computeImpact(graph, 'Catalog', { depth: 1, limit: 20 });

    expect(result.hits).toEqual([]);
    expect(result.excluded).toEqual([
      expect.objectContaining({ id: 'Plugin', reason: 'disabled declaration' }),
    ]);
  });

  it('marks a saturated node budget as truncated with an unknown total', () => {
    const graph = projectGraph(
      {
        schema_version: 1,
        nodes: [
          { id: 'Root', kind: 'class', name: 'Root' },
          { id: 'A', kind: 'class', name: 'A' },
          { id: 'B', kind: 'class', name: 'B' },
        ],
        edges: [
          { id: 'a-calls', type: 'CALLS', source: 'A', target: 'Root' },
          { id: 'b-calls', type: 'CALLS', source: 'B', target: 'Root' },
        ],
        unresolved: [],
      },
      { scanner: 'test', graphSha256: 'test' },
    );

    const result = computeImpact(graph, 'Root', { depth: 1, limit: 2 });

    expect(result.returned).toBe(1);
    expect(result.total).toBeNull();
    expect(result.totalKnown).toBe(false);
    expect(result.truncated).toBe(true);
  });
});
