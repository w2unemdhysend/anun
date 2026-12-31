import { drawnAt } from '../art/vegetation';
import { bedAt } from './beds';
import { aloftAt, AROUND, beyondOf, covered } from './beyond';
import { BiomeRegistry, landAt } from './biomes/registry';
import type { BiomePlan } from './biomes/types';
import { hills } from './chance';
import { cellAt, floorAt } from './ground';
import { grainAt, type Grain } from './outline';
import { CELL, PIT, RAMP, type Place } from './plan';
import { FAR, FINE, reliefOf } from './reliefCraft';
import { mossAt, wholeAt } from './soil';

/**
 * What grows where: a picture of the ground of a place, half a metre from point to point, painted by rules and by strokes of a brush.
 * Nobody bumps into grass, so the rules of the fight never ask it. The same place always has the same meadow.
 */

/** Kinds of grass. Their place in this list is their number in the picture; how each looks is in stage/grove/kinds.ts. */
export const GRASS = ['none', 'lush', 'moss', 'needle', 'scarlet', 'straw', 'dune', 'weed', 'sedge', 'reed', 'thread', 'rime', 'leafy', 'pale'] as const;
export type Grass = (typeof GRASS)[number];
const N = Object.fromEntries(GRASS.map((g, i) => [g, i])) as Record<Grass, number>;

/** Metres that 255 stands for. */
export const TALL = 1.6;

export interface Meadow {
  /** Points along x and z. */
  w: number;
  d: number;
  /** Four numbers a point: how thick, how high (255 = TALL), how dry, and two kinds: the usual one + 16 x the one among it. */
  data: Uint8Array;
}
/** One touch of the brush. density 0 mows. */
export interface Stroke {
  x: number;
  z: number;
  r: number;
  density: number;
  kind?: Grass;
  /** Metres, else as high as that kind likes to be. */
  high?: number;
}
/** How high each kind is when somebody paints it. */
const USUAL: Record<Grass, number> = { none: 0, lush: 0.42, moss: 0.05, needle: 0.26, scarlet: 0.3, straw: 0.4, dune: 0.55, weed: 0.3, sedge: 0.5, reed: 1.25, thread: 0.22, rime: 0.24, leafy: 0.2, pale: 0.2 };

/** Everything a rule may ask about one point. */
interface Spot {
  land: BiomePlan;
  /** Metres to stone, to the rim of a pit, to a step in the ground (never below zero), all at most FAR. */
  wall: number;
  pit: number;
  step: number;
  /** 1 on slabs that lie whole. */
  whole: number;
  moss: number;
  /** 1 where everybody walks. */
  way: number;
  /** Metres to the edge of standing water, below zero in it. */
  water: number;
  /** Metres to the nearest thing that stands there. */
  foot: number;
  /** 1 under a hole in the vault. */
  light: number;
  /** Hills of three sizes, 0 to 1. */
  broad: number;
  mid: number;
  small: number;
  slope: boolean;
}
interface Blade {
  thick: number;
  high: number;
  dry: number;
  kind: number;
  among: number;
}

const { max, min, abs, hypot, floor, round } = Math;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** How much one is at an edge: a wall, a step, a rim, the foot of something. 1 right there. */
const edge = (q: Spot, reach: number): number => 1 - ease(0.15, reach, min(q.wall, q.foot, q.step * 1.25, q.pit * 1.15));
/** Bare earth, and the gaps between slabs that are broken. */
const earth = (q: Spot): number => 1 - ease(0.22, 0.62, q.whole);
const gaps = (q: Spot): number => ease(0.12, 0.4, q.whole) * (1 - ease(0.72, 0.93, q.whole));

function put(o: Blade, kind: Grass, among: Grass, thick: number, high: number, dry: number): void {
  o.kind = N[kind];
  o.among = N[among];
  o.thick = thick;
  o.high = high;
  o.dry = dry;
}

