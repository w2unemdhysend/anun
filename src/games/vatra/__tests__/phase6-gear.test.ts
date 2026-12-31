import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRESETS } from '../config/sandbox';
import type { FileStore, TextStore } from '../../../profile/storage';
import { dice } from '../audio/dice';
import { BASE_IDS, baseOf, basesFor, fits, placesOf, type BaseId } from '../equipment/bases';
import { dressed, lookOf, packLook, readLook } from '../equipment/look';
import { Hand, LAYS, leaves, LYING, rarityOf, spoils, treasure, TREAD, type Source } from '../equipment/loot';
import { better, compare, places, rating, sheet, tip, whoOf, without } from '../equipment/page';
import { POWER_IDS, POWERS, powersIn, type PowerId } from '../equipment/powers';
import { cleanGear, cleanWorn, found } from '../equipment/roll';
import { ashOf, caught, empty, FREEING, joined, keep, PLACES, put, putEmber, salvage, salvageOf, socket, sorted, stash, strip, swapRings, unsocket, wear, wornBy, type Stash } from '../equipment/stash';
import { active, EMBER, FINE, isRoll, rangeOf, STAT, STATS, weightOf, type RollId } from '../equipment/stats';
import { EMBERS, plainLook, RARITIES, SLOTS, type EmberId, type Gear, type GearRarity, type GearSlot, type Loot, type Worn } from '../equipment/types';
import { gains, LIMITS } from '../items/items';
import { Party } from '../link/party';
import { readLoot, readNews, readWorn } from '../link/talk';
import { satchel } from '../maps/satchel';
import { stone } from '../maps/waystones';
import { haulOf } from '../modes/haul';
import { freshRun } from '../modes/run';
import { pass, Web, type Way } from '../net/friends';
import { CLASSES, type ClassId } from '../player/classes';
import { forge, merge, type Ledger } from '../progression/forge';
import { KEYS, packLedger, unpackLedger, Vault } from '../progression/store';
import type { Realm } from '../realm/realm';
import { IDLE, type News } from '../realm/types';
import { calm, has, make, run } from './act';
import { changeText, emberText, gearEn, gearUk, nameOf, powerText, rowText, statText, tipKind, tipLines, weightText, type GearWords } from '../words/gear';

const DT = 1 / 60;
const seeds = (n: number): (() => number)[] => Array.from({ length: n }, (_, i) => dice(i * 7919 + 13));
/** A thing by hand, with nothing thrown. */
let made = 1000;
const thing = (base: BaseId, more: Partial<Gear> = {}): Gear => ({ id: ++made, base, rarity: 'common', tier: 10, rolls: {}, sockets: [], ...more });
/** Somebody who wears something in every place, the best of what they found so far. */
function full(rnd: () => number, cls: ClassId, rarity: GearRarity, tier: number): Worn {
  const worn: Worn = {};
  for (const s of SLOTS) if (basesFor(cls, s).length) worn[s] = found(rnd, cls, rarity, tier, s);
  return worn;
}
const frozen = <T>(v: T): T => {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) for (const q of Object.values(Object.freeze(v))) frozen(q);
  return v;
};
const wears = (r: Realm, worn: Worn): void => r.wears(r.heroes[0]!, '', worn);
const mean = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0) / all.length;

describe('what can be found', () => {
  it('gives every class light, medium and heavy things for every part of the body, and arms of its own', () => {
    for (const cls of CLASSES) {
      for (const s of ['head', 'chest', 'shoulders', 'cloak', 'hands', 'feet', 'belt'] as const) expect([...new Set(basesFor(cls, s).map((id) => baseOf(id).weight))].sort(), `${cls} ${s}`).toEqual(['heavy', 'light', 'medium']);
      expect(basesFor(cls, 'main').length).toBeGreaterThanOrEqual(4);
      expect(basesFor(cls, 'main').every((id) => baseOf(id).classes!.includes(cls))).toBe(true);
      // Whoever has something for the off hand has a weapon that leaves it free, and the other way round.
      expect(basesFor(cls, 'off').length > 0, cls).toBe(basesFor(cls, 'main').some((id) => !baseOf(id).two));
    }
  });

  it('stays inside of its bounds, whatever the dice say', () => {
    for (const [n, rnd] of seeds(3000).entries()) {
      const rarity = RARITIES[n % 4]!;
      const cls = CLASSES[n % CLASSES.length]!;
      const g = found(rnd, cls, rarity, 1 + (n % 10));
      expect(fits(cls, g.base)).toBe(true);
      const fine = FINE[rarity];
      expect(Object.keys(g.rolls)).toHaveLength(fine.rolls);
      for (const [id, v] of Object.entries(g.rolls)) {
        expect(isRoll(id)).toBe(true);
        const [low, high] = rangeOf(id as RollId, g);
        expect(v!, `${g.base} ${rarity} ${g.tier} ${id}`).toBeGreaterThanOrEqual(low);
        expect(v!, `${g.base} ${rarity} ${g.tier} ${id}`).toBeLessThanOrEqual(high);
        expect(v!).toBeGreaterThan(0);
      }
      expect(g.sockets.length).toBeGreaterThanOrEqual(fine.sockets[0]);
      expect(g.sockets.length).toBeLessThanOrEqual(fine.sockets[1]);
      expect(!!g.power).toBe(rarity === 'legendary');
      if (g.power) expect(powersIn(baseOf(g.base).slot)).toContain(g.power);
      // What the dice have made is what one of ours looks like: nothing of it is cut.
      expect(cleanGear(JSON.parse(JSON.stringify(g)))).toEqual(g);
    }
  });

  it('is worth about a third more at the top, and next to nothing at the beginning', () => {
    const sum = (rarity: GearRarity, tier: number) => {
      const all = CLASSES.flatMap((cls) => seeds(60).map((rnd) => rating({ cls, worn: full(rnd, cls, rarity, tier) })));
      return { harm: mean(all.map((q) => q.harm)), life: mean(all.map((q) => q.life)), most: Math.max(...all.map((q) => q.harm)), tough: Math.max(...all.map((q) => q.life)) };
    };
    const [top, first, magic, best] = [sum('rare', 10), sum('common', 1), sum('magic', 5), sum('legendary', 10)];
    if (process.env.PRINT) console.log({ top, first, magic, best });
    if (process.env.PRINT) for (const cls of CLASSES) {
      const own = seeds(150).map((rnd) => rating({ cls, worn: full(rnd, cls, 'rare', 10) }));
      console.log(cls, mean(own.map((q) => q.harm)).toFixed(3), mean(own.map((q) => q.life)).toFixed(3));
    }
    for (const k of ['harm', 'life'] as const) {
      expect(top[k], k).toBeGreaterThan(1.29);
      expect(top[k], k).toBeLessThan(1.41);
      expect(first[k], k).toBeLessThan(1.045);
      expect(magic[k], k).toBeLessThan(1.22);
      expect(best[k], k).toBeLessThan(1.6);
    }
    // Nobody is left behind because of the class.
    for (const cls of CLASSES) {
      const own = seeds(150).map((rnd) => rating({ cls, worn: full(rnd, cls, 'rare', 10) }));
      expect(mean(own.map((q) => q.harm)), cls).toBeGreaterThan(1.25);
      expect(mean(own.map((q) => q.harm)), cls).toBeLessThan(1.45);
      expect(mean(own.map((q) => q.life)), cls).toBeGreaterThan(1.25);
      expect(mean(own.map((q) => q.life)), cls).toBeLessThan(1.46);
    }
  });

  it('has powers for ten or more pieces, and each of them is on something that somebody can wear', () => {
    expect(POWER_IDS.length).toBeGreaterThanOrEqual(10);
    for (const id of POWER_IDS) for (const s of POWERS[id].slots) expect(BASE_IDS.some((b) => placesOf(b).includes(s))).toBe(true);
    for (const s of SLOTS) expect(powersIn(s).length, s).toBeGreaterThan(0);
  });
});

