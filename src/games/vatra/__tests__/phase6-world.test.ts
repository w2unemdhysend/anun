import { describe, expect, it } from 'vitest';
import { Mirror, adopt, wholeOf } from '../link/mirror';
import { readNews } from '../link/talk';
import { cardAt, EVERY, OPEN, turned } from '../modes/deck';
import { BEACON, eventIn } from '../modes/driftEvents';
import { LIGHT, SURGE } from '../modes/fate';
import { freshFate, readFate } from '../modes/fateRun';
import { cellOf, HERO, highSpot, over, spread, tops, under } from '../modes/heights';
import { farther, groundOf, stoneAt } from '../modes/onward';
import { freshRun, readRun, type Run } from '../modes/run';
import { plainStone, stone } from '../maps/waystones';
import { Realm, type Setup } from '../realm/realm';
import type { Hero, Input, News } from '../realm/types';
import { BIOMES, RISE, VOID, type BiomeId, type Place } from '../world/plan';
import { worldEn, worldText, worldUk } from '../words/world';
import { TURN, underSky, WEATHERS, weatherAt } from '../world/weather';
import { calm, DT, has, make, run } from './act';
import { hall } from './hall';

/** A field under the open sky. */
const field = (biome: BiomeId = 'pinewood', w = 16, d = 16): Place => Object.assign(hall(w, d, 90), { biome });
const trip = (more: Partial<Run> = {}, seed = 5): Run => ({ ...freshRun('expedition', plainStone(1), [], seed), ...more });
const idle = (h: Hero): Partial<Input> => ({ aim: { x: h.x, y: h.y + 1, z: h.z + 4 } });

