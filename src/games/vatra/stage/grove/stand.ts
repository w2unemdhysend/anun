import { BufferAttribute, DataTexture, DoubleSide, EqualDepth, FloatType, InstancedBufferGeometry, Mesh, NearestFilter, Object3D, RedFormat, RGBAFormat, ShaderMaterial, Sphere, Vector3, Vector4, type Camera, type WebGLRenderer } from 'three';
import type { Building } from '../../rendering/scenery';
import type { Slices } from '../../rendering/slices';
import { TIERS } from '../../../../perf/tiers';
import { around, WAYS } from '../../art/vegetation';
import { aloftAt } from '../../world/beyond';
import type { BiomeId } from '../../world/plan';
import { luck } from '../../world/chance';
import { wallAt } from '../../world/ground';
import { broken, REACH } from '../../camera/cutaway';
import { CRAFT } from '../relief/lands';
import type { Sight as Gaze } from '../../world/sight';
import { LYING, planting, reachOf, seat, sortsOf, thinned, type Standing } from '../../world/thicket';
import { sawn, stumpOf, type Corners } from './crown';
import { BAKED, FINE_SKIN, nurseryOf, type Sort } from './nursery';
import { BOOK, PLANT } from './plant-code';

/** How a plant moves and what light does to it. */
interface Nature {
  /** Metres its top gives way in a storm, at size 1, and how far its leaves flutter. */
  give: number;
  flutter: number;
  rough: number;
  /** How much light goes through its leaves, and how much their colours differ. */
  through: number;
  vary: number;
  hangs?: boolean;
  fungus?: boolean;
  /** Those with a dark leaf get more of what light there is, or they would be black holes in a dark wood: 1 is twice as much. */
  lift?: number;
}
const TREE: Nature = { give: 0.42, flutter: 0.05, rough: 0.62, through: 0.8, vary: 0.55 };
const FERN: Nature = { give: 0.24, flutter: 0.02, rough: 0.6, through: 0.85, vary: 0.34 };
const BUSH: Nature = { give: 0.12, flutter: 0.018, rough: 0.68, through: 0.6, vary: 0.4 };
const STIFF: Nature = { give: 0.015, flutter: 0, rough: 0.5, through: 0.35, vary: 0.16 };
const FUNGUS: Nature = { give: 0.004, flutter: 0, rough: 0.5, through: 0.85, vary: 0.22, fungus: true };
const DEAD: Nature = { give: 0.02, flutter: 0, rough: 0.9, through: 0.1, vary: 0.2 };
const IVY: Nature = { give: 0.1, flutter: 0.022, rough: 0.5, through: 0.75, vary: 0.42, hangs: true };
/** Flowers: their colours are their own, and hardly differ. */
const BLOOM: Nature = { give: 0.12, flutter: 0.006, rough: 0.6, through: 0.95, vary: 0.12 };
const NATURE: Partial<Record<Sort, Nature>> = {
  fig: { ...TREE, lift: 0.3 }, figledge: { ...TREE, lift: 0.3 }, palm: { ...TREE, give: 0.7, vary: 0.25 }, treefern: { ...TREE, give: 0.3, flutter: 0.03, vary: 0.3 }, willow: { ...TREE, give: 0.7, flutter: 0.09 }, pinedead: { ...TREE, give: 0.2 }, bare: { ...TREE, give: 0.24 }, acacia: { ...TREE, give: 0.16 }, cypress: { ...TREE, give: 0.4, vary: 0.35, through: 1, lift: 0.5 },
  banana: { ...FERN, give: 0.4, vary: 0.25 }, elephant: { ...FERN, give: 0.2, vary: 0.25 }, monstera: { ...FERN, give: 0.12, vary: 0.25 }, heliconia: { ...FERN, give: 0.3 }, reed: { ...FERN, give: 0.7, through: 0.6 }, cattail: { ...FERN, give: 0.55, through: 0.5 },
  bilberry: { ...BUSH, lift: 1 }, sage: BUSH, thorn: { ...BUSH, through: 0.35 }, holly: { ...BUSH, rough: 0.42 }, heather: BUSH, birch: BUSH,
  bromeliad: STIFF, agave: STIFF, aloe: STIFF, barrel: STIFF, lily: { ...STIFF, rough: 0.35 }, cushion: { ...STIFF, rough: 1 }, haircap: { ...STIFF, rough: 1, through: 0.6 }, liverwort: { ...STIFF, rough: 0.4 }, reindeer: { ...STIFF, rough: 1 },
  ginger: { ...BLOOM, give: 0.3 }, flamingo: BLOOM, fireweed: { ...BLOOM, give: 0.34 }, anemone: BLOOM, sowbread: BLOOM, iris: { ...BLOOM, give: 0.24 }, kingcup: BLOOM, lavender: BLOOM, statice: BLOOM, sunny: BLOOM, cotton: { ...BLOOM, give: 0.2 },
  edelweiss: BLOOM, bluebell: BLOOM, snowdrop: BLOOM,
  twigs: DEAD, stump: DEAD, mosslog: DEAD, rootfan: DEAD,
  vine: { ...IVY, give: 0 }, ivy: { ...IVY, give: 0 }, creeper: { ...IVY, give: 0 }, ivyfall: IVY, pothos: IVY, beard: { ...IVY, give: 0.3, rough: 0.9 },
  giant: FUNGUS, parasol: FUNGUS, funnel: FUNGUS, spire: FUNGUS, agaric: FUNGUS, chanterelle: FUNGUS, deceiver: FUNGUS, coral: { ...FUNGUS, vary: 0.4 }, inkcap: FUNGUS, elfcup: { ...FUNGUS, vary: 0.12 }, pod: { ...FUNGUS, rough: 0.8 }, shelf: FUNGUS,
};
/** A bough of a conifer is wide: were each of another brightness, one would see leaves as large as a man. */
const BOUGH: Nature = { ...TREE, vary: 0.28, lift: 0.6 };
const CONIFERS: ReadonlySet<Sort> = new Set<Sort>(['pine', 'pinetier', 'pineroots', 'spruce', 'sapling']);
const natureOf = (s: Sort): Nature => NATURE[s] ?? (CONIFERS.has(s) ? BOUGH : null) ?? (BAKED[s].kind === 'tree' ? TREE : FERN);

