import { airOver, drawnAt, footOf, netting, pierces, rooted, STEMS } from '../art/vegetation';
import { drain } from '../rendering/slices';
import { dice } from '../audio/dice';
import { AROUND, beyondAt, beyondOf, covered } from './beyond';
import { landAt } from './biomes/registry';
import { hills, luck } from './chance';
import { cellAt, floorAt, openAt, pitAt, restack, wallAt } from './ground';
import { waysOf } from './meadow';
import { CELL, FLOOR, PIT, RISE, type BiomeId, type Place, type Spot } from './plan';
import { bedsOf, outOf, roomFor, wideOf } from './beds';
import { wholeAt } from './soil';

/**
 * Trees, bushes, ferns, fungi, ivy: which of them stands where. Pure sums, the same for everybody who digs the same place.
 *   sow      what one bumps into: it belongs to the rules, `p.plants` and a post for each
 *   planted  everything, for whoever draws it (stage/grove)
 * `sort` is the name of a model, see scripts/vatra/grove-list.js.
 */
export interface Plant extends Spot {
  sort: string;
  turn: number;
  size: number;
  /** Of its trunk. */
  r: number;
}
export interface Standing extends Spot {
  sort: string;
  turn: number;
  size: number;
  /** How far it leans, metres for each metre. */
  lx: number;
  lz: number;
  own: number;
  /** How dry it is, and how much light it gives. */
  dry: number;
  glow: number;
  /** 1 where nobody can walk. */
  out: 0 | 1;
  zone: 0 | 1;
  /** Hangs in a crown, high over the ground. */
  hung: 0 | 1;
  /** It belongs to brush that burns or is a pod that bursts: their numbers in the plan. */
  brush?: number;
  pod?: number;
  /** The rules know of it: it is there on every device. */
  firm?: true;
}
type Pick = readonly [sort: string, much: number, small: number, big: number];
interface Flora {
  /** What stands for the trunks and mushrooms the rules have put there. */
  trunk?: readonly Pick[];
  /** Trees of our own in rooms, and how many for 100 square metres. */
  trees?: readonly Pick[];
  many?: number;
  /** On the edge of a terrace, with roots that go over it. */
  ledge?: readonly Pick[];
  /** Where nobody walks: trees and what grows under them, for 100 square metres. */
  outside?: readonly Pick[];
  /** How much of the wood is left at the far end of the land outside, 0..1. Without it the wood ends there. */
  deep?: number;
  wood?: number;
  bushes?: readonly Pick[];
  brush?: number;
  /** In groups along walls, trunks and steps. */
  under?: readonly Pick[];
  thick?: number;
  /** Small ones, anywhere but on the way. */
  small?: readonly Pick[];
  few?: number;
  /** At the foot of every stem: what likes its shade, and how many of them. */
  foot?: readonly Pick[];
  around?: number;
  /** In flower, in small groups away from the way, and how close they stand in one. */
  bloom?: readonly Pick[];
  blooms?: number;
  /** What has fallen, out where nobody walks. */
  fallen?: readonly Pick[];
  /** Up a wall, down from an edge, and how many of all walls have it. */
  climb?: readonly Pick[];
  fall?: readonly Pick[];
  ivy?: number;
  /** What hangs in the crowns of the trees, and how many in each. */
  hang?: readonly Pick[];
  strands?: number;
  /** On water and beside it. */
  float?: readonly Pick[];
  bank?: readonly Pick[];
  dry?: number;
  glow?: number;
}

const { max, min, abs, hypot, floor, cos, sin, sqrt, atan2, PI } = Math;

