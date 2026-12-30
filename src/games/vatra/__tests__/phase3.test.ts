import { BufferGeometry, Vector2, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { TIERS } from '../../../perf/tiers';
import { Mixer, QUICKEST, SLOWEST } from '../animation/mixer';
import { row } from '../animation/pack';
import { Spring as Soft } from '../animation/springs';
import { KINDS, kindsOfSlot, spaceOf } from '../art/assetManifest';
import { Spring, TURN } from '../camera/spring';
import { MOST_FOES } from '../config/caps';
import { use, type Stand } from '../items/economy';
import { gains, ITEM_IDS, LIMITS, total, type Satchel } from '../items/items';
import { BUDGET } from '../items/procChain';
import { stone } from '../maps/waystones';
import { MODULES, type ModuleId } from '../modes/modules';
import { onward, stoneAt } from '../modes/onward';
import { freshRun, setOut, type Run } from '../modes/run';
import { SEALS, type SealId } from '../modes/seals';
import { Follow } from '../network/interpolate';
import { HALE, helpers, RAISE, waits } from '../network/revive';
import { forge } from '../progression/forge';
import { rewardsDue } from '../progression/rewards';
import { packLedger, unpackLedger } from '../progression/store';
import { Realm, type Seat } from '../realm/realm';
import { IDLE } from '../realm/types';
import { CameraMask, viewOf } from '../rendering/cameraMask';
import { Scenery, type Tools } from '../rendering/scenery';
import { drain } from '../rendering/slices';
import { features, GRADES } from '../rendering/tiers';
import { LOOKS, type Slot } from '../stage/looks';
import { cut } from '../stage/relief';
import { dig } from '../world/dig';
import { floorAt, wallAt } from '../world/ground';
import { BIOMES, type BiomeId } from '../world/plan';
import { reliefOf } from '../world/reliefCraft';
import { contrast, CONTRAST, WorldChunkStreamer } from '../world/streamer';
import { reach } from '../world/ways';
import { calm, DT, make, run } from './act';
import { PACE } from './pace';

/**
 * The whole of phase 3 at a glance, in the five groups of its specification. Every part has its own tests beside this one
 * (phase3-render, -relief, -animation, -items, -modes, -forge, -net ...); here they only have to fit together.
 */

/* ------------------------------------------------------------ 1. pictures, colours, tiers */

describe('1. pictures and tiers', () => {
  it('has something for every surface of every land, even when no file is there', () => {
    for (const land of BIOMES)
      for (const slot of Object.keys(LOOKS[land].skins) as Slot[]) {
        const { set, plain } = LOOKS[land].skins[slot]!;
        // What grows brings its own.
        if (set === '' && !plain) continue;
        expect(kindsOfSlot(land, slot), `${land} ${slot}`).toBeTruthy();
        // Without files: a recipe for drawing it, or the stone the shader makes by itself. Never a path to nothing.
        const bare = kindsOfSlot(land, slot, 2, () => false);
        expect(JSON.stringify(bare), `${land} ${slot} without files`).not.toMatch(/\.(webp|png|jpg|ktx2)/);
      }
  });
  it('reads colours as colours and everything else as numbers', () => {
    expect(KINDS.filter((k) => spaceOf(k) === 'srgb')).toEqual(['albedo', 'emissive']);
  });
  it('gives ultra everything and lite nothing that is dear, and never more to a weaker machine', () => {
    expect(features('ultra')).toMatchObject({ depthful: true, occlusion: 'full', shadows: 4096, mirrors: true, shafts: true, bloom: true, post: true, liquids: 'full', decals: 'full' });
    expect(features('lite')).toMatchObject({ depthful: false, occlusion: 'none', shadows: 0, mirrors: false, shafts: false, bloom: false, post: false, liquids: 'plain', decals: 'none' });
    for (const k of ['tex', 'lamps', 'shadow', 'taps', 'ao', 'far', 'pool', 'much', 'air', 'waves'] as const) {
      const row = TIERS.map((t) => GRADES[t][k]);
      const up = GRADES.lite[k] <= GRADES.ultra[k] ? row : [...row].reverse();
      expect([...up].sort((a, b) => a - b), k).toEqual(TIERS[0] === 'lite' ? up : [...up].reverse());
    }
  });
});

/* ------------------------------------------------------------ 2. one world, two cameras */

describe('2. the two cameras', () => {
  const uniforms = () => ({ uIso: { value: 1 }, uIsoMaskWeight: { value: 1 }, uCutawayAlpha: { value: 0 }, uVoid: { value: new Vector3() } });
  it('goes over in about 0.42 seconds, never too far, and everything else goes with it', () => {
    const [eye, u] = [new Spring(1), uniforms()];
    const mask = new CameraMask(u, GRADES.ultra.far);
    let last = { above: 1, mask: 1, roof: 0 };
    let t = 0;
    for (; eye.x > 0.02; t += 1 / 120) {
      mask.follow(eye.step(0, 1 / 120));
      const now = { above: eye.x, mask: u.uIsoMaskWeight.value, roof: u.uCutawayAlpha.value };
      expect(now.above).toBeLessThanOrEqual(last.above);
      expect(now.above).toBeGreaterThanOrEqual(0);
      expect(now.mask).toBeLessThanOrEqual(last.mask);
      expect(now.roof).toBeGreaterThanOrEqual(last.roof);
      // Nothing snaps: no picture is more than a tenth of the way from the one before.
      expect(Math.abs(now.mask - last.mask)).toBeLessThan(0.12);
      expect(Math.abs(now.roof - last.roof)).toBeLessThan(0.12);
      last = now;
    }
    expect(t).toBeGreaterThan(TURN * 0.7);
    expect(t).toBeLessThan(TURN * 1.1);
    expect(viewOf(0, 60)).toMatchObject({ mask: 0, cutaway: 1, ring: 0, reticle: 1 });
    expect(viewOf(1, 60)).toMatchObject({ mask: 1, cutaway: 0, ring: 1, reticle: 0 });
  });
});

/* ------------------------------------------------------------ 3. relief */

describe('3. ground and walls', () => {
  const lands: BiomeId[] = ['crypts', 'jungle', 'dunes'];
  const places = lands.map((biome, i) => dig({ biome, tier: 3, seed: 40 + i }));
  it('are cut into triangles that are sound, with light in their corners', () => {
    const [a, b, c, n, m] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (const [i, p] of places.entries()) {
      let [all, thin, bad] = [0, 0, 0];
      let [dark, light] = [255, 0];
      for (const mass of drain(cut(p, 2)).all.values()) {
        const g: BufferGeometry = mass.geometry();
        const [pos, nor, mix, idx] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('aMix'), g.index!];
        for (let k = 0; k < pos.count; k++) {
          expect(Number.isFinite(pos.getX(k) + pos.getY(k) + pos.getZ(k))).toBe(true);
          if (Math.abs(Math.hypot(nor.getX(k), nor.getY(k), nor.getZ(k)) - 1) > 0.08) bad++;
          const ao = (mix.array as Uint8Array)[k * 4]!;
          [dark, light] = [Math.min(dark, ao), Math.max(light, ao)];
        }
        for (let k = 0; k < idx.count; k += 3) {
          a.fromBufferAttribute(pos, idx.getX(k));
          b.fromBufferAttribute(pos, idx.getX(k + 1));
          c.fromBufferAttribute(pos, idx.getX(k + 2));
          all++;
          if (n.copy(b).sub(a).cross(m.copy(c).sub(a)).length() < 1e-7) thin++;
        }
        g.dispose();
      }
      expect(all, lands[i]).toBeGreaterThan(10_000);
      expect(bad, `${lands[i]}: normals that are not one long`).toBe(0);
      expect(thin / all, `${lands[i]}: triangles without a face`).toBeLessThan(0.002);
      expect(dark, `${lands[i]}: dark corners`).toBeLessThan(150);
      expect(light, `${lands[i]}: open corners`).toBeGreaterThan(220);
    }
  });
  it('are not flat, and one gets from the start to the master with room on both sides', () => {
    for (const p of places) {
      const r = reliefOf(p);
      const lifts = [...r.lift].filter((_, i) => r.wall[i]! > 0.5 && r.pit[i]! > 0.5);
      expect(Math.max(...lifts) - Math.min(...lifts)).toBeGreaterThan(0.08);
      const from = reach(p, p.start.x, p.start.z);
      expect(from.has(p.boss!.x, p.boss!.z)).toBe(true);
      expect(wallAt(p, p.start.x, p.start.z)).toBeGreaterThan(0.9);
      expect(Number.isFinite(floorAt(p, p.boss!.x, p.boss!.z))).toBe(true);
    }
  });
});

