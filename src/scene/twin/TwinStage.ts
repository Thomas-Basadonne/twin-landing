import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  VignetteEffect,
} from 'postprocessing';
import * as THREE from 'three';
import type { Copy } from '../../content';
import type { Quality } from '../quality';
import { drawAtlas } from './atlas';
import {
  type Box,
  declaredAt,
  direction,
  displayName,
  fitPose,
  type ImpactPlan,
  LAYER_Y,
  type Region,
  SHEET_H,
  SHEET_HEADER,
  SHEET_ROW,
  SHEET_ROWS,
  SHEET_W,
  SHOTS,
  STORY,
  type StoryChapter,
  smooth,
  storyAt,
  type Vec3,
  type World,
} from './model';
import {
  curtainFragment,
  curtainVertex,
  glassFragment,
  glassVertex,
  nodeFragment,
  nodeVertex,
  ribbonFragment,
  ribbonVertex,
  shadowFragment,
  shadowVertex,
  sheetFragment,
  sheetVertex,
} from './shaders';

const FOV = 34;
const MIRROR = new THREE.Matrix4().makeScale(1, -1, 1);
const SEGMENTS = 24;

const COLORS = {
  ink: '#0b0c0a',
  glass: '#0e100e',
  glassLine: '#d8d1c1',
  signal: '#ff5b1f',
  layer: { config: '#a9c69c', code: '#efe8da', api: '#93b5de', external: '#74766f' },
  family: { code: '#d9d2c3', config: '#a9c69c', api: '#93b5de' },
  thread: '#cfc8b8',
  gap: '#e3b661',
} as const;

