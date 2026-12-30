import { describe, expect, it } from 'vitest';
import { BRAZIERS, CHARMS, CLASSES, CRAFTS, HALL, NIGHT, PILLARS, type ClassId, type Deed, type FoeId, type GiftId, type Input } from '../types';
import { DARK, FIRE, GIFTS, KINDLE, LOST, MOROK, needOf, ROOM, SPAWN } from './data';
import { World } from './world';

const STILL: Input = { x: 0, z: 0, aim: null, act: false };
const seats = (...classes: ClassId[]): { id: number; cls: ClassId; name: string }[] => classes.map((cls, id) => ({ id, cls, name: cls }));
/** A vault without waves, to try one thing at a time. */
const quiet = (classes: ClassId[] = ['warrior'], seed = 7): World => new World({ seed, heroes: seats(...classes), limits: { foes: 420, souls: 260 }, waves: false });
const night = (classes: ClassId[] = ['warrior'], seed = 7, limits = { foes: 420, souls: 260 }): World => new World({ seed, heroes: seats(...classes), limits });
const run = (w: World, seconds: number, inputs: Partial<Record<number, Input>> = {}): Deed[] => {
  const all: Deed[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.step(1 / 60, inputs);
    all.push(...w.deeds());
  }
  return all;
};
/** Always takes the first gift, so the night goes on. */
const pass = (w: World): void => {
  while (w.choice) for (const seat of Object.keys(w.choice.offers)) w.take(Number(seat), 0);
};
const put = (w: World, seat: number, x: number, z: number): void => {
  w.heroes[seat]!.x = x;
  w.heroes[seat]!.z = z;
};

describe('the clock', () => {
  it('does the same for the same seed, however the time is cut into frames', () => {
    const [a, b, c] = [night(), night(), night(['warrior'], 8)];
    for (let i = 0; i < 600; i++) {
      a.step(1 / 60, { 0: { ...STILL, x: 1 } });
      if (i % 4 === 0) b.step(4 / 60, { 0: { ...STILL, x: 1 } });
      c.step(1 / 60, { 0: { ...STILL, x: 1 } });
    }
    const look = (w: World): unknown => w.foes.map((f) => [f.id, f.kind, f.x, f.z, f.hp]);
    expect(a.foes.length).toBeGreaterThan(5);
    expect(look(b)).toEqual(look(a));
    expect(look(c)).not.toEqual(look(a));
    expect(a.time).toBeCloseTo(10);
  });

  it('is not thrown off by nonsense from a stick', () => {
    const w = night();
    for (const v of [NaN, Infinity, -Infinity]) run(w, 0.5, { 0: { x: v, z: 1, aim: v, act: true } });
    expect(Number.isFinite(w.heroes[0]!.x + w.heroes[0]!.z + w.heroes[0]!.face)).toBe(true);
    expect(w.shots.every((s) => Number.isFinite(s.vx + s.vz))).toBe(true);
    w.step(NaN, {});
    expect(w.time).toBeCloseTo(1.5);
  });

  it('gives what happened exactly once', () => {
    const w = quiet();
    w.add('bones', w.heroes[0]!.x + 1.5, w.heroes[0]!.z);
    const deeds = run(w, 3);
    expect(deeds.filter((d) => d.type === 'kill')).toHaveLength(1);
    expect(deeds.some((d) => d.type === 'swing')).toBe(true);
    expect(deeds.some((d) => d.type === 'hit')).toBe(true);
    expect(w.deeds()).toEqual([]);
  });
});

describe('deeds nobody asks for', () => {
  it('are forgotten one day, but blows go before anything that matters', () => {
    const w = quiet();
    for (let i = 0; i < 2000; i++) w.tell({ type: 'hit', x: 0, z: 0, amount: 1, crit: false, kind: 'bones' });
    w.end(true);
    const deeds = w.deeds();
    expect(deeds.length).toBeLessThan(500);
    expect(deeds.at(-1)).toEqual({ type: 'over', won: true });
  });
});

