import { NOISE } from './glsl';
import { GROUND } from './glsl-liquid';
import { DIM } from './glsl-sight';
import { WIND } from './glsl-wind';

/** What hangs in the air of a place and never moves away from it: shafts of light, smoke, embers, spray and fog. Nothing is reckoned for it but the time. */

const NEAR = /* glsl */ `
${GROUND}
uniform sampler2D uLight;
uniform vec4 uField;
/** Metres from the ground and from the walls: whatever is soft ends there without a line. */
float free_(vec3 p, float r) {
  vec4 g = relief(p.xz);
  return smoothstep(0.0, r, p.y - g.r) * mix(1.0, smoothstep(-0.2, r, g.g), step(p.y, g.r + 3.6));
}
`;

/** How far behind this dot the next solid thing stands, in metres. Without a picture of depth: far away. */
export const SOFT = /* glsl */ `
#ifdef DEPTHS
uniform highp sampler2D uDepth;
uniform vec4 uDepthK;
float metre(float d) { float z = d * 2.0 - 1.0; return 2.0 * uDepthK.x * uDepthK.y / (uDepthK.y + uDepthK.x - z * (uDepthK.y - uDepthK.x)); }
float behind() { return metre(texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) - metre(gl_FragCoord.z); }
#else
float behind() { return 99.0; }
#endif
`;

/** iFrom, iTo: both ends and how wide it is there. iOwn: a number of its own, which land, 1 when leaves break it. */
export const SHAFT = {
  vertex: /* glsl */ `
attribute vec4 iFrom, iTo;
attribute vec3 iOwn;
uniform vec3 uEye, uHero, uHues[2];
uniform float uIso;
${DIM}
varying vec2 vAt;
varying vec3 vC, vPos;
flat varying vec3 vOwn;
varying float vA;
${GROUND}
void main() {
  vec3 A = iTo.xyz - iFrom.xyz, way = normalize(A);
  vOwn = vec3(iOwn.x, iOwn.z, 0.0);
  vAt = position.xy;
  vC = uHues[int(iOwn.y + 0.5)];
  float w = mix(iFrom.w, iTo.w, position.y);
  vPos = iFrom.xyz + A * position.y;
  vec3 to = uEye - vPos, side = cross(way, to);
  float l = length(to), s = length(side);
  side /= max(s, 1e-3);
  // Whoever looks along it sees none of it, and it is no wall before the eye. From above only its patch on the ground is left.
  vA = smoothstep(0.10, 0.5, s / l) * smoothstep(1.2, 5.0, l) * mix(1.0, 0.10, uIso) * smoothstep(0.92, 0.55, abs(to.y) / l);
  vPos += side * position.x * w * 1.35;
  dimBehind(vPos);
  vA *= vDim;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec2 vAt;
varying vec3 vC, vPos;
flat varying vec3 vOwn;
varying float vA;
uniform float uTime, uGlowing;
${NOISE}
${SOFT}
#ifdef DIRECT
${tone}
#endif
void main() {
  float a, t = uTime;
  float x = vAt.x, y = vAt.y;
  a = exp(-x * x * 3.4) - 0.033;
  // Leaves and splinters at its upper end cut it into rays.
  float rays = noise(vec3(x * 5.0 + vOwn.x * 40.0, y * 0.5, t * 0.07)) * 0.6 + noise(vec3(x * 13.0 + vOwn.x * 17.0, y * 0.4, t * 0.11)) * 0.4;
  a *= mix(0.75 + 0.5 * rays, smoothstep(0.30, 0.72, rays) * 1.5, vOwn.y);
  // Dust that drifts through it.
  float dust = noise(vec3(vPos.xz * 0.7 - t * 0.09, vPos.y * 0.5 - t * 0.05));
  a *= 0.55 + 0.9 * dust;
  #if DETAIL > 1
  vec3 q = vec3(vPos.xz, vPos.y) * 5.5 + vec3(t * 0.21, -t * 0.12, t * 0.10);
  float h = hash(floor(q)), r = length(fract(q) - 0.5 - (vec3(h, fract(h * 37.0), fract(h * 91.0)) - 0.5) * 0.6);
  a += step(0.9, h) * smoothstep(0.17, 0.02, r) * (0.5 + 0.5 * sin(t * (1.0 + h * 2.0) + h * 60.0)) * 1.6 * exp(-x * x * 4.0);
  #endif
  a *= smoothstep(0.0, 0.22, y) * mix(1.0, 0.42, y) * smoothstep(1.0, 0.9, y) * vA * 0.115 * uGlowing * smoothstep(0.0, 0.7, behind());
  if (a < 0.002) discard;
  vec3 c = vC * a;
  #ifdef DIRECT
  // What it adds to something half dark, not what it would be on black.
  c = max(tone(c + 0.16) - tone(vec3(0.16)), 0.0);
  #endif
  gl_FragColor = vec4(c, 0.0);
}`,
};

