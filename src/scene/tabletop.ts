import { BufferGeometry, CircleGeometry, Color, MeshPhysicalMaterial, MeshStandardMaterial, Vector4, type Texture } from 'three';
import type { Board, TopArt } from './boards';
import type { MaterialSet } from './textures';
import { wet } from './wet';

/**
 * The playing surface as a real material: wood, cloth, carbon or glass with inlays of metal and light, lit by the lamps of
 * the scene and reflecting its room. It listens to the same uniforms as the plain surface shader in surface.ts, so the
 * wave that repaints the table, the spotlight and the turning ring work on both.
 */

const ARTS: readonly TopArt[] = ['sun', 'grid', 'diamond', 'ice', 'facet', 'forge', 'blossom', 'circuit', 'rune', 'glass', 'desk'];

/** A unit disc; the shader stretches it to the ellipse of the table. */
export function topGeometry(): BufferGeometry {
  const g = new CircleGeometry(1, 96);
  g.rotateX(-Math.PI / 2);
  return g;
}

const HEAD = /* glsl */ `
uniform sampler2D tAlb, tNor, tArm;
#ifdef MAT
uniform sampler2D tAlb2, tNor2, tArm2;
#endif
#ifdef INLAY
uniform sampler2D tInlay;
#endif
#ifdef MIRROR
uniform sampler2D uMir; varying vec4 vMir;
#endif
uniform vec4 uTile, uFinish; uniform vec3 uTint, uTint2, uMetal; uniform float uDye, uGloss, uReach;
uniform float uTime, uFlow, uTurn, uRing, uWave, uPower, uDanger, uPulse, uGlowK, uCalm, uHdr;
uniform vec3 aEdge, aMid, aHot, aLine, bEdge, bMid, bHot, bLine;
uniform vec2 uOrigin, uExtent; uniform vec4 uSpot;
varying vec2 vP;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/* A line of half width w around distance d, both in table units. */
float ink(float d, float w, float px) { return 1.0 - smoothstep(w, w + px * 1.3, abs(d)); }
vec2 turned(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
#if ART == 6
/* Five notched petals: negative inside. */
float blossom(vec2 q, float size) {
  float k = abs(cos(atan(q.y, q.x) * 2.5));
  return length(q) - size * (0.5 + 0.5 * sqrt(k) - 0.16 * smoothstep(0.93, 1.0, k));
}
#endif
#if ART == 3 || ART == 4
/* Plates of broken ice, or cut stones: which one this is, how it is tilted, and how far its edge is. */
vec4 plates(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 best = vec2(0.0), at = vec2(0.0); float d = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = vec2(hash(i + g), hash(i + g + 7.3)) * 0.8 + 0.1, r = g + o - f;
    if (dot(r, r) < d) { d = dot(r, r); at = r; best = i + g; }
  }
  float e = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = vec2(x, y), o = vec2(hash(i + g), hash(i + g + 7.3)) * 0.8 + 0.1, r = g + o - f;
    if (dot(r - at, r - at) > 0.0001) e = min(e, dot(0.5 * (at + r), normalize(r - at)));
  }
  return vec4(hash(best), hash(best + 3.1) * 2.0 - 1.0, hash(best + 5.7) * 2.0 - 1.0, e);
}
#endif
#if ART == 10
uniform float uT;
/* Beads of water on glass, one per cell. They grow as more rain lands on them and run together at last. xy: tilt, z: water. */
vec3 beads(vec2 q, float n, float pace) {
  vec2 c = floor(q); float h = hash(c + n), age = uT * pace * (0.5 + h) + h * 9.0, t = fract(age); c += mod(floor(age), 61.0) * vec2(13.0, 7.0);
  vec2 at = (vec2(hash(c + n + 2.1), hash(c + n + 8.3)) - 0.5) * 0.42;
  float wide = (0.12 + 0.3 * hash(c + n + 4.4)) * pow(smoothstep(0.0, 0.5, t), 0.33) * (1.0 - smoothstep(0.96, 1.0, t));
  vec2 d = (fract(q) - 0.5 - at) / max(wide, 0.001);
  d *= 1.0 + 0.14 * sin(atan(d.y, d.x) * 3.0 + h * 30.0);
  float m = 1.0 - dot(d, d);
  return m > 0.0 ? vec3(d / sqrt(m + 0.22), smoothstep(0.0, 0.3, m)) : vec3(0.0);
}
/* Heavy ones crawl to the edge in jerks, wiping a path clean behind them. s runs along the edge, u across it. w: the path. */
vec4 runner(float s, float u, float n) {
  float c = floor(s), h = hash(vec2(c, n)), age = uT * (0.05 + 0.07 * h) + h * 11.0, t = fract(age); h = hash(vec2(c + mod(floor(age), 61.0) * 17.0, n));
  float to = smoothstep(0.35, 1.0, t + 0.05 * sin(t * 40.0 + h * 9.0) * (1.0 - t)) * 1.3 - 0.08;
  float x = fract(s) - 0.5 - (h - 0.5) * 0.5 - 0.05 * sin(u * 9.0 + h * 20.0);
  vec2 d = vec2(x * 2.6, (u - to) * 3.4) / (0.34 + 0.2 * h); float m = 1.0 - dot(d, d);
  float path = (1.0 - smoothstep(0.05, 0.12, abs(x))) * step(u, to) * smoothstep(0.35, 0.45, t);
  return vec4(m > 0.0 ? vec3(d / sqrt(m + 0.22), smoothstep(0.0, 0.3, m)) : vec3(0.0), path);
}
#endif
`;

