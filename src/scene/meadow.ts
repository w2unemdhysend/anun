import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3, Vector4, type InstancedMesh } from 'three';
import type { Plan } from '../perf/tiers';
import type { Board } from './boards';
import type { Kit, Oval } from './furniture';
import { many } from './lamps';
import { light } from './light';
import { OUTLINE, rimOf } from './outline';

/**
 * Open ground: grass that is really there, blade by blade, and what stands in it. Wind runs over it in gusts, the wave that
 * repaints the table goes on through it, and it parts under the pointer. All of it is one draw call per kind, moved by the
 * graphics card alone.
 */

/** The light of a place out of doors, and the colours of what grows there. */
export interface Nature {
  sun: readonly [color: string, power: number];
  from: readonly [number, number, number];
  sky: readonly [color: string, power: number];
  leaf: string;
  /** Down at the roots, and what has dried. */
  deep: string;
  dry: string;
  /** What everything fades into far away. */
  far: string;
  /** How much of the sun the crowns around the clearing keep off. */
  shade: number;
  wind: number;
  /** Size of a blade: how high, how wide. */
  blade: readonly [number, number];
}

export const NATURE = {
  glade: { sun: ['#ffe8b0', 2.5], from: [-0.55, 0.72, -0.42], sky: ['#8cb8cc', 0.46], leaf: '#5c9826', deep: '#12280a', dry: '#b8a04c', far: '#56783c', shade: 0.92, wind: 0.62, blade: [0.8, 0.042] },
  camp: { sun: ['#8caaf0', 0.5], from: [0.5, 0.8, -0.3], sky: ['#3c5488', 0.3], leaf: '#5a8a3c', deep: '#122410', dry: '#9a8a50', far: '#101c30', shade: 0.55, wind: 0.42, blade: [0.72, 0.054] },
  carpet: { sun: ['#cfd6ff', 1.5], from: [-0.45, 0.62, -0.6], sky: ['#4c58a8', 0.5], leaf: '#5c6cb0', deep: '#141a44', dry: '#8c94d0', far: '#2c3670', shade: 0, wind: 0.8, blade: [0.5, 0.05] },
  raft: { sun: ['#ffb070', 2.2], from: [-0.3, 0.42, -0.86], sky: ['#9c86c8', 0.5], leaf: '#6c9040', deep: '#1c3420', dry: '#c89c54', far: '#c87a5c', shade: 0, wind: 0.5, blade: [2.3, 0.085] },
} as const satisfies Record<string, Nature>;

/** Blades for every grade of computer. A phone gets fewer, broader ones. */
const BLADES: Record<Plan['tier'], readonly [many: number, wide: number, steps: number]> = { lite: [0, 1, 1], low: [9000, 1.9, 2], balanced: [22000, 1.45, 3], high: [56000, 1.08, 4], ultra: [98000, 1, 5] };

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

/** What every thing out here is told: where the light comes from, and how the wind goes. Works in both kinds of shader. */
export const OPEN = /* glsl */ `
uniform float uT, uGlowK, uCalm, uDrop, uShade, uWind, uWide, uWave, uPower; uniform vec2 uExtent, uOrigin; uniform vec3 uTouch;
uniform vec3 uSunTo, uSunHue, uSkyHue, uFarHue, uFireHue; uniform vec4 uFire;
${NOISE}
${OUTLINE}
/* Sun that comes through the leaves far above: open over the clearing, in patches around it. */
float sunAt(vec2 p) {
  vec2 q = p * 0.42 + vec2(sin(uT * 0.21), cos(uT * 0.17)) * 0.12;
  float n = noise(q) * 0.5 + noise(q * 2.3 + 4.1) * 0.32 + noise(q * 5.3 + 9.7) * 0.18;
  float open = 1.0 - smoothstep(1.1, 1.9, rimOf(p / uExtent) + (noise(p * 0.5) - 0.5) * 0.5);
  return mix(1.0, smoothstep(0.38, 0.56, n + open * 0.24), uShade);
}
/* thin: how much light goes through it. */
vec3 lightAt(vec3 at, vec3 n, vec3 eye, float thin) {
  float d = max(dot(n, uSunTo), 0.0), through = thin * (0.4 + 0.6 * pow(max(dot(-eye, uSunTo) * 0.5 + 0.5, 0.0), 3.0));
  vec3 c = uSkyHue * (0.6 + 0.4 * n.y) + uSunHue * sunAt(at.xz) * (mix(d, 0.45 + 0.55 * d, thin * 0.6) + through * 0.5);
  if (uFire.w > 0.0) {
    vec3 l = uFire.xyz - at; float far = dot(l, l);
    float fl = 1.0 + (sin(uT * 9.0) * 0.5 + sin(uT * 14.3 + 1.7) * 0.3) * 0.16 * (1.0 - uCalm);
    c += uFireHue * uFire.w * fl * mix(max(dot(n, l * inversesqrt(far)), 0.0), 0.7, 0.35 + 0.4 * thin) / (0.7 + far * 0.24);
  }
  return c * (0.78 + 0.22 * uGlowK) * (1.0 - 0.2 * uCalm);
}
/* Far away the air itself is seen. */
vec3 airOver(vec3 c, vec3 at) {
  float d = distance(cameraPosition, at) / length(cameraPosition);
  return mix(c, uFarHue, smoothstep(1.2, 2.2, d) * 0.5);
}`;

