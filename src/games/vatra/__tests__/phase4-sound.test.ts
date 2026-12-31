import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Step } from '../animation/steps';
import { AIR, heard } from '../audio/air';
import { BEDS, type BedId } from '../audio/beds';
import { cuesOf } from '../audio/cues';
import { Pool } from '../audio/crowd';
import { FEET, GEAR, loudOf, OTHERS, tread } from '../audio/feet';
import { MADE, REAL, SWISH } from '../audio/real';
import { hears, SURFACES, surfaceAt } from '../audio/surface';
import { homeOf, MARK, SHEETS, sheetsFor, shiftOf, Takes, type Sheet } from '../audio/takes';
import { Throats, voicesOf } from '../audio/throats';
import { haven } from '../hideout/haven';
import { FEEL } from '../maps/feel';
import { CLASSES } from '../player/classes';
import { KINDS } from '../realm/kinds';
import { Realm } from '../realm/realm';
import type { Foe, News } from '../realm/types';
import { dig } from '../world/dig';
import { cellAt, floorAt } from '../world/ground';
import { waterAt } from '../world/nature';
import { BIOMES, CELL, FLOOR, PIT, VOID, type BiomeId, type Place } from '../world/plan';
import { wholeAt } from '../world/soil';
import { yard } from './gym';

const NAMES = new Set(Object.values(SHEETS).flatMap((s) => Object.keys(s.takes)));
const DIR = 'public/vatra/sound';

/** How often each ground is met in a land. */
function walked(p: Place): Map<string, number> {
  const out = new Map<string, number>();
  for (let k = 0; k < p.d; k++)
    for (let i = 0; i < p.w; i++) {
      if (p.kind[k * p.w + i] === VOID || p.kind[k * p.w + i] === PIT) continue;
      for (const [a, b] of [[0.3, 0.4], [0.7, 0.6]] as const) {
        const [x, z] = [(i + a) * CELL, (k + b) * CELL];
        if (cellAt(p, x, z) < 0) continue;
        const s = surfaceAt(p, x, z);
        out.set(s, (out.get(s) ?? 0) + 1);
      }
    }
  return out;
}
const land = (biome: BiomeId): Place => dig({ biome, seed: 5, tier: 2 } as Parameters<typeof dig>[0]);

describe('the ground under a point', () => {
  it('belongs to the land', () => {
    const most = (biome: BiomeId): string => [...walked(land(biome))].sort((a, b) => b[1] - a[1])[0]![0];
    expect(most('crypts')).toBe('stone');
    expect(most('foundry')).toBe('metal');
    expect(most('ashwood')).toBe('leaves');
    expect(most('fungal')).toBe('soft');
    expect(most('coast')).toBe('sand');
    expect(most('dunes')).toBe('sand');
    expect(most('glacier')).toBe('snow');
    for (const b of BIOMES) for (const s of walked(land(b)).keys()) expect(SURFACES).toContain(s);
    expect(surfaceAt(haven(), 37, 36)).toBe('stone');
  });

  it('is water in water, wet beside it, and ice where the ice is', () => {
    const p = land('canals');
    const seen = walked(p);
    expect(seen.get('water') ?? 0).toBeGreaterThan(5);
    expect(seen.get('wet') ?? 0).toBeGreaterThan(5);
    const w = p.water.find((q) => waterAt(p, q.x, q.y, q.z))!;
    expect(surfaceAt(p, w.x, w.z)).toBe('water');
    const g = land('glacier');
    const ice = g.ice.find((q) => cellAt(g, q.x, q.z) >= 0)!;
    expect(surfaceAt(g, ice.x, ice.z)).toBe('ice');
  });

  it('is slabs where slabs lie, and what the fight has left on it goes before that', () => {
    const p = land('jungle');
    for (let k = 0, n = 0; k < p.d && n < 40; k++)
      for (let i = 0; i < p.w; i++) {
        const [x, z] = [(i + 0.5) * CELL, (k + 0.5) * CELL];
        if (p.kind[k * p.w + i] !== FLOOR || cellAt(p, x, z) < 0 || waterAt(p, x, 0, z) || p.water.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r || q.w) + 1)) continue;
        n++;
        const s = surfaceAt(p, x, z);
        expect(s === 'stone' || s === 'wood', `${x} ${z} ${s}`).toBe(wholeAt(p, x, z) >= 0.5 || s === 'wood');
      }
    const q = yard();
    const zone = (kind: 'water' | 'cold' | 'oil') => [{ kind, x: 60, y: 0, z: 80, r: 3 }];
    expect(surfaceAt(q, 60, 80)).toBe('stone');
    expect(surfaceAt(q, 60, 80, zone('water'))).toBe('water');
    expect(surfaceAt(q, 60, 80, zone('cold'))).toBe('ice');
    expect(surfaceAt(q, 60, 80, zone('oil'))).toBe('wet');
    expect(surfaceAt(q, 90, 80, zone('water'))).toBe('stone');
    // In the rock there is something too: nobody stands there, but nothing breaks.
    expect(SURFACES).toContain(surfaceAt(q, -50, -50));
  });
});

