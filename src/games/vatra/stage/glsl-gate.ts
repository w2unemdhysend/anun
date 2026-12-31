import type { Code } from '../rendering/pbrMaterials';

/**
 * What stands in the arch between a land and the sky below it: nearly nothing in the middle, so that one sees where one goes, and a rim that shimmers.
 * aAt: metres along the arch, metres from it inwards, metres over the ground. uTide: its own time, slow for an eye that wants to be calm. uHues: the light of the rim and of the veil.
 */
export const GATEWAY: Code = {
  vertex: /* glsl */ `
attribute vec3 aAt;
varying vec3 vPos, vAt;
void main() {
  vPos = position;
  vAt = aAt;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vAt;
uniform float uTide, uCalm;
uniform vec3 uHues[2];
void main() {
  float in_ = max(vAt.y, 0.0), t = uTide;
  // Tongues that reach inwards from the stones and are drawn out along them.
  float slow = noise(vec3(vAt.x * 0.55 + t * 0.10, in_ * 0.9 - t * 0.16, t * 0.07));
  float quick = noise(vec3(vAt.x * 2.3 - t * 0.12, in_ * 2.1 - t * 0.42, 3.0 + t * 0.11));
  float n = slow * 0.62 + quick * 0.38;
  float line_ = exp(-in_ * 16.0), tongues = smoothstep(0.34, 0.78, n) * exp(-in_ * (2.6 - 1.5 * slow));
  float shimmer = 0.75 + 0.25 * sin(vAt.x * 3.1 - t * 1.3 + slow * 6.0) * (1.0 - uCalm);
  // Far inside only threads, as on a soap bubble.
  vec2 p = vec2(vAt.x * 0.22, in_ * 0.35);
  float film = noise(vec3(p * 2.0 + noise(vec3(p * 1.4, t * 0.05)) * 1.6, t * 0.04)), thread = exp(-abs(film - 0.5) * 34.0);
  vec3 c = uHues[0] * (line_ * 1.9 + tongues * 0.95) * shimmer + mix(uHues[1], uHues[0], n) * (tongues * 0.35 + thread * 0.04 * smoothstep(3.2, 0.6, in_) + 0.035);
  // Sparks that are drawn from the rim to the middle.
  vec2 g = vec2(vAt.x * 2.6, in_ * 2.6 - t * 0.5), id = floor(g);
  float h = hash(vec3(id, 5.0));
  c += uHues[0] * smoothstep(0.13, 0.0, length(fract(g) - 0.5 - 0.3 * (vec2(hash(vec3(id, 1.0)), hash(vec3(id, 2.0))) - 0.5))) * step(0.86, h) * exp(-in_ * 0.9) * 1.5 * (1.0 - 0.7 * uCalm);
  float cover = clamp(line_ * 0.5 + tongues * 0.22 + 0.04, 0.0, 0.8);
  // Whoever goes through is not struck by it, and from above one looks over it.
  float a = smoothstep(0.4, 2.2, length(vPos - uEye)) * mix(1.0, smoothstep(3.4, 1.4, vAt.z) * 0.8, uIso) * smoothstep(0.0, 0.25, vAt.z);
  // Whatever the air takes from a light it takes from this one.
  fogged(vec3(0.0), vPos);
  vec3 lit_ = c * a * CLEAR;
  gl_FragColor = vec4(done(lit_).rgb, cover * a);
}`,
};