describe('the dead', () => {
  it('come out of the dark, in the hall and never in a column', () => {
    const w = night(['ranger', 'cleric']);
    const seen = new Set<number>();
    for (let i = 0; i < 60 * 60; i++) {
      w.step(1 / 60, { 0: { ...STILL, x: Math.cos(i / 200), z: Math.sin(i / 200) }, 1: STILL });
      pass(w);
      for (const h of w.heroes) h.hp = h.maxHp;
      for (const f of w.foes) {
        if (seen.has(f.id)) continue;
        seen.add(f.id);
        expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(HALL);
        for (const h of w.heroes) expect(Math.hypot(f.x - h.x, f.z - h.z)).toBeGreaterThan(SPAWN.near - 0.5);
        expect(Math.min(...w.heroes.map((h) => Math.hypot(f.x - h.x, f.z - h.z)))).toBeLessThan(SPAWN.far + 3);
        for (const [x, z, r] of PILLARS) expect(Math.hypot(f.x - x, f.z - z)).toBeGreaterThan(r);
      }
    }
    expect(seen.size).toBeGreaterThan(60);
  });

  it('do not fall together into one point', () => {
    const w = quiet();
    put(w, 0, 6, 0);
    for (let i = 0; i < 120; i++) w.add('bones', 14 + (i % 10) * 0.1, i * 0.05);
    for (let i = 0; i < 360; i++) {
      w.step(1 / 60, {});
      w.heroes[0]!.hp = 150;
      for (const f of w.foes) f.hp = 1e6;
    }
    let close = 0;
    for (const a of w.foes) for (const b of w.foes) if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 0.35) close++;
    expect(w.foes).toHaveLength(120);
    expect(close).toBeLessThan(12);
  });

  it('walk around columns, only a mara glides through', () => {
    const [x, z, r] = PILLARS[4]!;
    for (const kind of ['bones', 'mara'] as FoeId[]) {
      const w = quiet();
      put(w, 0, x + 5, z);
      const foe = w.add(kind, x - 4, z);
      let nearest = Infinity;
      for (let i = 0; i < 360 && Math.hypot(foe.x - x - 5, foe.z - z) > 1.5; i++) {
        w.step(1 / 60, {});
        foe.hp = 1e6;
        nearest = Math.min(nearest, Math.hypot(foe.x - x, foe.z - z));
      }
      expect(Math.hypot(foe.x - x - 5, foe.z - z), kind).toBeLessThan(1.6);
      if (kind === 'mara') expect(nearest).toBeLessThan(r);
      else expect(nearest).toBeGreaterThanOrEqual(r);
    }
  });

  it('are brought to another side when they are left behind', () => {
    const w = quiet();
    put(w, 0, -30, 0);
    const foe = w.add('crawler', 30, 0);
    foe.stun = 5;
    foe.hp = 5;
    run(w, 1);
    expect(w.foes).toHaveLength(1);
    expect(w.foes[0]!.id).not.toBe(foe.id);
    expect(w.foes[0]!.hp).toBe(5);
    expect(Math.hypot(w.foes[0]!.x + 30, w.foes[0]!.z)).toBeLessThan(LOST);
  });

  it('hurt whoever stands among them, but not all at the same moment', () => {
    const w = quiet(['warlock']);
    put(w, 0, 0, 20);
    for (let i = 0; i < 12; i++) w.add('bones', Math.cos(i) * 2, 20 + Math.sin(i) * 2).hp = 1e6;
    const deeds = run(w, 1.5);
    expect(deeds.some((d) => d.type === 'hurt')).toBe(true);
    expect(w.heroes[0]!.hp).toBeGreaterThan(0);
    expect(w.heroes[0]!.hp).toBeLessThan(85);
  });

  it('shoot from afar, and a champion warns before the blow comes down', () => {
    const w = quiet();
    put(w, 0, 0, 20);
    w.add('archer', 7, 20);
    run(w, 4);
    expect(w.heroes[0]!.hp).toBeLessThan(150);
    const k = quiet();
    put(k, 0, 0, 20);
    k.add('knight', 2.5, 20, { elite: true }).hp = 1e6;
    let warned = 0;
    for (let i = 0; i < 240 && k.heroes[0]!.hurt > 1; i++) {
      k.step(1 / 60, {});
      if (k.zones.some((zone) => zone.kind === 'warn')) warned++;
    }
    expect(warned).toBeGreaterThan(30);
    expect(k.heroes[0]!.hp).toBeLessThan(150);
  });

  it('come in greater numbers for more heroes, and never more than allowed', () => {
    const count = (classes: ClassId[], foes: number): [number, number] => {
      const w = night(classes, 3, { foes, souls: 260 });
      let most = 0;
      for (let i = 0; i < 60 * 30; i++) {
        w.step(1 / 30, {});
        pass(w);
        for (const h of w.heroes) [h.hp, h.x, h.z] = [h.maxHp, 3 + h.id, 3];
        most = Math.max(most, w.foes.length);
      }
      return [most, w.kills + w.foes.length];
    };
    const [one, four, few] = [count(['cleric'], 420), count(['cleric', 'cleric', 'cleric', 'cleric'], 420), count(['cleric'], 20)];
    expect(four[1]).toBeGreaterThan(one[1] * 1.8);
    expect(few[0]).toBeLessThanOrEqual(20);
  });

  it('make room for a champion and for Morok when the vault is full', () => {
    const w = night(['cleric'], 3, { foes: 20, souls: 80 });
    for (let i = 0; i < 20; i++) w.add('bones', 20, i - 10).hp = 1e6;
    for (const time of [79.9, NIGHT - 0.1]) {
      w.time = time;
      for (let i = 0; i < 30; i++) {
        w.step(1 / 60, {});
        pass(w);
        w.heroes[0]!.hp = 110;
        expect(w.foes.length).toBeLessThanOrEqual(20);
      }
    }
    expect(w.foes.some((f) => f.elite)).toBe(true);
    expect(w.foes.some((f) => f.kind === 'morok')).toBe(true);
  });
});

