/** What is done to the finished picture, as text for shaders. rendering/pipeline.ts runs it. */

const SCREEN = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** From the picture of depth back to metres. uLens: half the width and the height of what one sees at one metre. */
const LENS = /* glsl */ `
uniform highp sampler2D uDepth;
/** near, far, one dot */
uniform vec4 uDepthK;
uniform vec2 uLens;
float metres(vec2 uv) { float z = texture2D(uDepth, uv).r * 2.0 - 1.0; return 2.0 * uDepthK.x * uDepthK.y / (uDepthK.y + uDepthK.x - z * (uDepthK.y - uDepthK.x)); }
vec3 place(vec2 uv) { float d = metres(uv); return vec3((uv * 2.0 - 1.0) * uLens * d, -d); }
float grain(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }
`;

/**
 * How open every point lies to its surroundings, from nothing but depth: along a few lines through it, how high does the world rise on
 * both sides (horizons, after Jimenez and others, "Practical Realtime Strategies for Accurate Indirect Occlusion"). Half the size.
 * r: how open, g: metres to the eye.
 */
export const OPENNESS = {
  vertex: SCREEN,
  fragment: /* glsl */ `
varying vec2 vUv;
${LENS}
uniform float uReach, uFrame;
const float PI = 3.14159265;
void main() {
  float raw = texture2D(uDepth, vUv).r;
  if (raw > 0.99999) { gl_FragColor = vec4(1.0, 999.0, 0.0, 1.0); return; }
  vec3 p = place(vUv), V = normalize(-p);
  vec2 dot1 = uDepthK.zw;
  vec3 r = place(vUv + vec2(dot1.x, 0.0)) - p, l = p - place(vUv - vec2(dot1.x, 0.0)), t = place(vUv + vec2(0.0, dot1.y)) - p, b = p - place(vUv - vec2(0.0, dot1.y));
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  // As many dots as the reach is wide there, but never more than a tenth of the picture.
  float wide = clamp(uReach / (-p.z * uLens.y * 2.0), dot1.y * 6.0, 0.13);
  float turn = grain(gl_FragCoord.xy), push = fract(turn * 7.31 + 0.37);
  float open = 0.0;
  for (int s = 0; s < SLICES; s++) {
    float a = (float(s) + turn) * PI / float(SLICES);
    vec2 way = vec2(cos(a), sin(a));
    vec3 D = vec3(way, 0.0), O = D - dot(D, V) * V, X = normalize(cross(O, V)), M = N - X * dot(N, X);
    float len = length(M) + 1e-5, n = sign(dot(O, M)) * acos(clamp(dot(M, V) / len, -1.0, 1.0));
    vec2 low = vec2(cos(n + PI * 0.5), cos(n - PI * 0.5)), h = low;
    for (int k = 0; k < STEPS; k++) {
      float q = (float(k) + push) / float(STEPS);
      vec2 o = way * (q * q * 0.94 + 0.06) * wide * vec2(uLens.y / uLens.x, 1.0);
      vec3 f = place(vUv + o) - p, g = place(vUv - o) - p;
      vec2 far = vec2(length(f), length(g)) + 1e-5, c = vec2(dot(f, V), dot(g, V)) / far, w = clamp(1.0 - (far - uReach * 0.35) / (uReach * 0.65), 0.0, 1.0);
      h = max(h, mix(low.yx, c, w));
    }
    vec2 e = vec2(acos(clamp(h.x, -1.0, 1.0)), -acos(clamp(h.y, -1.0, 1.0)));
    e = n + clamp(e - n, -PI * 0.5, PI * 0.5);
    vec2 arc = (cos(n) + 2.0 * e * sin(n) - cos(2.0 * e - n)) * 0.25;
    open += len * (arc.x + arc.y);
  }
  gl_FragColor = vec4(clamp(open / float(SLICES), 0.0, 1.0), -p.z, 0.0, 1.0);
}`,
};

