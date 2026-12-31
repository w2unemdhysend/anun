import type { Slices } from '../rendering/slices';
import { AROUND, beyondOf, covered, openSea } from './beyond';
import { BiomeRegistry } from './biomes/registry';
import { hills, luck } from './chance';
import { CELL, PIT, RISE, type BiomeId, type Place } from './plan';

/**
 * The land that goes on where a place ends: it begins at the edge of what world/beyond.ts knows, at the very height the banks and cliffs have there,
 * and goes on until it has melted into the sky. Nobody ever walks there. Here stand the numbers, stage/relief/afar.ts makes shapes of them.
 */

const { min, max, abs, floor, hypot, sin, cos, PI } = Math;
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const ease = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Several sizes of hills in one, -1 to 1. */
const rolls = (x: number, z: number, n: number): number => (hills(x, z, n) * 0.57 + hills(x * 2.1 + 7, z * 2.1, n + 1) * 0.28 + hills(x * 4.3, z * 4.3 + 3, n + 2) * 0.15) * 2 - 1;
/** Crests: 1 along winding lines, 0 between them. */
const crests = (x: number, z: number, n: number): number => {
  const a = 1 - abs(hills(x, z, n) * 2 - 1);
  const b = 1 - abs(hills(x * 2.3 + 5, z * 2.3, n + 1) * 2 - 1);
  return a * a * (0.72 + 0.28 * b);
};

/** What stands out there. */
export type Thing =
  | 'fir' | 'crown' | 'snag'
  | 'house' | 'tower' | 'spire' | 'dome' | 'keep' | 'rampart' | 'span'
  | 'stack' | 'islet' | 'ice' | 'temple' | 'obelisk' | 'arch' | 'boulder' | 'ring';
export interface Afoot {
  what: Thing;
  x: number;
  y: number;
  z: number;
  /** Metres: how wide, how high. */
  wide: number;
  high: number;
  turn: number;
  own: number;
}
export interface Afar {
  readonly land: BiomeId;
  readonly zone: 0 | 1;
  /** The rectangle it lies around, in metres: a little inside of where the land beside the ways ends. */
  readonly box: { x0: number; z0: number; x1: number; z1: number };
  /** Metres it goes on for. */
  readonly reach: number;
  /** The height of the ground at a point outside of the box; NaN where there is only sky or water below. */
  high(x: number, z: number): number;
  /** The same inside of it, for all that world/beyond.ts leaves open: behind the first rows of houses, over halls. NaN where there is something else. */
  inside(x: number, z: number): number;
  /** The lowest of the ground beside the ways around a point, NaN where there is none of it. */
  near(x: number, z: number): number;
  /** Whether nothing at all lies at a point inside of the box, and nobody walks there. */
  open(x: number, z: number): boolean;
  /** Whether there is nothing but water there, inside of the box. */
  salt(x: number, z: number): boolean;
  /** Metres to where one can walk, inside of the box. */
  behind(x: number, z: number): number;
  /** The lowest that may lie over a point inside of the box: none on a way under the sky (Infinity), over its vault where it has one, anything elsewhere (-Infinity). */
  least(x: number, z: number): number;
  /** Where the water lies, NaN without any. */
  readonly sea: number;
  /** About as high as this lies what one walks on. */
  readonly base: number;
  things: Afoot[];
}

/** The ground of the far land ends so far inside of the place and lies so far under its ground there: no crack stays between them, from no side. */
export const LAP = 3;
export const DIP = 0.35;

/** Which of the two lands of a place has a far one: the one under the open sky. Of two the one the place is named after. */
export function airyOf(p: Place): { land: BiomeId; zone: 0 | 1 } | null {
  if (BiomeRegistry[p.biome].open) return { land: p.biome, zone: 0 };
  if (p.from && BiomeRegistry[p.from].open) return { land: p.from, zone: 1 };
  return null;
}

