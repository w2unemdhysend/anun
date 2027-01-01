import { describe, expect, it, vi } from 'vitest';
import { outfit } from '../art/gearMeshes';
import { footOf, ROOT } from '../art/vegetation';
import { spacesOf } from '../audio/acoustics';
import { dullOf, faintOf } from '../audio/heart';
import { CLEAR as OPEN_EARS } from '../audio/dive';
import { prime, primed } from '../combat/ails';
import { cleanGraphics, graded, GRAPHICS } from '../config/graphics';
import type { BaseId } from '../equipment/bases';
import { lookOf, packLook, readLook } from '../equipment/look';
import { ashOf, empty, put as into, putEmber, salvage, socket, wear, wornBy } from '../equipment/stash';
import { weightOf } from '../equipment/stats';
import { SLOTS, type Gear, type Worn } from '../equipment/types';
import { haven } from '../hideout/haven';
import { BARE, grow, growthOf, MASTERS } from '../hideout/sanctuaryGrowth';
import { plainStone } from '../maps/waystones';
import { EVERY, OPEN } from '../modes/deck';
import { eventIn } from '../modes/driftEvents';
import { freshFate } from '../modes/fateRun';
import { freshRun } from '../modes/run';
import { bind, BINDS, clashes, HANDLING, holders } from '../player/binds';
import type { ClassId } from '../player/classes';
import { EARLY, LATE } from '../player/moves';
import { BURDEN, WEIGHTS, type Weight } from '../player/weight';
import { forge } from '../progression/forge';
import { STAKE } from '../progression/hubRelics';
import { packLedger, unpackLedger } from '../progression/store';
import { shutIn } from '../realm/masonry';
import type { Realm } from '../realm/realm';
import { IDLE, type Hero, type Input, type News } from '../realm/types';
import { endOf, fogged, rimOf, type Paint } from '../rendering/atmosphere';
import { shift, wellOf } from '../rendering/skylightParallax';
import { GRADES } from '../rendering/tiers';
import { LOOKS, sunWay } from '../stage/looks';
import baked from '../stage/grove/baked.json';
import { graphics, handling, KEPT, setGraphics, setHandling } from '../ui/settings/kept';
import { ANCHORS, BAY, CLEAR, GRAND, OPENING, PIER, TIGHT } from '../world/architecturalPlans';
import { dig } from '../world/dig';
import { anchorage } from '../world/finds';
import { floorAt, openAt } from '../world/ground';
import { BIOMES, CELL, RISE, type BiomeId, type Place } from '../world/plan';
import { planted, stemOf, STEMS } from '../world/thicket';
import { gatewayOf } from '../world/transitions';
import { WET, weatherAt } from '../world/weather';
import { earn, freshProgress } from '../../../profile/progress';
import { calm, DT, has, make, run } from './act';
import { hall } from './hall';

/**
 * The whole of the sixth phase in one file. What each part does by itself is asked in phase6-*.test.ts; here it is asked whether the parts
 * hold together: in lands as they are really dug, and in one hero who wears, climbs, falls and strikes.
 */
vi.hoisted(() => {
  const all = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v), removeItem: (k: string) => void all.delete(k) } });
  Object.assign(globalThis, { document: { documentElement: { lang: 'en' } }, matchMedia: () => ({ matches: false, addEventListener: () => {} }) });
});

