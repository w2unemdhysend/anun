import { Eye, type Seen } from '../camera/eye';
import { plainLook } from '../equipment/types';
import type { ClassId } from '../player/classes';
import type { Weight } from '../player/weight';
import { Realm } from '../realm/realm';
import type { FoeKind, Hero, News } from '../realm/types';
import { Cast } from '../stage/cast';
import { RISE, type Place } from '../world/plan';
import { CELL, picOf, TICK, yard, type P3, type Pic } from './gym';

/**
 * Moves that are made up: the hero is led by hand through what the rules would do (the numbers are those of player/parkour.ts), so that the body can be
 * looked at from the side, picture by picture. Everything goes along x; the wall is at x = WALL and `levels` high.
 */
export const WALL = 72;
/** Even ground at 0 and a block from x = WALL on, so many levels high. */
export function ledge(levels: number): Place {
  const p = yard();
  for (let k = 1; k < p.d - 1; k++) for (let i = WALL / CELL; i < p.w - 1; i++) p.level[k * p.w + i] = levels;
  return p;
}
export interface Stunt {
  /** Seconds. */
  long: number;
  place?: Place;
  start?: Partial<Hero>;
  /** One step of the rules at `t` (it begins below 0, when the hero only stands): moves the hero and says what is news. */
  step: (t: number, h: Hero, tell: (n: News) => void) => void;
  before?: number;
}
export function play(o: Stunt & { cls: ClassId; hz: number; weight?: Weight; main?: string; tps?: boolean; calm?: boolean; yaw?: number; lens?: { fov?: number; arm?: number }; look?: (t: number, body: unknown, cast: Cast) => void }): Pic[] {
  const place = o.place ?? yard();
  const r = new Realm({ place, mode: 'haven', seed: 5, heroes: [{ id: 0, cls: o.cls, name: 'A', local: true }] });
  const [h, cast, eye] = [r.hero(0)!, new Cast(), new Eye()];
  const plain = plainLook(o.cls);
  h.dress = { ...plain, look: { ...plain.look, main: o.main ?? 'own' }, weight: o.weight ?? plain.weight };
  Object.assign(h, { yaw: 0, x: 60, y: 0, z: 80, grounded: true }, o.start);
  [h.ox, h.oy, h.oz] = [h.x, h.y, h.z];
  if (o.tps) {
    eye.toggle(0);
    eye.above = 0;
  }
  const out: Pic[] = [];
  let [t, rest] = [-(o.before ?? 0.5), 0];
  const tell = (n: News): void => {
    cast.tell(r, n);
  };
  while (t < o.long) {
    const dt = 1 / o.hz;
    t += dt;
    rest += dt;
    while (rest >= TICK - 1e-9) {
      rest -= TICK;
      r.time += TICK;
      [h.ox, h.oy, h.oz] = [h.x, h.y, h.z];
      h.m.kicked = Math.min(9, h.m.kicked + TICK);
      h.m.air = h.grounded ? 0 : h.m.air + TICK;
      o.step(t - rest, h, tell);
      h.aim = { x: h.x + 8 * Math.cos(h.yaw), y: h.y + 1.1, z: h.z + 8 * Math.sin(h.yaw) };
    }
    const a = Math.max(0, rest / TICK);
    const root: P3 = [h.ox + (h.x - h.ox) * a, h.oy + (h.y - h.oy) * a, h.oz + (h.z - h.oz) * a];
    const seen: Seen = { x: root[0], y: root[1], z: root[2], yaw: h.yaw, vx: h.vx, vz: h.vz, fast: h.sprinting, air: !h.grounded, m: h.m };
    if (o.yaw !== undefined) eye.yaw = o.yaw;
    eye.update(place, seen, h.aim, dt, { calm: !!o.calm, wide: 16 / 9, bob: 0, lag: 0, ...o.lens });
    cast.begin(dt, r, eye.above);
    cast.hero(h, a, dt, () => undefined);
    cast.end();
    o.look?.(t, (cast as unknown as { heroes: Map<number, { body: unknown }> }).heroes.get(0)?.body, cast);
    if (t > 0) out.push(picOf(cast, 'heroes', 0, t, dt, root, eye));
  }
  return out;
}

