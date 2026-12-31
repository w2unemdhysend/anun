import { DIM } from './glsl-sight';
import { NOISE } from './glsl';
import { HEAVEN, SKY } from './glsl-sky';

/** What lands have and halls do not: leaves in the wind, water, a sky, and what drifts through the air. */

export { HEAVEN, SKY };

/* ------------------------------------------------------------ leaves */

const SWAY = /* glsl */ `
uniform vec4 uWind;
/** Everything bends the way the gust goes, and trembles a little even without one. */
vec3 sway(vec3 p, float much, float own) {
  float t = uTime * (0.7 + 0.35 * fract(own * 7.1));
  vec2 calm = vec2(sin(t + own * 9.0 + p.x * 0.35), cos(t * 0.83 + own * 5.0 + p.z * 0.35)) * 0.05 * uWind.w;
  vec2 gust = uWind.xy * uWind.z * (0.34 + 0.12 * sin(uTime * 3.1 + p.x * 0.5 + p.z * 0.4 + own * 6.0));
  float leaf = sin(uTime * 3.4 + p.x * 2.3 + p.y * 1.7 + p.z * 2.1) * 0.02 * (uWind.w + uWind.z * 2.0);
  return vec3(calm.x + gust.x, -dot(gust, gust) * 0.3, calm.y + gust.y) * much + leaf * min(much, 1.0);
}
`;
/** iMore: how much it sways, its foot, 1 when it gives way seen from above, which shape. iEdge: a tint, and a number of its own. */
export const LEAF = {
  vertex: /* glsl */ `
attribute vec4 iMore, iEdge;
#ifdef SHAPES
attribute float aShape;
#endif
uniform float uTime, uIso;
varying vec2 vUv;
varying vec3 vPos, vNor;
varying vec4 vMore, vTint;
${SWAY}
void main() {
  vec3 q = position;
  #ifdef SHAPES
  if (abs(aShape - iMore.w) > 0.5) q = vec3(0.0);
  #endif
  vec4 w = instanceMatrix * vec4(q, 1.0);
  float up = iMore.w > 1.5 ? (instanceMatrix[3].y - w.y) * 0.4 : max(w.y - iMore.y, 0.0);
  w.xyz += sway(w.xyz, iMore.x * up * up * (up > 3.0 ? 3.0 / up : 1.0), iEdge.w);
  vPos = w.xyz;
  vNor = normalize(mat3(instanceMatrix) * normal);
  vUv = uv;
  vMore = iMore;
  vTint = iEdge;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
varying vec2 vUv;
varying vec3 vPos, vNor;
varying vec4 vMore, vTint;
uniform sampler2D uC;
void main() {
  if (vMore.z > 0.5 && bitten(vPos, broken(vPos, vMore.y, HOUSE_REACH))) discard;
  LOFT = max(vPos.y - vMore.y - 1.0, 0.0);
  // No bough hangs right before the eye.
  float cutting = smoothstep(2.6, 1.2, length(vPos - uEye));
  // And not between the eye and the one it follows.
  vec3 way = uHero + vec3(0.0, 1.2, 0.0) - uEye, to = vPos - uEye;
  float along = clamp(dot(to, way) / dot(way, way), 0.0, 1.0);
  cutting = max(cutting, smoothstep(1.5, 0.8, length(to - way * along)) * step(along, 0.97) * (1.0 - uIso));
  if (hatched(cutting)) discard;
  vec4 t = texture2D(uC, vUv);
  #ifdef SOFT
  float a = clamp((t.a - 0.42) / max(fwidth(t.a), 0.0001) + 0.5, 0.0, 1.0);
  if (a < uCrisp) discard;
  #else
  float a = 1.0;
  if (t.a < 0.42) discard;
  #endif
  vec3 V = normalize(uEye - vPos), N = normalize(vNor);
  if (dot(N, V) < -0.2) N = normalize(N + V * 0.6);
  // Inside of a crown it is dark, its rim is bright.
  vec3 alb = t.rgb / max(t.a, 0.3) * vTint.rgb * (0.7 + 0.6 * noise(vPos * 0.6 + vTint.w * 9.0));
  vec3 c = lit(vPos, N, alb, 0.72, 0.0, 0.9, 0.7);
  gl_FragColor = vec4(done(fogged(c, vPos)).rgb, a);
}`,
  shade: /* glsl */ `
varying vec2 vUv;
uniform sampler2D uC;
void main() { if (texture2D(uC, vUv).a < 0.42) discard; gl_FragColor = vec4(1.0); }`,
};

