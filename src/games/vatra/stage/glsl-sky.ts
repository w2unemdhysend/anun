import { RIM, SKYLIKE } from '../rendering/atmosphere';
import { NOISE } from './glsl';

/**
 * The sky, by the way one looks. Needs NOISE. Where VAULT is defined real clouds are laid over it (stage/skies.ts brings the picture),
 * otherwise, or as long as there is none, it paints its own.
 */
export const HEAVEN = /* glsl */ `
${SKYLIKE}
uniform vec3 uZenith, uHorizon, uNadir;
/** w: how much of the sky they cover. */
uniform vec4 uClouds;
/** Stars, how large the sun is, how bright a storm behind the clouds is just now, and where that is. */
uniform vec4 uHeaven;
uniform vec3 uSunAt, uSunC;
/** The weather: how much of a storm hangs there, how much ash before the sun, and how far the clouds of a storm have been driven. */
uniform vec3 uCast;
/** How bright the clouds were the last time somebody looked. Stars and the moon shine through where that is little. */
float VEIL = 0.0;
#ifdef VAULT
uniform sampler2D uVault;
/** By how much it is turned, how high the sun stands here and in the picture, how much of it is there already. */
uniform vec4 uVaultK;
/** How hard, how colourful and how bright it is. */
uniform vec3 uVaultC;
vec3 vault(vec3 d, float e, vec2 aside) {
  float f = e <= 0.0 ? e : e > uVaultK.y ? mix(uVaultK.z, 1.5708, (e - uVaultK.y) / (1.5708 - uVaultK.y)) : e * uVaultK.z / uVaultK.y;
  vec3 v = textureLod(uVault, vec2(atan(d.z, d.x) * 0.15915494 + uVaultK.x, 1.0 - (1.5708 - f) / 1.76715) + aside, 0.0).rgb;
  return v * v * 6.0;
}
#endif
vec3 heaven(vec3 d, float fine) {
  float up = d.y;
  vec3 c = skyRim(d, uHorizon, uZenith, uNadir), halo = skyHalo(d, uSunAt, uSunC);
  float s = max(dot(d, uSunAt), 0.0);
  vec2 far = d.xz - vec2(cos(uHeaven.w), sin(uHeaven.w)) * 0.9;
  float glow = uHeaven.z * exp(-8.0 * dot(far, far)), k = 0.0;
  VEIL = 0.0;
  #ifdef VAULT
  // Clouds that were scanned lie still. Before a storm those come that can be driven.
  k = uVaultK.w * (1.0 - 0.8 * uCast.x);
  if (k > 0.001) {
    // Its small folds are ours: the picture alone is too coarse for a whole screen. It creeps along, and begins again before one sees it stretch.
    float e = asin(clamp(up, -1.0, 1.0)), t = uTime * 0.011;
    vec2 q = d.xz / (max(up, 0.0) + 0.22);
    vec2 rag = vec2(noise(vec3(q * 5.1, 3.0)), noise(vec3(q * 5.1, 11.0))) - 0.5 + (vec2(noise(vec3(q * 13.0, 5.0)), noise(vec3(q * 13.0, 15.0))) - 0.5) * 0.5;
    vec2 way = vec2(0.020, 0.004) * smoothstep(0.0, 0.3, up);
    float a = fract(t), b = fract(t + 0.5);
    vec2 fold = rag * vec2(0.0055, 0.011) * smoothstep(0.0, 0.12, up);
    vec3 v = mix(vault(d, e, fold + way * (a - 0.5)), vault(d, e, fold + way * (b - 0.5)), abs(a * 2.0 - 1.0));
    float l = max(dot(v, vec3(0.2126, 0.7152, 0.0722)), 0.02);
    float grain_ = noise(vec3(q * 9.0, 2.0)) * 0.55 + noise(vec3(q * 23.0, 8.0)) * 0.45;
    vec3 body = c * pow(l, uVaultC.x) * mix(vec3(1.0), v / l, uVaultC.y) * uVaultC.z * (0.86 + 0.28 * grain_);
    body += halo * min(l, 2.2) + vec3(0.42, 0.5, 0.62) * glow * l * 0.9;
    // Low over the ground there is so much air before them that nothing is left but its colour: what stands far away goes into the very same.
    float clear_ = smoothstep(0.0, ${RIM.toFixed(2)}, up);
    // Ash hangs before them.
    body *= mix(vec3(1.0), vec3(0.78, 0.55, 0.38), uCast.y * 0.8);
    body = mix(c + halo, body, clear_);
    VEIL = smoothstep(0.35, 1.5, l) * k * clear_;
    c = mix(c, body, k);
  }
  #endif
  if (k < 0.999) {
    vec3 own = c + halo * (1.0 - k);
    if (up > 0.015 && uClouds.w > 0.0) {
      // Layers of noise on a ceiling, each pushed aside by the one before. Their edge next to the sun is bright.
      vec2 q = d.xz / (up + 0.16) * 1.15 + uTime * vec2(0.006, 0.0035) + vec2(0.9, 0.42) * uCast.z;
      q += (vec2(noise(vec3(q * 0.9, 4.0)), noise(vec3(q * 0.9, 9.0))) - 0.5) * 0.7;
      float a = noise(vec3(q * 1.3, 1.0)) * 0.5 + noise(vec3(q * 2.9 + 3.1, 2.0)) * 0.28 + (fine > 0.5 ? noise(vec3(q * 6.3 + 7.7, 3.0)) * 0.14 + noise(vec3(q * 13.0, 4.0)) * 0.08 : 0.11);
      float cover = smoothstep(0.74 - uClouds.w * 0.42, 1.0 - uClouds.w * 0.34, a) * smoothstep(0.015, ${(RIM * 0.85).toFixed(3)}, up), thick = smoothstep(0.42, 0.86, a);
      vec3 cloud = uClouds.rgb * (1.45 - 0.9 * thick) + uSunC * pow(s, 5.0) * 0.22 * (1.0 - thick);
      cloud += vec3(0.42, 0.5, 0.62) * glow * (0.35 + 0.9 * (1.0 - thick));
      own = mix(own, cloud, cover);
      VEIL = max(VEIL, cover * (1.0 - k));
    }
    c = mix(own, c, k);
  }
  return c;
}
`;

