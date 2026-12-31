import type { Sort } from './nursery';
import type { Corners } from './crown';

/**
 * Where a stem goes over into the ground. The library ends its stems like poles; here they get a foot: the stem swells, and roots run out of it, wind over the
 * ground and dive into it. It is laid around the stem of every level of a model when that is loaded, so it costs no download and no call of its own, and the shader of the
 * plants lets all of it follow the ground it stands in (`hug` in plant-code.ts). Heights are counted from the ground: what is below zero nobody sees.
 */
export interface Foot {
  /** How many roots, how far they run and how thick they are where they begin, metres at size 1. */
  many: number;
  long: number;
  thick: number;
  /** Up to where the stem swells, and by how much at the ground. */
  high: number;
  flare: number;
  seed: number;
}
const foot = (many: number, long: number, thick: number, high: number, flare: number, seed: number): Foot => ({ many, long, thick, high, flare, seed });
/** Those with roots of their own out of the library (fig, kapok, banyan, and what stands over an edge) are not in it. */
export const FEET: Partial<Record<Sort, Foot>> = {
  pine: foot(6, 1.6, 0.2, 1.15, 0.2, 1), pinetier: foot(6, 1.7, 0.21, 1.2, 0.2, 2), spruce: foot(7, 1.7, 0.21, 1, 0.16, 3), pinedead: foot(6, 1.5, 0.2, 1.05, 0.18, 4),
  maple: foot(7, 1.5, 0.14, 0.9, 0.18, 5), oak: foot(7, 2.0, 0.21, 0.95, 0.14, 6), bare: foot(7, 1.8, 0.18, 0.95, 0.16, 7), willow: foot(8, 1.9, 0.19, 1, 0.2, 8),
  acacia: foot(5, 1.4, 0.14, 0.7, 0.14, 9), crooked: foot(6, 1.5, 0.15, 0.7, 0.14, 10), crooked2: foot(7, 1.5, 0.16, 0.7, 0.14, 11), cypress: foot(5, 0.7, 0.09, 0.5, 0.1, 12),
  olive: foot(6, 1.3, 0.17, 0.55, 0.06, 13), bristle: foot(6, 1.4, 0.17, 0.6, 0.06, 14), palm: foot(11, 0.42, 0.06, 0.45, 0.14, 15), treefern: foot(9, 0.4, 0.05, 0.5, 0.12, 16), sapling: foot(4, 0.3, 0.025, 0.2, 0.02, 17),
  giant: foot(6, 0.75, 0.14, 0.8, 0.2, 18), parasol: foot(6, 0.7, 0.12, 0.8, 0.18, 19), funnel: foot(6, 0.7, 0.13, 0.6, 0.18, 20), spire: foot(7, 0.7, 0.13, 0.6, 0.12, 21),
};
/** So far from the middle of a stem something of it touches the ground, at size 1. */
export const spreadOf = (sort: string, stem: number): number => {
  const f = FEET[sort as Sort];
  return f ? stem + f.long : stem;
};

const { PI, sin, cos, hypot, atan2, max, min, round, exp, abs, floor } = Math;
/** How far down it goes: deeper than roots have to, because the ground is not as even as the sums say. */
const DOWN = 0.9;
/** Metres of a picture of bark, along and around: as the library lays it on its stems. */
const [ALONG, AROUND] = [0.87, 0.84];
/** Around a stem, and so many corners across a root and along it, for each level. */
const RINGS = [38, 16, 8] as const;
const ACROSS = [6, 4, 2] as const;
const STEPS = [9, 5, 2] as const;