/** Takes the grain out of a small picture, first along the rows and then down the columns, but never over an edge. Metres are in g (occlusion) or a (light in the air). */
export const SMOOTH = {
  vertex: SCREEN,
  fragment: /* glsl */ `
varying vec2 vUv;
uniform highp sampler2D uMap;
uniform vec2 uStep;
#ifdef AIR
#define FAR(c) c.a
#else
#define FAR(c) c.g
#endif
void main() {
  vec4 here = texture2D(uMap, vUv), sum = here;
  float d = FAR(here), all = 1.0;
  for (int i = 1; i <= 4; i++) {
    float k = exp(-float(i * i) * 0.11);
    vec4 a = texture2D(uMap, vUv + uStep * float(i)), b = texture2D(uMap, vUv - uStep * float(i));
    float u = k * max(0.0, 1.0 - abs(FAR(a) - d) / (0.04 * d + 0.03)), v = k * max(0.0, 1.0 - abs(FAR(b) - d) / (0.04 * d + 0.03));
    sum += a * u + b * v;
    all += u + v;
  }
  sum /= all;
  #ifdef AIR
  gl_FragColor = vec4(sum.rgb, d);
  #else
  gl_FragColor = vec4(sum.r, d, 0.0, 1.0);
  #endif
}`,
};

/** Light in the air: along every line of sight, where does the sun get to? What throws a shadow on the ground throws it into the air, too. A quarter of the size. */
export const SHAFTS = {
  vertex: SCREEN,
  fragment: (noise: string) => /* glsl */ `
varying vec2 vUv;
${LENS}
${noise}
uniform highp sampler2DShadow uShade;
uniform mat4 uShadeM, uBack;
uniform vec3 uEye, uGlareWay, uBeam;
/** How thick the air is, from where on, how high it lies, and time. */
uniform vec4 uHaze;
void main() {
  vec3 p = place(vUv), way = (uBack * vec4(p, 0.0)).xyz;
  float l = length(way);
  way /= l;
  float far = min(l, 30.0), step_ = far / float(STEPS), at = step_ * grain(gl_FragCoord.xy), sum = 0.0;
  for (int i = 0; i < STEPS; i++, at += step_) {
    vec3 q = uEye + way * at;
    vec4 s = uShadeM * vec4(q, 1.0);
    vec2 e = abs(s.xy - 0.5);
    float lit = max(e.x, e.y) < 0.495 ? texture(uShade, vec3(s.xy, s.z - 0.0008)) : 1.0;
    // Near the ground the air is thicker, and it is never the same everywhere.
    float thick = exp(-max(q.y - uHaze.y, 0.0) / uHaze.z) * (0.45 + 1.1 * noise(vec3(q.xz * 0.33 + uHaze.w * 0.13, q.y * 0.3 - uHaze.w * 0.05)));
    sum += lit * thick * exp(-at * 0.035);
  }
  float c = max(dot(way, uGlareWay), 0.0), phase = 0.16 + 0.34 * c * c + 1.5 * pow(c, 9.0);
  gl_FragColor = vec4(uBeam * sum * step_ * uHaze.x * phase, -p.z);
}`,
};

/**
 * What smooth, level ground mirrors of the picture itself: fires, columns, whoever stands on it. The mirrored ray is followed through the depth
 * of the picture until something is in its way. Half the size, and only where the ground is wet or polished.
 */