/** What is laid into each surface. Works on `tone`, `metal`, `rough`, `slope`, `em` and `gloss`. */
const INLAYS: Record<TopArt, string> = {
  sun: `
    // A sunburst sewn from two shades of cloth, with gold wire along the rays and around them.
    float soft = px / max(len, 0.3) * 18.0;
    float field = smoothstep(0.3, 0.42, r) * (1.0 - smoothstep(0.868, 0.872, r));
    float wedge = smoothstep(-soft, soft, sin(ang * 18.0));
    tone *= 1.0 + (wedge - 0.5) * 0.3 * field;
    float fold = abs(sin(ang * 18.0)) / 18.0 * len;
    slope += normalize(p + 0.0001).yx * vec2(-1.0, 1.0) * sign(sin(ang * 36.0)) * (1.0 - smoothstep(0.0, 0.05, fold)) * 0.16 * field;
    float spike = abs(sin(ang * 9.0)) / 9.0 * len;
    metal = max(ink(r - 0.9, 0.006, pr), ink(r - 0.872, 0.0022, pr));
    metal = max(metal, (1.0 - smoothstep(0.0, px, spike - 0.026 * smoothstep(0.56, 0.86, r))) * step(0.56, r) * step(r, 0.872));`,
  diamond: `
    // The inlay of a private club: a scalloped line and a chain of diamonds.
    float petals = r * (1.0 + 0.03 * cos(ang * 24.0));
    float chain = (ang / 6.2832) * 40.0;
    float gem = abs(fract(chain) - 0.5) + abs(r - 0.885) * 11.0;
    metal = max(ink(petals - 0.8, 0.0028, pr), max(ink(r - 0.945, 0.004, pr), ink(r - 0.825, 0.003, pr)));
    metal = max(metal, 1.0 - smoothstep(0.4, 0.4 + pr * 18.0, gem));
    tone *= mix(1.0, 0.72, smoothstep(0.825, 0.83, r) * (1.0 - smoothstep(0.94, 0.945, r)));`,
  grid: `
    // Channels of light milled into the carbon, with pulses running along them.
    vec2 g = p * 0.95;
    vec2 gd = abs(fract(g + 0.5) - 0.5) / 0.95;
    float wire = max(ink(gd.x, 0.011, px), ink(gd.y, 0.011, px));
    float near = exp(-min(gd.x, gd.y) * 16.0);
    float run = 0.5 + 0.5 * sin(uTime * 1.6 - r * 9.0) * (1.0 - uCalm);
    float fade = exp(-r * 1.1);
    tone *= 1.0 - 0.5 * wire;
    em += lin * (wire * (0.35 + 0.9 * run) + near * 0.1) * fade * uGlowK + lin * wire * 0.08;
    tone += lin * smoothstep(0.86, 1.0, hash(floor(g + 0.5))) * 0.05 * uGlowK;
    float rim = ink(r - 0.93, 0.004, pr);
    em += lin * rim * (0.2 + 0.9 * uGlowK);`,
  forge: `
    // Molten channels between armour plates. They run hotter as a penalty grows.
    float spoke = abs(sin(ang * 6.0)) / 6.0 * len;
    float run = smoothstep(0.52, 0.6, r) * (1.0 - smoothstep(0.9, 0.93, r));
    float melt = max((1.0 - smoothstep(0.02, 0.03 + px, spoke)) * run, ink(r - 0.93, 0.008, pr));
    melt = max(melt, ink(r - 0.54, 0.005, pr));
    float heat = 0.55 + 0.45 * noise(vec2(ang * 9.0, r * 14.0 - uFlow * 0.7));
    tone *= 1.0 - 0.8 * melt;
    em += mix(lin, vec3(1.0, 0.42, 0.1), 0.35) * melt * heat * (0.18 + (1.1 + uDanger) * uGlowK);
    em += lin * exp(-spoke * 9.0) * run * 0.06 * uGlowK;`,
  ice: `
    // Plates of ice, each a little off level, over deep cold water.
    vec4 cut = plates(p * 0.62);
    slope += cut.yz * 0.07;
    float seam = 1.0 - smoothstep(0.0, 0.03 + px, cut.w);
    float frost = noise(p * 5.0) * noise(p * 19.0);
    tone *= 0.72 + 0.3 * cut.x + 0.3 * frost;
    tone = mix(tone, vec3(0.92, 0.97, 1.0), seam * 0.55);
    rough += frost * 0.34 + seam * 0.3;
    metal = ink(r - 0.93, 0.005, pr);
    gloss *= 1.0 - frost;`,
  facet: `
    // Cut stones set edge to edge with brass between them.
    vec4 cut = plates(p * 0.8);
    slope += cut.yz * 0.11;
    tone *= 0.62 + 0.62 * cut.x;
    tone += hot * smoothstep(0.7, 1.0, cut.x) * 0.16;
    metal = max(1.0 - smoothstep(0.012, 0.014 + px * 0.8, cut.w), ink(r - 0.93, 0.006, pr));`,
  blossom: `
    // Lacquer with blossoms of mother-of-pearl along the rim, gold wire, and waves in gold dust.
    vec2 wv = p * vec2(1.1, 2.2);
    float row = floor(wv.y), best = 9.0;
    for (int i = 0; i < 2; i++) {
      float k = row + float(i);
      float d = length(vec2(fract(wv.x + 0.5 * mod(k, 2.0)) - 0.5, (wv.y - k) * 0.5));
      if (d < 0.56 && best > 8.0) best = d;
    }
    float dust = best > 8.0 ? 0.0 : 1.0 - smoothstep(0.03, 0.03 + px * 4.0, abs(fract(best * 5.4) - 0.5));
    metal = dust * 0.4 * smoothstep(0.95, 0.955, r);
    float turns = (ang / 6.2832 + 0.5) * 14.0, id = floor(turns), b = (id + 0.5) / 14.0 * 6.2832 - 3.14159;
    float size = 0.25 + 0.14 * hash(vec2(id, 4.0));
    vec2 bq = turned(p - vec2(cos(b), sin(b)) * uExtent * (0.85 + 0.03 * sin(id * 2.3)), id * 1.7);
    float bl = blossom(bq, size), fill = 1.0 - smoothstep(-px, px, bl);
    float heart = 1.0 - smoothstep(size * 0.15, size * 0.15 + px, length(bq));
    tone = mix(tone, mix(vec3(0.95, 0.36, 0.5), vec3(1.0, 0.8, 0.82), smoothstep(size, 0.0, length(bq))), fill);
    rough = mix(rough, 0.24, fill);
    metal = max(metal * (1.0 - fill), max(ink(bl, 0.011, px), heart));
    metal = max(metal, (ink(r - 0.95, 0.004, pr) + ink(r - 0.73, 0.0022, pr)) * (1.0 - fill));`,
  circuit: `
    // The circuit is etched into the carbon and lit from below. It turns against the arrows.
    vec2 q = turned(p, -uTurn * 0.35) / uReach * 0.78;
    float etch = texture2D(tInlay, q * 0.5 + 0.5).r * step(length(q), 0.8);
    float middle = 0.2 + 0.8 * smoothstep(uRing * 0.75, uRing * 1.3, len);
    tone *= 1.0 - 0.6 * etch;
    float scan = 0.55 + 0.45 * sin(ang * 3.0 + uTime * 1.2 * (1.0 - uCalm)) ;
    vec3 neon = mix(lin, vec3(1.0, 0.25, 0.75), 0.35 * smoothstep(0.5, -0.8, p.y / uExtent.y));
    em += neon * etch * middle * (0.1 + (0.35 + 0.65 * scan) * uGlowK);
    float rim = ink(r - 0.94, 0.005, pr);
    em += neon * rim * (0.2 + 1.0 * uGlowK);`,
  rune: `
    // The ring of runes is burnt into the wood. Carved gold without glow, embers with it.
    vec2 q = turned(p, uTurn * 0.5) / uReach * 0.78;
    float carve = texture2D(tInlay, q * 0.5 + 0.5).r * step(length(q), 0.8);
    float around = textureLod(tInlay, q * 0.5 + 0.5, 4.0).r * step(length(q), 0.8);
    float middle = 0.16 + 0.84 * smoothstep(uRing * 0.8, uRing * 1.35, len);
    tone *= 1.0 - 0.5 * around * middle;
    float gilt = carve * middle * (1.0 - 0.8 * uGlowK);
    metal = max(gilt, max(ink(r - 0.955, 0.006, pr), ink(r - 0.93, 0.002, pr)));
    float breath = 0.7 + 0.3 * sin(uTime * 1.3 + ang * 2.0) * (1.0 - uCalm);
    vec3 fire = mix(vec3(1.0, 0.4, 0.08), lin, 0.2);
    em += fire * (carve * 0.95 + around * 0.045) * middle * breath * uGlowK;`,
  glass: `
    // A frame of hull plates around a pane; what is seen through it is really down there.
    float pane = 1.0 - smoothstep(0.74, 0.74 + pr, r);
    float spoke = abs(sin(ang * 6.0)) / 6.0 * len;
    float bars = (1.0 - smoothstep(0.03, 0.03 + px, spoke)) * step(0.74, r);
    tone = mix(tone * (1.0 - 0.45 * bars), mood * 0.5, pane);
    slope *= 1.0 - pane;
    rough = mix(rough, 0.06, pane);
    metalness = mix(metalness, 0.0, pane);
    see = mix(1.0, 0.34 + 0.3 * smoothstep(0.35, 0.0, r), pane);
    metal = max(ink(r - 0.745, 0.006, pr), ink(r - 0.95, 0.003, pr));
    float holo = ink(r - 0.6, 0.0016, pr) + ink(r - 0.69, 0.001, pr) + ink(abs(sin(ang * 24.0)) / 24.0 * len, 0.006, px) * step(0.6, r) * step(r, 0.625);
    holo += ink(abs(sin(ang * 60.0 + uTurn * 6.0)) / 60.0 * len, 0.005, px) * step(0.665, r) * step(r, 0.69);
    em += lin * holo * pane * (0.12 + 0.6 * uGlowK) + lin * ink(r - 0.765, 0.003, pr) * (0.1 + 1.1 * uGlowK);`,
  desk: `
    // Felt in the middle, walnut around it, and along the edge a strip of glass that the rain reaches. Under the awning it stays drier.
    float felt = 1.0 - smoothstep(0.7, 0.7 + pr * 1.5, r);
    float glass = smoothstep(0.86, 0.86 + pr * 1.5, r);
    float seam = ink(r - 0.68, 0.0016, pr) * step(0.45, abs(fract(ang * 34.0) - 0.5) * 2.0);
    slope += normalize(p / uExtent + 0.0001) * (smoothstep(0.685, 0.7, r) - smoothstep(0.7, 0.705, r)) * 0.8;
    tone = mix(tone, tone * 0.55 + warm * 0.1, seam * felt);
    tone *= 1.0 - 0.4 * exp(-abs(r - 0.707) * 90.0) * (1.0 - felt);
    float open = 0.25 + 0.75 * smoothstep(0.55, -0.35, p.y / uExtent.y);
    vec2 outward = normalize(p / (uExtent * uExtent) + 0.00001), along = vec2(-outward.y, outward.x);
    float u = (r - 0.86) / 0.14;
    vec4 run = runner(ang * 9.0, u, 3.0);
    vec3 big = beads(p * 5.2, 1.0, 0.045), small = beads(p * 12.5 + 3.7, 30.0, 0.09), tiny = beads(p * 27.0 + 8.1, 57.0, 0.14) * (1.0 - smoothstep(0.01, 0.018, px));
    vec3 bead = big.z > 0.0 ? big : small.z > 0.0 ? small * step(0.3, hash(floor(p * 12.5 + 3.7))) : tiny * step(0.45, hash(floor(p * 27.0 + 8.1)));
    bead *= (1.0 - 0.9 * run.w) * step(hash(floor(p * 5.2) + 0.7), open + 0.2);
    if (run.z > 0.0) bead = vec3(along * run.x + outward * run.y, run.z);
    bead *= glass;
    tone = mix(tone, vec3(0.02, 0.032, 0.045), glass);
    // A bead is a lens: dark towards the lamp, bright on the far side of it.
    tone += (vec3(0.05, 0.07, 0.09) + warm * 0.07 * uGlowK) * max(dot(bead.xy, vec2(0.6, 0.75)), 0.0) * bead.z;
    rough = mix(rough, 0.05, glass);
    slope = mix(slope, bead.xy * 0.62 * bead.z, glass);
    gloss = mix(mix(gloss, 0.02, felt), 1.0, glass);
    metal = ink(r - 0.86, 0.003, pr);`,
};