type Rgb = readonly [number, number, number];
/** What a land makes of its plants: moss on wood and how much of it, the colour of the light in the leaves, the glow of what glows, snow. */
interface Air {
  moss?: readonly [number, number, number, number];
  hue?: Rgb;
  shine?: Rgb;
  snow?: number;
}
const AIR: Partial<Record<BiomeId, Air>> = {
  jungle: { moss: [0.05, 0.078, 0.02, 0.9], hue: [1.25, 1.85, 0.72] },
  pinewood: { moss: [0.044, 0.066, 0.022, 0.62], hue: [0.92, 0.95, 0.85] },
  ashwood: { moss: [0.07, 0.066, 0.026, 0.34], hue: [1.04, 0.96, 0.85] },
  fungal: { moss: [0.03, 0.06, 0.05, 0.2], shine: [0.16, 1.05, 0.95] },
  canals: { moss: [0.045, 0.066, 0.026, 0.6], hue: [0.9, 0.94, 0.8] },
  citadel: { moss: [0.08, 0.08, 0.035, 0.12], hue: [1, 0.96, 0.8] },
  coast: { moss: [0.06, 0.066, 0.032, 0.42], hue: [0.95, 0.94, 0.8] },
  dunes: { hue: [1.05, 0.95, 0.74] },
  glacier: { hue: [0.92, 0.94, 0.92], snow: 0.85 },
  astral: { shine: [0.6, 0.35, 1.25], hue: [0.85, 0.85, 1.1] },
  crypts: { hue: [0.9, 0.92, 0.85], shine: [0.5, 0.75, 0.6] },
  catacombs: { hue: [0.95, 0.92, 0.85], shine: [0.7, 0.65, 0.4] },
};
/** Parts of its reach at which the second and the third level come, and how long that takes. */
const LEVEL = [1, 2.5] as const;
const LONG = 1.14;
/** Metres around the hero in which plants throw shadows. */
const SHADE = 24;
const { min, max, abs, hypot, ceil, sin, cos, round } = Math;
/** The view from above cuts trees at this height (at size 1). What their wood looks like, as a root of the light. */
const CUT = 1.35;
const cutOf = (s: Sort): number => (s === 'banyan' ? 0.22 : CUT);
const WOOD = [0.62, 0.52, 0.4] as const;
const MOST = BOOK.side * (BOOK.side - 1);