export const FLORA: Readonly<Record<BiomeId, Flora>> = {
  jungle: {
    bloom: [['ginger', 1, 0.7, 1.05], ['flamingo', 2, 1, 1.6]], blooms: 5, fallen: [['mosslog', 3, 1.4, 2.6], ['stump', 1, 0.8, 1.3]],
    foot: [['haircap', 3, 0.9, 1.7], ['sword', 2, 0.4, 0.7], ['lady', 2, 0.55, 0.85], ['nest', 0.6, 0.55, 0.8]], around: 5,
    trunk: [['fig', 4, 0.72, 0.95], ['kapok', 2.6, 0.7, 0.9]],
    ledge: [['figledge', 1, 0.62, 0.8]],
    outside: [['fig', 3, 0.7, 1], ['kapok', 3, 0.75, 1.05], ['banyan', 1.4, 0.9, 1.25], ['treefern', 3, 0.7, 1.1], ['palm', 1.6, 0.8, 1.1]], wood: 4.2,
    bushes: [['banana', 3, 0.8, 1.35], ['elephant', 3, 0.8, 1.4], ['monstera', 2.4, 0.9, 1.6], ['heliconia', 1.6, 0.8, 1.3], ['ostrich', 3, 0.9, 1.5], ['lady', 2, 1, 1.6]], brush: 11,
    under: [['ostrich', 3.2, 0.65, 1.1], ['lady', 3, 0.7, 1.25], ['sword', 3, 0.7, 1.25], ['monstera', 1.6, 0.55, 0.95], ['elephant', 1.1, 0.5, 0.8], ['nest', 1.3, 0.7, 1.1], ['treefern', 0.35, 0.42, 0.6], ['banana', 0.35, 0.6, 0.85], ['heliconia', 0.5, 0.5, 0.75], ['bromeliad', 0.5, 0.6, 0.9]], thick: 24,
    small: [['haircap', 2, 0.8, 1.5], ['sword', 2, 0.35, 0.55], ['twigs', 2, 1.2, 2.2]], few: 3,
    climb: [['pothos', 1, 0.9, 1.2]], fall: [['pothos', 2, 0.6, 0.85], ['ivyfall', 1, 0.6, 0.8]], ivy: 0.8, hang: [['pothos', 2, 1.5, 2.6], ['beard', 1.4, 1, 1.9], ['ivyfall', 1, 1.4, 2.2]], strands: 5,
    float: [['lily', 1, 0.8, 1.6]], bank: [['sword', 1.4, 0.7, 1.2], ['elephant', 0.6, 0.45, 0.6], ['ostrich', 2, 0.6, 1]], dry: 0.12,
  },
  pinewood: {
    bloom: [['fireweed', 1.4, 0.75, 1.1], ['anemone', 2, 1.1, 1.7]], blooms: 7, fallen: [['mosslog', 3, 1.4, 2.8], ['stump', 2, 0.8, 1.3]],
    foot: [['haircap', 4, 0.9, 1.8], ['bilberry', 1.6, 0.6, 1], ['lady', 1, 0.5, 0.75], ['agaric', 1, 0.8, 1.4], ['cushion', 1, 0.5, 0.9]], around: 6,
    trunk: [['pine', 4, 0.75, 0.95], ['pinetier', 2.6, 0.75, 0.95], ['pinedead', 1, 0.75, 1]],
    ledge: [['pineroots', 1, 0.75, 0.95]],
    outside: [['pine', 4, 0.75, 1.05], ['pinetier', 3.4, 0.7, 1.05], ['spruce', 4, 0.55, 0.9], ['pinedead', 1, 0.8, 1.1], ['sapling', 3, 0.7, 1.8]], wood: 4.3, deep: 0.8,
    bushes: [['sapling', 2, 0.35, 1], ['bracken', 4, 0.8, 1.35], ['bilberry', 3, 1, 1.8]], brush: 8,
    under: [['bracken', 4, 0.65, 1.1], ['bilberry', 3, 0.8, 1.5], ['sword', 1.4, 0.6, 0.95], ['sapling', 0.7, 0.25, 0.6], ['lady', 1, 0.6, 1]], thick: 13,
    small: [['cushion', 1, 0.5, 0.9], ['twigs', 3, 1.2, 2.4], ['haircap', 2, 0.8, 1.6], ['agaric', 0.8, 0.7, 1.2]], few: 3, dry: 0.3,
    fall: [['ivyfall', 1, 0.5, 0.7]], ivy: 0.12, float: [['lily', 1, 0.7, 1.2]], bank: [['reed', 2, 0.6, 0.9], ['bracken', 1, 0.6, 0.9]],
  },
  ashwood: {
    bloom: [['sowbread', 2, 1.3, 2], ['bluebell', 1, 0.9, 1.3]], blooms: 7, fallen: [['mosslog', 2, 1.4, 2.6], ['stump', 2, 0.8, 1.3]],
    foot: [['haircap', 2, 0.8, 1.5], ['bracken', 2, 0.4, 0.65], ['chanterelle', 1.4, 0.9, 1.7], ['bilberry', 1, 0.6, 0.9], ['twigs', 1, 1.2, 2]], around: 5,
    trunk: [['maple', 4, 0.95, 1.25], ['oak', 3, 0.9, 1.15], ['bare', 2.4, 0.9, 1.2]],
    ledge: [['oakroots', 1, 0.8, 1]],
    outside: [['maple', 5, 0.95, 1.4], ['oak', 4, 0.95, 1.3], ['bare', 3, 0.9, 1.3]], wood: 4.6,
    bushes: [['bracken', 4, 0.8, 1.3], ['bilberry', 2, 1, 1.8], ['thorn', 1.5, 0.8, 1.3]], brush: 6,
    under: [['bracken', 4, 0.6, 1.05], ['thorn', 1.4, 0.55, 0.95], ['bilberry', 1.6, 0.8, 1.4]], thick: 9,
    small: [['twigs', 4, 1.3, 2.6], ['cushion', 1, 0.5, 0.9], ['chanterelle', 0.8, 0.9, 1.6]], few: 3, dry: 0.6,
    fall: [['ivyfall', 1, 0.5, 0.7]], ivy: 0.1, float: [['lily', 1, 0.7, 1.2]], bank: [['reed', 1, 0.6, 0.9]],
  },
  fungal: {
    foot: [['deceiver', 3, 1.6, 3.4], ['liverwort', 2, 0.8, 1.6], ['chanterelle', 2, 1.6, 3], ['haircap', 2, 0.8, 1.5]], around: 6,
    trunk: [['giant', 3, 0.85, 1.2], ['parasol', 3, 0.85, 1.25], ['funnel', 1.6, 0.95, 1.35], ['spire', 1, 0.9, 1.3]],
    outside: [['giant', 3, 0.4, 0.9], ['parasol', 3, 0.4, 0.9], ['funnel', 2, 0.4, 0.9]], wood: 2.5,
    bushes: [['coral', 1, 9, 16]], brush: 2,
    under: [['deceiver', 4, 2.4, 6.5], ['agaric', 2.4, 2, 5], ['chanterelle', 3, 2.2, 6], ['coral', 3.4, 3, 9], ['inkcap', 1.6, 2, 4.4], ['elfcup', 2.2, 3, 8], ['liverwort', 2.4, 1, 2.2], ['lady', 1, 0.5, 0.9]], thick: 8,
    small: [['deceiver', 3, 1.4, 2.4], ['elfcup', 2, 2, 3.4]], few: 4, glow: 1,
    float: [['lily', 1, 0.8, 1.3]], bank: [['liverwort', 1, 1, 2]],
  },
  citadel: {
    bloom: [['lavender', 1, 0.9, 1.4]], blooms: 9,
    foot: [['sage', 3, 0.4, 0.7], ['aloe', 0.7, 0.6, 0.9], ['cushion', 1, 0.5, 0.8]], around: 4,
    trees: [['olive', 3, 0.72, 1], ['cypress', 2.4, 0.5, 0.7]], many: 0.42,
    under: [['sage', 3, 0.6, 1.05], ['aloe', 1, 0.7, 1.1], ['agave', 0.8, 0.45, 0.7]], thick: 2.4,
    small: [['sage', 1, 0.4, 0.6], ['twigs', 1, 1, 1.8]], few: 0.8, dry: 0.45,
    climb: [['ivy', 3, 0.85, 1.2], ['creeper', 1.6, 0.85, 1.2]], fall: [['ivyfall', 1, 0.6, 0.85]], ivy: 0.38,
  },
  canals: {
    bloom: [['kingcup', 1, 0.9, 1.4]], blooms: 8,
    foot: [['haircap', 2, 0.8, 1.4], ['lady', 2, 0.45, 0.7], ['sword', 1.4, 0.4, 0.65], ['cushion', 1, 0.5, 0.9]], around: 5,
    trees: [['willow', 1, 0.55, 0.75]], many: 0.24,
    under: [['sword', 3, 0.6, 1], ['lady', 2, 0.6, 1], ['nest', 0.6, 0.7, 1]], thick: 2.2,
    small: [['cushion', 2, 0.5, 0.9]], few: 1.6, dry: 0.2,
    climb: [['ivy', 3, 0.85, 1.2], ['creeper', 1, 0.85, 1.15]], fall: [['ivyfall', 1, 0.6, 0.85]], ivy: 0.42,
    float: [['lily', 1, 0.8, 1.7]], bank: [['cattail', 2, 0.65, 0.95], ['reed', 2, 0.6, 0.9], ['iris', 1.6, 0.8, 1.15]],
  },
  astral: {
    bloom: [['bluebell', 1, 1, 1.6]], blooms: 7,
    under: [['liverwort', 2, 0.9, 2], ['coral', 3, 4, 9], ['inkcap', 1, 2, 3.4], ['holly', 1.4, 0.7, 1.2]], thick: 2,
    small: [['coral', 1, 1.8, 3]], few: 0.8, glow: 0.7,
    fall: [['ivyfall', 1, 0.55, 0.8]], ivy: 0.14,
  },
  coast: {
    bloom: [['statice', 1, 0.9, 1.5]], blooms: 9,
    foot: [['heather', 4, 0.6, 1.1], ['reindeer', 2, 1.2, 2.4], ['cushion', 1, 0.5, 0.9]], around: 6,
    trees: [['crooked', 2, 0.6, 0.85], ['crooked2', 1, 0.6, 0.85]], many: 0.16,
    outside: [['crooked', 3, 0.75, 1.15], ['crooked2', 2, 0.75, 1.1]], wood: 0.42,
    bushes: [['heather', 3, 1.2, 2.2], ['holly', 1, 1, 1.5], ['thorn', 1, 0.6, 1]], brush: 4,
    under: [['heather', 4, 0.8, 1.6], ['holly', 2, 0.7, 1.2], ['thorn', 0.7, 0.5, 0.8]], thick: 2.8,
    small: [['heather', 2, 0.5, 0.9], ['reindeer', 2, 1, 2.2]], few: 1.6, dry: 0.4, bank: [['reed', 1, 0.5, 0.8]],
  },
  dunes: {
    bloom: [['sunny', 1, 0.8, 1.3]], blooms: 4,
    foot: [['thorn', 2, 0.3, 0.5], ['sage', 2, 0.4, 0.65], ['twigs', 1, 1.2, 2]], around: 4,
    trees: [['acacia', 1, 0.6, 0.85]], many: 0.12,
    outside: [['acacia', 1, 0.7, 1]], wood: 0.16,
    bushes: [['thorn', 3, 0.7, 1.2], ['agave', 1, 0.7, 1.1]], brush: 1.6,
    under: [['thorn', 4, 0.45, 0.95], ['agave', 1.6, 0.5, 0.95], ['aloe', 1.4, 0.7, 1.15], ['sage', 1.6, 0.5, 0.9], ['barrel', 0.8, 0.6, 1.1]], thick: 1.8,
    small: [['thorn', 2, 0.3, 0.45], ['twigs', 2, 1.2, 2.2]], few: 0.9, dry: 0.75, bank: [['palm', 1, 0.5, 0.72], ['reed', 2, 0.5, 0.8], ['agave', 1, 0.6, 0.9]],
  },
  glacier: {
    bloom: [['cotton', 2, 0.9, 1.4], ['edelweiss', 1, 1.2, 1.9]], blooms: 5,
    foot: [['reindeer', 3, 1.2, 2.6], ['birch', 1.6, 0.8, 1.3]], around: 5,
    trees: [['bristle', 1, 0.55, 0.8]], many: 0.1,
    outside: [['bristle', 2, 0.7, 1.05], ['pinedead', 1, 0.5, 0.75]], wood: 0.35,
    bushes: [['birch', 2, 1, 2]], brush: 2,
    under: [['birch', 3, 0.8, 1.7], ['reindeer', 3, 1.4, 3]], thick: 1.8,
    small: [['reindeer', 1, 1, 2]], few: 1.2, dry: 0.5,
  },
  crypts: { bloom: [['snowdrop', 1, 1.2, 1.9]], blooms: 6, under: [['deceiver', 2, 1.3, 2.6], ['sword', 1.6, 0.5, 0.8], ['rootfan', 1, 0.6, 1]], thick: 0.7, small: [['cushion', 1, 0.5, 0.8]], few: 0.5, fall: [['ivyfall', 1, 0.5, 0.7]], ivy: 0.1, dry: 0.4 },
  catacombs: { under: [['deceiver', 3, 1.3, 2.8], ['rootfan', 1.4, 0.6, 1], ['elfcup', 1, 1.6, 3]], thick: 0.7, dry: 0.5 },
  nave: { under: [['sword', 1, 0.5, 0.8]], thick: 0.16, climb: [['ivy', 1, 0.8, 1]], ivy: 0.05, dry: 0.4 },
  foundry: { under: [['sword', 1, 0.4, 0.6]], thick: 0.08, dry: 0.7 },
};
/** The water stands so much higher than the ground under it; in canals so much lower than the banks (stage/build.ts). */
const [ANKLE, SUNK] = [0.13, 0.42];
/** Nobody has to walk around anything that is nearer to the middle of a way than this. */
export const CLEAR = 2.2;

