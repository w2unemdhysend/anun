import { aloftAt, beyondAt } from '../world/beyond';
import { BiomeRegistry } from '../world/biomes/registry';
import { STANDS } from '../world/furnish';
import { cellAt, floorAt } from '../world/ground';
import { CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, VOID, type Decor, type Place } from '../world/plan';
import { CAP } from '../world/reliefCraft';
import { drain, type Slices } from '../rendering/slices';
import { planting } from '../world/thicket';
import baked from './grove/baked.json';
import { COLUMN, FRONTS } from './kits';
import { LOOKS, type Look } from './looks';
import { BLIND, DOORS, FRONT_DOORS, FRONT_WINDOWS, SHUTTERS, THICK } from './sheetPlan';
import { STAINS } from './stains';
import { PART_NAMES, type Part } from './parts';
import { CLIFF, GROVE, HOUSE, isOpen, landOf, NOTHING, PAD, pick, Rims, roofed, SEA } from './rims';

export type { Part } from './parts';
/** Where the parts of a place stand: sixteen numbers of a matrix, then what the shader wants to know (see STONE). */
export const EACH = 24;

/** The leaves of a tree, for the shade on the ground. */
export interface Crown {
  x: number;
  y: number;
  z: number;
  r: number;
}
/** What is there until it burns or bursts: which numbers of which list belong to it. */
interface Mortal {
  zone: number;
  part: Part;
  from: number;
  to: number;
}
type Lists = Record<Part, number[]>;
const empty = (): Lists => Object.fromEntries(PART_NAMES.map((k) => [k, [] as number[]])) as unknown as Lists;
const NONE = [0, 0, 0, 0] as const;
const SHUT = [1, 1, 0, 0] as const;

export class Stones {
  /** Of the land one is in, and of the one in front of it. */
  readonly zones: readonly [Lists, Lists] = [empty(), empty()];
  readonly crowns: Crown[] = [];
  readonly brush: Mortal[][] = [];
  readonly pods: Mortal[][] = [];
  readonly caps: { zone: number; at: number }[] = [];
  zone = 0;

  constructor(readonly rims: Rims) {}

  /** Both lands together. */
  get lists(): Lists {
    return Object.fromEntries(PART_NAMES.map((k) => [k, [...this.zones[0][k], ...this.zones[1][k]]])) as unknown as Lists;
  }
  /** A stain, by the three sides of its square: along the picture, out of the stone, and down the picture. */
  stain(cell: number, at: readonly number[], a: readonly number[], n: readonly number[], b: readonly number[], size: number, foot: number, much: number, wall = 0): void {
    this.zones[this.zone]!.stain.push(a[0]! * size, a[1]! * size, a[2]! * size, 0, n[0]!, n[1]!, n[2]!, 0, b[0]! * size, b[1]! * size, b[2]! * size, 0, at[0]!, at[1]!, at[2]!, 1, cell, foot, much, wall, 0, 0, 0, 0);
  }
  /** `turn` goes around the upright axis. The scale is applied before it. `slant`: it climbs so much with every metre along itself, and stays upright. */
  put(part: Part, x: number, y: number, z: number, turn: number, more: readonly number[], edge: readonly number[], sx = 1, sy = 1, sz = 1, slant = 0): void {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    this.zones[this.zone]![part].push(c * sx, slant * sx, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, c * sz, 0, x, y, z, 1, ...more, ...edge);
  }
  /** A piece of ground with four corners: how high they are, and how uneven. */
  ground(part: 'bank' | 'cave', x: number, z: number, tall: readonly number[], rough: readonly number[], goes: 0 | 1): void {
    this.zones[this.zone]![part].push(...tall, ...rough, 0, 0, 1, 0, x, Math.min(...tall), z, 1, 0, 0, 0, goes, ...tall);
  }
  count(part: Part): number {
    return this.zones[this.zone]![part].length;
  }
}

/** The height of a cell at one of its sides. A ramp is as high there as where it leads. */
function rim(p: Place, c: number, dir: number): number {
  const level = p.level[c]! * RISE;
  if (p.kind[c] === PIT) return level - p.deep;
  if (p.kind[c] === RAMP && p.dir[c] === dir) return level + RISE;
  return level;
}
const face = (nx: number, nz: number): number => Math.atan2(nx, nz);
/** How far down one sees into a pit that has no bottom, and where the water lies in one that is flooded. */
const FAR_DOWN = 8;
const SUNK = 0.42;
export const ANKLE = 0.13;
/** The fronts of low houses (shapes 4 and 5 in stage/kits.ts) are made for this height. */
const LOW = 3;
/** How far a vault rises over its feet. */
const CROWN = 1.76;

export interface Rich {
  /** How much there is of everything nobody runs into: 0.3 on weak phones, 1 on the best. */
  much: number;
  /** On weak phones small things on the walls are left out where two lands meet: each of them is a picture more to draw. */
  plain?: boolean;
}

