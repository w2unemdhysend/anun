import files from 'virtual:vatra-textures';
import { describe, expect, it } from 'vitest';
import { build, EACH } from '../stage/build';
import { skyField } from '../stage/field';
import { LOOKS, SLOTS, sunWay } from '../stage/looks';
import { OWN, PART_NAMES, PARTS } from '../stage/parts';
import { found } from '../stage/pictures';
import { RECIPES } from '../stage/recipes';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { BIOMES, PIT, VOID, type BiomeId } from '../world/plan';
import { planted, thinned } from '../world/thicket';
import { PACE } from './pace';

describe('the looks of the lands', () => {
  it('there is one for each, with everything its places are built of', () => {
    expect(Object.keys(LOOKS).sort()).toEqual([...BIOMES].sort());
    for (const id of BIOMES) {
      const [look, land] = [LOOKS[id], BiomeRegistry[id]];
      for (const slot of ['wall', 'floor', 'dressed'] as const) expect(look.skins[slot], `${id} ${slot}`).toBeTruthy();
      for (const [slot, skin] of Object.entries(look.skins)) {
        expect(SLOTS).toContain(slot);
        expect(skin.metres).toBeGreaterThan(0);
        if (typeof skin.set !== 'string') expect(RECIPES).toContain(skin.set.recipe);
      }
      // Halls have no sky. Whatever is open has one, and trees stand only under it or in the glow of mushrooms.
      expect(look.heaven !== null, id).toBe(land.open);
      if (look.sun) {
        const [x, y, z] = sunWay(look);
        expect(Math.hypot(x, y, z)).toBeCloseTo(1);
        expect(y, `${id}: the light comes from above`).toBeGreaterThan(0.1);
      }
      expect(look.thick * look.clear).toBeGreaterThan(0);
    }
  });
  it('stay quiet: no ground is bright enough to swallow a danger mark', () => {
    for (const id of BIOMES) {
      const [r, g, b] = LOOKS[id].dark;
      expect(Math.max(r, g, b), id).toBeLessThan(0.12);
      expect(LOOKS[id].colour, id).toBeLessThanOrEqual(1);
    }
  });
});

describe('ready pictures', () => {
  const list = ['jungle/floor-albedo.webp', 'jungle/floor-normal.png', 'jungle/wall-normal.webp', 'coast/roof-albedo.jpg', 'coast/roof-ao.webp'];
  it('are taken when there is a picture of the colour, with whatever else is there', () => {
    expect(found(list, 'jungle', 'floor')).toEqual({ albedo: 'jungle/floor-albedo.webp', normal: 'jungle/floor-normal.png' });
    expect(found(list, 'coast', 'roof')).toEqual({ albedo: 'coast/roof-albedo.jpg', ao: 'coast/roof-ao.webp' });
    expect(found([...list, 'jungle/floor-height.png'], 'jungle', 'floor')).toEqual({ albedo: 'jungle/floor-albedo.webp', normal: 'jungle/floor-normal.png', height: 'jungle/floor-height.png' });
    expect(found(list, 'jungle', 'wall')).toBeNull();
    expect(found(list, 'dunes', 'floor')).toBeNull();
  });
  it('are listed while building, so that nothing is asked for in vain', () => {
    expect(Array.isArray(files)).toBe(true);
    for (const f of files) expect(f).toMatch(/^[a-z-]+\/[a-z0-9]+-(albedo|normal|roughness|ao|height)\.(webp|png|jpg)$/);
  });
});

