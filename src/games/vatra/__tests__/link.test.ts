import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pathsOf } from '../classes/paths';
import { PRESETS } from '../config/sandbox';
import { AFFIXES } from '../enemies/champions';
import { haven } from '../hideout/haven';
import { MOST, packMe, packNow, readMe, readNow } from '../link/pack';
import { Party, type Desk, type Fate, type State } from '../link/party';
import { readGuest, readHost, readNews } from '../link/talk';
import { plainStone, stone } from '../maps/waystones';
import { pass, Person, Web, type Way } from '../net/friends';
import { CLASSES, type ClassId } from '../player/classes';
import { ELEMENTS } from '../player/weave';
import { FOES } from '../realm/kinds';
import { Realm } from '../realm/realm';
import { IDLE, type Input, type News } from '../realm/types';
import { BIOMES } from '../world/plan';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const desk = (): Desk => ({ stone: stone(4, 3), module: 'expedition', seals: [], config: { ...PRESETS.standard }, lit: false });

/** Somebody in front of a screen. */
class Friend {
  readonly party: Party;
  readonly heard: News[] = [];
  state: State | null = null;
  fate: Fate | null = null;
  wish: Partial<Input> = {};
  looking = true;
  constructor(name: string, web: Web, cls: ClassId = 'warrior', o: { way?: Way; token?: string; loads?: number } = {}) {
    this.party = new Party({
      adapter: async () => web.adapter(o.way),
      me: { token: o.token ?? `secret of ${name}`, name },
      cls,
      desk: desk(),
      load: () => new Promise((r) => setTimeout(r, o.loads ?? 120)),
      changed: (s) => (this.state = s),
      over: (why) => (this.fate = why),
    });
    setInterval(() => {
      if (!this.looking) return;
      const h = this.me;
      this.party.frame(1 / 60, { ...IDLE({ x: (h?.x ?? 0) + 5, y: 1, z: h?.z ?? 0 }), ...this.wish });
      this.wish = { ...this.wish, roll: false, jump: false, element: null, flask: null, gift: false, use: false };
      this.heard.push(...this.party.news());
    }, 1000 / 60);
  }
  get realm(): Realm {
    return this.party.realm!;
  }
  get me() {
    return this.party.realm?.hero(this.party.seat);
  }
}
async function two(way?: Way, cls: ClassId = 'warrior') {
  const web = new Web();
  const [a, b] = [new Friend('A', web), new Friend('B', web, cls, { way })];
  a.party.solo();
  await pass(300);
  void a.party.open();
    await pass(200);
  void b.party.join(a.party.code!);
    await pass(200);
  await pass(900);
  return { web, a, b };
}
const apart = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('packets', () => {
  const full = () => new Realm({ stone: stone(9, 7), heroes: [0, 1, 2, 3].map((id) => ({ id, cls: 'weaver' as const, name: 'x', local: id === 0 })), seed: 3, mode: 'depths' });
  it('carry a hero there and back', () => {
    const r = full();
    const h = r.heroes[1]!;
    Object.assign(h, { x: 41.25, y: 3, z: 90.5, vx: 4, yaw: -2, weave: ['storm', 'fire'] });
    const m = readMe(packMe(h, 300, 2, 17))!;
    expect(m).toMatchObject({ round: 44, warp: 2, n: 17, x: 41.25, y: 3, z: 90.5, vx: 4, weave: ['storm', 'fire'] });
    expect(m.yaw).toBeCloseTo(-2, 1);
  });
  it('carry all that is new about a hero and the dead', () => {
    const r = full();
    const h = r.heroes[1]!;
    Object.assign(h, { path: 'archon', gauge: 0.5, gift: 3, ray: 0.2, weave: ['water', 'force', 'force'], aim: { x: 40, y: 2, z: 80 } });
    expect(readMe(packMe(h, 1, 0, 1))!.weave).toEqual(['water', 'force', 'force']);
    const f = r.foes[3]!;
    Object.assign(f, { act: 'wind', mode: 4, elite: true, affix: 'repulsor', keeper: true, broken: 2, jar: 0.5, burning: 1, stun: 1 });
    Object.assign(f.ail, { oiled: 2, wet: 3 });
    const now = readNow(packNow(r, 1, 5, f))!;
    expect(now.heroes[1]).toMatchObject({ path: 'archon', gifted: true, ray: true, weave: ['water', 'force', 'force'], aim: { x: 40, y: 2, z: 80 } });
    expect(now.heroes[1]!.gauge).toBeCloseTo(0.5, 1);
    expect(now.heroes[0]).toMatchObject({ path: null, gifted: false, ray: false });
    expect(now.foes[0]).toMatchObject({ id: f.id, kind: f.kind, act: 'wind', mode: 4, elite: true, affix: 'repulsor', keeper: true, broken: true, burning: true, stun: true, thrown: false, ails: ['oiled', 'wet'] });
    expect(now.foes[0]!.jar).toBeCloseTo(0.5, 1);
  });
  it('fit through the open net, whatever happens, and tell of the nearest first', () => {
    const r = full();
    for (const f of r.foes) f.act = 'walk';
    const at = r.foes[20]!;
    const bytes = packNow(r, 1, 5, at);
    expect(bytes.byteLength).toBeLessThanOrEqual(MOST);
    const now = readNow(bytes)!;
    expect(now.heroes).toHaveLength(4);
    expect(now.foes[0]!.id).toBe(at.id);
  });
  it('are nothing when they are cut or made up', () => {
    const bytes = packNow(full(), 1, 5, { x: 0, y: 0, z: 0 });
    expect(readNow(bytes.slice(0, 40))).toBeNull();
    expect(readMe(new ArrayBuffer(33))).toBeNull();
    expect(readNow(new ArrayBuffer(3))).toBeNull();
  });
});