/* ------------------------------------------------------------ water */

/** iMore: how deep it is, its height, 1 in a round pool, 1 for the open sea. iEdge: 2 where the ground beside it is dry. */
export const WATER = {
  vertex: /* glsl */ `
attribute vec4 iMore, iEdge;
varying vec3 vPos, vAt;
varying vec4 vMore, vEdge;
void main() {
  vec4 w = instanceMatrix * vec4(position, 1.0);
  vPos = w.xyz;
  vAt = position;
  vMore = iMore;
  vEdge = iEdge;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  /** Waves are a sum of sines, so nothing has to be kept. Red goes first in deep water, then green. */
  fragment: /* glsl */ `
varying vec3 vPos, vAt;
varying vec4 vMore, vEdge;
uniform sampler2D uC;
uniform vec3 uTint, uWater;
uniform float uScale, uClear;
uniform vec4 uPool[POOLS];
${HEAVEN}
vec2 slope(vec2 p) {
  vec2 s = vec2(0.0), d = vec2(0.8, 0.6);
  float f = 1.1, a = 0.5;
  p += 0.35 * vec2(sin(p.y * 0.7 + uTime * 0.4), cos(p.x * 0.6 - uTime * 0.33));
  for (int i = 0; i < WAVES; i++) {
    s += d * cos(dot(p, d) * f + uTime * (0.7 + 0.35 * f)) * a;
    d = mat2(0.36, 0.93, -0.93, 0.36) * d;
    f *= 1.62;
    a *= 0.8;
  }
  return s;
}
#if DETAIL > 1
float web(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y)), h = fract(sin(vec2(dot(i + c, vec2(127.1, 311.7)), dot(i + c, vec2(269.5, 183.3)))) * 43758.5453);
    vec2 q = c + 0.5 + 0.38 * sin(uTime * 0.7 + h * 6.283) - f;
    float d = dot(q, q);
    if (d < a) { b = a; a = d; } else b = min(b, d);
  }
  return smoothstep(0.16, 0.0, sqrt(b) - sqrt(a));
}
#endif
void main() {
  // How far the next shore is. Where there is stone the water ends at once, where there is ground it runs out.
  float shore = 9.0;
  #ifdef FOAM
  shore = 0.0;
  #else
  if (vMore.z > 0.5) {
    shore = -9.0;
    for (int i = 0; i < POOLS; i++) shore = max(shore, uPool[i].w > 0.0 && abs(uPool[i].y - vMore.y) < 0.4 ? uPool[i].w - length(vPos.xz - uPool[i].xz) : -9.0);
  } else {
    vec4 e = vec4(2.0 - vAt.x, 2.0 - vAt.z, 2.0 + vAt.x, 2.0 + vAt.z) + mix(vec4(9.0), vec4(0.0), step(1.5, vEdge));
    shore = min(min(e.x, e.y), min(e.z, e.w));
  }
  float crook = noise(vec3(vPos.xz * 0.55, 1.0)) * 0.6 + noise(vec3(vPos.xz * 1.7, 5.0)) * 0.4;
  shore += (crook - 0.62) * 1.5 + 0.12 * sin(uTime * 0.7 + vPos.x * 0.4 + vPos.z * 0.3);
  #endif
  vec3 V = normalize(uEye - vPos);
  float l = length(uEye - vPos);
  #ifdef FOAM
  float r = length(vAt.xz) * 2.0 * vMore.x, edge = vMore.z;
  float n = noise(vec3(vPos.xz * 3.1, uTime * 0.35)) * 0.6 + noise(vec3(vPos.xz * 7.7, uTime * 0.6)) * 0.4;
  float ring = smoothstep(edge + 0.42 + 0.1 * sin(uTime * 1.1 + vMore.w), edge + 0.02, r + (n - 0.5) * 0.34) * smoothstep(edge - 0.25, edge - 0.02, r);
  float a = ring * (0.35 + 0.65 * smoothstep(0.42, 0.62, n)) * 0.5;
  if (a < 0.01) discard;
  vec3 c = fogged(lit(vPos, vec3(0.0, 1.0, 0.0), vec3(0.3, 0.33, 0.34), 0.8, 0.0, 1.0, 0.0), vPos);
  gl_FragColor = vec4(done(c).rgb * a, a);
  #else
  // The wet edge: no water any more, but the ground is dark and smooth.
  if (shore < -0.75) discard;
  float depth = vMore.x * smoothstep(-0.05, 0.9, shore), far = smoothstep(30.0, 8.0, l);
  vec2 s = slope(vPos.xz * 1.5) * (0.055 + 0.03 * smoothstep(0.3, 1.0, vMore.x)) * (0.25 + 0.75 * far) * smoothstep(-0.2, 0.7, shore);
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
  float in0 = smoothstep(-0.12, 0.1, shore);
  // The ground, a little beside where it is.
  vec2 at = vPos.xz - s * depth * 3.0 - V.xz / max(V.y, 0.25) * depth * 0.6;
  vec3 ground = texture2D(uC, vec2(at.x, -at.y) * uScale).rgb * uTint;
  float way = depth * (1.0 + 0.8 / max(V.y, 0.3));
  vec3 left = exp(-vec3(2.9, 1.5, 1.15) * way * (1.6 - uClear));
  #if DETAIL > 1
  vec2 q = at + s * 2.0;
  float net = min(web(q * 0.62), 1.0) * 0.6 + web(q * 0.83 + 7.3) * 0.6;
  ground *= 1.0 + net * 0.85 * left.g * in0 * far;
  #endif
  vec3 body = uWater * (1.0 - left);
  vec3 c = lit(vPos, N, ground * mix(0.52, 0.8, in0) * left + body, mix(0.32, 0.13, in0), 0.0, 1.0, 0.0);
  // The sky lies on it.
  float fr = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.02;
  #if DETAIL > 0
  vec3 over = uAir.z > 0.5 ? heaven(normalize(R), 0.0) : SKY * 0.5;
  #else
  vec3 over = uAir.z > 0.5 ? mix(uHorizon, uZenith, R.y) : SKY * 0.5;
  #endif
  c = mix(c, over, fr * in0 * 0.85);
  // Foam where it ends.
  float lace = noise(vec3(vPos.xz * 2.6 + s * 3.0, uTime * 0.22)) * 0.6 + noise(vec3(vPos.xz * 6.9, uTime * 0.4)) * 0.4;
  float rim = smoothstep(0.42, 0.06, shore) * in0, roll = smoothstep(0.2, 0.0, abs(shore - 0.95 - 0.35 * sin(uTime * 0.5 + vPos.x * 0.2))) * 0.6;
  float foam = clamp((rim + roll * step(1.2, vMore.x + vMore.w)) * smoothstep(0.4, 0.66, lace), 0.0, 1.0) * 0.42;
  c = mix(c, lit(vPos, N, vec3(0.3, 0.33, 0.34), 0.85, 0.0, 1.0, 0.0), foam);
  float a = smoothstep(-0.75, -0.1, shore) * mix(0.8, 1.0, in0);
  gl_FragColor = vec4(done(fogged(c, vPos)).rgb * a, a);
  #endif
}`,
};

/* ------------------------------------------------------------ air */

/** A place where everything is light. iMore: its radius, its height, a number of its own. */
export const EDDY = {
  vertex: /* glsl */ `
