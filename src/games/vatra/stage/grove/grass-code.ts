import { NOISE } from '../glsl';
import { WIND } from '../glsl-wind';
import { PRESSED } from '../trod';
import { ROWS } from './kinds';
import { KINDS, SCARS } from './turf';

/** Metres along the side of a tile, and layers of blades that lie on top of each other where it is thickest. */
export const TILE = 2;
export const LAYERS = 16;

/**
 * How much of the grass is left at a distance (metres from the eye): what goes makes what stays wider. The same sum is done in grass.ts to
 * know how many layers a tile needs. x: metres up to which all of it is there, y: how fast it thins out.
 */
export const KEEP = 'float keep(float d) { float q = max(d - uGrass.x, 0.0) / uGrass.y; return 1.0 / (1.0 + q * sqrt(q) + q * 0.6); }';
export const kept = (d: number, from: number, by: number): number => {
  const q = Math.max(d - from, 0) / by;
  return 1 / (1 + q * Math.sqrt(q) + q * 0.6);
};

const HEAD = /* glsl */ `
/** position: which side of the blade (-1, 1), how far up (0 to 1), its number. aBlade: where in the tile, its place in the row of those that come first, a number of its own. */
attribute vec4 aBlade;
/** The corner of the tile, its dice, which layer. */
attribute vec4 iTile;
uniform float uTime, uIso;
uniform vec3 uEye, uHero, uUp, uRight;
/** From where on it thins out, how fast, how far it is drawn at all, how much of it there is. */
uniform vec4 uGrass;
uniform sampler2D uBed;
${NOISE.replace('uniform highp sampler3D uGrain;', '').replace(/float noise\(vec3 x\)[\s\S]*?\n}\n/, '')}
${WIND}
${PRESSED}
${KINDS}
${SCARS}
${KEEP}
vec4 dice4(vec2 p) {
  vec4 q = fract(vec4(p.xyx, p.y + p.x) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
`;

