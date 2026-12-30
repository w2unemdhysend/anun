import { describe, expect, it } from 'vitest';
import { PATH_IDS, PATHS } from '../classes/paths';
import { kit } from '../classes/kit';
import { CARD_IDS, CARDS, cleanCards, fits, gainOf, odds, offer, turned, type CardId } from '../items/cards';
import { canUse, CHOICE, found, HAND_FAR, offerChoice, picks, priceOf, use, WARD, worth, type Stand } from '../items/economy';
import { BUDGET, Chains, DEEP, weightOf } from '../items/procChain';
import { cleanSatchel, count, EVERY, FOE_ITEMS, foeGains, gains, GRADES, isShard, ITEM_IDS, ITEMS, LIMITS, ofGrade, SHARDS, SPARE, type ItemId, type Satchel } from '../items/items';
import { readGuest, readHost, readNews } from '../link/talk';
import { adopt, Mirror, wholeOf } from '../link/mirror';
import { plainStone } from '../maps/waystones';
import { readRun } from '../modes/run';
import { CLASSES, PLANS, type ClassId } from '../player/classes';
import { Realm, type Harm } from '../realm/realm';
import type { Foe, Hero, News } from '../realm/types';
import { cardText, filled, itemText, thingsEn, thingsUk } from '../words/items';
import { calm, DT, east, has, make, run } from './act';
import { hall } from './hall';

type Free = { rnd: () => number };
const dull = (r: Realm): Realm => (((r as unknown as Free).rnd = () => 0.99), r);
const lucky = (r: Realm): Realm => (((r as unknown as Free).rnd = () => 0), r);
/** A hall with one hero who has these things. */
const having = (items: Satchel, cls: ClassId = 'warrior', cards = {}): Realm => {
  const r = make(cls);
  Object.assign(r.items, items);
  r.heroes[0]!.cards = cards;
  run(r, DT);
  r.grow(0);
  return dull(r);
};
const hero = (r: Realm): Hero => r.heroes[0]!;
const lost = (f: Foe): number => f.max - f.hp;
/** What a blow of a hundred does. */
const blow = (r: Realm, o: Harm = {}, f = calm(r, 'bones', 23, 20)): number => {
  const before = f.hp;
  r.harm(f, 100, hero(r), o);
  return before - f.hp;
};
const stand = (o: Partial<Stand>): Stand => ({ kind: 'chest', x: 21, y: 0, z: 20, turn: 0, size: 0, item: null, cost: 0, set: -1, used: false, ...o });

describe('what a satchel gives', () => {
  it('has at least 26 kinds in four grades, and all eight themes', () => {
    expect(ITEM_IDS.length).toBeGreaterThanOrEqual(26);
    expect(new Set(ITEM_IDS).size).toBe(ITEM_IDS.length);
    for (const id of ['whetstone', 'spurs', 'oakheart', 'cinder', 'rime', 'thunderstone', 'fang', 'sinker'] as const) expect(ITEM_IDS).toContain(id);
    for (const g of GRADES) expect(ofGrade(g).length, g).toBeGreaterThanOrEqual(4);
    expect(new Set(ITEM_IDS.map((id) => ITEMS[id].theme)).size).toBe(8);
    for (const id of ITEM_IDS) expect(ITEMS[id].look.length, id).toBeGreaterThan(20);
  });
  it('grows with every further one: evenly, or a little less each time', () => {
    for (const id of ITEM_IDS) {
      const at = (n: number): number[] => {
        const g = gains({ [id]: n });
        return Object.entries(g).filter(([k, v]) => v !== gains({})[k as keyof typeof g]).map(([, v]) => v);
      };
      const [one, two, three] = [at(1), at(2), at(3)];
      expect(one.length, id).toBeGreaterThan(0);
      expect(two, id).not.toEqual(one);
      expect(three, id).not.toEqual(two);
      const steps = one.map((v, i) => [Math.abs(two[i]! - v), Math.abs(three[i]! - two[i]!)] as const);
      if (ITEMS[id].grows === 'bends') expect(steps.some(([a, b]) => b < a - 1e-9), id).toBe(true);
      else expect(steps.some(([a, b]) => Math.abs(a - b) < 1e-9), id).toBe(true);
    }
  });
  it('keeps what the first eight did', () => {
    const g = gains({ whetstone: 2, oakheart: 1, spurs: 1, sinker: 1, fang: 1, cinder: 2 });
    expect(g.dmg).toBeCloseTo(1.24, 5);
    expect(g.hp).toBeCloseTo(1.12, 5);
    expect(g.speed).toBeCloseTo(1.07, 3);
    expect(g.push).toBeCloseTo(1.18, 3);
    expect(g.leech).toBeCloseTo(0.012, 5);
    expect(g.burn).toBeCloseTo(1 - 0.86 ** 2, 5);
  });
  it('ends where rules and packets end, however many somebody has', () => {
    const g = gains(Object.fromEntries(ITEM_IDS.map((id) => [id, 5000])));
    for (const [k, v] of Object.entries(g)) expect(Number.isFinite(v), k).toBe(true);
    expect(g.speed).toBeLessThanOrEqual(LIMITS.speed);
    expect(g.haste).toBeLessThanOrEqual(LIMITS.haste);
    expect(g.cool).toBeGreaterThanOrEqual(LIMITS.cool);
    expect(g.moss).toBeLessThanOrEqual(LIMITS.moss);
    for (const p of [g.burn, g.chill, g.arc, g.crit, g.lens, g.reap]) expect(p).toBeLessThanOrEqual(1);
    const r = having({ oakheart: 5000 });
    expect(hero(r).max).toBe(LIMITS.health);
    const f = foeGains(Object.fromEntries(FOE_ITEMS.map((id) => [id, 500])));
    expect(f.speed).toBeLessThan(1.36);
    expect(f.plate).toBeLessThan(0.51);
  });
  it('is cleaned when it comes from elsewhere', () => {
    expect(cleanSatchel({ whetstone: 3, ironshard: 2, nonsense: 4, spurs: -1, rime: 1.5, fang: '2', coil: 1e9 })).toEqual({ whetstone: 3, ironshard: 2, coil: 999 });
    expect(cleanSatchel(null)).toEqual({});
  });
});

