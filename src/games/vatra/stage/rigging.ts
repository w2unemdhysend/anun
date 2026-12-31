import { EACH } from './build';
import type { Moved } from './moved';
import { SPRITE } from './glsl-fx';
import { HUE, ROCK, type Rgb } from './signs';
import type { Scene } from './scene';
import { MOVES } from '../rendering/kit';
import { bowlOf, isDown } from '../realm/masonry';
import type { Realm } from '../realm/realm';
import { BiomeRegistry } from '../world/biomes/registry';
import { cellAt, floorAt } from '../world/ground';
import { beyondAt, covered } from '../world/beyond';
import { rockAt } from '../world/outline';
import { VOID, type Hanging, type Lift, type Place, type Secret } from '../world/plan';
import { PANEL, TORN } from './sheetPlan';
import { courses } from '../art/orders';
import type { Kit, Piece } from '../art/plan';

/**
 * What hangs on chains and what gives way: bowls of fire under a vault, the chain that somebody lets down from a high spot, the cracked panel before
 * a hidden room, and the pale edges that say where one gets up. The rules are in realm/masonry.ts, here is only how it looks. The iron and the stone are
 * parts like all others (rendering/kit.ts); before every picture they are told where they are now.
 */
const { sin, cos, min, max, abs, hypot, random, atan2, sqrt } = Math;

/** From the coals of a bowl to the ring that its three chains end in, and how long a piece of chain is. */
const RING = 1;
const LINK = 2;
/** Nobody sees that a bowl swings from farther away. */
const SEEN = 46;
/** How far a crane reaches over the edge, and how high its hook is. */
const [OUT, HOOK] = [0.78, 1.54] as const;
/** A weight hangs so high over the ground that a hand gets hold of it, and it needs so long to get there. */
const [GRAB, FALLS] = [2.15, 0.55] as const;
/** How high the mouth of a hidden room is: as high as the first cornice. */
const LINTEL = 3.77;
const DUST: Rgb = [0.13, 0.125, 0.115];

/** One piece of iron or stone that may be somewhere else in the next picture. */
type Joint =
  | { what: 'bowl' | 'torn'; q: Hanging; i: number }
  | { what: 'link'; q: Hanging; i: number; n: number; of: number }
  | { what: 'coil' | 'weight'; l: Lift; i: number }
  | { what: 'fall'; l: Lift; i: number; n: number; of: number }
  | { what: 'shut' | 'open'; s: Secret };
interface Rig {
  pieces: Piece[];
  /** For every kit and zone, in the order in which their pieces are in the list. */
  joints: Map<string, Joint[]>;
}
const rigs = new WeakMap<Place, Rig>();

/** Which stone stands before a hidden room in this land. */
const shuts = (land: string, rim: string): Kit => (land === 'crypts' || land === 'catacombs' || land === 'nave' ? 'shutpanel' : rim === 'cliff' ? 'rockdoor' : 'shutdoor');

