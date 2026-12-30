import type { Slices } from '../../rendering/slices';
import { covered } from '../../world/beyond';
import { landAt } from '../../world/biomes/registry';
import { hills } from '../../world/chance';
import { gridHeight, rockAt } from '../../world/outline';
import { PIT, RAMP, type Place } from '../../world/plan';
import { FINE, RIM, STEP } from '../../world/reliefCraft';
import { mossAt, wholeAt } from '../../world/soil';
import type { Mass } from './mass';
import { ease, zoneOf, type Yard } from './site';

/** Slabs lie so deep in what is around them. More, and who stands where one is missing would hang in the air. */
export const BED = 0.07;
/** How much of the paving has to be whole before slabs are laid. */
export const LAID = 0.3;
/** Metres of it below the walls. */
const UNDER = 0.6;

/** How dark the ground is close to walls and under terraces. */
export const footing = (wall: number, edge: number): number => (1 - 0.5 * Math.exp(-Math.max(0, wall) * 1.9)) * (edge < 0 ? 1 - 0.45 * Math.exp(edge * 2.2) : 1);

/** The earth under everything: every point of the lattice, cut off at the rims of pits and at terraces. */
export function* ground(y: Yard): Slices {
  const { p, r, masses, fine } = y;
  const { w, d, lift, wall, pit, edge, own, low, mix } = r;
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
    const h = [sign * f[at]! + off, sign * f[at + w]! + off, sign * f[at + w + 1]! + off, sign * f[at + 1]! + off];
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
    for (let q = 1; q < n - 1; q++) m.t(ids[0]!, ids[q]!, ids[q + 1]!);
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
  for (let k = 0; k < d - 1; k++) {
    for (let i = 0; i < sw; i++) {
      const s = k * sw + i;
      c = own[s]!;
      if (c < 0) continue;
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
      under = ramp ? stairDepth(p, c) : 0;
      sx = ramp ? UP[p.dir[c]!]! : 0;
      sz = ramp ? UP[(p.dir[c]! + 3) & 3]! : 0;
      m.q(corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k));
    }
    if (k % 3 === 2) yield;
  }
  // It goes on under the walls, less far than those are thick: where they give way to the eye above, one would see it end in teeth.
  const on = new Map<number, number>();
  let edges: number[] = [];
  for (let s = 0; s < own.length; s++) {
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
  let many = 0;
  for (const [s, cell] of on) {
    const [i, k] = [s % sw, Math.floor(s / sw)];
    piece(masses.at((i + 0.5) * FINE, (k + 0.5) * FINE, zoneOf(p, cell)), cell, i, k, wall, 1, UNDER, false);
    if (++many % 800 === 0) yield;
  }
}
/** How much a flight climbs along x within a metre, by its way. */
const UP = [0.375, 0, -0.375, 0] as const;
/** How deep the ground lies under the steps of a flight. */
const stairDepth = (p: Place, c: number): number => {
  const land = landAt(p, c % p.w, Math.floor(c / p.w));
  return land.kin === 'woods' || land.kin === 'wilds' ? 0.02 : 0.28;
};
