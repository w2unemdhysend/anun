import { BackSide, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, MeshBasicMaterial, ShaderMaterial, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRID } from './brush';
import type { Built, Yard } from './diorama';
import type { Kit } from './furniture';
import { PATCHES, wetPaper } from './inkwash';
import { many } from './lamps';
import { light } from './light';
import { Blocks } from './voxels';
import { place } from './yard';

/**
 * What grows around the paper table: a lone pine on its rock, bamboo, and stones with a few long leaves. Everything is as if
 * done with a brush: leaves are single strokes, bodies are pale washes with a dark edge. In the pixel world the same three
 * are built from blocks, in seven greys that run from cool to warm.
 */

export type Growth = 'pine' | 'bamboo' | 'stones';
/** Far corners get what is tall, the sides what is low. */
export const GROWS: readonly Growth[] = ['pine', 'bamboo', 'bamboo', 'pine', 'stones', 'stones', 'stones', 'stones'];

type Spot3 = readonly [x: number, y: number, z: number];

/** The same row of chance every time. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a % 9973) / 9973;
  };
}

/** Which way a brush faces: towards the player, who looks down on all of it. */
const EYE = new Vector3(0, 0.55, 0.83);

/** Collects strokes and bodies of one plant. `ink`: 0 is bare paper, 1 black. `far` is how much mist lies before it. */
class Strokes {
  private readonly all: BufferGeometry[] = [];

  private add(g: BufferGeometry, ink: number, far: number, flat: number, bend: (y: number) => number): void {
    const part = g.index ? g.toNonIndexed() : g;
    if (part !== g) g.dispose();
    const at = part.getAttribute('position');
    const own: number[] = [];
    for (let i = 0; i < at.count; i++) own.push(ink, far, flat, bend(at.getY(i)));
    part.setAttribute('aInk', new Float32BufferAttribute(own, 4));
    part.deleteAttribute('uv');
    this.all.push(part);
  }

  /** One press of the brush from a to b: thin, wide, thin. It sags in the middle by `sag`. */
  leaf([ax, ay, az]: Spot3, [bx, by, bz]: Spot3, wide: number, ink: number, far = 0, sag = 0, bend = 1): void {
    const [a, b] = [new Vector3(ax, ay, az), new Vector3(bx, by, bz)];
    const side = new Vector3().subVectors(b, a).cross(EYE).normalize();
    const pos: number[] = [];
    const n = 5;
    const at = (k: number, s: number): Vector3 => {
      const t = k / n;
      const w = wide * Math.sin(Math.PI * t ** 0.6) * s;
      return new Vector3().lerpVectors(a, b, t).add(new Vector3(0, sag * 4 * t * (1 - t), 0)).addScaledVector(side, w);
    };
    for (let k = 0; k < n; k++) for (const [i, s] of [[k, -1], [k, 1], [k + 1, 1], [k, -1], [k + 1, 1], [k + 1, -1]] as const) pos.push(...at(i, s).toArray());
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => EYE.toArray()).flat(), 3));
    this.add(g, ink, far, 1, () => bend);
  }

  /** A stalk or a branch through these points, from one width to another. */
  limb(path: readonly Spot3[], from: number, to: number, ink: number, far = 0, bend: (y: number) => number = () => 0): void {
    const n = path.length > 3 ? path.length * 3 : 3;
    const sides = 6;
    const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)));
    const g = new TubeGeometry(curve, n, 1, sides);
    const at = g.getAttribute('position');
    for (let i = 0; i <= n; i++) {
      const mid = curve.getPointAt(i / n);
      const r = from + ((to - from) * i) / n;
      for (let k = 0; k <= sides; k++) {
        const j = i * (sides + 1) + k;
        at.setXYZ(j, mid.x + (at.getX(j) - mid.x) * r, mid.y + (at.getY(j) - mid.y) * r, mid.z + (at.getZ(j) - mid.z) * r);
      }
    }
    this.add(g, ink, far, 0, bend);
  }

  drum(x: number, y: number, z: number, r: number, high: number, tilt: number, ink: number, far: number, bend: number): void {
    this.add(new CylinderGeometry(r, r, high, 7).rotateZ(tilt).translate(x, y, z), ink, far, 0, () => bend);
  }

  /** A lump: rock, pebble or the wash behind a bough. */
  lump([x, y, z]: Spot3, [w, h, d]: Spot3, rough: number, ink: number, far = 0, nr = 1): void {
    const g = new IcosahedronGeometry(1, 3);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [u, v, t] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = 1 + rough * (Math.sin(u * 3.1 + nr) * Math.cos(t * 2.7 + nr * 2) + 0.5 * Math.sin(v * 5.3 + u * 4.1 + nr * 3) + 0.3 * Math.sin(t * 9.1 + v * 7.3));
      p.setXYZ(i, x + u * w * k, y + v * h * k, z + t * d * k);
    }
    g.computeVertexNormals();
    this.add(g, ink, far, 0, () => 0);
  }

  build(): BufferGeometry {
    const g = mergeGeometries(this.all)!;
    for (const a of this.all) a.dispose();
    return g;
  }
}

