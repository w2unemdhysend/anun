import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mixer } from '../../../audio/mixer';
import type { Step } from '../animation/steps';
import { breadth, Echo, HIGH, impulse, LONGEST, spaceAt, spacesOf, type Space, type SpaceId } from '../audio/acoustics';
import { CALM, falls, sheetsUnder } from '../audio/air';
import type { Bank } from '../audio/bank';
import { Pool } from '../audio/crowd';
import { cuesOf, type Cue } from '../audio/cues';
import { Desk } from '../audio/desk';
import { CLEAR } from '../audio/dive';
import { Effects, MOST, MOST_REAL, MOST_STEPS, WAYS, wayOf } from '../audio/effects';
import { tread } from '../audio/feet';
import { beatOf, dullOf, FAINT, faintOf, Heart, pulseOf } from '../audio/heart';
import { changed, wearing } from '../audio/real';
import { RECIPES } from '../audio/recipes';
import { Purse } from '../audio/road';
import { wallOf } from '../audio/surface';
import { homeOf, SHEETS, sheetsFor, type Takes } from '../audio/takes';
import { NATIVE, plainLook, RARITIES, type GearRarity } from '../equipment/types';
import { packLook } from '../equipment/look';
import { haven } from '../hideout/haven';
import { Realm } from '../realm/realm';
import type { News } from '../realm/types';
import { covered } from '../world/beyond';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { floorAt } from '../world/ground';
import { CELL, FLOOR, type BiomeId, type Place } from '../world/plan';
import { CLASSES, type ClassId } from '../player/classes';

/* ------------------------------------------------------------ a desk without speakers: it only counts what hangs on what */

