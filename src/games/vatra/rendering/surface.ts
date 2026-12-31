/**
 * What a point of the world is made of, and how light comes back from it. Text for shaders; stage/glsl.ts puts it into WORLD, so every
 * material that is made with `lit` has all of it.
 *
 *   Surface s = surface(alb, rough, metal, ao);   s.coat = 0.8; ...
 *   vec3 c = shade(s, p, N, G);                   N: the finest normal, G: that of the bare geometry
 *   gl_FragColor = done(fogged(c + glow, p));
 *
 * Helpers: `faces` lays a picture on something from two sides and blends them, `bent` turns its slopes into a normal, `grained` adds the
 * grain of stone close to the eye, PARALLAX(name, HEIGHT) makes a function that shifts uv by the depth of joints.
 */
export const STRUCT = /* glsl */ `
struct Surface {
  /** Its colour, for metals the colour of what they mirror. */
  vec3 alb;
  /** ao: how open it is, darkens only what comes from everywhere. */
  float rough, metal, ao;
  /** A clear film on top of it: lacquer, glass, ice, water. How much, and how rough that film is. */
  float coat, coatRough;
  /** Cloth: fine hair that catches light at the rim. */
  float sheen;
  vec3 sheenHue;
  /** How much light gets through and around it, and in which colour: leaves, ice, wax, caps. */
  float scatter;
  vec3 scatterHue;
  /** 0 dry, 1 under a film of water. */
  float wet;
};
Surface surface(vec3 alb, float rough, float metal, float ao) {
  return Surface(alb, rough, metal, ao, 0.0, 0.12, 0.0, vec3(1.0), 0.0, vec3(1.0), 0.0);
}
`;