/* ------------------------------------------------------------ 4. movement */

describe('4. bodies', () => {
  it('cross from one movement to the next with weights that are 1 together', () => {
    const [mix, a, b] = [new Mixer(), row(), row().fill(1)];
    mix.step(0, a, DT);
    let t = 0;
    for (mix.step(1, b, DT); mix.weight < 1; t += DT) {
      expect(mix.weight + mix.rest).toBeCloseTo(1, 9);
      mix.step(1, b, DT);
    }
    expect(t).toBeGreaterThan(QUICKEST - 3 * DT);
    expect(t).toBeLessThan(SLOWEST + DT);
    expect(mix.now[8]).toBeCloseTo(1, 5);
  });
  it('have springs that come to rest without swinging past', () => {
    for (const dt of [1 / 240, 1 / 60, 1 / 20]) {
      const s = new Soft(0);
      for (let t = 0; t < 1; t += dt) expect(s.step(1, 12, dt)).toBeLessThanOrEqual(1 + 1e-9);
      expect(s.x).toBeGreaterThan(0.999);
    }
  });
});

/* ------------------------------------------------------------ 5. a run */

const seats = (n: number): Seat[] => Array.from({ length: n }, (_, id) => ({ id, cls: (['warrior', 'ranger', 'weaver', 'cleric'] as const)[id]!, name: `P${id}`, local: id === 0 }));
const begin = (r: Run, friends: number): Realm => new Realm({ stone: stoneAt(r), run: r, heroes: seats(friends), seed: 5, mode: 'depths' });
const start = (module: ModuleId, seals: SealId[], friends: number): Realm => begin(setOut(freshRun(module, stone(12, 2), seals), seats(friends).map((s) => ({ seat: s.id, levels: {} }))), friends);

