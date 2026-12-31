import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pathsOf } from '../classes/paths';
import { PRESETS } from '../config/sandbox';
import { MOST_FOES } from '../config/caps';
import { FOE_ITEMS } from '../items/items';
import { picks } from '../items/economy';
import { Party, type Desk } from '../link/party';
import { readGuest, readHost, readNews } from '../link/talk';
import { along, between, cellsIn, endOf, LONG, orderOf } from '../maps/passage';
import { stone, terms, plainStone } from '../maps/waystones';
import { FIVE } from '../modes/gauntlet';
import { haulOf } from '../modes/haul';
import { hazardsOf } from '../modes/hazards';
import { intensity } from '../modes/intensity';
import { landOfMaster, ROW } from '../modes/masters';
import { MODULES, type ModuleId, type WayKind } from '../modes/modules';
import { farther, groundOf, onward, stoneAt } from '../modes/onward';
import { freshRun, readRun, setOut, type Run } from '../modes/run';
import { crossOver, seamOf } from '../modes/seam';
import { SEALS, type SealId } from '../modes/seals';
import { CALLED } from '../modes/waves';
import { pass, Web } from '../net/friends';
import { isBoss } from '../realm/kinds';
import { Realm, type Seat } from '../realm/realm';
import { IDLE, type Hero, type News } from '../realm/types';
import { dig } from '../world/dig';
import { floorAt, kindAt, openAt, wallAt } from '../world/ground';
import { BIOMES, CELL, PIT, RISE, type Joint, type Place } from '../world/plan';
import { reach } from '../world/ways';
import { APART, contrast, CONTRAST, GATES, WorldChunkStreamer } from '../world/streamer';

describe('the endless way', () => {
  it('is the same for the same seed, in whatever order one asks', () => {
    const [a, b] = [new WorldChunkStreamer(77), new WorldChunkStreamer(77)];
    b.leg(40);
    for (let n = 0; n < 40; n++) expect(a.leg(n)).toEqual(b.leg(n));
    expect(new WorldChunkStreamer(78).leg(5).seed).not.toBe(a.leg(5).seed);
  });
  it('shows every land before one comes back, and neighbours look nothing alike', () => {
    for (let seed = 0; seed < 120; seed++) {
      const first = seed % 2 ? BIOMES[seed % 14]! : null;
      const way = new WorldChunkStreamer(seed * 7919, first);
      const lands = Array.from({ length: 56 }, (_, n) => way.leg(n).biome);
      if (first) expect(lands[0]).toBe(first);
      for (let m = 0; m < 4; m++) expect(new Set(lands.slice(m * 14, m * 14 + 14)).size).toBe(14);
      for (let n = 1; n < lands.length; n++) {
        expect(contrast(lands[n - 1]!, lands[n]!)).toBeGreaterThanOrEqual(CONTRAST);
        expect(lands.slice(Math.max(0, n - APART), n)).not.toContain(lands[n]);
      }
    }
  });
  it('has a master at the end of every third land, and hands one end to the next beginning', () => {
    const way = new WorldChunkStreamer(5);
    for (let n = 0; n < 30; n++) {
      const [leg, next] = [way.leg(n), way.leg(n + 1)];
      expect(leg.gate).toBe(n % GATES === 2);
      expect(way.toGate(n)).toBe(2 - (n % 3));
      expect(next.in).toEqual(leg.out);
      expect(next.from).toBe(leg.biome);
      if (leg.in) expect((leg.out.dir + 2) % 4).not.toBe(leg.in.dir);
      expect(way.kept(n)).toEqual([n, n + 1]);
    }
  });
});

/** Whatever is counted from far away has other last digits. */
const near = (n: number): string => (n + 0.0021).toFixed(2);
/** What of a list lies in the tunnel, away from both of its ends, counted from its corner. */
const inside = <T extends { x: number; y: number; z: number }>(j: Joint, list: readonly T[], more: (q: T) => string | number = () => ''): string[] =>
  list.filter((q) => along(j, q) > 1.6 && along(j, q) < LONG - 2.4).map((q) => `${near(q.x - j.i * CELL)} ${near(q.y - j.level * RISE)} ${near(q.z - j.k * CELL)} ${more(q)}`).sort();

describe('the tunnel between two lands', () => {
  const way = new WorldChunkStreamer(2024);
  const places = Array.from({ length: 15 }, (_, n) => dig(orderOf(way.leg(n), 3)));
  it('is the same piece in both places, stone by stone', () => {
    for (let n = 0; n < 14; n++) {
      const [a, b] = [places[n]!, places[n + 1]!];
      const [out, into] = [endOf(a, 'out')!, endOf(b, 'in')!];
      expect(into.seed).toBe(out.seed);
      expect(cellsIn(into)).toEqual(cellsIn(out));
      const by = between(out, into);
      let most = 0;
      for (const [i, k] of cellsIn(out))
        for (const u of [0.5, 1.5, 2.5, 3.5])
          for (const v of [0.5, 1.5, 2.5, 3.5]) {
            const [x, z] = [(out.i + i) * CELL + u, (out.k + k) * CELL + v];
            const at = along(out, { x, z });
            if (at < 1.6 || at > LONG - 2.4) continue;
            expect(Math.abs(wallAt(a, x, z) - wallAt(b, x + by.x, z + by.z))).toBeLessThan(0.02);
            if (wallAt(a, x, z) > 0) most = Math.max(most, Math.abs(floorAt(a, x, z) + by.y - floorAt(b, x + by.x, z + by.z)));
          }
      expect(most).toBeLessThan(0.02);
      expect(inside(into, b.lamps, (l) => l.kind)).toEqual(inside(out, a.lamps, (l) => l.kind));
      expect(inside(into, b.decor, (l) => l.kind)).toEqual(inside(out, a.decor, (l) => l.kind));
      expect(inside(into, b.pieces ?? [], (l) => l.kit)).toEqual(inside(out, a.pieces ?? [], (l) => l.kit));
      expect(inside(into, b.bays, (l) => l.kind)).toEqual(inside(out, a.bays, (l) => l.kind));
      expect(inside(into, b.lamps).length).toBeGreaterThan(1);
    }
  });
  it('winds for more than twelve metres, and one gets through it', () => {
    places.forEach((p, n) => {
      const from = reach(p, p.start.x, p.start.z);
      const out = endOf(p, 'out')!;
      expect(cellsIn(out).length * CELL).toBeGreaterThan(12 * 2);
      for (const [i, k] of cellsIn(out)) expect(from.cell(out.i + i, out.k + k), `${n} ${p.biome}`).toBe(true);
      expect(!!p.boss).toBe(n % 3 === 2);
      expect(openAt(p, p.start.x, p.start.y + 1.2, p.start.z, 0.4), `${n} ${p.biome}`).toBe(true);
    });
  });
});