export interface Girth {
  x: number;
  z: number;
  /** For every direction how far it reaches there, and what lies on it: where in the picture of the bark, and how light it is (0 to 1). */
  r: Float32Array;
  u: Float32Array;
  v: Float32Array;
  light: Float32Array;
}
/** The outline of a stem at a height. null where there is none. */
export function girth(c: Corners, y: number, ways: number): Girth | null {
  const P = c.position;
  const at: number[] = [];
  const skin: number[] = [];
  for (let f = 0; f < c.index.length; f += 3) {
    const v = [c.index[f]! * 3, c.index[f + 1]! * 3, c.index[f + 2]! * 3] as const;
    const ends: number[] = [];
    const marks: number[] = [];
    for (let e = 0; e < 3; e++) {
      const [a, b] = [v[e]!, v[(e + 1) % 3]!];
      const [ya, yb] = [P[a + 1]!, P[b + 1]!];
      if (ya > y === yb > y) continue;
      const t = (y - ya) / (yb - ya);
      ends.push(P[a]! + (P[b]! - P[a]!) * t, P[a + 2]! + (P[b + 2]! - P[a + 2]!) * t);
      const [i, j] = [a / 3, b / 3];
      for (const [list, by, off, of] of [[c.uv, 2, 0, 1], [c.uv, 2, 1, 1], [c.how, 4, 3, 255]] as const) marks.push((list[i * by + off]! + (list[j * by + off]! - list[i * by + off]!) * t) / of);
    }
    if (ends.length === 4) {
      at.push(...ends);
      skin.push(...marks);
    }
  }
  if (!at.length) return null;
  // Of all that is cut there only the piece that is nearest to the middle, or a low bough would be taken for the stem.
  let [x, z, n] = [0, 0, 0];
  const least = at.reduce((m, _, i) => (i % 2 ? m : min(m, hypot(at[i]!, at[i + 1]!))), 1e9);
  for (let i = 0; i < at.length; i += 2) if (hypot(at[i]!, at[i + 1]!) < least + 1.6) {
    x += at[i]!;
    z += at[i + 1]!;
    n++;
  }
  x /= n;
  z /= n;
  const [r, us, vs, light] = [new Float32Array(ways), new Float32Array(ways), new Float32Array(ways), new Float32Array(ways)];
  // What is nearest to the middle of a direction says what lies there.
  const best = new Float32Array(ways).fill(9);
  for (let i = 0; i < at.length; i += 4) for (let s = 0; s <= 8; s++) {
    const [u, w] = [at[i]! + ((at[i + 2]! - at[i]!) * s) / 8 - x, at[i + 1]! + ((at[i + 3]! - at[i + 1]!) * s) / 8 - z];
    const far = hypot(u, w);
    if (far > least + 1.6) continue;
    const turn = ((atan2(w, u) / (2 * PI) + 1) % 1) * ways;
    const k = floor(turn) % ways;
    r[k] = max(r[k]!, far);
    const off = abs(turn - floor(turn) - 0.5);
    if (off >= best[k]!) continue;
    best[k] = off;
    const m = (i / 4) * 6;
    [us[k], vs[k], light[k]] = [0, 1, 2].map((q) => skin[m + q]! + (skin[m + 3 + q]! - skin[m + q]!) * (s / 8)) as [number, number, number];
  }
  // Gaps between two directions take after their neighbours.
  const mean = r.reduce((a, b) => a + b, 0) / max(1, r.reduce((a, b) => a + (b > 0 ? 1 : 0), 0));
  for (let k = 0; k < ways; k++) if (!r[k]) {
    const from = r[(k + 1) % ways]! ? (k + 1) % ways : (k + ways - 1) % ways;
    [r[k], us[k], vs[k], light[k]] = [r[from]! || mean, us[from]!, vs[from]!, light[from]!];
  }
  return { x, z, r, u: us, v: vs, light };
}

/**
 * What one climbs by where `Place.cues` says `vine`: woody strands as thick as an arm that come out of the ground, wind around each other, hold on to the wall
 * and go over the rim, 3.8 m up (VINE in world/thicket.ts). The leaves around them come out of the library. The wall is at z = 0 and looks to +z.
 */