/** The sky over a hole in a vault, for whoever looks up through it. Halls have no other. */
export const HEAVEN = {
  vertex: /* glsl */ `
attribute vec2 aLit;
uniform vec3 uHues[2];
varying vec3 vC, vPos;
void main() {
  vPos = position;
  vC = uHues[int(aLit.y + 0.5)];
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec3 vC, vPos;
uniform float uTime;
${NOISE}
#ifdef DIRECT
${tone}
#endif
void main() {
  vec2 q = vPos.xz * 0.42 + uTime * vec2(0.021, 0.008);
  float cloud = noise(vec3(q, 3.0)) * 0.6 + noise(vec3(q * 2.7, 9.0)) * 0.28 + noise(vec3(q * 6.1, 5.0)) * 0.12;
  vec3 c = vC * mix(0.55, 1.5, smoothstep(0.28, 0.72, cloud));
  #ifdef DIRECT
  c = tone(c);
  #endif
  gl_FragColor = vec4(c, 1.0);
}`,
};

/**
 * Where that light falls: it is light on stone, not paint, so it only multiplies what the ground is already. A lattice that lies on the relief.
 * aLit: how much light comes to each corner, and which land it is.
 */
export const LITTEN = {
  vertex: /* glsl */ `
attribute vec2 aLit;
uniform vec3 uHues[2], uEye, uHero;
${DIM}
varying vec3 vC, vPos;
varying float vA;
${GROUND}
void main() {
  float g = relief(position.xz).r;
  vPos = vec3(position.x, g + 0.03, position.z);
  vA = aLit.x;
  // Nothing of it hangs over a hole.
  if (abs(g - position.y) > 0.9) vA = -1.0;
  dim(vPos);
  vC = uHues[int(aLit.y + 0.5)] * vDim;
  vec4 p = viewMatrix * vec4(vPos, 1.0);
  p.xyz *= 0.997;
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
varying vec3 vC, vPos;
varying float vA;
${NOISE}
void main() {
  if (vA <= 0.0) discard;
  float a = smoothstep(0.0, 1.0, vA + (noise(vPos * 3.1) - 0.5) * 0.22 * step(vA, 0.98));
  #ifdef DIRECT
  gl_FragColor = vec4(min(vC * a * 0.9, vec3(1.0)), 0.0);
  #else
  gl_FragColor = vec4(vC * a * 3.4, 0.0);
  #endif
}`,
};

