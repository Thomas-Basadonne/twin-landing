import { describe, expect, it } from 'vitest';
import sources from '../src/data/sources.json';
import specimen from '../src/data/specimen.json';
import { computeImpact, type SpecimenData } from '../src/lib/graph';
import {
  buildWorld,
  direction,
  fitPose,
  IMPACT_OPTIONS,
  IMPACT_ORIGIN,
  PLAN_Y,
  planImpact,
  projectPoint,
  SHEET_H,
  SHEET_ROWS,
  SHEET_W,
  SHOTS,
  STORY,
  type StoryShot,
  storyAt,
} from '../src/scene/twin/model';

const world = buildWorld(specimen as unknown as SpecimenData, sources);

describe('surface and twin model', () => {
  it('puts Model/Catalog.php on top of the ream', () => {
    const top = world.sheets.reduce((a, b) => (a.stackLevel > b.stackLevel ? a : b));
    expect(top.path.endsWith('TwinDiscovery/Model/Catalog.php')).toBe(true);
    expect(new Set(world.sheets.map((sheet) => sheet.stackLevel)).size).toBe(30);
  });

  it('turns every synthetic Magento and PWA source file into one sheet with its real lines', () => {
    expect(world.counts.files).toBe(30);
    expect(world.counts.lines).toBe(286);
    expect(new Set(world.sheets.map((sheet) => sheet.path)).size).toBe(30);
    for (const sheet of world.sheets) {
      expect(sheet.lines.length).toBeLessThanOrEqual(SHEET_ROWS);
      expect(sheet.plan[1]).toBe(PLAN_Y);
    }
    const catalog = world.sheets.find((sheet) => sheet.path.endsWith('Model/Catalog.php'));
    expect(catalog?.lines[6]).toBe('final class Catalog implements CatalogInterface');
  });

  it('never lets two sheets overlap on the plan', () => {
    for (const a of world.sheets) {
      for (const b of world.sheets) {
        if (a.index >= b.index) continue;
        const apart =
          Math.abs(a.plan[0] - b.plan[0]) >= SHEET_W || Math.abs(a.plan[2] - b.plan[2]) >= SHEET_H;
        expect(apart, `${a.path} overlaps ${b.path}`).toBe(true);
      }
    }
  });

  it('anchors each declared node to its own file and line, and keeps the twin below the glass', () => {
    const anchored = world.nodes.filter((node) => node.sheet >= 0);
    expect(anchored.length).toBeGreaterThan(70);
    for (const node of anchored) {
      const sheet = world.sheets[node.sheet];
      expect(node.line).toBeGreaterThanOrEqual(1);
      expect(node.line).toBeLessThanOrEqual(sheet.lines.length);
      expect(node.anchor?.[1]).toBe(PLAN_Y);
      expect(Math.abs((node.anchor?.[2] ?? 0) - sheet.plan[2])).toBeLessThan(SHEET_H / 2);
    }
    for (const node of world.nodes) expect(node.position[1]).toBeLessThan(-0.5);
    const external = world.nodes.filter((node) => node.layer === 'external');
    expect(external.every((node) => node.sheet === -1 && node.anchor === null)).toBe(true);
  });

  it('keeps every relation with a valid direction and both endpoints', () => {
    expect(world.counts.edges).toBe(66);
    for (const edge of world.edges) {
      expect(world.nodes[edge.source]).toBeDefined();
      expect(world.nodes[edge.target]).toBeDefined();
      expect(edge.source).not.toBe(edge.target);
    }
  });

  it('keeps unresolved declarations visible as anchored threads that end without a node', () => {
    expect(world.counts.gaps).toBe(13);
    for (const gap of world.gaps) {
      expect(gap.anchor[1]).toBe(PLAN_Y);
      expect(gap.end[1]).toBeLessThan(0);
      expect(gap.line).toBeLessThanOrEqual(world.sheets[gap.sheet].lines.length);
    }
  });

  it('traces impact from Catalog with the released policy and excludes the disabled plugin', () => {
    expect(world.nodes[world.impact.origin].id).toBe(IMPACT_ORIGIN);
    expect(world.impact.hits).toBe(6);
    expect(world.impact.excluded).toBe(1);
    expect(world.impact.maxDepth).toBe(3);
    const disabled = world.impact.excludedSheets.map((index) => world.sheets[index].name);
    expect(disabled).toEqual(['di.xml']);
    for (const [edge, depth] of world.impact.edgeDepth) {
      expect(depth).toBeGreaterThanOrEqual(1);
      expect(world.edges[edge].disabled).toBe(false);
    }
  });
});

