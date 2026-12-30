import { Batch } from '../view/batch';
import { NOISE, TONE } from './glsl';
import { PRE, RUNES } from './glsl-fx';
import { DIM } from './glsl-sight';
import { SEEN } from './glsl-seen';
import { grid, sixteen, type Layer } from './layer';
import type { Rgb } from './signs';

const CODE = {
  vertex: /* glsl */ `
attribute vec4 iAt, iForm, iHue;
uniform vec3 uEye, uHero;
${DIM}
varying vec2 vAt;
varying vec3 vPos, vClip;
flat varying vec4 vForm, vHue, vMid;
/** iAt: the middle, and how wide. iForm: how high against how wide, how far up its ribs are lit, how far it is there, a number of its own. */
void main() {
  float th = position.x * 6.2831853, up = position.y * 1.5707963;
  vMid = iAt;
  vForm = iForm; vHue = iHue;
  vAt = position.xy;
  vPos = iAt.xyz + vec3(cos(th) * cos(up), sin(up) * iForm.x, sin(th) * cos(up)) * iAt.w;
  dim(vPos);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  vClip = gl_Position.xyw;
}`,
  fragment: /* glsl */ `
${PRE(NOISE, TONE)}
${SEEN}
varying vec2 vAt;
varying vec3 vPos, vClip;
flat varying vec4 vForm, vHue, vMid;
${RUNES}
float line_(float d, float wide, float w) { return smoothstep(wide + w, wide * 0.3, abs(d)); }
void main() {
  vec3 n = normalize((vPos - vMid.xyz) / vec3(1.0, vForm.x * vForm.x, 1.0)), V = uEye - vPos;
  float far = length(V), look = abs(dot(n, V / far)), rim = pow(clamp(1.0 - look, 0.0, 1.0), 3.0);
  float high = vPos.y - vMid.y, top = vMid.w * vForm.x, round_ = 6.2831853 * vMid.w, belt = round_ * cos(vAt.y * 1.5707963);
  // Bays between ribs that all run up to one point. Each bay is parted once more, and ends in two pointed arches.
  float bays = clamp(floor(round_ / 7.0), 6.0, 20.0), wide = belt / bays, x = vAt.x * bays, id = floor(x + 0.5);
  float rib = (fract(x + 0.5) - 0.5) * wide, half_ = wide * 0.25, y = high - 3.0;
  float pane = floor(x * 2.0), in_ = abs(fract(x * 2.0) - 0.5) * half_ * 2.0;
  float w = max(fwidth(vAt.x) * belt, fwidth(high)) * 1.1;
  float arch = y > 0.0 ? length(vec2(in_ + half_, y)) - half_ * 2.0 : in_ - half_;
  float air_ = noise(vec3(vPos * 0.30 + vec3(0.0, -uTime * 0.10, vForm.w)));
  float smoke_ = noise(vec3(vPos * vec3(0.85, 0.55, 0.85) + vec3(air_ * 2.4, -uTime * 0.22, air_ * 1.7)));
  float veil = smoothstep(0.30, 0.82, air_ * 0.5 + smoke_ * 0.5), low = exp(-high * 0.42);
  // The ribs are lit from their foot upwards, as far as it is charged. Light runs in them like fire in a wick.
  float at = high / top, lit_ = smoothstep(vForm.y + 0.03, vForm.y - 0.05, at) * step(0.01, vForm.y), wick = noise(vec3(high * 0.9 - uTime * 0.7, id * 7.0, vForm.w));
  // Not drawn with a ruler: it trembles a little, and is thick and thin.
  rib += (smoke_ - 0.5) * 0.09; arch += (smoke_ - 0.5) * 0.10;
  float ribs = line_(rib, 0.012 + 0.022 * wick, w) + 0.35 * line_(abs(rib) - 0.17, 0.008, w) * smoothstep(0.96, 0.7, vAt.y);
  ribs *= (0.06 + 1.0 * wick * wick + 0.55 * lit_ * (0.4 + wick) + 1.1 * exp(-abs(at - vForm.y) * 22.0) * step(0.01, vForm.y)) * smoothstep(1.0, 0.9, vAt.y);
  float lace = line_(arch, 0.004 + 0.018 * smoke_, w) * step(y, half_ * 1.8) * (0.05 + 0.75 * smoke_ * smoke_) * step(0.02, abs(rib) / wide);
  // A sign in every window.
  float sign_ = strokes(vec2(in_, high - 2.0) / 0.40, int(hash(vec3(pane, vForm.w, 6.0)) * 8.0)) * step(1.4, high) * step(high, 2.6);
  // Embers rise in it.
  vec2 g = vec2(vAt.x * floor(round_ / 0.8), high / 0.8);
  float col = hash(vec3(floor(g.x), 3.0, vForm.w));
  g.y -= uTime * (0.35 + 0.5 * col) + col * 40.0;
  vec3 cell = vec3(floor(g), 5.0);
  float h = hash(cell), ember = smoothstep(0.10, 0.02, length(fract(g) - 0.5 - 0.35 * vec2(sin(uTime * 0.8 + h * 50.0), h - 0.5))) * step(0.80, h) * smoothstep(5.5, 0.5, high) * (0.6 + 0.4 * sin(uTime * 3.0 + h * 90.0));
  // Whoever stands behind it is lit where he touches it.
  float touch = (1.0 - smoothstep(0.0, 0.35, behind())) * exp(-high * 0.6);
  // One looks through its middle at the fight. From above only its foot is left.
  vec2 s = vClip.xy / vClip.z;
  float seen_ = mix(0.30 + 0.70 * smoothstep(0.25, 0.95, length(s * vec2(0.85, 1.0))), 0.08 + 0.92 * low * low, uIso) * mix(smoothstep(-0.6, 2.0, far - distance(uEye, uHero) * 0.55), 1.0, uIso);
  vec3 warm = mix(vHue.rgb, vec3(1.0, 0.80, 0.50), 0.22);
  float foot = exp(-high * 2.6);
  vec3 c = (warm * (ribs * 0.9 + lace) + vHue.rgb * veil * (0.045 + 0.34 * low + 0.10 * rim)) * seen_;
  c += (warm * sign_ * (0.14 + 0.42 * smoke_) + vHue.rgb * foot * (0.10 + 0.75 * veil)) * mix(0.55 + 0.45 * seen_, 1.0, uIso) + mix(vec3(1.0, 0.42, 0.10), vHue.rgb, 0.35) * ember * 1.3 * (0.4 + 0.6 * seen_) + vHue.rgb * touch * 0.3;
  float cover = (veil * (0.10 + 0.30 * low + 0.12 * rim) + sign_ * 0.2 + ribs * 0.12) * seen_, a = vHue.a * vForm.z * smoothstep(0.3, 2.5, far);
  gl_FragColor = out4(c * a, cover * a);
}`,
};

/** Large vaults of smoke and light over a whole ground: the wall around an arena. One seldom sees more than one, so it may have many corners. */
export class Domes implements Layer {
  readonly batch = new Batch(['iAt', 'iForm', 'iHue', 'iMore'], 3, 0);
  readonly code = CODE;
  readonly order = 5;
  readonly lit = false;
  readonly uniforms = {};

  constructor(pool: number) {
    const k = pool < 300 ? 0 : pool < 800 ? 1 : 2;
    grid(this.batch, [36, 64, 96][k]!, [8, 14, 22][k]!, 0);
  }
  /** `lit`: how far up its ribs burn, 0 to 1. */
  put(x: number, y: number, z: number, r: number, flat: number, lit: number, open: number, hue: Rgb, alpha: number, seed: number): void {
    const i = this.batch.next();
    if (i >= 0) sixteen(this.batch.data, i, x, y, z, r, flat, lit, open, seed, hue, alpha, 0, 0, 0, 0);
  }
}