describe('walls', () => {
  it('dull what is behind them, and where there is no floor at all nothing hangs', () => {
    const p = yard();
    const ear = { x: 60, y: 1.6, z: 80 };
    expect(hears(p, ear, 66, 80)).toBe(true);
    // In the rock, over a pit and far outside there is no floor to stand on.
    const bare = [[-50, -50], [2, 2], [1e6, 0]] as const;
    expect(bare.some(([x, z]) => !Number.isFinite(floorAt(p, x, z)))).toBe(true);
    for (const [x, z] of bare) expect(typeof hears(p, ear, x, z)).toBe('boolean');
    const c = land('crypts');
    const at = { x: c.start.x, y: c.start.y + 1.6, z: c.start.z };
    let behind = 0;
    for (let k = 0; k < c.d; k++) for (let i = 0; i < c.w; i++) if (!hears(c, at, (i + 0.5) * CELL, (k + 0.5) * CELL)) behind++;
    expect(behind).toBeGreaterThan(0);
  });
});

const step = (more: Partial<Step>): Step => ({ who: 'warrior', id: 0, hero: true, x: 0, y: 0, z: 0, left: true, fast: 0, heavy: 0.4, scuff: false, ...more });

describe('steps', () => {
  it('there are enough of them for every ground, at every pace', () => {
    for (const s of SURFACES) {
      for (const [how, least] of [['walk', 5], ['run', 5], ['heavy', 5], ['scuff', 3], ['land', 2]] as const) {
        const sheet = SHEETS[homeOf(`${s}-${how}`)!];
        expect(sheet?.takes[`${s}-${how}`]?.at.length ?? 0, `${s}-${how}`).toBeGreaterThanOrEqual(least);
      }
    }
  });

  it('a man walks, runs and turns on what is there, and what he wears is heard after it, softer', () => {
    expect(tread(step({}), 'stone').map((l) => l.name)).toEqual(['stone-walk', 'plate-step']);
    expect(tread(step({ fast: 1 }), 'snow')[0]!.name).toBe('snow-run');
    expect(tread(step({ scuff: true }), 'sand')[0]!.name).toBe('sand-scuff');
    expect(tread(step({ who: 'ranger' }), 'stone')[1]!.name).toBe('leather-step');
    expect(tread(step({ who: 'warlock' }), 'stone')[1]!.name).toBe('cloth-step');
    for (const c of CLASSES) {
      const [foot, gear] = tread(step({ who: c, fast: 1 }), 'stone');
      expect(gear!.name).toBe(`${GEAR[c]}-step`);
      expect(gear!.gain!).toBeLessThan(foot!.gain!);
    }
    // Running is louder than walking.
    expect(tread(step({ fast: 1 }), 'stone')[0]!.gain!).toBeGreaterThan(tread(step({}), 'stone')[0]!.gain!);
  });

  it('the slider: silent at 0, as made at the default, clearly louder at 1', () => {
    expect(loudOf(0)).toBe(0);
    expect(loudOf(FEEL.steps)).toBeCloseTo(1, 5);
    expect(20 * Math.log10(loudOf(1))).toBeGreaterThan(5);
    expect(20 * Math.log10(loudOf(0.35))).toBeLessThan(-9);
  });

  it('a walk is nearly as loud as a run, and somebody six metres away is not lost', () => {
    const db = (a: number, b: number): number => 20 * Math.log10(a / b);
    const at = (fast: number, who: Step['who'], heavy: number): number => tread(step({ who, fast, heavy }), 'stone')[0]!.gain!;
    expect(db(at(1, 'warlock', 0.4), at(0.2, 'warlock', 0.4))).toBeGreaterThan(0);
    expect(db(at(1, 'warlock', 0.4), at(0.2, 'warlock', 0.4))).toBeLessThan(1);
    expect(at(0.2, 'warlock', 0.4) / at(0.2, 'warrior', 0.52)).toBeGreaterThan(0.9);
    // One alone at six metres: at most five decibels under what it is right beside one.
    expect(db(OTHERS.foe / (1 + 36 / OTHERS.half), OTHERS.foe)).toBeGreaterThan(-5);
  });

  it('every kind has feet of its own, all of them recorded, and whoever floats has none', () => {
    for (const kind of KINDS) {
      if (kind === 'dummy') continue;
      const layers = tread(step({ who: kind, hero: false, heavy: 0.4 }), 'stone');
      if (FEET[kind] === 'none') expect(layers).toEqual([]);
      else expect(layers.length, kind).toBeGreaterThan(0);
      for (const l of layers) expect(NAMES, `${kind} ${l.name}`).toContain(l.name);
    }
    expect(FEET.wisp).toBe('none');
    expect(FEET.bat).toBe('wing');
    expect(FEET.stag).toBe('hoof');
    expect(FEET.spider).toBe('legs');
    expect(tread(step({ who: 'ogre', hero: false, heavy: 1 }), 'gravel').map((l) => l.name)).toContain('gravel-heavy');
  });
});

