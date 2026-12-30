/** Everything is drawn by a handful of shaders. Places are metres on the ground, and the camera is only where it looks and how much it sees. */

const COMMON = /* glsl */ `
#define S 0.76604444
#define C 0.64278761
uniform vec4 uView;
uniform float uTime;
/** Metres to the right and up in the picture, measured from the middle of it. */
vec4 onScreen(vec2 m, float z) {
  return vec4(m * uView.zw, clamp((uView.y - z) / 70.0, -0.98, 0.98), 1.0);
}
vec2 flat2(vec3 p) { return vec2(p.x - uView.x, p.y * C - (p.z - uView.y) * S); }
`;

const LIGHT = /* glsl */ `
uniform vec4 uLamp[LAMPS];
uniform vec3 uHue[LAMPS];
float shine(float far, float r) {
  float k = far / max(r, 0.001);
  float t = clamp((1.15 - k) / 0.45, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t) * (0.2 + 1.15 / (1.0 + k * k * 6.25));
}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec3 tone(vec3 c) {
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy) - 0.5) / 255.0;
}
/** Much light together gets brighter, but not yellow. */
vec3 soft(vec3 c) { float m = max(c.r, max(c.g, c.b)); return c / (1.0 + 0.55 * max(0.0, m - 0.75)); }
const vec3 MOON = vec3(0.30, 0.46, 0.72);
const vec3 HIGH = vec3(-0.44, 0.76, -0.48);
`;

export const FLOOR = {
  vertex: /* glsl */ `
${COMMON}
varying vec2 vGround;
void main() {
  vGround = vec2(uView.x + position.x / uView.z, uView.y - position.y / uView.w / S);
  gl_Position = vec4(position.xy, 0.999, 1.0);
}`,
  fragment: /* glsl */ `
${COMMON}
${LIGHT}
varying vec2 vGround;
uniform sampler2D uStone, uShape, uSigns;
/** How far the hall reaches, how strongly the seal burns, how dark it is all around. */
uniform vec3 uHall;
float band(vec2 p, float r, float w, float turn) {
  float v = (length(p) - r) / w + 0.5;
  if (v < 0.0 || v > 1.0) return 0.0;
  float n = floor(6.2831853 * r / (w * 0.92));
  float u = (atan(p.y, p.x) / 6.2831853 + turn) * n;
  return textureLod(uSigns, vec2(fract(u / 7.0), v * 0.5), 0.0).r;
}
float line(float d, float r, float w) { return smoothstep(w, w * 0.45, abs(d - r)); }
void main() {
  vec2 p = vGround;
  float d = length(p);
  vec2 q = vec2(p.x + p.y, p.y - p.x) * 0.08838835;
  vec3 stone = texture2D(uStone, q).rgb;
  vec3 s = texture2D(uShape, q).xyz;
  vec2 t = (s.xy * 2.0 - 1.0) * 1.35;
  vec3 n = normalize(vec3((t.x + t.y) * 0.7071, 1.0, (t.x - t.y) * 0.7071));
  float large = noise(p * 0.13 + 7.0), wet = clamp(s.z * 1.1 + noise(p * 0.31 + 3.0) * 0.9 - 0.72, 0.0, 1.0);
  stone = mix(vec3(dot(stone, vec3(0.3, 0.59, 0.11))), stone, 0.5) * vec3(0.84, 0.97, 1.2) * (0.5 + 0.7 * large);
  // The old seal around the fire: brass, let into the stone.
  float seal = d < 7.0 ? max(band(p, 5.62, 0.62, 0.0), max(line(d, 5.16, 0.035), max(line(d, 6.08, 0.035), line(d, 2.3, 0.028)))) : 0.0;
  seal *= 0.35 + 0.65 * smoothstep(0.28, 0.6, noise(p * 2.3));
  stone = mix(stone, vec3(0.42, 0.25, 0.085), seal * 0.85);
  wet = max(wet, seal * 0.7);
  vec3 sum = MOON * 0.075 * max(dot(n, HIGH), 0.0) + vec3(0.022, 0.029, 0.041);
  vec3 gleam = MOON * 0.10 * wet * pow(max(dot(n, normalize(HIGH + vec3(0.0, S, C))), 0.0), 24.0);
  float lit = 0.0;
  for (int i = 0; i < LAMPS; i++) {
    vec3 l = uLamp[i].xyz - vec3(p.x, 0.0, p.y);
    float k = shine(length(l.xz), uLamp[i].w);
    if (k <= 0.0) continue;
    l = normalize(l + vec3(0.0, 0.5, 0.0));
    float h = max(dot(n, normalize(l + vec3(0.0, S, C))), 0.0);
    sum += uHue[i] * k * (0.25 + 0.85 * max(dot(n, l), 0.0));
    gleam += uHue[i] * k * wet * (pow(h, 42.0) * 0.55 + pow(h, 9.0) * 0.05);
    lit += k * uHue[i].r;
  }
  vec3 c = stone * soft(sum) + soft(gleam) + vec3(1.0, 0.36, 0.06) * seal * uHall.y;
#ifdef MIST
  float veil = noise(p * 0.34 + vec2(uTime * 0.05, -uTime * 0.03)) * 0.6 + noise(p * 0.9 - vec2(uTime * 0.07, uTime * 0.02)) * 0.4;
  c += vec3(0.010, 0.017, 0.027) * veil * veil * 1.6 / (1.0 + lit * 5.0);
#endif
  // The hall ends in broken slabs, and there is nothing behind them.
  float rim = uHall.x + (noise(p * 0.7) - 0.5) * 1.6 + (hash(floor(q * 7.0)) - 0.5) * 1.2;
  float here = smoothstep(rim + 0.03, rim - 0.12, d);
  c *= here * (1.0 - 0.5 * smoothstep(uHall.x - 5.0, uHall.x, d));
  c += (1.0 - here) * vec3(0.010, 0.019, 0.034) * (0.25 + noise(p * 0.21 + vec2(uTime * 0.04, 0.0)) * noise(p * 0.5 - uTime * 0.05) * 2.0) * smoothstep(rim + 9.0, rim, d);
  gl_FragColor = vec4(tone(c), 1.0);
}`,
};

