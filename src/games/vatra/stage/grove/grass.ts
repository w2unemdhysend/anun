import { BufferAttribute, ClampToEdgeWrapping, DataTexture, DataUtils, DoubleSide, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Matrix4, Mesh, Object3D, RGBAFormat, ShaderMaterial, Sphere, UnsignedByteType, Vector3, Vector4, type Camera, type IUniform } from 'three';
import { dice } from '../../audio/dice';
import type { Building } from '../../rendering/scenery';
import { planted, stemOf, STEMS } from '../../world/thicket';
import { CELL } from '../../world/plan';
import { FINE } from '../../world/reliefCraft';
import { BAKED, type Sort } from './nursery';
import { bedding, growing, paint, remember, GRASS, type Grass, type Meadow, type Stroke } from '../../world/meadow';
import type { Tier } from '../../../../perf/tiers';
import { GRASS_CODE, kept, LAYERS, TILE } from './grass-code';
import type { Scars } from './scars';

/** What each tier can afford. */
export interface Lawn {
  /** Blades in a layer of a tile. Sixteen layers lie on four square metres where it is thickest. */
  blades: number;
  /** Metres up to which nothing is left out, and how fast it thins out behind. */
  from: number;
  by: number;
  /** The first of the two seen from above. */
  above: number;
  /** Metres up to which blades bend in several joints, up to which in one, and to which there are any. */
  near: number;
  mid: number;
  far: number;
  /** Metres around the hero in which blades throw shadows, and how many of the layers do. */
  shade: number;
  /** Metres a dot of the memory is wide, 0 for none. */
  scar: number;
}
export const LAWNS: Readonly<Record<Tier, Lawn | null>> = {
  lite: null,
  low: { blades: 48, from: 3, above: 14, by: 7, near: 0, mid: 9, far: 26, shade: 0, scar: 0 },
  balanced: { blades: 80, from: 4, above: 16, by: 8, near: 5, mid: 14, far: 36, shade: 0, scar: 0.5 },
  high: { blades: 128, from: 5, above: 19, by: 9, near: 6, mid: 18, far: 46, shade: 7, scar: 0.33 },
  ultra: { blades: 184, from: 6, above: 21, by: 10, near: 5.5, mid: 15, far: 58, shade: 11, scar: 0.25 },
};

