import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Vector3, Vector4 } from 'three';
import { HEAVEN, POOL, SHAFT as BEAM } from '../stage/glsl-air';
import { hills, luck } from '../world/chance';
import { breachAt, covered } from '../world/beyond';
import { SHAFT } from '../world/architecturalPlans';
import { crownAt } from '../stage/relief/bays';
import { CELL, RISE, type Bay, type BiomeId, type Breach, type Place } from '../world/plan';
import type { Mass } from '../stage/relief/mass';
import { BUILDERS } from './builders';
import { BRIGHTER, OVER, TONE } from './pbrMaterials';
import type { Building } from './scenery';
import { plain, WELLS, type Uniforms } from './shared';
import type { Slices } from './slices';
import { weathered, type Scape } from './weatherLook';

/**
 * Holes in vaults. Above each of them stands a real shaft, 16 to 20 m of masonry or rock with ledges, steps and roots, and above that a sky
 * that never comes nearer. Whoever walks below sees the rim go by against it: that is what makes it deep, and no picture could do it.
 */

const { PI, sin, cos, atan, hypot, max, min, sqrt, floor, round } = Math;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (a: number, b: number, x: number): number => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Well {
  x: number;
  z: number;
  /** Where the vault is, and where the shaft ends: metres over zero. */
  y: number;
  top: number;
  /** Half its width at the vault and at its upper end. */
  r: number;
  wide: number;
  seed: number;
  zone: 0 | 1;
}
/** How much the light that comes down leans: metres aside for every metre down. Any more, and it would not find its way through. */
export const LEAN = { x: 0.19, z: 0.1 } as const;

/** The shaft over a hole. `y`: how high the vault is there. */
export function wellOf(p: Place, b: Breach, y = crownAt(p, b)): Well {
  const seed = luck(round(b.x * 4), round(b.z * 4), p.seed);
  const c = floor(b.z / CELL) * p.w + floor(b.x / CELL);
  return { x: b.x, z: b.z, y, top: y + lerp(SHAFT[0], SHAFT[1], luck(round(b.z * 4), round(b.x * 4), p.seed + 9)), r: b.r, wide: b.r * 1.34 + 0.35, seed, zone: p.from && p.zone[c] === 1 ? 1 : 0 };
}

const dug = new WeakMap<Place, Well[]>();
/** All the shafts of a place, in the order of its holes. */
export function wellsOf(p: Place): Well[] {
  let all = dug.get(p);
  if (!all) dug.set(p, (all = p.breaches.map((b) => wellOf(p, b))));
  return all;
}

/** By how many degrees the rim of a hole `high` metres over the eye moves against what is behind it when one walks `step` metres. `behind`: how far above the rim that is, Infinity for the sky. */
export const shift = (high: number, step: number, behind = Infinity): number => ((2 * atan(step / 2 / high) - (behind === Infinity ? 0 : 2 * atan(step / 2 / (high + behind)))) * 180) / PI;

/** How the wall of a shaft goes up: a height over the vault, and how far it comes out into the shaft (below zero) or stands back there. */
export interface Course {
  h: number;
  out: number;
}
/** Bands of stone that stick out, and above each of them the shaft is a little wider. */
export function coursesOf(w: Well, rock: boolean): Course[] {
  const high = w.top - w.y;
  const list: Course[] = [{ h: -0.45, out: 0.1 }, { h: 1.1, out: 0.05 }];
  let [h, n, back] = [1.1 + luck(1, 3, w.seed * 999), 0, 0.05];
  while (h < high - 2.2) {
    const [a, b] = [luck(n, 5, w.seed * 999), luck(n, 6, w.seed * 999)];
    const [out, thick] = rock ? [0.22 + 0.45 * a, 0.5 + 0.7 * b] : [0.16 + 0.12 * a, 0.26 + 0.1 * b];
    list.push({ h, out: back }, { h: h + (rock ? 0.35 : 0.02), out: back - out }, { h: h + thick, out: back - out * (rock ? 0.8 : 1) });
    back += rock ? 0.05 : 0.09;
    list.push({ h: h + thick + (rock ? 0.3 : 0.02), out: back });
    h += thick + (rock ? 1.6 + 1.9 * b : 1.9 + 0.9 * b);
    n++;
  }
  list.push({ h: high, out: back });
  return list;
}