export const build = (p: Place, o?: Rich): Stones => drain(building(p, o));
/** The same in slices. */
export function* building(p: Place, o: Rich = { much: 1 }): Slices<Stones> {
  const rims = new Rims(p, true);
  yield* rims.fill();
  const out = new Stones(rims);
  yield* halls(p, out, rims, !!o.plain && p.from !== null, !!o.plain);
  yield* beyond(p, out, rims, o);
  yield* things(p, out, rims, o);
  waters(p, out, rims);
  yield;
  for (const q of yield* planting(p)) {
    const b = (baked as Record<string, { crown: object | null; high: number; wide: number }>)[q.sort];
    if (b?.crown && b.high * q.size > 3.4) out.crowns.push({ x: q.x, y: q.y + b.high * q.size * 0.68, z: q.z, r: b.wide * q.size * 0.42 });
  }
  return out;
}

/* ------------------------------------------------------------ where one walks */

function* halls(p: Place, out: Stones, rims: Rims, plain: boolean, bare: boolean): Slices {
  const at = (i: number, k: number): number => (i < 0 || k < 0 || i >= p.w || k >= p.d ? -1 : k * p.w + i);
  const open = (c: number): boolean => c >= 0 && p.kind[c] !== VOID;
  /** Whether one can see the sky from anywhere. */
  const airy = BiomeRegistry[p.biome].open || (p.from !== null && BiomeRegistry[p.from].open);
  const lid = (c: number): boolean => !landOf(p, c).open || roofed(p, c);
  /** Where a room ends and a corridor begins, or where a tunnel begins. */
  const mouth = (c: number, d: number): boolean => open(c) && open(d) && ((p.room[c]! >= 0 && p.room[d]! < 0) || (!lid(c) && lid(d)));
  /** How high the highest of the four ceilings around a corner is. */
  const ceiling = (i: number, k: number): number => {
    let h = -Infinity;
    for (const c of [at(i - 1, k - 1), at(i, k - 1), at(i - 1, k), at(i, k)]) if (open(c)) h = Math.max(h, p.high[c]!);
    return h;
  };
  const corner = (x: number, z: number): number => rims.corner(Math.round(x / CELL), Math.round(z / CELL));

  let work = 0;
  for (let k = 0; k < p.d; k++)
    for (let i = 0; i < p.w; i++) {
      const c = at(i, k);
      if (!open(c)) continue;
      if (++work % 24 === 0) yield;
      const land = landOf(p, c);
      const look = LOOKS[land.id];
      out.zone = p.from && p.zone[c] === 1 ? 1 : 0;
      const covered = !land.open || roofed(p, c);
      /** Walls that somebody built, up to a vault. */
      const built = land.rim === 'wall' || (land.open && covered);
      const kind = p.kind[c]!;
      const [x, z] = [(i + 0.5) * CELL, (k + 0.5) * CELL];
      const level = p.level[c]! * RISE;
      const lava = land.pit === 'lava';
      const base = kind === PIT ? level - p.deep : level;
      const lift = p.room[c]! >= 0 ? look.lift : 0;
      const high = p.high[c]! + lift;
      const edge = [0, 1, 2, 3].map((dir) => {
        const n = at(i + DX[dir]!, k + DZ[dir]!);
        if (!open(n)) return rims.style[rims.at(i + DX[dir]!, k + DZ[dir]!)] === GROVE || rims.style[rims.at(i + DX[dir]!, k + DZ[dir]!)] === SEA ? 0 : 1;
        return rim(p, n, (dir + 2) % 4) > rim(p, c, dir) + 0.1 ? 1 : 0;
      });
      const home = p.rooms[p.room[c]!];
      const raised = home ? p.level[c]! - home.level : 0;
      const terrace = (look.skins.roof && raised > 1) || (look.skins.floor2 && raised > 0);
      if (kind === FLOOR) out.put(terrace ? 'deck' : 'floor', x, level, z, 0, [0, level, 0, 0], edge);
      else if (kind === RAMP) out.put('stair', x, level, z, (-p.dir[c]! * Math.PI) / 2, [0, level, 0, 0], NONE);
      else if (lava) out.put('lava', x, level - p.deep + 0.35, z, 0, [0, base, 0, 0], edge);
      else if (land.pit === 'chasm') out.put('chasm', x, level - FAR_DOWN, z, 0, [0, level - FAR_DOWN, 0, 0], NONE);
      if (kind === FLOOR && look.stains > 0 && !(land.open && terrace)) litter(p, out, i, k, x, z, level, edge, land.kin === 'halls' ? 1 : 0.35, land.id === 'glacier');
      if (built) {
        out.put('vault', x, high, z, 0, [0, high, 0, 0], NONE);
        // A plain vault is flat and whole.
        if (airy && !plain) out.put('lid', x, high + CROWN, z, 0, [0, high, 0, 0], NONE);
      } else if (covered) {
        // Its corners are as high as those of its neighbours, or one would see through between them.
        const q = [[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]].map(([a, b]) => {
          const e = rims.corner(a!, b!);
          return rims.rough[e]! > 0 ? rims.tall[e]! : ceiling(a!, b!) + 0.5;
        });
        const rough = [[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]].map(([a, b]) => rims.rough[rims.corner(a!, b!)]! || 1.5);
        out.ground('cave', x, z, q, rough, 1);
      }

      for (let dir = 0; dir < 4; dir++) {
        const [nx, nz] = [DX[dir]!, DZ[dir]!];
        const n = at(i + nx, k + nz);
        const [ex, ez] = [x + nx * (CELL / 2), z + nz * (CELL / 2)];
        const mine = rim(p, c, dir);
        const inward = face(-nx, -nz);
        const [tx, tz] = [Math.cos(inward), -Math.sin(inward)];
        const foot = kind === PIT ? (lava ? base : land.pit === 'deep' ? level - 2.4 : level - FAR_DOWN) : level;
        if (!open(n)) {
          const e = rims.at(i + nx, k + nz);
          const style = rims.style[e]!;
          if (!built && style === HOUSE) {
            const top = rims.top[e]!;
            const wide = pick(i + nx * 3, k + nz * 3, dir + 40);
            const door = kind === FLOOR && p.room[c]! >= 0;
            // Before a hidden room it has a mouth, and somebody has walled that up (stage/rigging.ts).
            const shape = p.secrets.some((s) => s.shut[0] === n) ? FRONTS.mouth : kind === PIT ? 1 : door ? Math.floor(wide * 4) : wide < 0.5 ? 1 : 3;
            if (kind === PIT) out.put('skirt', ex, foot, ez, inward, [0, foot, 0, 1], [level, level, level, level]);
            out.put('front', ex, level, ez, inward, [0, level, 0, shape], SHUT, 1, (top - level) / 6);
            dressed(out, ex, level, ez, inward, shape, (top - level) / 6, bare);
            continue;
          }
          if (!built && style !== NOTHING) {
            if (style === SEA) continue;
            const [l, r] = [corner(ex - tx * 2, ez - tz * 2), corner(ex + tx * 2, ez + tz * 2)];
            if (kind === PIT) out.put('skirt', ex, foot, ez, inward, [0.5, foot, 0.5, 1], [level, level, level, level]);
            if (Math.max(rims.tall[l]!, rims.tall[r]!) > level + 0.3) out.put('skirt', ex, level - 0.05, ez, inward, [rims.rough[l]!, level - 0.05, rims.rough[r]!, 0], [rims.tall[l]!, rims.tall[r]!, rims.tall[l]!, rims.tall[r]!]);
            continue;
          }
          if (!built && land.rim === 'abyss') continue;
          const tall = high - foot + (airy ? CROWN : 0);
          const steel = land.id === 'foundry';
          out.put(steel ? 'plate' : 'wall', ex, foot, ez, inward, [tall, foot, pick(i, k, dir + 60), 0], SHUT);
          const luck = pick(i, k, dir);
          const out3 = [-nx, 0, -nz];
          if (kind === FLOOR && luck < 0.3 && !steel && !plain && look.relief > 0) out.put('panel', ex, foot + 1.06, ez, inward, [tall, foot, 0, 0], NONE);
          else if (luck < 0.72) {
            // Damp comes down from under the vault.
            const size = 1.9 + luck * 1.6;
            const s = (pick(i, k, dir + 9) - 0.5) * 1.1;
            out.stain(STAINS.drip[Math.floor(luck * 97) % 4]!, [ex + tx * s - nx * 0.02, foot + Math.min(tall - 1.6, 2.6 + luck * 2), ez + tz * s - nz * 0.02], [tx, 0, tz], out3, [0, -1, 0], size, foot, 0.8, 1);
          }
          // The stub reaches around inner corners, and stops at outer ones.
          const reach = (s: number): number => (open(at(i + Math.round(tx * s), k + Math.round(tz * s))) ? 0 : 0.6);
          const [l, r] = [reach(-1), reach(1)];
          const mid = (r - l) / 2;
          if (!plain || !land.open) out.put('curb', ex + tx * mid, Math.max(level, mine), ez + tz * mid, inward, [0, Math.max(level, mine), 0, 0], NONE, (CELL + l + r) / CELL);
          continue;
        }
        // Steps between levels: their faces belong to the higher side and look at the lower one.
        const theirs = rim(p, n, (dir + 2) % 4);
        if (theirs > mine + 0.1) {
          const steep = theirs - mine;
          if (kind === PIT && land.pit === 'abyss') out.put('brink', ex, theirs, ez, inward, [0, theirs - 9, 0, 0], NONE);
          else if (kind === PIT && !lava) {
            out.put('skirt', ex, foot, ez, inward, [0, foot, 0, 1], [theirs - 0.3, theirs - 0.3, theirs - 0.3, theirs - 0.3]);
            out.put('ledge', ex, theirs - RISE, ez, inward, [0, theirs - RISE, 0, 0], NONE);
          } else if (look.skins.front && steep > 2 * RISE - 0.1) {
            // A low house with a door, or a tower: that one has two storeys of windows, and nobody gets in down here.
            const tower = steep > 2 * RISE + 0.1;
            const shape = tower ? 1 : 4 + (pick(i, k, dir + 50) < 0.4 ? 0 : 1);
            const tall = steep / (tower ? 6 : LOW);
            out.put('front', ex, mine, ez, inward, [0, mine, 0, shape], SHUT, 1, tall);
            dressed(out, ex, mine, ez, inward, shape, tall, bare);
          }
          else for (let y = mine; y < theirs - 0.1; y += RISE) out.put('ledge', ex, y, ez, inward, [0, y, 0, 0], [y === mine ? 1 : 0, 0, 0, 0]);
        }
        // The side of a bridge.
        if (kind === FLOOR && p.kind[n] === PIT && p.room[c]! < 0 && land.rim !== 'grove' && land.rim !== 'cliff') out.put('parapet', ex, level, ez, inward + Math.PI, [0, level, 0, 0], SHUT);

        const under = landOf(p, n);
        const both = covered && (!under.open || roofed(p, n));
        if (mouth(c, n)) {
          const step = rim(p, n, (dir + 2) % 4);
          const beside = (s: number): boolean => {
            const [a, b] = [i + Math.round(tx * s), k + Math.round(tz * s)];
            return mouth(at(a, b), at(a + nx, b + nz));
          };
          let before = 0;
          while (beside(-before - 1)) before++;
          let after = 0;
          while (beside(after + 1)) after++;
          if (!both && !lid(n) && !covered) {
            // Under the sky only the arch itself has stayed, and not always all of it.
            if (land.overhead.includes('arch') && p.kind[c] !== PIT && (before === 0 || after === 0) && before + after > 0) ruin(out, ex, step, ez, before ? inward + Math.PI : inward, before + after + 1, pick(i, k, 31));
            continue;
          }
          if (covered && !both) continue;
          const top = covered ? high : Math.max(step + 7.8, p.high[n]! + CROWN + 0.1);
          const tall = top - step + (land.rim === 'cliff' ? 1.8 : 0);
          const first = before % 2 === 0;
          // Through a high arch one would look over the ceiling behind it.
          if (covered && top - p.high[n]! > 1) out.put('lintel', ex + nx * 0.5, p.high[n]! - 0.3, ez + nz * 0.5, inward, [0, step, 0, 0], NONE, 1, top - p.high[n]! + 0.8);
          if (first ? after > 0 : true) out.put('arch', ex, step, ez, first ? inward : inward + Math.PI, [tall, step, 0, 0], SHUT);
          else if (!covered) out.put('lintel', ex, p.high[n]! - 0.4, ez, inward, [0, step, 0, 0], NONE, 1, Math.max(0.4, top - p.high[n]! + 0.4));
          else out.put('lintel', ex, p.high[n]!, ez, inward, [0, step, 0, 0], NONE, 1, Math.max(0.1, high - p.high[n]! + 1.5));
        } else if (both && p.high[c]! > p.high[n]! + 0.3) {
          // A corridor whose vault steps up along a ramp.
          out.put('lintel', ex, p.high[n]!, ez, inward, [0, mine, 0, 0], NONE, 1, p.high[c]! - p.high[n]! + CROWN + 0.04);
        }
      }
      // The hill a tunnel goes through.
      if (land.open && covered) {
        const e = [rims.corner(i, k), rims.corner(i + 1, k), rims.corner(i, k + 1), rims.corner(i + 1, k + 1)];
        const t = e.map((q) => Math.max(rims.tall[q]!, p.high[c]! + 1.6));
        out.ground('bank', x, z, t, e.map((q) => rims.rough[q]!), 1);

      }
    }
}

