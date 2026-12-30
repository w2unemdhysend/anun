import { AddEquation, CustomBlending, DoubleSide, FrontSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, ZeroFactor } from 'three';
import { NOISE, TONE, WORLD } from '../stage/glsl';
import type { Uniforms } from './shared';
import type { Grade } from './tiers';

export interface Code {
  vertex: string;
  fragment: string;
}
/** Laid over what is there already. Its colour is multiplied by its alpha beforehand. Alpha of the picture itself says how much of a dot may get darker in corners: what lies over it takes that away. */
export const OVER = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor, blendEquation: AddEquation } as const;

/** For what is drawn right onto the canvas: alpha is blended as colour is. */
export const solid = (m: ShaderMaterial): ShaderMaterial => Object.assign(m, { blendSrcAlpha: null, blendDstAlpha: null });

/** Makes everything that is painted. All of it reads the same uniforms and the same switches of the tier. */
export class Materials {
  private readonly made = new Set<ShaderMaterial>();
  /** Shells of stone (HOLLOW). From above one looks into those that are broken off, and their inner sides are drawn as well. */
  private readonly hollow = new Set<ShaderMaterial>();

  constructor(
    readonly grade: Grade,
    readonly shared: Uniforms,
  ) {}

  private get common(): Record<string, number | string> {
    const g = this.grade;
    return { LAMPS: g.lamps, DETAIL: g.detail, ...(g.shadow ? { SHADOWS: g.taps } : {}), ...(g.deep ? { DEEP: 1 } : {}), ...(g.fires ? { FIRES: 1 } : {}), ...(g.post ? {} : { DIRECT: 1 }) };
  }
  private keep(m: ShaderMaterial, more: Partial<ShaderMaterial>): ShaderMaterial {
    Object.assign(m, more);
    // What one sees through may ask for the depth behind it (uDepth, uDepthK) and for the finished picture of all solid things (uBehind).
    if (m.transparent && this.grade.post) m.defines.DEPTHS = 1;
    // The page shows through a canvas whose alpha is not 1: without the last pass it has to be kept.
    if (!this.grade.post) solid(m);
    this.made.add(m);
    if ('HOLLOW' in m.defines) this.hollow.add(m);
    return m;
  }
  /** Something the light of the place shines on: `code.fragment` may call everything in WORLD (stage/glsl.ts). */
  lit(code: Code, uniforms: Uniforms = {}, defines: readonly string[] = [], more: Partial<ShaderMaterial> = {}): ShaderMaterial {
    return this.keep(
      new ShaderMaterial({
        vertexShader: code.vertex,
        fragmentShader: `${WORLD}\n${code.fragment}`,
        uniforms: { ...this.shared, ...uniforms },
        defines: { ...this.common, ...Object.fromEntries(defines.map((d) => [d, 1])) },
      }),
      more,
    );
  }
  /** Something that shines by itself, or does not care. The code brings its own NOISE and TONE. */
  bare(code: Code, uniforms: Uniforms = {}, more: Partial<ShaderMaterial> = {}, defines: Record<string, number> = {}): ShaderMaterial {
    return this.keep(new ShaderMaterial({ vertexShader: code.vertex, fragmentShader: code.fragment, uniforms: { ...this.shared, ...uniforms }, defines: { ...(this.grade.post ? {} : { DIRECT: 1 }), ...defines } }), more);
  }
  /** Whether one looks from above. No shader has to be made anew for it. */
  look(above: boolean): void {
    for (const m of this.hollow) m.side = above ? DoubleSide : FrontSide;
  }
  /** Gives one back before everything else goes. */
  drop(m: ShaderMaterial): void {
    this.hollow.delete(m);
    if (this.made.delete(m)) m.dispose();
  }
  dispose(): void {
    for (const m of this.made) m.dispose();
    this.made.clear();
    this.hollow.clear();
  }
}
export { NOISE, TONE };