function rigOf(p: Place): Rig {
  const old = rigs.get(p);
  if (old) return old;
  const r: Rig = { pieces: [], joints: new Map() };
  const zoneOf = (x: number, z: number): 0 | 1 => (p.from && p.zone[cellAt(p, x, z)] ? 1 : 0);
  const add = (q: Piece, j?: Joint): void => {
    r.pieces.push(q);
    if (!j) return;
    const name = `${q.kit}${q.zone}`;
    const list = r.joints.get(name);
    if (list) list.push(j);
    else r.joints.set(name, [j]);
  };
  p.hangings.forEach((q, i) => {
    const [zone, f] = [zoneOf(q.x, q.z), floorAt(p, q.x, q.z)];
    const foot = Number.isFinite(f) ? f : q.y - 5;
    const at = { x: q.x, z: q.z, turn: spin(q), zone, foot };
    add({ ...at, kit: 'bowl', y: q.y }, { what: 'bowl', q, i });
    const of = max(1, Math.round((q.top - q.y - RING) / LINK));
    for (let n = 0; n < of; n++) add({ ...at, kit: 'chain', y: q.top }, { what: 'link', q, i, n, of });
    add({ ...at, kit: 'bowl-torn', y: foot }, { what: 'torn', q, i });
  });
  p.lifts.forEach((l, i) => {
    const [ux, uz] = wayOf(l);
    const zone = zoneOf(l.x, l.z);
    const at = { x: l.x + ux * OUT, y: l.to.y - 0.02, z: l.z + uz * OUT, turn: atan2(-ux, -uz), zone };
    add({ ...at, kit: 'crane' });
    // Rolled up beside the foot of the crane.
    add({ ...at, kit: 'coil', x: at.x + ux * 0.55 + uz * 0.98, z: at.z + uz * 0.55 - ux * 0.98 }, { what: 'coil', l, i });
    const of = max(1, Math.round((l.to.y + HOOK - l.y - GRAB) / LINK));
    const hook = { x: l.x, y: l.to.y + HOOK, z: l.z, turn: at.turn, zone, foot: l.y };
    for (let n = 0; n < of; n++) add({ ...hook, kit: 'chain' }, { what: 'fall', l, i, n, of });
    add({ ...hook, kit: 'weight' }, { what: 'weight', l, i });
  });
  for (const s of p.secrets) {
    const zone = zoneOf(s.x + sin(s.turn), s.z + cos(s.turn));
    const land = BiomeRegistry[zone ? p.from! : p.biome];
    const kit = shuts(land.id, land.rim);
    const own = abs(sin(s.x * 7.1 + s.z * 3.3));
    const [nx, nz] = [sin(s.turn), cos(s.turn)];
    const c = cellAt(p, s.x + nx, s.z + nz);
    const f = floorAt(p, s.x + nx, s.z + nz);
    const y = Number.isFinite(f) ? f : s.y;
    const size = kit === 'shutpanel' ? 1.82 / PANEL.wide : 1.04;
    const out = kit === 'shutpanel' ? 0.08 : 0.03;
    const rock = rockAt(p, max(0, c), s.x + nx * 0.5, s.z + nz * 0.5) === 1;
    // The front of a house has a mouth as well, a little higher or lower than that: there it stands behind the plaster.
    const [behind, sy] = land.rim === 'houses' ? [0.13, 1.25] : [0, 1];
    add({ kit: rock ? 'crag' : 'slab', x: s.x - nx * behind, y: y - 0.05, z: s.z - nz * behind, turn: s.turn, zone, foot: y, sy }, { what: 'shut', s });
    // Under a vault the wall goes on over the mouth, also when it is open, and what runs along the wall runs over it.
    // Behind the front of a house nobody else has built a room.
    if (land.rim === 'houses') add({ kit: 'nook', x: s.x, y: y - 0.05, z: s.z, turn: s.turn, zone, foot: y, sz: s.cells.length });
    else if (c >= 0 && covered(p, c) && rock) {
      // Rock as well, as high as it takes.
      const [from, all] = [y + 3.9, p.high[c]! + 4.4 - y - 3.9];
      const n = max(1, Math.round(all / 5.2));
      for (let i = 0; i < n; i++) add({ kit: 'brow', x: s.x, y: from + (i * all) / n, z: s.z, turn: s.turn, zone, foot: y, sy: all / n / 5.2, up: 2 });
    } else if (rock) {
      // Under the sky the rock is as high as the land behind it.
      const high = beyondAt(p, s.x - nx * 5.5, s.z - nz * 5.5) - y - 3.9;
      if (high > 0.4) add({ kit: 'brow', x: s.x, y: y + 3.9, z: s.z, turn: s.turn, zone, foot: y, sy: min(1.4, high / 5.2 + 0.05), up: 1 });
    } else if (c >= 0 && covered(p, c)) {
      for (const q of courses(s.x - nx * 0.05, y + LINTEL, s.z - nz * 0.05, s.turn, 3.6, p.high[c]! + 4.4 - y - LINTEL)) add({ ...q, zone, foot: y, up: 2 });
      if (p.upper.some((b) => cos(b.turn - s.turn) > 0.99 && hypot(b.x - s.x, b.z - s.z) < 6)) for (const t of [-1, 1]) add({ kit: 'cornice', x: s.x + nz * t * 1.02, y: y + LINTEL, z: s.z - nx * t * 1.02, turn: s.turn, zone, foot: y, sx: 1.02, up: 1 });
    }
    add({ kit, x: s.x + nx * out, y: y - 0.02, z: s.z + nz * out, turn: s.turn, zone, foot: y, cell: TORN[own < 0.5 ? 0 : 1], sx: size, sy: size, sz: size }, { what: 'shut', s });
    // What is left of the wall lies on both sides of the hole, small enough to be stepped over.
    for (const [t, d, k] of [[-1.15, 0.3, 0.42], [1.2, 0.45, 0.36], [-0.9, 1.25, 0.2]] as const)
      add({ kit: 'remains', x: s.x + nz * t + nx * d, y: y - 0.03, z: s.z - nx * t + nz * d, turn: s.turn + t * 2 + d, zone, sx: k, sy: k * 0.62, sz: k }, { what: 'open', s });
  }
  for (const c of p.cues) {
    if (c.kind !== 'chip') continue;
    const [nx, nz] = [sin(c.turn), cos(c.turn)];
    const f = floorAt(p, c.x - nx * 0.4, c.z - nz * 0.4);
    add({ kit: 'chips', x: c.x, y: abs(f - c.y) < 0.4 ? f : c.y, z: c.z, turn: c.turn, zone: zoneOf(c.x - nx * 0.4, c.z - nz * 0.4), sx: min(1.15, max(0.5, c.wide / 2.64)) });
  }
  rigs.set(p, r);
  return r;
}
/** All of it, the way it is when nobody has touched anything. */
export const rigged = (p: Place): readonly Piece[] => rigOf(p).pieces;

