import { DIM } from './glsl-sight';
import { SEEN } from './glsl-seen';

/** Everything that is light, sign or smoke. Three shapes: flat on the ground, facing the eye, and stretched between two points. */

export const MARK = {
  blob: 0, arc: 1, ring: 2, lane: 3, aim: 4, landing: 5, fire: 6, light: 7, cold: 8, wave: 9, vent: 10, slash: 11, scorch: 12, own: 13, rift: 14, spark: 15,
  oil: 16, pool: 17, spore: 18, well: 19, stasis: 20, aura: 21, affix: 22, curse: 23, sigil: 24, slick: 25, broken: 26, cascade: 27, charge: 28,
  revive: 29, haven: 30, reach: 31, beacon: 32, web: 33, strike: 34,
} as const;
export const SPRITE = { glow: 0, blaze: 1, lick: 2, smoke: 3, star: 4, orb: 5, digit: 6, wisp: 7, flask: 8, rift: 9, ember: 10, sign: 11, gauge: 12, puff: 13, hole: 14, glyph: 15, skull: 16, tongue: 17, fume: 18, soul: 19 } as const;
export const BEAM = { line: 0, bolt: 1, arrow: 2, dash: 3, tether: 4, trail: 5, slug: 6, shine: 7 } as const;
/** Splinter, tablet, spike of ice, block of iron, root or thorn, shaft. */
export const CHIP = { chip: 1, slab: 2, ice: 3, iron: 4, thorn: 5, pole: 6 } as const;

/** Eight signs that belong to no script. Only the right half of each is drawn, the left one is its mirror. */
export const RUNES = /* glsl */ `
float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
/** Round things only, for straight strokes soon look like letters that somebody has really used: a drop, a seed, two bowls, three beads, two waves, a sprout, a wreath, two rings. */
float strokes(vec2 q, int k) {
  float d;
  if (k == 0) d = abs(length(vec2(q.x * (1.0 + 0.9 * max(q.y + 0.2, 0.0)), (q.y + 0.15) * 0.85)) - 0.62);
  else if (k == 1) d = min(abs(length(q + vec2(0.55, 0.0)) - 1.1), length(q) - 0.06);
  else if (k == 2) {
    vec2 p = q - vec2(0.0, 0.35);
    d = p.y < 0.0 ? min(abs(length(p) - 0.92), abs(length(p) - 0.42)) : min(length(p - vec2(0.92, 0.0)), length(p - vec2(0.42, 0.0)));
  } else if (k == 3) d = length(vec2(q.x, q.y - 0.72 * clamp(floor(q.y / 0.72 + 0.5), -1.0, 1.0))) - 0.07;
  else if (k == 4) d = max((abs(abs(q.y - 0.2 * cos(q.x * 4.5)) - 0.4)) * 0.8, q.x - 0.72);
  else if (k == 5) {
    vec2 p = q - vec2(0.46, 0.22);
    d = min(abs(length(vec2(dot(p, vec2(0.643, -0.766)) * 2.6, dot(p, vec2(0.766, 0.643)))) - 0.60) * 0.5, length(vec2(q.x, max(abs(q.y + 0.62) - 0.36, 0.0))) - 0.02);
  } else if (k == 6) {
    float t = mod(atan(q.x, q.y) + 0.5236, 1.0472) - 0.5236;
    d = length(length(q) * vec2(sin(t), cos(t)) - vec2(0.0, 0.72)) - 0.05;
  } else d = min(abs(length(q) - 0.82), abs(length(q) - 0.36));
  float w = fwidth(q.y) * 1.2;
  return smoothstep(0.16 + w, 0.10, d) * smoothstep(1.4, 0.7, w);
}
`;
/** Two moving nets of light, as at the bottom of a pool: how far it is to the nearest seam. */
export const WEB = /* glsl */ `
float web(vec2 p, float t) {
  vec2 i = floor(p), f = p - i;
  float a = 9.0, b = 9.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 g = vec2(x, y);
    float h = hash(vec3(i + g, 1.7));
    vec2 d = g + 0.5 + 0.4 * sin(t + 6.2831 * vec2(h, fract(h * 57.3))) - f;
    float e = dot(d, d);
    if (e < a) { b = a; a = e; } else b = min(b, e);
  }
  return sqrt(b) - sqrt(a);
}
`;

export const PRE = (noise: string, tone: string): string => /* glsl */ `
uniform float uTime, uIso;
uniform vec3 uEye, uHero;
/** How much of it is left where the hero sees nothing, see DIM in glsl-sight.ts. */
varying float vDim;
${noise}
#ifdef DIRECT
${tone}
#endif
/** Light is added, whatever has a body covers what is behind it. */
vec4 out4(vec3 c, float a) {
  c *= vDim;
  a *= vDim;
  #ifdef DIRECT
  // Without a last pass every layer becomes a colour by itself. What counts is how much brighter it makes a dark floor, or faint light would glare.
  return vec4(max(tone(c + 0.03) - tone(vec3(0.03)), 0.0), a);
  #else
  return vec4(c, a);
  #endif
}`;