describe('the lands in stone, wood and leaves', () => {
  const cellsOf = (p: ReturnType<typeof dig>) => [...p.kind].filter((q) => q !== VOID).length;
  it('every cell has one ground, and every number is a number', () => {
    for (const biome of BIOMES)
      for (let seed = 1; seed < 4; seed++) {
        const p = dig({ biome, tier: seed * 3, seed });
        const { lists } = build(p);
        const n = (k: (typeof PART_NAMES)[number]): number => lists[k].length / EACH;
        const pits = [...p.kind].filter((q) => q === PIT).length;
        const ground = n('floor') + n('deck') + n('stair');
        expect(ground, `${biome} ${seed}`).toBe(cellsOf(p) - pits);
        expect(n('lava') + n('chasm')).toBeLessThanOrEqual(pits);
        for (const k of PART_NAMES) {
          expect(Number.isInteger(n(k)), `${biome} ${k}`).toBe(true);
          expect(lists[k].every(Number.isFinite), `${biome} ${k}`).toBe(true);
        }
      }
  });
  it('less grows on weak phones, but what one runs into is always there', () => {
    const p = dig({ biome: 'jungle', tier: 4, seed: 7 });
    const [all, few] = [build(p, { much: 1 }).lists, build(p, { much: 0.2 }).lists];
    // What grows is in world/thicket.ts now.
    const grown = planted(p);
    expect(thinned(grown, 0.2).length).toBeLessThan(grown.length * 0.6);
    for (const k of ['trunk', 'boulder', 'log', 'lantern'] as const) expect(few[k].length / EACH, k).toBeGreaterThanOrEqual(p.decor.filter((q) => q.kind === k).length);
    for (const k of ['floor', 'stair', 'wall', 'column', 'arch'] as const) expect(few[k].length, k).toBe(all[k].length);
  });
  it('knows which patch of brush, which pod and which cap is which', () => {
    const count = (id: BiomeId) => {
      const p = dig({ biome: id, tier: 5, seed: 3 });
      const s = build(p);
      const grown = planted(p);
      p.brush.forEach((q, i) => {
        const own = grown.filter((g) => g.brush === i);
        expect(own.length, `${id} brush ${i}`).toBeGreaterThan(0);
        for (const g of own) expect(Math.hypot(g.x - q.x, g.z - q.z)).toBeLessThan(q.r);
      });
      p.pods.forEach((q, i) => expect(grown.filter((g) => g.pod === i).map((g) => [g.x, g.z])).toEqual([[q.x, q.z]]));
      expect(s.pods.length).toBe(p.pods.length);
      expect(s.caps.length).toBe(p.pads.length);
      p.pads.forEach((q, i) => {
        const at = s.caps[i]!;
        expect(at.at >= 0).toBe(q.look === 'cap');
        if (at.at >= 0) expect([s.zones[at.zone as 0 | 1].pad[at.at + 12], s.zones[at.zone as 0 | 1].pad[at.at + 14]].map((v) => v!.toFixed(3))).toEqual([q.x, q.z].map((v) => v.toFixed(3)));
      });
    };
    for (const id of ['ashwood', 'fungal', 'dunes', 'jungle'] as const) count(id);
  });
  it('makes itself what no figure is baked for', () => {
    const own = new Set<string>([...OWN]);
    for (const id of BIOMES) for (const q of dig({ biome: id, tier: 6, seed: 2 }).decor) if (own.has(q.kind) && q.kind !== 'column') expect(Object.keys(PARTS)).toContain(q.kind);
  });
  it('reckons sun and shade of a whole place in a moment', () => {
    const p = dig({ biome: 'pinewood', tier: 10, seed: 4 });
    const s = build(p);
    const from = performance.now();
    const f = skyField(p, s.rims, s.crowns, true);
    expect(performance.now() - from).toBeLessThan(1500 * PACE);
    expect(f.data.every(Number.isFinite)).toBe(true);
    let [lit, shaded] = [0, 0];
    for (let c = 0; c < p.w * p.d; c++) {
      if (p.kind[c] === VOID) continue;
      const o = ((Math.floor(c / p.w) * 8 + 4) * f.w + (c % p.w) * 8 + 4) * 4;
      if (f.data[o]! > p.level[c]! * 1.5 || f.data[o + 1]! > 0.5) shaded++;
      else lit++;
    }
    // Neither all light nor all dark.
    expect(lit).toBeGreaterThan(20);
    expect(shaded).toBeGreaterThan(20);
  });
});