/** Needs the uniforms of WORLD, `noise` and `shaded`. */
export const SHADE = /* glsl */ `
/** The sky over the last point that was lit, for those who want more of it. */
vec3 SKY;
/** How bright that is of the last point which came from everywhere: only this gets darker in corners, see rendering/pipeline.ts. */
float DIM = 0.0;
/** How much of the sun gets through the shadow a thing lies in: a crown of leaves shades itself, but it is full of gaps, and leaves are thin. Set it before shade(). */
float AIRY = 0.0;
/** Leaves and blades: how much of the water runs off. 0: it lies there as on stone, in puddles that mirror the sky. They gleam less, too: what a leaf mirrors is mostly other leaves. */
float DRY = 0.0;

float pow5(float x) { float y = x * x; return y * y * x; }
float lumen(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

/** What one light does to the point that is being lit. Set up once a point, asked once a light. */
vec3 qN, qV, qF0, qDif, qMany, qC, qSheen, qThrough;
float qA, qNV, qWrap, qCoat, qCA, qCNV;

float lobe(float a, float nh, float nl, float nv, float wide) {
  // A flame is no point: it widens the spot it leaves, and thins it out by as much.
  float b = min(a + wide, 1.0), t = nh * nh * (b * b - 1.0) + 1.00001;
  return min(a * a / (t * t), 60.0) * 0.5 / (mix(2.0 * nl * nv, nl + nv, b) + 1e-3);
}
/** soft: 1 for light that comes from one side, less for light that comes from all around. wide: half the size of the light, by its distance. most: how bright its image may get. */
vec3 beam(vec3 L, float soft, float wide, float most) {
  float nl = dot(qN, L), front = clamp(nl, 0.0, 1.0);
  vec3 c = qDif * mix(0.62, 1.0, soft) * mix(0.5, clamp((nl + qWrap) / (1.0 + qWrap), 0.0, 1.0), soft);
  #if DETAIL > 0
  if (qWrap > 0.0) c += qThrough * pow(clamp(dot(qV, -normalize(L + qN * 0.35)), 0.0, 1.0), 3.0);
  if (front > 0.0) {
    vec3 H = normalize(L + qV);
    float nh = clamp(dot(qN, H), 0.0, 1.0), lh = clamp(dot(L, H), 0.0, 1.0), f = pow5(1.0 - lh);
    c += (qF0 + (1.0 - qF0) * f) * qMany * min(lobe(qA, nh, front, qNV, wide) * front, most) * soft;
    #if DETAIL > 1
    if (qSheen.x + qSheen.y + qSheen.z > 0.0) {
      float s = sqrt(max(1.0 - nh * nh, 0.0));
      c += qSheen * s * s * s * front / (4.0 * (front + qNV - front * qNV) + 0.05) * 3.0 * soft;
    }
    if (qCoat > 0.0) {
      float cl = clamp(dot(qC, L), 0.0, 1.0), fc = (0.04 + 0.96 * f) * qCoat;
      c = c * (1.0 - fc) + fc * min(lobe(qCA, clamp(dot(qC, H), 0.0, 1.0), cl, qCNV, wide) * cl, most * 0.4) * soft;
    }
    #endif
  }
  #else
  if (front > 0.0) c += qF0 * lobe(max(qA, 0.12), clamp(dot(qN, normalize(L + qV)), 0.0, 1.0), front, qNV, wide) * front * soft;
  #endif
  return c;
}
/** How much of what is mirrored comes back, for light from everywhere. */
vec2 share(float rough, float nv) {
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  return vec2(-1.04, 1.04) * a + r.zw;
}
/** What lies that way. level: 1 on flat ground, which would mirror one of the small fires of the picture over its whole width. open: how much of the sky one sees from here. In a hall it is the light of its lamps that is mirrored. */
vec3 mirrored(vec3 p, vec3 R, float rough, float zone, float open, float level) {
  #if DETAIL > 1
  // A player can have less of it (w): then it is weaker and has no outlines, or it is not looked for at all.
  if (uEnvK.w <= 0.0) return vec3(0.0);
  float lod = max(rough, 1.0 - uEnvK.w) * uEnvK.z;
  vec2 at = vec2(atan(R.z, R.x) * 0.15915494 + 0.5, asin(clamp(R.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  vec4 e = zone < 0.99 ? textureLod(uEnv, vec3(at, uEnvK.x), lod) : vec4(0.0);
  if (zone > 0.01) e = mix(e, textureLod(uEnv, vec3(at, uEnvK.y), lod), zone);
  // Pictures of the sky lie far away, lamps are near: look for them where the mirrored ray gets to.
  vec3 near = texture(uWays, vec3((p.xz + R.xz * mix(3.6, 1.4, rough)) * uField.xy, 2.0)).rgb;
  // Right beside a fire its image would burn a hole into the floor.
  near /= 1.0 + 1.6 * lumen(near);
  return (e.rgb * open + near * min(e.a, mix(9.0, 0.2, level))) * uEnvK.w;
  #else
  return vec3(0.0);
  #endif
}

/** For water and the like, which knows its own fires. */
vec3 mirrored(vec3 p, vec3 R, float rough, float zone, float open) { return mirrored(p, R, rough, zone, open, 0.0); }

/** Everything that shines on a point. */
#ifdef IS_OUTER
uniform float uOuter;
#endif
vec3 shade(Surface s, vec3 p, vec3 N, vec3 G) {
  vec3 V = normalize(uEye - p);
  // Seen from behind there is no light to speak of: bend it back to the eye.
  float back = dot(N, V);
  if (back < 0.02) N = normalize(N + V * (0.02 - back));
  vec4 P = vec4(-99.0, 0.0, 0.0, 1.0);
  ZONE = 0.0;
  if (uAir.z > 0.5) {
    P = texture(uPlace, (p.xz + G.xz * 0.3) * uField.xy);
    #ifdef IS_OUTER
    // The mountain over a hall is seen from the open country only, and lies in its light and its air, whatever is below.
    if (IS_OUTER) {
      P.r = mix(-99.0, P.r, abs(P.b - uOuter) > 0.02 ? 0.0 : 1.0);
      P.b = uOuter;
    }
    #endif
    ZONE = P.b;
  }
  #if DETAIL > 0
  BARE = P.a;
  vec4 soak = damp(p, G) * (1.0 - DRY);
  s.wet = max(s.wet, soak.x);
  if (s.wet > 0.004) {
    // What drinks water gets darker, and all of it gets smooth.
    s.alb *= mix(1.0, mix(0.42, 0.8, s.metal), s.wet * clamp(s.rough * 1.4 - 0.2, 0.0, 1.0));
    s.rough = mix(s.rough, s.rough * 0.42, s.wet);
    float film = max(soak.y, s.wet * 0.55);
    s.coatRough = mix(mix(s.coatRough, 0.16, step(s.coat, film)), 0.045, soak.y);
    s.coat = max(s.coat, film);
    N = normalize(mix(N, normalize(G + vec3(soak.z, 0.0, soak.w)), soak.y * 0.92));
  }
  #endif
  // Normals that differ within one dot make it rougher instead of making it glitter.
  #if DETAIL > 1
  vec3 nx = dFdx(N), ny = dFdy(N);
  float rough = sqrt(sqrt(clamp(pow(s.rough, 4.0) + min(0.5 * (dot(nx, nx) + dot(ny, ny)), 0.12), 0.0, 1.0)));
  #else
  float rough = s.rough;
  #endif
  qN = N;
  qV = V;
  qF0 = mix(vec3(0.04), s.alb, s.metal);
  qA = max(rough * rough, 0.0016);
  qNV = clamp(dot(N, V), 0.001, 1.0);
  qWrap = s.scatter;
  qThrough = s.scatterHue * s.scatter * 0.5 * (1.0 - s.metal);
  vec2 f = share(rough, qNV);
  // Light that bounces between the grains more than once is not lost.
  qMany = (1.0 + qF0 * (1.0 / max(f.x + f.y, 0.05) - 1.0)) * (1.0 - 0.8 * DRY);
  vec3 back0 = (qF0 * f.x + f.y) * qMany;
  qDif = s.alb * (1.0 - s.metal) * (1.0 - back0);
  qSheen = s.sheenHue * s.sheen;
  qCoat = s.coat;
  #if DETAIL > 1
  qC = normalize(mix(G, N, s.wet > 0.004 ? 0.25 + 0.75 * soak.y : 0.35));
  qCA = max(s.coatRough * s.coatRough, 0.0012);
  qCNV = clamp(dot(qC, V), 0.001, 1.0);
  #endif

  // The lamps that stand still.
  vec2 uv = (p.xz + G.xz * 0.8) * uField.xy;
  vec4 A = texture(uWays, vec3(uv, 2.0)), B = texture(uWays, vec3(uv, 0.0));
  vec3 to = vec3(B.x, B.y - p.y, B.z);
  float ref = B.x * B.x + B.z * B.z + (B.y - B.w - 1.0) * (B.y - B.w - 1.0), d2 = dot(to, to);
  float k = min((ref + 9.0) / (d2 + 9.0), 1.6);
  float flick = 1.0 + 0.10 * (noise(vec3(p.xz * 0.16, uTime * 2.6)) - 0.5) + 0.07 * (noise(vec3(p.xz * 0.3, uTime * 9.0)) - 0.5);
  vec3 warm = A.rgb * k * flick;
  float fire = 1.0, sure = A.a, most = mix(0.3, 1.2, s.metal);
  #ifdef FIRES
  // Where one fire outshines the others the light comes from there and nowhere else.
  vec2 own = torched(p, G, A.rgb, B.w);
  to = mix(to, uFireAt.xyz - p, own.x);
  d2 = dot(to, to);
  sure = mix(sure, 1.0, own.x * 0.8);
  fire = 1.0 - own.x * (1.0 - own.y);
  #endif
  vec3 c = warm * beam(normalize(to + vec3(0.0, 0.001, 0.0)), sure, min(0.32 * inversesqrt(d2 + 0.1), 0.4), most) * fire;
  #ifdef SHADOWS
  vec2 dark = shaded(p, G);
  #endif
  // The sun, or the moon.
  vec3 sky = uSky[0], earth = uEarth[0], side = uSide[0];
  float open = 1.0;
  if (uAir.z > 0.5) {
    open = mix(0.34, 1.0, P.a);
    sky = mix(uSky[0], uSky[1], P.b) * open;
    earth = mix(uEarth[0], uEarth[1], P.b) * open;
    side = mix(uSide[0], uSide[1], P.b) * open;
    vec3 way = P.b > 0.5 ? uSunWay[1] : uSunWay[0], sun = mix(uSunHue[0], uSunHue[1], P.b);
    float s0 = smoothstep(-0.3, 0.3, p.y - P.r + 0.1);
    // Light falls through leaves in spots.
    float gap = 1.0;
    if (P.g > 0.01) {
      vec2 q = p.xz - way.xz / max(way.y, 0.2) * p.y;
      float n = noise(vec3(q * 0.8, uTime * 0.05)) * 0.62 + noise(vec3(q * 2.3, uTime * 0.11 + 4.0)) * 0.38;
      gap = 1.0 - P.g * smoothstep(0.62, 0.42, n);
    }
    #ifdef SHADOWS
    gap = mix(gap, 1.0 - (1.0 - dark.x) * (0.97 - AIRY), dark.y * uShadeK.y);
    #endif
    c += sun * s0 * gap * beam(way, 1.0, 0.02, 9.0);
  }
  SKY = sky;
  // The ones that move.
  for (int i = 0; i < LAMPS; i++) {
    vec4 q = uLampAt[i];
    if (q.w <= 0.0) continue;
    vec3 l = q.xyz - p;
    float e = dot(l, l), far = max(0.0, 1.0 - e / (q.w * q.w));
    if (far <= 0.0) continue;
    float near = inversesqrt(e + 1e-4), power = far * far / (1.0 + e * (i == 0 ? 0.055 : 0.09));
    #ifdef SHADOWS
    if (i == 0) power *= mix(1.0, dark.x, uShadeK.x);
    #endif
    // The lamp of the hero is a wide soft glow above him: it may not lie on wet ground as a white spot.
    c += uLampC[i].rgb * power * beam(l * near, 1.0, i == 0 ? 0.55 : min(0.3 * near, 0.4), mix(0.8, 4.0, s.metal));
  }

  // What comes from everywhere: from above, from the horizon, from the ground, and what the walls around the lamps send back.
  float up = N.y * 0.5 + 0.5, down = 1.0 - up;
  up *= up;
  down *= down;
  vec3 bounce = texture(uWays, vec3((p.xz + N.xz * 1.1) * uField.xy, 1.0)).rgb * (1.0 - 0.62 * up);
  #if DETAIL > 1
  bounce *= uEnvK.w;
  #endif
  vec3 all = sky * up + earth * down + side * (1.0 - up - down) + bounce;
  #ifdef MAGMA
  all += magma(p, N);
  #endif
  #ifdef SHADOWS
  // Shadows and dark corners take away more than there is: what the stones around send back a second time makes up for it. So every tier is as bright as the others.
  all *= 1.42;
  #endif
  // Pale stone in a corner is lit by the stone beside it, dark stone is not.
  vec3 ao = max(vec3(s.ao), ((s.ao * (2.0404 * s.alb - 0.3324) + (0.6417 - 4.7951 * s.alb)) * s.ao + (2.7552 * s.alb + 0.6903)) * s.ao);
  vec3 dim = (qDif + qThrough * 0.6) * all * ao;
  #if DETAIL > 1
  if (s.sheen > 0.0) dim += qSheen * all * ao * pow5(1.0 - qNV) * 1.5;
  vec3 R = reflect(-V, N);
  R = normalize(mix(R, N, rough * rough * 0.6));
  // Nothing is mirrored from under the ground, and little from inside of a joint.
  float low = clamp(1.0 + 1.3 * dot(R, G), 0.0, 1.0), seen = low * low * clamp(pow(qNV + s.ao, exp2(-16.0 * rough - 1.0)) - 1.0 + s.ao, 0.0, 1.0);
  float level = smoothstep(0.8, 0.95, G.y);
  dim += mirrored(p, R, rough, ZONE, open, level) * back0 * seen;
  if (s.coat > 0.0) {
    vec3 Q = reflect(-V, qC);
    float fc = (0.04 + 0.96 * pow5(1.0 - qCNV)) * s.coat, lift = clamp(1.0 + 1.3 * dot(Q, G), 0.0, 1.0);
    dim = dim * (1.0 - fc) + mirrored(p, Q, s.coatRough, ZONE, open, level) * fc * lift * mix(1.0, s.ao, 0.5);
  }
  #else
  dim += back0 * (all * 1.5 + A.rgb * 0.18) * mix(0.35, 1.0, s.metal) * s.ao;
  #endif
  DIM = lumen(dim);
  return c + dim;
}

/** The short way to say it. wrap lets light creep around soft things. */
vec3 lit(vec3 p, vec3 N, vec3 alb, float rough, float metal, float ao, float wrap) {
  Surface s = surface(alb, rough, metal, ao);
  s.scatter = wrap;
  s.scatterHue = alb;
  return shade(s, p, N, N);
}
`;