/** The edge of a hole on one side of it, in metres from its middle. */
function edgeOf(p: Place, b: Breach, a: number): number {
  let r = b.r * 0.4;
  while (r < b.r * 1.7 && breachAt(p, b.x + cos(a) * r, b.z + sin(a) * r) < 0) r += 0.06;
  return r;
}

/** The shaft itself, seen from inside. `into`: the stone it is added to. `over`: how high the vault is at a point. */
export function* shaft(p: Place, b: Breach, w: Well, into: Mass, rock: boolean, over: (x: number, z: number) => number, fine: number): Slices {
  const m = into;
  const sides = fine > 1 ? 24 : 16;
  const high = w.top - w.y;
  const q = w.seed * 999;
  const courses = coursesOf(w, rock);
  const edge = Array.from({ length: sides }, (_, i) => edgeOf(p, b, (i / sides) * PI * 2) + 0.1);
  const crown = Array.from({ length: sides }, (_, i) => (luck(floor(i / (rock ? 1 : 2)), 31, q) - 0.45) * (rock ? 2.4 : 1.5));
  /** How far from the middle its wall stands: at the hole as ragged as that, above it eight-sided, or as the rock would have it. */
  const radius = (i: number, h: number, out: number): number => {
    const a = (i / sides) * PI * 2;
    const flat = rock ? 1 + (hills(cos(a) * 2.2 + w.x, h * 0.33 + sin(a) * 2.2, 811) - 0.5) * 0.5 : 0.96 / cos((((a + PI / 8) % (PI / 4)) + PI / 4) % (PI / 4) - PI / 8);
    const whole = lerp(w.r * 1.1, w.wide, ease(0, high, h)) * flat;
    return max(0.7, lerp(edge[i]!, whole, ease(0.2, 1.7, h)) + out * ease(-0.2, 0.9, h));
  };
  const at = (i: number, c: Course): [number, number, number] => {
    const k = ((i % sides) + sides) % sides;
    const a = (k / sides) * PI * 2;
    const h = c.h >= high - 0.01 ? c.h + crown[k]! : c.h;
    const r = radius(k, c.h, c.out);
    const [x, z] = [w.x + cos(a) * r, w.z + sin(a) * r];
    // Its foot lies behind the vault, whatever shape that has there.
    return [x, c.h < 0 ? over(x, z) + 0.06 : w.y + h, z];
  };
  m.moss = 0;
  for (let n = 1; n < courses.length; n++) {
    if (n % 4 === 0) yield;
    const [lo, hi] = [courses[n - 1]!, courses[n]!];
    for (let i = 0; i < sides; i++) {
      const [A, B, C, D] = [at(i, lo), at(i + 1, lo), at(i + 1, hi), at(i, hi)];
      let nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]);
      let ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]);
      let nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      const l = hypot(nx, ny, nz);
      if (l < 1e-5) continue;
      const inward = nx * (w.x - A[0]) + nz * (w.z - A[2]) + ny * 0.01 >= 0 ? 1 : -1;
      [nx, ny, nz] = [(nx / l) * inward, (ny / l) * inward, (nz / l) * inward];
      const g = luck(floor(i / 2), n, q);
      m.built = rock ? 0.1 : 0.94;
      m.rock = rock ? 0.9 : 0.06;
      m.seed = rock ? 0 : g * 0.98 + 0.01;
      m.tint = 0.5 * lerp(0.78, 1.16, g);
      m.wet = 0.8 * ease(0.45, 0.8, hills(i * 0.7 + w.x, lo.h * 0.13, 813));
      m.moss = max(0, min(1, 0.75 * ease(0.4, 0.75, hills(i * 0.5 + w.z, lo.h * 0.24, 814)) * ease(2, 9, lo.h)));
      // Light comes from above: every metre further down there is less of it.
      const open = (h: number): number => lerp(0.3, 1, ease(-2, high, h));
      const under = ny < -0.4 ? 0.55 : 1;
      const [a, c] = [open(lo.h) * under, open(hi.h) * under];
      const ids = [m.v(...A, nx, ny, nz, a, 0.2), m.v(...B, nx, ny, nz, a, 0.2), m.v(...C, nx, ny, nz, c, 0.5), m.v(...D, nx, ny, nz, c, 0.5)];
      if (inward > 0) m.q(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
      else m.q(ids[3]!, ids[2]!, ids[1]!, ids[0]!);
    }
  }
  yield;
  if (!rock) steps(w, m, radius, sides, high, q);
  yield;
  roots(w, m, radius, sides, high, q, fine);
  m.moss = m.wet = 0;
}