/** The heights along one side of the box, and how they look from farther away. */
interface Side {
  raw: Float32Array;
  soft: Float32Array;
  wet: Uint8Array;
}
export function* afarOf(p: Place, reach: number): Slices<Afar | null> {
  const airy = airyOf(p);
  if (!airy || reach <= 0) return null;
  const { land, zone } = airy;
  const b = beyondOf(p);
  const [x0, z0] = [LAP - AROUND, LAP - AROUND];
  const [x1, z1] = [p.w * CELL + AROUND - LAP, p.d * CELL + AROUND - LAP];
  const shore = BiomeRegistry[land].nature.shore;
  const at = (x: number, z: number): number => clamp(Math.round(z + AROUND), 0, b.d - 1) * b.w + clamp(Math.round(x + AROUND), 0, b.w - 1);
  const { rim } = BiomeRegistry[land];
  /** What lies there where nobody has thought of anything: the ground the houses stand on, the mountain that is over a hall. */
  const under = (e: number): number => {
    const c = b.cell[e]!;
    if (c < 0) return rim === 'abyss' || shore ? NaN : 0;
    if (!BiomeRegistry[p.zone[c] && p.from ? p.from : p.biome].open) {
      const [x, z] = [(e % b.w) - AROUND, floor(e / b.w) - AROUND];
      return p.high[c]! + 6.5 + 1.5 * hills(x * 0.12, z * 0.12, 608);
    }
    return shore ? NaN : p.level[c]! * RISE - 0.3;
  };
  const side = (n: number, spot: (i: number) => [number, number]): Side => {
    const s: Side = { raw: new Float32Array(n + 1), soft: new Float32Array(n + 1), wet: new Uint8Array(n + 1) };
    for (let i = 0; i <= n; i++) {
      const e = at(...spot(i));
      const h = b.high[e]!;
      const o = h === h ? h : under(e);
      s.raw[i] = o === o ? o : 0;
      s.wet[i] = o !== o && shore ? 1 : 0;
    }
    // What one sees from afar is the middle of twenty metres.
    for (let i = 0; i <= n; i++) {
      let [sum, much] = [0, 0];
      for (let q = -10; q <= 10; q += 2) {
        const o = clamp(i + q, 0, n);
        if (s.wet[o]) continue;
        sum += s.raw[o]!;
        much++;
      }
      s.soft[i] = much ? sum / much : s.raw[i]!;
    }
    return s;
  };
  const [long, deep] = [x1 - x0, z1 - z0];
  const sides = [side(long, (i) => [x0 + i, z0]), side(long, (i) => [x0 + i, z1]), side(deep, (i) => [x0, z0 + i]), side(deep, (i) => [x1, z0 + i])] as const;
  const seed = p.seed % 997;

  /* ---- the sea */
  const away = shore && p.sea >= 0 ? { x: [0, 1, 0, -1][p.sea]!, z: [-1, 0, 1, 0][p.sea]! } : null;
  let sea = NaN;
  if (shore) {
    // As high as the open sea of the place (stage/liquid.ts).
    for (let c = 0; c < p.kind.length; c++) if (p.kind[c] === PIT && p.room[c]! < 0) sea = Number.isNaN(sea) ? p.level[c]! * RISE + 0.13 : min(sea, p.level[c]! * RISE + 0.13);
    if (sea !== sea) sea = 0.13;
  }
  /** Where the coast meets the box on the two sides beside the sea: metres along the way out to it. */
  const coast: [number, number] = [0, 0];
  if (away) {
    const along = away.x ? [sides[0], sides[1]] : [sides[2], sides[3]];
    along.forEach((s, q) => {
      const n = s.raw.length - 1;
      const back = (away.x || away.z) < 0;
      let i = 0;
      // From the land towards the sea.
      while (i < n && !s.wet[back ? n - i : i]) i++;
      const spot = (back ? n - i : i) + (away.x ? x0 : z0);
      coast[q as 0 | 1] = spot * (back ? -1 : 1);
    });
  }

  const shape = SHAPES[land];
  const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  // One thing in every land is higher than all others.
  const g = seed * 2.3;
  const t = min(long / 2 / max(abs(cos(g)), 1e-6), deep / 2 / max(abs(sin(g)), 1e-6)) + reach * 0.4;
  const [px, pz] = [mx + cos(g) * t, mz + sin(g) * t];
  const base = [...p.level].reduce((sum, l, c) => sum + (p.kind[c] ? l : 0), 0) / max(1, p.kind.reduce((n, k) => n + (k ? 1 : 0), 0)) * RISE;
  const high = (x: number, z: number): number => {
    const [cx, cz] = [clamp(x, x0, x1), clamp(z, z0, z1)];
    const d = hypot(x - cx, z - cz);
    let edge: number;
    let far: number;
    let wet = false;
    {
      // The nearest side, and in the corners beyond it both.
      const [nx, nz] = [x < x0 ? 2 : x > x1 ? 3 : -1, z < z0 ? 0 : z > z1 ? 1 : -1];
      const on = (s: Side, t: number): [number, number, boolean] => {
        const i = clamp(Math.round(t), 0, s.raw.length - 1);
        return [s.raw[i]!, s.soft[i]!, s.wet[i] === 1];
      };
      let s: [number, number, boolean];
      if (nz >= 0) s = on(sides[nz as 0 | 1], cx - x0);
      else if (nx >= 0) s = on(sides[nx as 2 | 3], cz - z0);
      else {
        // Inside of the box: whichever side is nearer.
        const ways = [z - z0, z1 - z, x - x0, x1 - x];
        const q = ways.indexOf(min(...ways));
        s = on(sides[q]!, q < 2 ? cx - x0 : cz - z0);
      }
      [edge, far, wet] = s;
    }
    let h = mix(edge, far, ease(2, 14, d));
    const ground = shape ? shape(x, z, d, seed, reach, hypot(x - px, z - pz)) : 0;
    if (away) {
      const out = away.x ? x * away.x : z * away.z;
      const left = away.x ? z < (z0 + z1) / 2 : x < (x0 + x1) / 2;
      const beside = away.x ? max(z0 - z, z - z1, 0) : max(x0 - x, x - x1, 0);
      // The coast goes on from where it leaves the place, with bays and headlands.
      const line = coast[left ? 0 : 1] + ease(4, 60, beside) * (rolls((away.x ? z : x) * 0.012, 3.3, seed + 31) * 46 + (left ? 16 : -10));
      const land = line - out;
      if (wet && beside < 2) return NaN;
      if (land < -9) return NaN;
      const cliff = ease(-7, 5 + 5 * hills(x * 0.06, z * 0.06, seed + 33), land);
      return mix(sea - 5, mix(h, far + ground, ease(3, 34, d)), cliff);
    }
    h = mix(h, far + ground, ease(3, 34, d));
    return h;
  };
  const inside = (x: number, z: number): number => {
    if (rim === 'abyss') return NaN;
    const e = at(x, z);
    const h = b.high[e]!;
    // Under what is there already it goes on for a bit.
    return h === h ? h - 0.6 : under(e);
  };
  const a: Afar = { land, zone, box: { x0, z0, x1, z1 }, reach, high: rim === 'abyss' ? () => NaN : high, inside, near: (x, z) => {
      const e = clamp(floor(z + AROUND), 0, b.d - 2) * b.w + clamp(floor(x + AROUND), 0, b.w - 2);
      let low = Infinity;
      for (const h of [b.high[e]!, b.high[e + 1]!, b.high[e + b.w]!, b.high[e + b.w + 1]!]) if (h < low) low = h;
      return low < Infinity ? low : NaN;
    }, open: (x, z) => {
      const e = at(x, z);
      const c = b.cell[e]!;
      const hall = c >= 0 && !BiomeRegistry[p.zone[c] && p.from ? p.from : p.biome].open;
      return b.high[e] !== b.high[e] && (hall || b.far[e]! > 1.4);
    }, salt: (x, z) => shore === true && openSea(p, x, z, sea), behind: (x, z) => b.far[at(x, z)]!, least: (x, z) => {
      const e = at(x, z);
      const c = b.cell[e]!;
      // The walls beside a way are part of it.
      return c < 0 || b.far[e]! > 1.6 ? -Infinity : covered(p, c) ? p.high[c]! + 1.2 : Infinity;
    }, sea, base, things: [] };
  yield;
  a.things = yield* strewn(a, seed, away, coast, [px, pz]);
  return a;
}

