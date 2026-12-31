import { describe, expect, it } from 'vitest';
import { snapped } from '../camera/snap';
import { PRESETS, presetOf, sandbox } from '../config/sandbox';
import { haven } from '../hideout/haven';
import { plainStone, reroll, stone, terms, TOP, waystone, type Waystone } from '../maps/waystones';
import { jumpSpeed } from '../player/moves';
import { brew } from '../player/weave';
import { Realm, type Setup } from '../realm/realm';
import { IDLE, type Foe, type Hero, type Input, type News } from '../realm/types';
import { floorAt } from '../world/ground';
import { CELL, PIT, RISE } from '../world/plan';
import { hall } from './hall';

const DT = 1 / 60;
const make = (cls: Setup['heroes'][number]['cls'] = 'warrior', place = hall(), more: Partial<Setup> = {}) => new Realm({ place, heroes: [{ id: 0, cls, name: 'A', local: true }], seed: 7, mode: 'depths', ...more });
const run = (r: Realm, seconds: number, input: (h: Hero, t: number) => Partial<Input> = () => ({})): News[] => {
  const all: News[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const h = r.heroes[0]!;
    r.step(DT, { 0: { ...IDLE({ x: h.x + Math.cos(h.yaw) * 4, y: h.y + 1.1, z: h.z + Math.sin(h.yaw) * 4 }), ...input(h, t) } });
    all.push(...r.take());
  }
  return all;
};
const once = (at: number, press: Partial<Input>) => (_: Hero, t: number): Partial<Input> => (t >= at && t < at + DT ? press : {});
const dummy = (r: Realm, x: number, z: number, y = 0): Foe => r.spawn('dummy', x, y, z)!;

describe('a hero in the realm', () => {
  it('cannot be hurt in the first part of a roll, and can after it', () => {
    const r = make();
    const h = r.heroes[0]!;
    run(r, DT * 2, once(0, { roll: true, x: 1 }));
    r.hurt(h, 20, 0, 0, 0);
    expect(h.hp).toBe(h.max);
    run(r, 0.4);
    r.hurt(h, 20, 0, 0, 0);
    expect(h.hp).toBeLessThan(h.max);
  });

  it('rolls out of a blow that has begun', () => {
    const r = make();
    const all = run(r, 0.7, (_, t) => ({ special: t < 0.1, aim: { x: 23, y: 1, z: 20 }, roll: t >= 0.2 && t < 0.2 + DT, x: t >= 0.2 ? -1 : 0 }));
    expect(all.some((n) => n.e === 'act')).toBe(true);
    expect(all.some((n) => n.e === 'boom')).toBe(false);
    expect(r.heroes[0]!.x).toBeLessThan(17);
  });

  it('jumps higher where things weigh less', () => {
    const top = (gravity: number) => {
      const r = make('ranger', hall(), { config: { ...PRESETS.standard, gravity } });
      let y = 0;
      run(r, 2.6, (h, t) => {
        y = Math.max(y, h.y);
        return { jump: t < DT };
      });
      return y;
    };
    expect(top(1)).toBeGreaterThan(1.5);
    expect(top(0.35)).toBeGreaterThan(top(1) * 2.4);
    expect(top(1.6)).toBeLessThan(top(1));
  });

  it('is thrown back by a heavy blow in the air, and a blow at the ground lifts', () => {
    const top = (heavy: boolean) => {
      const r = make('weaver');
      let y = 0;
      run(r, 1.6, (h, t) => {
        y = Math.max(y, h.y);
        return { jump: t < DT, heavy: heavy && t > 0.05 && t < 0.3, aim: { x: h.x + 0.5, y: h.y - 3, z: h.z } };
      });
      return y;
    };
    expect(top(true)).toBeGreaterThan(top(false) + 0.8);
    expect(jumpSpeed(22)).toBeGreaterThan(8);
  });

  it('comes back to firm ground after a fall into a pit, with less health', () => {
    const p = hall();
    for (let k = 1; k <= 10; k++) for (let i = 7; i <= 8; i++) p.kind[k * p.w + i] = PIT;
    const r = make('warrior', p);
    const all = run(r, 2.5, (_, t) => ({ x: t < 1.6 ? 1 : 0 }));
    const h = r.heroes[0]!;
    expect(all.some((n) => n.e === 'pit')).toBe(true);
    expect(h.hp).toBeLessThan(h.max);
    expect(h.y).toBeCloseTo(0, 3);
    expect(h.x).toBeLessThan(7 * CELL);
  });

  it('flies up from a vent', () => {
    const p = hall();
    for (let k = 1; k <= 10; k++) for (let i = 8; i <= 10; i++) p.level[k * p.w + i] = 2;
    p.pads.push({ x: 24, y: 0, z: 20, to: { x: 36, y: 2 * RISE, z: 20 }, over: 2, look: 'vent' });
    const r = make('warrior', p);
    const all = run(r, 2.6, (_, t) => ({ x: t < 1 ? 1 : 0 }));
    expect(all.some((n) => n.e === 'pad')).toBe(true);
    expect(r.heroes[0]!.y).toBeCloseTo(2 * RISE, 3);
  });
});

