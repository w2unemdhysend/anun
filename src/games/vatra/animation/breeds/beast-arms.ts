import { hypot, seat, unit, type M, type V } from './beast-bones';

/** An arm of two bones that brings the wrist to a place. Its elbow points where it is told to and never jumps to the other side. */
export class Arm {
  private readonly rest: readonly [V, V, V];
  private readonly fore: readonly [V, V, V];
  /** To which side its elbow is hinged, seen from the body: only kept while it is told where to point. */
  private readonly side: V = [0, 0, 0];
  private readonly shin: V = [0, 0, 0];
  private readonly l1: number;
  private readonly l2: number;
  /** `at`: shoulder, elbow, wrist as the model stands. */
  constructor(private readonly at: readonly [V, V, V], private readonly upper: M, private readonly lower: M) {
    const [s, e, w] = at;
    const [a, b] = [less(e, s), less(w, e)];
    [this.l1, this.l2] = [hypot(...a), hypot(...b)];
    const d = unit(less(w, s));
    const k = a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
    const n = unit(cross([0, 0, 0], [a[0] - d[0] * k, a[1] - d[1] * k, a[2] - d[2] * k], d));
    unit(a);
    unit(b);
    this.rest = [a, n, cross([0, 0, 0], n, a)];
    this.fore = [b, n, cross([0, 0, 0], n, b)];
  }

  /** Which way its bones point now: three numbers for the upper one, three for the lower one, seen from a body that is turned like this. */
  points(o: Float64Array, hull: M): void {
    const [{ upper, lower }, a, b] = [this, this.rest[0], this.fore[0]];
    for (let r = 0; r < 3; r++) {
      e[r] = upper[r * 4]! * a[0] + upper[r * 4 + 1]! * a[1] + upper[r * 4 + 2]! * a[2];
      q[r] = lower[r * 4]! * b[0] + lower[r * 4 + 1]! * b[1] + lower[r * 4 + 2]! * b[2];
    }
    const side = this.rest[1];
    for (let r = 0; r < 3; r++) p[r] = lower[r * 4]! * side[0] + lower[r * 4 + 1]! * side[1] + lower[r * 4 + 2]! * side[2];
    for (let r = 0; r < 3; r++) n[r] = upper[r * 4]! * side[0] + upper[r * 4 + 1]! * side[1] + upper[r * 4 + 2]! * side[2];
    for (let c = 0; c < 3; c++) {
      if (hull !== NONE) {
        this.side[c] = hull[c]! * n[0] + hull[4 + c]! * n[1] + hull[8 + c]! * n[2];
        this.shin[c] = hull[c]! * p[0] + hull[4 + c]! * p[1] + hull[8 + c]! * p[2];
      }
      o[c] = hull[c]! * e[0] + hull[4 + c]! * e[1] + hull[8 + c]! * e[2];
      o[3 + c] = hull[c]! * q[0] + hull[4 + c]! * q[1] + hull[8 + c]! * q[2];
    }
  }
  /** It points where these six numbers say. `k`: how much of that, against how it is already. When it is stretched its hinge may be anywhere: it turns there by `most` radians. */
  point(s: V, o: Float64Array, hull: M, k: number, most: number): void {
    if (k < 1) this.points(own, NONE);
    for (let r = 0; r < 3; r++) {
      e[r] = hull[r * 4]! * o[0]! + hull[r * 4 + 1]! * o[1]! + hull[r * 4 + 2]! * o[2]!;
      q[r] = hull[r * 4]! * o[3]! + hull[r * 4 + 1]! * o[4]! + hull[r * 4 + 2]! * o[5]!;
    }
    unit(e);
    unit(q);
    if (k < 1)
      for (let r = 0; r < 3; r++) {
        e[r] = e[r]! * k + own[r]! * (1 - k);
        q[r] = q[r]! * k + own[3 + r]! * (1 - k);
      }
    unit(e);
    unit(q);
    unit(cross(n, e, q));
    lay(this.upper, this.rest, e, eased(this.side, hull, e, most));
    seat(this.upper, s[0], s[1], s[2], this.at[0]);
    lay(this.lower, this.fore, q, eased(this.shin, hull, q, most));
    seat(this.lower, s[0] + e[0] * this.l1, s[1] + e[1] * this.l1, s[2] + e[2] * this.l1, this.at[1]);
  }

