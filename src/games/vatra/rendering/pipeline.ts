import { AddEquation, BufferGeometry, CustomBlending, DepthTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OneFactor, OrthographicCamera, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Plan } from '../../../perf/tiers';
import { corners } from '../view/batch';
import { NOISE, TONE, type Code } from './pbrMaterials';
import { DAMP } from '../stage/glsl';
import { Sieve } from './sieve';
import { COPY, DOWN, LAST, MIRRORS, OPENNESS, SHAFTS, SMOOTH, UP } from './post';
import type { Uniforms } from './shared';
import type { Grade } from './tiers';
import { Translator } from './translate';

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
  /** The grain of film, and how dark the picture is at its edges, 0 to 1 each. */
  grain: number;
  edges: number;
}
interface Step {
  m: ShaderMaterial;
  u: Uniforms;
  /** Two that are the same need not be made twice. */
  key: string;
}
type StepName = 'open' | 'soft' | 'shafts' | 'thin' | 'mirrors' | 'copy';
type Steps = Partial<Record<StepName, Step>> & Record<'down' | 'up' | 'last', Step>;
/** What passes and targets are made for. A player can change it while everybody plays. */
interface Made {
  ao: number;
  shafts: boolean;
  mirrors: boolean;
  /** Dots of the large target for one of the screen, 0 for one. */
  samples: 0 | 4;
  /** Without a last pass: whether the world is drawn into a target of its own, because the canvas has other edges than the ones that are wished. */
  aside: boolean;
  fxaa: boolean;
}