describe('what is worn', () => {
  it('goes by the heaviest parts, and by the class where nothing is worn', () => {
    expect(CLASSES.map((c) => weightOf({}, c))).toEqual(CLASSES.map((c) => plainLook(c).weight));
    expect(weightOf({ chest: thing('plate') }, 'warlock')).toBe('medium');
    expect(weightOf({ chest: thing('plate'), head: thing('greathelm'), shoulders: thing('pauldrons'), feet: thing('sabatons') }, 'warlock')).toBe('heavy');
    expect(weightOf({ belt: thing('platedbelt') }, 'warlock')).toBe('light');
    expect(weightOf({ chest: thing('robe'), head: thing('hood'), shoulders: thing('mantle'), feet: thing('softboots') }, 'warrior')).toBe('light');
  });

  it('puts the off hand away for a weapon that needs both, and brings it back', () => {
    const off = thing('tower');
    const worn: Worn = { main: thing('warrior-blade'), off };
    expect(active(worn, 'warrior').map(([s]) => s)).toEqual(['main']);
    expect(lookOf(worn, 'warrior')).toMatchObject({ tuck: true, look: { main: 'blade', off: 'tower' } });
    expect(places(worn, 'warrior').find((p) => p.slot === 'off')).toEqual({ slot: 'off', gear: off, shut: 'hands' });
    const free: Worn = { main: thing('warrior-plain'), off };
    expect(active(free, 'warrior').map(([s]) => s)).toEqual(['main', 'off']);
    expect(lookOf(free, 'warrior').tuck).toBeUndefined();
    expect(compare({ cls: 'warrior', worn: free }, thing('warrior-blade'))!.off).toBe('away');
    expect(compare({ cls: 'warrior', worn }, thing('warrior-plain'))!.off).toBe('back');
    expect(places({}, 'ranger').find((p) => p.slot === 'off')!.shut).toBe('never');
  });

  it('gives nothing to somebody who could not hold it', () => {
    expect(active({ main: thing('ranger-high') }, 'cleric')).toEqual([]);
    expect(rating({ cls: 'cleric', worn: { main: thing('ranger-high') } })).toEqual(rating({ cls: 'cleric', worn: {} }));
  });

  it('never hardens anybody so far that nothing gets through', () => {
    const worn = Object.fromEntries(SLOTS.map((s) => [s, thing('ironring', { rarity: 'legendary', rolls: { fire: 11, cold: 11, storm: 11 }, sockets: ['pyre', 'pyre'] })])) as Worn;
    const g = make('warrior').chains.gain({ ...make('warrior').heroes[0]!, id: 77, worn });
    expect(g.vsFire).toBeLessThanOrEqual(LIMITS.hard);
  });
});

