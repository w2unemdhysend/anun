import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClassId } from '../player/classes';
import type { Weight } from '../player/weight';
import type { Joint } from '../stage/poses';
import { openAt, sees } from '../world/ground';
import { RISE, type Place } from '../world/plan';
import { Eye, TPS } from '../camera/eye';
import { against, CELL, most, picOf, pops, yard, type P3, type Pic } from './gym';
import { Cast } from '../stage/cast';
import { Events } from '../stage/events';
import { MARK } from '../stage/glsl-fx';
import type { Scene } from '../stage/scene';
import { HEAVY, Stop } from '../animation/mixer';
import { HELD, row, toward } from '../animation/pack';
import { PRESETS } from '../config/sandbox';
import { Party } from '../link/party';
import { plainStone } from '../maps/waystones';
import { pass, Web } from '../net/friends';
import { Realm } from '../realm/realm';
import { IDLE, type Hero, type Input } from '../realm/types';
import { hero } from './gym';
import { climbs, dashes, drops, finishes, flights, kicks, leaps, ledge, lifts, play, plunges, scaler, slides, WALL, type Stunt } from './stunts';

/*
 * What heroes do where there are no stairs: hands on the real edge, a foot on the real wall, the weapon in the ground when they come down, and nothing
 * that jumps from one picture to the next. The rules are played by hand here (stunts.ts), with the numbers of player/parkour.ts.
 */
const ALL: readonly ClassId[] = ['warrior', 'warlock', 'ranger', 'cleric', 'gravimancer', 'reaper', 'weaver', 'artificer'];
const gap = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
interface Bones { joints: Record<string, Float32Array>; x: number; z: number; yaw: { x: number }; high: { x: number } }
/** A place on a joint, in the world. */
const on = (b: Bones, j: string, v: P3): P3 => {
  const m = b.joints[j]!;
  const at = [0, 1, 2].map((k) => m[k * 4]! * v[0] + m[k * 4 + 1]! * v[1] + m[k * 4 + 2]! * v[2] + m[k * 4 + 3]!) as P3;
  const a = Math.PI / 2 - b.yaw.x;
  return [b.x + Math.cos(a) * at[0] + Math.sin(a) * at[2], b.high.x + at[1], b.z - Math.sin(a) * at[0] + Math.cos(a) * at[2]];
};

describe('over an edge', () => {
  const EDGES: readonly (readonly [number, number, number, Weight])[] = [[2, 2.1, 0.38, 'heavy'], [2, 2.4, 0.3, 'medium'], [2, 2.75, 0.24, 'light'], [1, 1.7, 0.24, 'medium']];
  it('has both hands on the real edge while it pulls, and a foot on top at the end', () => {
    for (const cls of ALL)
      for (const [levels, over, long, weight] of EDGES) {
        const film = play({ ...climbs(levels, over, long), cls, weight, hz: 144 });
        const top = levels * RISE;
        const held = film.filter((p) => p.t < long && gap(p.at.hand_r!, [WALL, top, 0]) < 0.05 && gap(p.at.hand_l!, [WALL, top, 0]) < 0.05);
        const what = `${cls} ${levels} levels, ${over} m, ${weight}`;
        expect(held.length / 144, `${what}: seconds on the edge`).toBeGreaterThan(long * 0.16);
        // The way from the first picture with both hands there to the last one is not broken.
        expect(held[held.length - 1]!.t - held[0]!.t, what).toBeLessThan(held.length / 144);
        const last = film.filter((p) => p.t < long && p.t > long * 0.86);
        for (const p of last) expect(Math.abs(p.at.foot_r![1] - top), `${what}: foot on top at ${p.t.toFixed(2)}`).toBeLessThan(0.16);
      }
  });
  it('has the weapon on the back meanwhile, and in the hand again afterwards', () => {
    for (const cls of ['warrior', 'reaper', 'cleric'] as const) {
      const far: number[][] = [];
      play({ ...climbs(2, 2.1, 0.38), cls, hz: 60, look: (t, body) => {
        const b = body as Bones;
        const [hand, grip] = [on(b, 'hand_r', [0, 0, 0]), on(b, 'weapon', [0, 0, 0])];
        far.push([t, Math.hypot(...hand.map((v, i) => v - grip[i]!))]);
      } });
      expect(Math.max(...far.filter(([t]) => t! > 0.15 && t! < 0.3).map(([, d]) => d!)), cls).toBeGreaterThan(0.3);
      expect(Math.max(...far.filter(([t]) => t! > 0.8).map(([, d]) => d!)), cls).toBeLessThan(0.16);
    }
  });
});

