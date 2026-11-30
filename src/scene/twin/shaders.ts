/** GLSL for the surface (sheets), the glass, the twin nodes and the relation ribbons. */

export const sheetVertex = /* glsl */ `
attribute vec2 aCell;
attribute float aSheet;
attribute float aDim;
attribute float aHit;
varying vec2 vUv;
varying vec3 vWorld;
varying vec2 vCell;
varying float vSheet;
varying float vDim;
varying float vHit;
void main() {
  vUv = uv;
  vCell = aCell;
  vSheet = aSheet;
  vDim = aDim;
  vHit = aHit;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const sheetFragment = /* glsl */ `
uniform sampler2D uAtlas;
uniform sampler2D uState;
uniform vec2 uGrid;
uniform float uHeader;
uniform float uRow;
uniform float uRows;
uniform float uSheets;
uniform float uScanX;
uniform float uScanOn;
uniform float uScanLine;
uniform float uImpact;
uniform float uImpactOn;
uniform float uGaps;
uniform float uTime;
uniform vec3 uSignal;
uniform vec3 uInk;
uniform float uFogNear;
uniform float uFogFar;
uniform float uMirror;
uniform float uReflect;
varying vec2 vUv;
varying vec3 vWorld;
varying vec2 vCell;
varying float vSheet;
varying float vDim;
varying float vHit;

void main() {
  vec2 uv = vec2((vCell.x + vUv.x) / uGrid.x, 1.0 - (vCell.y + 1.0 - vUv.y) / uGrid.y);
  vec3 col = texture2D(uAtlas, uv).rgb;

  float fromTop = 1.0 - vUv.y;
  float rowF = (fromTop - uHeader) / uRow;
  float row = floor(rowF);
  vec4 st = vec4(0.0);
  if (row >= 0.0 && row < uRows) {
    st = texture2D(uState, vec2((row + 0.5) / uRows, (vSheet + 0.5) / uSheets));
  }
  float f = fract(rowF);
  float bar = step(0.035, vUv.x) * step(vUv.x, 0.965) * smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.9, 1.0, f));

  // Declarations are marked once the scan line has passed over them.
  float passed = 1.0 - smoothstep(uScanX - 0.04, uScanX + 0.04, vWorld.x);
  float declared = st.r * passed * uScanOn * bar;
  col *= mix(vec3(1.0), vec3(1.0, 0.74, 0.4), declared);

  // Impact: the line of every node reached by the trace is marked in the signal colour.
  float depth = st.g * 255.0 - 1.0;
  float hit = step(0.0, depth) * smoothstep(depth, depth + 0.4, uImpact) * uImpactOn * bar;
  col *= mix(vec3(1.0), uSignal * vec3(1.05, 1.15, 1.25), hit);

  // Unresolved: a hatched band that stays legible.
  float hatch = step(0.5, fract((vUv.x * 9.0 + fromTop * 6.0) * 6.0));
  col *= mix(vec3(1.0), mix(vec3(0.74, 0.78, 0.86), vec3(0.86, 0.88, 0.93), hatch), st.b * uGaps * bar);

  // Selected line from the explorer.
  col *= mix(vec3(1.0), vec3(0.7, 0.8, 1.0), st.a * bar);

  // Sheets outside the trace recede; the disabled declaration goes darker still.
  col *= 1.0 - uImpactOn * (0.38 * (1.0 - vHit) + 0.25 * vDim);

  // The scan line itself: a hot hairline sweeping across the plan.
  float sweep = 1.0 - smoothstep(0.0, 0.028, abs(vWorld.x - uScanX));
  col += uSignal * sweep * uScanLine * 2.6;

  // Paper takes a little light: slightly brighter toward its head, never pure white.
  col *= 0.9 + 0.08 * vUv.y;
  float fog = smoothstep(uFogNear, uFogFar, distance(cameraPosition, vWorld));
  col = mix(col, uInk, fog * 0.88);
  if (uMirror > 0.5) {
    // Reflection on the glass: faint, and gone a little below the surface.
    float fall = 1.0 - smoothstep(0.0, 0.9, -vWorld.y);
    col *= 0.06 * fall * uReflect;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
    return;
  }
  // Seen from below, paper is a dark ceiling: only marked lines show through it.
  if (!gl_FrontFacing) col *= 0.2;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export const glassVertex = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const glassFragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uLine;