describe('words over the line', () => {
  it('are read, or dropped when they make no sense', () => {
    for (const m of [null, 3, {}, { t: 'x' }, { t: 'hello' }, { t: 'do', d: { k: 'act', slot: 'x' } }, { t: 'swap', cls: 'mage' }]) expect(readGuest(m)).toBeNull();
    for (const m of [null, 'x', { t: 'place' }, { t: 'room', mates: [{}] }, { t: 'whole', round: 1, w: {} }]) expect(readHost(m)).toBeNull();
  });
  it('bring only news that somebody can draw', () => {
    expect(readNews({ e: 'pad', x: 1, y: 2, z: 3, by: 0, more: 'x' })).toEqual({ e: 'pad', x: 1, y: 2, z: 3, by: 0 });
    expect(readNews({ e: 'pad', x: 'one', y: 2, z: 3, by: 0 })).toBeNull();
    expect(readNews({ e: 'pad', x: NaN, y: 2, z: 3, by: 0 })).toBeNull();
    expect(readNews({ e: 'constructor' })).toBeNull();
    expect(readNews({ e: 'chain', pts: [{ x: 1, y: 1, z: 1 }, 5], by: 0 })).toBeNull();
  });
  it('know everything that the rules can tell', () => {
    // Everybody fights for a while with all they have, in another land each, and every word of it can be sent.
    const seen = new Set<string>();
    CLASSES.forEach((cls, k) => {
      const r = new Realm({ stone: { ...stone(12, 2), biome: BIOMES[k]! }, heroes: [{ id: 0, cls, name: 'x', local: true, path: pathsOf(cls)[k % 2]! }], seed: 3 + k, mode: 'depths' });
      const h = r.heroes[0]!;
      for (const f of r.foes.slice(0, 14)) Object.assign(f, { x: h.x + 3 + (f.id % 5), y: h.y, z: h.z + (f.id % 7) - 3, act: 'walk', affix: AFFIXES[f.id % 5] ?? null });
      const boss = r.foes.find((f) => FOES[f.kind].boss)!;
      Object.assign(boss, { x: h.x - 4, y: h.y, z: h.z, act: 'walk', hp: boss.max * 0.36 });
      r.drop('chest', 1, h);
      for (let i = 0; i < 600; i++) {
        h.hp = h.max;
        h.gauge = 1;
        // Whether somebody big goes down by itself in ten seconds depends on who lives there.
        if (i === 300) r.jar(boss, 1e4);
        const at = i % 200 < 100 ? { x: h.x + 4, y: h.y + 1, z: h.z } : { x: boss.x, y: boss.y + 2, z: boss.z };
        r.step(1 / 60, { 0: { ...IDLE(at), primary: i % 90 < 50, heavy: i % 90 > 60, special: i % 150 === 5, gift: i % 200 === 20, element: ELEMENTS[i % 25] ?? null } });
        for (const n of r.take()) {
          seen.add(n.e);
          const got = readNews(structuredClone(n));
          expect(got, `${cls}: ${JSON.stringify(n)}`).toEqual(n);
        }
      }
    });
    for (const e of ['burst', 'omen', 'work', 'zone', 'unzone', 'gift', 'item', 'chain', 'rail', 'hurl', 'react', 'break'] as const) expect([...seen], e).toContain(e);
  });
});

