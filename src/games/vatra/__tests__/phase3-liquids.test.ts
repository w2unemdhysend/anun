import { describe, expect, it } from 'vitest';
import { drain } from '../rendering/slices';
import { Bends } from '../stage/bends';
import { Fx } from '../stage/fx';
import { BEAM, MARK, SPRITE } from '../stage/glsl-fx';
import { marks } from '../stage/glsl-marks';
import { Gale, WIND } from '../stage/glsl-wind';
import { dry, KIND, liquidAt, liquidOf, MOST_FALLS, MOST_SHAFTS } from '../stage/liquid';
import { LOOKS } from '../stage/looks';
import { Rims } from '../stage/rims';
import type { Scene } from '../stage/scene';
import { HUE } from '../stage/signs';
import { PRESSED } from '../stage/trod';
import { Waters } from '../stage/waters';
import { dome, haven, portal, revive, soul, treasure, vault } from '../stage/wonders';
import { dig } from '../world/dig';
import { cellAt, floorAt } from '../world/ground';
import { CELL, PIT, RISE, type BiomeId, type Place } from '../world/plan';

const place = (biome: BiomeId, seed = 7): Place => dig({ biome, tier: 3, seed });
const plan = (p: Place, much = 1) => drain(liquidOf(p, new Rims(p), { much }));
/** Middles of all cells of a kind in the land itself, not in the one in front of it. */
function* cells(p: Place, kind: number): Generator<{ x: number; z: number; y: number }> {
  for (let c = 0; c < p.kind.length; c++) if (p.kind[c] === kind && !(p.from && p.zone[c] === 1)) yield { x: ((c % p.w) + 0.5) * CELL, z: (Math.floor(c / p.w) + 0.5) * CELL, y: p.level[c]! * RISE };
}

describe('where lava and water lie', () => {
  it('knows the lava of a pit, below its rim, and none beside it', () => {
    const p = place('catacombs');
    const q = plan(p);
    let n = 0;
    for (const c of cells(p, PIT)) {
      const at = liquidAt(q, c.x, c.z);
      expect(at.edge).toBeGreaterThan(0);
      expect(at.kind).toBe(KIND.lava);
      expect(at.y).toBeLessThan(c.y - 1);
      n++;
    }
    expect(n).toBeGreaterThan(0);
    expect(liquidAt(q, p.start.x, p.start.z).edge).toBeLessThan(0);
    expect(q.tiles.lava.length % 5).toBe(0);
  });
  it('lets the sea end where the beach rises out of it', () => {
    const p = place('coast');
    const q = plan(p);
    expect(q.tiles.sea.length).toBeGreaterThan(0);
    let [wet, dryLand] = [0, 0];
    for (const c of cells(p, 1)) {
      const at = liquidAt(q, c.x, c.z);
      const f = floorAt(p, c.x, c.z);
      // Pillars push the edge away from themselves, so only what is said without them counts.
      if (at.edge > 0.8) {
        wet++;
        expect(f).toBeLessThan(at.y + 0.05);
      } else if (at.edge < -0.8) dryLand++;
    }
    expect(wet).toBeGreaterThan(5);
    expect(dryLand).toBeGreaterThan(20);
  });
  it('says nothing about water where there is none', () => {
    const p = place('astral');
    const q = plan(p);
    for (const c of cells(p, PIT)) expect(liquidAt(q, c.x, c.z).edge).toBeLessThan(0.6);
    expect(dry({ ...q, tiles: { lava: [], still: [], sea: [], deep: [1, 1, 1, 0, 0] } })).toBe(true);
  });
  it('keeps to its limits in every land, and is the same for everybody', () => {
    for (const biome of ['jungle', 'canals', 'pinewood', 'citadel', 'glacier', 'foundry', 'fungal'] as const) {
      const p = place(biome, 11);
      const [a, b] = [plan(p), plan(p)];
      expect(a.falls.length).toBeLessThanOrEqual(MOST_FALLS);
      expect(a.shafts.length).toBeLessThanOrEqual(MOST_SHAFTS);
      expect(a.vents).toEqual(b.vents);
      expect(a.shafts).toEqual(b.shafts);
      for (const f of a.falls) {
        const c = cellAt(p, f.x + f.nx * 0.6, f.z + f.nz * 0.6);
        expect(p.kind[c]).toBe(PIT);
        expect(f.y).toBeGreaterThan(f.foot);
      }
      expect(a.data.every((v) => Number.isFinite(v))).toBe(true);
    }
  });
  it('has less to look at on weak devices', () => {
    const p = place('jungle');
    expect(plan(p, 0.2).vents.length).toBeLessThan(plan(p, 1).vents.length);
    expect(plan(p, 0.2).falls).toHaveLength(0);
  });
});