describe('blows', () => {
  it('against a wall hurt more, stun, and say so', () => {
    const harm = (x: number) => {
      const p = hall();
      p.start = { x, y: 0, z: 20 };
      const r = make('warrior', p);
      const d = dummy(r, x + 2.4, 20);
      const all = run(r, 1.2, (h, t) => ({ heavy: t < 0.1, aim: { x: h.x + 3, y: 1, z: 20 } }));
      return { all, stun: d.stun, sum: all.reduce((n, e) => n + (e.e === 'hit' ? e.n : 0), 0) };
    };
    const open = harm(16);
    const wall = harm(38.6);
    expect(open.all.some((n) => n.e === 'splat')).toBe(false);
    expect(wall.all.some((n) => n.e === 'splat')).toBe(true);
    expect(wall.all.some((n) => n.e === 'hit' && n.how === 'splat')).toBe(true);
    expect(wall.sum).toBeGreaterThan(open.sum + 10);
    expect(wall.stun).toBeGreaterThan(0);
  });

  it('send one into the next', () => {
    const p = hall();
    p.start = { x: 10, y: 0, z: 20 };
    const r = make('warrior', p);
    dummy(r, 12.4, 20);
    const second = dummy(r, 15.5, 20);
    const all = run(r, 1, (h, t) => ({ heavy: t < 0.1, aim: { x: h.x + 3, y: 1, z: 20 } }));
    expect(all.some((n) => n.e === 'hit' && n.how === 'bowl' && n.id === second.id)).toBe(true);
    expect(second.x).toBeGreaterThan(15.8);
  });

  it('reach somebody on a balcony when the pointer is on them', () => {
    const p = hall();
    for (let i = 1; i <= 10; i++) for (let k = 1; k <= 3; k++) p.level[k * p.w + i] = 2;
    p.start = { x: 20, y: 0, z: 26 };
    const r = make('ranger', p);
    const d = dummy(r, 20, 12, 2 * RISE);
    const eye = { x: 20, y: 18, z: 38 };
    const way = { x: 0, y: d.y + 1.1 - eye.y, z: d.z - eye.z };
    const n = Math.hypot(way.x, way.y, way.z);
    const aim = snapped(p, { ...eye, dx: way.x / n, dy: way.y / n, dz: way.z / n }, r.foes)!;
    expect(aim.id).toBe(d.id);
    expect(run(r, 1.2, () => ({ primary: true, aim })).some((e) => e.e === 'hit' && e.id === d.id)).toBe(true);
  });

  it('take the woven elements along: fire bursts, frost leaves ice that melts', () => {
    const r = make('weaver');
    run(r, 0.5, (_, t) => ({ element: t < DT || (t > 0.2 && t < 0.2 + DT) || (t > 0.4 && t < 0.4 + DT) ? 'fire' : null }));
    expect(r.heroes[0]!.weave).toEqual(['fire', 'fire', 'fire']);
    expect(r.heroes[0]!.sparks).toBeLessThan(1);
    const all = run(r, 1, (_, t) => ({ heavy: t < 0.1 }));
    expect(r.heroes[0]!.weave).toEqual([]);
    expect(all.some((n) => n.e === 'boom' && n.how === 'fire')).toBe(true);
    run(r, 6);
    run(r, 1.2, (_, t) => ({ element: t < DT ? 'frost' : null, heavy: t > 0.1 && t < 0.3 }));
    expect(r.place.ice).toHaveLength(1);
    run(r, 9);
    expect(r.place.ice).toHaveLength(0);
  });

  it('weave two kinds into something new', () => {
    expect(brew([])).toBeNull();
    expect(brew(['fire', 'frost'])!.how).toBe('steam');
    expect(brew(['storm', 'frost'])!.stun).toBeGreaterThan(brew(['storm', 'storm'])!.stun);
    expect(brew(['storm'])!.jumps).toBe(2);
  });

  it('set off barrels, one after the other', () => {
    const p = hall();
    p.barrels.push({ x: 26, y: 0, z: 20 }, { x: 28.5, y: 0, z: 20 });
    const r = make('warlock', p);
    const d = dummy(r, 27.2, 21.2);
    const all = run(r, 2, (_, t) => ({ primary: t < 0.3, aim: { x: 26, y: 0.6, z: 20 } }));
    expect(all.filter((n) => n.e === 'boom' && n.how === 'oil')).toHaveLength(2);
    expect(all.some((n) => n.e === 'hit' && n.id === d.id)).toBe(true);
  });
});