/** What people have hung on the front of a house: doors, shutters, and in blind arches the colours of the city. */
function dressed(out: Stones, x: number, y: number, z: number, turn: number, shape: number, high: number, bare: boolean): void {
  const [tx, tz, nx, nz] = [Math.cos(turn), -Math.sin(turn), Math.sin(turn), Math.cos(turn)];
  const g = (n: number): number => pick(Math.round(x), Math.round(z), n + 300 + shape);
  const put = (part: 'leaf' | 'k-banner' | 'k-rod', a: number, up: number, off: number, cell: number, own: number, sx = 1, sy = 1, sz = 1): void => out.put(part, x + tx * a + nx * off, y + up, z + tz * a + nz * off, turn, [cell, y, own, 0], NONE, sx, sy, sz);
  for (const [a, b, c, d] of FRONT_DOORS[shape] ?? []) put('leaf', (a + b) / 2, c * high, -0.3 + THICK / 2, DOORS[Math.floor(g(1) * DOORS.length)]!, g(2), b - a, (d - c) * high);
  if (bare) return;
  // Whoever lives there has painted all of them alike. A house is some three fronts wide.
  const paint = SHUTTERS[Math.floor(pick(Math.floor(x / 12), Math.floor(z / 12), 311) * SHUTTERS.length)]!;
  (FRONT_WINDOWS[shape] ?? []).forEach(([a, b, c, d], n) => {
    const [w, tall] = [b - a, (d - c) * high - 0.02];
    // One hangs open beside the window, the other one is shut, and now and then it is gone.
    put('leaf', b + 0.045 + w * 0.24, c * high + 0.01, 0.085, paint, g(3 + n), w * 0.5, tall);
    if (g(7 + n) < 0.72) put('leaf', a + w * 0.24, c * high + 0.01, -0.095, paint, g(11 + n), w * 0.47, tall);
  });
  if (shape !== BLIND.shape || g(15) > 0.6) return;
  const s = Math.min(1, high);
  const cell = Math.floor(pick(Math.floor(x / 20), Math.floor(z / 20), 312) * 8);
  for (const part of ['k-rod', 'k-banner'] as const) put(part, 0, BLIND.y * high, -0.14, cell, g(16), s, s, s);
}

