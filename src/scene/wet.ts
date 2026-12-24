import { Color, Vector2, Vector3, Vector4, type Texture } from 'three';
import { OUTLINE } from './outline';

/**
 * What everything wet on the terrace shares: where and when each drop lands, where the puddles are, and which lamps are
 * mirrored in them. A drop, its splash, its ring and its wave all ask `landing` the same question, so they always agree.
 */

/** Lamps seen in the wet ground: the ones on the terrace first, then far ones above the edge of the picture. */
export const LAMPS = 6;
/** Of those, the ones close enough to light the rain itself. */
const NEAR = 3;

export const wet = {
  /** The rain's own clock, in seconds. */
  uT: { value: 0 },
  uRain: { value: 0 },
  uWind: { value: new Vector2() },
  /** The wet ground: middle and half its size, in table units. */
  uPool: { value: new Vector4(0, 0, 1, 1) },
  /** Height of the ground, width and height of the rail. */
  uDeck: { value: new Vector3(-1.5, 0.6, 0.16) },
  uLampAt: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
  uLampHue: { value: Array.from({ length: LAMPS }, () => new Color(0)) },
  /** Light of the night sky. */
  uGloom: { value: new Color('#3d5a78') },
  /** Height of the water now and a moment ago, and one step of its grid. */
  tWave: { value: null as Texture | null },
  uGrid: { value: new Vector2(1, 1) },
};

const NOISE = /* glsl */ `
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
}
/* How deep the ground lies: above 0.5 water stays. */
float hollow(vec2 p) { return wNoise(p * 0.42 + 3.1) * 0.62 + wNoise(p * 1.05 + 9.7) * 0.28 + wNoise(p * 2.6) * 0.1; }`;

/** Vertex shader: the life of one drop. `iSeed` holds its four random numbers. */
export const FALL = /* glsl */ `
${OUTLINE}
attribute vec4 iSeed;
uniform float uT, uRain; uniform vec2 uWind, uExtent; uniform vec4 uPool; uniform vec3 uDeck;
${NOISE}
float roll(float n, float salt) { return fract(sin(dot(vec3(iSeed.xy * 61.7, n), vec3(12.9898, 78.233, 37.719)) + salt * 9.17) * 43758.5453); }
/* A few drops run off the edge of the awning, each always at its own place. */
float drip() { return step(0.97, iSeed.w); }
/* Seconds from one landing to the next. */
float gap() { return mix(0.34 + 0.28 * iSeed.w, 0.6 + 1.1 * iSeed.y, drip()); }
float beat() { return uT / gap() + iSeed.z * 7.0; }
/* Landing number n: where, and how big the drop is. 0 means that it stays away. */
vec4 landing(float n) {
  float edge = drip(); n = mod(n, 977.0);
  vec2 p = uPool.xy + (vec2(roll(n, 1.0), roll(n, 2.0)) * 2.0 - 1.0) * uPool.zw;
  float a = -3.3 + 3.46 * iSeed.x;
  p = mix(p, vec2(cos(a), sin(a)) / rimOf(vec2(cos(a), sin(a))) * (uExtent * 1.12 + 1.0) + (roll(n, 6.0) - 0.5) * 0.08, edge);
  float glass = rimOf(p / uExtent), rail = rimOf(p / (uExtent + uDeck.y)), table = step(rail, 1.0);
  // The awning keeps the table and the player dry. Only at the far edge of the table some rain gets in.
  float keep = mix(1.0, step(0.9, glass) * step(p.y, -0.2 * uExtent.y) * step(roll(n, 3.0), 0.7), table);
  keep *= 1.0 - step(uExtent.y * 0.98, p.y);
  float size = mix(0.3 + 0.7 * pow(roll(n, 4.0), 2.6), 1.25, edge);
  keep *= max(edge, step(roll(n, 5.0), uRain));
  return vec4(p.x, mix(uDeck.x, mix(uDeck.z, 0.0, step(glass, 1.0)), table), p.y, size * keep);
}`;

/** Vertex shader: a drop as the eye sees it, a thread from where it is to where it was a moment ago. */
export const ROD = /* glsl */ `
uniform vec2 uRes; uniform vec3 uGloom; uniform vec3 uLampAt[${LAMPS}], uLampHue[${LAMPS}];
/* Never thinner than a pixel; what is lost in width comes back as transparency. */
float rod(vec3 head, vec3 tail, float wide) {
  vec4 a = viewMatrix * vec4(head, 1.0), b = viewMatrix * vec4(tail, 1.0);
  vec2 way = b.xy / -b.z - a.xy / -a.z; float l = length(way); way = l > 0.00001 ? way / l : vec2(0.0, 1.0);
  vec4 m = mix(a, b, position.y);
  float w = max(wide, -m.z * 2.6 / (projectionMatrix[1][1] * uRes.y));
  m.xy += vec2(way.y, -way.x) * position.x * w + way * (position.y - 0.5) * w;
  gl_Position = projectionMatrix * m;
  return min(1.0, wide / w);
}
/* Rain is dark until it falls past a lamp. */
vec3 shine(vec3 p) {
  vec3 c = uGloom;
  for (int i = 0; i < ${NEAR}; i++) { vec3 d = uLampAt[i] - p; c += uLampHue[i] / (0.55 + dot(d, d) * 0.55); }
  return c;
}`;