const ofLand = (p: Place, zone: 0 | 1): BiomeId => (zone && p.from ? p.from : p.biome);
/** One of a list, as chance and its weights will. */
function chosen(list: readonly Pick[], x: number): Pick {
  let all = 0;
  for (const q of list) all += q[1];
  let at = x * all;
  for (const q of list) if ((at -= q[1]) <= 0) return q;
  return list[list.length - 1]!;
}
const sized = (q: Pick, x: number): number => q[2] + (q[3] - q[2]) * x;
/** Metres to the middle line of the nearest way. */
function offWay(list: ReturnType<typeof waysOf>, x: number, z: number): number {
  let best = 99;
  for (const { ax, az, bx, bz } of list) {
    const [ux, uz] = [bx - ax, bz - az];
    const t = min(1, max(0, ((x - ax) * ux + (z - az) * uz) / max(0.01, ux * ux + uz * uz)));
    best = min(best, hypot(x - ax - ux * t, z - az - uz * t));
  }
  return best;
}
/** Whether something else needs that spot. */
function taken(p: Place, x: number, z: number, r: number): boolean {
  const near = (list: readonly { x: number; z: number; r?: number }[], by: number): boolean => list.some((q) => hypot(q.x - x, q.z - z) < r + by + (q.r ?? 0));
  if (near(p.pads, 1.6) || p.pads.some((q) => hypot(q.to.x - x, q.to.z - z) < r + 2)) return true;
  // Whoever is thrown by a pad must not hit a tree on the way.
  if (offWay(p.pads.map((q) => ({ ax: q.x, az: q.z, bx: q.to.x, bz: q.to.z })), x, z) < r + 1) return true;
  if (near(p.steams, 1) || near(p.spikes, 1.4) || near(p.gears, 0.6) || near(p.pods, 0.9) || near(p.fixtures, 1.5) || near(p.low, 0) || near(p.barrels, 0.8) || near(p.urns, 0.55)) return true;
  if ([p.start, p.boss, p.shrine, p.keeper, p.device].some((q) => q && hypot(q.x - x, q.z - z) < r + 2.6)) return true;
  if (p.lamps.some((q) => hypot(q.x - x, q.z - z) < r + 1.1)) return true;
  // Where one climbs, and where a chain sets somebody down.
  if (p.cues.some((q) => q.kind !== 'light' && hypot(q.x - x, q.z - z) < r + 1.7) || p.lifts.some((q) => hypot(q.x - x, q.z - z) < r + 1.4 || hypot(q.to.x - x, q.to.z - z) < r + 1.4)) return true;
  if ((p.ends ?? []).some((q) => x > q.i * CELL - 2 && x < (q.i + q.w) * CELL + 2 && z > q.k * CELL - 2 && z < (q.k + q.d) * CELL + 2)) return true;
  return [...p.gates, ...p.pass].some((g) => hypot((g.i + 0.5) * CELL - x, (g.k + 0.5) * CELL - z) < r + 3.4);
}
export { STEMS };
export const UNDER = 0.9;
/** Metres from the foot of the climbing strands to the rim they go over (stage/grove/roots.ts makes them as high). */
export const VINE = 3.8;
const TUFT = 0.05;
/** Those that lie: every part of them lies on the ground, however high it is itself. */
export const LYING: ReadonlySet<string> = new Set(['mosslog', 'twigs', 'cushion', 'haircap', 'reindeer']);
/** How far from its middle something touches the ground. */
export const reachOf = (sort: string, size: number): number => (STEMS[sort]?.[1] ?? min(1.3, max(0.25, WIDE[sort] ?? 0.5))) * size;
/** Where it stands: the foot of its model, below the lowest ground it touches. NaN where there is none. `step`: see art/vegetation.ts. */
export function seat(p: Place, sort: string, x: number, z: number, size: number, step = 1): number {
  const r = stemOf(sort, size);
  return STEMS[sort] ? rooted(p, x, z, r, UNDER * size, step)?.y ?? NaN : footOf(p, x, z, r, step).low - TUFT;
}
/** The radius of what goes into the ground. */
export const stemOf = (sort: string, size: number): number => (STEMS[sort] ? STEMS[sort][0] * size : min(0.22, 0.2 * (WIDE[sort] ?? 0.5) * size));

/** Trees with roots like planks, and how far those reach, metres. Where the ground falls away under them a palm stands instead. */
export const PLANKS: Readonly<Record<string, number>> = { fig: 4.3, kapok: 4 };
const AT_A_RIM: Pick = ['palm', 1, 0.75, 1];
/** Whether the ground carries roots that reach `far`: nowhere lower by more than `least` than the foot at `y`. */
export function carries(p: Place, x: number, y: number, z: number, far: number, least = 0.55): boolean {
  for (const part of [0.4, 0.7, 1]) for (let n = 0; n < 12; n++) {
    const [u, v] = [x + cos(n * 0.5236) * far * part, z + sin(n * 0.5236) * far * part];
    const inside = floorAt(p, u, v);
    const h = !Number.isFinite(inside) ? beyondAt(p, u, v) : pitAt(p, u, v) < 0 ? -99 : inside;
    if (h < y - least) return false;
  }
  return true;
}