describe('weather', () => {
  it('is the same for everybody who has the seed, and turns now and then', () => {
    for (const land of BIOMES) for (const seed of [1, 77, 4242]) for (const t of [0, 100, 900]) expect(weatherAt(land, seed, t)).toBe(weatherAt(land, seed, t));
    const seen = new Set<string>();
    let turns = 0;
    let was = weatherAt('dunes', 3, 0);
    for (let t = 0; t < TURN * 40; t += 10) {
      const now = weatherAt('dunes', 3, t);
      if (now !== was) turns++;
      seen.add((was = now));
    }
    expect(seen).toContain('ash');
    expect(seen).toContain('clear');
    expect(turns).toBeGreaterThan(8);
    expect(turns).toBeLessThan(40);
  });
  it('fits the land: no ash in a wood of green, no storm over a foundry, and a crypt has one only under holes', () => {
    const share = (land: BiomeId, what: string, holes = true): number => {
      let n = 0;
      for (let s = 0; s < 400; s++) if (weatherAt(land, s * 7919, 300, null, holes) === what) n++;
      return n / 400;
    };
    for (const land of ['foundry', 'dunes', 'ashwood'] as const) expect(share(land, 'ash'), land).toBeGreaterThan(0.35);
    for (const land of ['jungle', 'canals', 'coast', 'glacier', 'crypts'] as const) expect(share(land, 'ash'), land).toBe(0);
    for (const land of ['jungle', 'canals', 'coast'] as const) expect(share(land, 'storm'), land).toBeGreaterThan(0.35);
    expect(share('foundry', 'storm')).toBe(0);
    expect(share('crypts', 'storm')).toBeGreaterThan(0.1);
    expect(share('crypts', 'storm', false)).toBe(0);
    // It is fair weather more often than not over most lands.
    for (const land of BIOMES) expect(share(land, 'clear'), land).toBeGreaterThan(0.35);
  });
  it('does what was asked for at the altar', () => {
    for (const w of WEATHERS) for (const land of BIOMES) expect(weatherAt(land, 9, 500, w)).toBe(w);
  });
  it('knows what lies under the sky', () => {
    expect(underSky(field(), 20, 20)).toBe(true);
    const crypt = hall();
    expect(underSky(crypt, 20, 20)).toBe(false);
    crypt.breaches.push({ x: 20, y: 14, z: 20, r: 2.4 });
    expect(underSky(crypt, 21, 20)).toBe(true);
    expect(underSky(crypt, 24, 20)).toBe(false);
    expect(underSky(field(), -4, 20)).toBe(false);
  });

  const storm = (place: Place, more: Partial<Setup> = {}): Realm => make('warrior', place, { run: trip({ fate: freshFate('storm') }), weather: 'storm', ...more });
  it('wets whoever stands in the rain, and nobody under a vault', () => {
    const [out, under] = [storm(field()), storm(hall())];
    const [a, b] = [calm(out, 'bones', 30, 20), calm(under, 'bones', 30, 20)];
    for (const f of [a, b]) f.act = 'rest';
    run(out, 1);
    run(under, 1);
    expect(a.ail.wet).toBeGreaterThan(0);
    expect(b.ail.wet).toBe(0);
  });
  it('makes lightning and frost stronger on wet ones, and fire weaker in the rain, which still burns a little', () => {
    const r = storm(field());
    const dry = make('warrior', field());
    const lost = (q: Realm, o: Parameters<Realm['harm']>[3], wet = 0): number => {
      const f = calm(q, 'bones', 30, 20);
      f.ail.wet = wet;
      q.harm(f, 100, null, { ...o, how: 'burn' });
      return 1e6 - f.hp;
    };
    expect(lost(dry, { el: 'storm' }, 3) / lost(dry, { el: 'storm' })).toBeCloseTo(1.3, 5);
    expect(lost(dry, { chill: 2 }, 3) / lost(dry, { chill: 2 })).toBeCloseTo(1.15, 5);
    expect(lost(r, { burn: 6 }) / lost(dry, { burn: 6 })).toBeCloseTo(0.8, 5);
    // Fire takes in the rain, but goes out sooner. In a puddle it does not take at all.
    const wet = calm(r, 'bones', 30, 24);
    wet.ail.wet = 1;
    r.harm(wet, 1, null, { burn: 6 });
    expect(wet.burning).toBeCloseTo(2, 5);
    const puddle = calm(dry, 'bones', 30, 24);
    puddle.ail.wet = 1;
    dry.harm(puddle, 1, null, { burn: 6 });
    expect(puddle.burning).toBe(0);
  });
  it('sends lightning that is announced and hits foes and heroes alike', () => {
    const r = storm(field());
    const h = r.heroes[0]!;
    const f = calm(r, 'bones', h.x + 1.2, h.z);
    r.fate.strike({ x: h.x + 0.6, y: 0, z: h.z }, 'storm', 1.5, 2.6, 20, 62);
    let news = run(r, 1.4);
    expect(h.hp).toBe(h.max);
    expect(f.hp).toBe(1e6);
    expect(has(news, 'omen').length).toBeGreaterThan(0);
    news = run(r, 0.3);
    expect(has(news, 'boom').some((n) => n.how === 'storm' && n.by === -1)).toBe(true);
    expect(h.hp).toBeLessThan(h.max);
    expect(f.hp).toBeLessThan(1e6 - 60);
  });
  it('strikes every few seconds in a storm and never without a storm', () => {
    const count = (r: Realm): number => has(run(r, 60, idle), 'omen').filter((n) => n.o.hue === 'storm').length;
    const n = count(storm(field()));
    expect(n).toBeGreaterThan(5);
    expect(n).toBeLessThan(13);
    expect(count(storm(hall()))).toBe(0);
    expect(count(make('warrior', field(), { run: trip({ fate: freshFate('clear') }) }))).toBe(0);
  });
  it('lets rare things be found more often in the ash, helps shadow and void there, and hides one a little', () => {
    const ash = make('warlock', field('dunes'), { run: trip({ fate: freshFate('ash') }), weather: 'ash' });
    const clear = make('warlock', field('dunes'));
    expect(ash.fate.rare).toBeCloseTo(1.2, 5);
    expect(clear.fate.rare).toBe(1);
    const lost = (r: Realm): number => {
      const f = calm(r, 'bones', 30, 20);
      r.harm(f, 100, r.heroes[0]!, { how: 'burn' });
      return 1e6 - f.hp;
    };
    expect(lost(ash) / lost(clear)).toBeCloseTo(1.12, 5);
    expect(ash.fate.sight).toBeLessThan(1);
  });
  it('turns over a long run and says so, once each time', () => {
    const r = make('warrior', field('dunes'), { run: trip({ time: 0 }, 3), weather: weatherAt('dunes', 3, 0) });
    let at: string = r.weather;
    const said: string[] = [];
    for (let t = 0; t < 40; t++) {
      r.time = t * 40;
      for (const n of run(r, 0.6)) if (n.e === 'weather') said.push(n.id);
      expect(r.weather).toBe(weatherAt('dunes', 3, r.time - 0.3));
      if (r.weather !== at) expect(said.at(-1)).toBe((at = r.weather));
    }
    expect(said.length).toBeGreaterThan(3);
  });
});

