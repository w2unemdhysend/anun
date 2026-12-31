import { Vector3, type Texture } from 'three';
import { Batch } from '../view/batch';
import { grid, sixteen, type Layer } from './layer';
import type { Rgb } from './signs';
import { STAIN_HUE, STAIN_UV, STAINS } from './stains';

/** What a fight leaves behind. Each time it is another picture of that kind. */
export const STAMP = { crack: 0, soot: 1, damp: 2, ash: 3, frost: 4 } as const;
const PICKS: readonly (readonly number[])[] = [STAINS.crack, STAINS.soot, STAINS.puddle, STAINS.ash, STAINS.frost];

export const CODE = {
  vertex: /* glsl */ `${STAIN_UV}
attribute vec4 iAt, iForm, iHue, iMore;
varying vec2 vUv, vAt;
varying vec3 vPos, vNor;
flat varying vec4 vForm, vHue;
/** iAt: where, and how large. iForm: how it is turned, which picture, how strong, a number of its own. iHue: what still glows in it. iMore: where its face looks. */
void main() {
  vec3 n = iMore.xyz, t = abs(n.y) > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(-n.z, 0.0, n.x), b = cross(n, t);
  float c = cos(iForm.x), s = sin(iForm.x);
  vec2 q = mat2(c, s, -s, c) * position.xy * iAt.w;
  vPos = iAt.xyz + t * q.x + b * q.y;
  vNor = n;
  vAt = position.xy;
  vUv = stained(iForm.y, position.xy * 0.5 + 0.5);
  vForm = iForm; vHue = iHue;
  vec4 p = viewMatrix * vec4(vPos, 1.0);
  p.xyz *= abs(n.y) > 0.5 ? 0.9975 : 0.985;
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `${STAIN_HUE}
varying vec2 vUv, vAt;
varying vec3 vPos, vNor;
flat varying vec4 vForm, vHue;
uniform sampler2D uC;
uniform vec3 uTint;
uniform float uHave;
void main() {
  float r = length(vAt);
  vec4 t;
  if (uHave > 0.5) t = texture2D(uC, vUv);
  else {
    // Without the pictures: rays of a crack, or only something dark.
    float n = noise(vPos * 3.0 + vForm.w) * 0.6 + noise(vPos * 8.0) * 0.4, th = atan(vAt.y, vAt.x);
    float q = smoothstep(1.0, 0.35, r + (n - 0.5) * 0.8);
    if (vForm.y < 3.5 || (vForm.y > 15.5 && vForm.y < 17.5)) {
      float ray = abs(fract(th / 6.2832 * 7.0 + (n - 0.5) * 0.7 + vForm.w) - 0.5) * r, web = abs(r - 0.42 - (n - 0.5) * 0.5);
      q *= max(smoothstep(0.05, 0.02, ray), smoothstep(0.035, 0.012, web) * 0.7);
      t = vec4(vec3(0.02) * q, q);
    } else t = vec4((vForm.y > 11.5 ? vec3(0.42) : vec3(0.03)) * q, q * 0.7);
  }
  float a = t.a * vForm.z;
  if (a < 0.01) discard;
  vec3 alb = t.rgb / max(t.a, 0.02), grey = vec3(dot(alb, vec3(0.3, 0.55, 0.15)));
  vec3 c = lit(vPos, normalize(vNor), mix(grey, alb, 0.3) * stainHue(vForm.y, uTint), 0.9, 0.0, 1.0, 0.0);
  // What has just been broken open still glows, deepest where it is darkest.
  if (vHue.a > 0.0) c += vHue.rgb * vHue.a * smoothstep(0.10, 0.015, grey.x) * smoothstep(1.0, 0.1, r) * (0.7 + 0.5 * noise(vPos * 5.0));
  gl_FragColor = vec4(done(fogged(c, vPos)).rgb * a, a);
}`,
};

interface Mark {
  cell: number;
  x: number;
  y: number;
  z: number;
  size: number;
  turn: number;
  much: number;
  hue: Rgb;
  hot: number;
  nx: number;
  ny: number;
  nz: number;
  age: number;
  life: number;
  /** Has to go, for a new one needs its room. Seconds since then, or -1. */
  going: number;
  seed: number;
}
const { min, max, random, PI, floor } = Math;
/** Seconds in which one disappears, and how many places are always kept free for the next ones. */
const FADE = 0.6;
const FREE = 3;

/** Cracks, soot, damp and ash that a fight leaves behind. The oldest ones fade when there are too many. */
export class Stamps implements Layer {
  readonly batch: Batch;
  readonly code = CODE;
  readonly order = 1;
  readonly lit = true;
  readonly uniforms = { uC: { value: null as Texture | null }, uTint: { value: new Vector3(1, 1, 1) }, uHave: { value: 0 } };
  private readonly list: Mark[];
  private n = 0;

  constructor(readonly most: number) {
    this.batch = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], most, -1);
    grid(this.batch, 1, 1, -1);
    // The grid runs from 0 to 1 upwards, a stamp from -1 to 1 both ways.
    const at = this.batch.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * 2 - 1);
    this.list = Array.from({ length: most }, () => ({ cell: 0, x: 0, y: 0, z: 0, size: 1, turn: 0, much: 1, hue: [0, 0, 0] as const, hot: 0, nx: 0, ny: 1, nz: 0, age: 0, life: 1, going: -1, seed: 0 }));
  }
  get count(): number {
    return this.n;
  }
  ground(map: Texture | null, tint: readonly [number, number, number]): void {
    this.uniforms.uC.value = map;
    this.uniforms.uHave.value = map ? 1 : 0;
    this.uniforms.uTint.value.set(...tint);
  }

  /** `row` is one of STAMP. `size` is half its width in metres. nx and nz: it is on a wall that looks that way. */
  put(row: number, x: number, y: number, z: number, size: number, much: number, life: number, hue: Rgb | null = null, hot = 0, nx = 0, nz = 0): void {
    // Even when many come at once, the one that has been there longest makes room.
    if (this.n >= this.most) this.drop(0);
    const m = this.list[this.n++]!;
    const picks = PICKS[row]!;
    const wall = nx !== 0 || nz !== 0;
    m.cell = picks[floor(random() * picks.length)]!;
    [m.x, m.y, m.z, m.size, m.turn, m.much, m.life] = [x, y + (wall ? 0 : 0.012 + random() * 0.01), z, size, random() * PI * 2, much, life];
    [m.nx, m.ny, m.nz, m.age, m.going, m.seed] = [nx, wall ? 0 : 1, nz, 0, -1, random()];
    [m.hue, m.hot] = [hue ?? m.hue, hue ? hot : 0];
    let alive = 0;
    for (let i = 0; i < this.n; i++) if (this.list[i]!.going < 0) alive++;
    for (let i = 0; i < this.n && alive > this.most - FREE; i++)
      if (this.list[i]!.going < 0) {
        this.list[i]!.going = 0;
        alive--;
      }
  }
  private drop(i: number): void {
    const m = this.list[i]!;
    this.list.copyWithin(i, i + 1, this.n);
    this.list[--this.n] = m;
  }

  shift(x: number, y: number, z: number): void {
    for (let i = 0; i < this.n; i++) {
      const m = this.list[i]!;
      [m.x, m.y, m.z] = [m.x + x, m.y + y, m.z + z];
    }
  }
  draw(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      const m = this.list[i]!;
      m.age += dt;
      if (m.going >= 0) m.going += dt;
      if (m.age >= m.life || m.going >= FADE) this.drop(i--);
    }
    for (let i = 0; i < this.n; i++) {
      const m = this.list[i]!;
      const left = min(1, (m.life - m.age) / 2, m.going < 0 ? 1 : 1 - m.going / FADE) * min(1, m.age * 14);
      const k = this.batch.next();
      if (k >= 0) sixteen(this.batch.data, k, m.x, m.y, m.z, m.size, m.turn, m.cell, m.much * left, m.seed, m.hue, m.hot * max(0, 1 - m.age / 1.6) ** 2, m.nx, m.ny, m.nz, 0);
    }
  }
  empty(): void {
    this.n = 0;
  }
}
