import { BiomeRegistry } from './biomes/registry';
import type { BiomePlan } from './biomes/types';
import { hills } from './chance';
import { gridHeight } from './outline';
import { CELL, DX, DZ, PIT, RISE, VOID, type Place } from './plan';
import type { Slices } from '../rendering/slices';
import { FINE, laid, reliefOf } from './reliefCraft';

/** So many metres of the land outside belong to a place on every side of its map. */
export const AROUND = 24;
/** Lower than that a ceiling is a tunnel, even where the sky is open. */
const ROOFED = 12;
/** So far the mountain over a hall reaches back from open country. */
const MOUNT = 36;

export const roofedAt = (p: Place, c: number): boolean => p.high[c]! - p.level[c]! * RISE < ROOFED;
const landIn = (p: Place, c: number): BiomePlan => BiomeRegistry[p.zone[c] && p.from ? p.from : p.biome];
/** Whether a cell belongs to the tunnel between two lands of a drift. It looks the same from both of them. */
const joined = (p: Place, c: number): boolean => {
  const [i, k] = [c % p.w, Math.floor(c / p.w)];
  return p.ends?.some((e) => i >= e.i && k >= e.k && i < e.i + e.w && k < e.k + e.d) ?? false;
};
/** Whether there is a ceiling over a cell. Nothing hangs over an abyss: halls that end there have lost their vaults. */
export const covered = (p: Place, c: number): boolean => (BiomeRegistry[p.biome].rim !== 'abyss' || joined(p, c)) && (!landIn(p, c).open || roofedAt(p, c));

/** Where a tunnel comes out of a hill or a cliff under the open sky: the middle of its mouth, the way out of it, and how wide it is. */
export interface Mouth {
  x: number;
  z: number;
  nx: number;
  nz: number;
  wide: number;
  /** The ground there, and where its vault begins. */
  y: number;
  top: number;
  cell: number;
}
export function mouthsOf(p: Place): Mouth[] {
  const out: Mouth[] = [];
  const opens = (i: number, k: number, dir: number): boolean => {
    const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
    if (Math.min(i, k, a, b) < 0 || Math.max(i, a) >= p.w || Math.max(k, b) >= p.d) return false;
    const [c, n] = [k * p.w + i, b * p.w + a];
    if (p.kind[c] === VOID || p.kind[n] === VOID || p.kind[n] === PIT || !covered(p, c) || covered(p, n)) return false;
    const { rim } = landIn(p, n);
    return rim === 'grove' || rim === 'cliff';
  };
  for (let dir = 0; dir < 4; dir++) {
    const [ti, tk] = [Math.abs(DZ[dir]!), Math.abs(DX[dir]!)];
    for (let k = 0; k < p.d; k++) for (let i = 0; i < p.w; i++) {
      if (!opens(i, k, dir) || opens(i - ti, k - tk, dir)) continue;
      let many = 1;
      while (opens(i + ti * many, k + tk * many, dir)) many++;
      const [x, z] = [(i + (ti * many) / 2 + (DX[dir]! > 0 ? 1 : 0)) * CELL, (k + (tk * many) / 2 + (DZ[dir]! > 0 ? 1 : 0)) * CELL];
      const cell = (k + tk * (many >> 1)) * p.w + i + ti * (many >> 1);
      out.push({ x, z, nx: DX[dir]!, nz: DZ[dir]!, wide: many * CELL, y: gridHeight(p, cell, x - DX[dir]! * 0.05, z - DZ[dir]! * 0.05), top: p.high[cell]!, cell });
    }
  }
  return out;
}

/** The land where nobody can walk: banks, cliffs, hills over tunnels. A metre from point to point; it begins AROUND metres before the map. */
export interface Beyond {
  w: number;
  d: number;
  /** Metres from the nearest place where one can walk; zero there. */
  far: Float32Array;
  /** The open cell it takes after. */
  cell: Int32Array;
  high: Float32Array;
}

const made = new WeakMap<Int8Array, Beyond>();
export function beyondOf(p: Place): Beyond {
  let b = made.get(p.level);
  if (!b) {
    const work = beyondIn(p);
    for (;;) {
      const n = work.next();
      if (n.done) {
        b = n.value;
        break;
      }
    }
  }
  return b;
}

/** Whether the land outside at a point is so high that it is not there for who looks down from above: the top of a cliff, the hill over a tunnel. */
export function aloftAt(p: Place, x: number, z: number): boolean {
  const b = beyondOf(p);
  const [i, k] = [Math.round(x + AROUND), Math.round(z + AROUND)];
  if (i < 0 || k < 0 || i >= b.w || k >= b.d) return false;
  const c = b.cell[k * b.w + i]!;
  return c >= 0 && (covered(p, c) || landIn(p, c).rim === 'cliff');
}