const dug = new Map<BiomeId, Place>();
const land = (biome: BiomeId): Place => dug.get(biome) ?? dug.set(biome, dig({ biome, tier: 6, seed: 77 })).get(biome)!;
let made = 0;
const thing = (base: BaseId, more: Partial<Gear> = {}): Gear => ({ id: ++made, base, rarity: 'rare', tier: 10, rolls: {}, sockets: [null], ...more });
const PLATE: Worn = { head: thing('greathelm'), chest: thing('plate'), shoulders: thing('pauldrons'), feet: thing('sabatons') };
const ROBE: Worn = { head: thing('hood'), chest: thing('robe'), shoulders: thing('mantle'), feet: thing('softboots') };
const clothes = (r: Realm, worn: Worn): Hero => (r.wears(r.heroes[0]!, '', worn), r.heroes[0]!);
/** Steps two or more heroes, each with a wish of their own. */
function together(r: Realm, seconds: number, wish: (h: Hero, t: number) => Partial<Input>): News[] {
  const all: News[] = [];
  for (let t = 0; t < seconds; t += DT) {
    r.step(DT, Object.fromEntries(r.heroes.map((h) => [h.id, { ...IDLE({ x: h.x + Math.cos(h.yaw) * 4, y: h.y + 1.1, z: h.z + Math.sin(h.yaw) * 4 }), ...wish(h, t) }])));
    all.push(...r.take());
  }
  return all;
}

describe('1. places are built for people', () => {
  it('has bays, ways and openings of one measure', () => {
    // A bay is one cell of the grid: 4 m and not 4.5, because the relief and every carved piece are 4 m wide. A way between piers keeps its 5.86 m.
    expect([BAY, PIER, CLEAR]).toEqual([CELL, 0.9, 3.1]);
    expect(TIGHT).toMatchObject({ wide: 5.86, high: 5.5 });
    expect(GRAND.wide).toBe(2 * CELL);
    expect(OPENING.high / OPENING.wide).toBe(2);
    expect(OPENING.wide).toBeLessThan(CLEAR);
  });
  it('has something to be thrown against in every open land', () => {
    for (const biome of ['coast', 'dunes', 'pinewood', 'jungle', 'citadel'] as const) {
      const p = land(biome);
      const far = [...anchorage(p)].flatMap((d, c) => (d >= 0 && p.rooms[p.room[c]!]!.kind !== 'boss' ? [d] : []));
      expect(far.length, biome).toBeGreaterThan(100);
      expect(Math.max(...far), biome).toBeLessThan(ANCHORS[1]);
    }
  });
  it('opens a secret room when somebody is thrown into its panel, and drops the fire that a shot meets', () => {
    const p = land('crypts');
    const [secret, bowl] = [p.secrets[0]!, p.hangings[0]!];
    const r = make('ranger', p);
    const room = { x: ((secret.cells[0]! % p.w) + 0.5) * CELL, z: (Math.floor(secret.cells[0]! / p.w) + 0.5) * CELL };
    expect(shutIn(r, room)).toBe(true);
    // Out of the wall into the room, as the panel looks.
    const [nx, nz] = [Math.sin(secret.turn), Math.cos(secret.turn)];
    const [x, z] = [secret.x + nx * 2, secret.z + nz * 2];
    const f = calm(r, 'bones', x, z);
    Object.assign(f, { y: floorAt(p, x, z) + 0.4, vx: -nx * 15, vz: -nz * 15, vy: 2, thrown: 1, grounded: false, by: 0 });
    expect(has(run(r, 0.6), 'secret')).toEqual([{ e: 'secret', i: 0, by: 0 }]);
    expect(shutIn(r, room)).toBe(false);

    const s = make('ranger', p);
    const h = s.heroes[0]!;
    const spots = Array.from({ length: 16 }, (_, i) => ({ x: bowl.x + 4 * Math.cos(i * 0.39), z: bowl.z + 4 * Math.sin(i * 0.39) })).map((q) => ({ ...q, y: floorAt(p, q.x, q.z) }));
    s.bring(h, spots.find((q) => Number.isFinite(q.y) && openAt(p, q.x, q.y + 1, q.z, 0.6))!);
    const under = Object.assign(calm(s, 'bones', bowl.x, bowl.z), { y: floorAt(p, bowl.x, bowl.z) });
    const news = run(s, 3, (_, t) => ({ primary: t < 0.3, aim: { x: bowl.x, y: bowl.y, z: bowl.z, id: -1 } }));
    expect(has(news, 'hanging').map((n) => n.s)).toEqual([1, 2]);
    expect(under.max - under.hp).toBeGreaterThan(20);
  });
});

