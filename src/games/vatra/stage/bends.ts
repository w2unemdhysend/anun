import { Object3D } from 'three';
import { Batch } from '../view/batch';
import { NOISE } from './glsl';
import { sixteen } from './layer';
import type { Rgb } from './signs';

/** A front of pressed air that runs outwards, light that goes around something heavy, and hot air over a fire. */
export const BEND = { shock: 0, lens: 1, heat: 2 } as const;
const NONE: Rgb = [0, 0, 0];

/** Drawn into a small picture of its own: red and green say from how far aside the last pass takes each dot. */
export const AIR = {
  vertex: /* glsl */ `
attribute vec4 iAt, iForm, iHue, iMore;
uniform vec3 uRight, uUp;
varying vec2 vAt, vLens;
varying vec4 vClip;
flat varying vec4 vForm;
void main() {
  vAt = position.xy;
  vForm = iForm;
  vec3 up = iForm.x > 1.5 ? vec3(0.0, 1.0, 0.0) : uUp;
  vClip = projectionMatrix * viewMatrix * vec4(iAt.xyz + (uRight * position.x + up * position.y) * iAt.w, 1.0);
  // One metre there, in parts of the picture.
  vLens = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * 0.5 / max(vClip.w, 0.5);
  // Right before the eye it would tear the whole picture.
  if (iForm.x > 0.5) vForm.y *= smoothstep(0.42, 0.18, vLens.y * iAt.w);
  gl_Position = vClip;
}`,
  fragment: /* glsl */ `
uniform float uTime;
uniform highp sampler2D uDepth;
uniform vec4 uDepthK;
${NOISE}
varying vec2 vAt, vLens;
varying vec4 vClip;
/** What, how strong in metres, how old from 0 to 1, a number of its own. */
flat varying vec4 vForm;
void main() {
  float r = length(vAt);
  if (r > 1.0) discard;
  vec2 way = vAt / max(r, 1e-3);
  float z = textureLod(uDepth, vClip.xy / vClip.w * 0.5 + 0.5, 0.0).r, gap = uDepthK.x * uDepthK.y / (uDepthK.y - z * (uDepthK.y - uDepthK.x)) - vClip.w;
  // What stands before it is not bent.
  float k = vForm.y * smoothstep(-0.25, 0.25, gap);
  vec2 o;
  if (vForm.x < 0.5) {
    float at = 1.0 - (1.0 - vForm.z) * (1.0 - vForm.z), wide = 0.16, d = (r - at * (1.0 - wide)) / wide;
    o = -way * exp(-d * d * 3.0) * k * (1.0 - vForm.z) * (1.0 - vForm.z);
  } else if (vForm.x < 1.5) {
    // Light that passes near it is drawn in: what lies behind appears farther out, and close to it the picture stands on its head.
    float pull = min(0.10 / max(r, 0.12), 0.8) * smoothstep(1.0, 0.45, r);
    float turn = 1.9 * smoothstep(1.0, 0.0, r) * smoothstep(1.0, 0.0, r) * min(k, 1.0);
    vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vAt;
    // What is at its very middle stays where it is: there is nothing behind it any more.
    o = (q - vAt - way * pull) * k * smoothstep(0.20, 0.29, r);
  } else {
    vec2 q = vec2(vAt.x * 3.0 + vForm.w * 17.0, vAt.y * 2.6 - uTime * 1.5);
    float edge = smoothstep(1.0, 0.25, r) * smoothstep(-1.0, -0.4, vAt.y);
    o = (vec2(noise(vec3(q, uTime * 0.7)), noise(vec3(q + 9.0, uTime * 0.7 + 4.0))) - 0.5) * edge * k;
  }
  gl_FragColor = vec4(o * vLens, 0.0, 1.0);
}`,
};

interface Shock {
  x: number;
  y: number;
  z: number;
  size: number;
  hard: number;
  age: number;
  life: number;
}
const SHOCKS = 10;

/** Everything in the effects that bends the picture behind it. Nothing of it when the eye wants to be calm. */
export class Bends {
  readonly batch = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], 32, -1);
  readonly root = new Object3D();
  calm = false;
  private readonly shocks: Shock[] = Array.from({ length: SHOCKS }, () => ({ x: 0, y: 0, z: 0, size: 1, hard: 0, age: 1, life: 1 }));

  get on(): boolean {
    return this.batch.count > 0;
  }
  private put(kind: number, x: number, y: number, z: number, size: number, k: number, t: number, seed: number): void {
    if (this.calm) return;
    const i = this.batch.next();
    if (i >= 0) sixteen(this.batch.data, i, x, y, z, size, kind, k, t, seed, NONE, 0, 0, 0, 0, 0);
  }
  /** A front that runs outwards from here. hard: 1 is a barrel that goes up. */
  shock(x: number, y: number, z: number, size: number, hard: number, life = 0.38): void {
    if (this.calm) return;
    // The one that is nearly over makes room.
    let old = this.shocks[0]!;
    for (const s of this.shocks) if (s.age / s.life > old.age / old.life) old = s;
    [old.x, old.y, old.z, old.size, old.hard, old.age, old.life] = [x, y, z, size, hard, 0, life];
  }
  /** Light goes around it, in this picture only. */
  lens(x: number, y: number, z: number, size: number, k: number): void {
    this.put(BEND.lens, x, y, z, size, k, 0, 0);
  }
  /** Hot air, in this picture only. */
  heat(x: number, y: number, z: number, size: number, k: number, seed: number): void {
    this.put(BEND.heat, x, y, z, size, k * 0.16, 0, seed);
  }
  move(dt: number): void {
    for (const s of this.shocks) {
      if (s.age >= s.life) continue;
      s.age += dt;
      if (s.age < s.life) this.put(BEND.shock, s.x, s.y, s.z, s.size, s.hard * 0.55, s.age / s.life, 0);
    }
  }
  shift(x: number, y: number, z: number): void {
    for (const s of this.shocks) [s.x, s.y, s.z] = [s.x + x, s.y + y, s.z + z];
  }
  empty(): void {
    for (const s of this.shocks) s.age = s.life;
  }
}