/** What one picture shows: the list for the card, and the calls that go with it. */
class Sight {
  readonly data = new Float32Array(BOOK.side * BOOK.side);
  readonly map = new DataTexture(this.data, BOOK.side, BOOK.side, RedFormat, FloatType);
  readonly n: Int32Array;
  private readonly at: Int32Array;
  readonly starts: Int32Array;
  readonly counts: Int32Array;
  readonly many: Int32Array;
  calls = 0;
  corners = 0;
  constructor(models: number) {
    this.n = new Int32Array(models);
    this.at = new Int32Array(models);
    this.starts = new Int32Array(models);
    this.counts = new Int32Array(models);
    this.many = new Int32Array(models);
    this.map.minFilter = this.map.magFilter = NearestFilter;
  }
  /** n has been counted: every model gets its part of the list. */
  open(from: Int32Array, long: Int32Array, order: Int32Array): void {
    let sum = 0;
    this.calls = this.corners = 0;
    for (const m of order) {
      const n = (this.n[m] = min(this.n[m]!, MOST - sum));
      this.at[m] = sum;
      this.data[MOST + m] = sum;
      sum += n;
      if (!n) continue;
      this.starts[this.calls] = from[m]! * 4;
      this.counts[this.calls] = long[m]!;
      this.many[this.calls++] = n;
      this.corners += n * long[m]!;
    }
  }
  put(m: number, plant: number): void {
    if (this.n[m]! <= 0) return;
    this.n[m]!--;
    this.data[this.at[m]!++] = plant;
  }
}

/** All plants of a place in one call, and one more for their shadows. */
export class Stand {
  readonly root = new Object3D();
  readonly shades = new Object3D();
  /** For each plant: x, y, z, its middle above that, its radius, metres in which it is close, metres after which it is gone, first model. */
  private readonly far: Float32Array;
  private readonly levels: Uint8Array;
  private readonly gone: Uint8Array;
  private readonly which: Uint8Array;
  private readonly mask: Uint8Array;
  /** The model of what is left of a tree without its crown, 0 for whatever has none. */
  private readonly stumps: Uint8Array;
  private readonly from: Int32Array;
  private readonly long: Int32Array;
  /** The models, those for near by first: they hide what comes after them. */
  private readonly order: Int32Array;
  private readonly sight: Sight;
  private readonly dark: Sight | null;
  private readonly mesh: Mesh;
  private readonly shade: Mesh | null = null;
  private readonly lens = { value: 1 };
  private tall = 0.5;
  private aspect = 2;