uniform vec3 uSignal;
uniform float uScanX;
uniform float uScanLine;
uniform vec4 uRect;
varying vec3 vWorld;
void main() {
  // A defined pane: a soft fill inside, a crisp rim on its edge, nothing beyond.
  vec2 p = vWorld.xz;
  float inside = min(min(p.x - uRect.x, uRect.z - p.x), min(p.y - uRect.y, uRect.w - p.y));
  float aa = fwidth(inside) * 1.2;
  float rim = 1.0 - smoothstep(0.0, aa, abs(inside));
  float pane = smoothstep(-aa, aa, inside);
  vec3 view = normalize(cameraPosition - vWorld);
  float fres = pow(clamp(1.0 - abs(view.y), 0.0, 1.0), 3.0);
  vec2 g = abs(fract(p) - 0.5);
  float tick = (1.0 - smoothstep(0.0, 0.012, min(g.x, g.y))) * step(max(g.x, g.y), 0.055);
  float sweep = 1.0 - smoothstep(0.0, 0.06, abs(vWorld.x - uScanX));
  vec3 col = uColor + uLine * (0.08 + fres * 0.35 + tick * 0.9) + uLine * rim * 2.2;
  col += uSignal * sweep * uScanLine * 1.6 * pane;
  float alpha = pane * (0.16 + fres * 0.4 + tick * 0.4 + sweep * uScanLine * 0.5) + rim * 0.75;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  #include <colorspace_fragment>
}
`;

export const curtainVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

export const curtainFragment = /* glsl */ `
uniform vec3 uSignal;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float rise = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.2);
  float edges = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
  float a = rise * edges * uStrength * 0.42;
  gl_FragColor = vec4(uSignal * a, a);
  #include <colorspace_fragment>
}
`;

export const shadowVertex = /* glsl */ `
attribute float aStrength;
varying vec2 vUv;
varying float vStrength;
void main() {
  vUv = uv;
  vStrength = aStrength;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

export const shadowFragment = /* glsl */ `
uniform float uFade;
varying vec2 vUv;
varying float vStrength;
void main() {
  vec2 d = abs(vUv - 0.5) * 2.0;
  float box = (1.0 - smoothstep(0.55, 1.0, d.x)) * (1.0 - smoothstep(0.6, 1.0, d.y));
  gl_FragColor = vec4(0.0, 0.0, 0.0, box * vStrength * uFade);
}
`;

export const nodeVertex = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aAnchor;
attribute vec3 aColor;
attribute float aSize;
attribute float aOrder;
attribute float aDepth;
attribute float aIndex;
attribute float aLink;
uniform float uTwin;
uniform float uImpact;
uniform float uImpactOn;
uniform float uHover;
uniform float uSelected;
uniform float uFocus;
uniform vec3 uSignal;
varying vec3 vColor;
varying vec3 vNormal;
varying float vGlow;

void main() {
  float t = clamp(uTwin * 1.3 - aOrder * 0.3, 0.0, 1.0);
  float eased = t * t * (3.0 - 2.0 * t);
  vec3 center = mix(aAnchor, aPos, eased);
  float picked = max(step(abs(aIndex - uHover), 0.1), step(abs(aIndex - uSelected), 0.1));
  float lit = step(0.0, aDepth) * smoothstep(aDepth, aDepth + 0.35, uImpact) * uImpactOn;
  float linked = aLink * (1.0 - picked);
  float size = aSize * smoothstep(0.0, 0.2, t) * (1.0 + picked * 0.9 + lit * 0.6 + linked * 0.35);
  vec4 world = vec4(center + position * size, 1.0);
  vNormal = normalize(normalMatrix * position);
  vec3 base = aColor;
  float dim = 1.0 - uImpactOn * (1.0 - lit) * 0.7;
  // Focus (hover or selection): the node and its direct relations stay lit, the rest recedes.
  dim *= 1.0 - uFocus * (1.0 - max(picked, aLink)) * 0.6;
  vColor = mix(base * dim, uSignal * 1.7, lit) + picked * vec3(0.5) + linked * base * 0.35;
  vGlow = lit + picked;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const nodeFragment = /* glsl */ `
varying vec3 vColor;
varying vec3 vNormal;
varying float vGlow;
void main() {
  float facing = clamp(abs(normalize(vNormal).z), 0.0, 1.0);
  float rim = pow(clamp(1.0 - facing, 0.0, 1.0), 2.0);
  vec3 col = vColor * (0.42 + 0.58 * facing) + vColor * rim * 0.9;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export const ribbonVertex = /* glsl */ `
attribute vec3 aStart;
attribute vec3 aEnd;
attribute vec3 aColor;
attribute vec4 aParams; // kind, order, impact depth (-1 none), reverse
attribute vec2 aEnds;   // endpoint node indices (-1 none)
attribute float aWidth;
uniform vec2 uResolution;
uniform float uPixelRatio;
uniform float uEdges;
uniform float uTwin;
uniform float uGaps;
uniform float uImpact;
uniform float uImpactOn;
uniform float uHover;
uniform float uSelected;
uniform float uFocus;
varying float vT;
varying float vSide;
varying float vKind;
varying float vAlpha;
varying float vLen;
varying float vFront;
varying float vReverse;
varying float vPicked;
varying float vWitness;
varying vec3 vColor;

vec3 curve(vec3 p0, vec3 p1, vec3 p2, float u) {
  return mix(mix(p0, p1, u), mix(p1, p2, u), u);
}

void main() {
  float kind = aParams.x;
  float order = aParams.y;
  vec3 a = aStart;
  vec3 b = aEnd;
  float grow = 1.0;
  float alpha = 1.0;
  if (kind < 0.5) {
    grow = clamp(uEdges * 1.45 - order * 0.45, 0.0, 1.0);
    alpha = smoothstep(0.0, 0.08, grow);
  } else if (kind < 1.5) {
    // Threads follow their node as it drops from its line through the glass.
    float reveal = clamp(uTwin * 1.3 - order * 0.3, 0.0, 1.0);
    b = mix(a, b, reveal * reveal * (3.0 - 2.0 * reveal));
    alpha = smoothstep(0.0, 0.05, reveal) * (1.0 - 0.55 * smoothstep(0.85, 1.0, reveal));
  } else {
    grow = clamp(uGaps * 1.35 - order * 0.35, 0.0, 1.0);
    alpha = smoothstep(0.0, 0.1, grow);
  }
  float len = distance(a, b);
  vec3 m = (a + b) * 0.5;
  if (kind < 0.5) m.y -= 0.28 * len;

  float along = min(position.x, grow);
  float ahead = along < 0.98 ? along + 0.02 : along - 0.02;
  vec3 p = curve(a, m, b, along);
  vec3 q = curve(a, m, b, ahead);
  vec4 cp = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 cq = projectionMatrix * viewMatrix * vec4(q, 1.0);
  vec2 sp = cp.xy / cp.w * uResolution;
  vec2 sq = cq.xy / cq.w * uResolution;
  vec2 dir = normalize((along < 0.98 ? sq - sp : sp - sq) + vec2(1e-5));
  vec2 normal = vec2(-dir.y, dir.x);

  float picked = max(
    max(step(abs(aEnds.x - uHover), 0.1), step(abs(aEnds.y - uHover), 0.1)),
    max(step(abs(aEnds.x - uSelected), 0.1), step(abs(aEnds.y - uSelected), 0.1))
  );
  float depth = aParams.z;
  float lit = step(0.0, depth) * smoothstep(depth - 1.0, depth - 0.2, uImpact) * uImpactOn;
  float width = aWidth * (1.0 + lit * 1.3 + picked * 0.5) * uPixelRatio;
  cp.xy += normal * position.y * width / uResolution * cp.w;
  gl_Position = cp;

  vT = position.x;
  vSide = position.y;
  vKind = kind;
  vLen = len;
  vFront = uImpact - (depth - 1.0);
  vWitness = step(0.0, depth) * step(0.01, uImpactOn);
  vReverse = aParams.w;
  vPicked = picked;
  float dim = 1.0 - uImpactOn * (1.0 - step(0.0, depth)) * 0.86;
  dim *= 1.0 - uFocus * (1.0 - picked) * 0.6;
  vAlpha = alpha * dim * step(position.x, grow + 0.001);
  vColor = aColor;
}
`;

export const ribbonFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uSignal;
varying float vT;
varying float vSide;
varying float vKind;
varying float vAlpha;
varying float vLen;
varying float vFront;
varying float vReverse;
varying float vPicked;
varying float vWitness;
varying vec3 vColor;

void main() {
  float edge = 1.0 - smoothstep(0.45, 1.0, abs(vSide));
  vec3 col = vColor;
  float alpha = vAlpha * edge;
  if (vKind < 0.5) {
    // Direction is legible: brightness rises toward the target and pulses travel source → target.
    float pulse = smoothstep(0.86, 1.0, fract(vT * max(vLen, 0.5) * 0.7 - uTime * 0.45));
    alpha *= mix(0.5, 1.0, vT) + pulse * 0.6;
    col += vec3(0.15) * pulse;
    float along = vReverse > 0.5 ? 1.0 - vT : vT;
    float lit = step(along, vFront) * vWitness;
    float head = (1.0 - smoothstep(0.0, 0.18, abs(along - vFront))) * step(vFront, 1.0) * vWitness;
    col = mix(col, uSignal * 1.6, lit) + uSignal * head * 1.4;
    alpha = max(alpha, (lit * 0.95 + head) * vAlpha * edge);
  } else if (vKind < 1.5) {
    alpha *= 0.42 + vPicked * 0.58;
  } else {
    float dash = step(0.45, fract(vT * 16.0 - uTime * 0.25));
    alpha *= dash * (1.0 - smoothstep(0.55, 1.0, vT)) * 0.95;
  }
  alpha = max(alpha, vPicked * vAlpha * edge * 0.95);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col * alpha, alpha);
  #include <colorspace_fragment>
}
`;