describe('each thing does what its line says', () => {
  const ratio = (id: ItemId, n: number, o: Harm = {}, before: (r: Realm) => void = () => {}): number => {
    const [a, b] = [having({}), having({ [id]: n })];
    before(a);
    before(b);
    return blow(b, o) / blow(a, o);
  };
  it('whetstone: more harm', () => expect(ratio('whetstone', 5)).toBeCloseTo(1.6, 2));
  it('spurs: faster feet', () => {
    const far = (items: Satchel) => {
      const r = having(items);
      run(r, 1, () => ({ x: 1 }));
      return hero(r).x - 20;
    };
    expect(far({ spurs: 5 }) / far({})).toBeGreaterThan(1.2);
  });
  it('oakheart: more health, and at once', () => {
    const r = having({});
    const { max } = hero(r);
    for (let i = 0; i < 5; i++) found(r, 'oakheart', hero(r), 0, 'gift');
    expect(hero(r).max / max).toBeCloseTo(1.6, 1);
    expect(hero(r).hp).toBe(hero(r).max);
  });
  it('cinder sets on fire, rime chills', () => {
    const r = lucky(having({ cinder: 1, rime: 1 }));
    const f = calm(r, 'bones', 23, 20);
    blow(r, {}, f);
    run(r, DT);
    expect(f.burning).toBeGreaterThan(0);
    expect(f.ail.chilled).toBeGreaterThan(0);
    const bare = lucky(having({}));
    const g = calm(bare, 'bones', 23, 20);
    blow(bare, {}, g);
    run(bare, DT);
    expect(g.burning + g.ail.chilled).toBeLessThanOrEqual(0);
  });
  it('thunderstone: a spark jumps on to the next one', () => {
    const r = lucky(having({ thunderstone: 1 }));
    const [f, next] = [calm(r, 'bones', 23, 20), calm(r, 'bones', 25, 21)];
    blow(r, {}, f);
    expect(has(run(r, 2 * DT), 'chain').length).toBeGreaterThan(0);
    expect(lost(next)).toBeGreaterThan(0);
  });
  it('fang: health for one of the dead', () => {
    const r = having({ fang: 4 });
    const h = hero(r);
    h.hp = 50;
    r.harm(calm(r, 'bones', 23, 20, 5), 100, h, {});
    expect(h.hp).toBeCloseTo(50 + h.max * 0.048, 1);
  });
  it('sinker: pushes farther and staggers sooner', () => {
    const push = (items: Satchel) => {
      const r = having(items);
      const f = calm(r, 'knight', 23, 20);
      blow(r, { dx: 1, dz: 0, push: 600 }, f);
      return { v: f.vx, jar: f.jar };
    };
    const [a, b] = [push({}), push({ sinker: 4 })];
    expect(b.v).toBeGreaterThan(a.v * 1.3);
    expect(b.jar).toBeGreaterThan(a.jar * 1.5);
  });
  it('gear: more blows in the same time', () => {
    const many = (items: Satchel) => {
      const r = having(items);
      return has(run(r, 6, () => ({ primary: true })), 'swing').length;
    };
    expect(many({ gear: 8 })).toBeGreaterThan(many({}) * 1.3);
  });
  it('rivets: every blow is less by a plain number, but never nothing', () => {
    const hurt = (n: number, items: Satchel) => {
      const r = having(items, 'ranger');
      const h = hero(r);
      r.hurt(h, n, 0, 0, 0);
      return h.max - h.hp;
    };
    expect(hurt(40, {}) - hurt(40, { rivets: 3 })).toBeCloseTo(9 * (hurt(40, {}) / 40), 0);
    expect(hurt(40, { rivets: 200 })).toBeGreaterThan(0);
  });
  it('buckle: only the first blow after a roll', () => {
    const r = having({ buckle: 2 });
    const f = calm(r, 'bones', 26, 20);
    const plain = blow(r, {}, f);
    run(r, 0.5, (_, t) => ({ roll: t < DT, z: 1 }));
    expect(blow(r, {}, f) / plain).toBeCloseTo(1.8, 1);
    run(r, DT);
    expect(blow(r, {}, f) / plain).toBeCloseTo(1, 1);
  });
  it('catseye: critical hits where there were none', () => {
    const how = (items: Satchel) => {
      const r = having(items);
      (r as unknown as Free).rnd = () => 0.15;
      r.harm(calm(r, 'bones', 23, 20), 10, hero(r), {});
      return has(r.take(), 'hit')[0]!.how;
    };
    expect(how({})).toBe('hit');
    expect(how({ catseye: 2 })).toBe('crit');
  });
  it('bogmoss: health comes back after a while in peace', () => {
    const r = having({ bogmoss: 5 });
    const h = hero(r);
    r.hurt(h, 60, 0, 0, 0);
    const low = h.hp;
    run(r, EVERY.moss - 0.5);
    expect(h.hp).toBeCloseTo(low, 3);
    run(r, 2.5);
    expect(h.hp).toBeGreaterThan(low + h.max * 0.04 * 1.8);
  });
  it('purse: more souls', () => {
    const got = (items: Satchel) => {
      const r = having(items);
      r.harm(calm(r, 'knight', 22, 20, 5), 100, hero(r), {});
      run(r, 1.5);
      return r.souls;
    };
    expect(got({})).toBeGreaterThan(0);
    expect(got({ purse: 10 }) / got({})).toBeCloseTo(2.5, 0);
  });
  it('tinderbox: fire does more', () => {
    const burnt = (items: Satchel) => {
      const r = having(items);
      const f = calm(r, 'bones', 23, 20);
      r.harm(f, 1, hero(r), { burn: 10 });
      const before = f.hp;
      run(r, 2);
      return before - f.hp;
    };
    expect(burnt({ tinderbox: 2 }) / burnt({})).toBeCloseTo(2, 1);
  });
  it('wasplamp: an ember finds somebody by itself', () => {
    const r = having({ wasplamp: 1 });
    const [f, far] = [calm(r, 'bones', 23, 20, 5), calm(r, 'bones', 27, 25)];
    lucky(r);
    blow(r, {}, f);
    dull(r);
    run(r, 2.2);
    expect(r.chains.fired.wasplamp).toBe(1);
    expect(lost(far)).toBeGreaterThan(0);
  });
  it('bracers: walls hurt more', () => {
    const wall = (items: Satchel) => {
      const r = having(items);
      const f = calm(r, 'bones', 23, 20);
      r.harm(f, 50, hero(r), { how: 'splat' });
      return lost(f);
    };
    expect(wall({ bracers: 2 }) / wall({})).toBeCloseTo(2, 1);
  });
  it('pitchflask: whoever falls burns those around', () => {
    const r = having({ pitchflask: 1 });
    const near = calm(r, 'bones', 24.5, 20);
    r.harm(calm(r, 'bones', 23, 20, 5), 100, hero(r), {});
    run(r, 2 * DT);
    expect(lost(near)).toBeGreaterThanOrEqual(20);
    expect(near.burning).toBeGreaterThan(0);
  });
  it('sluicekey: a wave wets and pushes', () => {
    const r = lucky(having({ sluicekey: 1 }));
    const [f, near] = [calm(r, 'bones', 23, 20), calm(r, 'bones', 25, 20)];
    blow(r, {}, f);
    dull(r);
    run(r, 2 * DT);
    expect(near.ail.wet).toBeGreaterThan(0);
    expect(lost(near)).toBeGreaterThanOrEqual(16);
    expect(near.vx).toBeGreaterThan(0);
  });
  it('buckler: a ward after a while in peace', () => {
    const r = having({ buckler: 1 });
    const h = hero(r);
    r.hurt(h, 10, 0, 0, 0);
    run(r, EVERY.ward - 0.5);
    expect(h.shield).toBe(0);
    run(r, 1);
    expect(h.shield).toBeCloseTo(h.max * gains({ buckler: 1 }).ward, 1);
  });
  it('hourglass: heavy and special are ready sooner', () => {
    const cool = (items: Satchel) => {
      const r = having(items);
      let most = 0;
      run(r, 0.6, (h, t) => ((most = Math.max(most, h.cool.special)), { special: t < 0.1 }));
      return most;
    };
    expect(cool({ hourglass: 5 })).toBeLessThan(cool({}) * 0.75);
  });
  it('falconbell: more harm in the air', () => {
    const up = (r: Realm) => void (hero(r).grounded = false);
    expect(ratio('falconbell', 2, {}, up)).toBeCloseTo(1.5, 1);
    expect(ratio('falconbell', 2)).toBeCloseTo(1, 2);
  });
  it('soles: coming down hurts everybody around', () => {
    const r = having({ soles: 1 });
    const f = calm(r, 'bones', 21.5, 20);
    hero(r).y = 4;
    hero(r).grounded = false;
    run(r, 1.5);
    expect(hero(r).grounded).toBe(true);
    expect(lost(f)).toBeGreaterThanOrEqual(24);
    const before = lost(f);
    run(r, 0.5);
    expect(lost(f)).toBe(before);
  });
  it('fuse: what goes off does more', () => {
    const bang = (items: Satchel) => {
      const r = having(items);
      const f = calm(r, 'bones', 23, 20);
      r.harm(f, 1, hero(r), { oil: 5 });
      run(r, DT);
      const before = f.hp;
      r.harm(f, 1, hero(r), { heavy: true, det: true, burn: 5 });
      run(r, 0.4);
      return before - f.hp;
    };
    expect(bang({ fuse: 4 })).toBeGreaterThan(bang({}) * 1.5);
  });
  it('thorns: whoever strikes from close by pays', () => {
    const r = having({ thorns: 2 });
    const f = calm(r, 'bones', 21.5, 20);
    r.hurt(hero(r), 5, 1, 0, 0, 0, f);
    run(r, 2 * DT);
    expect(lost(f)).toBeGreaterThanOrEqual(48);
  });
  it('drumsticks: the dead beat the time, for a while', () => {
    const r = having({ drumsticks: 2 });
    const h = hero(r);
    const plain = r.chains.haste(h);
    for (let i = 0; i < 8; i++) r.harm(calm(r, 'bones', 23, 20, 5), 100, h, {});
    expect(r.chains.haste(h) - plain).toBeCloseTo(0.4, 5);
    run(r, 4.2);
    expect(r.chains.haste(h)).toBeCloseTo(plain, 5);
  });
  it('coil: every fifth blow, whatever the dice say', () => {
    const r = having({ coil: 1 });
    const [f, next] = [calm(r, 'bones', 23, 20), calm(r, 'bones', 25, 21)];
    for (let i = 0; i < 4; i++) (blow(r, {}, f), run(r, DT));
    expect(lost(next)).toBe(0);
    blow(r, {}, f);
    run(r, 2 * DT);
    expect(lost(next)).toBeGreaterThan(0);
    expect(r.chains.fired.coil).toBe(1);
  });
  it('feather: so many more jumps in the air', () => {
    const jumps = (items: Satchel) => {
      const r = having(items);
      let n = 0;
      run(r, 2.5, (h, t) => {
        n = Math.max(n, h.m.hops);
        return { jump: Math.floor(t / DT) % 9 === 0 };
      });
      return n;
    };
    expect(jumps({})).toBe(0);
    expect(jumps({ feather: 2 })).toBe(2);
  });
  it('prism: two splinters hit others', () => {
    const r = having({ prism: 1 });
    const f = calm(r, 'bones', 23, 20);
    const sides = [calm(r, 'bones', 26, 21.4), calm(r, 'bones', 26, 18.6)];
    lucky(r);
    blow(r, { dx: 1, dz: 0 }, f);
    dull(r);
    run(r, 0.5);
    for (const s of sides) expect(lost(s)).toBeGreaterThan(30);
  });
  it('icecore: a heavy blow shatters whoever is chilled', () => {
    const r = having({ icecore: 1 });
    const [f, near] = [calm(r, 'bones', 23, 20), calm(r, 'bones', 25, 20)];
    blow(r, { heavy: true }, f);
    run(r, 2 * DT);
    expect(lost(near)).toBe(0);
    r.harm(f, 1, hero(r), { chill: 3 });
    blow(r, { heavy: true }, f);
    run(r, 2 * DT);
    expect(lost(near)).toBeGreaterThanOrEqual(70);
  });
  it('backspring: a heavy blow strikes behind as well', () => {
    const r = having({ backspring: 1 });
    const h = hero(r);
    h.yaw = 0;
    const [front, back] = [calm(r, 'bones', 22, 20), calm(r, 'bones', 18, 20)];
    blow(r, { heavy: true }, front);
    r.chains.run();
    expect(lost(back)).toBeGreaterThanOrEqual(50);
  });
  it('shears: nobody lives with so little, but masters do', () => {
    const r = having({ shears: 3 });
    const f = calm(r, 'bones', 23, 20, 1000);
    f.hp = 200;
    r.harm(f, 60, hero(r), {});
    expect(f.hp).toBe(0);
    const boss = calm(r, 'warden', 27, 20, 1000);
    boss.hp = 200;
    r.harm(boss, 60, hero(r), {});
    expect(boss.hp).toBeGreaterThan(0);
  });
  it('owl: shoots by itself', () => {
    const r = having({ owl: 1 });
    const f = calm(r, 'bones', 28, 20);
    run(r, EVERY.owl * 2 + 0.6);
    expect(lost(f)).toBeGreaterThanOrEqual(26);
  });
  it('lens: a well pulls everybody together', () => {
    const r = having({ lens: 1 });
    const [f, near] = [calm(r, 'bones', 24, 20), calm(r, 'bones', 26.5, 20)];
    lucky(r);
    blow(r, {}, f);
    dull(r);
    run(r, 1.2);
    expect(r.chains.fired.lens).toBe(1);
    expect(near.x).toBeLessThan(26.2);
  });
  it('echoshell: a heavy blow comes once more', () => {
    const r = having({ echoshell: 1 });
    const f = calm(r, 'bones', 23, 20);
    const first = blow(r, { heavy: true }, f);
    run(r, 0.3);
    expect(lost(f)).toBeCloseTo(first, 3);
    run(r, 0.4);
    expect(lost(f)).toBeGreaterThan(first * 1.4);
  });
  it('lastember: goes out instead of the hero', () => {
    const r = having({ lastember: 1 });
    const h = hero(r);
    r.hurt(h, 1e6, 0, 0, 0);
    expect(h.down).toBe(0);
    expect(h.hp).toBe(Math.round(h.max * SPARE));
    expect(count(r.items, 'lastember')).toBe(0);
    expect(has(r.take(), 'item')[0]).toMatchObject({ id: 'lastember', n: -1, how: 'spent' });
    h.m.safe = 0;
    r.hurt(h, 1e6, 0, 0, 0);
    expect(h.down).toBeGreaterThan(0);
  });
  it('starshard: a star for every twentieth of the dead', () => {
    const r = having({ starshard: 1 });
    const f = calm(r, 'bones', 25, 20);
    for (let i = 0; i < EVERY.star - 1; i++) r.harm(calm(r, 'bones', 23, 20, 5), 100, hero(r), {});
    run(r, 0.7);
    expect(lost(f)).toBe(0);
    r.harm(calm(r, 'bones', 23, 20, 5), 100, hero(r), {});
    run(r, 0.7);
    expect(lost(f)).toBeGreaterThanOrEqual(160);
  });
});