describe('gear in the realm', () => {
  it('makes blows harder, and blows weaker', () => {
    const strike = (worn: Worn): number => {
      const r = make('warrior');
      wears(r, worn);
      const h = r.heroes[0]!;
      const f = calm(r, 'knight', h.x + 2, h.z);
      let n = 0;
      for (let i = 0; i < 400; i++) {
        const was = f.hp;
        r.harm(f, 20, h, {});
        n += was - f.hp;
      }
      return n;
    };
    const taken = (worn: Worn): number => {
      const r = make('warrior');
      wears(r, worn);
      const h = r.heroes[0]!;
      const was = h.hp;
      r.hurt(h, 30, 0, 0, 0);
      return was - h.hp;
    };
    const [arms, plate]: Worn[] = [{ main: thing('warrior-high', { rarity: 'rare', rolls: { might: 4.5 } }) }, { chest: thing('plate', { rarity: 'rare', rolls: { armour: 3 } }) }];
    expect(strike(arms!) / strike({})).toBeGreaterThan(1.1);
    expect(taken(plate!)).toBeLessThan(taken({}) * 0.95);
  });

  it('gives health at once, and nobody gets well by changing coats', () => {
    const r = make('ranger');
    const h = r.heroes[0]!;
    const bare = h.max;
    h.hp = h.max / 2;
    wears(r, { chest: thing('plate', { rarity: 'rare', rolls: { life: 4 } }), head: thing('greathelm', { rarity: 'rare', rolls: { life: 4 } }) });
    expect(h.max).toBeGreaterThan(bare * 1.08);
    expect(h.hp / h.max).toBeCloseTo(0.5, 1);
    for (let i = 0; i < 20; i++) {
      wears(r, {});
      wears(r, { chest: thing('plate', { rarity: 'rare', rolls: { life: 4 } }) });
    }
    wears(r, {});
    expect(h.max).toBe(bare);
    expect(h.hp / h.max).toBeLessThan(0.56);
  });

  it('makes somebody heavy or light in the middle of a run', () => {
    const r = make('warlock');
    const h = r.heroes[0]!;
    expect(h.dress.weight).toBe('light');
    wears(r, { chest: thing('plate'), head: thing('greathelm'), shoulders: thing('pauldrons'), feet: thing('sabatons') });
    expect(h.dress.weight).toBe('heavy');
    expect(has(r.take(), 'dress')).toHaveLength(1);
    // The host goes by what is worn, whatever the word for the look says.
    r.wears(h, packLook(plainLook('warlock')), { chest: thing('plate'), head: thing('greathelm'), shoulders: thing('pauldrons'), feet: thing('sabatons') });
    expect(h.dress.weight).toBe('heavy');
  });

  it('sets on fire with a coal in the weapon, and answers with one in the armour', () => {
    const r = make('warrior');
    const h = r.heroes[0]!;
    wears(r, { main: thing('warrior-plain', { rarity: 'rare', sockets: ['pyre'] }) });
    expect(h.boon.burn).toBeCloseTo(EMBER.weapon.pyre);
    wears(r, { chest: thing('robe', { rarity: 'rare', sockets: ['pyre'] }) });
    expect([h.boon.burn, h.boon.vsFire]).toEqual([0, EMBER.armour.hard]);
    const f = calm(r, 'bones', h.x + 1.5, h.z);
    for (let i = 0; i < 80 && !f.burn; i++) {
      h.hp = h.max;
      r.hurt(h, 5, 0, 0, 0, 0, f);
      r.step(DT, {});
    }
    expect(f.burn).toBeGreaterThan(0);
  });

  it('hardens against one kind of harm and not against the others', () => {
    const r = make('warrior');
    const h = r.heroes[0]!;
    wears(r, { ring1: thing('ironring', { rarity: 'rare', rolls: { fire: 10 } }), ring2: thing('ironring', { rarity: 'rare', rolls: { fire: 10 } }) });
    const lost = (el?: 'fire' | 'cold'): number => {
      h.hp = h.max;
      r.hurt(h, 40, 0, 0, 0, 0, undefined, el);
      return h.max - h.hp;
    };
    expect(lost('fire')).toBeCloseTo(lost() * 0.8, 0);
    expect(lost('cold')).toBeCloseTo(lost(), 5);
  });

  const power = (id: PowerId, cls: ClassId = 'warrior'): { r: Realm; bare: Realm } => {
    const slot = POWERS[id].slots[0] as GearSlot;
    const base = basesFor(cls, slot)[0]!;
    const [r, bare] = [make(cls), make(cls)];
    wears(r, { [slot]: thing(base, { rarity: 'legendary', power: id }) });
    wears(bare, { [slot]: thing(base, { rarity: 'legendary' }) });
    return { r, bare };
  };
  const blow = (r: Realm, far: number): number => {
    const h = r.heroes[0]!;
    const f = calm(r, 'knight', h.x + far, h.z);
    let n = 0;
    for (let i = 0; i < 60; i++) {
      const was = f.hp;
      r.harm(f, 20, h, {});
      r.step(DT, {});
      n += was - f.hp;
    }
    f.hp = 0;
    r.foes.splice(r.foes.indexOf(f), 1);
    return n;
  };
  it('changes how one plays with the powers of the best pieces', () => {
    const eye = power('farsight');
    expect(blow(eye.r, 12) / blow(eye.bare, 12)).toBeGreaterThan(1.2);
    expect(blow(eye.r, 2) / blow(eye.bare, 2)).toBeLessThan(0.95);
    const two = power('twinblow');
    expect(blow(two.r, 2) / blow(two.bare, 2)).toBeGreaterThan(1.08);
    const price = power('bloodprice');
    const h = price.r.heroes[0]!;
    h.hp = 10;
    run(price.r, 1.5, (_, t) => (t < DT ? { flask: 0 } : {}));
    expect(h.hp).toBeLessThan(12);
    const f = price.r.spawn('bones', h.x + 1, 0, h.z)!;
    price.r.harm(f, 1e6, h, { exact: true });
    expect(h.hp).toBeGreaterThan(12);
    const rock = power('stonewill');
    run(rock.r, 1.6);
    const wall = rock.r.heroes[0]!;
    expect(wall.shield).toBeGreaterThan(wall.max * 0.15);
    // Whoever is hit all the time has no use for it.
    const left = wall.hp;
    for (let i = 0; i < 8; i++) {
      rock.r.hurt(wall, 30, 0, 0, 0);
      run(rock.r, 0.4);
    }
    expect(wall.shield).toBe(0);
    expect(wall.hp).toBeLessThan(left - 60);
    const trail = power('firewake');
    run(trail.r, 0.3, (_, t) => (t < DT ? { roll: true, x: 1 } : {}));
    expect(trail.r.zones.some((z) => z.kind === 'fire')).toBe(true);
    const heels = power('springheel');
    expect(heels.r.heroes[0]!.boon.rolls).toBe(1);
    const guard = power('bulwark', 'warrior');
    const [a, b] = [guard.r, guard.bare].map((r) => {
      run(r, 9);
      const q = r.heroes[0]!;
      const was = q.hp;
      r.hurt(q, 40, 0, 0, 0);
      return was - q.hp;
    });
    expect(a! / b!).toBeLessThan(0.4);
  });
  it('stuns whoever stands by when somebody is thrown into a wall, but only with the gauntlets for it', () => {
    for (const on of [true, false]) {
      const { r, bare } = power('wallbreaker');
      const q = on ? r : bare;
      const h = q.heroes[0]!;
      const [f, o] = [calm(q, 'bones', h.x + 2, h.z), calm(q, 'bones', h.x + 3, h.z + 1)];
      q.chains.walled(f, h);
      expect(o.stun > 0).toBe(on);
    }
  });

  it('still costs what it did for somebody who wears nothing', () => {
    expect(make('warrior').heroes[0]!.boon).toEqual(gains({}));
  });

  it('brings home more ash with the gear for it', () => {
    const ash = { ...freshRun('expedition', stone(3, 1)), ash: 200 };
    const plain = haulOf(ash, 0, 'warrior', 'won').ash;
    expect(haulOf(ash, 0, 'warrior', 'won', { cloak: thing('warcloak', { rarity: 'rare', rolls: { ash: 12 } }) }).ash).toBe(Math.floor(plain * 1.12));
  });
});

