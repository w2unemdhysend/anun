import { MARK, PRE, RUNES, WEB } from './glsl-fx';
import { DIM, SIGHT } from './glsl-sight';
import { GROUND } from './glsl-liquid';
import { SEEN } from './glsl-seen';

/** Metres by which the plate of a mark is wider than the mark: room for the dark seam around a danger, and for stones that stand out. */
export const ROOM = 0.24;
/** So far a mark climbs and sinks with the ground. Beyond that there is a wall, or a hole. */
const STEP = 2.2;

/** All signs that lie on the ground. */
export const marks = (noise: string, tone: string) => ({
  vertex: /* glsl */ `
attribute vec4 iAt, iForm, iHue, iMore;
uniform vec3 uEye;
varying float vDim;
varying vec3 vPos;
flat varying vec4 vForm, vHue, vMore, vMid;
${GROUND}
void main() {
  vMid = vec4(iAt.xyz, max(iAt.w, 0.01));
  // Each point of it asks for itself.
  vDim = 1.0;
  vForm = iForm; vHue = iHue; vMore = iMore;
  float c = cos(iForm.x), s = sin(iForm.x);
  vec2 q = position.xy * (vec2(1.0, iMore.x) * iAt.w + ${ROOM.toFixed(2)});
  vec3 w = vec3(iAt.x + c * q.x - s * q.y, iAt.y, iAt.z + s * q.x + c * q.y);
  float g = relief(w.xz).r;
  if (abs(g - iAt.y) < ${STEP.toFixed(1)}) w.y = g + 0.03;
  vPos = w;
  vec4 p = viewMatrix * vec4(w, 1.0);
  // Nearer to the eye than the ground it lies on.
  p.xyz *= 1.0 - iMore.w;
  gl_Position = projectionMatrix * p;
}`,
  fragment: /* glsl */ `
${PRE(noise, tone)}
${GROUND}
uniform float uIsoMaskWeight;
${SIGHT}
${SEEN}
varying vec3 vPos;
/** Which way, what, two numbers of its own. The third of vMore is one more. vMid: the middle, and how far it reaches in metres. */
flat varying vec4 vForm, vHue, vMore, vMid;
float px;
/** How much of this number one dot of the picture takes up. Where something stands before the ground it would jump. */
float dot_(float e, float unit) { return min(fwidth(e), px * 2.5 / unit) + 1e-4; }
float band(float x, float at, float w) { return smoothstep(w, 0.0, abs(x - at)); }
${RUNES}
${WEB}
/** Signs in a row: how far along it, in cells, and across, from -1 to 1. wide: how wide a cell is against half its height. */
float row(float along, float across, float wide, float seed) {
  float c = floor(along);
  return strokes(vec2(abs(along - c - 0.5) * wide, across), int(hash(vec3(c, seed, 2.0)) * 8.0));
}
/** Seen from the side a liquid shines, seen from above one looks into it. */
float skim(vec3 p) { float y = abs(normalize(uEye - p).y); return (1.0 - y) * (1.0 - y) * (1.0 - y); }

/**
 * Danger, always the same way: a hard line with teeth or signs on its inner side, and a slanted hatch that fills it as the time runs out.
 * e: metres to the edge, above zero inside. along: metres along the edge. much: how far away from its beginning this point is, 0 to 1. size: how many metres that is.
 */
vec4 danger(vec3 P, float e, float along, float much, float size, float share, float signs, float turn) {
  float w = dot_(e, 1.0), thin = max(0.030, w * 0.8), in_ = smoothstep(-w, w, e);
  float edge = smoothstep(thin + w, thin * 0.6, abs(e - thin)), halo = exp(-abs(e - thin) * 5.5);
  float full = smoothstep(share + 0.012, share - 0.012, much), front = (share - much) * size;
  front = share < 0.995 ? exp(-max(front, 0.0) * 3.4) * full : 0.0;
  float slant = dot(P.xz, vec2(cos(turn + 0.7854), sin(turn + 0.7854))) * 3.1, sw = dot_(slant, 0.32);
  float hatch = smoothstep(0.24 + sw, 0.20 - sw * 0.5, abs(fract(slant) - 0.5)) * smoothstep(0.9, 0.3, sw);
  float grain = 0.72 + 0.56 * noise(P * 4.0), late = smoothstep(0.72, 1.0, share);
  float marks_, lit_;
  if (signs > 0.5) {
    float tall = 0.15, c = 0.40, cell = floor(along / c);
    marks_ = strokes(vec2(abs(along / c - cell - 0.5) * c, e - 0.29) / tall, int(hash(vec3(cell, signs, 2.0)) * 8.0)) + band(e, 0.52, 0.014 + w) * 0.8;
    lit_ = 1.0;
  } else {
    float t = abs(fract(along / 0.36) - 0.5) * 2.0;
    marks_ = smoothstep(-w, w, 0.20 * (1.0 - t) - (e - thin * 2.0)) * in_;
    lit_ = 0.75;
  }
  vec3 hot = mix(vHue.rgb, vec3(1.0, 0.62, 0.36), 0.42);
  vec3 c = hot * edge * (1.25 + 0.5 * late) + vHue.rgb * in_ * (halo * 0.30 + marks_ * (0.40 + 0.5 * share) * lit_ + 0.035);
  c += vHue.rgb * in_ * full * grain * (0.06 + hatch * (0.17 + 0.16 * late) + late * 0.07) + hot * front * in_ * 0.42;
  // A dark ground under all of it, or nobody could see it on snow.
  float rim = signs > 0.5 ? smoothstep(0.62, 0.50, e) : smoothstep(0.30, 0.12, e);
  float cover = mix(smoothstep(-0.20, 0.0, e) * 0.62, 0.34 + 0.40 * rim + 0.10 * full, in_);
  return vec4(c, cover) * vHue.a;
}

void main() {
  int k = int(vForm.y + 0.5);
  float size = vMid.w, co = cos(vForm.x), si = sin(vForm.x);
  px = max(length(dFdx(vPos.xz)), length(dFdy(vPos.xz)));
  vec3 P = vPos;
  #ifdef DEPTHS
  P = uEye + (vPos - uEye) * (seen() * gl_FragCoord.w);
  // What stands on the ground is not the ground: it is higher, and upright. A cloak, a boot, the foot of a wall.
  float over = P.y - relief(P.xz).r;
  vec3 up = cross(dFdy(P), dFdx(P));
  if (over > 0.30 || over < -0.6 || (over > 0.11 && abs(up.y) < 0.42 * length(up))) discard;
  #else
  if (relief(vPos.xz).r < vPos.y - 0.7) discard;
  #endif
  vec2 off = P.xz - vMid.xz;
  vec2 vAt = vec2(co * off.x + si * off.y, co * off.y - si * off.x) / size / vec2(1.0, vMore.x);
  float r = length(vAt), th = atan(vAt.y, vAt.x), a = vForm.z, b = vForm.w, fw = dot_(r, size) * 1.4;
  vec3 c = vec3(0.0);
  float cover = 0.0;
  if (k == ${MARK.blob}) {
    cover = vHue.a * pow(max(0.0, 1.0 - r), 1.4);
  } else if (k == ${MARK.arc} || k == ${MARK.ring}) {
    // The nearest edge: the round one, or one of the two sides.
    float R = r * size, e = size - R, along = th * size;
    if (k == ${MARK.arc}) {
      float gap = a - abs(th), side = gap < 1.5708 ? sin(gap) * R : R;
      if (side < e) { e = side; along = R; }
    }
    if (e < -0.22) discard;
    vec4 d = danger(P, e, along, r, size, b, vMore.z, vForm.x);
    c = d.rgb; cover = d.a;
  } else if (k == ${MARK.lane}) {
    float L = 2.0 * size, W = vMore.x * size, q = vAt.x * 0.5 + 0.5, across = abs(vAt.y) * W;
    float side = W - across, end = L - q * L, back = q * L, e = min(side, min(end, back)), along = side < min(end, back) ? q * L : across;
    if (e < -0.22) discard;
    vec4 d = danger(P, e, along, q, L, b, vMore.z, vForm.x);
    // Arrows run the way it will come.
    float w = dot_(q * L, 1.0), dart = abs(fract((q * L + across * 0.8 - uTime * 1.6) / 1.5) - 0.5) * 1.5;
    c = d.rgb + vHue.rgb * vHue.a * smoothstep(0.13 + w, 0.09, dart) * smoothstep(0.55, 0.75, min(side, end)) * (0.16 + 0.22 * b);
    cover = d.a;
  } else if (k == ${MARK.charge}) {
    // Where a ring will start: arrows that point away from the middle, more and more of them. b fills it.
    float w = fw, t = abs(fract(th / 6.2832 * 12.0) - 0.5) * 2.0;
    float bar = 0.0;
    for (int i = 0; i < 3; i++) { float at = 0.52 + 0.21 * float(i); bar += band(r + (1.0 - t) * 0.11, at, 0.022 + w) * (0.32 + 1.1 * step(at - 0.12, 0.36 + 0.62 * b)); }
    c = vHue.rgb * vHue.a * (bar * step(t, 0.84) + band(r, 0.34 - w, w + 0.02) * 1.2 + smoothstep(b * 0.34 + 0.01, b * 0.34 - 0.01, r) * 0.5);
    cover = smoothstep(1.06, 0.96, r) * 0.46 * vHue.a;
  } else if (k == ${MARK.aim}) {
    float w = fw;
    float ring = band(r, 0.9 - w, w + 0.012) * 0.7;
    float turn = th + uTime * 0.4;
    float ticks = smoothstep(0.12, 0.07, abs(fract(turn / 1.5708) - 0.5) * 1.5708) * smoothstep(0.62, 0.68, r) * smoothstep(0.9, 0.86, r);
    c = vHue.rgb * vHue.a * (ring + ticks + 0.5 * smoothstep(0.1, 0.05, r));
    cover = (ring + ticks) * 0.4 * vHue.a;
  } else if (k == ${MARK.landing}) {
    // What somebody of us does has round beads, never teeth.
    float w = fw, n = floor(6.2832 * size / 0.42 + 0.5), f = (fract((th + uTime * 0.35) / 6.2832 * n) - 0.5) * 6.2832 / n;
    float bead = smoothstep(0.075 + px, 0.055, length(vec2(f * r, r - 0.955)) * size);
    c = vHue.rgb * vHue.a * (bead * 1.1 + band(r, 0.955 - 0.13 / size, w + 0.008 / size) * 0.55 + smoothstep(1.0, 0.2, r) * 0.05 * step(r, 0.96) + smoothstep(0.62, 0.95, r) * step(r, 0.955) * 0.10);
    cover = (smoothstep(1.02, 0.98, r) * smoothstep(0.7, 0.95, r) * 0.40 + 0.10 * step(r, 0.98)) * vHue.a;
  } else if (k == ${MARK.reach}) {
    // How far something carries: a thin broken line with a few small arrows outwards.
    float e = (1.0 - r) * size, w = dot_(e, 1.0), n = floor(6.2832 * size / 1.1 + 0.5), f = abs(fract(th / 6.2832 * n + uTime * 0.02) - 0.5);
    float dash = smoothstep(0.36, 0.33, f), dart = smoothstep(0.05 + w, 0.03, abs(e - 0.10 - f * 0.9)) * step(f, 0.11) * step(fract(floor(th / 6.2832 * n + uTime * 0.02) / 4.0), 0.1);
    c = vHue.rgb * vHue.a * (smoothstep(0.022 + w, 0.012, abs(e - 0.05)) * dash * 0.75 + dart * 0.8 + exp(-max(e, 0.0) * 1.6) * step(0.0, e) * 0.05);
    cover = smoothstep(0.09 + w, 0.03, abs(e - 0.05)) * dash * 0.38 * vHue.a;
  } else if (k == ${MARK.fire}) {
    // Burnt ground: black, with coals that breathe and cracks that glow.
    float n = noise(vec3(P.xz * 2.1, uTime * 0.35)), m = noise(vec3(P.xz * 5.6, uTime * 0.6 + 4.0)), q = smoothstep(1.0, 0.62, r + (n - 0.5) * 0.42 + (m - 0.5) * 0.16);
    vec2 bend = P.xz + (vec2(noise(vec3(P.xz * 1.3, 3.0)), noise(vec3(P.xz * 1.3 + 9.0, 5.0))) - 0.5) * 1.1;
    float s1 = 1.0 - abs(2.0 * noise(vec3(bend * 1.7, 2.0 + uTime * 0.03)) - 1.0), s2 = 1.0 - abs(2.0 * noise(vec3(bend * 4.6 + 3.0, uTime * 0.05)) - 1.0);
    float seam = smoothstep(0.80, 0.99, s1) * (0.45 + 0.55 * s2) + smoothstep(0.90, 1.0, s2) * smoothstep(0.45, 0.8, s1) * 0.7, coal = smoothstep(0.50, 0.86, n * 0.6 + m * 0.5);
    float breath = 0.45 + 0.95 * noise(vec3(P.xz * 0.9, uTime * 0.7));
    // Tongues lie flat on it and lick outwards.
    float lick = noise(vec3(vec2(cos(th), sin(th)) * 2.6 + P.xz * 0.5, r * 3.2 - uTime * 1.6)) * 0.6 + noise(vec3(P.xz * 3.7, r * 5.0 - uTime * 2.4)) * 0.4;
    float heat = (seam * 0.50 + coal * 0.55 + smoothstep(0.50, 0.80, lick) * 0.55) * breath;
    c = mix(vec3(0.55, 0.028, 0.002), vec3(1.0, 0.36, 0.06), smoothstep(0.15, 1.05, heat)) * heat * q * 1.2 * vHue.a + vec3(1.0, 0.2, 0.02) * q * 0.035 * vHue.a;
    c += vec3(1.0, 0.30, 0.05) * smoothstep(0.0, 0.25, q) * smoothstep(0.75, 0.3, q) * 0.36 * lick * vHue.a;
    cover = q * 0.70 * vHue.a;
  } else if (k == ${MARK.light}) {
    // Blessed ground: a flower of light, a string of beads around it.
    float n = noise(vec3(P.xz * 1.7, uTime * 0.4)), w = fw, m = floor(6.2832 * size / 0.5 + 0.5), f = (fract((th - uTime * 0.12) / 6.2832 * m) - 0.5) * 6.2832 / m;
    float bead = smoothstep(0.065 + px, 0.045, length(vec2(f * r, r - 0.955)) * size);
    float leaf = abs(r - (0.52 + 0.30 * abs(cos(th * 4.0 + uTime * 0.05)))), leaf2 = abs(r - (0.36 + 0.24 * abs(sin(th * 4.0 - uTime * 0.05))));
    c = vHue.rgb * vHue.a * (bead * 0.9 + (smoothstep(w + 0.016, 0.0, leaf) + smoothstep(w + 0.012, 0.0, leaf2) * 0.7) * 0.42 + band(r, 0.87, w + 0.006) * 0.4 + smoothstep(1.0, 0.0, r) * (0.05 + 0.16 * n) + smoothstep(0.7, 1.0, r) * step(r, 0.97) * 0.08);
    cover = smoothstep(1.0, 0.94, r) * 0.16 * vHue.a;
  } else if (k == ${MARK.cold}) {
    // Frost that grows inwards from its edge like ferns on a window.
    float n = noise(vec3(P.xz * 1.6, 3.0)), m = noise(vec3(P.xz * 6.5, 1.0)), w = fw;
    float rib = abs(fract(th / 6.2832 * 14.0 + (n - 0.5) * 0.35) - 0.5) * 2.0, barb = abs(fract(r * size * 2.6 - rib * 1.6) - 0.5) * 2.0;
    float fern = max(smoothstep(0.10, 0.0, rib), smoothstep(0.24, 0.0, barb) * smoothstep(0.75, 0.1, rib) * 0.6) * smoothstep(0.20, 0.75, r + (m - 0.5) * 0.3) * step(r, 0.99);
    float glint = smoothstep(0.80, 0.92, noise(vec3(P.xz * 11.0, uTime * 0.5)));
    c = vHue.rgb * vHue.a * (fern * 0.34 + band(r, 0.965 - w + (m - 0.5) * 0.03, w + 0.02) * 0.6 + smoothstep(1.0, 0.45, r) * 0.05 * (0.4 + n) + glint * 0.5 * step(r, 0.97));
    cover = smoothstep(1.0, 0.9, r) * (0.16 + 0.2 * fern) * vHue.a;
  } else if (k == ${MARK.wave}) {
    float at = 1.0 - (1.0 - b) * (1.0 - b);
    // Half a metre wide at most, and never a full disc: while it is small it is thin.
    float wide = min(min(0.13, 0.55 / size) * (1.0 - b) + 0.03, at * 0.45);
    float ring = smoothstep(at - wide, at, r) * smoothstep(at + 0.02, at, r), thin = band(r, at, 0.012 + fw);
    float n = 0.55 + 0.7 * noise(vec3(cos(th) * 4.0, sin(th) * 4.0, b * 3.0 + a)), ray = noise(vec3(cos(th) * 17.0, sin(th) * 17.0, a));
    c = vHue.rgb * vHue.a * (ring * n * (0.35 + 0.9 * ray) + thin * 0.9) * (1.0 - b) * (0.45 + 0.75 * smoothstep(0.0, 0.35, b));
    cover = ring * (1.0 - b) * 0.34 * vHue.a;
  } else if (k == ${MARK.strike}) {
    // How far a blow from above has reached: out in a third of the time, and there the broken line stands until it dies.
    float at = 1.0 - pow(1.0 - min(1.0, b * 3.0), 3.0), dies = 1.0 - smoothstep(0.35, 1.0, b);
    float n = noise(vec3(cos(th) * 5.0, sin(th) * 5.0, a)), jag = noise(vec3(cos(th) * 21.0, sin(th) * 21.0, a)), ray = noise(vec3(cos(th) * 30.0, sin(th) * 30.0, a));
    float line = band(r, at * 0.975 - jag * 0.02, min(0.03, 0.09 / size) + fw) * smoothstep(0.22, 0.5, n + 0.25);
    float tail = smoothstep(at - 0.5, at, r) * step(r, at) * ray * ray;
    c = vHue.rgb * vHue.a * dies * (line * 1.25 + tail * 0.42 * (1.0 - 0.7 * smoothstep(0.2, 0.7, b)));
    cover = vHue.a * dies * (line * 0.5 + tail * 0.4);
  } else if (k == ${MARK.vent}) {
    float beat = fract(uTime * 0.55), w = fw;
    float rings = band(r, 0.93 - w, w + 0.02) + band(r, 0.62, w + 0.012) * step(0.18, abs(fract(th * 6.0 / 6.2832 + uTime * 0.08) - 0.5));
    // Signs that belong to no script.
    float cell = floor((th + 3.1416) / 0.5236), f = fract((th + 3.1416) / 0.5236) - 0.5, h = hash(vec3(cell, 4.0, 2.0));
    float sign = strokes(vec2(abs(f) * 0.5236 * r, r - 0.775) / 0.085, int(h * 4.0));
    c = vHue.rgb * vHue.a * (rings * 0.9 + sign * 0.8 + band(r, beat * 0.9, 0.09) * (1.0 - beat) * 0.8 + smoothstep(0.9, 0.0, r) * 0.16);
    cover = smoothstep(1.0, 0.94, r) * 0.2 * vHue.a;
  } else if (k == ${MARK.scorch}) {
    float n = noise(vec3(P.xz * 3.0, a * 9.0)) * 0.6 + noise(vec3(P.xz * 8.0, a)) * 0.4;
    float q = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.7);
    cover = q * 0.72 * vHue.a;
    c = vec3(1.0, 0.25, 0.04) * smoothstep(0.62, 0.8, n) * q * b * 1.6;
  } else if (k == ${MARK.own}) {
    float w = fw;
    c = vHue.rgb * vHue.a * (band(r, 0.92 - w, w + 0.02) * (0.55 + 0.45 * smoothstep(0.5, 1.6, abs(th))) + smoothstep(0.35, 0.05, abs(th)) * band(r, 0.96, 0.07));
    cover = band(r, 0.92, w * 2.0 + 0.07) * 0.36 * vHue.a;
  } else if (k == ${MARK.rift}) {
    float n = noise(vec3(vAt * 5.0, uTime * 0.7)), w = fw;
    float signs = row((th + 3.1416) / 6.2832 * 18.0 - uTime * 0.12, (r - 0.84) / 0.075, 6.2832 * 0.84 / 18.0 / 0.075, 3.0);
    c = vHue.rgb * vHue.a * (band(r, 0.96 - w, w + 0.010) + band(r, 0.72, w + 0.006) * 0.8 + signs * 0.8 + smoothstep(1.0, 0.1, r) * 0.26 * n + smoothstep(0.72, 0.0, r) * 0.16);
    cover = smoothstep(1.0, 0.92, r) * 0.24 * vHue.a;
  } else if (k == ${MARK.spore}) {
    // Moss that has come up in a hurry.
    float n = noise(vec3(P.xz * 1.6, a * 9.0)) * 0.6 + noise(vec3(P.xz * 5.5, a)) * 0.4;
    float q = smoothstep(1.0, 0.45, r + (n - 0.5) * 0.7);
    float dots = smoothstep(0.74, 0.86, noise(vec3(P.xz * 7.0, a * 4.0))), felt = noise(vec3(P.xz * 19.0, a));
    c = vHue.rgb * vHue.a * q * (0.035 + 0.05 * felt + dots * 0.42 * (0.7 + 0.3 * sin(uTime * 1.6 + n * 9.0)) + band(r, 0.95, 0.03) * 0.16);
    cover = q * 0.62 * vHue.a;
  } else if (k == ${MARK.well}) {
    // Everything runs inwards along spirals.
    float turn = th / 6.2832, deep = log(max(r, 0.02));
    float s1 = fract(turn * 5.0 + deep * 1.15 + uTime * 0.42), s2 = fract(turn * 3.0 + deep * 0.8 + uTime * 0.27 + 0.4);
    float grain = noise(vec3(turn * 40.0, deep * 6.0 + uTime * 2.0, 3.0));
    float arms = pow(1.0 - abs(s1 - 0.5) * 2.0, 6.0) * (0.5 + grain) + pow(1.0 - abs(s2 - 0.5) * 2.0, 10.0) * 0.8;
    float w = fw, in_ = smoothstep(1.0 + w, 1.0, r);
    float R = size, tall = min(0.22, R * 0.09), at = 1.0 - tall * 1.8 / R, n = floor(6.2832 * at * R / (tall * 4.4));
    float signs = row((th + 3.1416) / 6.2832 * n + uTime * 0.12, (r - at) * R / tall, 6.2832 * at * R / n / tall, 5.0);
    c = vHue.rgb * vHue.a * (arms * smoothstep(1.0, 0.55, r) * smoothstep(0.02, 0.22, r) * 0.62 + band(r, 0.985 - w, w + 0.010) * 0.8 + signs * 0.55);
    cover = in_ * vHue.a * (0.16 + 0.68 * smoothstep(0.62, 0.05, r));
    c *= in_;
  } else if (k == ${MARK.stasis}) {
    // A clock that has stopped.
    float w = fw, in_ = smoothstep(1.0 + w, 1.0, r);
    float cell = abs(fract(th / 6.2832 * 48.0) - 0.5), hour = step(fract(floor(th / 6.2832 * 48.0 + 24.0) / 4.0), 0.1);
    float ticks = smoothstep(0.12 + w * 6.0, 0.06, cell) * step(0.9 - 0.10 * hour, r) * step(r, 0.965);
    float net = 1.0 - smoothstep(0.0, 0.06, web(P.xz * 0.8, 1.3));
    // Its hands: one for the hour, one for the minute, both at rest.
    float hand = min(line(vAt, vec2(0.0), vec2(0.34, 0.22)), line(vAt, vec2(0.0), vec2(-0.18, 0.56)));
    c = vHue.rgb * vHue.a * in_ * (band(r, 0.985 - w, w + 0.012) * 0.9 + ticks * 0.6 + band(r, 0.62, w + 0.006) * 0.35 + net * 0.10 * smoothstep(1.0, 0.3, r) + smoothstep(0.018 + w, 0.008, hand) * 0.6);
    cover = in_ * 0.26 * vHue.a;
  } else if (k == ${MARK.aura}) {
    // Holy ground: calm, and once in a while it beats. b is where in the beat it is.
    float w = fw, R = size, tall = 0.17, at = 0.93 - tall / R, n = floor(6.2832 * at * R / 0.86);
    float signs = row((th + 3.1416) / 6.2832 * n + uTime * 0.10, (r - at) * R / tall, 6.2832 * at * R / n / tall, 7.0);
    float gap = smoothstep(0.03, 0.08, abs(fract(th / 6.2832 * 6.0 - uTime * 0.02) - 0.5));
    float beat = 1.0 - (1.0 - b) * (1.0 - b), front = smoothstep(beat - 0.26, beat, r) * smoothstep(beat + 0.02, beat, r) * (1.0 - b);
    float grain = noise(vec3(P.xz * 2.4, uTime * 0.35));
    c = vHue.rgb * vHue.a * (band(r, 0.985 - w, w + 0.008) * gap * 0.7 + band(r, 0.93 - 2.0 * tall / R, w + 0.004) * 0.35 + signs * 0.42 + front * (0.35 + 0.5 * grain) + smoothstep(1.0, 0.1, r) * step(r, 0.985) * grain * 0.07);
    cover = step(r, 0.985) * 0.10 * vHue.a;
  } else if (k == ${MARK.affix}) {
    // What a champion carries around with it. a says which: thorns that suck, cracks that glow, a wheel of signs, waves that push away.
    float w = fw, ring = band(r, 0.96 - w, w + 0.016), n = noise(vec3(vAt * 3.2, uTime * 0.5 + 3.0));
    if (a < 0.5) {
      float t = abs(fract(th / 6.2832 * 11.0) - 0.5) * 2.0, thorn = smoothstep(0.08, 0.0, t - (r - 0.42) * 0.9) * step(0.42, r) * step(r, 0.95);
      float flow = pow(1.0 - abs(fract(r * 1.6 + uTime * 0.5 + n * 0.4) - 0.5) * 2.0, 3.0);
      c = vHue.rgb * (ring + thorn * (0.25 + 0.75 * flow));
    } else if (a < 1.5) {
      float seam = 1.0 - smoothstep(0.0, 0.11, web(P.xz * 2.1, 2.0));
      c = mix(vHue.rgb, vec3(1.0, 0.7, 0.3), seam * n) * (seam * (0.35 + 0.9 * n) * smoothstep(1.0, 0.7, r) + smoothstep(1.0, 0.2, r) * 0.12);
    } else if (a < 2.5) {
      float signs = row((th + 3.1416) / 6.2832 * 14.0 - uTime * 0.35, (r - 0.78) / 0.11, 6.2832 * 0.78 / 14.0 / 0.11, 11.0);
      c = vHue.rgb * (ring + signs * 0.9 + band(r, 0.60, w + 0.01) * 0.6);
    } else {
      float out_ = fract(uTime * 0.45), f = band(r, 0.35 + 0.65 * out_, 0.05) * (1.0 - out_);
      float dash = smoothstep(0.10, 0.16, abs(fract(th / 6.2832 * 16.0) - 0.5));
      c = vHue.rgb * (ring * dash + f * 0.9 + band(r, 0.72, w + 0.012) * dash * 0.5);
    }
    c *= vHue.a;
    cover = smoothstep(1.02, 0.85, r) * 0.34 * vHue.a;
  } else if (k == ${MARK.curse}) {
    // One piece of a large ring: a line, and one sign on its inner side. b is how much of the time is left, a where on the ring this piece stands.
    if (abs(vAt.x) > 1.0 || abs(vAt.y) > 1.0) discard;
    float y = vAt.y, w = dot_(y, size * vMore.x) * 1.4;
    float on_ = step(a, b), h = hash(vec3(floor(a * 97.0), 3.0, 5.0));
    float sign_ = strokes(vec2(abs(vAt.x) * 1.5708 / vMore.x / 0.5, (y + 0.1) / 0.5) * vec2(0.6366, 1.0), int(h * 8.0));
    float smoke = noise(vec3(P.xz * 1.2, uTime * 0.5));
    c = vHue.rgb * vHue.a * (band(y, 0.86, w + 0.05) * (0.45 + 0.9 * on_) + smoothstep(-1.0, 0.9, y) * step(y, 0.86) * 0.13 * smoke + sign_ * (0.22 + 1.1 * on_));
    cover = smoothstep(-1.0, 0.0, y) * smoothstep(1.0, 0.86, y) * 0.45 * vHue.a;
  } else if (k == ${MARK.sigil}) {
    // A wheel of signs: a holds how fast it turns, b how far it has opened.
    float R = r / max(b, 0.05), w = fw / max(b, 0.05);
    float signs = row((th + 3.1416) / 6.2832 * 16.0 + uTime * a, (R - 0.80) / 0.10, 6.2832 * 0.80 / 16.0 / 0.10, vMore.z);
    float mid = strokes(vec2(abs(vAt.x), -vAt.y) / 0.30 / max(b, 0.05), int(vMore.z + 0.5) % 8);
    float t = th - uTime * a * 0.39, star = band(abs(fract(t / 6.2832 * 4.0) - 0.5) * R, 0.0, 0.03) * step(0.45, R) * step(R, 0.66);
    c = vHue.rgb * vHue.a * step(R, 1.0) * (band(R, 0.97 - w, w + 0.010) + band(R, 0.66, w + 0.006) * 0.7 + signs * 0.9 + mid * 0.7 + star * 0.4 + smoothstep(1.0, 0.0, R) * 0.05);
    cover = smoothstep(1.0 + w, 1.0, R) * 0.26 * vHue.a;
  } else if (k == ${MARK.broken}) {
    // Now is the time to strike: b is how much of it is left.
    float w = fw, left = step((th + 3.1416) / 6.2832, b);
    float notch = smoothstep(0.44, 0.40, abs(fract(th / 6.2832 * 24.0) - 0.5));
    c = vHue.rgb * vHue.a * (band(r, 0.92 - w, w + 0.035) * notch * (0.16 + left) + band(r, 0.78, w + 0.008) * 0.5 + smoothstep(1.0, 0.0, r) * 0.10);
    cover = smoothstep(1.0, 0.95, r) * 0.34 * vHue.a;
  } else if (k == ${MARK.cascade}) {
    // Lightning that runs through water: the seams of a net, brightest where the front is.
    float net = 1.0 - smoothstep(0.0, 0.085, web(P.xz * 0.95 + a * 9.0, uTime * 2.4));
    float fine = 1.0 - smoothstep(0.0, 0.05, web(P.xz * 2.3 + a * 5.0, uTime * 3.1));
    float at = 1.0 - (1.0 - b) * (1.0 - b), near_ = smoothstep(at + 0.03, at - 0.02, r), front = smoothstep(at - 0.5, at, r) * near_;
    c = (vHue.rgb * (net * 1.2 + fine * 0.5) + vec3(0.8) * net * net * 0.6) * (front + 0.35 * near_) * (1.0 - b) * smoothstep(1.02, 0.9, r) * vHue.a * 1.6;
  } else if (k == ${MARK.revive}) {
    // Somebody kneels here for a friend. b fills it, sunwise from above. Beads, a seed that opens in the middle, and never a tooth.
    float w = fw, go = fract(0.5 - th / 6.2832 + 0.25), full = smoothstep(b + 0.004, b - 0.004, go);
    float n = 24.0, f = (fract(th / 6.2832 * n) - 0.5) * 6.2832 / n, bead = smoothstep(0.075 + px, 0.05, length(vec2(f * r, r - 0.93)) * size);
    float belt = smoothstep(0.80 - w, 0.80 + w, r) * smoothstep(0.88 + w, 0.88 - w, r), head = belt * smoothstep(0.05, 0.0, abs(go - b)) * step(0.005, b);
    float leaf = abs(r - (0.26 + 0.40 * b) * (0.62 + 0.38 * abs(cos(th * 3.0)))), seed = strokes(vec2(abs(vAt.x), vAt.y) / 0.24, 1);
    float rays = pow(0.5 + 0.5 * cos(th * 12.0 + uTime * 0.3), 6.0) * smoothstep(0.78, 0.2, r);
    c = vHue.rgb * vHue.a * (bead * (0.4 + 0.7 * full) + belt * (0.10 + 0.95 * full) + head * 0.9 + band(r, 0.77, w + 0.006) * 0.5 + smoothstep(w + 0.02, 0.0, leaf) * (0.35 + 0.5 * b) + seed * 0.8 + rays * 0.14 * b + smoothstep(0.8, 0.0, r) * (0.05 + 0.12 * b));
    cover = smoothstep(1.0, 0.95, r) * 0.36 * vHue.a;
  } else if (k == ${MARK.haven}) {
    // Whoever stands in here is safe. b is how much of its time is left: the beads go out one after the other.
    float e = (1.0 - r) * size, w = dot_(e, 1.0), n = floor(6.2832 * size / 0.55 + 0.5), at = (th + 3.1416) / 6.2832 * n, cell = floor(at), f = (at - cell - 0.5) * 6.2832 / n;
    float bead = smoothstep(0.10 + w, 0.07, length(vec2(f * r * size, e - 0.14))), on_ = step((cell + 0.5) / n, b);
    float scale = 1.0 - smoothstep(0.0, 0.05, abs(length(fract(P.xz * 0.8 + vec2(0.0, 0.5 * floor(P.x * 0.8))) - vec2(0.5, 0.0)) - 0.5));
    float breath = 0.75 + 0.25 * sin(uTime * 1.3);
    // The larger it is, the less of it is filled.
    float calm_ = mix(1.0, 0.45, smoothstep(4.0, 10.0, size));
    c = vHue.rgb * vHue.a * (bead * (0.18 + 0.95 * on_) + band(e, 0.30, w + 0.012) * 0.6 + (scale * 0.12 * smoothstep(3.2, 0.3, e) * step(0.3, e) + smoothstep(2.6, 0.0, e) * step(0.0, e) * 0.10 * breath) * calm_);
    cover = step(0.0, e) * (0.10 * calm_ + 0.28 * smoothstep(0.5, 0.2, e)) * vHue.a;
  } else if (k == ${MARK.web}) {
    // Threads: spokes that are never quite even, and rings that sag between them. a: which one.
    float n = 11.0, at = (th + 3.1416) / 6.2832 * n, cell = floor(at), f = at - cell, w = fw;
    float bent = (hash(vec3(cell, a, 1.0)) - 0.5) * 0.36 * 4.0 * f * (1.0 - f), spoke = min(f, 1.0 - f) * 6.2832 / n * r;
    float turns = r * 7.0 + 0.9 * 4.0 * f * (1.0 - f) * (0.5 + 0.5 * r) + bent * 2.0, ring = abs(fract(turns) - 0.5) / 7.0;
    float torn = smoothstep(0.24, 0.34, noise(vec3(P.xz * 1.9, a * 3.0))), end_ = smoothstep(1.0, 0.86, r + 0.10 * hash(vec3(cell, a, 5.0)));
    float net = max(smoothstep(0.010 + w, 0.0, spoke), smoothstep(0.007 + w, 0.0, ring) * torn * 0.85) * end_;
    float dew = smoothstep(0.80, 0.90, noise(vec3(P.xz * 9.0, a))) * net;
    c = vHue.rgb * vHue.a * (net * 0.34 + dew * 0.35);
    cover = (net * 0.55 + end_ * 0.12 * (1.0 - r)) * vHue.a;
  } else if (k == ${MARK.beacon}) {
    // Under something that lies there to be taken. a: how rare it is, 0 to 4. A star with so many points.
    float w = fw, m = a + 3.0, t = abs(fract((th + uTime * 0.12) / 6.2832 * m) - 0.5) * 2.0, star = r * (0.62 + 0.75 * t);
    c = vHue.rgb * vHue.a * (band(star, 0.62, w + 0.03) * 0.9 + band(r, 0.93 - w, w + 0.02) * 0.8 + band(r, 0.84, w + 0.008) * step(1.5, a) * 0.6 + pow(max(0.0, 1.0 - r), 2.0) * 0.5);
    cover = smoothstep(1.0, 0.8, r) * 0.30 * vHue.a;
  } else {
    // What a shot or a flame throws on the ground.
    c = vHue.rgb * vHue.a * pow(max(0.0, 1.0 - r), 2.2);
  }
  float near = (1.0 - smoothstep(30.0, 44.0, distance(P.xz, uHero.xz))) * (1.0 - lost(P.xz, 0.0));
  gl_FragColor = out4(c * near, cover * near);
}`,
});