describe('2. lands hold together', () => {
  it('has the roots of every tree below the lowest ground under its foot, on slopes too', () => {
    const models = baked as unknown as Record<string, { low: number }>;
    let [trees, sloping] = [0, 0];
    for (const biome of ['pinewood', 'jungle', 'coast', 'glacier'] as const) for (const q of planted(land(biome))) {
      // Trunks only: their bark goes on below the ground. Ledges and roots of old trees lie on rock.
      if (q.hung || !STEMS[q.sort] || !(models[q.sort]!.low < 0) || /roots$|ledge$/.test(q.sort)) continue;
      const foot = footOf(land(biome), q.x, q.z, stemOf(q.sort, q.size));
      const bottom = q.y + models[q.sort]!.low * q.size;
      expect(bottom, `${biome}: ${q.sort} at ${q.x.toFixed(1)} / ${q.z.toFixed(1)}`).toBeLessThan(foot.low);
      trees++;
      if (foot.high - foot.low > 0.15) sloping++;
    }
    expect(trees).toBeGreaterThan(300);
    expect(sloping).toBeGreaterThan(20);
    expect(ROOT).toEqual([0.45, 0.75]);
  });
  it('goes to the sky bridges through a portal and nowhere else', () => {
    for (const b of BIOMES) {
      if (b !== 'astral') for (const s of [1, 2, 3]) expect(gatewayOf('astral', b, s)).toBe('portal');
      for (const a of BIOMES) if (a !== b && a !== 'astral' && b !== 'astral') expect(gatewayOf(a, b, 4)).not.toBe('portal');
    }
  });
  it('loses what is far away in the very colour of the sky behind it', () => {
    const l = LOOKS.coast;
    const s: Paint = { horizon: l.heaven!.horizon, zenith: l.heaven!.zenith, nadir: l.heaven!.nadir, sun: sunWay(l), hue: l.sun!.hue };
    for (const d of [[1, 0, 0], [0, 0.28, 0.96], [-0.8, 0, 0.6]] as const) {
      const [there, sky] = [fogged([0.9, 0.05, 0.4], s, l, GRADES.ultra, d, endOf(GRADES.ultra)), rimOf(s, d)];
      for (const i of [0, 1, 2]) expect(there[i]!).toBeCloseTo(sky[i]!, 6);
    }
  });
  it('has real shafts over the holes in its vaults: 16 to 20 m of them, and they shift as one walks', () => {
    const wells = (['crypts', 'catacombs', 'nave'] as const).flatMap((b) => land(b).breaches.map((q) => wellOf(land(b), q)));
    expect(wells.length).toBeGreaterThan(3);
    for (const w of wells) {
      expect(w.top - w.y).toBeGreaterThanOrEqual(16);
      expect(w.top - w.y).toBeLessThanOrEqual(20);
    }
    expect(shift(9 - 2, 4)).toBeGreaterThan(11);
  });
});