/** The edge of a terrace, of a pit, or of the land outside over the ground: where it is, the way out over it, and both heights. */
interface Edge extends Spot {
  turn: number;
  low: number;
  zone: 0 | 1;
  room: number;
  of: 'step' | 'pit' | 'bank';
}
const edged = new WeakMap<Int8Array, Edge[]>();
/** One in two metres of all edges that are free of stairs. */
export const edgesOf = (p: Place): Edge[] => edged.get(p.level) ?? drain(edging(p));
function* edging(p: Place): Generator<void, Edge[]> {
  const before = edged.get(p.level);
  if (before) return before;
  const out: Edge[] = [];
  /** From a point on the higher side outwards: where the ground falls. */
  const falls = (x: number, z: number, dx: number, dz: number, high: (x: number, z: number) => number, low: (x: number, z: number) => number, least: number): { x: number; z: number; hi: number; lo: number } | null => {
    for (let t = 0; t < 3; t += 0.1) {
      const [a, b] = [high(x + dx * t, z + dz * t), low(x + dx * (t + 0.25), z + dz * (t + 0.25))];
      if (!Number.isFinite(a)) return null;
      if (a - b > least) return { x: x + dx * (t + 0.12), z: z + dz * (t + 0.12), hi: high(x + dx * max(0, t - 0.25), z + dz * max(0, t - 0.25)), lo: low(x + dx * (t + 0.6), z + dz * (t + 0.6)) };
    }
    return null;
  };
  const inside = (x: number, z: number): number => floorAt(p, x, z);
  // Over a pit there is no ground: one looks down.
  const under = (x: number, z: number): number => (pitAt(p, x, z) < 0 ? -99 : floorAt(p, x, z));
  const beyond = (x: number, z: number): number => (wallAt(p, x, z) < 0 ? beyondAt(p, x, z) : -99);
  const over = (x: number, z: number): number => (wallAt(p, x, z) > 0 ? floorAt(p, x, z) : 99);
  for (let k = 1; k < p.d - 1; k++) for (let i = 1; i < p.w - 1; i++) {
    if (i === 1 && k % 2) yield;
    const c = k * p.w + i;
    if (p.kind[c] !== FLOOR) continue;
    const zone = p.from && p.zone[c] ? 1 : 0;
    for (const [n, [dx, dz]] of ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const).entries()) {
      const o = c + dx + dz * p.w;
      const kind = p.kind[o]!;
      const of = kind === PIT ? 'pit' : kind === FLOOR && p.level[o]! < p.level[c]! ? 'step' : !kind && !covered(p, c) ? 'bank' : null;
      if (!of) continue;
      for (const side of [-1, 1]) {
        const off = side * (0.7 + 0.6 * luck(c, n, 41 + side));
        const at = (more: number): ReturnType<typeof falls> => {
          const [x, z] = [(i + 0.5) * CELL + dx * 0.6 - dz * (off + more), (k + 0.5) * CELL + dz * 0.6 + dx * (off + more)];
          // Seen from outside the land falls towards the room.
          return of === 'bank' ? falls(x + dx * 3, z + dz * 3, -dx, -dz, beyond, over, 0.5) : falls(x, z, dx, dz, inside, under, 0.8);
        };
        const [q, a, b] = [at(0), at(-0.35), at(0.35)];
        if (!q || !a || !b || !Number.isFinite(q.hi) || q.hi === 99) continue;
        const s = of === 'bank' ? -1 : 1;
        // Square to the line between its two neighbours.
        let [nx, nz] = [b.z - a.z, a.x - b.x];
        if (nx * dx * s + nz * dz * s < 0) [nx, nz] = [-nx, -nz];
        if (hypot(b.x - a.x, b.z - a.z) > 1.3) continue;
        out.push({ x: q.x, y: q.hi, z: q.z, turn: atan2(nx, nz), low: q.lo, zone, room: p.room[c]!, of });
      }
    }
  }
  edged.set(p.level, out);
  return out;
}

/** How far from the stem the roots that go over an edge are thick (scripts/vatra/grove-list.js grew them). Farther out the shader leaves out those that lie on nothing. */
export const OVER_EDGE = 3.4;
/** Whether an edge goes straight on for that far on both sides, with level ground behind it and under it. */
function straight(p: Place, b: Edge): boolean {
  const [nx, nz] = [sin(b.turn), cos(b.turn)];
  for (let r = 1; r <= OVER_EDGE + 0.01; r += 0.6) for (let n = 0; n < 32; n++) {
    // How far along the edge, and how far out over it.
    const [u, v] = [cos((n * PI) / 16) * r, sin((n * PI) / 16) * r];
    if (abs(v) < 0.45) continue;
    const high = (o: number): number => {
      const [x, z] = [b.x + nz * u + nx * o, b.z - nx * u + nz * o];
      return wallAt(p, x, z) < 0 ? 99 : pitAt(p, x, z) < 0 ? -99 : floorAt(p, x, z);
    };
    if (high(v) < (v < 0 ? b.y : b.low) - 0.4 || (v > 0 && high(0.75) > b.low + 0.6)) return false;
  }
  return true;
}
/**
 * Whether a tree can grow there: on level ground, never on stairs, a bridge, a ledge or a roof. In a town and in a hall everything is paved, so it needs a bed of
 * its own there, with all of the stones around it on the same ground, and room for one more slab between them and a wall.
 */
export function hasRoom(p: Place, x: number, z: number, sort: string, size: number): boolean {
  const c = cellAt(p, x, z);
  if (c < 0 || p.kind[c] !== FLOOR || p.loft[c] || airOver(p, x, z) < (HIGH[sort] ?? 9) * size + 0.5 || pierces(p, sort, x, floorAt(p, x, z), z, size)) return false;
  const nature = ['woods', 'wilds'].includes(landAt(p, c % p.w, floor(c / p.w)).kin);
  const wide = nature ? 1.1 : wideOf({ x, z, r: roomFor(sort, size), kerb: 'square' }) * 0.8 + 0.35;
  for (let n = 0; n < 16; n++) for (const part of [0.5, 1]) {
    const [u, v] = [x + cos(n * 0.3927) * wide * part, z + sin(n * 0.3927) * wide * part];
    const o = cellAt(p, u, v);
    if (o < 0 || p.kind[o] !== FLOOR || p.level[o] !== p.level[c] || p.loft[o] || wallAt(p, u, v) < 0.1) return false;
  }
  return nature || (!taken(p, x, z, wide * 0.8) && !p.decor.some((q) => hypot(q.x - x, q.z - z) < wide + 0.5) && bedsOf(p).every((b) => outOf(b, x, z) > b.r + wide + 0.6));
}

/** Trees that stand in the way. Call it when the ground is as it stays, and everything that needs room has its place. */
export function sow(p: Place): Plant[] {
  if (p.plants) return p.plants;
  const out: Plant[] = (p.plants = []);
  const rnd = dice((p.seed ^ 0x6d2b79f5) >>> 0);
  const ways = waysOf(p);
  const stand = (pick: Pick, x: number, z: number, turn: number, r: number, own: boolean): boolean => {
    const size = sized(pick, rnd());
    if (own && !hasRoom(p, x, z, pick[0], size)) return false;
    const y = floorAt(p, x, z);
    if (!Number.isFinite(y) || !openAt(p, x, y + r + 0.6, z, r + 0.15) || offWay(ways, x, z) < CLEAR + r || taken(p, x, z, r)) return false;
    // Whoever is big has to get around it.
    if (p.posts.some((q) => hypot(q.x - x, q.z - z) < q.r + r + (own ? 2.4 : 1.6)) || p.packs.some((q) => hypot(q.x - x, q.z - z) < r + 2)) return false;
    out.push({ sort: pick[0], x, y: seat(p, pick[0], x, z, size), z, turn, size, r });
    p.posts.push({ x, z, r, y: y + 30 });
    return true;
  };
  for (const room of p.rooms) {
    if (room.kind === 'entry') continue;
    const [cx, cz] = [(room.x + room.w / 2) * CELL, (room.z + room.d / 2) * CELL];
    const c = cellAt(p, cx, cz);
    const zone = p.from && c >= 0 && p.zone[c] ? 1 : 0;
    const flora = FLORA[ofLand(p, zone)];
    const area = room.w * room.d * CELL * CELL;
    if (flora.ledge) {
      let left = 1 + floor(rnd() * 2);
      for (const b of edgesOf(p)) {
        if (left <= 0) break;
        // Its roots were grown over one step: a higher edge or a slope would leave them in the air.
        if (b.of !== 'step' || b.room !== room.id || abs(b.y - b.low - RISE) > 0.2 || !straight(p, b) || rnd() > 0.7) continue;
        const [nx, nz] = [sin(b.turn), cos(b.turn)];
        const on = cellAt(p, b.x - nx * 0.6, b.z - nz * 0.6);
        if (on < 0 || p.loft[on]) continue;
        if (!stand(chosen(flora.ledge, rnd()), b.x - nx * 0.36, b.z - nz * 0.36, b.turn, 0.5, false)) continue;
        const mine = out[out.length - 1]!;
        mine.y = b.y - 0.03;
        mine.size = (b.y - b.low) / RISE;
        left--;
      }
    }
    if (flora.trees && flora.many) {
      let left = floor((area / 100) * flora.many + rnd());
      for (let go = 0; go < 60 && left > 0; go++) {
        const [x, z] = [(room.x + 0.6 + rnd() * (room.w - 1.2)) * CELL, (room.z + 0.6 + rnd() * (room.d - 1.2)) * CELL];
        const wall = wallAt(p, x, z);
        // Along the walls and in the corners, out of the middle.
        if (wall < 1.3 || wall > 4 || pitAt(p, x, z) < 1.6) continue;
        if (stand(chosen(flora.trees, rnd()), x, z, rnd() * PI * 2, 0.42, true)) left--;
      }
    }
  }
  if (out.length) restack(p);
  return out;
}

