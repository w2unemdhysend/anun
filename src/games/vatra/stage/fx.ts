import type { Object3D, Texture, WebGLRenderer } from 'three';
import type { Spot } from '../world/plan';
import { Batch } from '../view/batch';
import { Bends } from './bends';
import { Blades } from './blades';
import { Domes } from './domes';
import './elements';
import { Gates } from './gates';
import { BEAM, CHIP, MARK, SPRITE } from './glsl-fx';
import { Gale } from './glsl-wind';
import { grid, sixteen, twelve, type Layer } from './layer';
import { Rays } from './rays';
import { capsOf, HUE, type Caps, type Rgb } from './signs';
import { Spills, wet } from './spills';
import { Stamps } from './stamps';
import { Skies } from './skies';
import { Scars } from './grove/scars';
import { turfUniforms } from './grove/turf';
import { Trod } from './trod';
import { Veils } from './veils';
import { Waters } from './waters';

export { HUE, type Rgb } from './signs';

/** Something that lives for a moment by itself. */
interface Mote {
  kind: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fall: number;
  drag: number;
  size: number;
  grow: number;
  turn: number;
  spin: number;
  age: number;
  life: number;
  hue: Rgb;
  a: number;
  seed: number;
}
const MOTE: Mote = { kind: SPRITE.ember, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0, drag: 1.5, size: 0.06, grow: 0, turn: 0, spin: 0, age: 0, life: 0.6, hue: HUE.amber, a: 1, seed: 0 };
interface Flat {
  kind: number;
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  a: number;
  hue: Rgb;
  alpha: number;
  age: number;
  life: number;
  flip: number;
  tilt: number;
  /** It waits for so long before it begins. */
  wait: number;
}
const FLAT: Flat = { kind: 0, x: 0, y: 0, z: 0, size: 1, yaw: 0, a: 0, hue: HUE.amber, alpha: 1, age: 0, life: 0.4, flip: 1, tilt: 0, wait: 0 };
interface Chip {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  q: [number, number, number, number];
  w: [number, number, number];
  age: number;
  life: number;
  hue: Rgb;
  shape: number;
}
/** The most corners a stroke of lightning has. */
const CORNERS = 8;
interface Bolt {
  /** x, y and z of each corner. */
  pts: Float32Array;
  n: number;
  age: number;
  life: number;
  hue: Rgb;
  wide: number;
  kind: number;
}
export interface Count {
  text: string;
  x: number;
  y: number;
  z: number;
  age: number;
  size: number;
  hue: Rgb;
  /** How far aside it stands, in sizes of a digit, and how far up, in metres. */
  aside: number;
  lift: number;
  /** Whose number it is, what it adds up to, whether one of the blows was a hard one, and for how long it has been added to. */
  who?: number;
  sum?: number;
  hard?: boolean;
  held?: number;
}

const { random, floor, sin, cos, PI, min, max, exp, abs, hypot, atan2 } = Math;
const any = (a: number, b: number): number => a + random() * (b - a);
export const DIGITS = '0123456789!×';
const [FLATS, BOLTS, COUNTS] = [96, 32, 40];
/** Blows within so many seconds are added to the number that is there, for so many seconds in all. */
const [MERGES, HELD] = [0.38, 1.3];
/** So long a number keeps its place. After that it is almost gone. */
const FRESH = 0.75;
/** Half the width of a number, in sizes of a digit. */
const half = (text: string): number => text.length * 0.51;
/** How far a number has gone up. */
export const rise = (age: number): number => 0.9 * (1 - (1 - age / 0.95) ** 2);
/**
 * Where a new number finds room on the screen: over the body, else right or left of it, else one row higher.
 * It rises faster than those that are there already, so it may neither lie on one of them now nor run into one later.
 */
