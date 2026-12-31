import { Mesh, Vector3, Vector4 } from 'three';
import type { Building } from '../../rendering/scenery';
import type { Uniforms } from '../../rendering/shared';
import type { Slices } from '../../rendering/slices';
import { afarOf, DIP, type Afar, type Afoot } from '../../world/afar';
import { hills, luck } from '../../world/chance';
import type { BiomeId, Place } from '../../world/plan';
import { AFAR } from '../glsl-afar';
import type { Rgb } from '../fx';
import type { Slot } from '../looks';
import { broken, type Spot } from './broken';
import { Mass } from './mass';
import { ease } from './site';

const { cos, sin, PI, hypot, max, min, sqrt, abs, floor } = Math;
/** So many different directions a corner of the box is rounded into. */
const FAN = 14;
/** Beside a way the ground inside of the box is cut into so many pieces on each side. */
const FINE = 4;
/** A face of rock right over a town has no edge longer than this. */
const CRAG = 2.4;
/** Where a small piece is asked whether a way lies under it: its corners, its edges and its middle. */
const EVEN = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]] as const;

/** What a thing is made of: how much of it is built, rock and a colour of its own. */
interface Stuff {
  built?: number;
  rock?: number;
  own?: number;
  hue: Rgb;
  /** Light in its windows. */
  home?: number;
}
/** Leaves, bark, roofs and ice, land by land. Half of it (0.5) leaves a picture as it is. */
const LEAF: Partial<Record<BiomeId, Rgb>> = { pinewood: [0.024, 0.046, 0.03], jungle: [0.036, 0.072, 0.018], ashwood: [0.034, 0.027, 0.025] };
const ROOF: Partial<Record<BiomeId, Rgb>> = { citadel: [0.17, 0.085, 0.055], canals: [0.12, 0.062, 0.05] };
const MASON: Rgb = [0.25, 0.25, 0.25];
const ICE: Rgb = [0.36, 0.5, 0.62];
const FLOAT: Rgb = [0.2, 0.18, 0.27];

class Far {
  readonly m = new Mass(0, false);
  paint({ built = 0, rock = 0, own = 0, hue, home = 0 }: Stuff): void {
    const { m } = this;
    [m.built, m.rock, m.moss] = [built, rock, own];
    [m.tint, m.seed, this.blue, m.wet] = [sqrt(hue[0]), sqrt(hue[1]), sqrt(hue[2]), home];
  }
  private blue = 0;
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, ao: number): number {
    return this.m.v(x, y, z, nx, ny, nz, ao, this.blue);
  }
  /** A flat piece with four corners, against the clock. */
  flat(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[] | null, low = 1, top = 1): void {
    const [ux, uy, uz] = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const e = d ?? c;
    const [vx, vy, vz] = [e[0]! - a[0]!, e[1]! - a[1]!, e[2]! - a[2]!];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = hypot(nx, ny, nz) || 1;
    [nx, ny, nz] = [nx / l, ny / l, nz / l];
    const at = (p: readonly number[], ao: number): number => this.v(p[0]!, p[1]!, p[2]!, nx, ny, nz, ao);
    const [i, j, k] = [at(a, low), at(b, low), at(c, top)];
    if (d) this.m.q(i, j, k, at(d, top));
    else this.m.t(i, j, k);
  }
  /** Four walls and a lid; `lean`: how much of its width is left at the top. */
  box(x: number, y: number, z: number, wide: number, high: number, deep: number, turn: number, lean = 1, lid = true, low = 0.45): void {
    const [c, s] = [cos(turn), sin(turn)];
    const at = (u: number, h: number, v: number, k: number): number[] => [x + (u * c - v * s) * k, y + h, z + (u * s + v * c) * k];
    const [w, d] = [wide / 2, deep / 2];
    const ring = [[-w, -d], [-w, d], [w, d], [w, -d]] as const;
    for (let i = 0; i < 4; i++) {
      const [a, b] = [ring[i]!, ring[(i + 1) & 3]!];
      this.flat(at(a[0], 0, a[1], 1), at(b[0], 0, b[1], 1), at(b[0], high, b[1], lean), at(a[0], high, a[1], lean), low, 0.95);
    }
    if (lid && lean > 0.02) this.flat(at(-w, high, -d, lean), at(-w, high, d, lean), at(w, high, d, lean), at(w, high, -d, lean));
  }
  /** Rings of corners on top of each other. `rings`: height, how wide, how dark. `soft`: one goes over into the next. */
  round(x: number, y: number, z: number, sides: number, turn: number, rings: readonly (readonly [h: number, r: number, ao: number])[], soft = true, rough: (i: number, n: number) => number = () => 1): void {
    const n = rings.length;
    const at = (i: number, q: number): [number, number, number] => {
      const [h, r] = rings[q]!;
      const g = turn + ((i % sides) / sides) * PI * 2;
      const k = r * rough(i % sides, q);
      return [x + cos(g) * k, y + h, z + sin(g) * k];
    };
    if (!soft) {
      for (let q = 0; q + 1 < n; q++) for (let i = 0; i < sides; i++) {
        const [a, b, c, d] = [at(i, q), at(i, q + 1), at(i + 1, q + 1), at(i + 1, q)];
        const [low, top] = [rings[q]![2], rings[q + 1]![2]];
        if (rings[q + 1]![1] < 0.01) this.flat(a, b, d, null, (low + top) / 2, low);
        else if (rings[q]![1] < 0.01) this.flat(a, b, c, null, low, top);
        else this.flat(d, a, b, c, low, top);
      }
      return;
    }
    let before: number[] = [];
    for (let q = 0; q < n; q++) {
      const [lo, hi] = [rings[max(0, q - 1)]!, rings[min(n - 1, q + 1)]!];
      const [dh, dr] = [hi[0] - lo[0], hi[1] - lo[1]];
      const l = hypot(dh, dr) || 1;
      const now: number[] = [];
      for (let i = 0; i < sides; i++) {
        const [a, b, c] = at(i, q);
        const g = turn + (i / sides) * PI * 2;
        now.push(this.v(a, b, c, cos(g) * (dh / l), -dr / l, sin(g) * (dh / l), rings[q]![2]));
      }
      if (q) for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (rings[q]![1] < 0.01) this.m.t(before[j]!, before[i]!, now[i]!);
        else if (rings[q - 1]![1] < 0.01) this.m.t(before[i]!, now[i]!, now[j]!);
        else this.m.q(before[j]!, before[i]!, now[i]!, now[j]!);
      }
      before = now;
    }
  }
}