type Node = { kind: string; to: Set<Node | Param>; connect(n: Node | Param): Node | Param; disconnect(n?: Node): void; [k: string]: unknown };
type Param = { value: number; events: [what: string, v: number, at: number][]; [k: string]: unknown };
class Bench {
  currentTime = 0;
  sampleRate = 8000;
  state = 'running';
  nodes: Node[] = [];
  sources: (Node & { end: number; onended?: () => void })[] = [];
  private param(value: number): Param {
    const p: Param = { value, events: [] };
    for (const what of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[what] = (v: number, at: number) => (p.events.push([what, v, at]), (p.value = v), p);
    p.cancelScheduledValues = () => p;
    return p;
  }
  private make(kind: string, more: Record<string, unknown> = {}): Node {
    const n: Node = {
      kind,
      to: new Set(),
      connect: (o) => (n.to.add(o), o),
      disconnect: (o) => void (o ? n.to.delete(o) : n.to.clear()),
      ...more,
    };
    this.nodes.push(n);
    return n;
  }
  createGain = () => this.make('gain', { gain: this.param(1) });
  createBiquadFilter = () => this.make('filter', { frequency: this.param(350), Q: this.param(1), type: 'lowpass' });
  createConvolver = () => this.make('convolver', { buffer: null, normalize: true });
  createStereoPanner = () => this.make('pan', { pan: this.param(0) });
  createBuffer = (channels: number, length: number, sampleRate: number) => ({ length, sampleRate, duration: length / sampleRate, numberOfChannels: channels, copyToChannel: () => undefined });
  createBufferSource = () => {
    const s = this.make('source', { buffer: null, playbackRate: this.param(1), end: Infinity }) as Node & { end: number; onended?: () => void };
    s.start = (at = 0, _from = 0, long?: number) => void (s.end = Math.min(s.end, Math.max(at, this.currentTime) + (long ?? (s.buffer as { duration: number }).duration) / (s.playbackRate as Param).value));
    s.stop = (at = 0) => void (s.end = Math.min(s.end, at));
    this.sources.push(s);
    return s;
  };
  /** Time goes on, and what has ended says so. */
  go(seconds: number): void {
    this.currentTime += seconds;
    this.sources = this.sources.filter((s) => {
      if (s.end > this.currentTime) return true;
      s.onended?.();
      s.to.clear();
      return false;
    });
  }
  wired(kind: string): Node[] {
    return this.nodes.filter((n) => n.kind === kind && n.to.size > 0);
  }
}
let bench: Bench;
const ctx = () => bench as unknown as AudioContext;
beforeEach(() => {
  bench = new Bench();
  Object.assign(mixer, { ctx: bench, sfx: bench.createGain(), music: bench.createGain(), room: bench.createGain(), hall: bench.createGain(), voice: bench.createGain() });
  vi.spyOn(mixer, 'audible', 'get').mockReturnValue({ music: true, sfx: true, voice: true });
});

/* ------------------------------------------------------------ places */

const dug = new Map<string, Place>();
const land = (biome: BiomeId): Place => {
  if (!dug.has(biome)) dug.set(biome, dig({ biome, seed: 11, tier: 2 }));
  return dug.get(biome)!;
};
/** Every space that is there, and how many cells of floor have it. */
function spaces(p: Place, only: (c: number) => boolean = () => true): Map<SpaceId, number> {
  const out = new Map<SpaceId, number>();
  for (let c = 0; c < p.kind.length; c += 3) {
    if (p.kind[c] !== FLOOR || !only(c)) continue;
    const s = spaceAt(p, ((c % p.w) + 0.5) * CELL, (Math.floor(c / p.w) + 0.5) * CELL);
    if (s) out.set(s.id, (out.get(s.id) ?? 0) + 1);
  }
  return out;
}
const most = (m: Map<SpaceId, number>): SpaceId => [...m].sort((a, b) => b[1] - a[1])[0]![0];

describe('which echo for which space', () => {
  it('goes by the land where there is only sky above', () => {
    const under = (b: BiomeId) => most(spaces(land(b), (c) => !covered(land(b), c)));
    expect(under('coast')).toBe('open');
    expect(under('dunes')).toBe('open');
    expect(under('pinewood')).toBe('wood');
    expect(under('citadel')).toBe('city');
    expect(under('canals')).toBe('city');
    expect(under('astral')).toBe('sky');
  });

  it('goes by the vault where there is one', () => {
    const own = (b: BiomeId) => (c: number) => covered(land(b), c) && land(b).zone[c] !== 1;
    expect([...spaces(land('foundry'), own('foundry')).keys()]).toEqual(['foundry']);
    expect([...spaces(land('fungal'), own('fungal')).keys()]).toEqual(['cave']);
    const nave = spaces(land('nave'), own('nave'));
    expect(nave.get('cathedral')).toBeGreaterThan(5);
    const crypts = spaces(land('crypts'), own('crypts'));
    for (const id of crypts.keys()) expect(['way', 'crypt', 'cathedral']).toContain(id);
    expect(crypts.size).toBeGreaterThan(1);
  });

  it('is the long one only under a high vault, and a tight way is short', () => {
    for (const b of ['crypts', 'catacombs', 'nave'] as const) {
      const p = land(b);
      for (let c = 0; c < p.kind.length; c += 7) {
        if (p.kind[c] !== FLOOR || p.zone[c] === 1) continue;
        const [x, z] = [((c % p.w) + 0.5) * CELL, (Math.floor(c / p.w) + 0.5) * CELL];
        const s = spaceAt(p, x, z);
        if (!s) continue;
        const up = p.high[c]! - floorAt(p, x, z);
        if (s.id === 'cathedral') expect(up).toBeGreaterThanOrEqual(HIGH);
        if (s.id === 'way') expect(s.tail).toBeLessThan(1);
        expect(s.wet).toBeGreaterThan(0);
        expect(s.wet).toBeLessThan(0.5);
      }
    }
  });

  it('is nearly nothing on the coast, and in stone the old one stays', () => {
    const p = land('coast');
    const { x, z } = p.start;
    expect(breadth(p, x, floorAt(p, x, z), z)).toBeGreaterThan(2);
    expect(spaceAt(p, -50, -50)).toBeNull();
    const wide = spaces(p, (c) => !covered(p, c));
    expect(wide.has('cathedral')).toBe(false);
  });
});

/** How much is there between two seconds, in dB. */
const part = (d: Float32Array, rate: number, a: number, b: number): number => {
  let n = 0;
  for (let i = Math.floor(a * rate); i < b * rate && i < d.length; i++) n += d[i]! ** 2;
  return 10 * Math.log10(n / Math.max(1, (b - a) * rate) + 1e-20);
};
/** How much of one tone is in it. */
const tone = (d: Float32Array, rate: number, hz: number): number => {
  let [a, b] = [0, 0];
  for (let i = 0; i < d.length; i++) {
    a += d[i]! * Math.cos((2 * Math.PI * hz * i) / rate);
    b += d[i]! * Math.sin((2 * Math.PI * hz * i) / rate);
  }
  return Math.hypot(a, b);
};

describe('the answers themselves', () => {
  const RATE = 16000;
  const ids: SpaceId[] = ['way', 'crypt', 'cathedral', 'foundry', 'cave', 'wood', 'city', 'open', 'sky'];

  it('all have the same strength, come from both sides, and end in silence', () => {
    for (const id of ids) {
      const [l, r] = impulse(id, 1.2, RATE);
      const power = (l.reduce((n, v) => n + v * v, 0) + r.reduce((n, v) => n + v * v, 0)) / 2;
      expect(power, id).toBeCloseTo(1, 3);
      expect(l.every(Number.isFinite), id).toBe(true);
      expect(Math.abs(l[l.length - 1]!), id).toBeLessThan(1e-6);
      let both = 0;
      for (let i = 0; i < l.length; i++) both += l[i]! * r[i]!;
      expect(Math.abs(both), id).toBeLessThan(0.45);
    }
  });

  it('last as long as they are asked to', () => {
    for (const [id, tail] of [['way', 0.8], ['crypt', 1.6], ['cathedral', 3.9]] as const) {
      const [l] = impulse(id, tail, RATE);
      const [early, late] = [part(l, RATE, tail * 0.1, tail * 0.2), part(l, RATE, tail * 0.6, tail * 0.7)];
      // Sixty decibels over the whole tail are thirty over half of it.
      expect(early - late, id).toBeGreaterThan(22);
      expect(early - late, id).toBeLessThan(40);
    }
  });

  it('ring in the foundry and nowhere else', () => {
    const near = (id: SpaceId) => {
      const [l] = impulse(id, 1.5, RATE);
      return tone(l, RATE, 463) / ((tone(l, RATE, 430) + tone(l, RATE, 500) + tone(l, RATE, 555)) / 3);
    };
    expect(near('foundry')).toBeGreaterThan(4);
    expect(near('cathedral')).toBeLessThan(4);
  });
});

describe('going from one space into another', () => {
  const crypt: Space = { id: 'crypt', tail: 1.6, wet: 0.3 };
  const nave: Space = { id: 'cathedral', tail: 3.9, wet: 0.4 };
  const later = () => new Promise<void>((done) => setTimeout(done, 60));
  async function settle(e: Echo, s: Space, tier: Parameters<Echo['tell']>[1], seconds: number): Promise<void> {
    for (let t = 0; t < seconds; t += 0.1) {
      e.tell(s, tier);
      if (t < 0.5) await later();
      bench.go(0.1);
    }
  }

  it('never has more than two of them, and one when one stands still', async () => {
    const e = new Echo(ctx(), bench.createGain() as unknown as AudioNode);
    await settle(e, crypt, 'low', 1);
    expect(bench.wired('convolver').length).toBe(1);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      e.tell(i % 9 < 5 ? nave : crypt, 'low');
      if (i % 6 === 0) await later();
      bench.go(0.1);
      top = Math.max(top, bench.wired('convolver').length);
    }
    expect(top).toBe(2);
    await settle(e, nave, 'low', 3);
    expect(bench.wired('convolver').length).toBe(1);
    e.dispose();
    expect(bench.wired('convolver').length).toBe(0);
  });

  it('is short on a weak machine and not there at all on lite', async () => {
    const e = new Echo(ctx(), bench.createGain() as unknown as AudioNode);
    await settle(e, nave, 'low', 1);
    const [verb] = bench.wired('convolver');
    expect((verb!.buffer as AudioBuffer).duration).toBeLessThanOrEqual(LONGEST.low + 0.1);
    expect(verb!.normalize).toBe(false);
    e.tell(nave, 'lite');
    bench.go(2);
    e.tell(nave, 'lite');
    expect(e.rooms).toBe(0);
    expect(bench.wired('convolver').length).toBe(0);
  });

  it('gets the rooms of a place ready before they are met, and takes the same ones again', async () => {
    const e = new Echo(ctx(), bench.createGain() as unknown as AudioNode);
    e.expect(spacesOf(land('crypts')).slice(0, 3), 'low');
    for (let i = 0; i < 40; i++) await later();
    const built = bench.nodes.filter((n) => n.kind === 'convolver').length;
    expect(built).toBeGreaterThan(1);
    // Ready is not the same as at work.
    expect(bench.wired('convolver').length).toBe(0);
    const [a, b] = spacesOf(land('crypts')) as [Space, Space];
    for (const s of [a, b, a, b, a]) await settle(e, s, 'low', 2.5);
    expect(bench.nodes.filter((n) => n.kind === 'convolver').length).toBe(built);
    expect(bench.wired('convolver').length).toBe(1);
  });

  it('gives what is far away more echo and fewer high tones', () => {
    const ring = [2, 10, 20, 35].map((d) => wayOf(1 / (1 + (d * d) / 81)));
    expect(ring).toEqual([0, 1, 2, 3]);
    for (let i = 1; i < 4; i++) {
      expect(WAYS[i]!.echo).toBeGreaterThan(WAYS[i - 1]!.echo);
      if (i > 1) expect(WAYS[i]!.hz).toBeLessThan(WAYS[i - 1]!.hz);
    }
  });
});

