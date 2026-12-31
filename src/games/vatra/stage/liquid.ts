import { dice } from '../audio/dice';
import { LEAN } from '../rendering/skylightParallax';
import type { Slices } from '../rendering/slices';
import { BiomeRegistry } from '../world/biomes/registry';
import { openSea } from '../world/beyond';
import { cellAt, floorAt, pitAt, wallAt } from '../world/ground';
import { CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, VOID, type BiomeId, type Place, type Spot } from '../world/plan';
import { LOOKS, sunWay } from './looks';
import { crownAt } from './relief/bays';
import { isOpen, landOf, pick, roofed, SEA, type Rims } from './rims';

/**
 * Where lava and water lie in a place, reckoned once while it is loaded. The shaders read it as one picture: so waves know how
 * far the beach is, foam finds every pillar, and stone knows how near the fire is.
 */

/** What lies in a cell. The last number of a point says it: below zero lava, else how open the water is. */
export const KIND = { lava: -1, pool: 0.15, flood: 0.35, canal: 0.5, sea: 1 } as const;
/** Cells beyond the map that are known, too. */
export const EDGE = 5;
/** Nothing knows about a shore farther away than that, in metres. */
export const FAR = 24;
/** How high water stands above the ground of its cell, and how far below the rim it lies in a canal. */
export const ANKLE = 0.13;
const SUNK = 0.42;
/** How far above the bottom of its pit lava stands, and where the thick of the fog begins in one without lava. */
export const MOLTEN = 0.9;
const THICK = 0.7;

/** A sheet of water: the middle of its upper edge, which way it falls away from the wall, how wide it is, and where it lands. */
export interface Fall extends Spot {
  nx: number;
  nz: number;
  wide: number;
  foot: number;
  /** It ends in fog and not in water. */
  lost: boolean;
  seed: number;
  zone: 0 | 1;
}
/** Light through a gap: from where to where, how wide above and below. */
export interface Shaft {
  from: Spot;
  to: Spot;
  wide: number;
  open: number;
  seed: number;
  zone: 0 | 1;
  /** Leaves above break it into thin ones. */
  leaves: boolean;
  /** It comes down through a hole in a vault. */
  hole?: true;
}
/** Where something rises: smoke and embers from fire, spray from water, fog from the ground. */
export type Rises = 'smoke' | 'ember' | 'spray' | 'fog';
export interface Vent extends Spot {
  what: Rises;
  r: number;
  high: number;
  seed: number;
  zone: 0 | 1;
}
export interface Liquids {
  /** The corner of the picture in metres, its size in points, and metres from point to point. */
  x: number;
  z: number;
  w: number;
  d: number;
  step: number;
  /** Metres to the edge (above zero within), height of the surface, the same without counting pillars, and what it is. */
  data: Float32Array;
  /** Five numbers a tile of four metres: its middle (x, z), the height, the land, and what lies there. */
  tiles: Record<'lava' | 'still' | 'sea' | 'deep', number[]>;
  falls: Fall[];
  shafts: Shaft[];
  vents: Vent[];
  /** Which way the waves run, towards the land. */
  shore: { x: number; z: number };
}

const { floor, hypot, min, max, sqrt, sin, abs } = Math;
/** The cells around one: first those at its corners. */
const ROUND = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [-1, 0], [1, 0], [0, 1]] as const;