/** What rises. iAt: from where, and how wide it gets. iOwn: how high it goes, a number of its own, what it is, which land. */
export const RISING = { smoke: 0, ember: 1, spray: 2, fog: 3 } as const;
export const VAPOUR = {
  vertex: /* glsl */ `
attribute vec4 iAt, iOwn;
uniform vec3 uEye, uRight, uUp, uHero;
uniform float uTime, uIso;
uniform vec3 uFogs[2], uFires[2];
varying vec2 vAt;
varying vec3 vC;
varying vec3 vMore;
flat varying float vWhat;
${NEAR}
${WIND}
${DIM}
void main() {
  float own = iOwn.y, what = iOwn.z, high = iOwn.x;
  int zone = int(iOwn.w + 0.5);
  vWhat = what;
  vec3 at = iAt.xyz;
  float life = what < 0.5 ? 8.0 + 4.0 * own : what < 1.5 ? 2.8 + 3.0 * own : what < 2.5 ? 0.9 + 0.5 * own : 26.0;
  float t = fract(uTime / life + own * 7.31), a, r;
  vec2 q = position.xy;
  float turn = own * 6.283 + (own - 0.5) * uTime * 0.12;
  vec3 X = uRight, Y = uUp;
  vec3 lamps = texture2D(uLight, at.xz * uField.xy).rgb;
  if (what < 0.5) {
    at.y += high * (0.25 * t + 0.75 * t * t * (1.5 - 0.5 * t));
    at.xz += vec2(sin(uTime * 0.31 + own * 40.0), cos(uTime * 0.27 + own * 23.0)) * 0.7 * t + wind(at, 1.3, own).xz * t * 2.2;
    r = iAt.w * (0.55 + 1.5 * t);
    a = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.45, t) * 0.34 * mix(1.0, 0.5, uIso);
    // The fire below lights it as long as it is near.
    vC = mix(uFires[zone] * 0.55, vec3(0.014, 0.012, 0.012) + lamps * 0.012, smoothstep(0.0, 0.42, t));
  } else if (what < 1.5) {
    at.y += high * t;
    at.xz += vec2(sin(t * 9.0 + own * 50.0), cos(t * 7.0 + own * 31.0)) * 0.35 * t + wind(at, 1.6, own).xz * t * 1.8;
    // As small as sparks are, yet never thinner than a dot of the screen.
    r = max((0.006 + 0.011 * fract(own * 17.0)) * (1.0 - 0.6 * t), length(at - uEye) * 0.0013);
    a = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.6, t) * (0.65 + 0.35 * sin(uTime * (7.0 + own * 9.0) + own * 60.0));
    vC = mix(vec3(4.2, 1.9, 0.42), vec3(2.2, 0.30, 0.03), t) * uFires[zone].r;
    turn = 0.0;
    // It draws a short line after itself.
    vec3 go = normalize(vec3(sin(own * 50.0) * 0.3, 1.0, cos(own * 31.0) * 0.3));
    vec3 side = normalize(cross(go, uEye - at));
    X = side; Y = go * (1.8 - uIso * 0.6);
  } else if (what < 2.5) {
    at += vec3(sin(own * 90.0), 0.0, cos(own * 71.0)) * iAt.w * (0.3 + 1.1 * t);
    at.y += high * (1.9 * t - 1.7 * t * t);
    r = iAt.w * (0.45 + 0.9 * t);
    a = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.35, t) * 0.30;
    vC = uFogs[zone] * 0.9 + lamps * 0.02 + 0.02;
  } else {
    // A bank of fog crawls to and fro over the ground, much wider than it is high.
    at.xz += vec2(sin(uTime * 0.05 + own * 40.0), cos(uTime * 0.041 + own * 57.0)) * 2.2;
    r = iAt.w;
    a = (0.17 + 0.07 * sin(uTime * 0.13 + own * 30.0)) * mix(1.0, 0.55, uIso);
    turn = 0.0;
    vec3 ahead = normalize(vec3(uUp.x, 0.0, uUp.z) + vec3(1e-4));
    Y = mix(vec3(0.0, 0.30, 0.0), ahead, smoothstep(0.35, 0.9, uUp.y < 0.75 ? 1.0 : 0.0));
    vC = uFogs[zone] + lamps * 0.010;
  }
  float c = cos(turn), s = sin(turn);
  vec2 k = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 p = at + (X * k.x + Y * k.y) * r;
  vAt = q;
  float l = length(p - uEye);
  // Nothing of it stands right before the eye, or over the hero seen from above.
  a *= smoothstep(what < 1.5 && what > 0.5 ? 0.3 : 1.0, what < 1.5 && what > 0.5 ? 1.2 : 4.5, l);
  if (what < 0.5 || what > 2.5) a *= mix(1.0, 0.25 + 0.75 * smoothstep(1.0, 4.5, length(at.xz - uHero.xz)), uIso);
  if (what > 1.5 || what < 0.5) a *= free_(p, what > 2.5 ? 0.45 : 0.6) * 0.75 + (what < 0.5 ? 0.25 : 0.0);
  dim(at);
  a *= vDim;
  vMore = vec3(a, own, t);
  gl_Position = a < 0.004 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec2 vAt;
varying vec3 vC;
varying vec3 vMore;
flat varying float vWhat;
uniform float uTime;
${NOISE}
${SOFT}
#ifdef DIRECT
${tone}
#endif
void main() {
  float r = dot(vAt, vAt), a = vMore.x;
  if (r > 1.0) discard;
  vec3 c = vC;
  if (vWhat > 0.5 && vWhat < 1.5) {
    float core = exp(-r * 5.0);
    c *= core * a;
    #ifdef DIRECT
    c = tone(c);
    #endif
    gl_FragColor = vec4(c, 0.0);
    return;
  }
  float soft = (1.0 - r) * (1.0 - r);
  vec3 q = vec3(vAt * (vWhat > 2.5 ? vec2(1.7, 1.1) : vec2(1.35)) + vMore.y * 40.0, vMore.z * 2.2 + vMore.y * 9.0);
  if (vWhat > 2.5) q.x += uTime * 0.03;
  float n = noise(q);
  #if DETAIL > 0
  n = n * 0.6 + noise(q * 2.3 + n * 0.7) * 0.4;
  #endif
  a *= soft * smoothstep(0.18, 0.72, n + soft * 0.22) * smoothstep(0.0, vWhat > 2.5 ? 1.1 : 0.7, behind());
  // Its lower side has the light of the fire, its folds are darker.
  c *= 0.6 + 0.8 * n;
  if (a < 0.004) discard;
  #ifdef DIRECT
  c = tone(c);
  #endif
  gl_FragColor = vec4(c * a, a);
}`,
};

