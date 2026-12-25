import { Color, Vector2, type MeshLambertMaterial, type MeshStandardMaterial, type Vector3 } from 'three';
import type { Board } from './boards';
import type { Kit } from './furniture';
import { light } from './light';
import { OUTLINE } from './outline';

/**
 * A table and its ground as one ink painting: rice paper, a ring drawn with a single stroke, and washes that spread for as
 * long as the paper is wet. The colour in play is the pigment in the water. The one thing that is always red is the seal.
 */

/** Shared by both versions of the table. `soak` is how much pigment lies on the paper, `sumi` how much black ink. */
const PAPER = 'vec3(0.62, 0.575, 0.49)';
const SOOT = 'vec3(0.016, 0.016, 0.02)';

/** One stroke all the way round, in shares of its width: wet where it begins, dry and split into hairs where it ends. */
const RING = /* glsl */ `
/* a: 0 where the brush comes down, 1 where it leaves the paper. s: across the stroke, -1 to 1. */
float stroke(float s, float a) {
  float hair = noise(vec2(s * 7.0 + 3.0, a * 9.0)) * 0.55 + noise(vec2(s * 19.0 + 9.0, a * 21.0)) * 0.45;
  float body = smoothstep(1.02, 0.86, abs(s) + (hair - 0.5) * 0.3), dry = smoothstep(0.42, 1.0, a) * 0.6;
  return body * smoothstep(dry - 0.1, dry + 0.1, hair) * smoothstep(0.004, 0.03, a - s * s * 0.02) * smoothstep(0.985, 0.93, a + hair * 0.05);
}
/* The mark of whoever painted this: a cut stone, carved into a square. */
float stamp(vec2 q, float worn) {
  vec2 a = abs(q); float d = a.x + a.y;
  float face = smoothstep(1.03, 0.97, max(a.x, a.y) + (worn - 0.5) * 0.14);
  float cut = smoothstep(0.05, 0.02, abs(max(a.x, a.y) - 0.8) - 0.03);
  cut = max(cut, smoothstep(0.05, 0.02, abs(d - 0.5) - 0.055));
  cut = max(cut, smoothstep(0.14, 0.1, d));
  return face * (1.0 - 0.92 * cut) * (0.8 + 0.2 * smoothstep(0.2, 0.5, worn));
}`;

/** What the real table needs besides, see tabletop.ts. */
export const SHEET_HEAD = /* glsl */ `
${RING}
/* A leaf of bamboo: one press of the brush, thick near the stalk and thin as a hair at its tip. */
float leaf(vec2 q, float a, float size, float soft) {
  q = turned(q, a); float t = clamp(q.x / size, 0.0, 1.0), wide = size * 0.115 * sin(3.1416 * pow(t, 0.55)) + 0.004;
  return smoothstep(soft, -soft, abs(q.y - 0.05 * size * sin(t * 3.0)) - wide) * step(0.0, q.x) * step(q.x, size);
}`;

