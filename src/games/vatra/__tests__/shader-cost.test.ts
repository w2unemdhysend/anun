import { describe, expect, it } from 'vitest';
import { FALLS, WATER } from '../stage/glsl-water';
import { ABYSS, LAVA } from '../stage/glsl-lava';
import { AFAR } from '../stage/glsl-afar';
import { CHIPS, FROST } from '../stage/glsl-fx';
import { FIGURE, STAIN, STONE } from '../stage/glsl';
import { GATEWAY } from '../stage/glsl-gate';
import { GRASS_CODE } from '../stage/grove/grass-code';
import { LEAF } from '../stage/glsl-land';
import { PLANT } from '../stage/grove/plant-code';
import { SHEET } from '../stage/glsl-sheet';
import { SOLID_ROCK } from '../stage/glsl-relief';
import { CODE as SPILL } from '../stage/spills';
import { CODE as STAMP } from '../stage/stamps';
import { Materials, type Code } from '../rendering/pbrMaterials';
import { PARTS, type PartSpec } from '../stage/parts';
import { GRADES } from '../rendering/tiers';
import { resolved } from './preprocess';

/**
 * Whoever translates a shader writes the body of every function out wherever it is called. The light and the air of the game are its longest ones: a shader that asks
 * for them once a branch took three times as long, and browsers that cannot translate beside the page stood still for all of it.
 */
describe('what a shader costs before it is first used', () => {
  const codes = { AFAR, ABYSS, LAVA, FALLS, WATER, CHIPS, FROST, FIGURE, STAIN, STONE, GATEWAY, GRASS_CODE, LEAF, PLANT, SHEET, SOLID_ROCK, SPILL, STAMP };
  const calls = (src: string, name: RegExp): number => (src.match(name) ?? []).length;
  for (const [name, { fragment }] of Object.entries(codes))
    it(`${name} reckons the light once and the air once, whatever is switched on`, () => {
      const flags = [...new Set([...fragment.matchAll(/(?:ifdef|ifndef|defined\()\s*([A-Z]\w*)/g)].map((m) => m[1]!))];
      for (const DETAIL of [0, 1, 2])
        for (const on of [[], ...flags.map((f) => [f])]) {
          const src = resolved(fragment, { DETAIL, ...Object.fromEntries(on.map((f) => [f, 1])) });
          const what = `${name} DETAIL ${DETAIL} ${on.join()}`;
          expect(calls(src, /\b(?:shade|lit)\(/g), `${what}: light`).toBeLessThanOrEqual(1);
          expect(calls(src, /\bfogged\(/g), `${what}: air`).toBeLessThanOrEqual(1);
        }
    });

  /** The text a shader is translated from. Two that have the same one are one shader for the card. */
  const text = (code: Code, defines: readonly string[]): string => {
    const m = new Materials(GRADES.high, {}).lit(code, {}, defines);
    return JSON.stringify([m.vertexShader, m.fragmentShader, m.defines]);
  };
  it('makes one shader of everything that is built of plain stone, however it looks', () => {
    const shaped = new Set(['GROUND', 'BANK', 'SKIRT', 'CAVE', 'TALL', 'CHASM', 'LAVA']);
    const looks = Object.values(PARTS as Record<string, PartSpec>).filter((p) => !p.code && !p.defines?.some((d) => shaped.has(d))).map((p) => p.defines ?? []);
    expect(new Set(looks.map((d) => d.join())).size).toBeGreaterThan(8);
    const all = looks.flatMap((d) => [[], ['OCC'], ['OCC', 'BAKED'], ['HOLLOW'], ['COVER', 'OCC', 'BAKED', 'HOLLOW'], ['VARIED'], ['METAL']].map((more) => text(STONE, ['TRIMS', 'MAPS', ...d, ...more])));
    expect(new Set(all).size).toBe(1);
  });
  it('makes one shader of all rock that is near, and one of everybody who moves', () => {
    const rock = [['UPPER'], ['HOLLOW'], ['UPPER', 'OUTER', 'GRASSY'], ['HOLLOW', 'FADES', 'GRASSY', 'COVER'], ['UPPER', 'COVER'], ['HOLLOW', 'DRIFTS', 'GRASSY']];
    expect(new Set(rock.map((d) => text(SOLID_ROCK, d))).size).toBe(1);
    const bodies = [['STATUE', 'HEWN'], ['MAPS'], ['MAPS', 'ALIVE'], ['MAPS', 'HEWN'], ['MAPS', 'ETCHED', 'ALIVE'], ['MAPS', 'WORN', 'ALIVE']];
    expect(new Set(bodies.map((d) => text(FIGURE, d))).size).toBe(1);
  });
  it('makes one shader of everything that is a picture out of a sheet and hangs still, and one of all that is far away', () => {
    expect(new Set([['PANES'], ['CARVED'], ['PLANKS'], []].map((d) => text(SHEET, ['MAPS', ...d]))).size).toBe(1);
    expect(text(AFAR, ['COVER'])).toBe(text(AFAR, []));
  });
  it('tells each of them apart by a number of its own', () => {
    const paint = new Materials(GRADES.high, {});
    const kind = (d: string[]): number => paint.lit(STONE, {}, d).uniforms.uKind!.value as number;
    expect(kind([])).toBe(0);
    expect(new Set([['CAPPED'], ['TOPS'], ['CAPPED', 'TOPS'], ['OCC'], ['HOLLOW']].map(kind)).size).toBe(5);
    expect(paint.lit(STONE, {}, ['CAPPED', 'TALL']).defines).toHaveProperty('TALL');
  });
});