/** Metres to the ragged edge of the nearest hole in a vault: below zero in the open. */
export function breachAt(p: Place, x: number, z: number): number {
  let h = 9;
  for (const b of p.breaches) h = Math.min(h, Math.hypot(x - b.x, z - b.z) - b.r * (0.72 + 0.4 * hills(x * 0.55, z * 0.55, 501) + 0.26 * hills(x * 1.7, z * 1.7, 502)));
  return h;
}

/**
 * How much deeper the land outside begins behind the face of the rock beside a way. `climb`: how much higher it lies there than the way.
 * It rises from under the way to its own height, and would come through between the stones of a high cliff. A low bank stays as it is.
 */
export const under = (climb: number): number => Math.min(9, 1.6 * Math.max(0, climb - 2.4));
/** Whether a point belongs to that row in any case: close behind a cliff. A bank is low, and hides what is behind it. */
export const close = (p: Place, { far, cell }: Beyond, e: number): boolean => far[e]! < 0.9 && cell[e]! >= 0 && landIn(p, cell[e]!).rim !== 'grove';
/** How high its first row lies: behind the crest of the rock, not above it. `h`: the land there; `g`: the way beside it; `climb`: how much higher the land beside the point lies, where it goes up to that in one go. */
export const behind = (h: number, g: number, climb: number): number => Math.min(h - 0.9, g + 0.1 - under(climb));
/** How much higher the land around a point of the way lies than that. */
export function climbAt({ w, d, high }: Beyond, e: number, g: number, step: number): number {
  let most = 0;
  for (let o = -step; o <= step; o += step) for (let i = -step; i <= step; i += step) {
    const n = e + i + o * w;
    if (n >= 0 && n < w * d && high[n]! - g > most) most = high[n]! - g;
  }
  return most;
}

/** How high the bank is that goes up beside a way through woods, and the top of a cliff. */
export const bankAt = (x: number, z: number): number => 0.65 + 1.5 * hills(x * 0.11, z * 0.11, 601);
export const cliffAt = (x: number, z: number): number => 5 + 4.6 * hills(x * 0.085, z * 0.085, 603) + 0.9 * hills(x * 0.31, z * 0.31, 604);

/** Metres from where the ground begins to go down to the sea until it is under water. */
const SHELF = 7;
/** Where the land ends at the open sea it goes down into it as a broken slope: without that it would end in the air. */
function* ashore(p: Place, b: Beyond): Slices {
  if (p.sea < 0) return;
  const { w, d, high, far, cell } = b;
  const near = new Float32Array(w * d).fill(99);
  const deep = new Float32Array(w * d);
  let edge: number[] = [];
  for (let c = 0; c < w * d; c++) {
    const o = cell[c]!;
    if (high[c] === high[c] || o < 0 || far[c]! <= 0.01 || p.kind[o] !== PIT || p.room[o]! >= 0 || !landIn(p, o).nature.shore) continue;
    near[c] = 0;
    deep[c] = p.level[o]! * RISE - 1.6;
    edge.push(c);
  }
  yield;
  while (edge.length) {
    const next: number[] = [];
    for (const c of edge) {
      const [i, k] = [c % w, Math.floor(c / w)];
      for (let a = -1; a <= 1; a++) for (let o = -1; o <= 1; o++) {
        const [x, z] = [i + a, k + o];
        const e = z * w + x;
        const t = near[c]! + (a && o ? 1.414 : 1);
        if (x < 0 || z < 0 || x >= w || z >= d || high[e] !== high[e] || t >= near[e]! || t > SHELF + 1.5) continue;
        near[e] = t;
        deep[e] = deep[c]!;
        next.push(e);
      }
    }
    edge = next;
    yield;
  }
  for (let c = 0; c < w * d; c++) {
    if (near[c]! > SHELF + 1.5 || high[c] !== high[c] || high[c]! <= deep[c]!) continue;
    const crook = hills((c % w) * 0.33, Math.floor(c / w) * 0.33, 613);
    // Beside a way it stays what it is.
    const t = Math.max(ease(0.8, SHELF - 2.5 + 4 * crook, near[c]!), 1 - ease(0.4, 2.6, far[c]!));
    high[c] = deep[c]! + (high[c]! - deep[c]!) * t;
  }
  yield;
}

