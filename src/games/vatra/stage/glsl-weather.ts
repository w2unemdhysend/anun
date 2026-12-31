import { NOISE } from './glsl';
import { SOFT } from './glsl-air';
import { GROUND } from './glsl-liquid';
import { DIM } from './glsl-sight';

/** Rain, splashes and ash. Nothing is reckoned for them but the time: where each of them is follows from a few numbers of its own. */

const HEAD = /* glsl */ `
attribute vec4 iAt;
uniform float uTime, uIso, uHoles, uFlash;
uniform vec3 uEye, uHero, uRight, uUp, uHorizon, uZenith;
/** How much rain falls, how much ash, and which way the rain is blown. */
uniform vec4 uFalls;
uniform sampler2D uPlace, uLight;
uniform vec4 uField, uAir;
/** The nearest holes in vaults: x, z, how wide, how high the vault is. How high the shafts over them end. Light that comes down through them. */
uniform vec4 uWells[WELLS], uWellTops;
uniform vec3 uWellDay;
${GROUND}
${DIM}
/** Water is never darker than this for who looks down on it. */
const vec3 FAINT = vec3(0.05, 0.06, 0.075);
uniform vec2 uRoofless;
/** Under a roof or a vault nothing falls. In a place without any sky it only falls through holes. */
float openAt(vec2 xz) {
  if (uAir.z < 0.5) return 0.0;
  vec4 P = textureLod(uPlace, xz * uField.xy, 0.0);
  return smoothstep(0.35, 0.8, P.a) * smoothstep(0.4, 0.8, mix(uRoofless.x, uRoofless.y, P.b));
}
/** One of the nearest two holes. */
vec4 hole(float own, out float top) {
  int i = own > 0.5 ? 1 : 0;
  vec4 w = uWells[i];
  if (w.z <= 0.0) { w = uWells[0]; i = 0; }
  top = uWellTops[i];
  return w;
}
`;

/** iAt: where it starts, and a number of its own. */
export const FALLING = {
  vertex: /* glsl */ `
${HEAD}
varying vec2 vAt;
varying vec4 vC;
varying float vOwn;
void main() {
  float own = iAt.w, t = uTime, a = 1.0;
  vec3 p, go;
  #ifdef RAIN
  // Heavy drops fall faster than small ones, and are blown aside less.
  float fast = 13.0 + 7.0 * own;
  go = vec3(uFalls.z * 13.0, -fast, uFalls.w * 13.0);
  vec3 size = mix(vec3(30.0, 15.0, 30.0), vec3(30.0, 12.0, 30.0), uIso);
  #else
  // Flakes swing to and fro like leaves of paper.
  float fast = 0.55 + 0.75 * own;
  go = vec3(uFalls.z * 1.6 + 0.15, -fast, uFalls.w * 1.6);
  vec3 size = vec3(26.0, 11.0, 26.0);
  vec3 swing = vec3(sin(t * (0.7 + own) + own * 60.0), 0.25 * sin(t * 1.3 + own * 31.0), cos(t * (0.6 + own * 0.7) + own * 43.0)) * 0.45;
  #endif
  if (uHoles > 0.5) {
    float top;
    vec4 w = hole(fract(own * 7.77), top);
    if (w.z <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    // Down through the shaft: from some way up in it to the floor.
    float foot = relief(w.xy).r, high = w.w + 7.0 - foot, r = w.z * 0.82 * sqrt(iAt.x), f = iAt.z * 6.2832;
    p = vec3(w.x + cos(f) * r, foot + high * (1.0 - fract(iAt.y + t * fast / high)), w.y + sin(f) * r);
    a = smoothstep(high, high - 3.0, p.y - foot) * smoothstep(46.0, 34.0, length(uEye.xz - w.xy)) * (1.0 - uIso);
    go.xz *= 0.12;
  } else {
    vec3 mid = mix(uEye + normalize(vec3(-viewMatrix[0][2], 0.0, -viewMatrix[2][2]) + vec3(1e-4)) * 9.0, uHero, uIso);
    mid.y = mix(uEye.y + 2.0, uHero.y + 4.0, uIso);
    p = iAt.xyz * size + go * t;
    p = mod(p - mid, size) - size * 0.5 + mid;
    vec3 off = abs(p - mid) / (size * 0.5);
    a = openAt(p.xz) * smoothstep(1.0, 0.8, max(off.x, max(off.y, off.z)));
  }
  #ifndef RAIN
  p += swing;
  #endif
  float l = length(p - uEye);
  a *= smoothstep(0.6, 2.2, l);
  vec2 q = position.xy;
  vec3 at, light = texture2D(uLight, p.xz * uField.xy).rgb;
  vec3 day = uHoles > 0.5 ? uWellDay * 0.6 : (uHorizon + uZenith) * 0.5;
  day += vec3(0.42, 0.5, 0.62) * uFlash;
  vOwn = own;
  #ifdef RAIN
  vec3 way = normalize(go), side = cross(way, uEye - p);
  side /= max(length(side), 1e-3);
  // Far away it is no thinner than a dot of the picture, only paler.
  float thin = 0.0045 + 0.004 * own, wide = max(thin, l * mix(0.00055, 0.0009, uIso));
  at = p + side * q.x * wide + way * q.y * (0.26 + 0.34 * own) * mix(1.0, 0.7, uIso);
  // From above there is no sky behind it, only ground that is about as bright: there it has to be brighter than that, even under a black sky.
  vC = vec4(max(day, FAINT * uIso) * mix(1.5, 2.8, uIso) + light * 0.10 + 0.012, a * uFalls.x * 0.62 * sqrt(thin / wide) * mix(1.0, 1.5, uIso));
  if (fract(own * 91.7) > uFalls.x) vC.a = 0.0;
  #else
  float turn = t * (0.8 + own * 1.7) + own * 80.0, big = 0.012 + 0.034 * fract(own * 13.0) * fract(own * 29.0);
  vec2 k = vec2(cos(turn), sin(turn));
  // Now it shows its face, now its edge.
  at = p + (uRight * (q.x * k.x - q.y * k.y) + uUp * (q.x * k.y + q.y * k.x) * (0.35 + 0.65 * abs(sin(turn * 0.83)))) * max(big, l * 0.0008);
  // One in ten still glows.
  float glows = step(0.9, fract(own * 57.3)) * (0.55 + 0.45 * sin(t * 5.0 + own * 90.0));
  // Pale on the side of the light, dark against the sky.
  vec3 grey = (dot(day, vec3(0.33)) * 0.55 + light * 0.22 + 0.006) * mix(0.28, 1.0, smoothstep(0.5, 0.2, (p.y - uEye.y) / l + 0.35 * (own - 0.5)));
  vC = vec4(mix(grey, vec3(3.4, 0.95, 0.14), glows), a * (0.8 + 0.2 * glows));
  if (fract(own * 91.7) > uFalls.y) vC.a = 0.0;
  #endif
  dimBehind(at);
  vC.a *= vDim;
  vAt = q;
  gl_Position = vC.a < 0.01 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec2 vAt;
varying vec4 vC;
varying float vOwn;
#ifdef DIRECT
${tone}
#endif
void main() {
  #ifdef RAIN
  float a = (1.0 - vAt.x * vAt.x) * smoothstep(1.0, 0.2, abs(vAt.y));
  #else
  // Burnt leaves have no round edge.
  float f = atan(vAt.y, vAt.x), a = smoothstep(0.0, 0.22, 0.72 + 0.2 * sin(f * 3.0 + vOwn * 40.0) + 0.1 * sin(f * 7.0 + vOwn * 17.0) - length(vAt));
  #endif
  a *= vC.a;
  if (a < 0.008) discard;
  vec3 c = vC.rgb;
  #ifdef DIRECT
  c = tone(c);
  #endif
  gl_FragColor = vec4(c * a, a * 0.85);
}`,
};