describe('near the end of one’s life', () => {
  const h = (hp: number, down = 0) => ({ hp, max: 120, down });

  it('begins below a fifth, and never for somebody who lies there or is at home', () => {
    expect(FAINT).toBe(0.2);
    expect(faintOf(h(120), false)).toBe(0);
    expect(faintOf(h(24), false)).toBe(0);
    expect(faintOf(h(23), false)).toBeGreaterThan(0);
    expect(faintOf(h(1), false)).toBeGreaterThan(0.9);
    expect(faintOf(h(5, 1), false)).toBe(0);
    expect(faintOf(h(0), false)).toBe(0);
    expect(faintOf(h(5), true)).toBe(0);
    expect(faintOf(null, false)).toBe(0);
  });

  it('is duller and faster the less there is, and gentler in Eye-Comfort', () => {
    expect(dullOf(0, false)).toBe(CLEAR);
    expect(dullOf(0.9, false)).toBeLessThan(dullOf(0.1, false));
    expect(dullOf(0.5, true)).toBeGreaterThan(dullOf(0.5, false) * 1.5);
    expect(pulseOf(0.9)).toBeLessThan(pulseOf(0.1));
    expect(beatOf(0.5, true)).toBeLessThan(beatOf(0.5, false) * 0.6);
    expect(beatOf(0, false)).toBe(0);
  });

  it('beats once in a beat however many pictures there are, and stops with them', () => {
    const heart = new Heart(ctx(), { sound: () => bench.createBuffer(1, 4000, 8000) as unknown as AudioBuffer });
    let n = 0;
    const real = bench.createBufferSource;
    bench.createBufferSource = () => (n++, real());
    for (let i = 0; i < 600; i++, bench.go(1 / 60)) heart.beat(0.5, false);
    expect(n).toBeGreaterThanOrEqual(16);
    expect(n).toBeLessThanOrEqual(18);
    for (let i = 0; i < 120; i++, bench.go(1 / 60)) heart.beat(0, false);
    expect(n).toBeLessThanOrEqual(18);
    expect(bench.sources.length).toBe(0);
  });

  it('opens the ears slowly again, and a breath before a blow always ends', () => {
    const d = new Desk(ctx());
    const filter = bench.nodes.find((q) => q.kind === 'filter' && q.to.has(mixer.sfx as unknown as Node))!;
    const hz = filter.frequency as Param;
    /** What the filter stands at after so many seconds of pictures. */
    const after = (to: number, seconds: number): number => {
      for (let i = 0; i < seconds * 60; i++, bench.go(1 / 60)) d.dull(to);
      return hz.value;
    };
    after(CLEAR, 1);
    expect(hz.events.length).toBe(0);
    expect(after(1400, 0.4)).toBe(1400);
    // Halfway in octaves, not in Hz: after half a second it is still dull, after two it is not.
    expect(after(CLEAR, 0.5)).toBeLessThan(4000);
    expect(after(CLEAR, 0.5)).toBeLessThan(10000);
    expect(after(CLEAR, 1)).toBe(CLEAR);
    const n = hz.events.length;
    after(CLEAR, 1);
    expect(hz.events.length).toBe(n);
    // Out of the fight into the menu: nobody calls any more, and it opens all the same.
    after(1400, 0.4);
    d.open();
    expect(hz.events.at(-1)![0]).toBe('exponentialRampToValueAtTime');
    expect(hz.events.at(-1)![1]).toBe(CLEAR);
    expect(hz.events.at(-1)![2] - bench.currentTime).toBeGreaterThan(1);
    d.breath(0.16, 0.12);
    const g = (d.sfx as unknown as { gain: Param }).gain;
    expect(g.events.at(-1)![1]).toBe(1);
    expect(g.events.at(-1)![2] - bench.currentTime).toBeCloseTo(0.28, 5);
    d.dispose();
    expect(bench.wired('filter').length).toBe(0);
  });
});