/* ------------------------------------------------------------ how each land lies */

/** `peak`: metres to the one thing that is higher than everything else. */
type Shape = (x: number, z: number, d: number, seed: number, reach: number, peak: number) => number;
/** Metres above the ground at the edge of the place. The heights grow with the way there: only so does anything look over what is near. */
const SHAPES: Partial<Record<BiomeId, Shape>> = {
  pinewood: (x, z, d, s, r) => rolls(x * 0.017, z * 0.017, s + 1) * (3 + d * 0.06) + d * 0.075 + ease(0.22, 0.75, d / r) * (62 * crests(x * 0.0085, z * 0.0085, s + 5) + 12) * (r / 300),
  jungle: (x, z, d, s, r) => {
    // Hills like teeth, with green all over them.
    const t = ease(0.56, 0.86, hills(x * 0.021, z * 0.021, s + 5));
    return rolls(x * 0.02, z * 0.02, s + 1) * (2 + d * 0.03) + d * 0.02 + t * ease(16, 120, d) * (26 + 44 * hills(x * 0.009, z * 0.009, s + 8)) * (0.4 + 0.6 * (r / 300));
  },
  ashwood: (x, z, d, s, r, peak) => {
    const near = rolls(x * 0.019, z * 0.019, s + 1) * (2.5 + d * 0.045) + d * 0.045;
    // One mountain has blown its top off.
    const m = peak / (r * 0.36);
    const cone = max(0, 1 - m) ** 1.35 * 118 * (r / 300);
    const top = 58 * (r / 300);
    return near + (cone > top ? top - (cone - top) * 0.7 : cone) + ease(0.4, 0.9, d / r) * 24 * crests(x * 0.011, z * 0.011, s + 5);
  },
  citadel: (x, z, d, s, r, peak) => {
    // The town climbs up to the castle on its hill.
    const hill = ease(1, 0.12, peak / (r * 0.36)) * 46 * (r / 300);
    return floor((hill + ease(20, 170, d) * 9 + rolls(x * 0.013, z * 0.013, s + 1) * 5 * ease(10, 60, d)) / 2.4) * 2.4;
  },
  canals: (x, z, d, s) => rolls(x * 0.011, z * 0.011, s + 1) * 1.4 * ease(20, 80, d) + ease(60, 240, d) * 6,
  coast: (x, z, d, s, r) => rolls(x * 0.02, z * 0.02, s + 1) * (2 + d * 0.035) + d * 0.05 + ease(0.3, 0.8, d / r) * 34 * crests(x * 0.009, z * 0.009, s + 5) * (r / 300),
  dunes: (x, z, d, s, r) => {
    // The wind blows from one side: long backs, short steep fronts.
    const wave = (u: number): number => {
      const t = u - floor(u);
      return t < 0.72 ? ease(0, 1, t / 0.72) : 1 - ease(0, 1, (t - 0.72) / 0.28);
    };
    const u = x * 0.8 + z * 0.6 + rolls(x * 0.012, z * 0.012, s + 1) * 26;
    const sand = wave(u / 47) * (3 + d * 0.045) * (0.5 + hills(x * 0.02, z * 0.02, s + 3)) + wave(u / 19 + 0.3) * 1.3;
    const m = ease(0.63, 0.7, hills(x * 0.0125 + 4, z * 0.0125, s + 5)) * ease(50, 110, d);
    return sand + d * 0.02 + m * (24 + 26 * hills(floor(x * 0.0125 + 4) * 1.7, floor(z * 0.0125) * 2.3, s + 8)) * (r / 300);
  },
  glacier: (x, z, d, s, r) => {
    // Ice breaks in steps.
    const broken = floor((hills(x * 0.024, z * 0.024, s + 1) * 1.1 + hills(x * 0.09, z * 0.09, s + 2) * 0.35) * 5) / 5;
    return broken * (7 + d * 0.07) - 3 + d * 0.05 + ease(0.25, 0.85, d / r) * 86 * crests(x * 0.0095, z * 0.0095, s + 5) * (r / 300);
  },
};

