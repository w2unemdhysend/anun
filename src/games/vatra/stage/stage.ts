import { type Texture, BufferAttribute, BufferGeometry, Color, type DataTexture, HalfFloatType, InstancedMesh, Mesh, Object3D, PerspectiveCamera, Scene, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Plan } from '../../../perf/tiers';
import { behind } from '../camera/cutaway';
import type { Eye } from '../camera/eye';
import { Bodies } from '../rendering/bodies';
import { LOADERS } from '../rendering/builders';
import { stained, v3 } from '../rendering/kit';
import { reachOf } from '../rendering/atmosphere';
import { CameraMask } from '../rendering/cameraMask';
import { Environment } from '../rendering/environment';
import { Mood } from '../rendering/mood';
import { bothSides, Materials } from '../rendering/pbrMaterials';
import { Pipeline, type Extras } from '../rendering/pipeline';
import { Scenery } from '../rendering/scenery';
import { Shadows } from '../rendering/shadows';
import { shared, type Uniforms } from '../rendering/shared';
import { Shining } from '../rendering/shining';
import { drain, type Slices } from '../rendering/slices';
import { Store } from '../rendering/store';
import { graded, GRAPHICS, type Graphics } from '../config/graphics';
import { sharpen } from '../rendering/sharpen';
import type { Grade } from '../rendering/tiers';
import { Translator, type Due } from '../rendering/translate';
import { BiomeRegistry } from '../world/biomes/registry';
import type { BiomeId, Place } from '../world/plan';
import { biteOf, Turns, Works } from '../world/lodStreaming';
import { Sight } from '../world/sight';
import type { WeatherId } from '../world/weather';
import type { FoeKind } from '../realm/types';
import type { Joints } from './cast';
import { CLASSES, type ClassId } from '../player/classes';
import type { GearLook } from '../equipment/types';
import { roomFor } from './crew';
import type { Blow, How, Hue, Model, More } from './figures';
import { Fx, type Rgb } from './fx';
import { MARK } from './glsl-fx';
import { OWN } from './parts';
import { swatches } from './swatches';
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
const GREY = new Vector3();
/** Milliseconds without a picture after which a clock goes on with the building: nobody looks at the page, or there is nothing to see yet. */
const STILL = 100;
/** Bytes of corners that go to the card within one picture. */
const LOAD = 0.8e6;
const weigh = (m: Mesh): number => {
  // Asking for room costs something by itself.
  let n = (m.geometry.index?.array.byteLength ?? 0) + 3e4;
  // Several numbers of a corner may lie in one and the same list.
  const seen = new Set<unknown>();
  for (const a of Object.values(m.geometry.attributes)) {
    const { array } = (a as { data?: { array: ArrayBufferView } }).data ?? (a as { array: ArrayBufferView });
    if (!seen.has(array)) n += array.byteLength + 3e4;
    seen.add(array);
  }
  return n;
};

/** What a picture is made with, for whoever draws another one than the world. */
export interface Darkroom {
  bodies: Bodies;
  shadows: Shadows;
  pipeline: Pipeline;
}
/**
 * The graphics card and everything that lives in it. It knows nothing of rules: it is told what stands where.
 * The work is done in rendering/: scenery (a place), mood (sky and air), shadows, pipeline (how a picture is put together).
 */
export class Stage {
  /** What everything is drawn by. The player may change it while everybody plays, so nobody keeps a copy of what is in it. */
  readonly grade: Grade;
  readonly fx: Fx;
  /** What every shader reads. */
  readonly shared: Uniforms;
  readonly paint: Materials;
  private readonly translator: Translator;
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
  /** What is built beside the picture, a bite of it in each (world/lodStreaming.ts). */
  readonly works = new Works();
  private readonly turns = new Turns();
  /** Whether the game stands still just now, so that nobody minds a longer bite. */
  idle?: () => boolean;
  private clocked = false;
  /** When the last picture was drawn, and how many milliseconds lie between two of them. */
  private drawn = 0;
  /** It was made beside another stage that still draws on the same canvas. */
  private readonly second: boolean;
  private pace = 1000 / 60;
  private readonly hewn: Uniforms = { uTC: { value: null }, uTN: { value: null }, uHewn: { value: 0 }, uTrimTint: { value: new Vector3(1, 1, 1) } };
  /** What bends the air: heat over lava, shock waves. It is drawn by itself, and the last pass looks through it. */
  private readonly bends = new Scene();
  private readonly extras: Extras = { glow: 1, wound: 0, bends: null, air: 0, blow: 0, grain: 1, edges: 0.5 };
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