/** Signs and stains on the ground. What a colour adds, and how much of the ground it hides. */
export const MARKS = {
  vertex: /* glsl */ `
${COMMON}
attribute vec4 iPlace, iForm, iHue;
varying vec2 vAt;
varying vec4 vForm, vHue;
varying float vR, vKind;
void main() {
  vR = iPlace.z;
  vKind = iPlace.w;
  vForm = iForm;
  vHue = iHue;
  float far = vKind < 0.5 ? 1.0 : 1.12;
  vAt = position.xy * vR * far;
  gl_Position = onScreen(flat2(vec3(iPlace.x + vAt.x, 0.0, iPlace.y + vAt.y)), 0.0);
}`,
  fragment: /* glsl */ `
${COMMON}
${LIGHT}
varying vec2 vAt;
varying vec4 vForm, vHue;
varying float vR, vKind;
uniform sampler2D uSigns;
float band(vec2 p, float r, float w, float turn) {
  float v = (length(p) - r) / w + 0.5;
  if (v < 0.0 || v > 1.0) return 0.0;
  float n = max(7.0, floor(6.2831853 * r / (w * 0.92)));
  float u = (atan(p.y, p.x) / 6.2831853 + turn) * n;
  return textureLod(uSigns, vec2(fract(u / 7.0), v * 0.5), 0.0).r;
}
float line(float d, float r, float w) { return smoothstep(w, w * 0.4, abs(d - r)); }
void main() {
  float d = length(vAt), r = vR, k = d / r;
  float face = vForm.x, wide = vForm.y, t = vForm.z, seed = vForm.w;
  vec3 add = vec3(0.0);
  float hide = 0.0;
  if (vKind < 0.5) {
    // A soft shadow right below somebody.
    hide = 0.62 * pow(clamp(1.0 - k, 0.0, 1.0), 1.4);
  } else if (vKind < 1.5) {
    // The way of the maul, hot at its end.
    float a = atan(vAt.y, vAt.x) - face;
    a = mod(a + 3.14159265, 6.2831853) - 3.14159265;
    float head = wide * 0.5 - wide * smoothstep(0.0, 0.62, t);
    float behind = (a - head) / max(wide, 0.01);
    float tail = behind < 0.0 ? smoothstep(-0.03, 0.0, behind) : pow(clamp(1.0 - behind * 1.35, 0.0, 1.0), 2.0);
    if (abs(a) > wide * 0.5 + 0.06) tail = 0.0;
    float body = smoothstep(0.34, 0.93, k) * smoothstep(1.0, 0.965, k);
    // Torn into threads, as fire is when it is dragged through the air.
    float thread = noise(vec2(k * 19.0 + noise(vec2(a * 3.0, k * 4.0)) * 2.5, a * 1.7 + 9.0));
    float heat = tail * body * (1.0 - t * t) * (0.25 + 1.05 * smoothstep(0.25, 0.8, thread) + 0.5 * smoothstep(0.86, 0.95, k));
    add = mix(vec3(0.7, 0.05, 0.0), vec3(1.0, 0.6, 0.2), min(1.0, heat)) * heat;
  } else if (vKind < 2.5) {
    // A blow on the ground: a wave, and cracks that glow.
    float at = 1.0 - pow(1.0 - min(1.0, t * 1.5), 3.0);
    vec2 way = vAt / max(d, 0.0001);
    // Sharp in front, torn behind.
    float back = at * 0.95 - k + (noise(way * 7.0 + seed * 9.0) - 0.5) * 0.07;
    float wave = back < 0.0 ? smoothstep(-0.025, 0.0, back) : pow(max(0.0, 1.0 - back / 0.42), 4.0) * (0.45 + 0.9 * noise(way * 24.0 + seed));
    wave *= 1.0 - t;
    float u = (atan(vAt.y, vAt.x) / 6.2831853 + seed) * 9.0, ray = mod(floor(u), 9.0);
    float bend = (noise(vec2(k * 5.0, ray * 7.0 + seed * 30.0)) - 0.5) * 0.7 + (noise(vec2(k * 17.0, ray * 5.0 + seed * 30.0)) - 0.5) * 0.28;
    float long_ = 0.42 + 0.5 * hash(vec2(ray + 1.0, floor(seed * 97.0)));
    float crack = smoothstep(0.02 + 0.11 * max(0.0, 1.0 - k / long_), 0.0, abs(fract(u) - 0.5 + bend) * 0.698 * d) * smoothstep(long_, long_ * 0.75, k) * step(k, at) * smoothstep(0.06, 0.16, k) * pow(1.0 - t, 1.3);
    add = vHue.rgb * (wave * 0.85 + crack * 1.5);
    hide = crack * 0.8;
  } else if (vKind < 3.5) {
    // Hot ground.
    float edge = k + (noise(vAt * 2.6 + seed * 40.0) - 0.5) * 0.6;
    float in_ = smoothstep(1.0, 0.45, edge) * vHue.a;
    vec2 q = vAt * 3.1 + seed * 40.0;
    q += vec2(noise(q * 0.9 + 4.0), noise(q * 0.9 + 17.0)) * 1.5;
    // Coals: dark crusts that breathe, with heat between them.
    float crust = noise(q) * 0.6 + noise(q * 2.7) * 0.4;
    float heat = pow(clamp(1.0 - abs(crust - 0.5) * 3.4, 0.0, 1.0), 3.0) * (0.55 + 0.45 * noise(vAt * 1.4 + vec2(0.0, uTime * 0.6)));
    add = mix(vec3(0.62, 0.07, 0.0), vec3(1.0, 0.55, 0.16), heat) * in_ * (0.12 + heat * 0.8);
    hide = in_ * 0.72;
  } else if (vKind < 4.5) {
    // Light with signs around it.
    float open = 1.0 - pow(1.0 - min(1.0, t * 3.0), 3.0);
    float fade = vHue.a * (1.0 - t * t);
    float w = 0.42;
    float ink = max(band(vAt, r - 0.42, w, uTime * 0.012), max(line(d, r - 0.12, 0.034), line(d, r - 0.74, 0.026)));
    float glow = smoothstep(1.0, 0.1, k) * 0.22 + smoothstep(0.22, 0.0, abs(k - open)) * 0.25;
    add = vHue.rgb * (ink * 0.95 + glow * step(k, 1.0)) * fade;
  } else if (vKind < 5.5) {
    // Two thin rings of a bell.
    add = vHue.rgb * (line(d, r, 0.07) + line(d, r * 0.86, 0.03) * 0.6 + smoothstep(0.35, 0.0, abs(k - 0.95)) * 0.12) * (1.0 - t);
  } else if (vKind < 6.5) {
    // Something burst.
    float at = sqrt(min(1.0, t * 1.4)) * 0.92;
    float torn = k + (noise(vAt / max(d, 0.0001) * 6.0 + seed * 9.0 + t * 2.0) - 0.5) * 0.22;
    add = vHue.rgb * (smoothstep(0.13, 0.0, abs(torn - at)) * 0.6 + pow(max(0.0, 1.0 - k / (at + 0.25)), 2.0) * 0.32) * pow(1.0 - t, 1.6);
  } else if (vKind < 7.5) {
    // A blow is coming down here: it fills from the middle, and is over when it is full.
    float fill = step(k, t);
    add = vHue.rgb * (line(d, r * 0.985, 0.055) * 0.95 + fill * (0.13 + 0.2 * smoothstep(0.75, 1.0, k / max(t, 0.02))) * step(k, 1.0));
    hide = step(k, 1.0) * 0.34;
  } else if (vKind < 8.5) {
    // A hole in the light.
    float edge = k + (noise(vAt * 1.7 + vec2(uTime * 0.5, seed)) - 0.5) * 0.24;
    float in_ = smoothstep(1.0, 0.82, edge) * vHue.a;
    add = vHue.rgb * smoothstep(0.16, 0.0, abs(edge - 0.9)) * 0.75 * vHue.a;
    hide = in_ * 0.94;
  } else if (vKind < 9.5) {
    // The ring of an aura turns slowly.
    float ink = max(band(vAt, r - 0.2, 0.34, uTime * 0.02), max(line(d, r + 0.03, 0.022), line(d, r - 0.43, 0.018)));
    add = vHue.rgb * (ink * 0.7 + smoothstep(0.4, 1.0, k) * step(k, 1.0) * 0.05) * vHue.a;
  } else if (vKind < 10.5) {
    // A thin ring that closes: wide says how far.
    float a = fract(atan(vAt.x, -vAt.y) / 6.2831853 + 1.0);
    float ring = line(d, r, 0.055);
    add = vHue.rgb * ring * (step(a, wide) * 0.95 + 0.14) * vHue.a;
  } else {
    // Light on the ground, without a shape.
    add = vHue.rgb * pow(max(0.0, 1.0 - k), 2.0) * vHue.a;
  }
  gl_FragColor = vec4(add, clamp(hide, 0.0, 1.0));
}`,
};