describe('off a wall', () => {
  it('has the foot on the wall and the body turned away from it', () => {
    for (const cls of ALL) {
      let turned = 0;
      const film = play({ ...kicks(), cls, hz: 144, look: (t, body) => void (t > 0.2 && t < 0.21 && (turned = Math.cos((body as Bones).yaw.x))) });
      const foot = film.filter((p) => p.t < 0.1).map((p) => Math.min(Math.abs(p.at.foot_r![0] - WALL), Math.abs(p.at.foot_l![0] - WALL)));
      expect(Math.min(...foot), `${cls}: the foot is on the wall`).toBeLessThan(0.1);
      expect(turned, `${cls} looks where it flies`).toBeLessThan(-0.8);
      for (const p of film) for (const j of ['foot_r', 'foot_l', 'hand_r', 'hand_l'] as Joint[]) if (p.at[j]) expect(p.at[j]![0], `${cls} ${j} at ${p.t.toFixed(2)}`).toBeLessThan(WALL + 0.12);
    }
  });
});

describe('down', () => {
  it('has the weapon in the ground in the moment it comes down', () => {
    // How far the end that strikes is up the shaft, and how high above the ground it may be.
    const ENDS: readonly (readonly [ClassId, string, P3, number])[] = [['warrior', 'own', [0, 0.92, 0], 0.2], ['warrior', 'blade', [0, 0.92, 0], 0.2], ['cleric', 'own', [0, 0.98, 0], 0.2], ['weaver', 'own', [0, 1, 0], 0.2], ['artificer', 'own', [0, 0.72, 0], 0.4]];
    for (const [cls, main, tip, high] of ENDS) {
      let at = 9;
      play({ ...plunges(5), cls, main, hz: 60, look: (t, body) => void (t > 0.33 && t < 0.42 && (at = Math.min(at, on(body as Bones, 'weapon', tip)[1]))) });
      expect(at, `${cls} ${main}`).toBeLessThan(high);
      expect(at, `${cls} ${main}`).toBeGreaterThan(-0.4);
    }
  });
  it('goes deeper into the knees the heavier it is and the farther it fell', () => {
    const deep = (weight: Weight, high: number): number => {
      const film = play({ ...drops(high), cls: 'cleric', weight, hz: 60 });
      return Math.min(...film.map((p) => p.at.hips![1]));
    };
    for (const high of [2, 4]) {
      expect(deep('heavy', high)).toBeLessThan(deep('medium', high));
      expect(deep('medium', high)).toBeLessThan(deep('light', high));
    }
    expect(deep('medium', 4)).toBeLessThan(deep('medium', 2) - 0.1);
  });
  it('helps itself with a hand after a fall of seven metres, and only then', () => {
    const hand = (high: number): number => Math.min(...play({ ...drops(high), cls: 'cleric', hz: 60 }).map((p) => p.at.hand_l![1]));
    expect(hand(7.6)).toBeLessThan(0.2);
    expect(hand(2)).toBeGreaterThan(0.45);
  });
});

/** At most so many centimetres off the way a joint was going, at 144 pictures: hips, chest, head, hands, feet. */
type Limit = readonly [number, number, number, number, number];
const AT: readonly (readonly Joint[])[] = [['hips'], ['chest'], ['head'], ['hand_r', 'hand_l'], ['foot_r', 'foot_l']];
const worst = (film: readonly Pic[]): number[] => AT.map((js) => most(js.map((j) => most(pops(film, against(j))))));
const STUNTS: Record<string, readonly [() => Stunt, Limit]> = {
  // A hand that goes for an edge is as fast as a blow, and the foot that kicks has to be there at once.
  'climbs two levels': [() => climbs(2, 2.3, 0.3), [3.4, 3.4, 6.8, 14, 7.5]],
  'climbs quickly': [() => climbs(2, 2.7, 0.24), [4.4, 5.8, 12.6, 14, 11]],
  'climbs on the run': [() => climbs(1, 1.3, 0.2, true), [4.8, 4.8, 5.4, 11, 10]],
  kicks: [() => kicks(), [9, 9.4, 14, 12, 22]],
  dashes: [() => dashes(), [6.5, 6.5, 8.5, 8, 6.8]],
  'dashes back': [() => dashes(true), [6.5, 6.5, 8.5, 8, 6.8]],
  'comes down from two metres': [() => drops(2), [3, 3, 3, 3, 5]],
  'comes down from seven metres': [() => drops(7.6), [7.4, 7.2, 9.6, 8, 4.6]],
  'jumps out of a run': [() => leaps(), [7, 7, 9, 8, 8.5]],
  // Twenty-six metres a second, and then the ground.
  plunges: [() => plunges(5), [8.6, 9.4, 15.5, 9, 12]],
  'ends somebody': [() => finishes(), [1.6, 2, 4.4, 12, 3]],
  'ends somebody from above': [() => finishes(true), [2.4, 2.4, 2.6, 7.5, 2.6]],
  slides: [() => slides(), [3.2, 3.2, 3.2, 4, 12]],
  'is thrown up': [() => flights('shield'), [1.2, 1.2, 1.8, 6, 3]],
  'is pulled up': [() => flights('chain'), [1.2, 1.2, 1.8, 6, 3]],
  'throws a friend up': [() => lifts('shield'), [1.2, 1.2, 1.8, 6, 1]],
};
describe('nothing jumps', () => {
  for (const [name, [make, limit]] of Object.entries(STUNTS))
    it(name, () => {
      for (const cls of ALL) worst(play({ ...make(), cls, hz: 144 })).forEach((v, i) => expect(v, `${cls} ${name}: ${AT[i]![0]}`).toBeLessThan(limit[i]!));
    });
});