describe('light and dark', () => {
  it('weakens the dead in the light, and pays more for those in the dark', () => {
    const w = quiet();
    put(w, 0, 0, 30);
    w.heroes[0]!.stats.crit = 0;
    const [near, far] = [w.add('bones', 4, 0), w.add('bones', 0, -30)];
    near.hp = far.hp = near.maxHp = far.maxHp = 1000;
    w.strike(near, 100, 0);
    w.strike(far, 100, 0);
    expect(1000 - near.hp).toBeCloseTo(100 * FIRE.weak);
    expect(1000 - far.hp).toBeCloseTo(100);
    w.strike(near, 1e5, 0);
    w.strike(far, 1e5, 0);
    expect(w.souls).toHaveLength(2);
    expect(w.souls[1]!.worth / w.souls[0]!.worth).toBeCloseTo(DARK.worth);
  });

  it('makes the dead quicker in the dark', () => {
    const w = quiet();
    put(w, 0, 0, 20);
    w.fire = 0;
    const foe = w.add('bones', 0, 10);
    foe.speed = 2;
    run(w, 1);
    expect(foe.z - 10).toBeCloseTo(2 * DARK.speed, 1);
  });

  it('heals slowly beside the fire', () => {
    const w = quiet();
    w.heroes[0]!.hp = 50;
    run(w, 10);
    expect(w.heroes[0]!.hp).toBeGreaterThan(55);
    put(w, 0, 0, 28);
    const hp = w.heroes[0]!.hp;
    run(w, 5);
    expect(w.heroes[0]!.hp).toBeCloseTo(hp);
  });

  it('burns down, and souls and embers feed the fire', () => {
    const w = quiet();
    const [fire, light] = [w.fire, w.fireR];
    run(w, 30);
    expect(w.fire).toBeLessThan(fire);
    expect(w.fireR).toBeLessThan(light);
    const low = w.fire;
    w.soul(w.heroes[0]!.x, w.heroes[0]!.z, needOf(1) * 0.9);
    run(w, 0.5);
    expect(w.fire).toBeGreaterThan(low);
    expect(w.xp).toBeGreaterThan(0);
    const fed = w.fire;
    w.drop('ember', w.heroes[0]!.x, w.heroes[0]!.z);
    const deeds = run(w, 0.5);
    expect(w.fire - fed).toBeGreaterThan(FIRE.ember * 0.9);
    expect(deeds.some((d) => d.type === 'drop' && d.kind === 'ember')).toBe(true);
  });

  it('kindles a brazier in six seconds: a gift for everybody, once, and light around it', () => {
    const w = quiet(['warrior', 'cleric']);
    const [x, z] = BRAZIERS[1]!;
    put(w, 0, x - 1.5, z);
    run(w, KINDLE.time - 0.5);
    expect(w.choice).toBeNull();
    expect(w.braziers[1]!.lit).toBeGreaterThan(0.8);
    const deeds = run(w, 1);
    expect(deeds).toContainEqual({ type: 'brazier', index: 1, lit: true, x, z });
    expect(w.choice?.why).toBe('brazier');
    expect(Object.keys(w.choice!.offers)).toEqual(['0', '1']);
    pass(w);
    expect(w.lit(x + 4, z)).toBe(true);
    w.braziers[1]!.lit = 0;
    run(w, KINDLE.time + 1);
    expect(w.braziers[1]!.lit).toBe(1);
    expect(w.choice).toBeNull();
  });

  it('calls a crowd when a brazier begins to burn', () => {
    const count = (lit: number): number => {
      const w = night();
      run(w, 1);
      w.braziers[0]!.lit = lit;
      put(w, 0, w.braziers[0]!.x + 1.5, w.braziers[0]!.z);
      run(w, 0.5);
      return w.foes.length;
    };
    expect(count(0.99)).toBeGreaterThan(count(0) + 7);
  });

  it('lets a brazier cool down when nobody stays with it', () => {
    const w = quiet();
    const [x, z] = BRAZIERS[0]!;
    put(w, 0, x + 1.5, z);
    run(w, 3);
    const warm = w.braziers[0]!.lit;
    put(w, 0, 0, 5);
    run(w, 3);
    expect(w.braziers[0]!.lit).toBeLessThan(warm);
  });

  it('gets an ember from every champion', () => {
    const w = quiet();
    put(w, 0, 0, 30);
    w.strike(w.add('knight', 0, -20, { elite: true }), 1e6, 0);
    expect(w.drops.map((d) => d.kind)).toContain('ember');
    expect(w.deeds().some((d) => d.type === 'kill' && d.elite)).toBe(true);
  });
});

