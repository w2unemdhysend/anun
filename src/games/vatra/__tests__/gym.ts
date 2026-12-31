import { Eye, type Seen } from '../camera/eye';
import { FEEL } from '../maps/feel';
import { FOES } from '../realm/kinds';
import { G, Realm } from '../realm/realm';
import { IDLE, type Foe, type FoeKind, type Hero, type Input } from '../realm/types';
import { step } from '../physics/body';
import type { ClassId } from '../player/classes';
import { Cast } from '../stage/cast';
import { frameOf, type Joint } from '../stage/poses';
import { floorAt } from '../world/ground';
import { blank, CELL, FLOOR, RAMP, type Place } from '../world/plan';

/** Somebody is filmed while they move: the real rules at 60 steps a second, the real bodies, and as many pictures as one likes in between. */
export const TICK = 1 / 60;
export type P3 = [number, number, number];
export interface Pic {
  t: number;
  dt: number;
  /** Where the rules have it, between two steps. */
  root: P3;
  yaw: number;
  high: number;
  at: Partial<Record<Joint, P3>>;
  /** The balls of the feet, right first: a foot that rolls over its ball does not slide. */
  ball: [P3 | null, P3 | null];
  /** Whether each foot is on its way, right first. */
  air: [boolean, boolean];
  speed: number;
  state: number;
  eye: P3;
  way: P3;
  fov: number;
}
export const JOINTS_SEEN: readonly Joint[] = ['hips', 'chest', 'head', 'hand_r', 'hand_l', 'fore_r', 'fore_l', 'foot_r', 'foot_l', 'shin_r', 'shin_l'];

/** Even ground, 160 metres each way. `stairs`: from x = 80 on it goes three levels up and down again. */
export function yard(stairs = false): Place {
  const [w, d] = [40, 40];
  const p: Place = { ...blank('crypts', w, d), high: new Float32Array(w * d).fill(12), room: new Int16Array(w * d), start: { x: 60, y: 0, z: 80 } };
  for (let k = 1; k < d - 1; k++)
    for (let i = 1; i < w - 1; i++) {
      const c = k * w + i;
      p.kind[c] = FLOOR;
      if (!stairs) continue;
      if (i >= 20 && i < 23) [p.kind[c], p.dir[c], p.level[c]] = [RAMP, 0, i - 20];
      else if (i >= 23 && i < 26) p.level[c] = 3;
      else if (i >= 26 && i < 29) [p.kind[c], p.dir[c], p.level[c]] = [RAMP, 2, 28 - i];
    }
  return p;
}

const world = (m: { x: number; z: number; high: { x: number }; yaw: { x: number }; joints: Partial<Record<Joint, readonly number[]>> }, j: Joint): P3 | null => {
  const o = m.joints[j];
  if (!o) return null;
  const [c, s] = [Math.cos(Math.PI / 2 - m.yaw.x), Math.sin(Math.PI / 2 - m.yaw.x)];
  return [m.x + c * o[3]! + s * o[11]!, m.high.x + o[7]!, m.z - s * o[3]! + c * o[11]!];
};
/** The same for a point of a joint: up and ahead of it, metres. */
const beyond = (m: Parameters<typeof world>[0] & { frame: { grown: number } }, j: Joint, up: number, on: number): P3 | null => {
  const o = m.joints[j];
  if (!o) return null;
  const at = [o[3]! + o[1]! * up + o[2]! * on, o[7]! + o[5]! * up + o[6]! * on, o[11]! + o[9]! * up + o[10]! * on];
  const [c, s] = [Math.cos(Math.PI / 2 - m.yaw.x), Math.sin(Math.PI / 2 - m.yaw.x)];
  return [m.x + c * at[0]! + s * at[2]!, m.high.x + at[1]!, m.z - s * at[0]! + c * at[2]!];
};
type Memos = Map<number, { body: Parameters<typeof world>[0] & { frame: { grown: number } } & { feet: { feet: readonly { air: boolean }[] }; speed: number; mix: { state: number } } }>;
const memos = (c: Cast, which: 'heroes' | 'foes'): Memos => (c as unknown as Record<string, Memos>)[which]!;