/** A drop hits the ground: a crown of water that stands for a moment. Each keeps its own time, and every time it is somewhere else. */
export const SPLASH = {
  vertex: /* glsl */ `
${HEAD}
varying vec3 vAt;
varying vec4 vC;
float dice(float a, float b) { return fract(sin(dot(vec2(a, b), vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float own = iAt.w, life = 0.24 + 0.12 * own, turn = uTime / life + own * 37.0, n = floor(turn), t = turn - n;
  vec2 e = vec2(dice(n, iAt.x * 99.0), dice(n, iAt.y * 99.0));
  vec3 p;
  float a = 1.0;
  if (uHoles > 0.5) {
    float top;
    vec4 w = hole(fract(own * 7.77), top);
    if (w.z <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    p.xz = w.xy + vec2(cos(e.x * 6.2832), sin(e.x * 6.2832)) * w.z * 0.85 * sqrt(e.y);
    a = 1.0 - uIso;
  } else {
    // Before the eye rather than behind it, and on squares of the ground, so that they do not go along with whoever walks.
    vec2 mid = mix(uEye.xz + normalize(vec2(-viewMatrix[0][2], -viewMatrix[2][2]) + 1e-4) * 6.0, uHero.xz, uIso), size = vec2(mix(17.0, 26.0, uIso));
    p.xz = mod(e * size * 7.0 - mid, size) - size * 0.5 + mid;
    a = openAt(p.xz);
  }
  p.y = relief(p.xz).r;
  if (abs(p.y - uHero.y) > 6.0) a = 0.0;
  float l = length(p - uEye), big = (0.03 + 0.05 * own) * (0.45 + 0.9 * t) * (1.0 + 0.7 * uIso);
  vec2 q = position.xy;
  vec3 up = mix(vec3(0.0, 1.0, 0.0), uUp, uIso * 0.6);
  vec3 at = p + vec3(0.0, 0.015, 0.0) + uRight * q.x * big * 1.25 + up * (q.y * 0.5 + 0.5) * big * 1.5;
  vec3 light = texture2D(uLight, p.xz * uField.xy).rgb, day = uHoles > 0.5 ? uWellDay * 0.6 : (uHorizon + uZenith) * 0.5;
  vC = vec4(max(day, FAINT * uIso) * 1.7 + light * 0.16 + vec3(0.42, 0.5, 0.62) * uFlash + 0.01, a * uFalls.x * (1.0 - t) * 0.75 * max(smoothstep(20.0, 9.0, l), uIso) * smoothstep(0.8, 2.0, l));
  if (fract(own * 91.7) > uFalls.x) vC.a = 0.0;
  dim(p);
  vC.a *= vDim;
  vAt = vec3(q.x, q.y * 0.5 + 0.5, t);
  gl_Position = vC.a < 0.01 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec3 vAt;
varying vec4 vC;
#ifdef DIRECT
${tone}
#endif
void main() {
  float x = vAt.x, y = vAt.y, t = vAt.z;
  // Two lips that bend outwards, a low ring at their foot, and a few drops above them.
  float lip = abs(abs(x) - (0.34 + 0.5 * y * y)) - 0.05, a = smoothstep(0.09, 0.0, lip) * smoothstep(0.85, 0.2, y) * (1.0 - t * 0.6);
  a += smoothstep(0.16, 0.0, abs(length(vec2(x, y * 3.6)) - 0.35 - 0.6 * t)) * 0.8;
  vec2 d = vec2(abs(x) - 0.55 - 0.2 * t, y - 0.35 - 1.5 * t + 1.4 * t * t);
  a += smoothstep(0.10, 0.02, length(d));
  a = min(a, 1.0) * vC.a;
  if (a < 0.01) discard;
  vec3 c = vC.rgb;
  #ifdef DIRECT
  c = tone(c);
  #endif
  gl_FragColor = vec4(c * a, a * 0.7);
}`,
};