/** One rule for each land. */
const RULES: Record<string, (q: Spot, o: Blade) => void> = {
  jungle(q, o) {
    const e = edge(q, 1.5);
    const soft = earth(q);
    const patch = ease(0.3, 0.56, q.mid * 0.55 + q.broad * 0.45 + e * 0.35);
    const thick = max(soft * patch * (1 - 0.94 * q.way), e * 0.95 * max(soft, 0.45), gaps(q) * ease(0.42, 0.66, q.small) * 0.6 * (1 - 0.7 * q.way));
    const wet = 1 - ease(0.1, 1.5, abs(q.water));
    if (q.moss > 0.45 && soft < 0.6 && e < 0.65) return put(o, 'moss', 'leafy', max(thick * 0.6, q.moss * 0.85), 0.05 + 0.05 * q.small, 0.1);
    if (wet > 0.2) return put(o, 'sedge', 'lush', max(thick, wet), mix(0.3, 0.62, q.small), 0.1);
    put(o, 'lush', 'leafy', thick, mix(0.13, 0.3, q.broad) + 0.44 * e * (0.35 + 0.65 * q.small), 0.12 + 0.3 * q.mid * (1 - q.moss));
  },
  pinewood(q, o) {
    const e = edge(q, 1.3);
    const patch = ease(0.36, 0.58, q.mid * 0.6 + q.small * 0.25 + q.broad * 0.15 + e * 0.22);
    const thick = max(earth(q) * patch * 0.9 * (1 - 0.92 * q.way), e * 0.7 * max(earth(q), 0.35), gaps(q) * ease(0.5, 0.7, q.small) * 0.4);
    if (q.moss > 0.56 && q.small > 0.5 && e < 0.7) return put(o, 'moss', 'needle', max(thick * 0.5, q.moss * 0.95 * (1 - 0.6 * q.way)), 0.045 + 0.05 * q.small, 0.15);
    put(o, 'needle', 'straw', thick, mix(0.15, 0.3, q.broad) + 0.24 * e * q.small, 0.3 + 0.45 * q.broad);
  },
  ashwood(q, o) {
    const e = edge(q, 1.4);
    const patch = ease(0.38, 0.6, q.mid * 0.55 + q.broad * 0.3 + q.small * 0.15 + e * 0.25);
    const thick = max(earth(q) * patch * 0.92 * (1 - 0.93 * q.way), e * 0.8 * max(earth(q), 0.35), gaps(q) * ease(0.5, 0.7, q.small) * 0.45);
    const red = q.broad > 0.5;
    put(o, red ? 'scarlet' : 'straw', red ? 'straw' : 'scarlet', thick, mix(0.14, 0.27, q.mid) + 0.3 * e * q.small, 0.25 + 0.5 * q.small);
  },
  fungal(q, o) {
    const e = edge(q, 1.4);
    const wet = 1 - ease(0, 2.2, abs(q.water));
    if (q.moss > 0.42) return put(o, 'moss', 'thread', q.moss * (1 - 0.6 * q.way) * 0.9, 0.04 + 0.05 * q.small, 0.1);
    put(o, 'thread', 'pale', max(ease(0.56, 0.72, q.mid) * 0.7 * (1 - q.way), e * 0.6, wet * 0.9) * max(earth(q), 0.3), 0.08 + 0.12 * q.small + 0.2 * e * q.mid, 0.1);
  },
  citadel(q, o) {
    const e = edge(q, 0.8);
    const thick = max(earth(q) * ease(0.4, 0.62, q.mid + 0.15 * q.small) * (1 - 0.85 * q.way), gaps(q) * ease(0.38, 0.62, q.small) * 0.75 * (1 - 0.6 * q.way), e * ease(0.42, 0.6, q.mid) * 0.8);
    put(o, 'weed', 'straw', thick, 0.09 + 0.12 * q.small + 0.3 * e * q.small, 0.5 + 0.45 * q.broad);
  },
  canals(q, o) {
    const e = edge(q, 0.9);
    const bank = 1 - ease(0.1, 1.3, min(q.pit, abs(q.water)));
    if (q.water < 0.35 && q.water > -0.7) return put(o, ease(0.45, 0.5, q.mid) > 0.5 ? 'reed' : 'sedge', 'sedge', ease(0.42, 0.62, q.mid) * 0.8, mix(0.5, 1.15, q.small), 0.2 + 0.3 * q.broad);
    if (bank > 0.1 && q.mid > 0.45) return put(o, 'sedge', 'weed', bank * ease(0.45, 0.62, q.mid), 0.2 + 0.4 * bank * q.small, 0.25);
    if (q.moss > 0.45) return put(o, 'moss', 'weed', q.moss * 0.85 * (1 - 0.6 * q.way), 0.035 + 0.04 * q.small, 0.1);
    put(o, 'weed', 'moss', max(gaps(q) * ease(0.45, 0.65, q.small) * 0.6, earth(q) * 0.6 * ease(0.45, 0.65, q.mid), e * ease(0.5, 0.65, q.mid) * 0.6) * (1 - 0.7 * q.way), 0.07 + 0.1 * q.small + 0.18 * e, 0.3);
  },
  astral(q, o) {
    const e = 1 - ease(0.2, 1.4, min(q.pit, q.foot, q.step));
    put(o, 'pale', 'moss', max(e * ease(0.5, 0.68, q.mid) * 0.75, gaps(q) * ease(0.55, 0.75, q.small) * 0.5) * (1 - 0.6 * q.way), 0.08 + 0.1 * q.small + 0.16 * e, 0.1);
  },
  coast(q, o) {
    const e = edge(q, 1.6);
    const dry = ease(1.4, FAR, q.pit);
    const patch = ease(0.46, 0.66, q.mid * 0.6 + q.broad * 0.4 + e * 0.16);
    put(o, 'dune', q.broad > 0.55 ? 'needle' : 'straw', max(patch * 0.72 * (1 - 0.95 * q.way), e * 0.55 * ease(0.3, 0.55, q.small)) * dry, mix(0.2, 0.36, q.mid) + 0.26 * e * q.small, 0.3 + 0.4 * q.small);
  },
  dunes(q, o) {
    const e = edge(q, 1.3);
    put(o, 'dune', 'straw', max(ease(0.62, 0.76, q.mid * 0.7 + q.small * 0.3) * 0.5 * (1 - q.way), e * 0.55 * ease(0.48, 0.66, q.mid), 0.8 * (1 - ease(0, 1.4, abs(q.water)))), mix(0.18, 0.34, q.small) + 0.24 * e, 0.62 + 0.36 * q.broad);
  },
  glacier(q, o) {
    const e = edge(q, 1.2);
    put(o, 'rime', 'straw', max(ease(0.6, 0.74, q.mid * 0.7 + q.small * 0.3) * 0.55 * (1 - q.way), e * 0.5 * ease(0.45, 0.62, q.mid)), 0.1 + 0.1 * q.small + 0.14 * e, 0.3 + 0.5 * q.small);
  },
  halls(q, o) {
    // Only where daylight gets in, and moss where it is damp.
    const e = edge(q, 1);
    if (q.light > 0.12 && q.small > 0.3) return put(o, q.light > 0.35 ? 'lush' : 'moss', 'leafy', q.light * ease(0.25, 0.5, q.small) * max(earth(q), 0.35) * (1 - 0.5 * q.way), 0.05 + 0.2 * q.light * q.small + 0.1 * e, 0.25);
    put(o, 'moss', 'pale', max(ease(0.55, 0.85, q.moss) * 0.8, e * ease(0.6, 0.72, q.mid) * 0.75) * (1 - 0.7 * q.way), 0.03 + 0.035 * q.small, 0.2);
  },
  foundry(q, o) {
    put(o, 'moss', 'moss', 0, 0, 0);
    if (q.moss > 0.75 && q.wall < 0.8) put(o, 'moss', 'weed', q.moss * 0.4, 0.035, 0.6);
  },
};
const ruleOf = (land: BiomePlan): ((q: Spot, o: Blade) => void) => RULES[land.id] ?? RULES.halls!;

