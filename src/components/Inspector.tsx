import { useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../i18n';
import { computeImpact } from '../lib/graph';
import { searchNodes } from '../lib/specimen';
import {
  displayName,
  IMPACT_OPTIONS,
  type ImpactPlan,
  planImpact,
  type TwinEdge,
  type TwinNode,
  type World,
} from '../scene/twin/model';
import { specimen } from '../world';

interface InspectorProps {
  world: World;
  selected: number | null;
  onSelect: (node: number | null) => void;
  /** Highlights a node in the scene while the reader points at it in the panel. */
  onPreview: (node: number | null) => void;
  /** Shows a potential-impact trace in the scene, or clears it. */
  onTrace: (plan: ImpactPlan | null) => void;
}

const SUGGESTIONS = ['Catalog', 'CatalogPlugin', 'acmeCatalog', 'OrderService'];
const CONTEXT = 2;

function kindLabel(kind: string): string {
  return kind.replaceAll('_', ' ');
}

interface RelationRow {
  key: string;
  type: string;
  family: TwinEdge['family'];
  other: TwinNode;
  lines: number[];
}

/** One row per (type, neighbour); repeated occurrences keep their own evidence lines. */
function groupRelations(world: World, node: TwinNode, outgoing: boolean): RelationRow[] {
  const rows = new Map<string, RelationRow>();
  for (const edge of world.edges) {
    if ((outgoing ? edge.source : edge.target) !== node.index) continue;
    const other = world.nodes[outgoing ? edge.target : edge.source];
    if (!other) continue;
    const key = `${edge.type}|${other.index}`;
    const row = rows.get(key) ?? { key, type: edge.type, family: edge.family, other, lines: [] };
    if (edge.line > 0 && !row.lines.includes(edge.line)) row.lines.push(edge.line);
    rows.set(key, row);
  }
  return [...rows.values()]
    .map((row) => ({ ...row, lines: row.lines.sort((a, b) => a - b) }))
    .sort((a, b) => a.type.localeCompare(b.type) || a.other.name.localeCompare(b.other.name));
}

export function Inspector({ world, selected, onSelect, onPreview, onTrace }: InspectorProps) {
  const t = useLang().copy.inspector;
  const [query, setQuery] = useState('');
  const [trace, setTrace] = useState(false);
  const [history, setHistory] = useState<number[]>([]);
  const body = useRef<HTMLDivElement>(null);
  const results = useMemo(() => searchNodes(world, query, 6), [world, query]);
  const node = selected === null ? null : world.nodes[selected];
  const sheet = node && node.sheet >= 0 ? world.sheets[node.sheet] : null;
  const uses = useMemo(() => (node ? groupRelations(world, node, true) : []), [node, world]);
  const usedBy = useMemo(() => (node ? groupRelations(world, node, false) : []), [node, world]);
  const count = (outgoing: boolean) =>
    node
      ? world.edges.filter((edge) => (outgoing ? edge.source : edge.target) === node.index).length
      : 0;
  const impact = useMemo(
    () => (node && trace ? computeImpact(specimen, node.id, IMPACT_OPTIONS) : null),
    [node, trace],
  );
  const plan = useMemo(
    () => (node && trace ? planImpact(specimen, world.nodes, world.edges, node.id) : null),
    [node, trace, world],
  );
  const indexById = useMemo(() => new Map(world.nodes.map((n) => [n.id, n.index])), [world]);

  useEffect(() => {
    onTrace(plan);
  }, [plan, onTrace]);

  // A new symbol starts at the top of the panel, with its own trace switched off.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the selection changes.
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    setTrace(false);
  }, [selected]);

  const go = (index: number) => {
    if (selected !== null && selected !== index) setHistory((stack) => [...stack, selected]);
    onPreview(null);
    onSelect(index);
  };
  const back = () => {
    const previous = history.at(-1);
    if (previous === undefined) return;
    setHistory((stack) => stack.slice(0, -1));
    onPreview(null);
    onSelect(previous);
  };
  const previous = history.length > 0 ? world.nodes[history[history.length - 1]] : null;

  const relationList = (label: string, rows: RelationRow[], total: number, outgoing: boolean) => (
    <section className="relations">
      <h4 id={`rel-${outgoing ? 'out' : 'in'}`}>
        {`${label} · ${rows.length}`}
        {total > rows.length && <span>{` · ${t.occurrences(total)}`}</span>}
      </h4>
      {rows.length === 0 ? (
        <p className="inspector__note">{outgoing ? t.noOutgoing : t.noIncoming}</p>
      ) : (
        <ul aria-labelledby={`rel-${outgoing ? 'out' : 'in'}`}>
          {rows.map((row) => (
            <li key={row.key}>
              <button
                type="button"
                className="relation"
                onClick={() => go(row.other.index)}
                onMouseEnter={() => onPreview(row.other.index)}
                onMouseLeave={() => onPreview(null)}
                onFocus={() => onPreview(row.other.index)}
                onBlur={() => onPreview(null)}
              >
                <code className={`relation__type fam--${row.family}`}>
                  <span aria-hidden="true">{outgoing ? '→ ' : '← '}</span>
                  {row.type}
                </code>
                <span className="relation__name">{displayName(row.other.name)}</span>
                <span className="relation__meta">
                  {kindLabel(row.other.kind)}
                  {row.lines.length > 0 && (
                    <span className="relation__lines">
                      {` · ${t.line} `}
                      {row.lines.join(', ')}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <section className="inspector" aria-label={t.label}>
      <div className="inspector__bar">
        <label htmlFor="twin-search">{t.find}</label>
        <input
          id="twin-search"
          type="search"
          autoComplete="off"
          spellCheck={false}
          placeholder={t.placeholder}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query.trim() !== '' && (
          <ul className="inspector__results">
            {results.length === 0 && <li className="inspector__empty">{t.noResult}</li>}
            {results.map((result) => (
              <li key={result.id}>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    go(result.index);
                  }}
                >
                  <span className={`dot dot--${result.layer}`} aria-hidden="true" />
                  <span className="inspector__result-name">{displayName(result.name)}</span>{' '}
                  <span className="inspector__result-kind">{kindLabel(result.kind)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {node && (
          <div className="inspector__current">
            <div>
              <p className="inspector__kind">
                <span className={`dot dot--${node.layer}`} aria-hidden="true" />
                {kindLabel(node.kind)} · {t.layers[node.layer]}
              </p>
              <h3>{displayName(node.name)}</h3>
            </div>
            <button
              type="button"
              className="inspector__close"
              aria-label={t.clear}
              onClick={() => {
                setHistory([]);
                onSelect(null);
              }}
            >
              ×
            </button>
          </div>
        )}
      </div>

      <div className="inspector__body" ref={body} data-lenis-prevent>
        {!node && (
          <div className="inspector__idle">
            <p>{t.idle}</p>
            <div className="inspector__chips">
              {SUGGESTIONS.map((name) => {
                const match = world.nodes.find((candidate) => candidate.name === name);
                if (!match) return null;
                return (
                  <button key={name} type="button" onClick={() => go(match.index)}>
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {node && (
          <article className="inspector__card" aria-live="polite">
            {previous && (
              <button type="button" className="inspector__back" onClick={back}>
                {t.back(displayName(previous.name))}
              </button>
            )}
            <code className="inspector__id">{node.id}</code>

            {sheet ? (
              <figure className="source">
                <figcaption>
                  {sheet.folder}/{sheet.name}:{node.line}
                </figcaption>
                <ol>
                  {sheet.lines
                    .map((text, i) => ({ text, number: i + 1 }))
                    .slice(Math.max(0, node.line - 1 - CONTEXT), node.line + CONTEXT)
                    .map(({ text, number }) => (
                      <li key={number} data-declared={number === node.line ? '' : undefined}>
                        <span className="source__n">{number}</span>
                        <span className="source__code">{text || ' '}</span>
                      </li>
                    ))}
                </ol>
              </figure>
            ) : (
              <p className="inspector__note">{t.external}</p>
            )}

            <button
              type="button"
              className="button button--quiet inspector__trace"
              aria-pressed={trace}
              onClick={() => setTrace((value) => !value)}
            >
              {trace ? t.hideTrace : t.trace}
            </button>

            {impact && (
              <div className="inspector__impact">
                <p>
                  <strong>{t.dependents(impact.returned, impact.totalKnown)}</strong>{' '}
                  {t.within(IMPACT_OPTIONS.depth)}
                  {impact.excluded.length > 0 && t.excluded(impact.excluded.length)}
                </p>
                {impact.returned === 0 && <p className="inspector__note">{t.noneFound}</p>}
                <ol>
                  {impact.hits.map((hit) => {
                    const target = indexById.get(hit.id);
                    return (
                      <li key={hit.id}>
                        <button
                          type="button"
                          disabled={target === undefined}
                          onClick={() => target !== undefined && go(target)}
                          onMouseEnter={() => target !== undefined && onPreview(target)}
                          onMouseLeave={() => onPreview(null)}
                        >
                          <span className="impact__depth">{t.steps(hit.distance)}</span>
                          <span className="relation__name">
                            {displayName(hit.witness.at(-1)?.name ?? hit.id)}
                          </span>
                          <span className="impact__path">
                            {hit.witnessRelations.map((step) => step.relation).join(' → ')}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <p className="inspector__note">{t.potential}</p>
              </div>
            )}

            {relationList(t.uses, uses, count(true), true)}
            {relationList(t.usedBy, usedBy, count(false), false)}
          </article>
        )}
      </div>
    </section>
  );
}