export type Even = number | (() => number);
export interface Shoot {
  cls?: ClassId;
  hz: Even;
  long: number;
  place?: Place;
  tps?: boolean;
  /** How the camera is set, see maps/feel.ts. */
  bob?: number;
  lag?: number;
  /** Seconds before it is filmed. */
  before?: number;
  /** What is wanted at each step. Directions are those of the world, and `aim` is one too. */
  wish?: (t: number, h: Hero) => Partial<Input>;
  each?: (r: Realm, h: Hero, cast: Cast, t: number) => void;
  feel?: (cast: Cast, eye: Eye) => void;
  /** After every picture: the figure itself. */
  look?: (t: number, body: unknown) => void;
}
const next = (hz: Even): number => (typeof hz === 'number' ? 1 / hz : hz());

/** A hero who does what is wished. */
export function hero(o: Shoot): Pic[] {
  const place = o.place ?? yard();
  const r = new Realm({ place, mode: 'haven', seed: 5, heroes: [{ id: 0, cls: o.cls ?? 'warrior', name: 'A', local: true }] });
  const [h, cast, eye] = [r.hero(0)!, new Cast(), new Eye()];
  h.yaw = 0;
  if (o.tps) eye.toggle(0);
  o.feel?.(cast, eye);
  const out: Pic[] = [];
  let [t, rest] = [-(o.before ?? 0.5), 0];
  while (t < o.long) {
    const dt = next(o.hz);
    t += dt;
    rest += dt;
    while (rest >= TICK - 1e-9) {
      rest -= TICK;
      const at = t - rest;
      o.each?.(r, h, cast, at);
      r.step(TICK, { 0: { ...IDLE({ x: h.x + 8 * Math.cos(h.yaw), y: h.y + 1.1, z: h.z + 8 * Math.sin(h.yaw) }), ...o.wish?.(at, h) } });
      for (const n of r.take()) cast.tell(r, n);
    }
    const a = Math.max(0, rest / TICK);
    const root: P3 = [h.ox + (h.x - h.ox) * a, h.oy + (h.y - h.oy) * a, h.oz + (h.z - h.oz) * a];
    const seen: Seen = { x: root[0], y: root[1], z: root[2], yaw: h.yaw, vx: h.vx, vz: h.vz, fast: h.sprinting, air: !h.grounded };
    cast.beat?.(h.id, seen);
    eye.update(place, seen, h.aim, dt, { calm: false, wide: 16 / 9, bob: o.bob ?? 0, lag: o.lag ?? FEEL.lag });
    cast.begin(dt, r, eye.above);
    cast.hero(h, a, dt, () => undefined);
    cast.end();
    o.look?.(t, memos(cast, 'heroes').get(0)?.body);
    if (t > 0) out.push(picOf(cast, 'heroes', 0, t, dt, root, eye));
  }
  return out;
}
export function picOf(cast: Cast, which: 'heroes' | 'foes', id: number, t: number, dt: number, root: P3, eye: Eye): Pic {
  const { body } = memos(cast, which).get(id)!;
  const at: Pic['at'] = {};
  for (const j of JOINTS_SEEN) {
    const q = world(body, j);
    if (q) at[j] = q;
  }
  return { t, dt, root, yaw: body.yaw.x, high: body.high.x, at, ball: [beyond(body, 'foot_r', -0.085, 0.125), beyond(body, 'foot_l', -0.085, 0.125)], air: [body.feet.feet[0]!.air, body.feet.feet[1]!.air], speed: body.speed, state: body.mix.state, eye: [eye.at.x, eye.at.y, eye.at.z], way: [eye.way.x, eye.way.y, eye.way.z], fov: eye.fov };
}

