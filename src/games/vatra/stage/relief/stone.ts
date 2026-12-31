import type { Mass } from './mass';

/**
 * One stone with a flat face. Its outline lies in a plane of its own: `o` a point of it, `u` and `v` the ways along it, and out of it goes u x v.
 */
export interface Plane {
  ox: number;
  oy: number;
  oz: number;
  ux: number;
  uy: number;
  uz: number;
  vx: number;
  vy: number;
  vz: number;
}
export interface Cut {
  /** How far its face stands out of the plane, and how much that rises along u and v. */
  out: number;
  tu: number;
  tv: number;
  /** How much of its edge is cut off. */
  bevel: number;
  /** How far its sides go down from the plane. */
  sink: number;
  /** It lies on a slope: its foot leans as its face does. Else that is level, and one that leans far would be turned inside out. */
  slope?: boolean;
  /** So much lower than its front the back of its top lies: the uppermost stone of an edge goes down into the ground behind it. */
  dip?: number;
  /** Its sides are no more than its bevel, which then goes all the way down. */
  low?: boolean;
  /** So far its face comes forward to a point somewhere in it, in flat facets, as broken rock does. */
  knob?: number;
  /** Where that point is, 0 to 1. */
  at?: number;
  /** It is seen from behind as well: it has a back, down where its sides end. */
  back?: boolean;
  /** How dark it is at its edge and down at its foot. */
  edge: number;
  foot: number;
}

/** The outline of the stone that is being made: whoever wants one fills these and says how many corners it has, against the clock. */
export const U = new Float64Array(24);
export const V = new Float64Array(24);
const iu = new Float64Array(24);
const iv = new Float64Array(24);
const mu = new Float64Array(24);
const mv = new Float64Array(24);
const ring = new Int32Array(72);