/** Where stalks stand: place, height, width, lean, and how far back in the mist. The same numbers serve both worlds. */
const STALKS = [
  [-0.5, -0.34, 3.6, 0.042, -0.22, 0.6],
  [0.52, -0.4, 3.95, 0.046, 0.12, 0.55],
  [-0.16, 0.05, 4.25, 0.062, 0.16, 0],
  [0.24, 0.14, 3.5, 0.056, 0.42, 0.1],
  [-0.42, 0.22, 2.7, 0.05, -0.36, 0.05],
] as const;
const KNOT = 0.46;

export function bamboo(): BufferGeometry {
  const s = new Strokes();
  const rnd = seeded(5);
  s.lump([0, 0, -0.08], [0.8, 0.2, 0.56], 0.1, 0.22, 0, 6);
  for (const [x, z, high, r, lean, far] of STALKS) {
    const at = (y: number): Spot3 => [x + lean * (y / high) ** 2, y, z];
    const bend = (y: number): number => (y / high) ** 2 * 0.6;
    for (let y = 0.02, k = 0; y < high - 0.1; y += KNOT, k++) {
      const top = Math.min(y + KNOT - 0.035, high);
      const thin = r * (1 - (0.45 * y) / high);
      s.limb([at(y), at((y + top) / 2), at(top)], thin, thin * 0.96, 0.12 + 0.1 * (k % 2), far, bend);
      const [u, v, t] = at(top + 0.017);
      if (top < high) s.drum(u, v, t, thin * 1.22, 0.03, 0, 0.85, far, bend(v));
      // Twigs at the upper knots, on one side and the other, each with a hand of leaves that hang.
      if (y < high * 0.36) continue;
      const d = (k % 2 ? 1 : -1) * (far ? 0.8 : 1);
      const tip: Spot3 = [u + d * (0.2 + rnd() * 0.12), v + 0.13, t + 0.06];
      s.limb([[u, v, t], tip], 0.013, 0.007, 0.8, far, bend);
      for (const [a, l] of [[-0.2, 0.52], [-0.75, 0.6], [-1.25, 0.48], [0.32, 0.38]] as const) {
        const [turn, size] = [a + (rnd() - 0.5) * 0.3, l * (0.85 + rnd() * 0.35)];
        s.leaf(tip, [tip[0] + d * Math.cos(turn) * size, tip[1] + Math.sin(turn) * size, tip[2] + 0.05], 0.05, far ? 0.62 : 0.94, far, 0.03, bend(v) + 0.4);
      }
    }
  }
  return s.build();
}

/** The pine: the way of its trunk, and where its boughs carry needles (place, half width). */
const TRUNK: readonly Spot3[] = [[0.05, 0.7, 0], [0.24, 1.15, 0.03], [0.1, 1.7, 0.05], [-0.26, 2.2, 0], [-0.18, 2.75, -0.04], [0.16, 3.2, 0], [0.24, 3.6, 0]];
const BOUGHS: readonly (readonly [from: Spot3, to: Spot3, r: number])[] = [
  [[0.16, 1.5, 0.05], [0.86, 1.86, 0.12], 0.42],
  [[-0.16, 2.08, 0.02], [-0.98, 2.26, 0.08], 0.44],
  [[-0.22, 2.6, -0.03], [-0.72, 3.02, -0.05], 0.36],
  [[0, 2.98, 0], [0.8, 2.96, 0.06], 0.46],
  [[0.24, 3.6, 0], [0.24, 3.72, 0], 0.5],
];