const made = new WeakMap<Int8Array, Standing[]>();
/** Everything that grows here and is more than grass. */
export function planted(p: Place): Standing[] {
  let list = made.get(p.level);
  if (!list) {
    const work = planting(p);
    for (;;) {
      const n = work.next();
      if (n.done) {
        list = n.value;
        break;
      }
    }
  }
  return list;
}
/** What a device shows of them: weak ones less of all that nobody runs into. A wood outside of the walls stays a wood. */
export const thinned = (list: readonly Standing[], much: number): Standing[] =>
  much >= 1 ? [...list] : list.filter((q) => q.firm || luck(floor(q.x * 9), floor(q.z * 9), 401) < (q.out ? 0.45 + 0.55 * much : 0.15 + 0.85 * much));
/** The names of all models a place needs. */
export const sortsOf = (list: readonly Standing[]): string[] => [...new Set(list.map((q) => q.sort))].sort();

export function* planting(p: Place): Generator<void, Standing[]> {
  const before = made.get(p.level);
  if (before) return before;
  const out: Standing[] = [];
  // While somebody plays, this works for the next land: no piece of it may be long enough to be felt.
  yield* netting(p);
  yield* edging(p);
  const ways = waysOf(p);
  yield;
  const zoneAt = (c: number): 0 | 1 => (p.from && p.zone[c] ? 1 : 0);
  /** Those that keep their leaves all year do not turn brown where it is dry. */
  const GREEN = new Set(['cypress', 'olive', 'pine', 'pinetier', 'spruce', 'sapling', 'crooked', 'crooked2', 'bristle', 'pineroots', 'palm', 'willow']);
  const BLOOMS = new Set(Object.values(FLORA).flatMap((q) => (q.bloom ?? []).map((o) => o[0])));
  /** Without a height it is set into the ground. */
  const put = (sort: string, x: number, height: number | null, z: number, turn: number, size: number, zone: 0 | 1, o: Partial<Standing> = {}): boolean => {
    const f = FLORA[ofLand(p, zone)];
    const y = height ?? seat(p, sort, x, z, size);
    // Out there the picture goes down behind the crest of a bank: nothing stands to its knees in what the sums take for the ground.
    if (y !== y || (o.out && beyondAt(p, x, z) - y > 1.4)) return false;
    // A wide cushion half over the edge of a step would lie down there, under the stone of this one.
    if (!o.out && height === null && !STEMS[sort] && floorAt(p, x, z) - y > 0.9) return false;
    out.push({ sort, x, y, z, turn, size, lx: 0, lz: 0, own: luck(floor(x * 13.7), floor(z * 11.3), 7), dry: (f.dry ?? 0) * (GREEN.has(sort) ? 0.25 : BLOOMS.has(sort) ? 0.15 : 1), glow: f.glow ?? 0, out: 0, zone, hung: 0, ...o });
    return true;
  };

  /* ---- what the rules know of */
  const trunks: { x: number; z: number; r: number }[] = [];
  /** Small ones around a stem, between its roots: nothing comes straight out of bare ground. */
  const court = (sort: string, x: number, z: number, size: number, zone: 0 | 1, o: Partial<Standing> = {}): void => {
    const { foot, around: many } = FLORA[ofLand(p, zone)];
    if (!foot || !many || !STEMS[sort] || (HIGH[sort] ?? 9) * size < 2) return;
    const [r, reach] = [stemOf(sort, size), reachOf(sort, size)];
    const seed = floor(x * 5) + floor(z * 5) * 977;
    // One or two kinds at each stem.
    const kinds = [chosen(foot, luck(seed, 1, 311)), chosen(foot, luck(seed, 2, 311))];
    for (let n = 0; n < many; n++) {
      const [a, far] = [n * 2.4 + luck(seed, 3, 311) * 6.28 + (luck(seed, n, 312) - 0.5), r + 0.12 + (reach - r) * 0.62 * luck(seed, n, 313)];
      const [u, v] = [x + cos(a) * far, z + sin(a) * far];
      const pick = kinds[luck(seed, n, 314) < 0.64 ? 0 : 1]!;
      const c = cellAt(p, u, v);
      if (o.out ? c >= 0 && p.kind[c] : c < 0 || p.kind[c] === PIT || wallAt(p, u, v) < 0.15 || pitAt(p, u, v) < 0.3) continue;
      if (!o.out && (offWay(ways, u, v) < 0.9 || taken(p, u, v, 0.1))) continue;
      const low = footOf(p, u, v, 0.35);
      if (low.held < 0.99 || low.high - low.low > 0.7) continue;
      put(pick[0], u, null, v, a * 3, sized(pick, luck(seed, n, 315)), zone, { lx: LYING.has(pick[0]) ? 0 : cos(a) * 0.12, lz: LYING.has(pick[0]) ? 0 : sin(a) * 0.12, ...o });
    }
  };
  for (const q of p.decor) {
    if (q.kind !== 'trunk' && q.kind !== 'shroom') continue;
    yield;
    const c = cellAt(p, q.x, q.z);
    const zone = c < 0 ? 0 : zoneAt(c);
    const { trunk } = FLORA[ofLand(p, zone)];
    if (!trunk) continue;
    const own = luck(floor(q.x * 3), floor(q.z * 3), 11);
    let pick = chosen(trunk, luck(floor(q.x * 3), floor(q.z * 3), 12));
    const foot = footOf(p, q.x, q.z, 0.9).low;
    if (PLANKS[pick[0]] && !carries(p, q.x, foot, q.z, PLANKS[pick[0]]! * sized(pick, own))) pick = AT_A_RIM;
    // Beside a terrace or a roof only one whose crown goes past it.
    if (pierces(p, pick[0], q.x, foot, q.z, sized(pick, own))) {
      const small = trunk.map((o): Pick => [o[0], o[1], o[2] * 0.85, o[2] * 0.85]);
      pick = [...trunk, ...(PLANKS[trunk[0]![0]] ? [AT_A_RIM] : []), ...small].find((o) => !PLANKS[o[0]] && !pierces(p, o[0], q.x, foot, q.z, sized(o, own))) ?? pick;
    }
    put(pick[0], q.x, null, q.z, q.turn, sized(pick, own), zone, { firm: true, lx: (own - 0.5) * 0.06, lz: (luck(floor(q.x * 3), floor(q.z * 3), 13) - 0.5) * 0.06 });
    court(pick[0], q.x, q.z, sized(pick, own), zone);
    trunks.push({ x: q.x, z: q.z, r: 1.1 });
    const { hang, strands } = FLORA[ofLand(p, zone)];
    if (!hang || !strands || q.kind !== 'trunk' || pick === AT_A_RIM) continue;
    const tall = (HIGH[pick[0]] ?? 11) * sized(pick, own);
    for (let n = 0; n < strands; n++) {
      const l = luck(floor(q.x * 3) + n * 7, floor(q.z * 3), 14);
      const [a, r] = [q.turn + n * 2.4, (0.13 + 0.17 * l) * tall];
      const h = chosen(hang, luck(floor(q.x * 3) + n * 7, floor(q.z * 3), 15));
      // Never so low that somebody runs into it.
      const [x, z, y] = [q.x + cos(a) * r, q.z + sin(a) * r, q.y + tall * (0.5 + 0.12 * luck(n, floor(q.x), 16))];
      const under = [floorAt(p, x, z), beyondAt(p, x, z)].find((v) => Number.isFinite(v)) ?? q.y;
      const size = min(sized(h, l), (y - max(q.y, under) - 2.3) / 1.8);
      if (size > 0.7) put(h[0], x, y, z, a, size, zone, { hung: 1 });
    }
  }
  for (const [n, q] of p.brush.entries()) {
    if (n % 4 === 0) yield;
    const c = cellAt(p, q.x, q.z);
    const zone = c < 0 ? 0 : zoneAt(c);
    const kinds: readonly Pick[] = ofLand(p, zone) === 'ashwood' || ofLand(p, zone) === 'pinewood' ? [['bracken', 3, 0.7, 1.05], ['thorn', 2, 0.6, 1], ['twigs', 1, 1.6, 2.4]] : [['thorn', 4, 0.6, 1.05], ['sage', 1, 0.6, 0.9], ['twigs', 1, 1.6, 2.4]];
    const many = max(4, Math.round(q.r * q.r * 1.15));
    for (let m = 0; m < many; m++) {
      const [r, a] = [sqrt((m + 0.5) / many) * max(0.3, q.r - 0.35), m * 2.4 + n];
      const [x, z] = [q.x + cos(a) * r, q.z + sin(a) * r];
      const y = floorAt(p, x, z);
      if (!Number.isFinite(y) || abs(y - q.y) > 0.8) continue;
      const pick = chosen(kinds, luck(m, n, 21));
      put(pick[0], x, null, z, a * 3, sized(pick, luck(m, n, 22)), zone, { dry: 0.95, brush: n, firm: true });
    }
  }
  for (const [n, q] of p.pods.entries()) {
    const c = cellAt(p, q.x, q.z);
    put('pod', q.x, null, q.z, n * 1.9, 1, c < 0 ? 0 : zoneAt(c), { glow: 0.25, pod: n, firm: true });
  }
  for (const q of p.decor) if (q.kind === 'glowcap') {
    const c = cellAt(p, q.x, q.z);
    put('inkcap', q.x, null, q.z, q.turn, 6.2 + luck(floor(q.x * 3), floor(q.z * 3), 17) * 1.6, c < 0 ? 0 : zoneAt(c), { glow: 2.6, firm: true });
  }
  for (const q of p.plants ?? []) {
    yield;
    const c = cellAt(p, q.x, q.z);
    put(q.sort, q.x, q.y, q.z, q.turn, q.size, c < 0 ? 0 : zoneAt(c), { firm: true });
    court(q.sort, q.x, q.z, q.size, c < 0 ? 0 : zoneAt(c));
    trunks.push({ x: q.x, z: q.z, r: 1 });
  }
  yield;

  /* ---- under them, along walls and steps: the same kind side by side, because it came from the same root */
  const STEP = 1.15;
  const feet = [...trunks, ...p.posts.map((q) => ({ x: q.x, z: q.z, r: q.r }))];
  const cells = new Map<number, typeof feet>();
  for (const q of feet) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const key = (floor(q.z / CELL) + b) * 4096 + floor(q.x / CELL) + a;
    const list = cells.get(key);
    if (list) list.push(q);
    else cells.set(key, [q]);
  }
  const wetAt = (x: number, z: number, y: number): boolean => p.water.some((w) => abs(w.y - y) < 0.7 && (w.r ? hypot(w.x - x, w.z - z) < w.r + 0.1 : abs(w.x - x) < w.w / 2 && abs(w.z - z) < w.d / 2));
  let work = 0;
  for (let k = 0; k * STEP < p.d * CELL; k++) for (let i = 0; i * STEP < p.w * CELL; i++) {
    const [x, z] = [(i + 0.12 + 0.76 * luck(i, k, 31)) * STEP, (k + 0.12 + 0.76 * luck(i, k, 32)) * STEP];
    const c = cellAt(p, x, z);
    if (c < 0 || !p.kind[c] || p.kind[c] === PIT) continue;
    if (++work % 90 === 0) yield;
    const zone = zoneAt(c);
    const flora = FLORA[ofLand(p, zone)];
    if (!flora.under && !flora.small) continue;
    const wall = wallAt(p, x, z);
    if (wall < 0.12) continue;
    // Flowers come in small groups, with nothing in between for a long way.
    const field = flora.bloom ? min(1, max(0, hills(x * 0.19, z * 0.19, 311) * 6 - 4.5)) : 0;
    const flower = field > 0 && luck(i, k, 37) < field * flora.blooms! * ((STEP * STEP) / 100) * 2.4;
    let foot = 9;
    for (const q of cells.get(floor(z / CELL) * 4096 + floor(x / CELL)) ?? []) foot = min(foot, hypot(q.x - x, q.z - z) - q.r);
    if (foot < 0.1) continue;
    const edge = 1 - min(1, max(0, min(wall, foot * 0.9) - 0.2) / 2.1);
    const group = hills(x * 0.16, z * 0.16, 301);
    const whole = wholeAt(p, x, z, c);
    const bare = 1 - max(0, whole - 0.35) * 1.1;
    const per = (STEP * STEP) / 100;
    const thick = (flora.thick ?? 0) * per * (0.12 + 3.4 * edge * edge) * max(0, group * 2.6 - 0.62) * max(bare, edge > 0.72 ? 0.4 : 0);
    const roll = luck(i, k, 33);
    const small = flower || roll > thick;
    if (!flower && small && roll - thick > (flora.few ?? 0) * per * max(0, 1.7 - group) * max(0.15, bare)) continue;
    const list = flower ? (bare > 0.7 ? flora.bloom : undefined) : small ? flora.small : flora.under;
    if (!list) continue;
    // Neighbours are of one kind: which one changes slowly from place to place.
    const kin = min(0.999, max(0, (hills(x * 0.09, z * 0.09, 302 + (small ? 9 : 0)) - 0.5) * 1.9 + 0.5 + (luck(i, k, 34) - 0.5) * 0.36));
    const pick = chosen(list, kin);
    let size = sized(pick, luck(i, k, 35)) * (small ? 1 : 0.72 + 0.34 * edge);
    const [r, high] = [WIDE[pick[0]] ?? 0.5, HIGH[pick[0]] ?? 0.6];
    const off = offWay(ways, x, z);
    // Nobody wades through ferns on the way, and nothing hides what lies there.
    if (off < CLEAR * 0.7 && (!small || flower)) continue;
    if (edge < 0.45 && !small) size *= min(1, 0.55 / (high * size));
    if (flower) size = sized(pick, luck(i, k, 35));
    if (wall < r * size * 0.5 && !small) size *= max(0.55, wall / (r * size * 0.5));
    if (pitAt(p, x, z) < 0.35 || taken(p, x, z, 0.1)) continue;
    const y = floorAt(p, x, z);
    if (!Number.isFinite(y) || wetAt(x, z, y)) continue;
    // Not across the edge of a step.
    if ([0, 1, 2, 3].some((n) => { const h = floorAt(p, x + cos(n * 1.571) * 0.3, z + sin(n * 1.571) * 0.3); return !Number.isFinite(h) || abs(h - y) > 0.4; })) continue;
    const [gx, gz] = [(floorAt(p, x + 0.3, z) - floorAt(p, x - 0.3, z)) / 0.6, (floorAt(p, x, z + 0.3) - floorAt(p, x, z - 0.3)) / 0.6];
    // It leans away from the wall, and out of a slope.
    const away = edge > 0.4 && Number.isFinite(wallAt(p, x + 0.3, z) + wallAt(p, x, z + 0.3)) ? 0.22 * edge : 0;
    const [wx, wz] = [wallAt(p, x + 0.3, z) - wallAt(p, x - 0.3, z), wallAt(p, x, z + 0.3) - wallAt(p, x, z - 0.3)];
    const l = hypot(wx, wz) || 1;
    put(pick[0], x, null, z, luck(i, k, 36) * PI * 2, size, zone, { lx: max(-0.4, min(0.4, (wx / l) * away - gx * 0.3)), lz: max(-0.4, min(0.4, (wz / l) * away - gz * 0.3)) });
  }
  yield;

  /* ---- up the walls and over the edges */
  for (const [n, b] of p.bays.entries()) {
    if (n % 40 === 39) yield;
    const flora = FLORA[ofLand(p, b.zone)];
    const roll = luck(n, floor(b.x * 7), 51);
    if (!flora.ivy || (p.ends ?? []).some((q) => b.x > q.i * CELL - 1 && b.x < (q.i + q.w) * CELL + 1 && b.z > q.k * CELL - 1 && b.z < (q.k + q.d) * CELL + 1)) continue;
    const [nx, nz] = [sin(b.turn), cos(b.turn)];
    // Where it is damp and nobody has cut it for long: in one part of a city more than in another.
    const often = flora.ivy * max(0, hills(b.x * 0.07, b.z * 0.07, 303) * 2.4 - 0.4);
    if (b.kind === 'wall' && flora.climb && roll < often && b.wide > 1.6) {
      const pick = chosen(flora.climb, luck(n, 3, 52));
      const size = min(sized(pick, luck(n, 3, 53)), max(0.5, b.wide / 3.6));
      const y = floorAt(p, b.x + nx * 0.35, b.z + nz * 0.35);
      if (!Number.isFinite(y)) continue;
      // One that hangs starts at the crest, one that climbs on the ground.
      const hangs = pick[0] === 'pothos' || pick[0] === 'ivyfall';
      const top = min(b.top || 99, y + 4.2);
      put(pick[0], b.x + nx * 0.02, hangs ? top - 0.05 : y - 0.05, b.z + nz * 0.02, b.turn, size, b.zone);
    }
  }
  // Where the rules want it to show that one can climb: strands from the ground to the rim, and green that falls over it.
  for (const [n, q] of p.cues.entries()) if (q.kind === 'vine') {
    yield;
    const [nx, nz] = [sin(q.turn), cos(q.turn)];
    const c = cellAt(p, q.x + nx * 0.6, q.z + nz * 0.6);
    const low = drawnAt(p, q.x + nx * 0.45, q.z + nz * 0.45);
    if (c < 0 || !(q.y - low > 1.2)) continue;
    const zone = zoneAt(c);
    // Higher than two steps: one above the other.
    const parts = max(1, Math.round((q.y - low) / VINE));
    const size = (q.y - low) / VINE / parts;
    // Hewn walls are even; rough stones stand out of a terrace in a wood.
    const out = landAt(p, c % p.w, floor(c / p.w)).kin === 'woods' ? 0.15 : 0.03;
    for (let m = 0; m < parts; m++) put('vine', q.x + nx * out, low + m * VINE * size, q.z + nz * out, q.turn, size, zone, { firm: true, dry: 0.1 });
    const green = FLORA[ofLand(p, zone)].fall ?? [['ivyfall', 1, 0.6, 0.8]];
    for (const side of [-0.85, 0.75]) put(chosen(green, luck(n, 5, 57))[0], q.x + nz * side + nx * out, q.y + 0.02, q.z - nx * side + nz * out, q.turn, 0.55 + 0.2 * luck(n, floor(side * 9), 58), zone, { firm: true, dry: 0.1 });
  }
  for (const [n, b] of edgesOf(p).entries()) {
    if (n % 40 === 39) yield;
    const flora = FLORA[ofLand(p, b.zone)];
    if (!flora.fall || !flora.ivy || (p.ends ?? []).some((q) => b.x > q.i * CELL - 1 && b.x < (q.i + q.w) * CELL + 1 && b.z > q.k * CELL - 1 && b.z < (q.k + q.d) * CELL + 1)) continue;
    const high = min(3.4, b.y - b.low);
    if (high < 0.7 || luck(n, floor(b.x * 7), 56) > flora.ivy * 1.6 * max(0, hills(b.x * 0.09, b.z * 0.09, 303) * 2.6 - 0.5)) continue;
    const pick = chosen(flora.fall, luck(n, 3, 54));
    const [nx, nz] = [sin(b.turn), cos(b.turn)];
    put(pick[0], b.x + nx * 0.02, b.y - 0.02, b.z + nz * 0.02, b.turn, min(sized(pick, luck(n, 3, 55)) * (b.of === 'pit' ? 1.5 : 1), high / 1.7), b.zone);
  }
  yield;

  /* ---- on the water and beside it */
  for (const [n, w] of p.water.entries()) {
    const c = cellAt(p, w.x, w.z);
    if (c < 0) continue;
    const zone = zoneAt(c);
    const { float, bank } = FLORA[ofLand(p, zone)];
    const [rx, rz] = w.r ? [w.r, w.r] : [w.w / 2, w.d / 2];
    const at = (a: number, s: number): [number, number] => (w.r ? [w.x + cos(a) * rx * s, w.z + sin(a) * rz * s] : [w.x + max(-1, min(1, cos(a) * 1.5)) * rx * s, w.z + max(-1, min(1, sin(a) * 1.5)) * rz * s]);
    const round = 2 * PI * sqrt((rx * rx + rz * rz) / 2);
    if (float) for (let m = 0; m < min(14, (rx * rz) / 5); m++) {
      const [x, z] = at(m * 2.4 + n, 0.45 + 0.42 * luck(n, m, 61));
      const y = floorAt(p, x, z);
      if (hills(x * 0.2, z * 0.2, 304) < 0.46 || abs(y - w.y) > 0.4 || wallAt(p, x, z) < 0.5 || offWay(ways, x, z) < 1.2) continue;
      const pick = chosen(float, luck(n, m, 62));
      put(pick[0], x, w.y + ANKLE + 0.03, z, m * 1.7, sized(pick, luck(n, m, 63)), zone, { dry: 0.1 });
    }
    yield;
    if (bank) for (let m = 0; m < min(26, round * 0.8); m++) {
      if (m % 6 === 5) yield;
      const [x, z] = at((m / min(26, round * 0.8)) * 6.283 + n, 0.98 + 0.16 * luck(n, m, 64));
      const y = floorAt(p, x, z);
      if (hills(x * 0.24, z * 0.24, 305) < 0.5 || abs(y - w.y) > 0.5 || wallAt(p, x, z) < 0.35 || pitAt(p, x, z) < 0.5 || offWay(ways, x, z) < CLEAR || taken(p, x, z, 0.2)) continue;
      const pick = chosen(bank, luck(n, m, 65));
      if (pick[0] === 'palm' && luck(n, m, 67) > 0.45) continue;
      put(pick[0], x, null, z, m * 2.1, sized(pick, luck(n, m, 66)), zone, { lx: pick[0] === 'palm' ? 0.12 * cos(m) : 0, lz: pick[0] === 'palm' ? 0.12 * sin(m) : 0 });
    }
  }
  // Deep canals: only in still corners.
  for (let k = 0; k < p.d; k++) for (let i = 0; i < p.w; i++) {
    const c = k * p.w + i;
    if (p.kind[c] !== PIT || landAt(p, i, k).pit !== 'deep') continue;
    const zone = zoneAt(c);
    const { float } = FLORA[ofLand(p, zone)];
    if (!float) continue;
    if (++work % 60 === 0) yield;
    for (let m = 0; m < 2; m++) {
      const [x, z] = [(i + 0.1 + 0.8 * luck(i, k, 71 + m)) * CELL, (k + 0.1 + 0.8 * luck(i, k, 73 + m)) * CELL];
      if (hills(x * 0.13, z * 0.13, 306) < 0.56 || wallAt(p, x, z) < 0.6 || pitAt(p, x, z) > -0.8) continue;
      const pick = chosen(float, luck(i, k, 75 + m));
      put(pick[0], x, p.level[c]! * RISE - SUNK + 0.03, z, luck(i, k, 77 + m) * 6.28, sized(pick, luck(i, k, 79 + m)), zone, { dry: 0.1 });
    }
  }
  yield;

  /* ---- the land outside */
  const b = beyondOf(p);
  const GRID = 2.6;
  const highAt = (x: number, z: number): number => {
    const e = min(b.d - 1, max(0, floor(z + AROUND + 0.5))) * b.w + min(b.w - 1, max(0, floor(x + AROUND + 0.5)));
    return b.high[e]!;
  };
  /** The ground there, NaN where it is too steep for `r` metres around or not there. */
  const lowAt = (x: number, z: number, r: number): number => {
    const foot = footOf(p, x, z, r);
    return foot.held > 0.99 && foot.high - foot.low <= 1.1 ? foot.low : NaN;
  };
  for (let k = 0; k * GRID < b.d - 2; k++) {
    for (let i = 0; i * GRID < b.w - 2; i++) {
      const [x, z] = [(i + 0.1 + 0.8 * luck(i, k, 81)) * GRID - AROUND, (k + 0.1 + 0.8 * luck(i, k, 82)) * GRID - AROUND];
      if (i % 12 === 11) yield;
      const e = floor(z + AROUND) * b.w + floor(x + AROUND);
      const [far, cell] = [b.far[e]!, b.cell[e]!];
      if (cell < 0 || far > 20 || far < 0.9) continue;
      const own = cellAt(p, x, z);
      // Never over a tunnel: from above it would hang over whoever walks there.
      if ((own >= 0 && p.kind[own]) || (covered(p, cell) && far < 3)) continue;
      const y = lowAt(x, z, 0.6);
      if (!Number.isFinite(y)) continue;
      const zone = zoneAt(cell);
      const flora = FLORA[ofLand(p, zone)];
      const per = (GRID * GRID) / 100;
      const deep = flora.deep ?? 0;
      const thin = 1 - min(1, max(0, far - 8) / 14) * (1 - deep);
      const wood = (flora.wood ?? 0) * per * thin * (0.55 + 0.9 * hills(x * 0.09, z * 0.09, 307)) * (far < 1.6 ? 0.4 : 1);
      const roll = luck(i, k, 83);
      const tree = roll < wood;
      if (!tree && roll - wood > (flora.brush ?? 0) * per * (far < 7 ? 1 : max(0.35, deep * 0.8)) * hills(x * 0.2, z * 0.2, 308) * 1.8) continue;
      const list = tree ? flora.outside : flora.bushes;
      if (!list) continue;
      let pick = chosen(list, tree ? luck(i, k, 84) : min(0.999, max(0, hills(x * 0.1, z * 0.1, 309) * 1.6 - 0.3 + (luck(i, k, 84) - 0.5) * 0.3)));
      if (PLANKS[pick[0]] && far < 8 && !carries(p, x, y, z, PLANKS[pick[0]]! * sized(pick, luck(i, k, 85)) * 0.85, 1)) pick = AT_A_RIM;
      const size = sized(pick, luck(i, k, 85));
      const [gx, gz] = [highAt(x + 1, z) - highAt(x - 1, z), highAt(x, z + 1) - highAt(x, z - 1)];
      const lean = tree ? 0.03 : 0.12;
      if (!put(pick[0], x, null, z, luck(i, k, 86) * PI * 2, size, zone, { out: 1, lx: Number.isFinite(gx) ? max(-0.25, min(0.25, -gx * lean)) : 0, lz: Number.isFinite(gz) ? max(-0.25, min(0.25, -gz * lean)) : 0 })) continue;
      if (tree && far < 11) court(pick[0], x, z, size, zone, { out: 1 });
      if (tree && flora.fallen && far > 2.4 && far < 12 && luck(i, k, 88) < 0.16) {
        // It lies beside the tree and not across it.
        const [a, log] = [luck(i, k, 89) * 6.28, chosen(flora.fallen, luck(i, k, 90))];
        const [u, v] = [x + cos(a) * (stemOf(pick[0], size) + 1.9), z + sin(a) * (stemOf(pick[0], size) + 1.9)];
        const c = cellAt(p, u, v);
        const foot = footOf(p, u, v, log[0] === 'mosslog' ? 1.6 : 0.6);
        if (foot.held > 0.99 && foot.high - foot.low < 1.2 && !(c >= 0 && p.kind[c])) put(log[0], u, null, v, a + 1.57, sized(log, luck(i, k, 94)), zone, { out: 1 });
      }
      if (far < 10 && flora.bloom && !tree && luck(i, k, 96) < 0.045) {
        const bloom = chosen(flora.bloom, luck(i, k, 97));
        for (let m = 0; m < 4; m++) {
          const [u, v] = [x + cos(m * 1.7 + i) * (0.5 + 0.25 * m), z + sin(m * 1.7 + i) * (0.5 + 0.25 * m)];
          const c = cellAt(p, u, v);
          if (Number.isFinite(lowAt(u, v, 0.4)) && !(c >= 0 && p.kind[c])) put(bloom[0], u, null, v, m * 2.1, sized(bloom, luck(i, m, 99)), zone, { out: 1 });
        }
      }
      // Something grows at its foot, where one still sees it.
      if (tree && far < 9 && flora.bushes && (flora.brush ?? 0) > 5) for (let m = 0; m < 3; m++) {
        const [a, r] = [luck(i, k, 87 + m) * 1.6 + m * 2.1, 0.75 + 0.7 * luck(i, k, 91 + m)];
        const [u, v] = [x + cos(a) * r, z + sin(a) * r];
        const h = lowAt(u, v, 0.4);
        const c = cellAt(p, u, v);
        if (!Number.isFinite(h) || (c >= 0 && p.kind[c])) continue;
        const low = chosen(flora.bushes, min(0.999, max(0, hills(u * 0.1, v * 0.1, 309) * 1.6 - 0.3 + (luck(i, k, 95 + m) - 0.5) * 0.4)));
        put(low[0], u, null, v, a * 5, sized(low, luck(i, k, 98 + m)) * 0.62, zone, { out: 1 });
      }
    }
  }
  made.set(p.level, out);
  return out;
}