/** Makes a stone out of the first n corners of U and V. ao darkens all of it. What is smaller than `least` (twice its area) is left out. */
export function hew(m: Mass, n: number, p: Plane, c: Cut, ao = 1, least = 0.012): void {
  // Slivers are swept up.
  let area = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) area += U[j]! * V[i]! - U[i]! * V[j]!;
  if (area < least) return;
  const nx = p.uy * p.vz - p.uz * p.vy;
  const ny = p.uz * p.vx - p.ux * p.vz;
  const nz = p.ux * p.vy - p.uy * p.vx;
  // Its corners moved inwards, and the way out of each of them.
  const most = Math.sqrt(area) * 0.24;
  const by = Math.min(c.bevel, most);
  for (let i = 0; i < n; i++) {
    const a = i ? i - 1 : n - 1;
    const b = i < n - 1 ? i + 1 : 0;
    let [ax, ay, bx, by2] = [U[i]! - U[a]!, V[i]! - V[a]!, U[b]! - U[i]!, V[b]! - V[i]!];
    const la = Math.sqrt(ax * ax + ay * ay) || 1e-6;
    const lb = Math.sqrt(bx * bx + by2 * by2) || 1e-6;
    ax /= la;
    ay /= la;
    bx /= lb;
    by2 /= lb;
    let [x, y] = [ay + by2, -ax - bx];
    const l = Math.sqrt(x * x + y * y) || 1e-6;
    x /= l;
    y /= l;
    mu[i] = x;
    mv[i] = y;
    const k = by / Math.max(0.5, x * ay - y * ax);
    iu[i] = U[i]! - x * k;
    iv[i] = V[i]! - y * k;
  }
  const { tu, tv } = c;
  // The face leans.
  const fl = 1 / Math.sqrt(1 + tu * tu + tv * tv);
  const [fx, fy, fz] = [(nx - p.ux * tu - p.vx * tv) * fl, (ny - p.uy * tu - p.vy * tv) * fl, (nz - p.uz * tu - p.vz * tv) * fl];
  const rings = c.low ? 2 : 3;
  let mean = 0;
  if (c.dip) for (let i = 0; i < n; i++) mean += V[i]! / n;
  /** Where the corner i lies at its back. */
  const behind = (i: number): number => (c.dip && V[i]! > mean ? V[i]! - c.dip : V[i]!);
  for (let i = 0; i < n; i++) {
    const [a, b] = [iu[i]!, iv[i]!];
    const h = c.out + tu * a + tv * b;
    ring[i] = m.v(p.ox + p.ux * a + p.vx * b + nx * h, p.oy + p.uy * a + p.vy * b + ny * h, p.oz + p.uz * a + p.vz * b + nz * h, fx, fy, fz, ao, 0.12);
    const s = U[i]!;
    let t = V[i]!;
    const [ex, ey, ez] = [p.ux * mu[i]! + p.vx * mv[i]!, p.uy * mu[i]! + p.vy * mv[i]!, p.uz * mu[i]! + p.vz * mv[i]!];
    const foot = c.slope ? tu * s + tv * t - c.sink : -c.sink;
    const g = c.low ? foot : c.out + tu * s + tv * t - by * 0.8;
    const lean = rings === 3 ? 0.72 : 0.85;
    if (rings === 2) t = behind(i);
    const nl = 1 / Math.sqrt(1 + lean * lean);
    ring[n + i] = m.v(p.ox + p.ux * s + p.vx * t + nx * g, p.oy + p.uy * s + p.vy * t + ny * g, p.oz + p.uz * s + p.vz * t + nz * g, (nx * lean + ex) * nl, (ny * lean + ey) * nl, (nz * lean + ez) * nl, ao * (c.low ? (c.edge + c.foot) * 0.5 : c.edge), c.low ? 0.7 : 1);
    t = behind(i);
    if (rings === 3) ring[2 * n + i] = m.v(p.ox + p.ux * s + p.vx * t + nx * foot, p.oy + p.uy * s + p.vy * t + ny * foot, p.oz + p.uz * s + p.vz * t + nz * foot, ex, ey, ez, ao * c.foot, 0);
  }
  /** A part of its face. Where its outline crosses itself a part lies the other way round. */
  const fan = (i: number, j: number): void => {
    if ((iu[i]! - iu[0]!) * (iv[j]! - iv[0]!) < (iv[i]! - iv[0]!) * (iu[j]! - iu[0]!)) m.t(ring[0]!, ring[j]!, ring[i]!);
    else m.t(ring[0]!, ring[i]!, ring[j]!);
  };
  if (c.knob) {
    // One corner in the middle, and every facet its own way to look.
    let [su, sv, sum] = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const k = 0.35 + ((c.at! * 7.3 + i * 0.618) % 1) * 1.6;
      su += iu[i]! * k;
      sv += iv[i]! * k;
      sum += k;
    }
    su /= sum;
    sv /= sum;
    const h0 = c.out + tu * su + tv * sv + c.knob;
    for (let i = 0; i < n; i++) {
      const j = i < n - 1 ? i + 1 : 0;
      const [au, av, bu, bv] = [iu[i]! - su, iv[i]! - sv, iu[j]! - su, iv[j]! - sv];
      const ah = c.out + tu * iu[i]! + tv * iv[i]! - h0;
      const bh = c.out + tu * iu[j]! + tv * iv[j]! - h0;
      const flat = au * bv - av * bu;
      if (flat < 1e-4) {
        if (i && j) fan(i, j);
        continue;
      }
      // The slope of the facet along u and v.
      const gu = (ah * bv - bh * av) / flat;
      const gv = (bh * au - ah * bu) / flat;
      const l = 1 / Math.sqrt(1 + gu * gu + gv * gv);
      const [qx, qy, qz] = [(nx - p.ux * gu - p.vx * gv) * l, (ny - p.uy * gu - p.vy * gv) * l, (nz - p.uz * gu - p.vz * gv) * l];
      const put = (u: number, v: number, h: number, w: number): number => m.v(p.ox + p.ux * u + p.vx * v + nx * h, p.oy + p.uy * u + p.vy * v + ny * h, p.oz + p.uz * u + p.vz * v + nz * h, qx, qy, qz, ao, w);
      m.t(put(su, sv, h0, 0.25), put(iu[i]!, iv[i]!, ah + h0, 0.15), put(iu[j]!, iv[j]!, bh + h0, 0.15));
    }
  } else for (let i = 1; i < n - 1; i++) fan(i, i + 1);
  for (let r = 0; r < rings - 1; r++)
    for (let i = 0; i < n; i++) {
      const j = i < n - 1 ? i + 1 : 0;
      m.f(ring[r * n + n + i]!, ring[r * n + n + j]!, ring[r * n + j]!, ring[r * n + i]!);
    }
  if (!c.back) return;
  for (let i = 0; i < n; i++) ring[i] = m.v(p.ox + p.ux * U[i]! + p.vx * behind(i) - nx * c.sink, p.oy + p.uy * U[i]! + p.vy * behind(i) - ny * c.sink, p.oz + p.uz * U[i]! + p.vz * behind(i) - nz * c.sink, -nx, -ny, -nz, ao * c.edge, 0.1);
  for (let i = 1; i < n - 1; i++) m.t(ring[0]!, ring[i + 1]!, ring[i]!);
}

/** Leaves of the outline only what lies on the side of a line where a * u + b * v < c. Gives back how many corners are left. */
export function trim(n: number, a: number, b: number, c: number): number {
  let any = false;
  for (let i = 0; i < n; i++) if (a * U[i]! + b * V[i]! > c) any = true;
  if (!any) return n;
  let m = 0;
  for (let i = 0; i < n; i++) {
    const j = i < n - 1 ? i + 1 : 0;
    const [d, e] = [a * U[i]! + b * V[i]! - c, a * U[j]! + b * V[j]! - c];
    if (d <= 0) {
      iu[m] = U[i]!;
      iv[m++] = V[i]!;
    }
    if (d <= 0 !== e <= 0) {
      const t = d / (d - e);
      iu[m] = U[i]! + (U[j]! - U[i]!) * t;
      iv[m++] = V[i]! + (V[j]! - V[i]!) * t;
    }
  }
  // Two corners in one spot are one.
  let k = 0;
  for (let i = 0; i < m; i++) {
    const o = k ? k - 1 : -1;
    if (o >= 0 && Math.abs(iu[i]! - U[o]!) + Math.abs(iv[i]! - V[o]!) < 0.02) continue;
    U[k] = iu[i]!;
    V[k++] = iv[i]!;
  }
  while (k > 1 && Math.abs(U[0]! - U[k - 1]!) + Math.abs(V[0]! - V[k - 1]!) < 0.02) k--;
  return k < 3 ? 0 : k;
}
