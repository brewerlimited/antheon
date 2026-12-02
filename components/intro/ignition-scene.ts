import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LineSegments,
  Mesh,
  NoBlending,
  NormalBlending,
  OrthographicCamera,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
  type Blending,
} from "three";
import type { NavigationBrand } from "./navigation-brand";
import { IGNITION } from "./ignition-timeline";

/**
 * Ignition: charge → detonation → blueprint assembly → lock.
 * Every particle, strut and grid vertex is a closed-form function of time, so any
 * frame can be scrubbed or stilled exactly and the final glyph lands deterministically
 * on the sampled navigation identity (the DOM clone then takes over at scale one).
 */
export { IGNITION };

export type IgnitionTier = 0 | 1 | 2;
export interface IgnitionStats { particles: number; capacity: number; drawCalls: number; tier: IgnitionTier; samples: number; segments: number; shockRadius: number }
export interface IntroScene {
  render(time: number, exitProgress: number, pointer: { x: number; y: number }): void;
  resize(): void;
  updateBrand(brand: NavigationBrand): void;
  dispose(): void;
  stats(): IgnitionStats;
  setTier(tier: IgnitionTier | "auto"): void;
}

type Options = {
  brand: NavigationBrand;
  compact: boolean;
  palette: { ice: string; blue: string; background: string };
  labels?: HTMLElement;
};
type Point2 = { x: number; y: number };

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number) => { const p = clamp((value - from) / (to - from)); return p * p * (3 - 2 * p); };
function randomSequence(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------------------------------------- brand analysis */

type BrandGeometry = {
  contour: [Point2, Point2][];
  samples: Point2[];
  // Measured construction lines in normalized brand space (x: -.5….5, y: up).
  main: { top: number; xHeight: number; baseline: number; left: number; right: number } | null;
  secondary: { top: number; baseline: number; cells: [number, number][] } | null;
  ratio: number;
};

function analyseBrand(brand: NavigationBrand): BrandGeometry {
  const { canvas, width, height } = brand;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const ratio = height / width;
  const normalize = (x: number, y: number): Point2 => ({ x: x / canvas.width - 0.5, y: (0.5 - y / canvas.height) * ratio });
  if (!context) return { contour: [], samples: brand.samples, main: null, secondary: null, ratio };
  const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < canvas.width && y < canvas.height && data[(y * canvas.width + x) * 4 + 3] > 127;

  // Marching squares on a coarse lattice: real glyph outlines for the laser pass.
  const step = Math.max(2, Math.round(canvas.width / 420));
  const contour: [Point2, Point2][] = [];
  for (let y = -step; y < canvas.height; y += step) {
    for (let x = -step; x < canvas.width; x += step) {
      const a = solid(x, y), b = solid(x + step, y), c = solid(x + step, y + step), d = solid(x, y + step);
      const index = (a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0);
      if (index === 0 || index === 15) continue;
      const h = step / 2;
      const top = normalize(x + h, y), right = normalize(x + step, y + h), bottom = normalize(x + h, y + step), left = normalize(x, y + h);
      const add = (p: Point2, q: Point2) => contour.push([p, q]);
      switch (index) {
        case 1: case 14: add(left, bottom); break;
        case 2: case 13: add(bottom, right); break;
        case 3: case 12: add(left, right); break;
        case 4: case 11: add(top, right); break;
        case 6: case 9: add(top, bottom); break;
        case 7: case 8: add(left, top); break;
        case 5: add(left, top); add(bottom, right); break;
        case 10: add(top, right); add(left, bottom); break;
      }
    }
  }

  // Row coverage separates the wordmark from the secondary line and gives real metrics.
  const rows = new Float32Array(canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    let count = 0;
    for (let x = 0; x < canvas.width; x += 2) if (data[(y * canvas.width + x) * 4 + 3] > 127) count++;
    rows[y] = count;
  }
  const blocks: [number, number][] = [];
  let start = -1;
  for (let y = 0; y <= canvas.height; y++) {
    const on = y < canvas.height && rows[y] > 0;
    if (on && start < 0) start = y;
    if (!on && start >= 0) { if (y - start > 4) blocks.push([start, y - 1]); start = -1; }
  }
  blocks.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]));
  const [mainBlock, secondBlock] = [blocks[0], blocks[1]];
  let main: BrandGeometry["main"] = null;
  let secondary: BrandGeometry["secondary"] = null;
  const columnsIn = ([top, bottom]: [number, number]) => {
    let left = canvas.width, right = 0;
    const cells: [number, number][] = [];
    let open = -1;
    for (let x = 0; x <= canvas.width; x++) {
      let on = false;
      if (x < canvas.width) for (let y = top; y <= bottom; y += 2) if (data[(y * canvas.width + x) * 4 + 3] > 127) { on = true; break; }
      if (on) { left = Math.min(left, x); right = Math.max(right, x); }
      if (on && open < 0) open = x;
      if (!on && open >= 0) { cells.push([open, x - 1]); open = -1; }
    }
    return { left, right, cells };
  };
  if (mainBlock) {
    const [top, bottom] = mainBlock;
    let peak = 0;
    for (let y = top; y <= bottom; y++) peak = Math.max(peak, rows[y]);
    let xLine = top;
    for (let y = top; y <= bottom; y++) if (rows[y] > peak * 0.5) { xLine = y; break; }
    const { left, right } = columnsIn(mainBlock);
    main = { top: normalize(0, top).y, xHeight: normalize(0, xLine).y, baseline: normalize(0, bottom + 1).y, left: normalize(left, 0).x, right: normalize(right + 1, 0).x };
  }
  if (secondBlock) {
    const { cells } = columnsIn(secondBlock);
    secondary = { top: normalize(0, secondBlock[0]).y, baseline: normalize(0, secondBlock[1] + 1).y, cells: cells.map(([a, b]) => [normalize(a, 0).x, normalize(b + 1, 0).x]) };
  }
  return { contour, samples: brand.samples, main, secondary, ratio };
}

/* ---------------------------------------------------------------- shaders */

