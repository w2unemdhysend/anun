import type { Slices } from '../../rendering/slices';
import { beyondAt, covered, mouthsOf, type Mouth } from '../../world/beyond';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import { wallAt } from '../../world/ground';
import { CELL } from '../../world/plan';
import { CAP } from '../../world/reliefCraft';
import type { Craft } from './lands';
import type { Run } from './run';
import { clamp, ease, lerp, Steps, zoneOf, type Yard } from './site';
import { hew, U, V, type Cut, type Plane } from './stone';
import { crest, masonry, type Edge } from './walls';

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 1, vz: 0 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0.05, sink: 0.6, edge: 0.65, foot: 0.3 };
/** From here on an arch leans over the way: nobody walks into it. */
const SPRING = 3.1;
/** How far the front stands before the mouth. */
const FRONT = 0.4;

/** A straight face from one point to another, looking to the left of the way there. */
function face(y: Yard, cell: number, x0: number, z0: number, x1: number, z1: number, id: number, bend0 = 0, bend1 = 0): Run {
  const long = Math.hypot(x1 - x0, z1 - z0);
  const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
  const [nx, nz] = [-dz, dx];
  const way = (turn: number): [number, number] => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [nx * c - nz * s, nx * s + nz * c];
  };
  const [ax, az] = way(-bend0 / 2);
  const [bx, bz] = way(bend1 / 2);
  const run: Run = { x: [], z: [], s: [], cell: [], low: [], long, rock: 0, pit: false, bend0, bend1, ax, az, bx, bz, closed: false, torn: false, id };
  const many = Math.max(1, Math.ceil(long / 0.8));
  for (let q = 0; q <= many; q++) {
    const s = (q / many) * long;
    run.x.push(x0 + dx * s);
    run.z.push(z0 + dz * s);
    run.s.push(s);
    run.cell.push(cell);
    run.low.push(-1);
  }
  void y;
  return run;
}

