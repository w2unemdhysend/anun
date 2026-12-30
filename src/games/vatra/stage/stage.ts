import { Color, type DataTexture, HalfFloatType, type Mesh, Object3D, PerspectiveCamera, Scene, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Plan } from '../../../perf/tiers';
import { behind } from '../camera/cutaway';
import type { Eye } from '../camera/eye';
import { Bodies } from '../rendering/bodies';
import { LOADERS } from '../rendering/builders';
import { stained, v3 } from '../rendering/kit';
import { CameraMask } from '../rendering/cameraMask';
import { Environment } from '../rendering/environment';
import { Mood } from '../rendering/mood';
import { Materials } from '../rendering/pbrMaterials';
import { Pipeline, type Extras } from '../rendering/pipeline';
import { Scenery } from '../rendering/scenery';
import { Shadows } from '../rendering/shadows';
import { shared, type Uniforms } from '../rendering/shared';
import { Shining } from '../rendering/shining';
import { drain, sliced, type Slices } from '../rendering/slices';
import { Store } from '../rendering/store';
import { GRADES, type Grade } from '../rendering/tiers';
import { BiomeRegistry } from '../world/biomes/registry';
import type { BiomeId, Place } from '../world/plan';
import { Sight } from '../world/sight';
import type { FoeKind } from '../realm/types';
import type { Joints } from './cast';
import { CLASSES, type ClassId } from '../player/classes';
import { roomFor } from './crew';
import type { Blow, How, Hue, Model, More } from './figures';
import { Fx, type Rgb } from './fx';
import { MARK } from './glsl-fx';
import { OWN } from './parts';
import '../art/dress';
import '../art/strewn';
import './grove';
import './relief';

const DARK: Rgb = [0, 0, 0];
const still = (j: Joints): boolean => {
  for (const _ in j) return false;
  return true;
};

const NOTHING = new Object3D();
/** The next moment in which the browser has time. */
const soon = (): Promise<unknown> => new Promise((done) => setTimeout(done));

/**
 * The graphics card and everything that lives in it. It knows nothing of rules: it is told what stands where.
 * The work is done in rendering/: scenery (a place), mood (sky and air), shadows, pipeline (how a picture is put together).
 */