export function pine(): BufferGeometry {
  const s = new Strokes();
  const rnd = seeded(9);
  s.lump([0, 0.34, 0], [0.82, 0.56, 0.6], 0.13, 0.2, 0, 1);
  s.lump([0.66, 0.16, 0.24], [0.4, 0.26, 0.32], 0.12, 0.28, 0, 4);
  s.limb(TRUNK, 0.17, 0.06, 0.42, 0, (y) => (y / 4) ** 2 * 0.3);
  for (const [from, to, r] of BOUGHS) {
    s.limb([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 0.05, to[2]], to], 0.05, 0.022, 0.6);
    const [x, y, z] = to;
    s.lump([x, y + r * 0.16, z - 0.08], [r * 1.05, r * 0.42, r * 0.5], 0.12, 0.26, 0, r * 9);
    // Needles stand in fans, a few to every bough, and keep a flat edge below.
    for (const [u, v, size, ink] of [[-0.55, 0.1, 0.62, 0.62], [0.55, 0.12, 0.6, 0.62], [-0.22, 0.26, 0.7, 0.92], [0.26, 0.3, 0.66, 0.96], [0, 0.02, 0.8, 0.9]] as const) {
      const n = 17;
      for (let i = 0; i < n; i++) {
        const a = -0.12 + ((Math.PI + 0.24) * i) / (n - 1) + (rnd() - 0.5) * 0.1;
        const l = r * size * (0.8 + rnd() * 0.3);
        const from1: Spot3 = [x + u * r, y + v * r, z + 0.1];
        s.leaf(from1, [from1[0] + Math.cos(a) * l, from1[1] + Math.sin(a) * l * 0.72, from1[2]], 0.015, ink, 0, 0, 0.35);
      }
    }
  }
  return s.build();
}

/** Stones, and the long leaves behind them: end of each, and how high it arches. */
const PEBBLES: readonly (readonly [at: Spot3, size: Spot3, ink: number])[] = [
  [[-0.12, 0.3, 0], [0.62, 0.42, 0.5], 0.24],
  [[0.52, 0.17, 0.26], [0.36, 0.22, 0.32], 0.1],
  [[-0.1, 0.84, -0.02], [0.36, 0.2, 0.3], 0.14],
];
const BLADES: readonly (readonly [x: number, y: number, arch: number])[] = [[-1.3, 0.72, 0.62], [-0.86, 1.42, 0.36], [-0.3, 1.9, 0.1], [0.5, 1.7, 0.2], [1.05, 1.02, 0.5], [1.3, 0.42, 0.62]];

export function stones(): BufferGeometry {
  const s = new Strokes();
  PEBBLES.forEach(([at, size, ink], i) => s.lump(at, size, 0.08, ink, 0, i * 3 + 2));
  BLADES.forEach(([x, y, arch], i) => s.leaf([0.12 + i * 0.03, 0.1, -0.34], [0.12 + x, y, -0.3 + (i % 2) * 0.1], 0.034, i % 3 === 1 ? 0.5 : 0.92, i % 3 === 1 ? 0.3 : 0, arch, 1));
  return s.build();
}

const DRAW: Record<Growth, () => BufferGeometry> = { pine, bamboo, stones };