/** Steps that wind up along the wall. Some have fallen out. */
function steps(w: Well, m: Mass, radius: (i: number, h: number, out: number) => number, sides: number, high: number, q: number): void {
  const first = luck(3, 3, q) * PI * 2;
  const way = luck(4, 3, q) > 0.5 ? 1 : -1;
  for (let n = 0, h = 1.4; h < high - 1; n++, h += 0.44) {
    if (luck(n, 41, q) < 0.24 || (h > high * 0.4 && h < high * 0.52)) continue;
    const a = first + way * n * 0.36;
    const r = radius(((round((a / (PI * 2)) * sides) % sides) + sides) % sides, h, 0.1);
    const [ox, oz] = [cos(a), sin(a)];
    const [long, half, thick] = [0.5 + 0.2 * luck(n, 42, q), 0.24, 0.17];
    const at = (u: number, v: number, y: number): [number, number, number] => [w.x + ox * (r - u) - oz * v, w.y + y, w.z + oz * (r - u) + ox * v];
    const g = luck(n, 43, q);
    m.built = 1;
    m.rock = m.moss = m.wet = 0;
    m.seed = g * 0.98 + 0.01;
    m.tint = 0.5 * lerp(0.85, 1.25, g);
    const ao = lerp(0.35, 1, ease(-2, high, h));
    // Its lower side, its end and its two flanks. Nobody ever stands on it.
    for (const [c, nx, ny, nz, k] of [
      [[at(-0.3, -half, h), at(-0.3, half, h), at(long, half, h), at(long, -half, h)], 0, -1, 0, 0.5],
      [[at(long, -half, h), at(long, half, h), at(long, half, h + thick), at(long, -half, h + thick)], -ox, 0, -oz, 0.9],
      [[at(-0.3, half, h), at(-0.3, half, h + thick), at(long, half, h + thick), at(long, half, h)], -oz, 0, ox, 0.8],
      [[at(long, -half, h), at(long, -half, h + thick), at(-0.3, -half, h + thick), at(-0.3, -half, h)], oz, 0, -ox, 0.8],
    ] as const) face(m, c, nx, ny, nz, ao * k);
  }
}
/** Four corners that look the way they are told, however they were named. */
export function face(m: Mass, c: readonly (readonly [number, number, number])[], nx: number, ny: number, nz: number, ao: number, worn = 0.4): void {
  const [A, B, , D] = c as [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  const turn = ((B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1])) * nx + ((B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2])) * ny + ((B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0])) * nz;
  const ids = c.map((e) => m.v(e[0], e[1], e[2], nx, ny, nz, ao, worn));
  if (turn > 0) m.q(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
  else m.q(ids[3]!, ids[2]!, ids[1]!, ids[0]!);
}

/** Roots that have come through between the stones and hang down, some of them out of the hole into the hall. */
function roots(w: Well, m: Mass, radius: (i: number, h: number, out: number) => number, sides: number, high: number, q: number, fine: number): void {
  const many = 5 + floor(luck(5, 3, q) * 5);
  const [rings, around] = fine > 1 ? [7, 5] : [4, 3];
  for (let n = 0; n < many; n++) {
    const i = floor(luck(n, 51, q) * sides);
    const a = (i / sides) * PI * 2 + 0.05;
    const from = n < 2 ? 0.9 + 1.2 * luck(n, 52, q) : lerp(2.5, high * 0.9, luck(n, 52, q));
    const long = min(from + 1.9, 1.6 + 5 * luck(n, 53, q));
    const [r0, thick] = [radius(i, from, -0.02), 0.045 + 0.05 * luck(n, 54, q)];
    m.built = m.rock = 0;
    m.wet = 0;
    m.seed = 0;
    let was: number[] = [];
    for (let s = 0; s <= rings; s++) {
      const t = s / rings;
      // Out of the wall first, then down, and it swings a little on its way.
      const r = r0 + 0.1 - 0.34 * ease(0, 0.3, t) - 0.18 * t;
      const e = a + (0.16 * sin(t * 5 + n * 2.1)) / max(1, r0);
      const [x, y, z] = [w.x + cos(e) * r, w.y + from - long * t, w.z + sin(e) * r];
      const fat = thick * (1 - 0.82 * t);
      m.tint = 0.3;
      m.moss = 0.5 * luck(n, 55, q) * (1 - t);
      const ids: number[] = [];
      for (let k = 0; k < around; k++) {
        const f = (k / around) * PI * 2;
        ids.push(m.v(x + cos(f) * fat, y, z + sin(f) * fat, cos(f), 0, sin(f), lerp(0.4, 0.95, ease(-2, high, y - w.y))));
      }
      if (s) for (let k = 0; k < around; k++) {
        const o = (k + 1) % around;
        m.q(was[o]!, ids[o]!, ids[k]!, was[k]!);
      }
      was = ids;
    }
  }
}

