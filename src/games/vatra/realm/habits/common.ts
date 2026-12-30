import { omen } from '../../enemies/omens';
import { floorAt, kindAt, openAt, pitAt, sees, wallAt } from '../../world/ground';
import { PIT, type Place, type Spot } from '../../world/plan';
import type { Bump } from '../../physics/body';
import { FOES, flies, type Blow } from '../kinds';
import type { Harm, Realm } from '../realm';
import type { Foe, Hero } from '../types';

/**
 * What one kind does differently from everybody else. Whatever is missing goes the common way of realm/minds.ts: walk up, draw back,
 * strike, rest. Three numbers of a foe belong to its habit alone: `n` counts, `q` and `k` are seconds that run down by themselves.
 */
export interface Habit {
  /** In every step in which it can do something, whatever it is doing. True: that was all for this step. */
  always?(r: Realm, f: Foe, h: Hero, d: number, dt: number): boolean | void;
  /** Which of its blows begins now. -1: none yet. */
  picks(r: Realm, f: Foe, h: Hero, d: number): number;
  /** Where it goes until then: writes f.wx and f.wz. False: straight up to the hero, around everything that stands in the way. */
  goes?(r: Realm, f: Foe, h: Hero, d: number, dt: number): boolean;
  /** While it draws back. */
  winds?(r: Realm, f: Foe, h: Hero, b: Blow, d: number, dt: number): void;
  /** The blow falls. False: as with everybody else. */
  falls?(r: Realm, f: Foe, h: Hero, b: Blow): boolean;
  /** While the blow falls. */
  hits?(r: Realm, f: Foe, h: Hero, b: Blow, dt: number): void;
  /** The blow is over. True: something else has begun already. */
  over?(r: Realm, f: Foe, h: Hero, b: Blow): boolean;
  /** Seconds after the rest until it may strike again. */
  waits?(r: Realm, f: Foe): number;
  /** It has run into a wall by itself. True: it knows what to do. */
  bumps?(r: Realm, f: Foe, e: Extract<Bump, { what: 'wall' }>): boolean;
  /** What is left of a blow that comes from this side, 1: all of it. */
  shell?(f: Foe, front: number, o: Harm): number;
  dies?(r: Realm, f: Foe, by: Hero | null, o: Harm): void;
  /** Times how quickly it turns, while it walks and while it draws back. */
  turns?: readonly [number, number];
  /** It looks where it goes, and not at the hero. */
  ahead?: boolean;
  /** `goes` turns it as well. */
  steers?: boolean;
  /** How near it wants to come on the common way. Without a number: as near as its first blow asks for. */
  stands?: number;
  /** In a run it hits so far in front of its middle. */
  lead?: number;
  /** A run goes on for so many metres behind the hero. Without a number: always as far as it can. */
  past?: number;
  /** No push stops it in the middle of its run. */
  steady?: boolean;
}

export const change = (f: Foe, act: Foe['act'], long = 0): void => void Object.assign(f, { act, t: 0, long });
/** Between -PI and PI. */
export const wrap = (a: number): number => (a > Math.PI || a < -Math.PI ? a - 2 * Math.PI * Math.round(a / (2 * Math.PI)) : a);
export const turnTo = (f: Foe, to: number, by: number): void => {
  f.yaw += Math.max(-by, Math.min(by, wrap(to - f.yaw)));
};
/** How far to the side of its face a point is, 0 to PI. */
export const aside = (f: Foe, x: number, z: number): number => Math.abs(wrap(Math.atan2(z - f.z, x - f.x) - f.yaw));
export const apart = (a: Pick<Spot, 'x' | 'z'>, b: Pick<Spot, 'x' | 'z'>): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Whether one can simply walk there: even ground all the way. */
export function plain(p: Place, x: number, y: number, z: number, tx: number, tz: number): boolean {
  const n = Math.ceil(Math.hypot(tx - x, tz - z) / 0.8);
  let at = y;
  for (let i = 1; i <= n; i++) {
    const [a, b] = [x + ((tx - x) * i) / n, z + ((tz - z) * i) / n];
    const f = floorAt(p, a, b);
    if (f - at > 0.4 || kindAt(p, a, b) === PIT) return false;
    at = f;
  }
  return sees(p, x, y + 0.6, z, tx, at + 0.6, tz);
}
/** The same for whoever flies: only stone is in its way. */
export const clear = (r: Realm, f: Foe, x: number, y: number, z: number): boolean =>
  flies(f.kind) ? sees(r.place, f.x, Math.min(f.y, y + 1), f.z, x, y + 1, z) : plain(r.place, f.x, f.y, f.z, x, z);