/** The shape of everything beyond a place, in one piece. Its first `soil` corners are the ground. */
export function* cutAfar(p: Place, reach: number, fine: boolean): Slices<{ mass: Mass; far: Afar; soil: number } | null> {
  const a = yield* afarOf(p, reach);
  if (!a) return null;
  yield;
  const f = new Far();
  if (a.land !== 'astral') {
    yield* land(f, a, fine);
    yield* gaps(f, a);
  }
  const soil = f.m.m;
  if (a.sea === a.sea) yield* water(f, a);
  let n = 0;
  for (const q of a.things) {
    MAKE[q.what](f, q, a, fine);
    if (++n % 60 === 0) yield;
  }
  return { mass: f.m, far: a, soil };
}

/** Where the far ground begins it lies over the near one here and there: that has more hollows than it has corners. A slope goes down from its edge, or one would look in under it. `u`, `v`: away from it. */
function hang(f: Far, a: Afar, p: Spot, q: Spot, u: number, v: number): void {
  let [low, bare, over] = [Infinity, false, -Infinity];
  const n = max(2, Math.ceil(hypot(q[0] - p[0], q[2] - p[2])));
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = [0, 1, 2].map((o) => p[o]! + ((q[o]! - p[o]!) * i) / n) as [number, number, number];
    for (const out of [-0.5, 0.5, 1.5]) {
      const l = a.least(x + u * out, z + v * out);
      // Never down into a way.
      if (l === Infinity) {
        if (out > 1) continue;
        return;
      }
      over = max(over, l);
      const h = a.near(x + u * out, z + v * out);
      if (h !== h) continue;
      low = min(low, h);
      bare ||= h < y;
    }
  }
  low = max(low - 0.5, over);
  if (!bare || low >= max(p[1], q[1]) - 0.05) return;
  f.paint({ rock: 0.5, hue: MASON });
  const [nx, ny] = [0.86, 0.51];
  const at = (s: Spot, y: number, ao: number): number => f.v(s[0], y, s[2], u * nx, ny, v * nx, ao);
  f.m.f(at(p, min(p[1] - 0.02, low), 0.6), at(q, min(q[1] - 0.02, low), 0.6), at(q, q[1], 0.85), at(p, p[1], 0.85));
}

/** The ground: a net around the box whose meshes get wider the farther out they lie. */
function* land(f: Far, a: Afar, fine: boolean): Slices {
  const { x0, z0, x1, z1 } = a.box;
  // Where along the edge its threads begin, and which way each goes.
  const threads: { x: number; z: number; u: number; v: number }[] = [];
  const every = fine ? 6 : 9;
  const row = (ax: number, az: number, bx: number, bz: number, u: number, v: number): void => {
    const n = max(1, Math.round(hypot(bx - ax, bz - az) / every));
    for (let i = 0; i <= n; i++) threads.push({ x: ax + ((bx - ax) * i) / n, z: az + ((bz - az) * i) / n, u, v });
  };
  const fan = (x: number, z: number, from: number): void => {
    for (let i = 1; i < FAN; i++) {
      const g = from + ((i / FAN) * PI) / 2;
      threads.push({ x, z, u: cos(g), v: sin(g) });
    }
  };
  row(x0, z0, x1, z0, 0, -1);
  fan(x1, z0, -PI / 2);
  row(x1, z0, x1, z1, 1, 0);
  fan(x1, z1, 0);
  row(x1, z1, x0, z1, 0, 1);
  fan(x0, z1, PI / 2);
  row(x0, z1, x0, z0, -1, 0);
  fan(x0, z0, PI);
  const rows = [0, 1.6, 3.6];
  for (let step = fine ? 2.6 : 4; rows.at(-1)! < a.reach; step = min(step * (fine ? 1.17 : 1.26), 13)) rows.push(rows.at(-1)! + step);
  const wide = threads.length;
  const ids = new Int32Array(rows.length * wide).fill(-1);
  const tall = new Float32Array(rows.length * wide);
  const bare = a.land === 'coast' ? 0.45 : a.land === 'dunes' ? 0.75 : a.land === 'jungle' ? 0.9 : 0.6;
  for (let q = 0; q < rows.length; q++) {
    for (let i = 0; i < wide; i++) {
      const s = threads[i]!;
      const [x, z] = [s.x + s.u * rows[q]!, s.z + s.v * rows[q]!];
      const h = a.high(x, z);
      tall[q * wide + i] = h;
      if (h !== h) continue;
      const e = 1.5 + rows[q]! * 0.02;
      const beside = (u: number, v: number): number => {
        const o = a.high(x + u, z + v);
        return o === o ? o : h - 2;
      };
      const [gx, gz] = [(beside(e, 0) - beside(-e, 0)) / (2 * e), (beside(0, e) - beside(0, -e)) / (2 * e)];
      const steep = hypot(gx, gz);
      const l = 1 / hypot(1, steep);
      // The colour of a hill of green is that of what grows on it.
      const green = a.land === 'jungle' ? 0.75 * ease(8, 26, rows[q]!) : 0;
      const rock = min(0.94, ease(bare - 0.2, bare + 0.5, steep)) * (1 - green * 0.6);
      f.paint({ rock, own: green, hue: green ? LEAF.jungle! : MASON });
      // Hollows are darker than what stands out.
      const round = (beside(e * 4, 0) + beside(-e * 4, 0) + beside(0, e * 4) + beside(0, -e * 4)) / 4 - h;
      ids[q * wide + i] = f.v(x, h - (q ? 0 : DIP), z, -gx * l, l, -gz * l, 1 - 0.55 * ease(0, 9 + rows[q]! * 0.05, round) - (q < 2 ? 0.15 : 0));
      if (i % 48 === 47) yield;
    }
  }
  for (let i = 0; i < wide; i++) {
    const [s, t] = [threads[i]!, threads[(i + 1) % wide]!];
    const [g, h] = [tall[i]!, tall[(i + 1) % wide]!];
    if (g === g && h === h && hypot(t.x - s.x, t.z - s.z) > 0.1) hang(f, a, [s.x, g - DIP, s.z], [t.x, h - DIP, t.z], -s.u, -s.v);
  }
  for (let q = 0; q + 1 < rows.length; q++) for (let i = 0; i < wide; i++) {
    const j = (i + 1) % wide;
    const [a0, b0, c0, d0] = [ids[q * wide + i]!, ids[q * wide + j]!, ids[(q + 1) * wide + j]!, ids[(q + 1) * wide + i]!];
    if (a0 < 0 || b0 < 0 || c0 < 0 || d0 < 0) {
      if (a0 >= 0 && b0 >= 0 && c0 >= 0) f.m.t(a0, b0, c0);
      else if (a0 >= 0 && c0 >= 0 && d0 >= 0) f.m.t(a0, c0, d0);
      else if (a0 >= 0 && b0 >= 0 && d0 >= 0) f.m.t(a0, b0, d0);
      else if (b0 >= 0 && c0 >= 0 && d0 >= 0) f.m.t(b0, c0, d0);
      continue;
    }
    // Along the shorter way across, or ridges would get teeth.
    if (abs(tall[q * wide + i]! - tall[(q + 1) * wide + j]!) < abs(tall[q * wide + j]! - tall[(q + 1) * wide + i]!)) f.m.q(a0, b0, c0, d0);
    else f.m.q(b0, c0, d0, a0);
  }
}