describe('3. a hero gets about, and fights out of it', () => {
  /** A block two levels high from cell 7 on. */
  const block = (): Place => {
    const p = hall(12, 10, 24);
    for (let k = 1; k <= 10; k++) for (let i = 7; i <= 12; i++) p.level[k * p.w + i] = 2;
    p.start = { x: 22, y: 0, z: 22 };
    return p;
  };
  it('pulls up at an edge and strikes a sure blow from there, which throws farther', () => {
    const thrown = [false, true].map((climbs) => {
      const p = block();
      if (!climbs) p.start = { x: 28.6, y: 2 * RISE, z: 22 };
      const r = make('warrior', p);
      const h = r.heroes[0]!;
      const all = climbs ? run(r, 1.4, (q, t) => ({ x: q.y < 3.7 || q.x < 28.6 ? 1 : 0, jump: t > 0.55 && t < 0.57, held: true })) : [];
      expect(has(all, 'climb')).toHaveLength(climbs ? 1 : 0);
      expect(h.y).toBeCloseTo(2 * RISE, 1);
      expect(h.m.flow > 0).toBe(climbs);
      const f = Object.assign(calm(r, 'bones', h.x + 1.8, h.z), { y: h.y, oy: h.y });
      const news = run(r, 0.45, (q, t) => ({ primary: t < 0.1, aim: { x: q.x + 3, y: q.y + 1, z: q.z } }));
      expect(has(news, 'hit')[0]!.how === 'crit' || !climbs).toBe(true);
      expect(has(news, 'flow')).toHaveLength(climbs ? 1 : 0);
      return f.vx;
    });
    expect(thrown[1]!).toBeGreaterThan(thrown[0]! * 1.2);
  });
  it('forgives 120 ms after an edge and 140 ms before the ground', () => {
    expect([LATE, EARLY]).toEqual([0.12, 0.14]);
  });
  it('gets lighter or heavier with what is worn, and everything follows: kicks, dash, pull, plunge', () => {
    const of = (worn: Worn) => BURDEN[clothes(make('cleric'), worn).dress.weight];
    const [light, own, heavy] = [of(ROBE), of({}), of(PLATE)];
    expect([light, own, heavy]).toEqual(WEIGHTS.map((w: Weight) => BURDEN[w]));
    expect([light.kicks, own.kicks, heavy.kicks]).toEqual([3, 2, 1]);
    expect(light.dash).toBeGreaterThan(own.dash);
    expect(own.dash).toBeGreaterThan(heavy.dash);
    expect(heavy.plunge).toBeGreaterThan(own.plunge);
    expect(own.flow).toBeGreaterThan(light.flow);
    // In the air: the same key, another way.
    const flown = [ROBE, PLATE].map((worn) => {
      const r = make('cleric', hall(12, 10, 24));
      const h = clothes(r, worn);
      Object.assign(h, { x: 10, y: 6, grounded: false, vy: 0 });
      h.m.sprung = true;
      const all = run(r, 0.2, (_, t) => ({ x: 1, roll: t < 0.02 }));
      expect(has(all, 'dash')).toHaveLength(1);
      return h.x - 10;
    });
    expect(flown[0]!).toBeGreaterThan(flown[1]! * 1.25);
  });
  it('sets off everything primed around it with a plunge, wider and harder in plate', () => {
    const [thin, thick] = [ROBE, PLATE].map((worn) => {
      const r = make('warrior', hall(12, 12, 24));
      const h = clothes(r, worn);
      Object.assign(h, { y: 5, grounded: false, vy: 0 });
      const [a, b] = [calm(r, 'bones', h.x + 2, h.z), calm(r, 'bones', h.x - 2, h.z)];
      prime(a.ail, 'oiled', 9);
      const all = run(r, 1.2, (q, t) => ({ primary: t < 0.05, aim: { x: q.x + 0.3, y: 0, z: q.z } }));
      expect(primed(a.ail)).toBe(false);
      expect(has(all, 'burst').length).toBeGreaterThan(0);
      return { r: has(all, 'plunge')[0]!.r, far: Math.abs(b.x - h.x) };
    });
    expect(thick!.r).toBeGreaterThan(thin!.r);
    expect(thick!.far).toBeGreaterThan(thin!.far);
  });
  it('ends somebody broken, and two of them together take more', () => {
    const lost = [1, 2].map((n) => {
      const r = make('warrior', hall(), { heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }, { id: 1, cls: 'reaper', name: 'B', local: true }] });
      const [a, b] = r.heroes as [Hero, Hero];
      Object.assign(b, { x: a.x + 4.6, z: a.z });
      const m = Object.assign(calm(r, 'morok', a.x + 2.4, 20, 1000), { broken: 3, jar: 1 });
      const all = together(r, 1.4, (h, t) => ({ use: h.id === 0 ? t === 0 : n === 2 && t > 0.2 && t < 0.22 }));
      expect(has(all, 'finish').map((q) => q.duo)).toEqual([false, true].slice(0, n));
      return 1000 - m.hp;
    });
    expect(lost[1]!).toBeGreaterThan(lost[0]! * 2);
  });
});