/** An AudioBuffer as far as anybody looks into it. */
const buffer = (long: number, at: number, rate = 32000): AudioBuffer => {
  const d = new Float32Array(Math.round(long * rate));
  for (let i = -160; i <= 160; i++) d[Math.round((MARK + at) * rate) + i] = 0.5 * Math.cos(i * 0.6) * Math.exp(-((i / 60) ** 2));
  return { duration: long, sampleRate: rate, length: d.length, getChannelData: () => d } as unknown as AudioBuffer;
};
const FAKE: Record<string, Sheet> = {
  one: { file: 'one.aa.mp3', long: 3, takes: { tick: { gain: 0.5, at: [[0.3, 0.2], [0.6, 0.2], [0.9, 0.2], [1.2, 0.2]] }, tock: { gain: 1, at: [[1.5, 0.3], [2, 0.3]] }, lone: { gain: 1, at: [[2.5, 0.2]] } } },
  two: { file: 'two.bb.mp3', long: 1, takes: { boom: { gain: 1, at: [[0.3, 0.5]] } } },
};
const settled = (): Promise<void> => new Promise((done) => setTimeout(done, 20));

describe('the recordings', () => {
  it('come only when somebody asks, one time, and until then there is nothing', async () => {
    const asked: string[] = [];
    const t = new Takes(async (file) => (asked.push(file), buffer(3, 0)), FAKE);
    expect(t.take('tick')).toBeNull();
    expect(asked).toEqual([]);
    t.need(['one']);
    t.need(['one', 'nothing of the kind']);
    await settled();
    expect(asked).toEqual(['one.aa.mp3']);
    expect(t.has('tick')).toBe(true);
    expect(t.has('boom')).toBe(false);
    expect(t.take('boom')).toBeNull();
    expect(t.take('unheard of')).toBeNull();
    expect(t.take('tick')).toMatchObject({ long: 0.2, gain: 0.5 });
  });

  it('never give the same take twice running', async () => {
    const t = new Takes(async () => buffer(3, 0), FAKE);
    t.need(['one']);
    await settled();
    for (const name of ['tick', 'tock']) {
      let last = -1;
      const seen = new Set<number>();
      for (let i = 0; i < 200; i++) {
        const { at } = t.take(name)!;
        expect(at).not.toBe(last);
        seen.add((last = at));
      }
      expect(seen.size).toBe(FAKE.one!.takes[name]!.at.length);
    }
    expect(t.take('lone')!.at).toBeCloseTo(2.5);
  });

  it('a sheet that does not come or cannot be read is no error, and it is asked for again later', async () => {
    let tries = 0;
    let now = 0;
    const t = new Takes(async () => {
      if (++tries === 1) throw new Error('no line');
      return buffer(3, 0);
    }, FAKE, () => now);
    t.need(['one']);
    await settled();
    expect(t.take('tick')).toBeNull();
    t.need(['one']);
    await settled();
    expect(tries).toBe(1);
    now = 60;
    t.need(['one']);
    await settled();
    expect(t.take('tick')).not.toBeNull();
  });

  it('finds out by the mark how far a decoder has shifted everything', async () => {
    expect(shiftOf(buffer(3, 0.034))).toBeCloseTo(0.034, 3);
    expect(shiftOf(buffer(3, 0))).toBeCloseTo(0, 3);
    // Silence: that is not one of ours.
    expect(shiftOf({ duration: 3, sampleRate: 32000, length: 96000, getChannelData: () => new Float32Array(96000) } as unknown as AudioBuffer)).toBeNull();
    const t = new Takes(async () => buffer(3, 0.034), FAKE);
    t.need(['one']);
    await settled();
    expect(t.take('lone')!.at).toBeCloseTo(2.534, 3);
  });

  it('lie where the list says, are small, and nothing else lies there', () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.mp3'));
    expect(files.sort()).toEqual(Object.values(SHEETS).map((s) => s.file).sort());
    const bytes = files.reduce((n, f) => n + statSync(`${DIR}/${f}`).size, 0);
    expect(bytes).toBeLessThan(6.9 * 1024 * 1024);
    expect(existsSync(`${DIR}/CREDITS.txt`)).toBe(true);
    for (const [id, s] of Object.entries(SHEETS)) {
      let end = MARK;
      for (const [name, { at, gain }] of Object.entries(s.takes)) {
        expect(gain, name).toBeGreaterThan(0);
        expect(at.length, name).toBeGreaterThan(0);
        for (const [from, long] of at) {
          // Silence between any two, so that nobody hears the neighbour.
          expect(from, `${id} ${name}`).toBeGreaterThanOrEqual(end + 0.03);
          end = from + long;
        }
      }
      expect(s.long).toBeGreaterThan(end);
    }
    // Two sheets do not have a sound of the same name.
    expect(NAMES.size).toBe(Object.values(SHEETS).reduce((n, s) => n + Object.keys(s.takes).length, 0));
  });
});