/** From a chain to the edge it hangs down from. */
function wayOf(l: Lift): [number, number] {
  const [dx, dz] = [l.to.x - l.x, l.to.z - l.z];
  const d = hypot(dx, dz) || 1;
  return [dx / d, dz / d];
}
/** Which way round a bowl hangs. */
const spin = (q: Hanging): number => (q.x * 1.7 + q.z * 2.9) % 6.28;

/* ------------------------------------------------------------ where everything is now */

/** What the picture that is being made knows. */
const now = { r: null as Realm | null, moved: null as Moved | null, clock: 0, x: 0, z: 0, calm: false };
/** When something began to fall, by the clock of the picture. It starts anew with every place. */
const since = new WeakMap<object, number>();
const after = (q: object, on: boolean): number => {
  if (!on) return 99;
  let t = since.get(q);
  if (t === undefined) since.set(q, (t = now.clock));
  return now.clock - t;
};

/** How far a chain leans to both sides. It is never quite still, and it jumps when its weight is gone. */
const lean: [number, number] = [0, 0];
function leans(q: Hanging, bare: number): void {
  const [t, a, long] = [now.clock, spin(q), max(2, q.top - q.y)];
  // As long as it is, so slowly it swings.
  const w = sqrt(9.8 / long);
  const much = (now.calm ? 0.006 : 0.013) + (bare < 60 ? 0.16 * Math.exp(-bare * 0.55) : 0);
  lean[0] = much * sin(t * w + a * 3);
  lean[1] = much * 0.8 * cos(t * w * 0.97 + a * 5);
}
/** Puts something on the line that goes down from (x, y, z), `down` metres along it, turned around it. */
function hangs(all: Float32Array, o: number, x: number, y: number, z: number, down: number, turn: number, tall: number): void {
  const n = 1 / sqrt(1 + lean[0] ** 2 + lean[1] ** 2);
  const [ux, uy, uz] = [-lean[0] * n, n, -lean[1] * n];
  // Its own x, made upright to that.
  let [ax, ay, az] = [cos(turn), 0, -sin(turn)];
  const k = ax * ux + az * uz;
  [ax, ay, az] = [ax - ux * k, -uy * k, az - uz * k];
  const l = 1 / hypot(ax, ay, az);
  [ax, ay, az] = [ax * l, ay * l, az * l];
  all[o] = ax;
  all[o + 1] = ay;
  all[o + 2] = az;
  all[o + 4] = ux * tall;
  all[o + 5] = uy * tall;
  all[o + 6] = uz * tall;
  all[o + 8] = ay * uz - az * uy;
  all[o + 9] = az * ux - ax * uz;
  all[o + 10] = ax * uy - ay * ux;
  all[o + 12] = x - ux * down;
  all[o + 13] = y - uy * down;
  all[o + 14] = z - uz * down;
}
/** Whether something is there at all. */
function there(all: Float32Array, o: number, on: boolean): boolean {
  if (all[o + 15] === (on ? 1 : 0)) return false;
  all[o + 15] = on ? 1 : 0;
  return true;
}
/** How far a weight has come: 0 above, 1 below. */
const fallen = (l: Lift, down: boolean): number => (down ? min(1, (after(l, true) / FALLS) ** 2) : 0);