describe('what is left behind', () => {
  const crew = (n: number): Realm => make('warrior', undefined, { stone: stone(4, 6), heroes: (['warrior', 'ranger', 'cleric', 'weaver'] as const).slice(0, n).map((cls, id) => ({ id, cls, name: 'x', local: id === 0 })) });

  it('comes as often as the table says', () => {
    const r = make('warrior');
    for (const [from, want] of Object.entries(LAYS) as [Source, (typeof LAYS)[Source]][]) {
      let [things, stones] = [0, 0];
      const N = 600;
      for (let i = 0; i < N; i++) {
        leaves(r, from, r.heroes[0]!);
        for (const l of r.loot.splice(0)) if ('gear' in l.what) things++;
          else stones++;
      }
      expect(things / N, from).toBeGreaterThan(want.chance * want.many * 0.6 - 0.02);
      expect(things / N, from).toBeLessThan(want.chance * want.many * 1.4 + 0.02);
      expect(stones / N, from).toBeLessThan(want.ember * 1.4 + 0.02);
    }
  });

  it('lies there for everybody by themselves, and fits who they are', () => {
    const r = crew(3);
    treasure(r, r.heroes[0]!, -1, 'legendary', true);
    expect(r.loot).toHaveLength(6);
    for (const h of r.heroes) {
      const own = r.loot.filter((l) => l.seat === h.id);
      expect(own).toHaveLength(2);
      for (const l of own) if ('gear' in l.what) expect([l.what.gear.rarity, l.what.gear.tier, fits(h.cls, l.what.gear.base)]).toEqual(['legendary', 6, true]);
    }
    r.loot.splice(0);
    treasure(r, r.heroes[0]!, 1, 'rare', 'gravi');
    expect(r.loot.map((l) => l.seat)).toEqual([1, 1]);
    expect(r.loot.some((l) => 'ember' in l.what && l.what.ember === 'gravi')).toBe(true);
  });

  it('comes surely from a master, and never twice from the same dead', () => {
    const r = crew(1);
    const h = r.heroes[0]!;
    const boss = r.spawn('warden', h.x + 4, h.y, h.z)!;
    r.take();
    r.harm(boss, 1e9, h, {});
    const told = has(r.take(), 'loot');
    expect(told.length).toBe(3);
    expect(told.filter((n) => 'gear' in n.l.what).every((n) => 'gear' in n.l.what && ['rare', 'legendary'].includes(n.l.what.gear.rarity))).toBe(true);
    r.loot.splice(0);
    const back = Object.assign(r.spawn('warden', h.x + 4, h.y, h.z)!, { raised: 1 });
    r.harm(back, 1e9, h, {});
    expect(r.loot).toHaveLength(0);
    // Whoever only watches throws no dice.
    const guest = make('warrior', undefined, { auth: false });
    spoils(guest, { ...back, raised: -1 });
    expect(guest.loot).toHaveLength(0);
  });

  it('does not change what the other dice say', () => {
    const [a, b] = [crew(1), crew(1)];
    treasure(b, b.heroes[0]!, -1, 'rare', true);
    expect(b.rnd()).toBe(a.rnd());
    expect(b.id()).toBe(a.id());
  });

  it('is never more than a hero could look at, and the worst goes first', () => {
    const r = crew(1);
    for (let i = 0; i < 90; i++) leaves(r, i % 3 ? 'chest0' : 'master', r.heroes[0]!);
    const gear = r.loot.filter((l) => 'gear' in l.what);
    expect(gear.length).toBeLessThanOrEqual(LYING);
    expect(gear.every((l) => 'gear' in l.what && l.what.gear.rarity !== 'common')).toBe(true);
  });

  it('has more of the good things when luck says so', () => {
    const share = (luck: number): number => seeds(1).map((rnd) => Array.from({ length: 6000 }, () => rarityOf(rnd, LAYS.elite.odds, luck)).filter((q) => q === 'rare' || q === 'legendary').length / 6000)[0]!;
    expect(share(1.6)).toBeGreaterThan(share(1) * 1.25);
    expect(new Set(Array.from({ length: 300 }, (_, i) => rarityOf(dice(i), LAYS.small.odds, 1, 'rare')))).toEqual(new Set(['rare', 'legendary']));
  });

  it('is taken up by walking over it, once, and stays where there is no room', () => {
    const r = crew(2);
    const h = r.heroes[0]!;
    r.lay({ gear: thing('robe') }, { x: h.x + 0.5, y: h.y, z: h.z }, 0);
    r.lay({ ember: 'blood' }, { x: h.x, y: h.y, z: h.z + 0.5 }, 0);
    r.lay({ gear: thing('robe') }, h, 1);
    r.lay({ gear: thing('robe') }, { x: h.x + TREAD + 1, y: h.y, z: h.z }, 0);
    const hand = new Hand();
    const got: Loot['what'][] = [];
    const go = (s: Stash): void => {
      hand.step(r, 0, s, (id) => r.takes(h, id));
      for (const n of has(r.take(), 'taken')) {
        const w = hand.taken(n.id, n.by, 0);
        if (w) got.push(w);
      }
    };
    const crammed: Stash = { ...empty(), bag: Array.from({ length: PLACES }, () => thing('sash')) };
    go(crammed);
    expect([got.length, hand.full, r.loot.length]).toEqual([1, true, 3]);
    go(empty());
    expect([got.length, hand.full, r.loot.length]).toEqual([2, false, 2]);
    go(empty());
    expect(got).toHaveLength(2);
    // What belongs to somebody else cannot be taken, and nothing from far away.
    expect(r.loot.map((l) => r.takes(h, l.id))).toEqual([false, true]);
  });
  it('asks again when a word got lost, but not at every step', () => {
    const r = crew(1);
    const h = r.heroes[0]!;
    r.lay({ gear: thing('robe') }, h, 0);
    const hand = new Hand();
    let asked = 0;
    for (let i = 0; i < 150; i++) {
      hand.step(r, 0, empty(), () => (asked++, true));
      r.step(DT, {});
    }
    expect(asked).toBeGreaterThan(1);
    expect(asked).toBeLessThan(5);
  });
});

