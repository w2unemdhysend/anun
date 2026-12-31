import { ClampToEdgeWrapping, DataArrayTexture, DataTexture, DataUtils, HalfFloatType, InstancedMesh, LinearFilter, Object3D, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4, type Mesh, type Texture, type WebGLRenderer } from 'three';
import { building as standing, type Stones } from '../stage/build';
import { lighting, skies } from '../stage/field';
import { LOOKS, sunWay, type Look, type Slot } from '../stage/looks';
import type { Part } from '../stage/parts';
import type { Maps } from '../stage/pictures';
import type { Rgb } from '../stage/fx';
import type { BiomeId, Place } from '../world/plan';
import { BUILDERS, LATER } from './builders';
import { FADE } from '../world/lodStreaming';
import { rooflessOf } from './weatherLook';
import { FINE, groundOf } from './ground';
import { Kit } from './kit';
import { LEVELS, type Environment } from './environment';
import { film, LIGHT } from './light';
import type { Code, Materials } from './pbrMaterials';
import { POOLS, type Uniforms } from './shared';
import { drain, type Slices } from './slices';
import type { Skinned, Store } from './store';
import type { Grade } from './tiers';

const BLACK: Rgb = [0, 0, 0];
/** Whoever has walked so many metres may see something new. */
const AGAIN = 3;

type Withers = (kind: 'brush' | 'pod', index: number, gone: boolean) => void;
export interface Adding {
  /** It throws a shadow. `true`: its corners stand where the mesh says. Or a material that puts them where its own one does. */
  casts?: boolean | ShaderMaterial;
  /** Whatever is laid over something else comes after it: 0 solid, 1 marks on the ground, 2 water, 3 and more what is thinner than that. */
  order?: number;
  zone?: 0 | 1;
  /** Not drawn when it is beside the picture. For things in one spot, whose geometry knows its own sphere. */
  culled?: boolean;
}
/** What somebody who builds a part of a place is given, see rendering/builders.ts. */
export interface Building {
  readonly place: Place;
  /** How bright its lamps burn. */
  readonly light: number;
  readonly grade: Grade;
  /** Where pictures come from, for whoever keeps some of his own. */
  readonly store: Store;
  /** What all shaders read. */
  readonly uniforms: Uniforms;
  /** Where the parts of the old kit stand, with the rims around the place. */
  readonly stones: Stones;
  land(zone: 0 | 1): BiomeId;
  look(zone: 0 | 1): Look;
  /** The picture of a surface in one of the two lands, or of the next best one. Its maps are null when they have not come. */
  maps(slot: Slot, zone: 0 | 1): Skinned | null;
  /** A ready set by its folder: old-gold, relief, decals, lava, ice. */
  set(name: string): Maps | null;
  /** Pictures of one size as the sheets of one. The single ones are gone afterwards. */
  stack(maps: readonly Texture[]): Texture;
  /** A material the light of the place shines on. It goes when the place goes. */
  lit(code: Code, uniforms?: Uniforms, defines?: readonly string[], more?: Partial<ShaderMaterial>): ShaderMaterial;
  /** One that shines by itself, or does not care for light. It goes when the place goes, too. */
  bare(code: Code, uniforms?: Uniforms, more?: Partial<ShaderMaterial>): ShaderMaterial;
  /** Puts it into the place and gives back what throws its shadow, if anything does. */
  add(mesh: Mesh, o?: Adding): Mesh | null;
  /** It is given back together with the place. */
  own<T extends { dispose(): void }>(x: T): T;
  /** Called with where the hero is, at once and whenever that has changed by a few metres: the time to hide what is far away. */
  near(job: (x: number, z: number) => void): void;
  /** Called before every picture, with the seconds since the last one. */
  each(job: (dt: number) => void): void;
  /** A group that keeps its own house. `shades` goes into the picture of shadows, `bends` into that of what bends the air. */
  group(root: Object3D, shades?: Object3D, bends?: Object3D): void;
  /** Called when brush has burnt down or a pod has burst, and when they are there again. */
  wither(job: Withers): void;
  /** The old kit does not build these any more: somebody else does. */
  instead(...parts: Part[]): void;
  /** How much of what is far away is there already, 0 to 1: see LATER in rendering/builders.ts. Whatever it stands in for gives way as it comes. */
  readonly come: { value: number };
}
export interface Tools {
  renderer: WebGLRenderer;
  grade: Grade;
  store: Store;
  paint: Materials;
  uniforms: Uniforms;
  times: Record<string, number>;
  surroundings: Environment | null;
  /** The lands that are on the screen just now. */
  shown(): readonly BiomeId[];
}