describe('the dead come up after somebody', () => {
  it('hand over hand on the wall, over the edge with both hands on it, and on their feet at the end', () => {
    for (const kind of ['bones', 'knight', 'archer', 'stalker'] as const) {
      const film = scaler(kind, 2, 144);
      const on = film.filter((p) => p.t < 1.3);
      // A hand goes up while the other one holds, so each of them is the higher one again and again.
      const early = on.filter((p) => p.t > 0.1 && p.at.hand_r![1] < 2 * RISE - 0.3);
      const turns = early.filter((p, i) => i > 0 && Math.sign(p.at.hand_r![1] - p.at.hand_l![1]) !== Math.sign(early[i - 1]!.at.hand_r![1] - early[i - 1]!.at.hand_l![1])).length;
      expect(turns, `${kind}: hands take turns`).toBeGreaterThan(0);
      // Whoever is bigger has a thicker hand, and its wrist lies higher.
      const near = kind === 'knight' ? 0.085 : 0.05;
      const held = on.filter((p) => gap(p.at.hand_r!, [WALL, 2 * RISE, 0]) < near && gap(p.at.hand_l!, [WALL, 2 * RISE, 0]) < near);
      expect(held.length / 144, `${kind}: seconds with both hands on the edge`).toBeGreaterThan(0.15);
      // Whoever comes running on all fours has the head ahead of its feet and lifts it first.
      for (const p of on) if (p.t > 0.12) expect(p.at.head![0] < WALL || p.at.head![1] > 2 * RISE, `${kind}: head in the stone at ${p.t.toFixed(2)}`).toBe(true);
      worst(film).forEach((v, i) => expect(v, `${kind}: ${AT[i]![0]}`).toBeLessThan([5, 5, 7, 15, 12][i]!));
    }
  });
});

describe('beasts on a wall', () => {
  interface Beastly { joints: Record<string, Float32Array | number[]>; x: number; yaw: { x: number }; high: { x: number }; wall: { on: boolean; x: number; rise: number; tilt: { x: number } } }
  it('are turned up onto it, walk there and lie flat again on top, and nothing jumps on the way', () => {
    for (const [kind, js] of [['hound', ['l1d', 'l2d', 'l3d', 'l4d', 's3']], ['spider', ['l1d', 'l4d', 'l5d', 'l8d', 'chest']], ['crawler', ['hand_r', 'hand_l', 'chest']]] as const) {
      const film: { t: number; tilt: number; at: Record<string, P3> }[] = [];
      scaler(kind, 2, 144, 1, (t, body) => {
        const b = body as Beastly;
        const [c, s] = [Math.cos(Math.PI / 2 - b.yaw.x), Math.sin(Math.PI / 2 - b.yaw.x)];
        const x = b.wall.on ? b.x - b.wall.x * b.wall.rise : b.x;
        const at: Record<string, P3> = {};
        for (const j of js) at[j] = [x + c * b.joints[j]![3]! + s * b.joints[j]![11]!, b.high.x + b.wall.rise + b.joints[j]![7]!, 0];
        if (t > 0) film.push({ t, at, tilt: b.wall.tilt.x });
      });
      const mid = film.filter((p) => p.t > 0.35 && p.t < 0.7);
      for (const p of mid) expect(p.tilt, `${kind} at ${p.t.toFixed(2)}`).toBeGreaterThan(0.95);
      expect(film[film.length - 1]!.tilt, `${kind} on top`).toBeLessThan(0.01);
      if (kind === 'crawler') for (const p of mid) expect(Math.max(p.at.hand_r![0], p.at.hand_l![0]) - WALL, 'its hands are on the stone').toBeGreaterThan(-0.2);
      // What moves with the leg that steps is fast; the body has to be even.
      const jumps = (j: string): number => Math.max(...film.slice(2).map((p, i) => Math.hypot(...[0, 1].map((k) => p.at[j]![k]! - 2 * film[i + 1]!.at[j]![k]! + film[i]!.at[j]![k]!)) * 100));
      js.forEach((j, i) => expect(jumps(j), `${kind} ${j}: cm off its way`).toBeLessThan(i === js.length - 1 ? 4 : 9));
    }
  });
});

