import type { Code } from '../rendering/pbrMaterials';
import { TURF } from './grove/turf';

/**
 * Ground, walls and rock of a place (stage/relief). Every corner says what it is made of: aMix = how open it lies, how much of it is hewn stone,
 * how much bare rock (what is left is earth), how much moss; aHue = how bright its stone is, a number of its own, how worn its edge is, how wet.
 */
export const SOLID_ROCK: Code = {
  vertex: /* glsl */ `
attribute vec4 aMix, aHue;
varying vec3 vPos, vNor;
varying vec4 vMix, vHue;
flat varying float vOwn;
void main() {
  vPos = position;
  vNor = normal;
  vMix = aMix;
  vHue = aHue;
  vOwn = aHue.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vNor;
varying vec4 vMix, vHue;
flat varying float vOwn;
uniform sampler2D uBuiltC, uRockC, uEarthC;
uniform vec3 uBuiltK, uRockK, uEarthK, uMoss;
uniform float uBuiltS, uRockS, uEarthS;
#if DETAIL > 1
uniform sampler2D uBuiltN, uRockN, uEarthN;
#else
uniform sampler2D uPavedC;
uniform vec3 uPavedK;
uniform float uPavedS;
#endif
uniform vec4 uCover;
#ifdef GRASSY
${TURF}
#endif

#if DETAIL > 1
/** One of the three pictures, from the sides it is laid on. */
struct Laid { vec4 c; vec2 n; vec3 push; };
Laid laid(sampler2D C, sampler2D S, Face a, Face b, float k) {
  Laid o;
  vec4 t = textureGrad(S, a.uv * k, a.dx * k, a.dy * k);
  o.c = textureGrad(C, a.uv * k, a.dx * k, a.dy * k) * a.w;
  o.n = t.zw * a.w;
  o.push = bent(a, t.xy * 2.0 - 1.0);
  if (b.w > 0.0) {
    t = textureGrad(S, b.uv * k, b.dx * k, b.dy * k);
    o.c += textureGrad(C, b.uv * k, b.dx * k, b.dy * k) * b.w;
    o.n += t.zw * b.w;
    o.push += bent(b, t.xy * 2.0 - 1.0);
  }
  return o;
}
#endif
/** Every stone has been cut from another place of the rock, and turned as it came. */
Face moved(Face f, float own) {
  if (own < 0.004) return f;
  if (fract(own * 7.31) > 0.5) { f.uv = f.uv.yx; f.dx = f.dx.yx; f.dy = f.dy.yx; vec3 t = f.T; f.T = f.B; f.B = t; }
  f.uv += vec2(fract(own * 53.7), fract(own * 97.3)) * 17.0;
  return f;
}

void main() {
  #ifdef UPPER
  if (hatched(1.0 - uCutawayAlpha)) discard;
  #else
  if (!gl_FrontFacing) {
    if (uIso < 0.5 || bitten(vPos, broken(vPos, relief(vPos.xz).r, ROCK_REACH))) discard;
    gl_FragColor = done(night(vPos));
    return;
  }
  if (uCutawayAlpha < 0.99) {
    float foot = relief(vPos.xz).r;
    if (bitten(vPos, broken(vPos, foot, ROCK_REACH))) discard;
    // A wall leans back a little as it rises. What lies on top of it is no wall.
    LOFT = clamp(vPos.y - foot - 1.0, 0.0, 8.0) * 0.22 * smoothstep(0.75, 0.45, normalize(vNor).y);
  }
  #endif
  vec3 G = normalize(vNor), N = G;
  float broad = noise(vPos * 0.23) * 0.6 + noise(vPos * 0.71) * 0.4;
  vec3 w = clamp(vec3(vMix.y, vMix.z, 1.0 - vMix.y - vMix.z), 0.0, 1.0);
  vec3 alb = vec3(0.0);
  float rough = 0.85, ao = 1.0, high = 0.5;
  Face a, b;
  #if DETAIL > 1
  faces(vPos, G, a, b);
  Laid s[3];
  float own = vOwn;
  if (w.x > 0.02) { s[0] = laid(uBuiltC, uBuiltN, moved(a, own), moved(b, own), uBuiltS); s[0].c.rgb *= uBuiltK; }
  if (w.y > 0.02) { s[1] = laid(uRockC, uRockN, moved(a, own), moved(b, own), uRockS); s[1].c.rgb *= uRockK; }
  if (w.z > 0.02) { s[2] = laid(uEarthC, uEarthN, a, b, uEarthS); s[2].c.rgb *= uEarthK; }
  // What lies higher in its picture stays longer.
  vec3 h = vec3(w.x > 0.02 ? w.x + s[0].c.a * 0.5 : 0.0, w.y > 0.02 ? w.y + s[1].c.a * 0.5 : 0.0, w.z > 0.02 ? w.z + s[2].c.a * 0.5 : 0.0);
  vec3 k = max(h - max(h.x, max(h.y, h.z)) + 0.22, 0.0) * step(0.02, w);
  k /= k.x + k.y + k.z;
  vec3 push = vec3(0.0);
  vec2 n = vec2(0.0);
  high = 0.0;
  for (int i = 0; i < 3; i++) if (k[i] > 0.0) { alb += s[i].c.rgb * k[i]; high += s[i].c.a * k[i]; n += s[i].n * k[i]; push += s[i].push * k[i]; }
  N = normalize(G + push);
  rough = mix(n.x, 1.0, 0.12 * k.z);
  ao = n.y;
  float grit = 1.0 - 0.5 * k.x;
  #else
  // One picture, the one there is most of, laid from the side this very face looks to. They meet in a broken edge.
  vec3 flat_ = cross(dFdx(vPos), dFdy(vPos));
  faces(vPos, normalize(dot(flat_, G) < 0.0 ? -flat_ : flat_), a, b);
  w += (vec3(noise(vPos * 5.3), noise(vPos * 5.3 + 7.0), noise(vPos * 5.3 + 13.0)) - 0.5) * 0.7 * step(0.02, w);
  if (w.x > max(w.y, w.z)) alb = vOwn > 0.99 ? texture(uPavedC, a.uv * uPavedS).rgb * uPavedK : texture(uBuiltC, a.uv * uBuiltS).rgb * uBuiltK;
  else if (w.y > w.z) alb = texture(uRockC, a.uv * uRockS).rgb * uRockK;
  else alb = texture(uEarthC, a.uv * uEarthS).rgb * uEarthK;
  #endif
  alb *= (0.76 + 0.48 * broad) * vHue.x * 2.0;
  // Edges that hands and weather have reached are paler and smoother, what lies deep is dark.
  float worn = smoothstep(0.35, 1.0, vHue.z) * (0.35 + 0.65 * smoothstep(0.3, 0.7, noise(vPos * 5.1)));
  alb *= mix(1.0, 1.55, worn * vMix.x) * mix(0.45, 1.0, vMix.x);
  rough *= 1.0 - 0.15 * worn;
  #if DETAIL > 1
  N = grained(N, vPos, G, grit, rough);
  #endif
  // Moss: in joints and hollows first, on what looks up more than on what stands.
  float fine = noise(vPos * 2.3), tuft = noise(vPos * 13.0), up = smoothstep(-0.3, 0.8, G.y);
  float moss = smoothstep(0.42, 0.72, vMix.w * (0.5 + 0.5 * up) * (0.55 + 0.75 * fine) + (1.0 - vMix.x) * 0.34 * vMix.w + (0.5 - high) * 0.3 * vMix.w + (tuft - 0.5) * 0.14);
  if (moss > 0.0) {
    alb = mix(alb, uMoss * (0.5 + 0.9 * tuft) * (0.7 + 0.6 * fine), moss);
    rough = mix(rough, 0.95, moss);
    N = normalize(mix(N, G + (vec3(noise(vPos * 19.0), 0.5, noise(vPos.zyx * 19.0 + 4.0)) - 0.5) * 0.7, moss * 0.75));
  }
  float soft = moss * 0.25;
  #ifdef COVER
  float lay = uCover.w * smoothstep(0.42, 0.86, G.y + (N.y - 1.0) * 0.4 + (fine - 0.5) * 0.3) * smoothstep(0.25, 0.75, broad * 0.6 + fine * 0.4 + 0.12);
  float deepDown = mix(0.8, 0.22, smoothstep(0.08, 0.24, uCover.g));
  alb = mix(alb, uCover.rgb * (1.0 - 0.5 * deepDown + deepDown * tuft), lay);
  rough = mix(rough, 0.92, lay);
  N = normalize(mix(N, G, lay * 0.55));
  soft = max(soft, lay * 0.12);
  #endif
  #ifdef GRASSY
  if (G.y > 0.6) {
    vec4 t = turf(vPos.xz);
    t.a *= smoothstep(0.6, 0.85, G.y) * (1.0 - 0.75 * w.x);
    alb = mix(alb, t.rgb, t.a);
    rough = mix(rough, 0.9, t.a);
  }
  #endif
  Surface q = surface(alb, clamp(rough, 0.2, 1.0), 0.0, ao * vMix.x);
  q.scatter = soft;
  q.scatterHue = alb;
  q.wet = vHue.w * smoothstep(0.35, 0.75, broad + vHue.w * 0.3);
  gl_FragColor = done(fogged(shade(q, vPos, N, G), vPos));
}`,
};