const BODY = (art: TopArt): string => /* glsl */ `
vec2 p = vP; float len = length(p); float r = length(p / uExtent); float ang = atan(p.y, p.x);
float px = fwidth(p.x) + fwidth(p.y); float pr = fwidth(r);

// The new colour rides outwards on a wavefront. In Eye-Comfort the whole table changes together instead.
float wd = length(p - uOrigin);
float w = mix(1.0 - smoothstep(uWave - 0.35, uWave + 0.02, wd), smoothstep(0.0, 9.0, uWave), uCalm);
vec3 edge = mix(aEdge, bEdge, w), mid = mix(aMid, bMid, w), hot = mix(aHot, bHot, w), lin = mix(aLine, bLine, w);
hot = mix(mix(mid, hot, 0.4), hot, uGlowK);
vec3 mood = mix(mix(mid, hot, 0.62), mid, smoothstep(0.02, 0.6, r));
mood = mix(mood, edge, smoothstep(0.62, 1.5, r));

vec2 st = p * uTile.x;
vec3 tone = texture2D(tAlb, st).rgb * uTint;
vec3 arm = texture2D(tArm, st).rgb;
vec2 slope = (texture2D(tNor, st).xy * 2.0 - 1.0) * uFinish.x;
#ifdef MAT
{
  vec2 s2 = p * uTile.y; float in2 = 1.0 - smoothstep(0.7, 0.7 + pr * 1.5, r);
  tone = mix(tone, texture2D(tAlb2, s2).rgb * uTint2, in2);
  arm = mix(arm, texture2D(tArm2, s2).rgb, in2);
  slope = mix(slope, (texture2D(tNor2, s2).xy * 2.0 - 1.0) * uFinish.z, in2);
}
#endif
// Dyed cloth takes the colour in play whole, wood and carbon only its hue.
#ifdef DYED
tone *= mood;
#else
tone *= mix(vec3(1.0), mood / (dot(mood, vec3(0.3, 0.59, 0.11)) + 0.04), uDye) * mix(1.0, 1.25 - 0.55 * r, 0.6);
#endif
float rough = arm.g + uFinish.y, metalness = arm.b, metal = 0.0, gloss = uGloss, see = 1.0;
vec3 em = vec3(0.0); vec3 warm = vec3(1.0, 0.66, 0.36);
${INLAYS[art]}

// The channel the arrows run in: a step down, a polished floor and a thread of light on both walls.
{
  float d = abs(len - uRing), wall = 0.41;
  float in1 = 1.0 - smoothstep(wall, wall + px, d), lip = d - wall;
  tone *= 1.0 - (0.34 + 0.4 * exp(-max(-lip, 0.0) * 14.0)) * in1;
  slope += p / max(len, 0.01) * sign(len - uRing) * -0.9 * (1.0 - smoothstep(0.0, 0.035, abs(lip)));
  rough = mix(rough, max(0.22, rough * 0.7), in1);
  metal = max(metal, ink(lip - 0.018, 0.012, px));
  em += lin * exp(-abs(lip + 0.03) * 60.0) * (0.05 + 0.5 * uGlowK) * (1.0 + 1.6 * uDanger);
}
metal = clamp(metal, 0.0, 1.0);
tone = mix(tone, mix(uMetal, uMetal * (lin * 0.7 + 0.45), 0.35), metal);
rough = mix(rough, 0.24, metal);
metalness = mix(metalness, 1.0, metal);
see = max(see, metal);

// Light that glides to whoever is on turn, and the well of light under the piles.
float sp = exp(-dot(p - uSpot.xy, p - uSpot.xy) / max(uSpot.z, 0.01)) * uSpot.w;
em += tone * (hot * 0.6 + lin * 0.5 + 0.12) * sp * 1.3 * (0.25 + 0.75 * uGlowK) / uHdr;
em += tone * hot * exp(-r * r * 7.0) * 0.32 * uGlowK / uHdr;
// The wavefront.
float flashy = uGlowK * (1.0 - uCalm);
float front = exp(-abs(wd - uWave) * (uPower > 0.6 ? 2.2 : 3.6)) * uPower * (1.0 - smoothstep(6.0, 13.0, uWave));
em += (bHot * 0.4 + bLine * 0.6) * (0.25 + 0.75 * metal + tone) * front * flashy * 0.55;
// A growing penalty reddens the rim. Steady on purpose: a pulse here would cover the whole screen.
em += tone * vec3(1.0, 0.14, 0.05) * uDanger * smoothstep(0.35, 1.0, r) * 0.5 * uGlowK / uHdr;
em *= uHdr * (1.0 - 0.35 * uCalm);
em *= 1.0 + uPulse * 0.4 * exp(-r * 2.0) * flashy;
diffuseColor.rgb = tone;
diffuseColor.a = see;`;