/* ------------------------------------------------------------ what is seen up there */

type Rgb = readonly [number, number, number];
/** The sky over a hall: above, round about, its clouds, the light that falls down out of it, and how many stars are in it. */
export interface Loft {
  high: Rgb;
  low: Rgb;
  cloud: Rgb;
  beam: Rgb;
  stars: number;
}
const NIGHT: Loft = { high: [0.05, 0.085, 0.17], low: [0.11, 0.17, 0.28], cloud: [0.34, 0.46, 0.66], beam: [0.52, 0.66, 0.92], stars: 0.8 };
export const LOFTS: Partial<Record<BiomeId, Loft>> = {
  crypts: NIGHT,
  catacombs: { high: [0.1, 0.07, 0.1], low: [0.22, 0.12, 0.1], cloud: [0.6, 0.36, 0.28], beam: [0.86, 0.6, 0.5], stars: 0.35 },
  nave: { high: [0.2, 0.2, 0.26], low: [0.5, 0.36, 0.24], cloud: [1.3, 0.94, 0.58], beam: [1.35, 0.98, 0.56], stars: 0 },
  foundry: { high: [0.14, 0.08, 0.06], low: [0.3, 0.16, 0.09], cloud: [0.8, 0.46, 0.26], beam: [1.2, 0.74, 0.4], stars: 0 },
  fungal: { high: [0.03, 0.085, 0.12], low: [0.06, 0.17, 0.2], cloud: [0.24, 0.52, 0.56], beam: [0.42, 0.86, 0.9], stars: 0.6 },
  astral: { high: [0.012, 0.01, 0.04], low: [0.05, 0.04, 0.12], cloud: [0.3, 0.2, 0.62], beam: [0.55, 0.5, 1.2], stars: 1.6 },
};
export const loftOf = (land: BiomeId): Loft => LOFTS[land] ?? NIGHT;
/** What a weather makes of the sky up there. Read out of what the shaders are told, so that both are the same. */
const CAST = { at: { clear: 0, storm: 0, ash: 0 }, clouds: (k: 'storm' | 'ash'): number => CAST.at[k] };
const SCAPE: Scape = { horizon: [0, 0, 0], zenith: [0, 0, 0], nadir: [0, 0, 0], cloud: [0, 0, 0], clouds: 0, sun: [0, 0, 0], disc: 0, stars: 0 };

