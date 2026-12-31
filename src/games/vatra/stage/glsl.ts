import { STAIN_HUE, STAIN_UV } from './stains';
import { AIR_HEAD, FOGGED } from '../rendering/atmosphere';
import { LAY, SHADE, STRUCT } from '../rendering/surface';
import { MAGMA } from './glsl-liquid';
import { SEEN } from './glsl-seen';
import { BENEATH, BITTEN, BREAK, RELIEF, SIGHT } from './glsl-sight';
import type { Code } from '../rendering/pbrMaterials';

/** What all pictures of the realm share: the light of the place, the few lamps that move, fog, and how it all becomes a colour. */

export const NOISE = /* glsl */ `
/** Dice thrown once, for 32 cells to each side. Asking a picture is far cheaper than reckoning eight of them, and shaders are ready sooner. */
uniform highp sampler3D uGrain;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return textureLod(uGrain, (i + f + 0.5) / 32.0, 0.0).r;
}
float dither(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }
`;

export const TONE = /* glsl */ `
/** The last touch of a land: what is dark is lifted by the first, everything is multiplied by the second. */
uniform vec3 uLifted, uGain;
/** How much colour is left, and how long the eye stays open. */
uniform float uColour, uExpose;
/** The curve of film: bright things lose their colour slowly, nothing turns white all at once, and dark stone keeps its drawing. */
vec3 tone(vec3 c) {
  c *= 1.85 * uGain * uExpose;
  float grey = dot(c, vec3(0.3, 0.56, 0.14));
  // What is dark is lifted, but not the dark itself.
  c = max(mix(vec3(grey), c, uColour), 0.0) + uLifted * smoothstep(0.012, 0.035, grey);
  // A little less contrast at the bottom than film has.
  c *= 1.0 + 0.34 * exp(-14.0 * dot(c, vec3(0.3, 0.56, 0.14)));
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  c = clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;

/** Rain, puddles and wet walls. Needs `noise`, `hash`, uTime, uWet, uAir and ZONE. */
export const DAMP = /* glsl */ `
/** How much of the sky is over a point: what a storm brings only gets where that is. Set it before damp(). */
float BARE = 1.0;
/** Whether there is no vault over each of the two lands. In halls BARE is 1 as well: it is about light, and they have a light of their own. */
uniform vec2 uRoofless;
/** Rings of drops on standing water. */
vec2 rings(vec2 q) {
  vec2 sum = vec2(0.0);
  for (int l = 0; l < 2; l++) {
    q = q * 1.7 + 3.7;
    vec2 i = floor(q), f = fract(q) - 0.5;
    float h = hash(vec3(i, float(l) + 1.0)), t = fract(uTime * 1.1 + h * 7.0), r0 = t * 0.4;
    vec2 d = f - (vec2(fract(h * 13.7), fract(h * 31.3)) - 0.5) * 0.3;
    float r = length(d) + 1e-4;
    sum += d / r * sin((r - r0) * 70.0) * smoothstep(0.07, 0.0, abs(r - r0)) * (1.0 - t);
  }
  return sum;
}
/** How wet it is there, how much of it stands under water that is level, and the slope of the rings on that. */
vec4 damp(vec3 p, vec3 N) {
  float z = max(ZONE, 0.0), much = mix(uWet.x, uWet.y, z), rain = mix(uWet.z, uWet.w, z);
  // What a storm adds: whole steps of uAir.w say how hard it rains, what is left of it how much the ground has soaked up.
  if (uAir.w > 0.0) {
    float under = smoothstep(0.3, 0.75, BARE) * mix(uRoofless.x, uRoofless.y, z);
    much = max(much, fract(uAir.w) * 0.86 * under);
    rain = max(rain, floor(uAir.w) / 64.0 * under);
  }
  if (much < 0.01) return vec4(0.0);
  float level = smoothstep(0.7, 0.97, N.y), n = noise(vec3(p.xz * 0.31, 7.0)) * 0.62 + noise(vec3(p.xz * 1.07, 2.0)) * 0.28 + noise(vec3(p.xz * 3.7, 5.0)) * 0.1;
  float pool = level * smoothstep(0.93 - much * 0.5, 1.0 - much * 0.5, n);
  float run = smoothstep(0.5, 0.78, noise(vec3(p.x * 0.55, p.y * 0.14, p.z * 0.55) + 3.7));
  float wet = much * mix(run * 0.8, smoothstep(0.62 - much * 0.6, 0.95 - much * 0.6, n), level);
  vec2 ring = pool > 0.3 && rain > 0.01 ? rings(p.xz * 2.2) * rain * 0.22 : vec2(0.0);
  return vec4(clamp(max(wet, pool), 0.0, 1.0), pool, ring);
}
`;

export const WORLD = /* glsl */ `
uniform float uTime, uIso, uWorld;
/** From above: how far everything beyond the walls has sunk into the dark, and how much of what hangs over heads is left. One line of the hatch, in dots. */
uniform float uIsoMaskWeight, uCutawayAlpha, uHatch;
/** The colour of that dark. */
uniform vec3 uVoid;
uniform vec3 uEye, uHero;
/** Less of a leaf or of a cloth than this in one dot of the screen is nothing. High where edges are not smoothed by the card. */
uniform float uCrisp;
/** Two of each: the land one is in, and the one in front of it. What comes from above and from below, and the sun or the moon. */
uniform vec3 uSky[2], uEarth[2], uSide[2], uSunWay[2], uSunHue[2];
/** How wet each of them is, and how much it rains there. */
uniform vec4 uWet;
/** The colour of the air far away, in both lands. w: how near it is. Then how far one has gone from one to the other. */
uniform vec4 uDark[2];
uniform float uMix;
/** From where on the air is thick, how it thickens, and whether there is a sky anywhere. w: what a storm has brought, see damp(). */
uniform vec4 uAir;
/** Light that is left on the ground: x, z, its radius, and how dark it is outside of it. */
uniform vec4 uSafe;
/** A layer of fog on the ground: its colour and how much. Then where the ground is, and how high it reaches. */
uniform vec4 uMist;
uniform vec2 uMistAt;
/** The air shines around the sun. */
uniform vec3 uGlare, uGlareWay;
${AIR_HEAD}uniform sampler2D uLight;
/** First sheet: where most of that comes from, and how much of it. Second: the light of the lamps once more, after it has been to the ground and the walls. Third: the same as uLight, one picture less for whoever reads many. */
uniform highp sampler2DArray uWays;
#if DETAIL > 1
/** What lies around a land, one layer for each, blurred more from level to level. x, y: the layers of the two lands, z: the last level, w: how strong. */
uniform highp sampler2DArray uEnv;
uniform vec4 uEnvK;
/** Grain of stone: slopes, holes, how rough. */
uniform sampler2D uFine;
#endif
/** How high the shadow of a hill or a house reaches, how much of the sun leaves take away, which land it is, how much sky one sees. */
uniform sampler2D uPlace;
uniform vec4 uField;
uniform vec4 uLampAt[LAMPS], uLampC[LAMPS];
#ifdef SHADOWS
uniform highp sampler2DShadow uShade;
uniform mat4 uShadeM;
/** The one picture of shadows belongs to the lamp of the hero in halls (x), and to the sun under the sky (y). */
uniform vec2 uShadeK;
/** How soft its edges are, as a part of its width, and the part of the picture that is used. */
uniform vec2 uShadeS;
uniform float uShadeR;
#ifdef FIRES
/** The strongest fire near the hero, w: how much one sees of its shadows. Then its power, one over the squares of its reach and of where it fades. */
uniform vec4 uFireAt, uFireK;
#endif
#endif
${NOISE}
#ifdef DIRECT
${TONE}
#endif

