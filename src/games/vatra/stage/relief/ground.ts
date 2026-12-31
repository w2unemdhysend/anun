import type { Slices } from '../../rendering/slices';
import { covered } from '../../world/beyond';
import { landAt } from '../../world/biomes/registry';
import { hills } from '../../world/chance';
import { gridHeight, rockAt } from '../../world/outline';
import { CELL, PIT, RAMP, RISE, type Place } from '../../world/plan';
import { FINE, RIM, STEP } from '../../world/reliefCraft';
import { bedAt } from '../../world/beds';
import { mossAt, wholeAt } from '../../world/soil';
import { passingsOf } from '../../world/transitions';
import type { Mass } from './mass';
import { ease, zoneOf, type Yard } from './site';

/** Slabs lie so deep in what is around them. More, and who stands where one is missing would hang in the air. */
export const BED = 0.07;
/** How much of the paving has to be whole before slabs are laid. */
export const LAID = 0.3;
/** Metres of it below the walls. */
const UNDER = 0.6;

/** Metres that the ground of a land goes on into the next one: over its ground here, under it there. */
export const SKIRT = 2;
/** How far the ground of the other land lies above (or below) the ground at hand, so many metres behind the border. Never as high as a slab is thick. */
export const skirtAt = (x: number, z: number, far: number): number => {
  if (far <= 0) return 0;
  const n = hills(x * 0.9, z * 0.9, 63) * 0.65 + hills(x * 2.3, z * 2.3, 64) * 0.35;
  return 0.05 * Math.min(1, far * 3) - 0.32 * ease(0, 1, far / SKIRT + (n - 0.5) * 1.5);
};

/** How dark the ground is close to walls and under terraces. */
export const footing = (wall: number, edge: number): number => (1 - 0.5 * Math.exp(-Math.max(0, wall) * 1.9)) * (edge < 0 ? 1 - 0.45 * Math.exp(edge * 2.2) : 1);

