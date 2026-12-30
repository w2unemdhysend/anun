import { describe, expect, it } from 'vitest';
import { packNow, readNow } from '../link/pack';
import { readHost } from '../link/talk';
import { Follow, Turn } from '../network/interpolate';
import { FALLEN, HALE, helpers, RAISE, RING, WAIT, waits, type Lying } from '../network/revive';
import { Realm } from '../realm/realm';
import { IDLE, type Input, type News } from '../realm/types';
import { hall } from './hall';

const lying = (): Lying => ({ down: 0.001, raise: 0, begs: false });
/** Lets time go by until something happens, and says what and when. */
function until(l: Lying, by: number[], o: { friends?: boolean; lives?: number; dt?: number; most?: number } = {}): { what: string; at: number } {
  const dt = o.dt ?? 1 / 60;
  for (let t = 0; t < (o.most ?? 60); t += dt) {
    const what = waits(l, by, o.friends ?? true, o.lives ?? 4, dt);
    if (what !== 'lies') return { what, at: t + dt };
  }
  return { what: 'lies', at: o.most ?? 60 };
}

describe('raising a friend', () => {
  it('takes three seconds in the ring, whatever the frame rate', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
      const r = until(lying(), [1], { dt });
      expect(r.what).toBe('raised');
      expect(Math.abs(r.at - RAISE)).toBeLessThan(dt * 2);
    }
  });
  it('goes faster with more hands, and with a hand that has learned it', () => {
    expect(until(lying(), [1, 1]).at).toBeLessThan(RAISE * 0.75);
    expect(until(lying(), [0.7]).at).toBeCloseTo(RAISE * 0.7, 1);
  });
  it('sinks slowly when nobody is there any more, and is not lost at once', () => {
    const l = lying();
    until(l, [1], { most: 2 });
    const was = l.raise;
    expect(was).toBeGreaterThan(0.6);
    until(l, [], { most: 1 });
    expect(l.raise).toBeLessThan(was);
    expect(l.raise).toBeGreaterThan(was - 0.4);
    until(l, [], { most: 10 });
    expect(l.raise).toBe(0);
  });
  it('spends no shared life while a friend is on their feet, until the wait is over', () => {
    const r = until(lying(), []);
    expect(r.what).toBe('life');
    expect(r.at).toBeCloseTo(WAIT, 1);
  });
  it('spends one soon for whoever is alone or does not want to wait', () => {
    expect(until(lying(), [], { friends: false }).at).toBeCloseTo(FALLEN, 1);
    expect(until({ ...lying(), begs: true }, []).at).toBeCloseTo(FALLEN, 1);
  });
  it('lets one lie there without lives as long as a friend can come, and is over when nobody can', () => {
    expect(until(lying(), [], { lives: 0 }).what).toBe('lies');
    expect(until(lying(), [1], { lives: 0 }).what).toBe('raised');
    expect(until(lying(), [], { lives: 0, friends: false }).what).toBe('over');
  });
  it('counts only friends who stand in the ring, on the same floor', () => {
    const at = (x: number, y = 0, more = {}) => ({ id: 2, x, y, z: 0, down: 0, gone: false, help: 1, ...more });
    const h = { id: 1, x: 0, y: 0, z: 0 };
    expect(helpers(h, [at(RING - 0.1)])).toEqual([1]);
    expect(helpers(h, [at(RING + 0.1), at(0.5, 3), at(0.5, 0, { down: 1 }), at(0.5, 0, { gone: true }), at(0.1, 0, { id: 1 })])).toEqual([]);
  });
});

describe('friends between two packets', () => {
  /** Somebody who runs in a circle, told 20 times a second and late now and then. */
  function run(lost: (i: number) => boolean) {
    const f = new Follow(16);
    const at = (t: number) => ({ x: Math.cos(t * 1.2) * 5, y: 0, z: Math.sin(t * 1.2) * 5 });
    const v = (t: number) => ({ x: -Math.sin(t * 1.2) * 6, y: 0, z: Math.cos(t * 1.2) * 6 });
    const b = { ...at(0), vx: 0, vy: 0, vz: 0, ox: 0, oy: 0, oz: 0 };
    let [most, off, last] = [0, 0, -1];
    for (let i = 1; i < 600; i++) {
      const t = i / 60;
      const n = Math.floor(t * 20);
      if (n !== last) {
        last = n;
        if (!lost(n)) f.hear(at(t), v(t));
      }
      const was = { ...b };
      f.step(b as never, 1 / 60);
      if (i < 60) continue;
      most = Math.max(most, Math.hypot(b.x - was.x, b.z - was.z));
      off = Math.max(off, Math.hypot(b.x - at(t).x, b.z - at(t).z));
    }
    return { most, off };
  }
  it('move evenly: no step is much longer than the speed allows', () => {
    const { most, off } = run(() => false);
    expect(most).toBeLessThan((6 / 60) * 1.35);
    expect(off).toBeLessThan(0.5);
  });
  it('stay in place when one packet in five is lost', () => {
    const { most, off } = run((n) => n % 5 === 0);
    expect(most).toBeLessThan((6 / 60) * 1.6);
    expect(off).toBeLessThan(0.6);
  });
  it('turn the short way round and never past the goal', () => {
    const t = new Turn(18);
    t.now = 3.0;
    t.to = -3.0;
    let way = 0;
    for (let i = 0; i < 60; i++) {
      const was = t.now;
      t.step(1 / 60);
      let d = t.now - was;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      expect(d).toBeGreaterThanOrEqual(0);
      way += d;
    }
    expect(way).toBeCloseTo(Math.PI * 2 - 6, 2);
  });
});