/** Whether there is nothing but the sea at a point outside: no ground that rises above it, and what is nearest is a coast. `sea`: how high it stands. */
export function openSea(p: Place, x: number, z: number, sea: number): boolean {
  const b = beyondOf(p);
  const [i, k] = [Math.round(x + AROUND), Math.round(z + AROUND)];
  if (i < 0 || k < 0 || i >= b.w || k >= b.d) return false;
  const c = b.cell[k * b.w + i]!;
  return !(b.high[k * b.w + i]! >= sea - 0.2) && c >= 0 && !!landIn(p, c).nature.shore;
}

/** Height of the ground outside at a point, NaN where there is none: over the sea, over an abyss, behind the walls of a hall and between houses. */
export function beyondAt(p: Place, x: number, z: number): number {
  const b = beyondOf(p);
  const [u, v] = [x + AROUND, z + AROUND];
  const [i, k] = [Math.floor(u), Math.floor(v)];
  if (i < 0 || k < 0 || i >= b.w - 1 || k >= b.d - 1) return NaN;
  const c = k * b.w + i;
  const [s, t] = [u - i, v - k];
  let [sum, much] = [0, 0];
  for (const [q, a] of [[c, (1 - s) * (1 - t)], [c + 1, s * (1 - t)], [c + b.w, (1 - s) * t], [c + b.w + 1, s * t]] as const) {
    const h = b.high[q]!;
    if (h !== h) continue;
    sum += h * a;
    much += a;
  }
  return much > 0.01 ? sum / much : NaN;
}

