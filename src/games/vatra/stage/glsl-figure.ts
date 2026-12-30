/**
 * Everybody who moves, and the small things that are baked like them. A corner has the number of its joint in aN.w; aJ says which second
 * joint it follows, how much (0 to 1), and to which group it belongs (1 to 7, 0: to none). An instance is told: the matrices of its joints,
 * then how it fares, its colour, what it wears, and the light of the last blow (`How`, `Hue`, `More`, `Blow` in figures.ts).
 */
const BONES = /* glsl */ `

attribute vec4 aN, aJ;
uniform highp sampler2D uBones;
uniform float uSize;
uniform int uWide;
vec4 told(int k) { return texelFetch(uBones, ivec2(uWide + k, gl_InstanceID), 0); }
vec4 line(int joint, int k) { return texelFetch(uBones, ivec2(joint * 3 + k, gl_InstanceID), 0); }
/** The matrix of this corner: that of its joint, or of two of them, mixed. False: this one does not wear it. */
bool boned(out vec4 a, out vec4 b, out vec4 c) {
  int one = int(aN.w * 127.0 + 0.5);
  a = line(one, 0);
  b = line(one, 1);
  c = line(one, 2);
  if (aJ.y > 0.5) {
    float part = aJ.y / 31.0;
    int two = int(aJ.x + 0.5);
    a = mix(a, line(two, 0), part);
    b = mix(b, line(two, 1), part);
    c = mix(c, line(two, 2), part);
  }
  return aJ.z < 0.5 || ((int(told(2).x + 0.5) >> int(aJ.z + 0.5)) & 1) == 0;
}
/** Which joints the lower pieces of a cloak are, or -1. */
uniform vec3 uDrape;
uniform float uTime;
/**
 * Its pieces are stiff, its cloth is not: where a cloak flies, small waves run down its folds. The further it hangs out and the further down, the
 * more. Only ever away from the back. q: a corner as it was made, metres from the neck. n: which way it looks.
 */
void drape(vec4 b, inout vec3 q, inout vec3 n) {
  if (uDrape.x < 0.0) return;
  vec3 one = vec3(floor(aN.w * 127.0 + 0.5));
  if (aJ.y > 0.5) one = mix(one, vec3(floor(aJ.x + 0.5)), step(15.5, aJ.y));
  if (!any(lessThan(abs(uDrape - one), vec3(0.5)))) return;
  float flies = 1.0 - b.y * inversesqrt(max(1e-6, dot(b.xyz, b.xyz)));
  float down = clamp((-q.y - 0.2) * 1.1, 0.0, 1.0), far = 0.05 * smoothstep(0.01, 0.22, flies) * down;
  if (far < 0.0005) return;
  float own = float(gl_InstanceID) * 1.7, side = q.x * 5.0 + own;
  float u = -q.y * 7.5 - uTime * 8.0 + 1.2 * sin(side), v = q.x * 11.0 - q.y * 3.0 - uTime * 5.3 + own;
  q.z -= far * (0.5 + 0.3 * sin(u) + 0.2 * sin(v));
  vec2 g = -far * (0.3 * cos(u) * vec2(6.0 * cos(side), -7.5) + 0.2 * cos(v) * vec2(11.0, -3.0));
  n = normalize(n + vec3(-g * n.z, dot(g, n.xy)));
}
`;
export const FIGURE = {
  vertex: /* glsl */ `
${BONES}
varying vec3 vPos, vNor, vSelf;
varying vec2 vUv;
flat varying vec4 vHow, vHue, vMore, vBlow;
void main() {
  vec4 a, b, c, q = vec4(position * uSize, 1.0);
  bool worn = boned(a, b, c);
  vec3 n = aN.xyz;
  drape(b, q.xyz, n);
  vPos = vec3(dot(a, q), dot(b, q), dot(c, q));
  // A corner that looks nowhere would shine like a lamp: it looks up.
  vNor = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)) + vec3(0.0, 1e-4, 0.0));
  vSelf = position * uSize;
  vUv = uv;
  vHow = told(0);
  vHue = told(1);
  vMore = told(2);
  vBlow = told(3);
  gl_Position = worn ? projectionMatrix * viewMatrix * vec4(vPos, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vNor, vSelf;
varying vec2 vUv;
/** Struck, burning, frozen, how much of it is gone. A colour, and how much its own light glows. Then for the corners what it does not wear, how wet it is, how sooty, how strongly its own light burns beyond that. Then from where the last blow came, and its colour. */
flat varying vec4 vHow, vHue, vMore, vBlow;
#ifdef MAPS
uniform sampler2D uC, uM;
/** 1 where green points the way v grows, -1 in the pictures of before. */
uniform float uGreen;
#if DETAIL > 1
uniform sampler2D uN;
#endif
#endif
uniform vec3 uPlain;
#ifdef ALIVE
/** How clearly it stands out: for foes as much as the player wishes, for heroes a little. Then the light at its rim. */
uniform float uSeen, uStands;
uniform vec3 uRim, uLine;
#endif
#ifdef HEWN
/** Things of stone are of the stone of the place. x of the last: whether its pictures have come. */
uniform sampler2D uTC, uTN;
uniform vec3 uTrimTint;
uniform float uHewn;
#endif

void main() {
  float grain = noise(vSelf * 13.0) * 0.7 + noise(vSelf * 31.0) * 0.3;
  if (vHow.w > 0.0) {
    float left = grain - vHow.w * 1.15 + 0.05;
    if (left < 0.0) discard;
  }
  // From behind the shoulder nobody stands between the eye and the hero: of whoever does only a veil is left. Whoever stands beside that line is there as everybody else is.
  // And what comes right up to the eye gives way bit by bit, one's own hero too: before a wall nobody is gone at once.
  if (uIso < 0.5) {
    vec3 way = uHero + vec3(0.0, 1.2, 0.0) - uEye, v = vPos - uEye;
    float arm = length(way), along = dot(v, way) / arm, off = length(v - way * (along / arm));
    float gives = arm < 6.0 ? smoothstep(arm - 0.75, arm - 1.5, along) * smoothstep(0.9, 0.5, off) * 0.86 : 0.0;
    gives = max(gives, smoothstep(0.85, 0.3, length(v)));
    if (hatched(gives * (1.0 - uIso))) discard;
  }
  vec3 N = normalize(vNor);
  // What one sees looks at the eye. Where legs pull a skirt out of its shape its normals may point away, and then the light of the rim would lie on all of it.
  vec3 F = cross(dFdx(vPos), dFdy(vPos));
  F *= (dot(F, uEye - vPos) < 0.0 ? -1.0 : 1.0) * inversesqrt(max(dot(F, F), 1e-20));
  float agrees = dot(N, F);
  N = normalize((agrees < 0.0 ? -N : N) + F * 3.0 * smoothstep(0.75, 0.15, abs(agrees)));
  vec3 G = N;
  float ao = 1.0;
  #ifdef STATUE
  vec3 alb = uPlain * (0.6 + 0.8 * grain);
  float rough = 0.7, metal = 0.0, own = 0.0;
  N = normalize(N + 0.16 * (vec3(noise(vSelf * 24.0), noise(vSelf * 24.0 + 7.0), noise(vSelf * 24.0 + 13.0)) - 0.5));
  #else
  #ifdef MAPS
  // Rags and mail have holes.
  vec4 cut = texture2D(uC, vUv);
  if (cut.a < 0.5) discard;
  vec3 alb = cut.rgb;
  vec3 m = texture2D(uM, vUv).rgb;
  float rough = m.r, metal = m.g, own = m.b;
  #if DETAIL > 1
  // The slopes, and how open it lies. Pictures of before have the third part of the normal there, which is 1 on everything smooth.
  vec3 t = texture2D(uN, vUv).xyz;
  ao = t.z;
  t.xy = (t.xy * 2.0 - 1.0) * vec2(1.0, uGreen);
  t.z = sqrt(max(1.0 - dot(t.xy, t.xy), 0.04));
  vec3 px = dFdx(vPos), py = dFdy(vPos);
  vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 cx = cross(py, N), cy = cross(N, px);
  vec3 T = cx * ux.x + cy * uy.x, B = cx * ux.y + cy * uy.y;
  float big = max(dot(T, T), dot(B, B));
  if (big > 1e-12) N = normalize((T * t.x + B * t.y) * inversesqrt(big) + N * t.z);
  #endif
  #else
  vec3 alb = uPlain;
  float rough = 0.8, metal = 0.0, own = 0.0;
  #endif
  #endif
  #ifdef HEWN
  if (uHewn > 0.5 && metal < 0.4 && own < 0.12) {
    vec3 px2 = dFdx(vSelf), py2 = dFdy(vSelf), an = abs(cross(px2, py2)) + 1e-9;
    an /= an.x + an.y + an.z;
    float j = (grain - 0.5) * 0.34;
    vec2 q, qx, qy;
    if (an.y > max(an.x, an.z) + j) { q = vSelf.xz; qx = px2.xz; qy = py2.xz; }
    else if (an.x > an.z + j) { q = vSelf.zy; qx = px2.zy; qy = py2.zy; }
    else { q = vSelf.xy; qx = px2.xy; qy = py2.xy; }
    q *= 0.6; qx *= 0.6; qy *= 0.6;
    vec3 hew = textureGrad(uTC, q, qx, qy).rgb * uTrimTint;
    #ifdef STATUE
    alb = hew * 0.8;
    #else
    // What was baked into it only says where it is dark.
    alb = hew * clamp(0.3 + dot(alb, vec3(0.3, 0.5, 0.2)) * 7.0, 0.3, 1.15);
    #endif
    rough = 0.82;
    #if DETAIL > 1
    N = G;
    vec3 t2 = textureGrad(uTN, q, qx, qy).xyz * 2.0 - 1.0;
    vec3 wx = dFdx(vPos), wy = dFdy(vPos);
    vec3 dx2 = cross(wy, N), dy2 = cross(N, wx);
    vec3 T2 = dx2 * qx.x + dy2 * qy.x, B2 = dx2 * qx.y + dy2 * qy.y;
    float big2 = max(dot(T2, T2), dot(B2, B2));
    if (big2 > 1e-12) N = normalize((T2 * t2.x + B2 * t2.y) * inversesqrt(big2) * 0.8 + N * max(t2.z, 0.2));
    #endif
  }
  #endif
  vec3 glow = alb * own * 3.0 * vHue.w * (1.0 + vMore.w);
  alb *= vHue.rgb;
  // The inner side of a coat or a skirt: little light gets there.
  if (!gl_FrontFacing) { alb *= 0.45; ao *= 0.6; }
  // Frost whitens what looks up.
  float rime = vHow.z * smoothstep(-0.2, 0.7, N.y + grain * 0.7 - 0.3);
  alb = mix(alb, vec3(0.42, 0.6, 0.72), rime * 0.75);
  rough = mix(rough, 0.35, rime);
  // Soot of the fire that killed it, or of the one it walked through.
  float soot = vMore.z * smoothstep(0.15, 0.75, grain + vMore.z * 0.6);
  alb = mix(alb, vec3(0.012, 0.011, 0.01), soot * 0.92);
  rough = mix(rough, 0.85, soot);
  metal *= 1.0 - soot * 0.8;
  Surface s = surface(alb, clamp(rough, 0.16, 1.0), metal, ao);
  s.wet = vMore.y;
  // Cloth and leather: light creeps around them, and fine hair catches it at the rim.
  float soft = (1.0 - metal) * smoothstep(0.55, 0.85, rough);
  s.scatter = 0.1 + 0.16 * soft;
  s.scatterHue = alb;
  s.sheen = 0.5 * soft * (1.0 - soot);
  s.sheenHue = alb * 1.4 + 0.02;
  vec3 c = shade(s, vPos, N, G) + glow;
  vec3 V = normalize(uEye - vPos);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  // A little light from behind, so that nobody is lost against the dark.
  c += (alb * 0.6 + 0.02) * rim * ao * (SKY * 2.2 + texture(uLight, vPos.xz * uField.xy).rgb * 0.24);
  c += vec3(1.0, 0.34, 0.06) * vHow.y * (rim * 1.5 + 0.35 * smoothstep(0.55, 0.9, grain));
  // Struck: an edge of light on the side the blow came from, and for a hard one a third more light on the whole body. Nothing is painted over.
  if (vHow.x > 0.0) {
    vec3 from = normalize(vec3(cos(vBlow.x), 0.45, sin(vBlow.x)));
    float side = vBlow.x > 4.0 ? 0.8 : smoothstep(-0.3, 0.65, dot(N, from));
    float edge = pow(1.0 - max(dot(normalize(N + G), V), 0.0), 3.2);
    c *= 1.0 + 0.33 * smoothstep(0.5, 1.0, vHow.x) * vBlow.yzw;
    c += vBlow.yzw * vHow.x * edge * side * 0.9;
  }
  if (vHow.w > 0.0) c += vec3(1.0, 0.36, 0.07) * smoothstep(0.12, 0.0, grain - vHow.w * 1.15 + 0.05) * 3.0;
  // The hero is never in their own dark, nor is what they hold over a wall.
  LOFT = 2.5 * smoothstep(2.6, 1.6, distance(vPos.xz, uHero.xz));
  #ifdef ALIVE
  // From near everybody can be told from the ground. It is from afar that they are lost.
  float stands = uSeen * uStands * mix(0.3, 1.0, smoothstep(4.0, 15.0, length(uEye - vPos)));
  if (stands > 0.0) {
    // Whoever is darker than the eye can tell from the ground is lifted out of the dark, all of it alike, so that its form stays.
    // In part it goes by the light that falls there and not by the paint: what is painted black stays darker than what is beside it.
    float l = lumen(c) * pow(0.07 / (min(lumen(alb), 0.07) + 0.004), 0.4);
    c *= 1.0 + stands * clamp(0.075 / (l + 0.012) - 1.0, 0.0, 2.6);
    // A thin light around it, in its own colour for the most part, stronger where it looks up: from above that is where one sees it.
    // A flat piece of cloth seen from its edge would be pale all over, so there is an end to it.
    float around = min(pow(1.0 - max(dot(G, V), 0.0), 3.0), 0.55) * (0.45 + 0.55 * clamp(G.y + 0.35, 0.0, 1.0));
    c += (uRim * 0.45 + alb * 1.1) * around * stands;
    // And the air does not swallow it as fast as it does the stone.
    vec3 clear = c;
    c = fogged(c, vPos);
    c = mix(c, clear, 0.55 * stands * (1.0 - lost(vPos.xz, LOFT)));
  } else c = fogged(c, vPos);
  // Where the hero sees nothing only an outline is left of those who hunt, and of friends.
  float dark = lost(vPos.xz, LOFT);
  if (dark > 0.0) c += uLine * (pow(1.0 - abs(dot(G, V)), 2.0) * 1.1 + 0.07) * floor((vMore.x + 0.5) / 256.0) * 0.333 * dark * uSeen;
  gl_FragColor = done(c);
  #else
  gl_FragColor = done(fogged(c, vPos));
  #endif
}`,
  shade: /* glsl */ `
${BONES}
void main() {
  vec4 a, b, c, q = vec4(position * uSize, 1.0);
  bool worn = boned(a, b, c);
  vec3 n = aN.xyz;
  drape(b, q.xyz, n);
  gl_Position = worn ? projectionMatrix * viewMatrix * vec4(dot(a, q), dot(b, q), dot(c, q), 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`,
};