/**
 * The ground inside of the box wherever nothing else is: whoever stands high up looks over the first roofs and into it.
 * Over a hall it lies on top of its vault and beside it in the street: the slope between them must never come down across the gate that leads from one to the other.
 */
function* gaps(f: Far, a: Afar): Slices {
  const { x0, z0, x1, z1 } = a.box;
  const step = 4;
  const [w, d] = [Math.ceil((x1 - x0) / step), Math.ceil((z1 - z0) / step)];
  const at = (i: number, k: number): [number, number] => [min(x1, x0 + i * step), min(z1, z0 + k * step)];
  const tall = (x: number, z: number): number => {
    const h = a.inside(x, z);
    return h === h ? h : a.base;
  };
  // How steep it is, every two metres.
  const row = 2 * w + 1;
  const steeps = new Float32Array(row * (2 * d + 1)).fill(-1);
  const steepAt = (x: number, z: number): number => {
    const [i, k] = [min(2 * w, max(0, Math.round((x - x0) / 2))), min(2 * d, max(0, Math.round((z - z0) / 2)))];
    const n = k * row + i;
    if (steeps[n]! < 0) {
      const [m, o] = [x0 + i * 2, z0 + k * 2];
      steeps[n] = hypot(tall(m + 2, o) - tall(m - 2, o), tall(m, o + 2) - tall(m, o - 2)) / 4;
    }
    return steeps[n]!;
  };
  // How far it is from there to where somebody walks under the sky: what lies farther away is made of larger pieces.
  const away = new Float32Array(w * d).fill(999);
  for (let c = 0; c < w * d; c++) for (const [e, o] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]] as const) if (a.least(x0 + ((c % w) + e) * step, z0 + (floor(c / w) + o) * step) === Infinity) away[c] = 0;
  yield;
  for (const back of [false, true]) for (let n = 0; n < w * d; n++) {
    const c = back ? w * d - 1 - n : n;
    const [i, k, s] = [c % w, floor(c / w), back ? 1 : -1];
    const from = (u: number, v: number, far: number): void => {
      if (i + u >= 0 && i + u < w && k + v >= 0 && k + v < d) away[c] = min(away[c]!, away[(k + v) * w + i + u]! + far);
    };
    from(s, 0, step);
    from(0, s, step);
    from(s, s, step * 1.4);
    from(-s, s, step * 1.4);
  }
  yield;
  const cragAt = (x: number, z: number): number => CRAG + 0.07 * max(0, away[min(d - 1, max(0, floor((z - z0) / step))) * w + min(w - 1, max(0, floor((x - x0) / step)))]! - 12);
  /** Over a way it stays above its vault. */
  const over = (x: number, h: number, z: number): Spot => {
    const l = a.least(x, z);
    return [x, l < Infinity ? max(h, l) : h, z];
  };
  /** What touches a way is cut into pieces of a metre first; the way across one stays whole. */
  const byWay = (p: Spot, q: Spot): Spot | null => {
    if (hypot(q[0] - p[0], q[2] - p[2]) < 1.45) return null;
    for (let n = 0; n <= FINE; n++) if (a.least(p[0] + ((q[0] - p[0]) * n) / FINE, p[2] + ((q[2] - p[2]) * n) / FINE) !== -Infinity) return over((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
    return null;
  };
  /** Steep ground is a face of rock: it is cut smaller. */
  const bySteep = (p: Spot, q: Spot): Spot | null => {
    const [x, y, z] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    const wide = hypot(q[0] - p[0], q[2] - p[2]);
    const long = hypot(wide, q[1] - p[1]);
    if (long < cragAt(x, z)) return null;
    // As steep as anywhere along it: a long edge that stayed whole beside short ones that break would be cut around for ever.
    let steep = wide > 0.01 ? abs(q[1] - p[1]) / wide : 9;
    for (let n = 0; n <= 2 * FINE && steep < 0.55; n++) steep = steepAt(p[0] + ((q[0] - p[0]) * n) / 2 / FINE, p[2] + ((q[2] - p[2]) * n) / 2 / FINE);
    return steep < 0.55 ? null : [x, y, z];
  };
  /** The pieces of a face of rock stand out of it and back: never beside a way, and not where the land outside begins. */
  const rough = (s: Spot): Spot => {
    const [x, y, z] = s;
    if (a.least(x, z) !== -Infinity) return over(x, y, z);
    let out = 1.25 * ease(0.4, 1.3, steepAt(x, z)) * ease(1, 4, min(x - x0, x1 - x, z - z0, z1 - z));
    if (out < 0.02) return s;
    for (const [i, k] of AROUND8) if (a.least(x + i * 1.8, z + k * 1.8) !== -Infinity) return s;
    // Cracks go up through it, and its layers lie nearly level.
    const wave = (n: number): number => 1.3 * hills(x * 0.23 + n, z * 0.23 + y * 0.12, n) + 0.7 * hills(x * 0.5 + y * 0.35, z * 0.5 - y * 0.3 + n, n + 1) - 1;
    out *= 1 - 0.35 * hills(y * 0.6, x * 0.05 + z * 0.05, 620);
    return [x + out * wave(621), y + 0.9 * out * wave(625), z + out * wave(623)];
  };
  const soft = new Map<string, number>();
  /** Edges that belong to one piece only: where the ground ends. With the third corner of that piece. */
  const ends = new Map<string, readonly [Spot, Spot, Spot]>();
  const lay = (...whole: [Spot, Spot, Spot]): void => {
    const [p, q, r] = [rough(whole[0]), rough(whole[1]), rough(whole[2])];
    const [ux, uy, uz, vx, vy, vz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = hypot(nx, ny, nz);
    if (l < 1e-6) return;
    const up = ny / l;
    const rock = max(0.1, 0.94 * ease(0.1, 0.3, 1 - up));
    // A face of rock has edges, and its picture lies on each piece as that lies. Gentle ground is round.
    const hard = up < 0.86;
    f.paint({ rock, hue: MASON });
    const put = (s: Spot): number => {
      const [x, y, z] = s;
      if (hard) return f.v(x, y, z, nx / l, ny / l, nz / l, 0.58 + 0.42 * hills(x * 0.35 + y * 0.3, z * 0.35 - y * 0.3, 624));
      const key = `${x},${y},${z}`;
      const had = soft.get(key);
      if (had !== undefined) return had;
      const [gx, gz] = [(tall(x + 2, z) - tall(x - 2, z)) / 4, (tall(x, z + 2) - tall(x, z - 2)) / 4];
      const t = 1 / hypot(1, gx, gz);
      const id = f.v(x, y, z, -gx * t, t, -gz * t, 0.8);
      soft.set(key, id);
      return id;
    };
    f.m.t(put(p), put(q), put(r));
    for (const [s, t, o] of [[p, q, r], [q, r, p], [r, p, q]] as const) {
      const [m, n] = [`${s[0]},${s[1]},${s[2]}`, `${t[0]},${t[1]},${t[2]}`];
      const key = m < n ? `${m} ${n}` : `${n} ${m}`;
      if (!ends.delete(key)) ends.set(key, [s, t, o]);
    }
  };
  const piece = (p: Spot, q: Spot, r: Spot): void => broken(p, q, r, byWay, (s, t, u) => {
    // None where a way has no vault.
    for (const [i, j, k] of EVEN) if (a.least(s[0] * i + t[0] * j + u[0] * k, s[2] * i + t[2] * j + u[2] * k) === Infinity) return;
    broken(s, t, u, bySteep, lay);
  });
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < w; i++) {
      const [x, z] = at(i, k);
      const [u, v] = at(i + 1, k + 1);
      const spots = [[x, z], [u, z], [x, v], [u, v], [(x + u) / 2, (z + v) / 2]] as const;
      // Something is missing there, and nobody walks near it.
      if (!spots.some(([m, n]) => a.open(m, n)) || spots.some(([m, n]) => { const h = a.inside(m, n); return h !== h; })) continue;
      const [p, q, r, s] = [over(x, tall(x, z), z), over(x, tall(x, v), v), over(u, tall(u, v), v), over(u, tall(u, z), z)];
      // Along the shorter way across, or ridges would get teeth.
      if (abs(p[1] - r[1]) < abs(q[1] - s[1])) {
        piece(p, q, r);
        piece(p, r, s);
      } else {
        piece(q, r, s);
        piece(q, s, p);
      }
    }
    yield;
  }
  let many = 0;
  for (const [p, q, o] of ends.values()) {
    const l = hypot(q[0] - p[0], q[2] - p[2]);
    if (l < 0.05) continue;
    const [u, v] = [(q[2] - p[2]) / l, (p[0] - q[0]) / l];
    const way = (o[0] - p[0]) * u + (o[2] - p[2]) * v > 0 ? -1 : 1;
    hang(f, a, p, q, u * way, v * way);
    if (++many % 200 === 0) yield;
  }
}
/** The sea goes on from where the waves of the place end (stage/liquid.ts): below them it begins, a little deeper, and is as high as they are where they have gone flat. */
const AROUND8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;
function* water(f: Far, a: Afar): Slices {
  const { x0, z0, x1, z1 } = a.box;
  f.paint({ own: 1, hue: [0.03, 0.045, 0.05], home: 1 });
  const most = a.reach + 20;
  // Wide pieces outside, narrow ones where it meets the coast.
  const lines = (from: number, to: number): number[] => {
    const out: number[] = [];
    for (let q = Math.ceil(most / 22); q > 0; q--) out.push(from - q * 22);
    const n = Math.ceil((to - from) / 5.5);
    for (let q = 0; q <= n; q++) out.push(from + ((to - from) * q) / n);
    for (let q = 1; q <= most / 22 + 1; q++) out.push(to + q * 22);
    return out;
  };
  const [xs, zs] = [lines(x0, x1), lines(z0, z1)];
  const outside = (x: number, z: number): number => hypot(x - max(x0, min(x1, x)), z - max(z0, min(z1, z)));
  const ids = new Int32Array(xs.length * zs.length).fill(-1);
  const corner = (i: number, k: number): number => {
    const c = k * xs.length + i;
    if (ids[c]! >= 0) return ids[c]!;
    const [x, z] = [xs[i]!, zs[k]!];
    const t = outside(x, z) > 0 ? 1 : ease(20, 36, a.behind(x, z));
    return (ids[c] = f.v(x, a.sea - 0.05 - 0.9 * (1 - t), z, 0, 1, 0, 1));
  };
  const wet = (x: number, z: number): boolean => {
    if (outside(x, z) <= 0) return a.salt(x, z) && a.behind(x, z) > 1.5;
    const h = a.high(x, z);
    return h !== h || h < a.sea + 1;
  };
  for (let k = 0; k < zs.length - 1; k++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const [mx, mz] = [(xs[i]! + xs[i + 1]!) / 2, (zs[k]! + zs[k + 1]!) / 2];
      if (outside(mx, mz) > most) continue;
      // Under the land nobody needs it, only some way under its edge.
      const [hx, hz] = [(xs[i + 1]! - xs[i]!) / 2 + 7, (zs[k + 1]! - zs[k]!) / 2 + 7];
      if (!wet(mx, mz) && !AROUND8.some(([u, v]) => wet(mx + u * hx, mz + v * hz))) continue;
      f.m.q(corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k));
    }
    if (k % 6 === 5) yield;
  }
}