describe('deck of chaos', () => {
  it('turns a card every 90 seconds, open for 30, each of the four in every round and never one twice', () => {
    for (const seed of [1, 9, 555]) {
      let was = '';
      for (let round = 0; round < 6; round++) {
        const four = [1, 2, 3, 4].map((k) => cardAt(seed, round * 4 + k));
        expect(new Set(four).size).toBe(4);
        for (const c of four) expect(c).not.toBe(was), (was = c);
      }
    }
    expect(turned(1, 0)).toMatchObject({ n: 0, card: null, next: EVERY });
    expect(turned(1, 89.9).card).toBeNull();
    expect(turned(1, EVERY)).toMatchObject({ n: 1, card: cardAt(1, 1), open: OPEN, next: EVERY });
    expect(turned(1, EVERY + 29.9).card).toBe(cardAt(1, 1));
    expect(turned(1, EVERY + 30.1)).toMatchObject({ n: 1, card: null, open: 0 });
    expect(turned(1, EVERY * 2 + 1).card).toBe(cardAt(1, 2));
  });
  it('says nothing without sparks', () => {
    const r = make('warrior', hall(), { run: trip({ time: 80 }) });
    expect(has(run(r, 20, idle), 'flip')).toEqual([]);
    expect(r.fate.now.next).toBe(-1);
  });

  /** A run just before the first card that is this one. */
  const before = (card: string, place = hall(14, 14)): Realm => {
    let seed = 1;
    while (cardAt(seed, 1) !== card) seed++;
    return make('warrior', place, { run: trip({ time: EVERY - 1, fate: { ...freshFate('clear', true) } }, seed), sparks: true });
  };
  it('plus: two more of the strong come up, one after the other, and rare things lie there more often', () => {
    const r = before('plus');
    const news = run(r, 1.2, idle);
    expect(has(news, 'flip')).toEqual([{ e: 'flip', card: 'plus', long: expect.any(Number) }]);
    const strong = (): number => r.foes.filter((f) => f.elite && f.affix).length;
    expect(strong()).toBe(1);
    for (let t = 0; t < 15; t++) (r.heroes[0]!.hp = r.heroes[0]!.max), run(r, 1, idle);
    expect(strong()).toBe(SURGE);
    expect(r.fate.rare).toBeGreaterThan(1.4);
    r.foes.length = 0;
    r.time = 32;
    run(r, 0.1, idle);
    expect(r.fate.now.card).toBeNull();
    expect(r.fate.rare).toBe(1);
  });
  it('reverse: everybody is light as a feather, and heavy again after it', () => {
    const jump = (r: Realm): number => {
      const h = r.heroes[0]!;
      let top = 0;
      run(r, 1.6, (_, t) => (top = Math.max(top, h.y), { jump: t < 0.02 }));
      return top;
    };
    const r = before('reverse');
    const low = jump(make('warrior', hall()));
    run(r, 1.2, idle);
    expect(r.g).toBeCloseTo(22 * LIGHT, 5);
    expect(jump(r)).toBeGreaterThan(low * 1.8);
    r.time = 33;
    run(r, 1, idle);
    expect(r.g).toBe(22);
  });
  it('skip: everything is ready again at once, and comes back faster for as long as it lies there', () => {
    const r = before('skip');
    const h = r.heroes[0]!;
    Object.assign(h.cool, { heavy: 5, special: 9 });
    h.m.charges = 0;
    h.gauge = 0;
    run(r, 1.1, idle);
    expect(h.cool).toEqual({ heavy: 0, special: 0 });
    expect(h.m.charges).toBeGreaterThanOrEqual(3);
    expect(h.gauge).toBe(1);
    h.cool.special = 5;
    run(r, 1, idle);
    expect(h.cool.special).toBeLessThan(3.2);
  });
  it('wild: the elements come down all around, each with its mark before', () => {
    const r = before('wild');
    const news = run(r, 28, idle);
    const marks = has(news, 'omen').map((n) => n.o);
    expect(marks.length).toBeGreaterThan(15);
    expect(new Set(marks.map((o) => o.hue)).size).toBe(4);
    for (const o of marks) expect(o.long).toBeGreaterThan(1.2);
  });
  it('does not turn the same card twice when the party goes on through a tunnel', () => {
    let r = before('plus');
    expect(has(run(r, 5, idle), 'flip').length).toBe(1);
    const on = farther(r.carry());
    expect(on.fate).toMatchObject({ flips: 1, deck: true });
    r = make('warrior', hall(14, 14), { run: on, sparks: true });
    const news = run(r, 3, idle);
    expect(has(news, 'flip')).toEqual([]);
    expect(r.fate.now.card).toBe('plus');
    expect(r.foes.length).toBe(0);
  });
});