const FIGURE = /* glsl */ `
attribute vec4 iPlace, iBox, iPart, iTint, iState, iShade;
`;

export const FIGURES = {
  vertex: /* glsl */ `
${COMMON}
${FIGURE}
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vTint, vState;
varying float vFlip;
void main() {
  vec2 q = position.xy;
  vec2 m = vec2(iBox.x + q.x * iBox.z, iBox.y - q.y * iBox.w) * iPlace.w;
  vUv = mix(iPart.xy, iPart.zw, q);
  vFlip = iPart.z > iPart.x ? 1.0 : -1.0;
  vTint = iTint;
  vState = iState;
  vWorld = vec3(iPlace.x + m.x, iPlace.y + max(m.y, 0.0) / C, iPlace.z + max(-m.y, 0.0) / S);
  gl_Position = onScreen(flat2(iPlace.xyz) + m, iPlace.z);
}`,
  fragment: /* glsl */ `
${COMMON}
${LIGHT}
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vTint, vState;
varying float vFlip;
uniform sampler2D uMap, uShape;
uniform vec3 uGlow, uRim;
void main() {
  vec4 map = texture2D(uMap, vUv);
#ifdef GHOST
  // Only the outline of a hero, over whoever hides him.
  if (map.a < 0.5) discard;
  vec2 r = texture2D(uShape, vUv).xy * 2.0 - 1.0;
  gl_FragColor = vec4(1.0, 0.56, 0.2, 0.16 + 0.75 * smoothstep(0.45, 0.95, length(r)));
  return;
#endif
#ifdef FRINGE
  if (map.a >= 0.5 || map.a < 0.03) discard;
#else
  if (map.a < 0.5) discard;
#endif
  vec3 s = texture2D(uShape, vUv).xyz;
  // Whoever has fallen burns away from many places at once.
  float burn = 0.0;
  if (vState.x > 0.0) {
    float left = noise(vWorld.xy * 8.0) * 0.7 + noise(vWorld.xy * 21.0) * 0.3 - vState.x * 1.1;
    if (left < 0.0) discard;
    burn = smoothstep(0.075, 0.0, left);
  }
  vec2 t = s.xy * 2.0 - 1.0;
  t.x *= vFlip;
  float up = sqrt(max(0.0, 1.0 - dot(t, t)));
  vec3 n = vec3(t.x, t.y * C + up * S, -t.y * S + up * C);
  vec3 body = map.rgb * vTint.rgb;
  vec3 sum = MOON * (0.16 * max(dot(n, HIGH), 0.0) + 0.045) + vec3(0.024, 0.028, 0.036);
  float edge = pow(1.0 - up, 2.5);
  sum += MOON * edge * 0.30 * max(0.0, n.y + 0.35);
  float gleam = 0.0;
  for (int i = 0; i < LAMPS; i++) {
    vec3 l = uLamp[i].xyz - vWorld;
    float k = shine(length(l.xz), uLamp[i].w);
    if (k <= 0.0) continue;
    l = normalize(l);
    float a = dot(n, l);
    sum += uHue[i] * k * (max((a + 0.28) / 1.28, 0.0) + edge * max(a, 0.0) * 0.9);
  }
  vec3 c = body * soft(sum) * 1.3;
  c += uRim * vState.z * edge * 1.6;
  c += uGlow * s.z * s.z * vState.y * 2.3;
  c += (map.rgb * 0.8 + vec3(1.0, 0.62, 0.34) * edge * 0.9) * vTint.a;
  c = mix(c * (1.0 - 0.6 * vState.x), vec3(0.62, 0.15, 0.02), burn * 0.8);
  gl_FragColor = vec4(tone(c), min(1.0, map.a) * vState.w);
}`,
};

