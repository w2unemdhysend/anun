import type { Realm } from '../realm/realm';
import { isBoss } from '../realm/kinds';
import type { Foe, Hero, Input } from '../realm/types';
import { floorAt } from '../world/ground';
import type { Spot } from '../world/plan';
import type { Skill } from './classes';
import type { Moves } from './moves';
import { burdenOf, overGround } from './parkour';

/** What a hero can do with the speed and the height it has won: the sure blow, the plunge, wide primers out of the air, and the end of somebody who is broken. */

/* ------------------------------------------------------------ flow */

/** Times the push of a blow that comes out of a climb, a kick, a slide or a dash. */
export const FLOW_PUSH = 1.4;

/* ------------------------------------------------------------ plunge */

/** From this height on a blow in the air becomes a plunge. */
export const HIGH = 2.2;
/** So fresh the press has to be: whoever holds the button goes on striking in the air as always. */
const FRESH = 0.2;
/** Flat distance to the aim, for those who shoot: they have to aim beneath themselves. */
const BENEATH = 2.4;
const PLUNGER = { warrior: true, reaper: true } as const;
/** What it does from the lowest height, for each metre more, and the most that height gives. */
const FALL = { dmg: 38, each: 6, most: 12, push: 520, up: 330, jar: 26 } as const;
const HEFT = { light: 0.9, medium: 1, heavy: 1.2 } as const;

/** Begins to come down, if that is what is meant. Over a pit nobody does. */
export function plunges(r: Realm, h: Hero, inp: Input): boolean {
  const { m } = h;
  if (h.grounded || h.stun > 0 || h.sure || m.climb || m.dash > 0 || m.plunge !== null || m.finish || r.dives.has(h.id)) return false;
  const near = h.cls in PLUNGER;
  const press = m.hit <= FRESH || (h.cls === 'warrior' && inp.heavy && h.cool.heavy <= 0);
  if (!press || (m.act && !m.act.done)) return false;
  if (!near && (h.aim.y > h.y - 1 || Math.hypot(h.aim.x - h.x, h.aim.z - h.z) > BENEATH)) return false;
  const high = overGround(r.place, h);
  if (!(high >= HIGH && high < 60)) return false;
  Object.assign(m, { plunge: h.y, fell: 0, hit: 9, act: null, want: 9, roll: 0, slide: 0 });
  h.thrown = 0;
  if (m.flow > 0) r.tell({ e: 'flow', by: h.id, x: h.x, y: h.y, z: h.z });
  return true;
}
/** Is down. What it does is worked out by the host. */
export function lands(r: Realm, h: Hero, from: number): void {
  const high = Math.max(0, from - h.y);
  h.m.plunge = null;
  h.m.fell = 0;
  h.wy = undefined;
  [h.vx, h.vz] = [0, 0];
  if (high < HIGH - 0.4) return;
  h.hold = 0.06;
  crash(r, h, h, high);
}
/** Everybody around is thrown away, and whatever lies on them goes off. */
export function crash(r: Realm, h: Hero, at: Spot, high: number): void {
  const b = burdenOf(h);
  const k = 1 + Math.min(FALL.most, high - HIGH) * (FALL.each / FALL.dmg);
  r.tell({ e: 'plunge', by: h.id, x: at.x, y: at.y, z: at.z, r: b.plunge, high });
  if (!r.auth) return;
  const flow = h.m.flow > 0;
  h.m.flow = 0;
  r.blast({ x: at.x, y: at.y + 0.3, z: at.z }, b.plunge, FALL.dmg * k * HEFT[h.dress.weight] * h.boon.plunge, FALL.push * b.shock, FALL.up * (0.7 + 0.3 * b.shock), 'slam', h, { det: true, flow, jar: FALL.jar * b.shock * k, quiet: true });
}

/* ------------------------------------------------------------ out of the air */

/** What primes somebody spreads on its way down: times its width for the height it is thrown from. */
export function aloft(r: Realm, h: Hero, s: Skill): { s: Skill; deep: number } {
  if (!s.ail || h.grounded) return { s, deep: 0 };
  const high = Math.min(8, overGround(r.place, h));
  if (!(high > 0.8)) return { s, deep: 0 };
  const k = 1 + Math.min(0.6, high * 0.12);
  return { s: { ...s, reach: s.reach * (s.kind === 'sweep' || s.kind === 'hook' ? k : 1), r: s.r && s.kind !== 'bolt' ? s.r * k : s.r, half: s.half && Math.min(Math.PI, s.half * k), spread: s.spread && s.spread * k }, deep: high };
}

/* ------------------------------------------------------------ the end of somebody who is broken */

export const FINISH = 0.5;
/** When the blow falls, how long nothing hurts, and how near one has to be to the skin. */
const FALLS = 0.3;
const FINISH_SAFE = FINISH + 0.35;
export const CLOSE = 2.4;
/** Two within so many seconds are a pair. */
const TOGETHER = 1.2;
/** What part of all its health somebody loses: those who are big, and the masters. The second pair of hands, and those after it. */
const LOSES = { big: [0.45, 0.45, 0.3, 0.3], boss: [0.15, 0.1, 0.05, 0.04] } as const;
/** A pair does so much more, and whoever comes late on their own does less. */
const DUO = 1.35;