export const MIRRORS = {
  vertex: SCREEN,
  fragment: (noise: string, damp: string) => /* glsl */ `
varying vec2 vUv;
${LENS}
${noise}
uniform sampler2D uBehind, uPlace;
uniform mat4 uBack;
uniform vec3 uEye;
uniform float uTime;
uniform vec4 uWet, uAir, uField;
/** How well the ground of the two lands mirrors when it is dry. */
uniform vec2 uPolish;
float ZONE;
${damp}
void main() {
  float raw = texture2D(uDepth, vUv).r;
  gl_FragColor = vec4(0.0, 0.0, 0.0, 999.0);
  if (raw > 0.99999) return;
  vec3 p = place(vUv);
  gl_FragColor.a = -p.z;
  if (p.z < -34.0) return;
  vec2 one = uDepthK.zw;
  vec3 r = place(vUv + vec2(one.x, 0.0)) - p, l = p - place(vUv - vec2(one.x, 0.0)), t = place(vUv + vec2(0.0, one.y)) - p, b = p - place(vUv - vec2(0.0, one.y));
  mat3 turn = mat3(uBack);
  vec3 G = turn * normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  if (G.y < 0.88) return;
  vec3 w = uEye + turn * p;
  vec4 P = uAir.z > 0.5 ? texture2D(uPlace, w.xz * uField.xy) : vec4(0.0, 0.0, 0.0, 1.0);
  ZONE = P.b;
  BARE = P.a;
  vec4 d = damp(w, vec3(0.0, 1.0, 0.0));
  float gloss = max(mix(uPolish.x, uPolish.y, ZONE), max(d.y, d.x * 0.42));
  if (gloss < 0.04) return;
  // Stone is never quite level, standing water is, but for the rings of rain.
  vec3 v = normalize(w - uEye);
  vec2 rough = (vec2(noise(w * 3.1), noise(w * 3.1 + 9.0)) + vec2(noise(w * 9.7), noise(w * 9.7 + 5.0)) * 0.6 - 0.8) * 0.05 * (1.0 - d.y);
  vec3 N = normalize(vec3(rough.x + d.z * 0.5, 1.0, rough.y + d.w * 0.5));
  float nv = max(-dot(v, N), 0.0), f = 1.0 - nv, F = 0.04 + 0.96 * f * f * f * f * f;
  if (F * gloss < 0.012) return;
  vec3 R = reflect(v, N) * turn, q = p;
  float step_ = 0.16 * (0.6 + grain(gl_FragCoord.xy) * 0.8), was = 0.0, at = step_, far = 0.0;
  vec2 uv = vUv;
  bool hit = false;
  for (int i = 0; i < 26; i++) {
    q = p + R * at;
    if (q.z > -0.1) break;
    uv = q.xy / (-q.z * uLens) * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float gap = -q.z - metres(uv);
    if (gap > 0.02 && gap < step_ * 1.6 + 0.25) { hit = true; break; }
    was = at;
    step_ *= 1.17;
    at += step_;
  }
  if (!hit) return;
  for (int i = 0; i < 5; i++) {
    float mid = (was + at) * 0.5;
    q = p + R * mid;
    uv = q.xy / (-q.z * uLens) * 0.5 + 0.5;
    if (-q.z > metres(uv)) at = mid; else was = mid;
  }
  // Nothing is known beyond the edge of the picture, so it fades towards it.
  vec2 e = smoothstep(0.0, 0.12, uv) * smoothstep(1.0, 0.88, uv);
  gl_FragColor.rgb = min(texture2D(uBehind, uv).rgb, vec3(7.0)) * e.x * e.y * F * gloss * smoothstep(34.0, 20.0, -p.z) * smoothstep(26.0, 10.0, at);
}`,
};

export const DOWN = {
  vertex: SCREEN,
  fragment: /* glsl */ `
varying vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uStep;
uniform float uCut;
vec3 take(vec2 o) {
  // A colour below nothing would take that colour away from everything around it.
  vec3 c = clamp(texture2D(uMap, vUv + o * uStep).rgb, 0.0, 24.0);
  float l = max(c.r, max(c.g, c.b));
  return uCut > 0.0 ? c * smoothstep(uCut, uCut * 2.4, l) / (1.0 + l * 0.12) : c;
}
void main() {
  gl_FragColor = vec4((take(vec2(0.0)) * 4.0 + take(vec2(1.0, 1.0)) + take(vec2(-1.0, 1.0)) + take(vec2(1.0, -1.0)) + take(vec2(-1.0, -1.0))) / 8.0, 1.0);
}`,
};
export const UP = {
  vertex: SCREEN,
  fragment: /* glsl */ `
varying vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uStep;
uniform float uMuch;
vec3 t(float x, float y) { return texture2D(uMap, vUv + vec2(x, y) * uStep).rgb; }
void main() {
  vec3 c = t(-2.0, 0.0) + t(2.0, 0.0) + t(0.0, 2.0) + t(0.0, -2.0) + 2.0 * (t(-1.0, 1.0) + t(1.0, 1.0) + t(-1.0, -1.0) + t(1.0, -1.0));
  gl_FragColor = vec4(c / 12.0 * uMuch, 1.0);
}`,
};