/* ------------------------------------------------------------ on the road */

/** A field with a block two levels high in it, a tower of four, and a ditch. */
function yard(): Place {
  const p = field('citadel', 24, 24);
  const set = (i: number, k: number, level: number): void => {
    p.level[k * p.w + i] = level;
  };
  for (const [i, k] of [[14, 12], [15, 12], [14, 13], [15, 13]] as const) set(i, k, 2);
  for (const [i, k] of [[20, 5], [21, 5]] as const) set(i, k, 5);
  for (let k = 1; k <= 10; k++) p.kind[k * p.w + 9] = 3;
  p.start = { x: 26, y: 0, z: 50 };
  return p;
}
describe('who gets where', () => {
  it('finds the block one can climb and not the tower nobody gets onto', () => {
    const p = yard();
    const top = tops(p);
    const at = highSpot(p, p.start, 32)!;
    expect(at.over).toBeCloseTo(2 * RISE, 1);
    const way = spread(p, top, [cellOf(p, p.start.x, p.start.z)], HERO, 200);
    expect(way[5 * p.w + 20]).toBe(Infinity);
    expect(way[12 * p.w + 14]).toBeLessThan(100);
    expect(over(p, top, 5 * p.w + 20)).toBeCloseTo(5 * RISE, 1);
  });
  it('starts from the next free cell when somebody leans on what fills the middle of theirs', () => {
    const p = field('citadel', 24, 24);
    p.posts.push({ x: 42, z: 42, r: 0.9, y: 4 });
    const top = tops(p);
    expect(top[cellOf(p, 42, 42)]).toBeNaN();
    expect(Number.isFinite(top[under(p, top, { x: 40.6, y: 0, z: 42 })]!)).toBe(true);
    expect(highSpot(p, { x: 40.6, y: 0, z: 42 }, 20)).not.toBeNull();
  });
  it.each(['crypts', 'citadel', 'coast', 'jungle', 'foundry'] as const)('finds a place for the beacon in %s, a level up at least two times of three', (land) => {
    const high = [31, 77, 5].map((seed) => {
      const r = freshRun('drift', { ...stone(4, 3), biome: land }, [], seed);
      const place = groundOf(r, { biome: stoneAt(r).biome, tier: 3, seed, ends: undefined } as never);
      return highSpot(place, place.start, BEACON.far)?.over ?? -1;
    });
    for (const n of high) expect(n).toBeGreaterThanOrEqual(0);
    expect(high.filter((n) => n > RISE * 0.8).length).toBeGreaterThanOrEqual(2);
  });
});