describe('the dead', () => {
  it('wake up, come and strike, and a roll through the blow costs nothing', () => {
    const p = hall();
    p.packs.push({ x: 30, y: 0, z: 20, room: 0, kinds: ['b'], elite: false });
    const still = make('warrior', p);
    run(still, 6);
    expect(still.heroes[0]!.hp).toBeLessThan(still.heroes[0]!.max);
    const quick = make('warrior', p);
    run(quick, 6, () => {
      const f = quick.foes[0];
      return { roll: !!f && f.act === 'wind' && f.long - f.t < 0.1, z: 1 };
    });
    expect(quick.heroes[0]!.hp).toBe(quick.heroes[0]!.max);
  });

  it('do not get through a wall and find the way around', () => {
    const p = hall();
    for (let k = 1; k <= 8; k++) p.kind[k * p.w + 6] = 0;
    p.start = { x: 14, y: 0, z: 10 };
    const r = make('warrior', p);
    const f = r.spawn('bones', 34, 0, 10)!;
    f.act = 'walk';
    run(r, 14);
    expect(f.x).toBeLessThan(24);
  });

  it('move the same way every time', () => {
    const play = () => {
      const s = stone(77, 3);
      const r = new Realm({ stone: s, heroes: [{ id: 0, cls: 'weaver', name: 'A', local: true }], seed: 5, mode: 'depths' });
      for (const f of r.foes.slice(0, 12)) Object.assign(f, { act: 'walk', x: r.heroes[0]!.x + (f.id % 5) - 2, z: r.heroes[0]!.z + 3, y: r.heroes[0]!.y });
      run(r, 4, (_, t) => ({ primary: true, x: Math.sin(t), z: Math.cos(t), roll: Math.floor(t * 60) % 80 === 0 }));
      return r.foes.map((f) => [f.id, f.x, f.y, f.z, f.hp]);
    };
    expect(play()).toEqual(play());
  });
});

describe('a run', () => {
  const s: Waystone = { ...plainStone(31337), biome: 'nave' };
  const inside = () => {
    const r = new Realm({ stone: s, heroes: [{ id: 0, cls: 'ranger', name: 'A', local: true }], seed: 5, mode: 'depths' });
    const h = r.heroes[0]!;
    Object.assign(h, { x: r.place.boss!.x + 8, z: r.place.boss!.z, y: r.place.boss!.y, max: 1e6, hp: 1e6 });
    return r;
  };
  it('shuts the sanctum behind the heroes, and opens it when its master falls', () => {
    const r = inside();
    const all = run(r, 3);
    expect(r.phase).toBe('boss');
    expect(all.some((n) => n.e === 'gate' && n.shut)).toBe(true);
    const g = r.place.gates[0]!;
    expect(floorAt(r.place, (g.i + 0.5) * CELL, (g.k + 0.5) * CELL)).toBe(Infinity);
    const boss = r.foes.find((f) => f.kind === 'morok')!;
    r.harm(boss, 1e9, r.heroes[0]!, {});
    const end = run(r, 1);
    expect(r.phase).toBe('won');
    expect(end.some((n) => n.e === 'end' && n.won)).toBe(true);
    expect(Number.isFinite(floorAt(r.place, (g.i + 0.5) * CELL, (g.k + 0.5) * CELL))).toBe(true);
  });
  it('gives four tries, one for every portal', () => {
    const r = make('warrior', hall());
    expect(r.portals).toBe(4);
    for (let n = 3; n >= 0; n--) {
      r.hurt(r.heroes[0]!, 1e6, 0, 0, 0);
      run(r, 5);
      expect(r.portals).toBe(n);
      expect(r.heroes[0]!.down).toBe(0);
    }
    r.hurt(r.heroes[0]!, 1e6, 0, 0, 0);
    run(r, 4);
    expect(r.phase).toBe('lost');
  });
});