  /** `heir` is the stage before this one. It goes on drawing until this one is ready, and both share one renderer: a canvas has no second one, and what is the same need not be translated twice. */
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly plan: Plan,
    wishes: Graphics = GRAPHICS,
    heir?: Stage,
  ) {
    const g = (this.grade = graded(plan.tier, wishes));
    const r = (this.renderer = heir?.renderer ?? new WebGLRenderer({ canvas, antialias: !g.post && g.edges === 'msaa', powerPreference: 'high-performance', stencil: false }));
    this.second = !!heir;
    if (!heir) bothSides(r);
    r.autoClear = false;
    // Asking for errors makes the browser wait for every shader. Only those who write them need that.
    r.debug.checkShaderErrors = import.meta.env.DEV;
    r.setClearColor(new Color(0, 0, 0), 1);
    r.info.autoReset = false;
    this.shared = shared(g);
    this.crisp();
    this.lampAt = this.shared.uLampAt!.value as Vector4[];
    this.lampC = this.shared.uLampC!.value as Vector4[];
    Object.assign(this.shared.uLook!, { by: this.sight });
    this.paint = new Materials(g, this.shared);
    this.translator = new Translator(r);
    this.shadows = new Shadows(g, this.shared);
    this.pipeline = new Pipeline(r, g, plan, this.shared);
    this.store = heir?.store.suits(g) ? heir.store : new Store(r, g, this.pipeline.sheet.geometry, this.times, this.turn);
    if (heir && heir.store === this.store) {
      this.claim();
      if (heir.grade.sharp !== g.sharp) sharpen(r, this.store.pictures(), g.sharp);
    }
    this.surroundings = g.detail > 1 ? new Environment(r, this.pipeline.sheet.geometry, this.shared) : null;
    this.fx = new Fx(g.pool);
    // Whatever the effects want every shader to know has to be here before the first one is made.
    Object.assign(this.shared, (this.fx as { uniforms?: Uniforms }).uniforms);
    this.shining = new Shining(this.fx, this.paint, this.store);
    this.mood = new Mood(this.shared, this.paint);
    this.mask = new CameraMask(this.shared, reachOf(g));
    this.bodies = new Bodies(this.store, this.paint, this.hewn);
    this.bodies.warm = (what, shades) => this.ready(what, shades);
    this.scene.add(this.shining.root, this.bodies.root, this.mood.heaven, this.mood.nothing, this.mood.air, this.mood.weather.root);
    this.shadows.scene.add(this.bodies.shades);
    if (heir) [this.clock, this.world, this.shut] = [heir.clock, heir.world, heir.shut];
  }

  private readonly turn = (bytes: number): Promise<void> => {
    const turn = this.turns.take(bytes, this.still);
    if (!this.clocked) this.tend();
    return turn;
  };
  /** All pictures are ours from now on. */
  private claim(): void {
    this.store.hand(this.grade, this.pipeline.sheet.geometry, this.times, this.turn);
  }

  /** Without more than one dot for each of the screen a leaf is there or it is not. */
  private crisp(): void {
    this.shared.uCrisp!.value = this.grade.edges === 'msaa' ? 0.05 : 0.5;
  }
  /** Other numbers for the same picture: everything that can change where it stands. What has to be built anew for it says `change` in config/graphics.ts, and whoever calls sees to that. */
  async regrade(next: Grade): Promise<void> {
    const { grade } = this;
    const [sharp, bounce] = [grade.sharp !== next.sharp, grade.bounce !== next.bounce];
    Object.assign(grade, next);
    this.mask.far = reachOf(grade);
    this.shadows.fit();
    if (sharp) sharpen(this.renderer, this.pictures(), next.sharp);
    if (bounce) {
      this.scenery?.enter();
      this.returned();
    }
    await this.pipeline.adopt((apart) => this.translate(this.scene, apart));
    this.crisp();
  }
  private *pictures(): Generator<Texture> {
    yield* this.store.pictures();
    yield* this.paint.pictures();
  }
  /** Light that comes back, as much of it as is wished. The lands have written all of theirs before. */
  private returned(): void {
    const { bounce } = this.grade;
    const u = this.shared;
    (u.uEnvK!.value as Vector4).w = bounce === 'full' ? 1 : bounce === 'sky' ? 0.35 : 0;
    if (bounce !== 'off') return;
    // The same from everywhere: nothing tells above from below any more.
    const [sky, earth, side] = [u.uSky!.value, u.uEarth!.value, u.uSide!.value] as Vector3[][];
    for (let n = 0; n < sky!.length; n++) {
      GREY.copy(sky![n]!).add(earth![n]!).add(side![n]!).divideScalar(3);
      for (const all of [sky!, earth!, side!]) all[n]!.copy(GREY);
    }
  }

  /** Nothing lights up the clouds. */
  get calm(): boolean {
    return this.mood.calm;
  }
  set calm(on: boolean) {
    this.mood.calm = this.bodies.calm = on;
    this.shared.uCalm!.value = on ? 1 : 0;
  }
  /** Which weather it is. To be said for every picture: it comes and goes by itself, and in a place one has only just entered it is there already. null: as the land is without any. */
  set weather(id: WeatherId | null) {
    this.mood.turn(id, this.mood.fresh);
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
    this.wants.set(stone ? `${name}!` : name, { name, most, stone });
    return this.bodies.need(name, most, stone);
  }
  joints(name: string): Model['joints'] {
    return this.bodies.joints(name);
  }
  /** How a hero is dressed, to be said for every picture. Which groups of their own body are not drawn; what they wear is then put by the name `gearOf(id)` (art/gearMeshes.ts). */
  wear(id: number, cls: ClassId, dress: GearLook, stone = false): number {
    return this.bodies.wear(id, cls, dress, stone);
  }
  /** Of whoever is put there from now on: how much of an outline is left of them behind leaves and walls, 0 to 3. */
  set hides(much: number) {
    this.bodies.hides = much;
  }
  /** How clearly everybody stands out against the ground, 0 to 1. */
  set seen(much: number) {
    this.shared.uSeen!.value = much;
  }
  /** Everybody who was ever sent for. The stage after this one fetches them as soon as it is seen. */
  readonly wants = new Map<string, { name: string; most: number; stone: boolean }>();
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
      ...LOADERS.map((job) => job({ lands, place, grade, store, beside: (work) => this.beside(work) }).catch(() => {})),
    ];
    let done = 0;
    progress?.(0);
    await Promise.all(jobs.map((j) => j.then(() => progress?.(++done / jobs.length))));
    this.times.load = performance.now() - start;
  }
  /** Lets the graphics card translate everything before the first picture is needed. */
  async ready(what: Object3D = this.scene, shades: Object3D = this.shadows.scene, progress?: (share: number) => void): Promise<void> {
    if (this.gone) return;
    const start = performance.now();
    // Behind the loading screen there is time for all of it.
    if (what === this.scene && this.scenery) await this.finish(this.scenery);
    if (what === this.scene) await Promise.all(this.fx.passes.map((q) => this.translate(q, true)));
    const { map } = this.shadows;
    const { beside } = this.translator;
    const jobs = await this.queue([this.seenAs(what), ...(map ? [{ root: shades, into: map, eye: this.shadows.lantern, scene: this.shadows.scene }] : [])], progress && ((share) => progress(0.9 * share)));
    let done = 0;
    await Promise.all(jobs.map((j) => j.then(() => beside && progress?.((0.9 * ++done) / jobs.length))));
    if (this.gone) return;
    await this.beside(this.warming(what, shades));
    progress?.(1);
    this.times.ready = performance.now() - start;
  }
  /** Everything that belongs to no place: sky, weather, effects and the passes over the finished picture. For a stage that takes over from another one within one picture. */
  async rehearse(): Promise<void> {
    await this.pipeline.ready();
    await this.ready();
  }
  /** What a place has far away. Whoever plays in it does so meanwhile. */
  private async finish(s: Scenery): Promise<void> {
    if (s.later) return;
    s.later = 1;
    await this.beside(s.finish(), true);
    await this.ready(s.far, NOTHING);
    if (!this.gone) s.join();
  }
  /** Some of it in every picture. Without pictures a clock does it, and with longer bites. */
  private beside<T>(work: Slices<T>, idle = false): Promise<T> {
    const all = this.works.add(work, idle);
    if (!this.clocked) this.tend();
    return all;
  }
  /** The same work, but only for as long as this stage is there: what another one has taken over from needs no more places. */
  private *lasting(work: Slices<unknown>): Slices {
    while (!this.gone && !work.next().done) yield;
  }
  /** Nobody waits for a picture just now. */
  private get still(): boolean {
    return this.gone || performance.now() - this.drawn > STILL;
  }
  private tend(): void {
    this.clocked = this.works.busy || this.turns.waiting > 0;
    if (!this.clocked) return;
    const { still } = this;
    if (still) {
      this.turns.open();
      // Whoever waits for the work is told as soon as can be when it is all over.
      this.works.turn(this.gone ? Infinity : this.idle?.() ? 26 : 10);
    }
    setTimeout(() => this.tend(), still ? 0 : STILL / 4);
  }
  /** Has every shader translated that is new, one after the other: putting the text of one together takes a millisecond. The card does the rest beside us, if the browser can. */
  private queue(what: readonly Due[], told?: (share: number) => void): Promise<Promise<unknown>[]> {
    return this.beside(this.translator.all(what, { gone: () => this.gone, told, long: (ms) => this.pause(ms) }));
  }
  private seenAs(root: Object3D, apart = this.pipeline.apart): Due {
    return { root, into: apart ? this.dot : null, eye: this.camera, scene: this.scene };
  }
  /** The card has stood still for so long. Nothing else comes in this picture, and whoever plays gets as many good moments before the next one. */
  private pause(ms: number): void {
    this.works.enough();
    if (!this.still && !this.idle?.()) this.rests = performance.now() + ms;
  }
  private rests = 0;
  /** Where nothing can be translated beside the game: whether it still has to be done for the lands to come. */
  get lacks(): boolean {
    return !this.translator.beside && !this.stocked;
  }
  private stocked = false;
  /** Shaders for all that any land is made of. To be called behind a loading screen, for in a run the next land comes while everybody fights. */
  async stock(progress?: (share: number) => void): Promise<void> {
    if (!this.lacks || this.gone) return;
    this.stocked = true;
    const all = swatches(this.paint);
    const [root, corner] = [new Object3D(), new BufferGeometry()];
    corner.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    for (const { m, many } of all) root.add(many ? new InstancedMesh(corner, m, 1) : new Mesh(corner, m));
    await this.queue([this.seenAs(root)], progress);
    for (const { m } of all) this.paint.drop(m);
    for (const q of root.children) (q as Partial<InstancedMesh>).dispose?.();
    corner.dispose();
  }
  /** A picture of one dot, of the same kind as the large one: a program for the screen is another one than for a picture. */
  private readonly dot = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  /** A program for the screen is another one than for a picture, so it has to know where it will draw. */
  private async translate(what: Object3D, apart: boolean): Promise<void> {
    await Promise.all(await this.queue([this.seenAs(what, apart)]));
  }
  /** Draws every mesh once into a picture of one dot. What the card puts off until then (corners, pictures, the last step of a shader) is done now, and not when somebody turns round in a fight. */
  private *warming(what: Object3D, shades: Object3D): Slices {
    const r = this.renderer;
    // Without a last pass everything is drawn for the screen itself: there with a brush that leaves nothing behind, and only while that screen is ours.
    const bare = !this.pipeline.apart;
    if (bare && this.second && !this.drawn) return;
    const [dot, dark] = [this.dot, this.shadows.map];
    const eye = new PerspectiveCamera();
    eye.layers.enableAll();
    let fresh = 0;
    for (const [root, into] of [[what, bare ? null : dot], [shades, dark]] as const) {
      if (root === shades && !into) continue;
      const list: Mesh[] = [];
      root.traverse((q) => (q as Mesh).isMesh && list.push(q as Mesh));
      for (const q of list) {
        if (this.gone) break;
        const { visible, frustumCulled } = q;
        q.visible = true;
        q.frustumCulled = false;
        r.setRenderTarget(into);
        const color = into ? null : r.state.buffers.color;
        if (color) {
          r.setScissor(0, 0, 1, 1);
          r.setScissorTest(true);
          color.setMask(false);
          color.setLocked(true);
        }
        r.render(q, eye);
        if (color) {
          color.setLocked(false);
          color.setMask(true);
          r.setScissorTest(false);
        }
        r.setRenderTarget(null);
        q.visible = visible;
        q.frustumCulled = frustumCulled;
        // Its corners go to the card now, and that takes the card longer than us.
        if ((fresh += weigh(q)) > LOAD) {
          fresh = 0;
          this.works.enough();
        }
        yield;
      }
    }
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
  /** Builds a place beside the one that is on the screen, a bite of it in every picture. What its lands need has to be loaded before. */
  async prepare(place: Place, light = 1): Promise<Scenery> {
    const s = this.sceneryOf(place, light);
    await this.beside(this.lasting(s.build()));
    if (this.gone) return s;
    s.cull(place.start.x, place.start.z);
    await this.beside(this.lasting(s.sent()));
    await this.ready(s.root, s.shades);
    await this.ready(s.bends, NOTHING);
    // Whoever is only met there.
    await this.ready(this.bodies.root, this.bodies.shades);
    void this.finish(s);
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
    this.returned();
    if (this.shut) s.bars(true);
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
    // Nobody comes by here any more to do it piece by piece.
    if (this.gone) drain(work);
    else if (!work.next().done) this.leaving.push(work);
  }

  /** Bars, if the place has a gate and it is shut. */
  bars(on: boolean): void {
    this.shut = on;
    this.scenery?.bars(on);
  }
  /** Whether they are shut just now, for a place that is built once more. */
  shut = false;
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
    if (this.grade.bounce === 'off') this.returned();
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
    x.grain = this.grade.grain * (this.calm ? 0.8 : 2);
    x.edges = this.grade.vignette;
    this.blow = Math.max(0, this.blow - dt * 3.6);
    this.pipeline.render(this.scene, this.camera, x);
    this.built();
  }
  /** One picture of something else in the place of the world (ui/inventory/studio.ts). The world is as it was when it comes back. */
  instead(paint: (room: Darkroom) => void): void {
    const { bodies, shadows, pipeline } = this;
    this.renderer.info.reset();
    bodies.begin();
    paint({ bodies, shadows, pipeline });
    this.built();
  }
  /** The card draws now, and until the next picture there is time to build. */
  private built(): void {
    const now = performance.now();
    this.pace += (Math.min(50, now - this.drawn) - this.pace) * 0.1;
    this.drawn = now;
    // One heavy thing in a picture is enough: either a picture that has come from the net, or a bite of building.
    if (!this.turns.next() && this.works.busy && now > this.rests) this.works.turn(this.idle?.() ? 14 : biteOf(this.pace));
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

  /** `next`: the stage that goes on with the renderer, and with the pictures when both have the same. */
  dispose(next?: Stage): void {
    if (this.gone) return;
    this.gone = true;
    this.dot.dispose();
    if (this.scenery) this.drop(this.scenery);
    this.leaving.forEach(drain);
    this.bodies.dispose();
    this.shining.dispose();
    this.mood.dispose();
    this.shadows.dispose();
    this.pipeline.dispose();
    this.surroundings?.dispose();
    this.paint.dispose();
    if (next?.store === this.store) next.claim();
    else this.store.dispose();
    for (const k of ['uGrain', 'uFine', 'uLook']) (this.shared[k]!.value as { dispose(): void } | null)?.dispose();
    if (next) return;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