describe('what stands for what', () => {
  const all = (list: readonly { name: string }[]): void => list.forEach((l) => expect(NAMES).toContain(l.name));
  it('whatever has a recording has one that exists', () => {
    for (const r of Object.values(REAL)) all(r.layers);
    for (const r of Object.values(SWISH)) all(r.layers);
    for (const kind of KINDS) expect(NAMES, kind).toContain(`hit-${MADE[kind]}`);
    for (const gear of ['plate', 'leather', 'cloth']) expect(NAMES).toContain(`${gear}-move`);
  });

  const realm = (): Realm => new Realm({ place: yard(), mode: 'haven', seed: 1, heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }] });
  it('a blow sounds of what it meets, the synthesized sound stays under it, and a landing sounds of the ground', () => {
    const r = realm();
    const { x, z } = r.place.start;
    const real = (list: News[]) => cuesOf(r, list, 0).map((c) => c.real?.layers[0]?.name);
    const hit = (kind: Foe['kind']): string | undefined => {
      const f = r.spawn(kind, x + 2, 0, z)!;
      return real([{ e: 'hit', x: f.x, y: 1, z: f.z, n: 5, by: 0, how: 'hit', id: f.id }])[0];
    };
    expect(hit('bones')).toBe('hit-bone');
    expect(hit('sentinel')).toBe('hit-stone');
    expect(hit('husk')).toBe('hit-flesh');
    expect(real([{ e: 'swing', by: 0, x, y: 0, z, yaw: 0, reach: 2, half: 1, heavy: false, swing: 0 }])).toEqual(['whoosh-heavy']);
    expect(real([{ e: 'land', by: 0, x, y: 0, z, speed: 9 }])).toEqual(['stone-land']);
    expect(real([{ e: 'roll', by: 0, x, y: 0, z, dx: 1, dz: 0 }])).toEqual(['roll-hard']);
    expect(real([{ e: 'block', id: 1, x, y: 1, z, dx: 1, dz: 0, down: false }])).toEqual(['shield']);
    // Whoever falls still has the synthesized sound as well: it is heard alone while the recording is not there.
    expect(cuesOf(r, [{ e: 'hit', x, y: 1, z, n: 5, by: 0, how: 'crit', id: 1 }], 0)[0]).toMatchObject({ id: 'crit' });
  });
});

