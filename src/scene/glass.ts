/** Neon: how a glass tube is bent along a letter, how it fills with light, and what that light does to the board behind it. */
import {
  CurvePath,
  DataTexture,
  DataUtils,
  FrontSide,
  HalfFloatType,
  LinearFilter,
  LineCurve3,
  QuadraticBezierCurve3,
  RGBAFormat,
  ShaderMaterial,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Color,
} from 'three';
import { beam, LAMP, light } from './light';
import { DROPS } from './shouts';

export type Dot = readonly [number, number];

/** A closed outline, moved inwards by `d`. */
export function inset(pts: readonly Dot[], d: number): Dot[] {
  const own = pts.filter(([x, y], i) => Math.hypot(x - pts[(i + 1) % pts.length]![0], y - pts[(i + 1) % pts.length]![1]) > 1e-5);
  const area = own.reduce((sum, [x, y], i) => sum + x * own[(i + 1) % own.length]![1] - own[(i + 1) % own.length]![0] * y, 0);
  const side = Math.sign(area) * d;
  return own.map(([x, y], i) => {
    const [a, b] = [own.at(i - 1)!, own[(i + 1) % own.length]!];
    const [u, v] = [Math.hypot(x - a[0], y - a[1]), Math.hypot(b[0] - x, b[1] - y)];
    const [nx, ny, mx, my] = [-(y - a[1]) / u, (x - a[0]) / u, -(b[1] - y) / v, (b[0] - x) / v];
    const k = side / (1 + nx * mx + ny * my);
    return [x + (nx + mx) * k, y + (ny + my) * k] as const;
  });
}

/** A line through these points. Glass has no corners, so every one is rounded. */
export function bend(pts: readonly Vector3[], round = 0.055): CurvePath<Vector3> {
  const path = new CurvePath<Vector3>();
  let from = pts[0]!;
  for (let i = 1; i < pts.length; i++) {
    const to = pts[i]!;
    const next = pts[i + 1];
    if (!next) path.add(new LineCurve3(from, to));
    else {
      const r = Math.min(round, to.distanceTo(pts[i - 1]!) * 0.49, to.distanceTo(next) * 0.49);
      const [a, b] = [to.clone().add(pts[i - 1]!.clone().sub(to).setLength(r)), to.clone().add(next.clone().sub(to).setLength(r))];
      if (a.distanceTo(from) > 1e-4) path.add(new LineCurve3(from, a));
      path.add(new QuadraticBezierCurve3(a, to, b));
      from = b;
    }
  }
  return path;
}

/** Once round an outline. It comes out of the board and goes back into it at `at`, a share of the way round. */
export function ring(pts: readonly Dot[], at: number, gap = 0.075, round = 0.055, sink = 0.1): CurvePath<Vector3> {
  const sides = pts.map(([x, y], i) => Math.hypot(pts[(i + 1) % pts.length]![0] - x, pts[(i + 1) % pts.length]![1] - y));
  const whole = sides.reduce((a, b) => a + b, 0);
  const spot = (s: number): { side: number; p: Vector3 } => {
    let rest = ((s % whole) + whole) % whole;
    let side = 0;
    while (side < sides.length - 1 && rest > sides[side]!) rest -= sides[side++]!;
    const [a, b] = [pts[side]!, pts[(side + 1) % pts.length]!];
    const k = rest / sides[side]!;
    return { side, p: new Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0) };
  };
  const [first, last] = [spot(at * whole + gap / 2), spot(at * whole - gap / 2)];
  const deep = (p: Vector3): Vector3 => p.clone().setZ(-sink);
  const between: Vector3[] = [];
  for (let i = 1; i <= pts.length; i++) {
    const [x, y] = pts[(first.side + i) % pts.length]!;
    between.push(new Vector3(x, y, 0));
    if ((first.side + i) % pts.length === last.side) break;
  }
  return bend([deep(first.p), first.p, ...between, last.p, deep(last.p)], round);
}

export const tubeOf = (path: CurvePath<Vector3>, r: number, steps = 220): BufferGeometry => new TubeGeometry(path, steps, r, 10, false);

/**
 * The light these tubes throw around them, as a picture `size` wide. Its four channels hold the light of the four parts
 * that fill one after the other, from the ends to the middle, so the board lights up together with the glass.
 */