/* ------------------------------------------------------------ what stands there */

/** Goes over the land outside in growing steps: near ones close together, far ones apart. */
function* spots(a: Afar, seed: number, first: number, grow: number, from = 0): Generator<{ x: number; z: number; d: number; step: number; n: number }> {
  const { x0, z0, x1, z1 } = a.box;
  let n = 0;
  for (let d = from, step = first; d < a.reach; d += step) {
    step = first + d * grow;
    const [w, h] = [x1 - x0, z1 - z0];
    const round = 2 * (w + h) + 2 * PI * d;
    const many = floor(round / step);
    for (let i = 0; i < many; i++, n++) {
      let t = ((i + luck(i, n, seed)) / many) * round;
      const e = d + luck(n, i, seed + 1) * step;
      const arc = (PI / 2) * d;
      let [x, z] = [0, 0];
      // Along the four sides, and around the corners between them.
      const legs = [w, arc, h, arc, w, arc, h, arc];
      let leg = 0;
      while (leg < 7 && t > legs[leg]!) t -= legs[leg++]!;
      const turn = (cx: number, cz: number, from: number): void => {
        const g = from + (d > 0 ? t / d : 0);
        [x, z] = [cx + cos(g) * e, cz + sin(g) * e];
      };
      if (leg === 0) [x, z] = [x0 + t, z0 - e];
      else if (leg === 1) turn(x1, z0, -PI / 2);
      else if (leg === 2) [x, z] = [x1 + e, z0 + t];
      else if (leg === 3) turn(x1, z1, 0);
      else if (leg === 4) [x, z] = [x1 - t, z1 + e];
      else if (leg === 5) turn(x0, z1, PI / 2);
      else if (leg === 6) [x, z] = [x0 - e, z1 - t];
      else turn(x0, z0, PI);
      yield { x, z, d: e, step, n };
    }
  }
}

