import gsap from 'gsap';
import Lenis from 'lenis';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Inspector } from './components/Inspector';
import { LangSwitch } from './components/LangSwitch';
import { Mark } from './components/Mark';
import type { ChapterId, Copy } from './content';
import { useLang } from './i18n';
import { isSoftwareRenderer, recommendedQuality } from './scene/quality';
import { declaredAt, displayName, STORY, type World } from './scene/twin/model';
import type { TwinStage } from './scene/twin/TwinStage';
import { getWorld, specimen } from './world';

type Status = 'loading' | 'ready' | 'fallback';

/** Whether WebGL2 exists and, if so, whether a CPU rasterizer is behind it. */
function probeWebGL(): { available: boolean; software: boolean } {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return { available: false, software: false };
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '',
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { available: true, software: isSoftwareRenderer(renderer) };
  } catch {
    return { available: false, software: false };
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function count<T>(items: T[], key: (item: T) => string): Array<[string, number]> {
  const map = new Map<string, number>();
  for (const item of items) map.set(key(item), (map.get(key(item)) ?? 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function ChapterDetail({ id, world, copy }: { id: ChapterId; world: World; copy: Copy }) {
  const d = copy.details;
  if (id === 'read') {
    const kinds = count(world.sheets, (sheet) => {
      if (sheet.name.endsWith('.php')) return d.files.php;
      if (sheet.name.endsWith('.xml')) return d.files.xml;
      if (sheet.name.endsWith('.graphqls')) return d.files.graphql;
      return d.files.pwa;
    });
    return (
      <dl className="tally">
        {kinds.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    );
  }
  if (id === 'twin') {
    const layers = count(world.nodes, (node) => node.layer);
    return (
      <dl className="tally tally--legend">
        {layers.map(([layer, value]) => (
          <div key={layer}>
            <dt>
              <span className={`dot dot--${layer}`} aria-hidden="true" />
              {d.layers[layer as keyof typeof d.layers]}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div>
          <dt>
            <span className="dash" aria-hidden="true" />
            {d.relations}
          </dt>
          <dd>{world.counts.edges}</dd>
        </div>
      </dl>
    );
  }
  if (id === 'impact') {
    const summary = d.impact(world.impact.hits, world.impact.excluded, world.impact.maxDepth);
    const hits = [...world.impact.nodeDepth.entries()]
      .filter(([, depth]) => depth > 0)
      .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    return (
      <div className="trace">
        <p className="trace__summary">
          <strong>{summary[0]}</strong>
          {summary[1]}
        </p>
        <ol>
          {hits.map(([index, depth]) => (
            <li key={index}>
              <span className="trace__depth">
                <span className="sr-only">{d.depth} </span>d{depth}
              </span>
              <span className="trace__name">
                {displayName(world.nodes[index].name)}
                <small>{world.nodes[index].kind.replaceAll('_', ' ')}</small>
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  const reasons = count(world.gaps, (gap) => gap.reason);
  return (
    <dl className="tally tally--gaps">
      {reasons.map(([reason, value]) => (
        <div key={reason}>
          <dt>{copy.reasons[reason] ?? reason.replaceAll('_', ' ')}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const HOVER_RELATIONS = 6;

/** The hovered node's direct relations, grouped by direction, type and neighbour. */
function HoverRelations({ world, node, copy }: { world: World; node: number; copy: Copy }) {
  const rows = new Map<string, { out: boolean; type: string; name: string; count: number }>();
  for (const edge of world.edges) {
    const out = edge.source === node;
    if (!out && edge.target !== node) continue;
    const other = world.nodes[out ? edge.target : edge.source];
    if (!other) continue;
    const name = displayName(other.name);
    const key = `${out}|${edge.type}|${name}`;
    const row = rows.get(key);
    if (row) row.count += 1;
    else rows.set(key, { out, type: edge.type, name, count: 1 });
  }
  const all = [...rows.values()].sort((a, b) => Number(b.out) - Number(a.out));
  if (all.length === 0) return <em className="hover__none">{copy.scene.noRelations}</em>;
  return (
    <ul className="hover__rels">
      {all.slice(0, HOVER_RELATIONS).map((row) => (
        <li key={`${row.out}|${row.type}|${row.name}`} className="hover__rel">
          <b aria-hidden="true">{row.out ? '→' : '←'}</b>
          <code>{row.type}</code> {row.name}
          {row.count > 1 && <i> ×{row.count}</i>}
        </li>
      ))}
      {all.length > HOVER_RELATIONS && (
        <li className="hover__more">{copy.scene.more(all.length - HOVER_RELATIONS)}</li>
      )}
    </ul>
  );
}

export function App() {
  const world = useMemo(getWorld, []);
  const { copy } = useLang();
  // The stage is built once and reads the current words; later language changes go through setText.
  const textRef = useRef(copy);
  textRef.current = copy;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const storyRef = useRef<HTMLDivElement>(null);
  const exploreRef = useRef<HTMLElement>(null);
  const hoverRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<TwinStage | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [beat, setBeat] = useState(0);
  const [wide, setWide] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const explored = useRef(false);

  // Both effects also run when the stage becomes ready, so a language switch or a selection made
  // while the chunk was still loading reaches the scene.
  useEffect(() => {
    if (status === 'ready') stageRef.current?.setText({ scene: copy.scene, reasons: copy.reasons });
  }, [copy, status]);

  useEffect(() => {
    if (status === 'ready') stageRef.current?.select(selected);
  }, [selected, status]);

  useEffect(() => {
    document.documentElement.dataset.scene = status;
  }, [status]);

  // Stage lifecycle: one lazy chunk, one context, explicit disposal.
  useEffect(() => {
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!canvas || !labels) return;
    const webgl = probeWebGL();
    if (!webgl.available) {
      setStatus('fallback');
      return;
    }
    let disposed = false;
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const quality = recommendedQuality({
      width: window.innerWidth,
      saveData: nav.connection?.saveData,
      deviceMemory: nav.deviceMemory,
      hardwareConcurrency: nav.hardwareConcurrency,
      software: webgl.software,
    });
    document.documentElement.dataset.quality = quality;
    import('./scene/twin/TwinStage')
      .then(({ TwinStage }) =>
        TwinStage.create({
          canvas,
          labels,
          world,
          quality,
          reducedMotion: prefersReducedMotion(),
          onSelect: setSelected,
          onHover: setHovered,
          text: { scene: textRef.current.scene, reasons: textRef.current.reasons },
        }),
      )
      .then((stage) => {
        if (disposed) {
          stage.dispose();
          return;
        }
        stageRef.current = stage;
        if (new URLSearchParams(window.location.search).has('debug')) {
          (window as unknown as { __twin?: TwinStage }).__twin = stage;
        }
        setStatus('ready');
        window.dispatchEvent(new Event('scroll'));
      })
      .catch((error: unknown) => {
        console.error('Twin scene unavailable', error);
        if (!disposed) setStatus('fallback');
      });
    const onFailure = () => {
      stageRef.current?.dispose();
      stageRef.current = null;
      setStatus('fallback');
    };
    const onResize = () => {
      stageRef.current?.resize();
      setWide(window.innerWidth >= 900 && window.innerWidth / window.innerHeight > 1.05);
    };
    onResize();
    canvas.addEventListener('twin:failure', onFailure);
    window.addEventListener('resize', onResize);
    return () => {
      disposed = true;
      canvas.removeEventListener('twin:failure', onFailure);
      window.removeEventListener('resize', onResize);
      stageRef.current?.dispose();
      stageRef.current = null;
      delete (window as unknown as { __twin?: TwinStage }).__twin;
    };
  }, [world]);

  // Scroll → story position. Lenis smooths wheel input; native scroll stays the source of truth.
  useEffect(() => {
    const reduced = prefersReducedMotion();
    let lenis: Lenis | null = null;
    let raf = 0;
    if (!reduced) {
      lenis = new Lenis({ lerp: 0.1, anchors: { offset: 0 }, smoothWheel: true });
      const tick = (time: number) => {
        lenis?.raf(time);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    const update = () => {
      const story = storyRef.current;
      const explore = exploreRef.current;
      if (!story || !explore) return;
      const first = story.firstElementChild as HTMLElement | null;
      const height = first?.offsetHeight || window.innerHeight;
      const top = story.getBoundingClientRect().top + window.scrollY;
      const s = Math.min(STORY.length - 1, Math.max(0, (window.scrollY - top) / height));
      const rect = explore.getBoundingClientRect();
      const stage = stageRef.current;
      stage?.setStory(s);
      stage?.setInteractive(
        s >= 4.6 && rect.top < window.innerHeight * 0.4 && rect.bottom > window.innerHeight * 0.6,
      );
      stage?.setActive(rect.bottom > 0 && !document.hidden);
      document.documentElement.dataset.beat = STORY[Math.round(s)];
      setBeat(Math.round(s));
      // Arriving in Explore with nothing selected opens the story's protagonist.
      if (s >= 4.9 && !explored.current) {
        explored.current = true;
        setSelected((current) => current ?? world.impact.origin);
      }
    };
    window.addEventListener('scroll', update, { passive: true });
    document.addEventListener('visibilitychange', update);
    lenis?.on('scroll', update);
    update();
    return () => {
      cancelAnimationFrame(raf);
      lenis?.destroy();
      window.removeEventListener('scroll', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [world]);

  // Hero entrance: once, never on reduced motion, never hiding content if it does not run.
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from('.hero__line > span', {
        yPercent: 108,
        duration: 1.25,
        ease: 'expo.out',
        stagger: 0.1,
        delay: 0.1,
      });
      gsap.from('.hero [data-enter]', {
        opacity: 0,
        y: 16,
        duration: 1,
        ease: 'power3.out',
        stagger: 0.07,
        delay: 0.45,
      });
    });
    return () => ctx.revert();
  }, []);

  // Pin a small label on the selected node, so the panel and the scene name the same thing.
  const exploring = beat === STORY.length - 1;
  useEffect(() => {
    if (selected === null || !exploring) return;
    let raf = 0;
    const follow = () => {
      const el = selectedRef.current;
      const stage = stageRef.current;
      if (el && stage) {
        const p = stage.project(selected);
        el.style.opacity = p.visible ? '1' : '0';
        el.style.transform = `translate3d(${(p.x + 14).toFixed(1)}px, ${(p.y - 14).toFixed(1)}px, 0)`;
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [selected, exploring]);

  const preview = useCallback((node: number | null) => stageRef.current?.preview(node), []);
  const trace = useCallback(
    (plan: Parameters<TwinStage['trace']>[0]) => stageRef.current?.trace(plan),
    [],
  );

  // Follow the hovered node with a label while the pointer rests on it.
  useEffect(() => {
    const el = hoverRef.current;
    if (!el || hovered === null) return;
    let raf = 0;
    const follow = () => {
      const stage = stageRef.current;
      if (stage) {
        const p = stage.project(hovered);
        // Keep the card on screen: flip to the left of the node near the right edge, and up near
        // the bottom.
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const x = p.x + 18 + w > window.innerWidth - 12 ? p.x - 18 - w : p.x + 18;
        const y = Math.min(window.innerHeight - h - 12, Math.max(76, p.y - 16));
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [hovered]);

  const hoveredNode = hovered === null ? null : world.nodes[hovered];
  const selectedNode = selected === null ? null : world.nodes[selected];
  const still = `stills/${STORY[beat]}-${wide ? 'wide' : 'tall'}.jpg`;

  return (
    <>
      <a className="skip-link" href="#main">
        {copy.nav.skip}
      </a>

      <header className="nav">
        <div className="nav__inner">
          <a className="brand" href="#top" aria-label={copy.nav.home}>
            <Mark />
            <span>twin</span>
          </a>
          <nav aria-label={copy.nav.primary}>
            <button
              type="button"
              className="nav__toggle"
              aria-expanded={menu}
              aria-controls="nav-links"
              onClick={() => setMenu((open) => !open)}
            >
              {menu ? copy.nav.close : copy.nav.menu}
            </button>
            <ul id="nav-links" className="nav__links" data-open={menu}>
              {copy.nav.links.map(([href, label]) => (
                <li key={href}>
                  <a href={href} onClick={() => setMenu(false)}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="nav__end">
            <p className="nav__status">
              <span aria-hidden="true" />
              {copy.nav.status}
            </p>
            <LangSwitch />
          </div>
        </div>
      </header>

      <div className="scene" data-status={status} aria-hidden="true">
        <canvas ref={canvasRef} className="scene__canvas" />
        <div ref={labelsRef} className="scene__labels" />
        {selectedNode && selected !== hovered && exploring && (
          <div ref={selectedRef} className="stage-label stage-label--selected">
            <strong>{displayName(selectedNode.name)}</strong>
            <span>{copy.scene.selected}</span>
          </div>
        )}
        {hovered !== null && hoveredNode && (
          <div ref={hoverRef} className="stage-label stage-label--hover">
            <strong>{displayName(hoveredNode.name)}</strong>
            <span>
              {hoveredNode.kind.replaceAll('_', ' ')} · {declaredAt(world, hoveredNode)}
            </span>
            <HoverRelations world={world} node={hovered} copy={copy} />
          </div>
        )}
        {status === 'fallback' && (
          <img
            className="scene__still"
            src={still}
            alt=""
            onError={(event) => {
              event.currentTarget.style.display = 'none';
            }}
          />
        )}
        <div className="scene__veil" />
      </div>

      <main id="main">
        <div className="story" ref={storyRef}>
          <section className="beat hero" id="top" aria-labelledby="hero-title">
            <div className="beat__copy wrap">
              <p className="eyebrow" data-enter>
                {copy.hero.eyebrow}
              </p>
              <h1 id="hero-title" className="hero__title">
                <span className="hero__line">
                  <span>{copy.hero.title[0]}</span>
                </span>
                <span className="hero__line">
                  <span>
                    {copy.hero.title[1]} <em>{copy.hero.title[2]}</em>
                  </span>
                </span>
              </h1>
              <p className="hero__lede" data-enter>
                {copy.hero.lede}
              </p>
              <p className="hero__stack" data-enter>
                <span aria-hidden="true" />
                {copy.hero.stack}
              </p>
              <div className="actions" data-enter>
                <a className="button button--primary" href="#explore">
                  {copy.hero.primary}
                </a>
                <a className="button button--ghost" href="#read">
                  {copy.hero.secondary}
                </a>
              </div>
              <p className="hero__specimen" data-enter>
                {copy.hero.specimen(world.counts)}
              </p>
            </div>
            <p className="scroll-cue" aria-hidden="true">
              {copy.hero.scrollCue}
            </p>
          </section>

          {copy.chapters.map((chapter) => (
            <section
              key={chapter.id}
              className={`beat beat--${chapter.id}`}
              id={chapter.id}
              aria-labelledby={`${chapter.id}-title`}
            >
              <div className="beat__copy wrap">
                <p className="eyebrow">
                  <span>{chapter.index}</span> {chapter.kicker}
                </p>
                <h2 id={`${chapter.id}-title`}>{chapter.title}</h2>
                <p className="beat__body">{chapter.body}</p>
                <ChapterDetail id={chapter.id} world={world} copy={copy} />
                {chapter.note && <p className="beat__note">{chapter.note}</p>}
              </div>
            </section>
          ))}
        </div>

        <section className="explore" id="explore" ref={exploreRef} aria-labelledby="explore-title">
          <div className="wrap explore__inner">
            <div className="explore__head">
              <p className="eyebrow">
                <span>05</span> {copy.explore.kicker}
              </p>
              <h2 id="explore-title">{copy.explore.title}</h2>
              <p>{status === 'fallback' ? copy.explore.fallback : copy.explore.body}</p>
            </div>
            <Inspector
              world={world}
              selected={selected}
              onSelect={setSelected}
              onPreview={preview}
              onTrace={trace}
            />
          </div>
        </section>

        <section className="engine" id="engine" aria-labelledby="engine-title">
          <div className="wrap">
            <div className="section-head">
              <p className="eyebrow">
                <span>06</span> {copy.engine.kicker}
              </p>
              <h2 id="engine-title">{copy.engine.title}</h2>
            </div>
            <ol className="engine__steps">
              {copy.engine.steps.map((step, i) => (
                <li key={step.name}>
                  <span className="engine__index">{String(i + 1).padStart(2, '0')}</span>
                  <h3>{step.name}</h3>
                  <p>{step.detail}</p>
                </li>
              ))}
            </ol>
            <p className="engine__contract">
              <code>graph.json</code> {copy.engine.contract[0]} <code>file:line</code>{' '}
              {copy.engine.contract[1]}
            </p>
          </div>
        </section>

        <section className="scope" id="scope" aria-labelledby="scope-title">
          <div className="wrap">
            <div className="section-head">
              <p className="eyebrow">
                <span>07</span> {copy.scope.kicker}
              </p>
              <h2 id="scope-title">{copy.scope.title}</h2>
            </div>
            <div className="scope__grid">
              <article className="scope__today">
                <p className="scope__label">
                  <span aria-hidden="true" />
                  {copy.scope.today.label}
                </p>
                <h3>{copy.scope.today.title}</h3>
                <p>{copy.scope.today.body}</p>
              </article>
              <div className="scope__next">
                <p className="scope__label scope__label--next">{copy.scope.nextLabel}</p>
                <ul>
                  {copy.scope.next.map((item) => (
                    <li key={item.title}>
                      <h3>{item.title}</h3>
                      <p>{item.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="limits" id="limits" aria-labelledby="limits-title">
          <div className="wrap">
            <div className="section-head">
              <p className="eyebrow">
                <span>08</span> {copy.limits.kicker}
              </p>
              <h2 id="limits-title">{copy.limits.title}</h2>
            </div>
            <div className="limits__grid">
              {copy.limits.items.map((limit) => (
                <article key={limit.title}>
                  <h3>{limit.title}</h3>
                  <p>{limit.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="close">
        <div className="wrap close__inner">
          <div className="close__lead">
            <h2>{copy.close.title}</h2>
            <p>{copy.close.body}</p>
            <a className="button button--primary" href="#explore">
              {copy.close.cta}
            </a>
          </div>
          <p className="close__word" aria-hidden="true">
            twin
          </p>
          <div className="close__meta">
            <span>Twin v0.8.0</span>
            <span>
              {copy.close.specimen(world.counts.files)}{' '}
              <code>{specimen.provenance.graphSha256.slice(0, 12)}</code>
            </span>
          </div>
        </div>
      </footer>
    </>
  );
}