/* ------------------------------------------------------------ the bag */

describe('the bag', () => {
  const some = (): Stash => {
    let s = empty();
    for (const g of [thing('robe', { rarity: 'rare', sockets: [null] }), thing('plate', { rarity: 'magic' }), thing('ironring'), thing('goldring', { rarity: 'rare', sockets: ['storm'] }), thing('bonering', { rarity: 'legendary', sockets: [null, null] }), thing('warrior-blade')]) s = put(s, g);
    return frozen(putEmber(putEmber(s, 'pyre', 2), 'blood'));
  };

  it('puts on, changes and takes off without ever losing or doubling a thing', () => {
    let s = some();
    const ids = s.bag.map((g) => g.id).sort();
    const count = (q: Stash): number[] => [...q.bag, ...Object.values(q.worn).flatMap((w) => Object.values(w ?? {}))].map((g) => g.id).sort();
    s = frozen(wear(s, 'warrior', ids[0]!));
    expect(wornBy(s, 'warrior').chest?.base).toBe('robe');
    s = frozen(wear(s, 'warrior', ids[1]!));
    expect(wornBy(s, 'warrior').chest?.base).toBe('plate');
    // The old one lies where the new one was.
    expect(s.bag.some((g) => g.base === 'robe')).toBe(true);
    for (const i of [2, 3, 4]) s = frozen(wear(s, 'warrior', ids[i]!));
    expect([wornBy(s, 'warrior').ring1, wornBy(s, 'warrior').ring2].map((g) => g?.base).sort()).toEqual(['bonering', 'goldring']);
    const turned = swapRings(s, 'warrior');
    expect(wornBy(turned, 'warrior').ring1).toBe(wornBy(s, 'warrior').ring2);
    s = frozen(strip(s, 'warrior', 'chest'));
    expect(wornBy(s, 'warrior').chest).toBeUndefined();
    expect(count(s)).toEqual(ids);
    // The greatsword is nothing for a ranger, and nothing goes where it does not belong.
    expect(wear(s, 'ranger', ids[5]!)).toBe(s);
    expect(wear(s, 'warrior', ids[5]!, 'head')).toBe(s);
    const packed = { ...s, bag: Array.from({ length: PLACES }, () => thing('sash')) };
    expect(strip(packed, 'warrior', 'ring1')).toBe(packed);
    expect(put(packed, thing('robe'))).toBe(packed);
  });

  it('sets stones, breaks the old one, and gives it back whole for ash', () => {
    let s = some();
    const [robe, , , ring] = s.bag;
    s = frozen(socket(s, robe!.id, 0, 'pyre'));
    expect([s.bag[0]!.sockets, s.embers.pyre]).toEqual([['pyre'], 1]);
    expect(socket(s, robe!.id, 0, 'gravi')).toBe(s);
    expect(socket(s, robe!.id, 5, 'pyre')).toBe(s);
    const over = socket(s, robe!.id, 0, 'blood');
    expect([over.bag[0]!.sockets, over.embers.pyre, over.embers.blood]).toEqual([['blood'], 1, 0]);
    const out = unsocket(s, robe!.id, 0);
    expect([out.bag[0]!.sockets, out.embers.pyre]).toEqual([[null], 2]);
    expect(unsocket(out, robe!.id, 0)).toBe(out);
    // On somebody it works the same way.
    const on = unsocket(wear(s, 'cleric', ring!.id), ring!.id, 0);
    expect([wornBy(on, 'cleric').ring1!.sockets, on.embers.storm]).toEqual([[null], 1]);
    expect(FREEING).toBeGreaterThan(0);
  });

  it('breaks up one or all of a rarity, but never what is kept or worn', () => {
    let s = some();
    const [robe, plate, , gold] = s.bag;
    const one = salvage(s, [gold!.id]);
    expect([one.ash, one.gone, one.stash.bag.length, one.stash.embers.storm]).toEqual([ashOf(gold!), 1, 5, 1]);
    s = keep(s, robe!.id, true);
    expect(salvageOf(s, 'rare')).toEqual([gold!.id]);
    expect(salvage(s, [robe!.id]).stash).toBe(s);
    s = wear(s, 'warrior', plate!.id);
    expect(salvageOf(s, 'magic')).toEqual([]);
    expect(salvage(s, [plate!.id]).gone).toBe(0);
    for (const [i, r] of RARITIES.entries()) if (i) expect(ashOf(thing('robe', { rarity: r }))).toBeGreaterThan(ashOf(thing('robe', { rarity: RARITIES[i - 1]! })));
  });

  it('sorts without losing anything', () => {
    const s = some();
    for (const by of ['rarity', 'slot', 'fresh'] as const) expect(sorted(s, by).bag.map((g) => g.id).sort()).toEqual(s.bag.map((g) => g.id).sort());
    expect(sorted(s, 'rarity').bag[0]!.rarity).toBe('legendary');
    expect(sorted(sorted(s, 'slot'), 'slot')).toEqual(sorted(s, 'slot'));
  });

  it('says what would be better and what worse', () => {
    const who = { cls: 'warrior' as const, worn: { main: thing('warrior-plain', { rarity: 'rare', rolls: { crit: 3 } }) } };
    const c = compare(who, thing('warrior-plain', { rarity: 'rare', rolls: { might: 4.5 } }))!;
    expect(c.lines.find((l) => l.id === 'might')!.by).toBeGreaterThan(0);
    expect(c.lines.find((l) => l.id === 'crit')!.by).toBeLessThan(0);
    expect(without(who, 'main').lines.every((l) => l.by < 0)).toBe(true);
    expect(compare(who, thing('ranger-plain'))).toBeNull();
    expect(better(thing('warrior-high', { rarity: 'legendary', rolls: { might: 4.9, crit: 3.3, haste: 4.4 } }), who)).toBe(true);
    expect(better(thing('warrior-plain', { tier: 1 }), who)).toBe(false);
    expect(better(thing('ranger-high', { rarity: 'legendary' }), who)).toBe(false);
  });

  it('shows the numbers the realm really has', () => {
    const rnd = dice(5);
    for (const cls of CLASSES) {
      const worn = full(rnd, cls, 'rare', 10);
      const r = make(cls);
      wears(r, worn);
      const h = r.heroes[0]!;
      const rows = Object.fromEntries(sheet({ cls, worn }).map((q) => [q.id, q.value]));
      expect(rows.health).toBe(h.max);
      expect(rows.might).toBeCloseTo((h.boon.dmg - 1) * 100, 0);
      expect(rows.fire).toBeCloseTo(h.boon.vsFire * 100, 0);
    }
  });
});