const all = (p: Place, n: string) => {
  const from = reach(p, p.start.x, p.start.z);
  expect(openAt(p, p.start.x, p.start.y + 1.2, p.start.z, 0.4), `start of ${n}`).toBe(true);
  if (p.boss) expect(from.has(p.boss.x, p.boss.z), n).toBe(true);
  for (const q of p.packs) expect(from.has(q.x, q.z), `${n} pack`).toBe(true);
  for (const f of p.fixtures) expect(Number.isFinite(f.y), n).toBe(true);
  return from;
};
describe('grounds made by hand', () => {
  it('stand in every land, can be walked all over and come out of their seed', () => {
    for (const biome of BIOMES)
      for (const module of ['arena', 'gauntlet', 'masters'] as const) {
        const s = { ...stone(31, 4), biome };
        const run = freshRun(module, s);
        const p = groundOf(run, terms(s).order);
        const from = all(p, `${biome} ${module}`);
        const q = groundOf(run, terms(s).order);
        expect(q.start).toEqual(p.start);
        expect(q.kind).toEqual(p.kind);
        expect(q.fixtures).toEqual(p.fixtures);
        expect(p.fixtures.length, `${biome} ${module}`).toBeGreaterThan(1);
        if (module === 'masters') {
          expect(p.boss).not.toBeNull();
          expect(p.gates.length).toBeGreaterThan(0);
          continue;
        }
        const d = p.device!;
        // The heart of it is even and wide enough for everybody.
        let good = 0;
        for (let n = 0; n < 64; n++) {
          const [x, z] = [d.x + Math.cos(n) * (3 + (n % 8)), d.z + Math.sin(n) * (3 + (n % 8))];
          if (kindAt(p, x, z) !== PIT && from.has(x, z) && Math.abs(floorAt(p, x, z) - d.y) < 1.1) good++;
        }
        expect(good, `${biome} ${module}`).toBeGreaterThan(50);
      }
  });
  it('leave the usual dungeon to the other modules', () => {
    expect(MODULES).toHaveLength(6);
    const p = groundOf(freshRun('expedition', plainStone(1)), terms(plainStone(1)).order);
    expect(p.boss).not.toBeNull();
    expect(p.shrine).not.toBeNull();
  });
});

/* ------------------------------------------------------------ how hard it is */

describe('how hard it gets', () => {
  const base = { time: 0, step: 0, loop: 0, players: 1, seals: [] as SealId[] };
  it('begins with nothing on top', () => {
    expect(intensity(base)).toMatchObject({ hp: 1, dmg: 1, speed: 1, many: 1, elites: 0, gain: 1 });
  });
  it('grows with time, with every place, with every loop and with every friend, and never stops', () => {
    for (const k of ['time', 'step', 'loop'] as const) {
      let last = intensity(base);
      for (const n of [1, 2, 5, 9, 20, 40, 100, 400]) {
        const now = intensity({ ...base, [k]: k === 'time' ? n * 60 : n });
        expect(now.hp, `${k} ${n}`).toBeGreaterThan(last.hp);
        expect(now.dmg).toBeGreaterThan(last.dmg);
        expect(Number.isFinite(now.hp)).toBe(true);
        last = now;
      }
      expect(last.speed).toBeLessThanOrEqual(1.25);
      expect(last.elites).toBeLessThanOrEqual(0.5);
    }
    const hp = [1, 2, 3, 4].map((players) => intensity({ ...base, players }).hp);
    expect(hp).toEqual([...hp].sort((a, b) => a - b));
    expect(hp[3]! / 4).toBeLessThan(hp[0]!);
    expect(intensity({ ...base, players: 4 }).many).toBeGreaterThan(intensity(base).many);
  });
  it('keeps a single blow from taking everything, however long it goes on', () => {
    for (const step of [0, 10, 100, 5000]) for (const loop of [0, 5, 200]) expect(intensity({ ...base, step, loop, time: step * 200 }).cap).toBeLessThan(0.81);
  });
  it('gets richer with every seal', () => {
    let last = 1;
    SEALS.forEach((_, n) => {
      const { gain } = intensity({ ...base, seals: SEALS.slice(0, n + 1) });
      expect(gain).toBeGreaterThan(last);
      last = gain;
    });
  });
});

/* ------------------------------------------------------------ somebody for whom nothing is hard */

const DT = 1 / 60;
const seats = (n = 1): Seat[] => Array.from({ length: n }, (_, id) => ({ id, cls: (['warrior', 'ranger', 'weaver', 'cleric'] as const)[id]!, name: `P${id}`, local: id === 0 }));
const begin = (run: Run, friends = 1, more: Partial<ConstructorParameters<typeof Realm>[0]> = {}): Realm => new Realm({ stone: stoneAt(run), run, heroes: seats(friends), seed: 5, mode: 'depths', ...more });
const start = (module: ModuleId, o: { seals?: SealId[]; tier?: number; seed?: number; friends?: number } = {}): Realm =>
  begin(setOut(freshRun(module, stone(o.seed ?? 12, o.tier ?? 2), o.seals ?? []), seats(o.friends ?? 1).map((s) => ({ seat: s.id, levels: {} }))), o.friends);