/** A piece of a chain that is let down, or (`of` = 0) the weight at its end. */
function drop(l: Lift, down: boolean, all: Float32Array, o: number, n: number, of: number): boolean {
  const hook = l.to.y + HOOK;
  const long = 0.3 + (hook - l.y - GRAB - 0.3) * fallen(l, down);
  const [y, tall] = of ? [hook - (long * n) / of, long / of / LINK] : [hook - long, 1];
  if (abs(all[o + 13]! - y) < 1e-3 && abs(all[o + 5]! - tall) < 1e-4) return false;
  all[o + 13] = y;
  all[o + 5] = tall;
  return true;
}

function put(p: Place, j: Joint, all: Float32Array, o: number): boolean {
  const r = now.r!;
  switch (j.what) {
    case 'bowl': {
      const b = bowlOf(r, j.i);
      const state = b?.state ?? 0;
      const changed = there(all, o, state < 2);
      if (state === 2 || hypot(j.q.x - now.x, j.q.z - now.z) > SEEN) return changed;
      if (state === 0) {
        leans(j.q, 99);
        hangs(all, o, j.q.x, j.q.top, j.q.z, j.q.top - j.q.y, spin(j.q), 1);
      } else {
        // On its way down it tips over a little.
        const t = after(j.q, true);
        lean[0] = 0.2 * t;
        lean[1] = -0.12 * t;
        hangs(all, o, j.q.x, now.moved?.falling(j.i) ?? b!.y, j.q.z, 0, spin(j.q), 1);
      }
      return true;
    }
    case 'link': {
      const state = bowlOf(r, j.i)?.state ?? 0;
      if (hypot(j.q.x - now.x, j.q.z - now.z) > SEEN) return false;
      leans(j.q, after(j.q, state > 0));
      const long = (j.q.top - j.q.y - RING + 0.04) / j.of;
      hangs(all, o, j.q.x, j.q.top, j.q.z, long * j.n, spin(j.q) + j.n * 0.9, long / LINK);
      return true;
    }
    case 'torn':
      return there(all, o, bowlOf(r, j.i)?.state === 2);
    case 'coil':
      return there(all, o, !isDown(r, j.i));
    case 'fall':
      return drop(j.l, isDown(r, j.i), all, o, j.n, j.of);
    case 'weight':
      return drop(j.l, isDown(r, j.i), all, o, 1, 0);
    case 'shut':
      return there(all, o, p.kind[j.s.shut[0]!] === VOID);
    case 'open':
      return there(all, o, p.kind[j.s.shut[0]!] !== VOID);
  }
}
for (const kit of ['bowl', 'chain', 'bowl-torn', 'coil', 'weight', 'shutpanel', 'shutdoor', 'rockdoor', 'remains', 'slab', 'crag'] as const)
  MOVES[`k-${kit}`] = (p, zone, all) => {
    if (!now.r || now.r.place !== p) return false;
    const list = rigs.get(p)?.joints.get(`${kit}${zone}`);
    if (!list) return false;
    let changed = false;
    for (let n = 0; n < list.length && (n + 1) * EACH <= all.length; n++) if (put(p, list[n]!, all, n * EACH)) changed = true;
    return changed;
  };

/* ------------------------------------------------------------ what shines and flies there */