describe('friends in one sanctuary', () => {
  it('see each other walk', async () => {
    const { a, b } = await two();
    expect(b.state).toMatchObject({ role: 'guest', joining: false });
    expect(b.party.seat).toBe(1);
    expect(a.realm.heroes.map((h) => h.name)).toEqual(['A', 'B']);
    const from = b.me!.z;
    b.wish = { z: 1 };
    await pass(900);
    b.wish = {};
    await pass(500);
    expect(b.me!.z).toBeGreaterThan(from + 2.5);
    expect(apart(a.realm.hero(1)!, b.me!)).toBeLessThan(0.15);
    a.wish = { x: -1 };
    await pass(500);
    a.wish = {};
    await pass(500);
    expect(apart(b.realm.hero(0)!, a.me!)).toBeLessThan(0.15);
  });

  it('hit the same dummy, and both see how hard', async () => {
    const { a, b } = await two();
    const d = haven().dummies[0]!;
    // The host may put anybody anywhere.
    a.realm.bring(a.realm.hero(1)!, { x: d.x - 1.6, y: 0, z: d.z });
    await pass(400);
    expect(apart(b.me!, { x: d.x - 1.6, y: 0, z: d.z })).toBeLessThan(0.4);
    b.wish = { primary: true };
    await pass(1500);
    b.wish = {};
    await pass(300);
    const hits = (f: Friend) => f.heard.filter((n) => n.e === 'hit' && n.by === 1).length;
    expect(hits(a)).toBeGreaterThan(1);
    expect(hits(b)).toBe(hits(a));
    expect(b.realm.meter.sum).toBeGreaterThan(20);
  });

  it('sees every own shot once', async () => {
    const { a, b } = await two({}, 'ranger');
    b.wish = { primary: true };
    await pass(1200);
    b.wish = {};
    await pass(2500);
    const shots = (f: Friend) => f.heard.filter((n) => n.e === 'shot').length;
    expect(shots(a)).toBeGreaterThan(1);
    expect(shots(b)).toBe(shots(a));
    expect(b.realm.shots).toHaveLength(0);
  });

  it('see what lies in the altar, and who has chosen what', async () => {
    const { a, b } = await two();
    a.party.lay({ ...desk(), lit: true, config: { ...PRESETS.loop } });
    b.party.swap('reaper');
    await pass(200);
    expect(b.state!.desk).toMatchObject({ lit: true, config: PRESETS.loop });
    expect(a.realm.hero(1)!.cls).toBe('reaper');
    expect(b.me!.cls).toBe('reaper');
    expect(a.state!.mates[1]).toMatchObject({ cls: 'reaper', here: true, way: 'direct' });
  });

  it('try the ways of their classes, and both see it', async () => {
    const { a, b } = await two({}, 'artificer');
    expect(b.party.choose('titan')).toBe(false);
    b.party.choose('swarm');
    await pass(300);
    expect(a.realm.hero(1)!.path).toBe('swarm');
    expect(b.me!.path).toBe('swarm');
    b.wish = { gift: true };
    await pass(300);
    expect(a.realm.works.map((w) => w.kind)).toEqual(['guard']);
    expect(b.realm.works).toHaveLength(1);
    expect(b.realm.works[0]!.id).toBe(a.realm.works[0]!.id);
    expect(b.me!.gauge).toBeLessThan(0.8);
  });
  it('hold a beam, and both see it go', async () => {
    const { a, b } = await two({}, 'weaver');
    b.wish = { primary: true, element: 'frost' };
    await pass(700);
    expect(b.realm.beams[0]).toMatchObject({ id: 1 });
    expect(a.realm.beams[0]).toMatchObject({ id: 1, el: 'frost' });
    a.party.choose('titan');
    b.wish = {};
    await pass(900);
    expect(a.realm.beams).toHaveLength(0);
    expect(b.realm.beams).toHaveLength(0);
  });

  it('has room for four', async () => {
    const { web, a } = await two();
    const [c, d, e] = ['C', 'D', 'E'].map((n) => new Friend(n, web)) as [Friend, Friend, Friend];
    for (const f of [c, d]) void f.party.join(a.party.code!);
    await pass(200);
    await pass(900);
    void e.party.join(a.party.code!);
    await pass(200);
    await pass(500);
    expect(a.realm.heroes).toHaveLength(4);
    expect(e.fate).toBe('full');
  });
});