/** The way a blade has gone through the air. a: half of its angle. b runs from 0 to 1: the edge goes round and leaves a trail that fades. */
export const cuts = (noise: string, tone: string) => ({
  vertex: /* glsl */ `
attribute vec4 iAt, iForm, iHue, iMore;
uniform vec3 uEye, uHero;
${DIM}
varying vec2 vAt;
varying vec3 vPos;
flat varying vec4 vForm, vHue, vMore;
void main() {
  vAt = position.xy;
  vForm = iForm; vHue = iHue; vMore = iMore;
  float c = cos(iForm.x), s = sin(iForm.x);
  vec2 q = position.xy * iAt.w;
  // It goes a little downwards.
  vPos = vec3(iAt.x + c * q.x - s * q.y, iAt.y + q.y * iMore.y, iAt.z + s * q.x + c * q.y);
  dim(vPos);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
${PRE(noise, tone)}
${SEEN}
varying vec2 vAt;
varying vec3 vPos;
flat varying vec4 vForm, vHue, vMore;
void main() {
  float r = length(vAt), th = atan(vAt.y, vAt.x), a = vForm.z, b = vForm.w;
  float go = min(1.0, b * 1.9), way = sign(vMore.z + 0.5), at = mix(-a, a, go) * way, behind_ = (at - th) * way;
  if (behind_ < 0.0 || abs(th) > a + 0.05 || r > 1.0) discard;
  float t = 1.0 - clamp(behind_ / max(0.15, a * 1.25), 0.0, 1.0), wide = mix(0.05, 0.40, t * t);
  // Hair-thin streaks that follow the edge, the outermost one is the edge itself.
  float streak = noise(vec3(r * 46.0, th * 0.9, a * 3.0)) * 0.6 + noise(vec3(r * 110.0, th * 1.7, a)) * 0.4;
  float body = smoothstep(1.0 - wide, 1.0, r) * smoothstep(1.0, 0.985, r), rim = smoothstep(0.022 + 0.02 * t, 0.0, abs(r - 0.972));
  vec3 hot = mix(vHue.rgb, vec3(1.0, 0.97, 0.90), 0.6);
  vec3 c = vHue.rgb * body * body * (0.20 + 1.15 * streak * streak) * t * t * 0.55 + hot * rim * t * t * (0.72 + smoothstep(0.90, 1.0, t) * 0.75);
  c *= vHue.a * (1.0 - smoothstep(0.5, 1.0, b)) * smoothstep(0.0, 0.18, behind()) * smoothstep(0.4, 1.6, distance(vPos, uEye));
  gl_FragColor = out4(c, 0.0);
}`,
});
