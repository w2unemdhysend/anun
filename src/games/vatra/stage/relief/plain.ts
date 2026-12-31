import type { Slices } from '../../rendering/slices';
import { Mass } from './mass';

/** The two edges of the cubes whose corners become one: across, and up. A window is wider, so an outline keeps its battlements. */
export const COARSE = 1.2;
const TALL = 0.8;
/** What stands farther away goes into larger pieces: there are few of them then, and nobody turns his back on half of one. */
const PIECE = 56;
/** More corners than a place has. Three of them and a bit go into one number. */
const MOST = 1 << 17;

/**
 * The same stones as they look from far away: all corners in a small cube become one, right in the middle of them.
 * It moves for all faces that meet there, so nothing can open. Each side of a wall keeps a normal of its own.
 */
export function* plainOf(from: readonly Mass[]): Slices<Mass[]> {
  const out = new Map<number, { m: Mass; ids: Map<number, number>; seen: Set<number>; of: number[] }>();
  // One grid for the whole place: two pieces meet at the same corner.
  const spots = new Map<number, number>();
  const sum: number[] = [];
  let work = 0;
  for (const m of from) {
    const mx = m.pos[m.idx[0]! * 3]!;
    const mz = m.pos[m.idx[0]! * 3 + 2]!;
    const key = ((Math.floor(mx / PIECE) + 32) * 64 + Math.floor(mz / PIECE) + 32) * 2 + m.zone;
    let o = out.get(key);
    if (!o) out.set(key, (o = { m: new Mass(m.zone, false), ids: new Map(), seen: new Set(), of: [] }));
    const to = new Int32Array(m.n).fill(-1);
    const { ids, seen, of } = o;
    const id = (i: number): number => {
      if (to[i]! >= 0) return to[i]!;
      const q = i * 3;
      const [x, y, z] = [m.pos[q]!, m.pos[q + 1]!, m.pos[q + 2]!];
      const cube = ((Math.floor(x / COARSE) + 512) * 1024 + Math.floor(z / COARSE) + 512) * 256 + Math.floor(y / TALL) + 128;
      let s = spots.get(cube);
      if (s === undefined) {
        spots.set(cube, (s = sum.length / 4));
        sum.push(0, 0, 0, 0);
      }
      sum[s * 4] = sum[s * 4]! + x;
      sum[s * 4 + 1] = sum[s * 4 + 1]! + y;
      sum[s * 4 + 2] = sum[s * 4 + 2]! + z;
      sum[s * 4 + 3] = sum[s * 4 + 3]! + 1;
      const n = i * 4;
      const [nx, ny, nz] = [m.nor[n]!, m.nor[n + 1]!, m.nor[n + 2]!];
      const [ax, ay, az] = [Math.abs(nx), Math.abs(ny), Math.abs(nz)];
      const side = ay >= ax && ay >= az ? (ny > 0 ? 0 : 1) : ax > az ? (nx > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
      const mine = s * 6 + side;
      let v = ids.get(mine);
      if (v === undefined) {
        v = o!.m.v(x, y, z, nx / 127, ny / 127, nz / 127, 1);
        for (let k = 0; k < 4; k++) {
          o!.m.mix[v * 4 + k] = m.mix[n + k]!;
          o!.m.hue[v * 4 + k] = m.hue[n + k]!;
        }
        // The pictures go on from stone to stone: single stones are not to be told from here.
        o!.m.hue[v * 4 + 1] = 0;
        o!.m.hue[v * 4 + 2] = 0;
        ids.set(mine, v);
        of.push(s);
      }
      return (to[i] = v);
    };
    for (let i = 0; i < m.m; i += 3) {
      const [a, b, c] = [id(m.idx[i]!), id(m.idx[i + 1]!), id(m.idx[i + 2]!)];
      const [p, q, r] = [of[a]!, of[b]!, of[c]!];
      if (p !== q && q !== r && r !== p) {
        // Many small faces have become the same one.
        const [lo, hi] = [Math.min(p, q, r), Math.max(p, q, r)];
        const turned = (p < q ? 1 : 0) ^ (q < r ? 1 : 0) ^ (r < p ? 1 : 0);
        const one = ((lo * MOST + (p + q + r - lo - hi)) * MOST + hi) * 2 + turned;
        if (!seen.has(one)) {
          seen.add(one);
          o.m.t(a, b, c);
        }
      }
      if (++work % 1500 === 0) yield;
    }
    yield;
  }
  const all: Mass[] = [];
  for (const { m, of } of out.values()) {
    if (!m.m) continue;
    for (let v = 0; v < m.n; v++) {
      const s = of[v]! * 4;
      for (let k = 0; k < 3; k++) m.pos[v * 3 + k] = sum[s + k]! / sum[s + 3]!;
    }
    all.push(m);
    yield;
  }
  return all;
}
