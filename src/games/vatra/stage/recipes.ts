import type { Drawn } from './looks';

/**
 * Pictures of stone, earth and bark that are reckoned by the graphics card while a place is loaded, a few milliseconds each. Every
 * recipe is one function of a point: how high it is there, its colour, how rough. All of them repeat without a seam. A second pass
 * finds the slopes and the dark of the joints in the same heights, so that all pictures of a surface belong together.
 */
const TOOLS = /* glsl */ `
precision highp float;
precision highp int;
uniform vec3 uA, uB, uD;
uniform float uK, uSize;
struct Surf { float h; vec3 c; float r; };

// Thrown dice in a small picture, and limits the translator cannot see through: written out in full, these functions would take it seconds.
uniform sampler2D uDice;
uniform int uOne, uOctaves;
ivec2 wrap(ivec2 c, ivec2 n) { return c - n * ivec2(floor((vec2(c) + 0.5) / vec2(n))); }
vec3 rnd(ivec2 c, ivec2 n, int s) { return texelFetch(uDice, (wrap(c, n) + ivec2(s * 37, s * 91)) & 255, 0).xyz; }
float vn(vec2 uv, ivec2 n, int s) {
  vec2 p = uv * vec2(n), f = fract(p);
  ivec2 i = ivec2(floor(p));
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rnd(i, n, s).x, rnd(i + ivec2(1, 0), n, s).x, f.x), mix(rnd(i + ivec2(0, 1), n, s).x, rnd(i + ivec2(1, 1), n, s).x, f.x), f.y);
}
#ifdef CLOUDS
float fbm(vec2 uv, ivec2 n, int s) {
  float v = 0.0, k = 0.51;
  for (int o = 0; o < uOctaves; o++) { v += vn(uv, n, s + o) * k; n *= 2; k *= 0.5; }
  return v;
}
#else
// Four of these lie ready in a picture, four cells wide.
uniform sampler2D uClouds;
float fbm(vec2 uv, ivec2 n, int s) { return textureLod(uClouds, uv * max(vec2(1.0), floor(vec2(n) * 0.25 + 0.5)) + fract(float(s) * vec2(0.3719, 0.6173)), 0.0)[s & 3]; }
#endif
/** Nearest and second nearest of scattered points, and the number of the nearest. */
struct Cell { float a; float b; vec3 id; vec2 to; };
Cell cells(vec2 uv, ivec2 n, float loose, int s) {
  vec2 p = uv * vec2(n), f = fract(p);
  ivec2 i = ivec2(floor(p));
  Cell c = Cell(9.0, 9.0, vec3(0.0), vec2(0.0));
  for (int y = -uOne; y <= uOne; y++) for (int x = -uOne; x <= uOne; x++) {
    vec3 q = rnd(i + ivec2(x, y), n, s);
    vec2 d = vec2(float(x), float(y)) + 0.5 + (q.xy - 0.5) * loose - f;
    float l = dot(d, d);
    if (l < c.a) { c.b = c.a; c.a = l; c.id = q; c.to = d; } else if (l < c.b) c.b = l;
  }
  c.a = sqrt(c.a); c.b = sqrt(c.b);
  return c;
}
/** Courses of blocks, every one shifted. xy: how far the joints are, in parts of the picture. */
struct Brick { vec2 edge; vec3 id; vec2 at; };
Brick bricks(vec2 uv, int rows, int cols, int s) {
  float y = uv.y * float(rows);
  int row = int(floor(y));
  vec3 q = rnd(ivec2(0, row), ivec2(1, rows), s);
  int own = max(2, cols + int(floor(q.y * 2.99)) - 1);
  float x = uv.x * float(own) + q.x;
  // Every joint stands a little off its place.
  int i = int(floor(x));
  float l = float(i) + (rnd(ivec2(i, row), ivec2(own, rows), s + 1).x - 0.5) * 0.36, r = float(i + 1) + (rnd(ivec2(i + 1, row), ivec2(own, rows), s + 1).x - 0.5) * 0.36;
  if (x < l) { i--; r = l; l = float(i) + (rnd(ivec2(i, row), ivec2(own, rows), s + 1).x - 0.5) * 0.36; }
  else if (x > r) { i++; l = r; r = float(i + 1) + (rnd(ivec2(i + 1, row), ivec2(own, rows), s + 1).x - 0.5) * 0.36; }
  float fy = fract(y);
  return Brick(vec2(min(x - l, r - x) / float(own), min(fy, 1.0 - fy) / float(rows)), rnd(ivec2(i, row), ivec2(own, rows), s + 2), vec2((x - l) / (r - l), fy));
}
/** The way to a stick that lies somewhere in every square, and how far along it one is. */
vec3 stick(vec2 uv, ivec2 n, float len, int s) {
  vec2 p = uv * vec2(n), f = fract(p);
  ivec2 i = ivec2(floor(p));
  vec3 best = vec3(9.0, 0.0, 0.0);
  for (int y = -uOne; y <= uOne; y++) for (int x = -uOne; x <= uOne; x++) {
    vec3 q = rnd(i + ivec2(x, y), n, s);
    vec2 d = f - vec2(float(x), float(y)) - 0.5 - (q.xy - 0.5) * 0.9;
    float a = q.z * 6.2832;
    d = vec2(d.x * cos(a) + d.y * sin(a), d.y * cos(a) - d.x * sin(a));
    float t = clamp(d.x / len, -1.0, 1.0), l = length(vec2(d.x - t * len, d.y));
    if (l < best.x) best = vec3(l, t, fract(q.z * 57.3 + q.x * 13.1));
  }
  return best;
}
float line(float d, float w) { return 1.0 - smoothstep(0.0, w, d); }
`;

