import { covered } from '../../world/beyond';
import { gridHeight, type Outline } from '../../world/outline';
import { PIT, type Place } from '../../world/plan';

/** A piece of a line without a sharp corner in it: walls are built from one of its ends to the other. */
export interface Run {
  /** Its points, and how many metres along it each of them is. */
  x: number[];
  z: number[];
  s: number[];
  /** The cell each piece belongs to, and the one on the lower side. */
  cell: number[];
  low: number[];
  long: number;
  rock: 0 | 1;
  /** It stands over a drop. */
  pit: boolean;
  /** The corner at its beginning and at its end: above zero where walls meet around the room, below zero where stone juts into it. 0: none. */
  bend0: number;
  bend1: number;
  /** The way out of the wall at both ends, halfway to its neighbour. */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  closed: boolean;
  /** Another kind of wall goes on where it ends. */
  torn: boolean;
  /** A number of its own. */
  id: number;
}

const SHARP = 0.42;

/** Cuts a line at its corners. `flip`: it is looked at from the lower side. */
export function* runsOf(p: Place, l: Outline, flip: boolean, first: number): Generator<Run> {
  const all = l.pts.length;
  const segs = l.closed ? all : all - 1;
  // The pieces in the order in which they are walked: each one with its two points.
  const at = (j: number): number => ((j % segs) + segs) % segs;
  const A = (j: number) => (flip ? l.pts[(segs - 1 - at(j) + 1) % all]! : l.pts[at(j)]!);
  const B = (j: number) => (flip ? l.pts[segs - 1 - at(j)]! : l.pts[(at(j) + 1) % all]!);
  const own = (j: number) => (flip ? B(j) : A(j));
  /** The angle between two pieces: above zero to the side they look at. */
  const bend = (j: number): number => {
    const [a, b, d] = [A(j), B(j), B(j + 1)];
    const [ux, uz, vx, vz] = [b.x - a.x, b.z - a.z, d.x - b.x, d.z - b.z];
    return Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
  };
  const breaks = (j: number): boolean => {
    if (!l.closed && j === segs - 1) return true;
    const [a, b] = [own(j), own(j + 1)];
    if (a.rock !== b.rock || p.zone[a.cell] !== p.zone[b.cell] || Math.abs(bend(j)) > (a.rock ? 0.9 : SHARP)) return true;
    if (l.kind === 'wall' && a.cell !== b.cell && ((p.kind[a.cell] === PIT) !== (p.kind[b.cell] === PIT) || covered(p, a.cell) !== covered(p, b.cell))) return true;
    const q = B(j);
    if (a.cell !== b.cell && Math.abs(gridHeight(p, a.cell, q.x, q.z) - gridHeight(p, b.cell, q.x, q.z)) > 0.3) return true;
    return l.kind !== 'wall' && a.low !== b.low && a.low >= 0 && b.low >= 0 && Math.abs(gridHeight(p, a.low, q.x, q.z) - gridHeight(p, b.low, q.x, q.z)) > 0.3;
  };
  let from = 0;
  if (l.closed) {
    while (from < segs && !breaks(from - 1)) from++;
    if (from === segs) from = 0;
  }
  let id = first;
  for (let j = from; j < from + segs; ) {
    let e = j;
    while (e < from + segs - 1 && !breaks(e)) e++;
    const ring = l.closed && j === from && e === from + segs - 1 && !breaks(e);
    const q = own(j);
    const r: Run = { x: [], z: [], s: [], cell: [], low: [], long: 0, rock: q.rock, pit: l.kind === 'wall' && p.kind[q.cell] === PIT, bend0: 0, bend1: 0, ax: 0, az: 0, bx: 0, bz: 0, closed: ring, torn: !ring && (l.closed || e < from + segs - 1) && own(e + 1).rock !== q.rock, id: id++ };
    let s = 0;
    for (let w = j; w <= e; w++) {
      const [a, b] = [A(w), B(w)];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1e-3) continue;
      r.x.push(a.x);
      r.z.push(a.z);
      r.s.push(s);
      r.cell.push(own(w).cell);
      r.low.push(own(w).low);
      s += len;
    }
    const last = B(e);
    r.x.push(last.x);
    r.z.push(last.z);
    r.s.push(s);
    r.long = s;
    if (l.closed || j > from) r.bend0 = ring ? 0 : bend(j - 1);
    if (l.closed || e < from + segs - 1) r.bend1 = ring ? 0 : bend(e);
    if (r.x.length > 1) {
      const n = r.x.length;
      const way = (i: number, turn: number): [number, number] => {
        const [dx, dz] = [r.x[i + 1]! - r.x[i]!, r.z[i + 1]! - r.z[i]!];
        const a = Math.atan2(dx, -dz) + turn;
        // The way out of a piece that goes (dx, dz) is (-dz, dx), turned by half of the corner.
        return [Math.cos(a), Math.sin(a)];
      };
      [r.ax, r.az] = way(0, -r.bend0 / 2);
      [r.bx, r.bz] = way(n - 2, r.bend1 / 2);
      yield r;
    }
    j = e + 1;
  }
}

/** A point of a run, and the piece it lies on. */
export const spot = { x: 0, z: 0, nx: 0, nz: 0, j: 0 };
export function along(r: Run, s: number): typeof spot {
  const n = r.s.length - 1;
  let j = Math.min(spot.j, n - 1);
  while (j > 0 && r.s[j]! > s) j--;
  while (j < n - 1 && r.s[j + 1]! < s) j++;
  const len = r.s[j + 1]! - r.s[j]! || 1;
  const t = Math.max(-0.5, Math.min(1.5, (s - r.s[j]!) / len));
  const [dx, dz] = [r.x[j + 1]! - r.x[j]!, r.z[j + 1]! - r.z[j]!];
  spot.x = r.x[j]! + dx * t;
  spot.z = r.z[j]! + dz * t;
  spot.nx = -dz / len;
  spot.nz = dx / len;
  spot.j = j;
  return spot;
}