/** `much`: how much of what is only there to be looked at. */
export function* liquidOf(p: Place, rims: Rims, o: { step?: number; much?: number } = {}): Slices<Liquids> {
  const step = o.step ?? 0.5;
  const much = o.much ?? 1;
  const [cw, cd] = [p.w + EDGE * 2, p.d + EDGE * 2];
  const what = new Float32Array(cw * cd);
  const high = new Float32Array(cw * cd).fill(NaN);
  /** Wet all over, and not only within a circle. */
  const full = new Uint8Array(cw * cd);
  const at = (i: number, k: number): number => (k + EDGE) * cw + i + EDGE;
  const shore = shoreOf(p);

  /* ---- cells */
  for (let k = 0; k < p.d; k++)
    for (let i = 0; i < p.w; i++) {
      const c = k * p.w + i;
      if (p.kind[c] !== PIT) continue;
      const land = landOf(p, c);
      const q = at(i, k);
      if (land.pit === 'lava' || molten(land.id)) [what[q], high[q], full[q]] = [KIND.lava, brimOf(p, c), 1];
      else if (land.pit === 'deep') [what[q], high[q], full[q]] = [land.nature.shore ? KIND.sea : KIND.canal, brimOf(p, c), 1];
    }
  const round = p.water.filter((w) => w.r > 0);
  for (const w of p.water) {
    if (w.r) continue;
    for (let k = floor((w.z - w.d / 2 + 0.1) / CELL); k <= floor((w.z + w.d / 2 - 0.1) / CELL); k++)
      for (let i = floor((w.x - w.w / 2 + 0.1) / CELL); i <= floor((w.x + w.w / 2 - 0.1) / CELL); i++) {
        const c = k * p.w + i;
        if (!isOpen(p, i, k) || (p.kind[c] !== FLOOR && p.kind[c] !== RAMP) || abs(p.level[c]! * RISE - w.y) > 0.3) continue;
        const q = at(i, k);
        [what[q], high[q], full[q]] = [landOf(p, c).nature.shore ? KIND.sea : KIND.flood, w.y + ANKLE, 1];
      }
  }
  for (let k = -EDGE; k < p.d + EDGE; k++)
    for (let i = -EDGE; i < p.w + EDGE; i++) {
      const e = rims.at(i, k);
      if (e >= 0 && rims.style[e] === SEA && rims.ring[e]! > 0) [what[at(i, k)], high[at(i, k)], full[at(i, k)]] = [KIND.sea, rims.base[e]! + ANKLE, 1];
    }
  // Farther out lies the open sea (stage/relief/afar.ts). It needs no tiles, but the picture has to know it, or the waves would take the end of the tiles for a beach.
  const open = new Uint8Array(cw * cd);
  const fades = new Float32Array(cw * cd);
  if (shored(p)) {
    let sea = NaN;
    for (let q = 0; q < what.length; q++) if (what[q] === KIND.sea && !(high[q]! >= sea)) sea = high[q]!;
    for (let k = -EDGE; k < p.d + EDGE; k++) {
      for (let i = -EDGE; i < p.w + EDGE; i++) {
        const [q, e] = [at(i, k), rims.at(i, k)];
        const ring = e >= 0 && rims.style[e] === SEA ? rims.ring[e]! : 0;
        const goes = !isOpen(p, i, k) && openSea(p, (i + 0.5) * CELL, (k + 0.5) * CELL, sea);
        if (!full[q] && goes && !(e >= 0 && rims.ring[e]! > 0)) [what[q], high[q], full[q], open[q]] = [KIND.sea, sea, 1, 1];
        const rim = 3 - min(i + EDGE, k + EDGE, p.w + EDGE - 1 - i, p.d + EDGE - 1 - k);
        // Only where it does go on with it.
        if (what[q] === KIND.sea && goes) fades[q] = open[q] ? 1 : max(0, min(1, max((ring - 6) / 4, ring ? rim / 3 : 0)));
      }
      if (k % 6 === 5) yield;
    }
  }
  // Water in a canal that meets shallow water is one with it, and so is the sea.
  for (let again = true; again; ) {
    again = false;
    yield;
    for (let k = -EDGE; k < p.d + EDGE; k++)
      for (let i = -EDGE; i < p.w + EDGE; i++) {
        const q = at(i, k);
        if (what[q]! < KIND.canal) continue;
        for (let dir = 0; dir < 4; dir++) {
          const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
          if (a < -EDGE || b < -EDGE || a >= p.w + EDGE || b >= p.d + EDGE) continue;
          const n = at(a, b);
          if (what[n]! > 0 && high[n]! > high[q]! && high[n]! - high[q]! < 0.7) {
            high[q] = high[n]!;
            again = true;
          }
        }
      }
  }
  yield;

  /* ---- tiles */
  const tiles: Liquids['tiles'] = { lava: [], still: [], sea: [], deep: [] };
  const zoneAt = (i: number, k: number): 0 | 1 => {
    const e = rims.at(i, k);
    const z = isOpen(p, i, k) ? p.zone[k * p.w + i] : e >= 0 ? rims.zone[e] : 0;
    return p.from && z === 1 ? 1 : 0;
  };
  const lay = (list: number[], i: number, k: number, y: number, kind: number): void => void list.push((i + 0.5) * CELL, (k + 0.5) * CELL, y, zoneAt(i, k), kind);
  for (let k = -EDGE; k < p.d + EDGE; k++)
    for (let i = -EDGE; i < p.w + EDGE; i++) {
      if (i === -EDGE && (k & 7) === 7) yield;
      const q = at(i, k);
      if (open[q]) continue;
      let [kind, y] = [what[q]!, high[q]!];
      if (!full[q]) {
        // One cell more: beneath the ragged foot of a wall, and up the beach as far as waves run.
        // The last one counts: those it has a side with lie nearer than those at its corners.
        kind = 0;
        for (const [a, b] of ROUND) {
          const [m, n] = [i + a, k + b];
          if (m < -EDGE || n < -EDGE || m >= p.w + EDGE || n >= p.d + EDGE || !full[at(m, n)] || open[at(m, n)]) continue;
          const t = what[at(m, n)]!;
          // A lower floor beside it would lie under it.
          if (isOpen(p, i, k) && p.level[k * p.w + i]! * RISE < high[at(m, n)]! - (t === KIND.sea ? 0.2 : -0.1)) continue;
          [kind, y] = [t, high[at(m, n)]!];
        }
        if (!kind) continue;
      }
      if (kind === KIND.lava) lay(tiles.lava, i, k, y, kind);
      else lay(kind === KIND.sea ? tiles.sea : tiles.still, i, k, y, kind);
    }
  const pooled = new Set<number>();
  for (const w of round)
    for (let k = floor((w.z - w.r - 0.8) / CELL); k <= floor((w.z + w.r + 0.8) / CELL); k++)
      for (let i = floor((w.x - w.r - 0.8) / CELL); i <= floor((w.x + w.r + 0.8) / CELL); i++) {
        const c = k * p.w + i;
        if (!isOpen(p, i, k) || (p.kind[c] !== FLOOR && p.kind[c] !== RAMP) || abs(p.level[c]! * RISE - w.y) > 0.3 || full[at(i, k)] || pooled.has(c)) continue;
        pooled.add(c);
        lay(tiles.still, i, k, w.y + ANKLE, KIND.pool);
        [what[at(i, k)], high[at(i, k)]] = [KIND.pool, w.y + ANKLE];
      }
  const chasm = (i: number, k: number): boolean => i >= 0 && k >= 0 && i < p.w && k < p.d && p.kind[k * p.w + i] === PIT && landOf(p, k * p.w + i).pit === 'chasm' && !full[at(i, k)];
  for (let k = -1; k <= p.d; k++)
    for (let i = -1; i <= p.w; i++) {
      // Its rim wanders over the cells beside it, and the rock has cracks: one cell more, as with water.
      const highs = new Set<number>();
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const c = (k + b) * p.w + i + a;
        if (!chasm(i + a, k + b)) continue;
        const y = brimOf(p, c);
        if (a || b ? !chasm(i, k) && !(isOpen(p, i, k) && p.level[k * p.w + i]! * RISE < y + 0.5) : true) highs.add(y);
      }
      for (const y of highs) lay(tiles.deep, i, k, y, 0);
    }
  yield;

  /* ---- every point */
  const per = CELL / step;
  const [w, d] = [cw * per, cd * per];
  const [x0, z0] = [-EDGE * CELL, -EDGE * CELL];
  const inside = new Uint8Array(w * d);
  /** Which cell a point belongs to: rooms grow into the rock, and rims wander. */
  const mine = new Int32Array(w * d);
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < w; i++) {
      const [x, z] = [x0 + (i + 0.5) * step, z0 + (k + 0.5) * step];
      const grid = floor(k / per) * cw + floor(i / per);
      const c = cellAt(p, x, z);
      const q = c < 0 ? grid : at(c % p.w, floor(c / p.w));
      mine[k * w + i] = q;
      // Where the ground rises out of the water it is dry.
      inside[k * w + i] = c < 0 ? (isOpen(p, floor(x / CELL), floor(z / CELL)) ? 0 : full[q]!) : full[q] && (p.kind[c] === PIT || floorAt(p, x, z) < high[q]! - 0.01) ? 1 : 0;
    }
    if (k % 5 === 4) yield;
  }
  const data = new Float32Array(w * d * 4);
  const [out, within] = [yield* far(inside, 1, w, d), yield* far(inside, 0, w, d)];
  const way = new Float32Array(w * d);
  yield;
  for (let c = 0; c < way.length; c++) way[c] = max(-FAR, min(FAR, inside[c] ? sqrt(within[c]!) * step - step / 2 : step / 2 - sqrt(out[c]!) * step));
  yield* soften(way, w);
  // What the next wet cell is like, for everybody who stands beside it.
  yield* spread(what, high, cw, cd);
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < w; i++) {
      const c = k * w + i;
      const q = mine[c]!;
      let s = way[c]!;
      if (abs(s) < 3.6) {
        // Walls and rims are known better than that.
        const [x, z] = [x0 + (i + 0.5) * step, z0 + (k + 0.5) * step];
        const [wall, rim] = [wallAt(p, x, z), -pitAt(p, x, z)];
        const near = inside[c] ? (rim > 0 ? min(wall, rim) : wall) : wall < 0 ? wall : rim;
        if (abs(near - s) < 0.9) s = near;
      }
      data[c * 4] = data[c * 4 + 2] = s;
      data[c * 4 + 1] = high[q]! === high[q]! ? high[q]! : 0;
      data[c * 4 + 3] = what[q]! + fades[q]!;
    }
    if (k % 5 === 4) yield;
  }
  const each = (x: number, z: number, r: number, f: (c: number, x: number, z: number) => void): void => {
    for (let k = max(0, floor((z - r - z0) / step)); k <= min(d - 1, floor((z + r - z0) / step)); k++)
      for (let i = max(0, floor((x - r - x0) / step)); i <= min(w - 1, floor((x + r - x0) / step)); i++) f(k * w + i, x0 + (i + 0.5) * step, z0 + (k + 0.5) * step);
  };
  // Pools are round, but no circle.
  for (const q of round) {
    const seed = pick(q.x, q.z, 5) * 6.28;
    each(q.x, q.z, q.r + 5, (c, x, z) => {
      const [dx, dz] = [x - q.x, z - q.z];
      const [a, l] = [Math.atan2(dz, dx), hypot(dx, dz)];
      let s = q.r * (1 + 0.09 * sin(a * 3 + seed) + 0.06 * sin(a * 5 - seed * 2) + 0.03 * sin(a * 9 + seed * 3)) + 0.5 - l;
      // It lies in a hollow, and ends where that ends.
      if (s > -1) s = min(s, (q.y + ANKLE - floorAt(p, x, z)) * 5);
      if (s <= data[c * 4]!) return;
      data[c * 4] = data[c * 4 + 2] = s;
      data[c * 4 + 1] = q.y + ANKLE;
      if (data[c * 4 + 3]! < KIND.flood) data[c * 4 + 3] = KIND.pool;
    });
  }
  yield;
  // Whatever stands in it.
  for (const q of p.posts)
    each(q.x, q.z, q.r + 3, (c, x, z) => {
      const s = hypot(x - q.x, z - q.z) - q.r;
      if (data[c * 4]! > s && q.y > data[c * 4 + 1]! - 0.2) data[c * 4] = s;
    });
  yield;

  const rnd = dice(p.start.x * 13.7 + p.start.z * 7.1 + p.w * 31 + p.d);
  const falls = much < 0.3 ? [] : fallsOf(p, rims, rnd);
  return { x: x0, z: z0, w, d, step, data, tiles, falls, shafts: shaftsOf(p, rnd, much), vents: ventsOf(p, tiles, falls, rnd, much), shore };
}

