import { NOISE, TONE } from './glsl';
import { PRE } from './glsl-fx';
import { DIM } from './glsl-sight';
import { SEEN } from './glsl-seen';

/**
 * Beams have a body: most of their strands are round tubes, so that one sees around them from behind the shoulder as well as from above.
 * What is only light is a ribbon that looks at the eye.
 *
 * Nothing in a beam passes one point more than three times a second: fast things are long rather than many.
 */
export const STRAND = { fire: 0, water: 1, oil: 2, needle: 3, storm: 4, force: 5, light: 6, halo: 7, core: 8, rime: 9, thread: 10 } as const;

export const RAYS = {
  vertex: /* glsl */ `
attribute vec4 iA, iB, iHue, iMore;
uniform float uTime;
uniform vec3 uEye, uHero;
${DIM}
varying vec2 vAt;
varying float vLong, vAlong, vWeight, vFar;
/** Where the skin of the tube looks, where this is, and its place in the tube: around the middle in metres. */
varying vec3 vNor, vPos, vIn;
flat varying vec4 vHue;
flat varying vec2 vKind;
${NOISE}
/** A path that breaks every so often, and glides from one shape into the next. */
vec2 crooked(float at, float seed, float wide, float each) {
  float g = at / each, i = floor(g), f = g - i, t = uTime * 1.5;
  vec2 a = vec2(noise(vec3(i * 3.7, t, seed)), noise(vec3(i * 3.7 + 9.0, t, seed + 4.0))), b = vec2(noise(vec3(i * 3.7 + 3.7, t, seed)), noise(vec3(i * 3.7 + 12.7, t, seed + 4.0)));
  return (mix(a, b, f) - 0.5) * wide;
}
/** iA: from where, how wide. iB: to where, what. iMore: how it winds: where it begins, how far out, how often a metre, how fast. */
void main() {
  vec3 d = iB.xyz - iA.xyz;
  float L = max(length(d), 1e-3), k = iB.w;
  d /= L;
  float at = position.y * L, wide = iA.w, end = L - at, tame = min(1.0, min(at * 1.2, end * 1.6));
  vec3 e = abs(d.y) > 0.95 ? normalize(cross(d, vec3(1.0, 0.0, 0.0))) : normalize(cross(d, vec3(0.0, 1.0, 0.0))), f = cross(d, e);
  float turn = iMore.x + at * iMore.z - uTime * iMore.w;
  vec2 aside = vec2(cos(turn), sin(turn)) * iMore.y * tame;
  if (k > 3.5 && k < 4.5) aside = (crooked(at, iMore.x, iMore.y, 0.62) + crooked(at, iMore.x + 7.0, iMore.y * 0.42, 0.21)) * tame;
  vec3 w = iA.xyz + d * at + e * aside.x + f * aside.y;
  bool tube = k < 2.5 || (k > 3.5 && k < 6.5) || k > 8.5;
  vWeight = 1.0;
  if (tube) {
    float th = position.x * 3.14159265, R = wide;
    if (k < 0.5) {
      // Fire leaves the hand narrow and gets wider and wilder. The last of iMore.w is not a speed here, all layers run alike.
      R *= mix(0.32, 1.12, sqrt(position.y));
      R *= 0.80 + 0.62 * noise(vec3(at * 1.1 - uTime * 3.4, cos(th) * 1.3 + iMore.x, sin(th) * 1.3));
    } else if (k < 1.5) R *= 0.78 + 0.55 * noise(vec3(at * 1.6 - uTime * 3.4, cos(th) * 0.8 + iMore.x * 3.0, sin(th) * 0.8));
    else if (k < 2.5) R *= 0.72 + 0.36 * sin(at * 2.6 - uTime * 4.2 + iMore.x * 3.0) * tame + 0.55 * noise(vec3(at * 1.4 - uTime * 2.2, iMore.x * 5.0, 1.0));
    else if (k > 4.5 && k < 5.5) R *= mix(0.42, 1.0, smoothstep(0.0, 0.35, position.y)) * (1.0 + 0.05 * sin(at * 4.0 - uTime * 6.0));
    else if (k > 8.5 && k < 9.5) R *= mix(0.35, 1.15, sqrt(position.y));
    // It closes at both ends.
    R *= smoothstep(-0.02, 0.12, at) * (k < 0.5 || k > 8.5 ? 1.0 : smoothstep(-0.02, 0.10, end));
    vNor = e * cos(th) + f * sin(th);
    vIn = vec3(cos(th) * R, sin(th) * R, R);
    w += vNor * R;
  } else {
    vec3 V = normalize(uEye - w), s = cross(d, V);
    float l = length(s);
    s = l > 1e-3 ? s / l : e;
    // The second plate stands across the first one, for whoever looks along the beam.
    if (position.z > 0.5) { s = cross(d, s); vWeight = smoothstep(0.45, 0.95, abs(dot(V, d))); }
    w += s * position.x * wide;
    vNor = V;
    vIn = vec3(position.x * wide, 0.0, wide);
  }
  // The second plate of a tube would only be the same once more.
  if (tube && position.z > 0.5) w = iA.xyz;
  vAt = position.xy;
  vLong = L;
  vAlong = at;
  vPos = w;
  dim(w);
  vFar = distance(uEye, w);
  vHue = iHue;
  vKind = vec2(k, iMore.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
  fragment: /* glsl */ `
${PRE(NOISE, TONE)}
${SEEN}
uniform sampler2D uBehind;
varying vec2 vAt;
varying float vLong, vAlong, vWeight, vFar;
varying vec3 vNor, vPos, vIn;
flat varying vec4 vHue;
flat varying vec2 vKind;
/** The finished picture behind this, a little aside. */
vec3 through(vec2 aside) {
  #ifdef DEPTHS
  return min(textureLod(uBehind, clamp(gl_FragCoord.xy * uDepthK.zw + aside, 0.002, 0.998), 0.0).rgb, 4.0);
  #else
  return vec3(0.03);
  #endif
}
void main() {
  int k = int(vKind.x + 0.5);
  float x = vAt.x, y = abs(x), at = vAlong, end = vLong - at, seed = vKind.y * 3.7;
  float a = vHue.a * vWeight * smoothstep(0.5, 1.6, vFar), cover = 0.0;
  vec3 c = vec3(0.0), V = normalize(uEye - vPos), N = normalize(vNor);
  float facing = abs(dot(N, V)), rim = 1.0 - facing;
  // The light of a room: something bright above, something dim below.
  vec3 M = dot(N, V) < 0.0 ? -N : N, R = reflect(-V, M);
  float above_ = smoothstep(-0.35, 0.95, R.y + (noise(vec3(R * 2.3 + 5.0)) - 0.5) * 0.7), spark_ = pow(max(dot(R, normalize(vec3(0.35, 0.85, 0.25))), 0.0), 48.0);
  if (k == ${STRAND.fire}) {
    // A cloud of fire: how much of it the eye looks through, and where it is torn. The same numbers at every place around it, so it has no seam.
    vec3 q = vec3(at * 0.85 - uTime * 3.3, vIn.xy * 2.6);
    float n = noise(q + seed) * 0.55 + noise(q * vec3(2.1, 2.0, 2.0) + vec3(-uTime * 1.6, seed, 0.0)) * 0.30 + noise(q * vec3(4.4, 4.2, 4.2) + vec3(-uTime * 2.6, 0.0, seed)) * 0.15;
    float heat = facing * 1.05 + (n - 0.52) * 2.5 - 0.26 - 0.22 * vAt.y;
    float body = smoothstep(0.0, 0.34, heat);
    c = mix(vec3(0.62, 0.035, 0.004), vec3(1.0, 0.26, 0.025), smoothstep(0.02, 0.5, heat));
    c = mix(c, vec3(1.0, 0.60, 0.16), smoothstep(0.45, 0.95, heat));
    c = mix(c, vec3(1.0, 0.86, 0.55), smoothstep(0.95, 1.45, heat));
    c *= body * (0.16 + 0.72 * heat) * a * mix(vec3(1.0), vHue.rgb, 0.25);
    // What burns out turns into soot at its edge.
    cover = body * (0.10 + 0.30 * smoothstep(0.55, 0.1, heat)) * a;
  } else if (k == ${STRAND.water}) {
    vec3 q = vec3(at * 1.5 - uTime * 3.0, vIn.xy * 9.0);
    float n = noise(q + seed), m = noise(q * 2.3 + seed + 4.0);
    vec3 B = normalize(M + (vec3(n, m, noise(q * 1.7 + 9.0)) - 0.5) * 0.9);
    vec2 bend = (viewMatrix * vec4(B, 0.0)).xy;
    R = reflect(-V, B);
    float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(B, V), 0.0, 1.0), 4.0);
    float foam = smoothstep(0.60, 0.82, noise(vec3(at * 2.4 - uTime * 3.2, vIn.xy * 14.0) + seed)) * (0.35 + 0.65 * vAt.y);
    vec3 deep = through(-bend * 0.045) * mix(vec3(0.72, 0.92, 0.96), vHue.rgb * 1.2, 0.35 + 0.25 * facing) + vHue.rgb * 0.035;
    c = deep * (1.0 - F) + (vHue.rgb * 0.55 + vec3(0.20, 0.24, 0.26)) * smoothstep(-0.2, 1.0, R.y) * (F + 0.10);
    c += vec3(0.85, 0.95, 1.0) * pow(max(dot(R, normalize(vec3(0.35, 0.85, 0.25))), 0.0), 36.0) * 1.3 + vec3(0.42, 0.50, 0.52) * foam * 0.7;
    #ifdef DEPTHS
    cover = a;
    c *= a;
    #else
    cover = (0.45 + 0.4 * foam) * a;
    c *= a;
    #endif
  } else if (k == ${STRAND.oil}) {
    // Black and thick. Only the light on its back tells that it is round, and where it is thin it breaks into colours.
    vec3 B = normalize(M + (vec3(noise(vec3(at * 1.4 - uTime * 2.2, vIn.xy * 5.0) + seed), noise(vec3(at * 1.4 - uTime * 2.2, vIn.xy * 5.0 + 7.0)), 0.5) - 0.5) * 0.7);
    R = reflect(-V, B);
    float F = 0.05 + 0.95 * pow(1.0 - clamp(dot(B, V), 0.0, 1.0), 4.0), film = rim * 1.3 + noise(vec3(at * 1.1 - uTime * 1.2, vIn.xy * 3.0)) * 1.2;
    vec3 oily = mix(vec3(0.55), 0.5 + 0.5 * cos(6.2832 * (film * vec3(0.9, 1.1, 1.34) + vec3(0.05, 0.36, 0.66))), 0.65);
    c = vec3(0.008, 0.006, 0.005) + oily * (F * 0.34 + 0.012) * smoothstep(-0.3, 0.9, R.y) + vec3(0.95, 0.80, 0.58) * pow(max(dot(R, normalize(vec3(0.35, 0.85, 0.25))), 0.0), 42.0) * 1.1 + vHue.rgb * F * 0.10;
    c *= a;
    cover = a;
  } else if (k == ${STRAND.needle}) {
    // Needles that fly side by side, each with a bright and a dark face.
    for (int i = 0; i < 3; i++) {
      float s = float(i), g = at * (0.55 + s * 0.22) - uTime * (2.2 + s * 0.5) + seed + s * 5.3, cell = floor(g), f = g - cell;
      float h = hash(vec3(cell, s, 3.0)), h2 = hash(vec3(cell, s, 7.0));
      float mid = (h - 0.5) * 1.35 + (h2 - 0.5) * 0.4 * f, thick = (0.05 + 0.07 * h2) * smoothstep(0.0, 0.14, f) * (1.0 - f) * 1.5;
      float off = x - mid, in_ = smoothstep(thick, thick * 0.72, abs(off)) * step(0.004, thick);
      c += (vHue.rgb * (off < 0.0 ? 1.15 : 0.30) + vec3(0.6) * smoothstep(0.25, 0.0, abs(off) / max(thick, 0.01)) * 0.5) * in_ * a;
      cover = max(cover, in_ * 0.55 * a);
    }
  } else if (k == ${STRAND.storm}) {
    float hot = pow(clamp(facing, 0.0, 1.0), 2.2);
    c = (mix(vHue.rgb, vec3(0.9, 0.9, 1.0), hot) * (0.35 + 2.3 * hot)) * a;
    cover = 0.3 * hot * a;
  } else if (k == ${STRAND.force}) {
    // Air that is pressed together: one sees it only by what it bends, and by the rings that run along it.
    float th = x * 3.14159, ring = at * 0.62 - uTime * 1.9, f = fract(ring), n = noise(vec3(at * 0.9 - uTime * 2.6, vIn.xy * 4.0 + seed));
    float hoop = smoothstep(0.78, 0.985, f) * smoothstep(1.0, 0.985, f), shell = pow(clamp(rim, 0.0, 1.0), 2.4), streak = smoothstep(0.62, 0.86, noise(vec3(at * 0.35 - uTime * 2.2, vIn.xy * 17.0)));
    vec2 bend = (viewMatrix * vec4(M, 0.0)).xy;
    vec3 air = through(-bend * (0.03 * smoothstep(0.0, 0.7, rim) + 0.022 * hoop));
    c = air * (1.0 - 0.10 * shell) + vHue.rgb * (shell * (0.16 + 0.24 * n) + hoop * (0.10 + 0.42 * rim) + streak * 0.12);
    #ifdef DEPTHS
    c *= a;
    cover = a;
    #else
    c = vHue.rgb * (shell * 0.4 + hoop * (0.10 + 0.42 * rim) + streak * 0.10) * a;
    cover = 0.12 * a;
    #endif
  } else if (k == ${STRAND.light}) {
    // Glass filled with morning: a clear skin, long slow streaks inside.
    float streak = noise(vec3(at * 0.22 - uTime * 0.5, vIn.xy * 26.0)), slow = pow(1.0 - abs(fract(at * 0.28 - uTime * 0.5) - 0.5) * 2.0, 5.0);
    c = vHue.rgb * vec3(1.0, 0.88, 0.68) * (pow(clamp(rim, 0.0, 1.0), 3.0) * 0.55 + pow(clamp(facing, 0.0, 1.0), 1.5) * (0.10 + 0.26 * streak * streak) + slow * 0.16 * facing) * a;
  } else if (k == ${STRAND.core}) {
    c = (vHue.rgb * pow(max(0.0, 1.0 - y), 2.0) * 0.9 + mix(vHue.rgb, vec3(1.0, 0.97, 0.90), 0.75) * smoothstep(0.42, 0.10, y) * 1.7) * (0.92 + 0.16 * noise(vec3(at * 0.8 - uTime * 2.0, seed, 0.0))) * a;
    cover = smoothstep(0.6, 0.1, y) * 0.35 * a;
  } else if (k == ${STRAND.rime}) {
    // Breath of ice around the needles.
    vec3 q = vec3(at * 0.7 - uTime * 2.1, vIn.xy * 3.4);
    float n = noise(q + seed) * 0.62 + noise(q * 2.4 + seed) * 0.38, glint = smoothstep(0.86, 0.95, noise(vec3(at * 5.0 - uTime * 4.0, vIn.xy * 22.0)));
    float mist = smoothstep(0.38, 0.85, n) * smoothstep(0.05, 0.75, facing);
    c = (vHue.rgb * mist * 0.24 + vec3(0.8, 0.95, 1.0) * glint * 0.8) * a;
    cover = mist * 0.22 * a;
  } else if (k == ${STRAND.thread}) {
    // A thin wire of light that winds around the others.
    float hot = pow(clamp(facing, 0.0, 1.0), 1.6), run = 0.35 + 0.65 * pow(1.0 - abs(fract(at * 0.22 - uTime * 0.7 + seed) - 0.5) * 2.0, 2.0);
    c = mix(vHue.rgb, vec3(1.0), hot * 0.4) * (0.25 + 1.2 * hot) * run * a;
  } else c = vHue.rgb * a * pow(max(0.0, 1.0 - y), 2.6);
  // It comes out of the hand and does not stop like a cut stick, and where it meets something it has no hard line.
  float ends = smoothstep(0.0, 0.30, at) * smoothstep(0.0, k == ${STRAND.fire} || k == ${STRAND.rime} ? 0.5 : 0.10, end);
  if (k != ${STRAND.oil} && k != ${STRAND.water} && k != ${STRAND.force}) ends *= smoothstep(-0.02, 0.22, behind());
  gl_FragColor = out4(c * ends, cover * ends);
}`,
};