describe('souls and gifts', () => {
  const level = (w: World): void => w.gain(needOf(w.level) - w.xp, 0);

  it('stops the dead while everybody chooses, ten seconds with friends', () => {
    const w = quiet(['warrior', 'ranger']);
    const foe = w.add('bones', 10, 5);
    level(w);
    w.step(1 / 60, {});
    expect(w.phase).toBe('choose');
    expect(w.level).toBe(2);
    expect(w.choice!.left).toBeCloseTo(10, 1);
    const [x, time] = [foe.x, w.time];
    run(w, 2);
    expect([foe.x, w.time]).toEqual([x, time]);
    w.take(0, 2);
    const offer = w.choice!.offers[0]![2]!;
    expect(w.heroes[0]!.gifts[offer.gift]).toBe(1);
    expect(w.phase).toBe('choose');
    w.take(0, 1);
    expect(w.choice!.taken).toEqual({ 0: 2 });
    const first = w.choice!.offers[1]![0]!.gift;
    run(w, 8.1);
    expect(w.phase).toBe('play');
    expect(w.choice).toBeNull();
    expect(w.heroes[1]!.gifts[first]).toBe(1);
  });

  it('waits as long as it takes when one plays alone', () => {
    const w = quiet();
    level(w);
    run(w, 60);
    expect(w.choice!.left).toBe(Infinity);
    w.take(0, 9);
    w.take(3, 0);
    expect(w.phase).toBe('choose');
    w.take(0, 1);
    expect(w.phase).toBe('play');
  });

  it('asks again for every level when several come at once', () => {
    const w = quiet();
    w.gain(needOf(1) + needOf(2) + 1, 0);
    w.step(1 / 60, {});
    expect(w.level).toBe(3);
    w.take(0, 0);
    expect(w.phase).toBe('choose');
    w.take(0, 0);
    expect(w.phase).toBe('play');
  });

  it('offers three different gifts, only of the own class, and no more kinds than a hero can hold', () => {
    for (const cls of CLASSES) {
      const w = quiet([cls], CLASSES.indexOf(cls) + 1);
      const h = w.heroes[0]!;
      for (let i = 0; i < 90; i++) {
        level(w);
        w.step(1 / 60, {});
        if (!w.choice) break;
        const offers = w.choice.offers[0]!;
        expect(new Set(offers.map((o) => o.gift)).size).toBe(offers.length);
        for (const o of offers) {
          expect(GIFTS[o.gift].of ?? cls).toBe(cls);
          expect(o.level).toBe((h.gifts[o.gift] ?? 0) + 1);
          expect(o.max).toBe(GIFTS[o.gift].max);
          expect(o.level).toBeLessThanOrEqual(o.max);
        }
        if (i < 20) expect(offers).toHaveLength(3);
        w.take(0, i % offers.length);
        const held = Object.keys(h.gifts).map((id) => GIFTS[id as GiftId].kind);
        expect(held.filter((k) => k === 'boon').length).toBeLessThanOrEqual(ROOM.boons);
        expect(held.filter((k) => k === 'charm').length).toBeLessThanOrEqual(ROOM.charms);
        expect(held.filter((k) => k !== 'boon').length).toBeLessThanOrEqual(ROOM.fighting);
      }
      // Everything is full: the souls go into the fire, and nobody is asked for nothing.
      expect(w.phase).toBe('play');
      expect(w.level).toBeGreaterThan(45);
    }
  });

  it('puts souls together instead of losing them', () => {
    const w = quiet(['warrior'], 2);
    put(w, 0, 0, 30);
    for (let i = 0; i < 1000; i++) w.soul(Math.cos(i) * (5 + (i % 25)), Math.sin(i) * (5 + (i % 25)) - 5, 1);
    w.step(1 / 60, {});
    expect(w.souls.length).toBeLessThanOrEqual(260);
    expect(w.souls.reduce((sum, s) => sum + s.worth, 0) + w.xp).toBeCloseTo(1000);
  });

  it('leaves out an old heart before an ember when too much lies around', () => {
    const w = quiet();
    put(w, 0, 0, 30);
    for (let i = 0; i < 40; i++) w.drop('heart', i - 20, 0);
    w.drop('ember', 0, -20);
    expect(w.drops.length).toBeLessThanOrEqual(24);
    expect(w.drops.at(-1)!.kind).toBe('ember');
  });

  it('gives as many souls when fewer dead are allowed', () => {
    const [all, few] = [night(), night(['warrior'], 7, { foes: 60, souls: 80 })];
    const worth = (w: World): number => {
      const foe = w.add('bones', 0, -20);
      w.strike(foe, 1e6, 0);
      return w.souls.at(-1)!.worth;
    };
    expect(worth(few)).toBeGreaterThan(worth(all) * 2);
  });

  it('brings all souls near with a lure and heals with a heart', () => {
    const w = quiet();
    const h = w.heroes[0]!;
    for (let i = 0; i < 20; i++) w.soul(-20 + i, 20, 0.1);
    h.hp = 20;
    w.drop('lure', h.x, h.z);
    w.drop('heart', h.x, h.z);
    const deeds = run(w, 3);
    expect(w.souls).toHaveLength(0);
    expect(deeds.filter((d) => d.type === 'soul')).toHaveLength(20);
    expect(h.hp).toBeGreaterThan(40);
  });
});