describe('voices', () => {
  it('every kind has one of its own: it notices, it winds up, it is hurt, it dies', () => {
    for (const kind of KINDS) {
      if (kind === 'dummy') continue;
      for (const [say, least] of [['alert', 1], ['wind', 2], ['hurt', 2], ['die', 2], ['idle', 1]] as const) {
        const name = `${kind}-${say}`;
        expect(homeOf(name), name).toBe(`voice-${kind}`);
        expect(SHEETS[`voice-${kind}`]!.takes[name]!.at.length, name).toBeGreaterThanOrEqual(least);
      }
    }
    for (const n of voicesOf('hound')) expect(NAMES).toContain(n);
  });

  const foe = (id: number, kind: Foe['kind'], x: number, more: Partial<Foe> = {}): Foe => ({ id, kind, x, y: 0, z: 0, act: 'walk', t: 0, long: 1, mode: 0, elite: false, ...more }) as Foe;
  const me = { x: 0, z: 0 };
  it('are heard when something happens, and never all at once', () => {
    const t = new Throats(() => 0.3);
    const pack = Array.from({ length: 30 }, (_, i) => foe(i, 'hound', 3 + i * 0.3, { act: 'sleep' }));
    expect(t.hear(pack, [], me, 0)).toEqual([]);
    for (const f of pack) f.act = 'walk';
    const woke = t.hear(pack, [], me, 0.1).filter((s) => s.name === 'hound-alert');
    expect(woke.length).toBeGreaterThan(0);
    expect(woke.length).toBeLessThanOrEqual(2);
    // The nearest ones.
    expect(Math.max(...woke.map((s) => s.x))).toBeLessThan(5);
    const hits = pack.map((f): News => ({ e: 'hit', x: f.x, y: 0, z: 0, n: 5, by: 0, how: 'hit', id: f.id }));
    expect(t.hear(pack, hits, me, 3).filter((s) => s.name === 'hound-hurt').length).toBeLessThanOrEqual(2);
    const dead = pack.map((f): News => ({ e: 'die', id: f.id, kind: 'hound', x: f.x, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, elite: false, by: 0 }));
    expect(t.hear([], dead, me, 6).filter((s) => s.name === 'hound-die').length).toBeLessThanOrEqual(2);
    // Twenty seconds of a crowd that only stands there: now and then somebody growls.
    const u = new Throats(() => 0.3);
    let n = 0;
    for (let s = 0; s < 20; s += 1 / 60) n += u.hear(pack, [], me, s).length;
    expect(n).toBeGreaterThan(3);
    expect(n).toBeLessThan(24);
  });

  it('a rush in every single picture breaks nothing, and stays few', () => {
    const t = new Throats();
    const pack = Array.from({ length: 24 }, (_, i) => foe(i, (['hound', 'knight', 'ringer'] as const)[i % 3]!, 2 + i * 0.4));
    let n = 0;
    for (let i = 0; i < 120; i++) {
      for (const f of pack) Object.assign(f, { act: i % 2 ? 'hit' : 'sleep', mode: i % 3 });
      const news = pack.flatMap((f): News[] => [{ e: 'wind', id: f.id }, { e: 'hit', x: f.x, y: 0, z: 0, n: 5, by: 0, how: 'hit', id: f.id }, { e: 'die', id: 900 + f.id, kind: f.kind, x: f.x, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, elite: false, by: 0 }]);
      n += t.hear(pack, news, me, i / 60).filter((s) => /-(alert|wind|hurt|die)$/.test(s.name)).length;
    }
    expect(n).toBeGreaterThan(4);
    expect(n).toBeLessThan(90);
  });

  it('what it does has a sound of its own: a howl, a bell, a chain, a run', () => {
    const says = (kind: Foe['kind'], mode: number, act: Foe['act']): string[] => {
      const t = new Throats(() => 0.3);
      const f = foe(1, kind, 4);
      t.hear([f], [], me, 0);
      Object.assign(f, { act, mode, t: 0.02, long: 1 });
      return t.hear([f], act === 'wind' ? [{ e: 'wind', id: 1 }] : [], me, 1).map((s) => s.name);
    };
    expect(says('hound', 2, 'wind')).toContain('hound-howl');
    expect(says('hound', 1, 'wind')).toContain('hound-wind');
    expect(says('ringer', 1, 'hit')).toContain('bell');
    expect(says('drowned', 1, 'hit')).toContain('chain');
    expect(says('scarab', 0, 'dash')).toContain('rolling');
    expect(says('serpent', 3, 'dive')).toContain('burrow');
    expect(says('wisp', 1, 'hit')).toContain('blink');
    for (const kind of KINDS) if (kind !== 'dummy') for (const n of voicesOf(kind)) expect(NAMES, `${kind} ${n}`).toContain(n);
  });

  it('only of whoever is there is anything fetched, and the feet and the ground before the voices', () => {
    const list = sheetsFor(land('jungle'), ['ranger'], ['hound', 'puff']);
    expect(list).toContain('voice-hound');
    expect(list).not.toContain('voice-ogre');
    expect(list[0]).toMatch(/^steps-/);
    expect(list.indexOf('blows')).toBeLessThan(list.indexOf('voice-hound'));
    for (const s of list) expect(SHEETS, s).toHaveProperty(s);
    // What a land needs before anybody is met is light.
    const all = sheetsFor(land('jungle'), ['ranger'], []);
    const size = (l: string[]) => l.reduce((n, s) => n + statSync(`${DIR}/${SHEETS[s]!.file}`).size, 0);
    // Climbing and loot come after everything else, so they hold nothing up.
    const late = ['moves', 'spoils', 'place'];
    expect(size(all.filter((s) => !late.includes(s)))).toBeLessThan(2.2 * 1024 * 1024);
    expect(all.slice(all.findIndex((s) => late.includes(s))).every((s) => late.includes(s))).toBe(true);
    expect(size(all)).toBeLessThan(3 * 1024 * 1024);
  });
});

