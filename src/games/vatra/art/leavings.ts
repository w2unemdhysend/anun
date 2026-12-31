import { BiomeRegistry } from '../world/biomes/registry';
import { luck } from '../world/chance';
import { cellAt, floorAt, pitAt, wallAt } from '../world/ground';
import { CELL, type BiomeId, type Place } from '../world/plan';
import { Mason } from './plan';
import { SCANS, type ScanId } from './scanList';

/**
 * What people and storms left behind along the walls: scanned things in small groups, each like a still life. Decided once for each place, right after
 * the carved pieces, because what is in the way has to be in the rules too. Pure numbers: art/strewn.ts puts them on the screen.
 */
export interface Left {
  id: ScanId;
  x: number;
  z: number;
  /** The ground it goes by, and metres above that, for what stands on something else. */
  y: number;
  up: number;
  /** How much the ground under it rises for each metre along its own x and z: wood lies as the ground does. */
  slope: readonly [number, number];
  turn: number;
  /** How far it leans, radians: below zero its head goes back to the wall. */
  tip: number;
  size: number;
  zone: 0 | 1;
}

/** `along` the wall and `out` of it, in metres. `turn` is counted from looking into the room. */
interface Item {
  id: ScanId | readonly ScanId[];
  along: number;
  out: number;
  turn?: number;
  up?: number;
  tip?: number;
  size?: number;
  /** Chance that it is there, 1 when nothing is said. */
  maybe?: number;
}
interface Group {
  items: readonly Item[];
  /** Crates one can smash, like those that stand about: along, out. */
  crates?: readonly (readonly [number, number])[];
  /** What stops whoever walks into it: along, out, radius, height. */
  posts?: readonly (readonly [number, number, number, number])[];
  /** Metres of straight wall it needs. */
  wide: number;
  /** So many of them in one place, and no more. */
  most: number;
}
const BUSTS: readonly ScanId[] = ['bust', 'lion', 'horse', 'cat'];
const BRANCHES: readonly ScanId[] = ['branch-a', 'branch-b', 'branch-c'];
const STAVES: readonly ScanId[] = ['stave-a', 'stave-b', 'stave-c'];
const GROUPS = {
  /** Broken stores: nobody takes them for the barrels that go off. */
  stores: {
    wide: 3.2, most: 3, posts: [[0.72, 0.52, 0.4, 0.4]], crates: [[-0.55, 0.5], [-1.3, 0.62]],
    items: [
      { id: 'barrel-broken', along: 0.72, out: 0.5, turn: 0.7 }, { id: STAVES, along: 1.35, out: 0.72, turn: 1.1 }, { id: STAVES, along: 0.25, out: 1.0, turn: 2.2, maybe: 0.7 }, { id: 'bucket', along: 0.12, out: 0.28, turn: 0.6, maybe: 0.6 },
    ],
  },
  /** Somebody still prays here. */
  altar: {
    wide: 2.9, most: 2, posts: [[-0.55, 0.4, 0.42, 1.2], [0, 0.4, 0.42, 1.4], [0.55, 0.4, 0.42, 1.2]],
    items: [
      { id: 'table', along: 0, out: 0.4 }, { id: BUSTS, along: 0, out: 0.36, up: 0.55, size: 0.8 }, { id: 'candles-b', along: -0.52, out: 0.42, up: 0.55 }, { id: 'candles-b', along: 0.52, out: 0.42, up: 0.55 },
      { id: 'goblet', along: 0.28, out: 0.56, up: 0.55, turn: 0.7, maybe: 0.6 }, { id: 'candles-c', along: 1.26, out: 0.44, size: 0.92, maybe: 0.6 }, { id: 'vase-brass', along: -1.16, out: 0.34, turn: 0.5, maybe: 0.55 }, { id: 'candles-a', along: -1.2, out: 0.66, size: 0.8, maybe: 0.6 },
    ],
  },
  table: {
    wide: 2.7, most: 2, posts: [[-0.5, 0.42, 0.42, 0.7], [0.5, 0.42, 0.42, 0.7]],
    items: [{ id: 'table', along: 0, out: 0.42, turn: 0.05 }, { id: 'goblet', along: -0.55, out: 0.24, up: 0.55 }, { id: 'candles-a', along: 0.5, out: 0.22, up: 0.55 }, { id: 'estoc', along: 0.72, out: 0.5, up: 0.6, turn: 1.62, tip: -1.57, maybe: 0.6 }, { id: 'bucket', along: 1.14, out: 0.34, turn: 2, maybe: 0.6 }],
  },
  /** Whoever carried them does not need them any more. */
  arms: {
    wide: 2.4, most: 2,
    items: [{ id: 'shield', along: -0.3, out: 0.46, tip: -0.24, turn: 0.12 }, { id: 'estoc', along: 0.42, out: 0.24, up: 1.46, tip: 2.94, turn: -0.1 }, { id: STAVES, along: 1.0, out: 0.6, turn: 0.4, maybe: 0.4 }],
  },
  /** Many lights, all burnt out. */
  vigil: {
    wide: 2.6, most: 2,
    items: [{ id: 'candles-c', along: -0.42, out: 0.42 }, { id: 'candles-c', along: 0.62, out: 0.5, turn: 0.7, size: 0.88, maybe: 0.6 }, { id: 'candles-b', along: 0.12, out: 0.62, turn: 0.3 }, { id: 'candles-a', along: -0.14, out: 0.86 }, { id: 'candles-a', along: 0.36, out: 0.98, size: 0.75 }, { id: 'candles-a', along: -0.95, out: 0.66, size: 0.85, maybe: 0.7 }, { id: 'vase-brass', along: -1.02, out: 0.3, turn: 1.1, size: 0.9, maybe: 0.4 }],
  },
  stump: { wide: 2.6, most: 3, posts: [[0, 1.0, 0.42, 0.4]], items: [{ id: ['stump-a', 'stump-b'], along: 0, out: 1.0, up: -0.16, turn: 2 }, { id: BRANCHES, along: 1.05, out: 1.2, turn: 0.8 }, { id: BRANCHES, along: -1.1, out: 0.7, turn: 2.4, maybe: 0.5 }] },
  /** A bank of earth that roots hold together. */
  bank: { wide: 4.4, most: 1, posts: [[-1.15, 0.75, 0.85, 1.1], [0, 0.95, 0.95, 1.3], [1.15, 0.75, 0.85, 1.1]], items: [{ id: 'roots-a', along: 0, out: 1.0, up: -0.12 }] },
  log: { wide: 4.4, most: 3, posts: [[-1.3, 0.8, 0.36, 0.5], [-0.65, 0.8, 0.36, 0.5], [0, 0.8, 0.36, 0.5], [0.65, 0.8, 0.36, 0.5], [1.3, 0.8, 0.36, 0.5]], items: [{ id: 'log-b', along: 0, out: 0.8, up: -0.06, turn: 0.04 }, { id: BRANCHES, along: 0.5, out: 1.5, turn: 1.2, maybe: 0.7 }] },
  pole: { wide: 3.4, most: 3, items: [{ id: 'log-a', along: 0, out: 0.75, up: -0.05, turn: 0.16 }, { id: BRANCHES, along: -1.0, out: 1.15, turn: 0.5, maybe: 0.7 }, { id: BRANCHES, along: 0.9, out: 0.35, turn: 2.9, maybe: 0.6 }] },
  twigs: { wide: 2.2, most: 4, items: [{ id: BRANCHES, along: 0, out: 0.8, turn: 1 }, { id: BRANCHES, along: 0.7, out: 1.1, turn: 2.6, maybe: 0.6 }, { id: BRANCHES, along: -0.6, out: 0.4, turn: 0.2, maybe: 0.6 }] },
} as const satisfies Record<string, Group>;
type GroupId = keyof typeof GROUPS;
export const WHERE: Readonly<Record<BiomeId, readonly GroupId[]>> = {
  crypts: ['altar', 'stores', 'arms', 'vigil', 'table'], catacombs: ['altar', 'arms', 'stores', 'vigil'], nave: ['altar', 'vigil', 'table'], foundry: ['stores', 'table', 'arms'],
  pinewood: ['log', 'stump', 'pole', 'twigs', 'bank'], jungle: ['log', 'twigs', 'stump', 'bank'], ashwood: ['log', 'stump', 'twigs', 'pole', 'bank'], fungal: [],
  citadel: ['stores', 'arms', 'table'], canals: ['stores', 'table', 'arms'], astral: [], coast: ['pole', 'log', 'stores', 'twigs'], dunes: ['twigs', 'arms'], glacier: ['arms'],
};
/** What a land may need: for whoever fetches it. */
export const leftIn = (lands: readonly BiomeId[]): ScanId[] => [...new Set(lands.flatMap((l) => WHERE[l]).flatMap((g) => (GROUPS[g] as Group).items.flatMap((q) => q.id)))];