/** Straight pieces of the ways through rooms: from every mouth to the middle. */
export function waysOf(p: Place): { ax: number; az: number; bx: number; bz: number }[] {
  const out: { ax: number; az: number; bx: number; bz: number }[] = [];
  const mouths = new Map<number, { x: number; z: number; n: number; i: number; k: number }[]>();
  for (let k = 1; k < p.d - 1; k++)
    for (let i = 1; i < p.w - 1; i++) {
      const c = k * p.w + i;
      if (!p.kind[c] || p.kind[c] === PIT || p.room[c]! >= 0) continue;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const room = p.room[(k + b) * p.w + i + a]!;
        if (room < 0) continue;
        const list = mouths.get(room) ?? [];
        mouths.set(room, list);
        // Cells side by side are one mouth.
        const same = list.find((q) => hypot(q.i - i, q.k - k) < 1.5);
        const [x, z] = [(i + 0.5 + a * 0.5) * CELL, (k + 0.5 + b * 0.5) * CELL];
        if (!same) list.push({ x, z, n: 1, i, k });
        else {
          same.x = (same.x * same.n + x) / (same.n + 1);
          same.z = (same.z * same.n + z) / (same.n + 1);
          same.n++;
          [same.i, same.k] = [i, k];
        }
      }
    }
  for (const r of p.rooms) {
    const [mx, mz] = [(r.x + r.w / 2) * CELL, (r.z + r.d / 2) * CELL];
    for (const q of mouths.get(r.id) ?? []) out.push({ ax: q.x, az: q.z, bx: mx, bz: mz });
  }
  return out;
}