/** The table on presets with real materials. */
export const SHEET = /* glsl */ `
    float big = noise(p * 0.95 + 3.1), mid1 = noise(p * 2.9 + 7.7), small = noise(p * 10.0 + 1.3);
    float seep = (big * 0.6 + mid1 * 0.28 + small * 0.12 - 0.5) * 2.0;
    // New pigment does not come as a line: it runs ahead wherever the paper is thirsty.
    float wet1 = mix(1.0 - smoothstep(uWave - 0.7, uWave, wd + seep * 1.1), smoothstep(0.0, 9.0, uWave), uCalm);
    vec3 dye = mix(aMid, bMid, wet1);
    float soak = 0.2 + 0.95 * smoothstep(1.0, 0.1, r + seep * 0.24), sumi = 0.0;
    // Drops that fell into the water. Each spreads ever more slowly, leaves a darker rim and dries up; every third one is ink.
    for (int i = 0; i < 3; i++) {
      float n = float(i), age = uTime * 0.018 + n * 0.3333, nr = floor(age), t = age - nr;
      vec2 at = (vec2(hash(vec2(nr, n + 1.7)), hash(vec2(nr, n + 5.3))) * 1.5 - 0.75) * uExtent;
      float size = 2.1 * pow(t, 0.4), d = length(p - at) * (1.0 + 0.34 * seep) + 0.03 * (small - 0.5);
      float rim = (d - size * 0.9) / (0.07 + 0.13 * t);
      float drop1 = (0.55 * smoothstep(size, size * 0.2, d) + 0.34 * exp(-rim * rim)) * smoothstep(0.0, 0.05, t) * pow(1.0 - t, 1.4);
      if (i == 0) sumi += drop1 * 0.7; else soak += drop1;
    }
    float fibre = noise(vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) * vec2(70.0, 7.0)) * (1.0 - smoothstep(0.012, 0.03, px));
    vec3 sheet = ${PAPER} * (0.95 + 0.05 * small + 0.05 * fibre);
    sheet *= exp(-(1.0 - dye) * soak * 1.75 - sumi * 1.5);
    // A line around the field, drawn by hand.
    float hand = 0.004 + 0.004 * mid1;
    sheet = mix(sheet, ${SOOT}, ink(r - 0.915, hand, pr) * 0.62);
    // A twig in one corner, two tones: what is further away is paler.
    {
      vec2 q = p - uExtent * vec2(-0.76, 0.52); float k = min(uExtent.x, uExtent.y) * 0.25, pale = 0.0, dark = 0.0;
      pale = max(leaf(q - vec2(0.1, -0.34) * k, 0.9, 1.0 * k, px), leaf(q - vec2(0.34, 0.1) * k, -0.5, 1.05 * k, px));
      dark = max(max(leaf(q, 0.25, 1.3 * k, px), leaf(q, 1.15, 1.1 * k, px)), max(leaf(q - vec2(0.05, 0.1) * k, -0.8, 1.15 * k, px), leaf(q + vec2(0.1, 0.0) * k, 2.0, 0.7 * k, px)));
      float bough = smoothstep(px, -px, abs(q.y - 0.5 * q.x - 0.08 * k * sin(q.x / k * 2.0)) - 0.016 * k) * step(-0.62 * k, q.x) * step(q.x, 0.15 * k);
      sheet = mix(sheet, ${SOOT}, 0.3 * pale); sheet = mix(sheet, ${SOOT}, (0.72 + 0.2 * mid1) * max(dark, bough));
    }
    // The ring under the arrows goes round with them, slowly.
    float a1 = fract((ang - uTurn * 0.2 + 2.3) / 6.28318);
    float brush = stroke((len - uRing) / (mix(0.55, 0.46, a1) + 0.05 * noise(vec2(a1 * 11.0, 2.0))), a1);
    // Wet ink bleeds a little into the paper on both sides.
    sheet *= 1.0 - 0.22 * smoothstep(0.95, 0.4, abs(len - uRing) + 0.16 * seep) * (1.0 - a1 * 0.7);
    sheet = mix(sheet, ${SOOT} * (1.0 + 1.6 * dye), brush * 0.97);
    float red = stamp((p - uExtent * vec2(0.76, 0.62)) / 0.27, mid1 * 0.5 + small * 0.5);
    sheet = mix(sheet, vec3(0.44, 0.014, 0.01), red * 0.96);
    tone = sheet * (0.82 + 0.3 * dot(tone, vec3(0.34)));
    rough = 0.95; slope *= 0.35; gloss = 0.0;
    em += lin * exp(-pow(abs(len - uRing) - 0.5, 2.0) * 60.0) * 0.03 * uGlowK;`;