/** Paper and ink again, this time on bodies: pale where the light falls, one soft wash in the shade, a dark line around. */
function washed(kit: Kit, clock: { value: number }, drop: number): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uDye: kit.uniforms.bMid as { value: Color }, uT: clock, ...light },
    vertexShader: `attribute vec4 aInk; varying vec4 vInk; varying vec3 vN, vV, vAt; uniform float uT, uCalm;
      void main() { vInk = aInk; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vAt = vec3(position.x + instanceMatrix[3].x, w.y, position.z);
        // A breath of wind, never more.
        w.x += sin(uT * 0.7 + instanceMatrix[3].x + position.y * 0.6 + position.x * 1.7) * 0.022 * aInk.w * (1.0 - 0.6 * uCalm);
        vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec4 vInk; varying vec3 vN, vV, vAt; uniform vec3 uDye; uniform float uCalm, uGlowK;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 n = normalize(vN), v = normalize(vV); float face = abs(dot(n, v)), grain = n1(vAt.xy * vec2(7.0, 5.0)) * 0.6 + n1(vAt.xy * vec2(23.0, 13.0) + vAt.z * 9.0) * 0.4;
        float body = 1.0 - vInk.z;
        float line1 = smoothstep(0.5, 0.2, face + (grain - 0.5) * 0.3) * body, shade = smoothstep(0.35, -0.35, dot(n, vec3(-0.5, 0.72, 0.42)) + (grain - 0.5) * 0.7) * body;
        float ink = clamp(vInk.x + (grain - 0.5) * 0.3 * body + shade * 0.5 + line1 * 0.8, 0.0, 1.0) * (1.0 - 0.4 * vInk.y);
        vec3 c = vec3(0.38, 0.355, 0.305) * exp(-ink * 3.6);
        // A little of the colour in play comes off the paper below, and the foot of everything stands in mist.
        float low = clamp(1.0 - (vAt.y + ${drop.toFixed(2)}) / 1.5, 0.0, 1.0);
        c = mix(c, vec3(0.3, 0.28, 0.245), 0.34 * low * low); c *= mix(vec3(1.0), 0.35 + uDye, (0.08 + 0.2 * low) * (0.4 + 0.6 * uGlowK));
        gl_FragColor = vec4(c * (1.0 - 0.18 * uCalm), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/* ------------------------------------------------------------ out of blocks */

const SIDE = 1 / GRID;
/** Seven greys of one stick of ink, dark ones cool, light ones warm. */
const GREYS = ['#15141c', '#282832', '#42434e', '#64666f', '#8e8e8d', '#b9b4a6', '#e2d9c5'] as const;
const px = (v: number): number => Math.round(v * GRID);

class Clay extends Blocks {
  /** A straight run of blocks, wide in the middle where `wide` says so. */
  run([ax, ay, az]: Spot3, [bx, by, bz]: Spot3, hue: string, wide = 0, arch = 0): void {
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), Math.abs(bz - az), 1);
    let last: Spot3 | null = null;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const [x, y, z] = [Math.round(ax + (bx - ax) * t), Math.round(ay + (by - ay) * t + arch * 4 * t * (1 - t)), Math.round(az + (bz - az) * t)];
      const w = Math.round(wide * Math.sin(Math.PI * t ** 0.6));
      for (let i = 0; i <= w; i++) this.set(x, y - i, z, hue);
      // Two steps in one go would leave blocks that only touch at a corner.
      if (last) this.set(x, last[1], last[2], hue), this.set(x, y, last[2], hue);
      last = [x, y, z];
    }
  }
  /** A long leaf: it shoots up, leans out and bows at its tip. */
  bow([x0, y0, z]: Spot3, out: number, high: number, hue: string): void {
    const n = high * 2;
    let last: readonly [number, number] | null = null;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const [x, y] = [Math.round(x0 + out * t ** 1.7), Math.round(y0 + high * Math.sin(t * 2.05))];
      if (last && last[0] !== x && last[1] !== y) this.set(last[0], y, z, hue);
      this.set(x, y, z, hue);
      if (t < 0.55) this.set(x + 1, y, z, hue);
      last = [x, y];
    }
  }
  /** A lump with its light side up and to the left. `ragged` eats at its lower edge. */
  mound([x, y, z]: Spot3, [w, h, d]: Spot3, tones: readonly [string, string, string, string], ragged = 0): void {
    for (let u = -w; u <= w; u++) for (let v = -h; v <= h; v++) for (let t = -d; t <= d; t++) {
      const far = (u / w) ** 2 + (v / h) ** 2 + (t / d) ** 2;
      if (far > 1 || (ragged && v < -h * 0.3 && (u * 7 + t * 3 + 99) % 5 < ragged)) continue;
      const up = v / h - (u / w) * 0.4 + Math.sin(u * 0.45 + t * 0.3) * 0.12;
      this.set(x + u, y + v, z + t, tones[up > 0.68 ? 0 : up > 0.16 ? 1 : up > -0.4 ? 2 : 3]);
    }
  }
}

export function blocksOf(kind: Growth): Blocks {
  const b = new Clay();
  const [g0, g1, g2, g3, g4, g5, g6] = GREYS;
  if (kind === 'bamboo') {
    const rnd = seeded(5);
    // They come up through one low bank.
    b.mound([0, 0, -2], [19, 5, 14], [g4, g3, g2, g1]);
    for (const [x, z, high, , lean, far] of STALKS) {
      const tall = px(high);
      const at = (y: number): number => px(x + lean * (y / tall) ** 2);
      const [lit, mid, dark, leaf] = far ? [g4, g3, g2, g2] : [g6, g4, g2, g0];
      for (let y = 0; y <= tall; y++) {
        const knot = y % 11 === 10;
        for (const [u, t, hue] of [[-1, 0, lit], [0, 0, mid], [1, 0, dark], [0, 1, mid], [-1, 1, lit], [1, 1, dark]] as const) b.set(at(y) + u, y, px(z) + t, knot ? (far ? g1 : g0) : hue);
        if (!knot || y < tall * 0.36) continue;
        const d = Math.floor(y / 11) % 2 ? 1 : -1;
        const tip: Spot3 = [at(y) + d * (5 + Math.round(rnd() * 3)), y + 3, px(z) + 2];
        b.run([at(y), y, px(z) + 1], tip, far ? g1 : g0);
        for (const [a, l] of [[-0.2, 11], [-0.8, 12], [-1.3, 9], [0.35, 8]] as const) b.run(tip, [tip[0] + d * Math.round(Math.cos(a) * l), tip[1] + Math.round(Math.sin(a) * l), tip[2] + 1], leaf, 1);
      }
    }
  } else if (kind === 'pine') {
    b.mound([0, 7, 0], [20, 13, 14], [g5, g4, g3, g2]);
    b.mound([16, 4, 6], [10, 6, 8], [g5, g4, g3, g2]);
    for (let i = 1; i < TRUNK.length; i++) {
      const [from, to] = [TRUNK[i - 1]!, TRUNK[i]!];
      const r = 4 - i * 0.45;
      const n = px(to[1] - from[1]);
      for (let k = 0; k <= n; k++) {
        const [cx, y, cz] = [0, 1, 2].map((a) => px(from[a]! + ((to[a]! - from[a]!) * k) / n)) as [number, number, number];
        b.disc(cx, y, cz, r, (u) => (u < -r * 0.3 ? g4 : u < r * 0.4 ? g2 : g1));
        if (y % 5 === 0) b.set(cx, y, cz + Math.round(r), g0);
      }
    }
    for (const [from, to, r] of BOUGHS) {
      const [p, q] = [from.map(px), to.map(px)] as unknown as [Spot3, Spot3];
      b.run(p, q, g1, 0);
      const w = px(r);
      b.mound([q[0], q[1] + 3, q[2]], [w, Math.round(w * 0.42), Math.round(w * 0.62)], [g3, g2, g1, g0], 3);
      b.mound([q[0] - Math.round(w * 0.3), q[1] + 3 + Math.round(w * 0.36), q[2] + 1], [Math.round(w * 0.55), Math.round(w * 0.3), Math.round(w * 0.42)], [g4, g3, g2, g1]);
    }
  } else {
    for (const [at, size, ink] of PEBBLES) b.mound(at.map(px) as unknown as Spot3, size.map(px) as unknown as Spot3, ink > 0.2 ? [g4, g3, g2, g1] : [g5, g4, g3, g2]);
    for (const [out, high, hue] of [[-38, 26, g1], [-22, 38, g3], [-9, 46, g1], [12, 44, g1], [26, 36, g3], [40, 24, g1]] as const) b.bow([3 + Math.sign(out), 2, -9 - Math.abs(out % 3)], out, high, hue);
  }
  b.keep(0, 2, 0);
  return b;
}

/** Block versions that were put together before: they never change. */
const cast = new Map<Growth, { body: BufferGeometry; line: BufferGeometry }>();
function castOf(kind: Growth): { body: BufferGeometry; line: BufferGeometry } {
  let made = cast.get(kind);
  if (!made) {
    const b = blocksOf(kind);
    made = { body: b.build(SIDE), line: b.around(GREYS[0]).build(SIDE, { shade: false }) };
    cast.set(kind, made);
  }
  return { body: made.body.clone(), line: made.line.clone() };
}

const plain = (): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { ...light },
    vertexShader: 'attribute vec3 aHue; varying vec3 vHue; void main() { vHue = aHue; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vHue; uniform float uCalm; void main() { gl_FragColor = vec4(vHue * (1.0 - 0.18 * uCalm), 1.0);
      #include <colorspace_fragment>
    }`,
  });