/** The skies over the shafts of a place, and what every shader has to know of the shafts that are near. */
function* skylights(ctx: Building): Slices {
  const { place: p, grade: g, uniforms: u } = ctx;
  const wells = p.breaches.length ? wellsOf(p) : [];
  const [at, tops, day, sun] = [u.uWells!.value as Vector4[], u.uWellTops!.value as Vector4, u.uWellDay!.value as Vector3, u.uWellSun!.value as Vector3];
  if (!wells.length) {
    // Whatever was there in the place before is not here.
    ctx.each(() => {
      if (at[0]!.z > 0) for (const w of at) w.set(0, 0, 0, 0);
    });
    return;
  }
  const lofts = ([0, 1] as const).map((z) => loftOf(ctx.land(z)));
  const two = () => ({ value: [new Vector3(), new Vector3()] });
  const own: Uniforms = { uHigh: two(), uLow: two(), uCloudy: { value: [new Vector4(), new Vector4()] }, uStarry: { value: [0, 0] } };
  // Where no shaft is drawn it lies on the hole itself.
  const above = plain(ctx.own(discs(wells, g.tier === 'lite')), ctx.bare({ vertex: HEAVEN.vertex, fragment: HEAVEN.fragment(TONE) }, own), 0);
  ctx.add(above, { casts: false });
  yield;
  (u.uWellWay!.value as Vector3).set(-LEAN.x, 1, -LEAN.z).normalize();
  const [eye, hero] = [u.uEye!.value as Vector3, u.uHero!.value as Vector3];
  const taken = new Uint8Array(wells.length);
  ctx.each(() => {
    // Only who stands in a hall looks up through a shaft. From the open country the discs would hang in the sky beside the mountain.
    above.visible = covered(p, floor(hero.z / CELL) * p.w + floor(hero.x / CELL));
    taken.fill(0);
    let first = 0;
    for (let n = 0; n < WELLS; n++) {
      let [best, far] = [-1, 90 * 90];
      for (let i = 0; i < wells.length; i++) {
        const d = (wells[i]!.x - eye.x) ** 2 + (wells[i]!.z - eye.z) ** 2;
        if (!taken[i] && d < far) [best, far] = [i, d];
      }
      if (best < 0) {
        at[n]!.set(0, 0, 0, 0);
        continue;
      }
      taken[best] = 1;
      if (!n) first = best;
      const w = wells[best]!;
      at[n]!.set(w.x, w.z, w.r, w.y);
      tops.setComponent(n, w.top);
    }
    const cast = u.uCast!.value as Vector3;
    [CAST.at.storm, CAST.at.ash] = [cast.x, cast.y];
    for (const z of [0, 1] as const) {
      const l = lofts[z]!;
      for (const i of [0, 1, 2] as const) [SCAPE.zenith[i], SCAPE.horizon[i], SCAPE.nadir[i], SCAPE.cloud[i], SCAPE.sun[i]] = [l.high[i], l.low[i], l.low[i], l.cloud[i], l.beam[i]];
      [SCAPE.clouds, SCAPE.disc, SCAPE.stars] = [0.62, 0, l.stars];
      weathered(SCAPE, CAST);
      (own.uHigh!.value as Vector3[])[z]!.set(...SCAPE.zenith);
      (own.uLow!.value as Vector3[])[z]!.set(...SCAPE.horizon);
      (own.uCloudy!.value as Vector4[])[z]!.set(...SCAPE.cloud, SCAPE.clouds);
      (own.uStarry!.value as number[])[z] = SCAPE.stars;
      if (z !== wells[first]!.zone) continue;
      day.set(...SCAPE.horizon).addScaledVector(V.set(...SCAPE.zenith), 0.6).addScaledVector(V.set(...SCAPE.cloud), 0.35);
      sun.set(...SCAPE.sun);
    }
  });
}
BUILDERS.push(skylights);
const V = new Vector3();

