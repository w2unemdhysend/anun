import { Batch } from '../view/batch';
import { NOISE, TONE } from './glsl';
import { PRE, RUNES } from './glsl-fx';
import { DIM } from './glsl-sight';
import { SEEN } from './glsl-seen';
import { grid, sixteen, type Layer } from './layer';
import type { Rgb } from './signs';

/** home: warm light at the end of a long way. loop: a throat that turns. on: the way farther, blue and calm. gate: the horizon itself. */
export const GATE = { home: 0, loop: 1, on: 2, gate: 3 } as const;

const CODE = {
  vertex: /* glsl */ `
attribute vec4 iAt, iForm, iHue;
varying vec2 vAt;
varying vec3 vPos;
/** The eye as the gate sees it: to its right, up, and in front of it. */
varying vec3 vWay;
flat varying vec4 vForm, vHue;
flat varying float vSize;
uniform vec3 uEye, uHero;
${DIM}
/** iAt: the middle, and half of its height. iForm: which way it lies, what it is, how far it is open, a number of its own. */
void main() {
  vAt = position.xy * vec2(1.0, 1.12);
  vForm = iForm; vHue = iHue; vSize = iAt.w;
  vec3 u = vec3(cos(iForm.x), 0.0, sin(iForm.x)), f = vec3(-u.z, 0.0, u.x);
  vPos = iAt.xyz + (u * vAt.x + vec3(0.0, vAt.y, 0.0)) * iAt.w;
  vec3 V = vPos - uEye;
  vWay = vec3(dot(V, u), V.y, abs(dot(V, f)));
  dim(iAt.xyz);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
${PRE(NOISE, TONE)}
${SEEN}
#ifdef DEPTHS
uniform sampler2D uBehind;
#endif
varying vec2 vAt;
varying vec3 vPos, vWay;
flat varying vec4 vForm, vHue;
flat varying float vSize;
${RUNES}
float smoke(vec3 p) { return noise(p) * 0.58 + noise(p * 2.1 + 3.0) * 0.28 + noise(p * 4.3 + 7.0) * 0.14; }
void main() {
  int k = int(vForm.y + 0.5);
  float open_ = vForm.z, seed = vForm.w * 3.1;
  // It opens from a slit.
  vec2 q = vAt / vec2(0.70 * mix(0.05, 1.0, open_), 0.98 * mix(0.55, 1.0, open_));
  float r = length(q), th = atan(q.y, q.x), spin = k == ${GATE.loop} ? -1.0 : 1.0;
  float ragged = (noise(vec3(q * 2.6, uTime * 0.6 + seed)) - 0.5) * 0.10, e = r + ragged;
  if (e > 1.42) discard;
  // The ray of the eye goes on behind the plane: what is there lies in layers, each one farther away.
  vec2 lean = vWay.xy / max(vWay.z, 0.35) / vSize / vec2(0.70, 0.98);
  vec3 c = vec3(0.0);
  float inside = smoothstep(0.86, 0.80, e), left = 1.0;
  if (inside > 0.0) {
    if (k == ${GATE.gate}) {
      // A sea without wind, a sky full of stars, and between them the thin line where something rises.
      vec2 p = q + lean * 2.6;
      float line_ = 0.03 + 0.012 * noise(vec3(p.x * 2.0, uTime * 0.2, 1.0)), above_ = p.y - line_;
      vec3 night = mix(vHue.rgb * 0.30, vec3(0.012, 0.016, 0.035), smoothstep(0.0, 0.9, above_));
      vec2 g = p * 15.0; vec3 id = vec3(floor(g), 2.0); float h = hash(id);
      float star = smoothstep(0.10, 0.0, length(fract(g) - 0.5 - 0.3 * (vec2(hash(id + 3.0), hash(id + 5.0)) - 0.5))) * step(0.80, h) * (0.6 + 0.4 * sin(uTime * (0.6 + h) + h * 60.0));
      float disc = length(p - vec2(0.0, 0.30)), ring_ = exp(-abs(disc - 0.27) * 26.0) + 0.35 * exp(-max(disc - 0.27, 0.0) * 5.0);
      night += star * vec3(0.9, 0.95, 1.0) * 1.3 * smoothstep(0.0, 0.2, above_) + smoke(vec3(p * 1.6, 3.0 + uTime * 0.03)) * vHue.rgb * 0.10;
      night = mix(night, vec3(0.0), smoothstep(0.268, 0.255, disc)) + mix(vHue.rgb, vec3(1.0, 0.95, 0.85), 0.6) * ring_ * 1.5;
      float w = noise(vec3(p.x * 3.0, 6.0 / max(-above_, 0.02) + uTime * 0.5, 1.0));
      vec3 sea = mix(vHue.rgb * 0.12, vec3(0.006, 0.010, 0.018), smoothstep(0.0, 0.7, -above_)) + vHue.rgb * smoothstep(0.62, 0.9, w) * exp(-abs(p.x) * 2.6) * 0.8 * smoothstep(0.9, 0.0, -above_);
      c = above_ > 0.0 ? night : sea;
      c += mix(vHue.rgb, vec3(1.0, 0.97, 0.9), 0.7) * (exp(-abs(above_) * 60.0) * 1.8 + exp(-abs(above_) * 9.0) * 0.32) * exp(-p.x * p.x * 0.9);
    } else {
      // Rings of smoke, one behind the other, that turn the slower the deeper they lie. At the end there is light, or there is nothing.
      float far_ = 0.0;
      for (int i = 0; i < 5; i++) {
        float d = float(i), s = 1.0 + d * 0.62;
        vec2 p = (q + lean * (0.25 + d * 0.75)) * s * 0.72;
        float R = length(p), T = atan(p.y, p.x) + spin * (log(max(R, 0.05)) * (k == ${GATE.loop} ? 2.3 : 1.25) + uTime * (0.62 - d * 0.09)) + d * 1.7;
        float n = smoke(vec3(cos(T) * 1.9 + seed, sin(T) * 1.9, R * 2.2 + uTime * 0.35 * spin + d * 5.0)), hole = smoothstep(0.16, 0.92, R);
        float body = smoothstep(0.40, 0.72, n) * hole * (1.0 - 0.10 * d);
        vec3 lit_ = mix(vHue.rgb, vec3(1.0, 0.92, 0.78), smoothstep(0.60, 0.86, n) * 0.7) * (0.20 + 1.5 * smoothstep(0.48, 0.92, n)) / (1.0 + d * 0.55);
        // The way home is softer: light through mist, not threads.
        if (k == ${GATE.home}) { body *= 0.62; lit_ = mix(lit_, mix(vHue.rgb, vec3(1.0, 0.90, 0.70), 0.35), 0.45); }
        c += lit_ * body * left * 0.62;
        left *= 1.0 - body * 0.62;
        far_ = R;
      }
      float eye_ = exp(-far_ * far_ * 0.55);
      if (k == ${GATE.loop}) { c *= 1.0 - 0.94 * eye_; c += vHue.rgb * exp(-abs(far_ - 1.0) * 5.0) * 0.8 * left; }
      else c += mix(vHue.rgb, vec3(1.0, 0.96, 0.86), k == ${GATE.home} ? 0.65 : 0.45) * eye_ * (k == ${GATE.home} ? 2.2 : 1.3) * left + vHue.rgb * 0.05 * left;
    }
    c *= inside;
  }
  // Its rim: hot on the inside, a belt of signs, and outside a crown that blows away.
  float edge = exp(-abs(e - 0.835) * 42.0), w = min(fwidth(r), 0.05) * 1.3;
  float n = noise(vec3(cos(th) * 3.0, sin(th) * 3.0, e * 3.4 - uTime * 0.9 + seed)), wisp = noise(vec3(cos(th) * 8.0, sin(th) * 8.0, e * 5.0 - uTime * 1.5));
  float crown = smoothstep(1.36, 0.86, e) * smoothstep(0.84, 0.90, e) * smoothstep(0.42, 0.85, n * 0.6 + wisp * 0.5);
  float many = 20.0, T = th - spin * uTime * 0.10, cell = floor(T / 6.2832 * many), f = abs(fract(T / 6.2832 * many) - 0.5);
  float signs;
  if (k == ${GATE.home}) signs = smoothstep(0.20 + w * 3.0, 0.15, length(vec2(f * 6.2832 / many * 0.965, r - 0.965) / 0.115)) * 1.3 + smoothstep(0.42 + w * 5.0, 0.36, length(vec2((0.5 - f) * 6.2832 / many * 0.965, r - 0.965) / 0.06)) * 0.6;
  else if (k == ${GATE.loop}) signs = smoothstep(-w, w, (0.085 * (1.0 - f * 2.0)) * 1.5 - (1.02 - r)) * step(r, 1.02) * step(0.88, r);
  else signs = strokes(vec2(f * 6.2832 / many * 0.965, r - 0.965) / 0.062, int(hash(vec3(cell, 3.0, 7.0)) * 8.0));
  float bands = smoothstep(w + 0.010, 0.0, abs(r - 0.885)) * 0.6 + smoothstep(w + 0.010, 0.0, abs(r - 1.045));
  vec3 hot = mix(vHue.rgb, vec3(1.0, 0.95, 0.85), 0.6);
  c += hot * edge * 2.1 * (0.7 + 0.6 * n) + vHue.rgb * (crown * 0.5 + (signs * 1.15 + bands * 0.7) * smoothstep(0.35, 1.0, open_)) + vHue.rgb * exp(-max(e - 0.84, 0.0) * 5.5) * 0.16;
  float cover = max(inside * 0.97, (smoothstep(1.10, 1.02, r) * step(0.8, e)) * 0.55);
  float a = vHue.a * smoothstep(0.0, 0.15, open_) * smoothstep(-0.02, 0.10, behind());
  gl_FragColor = out4(c * a, cover * a);
}`,
};

/** Portals: one plate each, and a long way behind it. */
export class Gates implements Layer {
  readonly batch = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], 10, -1);
  readonly code = CODE;
  readonly order = 5;
  readonly lit = false;
  readonly uniforms = {};

  constructor() {
    grid(this.batch, 1, 1, -1, false, -1);
  }
  /** `tall` is half of its height in metres. turn: along which way it lies. */
  put(kind: keyof typeof GATE, x: number, y: number, z: number, tall: number, turn: number, open: number, hue: Rgb, alpha: number, seed: number): void {
    const i = this.batch.next();
    if (i >= 0) sixteen(this.batch.data, i, x, y, z, tall, turn, GATE[kind], open, seed, hue, alpha, 0, 0, 0, 0);
  }
}
