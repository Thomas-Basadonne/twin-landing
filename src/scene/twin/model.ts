/**
 * Pure model of the "surface and twin" scene. No three.js here: everything is plain data so the
 * choreography, anchors and camera framing can be tested in Node.
 */
import { computeImpact, type RawEdge, type RawGap, type SpecimenData } from '../../lib/graph';

export type Vec3 = [number, number, number];

export const SHEET_W = 1.6;
export const SHEET_H = 2.08;
/** Fraction of the sheet height taken by the file header strip. */
export const SHEET_HEADER = 0.12;
/** Number of code rows a sheet can hold. Sources longer than this are rejected upstream. */
export const SHEET_ROWS = 24;
export const SHEET_ROW = (1 - SHEET_HEADER - 0.04) / SHEET_ROWS;
/** Height of the plan (the surface) above the glass. */
export const PLAN_Y = 0.32;

export type SheetGroup = 'discovery' | 'fixture' | 'pwa';
export type NodeLayer = 'config' | 'code' | 'api' | 'external';
export type EdgeFamily = 'code' | 'config' | 'api';

export interface Sheet {
  index: number;
  path: string;
  name: string;
  folder: string;
  group: SheetGroup;
  lines: string[];
  plan: Vec3;
  stack: Vec3;
  stackTurn: number;
  /** 0 = bottom of the ream. */
  stackLevel: number;
}

export interface TwinNode {
  index: number;
  id: string;
  name: string;
  kind: string;
  layer: NodeLayer;
  sheet: number;
  line: number;
  position: Vec3;
  anchor: Vec3 | null;
}

export interface TwinEdge {
  index: number;
  id: string;
  type: string;
  family: EdgeFamily;
  source: number;
  target: number;
  disabled: boolean;
  sheet: number;
  line: number;
}

export interface TwinGap {
  index: number;
  reason: string;
  sheet: number;
  line: number;
  anchor: Vec3;
  end: Vec3;
}

export interface ImpactPlan {
  origin: number;
  /** Node index → BFS depth (origin is 0). */
  nodeDepth: Map<number, number>;
  /** Edge index → depth at which the witness traverses it. */
  edgeDepth: Map<number, number>;
  /** Witness edges the trace walks from target to source (inbound relations). */
  edgeReverse: Set<number>;
  /** Sheet lines lit by the trace, with the depth that reaches them. */
  lines: Array<{ sheet: number; line: number; depth: number }>;
  excludedSheets: number[];
  hits: number;
  excluded: number;
  maxDepth: number;
}

export interface Box {
  min: Vec3;
  max: Vec3;
}

export interface World {
  sheets: Sheet[];
  nodes: TwinNode[];
  edges: TwinEdge[];
  gaps: TwinGap[];
  impact: ImpactPlan;
  boxes: { stack: Box; surface: Box; twin: Box; all: Box; under: Box; impact: Box; gaps: Box };
  counts: { files: number; lines: number; nodes: number; edges: number; gaps: number };
}

export interface SourceFile {
  path: string;
  lines: string[];
}

const SURFACE = /^(magento\/app\/code\/Acme\/|pwa\/src\/)/;

const CONFIG_KINDS = new Set([
  'preference',
  'plugin',
  'virtual_type',
  'event',
  'module',
  'rest_route',
  'observer',
]);
const API_KINDS = new Set(['graphql_field', 'type', 'pwa_operation', 'pwa_fragment']);
const CONFIG_EDGES = new Set([
  'PREFERS',
  'DECORATES',
  'CONFIGURED_AS',
  'CREATES',
  'LISTENS_TO',
  'DISPATCHES',
  'IMPLEMENTED_BY',
]);
const API_EDGES = new Set(['CONSUMES', 'SPREADS', 'RESOLVES', 'EXPOSES']);

export const IMPACT_ORIGIN = 'php:class:Acme\\TwinDiscovery\\Model\\Catalog';
/** One traversal budget for the story, the scene and the inspector, so they always agree. */
export const IMPACT_OPTIONS = { depth: 3, limit: 200 } as const;
export const STACK_TOP = 'TwinDiscovery/Model/Catalog.php';