describe('events of the road', () => {
  it('come now and then, never the same one twice, and not later than in every third land', () => {
    for (const seed of [2, 40, 911]) {
      let last: 'runner' | 'beacon' | null = null;
      let since = 0;
      let n = 0;
      for (let step = 0; step < 60; step++) {
        const e = eventIn(seed, step, last, since);
        if (!e) {
          expect(++since).toBeLessThanOrEqual(2);
          continue;
        }
        expect(e.what).not.toBe(last);
        expect(e.at).toBeGreaterThan(5);
        [last, since] = [e.what, 0];
        n++;
      }
      expect(n).toBeGreaterThan(25);
      expect(n).toBeLessThan(55);
    }
  });

  const road = (what: 'runner' | 'beacon', place = yard()): Realm => {
    const r = make('ranger', place, { run: trip({ module: 'drift', fate: freshFate('clear') }) });
    r.fate.force(what);
    run(r, 0.1, idle);
    return r;
  };
  it('the runner waits to be seen, flees, and is gone when nobody catches it', () => {
    const r = road('runner');
    const e = r.fate.now.event!;
    const f = r.foes.find((q) => q.id === e.id)!;
    expect(e.what).toBe('runner');
    const h = r.heroes[0]!;
    expect(Math.hypot(f.x - h.x, f.z - h.z)).toBeGreaterThan(9);
    const from = { x: f.x, z: f.z };
    run(r, 2, idle);
    expect(Math.hypot(f.x - from.x, f.z - from.z)).toBeLessThan(0.5);
    // Somebody comes near.
    const near = (q: Hero): Partial<Input> => {
      const d = Math.hypot(f.x - q.x, f.z - q.z) || 1;
      return { x: (f.x - q.x) / d, z: (f.z - q.z) / d };
    };
    let news = run(r, 20, near);
    expect(Math.hypot(f.x - from.x, f.z - from.z)).toBeGreaterThan(12);
    for (const q of [f]) expect(r.place.kind[cellOf(r.place, q.x, q.z)]).not.toBe(VOID);
    news = [...news, ...run(r, 50, near)];
    expect(has(news, 'event').at(-1)).toMatchObject({ what: 'runner', s: 'lost' });
    expect(r.foes.includes(f)).toBe(false);
    expect(has(news, 'drop').some((n) => n.d.kind === 'chest')).toBe(false);
  });
  it('the runner loses speed and gold with every blow, no single blow ends it, and it pays when it is caught', () => {
    const r = road('runner');
    const f = r.foes.find((q) => q.id === r.fate.now.event!.id)!;
    const h = r.heroes[0]!;
    const all: News[] = [];
    let blows = 0;
    const fast: number[] = [];
    while (f.hp > 0 && blows < 40) {
      const at = { x: f.x, z: f.z };
      r.harm(f, 5000, h, { how: 'hit' });
      blows++;
      all.push(...r.take(), ...run(r, 0.5, idle));
      fast.push(Math.hypot(f.x - at.x, f.z - at.z));
    }
    expect(blows).toBeGreaterThanOrEqual(7);
    expect(blows).toBeLessThan(12);
    expect(has(all, 'drop').filter((n) => n.d.kind === 'soul').length).toBeGreaterThan(4);
    expect(has(all, 'event').at(-1)).toMatchObject({ what: 'runner', s: 'won' });
    expect(has(all, 'drop').some((n) => n.d.kind === 'chest' && n.d.n === 3) || has(all, 'loot').length > 0).toBe(true);
    expect(r.fate.now.event).toBeNull();
    expect(r.carry().fate).toMatchObject({ last: 'runner', since: 0 });
  });
  it('a hero who runs and strikes catches it, one who walks behind does not', () => {
    const chase = (sprint: boolean, strikes: boolean): string => {
      const r = road('runner', field('citadel', 24, 24));
      const f = r.foes.find((q) => q.id === r.fate.now.event!.id)!;
      f.hp = f.max;
      const news = run(r, 60, (h) => {
        const d = Math.hypot(f.x - h.x, f.z - h.z) || 1;
        return f.hp > 0 ? { x: (f.x - h.x) / d, z: (f.z - h.z) / d, sprint: sprint && d > 14, aim: { x: f.x + f.vx * d * 0.025, y: f.y + 1, z: f.z + f.vz * d * 0.025 }, primary: strikes && d < 22, heavy: strikes && d < 9 } : {};
      });
      return has(news, 'event').at(-1)?.s ?? 'on';
    };
    expect(chase(true, true)).toBe('won');
    expect(chase(false, false)).toBe('lost');
  });

  it('the beacon is climbed to and held: a storm breaks loose, foes come, and then it pays everybody', () => {
    const r = road('beacon');
    const e = { ...r.fate.now.event! };
    expect(e.what).toBe('beacon');
    expect(e.y).toBeGreaterThan(3);
    const h = r.heroes[0]!;
    h.hp = h.max * 0.3;
    Object.assign(h, { x: e.x, y: e.y, z: e.z, ox: e.x, oy: e.y, oz: e.z });
    const news: News[] = [];
    let wild = false;
    let most = 0;
    for (let t = 0; t < 16 && r.fate.now.event; t += 0.25) {
      h.hp = Math.max(h.hp, h.max * 0.3);
      Object.assign(h, { x: e.x, y: e.y, z: e.z, vx: 0, vz: 0 });
      news.push(...run(r, 0.25, idle));
      wild ||= r.weather === 'storm';
      most = Math.max(most, r.foes.length);
    }
    expect(wild).toBe(true);
    expect(has(news, 'event').at(-1)).toMatchObject({ what: 'beacon', s: 'won' });
    expect(most).toBeGreaterThan(4);
    expect(h.hp).toBeGreaterThan(h.max * 0.7);
    run(r, 1, idle);
    expect(r.weather).toBe('clear');
  });
  it('the beacon waits for something to climb, and takes even ground only when there is none for long', () => {
    const r = road('beacon', field('citadel', 24, 24));
    expect(r.fate.now.event).toBeNull();
    let t = 0;
    for (; t < 60 && !r.fate.now.event; t++) run(r, 1, idle);
    expect(r.fate.now.event?.what).toBe('beacon');
    expect(t).toBeGreaterThan(15);
    expect(t).toBeLessThan(40);
  });
  it('the beacon goes out when nobody comes, and fades when they leave it', () => {
    const r = road('beacon');
    const h = r.heroes[0]!;
    const e = r.fate.now.event!;
    Object.assign(h, { x: e.x, y: e.y, z: e.z });
    run(r, 3, idle);
    const was = r.fate.now.event!.share;
    expect(was).toBeGreaterThan(0.15);
    Object.assign(h, { ...r.place.start });
    run(r, 2, idle);
    expect(r.fate.now.event!.share).toBeLessThan(was);
    r.foes.length = 0;
    const news: News[] = [];
    for (let t = 0; t < 90 && r.fate.now.event; t++) {
      h.hp = h.max;
      news.push(...run(r, 1, idle));
    }
    expect(has(news, 'event').at(-1)).toMatchObject({ what: 'beacon', s: 'lost' });
  });
  it('happens on the endless road only, and not where a master waits', () => {
    for (const module of ['expedition', 'arena', 'gauntlet'] as const) {
      const r = make('ranger', yard(), { run: trip({ module }) });
      expect(has(run(r, 30, idle), 'event')).toEqual([]);
    }
  });
});