describe('a fallen friend in the realm', () => {
  const DT = 1 / 60;
  const party = (n = 2) => new Realm({ place: hall(), heroes: Array.from({ length: n }, (_, id) => ({ id, cls: 'warrior' as const, name: 'A', local: id === 0 })), seed: 7, mode: 'depths' });
  const go = (r: Realm, s: number, input: Partial<Input> = {}): News[] => {
    const all: News[] = [];
    for (let t = 0; t < s; t += DT) {
      r.step(DT, Object.fromEntries(r.heroes.map((h) => [h.id, { ...IDLE({ x: h.x + 4, y: h.y + 1, z: h.z }), ...(h.local ? input : {}) }])));
      all.push(...r.take());
    }
    return all;
  };
  const near = (r: Realm) => Object.assign(r.heroes[0]!, { x: r.heroes[1]!.x + 1, z: r.heroes[1]!.z });
  const far = (r: Realm) => Object.assign(r.heroes[0]!, { x: r.heroes[1]!.x + 8, z: r.heroes[1]!.z });

  it('gets up on the spot with half of the health, and no life of the party is spent', () => {
    const r = party();
    const h = r.heroes[1]!;
    near(r);
    r.hurt(h, 1e6, 0, 0, 0);
    expect(h.down).toBeGreaterThan(0);
    const [x, z, lives] = [h.x, h.z, r.portals];
    go(r, 1.5);
    expect(h.raise).toBeGreaterThan(0.4);
    const all = go(r, 1.7);
    expect(h.down).toBe(0);
    expect(h.hp).toBe(Math.round(h.max * HALE));
    expect(Math.hypot(h.x - x, h.z - z)).toBeLessThan(1);
    expect(r.portals).toBe(lives);
    expect(all.some((n) => n.e === 'wake' && n.id === 1 && n.by === 0)).toBe(true);
  });
  it('waits when nobody comes, and then a life takes them back', () => {
    const r = party();
    const h = r.heroes[1]!;
    far(r);
    r.hurt(h, 1e6, 0, 0, 0);
    const lives = r.portals;
    go(r, WAIT - 1);
    expect(h.down).toBeGreaterThan(0);
    expect(r.portals).toBe(lives);
    go(r, 1.5);
    expect(h.down).toBe(0);
    expect(r.portals).toBe(lives - 1);
  });
  it('can ask for the way back by holding the key of use', () => {
    const r = party();
    const h = r.heroes[0]!;
    far(r);
    r.hurt(h, 1e6, 0, 0, 0);
    const lives = r.portals;
    go(r, 3);
    expect(h.down).toBeGreaterThan(0);
    go(r, 0.2, { use: true });
    go(r, 0.1);
    expect(h.down).toBe(0);
    expect(r.portals).toBe(lives - 1);
  });
  it('makes the party lose only when all lie there and no life is left', () => {
    const r = party();
    r.portals = 0;
    far(r);
    r.hurt(r.heroes[1]!, 1e6, 0, 0, 0);
    go(r, 6);
    expect(r.phase).not.toBe('lost');
    r.hurt(r.heroes[0]!, 1e6, 0, 0, 0);
    go(r, FALLEN + 0.2);
    expect(r.phase).toBe('lost');
  });
});

describe('raising over the line', () => {
  it('goes to the guests in the packets, and the news say who has done it', () => {
    const r = new Realm({ place: hall(), heroes: [0, 1].map((id) => ({ id, cls: 'warrior' as const, name: 'A', local: id === 0 })), seed: 7, mode: 'depths' });
    r.hurt(r.heroes[1]!, 1e6, 0, 0, 0);
    r.heroes[1]!.raise = 0.5;
    const now = readNow(packNow(r, 1, 1, r.heroes[0]!))!;
    expect(now.heroes).toHaveLength(2);
    expect(now.heroes[0]).toMatchObject({ seat: 0, down: false, raise: 0 });
    expect(now.heroes[1]!.down).toBe(true);
    expect(now.heroes[1]!.raise).toBeCloseTo(0.5, 2);
    expect(now.foes).toHaveLength(r.foes.length);
    for (const by of [0, -1]) expect(readHost({ t: 'news', round: 1, list: [{ e: 'wake', id: 1, by }], push: [], put: null, warp: 0, b: null })).toMatchObject({ list: [{ e: 'wake', id: 1, by }] });
  });
});