describe('4. what is worn is real', () => {
  it('has ten kinds of places, two of them for rings, and puts the off hand away for a weapon of both hands', () => {
    expect(new Set(SLOTS.map((s) => s.replace(/\d$/, ''))).size).toBe(10);
    const worn: Worn = { main: thing('warrior-blade'), off: thing('tower') };
    expect(lookOf(worn, 'warrior').tuck).toBe(true);
    expect(lookOf({ ...worn, main: thing('warrior-plain') }, 'warrior').tuck).toBeUndefined();
  });
  it('shows an ember on the piece it sits in, and strikes with it', () => {
    const chest = thing('plate');
    let s = wear(put([chest, thing('warrior-plain')]), 'warrior', chest.id);
    s = wear(s, 'warrior', s.bag[0]!.id);
    const grows = () => outfit('warrior', lookOf(wornBy(s, 'warrior'), 'warrior')).parts.filter((p) => p.grows).length;
    expect(grows()).toBe(0);
    s = socket(putEmber(s, 'glacial'), chest.id, 0, 'glacial');
    expect(grows()).toBeGreaterThan(1);
    s = socket(putEmber(s, 'pyre'), wornBy(s, 'warrior').main!.id, 0, 'pyre');
    expect(clothes(make('warrior'), wornBy(s, 'warrior')).boon.burn).toBeGreaterThan(0);
  });
  it('turns into ash, is kept in the file, and is seen by friends in a few letters', () => {
    const [worn, old] = [thing('plate'), thing('robe')];
    let s = wear(put([worn, old]), 'warlock', worn.id);
    const gone = salvage(s, [worn.id, old.id]);
    expect([gone.gone, gone.ash]).toEqual([1, ashOf(old)]);
    s = gone.stash;
    const book = { ...forge({}), gear: s };
    expect(wornBy(unpackLedger(packLedger(book))!.gear, 'warlock').chest).toEqual(worn);
    const look = lookOf(wornBy(s, 'warlock'), 'warlock');
    const line = packLook(look);
    expect(line.length).toBeLessThanOrEqual(80);
    expect(readLook(line, 'warlock')).toMatchObject({ look: { chest: 'plate' }, weight: weightOf(wornBy(s, 'warlock'), 'warlock') });
  });
  it('keeps the wishes for the picture and for the keys, and no key does two things', () => {
    setGraphics({ far: 'horizon', plants: 0.4 });
    setHandling({ fov: 90, binds: bind(BINDS, 'use', 0, 'KeyQ') });
    expect(cleanGraphics(JSON.parse(localStorage.getItem(KEPT.graphics)!))).toMatchObject({ far: 'horizon', plants: 0.4 });
    expect(JSON.parse(localStorage.getItem(KEPT.handling)!).fov).toBe(90);
    expect(graded('ultra', graphics.value).lods).not.toEqual(graded('ultra', { ...graphics.value, far: 'near' }).lods);
    expect(holders(BINDS, 'use', 'KeyQ')).toEqual(['special']);
    expect(clashes(BINDS)).toEqual([]);
    expect(clashes(handling.value.binds)).toEqual([]);
    [graphics.value, handling.value] = [GRAPHICS, HANDLING];
  });
});