/** How far a stalk leans, and which way: its own bend, the wind, the wave from the table and the pointer. */
export const LEAN = /* glsl */ `
vec2 leanAt(vec2 at, float seed, vec2 own) {
  vec2 wind = vec2(0.92, 0.39);
  float gust = noise(at * 0.24 - wind * uT * 0.85), still = 1.0 - 0.65 * uCalm;
  vec2 lean = own + wind * uWind * (0.08 + 0.95 * gust * gust) * still + vec2(sin(uT * 1.9 + seed * 40.0 + at.x * 1.7), cos(uT * 1.6 + seed * 31.0 + at.y * 1.9)) * 0.1 * uWind * still;
  float hit = exp(-abs(length(at - uOrigin) - uWave) * 1.1) * uPower * (1.0 - smoothstep(9.0, 18.0, uWave)) * (1.0 - uCalm);
  lean += normalize(at - uOrigin + 0.001) * hit * 1.2;
  vec2 off = at - uTouch.xy;
  lean += normalize(off + 0.001) * uTouch.z * exp(-dot(off, off) * 0.6) * 1.2;
  return lean;
}
/* A stalk bends like a bow and keeps its length. */
vec3 bow(vec2 lean, float t, out vec3 along) {
  float l = max(length(lean), 0.001), a = min(l, 1.3); vec2 d = lean / l; float b = a * t;
  along = vec3(d.x * sin(b), cos(b), d.y * sin(b));
  return vec3(d.x * (1.0 - cos(b)), sin(b), d.y * (1.0 - cos(b))) / a;
}`;

export const FOOT = 'gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n';

export type Shared = Record<string, { value: unknown }>;
const hue = ([color, power]: readonly [string, number]): Color => new Color(color).multiplyScalar(power);

/** The numbers behind `OPEN`, once for a whole place. `fire` is a flame that lights the ground around it. */
export function openAir(n: Nature, board: Board, kit: Kit, clock: { value: number }, fire: Vector3 | null = null): Shared {
  const { uExtent, uWave, uPower, uOrigin, uRes } = kit.uniforms as Record<string, { value: unknown }>;
  return {
    uT: clock,
    uDrop: { value: board.floor?.drop ?? 0 },
    uWide: { value: board.rail.wide },
    uShade: { value: n.shade },
    uWind: { value: n.wind },
    uSunTo: { value: new Vector3(...n.from).normalize() },
    uSunHue: { value: hue(n.sun) },
    uSkyHue: { value: hue(n.sky) },
    uFarHue: { value: new Color(n.far) },
    uFireHue: { value: new Color('#ff7a24') },
    uFire: { value: fire ? new Vector4(fire.x, fire.y, fire.z, 9) : new Vector4() },
    uExtent: uExtent!,
    uWave: uWave!,
    uPower: uPower!,
    uOrigin: uOrigin!,
    uRes: uRes!,
    ...light,
  };
}

/** One blade: `steps` pieces and a tip. x is the side, y how far up. */
export function blade(steps: number): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) ** 0.85;
    pos.push(-1, t, 0, 1, t, 0);
    const k = i * 2;
    if (i < steps - 1) idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
    else idx.push(k, k + 1, k + 2);
  }
  pos.push(0, 1, 0);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Many of one thing, told apart by four numbers: x, z, which way it is turned, and its own chance. */
export function strewn(shape: BufferGeometry, at: Float32Array, m: ShaderMaterial): Mesh {
  const g = new InstancedBufferGeometry();
  g.index = shape.index;
  for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a as BufferAttribute);
  g.setAttribute('iAt', new InstancedBufferAttribute(at, 4));
  g.instanceCount = at.length / 4;
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

/** Steady chance: a place looks the same whenever it is built again. */
export const dice = (seed: number) => (): number => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/**
 * Where grass stands: tufts all over the ground a player can see, none under the table. The part in the picture is narrow in
 * front and wide at the back.
 */
