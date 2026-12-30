import { Batch } from '../view/batch';
import { NOISE, TONE } from './glsl';
import { PRE, RUNES } from './glsl-fx';
import { DIM } from './glsl-sight';
import { GROUND } from './glsl-liquid';
import { SEEN } from './glsl-seen';
import { grid, sixteen, type Layer } from './layer';
import type { Rgb } from './signs';

/**
 * Curtains of thin light that stand up from the edge of a danger, so that somebody who sees the ground from the side still
 * knows where it ends. The same grid bends into an arc with its two sides, a ring, a lane, a low wall that runs outwards,
 * and a dome.
 */
export const VEIL = { arc: 0, ring: 1, lane: 2, wave: 3, dome: 4 } as const;
/** How high they reach. Above a hero's belt, below the eyes behind the shoulder. */
export const TALL = 1.8;

const CODE = {
  vertex: /* glsl */ `
attribute vec4 iAt, iForm, iHue, iMore;
uniform vec3 uEye, uHero;
${DIM}
varying vec2 vAt;
varying float vLong;
varying vec3 vPos, vNor;
flat varying vec4 vForm, vHue, vMore;
${GROUND}
/** iAt: where, and how far it reaches. iForm: which way, what, two numbers of its own. iMore: how high, half as wide, a number that is different for each, how long the whole edge is. */
void main() {
  int k = int(iForm.y + 0.5);
  float u = position.x, r = iAt.w, a = iForm.z, y = position.y * iMore.x;
  vec2 p, n;
  if (k == ${VEIL.arc}) {
    if (u <= 0.25 || u >= 0.75) {
      // The two sides. They keep away from whoever strikes.
      float s = u < 0.5 ? -1.0 : 1.0, t = mix(0.34, 1.0, u < 0.5 ? u * 4.0 : (1.0 - u) * 4.0), th = a * s;
      p = vec2(cos(th), sin(th)) * t;
      n = vec2(-sin(th), cos(th)) * s;
      vLong = u < 0.5 ? t * r : r * (2.0 + 2.0 * a - t);
    } else {
      float th = mix(-a, a, (u - 0.25) * 2.0);
      p = n = vec2(cos(th), sin(th));
      vLong = r * (1.0 + th + a);
    }
  } else if (k == ${VEIL.lane}) {
    // Along one side, across the front, and back.
    float w = iMore.y / r;
    if (u <= 0.375) { p = vec2(u / 0.375, -w); n = vec2(0.0, -1.0); vLong = p.x * r; }
    else if (u < 0.625) { p = vec2(1.0, mix(-w, w, (u - 0.375) * 4.0)); n = vec2(1.0, 0.0); vLong = r + (p.y + w) * r; }
    else { p = vec2((1.0 - u) / 0.375, w); n = vec2(0.0, 1.0); vLong = r * (2.0 + 2.0 * w - p.x); }
  } else {
    float th = u * 6.28318;
    p = n = vec2(cos(th), sin(th));
    vLong = u * floor(6.28318 * r / 0.7 + 0.5) * 0.7;
    if (k == ${VEIL.dome}) { float up = position.y * 1.5708; p *= cos(up); y = sin(up) * r * iMore.x; }
  }
  float c = cos(iForm.x), s = sin(iForm.x);
  vPos = vec3(iAt.x + (c * p.x - s * p.y) * r, iAt.y + 0.02 + y, iAt.z + (s * p.x + c * p.y) * r);
  // Its foot follows the ground.
  if (k != ${VEIL.dome}) { float g = relief(vPos.xz).r; if (abs(g - iAt.y) < 1.3) vPos.y = g + 0.02 + y; }
  vNor = k == ${VEIL.dome} ? normalize(vPos - iAt.xyz) : vec3(c * n.x - s * n.y, 0.0, s * n.x + c * n.y);
  vAt = position.xy;
  vForm = iForm; vHue = iHue; vMore = iMore;
  dim(vPos);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
${PRE(NOISE, TONE)}
${SEEN}
varying vec2 vAt;
varying float vLong;
varying vec3 vPos, vNor;
flat varying vec4 vForm, vHue, vMore;
${RUNES}
void main() {
  int k = int(vForm.y + 0.5);
  float v = vAt.y, b = vForm.w, tall = vMore.x, a = vHue.a;
  vec3 V = uEye - vPos;
  float far = length(V);
  // Between the eye and the hero there is nothing in the way.
  a *= mix(smoothstep(-0.7, 1.4, far - distance(uEye, uHero)), 1.0, uIso);
  vec3 c = vec3(0.0);
  float cover = 0.0;
  if (k == ${VEIL.dome}) {
    // Glass: one sees it at its rim, and where the light slides over it.
    float look = abs(dot(normalize(vNor), V / far)), rim = pow(clamp(1.0 - look, 0.0, 1.0), 2.6);
    float slide = smoothstep(0.60, 0.74, noise(vec3(vPos.xz * 0.5, vPos.y * 1.1 + uTime * 0.16 + vMore.z)));
    float ring = smoothstep(0.030, 0.0, abs(fract(v * 5.0 + b) - 0.5) / 5.0) * smoothstep(1.0, 0.7, v);
    float foot = exp(-v * 26.0);
    c = vHue.rgb * a * (rim * 0.34 + slide * 0.05 + ring * (0.03 + 0.24 * rim) + foot * 0.22 + 0.008);
    cover = (0.08 + rim * 0.30) * a;
  } else if (k == ${VEIL.wave}) {
    // A low wall one has to be above of: a hard crest, a bright foot.
    float n = noise(vec3(vLong * 1.7, v * 1.2 - uTime * 1.2, vMore.z)), fine = noise(vec3(vLong * 6.0, v * 4.0 - uTime * 3.0, 3.0));
    float top = 0.72 + 0.26 * n, q = v / top, w = fwidth(q) * 1.3;
    if (q > 1.0) discard;
    a *= smoothstep(1.0, 1.0 - w, q);
    c = vHue.rgb * a * (0.12 + 0.34 * (1.0 - q) * (0.3 + fine) + smoothstep(0.10 + w, 0.0, 1.0 - q) * 0.62 + exp(-v * tall * 14.0) * 0.5) + vec3(0.16, 0.14, 0.11) * smoothstep(0.05 + w, 0.0, 1.0 - q) * a;
    cover = 0.34 * a * (1.0 - q * 0.5);
  } else {
    // It climbs as the time runs out, and its signs light up one after the other.
    float grow = mix(0.42, 1.0, b), q = v / grow;
    if (q > 1.0) discard;
    float up = v * tall, from = mix(1.0, 0.42, uIso);
    // Threads of light that rise from the edge, no two of them alike, and a hem where they end.
    float g = vLong * 5.2, cell_ = floor(g), h = hash(vec3(cell_, vMore.z, 4.0)), reach = 0.45 + 0.55 * h, x = abs(fract(g) - 0.5);
    float thread = smoothstep(0.46, 0.06, x) * smoothstep(reach, reach * 0.25, q) * (0.55 + 0.45 * sin(uTime * (0.7 + h) + h * 40.0));
    float folds = noise(vec3(vLong * 2.6, up * 0.35 - uTime * 0.25, vMore.z)), body = pow(clamp(1.0 - q, 0.0, 1.0), 1.8) * (0.10 + 0.22 * folds) + thread * 0.17;
    float w = fwidth(q) * 1.3, crest = smoothstep(0.022 + w, 0.0, abs(q - 0.985)) * (0.10 + 0.34 * b);
    float cell = floor(vLong / 0.7), on_ = step((cell + 1.0) * 0.7 / vMore.w, b + 0.02);
    float sign_ = strokes(vec2(abs(fract(vLong / 0.7) - 0.5) * 0.7, up - 0.52) / 0.17, int(hash(vec3(cell, vMore.z, 2.0)) * 8.0)) * step(0.26, up) * step(up, 0.78) * step(up / tall, grow);
    float foot = exp(-up * 14.0);
    // Never as bright as the bodies behind it.
    c = vHue.rgb * a * from * (body * 0.9 + crest + foot * 0.75 + sign_ * (0.10 + 0.62 * on_)) + vec3(0.09, 0.07, 0.045) * sign_ * on_ * a * from;
    c *= smoothstep(1.0, 1.0 - w, q);
    cover = (0.16 * (1.0 - q) + sign_ * 0.32 + foot * 0.25) * a * from;
  }
  // Where it goes into something there is no hard line.
  float melt = smoothstep(0.0, 0.16, behind() + (vAt.y < 0.1 ? 0.16 : 0.0));
  c *= melt;
  cover *= melt;
  float near = 1.0 - smoothstep(30.0, 44.0, distance(vPos.xz, uHero.xz));
  gl_FragColor = out4(c * near, cover * near);
}`,
};

