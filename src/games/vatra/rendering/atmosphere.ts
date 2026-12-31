import type { Look } from '../stage/looks';
import type { Grade } from './tiers';

/**
 * The air between the eye and what it looks at. Under the open sky its colour is that of the sky itself, in the very direction one looks and
 * without its clouds: what is far away goes into the sky and leaves no edge. In a hall it is dust, lit by the fires that burn in it.
 * Shaders and tests reckon with the same numbers, and this is where they stand.
 */

type Three = readonly [number, number, number];
const { exp, max, min, pow, hypot, abs } = Math;

/** The sky gets darker upwards like this, and down to that (as a part of the look) it is the colour below the horizon. */
const [UPWARDS, BELOW] = [3.2, 0.22] as const;
/** Light around the sun: a wide one and a narrow one. How sharp, how bright. */
const HALO = [[6, 0.09], [48, 0.2]] as const;
/** So far up the clouds of a sky come out of the haze at its rim. */
export const RIM = 0.3;
/** How the air thickens with the way through it. */
export const THICKENS = 1.6;
/** Metres in which the air gets thinner by two thirds: under the sky, and dust in a hall. */
export const HIGH = { open: 46, hall: 26 } as const;
/** From here to there, as parts of the way to the end of what is drawn, everything goes into the sky. Nothing may be cut off by the end of the picture. */
export const LAST = [0.82, 0.97] as const;
/** At the end the air is as thick as this, and at a quarter of the way it hides about as much. */
const FULL = 2.45;

/** What of the grade the air has to do with: how far everything is drawn. The camera sees a little farther. */
export const reachOf = (g: Pick<Grade, 'far' | 'lods'>): number => max(g.far, g.lods[2]);
/** Where the last thing has gone into the sky. */
export const endOf = (g: Pick<Grade, 'far' | 'lods'>): number => g.lods[2] || g.far + 16;

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
/** Needs nothing. Whoever comes second finds it there already. */
export const SKYLIKE = /* glsl */ `
#ifndef SKYLIKE
#define SKYLIKE
/** The sky in a direction, as if there were no clouds. Far things end in this, so whatever is changed here changes both. */
vec3 skyRim(vec3 d, vec3 horizon, vec3 zenith, vec3 nadir) {
  return d.y > 0.0 ? mix(horizon, zenith, 1.0 - pow(1.0 - min(d.y, 1.0), ${f(UPWARDS)})) : mix(horizon, nadir, smoothstep(0.0, -${f(BELOW)}, d.y));
}
vec3 skyHalo(vec3 d, vec3 sun, vec3 hue) {
  float s = max(dot(d, sun), 0.0);
  return hue * (${HALO.map(([sharp, much]) => `pow(s, ${f(sharp)}) * ${f(much)}`).join(' + ')});
}
/** How thick a layer of air is on the way from one height to the other, when it gets thinner upwards by 'fall' for every metre. 1 on the ground. */
float airLayer(float a, float b, float fall) {
  float x = max(a, 0.0) * fall, y = max(b, 0.0) * fall, e = y - x;
  return abs(e) > 0.01 ? (exp(-x) - exp(-y)) / e : exp(-0.5 * (x + y));
}
#endif
`;

/** What belongs to the shaders that all share: which part of the air of each land is sky, and where everything ends. */
export const AIR_HEAD = /* glsl */ `
${SKYLIKE}
/** Horizon, zenith, below, where the sun stands and its light: what the sky is painted with. */
uniform vec3 uAirs[5];
/** x, y: how much of the air of the two lands is sky. z: where the last thing has gone into it. w: how much of the light of the fires hangs in the dust. */
uniform vec4 uSkied;
`;

