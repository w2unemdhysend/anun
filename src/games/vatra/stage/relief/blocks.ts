import type { Slices } from '../../rendering/slices';
import { luck } from '../../world/chance';
import type { Craft } from './lands';
import type { Mass } from './mass';
import { along, spot, type Run } from './run';
import { clamp, lerp, zoneOf, type Steps, type Yard } from './site';
import { hew, U, V, type Cut, type Plane } from './stone';
import { inwards, MORTAR, stone, type Edge } from './walls';

interface Wall {
  /** From where to where it goes at a point of the run. Whole blocks lie there or none: it ends in steps close to `hi`. */
  lo: Edge;
  hi: Edge;
  steps: Steps;
  long: readonly [number, number];
  craft: Craft;
  /** From its face to its back. */
  deep: number;
  /** Somebody may see its back as well: hewn stones lie there too. Only for a wall without corners. */
  behind?: boolean;
}
interface Block {
  s: number;
  e: number;
  /** A part of it hangs over: what was under it has gone. */
  hangs: boolean;
}

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 0, vz: 0 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0, sink: MORTAR, edge: 0.7, foot: 0.35, low: true };

/** The same wall from its other side. */
function turned(run: Run, deep: number): Run {
  const n = run.s.length;
  const r: Run = { ...run, x: [], z: [], s: [], cell: [], low: [], ax: -run.bx, az: -run.bz, bx: -run.ax, bz: -run.az, id: run.id };
  for (let j = n - 1; j >= 0; j--) {
    spot.j = 0;
    const q = along(run, run.s[j]!);
    r.x.push(q.x - q.nx * deep);
    r.z.push(q.z - q.nz * deep);
    r.s.push(run.long - run.s[j]!);
    r.cell.push(run.cell[j]!);
    r.low.push(run.low[j]!);
  }
  return r;
}

/** Where an edge leaps up or down between two points: at the side of an opening. */
function leap(at: Edge, s: number, e: number): number {
  const many = Math.max(2, Math.ceil((e - s) / 0.12));
  for (let n = 0; n < many; n++) {
    let [a, b] = [lerp(s, e, n / many), lerp(s, e, (n + 1) / many)];
    if (Math.abs(at(b) - at(a)) < 0.7) continue;
    for (let k = 0; k < 12; k++) {
      const m = (a + b) / 2;
      if (Math.abs(at(m) - at(a)) > Math.abs(at(b) - at(m))) b = m;
      else a = m;
    }
    if (Math.abs(at(b) - at(a)) > 0.5) return (a + b) / 2;
  }
  return NaN;
}

/** Where an edge first crosses a height between two points. */
function crossing(at: Edge, level: number, s: number, e: number): number {
  const many = Math.max(2, Math.ceil((e - s) / 0.1));
  const over = at(s) > level;
  for (let n = 1; n <= many; n++) {
    let [a, b] = [lerp(s, e, (n - 1) / many), lerp(s, e, n / many)];
    if (at(b) > level === over) continue;
    for (let k = 0; k < 12; k++) {
      const m = (a + b) / 2;
      if (at(m) > level === over) a = m;
      else b = m;
    }
    return b;
  }
  return NaN;
}

/**
 * An old wall whose upper edge has fallen in. Every block goes all the way through it and lies on what is under it.
 * Where its neighbours are gone one sees its top, its ends, its back and what is over an opening: all of them are there.
 */