export function tufts(count: number, oval: Oval, wide: number, rnd = dice(77), bare: readonly (readonly [x: number, z: number, r: number])[] = []): Float32Array {
  const [back, front] = [-(oval.z * 1.25 + 8.2), oval.z * 1.1 + 2.6];
  const out = new Float32Array(Math.round(count) * 4);
  let [n, x, z, left, turn, lean] = [0, 0, 0, 0, 0, 0];
  for (let tries = 0; n < out.length && tries < count * 6; tries++) {
    if (left-- <= 0) {
      z = back + (front - back) * rnd() ** 0.92;
      x = (rnd() * 2 - 1) * (oval.x * 1.12 + 2.4 + (front - z) * 0.36);
      left = 5 + rnd() * 7;
      turn = rnd() * 6.283;
      lean = Math.sin(turn) * 0.8;
    }
    // Blades of one tuft lean away from its middle.
    const a = rnd() * 6.283;
    const far = 0.2 * Math.sqrt(rnd());
    const px = x + Math.cos(a) * far;
    const pz = z + Math.sin(a) * far;
    // No table reaches farther out than a square one: beyond its corners there is nothing to ask about.
    const u = px / (oval.x + wide);
    const v = pz / (oval.z + wide);
    if (u * u + v * v < 2.1 && rimOf(oval.form ?? 'oval', u, v) < 1.005) continue;
    if (bare.length && bare.some(([bx, bz, r]) => (px - bx) ** 2 + (pz - bz) ** 2 < (r * (0.85 + 0.3 * rnd())) ** 2)) continue;
    out[n++] = px;
    out[n++] = pz;
    out[n++] = a + lean;
    out[n++] = rnd();
  }
  return n < out.length ? out.slice(0, n) : out;
}

/** The last meadows, by all that they depend on. Somebody who goes to full screen and back sees the same two over and over. */
const fields = new Map<string, Float32Array>();
function sown(count: number, oval: Oval, wide: number, bare: Parameters<typeof tufts>[4]): Float32Array {
  const key = JSON.stringify([count, oval, wide, bare]);
  const at = fields.get(key) ?? tufts(count, oval, wide, undefined, bare);
  fields.delete(key);
  fields.set(key, at);
  if (fields.size > 3) fields.delete(fields.keys().next().value!);
  return at;
}

/** The blades themselves. `tall` and `wide` are the size of one, `held` keeps them low along the edge of the table. */
export function blades(at: Float32Array, n: Nature, open: Shared, steps: number, wide = 1, held = true): Mesh {
  return strewn(
    blade(steps),
    at,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...open, uLeaf: { value: new Color(n.leaf) }, uDeep: { value: new Color(n.deep) }, uDry: { value: new Color(n.dry) }, uSize: { value: new Vector2(n.blade[0], n.blade[1] * wide) } },
      vertexShader: `attribute vec4 iAt; varying vec3 vC; varying float vS; uniform vec3 uLeaf, uDeep, uDry; uniform vec2 uSize, uRes; ${OPEN} ${LEAN}
        void main() {
          float t = position.y, seed = iAt.w, s2 = fract(seed * 57.31), s3 = fract(seed * 131.7);
          vec2 at = iAt.xy, face = vec2(cos(iAt.z), sin(iAt.z));
          float rim = rimOf(at / (uExtent + uWide)), rich = noise(at * 0.3 + 3.0), lush = noise(at * 0.9 + 11.0);
          // Lower where people have walked and sat, higher where nobody goes.
          float tall = uSize.x * (0.5 + 0.55 * rich + 0.5 * (s2 - 0.4)) * ${held ? 'mix(0.42, 1.0, smoothstep(1.0, 1.45, rim)) * step(1.0, rim)' : '1.0'};
          vec2 lean = leanAt(at, seed, face * (0.18 + 0.55 * s3));
          ${held ? 'lean += edgeOf(at, uExtent) * 0.7 * (1.0 - smoothstep(1.0, 1.16, rim));' : ''}
          vec3 along, p = vec3(at.x, -uDrop, at.y) + bow(lean, t, along) * tall;
          vec3 eye = normalize(cameraPosition - p), own = vec3(-face.y, 0.0, face.x), across = normalize(cross(along, eye));
          // It is flat, but never so much on edge that it would be gone.
          own *= dot(own, across) < 0.0 ? -1.0 : 1.0;
          across = normalize(mix(own, across, 0.6));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float w = max(uSize.y * (0.7 + 0.6 * s2), -mv.z * 1.1 / (projectionMatrix[1][1] * uRes.y)) * (1.0 - pow(t, 2.4));
          p += across * position.x * w;
          vec3 n = normalize(cross(across, along)); n *= dot(n, eye) < 0.0 ? -1.0 : 1.0;
          n = normalize(n + across * position.x * 0.5 + vec3(0.0, 0.7, 0.0));
          vec3 tone = uLeaf * mix(0.72, 1.24, lush) * (0.82 + 0.36 * s2);
          tone = mix(tone, uDry, clamp(smoothstep(0.55, 0.95, rich) * 0.3 + step(0.93, s3) * 0.7, 0.0, 1.0) * smoothstep(0.1, 0.6, t));
          tone = mix(uDeep, tone, smoothstep(0.0, 0.62, t)) * mix(vec3(1.0), vec3(1.3, 1.2, 0.82), t * t * 0.6);
          vC = airOver(tone * lightAt(p, n, eye, 0.85 * t) * mix(0.16, 1.0, smoothstep(0.0, 0.82, t)), p);
          vS = position.x;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      // A fold runs along the middle of every blade.
      fragmentShader: `varying vec3 vC; varying float vS; void main() { vec3 c = vC * (0.84 + 0.24 * smoothstep(0.0, 0.5, abs(vS))); ${FOOT} }`,
    }),
  );
}

/** The ground under the grass. On the smallest computers it is all there is, so it is painted like grass seen from above. */
function soil(n: Nature, open: Shared, bare: boolean): Mesh {
  const g = new PlaneGeometry(68, 52);
  g.rotateX(-Math.PI / 2);
  const m = new Mesh(
    g,
    new ShaderMaterial({
      uniforms: { ...open, uLeaf: { value: new Color(n.leaf) }, uDeep: { value: new Color(n.deep) } },
      vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vAt; uniform vec3 uLeaf, uDeep; ${OPEN}
        void main() {
          vec2 p = vAt.xz; float rim = rimOf(p / (uExtent + uWide));
          float a = noise(p * 1.7), b = noise(p * 6.0 + 3.0), blades1 = noise(vec2(p.x * 21.0 + b * 4.0, p.y * 7.0));
          vec3 tone = mix(uDeep, vec3(0.055, 0.036, 0.02), 0.5 * a);
          tone = mix(tone, uLeaf * (0.4 + 0.7 * blades1), ${bare ? '0.72 + 0.2 * b' : '0.12 + 0.22 * b * b'});
          // The table keeps the light off what is right under its edge.
          vec3 c = tone * lightAt(vAt, vec3(0.0, 1.0, 0.0), normalize(cameraPosition - vAt), 0.2) * mix(0.25, 1.0, smoothstep(0.98, 1.0 + 0.13 * (0.4 + uDrop), rim));
          c = airOver(c, vAt);
          ${FOOT}
        }`,
    }),
  );
  m.position.y = -(open.uDrop!.value as number);
  m.renderOrder = 2;
  return m;
}

