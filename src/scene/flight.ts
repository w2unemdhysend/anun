import { BufferGeometry, Color, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping, ShaderMaterial, Vector2, Vector3, Vector4, type PerspectiveCamera } from 'three';
import type { Plan } from '../perf/tiers';
import { GRID } from './brush';
import type { Oval } from './furniture';
import { light } from './light';
import { dice, type Shared } from './meadow';
import { CLOUD, EMBER, NIGHT, SHORE } from './night';
import { wallOf } from './scenery';
import { FOOT, ROW, skyline } from './skyline';

/**
 * The night a flying carpet travels through: sky, moon, a city and a sea of clouds, in one picture behind everything.
 *
 * Players look down at the table so steeply that no horizon would ever be seen. So this world is looked at through a lens of
 * its own, tilted until its horizon lies between the far edge of the carpet and the upper edge of the screen. The carpet and
 * all cards stay where they are; it is the world that glides past, sways and banks.
 */

/** Table units a second at which the clouds go by, to the left. Everything else follows from how far away it is. */
export const SPEED = 0.72;
/** After so many units all patterns are back where they began, so the way can start over and nobody sees it. */
export const LOOP = 4096;
/** The clouds are two copies of one tile, one of them turned: how often each fits into a unit. */
export const TILES = [1 / 32, 3 / 128, 1 / 8] as const;
/** How far the eye is above the highest clouds, how deep the valleys are, and how much wider the lens is than the table's. */
const [EYE, DEEP, LENS] = [5.2, 4.2, 1.3];

/* ------------------------------------------------------------ the way it flies */

/** Turn and nod of the world in radians, `t` seconds into the flight. Now and then the carpet leans into a curve. */
export function leanAt(t: number, calm: number): [roll: number, nod: number] {
  const every = 27;
  const n = Math.floor(t / every);
  const k = (t / every - n) * 2.6;
  const way = Math.sin(n * 12.9898) > 0 ? 1 : -1;
  const curve = k < 1 ? Math.sin(k * Math.PI) ** 2 * way * 0.05 : 0;
  return [(curve + Math.sin(t * 0.23) * 0.008) * (1 - 0.85 * calm), Math.sin(t * 0.17) * 0.009 * (1 - 0.6 * calm)];
}

/** Where the horizon lies on the screen, from -1 to 1, if the far edge of the carpet is at `edge`: over it, with sky left above. */
export const horizonAt = (edge: number): number => Math.min(0.84, Math.max(0.3, edge + (1 - edge) * 0.36));

/* ------------------------------------------------------------ the clouds */

/**
 * One tile of a sea of clouds, `n` pixels wide, without a seam. In red how high they stand: round heads that push up out of
 * each other. In green the wide waves under them, in blue the same as red but soft, for shadows, and in alpha fine fluff.
 */
export function puffs(n: number, seed = 5): Uint8Array<ArrayBuffer> {
  const rnd = dice(seed);
  const heads = (cells: number): Float32Array => {
    const at = Float32Array.from({ length: cells * cells * 3 }, rnd);
    const out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const [u, v] = [(x / n) * cells, (y / n) * cells];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        let best = 0;
        for (let b = -1; b <= 1; b++) {
          for (let a = -1; a <= 1; a++) {
            const k = (((j + b + cells) % cells) * cells + ((i + a + cells) % cells)) * 3;
            const [dx, dy, r] = [i + a + 0.15 + 0.7 * at[k]! - u, j + b + 0.15 + 0.7 * at[k + 1]! - v, 0.62 + 0.42 * at[k + 2]!];
            const d = 1 - (dx * dx + dy * dy) / (r * r);
            if (d > best) best = d;
          }
        }
        out[y * n + x] = Math.sqrt(best);
      }
    }
    return out;
  };
  const wave = Array.from({ length: 9 }, () => [Math.round(rnd() * 4 - 2), Math.round(rnd() * 4 - 2), rnd() * 6.2832] as const).filter(([a, b]) => a || b);
  const [big, some, small, fine, dust] = [heads(5), heads(11), heads(23), heads(47), heads(64)];
  const high = new Float32Array(n * n);
  const wide = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const [u, v] = [((i % n) / n) * 6.2832, (Math.floor(i / n) / n) * 6.2832];
    const w = 0.5 + (0.5 * wave.reduce((s, [a, b, p]) => s + Math.sin(a * u + b * v + p), 0)) / Math.sqrt(wave.length * 1.6);
    wide[i] = Math.min(1, Math.max(0, w));
    const body = big[i]! * 0.5 + some[i]! * 0.27 + small[i]! * 0.15 + fine[i]! * 0.08;
    high[i] = body * (0.25 + 0.75 * wide[i]!);
  }
  // Soft in both directions, around the edges, too.
  const soft = (from: Float32Array, step: number): Float32Array => {
    const out = new Float32Array(n * n);
    const r = Math.round(n / 40);
    for (let i = 0; i < n * n; i++) {
      const [x, y] = [i % n, Math.floor(i / n)];
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += step === 1 ? from[y * n + ((x + k + n) % n)]! : from[((y + k + n) % n) * n + x]!;
      out[i] = sum / (2 * r + 1);
    }
    return out;
  };
  const low = soft(soft(high, 1), n);
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) px.set([high[i]! * 255, wide[i]! * 255, low[i]! * 255, (fine[i]! * 0.5 + dust[i]! * 0.5) * 255], i * 4);
  return px;
}