describe('chains', () => {
  it('count a tick of a beam a fifth, and a heavy blow in full', () => {
    expect(weightOf({ soft: true })).toBe(0.2);
    expect(weightOf({ tool: true })).toBe(0.25);
    expect(weightOf({ heavy: true })).toBe(1);
    expect(weightOf({})).toBeLessThan(1);
    expect(weightOf({ k: 0.5, heavy: true })).toBe(0.5);
    const often = (o: Harm) => {
      const r = make('warrior');
      Object.assign(r.items, { cinder: 4 });
      run(r, DT);
      const f = calm(r, 'bones', 23, 20);
      for (let i = 0; i < 2000; i++) r.harm(f, 1, hero(r), o);
      return r.chains.fired.cinder ?? 0;
    };
    const [soft, heavy] = [often({ soft: true }), often({ heavy: true })];
    expect(soft / heavy).toBeGreaterThan(0.14);
    expect(soft / heavy).toBeLessThan(0.27);
  });
  it('never let one thing do its own thing twice, and end', () => {
    const r = lucky(having(Object.fromEntries(ITEM_IDS.filter((id) => id !== 'lastember').map((id) => [id, 3]))));
    for (let i = 0; i < 12; i++) calm(r, 'bones', 23 + (i % 4), 18 + Math.floor(i / 4) * 2);
    const deepest: number[] = [];
    const { harm } = r;
    r.harm = function (f, n, by, o = {}) {
      if (o.chain) deepest.push(o.chain.depth);
      return harm.call(this, f, n, by, o);
    };
    blow(r, { heavy: true, dx: 1, dz: 0 }, r.foes[0]);
    r.chains.run();
    expect(deepest.length).toBeGreaterThan(10);
    expect(Math.max(...deepest)).toBeLessThanOrEqual(DEEP);
    // In one chain, however wide it is, no bit is set twice: the chain of a blow by the coil never makes another coil.
    expect(r.chains.most.row).toBeLessThan(4000);
  });
  it('do all harm beyond the budget as one sum, and show no more than there is room for', () => {
    const r = having({ pitchflask: 40, soles: 1 });
    const many: Foe[] = [];
    for (let i = 0; i < 40; i++) many.push(calm(r, 'bones', 24 + (i % 7) * 0.5, 20 + Math.floor(i / 7) * 0.5));
    for (let i = 0; i < 40; i++) r.harm(calm(r, 'bones', 25, 21, 5), 100, hero(r), {});
    r.take();
    r.chains.run();
    expect(r.chains.most.blows).toBeLessThanOrEqual(BUDGET.step + LIMITS.coil);
    expect(r.chains.most.owed).toBeGreaterThan(0);
    const news = r.take();
    expect(has(news, 'boom').length).toBeLessThanOrEqual(BUDGET.show);
    // One number over a head for all of it.
    expect(has(news, 'hit').length).toBeLessThanOrEqual(many.length * 2);
    // Forty times 800, whether it was dealt one by one or as a sum.
    const near = many.filter((f) => Math.hypot(f.x - 25, f.z - 21) < 2.5);
    expect(near.length).toBeGreaterThan(5);
    for (const f of near) expect(lost(f)).toBeGreaterThan(40 * 800 * 0.98);
  });
  it('come out the same, however often somebody looks', () => {
    const play = (every: number) => {
      const r = make('ranger');
      Object.assign(r.items, { coil: 2, prism: 3, cinder: 3, wasplamp: 3, pitchflask: 2, owl: 1, thunderstone: 3, sluicekey: 2, lens: 2, echoshell: 1 });
      for (let i = 0; i < 24; i++) calm(r, 'bones', 26 + (i % 6) * 1.2, 15 + Math.floor(i / 6) * 2, 260);
      for (let n = 0; n < 60 * 8; n++) {
        const h = hero(r);
        r.step(DT, { 0: { x: 0, z: Math.sin(n / 40), jump: false, roll: false, primary: true, heavy: n % 90 === 0, special: n % 240 === 0, element: null, flask: null, gift: false, use: false, aim: { x: 30, y: 1, z: h.z } } as never });
        if (n % every === 0) r.take();
      }
      return { foes: r.foes.map((f) => [f.id, f.hp, f.x, f.z]), fired: r.chains.fired, kills: hero(r).kills };
    };
    const [a, b] = [play(1), play(7)];
    expect(a).toEqual(b);
    expect(a.kills).toBeGreaterThan(3);
  });
  it('keep numbers within what a line carries', () => {
    const r = having({ whetstone: 9999, echoshell: 9999, backspring: 9999 });
    const f = calm(r, 'bones', 23, 20, 1e15);
    r.harm(f, 1e6, hero(r), { heavy: true });
    run(r, 1).concat(r.take());
    expect(Number.isFinite(f.hp)).toBe(true);
    r.harm(f, 1e6, hero(r), {});
    for (const n of has(r.take(), 'hit')) expect(n.n).toBeLessThanOrEqual(LIMITS.told);
  });
  it('is one object for each realm', () => expect(make().chains).toBeInstanceOf(Chains));
});

