import { BackSide, BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute, MeshBasicMaterial, MeshStandardMaterial, type MeshLambertMaterial, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3, type InstancedMesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lightStreet } from './alley';
import { GRID } from './brush';
import type { Built, Yard } from './diorama';
import { finish, type Kit } from './furniture';
import { halo, many } from './lamps';
import { light } from './light';
import { Blocks } from './voxels';
import { place } from './yard';

/**
 * The lights of the alley: a post with a switch box, its cables and a sign that hangs out over the wet ground. The signs of
 * this street are nobody's letters. In the pixel world the same post is built from blocks as large as the pixels behind it.
 */

/** Strokes of one sign, in a square from -1 to 1. */
export type Glyph = readonly (readonly (readonly [x: number, y: number])[])[];
export const GLYPHS: readonly Glyph[] = [
  // A lantern on its stand.
  [[[0, 1], [0.6, 0.4], [0, -0.2], [-0.6, 0.4], [0, 1]], [[0, -0.2], [0, -1]], [[-0.8, -1], [0.8, -1]]],
  // Two hooks that hold each other.
  [[[-0.8, 1], [0.8, 1], [0.8, -0.2], [0, -0.2], [0, 0.4]], [[-0.8, 0.4], [-0.8, -1], [0.8, -1]]],
  // Steps down, and a light at the bottom.
  [[[-0.8, 1], [0, 0.2], [0.8, 1]], [[-0.8, 0.4], [0, -0.4], [0.8, 0.4]], [[-0.2, -1], [0.2, -1]]],
  // A cut stone in a bracket.
  [[[-0.4, 1], [-0.8, 1], [-0.8, -1], [-0.4, -1]], [[0.2, 0.6], [0.8, 0], [0.2, -0.6], [-0.4, 0], [0.2, 0.6]]],
];
/** What stands on one sign, from the top down. */
const LINES = [[1, 0, 2], [3, 2, 1], [2, 3, 0]] as const;

/** How far the post reaches above the table. */
const OVER = 0.72;
/** The sign itself: middle, half its size. The post stands a little to the other side, so the whole thing keeps its balance. */
const SIGN = { x: 0.2, half: 0.38, tall: 0.86 };
const POST = -0.38;
/** A step away from the rail of the table. */
const ASIDE = 0.18;

const UP = new Vector3(0, 1, 0);

type Part = [g: BufferGeometry, tone: string, x: number, y: number, z: number];

/** Puts parts together into one shape and paints each in its own tone. */
function joined(parts: readonly Part[], mirror: number): BufferGeometry {
  const c = new Color();
  const all = parts.map(([part, tone, x, y, z]) => {
    const g = part.index ? part.toNonIndexed() : part;
    g.translate(x * mirror, y, z);
    c.set(tone);
    g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  });
  const g = mergeGeometries(all)!;
  for (const [part] of parts) part.dispose();
  for (const a of all) a.dispose();
  return g;
}

const box = (w: number, h: number, d: number): BufferGeometry => new BoxGeometry(w, h, d);
const wire = (r: number, ...at: [number, number, number][]): BufferGeometry => new TubeGeometry(new CatmullRomCurve3(at.map((p) => new Vector3(...p))), at.length * 6, r, 6);

const [STONE, IRON, STEEL, DARK, RUBBER] = ['#8b8f9e', '#565c72', '#a4acc2', '#0a0c14', '#1a1c28'];