/** Which land the last point that was lit belongs to, 0 or 1. */
float ZONE = -1.0;
${RELIEF}${SIGHT}${BREAK}${BENEATH}${BITTEN}#ifdef SHADOWS
/** How much light gets there. y: 1 in the middle of the picture, 0 at its edge. */
vec2 shaded(vec3 p, vec3 N) {
  vec4 q = uShadeM * vec4(p + N * 0.05, 1.0);
  if (q.w <= 0.0) return vec2(1.0, 0.0);
  vec3 s = q.xyz / q.w;
  if (any(lessThan(s.xy, vec2(0.003))) || any(greaterThan(s.xy, vec2(0.997)))) return vec2(1.0, 0.0);
  vec2 e = abs(s.xy - 0.5);
  float edge = smoothstep(0.497, 0.42, max(e.x, e.y)), a = dither(gl_FragCoord.xy) * 6.283, sum = 0.0;
  s.z -= uShadeS.y;
  // Four looks far apart. Where they agree there is no edge, and that is nearly everywhere.
  for (int i = 0; i < 4; i++) {
    float b = a + float(i) * 1.5708;
    sum += texture(uShade, vec3((s.xy + vec2(cos(b), sin(b)) * uShadeS.x) * uShadeR, s.z));
  }
  if (sum < 0.02 || sum > 3.98) return vec2(sum * 0.25, edge);
  for (int i = 0; i < SHADOWS; i++) {
    float b = a + float(i) * 2.39996, r = sqrt((float(i) + 0.5) / float(SHADOWS));
    sum += texture(uShade, vec3((s.xy + vec2(cos(b), sin(b)) * uShadeS.x * r) * uShadeR, s.z));
  }
  return vec2(sum / float(SHADOWS + 4), edge);
}
#ifdef FIRES
/** x: how much of the light of the lamps that stand still comes from the strongest fire. y: how much of that gets here. A: all of it, ground: the height of the floor. */
vec2 torched(vec3 p, vec3 G, vec3 A, float ground) {
  if (uFireAt.w <= 0.0) return vec2(0.0, 1.0);
  vec3 v = p + G * 0.07 - uFireAt.xyz;
  float e = dot(v.xz, v.xz) + (uFireAt.y - ground - 1.0) * (uFireAt.y - ground - 1.0), k = 1.0 - e * e * uFireK.y * uFireK.y;
  if (k <= 0.0) return vec2(0.0, 1.0);
  float part = clamp(uFireK.x * k * k / (1.0 + e * uFireK.z) / (dot(A, vec3(0.2126, 0.7152, 0.0722)) + 1e-3), 0.0, 1.0) * uFireAt.w;
  // Four pictures, one to each side.
  bool x = abs(v.x) > abs(v.z);
  float d = x ? abs(v.x) : abs(v.z), i = x ? (v.x > 0.0 ? 0.0 : 1.0) : (v.z > 0.0 ? 2.0 : 3.0);
  vec2 q = vec2(x ? sign(v.x) * v.z : -sign(v.z) * v.x, v.y) / d;
  if (part < 0.02 || abs(q.y) > 0.98 || d < 0.6 || d > 15.5) return vec2(part, 1.0);
  const float n = 0.55, f = 16.0;
  float z = 0.5 + 0.5 * ((f + n) / (f - n) - 2.0 * f * n / ((f - n) * (d - 0.03 - d * 0.012))), a = dither(gl_FragCoord.xy + 7.0) * 6.283, sum = 0.0;
  // A flame is as wide as a hand is long: edges are soft, more so far away from what throws them.
  float wide = 0.05 + 0.10 * smoothstep(2.0, 9.0, d) ;
  vec2 to = vec2(0.5 + mod(i, 2.0) * 0.25, floor(i * 0.5) * 0.25);
  for (int s = 0; s < 8; s++) {
    float b = a + float(s) * 2.39996, r = sqrt((float(s) + 0.5) / 8.0);
    vec2 t = clamp((q + vec2(cos(b), sin(b)) * r * wide / max(d * 0.4, 1.0)) * 0.5 + 0.5, 0.003, 0.997);
    sum += texture(uShade, vec3(to + t * 0.25, z));
  }
  return vec2(part, mix(1.0, sum / 8.0, smoothstep(0.98, 0.8, abs(q.y))));
}
#endif
#endif
#if DETAIL > 0
${DAMP}#endif
#ifdef MAGMA
${MAGMA}
#endif
${STRUCT}
${SHADE}
${LAY}