describe('souls and what they buy', () => {
  it('fly to the nearest hero from anywhere and belong to everybody', () => {
    const r = having({});
    r.harm(calm(r, 'knight', 40, 40, 5), 100, hero(r), {});
    expect(r.drops.some((d) => d.kind === 'soul')).toBe(true);
    const all = run(r, 4);
    expect(r.souls).toBeGreaterThan(0);
    expect(r.drops.some((d) => d.kind === 'soul')).toBe(false);
    expect(has(all, 'got').some((n) => n.kind === 'soul')).toBe(true);
  });
  it('a chest opens for souls, once, and gives one thing of its size', () => {
    const r = having({});
    r.fixtures.push(stand({ cost: 35, size: 2 }));
    const h = hero(r);
    r.souls = 20;
    expect(canUse(r, h)).toMatchObject({ can: false, cost: 35 });
    expect(use(r, h)).toBe(false);
    r.souls = 100;
    expect(use(r, h)).toBe(true);
    expect(r.souls).toBe(65);
    expect(canUse(r, h)).toBeNull();
    expect(use(r, h)).toBe(false);
    const news = r.take();
    expect(has(news, 'item')).toHaveLength(1);
    expect(ITEMS[has(news, 'item')[0]!.id].grade).not.toBe('iron');
    expect(has(news, 'fixture')).toEqual([{ e: 'fixture', i: 0, by: 0 }]);
    expect(has(news, 'souls')).toEqual([{ e: 'souls', n: 65, keys: 0 }]);
  });
  it('a key opens a chest for nothing, and reach ends somewhere', () => {
    const r = having({});
    r.fixtures.push(stand({ cost: 240, size: 1 }), stand({ x: 20 + HAND_FAR + 1.5, cost: 0 }));
    r.keys = 1;
    expect(priceOf(r, r.fixtures[0]!)).toBe(0);
    expect(use(r, hero(r))).toBe(true);
    expect([r.keys, r.souls]).toEqual([0, 0]);
    expect(canUse(r, hero(r))).toBeNull();
  });
  it('costs more where the dead are harder', () => {
    const cost = (tier: number) => priceOf(make('warrior', hall(), { stone: { ...plainStone(1), tier } }), stand({ cost: 100 }));
    expect(cost(1)).toBeGreaterThanOrEqual(100);
    expect(cost(6)).toBeGreaterThan(cost(1) * 1.5);
  });
  it('costs more where there are more of them, and what a master calls leaves little', () => {
    const packs = (n: number) => ({ ...hall(), packs: Array.from({ length: n }, (_, i) => ({ x: 8 + (i % 5) * 6, y: 0, z: 8 + Math.floor(i / 5) * 6, room: i, kinds: [...'bbbbb'], elite: false })) });
    const [few, many] = [make('warrior', packs(2)), make('warrior', packs(20))];
    expect(few.foes.length).toBeLessThan(30);
    expect(many.foes.length).toBeGreaterThan(60);
    expect(few.dear).toBe(1);
    expect(many.dear).toBeCloseTo((many.foes.length / 30) ** 0.7, 5);
    // The price stands when the place begins, however many are left of them.
    const before = many.dear;
    for (const f of [...many.foes]) many.harm(f, 1e6, hero(many), {});
    expect(many.dear).toBe(before);
    const bones = { kind: 'bones', keeper: false, elite: false } as const;
    const full = worth(few, { ...bones, room: 1 });
    expect(worth(few, { ...bones, room: -1 })).toBeLessThanOrEqual(Math.ceil(full / 4));
    expect(worth(few, { ...bones, elite: true, room: 1 })).toBeGreaterThan(full * 2);
  });
  it('a printer takes another thing of the same grade, and a shard before anything else', () => {
    const r = having({ spurs: 1, coil: 1 });
    r.fixtures.push(stand({ kind: 'printer', item: 'whetstone' }));
    const h = hero(r);
    expect(use(r, h)).toBe(true);
    expect(r.items).toMatchObject({ spurs: 0, whetstone: 1, coil: 1 });
    // Nothing is left of iron but the thing itself.
    expect(canUse(r, h)!.can).toBe(false);
    expect(use(r, h)).toBe(false);
    Object.assign(r.items, { rime: 1, ironshard: 1 });
    expect(use(r, h)).toBe(true);
    expect(r.items).toMatchObject({ rime: 1, ironshard: 0, whetstone: 2 });
    expect(has(r.take(), 'print')).toHaveLength(2);
  });
  it('a scrapper asks what to break up and makes a shard of its grade', () => {
    const r = having({ coil: 2, spurs: 1 });
    r.fixtures.push(stand({ kind: 'scrapper' }));
    const h = hero(r);
    expect(use(r, h)).toBe(true);
    const o = r.offers[0]!;
    expect(o).toMatchObject({ of: 'scrap', seat: 0 });
    expect([...o.list].sort()).toEqual(['coil', 'spurs']);
    expect(picks(r, 1, o.id, 0)).toBe(false);
    expect(picks(r, 0, o.id, 9)).toBe(false);
    expect(picks(r, 0, o.id, o.list.indexOf('coil'))).toBe(true);
    expect(r.items).toMatchObject({ coil: 1, goldshard: 1, spurs: 1 });
    // Nothing goes onto it by itself.
    use(r, h);
    run(r, CHOICE + 0.5);
    expect(r.offers).toHaveLength(0);
    expect(r.items).toMatchObject({ coil: 1, spurs: 1 });
  });
  it('of three things on a stall one may be taken', () => {
    const r = having({});
    r.fixtures.push(...(['whetstone', 'coil', 'fang'] as const).map((item, i) => stand({ kind: 'stall', item, cost: 45, set: 3, x: 21 + i * 2 })));
    r.souls = 1000;
    expect(use(r, hero(r))).toBe(true);
    expect(r.items.whetstone).toBe(1);
    expect(r.fixtures.every((f) => f.used)).toBe(true);
    offerChoice(r, [{ x: 20, y: 0, z: 21 }, { x: 20, y: 0, z: 25 }], 2);
    expect(r.fixtures.filter((f) => !f.used)).toHaveLength(2);
    const before = r.souls;
    expect(use(r, hero(r))).toBe(true);
    expect(r.souls).toBe(before);
    expect(r.fixtures.filter((f) => !f.used)).toHaveLength(0);
  });
  it('under the seal of command a chest shows everything of its grade', () => {
    const r = having({});
    r.run.seals.push('command');
    r.fixtures.push(stand({ size: 0 }));
    use(r, hero(r));
    const o = r.offers[0]!;
    expect(o.of).toBe('item');
    const { grade } = ITEMS[o.list[0] as ItemId];
    expect(o.list).toEqual(ofGrade(grade));
    expect(picks(r, 0, o.id, 2)).toBe(true);
    expect(r.items[o.list[2] as ItemId]).toBe(1);
    expect(has(r.take(), 'item')).toHaveLength(1);
  });
  it('keepers and masters leave a chest', () => {
    const r = having({});
    const f = Object.assign(calm(r, 'knight', 24, 20, 5), { keeper: true });
    r.harm(f, 100, hero(r), {});
    expect(r.drops.find((d) => d.kind === 'chest')).toMatchObject({ n: 2 });
    run(r, 3, (h) => ({ x: Math.sign(24 - h.x) }));
    expect(ITEM_IDS.reduce((n, id) => n + count(r.items, id), 0)).toBe(1);
  });
});