/** The same table for the plain surface in surface.ts: no drops, no twig, one look at the noise. */
export const SHEET_PLAIN_HEAD = RING;
export const SHEET_PLAIN = /* glsl */ `
    float px = fwidth(p.x) + fwidth(p.y), seep = noise(p * 1.1 + 3.1) - 0.5;
    col = ${PAPER} * exp(-(1.0 - mid) * 1.75 * (0.2 + 0.95 * smoothstep(1.0, 0.1, r + seep * 0.5)));
    col = mix(col, ${SOOT}, line(r - 0.915, 0.005) * 0.62);
    float a1 = fract((ang - uTurn * 0.2 + 2.3) / 6.28318), s1 = (length(p) - uRing) / mix(0.57, 0.48, a1);
    #if DETAIL > 0
    float brush = stroke(s1, a1);
    #else
    float brush = smoothstep(1.02, 0.9, abs(s1)) * smoothstep(0.0, 0.02, a1) * smoothstep(0.985, 0.94, a1);
    #endif
    col = mix(col, ${SOOT}, brush * 0.95);
    col = mix(col, vec3(0.44, 0.014, 0.01), stamp((p - uExtent * vec2(0.76, 0.62)) / 0.27, 0.5) * 0.94);`;

/* ------------------------------------------------------------ the ground */

/** Things that stand on the paper: where, and how wide the wet patch under them is. See brushwork.ts. */
export const PATCHES = 4;
export const patches = { uPatchAt: { value: Array.from({ length: PATCHES }, () => new Vector2(0, 999)) } };
export function wetPaper(at: readonly Vector3[]): void {
  patches.uPatchAt.value.forEach((v, i) => (at[i] ? v.set(at[i].x, at[i].z) : v.set(0, 999)));
}

const GROUND_HEAD = /* glsl */ `
varying vec2 vAt; uniform vec2 uExtent; uniform vec3 aMid, bMid, uHaze; uniform float uFlow, uWave, uGlowK, uCalm; uniform vec2 uPatchAt[${PATCHES}];
${OUTLINE}
float kHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float kNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(kHash(i), kHash(i + vec2(1, 0)), f.x), mix(kHash(i + vec2(0, 1)), kHash(i + vec2(1, 1)), f.x), f.y);
}
/* The crest of one range: steep single peaks on a long back. */
float crest(float x, float n, float pace) {
  float a = kNoise(vec2(x * pace, n)), b = kNoise(vec2(x * pace * 2.7 + 4.0, n + 3.0));
  a = 1.0 - abs(2.0 * a - 1.0);
  return a * a * 0.72 + b * 0.2 + 0.08 * kNoise(vec2(x * pace * 11.0, n + 7.0));
}
/* One range. y: how far up the picture. Dark along its crest, and lost in the mist at its foot. */
float range1(vec2 q, float n, float pace, float foot, float high, float soft) {
  float under = foot + high * crest(q.x, n, pace) - q.y;
  return smoothstep(-soft, soft, under) * (0.72 * exp(-under * 2.1 / high) + 0.28 * exp(-under * 9.0 / high)) * smoothstep(foot - 0.2 * high, foot + 0.35 * high, q.y);
}`;