describe('with the real rules', () => {
  const states = (film: readonly Pic[]): Set<number> => new Set(film.map((p) => p.state));
  it('takes hold of the edge, and is up there', () => {
    for (const cls of ['warrior', 'ranger'] as const) {
      const film = hero({ cls, hz: 144, long: 1.7, before: 0.4, place: ledge(2), each: (_r, h, _c, t) => void (t < -0.35 && Object.assign(h, { x: WALL - 1.5, y: 0, z: 80 })), wish: (t) => ({ x: t > 0 ? 1 : 0, jump: t > 0.05 && t < 0.068, held: t > 0.05 }) });
      const top = 2 * RISE;
      expect(film[film.length - 1]!.root[1], cls).toBeCloseTo(top, 1);
      const held = film.filter((p) => gap(p.at.hand_r!, [WALL, top, 0]) < 0.06 && gap(p.at.hand_l!, [WALL, top, 0]) < 0.06);
      expect(held.length / 144, `${cls}: seconds with both hands on it`).toBeGreaterThan(0.04);
      worst(film).forEach((v, i) => expect(v, `${cls}: ${AT[i]![0]}`).toBeLessThan([5, 6.5, 13, 19, 12][i]!));
    }
  });
  it('comes down as a plunge, and stands again', () => {
    const film = hero({ cls: 'warrior', hz: 144, long: 1.8, before: 0.1, each: (_r, h, _c, t) => void (t < 0 && Object.assign(h, { y: 6, vy: 0, grounded: false })), wish: (t) => ({ primary: t > 0.1 && t < 0.15 }) });
    expect(film[film.length - 1]!.root[1]).toBe(0);
    expect(states(film).size, 'a pose for the way down and one for the ground').toBeGreaterThan(2);
    worst(film).forEach((v, i) => expect(v, AT[i]![0]).toBeLessThan([9, 10, 16, 12, 13][i]!));
  });
});

/** Whatever is asked of it, it says nothing and goes on; `flat` is written down. */
const deaf = (flats: Record<string, number>[]): never => {
  const it: unknown = new Proxy(() => 0, { get: (_o, k) => (k === 'flat' ? (o: Record<string, number>) => void flats.push(o) : k === 'few' ? () => 0 : k === Symbol.toPrimitive ? () => 0 : it), apply: () => 0 });
  return it as never;
};
describe('what it does to the ground, and to time', () => {
  const scene = (r: Realm, calm: boolean, flats: Record<string, number>[], flashes: number[]): Scene =>
    ({ stage: deaf([]), fx: deaf(flats), cast: { hands: new Map(), blades: new Map() }, r, me: 0, top: -1, clock: 5, time: 0, dt: 1 / 60, alpha: 1, tick: true, calm, above: 1, eye: { x: 0, y: 9, z: 0 }, rich: true, under: () => 0, near: () => true, flash: (_at: unknown, _far: number, _hue: unknown, power: number) => void flashes.push(power), quake: () => undefined }) as unknown as Scene;
  const realm = (): Realm => new Realm({ place: yard(), mode: 'haven', seed: 5, heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }] });
  it('draws the ring of a plunge as wide as it hits, weaker in Eye-Comfort', () => {
    for (const r of [3.2, 3.6, 4.4]) {
      const [loud, soft]: Record<string, number>[][] = [[], []];
      for (const [calm, list] of [[false, loud], [true, soft]] as const) new Events().tell(scene(realm(), calm, list!, []), { e: 'plunge', by: 0, x: 60, y: 0, z: 80, r, high: 6 }, false);
      const [a, b] = [loud, soft].map((l) => l!.filter((o) => o.kind === MARK.strike));
      expect(a!.map((o) => o.size)).toEqual([r]);
      expect(b![0]!.alpha).toBeLessThan(a![0]!.alpha!);
    }
  });
  it('stands still for 40 ms and has caught up soon, and the rules know nothing of it', () => {
    const stop = new Stop();
    stop.hit(HEAVY);
    let [mine, world] = [0, 0];
    while (world < HEAVY - 1e-6) [mine, world] = [mine + stop.step(1 / 200), world + 1 / 200];
    expect(mine).toBeCloseTo(0, 6);
    for (let i = 0; i < 24; i++) [mine, world] = [mine + stop.step(1 / 200), world + 1 / 200];
    expect(mine).toBeCloseTo(world, 6);
    const [r, cast] = [realm(), new Cast()];
    const h = r.hero(0)!;
    cast.begin(1 / 60, r, 1);
    cast.hero(h, 1, 1 / 60, () => undefined);
    const was = JSON.stringify([h, r.time]);
    cast.stand(h.x, h.z, 3, HEAVY);
    expect((cast as unknown as { heroes: Map<number, { body: { stop: Stop } }> }).heroes.get(0)!.body.stop.on).toBe(true);
    expect(JSON.stringify([h, r.time])).toBe(was);
  });
});