const HOW: Record<Drawn['recipe'], string> = {
  /** A wall of hewn blocks. k: moss in the joints and where it is damp. */
  blocks: `
  vec2 w = uv + (vec2(fbm(uv, ivec2(7), 3), fbm(uv, ivec2(7), 13)) - 0.5) * 0.02;
  Brick b = bricks(w, 7, 4, 21);
  float e = min(b.edge.x, b.edge.y), big = fbm(uv, ivec2(4), 31), fine = fbm(uv, ivec2(24), 41);
  float chip = smoothstep(0.5, 0.74, fbm(uv, ivec2(11), 51)) * 0.022;
  float face = smoothstep(0.003, 0.013 + chip, e - chip * 0.5);
  float pits = smoothstep(0.62, 0.8, vn(uv, ivec2(46), 61));
  q.h = face * (0.62 + 0.26 * b.id.x) + (fine - 0.5) * 0.22 + (big - 0.5) * 0.12 - pits * 0.07 * face;
  q.c = mix(uA, uB, clamp(0.16 + 0.5 * b.id.y + (fine - 0.5) * 1.3 + (big - 0.5) * 0.6, 0.0, 1.0));
  q.c *= mix(0.34, 1.0, face) * (1.0 - 0.3 * pits);
  float moss = smoothstep(0.62 - uK * 0.34, 0.86 - uK * 0.26, fbm(uv, ivec2(5), 71) * 0.75 + (1.0 - face) * 0.24 + (fine - 0.5) * 0.4);
  q.c = mix(q.c, uD * (0.6 + 0.9 * vn(uv, ivec2(90), 81)), moss);
  q.h += moss * 0.16 * vn(uv, ivec2(60), 82);
  q.r = 0.74 + 0.2 * fine + moss * 0.1;`,
  /** Large worn slabs on the ground. */
  flags: `
  vec2 w = uv + (vec2(fbm(uv, ivec2(6), 3), fbm(uv, ivec2(6), 13)) - 0.5) * 0.026;
  Brick b = bricks(w, 5, 4, 23);
  float e = min(b.edge.x, b.edge.y), big = fbm(uv, ivec2(4), 31), fine = fbm(uv, ivec2(22), 41);
  Cell crack = cells(uv + (fine - 0.5) * 0.03, ivec2(5), 0.95, 57);
  float broken = line(crack.b - crack.a, 0.035) * step(0.56, b.id.z) * 0.9;
  float face = smoothstep(0.002, 0.014, e - 0.012 * smoothstep(0.55, 0.75, fbm(uv, ivec2(13), 51)));
  q.h = face * (0.7 + 0.2 * b.id.x + (b.at.x - 0.5) * (b.id.y - 0.5) * 0.2) - broken * 0.4 + (fine - 0.5) * 0.14 + (big - 0.5) * 0.1;
  q.c = mix(uA, uB, clamp(0.26 + 0.5 * b.id.y + (fine - 0.5) * 1.0 + (big - 0.5) * 0.7, 0.0, 1.0)) * mix(0.36, 1.0, face) * (1.0 - broken * 0.55);
  float moss = smoothstep(0.62 - uK * 0.3, 0.84 - uK * 0.24, fbm(uv, ivec2(5), 71) * 0.7 + (1.0 - face) * 0.34 + (fine - 0.5) * 0.4);
  q.c = mix(q.c, uD * (0.6 + 0.9 * vn(uv, ivec2(90), 81)), moss);
  q.r = 0.5 + 0.36 * fine + moss * 0.2 + (1.0 - face) * 0.16;`,
  /** Round stones set in earth. */
  cobble: `
  vec2 w = uv + (vec2(fbm(uv, ivec2(9), 3), fbm(uv, ivec2(9), 13)) - 0.5) * 0.02;
  Cell c = cells(w, ivec2(15, 17), 0.72, 25);
  float gap = c.b - c.a, fine = fbm(uv, ivec2(30), 41), big = fbm(uv, ivec2(4), 31);
  float stone = smoothstep(0.05, 0.3, gap + (fine - 0.5) * 0.12);
  float sunk = smoothstep(0.52, 0.72, fbm(uv, ivec2(5), 91)) * uK;
  q.h = stone * (0.55 + 0.25 * smoothstep(0.75, 0.0, c.a) + 0.2 * c.id.x) * (1.0 - sunk * 0.5) + (fine - 0.5) * 0.12 + (1.0 - stone) * vn(uv, ivec2(70), 43) * 0.12;
  q.c = mix(mix(uA, uB, 0.2 + 0.7 * c.id.y), uD, 0.4 * c.id.z) * (0.76 + 0.5 * fine);
  q.c = mix(uA * (0.42 + 0.3 * vn(uv, ivec2(64), 44)), q.c, stone * (1.0 - sunk * 0.45)) * (0.84 + 0.32 * big);
  q.r = mix(0.95, 0.52 + 0.3 * fine, stone);`,
  /** Earth, needles and twigs. k: moss. */
  forest: `
  float big = fbm(uv, ivec2(4), 31), fine = fbm(uv, ivec2(28), 41);
  q.h = 0.3 + (big - 0.5) * 0.5 + (fine - 0.5) * 0.3;
  q.c = mix(uA * 0.7, uA * 1.5, clamp(fine * 1.3 - 0.15, 0.0, 1.0));
  q.r = 0.9;
  for (int k = 0; k < 3; k++) {
    vec3 s = stick(uv + float(k) * 0.37, ivec2(17 + k * 6), 0.46, 101 + k);
    float on = line(s.x, 0.075);
    q.h += on * 0.16;
    q.c = mix(q.c, uB * (0.42 + 0.75 * s.z), on * 0.88);
  }
  vec3 twig = stick(uv, ivec2(4), 0.42, 131);
  float wood = line(twig.x, 0.036);
  q.h += wood * 0.42;
  q.c = mix(q.c, uA * (1.1 + twig.z), wood);
  float moss = smoothstep(0.66 - uK * 0.3, 0.76 - uK * 0.22, fbm(uv, ivec2(5), 71) + (fine - 0.5) * 0.28);
  Cell pad = cells(uv, ivec2(34), 0.9, 73);
  q.h = mix(q.h, 0.62 + 0.3 * (1.0 - pad.a) + 0.12 * fine, moss);
  q.c = mix(q.c, uD * (0.45 + 0.95 * (1.0 - pad.a)) * (0.7 + 0.6 * vn(uv, ivec2(110), 74)), moss);`,
  /** Fallen leaves over earth. a: earth, b and c: the leaves. */
  litter: `
  float big = fbm(uv, ivec2(4), 31), fine = fbm(uv, ivec2(30), 41);
  q.h = (big - 0.5) * 0.3 + fine * 0.2;
  q.c = uA * (0.6 + 0.9 * fine);
  q.r = 0.92;
  for (int k = 0; k < 4; k++) {
    ivec2 n = ivec2(11 + k * 3);
    vec2 p = (uv + float(k) * 0.29) * vec2(n), f = fract(p);
    ivec2 i = ivec2(floor(p));
    for (int y = -uOne; y <= uOne; y++) for (int x = -uOne; x <= uOne; x++) {
      vec3 s = rnd(i + ivec2(x, y), n, 201 + k), t = rnd(i + ivec2(x, y), n, 251 + k);
      if (t.x > uK + 0.12 || t.x > 0.3 + big * 1.1) continue;
      vec2 d = f - vec2(float(x), float(y)) - 0.5 - (s.xy - 0.5) * 0.9;
      float a = s.z * 6.2832;
      d = vec2(d.x * cos(a) + d.y * sin(a), d.y * cos(a) - d.x * sin(a));
      d.y += d.x * d.x * (t.z - 0.5) * 1.2;
      float len = 0.4 + 0.16 * t.y, u = clamp(d.x / len, -1.0, 1.0);
      float wide = len * 0.42 * (1.0 - u * u) * (1.0 - 0.36 * u) * (1.0 + 0.12 * sin(u * 26.0));
      float in1 = smoothstep(0.0, 0.03, wide - abs(d.y)) * step(abs(d.x), len);
      if (in1 <= 0.0) continue;
      float vein = line(abs(d.y), 0.016) + 0.5 * line(abs(fract((abs(d.y) + d.x * 0.8) * 9.0) - 0.5), 0.12);
      vec3 col = mix(uB, uD, smoothstep(0.3, 0.75, t.y)) * (0.45 + 0.85 * t.z);
      col = mix(col, uA * 1.7, smoothstep(0.78, 0.95, s.x) * 0.8);
      q.c = mix(q.c, col * (1.0 - vein * 0.3) * (0.78 + 0.44 * fine), in1);
      q.h = mix(q.h, 0.32 + float(k) * 0.17 + abs(d.y) * 0.7 * t.z - vein * 0.03, in1);
      q.r = mix(q.r, 0.66 + 0.2 * t.y, in1);
    }
  }`,
  /** Runs up and down. k: lichen. */
  bark: `
  float bend = fbm(uv, ivec2(5, 3), 3) - 0.5, fine = fbm(uv, ivec2(36, 14), 41);
  vec2 w = vec2(uv.x + bend * 0.12, uv.y);
  Cell c = cells(w, ivec2(13, 3), 1.0, 25);
  Cell d = cells(w + 0.13, ivec2(27, 9), 0.95, 35);
  float plate = smoothstep(0.0, 0.42, c.b - c.a + (fine - 0.5) * 0.3), crack = smoothstep(0.0, 0.24, d.b - d.a);
  float fibre = vn(vec2(w.x, uv.y), ivec2(84, 6), 45);
  q.h = plate * (0.34 + 0.18 * c.id.x) + crack * 0.26 * (0.4 + 0.6 * plate) + fibre * 0.16 + (fine - 0.5) * 0.22;
  q.c = mix(uA, uB, clamp(q.h * 1.15 - 0.16 + (fine - 0.5) * 0.5, 0.0, 1.0)) * (0.72 + 0.4 * c.id.y);
  float lichen = smoothstep(0.7 - uK * 0.26, 0.86 - uK * 0.2, fbm(uv, ivec2(5), 71) + (fine - 0.5) * 0.5 + plate * 0.05);
  q.c = mix(q.c, uD * (0.6 + 0.8 * vn(uv, ivec2(80), 74)), lichen * 0.85);
  q.r = 0.86 + 0.12 * fine;`,
  /** Layers of old sand that became stone. */
  strata: `
  float big = fbm(uv, ivec2(3), 31), fine = fbm(uv, ivec2(30, 40), 41);
  float y = uv.y + (big - 0.5) * 0.09 + (vn(uv, ivec2(9, 5), 33) - 0.5) * 0.014;
  float bed = vn(vec2(0.5, y), ivec2(1, 11), 5), thin = vn(vec2(0.5, y), ivec2(1, 38), 6), hair = vn(vec2(uv.x * 0.0 + 0.5, y), ivec2(1, 110), 7);
  Cell c = cells(vec2(uv.x + (big - 0.5) * 0.1, y), ivec2(4, 2), 0.9, 25);
  float split = line(c.b - c.a, 0.05 + 0.05 * fine) * uK;
  float worn = smoothstep(0.55, 0.78, fbm(uv, ivec2(9, 14), 51));
  q.h = bed * 0.5 + thin * 0.26 + hair * 0.09 + (fine - 0.5) * 0.24 - split * 0.5 - worn * 0.16;
  q.c = mix(uA, uB, clamp(0.12 + bed * 0.75 + (thin - 0.5) * 0.5 + (fine - 0.5) * 0.8, 0.0, 1.0));
  q.c = mix(q.c, uD, smoothstep(0.62, 0.8, vn(vec2(0.5, y), ivec2(1, 17), 8)) * 0.75) * (0.8 + 0.4 * fine) * (1.0 - split * 0.6);
  q.r = 0.82 + 0.14 * fine;`,
  /** Ripples the wind has made. k: pebbles. */
  sand: `
  float big = fbm(uv, ivec2(3), 31), fine = vn(uv, ivec2(190), 41), mid = fbm(uv, ivec2(14), 43);
  float wave = uv.y * 15.0 + uv.x * 2.0 + (fbm(uv, ivec2(4), 3) - 0.5) * 3.4 + (mid - 0.5) * 0.5;
  float s = fract(wave), rip = s < 0.7 ? smoothstep(0.0, 0.7, s) : 1.0 - smoothstep(0.7, 1.0, s);
  float calm = smoothstep(0.36, 0.62, fbm(uv, ivec2(3), 61));
  q.h = rip * 0.3 * (0.12 + 0.88 * calm) + (big - 0.5) * 0.4 + fine * 0.05 + 0.2;
  q.c = mix(uA, uB, clamp(0.3 + rip * 0.4 * calm + (big - 0.5) * 0.8 + (fine - 0.5) * 0.34, 0.0, 1.0));
  q.r = 0.84 + 0.12 * fine;
  Cell c = cells(uv, ivec2(24), 1.0, 25);
  float r = 0.1 + 0.2 * c.id.z, on = step(c.id.y, uK * 0.36) * smoothstep(r, r * 0.72, c.a);
  q.h = mix(q.h, q.h + 0.42 * (1.0 - c.a / max(r, 0.01)) + 0.1, on);
  q.c = mix(q.c, uD * (0.5 + 0.8 * c.id.x), on);
  q.r = mix(q.r, 0.55, on);`,
  /** Old plaster. Where it has come off, one sees what is under it (b). k: how much is gone. */
  plaster: `
  float big = fbm(uv, ivec2(3), 31), fine = fbm(uv, ivec2(26), 41), mid = fbm(uv, ivec2(9), 43);
  float gone = smoothstep(0.0, 0.03, fbm(uv, ivec2(4), 61) + (mid - 0.5) * 0.3 - 0.8 + uK * 0.4);
  Cell c = cells(uv + (mid - 0.5) * 0.06, ivec2(5), 0.95, 25);
  float crack = line(c.b - c.a, 0.018) * step(0.45, c.id.x + c.id.y * 0.3);
  Brick b = bricks(uv + (mid - 0.5) * 0.01, 14, 6, 23);
  float face = smoothstep(0.002, 0.009, min(b.edge.x, b.edge.y));
  float smear = vn(uv, ivec2(30, 3), 71);
  q.h = mix(0.72 + (mid - 0.5) * 0.16 + (fine - 0.5) * 0.07 - crack * 0.25, face * (0.3 + 0.14 * b.id.x) + (fine - 0.5) * 0.1, gone);
  vec3 skin = mix(uA, uD, clamp((big - 0.35) * 1.1 + (smear - 0.5) * 0.4, 0.0, 1.0)) * (0.84 + 0.32 * fine) * (1.0 - crack * 0.5);
  q.c = mix(skin, mix(uB * 0.45, uB * (0.8 + 0.5 * b.id.y), face) * (0.8 + 0.4 * fine), gone);
  q.r = 0.84 + 0.12 * fine;`,
  /** Hammered plates, held by rivets. k: rust. */
  steel: `
  float fine = fbm(uv, ivec2(18), 41), hair = vn(uv, ivec2(12, 150), 43), big = fbm(uv, ivec2(4), 31);
  vec2 p = uv * vec2(3.0, 2.0) + vec2(step(1.0, mod(uv.y * 2.0, 2.0)) * 0.5, 0.0), f = fract(p), e2 = min(f, 1.0 - f) / vec2(3.0, 2.0);
  float e = min(e2.x, e2.y), seam = smoothstep(0.001, 0.005, e), id = rnd(ivec2(floor(p)), ivec2(3, 2), 9).x;
  vec2 g = uv * 24.0, o = fract(g) - 0.5;
  float row = step(e, 0.034) * step(0.012, e), rivet = row * smoothstep(0.3, 0.2, length(o));
  q.h = seam * (0.45 + 0.12 * id) + rivet * 0.42 * (1.0 - 5.0 * dot(o, o)) + (fine - 0.5) * 0.16 - 0.03 * hair;
  float bare = smoothstep(0.5, 0.75, fine) * 0.6 + rivet * 0.4 + (1.0 - smoothstep(0.0, 0.012, e - 0.004)) * 0.3;
  q.c = mix(uA * (0.75 + 0.5 * id), uB, clamp(bare * 0.8 + (hair - 0.5) * 0.18, 0.0, 1.0)) * mix(0.35, 1.0, seam);
  float rust = smoothstep(0.66 - uK * 0.3, 0.86 - uK * 0.26, fbm(uv, ivec2(5), 71) + (1.0 - seam) * 0.2 + (fine - 0.5) * 0.5);
  q.c = mix(q.c, uD * (0.5 + 0.9 * vn(uv, ivec2(70), 74)), rust * 0.85);
  q.r = clamp(0.4 + 0.2 * fine + rust * 0.42 - bare * 0.1, 0.2, 1.0);`,
  /** Tread plates underfoot. k: rust. */
  deck: `
  float fine = fbm(uv, ivec2(18), 41), big = fbm(uv, ivec2(4), 31);
  vec2 p = uv * 3.0, f = fract(p), e2 = min(f, 1.0 - f) / 3.0;
  float e = min(e2.x, e2.y), seam = smoothstep(0.001, 0.006, e);
  vec3 id = rnd(ivec2(floor(p)), ivec2(3), 9);
  vec2 g = uv * 30.0;
  float odd = mod(floor(g.x) + floor(g.y), 2.0);
  vec2 o = fract(g) - 0.5;
  o = odd > 0.5 ? vec2(o.x + o.y, o.x - o.y) : vec2(o.x - o.y, o.x + o.y);
  float tread = smoothstep(0.02, -0.06, length(vec2(max(abs(o.x) - 0.36, 0.0), o.y)) - 0.12) * smoothstep(0.02, 0.03, e) * step(0.3, id.x);
  float plain = step(id.x, 0.3), rivet = smoothstep(0.012, 0.008, length(e2 - 0.026));
  q.h = seam * 0.5 + tread * 0.3 + rivet * 0.4 + (fine - 0.5) * 0.14;
  q.c = mix(uA * (0.7 + 0.5 * id.y), uB, clamp(tread * 0.55 + smoothstep(0.52, 0.8, fine) * 0.5 + rivet * 0.4, 0.0, 1.0)) * mix(0.3, 1.0, seam);
  float rust = smoothstep(0.7 - uK * 0.3, 0.88 - uK * 0.26, fbm(uv, ivec2(5), 71) + (1.0 - seam) * 0.16 + (fine - 0.5) * 0.5);
  q.c = mix(q.c, uD * (0.5 + 0.9 * vn(uv, ivec2(70), 74)), rust * 0.8);
  float oil = smoothstep(0.62, 0.7, fbm(uv, ivec2(4), 91));
  q.c *= 1.0 - 0.45 * oil;
  q.r = clamp(0.5 + 0.2 * fine + rust * 0.36 - tread * 0.12 - oil * 0.2, 0.2, 1.0);`,
  /** Rock as it is. k: lichen. */
  rock: `
  float big = fbm(uv, ivec2(3), 31), mid = fbm(uv, ivec2(8), 41), fine = fbm(uv, ivec2(30), 51);
  vec2 w = uv + (vec2(mid, big) - 0.5) * 0.12;
  Cell c = cells(w, ivec2(4), 0.95, 25), d = cells(w + 0.31, ivec2(9), 0.95, 35);
  float crack = line(c.b - c.a, 0.06) * smoothstep(0.35, 0.6, mid + c.id.z * 0.3), small = line(d.b - d.a, 0.07) * step(0.45, d.id.x);
  q.h = 0.36 * (0.5 + dot(c.to, c.id.xy - 0.5)) + 0.24 * (0.5 + dot(d.to, d.id.yz - 0.5)) + (mid - 0.5) * 0.4 + (fine - 0.5) * 0.26 + 0.2 - crack * 0.3 - small * 0.12;
  q.c = mix(uA, uB, clamp(0.3 + (mid - 0.5) * 1.1 + (fine - 0.5) * 1.0 + (c.id.x - 0.5) * 0.35, 0.0, 1.0)) * (1.0 - crack * 0.6 - small * 0.3);
  float lichen = smoothstep(0.68 - uK * 0.3, 0.8 - uK * 0.22, fbm(uv, ivec2(6), 71) + (fine - 0.5) * 0.4);
  q.c = mix(q.c, uD * (0.6 + 0.8 * vn(uv, ivec2(90), 74)), lichen * 0.9);
  q.r = 0.7 + 0.24 * fine;`,
  /** Snow with ice showing through. k: ice. */
  snow: `
  float big = fbm(uv, ivec2(3), 31), mid = fbm(uv, ivec2(9), 41), fine = vn(uv, ivec2(170), 51);
  float drift = uv.y * 6.0 - uv.x * 3.0 + (fbm(uv, ivec2(4), 3) - 0.5) * 2.4 + (mid - 0.5) * 0.7, s = fract(drift), rip = s < 0.75 ? smoothstep(0.0, 0.75, s) : 1.0 - smoothstep(0.75, 1.0, s);
  float ice = smoothstep(0.0, 0.06, fbm(uv, ivec2(4), 61) + (mid - 0.5) * 0.3 - 0.86 + uK * 0.4);
  Cell c = cells(uv + (mid - 0.5) * 0.05, ivec2(6), 0.95, 25);
  float crack = line(c.b - c.a, 0.03);
  float blown = smoothstep(0.4, 0.62, fbm(uv, ivec2(3), 37));
  q.h = mix(0.5 + (big - 0.5) * 0.7 + rip * 0.17 * blown + (mid - 0.5) * 0.3 + fine * 0.05, 0.3 - crack * 0.12 + (big - 0.5) * 0.1, ice);
  q.c = mix(mix(uB, uA, clamp(0.6 + (big - 0.5) * 0.9 + (rip - 0.5) * 0.24 * blown, 0.0, 1.0)) * (0.94 + 0.12 * fine), uD * (0.7 + 0.7 * mid) + crack * 0.12, ice);
  q.r = mix(0.72 + 0.2 * fine, 0.24 + 0.2 * mid, ice);`,
  /** What mushrooms are made of. k: spots. */
  flesh: `
  float big = fbm(uv, ivec2(3), 31), fibre = vn(uv, ivec2(70, 5), 45) * 0.6 + vn(uv, ivec2(140, 9), 46) * 0.4, mid = fbm(uv, ivec2(10), 41);
  Cell c = cells(uv, ivec2(9), 0.95, 25);
  float r = 0.14 + 0.26 * c.id.z, spot = step(c.id.y, 0.35 + 0.5 * uK) * smoothstep(r, r * 0.8, c.a + (mid - 0.5) * 0.12) * step(0.01, uK);
  q.h = 0.34 + fibre * 0.16 + (big - 0.5) * 0.36 + spot * 0.4 * (1.0 - 0.5 * c.a / r) + (mid - 0.5) * 0.12;
  q.c = mix(uA, uD, clamp((big - 0.4) * 1.6, 0.0, 1.0)) * (0.72 + 0.5 * fibre);
  q.c = mix(q.c, uB * (0.8 + 0.4 * mid), spot);
  q.r = 0.5 + 0.2 * mid + spot * 0.16;`,
  /** Soil of a cave, with threads that run through it. */
  web: `
  float big = fbm(uv, ivec2(4), 31), fine = fbm(uv, ivec2(28), 41), mid = fbm(uv, ivec2(10), 43);
  vec2 w = uv + (vec2(mid, fine) - 0.5) * 0.08;
  Cell c = cells(w, ivec2(6), 0.95, 25), d = cells(w + 0.4, ivec2(15), 0.95, 35);
  float web = max(line(c.b - c.a, 0.045), 0.6 * line(d.b - d.a, 0.06)) * smoothstep(0.38, 0.62, big + 0.12 * uK);
  Cell p = cells(uv, ivec2(20), 1.0, 55);
  float stone = step(p.id.y, 0.3) * smoothstep(0.3, 0.2, p.a);
  q.h = 0.3 + (big - 0.5) * 0.5 + (fine - 0.5) * 0.34 + web * 0.12 + stone * 0.24;
  q.c = mix(uA * (0.5 + 1.0 * fine), uD * (0.6 + 0.6 * p.id.x), stone * 0.8);
  q.c = mix(q.c, uB, web * 0.62);
  q.r = clamp(0.5 + 0.42 * fine + web * 0.1 - smoothstep(0.55, 0.7, big) * 0.2, 0.2, 1.0);`,
};