/** Strikes down whoever is awake, twice a second, and takes whatever is offered. */
function play(r: Realm, seconds: number, o: { until?: () => boolean; at?: () => { x: number; y: number; z: number } | null; kills?: boolean } = {}): News[] {
  const all: News[] = [];
  for (let t = 0, n = 0; t < seconds; t += DT, n++) {
    if (n % 30 === 0) {
      const at = o.at?.();
      for (const h of r.heroes) {
        if (at) r.bring(h, at);
        h.hp = h.max;
        for (const q of [...r.offers]) if (q.seat === h.id) picks(r, h.id, q.id, 0);
      }
      if (o.kills !== false) for (const f of [...r.foes]) if (f.hp > 0 && f.act !== 'sleep' && f.kind !== 'dummy') r.harm(f, 1e9, r.heroes[0]!, { how: 'burn' });
    }
    r.step(DT, Object.fromEntries(r.heroes.map((h) => [h.id, IDLE({ x: h.x + 3, y: h.y + 1, z: h.z })])));
    all.push(...r.take());
    if (o.until?.()) break;
  }
  return all;
}
const kinds = (r: Realm): WayKind[] => r.ways.map((w) => w.kind);
/** Down to the master of a place and through him. */
const fell = (r: Realm): News[] => play(r, 40, { at: () => (r.phase === 'seek' ? r.place.boss : null), until: () => r.phase === 'won' });
const has = <E extends News['e']>(all: readonly News[], e: E): Extract<News, { e: E }>[] => all.filter((n): n is Extract<News, { e: E }> => n.e === e);

describe('an expedition', () => {
  it('ends with a golden portal home and a crimson one farther, side by side', () => {
    const r = start('expedition');
    expect(r.course.now.goal).toBe('seek');
    const news = fell(r);
    expect(r.phase).toBe('won');
    expect(kinds(r)).toEqual(['home', 'loop']);
    expect(r.course.now.goal).toBe('leave');
    expect(has(news, 'ways').at(-1)!.list).toHaveLength(2);
    const [a, b] = r.ways;
    expect(Math.hypot(a!.x - b!.x, a!.z - b!.z)).toBeGreaterThan(2.9);
    for (const w of r.ways) expect(openAt(r.place, w.x, w.y + 1.2, w.z, 0.4)).toBe(true);
    expect(r.toll.masters).toHaveLength(1);
  });
  it('takes the whole build along into the next loop', () => {
    const r = start('expedition', { tier: 3 });
    const h = r.heroes[0]!;
    Object.assign(r.items, { whetstone: 3, spurs: 1 });
    r.learn(400);
    play(r, 1);
    h.path = pathsOf('warrior')[1]!;
    h.flasks = [1, 0];
    r.ash = 55;
    r.stones.push(4);
    fell(r);
    const cards = { ...h.cards };
    expect(Object.keys(cards).length).toBeGreaterThan(0);
    const run = onward(r.carry(), 'loop');
    expect(run.loop).toBe(1);
    const s = stoneAt(run);
    expect(contrast(r.stone!.biome, s.biome)).toBeGreaterThanOrEqual(CONTRAST);
    const next = begin(run);
    const g = next.heroes[0]!;
    expect(next.level).toBe(r.level);
    expect(next.items).toEqual(r.items);
    expect(g.cards).toEqual(cards);
    expect(g.path).toBe(h.path);
    expect(g.flasks[0]).toBeCloseTo(h.flasks[0], 5);
    expect(g.kills).toBe(h.kills);
    expect(next.stones).toContain(4);
    expect(next.ash).toBeGreaterThanOrEqual(55);
    expect(next.heat.hp).toBeGreaterThan(r.heat.hp * 1.4);
    expect(next.run.lands.map((l) => l.id)).toEqual([r.place.biome]);
    expect(next.run.time).toBeCloseTo(r.time, 3);
  });
  it('is a haul in the end: everything when one comes home, half of it when nobody does', () => {
    const r = start('expedition');
    r.ash = 100;
    r.stones.push(1, 5, 2);
    fell(r);
    const run = r.carry();
    const won = haulOf(run, 0, 'warrior', 'won');
    const lost = haulOf(run, 0, 'warrior', 'lost');
    expect(won).toMatchObject({ module: 'expedition', won: true, tier: 2, loop: 0 });
    expect(won.lands[0]).toMatchObject({ id: r.place.biome, done: true });
    expect(won.lands[0]!.masters).toHaveLength(1);
    expect(lost.ash).toBe(Math.floor(run.ash / 2));
    expect(won.stones.length).toBeGreaterThan(lost.stones.length);
    expect(Math.max(...lost.stones)).toBeLessThan(5);
  });
});

describe('an arena', () => {
  it('waits for a hand, charges only while somebody stands in the dome, and opens the portals', () => {
    const r = start('arena');
    const { now } = r.course;
    const d = r.place.device!;
    const beside = { x: d.x + 2.4, y: floorAt(r.place, d.x + 2.4, d.z), z: d.z };
    play(r, 2, { at: () => r.place.start });
    expect(now).toMatchObject({ goal: 'call', charge: 0, r: 0 });
    expect(r.touch(r.heroes[0]!)).toBe(false);
    play(r, 0.6, { at: () => beside });
    expect(r.touch(r.heroes[0]!)).toBe(true);
    expect(now.r).toBe(18);
    const first = play(r, 10, { at: () => beside });
    expect(now.charge).toBeGreaterThan(0.1);
    expect(now.wave).toBeGreaterThan(0);
    expect(has(first, 'die').length).toBeGreaterThan(3);
    const was = now.charge;
    play(r, 6, { at: () => r.place.start });
    expect(now.charge).toBeCloseTo(was, 1);
    const rest = play(r, 110, { at: () => beside, until: () => r.phase === 'won' });
    expect(r.phase).toBe('won');
    expect(has(rest, 'sign').map((n) => n.what)).toEqual(expect.arrayContaining(['half', 'charged', 'ways']));
    expect(r.toll.masters.length).toBeGreaterThan(0);
    expect(kinds(r)).toEqual(['home', 'loop']);
    expect(r.foes.filter((f) => f.act !== 'sleep' && f.hp > 0)).toHaveLength(0);
  });
  it('charges faster with friends beside one', () => {
    const quick = (friends: number) => {
      const r = start('arena', { friends });
      const d = r.place.device!;
      const at = () => ({ x: d.x + 2.4, y: floorAt(r.place, d.x + 2.4, d.z), z: d.z });
      play(r, 0.6, { at });
      r.touch(r.heroes[0]!);
      play(r, 5, { at });
      return r.course.now.charge;
    };
    expect(quick(4)).toBeGreaterThan(quick(1) * 1.6);
  });
});