export function settle(c: Pick<Count, 'text' | 'x' | 'y' | 'z' | 'size'>, list: readonly Count[], n: number, eye: Spot, zoom: number): [number, number] {
  const [dx, dz] = [c.x - eye.x, c.z - eye.z];
  const flat = max(0.01, hypot(dx, dz));
  // A metre of height, and a metre further away, as they look from here.
  const all = hypot(flat, c.y - eye.y);
  const [up, deep] = [max(0.4, flat / all), (eye.y - c.y) / all];
  const wide = half(c.text) * c.size * zoom;
  const row = (1.8 * c.size * zoom) / up;
  for (let k = 0; k < 15; k++) {
    const side = [0, 1, -1][k % 3]! * (wide * 1.3 + 0.6 * zoom * c.size);
    const lift = floor(k / 3) * row;
    let free = true;
    for (let i = 0; i < n && free; i++) {
      const o = list[i]!;
      if (o.age > FRESH) continue;
      const [ox, oz] = [o.x - c.x, o.z - c.z];
      const across = (oz * dx - ox * dz) / flat + o.aside * o.size * zoom - side;
      if (abs(across) > wide + (half(o.text) + 0.1) * o.size * zoom) continue;
      const end = (o.y + o.lift - c.y - lift) * up + ((ox * dx + oz * dz) / flat) * deep;
      const gap = 0.85 * (o.size + c.size) * zoom;
      free = end > gap || end + rise(o.age) * up < -gap;
    }
    if (free) return [side / (c.size * zoom), lift];
  }
  return [0, 0];
}

/** Things that are made once and used again and again. Those that live stand in front, in the order in which they came. */
class Pool<T> {
  readonly list: T[];
  n = 0;
  constructor(make: () => T, readonly most: number) {
    this.list = Array.from({ length: most }, make);
  }
  take(): T | null {
    return this.n < this.most ? this.list[this.n++]! : null;
  }
  /** Moves the living one at `from` to `to`. What was there has died. */
  shift(from: number, to: number): void {
    if (from === to) return;
    const dead = this.list[to]!;
    this.list[to] = this.list[from]!;
    this.list[from] = dead;
  }
}