describe('friends in one dungeon', () => {
  it('fall into the same one, whoever is slower', async () => {
    const web = new Web();
    const [a, b] = [new Friend('A', web), new Friend('B', web, 'cleric', { loads: 1500 })];
    a.party.solo();
    await pass(300);
    void a.party.open();
    await pass(200);
    void b.party.join(a.party.code!);
    await pass(200);
    await pass(2500);
    a.party.travel(stone(21, 2));
    await pass(400);
    expect(a.party.live).toBe(true);
    expect(b.party.live).toBe(false);
    // Nobody is hurt who is not there yet.
    expect(a.realm.hero(1)!.gone).toBe(true);
    await pass(2200);
    expect(b.party.live).toBe(true);
    expect(a.realm.hero(1)!.gone).toBe(false);
    expect(b.realm.place.kind).toEqual(a.realm.place.kind);
    expect(b.realm.foes.map((f) => f.id)).toEqual(a.realm.foes.map((f) => f.id));
    expect(b.realm.auth).toBe(false);
  });

  it('see the same dead fall', async () => {
    const { a, b } = await two();
    a.party.travel(plainStone(5));
    await pass(1200);
    const h = a.me!;
    const f = a.realm.foes.find((q) => q.kind === 'bones')!;
    Object.assign(f, { x: h.x + 1.5, y: h.y, z: h.z, act: 'walk', hp: 5 });
    await pass(200);
    expect(b.realm.foes.find((q) => q.id === f.id)!.act).not.toBe('sleep');
    a.wish = { primary: true };
    await pass(1200);
    expect(a.realm.foes.some((q) => q.id === f.id)).toBe(false);
    expect(b.realm.foes.some((q) => q.id === f.id)).toBe(false);
    expect(b.heard.some((n) => n.e === 'die' && n.id === f.id)).toBe(true);
  });

  it('take in somebody who comes later, and all go home together', async () => {
    const { web, a, b } = await two();
    a.party.travel(plainStone(5));
    await pass(1000);
    a.realm.foes.splice(0, 5);
    // What has changed in the place before they came.
    const { pods, brush, shrine } = a.realm;
    if (pods.length) pods[0] = false;
    if (brush.length) brush[0] = 2;
    if (shrine) Object.assign(shrine, { state: 'won' });
    a.realm.altar = { x: 1, y: 0, z: 2 };
    Object.assign(a.realm.items, { fang: 2 });
    a.me!.path = 'titan';
    a.realm.zone(a.me!, 'oil', 3, 60, 0, 0, 0);
    await pass(200);
    const c = new Friend('C', web, 'weaver');
    void c.party.join(a.party.code!);
    await pass(200);
    await pass(900);
    expect(c.realm.foes).toHaveLength(a.realm.foes.length);
    expect(b.realm.heroes.map((h) => h.name)).toEqual(['A', 'B', 'C']);
    expect(c.realm.pods).toEqual(pods);
    expect(c.realm.brush).toEqual(brush);
    expect(c.realm.shrine?.state).toBe(shrine?.state);
    expect(c.realm.altar).toEqual({ x: 1, y: 0, z: 2 });
    expect(c.realm.items).toEqual({ fang: 2 });
    expect(c.realm.hero(0)!.path).toBe('titan');
    expect(c.realm.zones.map((z) => z.kind)).toEqual(['oil']);
    a.party.travel(null);
    await pass(900);
    for (const f of [a, b, c]) expect(f.realm.mode).toBe('haven');
    expect(b.realm.heroes).toHaveLength(3);
  });
});

describe('a bad line', () => {
  it('still brings everybody to the same place', async () => {
    const { a, b } = await two({ loss: 0.25, jitter: 60 });
    b.wish = { z: 1, x: -0.4 };
    await pass(1200);
    b.wish = {};
    await pass(900);
    expect(apart(a.realm.hero(1)!, b.me!)).toBeLessThan(0.15);
  });

  it('is not asked for more than a public relay lets through', async () => {
    const { web, a, b } = await two({ relayed: true });
    expect(a.state!.mates[1]!.way).toBe('relayed');
    const from = web.posted.length;
    const start = performance.now();
    b.wish = { z: 1, primary: true };
    await pass(4000);
    b.wish = {};
    const sent = web.posted.slice(from).filter((p) => p.at < start + 4000);
    for (const by of ['host', 'guest'] as const) expect(sent.filter((p) => p.by === by).length / 4).toBeLessThan(8);
    await pass(900);
    expect(apart(a.realm.hero(1)!, b.me!)).toBeLessThan(0.2);
  });

  it('may break: the hero waits outside of the world, and comes back to the same seat', async () => {
    const { web, a, b } = await two();
    web.lines[0]!.cut();
    await pass(40);
    expect(b.state!.away).toBe(true);
    expect(a.realm.hero(1)!.gone).toBe(true);
    expect(a.state!.mates[1]!.here).toBe(false);
    await pass(5000);
    expect(b.state!.away).toBe(false);
    expect(b.party.seat).toBe(1);
    expect(a.realm.hero(1)!.gone).toBe(false);
    expect(a.realm.heroes).toHaveLength(2);
  });

  it('may stay broken: then the seat is free again', async () => {
    const { web, a, b } = await two();
    b.looking = false;
    web.up = false;
    web.lines[0]!.cut();
    await pass(30_000);
    expect(a.realm.heroes).toHaveLength(1);
    expect(b.fate).toBe('network');
  });

  it('goes on while the host looks at another tab', async () => {
    const { a, b } = await two();
    a.looking = false;
    b.wish = { z: 1 };
    await pass(900);
    b.wish = {};
    await pass(600);
    expect(apart(a.realm.hero(1)!, b.me!)).toBeLessThan(0.2);
    expect(b.state!.away).toBe(false);
  });
});

