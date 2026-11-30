interface Searchable {
  id: string;
  name: string;
  kind: string;
}

function score(node: Searchable, query: string): number {
  const name = node.name.toLowerCase();
  const id = node.id.toLowerCase();
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (name.split(/[^a-z0-9]+/).some((part) => part.startsWith(query))) return 2;
  if (id.startsWith(query)) return 3;
  return 4;
}

export function searchNodes<T extends Searchable>(
  graph: { nodes: readonly T[] },
  query: string,
  limit = 12,
): T[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  return graph.nodes
    .filter((node) => `${node.name} ${node.id}`.toLowerCase().includes(normalized))
    .sort(
      (a, b) =>
        score(a, normalized) - score(b, normalized) ||
        Number(['method', 'property'].includes(a.kind)) -
          Number(['method', 'property'].includes(b.kind)) ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, limit);
}
