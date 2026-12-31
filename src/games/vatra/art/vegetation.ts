import { drain } from '../rendering/slices';
import { AROUND, behind, beyondIn, beyondOf, climbAt, close, covered, under, type Beyond } from '../world/beyond';
import { cellAt, floorAt, wallAt } from '../world/ground';
import { gridHeight } from '../world/outline';
import { PIT, type Place } from '../world/plan';

/**
 * How things stand IN the ground and not on it: trees, stumps, bushes, ferns, rocks, logs. Whoever puts something down asks here, with the whole foot of it and
 * not with one point: the ground that counts is the one the picture draws, and of that the lowest point under the foot.
 *   drawnAt   the height of the drawn ground at a point, NaN where there is none
 *   footOf    lowest and highest ground under a round foot, and how steep it is
 *   rooted    where the foot of a tree goes, so that its roots end deep enough
 *   bedded    the same for what only lies there: rocks, logs, rubble
 *   around    the ground around a foot as sixteen heights, for roots that follow it (stage/grove/plant-code.ts reads them)
 * Pure sums: the same for everybody.
 */
const { min, max, cos, sin, hypot, floor, PI } = Math;

/** Earth lies up to so much below what one walks on: slabs have to lie in something (stage/relief/ground.ts). */
export const SUNKEN = 0.07;
/** Roots end so far below the lowest ground under them: small trees on the level, wide ones on a slope. */
export const ROOT = [0.45, 0.75] as const;

/**
 * Of what has a stem: its radius at the ground and how far its foot reaches with its roots (stage/grove/roots.ts, or its own), at size 1.
 * Their bark goes on below that (UNDER in world/thicket.ts). Whatever is not in the list is a tuft, a cushion, a bush: it has no roots one could see, and just starts below the ground.
 */
export const STEMS: Readonly<Record<string, readonly [r: number, reach: number]>> = {
  fig: [1.15, 4.6], kapok: [1.05, 4.2], banyan: [1.5, 5.4], figledge: [0.9, 0], pineroots: [0.4, 0], oakroots: [0.6, 0],
  pine: [0.55, 1.9], pinetier: [0.6, 2.1], pinedead: [0.52, 1.8], spruce: [0.75, 2.2], sapling: [0.12, 0.45], maple: [0.5, 2], oak: [0.95, 2.9], bare: [0.65, 2.4], willow: [0.7, 2.5],
  acacia: [0.55, 1.9], crooked: [0.6, 2.1], crooked2: [0.7, 2.2], cypress: [0.4, 1.1], olive: [1.1, 2.4], bristle: [0.9, 2.2], palm: [0.45, 0.9], treefern: [0.2, 0.7],
  giant: [0.55, 1.4], parasol: [0.45, 1.2], funnel: [0.55, 1.3], spire: [0.75, 1.5],
  bilberry: [0.12, 0.4], sage: [0.12, 0.6], heather: [0.1, 0.3], birch: [0.12, 0.5],
};

/** Where the crown of a tree begins and how far it reaches, at size 1 (measured: stage/grove/baked.json). */
export const CROWNS: Readonly<Record<string, readonly [from: number, wide: number]>> = {
  fig: [4.9, 13.3], kapok: [8.1, 12.7], pine: [10.9, 5.4], pinetier: [8, 5.4], pinedead: [4, 6.1], maple: [2.4, 4.1], oak: [2.3, 8.3], bare: [2.3, 7.5], willow: [2.6, 5.7], olive: [2.2, 4.2], cypress: [0.9, 1.5],
  acacia: [4.5, 9.2], crooked: [2.4, 8], crooked2: [2, 7], bristle: [2.2, 3.9], palm: [4.8, 6.8], giant: [4.2, 2.7], parasol: [5.4, 2.5], funnel: [3, 2.7], spire: [3, 2],
};

interface Net {
  /** Heights of its points where the land begins behind the rock beside a way. */
  sunk: Float32Array;
  /** For the square that begins at a point: what is drawn there. */
  squares: Uint8Array;
}
/** Nothing. The hill over a tunnel, which does not go down. Cut into pieces of a metre, and one of those that is not there. */
const [NONE, HILL, SMALL, GAP] = [1, 2, 4, 8];
const nets = new WeakMap<Int8Array, Map<number, Net>>();
/**
 * The land outside as stage/relief/beyond.ts draws it: a net of points, `step` metres wide (2 on weak devices). Its first row goes down behind the crest of the
 * rock beside the way, almost a metre lower than the land itself: what is planted there by `beyondAt` hangs in the air.
 */
