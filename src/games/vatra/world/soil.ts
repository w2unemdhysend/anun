import { bedAt } from './beds';
import { landAt } from './biomes/registry';
import { hills } from './chance';
import { cellAt, pitAt, wallAt } from './ground';
import { grainAt, rockAt } from './outline';
import type { BiomeId, Place } from './plan';

/** What the ground is made of at a point. The slabs are laid by it (stage/relief), and what grows there asks it too. */

/** How much of the open ground of a land somebody has paved long ago, in patches. */
const RUINS: Partial<Record<BiomeId, number>> = { jungle: 0.62, pinewood: 0.3, ashwood: 0.24, dunes: 0.3, glacier: 0.2, fungal: 0.12, coast: 0.16 };

/** How much of the paving is left where the rock comes through: islands of it, and where nobody has let it go, nearly all. */
const ISLES: Partial<Record<BiomeId, number>> = { crypts: 0.55, catacombs: 0.3, nave: 0.85, foundry: 0.85, astral: 0.7 };

const ease = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
function isles(land: BiomeId, u: number, v: number, seed: number): number {
  const k = ISLES[land] ?? 0;
  return k ? ease(0.8 - k * 0.55, 1.02 - k * 0.55, hills(u / 5.2, v / 5.2, seed + 75) * 0.75 + hills(u / 1.7, v / 1.7, seed + 76) * 0.25) * 0.9 : 0;
}

/** 1 where every slab lies in its place, 0 where there is bare earth or rock. Around 0.5 every second one is broken or gone. A tree has the ground for itself. */
export function wholeAt(p: Place, x: number, z: number, c = cellAt(p, x, z)): number {
  const whole = pavedAt(p, x, z, c);
  return whole > 0 ? whole * (1 - bedAt(p, x, z)) : 0;
}
/** The same before anything grew there. */
export function pavedAt(p: Place, x: number, z: number, c = cellAt(p, x, z)): number {
  if (c < 0) return 0;
  const [i, k] = [c % p.w, Math.floor(c / p.w)];
  const land = landAt(p, i, k);
  const g = grainAt(p, i, k);
  const [u, v] = [x - g.x, z - g.z];
  const s = g.seed;
  if (land.kin === 'woods' || land.kin === 'wilds') {
    const ruin = RUINS[land.id] ?? 0;
    const patch = hills(u / 8.5, v / 8.5, s + 71) * 0.72 + hills(u / 2.6, v / 2.6, s + 72) * 0.28;
    return ruin ? ease(0.86 - ruin * 0.5, 1.16 - ruin * 0.5, patch) * 0.85 * ease(0.2, 1.6, wallAt(p, x, z)) : 0;
  }
  const rough = hills(u / 1.9, v / 1.9, s + 73) - 0.5;
  let whole = 1.12 - 0.9 * ease(0.56, 0.84, hills(u / 6.1, v / 6.1, s + 74) + rough * 0.22);
  // Rims have crumbled, a canal has a bank that somebody laid.
  if (land.pit !== 'deep') whole *= 0.35 + 0.65 * ease(-0.2, 1.3, pitAt(p, x, z) + rough * 1.2);
  const room = p.rooms[p.room[c]!];
  if (room?.style === 'mixed' && room.split) {
    const q = room.split;
    whole *= lerp(1, isles(land.id, u, v, s), ease(-1.4, 0.7, (x - q.x) * q.nx + (z - q.z) * q.nz + rough * 2.6));
  } else if (rockAt(p, c, x, z)) whole *= isles(land.id, u, v, s);
  return Math.max(0, Math.min(1, whole));
}

/** Metres of loose earth and moss: more in corners and where nothing is paved. 0 to 1. */
export function mossAt(p: Place, x: number, z: number, c = cellAt(p, x, z)): number {
  if (c < 0) return 0;
  const g = grainAt(p, c % p.w, Math.floor(c / p.w));
  const [u, v] = [x - g.x, z - g.z];
  const n = hills(u / 7.3, v / 7.3, g.seed + 81) * 0.6 + hills(u / 2.1, v / 2.1, g.seed + 82) * 0.4;
  // Under a tree it is damp and nobody walks: moss creeps out from its foot.
  const bed = bedAt(p, x, z);
  return Math.max(0, Math.min(1, Math.max(ease(0.44, 0.74, n + 0.2 * (1 - ease(0, 1.8, wallAt(p, x, z)))), bed * ease(0.3, 0.62, n * 0.45 + hills(u / 0.8, v / 0.8, g.seed + 83) * 0.35 + bed * 0.2))));
}