attribute vec4 iMore;
uniform float uTime;
uniform vec3 uRight, uUp, uGlow;
varying vec2 vAt;
varying vec3 vPos;
varying float vMuch, vKind;
void main() {
  vec3 o = instanceMatrix[3].xyz;
  float r = iMore.x, id = position.z;
  vAt = position.xy;
  vKind = id;
  vec4 p;
  if (id < 0.5) {
    vPos = o + vec3(position.x * r, 0.03, position.y * r);
    vMuch = 1.0;
    p = viewMatrix * vec4(vPos, 1.0);
    p.xyz *= 0.998;
  } else {
    vec3 h = fract(sin(vec3(id * 12.9 + iMore.z, id * 78.2, id * 39.4 + iMore.z * 3.0)) * 43758.5453);
    float t = fract(h.x + uTime * (0.045 + 0.05 * h.y)), a = h.z * 6.283 + uTime * 0.16 * (h.y - 0.3), d = r * 0.92 * sqrt(h.y);
    vPos = o + vec3(cos(a) * d, t * 5.5, sin(a) * d);
    vMuch = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.55, 1.0, t));
    p = viewMatrix * vec4(vPos + (uRight * position.x + uUp * position.y) * (0.03 + 0.045 * h.z), 1.0);
  }
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
varying vec2 vAt;
varying vec3 vPos;
varying float vMuch, vKind;
uniform vec3 uGlow;
void main() {
  float r = length(vAt), a;
  if (vKind < 0.5) {
    if (r > 1.0) discard;
    float th = atan(vAt.y, vAt.x), n = noise(vec3(vPos.xz * 0.9, uTime * 0.14));
    float ring = smoothstep(0.03, 0.0, abs(r - 0.965)) * (0.35 + 0.65 * smoothstep(0.35, 0.6, noise(vec3(th * 5.0 + uTime * 0.2, r * 3.0, 2.0))));
    float turn = smoothstep(0.62, 0.75, fract(th / 6.283 * 3.0 - r * 1.1 + uTime * 0.03 + n * 0.2)) * smoothstep(1.0, 0.5, r) * smoothstep(0.05, 0.4, r);
    a = ring * 0.5 + turn * 0.10 + 0.045 * smoothstep(1.0, 0.2, r);
  } else a = smoothstep(1.0, 0.0, r) * vMuch * 0.9;
  a *= 1.0 - lost(vPos.xz, max(vPos.y - uHero.y - 1.0, 0.0));
  if (a < 0.004) discard;
  vec3 c = uGlow * a * 0.55;
  gl_FragColor = vec4(done(c).rgb * step(0.0005, a), a * 0.25);
}`,
};

/** One cloud of small things that goes along with the eye. What leaves it on one side comes back on the other. */
export const AIR = { dust: 0, leaf: 1, ember: 2, spore: 3, snow: 4, sand: 5, drop: 6, star: 7 } as const;
export const DRIFT = {
  vertex: /* glsl */ `