/** Nothing, with the grain of old stone in it. It lies still in the world, only a breath goes over it. */
vec3 abyss(vec2 xz) {
  float n = noise(vec3(xz * 23.0, 1.0)) * 0.55 + noise(vec3(xz.yx * 9.0, 4.0)) * 0.45, broad = noise(vec3(xz * 0.21, uTime * 0.05));
  return uVoid * (0.42 + 0.72 * n + 1.5 * smoothstep(0.72, 0.95, n) + 0.5 * broad);
}
/** The same where nothing is seen from above. It is one floor of dark, whatever stands there: on a wall it would run down in stripes. */
vec3 night(vec3 p) { return abyss(p.xz + (p.xz - uEye.xz) * clamp((p.y - uHero.y) / max(uEye.y - p.y, 1.0), -0.5, 2.0)); }
/** So many metres behind a wall the point at hand is still seen, because it stands high. Whoever has a height sets it before the fog. */
float LOFT = 0.0;

${FOGGED}
/** The finished point. Alpha: how much of it is light from everywhere, for those who darken corners later on. */
vec4 done(vec3 c) {
  #ifdef DIRECT
  return vec4(tone(c), 1.0);
  #else
  return vec4(clamp(c, 0.0, 60.0), clamp(DIM / max(lumen(c), 1e-5), 0.0, 1.0));
  #endif
}

/** Whether a point is left out when k of a thing has to give way (0 none of it, 1 all): first in fine slanting lines, like in an engraving, then in between them. */
bool hatched(float k) {
  if (k <= 0.0) return false;
  float line = abs(fract((gl_FragCoord.x + gl_FragCoord.y) * uHatch) - 0.5) * 2.0;
  return k > line * 0.74 + dither(gl_FragCoord.xy) * 0.24 + 0.01;
}
/** What an eye that has come into a stone would have right before it: the inner side of that very stone. It gives way, and one looks out as if nothing were there. */
bool within(vec3 p) {
  return uIso < 0.5 && hatched(smoothstep(0.9, 0.45, length(p - uEye)));
}
/** How much of the light from everywhere reaches the back of a shell. */
const float BEHIND = 0.62;
`;

/* ------------------------------------------------------------ stone */

/** Rock is never straight: every point of the world is pushed a little, always the same way, so that neighbours fit together. */
export const JAG = /* glsl */ `
vec3 jag(vec3 p) {
  vec3 a = vec3(sin(p.x * 0.83 + p.z * 0.61 + 1.4 * sin(p.y * 0.71 + p.z * 0.37)), 0.62 * sin(p.x * 0.57 - p.z * 0.74 + 1.2 * sin(p.x * 0.23 + 2.0)), sin(p.z * 0.89 - p.x * 0.53 + 1.3 * sin(p.y * 0.66 - p.x * 0.41 + 1.0)));
  vec3 b = vec3(sin(p.y * 2.3 + p.z * 1.9 + a.x * 2.0), sin(p.x * 2.1 + p.z * 1.7 + a.z), sin(p.x * 2.4 - p.y * 1.8 + a.y * 2.0));
  return a * 0.62 + b * 0.24;
}
`;

export const STONE: Code = {
  asks: ['CAPPED', 'TOPS', 'HOUSE', 'HOLLOW', 'PALE', 'PANEL', 'GEM', 'GILLS', 'CEILING', 'STAYS', 'OCC', 'BAKED', 'METAL', 'VARIED', 'COVER', 'SQUASH', 'SPIN', 'SHAPES', 'FLAGS', 'GLASS'],
  vertex: /* glsl */ `
attribute float aMat;
attribute vec4 iMore, iEdge;
/** Not every shape has these two: then nobody asks for them (IS_OCC, IS_BAKED). */
attribute vec2 aOcc;
varying vec2 vOcc;
varying vec2 vKit;
varying mat3 vTurn;
/** For IS_SHAPES. */
attribute float aShape;
uniform float uIso, uWorld;
${RELIEF}
varying vec3 vPos, vNor, vAt;
varying float vMat;
/** 1 when it stands in the open by itself. */
varying float vFree;
varying vec4 vMore, vEdge;
${JAG}
#ifdef BANK
/** The four corners of a piece of ground: how high, how high seen from above, how uneven. */
vec3 over(vec2 q) {
  vec2 t = q / 4.0 + 0.5;
  vec4 high = mix(iEdge, instanceMatrix[0], uIso), jagged = instanceMatrix[1];
  vec3 p = vec3(instanceMatrix[3].x + q.x, mix(mix(high.x, high.y, t.x), mix(high.z, high.w, t.x), t.y), instanceMatrix[3].z + q.y);
  return p + jag(p) * mix(mix(jagged.x, jagged.y, t.x), mix(jagged.z, jagged.w, t.x), t.y);
}
#endif
void main() {
  vec3 q = position, n = normal;
  float mat = aMat;
  // Pieces that reach up to a vault keep their feet as they are, and only what is above grows.
  #ifdef TALL
  float grow = (iMore.x - 3.0) / 6.0;
  if (q.y > 3.0) q.y = 3.0 + (q.y - 3.0) * grow;
  #endif
  if (IS_SPIN && length(q.xz) < 0.995) {
    float a = -iMore.x * uWorld, c = cos(a), s = sin(a);
    q.xz = vec2(c * q.x + s * q.z, c * q.z - s * q.x);
    n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x);
  }
  if (IS_SQUASH) {
    // Somebody has just jumped on it.
    float since = uWorld - iMore.x, give = since > 0.0 && since < 2.0 ? exp(-since * 4.2) * cos(since * 19.0) * 0.55 : 0.0;
    float breath = 0.03 * sin(uWorld * 1.3 + iMore.z * 6.0);
    q *= vec3(1.0 + give * 0.22, 1.0 - give + breath, 1.0 + give * 0.22);
  }
  if (IS_SHAPES && (IS_FLAGS ? aShape > 0.5 && dot(iEdge, vec4(equal(vec4(aShape), vec4(1.0, 2.0, 3.0, 4.0)))) < 0.5 : abs(aShape - iMore.w) > 0.5)) q = vec3(0.0);
  vAt = q;
  #ifdef BANK
  vec4 w = vec4(over(q.xz), 1.0);
  vec3 ex = over(q.xz + vec2(0.3, 0.0)) - w.xyz, ez = over(q.xz + vec2(0.0, 0.3)) - w.xyz;
  n = normalize(cross(ez, ex)) * (normal.y < 0.0 ? -1.0 : 1.0);
  // Ground over a tunnel goes, and so do ceilings.
  if (iMore.w > 0.5 && uIso > 0.98) w = vec4(0.0);
  vNor = n;
  #elif defined(SKIRT)
  float u = q.x / 4.0 + 0.5, high = mix(mix(iEdge.x, iEdge.y, u), mix(iEdge.z, iEdge.w, u), uIso), foot = iMore.y;
  vec4 w = instanceMatrix * vec4(q.x, 0.0, 0.0, 1.0);
  w.y = high > foot + 0.03 ? foot + (high - foot) * q.y : foot;
  w.xyz += jag(w.xyz) * mix(iMore.x, iMore.z, u) * (iMore.w > 0.5 ? smoothstep(1.0, 0.75, q.y) : smoothstep(0.0, 0.55, q.y));
  vNor = normalize(mat3(instanceMatrix) * n);
  #else
  vec4 w = instanceMatrix * vec4(q, 1.0);
  vNor = normalize(mat3(instanceMatrix) * n);
  #endif
  vPos = w.xyz;
  vMat = mat;
  vFree = smoothstep(0.8, 1.2, relief(instanceMatrix[3].xz).g);
  vMore = iMore;
  vEdge = iEdge;
  vOcc = aOcc;
  vKit = uv;
  vTurn = mat3(normalize(instanceMatrix[0].xyz), normalize(instanceMatrix[1].xyz), normalize(instanceMatrix[2].xyz));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vNor, vAt;
