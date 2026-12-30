import { AddEquation, BufferGeometry, CustomBlending, DepthTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OneFactor, OrthographicCamera, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Plan } from '../../../perf/tiers';
import { corners } from '../view/batch';
import { NOISE, TONE, type Code } from './pbrMaterials';
import { DAMP } from '../stage/glsl';
import { Sieve } from './sieve';
import { DOWN, LAST, MIRRORS, OPENNESS, SHAFTS, SMOOTH, UP } from './post';
import type { Uniforms } from './shared';
import type { Grade } from './tiers';

/** What is solid is drawn first, what one sees through afterwards: it may ask how deep and how bright the world behind it is. */
const [SOLID, SHEER] = [0, 1];
/** Metres around a point that can darken it. */
const REACH = 1.5;

export interface Extras {
  /** 0 to 1: how much light spills over. */
  glow: number;
  /** How red the edge of the picture is. */
  wound: number;
  /** What bends the air just now, if anything does. */
  bends: Object3D | null;
  /** How much one sees of the sun in the air, 0 none. */
  air: number;
  /** A heavy blow that has just fallen, 0 to 1. */
  blow: number;
  /** The grain of film. */
  grain: number;
}
interface Step {
  m: ShaderMaterial;
  u: Uniforms;
}

/** How one picture is made: the world into a large target, what darkens corners, light in the air, light that spills over, and the last touch. */
export class Pipeline {
  private main: WebGLRenderTarget | null = null;
  private chain: WebGLRenderTarget[] = [];
  /** Two of each, to go from one to the other. */
  private open: WebGLRenderTarget[] = [];
  private air: WebGLRenderTarget[] = [];
  private mirror: WebGLRenderTarget[] = [];
  private bent: WebGLRenderTarget | null = null;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** One square as large as the picture. */
  readonly sheet: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly passes: Partial<Record<'open' | 'soft' | 'shafts' | 'thin' | 'mirrors', Step>> & Record<'down' | 'up' | 'last', Step>;
  readonly size = new Vector2(1, 1);
  private readonly lens = new Vector2();
  private readonly beam = new Vector3();

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly grade: Grade,
    private readonly plan: Plan,
    private readonly shared: Uniforms,
  ) {
    const pass = (code: Code, own: Uniforms, defines: Record<string, number> = {}, add = false): Step => {
      const m = new ShaderMaterial({ vertexShader: code.vertex, fragmentShader: code.fragment, uniforms: own, defines, depthTest: false, depthWrite: false, blending: add ? CustomBlending : NoBlending, blendSrc: OneFactor, blendDst: OneFactor, blendEquation: AddEquation });
      return { m, u: own };
    };
    const lens = () => ({ uDepth: shared.uDepth!, uDepthK: shared.uDepthK!, uLens: { value: this.lens } });
    const from = () => ({ uMap: { value: null }, uStep: { value: new Vector2() } });
    const take = (...names: string[]) => Object.fromEntries(names.map((n) => [n, shared[n]!]));
    this.passes = {
      down: pass(DOWN, { ...from(), uCut: { value: 0 } }),
      up: pass(UP, { ...from(), uMuch: { value: 1 } }, {}, true),
      last: pass({ vertex: LAST.vertex, fragment: LAST.fragment(TONE) }, {
        uMap: { value: null }, uBloom: { value: null }, uOpen: { value: null }, uAirMap: { value: null }, uBend: { value: null }, uMirror: { value: null }, uGlow: { value: 1 }, uWound: { value: 0 }, uOpenK: { value: 1 }, uAirK: { value: 0 }, uBendK: { value: 0 }, uGrainy: { value: 1 }, uBlow: { value: new Vector2() },
        ...lens(), ...take('uTime', 'uLifted', 'uGain', 'uColour', 'uExpose'),
      }, { ...(grade.ao ? { OPEN: 1 } : {}), ...(grade.shafts ? { SHAFTED: 1 } : {}), ...(grade.mirrors ? { MIRRORED: 1 } : {}) }),
      ...(grade.ao ? { open: pass(OPENNESS, { ...lens(), uReach: { value: REACH }, uFrame: { value: 0 } }, { SLICES: grade.ao, STEPS: grade.ao > 1 ? 5 : 4 }), soft: pass(SMOOTH, from()) } : {}),
      ...(grade.shafts ? { shafts: pass({ vertex: SHAFTS.vertex, fragment: SHAFTS.fragment(NOISE.replace(/float dither[^\n]+\n/, '')) }, { ...lens(), uBack: { value: new Matrix4() }, uBeam: { value: this.beam }, uHaze: { value: new Vector4() }, ...take('uShade', 'uShadeM', 'uEye', 'uGlareWay', 'uGrain') }, { STEPS: 22 }), thin: pass(SMOOTH, from(), { AIR: 1 }) } : {}),
      ...(grade.mirrors ? { mirrors: pass({ vertex: MIRRORS.vertex, fragment: MIRRORS.fragment(NOISE.replace(/float dither[^\n]+\n/, ''), DAMP) }, { ...lens(), uBack: { value: new Matrix4() }, ...take('uBehind', 'uPlace', 'uGrain', 'uEye', 'uTime', 'uWet', 'uAir', 'uField', 'uPolish') }) } : {}),
    };
    this.sheet = new Mesh(corners(new BufferGeometry(), -1), this.passes.last.m);
    this.sheet.frustumCulled = false;
  }

  resize(w: number, h: number): boolean {
    if (w === this.size.x && h === this.size.y) return false;
    this.size.set(w, h);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    const { grade } = this;
    if (!grade.post) return true;
    this.free();
    const o = { type: HalfFloatType, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter } as const;
    const depth = new DepthTexture(w, h, UnsignedIntType);
    depth.minFilter = depth.magFilter = NearestFilter;
    this.main = new WebGLRenderTarget(w, h, { ...o, samples: 4, depthTexture: depth });
    this.shared.uDepth!.value = depth;
    this.shared.uBehind!.value = this.main.texture;
    const part = (k: number, more: object = {}) => new WebGLRenderTarget(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k)), { ...o, depthBuffer: false, ...more });
    if (grade.ao) this.open = [part(2, { minFilter: NearestFilter, magFilter: NearestFilter }), part(2, { minFilter: NearestFilter, magFilter: NearestFilter })];
    if (grade.shafts) this.air = [part(4, { minFilter: NearestFilter, magFilter: NearestFilter }), part(4, { minFilter: NearestFilter, magFilter: NearestFilter })];
    if (grade.mirrors) this.mirror = [part(2, { minFilter: NearestFilter, magFilter: NearestFilter }), part(2, { minFilter: NearestFilter, magFilter: NearestFilter })];
    this.bent = part(2);
    const steps = this.plan.bloom === 'full' ? 5 : 4;
    let [a, b] = [w, h];
    if (this.plan.bloom !== 'full') [a, b] = [a / 2, b / 2];
    for (let i = 0; i < steps; i++) {
      [a, b] = [Math.max(2, Math.floor(a / 2)), Math.max(2, Math.floor(b / 2))];
      this.chain.push(new WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
    }
    return true;
  }

  render(scene: Scene, camera: PerspectiveCamera, x: Extras): void {
    const r = this.renderer;
    const { main, passes, chain } = this;
    camera.updateMatrixWorld();
    sieve.aim(camera);
    if (!main) {
      scene.traverseVisible(sift);
      r.setRenderTarget(null);
      r.clear();
      r.render(scene, camera);
      return;
    }
    const k = this.shared.uDepthK!.value as Vector4;
    k.set(camera.near, camera.far, 1 / main.width, 1 / main.height);
    this.lens.y = Math.tan((camera.fov * Math.PI) / 360);
    this.lens.x = this.lens.y * camera.aspect;
    scene.traverseVisible(sort);
    r.setRenderTarget(main);
    r.clear();
    camera.layers.set(SOLID);
    r.render(scene, camera);
    camera.layers.set(SHEER);
    r.render(scene, camera);
    camera.layers.enable(SOLID);
    // Whatever bends the air says by how much, in parts of the picture.
    const bends = x.bends && this.bent;
    if (bends) {
      r.setRenderTarget(this.bent);
      r.setClearAlpha(0);
      r.clear();
      r.render(x.bends!, camera);
      r.setClearAlpha(1);
    }
    if (passes.open && passes.soft) {
      const [a, b] = this.open as [WebGLRenderTarget, WebGLRenderTarget];
      this.run(passes.open, a);
      this.smooth(passes.soft, a, b);
    }
    const shafts = passes.shafts && passes.thin && x.air > 0.01;
    if (shafts) {
      const [a, b] = this.air as [WebGLRenderTarget, WebGLRenderTarget];
      const { shafts: s, thin } = passes;
      (s!.u.uBack!.value as Matrix4).copy(camera.matrixWorld);
      const [mist, at] = [this.shared.uMist!.value as Vector4, this.shared.uMistAt!.value as Vector2];
      this.beam.copy(this.shared.uSunC!.value as Vector3);
      (s!.u.uHaze!.value as Vector4).set(0.011 + 0.03 * mist.w, at.x, 3.4 + at.y * 2, this.shared.uTime!.value as number);
      this.run(s!, a);
      this.smooth(thin!, a, b);
    }
    if (passes.mirrors && passes.thin) {
      const [a, b] = this.mirror as [WebGLRenderTarget, WebGLRenderTarget];
      (passes.mirrors.u.uBack!.value as Matrix4).copy(camera.matrixWorld);
      this.run(passes.mirrors, a);
      this.smooth(passes.thin, a, b);
    }
    const { down, up, last } = passes;
    const on = x.glow > 0.01;
    if (on) {
      let from = main;
      for (let i = 0; i < chain.length; i++) {
        const to = chain[i]!;
        this.feed(down, from, 1);
        down.u.uCut!.value = i ? 0 : 0.8;
        this.run(down, to);
        from = to;
      }
      for (let i = chain.length - 1; i > 0; i--) {
        this.feed(up, chain[i]!, 0.75);
        up.u.uMuch!.value = 0.92;
        this.run(up, chain[i - 1]!);
      }
    }
    const u = last.u;
    u.uMap!.value = main.texture;
    u.uBloom!.value = chain[0]!.texture;
    u.uOpen!.value = this.open[0]?.texture ?? null;
    u.uAirMap!.value = this.air[0]?.texture ?? null;
    u.uMirror!.value = this.mirror[0]?.texture ?? null;
    u.uBend!.value = this.bent!.texture;
    u.uGlow!.value = on ? 0.3 * x.glow : 0;
    u.uWound!.value = x.wound;
    u.uAirK!.value = shafts ? x.air : 0;
    u.uBendK!.value = bends ? 1 : 0;
    u.uGrainy!.value = x.grain;
    (u.uBlow!.value as Vector2).set(x.blow, main.width / main.height);
    this.run(last, null);
  }
  private feed(s: Step, from: WebGLRenderTarget, k: number): void {
    s.u.uMap!.value = from.texture;
    (s.u.uStep!.value as Vector2).set(k / from.width, k / from.height);
  }
  private smooth(s: Step, a: WebGLRenderTarget, b: WebGLRenderTarget): void {
    for (const [from, to, x, y] of [[a, b, 1, 0], [b, a, 0, 1]] as const) {
      s.u.uMap!.value = from.texture;
      (s.u.uStep!.value as Vector2).set(x / from.width, y / from.height);
      this.run(s, to);
    }
  }
  private run(s: Step, to: WebGLRenderTarget | null): void {
    this.sheet.material = s.m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.sheet, this.flat);
  }
  private free(): void {
    this.main?.depthTexture?.dispose();
    for (const t of [this.main, this.bent, ...this.chain, ...this.open, ...this.air, ...this.mirror]) t?.dispose();
    this.chain = [];
    this.open = [];
    this.air = [];
    this.mirror = [];
    this.main = this.bent = null;
  }

  /** The passes, for whoever makes all programs beforehand. */
  get steps(): ShaderMaterial[] {
    return Object.values(this.passes).map((s) => (s as Step).m);
  }
  dispose(): void {
    this.free();
    for (const m of this.steps) m.dispose();
    this.sheet.geometry.dispose();
  }
}

const sieve = new Sieve();
const sift = (o: Object3D): void => void (o.layers.mask = sieve.keeps(o) ? 1 : 0);
/** By what it is painted with a thing belongs to the solid ones or to those one sees through, and to none of them when it is out of sight. */
function sort(o: Object3D): void {
  const m = (o as Mesh).material;
  if (!m) return;
  if (sieve.keeps(o)) o.layers.set((Array.isArray(m) ? m[0]! : m).transparent ? SHEER : SOLID);
  else o.layers.disableAll();
}