/** Where a corner of a blade is, for the picture and for its shadow. */
const BLADE = /* glsl */ `
/** What a corner knows afterwards. */
vec3 gRoot, gPos, gNor, gBow;
vec4 gOwn, gScar;
float gUp, gWide, gHigh, gThick, gDry, gShow, gFar;
int gKind;
bool blade() {
  // Every layer is the same blades turned, mirrored and moved, so nobody sees them twice.
  vec4 t = dice4(iTile.zw * 7.31 + iTile.xy * 0.173);
  vec2 q = fract(aBlade.xy + t.xy);
  if (t.z > 0.5) q = q.yx;
  if (fract(t.z * 2.0) > 0.5) q.x = 1.0 - q.x;
  if (t.w > 0.5) q.y = 1.0 - q.y;
  vec2 xz = iTile.xy + q * ${TILE.toFixed(1)};
  gOwn = dice4(vec2(aBlade.w * 911.0 + iTile.w * 17.0, iTile.z * 61.0 + 3.0));
  // Tufts: the nearest of four middles.
  const float C = 0.34;
  vec2 cell = floor(xz / C - 0.5), mid = vec2(0.0);
  float best = 9.0;
  vec4 tuft = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 c = cell + vec2(float(i & 1), float(i >> 1));
    vec4 h = dice4(c + 0.5);
    vec2 m = (c + 0.18 + 0.64 * h.xy) * C;
    float d = dot(m - xz, m - xz);
    if (d < best) { best = d; mid = m; tuft = h; }
  }
  ivec2 k2 = sorts(mid + (tuft.zw - 0.5) * 0.7);
  gKind = tuft.w > 0.8 || gOwn.w > 0.9 ? k2.y : k2.x;
  if (gKind == 0) return false;
  vec4 form = uSorts[gKind * ${ROWS}];
  float last = uSorts[gKind * ${ROWS} + 3].a, bunch = fract(last) / 0.99;
  int shape = int(last);
  xz = mix(xz, mid + (xz - mid) * 0.42, bunch);
  vec4 m = textureLod(uMeadow, meadowAt(xz), 0.0), bed = textureLod(uBed, meadowAt(xz), 0.0);
  // Not in the riser of a step, nor in stone.
  if (bed.w < 0.02 || abs(bed.z) < 0.05) return false;
  gThick = m.r * mix(1.0, 0.45 + 1.1 * tuft.z, bunch);
  gDry = m.b;
  vec3 root = vec3(xz.x, bed.z > 0.0 ? bed.x : bed.y, xz.y);
  gFar = distance(root, uEye);
  float left = keep(gFar), rank = (iTile.w + aBlade.z) / ${LAYERS.toFixed(1)}, will = gThick * left * uGrass.w;
  gShow = smoothstep(0.0, 0.05 + 0.1 * will, will - rank) * smoothstep(uGrass.z, uGrass.z - 6.0, gFar);
  if (gShow <= 0.0) return false;
  gScar = scars(xz);
  vec2 trod = pressed(xz);
  float burnt = smoothstep(0.12, 0.9, gScar.z), cut = max(gScar.w, 0.0);
  float high = m.g * 1.6 * form.x * (0.5 + 0.62 * gOwn.x) * mix(1.0, 0.62 + 0.76 * tuft.z, bunch);
  high *= mix(1.0, 0.14, trod.x) * gShow;
  high = mix(high, min(high, 0.05 + 0.03 * gOwn.y), max(burnt, cut));
  gHigh = high;
  // Out of the middle of its tuft, and a little as it likes.
  vec2 out2 = xz - mid;
  out2 = out2 / (length(out2) + 0.03) * bunch;
  float a = gOwn.y * 6.2832;
  out2 += vec2(cos(a), sin(a)) * (1.05 - 0.55 * bunch);
  out2 = normalize(out2 + 1e-4);
  float bow = form.z * (0.35 + 0.95 * gOwn.z) * (1.0 + 0.35 * gDry);
  // Frost makes it stiff.
  float stiff = clamp(-gScar.w, 0.0, 1.0);
  vec3 tip = vec3(out2.x * sin(bow), cos(bow), out2.y * sin(bow));
  float lie = min(length(gScar.xy), 1.0) * (0.86 + 0.14 * gOwn.x);
  if (lie > 0.01) {
    vec3 flat3 = vec3(gScar.x, 0.0, gScar.y) / max(length(gScar.xy), 1e-3) + vec3(out2.x, 0.16 + 0.22 * gOwn.w, out2.y) * 0.5;
    tip = normalize(mix(tip, normalize(flat3), lie));
  }
  vec3 air = high > 0.02 ? wind(root, high * form.w * (0.65 + 0.7 * gOwn.x) * (1.0 - lie * 0.7) * (1.0 - stiff * 0.85), gOwn.w) : vec3(0.0);
  vec3 p1 = (vec3(0.0, 0.52, 0.0) * (1.0 - lie * 0.8) + tip * 0.12) * high + air * 0.3, p2 = tip * high * 0.96 + air;
  p2.y = max(p2.y, 0.015);
  float u = position.y;
  gUp = u;
  vec3 p = 2.0 * (1.0 - u) * u * p1 + u * u * p2, along = normalize((1.0 - u) * p1 + u * (p2 - p1) + vec3(0.0, 1e-4, 0.0));
  gBow = along;
  // It turns its flat side anywhere, and to the eye when one would see only its edge.
  float face = a + 1.57 + (gOwn.w - 0.5) * 2.4;
  vec3 side = normalize(cross(along, vec3(cos(face), 0.12, sin(face))));
  vec3 V = normalize(uEye - root - p), across = cross(V, along);
  across /= max(length(across), 1e-3);
  float s = dot(side, across) < 0.0 ? -1.0 : 1.0;
  side = normalize(mix(side, across * s, 0.36));
  float w = form.y * (0.7 + 0.6 * gOwn.x);
  // What stays has to cover as much as all did, and nothing is thinner than most of a dot.
  w *= pow(1.0 / max(left, 0.02), 0.62);
  w = max(w, gFar * mix(0.0008, 0.0004, uIso));
  float swell = shape == 1 ? 1.0 - 0.75 * u : shape == 2 ? 0.25 + 3.0 * u * (1.0 - u) : shape == 3 ? mix(0.6, 1.0, step(0.72, u)) * (1.0 - 0.5 * u) : (1.0 - u * u * u) * mix(0.72, 1.0, min(u * 4.0, 1.0));
  if (cut > 0.4) swell = max(swell, 0.8);
  gWide = w;
  gRoot = root;
  gPos = root + p + side * w * 0.5 * swell * position.x;
  vec3 n = normalize(cross(side, along));
  if (dot(n, V) < 0.0) n = -n;
  gNor = normalize(n + side * position.x * 0.55);
  return true;
}
`;