/** What the years have left on the ground: ash in corners, rime where it is cold, cracks where something heavy fell. */
function litter(p: Place, out: Stones, i: number, k: number, x: number, z: number, level: number, edge: readonly number[], much: number, cold: boolean): void {
  const luck = pick(i, k, 5);
  const near = edge.reduce((a, b) => a + b, 0);
  const boss = p.rooms[p.room[k * p.w + i]!]?.kind === 'boss';
  if (luck >= (0.34 + near * 0.2) * much) return;
  const what = pick(i, k, 6) < (boss ? 0.75 : 0.42) ? 'crack' : cold ? 'frost' : pick(i, k, 7) < 0.66 ? 'ash' : 'puddle';
  const t = pick(i, k, 8) * 6.283;
  const [co, si] = [Math.cos(t), Math.sin(t)];
  const off = (q: number) => (pick(i, k, q) - 0.5) * 1.3;
  const cell = STAINS[what][Math.floor(pick(i, k, 11) * STAINS[what].length)]!;
  out.stain(cell, [x + off(9), level + 0.012, z + off(10)], [co, 0, si], [0, 1, 0], [-si, 0, co], 1.9 + pick(i, k, 12) * 1.4, level, what === 'ash' ? 0.55 : 0.85);
}

/** An arch without a wall: two halves on their jambs. Where the way is three cells wide they do not reach each other any more. */
function ruin(out: Stones, x: number, y: number, z: number, turn: number, wide: number, luck: number): void {
  const [tx, tz] = [Math.cos(turn), -Math.sin(turn)];
  const broken = wide !== 2 || luck < 0.3;
  out.put('bow', x, y + 3, z, turn, [0, y, 0, broken ? 1 : 0], NONE);
  out.put('column', x - tx * 2.2, y, z - tz * 2.2, turn, [0, y, 0, 1], NONE);
}