  static *grow(ctx: Building): Slices<Stand | null> {
    let list = thinned(yield* planting(ctx.place), ctx.grade.much);
    // A model that has not arrived is missing, and not the whole wood with it.
    const missing = new Set((sortsOf(list) as Sort[]).filter((n) => !nurseryOf(ctx.store).lods(n, ctx.grade)));
    const wanted = sortsOf(list) as Sort[];
    if (missing.size) list = list.filter((q) => !missing.has(q.sort as Sort));
    if (!list.length) return null;
    // Weak devices draw the land outside with a coarser net, and what stands there has to stand in that.
    const step = TIERS.indexOf(ctx.grade.tier) < 2 ? 2 : 1;
    if (step > 1) list = list.map((q) => { const y = q.out ? seat(ctx.place, q.sort, q.x, q.z, q.size, step) : NaN; return y === y ? { ...q, y } : q; });
    /* The ground around everything that touches it. */
    const grounds = new Float32Array(list.length * (1 + 2 * WAYS));
    for (const [n, q] of list.entries()) {
      const reach = q.hung || natureOf(q.sort as Sort).hangs ? 0 : reachOf(q.sort, q.size);
      if (reach) around(ctx.place, q.x, q.y, q.z, reach, step, grounds.subarray(n * (1 + 2 * WAYS), (n + 1) * (1 + 2 * WAYS)));
      if (n % 400 === 399) yield;
    }
    const nursery = nurseryOf(ctx.store);
    const names = sortsOf(list) as Sort[];
    const sheets = nursery.picture(wanted);
    if (!sheets) return null;
    const got = names.map((n) => nursery.lods(n, ctx.grade));
    if (got.some((q) => !q)) return null;
    nursery.hold(wanted, 1);
    ctx.own({ dispose: () => nursery.hold(wanted, -1) });

    /* One heap of corners. For what is cut across the last one of a sort is its stump. */
    const lods = got as Corners[][];
    const cut = new Set<Sort>();
    // Whatever stands high is cut across for the view from above: this closes the cut.
    for (const [k, name] of names.entries()) if (BAKED[name].high > 2.6 && !natureOf(name).hangs) {
      lods[k] = lods[k]!.map((q) => sawn(q, cutOf(name), BAKED[name].kind === 'tree' ? WOOD : null));
      const stump = stumpOf(lods[k]![min(1, lods[k]!.length - 1)]!, cutOf(name));
      if (stump) {
        lods[k]!.push(stump);
        cut.add(name);
      }
      yield;
    }
    const models = lods.flat();
    if (models.length > BOOK.side) throw new Error('more models than the list has room for');
    const [corners, faces] = [models.reduce((n, q) => n + q.position.length / 3, 0), models.reduce((n, q) => n + q.index.length, 0)];
    const heap = { position: new Float32Array(corners * 3), aNor: new Int8Array(corners * 4), uv: new Float32Array(corners * 2), aHow: new Uint8Array(corners * 4), aTint: new Uint8Array(corners * 4), index: new Uint32Array(faces) };
    const [from, long] = [new Int32Array(models.length), new Int32Array(models.length)];
    let [v, i] = [0, 0];
    for (const [m, q] of models.entries()) {
      const n = q.position.length / 3;
      heap.position.set(q.position, v * 3);
      heap.aNor.set(q.normal, v * 4);
      for (let c = 0; c < n; c++) heap.aNor[(v + c) * 4 + 3] = m;
      heap.uv.set(q.uv, v * 2);
      heap.aHow.set(q.how, v * 4);
      heap.aTint.set(q.tint, v * 4);
      for (let c = 0; c < q.index.length; c++) heap.index[i + c] = q.index[c]! + v;
      [from[m], long[m]] = [i, q.index.length];
      v += n;
      i += q.index.length;
      yield;
    }
    const g = ctx.own(new InstancedBufferGeometry());
    g.setAttribute('position', new BufferAttribute(heap.position, 3));
    g.setAttribute('aNor', new BufferAttribute(heap.aNor, 4, true));
    g.setAttribute('uv', new BufferAttribute(heap.uv, 2));
    g.setAttribute('aHow', new BufferAttribute(heap.aHow, 4, true));
    g.setAttribute('aTint', new BufferAttribute(heap.aTint, 4, true));
    g.setIndex(new BufferAttribute(heap.index, 1));
    // The library draws nothing: the calls come after it, see `calls`.
    g.instanceCount = 0;
    g.boundingSphere = new Sphere(new Vector3(), 1e5);
    yield;
    return new Stand(ctx, list, grounds, names, lods, cut, g, from, long, sheets);
  }

