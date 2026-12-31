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

/** iFrom, iTo: both ends and how wide it is there. iOwn: a number of its own, 1 when leaves break it, 1 when it comes through glass. iHue: its light. RAYS: how fine it is, see Grade.rays. */
export const SHAFT = {
  vertex: /* glsl */ `
attribute vec4 iFrom, iTo;
attribute vec3 iOwn, iHue;
uniform vec3 uEye, uHero, uBeams;
uniform float uIso;
${DIM}
varying vec2 vAt;
varying vec3 vC, vPos;
flat varying vec3 vOwn;
varying float vA, vWide;
${GROUND}
void main() {
  vec3 A = iTo.xyz - iFrom.xyz, way = normalize(A);
  vOwn = iOwn;
  vAt = position.xy;
  vC = iHue * uBeams;
  float w = mix(iFrom.w, iTo.w, position.y);
  vPos = iFrom.xyz + A * position.y;
  vec3 to = uEye - vPos, side = cross(way, to);
  float l = length(to), s = length(side);
  side /= max(s, 1e-3);
  // Whoever looks along it sees none of it, and it is no wall before the eye. From above only its patch on the ground is left.
  vA = smoothstep(0.10, 0.5, s / l) * smoothstep(1.2, 5.0, l) * mix(1.0, 0.10, uIso) * smoothstep(0.92, 0.55, abs(to.y) / l);
  vPos += side * position.x * w * 1.35;
  vWide = w * 1.35;
  dimBehind(vPos);
  vA *= vDim;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec2 vAt;
varying vec3 vC, vPos;
flat varying vec3 vOwn;
varying float vA, vWide;
uniform vec3 uEye;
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
  #if RAYS > 1
  // Looked for in three places on the way through it: so it has depth, and turns as one walks by.
  vec3 look = normalize(vPos - uEye) * vWide * 0.6 * sqrt(max(1.0 - x * x, 0.0));
  float dust = 0.0;
  for (int i = -1; i < 2; i++) {
    vec3 m = vPos + look * float(i);
    dust += noise(vec3(m.xz * 0.7 - t * 0.09, m.y * 0.5 - t * 0.05)) * 0.62 + noise(vec3(m.xz * 2.1 + t * 0.12, m.y * 1.3 - t * 0.07)) * 0.38;
  }
  dust /= 3.0;
  a *= 0.4 + 1.2 * smoothstep(0.22, 0.78, dust);
  #else
  float dust = noise(vec3(vPos.xz * 0.7 - t * 0.09, vPos.y * 0.5 - t * 0.05));
  a *= 0.55 + 0.9 * dust;
  #endif
  // Lead and stone divide what comes through a window.
  a *= mix(1.0, 0.45 + 0.55 * smoothstep(0.10, 0.32, abs(fract(x * 1.5 + 0.5) - 0.5)), vOwn.z);
  #if RAYS > 1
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

/**
 * The sky at the upper end of a shaft, for whoever looks up through it: halls have no other. It is painted by the direction in which one looks
 * and not by where the disc is, so it stays where it is while the rim of the shaft goes by. aZone: which land.
 */
export const HEAVEN = {
  vertex: /* glsl */ `
attribute float aZone;
varying vec3 vPos;
flat varying int vZone;
void main() {
  vPos = position;
  vZone = int(aZone + 0.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec3 vPos;
flat varying int vZone;
uniform float uTime, uFlash;
/** Straight above, round about, and the clouds (w: how much they cover). z of uCast: how far a storm has driven them. */
uniform vec3 uHigh[2], uLow[2], uEye, uCast;
uniform vec4 uCloudy[2];
uniform float uStarry[2];
${NOISE}
#ifdef DIRECT
${tone}
#endif
void main() {
  vec3 d = normalize(vPos - uEye);
  float up = max(d.y, 0.02);
  vec2 q = d.xz / (up + 0.12);
  vec3 c = mix(uLow[vZone], uHigh[vZone], smoothstep(0.3, 1.0, up));
  #if DETAIL > 0
  if (uStarry[vZone] > 0.0) {
    // One star in some of the squares of a net.
    vec2 s = q * 24.0, i = floor(s);
    float h = hash(vec3(i, 7.0)), beat = 0.75 + 0.25 * sin(uTime * (0.7 + h * 1.6) + h * 90.0);
    vec2 o = fract(s) - 0.5 - (vec2(fract(h * 57.3), fract(h * 91.7)) - 0.5) * 0.7;
    c += vec3(0.75, 0.85, 1.0) * step(0.72, h) * exp(-dot(o, o) * mix(520.0, 170.0, fract(h * 13.7))) * beat * uStarry[vZone] * (0.4 + 2.2 * fract(h * 31.3));
  }
  #endif
  vec2 go = uTime * vec2(0.011, 0.005) + vec2(0.9, 0.42) * uCast.z;
  float a = noise(vec3(q * 1.5 + go, 3.0)) * 0.58 + noise(vec3(q * 3.7 + go * 1.7, 9.0)) * 0.28 + noise(vec3(q * 8.3 + go * 2.3, 5.0)) * 0.14, k = uCloudy[vZone].w;
  // Lower clouds go faster than those above them.
  float b = noise(vec3(q * 0.8 + go * 2.6 + 11.0, 1.0)) * 0.65 + noise(vec3(q * 2.6 + go * 3.4, 4.0)) * 0.35;
  float over = smoothstep(0.74 - 0.42 * k, 0.98 - 0.3 * k, a + 0.12), under = smoothstep(0.9 - 0.45 * k, 1.06 - 0.36 * k, b + 0.16);
  c = mix(c, uCloudy[vZone].rgb * mix(0.55, 1.25, smoothstep(0.3, 0.75, a)), over * 0.85);
  c = mix(c, uCloudy[vZone].rgb * mix(0.35, 0.8, smoothstep(0.35, 0.8, b)), under * 0.7);
  c += vec3(0.42, 0.5, 0.62) * uFlash * (0.4 + over);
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
uniform vec3 uHues[2], uEye, uHero, uBeams;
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
  vC = uHues[int(aLit.y + 0.5)] * vDim * uBeams;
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

/**
 * What a window throws onto the floor before it: its own shape, drawn out, with the colours of its panes. iAt: the middle of it, and a number of
 * its own. iWay: which way it is thrown, half its width and half its length.
 */
export const POOL = {
  vertex: /* glsl */ `
attribute vec4 iAt, iWay;
attribute vec3 iHue;
uniform vec3 uEye, uHero, uBeams;
${DIM}
varying vec2 vAt;
varying vec3 vC;
varying float vA, vOwn;
${GROUND}
void main() {
  vAt = position.xy * 1.2;
  vec2 xz = iAt.xz + vec2(-iWay.y, iWay.x) * vAt.x * iWay.z + iWay.xy * vAt.y * iWay.w;
  vec4 r = relief(xz);
  vec3 p = vec3(xz.x, r.r + 0.03, xz.y);
  // Nothing of it hangs over an edge or lies in a wall.
  vA = abs(r.r - iAt.y) > 0.9 || r.g < 0.0 ? -1.0 : 1.0;
  vOwn = iAt.w;
  dim(p);
  vC = iHue * vDim * uBeams;
  vec4 q = viewMatrix * vec4(p, 1.0);
  q.xyz *= 0.997;
  gl_Position = projectionMatrix * q;
}`,
  fragment: /* glsl */ `
varying vec2 vAt;
varying vec3 vC;
varying float vA, vOwn;
uniform float uTime;
${NOISE}
void main() {
  if (vA <= 0.0) discard;
  float x = vAt.x, y = vAt.y;
  // A pointed window: straight sides, and above them two arcs. What comes from higher up has gone farther and is softer.
  float soft = mix(0.10, 0.26, y * 0.5 + 0.5), side = y < 0.25 ? 1.0 : sqrt(max(1.0 - pow((y - 0.25) / 0.75, 1.7), 0.0));
  float a = smoothstep(side + soft * 0.3, side - soft, abs(x)) * smoothstep(-1.05, -1.05 + soft * 1.6, y) * step(y, 1.0);
  a *= 0.35 + 0.65 * smoothstep(0.03, 0.03 + soft * 0.6, abs(fract(x + 0.5) - 0.5));
  if (a < 0.01) discard;
  vec2 pane = floor(vec2(x * 3.0 + y * 1.5, y * 4.0 - x * 1.5) + vOwn * 9.0);
  float h = hash(vec3(pane, vOwn * 31.0));
  vec3 c = vC * mix(vec3(1.0), h < 0.4 ? vec3(1.35, 0.7, 0.55) : h < 0.7 ? vec3(0.6, 0.85, 1.4) : vec3(1.1, 1.05, 0.7), 0.55);
  a *= 0.7 + 0.5 * noise(vec3(vAt * 2.0, uTime * 0.13 + vOwn * 7.0));
  #ifdef DIRECT
  gl_FragColor = vec4(min(c * a * 0.8, vec3(1.0)), 0.0);
  #else
  gl_FragColor = vec4(c * a * 2.6, 0.0);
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
