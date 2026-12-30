import type { ClassId } from '../player/classes';
import { Realm, type Setup } from '../realm/realm';
import { IDLE, type Foe, type FoeKind, type Hero, type Input, type News } from '../realm/types';
import { hall } from './hall';

/** What the tests of the rules need again and again. */
export const DT = 1 / 60;
export const make = (cls: ClassId = 'warrior', place = hall(), more: Partial<Setup> = {}): Realm => new Realm({ place, heroes: [{ id: 0, cls, name: 'A', local: true }], seed: 7, mode: 'depths', ...more });
export const run = (r: Realm, seconds: number, input: (h: Hero, t: number) => Partial<Input> = () => ({})): News[] => {
  const all: News[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const h = r.heroes[0]!;
    r.step(DT, { 0: { ...IDLE({ x: h.x + Math.cos(h.yaw) * 4, y: h.y + 1.1, z: h.z + Math.sin(h.yaw) * 4 }), ...input(h, t) } });
    all.push(...r.take());
  }
  return all;
};
/** Somebody who stands still and takes everything. */
export const dummy = (r: Realm, x: number, z: number, y = 0): Foe => r.spawn('dummy', x, y, z)!;
/** One of the dead who is awake but does nothing by itself for a long while. */
export const calm = (r: Realm, kind: FoeKind, x: number, z: number, hp = 1e6): Foe => Object.assign(r.spawn(kind, x, 0, z)!, { act: 'rest', long: 999, hp, max: hp });
/** Looks along x from where the hero stands. */
export const east = (h: Hero, far = 3): Pick<Input, 'aim'> => ({ aim: { x: h.x + far, y: h.y + 1.1, z: h.z } });
export const has = <E extends News['e']>(all: readonly News[], e: E): Extract<News, { e: E }>[] => all.filter((n): n is Extract<News, { e: E }> => n.e === e);