/** The same figures once more, lying on the ground away from the light. */
export const SHADES = {
  vertex: /* glsl */ `
${COMMON}
${FIGURE}
varying vec2 vUv;
varying float vDark;
void main() {
  vec2 q = position.xy;
  vec2 m = vec2(iBox.x + q.x * iBox.z, iBox.y - q.y * iBox.w) * iPlace.w;
  vUv = mix(iPart.xy, iPart.zw, q);
  vec2 way = iShade.xy;
  float far = length(way);
  vec2 side = far > 0.001 ? vec2(-way.y, way.x) / far : vec2(1.0, 0.0);
  if (side.x < 0.0) side = -side;
  vec2 at = iPlace.xz + side * m.x + way * (m.y / C);
  vDark = iShade.z * (1.0 - 0.75 * q.y * 0.0 - 0.6 * (1.0 - q.y)) * (1.0 - vState0(iState));
  gl_Position = onScreen(flat2(vec3(at.x, 0.0, at.y)), 0.0);
}`.replace('vState0(iState)', 'min(1.0, iState.x)'),
  fragment: /* glsl */ `
varying vec2 vUv;
varying float vDark;
uniform sampler2D uMap;
void main() {
  float a = texture2D(uMap, vUv, 1.0).a * vDark;
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`,
};

