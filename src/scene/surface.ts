import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { cardUniforms } from './cardMesh';
import { light } from './light';
import { OUTLINE } from './outline';
import { SHEET_PLAIN, SHEET_PLAIN_HEAD } from './inkwash';
import type { Mood, Theme } from './palette';
import type { Plan } from '../perf/tiers';
import { scrap } from './scrap';
import { topGeometry, topMaterial, type TopLook, type TopMaterial } from './tabletop';

/** Objects on this layer are mirrored in the table. */
export const MIRROR_LAYER = 1;
/** What is only being tried out behind the stage. Lights shine there, too, and only the camera of the rehearsal sees it. */
export const WINGS = 7;

/** What one table wears on top. */
export interface Top {
  key: string;
  theme: Theme;
  look: TopLook | null;
  material: ShaderMaterial | TopMaterial;
}

const moodVectors = () => ({ edge: new Color(), mid: new Color(), hot: new Color(), line: new Color() });
type MoodColors = ReturnType<typeof moodVectors>;
const setMood = (to: MoodColors, m: Mood) => {
  to.edge.set(m.edge);
  to.mid.set(m.mid);
  to.hot.set(m.hot);
  to.line.set(m.line);
};

/** Triangulated floor. aFacet = per-triangle random, aBary = barycentric for edge glints. */
function facetGeometry(): BufferGeometry {
  const nx = 26;
  const nz = 22;
  const size = 1.75;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  const grid: [number, number][][] = [];
  for (let j = 0; j <= nz; j++) {
    grid.push([]);
    for (let i = 0; i <= nx; i++) {
      grid[j]!.push([(i - nx / 2 + (j % 2) * 0.5 + (rnd() - 0.5) * 0.85) * size, (j - nz * 0.62 + (rnd() - 0.5) * 0.85) * size]);
    }
  }
  const pos: number[] = [];
  const facet: number[] = [];
  const bary: number[] = [];
  const tri = (...pts: [number, number][]) => {
    const f = [rnd(), rnd() * 2 - 1, rnd() * 2 - 1];
    pts.forEach(([x, z], k) => {
      pos.push(x, 0, z);
      facet.push(...f);
      bary.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
    });
  };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const [a, b, c, d] = [grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i]!, grid[j + 1]![i + 1]!];
      if (j % 2) {
        tri(a, c, d);
        tri(a, d, b);
      } else {
        tri(a, c, b);
        tri(b, c, d);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aFacet', new Float32BufferAttribute(facet, 3));
  g.setAttribute('aBary', new Float32BufferAttribute(bary, 3));
  return g;
}