/** Metres of the models at size 1, for those that stand close to walls and ways (stage/grove/baked.json has all of them). */
export const HIGH: Readonly<Record<string, number>> = { ginger: 1.9, flamingo: 0.54, fireweed: 1.21, anemone: 0.19, sowbread: 0.15, iris: 0.91, kingcup: 0.34, lavender: 0.53, statice: 0.42, sunny: 0.37, cotton: 0.39, edelweiss: 0.18, bluebell: 0.29, snowdrop: 0.16, mosslog: 0.5, olive: 5.7, cypress: 14.6, willow: 12, crooked: 7.7, crooked2: 7.2, acacia: 8.9, bristle: 7.9, fig: 13, kapok: 15, banyan: 10, banana: 3.4, elephant: 2.1, monstera: 1.25, heliconia: 2.3, bromeliad: 1.5, nest: 0.77, sword: 0.83, ostrich: 1.12, lady: 0.78, treefern: 6.7, bracken: 0.96, bilberry: 0.57, sapling: 2.5, sage: 0.95, thorn: 1.06, agave: 1.35, aloe: 0.75, barrel: 0.6, heather: 0.49, holly: 0.55, birch: 0.46, reindeer: 0.16, liverwort: 0.3, rootfan: 1.25, agaric: 0.19, chanterelle: 0.12, deceiver: 0.11, coral: 0.09, inkcap: 0.21, elfcup: 0.05 };
export const WIDE: Readonly<Record<string, number>> = { ginger: 1.2, flamingo: 0.5, fireweed: 0.5, anemone: 0.2, sowbread: 0.2, iris: 0.5, kingcup: 0.4, lavender: 0.5, statice: 0.4, sunny: 0.4, cotton: 0.3, edelweiss: 0.2, bluebell: 0.3, snowdrop: 0.2, mosslog: 1, stump: 0.7, banana: 1.9, elephant: 1.5, monstera: 1.3, heliconia: 1.3, bromeliad: 0.9, nest: 1, sword: 0.9, ostrich: 0.8, lady: 0.9, treefern: 2.4, bracken: 1, bilberry: 0.6, sapling: 1, sage: 0.8, thorn: 0.9, agave: 1.3, aloe: 0.3, barrel: 0.35, heather: 0.5, holly: 0.4, birch: 0.5, reindeer: 0.2, liverwort: 0.4, rootfan: 1.6, agaric: 0.16, chanterelle: 0.12, deceiver: 0.12, coral: 0.07, inkcap: 0.12, elfcup: 0.1 };