describe('falling and getting up', () => {
  it('lets a friend raise a fallen hero in three seconds', () => {
    const w = quiet(['warrior', 'ranger']);
    put(w, 0, 5, 0);
    put(w, 1, 8, 0);
    w.wound(w.heroes[0]!, 1e4);
    expect(w.heroes[0]!.down).toBe(true);
    run(w, 1);
    expect(w.heroes[0]!.revive).toBe(0);
    put(w, 1, 6, 0);
    run(w, 1.5);
    expect(w.heroes[0]!.revive).toBeGreaterThan(0.4);
    const deeds = run(w, 1.7);
    expect(w.heroes[0]!.down).toBe(false);
    expect(w.heroes[0]!.hp).toBeGreaterThan(30);
    expect(deeds.some((d) => d.type === 'rise' && d.hero === 0)).toBe(true);
  });

  it('ends when all have fallen', () => {
    const w = quiet(['warrior', 'ranger']);
    for (const h of w.heroes) w.wound(h, 1e4);
    const deeds = run(w, 0.1);
    expect(w.phase).toBe('over');
    expect(w.outcome).toMatchObject({ won: false, level: 1 });
    expect(deeds).toContainEqual({ type: 'over', won: false });
  });

  it('raises a lone hero once, for half of the fire', () => {
    const w = quiet();
    const h = w.heroes[0]!;
    const foe = w.add('bones', h.x + 1, h.z);
    foe.hp = 1e6;
    w.wound(h, 1e4);
    const fire = w.fire;
    run(w, 3);
    expect(h.down).toBe(false);
    expect(w.fire).toBeLessThan(fire * 0.55);
    expect(Math.hypot(foe.x - h.x, foe.z - h.z)).toBeGreaterThan(1.5);
    // For a moment nothing can hurt who has just got up.
    w.wound(h, 1e5);
    expect(h.down).toBe(false);
    run(w, 2);
    w.wound(h, 1e5);
    run(w, 0.1);
    expect(w.outcome?.won).toBe(false);
  });

  it('takes the shield first, and after a wound only a harder blow counts for a moment', () => {
    const w = quiet();
    const h = w.heroes[0]!;
    h.shield = 5;
    h.stats.guard = 1;
    w.wound(h, 10);
    expect([h.hp, h.shield]).toEqual([145, 0]);
    w.wound(h, 10);
    expect(h.hp).toBe(145);
    w.wound(h, 16);
    expect(h.hp).toBe(139);
    run(w, 0.5);
    const hp = h.hp;
    w.wound(h, 10);
    expect(h.hp).toBe(hp - 10);
  });
});