/* ------------------------------------------------------------ where nobody can go */

function* beyond(p: Place, out: Stones, rims: Rims, o: Rich): Slices {
  /** Watchtowers on the heights, far from each other. */
  const towers: { x: number; z: number }[] = [];
  const far = (x: number, y: number, z: number, size: number, foot = y): void => {
    if (pick(x, z, 64) > 0.09 || towers.length > 2 || towers.some((q) => Math.hypot(q.x - x, q.z - z) < 46)) return;
    towers.push({ x, z });
    out.put('k-tower', x, y, z, 0, [0, foot, 0, 0], NONE, size, size, size);
  };
  /** The foot of what stands on land that is not there from above: it goes with it. */
  const DOWN = 99;
  /** A town by the sea is seen from the shore on the other side, too. */
  const sea = [0, 1].some((n) => (n ? p.from !== null && BiomeRegistry[p.from].nature.shore : BiomeRegistry[p.biome].nature.shore));
  let work = 0;
  for (let k = -PAD; k < p.d + PAD; k++)
    for (let i = -PAD; i < p.w + PAD; i++) {
      const c = rims.at(i, k);
      const ring = rims.ring[c]!;
      const style = rims.style[c]!;
      if (!ring || style === NOTHING) continue;
      if (++work % 40 === 0) yield;
      out.zone = p.from && rims.zone[c] === 1 ? 1 : 0;
      const id = out.zone ? p.from! : p.biome;
      const look = LOOKS[id];
      const [x, z] = [(i + 0.5) * CELL, (k + 0.5) * CELL];
      const base = rims.base[c]!;
      if (style === SEA) continue;
      if (style === HOUSE) {
        const top = rims.top[c]!;
        const flags = [0, 1, 2, 3].map((dir) => {
          const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
          const n = rims.at(a, b);
          const house = !isOpen(p, a, b) && n >= 0 && rims.style[n] === HOUSE;
          const theirs = house ? rims.top[n]! : -99;
          // Its own wall above the roofs beside it. Where there is none it goes down into the water, or into the ground of whatever lies there: from a terrace one also sees the backs of houses.
          const beside = (s: number): number => beyondAt(p, x + DX[dir]! * 2.3 + DZ[dir]! * s, z + DZ[dir]! * 2.3 + DX[dir]! * s) || base;
          const low = house ? theirs : isOpen(p, a, b) ? NaN : sea ? base - 3.5 : Math.min(base, beside(-1.8), beside(0), beside(1.8)) - 0.5;
          // Over the wall of a tunnel. It stands a little behind it.
          if (isOpen(p, a, b) && roofed(p, b * p.w + a) && top > base + CAP + 0.5) out.put('front', x + DX[dir]! * 1.5, base + CAP - 0.5, z + DZ[dir]! * 1.5, face(DX[dir]!, DZ[dir]!), [0, base, 0, 6], [0, 0, 0, 0], 1, (top - base - CAP + 0.5) / 6);
          if (top > low + 0.3) out.put('front', x + DX[dir]! * 2, low - 0.2, z + DZ[dir]! * 2, face(DX[dir]!, DZ[dir]!), [0, base, 0, 6], [0, 0, 0, 0], 1, (top - low + 0.2) / 6);
          return theirs < top - 0.3 ? 1 : 0;
        });
        // Tiled roofs run along x: their rows go on from one cell to the next.
        const g = pick(Math.floor(i / 3), k, 61);
        if (g < 0.8) {
          out.put('roof', x, top - 0.12, z, 0, [0, base, 0, 0], [0, 0, 0, 0]);
          out.put(g < 0.12 ? 'k-gable-broken' : 'k-gable', x, top, z, pick(i, k, 62) < 0.5 ? 0 : Math.PI, [0, base, 0, 0], NONE);
        } else out.put('roof', x, top, z, 0, [0, base, 0, 0], flags);
        if (ring > 2) far(x, top - 1, z, 0.9);
        continue;
      }
      const e = [rims.corner(i, k), rims.corner(i + 1, k), rims.corner(i, k + 1), rims.corner(i + 1, k + 1)];
      out.ground('bank', x, z, e.map((q) => rims.tall[q]!), e.map((q) => rims.rough[q]!), 0);
      const grow = (n: number): { x: number; z: number; y: number } => {
        const [a, b] = [(i + 0.12 + 0.76 * pick(i, k, n)) * CELL, (k + 0.12 + 0.76 * pick(i, k, n + 1)) * CELL];
        return { x: a, z: b, y: rims.ground(a, b) - 0.12 };
      };
      const { flora } = look;
      if (ring < 3 && pick(i, k, 45) < 0.32 * (0.4 + 0.6 * o.much) && (style === CLIFF || look.flora?.kind !== 'fungi')) {
        const q = grow(46);
        const s = 0.5 + pick(i, k, 48) * 1.1;
        // Only where there is land below all of it, and none at the brink of a cliff: those hung in the air.
        const under = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([u, v]) => beyondAt(p, q.x + u! * 1.3 * s, q.z + v! * 1.3 * s));
        const low = Math.min(...under);
        if (Math.max(...under) - low < 1.2 && !aloftAt(p, q.x, q.z)) out.put('boulder', q.x, low - 0.15, q.z, pick(i, k, 49) * 6.28, [0, low, 0, 0], NONE, s * 1.2, s, s);
      }
      // Something of the pillars of the land also stands where nobody gets to.
      if (ring > 2 && id !== 'fungal' && Number.isFinite(beyondAt(p, x, z))) far(x, rims.ground(x, z) - 0.8, z, 0.85, rims.ground(x, z) - 0.8 - (aloftAt(p, x, z) ? DOWN : 0));
      const { pillar } = BiomeRegistry[id];
      if (style === CLIFF && ring === 2 && (pillar === 'stack' || pillar === 'spire') && pick(i, k, 50) < 0.3) {
        const q = grow(51);
        const s = 0.8 + pick(i, k, 53) * 0.8;
        out.put(pillar, q.x, q.y - 0.4, q.z, pick(i, k, 54) * 6.28, [0, q.y - DOWN, 0, 0], NONE, s, s, s);
      }
      if (flora?.kind === 'fungi' && ring === 1 && pick(i, k, 55) < 0.4 * o.much) {
        const q = grow(56);
        out.put('glowcap', q.x, base - 0.05, q.z, pick(i, k, 58) * 6.28, [0, base, pick(i, k, 59), 0], NONE, 0.9, 0.9, 0.9);
      }
    }
}

