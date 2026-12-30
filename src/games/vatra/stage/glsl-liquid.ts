import { DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { dice } from '../audio/dice';

/** Rings on water that are remembered where there is no grid of waves. */
export const RINGS = 8;

/** Where lava and water lie. One picture for the whole place. */
export const LIQUID = /* glsl */ `
/** Metres to its edge (above zero within), height of its surface, the same without counting pillars, and what it is: below zero lava, up to 1 the open sea. */
uniform sampler2D uLiquid;
uniform vec4 uLiquidK;
vec4 liquid(vec2 q) { return textureLod(uLiquid, (q - uLiquidK.xy) * uLiquidK.zw, 0.0); }
`;

/** The ground, for vertex shaders. In fragments that are lit it is there already. Its points lie on the corners of the squares. */
export const GROUND = /* glsl */ `
uniform sampler2D uRelief;
uniform vec4 uReliefK;
vec4 relief(vec2 xz) { return textureLod(uRelief, (xz / uReliefK.z + 0.5) * vec2(1.0 / (1.0 / (uReliefK.x * uReliefK.z) + 1.0), 1.0 / (1.0 / (uReliefK.y * uReliefK.z) + 1.0)), 0.0); }
`;

/** The light that comes up from lava, to be multiplied by the colour of the stone. shade() asks for it where MAGMA is defined. */
export const MAGMA = /* glsl */ `
${LIQUID}
vec3 magma(vec3 p, vec3 N) {
  vec4 q = liquid(p.xz + N.xz * 0.7);
  if (q.w > -0.02) return vec3(0.0);
  float up = max(p.y - q.y, 0.0), aside = max(-q.x - 0.3, 0.0);
  // It wanders, as slowly as the lava does.
  float slow = 0.72 + 0.56 * noise(vec3(p.xz * 0.22, uTime * 0.11));
  float k = clamp(-q.w, 0.0, 1.0) * exp(-up * 0.46 - aside * 1.15) * (0.52 - 0.48 * N.y) * slow;
  return mix(vec3(1.0, 0.17, 0.02), vec3(1.0, 0.44, 0.11), exp(-up * 0.8)) * k * 5.2;
}
`;

/** Small waves of the wind, rings, and lace of foam: for what is water itself. */
export const RIPPLES = /* glsl */ `
/** Slope in r and g, height in b, and lace in a. Without a seam. */
uniform sampler2D uRipple;
/** Where, how old, how strong. */
uniform vec4 uRings[${RINGS}];
#ifdef FELT
/** The sheet of waves around the hero: how much light it gathers below, air in it, slope. Then its corner, and one over its width. */
uniform sampler2D uFelt;
uniform vec4 uFeltK;
#endif
vec2 ruffle(vec2 q, float wild) {
  float t = uTime;
  vec2 a = texture2D(uRipple, q * 0.083 + vec2(0.012, 0.0074) * t).rg;
  #if DETAIL > 0
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  a += m * texture2D(uRipple, m * q * 0.21 + a * 0.03 - vec2(0.017, -0.011) * t).rg * 0.75;
  #endif
  #if DETAIL > 1
  a += texture2D(uRipple, q * 0.61 + a * 0.02 + vec2(-0.031, 0.043) * t).rg * 0.5;
  #endif
  return a * wild;
}
/** Rings that somebody has made. z: how much air there is in the water. */
vec3 stirred(vec2 q) {
  vec3 s = vec3(0.0);
  #ifdef FELT
  vec2 uv = (q - uFeltK.xy) * uFeltK.z, e = min(uv, 1.0 - uv);
  float in_ = smoothstep(0.0, 0.06, min(e.x, e.y));
  if (in_ > 0.0 && uFeltK.z > 0.0) { vec4 f = texture2D(uFelt, uv); s = vec3(f.ba, f.g) * in_; }
  #else
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = uRings[i];
    if (r.w <= 0.0) continue;
    vec2 d = q - r.xy;
    float l = length(d) + 1e-3, w = l - r.z * 1.5;
    s.xy += d / l * sin(w * 9.0) * exp(-w * w * 5.0) * r.w * exp(-r.z * 1.7) / (0.6 + l * 0.5);
  }
  #endif
  return s;
}
`;

const { sin, cos, sqrt, floor, min, max, PI, exp } = Math;
const SIDE = 256;

/** The picture of small waves: many sines that all fit into it, so it has no seam, and beside them a lace of foam. */
export function ripples(side = SIDE): DataTexture {
  const n = side * side;
  const f = new Float32Array(n * 4);
  const rnd = dice(4711);
  for (let w = 0; w < 46; w++) {
    // Longer ones are higher, and most of them run about the same way.
    const long = 1 + (rnd() * rnd() * 17);
    const way = 0.6 + (rnd() - 0.5) * (rnd() < 0.3 ? 5 : 2.4);
    const [a, b] = [Math.round(cos(way) * long), Math.round(sin(way) * long)];
    const l = Math.hypot(a, b);
    if (!l) continue;
    const [high, from] = [1 / l ** 1.25, rnd() * PI * 2];
    const step = (2 * PI * a) / side;
    const [cs, sn] = [cos(step), sin(step)];
    for (let y = 0; y < side; y++) {
      let [c, s] = [cos(from + (2 * PI * b * y) / side), sin(from + (2 * PI * b * y) / side)];
      for (let x = 0; x < side; x++) {
        const o = (y * side + x) * 4;
        f[o]! += high * a * c;
        f[o + 1]! += high * b * c;
        f[o + 2]! += high * s;
        [c, s] = [c * cs - s * sn, s * cs + c * sn];
      }
    }
  }
  // Lace: threads between bubbles of two sizes.
  for (const [cells, much] of [[9, 0.62], [21, 0.38]] as const) {
    const at = new Float32Array(cells * cells * 2).map(() => 0.14 + rnd() * 0.72);
    const size = side / cells;
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const [u, v] = [(x + 0.5) / size, (y + 0.5) / size];
        const [i, k] = [floor(u), floor(v)];
        let [a, b] = [9, 9];
        for (let q = -1; q <= 1; q++)
          for (let p = -1; p <= 1; p++) {
            const c = (((k + q + cells) % cells) * cells + ((i + p + cells) % cells)) * 2;
            const d = (i + p + at[c]! - u) ** 2 + (k + q + at[c + 1]! - v) ** 2;
            if (d < a) [a, b] = [d, a];
            else b = min(b, d);
          }
        f[(y * side + x) * 4 + 3]! += much * exp(-max(0, sqrt(b) - sqrt(a)) * 7);
      }
  }
  const half = new Uint16Array(n * 4);
  for (let c = 0; c < n; c++) {
    half[c * 4] = DataUtils.toHalfFloat(f[c * 4]! * 0.2);
    half[c * 4 + 1] = DataUtils.toHalfFloat(f[c * 4 + 1]! * 0.2);
    half[c * 4 + 2] = DataUtils.toHalfFloat(f[c * 4 + 2]! * 0.4);
    half[c * 4 + 3] = DataUtils.toHalfFloat(f[c * 4 + 3]!);
  }
  const map = new DataTexture(half, side, side, RGBAFormat, HalfFloatType);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