/** Everything comes together: corners get darker, light spills over, film, the edge of the eye. */
/**
 * The finished picture onto the screen. With SOFT its jagged edges are found by how bright they are and smoothed along their own way
 * (after T. Lottes, "FXAA", 2009): the ends of an edge are looked for on both sides, and the dot is moved over it by as much as it lies off its middle.
 */
export const COPY = {
  vertex: SCREEN,
  fragment: /* glsl */ `
varying vec2 vUv;
uniform sampler2D uMap;
#ifdef SOFT
vec3 at(vec2 uv) { return textureLod(uMap, uv, 0.0).rgb; }
float y(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 dot_ = 1.0 / vec2(textureSize(uMap, 0));
  vec3 c = at(vUv);
  float m = y(c), n = y(at(vUv + vec2(0.0, dot_.y))), s = y(at(vUv - vec2(0.0, dot_.y))), e = y(at(vUv + vec2(dot_.x, 0.0))), w = y(at(vUv - vec2(dot_.x, 0.0)));
  float high = max(m, max(max(n, s), max(e, w))), low = min(m, min(min(n, s), min(e, w))), range = high - low;
  if (range < max(0.03, high * 0.12)) {
    gl_FragColor = vec4(c, 1.0);
    return;
  }
  float ne = y(at(vUv + dot_)), sw = y(at(vUv - dot_)), nw = y(at(vUv + vec2(-dot_.x, dot_.y))), se = y(at(vUv + vec2(dot_.x, -dot_.y)));
  bool flat_ = abs(n + s - 2.0 * m) * 2.0 + abs(ne + se - 2.0 * e) + abs(nw + sw - 2.0 * w) >= abs(e + w - 2.0 * m) * 2.0 + abs(ne + nw - 2.0 * n) + abs(se + sw - 2.0 * s);
  // The two on the other side of the edge, and which of them is the farther one.
  float a = flat_ ? s : w, b = flat_ ? n : e, step_ = flat_ ? dot_.y : dot_.x;
  bool back = abs(a - m) >= abs(b - m);
  float mean = 0.5 * ((back ? a : b) + m), steep = 0.25 * max(abs(a - m), abs(b - m));
  if (back) step_ = -step_;
  vec2 over = flat_ ? vec2(0.0, step_) : vec2(step_, 0.0), along = flat_ ? vec2(dot_.x, 0.0) : vec2(0.0, dot_.y);
  vec2 p = vUv + over * 0.5, q = p;
  float dp = 0.0, dq = 0.0, go = 1.0;
  bool ep = false, eq = false;
  for (int i = 0; i < 9 && !(ep && eq); i++) {
    if (!ep) { p -= along * go; dp = y(at(p)) - mean; ep = abs(dp) >= steep; }
    if (!eq) { q += along * go; dq = y(at(q)) - mean; eq = abs(dq) >= steep; }
    go = i < 3 ? 1.0 : i < 6 ? 2.0 : 5.0;
  }
  float left = flat_ ? vUv.x - p.x : vUv.y - p.y, right = flat_ ? q.x - vUv.x : q.y - vUv.y;
  bool right_ = ((left < right ? dp : dq) < 0.0) != (m - mean < 0.0);
  float off = right_ ? 0.5 - min(left, right) / (left + right) : 0.0;
  // Single dots that stick out of everything around them.
  float lone = smoothstep(0.0, 1.0, clamp(abs((2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0 - m) / range, 0.0, 1.0));
  gl_FragColor = vec4(at(vUv + over * max(off, lone * lone * 0.7)), 1.0);
}
#else
void main() { gl_FragColor = vec4(textureLod(uMap, vUv, 0.0).rgb, 1.0); }
#endif`,
};