function* strewn(a: Afar, seed: number, away: { x: number; z: number } | null, coast: readonly [number, number], peak: readonly [number, number]): Slices<Afoot[]> {
  const out: Afoot[] = [];
  const { box, reach } = a;
  const steep = (x: number, z: number): number => {
    const h = a.high(x, z);
    return max(abs(a.high(x + 3, z) - h), abs(a.high(x, z + 3) - h)) / 3;
  };
  const put = (what: Thing, x: number, z: number, wide: number, high: number, n: number, y = a.high(x, z), turn = luck(n, 5, seed) * PI * 2): void => {
    if (y === y) out.push({ what, x, y, z, wide, high, turn, own: luck(n, 9, seed) });
  };
  const [mx, mz] = [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2];
  /** A point so many metres outside in a direction. */
  const toward = (g: number, d: number): [number, number] => {
    const [u, v] = [cos(g), sin(g)];
    const t = min(u ? ((u > 0 ? box.x1 : box.x0) - mx) / u : Infinity, v ? ((v > 0 ? box.z1 : box.z0) - mz) / v : Infinity);
    return [mx + u * (t + d), mz + v * (t + d)];
  };
  const wood = function* (what: Thing, first: number, grow: number, wide: readonly [number, number], high: readonly [number, number], least: number, top = Infinity): Slices {
    for (const q of spots(a, seed + 71, first, grow)) {
      if (q.n % 160 === 159) yield;
      if (hills(q.x * 0.016, q.z * 0.016, seed + 41) < least - 0.2 * ease(0, 40, 40 - q.d)) continue;
      const y = a.high(q.x, q.z);
      const s = steep(q.x, q.z);
      if (y !== y || (a.sea === a.sea && y < a.sea + 2) || y > top || s > 0.95) continue;
      const k = luck(q.n, 3, seed);
      // Far away one of them stands for a few.
      const grown = 1 + ease(60, 260, q.d) * 0.7;
      put(what, q.x, q.z, mix(wide[0], wide[1], k) * grown, mix(high[0], high[1], k) * (1 + ease(60, 260, q.d) * 0.25), q.n, y - 0.3 - s * min(6, 1.3 + q.d * 0.035));
    }
  };
  switch (a.land) {
    case 'pinewood': {
      yield* wood('fir', 5.2, 0.052, [2.6, 4.4], [9, 19], 0.2, a.high(...toward(0, 2)) + 62 * (reach / 300));
      const [x, z] = toward(seed * 1.3, reach * 0.42);
      put('keep', x, z, 15, 26, 1);
      break;
    }
    case 'jungle': {
      yield* wood('crown', 6.6, 0.056, [8, 15], [8, 15], 0.06);
      for (let q = 0; q < 3; q++) {
        const [x, z] = toward(seed * 0.9 + q * 2.2, reach * (0.28 + 0.13 * q));
        put('temple', x, z, 26 + 8 * q, 22 + 10 * q, 11 + q, a.high(x, z) - 2, q * 0.6);
      }
      break;
    }
    case 'ashwood': {
      yield* wood('snag', 5.6, 0.055, [1.3, 2.6], [8, 17], 0.24);
      const [x, z] = toward(seed * 2.1 + 2, reach * 0.3);
      put('keep', x, z, 13, 21, 1);
      break;
    }
    case 'citadel': case 'canals': yield* town(a, seed, put, toward, peak); break;
    case 'coast': {
      yield* wood('boulder', 11, 0.09, [1.5, 5], [1, 4], 0.45);
      if (away) {
        // Stacks before the coast, and one far out with what is left of a tower on it.
        const [ax, az] = [away.x, away.z];
        const rim = ax ? (ax > 0 ? box.x1 : -box.x0) : az > 0 ? box.z1 : -box.z0;
        for (let q = 0; q < 26; q++) {
          const s = (luck(q, 1, seed) - 0.5) * ((ax ? box.z1 - box.z0 : box.x1 - box.x0) + reach * 0.45) + (ax ? mz : mx);
          const o = max(rim, q & 1 ? coast[0] : coast[1]) + 12 + luck(q, 2, seed) ** 1.8 * reach * 0.5;
          const big = 0.5 + luck(q, 3, seed);
          put('stack', ax ? o * ax : s, ax ? s : o * az, (5 + o * 0.03) * big, (12 + 20 * luck(q, 4, seed)) * (0.7 + big * 0.5), 100 + q, a.sea - 4);
        }
        const o = rim + reach * 0.36;
        const s = (ax ? mz : mx) + (luck(1, 7, seed) - 0.5) * 60;
        put('stack', ax ? o * ax : s, ax ? s : o * az, 17, 17, 140, a.sea - 4);
        put('tower', ax ? o * ax : s, ax ? s : o * az, 7, 27, 141, a.sea + 12);
      }
      break;
    }
    case 'dunes': {
      for (let q = 0; q < 9; q++) {
        const [x, z] = toward(seed * 0.7 + q * 2.4, 14 + luck(q, 1, seed) * reach * 0.55);
        put('obelisk', x, z, 2.4 + 2 * luck(q, 2, seed), 13 + 16 * luck(q, 3, seed), 20 + q, a.high(x, z) - 2);
      }
      for (let q = 0; q < 4; q++) {
        const [x, z] = toward(seed * 1.9 + q * 1.7, 30 + q * reach * 0.13);
        put('arch', x, z, 16 + 7 * q, 17 + 8 * q, 40 + q, a.high(x, z) - 5 - q * 2);
      }
      for (let q = 0; q < 3; q++) {
        const [x, z] = toward(seed * 1.1 + 1 + q * 0.5, reach * (0.36 + 0.14 * q));
        put('temple', x, z, 40 + 16 * q, 34 + 16 * q, 60 + q, a.high(x, z) - 6, 0.3);
      }
      yield* wood('boulder', 12, 0.09, [1.2, 4.5], [0.8, 3], 0.6);
      break;
    }
    case 'glacier': {
      for (const q of spots(a, seed + 71, 9, 0.075)) {
        if (q.n % 200 === 199) yield;
        const k = hills(q.x * 0.024, q.z * 0.024, seed + 43);
        if (k < 0.52) continue;
        put('ice', q.x, q.z, (2.5 + q.d * 0.022) * (0.6 + luck(q.n, 1, seed)), (5 + q.d * 0.075) * (0.45 + (k - 0.5) * 2.4), q.n, a.high(q.x, q.z) - 1.5);
      }
      const [x, z] = toward(seed * 1.3, reach * 0.34);
      put('arch', x, z, 30, 32, 3, a.high(x, z) - 5);
      break;
    }
    case 'astral': {
      const { base } = a;
      for (const q of spots(a, seed + 71, 26, 0.2, 6)) {
        if (luck(q.n, 1, seed) < 0.38) continue;
        const w = (6 + q.d * 0.075) * (0.55 + luck(q.n, 2, seed));
        const y = base + (luck(q.n, 3, seed) - 0.52) * (14 + q.d * 0.42);
        put('islet', q.x, q.z, w, w * (0.9 + luck(q.n, 4, seed)), q.n, y);
        const k = luck(q.n, 6, seed);
        if (k < 0.28) put('tower', q.x, q.z, w * 0.34, w * (0.9 + k * 2), q.n + 1, y - 0.6);
        else if (k < 0.46) put('arch', q.x, q.z, w * 0.9, w * 0.9, q.n + 2, y - 0.8);
        else if (k < 0.6) put('obelisk', q.x, q.z, w * 0.13, w * 0.9, q.n + 3, y - 0.5);
      }
      // The largest carries what is left of a whole castle, and something round hangs over it.
      const [x, z] = toward(seed * 1.3, reach * 0.4);
      put('islet', x, z, 44, 62, 1, base + 14);
      put('keep', x, z, 25, 40, 2, base + 13);
      put('ring', x, z, 74, 74, 3, base + 40);
      break;
    }
  }
  return out;
}