/* ------------------------------------------------------------ things */

type Make = (f: Far, q: Afoot, a: Afar, fine: boolean) => void;
const away = (q: Afoot, a: Afar): number => hypot(q.x - max(a.box.x0, min(a.box.x1, q.x)), q.z - max(a.box.z0, min(a.box.z1, q.z)));
const jagged = (own: number, much: number) => (i: number, n: number): number => 1 - much / 2 + much * luck(i, n, floor(own * 1e4));
const masonry = (a: Afar, home = 0): Stuff => ({ built: 1, hue: a.land === 'astral' ? FLOAT : MASON, home });
const roof = (a: Afar): Stuff => (ROOF[a.land] ? { own: 1, hue: ROOF[a.land]! } : { built: 1, hue: [0.16, 0.16, 0.17] });

/** A house with its two slopes. */
const house: Make = (f, q, a) => {
  const { x, y, z, wide, turn } = q;
  const deep = wide * (0.62 + q.own * 0.2);
  const [c, s] = [cos(turn), sin(turn)];
  const [w, d] = [wide / 2, deep / 2];
  const at = (u: number, h: number, v: number): number[] => [x + u * c - v * s, y + h, z + u * s + v * c];
  const wall = q.high * 0.62;
  f.paint(masonry(a, 0.5));
  f.box(x, y, z, wide, wall, deep, turn, 1, false);
  f.flat(at(-w, wall, d), at(-w, wall, -d), at(-w, q.high, 0), null, 0.9, 0.9);
  f.flat(at(w, wall, -d), at(w, wall, d), at(w, q.high, 0), null, 0.9, 0.9);
  const e = 0.5;
  const drop = wall - e * ((q.high - wall) / d);
  const k = roof(a);
  f.paint({ ...k, hue: k.hue.map((v) => v * (0.7 + 0.6 * q.own)) as unknown as Rgb });
  f.flat(at(-w - e, drop, d + e), at(w + e, drop, d + e), at(w + e, q.high, 0), at(-w - e, q.high, 0), 0.75, 1);
  f.flat(at(w + e, drop, -d - e), at(-w - e, drop, -d - e), at(-w - e, q.high, 0), at(w + e, q.high, 0), 0.75, 1);
  // A chimney.
  if (q.own > 0.4) {
    f.paint(masonry(a));
    const [u, v] = [x + c * w * 0.45, z + s * w * 0.45];
    f.box(u, y + q.high - 1.6, v, 1, 2.9, 0.9, turn);
  }
};
/** Four corners and a crown of teeth, or a pointed roof. What stands by itself for long has lost a piece. */
const tower: Make = (f, q, a) => {
  const { x, y, z, wide, high, turn } = q;
  const broken = q.own < 0.45 && a.land !== 'canals';
  f.paint(masonry(a, 0.35));
  if (broken) {
    // Its upper edge goes down on one side.
    const [c, s] = [cos(turn), sin(turn)];
    const w = wide / 2;
    const tops = [1, 0.93, 0.68, 0.86].map((k, i) => high * (k - 0.08 * luck(i, 3, floor(q.own * 1e4))));
    const ring = [[-w, -w], [-w, w], [w, w], [w, -w]] as const;
    const at = (i: number, h: number): number[] => [x + ring[i & 3]![0] * c - ring[i & 3]![1] * s, y + h, z + ring[i & 3]![0] * s + ring[i & 3]![1] * c];
    for (let i = 0; i < 4; i++) {
      f.flat(at(i, 0), at(i + 1, 0), at(i + 1, tops[(i + 1) & 3]!), at(i, tops[i]!), 0.45, 0.95);
      f.flat(at(i + 1, 0), at(i, 0), at(i, tops[i]!), at(i + 1, tops[(i + 1) & 3]!), 0.2, 0.5);
    }
    return;
  }
  f.box(x, y, z, wide, high * 0.8, wide, turn);
  f.box(x, y + high * 0.8, z, wide * 1.18, high * 0.07, wide * 1.18, turn, 1, true, 0.5);
  if (q.own > 0.68 || a.land === 'canals') {
    f.paint(roof(a));
    f.box(x, y + high * 0.87, z, wide * 1.2, high * 0.3, wide * 1.2, turn, 0.01, false, 0.8);
  } else for (let i = 0; i < 4; i++) {
    const g = turn + (i * PI) / 2;
    f.box(x + (cos(g) - sin(g)) * wide * 0.46, y + high * 0.87, z + (sin(g) + cos(g)) * wide * 0.46, wide * 0.26, high * 0.055, wide * 0.26, turn);
  }
};
const spire: Make = (f, q, a) => {
  const { x, y, z, wide, high, turn } = q;
  f.paint(masonry(a, 0.3));
  f.box(x, y, z, wide, high * 0.56, wide, turn);
  f.box(x, y + high * 0.56, z, wide * 0.84, high * 0.1, wide * 0.84, turn);
  f.paint(roof(a));
  f.round(x, y + high * 0.66, z, 8, turn + PI / 8, [[0, wide * 0.52, 0.7], [high * 0.34, 0.001, 1]], false);
};
const dome: Make = (f, q, a) => {
  const { x, y, z, wide, high, turn } = q;
  const r = wide / 2;
  f.paint(masonry(a, 0.3));
  f.box(x, y, z, wide * 1.5, high * 0.32, wide * 1.15, turn);
  f.round(x, y + high * 0.32, z, 12, turn, [[0, r, 0.5], [high * 0.16, r, 0.95]], false);
  f.paint(roof(a));
  const rings: [number, number, number][] = [];
  for (let i = 0; i <= 6; i++) rings.push([high * 0.48 + sin((i / 6) * PI * 0.48) * high * 0.38, r * 1.05 * cos((i / 6) * PI * 0.48), 0.75 + i * 0.04]);
  f.round(x, y, z, 14, turn, rings);
  f.paint(masonry(a));
  f.round(x, y + high * 0.84, z, 6, turn, [[0, r * 0.2, 0.6], [high * 0.09, r * 0.2, 0.9], [high * 0.18, 0.001, 1]], false);
};
/** A castle: a block that has steps, four towers, one of them higher. */
const keep: Make = (f, q, a) => {
  const { x, y, z, wide, high, turn } = q;
  const foot = 8;
  f.paint(masonry(a, 0.5));
  f.box(x, y - foot, z, wide, high * 0.5 + foot, wide * 0.8, turn, 0.97);
  f.box(x, y + high * 0.5, z, wide * 0.55, high * 0.2, wide * 0.5, turn);
  const [c, s] = [cos(turn), sin(turn)];
  for (let i = 0; i < 4; i++) {
    const [u, v] = [(i & 1 ? 0.5 : -0.5) * wide, (i & 2 ? 0.4 : -0.4) * wide];
    const n: Afoot = { ...q, what: 'tower', x: x + u * c - v * s, z: z + u * s + v * c, y: y - foot, wide: wide * 0.24, high: high * (i === 2 ? 1 : 0.62 + 0.08 * i) + foot, own: i === 3 && a.land !== 'citadel' ? 0.1 : 0.8 };
    tower(f, n, a, true);
  }
};
/** A piece of a town wall with a walk on top. */
const rampart: Make = (f, q, a) => {
  const { x, y, z, wide, high, turn } = q;
  f.paint(masonry(a, 0));
  f.box(x, y, z, wide, high, 4, turn, 1);
  for (let i = -2; i <= 2; i++) f.box(x + cos(turn) * i * wide * 0.2, y + high, z + sin(turn) * i * wide * 0.2, wide * 0.11, 1.5, 4.2, turn);
  f.box(x + cos(turn) * wide * 0.5, y, z + sin(turn) * wide * 0.5, 7.5, high * 1.45, 7.5, turn);
};
/** Half a ring of stones on two feet. */
const bow = (f: Far, x: number, y: number, z: number, r: number, thick: number, deep: number, turn: number, from: number, to: number, n: number): void => {
  const [c, s] = [cos(turn), sin(turn)];
  const at = (g: number, k: number, v: number): number[] => [x + cos(g) * k * c - v * s, y + sin(g) * k, z + cos(g) * k * s + v * c];
  const [i0, o0, d] = [r - thick / 2, r + thick / 2, deep / 2];
  for (let i = 0; i < n; i++) {
    const [g, h] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
    f.flat(at(g, o0, d), at(h, o0, d), at(h, i0, d), at(g, i0, d), 0.9, 0.7);
    f.flat(at(h, o0, -d), at(g, o0, -d), at(g, i0, -d), at(h, i0, -d), 0.9, 0.7);
    f.flat(at(g, o0, -d), at(h, o0, -d), at(h, o0, d), at(g, o0, d));
    f.flat(at(g, i0, d), at(h, i0, d), at(h, i0, -d), at(g, i0, -d), 0.4, 0.4);
  }
  for (const [g, flip] of [[from, true], [to, false]] as const) {
    const ring = [at(g, i0, d), at(g, i0, -d), at(g, o0, -d), at(g, o0, d)];
    f.flat(...((flip ? ring.reverse() : ring) as [number[], number[], number[], number[]]), 0.7, 0.7);
  }
};
/** One bow of an old waterway that goes on into the next. */
const span: Make = (f, q, a) => {
  const { x, y, z, wide, high, turn } = q;
  f.paint(masonry(a));
  const pier = wide * 0.22;
  const [c, s] = [cos(turn), sin(turn)];
  const r = (wide - pier) / 2;
  f.box(x - c * (wide / 2), y - 4, z - s * (wide / 2), pier, high - 2 + 4, 4.4, turn);
  // Between two of them the arch: what is left over its back is filled.
  const spring = high - 3.4 - r;
  const n = 7;
  const at = (u: number, h: number, v: number): number[] => [x + u * c - v * s, y + h, z + u * s + v * c];
  for (let i = 0; i < n; i++) {
    const [g, h] = [PI - (PI * i) / n, PI - (PI * (i + 1)) / n];
    const [u0, v0, u1, v1] = [cos(g) * r, spring + sin(g) * r, cos(h) * r, spring + sin(h) * r];
    f.flat(at(u0, v0, 2), at(u1, v1, 2), at(u1, high - 2, 2), at(u0, high - 2, 2), 0.7, 0.95);
    f.flat(at(u1, v1, -2), at(u0, v0, -2), at(u0, high - 2, -2), at(u1, high - 2, -2), 0.7, 0.95);
    f.flat(at(u0, v0, -2), at(u1, v1, -2), at(u1, v1, 2), at(u0, v0, 2), 0.35, 0.35);
  }
  f.box(x, y + high - 2, z, wide, 2, 5, turn);
};
/** What is left of a colossal gate: a bow that stands in the ground, with a gap where its other end was. */
const arch: Make = (f, q, a) => {
  const ice = a.land === 'glacier';
  f.paint(ice ? { own: 1, hue: ICE } : a.land === 'dunes' ? { rock: 1, hue: MASON } : masonry(a));
  const r = q.wide / 2;
  const n = ice ? 12 : 11;
  bow(f, q.x, q.y + (q.high - r) * 0.5, q.z, r, r * (ice ? 0.42 : 0.24), r * (ice ? 0.5 : 0.28), q.turn, -0.35, q.own < 0.5 && !ice ? PI * 0.72 : PI + 0.35, n);
};
/** A whole ring in the air, broken into three pieces. */
const ring: Make = (f, q, a) => {
  f.paint(masonry(a));
  const r = q.wide / 2;
  for (const [from, to] of [[0.2, 1.9], [2.15, 3.7], [4.0, 6.05]] as const) bow(f, q.x + (from - 3) * 0.7, q.y, q.z, r, r * 0.09, r * 0.12, q.turn, from, to, 8);
};
const temple: Make = (f, q, a) => {
  const { x, z, turn } = q;
  f.paint(masonry(a));
  const steps = a.land === 'jungle' ? 7 : 1;
  if (steps === 1) return f.box(x, q.y, z, q.wide, q.high, q.wide, turn, 0.02, false, 0.7);
  let y = q.y;
  for (let i = 0; i < steps; i++) {
    const w = q.wide * (1 - (i / steps) * 0.78);
    f.box(x, y, z, w, (q.high * 0.8) / steps + 0.2, w, turn, 0.94, true, 0.42);
    y += (q.high * 0.8) / steps;
  }
  f.box(x, y, z, q.wide * 0.17, q.high * 0.2, q.wide * 0.14, turn, 0.9);
};
const obelisk: Make = (f, q, a) => {
  f.paint(masonry(a));
  const lean = 0.66;
  f.box(q.x, q.y, q.z, q.wide, q.high, q.wide, q.turn, lean, false);
  f.box(q.x, q.y + q.high, q.z, q.wide * lean, q.wide * 0.9, q.wide * lean, q.turn, 0.02, false, 0.9);
};
/** Rock the sea has left standing. */
const stack: Make = (f, q) => {
  f.paint({ rock: 0.96, hue: MASON });
  const [r, h] = [q.wide / 2, q.high];
  f.round(q.x, q.y, q.z, 9, q.turn, [[0, r * 1.25, 0.35], [h * 0.25, r * 1.02, 0.6], [h * 0.5, r * 0.96, 0.8], [h * 0.78, r * 0.86, 0.9], [h * 0.95, r * 0.7, 1]], false, jagged(q.own, 0.42));
  f.paint({ rock: 0.25, hue: MASON });
  f.round(q.x, q.y, q.z, 9, q.turn, [[h * 0.95, r * 0.7, 1], [h, r * 0.34, 1], [h * 1.01, 0.001, 1]], true, (i, n) => (n ? 1 : jagged(q.own, 0.42)(i, 4)));
};
/** A piece of land that floats: a flat top, and below it rock that gets thinner. */
const islet: Make = (f, q, _a, fine) => {
  const [r, h] = [q.wide / 2, q.high];
  const n = fine ? 11 : 7;
  const rough = jagged(q.own, 0.5);
  f.paint({ rock: 0.92, hue: FLOAT });
  f.round(q.x, q.y, q.z, n, q.turn, [[-h, 0.001, 0.25], [-h * 0.72, r * 0.2, 0.3], [-h * 0.4, r * 0.5, 0.45], [-h * 0.14, r * 0.86, 0.6], [0, r, 0.95]], false, rough);
  f.paint({ rock: 0.3, hue: FLOAT });
  f.round(q.x, q.y, q.z, n, q.turn, [[0, r, 1], [r * 0.07, r * 0.55, 1], [r * 0.09, 0.001, 1]], true, (i, k) => (k ? 1 : rough(i, 4)));
};
/** Blocks of ice that lean on each other. */
const ice: Make = (f, q) => {
  f.paint({ own: 0.85, rock: 0.15, hue: ICE });
  const n = 1 + floor(q.own * 2.6);
  for (let i = 0; i < n; i++) {
    const [g, k] = [q.turn + i * 2.3, 1 - i * 0.28];
    f.round(q.x + cos(g) * q.wide * 0.5 * i, q.y, q.z + sin(g) * q.wide * 0.5 * i, 5, g, [[0, q.wide * 0.62 * k, 0.5], [q.high * 0.62 * k, q.wide * 0.5 * k, 0.9], [q.high * k, q.wide * 0.2 * k, 1], [q.high * 1.02 * k, 0.001, 1]], false, jagged(q.own + i * 0.1, 0.6));
  }
};
const boulder: Make = (f, q) => {
  f.paint({ rock: 0.95, hue: MASON });
  f.round(q.x, q.y - 0.6, q.z, 6, q.turn, [[0, q.wide * 0.62, 0.5], [q.high * 0.55, q.wide * 0.55, 0.85], [q.high, q.wide * 0.24, 1], [q.high * 1.04, 0.001, 1]], false, jagged(q.own, 0.6));
};
const fir: Make = (f, q, a, fine) => {
  const d = away(q, a);
  const near = fine && d < 55;
  const [tiers, sides] = near ? [5, 7] : d < 130 ? [3, 5] : [2, 5];
  const k = 0.72 + 0.56 * q.own;
  f.paint({ own: 1, hue: LEAF.pinewood!.map((v) => v * k) as unknown as Rgb });
  const r = q.wide / 2;
  const from = 0.12;
  for (let i = 0; i < tiers; i++) {
    const [lo, hi] = [from + ((1 - from) * i) / tiers, from + ((1 - from) * (i + 1)) / tiers + (i < tiers - 1 ? 0.45 / tiers : 0)];
    const w = r * (1 - lo * 0.86);
    f.round(q.x, q.y, q.z, sides, q.turn + i, [[q.high * lo, w, 0.95], [q.high * hi, 0.001, 0.42 + 0.5 * (i / tiers)]], true, jagged(q.own + i * 0.07, 0.36));
  }
};
const crown: Make = (f, q, a, fine) => {
  const d = away(q, a);
  const sides = fine && d < 60 ? 8 : 6;
  const k = 0.7 + 0.6 * q.own;
  f.paint({ own: 1, hue: LEAF.jungle!.map((v) => v * k) as unknown as Rgb });
  const [r, h] = [q.wide / 2, q.high];
  // No crown is an egg: a wide one, and out of it one or two smaller ones to the side.
  f.round(q.x, q.y, q.z, sides, q.turn, [[h * 0.34, r * 0.62, 0.22], [h * 0.58, r, 0.6], [h * 0.8, r * 0.66, 0.95], [h * 0.9, 0.001, 1]], true, jagged(q.own, 0.55));
  const n = d < 140 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const g = q.turn + i * 2.6 + q.own * 3;
    const m = r * (0.5 - i * 0.1);
    f.round(q.x + cos(g) * r * 0.5, q.y, q.z + sin(g) * r * 0.5, 5, g, [[h * 0.56, m * 0.8, 0.45], [h * (0.76 + i * 0.07), m, 0.85], [h * (1.02 - i * 0.05), 0.001, 1]], true, jagged(q.own + 0.3 + i * 0.1, 0.5));
  }
};
/** What a fire has left of a tree. */
const snag: Make = (f, q, a) => {
  const k = 0.7 + 0.6 * q.own;
  f.paint({ own: 1, hue: LEAF.ashwood!.map((v) => v * k) as unknown as Rgb });
  const r = q.wide * 0.13;
  f.round(q.x, q.y, q.z, 3, q.turn, [[0, r * 1.5, 0.5], [q.high * 0.55, r * 0.8, 0.9], [q.high, 0.001, 1]], true);
  const n = away(q, a) < 90 ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const g = q.turn + i * 2.4;
    const [lo, l] = [q.high * (0.42 + 0.13 * i), q.wide * (1.05 - 0.14 * i)];
    const at = (u: number, h: number, v: number): number[] => [q.x + cos(g) * u - sin(g) * v, q.y + h, q.z + sin(g) * u + cos(g) * v];
    f.flat(at(0, lo - r, 0), at(l, lo + l * 0.62, 0), at(0, lo + r, 0), null);
    f.flat(at(0, lo + r, 0), at(l, lo + l * 0.62, 0), at(0, lo - r, 0), null);
  }
};
const MAKE: Record<Afoot['what'], Make> = { fir, crown, snag, house, tower, spire, dome, keep, rampart, span, stack, islet, ice, temple, obelisk, arch, boulder, ring };