/** Whether it sees the hero. Asked for every step by those who circle, so what was seen .15 s ago still holds. */
export function looks(r: Realm, f: Foe, h: Hero): boolean {
  let s = sight.get(f);
  if (!s) sight.set(f, (s = { beat: -99, who: -1, ok: false }));
  if (s.who === h.id && r.beat - s.beat < SIGHT && r.beat >= s.beat) return s.ok;
  [s.beat, s.who] = [r.beat, h.id];
  return (s.ok = sees(r.place, f.x, f.y + Math.min(1.4, f.h * 0.8), f.z, h.x, h.y + 1.1, h.z));
}
const SIGHT = 9;
const sight = new WeakMap<Foe, { beat: number; who: number; ok: boolean }>();

export function begin(r: Realm, f: Foe, h: Hero, mode: number, fury = 1, wind = FOES[f.kind].blows[mode]!.wind): void {
  if (f.act !== 'wind') r.press(f, h.id);
  f.mode = mode;
  [f.tx, f.ty, f.tz] = [h.x, h.y, h.z];
  change(f, 'wind', wind / fury);
  r.tell({ e: 'wind', id: f.id });
}

/** A step in this direction, unless there is nothing under it. Gives whether it goes there. */
export function tread(r: Realm, f: Foe, x: number, z: number, v: number): boolean {
  const far = f.r + 0.5;
  if (!flies(f.kind) && (pitAt(r.place, f.x + x * far, f.z + z * far) < 0.25 || floorAt(r.place, f.x + x * far, f.z + z * far) < f.y - 0.8)) return false;
  [f.wx, f.wz] = [x * v, z * v];
  return true;
}
/** Around the hero at a distance. Turns round where it cannot go on. Gives whether it does. */
export function circle(r: Realm, f: Foe, h: Hero, d: number, ring: number, v: number): boolean {
  const [nx, nz] = [(h.x - f.x) / d, (h.z - f.z) / d];
  const pull = Math.max(-1, Math.min(1, (d - ring) / 2.2));
  for (let go = 0; go < 2; go++) {
    let [x, z] = [-nz * f.side + nx * pull, nx * f.side + nz * pull];
    const l = Math.hypot(x, z) || 1;
    [x, z] = [x / l, z / l];
    if (wallAt(r.place, f.x + x * (f.r + 0.8), f.z + z * (f.r + 0.8)) > f.r + 0.15 && tread(r, f, x, z, v)) return true;
    f.side = -f.side;
  }
  return false;
}
/** To a point of its own near the hero. False when one cannot simply walk there: then it is better to follow the common way. */
export function towards(r: Realm, f: Foe, x: number, z: number, v: number): boolean {
  // Whether it is free there is only looked at now and then.
  if ((r.beat + f.id) % 14 === 0) f.open = clear(r, f, x, f.y, z);
  if (!f.open) return false;
  const [dx, dz] = [x - f.x, z - f.z];
  const d = Math.hypot(dx, dz);
  if (d < 0.15) return true;
  return tread(r, f, dx / d, dz / d, Math.min(v, d * 3.5));
}

/** Who else of its kind hunts the same hero near here, itself among them, always in the same order. */
export const pack = (r: Realm, f: Foe, far: number): Foe[] => r.kin(f.kind).filter((o) => o.target === f.target && (o === f || apart(o, f) < far));
export const strikes = (f: Foe): boolean => f.act === 'wind' || f.act === 'hit' || f.act === 'dash';