function* town(a: Afar, seed: number, put: (what: Thing, x: number, z: number, wide: number, high: number, n: number, y?: number, turn?: number) => void, toward: (g: number, d: number) => [number, number], [mx, mz]: readonly [number, number]): Slices {
  const wet = a.land === 'canals';
  const { reach } = a;
  // Streets run through between blocks that all lie the same way.
  const grid = wet ? 15 : 13;
  const { x0, z0, x1, z1 } = a.box;
  for (let k = floor((z0 - reach) / grid); k <= (z1 + reach) / grid; k++) {
    if (k % 3 === 0) yield;
    for (let i = floor((x0 - reach) / grid); i <= (x1 + reach) / grid; i++) {
      const [x, z] = [(i + 0.5) * grid, (k + 0.5) * grid];
      const d = hypot(x - clamp(x, x0, x1), z - clamp(z, z0, z1));
      // The first rows of houses are those of the place itself (stage/build.ts).
      if (d > reach || (d < 1 && a.behind(x, z) < 27)) continue;
      const n = i * 977 + k * 131 + 5000;
      const u = luck(i, k, seed + 5);
      // Farther out they stand farther apart, and at last there are only a few.
      if (u > 0.93 - ease(0.35, 1, d / reach) * 0.55) continue;
      const y = d < 1 ? a.inside(x, z) : a.high(x, z);
      if (y !== y) continue;
      const tall = luck(i, k, seed + 6);
      const turn = (luck(i, k, seed + 7) > 0.5 ? PI / 2 : 0) + (luck(i, k, seed + 8) - 0.5) * 0.12;
      if (tall > (wet ? 0.965 : 0.94)) put(wet && u > 0.4 ? 'spire' : 'tower', x, z, 5.4 + u * 2, 22 + 18 * u + d * 0.04, n, y - 1, turn);
      else {
        put('house', x + (u - 0.5) * 2, z, grid * (0.62 + 0.16 * u), 6.5 + 7.5 * tall + d * 0.012, n, y - 1, turn);
        if (d > 1 && d < 70 && u > 0.35) put('house', x + 4.4, z + (tall - 0.5) * 4, grid * 0.42, 5 + 5 * u, n + 1, y - 1, turn + PI / 2);
      }
    }
  }
  if (wet) {
    for (let q = 0; q < 3; q++) {
      const [x, z] = toward(seed * 1.3 + q * 2.1, reach * (0.24 + q * 0.12));
      put('dome', x, z, 19 + 5 * q, 34 + 8 * q, 900 + q);
      put('spire', x + 22, z + 6, 7, 52 + 9 * q, 910 + q);
    }
    // Water once came into the town over these.
    const g = seed * 0.8 + 1;
    const [sx, sz] = toward(g, reach * 0.3);
    for (let q = -6; q <= 6; q++) put('span', sx - sin(g) * q * 19, sz + cos(g) * q * 19, 19, 27, 930 + q, a.high(sx, sz) - 1, g + PI / 2);
    return;
  }
  // The castle on its hill, and the wall around it.
  const big = reach / 300;
  put('keep', mx, mz, 34 * big, 62 * big, 901);
  for (let q = 0; q < 10; q++) {
    const g = (q / 10) * PI * 2;
    const [x, z] = [mx + cos(g) * 44 * big, mz + sin(g) * 44 * big];
    put('rampart', x, z, 28.6 * big, 15 * big, 910 + q, a.high(x, z) - 6, g + PI / 2);
  }
  for (let q = 0; q < 2; q++) {
    const [x, z] = toward(seed * 1.3 + 2 + q * 2.4, reach * (0.2 + q * 0.1));
    put('dome', x, z, 17 + 4 * q, 31 + 6 * q, 940 + q);
  }
}
