import type { Code } from '../rendering/pbrMaterials';
import { WELLS } from '../rendering/shared';
import { TURF } from './grove/turf';

/**
 * Ground, walls and rock of a place (stage/relief). Every corner says what it is made of: aMix = how open it lies, how much of it is hewn stone,
 * how much bare rock (what is left is earth), how much moss; aHue = how bright its stone is, a number of its own, how worn its edge is, how wet.
 */
export const SOLID_ROCK: Code = {
  asks: ['UPPER', 'HOLLOW', 'FADES', 'OUTER', 'GRASSY', 'COVER', 'DRIFTS'],
  vertex: /* glsl */ `
attribute vec4 aMix, aHue;
varying vec3 vPos, vNor;
varying vec4 vMix, vHue;
flat varying float vOwn;
/** For IS_DRIFTS. A loose stone: half axes of its way around the arch, where on it, how fast. How far before the arch, and how much it goes up and down. */
attribute vec4 aOrbit;
attribute vec2 aSway;
uniform vec3 uRing, uAlong, uOut;
uniform float uTide;
/** Where its picture lies on it: with loose stones it goes along. */
varying vec3 vLie;
void main() {
  vPos = vLie = position;
  if (IS_DRIFTS) {
  float th = aOrbit.z + uTide * aOrbit.w;
  vPos += uRing + uAlong * cos(th) * aOrbit.x + uOut * aSway.x + vec3(0.0, sin(th) * aOrbit.y + sin(uTide * 0.6 + aOrbit.z * 5.0) * aSway.y, 0.0);
  vLie = position + aOrbit.xyz * 7.0;
  }
  vNor = normal;
  vMix = aMix;
  vHue = aHue;
  vOwn = aHue.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vNor, vLie;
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
#ifndef MAGMA
${TURF}
#endif
#if DETAIL > 0
/** The nearest holes in vaults: x, z, how wide, how high the vault is there. How high the shafts over them end. The light of the sky and of the sun up there, and where that stands. */
uniform vec4 uWells[${WELLS}], uWellTops;
uniform vec3 uWellDay, uWellSun, uWellWay, uBeams;
uniform vec4 uFalls;
/** What comes down through them, before the stone takes its share. In a shaft it gets less with every metre, on the ground it is a wide soft light around the spot. */
vec3 welled(vec3 p, vec3 N) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${WELLS}; i++) {
    vec4 w = uWells[i];
    if (w.z <= 0.0) break;
    vec2 d = p.xz - w.xy;
    float l = length(d);
    if (!IS_UPPER) {
      vec3 L = vec3(-d.x, max(w.w - p.y, 0.5), -d.y);
      float e = dot(L, L), n = inversesqrt(e);
      c += (uWellDay * 1.6 + uWellSun * 0.25) * w.z * w.z / e * L.y * n * (0.25 + 0.75 * max(dot(N, L) * n, 0.0)) * 3.0;
      continue;
    }
    if (p.y > w.w - 0.5 && l < w.z * 1.7 + 1.2) {
      float deep = max(uWellTops[i] - p.y, 0.0);
      c += uWellDay * exp(-deep * 0.10) * (0.35 + 0.65 * max(dot(N, normalize(vec3(-d.x, 3.0, -d.y))), 0.0)) * 1.9;
      // The sun reaches as far down one side as its slant lets it.
      vec2 q = d + uWellWay.xz / uWellWay.y * deep;
      float wide = w.z * 1.34 + 0.35;
      c += uWellSun * (max(dot(N, uWellWay), 0.0) * 1.2 + 0.25) * smoothstep(wide + 0.3, wide - 0.5, length(q));
      continue;
    }
    // What the spot on the ground sends back up, and the edge that catches the sky.
    c += (uWellDay * 0.5 + uWellSun * 0.16) * w.z * w.z / (w.z * w.z * 2.0 + l * l) * (0.5 + 0.5 * max(-N.y, 0.0)) + uWellDay * 0.6 * smoothstep(w.z * 1.1 + 1.1, w.z, l);
  }
  return c;
}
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

/** From where on the full shape goes over into the plain one, and whether that one is there already. */
uniform float uNear, uCome;

void main() {
  #ifdef PLAIN
  const bool plain_ = true;
  #else
  const bool plain_ = false;
  #endif
  // Dot by dot, and what one of them leaves out the other one draws. From above everything is near.
  if (IS_FADES && hatched(clamp((length(vPos - uEye) - uNear) / 3.0, 0.0, 1.0) * uCome * step(uIso, 0.5)) != plain_) discard;
  #ifndef PLAIN
  if (IS_UPPER) {
    if (hatched(1.0 - uCutawayAlpha)) discard;
  } else if ((!gl_FrontFacing && uIso > 0.5) || uCutawayAlpha < 0.99) {
    float foot = relief(vPos.xz).r;
    if (bitten(vPos, broken(vPos, foot, ROCK_REACH))) discard;
    if (!gl_FrontFacing && uIso > 0.5) {
      gl_FragColor = done(night(vPos));
      return;
    }
    // A wall leans back a little as it rises. What lies on top of it is no wall.
    LOFT = clamp(vPos.y - foot - 1.0, 0.0, 8.0) * 0.22 * smoothstep(0.75, 0.45, normalize(vNor).y);
  }
  if (!gl_FrontFacing && within(vPos)) discard;
  #endif
  // The back of a stone is stone: the underside of a slab, the inner side of a wall that has broken open.
  vec3 G = normalize(vNor) * (gl_FrontFacing ? 1.0 : -1.0), N = G;
  float broad = noise(vPos * 0.23) * 0.6 + noise(vPos * 0.71) * 0.4;
  vec3 w = clamp(vec3(vMix.y, vMix.z, 1.0 - vMix.y - vMix.z), 0.0, 1.0);
  vec3 alb = vec3(0.0);
  float rough = 0.85, ao = 1.0, high = 0.5;
  Face a, b;
  #if DETAIL > 1
  faces(vLie, facing(vLie, G), a, b);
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
  faces(vLie, normalize(dot(flat_, G) < 0.0 ? -flat_ : flat_), a, b);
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
  if (IS_COVER) {
  float lay = uCover.w * smoothstep(0.42, 0.86, G.y + (N.y - 1.0) * 0.4 + (fine - 0.5) * 0.3) * smoothstep(0.25, 0.75, broad * 0.6 + fine * 0.4 + 0.12);
  float deepDown = mix(0.8, 0.22, smoothstep(0.08, 0.24, uCover.g));
  alb = mix(alb, uCover.rgb * (1.0 - 0.5 * deepDown + deepDown * tuft), lay);
  rough = mix(rough, 0.92, lay);
  N = normalize(mix(N, G, lay * 0.55));
  soft = max(soft, lay * 0.12);
  }
  #ifndef MAGMA
  if (IS_GRASSY && G.y > 0.6) {
    vec4 t = turf(vPos.xz);
    t.a *= smoothstep(0.6, 0.85, G.y) * (1.0 - 0.75 * w.x);
    alb = mix(alb, t.rgb, t.a);
    rough = mix(rough, 0.9, t.a);
  }
  #endif
  if (!gl_FrontFacing) ao *= BEHIND;
  Surface q = surface(alb, clamp(rough, 0.2, 1.0), 0.0, ao * vMix.x);
  q.scatter = soft;
  q.scatterHue = alb;
  q.wet = vHue.w * smoothstep(0.35, 0.75, broad + vHue.w * 0.3);
  // Once for all: whoever translates this writes light and air out wherever they are asked for.
  vec3 fallen = vec3(0.0);
  #if DETAIL > 0
  if (uWells[0].z > 0.0) {
    // It rains in through them.
    if (!IS_UPPER && (uAir.w > 0.0 || uFalls.x > 0.0)) for (int i = 0; i < ${WELLS}; i++) q.wet = max(q.wet, step(0.01, uWells[i].z) * uFalls.x * smoothstep(uWells[i].z * 1.5, uWells[i].z * 0.7, length(vPos.xz - uWells[i].xy)) * smoothstep(0.3, 0.8, G.y));
    fallen = alb * welled(vPos, N) * ao * mix(0.4, 1.0, vMix.x);
  }
  #endif
  gl_FragColor = done(fogged(shade(q, vPos, N, G) + fallen, vPos));
}`,
};