/** A place for its feet at about this distance from the hero, seen from both. */
export function elsewhere(r: Realm, f: Foe, h: Hero, near: number, far: number): Spot | null {
  const from = Math.atan2(f.z - h.z, f.x - h.x);
  for (let i = 0; i < 9; i++) {
    const a = from + (r.rnd() < 0.5 ? -1 : 1) * (0.9 + r.rnd() * 1.5);
    const d = near + r.rnd() * (far - near);
    const [x, z] = [h.x + Math.cos(a) * d, h.z + Math.sin(a) * d];
    const y = floorAt(r.place, x, z);
    if (Math.abs(y - f.y) > 1.7 || kindAt(r.place, x, z) === PIT || pitAt(r.place, x, z) < 1 || !openAt(r.place, x, y + f.r + 0.5, z, f.r + 0.2)) continue;
    if (sees(r.place, x, y + 1.3, z, h.x, h.y + 1.1, h.z) && sees(r.place, f.x, f.y + 1.6, f.z, x, y + 1.6, z)) return { x, y, z };
  }
  return null;
}
/** From one step to the next it is somewhere else. */
export function put(f: Foe, at: Spot): void {
  Object.assign(f, { x: at.x, y: at.y, z: at.z, ox: at.x, oy: at.y, oz: at.z, vx: 0, vy: 0, vz: 0, grounded: true, gt: 0, hung: 0, lx: at.x, lz: at.z });
}
/** What stays on the ground, as long as there is not too much of it already. */
export function litter(r: Realm, at: Spot, what: 'fire' | 'cold' | 'water', rad: number, long: number, dps: number): void {
  if (r.zones.length < 30) r.zone({ x: at.x, y: at.y, z: at.z }, what, rad, long, dps, 0, -1);
}

/** Looks for a place to be next, and marks it. Gives the number of the blow, -1 when there is none. */
export function vanish(r: Realm, f: Foe, h: Hero, near: number, far: number, mode: number): number {
  f.to = elsewhere(r, f, h, near, far);
  if (!f.to) {
    // Not again in every step.
    f.q = 0.7;
    return -1;
  }
  omen(r, f.to, { shape: 'spot', r: f.r + 0.55, long: FOES[f.kind].blows[mode]!.wind + 0.15, dmg: 0, hue: 'arcane', by: f.id, tied: true });
  return mode;
}
/** And there it is. `q` seconds until it can do that again. */
export function arrives(f: Foe, h: Hero, q: number): void {
  if (f.to) put(f, f.to);
  Object.assign(f, { to: null, q, yaw: Math.atan2(h.z - f.z, h.x - f.x) });
}
/** Several of them side by side, the middle one at the hero. */
export function fan(r: Realm, f: Foe, h: Hero, b: Blow, look: 'glass' | 'venom', v: number, wide: number, life: number): void {
  const [x, y, z] = [f.x + Math.cos(f.yaw) * (f.r + 0.2), f.y + f.h * 0.66, f.z + Math.sin(f.yaw) * (f.r + 0.2)];
  const d = Math.hypot(f.tx - x, f.tz - z) || 1;
  const t = d / v;
  const to = Math.atan2(f.tz + h.vz * t * 0.35 - z, f.tx + h.vx * t * 0.35 - x);
  const vy = ((f.ty + 0.9 - y) / d) * v;
  for (let i = 0; i < b.many!; i++) {
    const a = to + (i / (b.many! - 1) - 0.5) * wide;
    r.shoot({ by: -1, look, x, y, z, vx: Math.cos(a) * v, vy, vz: Math.sin(a) * v, r: look === 'glass' ? 0.14 : 0.22, dmg: f.dmg * b.dmg, push: b.push, up: 0, pierce: 0, blast: 0, fall: 0, life, brew: null, home: -1, heavy: false, bounce: 0, ail: null, det: false });
  }
}