describe('5. the world goes on around them', () => {
  const field = (): Place => Object.assign(hall(16, 16, 90), { biome: 'pinewood' as const });
  it('makes them wet in a storm, and lightning likes that', () => {
    expect(weatherAt('pinewood', 9, 500, 'storm')).toBe('storm');
    const lost = [0, 3].map((wet) => {
      const r = make('warrior', field());
      const f = calm(r, 'bones', 30, 20);
      f.ail.wet = wet;
      r.harm(f, 100, null, { el: 'storm', how: 'burn' });
      return 1e6 - f.hp;
    });
    expect(lost[1]! / lost[0]!).toBeCloseTo(WET.storm, 5);
  });
  it('sounds like the place one stands in, and dull to whoever is nearly gone', () => {
    expect(new Set(spacesOf(land('nave')).map((s) => s.id))).toContain('cathedral');
    expect(spacesOf(land('coast'))[0]!.id).toBe('open');
    const ears = (hp: number) => dullOf(faintOf({ hp, max: 100, down: 0 }, false), false);
    expect(ears(21)).toBeGreaterThanOrEqual(OPEN_EARS);
    expect(ears(5)).toBeLessThan(ears(19));
    expect(ears(19)).toBeLessThan(OPEN_EARS);
  });
  it('has a sanctuary that remembers, with a corner to learn climbing', () => {
    const grown = growthOf({ ...forge({}), masters: { [MASTERS[0]!]: 1 }, tier: 5, loop: 2 });
    expect(grown).toMatchObject({ masters: 1, fire: 2 });
    const [bare, rich] = [grow(haven(), BARE), grow(haven(), grown)];
    expect(rich.pieces!.length).toBeGreaterThan(bare.pieces!.length);
    // Two levels to pull up to, three for kicks and the chain.
    const p = haven();
    expect(new Set(p.level)).toEqual(new Set([0, 1, 2, 3]));
    expect(p.lifts[0]!.to.y).toBeCloseTo(3 * RISE, 5);
    expect(openAt(p, p.lifts[0]!.to.x, p.lifts[0]!.to.y + 1, p.lifts[0]!.to.z, 0.5)).toBe(true);
  });
  it('lets something happen on the endless road, and never the same twice', () => {
    let last = null as Parameters<typeof eventIn>[2];
    const seen = new Set<string>();
    for (let step = 1, since = 9; step < 30; step++) {
      const e = eventIn(5, step, last, since++);
      if (!e) continue;
      expect(e.what).not.toBe(last);
      [last, since] = [e.what, 0];
      seen.add(e.what);
    }
    expect([...seen].sort()).toEqual(['beacon', 'runner']);
  });
  it('throws a friend up off a shield, and pulls the rest up by a chain', () => {
    const p = hall(12, 12, 24);
    const pair = (one: ClassId) => make(one, p, { heroes: [{ id: 0, cls: one, name: 'A', local: true }, { id: 1, cls: 'warrior', name: 'B', local: true }] });
    const r = pair('warlock');
    const [a, b] = r.heroes as [Hero, Hero];
    Object.assign(a, { x: b.x - 3, z: b.z });
    let top = 0;
    const all = together(r, 2.4, (h, t) => (h.id ? { aim: { x: a.x, y: 1, z: a.z } } : ((top = Math.max(top, h.y)), { x: t > 0.5 && h.x < b.x ? 1 : 0, jump: t > 0.52 && t < 0.54 })));
    expect(has(all, 'launch')[0]).toMatchObject({ by: 0, how: 'shield' });
    expect(top).toBeGreaterThan(3 * RISE);
  });
  it('turns a card every 90 seconds, but only for sparks brought from the table', () => {
    expect([EVERY, OPEN]).toEqual([90, 30]);
    // One match at the table is enough for a run.
    const table = { game: 'adun', players: 4, humans: 1, hosting: true };
    expect(earn(freshProgress(), { match: { won: false, rules: [] } }, table).next.sparks).toBeGreaterThanOrEqual(STAKE);
    const flips = (deck: boolean) => {
      const r = make('warrior', hall(), { run: { ...freshRun('expedition', plainStone(1), [], 5), fate: freshFate(null, deck), time: 80 }, sparks: deck });
      return has(run(r, 20, (h) => ({ aim: { x: h.x, y: 1, z: h.z + 4 } })), 'flip').length;
    };
    expect([flips(false), flips(true)]).toEqual([0, 1]);
  });
});

/** A bag with these things in it. */
function put(all: readonly Gear[]): ReturnType<typeof empty> {
  return all.reduce(into, empty());
}
