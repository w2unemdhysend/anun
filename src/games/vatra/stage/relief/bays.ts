import { hills } from '../../world/chance';
import { covered } from '../../world/beyond';
import { BiomeRegistry } from '../../world/biomes/registry';
import { CELL, type Breach, type Place, type RoomPlan } from '../../world/plan';

/**
 * How a high hall is vaulted. Lines go across it, about eight metres apart and through its columns. Where two of them cross the vault comes
 * down, onto a column or as a pendant, and between them it rises to a pointed arch each way. A vault only ever lies over `high`, so that
 * no rule has to know of it.
 */

const { min, max, round, sqrt, floor, hypot, abs } = Math;
const clamp = (x: number, a: number, b: number): number => max(a, min(b, x));
const ease = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Metres of a bay, and the least there may be between a line and the next. */
const [EACH, LEAST] = [8, 5] as const;
/** From this height on a hall is vaulted in bays. */
export const LOFTY = 7.4;
/** Where no column stands a vault does not come down all the way. */
const PENDANT = 0.36;
/** How pointed an arch is: the radius of its two halves by half its width. */
const POINTED = 1.55;

/** A pointed arch, 0 to 1 high. t: 0 where it begins, 1 in its middle. */
export const arch = (t: number): number => {
  const q = clamp(t, 0, 1);
  return sqrt(max(0, POINTED * POINTED - (POINTED - q) ** 2)) / sqrt(2 * POINTED - 1);
};
/** Where the lines lie on a side of so many metres. `stands`: columns, each of which wants to be on one. */
export function linesOf(long: number, stands: readonly number[]): number[] {
  const keep = [0];
  for (const s of [...new Set(stands.map(round))].sort((a, b) => a - b)) if (s - keep[keep.length - 1]! >= LEAST && long - s >= LEAST) keep.push(s);
  keep.push(long);
  const out = [0];
  for (let i = 1; i < keep.length; i++) {
    const [a, b] = [keep[i - 1]!, keep[i]!];
    const n = max(1, round((b - a) / EACH));
    for (let j = 1; j <= n; j++) out.push(round(a + ((b - a) * j) / n));
  }
  return out;
}

export interface Bays {
  room: RoomPlan;
  /** A corner of the room, in metres, and the lines from there on. */
  x0: number;
  z0: number;
  x: number[];
  z: number[];
  /** Where the vault begins and how much higher it gets. */
  low: number;
  tall: number;
  /** For every crossing of lines: whether something stands under it. */
  held: boolean[];
}
const known = new WeakMap<Place, (Bays | null)[]>();
/** The vaults of a place, by the number of the room. null: it has none of this kind. */
export function baysOf(p: Place): (Bays | null)[] {
  let all = known.get(p);
  if (all) return all;
  known.set(p, (all = []));
  for (const r of p.rooms) all[r.id] = bayed(p, r);
  return all;
}
function bayed(p: Place, r: RoomPlan): Bays | null {
  const c = (r.z + (r.d >> 1)) * p.w + r.x + (r.w >> 1);
  const land = BiomeRegistry[p.zone[c] && p.from ? p.from : p.biome];
  if (r.high < LOFTY || r.style === 'rock' || land.kin === 'woods' || land.kin === 'wilds' || !covered(p, c)) return null;
  const [x0, z0, w, d] = [r.x * CELL, r.z * CELL, r.w * CELL, r.d * CELL];
  const stands = p.decor.filter((q) => q.kind === 'column' && q.x > x0 && q.x < x0 + w && q.z > z0 && q.z < z0 + d).map((q) => [q.x - x0, q.z - z0] as const);
  const [x, z] = [linesOf(w, stands.map((s) => s[0])), linesOf(d, stands.map((s) => s[1]))];
  const held = z.flatMap((b, k) => x.map((a, i) => i === 0 || k === 0 || i === x.length - 1 || k === z.length - 1 || stands.some((s) => hypot(s[0] - a, s[1] - b) < 1.2)));
  return { room: r, x0, z0, x, z, low: p.high[c]!, tall: clamp(r.high * 0.3, 2.6, 4.3), held };
}
const place = (list: readonly number[], u: number): number => {
  let i = 0;
  while (i < list.length - 2 && u >= list[i + 1]!) i++;
  return i;
};
/** How high the vault is over its beginning, 0 to 1, at a point of the room. */
export function groin(b: Bays, x: number, z: number): number {
  const [u, v] = [x - b.x0, z - b.z0];
  const [i, k] = [place(b.x, u), place(b.z, v)];
  const [ax, bx, az, bz] = [b.x[i]!, b.x[i + 1]!, b.z[k]!, b.z[k + 1]!];
  const [s, t] = [clamp((u - ax) / (bx - ax), 0, 1), clamp((v - az) / (bz - az), 0, 1)];
  const h = max(arch(1 - abs(2 * s - 1)), arch(1 - abs(2 * t - 1)));
  const at = (t > 0.5 ? k + 1 : k) * b.x.length + (s > 0.5 ? i + 1 : i);
  return b.held[at] ? h : max(h, PENDANT);
}
/** Behind the line of a mixed room there is bare rock, above as well: 0 masonry, 1 rock. */
export function wild(r: RoomPlan | undefined, x: number, z: number): number {
  if (!r || r.style !== 'mixed' || !r.split) return r?.style === 'rock' ? 1 : 0;
  const s = r.split;
  return ease(-0.6, 1.4, (x - s.x) * s.nx + (z - s.z) * s.nz + 1.6 * (hills(x * 0.3, z * 0.3, 519) - 0.5));
}
/** Rock over a point. `far`: metres to the nearest wall. */
export const rocky = (high: number, room: number, far: number, x: number, z: number): number =>
  high + (1.5 + 0.12 * max(0, room - 5.5)) * ease(0, 5, far) + (2.6 + 0.1 * max(0, room - 5.5)) * (hills(x * 0.13, z * 0.13, 511) - 0.35) * ease(0.3, 3, far) + 0.9 * (hills(x * 0.41, z * 0.41, 512) - 0.5);

/** How high the vault is at the edge of a hole in it: there it is as high as it gets. */
export function crownAt(p: Place, b: Breach): number {
  const c = floor(b.z / CELL) * p.w + floor(b.x / CELL);
  const bays = baysOf(p)[p.room[c]!];
  const r = p.rooms.find((q) => q.id === p.room[c]);
  if (bays && wild(bays.room, b.x, b.z) < 0.5) return bays.low + bays.tall;
  return rocky(p.high[c]!, r?.high ?? 5.5, 5, b.x, b.z);
}
/** 1 at a hole, 0 from three metres beside it on: a vault is level where it has broken. */
export const level = (b: Breach, x: number, z: number): number => 1 - ease(b.r + 0.7, b.r + 3, hypot(x - b.x, z - b.z));