export const GRASS_CODE = {
  vertex: /* glsl */ `
${HEAD}
${BLADE}
varying vec3 vPos, vNor, vAlb, vGlow;
/** How far up, how open it lies there, how rough, how much light gets through. */
varying vec4 vHow;
void main() {
  if (!blade()) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 root = uSorts[gKind * ${ROWS} + 1], tip = uSorts[gKind * ${ROWS} + 2], dry = uSorts[gKind * ${ROWS} + 3];
  float u = gUp;
  // Dry ones first at their tips; some have died altogether.
  float old = clamp(gDry * (0.55 + 0.9 * gOwn.z) + (gOwn.x > 0.9 ? 0.5 : 0.0) - 0.15, 0.0, 1.0);
  vec3 hue = mix(root.rgb, tip.rgb, smoothstep(0.0, 0.85, u));
  hue = mix(hue, dry.rgb * mix(0.55, 1.0, u), old * mix(0.55, 1.0, u));
  hue *= 0.78 + 0.44 * gOwn.w;
  hue *= 1.0 + 0.3 * u * u;
  float cold = clamp(-gScar.w, 0.0, 1.0), fire = gScar.z, black = smoothstep(0.1, 0.7, fire);
  hue = mix(hue, vec3(0.5, 0.58, 0.65), cold * (0.35 + 0.5 * u));
  hue = mix(hue, vec3(0.011, 0.009, 0.008), black * 0.94);
  vAlb = hue;
  vPos = gPos;
  // From far away a meadow is lit like the ground it stands on.
  float far = smoothstep(4.0, 26.0, gFar);
  vNor = normalize(mix(gNor, vec3(gNor.x * 0.4, 1.0, gNor.z * 0.4), 0.3 + 0.38 * far));
  // Between the blades it is dark. A thick meadow is darker than a thin one, and a trodden one lets light in.
  float deep = gThick * clamp(gHigh * 3.6, 0.15, 1.0) * (1.0 - 0.5 * min(length(gScar.xy), 1.0)), open = 1.0 - deep * (1.0 - smoothstep(0.0, 0.92, u)) * 0.86;
  vHow = vec4(u, open, mix(root.a, 0.35, cold * 0.6), fract(tip.a * 0.5) * 2.0);
  float beat = 0.75 + 0.25 * sin(uTime * 0.7 + gOwn.x * 6.3 + gRoot.x * 0.5);
  vGlow = (tip.a >= 2.0 ? tip.rgb * vec3(0.5, 1.6, 1.7) * u * u * beat * (1.0 - black) : vec3(0.0));
  // The rim of the fire.
  float ember = smoothstep(0.035, 0.12, fire) * smoothstep(0.98, 0.35, fire);
  vGlow += vec3(1.0, 0.27, 0.035) * ember * (0.5 + 2.4 * u) * (0.6 + 0.4 * sin(uTime * 9.0 + gOwn.y * 20.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(gPos, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vNor, vAlb, vGlow;
varying vec4 vHow;
void main() {
  vec3 N = normalize(vNor);
  // Its middle rib and fine lines along it.
  Surface s = surface(vAlb * mix(0.5, 1.0, vHow.y), vHow.z, 0.0, vHow.y);
  s.scatter = vHow.w * mix(0.4, 1.0, vHow.x);
  s.scatterHue = vAlb * vec3(1.35, 1.25, 0.6) * mix(0.35, 1.0, vHow.y);
  DRY = 0.7;
  vec3 c = shade(s, vPos, N, vec3(0.0, 1.0, 0.0)) + vGlow;
  // Tips stand in the light of the sky, even where the sun does not come.
  int land = int(clamp(ZONE, 0.0, 1.0) + 0.5);
  c += vAlb * uSky[land] * vHow.x * vHow.x;
  gl_FragColor = done(fogged(c, vPos));
}`,
  shade: /* glsl */ `
${HEAD}
${BLADE}
void main() {
  if (!blade() || gHigh < 0.06) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(gPos, 1.0);
}`,
};