/** Who has begun to end somebody since they broke: seat and time. Forgotten when they stand again. */
interface Hands {
  since: number;
  by: { seat: number; at: number }[];
}
const hands = new WeakMap<Foe, Hands>();
function handsOn(r: Realm, f: Foe): Hands {
  let it = hands.get(f);
  // Whoever breaks anew has more left of it than at the last look. A guest only knows that somebody is broken: there it is the time.
  if (!it || f.broken > it.since + 0.01 || (it.by.length && Math.abs(r.time - it.by[it.by.length - 1]!.at) > 3.7)) hands.set(f, (it = { since: f.broken, by: [] }));
  it.since = f.broken;
  return it;
}
/** Somebody broken in reach of this hero, whom they have not struck like that yet. */
export function doomed(r: Realm, h: Hero): Foe | null {
  if (h.down || h.gone || h.stun > 0 || h.m.finish || h.m.climb) return null;
  let [best, far] = [null as Foe | null, Infinity];
  for (const f of r.foes) {
    if (f.broken <= 0.05 || f.hp <= 0) continue;
    const d = Math.hypot(f.x - h.x, f.z - h.z) - f.r;
    if (d > CLOSE || d >= far || h.y > f.y + f.h + 0.6 || h.y < f.y - 1.6 || handsOn(r, f).by.some((q) => q.seat === h.id)) continue;
    [best, far] = [f, d];
  }
  return best;
}
/** Begins it. For a hero from another browser that browser says when. */
export function finishes(r: Realm, h: Hero, f: Foe): void {
  const { m } = h;
  const it = handsOn(r, f);
  const duo = it.by.some((q) => q.seat !== h.id && r.time - q.at <= TOGETHER);
  it.by.push({ seat: h.id, at: r.time });
  m.finish = { t: 0, long: FINISH, foe: f.id, duo };
  Object.assign(m, { act: null, roll: 0, dash: 0, slide: 0, plunge: null, safe: Math.max(m.safe, FINISH_SAFE), hit: 9 });
  h.wy = undefined;
  h.yaw = Math.atan2(f.z - h.z, f.x - h.x);
  // Whoever was first is one of a pair now as well.
  if (duo) for (const o of r.heroes) if (o.m.finish?.foe === f.id) o.m.finish.duo = true;
  // It does not get up before that.
  if (r.auth) f.broken = Math.max(f.broken, FINISH + 0.1);
  it.since = f.broken;
  r.tell({ e: 'finish', by: h.id, id: f.id, x: f.x, y: f.y + f.h * 0.6, z: f.z, long: FINISH, duo });
}
/** A guest hears of somebody else's hand on it: from then on the two are a pair here as well. */
export function joined(r: Realm, h: Hero, n: { id: number; duo: boolean }): void {
  const f = r.foes.find((q) => q.id === n.id);
  if (!f) return;
  if (!h.local) handsOn(r, f).by.push({ seat: h.id, at: r.time });
  if (n.duo) for (const o of r.heroes) if (o.m.finish?.foe === n.id) o.m.finish.duo = true;
}
/** `use` or a heavy blow beside somebody who is broken. */
export function ends(r: Realm, h: Hero, inp: Input): boolean {
  if (!inp.use && !(inp.heavy && h.cool.heavy <= 0 && !h.m.act)) return false;
  const f = doomed(r, h);
  if (!f) return false;
  finishes(r, h, f);
  return true;
}
/** For every hero in every step. */
export function finishing(r: Realm, h: Hero, dt: number): void {
  const c = h.m.finish;
  if (!c) return;
  const before = c.t;
  c.t += dt;
  const f = r.foes.find((q) => q.id === c.foe);
  if (h.local && f && c.t < FALLS) {
    // To where the arm reaches it.
    const [dx, dz] = [f.x - h.x, f.z - h.z];
    const d = Math.hypot(dx, dz) || 1;
    const go = Math.max(-2, Math.min(16, (d - f.r - h.r - 0.35) / Math.max(0.05, FALLS - before)));
    [h.wx, h.wz] = [(dx / d) * go, (dz / d) * go];
    [h.vx, h.vz] = [h.wx, h.wz];
    h.yaw = Math.atan2(dz, dx);
  } else if (h.local) h.wx = h.wz = 0;
  if (before < FALLS && c.t >= FALLS) {
    if (h.local) [h.vx, h.vz, h.hold] = [0, 0, 0.05];
    if (r.auth && f && f.hp > 0) blow(r, h, f, c.duo);
  }
  if (c.t >= c.long) h.m.finish = null;
}
function blow(r: Realm, h: Hero, f: Foe, duo: boolean): void {
  const n = handsOn(r, f).by.findIndex((q) => q.seat === h.id);
  const boss = isBoss(f.kind);
  const part = (boss ? LOSES.boss : LOSES.big)[Math.max(0, Math.min(3, n))]! * (duo ? DUO : 1);
  const at = { x: f.x, y: f.y + 0.5, z: f.z };
  const [dx, dz] = [Math.cos(h.yaw), Math.sin(h.yaw)];
  // Whoever has less left than that is ended.
  r.harm(f, f.hp <= f.max * (part + 0.002) ? f.hp + 1 : f.max * part, h, { how: 'crit', exact: true, heavy: true, dx, dz, push: boss ? 0 : 420, up: boss ? 0 : 180 });
  r.blast(at, 5.5 + (duo ? 1.5 : 0), 30, 760, 320, 'slam', h, { but: f.id, det: true });
}

/** Puts down whatever cannot go on when a push goes through somebody. */
export const staggers = (m: Moves): boolean => m.climb !== null || m.plunge !== null || m.slide > 0;
/** How far a body stands over the ground, for whoever asks from outside. */
export const heightOf = (r: Realm, h: Spot): number => h.y - floorAt(r.place, h.x, h.z);