/** Walls of rain around the eye, one behind the other: what is too far away to be drawn drop by drop. */
export const CURTAIN = {
  vertex: /* glsl */ `
attribute vec4 iAt;
uniform vec3 uEye;
varying vec3 vPos;
varying vec3 vK;
void main() {
  float n = iAt.x, r = n < 0.5 ? 15.0 : n < 1.5 ? 27.0 : 46.0;
  vPos = vec3(uEye.x + position.x * r, uEye.y + mix(-0.35, 0.62, position.y) * r, uEye.z + position.z * r);
  vK = vec3(n, r, position.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec3 vPos;
varying vec3 vK;
uniform float uTime, uIso, uFlash;
uniform vec3 uEye, uHorizon, uZenith;
uniform vec4 uFalls, uField, uAir;
uniform vec2 uRoofless;
uniform sampler2D uPlace;
${NOISE}
${SOFT}
#ifdef DIRECT
${tone}
#endif
void main() {
  if (uIso > 0.5 || uAir.z < 0.5) discard;
  vec2 d = vPos.xz - uEye.xz;
  // Threads lie still in the world while the eye goes by: how far around, in metres, and how high.
  float n = vK.x, turn = atan(d.y, d.x) * vK.y, y = vPos.y, lean = dot(uFalls.zw, vec2(-d.y, d.x) / vK.y);
  float u = turn + y * lean, v = y + uTime * (15.0 + n * 2.0), a = 0.0;
  float each = 0.09 + 0.10 * n, i = floor(u / each), own = hash(vec3(i, n * 7.0, 1.0));
  float x = abs(fract(u / each) - 0.5) * 2.0, long_ = 1.3 + 1.4 * n, w = fract(v / long_ + own * 9.0);
  a = smoothstep(0.22, 0.0, x) * smoothstep(0.0, 0.12, w) * smoothstep(0.62, 0.3, w) * step(own, 0.55);
  vec4 P = texture2D(uPlace, vPos.xz * uField.xy);
  // It comes in sheets.
  float sheet = noise(vec3(turn * 0.10 + uTime * 0.35, y * 0.04, uTime * 0.25 + n * 5.0));
  a = a * (0.35 + 0.9 * sheet) * 0.5 + 0.10 * smoothstep(0.35, 0.8, sheet);
  a *= smoothstep(0.0, 0.25, vK.z) * smoothstep(1.0, 0.6, vK.z) * uFalls.x * smoothstep(0.35, 0.8, P.a) * mix(uRoofless.x, uRoofless.y, P.b) * smoothstep(0.0, 2.5, behind()) * (1.0 - 0.2 * n);
  if (a < 0.004) discard;
  vec3 c = (uHorizon * 1.15 + uZenith * 0.35) + vec3(0.42, 0.5, 0.62) * uFlash * 0.7;
  #ifdef DIRECT
  c = tone(c);
  #endif
  gl_FragColor = vec4(c * a, a);
}`,
};