/** Once in every picture, before the stones are drawn. */
export function rig(n: Scene, moved: Moved): void {
  const { r, fx, stage, tick } = n;
  const p = r.place;
  const h = r.hero(n.me) ?? r.heroes[0];
  [now.r, now.moved, now.clock, now.calm] = [r, moved, n.clock, n.calm];
  [now.x, now.z] = h ? [h.x, h.z] : [p.start.x, p.start.z];
  for (let i = 0; i < p.hangings.length; i++) {
    const q = p.hangings[i]!;
    if (!n.near(q, SEEN) || bowlOf(r, i)?.state) continue;
    leans(q, 99);
    const long = q.top - q.y;
    const [x, y, z] = [q.x + lean[0] * long, q.y, q.z + lean[1] * long];
    const seed = (i * 0.37) % 1;
    fx.flame(x, y - 0.06, z, 0.74, seed, 1, 1.1, null, true);
    fx.flame(x + 0.3, y - 0.06, z + 0.16, 0.5, seed + 0.4, 0.85, 1, null, true);
    fx.flame(x - 0.24, y - 0.06, z + 0.26, 0.44, seed + 0.7, 0.85, 1, null, true);
    stage.lamp(x, y + 0.5, z, 15, HUE.fire, 2.4);
    if (!tick) continue;
    if (random() < 0.3) fx.mote({ x: x + (random() - 0.5) * 0.9, y: y + 0.3, z: z + (random() - 0.5) * 0.9, vx: (random() - 0.5) * 0.4, vy: 0.8 + random() * 1.1, vz: (random() - 0.5) * 0.4, size: 0.035, life: 1.4 + random(), hue: HUE.fire, drag: 0.4 });
    // Now and then a drop of burning oil falls past whoever walks below.
    if (random() < 0.02) fx.mote({ x: x + (random() - 0.5) * 1.2, y: y - 0.45, z: z + (random() - 0.5) * 1.2, vy: 0, fall: 7, size: 0.045, life: 1.1, hue: HUE.fire, drag: 0 });
  }
  for (const c of p.cues) {
    if (c.kind !== 'light' || !n.near(c, SEEN)) continue;
    // A spark that never comes down. It says: up here somebody has been.
    const [t, a] = [n.clock * 0.7, c.x + c.z];
    const [x, y, z] = [c.x + 0.22 * sin(t + a), c.y + 0.14 * sin(t * 1.7 + a), c.z + 0.22 * cos(t * 0.8 + a)];
    fx.sprite(SPRITE.glow, x, y, z, 0.5, HUE.light, 0.5);
    fx.sprite(SPRITE.glow, x, y, z, 0.13, HUE.light, 1);
    stage.lamp(x, y, z, 7, HUE.light, 1.1);
    if (tick && random() < 0.22) fx.mote({ x: x + (random() - 0.5) * 0.3, y, z: z + (random() - 0.5) * 0.3, vx: (random() - 0.5) * 0.3, vy: 0.25 + random() * 0.4, vz: (random() - 0.5) * 0.3, size: 0.026, life: 1.6, hue: HUE.light, drag: 0.5 });
  }
  for (const s of p.secrets) {
    if (p.kind[s.shut[0]!] !== VOID || !n.near(s, 20)) continue;
    const [nx, nz] = [sin(s.turn), cos(s.turn)];
    // Light from the other side, as thin as a crack.
    const own = sin(s.x * 3.7 + s.z);
    const [x, z] = [s.x + nx * 0.16 + nz * own * 0.5, s.z + nz * 0.16 - nx * own * 0.5];
    fx.sprite(SPRITE.glow, x, s.y + 1.5 + own * 0.5, z, 0.15, HUE.light, 0.42 + 0.12 * sin(n.clock * 0.9));
    if (!tick || random() > 0.34) continue;
    // Air comes out of it, and takes dust along.
    const k = (random() - 0.5) * 1.8;
    const v = 0.35 + random() * 0.4;
    fx.mote({ x: s.x + nx * 0.14 + nz * k, y: s.y + (random() < 0.5 ? 0.12 : 0.4 + random() * 2.6), z: s.z + nz * 0.14 - nx * k, kind: SPRITE.smoke, vx: nx * v, vy: -0.05, vz: nz * v, drag: 1.1, size: 0.14, grow: 0.4, life: 1.2 + random() * 0.8, hue: DUST, a: 0.4, turn: random() * 6 });
    if (random() < 0.12) fx.debris({ x: s.x + nx * 0.16 + nz * k, y: s.y + 1 + random() * 2.4, z: s.z + nz * 0.16 - nx * k }, 1, 0.5, { x: nx, z: nz }, ROCK[p.biome], 0.045);
  }
}