describe('over the line', () => {
  it('goes through the checks of the line, all of it', () => {
    const r = make('warrior', yard(), { run: trip({ module: 'drift', time: EVERY - 1, fate: freshFate('storm', true) }), sparks: true, weather: 'storm' });
    r.fate.force('runner');
    const news = run(r, 3, idle);
    const mine = news.filter((n) => ['fate', 'flip', 'event', 'weather', 'omen'].includes(n.e));
    expect(mine.length).toBeGreaterThan(3);
    for (const n of mine) expect(readNews(JSON.parse(JSON.stringify(n))), n.e).toEqual(n);
    expect(readNews({ e: 'fate', now: { ...r.fate.told(), weather: 'hail' } })).toBeNull();
    expect(readNews({ e: 'fate', now: { ...r.fate.told(), event: { what: 'party' } } })).toBeNull();
  });
  it('keeps what a run brings along, and makes old and broken ones whole', () => {
    const run = trip({ fate: { sky: 'ash', deck: true, last: 'beacon', since: 3, flips: 4 } });
    expect(readRun(JSON.parse(JSON.stringify(run)))!.fate).toEqual(run.fate);
    expect(readRun({ ...JSON.parse(JSON.stringify(run)), fate: undefined })!.fate).toEqual(freshFate());
    expect(readFate({ sky: 'hail', deck: 1, last: 'x', since: -4, flips: NaN })).toEqual(freshFate());
  });
  it('a guest has the same weather, card and event, also when it comes late, and the ghost goes for it too', () => {
    const more = { run: trip({ module: 'drift', time: EVERY - 1, fate: freshFate(null, true) }, 6), sparks: true };
    const place = yard();
    const host = make('warrior', place, more);
    const guest = make('warrior', yard(), { ...more, auth: false });
    const mirror = new Mirror(guest, 1);
    const pass = (seconds: number): void => {
      for (let t = 0; t < seconds; t += DT) {
        host.heroes[0]!.hp = host.heroes[0]!.max;
        mirror.news(run(host, DT / 2, idle));
        mirror.step(DT);
        guest.step(DT, {});
        guest.take();
      }
    };
    host.fate.force('runner');
    pass(3);
    const same = (): void => {
      const [a, b] = [host.fate.told(), guest.fate.told()];
      expect({ ...b, open: 0, next: 0, event: b.event?.what ?? null }).toEqual({ ...a, open: 0, next: 0, event: a.event?.what ?? null });
      expect(Math.abs(b.open - a.open)).toBeLessThan(0.2);
      expect(b.event?.id).toBe(a.event?.id);
    };
    same();
    expect(guest.fate.now.card).not.toBeNull();
    expect(guest.g).toBe(host.g);
    const late = make('warrior', yard(), { ...more, auth: false });
    adopt(late, JSON.parse(JSON.stringify(wholeOf(host))));
    expect(late.fate.told()).toEqual(host.fate.told());
    // It is over: nobody says "die", and yet it is gone everywhere.
    const { id } = host.fate.now.event!;
    guest.spawn('stalker', 30, 0, 30, id);
    host.fate.now.event!.left = 0.01;
    Object.assign(host.heroes[0]!, { x: host.foes.find((f) => f.id === id)!.x + 5, z: host.foes.find((f) => f.id === id)!.z });
    pass(2);
    same();
    expect(guest.foes.some((f) => f.id === id)).toBe(false);
  });
});

describe('the words', () => {
  const lines = (v: unknown): string[] => (typeof v === 'string' ? [v] : typeof v === 'function' ? [(v as (n: number) => string)(3)] : Object.values(v as object).flatMap(lines));
  it('say the same things in both languages, with every number filled in', () => {
    const shape = (v: unknown): unknown => (typeof v === 'object' && v ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, shape(q)])) : typeof v);
    expect(shape(worldUk)).toEqual(shape(worldEn));
    for (const [words, others] of [[worldUk, /[A-Za-z]/], [worldEn, /[\u0400-\u04ff]/]] as const)
      for (const line of lines(words)) {
        const full = worldText(line);
        expect(full.trim()).toBe(full);
        expect(full.length).toBeGreaterThan(1);
        expect(full, full).not.toMatch(/[{}]|undefined|NaN|'|\u2014/);
        expect(full.replace(/ADUN(\.io)?/g, ''), full).not.toMatch(others);
      }
    // The numbers are those of the rules.
    expect(worldText(worldEn.weathers.storm[1])).toContain('30%');
    expect(worldText(worldEn.altar.deck[1])).toContain(`every ${EVERY} seconds and counts for ${OPEN} seconds`);
  });
});
