import { drain } from '../rendering/slices';
import { cut } from '../stage/relief';
import { Masses } from '../stage/relief/mass';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { BIOMES, type Place } from '../world/plan';

export type V3 = [number, number, number];
/** All stones of a place, and whether a look from one point to another meets one of them, from whichever side. */
export class Stones {
  private readonly cells = new Map<number, number[]>();
  private readonly tris: number[] = [];
  constructor(all: Masses) {
    for (const m of all.all.values()) for (let t = 0; t < m.m; t += 3) {
      const [a, b, c] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
      const n = this.tris.length;
      for (const o of [a, b, c]) this.tris.push(m.pos[o]!, m.pos[o + 1]!, m.pos[o + 2]!);
      const q = this.tris;
      const [x0, x1] = [Math.min(q[n]!, q[n + 3]!, q[n + 6]!), Math.max(q[n]!, q[n + 3]!, q[n + 6]!)];
      const [z0, z1] = [Math.min(q[n + 2]!, q[n + 5]!, q[n + 8]!), Math.max(q[n + 2]!, q[n + 5]!, q[n + 8]!)];
      for (let k = Math.floor(z0); k <= Math.floor(z1); k++) for (let i = Math.floor(x0); i <= Math.floor(x1); i++) {
        const key = (i + 512) * 4096 + k + 512;
        const l = this.cells.get(key);
        if (l) l.push(n);
        else this.cells.set(key, [n]);
      }
    }
  }
  meets(a: V3, b: V3): boolean {
    return this.first(a, b, true) < 1;
  }
  /** Where on the way from one point to another the first stone is, 0 to 1, and 1 where there is none. `any`: one of them will do. */
  first(a: V3, b: V3, any = false): number {
    let least = 1;
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const steps = Math.ceil(Math.hypot(d[0], d[2]) / 0.3) + 1;
    const seen = new Set<number>();
    const look = (i: number, k: number): boolean => {
      const key = (i + 512) * 4096 + k + 512;
      if (seen.has(key)) return false;
      seen.add(key);
      for (const n of this.cells.get(key) ?? []) {
        const t = this.hit(n, a, d);
        if (t < least) least = t;
        if (any && t < 1) return true;
      }
      return false;
    };
    let [i, k] = [Math.floor(a[0]), Math.floor(a[2])];
    for (let s = 0; s <= steps; s++) {
      const [e, f] = [Math.floor(a[0] + (d[0] * s) / steps), Math.floor(a[2] + (d[2] * s) / steps)];
      // From one square into the one aslant of it a look goes through one of the two between them.
      if (look(e, f) || (e !== i && f !== k && (look(e, k) || look(i, f)))) return least;
      [i, k] = [e, f];
    }
    return least;
  }
  private hit(n: number, a: V3, d: V3): number {
    const q = this.tris;
    const [ux, uy, uz] = [q[n + 3]! - q[n]!, q[n + 4]! - q[n + 1]!, q[n + 5]! - q[n + 2]!];
    const [vx, vy, vz] = [q[n + 6]! - q[n]!, q[n + 7]! - q[n + 1]!, q[n + 8]! - q[n + 2]!];
    const [px, py, pz] = [d[1] * vz - d[2] * vy, d[2] * vx - d[0] * vz, d[0] * vy - d[1] * vx];
    const det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-12) return 1;
    const [tx, ty, tz] = [a[0] - q[n]!, a[1] - q[n + 1]!, a[2] - q[n + 2]!];
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < -1e-4 || u > 1.0001) return 1;
    const [rx, ry, rz] = [ty * uz - tz * uy, tz * ux - tx * uz, tx * uy - ty * ux];
    const v = (d[0] * rx + d[1] * ry + d[2] * rz) / det;
    if (v < -1e-4 || u + v > 1.0001) return 1;
    const t = (vx * rx + vy * ry + vz * rz) / det;
    return t > 0 && t < 1 ? t : 1;
  }
}

export const lands = BIOMES.map((biome, n) => dig({ biome, tier: 3, seed: 40 + n }));
const made = new Map<Place, Stones>();
export const stonesOf = (p: Place): Stones => {
  let s = made.get(p);
  if (!s) made.set(p, (s = new Stones(drain(cut(p, 2)))));
  return s;
};
export const landOf = (p: Place, c: number) => BiomeRegistry[p.zone[c] && p.from ? p.from : p.biome];