export const sprites = (noise: string, tone: string) => ({
  vertex: /* glsl */ `
attribute vec4 iAt, iForm, iHue;
uniform vec3 uEye, uHero, uRight, uUp;
${DIM}varying vec2 vAt;
varying vec3 vPos;
flat varying vec4 vForm, vHue, vLamp;
#ifdef LAMPS
uniform sampler2D uLight;
uniform vec4 uField, uLampAt[LAMPS], uLampC[LAMPS];
uniform vec3 uSky[2], uEarth[2];
uniform float uMix;
/** Smoke has no light of its own: the fires around it, and the sky, shine on it. */
vec3 lamplight(vec3 p) {
  vec3 near = textureLod(uLight, p.xz * uField.xy, 0.0).rgb, c = near / (1.0 + 0.5 * dot(near, vec3(0.33))) + mix(uSky[0] + uEarth[0], uSky[1] + uEarth[1], uMix) * 0.5;
  for (int i = 0; i < LAMPS; i++) {
    if (uLampAt[i].w <= 0.0) continue;
    vec3 l = uLampAt[i].xyz - p;
    float e = dot(l, l), far = max(0.0, 1.0 - e / (uLampAt[i].w * uLampAt[i].w));
    c += uLampC[i].rgb * far * far / (1.0 + e * 0.16) * 0.7;
  }
  // Never so much that a cloud turns white.
  return c / (1.0 + 0.42 * dot(c, vec3(0.33)));
}
#endif
void main() {
  int k = int(iForm.x + 0.5);
  vLamp = vec4(vec3(1.0), iAt.w);
  #ifdef LAMPS
  if (k == ${SPRITE.smoke} || k == ${SPRITE.puff} || k == ${SPRITE.fume}) vLamp.rgb = 0.22 + 1.15 * lamplight(iAt.xyz);
  #endif
  vAt = position.xy;
  vForm = iForm; vHue = iHue;
  vec3 u = uRight, v = uUp, w = iAt.xyz;
  float s = iAt.w;
  if (k == ${SPRITE.blaze} || k == ${SPRITE.lick}) {
    // Flames stand upright, and lean towards the eye only as far as they have to.
    v = normalize(mix(vec3(0.0, 1.0, 0.0), uUp, 0.55));
    vec2 cell = k == ${SPRITE.blaze} ? vec2(1.35, 1.8) : vec2(0.33, 0.55);
    w += u * position.x * cell.x * s + v * (position.y * cell.y + cell.y * 0.7) * s * iForm.w;
  } else if (k == ${SPRITE.tongue}) {
    // It stands on the floor, never in it: where a picture goes through a floor it ends in a straight line.
    v = normalize(mix(vec3(0.0, 1.0, 0.0), uUp, 0.45));
    w += u * position.x * 0.72 * s + v * (position.y + 1.0) * 0.85 * s;
  } else if (k == ${SPRITE.ember}) {
    // A spark that flies is a streak: its last three numbers say how fast and where to.
    vec3 V = normalize(uEye - w), go = iForm.yzw - V * dot(iForm.yzw, V);
    float fast = length(go);
    if (fast > 0.6) { v = go / fast; u = normalize(cross(v, V)); }
    w += u * position.x * s * (fast > 0.6 ? 0.62 : 1.0) + v * position.y * (s + min(fast * 0.026, 0.5));
  } else if (k == ${SPRITE.soul}) {
    v = normalize(mix(vec3(0.0, 1.0, 0.0), uUp, 0.4));
    w += u * position.x * s * 0.62 + v * (position.y + 0.35) * s;
  } else if (k == ${SPRITE.rift}) {
    vec3 f = vec3(cos(iForm.w), 0.0, sin(iForm.w));
    w += f * position.x * s * 0.62 + vec3(0.0, position.y * s, 0.0);
  } else if (k == ${SPRITE.glyph}) {
    // A sign that is cut into something: it stands upright and turns with it.
    w += vec3(cos(iForm.w), 0.0, sin(iForm.w)) * position.x * s * 0.7 + vec3(0.0, position.y * s, 0.0);
  } else {
    float c = cos(iForm.w), q = sin(iForm.w);
    vec2 p = mat2(c, q, -q, c) * position.xy;
    if (k == ${SPRITE.digit}) p = position.xy * vec2(0.62, 1.0) + vec2(iForm.w, 0.0);
    else if (k == ${SPRITE.sign}) p = position.xy + vec2(iForm.w, 0.0);
    else if (k == ${SPRITE.gauge}) p = position.xy * vec2(1.0, 0.15);
    else if (k == ${SPRITE.puff} || k == ${SPRITE.hole} || k == ${SPRITE.skull}) p = position.xy;
    w += (u * p.x + v * p.y) * s;
  }
  vPos = w;
  dim(iAt.xyz);
  vec4 p = viewMatrix * vec4(w, 1.0);
  p.xyz *= 1.0 - (k == ${SPRITE.digit} ? 0.0 : k == ${SPRITE.glyph} ? 0.001 : 0.012);
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
${PRE(noise, tone)}
${SEEN}
varying vec2 vAt;
varying vec3 vPos;
/** What, a number of its own, how old it is, how it is turned. vLamp: the light that falls on it, and its size in metres. */
flat varying vec4 vForm, vHue, vLamp;
uniform sampler2D uBlaze, uLick, uDigits;
${RUNES}
/** How far it is to the line of a sign: a heavy drop, a crystal, an open eye, three cuts, two waves; fangs, coals, a ring with three seeds, two arrows. */
float omen(vec2 q, int k) {
  vec2 m = vec2(abs(q.x), q.y);
  if (k == 0) return min(min(line(m, vec2(0.0, 0.92), vec2(0.5, -0.06)), q.y < 0.0 ? abs(length(q - vec2(0.0, -0.28)) - 0.54) : 9.0), max(0.0, length((q - vec2(0.0, -0.40)) * vec2(1.0, 1.3)) - 0.24));
  if (k == 1) return min(min(line(m, vec2(0.0, 0.95), vec2(0.40, 0.12)), line(m, vec2(0.40, 0.12), vec2(0.0, -0.95))), min(line(m, vec2(0.40, 0.12), vec2(0.0, -0.10)), line(m, vec2(0.66, 0.62), vec2(0.66, -0.30))));
  if (k == 2) return min(min(line(m, vec2(0.0, 0.52), vec2(0.90, 0.0)), line(m, vec2(0.90, 0.0), vec2(0.0, -0.52))), max(0.0, length(q) - 0.12));
  if (k == 3) return min(min(line(q, vec2(-0.30, 0.75), vec2(-0.72, -0.62)), line(q, vec2(0.22, 0.90), vec2(-0.22, -0.88))), line(q, vec2(0.72, 0.62), vec2(0.30, -0.75)));
  if (k == 4) return max(min(abs(q.y - 0.32 - 0.20 * sin(q.x * 4.6)), abs(q.y + 0.34 - 0.20 * sin(q.x * 4.6))) * 0.8, m.x - 0.85);
  if (k == 5) return min(min(line(m, vec2(0.12, 0.62), vec2(0.74, 0.62)), line(m, vec2(0.74, 0.62), vec2(0.40, -0.80))), line(m, vec2(0.40, -0.80), vec2(0.12, 0.62)));
  if (k == 6) return min(min(line(m, vec2(0.0, -0.75), vec2(0.70, -0.75)), line(m, vec2(0.58, -0.45), vec2(0.42, 0.20))), line(q, vec2(0.0, -0.45), vec2(0.0, 0.85)));
  if (k == 7) return min(abs(length(q) - 0.42), max(0.0, min(length(m - vec2(0.72, -0.42)), length(q - vec2(0.0, 0.84))) - 0.07));
  return min(min(line(m, vec2(0.38, 0.62), vec2(0.88, 0.0)), line(m, vec2(0.88, 0.0), vec2(0.38, -0.62))), line(m, vec2(0.0, 0.34), vec2(0.0, -0.34)));
}
vec3 cell(sampler2D m, float i, vec2 q, float rows) {
  i = mod(i, 8.0 * rows);
  return texture2D(m, (vec2(mod(i, 8.0), floor(i / 8.0)) + vec2(q.x, 1.0 - q.y)) / vec2(8.0, rows)).rgb;
}
vec3 flame(sampler2D m, float rows, float round) {
  vec2 q = vAt * 0.5 + 0.5;
  q.x = (q.x - 0.5) * (1.0 + 1.3 * q.y * q.y) + 0.5;
  if (q.x < 0.01 || q.x > 0.99) return vec3(0.0);
  float i = (uTime / round + vForm.y) * 8.0 * rows;
  vec3 c = mix(cell(m, floor(i), q, rows), cell(m, floor(i) + 1.0, q, rows), fract(i));
  float heat = max(c.r, max(c.g, c.b));
  // The middle of the picture is one white spot: tongues are cut into it that climb, and it stays the colour of fire.
  float s = vForm.y * 31.0, n = noise(vec3(q.x * 7.0 + s, q.y * 3.2 - uTime * 2.6, s)) * 0.65 + noise(vec3(q.x * 15.0 - s, q.y * 6.5 - uTime * 4.4, s + 3.0)) * 0.35;
  float core = smoothstep(0.45, 1.0, heat);
  heat *= mix(1.0, 0.20 + 1.15 * smoothstep(0.30, 0.72, n), core);
  vec3 warm = mix(vec3(1.0, 0.20, 0.015), vec3(1.0, 0.60, 0.17), smoothstep(0.35, 1.0, heat * (1.12 - 0.5 * q.y)));
  return heat * mix(warm, vHue.rgb, vForm.z) * smoothstep(-0.02, 0.30, q.y - 1.1 * vAt.x * vAt.x) * smoothstep(1.0, 0.85, q.y);
}
void main() {
  int k = int(vForm.x + 0.5);
  float r = length(vAt), age = vForm.z, a = vHue.a;
  vec3 c = vec3(0.0);
  float cover = 0.0;
  // The picture of a flame ends in a straight line, the flame itself does not.
  if (k == ${SPRITE.blaze}) c = flame(uBlaze, 4.0, 1.7) * a * 1.5 * smoothstep(-1.0, -0.62, vAt.y) * smoothstep(1.0, 0.7, abs(vAt.x));
  else if (k == ${SPRITE.lick}) c = flame(uLick, 2.0, 0.8) * a * 1.5;
  else if (k == ${SPRITE.smoke}) {
    // It rolls, and its upper side is brighter.
    vec2 q0 = vAt * 1.7 + (noise(vec3(vAt * 1.3 + vForm.y * 9.0, age * 0.9)) - 0.5) * 1.1;
    float n = noise(vec3(q0 + vForm.y * 17.0, age * 1.4)) * 0.62 + noise(vec3(q0 * 2.4 + vForm.y * 7.0, age * 2.2)) * 0.38;
    float q = smoothstep(1.0, 0.15, r + (n - 0.5) * 1.0) * a;
    cover = q * 0.6;
    c = vHue.rgb * vLamp.rgb * q * (0.45 + 0.75 * n + 0.22 * vAt.y);
  } else if (k == ${SPRITE.fume}) {
    // Fire that turns into smoke: it begins as a bright ball, its cracks stay hot for longest, and then the light of others has to do.
    vec2 q0 = vAt * 1.5 + (noise(vec3(vAt * 1.5 + vForm.y * 11.0, age * 1.7)) - 0.5) * 1.2;
    float s = vForm.y * 23.0, n = noise(vec3(q0 + s, age * 2.0)) * 0.55 + noise(vec3(q0 * 2.3 - s, age * 3.0)) * 0.30 + noise(vec3(q0 * 5.1 + s, age * 4.0)) * 0.15;
    float body = smoothstep(1.0, 0.45, r + (n - 0.5) * 0.95), hot = exp(-age * 3.6), heat = hot * 1.55 - 0.42 + (0.55 - n) * 1.7 * (0.35 + hot) - r * r * 0.55;
    vec3 fire = mix(vec3(0.42, 0.025, 0.003), vec3(1.0, 0.22, 0.02), smoothstep(0.0, 0.42, heat));
    fire = mix(fire, vec3(1.0, 0.56, 0.14), smoothstep(0.42, 0.85, heat));
    fire = mix(fire, vec3(1.0, 0.86, 0.60), smoothstep(0.95, 1.5, heat));
    float left = 1.0 - smoothstep(0.35, 1.0, vForm.w);
    cover = body * left * a * 0.86;
    c = (vHue.rgb * vLamp.rgb * (0.35 + 0.95 * n + 0.25 * vAt.y) * smoothstep(0.55, 0.0, heat) + fire * smoothstep(0.0, 0.25, heat) * (0.30 + 0.85 * max(heat, 0.0))) * cover;
  } else if (k == ${SPRITE.soul}) {
    // A pale flame with two hollows in it. It is not a skull yet, and no longer a face.
    float h = vAt.y * 0.5 + 0.5, s = vForm.y * 7.0, sway = (noise(vec3(h * 2.0 - uTime * 0.9, s, 1.0)) - 0.5) * 0.9 * h * h;
    vec2 q = vec2(vAt.x + sway, vAt.y);
    float wide = mix(0.56, 0.04, smoothstep(0.25, 1.0, h)) * smoothstep(0.0, 0.16, h), n = noise(vec3(q.x * 3.0, q.y * 2.2 - uTime * 1.3, s));
    float body = smoothstep(wide + 0.10, wide - 0.16, abs(q.x) + (n - 0.5) * 0.34 * h), heart = smoothstep(0.42, 0.0, length((q - vec2(0.0, -0.42)) * vec2(1.0, 0.9)));
    vec2 m = vec2(abs(q.x) - 0.15, q.y + 0.36);
    float hollow = smoothstep(0.10, 0.05, length(m * vec2(1.0, 0.62))) + smoothstep(0.075, 0.03, length(vec2(q.x * 1.2, q.y + 0.64)));
    c = (vHue.rgb * body * (0.35 + 0.8 * n) + mix(vHue.rgb, vec3(1.0), 0.55) * heart * 1.1) * (1.0 - 0.86 * min(hollow, 1.0)) * a + vHue.rgb * a * 0.16 * pow(max(0.0, 1.0 - r), 1.6);
    cover = body * 0.25 * a;
  } else if (k == ${SPRITE.star}) {
    c = vHue.rgb * a * (pow(max(0.0, 1.0 - r), 3.0) * 1.6 + smoothstep(0.09, 0.0, abs(vAt.x)) * pow(max(0.0, 1.0 - abs(vAt.y)), 3.0) + smoothstep(0.09, 0.0, abs(vAt.y)) * pow(max(0.0, 1.0 - abs(vAt.x)), 3.0));
  } else if (k == ${SPRITE.tongue}) {
    // One lick of an explosion: narrow, torn, and it goes out from above as its strength runs out. Only its heart is white.
    float h = vAt.y * 0.5 + 0.5, seed = vForm.y * 31.0;
    float x = vAt.x + (noise(vec3(h * 2.6 - uTime * 2.4, seed, 0.5)) - 0.5) * 1.5 * h;
    float n = noise(vec3(x * 3.4 + seed, h * 3.4 - uTime * 3.0, seed * 0.7)) * 0.62 + noise(vec3(x * 8.0, h * 7.0 - uTime * 4.4, seed)) * 0.38;
    float heat = smoothstep(1.0, 0.0, abs(x) / mix(0.85, 0.30, h)) * 1.15 - h * 0.62 + (n - 0.5) * 2.1 - (1.0 - min(a, 1.0)) * 0.8;
    float body = smoothstep(0.0, 0.22, heat) * smoothstep(0.02, 0.32, h - 0.45 * vAt.x * vAt.x) * smoothstep(1.0, 0.84, h) * smoothstep(1.0, 0.8, abs(vAt.x));
    c = mix(vec3(0.50, 0.035, 0.004), vec3(0.95, 0.21, 0.018), smoothstep(0.05, 0.6, heat));
    c = mix(c, vec3(1.0, 0.47, 0.10), smoothstep(0.6, 1.1, heat));
    c = mix(c, vec3(1.0, 0.84, 0.58), smoothstep(1.2, 1.6, heat) * (1.0 - h));
    c *= body * (0.35 + 0.5 * heat);
    cover = body * 0.5;
  } else if (k == ${SPRITE.orb}) {
    float n = noise(vec3(vAt * 3.0, uTime * 3.0 + vForm.y * 9.0));
    c = vHue.rgb * a * (smoothstep(0.5, 0.2, r + n * 0.12) * 1.6 + pow(max(0.0, 1.0 - r), 2.4) * (0.6 + n)) + vec3(1.0) * a * smoothstep(0.24, 0.05, r) * 1.2;
  } else if (k == ${SPRITE.digit}) {
    vec4 t = texture2D(uDigits, vec2((vForm.y + vAt.x * 0.5 + 0.5) / 12.0, 0.5 - vAt.y * 0.5));
    cover = max(t.r, t.g) * a;
    c = vHue.rgb * t.r * a;
    if (cover < 0.01) discard;
  } else if (k == ${SPRITE.wisp}) {
    float n = noise(vec3(vAt * 2.4, uTime * 1.4 + vForm.y * 11.0));
    c = vHue.rgb * a * smoothstep(1.0, 0.0, r + n * 0.4) * (0.5 + n);
  } else if (k == ${SPRITE.flask}) {
    // A round bottle with something alive in it.
    float body = smoothstep(0.62, 0.56, length(vAt - vec2(0.0, -0.18)));
    float neck = step(abs(vAt.x), 0.16) * step(0.25, vAt.y) * step(vAt.y, 0.86);
    cover = max(body, neck) * a;
    c = (vHue.rgb * body * (0.6 + 0.8 * noise(vec3(vAt * 3.0, uTime * 4.0))) + vec3(0.10, 0.08, 0.05) * neck + vec3(0.9) * smoothstep(0.12, 0.0, length(vAt - vec2(-0.24, 0.02)))) * a;
  } else if (k == ${SPRITE.rift}) {
    // A tear in the air. Its edge burns, and inside something turns.
    vec2 q = vAt;
    float th = atan(q.y, q.x), swirl = noise(vec3(cos(th + r * 5.0 - uTime * 0.9) * 2.0, sin(th + r * 5.0 - uTime * 0.9) * 2.0, r * 3.0 - uTime * 0.7));
    float rim = r + (noise(vec3(q * 3.0, uTime * 0.9)) - 0.5) * 0.18 + max(0.0, abs(q.y) - 0.55) * 0.12;
    float inside = smoothstep(0.86, 0.78, rim);
    float edge = smoothstep(0.13, 0.0, abs(rim - 0.84));
    float open = age;
    c = vHue.rgb * open * a * (edge * 2.6 + inside * swirl * swirl * 0.9 * (0.4 + r)) + vec3(1.0, 0.85, 0.6) * smoothstep(0.045, 0.0, abs(rim - 0.84)) * open * a * 1.4;
    cover = inside * 0.86 * open * a;
  } else if (k == ${SPRITE.ember}) {
    // One that flies right past the eye would only be a white spot.
    a *= smoothstep(0.6, 2.4, distance(vPos, uEye));
    c = vHue.rgb * a * pow(max(0.0, 1.0 - r), 1.6) * 1.8;
  } else if (k == ${SPRITE.sign}) {
    // Ink around it, so that it can be read over fire as well. The older it is, the emptier it gets, from the top.
    float d = omen(vAt * 1.28, int(vForm.y + 0.5)), w = fwidth(vAt.y) * 1.3;
    float ink = smoothstep(0.36 + w, 0.20, d) * smoothstep(1.0, 0.9, r), sign_ = smoothstep(0.135 + w, 0.075, d);
    float full = mix(0.34, 1.0, smoothstep(w, -w, vAt.y - (age * 2.0 - 1.0)));
    cover = ink * 0.78 * a;
    c = vHue.rgb * sign_ * full * a;
    if (cover < 0.01) discard;
  } else if (k == ${SPRITE.gauge}) {
    // Above, what is left of it. Below, bone white, how far it is from falling on its knee. The last number: so long it stays there.
    vec2 q = vAt, w = fwidth(vAt) * 1.1;
    float x = q.x * 0.5 + 0.5, hp = vForm.y, jar = vForm.z, low = vForm.w;
    float top = smoothstep(-0.12 - w.y, -0.12, q.y) * smoothstep(0.80 + w.y, 0.80, q.y), under_ = smoothstep(-0.84 - w.y, -0.84, q.y) * smoothstep(-0.38 + w.y, -0.38, q.y);
    float inside = smoothstep(1.0, 0.985 - w.x, abs(q.x));
    float slant = x - q.y * 0.012;
    vec3 flesh = mix(vec3(0.34, 0.028, 0.016), vec3(0.62, 0.07, 0.035), smoothstep(-0.1, 0.8, q.y)) * (0.62 + 0.38 * step(0.03, fract(x * 4.0 + 0.015)));
    c = flesh * step(slant, hp) * top + vec3(0.5, 0.42, 0.28) * smoothstep(0.012 + w.x, 0.0, abs(slant - hp)) * top;
    vec3 bone = low > 0.0 ? vec3(1.0, 0.66, 0.26) : mix(vec3(0.62, 0.57, 0.46), vec3(1.05, 0.98, 0.82), jar * jar);
    c += bone * step(slant, low > 0.0 ? low : jar) * under_;
    c += vec3(0.30, 0.25, 0.17) * (smoothstep(0.10 + w.y, 0.04, abs(q.y - 0.90)) + smoothstep(0.02 + w.x, 0.008, abs(abs(q.x) - 0.985))) * 0.8;
    c *= inside * a;
    cover = inside * a * 0.86;
  } else if (k == ${SPRITE.puff}) {
    // A cloud: two layers drift through each other, and the light comes from one side and gets lost on the way.
    float s = vForm.y * 37.0, t = uTime * 0.11;
    float n1 = noise(vec3(vAt.x * 1.35 + s, vAt.y * 1.35 - t * 3.0, t + s)), n2 = noise(vec3(vAt.x * 3.3 - s, vAt.y * 3.3 - t * 7.0, t * 1.6));
    float thick = max(0.0, (1.0 - r * r) * 1.15 - 0.62 + (n1 * 0.75 + n2 * 0.42 - 0.42) * 1.25) * step(r, 1.0);
    float lee = noise(vec3((vAt.x - 0.32) * 1.35 + s, (vAt.y + 0.42) * 1.35 - t * 3.0, t + s));
    float lit_ = exp(-1.5 * max(0.0, lee * 1.2 - 0.35 + dot(vAt, vec2(0.36, -0.5))));
    // It never cuts into the floor: near the ground there is less of it. And whoever stands in it still sees the own hero.
    float soft = smoothstep(0.0, 0.7, vPos.y - vForm.w) * smoothstep(2.4, 8.0, distance(vPos, uEye));
    cover = (1.0 - exp(-thick * age * 2.2)) * soft * a;
    c = vHue.rgb * vLamp.rgb * cover * (0.16 + 0.95 * lit_);
    cover *= 0.74;
  } else if (k == ${SPRITE.hole}) {
    // Light that goes around something it cannot leave. age is how far it is open.
    float open_ = age, core = 0.36 * open_, th = atan(vAt.y, vAt.x);
    float edge = r - core;
    float swirl = noise(vec3(cos(th + 1.6 * log(max(r, 0.05)) + uTime * 0.8) * 2.6, sin(th + 1.6 * log(max(r, 0.05)) + uTime * 0.8) * 2.6, r * 4.0 + uTime * 0.5));
    float rim = smoothstep(0.045, 0.0, abs(edge - 0.02)) * (0.75 + 0.45 * sin(th * 1.0 + 0.9)), halo = exp(-max(0.0, edge) * 9.0) * step(0.0, edge);
    float drawn = pow(1.0 - abs(fract(th / 6.2832 * 7.0 + log(max(r, 0.05)) * 1.3 + uTime * 0.36) - 0.5) * 2.0, 5.0) * smoothstep(1.0, 0.5, r) * smoothstep(core, core + 0.12, r);
    c = (vHue.rgb * (halo * swirl * 1.5 + drawn * 0.55 * open_) + mix(vHue.rgb, vec3(1.0, 0.92, 0.8), 0.7) * rim * 1.7 * open_) * a;
    cover = max(smoothstep(core + 0.012, core - 0.012, r), smoothstep(0.95, 0.35, r) * 0.45 * open_) * a;
  } else if (k == ${SPRITE.glyph}) {
    float d = strokes(vec2(abs(vAt.x) * 1.25, vAt.y * 1.25), int(vForm.y + 0.5));
    c = vHue.rgb * a * (d * 1.4 + 0.16 * smoothstep(1.0, 0.0, length(vAt * vec2(1.5, 1.0))));
  } else if (k == ${SPRITE.skull}) {
    // Bone, two holes, and a light in them that is not its own.
    vec2 q = vAt * 1.45, m = vec2(abs(q.x), q.y);
    float w = fwidth(q.y) * 1.4;
    float bone = min(length((q - vec2(0.0, 0.16)) * vec2(1.0, 0.94)) - 0.52, max(m.x - 0.29 + (q.y + 0.3) * 0.12, abs(q.y + 0.42) - 0.26));
    float eye = min(length((m - vec2(0.21, 0.05)) * vec2(1.0, 1.15)) - 0.145, line(m, vec2(0.0, -0.16), vec2(0.05, -0.26)) - 0.035);
    float teeth = smoothstep(0.03 + w, 0.0, abs(fract(q.x * 6.0) - 0.5) / 6.0) * smoothstep(-0.36, -0.42, q.y);
    float in_ = smoothstep(w, -w, bone), hole = smoothstep(w, -w, eye);
    float shade_ = 0.35 + 0.65 * smoothstep(-0.7, 0.8, q.y + q.x * 0.35);
    c = (mix(vec3(0.30, 0.26, 0.20), vHue.rgb * 0.45, 0.45) * shade_ * in_ * (1.0 - hole) * (1.0 - teeth * 0.8) + vHue.rgb * (hole * in_ * 1.7 + smoothstep(0.16, 0.0, abs(bone)) * 0.4 + 0.35 * pow(max(0.0, 1.0 - r), 1.5) * (1.0 - in_))) * a;
    cover = in_ * a;
  } else c = vHue.rgb * a * pow(max(0.0, 1.0 - r), 2.4);
  // Smoke and glow never cut into a wall or a floor in a straight line. Signs, numbers and bodies do not care.
  if (k == ${SPRITE.smoke} || k == ${SPRITE.fume} || k == ${SPRITE.puff} || k == ${SPRITE.glow} || k == ${SPRITE.wisp} || k == ${SPRITE.soul} || k == ${SPRITE.tongue} || k == ${SPRITE.star}) {
    float melt = smoothstep(0.0, min(vLamp.w * 0.55, 0.9), behind() + (k == ${SPRITE.tongue} ? 0.12 : 0.03));
    c *= melt;
    cover *= melt;
  }
  gl_FragColor = out4(c, cover);
}`,
});