describe('whoever waits', () => {
  it('looks ahead, so that the face is seen, and still has something of its own to do now and then', () => {
    for (const cls of ALL) {
      const down: number[] = [];
      hero({ cls, hz: 30, long: 5, before: 1, wish: () => ({}), look: (_t, body) => {
        const o = (body as Bones).joints.head!;
        down.push((Math.asin(-o[6]! / Math.hypot(o[2]!, o[6]!, o[10]!)) * 180) / Math.PI);
      } });
      const usual = [...down].sort((a, b) => a - b)[Math.floor(down.length / 2)]!;
      expect(usual, `${cls}: degrees down`).toBeLessThan(5.5);
      expect(usual, `${cls}: nobody looks at the sky`).toBeGreaterThan(-3);
    }
  });
});

describe('feet in a turn', () => {
  /** How far the ball of a foot goes while it stands, on the average of all steps, centimetres. */
  const drags = (film: readonly Pic[]): number => {
    const all: number[] = [];
    for (const k of [0, 1] as const) {
      let from: P3 | null = null;
      for (const p of film) {
        const at = p.air[k] ? null : p.ball[k];
        if (!at) from = null;
        else if (!from) all.push(0), (from = at);
        else all[all.length - 1] = Math.max(all[all.length - 1]!, Math.hypot(at[0] - from[0], at[2] - from[2]) * 100);
      }
    }
    return all.reduce((a, b) => a + b, 0) / all.length;
  };
  const w = (a: number) => ({ x: Math.cos(a), z: Math.sin(a) });
  it('stay where they stand, whatever somebody wears', () => {
    // Before: 6.1 to 6.8 in a circle, 11.6 to 13.7 in a small one, 20 to 28 where somebody runs to and fro.
    const ways: [string, number, (t: number) => { x: number; z: number }, number][] = [['a circle', 3, (t) => w(t * 3), 5], ['a small circle', 3, (t) => w(t * 6), 12], ['back at once', 1, (t) => w(t > 0 ? Math.PI : 0), 5.5], ['to and fro', 3, (t) => w((Math.floor(t / 0.35) % 2 ? 1 : -1) * 1.5), 14]];
    for (const weight of ['light', 'medium', 'heavy'] as const)
      for (const [name, long, wish, most] of ways) expect(drags(hero({ cls: 'warrior', hz: 144, long, before: 1.5, wish, each: (_r, h) => void (h.dress = { ...h.dress, weight }) })), `${weight}: ${name}`).toBeLessThan(most);
  }, 20000);
});