export const SCREEN = /* glsl */ `
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** First the colour and the height. Where slopes are not affordable, the dark of the joints is painted into the colour. */
export const paint = (recipe: Drawn['recipe']): string => /* glsl */ `
${TOOLS}
in vec2 vUv;
layout(location = 0) out vec4 oC;
layout(location = 1) out vec4 oH;
Surf take(vec2 uv) {
  Surf q = Surf(0.5, vec3(0.5), 0.8);
  ${HOW[recipe]}
  return q;
}
void main() {
  Surf q = take(vUv);
  float h = clamp(q.h, 0.0, 1.0);
  oC = vec4(max(q.c, 0.0), 1.0);
  #ifdef FLAT
  oC.rgb *= 0.5 + 0.8 * h;
  #endif
  // Sixteen bits in two channels: with eight a slope would have steps.
  oH = vec4(floor(h * 255.0) / 255.0, fract(h * 255.0), q.r, 1.0);
}`;

/** Before all else: clouds, from which every recipe takes what it needs. */
export const CLOUDS = /* glsl */ `#define CLOUDS
${TOOLS}
in vec2 vUv;
layout(location = 0) out vec4 oC;
void main() { oC = vec4(fbm(vUv, ivec2(4), 11), fbm(vUv, ivec2(4), 23), fbm(vUv, ivec2(4), 37), fbm(vUv, ivec2(4), 53)); }`;

/** Then the slopes, how rough it is, and what lies in the shade of its surroundings. */
export const SLOPES = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 oC;
layout(location = 1) out vec4 oN;
uniform sampler2D uH, uPaint;
uniform float uPush, uSize;
float h(ivec2 o) { ivec2 n = ivec2(int(uSize)); vec4 t = texelFetch(uH, ((ivec2(gl_FragCoord.xy) + o) % n + n) % n, 0); return t.r + t.g / 255.0; }
void main() {
  float x = h(ivec2(1, 0)) - h(ivec2(-1, 0)), y = h(ivec2(0, 1)) - h(ivec2(0, -1)), here = h(ivec2(0));
  vec3 n = normalize(vec3(-x * uPush, -y * uPush, 1.0));
  float sum = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.4, r = (2.0 + float(i)) * uSize / 512.0;
    sum += max(0.0, h(ivec2(vec2(cos(a), sin(a)) * r)) - here - 0.02);
  }
  // Beside the colour: how high it is.
  oC = vec4(texelFetch(uPaint, ivec2(gl_FragCoord.xy), 0).rgb, here);
  oN = vec4(n.xy * 0.5 + 0.5, texelFetch(uH, ivec2(gl_FragCoord.xy), 0).b, 1.0 - clamp(sum * 0.22, 0.0, 0.8));
}`;
export const RECIPES = Object.keys(HOW) as Drawn['recipe'][];