/** A flower: a stalk and a head of petals. `cup` closes it, `aPart` tells stalk (0), petal (1) and heart (2) apart. */
function blossom(petals: number, long: number, wide: number, cup: number, heart: number): BufferGeometry {
  const [pos, part]: [number[], number[]] = [[], []];
  const put = (kind: number, ...points: (readonly [number, number, number])[]): void => points.forEach((p) => (pos.push(...p), part.push(kind)));
  for (const [a, b] of [[0, 2.1], [2.1, 4.2], [4.2, 6.283]] as const) {
    const [p, q] = [[Math.cos(a), 0, Math.sin(a)], [Math.cos(b), 0, Math.sin(b)]] as const;
    for (let i = 0; i < 4; i++) {
      const [lo, hi] = [i / 4, (i + 1) / 4];
      put(0, [p[0], lo, p[2]], [q[0], lo, q[2]], [q[0], hi, q[2]], [p[0], lo, p[2]], [q[0], hi, q[2]], [p[0], hi, p[2]]);
    }
  }
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const lift = cup + (i % 2) * 0.05;
    const at = (r: number, side: number): readonly [number, number, number] => {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const up = lift * r * r * 1.4 - (cup < 0.2 ? r * r * 0.12 : 0) + Math.abs(side) * 0.16;
      return [c * r * long - s * side * wide, up * long, s * r * long + c * side * wide];
    };
    const row = [at(0.1, -0.35), at(0.1, 0.35), at(0.62, 1), at(0.62, -1), at(1, 0.5), at(1, -0.5)] as const;
    put(1, row[0], row[1], row[2], row[0], row[2], row[3], row[3], row[2], row[4], row[3], row[4], row[5]);
  }
  for (let i = 0; i < 8; i++) {
    const at = (k: number, r: number, y: number): readonly [number, number, number] => [Math.cos((k / 8) * 6.2832) * r * heart, y * heart, Math.sin((k / 8) * 6.2832) * r * heart];
    put(2, at(i, 1, 0.12), at(i + 1, 1, 0.12), at(i + 1, 0.6, 0.55), at(i, 1, 0.12), at(i + 1, 0.6, 0.55), at(i, 0.6, 0.55), at(i, 0.6, 0.55), at(i + 1, 0.6, 0.55), at(0, 0, 0.7));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aPart', new Float32BufferAttribute(part, 1));
  g.computeVertexNormals();
  return g;
}