/** How high what fills a pit stands: lava, water, or the thick of the fog. */
export function brimOf(p: Place, c: number): number {
  const land = landOf(p, c);
  const y = p.level[c]! * RISE;
  if (land.pit === 'deep') return y - SUNK;
  return y - p.deep + (land.pit === 'lava' || molten(land.id) ? MOLTEN : THICK);
}

/** Far below the foundry it is not fog that glows. */
const molten = (id: BiomeId): boolean => id === 'foundry';

/** Whether one of its lands lies at the sea. */
const shored = (p: Place): boolean => p.sea >= 0 && (!!BiomeRegistry[p.biome].nature.shore || (!!p.from && !!BiomeRegistry[p.from].nature.shore));

/** Which way the land lies, seen from the sea. */
function shoreOf(p: Place): { x: number; z: number } {
  const [x, z] = ([[0, 1], [-1, 0], [0, -1], [1, 0]] as const)[max(0, p.sea)] ?? [0, 1];
  return { x, z };
}

/** The square of the way to the nearest point that is marked with `want`, in points. Exact, two passes. */
function* far(mark: Uint8Array, want: 0 | 1, w: number, d: number): Slices<Float32Array> {
  const none = 1e9;
  const f = new Float32Array(w * d);
  for (let c = 0; c < f.length; c++) f[c] = mark[c] === want ? 0 : none;
  const n = max(w, d);
  const [v, z, g] = [new Int32Array(n), new Float32Array(n + 1), new Float32Array(n)];
  const line = (from: number, by: number, long: number): void => {
    let k = 0;
    [v[0], z[0], z[1]] = [0, -none, none];
    for (let q = 0; q < long; q++) g[q] = f[from + q * by]!;
    for (let q = 1; q < long; q++) {
      let s = (g[q]! + q * q - (g[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (k > 0 && s <= z[k]!) {
        k--;
        s = (g[q]! + q * q - (g[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      }
      if (s <= z[k]!) s = z[k]!;
      v[++k] = q;
      z[k] = s;
      z[k + 1] = none;
    }
    k = 0;
    for (let q = 0; q < long; q++) {
      while (z[k + 1]! < q) k++;
      f[from + q * by] = (q - v[k]!) ** 2 + g[v[k]!]!;
    }
  };
  for (let i = 0; i < w; i++) {
    line(i, w, d);
    if (i % 24 === 23) yield;
  }
  for (let k = 0; k < d; k++) {
    line(k * w, 1, w);
    if (k % 24 === 23) yield;
  }
  return f;
}

/** Half a metre is too rough for a line one can see, so its corners are rounded off. */
function* soften(f: Float32Array, w: number): Slices {
  const g = new Float32Array(f.length);
  for (let n = 0; n < 2; n++)
    for (const [from, to, by] of [[f, g, 1], [g, f, w]] as const) {
      for (let c = 0; c < f.length; c++) {
        if (c % 20000 === 19999) yield;
        const a = c - by;
        const b = c + by;
        to[c] = a < 0 || b >= f.length || (by === 1 && (c % w === 0 || c % w === w - 1)) ? from[c]! : from[c]! * 0.5 + (from[a]! + from[b]!) * 0.25;
      }
      yield;
    }
}

/** Dry cells take over from the nearest wet ones. */
function* spread(what: Float32Array, high: Float32Array, w: number, d: number): Slices {
  for (let n = 0; n < 7; n++) {
    const [a, b] = [what.slice(), high.slice()];
    yield;
    for (let k = 0; k < d; k++)
      for (let i = 0; i < w; i++) {
        const c = k * w + i;
        if (b[c] === b[c]) continue;
        for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
          const q = (k + z) * w + i + x;
          if (i + x < 0 || k + z < 0 || i + x >= w || k + z >= d || b[q] !== b[q]) continue;
          [what[c], high[c]] = [a[q]!, b[q]!];
          break;
        }
      }
    yield;
  }
}

/** Lands in which water comes out of the rock, and how often: of all sides of pits. */
const SPRINGS: Partial<Record<BiomeId, number>> = { jungle: 0.3, canals: 0.2, pinewood: 0.08, coast: 0.05, fungal: 0.1 };
export const MOST_FALLS = 14;
function fallsOf(p: Place, rims: Rims, rnd: () => number): Fall[] {
  const out: Fall[] = [];
  for (let k = 0; k < p.d; k++)
    for (let i = 0; i < p.w; i++) {
      const c = k * p.w + i;
      if (p.kind[c] !== PIT) continue;
      const land = landOf(p, c);
      const often = SPRINGS[land.id] ?? 0;
      if (!often || land.pit === 'lava' || land.pit === 'abyss') continue;
      for (let dir = 0; dir < 4; dir++) {
        const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
        const luck = rnd();
        const [size, side, seed] = [rnd(), rnd(), rnd()];
        if (luck > often) continue;
        const deep = land.pit === 'deep';
        const open = isOpen(p, a, b);
        const e = rims.at(a, b);
        if (!open && e >= 0 && rims.style[e] === SEA) continue;
        // Out of the front of a house into the canal, out of the wall of a gorge into the fog.
        if (deep ? open : open && p.kind[b * p.w + a] === PIT) continue;
        const level = p.level[c]! * RISE;
        const u = (side - 0.5) * 1.8;
        // As far as the rock lets it.
        let [t, x, z] = [0, 0, 0];
        for (t = 0; t < CELL + 1; t += 0.1) {
          [x, z] = [(i + 0.5) * CELL + DX[dir]! * t - DZ[dir]! * u, (k + 0.5) * CELL + DZ[dir]! * t + DX[dir]! * u];
          if (wallAt(p, x, z) < 0.05 || pitAt(p, x, z) > -0.05) break;
        }
        if (t < 0.8 || t > CELL) continue;
        if (out.some((q) => hypot(q.x - x, q.z - z) < 9)) continue;
        out.push({ x, y: level + (deep ? 1.15 + size * 0.9 : -0.55 - size * 0.9), z, nx: -DX[dir]!, nz: -DZ[dir]!, wide: deep ? 0.5 + size * 0.5 : 0.7 + size * size * 1.9, foot: deep ? level - SUNK : level - p.deep + THICK + 0.4, lost: !deep, seed, zone: p.from && p.zone[c] === 1 ? 1 : 0 });
        if (out.length >= MOST_FALLS) return out;
      }
    }
  return out;
}

/** How many shafts of light stand on a hundred square metres, and whether leaves are above. */
const GAPS: Partial<Record<BiomeId, readonly [number, boolean]>> = { jungle: [1.5, true], pinewood: [0.8, true], ashwood: [1.2, true], citadel: [0.28, false], canals: [0.3, false], dunes: [0.22, false], glacier: [0.18, false] };
export const MOST_SHAFTS = 90;
function shaftsOf(p: Place, rnd: () => number, much: number): Shaft[] {
  const out: Shaft[] = [];
  const zone = (x: number, z: number): 0 | 1 => (p.from && p.zone[floor(z / CELL) * p.w + floor(x / CELL)] === 1 ? 1 : 0);
  for (const q of p.breaches) {
    const f = floorAt(p, q.x, q.z);
    if (!Number.isFinite(f)) continue;
    // Halls lie under some sky, too: the light falls in at a slant, always from the same side, and it begins in the shaft above.
    const y = crownAt(p, q);
    const [up, down] = [5, y - f];
    out.push({ from: { x: q.x - LEAN.x * up, y: y + up, z: q.z - LEAN.z * up }, to: { x: q.x + LEAN.x * down, y: f, z: q.z + LEAN.z * down }, wide: q.r * 0.86, open: q.r * 1.3, seed: rnd(), zone: zone(q.x, q.z), leaves: false, hole: true });
  }
  for (const r of p.rooms) {
    const c = (r.z + (r.d >> 1)) * p.w + r.x + (r.w >> 1);
    const land = landOf(p, c);
    const gaps = GAPS[land.id];
    const sun = LOOKS[land.id].sun;
    if (!gaps || !sun) continue;
    const way = sunWay(LOOKS[land.id]);
    for (let n = Math.round(((r.w * r.d * CELL * CELL) / 100) * gaps[0] * (0.4 + 0.6 * much)); n > 0; n--) {
      const [x, z] = [(r.x + rnd() * r.w) * CELL, (r.z + rnd() * r.d) * CELL];
      const [size, seed] = [rnd(), rnd()];
      const q = floor(z / CELL) * p.w + floor(x / CELL);
      if (p.kind[q] === VOID || p.kind[q] === undefined || roofed(p, q) || out.length >= MOST_SHAFTS) continue;
      const y = p.level[q]! * RISE;
      // Low suns shine through under the crowns, but nobody sees a shaft that lies on the ground.
      const up = max(0.45, way[1]);
      const tall = 9 + size * 4;
      const l = tall / up;
      out.push({ from: { x: x + way[0] * l, y: y + tall, z: z + way[2] * l }, to: { x, y, z }, wide: (gaps[1] ? 0.5 : 1.2) + size * 0.9, open: (gaps[1] ? 0.75 : 1.6) + size * 1.1, seed, zone: zone(x, z), leaves: gaps[1] });
    }
  }
  return out;
}

function ventsOf(p: Place, tiles: Liquids['tiles'], falls: readonly Fall[], rnd: () => number, much: number): Vent[] {
  const out: Vent[] = [];
  const put = (what: Rises, x: number, y: number, z: number, r: number, high: number, zone: number): void => void out.push({ what, x, y, z, r, high, seed: rnd(), zone: zone as 0 | 1 });
  const inPit = (x: number, z: number): boolean => p.kind[floor(z / CELL) * p.w + floor(x / CELL)] === PIT;
  for (let o = 0; o < tiles.lava.length; o += 5) {
    const [x, z, y, zone] = [tiles.lava[o]!, tiles.lava[o + 1]!, tiles.lava[o + 2]!, tiles.lava[o + 3]!];
    if (!inPit(x, z)) continue;
    if (rnd() < 0.3 + 0.35 * much) put('smoke', x + (rnd() - 0.5) * 3, y + 0.2, z + (rnd() - 0.5) * 3, 1.1 + rnd() * 0.9, 6.5 + rnd() * 3, zone);
    const far = molten(landOf(p, floor(z / CELL) * p.w + floor(x / CELL)).id) ? 4 : 0;
    for (let n = Math.round(1 + 6 * much); n > 0; n--) put('ember', x + (rnd() - 0.5) * 3.6, y + 0.1, z + (rnd() - 0.5) * 3.6, 0.9, far + 4 + rnd() * 5, zone);
  }
  for (let o = 0; o < tiles.deep.length; o += 5) {
    const [x, z, y, zone] = [tiles.deep[o]!, tiles.deep[o + 1]!, tiles.deep[o + 2]!, tiles.deep[o + 3]!];
    if (!inPit(x, z)) continue;
    if (rnd() < 0.25 + 0.5 * much) put('fog', x + (rnd() - 0.5) * 2, y + 2.5 + rnd() * 3.6, z + (rnd() - 0.5) * 2, 3 + rnd() * 1.6, 1.2, zone);
  }
  for (const q of falls) for (let n = Math.round(2 + 5 * much); n > 0; n--) put('spray', q.x + q.nx * 0.5 - q.nz * (rnd() - 0.5) * q.wide, q.foot, q.z + q.nz * 0.5 + q.nx * (rnd() - 0.5) * q.wide, 0.35 + q.wide * 0.4, 0.8 + rnd() * 0.8, q.zone);
  // Fog that crawls over still water and through woods.
  for (let o = 0; o < tiles.still.length; o += 5) if (rnd() < 0.16 * much && LOOKS[landOfTile(p, tiles.still, o)].mist.much > 0.3) put('fog', tiles.still[o]!, tiles.still[o + 2]! + 0.25, tiles.still[o + 1]!, 2.4 + rnd() * 1.6, 0.5, tiles.still[o + 3]!);
  for (const r of p.rooms) {
    const c = (r.z + (r.d >> 1)) * p.w + r.x + (r.w >> 1);
    const m = LOOKS[landOf(p, c).id].mist.much;
    if (m < 0.35) continue;
    for (let n = Math.round(r.w * r.d * 0.12 * much * m); n > 0; n--) {
      const [i, k] = [r.x + floor(rnd() * r.w), r.z + floor(rnd() * r.d)];
      const q = k * p.w + i;
      if (p.kind[q] === FLOOR) put('fog', (i + rnd()) * CELL, p.level[q]! * RISE + 0.35, (k + rnd()) * CELL, 2.6 + rnd() * 1.8, 0.6, p.zone[q] === 1 && p.from ? 1 : 0);
    }
  }
  return out;
}
const landOfTile = (p: Place, list: readonly number[], o: number): BiomeId => (list[o + 3] && p.from ? p.from : p.biome);

/** Whether a place has none of it at all. */
export const dry = (q: Liquids): boolean => !q.tiles.lava.length && !q.tiles.still.length && !q.tiles.sea.length;
/** For tests, and for whoever wants to know it without a picture. */
export function liquidAt(q: Liquids, x: number, z: number): { edge: number; y: number; kind: number } {
  const [i, k] = [floor((x - q.x) / q.step), floor((z - q.z) / q.step)];
  if (i < 0 || k < 0 || i >= q.w || k >= q.d) return { edge: -FAR, y: 0, kind: 0 };
  const c = (k * q.w + i) * 4;
  return { edge: q.data[c]!, y: q.data[c + 1]!, kind: q.data[c + 3]! };
}
export const landsWith = (pit: 'lava' | 'chasm' | 'deep' | 'abyss'): BiomeId[] => (Object.keys(BiomeRegistry) as BiomeId[]).filter((id) => BiomeRegistry[id].pit === pit);