export function strands(level: number): Corners {
  const [pos, uv, nor, tone, index]: number[][] = [[], [], [], [], []];
  const [sides, steps] = [[7, 26], [5, 13], [3, 6]][min(2, level)] as [number, number];
  const TOP = 3.8;
  for (let n = 0; n < 7; n++) {
    const [from, to] = [-1 + n * 0.33 + 0.1 * sin(n * 5.1), -0.95 + (((n * 3) % 7) / 6) * 1.9];
    const thick = 0.034 + 0.022 * ((n * 5) % 7) / 6;
    const at = (t: number): [number, number, number] => {
      // It comes out of the ground a little before the wall, goes up it, and lies over the rim.
      const y = min(TOP + 0.05, -0.35 + t * (TOP + 1.05));
      const over = max(0, -0.35 + t * (TOP + 1.05) - TOP - 0.05);
      const wave = 0.13 * sin(t * 7.5 + n * 2.3) + 0.05 * sin(t * 17 + n);
      const out = 0.3 * max(0, 1 - max(0, y) / 0.7) ** 2 + 0.05 + thick + 0.035 * (1 + sin(t * 9 + n * 1.7));
      return [from + (to - from) * t + wave * min(1, t * 5), y - over * 0.25, out - over * 0.95];
    };
    const first = pos!.length / 3;
    let far = 0;
    let last = at(0);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const [p, q, o] = [at(t), at(min(1, t + 0.01)), at(max(0, t - 0.01))];
      far += hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]);
      last = p;
      const d = [0, 1, 2].map((s) => q[s]! - o[s]!);
      const l = hypot(d[0]!, d[1]!, d[2]!) || 1;
      const [dx, dy, dz] = [d[0]! / l, d[1]! / l, d[2]! / l];
      // Its side, and what is square to both.
      const m = hypot(dy, dx) || 1;
      const [ax, ay, az] = [dy / m, -dx / m, 0];
      const [bx, by, bz] = [ay * dz - az * dy, az * dx - ax * dz, ax * dy - ay * dx];
      const r = thick * (1.25 - 0.6 * t) * (1 + 0.16 * sin(t * 31 + n * 3));
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * 2 * PI + t * 4;
        const [nx, ny, nz] = [ax * cos(a) + bx * sin(a), ay * cos(a) + by * sin(a), az * cos(a) + bz * sin(a)];
        pos!.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r);
        nor!.push(nx, ny, nz);
        uv!.push((k / sides) * 0.5 + n * 0.37, far * ALONG);
        tone!.push(0.55 + 0.45 * max(0, nz) * min(1, max(0.2, p[1] + 0.3)));
      }
      if (i) for (let k = 0; k < sides; k++) {
        const [b, c] = [first + (i - 1) * (sides + 1) + k, first + i * (sides + 1) + k];
        index!.push(b, b + 1, c + 1, b, c + 1, c);
      }
    }
  }
  const total = pos!.length / 3;
  const out: Corners = { position: Float32Array.from(pos!), normal: new Int8Array(total * 4), uv: Float32Array.from(uv!), how: new Uint8Array(total * 4), tint: new Uint8Array(total * 4), index: Uint32Array.from(index!) };
  // Whichever way round the sums have turned them: faces look out of the strand.
  const P = out.position, I = out.index;
  for (let f = 0; f < I.length; f += 3) {
    const [a, b, c] = [I[f]! * 3, I[f + 1]! * 3, I[f + 2]! * 3];
    const [ux, uy, uz, vx, vy, vz] = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!, P[c]! - P[a]!, P[c + 1]! - P[a + 1]!, P[c + 2]! - P[a + 2]!];
    if ((uy * vz - uz * vy) * nor![a]! + (uz * vx - ux * vz) * nor![a + 1]! + (ux * vy - uy * vx) * nor![a + 2]! < 0) [I[f + 1], I[f + 2]] = [I[f + 2]!, I[f + 1]!];
  }
  for (let v = 0; v < total; v++) {
    out.normal.set([0, 1, 2].map((s) => round(nor![v * 3 + s]! * 127)), v * 4);
    out.how.set([0, (v * 37) % 251, 0, round(tone![v]! * 255)], v * 4);
    out.tint.set([196, 178, 158, 255], v * 4);
  }
  return out;
}