/* ------------------------------------------------------------ the news */

const NAMES = new Set(Object.values(SHEETS).flatMap((s) => Object.keys(s.takes)));
const at = { x: 1, y: 0, z: 2 };
const realm = (): Realm => {
  const place = haven();
  Object.assign(place, { secrets: [{ ...at, turn: 0, shut: [], cells: [], holds: 'chest' }], hangings: [{ ...at, top: 8, r: 3 }], lifts: [{ ...at, to: { x: 2, y: 4, z: 2 } }] });
  return new Realm({ place, mode: 'haven', seed: 1, heroes: [{ id: 0, cls: 'ranger', name: 'A', local: true }, { id: 1, cls: 'warrior', name: 'B', local: false }] });
};
const gear = (rarity: GearRarity, seat = 0, id = 1): News => ({ e: 'loot', l: { id, ...at, seat, what: { gear: { id, base: 'robe', rarity, tier: 1, rolls: {}, sockets: [] } } } });
const NEW: Record<string, News[]> = {
  climb: [{ e: 'climb', by: 0, ...at, tx: 1, ty: 3, tz: 3, long: 0.3 }],
  kick: [{ e: 'kick', by: 0, ...at, nx: 1, nz: 0 }],
  dash: [{ e: 'dash', by: 0, ...at, dx: 1, dz: 0 }],
  slide: [{ e: 'slide', by: 0, ...at, dx: 1, dz: 0 }],
  plunge: [{ e: 'plunge', by: 0, ...at, r: 5, high: 6 }],
  flow: [{ e: 'flow', by: 0, ...at }],
  finish: [{ e: 'finish', by: 0, id: 1, ...at, long: 0.5, duo: false }, { e: 'finish', by: 1, id: 1, ...at, long: 0.5, duo: true }],
  launch: (['shield', 'field', 'chain'] as const).map((how) => ({ e: 'launch', by: 0, from: 1, ...at, how })),
  secret: [{ e: 'secret', i: 0, by: 0 }],
  hanging: [{ e: 'hanging', i: 0, by: 0, s: 1 }, { e: 'hanging', i: 0, by: 0, s: 2 }],
  lift: [{ e: 'lift', i: 0, by: 0 }],
  loot: [...RARITIES.map((r) => gear(r)), { e: 'loot', l: { id: 9, ...at, seat: 0, what: { ember: 'pyre' } } }],
  taken: [{ e: 'taken', id: 1, by: 0 }],
  dress: [{ e: 'dress', by: 0, look: packLook({ ...plainLook('ranger'), look: { ...plainLook('ranger').look, chest: 'plate' } }) }],
  weather: (['clear', 'storm', 'ash'] as const).map((id) => ({ e: 'weather', id })),
  flip: (['plus', 'reverse', 'skip', 'wild'] as const).map((card) => ({ e: 'flip', card, long: 30 })),
  event: (['runner', 'beacon'] as const).flatMap((what) => (['begins', 'won', 'lost'] as const).map((s) => ({ e: 'event', what, s, ...at }) as News)),
};