describe('what is in the hands', () => {
  const wears = (main: string, off: string, tuck = false) => (_r: Realm, h: Hero): void => void (h.dress = { ...h.dress, look: { ...h.dress.look, main, off }, tuck });
  interface Arms { joints: Record<string, ArrayLike<number>>; x: number; z: number; yaw: { x: number }; high: { x: number }; stop: Stop; pose: ArrayLike<number> }
  it('a greatsword is held by both and led by its edge', () => {
    let [cut, fast, gone] = [0, 0, 0];
    let was: number[] | null = null;
    hero({ cls: 'warrior', hz: 240, long: 1.6, before: 0.6, each: wears('blade', 'own', true), wish: (t) => ({ primary: t > 0 }), look: (t, body) => {
      const { joints: j } = body as Arms;
      const [m, l] = [j.weapon!, j.hand_l!];
      const tip = [0, 4, 8].map((r) => m[r + 3]! + m[r + 1]! * 1.3);
      if (t > 0.1) {
        // Along the grip, which goes from 0.30 m under the right hand to 0.13 over it.
        const d = [0, 4, 8].map((r) => l[r + 3]! - m[r + 3]!);
        const on = d[0]! * m[1]! + d[1]! * m[5]! + d[2]! * m[9]!;
        gone = Math.max(gone, Math.hypot(...d.map((v, i) => v - on * m[i * 4 + 1]!)), on - 0.13, -0.3 - on);
        const go = tip.map((v, i) => v - was![i]!);
        const v = Math.hypot(...go);
        // Only where it is on its way: at the ends it turns around.
        if (v * 240 > 14) [fast, cut] = [fast + 1, cut + Math.abs(go[0]! * m[0]! + go[1]! * m[4]! + go[2]! * m[8]!) / v];
      }
      was = tip;
    } });
    expect(fast).toBeGreaterThan(12);
    expect(cut / fast, 'how much of its way goes along the edge').toBeGreaterThan(0.85);
    expect(gone, 'metres beside the grip').toBeLessThan(0.09);
  });
  it('no weapon tumbles where two poses are mixed: the same turn may be written with either sign', () => {
    const [a, b] = [row(), row()];
    a.set([0.1, 0.7, 0.1, 0.7], HELD);
    b.set([-0.1, -0.7, -0.1, -0.7], HELD);
    toward(a, b, 0.5);
    [0.1, 0.7, 0.1, 0.7].forEach((v, i) => expect(a[HELD + i]).toBeCloseTo(v, 5));
    // In a plunge the point goes straight down and stays there until it is in the ground.
    let [low, high] = [0, -1];
    play({ ...plunges(5), cls: 'warrior', main: 'blade', hz: 144, look: (t, body) => {
      const up = (body as Arms).joints.weapon![5]!;
      if (low || up < -0.97) low++;
      if (low && t < 0.4) high = Math.max(high, up);
    } });
    expect(low).toBeGreaterThan(40);
    expect(high, 'how far the point ever looks up on its way down').toBeLessThan(-0.95);
  });
  it('the left arm carries what lies in it, and nothing jumps when it is needed for a blow', () => {
    const w = (t: number) => ({ x: t > 0.5 && t < 1.3 ? 1 : 0, primary: t > 1.6 && t < 1.7 });
    for (const [cls, off, high] of [['warlock', 'grimoire', 1.05], ['cleric', 'censer', 1.05], ['weaver', 'dagger', 0.85], ['gravimancer', 'buckler', 1.05], ['warrior', 'tower', 0.95]] as const) {
      const film = hero({ cls, hz: 144, long: 2.4, before: 0.8, each: wears('own', off), wish: w });
      const stands = film.find((p) => p.t > 0.3)!;
      expect(stands.at.hand_l![1], `${cls} with ${off}: the hand is up`).toBeGreaterThan(high);
      worst(film).forEach((v, i) => expect(v, `${cls} with ${off}: ${AT[i]![0]}`).toBeLessThan([1.2, 1.6, 2.4, 8.8, 5][i]!));
    }
  });
});

describe('the camera of a shooter', () => {
  it('can look so far down that the aim is beneath the feet, or nobody could plunge from behind the shoulder', () => {
    for (const up of [3, 5, 8, 12]) {
      const p = yard();
      const h = { x: 80, y: up, z: 80, yaw: 0, vx: 0, vz: 0, fast: false, air: true };
      const eye = new Eye();
      eye.toggle(0);
      for (let i = 0; i < 400; i++) {
        eye.look(0, 9);
        eye.update(p, h, { x: 80, y: 0, z: 80 }, 1 / 60, { calm: false, wide: 16 / 9, bob: 0, lag: 0 });
      }
      const [low, high] = [eye.way.y, eye.at.y];
      expect(low).toBeLessThan(0);
      const k = -high / low;
      // The rules want it within 2.4 metres (player/parkourCombat.ts, BENEATH).
      expect(Math.hypot(eye.at.x + eye.way.x * k - h.x, eye.at.z + eye.way.z * k - h.z), `${up} metres up`).toBeLessThan(2.4);
    }
  });
});

describe('the camera on a stair', () => {
  it('sees the legs of whoever goes or slides down', () => {
    const stair = yard(true);
    const film = hero({ cls: 'warrior', hz: 60, long: 9, before: 6, place: stair, tps: true, wish: () => ({ x: 1 }) });
    let [down, seen] = [0, 0];
    film.forEach((p, i) => {
      if (!i || p.root[1] > film[i - 1]!.root[1] - 0.02) return;
      down++;
      const knee: P3 = [p.root[0], p.root[1] + 0.4, p.root[2]];
      if (sees(stair, p.eye[0], p.eye[1], p.eye[2], ...knee)) seen++;
    });
    expect(down).toBeGreaterThan(20);
    expect(seen / down).toBeGreaterThan(0.9);
  });
});