/** Blades of one layer, each a strip with so many joints. */
function layer(blades: number, joints: number): InstancedBufferGeometry {
  const rnd = dice(4711);
  const per = joints * 2 + 1;
  const pos = new Float32Array(blades * per * 3);
  const own = new Float32Array(blades * per * 4);
  const index: number[] = [];
  // Spread evenly: a grid that is shaken, in an order that has nothing to do with where they stand.
  const side = Math.ceil(Math.sqrt(blades));
  const order = Array.from({ length: side * side }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  for (let b = 0; b < blades; b++) {
    const [x, z] = [((order[b]! % side) + rnd()) / side, (Math.floor(order[b]! / side) + rnd()) / side];
    const dieOf = rnd();
    for (let c = 0; c < per; c++) {
      const v = b * per + c;
      const top = c === per - 1;
      // Joints lie closer together where it bends most.
      const u = top ? 1 : (Math.floor(c / 2) / joints) ** 0.9;
      pos.set([top ? 0 : c & 1 ? 1 : -1, u, b / blades], v * 3);
      own.set([x, z, b / blades, dieOf], v * 4);
    }
    const o = b * per;
    for (let j = 0; j < joints - 1; j++) index.push(o + j * 2, o + j * 2 + 1, o + j * 2 + 2, o + j * 2 + 2, o + j * 2 + 1, o + j * 2 + 3);
    index.push(o + joints * 2 - 2, o + joints * 2 - 1, o + joints * 2);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aBlade', new BufferAttribute(own, 4));
  g.setIndex(index);
  g.boundingSphere = new Sphere(new Vector3(), 1e4);
  return g;
}

/** Tiles that are drawn in one go. */
class Ring {
  readonly at: InstancedBufferAttribute;
  n = 0;
  constructor(readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>, readonly most: number) {
    this.at = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
    mesh.geometry.setAttribute('iTile', this.at);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
  }
  put(x: number, z: number, own: number, layers: number): void {
    const a = this.at.array as Float32Array;
    for (let l = 0; l < layers && this.n < this.most; l++) {
      const o = this.n++ * 4;
      a[o] = x;
      a[o + 1] = z;
      a[o + 2] = own;
      a[o + 3] = l;
    }
  }
  sent(): void {
    this.at.clearUpdateRanges();
    this.at.addUpdateRange(0, this.n * 4);
    this.at.needsUpdate = true;
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.n = 0;
  }
}

const { max, min, floor, ceil, hypot } = Math;

/** All the grass of a place: single blades on tiles around the eye. Everything about a blade is worked out on the card, from the picture of the meadow. */
export class Lawns {
  readonly root = new Object3D();
  readonly shades = new Object3D();
  private readonly rings: [Ring | null, Ring, Ring];
  private readonly dark: Ring | null = null;
  /** For each tile how thick it gets, its lowest and its highest ground. */
  private readonly tiles: Float32Array;
  private readonly tw: number;
  private readonly td: number;
  /** Tiles around the eye, the nearest first: steps along x and z. */
  private readonly order: Int16Array;
  private readonly view = new Matrix4();
  private readonly grass: Vector4;
  private aspect = 2;
  private tall = 0.5;
  readonly map: DataTexture;
  readonly bed: DataTexture;
  private readonly k: Vector4;

  private constructor(private readonly ctx: Building, readonly meadow: Meadow, bed: Uint16Array, private readonly lawn: Lawn) {
    const p = ctx.place;
    this.map = new DataTexture(meadow.data, meadow.w, meadow.d, RGBAFormat, UnsignedByteType);
    this.bed = new DataTexture(bed, meadow.w, meadow.d, RGBAFormat, HalfFloatType);
    for (const t of [this.map, this.bed]) {
      t.minFilter = t.magFilter = LinearFilter;
      t.wrapS = t.wrapT = ClampToEdgeWrapping;
      t.needsUpdate = true;
      ctx.own(t);
    }
    this.grass = new Vector4(lawn.from, lawn.by, lawn.far, 1);
    this.k = new Vector4(1 / (p.w * CELL), 1 / (p.d * CELL), FINE, 1);
    [this.tw, this.td] = [ceil((p.w * CELL) / TILE), ceil((p.d * CELL) / TILE)];
    this.tiles = new Float32Array(this.tw * this.td * 3);
    const reach = ceil(lawn.far / TILE) + 1;
    const list: [number, number][] = [];
    for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) if (hypot(a, b) * TILE < lawn.far + TILE) list.push([a, b]);
    list.sort((a, b) => hypot(...a) - hypot(...b));
    this.order = new Int16Array(list.flat());

    const uniforms: Record<string, IUniform> = { uBed: { value: this.bed }, uGrass: { value: this.grass }, uMeadow: { value: this.map }, uMeadowK: { value: this.k } };
    // Blades are too small for mirrors and for the softest of shadows.
    const m = ctx.lit(GRASS_CODE, uniforms, ['GRASS', `DETAIL=${min(1, ctx.grade.detail)}`, ...(ctx.grade.shadow ? ['SHADOWS=0'] : [])], { side: DoubleSide });
    const ring = (joints: number, most: number): Ring => {
      const r = new Ring(new Mesh(ctx.own(layer(lawn.blades, joints)), m), most);
      this.root.add(r.mesh);
      return r;
    };
    this.rings = [lawn.near ? ring(4, 1600) : null, ring(2, 4200), ring(1, 5200)];
    if (ctx.grade.shadow && lawn.shade) {
      // Nobody sees in a shadow this thin that its blade is bent.
      const g = ctx.own(layer(lawn.blades, 1));
      this.dark = new Ring(new Mesh(g, ctx.lit({ vertex: GRASS_CODE.shade, fragment: 'void main() { gl_FragColor = vec4(1.0); }' }, { ...uniforms, uGrass: { value: new Vector4(2.5, 4, lawn.shade + 14, 1) } }, [], { side: DoubleSide })), 1200);
      this.shades.add(this.dark.mesh);
    }
    this.rings[1].mesh.onBeforeRender = (_r, _s, camera: Camera) => {
      this.view.copy(camera.projectionMatrix);
      this.tall = 1 / this.view.elements[5]!;
      this.aspect = this.view.elements[5]! / this.view.elements[0]!;
    };
  }

  static *grow(ctx: Building, lawn: Lawn): Generator<void, Lawns | null> {
    const p = ctx.place;
    // The trees outside, known since they were planted (index.ts).
    const stems = planted(p).filter((q) => q.out && STEMS[q.sort] && BAKED[q.sort as Sort].high * q.size > 2.4).map((q) => ({ x: q.x, z: q.z, r: stemOf(q.sort, q.size) }));
    const meadow = yield* growing(p, stems);
    remember(p, meadow);
    yield;
    let any = false;
    for (let i = 0; i < meadow.data.length && !any; i += 4) any = meadow.data[i]! > 20;
    if (!any) return null;
    const ground = yield* bedding(p);
    const half = new Uint16Array(ground.length);
    for (let i = 0; i < half.length; i++) {
      half[i] = DataUtils.toHalfFloat(ground[i]!);
      if (i % 32768 === 32767) yield;
    }
    const lawns = new Lawns(ctx, meadow, half, lawn);
    yield* lawns.measuring(ground);
    return lawns;
  }

  /** What every tile has at most. After somebody has painted, too. */
  private *measuring(ground?: Float32Array): Generator<void, void> {
    const { w, d, data } = this.meadow;
    const per = TILE / FINE;
    for (let b = 0; b < this.td; b++, b % 4 || (yield)) for (let a = 0; a < this.tw; a++) {
      let [thick, lo, hi] = [0, 1e3, -1e3];
      for (let k = max(0, b * per - 1); k <= min(d - 1, (b + 1) * per + 1); k++) for (let i = max(0, a * per - 1); i <= min(w - 1, (a + 1) * per + 1); i++) {
        const at = (k * w + i) * 4;
        if (!data[at]) continue;
        thick = max(thick, data[at]!);
        if (!ground) continue;
        lo = min(lo, ground[at + 1]!);
        hi = max(hi, ground[at]! + 0.8);
      }
      const o = (b * this.tw + a) * 3;
      // A tuft may be thicker than the picture says.
      this.tiles[o] = min(1, (thick / 255) * 1.35);
      if (ground) [this.tiles[o + 1], this.tiles[o + 2]] = [lo, hi];
    }
  }

  /** Which tiles are in the picture, and how much of each. */
  move(eye: Vector3, right: Vector3, up: Vector3, hero: Vector3, iso: number): void {
    const { lawn, tiles, tw, td, order, rings, dark } = this;
    // From above everything is equally far away, but there is less of it: so it may stay thick to the end.
    const g = this.grass;
    g.x = lawn.from + (lawn.above - lawn.from) * iso;
    const [from, mid] = [g.x, lawn.mid + 26 * iso];
    // The way the eye looks, and the two pairs of planes beside its picture.
    const [fx, fy, fz] = [up.y * right.z - up.z * right.y, up.z * right.x - up.x * right.z, up.x * right.y - up.y * right.x];
    const [ty, tx] = [this.tall * 1.03, this.tall * this.aspect * 1.03];
    const [ny, nx] = [1 / hypot(1, ty), 1 / hypot(1, tx)];
    const [ei, ek] = [floor(eye.x / TILE), floor(eye.z / TILE)];
    const R = TILE * 0.75;
    for (let n = 0; n < order.length; n += 2) {
      const [i, k] = [ei + order[n]!, ek + order[n + 1]!];
      if (i < 0 || k < 0 || i >= tw || k >= td) continue;
      const o = (k * tw + i) * 3;
      const thick = tiles[o]!;
      if (thick < 0.05) continue;
      const [cx, cz] = [(i + 0.5) * TILE, (k + 0.5) * TILE];
      const [lo, hi] = [tiles[o + 1]!, tiles[o + 2]!];
      const own = ((i * 73 + k * 179) % 997) / 997;
      const cy = (lo + hi) / 2;
      const r = R + (hi - lo) / 2 + 0.4;
      const [x, y, z] = [cx - eye.x, cy - eye.y, cz - eye.z];
      const depth = x * fx + y * fy + z * fz;
      if (depth < -r) continue;
      const [a, b] = [Math.abs(x * right.x + y * right.y + z * right.z), Math.abs(x * up.x + y * up.y + z * up.z)];
      if ((a - depth * tx) * nx > r || (b - depth * ty) * ny > r) continue;
      const d = max(0, hypot(x, y, z) - r);
      if (d > lawn.far) continue;
      const layers = min(LAYERS, ceil(thick * kept(d, from, lawn.by) * LAYERS));
      const ring = d < lawn.near && rings[0] ? rings[0] : d < mid ? rings[1] : rings[2];
      ring.put(i * TILE, k * TILE, own, layers);
    }
    for (const r of rings) r?.sent();
    if (!dark) return;
    const [hi, hk, reach] = [floor(hero.x / TILE), floor(hero.z / TILE), ceil(lawn.shade / TILE)];
    for (let k = max(0, hk - reach); k <= min(td - 1, hk + reach); k++) for (let i = max(0, hi - reach); i <= min(tw - 1, hi + reach); i++) {
      const thick = tiles[(k * tw + i) * 3]!;
      const [x, z] = [(i + 0.5) * TILE, (k + 0.5) * TILE];
      if (thick < 0.05 || hypot(x - hero.x, z - hero.z) > lawn.shade) continue;
      const d = max(0, hypot(x - eye.x, (tiles[(k * tw + i) * 3 + 1]! - eye.y), z - eye.z) - R);
      dark.put(i * TILE, k * TILE, ((i * 73 + k * 179) % 997) / 997, min(LAYERS, ceil(thick * kept(d, 2.5, 4) * LAYERS)));
    }
    dark.sent();
  }

  /** This place is on the screen now: the ground and the memory belong to it. */
  enter(scars: Scars | undefined): void {
    const { uniforms: u, place: p } = this.ctx;
    if (u.uMeadow!.value === this.map) return;
    u.uMeadow!.value = this.map;
    (u.uMeadowK!.value as Vector4).copy(this.k);
    if (this.lawn.scar && scars) scars.enter(p.w * CELL, p.d * CELL, this.lawn.scar);
  }
  leave(): void {
    const u = this.ctx.uniforms;
    if (u.uMeadow!.value !== this.map) return;
    u.uMeadow!.value = null;
    (u.uMeadowK!.value as Vector4).w = 0;
  }

  /* For whoever builds a land: a brush, and what it has painted so far. */
  readonly strokes: Stroke[] = [];
  paint(x: number, z: number, r = 2, density = 0.8, kind?: Grass, high?: number): void {
    if (kind && !GRASS.includes(kind)) throw new Error(`kinds: ${GRASS.join(' ')}`);
    const s: Stroke = { x, z, r, density, ...(kind ? { kind } : {}), ...(high ? { high } : {}) };
    this.strokes.push(s);
    paint(this.meadow, s);
    this.map.needsUpdate = true;
    for (const _ of this.measuring());
  }
}