/** The earth under everything: every point of the lattice, cut off at the rims of pits and at terraces. */
export function* ground(y: Yard): Slices {
  const { p, r, masses, fine } = y;
  const { w, d, lift, wall, pit, edge, own, low, mix, turn } = r;
  const sw = w - 1;
  // One corner for all squares around it, as long as they are of one height and in one piece.
  const seen = new Int32Array(w * d).fill(-1);
  const whose = new Int32Array(w * d);
  const tall = new Float32Array(w * d);
  const number = new Map<Mass, number>();
  const nameOf = (m: Mass): number => {
    let n = number.get(m);
    if (!n) number.set(m, (n = number.size + 1));
    return n;
  };
  const pictured = fine < 2;

  /** Sets what the ground is made of at a point, and gives back how far it lies below what one walks on. */
  const soil = (m: Mass, c: number, x: number, z: number): number => {
    const land = landAt(p, c % p.w, Math.floor(c / p.w));
    const nature = land.kin === 'woods' || land.kin === 'wilds';
    const whole = wholeAt(p, x, z, c);
    m.moss = mossAt(p, x, z, c) * y.craft(zoneOf(p, c)).mossy;
    m.wet = 0;
    m.seed = 0;
    if (pictured) {
      m.built = nature ? whole * 0.8 : Math.min(1, whole * 1.3);
      m.rock = 0;
      m.seed = 1;
      m.tint = 0.5;
      return 0;
    }
    m.built = 0;
    const bare = nature ? 0 : rockAt(p, c, x, z);
    const n = hills(x * 0.42, z * 0.42, 61) * 0.6 + hills(x * 1.3, z * 1.3, 62) * 0.4;
    m.rock = nature ? 0.75 * ease(0.62, 0.78, n) : bare ? ease(0.34, 0.6, n) : 0.55 * ease(0.55, 0.8, n);
    // A tree stands in earth.
    m.rock *= 1 - bedAt(p, x, z);
    const laid = ease(LAID - 0.12, LAID + 0.12, whole);
    m.tint = 0.5 * (1 - 0.35 * laid);
    if (nature) return BED * 0.55 * laid;
    return BED * laid + (1 - laid) * 0.05 * (1 - n);
  };

  const pu = new Float64Array(8);
  const pv = new Float64Array(8);
  const pe = new Float64Array(8);
  const ids = new Int32Array(8);
  /** A square of which only the part is there where f is above zero. */
  const piece = (m: Mass, c: number, i: number, k: number, f: Float32Array, sign: number, off: number, rim: boolean): void => {
    const at = k * w + i;
    const q4 = (f === edge && turn.get(k * sw + i)) || [f[at]!, f[at + 1]!, f[at + w]!, f[at + w + 1]!];
    const h = [sign * q4[0] + off, sign * q4[2] + off, sign * q4[3] + off, sign * q4[1] + off];
    const [us, vs] = [[0, 0, 1, 1], [0, 1, 1, 0]];
    let n = 0;
    for (let a = 0; a < 4; a++) {
      const b = (a + 1) & 3;
      if (h[a]! > 0) {
        [pu[n], pv[n], pe[n]] = [us[a]!, vs[a]!, 0];
        n++;
      }
      if (h[a]! > 0 !== h[b]! > 0) {
        const t = h[a]! / (h[a]! - h[b]!);
        [pu[n], pv[n], pe[n]] = [us[a]! + (us[b]! - us[a]!) * t, vs[a]! + (vs[b]! - vs[a]!) * t, 1];
        n++;
      }
    }
    if (n < 3) return;
    for (let q = 0; q < n; q++) {
      const [u, v] = [pu[q]!, pv[q]!];
      const [x, z] = [(i + u) * FINE, (k + v) * FINE];
      const l = (lift[at]! * (1 - u) + lift[at + 1]! * u) * (1 - v) + (lift[at + w]! * (1 - u) + lift[at + w + 1]! * u) * v;
      const down = soil(m, c, x, z);
      const yy = gridHeight(p, c, x, z) + l - down - (rim && pe[q] ? 0.05 : 0);
      ids[q] = m.v(x, yy, z, 0, 1, 0, footing(wall[at]!, sign < 0 ? -Math.abs(edge[at]!) : edge[at]!));
    }
    // Where the rim goes exactly through a corner two of its points are one.
    for (let q = 1; q < n - 1; q++) if (Math.abs((pu[q]! - pu[0]!) * (pv[q + 1]! - pv[0]!) - (pv[q]! - pv[0]!) * (pu[q + 1]! - pu[0]!)) > 1e-6) m.t(ids[0]!, ids[q]!, ids[q + 1]!);
  };

  /** How deep a square lies under the steps on it. A flight may have grown into the cell beside it, but its steps have not. */
  const deep = (s: number): number => {
    const e = own[s]!;
    return p.kind[e] === RAMP && Math.floor((Math.floor(s / sw) + 0.5) * (FINE / CELL)) * p.w + Math.floor(((s % sw) + 0.5) * (FINE / CELL)) === e ? stairDepth(p, e) : 0;
  };

  /* The square that is being laid. */
  let m!: Mass;
  let own1 = 0;
  let c = -1;
  let under = 0;
  let sx = 0;
  let sz = 0;
  const corner = (a: number, b: number): number => {
    const at = b * w + a;
    const cx = a * FINE;
    const cz = b * FINE;
    const l0 = lift[at]!;
    const h = gridHeight(p, c, cx, cz) + l0 - under;
    if (seen[at]! >= 0 && whose[at] === own1 && Math.abs(tall[at]! - h) < 0.01) return seen[at]!;
    const down = soil(m, c, cx, cz);
    const nx = (a ? lift[at - 1]! : l0) - (a < w - 1 ? lift[at + 1]! : l0) - sx;
    const nz = (b ? lift[at - w]! : l0) - (b < d - 1 ? lift[at + w]! : l0) - sz;
    const il = 1 / Math.sqrt(1 + nx * nx + nz * nz);
    const id = m.v(cx, h - down, cz, nx * il, il, nz * il, footing(wall[at]!, edge[at]!));
    seen[at] = id;
    whose[at] = own1;
    tall[at] = h;
    return id;
  };
  const wide = fine ? null : even(y);
  const bw = sw >> 1;
  const whole = (i: number, k: number): boolean => i >= 0 && k >= 0 && i < bw && k < (d - 1) >> 1 && !!wide![k * bw + i];
  for (let k = 0; k < d - 1; k++) {
    for (let i = 0; i < sw; i++) {
      const s = k * sw + i;
      c = own[s]!;
      if (c < 0) continue;
      const large = !!wide && whole(i >> 1, k >> 1);
      if (large && (i & 1 || k & 1)) continue;
      const f = mix[s]!;
      const x = (i + 0.5) * FINE;
      const z = (k + 0.5) * FINE;
      if (f & RIM) {
        piece(masses.at(x, z, zoneOf(p, c)), c, i, k, pit, 1, 0, true);
        continue;
      }
      if (f & STEP) {
        piece(masses.at(x, z, zoneOf(p, c)), c, i, k, edge, 1, 0, false);
        const l = low[s]!;
        if (l >= 0 && p.kind[l] !== PIT) piece(masses.at(x, z, zoneOf(p, l)), l, i, k, edge, -1, 0.2, false);
        continue;
      }
      if (p.kind[c] === PIT) continue;
      const now = masses.at(x, z, zoneOf(p, c));
      if (now !== m) {
        m = now;
        own1 = nameOf(m);
      }
      // Flights of stairs are laid on top of it.
      const ramp = p.kind[c] === RAMP;
      under = deep(s);
      sx = ramp ? UP[p.dir[c]!]! : 0;
      sz = ramp ? UP[(p.dir[c]! + 3) & 3]! : 0;
      if (!large) {
        m.q(corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k));
        continue;
      }
      // Beside small ones it has their corners as well, or there would be cracks.
      const [a, b] = [i >> 1, k >> 1];
      const [west, south, east, north] = [whole(a - 1, b), whole(a, b + 1), whole(a + 1, b), whole(a, b - 1)];
      if (west && south && east && north) {
        m.q(corner(i, k), corner(i, k + 2), corner(i + 2, k + 2), corner(i + 2, k));
        continue;
      }
      let n = 0;
      ids[n++] = corner(i, k);
      if (!west) ids[n++] = corner(i, k + 1);
      ids[n++] = corner(i, k + 2);
      if (!south) ids[n++] = corner(i + 1, k + 2);
      ids[n++] = corner(i + 2, k + 2);
      if (!east) ids[n++] = corner(i + 2, k + 1);
      ids[n++] = corner(i + 2, k);
      if (!north) ids[n++] = corner(i + 1, k);
      const mid = corner(i + 1, k + 1);
      for (let q = 0; q < n; q++) m.t(mid, ids[q]!, ids[q + 1 === n ? 0 : q + 1]!);
    }
    yield;
  }
  // Where the ground of one cell lies higher than that of its neighbour (over a flight of stairs it does, by what the last step is lower) there is earth between them.
  for (let k = 0; k < d - 1; k++) {
    for (let i = 0; i < sw; i++) {
      const s = k * sw + i;
      for (const [o, ax, az, bx, bz] of [[1, 1, 0, 1, 1], [sw, 1, 1, 0, 1]] as const) {
        if (own[s]! < 0 || (o === 1 ? i + 1 >= sw : k + 2 >= d) || own[s + o]! < 0) continue;
        const both = mix[s]! | mix[s + o]!;
        if (both & RIM) continue;
        const [g0, g1] = [(k + az) * w + i + ax, (k + bz) * w + i + bx];
        // Beside a terrace there are two: one up to its edge, and one on the ground below it.
        for (const sign of both & STEP ? [1, -1] : [1]) {
          const [e, f] = [s, s + o].map((q) => (sign < 0 && mix[q]! & STEP ? low[q]! : own[q]!)) as [number, number];
          // Where two lands meet each goes on under the other one (below).
          if (e < 0 || f < 0 || p.kind[e] === PIT || p.kind[f] === PIT || p.zone[e] !== p.zone[f]) continue;
          const [de, df] = [mix[s]! & STEP ? 0 : deep(s), mix[s + o]! & STEP ? 0 : deep(s + o)];
          if (e === f && de === df) continue;
          let [t0, t1] = [0, 1];
          if (both & STEP) {
            const [r0, r1] = [sign * edge[g0]!, sign * edge[g1]!];
            if (r0 <= 0 && r1 <= 0) continue;
            if (r0 < 0) t0 = r0 / (r0 - r1);
            if (r1 < 0) t1 = r0 / (r0 - r1);
          }
          const [x0, z0, x1, z1] = [(i + ax + (bx - ax) * t0) * FINE, (k + az + (bz - az) * t0) * FINE, (i + ax + (bx - ax) * t1) * FINE, (k + az + (bz - az) * t1) * FINE];
          const high = (q: number, depth: number, x: number, z: number, t: number): number =>
            gridHeight(p, q, x, z) + lift[g0]! * (1 - t) + lift[g1]! * t - depth - soil(masses.at(x, z, zoneOf(p, q)), q, x, z);
          const [e0, e1, f0, f1] = [high(e, de, x0, z0, t0), high(e, de, x1, z1, t1), high(f, df, x0, z0, t0), high(f, df, x1, z1, t1)];
          // More than that is a terrace, and has a wall (steps.ts).
          const most = Math.max(Math.abs(e0 - f0), Math.abs(e1 - f1));
          if (most < 0.004 || most > 0.6) continue;
          // It looks from the higher one to the lower one.
          const down = e0 + e1 > f0 + f1;
          const m = masses.at(x0, z0, zoneOf(p, down ? e : f));
          soil(m, down ? e : f, x0, z0);
          const [nx, nz] = [(o === 1 ? 1 : 0) * (down ? 1 : -1), (o === 1 ? 0 : 1) * (down ? 1 : -1)];
          const ao = footing(wall[s]!, 0) * 0.8;
          const [a, b, g, h] = [m.v(x0, e0, z0, nx, 0, nz, ao), m.v(x1, e1, z1, nx, 0, nz, ao), m.v(x1, f1, z1, nx, 0, nz, ao * 0.6), m.v(x0, f0, z0, nx, 0, nz, ao * 0.6)];
          m.f(a, b, g, h);
        }
      }
    }
    if (k % 24 === 23) yield;
  }
  // It goes on under the walls, less far than those are thick: where they give way to the eye above, one would see it end in teeth.
  const on = new Map<number, number>();
  let edges: number[] = [];
  for (let s = 0; s < own.length; s++) {
    if (s % 8192 === 8191) yield;
    c = own[s]!;
    if (c >= 0 && p.kind[c] !== PIT && !(mix[s]! & (RIM | STEP)) && (landAt(p, c % p.w, Math.floor(c / p.w)).rim !== 'abyss' || covered(p, c))) edges.push(s);
  }
  for (let ring = 0; ring < 2; ring++) {
    const next: number[] = [];
    for (const s of edges) {
      const [i, k] = [s % sw, Math.floor(s / sw)];
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const e = s + b * sw + a;
        if (i + a < 0 || i + a >= sw || k + b < 0 || k + b >= d - 1 || own[e]! >= 0 || on.has(e)) continue;
        on.set(e, on.get(s) ?? own[s]!);
        next.push(e);
      }
    }
    edges = next;
    yield;
  }
  // Where two lands meet neither ends in a line: each goes on into the other one, and dives under it at a different place everywhere.
  for (const q of passingsOf(p)) for (const side of [1, -1] as const) {
    const [zone, home] = side > 0 ? ([1, q.cell] as const) : ([0, q.cell + q.nx + q.nz * p.w] as const);
    const [half, steps] = [q.wide / 2 + 1.5, Math.round(SKIRT / FINE)];
    const along = Math.ceil((half * 2) / FINE);
    let last: number[] = [];
    for (let b = 0; b <= steps; b++) {
      const row: number[] = [];
      for (let a = 0; a <= along; a++) {
        const [e, f] = [a * FINE - half, b * FINE * side];
        const [x, z] = [q.x + q.nz * e + q.nx * f, q.z - q.nx * e + q.nz * f];
        const [i, k] = [Math.round(x / FINE), Math.round(z / FINE)];
        const at = k * w + i;
        // Whose ground is under it: that of the square a little farther in.
        const under = Math.floor((z + q.nz * side * 0.1) / CELL) * p.w + Math.floor((x + q.nx * side * 0.1) / CELL);
        const m = masses.at(q.x, q.z, zone);
        if (i < 0 || k < 0 || i >= w || k >= d || !p.kind[under] || p.kind[under] === PIT || zoneOf(p, under) === zone) {
          row.push(-1);
          continue;
        }
        // At the border itself it is as high as the ground it goes on from, and farther in it follows the ground there: slabs lie in a bed, sand does not.
        const there = soil(m, under, x, z);
        const here = soil(m, home, x, z);
        const down = b ? there : here;
        const h = (s: number, t: number): number => (lift[at + s + t * w] ?? lift[at]!) + skirtAt(x + s * FINE, z + t * FINE, b * FINE);
        const [gx, gz] = [h(-1, 0) - h(1, 0), h(0, -1) - h(0, 1)];
        const il = 1 / Math.sqrt(1 + gx * gx + gz * gz);
        row.push(m.v(x, gridHeight(p, under, x, z) + lift[at]! - down + skirtAt(x, z, b * FINE), z, gx * il, il, gz * il, footing(wall[at]!, edge[at]!)));
      }
      const m = masses.at(q.x, q.z, zone);
      for (let a = 0; b && a < along; a++) {
        const [i0, i1, i2, i3] = [last[a]!, last[a + 1]!, row[a + 1]!, row[a]!];
        if (Math.min(i0, i1, i2, i3) < 0) continue;
        if (side > 0) m.q(i0, i3, i2, i1);
        else m.q(i0, i1, i2, i3);
      }
      last = row;
    }
    yield;
  }
  let many = 0;
  for (const [s, cell] of on) {
    const [i, k] = [s % sw, Math.floor(s / sw)];
    piece(masses.at((i + 0.5) * FINE, (k + 0.5) * FINE, zoneOf(p, cell)), cell, i, k, wall, 1, UNDER, false);
    if (++many % 160 === 0) yield;
  }
}
/** For weak machines: which squares of a metre may stay whole, because they are level enough, and light, moss and paving change evenly over them. */
function even({ p, r }: Yard): Uint8Array {
  const { w, d, lift, wall, edge, own, mix } = r;
  const sw = w - 1;
  const [bw, bd] = [sw >> 1, (d - 1) >> 1];
  const out = new Uint8Array(bw * bd);
  const light = (at: number): number => footing(wall[at]!, edge[at]!);
  for (let b = 0; b < bd; b++) for (let a = 0; a < bw; a++) {
    const [i, k] = [a * 2, b * 2];
    const s = k * sw + i;
    const c = own[s]!;
    if (c < 0 || p.kind[c] === PIT || p.kind[c] === RAMP || own[s + 1] !== c || own[s + sw] !== c || own[s + sw + 1] !== c) continue;
    if ((mix[s]! | mix[s + 1]! | mix[s + sw]! | mix[s + sw + 1]!) & (RIM | STEP)) continue;
    const at = k * w + i;
    const [n0, n1, n2, n3] = [at, at + 2, at + w * 2, at + w * 2 + 2];
    const flat = (f: (n: number) => number, most: number): boolean => {
      const [q0, q1, q2, q3] = [f(n0), f(n1), f(n2), f(n3)];
      return Math.abs(f(at + 1) - (q0 + q1) / 2) < most && Math.abs(f(at + w) - (q0 + q2) / 2) < most && Math.abs(f(at + w * 2 + 1) - (q2 + q3) / 2) < most && Math.abs(f(at + w + 2) - (q1 + q3) / 2) < most && Math.abs(f(at + w + 1) - (q0 + q1 + q2 + q3) / 4) < most;
    };
    if (!flat((n) => lift[n]!, 0.015) || !flat(light, 0.035)) continue;
    const [x, z] = [i * FINE, k * FINE];
    let [lo, hi] = [1, 0];
    for (const [u, v] of [[0, 0], [2, 0], [0, 2], [2, 2]] as const) {
      const q = wholeAt(p, x + u * FINE, z + v * FINE, c);
      lo = Math.min(lo, q);
      hi = Math.max(hi, q);
    }
    if (hi - lo < 0.3) out[b * bw + a] = 1;
  }
  return out;
}
/** How much a flight climbs along x within a metre, by its way. */
const UP = [RISE / CELL, 0, -RISE / CELL, 0] as const;
/** How deep the ground lies under the steps of a flight. */
const stairDepth = (p: Place, c: number): number => {
  const land = landAt(p, c % p.w, Math.floor(c / p.w));
  return land.kin === 'woods' || land.kin === 'wilds' ? 0.02 : 0.28;
};