/**
 * How far a point is out in the woods beyond the banks, where nobody goes but everybody looks: NaN where no grass can stand. Not on the hill over a tunnel nor on
 * the top of a cliff: from above those are not there.
 */
function outAt(p: Place, x: number, z: number): number {
  const b = beyondOf(p);
  const e = round(z + AROUND) * b.w + round(x + AROUND);
  const [far, cell] = [b.far[e]!, b.cell[e]!];
  return far < OUT[0] || far > OUT[1] || cell < 0 || covered(p, cell) || aloftAt(p, x, z) ? NaN : far;
}
/** From so many metres behind the edge of the way up to so many. */
const OUT = [1, 17] as const;

/** The meadow of a place as its rules paint it, in slices of about a millisecond. `stems`: what stands out in the woods and wants something green at its foot. */
export function* growing(p: Place, stems: readonly { x: number; z: number; r: number }[] = []): Generator<void, Meadow> {
  const r = reliefOf(p);
  const [w, d] = [r.w, r.d];
  const n = w * d;
  const m: Meadow = { w, d, data: new Uint8Array(n * 4) };
  // How near a way, a foot of something and water are.
  const way = new Float32Array(n).fill(9);
  for (const s of waysOf(p)) {
    const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
    const ll = dx * dx + dz * dz || 1;
    stamp(w, d, min(s.ax, s.bx) - 4, min(s.az, s.bz) - 4, max(s.ax, s.bx) + 4, max(s.az, s.bz) + 4, (x, z, at) => {
      const t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / ll);
      way[at] = min(way[at]!, hypot(s.ax + dx * t - x, s.az + dz * t - z));
    });
  }
  yield;
  const foot = new Float32Array(n).fill(9);
  const stands = (x0: number, z0: number, r0: number): void => stamp(w, d, x0 - r0 - 2.5, z0 - r0 - 2.5, x0 + r0 + 2.5, z0 + r0 + 2.5, (x, z, at) => (foot[at] = min(foot[at]!, hypot(x - x0, z - z0) - r0)));
  for (const [i, q] of p.posts.entries()) {
    if (i % 30 === 29) yield;
    stands(q.x, q.z, q.r);
  }
  yield;
  for (const q of p.decor) if (q.kind === 'rubble' || q.kind === 'boulder') stands(q.x, q.z, 0.7 * q.size);
  const water = new Float32Array(n).fill(9);
  for (const q of p.water) {
    yield;
    const [hx, hz] = q.r ? [q.r, q.r] : [q.w / 2, q.d / 2];
    const own = floor(q.x / CELL) + floor(q.z / CELL) * p.w;
    stamp(w, d, q.x - hx - 2.5, q.z - hz - 2.5, q.x + hx + 2.5, q.z + hz + 2.5, (x, z, at) => {
      if (abs(floorAt(p, x, z) - floorAt(p, q.x, q.z)) > 0.5 && own >= 0) return;
      const far = q.r ? hypot(x - q.x, z - q.z) - q.r : max(abs(x - q.x) - hx, abs(z - q.z) - hz);
      water[at] = min(water[at]!, far);
    });
  }
  yield;
  /** Where nothing may grow: wheels, vents, points, bowls of fire. */
  const bare = new Float32Array(n).fill(1);
  const clear = (x0: number, z0: number, r0: number, soft = 0.7): void => stamp(w, d, x0 - r0 - soft, z0 - r0 - soft, x0 + r0 + soft, z0 + r0 + soft, (x, z, at) => (bare[at] = min(bare[at]!, ease(r0, r0 + soft, hypot(x - x0, z - z0)))));
  for (const q of p.gears) clear(q.x, q.z, q.r);
  for (const q of p.pads) clear(q.x, q.z, 1.3);
  for (const q of p.steams) clear(q.x, q.z, 0.7);
  for (const q of p.spikes) clear(q.x, q.z, 1.1);
  for (const q of p.lamps) if (q.kind === 'brazier' || q.kind === 'hearth') clear(q.x, q.z, 0.75, 0.6);
  for (const q of p.ice) clear(q.x, q.z, q.r * 0.75, q.r * 0.3);
  for (const q of p.packs.length || p.boss ? [p.start] : []) clear(q.x, q.z, 1.2, 1.6);
  yield;

  const q: Spot = { land: landAt(p, 0, 0), wall: 0, pit: 0, step: 0, whole: 0, moss: 0, way: 0, water: 9, foot: 9, light: 0, broad: 0, mid: 0, small: 0, slope: false };
  const o: Blade = { thick: 0, high: 0, dry: 0, kind: 0, among: 0 };
  let grain: Grain = { seed: 0, x: 0, z: 0 };
  let [ci, ck] = [-1, -1];
  const wild = [p.biome, p.from].some((id) => id && BiomeRegistry[id].rim === 'grove');
  const green = new Float32Array(n);
  if (wild) for (const s of stems) stamp(w, d, s.x - s.r - 1.6, s.z - s.r - 1.6, s.x + s.r + 1.6, s.z + s.r + 1.6, (x, z, at) => (green[at] = max(green[at]!, 1 - ease(s.r, s.r + 1.6, hypot(x - s.x, z - s.z)))));
  const b = wild ? beyondOf(p) : null;
  /** The floor of the wood outside: grown as beside a way that nobody has walked for years. */
  const beyond = (at: number, x: number, z: number): void => {
    const far = outAt(p, x, z);
    if (far !== far || !b) return;
    const e = round(z + AROUND) * b.w + round(x + AROUND);
    const c = b.cell[e]!;
    const land = landAt(p, c % p.w, floor(c / p.w));
    if (land.rim !== 'grove') return;
    q.land = land;
    [q.broad, q.mid, q.small] = [hills(x / 6.7, z / 6.7, 61), hills(x / 2.3, z / 2.3, 62) * 0.66 + hills(x / 1.1, z / 1.1, 63) * 0.34, hills(x / 0.74, z / 0.74, 64)];
    [q.wall, q.pit, q.step, q.whole, q.way, q.light, q.water, q.slope] = [FAR, FAR, FAR, 0, 0, 0, 9, false];
    q.moss = ease(0.4, 0.75, hills(x / 4.1, z / 4.1, 81));
    q.foot = 1.4 * (1 - green[at]!) + 0.1;
    ruleOf(land)(q, o);
    // Steep ground is bare rock, and further in, where the crowns close, it is dark.
    const [gx, gz] = [b.high[e + 1]! - b.high[e - 1]!, b.high[e + b.w]! - b.high[e - b.w]!];
    const steep = hypot(gx, gz) / 2;
    const thick = max(o.thick, green[at]! * 0.7) * (steep === steep ? 1 - ease(0.7, 1.4, steep) : 0.4) * (1 - 0.6 * ease(OUT[1] * 0.4, OUT[1], far));
    if (thick < 0.03 || !o.kind) return;
    const v = at * 4;
    m.data[v] = round(clamp(thick) * 255);
    m.data[v + 1] = round(clamp((o.high * 1.25) / TALL) * 255);
    m.data[v + 2] = round(clamp(o.dry) * 255);
    m.data[v + 3] = o.kind + 16 * o.among;
  };
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < w; i++) {
      const at = k * w + i;
      const [x, z] = [i * FINE, k * FINE];
      if (r.wall[at]! < -0.9) {
        if (wild) beyond(at, x, z);
        continue;
      }
      if (r.wall[at]! < -0.4 || r.pit[at]! < -0.4) continue;
      // A point on the line between two cells asks the one it leans to.
      const c = cellAt(p, x, z);
      if (c < 0) continue;
      const [a, b] = [c % p.w, floor(c / p.w)];
      if (a !== ci || b !== ck) {
        [ci, ck] = [a, b];
        q.land = landAt(p, a, b);
        grain = grainAt(p, a, b);
      }
      if (p.kind[c] === PIT) continue;
      const [u, v, s] = [x - grain.x, z - grain.z, grain.seed];
      q.broad = hills(u / 6.7, v / 6.7, s + 61);
      q.mid = hills(u / 2.3, v / 2.3, s + 62) * 0.66 + hills(u / 1.1, v / 1.1, s + 63) * 0.34;
      q.small = hills(u / 0.74, v / 0.74, s + 64);
      q.wall = max(0, r.wall[at]!);
      q.pit = max(0, r.pit[at]!);
      q.step = abs(r.edge[at]!);
      q.whole = wholeAt(p, x, z, c);
      q.moss = mossAt(p, x, z, c);
      q.foot = max(0, foot[at]!);
      q.water = water[at]!;
      q.slope = p.kind[c] === RAMP;
      const worn = way[at]! + (q.mid - 0.5) * 2.4;
      q.way = q.slope || p.room[c]! < 0 ? ease(0.7, 2, q.wall + (q.mid - 0.5) * 1.6) : 1 - ease(1, 2.7, worn);
      q.light = 0;
      for (const h of p.breaches) q.light = max(q.light, 1 - ease(h.r * 0.55, h.r * 1.7, hypot(x - h.x, z - h.z)));
      ruleOf(q.land)(q, o);
      let thick = o.thick * bare[at]!;
      // Stairs are swept by feet; in the middle of standing water nothing stands.
      if (q.slope) thick *= 0.7 * edge(q, 1.1);
      // Around a stem nobody has trodden anything down.
      const bed = bedAt(p, x, z);
      if (bed > 0.05 && o.kind) thick = max(thick, bed * (0.4 + 0.5 * q.small) * bare[at]!);
      if (q.water < -0.75) {
        thick = 0;
        // But where a whole court is under water a hand deep, sedge comes up around the stems.
        if (bed > 0.3) put(o, 'sedge', 'sedge', (thick = bed * (0.32 + 0.4 * q.small)), 0.26 + 0.3 * q.small, 0.2);
      }
      if (thick < 0.03) continue;
      const e = at * 4;
      m.data[e] = round(clamp(thick) * 255);
      m.data[e + 1] = round(clamp(low(q, o.high) / TALL) * 255);
      m.data[e + 2] = round(clamp(o.dry) * 255);
      m.data[e + 3] = o.kind + 16 * o.among;
    }
    if (k % 2) yield;
  }
  for (const s of (p as { strokes?: readonly Stroke[] }).strokes ?? []) paint(m, s);
  return m;
}
/** Where one walks and fights nothing is higher than a shin: only edges may be. */
const low = (q: Spot, high: number): number => min(high, 0.3 + 0.9 * edge(q, 1.6));