/* ------------------------------------------------------------ on the paper */

/** Few things, far apart: the paper between them belongs to the picture. */
export function brushwork({ board, oval, kit, clock, spots }: Yard): Built {
  const drop = board.floor?.drop ?? 2.6;
  const at = spots.slice(0, PATCHES).map((i) => {
    const p = place(oval, i, -drop);
    const kind = GROWS[i]!;
    // Low things step out from under the edge of the table.
    if (kind === 'stones') p.x += Math.sign(p.x) * 0.95;
    return { p, kind, turn: p.x > 0 ? -0.25 : 0.25, s: 1 };
  });
  wetPaper(at.map(({ p }) => p));
  const kinds = [...new Set(at.map(({ kind }) => kind))].map((k) => at.filter(({ kind }) => kind === k));
  const parts: Built['parts'] = [];
  if (kit.plan.scenery) {
    const [face, dark] = [plain(), new MeshBasicMaterial({ color: GREYS[0], side: BackSide, fog: false })];
    for (const same of kinds) {
      const { body, line } = castOf(same[0]!.kind);
      parts.push(many(body, face, same), many(line, dark, same));
    }
  } else {
    const m = washed(kit, clock, drop);
    for (const same of kinds) parts.push(many(DRAW[same[0]!.kind](), m, same));
  }
  return { parts, lamps: [] };
}