/** Only where the grown ones have not come. */
function tree(out: Stones, x: number, y: number, z: number, size: number, turn: number, goes: 0 | 1): void {
  const own = pick(x * 3.1, z * 2.7, 1);
  const tint = 0.78 + own * 0.44;
  out.put('trunk', x, y, z, turn, [0, y, 0, 0], [1, 0, goes ? 0 : 1, 0], size, size, size);
  out.put('crown', x, y, z, turn, [0.012, y, goes, 0], [tint * (1 + (own - 0.5) * 0.16), tint, tint * (1 - (own - 0.5) * 0.2), own], size, size, size);
}
/* ------------------------------------------------------------ what stands in a place */

function* things(p: Place, out: Stones, rims: Rims, o: Rich): Slices {
  const zoneAt = (x: number, z: number): number => (out.zone = p.from && p.zone[cellAt(p, x, z)] === 1 ? 1 : 0);
  const landAt = (x: number, z: number): Look => LOOKS[zoneAt(x, z) ? p.from! : p.biome];

  for (const l of p.lamps) {
    landAt(l.x, l.z);
    if (l.kind === 'brazier') out.stain(STAINS.soot[Math.floor(l.x) % 4]!, [l.x, l.y - 1.28, l.z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 3.1, l.y - 1.3, 0.8);
    if (l.kind !== 'torch') continue;
    // Soot above a flame.
    const [nx, nz] = [Math.cos(l.turn ?? 0), Math.sin(l.turn ?? 0)];
    const [i, k] = [Math.round((l.x - nx * 0.12) / (CELL / 2)) * (CELL / 2), Math.round((l.z - nz * 0.12) / (CELL / 2)) * (CELL / 2)];
    const [wx, wz] = Math.abs(nx) > 0.5 ? [i, l.z] : [l.x, k];
    out.stain(STAINS.torch[0], [wx + nx * 0.03, l.y + 0.75, wz + nz * 0.03], [nz, 0, -nx], [nx, 0, nz], [0, -1, 0], 2, l.y - 2.8, 0.72, 1);
    out.put('sconce', l.x + nx * 0.2, l.y - 0.12, l.z + nz * 0.2, Math.PI / 2 - (l.turn ?? 0), [0, l.y - 2.6, 0, 0], NONE);
  }
  yield;
  for (const q of p.decor) stand(p, out, q, landAt(q.x, q.z), rims);
  yield;
  spans(p, out);
  yield;

  p.gears.forEach((q) => {
    zoneAt(q.x, q.z);
    out.put('gear', q.x, q.y + 0.005, q.z, 0, [q.spin, q.y, 0, 0], NONE, q.r, 1, q.r);
  });
  for (const q of p.steams) {
    zoneAt(q.x, q.z);
    out.put('grate', q.x, q.y, q.z, pick(q.x, q.z, 1) * 6.28, [0, q.y, 0, 0], NONE);
  }
  p.pads.forEach((q, n) => {
    if (q.look !== 'cap') return void out.caps.push({ zone: 0, at: -1 });
    const zone = zoneAt(q.x, q.z);
    out.caps.push({ zone, at: out.count('pad') });
    out.put('pad', q.x, q.y, q.z, n * 2.1, [-99, q.y, pick(q.x, q.z, 2), 0], NONE);
  });
  p.pods.forEach((q, n) => {
    const zone = zoneAt(q.x, q.z);
    const from = out.count('pod');
    out.put('pod', q.x, q.y, q.z, n * 1.9, [0, q.y, 0.9, 0], NONE, 1.1, 1.1, 1.1);
    out.pods.push([{ zone, part: 'pod', from, to: out.count('pod') }]);
  });
  for (const q of p.low) {
    zoneAt(q.x, q.z);
    out.put('eddy', q.x, q.y, q.z, 0, [q.r, q.y, pick(q.x, q.z, 4) * 50, 0], NONE);
  }
  if (p.shrine) {
    zoneAt(p.shrine.x, p.shrine.z);
    if (!p.decor.some((q) => q.kind === 'shrine')) out.put('shrine', p.shrine.x, p.shrine.y, p.shrine.z, Math.PI / 4, [0, p.shrine.y, 0.1, 0], SHUT);
  }
  yield* pebbles(p, out, o);
}

function stand(p: Place, out: Stones, q: Decor, look: Look, rims: Rims): void {
  const { x, y, z, turn, size: s } = q;
  const lit = pick(x, z, 7);
  const c = cellAt(p, x, z);
  switch (q.kind) {
    case 'column': {
      const land = landOf(p, c);
      if (land.open && !roofed(p, c)) out.put('column', x, y, z, turn, [0, y, 0, 0], NONE);
      else {
        const e = Math.min(p.d - 1, Math.floor(z / CELL)) * p.w + Math.min(p.w - 1, Math.floor(x / CELL));
        out.put('pier', x, y, z, turn, [p.high[e]! + (p.room[e]! >= 0 ? look.lift : 0) - y + 0.35, y, 0, 0], SHUT);
      }
      return;
    }
    case 'trunk':
      return tree(out, x, y - 0.05, z, s, turn, 1);
    case 'log':
      return out.put('log', x, y, z, turn, [0, y, 0, 0], NONE, s, s, s);
    case 'boulder':
      return out.put('boulder', x, y, z, turn, [0, y, 0, 0], [0.6, 0, 0, 0], STANDS.boulder.r * s * 1.05, STANDS.boulder.y * s, STANDS.boulder.r * s * 1.05);
    case 'stack':
    case 'spire':
    case 'obelisk':
    case 'boiler':
    case 'shroom':
      return out.put(q.kind, x, y, z, turn, [0, y, lit, 0], [0.7, 0, 0, 0], s, s, s);
    case 'lantern':
      return out.put('lantern', x, y, z, turn, [0, y, 0, 0], NONE, s, s, s);
    case 'glowcap':
    case 'crystal':
      return out.put(q.kind, x, y, z, turn, [0, y, lit, 0], NONE, s, s, s);
    case 'shrine':
      return out.put('shrine', x, y, z, turn || Math.PI / 4, [0, y, 0.1, 0], SHUT);
  }
  void rims;
}

/** Columns that stand in a row in the open carry what is left of an arcade. */
function spans(p: Place, out: Stones): void {
  const list = p.decor.filter((q) => {
    const c = cellAt(p, q.x, q.z);
    return q.kind === 'column' && c >= 0 && landOf(p, c).open && !roofed(p, c);
  });
  for (const a of list)
    for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
      const b = list.filter((q) => Math.abs(q.y - a.y) < 0.1 && (dx ? Math.abs(q.z - a.z) < 0.1 && q.x > a.x : Math.abs(q.x - a.x) < 0.1 && q.z > a.z)).sort((q, r) => (dx ? q.x - r.x : q.z - r.z))[0];
      if (!b) continue;
      const far = dx ? b.x - a.x : b.z - a.z;
      if (far > 13) continue;
      const c = cellAt(p, a.x, a.z);
      out.zone = p.from && p.zone[c] === 1 ? 1 : 0;
      const broken = far > 9 || pick(a.x, a.z, 3) < 0.3 ? 1 : 0;
      const turn = dx ? 0 : -Math.PI / 2;
      // Each half is four metres long and begins at the middle of a column.
      out.put('bow', a.x + dx * 2, a.y + COLUMN, a.z + dz * 2, turn, [0, a.y, 0, broken], NONE);
      out.put('bow', b.x - dx * 2, b.y + COLUMN, b.z - dz * 2, turn + Math.PI, [0, b.y, 0, broken], NONE);
    }
}