function stamp(w: number, d: number, x0: number, z0: number, x1: number, z1: number, job: (x: number, z: number, at: number) => void): void {
  for (let k = max(0, Math.ceil(z0 / FINE)); k <= min(d - 1, floor(z1 / FINE)); k++) for (let i = max(0, Math.ceil(x0 / FINE)); i <= min(w - 1, floor(x1 / FINE)); i++) job(i * FINE, k * FINE, k * w + i);
}

/** One touch of the brush: nothing outside of its circle changes. */
export function paint(m: Meadow, s: Stroke): void {
  stamp(m.w, m.d, s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r, (x, z, at) => {
    const far = hypot(x - s.x, z - s.z) / max(s.r, 0.01);
    if (far >= 1) return;
    const much = 1 - ease(0.45, 1, far);
    const e = at * 4;
    m.data[e] = round(mix(m.data[e]!, clamp(s.density) * 255, much));
    if (!s.kind || s.density <= 0 || much < 0.15) return;
    m.data[e + 1] = round(mix(m.data[e + 1]!, clamp((s.high ?? USUAL[s.kind]) / TALL) * 255, much));
    m.data[e + 3] = N[s.kind] * 17;
  });
}

const made = new WeakMap<Int8Array, Meadow>();
export function meadowOf(p: Place): Meadow {
  let m = made.get(p.level);
  if (!m) {
    const work = growing(p);
    for (;;) {
      const q = work.next();
      if (!q.done) continue;
      m = q.value;
      break;
    }
    made.set(p.level, m);
  }
  return m;
}
/** What was painted in slices is known from then on. */
export const remember = (p: Place, m: Meadow): void => void made.set(p.level, m);