describe('a gauntlet', () => {
  it('goes from wave to wave, changes the ground after every fifth and lets one go home', () => {
    const r = start('gauntlet');
    const { now } = r.course;
    const d = r.place.device!;
    const at = () => ({ x: d.x + 2.4, y: floorAt(r.place, d.x + 2.4, d.z), z: d.z });
    const signs: string[] = [];
    const go = (until: () => boolean, seconds = 400) => {
      const t0 = r.time;
      while (!until() && r.time - t0 < seconds) {
        if (now.goal === 'pause' || now.goal === 'call') r.touch(r.heroes[0]!);
        signs.push(...has(play(r, 1, { at }), 'sign').map((n) => `${n.what} ${n.n}`));
      }
    };
    go(() => now.wave === 1 && now.goal === 'pause');
    expect(now.goal).toBe('pause');
    expect(r.toll.foes).toBeGreaterThan(6);
    go(() => now.wave === FIVE && now.goal === 'pause');
    expect(kinds(r)).toEqual(['beacon']);
    expect(r.toll.masters).toHaveLength(1);
    expect(now.hazard).toBeNull();
    go(() => now.wave === FIVE + 1 && now.goal === 'pause');
    expect(now.hazard).toBe(hazardsOf(r.place, r.place.seed ^ r.run.seed)[0]);
    expect(kinds(r)).toEqual([]);
    expect(signs).toEqual(expect.arrayContaining(['wave 1', 'cleared 1', 'beacon 5', 'master 5', 'hazard 6']));
    expect(r.phase).toBe('seek');
  });
  it('has less and less light in a wave, and more again when few are left', () => {
    const r = start('gauntlet');
    const { now } = r.course;
    const h = r.heroes[0]!;
    r.bring(h, { x: now.x + 2.4, y: floorAt(r.place, now.x + 2.4, now.z), z: now.z });
    r.touch(h);
    const wait = (seconds: number): void => {
      for (let t = 0; t < seconds; t += DT) {
        for (const f of r.foes) f.act = 'sleep';
        r.step(DT, {});
      }
    };
    wait(12);
    expect(now.foes).toBeGreaterThan(3);
    const small = now.r;
    expect(small).toBeLessThan(22);
    const all = r.foes.filter((f) => f.room === CALLED);
    for (const f of all.slice(2)) r.foes.splice(r.foes.indexOf(f), 1);
    wait(2);
    expect(now.foes).toBe(2);
    expect(now.r).toBeGreaterThan(small + 3);
  });
  it('bites whoever stands in the dark', () => {
    const r = start('gauntlet');
    const d = r.place.device!;
    play(r, 0.6, { at: () => ({ x: d.x + 2.4, y: floorAt(r.place, d.x + 2.4, d.z), z: d.z }) });
    r.touch(r.heroes[0]!);
    play(r, 1);
    const h = r.heroes[0]!;
    r.course.now.r = 3;
    r.bring(h, { x: d.x + 9, y: floorAt(r.place, d.x + 9, d.z), z: d.z });
    h.hp = h.max;
    for (const f of [...r.foes]) f.act = 'sleep';
    for (let t = 0; t < 1.2; t += DT) r.step(DT, {});
    expect(h.hp).toBeLessThan(h.max * 0.97);
  });
  it('lays out every hazard on the ground and takes it away again', () => {
    for (const biome of ['crypts', 'dunes', 'glacier', 'astral'] as const) expect(new Set(hazardsOf(dig({ biome, tier: 1, seed: 3 }), 4)).size).toBe(6);
  });
});

describe('whoever hunts the party', () => {
  /** Lets the dead come while nobody hits them. */
  const stands = (r: Realm, seconds: number): void => {
    for (let t = 0; t < seconds; t += DT) {
      const h = r.heroes[0]!;
      h.hp = h.max;
      r.step(DT, { 0: IDLE({ x: h.x + 3, y: h.y + 1, z: h.z }) });
    }
    r.take();
  };
  it('finds a way around a trunk that stands right between them', () => {
    const r = start('gauntlet', { seed: 7 });
    const d = r.place.device!;
    const h = r.heroes[0]!;
    const far: number[] = [];
    for (let n = 0; n < 8; n++) {
      const a = n * 0.785;
      const q = { x: d.x + Math.cos(a) * 12, z: d.z + Math.sin(a) * 12 };
      const y = floorAt(r.place, q.x, q.z);
      if (Math.abs(y - d.y) > 1 || !openAt(r.place, q.x, y + 1, q.z, 0.5)) continue;
      r.foes.length = 0;
      r.bring(h, { x: d.x + Math.cos(a) * 3.4, y: d.y, z: d.z + Math.sin(a) * 3.4 });
      r.place.posts.push({ x: d.x + Math.cos(a) * 9, z: d.z + Math.sin(a) * 9, r: 0.9, y: y + 20 });
      const f = r.spawn('bones', q.x, y, q.z)!;
      stands(r, 9);
      far.push(Math.hypot(f.x - h.x, f.z - h.z));
    }
    expect(far.length).toBeGreaterThan(3);
    expect(Math.max(...far)).toBeLessThan(3.2);
  });
  it('comes up near them when it has stayed away for long', () => {
    const r = start('gauntlet', { seed: 7 });
    const d = r.place.device!;
    r.bring(r.heroes[0]!, { x: d.x + 2.4, y: floorAt(r.place, d.x + 2.4, d.z), z: d.z });
    r.touch(r.heroes[0]!);
    stands(r, 5);
    expect(r.course.now.goal).toBe('wave');
    const h = r.heroes[0]!;
    // The last one hangs somewhere far outside of the light.
    const f = r.foes.find((q) => q.room === CALLED)!;
    r.foes.splice(0, r.foes.length, f);
    const away = Array.from({ length: 40 }, (_, n) => ({ x: d.x + Math.cos(n) * (22 + n / 8), z: d.z + Math.sin(n) * (22 + n / 8) })).find((q) => Math.abs(floorAt(r.place, q.x, q.z) - d.y) < 3 && openAt(r.place, q.x, floorAt(r.place, q.x, q.z) + 1, q.z, 0.5))!;
    Object.assign(f, { ...away, y: floorAt(r.place, away.x, away.z), speed: 0, act: 'walk' });
    stands(r, 15);
    expect(Math.hypot(f.x - away.x, f.z - away.z)).toBeLessThan(1);
    stands(r, 10);
    expect(Math.hypot(f.x - h.x, f.z - h.z)).toBeLessThan(21);
    expect(openAt(r.place, f.x, f.y + 1, f.z, f.r * 0.9)).toBe(true);
  });
});