export interface Hunt {
  kind: Exclude<FoeKind, 'dummy'>;
  hz: Even;
  long: number;
  place?: Place;
  before?: number;
  /** Metres from whoever looks: beyond 25 it is far away. */
  off?: number;
  /** Where it wants to go (metres a second) and what it does, at each step. Without `yaw` it looks the way it goes. */
  plan: (t: number, f: Foe) => Partial<Foe> & { yaw?: number };
  each?: (cast: Cast, f: Foe, t: number) => void;
  feel?: (cast: Cast) => void;
  /** After every picture: the figure itself. */
  look?: (t: number, body: unknown) => void;
}
/** One of the dead, led by hand: its mind is not asked, but its body obeys the same rules as always. */
export function foe(o: Hunt): Pic[] {
  const place = o.place ?? yard();
  const r = new Realm({ place, mode: 'haven', seed: 5, heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }] });
  const [h, cast, eye] = [r.hero(0)!, new Cast(), new Eye()];
  const f = r.spawn(o.kind, 60, floorAt(place, 60, 80), 80)!;
  Object.assign(f, { act: 'walk', t: 0, yaw: 0 });
  o.feel?.(cast);
  const out: Pic[] = [];
  let [t, rest] = [-(o.before ?? 0.5), 0];
  while (t < o.long) {
    const dt = next(o.hz);
    t += dt;
    rest += dt;
    while (rest >= TICK - 1e-9) {
      rest -= TICK;
      const { yaw, ...more } = o.plan(t - rest, f);
      [f.ox, f.oy, f.oz, f.wx, f.wz] = [f.x, f.y, f.z, 0, 0];
      f.t += TICK;
      Object.assign(f, more);
      const to = yaw ?? (Math.hypot(f.wx, f.wz) > 0.1 ? Math.atan2(f.wz, f.wx) : f.yaw);
      const d = Math.atan2(Math.sin(to - f.yaw), Math.cos(to - f.yaw));
      f.yaw += Math.max(-7 * TICK, Math.min(7 * TICK, d));
      o.each?.(cast, f, t - rest);
      step(place, f, TICK, G);
    }
    const a = Math.max(0, rest / TICK);
    const root: P3 = [f.ox + (f.x - f.ox) * a, f.oy + (f.y - f.oy) * a, f.oz + (f.z - f.oz) * a];
    [cast.eye.x, cast.eye.y, cast.eye.z] = [root[0] - (o.off ?? 8), root[1], root[2]];
    cast.begin(dt, r, 1);
    cast.hero(h, a, dt, () => undefined);
    cast.foe(f, a, dt, () => undefined);
    cast.end();
    o.look?.(t, memos(cast, 'foes').get(f.id)?.body);
    if (t > 0) out.push(picOf(cast, 'foes', f.id, t, dt, root, eye));
  }
  return out;
}

/* ------------------------------------------------------------ looking at it */

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: P3): number => Math.hypot(a[0], a[1], a[2]);
/**
 * How far a point is from where it would have been, had it gone on as it did in the picture before. Centimetres. With uneven pictures the way is
 * taken for the time it had. A smooth movement gives a² dt², so it is small at 144 pictures; what jumps is as large there as at 60.
 */
export function pops(film: readonly Pic[], of: (p: Pic) => P3 | undefined): number[] {
  const out: number[] = [];
  for (let i = 2; i < film.length; i++) {
    const [a, b, c] = [of(film[i - 2]!), of(film[i - 1]!), of(film[i]!)];
    if (!a || !b || !c) continue;
    const k = film[i]!.dt / film[i - 1]!.dt;
    out.push(100 * len(sub(sub(c, b), sub(b, a).map((v) => v * k) as P3)));
  }
  return out;
}
export const most = (v: readonly number[]): number => v.reduce((a, b) => Math.max(a, b), 0);
export const mean = (v: readonly number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
export const joint = (j: Joint) => (p: Pic): P3 | undefined => p.at[j];
/** How fast the ball of a foot slides while it stands, metres a second: the fastest, and what is left of it on the average. */
export function slides(film: readonly Pic[]): { most: number; mean: number } {
  const all: number[] = [];
  for (let i = 1; i < film.length; i++)
    for (const k of [0, 1] as const) {
      const [a, b, p, q] = [film[i - 1]!, film[i]!, film[i - 1]!.ball[k], film[i]!.ball[k]];
      if (!a.air[k] && !b.air[k] && p && q) all.push(Math.hypot(q[0] - p[0], q[2] - p[2]) / b.dt);
    }
  return { most: most(all), mean: mean(all) };
}
/** The same against the body as the rules move it: what is left is what the body does by itself. */
export const against = (j: Joint) => (p: Pic): P3 | undefined => p.at[j] && sub(p.at[j]!, p.root);
/** Where a point of the world is in the picture: pixels of a screen that is 1080 high. */
export function screen(p: Pic, q: P3): [number, number] {
  const f = 540 / Math.tan((p.fov * Math.PI) / 360);
  const [w, d] = [p.way, sub(q, p.eye)];
  const l = Math.hypot(w[0], w[2]) || 1e-6;
  const r: P3 = [-w[2] / l, 0, w[0] / l];
  const u: P3 = [-r[2] * w[1], r[2] * w[0] - r[0] * w[2], r[0] * w[1]];
  const z = d[0] * w[0] + d[1] * w[1] + d[2] * w[2];
  return [(f * (d[0] * r[0] + d[2] * r[2])) / z, (f * (d[0] * u[0] + d[1] * u[1] + d[2] * u[2])) / z];
}
export const grownOf = (kind: Exclude<FoeKind, 'dummy'>): number => frameOf(kind).grown;
export const speedOf = (kind: FoeKind): number => FOES[kind].speed;
export { CELL };