/** What stands at the horizon, in three rows one behind the other. */
const YONDER = /* glsl */ `
/** What it is (stage/skies.ts), how far away, how high, how much air is before it. */
uniform vec4 uFar[3];
/** The middle of the place and the height of its ground. w: 0 there is nothing. */
uniform vec4 uFarAt;
/** w: how much it moves when the eye does. A place is wider than the way to the nearest hills. */
uniform vec4 uFarHue;
/** z: where the last thing of the land has gone into the air. */
uniform vec4 uSkied;
/** So many metres out there is real land: no row is painted before that. */
uniform float uReal;
float dice(float n, float k) { return hash(vec3(n * 1.37 + 0.31, k * 3.11 + 0.7, 2.9)); }
float ridge(vec2 r, float seed) {
  float a = 0.0, m = 0.5, k = 1.0;
  for (int i = 0; i < RIDGES; i++) {
    float n = 1.0 - abs(noise(vec3(r * k * 2.3, seed + k)) * 2.0 - 1.0);
    a += m * n * n;
    m *= 0.40; k *= 2.09;
  }
  return a * 1.12;
}
/** Which of n pieces around the horizon one looks at, and where in it, in metres from its middle. */
vec2 piece(float u, float n, float wide) { float x = u * n; return vec2(floor(x), (fract(x) - 0.5) * wide / n); }
/** x: how much of the look it stops. y: how much of the sun it gets. */
vec2 yonder(float kind, float u, vec2 r, float y, float D, float high, float seed) {
  float round_ = 6.2832 * D, px = D * 0.0011, h, lit = 0.5;
  if (kind < 1.5 || kind == 9.0) {
    // Mountains, or peaks of ice.
    float sharp = kind == 9.0 ? 1.25 : 1.0;
    h = high * (0.16 + 1.05 * pow(ridge(r * (kind == 9.0 ? 1.5 : 1.0), seed), sharp));
    float h2 = high * (0.16 + 1.05 * pow(ridge((r + vec2(-r.y, r.x) * 0.03) * (kind == 9.0 ? 1.5 : 1.0), seed), sharp));
    // Spurs run down from the crest, aslant, and break the light.
    float down = h - y, fold = noise(vec3(r * D * 0.045 + down * 0.012, down * 0.02)) * 0.6 + noise(vec3(r * D * 0.13 - down * 0.03, down * 0.05)) * 0.4;
    lit = clamp(0.45 + (h2 - h) / high * 3.0 * sign(uSunAt.x * -r.y + uSunAt.z * r.x) + (fold - 0.5) * 1.5, 0.0, 1.0);
    lit += (kind == 9.0 ? 0.35 : 0.8) * smoothstep(0.06, -0.06, down / high - 0.32 * fold);
    return vec2(smoothstep(-px, px, h - y), lit);
  }
  if (kind < 2.5 || kind == 11.0) {
    // Conifers on hills, or what a fire has left of them.
    float base = high * 0.62 * noise(vec3(r * 1.7, seed)), n = floor(round_ / (kind > 9.0 ? 4.2 : 2.5)), a = smoothstep(-px, px, base - y);
    for (int k = 0; k < 2; k++) {
      vec2 p = piece(u + float(k) * 0.37 / n, n, round_);
      float e = dice(p.x, seed + float(k)), t = (kind > 9.0 ? 5.0 : 6.5) + e * high * 0.34, q = (y - base) / t, x = p.y + (e - 0.5) * 0.9;
      float w = kind > 9.0 ? mix(0.26, 0.05, q) + step(0.86, noise(vec3(y * 1.7, p.x, 3.0)) + 0.3 * q) * 0.7 : (1.0 - q) * (1.15 + 0.5 * e) * (0.72 + 0.4 * fract(-q * 6.0));
      if (q < 1.0 && (kind < 9.0 || e > 0.3)) a = max(a, smoothstep(px * 0.6, -px * 0.6, abs(x) - w));
    }
    return vec2(a, 0.35 + 0.3 * smoothstep(0.0, 9.0, y - base));
  }
  if (kind < 3.5) {
    // Crowns of a forest without an end, now and then a giant.
    h = high * 0.55 * noise(vec3(r * 1.9, seed));
    for (int k = 0; k < 2; k++) {
      float n = floor(round_ / (k == 0 ? 9.0 : 21.0));
      vec2 p = piece(u + float(k) * 0.31 / n, n, round_);
      float e = dice(p.x, seed + float(k)), w = (k == 0 ? 5.6 : 8.0) * (0.75 + 0.4 * e), x = abs(p.y) / w;
      if (x < 1.0) h = max(h, high * (k == 0 ? 0.34 : 0.62 * step(0.55, e)) * (0.7 + 0.5 * e) + sqrt(1.0 - x * x) * w * 0.72 + high * 0.30 * noise(vec3(r * 1.9, seed)));
    }
    h += (noise(vec3(r * D * 0.55, y * 0.6)) - 0.5) * 2.2;
    return vec2(smoothstep(-px, px, h - y), 0.35 + 0.5 * smoothstep(5.0, 0.0, h - y));
  }
  if (kind < 4.5) {
    // Cliffs with flat tops, and on some of them a tower that has lost its own.
    float n = noise(vec3(r * 2.4, seed)), m = noise(vec3(r * 6.7, seed + 5.0));
    h = high * (0.10 + 0.52 * smoothstep(0.40, 0.47, n) + 0.30 * smoothstep(0.52, 0.56, n + (m - 0.5) * 0.3)) + (noise(vec3(r * D * 0.4, seed)) - 0.5) * 2.4;
    vec2 p = piece(u, floor(round_ / 38.0), round_);
    float e = dice(p.x, seed), w = 2.8 + 2.4 * e, x = p.y - (e - 0.5) * 16.0, a = smoothstep(-px, px, h - y);
    float tall = h + 10.0 + 13.0 * fract(e * 7.7) + (noise(vec3(x * 0.8, p.x, 1.0)) - 0.5) * 7.0;
    if (e > 0.52 && h > high * 0.4) {
      float t = smoothstep(px, -px, abs(x) - w) * smoothstep(-px, px, tall - y);
      vec2 g = vec2(abs(x) - w * 0.1, mod(y - h, 7.0) - 3.6);
      a = max(a, t * (1.0 - smoothstep(px, -px, max(abs(g.x) - 0.55, abs(g.y) - 1.3 + abs(g.x)))));
    }
    lit = clamp(0.30 + (noise(vec3(r * D * 0.10, y * 0.05)) * 0.6 + noise(vec3(r * D * 0.31, y * 0.16)) * 0.4 - 0.45) * 1.8 + 0.6 * smoothstep(2.5, 0.0, h - y), 0.0, 1.0);
    return vec2(a, lit);
  }
  if (kind < 5.5) {
    // Needles of rock in the sea: wide at the foot, broken in steps, no two sides alike.
    vec2 p = piece(u, floor(round_ / 52.0), round_);
    float e = dice(p.x, seed), t = high * (0.30 + 0.80 * fract(e * 9.1)), q = clamp(y / t, 0.0, 1.0), x = p.y - (e - 0.5) * 16.0 - q * q * (fract(e * 3.3) - 0.5) * 9.0;
    float w = (6.5 + 7.5 * fract(e * 5.3)) * (0.30 + 0.70 * pow(1.0 - q, 0.62)), g = floor(y / 5.2 + dice(p.x, 8.0) * 3.0);
    vec2 side = vec2(noise(vec3(y * 0.16, p.x, 1.0)), noise(vec3(y * 0.16, p.x, 6.0))) * 7.0 + vec2(dice(g, p.x), dice(g + 40.0, p.x)) * 2.6 + vec2(noise(vec3(y * 0.8, p.x, 2.0)), noise(vec3(y * 0.8, p.x, 8.0))) * 1.7 - 5.4;
    side *= 0.45 + 0.55 * (1.0 - q);
    float top = t + (noise(vec3(x * 0.33, p.x, 2.0)) - 0.5) * 12.0 + (noise(vec3(x * 1.3, p.x, 4.0)) - 0.5) * 3.0;
    float a = e > 0.36 ? smoothstep(-px, px, min(w + side.x + x, w + side.y - x)) * smoothstep(-px, px, top - y) : 0.0;
    float facet = noise(vec3(floor(x * 0.42 + noise(vec3(x * 0.2, y * 0.06, p.x)) * 3.0), g * 0.7, p.x)) * 0.6 + noise(vec3(x * 0.9, y * 0.35, p.x)) * 0.4;
    lit = clamp(0.25 + 0.5 * x / w * sign(uSunAt.x * -r.y + uSunAt.z * r.x) + (facet - 0.5) * 1.5, 0.0, 1.0);
    return vec2(a, lit);
  }
  if (kind < 6.5) {
    // A city whose roofs have fallen in long ago: walls, stumps, a spire here and there.
    float a = 0.0;
    for (int k = 0; k < 2; k++) {
      float n = floor(round_ / (k == 0 ? 13.0 : 34.0));
      vec2 p = piece(u + float(k) * 0.43 / n, n, round_);
      float e = dice(p.x, seed + float(k) * 3.0), f = fract(e * 13.7), w = k == 0 ? 4.5 + 2.5 * f : 2.6 + 2.0 * f, x = p.y;
      float t = high * (k == 0 ? 0.20 + 0.34 * f : 0.55 + 0.5 * f);
      if (k == 1 && e < 0.5) continue;
      // Some still have a pointed roof, the others end in a broken edge.
      float top = fract(e * 29.0) > 0.55 && k == 1 ? t + (w - abs(x)) * 3.4 : t + (noise(vec3(x * 0.5, p.x, 1.0)) - 0.5) * high * 0.24;
      float b = smoothstep(px, -px, abs(x) - w) * smoothstep(-px, px, top - y);
      vec2 g = vec2(mod(x, 3.4) - 1.7, mod(y, 6.4) - 3.0);
      b *= 1.0 - 0.9 * smoothstep(px, -px, max(abs(g.x) - 0.6, abs(g.y) - 1.7 + abs(g.x) * 1.4)) * step(y, t - 1.0) * step(0.35, fract(e * 41.0 + floor(y / 6.4) * 0.37));
      a = max(a, b);
    }
    return vec2(a, 0.3 + 0.4 * noise(vec3(r * D * 0.3, y * 0.2)));
  }
  if (kind < 7.5) {
    // Roofs behind roofs, slim towers, a dome.
    vec2 p = piece(u, floor(round_ / 10.0), round_);
    float e = dice(p.x, seed), f = fract(e * 17.3), x = p.y, t = high * (0.22 + 0.24 * f);
    float a = smoothstep(px, -px, abs(x) - 5.2) * smoothstep(-px, px, t + max(0.0, (e > 0.5 ? 4.6 - abs(x) : 2.6 - (x + 4.0) * 0.32)) * 0.75 - y);
    a = max(a, smoothstep(px, -px, abs(x - 2.2) - 0.55) * smoothstep(-px, px, t + 5.6 - y));
    p = piece(u + 0.0021, floor(round_ / 74.0), round_);
    e = dice(p.x, seed + 4.0);
    x = p.y - (e - 0.5) * 30.0;
    t = high * (0.72 + 0.4 * fract(e * 7.0));
    if (e > 0.36) {
      float w = 2.5 + e;
      float b = smoothstep(px, -px, abs(x) - w) * smoothstep(-px, px, t - y);
      b *= 1.0 - smoothstep(px, -px, max(abs(abs(x) - w * 0.45) - w * 0.22, abs(y - t + 3.4) - 1.8));
      b = max(b, smoothstep(px, -px, abs(x) - w * 1.18) * smoothstep(px, -px, abs(y - t) - 0.5));
      a = max(a, max(b, smoothstep(-px, px, (w - abs(x)) * 2.6 - (y - t)) * step(t, y)));
    } else {
      float w = 9.0, q = high * 0.5;
      a = max(a, smoothstep(px, -px, length(vec2(x, max(y - q, 0.0) * 0.86)) - w) );
      a = max(a, smoothstep(px, -px, abs(x) - 1.3) * smoothstep(-px, px, q + 15.0 - y));
    }
    return vec2(a, 0.35 + 0.3 * step(0.0, x));
  }
  if (kind < 8.5) {
    // Dunes, and what kings have left standing on them.
    h = high * (0.12 + 0.42 * smoothstep(0.2, 0.8, noise(vec3(r * 1.9, seed))) + 0.05 * noise(vec3(r * 7.0, seed)));
    float a = smoothstep(-px, px, h - y);
    vec2 p = piece(u, floor(round_ / 88.0), round_);
    float e = dice(p.x, seed), x = p.y - (e - 0.5) * 34.0, t;
    lit = 0.55 + 0.5 * smoothstep(4.0, 0.0, h - y);
    if (e > 0.62) {
      // A pyramid in steps.
      t = high * (0.55 + 0.6 * fract(e * 11.0));
      float g = floor(y / 3.0) * 3.0;
      a = max(a, smoothstep(px, -px, abs(x) - (t - g) * 0.85));
      lit = mix(lit, 0.35 + 0.6 * step(0.0, x * sign(uSunAt.x * -r.y + uSunAt.z * r.x)), step(h, y));
    } else if (e > 0.3) {
      t = high * (0.7 + 0.4 * fract(e * 11.0));
      a = max(a, smoothstep(px, -px, abs(x) - mix(2.1, 1.2, y / t)) * smoothstep(-px, px, t + (1.2 - abs(x)) * 2.0 - y));
    }
    return vec2(a, lit);
  }
  // Islands that hang in the air.
  vec2 p = piece(u, floor(round_ / 74.0), round_);
  float e = dice(p.x, seed), x = p.y - (e - 0.5) * 24.0, w = 9.0 + 15.0 * fract(e * 7.7), y0 = high * (0.1 + 0.9 * fract(e * 3.9)) + sin(uTime * 0.07 + e * 40.0) * 0.8;
  float in_ = 1.0 - abs(x) / w;
  if (e < 0.35 || in_ < 0.0) return vec2(0.0);
  float low = y0 - w * 1.25 * pow(in_, 0.8) * (0.55 + 0.75 * noise(vec3(x * 0.32, p.x, 1.0))), top = y0 + 1.4 * noise(vec3(x * 0.5, p.x, 4.0));
  float a = smoothstep(-px, px, y - low) * smoothstep(-px, px, top - y);
  float g = abs(x - w * 0.2) - 1.7;
  a = max(a, smoothstep(px, -px, g) * smoothstep(-px, px, y0 + 8.0 + 5.0 * e + (noise(vec3(x, p.x, 9.0)) - 0.5) * 4.0 - y) * step(y0, y));
  return vec2(a, 0.25 + 0.65 * smoothstep(3.0, 0.0, y0 - y));
}
void horizon(inout vec3 c, vec3 d) {
  if (uFarAt.w < 0.01) return;
  float flat_ = length(d.xz);
  if (flat_ < 0.3) return;
  vec2 way = d.xz / flat_, from = (uEye.xz - uFarAt.xz) * uFarHue.w;
  // The same air that far things of the land itself end in.
  vec3 air = skyRim(d, uHorizon, uZenith, uNadir) + skyHalo(d, uSunAt, uSunC);
  float over = uEye.y - uFarAt.y, slope = d.y / flat_;
  if (slope < 0.0 && uFar[0].x == 5.0) {
    // The sea goes on to the very end.
    float t = over / -slope;
    vec2 p = uEye.xz + way * t;
    float n = noise(vec3(p * 0.11, uTime * 0.24)) * 0.55 + noise(vec3(p * vec2(0.31, 0.27), uTime * 0.4)) * 0.45, l = pow(max(dot(normalize(vec3(way.x, 0.35, way.y)), uSunAt), 0.0), 14.0);
    c = mix(mix(uNadir * (0.35 + 1.1 * n), air, smoothstep(uSkied.z * 0.3, max(uSkied.z * 1.4, 260.0), t)), c, 1.0 - uFarAt.w);
    c += uSunC * l * smoothstep(0.55, 0.75, n) * 0.35 * uFarAt.w;
  }
  for (int i = 2; i >= 0; i--) {
    vec4 f = uFar[i];
    if (f.x < 0.5 || f.y < uReal) continue;
    // Where the look meets a wall that goes all around.
    float b = dot(from, way), t = -b + sqrt(max(b * b - dot(from, from) + f.y * f.y, 1.0)), y = over + slope * t;
    if (y < -2.0 || y > f.z * 1.9 + 22.0) continue;
    vec2 r = (from + way * t) / f.y;
    vec2 a = yonder(f.x, atan(r.y, r.x) * 0.15915494 + 0.5, r, y, f.y, f.z, float(i) * 7.3 + f.x);
    // No less air before it than before the land that is really there.
    float haze = max(f.w, min(0.74, 1.0 - exp(-pow(f.y / uSkied.z * 2.2, 1.6))));
    haze = mix(haze, 1.0, 0.72 * exp(-max(y, 0.0) / (f.z * 0.15)));
    vec3 body = uFarHue.rgb * (0.30 + 0.25 * a.y) * dot(uZenith + uHorizon, vec3(0.45)) * 2.0 + uFarHue.rgb * uSunC * a.y * a.y * 0.30;
    c = mix(c, mix(body, air, haze), a.x * uFarAt.w * step(-0.5, y));
  }
}
`;