describe('everything new has a sound', () => {
  it.each(Object.entries(NEW))('%s', (_, list) => {
    for (const n of list) {
      const cues = cuesOf(realm(), [n], 0);
      expect(cues.length, JSON.stringify(n)).toBeGreaterThan(0);
      for (const c of cues) {
        expect(RECIPES).toHaveProperty(c.id);
        for (const l of c.real?.layers ?? []) expect(NAMES, `${JSON.stringify(n)} ${l.name}`).toContain(l.name);
        // Even before a recording is there something is heard.
        expect(c.gain).toBeGreaterThan(0.1);
      }
    }
  });

  it('tells loot apart: every step up is another sound and a louder one, and a legendary one goes over everything', () => {
    const loud = RARITIES.map((r) => {
      const [c] = cuesOf(realm(), [gear(r)], 0);
      const take = SHEETS[homeOf(c!.real!.layers[0]!.name)!]!.takes[c!.real!.layers[0]!.name]!;
      return { c: c!, name: c!.real!.layers[0]!.name, gain: c!.gain * take.gain };
    });
    expect(new Set(loud.map((q) => q.name)).size).toBe(4);
    expect(loud[3]!.c).toMatchObject({ mine: true, must: true, floor: 1 });
    expect(loud[0]!.c.must).toBe(false);
    // Out of one chest one hears the best piece only, and never what belongs to somebody else.
    expect(cuesOf(realm(), [gear('common'), gear('legendary', 0, 2), gear('magic', 0, 3)], 0).map((c) => c.id)).toEqual(['findBest']);
    expect(cuesOf(realm(), [gear('legendary', 1)], 0)).toEqual([]);
  });

  it('is silent for one breath before the end of somebody, and only for whoever deals it', () => {
    const cues = cuesOf(realm(), NEW.finish!.slice(0, 1), 0);
    const breath = cues.find((c) => c.breath)!.breath!;
    const falls = cues.find((c) => c.at)!.at!;
    expect(breath[0]).toBeGreaterThan(0.1);
    expect(breath[0] + breath[1]).toBeLessThanOrEqual(falls);
    expect(falls).toBeCloseTo(0.3, 5);
    expect(cuesOf(realm(), NEW.finish!.slice(0, 1), 1).some((c) => c.breath)).toBe(false);
  });

  it('says nothing about the luck of others, and lets the own danger push everything else aside', () => {
    expect(cuesOf(realm(), [{ e: 'flow', by: 1, ...at }], 0)).toEqual([]);
    expect(cuesOf(realm(), NEW.flow!, 0)[0]).toMatchObject({ mine: true, must: true });
  });

  it('comes down harder the heavier one is', () => {
    const quake = (weight: 'light' | 'medium' | 'heavy') => {
      const r = realm();
      r.hero(0)!.dress = { ...plainLook('ranger'), weight };
      const [c] = cuesOf(r, NEW.plunge!, 0);
      return { gain: c!.gain, rate: c!.real!.layers[0]!.rate! };
    };
    expect(quake('heavy').gain).toBeGreaterThan(quake('light').gain);
    expect(quake('heavy').rate).toBeLessThan(quake('light').rate);
  });

  it('is not swallowed by the wall it hangs on', () => {
    const heard = (n: News) => cuesOf(realm(), [n], 0).every((c) => c.clear);
    for (const n of [...NEW.secret!, ...NEW.hanging!, ...NEW.lift!, gear('rare'), gear('legendary')]) expect(heard(n), n.e).toBe(true);
  });

  it('knows wood, iron and ice from stone when a boot meets them', () => {
    const wall = (b: BiomeId) => {
      const p = { ...land(b), decor: [] };
      const c = p.kind.findIndex((k, i) => k === FLOOR && p.zone[i] !== 1);
      return wallOf(p, ((c % p.w) + 0.5) * CELL, (Math.floor(c / p.w) + 0.5) * CELL, 1, 0);
    };
    expect(wall('crypts')).toBe('stone');
    expect(wall('foundry')).toBe('metal');
    expect(wall('glacier')).toBe('ice');
    const p = { ...land('crypts'), decor: [{ kind: 'trunk', x: land('crypts').start.x, y: 0, z: land('crypts').start.z, turn: 0, size: 1 }] } as unknown as Place;
    expect(wallOf(p, p.start.x + 0.6, p.start.z, 1, 0)).toBe('wood');
  });
});