/** Flowers of one kind, in patches. They sway with the grass. */
export function flowers(kind: 'daisy' | 'poppy' | 'bell' | 'lotus', at: Float32Array, open: Shared, tones: readonly [string, string], size: number, tall: number): Mesh {
  const shape = { daisy: () => blossom(13, 1, 0.17, 0.04, 0.36), poppy: () => blossom(5, 1, 0.62, 0.42, 0.24), bell: () => blossom(6, 0.8, 0.26, 0.7, 0.16), lotus: () => blossom(16, 1, 0.24, 0.55, 0.26) }[kind];
  return strewn(
    shape(),
    at,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...open, uA: { value: new Color(tones[0]) }, uB: { value: new Color(tones[1]) }, uSize: { value: new Vector2(size, tall) } },
      vertexShader: `attribute vec4 iAt; attribute float aPart; varying vec3 vN, vP; varying float vPart, vR, vSeed; uniform vec2 uSize; ${OPEN} ${LEAN}
        void main() {
          float seed = iAt.w, big = 0.75 + 0.5 * fract(seed * 91.0), tall = uSize.y * (0.8 + 0.4 * fract(seed * 37.0)); vec2 at = iAt.xy;
          vec2 lean = leanAt(at, seed, vec2(cos(iAt.z), sin(iAt.z)) * 0.3) * ${kind === 'lotus' ? '0.12' : '0.8'};
          vec3 along, foot = vec3(at.x, -uDrop, at.y); vPart = aPart; vSeed = seed; vR = length(position.xz);
          if (aPart < 0.5) {
            vec3 p = foot + bow(lean, position.y, along) * tall + vec3(position.x, 0.0, position.z) * 0.022;
            vN = normalize(vec3(position.x, 0.3, position.z)); vP = p;
          } else {
            vec3 top = foot + bow(lean, 1.0, along) * tall;
            // The head turns a little to the sun.
            vec3 up = normalize(along + uSunTo * 0.45), side = normalize(cross(up, vec3(sin(iAt.z), 0.0, cos(iAt.z)))), fore = cross(side, up);
            mat3 m = mat3(side, up, fore);
            vP = top + m * position * uSize.x * big * ${kind === 'lotus' ? '(1.0 + 0.03 * sin(uT * 0.7 + seed * 9.0))' : '1.0'}; vN = m * normal;
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: `varying vec3 vN, vP; varying float vPart, vR, vSeed; uniform vec3 uA, uB; ${OPEN}
        void main() {
          vec3 eye = normalize(cameraPosition - vP), n = normalize(vN); n *= dot(n, eye) < 0.0 ? -1.0 : 1.0;
          vec3 tone = vPart < 0.5 ? vec3(0.12, 0.26, 0.05) : vPart < 1.5 ? mix(uB, uA, smoothstep(0.15, 0.75, vR)) * (0.88 + 0.24 * fract(vSeed * 17.0)) : ${kind === 'poppy' ? 'vec3(0.03, 0.02, 0.03)' : 'vec3(0.86, 0.52, 0.04)'};
          vec3 c = airOver(tone * lightAt(vP, normalize(n + vec3(0.0, 0.5, 0.0)), eye, 0.6), vP);
          ${FOOT}
        }`,
    }),
  );
}

/** Patches of flowers around the table, never under it. */
export function patches(count: number, oval: Oval, wide: number, seed: number, from = 1.04): Float32Array {
  const rnd = dice(seed);
  const all = tufts(count * 5, oval, wide, rnd);
  const out: number[] = [];
  // Flowers of a kind keep together.
  for (let i = 0; i < all.length && out.length < count * 4; i += 4) {
    const [x, z] = [all[i]!, all[i + 1]!];
    const near = Math.sin(x * 0.55 + seed) * Math.cos(z * 0.62 + seed * 1.7);
    if (near + rnd() * 0.8 > 0.55 && rimOf(oval.form ?? 'oval', x / (oval.x + wide), z / (oval.z + wide)) > from) out.push(x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5, all[i + 2]!, all[i + 3]!);
  }
  return Float32Array.from(out);
}

/** Butterflies, or birds: two wings that beat. They go round the table with the game and turn when it does. */
export function wings(count: number, open: Shared, tones: readonly [string, string, string], size: number, high: readonly [number, number], out: number, bird = false): Mesh {
  // Four sheets: left and right, each folded once.
  const pos: number[] = [];
  for (const side of [-1, 1]) for (const [a, b] of [[0, 0.5], [0.5, 1]] as const) pos.push(side * a, 0, -1, side * b, 0, -1, side * b, 0, 1, side * a, 0, -1, side * b, 0, 1, side * a, 0, 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  const rnd = dice(bird ? 5 : 11);
  const at = Float32Array.from({ length: count * 4 }, rnd);
  for (let i = 0; i < count; i++) at[i * 4] = (i + 0.4 * at[i * 4]!) / count;
  return strewn(
    g,
    at,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...open, uA: { value: new Color(tones[0]) }, uB: { value: new Color(tones[1]) }, uC: { value: new Color(tones[2]) } },
      vertexShader: `attribute vec4 iAt; varying vec2 q; varying vec3 vN, vP; varying float vSeed; uniform float uTurn, uHeading; ${OPEN}
        void main() {
          vec4 s = iAt; float t = uT; vSeed = s.w; q = position.xz;
          // Round with the game, up and down and in and out by itself.
          float a = s.x * 6.2832 + uTurn * ${bird ? '0.12' : '0.2'} + sin(t * 0.31 + s.y * 20.0) * ${bird ? '0.05' : '0.16'};
          float r = ${out.toFixed(2)} + 0.24 * s.z + 0.07 * sin(t * 0.7 + s.w * 30.0);
          vec2 dir = vec2(cos(a), sin(a));
          vec3 p = vec3(dir.x * uExtent.x * r, mix(${high[0].toFixed(2)}, ${high[1].toFixed(2)}, 0.5 + 0.5 * sin(t * ${bird ? '0.2' : '0.6'} + s.y * 30.0)), dir.y * uExtent.y * r);
          // Nose along the way of the game; while that turns round, they swing about.
          vec2 nose = normalize(vec2(-dir.y, dir.x) * uHeading + dir * (0.25 * sin(t * 1.1 + s.z * 20.0) + 1.0 - abs(uHeading)));
          float glide = smoothstep(-0.2, 0.5, sin(t * ${bird ? '0.5' : '1.3'} + s.w * 40.0));
          float beat = sin(t * ${bird ? '5.0' : '17.0'} * (1.0 - 0.4 * uCalm) + s.y * 40.0) * mix(${bird ? '0.12' : '0.35'}, ${bird ? '0.6' : '1.15'}, glide) + ${bird ? '0.12' : '0.3'};
          float x = abs(position.x), bend = beat * (x > 0.51 ? ${bird ? '0.55' : '1.0'} : 1.0);
          vec3 w = vec3(sign(position.x) * x * cos(bend), x * sin(bend), position.z * ${bird ? '0.42' : '0.8'});
          vec3 n = vec3(-sign(position.x) * sin(bend), cos(bend), 0.0);
          mat3 m = mat3(vec3(-nose.y, 0.0, nose.x), vec3(0.0, 1.0, 0.0), vec3(nose.x, 0.0, nose.y));
          p += m * w * ${size.toFixed(2)} * (0.8 + 0.4 * s.z); p.y += ${bird ? '0.0' : 'beat * -0.05'};
          vN = m * n; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 q; varying vec3 vN, vP; varying float vSeed; uniform vec3 uA, uB, uC; ${OPEN}
        void main() {
          float x = abs(q.x), z = q.y;
          ${
            bird
              ? `// A long wing, a body, a tail.
          float wing = abs(z - 0.18 + x * x * 0.5) - 0.3 * (1.0 - x * 0.82), body = max(x - 0.075 * (1.0 - z * z), abs(z) - 0.98);
          float d = min(wing, body); if (d > 0.0) discard;
          vec3 tone = mix(uA, uB, smoothstep(0.62, 0.8, x)); tone = mix(tone, uC, step(0.72, z) * step(x, 0.09));`
              : `// Fore wing, hind wing and a body between them.
          vec2 f = vec2(x - 0.5, z - 0.34), h = vec2(x - 0.36, z + 0.42);
          float fore = length(vec2(f.x + f.y * 0.25, f.y * 1.35 - f.x * 0.45)) - 0.46, hind = length(h * vec2(1.05, 0.95)) - 0.36;
          float d = min(min(fore, hind), max(x - 0.05, abs(z) - 0.62)); if (d > 0.0) discard;
          float edge1 = smoothstep(-0.13, -0.09, min(fore, hind)), dots = 1.0 - smoothstep(0.04, 0.055, abs(length(vec2(x - 0.72, z - 0.42)) - 0.0));
          vec3 own = fract(vSeed * 7.0) < 0.5 ? uA : uB;
          vec3 tone = mix(own, own * 0.5, smoothstep(0.7, 1.0, abs(sin(atan(z, x) * 9.0))) * 0.4);
          tone = mix(tone, uC, max(edge1, step(x, 0.05))); tone = mix(tone, vec3(0.95), dots);`
          }
          vec3 eye = normalize(cameraPosition - vP), n = normalize(vN); n *= dot(n, eye) < 0.0 ? -1.0 : 1.0;
          vec3 c = airOver(tone * lightAt(vP, n, eye, 0.7), vP);
          ${FOOT}
        }`,
    }),
  );
}

/** A thing with a skin of its own. `skin` sets `tone`, `h` (how high its relief is) and may read `uv`, `vAt` and `n`. */
export function solid(open: Shared, skin: string, own: Shared = {}, thin = 0): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { ...open, ...own },
    vertexShader: `varying vec2 vU; varying vec3 vN, vAt, vOwn;
      void main() {
        #ifdef USE_INSTANCING
        mat4 w = modelMatrix * instanceMatrix; vOwn = instanceMatrix[3].xyz;
        #else
        mat4 w = modelMatrix; vOwn = vec3(0.0);
        #endif
        vU = uv; vN = mat3(w) * normal; vec4 p = w * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `varying vec2 vU; varying vec3 vN, vAt, vOwn; ${Object.entries(own).map(([k, { value }]) => `uniform ${value instanceof Color ? 'vec3' : 'float'} ${k};`).join(' ')} ${OPEN}
      void main() {
        vec3 eye = normalize(cameraPosition - vAt), n = normalize(vN); n *= dot(n, eye) < 0.0 ? -1.0 : 1.0;
        vec3 tone = vec3(1.0); float h = 0.0, dark = 1.0; vec3 self = vec3(0.0);
        ${skin}
        // The relief bends the light, whatever shape it lies on.
        vec3 dx = dFdx(vAt), dy = dFdy(vAt), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
        n = normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) + 0.0000001 * n);
        vec3 c = airOver(tone * lightAt(vAt, n, eye, ${thin.toFixed(2)}) * dark + self, vAt);
        ${FOOT}
      }`,
  });
}