describe('weapons', () => {
  it('fight by themselves, each class in its own way', () => {
    for (const cls of CLASSES) {
      const w = quiet([cls]);
      put(w, 0, 0, 20);
      for (let i = 0; i < 6; i++) w.add('crawler', 5 + i * 0.6, 20);
      const deeds = run(w, 8);
      expect(w.heroes[0]!.kills, cls).toBe(6);
      expect(w.heroes[0]!.dealt, cls).toBeGreaterThan(70);
      expect(deeds.some((d) => d.type === 'swing'), cls).toBe(true);
    }
  });

  it('go where the player aims', () => {
    for (const cls of ['warrior', 'warlock', 'ranger'] as ClassId[]) {
      const w = quiet([cls]);
      put(w, 0, 0, 20);
      const [right, left] = [w.add('bones', 2, 20), w.add('bones', -2.4, 20)];
      right.hp = left.hp = right.maxHp = left.maxHp = 1e5;
      right.stun = left.stun = 99;
      run(w, 2, { 0: { ...STILL, aim: Math.PI } });
      // Orbs circle around on their own, so more is enough.
      expect(1e5 - left.hp, cls).toBeGreaterThan((1e5 - right.hp) * 1.5);
    }
  });

  it('have a skill that is ready again after a while', () => {
    const ways: Record<ClassId, string> = { warrior: 'slam', warlock: 'ring', ranger: 'rain', cleric: 'bless' };
    for (const cls of CLASSES) {
      const w = quiet([cls]);
      const h = w.heroes[0]!;
      put(w, 0, 0, 20);
      const foe = w.add('bones', 3.4, 20);
      foe.hp = foe.maxHp = 1e5;
      foe.stun = 99;
      h.hp = 20;
      const act = { 0: { ...STILL, act: true } };
      const deeds = run(w, 0.2, act);
      expect(deeds.filter((d) => d.type === 'cast'), cls).toHaveLength(1);
      expect(w.zones.map((zone) => zone.kind), cls).toContain(ways[cls]);
      expect(h.wait).toBeGreaterThan(h.waitMax - 0.3);
      expect(h.cast).toBeLessThan(0.3);
      expect(run(w, h.waitMax - 0.5, act).filter((d) => d.type === 'cast'), cls).toHaveLength(0);
      expect(run(w, 0.5, act).filter((d) => d.type === 'cast'), cls).toHaveLength(1);
      if (cls === 'cleric') expect(h.hp).toBeGreaterThan(55);
      else expect(foe.hp).toBeLessThan(1e5 - 20);
      if (cls === 'warrior') expect(Math.hypot(foe.x, foe.z - 20)).toBeGreaterThan(3.4);
    }
  });

  it('raise fallen friends with the blessing', () => {
    const w = quiet(['cleric', 'warrior']);
    put(w, 0, 0, 20);
    put(w, 1, 6, 20);
    w.wound(w.heroes[1]!, 1e4);
    run(w, 0.1, { 0: { ...STILL, act: true } });
    expect(w.heroes[1]!.down).toBe(false);
    expect(w.heroes[1]!.shield).toBeGreaterThan(0);
  });

  /** A crowd that cannot die, around a hero who cannot either. How much one gift changes there. */
  const trial = (cls: ClassId, gifts: Partial<Record<GiftId, number>>, tough = true): World => {
    const w = quiet([cls, 'ranger'], 11);
    put(w, 0, 0, 27);
    put(w, 1, 0, -30);
    for (const id in gifts) for (let i = 0; i < gifts[id as GiftId]!; i++) w.grant(w.heroes[0]!, id as GiftId);
    for (let i = 0; i < 14; i++) {
      const foe = w.add('bones', Math.cos(i * 2.4) * (2 + (i % 9)), 24 + Math.sin(i * 2.4) * (2 + (i % 5)));
      if (tough) foe.hp = foe.maxHp = 1e6;
    }
    for (let i = 0; i < 600; i++) {
      w.step(1 / 60, { 0: { ...STILL, x: Math.sin(i / 60) } });
      w.heroes[0]!.hp = Math.max(50, w.heroes[0]!.hp);
      w.heroes[1]!.hp = 95;
    }
    return w;
  };

  it('hit harder with every charm and every craft that is about hitting', () => {
    const softer: GiftId[] = ['rime', 'bell', 'bulwark', 'mercy', 'vow', 'pyre'];
    for (const cls of CLASSES) {
      const bare = trial(cls, {}).heroes[0]!.dealt;
      for (const id of [...CHARMS, ...CRAFTS[cls]] as GiftId[]) {
        if (softer.includes(id)) continue;
        const one = trial(cls, { [id]: 1 }).heroes[0]!.dealt;
        const all = trial(cls, { [id]: GIFTS[id].max }).heroes[0]!.dealt;
        expect(one / bare, `${cls} ${id} 1`).toBeGreaterThan(1.05);
        expect(all / one, `${cls} ${id} full`).toBeGreaterThan(1.05);
      }
    }
  });

  it('do what the other gifts promise', () => {
    // Cold and barbs slow.
    expect(trial('warrior', { rime: 1 }).foes.some((f) => f.slowed)).toBe(true);
    expect(trial('warrior', {}).foes.some((f) => f.slowed)).toBe(false);
    expect(trial('ranger', { barbs: 1 }).foes.some((f) => f.slowed)).toBe(true);
    // The burning dead blow up.
    expect(trial('warlock', { pyre: 4 }, false).heroes[0]!.kills).toBeGreaterThanOrEqual(trial('warlock', {}, false).heroes[0]!.kills);
    // The bulwark lets less through.
    const [w, b] = [quiet(), quiet()];
    b.grant(b.heroes[0]!, 'bulwark');
    for (const one of [w, b]) one.wound(one.heroes[0]!, 50);
    expect(b.heroes[0]!.hp).toBeGreaterThan(w.heroes[0]!.hp);
    // A vow shields by itself, and mercy heals more.
    const v = quiet(['cleric', 'warrior']);
    put(v, 0, 0, 26);
    put(v, 1, 1, 26);
    v.heroes[1]!.hp = 50;
    const p = quiet(['cleric', 'warrior']);
    put(p, 0, 0, 26);
    put(p, 1, 1, 26);
    p.heroes[1]!.hp = 50;
    v.grant(v.heroes[0]!, 'vow');
    v.grant(v.heroes[0]!, 'mercy');
    run(v, 9.5);
    run(p, 9.5);
    expect(v.heroes[1]!.shield).toBeGreaterThan(0);
    expect(v.heroes[1]!.hp).toBeGreaterThan(p.heroes[1]!.hp + 5);
  });

  it('help in quieter ways too', () => {
    const pair = (gift: GiftId): [World, World] => {
      const both: [World, World] = [quiet(), quiet()];
      both[1].grant(both[1].heroes[0]!, gift);
      return both;
    };
    const seconds = (gift: GiftId, time: number, look: (w: World) => number, before: (w: World) => void = () => {}): [number, number] => {
      const [a, b] = pair(gift).map((w) => {
        before(w);
        run(w, time);
        return look(w);
      });
      return [a!, b!];
    };
    const [soulless, wise] = seconds('wisdom', 0.5, (w) => w.xp, (w) => w.soul(w.heroes[0]!.x, w.heroes[0]!.z, 2));
    expect(wise).toBeGreaterThan(soulless * 1.05);
    const [dim, bright] = seconds('lantern', 60, (w) => w.fire);
    expect(bright).toBeGreaterThan(dim + 0.02);
    const [ill, well] = seconds('mend', 10, (w) => w.heroes[0]!.hp, (w) => (w.heroes[0]!.hp = 50));
    expect(well).toBeGreaterThan(ill + 4);
    // In the light of a lantern the dead are weaker.
    const [w, l] = pair('lantern');
    const lost = [w, l].map((one) => {
      put(one, 0, 0, 25);
      one.heroes[0]!.stats.crit = 0;
      const foe = one.add('bones', 0, 28);
      foe.hp = 1000;
      one.strike(foe, 100, 0);
      return 1000 - foe.hp;
    });
    expect(lost[1]!).toBeGreaterThan(lost[0]! * 1.04);
  });

  it('push back a crowd with a bell or a bulwark', () => {
    const far = (gifts: Partial<Record<GiftId, number>>, seconds = 0.4): number => {
      const w = quiet();
      put(w, 0, 0, 20);
      for (const id in gifts) w.grant(w.heroes[0]!, id as GiftId);
      const ring = Array.from({ length: 10 }, (_, i) => w.add('bones', Math.cos(i * 0.63) * 1.5, 20 + Math.sin(i * 0.63) * 1.5));
      for (const f of ring) f.hp = 1e6;
      run(w, seconds);
      return ring.reduce((sum, f) => sum + Math.hypot(f.x, f.z - 20), 0) / 10;
    };
    expect(far({ bulwark: 1 })).toBeGreaterThan(far({}) + 0.5);
    expect(far({ bell: 1 }, 1.4)).toBeGreaterThan(far({}, 1.4) + 0.5);
  });

  it('shows the fire that circles, and the aura', () => {
    const w = quiet(['warlock', 'cleric']);
    expect(w.heroes[0]!.orbs).toBe(2);
    expect(w.heroes[1]!.aura).toBeGreaterThan(2);
    w.grant(w.heroes[0]!, 'orbs');
    w.grant(w.heroes[0]!, 'wisps');
    expect(w.heroes[0]!.orbs).toBe(4);
    w.grant(w.heroes[1]!, 'wisps');
    expect(w.heroes[1]!.orbs).toBe(1);
    expect(w.heroes[1]!.orbitR).toBeGreaterThan(1);
    const before = w.heroes[1]!.aura;
    w.grant(w.heroes[1]!, 'halo');
    expect(w.heroes[1]!.aura).toBeGreaterThan(before);
  });
});