export const beams = (noise: string, tone: string) => ({
  vertex: /* glsl */ `
attribute vec4 iA, iB, iHue;
uniform vec3 uEye, uHero;
${DIM}varying vec2 vAt;
varying float vLong;
flat varying vec4 vHue;
flat varying float vKind, vSeed, vWide;
void main() {
  vWide = iA.w;
  vSeed = dot(iB.xyz, vec3(1.9, 1.3, 1.6));
  vec3 d = iB.xyz - iA.xyz, w = mix(iA.xyz, iB.xyz, position.y);
  vLong = max(length(d), 1e-4);
  vec3 side = cross(d / vLong, normalize(uEye - w));
  float l = length(side);
  side = l > 1e-3 ? side / l : vec3(1.0, 0.0, 0.0);
  vAt = vec2(position.x * 2.0 - 1.0, position.y);
  vHue = iHue;
  vKind = iB.w;
  dim(w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w + side * vAt.x * iA.w, 1.0);
}`,
  fragment: /* glsl */ `
${PRE(noise, tone)}
varying vec2 vAt;
varying float vLong;
flat varying vec4 vHue;
flat varying float vKind, vSeed, vWide;
/** A path that breaks every so often. It glides from one shape into the next and never blinks. */
float crooked(float at, float seed, float each) {
  float g = at / each, i = floor(g), f = g - i, t = uTime * 1.9;
  return mix(noise(vec3(i * 3.7, t, seed)), noise(vec3(i * 3.7 + 3.7, t, seed)), f) - 0.5;
}
void main() {
  int k = int(vKind + 0.5);
  float x = abs(vAt.x);
  vec3 c = vHue.rgb * vHue.a;
  float cover = 0.0;
  if (k == ${BEAM.line}) c *= pow(max(0.0, 1.0 - x), 2.0) * vAt.y * vAt.y;
  else if (k == ${BEAM.bolt}) {
    float at = vAt.y * vLong, X = vAt.x * vWide, tame = min(1.0, min(at, vLong - at) * 5.0) * vWide, w = min(fwidth(X), vWide * 0.3);
    float main_ = (crooked(at, vSeed, 0.34) * 1.15 + crooked(at, vSeed + 5.0, 0.12) * 0.42) * tame;
    // Every so often a thin one leaves it and ends in the air.
    float g = at / 0.8 + vSeed, i = floor(g), f = g - i, h = hash(vec3(i, floor(vSeed * 3.0), 2.0)), fork = main_ + (h > 0.5 ? 1.0 : -1.0) * f * vWide * 0.75 + crooked(at, vSeed + 9.0, 0.10) * 0.4 * f * vWide;
    float p = abs(X - main_), q = abs(X - fork), side = smoothstep(1.0, 0.7, x);
    float thin = 0.010 + 0.014 * vWide;
    c = c * (exp(-p / (0.05 * vWide + 0.012)) * 0.34 + exp(-p / (0.22 * vWide + 0.02)) * 0.10 + smoothstep(thin * 0.6 + w, 0.0, q) * (1.0 - f) * step(0.35, h) * 0.8) * side + mix(vHue.rgb, vec3(1.0), 0.72) * smoothstep(thin + w, thin * 0.2, p) * vHue.a * 1.15;
  } else if (k == ${BEAM.arrow}) {
    float at = (1.0 - vAt.y) * vLong;
    float head = step(at, 0.17) * step(x, at / 0.17 * 0.95);
    float shaft = step(x, 0.15) * step(0.12, at) * step(at, 0.8);
    float tail = step(0.66, at) * step(at, 0.86) * step(x, 0.62 - (at - 0.66) * 1.0) * step(0.2, abs(fract(at * 9.0 + x * 0.5) - 0.5) + 0.12);
    cover = max(head, max(shaft, tail)) * vHue.a;
    c = c * 0.45 * pow(max(0.0, 1.0 - x), 2.0) * smoothstep(0.7, 0.0, abs(at - 0.3)) + (mix(vHue.rgb, vec3(1.0, 0.92, 0.8), 0.45) * head * 1.3 + (vec3(0.10, 0.065, 0.035) + vHue.rgb * 0.10) * shaft + (vec3(0.12, 0.10, 0.08) + vHue.rgb * 0.08) * tail) * cover;
    if (at > 0.86) c = vHue.rgb * vHue.a * 0.5 * pow(max(0.0, 1.0 - x * 1.6), 2.0) * smoothstep(vLong, 0.86, at);
  } else if (k == ${BEAM.trail}) {
    // A band of light behind something that moves: thin and hot at its front edge.
    c *= (smoothstep(1.0, 0.0, x) * 0.55 + smoothstep(0.22, 0.0, x) * 0.8);
  } else if (k == ${BEAM.slug}) {
    float at = (1.0 - vAt.y) * vLong;
    float body = step(x, 0.42 - smoothstep(0.10, 0.0, at) * 0.3) * step(at, 0.26);
    cover = body * vHue.a;
    c = vHue.rgb * vHue.a * (pow(max(0.0, 1.0 - x), 2.0) * smoothstep(vLong, 0.2, at) * 0.8 + pow(max(0.0, 1.0 - x * 2.4), 2.0) * smoothstep(vLong * 0.6, 0.1, at)) * step(0.26, at) + vec3(0.46, 0.33, 0.15) * body * (0.45 + 0.9 * smoothstep(0.42, 0.0, abs(vAt.x + 0.12)));
  } else if (k == ${BEAM.shine}) {
    // A column of light over something that lies there: it can be seen from the other end of a hall.
    float up = vAt.y, slow = noise(vec3(vAt.x * 5.0, up * vLong * 0.7 - uTime * 0.8, vSeed));
    c = (c * (exp(-x * x * 5.0) * 0.34 + exp(-x * x * 60.0) * 0.8 + smoothstep(0.62, 0.9, slow) * exp(-x * x * 3.0) * 0.5) + vec3(1.0, 0.98, 0.94) * exp(-x * x * 260.0) * vHue.a * 0.5) * smoothstep(1.0, 0.72, x) * pow(clamp(1.0 - up, 0.0, 1.0), 1.7);
  } else if (k == ${BEAM.dash}) c *= step(0.4, fract(vAt.y * 1.0 + 0.0)) * smoothstep(1.0, 0.4, x);
  else c *= smoothstep(1.0, 0.3, x) * (0.25 + 0.75 * (1.0 - vAt.y));
  gl_FragColor = out4(c, cover);
}`,
});