const net = (p: Place, step: number): Net => nets.get(p.level)?.get(step) ?? drain(netting(p, step));
/** The same in short pieces, for whoever asks first while somebody plays. */
export function* netting(p: Place, step = 1): Generator<void, Net> {
  let all = nets.get(p.level);
  if (!all) nets.set(p.level, (all = new Map()));
  const had = all.get(step);
  if (had) return had;
  const b: Beyond = yield* beyondIn(p);
  const { w, d, far, high, cell } = b;
  const sunk = new Float32Array(w * d).fill(NaN);
  const squares = new Uint8Array(w * d);
  const gone = new Uint8Array(w * d);
  const own = (e: number): boolean => high[e] === high[e];
  const within = (e: number): boolean => !own(e) && far[e]! <= 0.01 && cell[e]! >= 0;
  const bare = (q: number, i: number, k: number, by: number): boolean => min(far[q]!, far[q + by]!, far[q + by * w]!, far[q + by * w + by]!) < 0.3 && wallAt(p, i + by / 2 - AROUND, k + by / 2 - AROUND) > -0.35;
  const none = (q: number, by: number, over: boolean): boolean => {
    const four = [q, q + by, q + by * w, q + by * w + by];
    return !four.some(own) || four.some((e) => !own(e) && (over || !within(e)));
  };
  for (let k = 0; k + step < d; k++) for (let i = 0; i + step < w; i++) {
    if (!i && k % 6 === 5) yield;
    const q = k * w + i;
    const [f, g, h] = [q + step, q + step * w, q + step * w + step];
    const crest = bare(q, i, k, step);
    if (crest || !own(q) || !own(f) || !own(g) || !own(h)) gone[q] = 1;
    if (k % step || i % step) continue;
    const roof = (e: number): boolean => cell[e]! >= 0 && covered(p, cell[e]!);
    // At its edge the hill over a tunnel takes a square that the crest would leave out.
    const over = roof(q) || (crest && (roof(f) || roof(g) || roof(h)));
    if (none(q, step, over) || (crest && !over && step < 2)) squares[q]! |= NONE;
    else if (over) squares[q]! |= HILL;
    else if (step > 1 && (crest || within(q) || within(f) || within(g) || within(h))) {
      squares[q]! |= SMALL;
      for (const [a, o] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) if (bare(q + o * w + a, i + a, k + o, 1) || none(q + o * w + a, 1, false)) squares[q + o * w + a]! |= GAP;
    }
  }
  for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
    if (!i && k % 12 === 11) yield;
    const e = k * w + i;
    const c = cell[e]!;
    if (c < 0) continue;
    const at = (): number => gridHeight(p, c, i - AROUND, k - AROUND);
    if (!own(e)) {
      if (within(e)) {
        const g = at();
        sunk[e] = g - 0.5 - under(climbAt(b, e, g, step));
      }
      continue;
    }
    const near = far[e]! < 2.4 * step && !!(+close(p, b, e) | gone[e]! | (i >= step ? gone[e - step]! : 0) | (k >= step ? gone[e - step * w]! : 0) | (i >= step && k >= step ? gone[e - step * w - step]! : 0));
    if (near) {
      const g = at();
      sunk[e] = behind(high[e]!, g, close(p, b, e) ? climbAt(b, e, g, step) : 0);
    } else sunk[e] = high[e]!;
  }
  const made = { sunk, squares };
  all.set(step, made);
  return made;
}