  private constructor(private readonly ctx: Building, readonly list: readonly Standing[], grounds: Float32Array, names: readonly Sort[], lods: readonly Corners[][], cut: ReadonlySet<Sort>, g: InstancedBufferGeometry, from: Int32Array, long: Int32Array, sheets: { names: string[]; colour: unknown; rough: unknown }) {
    const { grade } = ctx;
    [this.from, this.long] = [from, long];
    const sheet = (n: string | undefined): number => max(0, sheets.names.indexOf(n ?? FINE_SKIN));
    /* What each model is like. */
    const models = new Float32Array(from.length * 16);
    const first = new Map<string, number>();
    let m = 0;
    for (const [k, name] of names.entries()) {
      const [b, q] = [BAKED[name], natureOf(name)];
      first.set(name, m);
      const all = lods[k]!.length, n = all - (cut.has(name) ? 1 : 0);
      for (let l = 0; l < all; l++, m++) {
        // Whoever has fewer levels begins with a coarser one.
        const [a, z] = l === n ? [-2, 1e5] : [l ? LEVEL[l - 1]! : -2, l < n - 1 ? LEVEL[l]! : 1e5];
        const spray = grade.fine === 2 && l === 0 ? b.leaf : (b.spray ?? b.leaf);
        models.set([
          b.high - (q.hangs ? min(0, b.low) : 0), q.give, q.flutter, q.hangs ? 1 : LYING.has(name) ? -1 : 0,
          sheet(b.bark), sheet(spray), sheet(FINE_SKIN), q.fungus ? 1 : (q.lift ?? 0) * 0.25,
          q.rough, q.through, q.vary, cutOf(name),
          a, a > 0 ? a * LONG : -1, z, z * LONG,
        ], m * 16);
      }
    }
    const level = (m: number): number => models[m * 16 + 12]!;
    this.order = Int32Array.from({ length: from.length }, (_, k) => k).sort((a, b) => level(a) - level(b));
    const book = ctx.own(new DataTexture(models, 4, from.length, RGBAFormat, FloatType));
    /* Where each plant stands. */
    const rows = ceil(list.length / BOOK.row);
    const at = new Float32Array(BOOK.row * BOOK.dots * rows * 4);
    this.far = new Float32Array(list.length * 8);
    this.levels = new Uint8Array(list.length);
    this.gone = new Uint8Array(list.length);
    this.which = new Uint8Array(list.length);
    this.mask = new Uint8Array(list.length);
    this.stumps = new Uint8Array(list.length);
    for (const [n, q] of list.entries()) {
      const name = q.sort as Sort;
      const b = BAKED[name];
      const hangs = !!natureOf(name).hangs;
      const [lo, hi] = [hangs ? min(0, b.low) * q.size : 0, max(0, b.high) * q.size];
      const high = hi - lo;
      // Nobody comes close to the leaves of a crown that begins high up.
      const lofty = (b.crown?.lo[1] ?? 0) * q.size > 3.6;
      const near = high > 4 ? (CONIFERS.has(name) ? 9 : lofty ? 6.5 : 8) : high > 1.5 ? 9 : high > 0.6 ? 6.5 : 4.5;
      // Trees make the outline of a land: they are there for as long as walls are (`Grade.lods`), every second one of them. What is small ends before that.
      const [whole, plain] = grade.lods;
      const reach = high > 4 ? max(grade.far, plain) * (q.out && luck(round(q.x * 3), round(q.z * 3), 402) < 0.5 ? 0.62 : 1) : min(whole, high > 1.5 ? 54 : high > 0.6 ? 38 : high > 0.25 ? 26 : 15);
      const all = lods[names.indexOf(name)]!.length - (cut.has(name) ? 1 : 0);
      // What stands on the hill over a tunnel goes with it, whole.
      const aloft = q.out && aloftAt(ctx.place, q.x, q.z);
      at.set([q.x, q.y, q.z, q.size, cos(q.turn), sin(q.turn), q.lx, q.lz, q.own, q.dry, q.glow, grounds[n * (1 + 2 * WAYS)]!, q.zone + 2 * round((q.hung || hangs ? 0 : reachOf(name, q.size)) * 16), near, reach, aloft ? 2 : /roots$|ledge$/.test(name) ? -1 : q.hung], n * BOOK.dots * 4);
      at.set(grounds.subarray(n * (1 + 2 * WAYS) + 1, (n + 1) * (1 + 2 * WAYS)), n * BOOK.dots * 4 + 16);
      this.far.set([q.x, q.y, q.z, (lo + hi) / 2, hypot(b.wide * q.size, high / 2) + 0.4 + high * hypot(q.lx, q.lz) * 0.5, near, reach, high], n * 8);
      this.which[n] = first.get(name)!;
      this.stumps[n] = high > 3.4 && !aloft && !hangs && cut.has(name) ? first.get(name)! + all : 0;
      this.levels[n] = all;
    }
    const plants = ctx.own(new DataTexture(at, BOOK.row * BOOK.dots, rows, RGBAFormat, FloatType));
    for (const t of [book, plants]) {
      t.minFilter = t.magFilter = NearestFilter;
      t.needsUpdate = true;
    }

    /* What they are painted with. */
    this.sight = new Sight(from.length);
    ctx.own(this.sight.map);
    const air = [AIR[ctx.land(0)] ?? {}, AIR[ctx.land(1)] ?? {}];
    const uniforms = {
      uPlants: { value: plants }, uModels: { value: book }, uSkin: { value: sheets.colour }, uRough: { value: sheets.rough }, uLens: this.lens,
      uMossy: { value: air.map((q) => new Vector4(...(q.moss ?? [0, 0, 0, 0]))) }, uHue: { value: air.map((q) => new Vector3(...(q.hue ?? [1, 1, 1]))) }, uShine: { value: air.map((q) => new Vector3(...(q.shine ?? [0.4, 0.8, 0.7]))) }, uSnow: { value: air.map((q) => q.snow ?? 0) },
    };
    /* The ground they come out of, for the feet of all of them. */
    const zones = ctx.place.from ? ([0, 1] as const) : ([0] as const);
    const soil = zones.map((zone) => ctx.maps('earth', zone));
    const soiled = grade.detail > 0 && soil.every((q) => q?.maps?.uC);
    if (soiled) Object.assign(uniforms, {
      uSoil: { value: soil[0]!.maps!.uC }, uSoil1: { value: (soil[1] ?? soil[0])!.maps!.uC },
      uSoilK: { value: [0, 1].map((n) => { const q = soil[n] ?? soil[0]!; return new Vector4(...q.skin.tint, 1 / q.skin.metres); }) },
      uSoilM: { value: ([0, 1] as const).map((n) => { const q = CRAFT[ctx.land(zones[n] ?? 0)]; return new Vector4(...q.moss, q.mossy); }) },
    });
    const [seen, ways] = [{ ...uniforms, uSeen: { value: this.sight.map } }, [...(soiled ? ['SOILED'] : []), ...(grade.post ? ['SOFT'] : []), ...(sheets.rough ? ['BARKED'] : [])]];
    const paint = ctx.lit(PLANT, seen, ways, { side: DoubleSide, alphaToCoverage: grade.post, ...(grade.post ? { depthWrite: false, depthFunc: EqualDepth } : {}) });
    // Leaves are too small for mirrors and for the softest of shadows.
    paint.defines.DETAIL = min(1, paint.defines.DETAIL as number);
    if ('SHADOWS' in paint.defines) paint.defines.SHADOWS = 0;
    this.mesh = this.shown(g, paint, this.sight);
    this.root.add(this.mesh);
    if (grade.post) {
      // Leaves lie before leaves: how far away they are comes first, before everything else, and light only for those one sees.
      const first = this.shown(g, ctx.lit(PLANT, seen, [...ways, 'FIRST'], { side: DoubleSide, alphaToCoverage: true, colorWrite: false }), this.sight);
      first.renderOrder = -1;
      this.mesh.renderOrder = 1;
      this.mesh.add(first);
    }
    this.mesh.onBeforeRender = (_r, _s, camera: Camera) => {
      const e = camera.projectionMatrix.elements;
      this.tall = 1 / e[5]!;
      this.aspect = e[5]! / e[0]!;
    };
    this.dark = null;
    if (grade.shadow) {
      this.dark = new Sight(from.length);
      ctx.own(this.dark.map);
      const m = ctx.lit({ vertex: PLANT.shade, fragment: '' }, { ...uniforms, uSeen: { value: this.dark.map } }, [], { side: DoubleSide });
      m.fragmentShader = PLANT.dark;
      this.shade = this.shown(g, m, this.dark);
      this.shades.add(this.shade);
    }
    for (const q of [this.root, this.shades]) q.matrixAutoUpdate = false;
  }

