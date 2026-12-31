import { AddEquation, CustomBlending, DoubleSide, DstColorFactor, FrontSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, ZeroFactor, type Texture, type WebGLRenderer } from 'three';
import { NOISE, TONE, WORLD } from '../stage/glsl';
import type { Uniforms } from './shared';
import type { Grade } from './tiers';

export interface Code {
  vertex: string;
  fragment: string;
  /**
   * Switches this code asks for as `IS_NAME`, a number of the material and not a part of its text. All that differs by nothing else is one shader:
   * translating one takes a second in some browsers, asking takes nothing.
   */
  asks?: readonly string[];
}
/** What a shader has to begin with to ask for its switches, the number that answers for these, and those that are left for its text. */
export function asked({ asks }: Code, defines: readonly string[]): { head: string; uniforms: Uniforms; rest: string[] } {
  if (!asks) return { head: '', uniforms: {}, rest: [...defines] };
  return {
    head: `uniform highp int uKind;\n${asks.map((name, n) => `#define IS_${name} ((uKind & ${1 << n}) != 0)\n`).join('')}`,
    uniforms: { uKind: { value: asks.reduce((all, name, n) => (defines.includes(name) ? all | (1 << n) : all), 0) } },
    rest: defines.filter((d) => !asks.includes(d)),
  };
}
/** Laid over what is there already. Its colour is multiplied by its alpha beforehand. Alpha of the picture itself says how much of a dot may get darker in corners: what lies over it takes that away. */
export const OVER = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor, blendEquation: AddEquation } as const;

/** Light that lies on something: what is there gets brighter in its own colour. */
export const BRIGHTER = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor, side: DoubleSide } as const;

/** So many shaders are kept that nothing on the screen uses. All lands together have fewer. */
const SPARE = 260;

/** For what is drawn right onto the canvas: alpha is blended as colour is. */
export const solid = (m: ShaderMaterial): ShaderMaterial => Object.assign(m, { blendSrcAlpha: null, blendDstAlpha: null });

/**
 * What is seen from both sides is a reason for a shader of its own to three.js, though none of ours asks. So for it everything has only one side, and which of them
 * show the other one as well (`userData.both`) is told to the card where it draws. To be called once for a renderer.
 */
export function bothSides({ state }: WebGLRenderer): void {
  const { setMaterial } = state;
  state.setMaterial = (...how) => {
    setMaterial.apply(state, how);
    if (how[0].userData.both) state.disable(CULL_FACE);
  };
}
const CULL_FACE = 0x0b44;

/** Makes everything that is painted. All of it reads the same uniforms and the same switches of the tier. */
export class Materials {
  private readonly made = new Set<ShaderMaterial>();
  /** One of every kind that was ever used and has gone since. As long as it lives the card keeps its shader, and the next place that needs one like it has it at once. */
  private readonly spare = new Map<string, ShaderMaterial>();
  /** What decides which shader a material gets. */
  private readonly kinds = new WeakMap<ShaderMaterial, string>();
  private readonly codes = new Map<string, number>();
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
  private keep(m: ShaderMaterial, more: Partial<ShaderMaterial>, code: Code, defines: readonly string[] = []): ShaderMaterial {
    Object.assign(m, more);
    // What one sees through may ask for the depth behind it (uDepth, uDepthK) and for the finished picture of all solid things (uBehind).
    if (m.transparent && this.grade.post) m.defines.DEPTHS = 1;
    // The page shows through a canvas whose alpha is not 1: without the last pass it has to be kept.
    if (!this.grade.post) solid(m);
    this.made.add(m);
    if (m.side === DoubleSide) [m.side, m.userData.both] = [FrontSide, true];
    else if (defines.includes('HOLLOW')) this.hollow.add(m);
    const text = `${code.vertex}\n${code.fragment}`;
    if (!this.codes.has(text)) this.codes.set(text, this.codes.size);
    this.kinds.set(m, `${this.codes.get(text)} ${JSON.stringify(m.defines)} ${m.side} ${m.transparent} ${m.alphaToCoverage} ${m.vertexColors}`);
    return m;
  }
  /** Two of one kind have the same shader. */
  kindOf(m: ShaderMaterial): string {
    return this.kinds.get(m) ?? '';
  }
  /** Something the light of the place shines on: `code.fragment` may call everything in WORLD (stage/glsl.ts). `defines`: names, or names with a number (`GLASS=11`). */
  lit(code: Code, uniforms: Uniforms = {}, defines: readonly string[] = [], more: Partial<ShaderMaterial> = {}): ShaderMaterial {
    const { head, uniforms: kind, rest } = asked(code, defines);
    return this.keep(
      new ShaderMaterial({
        vertexShader: `${head}${code.vertex}`,
        fragmentShader: `${head}${WORLD}\n${code.fragment}`,
        uniforms: { ...this.shared, ...uniforms, ...kind },
        defines: { ...this.common, ...Object.fromEntries(rest.map((d) => d.split('=')).map(([d, n]) => [d, Number(n ?? 1)])) },
      }),
      more,
      code,
      defines,
    );
  }
  /** Something that shines by itself, or does not care. The code brings its own NOISE and TONE. */
  bare(code: Code, uniforms: Uniforms = {}, more: Partial<ShaderMaterial> = {}, defines: Record<string, number> = {}): ShaderMaterial {
    return this.keep(new ShaderMaterial({ vertexShader: code.vertex, fragmentShader: code.fragment, uniforms: { ...this.shared, ...uniforms }, defines: { ...(this.grade.post ? {} : { DIRECT: 1 }), ...defines } }), more, code);
  }
  /** The same for what belongs to a place. */
  loose(code: Code, uniforms: Uniforms = {}, more: Partial<ShaderMaterial> = {}): ShaderMaterial {
    const g = this.grade;
    return this.bare(code, uniforms, more, { DETAIL: g.detail, RAYS: g.rays, ...(g.post ? { DEPTHS: 1 } : {}) });
  }
  /** Every picture that any of it reads. */
  *pictures(): Generator<Texture> {
    for (const m of this.made) for (const u of Object.values(m.uniforms)) if ((u.value as Texture | null)?.isTexture) yield u.value as Texture;
  }
  /** Whether one looks from above. No shader has to be made anew for it. */
  look(above: boolean): void {
    for (const m of this.hollow) m.userData.both = above;
  }
  /** Gives one back before everything else goes. */
  drop(m: ShaderMaterial): void {
    this.hollow.delete(m);
    if (!this.made.delete(m)) return;
    const kind = this.kinds.get(m)!;
    if (this.spare.has(kind) || this.spare.size >= SPARE) return m.dispose();
    this.spare.set(kind, m);
    // Only its shader is wanted. The pictures of its place must not stay because of it. Others may still read the same number (rendering/bodies.ts, `hewn`): it is let go, not emptied.
    for (const k of Object.keys(m.uniforms)) if (m.uniforms[k] !== this.shared[k]) m.uniforms[k] = { value: null };
  }
  dispose(): void {
    for (const m of [...this.made, ...this.spare.values()]) m.dispose();
    this.spare.clear();
    this.made.clear();
    this.hollow.clear();
  }
}
export { NOISE, TONE };