/** Splinters of stone and bone, tablets, spikes of ice and blocks of iron: one box, pulled into shape. The last number of the colour says which. */
export const CHIPS = {
  vertex: /* glsl */ `
attribute vec4 iAt, iSpin, iHue;
varying vec3 vPos, vNor, vSelf, vBox;
flat varying vec4 vHue;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  int k = int(iHue.w + 0.5);
  vBox = position * 2.0;
  vec3 p = position, wide = vec3(1.0, 0.7, 0.8);
  // No splinter is a box: each corner is broken off elsewhere.
  if (k == ${CHIP.chip}) p *= 0.55 + 0.6 * fract(sin(dot(position, vec3(12.98, 78.23, 37.72)) + iAt.w * 91.0) * 437.5);
  else if (k == ${CHIP.slab}) wide = vec3(0.62, 1.0, 0.18);
  else if (k == ${CHIP.ice}) { float up = step(0.0, p.y); p.xz *= mix(1.0, 0.14, up); p.xz += up * vec2(0.10, -0.07); wide = vec3(0.40, 1.0, 0.34); }
  else if (k == ${CHIP.iron}) { float up = step(0.0, p.y); p.xz *= mix(vec2(0.62, 0.5), vec2(1.0, 0.62), up); wide = vec3(1.0, 0.62, 0.72); }
  else if (k == ${CHIP.thorn}) { float up = p.y + 0.5; p.xz *= mix(1.0, 0.10, up); p.xz += (0.25 - (up - 0.5) * (up - 0.5)) * vec2(0.9, -0.6); wide = vec3(0.20, 1.0, 0.20); }
  else if (k == ${CHIP.pole}) wide = vec3(0.026, 1.0, 0.026);
  vSelf = p * wide * iAt.w;
  vPos = turn(iSpin, vSelf) + iAt.xyz;
  vNor = turn(iSpin, normal);
  vHue = iHue;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vNor, vSelf, vBox;
flat varying vec4 vHue;
void main() {
  // How near the closest edge is: 1 on it.
  vec3 b = abs(vBox);
  float edge = b.x + b.y + b.z - max(b.x, max(b.y, b.z)) - min(b.x, min(b.y, b.z)), wide = fwidth(edge), d = min((1.0 - b.x) * 0.62, 1.0 - b.y), px = fwidth(d) + 0.004;
  bool ice = vHue.w > 2.5 && vHue.w < 3.5, flat_ = ice || vHue.w < 1.5;
  float iron = step(3.5, vHue.w) * step(vHue.w, 4.5), rough = mix(0.85, 0.42, iron), metal = iron * 0.9, soft = 0.1;
  vec3 V = normalize(uEye - vPos), N = flat_ ? normalize(cross(dFdx(vPos), dFdy(vPos))) : normalize(vNor), alb, own = vec3(0.0);
  if (flat_ && dot(N, V) < 0.0) N = -N;
  // Each kind only says what it is made of. Light and air come once for all of them, or this would take three times as long to translate.
  if (ice) {
    // Flat faces, dark inside, bright where one looks along it. Fine cracks run through it.
    float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5), cloud = noise(vSelf * 2.1) * 0.65 + noise(vSelf * 6.0) * 0.35, up = vBox.y * 0.5 + 0.5;
    // Flat breaks deep inside, seen through the face: the eye goes on for a while behind it.
    vec3 deep = vSelf - (V - N * dot(N, V)) * 0.16;
    float a1 = abs(fract(dot(deep, vec3(1.7, 0.9, 1.2)) + cloud * 0.22) - 0.5), a2 = abs(fract(dot(deep, vec3(-1.1, 1.5, 1.6)) + cloud * 0.18 + 0.3) - 0.5);
    float vein = smoothstep(0.024, 0.0, a1) * smoothstep(0.45, 0.62, cloud) + smoothstep(0.02, 0.0, a2) * smoothstep(0.58, 0.42, cloud);
    alb = vHue.rgb * vec3(0.20, 0.27, 0.34) * (0.35 + 0.7 * cloud);
    rough = 0.12;
    soft = 0.25;
    own = vHue.rgb * vec3(0.7, 0.92, 1.1) * (rim * 0.26 + vein * 0.17 + 0.02 + smoothstep(0.90 - wide, 1.0, edge) * 0.26 + up * up * 0.05);
    // Snow lies where it stands.
    own += vec3(0.16, 0.18, 0.2) * smoothstep(0.22, 0.0, up + (cloud - 0.5) * 0.2);
  } else if (vHue.w > 1.5 && vHue.w < 2.5 && b.z > 0.99) {
    // A tablet: hewn stone in a narrow frame of old gold.
    float gold = smoothstep(px, 0.0, abs(d - 0.075) - 0.014), n = noise(vSelf * 9.0) * 0.6 + noise(vSelf * 27.0) * 0.4;
    N = normalize(vNor + 0.35 * (vec3(noise(vSelf * 14.0), noise(vSelf * 14.0 + 7.0), noise(vSelf * 14.0 + 13.0)) - 0.5));
    vec3 stone = vHue.rgb * (0.28 + 0.5 * n) * mix(0.55, 1.0, smoothstep(0.0, 0.05, d)) * mix(1.0, 0.7, step(0.09, d));
    alb = mix(stone, vec3(0.62, 0.43, 0.18), gold);
    rough = mix(0.85, 0.36, gold);
    metal = gold * 0.9;
  } else alb = vHue.rgb * mix(1.0, 0.55, step(vHue.w, 1.5)) * (0.6 + 0.7 * noise(vSelf * 14.0));
  gl_FragColor = done(fogged(lit(vPos, N, alb, rough, metal, 1.0, soft) + own, vPos));
}`,
};