let sheet: Uint8Array<ArrayBuffer> | null = null;
const SIDE = 256;
/** The tile as a texture. It is worked out once; the texture belongs to whoever asked for it. */
export function puffMap(): DataTexture {
  const map = new DataTexture((sheet ??= puffs(SIDE)), SIDE, SIDE);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/* ------------------------------------------------------------ the picture */

/** A palette for the shader. */
const list = (name: string, tones: readonly string[]): string => `const vec3 ${name}[${tones.length}] = vec3[${tones.length}](${tones.map((t) => `vec3(${new Color(t).toArray().map((v) => v.toFixed(5)).join()})`).join()});`;
/** Steps through the clouds for every grade of computer. At 0 they are only painted on a plain. */
const STEPS: Record<Plan['tier'], number> = { lite: 0, low: 9, balanced: 14, high: 24, ultra: 36 };

/** Adds what everything in this place shares: how far it has flown. */
export function flying(open: Shared): Shared {
  open.uWay ??= { value: 0 };
  return open;
}

export function heaven(open: Shared, oval: Oval, plan: Plan): Mesh {
  const { uWay } = flying(open);
  const pixels = plan.scenery > 0;
  const steps = pixels ? 16 : STEPS[plan.tier];
  const [clouds, city] = [puffMap(), skyline(plan.detail < 2)];
  const [ray, tilt, moon, cell, eye] = [new Vector4(), new Vector4(1, 0, 1, 0), new Vector3(0, 0.1, -1), new Vector2(1, 1), new Vector2()];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const { near, far } = ROW;
  const row = ({ wide, far: at }: { wide: number; far: number }): string => `vec3(${at.toFixed(1)}, ${(1 / wide).toFixed(8)}, ${(ROW.w / ROW.h / wide).toFixed(8)})`;
  const paint = new ShaderMaterial({
    uniforms: {
      uT: open.uT!,
      uWay: uWay!,
      uFarHue: open.uFarHue!,
      uPuff: { value: clouds },
      uCity: { value: city },
      uRay: { value: ray },
      uTilt: { value: tilt },
      uMoon: { value: moon },
      uCell: { value: cell },
      uEye: { value: eye },
      ...light,
    },
    defines: { STEPS: steps, ...(pixels ? { PIXELS: 1 } : {}), ...(plan.detail > 1 ? { RICH: 1 } : {}) },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.999999, 1.0); }',
    fragmentShader: `${pixels ? `${list('NIGHT', NIGHT)} ${list('CLOUD', CLOUD)} ${list('EMBER', EMBER)}` : ''} varying vec2 vAt; uniform float uT, uWay, uGlowK, uCalm, uHdr; uniform vec3 uFarHue, uMoon; uniform vec4 uRay, uTilt; uniform vec2 uCell, uEye; uniform sampler2D uPuff, uCity;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec3 rayAt(vec2 at) {
        vec2 v = at * uRay.xy + uRay.zw; v = vec2(v.x * uTilt.z - v.y * uTilt.w, v.x * uTilt.w + v.y * uTilt.z);
        return normalize(vec3(v.x, v.y * uTilt.x - uTilt.y, -uTilt.x - v.y * uTilt.y));
      }
      /* Between two colours of a palette the seam is dithered, and only the seam. */
      float bayer(vec2 p) { p = mod(p, 4.0); vec2 h = floor(p / 2.0), l = mod(p, 2.0); return (mod(l.x + l.y, 2.0) * 8.0 + l.y * 4.0 + mod(h.x + h.y, 2.0) * 2.0 + h.y + 0.5) / 16.0; }
      int stepAt(float v, float n, vec2 grid) { return int(clamp(floor(v * n + 0.36 + 0.28 * bayer(grid)), 0.0, n - 1.0)); }
      /* How high the clouds stand, from 0 to 1, their soft shape, the wide waves and the fluff. */
      vec4 puffAt(vec2 p, float lod) {
        vec4 a = textureLod(uPuff, p * ${TILES[0]}, lod), b = textureLod(uPuff, p.yx * ${TILES[1]} + 0.37, lod);
        return vec4(clamp((max(a.r, b.r) * 0.55 + (a.r + b.r) * 0.3 - 0.2) * 1.3, 0.0, 1.0), a.b * 0.55 + b.b * 0.55, b.g, a.a);
      }
      /* Two rows of houses, each on its own plane, so they go by at their own pace. */
      vec4 cityAt(vec3 d, vec3 row, float up) {
        float t = row.x / max(-d.z, 0.05), x = (uEye.x + d.x * t + uWay) * row.y, y = (${EYE.toFixed(1)} + uEye.y + d.y * t + up) * row.z + ${FOOT};
        if (y < 0.01 || y > 0.99) return vec4(0.0);
        // Sizes are told by hand: where the row ends the picture would otherwise jump to its smallest copy.
        float s = uCell.y * uRay.y * t * row.z;
        return textureGrad(uCity, vec2(x, (up > 1.8 ? 0.5 : 0.0) + y * 0.5), vec2(s * 0.25, 0.0), vec2(0.0, s * 0.5));
      }
      /* The houses rise out of the clouds around them, not out of a line. */
      float foggy(vec3 d, float far) {
        float t = far / max(-d.z, 0.05); vec3 p = vec3(uEye.x + uWay, ${EYE.toFixed(1)} + uEye.y, 0.0) + d * t; vec4 q = puffAt(p.xz, 1.0);
        return smoothstep(-0.4, 2.2, p.y - (q.x - 1.0) * ${DEEP.toFixed(1)} + q.w * 0.8 - 0.4);
      }
      vec3 zenith(float up) {
        // Violet blue overhead, and towards the horizon the last of the day and the lamps of the city.
        vec3 c = mix(vec3(0.052, 0.036, 0.15), vec3(0.016, 0.015, 0.088), smoothstep(0.0, 0.13, up)); c = mix(c, vec3(0.005, 0.006, 0.036), smoothstep(0.1, 0.4, up));
        return c + vec3(0.115, 0.045, 0.05) * exp(-max(up, 0.0) * 24.0);
      }
      vec3 sky(vec3 d) {
        float up = d.y; vec3 c = zenith(up); float toMoon = dot(d, uMoon);
        vec2 q = d.xy / max(-d.z, 0.2);
        // Thin high clouds catch the light of the moon.
        #ifdef RICH
        vec2 w = vec2(d.x, d.z) / max(up + 0.13, 0.05); float veil = texture2D(uPuff, (w * vec2(2.4, 5.5) + vec2(uWay * 0.25, 0.0)) * ${TILES[0]}).b * 0.6 + texture2D(uPuff, (w * vec2(5.0, 15.0) + vec2(uWay * 0.25, 3.0)) * ${TILES[0]}).b * 0.4;
        veil = smoothstep(0.42, 0.8, veil) * smoothstep(-0.02, 0.05, up);
        #else
        float veil = 0.0;
        #endif
        // Stars: few bright ones, many small ones.
        vec2 s = q * 46.0, i = floor(s); float own = hash(i), size = 0.045 + 0.07 * pow(fract(own * 91.7), 6.0);
        vec2 o = (vec2(hash(i + 3.1), hash(i + 8.7)) - 0.5) * 0.76;
        float star = smoothstep(size, 0.0, length(fract(s) - 0.5 - o)) * step(0.52, own) * smoothstep(0.0, 0.07, up) * (0.5 + size * 11.0) * (1.0 - 0.35 * (0.5 + 0.5 * sin(uT * (1.0 + own * 2.0) + own * 90.0)) * (1.0 - uCalm));
        c += mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.84, 0.62), fract(own * 37.0)) * star * (1.0 - 0.8 * veil);
        // A crescent; the rest of the disc is only guessed.
        vec2 m = (q - uMoon.xy / -uMoon.z) / ${(0.036).toFixed(3)}; float r = length(m), px = max(fwidth(r), 0.02);
        float disc = 1.0 - smoothstep(1.0 - px, 1.0 + px, r), bite = smoothstep(0.86 - px, 0.86 + px, length(m - vec2(0.42, 0.2)));
        float seas = 0.86 + 0.24 * texture2D(uPuff, m * 0.11).b;
        c = mix(c, vec3(0.045, 0.04, 0.12), disc * 0.8); c += vec3(1.0, 0.93, 0.76) * disc * bite * seas * mix(1.0, 1.5, step(1.01, uHdr));
        float ring = acos(clamp(toMoon, -1.0, 1.0));
        c += vec3(0.42, 0.4, 0.66) * (exp(-ring * 17.0) * 0.52 + exp(-ring * 5.0) * 0.12) * (0.5 + 0.5 * uGlowK);
        c += (vec3(0.1, 0.075, 0.2) + vec3(0.5, 0.46, 0.7) * exp(-ring * 6.0)) * veil * 0.62;
        return c;
      }
      void main() {
        vec2 at = vAt;
        #ifdef PIXELS
        vec2 grid = floor(at / uCell); at = (grid + 0.5) * uCell;
        #endif
        vec3 d = rayAt(at), ro = vec3(uEye.x, ${EYE.toFixed(1)} + uEye.y, 0.0);
        #ifdef PIXELS
        // Evening bands, stars of one pixel, a crescent of two tones.
        vec2 q0 = d.xy / max(-d.z, 0.2); vec3 c = NIGHT[stepAt(1.0 - pow(clamp(d.y * 3.4, 0.0, 1.0), 0.6), 6.0, grid)], haze = NIGHT[5];
        float own0 = hash(grid + 0.5);
        if (d.y > 0.03 && own0 > 0.9965) c = mix(own0 > 0.999 ? vec3(1.0, 0.8, 0.5) : vec3(0.62, 0.6, 1.0), c, 0.55 * step(0.5, fract(uT * (0.1 + own0 * 37.0 - floor(own0 * 37.0)) * 0.4 + own0 * 91.0)));
        vec2 m0 = (q0 - uMoon.xy / -uMoon.z) / 0.046; float r0 = length(m0);
        if (r0 < 1.0) c = length(m0 - vec2(0.42, 0.2)) > 0.86 ? (r0 > 0.8 && m0.y < 0.1 ? vec3(0.86, 0.68, 0.42) : vec3(1.0, 0.93, 0.7)) : mix(c, NIGHT[1], 0.35);
        else { float ring0 = 0.1 * step(r0, 2.3) + 0.12 * step(r0, 1.6); c = mix(c, vec3(0.32, 0.24, 0.5), ring0); haze = mix(haze, vec3(0.32, 0.24, 0.5), ring0); }
        vec4 far1 = vec4(0.0), near1 = vec4(0.0); float warm = 0.5 + 0.5 * uGlowK;
        #else
        // Far out the clouds fade into what the sky is like right above them.
        vec3 c = sky(vec3(d.x, max(d.y, 0.0), d.z)), haze = c;
        // Houses are behind the clouds in front of them and before those behind them.
        vec4 far1 = cityAt(d, ${row(far)}, 1.7), near1 = cityAt(d, ${row(near)}, 2.0);
        float warm = 0.5 + 0.5 * uGlowK, breath = 0.94 + 0.06 * sin(uT * 0.7);
        #define LAMPS(q) q.rgb *= mix(0.42, (1.35 + 0.7 * (uHdr - 1.0)) * warm * breath, smoothstep(0.1, 0.42, q.r - q.b))
        LAMPS(far1); LAMPS(near1);
        near1 *= foggy(d, ${near.far.toFixed(1)}); far1 *= foggy(d, ${far.far.toFixed(1)});
        far1.rgb = mix(far1.rgb, haze * far1.a, 0.52); near1.rgb = mix(near1.rgb, haze * near1.a, 0.12);
        #endif
        #if STEPS > 0
        vec3 sum = vec3(0.0); float left = 1.0;
        float t = max(ro.y, 0.0) / max(-d.y, 0.0001), end = 210.0; bool farDone = false, nearDone = false;
        float tFar = ${far.far.toFixed(1)} / max(-d.z, 0.05), tNear = ${near.far.toFixed(1)} / max(-d.z, 0.05), lodK = log2(uCell.y * uRay.y * ${(SIDE * TILES[0]).toFixed(1)}) + 0.5 * log2(1.0 / clamp(-d.y, 0.06, 1.0));
        if (d.y < -0.004) {
          // Every pixel walks in slightly different strides, and what lies between two of them counts, too: no steps are seen.
          float was = 0.0, stride = 0.95 + 0.1 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          #ifdef PIXELS
          stride = 1.0;
          #endif
          float gone = 0.0;
          for (int i = 0; i < STEPS; i++) {
            if (t > end) break;
            vec3 p = ro + d * t; p.x += uWay;
            float lod = max(log2(t) + lodK, 0.0);
            vec4 q = puffAt(p.xz, lod);
            float top = (q.x - 1.0) * ${DEEP.toFixed(1)}, over = p.y - top, fluff = 0.34 + t * 0.008;
            #ifdef RICH
            // Close by, the heads are made of smaller heads.
            if (over < 1.0 && t < 40.0) q.w = mix(textureLod(uPuff, p.xz * ${TILES[2]} + vec2(uT * 0.004, 0.0), lod).a, q.w, 0.4 + 0.6 * smoothstep(12.0, 40.0, t));
            #endif
            float body = clamp((fluff * (0.1 + q.w * 1.5) - over) / fluff, 0.0, 1.0);
            // The houses stand between the clouds.
            if (!nearDone && t > tNear) { sum += near1.rgb * left; left *= 1.0 - near1.a; nearDone = true; }
            if (!farDone && t > tFar) { sum += far1.rgb * left; left *= 1.0 - far1.a; farDone = true; }
            float go = (max(over * 0.6, fluff * 0.32) + t * 0.006) * stride, both = (body + was) * 0.5; was = body;
            if (both > 0.0) {
              float high = q.x;
              // How much cloud lies between here and the moon, and how open the place is to the sky.
              vec2 l = normalize(uMoon.xz) * 1.7; vec4 s = puffAt(p.xz + l, lod + 1.0);
              float sun = clamp(0.42 + (q.x - s.x) * 2.4 + (high - 0.6) * 0.9, 0.0, 1.0), open = clamp(0.4 + (q.x - q.y) * 2.2, 0.0, 1.0);
              vec3 own = mix(vec3(0.009, 0.009, 0.05), vec3(0.052, 0.052, 0.2), high * open) + vec3(0.235, 0.265, 0.5) * sun * sun * high * high;
              #ifdef PIXELS
              // Shade, embers, distance: the colours come at the very end.
              own = vec3(high * open * 0.3 + sun * sun * high * 0.62, pow(1.0 - high, 2.0) * smoothstep(0.42, 0.75, q.z) * smoothstep(9.0, 26.0, t), smoothstep(16.0, 110.0, t));
              #else
              // Thin edges in front of the moon light up.
              own += vec3(0.62, 0.6, 0.86) * pow(max(dot(d, uMoon), 0.0), 9.0) * (0.12 * sun + (1.0 - body) * high) * 0.8;
              // Streets and squares far below throw their light up into the valleys.
              float town = smoothstep(0.42, 0.75, q.z) * smoothstep(12.0, 34.0, t);
              own += vec3(1.0, 0.34, 0.2) * (0.34 * town + 0.3 * exp(-abs(t - tNear) * 0.1)) * pow(1.0 - high, 3.0) * 2.2 * warm;
              own = mix(own, haze, smoothstep(30.0, 190.0, t));
              #endif
              float a = (1.0 - exp(-both * gone / fluff * 2.6)) * left;
              sum += own * a; left -= a;
              if (left < 0.03) break;
            }
            t += go; gone = go;
          }
          // Through the last gaps: lamps in the streets, or the haze of the plain.
          vec3 deep = mix(vec3(0.02, 0.016, 0.075), haze, smoothstep(30.0, 190.0, t));
          if (!nearDone) { sum += near1.rgb * left * step(tNear, 209.0); left *= 1.0 - near1.a; }
          if (!farDone) { sum += far1.rgb * left; left *= 1.0 - far1.a; }
          #ifdef PIXELS
          sum += vec3(0.0, 0.0, step(110.0, t)) * left;
          vec3 hue = CLOUD[stepAt(sum.x, 6.0, grid)];
          if (sum.y * (1.0 - sum.x) > 0.2 + 0.2 * bayer(grid)) hue = EMBER[stepAt(sum.y * (1.0 - sum.x) * 1.3 - 0.2, 3.0, grid)];
          c = mix(hue, haze, floor(sum.z * 4.0 + 0.35 + 0.3 * bayer(grid)) * 0.25);
          #else
          c = sum + deep * left;
          #endif
        } else { c = c * (1.0 - far1.a) + far1.rgb; c = c * (1.0 - near1.a) + near1.rgb; }
        #else
        if (d.y < -0.004) {
          float t = ro.y / -d.y; vec2 p = ro.xz + d.xz * t + vec2(uWay, 0.0); float lod = max(log2(t * uCell.y * uRay.y * ${(SIDE * TILES[0]).toFixed(1)}), 0.0);
          vec4 q = puffAt(p, lod), s = puffAt(p + normalize(uMoon.xz) * 1.7, lod + 1.0);
          float sun = clamp(0.5 + (q.x - s.x) * 1.7, 0.0, 1.0); vec3 own = mix(vec3(0.009, 0.009, 0.05), vec3(0.052, 0.052, 0.2), q.x) + vec3(0.27, 0.3, 0.56) * sun * sun * q.x;
          c = mix(own, haze, smoothstep(26.0, 150.0, t));
        }
        c = c * (1.0 - far1.a) + far1.rgb; c = c * (1.0 - near1.a) + near1.rgb;
        #endif
        c *= (0.84 + 0.16 * uGlowK) * (1.0 - 0.2 * uCalm);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  paint.addEventListener('dispose', () => {
    clouds.dispose();
    city.dispose();
  });
  const mesh = new Mesh(g, paint);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  let [last, horizon] = [NaN, NaN];
  const edge = new Vector3();
  mesh.onBeforeRender = (renderer, _s, camera) => {
    const { elements: m } = (camera as PerspectiveCamera).projectionMatrix;
    const [t, calm] = [open.uT!.value as number, light.uCalm.value];
    const dt = Number.isNaN(last) ? 0 : Math.min(0.2, Math.max(0, t - last));
    last = t;
    uWay!.value = ((uWay!.value as number) + dt * SPEED) % LOOP;
    // The horizon keeps its place on the screen while the camera follows the pointer: that alone gives depth.
    const want = pixels ? edge.set(0, SHORE, -wallOf(oval).z).project(camera).y : horizonAt(edge.set(0, 0, -oval.z).project(camera).y);
    horizon = Math.abs(want - horizon) < 0.12 ? horizon + (want - horizon) * Math.min(1, dt * 0.6) : want;
    ray.set(LENS / m[0]!, LENS / m[5]!, (LENS * m[8]!) / m[0]!, (LENS * m[9]!) / m[5]!);
    const [roll, sway] = pixels ? [0, 0] : leanAt(t, calm);
    const nod = Math.atan((pixels ? Math.round(horizon / cell.y) * cell.y : horizon) * ray.y + ray.w) + sway;
    tilt.set(Math.cos(nod), Math.sin(nod), Math.cos(roll), Math.sin(roll));
    // The moon hangs in the upper left, half way up what is left of the sky.
    const [x, y] = [-0.44 * ray.x + ray.z, (horizon + (1 - horizon) * 0.56) * ray.y + ray.w];
    moon.set(x, y * Math.cos(nod) - Math.sin(nod), -Math.cos(nod) - y * Math.sin(nod)).normalize();
    // In the pixel world one cell is as large as a pixel of the wall behind the table.
    const one = pixels ? m[5]! / GRID / -edge.set(0, SHORE, -wallOf(oval).z).applyMatrix4(camera.matrixWorldInverse).z : 2 / Math.max(1, renderer.domElement.height);
    // The grid does not breathe with the camera.
    if (Math.abs(one / cell.y - 1) > 0.05) cell.set((one * m[0]!) / m[5]!, one);
    eye.set(camera.position.x * 1.4, Math.sin(t * 0.31) * 0.16);
  };
  return mesh;
}