  /** `s`: where the shoulder is, `w`: where the wrist should be, `out`: where the elbow points. The wrist comes back as near as it gets. */
  solve(s: V, w: V, out: V): void {
    const { l1, l2 } = this;
    let far = hypot(w[0] - s[0], w[1] - s[1], w[2] - s[2]) || 1e-6;
    d[0] = (w[0] - s[0]) / far;
    d[1] = (w[1] - s[1]) / far;
    d[2] = (w[2] - s[2]) / far;
    far = Math.max(Math.abs(l1 - l2) + 0.02, Math.min((l1 + l2) * 0.985, far));
    const k = out[0] * d[0] + out[1] * d[1] + out[2] * d[2];
    p[0] = out[0] - d[0] * k;
    p[1] = out[1] - d[1] * k;
    p[2] = out[2] - d[2] * k;
    unit(p);
    cross(n, p, d);
    const along = (l1 * l1 + far * far - l2 * l2) / (2 * far);
    const up = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    e[0] = d[0] * along + p[0] * up;
    e[1] = d[1] * along + p[1] * up;
    e[2] = d[2] * along + p[2] * up;
    w[0] = s[0] + d[0] * far;
    w[1] = s[1] + d[1] * far;
    w[2] = s[2] + d[2] * far;
    q[0] = w[0] - s[0] - e[0];
    q[1] = w[1] - s[1] - e[1];
    q[2] = w[2] - s[2] - e[2];
    lay(this.upper, this.rest, e, n);
    seat(this.upper, s[0], s[1], s[2], this.at[0]);
    lay(this.lower, this.fore, q, n);
    seat(this.lower, s[0] + e[0], s[1] + e[1], s[2] + e[2], this.at[1]);
  }
}
const [d, p, n, e, q, b3]: V[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] as V[] as [V, V, V, V, V, V];
const a3: V = [0, 0, 0];
const own = new Float64Array(6);
const NONE: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function cross(o: V, a: V, b: V): V {
  const [x, y, z] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  o[0] = x;
  o[1] = y;
  o[2] = z;
  return o;
}
/** From the side where the hinge of a bone was towards `n`, around the bone, and not further than `most`. */
function eased(side: V, hull: M, along: V, most: number): V {
  for (let r = 0; r < 3; r++) d[r] = hull[r * 4]! * side[0] + hull[r * 4 + 1]! * side[1] + hull[r * 4 + 2]! * side[2];
  cross(p, d, n);
  const off = Math.atan2(p[0] * along[0] + p[1] * along[1] + p[2] * along[2], d[0] * n[0] + d[1] * n[1] + d[2] * n[2]);
  twist(p, n, along, Math.max(-most, Math.min(most, off)) - off);
  for (let c = 0; c < 3; c++) side[c] = hull[c]! * p[0] + hull[4 + c]! * p[1] + hull[8 + c]! * p[2];
  return p;
}
/** v turned around the axis a, on which it stands. */
function twist(o: V, v: V, a: V, angle: number): void {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  cross(b3, a, v);
  for (let r = 0; r < 3; r++) o[r] = v[r]! * c + b3[r]! * s;
}
/** The turn that brings the three directions of rest to these. */
function lay(o: M, rest: readonly [V, V, V], along: V, side: V): void {
  a3[0] = along[0];
  a3[1] = along[1];
  a3[2] = along[2];
  unit(a3);
  cross(b3, side, a3);
  const [r0, r1, r2] = rest;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 4 + c] = a3[r]! * r0[c]! + side[r]! * r1[c]! + b3[r]! * r2[c]!;
}