describe('a row of masters', () => {
  it('has all of them before one comes twice, each in a land of its own', () => {
    for (const seed of [1, 99, 12345]) {
      for (let row = 0; row < 3; row++) {
        const bosses = Array.from({ length: ROW }, (_, n) => new Realm({ stone: { ...stone(1, 1), biome: landOfMaster(seed, row * ROW + n, 'dunes') }, heroes: seats(), seed: 1, mode: 'depths' }).foes.find((f) => isBoss(f.kind))!.kind);
        expect(new Set(bosses).size).toBe(ROW);
      }
      expect(landOfMaster(seed, 0, 'dunes')).toBe('dunes');
    }
  });
  it('leads from one to the next, home after every third, and two at once in the second row', () => {
    let run = setOut(freshRun('masters', stone(8, 2)), [{ seat: 0, levels: {} }]);
    const seen: string[] = [];
    for (let n = 1; n <= 3; n++) {
      const r = begin(run);
      expect(r.course.now.wave).toBe(n);
      expect(r.place.rooms).toHaveLength(2);
      fell(r);
      expect(r.phase, `${n} ${r.place.biome}`).toBe('won');
      seen.push(r.toll.masters[0]!);
      expect(kinds(r)).toEqual(n === 3 ? ['beacon', 'on'] : ['on']);
      run = onward(r.carry(), 'on');
    }
    expect(new Set(seen).size).toBe(3);
    const late = begin({ ...run, step: ROW });
    expect(late.foes.filter((f) => isBoss(f.kind))).toHaveLength(2);
    fell(late);
    expect(late.phase).toBe('won');
    expect(late.toll.masters).toHaveLength(2);
  });
});

describe('a drift', () => {
  it('goes over into the next land in one moment, with everybody and everything around them', () => {
    const r = start('drift', { friends: 2 });
    const out = endOf(r.place, 'out')!;
    expect(r.course.now).toMatchObject({ goal: 'reach', segment: 0, gate: 2 });
    expect(r.place.boss).toBeNull();
    const { now } = r.course;
    const [c, e] = cellsIn(out).filter(([i, k]) => { const u = along(out, { x: (out.i + i + 0.5) * CELL, z: (out.k + k + 0.5) * CELL }); return u > 5 && u < 8; });
    const spot = ([i, k]: [number, number]) => { const [x, z] = [(out.i + i + 0.5) * CELL, (out.k + k + 0.5) * CELL]; return { x, y: floorAt(r.place, x, z), z }; };
    r.bring(r.heroes[0]!, spot(c!));
    play(r, 1);
    expect(now).toMatchObject({ goal: 'cross', inside: 1, living: 2 });
    const drift = r.course as unknown as { ready: boolean };
    expect(drift.ready).toBe(false);
    r.bring(r.heroes[1]!, spot(e!));
    play(r, 0.2);
    expect(drift.ready).toBe(true);
    Object.assign(r.items, { spurs: 2 });
    const shot = r.shoot({ by: 0, look: 'bolt', x: r.heroes[0]!.x, y: r.heroes[0]!.y + 1.2, z: r.heroes[0]!.z, vx: 3, vy: 0, vz: 0, r: 0.1, life: 2, dmg: 5, push: 0, up: 0, pierce: 0, fall: 0, boom: 0 } as never);
    r.drop('chest', 1, spot(c!));
    const to = begin(farther(r.carry()), 2);
    expect(seamOf(r, to)).not.toBeNull();
    const [a, b] = r.heroes as [Hero, Hero];
    const before = { ab: [b.x - a.x, b.y - a.y, b.z - a.z], as: [shot.x - a.x, shot.y - a.y, shot.z - a.z], up: a.y - floorAt(r.place, a.x, a.z) };
    r.ash = 77;
    const by = crossOver(r, to)!;
    expect(to.heroes).toEqual([a, b]);
    const near = (p: number[], q: number[]) => p.forEach((v, n) => expect(v).toBeCloseTo(q[n]!, 4));
    near([b.x - a.x, b.y - a.y, b.z - a.z], before.ab);
    near([to.shots[0]!.x - a.x, to.shots[0]!.y - a.y, to.shots[0]!.z - a.z], before.as);
    expect(a.y - floorAt(to.place, a.x, a.z)).toBeCloseTo(before.up, 2);
    expect(along(endOf(to.place, 'in')!, a)).toBeGreaterThan(4.5);
    expect(to.drops.filter((d) => d.kind === 'chest')).toHaveLength(1);
    expect(to.ash).toBe(77);
    expect(to.items.spurs).toBe(2);
    expect(to.run).toMatchObject({ step: 1, segments: 1 });
    expect(Math.abs(by.x) + Math.abs(by.z)).toBeGreaterThan(0);
    // And there it goes on as if nothing had been.
    play(to, 2);
    expect(to.heroes.every((h) => !h.down && along(endOf(to.place, 'in')!, h) > 3)).toBe(true);
  });
  it('has a master at every third end, whose gates stay shut until he is down, and a beacon after him', () => {
    let run = setOut(freshRun('drift', stone(3, 2)), [{ seat: 0, levels: {} }]);
    run = farther(farther(run));
    const r = begin(run);
    expect(r.course.now.gate).toBe(0);
    expect(r.place.boss).not.toBeNull();
    expect(r.course.now.goal).toBe('seek');
    const from = reach(r.place, r.place.start.x, r.place.start.z);
    expect(from.has(r.place.boss!.x, r.place.boss!.z)).toBe(true);
    fell(r);
    expect(r.phase).toBe('won');
    expect(kinds(r)).toEqual(['beacon']);
    play(r, 0.5);
    expect(r.course.now.goal).toBe('reach');
    expect(farther(r.carry()).lives).toBe(4);
  });
  it('brings those who are late along', () => {
    const r = start('drift', { friends: 2 });
    const out = endOf(r.place, 'out')!;
    const [i, k] = cellsIn(out).find(([i, k]) => along(out, { x: (out.i + i + 0.5) * CELL, z: (out.k + k + 0.5) * CELL }) > 6)!;
    const [x, z] = [(out.i + i + 0.5) * CELL, (out.k + k + 0.5) * CELL];
    r.bring(r.heroes[0]!, { x, y: floorAt(r.place, x, z), z });
    play(r, 10.5);
    expect((r.course as unknown as { ready: boolean }).ready).toBe(true);
    expect(along(out, r.heroes[1]!)).toBeGreaterThan(4);
  });
});