/** The ground at a point as it is drawn: at its lowest where slabs may lie on it. NaN over a pit, in the stone of a hall, over the sea. */
export function drawnAt(p: Place, x: number, z: number, step = 1): number {
  const c = cellAt(p, x, z);
  if (c >= 0) return p.kind[c] === PIT ? NaN : floorAt(p, x, z) - SUNKEN;
  const b = beyondOf(p);
  const { sunk, squares } = net(p, step);
  const [u, v] = [x + AROUND, z + AROUND];
  let [i, k, by] = [floor(u / step) * step, floor(v / step) * step, step];
  if (i < 0 || k < 0 || i + step >= b.w || k + step >= b.d) return NaN;
  const what = squares[k * b.w + i]!;
  if (what & NONE) return NaN;
  if (what & SMALL) {
    [i, k, by] = [floor(u), floor(v), 1];
    if (squares[k * b.w + i]! & GAP) return NaN;
  }
  const h = what & HILL ? b.high : sunk;
  const q = k * b.w + i;
  const [s, t] = [(u - i) / by, (v - k) / by];
  // Two triangles, with their common side from the first corner to the opposite one.
  const [a, m, e] = [h[q]!, h[q + by * b.w + by]!, t > s ? h[q + by * b.w]! : h[q + by]!];
  return t > s ? a * (1 - t) + e * (t - s) + m * s : a * (1 - s) + e * (s - t) + m * t;
}

export interface Foot {
  low: number;
  high: number;
  /** Metres for each metre, from one side of it to the other. */
  slope: number;
  /** How much of it has ground under it, 0 to 1. */
  held: number;
}
const TURNS = 12;
const COS = Float64Array.from({ length: TURNS }, (_, n) => cos((n / TURNS) * 2 * PI));
const SIN = Float64Array.from({ length: TURNS }, (_, n) => sin((n / TURNS) * 2 * PI));
/** The ground under a round foot. `low` is NaN where there is none at all. */
export function footOf(p: Place, x: number, z: number, r: number, step = 1): Foot {
  const mid = drawnAt(p, x, z, step);
  let [low, high, held, n] = [mid === mid ? mid : Infinity, mid === mid ? mid : -Infinity, mid === mid ? 1 : 0, 1];
  let [gx, gz] = [0, 0];
  for (const part of r > 0.25 ? [0.5, 1] : [1]) for (let a = 0; a < TURNS; a++) {
    const h = drawnAt(p, x + COS[a]! * r * part, z + SIN[a]! * r * part, step);
    n++;
    if (h !== h) continue;
    held++;
    low = min(low, h);
    high = max(high, h);
    if (part < 1) continue;
    gx += h * COS[a]!;
    gz += h * SIN[a]!;
  }
  if (!held) return { low: NaN, high: NaN, slope: 0, held: 0 };
  // Only a whole circle says how steep it is.
  return { low, high, slope: held === n ? hypot(gx, gz) / (TURNS / 2) / max(r, 0.05) : (high - low) / max(2 * r, 0.1), held: held / n };
}

/** How deep the roots of a stem of radius `r` go below the lowest ground under it. */
export const deepOf = (r: number, slope: number): number => ROOT[0] + (ROOT[1] - ROOT[0]) * min(1, 0.7 * min(1, max(0, (r - 0.25) / 0.6)) + 0.6 * min(1, slope / 0.7));

/** Where the foot of a stem goes: `y` for its model, whose roots end `under` metres below that. `null` where there is nothing to stand in. */
export function rooted(p: Place, x: number, z: number, r: number, under: number, step = 1): { y: number; foot: Foot; deep: number } | null {
  const foot = footOf(p, x, z, r, step);
  if (foot.low !== foot.low) return null;
  const deep = deepOf(r, foot.slope);
  // Never above the ground, and lower where its roots would be too short.
  return { y: foot.low - max(0.03, deep - under), foot, deep };
}

/**
 * Where something lies that has no roots: a rock, a log, rubble. `r` is half of its shorter side, `long` half of its longer one along `turn` (as three.js turns: x to -z).
 * It sinks in by `sink` below the lowest ground under all of it, and tilts with the ground: give the tilt to it (tx: metres it rises for each metre along x, tz along z)
 * and it needs to sink much less.
 */