describe('5. the endless way', () => {
  it('is the same for everybody, shows all fourteen lands, and neighbours look nothing alike', () => {
    const [a, b] = [new WorldChunkStreamer(77), new WorldChunkStreamer(77)];
    for (let n = 39; n >= 0; n--) expect(a.leg(n)).toEqual(b.leg(n));
    expect(new Set(Array.from({ length: 14 }, (_, n) => a.leg(n).biome)).size).toBe(14);
    for (let n = 1; n < 40; n++) expect(contrast(a.leg(n - 1).biome, a.leg(n).biome)).toBeGreaterThanOrEqual(CONTRAST);
  });
  it('keeps two lands at a time, and each gives back all it had, once', () => {
    const held = new Map<BiomeId, number>();
    const store = { hold: (l: readonly BiomeId[], by: number) => l.forEach((b) => held.set(b, (held.get(b) ?? 0) + by)) };
    const tools = { store, paint: { drop: () => undefined }, uniforms: { v: { value: new Vector2() }, w: { value: new Vector4() } } } as unknown as Tools;
    const way = new WorldChunkStreamer(5);
    const here = new Map<number, { s: Scenery; gone: number }>();
    for (let n = 0; n < 30; n++) {
      const [low, high] = way.kept(n);
      for (let k = low; k <= high; k++)
        if (!here.has(k)) {
          const one = { s: new Scenery({ biome: way.leg(k).biome, from: way.leg(k).from } as never, 1, tools), gone: 0 };
          (one.s as unknown as { things: { dispose(): void }[] }).things.push({ dispose: () => void one.gone++ });
          here.set(k, one);
        }
      for (const [k, one] of here)
        if (k < low || k > high) {
          one.s.dispose();
          one.s.dispose();
          expect(one.gone).toBe(1);
          here.delete(k);
        }
      expect(here.size).toBe(2);
      expect([...held.values()].filter((v) => v > 0).length).toBeLessThanOrEqual(3);
      expect(Math.min(...held.values())).toBeGreaterThanOrEqual(0);
    }
    for (const one of here.values()) one.s.dispose();
    expect([...held.values()].every((v) => v === 0)).toBe(true);
  });
});

describe('5. items', () => {
  it('stack without an end, and never past what the machine and the rules can take', () => {
    for (const id of ITEM_IDS) {
      const [one, many] = [gains({ [id]: 1 }), gains({ [id]: 500 })];
      for (const g of [one, many]) for (const v of Object.values(g)) if (typeof v === 'number') expect(Number.isFinite(v), id).toBe(true);
      expect(many.haste).toBeLessThanOrEqual(LIMITS.haste);
      expect(many.speed).toBeLessThanOrEqual(LIMITS.speed);
      expect(many.dmg).toBeGreaterThanOrEqual(one.dmg);
    }
  });
  it('set each other off, but none of them twice in one chain: a step always ends', () => {
    const r = make();
    for (const id of ITEM_IDS) r.items[id] = 40;
    (r as unknown as { rnd(): number }).rnd = () => 0;
    for (let i = 0; i < 60; i++) calm(r, 'bones', 21 + (i % 8), 18 + Math.floor(i / 8) * 0.8, 400);
    run(r, DT);
    const from = performance.now();
    for (let n = 0; n < 40; n++) {
      const f = r.foes.find((q) => q.hp > 0);
      if (f) r.harm(f, 50, r.heroes[0]!, {});
      run(r, DT);
    }
    expect(performance.now() - from).toBeLessThan(8000 * PACE);
    expect(Object.keys(r.chains.fired).length).toBeGreaterThan(6);
    expect(r.chains.most.blows).toBeLessThanOrEqual(BUDGET.step);
  });
  it('go into a printer and come out as something else, one for one', () => {
    const r = make();
    const h = r.heroes[0]!;
    Object.assign(r.items, { spurs: 3 } satisfies Satchel);
    r.fixtures.push({ kind: 'printer', x: h.x + 1, y: h.y, z: h.z, turn: 0, size: 0, item: 'whetstone', cost: 0, used: false } as unknown as Stand);
    for (const n of [1, 2, 3]) {
      expect(use(r, h)).toBe(true);
      expect(r.items).toMatchObject({ spurs: 3 - n, whetstone: n });
      expect(total(r.items)).toBe(3);
    }
    expect(use(r, h)).toBe(false);
  });
});