/** Frozen ground: its picture, lit like everything else. */
export const FROST = {
  vertex: /* glsl */ `
attribute vec4 iAt, iForm;
varying vec2 vAt;
varying vec3 vPos;
flat varying vec4 vForm;
void main() {
  vAt = position.xy;
  vForm = iForm;
  vPos = vec3(iAt.x + position.x * iAt.w, iAt.y, iAt.z + position.y * iAt.w);
  vec4 p = viewMatrix * vec4(vPos, 1.0);
  p.xyz *= 0.9985;
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
varying vec2 vAt;
varying vec3 vPos;
flat varying vec4 vForm;
uniform sampler2D uC, uN;
void main() {
  float r = length(vAt), n = noise(vPos * 1.6) * 0.65 + noise(vPos * 5.0) * 0.35;
  float a = smoothstep(1.0, 0.86, r + (n - 0.5) * 0.36) * vForm.x;
  if (a < 0.02) discard;
  #ifdef MAPS
  vec2 uv = vPos.xz * 0.27;
  // The veils of the picture lie aslant: once more, turned and wider, in patches, or they would join into bars.
  const mat2 aside = mat2(0.362, 0.932, -0.932, 0.362);
  float part = smoothstep(0.4, 0.6, noise(vPos * 0.55 + 3.0) * 0.7 + noise(vPos * 1.7) * 0.3);
  vec3 alb = mix(texture2D(uC, uv).rgb, texture2D(uC, aside * uv * 0.71 + 0.4).rgb, part);
  vec2 t = mix(texture2D(uN, uv).xy * 2.0 - 1.0, (texture2D(uN, aside * uv * 0.71 + 0.4).xy * 2.0 - 1.0) * aside, part);
  vec3 N = normalize(vec3(t.x * 0.6, 1.0, t.y * 0.6));
  #else
  vec3 alb = vec3(0.3, 0.42, 0.5) * (0.7 + 0.5 * n), N = vec3(0.0, 1.0, 0.0);
  #endif
  // Clear ice over dark stone: most light goes in and is lost, what comes back is what it mirrors and a glow from within.
  Surface s = surface(alb * alb * vec3(0.34, 0.42, 0.5), 0.34, 0.0, 1.0);
  s.coat = 0.6;
  s.coatRough = 0.1;
  s.scatter = 0.35;
  s.scatterHue = vec3(0.10, 0.2, 0.26);
  vec3 c = shade(s, vPos, N, vec3(0.0, 1.0, 0.0)) + vec3(0.05, 0.12, 0.17) * smoothstep(0.12, 0.0, abs(a - 0.5)) + alb * vec3(0.012, 0.02, 0.026);
  gl_FragColor = vec4(done(fogged(c, vPos)).rgb * a, a);
}`,
};