/**
 * Whoever stands behind leaves, a wall or a pillar: its outline, in the slanting lines of an engraving. It is drawn before everybody who moves and after everything
 * that stands, and only where something is nearer to the eye. The number in told(2).x says from 256 on how much of it (0 none, 3 all).
 */
export const HIDDEN = {
  vertex: /* glsl */ `
${BONES}
varying vec3 vPos, vNor;
flat varying float vMuch;
uniform vec3 uEye;
/** Metres by which something has to be in front of it. Grass around the feet hides nobody. */
uniform float uAhead;
void main() {
  vMuch = float(int(told(2).x + 0.5) >> 8) / 3.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (vMuch < 0.01) return;
  vec4 a, b, c, q = vec4(position * uSize, 1.0);
  bool worn = boned(a, b, c);
  if (!worn) return;
  vec3 n0 = aN.xyz;
  drape(b, q.xyz, n0);
  vPos = vec3(dot(a, q), dot(b, q), dot(c, q));
  vNor = vec3(dot(a.xyz, n0), dot(b.xyz, n0), dot(c.xyz, n0)) + vec3(0.0, 1e-4, 0.0);
  vec4 v = viewMatrix * vec4(vPos, 1.0);
  gl_Position = projectionMatrix * v;
  // Its place in the picture stays, its depth comes nearer.
  v.z = min(v.z + uAhead, -0.1);
  vec4 n = projectionMatrix * v;
  gl_Position.z = n.z / n.w * gl_Position.w;
}`,
  fragment: (tone: string) => /* glsl */ `
varying vec3 vPos, vNor;
flat varying float vMuch;
uniform vec3 uEye, uRim;
uniform float uHatch, uSeen, uIso;
#ifdef DIRECT
${tone}
#endif
void main() {
  float line = abs(fract((gl_FragCoord.x + gl_FragCoord.y) * uHatch) - 0.5) * 2.0;
  float rim = pow(1.0 - abs(dot(normalize(vNor), normalize(uEye - vPos))), 1.5);
  float k = clamp(rim * 1.3 + 0.28, 0.0, 1.0) * mix(0.35, 1.0, smoothstep(0.35, 0.6, line)) * vMuch * uSeen;
  // From above it lies on the dark, and there little is enough: a line around them.
  k *= mix(1.0, clamp(rim * 1.4 + 0.12, 0.0, 1.0), uIso);
  vec3 c = uRim * mix(1.6, 0.8, uIso);
  #ifdef DIRECT
  c = tone(c);
  #endif
  gl_FragColor = vec4(c, 1.0) * k * 0.85;
}`,
};