/** Needs WORLD up to `lost`. */
export const FOGGED = /* glsl */ `
/** How much of the last point still comes through the air. A thing that only shines and hides nothing is multiplied by it. */
float CLEAR = 1.0;
/** The dark that begins where nobody has been, or the air under the sky. */
vec3 fogged(vec3 c, vec3 p) {
  CLEAR = 1.0;
  vec3 v = p - uEye;
  float l = length(v), d = mix(l, length(p.xz - uHero.xz) * 1.15, uIso);
  // Through a gate one sees the air of the other land.
  float side = ZONE < 0.0 ? uMix : mix(uMix, ZONE, 0.85), skied = mix(uSkied.x, uSkied.y, side), x = max(d - uAir.x, 0.0) * mix(uDark[0].w, uDark[1].w, side);
  #if DETAIL > 0
  // It lies on the ground: what is high stands out of it for longer.
  x *= mix(airLayer(uEye.y - uMistAt.x, p.y - uMistAt.x, mix(${f(1 / HIGH.hall)}, ${f(1 / HIGH.open)}, skied)), 1.0, uIso);
  #endif
  float k = 1.0 - exp(-pow(x, uAir.y));
  vec3 lamps = texture(uWays, vec3(p.xz * uField.xy, 2.0)).rgb, haze;
  if (uAir.z > 0.5) {
    vec3 way = v / l;
    // The farther away it is, the more it is the air where it stands: a gate shows the very sky that is behind it.
    k = max(k, smoothstep(uSkied.z * ${f(LAST[0])}, uSkied.z * ${f(LAST[1])}, l) * skied);
    side = ZONE < 0.0 ? side : mix(side, ZONE, k);
    skied = mix(uSkied.x, uSkied.y, side);
    haze = mix(uDark[0].rgb, uDark[1].rgb, side) + lamps * mix(uSkied.w, 0.012, skied) * (1.0 - k * skied);
    if (skied > 0.001) {
      float g = max(dot(way, uGlareWay), 0.0);
      haze += (skyRim(way, uAirs[0], uAirs[1], uAirs[2]) + skyHalo(way, uAirs[3], uAirs[4])) * skied + uGlare * (g * g * g * g * (1.0 - k));
    }
    if (uMist.w > 0.001) {
      // A second one that is no higher than a knee or a man.
      float t = uMist.w * l * 0.075 * airLayer(uEye.y - uMistAt.x, p.y - uMistAt.x, 1.0 / uMistAt.y);
      t *= 0.5 + noise(vec3(p.xz * 0.12 - uTime * 0.07, uTime * 0.06)) + 0.35 * (noise(vec3(p.xz * 0.41 + uTime * 0.05, p.y * 0.6)) - 0.5);
      t = exp(-t);
      c = mix(uMist.rgb + lamps * 0.06, c, t);
      DIM *= t;
      CLEAR *= t;
    }
  } else haze = mix(uDark[0].rgb, uDark[1].rgb, side) + lamps * uSkied.w;
  #if DETAIL > 1
  // Fires on the way there light up the dust, too.
  if (skied < 0.5 && uSkied.w > 0.013) c += texture(uWays, vec3(mix(uEye.xz, p.xz, 0.55) * uField.xy, 2.0)).rgb * uSkied.w * (1.0 - exp(-l * 0.045)) * (1.0 - k) * (1.0 - uIso) * 0.7;
  #endif
  DIM *= 1.0 - k;
  CLEAR *= 1.0 - k;
  c = mix(c, haze, k);
  if (uSafe.w > 0.01) {
    float lost = smoothstep(uSafe.z - 0.6, uSafe.z + 4.0, distance(p.xz, uSafe.xy)) * uSafe.w;
    c *= 1.0 - lost;
    DIM *= 1.0 - lost;
    CLEAR *= 1.0 - lost;
  }
  // Seen from above everything the hero cannot see is nothing but dark.
  float sunk = max(lost(p.xz, LOFT), beneath(p));
  if (sunk > 0.0) {
    c = mix(c, night(p), sunk);
    DIM *= 1.0 - sunk;
    CLEAR *= 1.0 - sunk;
  }
  return c;
}
`;

/* ------------------------------------------------------------ the same in numbers */

