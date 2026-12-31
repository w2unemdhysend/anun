import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Object3D, Vector4, type BufferGeometry, type IUniform, type Mesh } from 'three';
import { CURTAIN, FALLING, SPLASH } from '../stage/glsl-weather';
import { roofedAt } from '../world/beyond';
import { BiomeRegistry } from '../world/biomes/registry';
import type { Place } from '../world/plan';
import type { WeatherId } from '../world/weather';
import { corners } from '../view/batch';
import { OVER, TONE, type Materials } from './pbrMaterials';
import { plain, WELLS, type Uniforms } from './shared';
import type { Grade } from './tiers';

/**
 * What the weather looks like. The host says which one it is (news `weather`), and here it comes and goes: clouds before the rain, the ground
 * wet after it. How a guide on Blueprint Bin (CC BY 4.0, "Weather effects") orders these things was the example for that, and for splashes that
 * keep a time of their own instead of waiting for a drop.
 */

const { min, max, sin, PI, floor } = Math;
/** Seconds from one weather to the other. */
export const FADES = 4;
/** Seconds in which the ground soaks, and in which it dries. */
const [SOAKS, DRIES] = [5, 22] as const;
/** The rain begins when the clouds are nearly there, and it is over before they go. */
const CLOUDS = [0, 0.7] as const;
const FALLS = [0.35, 1] as const;
const ease = (a: number, b: number, x: number): number => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** How much of each weather there is just now, 0 to 1. */
export class Turning {
  readonly at: Record<WeatherId, number> = { clear: 0, storm: 0, ash: 0 };
  id: WeatherId | null = null;
  /** How wet the ground is by the rain, 0 to 1. */
  soaked = 0;

  /** From now on it is this one. `now`: at once, for whoever has just come. */
  turn(id: WeatherId | null, now = false): void {
    this.id = id;
    if (!now) return;
    for (const k of ['clear', 'storm', 'ash'] as const) this.at[k] = k === id ? 1 : 0;
    this.soaked = id === 'storm' ? 1 : 0;
  }
  move(dt: number): void {
    for (const k of ['clear', 'storm', 'ash'] as const) this.at[k] += max(-dt / FADES, min(dt / FADES, (k === this.id ? 1 : 0) - this.at[k]));
    this.soaked = max(0, min(1, this.soaked + (this.rain > this.soaked ? dt / SOAKS : -dt / DRIES)));
  }
  /** What is in the sky, and what falls out of it. */
  clouds(k: 'storm' | 'ash'): number {
    return ease(CLOUDS[0], CLOUDS[1], this.at[k]);
  }
  get rain(): number {
    return ease(FALLS[0], FALLS[1], this.at.storm);
  }
  get ash(): number {
    return ease(FALLS[0], FALLS[1], this.at.ash);
  }
}