describe('what one wears', () => {
  const step = (who: ClassId): Step => ({ who, id: 0, hero: true, x: 0, y: 0, z: 0, left: true, fast: 1, heavy: 0.5, scuff: false });

  it('is heard in every step: cloth, mail and plate', () => {
    const gearOf = (who: ClassId, w?: 'light' | 'medium' | 'heavy') => tread(step(who), 'stone', w)[1]!.name;
    expect([gearOf('warlock'), gearOf('warlock', 'medium'), gearOf('warlock', 'heavy')]).toEqual(['cloth-step', 'mail-step', 'plate-step']);
    expect(gearOf('warrior', 'light')).toBe('cloth-step');
    expect(gearOf('ranger', 'heavy')).toBe('plate-step');
    // The sole itself comes down lower and louder.
    const sole = (w: 'light' | 'medium' | 'heavy') => tread(step('ranger'), 'stone', w)[0]!;
    expect(sole('heavy').rate!).toBeLessThan(sole('light').rate! * 0.9);
    expect(sole('heavy').gain!).toBeGreaterThan(sole('light').gain! * 1.1);
    // As long as nothing was found everybody sounds as they always have.
    for (const c of CLASSES) expect(gearOf(c, NATIVE[c])).toBe(gearOf(c));
    for (const g of ['plate', 'mail', 'leather', 'cloth']) for (const what of ['step', 'move']) expect(NAMES).toContain(`${g}-${what}`);
  });

  it('is put on with the sound of what it is made of', () => {
    const bare = plainLook('warlock');
    const on = (more: Record<string, string>) => ({ ...bare, look: { ...bare.look, ...more } });
    expect(changed(bare, on({ chest: 'plate' }), 'warlock')).toBe('plate');
    expect(changed(bare, on({ chest: 'brigandine' }), 'warlock')).toBe('mail');
    expect(changed(bare, on({ chest: 'robe' }), 'warlock')).toBe('cloth');
    expect(changed(bare, on({ feet: 'tall' }), 'warlock')).toBe('leather');
    expect(changed(bare, on({ off: 'dagger' }), 'warlock')).toBe('steel');
    expect(wearing('warlock', bare.weight)).toBe('cloth');
    for (const g of ['plate', 'mail', 'leather', 'cloth']) expect(NAMES).toContain(`wear-${g}`);
  });
});