varying float vFree;
varying float vMat;
varying vec4 vMore, vEdge;
/** Two pictures for every surface, see rendering/packing.ts. */
#ifdef MAPS
uniform sampler2D uC;
#if DETAIL > 1
uniform sampler2D uN;
#endif
#endif
#ifdef TRIMS
/** Dressed stone and old gold. Their own pictures, one tile of each is two metres and one metre wide. */
uniform sampler2D uTC, uGC;
#if DETAIL > 1
uniform sampler2D uTN, uGN;
#endif
uniform vec3 uTrimTint;
uniform float uTrimScale;
#endif
uniform vec3 uTint, uTrim, uGold, uGlow, uGlow2, uChasm;
/** A clear film on it, how rough that is, light through it, fine hair. First of the picture, then of dressed stone. */
uniform vec4 uFilm, uTrimFilm;
uniform float uScale, uGloss, uShine, uDeep;
/** Moss, snow or sand on what looks up. */
uniform vec4 uCover;
#ifdef LAVA
uniform sampler2D uE;
#endif
/** What a sculptor knows of a corner: how open it lies, and how worn it is. */
varying vec2 vOcc;
varying vec2 vKit;
varying mat3 vTurn;
uniform highp sampler2DArray uKit;
#if defined(DEEP) && defined(MAPS)
#define HIGH_C(uv, dx, dy) textureGrad(uC, uv, dx, dy).a
PARALLAX(deepC, HIGH_C)
#endif
#if defined(DEEP) && defined(TRIMS)
#define HIGH_T(uv, dx, dy) textureGrad(uTC, uv, dx, dy).a
PARALLAX(deepT, HIGH_T)
#endif
/** Everything of one picture, from both sides it is laid on. c: colour and height, n: how rough and how open. Gives the push on the normal. */
#if DETAIL > 1
vec3 laid(sampler2D C, sampler2D S, Face a, Face b, out vec4 c, out vec2 n) {
  vec4 t = textureGrad(S, a.uv, a.dx, a.dy);
  c = textureGrad(C, a.uv, a.dx, a.dy) * a.w;
  n = t.zw * a.w;
  vec3 push = bent(a, t.xy * 2.0 - 1.0);
  if (b.w > 0.0) {
    t = textureGrad(S, b.uv, b.dx, b.dy);
    c += textureGrad(C, b.uv, b.dx, b.dy) * b.w;
    n += t.zw * b.w;
    push += bent(b, t.xy * 2.0 - 1.0);
  }
  return push;
}
#endif
Face scaled(Face f, float k) { f.uv *= k; f.dx *= k; f.dy *= k; return f; }