export type Colour = [number, number, number];
const grey = (c: Readonly<Colour>): number => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/** A colour goes towards its own grey, tinted. */
function towards(c: Colour, tint: Readonly<Colour>, k: number): void {
  const g = grey(c);
  for (const i of [0, 1, 2] as const) c[i] = lerp(c[i], g * tint[i], k);
}
/** What a land has of its own, and what a weather makes of it. Everything that is written here is a part of what was there: a night stays a night. */
export interface Scape {
  horizon: Colour;
  zenith: Colour;
  nadir: Colour;
  cloud: Colour;
  /** How much of the sky they cover. */
  clouds: number;
  sun: Colour;
  /** How large the sun is in the sky, 0 for hidden. */
  disc: number;
  stars: number;
}
/** Who says how much of a weather there is. */
export type Cast = Pick<Turning, 'at' | 'clouds'>;
export function weathered(s: Scape, t: Cast): Scape {
  const [storm, ash, calm] = [t.clouds('storm'), t.clouds('ash'), t.at.clear];
  if (calm > 0) {
    // A quiet evening: a little warmer below, a little deeper above, and fewer clouds.
    for (const [c, k] of [[s.horizon, [1.08, 1, 0.93]], [s.zenith, [0.95, 0.98, 1.05]], [s.sun, [1.08, 1.02, 0.95]]] as const) for (const i of [0, 1, 2] as const) c[i] *= lerp(1, k[i], calm);
    s.clouds *= lerp(1, 0.72, calm);
    s.stars *= lerp(1, 1.2, calm);
  }
  if (storm > 0) {
    towards(s.horizon, [0.55, 0.62, 0.7], storm * 0.9);
    towards(s.zenith, [0.5, 0.56, 0.66], storm * 0.9);
    towards(s.nadir, [0.55, 0.6, 0.66], storm * 0.8);
    towards(s.cloud, [0.4, 0.45, 0.52], storm * 0.9);
    s.clouds = max(s.clouds, lerp(s.clouds, 1.25, storm));
    for (const i of [0, 1, 2] as const) s.sun[i] *= 1 - 0.86 * storm;
    s.disc *= 1 - ease(0.2, 0.7, storm);
    s.stars *= 1 - 0.95 * storm;
  }
  if (ash > 0) {
    towards(s.horizon, [1.12, 0.82, 0.62], ash * 0.88);
    towards(s.zenith, [0.92, 0.78, 0.7], ash * 0.9);
    towards(s.nadir, [0.9, 0.74, 0.62], ash * 0.8);
    towards(s.cloud, [0.78, 0.62, 0.52], ash * 0.88);
    s.clouds = max(s.clouds, lerp(s.clouds, 0.85, ash));
    // What is left of the sun glows red around its rim.
    const g = grey(s.sun);
    for (const i of [0, 1, 2] as const) s.sun[i] = lerp(s.sun[i], g * [1.02, 0.52, 0.27][i]!, ash);
    s.disc = lerp(s.disc, max(s.disc, 0.05), ash);
    s.stars *= 1 - 0.9 * ash;
  }
  return s;
}
/** By what the light that falls on the ground is multiplied: from everywhere, and from the sun. How much colour is left, how much thicker the air is, and how hard the wind blows on top. */
export function lightOf(t: Turning): { sky: Colour; sun: Colour; colour: number; thick: number; wind: number } {
  const [storm, ash, calm] = [t.clouds('storm'), t.clouds('ash'), t.at.clear];
  const all = (a: readonly number[], b: readonly number[], c: readonly number[]): Colour => [0, 1, 2].map((i) => lerp(1, a[i]!, storm) * lerp(1, b[i]!, ash) * lerp(1, c[i]!, calm)) as Colour;
  return {
    sky: all([0.74, 0.8, 0.88], [0.92, 0.78, 0.66], [1, 1, 1]),
    sun: all([0.2, 0.22, 0.25], [0.72, 0.42, 0.26], [1.06, 1.01, 0.94]),
    colour: lerp(1, 0.86, storm) * lerp(1, 0.7, ash),
    thick: 1 + 0.45 * storm + 0.3 * ash,
    wind: 0.75 * storm + 0.12 * ash,
  };
}
/** Gusts of a storm: they come in waves of uneven length, and never stop altogether. */
export const gusty = (time: number): number => 0.45 + 0.55 * (0.5 + 0.5 * sin(time * 0.61 + 1.7 * sin(time * 0.23))) * (0.6 + 0.4 * sin(time * 1.9));

/** Whether there is no vault over each of the two lands of a map, 0 or 1. Halls at an abyss have lost theirs. */
export function rooflessOf(p: Place): [number, number] {
  const lost = BiomeRegistry[p.biome].rim === 'abyss';
  const one = (b: Place['biome']): number => (lost || BiomeRegistry[b].open ? 1 : 0);
  return [one(p.biome), one(p.from ?? p.biome)];
}
/** Whether rain is drawn over a cell: what `openAt` in stage/glsl-weather.ts finds in the map of the sky. That map only knows of roofs in open lands, for halls light everywhere the same. */
export function rainsAt(p: Place, c: number, open: readonly [number, number]): boolean {
  const n = p.from && p.zone[c] ? 1 : 0;
  return open[n] > 0.5 && !(BiomeRegistry[n ? p.from! : p.biome].open && roofedAt(p, c));
}

/** Which way rain is blown: metres aside for every metre it falls. */
export const SLANT = { x: 0.3, z: 0.14 } as const;
/** How many drops, flakes and splashes a tier gets. Nothing of it on the weakest: there the drops of the land have to do. */
export function manyOf(g: Pick<Grade, 'detail' | 'air' | 'tier'>): { drops: number; flakes: number; splashes: number; curtains: number } {
  if (!g.detail) return { drops: 0, flakes: 0, splashes: 0, curtains: 0 };
  return { drops: floor(g.air * 3.4), flakes: floor(g.air * 2.4), splashes: g.detail > 1 ? floor(g.air * 0.7) : 0, curtains: g.detail > 1 ? 3 : 2 };
}