/** What the ground's material is told on top of its own: stone soaked by rain, puddles in its hollows. */
export function soak(s: { uniforms: Record<string, { value: unknown }>; fragmentShader: string }, plain: boolean, waves: boolean): void {
  Object.assign(s.uniforms, wet);
  const put = (at: string, code: string, before = false): void => {
    s.fragmentShader = s.fragmentShader.replace(at, before ? `${code}\n${at}` : `${at}\n${code}`);
  };
  put(
    '#include <common>',
    /* glsl */ `
    uniform float uT, uRain; uniform vec2 uWind, uGrid; uniform vec4 uPool; uniform vec3 uDeck, uGloom; uniform vec3 uLampAt[${LAMPS}], uLampHue[${LAMPS}]; uniform sampler2D tWave;
    ${NOISE}
    vec2 slopeOf(vec2 p) {
      // Wind wrinkles every puddle a little.
      vec2 q = p * 3.1 - uWind * uT * 0.32, e = vec2(0.12, 0.0); float n = wNoise(q);
      vec2 s = vec2(n - wNoise(q + e.xy), n - wNoise(q + e.yx)) * 0.16;
      ${
        waves
          ? `vec2 uv = (p - uPool.xy) / uPool.zw * 0.5 + 0.5, g = uGrid;
      // Two taps on each side, half a step off: the waves stay round between the points of the grid.
      float a = texture2D(tWave, uv + g * vec2(-1.0, 0.5)).r + texture2D(tWave, uv + g * vec2(-1.0, -0.5)).r, b = texture2D(tWave, uv + g * vec2(1.0, 0.5)).r + texture2D(tWave, uv + g * vec2(1.0, -0.5)).r;
      float c = texture2D(tWave, uv + g * vec2(0.5, -1.0)).r + texture2D(tWave, uv + g * vec2(-0.5, -1.0)).r, d = texture2D(tWave, uv + g * vec2(0.5, 1.0)).r + texture2D(tWave, uv + g * vec2(-0.5, 1.0)).r;
      s += vec2(a - b, c - d) / (8.0 * g.x * uPool.z);`
          : ''
      }
      return s;
    }`,
  );
  put(
    '#include <map_fragment>',
    /* glsl */ `
    // Under the awning the stone is only damp.
    float rim = rimOf(vAt / (uExtent + uDeck.y));
    float damp = smoothstep(1.0, 1.24, rim + (wNoise(vAt * 1.6) - 0.5) * 0.24) * (1.0 - 0.8 * smoothstep(0.7, 1.15, vAt.y / uExtent.y));
    ${plain ? 'float low = 0.0;' : 'float low = 1.0 - smoothstep(0.35, 0.8, texture2D(aoMap, vAoMapUv).r);'}
    float water = smoothstep(0.47, 0.54, hollow(vAt) + low * 0.12) * damp;
    // Rings stay small beside the table, and never throw the lamps about like molten metal.
    vec2 tilt = slopeOf(vAt) * mix(0.3, 1.0, water) * mix(0.12, 0.5, smoothstep(1.05, 2.0, rim));
    // Water in the pores swallows light.
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.4, 0.42, 0.45), damp) * mix(vec3(1.0), vec3(0.42, 0.52, 0.6), water);`,
  );
  if (!plain) {
    put('#include <roughnessmap_fragment>', 'roughnessFactor = mix(roughnessFactor, mix(roughnessFactor * 0.42, 0.05, water), damp);');
    put(
      '#include <normal_fragment_maps>',
      `vec3 flatUp = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)), wavy = normalize(mat3(viewMatrix) * vec3(tilt.x, 1.0, tilt.y));
      normal = normalize(mix(mix(normal, flatUp, 0.35 * damp) + (wavy - flatUp) * damp, wavy, water));`,
    );
    // Joints are dark, but water lies over them and mirrors the sky like the rest of the puddle.
    s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', 'float shut = mix(texture2D(aoMap, vAoMapUv).r, 1.0, water); reflectedLight.indirectDiffuse *= shut; reflectedLight.indirectSpecular *= shut * (1.0 + 2.2 * water);');
  }
  put(
    '#include <opaque_fragment>',
    /* glsl */ `
    {
      vec3 at = vec3(vAt.x, uDeck.x, vAt.y), V = normalize(cameraPosition - at), N = normalize(vec3(tilt.x, 1.0, tilt.y));
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0), a = mix(0.22, 0.075, water), a2 = a * a;
      ${plain ? 'outgoingLight += uGloom * fres * (0.4 + 3.6 * water) * damp * pool;' : ''}
      vec3 lamps = vec3(0.0);
      for (int i = 0; i < ${LAMPS}; i++) {
        vec3 L = uLampAt[i] - at; float far = dot(L, L); L *= inversesqrt(far);
        float nh = max(dot(N, normalize(L + V)), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
        lamps += uLampHue[i] * a2 / (3.1416 * d * d) / (1.0 + far);
      }
      outgoingLight += lamps * fres * mix(0.35, 1.0, water) * damp * (0.4 + 0.6 * uGlowK);
      // Fine spray that the wind drives over the ground.
      outgoingLight += uGloom * wNoise(vAt * 0.4 - uWind * uT * 0.14) * wNoise(vAt * 0.9 - uWind * uT * 0.2 + 7.0) * 0.32 * uRain * damp * pool;
    }`,
    true,
  );
}