describe('limits and surroundings', () => {
  it('so many at once and no more, and room is made as they end', () => {
    const f = new Pool(3);
    const enter = (now: number, long: number, rank = 1): boolean => f.room(now, rank) && (f.add({ end: now + long, rank, cut: () => undefined }), true);
    expect([enter(0, 1), enter(0, 1), enter(0, 0.2)]).toEqual([true, true, true]);
    expect(enter(0.1, 1)).toBe(false);
    expect(enter(0.25, 1)).toBe(true);
    // Whoever must be heard comes in, and somebody else goes for it.
    expect(enter(0.3, 1, 2)).toBe(true);
    expect(f.size).toBe(3);
  });

  it('every bed has something real beside it, softer than any step', () => {
    for (const id of Object.keys(BEDS) as BedId[]) {
      const air = AIR[id];
      expect(air.loops.length + air.drops.length, id).toBeGreaterThan(0);
      for (const l of air.loops) expect(NAMES, `${id} ${l.name}`).toContain(l.name);
      for (const d of air.drops) {
        expect(NAMES, `${id} ${d.name}`).toContain(d.name);
        expect(d.every[1]).toBeGreaterThan(d.every[0]);
      }
    }
    expect([...heard('crypt', 'pines', 0.5).keys()].length).toBeGreaterThan(1);
    expect(heard(null).size).toBe(0);
  });
});
