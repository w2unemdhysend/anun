import { REACH } from '../camera/cutaway';
import { EDGE, RAYS } from '../world/sight';

/** What the hero sees from above, and what gives way there. The same numbers as in world/sight.ts and camera/cutaway.ts, where tests can ask them. */

const f = (n: number): string => n.toFixed(3);

/** Ground of the place every half metre: its height, metres to stone, metres to the rim of a pit, how whole the paving is. */
export const RELIEF = /* glsl */ `
uniform sampler2D uRelief;
uniform vec4 uReliefK;
vec4 relief(vec2 xz) { return texture(uRelief, (xz / uReliefK.z + 0.5) * vec2(1.0 / (1.0 / (uReliefK.x * uReliefK.z) + 1.0), 1.0 / (1.0 / (uReliefK.y * uReliefK.z) + 1.0))); }
`;

/** Needs uIsoMaskWeight. */
export const SIGHT = /* glsl */ `
/** One over the metres to the first wall, to all sides of the one who looks. Then where they are. */
uniform highp sampler2D uLook;
uniform vec2 uLookAt;
/** How much of a point is seen: 0 nothing, 1 all of it. more: so many metres behind the first wall still count. */
float insight(vec2 xz, float more) {
  vec2 d = xz - uLookAt;
  float l = length(d), a = (l > 1e-3 ? atan(d.y, d.x) : 0.0) * ${f(RAYS / (2 * Math.PI))} + ${f(RAYS)}, wide = ${f((EDGE.wide * RAYS) / (2 * Math.PI))} / max(l, 1.0), sum = 0.0;
  for (int n = -1; n < 2; n++) {
    float b = a + float(n) * wide, i = floor(b);
    float far = 1.0 / mix(texelFetch(uLook, ivec2(int(i) & ${RAYS - 1}, 0), 0).r, texelFetch(uLook, ivec2(int(i + 1.0) & ${RAYS - 1}, 0), 0).r, b - i);
    sum += 1.0 - smoothstep(0.0, 1.0, (l - far - more + ${f(EDGE.before)}) * ${f(1 / (EDGE.before + EDGE.behind))});
  }
  return sum / 3.0;
}
/** How much of it lies in the dark. */
float lost(vec2 xz, float more) { return uIsoMaskWeight < 0.004 ? 0.0 : (1.0 - insight(xz, ${f(EDGE.ground)} + more)) * uIsoMaskWeight; }
`;

/** For the vertices of whatever shines or hangs in the air: vDim says how much of it is left where the hero sees nothing. Needs uEye and uHero. */
export const DIM = /* glsl */ `
uniform float uIsoMaskWeight;
${SIGHT}
varying float vDim;
void dim(vec3 p) { vDim = 1.0 - lost(p.xz, clamp(p.y - uHero.y - 1.0, 0.0, 8.0)); }
/** The same for what drifts before the ground: it goes by the ground that lies behind it. */
void dimBehind(vec3 p) {
  vec3 v = p - uEye;
  vDim = 1.0 - lost(p.xz + v.xz * clamp((p.y - uHero.y) / max(-v.y, 0.5), 0.0, 3.0), 0.0);
}
`;

/** Needs RELIEF, SIGHT, uCutawayAlpha, uEye and uHero. */
export const BREAK = /* glsl */ `
#define HOUSE_REACH ${f(REACH.house)}
#define ROCK_REACH ${f(REACH.rock)}
#define TREE_REACH ${f(REACH.tree)}
/** What stands in the open by itself is no wall: it only goes when it hides the hero. */
#define FREE_REACH ${f(REACH.free)}
/** How much of a point gives way, because it stands between the eye above and ground that is seen: 0 it is whole, 1 it is gone. own: how high it stands. */
float broken(vec3 p, float own, float reach) {
  if (uCutawayAlpha > 0.99) return 0.0;
  // Where nobody can walk it is the height of the hero that counts, or a hill would stand on its own top.
  float up = p.y - (relief(p.xz).g > 0.0 ? own : min(own, uHero.y));
  if (up < ${f(REACH.foot - 0.2)}) return 0.0;
  vec3 v = p - uEye;
  float down = max(-v.y, 0.2 * length(v.xz)), over = max(p.y - uHero.y, 0.0);
  vec2 w = v.xz / down, h = p.xz - uHero.xz;
  float l = max(length(w), 1e-3), far = reach + 2.0 + ${f(REACH.band)} + (over + 4.0) * l;
  if (dot(h, h) > far * far) return 0.0;
  vec4 r = relief(p.xz + w * over);
  vec2 g = p.xz + w * (max(p.y - (r.g > 0.0 ? r.r : uHero.y), 0.0) + ${f(REACH.band)} / l);
  float near = clamp((reach + 1.0 - length(g - uHero.xz)) * 0.5, 0.0, 1.0);
  if (near <= 0.0) return 0.0;
  return clamp((relief(g).g + 0.1) * 2.5, 0.0, 1.0) * near * insight(g, ${f(EDGE.ground)}) * smoothstep(${f(REACH.foot - 0.2)}, ${f(REACH.foot + 0.2)}, up) * (1.0 - uCutawayAlpha);
}
`;
/** Needs RELIEF, SIGHT, uEye and uHero. The bottom of a pit, and whatever reaches under a floor, is not seen through the earth outside of the walls, nor through a floor the hero does not see: how dark it is there. */
export const BENEATH = /* glsl */ `
float beneath(vec3 p) {
  if (uIsoMaskWeight < 0.004) return 0.0;
  vec4 r = relief(p.xz);
  // Beside its rim the relief is on its way up already, so the ground of the hero is the most it can be.
  float up = min(r.r + (r.b < 0.0 ? uReliefK.w : 0.0), uHero.y + 0.3) - p.y;
  if (up < 1.0) return 0.0;
  vec3 v = uEye - p;
  vec2 g = p.xz + v.xz * (up / max(v.y, 0.5));
  return max(1.0 - clamp((relief(g).g + 0.7) / 0.6, 0.0, 1.0), 1.0 - insight(g, 0.0)) * uIsoMaskWeight;
}
`;
/** Needs noise. Its edge is that of something broken: sharp, and never straight. */
export const BITTEN = /* glsl */ `
bool bitten(vec3 p, float k) { return k > 0.0 && k > 0.5 + (noise(p * 1.1 + 5.0) * 0.65 + noise(p * 3.7) * 0.35 - 0.5) * 0.9; }
`;
