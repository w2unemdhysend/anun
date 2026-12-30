import { Vector4, type Texture } from 'three';
import { GRASS } from '../../world/meadow';
import type { Uniforms } from '../../rendering/shared';
import type { BiomeId } from '../../world/plan';
import { ROWS, sheet } from './kinds';

/** What the ground has to know of the grass that stands on it, and the grass of the ground. Uniforms of all shaders. */
export const KINDS = /* glsl */ `
uniform sampler2D uMeadow;
/** One over the width and depth of the place in metres, metres from point to point. w: 0 where nothing grows. */
uniform vec4 uMeadowK;
uniform vec4 uSorts[${GRASS.length * ROWS}];
vec2 meadowAt(vec2 xz) { return (xz / uMeadowK.z + 0.5) / vec2(textureSize(uMeadow, 0)); }
/** The kinds at the nearest point: the usual one and the one among it. */
ivec2 sorts(vec2 xz) {
  int k = int(texelFetch(uMeadow, clamp(ivec2(xz / uMeadowK.z + 0.5), ivec2(0), textureSize(uMeadow, 0) - 1), 0).a * 255.0 + 0.5);
  return ivec2(k & 15, k >> 4);
}
`;
/** What feet, fire, frost and blades have done to it. xy: which way it lies and how much. z: 0 whole, below 1 burning, 1 burnt. w: above zero cut off, below zero frozen. */
export const SCARS = /* glsl */ `
uniform sampler2D uScar;
/** One over the width and depth in metres. w: 0 when nobody remembers. */
uniform vec4 uScarK;
vec4 scars(vec2 xz) { return uScarK.w > 0.5 ? textureLod(uScar, xz * uScarK.xy, 0.0) : vec4(0.0); }
`;
/**
 * For the shader of the ground (it needs NOISE, which WORLD has): the colour of the grass that stands there, and how much of the ground it hides.
 *   vec4 t = turf(vPos.xz); alb = mix(alb, t.rgb, t.a); rough = mix(rough, 0.9, t.a);
 */
export const TURF = /* glsl */ `
${KINDS}
${SCARS}
/** What has fallen from the trees and lies between the grass: colour, how much. */
uniform vec4 uLitter;
vec4 litter(vec2 xz) {
  if (uLitter.w < 0.01) return vec4(0.0);
  float broad = noise(vec3(xz * 0.32, 5.0)), mid = noise(vec3(xz * 2.3, 2.0)), a = noise(vec3(xz.x * 34.0, xz.y * 9.0, 4.0)), b = noise(vec3(xz.x * 9.0, xz.y * 34.0, 6.0));
  return vec4(uLitter.rgb * (0.4 + 1.2 * mix(a, b, step(0.5, mid)) * (0.6 + 0.6 * broad)), uLitter.w * smoothstep(0.26, 0.56, broad + (mid - 0.5) * 0.35));
}
vec4 lawn(vec2 xz) {
  if (uMeadowK.w < 0.5) return vec4(0.0);
  float a = noise(vec3(xz * 2.1, 3.0)), b = noise(vec3(xz * 7.3, 8.0)), c = noise(vec3(xz * 31.0, 1.0));
  vec4 m = texture(uMeadow, meadowAt(xz + (vec2(a, b) - 0.5) * 0.5));
  float much = m.r * smoothstep(0.12, 0.5, m.r + (a - 0.5) * 0.35 + (b - 0.5) * 0.25);
  if (much < 0.01) return vec4(0.0);
  ivec2 k = sorts(xz + (vec2(b, a) - 0.5) * 0.9);
  if (k.x == 0) return vec4(0.0);
  vec4 root = uSorts[k.x * ${ROWS} + 1], tip = uSorts[k.x * ${ROWS} + 2], dry = uSorts[k.x * ${ROWS} + 3];
  vec3 hue = mix(mix(root.rgb, tip.rgb, 0.3 + 0.4 * c), dry.rgb * 0.8, m.b * (0.35 + 0.5 * b));
  vec4 s = scars(xz);
  hue = mix(hue, vec3(0.012, 0.01, 0.009), smoothstep(0.2, 0.8, s.z) * 0.85);
  hue = mix(hue, vec3(0.42, 0.5, 0.56), clamp(-s.w, 0.0, 1.0) * 0.6);
  return vec4(hue * (0.62 + 0.5 * b), much * 0.92);
}
vec4 turf(vec2 xz) {
  vec4 g = lawn(xz), l = litter(xz);
  float a = g.a + l.a * (1.0 - g.a);
  return a < 0.01 ? vec4(0.0) : vec4((g.rgb * g.a + l.rgb * l.a * (1.0 - g.a)) / a, a);
}
`;

/** The same uniforms for everybody: a place that is shown writes its own into them. */
export const turfUniforms = (): Uniforms => ({ uMeadow: { value: null as Texture | null }, uMeadowK: { value: new Vector4(1, 1, 0.5, 0) }, uSorts: { value: sheet() }, uLitter: { value: new Vector4() } });

/** Lands whose trees drop so much that the floor is made of it. */
export const LITTER: Partial<Record<BiomeId, readonly [number, number, number, number]>> = { pinewood: [0.062, 0.04, 0.022, 0.85] };