function post(high: number, m: number): BufferGeometry {
  const mid = high - SIGN.tall - 0.08;
  const [p, s] = [POST, SIGN.x];
  const slats = [0, 1, 2, 3, 4].map((k): Part => [box(0.25, 0.025, 0.05), IRON, p, 0.86 + k * 0.075, 0.2]);
  const parts: Part[] = [
    [box(0.62, 0.14, 0.56), STONE, p, 0.07, 0],
    [box(0.46, 0.1, 0.4), STONE, p, 0.19, 0],
    [box(0.13, high - 0.2, 0.13), IRON, p, high / 2 + 0.1, 0],
    [box(0.2, 0.05, 0.2), STEEL, p, high * 0.6, 0],
    [box(0.2, 0.05, 0.2), STEEL, p, high, 0],
    // The switch box, with its vents and the cap that keeps the rain out.
    [box(0.38, 0.76, 0.28), IRON, p, 1, 0.05],
    [box(0.44, 0.05, 0.36), STEEL, p, 1.4, 0.06],
    [box(0.29, 0.42, 0.02), DARK, p, 1.01, 0.19],
    ...slats,
    [box(0.17, 0.26, 0.17), STEEL, p - 0.14, 1.72, 0.02],
    // The sign: a flat case on two arms.
    [box(SIGN.half * 2 + 0.08, SIGN.tall * 2 + 0.08, 0.1), STEEL, s, mid, 0],
    [box(SIGN.half * 2, SIGN.tall * 2, 0.14), DARK, s, mid, 0.01],
    [box(SIGN.half * 2 + 0.14, 0.05, 0.18), IRON, s, mid + SIGN.tall + 0.06, 0.02],
    [box(0.3, 0.05, 0.06), STEEL, p + 0.12, mid + SIGN.tall * 0.7, 0],
    [box(0.3, 0.05, 0.06), STEEL, p + 0.12, mid - SIGN.tall * 0.7, 0],
    [new CylinderGeometry(0.01, 0.012, 0.34, 5), STEEL, p - 0.04, high + 0.18, 0],
    [new CylinderGeometry(0.01, 0.012, 0.2, 5), STEEL, p + 0.05, high + 0.11, 0],
    // Cables: one up to the sign, one along the post, and one that runs under the table.
    [wire(0.024, [m * (p + 0.12), 1.4, 0.1], [m * (p + 0.2), 1.62, 0.13], [m * (p + 0.3), 1.52, 0.1], [m * (p + 0.46), mid - SIGN.tall - 0.02, 0.04]), RUBBER, 0, 0, 0],
    [wire(0.02, [m * (p - 0.09), 1.85, 0.06], [m * (p - 0.12), 2.1, 0.08], [m * (p - 0.06), high * 0.78, 0.09], [m * (p - 0.05), high - 0.04, 0.08]), RUBBER, 0, 0, 0],
    [wire(0.028, [m * (p + 0.12), 0.68, 0.16], [m * (p + 0.16), 0.36, 0.26], [m * (p + 0.08), 0.04, 0.4], [m * (p - 0.3), 0.03, 0.52], [m * (p - 0.8), 0.03, 0.3], [m * (p - 1.5), 0.03, 0.34]), RUBBER, 0, 0, 0],
  ];
  return joined(parts, m);
}