describe('the end of a room', () => {
  it('is told to the guests', async () => {
    const { a, b } = await two();
    a.party.leave();
    await pass(600);
    expect(b.fate).toBe('hostLeft');
  });
  it('is no end when only a guest goes', async () => {
    const { a, b } = await two();
    b.party.leave();
    await pass(600);
    expect(a.realm.heroes).toHaveLength(1);
    expect(b.fate).toBeNull();
  });
  it('can not be found under a wrong code', async () => {
    const f = new Friend('F', new Web());
    void f.party.join('ZZ9ZZ9');
    await pass(200);
    await pass(400);
    expect(f.fate).toBe('notFound');
  });
  it('leads into the long night when that is on behind the code', async () => {
    const web = new Web();
    const night = new Person('N', web, undefined);
    void night.session.open('warrior');
    await pass(200);
    const f = new Friend('F', web);
    void f.party.join(night.now.code!);
    await pass(400);
    expect(f.fate).toBe('night');
  });
  it('sends a guest of the long night away', async () => {
    const { web, a } = await two();
    const way = web.adapter().join(`VATRA${a.party.code}`);
    await pass(100);
    const link = await way;
    const said: unknown[] = [];
    link.onData((d) => said.push(d));
    link.send({ t: 'hello', v: 1, token: 'x', name: 'Old', avatar: 'p1', cls: 'warrior', limits: {}, quick: false });
    await pass(200);
    expect(said).toContainEqual({ t: 'refused', why: 'version' });
  });
});

describe('raising a friend over the line', () => {
  const down = async (who: 'a' | 'b') => {
    const { a, b } = await two();
    a.party.launch({ module: 'expedition', stone: stone(1, 3), seals: [] });
    await pass(1500);
    const [lies, helps] = who === 'a' ? [a, b] : [b, a];
    // The host decides about harm. Nobody else is near enough to disturb them.
    for (const f of a.realm.foes) f.act = 'sleep';
    const h = a.realm.hero(lies.party.seat)!;
    h.m.safe = 0;
    a.realm.hurt(h, 1e6, 0, 0, 0);
    await pass(300);
    return { a, b, lies, helps, h };
  };
  for (const who of ['a', 'b'] as const)
    it(`works when ${who === 'a' ? 'a guest raises the host' : 'the host raises a guest'}`, async () => {
      const { a, lies, helps, h } = await down(who);
      const lives = a.realm.portals;
      expect(lies.me!.down).toBeGreaterThan(0);
      Object.assign(helps.me!, { x: h.x + 0.9, y: h.y, z: h.z, ox: h.x + 0.9, oy: h.y, oz: h.z });
      await pass(1700);
      for (const f of [lies, helps]) expect(f.realm.hero(lies.party.seat)!.raise).toBeGreaterThan(0.2);
      await pass(2200);
      for (const f of [lies, helps]) expect(f.realm.hero(lies.party.seat)!.down).toBe(0);
      expect(a.realm.portals).toBe(lives);
      expect(lies.heard.some((n) => n.e === 'wake' && n.by === helps.party.seat)).toBe(true);
    });
  it('lets a guest ask for the way back', async () => {
    const { a, b, h } = await down('b');
    const lives = a.realm.portals;
    Object.assign(a.me!, { x: h.x + 9 });
    await pass(3000);
    expect(b.me!.down).toBeGreaterThan(0);
    b.wish = { use: true };
    await pass(500);
    expect(b.me!.down).toBe(0);
    expect(a.realm.portals).toBe(lives - 1);
  });
});