describe('the sky', () => {
  it('rains on what lies there, and murmurs on the roof', () => {
    expect(falls(CALM).size).toBe(0);
    const stone = falls({ weather: 'storm', open: 1, green: false });
    const leaves = falls({ weather: 'storm', open: 1, green: true });
    const inside = falls({ weather: 'storm', open: 0, green: false });
    expect(stone.get('air-rain')!.gain).toBeGreaterThan(stone.get('air-rain-leaves')!.gain);
    expect(leaves.get('air-rain-leaves')!.gain).toBeGreaterThan(leaves.get('air-rain')!.gain);
    expect([...inside.keys()]).toEqual(['air-rain-roof']);
    expect([...falls({ weather: 'ash', open: 1, green: false }).keys()]).toEqual(['air-ash']);
    for (const weather of ['storm', 'ash'] as const) for (const s of sheetsUnder({ ...CALM, weather })) expect(SHEETS).toHaveProperty(s);
  });

  it('is fetched only when it rains', () => {
    expect(sheetsFor(land('crypts'), ['ranger'], []).some((s) => s === 'storm' || s.startsWith('air-rain') || s === 'air-ash')).toBe(false);
  });

  it('strikes with thunder, and crackles before that', () => {
    const o = { hue: 'storm', r: 2.6, ...at } as unknown as Extract<News, { e: 'omen' }>['o'];
    expect(cuesOf(realm(), [{ e: 'omen', o }], 0)[0]!.real!.layers[0]!.name).toBe('stroke-soon');
    expect(cuesOf(realm(), [{ e: 'boom', ...at, r: 2.6, how: 'storm', by: -1 }], 0)[0]!.real!.layers[0]!.name).toBe('thunder-near');
  });
});