/** Bark in long ridges, moss where it is damp. */
export const BARK = `
  float u = vU.x * 34.0, v = vAt.y * 1.5 + vOwn.x;
  float ridge = 1.0 - abs(noise(vec2(u + noise(vec2(u * 0.4, v)) * 1.6, v * 0.55)) * 2.0 - 1.0), grain = noise(vec2(u * 3.0, v * 4.0));
  h = ridge * ridge * 0.11 + grain * 0.02;
  tone = mix(vec3(0.045, 0.028, 0.018), vec3(0.23, 0.155, 0.1), ridge * 0.75 + grain * 0.25);
  float moss = smoothstep(0.42, 0.66, noise(vAt.xz * 1.1 + vAt.y * 0.7) * 0.6 + n.y * 0.45 + 0.4 * exp(-max(vAt.y + uDrop, 0.0) * 0.9) + 0.12 * dot(n, vec3(0.6, 0.0, 0.8)));
  tone = mix(tone, mix(vec3(0.07, 0.14, 0.02), vec3(0.2, 0.32, 0.05), noise(vAt.xz * 9.0 + vAt.y * 9.0)), moss); h += moss * noise(vAt.xz * 14.0 + vAt.y * 12.0) * 0.05;
  dark = 0.4 + 0.6 * smoothstep(0.0, 0.8, vAt.y + uDrop);`;

