import { ROLLING } from './glsl-water';

/**
 * The far land. It has the light and the air of the place, and the pictures of its ground and its rock, but no lamps, no shadows and nothing one would have to be near for.
 * Corners as in stage/relief/mass.ts, with another meaning: aMix = how open it lies, how much of it is built, rock, and of a colour of its own.
 * aHue = that colour (its root), and how much light comes out of its windows.
 */
export const AFAR = {
  asks: ['COVER'],
  vertex: /* glsl */ `
attribute vec4 aMix, aHue;
varying vec3 vPos, vNor;
varying vec4 vMix, vHue;
void main() {
  vPos = position;
  vNor = normal;
  vMix = aMix;
  vHue = aHue;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
  fragment: /* glsl */ `
varying vec3 vPos, vNor;
varying vec4 vMix, vHue;
${ROLLING}
uniform sampler2D uBuiltC, uRockC, uEarthC;
uniform vec3 uBuiltK, uRockK, uEarthK;
uniform float uBuiltS, uRockS, uEarthS;
uniform vec4 uCover;
/** How much of it is there: it comes out of nothing. */
uniform float uCome;
/** Which of the two lands of the place this one goes on from. The map of the place says nothing out here: it only repeats what lies at its edge. */
uniform float uOuter;
/** The picture of a surface, large: what one sees from far away is its spots and not its grain. */
vec3 wide(sampler2D m, float s, vec3 p, vec3 G) {
  vec3 a = abs(G);
  vec2 uv = a.y > max(a.x, a.z) ? p.xz : a.x > a.z ? p.zy : p.xy;
  return texture(m, uv * s * 0.31).rgb * 0.55 + texture(m, uv * s * 0.057 + 0.37).rgb * 0.45;
}
void main() {
  if (uCome < 1.0 && hatched(1.0 - uCome)) discard;
  vec3 G = normalize(vNor);
  float own = vMix.w, built = vMix.y, rock = vMix.z, earth = max(0.0, 1.0 - own - built - rock);
  float broad = noise(vPos * 0.043) * 0.55 + noise(vPos * 0.19) * 0.45, fine = noise(vPos * 0.9);
  // Slopes break where they are uneven, and not along the lines of the mesh.
  float shift = (fine - 0.5) * 0.5 + (broad - 0.5) * 0.5;
  if (rock > 0.01 && earth > 0.01) { float all = rock + earth; rock = all * smoothstep(0.32, 0.68, rock / all + shift); earth = all - rock; }
  vec3 alb = vec3(0.0), hue = vHue.rgb * vHue.rgb;
  if (built > 0.01) alb += built * wide(uBuiltC, uBuiltS, vPos, G) * uBuiltK;
  if (rock > 0.01) alb += rock * wide(uRockC, uRockS, vPos, G) * uRockK;
  if (earth > 0.01) alb += earth * wide(uEarthC, uEarthS, vPos, G) * uEarthK;
  alb = alb * hue * 4.0 + own * hue * (0.62 + 0.76 * fine);
  alb *= 0.72 + 0.56 * broad;
  if (IS_COVER) {
  float lay = uCover.w * (1.0 - own * 0.75) * smoothstep(0.38, 0.82, G.y + shift * 0.6) * smoothstep(0.2, 0.7, broad * 0.6 + fine * 0.4 + 0.16);
  alb = mix(alb, uCover.rgb * (0.7 + 0.6 * fine), lay);
  }
  float up = G.y * 0.5 + 0.5, down = 1.0 - up;
  up *= up;
  down *= down;
  ZONE = uOuter;
  vec3 all = mix(uSky[0], uSky[1], ZONE) * up + mix(uEarth[0], uEarth[1], ZONE) * down + mix(uSide[0], uSide[1], ZONE) * (1.0 - up - down);
  #ifdef SHADOWS
  all *= 1.42;
  #endif
  vec3 way = ZONE > 0.5 ? uSunWay[1] : uSunWay[0], sun = mix(uSunHue[0], uSunHue[1], ZONE);
  // Nothing out there throws a shadow, so whatever turns away from the light is a little darker than it would be.
  float lit = max(dot(G, way), 0.0);
  bool sea = vHue.w > 0.95 && G.y > 0.9;
  vec3 c = alb * (all * vMix.x * (0.72 + 0.28 * lit) + sun * lit * mix(0.35, 1.0, vMix.x));
  if (sea) {
    // Water: long waves far away are nothing but a surface that is a little rough, and it mirrors the sky.
    vec2 q = rolling(vPos.xz);
    vec3 V = normalize(vPos - uEye), N = normalize(vec3(q.x, 1.0, q.y)), R = reflect(V, N);
    R.y = abs(R.y);
    float f = 0.035 + 0.965 * pow(1.0 - clamp(dot(N, -V), 0.0, 1.0), 5.0);
    #if DETAIL > 1
    vec3 over = mirrored(vPos, R, 0.16, ZONE, 1.0);
    #else
    vec3 over = skyRim(R, uAirs[0], uAirs[1], uAirs[2]);
    #endif
    c = hue * all * 2.0 + over * f;
  }
  DIM = lumen(c) * 0.5;
  // Windows: dark ones in rows, and somebody is at home behind a few.
  if (!sea && vHue.w > 0.01 && abs(G.y) < 0.3) {
    vec2 q = vec2(abs(G.x) > abs(G.z) ? vPos.z : vPos.x, vPos.y) / vec2(2.5, 3.1);
    vec2 n = floor(q), f = abs(fract(q) - 0.5);
    float near = 1.0 - smoothstep(0.12, 0.5, length(fwidth(q)));
    float in_ = smoothstep(0.17, 0.13, f.x) * smoothstep(0.27, 0.22, f.y) * near * step(0.3, hash(vec3(n, 3.0)));
    float home = step(1.0 - vHue.w * 0.45, hash(vec3(n, 11.0)));
    c = mix(c, c * 0.25 + home * vec3(1.0, 0.52, 0.18) * 0.55, in_);
  }
  gl_FragColor = done(fogged(c, vPos));
}`,
};