/** Brings the picture to a point: how thick, how many metres high, which kind. */
export function growsAt(m: Meadow, x: number, z: number): { thick: number; high: number; kind: Grass } {
  const [i, k] = [round(x / FINE), round(z / FINE)];
  if (i < 0 || k < 0 || i >= m.w || k >= m.d) return { thick: 0, high: 0, kind: 'none' };
  const e = (k * m.w + i) * 4;
  return { thick: m.data[e]! / 255, high: (m.data[e + 1]! / 255) * TALL, kind: GRASS[m.data[e + 3]! & 15] ?? 'none' };
}

/**
 * The ground under it for whoever draws blades: at a step there are two heights, and `side` says which one is meant.
 * Four numbers a point: the upper ground, the lower one, metres to the step or rim (> 0: up there), metres to stone.
 */
export function* bedding(p: Place): Generator<void, Float32Array> {
  const r = reliefOf(p);
  const { w, d } = r;
  const high = new Float32Array(w * d).fill(NaN);
  const out = new Float32Array(w * d * 4);
  for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
    if (!i && k % 3 === 2) yield;
    const h = r.wall[k * w + i]! > -0.6 ? floorAt(p, i * FINE, k * FINE) : NaN;
    if (Number.isFinite(h)) high[k * w + i] = h;
  }
  const wild = [p.biome, p.from].some((id) => id && BiomeRegistry[id].rim === 'grove');
  for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
    if (!i && k % 3 === 2) yield;
    const at = k * w + i;
    if (wild && r.wall[at]! < -0.6) {
      // The wood behind the bank: between it and the way there is rock, on which nothing stands.
      const far = outAt(p, i * FINE, k * FINE);
      const h = drawnAt(p, i * FINE, k * FINE);
      if (h === h && (far === far || r.wall[at]! < -0.9)) {
        out[at * 4] = out[at * 4 + 1] = h;
        out[at * 4 + 2] = FAR;
        out[at * 4 + 3] = far === far ? min(FAR, far) : -1;
        continue;
      }
    }
    let h = high[at]!;
    let [up, down, sum, n] = [-Infinity, Infinity, 0, 0];
    for (let b = max(0, k - 1); b <= min(d - 1, k + 1); b++) for (let a = max(0, i - 1); a <= min(w - 1, i + 1); a++) {
      const v = high[b * w + a]!;
      if (v !== v) continue;
      up = max(up, v);
      down = min(down, v);
      sum += v;
      n++;
    }
    if (h !== h) {
      // Just inside of stone the ground beside it goes on.
      if (!n) {
        out[at * 4 + 3] = -FAR;
        out[at * 4 + 2] = FAR;
        continue;
      }
      h = up - down > 0.45 ? (r.edge[at]! < 0 ? down : up) : sum / n;
    }
    const e = abs(r.pit[at]!) < abs(r.edge[at]!) ? r.pit[at]! : r.edge[at]!;
    out[at * 4] = up - h > 0.45 ? up : h;
    out[at * 4 + 1] = h - down > 0.45 ? down : h;
    out[at * 4 + 2] = e;
    out[at * 4 + 3] = r.wall[at]!;
  }
  return out;
}
export function bedOf(p: Place): Float32Array {
  const work = bedding(p);
  for (;;) {
    const n = work.next();
    if (n.done) return n.value;
  }
}