/** The weather on the screen. All its meshes are there from the start, so that no shader is made when it turns. */
export class WeatherLook {
  readonly now = new Turning();
  readonly root = new Object3D();
  private readonly rain: Mesh[] = [];
  private readonly ash: Mesh[] = [];
  private readonly shapes: BufferGeometry[] = [];
  private clock = 0;
  private readonly falls: Vector4;

  constructor(private readonly u: Uniforms, paint: Materials) {
    this.falls = u.uFalls!.value as Vector4;
    this.root.matrixAutoUpdate = false;
    const g = paint.grade;
    const many = manyOf(g);
    if (!many.drops) return;
    const add = (list: Mesh[], shape: BufferGeometry, code: { vertex: string; fragment: (tone: string) => string }, defines: Record<string, number>, own: Record<string, IUniform>, order: number): void => {
      const mesh = plain(shape, paint.bare({ vertex: code.vertex, fragment: code.fragment(TONE) }, own, { ...OVER, side: DoubleSide }, { DETAIL: g.detail, WELLS, ...defines }), order);
      mesh.visible = false;
      list.push(mesh);
      this.root.add(mesh);
      if (!this.shapes.includes(shape)) this.shapes.push(shape);
    };
    const [drops, flakes] = [cloud(many.drops), cloud(many.flakes)];
    const [fewDrops, fewFlakes] = [cloud(floor(many.drops * 0.22)), cloud(floor(many.flakes * 0.3))];
    // Under the open sky, and through the holes in vaults.
    add(this.rain, drops, FALLING, { RAIN: 1 }, { uHoles: { value: 0 } }, 8);
    add(this.rain, fewDrops, FALLING, { RAIN: 1 }, { uHoles: { value: 1 } }, 8);
    add(this.ash, flakes, FALLING, {}, { uHoles: { value: 0 } }, 8);
    add(this.ash, fewFlakes, FALLING, {}, { uHoles: { value: 1 } }, 8);
    if (many.splashes) {
      add(this.rain, cloud(many.splashes), SPLASH, {}, { uHoles: { value: 0 } }, 4);
      add(this.rain, cloud(floor(many.splashes * 0.3)), SPLASH, {}, { uHoles: { value: 1 } }, 4);
    }
    add(this.rain, curtain(many.curtains), CURTAIN, {}, {}, 7);
  }
  turn(id: WeatherId | null, now = false): void {
    if (id !== this.now.id || now) this.now.turn(id, now);
  }
  /** `open`: how much of the sky is over the land one is in, `holes`: whether there are holes in a vault nearby. `flash`: a storm lights up behind its clouds. */
  update(dt: number, open: number, holes: boolean, flash: number): void {
    const { now, falls } = this;
    now.move(dt);
    this.clock += dt;
    const [rain, ash] = [now.rain, now.ash];
    const blow = 0.7 + 0.6 * gusty(this.clock);
    falls.set(rain, ash, SLANT.x * blow, SLANT.z * blow);
    this.u.uFlash!.value = flash;
    // The first of each pair falls under the open sky, the second through a hole.
    this.rain.forEach((m, i) => (m.visible = rain > 0.01 && (i === 1 || i === 3 ? holes : open > 0.01)));
    this.ash.forEach((m, i) => (m.visible = ash > 0.01 && (i === 1 ? holes : open > 0.01)));
  }
  dispose(): void {
    for (const s of this.shapes) s.dispose();
  }
}

/** Little squares, each with four numbers of its own. */
function cloud(n: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  corners(g, -1);
  const at = new Float32Array(n * 4);
  for (let i = 0, q = 31337; i < at.length; i++) at[i] = (q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  g.setAttribute('iAt', new InstancedBufferAttribute(at, 4));
  g.instanceCount = n;
  return g;
}
/** Walls of rain all around, one behind the other: x and z on a circle of one metre, y from 0 to 1, and which of them it is. */
function curtain(n: number): BufferGeometry {
  const g = new InstancedBufferGeometry();
  const sides = 20;
  const [at, idx]: [number[], number[]] = [[], []];
  for (let i = 0; i <= sides; i++) for (const y of [0, 1]) at.push(Math.cos((i / sides) * PI * 2), y, Math.sin((i / sides) * PI * 2));
  for (let i = 0; i < sides; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(idx);
  g.setAttribute('iAt', new InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : i / 4))), 4));
  g.instanceCount = n;
  return g;
}