/** Hot air: the same places, but what they give is by how much the picture behind them moves. */
export const HEAT = {
  vertex: /* glsl */ `
attribute vec4 iAt, iOwn;
uniform vec3 uRight, uUp, uEye, uHero;
uniform float uTime, uIso;
${DIM}
varying vec2 vAt;
varying float vA, vOwn;
void main() {
  vec3 p = iAt.xyz + vec3(0.0, 1.5 + uIso * 0.6, 0.0) + (uRight * position.x * 2.3 + mix(vec3(0.0, 1.9, 0.0), uUp * 2.0, uIso) * position.y);
  vAt = position.xy;
  vOwn = iOwn.y;
  float l = length(p - uEye);
  dim(iAt.xyz);
  vA = smoothstep(1.0, 4.0, l) * smoothstep(34.0, 12.0, l) * 9.0 / max(l, 4.0) * vDim;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
  fragment: /* glsl */ `
varying vec2 vAt;
varying float vA, vOwn;
uniform float uTime;
${NOISE}
void main() {
  float r = dot(vAt, vAt);
  if (r > 1.0) discard;
  float soft = (1.0 - r) * (1.0 - r) * vA;
  vec3 q = vec3(vAt.x * 5.0 + vOwn * 9.0, vAt.y * 3.4 - uTime * 1.5, uTime * 0.4);
  vec2 d = vec2(noise(q), noise(q + 17.0)) - 0.5;
  gl_FragColor = vec4(d * soft * 0.0075, 0.0, 0.0);
}`,
};