export function* blocks(y: Yard, run: Run, o: Wall): Slices {
  const { p, fine } = y;
  const { steps, craft, lo, hi, deep } = o;
  const zone = zoneOf(p, run.cell[0]!);
  const plain = fine < 2;
  // From far away, and on a weak device, they are twice as large.
  const stride = plain ? 2 : 1;
  let [low, top] = [Infinity, -Infinity];
  for (let s = 0; ; s += 0.5) {
    const at = Math.min(s, run.long);
    low = Math.min(low, lo(at));
    top = Math.max(top, hi(at));
    if (s >= run.long) break;
  }
  if (!(top - low > 0.05)) return;
  const seed = p.seed + run.id * 131;
  const [least, most] = [o.long[0] * stride, o.long[1] * stride];
  const rows: { y0: number; y1: number; q: number; all: Block[] }[] = [];
  for (let q = steps.below(low); q < steps.many && steps.line(q) < top; q += stride) {
    const [y0, y1] = [steps.line(q), steps.line(Math.min(q + stride, steps.many))];
    const under = rows[rows.length - 1]?.all ?? [];
    const all: Block[] = [];
    for (let n = 0, s = 0; s < run.long - 0.02; n++) {
      const g = luck(q, n, seed);
      let len = lerp(least, most, g * g * 0.4 + g * 0.6);
      // Corners are held together by long and short stones in turn.
      if (!n) len = run.bend0 ? ((q / stride + run.id) & 1 ? most * 0.86 : least * 1.05) : len * lerp(0.35, 1, luck(q, 91, seed));
      let e = s + len;
      if (run.long - e < least * 0.75) e = run.long;
      const rise = (at: number): number => clamp(lo(at), y0, y1);
      const side = leap(lo, s + 1e-3, Math.min(e + 0.03, run.long));
      // Above an opening the joints go on as if there were none.
      if (side === side && Math.abs(rise(side - 0.01) - rise(side + 0.01)) > 0.02) e = side;
      // Where the arch goes on from one row to the next both end at the same point.
      for (const level of [y0, y1]) {
        if (e - s < 0.1) break;
        const c = crossing(lo, level, s + 0.06, e - 0.02);
        if (c < e) e = c;
      }
      // Along an arch they are short, and each ends where that is.
      while (e - s > 0.24 && [0.25, 0.5, 0.75].some((t) => Math.abs(rise(lerp(s, e, t)) - lerp(rise(s + 1e-3), rise(e - 1e-3), t)) > 0.09)) e = s + (e - s) / 2;
      // What is left before a jamb belongs to the stone beside it: nobody lays a splinter.
      const last = all[all.length - 1];
      if (e - s < 0.2 && last && Math.abs(last.e - s) < 1e-6 && Math.abs(rise(s - 0.01) - rise(s + 0.01)) < 0.08) {
        last.e = s = e;
        continue;
      }
      let [rests, high, free, middle] = [0, 0, false, false];
      for (const t of [0.03, 0.27, 0.5, 0.73, 0.97]) {
        const at = lerp(s, e, t);
        const l = lo(at);
        high += hi(at) / 5;
        free ||= l < y1 - 0.07;
        if (l < y0 - 0.02 && !under.some((b) => at > b.s - 0.02 && at < b.e + 0.02)) continue;
        rests++;
        middle ||= t === 0.5;
      }
      // Old walls do not end evenly: one block has stayed, the next one is gone.
      if (middle && rests > 2 && free && (e - s > (y1 - y0) * 0.7 || high > y1 + 0.5) && high > lerp(y0, y1, lerp(0.1, 0.9, luck(q, n + 160, seed)))) all.push({ s, e, hangs: rests < 5 });
      s = e;
    }
    rows.push({ y0, y1, q, all });
  }

  const inside = inwards(run, deep);
  const other = o.behind ? turned(run, deep) : null;
  /** A point of the wall: so far along it, so far into it, so high. */
  const at = (s: number, d: number): [number, number] => {
    spot.j = 0;
    const q = along(run, clamp(s, 0, run.long));
    const [x, z] = [q.x, q.z];
    const [bx, bz] = inside(s, d);
    return [x + bx, z + bz];
  };
  type Corner = readonly [number, number, number];
  const flat = (m: Mass, a: Corner, b: Corner, c: Corner, d: Corner, ao: number): void => {
    // From its diagonals: where two of its corners are one, it is a triangle.
    const [ux, uy, uz, vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2], d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-5) return;
    [nx, ny, nz] = [nx / l, ny / l, nz / l];
    m.q(m.v(...a, nx, ny, nz, ao), m.v(...b, nx, ny, nz, ao), m.v(...c, nx, ny, nz, ao), m.v(...d, nx, ny, nz, ao));
  };
  /** A hewn face between four corners that lie in one plane, against the clock. */
  const face = (m: Mass, a: Corner, b: Corner, c: Corner, d: Corner, ao: number, out = 0.004): void => {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(ux, uy, uz);
    if (plain || l < 0.3) return flat(m, a, b, c, d, ao);
    [plane.ux, plane.uy, plane.uz] = [ux / l, uy / l, uz / l];
    let [vx, vy, vz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const k = vx * plane.ux + vy * plane.uy + vz * plane.uz;
    [vx, vy, vz] = [vx - plane.ux * k, vy - plane.uy * k, vz - plane.uz * k];
    const w = Math.hypot(vx, vy, vz);
    if (w < 0.2) return flat(m, a, b, c, d, ao);
    [plane.vx, plane.vy, plane.vz] = [vx / w, vy / w, vz / w];
    [plane.ox, plane.oy, plane.oz] = a;
    for (const [n, q] of [a, b, c, d].entries()) {
      const [dx, dy, dz] = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
      U[n] = dx * plane.ux + dy * plane.uy + dz * plane.uz;
      V[n] = dx * plane.vx + dy * plane.vy + dz * plane.vz;
    }
    cut.out = out;
    cut.bevel = craft.bevel * 0.9;
    hew(m, 4, plane, cut, ao);
  };

  const sheet = { hi: () => Infinity, steps, long: o.long, craft, stands: false };
  let count = 0;
  for (const [r, { y0, y1, q, all }] of rows.entries()) {
    const over = rows[r + 1]?.all ?? [];
    let dark = 0;
    for (const [n, { s, e, hangs }] of all.entries()) {
      const mid = (s + e) / 2;
      const [mx, mz] = at(mid, 0.1);
      const m = y.masses.at(mx, mz, zone);
      const foot = (t: number): number => clamp(lo(clamp(t, s + 2e-3, e - 2e-3)), y0, y1);
      const [a, b] = [luck(q, n + 40 + Math.round(s * 9), seed), luck(q, n + 80 + Math.round(s * 9), seed)];
      const paint = (moss: number, tint = 1): void => {
        m.built = 1;
        m.rock = 0;
        m.seed = a * 0.98 + 0.01;
        m.tint = 0.5 * lerp(0.76, 1.2, b) * tint;
        m.wet = 0;
        m.moss = craft.mossy * moss;
      };
      const [f0, f1] = [foot(s), foot(e)];
      if (!plain && n >= dark) {
        // What is behind and between the stones: one piece for as many of them as stand side by side on a straight line.
        let [last, end] = [n, e];
        const straight = (to: number): boolean => {
          const [i, j, k] = [at(s, 0), at(to, 0), at((s + to) / 2, 0)];
          return Math.hypot((i[0] + j[0]) / 2 - k[0], (i[1] + j[1]) / 2 - k[1]) < 2e-3;
        };
        const whole = (b: Block): boolean => [0, 0.5, 1].every((t) => lo(clamp(lerp(b.s, b.e, t), b.s + 2e-3, b.e - 2e-3)) <= y0);
        if (whole(all[n]!)) for (let next = all[n + 1]; next && Math.abs(next.s - end) < 1e-6 && next.e - s < 6 && whole(next) && straight(next.e); next = all[last + 1]) [last, end] = [last + 1, next.e];
        dark = last + 1;
        const f2 = last > n ? y0 : f1;
        paint(0.2, 0.5);
        m.built = 0.35;
        for (const d of other ? [MORTAR, deep - MORTAR] : [MORTAR]) {
          const [i, j] = d === MORTAR ? [at(s, d), at(end, d)] : [at(end, d), at(s, d)];
          const [g, h] = d === MORTAR ? [f0, f2] : [f2, f0];
          flat(m, [i[0], g, i[1]], [j[0], h, j[1]], [j[0], y1, j[1]], [i[0], y1, i[1]], 0.3);
        }
      }
      const [p0, p1] = [at(s, 0), at(e, 0)];
      const [b0, b1] = [at(s, deep), at(e, deep)];
      // Beside an arch and over its crown some are too thin to be hewn.
      const slim = plain || e - s < 0.2 || y1 - foot(mid) < 0.14;
      paint(0.4);
      if (slim) flat(m, [p0[0], f0, p0[1]], [p1[0], f1, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]], 0.95);
      else {
        const front = { ...sheet, lo: (t: number) => foot(t) + 0.12 };
        spot.j = 0;
        stone(y, run, front, zone, s, e, y0, y1, a, b, craft, 0, fine);
      }
      paint(0.4);
      if (other && !slim) {
        const back = { ...sheet, lo: (t: number) => foot(run.long - t) + 0.12 };
        spot.j = 0;
        stone(y, other, back, zone, run.long - e, run.long - s, y0, y1, b, a, craft, 0, fine);
        paint(0.4);
      } else flat(m, [b1[0], f1, b1[1]], [b0[0], f0, b0[1]], [b0[0], y1, b0[1]], [b1[0], y1, b1[1]], 0.8);
      // Its two ends, as far as nothing lies beside them. At a corner only the other wall could: that may be lower.
      const before = all.find((q) => Math.abs(q.e - s) < 1e-6);
      const after = all.find((q) => Math.abs(q.s - e) < 1e-6);
      const until = (next: Block | undefined, t: number, own: number): number => (next ? Math.max(own, clamp(lo(t), y0, y1)) : y1);
      const [t0, t1] = [until(before, s - 2e-3, f0), until(after, e + 2e-3, f1)];
      // The one at a corner is seldom seen: it is no more than closed.
      const [left, right] = [s <= 0 && run.bend0 ? flat : face, e >= run.long && run.bend1 ? flat : face];
      if (t0 - f0 > 0.02) left(m, [b0[0], f0, b0[1]], [p0[0], f0, p0[1]], [p0[0], t0, p0[1]], [b0[0], t0, b0[1]], 0.85);
      if (t1 - f1 > 0.02) right(m, [p1[0], f1, p1[1]], [b1[0], f1, b1[1]], [b1[0], t1, b1[1]], [p1[0], t1, p1[1]], 0.85);
      // Its underside, over an opening or where it hangs.
      if (hangs || f0 > y0 + 0.01 || f1 > y0 + 0.01) flat(m, [b0[0], f0, b0[1]], [b1[0], f1, b1[1]], [p1[0], f1, p1[1]], [p0[0], f0, p0[1]], 0.5);
      // Its top, where the next row leaves it free.
      paint(1);
      let from = s;
      for (const c of [...over, { s: e, e }] as const) {
        if (c.e < from) continue;
        const to = Math.min(c.s, e);
        if (to - from > 0.004) {
          const [l0, l1, k0, k1] = [at(from, 0), at(to, 0), at(from, deep), at(to, deep)];
          face(m, [l0[0], y1, l0[1]], [l1[0], y1, l1[1]], [k1[0], y1, k1[1]], [k0[0], y1, k0[1]], 1, 0.006 + 0.012 * b);
        }
        from = Math.max(from, c.e);
        if (from >= e) break;
      }
      if (++count % 40 === 0) yield;
    }
  }
}