/** x and y: a corner. z and the other three: where it starts, and a number of its own. */
attribute vec4 iAt;
uniform float uTime, uKind, uIso;
uniform vec3 uEye, uHero, uRight, uUp;
uniform vec4 uWind;
uniform sampler2D uPlace, uLight;
uniform vec4 uField;
uniform vec4 uAirHue;
uniform vec2 uRoofless;
${DIM}
varying vec2 vAt;
varying vec3 vC;
varying float vA;
void main() {
  int k = int(uKind + 0.5);
  float own = iAt.w, t = uTime;
  vec3 fall = k == 1 ? vec3(0.25, -0.62, 0.18) : k == 2 ? vec3(0.12, 0.42, 0.05) : k == 3 ? vec3(0.05, 0.10, 0.03) : k == 4 ? vec3(0.42, -0.85, 0.22) : k == 5 ? vec3(1.7, -0.05, 0.7) : k == 6 ? vec3(0.9, -9.5, 0.4) : k == 7 ? vec3(0.02, 0.05, 0.01) : vec3(0.05, -0.02, 0.03);
  fall *= 0.7 + 0.6 * own;
  fall.xz += uWind.xy * uWind.z * (k == 6 ? 1.5 : 2.6);
  vec3 size = vec3(26.0, 9.0, 26.0), mid = mix(uEye, uHero, uIso);
  mid.y = uHero.y + 3.4;
  vec3 p = iAt.xyz * size + fall * t + vec3(sin(t * 0.7 + own * 40.0), sin(t * 0.9 + own * 23.0) * 0.4, cos(t * 0.6 + own * 31.0)) * (k == 1 ? 0.7 : k == 6 ? 0.0 : 0.35);
  p = mod(p - mid, size) - size * 0.5 + mid;
  // Under a roof none of it falls.
  vec4 P = texture2D(uPlace, p.xz * uField.xy);
  float open = k == 0 || k == 2 || k == 3 ? 1.0 : smoothstep(0.35, 0.8, P.a) * (k == 6 ? mix(uRoofless.x, uRoofless.y, P.b) : 1.0);
  vec3 off = abs(p - mid) / (size * 0.5);
  float a = open * smoothstep(1.0, 0.75, max(off.x, max(off.y, off.z))) * smoothstep(0.5, 1.6, length(p - uEye));
  vec2 q = position.xy;
  vec3 at;
  if (k == 6) at = p + (uRight * q.x * 0.006 + normalize(fall) * q.y * 0.26);
  else if (k == 1) {
    // A leaf turns over and over.
    float b = own * 50.0 + t * (1.5 + own * 2.0), c = t * 1.1 + own * 17.0;
    vec3 x = vec3(cos(b), 0.0, sin(b)), y = vec3(-sin(b) * sin(c), cos(c), cos(b) * sin(c));
    at = p + (x * q.x * 0.62 + y * q.y) * (0.055 + 0.04 * own);
  } else {
    float s = k == 4 ? 0.022 + 0.022 * own : k == 5 ? 0.012 + 0.016 * own : k == 2 ? 0.016 + 0.02 * own : k == 3 ? 0.02 + 0.028 * own : k == 7 ? 0.018 + 0.02 * own : 0.01 + 0.014 * own;
    at = p + (uRight * q.x + uUp * q.y) * s * mix(1.0, 1.5, uIso);
  }
  float beat = k == 3 || k == 7 || k == 2 ? 0.45 + 0.55 * sin(t * (0.8 + own) + own * 60.0) : 1.0;
  float shines = k == 2 ? 2.4 : k == 3 || k == 7 ? 0.9 : 0.0;
  vec3 light = texture2D(uLight, p.xz * uField.xy).rgb;
  vC = uAirHue.rgb * (shines * beat + (shines > 0.0 ? 0.0 : 1.0) * (light * 0.7 + (k == 1 ? 0.75 : k == 0 ? 0.1 : 0.22)));
  vA = a * uAirHue.a * (k == 0 ? 0.5 : k == 6 ? 0.26 : k == 5 ? 0.5 : 0.9) * (shines > 0.0 ? max(beat, 0.0) : 1.0);
  dimBehind(at);
  vA *= vDim;
  vAt = position.xy;
  gl_Position = vA < 0.01 || own > uAirHue.a * 1.3 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec2 vAt;
varying vec3 vC;
varying float vA;
uniform float uKind;
uniform float uTime;
${NOISE}
#ifdef DIRECT
${tone}
#endif
void main() {
  int k = int(uKind + 0.5);
  float a;
  if (k == 1) {
    float w = (1.0 - vAt.y * vAt.y) * (0.75 + 0.25 * vAt.y);
    if (abs(vAt.x) > w) discard;
    a = 1.0;
  } else if (k == 6) a = (1.0 - abs(vAt.x)) * (1.0 - vAt.y * vAt.y);
  else a = smoothstep(1.0, 0.1, length(vAt));
  a *= vA;
  if (a < 0.01) discard;
  vec3 c = vC;
  #ifdef DIRECT
  c = tone(c);
  #endif
  // What shines is added, everything else covers.
  gl_FragColor = vec4(c * a, k == 2 || k == 3 || k == 7 ? a * 0.2 : a);
}`,
};