describe('the runner', () => {
  it('jingles while they run, less when they stand, and not at all when there is none', () => {
    const p = new Purse(() => 0.5);
    const foe = { id: 7, x: 0, z: 0, hp: 5 };
    const r = { fate: { now: { event: { what: 'runner', id: 7 } } }, foes: [foe] } as unknown as Realm;
    let n = 0;
    for (let t = 0; t < 10; t += 1 / 60, foe.x += 0.1) n += p.hear(r, { x: foe.x, z: 5 }, t).length;
    expect(n).toBeGreaterThan(25);
    expect(n).toBeLessThan(40);
    let still = 0;
    for (let t = 10; t < 20; t += 1 / 60) still += p.hear(r, { x: foe.x, z: 5 }, t).length;
    expect(still).toBeLessThan(12);
    expect(p.hear({ fate: { now: { event: null } }, foes: [foe] } as unknown as Realm, at, 99)).toEqual([]);
  });
});

/* ------------------------------------------------------------ sixty of them */

describe('voices', () => {
  it('take the place of what matters less, never of what matters more', () => {
    const cut: number[] = [];
    const p = new Pool(2);
    const add = (rank: number, id: number) => p.add({ end: 9, rank, cut: () => cut.push(id) });
    add(1, 1);
    add(3, 2);
    expect(p.room(0, 1)).toBe(false);
    expect(p.room(0, 2)).toBe(true);
    expect(cut).toEqual([1]);
    add(2, 3);
    expect(p.room(0, 2)).toBe(true);
    expect(cut).toEqual([1, 3]);
    add(3, 4);
    expect(p.room(0, 2)).toBe(false);
  });

  it('stay below their number in the worst of fights, and leave nothing behind', () => {
    const buffer = bench.createBuffer(1, 8000, 8000) as unknown as AudioBuffer;
    const bank = { sound: () => buffer, beam: () => buffer } as unknown as Bank;
    const takes = { has: () => true, need: () => undefined, take: () => ({ buffer, at: 0, long: 0.8, gain: 0.5 }) } as unknown as Takes;
    const fx = new Effects(ctx(), bank, takes, new Desk(ctx()));
    const before = bench.wired('gain').length;
    const cue = (i: number): Cue => ({ id: 'slam', x: (i % 9) - 4, z: (i % 7) - 3, gain: 1, floor: 0.2, rate: 1, must: i % 3 === 0, mine: i % 40 === 0, kind: null, real: { keep: 0.5, layers: [{ name: 'slam' }, { name: 'thud' }] } });
    const step = (i: number): Step => ({ who: 'bones', id: i, hero: false, x: i % 6, y: 0, z: i % 5, left: true, fast: 1, heavy: 0.4, scuff: false });
    let top = 0;
    for (let f = 0; f < 600; f++, bench.go(1 / 60)) {
      fx.cues(Array.from({ length: 12 }, (_, i) => cue(f * 12 + i)), at, 0);
      fx.steps(Array.from({ length: 6 }, (_, i) => step(i)), () => 'stone', at, 0, 0, 0.7);
      const { drawn, real, steps } = fx.living;
      expect(drawn).toBeLessThanOrEqual(MOST);
      expect(real).toBeLessThanOrEqual(MOST_REAL);
      expect(steps).toBeLessThanOrEqual(MOST_STEPS);
      top = Math.max(top, bench.sources.length);
    }
    // A few more for the moment in which those that had to go fade out.
    expect(top).toBeGreaterThan(MOST_REAL);
    expect(top).toBeLessThan((MOST + MOST_REAL + MOST_STEPS) * 2);
    bench.go(5);
    expect(bench.sources.length).toBe(0);
    expect(bench.wired('gain').length).toBe(before);
  });
});

describe('what has to be there', () => {
  it('has every new sheet, small enough, and asks for walls only where some can fall', () => {
    for (const s of ['moves', 'place', 'spoils', 'storm', 'air-rain', 'air-rain-leaves', 'air-rain-roof', 'air-ash']) expect(SHEETS).toHaveProperty(s);
    const bare = { ...land('crypts'), secrets: [], hangings: [], lifts: [] };
    expect(sheetsFor(bare, ['ranger'], [])).not.toContain('place');
    expect(sheetsFor({ ...bare, lifts: [{ ...at, to: at }] } as unknown as Place, ['ranger'], [])).toContain('place');
    expect(BiomeRegistry.crypts.open).toBe(false);
  });
});