/** A disc over every shaft that looks down. */
function discs(wells: readonly Well[], flat: boolean): BufferGeometry {
  const [at, zone, index]: [number[], number[], number[]] = [[], [], []];
  const sides = 12;
  for (const w of wells) {
    const base = at.length / 3;
    const [y, r] = flat ? [w.y + 1.1, w.r * 1.5 + 3] : [w.top + 0.4, w.wide * 1.7];
    at.push(w.x, y, w.z);
    zone.push(w.zone);
    for (let i = 0; i < sides; i++) {
      at.push(w.x + cos((i / sides) * PI * 2) * r, y, w.z + sin((i / sides) * PI * 2) * r);
      zone.push(w.zone);
      index.push(base, base + 1 + i, base + 1 + ((i + 1) % sides));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aZone', new BufferAttribute(new Float32Array(zone), 1));
  g.setIndex(index);
  return g;
}

/* ------------------------------------------------------------ light from the side */

/** A window that lets light in: the middle of its glass, the way into the room, how large it is, and its light. */
export interface Glass {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  wide: number;
  high: number;
  hue: Rgb;
  power: number;
  zone: 0 | 1;
  /** Height of the floor before it. */
  floor: number;
}
/** Metres into the room for every metre down. */
const INTO = 0.72;
/** Where the light of a window comes down. */
export const landsAt = (w: Glass): { x: number; y: number; z: number } => {
  const d = (w.y - w.floor) * INTO;
  return { x: w.x + w.nx * d, y: w.floor, z: w.z + w.nz * d };
};
/** Light through more windows than that in one hall is only haze. */
const PANES = 10;
/** How high the floor is two metres before a bay. */
const before = (p: Place, b: Bay): number => (p.level[floor((b.z + cos(b.turn) * 2) / CELL) * p.w + floor((b.x + sin(b.turn) * 2) / CELL)] ?? 0) * RISE;
/** The windows of the upper order with light behind them: in halls, and only on the sides from where all light comes in, not over a gallery. The others are dark glass. */
export function litWindows(p: Place): Bay[] {
  const all = new Map<number, Bay[]>();
  for (const b of p.upper) {
    if (b.kind !== 'window' || b.room < 0 || b.high - b.y > 20 || sin(b.turn) * LEAN.x + cos(b.turn) * LEAN.z < 0.05 || b.y - before(p, b) < 3.8) continue;
    const own = all.get(b.room);
    if (own) own.push(b);
    else all.set(b.room, [b]);
  }
  // Too many: every second or third along the walls, so that they stay even.
  return [...all.values()].flatMap((l) => l.filter((_, i) => i % Math.ceil(l.length / PANES) === 0));
}
/** The glass of such a bay, twice as high as wide. */
export function glassAt(p: Place, b: Bay, hue: Rgb, power: number): Glass {
  const [nx, nz] = [sin(b.turn), cos(b.turn)];
  const high = min(b.top - b.y, b.wide * 1.24);
  const y = (b.top + b.y) / 2;
  return { x: b.x, y, z: b.z, nx, nz, wide: high / 2, high, hue, power, zone: b.zone, floor: before(p, b) };
}
/** A beam and a coloured pool of light for each of them, all of it in two calls. */
export function hangLight(ctx: Building, windows: readonly Glass[]): void {
  const n = windows.length;
  if (!n) return;
  const numbers = (per: number): Float32Array => new Float32Array(n * per);
  const [from, to, own, hue, at, way, pool] = [numbers(4), numbers(4), numbers(3), numbers(3), numbers(4), numbers(4), numbers(3)];
  windows.forEach((w, i) => {
    const q = landsAt(w);
    const seed = luck(round(w.x * 4), round(w.z * 4), 61);
    from.set([w.x, w.y, w.z, w.wide * 0.5], i * 4);
    to.set([q.x, q.y, q.z, w.wide * 0.85], i * 4);
    own.set([seed, 0, 1], i * 3);
    hue.set(w.hue.map((c) => c * w.power), i * 3);
    at.set([q.x, q.y, q.z, seed], i * 4);
    way.set([w.nx, w.nz, w.wide * 0.62, w.high * 0.62], i * 4);
    pool.set(w.hue.map((c) => c * w.power), i * 3);
  });
  const put = (g: InstancedBufferGeometry, name: string, a: Float32Array, per: number): void => void g.setAttribute(name, new InstancedBufferAttribute(a, per));
  const lying = ctx.own(lattice(8, 12));
  put(lying, 'iAt', at, 4);
  put(lying, 'iWay', way, 4);
  put(lying, 'iHue', pool, 3);
  lying.instanceCount = n;
  ctx.add(plain(lying, ctx.bare(POOL, {}, { ...BRIGHTER }), 1), { casts: false, order: 1 });
  if (!ctx.grade.rays) return;
  const g = ctx.own(lattice(2, 6, true));
  put(g, 'iFrom', from, 4);
  put(g, 'iTo', to, 4);
  put(g, 'iOwn', own, 3);
  put(g, 'iHue', hue, 3);
  g.instanceCount = n;
  ctx.add(plain(g, ctx.bare({ vertex: BEAM.vertex, fragment: BEAM.fragment(TONE) }, { uGlowing: ctx.uniforms.uSpill ?? { value: 1 } }, { ...OVER, side: DoubleSide }), 6), { casts: false, order: 6 });
}
/** x from -1 to 1 and y from -1 to 1, or from 0 to 1. */
export function lattice(across: number, along: number, up = false): InstancedBufferGeometry {
  const [at, index]: [number[], number[]] = [[], []];
  for (let k = 0; k <= along; k++) for (let i = 0; i <= across; i++) {
    at.push((i / across) * 2 - 1, up ? k / along : (k / along) * 2 - 1, 0);
    if (i === across || k === along) continue;
    const a = k * (across + 1) + i;
    index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}
/** Height of the floor under a hole. */
export const floorUnder = (p: Place, b: Breach): number => p.level[floor(b.z / CELL) * p.w + floor(b.x / CELL)]! * RISE;
export const longOf = (w: Well): number => sqrt(1 + LEAN.x ** 2 + LEAN.z ** 2) * (w.top - w.y);