/** How one picture is made: the world into a large target, what darkens corners, light in the air, light that spills over, and the last touch. */
export class Pipeline {
  private main: WebGLRenderTarget | null = null;
  /** The solid world, for whatever one sees through: that asks for what is behind it, and nobody may read a picture while drawing into it. With MSAA three.js makes such a copy itself. */
  private behind: WebGLRenderTarget | null = null;
  private chain: WebGLRenderTarget[] = [];
  /** Two of each, to go from one to the other. */
  private open: WebGLRenderTarget[] = [];
  private air: WebGLRenderTarget[] = [];
  private mirror: WebGLRenderTarget[] = [];
  private bent: WebGLRenderTarget | null = null;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** One square as large as the picture. */
  readonly sheet: Mesh<BufferGeometry, ShaderMaterial>;
  private passes: Steps;
  private made: Made;
  /** The finished picture, when something is still done to it on its way to the screen. */
  private done: WebGLRenderTarget | null = null;
  private gone = false;
  readonly size = new Vector2(1, 1);
  private readonly lens = new Vector2();
  private readonly beam = new Vector3();

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly grade: Grade,
    private readonly plan: Plan,
    private readonly shared: Uniforms,
  ) {
    this.made = this.wish();
    this.passes = this.stepsFor(this.made);
    this.sheet = new Mesh(corners(new BufferGeometry(), -1), this.passes.last.m);
    this.sheet.frustumCulled = false;
  }

  private wish(): Made {
    const { grade, renderer } = this;
    const has = renderer.getContextAttributes?.()?.antialias ?? false;
    const [msaa, fxaa] = [grade.edges === 'msaa', grade.edges === 'fxaa'];
    return { ao: grade.ao, shafts: grade.shafts, mirrors: grade.mirrors, samples: msaa ? 4 : 0, fxaa, aside: !grade.post && (fxaa || msaa !== has) };
  }
  /** Whether the world is drawn into a target and not right onto the screen. A program for one is not a program for the other. */
  get apart(): boolean {
    return this.grade.post || this.made.aside;
  }

  /** Makes what the grade asks for now. The old passes and targets are used until the new ones can be. `world`: from now on it is drawn into a target, or no longer, and its programs have to be there before. */
  async adopt(world: (apart: boolean) => Promise<void>): Promise<void> {
    const next = this.wish();
    if ((Object.keys(next) as (keyof Made)[]).every((k) => next[k] === this.made[k])) return;
    const passes = this.stepsFor(next, this.passes);
    const fresh = Object.values(passes).filter((s) => !Object.values(this.passes).includes(s));
    await this.translate(fresh, passes, next.fxaa);
    if (next.aside !== this.made.aside) await world(next.aside);
    if (this.gone) return fresh.forEach((s) => s.m.dispose());
    for (const s of Object.values(this.passes)) if (!Object.values(passes).includes(s)) s.m.dispose();
    this.passes = passes;
    this.made = next;
    this.targets();
  }

  /** Has the card translate all passes before the first picture is drawn by them. */
  ready(): Promise<void> {
    return this.translate(this.grade.post ? Object.values(this.passes) : [this.passes.copy].filter((s) => !!s), this.passes, this.made.fxaa);
  }
  private async translate(list: readonly Step[], passes: Steps, fxaa: boolean): Promise<void> {
    const { renderer: r } = this;
    const into = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    await new Translator(r).each(list.map((s) => ({
      m: s.m,
      ask: () => {
        r.setRenderTarget(s === passes.copy || (s === passes.last && !fxaa) ? null : into);
        const ready = r.compileAsync(new Mesh(this.sheet.geometry, s.m), this.flat);
        r.setRenderTarget(null);
        return ready;
      },
    })));
    into.dispose();
  }

  /** Those of `has` that would come out the same are taken over. */
  private stepsFor({ ao, shafts, mirrors, fxaa, aside }: Made, has?: Steps): Steps {
    const { shared } = this;
    const old = Object.values(has ?? {});
    const pass = (name: string, code: Code, own: () => Uniforms, defines: Record<string, number> = {}, add = false): Step => {
      const key = `${name} ${JSON.stringify(defines)}`;
      const same = old.find((s) => s.key === key);
      if (same) return same;
      const u = own();
      const m = new ShaderMaterial({ vertexShader: code.vertex, fragmentShader: code.fragment, uniforms: u, defines, depthTest: false, depthWrite: false, blending: add ? CustomBlending : NoBlending, blendSrc: OneFactor, blendDst: OneFactor, blendEquation: AddEquation });
      return { m, u, key };
    };
    const lens = () => ({ uDepth: shared.uDepth!, uDepthK: shared.uDepthK!, uLens: { value: this.lens } });
    const from = () => ({ uMap: { value: null }, uStep: { value: new Vector2() } });
    const take = (...names: string[]) => Object.fromEntries(names.map((n) => [n, shared[n]!]));
    const noise = NOISE.replace(/float dither[^\n]+\n/, '');
    return {
      down: pass('down', DOWN, () => ({ ...from(), uCut: { value: 0 } })),
      up: pass('up', UP, () => ({ ...from(), uMuch: { value: 1 } }), {}, true),
      last: pass('last', { vertex: LAST.vertex, fragment: LAST.fragment(TONE) }, () => ({
        uMap: { value: null }, uBloom: { value: null }, uOpen: { value: null }, uAirMap: { value: null }, uBend: { value: null }, uMirror: { value: null }, uGlow: { value: 1 }, uWound: { value: 0 }, uOpenK: { value: 1 }, uAirK: { value: 0 }, uBendK: { value: 0 }, uGrainy: { value: 1 }, uEdges: { value: 0.5 }, uBlow: { value: new Vector2() },
        ...lens(), ...take('uTime', 'uLifted', 'uGain', 'uColour', 'uExpose'),
      }), { ...(ao ? { OPEN: 1 } : {}), ...(shafts ? { SHAFTED: 1 } : {}), ...(mirrors ? { MIRRORED: 1 } : {}) }),
      ...(ao ? { open: pass('open', OPENNESS, () => ({ ...lens(), uReach: { value: REACH }, uFrame: { value: 0 } }), { SLICES: ao, STEPS: ao > 1 ? 5 : 4 }), soft: pass('soft', SMOOTH, from) } : {}),
      ...(shafts ? { shafts: pass('shafts', { vertex: SHAFTS.vertex, fragment: SHAFTS.fragment(noise) }, () => ({ ...lens(), uBack: { value: new Matrix4() }, uBeam: { value: this.beam }, uHaze: { value: new Vector4() }, ...take('uShade', 'uShadeM', 'uEye', 'uGlareWay', 'uGrain') }), { STEPS: 22 }) } : {}),
      ...(mirrors ? { mirrors: pass('mirrors', { vertex: MIRRORS.vertex, fragment: MIRRORS.fragment(noise, DAMP) }, () => ({ ...lens(), uBack: { value: new Matrix4() }, ...take('uBehind', 'uPlace', 'uGrain', 'uEye', 'uTime', 'uWet', 'uAir', 'uRoofless', 'uField', 'uPolish') })) } : {}),
      ...(shafts || mirrors ? { thin: pass('thin', SMOOTH, from, { AIR: 1 }) } : {}),
      ...(fxaa || aside ? { copy: pass('copy', COPY, () => ({ uMap: { value: null } }), fxaa ? { SOFT: 1 } : {}) } : {}),
    };
  }

  resize(w: number, h: number): boolean {
    if (w === this.size.x && h === this.size.y) return false;
    this.size.set(w, h);
    this.renderer.setPixelRatio(1);
    // Setting the size empties the canvas, even when it is the same one.
    const { width, height } = this.renderer.domElement;
    if (width !== w || height !== h) this.renderer.setSize(w, h, false);
    this.targets();
    return true;
  }
  private targets(): void {
    const { grade, made } = this;
    const { x: w, y: h } = this.size;
    this.free();
    if (w < 2 && h < 2) return;
    const plain = { generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter } as const;
    if (grade.post ? made.fxaa : made.aside) this.done = new WebGLRenderTarget(w, h, { ...plain, depthBuffer: !grade.post, samples: grade.post ? 0 : made.samples });
    if (!grade.post) return;
    const o = { type: HalfFloatType, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter } as const;
    const world = (samples: number): WebGLRenderTarget => {
      const depthTexture = new DepthTexture(w, h, UnsignedIntType);
      depthTexture.minFilter = depthTexture.magFilter = NearestFilter;
      return new WebGLRenderTarget(w, h, { ...o, samples, depthTexture });
    };
    this.main = world(made.samples);
    if (!made.samples) this.renderer.initRenderTarget((this.behind = world(0)));
    this.reads(this.main);
    const part = (k: number, more: object = {}) => new WebGLRenderTarget(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k)), { ...o, depthBuffer: false, ...more });
    if (made.ao) this.open = [part(2, { minFilter: NearestFilter, magFilter: NearestFilter }), part(2, { minFilter: NearestFilter, magFilter: NearestFilter })];
    if (made.shafts) this.air = [part(4, { minFilter: NearestFilter, magFilter: NearestFilter }), part(4, { minFilter: NearestFilter, magFilter: NearestFilter })];
    if (made.mirrors) this.mirror = [part(2, { minFilter: NearestFilter, magFilter: NearestFilter }), part(2, { minFilter: NearestFilter, magFilter: NearestFilter })];
    this.bent = part(2);
    const steps = this.plan.bloom === 'full' ? 5 : 4;
    let [a, b] = [w, h];
    if (this.plan.bloom !== 'full') [a, b] = [a / 2, b / 2];
    for (let i = 0; i < steps; i++) {
      [a, b] = [Math.max(2, Math.floor(a / 2)), Math.max(2, Math.floor(b / 2))];
      this.chain.push(new WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
    }
  }

  render(scene: Scene, camera: PerspectiveCamera, x: Extras): void {
    const r = this.renderer;
    const { main, passes, chain } = this;
    camera.updateMatrixWorld();
    sieve.aim(camera);
    if (!main) {
      scene.traverseVisible(sift);
      r.setRenderTarget(this.done);
      r.clear();
      r.render(scene, camera);
      return this.show();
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
    if (this.behind) this.keep(main, this.behind);
    camera.layers.set(SHEER);
    r.render(scene, camera);
    camera.layers.enable(SOLID);
    this.reads(main);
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
    if (passes.mirrors && passes.thin && this.mirror.length) {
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
    u.uEdges!.value = x.edges;
    (u.uBlow!.value as Vector2).set(x.blow, main.width / main.height);
    this.run(last, this.done);
    this.show();
  }
  /** Colours and depth of `from` as they are now. */
  private keep(from: WebGLRenderTarget, to: WebGLRenderTarget): void {
    const { properties, state } = this.renderer;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const frame = (t: WebGLRenderTarget): WebGLFramebuffer => (properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, frame(from));
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame(to));
    gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    state.bindFramebuffer(gl.FRAMEBUFFER, frame(from));
    this.reads(to);
  }
  /** Whose depth and colours every shader gets from now on. */
  private reads(t: WebGLRenderTarget): void {
    this.shared.uDepth!.value = t.depthTexture;
    this.shared.uBehind!.value = t.texture;
  }
  /** Out of the last target onto the screen, if there is one. */
  private show(): void {
    const { done, passes } = this;
    if (!done || !passes.copy) return;
    passes.copy.u.uMap!.value = done.texture;
    this.run(passes.copy, null);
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
    this.behind?.depthTexture?.dispose();
    for (const t of [this.main, this.behind, this.done, this.bent, ...this.chain, ...this.open, ...this.air, ...this.mirror]) t?.dispose();
    this.chain = [];
    this.open = [];
    this.air = [];
    this.mirror = [];
    this.main = this.behind = this.done = this.bent = null;
  }

  /** The passes, for whoever makes all programs beforehand. */
  get steps(): ShaderMaterial[] {
    return Object.values(this.passes).map((s) => (s as Step).m);
  }
  dispose(): void {
    this.gone = true;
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