/** Small stones. Whatever grows is in stage/grove. */
function* pebbles(p: Place, out: Stones, o: Rich): Slices {
  for (let k = 0; k < p.d; k++)
    for (let i = 0; i < p.w; i++) {
      if (!i && k % 6 === 5) yield;
      const c = k * p.w + i;
      if (p.kind[c] !== FLOOR) continue;
      const land = landOf(p, c);
      if (land.kin === 'halls' || land.rim === 'abyss') continue;
      const near = [0, 1, 2, 3].filter((dir) => !isOpen(p, i + DX[dir]!, k + DZ[dir]!) || p.level[(k + DZ[dir]!) * p.w + i + DX[dir]!]! > p.level[c]!);
      if (pick(i, k, 110) >= (0.16 + near.length * 0.14) * (0.3 + 0.7 * o.much)) continue;
      out.zone = p.from && p.zone[c] === 1 ? 1 : 0;
      let [u, v] = [pick(i, k, 111) - 0.5, pick(i, k, 112) - 0.5];
      const dir = near[Math.floor(pick(i, k, 113) * near.length)];
      if (dir !== undefined && pick(i, k, 114) < 0.7) [u, v] = DX[dir] ? [DX[dir]! * (0.36 + 0.1 * pick(i, k, 115)), v] : [u, DZ[dir]! * (0.36 + 0.1 * pick(i, k, 115))];
      const [x, z] = [(i + 0.5 + u * 0.96) * CELL, (k + 0.5 + v * 0.96) * CELL];
      const y = floorAt(p, x, z);
      if (!Number.isFinite(y)) continue;
      const s = 0.1 + pick(i, k, 116) ** 2 * 0.24;
      out.put('boulder', x, y - 0.02, z, pick(i, k, 117) * 6.28, [0, y, 0, 0], NONE, s * 1.3, s, s);
    }
}