describe('cards', () => {
  it('are about 24 for everybody, four for each class and one for each path', () => {
    const common = CARD_IDS.filter((id) => !CARDS[id].cls && !CARDS[id].path);
    expect(common.length).toBeGreaterThanOrEqual(24);
    for (const c of CLASSES) expect(CARD_IDS.filter((id) => CARDS[id].cls === c), c).toHaveLength(4);
    for (const p of PATH_IDS) expect(CARD_IDS.filter((id) => CARDS[id].path === p), p).toHaveLength(1);
  });
  it('all do something for whom they are offered', () => {
    for (const id of CARD_IDS) {
      const c = CARDS[id];
      for (const cls of CLASSES) {
        const path = c.path ?? null;
        if (path && PATHS[path] !== cls) continue;
        if (!fits(id, cls, path)) continue;
        const has1 = { [id]: 1 };
        const gain = JSON.stringify(gainOf({}, has1, cls, path)) !== JSON.stringify(gainOf({}, {}, cls, path));
        const turn = (['primary', 'heavy', 'special'] as const).some((slot) => {
          const base = kit({ cls, path }, slot);
          return JSON.stringify(turned(has1, cls, path, slot, base)) !== JSON.stringify(base);
        });
        expect(gain || turn, `${id} for ${cls}`).toBe(true);
      }
    }
  });
  it('come three at a time, never two alike, never one that is spent or of somebody else', () => {
    for (let seed = 0; seed < 300; seed++) {
      const cls = CLASSES[seed % CLASSES.length]!;
      const cards = { edge: CARDS.edge.most, grit: 1 };
      const all = offer(seed, 1 + (seed % 40), cls, null, { cards });
      expect(new Set(all).size).toBe(3);
      for (const id of all) expect(fits(id, cls, null, cards), id).toBe(true);
      expect(all).toEqual(offer(seed, 1 + (seed % 40), cls, null, { cards }));
    }
    // Even whoever has nearly everything gets what is left.
    const full = Object.fromEntries(CARD_IDS.map((id) => [id, CARDS[id].most])) as Record<CardId, number>;
    expect(offer(1, 30, 'warrior', null, { cards: { ...full, edge: 0 } })).toEqual(['edge']);
    expect(offer(1, 30, 'warrior', null, { cards: full })).toEqual([]);
  });
  it('get rarer with the level and with every loop', () => {
    const good = (level: number, loop: number) => {
      let n = 0;
      for (let s = 0; s < 1500; s++) for (const id of offer(s, level, 'ranger', null, { loop })) if (CARDS[id].grade === 'gold' || CARDS[id].grade === 'ember') n++;
      return n / 4500;
    };
    const [early, late, loop] = [good(1, 0), good(25, 0), good(25, 3)];
    expect(early).toBeLessThan(0.14);
    expect(late).toBeGreaterThan(early * 2);
    expect(loop).toBeGreaterThan(late);
    for (const l of [1, 30]) expect(Object.values(odds(l)).reduce((a, b) => a + b)).toBeCloseTo(100, 5);
  });
  it('alone, the world waits for whoever chooses', () => {
    const r = having({});
    r.patient = true;
    r.learn(200);
    expect(r.level).toBeGreaterThan(1);
    run(r, 2 * DT);
    expect(r.offers).toHaveLength(1);
    const { time } = r;
    run(r, 30, () => ({ x: 1 }));
    expect(r.time).toBe(time);
    expect(hero(r).x).toBeCloseTo(20, 1);
    while (r.offers.length) {
      expect(picks(r, 0, r.offers[0]!.id, 1)).toBe(true);
      run(r, 2 * DT);
    }
    expect(r.time).toBeGreaterThan(time);
    expect(Object.values(hero(r).cards).reduce((a, b) => a + b, 0)).toBe(r.level - 1);
  });
  it('with friends nothing waits: a ward, and after fifteen seconds the first card', () => {
    const r = make('warrior', hall(), { heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }, { id: 1, cls: 'ranger', name: 'B', local: false }] });
    r.patient = true;
    r.learn(60);
    const n = r.level - 1;
    expect(n).toBeGreaterThan(0);
    run(r, 2 * DT);
    expect(r.offers.map((o) => o.seat).sort()).toEqual([0, 1]);
    const h = hero(r);
    expect(h.ward).toBeGreaterThan(WARD - 0.2);
    expect(r.hurt(h, 50, 0, 0, 0)).toBe(false);
    const first = r.offers.find((o) => o.seat === 0)!.list[0] as CardId;
    run(r, WARD);
    expect(r.hurt(h, 5, 0, 0, 0)).not.toBe(false);
    run(r, CHOICE - WARD - 0.3);
    expect(h.cards).toEqual({});
    run(r, 0.6);
    expect(h.cards[first]).toBe(1);
  });
  it('that nobody has chosen yet go along into the next place', () => {
    const r = having({});
    r.learn(400);
    run(r, DT);
    const n = r.level - 1;
    expect(n).toBeGreaterThan(2);
    picks(r, 0, r.offers[0]!.id, 0);
    const next = new Realm({ place: hall(), heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }], seed: 8, mode: 'depths', run: readRun(JSON.parse(JSON.stringify(r.carry())))! });
    expect(hero(next).cards).toEqual(hero(r).cards);
    for (let i = 0; i < n; i++) {
      run(next, DT);
      if (next.offers.length) picks(next, 0, next.offers[0]!.id, 0);
    }
    expect(next.offers).toHaveLength(0);
    expect(Object.values(hero(next).cards).reduce((a, b) => a + b, 0)).toBe(n);
  });
  it('are kept through everything but another class', () => {
    const r = having({}, 'warrior', { edge: 3 });
    expect(blow(r) / blow(having({}))).toBeCloseTo(1.3, 2);
    expect(cleanCards({ edge: 99, nonsense: 1, grit: 2, stride: 0.5 })).toEqual({ edge: CARDS.edge.most, grit: 1 });
    expect(kit({ cls: 'warlock', path: null, cards: { twinskull: 2 } }, 'primary').count).toBe(3);
    expect(kit({ cls: 'warlock', path: null }, 'primary')).toBe(PLANS.warlock.primary);
  });
  it('not one of the numbers makes a class stand still or strike without end', () => {
    for (const cls of CLASSES) {
      const path = PATH_IDS.find((p) => PATHS[p] === cls)!;
      const all = Object.fromEntries(CARD_IDS.filter((id) => fits(id, cls, path)).map((id) => [id, CARDS[id].most]));
      const r = having(Object.fromEntries(ITEM_IDS.map((id) => [id, 30])), cls, all);
      hero(r).path = path;
      hero(r).gauge = 1;
      for (let i = 0; i < 10; i++) calm(r, 'bones', 24 + (i % 5), 18 + Math.floor(i / 5) * 3);
      let news: News[] = [];
      expect(() => (news = run(r, 5, (h, t) => ({ primary: true, heavy: t % 1 < 0.1, special: t % 1.5 < 0.1, jump: t % 0.7 < DT, gift: t < DT, ...east(h, 6) }))), cls).not.toThrow();
      expect(news.length, cls).toBeGreaterThan(10);
      for (const f of r.foes) expect(Number.isFinite(f.hp) && Number.isFinite(f.x), cls).toBe(true);
      expect(Number.isFinite(hero(r).hp), cls).toBe(true);
    }
  });
});