  private shown(g: InstancedBufferGeometry, m: ShaderMaterial, s: Sight): Mesh {
    const mesh = new Mesh(g, m);
    mesh.name = 'plants';
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // Everything is bound by now: the program, the corners, the pictures.
    mesh.onAfterRender = (renderer: WebGLRenderer) => {
      if (!s.calls) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const many = renderer.extensions.get('WEBGL_multi_draw') as WEBGL_multi_draw | null;
      if (many) many.multiDrawElementsInstancedWEBGL(gl.TRIANGLES, s.counts, 0, gl.UNSIGNED_INT, s.starts, 0, s.many, 0, s.calls);
      else for (let c = 0; c < s.calls; c++) gl.drawElementsInstanced(gl.TRIANGLES, s.counts[c]!, gl.UNSIGNED_INT, s.starts[c]!, s.many[c]!);
      renderer.info.update(s.corners, gl.TRIANGLES, 1);
    };
    return mesh;
  }

  /** Brush has burnt down or a pod has burst, or they have grown again. `index` counts as in the plan. */
  wither(kind: 'brush' | 'pod', index: number, gone: boolean): void {
    this.list.forEach((q, n) => {
      if (q[kind] === index) this.gone[n] = gone ? 1 : 0;
    });
  }

  /** Whether nothing of its crown is left. The shader asks the same way. */
  private bare(gaze: Gaze, n: number, eye: Vector3, hero: Vector3): boolean {
    const o = n * 8;
    const [x, y, z] = [this.far[o]!, this.far[o + 1]!, this.far[o + 2]!];
    if (hypot(x - hero.x, z - hero.z) > REACH.house + 12) return false;
    return broken(this.ctx.place, gaze, { x, y: y + cutOf(this.list[n]!.sort as Sort) * this.list[n]!.size + 1.4, z }, eye, hero, 1, wallAt(this.ctx.place, x, z) < 0 ? REACH.house + 5 : REACH.tree, y) > 0.97;
  }