export const SKY = {
  vertex: /* glsl */ `
varying vec3 vWay;
uniform vec3 uEye;
void main() {
  vWay = position;
  vec4 p = projectionMatrix * viewMatrix * vec4(uEye + position * 40.0, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`,
  fragment: (tone: string): string => /* glsl */ `
varying vec3 vWay;
uniform float uTime;
#ifdef DIRECT
${tone}
#endif
#if DETAIL > 0
#define VAULT
#endif
#if DETAIL > 1
#define RIDGES 6
#else
#define RIDGES 3
#endif
${NOISE}
uniform vec3 uEye;
${HEAVEN}
${YONDER}
/** Clouds between the stars, a dark star that bends their light, light of the north, rays from behind the clouds. */
uniform vec4 uWonder;
vec3 star(vec3 d, float n, float part) {
  // Stars sit in the cells of a cube around the world.
  vec3 a = abs(d);
  float m = max(a.x, max(a.y, a.z));
  vec3 q = d / m;
  vec2 uv = a.x == m ? q.yz + (d.x > 0.0 ? 3.0 : 9.0) : a.y == m ? q.xz + (d.y > 0.0 ? 15.0 : 21.0) : q.xy + (d.z > 0.0 ? 27.0 : 33.0);
  uv *= n;
  vec2 i = floor(uv), f = fract(uv) - 0.5;
  vec3 h = fract(sin(vec3(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)), dot(i, vec2(113.5, 271.9)))) * 43758.5453);
  if (h.z > part) return vec3(0.0);
  float r = length(f - (h.xy - 0.5) * 0.7), big = 0.028 + 0.062 * h.x * h.x * h.x;
  float beat = 0.75 + 0.25 * sin(uTime * (0.6 + h.y * 1.6) + h.x * 40.0);
  return mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.84, 0.66), h.y * h.y) * smoothstep(big, 0.0, r) * beat * (0.22 + 1.9 * h.x * h.x * h.x * h.x);
}
#if DETAIL > 0
/** Dust and gas, lit by the stars in it. */
vec3 nebula(vec3 d) {
  vec3 q = d * 1.9 + 3.0;
  q += (vec3(noise(q * 1.2), noise(q * 1.2 + 7.0), noise(q * 1.2 + 13.0)) - 0.5) * 1.7;
  float a = noise(q) * 0.5 + noise(q * 2.3) * 0.27 + noise(q * 5.3) * 0.15 + noise(q * 12.1) * 0.08, b = noise(q * 1.4 + 30.0), dark = noise(q * 3.1 + 50.0) * 0.6 + noise(q * 7.7) * 0.4;
  float gas = smoothstep(0.42, 0.80, a);
  vec3 c = mix(vec3(0.115, 0.030, 0.165), vec3(0.018, 0.085, 0.150), smoothstep(0.35, 0.65, b));
  c = mix(c, vec3(0.34, 0.135, 0.105), smoothstep(0.62, 0.80, a) * smoothstep(0.55, 0.35, b));
  return c * gas * (0.4 + 1.5 * gas) * (1.0 - 0.8 * smoothstep(0.52, 0.70, dark));
}
/**
 * A star so heavy that light cannot leave it. d is bent to where the light really comes from: seen at r it left at r - R * R / r.
 * Around it a ring of glowing dust. Its far side is seen above and below the dark, because its light is bent over the edge.
 */
vec3 pit(inout vec3 d, vec3 at, float size, out float dark) {
  float c = dot(d, at);
  dark = 0.0;
  if (c < 0.45) return vec3(0.0);
  vec3 side = normalize(cross(at, vec3(0.32, 1.0, 0.12))), up = cross(side, at);
  vec2 p = vec2(dot(d, side), dot(d, up)) / (c * size);
  float r = length(p) + 1e-3;
  vec3 out_ = (side * p.x + up * p.y) / r;
  d = normalize(at + out_ * (r - 3.4 / r) * size);
  dark = smoothstep(1.04, 0.98, r);
  // The near half of the ring lies before the dark.
  vec2 e = vec2(p.x, p.y / 0.15);
  float l = length(e), turn = atan(e.y, e.x);
  float whirl = noise(vec3(l * 3.6, cos(turn - uTime * 0.16 / l) * 2.2, sin(turn - uTime * 0.16 / l) * 2.2 + 5.0)) * 0.7 + noise(vec3(l * 11.0, cos(turn - uTime * 0.12) * 4.0, sin(turn - uTime * 0.12) * 4.0)) * 0.5;
  float near_ = smoothstep(1.55, 2.1, l) * smoothstep(5.6, 2.2, l) * (0.35 + 0.9 * whirl) * (p.y < 0.0 ? 1.0 : 1.0 - dark);
  // The far half comes over the top, and once more, thin, from below.
  float arc = smoothstep(1.06, 1.22, r) * smoothstep(p.y > 0.0 ? 2.3 : 1.5, 1.24, r) * (0.45 + 0.8 * noise(vec3(r * 9.0, turn * 3.0, uTime * 0.05))) * (p.y > 0.0 ? 1.0 : 0.55);
  float rim = exp(-pow((r - 1.07) * 26.0, 2.0)) * 1.1;
  // What runs towards us is brighter.
  float side_ = 1.0 - 0.62 * p.x / max(l * 0.6, r), all = (near_ + arc * 0.8 + rim) * side_ * side_;
  dark *= 1.0 - clamp(near_ * 1.4, 0.0, 1.0);
  return mix(vec3(0.62, 0.13, 0.30), vec3(1.0, 0.66, 0.34), smoothstep(0.1, 0.9, all)) * all * 0.85 + vec3(0.12, 0.05, 0.2) * exp(-r * 0.55) * (1.0 - dark);
}
/** Curtains of light, high up. They move so slowly that nobody sees them move. */
vec3 north(vec3 d) {
  if (d.y < 0.04) return vec3(0.0);
  vec3 c = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float h = float(i) / 9.0;
    vec2 q = d.xz / (d.y + 0.05) * (0.42 + 0.20 * h);
    q += (vec2(noise(vec3(q * 0.7, uTime * 0.008)), noise(vec3(q * 0.7, 9.0 + uTime * 0.008))) - 0.5) * 2.2;
    float line = abs(noise(vec3(q * 0.55, 3.0)) - 0.5), rays = 0.5 + 0.8 * noise(vec3(q * 7.0, 5.0));
    c += mix(vec3(0.05, 0.34, 0.20), vec3(0.17, 0.06, 0.30), h * h) * exp(-line * 46.0) * rays * exp(-h * 1.7);
  }
  return c * 0.42 * smoothstep(0.04, 0.3, d.y) * smoothstep(1.0, 0.7, d.y);
}
#endif
/** The gates between the two lands: x and z of their middle, how high they stand, and their top with the way they lie in its sign. */
uniform vec4 uGates[GATES];
/** Half as wide as each of them is. */
uniform vec4 uWidth;
/** The dark of the hall behind them. w: 1 when the eye is in there, 0 when it is under the sky, below 0 when both have a sky. */
uniform vec4 uShut;
/** What the fires of the place light up, and how large it is. */
uniform highp sampler2DArray uWays;
uniform vec4 uField;
/** The dust that a hall ends in. The fires back there light it up, as they do before every stone (rendering/atmosphere.ts), or where stone is no longer drawn there would be a dark hole. */
vec3 dust(vec3 d) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) c += texture(uWays, vec3((uEye.xz + d.xz * (74.0 + 18.0 * float(i))) * uField.xy, 2.0)).rgb;
  return uShut.rgb + c / 3.0 * uSkied.w;
}
/** Whether one looks under the sky or into the hall. Every gate that one looks through changes that. */
float open(vec3 d) {
  float s = uShut.w > 0.5 ? -1.0 : 1.0;
  for (int i = 0; i < GATES; i++) {
    vec4 g = uGates[i];
    if (g.w == 0.0) continue;
    vec3 q = vec3(g.x, 0.0, g.y) - uEye;
    float t = g.w > 0.0 ? q.x / d.x : q.z / d.z;
    vec3 at = uEye + d * t;
    float side = abs(g.w > 0.0 ? at.z - g.y : at.x - g.x);
    if (t > 0.0 && side < uWidth[i] && at.y > g.z - 0.6 && at.y < abs(g.w) - 200.0) s = -s;
  }
  return s;
}
void main() {
  vec3 d = normalize(vWay);
  if (uShut.w > -0.5 && open(d + vec3(1e-5)) < 0.0) {
    #ifdef DIRECT
    gl_FragColor = vec4(tone(dust(d)), 1.0);
    #else
    gl_FragColor = vec4(dust(d), 1.0);
    #endif
    return;
  }
  vec3 c = heaven(d, float(DETAIL));
  float veil = VEIL;
  if (uHeaven.x > 0.01) {
    float free = 1.0 - veil, dark = 0.0;
    vec3 e = d, more = vec3(0.0);
    #if DETAIL > 0
    if (uWonder.y > 0.01) more = pit(e, normalize(vec3(-0.62, 0.40, -0.68)), 0.085, dark) * uWonder.y;
    if (uWonder.x > 0.01) more += nebula(e) * uWonder.x * (1.0 - dark);
    // A band of far light with darker threads in it.
    float band = dot(e, normalize(vec3(0.42, 0.62, -0.66))), cloud = noise(vec3(e * 3.1)) * 0.55 + noise(e * 7.3 + 4.0) * 0.3 + noise(e * 15.0) * 0.15;
    float lane = smoothstep(0.5, 0.0, abs(band + (cloud - 0.5) * 0.4)), rift = smoothstep(0.42, 0.62, noise(e * 5.1 + 3.0) * 0.6 + noise(e * 12.0) * 0.4);
    c += mix(vec3(0.07, 0.062, 0.1), vec3(0.1, 0.075, 0.062), lane * lane) * lane * lane * (0.25 + cloud) * (1.0 - 0.75 * rift * lane) * uHeaven.x * 0.4 * free;
    #endif
    vec3 stars = star(e, 26.0, 0.3) * 1.3 + star(e.zxy, 52.0, 0.24) * 0.6;
    c = (c + stars * uHeaven.x * free * smoothstep(-0.02, 0.2, abs(d.y) + step(1.5, uHeaven.x))) * (1.0 - dark) + more;
  }
  #if DETAIL > 0
  if (uWonder.z > 0.01) c += north(d) * uWonder.z * (1.0 - veil * 0.7);
  float fans = max(uWonder.w * (1.0 - uCast.x), uCast.y * 1.25);
  if (fans > 0.01) {
    // Light falls through the gap in fans.
    vec3 side = normalize(cross(uSunAt, vec3(0.0, 1.0, 0.0))), over = cross(side, uSunAt);
    vec2 r = vec2(dot(d, side), dot(d, over));
    float l = length(r), a = atan(r.x, -r.y), t = uTime * 0.012;
    float ray = noise(vec3(cos(a) * 5.0, sin(a) * 5.0, t)) * 0.6 + noise(vec3(cos(a) * 13.0, sin(a) * 13.0, t * 1.7)) * 0.4;
    c += uSunC * smoothstep(0.30, 0.86, ray) * exp(-l * 1.9) * smoothstep(0.05, 0.40, l) * smoothstep(1.7, 0.5, abs(a)) * smoothstep(-0.02, 0.12, d.y) * fans * step(0.0, dot(d, uSunAt));
  }
  #endif
  if (uHeaven.y > 0.0) {
    float s = dot(d, uSunAt), r = cos(uHeaven.y), disc = smoothstep(r, mix(r, 1.0, 0.18), s);
    // Seas on it, when it is a moon.
    float seas = 1.0 - 0.45 * smoothstep(0.45, 0.62, noise(d * 0.5 / uHeaven.y + 2.0) * 0.65 + noise(d * 1.3 / uHeaven.y) * 0.35) * step(uSunC.r, uSunC.b);
    vec3 shine = uSunC * (disc * 2.6 * seas + pow(max(s, 0.0), 320.0) * 0.7) * (1.0 - 0.7 * veil);
    if (uCast.y > 0.001) {
      // Something dark stands before it, a little aside. Its light comes around the edge as a thin ring.
      vec3 side = normalize(cross(uSunAt, vec3(0.0, 1.0, 0.0))), over = cross(side, uSunAt);
      vec2 q = vec2(dot(d, side), dot(d, over)) / sin(uHeaven.y) - vec2(0.17, 0.12) * (2.0 - uCast.y);
      float l = length(q), a = atan(q.y, q.x), front = step(0.0, s);
      float threads = 0.65 + 0.7 * noise(vec3(cos(a) * 3.0, sin(a) * 3.0, uTime * 0.09)) * noise(vec3(cos(a) * 9.0 + 3.0, sin(a) * 9.0, uTime * 0.13));
      vec3 ring = uSunC * (exp(-pow((l - 0.97) * 17.0, 2.0)) * 5.0 + exp(-max(l - 1.0, 0.0) * 2.6) * 0.9 * threads) * step(0.9, l) * front;
      shine = mix(shine, shine * smoothstep(0.93, 1.0, l) * 0.5 + ring, uCast.y);
      c *= 1.0 - 0.85 * uCast.y * smoothstep(1.0, 0.93, l) * front;
    }
    c += shine;
  }
  horizon(c, d);
  // No steps in the dark.
  c += (dither(gl_FragCoord.xy) - 0.5) * 0.0025;
  #ifdef DIRECT
  gl_FragColor = vec4(tone(max(c, 0.0)), 1.0);
  #else
  gl_FragColor = vec4(max(c, 0.0), 1.0);
  #endif
}`,
};