const timeline = /* glsl */ `
  uniform float uTime;
  uniform float uExit;
  float sat(float x) { return clamp(x, 0.0, 1.0); }
  float chargeOf(float t) { return smoothstep(0.45, ${IGNITION.detonate.toFixed(2)}, t); }
  float blastOf(float t) { return max(t - ${IGNITION.detonate.toFixed(2)}, 0.0); }
  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;

const particleField = timeline + /* glsl */ `
  uniform float uWordWidth;
  uniform float uCenterY;
  uniform float uAssembledGain;
  attribute vec3 aStart;
  attribute vec4 aSeed;
  attribute vec3 aTarget; // xy: glyph sample, z: 1 for free embers
  varying float vAlpha;
  varying vec3 vColor;
  uniform vec3 uIce;
  uniform vec3 uElectric;
  uniform vec3 uViolet;
  const float PI = 3.14159265;
  vec3 coreAt() { return vec3(0.0, uCenterY, 0.0); }
  vec3 chargePos(float t) {
    float c = chargeOf(t);
    float k = pow(c, 2.4);
    // Angular velocity rises as the radius collapses.
    float ang = (0.55 + aSeed.y * 0.9) * (t * 0.2 + c * 1.1 + k * k * 6.0);
    vec3 s = aStart;
    s.xy = rot(ang) * s.xy;
    vec3 p = s * mix(1.0, 0.012, k);
    p.z *= mix(1.0, 0.4, k);
    return coreAt() + p;
  }
  vec3 blastPos(float t) {
    float e = blastOf(t);
    vec3 s = aStart;
    vec3 seedDir = normalize(vec3(sin(aSeed.z * 43.7 + aSeed.x * 11.0), cos(aSeed.w * 37.1 + aSeed.y * 7.0), sin(aSeed.x * 19.3 + aSeed.w * 5.0)));
    vec3 dir = normalize(mix(normalize(s + 1e-4), seedDir, 0.55));
    dir.z *= 0.55;
    float speed = 3.5 + 21.0 * pow(aSeed.y, 1.6);
    float drag = 2.0 + aSeed.z * 1.6;
    vec3 p = coreAt() + s * 0.012 + dir * speed * (1.0 - exp(-drag * e)) / drag;
    p += vec3(sin(aSeed.w * 31.0 + e * 1.7), cos(aSeed.z * 23.0 + e * 1.3), sin(aSeed.x * 17.0 + e * 1.1)) * 0.35 * smoothstep(0.0, 0.8, e);
    return p;
  }
  float assemblyOf(float t) {
    float a = sat((t - (2.2 + aSeed.x * 0.55)) / (0.62 + aSeed.y * 0.25));
    return a < 0.5 ? 4.0 * a * a * a : 1.0 - pow(-2.0 * a + 2.0, 3.0) / 2.0;
  }
  vec3 particleAt(float t, out float assembled) {
    vec3 p = t < ${IGNITION.detonate.toFixed(2)} ? chargePos(t) : blastPos(t);
    assembled = 0.0;
    if (aTarget.z < 0.5) {
      float a = assemblyOf(t);
      assembled = a;
      vec3 target = vec3(aTarget.xy * uWordWidth + vec2(0.0, uCenterY), 0.0);
      vec3 delta = target - p;
      vec3 perp = normalize(vec3(-delta.y, delta.x, 0.0) + 1e-4);
      p = mix(p, target, a) + perp * sin(a * PI) * (0.4 + aSeed.w * 1.6) + vec3(0.0, 0.0, sin(a * PI) * (aSeed.z - 0.5) * 4.0);
      // A short horizontal-slice fracture before the lock.
      float fracture = sin(PI * sat((t - ${IGNITION.lock.toFixed(2)}) / 0.14)) * a;
      float slice = floor((aTarget.y + 0.5) * 22.0);
      p.x += sin(slice * 12.9) * fracture * uWordWidth * 0.014;
      p.z += cos(slice * 7.7) * fracture * 0.3;
    } else {
      float e = blastOf(t);
      p.xy = coreAt().xy + rot(e * 0.08 * (aSeed.x - 0.5)) * (p.xy - coreAt().xy);
      p.z += pow(uExit, 1.6) * 45.0 * (0.5 + aSeed.y);
    }
    return p;
  }
  vec3 colourAt(float t, float assembled) {
    float k = pow(chargeOf(t), 2.4);
    vec3 colour = mix(uIce * 0.75, vec3(1.0), k);
    if (t >= ${IGNITION.detonate.toFixed(2)}) {
      float heat = exp(-blastOf(t) * 3.2);
      vec3 cool = aSeed.z > 0.78 ? uViolet : uElectric;
      colour = mix(mix(cool, uIce, 0.3), vec3(1.0, 0.96, 0.9), heat);
    }
    return mix(colour, mix(uIce, vec3(1.0), 0.65), assembled);
  }
  float baseAlpha(float t, vec3 p, float assembled) {
    float birth = smoothstep(0.08 + aSeed.x * 0.35, 0.35 + aSeed.x * 0.4, t);
    float alpha = birth * (0.35 + aSeed.z * 0.65);
    // Density compensation: brightness falls as particles crowd the core, so the
    // charge and the blast read as sparks rather than one saturated disc.
    float r = length(p - coreAt());
    float density = clamp(r * r / 6.0, 0.02, 1.0);
    float flight = 1.0 + 0.8 * smoothstep(1.9, 2.3, t) * (1.0 - assembled);
    alpha *= mix(density * flight, uAssembledGain, assembled);
    float ember = aTarget.z;
    alpha *= mix(1.0 - smoothstep(${IGNITION.reveal.toFixed(2)}, ${(IGNITION.reveal + IGNITION.revealDuration).toFixed(2)}, t), (1.0 - smoothstep(0.5, 1.0, uExit)) * 0.7, ember);
    return alpha;
  }
`;

const pointVertex = particleField + /* glsl */ `
  uniform float uPixelRatio;
  void main() {
    float assembled;
    vec3 p = particleAt(uTime, assembled);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float e = blastOf(uTime);
    float flare = 1.0 + 2.2 * exp(-e * 6.0) * step(${IGNITION.detonate.toFixed(2)}, uTime);
    float size = mix((0.8 + aSeed.w * 1.3) * flare, 1.15, assembled);
    gl_PointSize = uPixelRatio * size * clamp(13.0 / max(1.0, -mv.z), 0.4, 5.0);
    vAlpha = baseAlpha(uTime, p, assembled) * smoothstep(0.1, 1.0, -mv.z);
    vColor = colourAt(uTime, assembled);
  }