export function shine(paths: readonly CurvePath<Vector3>[], size: number, n = 48): DataTexture {
  const spots = paths.flatMap((path) => {
    const count = Math.max(8, Math.round(path.getLength() / 0.06));
    return Array.from({ length: count }, (_, i) => {
      const u = (i + 0.5) / count;
      const p = path.getPoint(u);
      return { x: p.x, y: p.y, part: Math.min(3, Math.floor((1 - Math.abs(u * 2 - 1)) * 4)), ds: path.getLength() / count };
    });
  });
  const data = new Uint16Array(n * n * 4);
  const sum = [0, 0, 0, 0];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [x, y] = [(i / (n - 1) - 0.5) * size, (j / (n - 1) - 0.5) * size];
      sum.fill(0);
      for (const s of spots) {
        const d = (x - s.x) ** 2 + (y - s.y) ** 2;
        // Close to the glass it is bright, and a faint shimmer reaches far.
        sum[s.part]! += s.ds * (0.0042 / (d + 0.004) ** 1.25 + 0.013 / (d + 0.07));
      }
      const rim = Math.max(0, 1 - (2 * x) ** 2 / size ** 2) * Math.max(0, 1 - (2 * y) ** 2 / size ** 2);
      for (let c = 0; c < 4; c++) data[(j * n + i) * 4 + c] = DataUtils.toHalfFloat(sum[c]! * rim * rim);
    }
  const map = new DataTexture(data, n, n, RGBAFormat, HalfFloatType);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** The steel round the card with the mark: how wide, how high, how round. */
export const TAG = { w: 1.46, h: 1.92, r: 0.37 };
/** An outline as a shape. */
export const outline = (pts: readonly Dot[]): Shape => new Shape(pts.map(([x, y]) => new Vector2(x, y)));

/** Where everything on the neon sign goes: the steel, the dark board on it, the bulbs between their edges, and what it hangs on. */
export function marquee(): { rim: Dot[]; board: Dot[]; tag: Dot[]; bulbs: Dot[]; grips: { x: number; y: number; w: number; h: number }[]; size: number } {
  const size = 0.074;
  /** Room for the letters. Its left end leans with the A. */
  const word: Dot[] = [[-2.72, -0.5], [2.24, -0.5], [2.24, 0.5], [-2.4, 0.5]];
  const [near, far] = [0.21, 0.43];
  // All three lines turn about the same points, so the steel is as wide in its corners as along its edges.
  const line = (d: number): Dot[] => {
    const turn = inset(word, -near + 0.1);
    return turn.flatMap(([x, y], i) => {
      const [a, b] = [turn.at(i - 1)!, turn[(i + 1) % turn.length]!];
      const from = Math.atan2(y - a[1], x - a[0]) - Math.PI / 2;
      const by = Math.atan2(b[1] - y, b[0] - x) - Math.PI / 2 - from;
      const sweep = by < 0 ? by + Math.PI * 2 : by;
      return Array.from({ length: 13 }, (_, k): Dot => [x + Math.cos(from + (sweep * k) / 12) * (d - near + 0.1), y + Math.sin(from + (sweep * k) / 12) * (d - near + 0.1)]);
    });
  };
  const { x, y, rz } = DROPS[2];
  const [c, s] = [Math.cos(rz), Math.sin(rz)];
  const tag = plateDots(TAG.w, TAG.h, TAG.r).map(([px, py]): Dot => [x + px * c - py * s, y + px * s + py * c]);

  // The bulbs run from the card along the top, round the far end, and back along the bottom to the card.
  const middle = line((near + far) / 2);
  const height = middle[38]![1];
  /** As near to the card as the bulbs are to each other. */
  const end = (py: number): Dot => {
    let px = 0.5;
    while (distance([px, py], tag) > size + 0.1) px += 0.004;
    return [px, py];
  };
  const way = [end(height), ...middle.slice(39), ...middle.slice(0, 13), end(-height)];
  const steps = way.slice(1).map((p, i) => Math.hypot(p[0] - way[i]![0], p[1] - way[i]![1]));
  const whole = steps.reduce((a, b) => a + b, 0);
  const count = Math.round(whole / 0.25);
  const bulbs = Array.from({ length: count + 1 }, (_, k): Dot => {
    let rest = (whole * k) / count;
    let i = 0;
    while (i < steps.length - 1 && rest > steps[i]!) rest -= steps[i++]!;
    const [a, b] = [way[i]!, way[i + 1]!];
    const u = rest / steps[i]!;
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  });
  /** The cables hold the upper edge, each of them above the gap between two bulbs. */
  const top = bulbs.filter(([, py]) => py > height - 0.001);
  const grips = [-1.62, 1.26].map((want) => {
    const i = top.findIndex(([px]) => px < want);
    return { x: (top[i]![0] + top[i - 1]![0]) / 2, y: 0.5 + far + 0.075, w: 0.2, h: 0.17 };
  });
  return { rim: line(far), board: line(near), tag, bulbs, grips, size };
}
/** From a point to the nearest place on a closed outline. */
const distance = ([x, y]: Dot, line: readonly Dot[]): number =>
  Math.min(
    ...line.map(([ax, ay], i) => {
      const [bx, by] = line[(i + 1) % line.length]!;
      const [dx, dy] = [bx - ax, by - ay];
      const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - ax - dx * k, y - ay - dy * k);
    }),
  );
/** The outline of an upright card with round corners. */
function plateDots(w: number, h: number, r: number): Dot[] {
  return [[1, -1], [1, 1], [-1, 1], [-1, -1]].flatMap(([sx, sy], i) =>
    Array.from({ length: 9 }, (_, k): Dot => {
      const a = ((i - 1 + k / 8) * Math.PI) / 2;
      return [sx! * (w / 2 - r) + Math.cos(a) * r, sy! * (h / 2 - r) + Math.sin(a) * r];
    }),
  );
}