/* ------------------------------------------------------------ in the picture */

/** Puts it into a place that stands already. */
export function* afar(ctx: Building): Slices {
  const got = yield* cutAfar(ctx.place, ctx.grade.lods[2], ctx.grade.fine > 2);
  if (!got || !got.mass.m) return;
  const { mass, far } = got;
  const look = ctx.look(far.zone);
  const uniforms: Uniforms = { uCome: ctx.come, uOuter: { value: far.zone } };
  const skin = (name: string, slot: Slot): void => {
    const s = ctx.maps(slot, far.zone);
    uniforms[`u${name}C`] = { value: s?.maps?.uC ?? null };
    uniforms[`u${name}K`] = { value: new Vector3(...(s?.skin.tint ?? [1, 1, 1])) };
    uniforms[`u${name}S`] = { value: 1 / (s?.skin.metres ?? 4) };
  };
  skin('Built', ctx.grade.detail > 1 ? 'dressed' : 'wall');
  skin('Rock', 'rock');
  skin('Earth', 'earth');
  uniforms.uCover = { value: new Vector4(...look.cover.hue, look.cover.much) };
  yield;
  const mesh = new Mesh(ctx.own(mass.geometry()), ctx.lit(AFAR, uniforms, look.cover.much > 0 ? ['COVER'] : []));
  // It is behind everything else, so it is drawn last of what is solid: most of it is hidden by then.
  ctx.add(mesh, { order: 0.9 });
  const from = ctx.uniforms.uIso!;
  ctx.each(() => {
    // Whoever looks down on the place sees none of it.
    mesh.visible = (from.value as number) < 0.995;
  });
}