void main() {
  float base = vMore.y;
  #ifdef CHASM
  // Far below there is only fog that moves.
  vec3 v = normalize(vPos - uEye);
  vec2 low = v.xz / max(-v.y, 0.25);
  // Two layers at different depths, or it would be a painted floor.
  float over = noise(vec3((vPos.xz - low * 2.6) * 0.2 + uTime * 0.05, uTime * 0.07)) * 0.6 + noise(vec3((vPos.xz - low * 2.6) * 0.55 - uTime * 0.06, uTime * 0.1)) * 0.4;
  float deep = noise(vec3((vPos.xz + low * 5.0) * 0.13 - uTime * 0.03, uTime * 0.05)) * 0.62 + noise(vec3((vPos.xz + low * 5.0) * 0.37 + uTime * 0.04, uTime * 0.09)) * 0.38;
  deep += (noise(vec3((vPos.xz + low * 5.0) * 0.9, uTime * 0.12)) - 0.5) * 0.22;
  float fire = smoothstep(0.3, 0.86, deep);
  gl_FragColor = done(mix(uChasm * (0.22 + 1.05 * fire * fire), uChasm * 0.42, smoothstep(0.3, 0.8, over) * 0.6) * mix(1.0, 0.8, uIso) * (1.0 - max(lost(vPos.xz, 0.0), beneath(vPos))));
  return;
  #endif
  // What hangs from a ceiling goes with it. So does the upper part of a wall that is higher than the eye wants to see.
  bool hangs = IS_CEILING;
  if ((hangs || (IS_TOPS && !IS_STAYS && vMore.w > 0.5)) && hatched(1.0 - uCutawayAlpha)) discard;
  if (!hangs && !IS_STAYS && bitten(vPos, broken(vPos, base, mix(HOUSE_REACH, FREE_REACH, vFree)) * step(vEdge.z, 0.5))) discard;
  // What stands or hangs in a room never fills the whole picture: right before the eye it gives way, chains and lamps a little sooner.
  if (IS_BAKED && uIso < 0.5) {
    vec2 ends = hangs ? vec2(1.2, 0.65) : vec2(0.75, 0.4);
    if (hatched(smoothstep(ends.x, ends.y, length(vPos - uEye)) * (1.0 - uIso))) discard;
  }
  // Roofs and upper floors are seen from farther away than what stands on the ground.
  if (IS_HOUSE) LOFT = max(vPos.y - base - 1.0, 0.0);
  // Where it has been broken open one looks into the dark.
  if ((IS_CAPPED || IS_HOLLOW) && !gl_FrontFacing && uIso > 0.5) {
    gl_FragColor = done(night(vPos));
    return;
  }
  // From behind it is as much a stone as from the front: whoever stands under a roof or beside a broken one sees its other side. Light gets there last.
  float side_ = gl_FrontFacing ? 1.0 : -1.0;
  if (!gl_FrontFacing && within(vPos)) discard;
  vec3 G = normalize(vNor) * side_;
  #ifdef SKIRT
  G = normalize(mix(normalize(cross(dFdx(vPos), dFdy(vPos))), G, 0.35));
  #endif
  vec4 baked = vec4(1.0, 0.0, 0.0, 1.0);
  if (IS_BAKED && vKit.x >= 0.0) {
    baked = texture(uKit, vec3(vKit, 1.0));
    vec3 fine = texture(uKit, vec3(vKit, 0.0)).xyz * 2.0 - 1.0;
    if (dot(fine, fine) > 0.2) G = normalize(vTurn * fine) * side_;
  }
  vec3 a = abs(G), N = G;
  Face one, two;
  faces(vPos, facing(vPos, G), one, two);
  // One carved picture, 3.2 m wide. The frame around it is plain stone.
  vec2 across = dFdx(vAt.xy) / 3.2, upwards = dFdy(vAt.xy) / 3.2;
  if (IS_PANEL && vMat < 0.5) {
    one.uv = vec2(0.5 + vAt.x / 3.2, vAt.y / 3.2);
    one.dx = across;
    one.dy = upwards;
    one.w = 1.0;
    two.w = 0.0;
  }
  #ifdef DEEP
  float depth = depthful(vPos) * step(0.86, one.w);
  vec3 eye = normalize(uEye - vPos);
  #endif
  float broad = noise(vPos * 0.23) * 0.6 + noise(vPos * 0.71) * 0.4;
  float mat = vMat;
  #ifdef BANK
  // Steep ground is bare rock.
  mat = step(a.y + (noise(vPos * 1.7) - 0.5) * 0.3, 0.76);
  #endif
  // The face of a cut is the same stone, broken and in the dark.
  float inner = step(abs(mat - 3.0), 0.5);
  mat *= 1.0 - inner;
  vec3 alb;
  float rough = 0.85, metal = 0.0, ao = 1.0, grit = 0.0;
  vec4 film = vec4(0.0, 0.3, 0.0, 0.0);
  vec3 glow = vec3(0.0);
  if (mat > 6.5) {
    // Wrought iron: black from the forge, rust in its hollows, bright where hands and chains have rubbed it.
    float pits = noise(vPos * 21.0) * 0.6 + noise(vPos * 57.0) * 0.4, rust = smoothstep(0.46, 0.8, noise(vPos * 6.1) * 0.6 + pits * 0.4), worn = 0.0;
    if (IS_OCC) {
      rust = clamp(rust + (1.0 - vOcc.x) * 0.7 - vOcc.y, 0.0, 1.0);
      worn = vOcc.y;
    }
    alb = mix(mix(vec3(0.036, 0.035, 0.036) * (0.7 + 0.6 * pits), vec3(0.3, 0.29, 0.28), worn * 0.8), vec3(0.12, 0.05, 0.022) * (0.6 + 0.8 * pits), rust);
    rough = mix(0.42 + 0.2 * pits - 0.12 * worn, 0.85, rust);
    metal = mix(0.85, 0.2, rust);
    grit = 0.5;
  } else if (mat > 5.5) {
    // An opening nobody looks out of.
    alb = vec3(0.006);
    rough = 0.4;
  } else if (mat > 4.5) {
    // Old wood.
    vec2 g = (a.x > a.y && a.x > a.z ? vPos.zy : a.y > a.z ? vPos.zx : vPos.xy);
    float board = floor(g.x * 5.0), grain = noise(vec3(g.x * 38.0, g.y * 2.2, board));
    alb = mix(vec3(0.038, 0.027, 0.019), vec3(0.135, 0.092, 0.058), grain * 0.7 + 0.3 * hash(vec3(board, 4.0, 1.0))) * smoothstep(0.02, 0.1, abs(fract(g.x * 5.0) - 0.5) * -1.0 + 0.5);
    rough = 0.82;
  } else if (mat > 3.5) {
    // What shines by itself.
    vec3 own = mix(uGlow, uGlow2, step(0.62, fract(vMore.z)));
    float beat = 0.82 + 0.18 * sin(uTime * 0.9 + vMore.z * 40.0), core = noise(vPos * 6.0);
    // The underside of a cap: thin plates that run outwards.
    if (IS_GILLS) core *= (0.3 + 0.9 * smoothstep(-0.5, 0.9, sin(atan(vAt.z, vAt.x) * 64.0 + 2.0 * core))) * (0.35 + 0.65 * smoothstep(3.4, 0.9, length(vAt.xz)));
    alb = own * 0.16;
    rough = 0.4;
    glow = own * uShine * beat * (0.22 + 0.5 * core) * (0.55 + 0.45 * max(dot(G, normalize(uEye - vPos)), 0.0));
    // A crystal is a body with faces, no lamp: clear and deep inside, milky at its edges, and light runs only through its veins.
    if (IS_GEM) {
      float edge_ = 1.0 - max(dot(G, normalize(uEye - vPos)), 0.0), vein = noise(vPos * vec3(13.0, 3.1, 13.0)) * 0.65 + noise(vPos * vec3(31.0, 9.0, 31.0)) * 0.35;
    alb = mix(own * 0.1, own * 0.42 + 0.05, smoothstep(0.45, 0.8, vein) * 0.6 + 0.4 * edge_ * edge_);
    rough = 0.08 + 0.3 * smoothstep(0.55, 0.8, vein);
    glow = own * uShine * beat * (0.05 + 0.42 * smoothstep(0.52, 0.86, vein) + 0.3 * pow(edge_, 3.0));
    }
  } else if (mat > 1.5) {
    // Old gold, thin and worn: bright where hands and time have rubbed it, brown in its hollows.
    #ifdef TRIMS
    #if DETAIL > 1
    vec4 gc;
    vec2 gn;
    vec3 push = laid(uGC, uGN, one, two, gc, gn);
    N = normalize(G + push * 0.8);
    float tarnish = smoothstep(0.42, 0.8, noise(vPos * 5.3) * 0.5 + noise(vPos * 17.0) * 0.3 + (1.0 - gn.y) * 0.9);
    if (IS_OCC) tarnish = clamp(tarnish + (1.0 - vOcc.x) * 0.5 - vOcc.y * 0.8, 0.0, 1.0);
    alb = mix(gc.rgb * mix(vec3(1.0), uGold, 0.3) * 1.9, vec3(0.16, 0.095, 0.045), tarnish * 0.72);
    rough = clamp(0.16 + gn.x * 0.42 + tarnish * 0.24, 0.16, 0.8);
    metal = mix(0.98, 0.62, tarnish);
    ao = gn.y;
    #else
    // It is worn here as well, or capitals would shine out of a dark wall as if they hung in the air.
    alb = texture2D(uGC, one.uv).rgb * mix(vec3(1.0), uGold, 0.3) * (0.62 + 0.26 * noise(vPos * 9.0));
    if (IS_OCC) alb *= mix(0.45, 1.1, vOcc.x);
    rough = 0.42;
    metal = 0.85;
    #endif
    #else
    float worn = noise(vPos * 9.0);
    alb = uGold * (0.55 + 0.6 * worn);
    rough = 0.36 + 0.3 * worn;
    metal = 1.0;
    #endif
  } else if (mat > 0.5) {
    // Dressed stone: no joints, only its grain.
    #ifdef TRIMS
    Face t1 = scaled(one, uTrimScale), t2 = scaled(two, uTrimScale);
    #if DETAIL > 1
    #ifdef DEEP
    if (depth > 0.01) t1.uv = deepT(t1, eye, G, 0.022 * uTrimScale * depth);
    #endif
    vec4 tc;
    vec2 tn;
    N = normalize(G + laid(uTC, uTN, t1, t2, tc, tn));
    alb = tc.rgb * uTrimTint;
    rough = 0.12 + 0.88 * tn.x;
    ao = tn.y;
    grit = 0.55;
    film = uTrimFilm;
    #else
    alb = texture2D(uTC, t1.uv).rgb * uTrimTint;
    rough = 0.75;
    #endif
    #else
    float grain = noise(vPos * 7.0) * 0.5 + noise(vPos * 19.0) * 0.3 + noise(vPos * 47.0) * 0.2;
    alb = uTrim * (0.62 + 0.72 * grain);
    rough = 0.72 + 0.18 * grain;
    #if DETAIL > 1
    vec3 e = vec3(0.03, 0.0, 0.0);
    float g0 = noise(vPos * 7.0);
    N = normalize(G - 0.22 * vec3(noise((vPos + e.xyy) * 7.0) - g0, noise((vPos + e.yxy) * 7.0) - g0, noise((vPos + e.yyx) * 7.0) - g0) / 0.2);
    #endif
    #endif
  } else {
    #ifdef MAPS
    if (!IS_PANEL) {
      one = scaled(one, uScale);
      two = scaled(two, uScale);
    }
    #if DETAIL > 1
    #ifdef DEEP
    if (depth > 0.01) one.uv = deepC(one, eye, G, uDeep * depth);
    #endif
    vec4 tc;
    vec2 tn;
    vec3 push = laid(uC, uN, one, two, tc, tn);
    // The same picture once more, turned and wider, in patches: nobody sees that it repeats.
    const mat2 aside = mat2(0.545, 0.839, -0.839, 0.545) * 0.77;
    float part = !IS_VARIED ? 0.0 : smoothstep(0.42, 0.58, noise(vPos * vec3(0.31, 0.2, 0.31) + 5.0) * 0.72 + noise(vPos * 1.9) * 0.28);
    if (part > 0.01) {
      vec2 q = aside * one.uv + 0.37, qx = aside * one.dx, qy = aside * one.dy;
      vec4 s2 = textureGrad(uN, q, qx, qy);
      tc = mix(tc, textureGrad(uC, q, qx, qy), part);
      tn = mix(tn, s2.zw, part);
      push = mix(push, bent(Face(q, qx, qy, one.T, one.B, 1.0), (s2.xy * 2.0 - 1.0) * mat2(0.545, 0.839, -0.839, 0.545)), part);
    }
    N = normalize(G + push);
    alb = tc.rgb * uTint;
    rough = tn.x;
    ao = tn.y;
    grit = 1.0;
    film = uFilm;
    // Plates of steel: their alpha says where there is bare metal, and where rust.
    if (IS_METAL) metal = tc.a;
    #else
    alb = texture2D(uC, one.uv).rgb * uTint;
    #endif
    #ifdef LAVA
    vec2 drift = vec2(noise(vec3(vPos.xz * 0.5, uTime * 0.12)), noise(vec3(vPos.zx * 0.5, uTime * 0.12 + 9.0))) * 0.05;
    glow = textureGrad(uE, one.uv + drift, one.dx, one.dy).rgb * (3.4 + 2.2 * noise(vec3(vPos.xz * 0.7, uTime * 0.7)));
    #endif
    #else
    // Without pictures the stone is reckoned: courses of blocks, every second one shifted.
    vec2 uv = one.uv * uScale;
    float row = floor(uv.y * 8.0), len = 1.0 + step(0.5, hash(vec3(row, 3.0, 1.0)));
    vec2 q = vec2(uv.x * 4.0 / len * 1.5 + hash(vec3(row, 1.0, 7.0)), uv.y * 8.0);
    vec2 f = abs(fract(q) - 0.5);
    float joint = smoothstep(0.5, 0.47, f.x) * smoothstep(0.5, 0.455, f.y);
    alb = uTint * uTrim * (0.75 + 0.5 * hash(vec3(floor(q), 2.0))) * (0.35 + 0.65 * joint);
    #ifdef LAVA
    float plate = noise(vec3(vPos.xz * 1.3, 0.0)) * 0.6 + noise(vec3(vPos.xz * 2.9, 4.0)) * 0.4;
    glow = vec3(1.0, 0.24, 0.03) * smoothstep(0.09, 0.0, abs(plate - 0.5)) * 2.4;
    alb = vec3(0.03);
    #endif
    #endif
  }
  alb *= (0.76 + 0.48 * broad) * (1.0 - 0.5 * inner);
  // Old bones, and stone that somebody has only just broken: pale, whatever the walls are made of.
  if (IS_PALE && inner > 0.5) {
    alb = mix(vec3(0.46, 0.41, 0.32), vec3(0.25, 0.2, 0.14), smoothstep(0.35, 0.75, noise(vPos * 5.0) * 0.6 + noise(vPos * 27.0) * 0.4));
    rough = 0.72;
    film = vec4(0.0, 0.3, 0.0, 0.0);
  }
  if (IS_OCC) {
    // Edges that hands and weather have reached are paler and smoother, what lies deep is dark.
    if (mat < 1.5) {
      alb *= mix(1.0, 1.5, vOcc.y * (0.4 + 0.6 * broad)) * mix(0.55, 1.0, vOcc.x);
      rough *= 1.0 - 0.18 * vOcc.y;
    }
    ao *= vOcc.x;
  }
  if (!gl_FrontFacing) ao *= BEHIND;
  // As it is set above, this changes nothing without a carving.
  ao *= baked.r;
  alb *= mix(1.0, 1.35, baked.g * step(mat, 1.5)) * (1.0 - 0.7 * baked.b);
  #if DETAIL > 1
  if (grit > 0.0) N = grained(N, vPos, G, grit * (1.0 - 0.7 * film.x), rough);
  #endif
  if (IS_COVER && inner < 0.5 && (mat < 1.5 || mat > 4.5)) {
    float fine = noise(vPos * 2.3), lay = uCover.w * smoothstep(0.42, 0.86, G.y + (N.y - 1.0) * 0.4 + (fine - 0.5) * 0.3);
    #ifdef GROUND
    vec4 far = max(vec4(2.0 - vAt.x, 2.0 - vAt.z, 2.0 + vAt.x, 2.0 + vAt.z), 0.0);
    lay *= smoothstep(0.5, 0.78, broad * 0.72 + fine * 0.28 + 0.34 * dot(vEdge, exp(-far * 1.1))) * 0.82;
    #elif defined(BANK)
    lay *= 0.5 + 0.5 * smoothstep(0.35, 0.65, broad);
    #else
    // It also hangs down a little from every edge.
    lay = max(lay, uCover.w * 0.62 * smoothstep(0.58, 0.8, broad + (fine - 0.5) * 0.4) * smoothstep(-0.2, 0.3, N.y + 0.12));
    #endif
    // Moss is full of small shadows, snow and sand are smooth.
    float tuft = mix(0.8, 0.22, smoothstep(0.08, 0.24, uCover.g));
    alb = mix(alb, uCover.rgb * (1.0 - 0.5 * tuft + tuft * noise(vPos * 13.0)), lay);
    rough = mix(rough, 0.92, lay);
    film = mix(film, vec4(0.0, 0.3, 0.12, 0.25), lay);
    N = normalize(mix(N, G, lay * 0.55));
  }
  if (IS_GLASS) {
    // Ice lets light through: its thin edges are bright.
    float thin = pow(1.0 - max(dot(N, normalize(uEye - vPos)), 0.0), 2.0);
    alb *= 0.75 + 0.6 * thin;
    glow += uGlow * 0.035 * (thin + 0.5 * smoothstep(0.55, 0.8, broad));
  }
  // Corners are dark.
  float near = 1.0;
  #ifdef GROUND
  // Seen edge-on, a point may lie far beyond the edge.
  vec4 e = max(vec4(2.0 - vAt.x, 2.0 - vAt.z, 2.0 + vAt.x, 2.0 + vAt.z), 0.0);
  vec4 fall = 1.0 - vEdge * 0.62 * exp(-e * 1.9);
  near = fall.x * fall.y * fall.z * fall.w;
  #elif defined(BANK)
  #elif defined(SKIRT)
  near = vMore.w > 0.5 ? 1.0 : 1.0 - 0.45 * exp(-max(vPos.y - base, 0.0) * 1.3);
  #else
  float up = max(vPos.y - base, 0.0);
  near = 1.0 - 0.55 * exp(-up * 1.5) * vEdge.x;
  #ifdef STEPS
  // Under moss, snow or sand only its lip tells one step from the next: it is worn bright, and where the next one rises it is dark.
  vec2 tread = fract(vec2((vAt.x + 2.05) * 1.75, (vAt.y + 0.001) * 4.6667));
  if (mat > 0.5) {
    near *= G.y > 0.5 ? 1.0 - 0.5 * smoothstep(0.45, 1.0, tread.x) : 0.5 + 0.35 * tread.y;
    alb *= 1.0 + 0.55 * step(0.5, G.y) * smoothstep(0.2, 0.06, tread.x);
  }
  #endif
  // High up there is only guessing.
  alb *= mix(1.0, 0.32, smoothstep(3.5, 9.0, up) * vEdge.y);
  #endif
  #if DETAIL > 1
  Surface s = surface(alb * mix(1.0, ao, 0.35) * mix(1.0, near, 0.5), clamp(rough, uGloss * 0.6, 1.0), metal, ao * near);
  s.coat = film.x * smoothstep(0.2, 0.8, ao);
  s.coatRough = film.y;
  s.scatter = film.z;
  s.scatterHue = alb;
  s.sheen = film.w;
  s.sheenHue = alb * 1.6;
  vec3 c = shade(s, vPos, N, G) + glow;
  #else
  vec3 c = lit(vPos, N, alb * near, clamp(rough, uGloss, 1.0), metal, near, 0.0) + glow;
  #endif
  #ifdef SKIRT
  // Down a pit the light ends soon.
  bool pit = vMore.w > 0.5;
  if (pit) c *= smoothstep(0.0, 0.9, vAt.y);
  #endif
  c = fogged(c, vPos);
  #ifdef SKIRT
  if (pit) c = mix(uChasm * mix(0.3, 0.24, uIso) * (1.0 - max(lost(vPos.xz, 0.0), beneath(vPos))), c, smoothstep(0.1, 1.0, vAt.y));
  #endif
  gl_FragColor = done(c);
}`,
};

/** The same corners again for the lamp that throws shadows. It asks for the same switches as the stone (`asked`). */
export const STONE_SHADE = STONE.vertex.replace(/varying[^;]+;/g, '').replace(/^\s*v[A-Z]\w+ = [^;]+;$/gm, '').replace('vPos = w.xyz;', '');

/* ------------------------------------------------------------ figures and things */

export { FIGURE, HIDDEN } from './glsl-figure';

/**
 * What lies on stone: cracks, soot, damp and ash out of one sheet. Its matrix makes a square of one metre out of itself. On the tiers with a last pass it asks what stands behind it and is laid onto exactly that: around every edge of a
 * slab, over joints, up a wall that leans. On the others it is a plate just above the ground, and walls go without.
 */
export const STAIN = {
  vertex: /* glsl */ `${STAIN_UV}