const ease = (v: number): number => {
  const q = Math.max(0, Math.min(1, v));
  return q * q * (3 - 2 * q);
};
const falls = (h: Hero, g = 22): void => {
  h.vy -= g * TICK;
  h.x += h.vx * TICK;
  h.y += h.vy * TICK;
  h.z += h.vz * TICK;
};
/** Stands on the ground as soon as it is reached. */
const comes = (h: Hero, ground: number, tell: (n: News) => void): boolean => {
  if (h.y > ground || h.vy > 0) return false;
  tell({ e: 'land', by: 0, x: h.x, y: ground, z: h.z, speed: -h.vy });
  Object.assign(h, { y: ground, vy: 0, grounded: true });
  return true;
};

/** Up over the edge. `over`: how high it is over the feet when the hands have it. */
export function climbs(levels: number, over: number, long: number, runs = false): Stunt {
  const top = levels * RISE;
  let [from, to]: [P3 | null, P3] = [null, [0, 0, 0]];
  return {
    long: long + 0.7,
    before: 0.7,
    place: ledge(levels),
    start: { x: WALL - 0.43 - (runs ? 4 : 0) },
    step(t, h, tell) {
      const at0 = top - over;
      if (t < 0) {
        // It comes flying, or jumps up in front of the wall.
        const up = Math.sqrt(2 * 22 * Math.max(0.05, at0 + 0.02));
        const need = at0 > 0 ? up / 22 - Math.sqrt(Math.max(0, (up / 22) ** 2 - (2 * at0) / 22)) : 0.02;
        if (runs && t > -0.66) h.x = Math.min(WALL - 0.43, h.x + 6 * TICK);
        h.vx = runs && h.x < WALL - 0.43 ? 6 : 0;
        if (t > -need) {
          h.grounded = false;
          const q = t + need;
          h.y = up * q - 11 * q * q;
          h.vy = up - 22 * q;
        }
        return;
      }
      if (!from) {
        from = [h.x, h.y, h.z];
        to = [WALL + 0.45, top, h.z];
        h.m.climb = { t: 0, long, from: { x: from[0], y: from[1], z: from[2] }, to: { x: to[0], y: to[1], z: to[2] } };
        h.grounded = false;
        tell({ e: 'climb', by: 0, x: h.x, y: h.y, z: h.z, tx: to[0], ty: to[1], tz: to[2], long });
      }
      const c = h.m.climb;
      if (!c) return void Object.assign(h, { vx: runs ? 6 : 0, x: h.x + (runs ? 6 * TICK : 0) });
      c.t = Math.min(c.long, c.t + TICK);
      const u = c.t / c.long;
      h.y = from[1] + (to[1] - from[1]) * ease(u / 0.6);
      h.x = from[0] + (to[0] - from[0]) * ease((u - 0.5) / 0.5);
      h.vx = h.vy = 0;
      if (u >= 1) Object.assign(h.m, { climb: null, flow: 1.2 }), Object.assign(h, { grounded: true, y: to[1] });
    },
  };
}
/** Up a wall, off it, and down again. */
export const kicks = (): Stunt => ({
  long: 1.1, before: 0.42, place: ledge(4), start: { x: WALL - 0.43 - 2.2, y: 0 },
  step(t, h, tell) {
    if (t < -0.4) return;
    if (h.grounded && t < 0) Object.assign(h, { grounded: false, vy: 9.2, vx: 6.5 });
    if (h.grounded) return;
    if (t >= 0 && !h.m.kicks) {
      h.m.kicks = 1;
      h.m.kicked = 0;
      h.m.flow = 1.2;
      Object.assign(h, { x: WALL - 0.43, vx: -7.5, vy: 8.2 });
      tell({ e: 'kick', by: 0, x: WALL, y: h.y + 0.5, z: h.z, nx: -1, nz: 0 });
    }
    falls(h);
    h.x = Math.min(h.x, WALL - 0.43);
    if (comes(h, 0, tell)) h.vx = 0;
  },
});
/** A jump, and a dash out of it. `back`: against the way the hero looks. */
export const dashes = (back = false): Stunt => ({
  long: 0.8, before: 0.8, start: { x: 40 },
  step(t, h, tell) {
    if (t < -0.25) return void Object.assign(h, { vx: back ? 0 : 5.5, x: h.x + (back ? 0 : 5.5 * TICK) });
    if (h.grounded && t < 0) Object.assign(h, { grounded: false, vy: 9.2 });
    if (h.grounded) return void Object.assign(h, { vx: 0 });
    if (t >= 0 && !h.m.dashes) {
      Object.assign(h.m, { dash: 0.16, dashes: 1, dx: back ? -1 : 1, dz: 0 });
      tell({ e: 'dash', by: 0, x: h.x, y: h.y, z: h.z, dx: back ? -1 : 1, dz: 0 });
    }
    if (h.m.dash > 0) {
      h.m.dash = Math.max(0, h.m.dash - TICK);
      h.vy = 0;
      h.vx = h.m.dx * (4.5 / 0.16);
      h.x += h.vx * TICK;
      if (!h.m.dash) h.vx = h.m.dx * 6;
      return;
    }
    falls(h);
    comes(h, 0, tell);
  },
});
/** Down from so many metres. `runs`: with this speed. */
export const drops = (high: number, runs = 0): Stunt => ({
  long: 0.9, before: Math.sqrt((2 * high) / 22), start: { x: 40, y: high, grounded: false, vx: runs },
  step(_, h, tell) {
    if (h.grounded) return void (h.x += h.vx * TICK);
    falls(h);
    comes(h, 0, tell);
  },
});
/** A jump out of a run. */
export const leaps = (v = 7.5): Stunt => ({
  long: 1.3, before: 1.2, start: { x: 40 },
  step(t, h, tell) {
    h.vx = v;
    h.sprinting = v > 6.5;
    if (h.grounded && t > 0 && h.m.leapt === false) {
      h.m.leapt = true;
      Object.assign(h, { grounded: false, vy: 9.2 });
    }
    if (h.grounded) return void (h.x += v * TICK);
    falls(h);
    comes(h, 0, tell);
  },
});
/** Out of the air, straight down. */
export const plunges = (high: number, r = 5.2): Stunt => ({
  long: 0.95, before: 0.3, start: { x: 40, y: high, grounded: false, vy: 3 },
  step(t, h, tell) {
    if (h.grounded) return void (h.hold = Math.max(0, h.hold - TICK));
    if (t < 0) return falls(h, 10);
    if (h.m.plunge === null) Object.assign(h.m, { plunge: h.y, fell: 0 });
    h.m.fell += TICK;
    h.vx = 0;
    h.vy = h.m.fell < 0.1 ? 0 : -26;
    h.y += h.vy * TICK;
    if (h.y > 0) return;
    Object.assign(h, { y: 0, vy: 0, grounded: true, hold: 0.06 });
    h.m.plunge = null;
    tell({ e: 'plunge', by: 0, x: h.x, y: 0, z: h.z, r, high });
    tell({ e: 'land', by: 0, x: h.x, y: 0, z: h.z, speed: 26 });
  },
});
/** `duo`: the second of two, who comes from above. */
export const finishes = (duo = false): Stunt => ({
  long: 0.9, before: 0.4, start: { x: 40 },
  step(t, h, tell) {
    if (t < 0) return;
    if (!h.m.finish && t < 0.1) {
      h.m.finish = { t: 0, long: 0.5, foe: 9, duo };
      tell({ e: 'finish', by: 0, id: 9, x: h.x + 2.4, y: 0, z: h.z, long: 0.5, duo });
    }
    const f = h.m.finish;
    if (!f) return;
    f.t += TICK;
    h.x = 40 + 1.2 * ease(f.t / 0.26);
    if (f.t >= f.long) h.m.finish = null;
  },
});
/** Down a slope that is one level for every cell. */
export const slides = (): Stunt => {
  const place = yard(true);
  const at = (x: number): number => (x < 104 ? 3 : x < 116 ? 3 - (x - 104) / 4 : 0) * RISE;
  return {
    long: 1.4, before: 0.4, place, start: { x: 101, y: 3 * RISE },
    step(t, h, tell) {
      if (t < 0) return void Object.assign(h, { vx: 6, x: h.x + 6 * TICK, y: at(h.x) });
      if (!h.m.slide && h.x < 105) {
        Object.assign(h.m, { slide: TICK, dx: 1, dz: 0 });
        void tell;
      }
      if (h.m.slide) h.m.slide += TICK;
      h.vx = h.m.slide ? Math.min(11, h.vx + 8 * TICK) : 5.5;
      h.x += h.vx * TICK;
      h.y = at(h.x);
      if (h.x > 117) h.m.slide = 0;
    },
  };
};
/** Thrown up by a friend: by a shield, by a field, or on a chain. */
export const flights = (how: 'shield' | 'field' | 'chain'): Stunt => ({
  long: 0.9, before: 0.3, start: { x: 40 },
  step(t, h, tell) {
    if (t < 0) return;
    if (h.grounded && t < 0.1) {
      Object.assign(h, { grounded: false, vy: how === 'chain' ? 9 : 19 });
      tell({ e: 'launch', by: 0, from: 1, x: h.x, y: h.y, z: h.z, how });
      if (how === 'chain') h.m.climb = { t: 0, long: 0.8, chain: true, from: { x: h.x, y: 0, z: h.z }, to: { x: h.x + 2, y: 7, z: h.z } };
    }
    const c = h.m.climb;
    if (c) {
      c.t = Math.min(c.long, c.t + TICK);
      [h.x, h.y] = [40 + (2 * c.t) / c.long, (7 * c.t) / c.long];
    } else falls(h);
  },
});
/** Throws a friend up. */
export const lifts = (how: 'shield' | 'field' | 'chain'): Stunt => ({
  long: 0.9, before: 0.3, start: { x: 40 },
  step(t, h, tell) {
    if (t >= 0 && !h.m.kicks) {
      h.m.kicks = 1;
      tell({ e: 'launch', by: 1, from: 0, x: h.x, y: h.y, z: h.z, how });
    }
  },
});
/** One of the dead goes up after somebody: up the wall with an even speed, over the edge in the last fifth. */
export function scaler(kind: FoeKind, levels: number, hz: number, long = 1.3, look?: (t: number, body: unknown) => void): Pic[] {
  const place = ledge(levels);
  const r = new Realm({ place, mode: 'haven', seed: 5, heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }] });
  const [h, cast, eye] = [r.hero(0)!, new Cast(), new Eye()];
  Object.assign(h, { x: WALL + 6, y: levels * RISE, z: 80 });
  const f = r.spawn(kind, WALL - 3, 0, 80)!;
  const at = WALL - f.r - 0.05;
  Object.assign(f, { act: 'walk', t: 0, yaw: 0, target: 0 });
  const out: Pic[] = [];
  let [t, rest] = [-0.6, 0];
  while (t < long + 0.6) {
    const dt = 1 / hz;
    t += dt;
    rest += dt;
    while (rest >= TICK - 1e-9) {
      rest -= TICK;
      r.time += TICK;
      const now = t - rest;
      [f.ox, f.oy, f.oz] = [f.x, f.y, f.z];
      f.vx = f.vy = 0;
      if (now >= 0 && now < long) {
        if (f.act !== 'climb') Object.assign(f, { act: 'climb', t: 0, long, grounded: false });
        f.t = now;
        const u = now / long;
        f.x = at + (WALL + 0.5 - at) * ease((u - 0.82) / 0.18);
        f.y = levels * RISE * Math.min(1, u / 0.86);
      } else {
        if (f.act === 'climb') Object.assign(f, { act: 'walk', t: 0, grounded: true, y: levels * RISE });
        f.t += TICK;
        f.vx = f.x < at || now > 0 ? 3 : 0;
        f.x = now > 0 ? f.x + 3 * TICK : Math.min(at, f.x + 4.2 * TICK);
      }
    }
    const a = Math.max(0, rest / TICK);
    const root: P3 = [f.ox + (f.x - f.ox) * a, f.oy + (f.y - f.oy) * a, f.z];
    [cast.eye.x, cast.eye.y, cast.eye.z] = [root[0] - 8, root[1], root[2]];
    cast.begin(dt, r, 1);
    cast.foe(f, a, dt, () => undefined);
    cast.end();
    look?.(t, (cast as unknown as { foes: Map<number, { body: unknown }> }).foes.get(f.id)?.body);
    if (t > 0) out.push(picOf(cast, 'foes', f.id, t, dt, root, eye));
  }
  return out;
}