/** All signs, flames, sparks and numbers of one picture. It keeps those that live on by themselves, and is told the others anew for every frame. */
export class Fx {
  readonly marks = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], 460, -1);
  /** The large ones: their plate has more points, for the ground is not even. */
  readonly wide = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], 96, -1);
  readonly slashes = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], 48, -1);
  readonly sprites: Batch;
  readonly beams = new Batch(['iA', 'iB', 'iHue'], 300);
  readonly numbers: Batch;
  readonly chips: Batch;
  readonly frost = new Batch(['iAt', 'iForm'], 40, -1);
  readonly veils: Veils;
  readonly rays: Rays;
  readonly stamps: Stamps;
  /** Oil, puddles, ice on water. */
  readonly spills: Spills;
  /** The wall around an arena. */
  readonly domes: Domes;
  readonly gates = new Gates();
  /** Light behind the edges of weapons. */
  readonly blades: Blades;
  /** What bends the picture: shock waves, holes, hot air. */
  readonly air = new Bends();
  readonly caps: Caps;
  /** The wind with its blasts, and the water with its waves. Every shader may read `uniforms`. */
  readonly gale = new Gale();
  readonly waters: Waters;
  /** Clouds, and what stands at the horizon. */
  readonly skies: Skies;
  /** Where grass has to stay low. */
  readonly trod: Trod;
  /** What has happened to the grass: burn, freeze, mow, press, blow. */
  readonly grass: Scars;
  readonly uniforms;
  private readonly all: readonly Batch[];
  private readonly motes: Pool<Mote>;
  private readonly flats = new Pool<Flat>(() => ({ ...FLAT }), FLATS);
  private readonly bits: Pool<Chip>;
  private readonly bolts = new Pool<Bolt>(() => ({ pts: new Float32Array(CORNERS * 3), n: 0, age: 0, life: 0, hue: HUE.storm, wide: 0, kind: BEAM.bolt }), BOLTS);
  private readonly eye = { x: 0, y: 0, z: 0 };
  private readonly counts = new Pool<Count>(() => ({ text: '', x: 0, y: 0, z: 0, age: 0, size: 0, hue: HUE.bone, aside: 0, lift: 0 }), COUNTS);

  constructor(readonly pool: number) {
    this.caps = capsOf(pool);
    const [few, many] = pool < 100 ? [3, 12] : pool < 300 ? [4, 16] : pool < 500 ? [5, 20] : pool < 800 ? [6, 24] : [7, 32];
    grid(this.marks, few, few, -1, false, -1);
    grid(this.wide, many, many, -1, false, -1);
    this.waters = new Waters(pool >= 1000);
    this.skies = new Skies(pool > 70);
    this.trod = new Trod([this.marks.geometry, this.wide.geometry]);
    this.grass = new Scars(this.trod.uniforms, this.gale.uniforms);
    this.uniforms = { ...this.gale.uniforms, ...this.waters.uniforms, ...this.skies.uniforms, ...this.trod.uniforms, ...this.grass.uniforms, ...turfUniforms(), uSpill: { value: 1 } };
    this.sprites = new Batch(['iAt', 'iForm', 'iHue'], 260 + pool, -1);
    this.numbers = new Batch(['iAt', 'iForm', 'iHue'], 200, -1);
    this.chips = new Batch(['iAt', 'iSpin', 'iHue'], Math.round(48 + pool * 0.22));
    this.motes = new Pool<Mote>(() => ({ ...MOTE }), pool);
    this.bits = new Pool<Chip>(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, q: [0, 0, 0, 1], w: [0, 0, 0], age: 0, life: 0, hue: HUE.bone, shape: CHIP.chip }), Math.round(20 + pool * 0.2));
    this.veils = new Veils(this.caps.veils, pool);
    this.rays = new Rays(this.caps.rays, pool);
    this.stamps = new Stamps(this.caps.stamps);
    this.spills = new Spills(pool);
    this.domes = new Domes(pool);
    this.blades = new Blades(pool);
    this.all = [this.marks, this.wide, this.slashes, this.sprites, this.beams, this.numbers, this.chips, this.frost, this.air.batch, ...this.layers.map((l) => l.batch)];
  }
  get batches(): readonly Batch[] {
    return this.all;
  }
  /** Those that bring their own shape and shader along, for whoever hangs them into the picture. */
  get layers(): readonly Layer[] {
    return [this.veils, this.rays, this.stamps, this.spills, this.domes, this.gates, this.blades];
  }
  /** What is drawn into pictures of its own and hangs in no scene. */
  get passes(): readonly Object3D[] {
    return [this.bends, this.trod.root, ...this.grass.passes];
  }
  /** What bends the air, for the stage: it hangs this into a picture of its own as long as `bending` says so. */
  get bends(): Object3D {
    return this.air.root;
  }
  get bending(): boolean {
    return this.air.on;
  }
  /** The pictures of cracks and soot, if this device has them, and how bright the ground is on which they lie. */
  ground(map: Texture | null, tint: readonly [number, number, number]): void {
    this.stamps.ground(map, tint);
  }

  /* ---------------------------------------------------- for this frame only */

  /** Where a mark of this kind and size is written down. */
  private sheet(kind: number, size: number): Batch {
    return kind === MARK.slash ? this.slashes : wet(kind) ? this.spills.batch : size > 2.1 && this.wide.count < this.wide.most ? this.wide : this.marks;
  }
  /** `a`, `b` and `extra` mean something else for every kind, see `marks` in the shaders. */
  mark(kind: number, x: number, y: number, z: number, size: number, hue: Rgb, alpha: number, yaw = 0, a = 0, b = 0, thin = 1, extra = 0): void {
    const batch = this.sheet(kind, size);
    const i = batch.next();
    if (i >= 0) sixteen(batch.data, i, x, y + 0.03, z, size, yaw, kind, a, b, hue, alpha, thin, 0, extra, 0.002);
  }
  sprite(kind: number, x: number, y: number, z: number, size: number, hue: Rgb, alpha: number, seed = 0, age = 0, turn = 0): void {
    const i = this.sprites.next();
    if (i >= 0) twelve(this.sprites.data, i, x, y, z, size, kind, seed, age, turn, hue, alpha);
  }
  flame(x: number, y: number, z: number, size: number, seed: number, alpha = 1, tall = 1, cold: Rgb | null = null, large = false): void {
    this.sprite(large ? SPRITE.blaze : SPRITE.lick, x, y, z, size, cold ?? HUE.fire, alpha, seed, cold ? 1 : 0, tall);
  }
  /** A large part of a cloud. `floor` is where the ground is: it never cuts into it. */
  puff(x: number, y: number, z: number, size: number, hue: Rgb, alpha: number, seed: number, thick: number, floor: number): void {
    this.sprite(SPRITE.puff, x, y, z, size, hue, alpha, seed, thick, floor);
  }
  beam(kind: number, a: Spot, b: Spot, wide: number, hue: Rgb, alpha: number): void {
    this.stretch(kind, a.x, a.y, a.z, b.x, b.y, b.z, wide, hue, alpha);
  }
  stretch(kind: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, wide: number, hue: Rgb, alpha: number): void {
    const i = this.beams.next();
    if (i >= 0) twelve(this.beams.data, i, ax, ay, az, wide, bx, by, bz, kind, hue, alpha);
  }
  ice(x: number, y: number, z: number, r: number, alpha: number): void {
    const i = this.frost.next();
    if (i < 0) return;
    const d = this.frost.data;
    [d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6], d[i + 7]] = [x, y + 0.02, z, r, alpha, 0, 0, 0];
  }
  /** A splinter that points from here to there: `out` metres long. */
  shard(shape: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, out: number, hue: Rgb, roll = 0): void {
    const i = this.chips.next();
    if (i < 0) return;
    // From straight up to where it points, and before that once around itself.
    const l = hypot(dx, dy, dz) || 1;
    const [ax, az, w] = [dz / l, -dx / l, 1 + dy / l];
    const k = hypot(ax, az, w);
    const [qx, qz, qw] = k > 1e-3 ? [ax / k, az / k, w / k] : [1, 0, 0];
    const [s, c] = [sin(roll / 2), cos(roll / 2)];
    twelve(this.chips.data, i, x, y, z, out, qx * c - qz * s, qw * s, qz * c + qx * s, qw * c, hue, shape);
  }
  /** Something with corners, turned around the upright axis and then leant to one side. */
  block(shape: number, x: number, y: number, z: number, size: number, hue: Rgb, turn: number, lean = 0): void {
    const i = this.chips.next();
    if (i < 0) return;
    const [c, s, p, q] = [cos(turn / 2), sin(turn / 2), cos(lean / 2), sin(lean / 2)];
    twelve(this.chips.data, i, x, y, z, size, c * q, s * p, -s * q, c * p, hue, shape);
  }

  /* ---------------------------------------------------- what lives on */

  mote(o: Partial<Mote> & Spot): void {
    const m = this.motes.take();
    if (!m) return;
    Object.assign(m, MOTE);
    m.seed = random();
    Object.assign(m, o);
  }
  flat(o: Partial<Flat> & Spot & { kind: number; size: number }): void {
    // The oldest one makes room.
    const f = this.flats.take() ?? this.flats.list[0]!;
    Object.assign(f, FLAT, o);
  }
  sparks(at: Spot, n: number, fast: number, hue: Rgb, o: Partial<Mote> = {}): void {
    for (let i = this.few(n); i > 0; i--) {
      const [a, b] = [random() * PI * 2, any(-0.2, 1.2)];
      const v = fast * any(0.3, 1);
      this.mote({ x: at.x, y: at.y, z: at.z, vx: cos(a) * cos(b) * v, vy: sin(b) * v, vz: sin(a) * cos(b) * v, fall: 12, drag: 1.2, size: any(0.03, 0.08), life: any(0.25, 0.7), hue, ...o });
    }
  }
  /** Sparks that fly one way, and a little to all sides of it. */
  spray(at: Spot, n: number, vx: number, vy: number, vz: number, wide: number, hue: Rgb, o: Partial<Mote> = {}): void {
    const v = hypot(vx, vy, vz) * wide;
    for (let i = this.few(n); i > 0; i--) {
      const k = any(0.35, 1);
      this.mote({ x: at.x, y: at.y, z: at.z, vx: vx * k + any(-v, v), vy: vy * k + any(-v, v), vz: vz * k + any(-v, v), fall: 12, drag: 1.2, size: any(0.03, 0.07), life: any(0.2, 0.6), hue, ...o });
    }
  }
  smoke(at: Spot, n: number, size: number, hue: Rgb = [0.05, 0.05, 0.055], fast = 1.4): void {
    for (let i = this.few(n); i > 0; i--) {
      const a = random() * PI * 2;
      this.mote({ x: at.x + cos(a) * size * 0.3, y: at.y + any(0, size * 0.4), z: at.z + sin(a) * size * 0.3, kind: SPRITE.smoke, vx: cos(a) * fast * any(0.4, 1), vy: any(0.3, 1.1) * fast * 0.6, vz: sin(a) * fast * any(0.4, 1), drag: 2.2, size: size * any(0.5, 0.9), grow: size * 0.9, spin: any(-0.5, 0.5), turn: random() * 6, life: any(0.7, 1.4), hue, a: 0.7 });
    }
  }
  debris(at: Spot, n: number, fast: number, way: { x: number; z: number } | null, hue: Rgb = [0.2, 0.2, 0.2], size = 0.12, shape: number = CHIP.chip): void {
    for (let i = this.few(n); i > 0; i--) {
      const c = this.bits.take();
      if (!c) return;
      const a = way ? atan2(way.z, way.x) + any(-1.1, 1.1) : random() * PI * 2;
      const v = fast * any(0.3, 1);
      [c.x, c.y, c.z] = [at.x + any(-0.2, 0.2), at.y + any(-0.3, 0.3), at.z + any(-0.2, 0.2)];
      [c.vx, c.vy, c.vz] = [cos(a) * v, any(1, 5), sin(a) * v];
      [c.q[0], c.q[1], c.q[2], c.q[3]] = [0, 0, 0, 1];
      [c.w[0], c.w[1], c.w[2]] = [any(-12, 12), any(-12, 12), any(-12, 12)];
      [c.size, c.age, c.life, c.hue, c.shape] = [size * any(0.4, 1.3), 0, any(1.6, 3), hue, shape];
    }
  }
  bolt(pts: readonly Spot[], hue: Rgb = HUE.storm, wide = 0.4, life = 0.22, kind: number = BEAM.bolt): void {
    const b = this.bolts.take();
    if (!b) return;
    b.n = min(CORNERS, pts.length);
    for (let i = 0; i < b.n; i++) [b.pts[i * 3], b.pts[i * 3 + 1], b.pts[i * 3 + 2]] = [pts[i]!.x, pts[i]!.y, pts[i]!.z];
    [b.age, b.life, b.hue, b.wide, b.kind] = [0, life, hue, wide, kind];
  }
  /** Numbers far away are larger, or nobody could read them. */
  private zoom(x: number, y: number, z: number): number {
    return 0.45 + hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) * 0.055;
  }
  /** A number over somebody. */
  count(text: string, x: number, y: number, z: number, size: number, hue: Rgb): void {
    const { counts } = this;
    const [aside, lift] = settle({ text, x, y, z, size }, counts.list, counts.n, this.eye, this.zoom(x, y, z));
    const c = counts.take() ?? counts.list[0]!;
    [c.text, c.x, c.y, c.z, c.age, c.size, c.hue, c.aside, c.lift, c.who] = [text, x, y, z, 0, size, hue, aside, lift, undefined];
  }
  /** What somebody has just lost. Blows that fall one upon the other are one number that grows: ten of them would hide whom they are about. */
  wound(who: number, n: number, hard: boolean, at: Spot, size: number, hue: Rgb): void {
    const { counts } = this;
    const say = (sum: number, loud: boolean): string => (loud ? `${sum}!` : String(sum));
    for (let i = counts.n - 1; i >= 0; i--) {
      const c = counts.list[i]!;
      if (c.who !== who || c.age > MERGES || (c.held ?? 0) + c.age > HELD) continue;
      c.sum = (c.sum ?? 0) + n;
      if (hard && !c.hard) [c.hard, c.size, c.hue] = [true, size, hue];
      c.text = say(c.sum, !!c.hard);
      // It swells once more, and stays where it is.
      const now = min(c.age, 0.05);
      c.y += rise(c.age) - rise(now);
      c.held = (c.held ?? 0) + c.age - now;
      c.age = now;
      return;
    }
    this.count(say(n, hard), at.x, at.y, at.z, size, hue);
    const c = counts.list[counts.n - 1]!;
    [c.who, c.sum, c.hard, c.held] = [who, n, hard, 0];
  }
  /** Fewer where a device can only do few. */
  few(n: number): number {
    const k = min(1, this.pool / 700);
    return max(this.pool > 20 ? 1 : 0, Math.round(n * k));
  }

  begin(): void {
    for (const b of this.all) b.clear();
  }
  /** The world has been moved under everybody: whatever lives on goes along. */
  move(by: Spot): void {
    const { motes, flats, bits, bolts, counts } = this;
    for (const pool of [motes, flats, bits, counts])
      for (let i = 0; i < pool.n; i++) {
        const q = pool.list[i]!;
        [q.x, q.y, q.z] = [q.x + by.x, q.y + by.y, q.z + by.z];
      }
    for (let i = 0; i < bolts.n; i++) {
      const { pts, n } = bolts.list[i]!;
      for (let k = 0; k < n * 3; k += 3) [pts[k], pts[k + 1], pts[k + 2]] = [pts[k]! + by.x, pts[k + 1]! + by.y, pts[k + 2]! + by.z];
    }
    this.stamps.shift(by.x, by.y, by.z);
    this.blades.shift(by.x, by.y, by.z);
    this.air.shift(by.x, by.y, by.z);
  }
  /**
   * A blast that everything feels: leaves, grass and cloaks bend, water rises, and the air itself carries a ring outwards.
   * `size` in metres, `hard`: 1 is a barrel that goes up.
   */
  burst(q: Spot, size: number, hard: number): void {
    this.gale.blast(q.x, q.y, q.z, hard);
    this.waters.stir(q.x, q.y, q.z, hard * 0.8, size * 0.35);
    this.air.shock(q.x, q.y + 0.4, q.z, size * 1.5, hard);
  }
  /** Pictures that have to be ready before the world is drawn. `at` is where the hero is. */
  before(renderer: WebGLRenderer, dt: number, at: { x: number; z: number }, calm = false, glow = 1): void {
    this.air.calm = calm;
    // The slider holds back whatever spills light, but never puts it out: somebody has to see where it is.
    this.uniforms.uSpill.value = 0.35 + 0.65 * min(1.4, glow);
    this.waters.before(renderer, dt, at.x, at.z);
    this.trod.before(renderer, at.x, at.z);
    this.grass.before(renderer, dt);
  }

  /** `under` tells how high the ground is, `eye` is where the picture is taken from. */
  end(dt: number, under: (x: number, z: number) => number, eye: Spot): void {
    this.gale.move(dt);
    this.waters.move(dt);
    this.air.move(dt);
    this.blades.draw();
    this.stamps.draw(dt);
    this.drift(dt);
    this.lie(dt);
    this.tumble(dt, under);
    this.strike(dt);
    this.tell(dt, eye);
    for (const b of this.all) b.flush();
  }

  private drift(dt: number): void {
    const { motes } = this;
    let left = 0;
    for (let i = 0; i < motes.n; i++) {
      const m = motes.list[i]!;
      if ((m.age += dt) >= m.life) continue;
      motes.shift(i, left++);
      const k = exp(-m.drag * dt);
      m.vx *= k;
      m.vz *= k;
      m.vy = m.vy * k - m.fall * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      m.turn += m.spin * dt;
      const t = m.age / m.life;
      const alpha = m.kind === SPRITE.smoke ? m.a * min(1, t * 6) * (1 - t) * (1 - t) : m.a * (1 - t * t);
      // Sparks tell how fast they fly, smoke that comes from fire how far it is on its way.
      if (m.kind === SPRITE.ember) this.sprite(m.kind, m.x, m.y, m.z, m.size + m.grow * t, m.hue, alpha, m.vx, m.vy, m.vz);
      else if (m.kind === SPRITE.fume) this.sprite(m.kind, m.x, m.y, m.z, m.size + m.grow * t * (2 - t), m.hue, m.a, m.seed, m.age, t);
      else this.sprite(m.kind, m.x, m.y, m.z, m.size + m.grow * t, m.hue, alpha, m.seed, m.age, m.turn);
    }
    motes.n = left;
  }

  private lie(dt: number): void {
    const { flats } = this;
    let left = 0;
    for (let i = 0; i < flats.n; i++) {
      const f = flats.list[i]!;
      if (f.wait > 0) {
        f.wait -= dt;
        flats.shift(i, left++);
        continue;
      }
      if ((f.age += dt) >= f.life) continue;
      flats.shift(i, left++);
      const t = f.age / f.life;
      const cut = f.kind === MARK.slash;
      const batch = this.sheet(f.kind, f.size);
      const k = batch.next();
      if (k < 0) continue;
      const scorch = f.kind === MARK.scorch;
      sixteen(batch.data, k, f.x, f.y + 0.035, f.z, f.size, f.yaw, f.kind, f.a, scorch ? max(0, 1 - f.age * 0.9) : t, f.hue, scorch ? f.alpha * min(1, (1 - t) * 4) : f.alpha, 1, cut ? f.tilt : 0, f.flip, 0.003);
    }
    flats.n = left;
  }

  private tumble(dt: number, under: (x: number, z: number) => number): void {
    const { bits } = this;
    let left = 0;
    for (let i = 0; i < bits.n; i++) {
      const c = bits.list[i]!;
      if ((c.age += dt) >= c.life) continue;
      bits.shift(i, left++);
      c.vy -= 20 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      const f = under(c.x, c.z);
      if (f - c.y > 1) {
        c.vx *= -0.3;
        c.vz *= -0.3;
        c.x += c.vx * dt * 5;
        c.z += c.vz * dt * 5;
      } else if (c.y < f + c.size * 0.4) {
        c.y = f + c.size * 0.4;
        c.vy = abs(c.vy) > 1.6 ? -c.vy * 0.35 : 0;
        const rub = exp(-dt * 26);
        c.vx *= rub;
        c.vz *= rub;
        c.w[0] *= rub;
        c.w[1] *= rub;
        c.w[2] *= rub;
      }
      const q = c.q;
      const [x, y, z, w] = q;
      const h = dt * 0.5;
      const [a, b, d] = [c.w[0] * h, c.w[1] * h, c.w[2] * h];
      q[0] = x + a * w + b * z - d * y;
      q[1] = y + b * w + d * x - a * z;
      q[2] = z + d * w + a * y - b * x;
      q[3] = w - a * x - b * y - d * z;
      const n = hypot(q[0], q[1], q[2], q[3]);
      q[0] /= n;
      q[1] /= n;
      q[2] /= n;
      q[3] /= n;
      const k = this.chips.next();
      if (k >= 0) twelve(this.chips.data, k, c.x, c.y, c.z, c.size * min(1, (c.life - c.age) * 3), q[0], q[1], q[2], q[3], c.hue, c.shape);
    }
    bits.n = left;
  }

  private strike(dt: number): void {
    const { bolts } = this;
    let left = 0;
    for (let i = 0; i < bolts.n; i++) {
      const b = bolts.list[i]!;
      if ((b.age += dt) >= b.life) continue;
      bolts.shift(i, left++);
      const { pts: p } = b;
      const alpha = (1 - b.age / b.life) * 1.3;
      for (let k = 3; k < b.n * 3; k += 3) this.stretch(b.kind, p[k - 3]!, p[k - 2]!, p[k - 1]!, p[k]!, p[k + 1]!, p[k + 2]!, b.wide, b.hue, alpha);
    }
    bolts.n = left;
  }

  private tell(dt: number, eye: Spot): void {
    const { counts } = this;
    [this.eye.x, this.eye.y, this.eye.z] = [eye.x, eye.y, eye.z];
    let left = 0;
    for (let i = 0; i < counts.n; i++) {
      const c = counts.list[i]!;
      if ((c.age += dt) >= 0.95) continue;
      counts.shift(i, left++);
      const t = c.age / 0.95;
      // As large on the screen from afar as from near, or nobody could read it.
      const size = c.size * this.zoom(c.x, c.y, c.z) * (c.age < 0.09 ? 0.6 + (c.age / 0.09) * 0.75 : 1.35 - 0.35 * min(1, (c.age - 0.09) / 0.12));
      const alpha = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
      const y = c.y + 0.5 + rise(c.age) + c.lift;
      const n = c.text.length;
      for (let q = 0; q < n; q++) {
        const k = this.numbers.next();
        if (k >= 0) twelve(this.numbers.data, k, c.x, y, c.z, size, SPRITE.digit, DIGITS.indexOf(c.text[q]!), t, (q - (n - 1) / 2) * 1.02 + c.aside, c.hue, alpha);
      }
    }
    counts.n = left;
  }

  /** Another place: nothing of the last one is left in the air. */
  empty(): void {
    this.motes.n = this.flats.n = this.bits.n = this.bolts.n = this.counts.n = 0;
    this.stamps.empty();
    this.air.empty();
    this.blades.empty();
    this.gale.empty();
    this.waters.empty();
  }
  dispose(): void {
    for (const b of this.all) b.dispose();
    this.waters.dispose();
    this.skies.dispose();
    this.trod.dispose();
    this.grass.dispose();
  }
}
