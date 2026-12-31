import { CustomBlending, DoubleSide, OneFactor, type ShaderMaterial } from 'three';
import { SCAN } from '../art/scans';
import { BRIGHTER, OVER, TONE, type Code, type Materials } from '../rendering/pbrMaterials';
import { watersOf } from './elements';
import { STAIN, STONE } from './glsl';
import { AFAR } from './glsl-afar';
import { HEAT, HEAVEN, LITTEN, POOL, SHAFT, VAPOUR } from './glsl-air';
import { GATEWAY } from './glsl-gate';
import { EDDY, LEAF } from './glsl-land';
import { ABYSS, LAVA } from './glsl-lava';
import { SOLID_ROCK } from './glsl-relief';
import { SHEET } from './glsl-sheet';
import { FALLS, WATER } from './glsl-water';

/** `many`: many of a thing are drawn at once, and that is another shader. */
export interface Swatch {
  m: ShaderMaterial;
  many: boolean;
}
/**
 * One of everything a land may be made of (rendering/builders.ts, rendering/kit.ts). Where shaders cannot be translated beside the game all of them are translated before a run
 * begins (`stock` in stage/stage.ts). They are to be given back with `paint.drop`: it keeps one of each kind.
 */
export function swatches(paint: Materials): Swatch[] {
  const g = paint.grade;
  const both = { side: DoubleSide } as const;
  const out: Swatch[] = [];
  const lit = (code: Code, defines: readonly string[] = [], more: Partial<ShaderMaterial> = {}, many = false): void => void out.push({ m: paint.lit(code, {}, defines, more), many });
  const bare = (code: Code, more: Partial<ShaderMaterial>): void => void out.push({ m: paint.loose(code, {}, more), many: false });

  lit(SOLID_ROCK);
  if (g.lods[2] > 0) {
    lit(SOLID_ROCK, ['PLAIN', 'DETAIL']);
    lit(AFAR);
  }
  if (g.detail > 1) lit(SOLID_ROCK, ['MAGMA']);
  lit(STONE, ['TRIMS', 'MAPS'], {}, true);
  lit(SHEET, ['MAPS'], {}, true);
  lit(SHEET, ['CLOTH', 'MAPS', ...(g.post ? ['SOFT'] : [])], { ...both, alphaToCoverage: g.post }, true);
  lit(LEAF, g.post ? ['SOFT'] : [], { ...both, alphaToCoverage: g.post }, true);
  lit(STAIN, [], OVER, true);
  lit(EDDY, [], { ...OVER, ...both }, true);
  lit(SCAN, [], {}, true);

  lit(LAVA);
  lit(ABYSS);
  lit(ABYSS, [], OVER);
  lit(WATER, watersOf(g), OVER);
  lit(WATER, ['SEA', ...watersOf(g)], OVER);
  lit(FALLS, [], { ...OVER, ...both });
  lit(GATEWAY, [], { ...OVER, ...both });

  bare({ vertex: HEAVEN.vertex, fragment: HEAVEN.fragment(TONE) }, {});
  bare(LITTEN, BRIGHTER);
  bare(POOL, BRIGHTER);
  if (g.rays) bare({ vertex: SHAFT.vertex, fragment: SHAFT.fragment(TONE) }, { ...OVER, ...both });
  bare({ vertex: VAPOUR.vertex, fragment: VAPOUR.fragment(TONE) }, { ...OVER, ...both });
  if (g.post) bare(HEAT, { transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, ...both });
  return out;
}