describe('the camera in the air', () => {
  const hop: Stunt = { ...leaps(0), start: { x: 40 } };
  const highs = (film: readonly Pic[]): number[] => film.map((p) => p.eye[1]);
  it('does not pump with a jump', () => {
    const above = highs(play({ ...hop, cls: 'warrior', hz: 60 }));
    expect(Math.max(...above) - Math.min(...above), 'from above it stays where it is').toBeLessThan(0.05);
    const film = play({ ...hop, cls: 'warrior', hz: 60, tps: true });
    const [mine, eye] = [film.map((p) => p.root[1]), highs(film)];
    const rest = eye[eye.length - 1]!;
    const share = (Math.max(...eye) - rest) / Math.max(...mine);
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.95);
    expect(rest - Math.min(...eye), 'and gives way a little when the ground is there').toBeLessThan(0.14);
  });
  it('is never far away from somebody who comes straight down', () => {
    for (const p of play({ ...plunges(7), cls: 'warrior', hz: 60, tps: true })) expect(Math.abs(p.eye[1] - p.root[1] - TPS.up)).toBeLessThan(1.7);
  });
  it('looks down before the ground comes, and not in Eye-Comfort', () => {
    const nod = (calm: boolean): number => {
      const film = play({ ...drops(7.6), cls: 'warrior', hz: 60, tps: true, calm, before: 0.95, start: { ...drops(7.6).start } });
      return film[film.length - 1]!.way[1] - Math.min(...film.map((p) => p.way[1]));
    };
    expect(nod(false)).toBeGreaterThan(0.04);
    expect(nod(true)).toBeLessThan(0.005);
  });
  it('goes back a little for a kick and a dash and closer for the end of somebody, and not in Eye-Comfort', () => {
    const range = (s: Stunt, calm: boolean): number[] => {
      const film = play({ ...s, cls: 'warrior', hz: 60, tps: true, calm }).map((p) => p.fov);
      return [Math.min(...film), Math.max(...film)];
    };
    expect(range(dashes(), false)[1]).toBeGreaterThan(TPS.fov + 1);
    expect(range(finishes(), false)[0]).toBeLessThan(TPS.fov * 0.95);
    expect(range(finishes(), false)[0]).toBeGreaterThan(TPS.fov * 0.85);
    for (const s of [dashes(), finishes(), kicks()]) for (const v of range(s, true)) expect(v).toBeCloseTo(TPS.fov, 5);
  });
  it('is as wide, as far away and as far aside as the player wants it', () => {
    const at = (lens: { fov?: number; arm?: number }, side: 1 | 0 | -1): { fov: number; far: number; aside: number } => {
      const eye = new Eye();
      eye.toggle(0);
      eye.above = 0;
      eye.side = side;
      const h = { x: 60, y: 0, z: 80, yaw: 0, vx: 0, vz: 0, fast: false };
      for (let i = 0; i < 120; i++) eye.update(yard(), h, { x: 68, y: 1, z: 80 }, 1 / 60, { calm: false, wide: 1.6, ...lens });
      return { fov: eye.fov, far: h.x - eye.at.x, aside: eye.at.z - h.z };
    };
    expect(at({}, 1).fov).toBeCloseTo(TPS.fov);
    for (const fov of [60, 85, 105]) expect(at({ fov }, 1).fov).toBeCloseTo(fov);
    expect(at({ arm: 1.4 }, 1).far / at({}, 1).far).toBeCloseTo(1.4, 1);
    expect(at({}, 1).aside).toBeCloseTo(TPS.side, 1);
    expect(at({}, -1).aside).toBeCloseTo(-TPS.side, 1);
    expect(Math.abs(at({}, 0).aside)).toBeLessThan(0.01);
  });
  it('stays out of the stone in a shaft one cell wide and under a gallery', () => {
    /** Everything is rock four levels high but one cell, and beside it a way under a ceiling of 3.4 m. */
    const shaft: Place = yard();
    const [i, k] = [WALL / CELL - 1, 20];
    for (let b = 1; b < shaft.d - 1; b++) for (let a = 1; a < shaft.w - 1; a++) if ((a !== i || b !== k) && !(b === k && a < i)) shaft.level[b * shaft.w + a] = 6;
    for (let a = 1; a < i - 2; a++) shaft.high[k * shaft.w + a] = 3.8;
    for (let q = 0; q < 12; q++)
      for (const [name, s, x] of [['kick', kicks(), WALL - 0.43 - 2.2], ['dash', dashes(), 46]] as const) {
        const film = play({ ...s, place: shaft, start: { ...s.start, z: (k + 0.5) * CELL, x }, cls: 'warrior', hz: 60, tps: true, yaw: (q * Math.PI) / 6 });
        for (const p of film) expect(openAt(shaft, p.eye[0], p.eye[1], p.eye[2], 0.12), `${name} ${q}, ${p.t.toFixed(2)} s, ${p.eye.map((v) => v.toFixed(2)).join(' ')}`).toBe(true);
      }
  });
});