const VERT = /* glsl */ `varying vec3 vN, vAt; varying vec2 vUv;
void main() { vUv = uv; vec4 at = modelViewMatrix * vec4(position, 1.0); vAt = at.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * at; }`;
/** Gas in a glass tube. Out: smoked glass with a highlight. On: the colour with a pale heart, brighter than white on film. */
const TUBE = /* glsl */ `varying vec3 vN, vAt; varying vec2 vUv; uniform vec3 uTint; uniform float uDrawn, uPower, uHdr, uGlowK, uFilm;
void main() {
  float f = max(dot(normalize(vN), normalize(-vAt)), 0.0);
  float way = 1.0 - abs(vUv.x * 2.0 - 1.0), lead = uDrawn * 1.06 - way;
  float on = smoothstep(0.0, 0.05, lead) * uPower;
  // Where the gas has just caught it burns white.
  float head = exp(-abs(lead - 0.05) * 26.0) * step(uDrawn, 0.999);
  vec3 glass = mix(vec3(0.24, 0.2, 0.24), uTint * 0.1 + 0.02, f) + pow(max(dot(normalize(vN), normalize(vec3(-0.3, 0.8, 0.6))), 0.0), 24.0) * 0.55;
  vec3 gas = mix(uTint, mix(uTint, vec3(1.0, 0.98, 0.94), 0.34 + 0.66 * head), smoothstep(0.62, 1.0, f)) * mix(1.0, uHdr, uGlowK * uFilm * 0.16) * (1.0 + head * 0.5);
  gl_FragColor = vec4(mix(glass, gas, min(on, 1.0)) * max(on, 1.0), min(on, 1.0));
  #include <colorspace_fragment>
}`;
const GLOW = /* glsl */ `varying vec3 vN, vAt; varying vec2 vUv; uniform sampler2D uMap; uniform vec3 uTint; uniform float uDrawn, uPower, uHdr, uGlowK, uCalm, uFull; ${LAMP}
void main() {
  float a = dot(texture2D(uMap, vUv), clamp(uDrawn * 4.0 - vec4(0.0, 1.0, 2.0, 3.0), 0.0, 1.0)) * uPower * uFull;
  gl_FragColor = lamp(uTint, a / (1.0 + a * 0.55));
  #include <colorspace_fragment>
}`;

/** Warm bulbs along the rim. `aWay` runs from 0 to 1 towards the mark, and so does the light. */
const BULB_VERT = /* glsl */ `attribute vec2 aWay; varying vec3 vN, vAt; varying float vOn; uniform float uLead, uPower, uRun, uSteady;
void main() {
  float wave = 0.5 + 0.5 * cos((aWay.y / 5.0 - uRun) * 6.28318);
  vOn = smoothstep(0.0, 0.08, uLead - aWay.x) * uPower * mix(0.1 + 0.95 * wave * wave, 0.8, uSteady);
  vec4 at = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vAt = at.xyz; vN = normalMatrix * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * at;
}`;
const BULB = /* glsl */ `varying vec3 vN, vAt; varying float vOn; uniform float uHdr, uGlowK, uFilm;
void main() {
  float f = max(dot(normalize(vN), normalize(-vAt)), 0.0);
  vec3 out_ = mix(vec3(0.05, 0.02, 0.01), vec3(0.2, 0.09, 0.035), f) + pow(max(dot(normalize(vN), normalize(vec3(-0.3, 0.8, 0.6))), 0.0), 20.0) * 0.4;
  vec3 lit = mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.78, 0.34), smoothstep(0.35, 0.95, f)) * mix(1.0, uHdr, uGlowK * uFilm * 0.4);
  float on = min(vOn, 1.0);
  gl_FragColor = vec4(mix(out_, lit, on), on * 0.8);
  #include <colorspace_fragment>
}`;
export const bulbPaint = (own: Record<'uLead' | 'uPower' | 'uRun' | 'uSteady', { value: number }>): ShaderMaterial => new ShaderMaterial({ vertexShader: BULB_VERT, fragmentShader: BULB, uniforms: { ...light, ...own } });

export interface Gas {
  uTint: { value: Color };
  /** How much of the tube is full, and how brightly it burns. */
  uDrawn: { value: number };
  uPower: { value: number };
}
export const gasOf = (tint: Color): Gas => ({ uTint: { value: tint }, uDrawn: { value: 0 }, uPower: { value: 0 } });
export const tubePaint = (gas: Gas): ShaderMaterial => new ShaderMaterial({ vertexShader: VERT, fragmentShader: TUBE, uniforms: { ...light, ...gas } });
export const glowPaint = (gas: Gas, map: DataTexture, full = 1): ShaderMaterial =>
  new ShaderMaterial({ ...beam, side: FrontSide, vertexShader: VERT, fragmentShader: GLOW, uniforms: { ...light, ...gas, uMap: { value: map }, uFull: { value: full } } });