export function* beyondIn(place: Place): Generator<void, Beyond> {
  const had = made.get(place.level);
  if (had) return had;
  // Behind walls that hide something there is a room already, and the hill lies over that as well.
  const p = laid(place);
  const r = reliefOf(p);
  const [w, d] = [p.w * CELL + 2 * AROUND + 1, p.d * CELL + 2 * AROUND + 1];
  const n = w * d;
  const b: Beyond = { w, d, far: new Float32Array(n).fill(1e3), cell: new Int32Array(n).fill(-1), high: new Float32Array(n).fill(NaN) };
  const { far, cell, high } = b;
  const hill = new Float32Array(n).fill(1e3);
  const top = new Float32Array(n);
  /** Metres to the nearest open country. */
  const airy = new Float32Array(n).fill(1e3);
  const per = 1 / FINE;
  for (let k = 0; k <= p.d * CELL; k++) {
    if (k % 40 === 39) yield;
    for (let i = 0; i <= p.w * CELL; i++) {
      const c = (k + AROUND) * w + i + AROUND;
      const wall = r.wall[k * per * r.w + i * per]!;
      if (wall < -2.9) continue;
      const s = Math.min(r.d - 2, k * per) * (r.w - 1) + Math.min(r.w - 2, i * per);
      let own = r.own[s]!;
      if (own < 0) {
        // Beside a line: whoever is on its other side.
        for (let e = -1; e <= 1 && own < 0; e++) for (let q = -1; q <= 1 && own < 0; q++) {
          const [a, o] = [Math.floor((i + q * 2) / CELL), Math.floor((k + e * 2) / CELL)];
          if (a >= 0 && o >= 0 && a < p.w && o < p.d && p.kind[o * p.w + a] !== VOID) own = o * p.w + a;
        }
      }
      if (own < 0) continue;
      far[c] = wall <= 0.02 ? Math.max(0.02, -wall) : 0;
      cell[c] = own;
      if (wall > -0.5 && landIn(p, own).open && roofedAt(p, own)) hill[c] = 0;
      if (wall > -0.5) top[c] = p.high[own]!;
      if (wall > -0.5 && landIn(p, own).open && /^(grove|cliff)$/.test(landIn(p, own).rim)) airy[c] = 0;
    }
  }
  yield;
  const near = (c: number, e: number, by: number): void => {
    if (far[e]! + by < far[c]!) {
      far[c] = far[e]! + by;
      cell[c] = cell[e]!;
    }
    if (hill[e]! + by < hill[c]!) {
      hill[c] = hill[e]! + by;
      top[c] = top[e]!;
    }
    if (airy[e]! + by < airy[c]!) airy[c] = airy[e]! + by;
  };
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < w; i++) {
      const c = k * w + i;
      if (i) near(c, c - 1, 1);
      if (k) near(c, c - w, 1);
      if (i && k) near(c, c - w - 1, 1.414);
      if (k && i < w - 1) near(c, c - w + 1, 1.414);
    }
    if (k % 40 === 39) yield;
  }
  for (let k = d - 1; k >= 0; k--) {
    for (let i = w - 1; i >= 0; i--) {
      const c = k * w + i;
      if (i < w - 1) near(c, c + 1, 1);
      if (k < d - 1) near(c, c + w, 1);
      if (i < w - 1 && k < d - 1) near(c, c + w + 1, 1.414);
      if (k < d - 1 && i) near(c, c + w - 1, 1.414);
    }
    if (k % 40 === 39) yield;
  }
  // The heights beside the ways, carried outwards and evened out where two of them meet.
  let base = new Float32Array(n);
  let next = new Float32Array(n);
  for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
    const c = k * w + i;
    const o = cell[c]!;
    if (o < 0) continue;
    const cx = (o % p.w) * CELL;
    const cz = Math.floor(o / p.w) * CELL;
    base[c] = gridHeight(p, o, Math.min(cx + CELL, Math.max(cx, i - AROUND)), Math.min(cz + CELL, Math.max(cz, k - AROUND)));
  }
  yield;
  for (const step of [1, 1, 2, 3, 4, 2, 1]) {
    next.set(base);
    for (let k = step; k < d - step; k++) for (let i = step; i < w - step; i++) {
      const c = k * w + i;
      if (far[c]! < step * 0.8) continue;
      next[c] = (base[c]! * 2 + base[c - step]! + base[c + step]! + base[c - step * w]! + base[c + step * w]!) / 6;
    }
    [base, next] = [next, base];
    yield;
  }
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < w; i++) {
      const c = k * w + i;
      const o = cell[c]!;
      if (o < 0) continue;
      const land = landIn(p, o);
      const x = i - AROUND;
      const z = k - AROUND;
      const f = far[c]!;
      if (!land.open) {
        // Halls beside open country lie inside of a mountain.
        if (airy[c]! > MOUNT || f > 16) continue;
        const vault = p.high[o]! + 4 + 1.5 * hills(x * 0.12, z * 0.12, 608) + 2.5 * ease(2, 16, airy[c]!);
        high[c] = vault + (base[c]! + 2.5 - vault) * ease(2, 16, f) + 1.2 * hills(x * 0.21, z * 0.21, 609);
        continue;
      }
      const over = hill[c]! < 0.01;
      const hollow = p.kind[o] === PIT && land.nature?.shore && p.room[o]! < 0;
      let h = NaN;
      if (land.rim === 'grove') h = base[c]! + bankAt(x, z) + 0.1 * f + ease(1.5, 9, f) * (3.4 * hills(x * 0.06, z * 0.06, 605) - 0.6) + 0.35 * hills(x * 0.4, z * 0.4, 606) * ease(0.3, 1.5, f);
      else if (land.rim === 'cliff' && !hollow) h = base[c]! + cliffAt(x, z) + ease(1, 8, f) * 3 * hills(x * 0.07, z * 0.07, 607) + 0.6 * hills(x * 0.4, z * 0.4, 606) * ease(0.3, 1.5, f);
      // A tunnel goes through a hill.
      if (hill[c]! < 9 && land.rim !== 'houses') {
        const t = top[c]! + 3 + 1.2 * hills(x * 0.12, z * 0.12, 608);
        // It rises behind the bank beside the way and not on it.
        h = h === h ? Math.max(h, h + (t - h) * (1 - ease(1, 9, hill[c]!)) * (over || land.rim !== 'grove' ? 1 : ease(0.2, 3.5, f))) : over ? t : NaN;
      }
      if (f > 0.01 || over) high[c] = h;
    }
    if (k % 20 === 19) yield;
  }
  // Where one hall is higher than the next, and where they meet the hills of the open country, it goes over smoothly.
  for (const step of [3, 2]) {
    next.set(high);
    for (let k = step; k < d - step; k++) for (let i = step; i < w - step; i++) {
      const c = k * w + i;
      const o = cell[c]!;
      if (high[c] !== high[c] || o < 0) continue;
      const shut = !landIn(p, o).open;
      if (!shut && (airy[c]! < 1.5 || hill[c]! > 9)) continue;
      let [sum, many] = [high[c]! * 2, 2];
      for (const e of [c - step, c + step, c - step * w, c + step * w]) if (high[e] === high[e]) [sum, many] = [sum + high[e]!, many + 1];
      next[c] = shut && far[c]! < 1.5 ? Math.max(sum / many, p.high[o]! + 3.8) : sum / many;
    }
    high.set(next);
    yield;
  }
  yield* ashore(p, b);
  made.set(p.level, b);
  return b;
}
const ease = (a: number, b: number, x: number): number => {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
};