`;
const pointFragment = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float edge = 1.0 - smoothstep(0.15, 0.5, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vColor, vAlpha * edge);
  }
`;
const streakVertex = particleField + /* glsl */ `
  attribute float aTail;
  void main() {
    float assembled;
    float t = uTime - aTail * (uTime < ${IGNITION.detonate.toFixed(2)} ? 0.07 : 0.05);
    vec3 p = particleAt(t, assembled);
    float now;
    vec3 head = particleAt(uTime, now);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float e = blastOf(uTime);
    float k = pow(chargeOf(uTime), 2.4);
    float energy = uTime < ${IGNITION.detonate.toFixed(2)} ? 0.35 * k : 0.85 * exp(-e * 2.4);
    vAlpha = baseAlpha(uTime, head, now) * energy * (1.0 - aTail) * (1.0 - now) * smoothstep(0.1, 1.0, -mv.z);
    vColor = colourAt(uTime, now);
  }
`;
const lineFragment = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, vAlpha); }
`;

const strutVertex = timeline + /* glsl */ `
  attribute vec3 aOffset;
  attribute vec3 aSize;
  attribute float aRoll;
  attribute vec3 aSeed;
  varying vec3 vLocal;
  varying vec3 vSize;
  varying vec3 vWorld;
  varying float vFade;
  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
  mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
  void main() {
    float k = pow(chargeOf(uTime), 2.4);
    float e = blastOf(uTime);
    float spin = e * (1.5 + aSeed.x * 4.0);
    vec3 local = rotZ(aRoll + spin * (aSeed.y - 0.5)) * rotX(spin * (aSeed.z - 0.5)) * (position * aSize);
    vec3 p = aOffset + local;
    // Gravitational lensing: the tunnel twists and contracts toward the core.
    p.xy = rot(k * 1.1 / (1.0 + abs(p.z) * 0.03)) * p.xy;
    p.xy *= mix(1.0, 0.55, k * exp(-abs(p.z + 10.0) * 0.02));
    float travel = (1.0 - exp(-1.8 * e)) / 1.8;
    p.xy += normalize(aOffset.xy + 1e-3) * (10.0 + aSeed.y * 30.0) * travel;
    p.z += (aSeed.z - 0.3) * 12.0 * travel;
    vLocal = position;
    vSize = aSize;
    vWorld = p;
    vFade = (1.0 - smoothstep(0.25, 1.15, e)) * smoothstep(0.1, 0.75, uTime);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const strutFragment = /* glsl */ `
  uniform float uTime;
  uniform float uFlash;
  uniform vec3 uIce;
  uniform vec3 uElectric;
  uniform vec3 uViolet;
  varying vec3 vLocal;
  varying vec3 vSize;
  varying vec3 vWorld;
  varying float vFade;
  void main() {
    vec3 d = (0.5 - abs(vLocal)) * vSize;
    float edgeDistance = max(min(d.x, d.y), min(max(d.x, d.y), d.z));
    float edge = exp(-edgeDistance * 22.0);
    float sweep = mod(uTime * 26.0, 90.0) - 60.0;
    float scan = exp(-abs(vWorld.z * 0.6 + vWorld.y * 0.3 - sweep) * 0.35);
    vec3 accent = mix(uElectric, uViolet, 0.5 + 0.5 * sin(vWorld.x * 0.1 + vWorld.z * 0.05 - uTime * 0.6));
    vec3 colour = vec3(0.03, 0.045, 0.08) + accent * (edge * 0.9 + scan * 0.35) + uIce * edge * scan * 0.4 + vec3(1.0, 0.95, 0.88) * edge * uFlash * 0.8;
    float depth = smoothstep(-110.0, -10.0, vWorld.z) * 0.8 + 0.2;
    gl_FragColor = vec4(colour, (0.35 + edge * 0.65) * vFade * depth);
  }
`;
const gridVertex = timeline + /* glsl */ `
  attribute float aKind;
  varying float vAlpha;
  varying vec3 vColor;
  uniform vec3 uIce;
  uniform vec3 uElectric;
  void main() {
    vec3 p = position;
    float k = pow(chargeOf(uTime), 2.4);
    float e = blastOf(uTime);
    float dist = length(p.xz);
    // A gravity well during charge, then a travelling shock front across the datum.
    p.y -= k * 3.2 * exp(-dist * 0.07);
    float front = exp(-pow(dist - e * 18.0, 2.0) * 0.045) * step(${IGNITION.detonate.toFixed(2)}, uTime);
    p.y += front * 2.4 * exp(-e * 0.9);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float fade = smoothstep(0.15, 0.9, uTime) * mix(1.0, 0.18, smoothstep(2.6, 3.5, uTime)) * (1.0 - smoothstep(0.1, 0.7, uExit));
    vAlpha = (0.11 + aKind * 0.05 + front * 0.6 * exp(-e * 0.6) + k * 0.08) * fade * smoothstep(-140.0, -20.0, p.z) * smoothstep(0.3, 3.0, -mv.z);
    vColor = mix(uIce, uElectric, front);
  }
`;
const blueprintVertex = timeline + /* glsl */ `
  uniform float uWordWidth;
  uniform float uCenterY;
  uniform vec3 uIce;
  uniform vec3 uElectric;
  attribute float aOrder;
  attribute float aKind; // 0 construction, 1 contour laser
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec3 p = vec3(position.xy * uWordWidth + vec2(0.0, uCenterY), 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float start = aKind < 0.5 ? 2.35 : 2.55;
    float progress = aKind < 0.5 ? smoothstep(2.35, 2.95, uTime) : clamp((uTime - 2.55) / 0.8, 0.0, 1.0);
    // Nothing exists before its pass begins: an element ordered at zero must not
    // count as already drawn (or carry a laser head) while progress is still zero.
    float begun = step(start, uTime);
    float drawn = step(aOrder, progress) * step(0.0001, progress) * begun;
    float head = exp(-max(progress - aOrder, 0.0) * 60.0) * drawn * step(progress, 0.999);
    float fade = 1.0 - smoothstep(3.56, ${(IGNITION.reveal + 0.02).toFixed(2)}, uTime);
    vAlpha = (aKind < 0.5 ? 0.32 * drawn : 0.38 * drawn + head * 1.4) * fade;
    vColor = mix(uIce, vec3(1.0), head);
    if (aKind < 0.5) vColor = mix(uElectric, uIce, 0.5);
  }
`;
const dustVertex = timeline + /* glsl */ `
  uniform float uPixelRatio;
  uniform vec3 uIce;
  attribute vec3 aSeed;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec3 p = position;
    float e = blastOf(uTime);
    p.z += uTime * (0.12 + aSeed.x * 0.3) + pow(uExit, 1.5) * (20.0 + aSeed.y * 30.0) + (1.0 - exp(-2.0 * e)) * 6.0 * aSeed.z;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPixelRatio * (0.7 + aSeed.z * 1.4) * clamp(18.0 / max(1.0, -mv.z), 0.45, 6.0);
    vAlpha = (0.14 + aSeed.y * 0.26) * smoothstep(0.2, 1.0, uTime) * (1.0 - smoothstep(0.5, 0.95, uExit)) * smoothstep(0.2, 2.0, -mv.z);
    vColor = uIce;
  }
`;

const fullscreenVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const downFragment = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uTexel;
  uniform float uPrefilter;
  varying vec2 vUv;
  void main() {
    vec2 o = uTexel * 0.5;
    vec4 c = texture2D(tInput, vUv) * 4.0 + texture2D(tInput, vUv - o) + texture2D(tInput, vUv + o) + texture2D(tInput, vUv + vec2(o.x, -o.y)) + texture2D(tInput, vUv - vec2(o.x, -o.y));
    c /= 8.0;
    if (uPrefilter > 0.5) {
      float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb *= smoothstep(0.18, 0.75, luma);
    }
    gl_FragColor = vec4(c.rgb, 1.0);
  }
`;
const upFragment = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec2 o = uTexel * 0.5;
    vec3 c = texture2D(tInput, vUv + vec2(-o.x * 2.0, 0.0)).rgb + texture2D(tInput, vUv + vec2(o.x * 2.0, 0.0)).rgb
      + texture2D(tInput, vUv + vec2(0.0, -o.y * 2.0)).rgb + texture2D(tInput, vUv + vec2(0.0, o.y * 2.0)).rgb
      + (texture2D(tInput, vUv + vec2(-o.x, o.y)).rgb + texture2D(tInput, vUv + o).rgb + texture2D(tInput, vUv - o).rgb + texture2D(tInput, vUv + vec2(o.x, -o.y)).rgb) * 2.0;
    gl_FragColor = vec4(c / 12.0, 1.0);
  }
`;
const compositeFragment = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float uBloom;
  uniform vec2 uResolution;
  uniform vec2 uCore;
  uniform float uTime;
  uniform float uCharge;
  uniform float uCoreGlow;
  uniform float uFlash;
  uniform float uShockRadius;
  uniform float uShockStrength;
  uniform float uGlitch;
  uniform float uAberration;
  uniform float uFade;
  uniform vec3 uIce;
  uniform vec3 uElectric;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    float aspect = uResolution.x / uResolution.y;
    vec2 d = (vUv - uCore) * vec2(aspect, 1.0);
    float dist = length(d);
    vec2 direction = d / (dist + 1e-4);
    float band = dist - uShockRadius;
    float wave = exp(-band * band * 900.0) * uShockStrength;
    vec2 uv = vUv - direction / vec2(aspect, 1.0) * wave * 0.035;
    float slice = floor(vUv.y * 28.0);
    float tick = floor(uTime * 30.0);
    uv.x += (hash(vec2(slice, tick)) - 0.5) * 0.05 * uGlitch * step(0.62, hash(vec2(slice * 1.7, tick + 3.0)));
    vec2 shift = direction / vec2(aspect, 1.0) * (uAberration + wave * 0.012 + uGlitch * 0.006);
    vec3 colour = vec3(texture2D(tScene, uv + shift).r, texture2D(tScene, uv).g, texture2D(tScene, uv - shift).b);
    colour += texture2D(tBloom, uv).rgb * uBloom;
    float pulse = 0.55 + 0.45 * sin(uTime * (7.0 + uCharge * 38.0));
    colour += mix(uIce, vec3(1.0), uCharge) * uCoreGlow * pulse * exp(-dist * mix(30.0, 11.0, uCharge));
    vec3 hot = vec3(1.0, 0.96, 0.9);
    colour += hot * uFlash * (exp(-dist * 5.5) * 0.85 + exp(-abs(d.y) * 240.0) * exp(-abs(d.x) * 1.6) * 0.75);
    colour += mix(uElectric, uIce, 0.4) * uShockStrength * exp(-band * band * 5000.0) * 0.55;
    float secondBand = dist - uShockRadius * 0.72;
    colour += uElectric * uShockStrength * exp(-secondBand * secondBand * 9000.0) * 0.25;
    float luma = max(colour.r, max(colour.g, colour.b));
    colour += (hash(vUv * uResolution + fract(uTime) * 61.0) - 0.5) * 0.04 * (0.25 + luma);
    colour *= uFade;
    float alpha = clamp(max(colour.r, max(colour.g, colour.b)), 0.0, 1.0);
    gl_FragColor = vec4(min(max(colour, 0.0), vec3(alpha)), alpha);
  }