const GROUND = /* glsl */ `
float px = max(fwidth(vAt.x), fwidth(vAt.y)), away = rimOf(vAt / (uExtent + vec2(0.7))), air = max(away - 1.0, 0.0);
float big = kNoise(vAt * 0.23 + 2.7), mid = kNoise(vAt * 0.8 + 9.0);
// The painting begins behind the table, whatever its size.
vec2 q = vec2(vAt.x, -vAt.y - uExtent.y - 2.6);
float soft = max(px, 0.02), sumi = 0.0;
float mist = kNoise(vec2(vAt.x * 0.13 - uFlow * 0.016, vAt.y * 0.42 + uFlow * 0.006));
sumi += 0.42 * range1(q, 3.0, 0.15, 3.4, 6.2, soft * 2.0);
sumi += 0.75 * range1(q + vec2(7.0, 0.0), 11.0, 0.2, 2.0, 4.4, soft);
#ifdef FINE
{
  float near = range1(q + vec2(2.0, 0.0), 23.0, 0.17, 0.4, 3.3, soft);
  // The side of the brush, dragged down the slope.
  sumi += near * (0.9 + 0.9 * smoothstep(0.35, 0.75, kNoise(vec2(q.x * 5.0 + q.y * 2.0, q.y * 0.9))));
}
// Still water: single long strokes, and most of the paper left empty.
{
  vec2 g = vec2(vAt.x / 3.4, vAt.y * 1.15); float row = floor(g.y); g.x += kHash(vec2(row, 5.0)) * 3.0; float nr = floor(g.x), who = kHash(vec2(nr, row));
  float t = fract(g.x), at = 0.5 + 0.12 * sin(t * 5.0 + who * 6.0), wide = 0.05 * sin(3.1416 * t) * (0.4 + who);
  sumi += step(0.66, who) * smoothstep(wide + soft, wide - soft, abs(fract(g.y) - at)) * step(0.004, wide) * (0.3 + 0.45 * mid) * smoothstep(0.4, -1.5, q.y) * smoothstep(0.15, 0.5, air);
}
#endif
sumi *= 1.0 - 0.75 * smoothstep(0.45, 0.85, mist);
sumi += 0.2 * smoothstep(0.42, 0.85, big);
for (int i = 0; i < ${PATCHES}; i++) { vec2 d = vAt - uPatchAt[i]; float far = length(d * vec2(1.0, 1.25)) + (mid - 0.5) * 0.7; sumi += 0.55 * smoothstep(1.5, 0.3, far) + 0.22 * exp(-pow((far - 1.45) * 9.0, 2.0)); }
// What has run off the table stains the paper around it.
vec3 dye = mix(aMid, bMid, smoothstep(5.0, 9.0, uWave));
float stain = exp(-air * 2.6) * (0.55 + 0.9 * (mid - 0.3)) + 0.3 * exp(-pow((air - 0.34 - 0.3 * (big - 0.5)) * 11.0, 2.0));
vec3 ground = vec3(0.5, 0.465, 0.4) * (0.94 + 0.12 * mid) * exp(-sumi * vec3(1.55, 1.52, 1.42)) * exp(-(1.0 - dye) * max(stain, 0.0) * 0.75);
diffuseColor.rgb = ground * diffuse;`;

/** Paints the ground. Cheap presets leave out the nearest range and the strokes on the water. */
export function scroll(m: MeshStandardMaterial | MeshLambertMaterial, board: Board, kit: Kit): void {
  const { uniforms, plan } = kit;
  const fine = plan.detail > 0;
  // Without plants there are no wet patches either.
  if (!plan.props) wetPaper([]);
  m.color = new Color(board.floor!.tint).multiplyScalar(board.floor!.gain ?? 1);
  m.onBeforeCompile = (s) => {
    const { uExtent, uFlow, uWave, aMid, bMid } = uniforms;
    Object.assign(s.uniforms, { uHaze: { value: new Color(board.haze) }, uExtent, uFlow, uWave, aMid, bMid }, light, patches);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${fine ? '#define FINE' : ''}\n${GROUND_HEAD}`)
      .replace('#include <map_fragment>', GROUND)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.96;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <aomap_fragment>', '')
      .replace(
        '#include <opaque_fragment>',
        `// One soft light over the table. The paper grows darker towards its edges and never ends.
        outgoingLight *= max(exp(-pow(air * 0.42, 1.7)), 0.24) * (0.3 + 0.7 * smoothstep(0.86, 1.2, away));
        outgoingLight += uHaze * smoothstep(0.3, 2.0, air) * 0.12;
        outgoingLight *= 1.0 - 0.18 * uCalm;
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `scroll-${fine}`;
}