describe('over the line', () => {
  const NEWS: News[] = [
    { e: 'item', id: 'coil', n: 1, by: 0, how: 'chest', x: 1, y: 0, z: 2 },
    { e: 'print', i: 0, by: 1, from: 'ironshard', to: 'spurs' },
    { e: 'scrap', by: 0, from: 'coil', to: 'goldshard' },
    { e: 'offer', o: { id: 9, seat: 1, of: 'card', list: ['edge', 'stride', 'grit'], left: 15 } },
    { e: 'picked', id: 9 },
    { e: 'card', by: 1, id: 'edge' },
    { e: 'souls', n: 120, keys: 1 },
    { e: 'fixture', i: 0, by: 1 },
    { e: 'stand', f: { kind: 'stall', x: 1, y: 0, z: 2, turn: 0, size: 0, item: 'fang', cost: 0, set: 12, used: false } },
  ];
  it('all news come through as they are, and nonsense does not', () => {
    for (const n of NEWS) expect(readNews(JSON.parse(JSON.stringify(n))), n.e).toEqual(n);
    const bad: unknown[] = [
      { ...NEWS[0], id: 'sword' }, { ...NEWS[0], n: 5 }, { ...NEWS[1], to: 'ironshard' }, { ...NEWS[2], to: 'coil' },
      { e: 'offer', o: { id: 9, seat: 7, of: 'card', list: ['edge'], left: 15 } }, { e: 'offer', o: { id: 9, seat: 1, of: 'card', list: ['nothing'], left: 15 } },
      { ...NEWS[5], id: '__proto__' }, { e: 'souls', n: 'many', keys: 0 }, { e: 'stand', f: { kind: 'door' } },
    ];
    for (const n of bad) expect(readNews(n), JSON.stringify(n)).toBeNull();
  });
  const pair = () => {
    const place = hall();
    place.fixtures = [stand({ cost: 35 }), stand({ kind: 'stall', item: 'whetstone', cost: 45, set: 2, x: 28 }), stand({ kind: 'stall', item: 'fang', cost: 95, set: 2, x: 30 })];
    const heroes = [{ id: 0, cls: 'warrior' as const, name: 'A', local: true }, { id: 1, cls: 'ranger' as const, name: 'B', local: false }];
    const host = new Realm({ place, heroes, seed: 5, mode: 'depths' });
    const guest = new Realm({ place, heroes: heroes.map((h) => ({ ...h, local: h.id === 1 })), seed: 5, mode: 'depths', auth: false });
    return { host, guest };
  };
  it('a guest knows what everybody has', () => {
    const { host, guest } = pair();
    const mirror = new Mirror(guest, 1);
    host.souls = 500;
    guest.souls = 500;
    host.learn(60);
    mirror.news(run(host, 2 * DT));
    use(host, host.heroes[0]!);
    Object.assign(host.heroes[0]!, { x: 28 });
    use(host, host.heroes[0]!);
    for (const o of [...host.offers]) picks(host, o.seat, o.id, 0);
    mirror.news(host.take());
    expect(guest.items).toEqual(host.items);
    expect(guest.souls).toBe(host.souls);
    expect(guest.fixtures).toEqual(host.fixtures);
    expect(guest.heroes.map((h) => h.cards)).toEqual(host.heroes.map((h) => h.cards));
    expect(guest.offers.map((o) => o.id)).toEqual(host.offers.map((o) => o.id));
  });
  it('and so does whoever comes late', () => {
    const { host, guest } = pair();
    Object.assign(host.items, { coil: 2, goldshard: 1 });
    Object.assign(host.foeItems, { gear: 3 });
    Object.assign(host, { souls: 77, keys: 2 });
    host.heroes[0]!.cards = { edge: 2 };
    host.learn(60);
    run(host, 2 * DT);
    offerChoice(host, [{ x: 40, y: 0, z: 40 }]);
    host.fixtures[0]!.used = true;
    const w = wholeOf(host);
    const said = readHost(JSON.parse(JSON.stringify({ t: 'whole', round: 1, w })));
    expect(said, 'a whole that nobody understands').not.toBeNull();
    adopt(guest, w);
    expect(guest.items).toEqual(host.items);
    expect(guest.foeItems).toEqual(host.foeItems);
    expect([guest.souls, guest.keys, guest.dear]).toEqual([77, 2, host.dear]);
    expect(guest.fixtures).toEqual(host.fixtures);
    expect(guest.offers).toEqual(host.offers);
    expect(guest.heroes[0]!.cards).toEqual({ edge: 2 });
  });
  it('a guest may only take what it was offered', () => {
    const doing = (d: unknown) => (readGuest({ t: 'do', round: 1, d: [d], b: null }) as { d: unknown[] }).d[0] ?? null;
    expect(doing({ k: 'pick', id: 4, n: 2 })).not.toBeNull();
    for (const d of [{ k: 'pick', id: 4, n: 99 }, { k: 'pick', id: 'x', n: 0 }, { k: 'pick', id: 4, n: -2 }, { k: 'pick', id: 4 }]) expect(doing(d), JSON.stringify(d)).toBeNull();
  });
});