/** Glass tubes along lines. `own` 0 burns in the colour in play, 1 in the colour of the street, 2 is a small lamp on a box. */
function tubes(high: number, m: number, line: readonly number[]): BufferGeometry {
  const mid = high - SIGN.tall - 0.08;
  const [all, own, nr]: [BufferGeometry[], number[], number[]] = [[], [], []];
  const add = (g: BufferGeometry, kind: number, which: number): void => {
    const flat = g.toNonIndexed();
    g.dispose();
    all.push(flat);
    const n = flat.getAttribute('position').count;
    for (let i = 0; i < n; i++) (own.push(kind), nr.push(which));
  };
  const run = (path: readonly (readonly [number, number])[], r: number, z: number, kind: number, which: number): void => {
    path.forEach(([x, y], i) => {
      add(new SphereGeometry(r, 6, 4).translate(m * x, y, z), kind, which);
      const to = path[i + 1];
      if (!to) return;
      const [dx, dy] = [m * (to[0] - x), to[1] - y];
      add(new CylinderGeometry(r, r, Math.hypot(dx, dy), 7, 1, true).rotateZ(-Math.atan2(dx, dy)).translate(m * x + dx / 2, y + dy / 2, z), kind, which);
    });
  };
  const [w, h] = [SIGN.half - 0.055, SIGN.tall - 0.055];
  const corner = 0.09;
  run([[-w + corner, h], [w - corner, h], [w, h - corner], [w, -h + corner], [w - corner, -h], [-w + corner, -h], [-w, -h + corner], [-w, h - corner], [-w + corner, h]].map(([x, y]) => [SIGN.x + x!, mid + y!] as const), 0.014, 0.1, 1, 0);
  // Letters keep their own direction on both sides of the street.
  line.forEach((id, k) => GLYPHS[id]!.forEach((stroke) => run(stroke.map(([x, y]) => [SIGN.x + m * x * 0.2, mid + 0.53 - k * 0.53 + y * 0.185] as const), 0.023, 0.11, 0, k + 1)));
  run([[POST, 1.56], [POST, high - 0.12]], 0.03, 0.1, 0, 0);
  add(new BoxGeometry(0.03, 0.03, 0.02).translate(m * (POST - 0.11), 1.31, 0.2), 2, 0);
  add(new BoxGeometry(0.03, 0.03, 0.02).translate(m * (POST - 0.05), 1.31, 0.2), 2, 0);
  const g = mergeGeometries(all)!;
  for (const a of all) a.dispose();
  g.setAttribute('aOwn', new Float32BufferAttribute(own, 1));
  g.setAttribute('aNr', new Float32BufferAttribute(nr, 1));
  return g;
}

/** The second colour of the street. It never burns as bright as the colour in play. */
const SECOND = '#ff4fb4';

/** One letter of a sign has a loose contact: it dips now and then, and never in Eye-Comfort. */
const LOOSE = /* glsl */ `
float loose(float t, float at) { t = fract(t / 13.0 + at * 0.37) * 13.0; vec2 d = (vec2(t) - vec2(2.0, 2.42)) * vec2(9.0, 13.0); return 1.0 - 0.7 * (exp(-d.x * d.x) + 0.7 * exp(-d.y * d.y)) * (1.0 - uCalm); }`;