describe('5. the ways to play', () => {
  it('all begin, for one and for four, with every seal laid', () => {
    for (const module of MODULES)
      for (const friends of [1, 4]) {
        const r = start(module, [...SEALS], friends);
        for (let n = 0; n < 20; n++) r.step(DT, Object.fromEntries(r.heroes.map((h) => [h.id, IDLE(h)])));
        expect(r.heroes).toHaveLength(friends);
        expect(r.foes.filter((f) => f.act !== 'sleep').length).toBeLessThanOrEqual(MOST_FOES.ultra);
        for (const s of SEALS) expect(r.sealed(s)).toBe(true);
        for (const h of r.heroes) expect(Number.isFinite(h.x + h.y + h.z + h.hp)).toBe(true);
      }
  });
  it('get harder with every friend, and go on in another land with everything one has', () => {
    const heat = [1, 2, 3, 4].map((n) => start('expedition', [], n).heat);
    for (let i = 1; i < 4; i++) {
      expect(heat[i]!.hp).toBeGreaterThan(heat[i - 1]!.hp);
      expect(heat[i]!.many).toBeGreaterThan(heat[i - 1]!.many);
    }
    const r = start('expedition', [], 2);
    Object.assign(r.items, { whetstone: 4, coil: 1 });
    const next = begin(onward(r.carry(), 'loop'), 2);
    expect(next.items).toEqual(r.items);
    expect(next.run.loop).toBe(1);
    expect(next.heat.hp).toBeGreaterThan(r.heat.hp);
    expect(contrast(r.place.biome, next.place.biome)).toBeGreaterThanOrEqual(CONTRAST);
  });
});

describe('5. together', () => {
  it('a friend raises whoever fell in three seconds, and no life is spent', () => {
    const lies = { down: 0.01, raise: 0, begs: false };
    const by = { id: 1, x: 1, y: 0, z: 0, down: 0, gone: false, help: 1 };
    let t = 0;
    for (; t < 9; t += DT) {
      lies.down += DT;
      const how = waits(lies, helpers({ id: 0, x: 0, y: 0, z: 0 }, [by]), true, 3, DT);
      if (how === 'lies') continue;
      expect(how).toBe('raised');
      break;
    }
    expect(t).toBeGreaterThan(RAISE - 0.1);
    expect(t).toBeLessThan(RAISE + 0.1);
    expect(HALE).toBeGreaterThan(0.3);
  });
  it('others move smoothly although word of them comes only twenty times a second', () => {
    const [f, b] = [new Follow(), { x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0 }];
    f.hear({ x: 0, y: 0, z: 0 }, { x: 6, y: 0, z: 0 });
    let [last, most] = [0, 0];
    for (let n = 1; n <= 120; n++) {
      if (n % 3 === 0) f.hear({ x: n * 0.1, y: 0, z: 0 }, { x: 6, y: 0, z: 0 });
      f.step(b as never, DT);
      if (n > 12) most = Math.max(most, Math.abs(b.x - last - 0.1));
      last = b.x;
    }
    expect(most).toBeLessThan(0.02);
    expect(Math.abs(b.x - 12)).toBeLessThan(0.3);
  });
});

describe('5. what stays', () => {
  it('goes into an .anun file and comes out whole, rewards with it', () => {
    const l = { ...forge(null), tier: 6, loop: 2, drift: 7 };
    expect(rewardsDue(l)).toEqual(['walker', 'breaker', 'sovereign']);
    const back = unpackLedger(packLedger(l));
    expect(back).toMatchObject({ tier: 6, loop: 2, drift: 7 });
    expect(rewardsDue(back)).toEqual(rewardsDue(l));
    expect(() => unpackLedger('{"app":"something else"}')).toThrow();
  });
});