/** Gatehouses: where a tunnel comes out under the sky it has a front of hewn stone, broken above, with an arch and a tower on each side. */
export function* gates(y: Yard, first: number): Slices {
  const { p, fine } = y;
  let id = first;
  for (const g of mouthsOf(p)) {
    const land = BiomeRegistry[p.zone[g.cell] ? p.from! : p.biome];
    const zone = zoneOf(p, g.cell);
    const craft = y.craft(zone);
    const steps = new Steps(-40, 70, craft.course[0], craft.course[1], p.seed + 3);
    // Along the front (a), and out of it (b).
    const [tx, tz] = [g.nz, -g.nx];
    const X = (a: number, b: number): number => g.x + tx * a + g.nx * b;
    const Z = (a: number, b: number): number => g.z + tz * a + g.nz * b;
    // The wall beside it may lie a little further back than the mouth: there one measures how wide it is.
    let [left, right] = gap(y, g, X, Z);
    let deep = 0;
    while (right - left > g.wide + 1.6 && deep > -3) [left, right] = gap(y, g, X, Z, (deep -= 0.5));
    const mid = (left + right) / 2;
    const half = (right - left) / 2;
    const crown = g.top + 0.75 - g.y - SPRING;
    const pointed = land.id === 'pinewood' || land.id === 'ashwood' || land.id === 'glacier';
    /** Height of the arch over the way. */
    const arch = (a: number): number => {
      const e = Math.min(1, Math.abs(a - mid) / half);
      return g.y + SPRING + crown * Math.sqrt(Math.max(0, 1 - e * e * (pointed ? 0.4 + 0.6 * e : 1)));
    };
    const hill = (a: number): number => {
      // Whoever comes near does not see the mountain behind it either.
      let most = -Infinity;
      for (let b = 1.6; b < 16; b += 2.4) {
        const h = beyondAt(p, X(a, -b), Z(a, -b)) - 0.22 * (b - 1.6);
        if (h > most) most = h;
      }
      return most > -Infinity ? Math.min(most, g.top + 6.5) : g.top + 2.4;
    };
    const seed = p.seed + Math.round(g.x * 7 + g.z * 13);
    /** The broken upper edge, in single courses. */
    const torn = (a: number, base: number, most: number): number => {
      const n = hills(a * 0.55 + seed, 3, 651) * 0.7 + luck(Math.floor(a * 1.15 + 40), seed, 652) * 0.3;
      return base + most * (Math.round(ease(0.28, 0.72, n) * 5) / 5);
    };
    const top = (a: number): number => Math.max(hill(a) + 0.2, torn(a, g.top + 1.9, 2.6));
    const floor: Edge = () => g.y - 0.4;
    const long = craft.stone;
    const wide = 2.5 + 0.8 * luck(seed, 1, 653);
    // The front above the arch, and its other side, for whoever looks out of the tunnel.
    {
      const [from, to] = [left - 1.1, right + 1.1];
      const run = face(y, g.cell, X(from, FRONT), Z(from, FRONT), X(to, FRONT), Z(to, FRONT), id++);
      const over = (a: number): number => (a > left && a < right ? arch(a) + 0.2 : g.y + CAP - 0.05);
      yield* masonry(y, run, { lo: (s) => over(from + s), hi: (s) => top(from + s), steps, long, craft, stands: false });
      yield* crest(y, run, { top: (s) => top(from + s) - 0.06, deep: 1.1, over: 0.05, long: [0.5, 1.2], thick: 0.4, wild: 0.22, craft, tint: 0.85 });
      const back = face(y, g.cell, X(right, -0.5), Z(right, -0.5), X(left, -0.5), Z(left, -0.5), id++);
      yield* masonry(y, back, { lo: (s) => arch(right - s) + 0.1, hi: () => g.top + 2, steps, long, craft, stands: false });
      // A row of longer stones over it.
      if (fine > 1) band(y, g, craft, X, Z, left - 0.2, right + 0.2, g.y + SPRING + crown + 0.95, 0.34, zone);
      yield;
    }
    // Beside the way down to the ground.
    for (const [from, to] of [[left - 1.1, left], [right, right + 1.1]] as const) {
      const run = face(y, g.cell, X(from, FRONT), Z(from, FRONT), X(to, FRONT), Z(to, FRONT), id++, 0, 0);
      yield* masonry(y, run, { lo: floor, hi: () => g.y + CAP, steps, long, craft });
      // The side one passes.
      const [a, b0, b1] = from < left ? [left, FRONT, deep - 0.6] : [right, deep - 0.6, FRONT];
      const jamb = face(y, g.cell, X(a, b0), Z(a, b0), X(a, b1), Z(a, b1), id++, -1.57, -1.57);
      yield* masonry(y, jamb, { lo: floor, hi: () => g.y + SPRING + 0.1, steps, long: [0.5, 1], craft });
    }
    yield* ring(y, g, craft, X, Z, mid, half, arch, zone, 0.72, FRONT + 0.1, 1.05, seed);
    if (fine > 1) yield* ring(y, g, craft, X, Z, mid, half - 0.02, (a) => arch(mid + (a - mid) * 1.0) - 0.3, zone, 0.34, FRONT - 0.32, 0.6, seed + 5);
    yield;
    // The rock beside the way is ragged there: what one sees past its edge is stone, and not the sky.
    for (const b of [-0.85, -2.2, -3.6]) {
      const [l, r] = gap(y, g, X, Z, b);
      if (r - l > g.wide + 3) continue;
      for (const [from, to] of [[l - 3, l + 0.05], [r - 0.05, r + 3]] as const) {
        let free = false;
        for (let a = from + 0.3; a < to - 0.2; a += 0.3) free ||= wallAt(p, X(a, b), Z(a, b)) > 0.05;
        if (free) continue;
        // From above one would see them stand alone in the dark.
        yield* masonry(y, face(y, g.cell, X(from, b), Z(from, b), X(to, b), Z(to, b), id++), { lo: floor, hi: () => g.top + 1.4, steps, long, craft, high: true, stands: false });
      }
    }
    // Ribs across the tunnel behind it, as far as it goes on straight.
    for (let b = -3.2; fine > 1 && b > -17; b -= 3.2) {
      const c = Math.floor(Z(0, b) / CELL) * p.w + Math.floor(X(0, b) / CELL);
      if (!p.kind[c] || !covered(p, c) || p.high[c] !== g.top) break;
      const [l, r] = gap(y, g, X, Z, b);
      if (r - l > g.wide + 2 || r - l < 4) continue;
      const [m, h] = [(l + r) / 2, (r - l) / 2];
      const rise = g.top + 1.25 - g.y - SPRING;
      const curve = (a: number): number => {
        const e = Math.min(1, Math.abs(a - m) / h);
        return g.y + SPRING + rise * Math.sqrt(Math.max(0, 1 - e * e * (pointed ? 0.4 + 0.6 * e : 1)));
      };
      yield* ring(y, g, craft, (a, o) => X(a, b + o), (a, o) => Z(a, b + o), m, h, curve, zone, 0.5, 0.26, 0.27, seed + 9);
      const back = { ...g, nx: -g.nx, nz: -g.nz };
      yield* ring(y, back, craft, (a, o) => X(-a, b - o), (a, o) => Z(-a, b - o), -m, h, (a) => curve(-a), zone, 0.5, 0.26, 0.27, seed + 9);
      // They stand on half pillars.
      for (const [a, side] of [[l, 1], [r, -1]] as const) {
        const legs = [[a + side * 0.02, -0.26, a + side * 0.42, -0.26], [a + side * 0.42, -0.26, a + side * 0.42, 0.26], [a + side * 0.42, 0.26, a + side * 0.02, 0.26]];
        for (const q of side > 0 ? legs.map(([sa, sb, ea, eb]) => [ea, eb, sa, sb]) : legs) {
          const run = face(y, c, X(q[0]!, b + q[1]!), Z(q[0]!, b + q[1]!), X(q[2]!, b + q[3]!), Z(q[2]!, b + q[3]!), id++, 0, 0);
          yield* masonry(y, run, { lo: () => g.y - 1.6, hi: () => g.y + CAP, steps, long: [0.5, 0.9], craft });
        }
      }
    }
    for (const side of [-1, 1] as const) {
      const inner = side < 0 ? left - 0.55 : right + 0.55;
      const outer = inner + side * wide;
      // So far out that nobody walks through it.
      let out = 0.2;
      for (const far of [1.5, 1.2, 0.9, 0.6]) {
        let free = true;
        for (let a = 0; a <= 1 && free; a += 0.25) for (const b of [far, far * 0.5]) if (wallAt(p, X(lerp(inner, outer, a), b), Z(lerp(inner, outer, a), b)) > 0.12) free = false;
        if (free) {
          out = far;
          break;
        }
      }
      const tall = 1.4 + 2.8 * luck(seed, side + 3, 654);
      const lower = g.y + (g.top - g.y) * lerp(0.62, 0.8, luck(seed, side + 5, 655));
      // Two storeys: the upper one steps back.
      for (const [stage, inset] of [[0, 0], [1, 0.32]] as const) {
        const [a0, a1] = side < 0 ? [outer + inset, inner - inset] : [inner + inset, outer - inset];
        const b1 = FRONT + 0.1 + out - inset;
        const b0 = -0.8;
        const end = (a: number, b: number): number => {
          if (!stage) return lower;
          const n = hills(a * 0.7 + seed, b * 0.7 + side * 5, 656) * 0.65 + luck(Math.floor(a * 1.3 + 60), Math.floor(b * 1.3 + 60), seed) * 0.35;
          return Math.max(hill(clamp(a, left - 1, right + 1)) + 0.4, g.top + 1.6 + tall * (Math.round(ease(0.2, 0.75, n) * 6) / 6));
        };
        const sides = [
          [a0, b0, a0, b1, 0, -1.57], [a0, b1, a1, b1, -1.57, -1.57], [a1, b1, a1, b0, -1.57, 0],
        ] as const;
        for (const [sa, sb, ea, eb, bend0, bend1] of sides) {
          const run = face(y, g.cell, X(sa, sb), Z(sa, sb), X(ea, eb), Z(ea, eb), id++, bend0, bend1);
          const at = (s: number): [number, number] => [lerp(sa, ea, s / run.long), lerp(sb, eb, s / run.long)];
          const up: Edge = (s) => end(...at(s));
          if (!stage) {
            yield* masonry(y, run, { lo: floor, hi: () => g.y + CAP, steps, long, craft });
            yield* masonry(y, run, { lo: () => g.y + CAP, hi: up, steps, long, craft, stands: false });
            yield* crest(y, run, { top: () => g.y + CAP, deep: 1, over: -0.04, long: [0.6, 1.3], thick: 0.2, wild: 0.05, craft, tint: 0.9 });
          } else yield* masonry(y, run, { lo: () => lower - 0.2, hi: up, steps, long, craft, stands: false });
          yield* crest(y, run, { top: (s) => up(s) - (stage ? 0.08 : 0.02), deep: stage ? 1.2 : 0.7, over: stage ? 0.03 : 0.09, long: [0.5, 1.2], thick: stage ? 0.4 : 0.26, wild: stage ? 0.24 : 0.04, craft, tint: 0.95 });
        }
        yield;
      }
    }
  }
}