attribute vec4 iMore, iEdge;
${RELIEF}
varying vec2 vUv;
varying vec3 vPos, vNor;
flat varying vec4 vMore;
flat varying vec3 vMid, vAlong, vDown;
void main() {
  vMid = instanceMatrix[3].xyz;
  vAlong = instanceMatrix[0].xyz; vDown = instanceMatrix[2].xyz;
  vAlong /= dot(vAlong, vAlong); vDown /= dot(vDown, vDown);
  vNor = normalize(instanceMatrix[1].xyz);
  // Which picture, where the ground is, how strong, whether it is on a wall.
  vMore = iMore;
  #ifdef DEPTHS
  // Seen aslant it reaches further than its plate.
  vec4 w = instanceMatrix * vec4(position * 1.4, 1.0);
  #else
  vec4 w = instanceMatrix * vec4(position, 1.0);
  if (iMore.w < 0.5) w.y = max(w.y, relief(w.xz).r + 0.02);
  #endif
  vUv = stained(iMore.x, position.xz + 0.5);
  vPos = w.xyz;
  vec4 p = viewMatrix * w;
  #ifdef DEPTHS
  p.xyz *= iMore.w > 0.5 ? 0.96 : 0.985;
  #else
  p.xyz *= iMore.w > 0.5 ? 0.0 : 0.998;
  #endif
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `${STAIN_HUE}${STAIN_UV}
${SEEN}
varying vec2 vUv;
varying vec3 vPos, vNor;
flat varying vec4 vMore;
flat varying vec3 vMid, vAlong, vDown;
uniform sampler2D uC;
uniform vec3 uTint;
void main() {
  vec3 P = vPos, N = normalize(vNor);
  #ifdef DEPTHS
  P = uEye + (vPos - uEye) * (seen() * gl_FragCoord.w * (vMore.w > 0.5 ? 0.96 : 0.985));
  vec3 dx = dFdx(P), dy = dFdy(P), v = P - vMid;
  vec2 q = vec2(dot(v, vAlong), dot(v, vDown)) + 0.5;
  float out_ = dot(v, N);
  vec3 face = normalize(cross(dx, dy) + N * 1e-6);
  face *= sign(dot(face, uEye - P));
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || out_ > 0.4 || out_ < (vMore.w > 0.5 ? -1.3 : -0.4) || dot(face, N) < 0.3) discard;
  // Its own steps from dot to dot, or a line would show wherever something stands before the stone.
  vec4 t = textureGrad(uC, stained(vMore.x, q), vec2(dot(dx, vAlong), dot(dx, vDown)) * vec2(0.24, 0.16), vec2(dot(dy, vAlong), dot(dy, vDown)) * vec2(0.24, 0.16));
  N = normalize(N + face);
  #else
  vec4 t = texture2D(uC, vUv);
  #endif
  float a = t.a * vMore.z;
  if (a < 0.01) discard;
  if (vMore.w > 0.5) LOFT = clamp(P.y - vMore.y - 1.0, 0.0, 8.0) * 0.22;
  vec3 c = fogged(lit(P, N, mix(vec3(dot(t.rgb, vec3(0.3, 0.55, 0.15))), t.rgb, 0.3) / max(t.a, 0.02) * stainHue(vMore.x, uTint * 0.62), 0.9, 0.0, 1.0, 0.0), P);
  gl_FragColor = vec4(done(c).rgb * a, a);
}`,
};