describe('a friend, over the line', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  /** One browser: it plays, it is told, and it draws everybody 60 times a second. */
  class Seat {
    readonly party: Party;
    readonly film: Pic[] = [];
    wish: (h: Hero) => Partial<Input> = () => ({});
    private readonly cast = new Cast();
    private readonly eye = new Eye();
    private t = 0;
    /** `whom` is filmed. */
    constructor(name: string, web: Web, place: Place, whom: number) {
      this.party = new Party({
        adapter: async () => web.adapter(), me: { token: `secret of ${name}`, name }, cls: 'reaper', changed: () => {}, over: () => {},
        desk: { stone: plainStone(4), module: 'expedition', seals: [], config: { ...PRESETS.standard }, lit: false },
        load: async (r) => void Object.assign(r.place, place),
      });
      setInterval(() => {
        const [r, h] = [this.party.realm, this.party.realm?.hero(this.party.seat)];
        if (!r || !h) return;
        this.t += 1 / 60;
        const a = this.party.frame(1 / 60, { ...IDLE({ x: h.x + 4, y: h.y + 1, z: h.z }), ...this.wish(h) });
        for (const n of this.party.news()) this.cast.tell(r, n);
        this.cast.begin(1 / 60, r, 1);
        for (const q of r.heroes) this.cast.hero(q, a, 1 / 60, () => undefined);
        this.cast.end();
        const q = r.hero(whom);
        if (q) this.film.push(picOf(this.cast, 'heroes', whom, this.t, 1 / 60, [q.ox + (q.x - q.ox) * a, q.oy + (q.y - q.oy) * a, q.oz + (q.z - q.oz) * a], this.eye));
      }, 1000 / 60);
    }
    get me(): Hero {
      return this.party.realm!.hero(this.party.seat)!;
    }
  }
  /** What the player sees of its own hero, and what the host sees of it. */
  const both = async (place: Place, from: number, wish: () => (h: Hero) => Partial<Input>, high = 0): Promise<[Pic[], Pic[]]> => {
    const web = new Web();
    const [a, b] = [new Seat('A', web, place, 1), new Seat('B', web, place, 1)];
    a.party.solo();
    await pass(300);
    void a.party.open();
    await pass(200);
    void b.party.join(a.party.code!);
    await pass(1200);
    a.party.realm!.bring(a.me, { x: 20, y: 0, z: 40 });
    a.party.realm!.bring(a.party.realm!.hero(1)!, { x: from, y: 0, z: 82 });
    await pass(500);
    if (high) {
      Object.assign(b.me, { y: high, oy: high, vy: 0, grounded: false });
      b.me.m.sprung = true;
    }
    for (const q of [a, b]) q.film.length = 0;
    b.wish = wish();
    await pass(1600);
    return [b.film, a.film];
  };
  const pressed = (when: (h: Hero) => boolean): ((h: Hero) => boolean) => {
    let was = false;
    return (h) => !was && (was = when(h));
  };
  it('has its hands on the real edge as well, and does not jerk more than for itself', async () => {
    const [own, seen] = await both(ledge(2), WALL - 7, () => {
      const jump = pressed((h) => h.x > WALL - 2.2);
      return (h) => ({ x: h.x < WALL + 3 ? 1 : 0, jump: jump(h), held: true });
    });
    for (const [film, who] of [[own, 'the player'], [seen, 'the host']] as const) {
      const far = film.map((p) => Math.max(gap(p.at.hand_r!, [WALL, 2 * RISE, 0]), gap(p.at.hand_l!, [WALL, 2 * RISE, 0])));
      expect(Math.min(...far), `${who}: metres from the edge`).toBeLessThan(0.05);
      expect(film[film.length - 1]!.root[1], who).toBeCloseTo(2 * RISE, 1);
      expect(Math.max(...film.map((p) => p.root[1])), `${who}: not over the edge first and back down then`).toBeLessThan(2 * RISE + 0.06);
    }
    // 60 pictures a second, and the place of a friend comes in packets.
    const [mine, theirs] = [worst(own), worst(seen)];
    theirs.forEach((v, i) => expect(v, `${AT[i]![0]}: ${mine[i]!.toFixed(1)} for the player`).toBeLessThan(Math.max(6, mine[i]! * 1.6)));
  });
  it('does not sink into the ground after a plunge', async () => {
    const [own, seen] = await both(yard(), 40, () => {
      const hit = pressed(() => true);
      return (h) => ({ primary: hit(h), aim: { x: h.x + 0.2, y: 0, z: h.z } });
    }, 6);
    for (const [film, who] of [[own, 'the player'], [seen, 'the host']] as const) {
      expect(film.some((p) => p.state === 26), `${who} sees a plunge`).toBe(true);
      expect(Math.min(...film.map((p) => p.root[1])), `${who}: the lowest it gets`).toBeGreaterThan(-0.03);
    }
  });
});
