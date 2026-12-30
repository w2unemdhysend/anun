import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kindsIn, SETS } from '../art/assetManifest';
import { build, EACH } from '../stage/build';
import { LOOKS } from '../stage/looks';
import { found } from '../stage/pictures';
import { STAIN_SHEET, STAINS } from '../stage/stains';
import { dig } from '../world/dig';
import { BIOMES, type BiomeId } from '../world/plan';
import files from 'virtual:vatra-textures';

const AT = resolve(__dirname, '../../../../public/textures/vatra');
/** How wide and how high a picture is, out of its first bytes. */
function sizeOf(name: string): [number, number] {
  const b = readFileSync(resolve(AT, name));
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  const n = b.readUInt32LE(21);
  return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1];
}
/** Only what lies in the land itself, without the tunnel from the one before. */
const cells = (land: BiomeId, wall: boolean): number[] => {
  const out: number[] = [];
  for (const seed of [3, 8, 21]) {
    const { stain } = build(dig({ biome: land, tier: 4, seed })).zones[0];
    for (let i = 0; i < stain.length; i += EACH) if ((stain[i + 19]! > 0.5) === wall) out.push(stain[i + 16]!);
  }
  return out;
};

describe('the surfaces of the lands', () => {
  it('has its own stone where a land wants to be told from the others', () => {
    for (const [land, slot] of [['astral', 'dressed'], ['foundry', 'dressed'], ['coast', 'growth'], ['citadel', 'front'], ['canals', 'front']] as const) {
      const got = found(files, land, slot);
      expect(got, `${land} ${slot}`).toMatchObject({ albedo: expect.any(String), normal: expect.any(String), roughness: expect.any(String), ao: expect.any(String), height: expect.any(String) });
      // Without this the picture would lie there unused.
      expect(LOOKS[land].skins[slot], `${land} ${slot}`).toBeTruthy();
    }
  });
  it('lays ice without bricks on the cliffs and spires of the glacier', () => {
    expect(LOOKS.glacier.skins.rock!.set).toBe('deep-ice');
    expect(LOOKS.glacier.skins.growth!.set).toBe('deep-ice');
    expect(kindsIn('deep-ice')).toMatchObject({ normal: 'deep-ice/normal.webp', height: 'deep-ice/height.webp', ao: 'deep-ice/ao.webp' });
  });
  it('knows how high every hewn stone is, for the depth in its joints', () => {
    for (const set of ['trim-slate', 'trim-basalt'] as const) expect(kindsIn(set)).toHaveProperty('height');
  });
  it('keeps big pictures out: 1024 for what repeats, 2048 for sheets', () => {
    for (const f of files) if (!f.startsWith('models/')) expect(Math.max(...sizeOf(f)), f).toBeLessThanOrEqual(1024);
    for (const name of Object.keys(SETS)) for (const f of Object.values(kindsIn(name) ?? {})) expect(sizeOf(f)[0], f).toBeLessThanOrEqual(2048);
  });
});

describe('stains', () => {
  it('come from a sheet that has exactly so many of them', () => {
    const [w, h] = sizeOf('decals/albedo.webp');
    expect(w / STAIN_SHEET.wide).toBe(h / STAIN_SHEET.high);
    const all = Object.values(STAINS).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(Math.max(...all)).toBeLessThan(STAIN_SHEET.wide * STAIN_SHEET.high);
  });
  it('never puts frost where it is warm, nor ash on ice', () => {
    const is = (list: readonly number[], c: number): boolean => list.includes(c);
    for (const land of BIOMES) {
      const down = cells(land, false);
      if (land === 'glacier') expect(down.some((c) => is(STAINS.ash, c)), land).toBe(false);
      else expect(down.some((c) => is(STAINS.frost, c)), land).toBe(false);
    }
    expect(cells('glacier', false).some((c) => is(STAINS.frost, c))).toBe(true);
  });
  it('lets water run down walls, and lie on floors', () => {
    for (const land of ['crypts', 'canals'] as const) {
      expect(cells(land, true).every((c) => STAINS.drip.includes(c as never) || STAINS.torch.includes(c as never))).toBe(true);
      expect(cells(land, false).some((c) => STAINS.drip.includes(c as never))).toBe(false);
    }
  });
});