/** One for each tier: so many motes may live at once. */
const POOLS = [70, 200, 360, 620, 1000];
const EYE = { x: 0, y: 9, z: 9 };
const flat = () => 0;
/** As much of a scene as the large signs ask for. */
const scene = (fx: Fx, calm = false): Scene =>
  ({ fx, calm, stage: { lamp() {} }, clock: 1, dt: 0.016, tick: true, rich: true, above: 1, eye: EYE, me: 0, under: flat, near: () => true, flash() {}, quake() {}, r: { place: { biome: 'crypts' } } }) as unknown as Scene;

describe('effects', () => {
  it('never take more room than there is, on any tier', () => {
    for (const pool of POOLS) {
      const fx = new Fx(pool);
      const n = scene(fx);
      for (let f = 0; f < 4; f++) {
        fx.begin();
        for (let i = 0; i < 700; i++) {
          const q = { x: i % 20, y: 0, z: i % 13 };
          fx.mark(MARK.ring, q.x, 0, q.z, 1 + (i % 9), HUE.fire, 1);
          fx.sprite(SPRITE.glow, q.x, 1, q.z, 1, HUE.fire, 1);
          fx.stretch(BEAM.line, q.x, 1, q.z, 4, 1, 4, 0.2, HUE.fire, 1);
          fx.sparks(q, 6, 4, HUE.fire);
          fx.debris(q, 4, 3, null);
          fx.smoke(q, 3, 1);
          fx.flat({ ...q, kind: MARK.wave, size: 2 });
          fx.bolt([q, EYE]);
          fx.burst(q, 3, 1);
          fx.rays.beam('fire', q, EYE, HUE.fire, 1, i, true);
        }
        for (let i = 0; i < 60; i++) {
          const q = { x: i, y: 0, z: 0 };
          portal(n, 'home', q, 0, 1, i);
          treasure(n, q, i % 5, HUE.gold, i);
          soul(n, q, i);
          revive(n, q, 0.5);
          dome(n, q, 14, 0.5);
          haven(n, q, 5, 0.5);
        }
        fx.end(0.016, flat, EYE);
        for (const b of fx.batches) {
          expect(b.count).toBeLessThanOrEqual(b.most);
          expect(b.geometry.instanceCount).toBe(b.count);
          expect(b.data.every((v) => Number.isFinite(v))).toBe(true);
        }
      }
    }
  });
  it('leave nothing behind when a place is left', () => {
    const fx = new Fx(620);
    fx.sparks({ x: 0, y: 0, z: 0 }, 20, 4, HUE.fire);
    fx.burst({ x: 0, y: 0, z: 0 }, 3, 1);
    fx.empty();
    fx.begin();
    fx.end(0.016, flat, EYE);
    expect(fx.batches.reduce((sum, b) => sum + b.count, 0)).toBe(0);
  });
  it('go along when the world is moved under everybody', () => {
    const fx = new Fx(620);
    fx.flat({ kind: MARK.wave, x: 1, y: 0, z: 2, size: 1, life: 9 });
    const at = () => {
      fx.begin();
      fx.end(0, flat, EYE);
      return [fx.marks.data[0]!, fx.marks.data[2]!];
    };
    const [x, z] = at();
    fx.move({ x: 100, y: 0, z: -40 });
    const [u, v] = at();
    expect([u! - x!, v! - z!]).toEqual([100, -40]);
  });
  it('bend the picture for a moment, and never when the eye wants to be calm', () => {
    const air = new Bends();
    air.shock(0, 1, 0, 4, 1);
    air.heat(0, 1, 0, 1, 1, 0);
    air.lens(0, 1, 0, 1, 1);
    air.move(0.016);
    expect(air.batch.count).toBe(3);
    for (let i = 0; i < 40; i++) {
      air.batch.clear();
      air.move(0.016);
    }
    expect(air.on).toBe(false);
    air.calm = true;
    air.shock(0, 1, 0, 4, 1);
    air.heat(0, 1, 0, 1, 1, 0);
    air.lens(0, 1, 0, 1, 1);
    air.move(0.016);
    expect(air.on).toBe(false);
  });
  it('lay large signs on a plate with more points, because the ground is not even', () => {
    const fx = new Fx(1000);
    expect(fx.wide.geometry.attributes.position!.count).toBeGreaterThan(fx.marks.geometry.attributes.position!.count * 4);
    fx.mark(MARK.ring, 0, 0, 0, 0.6, HUE.fire, 1);
    fx.mark(MARK.ring, 0, 0, 0, 9, HUE.fire, 1);
    expect([fx.marks.count, fx.wide.count]).toEqual([1, 1]);
    expect(marks('', '').vertex).toMatch(/relief|height/i);
  });
  it('have shaders without holes in their text', () => {
    const { layers } = new Fx(1000);
    expect(layers.length).toBeGreaterThan(5);
    for (const { code } of layers)
      for (const text of [code.vertex, code.fragment]) {
        expect(text).not.toMatch(/undefined|NaN|\[object/);
        expect(text.split('{').length).toBe(text.split('}').length);
      }
    expect(WIND).toMatch(/vec3 \w+\(/);
    expect(PRESSED).toContain('vec2 pressed(vec2 xz)');
  });
  it('colour the vault of an arena after its land', () => {
    for (const biome of Object.keys(LOOKS) as BiomeId[]) for (const c of vault(biome)) expect(c >= 0 && c <= 1).toBe(true);
    expect(vault('crypts')).toBe(vault('crypts'));
    expect(vault('glacier')[2]).toBeGreaterThan(vault('glacier')[0]);
    expect(vault('crypts')[0]).toBeGreaterThan(vault('crypts')[2]);
  });
});

describe('what a blast moves', () => {
  it('pushes away from itself, and is over soon', () => {
    // The same wind without a blast goes along beside it.
    const [gale, still] = [new Gale(), new Gale()];
    const [out, own] = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
    gale.blast(0, 0, 0, 1);
    const more = (): number => {
      gale.move(0.016);
      still.move(0.016);
      gale.at(2, 0, out);
      still.at(2, 0, own);
      return out.x - own.x;
    };
    let far = 0;
    for (let i = 0; i < 20; i++) far = Math.max(far, more());
    expect(far).toBeGreaterThan(0.05);
    for (let i = 0; i < 400; i++) more();
    expect(Math.abs(more())).toBeLessThan(0.001);
  });
  it('begins with still air and still water: nothing has blown up yet', () => {
    for (const q of new Gale().uniforms.uBlast.value) expect(q.w).toBe(0);
    for (const q of new Waters(false).uniforms.uRings.value) expect(q.w).toBe(0);
  });
  it('makes rings only where there is water, and only on its surface', () => {
    const p = place('coast');
    const q = plan(p);
    const w = new Waters(false);
    expect(w.stir(0, 0, 0, 1)).toBe(false);
    w.enter(q, {} as never);
    const wet = [...cells(p, 1)].find((c) => liquidAt(q, c.x, c.z).edge > 0.8)!;
    const y = liquidAt(q, wet.x, wet.z).y;
    expect(w.stir(wet.x, y, wet.z, 0.4)).toBe(true);
    expect(w.stir(wet.x, y + 5, wet.z, 0.4)).toBe(false);
    expect(w.stir(p.start.x, p.start.y, p.start.z, 0.4)).toBe(liquidAt(q, p.start.x, p.start.z).edge >= 0);
  });
});