describe('the sanctuary', () => {
  it('has the table in the middle, a place for every hero, four portals and somebody to hit', () => {
    const p = haven();
    expect(p.pedestals).toHaveLength(8);
    expect(p.portals).toHaveLength(4);
    expect(p.dummies.length).toBeGreaterThan(1);
    for (const q of [p.altar, ...p.pedestals, ...p.portals, ...p.dummies]) expect(floorAt(p, q.x, q.z)).toBeCloseTo(q.y, 3);
  });
  it('counts what a dummy takes, and the dummy comes back to its place', () => {
    const p = haven();
    const d = p.dummies[0]!;
    p.start = { x: d.x - 2, y: d.y, z: d.z };
    const r = new Realm({ place: p, heroes: [{ id: 0, cls: 'gravimancer', name: 'A', local: true }], seed: 1, mode: 'haven' });
    run(r, 1, (h, t) => ({ heavy: t < 0.1, aim: { x: d.x, y: h.y + 1, z: d.z } }));
    expect(r.meter.sum).toBeGreaterThan(20);
    const f = r.foes[0]!;
    expect(Math.hypot(f.x - d.x, f.z - d.z)).toBeGreaterThan(1);
    run(r, 6);
    expect(Math.hypot(f.x - d.x, f.z - d.z)).toBeLessThan(0.1);
  });
});

describe('stones and sliders', () => {
  it('give the same stone for the same seed, and nothing for rubbish', () => {
    expect(stone(5, 3)).toEqual(stone(5, 3));
    expect(waystone(JSON.parse(JSON.stringify(stone(5, 3))))).toEqual(stone(5, 3));
    for (const bad of [null, 5, {}, { ...stone(5, 3), tier: 99 }, { ...stone(5, 3), biome: 'x' }, { ...stone(5, 3), affixes: ['x'] }]) expect(waystone(bad)).toBeNull();
    expect(plainStone(9)).toMatchObject({ tier: 1, rarity: 'plain', affixes: [] });
    expect(reroll(stone(5, 7), 99).tier).toBe(7);
  });
  it('get harder and richer with the tier and with every affix', () => {
    const plain = terms({ ...plainStone(1), tier: 1 });
    const top = terms({ ...plainStone(1), tier: TOP });
    expect(top.hp).toBeGreaterThan(plain.hp * 3);
    expect(top.gain).toBeGreaterThan(plain.gain);
    expect(terms({ ...plainStone(1), affixes: ['stout', 'many'] }).hp).toBeCloseTo(1.35);
    expect(terms({ ...plainStone(1), affixes: ['many'] }).order.mods!.packs).toBeCloseTo(1.4);
  });
  it('stay within their limits', () => {
    expect(sandbox({ gravity: 99, knock: -4, pace: NaN, drops: 2 })).toEqual({ gravity: 1.6, knock: 0.5, pace: 1, drops: 2, glass: 1 });
    expect(presetOf(sandbox(PRESETS.chaos))).toBe('chaos');
    expect(presetOf({ ...PRESETS.chaos, gravity: 1.1 })).toBeNull();
  });
});

describe('bodies in one and the same spot', () => {
  it('an archer right inside a hero does not lose its place, nor does the hero', () => {
    const r = make();
    const h = r.heroes[0]!;
    const f = r.spawn('archer', h.x, h.y, h.z)!;
    Object.assign(f, { act: 'walk', x: h.x, y: h.y, z: h.z, vx: 0, vz: 0, rest: 5 });
    run(r, 0.5);
    for (const b of [h, f]) expect(Number.isFinite(b.x + b.y + b.z + b.vx + b.vz)).toBe(true);
    expect(Math.hypot(f.x - h.x, f.z - h.z)).toBeGreaterThan(0.3);
  });

  it('two of the dead come apart', () => {
    const r = make();
    const h = r.heroes[0]!;
    const [a, b] = [r.spawn('bones', h.x + 6, h.y, h.z)!, r.spawn('bones', h.x + 6, h.y, h.z)!];
    for (const f of [a, b]) Object.assign(f, { act: 'walk', x: h.x + 6, y: h.y, z: h.z });
    run(r, 0.6);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.r);
  });

  it('nobody in the fourteen lands wakes up inside somebody else', () => {
    const twice: string[] = [];
    for (let id = 1; id <= 42; id++) {
      const s = stone(id, 3);
      const r = new Realm({ stone: s, heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }], seed: s.seed, mode: 'depths' });
      r.foes.forEach((f, i) => r.foes.slice(0, i).some((o) => Math.hypot(o.x - f.x, o.z - f.z) < 0.4 && Math.abs(o.y - f.y) < 1) && twice.push(`${s.biome} ${id} ${f.kind}`));
    }
    expect(twice).toEqual([]);
  });
});