export const FLAMES = {
  vertex: /* glsl */ `
${COMMON}
attribute vec4 iPlace, iForm;
uniform vec4 uCell;
varying vec2 vAt;
varying vec4 vForm;
void main() {
  vAt = vec2(position.x, 1.0 - position.y);
  vForm = iForm;
  vec2 m = vec2((position.x - 0.5) * uCell.x, (0.85 - position.y) * uCell.y * iForm.y) * iPlace.w;
  m.x += (0.85 - position.y) * (0.85 - position.y) * iPlace.w * uCell.x * 0.22 * sin(uTime * 1.7 + iForm.x * 6.28);
  gl_Position = onScreen(flat2(iPlace.xyz) + m, iPlace.z + 0.12);
}`,
  fragment: /* glsl */ `
${COMMON}
varying vec2 vAt;
varying vec4 vForm;
uniform sampler2D uMap;
/** Width and height of a cell in metres, seconds of one round, lines. */
uniform vec4 uCell;
vec3 cell(float i, vec2 q) {
  float n = 8.0 * uCell.w;
  i = mod(i, n);
  return texture2D(uMap, (vec2(mod(i, 8.0), floor(i / 8.0)) + vec2(q.x, 1.0 - q.y)) / vec2(8.0, uCell.w)).rgb;
}
void main() {
  float n = 8.0 * uCell.w, i = (uTime / uCell.z + vForm.x) * n;
  // Narrower the higher it gets.
  float pinch = 1.0 + 1.5 * vAt.y * vAt.y;
  vec2 q = vec2((vAt.x - 0.5) * pinch + 0.5, vAt.y);
  if (q.x < 0.01 || q.x > 0.99) discard;
  vec3 c = mix(cell(floor(i), q), cell(floor(i) + 1.0, q), fract(i));
  float heat = max(c.r, max(c.g, c.b));
  c = heat * mix(vec3(1.0, 0.20, 0.015), vec3(1.0, 0.80, 0.42), smoothstep(0.35, 1.0, heat * (1.12 - 0.5 * vAt.y)));
  c = mix(c, heat * mix(vec3(0.02, 0.22, 0.75), vec3(0.62, 0.92, 1.0), heat), vForm.w);
  c *= vForm.z * smoothstep(0.0, 0.22, vAt.y + 0.05) * smoothstep(1.0, 0.85, vAt.y);
  gl_FragColor = vec4(c, 0.0);
}`,
};