export const LAST = {
  vertex: SCREEN,
  fragment: (tone: string) => /* glsl */ `
varying vec2 vUv;
uniform sampler2D uMap, uBloom, uOpen, uAirMap, uBend, uMirror;
uniform float uGlow, uWound, uTime, uOpenK, uAirK, uBendK, uGrainy, uEdges;
/** A heavy blow: how strong it still is, and how wide the picture is by its height. */
uniform vec2 uBlow;
${LENS}
${tone}
/** A dot of a smaller picture: four of its points, and of them those that lie as far away as this one. which: where it keeps the metres. */
vec4 small(sampler2D map, vec2 uv, float d, vec4 which) {
  vec2 size = vec2(textureSize(map, 0)), g = uv * size - 0.5, i = floor(g), f = g - i;
  vec4 sum = vec4(0.0);
  float all = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k & 1), float(k >> 1)), b = mix(1.0 - f, f, o);
    vec4 s = texture2D(map, (i + o + 0.5) / size);
    float w = (b.x * b.y + 0.004) / (0.01 + min(abs(dot(s, which) - d) / d, 1.0) * 8.0);
    sum += s * w;
    all += w;
  }
  return sum / all;
}
void main() {
  vec2 uv = vUv, q = (vUv - 0.5) * vec2(1.0, 0.86);
  float v = dot(q, q);
  if (uBendK > 0.5) uv += texture2D(uBend, uv).rg;
  if (uBlow.x > 0.001) uv -= (uv - 0.5) * uBlow.x * 0.016 * (0.4 + v * 2.4);
  vec4 t = texture2D(uMap, uv);
  vec3 c = t.rgb;
  if (uBlow.x > 0.001) {
    vec2 o = (uv - 0.5) * uBlow.x * 0.007 * (0.3 + v * 3.0);
    c.r = texture2D(uMap, uv + o).r;
    c.b = texture2D(uMap, uv - o).b;
  }
  #ifdef OPEN
  float d = metres(uv), open = small(uOpen, uv, d, vec4(0.0, 1.0, 0.0, 0.0)).r;
  // Only what comes from everywhere gets darker, and alpha says how much of the light that is.
  c *= mix(1.0, mix(open, open * open, 0.55), clamp(t.a * uOpenK, 0.0, 1.0) * smoothstep(44.0, 16.0, d));
  #endif
  #ifdef MIRRORED
  c += small(uMirror, uv, metres(uv), vec4(0.0, 0.0, 0.0, 1.0)).rgb;
  #endif
  #ifdef SHAFTED
  c += small(uAirMap, uv, metres(uv), vec4(0.0, 0.0, 0.0, 1.0)).rgb * uAirK;
  #endif
  c += texture2D(uBloom, uv).rgb * uGlow;
  c *= 1.0 + uBlow.x * 0.16;
  c *= 1.0 - smoothstep(0.12, 0.66, v) * uEdges;
  c = mix(c, c * vec3(1.0, 0.22, 0.14) + vec3(0.05, 0.0, 0.0) * smoothstep(0.1, 0.5, v), uWound * smoothstep(0.06, 0.42, v));
  c = tone(c);
  // Shadows lean to the cold side, lights to the warm one, both very little.
  float y = dot(c, vec3(0.3, 0.59, 0.11));
  c += mix(vec3(-0.006, 0.0, 0.01), vec3(0.008, 0.002, -0.008), smoothstep(0.08, 0.6, y)) * smoothstep(0.0, 0.06, y);
  // Grain of film in what is half dark, and no steps in dark walls.
  vec2 at = gl_FragCoord.xy + fract(uTime) * vec2(61.0, 37.0);
  float n = fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715)))), m = fract(52.9829189 * fract(dot(at.yx + 17.0, vec2(0.06711056, 0.00583715))));
  c += (n + m - 1.0) * (1.0 / 255.0 + uGrainy * 0.016 * smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.3, 0.9, y)));
  gl_FragColor = vec4(c, 1.0);
}`,
};