/** What hangs on a wall and stands out of it wants that wall for itself. */
const HUNG: ReadonlySet<string> = new Set(['signs', 'mask', 'grille', 'pipes', 'cogs', 'alcove', 'niche', 'sandheap', 'stonedoor', 'bench', 'ossuary', 'bones', 'furnace', 'hooks', 'crystals', 'spout']);
/** What hangs or stands so high over the floor is in nobody's way. */
const HIGH = 2.6;
/** So far the little arches along the foot of a wall stand out, and the plinth of a house. */
const ARCHES = 0.25;
const PLINTH = 0.12;

/** How often a good wall gets something, and how many groups a room may have. */
const OFTEN = 0.6;
const MOST = 2;
interface Spot {
  x: number;
  y: number;
  z: number;
  turn: number;
  wide: number;
  zone: 0 | 1;
  room: number;
}

/** Lands without walls: spots along the rims of their rooms, looking away from the rim. */
function rims(p: Place, room: number): Spot[] {
  const r = p.rooms[room]!;
  const out: Spot[] = [];
  const c = (n: number): number => luck(r.x * 7 + room, r.z * 5 + n, p.seed + 700);
  for (let n = 0; n < 40 && out.length < 8; n++) {
    let [x, z] = [(r.x + c(n * 2) * r.w) * CELL, (r.z + c(n * 2 + 1) * r.d) * CELL];
    const cell = cellAt(p, x, z);
    if (cell < 0 || p.room[cell] !== room) continue;
    const [gx, gz] = [wallAt(p, x + 0.6, z) - wallAt(p, x - 0.6, z), wallAt(p, x, z + 0.6) - wallAt(p, x, z - 0.6)];
    const long = Math.hypot(gx, gz);
    const far = wallAt(p, x, z);
    if (long < 0.5 || far <= 0 || far > 3) continue;
    [x, z] = [x - (gx / long) * far, z - (gz / long) * far];
    out.push({ x, y: floorAt(p, x + (gx / long) * 0.9, z + (gz / long) * 0.9), z, turn: Math.atan2(gx, gz), wide: 4.6, zone: p.zone[cell] ? 1 : 0, room });
  }
  return out;
}