/* ------------------------------------------------------------ seals */

describe('seals', () => {
  it('chaos: friends hit and push each other, alone nothing happens', () => {
    const swing = (seals: SealId[]) => {
      const r = start('expedition', { seals, friends: 2 });
      const [a, b] = r.heroes as [Hero, Hero];
      const at = r.place.start;
      r.bring(a, at);
      r.bring(b, { ...at, x: at.x + 1.3 });
      b.hp = b.max;
      for (let t = 0; t < 1; t += DT) r.step(DT, { 0: { ...IDLE({ x: b.x, y: b.y + 1, z: b.z }), primary: true } });
      return { hurt: b.max - b.hp, pushed: r.pushes.filter((p) => p.id === 1).length };
    };
    expect(swing([]).hurt).toBe(0);
    const with_ = swing(['chaos']);
    expect(with_.hurt).toBeGreaterThan(0);
    expect(with_.pushed).toBeGreaterThan(0);
  });
  it('glass: five times the harm and a small part of the health', () => {
    const [a, b] = [start('expedition'), start('expedition', { seals: ['glass'] })];
    expect(b.heroes[0]!.max / a.heroes[0]!.max).toBeCloseTo(0.15, 1);
    expect(b.power / a.power).toBeCloseTo(5, 1);
  });
  it('swarms: twice as many with half of the health, and never more awake than the machine can take', () => {
    const [a, b] = [start('expedition', { tier: 4 }), start('expedition', { tier: 4, seals: ['swarms'] })];
    expect(b.foes.length / a.foes.length).toBeGreaterThan(1.6);
    const hp = (r: Realm) => r.foes.find((f) => f.kind === 'husk' || f.kind === 'bones')!.max;
    expect(hp(b) / hp(a)).toBeCloseTo(0.5, 1);
    const r = start('arena', { seals: ['swarms'], tier: 9 });
    expect(r.foes.length).toBeLessThanOrEqual(620);
    play(r, 3, { kills: false, at: () => r.place.device! });
    expect(r.awake()).toBeLessThanOrEqual(MOST_FOES.ultra);
  });
  it('evolution: every three minutes the dead find one more thing, and are stronger for it', () => {
    const run = freshRun('expedition', stone(12, 2), ['evolution']);
    const a = begin(run);
    const b = begin({ ...run, time: 179.5 });
    expect(Object.keys(b.foeItems)).toHaveLength(0);
    const news = play(b, 1.5, { kills: false });
    expect(has(news, 'evolve')).toHaveLength(1);
    expect(FOE_ITEMS).toContain(has(news, 'evolve')[0]!.id);
    const late = begin({ ...run, foeItems: { oakheart: 6, whetstone: 6 } });
    expect(late.foes[0]!.max).toBeGreaterThan(a.foes[0]!.max);
  });
  it('command: whoever opens a chest may choose', () => {
    const r = start('expedition', { seals: ['command'] });
    const chest = r.fixtures.find((f) => f.kind === 'chest')!;
    r.souls = 1e6;
    const at = { x: chest.x + Math.sin(chest.turn) * 1.4, y: chest.y, z: chest.z + Math.cos(chest.turn) * 1.4 };
    r.bring(r.heroes[0]!, at);
    expect(r.touch(r.heroes[0]!)).toBe(true);
    r.step(DT, {});
    expect(r.offers.some((o) => o.seat === 0 && o.of === 'item')).toBe(true);
  });
  it('work with every module and all together, for four', () => {
    for (const module of MODULES) {
      const r = start(module, { seals: [...SEALS], friends: 4, tier: 5 });
      play(r, 3, { kills: false });
      expect(r.phase, module).toBe('seek');
      expect(r.heroes).toHaveLength(4);
      expect(r.foes.length).toBeLessThanOrEqual(622);
    }
  });
});

describe('one to four', () => {
  it('meet more of the dead, and tougher ones, the more they are', () => {
    const [one, four] = [start('expedition', { tier: 4 }), start('expedition', { tier: 4, friends: 4 })];
    expect(four.foes.length).toBeGreaterThan(one.foes.length * 1.3);
    expect(four.heat.hp).toBeGreaterThan(one.heat.hp * 2);
  });
});

/* ------------------------------------------------------------ over the line */