/** Sparks, souls, shots, numbers. */
export const SPARKS = {
  vertex: /* glsl */ `
${COMMON}
attribute vec4 iPlace, iForm, iHue;
varying vec2 vAt;
varying vec4 vHue;
varying float vKind;
void main() {
  vKind = iForm.x;
  vHue = iHue;
  vAt = position.xy * 2.0 - 1.0;
  vec2 m = vAt * iPlace.w * vec2(iForm.z, 1.0);
  float a = iForm.y;
  m = mat2(cos(a), sin(a), -sin(a), cos(a)) * m;
  if (vKind > 4.5) vAt.x = position.x + iForm.w;
  gl_Position = onScreen(flat2(iPlace.xyz) + m, iPlace.z + 0.4);
}`,
  fragment: /* glsl */ `
varying vec2 vAt;
varying vec4 vHue;
varying float vKind;
uniform sampler2D uSigns;
void main() {
  float d = length(vAt), a = 0.0;
  vec3 c = vHue.rgb;
  float hide = 0.0;
  if (vKind < 0.5) {
    a = pow(max(0.0, 1.0 - d), 2.2);
  } else if (vKind < 1.5) {
    // A streak: bright at its head.
    float x = vAt.x * 0.5 + 0.5;
    a = pow(x, 1.6) * smoothstep(1.0, 0.0, abs(vAt.y) / (0.15 + 0.85 * x)) * smoothstep(1.0, 0.94, x);
  } else if (vKind < 2.5) {
    // A soul: a small cold flame with a hard heart.
    float k = abs(vAt.x) * 1.5 + abs(vAt.y);
    a = pow(max(0.0, 1.0 - d), 2.6) * 0.6 + smoothstep(0.36, 0.26, k);
    c = mix(c, vec3(1.0), smoothstep(0.3, 0.1, k) * 0.7);
  } else if (vKind < 3.5) {
    // A heart.
    vec2 p = vec2(abs(vAt.x), vAt.y + 0.72) * 0.78;
    vec2 o = p - 0.5 * max(p.x + p.y, 0.0);
    float h = p.x + p.y > 1.0 ? length(p - vec2(0.25, 0.75)) - 0.3535534 : sqrt(min(dot(p - vec2(0.0, 1.0), p - vec2(0.0, 1.0)), dot(o, o))) * sign(p.x - p.y);
    float in_ = smoothstep(0.03, -0.03, h);
    a = in_ + pow(max(0.0, 1.0 - d), 2.0) * 0.4;
    c = mix(c, vec3(1.0, 0.75, 0.6), in_ * smoothstep(0.2, -0.6, vAt.x - vAt.y) * 0.45);
  } else if (vKind < 4.5) {
    // Darkness that flies: black, with a cold rim.
    hide = smoothstep(0.62, 0.5, d);
    a = smoothstep(0.24, 0.0, abs(d - 0.56)) + pow(max(0.0, 1.0 - d), 2.0) * 0.3 * (1.0 - hide);
  } else {
    a = textureLod(uSigns, vec2(vAt.x / 10.0 * 0.9523810, 1.0 - (vAt.y * 0.5 + 0.5) * 0.5), 0.0).r;
    hide = a * 0.5;
  }
  a *= vHue.a;
  gl_FragColor = vec4(c * a, hide * vHue.a);
}`,
};

/** The corners are darker, and the picture gets redder when the own hero is close to the end. */
export const FRAME = {
  vertex: /* glsl */ `
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragment: /* glsl */ `
varying vec2 vAt;
uniform vec4 uFrame;
void main() {
  float d = dot(vAt * vec2(0.80, 0.86), vAt * vec2(0.80, 0.86));
  float a = smoothstep(0.35, 1.5, d);
  gl_FragColor = vec4(uFrame.rgb * a * uFrame.a, a * 0.72);
}`,
};