/** Everything that differs between tables; the uniforms of the moving parts are shared with the plain surface. */
export interface TopLook {
  board: Board;
  set: MaterialSet;
  mat: MaterialSet | null;
  inlay: Texture | null;
  room: Texture | null;
}

export type TopMaterial = MeshPhysicalMaterial | MeshStandardMaterial;

export function topMaterial(look: TopLook, shared: Record<string, { value: unknown }>, mirror: boolean, coat: boolean): TopMaterial {
  const { board, set, mat, inlay } = look;
  const { top } = board;
  const lacquer = coat && !!top.coat;
  const seen = board.art === 'glass';
  const common = { roughness: 1, metalness: 1, envMap: look.room, envMapIntensity: top.env ?? 1, transparent: seen, fog: false };
  const m = lacquer ? new MeshPhysicalMaterial({ ...common, clearcoat: top.coat!, clearcoatRoughness: 0.16 }) : new MeshStandardMaterial(common);
  m.defines = { ...m.defines, ART: ARTS.indexOf(board.art), ...(top.dye >= 1 && { DYED: '' }), ...(mat && { MAT: '' }), ...(inlay && { INLAY: '' }), ...(mirror && { MIRROR: '' }) };
  const tint = (c: string, gain = 1): Color => new Color(c).multiplyScalar(gain);
  const own: Record<string, { value: unknown }> = {
    tAlb: { value: set.albedo },
    tNor: { value: set.normal },
    tArm: { value: set.arm },
    tAlb2: { value: mat?.albedo ?? null },
    tNor2: { value: mat?.normal ?? null },
    tArm2: { value: mat?.arm ?? null },
    tInlay: { value: inlay },
    uTile: { value: new Vector4(1 / top.tile, 1 / (board.mat?.tile ?? 1), 0, 0) },
    uFinish: { value: new Vector4(top.bump ?? 1, top.rough ?? 0, board.mat?.bump ?? 1, 0) },
    uTint: { value: tint(top.tint, top.gain) },
    uTint2: { value: tint(board.mat?.tint ?? '#ffffff', board.mat?.gain) },
    uMetal: { value: new Color(board.trim.color) },
    uDye: { value: top.dye },
    uGloss: { value: top.gloss },
    uT: wet.uT,
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, own);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec2 uExtent; varying vec2 vP;\n#ifdef MIRROR\nuniform mat4 uTex; varying vec4 vMir;\n#endif`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position.x * uExtent.x, 0.0, position.z * uExtent.y);
        vP = transformed.xz;
        #ifdef MIRROR
        vMir = uTex * vec4(transformed, 1.0);
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <map_fragment>', BODY(board.art))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough + 0.14 * uCalm, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(metalness, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * normalize(vec3(slope.x, 1.0, slope.y)));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += em;')
      .replace(
        '#include <aomap_fragment>',
        `float shade = arm.r * (1.0 - 0.6 * smoothstep(0.93, 1.0, r));
        reflectedLight.indirectDiffuse *= shade; reflectedLight.indirectSpecular *= shade; reflectedLight.directDiffuse *= 0.55 + 0.45 * shade;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#ifdef MIRROR
        // The mirror image, bent by the relief. Premultiplied by its own fade.
        vec4 m = texture2DProj(uMir, vMir + vec4(slope * 0.02 * vMir.w, 0.0, 0.0));
        float fres = clamp(gloss * uGlowK, 0.0, 1.0) * (0.62 + 0.38 * smoothstep(0.75, 0.05, rough)) * 0.8;
        outgoingLight = outgoingLight * (1.0 - m.a * fres) + m.rgb * fres;
        #endif
        // Eye-Comfort: dimmer, a little greyer, and the brighter a spot is the more it gives up.
        float lum = dot(outgoingLight, vec3(0.3, 0.59, 0.11));
        outgoingLight = mix(outgoingLight, mix(vec3(lum), outgoingLight, 0.88) * 0.8 / (1.0 + 0.8 * max(lum - 0.14, 0.0)), uCalm);
        #include <opaque_fragment>`,
      );
  };
  // The art is part of the source, and the source is what three.js tells programs apart by.
  m.customProgramCacheKey = () => `top-${board.art}`;
  return m;
}