`;

/* ---------------------------------------------------------------- scene */

const TIERS = [
  { particles: 0.32, bloomLevels: 0, streaks: false, pixelRatio: 1 },
  { particles: 0.6, bloomLevels: 4, streaks: true, pixelRatio: 1.25 },
  { particles: 1, bloomLevels: 5, streaks: true, pixelRatio: 1.75 },
] as const;

export async function createIntroScene(canvas: HTMLCanvasElement, options: Options): Promise<IntroScene> {
  const { compact, palette } = options;
  let brand = options.brand;
  const random = randomSequence(90210);
  const capacity = compact ? 24576 : 65536;
  const streakCount = compact ? 2400 : 7000;
  const geometries: BufferGeometry[] = [];
  const materials: ShaderMaterial[] = [];
  const targets: WebGLRenderTarget[] = [];
  let renderer: WebGLRenderer | undefined;
  let disposed = false;

  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance", premultipliedAlpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    renderer.debug.onShaderError = (gl, _program, vertex, fragment) => {
      const log = process.env.NODE_ENV === "development" ? ` ${gl.getShaderInfoLog(vertex) || ""} ${gl.getShaderInfoLog(fragment) || ""}`.trim() : "";
      throw new Error(`The Anthēon ignition shader failed to compile.${log ? " " + log : ""}`);
    };
    const floatTargets = renderer.extensions.has("EXT_color_buffer_half_float") || renderer.extensions.has("EXT_color_buffer_float");
    const lowPower = (navigator.hardwareConcurrency || 8) <= 4;
    let autoTier: IgnitionTier = lowPower ? 1 : 2;
    let tier: IgnitionTier = autoTier;
    let forcedTier: IgnitionTier | null = null;

    const uniforms = {
      uTime: { value: 0 }, uExit: { value: 0 }, uFlash: { value: 0 },
      uWordWidth: { value: 10 }, uCenterY: { value: 0.4 }, uAssembledGain: { value: 1 },
      uPixelRatio: { value: 1 }, uPointer: { value: new Vector2() },
      uIce: { value: new Color(palette.ice) }, uElectric: { value: new Color("#579dff") }, uViolet: { value: new Color("#8d72ff") },
    };
    const material = (vertexShader: string, fragmentShader: string, blending: Blending = AdditiveBlending, extra: Record<string, { value: unknown }> = {}) => {
      const value = new ShaderMaterial({ uniforms: { ...uniforms, ...extra }, vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: false, blending });
      materials.push(value);
      return value;
    };
    const track = <T extends BufferGeometry>(value: T) => { geometries.push(value); return value; };

    /* identity scene: particles, streaks, blueprint */
    const identity = new Scene();
    const identityCamera = new PerspectiveCamera(40, 1, 0.08, 150);
    identityCamera.position.z = 13;

    const starts = new Float32Array(capacity * 3), seeds = new Float32Array(capacity * 4), aims = new Float32Array(capacity * 3);
    for (let i = 0; i < capacity; i++) {
      // A flattened spherical shell around the core, deep in z.
      const theta = random() * Math.PI * 2, phi = Math.acos(random() * 2 - 1), radius = 3 + Math.pow(random(), 0.7) * 12;
      starts.set([Math.sin(phi) * Math.cos(theta) * radius * 1.35, Math.sin(phi) * Math.sin(theta) * radius * 0.8, Math.cos(phi) * radius * 1.6 - 6], i * 3);
      seeds.set([random(), random(), random(), random()], i * 4);
    }
    let geometryInfo = analyseBrand(brand);
    const assignTargets = () => {
      const { samples, contour } = geometryInfo;
      for (let i = 0; i < capacity; i++) {
        const ember = seeds[i * 4 + 3] > 0.86 ? 1 : 0;
        let point: Point2;
        if (contour.length && seeds[i * 4 + 2] < 0.2) {
          const [a, b] = contour[Math.floor(seeds[i * 4] * contour.length) % contour.length];
          point = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        } else point = samples[Math.floor(((i * 0.61803398875) % 1) * samples.length)];
        aims.set([point.x, point.y, ember], i * 3);
      }
    };
    assignTargets();
    const particleGeometry = track(new BufferGeometry());
    particleGeometry.setAttribute("position", new BufferAttribute(new Float32Array(capacity * 3), 3));
    particleGeometry.setAttribute("aStart", new BufferAttribute(starts, 3));
    particleGeometry.setAttribute("aSeed", new BufferAttribute(seeds, 4));
    particleGeometry.setAttribute("aTarget", new BufferAttribute(aims, 3));
    const particles = new Points(particleGeometry, material(pointVertex, pointFragment));
    particles.frustumCulled = false;
    identity.add(particles);

    // Streaks reuse the first particles' attributes, duplicated as head/tail pairs.
    const streakGeometry = track(new BufferGeometry());
    const pair = (source: Float32Array, size: number) => {
      const out = new Float32Array(streakCount * 2 * size);
      for (let i = 0; i < streakCount; i++) for (let j = 0; j < size; j++) { out[i * 2 * size + j] = source[i * size + j]; out[(i * 2 + 1) * size + j] = source[i * size + j]; }
      return out;
    };
    const tails = new Float32Array(streakCount * 2);
    for (let i = 0; i < streakCount; i++) tails[i * 2 + 1] = 1;
    streakGeometry.setAttribute("position", new BufferAttribute(new Float32Array(streakCount * 6), 3));
    streakGeometry.setAttribute("aStart", new BufferAttribute(pair(starts, 3), 3));
    streakGeometry.setAttribute("aSeed", new BufferAttribute(pair(seeds, 4), 4));
    const streakAims = new BufferAttribute(pair(aims, 3), 3);
    streakGeometry.setAttribute("aTarget", streakAims);
    streakGeometry.setAttribute("aTail", new BufferAttribute(tails, 1));
    const streaks = new LineSegments(streakGeometry, material(streakVertex, lineFragment));
    streaks.frustumCulled = false;
    identity.add(streaks);

    const blueprintMaterial = material(blueprintVertex, lineFragment);
    let blueprint: LineSegments | undefined;
    const buildBlueprint = () => {
      if (blueprint) { identity.remove(blueprint); blueprint.geometry.dispose(); }
      const positions: number[] = [], order: number[] = [], kind: number[] = [];
      const line = (a: Point2, b: Point2, o: number, k: number) => { positions.push(a.x, a.y, 0, b.x, b.y, 0); order.push(o, o); kind.push(k, k); };
      const { main, secondary, contour } = geometryInfo;
      const span = 0.62;
      if (main) {
        [main.top, main.xHeight, main.baseline].forEach((y, i) => line({ x: -span, y }, { x: span, y }, i * 0.12, 0));
        [main.left, main.right].forEach((x, i) => line({ x, y: main.top + 0.05 }, { x, y: (secondary?.baseline ?? main.baseline) - 0.05 }, 0.35 + i * 0.1, 0));
        // Dimension ticks along the right edge.
        const tickX = span - 0.02;
        line({ x: tickX, y: main.top }, { x: tickX, y: main.baseline }, 0.55, 0);
        line({ x: tickX - 0.012, y: main.xHeight }, { x: tickX + 0.012, y: main.xHeight }, 0.6, 0);
      }
      if (secondary) {
        [secondary.top, secondary.baseline].forEach((y, i) => line({ x: -span * 0.8, y }, { x: span * 0.8, y }, 0.7 + i * 0.08, 0));
        secondary.cells.forEach(([a, b], i) => {
          const y = secondary.baseline - 0.018;
          line({ x: a, y }, { x: a, y: y - 0.02 }, 0.75 + i * 0.03, 0);
          line({ x: b, y }, { x: b, y: y - 0.02 }, 0.76 + i * 0.03, 0);
        });
      }
      const jitter = randomSequence(77);
      for (const [a, b] of contour) line(a, b, Math.min(0.999, Math.max(0.002, (a.x + b.x) / 2 + 0.5 + (jitter() - 0.5) * 0.04)), 1);
      const value = new BufferGeometry();
      value.setAttribute("position", new Float32BufferAttribute(positions, 3));
      value.setAttribute("aOrder", new Float32BufferAttribute(order, 1));
      value.setAttribute("aKind", new Float32BufferAttribute(kind, 1));
      blueprint = new LineSegments(value, blueprintMaterial);
      blueprint.frustumCulled = false;
      identity.add(blueprint);
    };
    buildBlueprint();

    /* world scene: lensing struts, gravity-well datum, dust */
    const world = new Scene();
    const camera = new PerspectiveCamera(compact ? 50 : 42, 1, 0.1, 260);
    const strutCount = compact ? 90 : 220;
    const box = new BoxGeometry(1, 1, 1, 6, 1, 6);
    const strutGeometry = track(new InstancedBufferGeometry());
    strutGeometry.index = box.index;
    strutGeometry.setAttribute("position", box.getAttribute("position"));
    strutGeometry.setAttribute("normal", box.getAttribute("normal"));
    box.dispose();
    const offsets = new Float32Array(strutCount * 3), sizes = new Float32Array(strutCount * 3), rolls = new Float32Array(strutCount), strutSeeds = new Float32Array(strutCount * 3);
    for (let i = 0; i < strutCount; i++) {
      const angle = random() * Math.PI * 2, radius = (compact ? 5 : 7) + random() * 10, z = -95 + random() * 92;
      offsets.set([Math.cos(angle) * radius, Math.sin(angle) * radius * 0.8, z], i * 3);
      const lengthwise = random() < 0.6, length = lengthwise ? 6 + random() * 16 : 4 + random() * 7, width = 0.12 + random() * 0.55;
      sizes.set(lengthwise ? [width, width * (0.5 + random()), length] : [length, width, width * (1 + random() * 3)], i * 3);
      rolls[i] = lengthwise ? angle : angle + Math.PI / 2;
      strutSeeds.set([random(), random(), random()], i * 3);
    }
    strutGeometry.setAttribute("aOffset", new InstancedBufferAttribute(offsets, 3));
    strutGeometry.setAttribute("aSize", new InstancedBufferAttribute(sizes, 3));
    strutGeometry.setAttribute("aRoll", new InstancedBufferAttribute(rolls, 1));
    strutGeometry.setAttribute("aSeed", new InstancedBufferAttribute(strutSeeds, 3));
    strutGeometry.instanceCount = strutCount;
    const struts = new Mesh(strutGeometry, material(strutVertex, strutFragment, NormalBlending));
    struts.frustumCulled = false;
    world.add(struts);

    const gridPositions: number[] = [], gridKinds: number[] = [];
    const gridStep = compact ? 6 : 4, segment = 2;
    for (let x = -64; x <= 64; x += gridStep) for (let z = 8; z > -140; z -= segment) { gridPositions.push(x, -5.5, z, x, -5.5, z - segment); gridKinds.push(x === 0 ? 1 : 0, x === 0 ? 1 : 0); }
    for (let z = 8; z >= -140; z -= gridStep + 1) for (let x = -64; x < 64; x += segment) { gridPositions.push(x, -5.5, z, x + segment, -5.5, z); gridKinds.push(0, 0); }
    const grid = new LineSegments(track(new BufferGeometry()), material(gridVertex, lineFragment));
    grid.geometry.setAttribute("position", new Float32BufferAttribute(gridPositions, 3));
    grid.geometry.setAttribute("aKind", new Float32BufferAttribute(gridKinds, 1));
    grid.frustumCulled = false;
    world.add(grid);

    const dustPositions: number[] = [], dustSeeds: number[] = [];
    for (let i = 0; i < (compact ? 600 : 1600); i++) {
      const z = -110 + random() * 120, depth = (14 - z) / 14;
      dustPositions.push((random() - 0.5) * (compact ? 14 : 32) * depth, (random() - 0.5) * 20 * depth, z);
      dustSeeds.push(random(), random(), random());
    }
    const dust = new Points(track(new BufferGeometry()), material(dustVertex, pointFragment));
    dust.geometry.setAttribute("position", new Float32BufferAttribute(dustPositions, 3));
    dust.geometry.setAttribute("aSeed", new Float32BufferAttribute(dustSeeds, 3));
    dust.frustumCulled = false;
    world.add(dust);

    /* post: scene target → dual-kawase bloom → shock/aberration composite */
    const quad = track(new BufferGeometry());
    quad.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const postCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postScene = new Scene();
    const postMesh = new Mesh(quad);
    postMesh.frustumCulled = false;
    postScene.add(postMesh);
    const post = (fragmentShader: string, extra: Record<string, { value: unknown }>, blending: Blending = NoBlending) => {
      const value = new ShaderMaterial({ uniforms: extra, vertexShader: fullscreenVertex, fragmentShader, depthTest: false, depthWrite: false, blending, transparent: blending !== NoBlending });
      materials.push(value);
      return value;
    };
    const downMaterial = post(downFragment, { tInput: { value: null }, uTexel: { value: new Vector2() }, uPrefilter: { value: 0 } });
    const upMaterial = post(upFragment, { tInput: { value: null }, uTexel: { value: new Vector2() } }, AdditiveBlending);
    const compositeUniforms = {
      tScene: { value: null as unknown }, tBloom: { value: null as unknown }, uBloom: { value: 0.9 },
      uResolution: { value: new Vector2(1, 1) }, uCore: { value: new Vector2(0.5, 0.54) }, uTime: { value: 0 },
      uCharge: { value: 0 }, uCoreGlow: { value: 0 }, uFlash: { value: 0 }, uShockRadius: { value: 0 }, uShockStrength: { value: 0 },
      uGlitch: { value: 0 }, uAberration: { value: 0.0015 }, uFade: { value: 1 }, uIce: uniforms.uIce, uElectric: uniforms.uElectric,
    };
    const compositeMaterial = post(compositeFragment, compositeUniforms);
    const targetType = floatTargets ? HalfFloatType : UnsignedByteType;
    const sceneTarget = new WebGLRenderTarget(1, 1, { type: targetType, depthBuffer: false });
    targets.push(sceneTarget);
    const mips = Array.from({ length: 5 }, () => { const value = new WebGLRenderTarget(1, 1, { type: targetType, depthBuffer: false }); targets.push(value); return value; });
    const blackTarget = new WebGLRenderTarget(1, 1, { depthBuffer: false });
    targets.push(blackTarget);

    let width = 0, height = 0, shockRadius = 0;
    const drawPass = (materialValue: ShaderMaterial, target: WebGLRenderTarget | null, clear = true) => {
      postMesh.material = materialValue;
      renderer!.setRenderTarget(target);
      if (clear) renderer!.clear();
      renderer!.render(postScene, postCamera);
    };
    const applyTier = () => {
      if (!renderer) return;
      const settings = TIERS[tier];
      particleGeometry.setDrawRange(0, Math.floor(capacity * settings.particles));
      updateGain();
      streakGeometry.setDrawRange(0, settings.streaks ? Math.floor(streakCount * settings.particles) * 2 : 0);
      const ratio = Math.min(window.devicePixelRatio || 1, compact ? Math.min(settings.pixelRatio, 1.5) : settings.pixelRatio);
      if (renderer.getPixelRatio() !== ratio) { renderer.setPixelRatio(ratio); width = 0; resize(); }
      uniforms.uPixelRatio.value = renderer.getPixelRatio();
    };

    function updateGain() {
      if (!width) return;
      const cssWordWidth = width < 700 ? width * 0.82 : Math.min(width * 0.64, 900);
      const glyphArea = Math.max(1, cssWordWidth * cssWordWidth * geometryInfo.ratio * 0.35);
      const active = (particleGeometry.drawRange.count === Infinity ? capacity : particleGeometry.drawRange.count) * 0.86;
      uniforms.uAssembledGain.value = Math.min(1, Math.max(0.25, 0.7 / (active * 1.32 / glyphArea)));
    }
    function resize() {
      if (disposed || !renderer) return;
      const bounds = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, Math.round(bounds.width || window.innerWidth));
      const nextHeight = Math.max(1, Math.round(bounds.height || window.innerHeight));
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth; height = nextHeight;
      renderer.setSize(width, height, false);
      const buffer = renderer.getDrawingBufferSize(new Vector2());
      sceneTarget.setSize(buffer.x, buffer.y);
      mips.forEach((mip, i) => mip.setSize(Math.max(1, buffer.x >> (i + 1)), Math.max(1, buffer.y >> (i + 1))));
      compositeUniforms.uResolution.value.copy(buffer);
      camera.aspect = width / height; camera.updateProjectionMatrix();
      identityCamera.aspect = width / height; identityCamera.updateProjectionMatrix();
      const viewHeight = 2 * Math.tan(identityCamera.fov * Math.PI / 360) * 13;
      const viewWidth = viewHeight * identityCamera.aspect;
      const cssWordWidth = width < 700 ? width * 0.82 : Math.min(width * 0.64, 900);
      uniforms.uWordWidth.value = viewWidth * cssWordWidth / width;
      uniforms.uCenterY.value = viewHeight * 0.04;
      updateGain();
      layoutLabels();
    }

    /* measured annotations, positioned in CSS pixels over the forming glyph */
    type Label = { element: HTMLElement; x: number; y: number; align: "left" | "right"; at: number };
    const labels: Label[] = [];
    const buildLabels = () => {
      labels.forEach(({ element }) => element.remove());
      labels.length = 0;
      const host = options.labels;
      if (!host) return;
      const { main, secondary, contour, samples } = geometryInfo;
      const px = (value: number) => (value * brand.width).toFixed(1);
      const add = (text: string, x: number, y: number, align: "left" | "right", at: number) => {
        const element = document.createElement("span");
        element.className = "ignition-label";
        element.dataset.align = align;
        element.textContent = text;
        host.append(element);
        labels.push({ element, x, y, align, at });
      };
      if (main) {
        if (!compact) add(`ASC ${px(main.top - main.baseline)}PX`, -0.62, main.top, "left", 2.45);
        add(`X-HEIGHT ${px(main.xHeight - main.baseline)}PX · ${((main.xHeight - main.baseline) / (main.top - main.baseline)).toFixed(2)}`, -0.62, main.xHeight, "left", 2.55);
        if (!compact) add("BASELINE 0.0", -0.62, main.baseline, "left", 2.65);
        if (!compact) add(`WIDTH ${px(main.right - main.left)}PX`, 0.62, main.top, "right", 2.75);
      }
      if (secondary && secondary.cells.length > 1) {
        const gaps = secondary.cells.slice(1).map(([a], i) => a - secondary.cells[i][1]);
        const capHeight = secondary.top - secondary.baseline;
        add(`TRACK ${(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length / capHeight).toFixed(2)}EM · ${secondary.cells.length} CELLS`, 0.5, secondary.baseline, "right", 2.85);
      }
      add(`${contour.length.toLocaleString("en-GB")} CONTOUR SEG · ${samples.length.toLocaleString("en-GB")} SAMPLES`, -0.5, (secondary?.baseline ?? main?.baseline ?? 0) - 0.06, "left", 2.95);
      layoutLabels();
    };
    function layoutLabels() {
      if (!width) return;
      const cssWordWidth = width < 700 ? width * 0.82 : Math.min(width * 0.64, 900);
      for (const label of labels) {
        const x = width / 2 + (width < 700 ? Math.max(-0.5, Math.min(0.5, label.x)) : label.x) * cssWordWidth, y = height * 0.46 - label.y * cssWordWidth;
        label.element.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(${label.align === "right" ? "-100%" : "0"},-120%)`;
      }
    }
    buildLabels();

    /* adaptive quality: watch real frame cost and step down once it is sustained */
    let lastRender = 0, slowFrames = 0, sampledFrames = 0;
    const adapt = (time: number) => {
      const now = performance.now();
      const delta = lastRender ? now - lastRender : 0;
      lastRender = now;
      if (forcedTier !== null || time < 0.45 || delta <= 0 || delta > 250) return;
      sampledFrames++;
      if (delta > 21) slowFrames++;
      if (sampledFrames >= 24) {
        if (slowFrames > 14 && autoTier > 0) { autoTier = (autoTier - 1) as IgnitionTier; tier = autoTier; applyTier(); }
        sampledFrames = 0; slowFrames = 0;
      }
    };

    function render(time: number, exitProgress: number, pointer: { x: number; y: number }) {
      if (disposed || !renderer) return;
      adapt(time);
      const t = Math.max(0, time), exit = clamp(exitProgress);
      const c = smooth(0.45, IGNITION.detonate, t), k = Math.pow(c, 2.4), e = Math.max(0, t - IGNITION.detonate), blasting = t >= IGNITION.detonate;
      uniforms.uTime.value = t; uniforms.uExit.value = exit;
      const flash = blasting ? Math.exp(-e * 7) : 0;
      uniforms.uFlash.value = flash;
      const px = compact ? 0 : Math.max(-1, Math.min(1, pointer.x)), py = compact ? 0 : Math.max(-1, Math.min(1, pointer.y));
      uniforms.uPointer.value.set(px, py);

      // Shake: a charge rumble, then a damped detonation kick. Zero before the lock.
      const shake = (0.025 * k * k + (blasting ? 0.32 * Math.exp(-e * 5) : 0)) * (t < 2.8 ? 1 : 0);
      const shakeX = Math.sin(t * 91.3) * Math.cos(t * 37.1) * shake, shakeY = Math.cos(t * 77.7) * Math.sin(t * 23.9) * shake;
      identityCamera.position.set(shakeX * 0.4, shakeY * 0.4, 13);
      const recoil = blasting ? 3.2 * (1 - Math.exp(-e * 4)) * Math.exp(-e * 0.7) : 0;
      camera.position.set(Math.sin(t * 0.6) * 0.5 + px * 0.3 + shakeX, Math.sin(t * 0.43) * 0.25 + py * 0.18 + shakeY, 14 - c * 5 + recoil - Math.pow(exit, 1.6) * 40);
      camera.rotation.set(-0.015, Math.sin(t * 0.5) * 0.02, Math.sin(t * 0.7) * 0.015 + k * 0.04 * Math.sin(t * 9));

      const shockStrength = blasting ? Math.exp(-e * 1.5) : 0;
      shockRadius = blasting ? 1.25 * (1 - Math.exp(-e * 2.6)) : 0;
      const inhale = 1 - smooth(1.70, IGNITION.detonate, t) * 0.85;
      const lockGlitch = Math.sin(Math.PI * clamp((t - IGNITION.lock) / 0.14));
      compositeUniforms.uTime.value = t;
      compositeUniforms.uCharge.value = k;
      compositeUniforms.uCoreGlow.value = blasting ? 0 : (0.08 + k * 0.9) * inhale * smooth(0.05, 0.4, t);
      compositeUniforms.uFlash.value = flash;
      compositeUniforms.uShockRadius.value = shockRadius;
      compositeUniforms.uShockStrength.value = shockStrength;
      compositeUniforms.uGlitch.value = lockGlitch * 0.9 + (blasting ? Math.exp(-e * 14) * 0.7 : 0);
      compositeUniforms.uAberration.value = 0.0012 + k * 0.0025 + flash * 0.004;
      compositeUniforms.uBloom.value = 0.7 + flash * 0.6 + k * 0.25;
      compositeUniforms.uFade.value = 1 - smooth(0.45, 1, exit);

      renderer.info.reset();
      renderer.setRenderTarget(sceneTarget);
      renderer.clear();
      renderer.render(world, camera);
      renderer.render(identity, identityCamera);

      const levels = TIERS[tier].bloomLevels;
      if (levels > 0) {
        let source = sceneTarget;
        for (let i = 0; i < levels; i++) {
          downMaterial.uniforms.tInput.value = source.texture;
          downMaterial.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
          downMaterial.uniforms.uPrefilter.value = i === 0 ? 1 : 0;
          drawPass(downMaterial, mips[i]);
          source = mips[i];
        }
        for (let i = levels - 2; i >= 0; i--) {
          upMaterial.uniforms.tInput.value = mips[i + 1].texture;
          upMaterial.uniforms.uTexel.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height);
          drawPass(upMaterial, mips[i], false);
        }
        compositeUniforms.tBloom.value = mips[0].texture;
      } else compositeUniforms.tBloom.value = blackTarget.texture;
      compositeUniforms.tScene.value = sceneTarget.texture;
      drawPass(compositeMaterial, null);

      for (const label of labels) {
        const visible = smooth(label.at, label.at + 0.12, t) * (1 - smooth(3.5, IGNITION.reveal, t));
        label.element.style.opacity = visible.toFixed(3);
      }
      canvas.dataset.introPhase = exit > 0 ? "enter" : t >= IGNITION.reveal ? "lock" : t >= 2.2 ? "assembly" : blasting ? "detonation" : t >= 0.6 ? "charge" : "boot";
    }

    function updateBrand(next: NavigationBrand) {
      if (disposed || !next.samples.length) return;
      brand = next;
      geometryInfo = analyseBrand(next);
      assignTargets();
      updateGain();
      (particleGeometry.getAttribute("aTarget") as BufferAttribute).needsUpdate = true;
      streakAims.copyArray(pair(aims, 3));
      streakAims.needsUpdate = true;
      buildBlueprint();
      buildLabels();
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      labels.forEach(({ element }) => element.remove());
      blueprint?.geometry.dispose();
      geometries.forEach((value) => value.dispose());
      materials.forEach((value) => value.dispose());
      targets.forEach((value) => value.dispose());
      renderer?.dispose();
      world.clear(); identity.clear();
      delete canvas.dataset.introPhase;
    }
    const stats = (): IgnitionStats => ({
      particles: particleGeometry.drawRange.count === Infinity ? capacity : Math.min(capacity, particleGeometry.drawRange.count),
      capacity, drawCalls: renderer?.info.render.calls ?? 0, tier,
      samples: geometryInfo.samples.length, segments: geometryInfo.contour.length, shockRadius,
    });
    const setTier = (next: IgnitionTier | "auto") => {
      forcedTier = next === "auto" ? null : next;
      tier = forcedTier ?? autoTier;
      applyTier();
    };

    applyTier();
    resize();
    renderer.compile(world, camera);
    renderer.compile(identity, identityCamera);
    render(0, 0, { x: 0, y: 0 });
    return { render, resize, updateBrand, dispose, stats, setTier };
  } catch (error) {
    geometries.forEach((value) => value.dispose());
    materials.forEach((value) => value.dispose());
    targets.forEach((value) => value.dispose());
    renderer?.dispose();
    throw error;
  }
}