/** Lays it down and puts what is in the way into the rules. Called once, after `settle()` and before anybody moves in. */
export function leave(p: Place): void {
  if (p.left) return;
  p.left = [];
  const mason = new Mason(p);
  const count = new Map<number, number>();
  const used = new Map<GroupId, number>();
  const clear = (list: readonly { x: number; z: number }[], x: number, z: number, d: number): boolean => list.every((q) => Math.hypot(q.x - x, q.z - z) > d);
  const low = (p.pieces ?? []).filter((q) => q.y - (q.foot ?? q.y) < HIGH && q.kit !== 'roundel');
  const standing = low.filter((q) => q.kit !== 'debris' && q.kit !== 'block' && q.kit !== 'swag' && q.kit !== 'chandelier' && q.kit !== 'links' && q.kit !== 'dado' && !HUNG.has(q.kit));
  const flat = low.filter((q) => q.kit === 'dado' || HUNG.has(q.kit));
  const mine: { x: number; z: number }[] = [];
  const landOf = (q: { zone: 0 | 1 }): BiomeId => (q.zone ? p.from! : p.biome);
  const wild = (q: { zone: 0 | 1 }): boolean => ['woods', 'wilds'].includes(BiomeRegistry[landOf(q)].kin);

  const lay = (b: Spot, id: GroupId, c: (n: number) => number, slide: number): boolean => {
    const group: Group = GROUPS[id];
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const behind = flat.filter((q) => {
      const [dx, dz] = [q.x - b.x, q.z - b.z];
      return Math.abs(dx * nx + dz * nz) < 0.6 && Math.abs(dx * nz - dz * nx - slide) < group.wide / 2 + 1;
    });
    if (behind.some((q) => q.kit !== 'dado')) return false;
    const off = behind.length ? ARCHES : BiomeRegistry[landOf(b)].rim === 'houses' ? PLINTH : 0;
    const at = (along: number, out: number): { x: number; z: number } => ({ x: b.x + nz * (along + slide) + nx * (out + off), z: b.z - nx * (along + slide) + nz * (out + off) });
    const { x, z } = at(0, 0.8);
    if (!clear(p.pads, x, z, 3.4) || !clear(p.spikes, x, z, 2.4) || !clear(p.steams, x, z, 2) || !clear(p.gears, x, z, 4) || !clear(p.decor, x, z, 2.6) || !clear(p.low, x, z, 2) || !clear(p.lamps, x, z, 1.4) || !clear(mine, x, z, 6)) return false;
    if (p.water.some((w) => Math.abs(w.y - b.y) < 0.6 && Math.hypot(w.x - x, w.z - z) < (w.r || Math.max(w.w, w.d) / 2) + 1)) return false;
    // Level ground, a whole wall behind all of it, and nothing carved in between.
    const half = group.wide / 2 - 0.3;
    for (const t of [-half, 0, half]) {
      const [front, back] = [at(t, 0.8), at(t, -0.7)];
      if (Math.abs(floorAt(p, front.x, front.z) - b.y) > 0.4 || pitAt(p, front.x, front.z) < 1 || wallAt(p, front.x, front.z) < 0.35 || wallAt(p, back.x, back.z) > 0 || !clear(standing, front.x, front.z, 0.85)) return false;
    }
    const posts = (group.posts ?? []).map(([along, out, r, high]) => ({ ...at(along, out), r, y: b.y + high }));
    if (posts.some((q) => cellAt(p, q.x, q.z) < 0 || !clear(p.urns, q.x, q.z, q.r + 0.4) || !clear(p.barrels, q.x, q.z, q.r + 0.4) || !mason.roomy(q.x, q.z, q.r, b.turn))) return false;
    // No thing over the edge of a step. What need not be there stays away, without the rest the group makes no sense.
    const things: Left[] = [];
    for (const [n, q] of group.items.entries()) {
      if (q.maybe !== undefined && c(20 + n) > q.maybe) continue;
      const ids: readonly ScanId[] = typeof q.id === 'string' ? [q.id] : q.id;
      const turn = b.turn + (q.turn ?? 0) + (q.tip || q.up ? 0 : (c(60 + n) - 0.5) * 0.3);
      const one: Left = { id: ids[Math.floor(c(40 + n) * ids.length)]!, ...at(q.along, q.out), y: b.y, up: q.up ?? 0, slope: [0, 0], turn, tip: q.tip ?? 0, size: q.size ?? 1, zone: b.zone };
      const under = footing(p, one.id, one.x, one.z, turn, one.size);
      if (under && under.off < 0.08 && Math.abs(under.mean - b.y) < 0.35) things.push(one);
      else if (q.maybe === undefined) return false;
    }
    p.left!.push(...things);
    p.posts.push(...posts);
    for (const [along, out] of group.crates ?? []) p.urns.push({ ...at(along, out), y: b.y, look: 'crate' });
    mine.push({ x, z });
    return true;
  };

  const walls: Spot[] = p.bays.filter((b) => b.kind === 'wall' && b.room >= 0 && !wild(b) && !p.pieces?.some((q) => q.kit === 'carving' && Math.hypot(q.x - b.x, q.z - b.z) < 2.4));
  p.rooms.forEach((_, n) => walls.push(...rims(p, n).filter(wild)));
  for (const b of walls) {
    const { kind } = p.rooms[b.room]!;
    // The room of the master stays empty, and so does the first one: there one has to find one's feet.
    if (kind === 'boss' || kind === 'entry' || (count.get(b.room) ?? 0) >= MOST) continue;
    const c = (n: number): number => luck(Math.round(b.x * 4), Math.round(b.z * 4), p.seed + 900 + n);
    if (c(0) > OFTEN) continue;
    const all = WHERE[landOf(b)].filter((g) => GROUPS[g].wide <= b.wide && (used.get(g) ?? 0) < GROUPS[g].most);
    // First what this place has had least of, so that no two rooms tell the same. A few tries, each somewhere else along that wall.
    const turn = new Map(all.map((g, n) => [g, (used.get(g) ?? 0) + c(1 + n)]));
    all.sort((u, v) => turn.get(u)! - turn.get(v)!);
    for (let go = 0; go < 6 && all.length; go++) {
      const id = all[go % all.length]!;
      if (!lay(b, id, c, (c(10 + go) - 0.5) * Math.max(0, Math.min(b.wide, 14) - GROUPS[id].wide))) continue;
      count.set(b.room, (count.get(b.room) ?? 0) + 1);
      used.set(id, (used.get(id) ?? 0) + 1);
      break;
    }
  }
}