export function bedded(p: Place, x: number, z: number, r: number, sink = 0.06, long = r, turn = 0): { y: number; tx: number; tz: number; foot: Foot } | null {
  const [c, s] = [cos(turn), -sin(turn)];
  let [n, sum, xx, zz, xz, hx, hz] = [0, 0, 0, 0, 0, 0, 0];
  const at: [number, number, number][] = [];
  for (const part of [0, 0.55, 1]) for (let a = 0; a < (part ? TURNS : 1); a++) {
    const [u, v] = [COS[a]! * long * part, SIN[a]! * r * part];
    const [dx, dz] = [u * c - v * s, u * s + v * c];
    const h = drawnAt(p, x + dx, z + dz);
    if (h !== h) continue;
    at.push([dx, h, dz]);
    n++;
    sum += h;
    xx += dx * dx;
    zz += dz * dz;
    xz += dx * dz;
    hx += dx * h;
    hz += dz * h;
  }
  if (!n) return null;
  const det = xx * zz - xz * xz;
  const whole = n === 1 + 2 * TURNS && det > 1e-6;
  let [tx, tz] = whole ? [(hx * zz - hz * xz) / det, (hz * xx - hx * xz) / det] : [0, 0];
  const steep = hypot(tx, tz);
  // Steeper than that and it would roll away.
  if (steep > 0.6) [tx, tz] = [(tx / steep) * 0.6, (tz / steep) * 0.6];
  let [y, low, high] = [Infinity, Infinity, -Infinity];
  for (const [dx, h, dz] of at) {
    y = min(y, h - tx * dx - tz * dz);
    low = min(low, h);
    high = max(high, h);
  }
  return { y: y - sink, tx, tz, foot: { low, high, slope: steep, held: n / (1 + 2 * TURNS) } };
}

/** Eight ways from a foot, and on each of them two places: at half of its reach and at all of it. */
export const WAYS = 8;
/** What `around` gives back: the ground in the middle, and then for each way the near and the far one, all of them counted from `y`. */
export type Around = Float32Array;
/** Roots go down a rim or a terrace this far, and climb no steeper than that: where the ground rises faster they go into it. */
const [OVER, UP] = [2.3, 0.9];
export function around(p: Place, x: number, y: number, z: number, reach: number, step = 1, out: Around = new Float32Array(1 + 2 * WAYS)): Around {
  const mid = drawnAt(p, x, z, step);
  const from = (out[0] = mid === mid ? max(-0.6, min(0.9, mid - y)) : 0);
  for (let a = 0; a < WAYS; a++) {
    const [c, s] = [cos((a / WAYS) * 2 * PI), sin((a / WAYS) * 2 * PI)];
    let was = from;
    for (let n = 0; n < 2; n++) {
      const r = (reach * (n + 1)) / 2;
      const [u, v] = [x + c * r, z + s * r];
      const h = drawnAt(p, u, v, step);
      // Over a rim they hang down; into the stone of a hall they go as they are.
      const own = h === h ? h - y : cellAt(p, u, v) < 0 ? was : was - 0.35 - 0.5 * reach;
      was = out[1 + a * 2 + n] = max(-OVER, min(was + UP * reach * 0.5, own));
    }
  }
  return out;
}
/** The ground at a point beside the foot, out of those heights. The shader does the same. */
export function hugs(h: Around, reach: number, dx: number, dz: number): number {
  const r = min(1.999, (hypot(dx, dz) / reach) * 2);
  const turn = ((Math.atan2(dz, dx) / (2 * PI)) * WAYS + WAYS) % WAYS;
  const a = floor(turn);
  const t = turn - a;
  const [q, w] = [1 + (a % WAYS) * 2, 1 + ((a + 1) % WAYS) * 2];
  const near = h[q]! * (1 - t) + h[w]! * t;
  if (r < 1) return h[0]! * (1 - r) + near * r;
  return near * (2 - r) + (h[q + 1]! * (1 - t) + h[w + 1]! * t) * (r - 1);
}

/** Metres of air over a place on the ground: up to a vault, Infinity under the sky. */
export function airOver(p: Place, x: number, z: number): number {
  const c = cellAt(p, x, z);
  return c >= 0 && covered(p, c) ? p.high[c]! - floorAt(p, x, z) : Infinity;
}
/** Whether the boughs of a tree would grow into a terrace, a ledge or a roof beside it: the ground there is higher than its crown begins, right where the boughs are thick. */
export function pierces(p: Place, sort: string, x: number, y: number, z: number, size: number): boolean {
  const crown = CROWNS[sort];
  if (!crown) return false;
  const [from, wide] = [y + crown[0] * size + 0.5, crown[1] * size * 0.45];
  for (const part of [0.5, 1]) for (let a = 0; a < TURNS; a++) if (floorAt(p, x + COS[a]! * wide * part, z + SIN[a]! * wide * part) > from) return true;
  return false;
}