function linear(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

export interface StageLabel {
  /** A node index, or a fixed world position for structural captions. */
  node: number | Vec3;
  title: string;
  detail: string;
  from: number;
  to: number;
  kind: 'node' | 'caption' | 'gap';
}

export interface StageOptions {
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  world: World;
  quality: Quality;
  reducedMotion: boolean;
  onSelect: (node: number | null) => void;
  onHover: (node: number | null) => void;
  /** Words the scene writes into its labels, in the page language. */
  text: StageText;
}

export interface StageText {
  scene: Copy['scene'];
  reasons: Copy['reasons'];
}

interface Shot {
  target: THREE.Vector3;
  azimuth: number;
  elevation: number;
  distance: number;
  /** Where the scene's centre sits on screen (x on wide layouts, y on tall ones). */
  centre: number;
}

/**
 * One persistent stage for the whole story. The DOM drives a continuous story position; the stage
 * turns it into sheet poses, uniforms and a fitted camera. Nothing here owns page content.
 */
export class TwinStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer | null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  private readonly world: World;
  private readonly options: StageOptions;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly sheetMesh: THREE.InstancedMesh;
  private readonly shadowMesh: THREE.InstancedMesh;
  private readonly mirrorMesh: THREE.InstancedMesh;
  private readonly curtain: THREE.Mesh;
  private readonly curtainUniforms: Record<string, THREE.IUniform>;
  private readonly shadowUniforms: Record<string, THREE.IUniform>;
  private readonly sheetUniforms: Record<string, THREE.IUniform>;
  private readonly nodeUniforms: Record<string, THREE.IUniform>;
  private readonly ribbonUniforms: Record<string, THREE.IUniform>;
  private readonly glassUniforms: Record<string, THREE.IUniform>;
  private readonly state: THREE.DataTexture;
  private readonly stateData: Uint8Array;
  private readonly labelEls: Array<{ el: HTMLElement; label: StageLabel }> = [];
  private last = 0;
  private readonly shots = new Map<StoryChapter, Shot>();
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraPosition = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly mirror = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private story = 0;
  private active = true;
  private frame = 0;
  private time = 0;
  private hover = -1;
  private selected = -1;
  private focus = 0;
  private dragAzimuth = 0;
  private dragElevation = 0;
  private sheetGeometry!: THREE.BufferGeometry;
  private depthAttr!: THREE.InstancedBufferAttribute;
  private paramsAttr!: THREE.InstancedBufferAttribute;
  /** The plan the scene currently shows: the story's (from Catalog) or the reader's trace. */
  private plan: ImpactPlan;
  private explorePlan: ImpactPlan | null = null;
  private text: StageText;
  private traceClock = 0;
  private traceOn = 0;
  private readonly focusPoint = new THREE.Vector3();
  private readonly neighbours: number[][];
  private readonly linkData: Float32Array;
  private linkAttr!: THREE.InstancedBufferAttribute;
  private pointer = new THREE.Vector2();
  private pointerTarget = new THREE.Vector2();
  private wide = true;
  private centre = -1;
  private size = new THREE.Vector2(1, 1);
  private pixelRatio = 1;
  private interactive = false;
  private dragging: {
    x: number;
    y: number;
    azimuth: number;
    elevation: number;
    moved: boolean;
    id: number;
  } | null = null;
  private slowFrames = 0;
  private downgraded = false;

  constructor(options: StageOptions, atlasCanvas: HTMLCanvasElement, atlasGrid: [number, number]) {
    this.options = options;
    this.world = options.world;
    this.neighbours = this.world.nodes.map(() => []);
    for (const edge of this.world.edges) {
      if (edge.source < 0 || edge.target < 0) continue;
      this.neighbours[edge.source].push(edge.target);
      this.neighbours[edge.target].push(edge.source);
    }
    this.linkData = new Float32Array(this.world.nodes.length);
    this.plan = this.world.impact;
    this.text = options.text;
    const { canvas, quality } = options;
    const post = quality !== 'constrained';
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !post,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    this.renderer.setClearColor(linear(COLORS.ink), 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = linear(COLORS.ink);

    const atlas = new THREE.CanvasTexture(atlasCanvas);
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    atlas.generateMipmaps = true;
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    this.disposables.push(atlas);

    const sheets = this.world.sheets;
    this.stateData = new Uint8Array(SHEET_ROWS * sheets.length * 4);
    this.state = new THREE.DataTexture(this.stateData, SHEET_ROWS, sheets.length, THREE.RGBAFormat);
    this.state.magFilter = THREE.NearestFilter;
    this.state.minFilter = THREE.NearestFilter;
    this.fillState();
    this.disposables.push(this.state);

    const signal = linear(COLORS.signal);

    // --- Glass -----------------------------------------------------------------------------
    this.glassUniforms = {
      uColor: { value: linear(COLORS.glass) },
      uLine: { value: linear(COLORS.glassLine).multiplyScalar(0.22) },
      uSignal: { value: signal },
      uScanX: { value: -100 },
      uScanLine: { value: 0 },
      uRect: {
        value: new THREE.Vector4(
          this.world.boxes.surface.min[0] - 0.7,
          this.world.boxes.surface.min[2] - 0.7,
          this.world.boxes.surface.max[0] + 0.7,
          this.world.boxes.surface.max[2] + 0.7,
        ),
      },
    };
    const glassGeometry = new THREE.PlaneGeometry(70, 70).rotateX(-Math.PI / 2);
    const glassMaterial = new THREE.ShaderMaterial({
      vertexShader: glassVertex,
      fragmentShader: glassFragment,
      uniforms: this.glassUniforms,
      transparent: true,
      depthWrite: false,
    });
    const glass = new THREE.Mesh(glassGeometry, glassMaterial);
    glass.name = 'glass';
    glass.renderOrder = 2;
    this.scene.add(glass);
    this.disposables.push(glassGeometry, glassMaterial);

    // --- Sheets ----------------------------------------------------------------------------
    const sheetGeometry = new THREE.PlaneGeometry(SHEET_W, SHEET_H).rotateX(-Math.PI / 2);
    this.sheetGeometry = sheetGeometry;
    const cells = new Float32Array(sheets.length * 2);
    const ids = new Float32Array(sheets.length);
    const dims = new Float32Array(sheets.length);
    const hits = new Float32Array(sheets.length);
    const excluded = new Set(this.world.impact.excludedSheets);
    const hitSheets = new Set(this.world.impact.lines.map((line) => line.sheet));
    sheets.forEach((_sheet, i) => {
      cells[i * 2] = i % atlasGrid[0];
      cells[i * 2 + 1] = Math.floor(i / atlasGrid[0]);
      ids[i] = i;
      dims[i] = excluded.has(i) ? 1 : 0;
      hits[i] = hitSheets.has(i) ? 1 : 0;
    });
    sheetGeometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
    sheetGeometry.setAttribute('aSheet', new THREE.InstancedBufferAttribute(ids, 1));
    sheetGeometry.setAttribute('aDim', new THREE.InstancedBufferAttribute(dims, 1));
    sheetGeometry.setAttribute('aHit', new THREE.InstancedBufferAttribute(hits, 1));
    this.sheetUniforms = {
      uAtlas: { value: atlas },
      uState: { value: this.state },
      uGrid: { value: new THREE.Vector2(atlasGrid[0], atlasGrid[1]) },
      uHeader: { value: SHEET_HEADER },
      uRow: { value: SHEET_ROW },
      uRows: { value: SHEET_ROWS },
      uSheets: { value: sheets.length },
      uScanX: { value: -100 },
      uScanOn: { value: 0 },
      uScanLine: { value: 0 },
      uImpact: { value: 0 },
      uImpactOn: { value: 0 },
      uGaps: { value: 0 },
      uTime: { value: 0 },
      uSignal: { value: signal },
      uInk: { value: linear(COLORS.ink) },
      uFogNear: { value: 20 },
      uFogFar: { value: 60 },
      uMirror: { value: 0 },
      uReflect: { value: 1 },
    };
    const sheetMaterial = new THREE.ShaderMaterial({
      vertexShader: sheetVertex,
      fragmentShader: sheetFragment,
      uniforms: this.sheetUniforms,
      side: THREE.DoubleSide,
    });
    this.sheetMesh = new THREE.InstancedMesh(sheetGeometry, sheetMaterial, sheets.length);
    this.sheetMesh.frustumCulled = false;
    this.sheetMesh.name = 'sheets';
    this.sheetMesh.renderOrder = 3;
    this.scene.add(this.sheetMesh);
    this.disposables.push(sheetGeometry, sheetMaterial);

    // The glass reflects the paper: the same instances, mirrored below the surface.
    const mirrorMaterial = new THREE.ShaderMaterial({
      vertexShader: sheetVertex,
      fragmentShader: sheetFragment,
      uniforms: { ...this.sheetUniforms, uMirror: { value: 1 } },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mirrorMesh = new THREE.InstancedMesh(sheetGeometry, mirrorMaterial, sheets.length);
    this.mirrorMesh.frustumCulled = false;
    this.mirrorMesh.renderOrder = 2.1;
    this.scene.add(this.mirrorMesh);
    this.disposables.push(mirrorMaterial);

    // The scan: a curtain of light that sweeps the plan while the declarations are marked.
    this.curtainUniforms = { uSignal: { value: signal }, uStrength: { value: 0 } };
    const curtainGeometry = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2).translate(0, 0.5, 0);
    const curtainMaterial = new THREE.ShaderMaterial({
      vertexShader: curtainVertex,
      fragmentShader: curtainFragment,
      uniforms: this.curtainUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      premultipliedAlpha: true,
    });
    this.curtain = new THREE.Mesh(curtainGeometry, curtainMaterial);
    const surfaceBox = this.world.boxes.surface;
    this.curtain.scale.set(1, 0.8, surfaceBox.max[2] - surfaceBox.min[2] + 0.6);
    this.curtain.position.set(0, 0, (surfaceBox.max[2] + surfaceBox.min[2]) / 2);
    this.curtain.renderOrder = 4;
    this.curtain.visible = false;
    this.scene.add(this.curtain);
    this.disposables.push(curtainGeometry, curtainMaterial);

    const shadowGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    shadowGeometry.setAttribute(
      'aStrength',
      new THREE.InstancedBufferAttribute(new Float32Array(sheets.length), 1),
    );
    this.shadowUniforms = { uFade: { value: 1 } };
    const shadowMaterial = new THREE.ShaderMaterial({
      vertexShader: shadowVertex,
      fragmentShader: shadowFragment,
      uniforms: this.shadowUniforms,
      transparent: true,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.InstancedMesh(shadowGeometry, shadowMaterial, sheets.length);
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 2.5;
    this.scene.add(this.shadowMesh);
    this.disposables.push(shadowGeometry, shadowMaterial);

    // --- Twin nodes ------------------------------------------------------------------------
    const nodes = this.world.nodes;
    const sphere = new THREE.IcosahedronGeometry(1, 3);
    const nodeGeometry = new THREE.InstancedBufferGeometry();
    nodeGeometry.index = sphere.index;
    nodeGeometry.setAttribute('position', sphere.getAttribute('position'));
    nodeGeometry.setAttribute('normal', sphere.getAttribute('normal'));
    const aPos = new Float32Array(nodes.length * 3);
    const aAnchor = new Float32Array(nodes.length * 3);
    const aColor = new Float32Array(nodes.length * 3);
    const aSize = new Float32Array(nodes.length);
    const aOrder = new Float32Array(nodes.length);
    const aDepth = new Float32Array(nodes.length);
    const aIndex = new Float32Array(nodes.length);
    nodes.forEach((node, i) => {
      aPos.set(node.position, i * 3);
      aAnchor.set(
        node.anchor ?? [node.position[0], node.position[1] + 0.5, node.position[2]],
        i * 3,
      );
      const color = linear(COLORS.layer[node.layer]);
      aColor.set([color.r, color.g, color.b], i * 3);
      aSize[i] =
        node.layer === 'external'
          ? 0.1
          : ['class', 'interface', 'trait'].includes(node.kind)
            ? 0.19
            : ['method', 'property'].includes(node.kind)
              ? 0.085
              : 0.13;
      aOrder[i] = this.nodeOrder(i);
      aDepth[i] = this.world.impact.nodeDepth.get(i) ?? -1;
      aIndex[i] = i;
    });
    const attr = (name: string, data: Float32Array, size: number) =>
      nodeGeometry.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
    attr('aPos', aPos, 3);
    attr('aAnchor', aAnchor, 3);
    attr('aColor', aColor, 3);
    attr('aSize', aSize, 1);
    attr('aOrder', aOrder, 1);
    attr('aDepth', aDepth, 1);
    this.depthAttr = nodeGeometry.getAttribute('aDepth') as THREE.InstancedBufferAttribute;
    attr('aIndex', aIndex, 1);
    this.linkAttr = new THREE.InstancedBufferAttribute(this.linkData, 1);
    this.linkAttr.setUsage(THREE.DynamicDrawUsage);
    nodeGeometry.setAttribute('aLink', this.linkAttr);
    nodeGeometry.instanceCount = nodes.length;
    this.nodeUniforms = {
      uTwin: { value: 0 },
      uImpact: { value: 0 },
      uImpactOn: { value: 0 },
      uHover: { value: -1 },
      uSelected: { value: -1 },
      uFocus: { value: 0 },
      uSignal: { value: signal },
    };
    const nodeMaterial = new THREE.ShaderMaterial({
      vertexShader: nodeVertex,
      fragmentShader: nodeFragment,
      uniforms: this.nodeUniforms,
    });
    const nodeMesh = new THREE.Mesh(nodeGeometry, nodeMaterial);
    nodeMesh.name = 'nodes';
    nodeMesh.frustumCulled = false;
    nodeMesh.renderOrder = 0;
    this.scene.add(nodeMesh);
    this.disposables.push(sphere, nodeGeometry, nodeMaterial);

    // --- Ribbons: relations, threads, unresolved -------------------------------------------
    const strip = new THREE.InstancedBufferGeometry();
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= SEGMENTS; i += 1) {
      positions.push(i / SEGMENTS, -1, 0, i / SEGMENTS, 1, 0);
      if (i < SEGMENTS) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    strip.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    strip.setIndex(indices);
    const threads = nodes.filter((node) => node.anchor);
    const count = this.world.edges.length + threads.length + this.world.gaps.length;
    const rStart = new Float32Array(count * 3);
    const rEnd = new Float32Array(count * 3);
    const rColor = new Float32Array(count * 3);
    const rParams = new Float32Array(count * 4);
    const rEnds = new Float32Array(count * 2);
    const rWidth = new Float32Array(count);
    let k = 0;
    const push = (
      start: Vec3,
      end: Vec3,
      color: string,
      params: [number, number, number, number],
      ends: [number, number],
      width: number,
    ) => {
      rStart.set(start, k * 3);
      rEnd.set(end, k * 3);
      const c = linear(color);
      rColor.set([c.r, c.g, c.b], k * 3);
      rParams.set(params, k * 4);
      rEnds.set(ends, k * 2);
      rWidth[k] = width;
      k += 1;
    };
    this.world.edges.forEach((edge, i) => {
      push(
        nodes[edge.source].position,
        nodes[edge.target].position,
        COLORS.family[edge.family],
        [
          0,
          i / this.world.edges.length,
          this.world.impact.edgeDepth.get(i) ?? -1,
          this.world.impact.edgeReverse.has(i) ? 1 : 0,
        ],
        [edge.source, edge.target],
        2,
      );
    });
    for (const node of threads) {
      push(
        node.anchor as Vec3,
        node.position,
        COLORS.thread,
        [1, aOrder[node.index], -1, 0],
        [node.index, -1],
        1.1,
      );
    }
    this.world.gaps.forEach((gap, i) => {
      push(gap.anchor, gap.end, COLORS.gap, [2, i / this.world.gaps.length, -1, 0], [-1, -1], 2);
    });
    const ribbonAttr = (name: string, data: Float32Array, size: number) =>
      strip.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
    ribbonAttr('aStart', rStart, 3);
    ribbonAttr('aEnd', rEnd, 3);
    ribbonAttr('aColor', rColor, 3);
    ribbonAttr('aParams', rParams, 4);
    this.paramsAttr = strip.getAttribute('aParams') as THREE.InstancedBufferAttribute;
    ribbonAttr('aEnds', rEnds, 2);
    ribbonAttr('aWidth', rWidth, 1);
    strip.instanceCount = count;
    this.ribbonUniforms = {
      uResolution: { value: new THREE.Vector2(1, 1) },
      uPixelRatio: { value: 1 },
      uEdges: { value: 0 },
      uTwin: { value: 0 },
      uGaps: { value: 0 },
      uImpact: { value: 0 },
      uImpactOn: { value: 0 },
      uHover: { value: -1 },
      uSelected: { value: -1 },
      uFocus: { value: 0 },
      uTime: { value: 0 },
      uSignal: { value: signal },
    };
    const ribbonMaterial = new THREE.ShaderMaterial({
      vertexShader: ribbonVertex,
      fragmentShader: ribbonFragment,
      uniforms: this.ribbonUniforms,
      transparent: true,
      depthWrite: false,
      // Screen-space widening fixes the winding per segment; culling would drop whole ribbons.
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      premultipliedAlpha: true,
    });
    const ribbons = new THREE.Mesh(strip, ribbonMaterial);
    ribbons.name = 'ribbons';
    ribbons.frustumCulled = false;
    ribbons.renderOrder = 1;
    this.scene.add(ribbons);
    this.disposables.push(strip, ribbonMaterial);

    // --- Post -----------------------------------------------------------------------------
    if (post) {
      this.composer = new EffectComposer(this.renderer, {
        frameBufferType: THREE.HalfFloatType,
        multisampling: quality === 'high' ? 4 : 2,
      });
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
      // Film grain stays below perception on flat areas; it only breaks gradient banding.
      noise.blendMode.opacity.value = 0.07;
      this.composer.addPass(
        new EffectPass(
          this.camera,
          new BloomEffect({
            luminanceThreshold: 1.0,
            luminanceSmoothing: 0.12,
            intensity: 1.2,
            mipmapBlur: true,
            radius: 0.72,
          }),
          new VignetteEffect({ offset: 0.32, darkness: 0.58 }),
          noise,
        ),
      );
    } else {
      this.composer = null;
    }

    for (const label of this.labels()) {
      const el = document.createElement('div');
      el.className = 'stage-label';
      el.innerHTML = `<strong></strong><span></span>`;
      (el.firstChild as HTMLElement).textContent = label.title;
      (el.lastChild as HTMLElement).textContent = label.detail;
      el.style.opacity = '0';
      options.labels.appendChild(el);
      this.labelEls.push({ el, label });
    }

    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('pointermove', this.onDragMove, { passive: true });
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('pointermove', this.onWindowPointer, { passive: true });
    canvas.addEventListener('webglcontextlost', this.onContextLost);

    this.resize();
    this.applyStory(0, true);
    this.renderer.compile(this.scene, this.camera);
    this.loop();
  }

  static async create(options: StageOptions): Promise<TwinStage> {
    await Promise.all([
      document.fonts.load('400 12px "Geist Mono Variable"'),
      document.fonts.load('650 12px "Geist Mono Variable"'),
    ]);
    const cell =
      options.quality === 'constrained' ? 352 : options.quality === 'balanced' ? 448 : 512;
    const atlas = drawAtlas(options.world.sheets, cell);
    return new TwinStage(options, atlas.canvas, [atlas.cols, atlas.rows]);
  }

  /** Labels are tied to real nodes of the world, or to structural positions, inside a story window. */
  private labels(): StageLabel[] {
    const { nodes, impact, sheets, boxes } = this.world;
    const out: StageLabel[] = [];
    const { scene, reasons } = this.text;
    const districts: Array<[string, string, (path: string) => boolean]> = [
      ['TwinDiscovery', scene.module, (path) => path.includes('/TwinDiscovery/')],
      ['TwinFixture', scene.module, (path) => path.includes('/TwinFixture/')],
      ['pwa/src', scene.pwa, (path) => path.startsWith('pwa/')],
    ];
    for (const [title, detail, match] of districts) {
      const members = sheets.filter((sheet) => match(sheet.path));
      const x = Math.min(...members.map((sheet) => sheet.plan[0])) - SHEET_W / 2;
      const z = Math.min(...members.map((sheet) => sheet.plan[2])) - SHEET_H / 2 - 0.05;
      out.push({ node: [x, 0.35, z], title, detail, from: 0.85, to: 1.75, kind: 'caption' });
    }
    const layerNames: Array<[keyof typeof LAYER_Y, string]> = [
      ['config', scene.layers.config],
      ['code', scene.layers.code],
      ['api', scene.layers.api],
    ];
    for (const [layer, title] of layerNames) {
      out.push({
        node: [boxes.twin.min[0] - 1.4, LAYER_Y[layer], boxes.twin.max[2] + 0.6],
        title,
        detail: scene.belowGlass,
        from: 1.95,
        to: 2.5,
        kind: 'caption',
      });
    }
    const seen = new Set<string>();
    for (const gap of this.world.gaps) {
      if (seen.has(gap.reason)) continue;
      seen.add(gap.reason);
      const count = this.world.gaps.filter((other) => other.reason === gap.reason).length;
      out.push({
        node: gap.end,
        title: reasons[gap.reason] ?? gap.reason.replaceAll('_', ' '),
        detail: `${scene.unresolved(count)} · ${sheets[gap.sheet].name}:${gap.line}`,
        from: 3.85,
        to: 4.55,
        kind: 'gap',
      });
    }
    const origin = nodes[impact.origin];
    out.push({
      node: impact.origin,
      title: displayName(origin.name),
      detail: `${scene.origin} · ${origin.kind} · ${declaredAt(this.world, origin)}`,
      from: 1.9,
      to: 3.55,
      kind: 'node',
    });
    for (const [index, depth] of [...impact.nodeDepth].sort((a, b) => a[1] - b[1])) {
      if (index === impact.origin) continue;
      const node = nodes[index];
      out.push({
        node: index,
        title: displayName(node.name),
        detail: `${scene.depth} ${depth} · ${node.kind.replaceAll('_', ' ')} · ${declaredAt(this.world, node)}`,
        from: 2.6 + depth * 0.18,
        to: 3.55,
        kind: 'node',
      });
    }
    return out;
  }

  /** Rewrites the scene's words when the page language changes; positions are unchanged. */
  setText(text: StageText): void {
    this.text = text;
    const labels = this.labels();
    this.labelEls.forEach((entry, i) => {
      const label = labels[i];
      if (!label) return;
      entry.label = label;
      (entry.el.firstChild as HTMLElement).textContent = label.title;
      (entry.el.lastChild as HTMLElement).textContent = label.detail;
      delete entry.el.dataset.w;
      delete entry.el.dataset.h;
    });
  }

  private fillState(): void {
    const data = this.stateData;
    data.fill(0);
    const set = (sheet: number, line: number, channel: number, value: number) => {
      if (sheet < 0 || line < 1 || line > SHEET_ROWS) return;
      const i = (sheet * SHEET_ROWS + (line - 1)) * 4 + channel;
      data[i] = Math.max(data[i], value);
    };
    for (const node of this.world.nodes) set(node.sheet, node.line, 0, 255);
    for (const edge of this.world.edges) set(edge.sheet, edge.line, 0, 255);
    for (const gap of this.world.gaps) {
      set(gap.sheet, gap.line, 2, 255);
      set(gap.sheet, gap.line, 0, 255);
    }
    for (const line of this.plan.lines) set(line.sheet, line.line, 1, line.depth + 1);
    if (this.selected >= 0) {
      const node = this.world.nodes[this.selected];
      set(node.sheet, node.line, 3, 255);
    }
    this.state.needsUpdate = true;
  }

  setStory(value: number): void {
    this.story = value;
  }

  setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    if (active) {
      this.last = 0;
      this.loop();
    }
  }

  setInteractive(interactive: boolean): void {
    this.interactive = interactive;
    this.options.canvas.style.cursor = interactive ? 'grab' : '';
    if (!interactive) this.setHover(-1);
  }

  select(node: number | null): void {
    this.selected = node ?? -1;
    this.nodeUniforms.uSelected.value = this.selected;
    this.ribbonUniforms.uSelected.value = this.selected;
    this.updateLinks();
    this.fillState();
  }

  /** Highlights a node from outside the scene (the inspector), like a hover. */
  preview(node: number | null): void {
    if (this.dragging) return;
    this.setHover(node ?? -1);
  }

  /** Shows the reader's potential-impact trace while exploring; `null` clears it. */
  trace(plan: ImpactPlan | null): void {
    this.explorePlan = plan;
    this.traceClock = 0;
  }

  /** Writes a plan into the attributes and the line state the shaders read. */
  private applyPlan(plan: ImpactPlan): void {
    if (plan === this.plan) return;
    this.plan = plan;
    const depth = this.depthAttr.array as Float32Array;
    for (let i = 0; i < depth.length; i += 1) depth[i] = plan.nodeDepth.get(i) ?? -1;
    this.depthAttr.needsUpdate = true;
    const params = this.paramsAttr.array as Float32Array;
    for (let i = 0; i < this.world.edges.length; i += 1) {
      params[i * 4 + 2] = plan.edgeDepth.get(i) ?? -1;
      params[i * 4 + 3] = plan.edgeReverse.has(i) ? 1 : 0;
    }
    this.paramsAttr.needsUpdate = true;
    const hit = this.sheetGeometry.getAttribute('aHit') as THREE.InstancedBufferAttribute;
    const dim = this.sheetGeometry.getAttribute('aDim') as THREE.InstancedBufferAttribute;
    const hitSheets = new Set(plan.lines.map((line) => line.sheet));
    const excluded = new Set(plan.excludedSheets);
    for (let i = 0; i < hit.count; i += 1) {
      hit.setX(i, hitSheets.has(i) ? 1 : 0);
      dim.setX(i, excluded.has(i) ? 1 : 0);
    }
    hit.needsUpdate = true;
    dim.needsUpdate = true;
    this.fillState();
  }

  /** Read-only snapshot for acceptance probes (exposed on `window.__twin` with `?debug`). */
  debug(): Record<string, unknown> {
    return {
      story: this.story,
      camera: this.camera.position.toArray(),
      target: this.cameraTarget.toArray(),
      layout: this.wide ? 'wide' : 'tall',
      centre: this.centre,
      quality: this.options.quality,
      interactive: this.interactive,
      selected: this.selected,
      tracing: this.explorePlan !== null,
    };
  }

  /** Projects a node to CSS pixels, for overlays owned by the page. */
  project(node: number): { x: number; y: number; visible: boolean } {
    const p = this.nodeCenter(node, this.scratch).project(this.camera);
    return {
      x: (p.x * 0.5 + 0.5) * this.size.x,
      y: (-p.y * 0.5 + 0.5) * this.size.y,
      visible: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05,
    };
  }

  resize(): void {
    const { canvas, quality } = this.options;
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const cap = quality === 'high' ? 2 : quality === 'balanced' ? 1.5 : 1.75;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.downgraded ? 1.25 : cap);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer?.setSize(width, height, false);
    this.size.set(width, height);
    this.camera.aspect = width / height;

    // Wide screens keep the copy in the left column; tall screens keep it at the bottom.
    this.wide = width >= 900 && width / height > 1.05;
    this.centre = -1;
    this.camera.updateProjectionMatrix();

    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.ribbonUniforms.uResolution.value.set(buffer.x / 2, buffer.y / 2);
    this.ribbonUniforms.uPixelRatio.value = this.pixelRatio;

    const fov = (FOV * Math.PI) / 180;
    for (const chapter of STORY) {
      const shot = SHOTS[chapter];
      const box: Box = this.world.boxes[this.wide ? shot.frame : (shot.tallFrame ?? shot.frame)];
      const hero = chapter === 'surface';
      // The ream sits further from the headline than the wider shots do.
      // Explore on tall screens shares the viewport with the docked inspector below.
      const dock = !this.wide && chapter === 'explore';
      const centre = this.wide ? (hero ? 0.76 : 0.69) : hero ? 0.22 : dock ? 0.2 : 0.27;
      const region: Region = this.wide
        ? { x: 0, y: 0, width: hero ? 0.44 : 0.6, height: hero ? 0.84 : 0.9 }
        : { x: 0, y: 0, width: 0.92, height: hero ? 0.34 : dock ? 0.26 : 0.4 };
      const pose = fitPose(
        box,
        direction(shot.azimuth, shot.elevation),
        fov,
        this.camera.aspect,
        region,
      );
      const target = new THREE.Vector3(...pose.target);
      this.shots.set(chapter, {
        target,
        azimuth: shot.azimuth,
        elevation: shot.elevation,
        distance: target.distanceTo(new THREE.Vector3(...pose.position)),
        centre,
      });
    }
    this.applyStory(0, true);
  }

  private applyStory(dt: number, snap = false): void {
    const s = this.story;
    const state = storyAt(s, this.world.impact.maxDepth);
    const reduced = this.options.reducedMotion;

    // Sheets: from the ream to the plan, top sheet first, each on a short arc.
    const sheets = this.world.sheets;
    const spin = reduced ? 0 : this.time * 0.05 * (1 - state.deal);
    const cos = Math.cos(spin);
    const sin = Math.sin(spin);
    const strengths = this.shadowMesh.geometry.getAttribute(
      'aStrength',
    ) as THREE.InstancedBufferAttribute;
    sheets.forEach((sheet, i) => {
      const order = 1 - i / Math.max(1, sheets.length - 1);
      const t = smooth(state.deal * 1.6 - order * 0.6);
      const sx = sheet.stack[0] * cos + sheet.stack[2] * sin;
      const sz = -sheet.stack[0] * sin + sheet.stack[2] * cos;
      const x = sx + (sheet.plan[0] - sx) * t;
      const z = sz + (sheet.plan[2] - sz) * t;
      const y = sheet.stack[1] + (sheet.plan[1] - sheet.stack[1]) * t + Math.sin(Math.PI * t) * 1.3;
      const turn = (sheet.stackTurn + spin) * (1 - t);
      const roll = Math.sin(Math.PI * t) * 0.22 * (i % 2 === 0 ? 1 : -1);
      this.euler.set(roll * 0.5, turn, roll);
      this.quaternion.setFromEuler(this.euler);
      this.matrix.compose(this.scratch.set(x, y, z), this.quaternion, new THREE.Vector3(1, 1, 1));
      this.sheetMesh.setMatrixAt(i, this.matrix);
      this.mirrorMesh.setMatrixAt(i, this.mirror.copy(MIRROR).multiply(this.matrix));
      const lift = Math.max(0.02, y);
      const spread = 1.04 + lift * 0.35;
      this.matrix.compose(
        this.scratch.set(x + lift * 0.18, 0.004, z + lift * 0.12),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
        new THREE.Vector3(SHEET_W * spread, 1, SHEET_H * spread),
      );
      this.shadowMesh.setMatrixAt(i, this.matrix);
      strengths.setX(i, (i === 0 ? 0.75 : 0.12) * Math.exp(-lift * 0.7) + 0.08 * t);
    });
    this.sheetMesh.instanceMatrix.needsUpdate = true;
    this.mirrorMesh.instanceMatrix.needsUpdate = true;
    this.shadowMesh.instanceMatrix.needsUpdate = true;
    strengths.needsUpdate = true;

    // Uniforms.
    const surface = this.world.boxes.surface;
    const scanX = surface.min[0] - 0.4 + (surface.max[0] - surface.min[0] + 0.8) * state.scan;
    // In Explore the reader's trace replaces the story's; elsewhere the story's plan is shown.
    const wanted = state.explore && this.explorePlan ? this.explorePlan : this.world.impact;
    this.applyPlan(wanted);
    const tracing = state.explore && this.explorePlan !== null;
    this.traceClock = tracing ? this.traceClock + (reduced ? 99 : dt * 1.4) : 0;
    const traceTarget = tracing ? 1 : 0;
    this.traceOn =
      snap || reduced
        ? traceTarget
        : this.traceOn + (traceTarget - this.traceOn) * (1 - Math.exp(-dt * 5));
    const storyImpactOn = smooth((s - 3) / 0.3) * (1 - smooth((s - 3.9) / 0.4));
    const impactOn = state.explore ? this.traceOn : storyImpactOn;
    const impactFront = state.explore
      ? Math.min(this.plan.maxDepth + 1, this.traceClock)
      : state.impact;
    this.sheetUniforms.uScanX.value = state.scan >= 1 ? 1000 : scanX;
    this.sheetUniforms.uScanOn.value = state.scan > 0 ? 1 : 0;
    this.sheetUniforms.uScanLine.value = Math.sin(Math.PI * Math.min(1, state.scan));
    this.sheetUniforms.uImpact.value = impactFront;
    this.sheetUniforms.uImpactOn.value = impactOn;
    this.sheetUniforms.uGaps.value = state.gaps;
    this.glassUniforms.uScanX.value = this.sheetUniforms.uScanX.value;
    this.glassUniforms.uScanLine.value = this.sheetUniforms.uScanLine.value;
    this.curtain.visible = state.scan > 0 && state.scan < 1;
    this.curtain.position.x = scanX;
    this.curtainUniforms.uStrength.value = this.sheetUniforms.uScanLine.value;
    this.nodeUniforms.uTwin.value = state.twin;
    this.nodeUniforms.uImpact.value = impactFront;
    this.nodeUniforms.uImpactOn.value = impactOn;
    this.ribbonUniforms.uTwin.value = state.twin;
    this.ribbonUniforms.uEdges.value = state.edges;
    this.ribbonUniforms.uGaps.value = state.gaps;
    this.ribbonUniforms.uImpact.value = impactFront;
    this.ribbonUniforms.uImpactOn.value = impactOn;
    const focusTarget = (this.selected >= 0 || this.hover >= 0) && state.explore ? 1 : 0;
    this.focus =
      snap || reduced
        ? focusTarget
        : this.focus + (focusTarget - this.focus) * (1 - Math.exp(-dt * 6));
    this.nodeUniforms.uFocus.value = this.focus;
    this.ribbonUniforms.uFocus.value = this.focus;
    this.ribbonUniforms.uTime.value = reduced ? 0 : this.time;

    // Camera: blend azimuth, elevation, distance and target between fitted shots.
    const a = this.shots.get(state.from);
    const b = this.shots.get(state.to);
    if (!a || !b) return;
    const e = state.blend;
    const centre = a.centre + (b.centre - a.centre) * e;
    if (Math.abs(centre - this.centre) > 1e-4) {
      this.centre = centre;
      const { x: w, y: h } = this.size;
      if (this.wide) this.camera.setViewOffset(w, h, -(centre - 0.5) * w, 0, w, h);
      else this.camera.setViewOffset(w, h, 0, (0.5 - centre) * h, w, h);
      this.camera.updateProjectionMatrix();
    }
    // Outside explore the story owns the camera again: a turn left by the reader eases back.
    if (!this.interactive && !this.dragging) {
      const k = snap || reduced ? 1 : 1 - Math.exp(-dt * 2.5);
      this.dragAzimuth -= this.dragAzimuth * k;
      this.dragElevation -= this.dragElevation * k;
    }
    const target = this.scratch.copy(a.target).lerp(b.target, e);
    this.pointer.lerp(this.pointerTarget, reduced ? 1 : 1 - Math.exp(-dt * 3));
    const drift = reduced ? 0 : Math.sin(this.time * 0.12) * 0.035;
    const azimuth =
      a.azimuth + (b.azimuth - a.azimuth) * e + drift + this.pointer.x * 0.05 + this.dragAzimuth;
    const elevation = Math.min(
      1.35,
      Math.max(
        -0.35,
        a.elevation + (b.elevation - a.elevation) * e + this.pointer.y * 0.03 + this.dragElevation,
      ),
    );
    // Exploring a selected node: the camera eases toward it, so the panel and the scene agree.
    const pull = state.explore && this.selected >= 0 ? this.focus : 0;
    if (pull > 0) target.lerp(this.nodeCenter(this.selected, this.focusPoint), pull * 0.85);
    const distance =
      Math.exp(Math.log(a.distance) + (Math.log(b.distance) - Math.log(a.distance)) * e) *
      (1 - pull * 0.3);
    const [dx, dy, dz] = direction(azimuth, elevation);
    const desired = new THREE.Vector3(
      target.x + dx * distance,
      target.y + dy * distance,
      target.z + dz * distance,
    );
    if (snap || reduced) {
      this.cameraTarget.copy(target);
      this.cameraPosition.copy(desired);
    } else {
      const k = 1 - Math.exp(-dt * 4.5);
      this.cameraTarget.lerp(target, k);
      this.cameraPosition.lerp(desired, k);
    }
    this.camera.position.copy(this.cameraPosition);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateMatrixWorld();
    // Reflections and contact shadows belong to the top of the glass: seen from below they
    // would read as a second layer of paper, so they fade out as the camera dives.
    const above = smooth((this.cameraPosition.y + 0.3) / 0.9);
    this.sheetUniforms.uReflect.value = above;
    this.shadowUniforms.uFade.value = above;
    const reach = this.cameraPosition.distanceTo(this.cameraTarget);
    this.sheetUniforms.uFogNear.value = reach * 0.95;
    this.sheetUniforms.uFogFar.value = reach * 1.9;

    this.updateLabels(s);
  }

  private nodeCenter(index: number, out: THREE.Vector3): THREE.Vector3 {
    const node = this.world.nodes[index];
    const order = (this.nodeOrder(index) as number) ?? 0;
    const t = Math.min(1, Math.max(0, this.nodeUniforms.uTwin.value * 1.3 - order * 0.3));
    const e = t * t * (3 - 2 * t);
    const anchor = node.anchor ?? [node.position[0], node.position[1] + 0.5, node.position[2]];
    return out.set(
      anchor[0] + (node.position[0] - anchor[0]) * e,
      anchor[1] + (node.position[1] - anchor[1]) * e,
      anchor[2] + (node.position[2] - anchor[2]) * e,
    );
  }

  /**
   * When a node drops: a wave in the direction the scan travelled (its declaring line's x), so the
   * structure forms in the order the code was read; deeper layers settle a little later.
   */
  private nodeOrder(index: number): number {
    const layerOrder = { config: 0, code: 1, api: 2, external: 3 } as const;
    const node = this.world.nodes[index];
    const { min, max } = this.world.boxes.surface;
    const x = node.anchor ? node.anchor[0] : node.position[0];
    const sweep = Math.min(1, Math.max(0, (x - min[0]) / Math.max(1e-6, max[0] - min[0])));
    return sweep * 0.7 + (layerOrder[node.layer] / 3) * 0.3;
  }

  private updateLabels(s: number): void {
    const v = new THREE.Vector3();
    const placed: Array<[number, number, number, number]> = [];
    for (const { el, label } of this.labelEls) {
      const twinReady = label.kind !== 'node' || this.nodeUniforms.uTwin.value > 0.95;
      const room = this.wide || label.kind !== 'caption';
      if (s < label.from || s > label.to || !twinReady || !room) {
        if (el.style.opacity !== '0') el.style.opacity = '0';
        continue;
      }
      const p =
        typeof label.node === 'number'
          ? this.nodeCenter(label.node, v).project(this.camera)
          : v.set(...label.node).project(this.camera);
      const x = (p.x * 0.5 + 0.5) * this.size.x;
      const y = (-p.y * 0.5 + 0.5) * this.size.y;
      // Greedy placement: a label that would overlap an earlier one waits its turn.
      if (!el.dataset.w) {
        el.dataset.w = String(el.offsetWidth || 160);
        el.dataset.h = String(el.offsetHeight || 34);
      }
      const w = Number(el.dataset.w) + 18;
      const h = Number(el.dataset.h);
      const rect: [number, number, number, number] = [x - 4, y - h / 2 - 8, x + w, y + h / 2 + 8];
      const clear = placed.every(
        (r) => rect[0] > r[2] || rect[2] < r[0] || rect[1] > r[3] || rect[3] < r[1],
      );
      const visible =
        clear && p.z < 1 && x > 8 && x < this.size.x - w && y > 70 && y < this.size.y - 30;
      if (visible) placed.push(rect);
      el.style.opacity = visible ? '1' : '0';
      el.dataset.kind = label.kind;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  private pick(clientX: number, clientY: number): number {
    const rect = this.options.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const v = new THREE.Vector3();
    let best = -1;
    let bestDistance = 22;
    for (let i = 0; i < this.world.nodes.length; i += 1) {
      const p = this.nodeCenter(i, v).project(this.camera);
      if (p.z > 1) continue;
      const sx = (p.x * 0.5 + 0.5) * rect.width;
      const sy = (-p.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - x, sy - y);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    return best;
  }

  private setHover(index: number): void {
    if (index === this.hover) return;
    this.hover = index;
    this.nodeUniforms.uHover.value = index;
    this.ribbonUniforms.uHover.value = index;
    this.updateLinks();
    this.options.onHover(index >= 0 ? index : null);
  }

  /** Nodes one relation away from the hovered or selected node light up with it. */
  private updateLinks(): void {
    this.linkData.fill(0);
    for (const origin of [this.selected, this.hover]) {
      if (origin < 0) continue;
      for (const other of this.neighbours[origin] ?? []) this.linkData[other] = 1;
    }
    this.linkAttr.needsUpdate = true;
  }

  private readonly onWindowPointer = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    this.pointerTarget.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      (event.clientY / window.innerHeight) * 2 - 1,
    );
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    if (!this.interactive || this.dragging) return;
    if (event.pointerType === 'mouse') this.setHover(this.pick(event.clientX, event.clientY));
    this.options.canvas.style.cursor = this.hover >= 0 ? 'pointer' : 'grab';
  };

  /** Drag turns the twin around its centre and tilts it, within the view from below the glass. */
  private readonly onDragMove = (event: PointerEvent) => {
    const drag = this.dragging;
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    this.dragAzimuth = drag.azimuth - dx * 0.006;
    // Vertical drag only for mouse/pen: on touch, vertical movement scrolls the page.
    if (event.pointerType !== 'touch') {
      this.dragElevation = Math.min(0.55, Math.max(-0.2, drag.elevation + dy * 0.004));
    }
    if (this.hover >= 0) this.setHover(-1);
  };

  private readonly onPointerDown = (event: PointerEvent) => {
    if (!this.interactive || event.button > 0) return;
    this.dragging = {
      x: event.clientX,
      y: event.clientY,
      azimuth: this.dragAzimuth,
      elevation: this.dragElevation,
      moved: false,
      id: event.pointerId,
    };
    if (event.pointerType === 'mouse') this.options.canvas.style.cursor = 'grabbing';
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    const drag = this.dragging;
    if (!drag || event.pointerId !== drag.id) return;
    this.dragging = null;
    if (!this.interactive) return;
    if (!drag.moved) {
      const index = this.pick(event.clientX, event.clientY);
      this.options.onSelect(index >= 0 ? index : null);
    }
    this.options.canvas.style.cursor = 'grab';
  };

  private readonly onPointerLeave = () => {
    if (!this.dragging) this.setHover(-1);
  };

  private readonly onContextLost = (event: Event) => {
    event.preventDefault();
    this.active = false;
    this.options.canvas.dispatchEvent(new CustomEvent('twin:failure', { bubbles: true }));
  };

  private readonly loop = () => {
    if (!this.active || this.frame) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0;
      if (!this.active) return;
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
      this.last = now;
      this.time += dt;
      this.applyStory(dt);
      const start = performance.now();
      if (this.composer) this.composer.render(dt);
      else this.renderer.render(this.scene, this.camera);
      this.watch(performance.now() - start);
      this.loop();
    });
  };

  /** Sticky downgrade when frames stay slow: lower pixel ratio, never upgrade back. */
  private watch(cpuMs: number): void {
    if (this.downgraded) return;
    this.slowFrames = cpuMs > 30 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
    if (this.slowFrames > 45) {
      this.downgraded = true;
      this.resize();
      document.documentElement.dataset.sceneDowngraded = 'true';
    }
  }

  dispose(): void {
    this.active = false;
    if (this.frame) cancelAnimationFrame(this.frame);
    const { canvas } = this.options;
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('pointermove', this.onDragMove);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    window.removeEventListener('pointermove', this.onWindowPointer);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    for (const { el } of this.labelEls) el.remove();
    for (const item of this.disposables) item.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