describe('Morok', () => {
  const dawn = (classes: ClassId[] = ['warrior']): World => {
    const w = quiet(classes);
    w.time = NIGHT - 0.05;
    return w;
  };

  it('comes when the night is over', () => {
    const w = dawn();
    const deeds = run(w, 0.2);
    expect(w.foes.filter((f) => f.kind === 'morok')).toHaveLength(1);
    expect(deeds.some((d) => d.type === 'morok' && d.stage === 1)).toBe(true);
    run(w, 5);
    expect(w.foes.filter((f) => f.kind === 'morok')).toHaveLength(1);
  });

  it('can hardly be hurt while the braziers are out', () => {
    const w = dawn();
    w.heroes[0]!.stats.crit = 0;
    run(w, 0.1);
    const morok = w.foes.find((f) => f.kind === 'morok')!;
    put(w, 0, -morok.x, -morok.z);
    morok.x = 30;
    morok.z = 0;
    run(w, 1 / 60);
    const hurt = (): number => {
      const before = morok.hp;
      w.strike(morok, 100, 0);
      return before - morok.hp;
    };
    expect(hurt()).toBeCloseTo(100 * MOROK.cold);
    for (const b of w.braziers) b.lit = 1;
    expect(hurt()).toBeCloseTo(100 * (MOROK.cold + 4 * MOROK.warm));
  });

  it('blows out braziers, throws dark bolts, warns of his blows, calls maras and has three stages', () => {
    const w = dawn();
    for (const b of w.braziers) b.lit = 1;
    const seen = { dark: 0, warn: 0, out: 0, mara: 0, stages: new Set<number>() };
    for (let i = 0; i < 60 * 80; i++) {
      w.step(1 / 60, { 0: { ...STILL, x: Math.cos(i / 90), z: Math.sin(i / 90) } });
      w.heroes[0]!.hp = 150;
      for (const d of w.deeds()) {
        if (d.type === 'brazier' && !d.lit) seen.out++;
        if (d.type === 'morok') seen.stages.add(d.stage);
      }
      pass(w);
      if (w.shots.some((s) => s.kind === 'dark')) seen.dark++;
      if (w.zones.some((zone) => zone.kind === 'warn')) seen.warn++;
      if (w.foes.some((f) => f.kind === 'mara')) seen.mara++;
      const morok = w.foes.find((f) => f.kind === 'morok')!;
      if (i === 60 * 40) morok.hp = morok.maxHp * 0.6;
      if (i === 60 * 60) morok.hp = morok.maxHp * 0.3;
    }
    for (const key of ['dark', 'warn', 'out', 'mara'] as const) expect(seen[key], key).toBeGreaterThan(0);
    expect([...seen.stages]).toEqual([1, 2, 3]);
  });

  it('is the end of the night when he falls', () => {
    const w = dawn(['ranger', 'cleric']);
    run(w, 0.1);
    w.strike(w.foes.find((f) => f.kind === 'morok')!, 1e9, 0);
    const deeds = run(w, 0.1);
    expect(w.outcome).toMatchObject({ won: true });
    expect(w.phase).toBe('over');
    expect(deeds).toContainEqual({ type: 'over', won: true });
  });
});