describe('what comes over the line', () => {
  it('is a run one can play, or nothing', () => {
    const r = start('expedition', { seals: ['glass', 'chaos'], friends: 2 });
    Object.assign(r.items, { spurs: 2 });
    r.learn(300);
    const run = r.carry();
    expect(readRun(JSON.parse(JSON.stringify(run)))).toEqual(run);
    for (const bad of [null, 5, {}, { ...run, module: 'x' }, { ...run, stone: null }, { ...run, seed: 'a' }, { ...run, seed: 1e40 }]) expect(readRun(bad)).toBeNull();
    const wild = readRun({ ...run, seals: ['glass', 'nothing', 'glass'], step: -4, loop: 1e12, time: NaN, level: 0, ash: Infinity, lives: 400, stones: [3, 77, 'x', -1], items: { spurs: 1e9, nothing: 3 }, foeItems: 7, lands: [{ id: 'nowhere' }, { id: 'dunes', masters: ['husk', 'warden'], foes: -3 }], seats: { 0: { path: 'nobody', health: 9, flasks: 'x', cards: { nothing: 1 } }, 9: {} } })!;
    expect(wild).toMatchObject({ seals: ['glass'], step: 0, loop: 999, time: 0, level: 1, ash: 0, lives: 9, stones: [3], foeItems: {} });
    expect(Object.keys(wild.items)).toEqual(['spurs']);
    expect(wild.items.spurs).toBeLessThan(10_000);
    expect(wild.lands).toEqual([{ id: 'dunes', masters: ['warden'], foes: 0, time: 0, done: false }]);
    expect(wild.seats[0]).toMatchObject({ path: null, health: 1, cards: {} });
    expect(Object.keys(wild.seats)).toEqual(['0']);
  });
  it('is news that somebody can draw', () => {
    const now = start('arena').course.now;
    expect(readNews({ e: 'mode', now })).toEqual({ e: 'mode', now });
    expect(readNews({ e: 'mode', now: { ...now, goal: 'dance' } })).toBeNull();
    expect(readNews({ e: 'ways', list: [{ id: 1, kind: 'home', x: 1, y: 2, z: 3 }] })).toEqual({ e: 'ways', list: [{ id: 1, kind: 'home', x: 1, y: 2, z: 3 }] });
    expect(readNews({ e: 'ways', list: [{ id: 1, kind: 'away', x: 1, y: 2, z: 3 }] })).toBeNull();
    expect(readNews({ e: 'sign', what: 'wave', n: 4 })).toEqual({ e: 'sign', what: 'wave', n: 4 });
    expect(readNews({ e: 'evolve', id: 'nothing' })).toBeNull();
  });
  it('is a place only when module, seals and run make sense', () => {
    const run = freshRun('drift', stone(4, 3), ['glass']);
    const at = { round: 2, stone: run.stone, config: PRESETS.standard, seed: 4, run, crew: 2, how: null, weather: 'clear', sparks: false };
    expect(readHost({ t: 'next', at })).toEqual({ t: 'next', at });
    expect(readHost({ t: 'place', at: { ...at, run: { ...run, module: 'x' } } })).toBeNull();
    expect(readHost({ t: 'cross', round: 1, w: {} })).toBeNull();
    expect(readGuest({ t: 'ready', round: 'x' })).toBeNull();
  });
});

const desk = (more: Partial<Desk> = {}): Desk => ({ stone: stone(4, 3), module: 'expedition', seals: [], config: { ...PRESETS.standard }, lit: false, ...more });
/** Somebody in front of a screen. */
class Friend {
  readonly party: Party;
  readonly heard: News[] = [];
  readonly crossed: { x: number; z: number }[] = [];
  readonly home: ReturnType<typeof haulOf>[] = [];
  readonly made: Realm[] = [];
  /** How long the picture of the next land takes. */
  slow = 0;
  constructor(name: string, web: Web, cls: 'warrior' | 'cleric' = 'warrior') {
    this.party = new Party({
      adapter: async () => web.adapter(), me: { token: `secret of ${name}`, name }, cls, desk: desk(), load: () => new Promise((r) => setTimeout(r, 100)),
      prepare: async (r) => { this.made.push(r); if (this.slow) await new Promise((go) => setTimeout(go, this.slow)); }, crossed: (_a, _b, by) => void this.crossed.push(by), home: (h) => void this.home.push(h), levels: () => ({}), changed: () => {}, over: () => {},
    });
    setInterval(() => {
      const h = this.party.realm?.hero(this.party.seat);
      this.party.frame(1 / 60, IDLE({ x: (h?.x ?? 0) + 5, y: 1, z: h?.z ?? 0 }));
      this.heard.push(...this.party.news());
    }, 1000 / 60);
  }
  get r(): Realm {
    return this.party.realm!;
  }
  /** Sets the own hero down somewhere, as its player would walk there. */
  to(q: { x: number; y: number; z: number }): void {
    // The host believes no leap across the map: it has to be the one who sets a guest down.
    if (Friend.host && Friend.host !== this) Friend.host.r.bring(Friend.host.r.hero(this.party.seat)!, q);
    const h = this.r.hero(this.party.seat)!;
    Object.assign(h, { x: q.x, y: q.y, z: q.z, ox: q.x, oy: q.y, oz: q.z, vx: 0, vy: 0, vz: 0, safe: { x: q.x, y: q.y, z: q.z } });
  }
  static host: Friend | null = null;
}
/** The middle of the tunnel out of a place. */
const middleOf = (p: Place, far = 6): { x: number; y: number; z: number } => {
  const out = endOf(p, 'out')!;
  const [i, k] = cellsIn(out).find(([i, k]) => along(out, { x: (out.i + i + 0.5) * CELL, z: (out.k + k + 0.5) * CELL }) > far)!;
  const [x, z] = [(out.i + i + 0.5) * CELL, (out.k + k + 0.5) * CELL];
  return { x, y: floorAt(p, x, z), z };
};