/* ------------------------------------------------------------ over the line and out of files */

describe('strangers', () => {
  it('read a look as it was written, in few letters', () => {
    for (const [n, rnd] of seeds(400).entries()) {
      const cls = CLASSES[n % CLASSES.length]!;
      const worn = full(rnd, cls, RARITIES[n % 4]!, 5);
      for (const g of Object.values(worn)) g.sockets = g.sockets.map(() => EMBERS[Math.floor(rnd() * 5)]!);
      const look = lookOf(worn, cls);
      const text = packLook(look);
      expect(text.length).toBeLessThanOrEqual(80);
      expect(readLook(text, cls)).toEqual(look);
    }
    expect(readLook('', 'cleric')).toEqual(plainLook('cleric'));
  });
  it('cannot send a look that breaks anything', () => {
    const good = packLook(lookOf(full(dice(1), 'warrior', 'rare', 5), 'warrior'));
    const bad = [null, 7, {}, [], 'g1', 'g2' + good.slice(2), good + '0', good.slice(1), good.replace(/^g1./, 'g1z'), good.slice(0, -1) + 'z', '<img src=x onerror=alert(1)>', '__proto__', 'x'.repeat(5000), good.toUpperCase(), good.slice(0, 5) + '\u0000' + good.slice(6), 'g1' + '0'.repeat(33) + '٣'];
    for (const v of bad) expect(readLook(v, 'warrior')).toBeNull();
    for (let i = 0; i < 2000; i++) {
      const rnd = dice(i);
      const v = [...good].map((c) => (rnd() < 0.2 ? String.fromCharCode(33 + Math.floor(rnd() * 90)) : c)).join('');
      const got = readLook(v, 'warrior');
      if (got) expect(readLook(packLook(got), 'warrior')).toEqual(got);
    }
  });

  it('cannot wear anything that could not be found', () => {
    const wild = { base: 'warrior-plain', rarity: 'rare', tier: 10, id: 5, sockets: ['pyre', 'pyre', 'pyre', 'pyre'], power: 'twinblow', rolls: { might: 9e9, haste: 9e9, crit: 9e9, keen: 9e9, cool: 9e9, wall: 9e9, __proto__: 4, life: 9e9 } };
    const g = cleanGear(wild)!;
    expect(Object.keys(g.rolls)).toHaveLength(3);
    expect(g.rolls.might).toBe(rangeOf('might', g)[1]);
    expect(g.sockets).toEqual(['pyre']);
    expect(g.power).toBeUndefined();
    for (const v of [null, 3, 'robe', [], {}, { ...wild, base: 'constructor' }, { ...wild, base: '__proto__' }, { ...wild, tier: 11 }, { ...wild, tier: 1.5 }, { ...wild, tier: NaN }, { ...wild, rarity: 'divine' }]) expect(cleanGear(v)).toBeNull();
    expect(cleanGear({ ...wild, rolls: { might: NaN, haste: -5, crit: '9' } })!.rolls).toEqual({});
    expect(cleanGear({ ...wild, rarity: 'common' })).toMatchObject({ rolls: {}, sockets: [] });
    expect(cleanWorn({ head: wild, main: wild, __proto__: wild, legs: wild })).toEqual({ main: g });
    // The strongest anybody can claim to be is what can be found.
    const r = make('warrior');
    r.wears(r.heroes[0]!, '', Object.fromEntries(SLOTS.map((s) => [s, { ...wild, base: basesFor('warrior', s)[0]! }])) as never);
    expect(r.heroes[0]!.boon.dmg).toBeLessThan(1.5);
    expect(dressed('nonsense', { main: 'x' }, 'warrior')).toEqual({ worn: {}, dress: plainLook('warrior') });
  });

  it('get their loot over the line as it was laid', () => {
    const r = make('warrior');
    treasure(r, r.heroes[0]!, 0, 'legendary', true);
    for (const n of has(r.take(), 'loot')) expect(readNews(JSON.parse(JSON.stringify(n)))).toEqual(n);
    for (const l of r.loot) expect(readLoot(JSON.parse(JSON.stringify(l)))).toEqual(l);
    for (const what of [{ gear: { base: 'robe' } }, { ember: 'sun' }, {}, null, 'x']) expect(readLoot({ id: 1, x: 0, y: 0, z: 0, seat: 0, what })).toBeNull();
    const worn = full(dice(3), 'cleric', 'legendary', 9);
    expect(cleanWorn(readWorn(JSON.parse(JSON.stringify(worn))))).toEqual(worn);
  });
});