describe('words', () => {
  it('every line has its numbers in both languages', () => {
    for (const w of [thingsUk, thingsEn]) {
      const own = w === thingsUk ? /^[^A-Za-zыэъё'"]*$/ : /^[^\u0400-\u04ff'"]*$/;
      for (const id of [...ITEM_IDS, ...SHARDS]) for (const n of [1, 3, 40]) {
        const text = itemText(w, id, n);
        expect(text, id).toMatch(own);
        expect(text, id).not.toMatch(/[{}]|NaN|undefined/);
        if (!isShard(id)) expect(text, id).toMatch(/[1-9]/);
      }
      for (const id of CARD_IDS) {
        expect(w.cards[id][0], id).toMatch(own);
        for (const n of [1, CARDS[id].most]) expect(cardText(w, id, n), id).toMatch(own);
        const holes = new Set(w.cards[id][1].match(/\{\d\}/g) ?? []);
        expect(holes.size, id).toBe(CARDS[id].tells(1).length);
      }
      const names = [...Object.values(w.relics), ...Object.values(w.cards), ...Object.values(w.shards)].map(([name]) => name);
      expect(new Set(names).size).toBe(names.length);
    }
    expect(filled(thingsUk, '{0} і {1}', [1.25, 3])).toBe('1,3 і 3');
    expect(itemText(thingsEn, 'fang')).toContain('1.2%');
    expect(itemText(thingsUk, 'fang')).toContain('1,2%');
  });
});