/* ------------------------------------------------------------ water */

function waters(p: Place, out: Stones, rims: Rims): void {
  const wet = new Map<number, number>();
  const tile = (i: number, k: number, y: number, deep: number, round: 0 | 1, sea: 0 | 1, edge: readonly number[]) => out.put('water', (i + 0.5) * CELL, y, (k + 0.5) * CELL, 0, [deep, y, round, sea], edge);
  for (const w of p.water) {
    const [rx, rz] = w.r ? [w.r + 0.8, w.r + 0.8] : [w.w / 2 - 0.1, w.d / 2 - 0.1];
    for (let k = Math.floor((w.z - rz) / CELL); k <= Math.floor((w.z + rz) / CELL); k++)
      for (let i = Math.floor((w.x - rx) / CELL); i <= Math.floor((w.x + rx) / CELL); i++) {
        const c = k * p.w + i;
        if (!isOpen(p, i, k) || (p.kind[c] !== FLOOR && p.kind[c] !== RAMP) || Math.abs(p.level[c]! * RISE - w.y) > 0.3) continue;
        // A round one gives way to a room under water.
        if (wet.get(c) === 0 || (wet.get(c) === 1 && w.r)) continue;
        wet.set(c, w.r ? 1 : 0);
      }
  }
  /** Water that lies deeper, in pits. */
  const sunk = (i: number, k: number): boolean => isOpen(p, i, k) && p.kind[k * p.w + i] === PIT && landOf(p, k * p.w + i).pit === 'deep';
  const shallow = (i: number, k: number): boolean => isOpen(p, i, k) && wet.has(k * p.w + i);
  for (const [c, round] of wet) {
    const [i, k] = [c % p.w, Math.floor(c / p.w)];
    out.zone = p.from && p.zone[c] === 1 ? 1 : 0;
    const y = p.level[c]! * RISE;
    const edge = [0, 1, 2, 3].map((dir) => {
      const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
      if (!isOpen(p, a, b)) return rims.style[rims.at(a, b)] === GROVE ? 2 : 1;
      if (shallow(a, b)) return 0;
      const n = b * p.w + a;
      return p.kind[n] === PIT ? 0 : p.level[n]! > p.level[c]! ? 1 : 2;
    });
    tile(i, k, y + ANKLE, ANKLE, round as 0 | 1, 0, edge);
  }
  for (let k = -PAD; k < p.d + PAD; k++)
    for (let i = -PAD; i < p.w + PAD; i++) {
      const e = rims.at(i, k);
      const sea = rims.style[e] === SEA && rims.ring[e]! > 0;
      if (!sea && !sunk(i, k)) continue;
      const c = k * p.w + i;
      out.zone = p.from && (sea ? rims.zone[e] : p.zone[c]) === 1 ? 1 : 0;
      const level = sea ? rims.base[e]! : p.level[c]! * RISE;
      // Where it joins shallow water it is one with it.
      const joins = sea || p.sea >= 0 || [0, 1, 2, 3].some((dir) => shallow(i + DX[dir]!, k + DZ[dir]!));
      tile(i, k, level + (joins ? ANKLE : -SUNK), 2.6, 0, 1, NONE);
    }
  // A line of foam around whatever stands in it.
  for (const q of p.posts) {
    const c = cellAt(p, q.x, q.z);
    if (c < 0 || !wet.has(c)) continue;
    const y = floorAt(p, q.x, q.z);
    if (wet.get(c) === 1 && !p.water.some((w) => w.r && Math.hypot(w.x - q.x, w.z - q.z) < w.r - 0.4)) continue;
    out.zone = p.from && p.zone[c] === 1 ? 1 : 0;
    const size = q.r + 0.6;
    out.put('foam', q.x, y + ANKLE + 0.008, q.z, 0, [size, y, q.r, pick(q.x, q.z, 2) * 6], NONE, size * 2, 1, size * 2);
  }
}