/** Everything on the card that belongs to one place. It is built in slices, shown within one frame, and given back completely. */
export class Scenery {
  readonly root = new Object3D();
  readonly shades = new Object3D();
  readonly bends = new Object3D();
  readonly lands: readonly [BiomeId, BiomeId];
  readonly looks: readonly [Look, Look];
  /** Whether there is a sky anywhere in it. */
  readonly outside: boolean;
  private readonly things: { dispose(): void }[] = [];
  private readonly paints: ShaderMaterial[] = [];
  /** What it is painted with. */
  get materials(): readonly ShaderMaterial[] {
    return this.paints;
  }
  private readonly watch: ((x: number, z: number) => void)[] = [];
  private readonly beats: ((dt: number) => void)[] = [];
  private readonly fades: Withers[] = [];
  private readonly own: Uniforms = {};
  private kit!: Kit;
  private stones: Stones | null = null;
  /** What is far away, as long as it is not finished. */
  readonly far = new Object3D();
  readonly come = { value: 0 };
  /** 0: nobody has begun with it, 1: somebody is at it, 2: it is here. */
  later: 0 | 1 | 2 = 0;
  private drawn = false;
  private seen = { x: NaN, z: NaN };
  private gone = false;

  constructor(
    readonly place: Place,
    readonly light: number,
    private readonly tools: Tools,
  ) {
    this.lands = [place.biome, place.from ?? place.biome];
    this.looks = [LOOKS[this.lands[0]], LOOKS[this.lands[1]]];
    this.outside = this.looks.some((l) => l.heaven !== null || l.sun !== null);
    this.root.matrixAutoUpdate = this.shades.matrixAutoUpdate = this.bends.matrixAutoUpdate = false;
    tools.store.hold(this.lands, 1);
  }