/** Where a node is declared, short enough for a label: `Resolver/Catalog.php:9`. */
export function declaredAt(world: Pick<World, 'sheets'>, node: TwinNode): string {
  const sheet = world.sheets[node.sheet];
  if (!sheet) return 'external';
  const folder = sheet.folder.split('/').at(-1);
  return `${folder ? `${folder}/` : ''}${sheet.name}:${node.line}`;
}

/** Short, readable name: the last segment of a namespaced identifier. */
export function displayName(name: string): string {
  return name.split('\\').at(-1) || name;
}

function layerOf(kind: string, external: boolean): NodeLayer {
  if (external || kind === 'external') return 'external';
  if (CONFIG_KINDS.has(kind)) return 'config';
  if (API_KINDS.has(kind)) return 'api';
  return 'code';
}

export const LAYER_Y: Record<NodeLayer, number> = {
  config: -1.25,
  code: -2.75,
  api: -4.25,
  external: -5.6,
};

function groupOf(path: string): SheetGroup {
  if (path.startsWith('pwa/')) return 'pwa';
  return path.includes('/TwinFixture/') ? 'fixture' : 'discovery';
}

function folderOf(path: string): string {
  const parts = path.split('/');
  const module = parts.indexOf('Acme');
  if (module >= 0) return parts.slice(module + 1, -1).join('/');
  return parts.slice(1, -1).join('/');
}

/** Deterministic hash in [0, 1). */
function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

const PLAN_GAP_X = 1.95;
const PLAN_GAP_Z = 2.45;

function planLayout(
  sheets: Array<Omit<Sheet, 'plan' | 'stack' | 'stackTurn' | 'stackLevel'>>,
): Map<number, Vec3> {
  const result = new Map<number, Vec3>();
  // Two Magento modules side by side, the PWA sources in a row in front of them.
  const districts: Record<SheetGroup, { cols: number; origin: [number, number] }> = {
    discovery: { cols: 3, origin: [-6.3, -6.55] },
    fixture: { cols: 3, origin: [0.45, -6.55] },
    pwa: { cols: 6, origin: [-6.3, 3.85] },
  };
  for (const group of ['discovery', 'fixture', 'pwa'] as const) {
    const members = sheets.filter((sheet) => sheet.group === group);
    const { cols, origin } = districts[group];
    members.forEach((sheet, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      result.set(sheet.index, [
        origin[0] + col * PLAN_GAP_X + SHEET_W / 2,
        PLAN_Y,
        origin[1] + row * PLAN_GAP_Z + SHEET_H / 2,
      ]);
    });
  }
  return result;
}

/** World position of the start of a code row on a sheet lying flat at its plan position. */
export function lineAnchor(sheet: Pick<Sheet, 'plan'>, line: number): Vec3 {
  const [cx, y, cz] = sheet.plan;
  const row = Math.max(1, Math.min(SHEET_ROWS, line));
  const v = SHEET_HEADER + (row - 0.5) * SHEET_ROW;
  return [cx - SHEET_W * 0.3, y, cz - SHEET_H / 2 + v * SHEET_H];
}