/** The foot of an old tree: roots that reach out, ridges in between. One unit thick, `high` units high. */
export function trunk(high: number): BufferGeometry {
  const g = new CylinderGeometry(1, 1, high, 72, 22, true);
  g.translate(0, high / 2, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), high * Math.max(0, p.getY(i) / high) ** 1.7, p.getZ(i)];
    const a = Math.atan2(z, x);
    const root = Math.max(0, Math.cos(a * 5 + Math.sin(a * 2) * 0.9)) ** 1.6;
    const r = 1 + Math.exp(-y * 1.9) * (0.2 + 1.35 * root) + 0.05 * Math.sin(a * 9 + y) + 0.03 * Math.sin(a * 17 + 1) - 0.03 * y;
    p.setXYZ(i, Math.cos(a) * r, y - 0.05, Math.sin(a) * r);
  }
  g.computeVertexNormals();
  return g;
}

/** Toadstools: a stalk with a ring and a red cap with warts. `uv.y` runs from the foot over the cap to its top. */
export function toadstools(at: readonly { p: Vector3; s: number; turn: number; tilt: number }[], open: Shared): InstancedMesh {
  const g = new LatheGeometry([[0.2, 0], [0.15, 0.14], [0.12, 0.42], [0.2, 0.5], [0.13, 0.52], [0.12, 0.74], [0.5, 0.68], [0.6, 0.72], [0.58, 0.84], [0.46, 1], [0.26, 1.1], [0.001, 1.14]].map(([x, y]) => new Vector2(x, y)), 28);
  return many(
    g,
    solid(
      open,
      `float cap = smoothstep(0.575, 0.585, vU.y), under = smoothstep(0.455, 0.46, vU.y) * (1.0 - cap);
      vec2 g = vec2(vU.x * 9.0 + floor(vU.y * 11.0) * 0.5, vU.y * 11.0), i = floor(g); float wart = length((fract(g) - 0.5) * vec2(1.0, 0.8)) - (0.16 + 0.2 * hash(i + vOwn.xz));
      tone = mix(vec3(0.72, 0.66, 0.52) * (0.8 + 0.2 * noise(vec2(vU.x * 40.0, vU.y * 5.0))), vec3(0.6, 0.5, 0.36) * (0.6 + 0.4 * step(0.5, fract(vU.x * 44.0))), under);
      float spot = (1.0 - smoothstep(-0.02, 0.02, wart)) * step(hash(i + 3.0 + vOwn.zx), 0.72);
      tone = mix(tone, mix(vec3(0.62, 0.03, 0.015), vec3(0.86, 0.8, 0.68), spot), cap); h = spot * cap * 0.03;
      dark = mix(0.55 + 0.45 * smoothstep(0.0, 0.4, vU.y), 1.0, cap);
      // Wet and smooth: the sun is mirrored in the cap.
      self = uSunHue * sunAt(vAt.xz) * cap * (1.0 - spot) * pow(max(dot(n, normalize(uSunTo + eye)), 0.0), 60.0) * 0.5;`,
      {},
      0.25,
    ),
    at,
  );
}