export class Stage {
  readonly grade: Grade;
  readonly fx: Fx;
  /** What every shader reads. */
  readonly shared: Uniforms;
  readonly paint: Materials;
  readonly store: Store;
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(40, 1, 0.08, 160);
  private readonly bodies: Bodies;
  private readonly shining: Shining;
  private readonly shadows: Shadows;
  private readonly mood: Mood;
  /** What changes with the camera, all of it at once. */
  readonly mask: CameraMask;
  /** What the hero sees of the place, for the view from above. */
  private readonly sight = new Sight();
  private gazed = false;
  private readonly pipeline: Pipeline;
  private readonly surroundings: Environment | null;
  private readonly lampAt: Vector4[];
  private readonly lampC: Vector4[];
  private lights: { x: number; y: number; z: number; reach: number; hue: Rgb; power: number; near: number }[] = [];
  private scenery: Scenery | null = null;
  /** Places nobody will see again, on their way out. */
  private readonly leaving: Slices[] = [];
  private readonly hewn: Uniforms = { uTC: { value: null }, uTN: { value: null }, uHewn: { value: 0 }, uTrimTint: { value: new Vector3(1, 1, 1) } };
  /** What bends the air: heat over lava, shock waves. It is drawn by itself, and the last pass looks through it. */
  private readonly bends = new Scene();
  private readonly extras: Extras = { glow: 1, wound: 0, bends: null, air: 0, blow: 0, grain: 1 };
  private blow = 0;
  /** 0 to 1: how much light spills over. */
  glow = 1;
  wound = 0;
  gone = false;
  clock = 0;
  /** Seconds the world has lasted. It turns the wheels, and it is the same for everybody. To be set before `begin`. */
  world = 0;
  /** Milliseconds the parts of loading and setting up have taken. */
  readonly times: Record<string, number> = {};

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly plan: Plan,
  ) {
    const g = (this.grade = GRADES[plan.tier]);
    const r = (this.renderer = new WebGLRenderer({ canvas, antialias: !g.post && plan.tier !== 'lite', powerPreference: 'high-performance', stencil: false }));
    r.autoClear = false;
    // Asking for errors makes the browser wait for every shader. Only those who write them need that.
    r.debug.checkShaderErrors = import.meta.env.DEV;
    r.setClearColor(new Color(0, 0, 0), 1);
    r.info.autoReset = false;
    this.shared = shared(g);
    this.lampAt = this.shared.uLampAt!.value as Vector4[];
    this.lampC = this.shared.uLampC!.value as Vector4[];
    Object.assign(this.shared.uLook!, { by: this.sight });
    this.paint = new Materials(g, this.shared);
    this.shadows = new Shadows(g, this.shared);
    this.pipeline = new Pipeline(r, g, plan, this.shared);
    this.store = new Store(r, g, this.pipeline.sheet.geometry, this.times);
    this.surroundings = g.detail > 1 ? new Environment(r, this.pipeline.sheet.geometry, this.shared) : null;
    this.fx = new Fx(g.pool);
    // Whatever the effects want every shader to know has to be here before the first one is made.
    Object.assign(this.shared, (this.fx as { uniforms?: Uniforms }).uniforms);
    this.shining = new Shining(this.fx, this.paint, this.store);
    this.mood = new Mood(this.shared, this.paint);
    this.mask = new CameraMask(this.shared, g.far);
    this.bodies = new Bodies(this.store, this.paint, this.hewn);
    this.scene.add(this.shining.root, this.bodies.root, this.mood.heaven, this.mood.nothing, this.mood.air);
    this.shadows.scene.add(this.bodies.shades);
  }

  /** Nothing lights up the clouds. */
  get calm(): boolean {
    return this.mood.calm;
  }
  set calm(on: boolean) {
    this.mood.calm = on;
  }
  /** Called a moment after the clouds of a storm have lit up. */
  set onThunder(tell: (() => void) | undefined) {
    this.mood.onThunder = tell;
  }
  /** Which land one is in: 0 its own, 1 the one in front of it. In between while one walks from one to the other. */
  get mix(): number {
    return this.mood.mix;
  }

  /* ------------------------------------------------------------ loading */

  /** A figure or a thing. `stone` makes a statue of it, which needs no pictures. */
  need(name: string, most: number, stone = false): Promise<void> {
    return this.bodies.need(name, most, stone);
  }
  joints(name: string): Model['joints'] {
    return this.bodies.joints(name);
  }
  /** Of whoever is put there from now on: how much of an outline is left of them behind leaves and walls, 0 to 3. */
  set hides(much: number) {
    this.bodies.hides = much;
  }
  /** How clearly everybody stands out against the ground, 0 to 1. */
  set seen(much: number) {
    this.shared.uSeen!.value = much;
  }
  private readonly asked = new Set<string>();
  /** The body that is drawn for somebody: their own. If that is not here it is sent for, and until it has come somebody else stands in, so that nobody walks and strikes who cannot be seen. */
  bodyOf(who: FoeKind | ClassId): string | null {
    if (this.bodies.has(who)) return who;
    const foe = !(CLASSES as readonly string[]).includes(who);
    if (!this.asked.has(who)) {
      this.asked.add(who);
      const all = foe ? [this.bodies.need(who, roomFor(who as FoeKind))] : [this.bodies.need(who, who === 'weaver' ? 8 : 4), this.bodies.need(`${who}-arm`, who === 'weaver' ? 8 : 4).catch(() => {})];
      // Later it may be asked for again: the line may have been down for a moment.
      void Promise.all(all).catch(() => setTimeout(() => this.asked.delete(who), 4000));
    }
    if (foe) return this.bodies.instead(who as FoeKind);
    // The statue of the same class, if there is one, else somebody of another class.
    return [`${who}!`, ...CLASSES].find((name) => this.bodies.has(name)) ?? null;
  }

  /** Fetches and draws what a land needs, and what the land in front of it needs. With a `place` it is known whether there is one. Those who `may` be missing are not waited for. */
  async load(biome: BiomeId, wanted: readonly { name: string; most: number; stone?: boolean; may?: boolean }[], progress?: (share: number) => void, place?: Place): Promise<void> {
    const start = performance.now();
    const { store, grade } = this;
    const from = place ? place.from : BiomeRegistry[biome].from;
    const lands = from && from !== biome ? [biome, from] : [biome];
    const jobs: Promise<unknown>[] = [
      ...store.skins(lands),
      store.set('old-gold'), store.set('relief'), store.set('ice'), ...(lands.some((l) => BiomeRegistry[l].pit === 'lava') ? [store.set('lava')] : []), grade.detail ? store.set('decals') : Promise.resolve(),
      this.shining.load(grade.small),
      this.fx.skies.come(lands),
      // Trees, rocks and lamps of the lands are built right here.
      ...wanted.filter((w) => !OWN.has(w.name)).map((w) => (w.may ? this.need(w.name, w.most, w.stone).catch(() => {}) : this.need(w.name, w.most, w.stone))),
      ...LOADERS.map((job) => job({ lands, place, grade, store }).catch(() => {})),
    ];
    let done = 0;
    progress?.(0);
    await Promise.all(jobs.map((j) => j.then(() => progress?.(++done / jobs.length))));
    this.times.load = performance.now() - start;
  }
  /** Lets the graphics card translate everything before the first picture is needed. */
  async ready(what: Object3D = this.scene, shades: Object3D = this.shadows.scene, rest: () => Promise<unknown> = soon): Promise<void> {
    if (this.gone) return;
    const start = performance.now();
    const r = this.renderer;
    // A program for the screen is another one than for a picture, so it has to know where it will draw.
    const like = this.grade.post ? new WebGLRenderTarget(1, 1, { type: HalfFloatType }) : null;
    r.setRenderTarget(like);
    const main = r.compileAsync(what, this.camera, this.scene).catch(() => {});
    r.setRenderTarget(this.shadows.map);
    const dark = this.shadows.map ? r.compileAsync(shades, this.shadows.lantern, this.shadows.scene).catch(() => {}) : null;
    r.setRenderTarget(null);
    await main;
    await dark;
    like?.dispose();
    await sliced(this.warming(what, shades), rest, 8);
    this.times.ready = performance.now() - start;
  }
  /** Draws every mesh once into a picture of one dot. What the card puts off until then (corners, pictures, the last step of a shader) is done now, and not when somebody turns round in a fight. */
  private *warming(what: Object3D, shades: Object3D): Slices {
    // Without a last pass everything is drawn for the screen, and that must not flicker.
    if (!this.grade.post) return;
    const r = this.renderer;
    const [dot, dark] = [new WebGLRenderTarget(1, 1, { type: HalfFloatType }), this.shadows.map];
    const eye = new PerspectiveCamera();
    eye.layers.enableAll();
    for (const [root, into] of [[what, dot], [shades, dark]] as const) {
      if (!into) continue;
      const list: Mesh[] = [];
      root.traverse((q) => (q as Mesh).isMesh && list.push(q as Mesh));
      for (const q of list) {
        if (this.gone) break;
        const { visible, frustumCulled } = q;
        q.visible = true;
        q.frustumCulled = false;
        r.setRenderTarget(into);
        r.render(q, eye);
        r.setRenderTarget(null);
        q.visible = visible;
        q.frustumCulled = frustumCulled;
        yield;
      }
    }
    dot.dispose();
  }

  /* ------------------------------------------------------------ a place */

  /** Puts a place up at once. `light` is how bright its lamps burn. */
  set(place: Place, light = 1): void {
    const s = this.sceneryOf(place, light);
    drain(s.build());
    this.show(s);
  }
  private sceneryOf(place: Place, light: number): Scenery {
    const { renderer, grade, store, paint, shared: uniforms, times, surroundings } = this;
    return new Scenery(place, light, { renderer, grade, store, paint, uniforms, times, surroundings, shown: () => this.scenery?.lands ?? [] });
  }
  /** Builds a place beside the one that is on the screen, a few milliseconds at a time. `rest` waits for the next moment for it. What its lands need has to be loaded before. */
  async prepare(place: Place, light = 1, rest: () => Promise<unknown> = soon): Promise<Scenery> {
    const s = this.sceneryOf(place, light);
    await sliced(s.build(), rest);
    if (this.gone) return s;
    s.cull(place.start.x, place.start.z);
    await sliced(s.sent(), rest);
    await this.ready(s.root, s.shades, rest);
    await this.ready(s.bends, NOTHING, rest);
    // Whoever is only met there.
    await this.ready(this.bodies.root, this.bodies.shades, rest);
    return s;
  }
  /** Within one frame. With `by` one walks on from the place before: nothing is emptied or begins anew, and what hangs in the world moves by so much. That place is then yours to `drop`. */
  show(s: Scenery, by?: { x: number; y: number; z: number }): void {
    const was = this.scenery;
    if (was === s) return;
    was?.root.removeFromParent();
    was?.shades.removeFromParent();
    was?.bends.removeFromParent();
    this.bends.add(s.bends);
    this.scenery = s;
    this.scene.add(s.root);
    this.shadows.scene.add(s.shades);
    s.enter();
    this.shadows.enter(s.place, s.light);
    this.mood.enter(s, by ? was : null);
    if (by) this.mood.shift(by);
    const { store, hewn } = this;
    const dressed = store.skin(s.place.biome, 'dressed');
    hewn.uTC!.value = dressed?.maps?.uC ?? null;
    hewn.uTN!.value = dressed?.maps?.uN ?? dressed?.maps?.uC ?? null;
    hewn.uHewn!.value = dressed?.maps ? 1 : 0;
    (hewn.uTrimTint!.value as Vector3).copy(v3(dressed?.skin.tint ?? [1, 1, 1]).value as Vector3);
    this.shining.enter(store.ready('ice'), store.ready('decals')?.uC ?? null, stained(s.looks[0]));
    if (!by) {
      this.fx.empty();
      was?.dispose();
    }
  }
  /** The one on the screen. */
  get shown(): Scenery | null {
    return this.scenery;
  }
  /** Gives a place back, with everything it has on the card. */
  drop(s: Scenery): void {
    if (s === this.scenery) this.scenery = null;
    const work = s.leave();
    if (!work.next().done) this.leaving.push(work);
  }

  /** Bars, if the place has a gate and it is shut. */
  bars(on: boolean): void {
    this.scenery?.bars(on);
  }
  /** Brush burns down, a pod bursts, and later they are there again. `index` counts as in the plan. */
  wither(kind: 'brush' | 'pod', index: number, gone: boolean): void {
    this.scenery?.wither(kind, index, gone);
  }
  /** Somebody has jumped on the elastic cap with this number in `pads`. */
  bounce(index: number): void {
    this.scenery?.bounce(index, this.world);
  }

  /* ------------------------------------------------------------ one picture */

  begin(eye: Eye, hero: { x: number; y: number; z: number }, dt: number): void {
    this.clock += dt;
    this.fx.begin();
    this.lights.length = 0;
    this.bodies.begin();
    const u = this.shared;
    u.uTime!.value = this.clock % 1000;
    u.uWorld!.value = this.world;
    (u.uEye!.value as Vector3).set(eye.at.x, eye.at.y, eye.at.z);
    (u.uHero!.value as Vector3).set(hero.x, hero.y, hero.z);
    const c = this.camera;
    c.position.set(eye.at.x, eye.at.y, eye.at.z);
    c.up.set(0, 1, 0);
    c.lookAt(eye.at.x + eye.way.x, eye.at.y + eye.way.y, eye.at.z + eye.way.z);
    c.fov = eye.fov;
    const s = this.scenery;
    if (s) this.gaze(s.place, hero, dt, eye.above);
    this.mask.follow(eye.above, c, this.gazed ? behind(this.sight, eye.at, eye.above) : 0);
    this.paint.look(this.mask.view.cutaway < 0.5);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    (u.uRight!.value as Vector3).setFromMatrixColumn(c.matrixWorld, 0);
    (u.uUp!.value as Vector3).setFromMatrixColumn(c.matrixWorld, 1);
    if (!s) return;
    const { mood } = this;
    mood.update(s, eye, hero, dt, this.world, this.mask);
    this.shadows.aim(mood.sunny, eye, hero, dt, mood.fresh, this.mask.view);
    mood.fresh = false;
  }

  /** Whether something there is in the light. Seen from above nothing is that stands behind a wall. */
  sees = (x: number, z: number): boolean => !this.gazed || this.sight.at(x, z) > 0.4;

  /** What the one the picture follows sees of the place. Nobody asks for it from behind the shoulder. */
  private gaze(p: Place, hero: { x: number; z: number }, dt: number, above: number): void {
    const u = this.shared;
    if (above < 0.001) return void (this.gazed = false);
    this.sight.look(p, hero.x, hero.z, this.gazed ? dt : 9);
    this.gazed = true;
    (u.uLookAt!.value as Vector2).set(this.sight.x, this.sight.z);
    const map = u.uLook!.value as DataTexture;
    (map.image.data as unknown as Float32Array).set(this.sight.rays);
    map.needsUpdate = true;
  }

  /** One more of a figure. Says no when it is not here yet, or too far away. */
  put(name: string, joints: Joints, x: number, y: number, z: number, turn: number, how: How, hue: Hue, size = 1, more?: More, blow?: Blow): boolean {
    const there = this.bodies.put(this.shared.uEye!.value as Vector3, name, joints, x, y, z, turn, how, hue, size, more, blow);
    // Whoever has joints brings a shadow along. A thing that stands about gets one here: soft, and dark only where it touches the ground.
    if (there && this.grade.detail > 1 && still(joints)) this.fx.mark(MARK.blob, x, y, z, this.bodies.foot(name) * size * 1.35, DARK, this.grade.ao ? 0.42 : 0.7);
    return there;
  }
  lie(name: string, world: readonly (readonly number[])[], how: How, hue: Hue, more?: More): void {
    this.bodies.lie(this.shared.uEye!.value as Vector3, name, world, how, hue, more);
  }

  lamp(x: number, y: number, z: number, reach: number, hue: Rgb, power: number): void {
    const h = this.shared.uHero!.value as Vector3;
    this.lights.push({ x, y, z, reach, hue, power, near: (power * reach) / (6 + (x - h.x) ** 2 + (z - h.z) ** 2) });
  }

  end(dt: number, under: (x: number, z: number) => number): void {
    const [first] = this.leaving;
    if (first) for (const from = performance.now(); performance.now() - from < 0.7; ) if (first.next().done) {
      this.leaving.shift();
      break;
    }
    const hero = this.shared.uHero!.value as Vector3;
    this.scenery?.cull(hero.x, hero.z);
    this.scenery?.move(dt);
    this.fx.end(dt, under, this.shared.uEye!.value as Vector3);
    this.fx.before(this.renderer, dt, hero, this.calm, this.glow);
    this.bodies.end();
    // The light everybody carries: it comes from above and a little from the side, so that shadows are long enough to be seen.
    this.lampAt[0]!.set(hero.x - 2.6, hero.y + 6.2, hero.z + 1.4, 23);
    this.lampC[0]!.set(0.68, 0.7, 0.8, 0).multiplyScalar(2.1 * this.mood.carried);
    this.lights.sort((a, b) => b.near - a.near);
    for (let i = 1; i < this.lampAt.length; i++) {
      const q = this.lights[i - 1];
      if (q) {
        this.lampAt[i]!.set(q.x, q.y, q.z, q.reach);
        this.lampC[i]!.set(q.hue[0] * q.power, q.hue[1] * q.power, q.hue[2] * q.power, 0);
      } else this.lampAt[i]!.w = 0;
    }
    this.renderer.info.reset();
    this.shadows.render(this.renderer, this.lampAt[0]!, hero);
    const fx = this.fx as { bends?: Object3D; bending?: boolean };
    const x = this.extras;
    x.glow = this.glow;
    x.wound = this.wound;
    // Its own bends are always there when there are any, those of the effects only now and then.
    if (fx.bends && fx.bends.parent !== this.bends) this.bends.add(fx.bends);
    if (fx.bends) fx.bends.visible = !!fx.bending;
    x.bends = !this.calm && (this.scenery?.bends.children.length || fx.bending) ? this.bends : null;
    x.air = (this.shared.uShadeK!.value as Vector2).y * (1 - (this.shared.uIso!.value as number));
    x.blow = this.blow;
    x.grain = this.calm ? 0.4 : 1;
    this.blow = Math.max(0, this.blow - dt * 3.6);
    this.pipeline.render(this.scene, this.camera, x);
  }
  /** Something heavy has struck: for a moment the picture itself feels it. 0 to 1. Not when the eye wants to be calm. */
  impact(k: number): void {
    if (!this.calm) this.blow = Math.min(1, Math.max(this.blow, k));
  }

  resize(width: number, height: number, ratio: number): void {
    const [w, h] = [Math.max(1, Math.floor(width * ratio)), Math.max(1, Math.floor(height * ratio))];
    if (!this.pipeline.resize(w, h)) return;
    this.camera.aspect = w / h;
    // Lines of the hatch are about as fine as a pen's, on every screen.
    this.shared.uHatch!.value = 1 / Math.max(3, Math.min(w, h) / 230);
  }
  get wide(): number {
    return this.pipeline.size.x / this.pipeline.size.y;
  }
  get info(): { calls: number; triangles: number; programs: number } {
    const { render, programs } = this.renderer.info;
    return { calls: render.calls, triangles: render.triangles, programs: programs?.length ?? 0 };
  }

  dispose(): void {
    this.gone = true;
    if (this.scenery) this.drop(this.scenery);
    this.leaving.forEach(drain);
    this.bodies.dispose();
    this.shining.dispose();
    this.mood.dispose();
    this.shadows.dispose();
    this.pipeline.dispose();
    this.surroundings?.dispose();
    this.paint.dispose();
    this.store.dispose();
    (this.shared.uGrain!.value as { dispose(): void }).dispose();
    (this.shared.uFine!.value as { dispose(): void } | null)?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