  *build(): Slices {
    const { grade, uniforms, times } = this.tools;
    const p = this.place;
    const { own } = this;
    let from = performance.now();
    const did = (name: string): void => {
      times[name] = performance.now() - from;
      from = performance.now();
    };
    const f = yield* lighting(p, this.light);
    own.uLight = { value: yield* this.halves(f.a, f.w, f.d) };
    // One picture with three sheets: a shader may read sixteen pictures and no more. The first picture is for whatever reads only that.
    own.uWays = { value: yield* this.halves([f.b, f.c, f.a], f.w, f.d) };
    own.uField = { value: new Vector4(1 / f.w, 1 / f.d, f.w, f.d) };
    did('light');
    if (this.tools.surroundings) yield* this.tools.surroundings.paint(this.lands, this.tools.shown());
    did('surroundings');
    const g = yield* groundOf(p);
    own.uRelief = { value: yield* this.halves(g.data, g.w, g.d) };
    own.uReliefK = { value: new Vector4(1 / ((g.w - 1) * FINE), 1 / ((g.d - 1) * FINE), FINE, p.deep) };
    did('ground');
    const stones = yield* standing(p, { much: grade.much, plain: grade.fine === 0 });
    this.stones = stones;
    did('build');
    // Halls need no sky, but the shader wants to have one.
    const s = this.outside ? yield* skies(p, stones.rims, stones.crowns, !grade.shadow) : { w: 1, d: 1, data: new Float32Array([99, 0, 0, 1]) };
    own.uPlace = { value: yield* this.halves(s.data, s.w, s.d) };
    did('sky');

    const gone = new Set<Part>();
    const ctx = this.building(stones, uniforms, gone, this.root);
    for (const b of BUILDERS) yield* b(ctx);
    did('builders');
    this.kit = new Kit(ctx);
    yield* this.kit.build(gone);
    did('parts');
  }
  /** What is seen only from far away. It hangs in `far` until `join`. */
  *finish(): Slices {
    if (!this.stones || this.gone) return;
    const ctx = this.building(this.stones, this.tools.uniforms, new Set(), this.far);
    this.stones = null;
    for (const b of LATER) {
      if (this.gone) return;
      yield* b(ctx);
    }
  }
  /** Its shaders are translated and its corners are on the card. */
  join(): void {
    this.later = 2;
    if (this.gone) return;
    if (this.far.children.length) this.root.add(...this.far.children);
    // Behind a loading screen nobody has to see it come.
    if (!this.drawn) this.come.value = 1;
    if (this.seen.x === this.seen.x) for (const job of this.watch) job(this.seen.x, this.seen.z);
  }
  private building(stones: Stones, uniforms: Uniforms, gone: Set<Part>, to: Object3D): Building {
    const { grade, store, paint } = this.tools;
    return {
      place: this.place, light: this.light, grade, store, uniforms, stones, come: this.come,
      land: (zone) => this.lands[zone],
      look: (zone) => this.looks[zone],
      maps: (slot, zone) => store.skin(this.lands[zone], slot),
      set: (name) => store.ready(name),
      stack: (maps) => store.stack(maps),
      lit: (code, own, defines, more) => {
        const m = paint.lit(code, own, defines, more);
        this.paints.push(m);
        return m;
      },
      bare: (code, own, more) => {
        const m = paint.loose(code, own, more);
        this.paints.push(m);
        return m;
      },
      add: (mesh, o = {}) => this.add(mesh, o, to),
      own: (x) => {
        this.things.push(x);
        return x;
      },
      near: (job) => {
        this.watch.push(job);
        if (this.seen.x === this.seen.x) job(this.seen.x, this.seen.z);
      },
      each: (job) => void this.beats.push(job),
      wither: (job) => void this.fades.push(job),
      group: (root, shades, bends) => {
        this.root.add(root);
        if (shades) this.shades.add(shades);
        if (bends) this.bends.add(bends);
      },
      instead: (...parts) => parts.forEach((q) => gone.add(q)),
    };
  }
  private add(mesh: Mesh, { casts, order = 0, culled = false }: Adding, to: Object3D): Mesh | null {
    mesh.frustumCulled = culled;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = order;
    to.add(mesh);
    if (!casts || !this.tools.grade.shadow) return null;
    const m = casts === true ? this.solid : casts;
    let shade: Mesh;
    if (mesh instanceof InstancedMesh) {
      const q = new InstancedMesh(mesh.geometry, m, 0);
      q.instanceMatrix = mesh.instanceMatrix;
      q.count = mesh.count;
      shade = q;
    } else shade = mesh.clone(false);
    shade.material = m;
    shade.frustumCulled = culled;
    shade.matrixAutoUpdate = false;
    shade.matrix.copy(mesh.matrix);
    this.shades.add(shade);
    return shade;
  }
  private plain: ShaderMaterial | null = null;
  /** For everything that stands where its corners say. */
  private get solid(): ShaderMaterial {
    if (!this.plain) this.things.push((this.plain = new ShaderMaterial({ vertexShader: SOLID, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' })));
    return this.plain;
  }
  /** One sheet, or several of the same size on top of each other. */
  private *halves(from: Float32Array | readonly Float32Array[], w: number, h: number): Slices<DataTexture | DataArrayTexture> {
    const sheets = from instanceof Float32Array ? [from] : from;
    const n = w * h * 4;
    const to = new Uint16Array(n * sheets.length);
    let work = 0;
    for (const [q, s] of sheets.entries())
      for (let i = 0; i < n; i++) {
        // Half a number goes no further than that, and three writes a line for each one that wants to.
        to[q * n + i] = DataUtils.toHalfFloat(Math.max(-65504, Math.min(65504, s[i]!)));
        if (++work % 24576 === 0) yield;
      }
    const map = sheets === from ? new DataArrayTexture(to, w, h, sheets.length) : new DataTexture(to, w, h);
    map.format = RGBAFormat;
    map.type = HalfFloatType;
    map.minFilter = map.magFilter = LinearFilter;
    map.wrapS = map.wrapT = ClampToEdgeWrapping;
    map.needsUpdate = true;
    this.things.push(map);
    return map;
  }

  /** Sends its fields to the card before they are needed, one at a time. */
  *sent(): Slices {
    for (const q of Object.values(this.own))
      if (q.value instanceof DataTexture || q.value instanceof DataArrayTexture) {
        this.tools.renderer.initTexture(q.value);
        yield;
      }
  }

  /** The shaders read its numbers from now on. */
  enter(): void {
    const u = this.tools.uniforms;
    for (const [k, v] of Object.entries(this.own)) {
      if (v.value instanceof Vector4) (u[k]!.value as Vector4).copy(v.value);
      else u[k]!.value = v.value;
    }
    this.looks.forEach((l, n) => {
      for (const [k, v] of [['uSky', l.sky], ['uEarth', l.earth], ['uSide', LIGHT[this.lands[n]!].side], ['uSunWay', sunWay(l)], ['uSunHue', l.sun?.hue ?? BLACK]] as const) (u[k]!.value as Vector3[])[n]!.set(...v);
    });
    (u.uAir!.value as Vector4).z = this.outside ? 1 : 0;
    (u.uRoofless!.value as Vector2).set(...rooflessOf(this.place));
    const [a, b] = [LIGHT[this.lands[0]], LIGHT[this.lands[1]]];
    (u.uWet!.value as Vector4).set(a.wet, b.wet, a.rain, b.rain);
    const polish = (n: 0 | 1): number => film(this.tools.store.skin(this.lands[n], 'floor')?.skin ?? null).coat * 0.8;
    (u.uPolish!.value as Vector2).set(polish(0), polish(1));
    const env = this.tools.surroundings;
    if (env) (u.uEnvK!.value as Vector4).set(Math.max(0, env.layer(this.lands[0])), Math.max(0, env.layer(this.lands[1])), LEVELS - 1, 1);
  }

  /** Whatever moves by itself. */
  move(dt: number): void {
    this.drawn = true;
    if (this.later === 2 && this.come.value < 1) this.come.value = Math.min(1, this.come.value + dt / FADE);
    for (const job of this.beats) job(dt);
  }
  /** Hides what is too far away from here, and finds the pools that are near. */
  cull(x: number, z: number): void {
    if (Math.hypot(x - this.seen.x, z - this.seen.z) < AGAIN) return;
    this.seen.x = x;
    this.seen.z = z;
    for (const job of this.watch) job(x, z);
    const pools = this.tools.uniforms.uPool!.value as Vector4[];
    for (const q of pools) q.w = 0;
    let n = 0;
    for (const reach of [24, 60]) for (const w of this.place.water) {
      const d = Math.hypot(w.x - x, w.z - z);
      if (w.r && n < POOLS && d < reach && (reach < 30 || d >= 24)) pools[n++]!.set(w.x, w.y + 0.13, w.z, w.r);
    }
  }

  bars(on: boolean): void {
    this.kit.bars(on);
  }
  wither(kind: 'brush' | 'pod', index: number, gone: boolean): void {
    this.kit.wither(kind, index, gone);
    for (const job of this.fades) job(kind, index, gone);
  }
  bounce(index: number, now: number): void {
    this.kit.bounce(index, now);
  }

  dispose(): void {
    drain(this.leave());
  }
  /** Gives everything back to the card, a little at a time. */
  *leave(): Slices {
    if (this.gone) return;
    this.gone = true;
    this.root.removeFromParent();
    this.shades.removeFromParent();
    this.bends.removeFromParent();
    this.root.clear();
    this.far.clear();
    this.stones = null;
    this.bends.clear();
    this.shades.clear();
    this.watch.length = this.beats.length = this.fades.length = 0;
    for (const m of this.paints) this.tools.paint.drop(m);
    this.tools.store.hold(this.lands, -1);
    for (const x of this.things) {
      x.dispose();
      yield;
    }
  }
}

/** Corners that stand where the mesh says. */
const SOLID = /* glsl */ `
void main() {
  vec4 w = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  w = instanceMatrix * w;
  #endif
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * w;
}`;