describe('together', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const two = async () => {
    const web = new Web();
    const [a, b] = [new Friend('A', web), new Friend('B', web, 'cleric')];
    Friend.host = a;
    a.party.solo();
    await pass(300);
    void a.party.open();
    await pass(200);
    void b.party.join(a.party.code!);
    await pass(1000);
    return { web, a, b };
  };
  it('see the same choice and stand in the same place', async () => {
    const { a, b } = await two();
    a.party.lay(desk({ module: 'arena', seals: ['glass', 'swarms'] }));
    await pass(200);
    expect(b.party.desk).toMatchObject({ module: 'arena', seals: ['glass', 'swarms'] });
    a.party.launch();
    await pass(1500);
    for (const f of [a, b]) {
      expect(f.r.run.module).toBe('arena');
      expect(f.r.sealed('glass')).toBe(true);
    }
    expect(b.r.place.device).toEqual(a.r.place.device);
    expect(b.r.foes.map((f) => [f.id, f.kind, f.max])).toEqual(a.r.foes.map((f) => [f.id, f.kind, f.max]));
    expect(b.r.fixtures).toEqual(a.r.fixtures);
    // The hand of a guest wakes it, and both see the charge grow.
    const d = b.r.place.device!;
    b.to({ x: d.x + 2.4, y: floorAt(b.r.place, d.x + 2.4, d.z), z: d.z });
    await pass(400);
    a.r.touch(a.r.hero(1)!);
    await pass(3000);
    expect(b.r.course.now.goal).toBe('hold');
    expect(b.r.course.now.charge).toBeCloseTo(a.r.course.now.charge, 1);
  });
  it('walk through a drift from land to land, and whoever comes late is there, too', async () => {
    const { web, a, b } = await two();
    a.party.launch({ module: 'drift', seed: 11 });
    await pass(1500);
    expect(b.r.place.ends).toEqual(a.r.place.ends);
    for (let n = 0; n < 3; n++) {
      await pass(4200);
      expect(a.made.at(-1)!.run.step).toBe(n + 1);
      expect(b.made.at(-1)!.run.step).toBe(n + 1);
      expect(b.made.at(-1)!.place.kind).toEqual(a.made.at(-1)!.place.kind);
      if (a.r.place.boss) {
        // The master of the gate falls at once.
        for (const f of [a, b]) f.to(f.r.place.boss!);
        await pass(600);
        for (const f of [...a.r.foes]) if (isBoss(f.kind)) for (let q = 0; q < 8 && f.hp > 0; q++) a.r.harm(f, 1e9, a.r.heroes[0]!, { how: 'burn' });
        await pass(600);
        expect(a.r.phase).toBe('won');
        expect(b.r.ways.map((w) => w.kind)).toEqual(['beacon']);
      }
      const [ra, rb] = [a.r, b.r];
      a.to(middleOf(a.r.place));
      b.to(middleOf(b.r.place, 7));
      await pass(1200);
      expect(a.r, `${n}`).not.toBe(ra);
      expect(b.r).not.toBe(rb);
      expect(a.crossed).toHaveLength(n + 1);
      expect(b.crossed).toEqual(a.crossed);
      expect(a.r.run.step).toBe(n + 1);
      const [ha, hb] = [a.r.hero(1)!, b.r.hero(1)!];
      expect(Math.hypot(ha.x - hb.x, ha.z - hb.z)).toBeLessThan(0.6);
      expect(b.party.live).toBe(true);
    }
    // Somebody comes late, into the fourth land.
    const c = new Friend('C', web);
    void c.party.join(a.party.code!);
    await pass(2500);
    expect(c.r.run).toMatchObject({ module: 'drift', step: 3 });
    expect(c.r.place.biome).toBe(a.r.place.biome);
    expect(c.r.place.ends).toEqual(a.r.place.ends);
    expect(c.r.heroes).toHaveLength(3);
    expect(c.party.live).toBe(true);
    // Everybody is home by a beacon, each with a haul.
    a.party.pass('beacon');
    await pass(1500);
    for (const f of [a, b, c]) {
      expect(f.r.mode).toBe('haven');
      expect(f.home).toHaveLength(1);
      expect(f.home[0]!).toMatchObject({ module: 'drift', won: true, segments: 3 });
      expect(f.home[0]!.lands.length).toBe(4);
    }
  });
  it.each([0, 1])('wait in the tunnel while one of them builds the next land once more, because the look of it was changed', async (who) => {
    const { a, b } = await two();
    a.party.launch({ module: 'drift', seed: 11 });
    await pass(5700);
    const f = [a, b][who]!;
    const [was, ra] = [f.made.length, a.r];
    f.slow = 2500;
    void f.party.again();
    await pass(200);
    expect(f.made.length).toBe(was + 1);
    expect(f.made.at(-1)).toBe(f.made.at(-2));
    a.to(middleOf(a.r.place));
    b.to(middleOf(b.r.place, 7));
    await pass(1200);
    expect(a.r).toBe(ra);
    await pass(1800);
    expect(a.r).not.toBe(ra);
    expect(a.crossed).toHaveLength(1);
    expect(b.crossed).toEqual(a.crossed);
  });
  it('go through a crimson portal with everything they have', async () => {
    const { a, b } = await two();
    a.party.launch({ module: 'expedition', seed: 3 });
    await pass(1500);
    a.r.learn(200);
    Object.assign(a.r.items, { spurs: 1 });
    a.r.ash = 40;
    await pass(500);
    a.party.pass('loop');
    await pass(1500);
    for (const f of [a, b]) {
      expect(f.r.run).toMatchObject({ loop: 1, step: 1 });
      expect(f.r.ash).toBe(40);
      expect(f.r.items.spurs).toBe(1);
      expect(f.home).toHaveLength(0);
    }
    expect(b.r.level).toBe(a.r.level);
    // Giving up costs half of it, for each of them.
    a.party.travel(null);
    await pass(1500);
    for (const f of [a, b]) {
      expect(f.home).toHaveLength(1);
      expect(f.home[0]!).toMatchObject({ won: false, loop: 1, ash: 20 });
    }
  });
});
