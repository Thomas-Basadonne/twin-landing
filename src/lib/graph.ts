export interface Evidence {
  file: string;
  line: number;
  end_line?: number;
}

export interface RawNode {
  id: string;
  kind: string;
  name?: string;
  fqn?: string;
  external?: boolean;
  evidence?: Evidence;
  [key: string]: unknown;
}

export interface RawEdge {
  id: string;
  type: string;
  source: string;
  target: string;
  resolution?: string;
  external?: boolean;
  disabled?: boolean;
  evidence?: Evidence;
  [key: string]: unknown;
}

export interface RawGap {
  reason: string;
  evidence?: Evidence;
  [key: string]: unknown;
}

export interface RawGraph {
  schema_version: number;
  nodes: RawNode[];
  edges: RawEdge[];
  unresolved: RawGap[];
}

export interface SceneNode extends RawNode {
  name: string;
  external: boolean;
}

export interface SceneProvenance {
  scanner: string;
  graphSha256: string;
}

export interface SpecimenGraph {
  nodes: SceneNode[];
  edges: RawEdge[];
  gaps: RawGap[];
  provenance: SceneProvenance;
}

function shortName(id: string): string {
  const normalized = id.replace(/^[^:]+:[^:]+:/, '');
  const segments = normalized.split(/[\\/:.]/);
  return segments.at(-1) || id;
}

export function projectGraph(raw: RawGraph, provenance: SceneProvenance): SpecimenGraph {
  const nodes = new Map<string, SceneNode>();

  for (const node of raw.nodes) {
    nodes.set(node.id, {
      ...node,
      name: node.name || node.fqn || shortName(node.id),
      external: node.external ?? false,
    });
  }

  for (const edge of raw.edges) {
    for (const id of [edge.source, edge.target]) {
      if (!nodes.has(id)) {
        nodes.set(id, {
          id,
          kind: 'external',
          name: shortName(id),
          external: true,
        });
      }
    }
  }

  return {
    nodes: [...nodes.values()],
    edges: raw.edges,
    gaps: raw.unresolved,
    provenance,
  };
}

export interface WitnessRelation {
  edge: string;
  relation: string;
  direction: 'in' | 'out';
}

export interface ImpactHit {
  id: string;
  distance: number;
  witness: SceneNode[];
  witnessRelations: WitnessRelation[];
}

export interface ImpactResult {
  hits: ImpactHit[];
  excluded: Array<{ id: string; reason: 'disabled declaration' }>;
  returned: number;
  total: number | null;
  totalKnown: boolean;
  truncated: boolean;
}

interface ParentStep extends WitnessRelation {
  from: string;
}

const IMPACT_INBOUND = new Set([
  'CALLS',
  'DEPENDS_ON',
  'EXTENDS',
  'IMPLEMENTS',
  'USES_TRAIT',
  'CREATES',
  'EXPOSES',
  'CONSUMES',
  'SPREADS',
  'DECORATES',
  'IMPLEMENTED_BY',
  'LISTENS_TO',
  'PREFERS',
  'CONFIGURED_AS',
  'RESOLVES',
]);
const IMPACT_OUTBOUND = new Set(['DISPATCHES', 'PREFERS', 'CONFIGURED_AS', 'RESOLVES']);

export function computeImpact(
  graph: SpecimenGraph,
  startId: string,
  options: { depth: number; limit: number },
): ImpactResult {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const parents = new Map<string, ParentStep>();
  const hits: ImpactHit[] = [];
  const excluded: ImpactResult['excluded'] = [];
  const visited = new Set([startId]);
  let truncated = false;
  let frontier = [startId];

  for (let depth = 1; depth <= options.depth && frontier.length > 0 && !truncated; depth += 1) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const direction of ['in', 'out'] as const) {
        for (const edge of graph.edges) {
          const allowed =
            direction === 'in'
              ? IMPACT_INBOUND.has(edge.type) && edge.target === id
              : IMPACT_OUTBOUND.has(edge.type) && edge.source === id;
          if (!allowed) {
            continue;
          }
          const other = direction === 'in' ? edge.source : edge.target;
          if (edge.disabled === true) {
            excluded.push({ id: other, reason: 'disabled declaration' });
            continue;
          }
          if (visited.has(other)) {
            continue;
          }
          if (visited.size >= options.limit) {
            truncated = true;
            break;
          }
          visited.add(other);
          parents.set(other, {
            from: id,
            edge: edge.id,
            relation: edge.type,
            direction,
          });
          next.push(other);
        }
      }
    }

    for (const id of next) {
      const witness: SceneNode[] = [];
      const witnessRelations: WitnessRelation[] = [];
      let cursor = id;
      while (cursor !== startId) {
        const node = nodes.get(cursor);
        const parent = parents.get(cursor);
        if (!node || !parent) {
          break;
        }
        witness.unshift(node);
        witnessRelations.unshift({
          edge: parent.edge,
          relation: parent.relation,
          direction: parent.direction,
        });
        cursor = parent.from;
      }
      const start = nodes.get(startId);
      if (start) {
        witness.unshift(start);
      }
      hits.push({ id, distance: depth, witness, witnessRelations });
    }
    frontier = next;
  }

  return {
    hits,
    excluded,
    returned: hits.length,
    total: truncated ? null : hits.length,
    totalKnown: !truncated,
    truncated,
  };
}

export interface SpecimenData extends SpecimenGraph {
  schemaVersion: number;
  stats: {
    scannedNodes: number;
    drawnNodes: number;
    externalReferences: number;
    edges: number;
    unresolved: number;
    relationTypes: number;
  };
}