type At = (a: number, b: number) => number;

/** From where to where the way is open in front of a mouth. */
function gap(y: Yard, g: Mouth, X: At, Z: At, by = 0): [number, number] {
  const end = (side: -1 | 1): number => {
    for (let a = g.wide / 2 + 2.4; a > 1; a -= 0.1) for (const b of [-0.5, 0, 0.5]) if (wallAt(y.p, X(a * side, by + b), Z(a * side, by + b)) > 0.02) return a * side;
    return side;
  };
  return [end(-1), end(1)];
}

/** The stones of an arch, standing out of the front a little; what goes into the wall is its underside. */
function* ring(y: Yard, g: Mouth, craft: Craft, X: At, Z: At, mid: number, half: number, arch: (a: number) => number, zone: 0 | 1, wide: number, out: number, deep: number, seed: number): Slices {
  const pts: [number, number][] = [];
  // Evenly along the curve and not along the ground.
  const N = 240;
  let sum = 0;
  const way: number[] = [0];
  const P = (q: number): [number, number] => {
    const a = mid - half * Math.cos((q / N) * Math.PI);
    return [a, arch(a)];
  };
  for (let q = 1; q <= N; q++) {
    const [a, b] = [P(q - 1), P(q)];
    way.push((sum += Math.hypot(b[0] - a[0], b[1] - a[1])));
  }
  const many = Math.round(sum / (y.fine < 2 ? 1.1 : 0.52)) | 1;
  for (let n = 0, q = 0; n <= many; n++) {
    const s = (n / many) * sum;
    while (q < N - 1 && way[q + 1]! < s) q++;
    const t = clamp((s - way[q]!) / Math.max(1e-6, way[q + 1]! - way[q]!), 0, 1);
    const [a, b] = [P(q), P(q + 1)];
    pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
  }
  /** The way out of the arch at joint n. */
  const from = (n: number): [number, number] => {
    const [a, b] = [pts[Math.max(0, n - 1)]!, pts[Math.min(many, n + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return n === 0 ? [-1, 0] : n === many ? [1, 0] : [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  plane.ux = g.nz;
  plane.uz = -g.nx;
  for (let n = 0; n < many; n++) {
    const [a, b] = [pts[n]!, pts[n + 1]!];
    const [u, v] = [from(n), from(n + 1)];
    const key = n === many >> 1;
    const w = wide * (key ? 1.3 : lerp(0.92, 1.1, luck(n, seed, 657)));
    const o = [a[0], b[1] < a[1] ? b[1] : a[1]];
    const m = y.masses.at(X(a[0], out), Z(a[0], out), zone);
    [plane.ox, plane.oy, plane.oz] = [X(o[0]!, out), o[1]!, Z(o[0]!, out)];
    const g0 = 0.012;
    const list: [number, number][] = [[a[0] + g0, a[1]], [b[0] - g0, b[1]], [b[0] + v[0] * w - g0, b[1] + v[1] * w], [a[0] + u[0] * w + g0, a[1] + u[1] * w]];
    for (let i = 0; i < 4; i++) [U[i], V[i]] = [list[i]![0] - o[0]!, list[i]![1] - o[1]!];
    Object.assign(cut, { out: (key ? 0.1 : 0) + 0.05 * luck(n, seed, 658), tu: (luck(n, seed, 659) - 0.5) * 0.04, tv: 0, bevel: craft.bevel * 1.2, sink: deep, low: false, edge: 0.7, foot: 0.45 });
    m.built = 1;
    m.rock = 0;
    m.seed = luck(n, seed, 660) * 0.98 + 0.01;
    m.tint = 0.5 * lerp(0.9, 1.25, luck(n, seed, 661));
    m.wet = 0;
    m.moss = craft.mossy * 0.35 * luck(n, seed, 662);
    hew(m, 4, plane, cut, 0.9);
    if (n % 20 === 19) yield;
  }
}

/** One row of stones that stands out of the front. */
function band(y: Yard, g: Mouth, craft: Craft, X: At, Z: At, from: number, to: number, at: number, tall: number, zone: 0 | 1): void {
  plane.ux = g.nz;
  plane.uz = -g.nx;
  let a = from;
  for (let n = 0; a < to - 0.05; n++) {
    let e = a + lerp(0.7, 1.5, luck(n, 4, y.p.seed + 71));
    if (to - e < 0.6) e = to;
    const m = y.masses.at(X(a, FRONT), Z(a, FRONT), zone);
    [plane.ox, plane.oy, plane.oz] = [X(a, FRONT), at, Z(a, FRONT)];
    [U[0], V[0], U[1], V[1], U[2], V[2], U[3], V[3]] = [0.01, 0, e - a - 0.01, 0, e - a - 0.01, tall, 0.01, tall];
    Object.assign(cut, { out: 0.16 + 0.03 * luck(n, 5, y.p.seed + 71), tu: 0, tv: -0.12, bevel: craft.bevel * 1.3, sink: 0.2, low: false, edge: 0.75, foot: 0.35 });
    m.built = 1;
    m.rock = m.wet = 0;
    m.seed = luck(n, 6, y.p.seed + 71) * 0.98 + 0.01;
    m.tint = 0.55;
    m.moss = craft.mossy * 0.6 * luck(n, 7, y.p.seed + 71);
    // Some of them have fallen.
    if (luck(n, 8, y.p.seed + 71) > 0.12) hew(m, 4, plane, cut, 1);
    a = e;
  }
}