/** The ground under the four corners of a thing: the lowest, the middle of all, how it slopes, and how far from even it is. Nothing where there is none. */
function footing(p: Place, id: ScanId, x: number, z: number, turn: number, size: number): { low: number; mean: number; slope: [number, number]; off: number } | undefined {
  const [w, d] = [SCANS[id].size[0] * 0.42 * size, SCANS[id].size[2] * 0.42 * size];
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  const at = (u: number, v: number): number => (pitAt(p, x + c * u * w + s * v * d, z - s * u * w + c * v * d) > 0 ? floorAt(p, x + c * u * w + s * v * d, z - s * u * w + c * v * d) : NaN);
  const [e, f, g, h] = [at(-1, -1), at(1, -1), at(-1, 1), at(1, 1)] as const;
  const mean = (e + f + g + h) / 4;
  if (!Number.isFinite(mean)) return undefined;
  const steep = (v: number): number => Math.max(-0.35, Math.min(0.35, v));
  const slope: [number, number] = [steep((f + h - e - g) / (4 * w)), steep((g + h - e - f) / (4 * d))];
  const [a, b] = [slope[0] * w, slope[1] * d];
  return { low: Math.min(e, f, g, h), mean, slope, off: Math.max(...[e + a + b, f - a + b, g + a - b, h - a - b].map((y) => Math.abs(y - mean))) };
}

/** Once the ground is as uneven as it will be: furniture stands on its lowest foot, wood lies along the slope, and what is on a table goes by the table. */
export function bed(p: Place): void {
  const tables: Left[] = [];
  // Tables come before what stands on them.
  p.left = p.left?.filter((q) => {
    const board = q.up > 0 && tables.find((l) => Math.hypot(l.x - q.x, l.z - q.z) < 0.95);
    const under = footing(p, q.id, q.x, q.z, q.turn, q.tip ? 0.1 : q.size);
    if (board) q.y = board.y;
    else if (!under) return false;
    else if (!q.tip && (SCANS[q.id].family === 'wood' || STAVES.includes(q.id))) [q.y, q.slope] = [under.mean, under.slope];
    else q.y = under.low;
    if (q.id === 'table') tables.push(q);
    return true;
  });
}