function glass(kit: Kit, clock: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTone: kit.uniforms.bLine as { value: Color }, uSecond: { value: new Color(SECOND) }, uT: clock, ...light },
    vertexShader: `attribute float aOwn, aNr; varying vec3 vN, vV; varying float vOwn, vDip; uniform float uT, uCalm; ${LOOSE}
      void main() { vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -mv.xyz; vOwn = aOwn;
        float i = instanceMatrix[3].x + instanceMatrix[3].z; vDip = mix(1.0, loose(uT, i), step(abs(aNr - 2.0), 0.1)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN, vV; varying float vOwn, vDip; uniform vec3 uTone, uSecond; uniform float uGlowK, uCalm, uHdr;
      void main() {
        float face = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), second = step(0.5, vOwn) * step(vOwn, 1.5), led = step(1.5, vOwn);
        vec3 tone = mix(mix(uTone, uSecond, second), vec3(1.0, 0.62, 0.16), led);
        float power = mix(1.0, 0.42, max(second, led)) * vDip;
        gl_FragColor = vec4(mix(tone, vec3(1.0), 0.3 * face * face * (1.0 - second)) * mix(0.3, uHdr * (0.55 + 0.45 * face), uGlowK) * power * (1.0 - 0.3 * uCalm), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/* ------------------------------------------------------------ out of blocks */

const SIDE = 1 / GRID;
/** Where the sign hangs, in blocks: from the post to its middle, half its width, its height. */
const CASE = { x: 14, half: 9, tall: 45 };

/** A letter as pixels, `n` to a side. */
export function pixelsOf(glyph: Glyph, n: number): Set<string> {
  const on = new Set<string>();
  const at = (v: number): number => Math.round(((v + 1) / 2) * (n - 1));
  for (const stroke of glyph) stroke.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = stroke[i]!;
    const steps = Math.max(Math.abs(at(x1) - at(x0)), Math.abs(at(y1) - at(y0)), 1);
    for (let k = 0; k <= steps; k++) on.add(`${Math.round(at(x0) + ((at(x1) - at(x0)) * k) / steps)},${Math.round(at(y0) + ((at(y1) - at(y0)) * k) / steps)}`);
  });
  return on;
}

/** The same post out of blocks, `high` of them. A white lamp burns in the colour in play. */
export function signPost(high: number, m: number, line: readonly number[]): Blocks {
  const b = new Blocks();
  const fill = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hue: string): void => {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) b.set(m * x, y, z, hue);
  };
  const [iron, steel, dark, stone] = ['#46447a', '#7a78ac', '#1a1236', '#6a6488'];
  fill(-7, 7, 0, 2, -6, 6, stone);
  fill(-5, 5, 3, 4, -4, 4, stone);
  fill(-1, 1, 5, high, -1, 1, iron);
  for (const y of [Math.round(high * 0.62), high]) fill(-2, 2, y, y + 1, -2, 2, steel);
  fill(-4, 4, 15, 32, -3, 4, iron);
  fill(-5, 5, 33, 33, -4, 5, steel);
  for (let y = 19; y <= 28; y++) fill(-3, 3, y, y, 5, 5, y % 2 ? steel : dark);
  b.set(m * -3, 30, 5, '#ffc84a', true);
  b.set(m * -1, 30, 5, '#ffc84a', true);
  fill(-1, -1, high + 2, high + 9, 0, 0, iron);
  // A bundle of cables that finds its own way up.
  for (let y = 34; y < high - CASE.tall + 12; y++) b.set(m * (2 + (y % 11 > 6 ? 1 : 0)), y, 1, dark);
  const [x0, x1, y1] = [CASE.x - CASE.half, CASE.x + CASE.half, high - 1];
  const y0 = y1 - CASE.tall;
  for (const y of [y0 + 5, y1 - 7]) fill(2, x0, y, y + 1, 0, 0, steel);
  fill(x0, x1, y0, y1, -1, 1, dark);
  fill(x0 - 1, x1 + 1, y1 + 1, y1 + 1, -2, 2, iron);
  for (let x = x0 + 1; x < x1; x++) for (const y of [y0 + 1, y1 - 1]) b.set(m * x, y, 2, '#ff5fa8', true);
  for (let y = y0 + 1; y < y1; y++) for (const x of [x0 + 1, x1 - 1]) b.set(m * x, y, 2, '#ff5fa8', true);
  line.forEach((id, k) => {
    for (const key of pixelsOf(GLYPHS[id]!, 11)) {
      const [x, y] = key.split(',').map(Number) as [number, number];
      // Two wide, so that a slanted line does not fall apart into dots.
      for (const d of [0, 1]) b.set(m * CASE.x + x - 5 - (m < 0 ? 1 : 0) + d, y1 - 14 - k * 14 + y, 2, '#ffffff', true);
    }
  });
  for (let y = 36; y < high - 2; y++) b.set(0, y, 2, '#ffffff', true);
  return b;
}

/** Posts that were put together before. They only depend on their height, their side and what is written on them. */
const cast = new Map<string, { body: BufferGeometry; line: BufferGeometry }>();
function castOf(high: number, m: number, nr: number): { body: BufferGeometry; line: BufferGeometry } {
  const key = [high, m, nr].join();
  let made = cast.get(key);
  if (!made) {
    const b = signPost(high, m, LINES[nr]!);
    made = { body: b.build(SIDE), line: b.around().build(SIDE, { shade: false }) };
    for (const g of [made.body, made.line]) g.translate(m * POST, 0, 0);
    cast.set(key, made);
  }
  return { body: made.body.clone(), line: made.line.clone() };
}

/** The light on things out of blocks: lamps of their own, and steps of the colour in play on what stands near them. */
export function painted(kit: Kit, clock: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTone: kit.uniforms.bLine as { value: Color }, uT: clock, ...light },
    vertexShader: `attribute vec3 aHue; attribute float aLamp; varying vec3 vHue, vN, vAt; varying float vLamp, vDip; uniform float uT, uCalm; ${LOOSE}
      void main() { vHue = aHue; vLamp = aLamp; vAt = position; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = mat3(instanceMatrix) * normal; vDip = loose(uT, instanceMatrix[3].x + instanceMatrix[3].z); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vHue, vN, vAt; varying float vLamp, vDip; uniform vec3 uTone; uniform float uGlowK, uHdr, uCalm;
      void main() {
        // White lamps take the colour in play, the others keep their own. Whatever is near the sign gets some of its light, in steps.
        float white = step(0.9, min(vHue.r, min(vHue.g, vHue.b)));
        float near = floor(clamp(vAt.y * 0.36 - 0.1, 0.0, 1.0) * max(vN.z, 0.35) * 4.0 + 0.5) / 4.0;
        vec3 c = vHue * (1.0 + uTone * near * 1.5 * uGlowK) + uTone * near * 0.025 * uGlowK;
        vec3 lamp = mix(vHue * 0.6, mix(uTone, vec3(1.0), 0.22) * vDip, white);
        c = mix(c, lamp * (0.5 + 0.5 * uGlowK) * (1.0 + (uHdr - 1.0) * 0.7 * uGlowK), vLamp);
        gl_FragColor = vec4(c * (1.0 - 0.25 * uCalm), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/* ------------------------------------------------------------ in the street */

export function signs({ board, oval, kit, clock, spots }: Yard): Built {
  const drop = board.floor?.drop ?? 2.6;
  const high = drop + OVER;
  const at = spots.map((i) => {
    const p = place(oval, i, -drop);
    const m = p.x < 0 ? -1 : 1;
    p.x += m * ASIDE;
    // They look at the player, and a little at the table.
    return { p, m, turn: -m * 0.34, nr: i % LINES.length };
  });
  const parts: InstancedMesh[] = [];
  const kinds = [...new Set(at.map(({ m, nr }) => `${m},${nr}`))].map((k) => at.filter(({ m, nr }) => `${m},${nr}` === k));
  if (kit.plan.scenery) {
    const [face, dark] = [painted(kit, clock), new MeshBasicMaterial({ color: '#0b0918', side: BackSide, fog: false })];
    for (const same of kinds) {
      const { body, line } = castOf(Math.round(high / SIDE), same[0]!.m, same[0]!.nr);
      parts.push(many(body, face, same), many(line, dark, same));
    }
  } else {
    const body = finish({ ...board.rail, tint: '#ffffff', gain: 0.62, rough: 0.1, coat: 0 }, kit) as MeshStandardMaterial | MeshLambertMaterial;
    body.vertexColors = true;
    // Painted, not polished: it has to be seen against a dark street.
    if (body instanceof MeshStandardMaterial) body.metalness = 0.4;
    const neon = glass(kit, clock);
    for (const same of kinds) parts.push(many(post(high, same[0]!.m), body, same), many(tubes(high, same[0]!.m, LINES[same[0]!.nr]!), neon, same));
  }
  for (const p of parts) p.castShadow = kit.plan.shadow > 0;
  const line = kit.uniforms.bLine as { value: Color };
  const from = (x: number, y: number, z: number): Vector3[] => at.map(({ p, m, turn }) => p.clone().add(new Vector3(m * x, y, z).applyAxisAngle(UP, turn)));
  const heart = from(SIGN.x, high - SIGN.tall - 0.08, 0.16);
  lightStreet(heart, from(POST, 0, 0), high - SIGN.tall * 2 - 0.1, high - 0.05);
  parts.push(halo(heart, line, 3, 0.26, clock, 0));
  return { parts, lamps: heart.map((h) => ({ at: h.clone().add(new Vector3(0, -1.1, 0.9)), color: '', power: 9, flicker: 0 })) };
}