/** Something to eat for the way: a basket of willow with a cloth in it, and apples that have rolled out. */
export function basket(at: Vector3, turn: number, open: Shared): (Mesh | InstancedMesh)[] {
  const weave = solid(
    open,
    `vec2 g = vec2(vU.x * 44.0, vU.y * 13.0); float over = mod(floor(g.x) + floor(g.y), 2.0); vec2 f = fract(g) - 0.5;
    h = (cos(f.y * 3.1416) * mix(cos(f.x * 3.1416), 0.35, over)) * 0.06; tone = mix(vec3(0.2, 0.1, 0.035), vec3(0.56, 0.35, 0.15), h * 14.0) * (0.85 + 0.3 * hash(floor(g))); dark = 0.5 + 0.5 * smoothstep(-0.1, 0.3, h * 16.0);`,
  );
  const body = new LatheGeometry([[0.78, 0], [0.86, 0.25], [0.95, 0.62], [1.02, 0.66], [1.02, 0.74], [0.92, 0.76]].map(([x, y]) => new Vector2(x, y)), 48);
  body.scale(1.15, 1, 0.82);
  const handle = new TorusGeometry(0.98, 0.055, 8, 40, Math.PI);
  handle.translate(0, 0.66, 0);
  const cloth = new SphereGeometry(0.98, 40, 12, 0, 6.2832, 0, 1.3);
  const q = cloth.getAttribute('position');
  for (let i = 0; i < q.count; i++) {
    const a = Math.atan2(q.getZ(i), q.getX(i));
    q.setXYZ(i, q.getX(i) * 1.1, 0.62 + q.getY(i) * 0.26 + Math.sin(a * 5) * 0.05 + Math.sin(q.getX(i) * 7) * 0.03, q.getZ(i) * 0.8);
  }
  cloth.computeVertexNormals();
  const linen = solid(open, 'vec2 g = abs(fract(vAt.xz * 2.4) - 0.5); tone = mix(vec3(0.86, 0.82, 0.72), vec3(0.62, 0.05, 0.05), (step(g.x, 0.25) + step(g.y, 0.25)) * 0.42);', {}, 0.2);
  const one = [{ p: at, turn, s: 1 }];
  const apple = new SphereGeometry(0.27, 24, 18);
  const r = apple.getAttribute('position');
  for (let i = 0; i < r.count; i++) {
    const [x, y, z] = [r.getX(i), r.getY(i), r.getZ(i)];
    const hollow = Math.exp(-(x * x + z * z) * 60) * 0.09;
    r.setXYZ(i, x * (1 + y * 0.35), y - Math.sign(y) * hollow, z * (1 + y * 0.35));
  }
  apple.computeVertexNormals();
  const red = solid(open, 'float streak = noise(vec2(vU.x * 46.0, vU.y * 3.0 + vOwn.x * 9.0)) * 0.5 + 0.5 * noise(vec2(vU.x * 5.0 + vOwn.z * 7.0, vU.y * 2.0)); tone = mix(vec3(0.5, 0.015, 0.015), vec3(0.6, 0.27, 0.04), smoothstep(0.5, 0.95, streak + 0.35 * smoothstep(0.82, 1.0, vU.y))); tone = mix(tone, vec3(0.1, 0.06, 0.02), smoothstep(0.955, 0.985, vU.y)); self = uSunHue * sunAt(vAt.xz) * pow(max(dot(n, normalize(uSunTo + eye)), 0.0), 50.0) * 0.4;');
  const way = (a: number, far: number): Vector3 => at.clone().add(new Vector3(Math.cos(a) * far, 0.24, Math.sin(a) * far));
  return [many(body, weave, one), many(handle, weave, one), many(cloth, linen, one), many(apple, red, [{ p: way(0.9, 1.5) }, { p: way(1.45, 1.75), turn: 2, tilt: 0.5 }, { p: at.clone().add(new Vector3(0.3, 0.98, 0.1)), turn: 1, tilt: 0.3 }, { p: at.clone().add(new Vector3(-0.35, 0.94, 0.15)), turn: 3 }])];
}

/** The ground of a place on grass: always there, whatever the preset. */
export function meadow(id: 'glade' | 'camp', size: Oval, board: Board, kit: Kit, open: Shared, bare: readonly (readonly [number, number, number])[] = []): Mesh[] {
  const oval: Oval = { ...size, form: board.form };
  const { plan } = kit;
  const n = NATURE[id];
  const wide = board.rail.wide + (id === 'camp' ? 0.45 : 0);
  const [count, broad, steps] = BLADES[plan.tier];
  const out = [soil(n, open, !count)];
  if (count) out.push(blades(sown(id === 'camp' ? Math.round(count * 0.85) : count, oval, wide, bare), n, open, steps, broad));
  if (plan.detail > 1) {
    const k = plan.props > 1 ? 1 : 0.5;
    if (id === 'glade') {
      out.push(
        flowers('daisy', patches(170 * k, oval, wide, 3), open, ['#d8d4c4', '#c8c8c0'], 0.21, 0.72),
        flowers('poppy', patches(34 * k, oval, wide, 9, 1.12), open, ['#d8281a', '#7a0a10'], 0.23, 0.92),
        flowers('bell', patches(80 * k, oval, wide, 21, 1.1), open, ['#7c6cf0', '#c4b8ff'], 0.2, 0.7),
      );
    } else out.push(flowers('daisy', patches(50 * k, oval, wide, 5, 1.1), open, ['#e8ecff', '#ffffff'], 0.2, 0.6));
  }
  return out;
}