describe('camera framing', () => {
  const fov = (34 * Math.PI) / 180;
  const regions = [
    { name: 'desktop', aspect: 1440 / 900, region: { x: 0.38, y: 0, width: 0.62, height: 1 } },
    { name: 'mobile', aspect: 390 / 844, region: { x: 0, y: 0, width: 1, height: 0.56 } },
  ];

  for (const { name, aspect, region } of regions) {
    for (const chapter of STORY) {
      const shot: StoryShot = SHOTS[chapter];
      const frame = name === 'mobile' ? (shot.tallFrame ?? shot.frame) : shot.frame;
      it(`fits the ${frame} box inside the ${name} region for ${chapter}`, () => {
        const box = world.boxes[frame];
        const pose = fitPose(
          box,
          direction(SHOTS[chapter].azimuth, SHOTS[chapter].elevation),
          fov,
          aspect,
          region,
        );
        for (const x of [box.min[0], box.max[0]])
          for (const y of [box.min[1], box.max[1]])
            for (const z of [box.min[2], box.max[2]]) {
              const [nx, ny] = projectPoint([x, y, z], pose, fov, aspect);
              expect(Math.abs(nx)).toBeLessThanOrEqual(region.width + 1e-6);
              expect(Math.abs(ny)).toBeLessThanOrEqual(region.height + 1e-6);
            }
      });
    }
  }

  // After the scan the structure is the subject: the camera watches it from below the glass,
  // so paper never sits between the viewer and the graph that is forming.
  for (const { name, aspect, region } of regions) {
    for (const chapter of ['twin', 'impact', 'explore'] as const) {
      it(`places the ${chapter} camera below the glass on ${name}`, () => {
        const shot: StoryShot = SHOTS[chapter];
        const box = world.boxes[name === 'mobile' ? (shot.tallFrame ?? shot.frame) : shot.frame];
        const pose = fitPose(
          box,
          direction(SHOTS[chapter].azimuth, SHOTS[chapter].elevation),
          fov,
          aspect,
          region,
        );
        expect(pose.position[1]).toBeLessThan(-0.3);
      });
    }
  }

  it('frames the impact shot on the nodes the trace reaches', () => {
    const box = world.boxes.impact;
    for (const index of world.impact.nodeDepth.keys()) {
      const [x, y, z] = world.nodes[index].position;
      expect(x).toBeGreaterThanOrEqual(box.min[0]);
      expect(x).toBeLessThanOrEqual(box.max[0]);
      expect(y).toBeGreaterThanOrEqual(box.min[1]);
      expect(z).toBeLessThanOrEqual(box.max[2]);
    }
    const span = (b: typeof box) => (b.max[0] - b.min[0]) * (b.max[2] - b.min[2]);
    expect(span(box)).toBeLessThan(span(world.boxes.all));
  });
});

describe('story choreography', () => {
  it('starts as a ream with nothing below the glass', () => {
    const state = storyAt(0, 3);
    expect(state).toMatchObject({ deal: 0, scan: 0, twin: 0, edges: 0, impact: 0, gaps: 0 });
    expect(state.explore).toBe(false);
  });

  it('deals, scans, reveals, connects, traces, then exposes unknowns in order', () => {
    const order = ['deal', 'scan', 'twin', 'edges'] as const;
    const firstFull = order.map((key) => {
      for (let s = 0; s <= 5; s += 0.01) if (storyAt(s, 3)[key] >= 0.999) return s;
      return Infinity;
    });
    expect(firstFull).toEqual([...firstFull].sort((a, b) => a - b));
    expect(storyAt(3.35, 3).impact).toBeCloseTo(4, 3);
    expect(storyAt(4.4, 3).gaps).toBeCloseTo(1, 3);
    expect(storyAt(5, 3).explore).toBe(true);
  });

  it('holds each chapter shot while its copy reaches the top of the viewport', () => {
    STORY.slice(0, -1).forEach((chapter, i) => {
      for (const local of [0, 0.2, 0.45]) {
        const state = storyAt(i + local, 3);
        expect(state.from).toBe(chapter);
        expect(state.blend).toBeCloseTo(0, 9);
      }
    });
    expect(storyAt(5, 3)).toMatchObject({ to: 'explore', blend: 1 });
  });

  it('records the real traversal direction of inbound witness relations', () => {
    for (const edge of world.impact.edgeReverse) {
      const relation = world.edges[edge];
      const sourceDepth = world.impact.nodeDepth.get(relation.source) ?? -1;
      const targetDepth = world.impact.nodeDepth.get(relation.target) ?? -1;
      expect(sourceDepth).toBeGreaterThan(targetDepth);
    }
    expect(world.impact.edgeReverse.size).toBeGreaterThan(0);
  });

  it('is continuous: doubling the sampling halves the largest step', () => {
    const maxStep = (n: number) => {
      let worst = 0;
      let previous = storyAt(0, 3);
      for (let i = 1; i <= n; i += 1) {
        const next = storyAt((i / n) * 5, 3);
        for (const key of ['deal', 'scan', 'twin', 'edges', 'impact', 'gaps'] as const) {
          worst = Math.max(worst, Math.abs(next[key] - previous[key]));
        }
        previous = next;
      }
      return worst;
    };
    expect(maxStep(2000) / maxStep(1000)).toBeLessThan(0.6);
  });
});

describe('potential impact from any node', () => {
  const data = specimen as unknown as SpecimenData;
  for (const name of ['CatalogReader', 'CatalogPlugin', 'acmeCatalog']) {
    it(`maps the policy result from ${name} onto the world`, () => {
      const origin = world.nodes.find((node) => node.name.split('\\').at(-1) === name);
      expect(origin, name).toBeDefined();
      if (!origin) return;
      const plan = planImpact(data, world.nodes, world.edges, origin.id);
      const result = computeImpact(data, origin.id, IMPACT_OPTIONS);
      expect(plan.origin).toBe(origin.index);
      expect(plan.nodeDepth.get(origin.index)).toBe(0);
      expect(plan.hits).toBe(result.hits.length);
      for (const hit of result.hits) {
        const index = world.nodes.findIndex((node) => node.id === hit.id);
        if (index >= 0) expect(plan.nodeDepth.get(index)).toBe(hit.distance);
      }
      for (const edge of plan.edgeDepth.keys()) expect(world.edges[edge].disabled).toBe(false);
    });
  }
});