describe('guests', () => {
  it('walk by themselves, but not faster than they are', () => {
    const w = quiet(['warrior', 'ranger']);
    put(w, 1, 5, 5);
    const speed = w.heroes[1]!.stats.speed;
    w.place(1, 5, 5, 0, false);
    for (let i = 1; i <= 60; i++) {
      w.step(1 / 60, { 1: { ...STILL, x: -1 } });
      if (i % 4 === 0) expect(w.place(1, 5 + (speed * i) / 60, 5, 0, true)).toBe(true);
    }
    // The input of a guest does not move him a second time.
    expect(w.heroes[1]!.x).toBeCloseTo(5 + speed);
    expect(w.place(1, 5 + speed + 14, 5, 0, true)).toBe(false);
    expect(w.heroes[1]!.x).toBeLessThan(5 + speed + 10);
    expect(w.heroes[1]!.back).toBe(1);
  });

  it('may be late with their packets', () => {
    const w = quiet(['warrior', 'ranger']);
    put(w, 1, 5, 5);
    w.place(1, 5, 5, 0, true);
    run(w, 1);
    expect(w.place(1, 5 + w.heroes[1]!.stats.speed, 5, 0, true)).toBe(true);
    expect(w.heroes[1]!.x).toBeCloseTo(5 + w.heroes[1]!.stats.speed);
    // Nothing was heard for a while: he does not run on the spot.
    run(w, 1);
    expect(w.heroes[1]!.moving).toBe(false);
  });

  it('cannot stand in a column, and nonsense is refused', () => {
    const w = quiet(['warrior', 'ranger']);
    const [x, z, r] = PILLARS[0]!;
    put(w, 1, x + r + 1, z);
    w.place(1, x + r + 1, z, 0, false);
    run(w, 1);
    w.place(1, x, z, 0, true);
    expect(Math.hypot(w.heroes[1]!.x - x, w.heroes[1]!.z - z)).toBeGreaterThan(r);
    const at = w.heroes[1]!.x;
    expect(w.place(1, NaN, 3, 0, true)).toBe(false);
    expect(w.place(1, 1e9, Infinity, NaN, true)).toBe(false);
    expect(w.heroes[1]!.x).toBe(at);
    expect(w.place(3, 0, 5, 0, true)).toBe(false);
  });

  it('wait outside while the connection is lost, and come back to the fire', () => {
    const w = quiet(['warrior', 'ranger']);
    put(w, 1, 20, 0);
    w.gone(1, true);
    const foe = w.add('bones', 19, 0);
    run(w, 3);
    expect(w.heroes[1]!.hp).toBe(95);
    expect(foe.x).toBeLessThan(17);
    w.gain(needOf(1), 0);
    w.step(1 / 60, {});
    // Nobody waits for somebody who is not there, but his gift is kept for him.
    expect(w.choice!.taken[1]).toBe(0);
    w.take(0, 0);
    expect(w.phase).toBe('play');
    expect(Object.keys(w.heroes[1]!.gifts)).toHaveLength(1);
    w.gone(1, false);
    expect(Math.hypot(w.heroes[1]!.x, w.heroes[1]!.z)).toBeLessThan(4);
    expect(w.heroes[1]!.gone).toBe(false);
  });

  it('do not lose the night for the others when they leave', () => {
    const w = quiet(['warrior', 'ranger']);
    w.wound(w.heroes[1]!, 1e4);
    w.gone(1, true);
    run(w, 1);
    expect(w.phase).toBe('play');
    w.wound(w.heroes[0]!, 1e4);
    run(w, 0.1);
    expect(w.phase).toBe('over');
  });
});

describe('work', () => {
  it('moves four hundred of the dead in far less than a frame', () => {
    const w = quiet(['warlock', 'ranger', 'cleric', 'warrior']);
    for (const cls of w.heroes) for (const id of [...CHARMS, ...CRAFTS[cls.cls]].slice(0, 6) as GiftId[]) w.grant(cls, id);
    for (let i = 0; i < 400; i++) w.add((['bones', 'crawler', 'archer', 'mara'] as const)[i % 4]!, Math.cos(i) * (6 + (i % 20)), Math.sin(i) * (6 + (i % 20)));
    const start = performance.now();
    for (let i = 0; i < 600; i++) {
      w.step(1 / 60, { 0: { ...STILL, x: 1 }, 1: { ...STILL, z: 1 } });
      for (const f of w.foes) f.hp = 1e6;
      for (const h of w.heroes) h.hp = h.maxHp;
      w.deeds();
    }
    const each = (performance.now() - start) / 600;
    console.log(`a step with ${w.foes.length} dead: ${each.toFixed(3)} ms`);
    expect(w.foes.length).toBe(400);
    expect(each).toBeLessThan(4);
  });
});