  /** Which plants are in the picture, and how fine each of them has to be. */
  move(eye: Vector3, right: Vector3, up: Vector3, hero: Vector3, iso: number, gaze?: Gaze): void {
    const { far, levels, which, gone, sight, dark, ctx } = this;
    const { fine, detail } = ctx.grade;
    const lens = (this.lens.value = this.tall / 0.6 / (fine === 2 ? 1 : detail ? 0.75 : 0.6));
    const [fx, fy, fz] = [up.y * right.z - up.z * right.y, up.z * right.x - up.x * right.z, up.x * right.y - up.y * right.x];
    const [ty, tx] = [this.tall * 1.03, this.tall * this.aspect * 1.03];
    const [ny, nx] = [1 / hypot(1, ty), 1 / hypot(1, tx)];
    const N = levels.length;
    sight.n.fill(0);
    dark?.n.fill(0);
    /* First how many of each there are, then the list. The answer of the first round is kept in `mask`: one bit for each level, the fourth and fifth for the shadow, the sixth for the stump. */
    const mask = this.mask;
    for (let n = 0; n < N; n++) {
      mask[n] = 0;
      if (gone[n]) continue;
      const o = n * 8;
      const [x, y, z] = [far[o]! - eye.x, far[o + 1]! + far[o + 3]! - eye.y, far[o + 2]! - eye.z];
      const r = far[o + 4]!;
      const depth = x * fx + y * fy + z * fz;
      const all = levels[n]!;
      const m = which[n]!;
      if (depth > -r) {
        const [a, b] = [abs(x * right.x + y * right.y + z * right.z), abs(x * up.x + y * up.y + z * up.z)];
        // The shader measures from a little above the foot.
        const e = hypot(x, y, z) * lens;
        if ((a - depth * tx) * nx <= r && (b - depth * ty) * ny <= r && e < far[o + 6]! + r) {
          const k = far[o + 5]!;
          // Behind the shoulder it is measured from the very point the shader takes: a level that is not to be seen is not sent.
          const same = iso === 0, slack = same ? 0.01 : (r * lens) / k;
          const t = (same ? hypot(x, far[o + 1]! + far[o + 7]! * (far[o + 3]! < 0 ? -0.4 : 0.3) - eye.y, z) * lens : e) / k;
          let bits = 0;
          // From above nothing else is left of a tree that stands in the way.
          if (this.stumps[n] && iso > 0.98 && gaze && this.bare(gaze, n, eye, hero)) {
            bits = 32;
            sight.n[this.stumps[n]!]!++;
          } else for (let l = 0; l < all; l++) {
            if (l && t < LEVEL[l - 1]! - slack) continue;
            if (l < all - 1 && t > LEVEL[l]! * LONG + slack) continue;
            bits |= 1 << l;
            sight.n[m + l]!++;
          }
          mask[n] = bits;
        }
      }
      if (!dark) continue;
      const d = hypot(far[o]! - hero.x, far[o + 2]! - hero.z);
      if (d > SHADE + r * 0.6 || (far[o + 7]! < 0.8 && d > (far[o + 7]! < 0.25 ? 9 : 16))) continue;
      // The shadow of a leaf is a spot: the plainest level will do, but for what stands right beside one.
      const l = min(all - 1, d < 5 && far[o + 7]! > 0.5 && far[o + 7]! < 4 ? 1 : 2);
      mask[n]! |= (l + 1) << 3;
      dark.n[m + l]!++;
    }
    sight.open(this.from, this.long, this.order);
    dark?.open(this.from, this.long, this.order);
    for (let n = 0; n < N; n++) {
      const bits = mask[n]!;
      if (!bits) continue;
      const m = which[n]!;
      for (let l = 0; l < 3; l++) if (bits & (1 << l)) sight.put(m + l, n);
      if (bits & 32) sight.put(this.stumps[n]!, n);
      const dim = (bits >> 3) & 3;
      if (dim) dark!.put(m + dim - 1, n);
    }
    sight.map.needsUpdate = true;
    this.mesh.visible = sight.calls > 0;
    if (!dark || !this.shade) return;
    dark.map.needsUpdate = true;
    this.shade.visible = dark.calls > 0;
  }
}