describe('where gear is kept', () => {
  const rich = (): Ledger => {
    const rnd = dice(9);
    let s = empty();
    const more = (n: number): void => {
      for (let i = 0; i < n; i++) s = put(s, found(rnd, CLASSES[i % 8]!, RARITIES[i % 4]!, 1 + (i % 10)));
    };
    more(50);
    for (const cls of CLASSES) for (const g of s.bag) if (fits(cls, g.base) && !wornBy(s, cls)[placesOf(g.base)[0]!]) s = wear(s, cls, g.id);
    more(20);
    s = keep(putEmber(s, 'gravi', 4), s.bag[0]!.id, true);
    return forge({ bag: { ...satchel(null), ash: 40 }, gear: s });
  };
  it('goes into the file and comes back whole', () => {
    const l = rich();
    expect(l.gear.bag.length).toBeGreaterThan(5);
    expect(unpackLedger(packLedger(l))).toEqual(l);
    expect(forge(JSON.parse(JSON.stringify(l)))).toEqual(l);
  });
  it('opens an old record without gear, and keeps everything in it', () => {
    const { gear: _, ...old } = rich();
    const l = forge(old);
    expect(l.gear).toEqual(empty());
    expect({ ...l, gear: null }).toEqual({ ...old, gear: null });
    expect(unpackLedger(packLedger(old as Ledger)).gear).toEqual(empty());
  });
  it('leaves out what is broken, and keeps the rest', () => {
    const good = thing('robe', { rarity: 'rare', rolls: { life: 3 }, sockets: [null] });
    const s = stash({ worn: { warrior: { chest: good, head: { base: 'ring' }, main: thing('ranger-plain') }, wizard: { chest: good }, constructor: 1 }, bag: [good, null, 'x', { ...good, tier: 99 }, thing('plate')], embers: { pyre: 3.7, blood: -4, storm: 1e9, sun: 4 }, kept: [good.id, 'x', 77] });
    expect(s.worn).toEqual({ warrior: { chest: good } });
    // The same number twice is two things, and each of them has its own.
    expect(s.bag.map((g) => g.base)).toEqual(['robe', 'plate']);
    expect(new Set([good.id, ...s.bag.map((g) => g.id)]).size).toBe(3);
    expect(s.embers).toEqual({ pyre: 3, storm: 99 });
    expect(s.kept).toEqual([good.id]);
    for (const v of [null, 4, 'x', [], { bag: 'x', worn: [], embers: null, kept: {} }]) expect(stash(v)).toEqual(empty());
    expect(stash({ bag: Array.from({ length: 500 }, () => thing('sash')) }).bag).toHaveLength(PLACES);
  });
  it('joins two records, and the same file twice gives nothing more', () => {
    const [mine, theirs] = [rich(), forge({ gear: put(put(empty(), thing('goldring', { rarity: 'legendary' })), thing('robe')) })];
    const both = merge(mine, theirs);
    expect(both.gear.bag.length).toBe(mine.gear.bag.length + 2);
    expect(merge(both, theirs)).toEqual(both);
    expect(joined(mine.gear, mine.gear)).toEqual(mine.gear);
    expect(joined(empty(), mine.gear).worn).toEqual(mine.gear.worn);
  });
  it('loses nothing that another tab has found, and brings nothing back that was broken up here', async () => {
    const data = new Map<string, unknown>();
    const files: FileStore = { get: async (k) => structuredClone(data.get(k)), put: async (k, v) => void data.set(k, structuredClone(v)), delete: async (k) => void data.delete(k), keys: async () => [...data.keys()] };
    const texts = new Map<string, string>();
    const text: TextStore = { getItem: (k) => texts.get(k) ?? null, setItem: (k, v) => void texts.set(k, v), removeItem: (k) => void texts.delete(k) };
    const [old, fresh] = [thing('robe'), thing('plate', { rarity: 'legendary' })];
    const first = new Vault(text, files, 1);
    first.keep({ ...(await first.open()), gear: put(empty(), old) });
    await first.flush();
    const [a, b] = [new Vault(text, files, 1), new Vault(text, files, 1)];
    const [la, lb] = [await a.open(), await b.open()];
    a.keep({ ...la, gear: put(la.gear, fresh) });
    await a.flush();
    b.keep({ ...lb, gear: salvage(lb.gear, [old.id]).stash });
    await b.flush();
    expect(b.ledger.gear.bag.map((g) => g.id)).toEqual([fresh.id]);
    expect(forge(data.get(KEYS.ledger)).gear.bag.map((g) => g.id)).toEqual([fresh.id]);
    expect(caught(lb.gear, lb.gear, la.gear)).toBe(la.gear);
  });
});

/* ------------------------------------------------------------ words */

describe('the words for gear', () => {
  const lines = (w: GearWords): string[] => {
    const out: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') out.push(v);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(w);
    const rnd = dice(4);
    for (const cls of CLASSES) for (const rarity of RARITIES) {
      const worn = full(rnd, cls, rarity, 10);
      for (const g of Object.values(worn)) {
        g.sockets = g.sockets.map(() => EMBERS[Math.floor(rnd() * 5)]!);
        const t = tip(g, cls);
        out.push(nameOf(w, g), tipKind(w, t), ...tipLines(w, t, () => 'x').map((l) => l.text));
      }
      const who = whoOf({ ...empty(), worn: { [cls]: worn } }, cls);
      for (const q of sheet(who)) out.push(...Object.values(rowText(w, q)));
      for (const c of without(who, 'chest').lines) out.push(changeText(w, c).value);
    }
    for (const id of POWER_IDS) out.push(powerText(w, id));
    for (const e of EMBERS) out.push(emberText(w, e, true), emberText(w, e, false));
    for (const k of ['light', 'medium', 'heavy'] as const) out.push(weightText(w, k));
    for (const s of STATS) out.push(statText(w, s, STAT[s].top));
    out.push(w.tier(3), w.free(15), w.salvage(4), w.gone(1, 3), w.gone(3, 9), w.gone(12, 40), w.room(3, 60), w.heavier('a', 'b'));
    return out;
  };
  const paths = (v: unknown, at = ''): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, q]) => paths(q, `${at}/${k}`)) : [at]);

  it('are there in both languages, with the same numbers in the same places', () => {
    expect(paths(gearUk)).toEqual(paths(gearEn));
    const holes = (s: string): string[] => [...new Set(s.match(/\{\d\}/g) ?? [])].sort();
    const read = (w: GearWords): Record<string, string[]> => Object.fromEntries((Object.entries({ ...w.stats, ...w.rows, ...w.powers, ...w.weights }) as [string, readonly string[]][]).map(([k, v]) => [k, holes(v[1]!)]));
    const [uk, en] = [read(gearUk), read(gearEn)];
    expect(uk).toEqual(en);
    for (const e of EMBERS) for (const k of ['weapon', 'armour'] as const) expect(holes(gearUk.embers[e][k]), `${e} ${k}`).toEqual(holes(gearEn.embers[e][k]));
  });
  it('leave no gap open, and keep to their alphabet', () => {
    const [uk, en] = [lines(gearUk), lines(gearEn)];
    for (const s of [...uk, ...en]) expect(s, s).not.toMatch(/undefined|NaN|object/);
    for (const s of en) expect(s, s).not.toMatch(/[Ѐ-ӿ]/);
    for (const s of uk) {
      expect(s, s).not.toMatch(/[ыэъёЫЭЪЁ'"]/);
      expect(s.replace(/^x$|: x(, x)*$|→ b|^Вага: a/g, ''), s).not.toMatch(/[A-Za-z]/);
    }
    // What comes out of the numbers has no gaps, and a comma in Ukrainian.
    const full = tipLines(gearUk, tip(thing('ironring', { rarity: 'rare', rolls: { might: 4.5 }, sockets: [null] }), 'warrior'), () => '');
    expect(full.map((l) => l.text)).toContain('Шкода більша на 4,5%');
    for (const s of [...POWER_IDS.map((id) => powerText(gearUk, id)), ...EMBERS.flatMap((e: EmberId) => [emberText(gearUk, e, true), emberText(gearEn, e, false)])]) expect(s).not.toContain('{');
  });
  it('do not split a number from its unit', () => {
    expect(powerText(gearUk, 'stonewill')).toContain('1\u00a0с');
    expect(powerText(gearEn, 'cometfall')).toContain('4\u00a0m');
  });
});