/** The foot of a stem, for one level of its model. `wood` is that level without its leaves. */
export function footing(wood: Corners, f: Foot, level: number, fungus: boolean): Corners | null {
  let state = f.seed * 7919 + 17;
  const rnd = (): number => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const ways = RINGS[min(2, level)]!;
  const heights = level < 1 ? [f.high, f.high * 0.74, f.high * 0.5, f.high * 0.3, f.high * 0.13, 0, -0.3, -DOWN] : level < 2 ? [f.high, f.high * 0.42, 0.04, -DOWN * 0.6] : [f.high * 0.8, 0, -DOWN * 0.6];
  const stem = girth(wood, max(0.42, f.high * 0.6), ways);
  if (!stem) return null;
  const mean = stem.r.reduce((a, b) => a + b, 0) / ways;
  /* Its roots: which way each of them runs, how it winds, how long and how thick it is. */
  const many = level < 2 ? f.many : min(5, f.many);
  const roots = Array.from({ length: many }, (_, k) => ({ way: ((k + 0.5 * (rnd() - 0.5)) / many) * 2 * PI + f.seed, wind: (rnd() - 0.5) * 1.1, wave: rnd() * 6.28, long: f.long * (0.6 + 0.55 * rnd()), thick: f.thick * (0.75 + 0.5 * rnd()), fork: rnd() }));

  const [pos, uv, tone]: number[][] = [[], [], []];
  const index: number[] = [];
  const put = (x: number, y: number, z: number, u: number, v: number, light: number): number => {
    pos!.push(x, y, z);
    // The quarter of a picture that is a stem, dark and full of earth at its foot.
    if (fungus) uv!.push((((u % 1) + 1) % 1) * 0.48 + 0.01, 0.004 + 0.05 * min(1, max(0, y / f.high)));
    else uv!.push(u, v);
    tone!.push(light);
    return pos!.length / 3 - 1;
  };
  const face = (a: number, b: number, c: number, d: number): void => void index.push(a, b, c, a, c, d);

  /* The stem swells, more where a root begins. */
  // As narrow as a third of the way from one to the next, so that there are hollows between them.
  const narrow = max(0.42 / many, min(0.9 / many * 2, 0.5 / f.many * 2)) * 1.05;
  const bulge = (a: number): number => {
    let s = 0;
    for (const q of roots) {
      const d = abs(((a - q.way + 3 * PI) % (2 * PI)) - PI);
      s = max(s, exp(-(d * d) / (2 * narrow * narrow)) * (q.thick / f.thick));
    }
    return s;
  };
  /* The bark goes on where that of the stem ends: the same place in the picture on every side, and from there straight down. A picture comes round after 1. */
  const top = girth(wood, heights[0]!, ways) ?? stem;
  const along = new Float32Array(ways + 1);
  for (let k = 1; k <= ways; k++) {
    const by = top.u[k % ways]! - top.u[k - 1]!;
    along[k] = along[k - 1]! + (level < 2 ? by - round(by) : -max(1, round(2 * PI * mean * AROUND)) / ways);
  }
  // Where a seam of the stem was met the sum does not come round: it is spread over all sides.
  const off = (round(along[ways]!) || -1) - along[ways]!;
  for (let k = 0; k <= ways; k++) along[k]! += top.u[0]! + (off * k) / ways;
  // Up or down in the picture as the stem itself has it.
  const under = girth(wood, heights[0]! * 0.7, ways) ?? stem;
  let down = 0;
  for (let k = 0; k < ways; k++) down += under.v[k]! - top.v[k]!;
  const falls = down > 0 ? -1 : 1;
  const start = top.v.reduce((a, b) => a + b, 0) / ways;
  const wild = level < 2 && top.v.some((v) => abs(v - start) > 0.3);
  let before: number[] = [];
  for (const [n, y] of heights.entries()) {
    const own = girth(wood, max(0.05, y), ways) ?? stem;
    const t = max(0, 1 - max(0, y) / f.high);
    const ring: number[] = [];
    for (let k = 0; k <= ways; k++) {
      const a = (((k % ways) + 0.5) / ways) * 2 * PI;
      const b = bulge(a);
      // It begins under the bark, comes out of it, and below the ground it goes straight down.
      const j = k % ways;
      const thin = min(own.r[j]!, own.r[(j + 1) % ways]!, own.r[(j + ways - 1) % ways]!) * 0.97 - 0.02;
      const r = n ? max(own.r[j]!, stem.r[j]! * min(1, t * 1.6)) + (f.flare * 0.55 * t * t + b * f.thick * 2.5 * t ** 1.45) * (y < -0.4 ? 0.9 : 1) + 0.006 : thin;
      const dark = 1 - 0.62 * t * (1 - b) - 0.2 * t * t;
      ring.push(put(own.x + cos(a) * r, y, own.z + sin(a) * r, along[k]!, (wild ? start : top.v[j]!) + falls * (y - heights[0]!) * ALONG, top.light[j]! * dark));
    }
    if (n) for (let k = 0; k < ways; k++) face(before[k]!, before[k + 1]!, ring[k + 1]!, ring[k]!);
    before = ring;
  }

  /* The roots: an arch over the ground, with walls that go down into it. */
  const [across, steps] = [ACROSS[min(2, level)]!, STEPS[min(2, level)]!];
  const run = (q: (typeof roots)[number], from: number, side: number): void => {
    let last: number[] = [];
    let far = 0;
    const path = (s: number): [number, number] => {
      const way = q.way + (q.wind * s * s + 0.16 * sin(q.wave + s * 6)) * (s > 0 ? 1 : 0) + side * (s - from) * 0.95;
      const r = mean * 0.55 + s * (mean * 0.45 + q.long);
      return [stem.x + cos(way) * r, stem.z + sin(way) * r];
    };
    const n = side ? max(2, round(steps * (1 - from))) : steps;
    for (let i = 0; i <= n; i++) {
      const s = from + ((1 - from) * i) / n;
      const [[x, z], [u, w]] = [path(s), path(s + 0.02)];
      const long = hypot(u - x, w - z) || 1;
      const [dx, dz] = [(u - x) / long, (w - z) / long];
      if (i) far += hypot(x - pos![last[0]! * 3]!, z - pos![last[0]! * 3 + 2]!);
      const slim = (side ? 0.72 : 1) * q.thick * (max(0, 1 - s) ** 0.62 * 0.92 + 0.1);
      // High where it leaves the stem, then flat over the ground with a hump or two, and at its end into it.
      const back = f.high * 0.62 * max(0, 1 - s * 1.7) ** 2.1 + slim * 0.62 + 0.035 * sin(q.wave * 3 + s * 9) * min(1, s * 3) * (1 - s) - 0.3 * max(0, (s - 0.62) / 0.38) ** 1.7;
      const ring: number[] = [];
      for (let k = 0; k <= across; k++) {
        const a = -1 + (2 * k) / across;
        // The outermost two go down.
        const end = level < 2 && (k === 0 || k === across);
        const turn = a * (level < 2 ? (end ? 1 : across / (across - 2)) : 1);
        const [o, h] = level > 1 ? [turn, 1 - turn * turn] : end ? [turn * 1.12, -1] : [sin(turn * PI * 0.5), cos(turn * PI * 0.5)];
        const up = end || (level > 1 && k !== across / 2) ? -0.34 : back - slim * 0.8 + h * slim * 0.8;
        ring.push(put(x - dz * o * slim, up, z + dx * o * slim, o * slim * AROUND * 1.25 + q.wave, far * ALONG, 0.42 + 0.5 * max(0, h)));
      }
      if (i) for (let k = 0; k < across; k++) face(last[k]!, last[k + 1]!, ring[k + 1]!, ring[k]!);
      last = ring;
    }
  };
  for (const q of roots) {
    run(q, 0, 0);
    // Some of them part on their way.
    if (level < 2 && q.fork > 0.45 && q.long > 0.8) run(q, 0.34 + 0.2 * (q.fork - 0.45), q.fork > 0.72 ? 1 : -1);
  }

  const total = pos!.length / 3;
  const out: Corners = { position: Float32Array.from(pos!), normal: new Int8Array(total * 4), uv: Float32Array.from(uv!), how: new Uint8Array(total * 4), tint: new Uint8Array(total * 4), index: Uint32Array.from(index) };
  /* Which way it looks, out of its faces: all of them look outwards and up. */
  const nor = new Float32Array(total * 3);
  const P = out.position;
  for (let q = 0; q < index.length; q += 3) {
    const [a, b, d] = [index[q]! * 3, index[q + 1]! * 3, index[q + 2]! * 3];
    const [ux, uy, uz, vx, vy, vz] = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!, P[d]! - P[a]!, P[d + 1]! - P[a + 1]!, P[d + 2]! - P[a + 2]!];
    const g = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const v of [a, b, d]) for (let s = 0; s < 3; s++) nor[v + s]! += g[s]!;
  }
  // The first and the last corner of a ring are one.
  for (let n = 0; n < heights.length; n++) {
    const [a, b] = [n * (ways + 1) * 3, (n * (ways + 1) + ways) * 3];
    for (let s = 0; s < 3; s++) nor[a + s] = nor[b + s] = nor[a + s]! + nor[b + s]!;
  }
  /* What the bark is like there. */
  const hue = [0, 0, 0];
  let [what, seen] = [0, 0];
  for (let v = 0; v < wood.position.length / 3; v++) if (abs(wood.position[v * 3 + 1]! - 0.5) < 0.5 && hypot(wood.position[v * 3]! - stem.x, wood.position[v * 3 + 2]! - stem.z) < mean * 1.5) {
    for (let s = 0; s < 3; s++) hue[s]! += wood.tint[v * 4 + s]!;
    what = wood.how[v * 4 + 2]!;
    seen++;
  }
  for (let v = 0; v < total; v++) {
    const l = hypot(nor[v * 3]!, nor[v * 3 + 1]!, nor[v * 3 + 2]!) || 1;
    out.normal.set([0, 1, 2].map((s) => round((nor[v * 3 + s]! / l) * 127)), v * 4);
    out.how.set([0, round(((v * 37) % 97) * 2.6), what, round(min(1, tone![v]!) * 255)], v * 4);
    out.tint.set([...hue.map((h) => round(seen ? h / seen : 160)), 255], v * 4);
  }
  return out;
}