/** What a sky is painted with. */
export interface Paint {
  horizon: Three;
  zenith: Three;
  nadir: Three;
  /** Where the sun stands, and its light. */
  sun: Three;
  hue: Three;
}
const soft = (a: number, b: number, x: number): number => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
type Air = [number, number, number];

/** The sky without its clouds in a direction of length one, with the light around the sun: `skyRim` and `skyHalo` above. */
export function rimOf(s: Paint, d: Three, out: Air = [0, 0, 0]): Air {
  const up = d[1] > 0 ? 1 - pow(1 - min(d[1], 1), UPWARDS) : soft(0, -BELOW, d[1]);
  const near = max(0, d[0] * s.sun[0] + d[1] * s.sun[1] + d[2] * s.sun[2]);
  const glow = HALO.reduce((sum, [sharp, much]) => sum + pow(near, sharp) * much, 0);
  for (const i of [0, 1, 2] as const) out[i] = mix(s.horizon[i], (d[1] > 0 ? s.zenith : s.nadir)[i], up) + s.hue[i] * glow;
  return out;
}
/** `airLayer` above. */
export function layer(a: number, b: number, fall: number): number {
  const [x, y] = [max(a, 0) * fall, max(b, 0) * fall];
  return abs(y - x) > 0.01 ? (exp(-x) - exp(-y)) / (y - x) : exp(-(x + y) / 2);
}

/** How thick the air is by itself, for every metre. A land has a character: `thick` in stage/looks.ts. */
export const thickOf = (l: Pick<Look, 'heaven' | 'thick' | 'clear'>, g: Pick<Grade, 'far' | 'lods' | 'dark'>): number => (l.heaven ? (FULL / (endOf(g) - l.clear)) * pow(l.thick / 0.58, 0.5) : g.dark * l.thick);

/** How much of a thing is hidden by the air: `l` metres away, seen from the height `from`, at the height `to`, both over the ground. */
export function hidden(look: Pick<Look, 'heaven' | 'thick' | 'clear'>, g: Pick<Grade, 'far' | 'lods' | 'dark' | 'detail'>, l: number, from = 1.7, to = 1.7): number {
  const x = max(l - look.clear, 0) * thickOf(look, g) * (g.detail ? layer(from, to, 1 / (look.heaven ? HIGH.open : HIGH.hall)) : 1);
  const k = 1 - exp(-pow(x, THICKENS));
  return look.heaven ? max(k, soft(endOf(g) * LAST[0], endOf(g) * LAST[1], l)) : k;
}

/** The dust of a hall seen along the ground: brighter than the dark one looks into from above, for every hall has a little light of its own. */
export function dustOf(l: Pick<Look, 'dark' | 'sky'>, out: Air = [0, 0, 0]): Air {
  for (const i of [0, 1, 2] as const) out[i] = l.dark[i] * 1.35 + l.sky[i] * 0.03;
  return out;
}

/** What the eye gets of a thing of colour `c` that stands `to` metres over the ground, `l` metres away in the direction `d`. */
export function fogged(c: Three, s: Paint, look: Pick<Look, 'heaven' | 'thick' | 'clear'>, g: Pick<Grade, 'far' | 'lods' | 'dark' | 'detail'>, d: Three, l: number, from = 1.7): Air {
  const n = hypot(...d);
  const way: Three = [d[0] / n, d[1] / n, d[2] / n];
  const k = hidden(look, g, l, from, from + way[1] * l);
  const air = rimOf(s, way);
  return [mix(c[0], air[0], k), mix(c[1], air[1], k), mix(c[2], air[2], k)];
}

/** Seconds from the air of one land into that of the next. */
export const CROSSES = 2.2;
/** One step on the way from 0 to 1 or back. It arrives, and never goes past. */
export const crossed = (at: number, to: number, dt: number, seconds = CROSSES): number => at + max(-dt / seconds, min(dt / seconds, to - at));
export const eased = (t: number): number => t * t * (3 - 2 * t);