export class Veils implements Layer {
  readonly batch: Batch;
  readonly code = CODE;
  readonly order = 5;
  readonly lit = false;
  readonly uniforms = {};

  constructor(most: number, pool: number) {
    this.batch = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], most, -1);
    // The corners of an arc and of a lane fall on eighths of the grid.
    grid(this.batch, pool < 100 ? 32 : pool < 500 ? 48 : 64, pool < 100 ? 3 : 6, 0);
  }

  private put(kind: number, x: number, y: number, z: number, r: number, hue: Rgb, alpha: number, yaw: number, a: number, b: number, tall: number, half: number, seed: number, long: number): void {
    const i = this.batch.next();
    if (i >= 0) sixteen(this.batch.data, i, x, y, z, r, yaw, kind, a, b, hue, alpha, tall, half, seed, long);
  }
  /** `t` is how much of the time has run out. */
  arc(x: number, y: number, z: number, r: number, half: number, yaw: number, t: number, hue: Rgb, alpha: number, seed: number): void {
    this.put(VEIL.arc, x, y, z, r, hue, alpha, yaw, half, t, TALL, 0, seed, r * (2 + 2 * half));
  }
  ring(x: number, y: number, z: number, r: number, t: number, hue: Rgb, alpha: number, seed: number, tall = TALL): void {
    this.put(VEIL.ring, x, y, z, r, hue, alpha, 0, 0, t, tall, 0, seed, 6.2832 * r);
  }
  lane(x: number, y: number, z: number, long: number, half: number, yaw: number, t: number, hue: Rgb, alpha: number, seed: number): void {
    this.put(VEIL.lane, x, y, z, long, hue, alpha, yaw, 0, t, TALL, half, seed, 2 * (long + half));
  }
  wave(x: number, y: number, z: number, r: number, tall: number, hue: Rgb, alpha: number, seed: number): void {
    this.put(VEIL.wave, x, y, z, r, hue, alpha, 0, 0, 1, tall, 0, seed, 6.2832 * r);
  }
  dome(x: number, y: number, z: number, r: number, flat: number, hue: Rgb, alpha: number, turn: number, seed: number): void {
    this.put(VEIL.dome, x, y, z, r, hue, alpha, 0, 0, turn, flat, 0, seed, 1);
  }
}
