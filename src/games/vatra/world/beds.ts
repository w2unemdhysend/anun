import { STEMS } from '../art/vegetation';
import { hills, luck } from './chance';
import { landAt } from './biomes/registry';
import { cellAt } from './ground';
import { CELL, type Place } from './plan';

/**
 * Nothing with a stem grows out of paving. Where a tree stands in a town or a hall somebody has left the ground open for it, with stones set around it, and since
 * then its roots have broken the slabs beside them. In a wood the old paving has gone where a tree came up. world/soil.ts asks here, and through it everybody who
 * lays slabs, paints earth and moss, sows grass, or wants to know what a step sounds like.
 */
export interface Bed {
  x: number;
  z: number;
  /** So far from the stem there is earth. */
  r: number;
  /** Stones stand around it: in a ring, or in a square that is turned by nothing. */
  kerb: 'none' | 'ring' | 'square';
}
const { min, max, abs, hypot, floor, sqrt } = Math;

/** Metres of earth around a stem in a town: room for its foot, and a little more. */
export const roomFor = (sort: string, size: number): number => max(1.1, (STEMS[sort]?.[0] ?? 0.5) * size + 0.62);
/** What a trunk of a wood takes (which one stands there is chosen later, in world/thicket.ts). */
const WOOD: Partial<Record<string, number>> = { jungle: 3, fungal: 1.9 };

interface Beds {
  many: number;
  list: Bed[];
  cells: Map<number, Bed[]>;
}
const made = new WeakMap<Int8Array, Beds>();
/** The furthest a bed reaches from its middle. */
const MOST = 3.7;

function find(p: Place): Beds {
  const many = (p.plants?.length ?? 0) + p.decor.length * 4096;
  const had = made.get(p.level);
  if (had?.many === many) return had;
  const list: Bed[] = [];
  const add = (x: number, z: number, wild: number, sort: string, size: number): void => {
    const c = cellAt(p, x, z);
    if (c < 0) return;
    const land = landAt(p, c % p.w, floor(c / p.w));
    const nature = land.kin === 'woods' || land.kin === 'wilds';
    list.push({ x, z, r: nature ? wild : roomFor(sort, size), kerb: nature ? 'none' : land.id === 'citadel' || land.id === 'astral' ? 'ring' : 'square' });
  };
  for (const q of p.decor) if (q.kind === 'trunk' || q.kind === 'shroom') add(q.x, q.z, WOOD[p.biome] ?? 2.3, 'oak', 0.8);
  for (const q of p.plants ?? []) add(q.x, q.z, min(MOST - 0.6, 0.9 + (STEMS[q.sort]?.[1] ?? 1) * q.size * 0.7), q.sort, q.size);
  const cells = new Map<number, Bed[]>();
  for (const b of list) for (let k = floor((b.z - MOST) / CELL); k <= floor((b.z + MOST) / CELL); k++) for (let i = floor((b.x - MOST) / CELL); i <= floor((b.x + MOST) / CELL); i++) {
    const key = k * 4096 + i;
    const near = cells.get(key);
    if (near) near.push(b);
    else cells.set(key, [b]);
  }
  const out = { many, list, cells };
  made.set(p.level, out);
  return out;
}
export const bedsOf = (p: Place): readonly Bed[] => find(p).list;
/** Those that may reach a point. */
export const bedsBy = (p: Place, x: number, z: number): readonly Bed[] => find(p).cells.get(floor(z / CELL) * 4096 + floor(x / CELL)) ?? NOTHING;
const NOTHING: readonly Bed[] = [];

/** How far a point is from the middle of a bed, in the shape of that bed. */
export const outOf = (b: Bed, x: number, z: number): number => (b.kerb === 'square' ? max(abs(x - b.x), abs(z - b.z)) : hypot(x - b.x, z - b.z));

const ease = (a: number, b: number, x: number): number => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 1 where a tree has the ground for itself, 0 where nothing knows of it. */
export function bedAt(p: Place, x: number, z: number): number {
  let best = 0;
  for (const b of bedsBy(p, x, z)) {
    const far = outOf(b, x, z);
    if (far > MOST) continue;
    if (b.kerb === 'none') {
      const r = b.r * (0.74 + 0.5 * hills(x / 1.4, z / 1.4, 811));
      best = max(best, 1 - ease(r * 0.66, r, far));
    } else {
      // Behind the stones the slabs lie, but along some of its roots they do not lie whole.
      const root = hills(x / 0.9, z / 0.9, 812);
      best = max(best, far < b.r ? 1 : (1 - ease(b.r, b.r + 1.5 * root + 0.1, far)) * 0.72 * ease(0.42, 0.62, root));
    }
  }
  return best;
}

/** One stone of a kerb: its middle, how it is turned, half its length, and whether it still stands. */
export interface Kerb {
  x: number;
  z: number;
  /** Out of the bed. */
  nx: number;
  nz: number;
  half: number;
  own: number;
}
/** The stones around a bed. A few have gone, and where a root went through, they lean. */
export function kerbOf(b: Bed): Kerb[] {
  if (b.kerb === 'none') return [];
  const out: Kerb[] = [];
  const seed = floor(b.x * 7) * 31 + floor(b.z * 7);
  if (b.kerb === 'ring') {
    const n = max(8, Math.round((b.r * 2 * Math.PI) / 0.62));
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * 2 * Math.PI;
      out.push({ x: b.x + Math.cos(a) * b.r, z: b.z + Math.sin(a) * b.r, nx: Math.cos(a), nz: Math.sin(a), half: b.r * Math.tan(Math.PI / n), own: luck(k, seed, 821) });
    }
  } else for (const [q, [nx, nz]] of ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const).entries()) {
    // Each side is one row, and the rows meet like the blades of a windmill.
    const long = 2 * b.r;
    const n = max(2, Math.round(long / 0.85));
    let at = -b.r - KERB / 2;
    for (let k = 0; k < n; k++) {
      const wide = (long / n) * (k < n - 1 ? 0.8 + 0.4 * luck(k, seed + q, 823) : 9);
      const end = min(b.r - KERB / 2, at + wide);
      const mid = (at + end) / 2;
      out.push({ x: b.x + nx * b.r - nz * mid, z: b.z + nz * b.r + nx * mid, nx, nz, half: (end - at) / 2, own: luck(k + q * 9, seed, 822) });
      at = end;
    }
  }
  return out.filter((q) => q.own > 0.07 && q.half > 0.08);
}
/** How thick a kerb is, and how far it stands out over the slabs, metres: nobody stumbles over it. */
export const KERB = 0.2;
export const PROUD = 0.075;
export const wideOf = (b: Bed): number => (b.kerb === 'square' ? b.r * sqrt(2) : b.r) + KERB;