/** How pictures are laid on things. */
export const LAY = /* glsl */ `
/** One side from which a picture is laid on something: where on it, how that changes from dot to dot, which way it lies, how much of it one sees. */
struct Face { vec2 uv, dx, dy; vec3 T, B; float w; };
Face sideOf(vec3 p, vec3 dx, vec3 dy, vec3 G, int axis) {
  if (axis == 1) return Face(vec2(p.x, -p.z), vec2(dx.x, -dx.z), vec2(dy.x, -dy.z), vec3(1, 0, 0), vec3(0, 0, -1), 1.0);
  if (axis == 0) { float s = G.x < 0.0 ? -1.0 : 1.0; return Face(vec2(-s * p.z, p.y), vec2(-s * dx.z, dx.y), vec2(-s * dy.z, dy.y), vec3(0, 0, -s), vec3(0, 1, 0), 1.0); }
  float s = G.z < 0.0 ? -1.0 : 1.0;
  return Face(vec2(s * p.x, p.y), vec2(s * dx.x, dx.y), vec2(s * dy.x, dy.y), vec3(s, 0, 0), vec3(0, 1, 0), 1.0);
}
/** The two sides that matter most. b.w is 0 where one is enough. p in metres; multiply uv, dx and dy by one over the width of the picture. */
/** Which way a face looks for its pictures: as its corners say, unless it lies quite differently itself. Else one line of the picture would be drawn over all of it, as stripes. */
vec3 facing(vec3 p, vec3 G) {
  vec3 F = cross(dFdx(p), dFdy(p)), n = abs(G) * vec3(1.0, 1.12, 1.0);
  F *= (dot(F, G) < 0.0 ? -1.0 : 1.0) / max(length(F), 1e-12);
  float most = n.x > n.y && n.x > n.z ? F.x : n.y > n.z ? F.y : F.z;
  return abs(most) < 0.3 ? F : G;
}
void faces(vec3 p, vec3 G, out Face a, out Face b) {
  vec3 n = abs(G), dx = dFdx(p), dy = dFdy(p);
  // Level ground is seen from above a little longer than it should be: joints must not climb up walls.
  n.y *= 1.12;
  int one = n.x > n.y && n.x > n.z ? 0 : n.y > n.z ? 1 : 2, last = n.x <= n.y && n.x < n.z ? 0 : n.y <= n.z && n.y < n.x ? 1 : 2, two = 3 - one - last;
  if (one == last) { last = (one + 2) % 3; two = (one + 1) % 3; }
  a = sideOf(p, dx, dy, G, one);
  b = sideOf(p, dx, dy, G, two);
  vec2 w = pow(max((vec2(n[one], n[two]) - 0.5) * 2.0, 0.0) + vec2(1e-4, 0.0), vec2(3.0));
  w /= w.x + w.y;
  a.w = w.x;
  b.w = w.y < 0.02 ? 0.0 : w.y;
}
/** Slopes -1 to 1 of a picture on that side, as a push on the normal. Add up those of all sides, then normalize(G + sum). */
vec3 bent(Face f, vec2 slope) {
  float z = sqrt(max(1.0 - dot(slope, slope), 0.06));
  return (f.T * slope.x + f.B * slope.y) / z * f.w;
}
#if DETAIL > 1
/** The grain of stone: one picture for all, seen only from close by. much: 1 for rough rock, 0.3 for what is dressed. Changes roughness, too. */
vec3 grained(vec3 N, vec3 p, vec3 G, float much, inout float rough) {
  float d = length(p - uEye), near = smoothstep(11.0, 2.5, d) * much;
  if (near < 0.01) return N;
  vec3 n = abs(G);
  vec2 uv = n.y > n.x && n.y > n.z ? p.xz : n.x > n.z ? p.zy : p.xy;
  vec4 a = texture(uFine, uv * 2.7), b = texture(uFine, uv.yx * 9.1 + 0.3);
  vec2 q = ((a.xy - 0.5) * 1.1 + (b.xy - 0.5) * 0.7 * smoothstep(5.0, 1.5, d)) * near;
  rough = clamp(rough + (a.w - 0.5) * 0.3 * near, 0.03, 1.0);
  vec3 T = n.y > n.x && n.y > n.z ? vec3(1, 0, 0) : n.x > n.z ? vec3(0, 0, 1) : vec3(1, 0, 0), B = n.y > n.x && n.y > n.z ? vec3(0, 0, 1) : vec3(0, 1, 0);
  return normalize(N + T * q.x + B * q.y);
}
#endif
#ifdef DEEP
/** How far from the eye joints still have depth. */
float depthful(vec3 p) { return smoothstep(15.0, 5.0, length(p - uEye)) * (1.0 - 0.6 * uIso); }
/**
 * PARALLAX(name, HEIGHT) makes vec2 name(Face f, vec3 v, float deep): f.uv shifted to where the eye really looks. HEIGHT(uv, dx, dy) is an
 * expression, 0 at the bottom of the joints and 1 on top. v: the way to the eye. deep: depth of the joints by the width of the picture.
 */
#define PARALLAX(name, HEIGHT) \\
vec2 name(Face f, vec3 v, vec3 G, float deep) { \\
  vec3 t = vec3(dot(v, f.T), dot(v, f.B), max(dot(v, G), 0.18)); \\
  int n = int(mix(14.0, 6.0, t.z)); \\
  float st = 1.0 / float(n), level = 1.0, was = 1.0, h = 1.0; \\
  vec2 by = -t.xy / t.z * deep * st, uv = f.uv; \\
  h = HEIGHT(uv, f.dx, f.dy); \\
  for (int i = 0; i < n && h < level; i++) { was = h - level; level -= st; uv += by; h = HEIGHT(uv, f.dx, f.dy); } \\
  float now = h - level; \\
  return uv - by * clamp(now / max(now - was, 1e-3), 0.0, 1.0) * step(1e-4, 1.0 - level); \\
}
#endif
`;