/* ------------------------------------------------------------ with a friend */

describe('two of them', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** Somebody in front of a screen, with a bag of their own. */
  class Friend {
    stash: Stash;
    readonly party: Party;
    readonly heard: News[] = [];
    readonly hand = new Hand();
    constructor(name: string, web: Web, readonly cls: ClassId, worn: Worn, way?: Way) {
      this.stash = { ...empty(), worn: { [cls]: worn } };
      this.party = new Party({
        adapter: async () => web.adapter(way), me: { token: `secret of ${name}`, name }, cls,
        desk: { stone: stone(4, 6), module: 'expedition', seals: [], config: { ...PRESETS.standard }, lit: false },
        load: () => new Promise((r) => setTimeout(r, 60)), changed: () => undefined, over: () => undefined,
        dress: (c) => ({ dress: packLook(lookOf(wornBy(this.stash, c), c)), worn: wornBy(this.stash, c) }),
      });
      setInterval(() => {
        const r = this.party.realm;
        const h = r?.hero(this.party.seat);
        this.party.frame(DT, IDLE({ x: (h?.x ?? 0) + 5, y: 1, z: h?.z ?? 0 }));
        if (r) this.hand.step(r, this.party.seat, this.stash, (id) => this.party.takes(id));
        for (const n of this.party.news()) {
          this.heard.push(n);
          const what = n.e === 'taken' ? this.hand.taken(n.id, n.by, this.party.seat) : null;
          if (what && 'gear' in what) this.stash = put(this.stash, what.gear);
        }
      }, 1000 / 60);
    }
    hero(seat: number) {
      return this.party.realm!.hero(seat)!;
    }
  }

  it('see what the other wears, change it in the middle of a run, and each takes their own', async () => {
    const web = new Web();
    const heavy: Worn = { chest: thing('plate', { rarity: 'rare', rolls: { life: 4 } }), head: thing('greathelm'), shoulders: thing('pauldrons'), feet: thing('sabatons') };
    // More than there is: whoever leads cuts it to what can be found.
    const wild: Worn = { main: thing('warlock-high', { rarity: 'rare', rolls: { might: 900 }, sockets: ['pyre'] }) };
    const [a, b] = [new Friend('A', web, 'warrior', {}), new Friend('B', web, 'warlock', { ...heavy, ...wild })];
    a.party.solo();
    await pass(300);
    void a.party.open();
    await pass(300);
    void b.party.join(a.party.code!);
    await pass(1200);
    for (const f of [a, b]) {
      expect(f.hero(1).dress.weight).toBe('heavy');
      expect(f.hero(1).dress.look).toMatchObject({ chest: 'plate', main: 'high' });
      expect(f.hero(1).dress.ember.main).toBe('pyre');
    }
    expect(a.hero(1).boon.dmg).toBeLessThan(1.2);
    a.party.launch({ module: 'expedition', seals: [], stone: stone(4, 6), seed: 5 });
    await pass(1500);
    const [r, g] = [a.party.realm!, b.party.realm!];
    expect(r.mode).toBe('depths');
    expect(a.hero(1).dress.weight).toBe('heavy');
    const was = a.hero(1).max;
    // The plate comes off, on the other side of the line.
    b.stash = strip(b.stash, 'warlock', 'chest');
    b.party.wear();
    await pass(400);
    expect(a.hero(1).worn.chest).toBeUndefined();
    expect(a.hero(1).max).toBeLessThan(was);
    expect(a.hero(1).dress.look.chest).toBe('own');
    // Something falls for each of them, at the feet of both.
    const q = a.hero(1);
    r.lay({ gear: thing('robe', { rarity: 'rare', rolls: { life: 3 }, sockets: [null] }) }, q, 1);
    r.lay({ gear: thing('sash') }, q, 0);
    await pass(900);
    expect(g.loot.filter((l) => l.seat === 1)).toHaveLength(0);
    expect(r.loot.filter((l) => l.seat === 1)).toHaveLength(0);
    expect(b.stash.bag.map((t) => t.base).sort()).toEqual(['plate', 'robe']);
    const far = Math.hypot(a.hero(0).x - q.x, a.hero(0).z - q.z);
    expect(a.stash.bag.map((t) => t.base)).toEqual(far < TREAD ? ['sash'] : []);
    a.party.leave();
    b.party.leave();
  });
});