function emptyBox(): Box {
  return { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
}

function grow(box: Box, p: Vec3, pad = 0): void {
  for (let i = 0; i < 3; i += 1) {
    box.min[i] = Math.min(box.min[i], p[i] - pad);
    box.max[i] = Math.max(box.max[i], p[i] + pad);
  }
}

function sheetCorners(center: Vec3): Vec3[] {
  const [x, y, z] = center;
  return [
    [x - SHEET_W / 2, y, z - SHEET_H / 2],
    [x + SHEET_W / 2, y, z + SHEET_H / 2],
  ];
}

/**
 * The potential-impact plan of one origin, mapped onto the world: node and edge depths, the
 * direction each witness relation is walked, the lines it lights and the excluded declarations.
 * Used by the story (from Catalog) and by the explorer (from any selected node).
 */
export function planImpact(
  data: SpecimenData,
  nodes: TwinNode[],
  edges: TwinEdge[],
  originId: string,
): ImpactPlan {
  const nodeIndex = new Map(nodes.map((node) => [node.id, node.index]));
  const edgeIndex = new Map(edges.map((edge) => [edge.id, edge.index]));
  const origin = nodeIndex.get(originId) ?? 0;
  const result = computeImpact(data, originId, IMPACT_OPTIONS);
  const nodeDepth = new Map<number, number>([[origin, 0]]);
  const edgeDepth = new Map<number, number>();
  const edgeReverse = new Set<number>();
  for (const hit of result.hits) {
    const target = nodeIndex.get(hit.id);
    if (target !== undefined) nodeDepth.set(target, hit.distance);
    hit.witnessRelations.forEach((step, i) => {
      const index = edgeIndex.get(step.edge);
      if (index !== undefined) {
        edgeDepth.set(index, Math.min(edgeDepth.get(index) ?? Infinity, i + 1));
        // 'in' means the trace arrived through an inbound relation: it travels target → source.
        if (step.direction === 'in') edgeReverse.add(index);
      }
    });
  }
  const lines = [...nodeDepth.entries()]
    .map(([index, depth]) => ({ node: nodes[index], depth }))
    .filter(({ node }) => node.sheet >= 0)
    .map(({ node, depth }) => ({ sheet: node.sheet, line: node.line, depth }));
  const excludedSheets = [
    ...new Set(
      result.excluded
        .map((entry) => nodes[nodeIndex.get(entry.id) ?? -1]?.sheet)
        .filter((sheet): sheet is number => typeof sheet === 'number' && sheet >= 0),
    ),
  ];
  return {
    origin,
    nodeDepth,
    edgeDepth,
    edgeReverse,
    lines,
    excludedSheets,
    hits: result.hits.length,
    excluded: result.excluded.length,
    maxDepth: Math.max(0, ...nodeDepth.values()),
  };
}

export function buildWorld(data: SpecimenData, sources: { files: SourceFile[] }): World {
  const files = sources.files.filter((file) => SURFACE.test(file.path));
  const base = files.map((file, index) => ({
    index,
    path: file.path,
    name: file.path.split('/').at(-1) ?? file.path,
    folder: folderOf(file.path),
    group: groupOf(file.path),
    lines: file.lines,
  }));
  const plan = planLayout(base);
  const stackHeight = 0.05;
  // The ream is ordered so the protagonist of the story, Model/Catalog.php, lies on top.
  const rank = new Map(
    [...base]
      .sort(
        (a, b) =>
          Number(a.path.endsWith(STACK_TOP)) - Number(b.path.endsWith(STACK_TOP)) ||
          unit(a.path) - unit(b.path),
      )
      .map((sheet, i) => [sheet.index, i]),
  );
  const sheets: Sheet[] = base.map((sheet) => {
    const jitter = unit(sheet.path);
    const level = rank.get(sheet.index) ?? 0;
    const top = level === base.length - 1;
    return {
      ...sheet,
      plan: plan.get(sheet.index) ?? [0, PLAN_Y, 0],
      stack: [
        top ? 0 : (jitter - 0.5) * 0.16,
        0.55 + level * stackHeight,
        top ? 0 : (unit(`${sheet.path}z`) - 0.5) * 0.16,
      ],
      stackTurn: top ? 0.08 : (jitter - 0.5) * 0.42,
      stackLevel: level,
    };
  });
  const sheetByPath = new Map(sheets.map((sheet) => [sheet.path, sheet]));

  const surfaceIds = new Set(
    data.nodes
      .filter((node) => {
        const file = node.evidence?.file;
        return typeof file === 'string' && sheetByPath.has(file);
      })
      .map((node) => node.id),
  );
  const rawEdges: RawEdge[] = data.edges.filter(
    (edge) => surfaceIds.has(edge.source) || surfaceIds.has(edge.target),
  );
  const ids = new Set(surfaceIds);
  for (const edge of rawEdges) {
    ids.add(edge.source);
    ids.add(edge.target);
  }

  const source = data.nodes.filter((node) => ids.has(node.id));
  const perSheet = new Map<number, number>();
  const nodes: TwinNode[] = source.map((node, index) => {
    const sheet = node.evidence?.file ? sheetByPath.get(node.evidence.file) : undefined;
    const layer = layerOf(node.kind, node.external || !sheet);
    const line = node.evidence?.line ?? 0;
    let position: Vec3 = [0, LAYER_Y[layer], 0];
    if (sheet) {
      const slot = perSheet.get(sheet.index) ?? 0;
      perSheet.set(sheet.index, slot + 1);
      const angle = slot * 2.399963 + unit(node.id) * 0.6;
      const radius = slot === 0 ? 0.14 : 0.32 + 0.16 * Math.sqrt(slot);
      position = [
        sheet.plan[0] + Math.cos(angle) * radius,
        LAYER_Y[layer] + (unit(`${node.id}y`) - 0.5) * 0.5,
        sheet.plan[2] + Math.sin(angle) * radius * 1.25,
      ];
    }
    return {
      index,
      id: node.id,
      name: node.name,
      kind: node.kind,
      layer,
      sheet: sheet ? sheet.index : -1,
      line: sheet ? line : 0,
      position,
      anchor: sheet ? lineAnchor(sheet, line) : null,
    };
  });
  const nodeIndex = new Map(nodes.map((node) => [node.id, node.index]));

  // Externals have no file: they hang below the centroid of the nodes that point at them.
  for (const node of nodes) {
    if (node.sheet >= 0) continue;
    const neighbours = rawEdges
      .filter((edge) => edge.source === node.id || edge.target === node.id)
      .map(
        (edge) => nodes[nodeIndex.get(edge.source === node.id ? edge.target : edge.source) ?? -1],
      )
      .filter((other) => other && other.sheet >= 0);
    if (neighbours.length > 0) {
      const sum = neighbours.reduce<[number, number]>(
        (acc, other) => [acc[0] + other.position[0], acc[1] + other.position[2]],
        [0, 0],
      );
      const spread = unit(node.id) * Math.PI * 2;
      node.position = [
        sum[0] / neighbours.length + Math.cos(spread) * 0.55,
        LAYER_Y.external + (unit(`${node.id}y`) - 0.5) * 0.3,
        sum[1] / neighbours.length + Math.sin(spread) * 0.55,
      ];
    }
  }

  const edges: TwinEdge[] = rawEdges.map((edge, index) => {
    const sheet = edge.evidence?.file ? sheetByPath.get(edge.evidence.file) : undefined;
    return {
      index,
      id: edge.id,
      type: edge.type,
      family: CONFIG_EDGES.has(edge.type) ? 'config' : API_EDGES.has(edge.type) ? 'api' : 'code',
      source: nodeIndex.get(edge.source) ?? -1,
      target: nodeIndex.get(edge.target) ?? -1,
      disabled: edge.disabled === true,
      sheet: sheet ? sheet.index : -1,
      line: edge.evidence?.line ?? 0,
    };
  });

  const gaps: TwinGap[] = data.gaps
    .filter((gap: RawGap) => gap.evidence?.file && sheetByPath.has(gap.evidence.file))
    .map((gap, index) => {
      const sheet = sheetByPath.get(gap.evidence?.file ?? '') as Sheet;
      const line = gap.evidence?.line ?? 1;
      const anchor = lineAnchor(sheet, line);
      return {
        index,
        reason: gap.reason,
        sheet: sheet.index,
        line,
        anchor,
        end: [
          anchor[0] + (unit(`${index}gx`) - 0.5) * 0.5,
          -1.9 - unit(`${index}gy`) * 1.1,
          anchor[2],
        ],
      };
    });

  const impact = planImpact(data, nodes, edges, IMPACT_ORIGIN);

  const stack = emptyBox();
  for (const sheet of sheets) {
    grow(stack, [sheet.stack[0] - SHEET_H / 2, sheet.stack[1], sheet.stack[2] - SHEET_H / 2]);
    grow(stack, [sheet.stack[0] + SHEET_H / 2, sheet.stack[1], sheet.stack[2] + SHEET_H / 2]);
  }
  const surface = emptyBox();
  for (const sheet of sheets) for (const corner of sheetCorners(sheet.plan)) grow(surface, corner);
  const twin = emptyBox();
  for (const node of nodes) grow(twin, node.position, 0.15);
  const all = emptyBox();
  for (const box of [surface, twin]) {
    grow(all, box.min);
    grow(all, box.max);
  }
  // The structure seen from below: every node, up to the underside of the glass.
  const under = emptyBox();
  grow(under, twin.min);
  grow(under, [twin.max[0], 0.3, twin.max[2]]);
  // The trace: every node it reaches, plus the glass right above them, where their lines light up.
  const impactBox = emptyBox();
  for (const index of impact.nodeDepth.keys()) {
    const [x, y, z] = nodes[index].position;
    grow(impactBox, [x, y, z], 0.45);
    grow(impactBox, [x, 0.1, z], 0.45);
  }
  // Unknowns live at the surface: the declaring lines and the threads that end in nothing.
  const gapBox = emptyBox();
  for (const gap of gaps) {
    grow(gapBox, gap.anchor, 0.35);
    grow(gapBox, gap.end, 0.35);
  }

  return {
    sheets,
    nodes,
    edges,
    gaps,
    impact,
    boxes: { stack, surface, twin, all, under, impact: impactBox, gaps: gapBox },
    counts: {
      files: sheets.length,
      lines: sheets.reduce((sum, sheet) => sum + sheet.lines.length, 0),
      nodes: nodes.length,
      edges: edges.length,
      gaps: gaps.length,
    },
  };
}

/* ------------------------------------------------------------------------------------------ */
/* Camera framing                                                                             */
/* ------------------------------------------------------------------------------------------ */

export interface Region {
  /** Region of the canvas reserved for the scene, as fractions of the full canvas. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

function corners(box: Box): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [box.min[0], box.max[0]])
    for (const y of [box.min[1], box.max[1]])
      for (const z of [box.min[2], box.max[2]]) out.push([x, y, z]);
  return out;
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function normalize(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function direction(azimuth: number, elevation: number): Vec3 {
  return [
    Math.cos(elevation) * Math.sin(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.cos(azimuth),
  ];
}

/**
 * Distance along `dir` (unit vector from target to camera) at which every corner of `box`
 * projects inside the region, for a symmetric frustum of vertical field `fov` (radians).
 * The region is expressed as the fraction of the full-canvas half-extent available.
 */
export function fitPose(
  box: Box,
  dir: Vec3,
  fov: number,
  aspect: number,
  region: Region,
  margin = 1.08,
): CameraPose {
  const target: Vec3 = [
    (box.min[0] + box.max[0]) / 2,
    (box.min[1] + box.max[1]) / 2,
    (box.min[2] + box.max[2]) / 2,
  ];
  const back = normalize(dir);
  const worldUp: Vec3 = Math.abs(back[1]) > 0.99 ? [0, 0, -1] : [0, 1, 0];
  const right = normalize(cross(worldUp, back));
  const up = cross(back, right);
  const tanY = Math.tan(fov / 2) * region.height;
  const tanX = Math.tan(fov / 2) * aspect * region.width;
  let distance = 0;
  for (const corner of corners(box)) {
    const r = sub(corner, target);
    const along = dot(r, back);
    distance = Math.max(
      distance,
      along + (Math.abs(dot(r, right)) * margin) / tanX,
      along + (Math.abs(dot(r, up)) * margin) / tanY,
    );
  }
  return {
    target,
    position: [
      target[0] + back[0] * distance,
      target[1] + back[1] * distance,
      target[2] + back[2] * distance,
    ],
  };
}

/** Projects a world point with a camera at `pose` looking at its target; returns NDC. */
export function projectPoint(
  point: Vec3,
  pose: CameraPose,
  fov: number,
  aspect: number,
): [number, number] {
  const back = normalize(sub(pose.position, pose.target));
  const worldUp: Vec3 = Math.abs(back[1]) > 0.99 ? [0, 0, -1] : [0, 1, 0];
  const right = normalize(cross(worldUp, back));
  const up = cross(back, right);
  const r = sub(point, pose.position);
  const depth = -dot(r, back);
  const t = Math.tan(fov / 2);
  return [dot(r, right) / (depth * t * aspect), dot(r, up) / (depth * t)];
}

/* ------------------------------------------------------------------------------------------ */
/* Story                                                                                       */
/* ------------------------------------------------------------------------------------------ */

export const STORY = ['surface', 'read', 'twin', 'impact', 'unknowns', 'explore'] as const;
export type StoryChapter = (typeof STORY)[number];

export interface StoryShot {
  frame: keyof World['boxes'];
  /** Frame used on tall (portrait) layouts, where the copy leaves less room. */
  tallFrame?: keyof World['boxes'];
  azimuth: number;
  elevation: number;
}

/**
 * Above the glass while the subject is the code (ream, scan, unknown lines); below it while the
 * subject is the structure. The camera crosses the glass only between chapters, while the nodes
 * drop, so the dive itself shows where the twin comes from.
 */
export const SHOTS: Record<StoryChapter, StoryShot> = {
  surface: { frame: 'stack', azimuth: -0.5, elevation: 0.62 },
  read: { frame: 'surface', azimuth: -0.12, elevation: 1.05 },
  twin: { frame: 'under', azimuth: -0.46, elevation: -0.06 },
  impact: { frame: 'impact', tallFrame: 'under', azimuth: 0.36, elevation: -0.1 },
  unknowns: { frame: 'gaps', tallFrame: 'surface', azimuth: -0.7, elevation: 0.42 },
  explore: { frame: 'under', azimuth: -0.3, elevation: -0.04 },
};

export interface StoryState {
  /** Interpolation between two adjacent shots. */
  from: StoryChapter;
  to: StoryChapter;
  blend: number;
  /** 0 = ream, 1 = sheets dealt on the plan. */
  deal: number;
  /** Scan sweep across the plan, 0 → 1. */
  scan: number;
  /** Nodes surfacing below the glass. */
  twin: number;
  /** Relations growing along their direction. */
  edges: number;
  /** Impact wavefront, in BFS depths (0 → maxDepth + 1). */
  impact: number;
  /** Unresolved threads. */
  gaps: number;
  /** Interactive exploration enabled. */
  explore: boolean;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function smooth(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function ramp(s: number, start: number, end: number): number {
  return smooth((s - start) / (end - start));
}

/**
 * `s` is a continuous story position: chapter index plus progress through that chapter
 * (0 → STORY.length - 1). Each parameter ramps inside a window so every state is reachable and
 * reversible by scrolling back.
 */
export function storyAt(s: number, impactDepth: number): StoryState {
  const max = STORY.length - 1;
  const clamped = Math.min(max, Math.max(0, s));
  const index = Math.min(max - 1, Math.floor(clamped));
  const local = clamped - index;
  // A chapter's shot is held while its copy is read (s ∈ [i, i + 0.45]); the camera then travels
  // to the next shot so it lands exactly when the next chapter reaches the top of the viewport.
  const blend = clamped >= max ? 1 : smooth((local - 0.45) / 0.55);
  return {
    from: STORY[index],
    to: STORY[Math.min(max, index + 1)],
    blend,
    // Content completes while its chapter copy is pinned (s ∈ [i - 0.15, i + 0.4]).
    deal: ramp(clamped, 0.45, 1),
    scan: ramp(clamped, 0.85, 1.4),
    twin: ramp(clamped, 1.45, 2.05),
    edges: ramp(clamped, 1.85, 2.35),
    impact: ramp(clamped, 2.6, 3.3) * (impactDepth + 1) * (1 - ramp(clamped, 3.5, 3.9) * 0.65),
    gaps: ramp(clamped, 3.6, 4.2) * (1 - ramp(clamped, 4.6, 5) * 0.5),
    explore: clamped > 4.5,
  };
}