const VERT = /* glsl */ `
attribute vec3 aFacet; attribute vec3 aBary;
varying vec3 vFacet; varying vec3 vBary; varying vec2 vP;
void main() {
  vFacet = aFacet; vBary = aBary; vP = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/* The plain surface for the two cheapest presets; tabletop.ts has the real one. PATTERN: which table this is, so a device
   only compiles the one it shows. DETAIL 1: grain and a sheen painted into the lacquer. 0: the shortest version that still
   shows the theme, the colour in play and whose turn it is. */
const FRAG = /* glsl */ `
#if PATTERN == 0
#define PLAIN 1.0
#else
#define PLAIN 0.0
#endif
uniform float uMirror; uniform float uTime; uniform float uFlow; uniform float uTurn; uniform float uRing;
uniform vec3 aEdge, aMid, aHot, aLine, bEdge, bMid, bHot, bLine;
uniform float uWave; uniform float uPower; uniform vec2 uOrigin; uniform vec2 uExtent;
uniform float uDanger; uniform float uPulse; uniform vec4 uSpot; uniform vec2 uRes;
uniform float uGlowK; uniform float uCalm;
${OUTLINE}
varying vec3 vFacet; varying vec3 vBary; varying vec2 vP;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float line(float d, float w) { float a = fwidth(d) * 1.2; return 1.0 - smoothstep(w, w + a, abs(d)); }
/* A line in table units around a distance the caller measured. */
float ink(float d, float w, float px) { return 1.0 - smoothstep(w, w + px * 1.4, abs(d)); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)); }
vec2 turned(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

#if PATTERN == 4
/* Five notched petals: negative inside. */
float blossom(vec2 q, float size) {
  float a = atan(q.y, q.x);
  float k = abs(cos(a * 2.5));
  return length(q) - size * (0.5 + 0.5 * sqrt(k) - 0.16 * smoothstep(0.93, 1.0, k));
}
#endif
#if PATTERN == 13${SHEET_PLAIN_HEAD}
#endif
#if PATTERN == 6
/* A rune is a stem and two twigs; the cell number decides where they go. */
float rune(vec2 q, float n) {
  float a = hash(vec2(n, 3.1)), b = hash(vec2(n, 7.7));
  float d = seg(q, vec2(-0.12, -0.34), vec2(-0.12, 0.34));
  d = min(d, seg(q, vec2(-0.12, 0.34 - a * 0.3), vec2(0.2, 0.2 - a * 0.42)));
  return min(d, b < 0.55 ? seg(q, vec2(-0.12, -0.3 + b * 0.4), vec2(0.2, -0.06 + b * 0.3)) : seg(q, vec2(0.2, 0.2 - a * 0.42), vec2(-0.12, -0.2)));
}
#endif
#if PATTERN == 7
/* Stars on a sheet some way under the glass. */
float stars(vec2 q, float n) {
  vec2 c = floor(q), f = fract(q) - 0.5;
  float h = hash(c + n);
  vec2 o = (vec2(hash(c + n + 1.3), hash(c + n + 5.9)) - 0.5) * 0.7;
  float size = 0.03 + 0.07 * fract(h * 57.0);
  return step(0.62, h) * smoothstep(size, size * 0.25, length(f - o)) * (0.45 + 0.55 * fract(h * 91.0));
}
#endif

void main() {
  vec2 p = vP;
  float r = rimOf(p / uExtent);
  // The rail covers the edge; what lies outside it is the floor.
  if (r > 1.03) discard;
  float ang = atan(p.y, p.x);
  float inner = r;
  // These rims were drawn around the field. Now they lie inside the rail.
  #if PATTERN == 2 || PATTERN == 4 || PATTERN == 6
  r *= 1.2;
  #endif

  // The new colour rides outwards on a wavefront; everything it has passed is already repainted.
  float wd = length(p - uOrigin) + (vFacet.x - 0.5) * 0.9 * PLAIN;
  float w = 1.0 - smoothstep(uWave - 0.35, uWave + 0.02, wd);
  // Eye-Comfort: the whole table changes colour together instead.
  w = mix(w, smoothstep(0.0, 9.0, uWave), uCalm);
  vec3 edge = mix(aEdge, bEdge, w), mid = mix(aMid, bMid, w), hot = mix(aHot, bHot, w), lin = mix(aLine, bLine, w);

  // Without glow the centre is only a lighter patch of felt, not a lamp.
  hot = mix(mix(mid, hot, 0.4), hot, uGlowK);
  float flashy = uGlowK * (1.0 - uCalm);

  vec3 col = mix(hot, mid, smoothstep(0.06, 0.68, r));
  col = mix(col, edge, smoothstep(0.55, 1.55, r));

  // Every facet has its own tilt and catches a slowly travelling light.
  vec2 sweep = vec2(cos(uTime * 0.21), sin(uTime * 0.17));
  float lit = dot(vFacet.yz, sweep) * 0.5 + vFacet.x * 0.5;
  float eb = min(vBary.x, min(vBary.y, vBary.z));
  float seam = 1.0 - smoothstep(0.0, fwidth(eb) * 1.6, eb);

  #if PATTERN == 0
    float near = 1.0 - smoothstep(0.1, 1.5, r);
    col *= 0.86 + lit * (0.26 + 0.42 * near);
    float bright = smoothstep(0.42, 0.95, vFacet.x) * smoothstep(-0.2, 0.9, dot(vFacet.yz, sweep));
    col += hot * bright * 0.55 * near * uGlowK;
    col += (hot + 0.15) * seam * 0.055 * near;
  #elif PATTERN == 1
    vec2 g = p * 0.95;
    float hx = max(line(fract(g.x + 0.5) - 0.5, 0.012), line(fract(g.y + 0.5) - 0.5, 0.012));
    float pulse = 0.5 + 0.5 * sin(uTime * 1.6 - r * 9.0) * (1.0 - uCalm);
    col += lin * hx * mix(0.17, 0.12 + 0.34 * pulse, uGlowK) * exp(-r * 1.35);
    col += hot * 0.6 * exp(-r * r * 5.0) * uGlowK;
    col += lin * smoothstep(0.86, 1.0, hash(floor(g + 0.5))) * 0.12 * pulse * exp(-r * 1.2) * uGlowK;
  #elif PATTERN == 2
    float petals = r * (1.0 + 0.045 * cos(ang * 24.0));
    float inlay = max(line(petals - 0.93, 0.004), line(r - 1.0, 0.007));
    float dia = max(line(abs(fract((ang / 6.2832) * 48.0 + r * 9.0) - 0.5) - 0.25, 0.02), line(abs(fract((ang / 6.2832) * 48.0 - r * 9.0) - 0.5) - 0.25, 0.02));
    float band = smoothstep(1.02, 1.05, r) * (1.0 - smoothstep(1.2, 1.23, r));
    col += lin * (inlay * 0.75 + dia * band * 0.34) * (0.7 + 0.3 * uGlowK);
  #elif PATTERN == 3
    col *= 0.93 + lit * 0.14;
    col += seam * 0.16 * (1.0 - smoothstep(0.2, 1.6, r));
  #elif PATTERN == 4
    // Violet lacquer with blossoms inlaid along the rim and waves beyond it. The last sun lies on the far side.
    float px = fwidth(p.x) + fwidth(p.y);
    col += vec3(1.0, 0.46, 0.34) * smoothstep(-0.3, -1.6, p.y / uExtent.y) * 0.14 * (0.4 + 0.6 * uGlowK);
    #if DETAIL > 0
    vec2 wv = p * vec2(0.8, 1.6);
    float row = floor(wv.y);
    float best = 9.0;
    for (int i = 0; i < 2; i++) {
      float k = row + float(i);
      vec2 q = vec2(fract(wv.x + 0.5 * mod(k, 2.0)) - 0.5, (wv.y - k) * 0.5);
      float d = length(q);
      if (d < 0.56 && best > 8.0) best = d;
    }
    float scale = best > 8.0 ? 0.0 : 1.0 - smoothstep(0.03, 0.09, abs(fract(best * 5.4) - 0.5));
    col += lin * scale * 0.09 * smoothstep(1.1, 1.3, r) * exp(-(r - 1.1) * 1.5);
    #endif
    float turns = (ang / 6.2832 + 0.5) * 14.0;
    float id = floor(turns);
    vec2 at = vec2(cos((id + 0.5) / 14.0 * 6.2832 - 3.14159), sin((id + 0.5) / 14.0 * 6.2832 - 3.14159)) * uExtent * (0.86 + 0.03 * sin(id * 2.3));
    float size = 0.34 + 0.2 * hash(vec2(id, 4.0));
    vec2 bq = turned(p - at, id * 1.7);
    float bl = blossom(bq, size);
    float fill = 1.0 - smoothstep(-px, px, bl);
    col = mix(col, mix(vec3(1.0, 0.62, 0.72), vec3(1.0, 0.84, 0.86), smoothstep(size, 0.0, length(bq))) * (0.46 + 0.24 * uGlowK), fill * 0.82);
    col += vec3(1.0, 0.8, 0.5) * (ink(bl, 0.012, px) * 0.4 + (1.0 - smoothstep(size * 0.16, size * 0.2, length(bq))) * 0.35);
    col += vec3(1.0, 0.74, 0.42) * (line(r - 0.93, 0.003) * 0.5 + line(r - 1.15, 0.003) * 0.35) * (1.0 - fill) * (0.6 + 0.4 * uGlowK);
  #elif PATTERN == 5
    // A neon grid running towards the player, under a dark disc that keeps the cards readable.
    vec2 g = vec2(p.x, p.y - uFlow * 0.5) * 0.8;
    vec2 gd = abs(fract(g + 0.5) - 0.5);
    float wire = max(line(fract(g.x + 0.5) - 0.5, 0.012), line(fract(g.y + 0.5) - 0.5, 0.012));
    float halo = exp(-min(gd.x, gd.y) * 15.0) * uGlowK;
    float open = smoothstep(0.9, 1.02, r);
    float far = smoothstep(0.6, -2.0, p.y / uExtent.y);
    vec3 neon = mix(lin, vec3(1.0, 0.25, 0.72), far * 0.7);
    col = mix(col * 0.82, col * 0.6, open);
    col += neon * (wire * (0.42 + 0.4 * uGlowK) + halo * 0.3) * mix(0.1, 1.0, open) * exp(-max(r - 1.0, 0.0) * 0.55);
    float rim = abs(r - 0.96);
    col += neon * (line(rim, 0.004) * 0.9 + exp(-rim * 46.0) * 0.55 * uGlowK);
    // Scan bars of a low sun behind the far rivals.
    col += vec3(1.0, 0.36, 0.42) * smoothstep(1.3, 2.3, -p.y / uExtent.y) * step(0.36, fract(p.y * 1.7)) * 0.26 * uGlowK;
  #elif PATTERN == 6
    // Old planks inside a stone rim with gold in the joints, and a ring of runes that turns with the game.
    float px = fwidth(p.x) + fwidth(p.y);
    float plank = floor(p.y * 1.15);
    float joint = fract(p.y * 1.15);
    float tone = hash(vec2(plank, 2.0));
    float grain = noise(vec2(p.x * 1.1 + tone * 40.0, p.y * 14.0));
    vec3 wood = mix(col, vec3(0.42, 0.2, 0.09), 0.34) * (0.72 + 0.32 * tone) * (0.72 + 0.5 * grain);
    wood *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.05, min(joint, 1.0 - joint)));
    float stone = smoothstep(0.985, 0.995, r);
    float block = (ang / 6.2832) * 26.0;
    vec3 rock = mix(edge, vec3(0.2, 0.17, 0.16), 0.5) * (0.75 + 0.35 * hash(vec2(floor(block), 9.0)));
    #if DETAIL > 0
    rock *= 0.8 + 0.4 * noise(p * 5.0);
    #endif
    rock *= 1.0 - 0.55 * line(fract(block) - 0.5, 0.012) * step(r, 1.24);
    rock *= 1.0 - 0.5 * smoothstep(1.24, 1.26, r);
    col = mix(wood, rock, stone);
    vec3 gold = vec3(1.0, 0.72, 0.3) * (0.5 + 0.38 * uGlowK);
    col = mix(col, gold, max(line(r - 0.985, 0.005), line(r - 1.24, 0.003)) * 0.85);
    // Runes: carved gold without glow, embers with it.
    float len = length(p);
    float band = (len - uRing - 0.56) / 0.36;
    if (abs(band) < 0.62) {
      float n = 22.0;
      float cell = (ang - uTurn) / 6.2832 * n;
      float wide = 6.2832 * (uRing + 0.56) / n / 0.36;
      float d = rune(vec2((fract(cell) - 0.5) * wide, -band), mod(floor(cell), n)) * 0.36;
      vec3 fire = mix(gold, hot + vec3(0.5, 0.25, 0.05), 0.45 * uGlowK);
      col = mix(col, fire, ink(d, 0.013, px) * 0.95);
      col += (hot + vec3(0.3, 0.12, 0.0)) * exp(-d * 17.0) * 0.4 * uGlowK;
      col = mix(col, gold, ink(abs(band) * 0.36 - 0.205, 0.006, px) * 0.6);
    }
  #elif PATTERN == 7
    // A pane of glass with space underneath. Sheets at two depths slide against each other as the camera moves.
    vec2 sight = (p - cameraPosition.xz) / max(cameraPosition.y, 0.1);
    vec2 deep = p + sight * 5.0;
    float cloud = noise(deep * 0.24 + uFlow * 0.014);
    #if DETAIL > 0
    cloud = cloud * 0.6 + noise(deep * 0.6 - uFlow * 0.02 + 7.0) * 0.4;
    #endif
    vec3 space = edge * 0.55 + mix(mid, lin, smoothstep(0.5, 0.95, cloud)) * smoothstep(0.38, 0.92, cloud) * (0.5 + 0.35 * uGlowK);
    float sky = stars(deep * 0.9, 1.0);
    #if DETAIL > 0
    sky = sky * 0.8 + stars((p + sight * 2.2) * 0.62, 20.0);
    #endif
    space += vec3(0.86, 0.93, 1.0) * sky * (0.55 + 0.35 * uGlowK);
    float pane = 1.0 - smoothstep(0.985, 1.0, r);
    vec3 glass = mix(space, col, 0.62);
    col = mix(space, glass, pane);
    float spoke = abs(fract(ang / 6.2832 * 12.0) - 0.5) / 12.0 * 6.2832 * length(p);
    float frame = max(max(line(r - 0.985, 0.006), line(r - 0.8, 0.002) * 0.5), line(r - 1.06, 0.002) * 0.6);
    frame = max(frame, (1.0 - smoothstep(0.012, 0.03, spoke)) * step(0.8, r) * pane * 0.55);
    col += lin * frame * (0.5 + 0.4 * uGlowK);
    col += lin * exp(-abs(r - 0.985) * 30.0) * 0.3 * uGlowK;
  #elif PATTERN == 9
    // Gingham in the colour in play.
    vec2 cloth = step(0.5, fract(p * 0.92 + 0.25));
    col = mix(vec3(0.86, 0.78, 0.64), mix(mid, hot, 0.32), (cloth.x + cloth.y) * 0.5) * (1.0 - 0.12 * r);
    col = mix(col, mid * 0.8, smoothstep(0.945, 0.95, r));
  #elif PATTERN == 10
    // Year rings that follow the shape of the trunk.
    float year = (r + (noise(p * 0.9) - 0.5) * 0.05) * 22.0;
    col = mix(col, vec3(0.42, 0.24, 0.11), 0.6) * (1.1 - 0.42 * smoothstep(0.3, 0.95, fract(year)));
    col *= 1.0 - 0.6 * line(fract(ang * 2.2282) - 0.5, 0.012) * smoothstep(0.55, 0.9, r);
  #elif PATTERN == 11
    // Boards side by side.
    float board = p.y / 0.86 + 0.5;
    col = mix(col, vec3(0.42, 0.24, 0.13), 0.55) * (0.78 + 0.4 * hash(vec2(floor(board), 5.0))) * (1.0 - 0.8 * line(fract(board + 0.5) - 0.5, 0.02));
  #elif PATTERN == 12
    // A border of gems around a plain field.
    vec2 q = p / uExtent; float s = (abs(q.x) > abs(q.y) ? p.y : p.x) * 1.55;
    vec3 gold = vec3(0.86, 0.6, 0.24);
    col = mix(mid, hot, 0.3) * (1.0 - 0.1 * r);
    col = mix(col, edge, smoothstep(0.76, 0.765, r));
    col = mix(col, gold, max(line(r - 0.76, 0.006), line(r - 0.945, 0.006)));
    col = mix(col, vec3(0.88, 0.8, 0.66), 1.0 - smoothstep(0.3, 0.36, abs(fract(s) - 0.5) + abs(r - 0.855) * 6.6));
  #elif PATTERN == 13${SHEET_PLAIN}
  #else
    // A dry table under an awning at night: matte, dark, one warm lamp. The rain stays outside.
    vec2 lampAt = (p - vec2(-0.72, -0.66) * uExtent) / uExtent;
    float lamp = exp(-dot(lampAt, lampAt) * 1.5);
    vec3 warm = vec3(1.0, 0.66, 0.36);
    col = mix(col, col * 0.7 + warm * 0.2, lamp * (0.45 + 0.4 * uGlowK));
    col += lin * line(r - 1.0, 0.003) * 0.2;
  #endif

  // Light well under the pile.
  #if PATTERN == 3 || PATTERN == 8 || PATTERN == 9 || PATTERN == 13
  const float WELL = 0.12;
  #else
  const float WELL = 0.42;
  #endif
  col += hot * exp(-inner * inner * 7.0) * WELL * uGlowK;
  // Spotlight that glides to whoever is on turn.
  float sp = exp(-dot(p - uSpot.xy, p - uSpot.xy) / max(uSpot.z, 0.01));
  col += (hot * 0.6 + lin * 0.4) * sp * uSpot.w * uGlowK;

  // Wavefront. On paper so much light would leave nothing but white.
  #if PATTERN == 13
  const float FRONT = 0.22;
  #else
  const float FRONT = 1.0;
  #endif
  float front = exp(-abs(wd - uWave) * (uPower > 0.6 ? 1.7 : 3.4)) * uPower * (1.0 - smoothstep(9.0, 17.0, uWave));
  col += (bHot * 0.85 + bLine * 0.7) * front * flashy * FRONT;
  #if DETAIL > 0
  col += bLine * exp(-abs(wd - uWave * 0.72) * 5.0) * uPower * 0.35 * (1.0 - smoothstep(6.0, 14.0, uWave)) * flashy * FRONT;
  #endif

  // A growing penalty stack reddens the arena. The light is steady on purpose: a pulse here covers the whole screen.
  float alarm = uDanger * uGlowK;
  #if PATTERN > 4
  // The dark worlds only warm up: a full red wash would hide what they are.
  const float WASH = 0.4;
  #else
  const float WASH = 1.0;
  #endif
  col = mix(col, col * mix(vec3(1.0), vec3(1.0, 0.3, 0.22), 0.5 + 0.5 * WASH) + vec3(0.55, 0.02, 0.0) * WASH * smoothstep(0.3, 1.4, r), alarm * 0.42);
  col *= 1.0 + uPulse * 0.5 * exp(-r * 2.0) * flashy;

  // The rail stands over the edge.
  col *= 1.0 - 0.55 * smoothstep(0.93, 1.0, inner);

  #if DETAIL > 0
  // No reflection pass: a lamp painted into the lacquer keeps the table glossy for free.
  vec2 gleam = (p - vec2(-0.32, -0.5) * uExtent) / (uExtent * vec2(0.62, 0.3));
  col += (hot * 0.6 + lin * 0.25) * exp(-dot(gleam, gleam) * 1.4) * (0.62 + 0.5 * lit) * 0.42 * uMirror * uGlowK;
  #endif

  vec2 sc = gl_FragCoord.xy / uRes - 0.5;
  #if PATTERN == 3
  col *= 1.0 - dot(sc, sc) * 0.35;
  #else
  col *= 1.0 - dot(sc, sc) * 0.95;
  #endif

  // Eye-Comfort: dimmer, a little greyer, and the brighter a spot is the more it gives up.
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  vec3 soft = mix(vec3(lum), col, 0.86) * 0.78 / (1.0 + 0.95 * max(lum - 0.12, 0.0));
  col = mix(col, soft, uCalm);
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <colorspace_fragment>
}`;

const POS = new Vector3();
const DIR = new Vector3();
const UP = new Vector3();

export class TableSurface {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial | TopMaterial>;
  private readonly rt: WebGLRenderTarget;
  private readonly mirrorCam = new PerspectiveCamera();
  private readonly from = moodVectors();
  private readonly to = moodVectors();
  private readonly tex = new Matrix4();
  readonly uniforms: Record<string, { value: any }>;
  private theme: Theme | null = null;
  /** The material of the richer presets. Without one the plain shader draws the table. */
  private look: TopLook | null = null;
  private disc: BufferGeometry | null = null;
  private facets: BufferGeometry | null = null;
  private mirror: Plan['mirror'] = 'off';
  private size = { w: 16, h: 16 };
  private odd = false;
  private current = -2;
  private speed = 9;

  constructor() {
    this.rt = new WebGLRenderTarget(16, 16, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
    this.mirrorCam.matrixAutoUpdate = true;
    this.mirrorCam.layers.set(MIRROR_LAYER);
    const { from: a, to: b } = this;
    this.uniforms = {
      uMir: { value: this.rt.texture },
      uTex: { value: this.tex },
      uMirror: { value: 0.6 },
      uTime: { value: 0 },
      uFlow: { value: 0 },
      uRing: { value: 2.15 },
      aEdge: { value: a.edge },
      aMid: { value: a.mid },
      aHot: { value: a.hot },
      aLine: { value: a.line },
      bEdge: { value: b.edge },
      bMid: { value: b.mid },
      bHot: { value: b.hot },
      bLine: { value: b.line },
      uWave: { value: 40 },
      uPower: { value: 0 },
      uOrigin: { value: new Vector2() },
      uExtent: { value: new Vector2(6, 4) },
      uReach: { value: 4 },
      /** How much of the picture laid into the table has drawn itself. */
      uInk: { value: 0 },
      uDanger: { value: 0 },
      uPulse: { value: 0 },
      uSpot: { value: new Vector4(0, 0, 2, 0) },
      uRes: { value: new Vector2(1, 1) },
      ...light,
    };
    this.mesh = new Mesh<BufferGeometry, ShaderMaterial | TopMaterial>(new BufferGeometry(), new ShaderMaterial());
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  /**
   * Makes the surface of one table. Every table and every quality level is a shader of its own; they share one set of
   * uniforms. `old` is what that table wore so far, and is given back when nothing about it has changed.
   */
  make(theme: Theme, detail: Plan['detail'], look: TopLook | null, coat: boolean, old: Top | null): Top {
    const mirrored = this.mirror !== 'off';
    const key = [theme.id, detail, look?.set.albedo.uuid, look?.room?.uuid, mirrored, coat].join();
    if (key === old?.key) return old;
    if (old) scrap(() => old.material.dispose());
    const material = look
      ? topMaterial(look, this.uniforms, mirrored, coat)
      : new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, defines: { DETAIL: Math.min(detail, 1), PATTERN: theme.pattern }, uniforms: this.uniforms });
    return { key, theme, look, material };
  }

  /** The table with this surface, but not in the picture: something to compile it with. */
  model(top: Top): Mesh {
    const m = new Mesh(this.shape(!!top.look), top.material);
    m.receiveShadow = true;
    return m;
  }

  /** A disc that takes on any outline, or the facets of the plain tables. */
  private shape(rich: boolean): BufferGeometry {
    return rich ? (this.disc ??= topGeometry()) : (this.facets ??= facetGeometry());
  }

  /** Dresses the table. */
  wear(top: Top): void {
    const { theme, look } = top;
    if (theme !== this.theme) {
      this.theme = theme;
      this.uniforms.uMirror!.value = theme.mirror;
      const mood = this.current < 0 ? theme.idle : theme.suits[this.current]!;
      setMood(this.from, mood);
      setMood(this.to, mood);
      this.uniforms.uWave!.value = 40;
    }
    if (top.material === this.mesh.material) return;
    this.mesh.geometry = this.shape(!!look);
    // A new picture draws itself; the same one in a new light stays as it is.
    if (look?.inlay !== this.look?.inlay) this.uniforms.uInk!.value = 0;
    this.look = look;
    this.mesh.material = top.material;
    // Drawn after the cards: whatever they hide is never shaded. Glass has to wait for what is seen through it.
    this.mesh.renderOrder = top.material.transparent ? -20 : 1;
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.uniforms.uRes!.value.set(w, h);
    if (this.mirror === 'off') return;
    const share = this.mirror === 'full' ? 0.75 : 0.4;
    this.rt.setSize(Math.max(8, Math.round(w * share)), Math.max(8, Math.round(h * share)));
  }

  /** Switching the mirror off also gives its memory back. */
  setMirror(mirror: Plan['mirror']): void {
    if (mirror === this.mirror) return;
    this.mirror = mirror;
    this.odd = false;
    this.rt.dispose();
    this.rt.samples = mirror === 'full' ? 4 : 0;
    this.resize(this.size.w, this.size.h);
  }

  setExtent(x: number, z: number): void {
    this.uniforms.uExtent!.value.set(x, z);
    this.uniforms.uReach!.value = Math.min(x, z);
  }

  /** suit -1 returns to the idle mood. power 0..1 scales the visible shockwave. */
  recolor(suit: number, power: number, origin: Vector3): void {
    if (!this.theme || suit === this.current) return;
    this.current = suit;
    for (const key of ['edge', 'mid', 'hot', 'line'] as const) this.from[key].copy(this.to[key]);
    setMood(this.to, suit < 0 ? this.theme.idle : this.theme.suits[suit]!);
    this.uniforms.uOrigin!.value.set(origin.x, origin.z);
    this.uniforms.uWave!.value = 0;
    this.uniforms.uPower!.value = power;
    this.speed = power > 0.6 ? 11 : 15;
  }

  get lineColor(): Color {
    return this.to.line;
  }
  get hotColor(): Color {
    return this.to.hot;
  }

  update(dt: number, time: number): void {
    const u = this.uniforms;
    u.uTime!.value = time;
    // What scrolls, turns or drips keeps its own clock, so Eye-Comfort can slow it down without a jump.
    u.uFlow!.value += dt * (1 - 0.7 * light.uCalm.value);
    if (u.uWave!.value < 40) u.uWave!.value += dt * (this.speed + u.uWave!.value * 0.9);
    u.uPulse!.value *= Math.exp(-dt * 5);
    if (this.look?.inlay?.userData.here) u.uInk!.value = Math.min(1.1, u.uInk!.value + dt * 1.1);
  }

  /**
   * Renders the mirrored world before the main pass. The simple mirror skips every other frame: its last image keeps the
   * camera it was taken with, so it stays in place on the table.
   */
  renderMirror(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    if (this.mirror === 'off' || light.uGlowK.value < 0.004) return;
    if (this.mirror === 'simple' && (this.odd = !this.odd) === false) return;
    const cam = this.mirrorCam;
    const pos = POS.setFromMatrixPosition(camera.matrixWorld);
    const dir = DIR.set(0, 0, -1).transformDirection(camera.matrixWorld);
    const up = UP.set(0, 1, 0).transformDirection(camera.matrixWorld);
    pos.y *= -1;
    dir.y *= -1;
    up.y *= -1;
    cam.position.copy(pos);
    cam.up.copy(up);
    cam.lookAt(dir.add(pos));
    cam.updateMatrixWorld(true);
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.tex
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix)
      .multiply(cam.matrixWorldInverse);

    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    cardUniforms.uMirror.value = 1;
    renderer.setRenderTarget(this.rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    cardUniforms.uMirror.value = 0;
    renderer.shadowMap.autoUpdate = auto;
  }
}
