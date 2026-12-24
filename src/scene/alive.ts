import { PACE } from './light';

/**
 * What the painted places do all day. A picture is painted once; every pixel of it may have a life of its own, and the shader
 * asks each moment from which neighbour the pixel gets its colour, and how brightly it shines. So flames lick, banners swing,
 * signs buzz and wheels turn, in whole pixels and in steps, as in an old game: nothing is ever smeared.
 */
export const LIVES = ['still', 'fire', 'neon', 'twinkle', 'window', 'flow', 'chase', 'sway', 'drift', 'aurora', 'screen', 'turn'] as const;
export type Life = (typeof LIVES)[number];
/** How many pixels away from its place something can be seen. Wheels stay inside their own circle. */
export const ROOM: Record<Life, number> = { still: 0, fire: 3, neon: 0, twinkle: 0, window: 0, flow: 0, chase: 0, sway: 3, drift: 7, aurora: 4, screen: 1, turn: 0 };
/** Wheels one picture can have. */
export const WHEELS = 8;
/** Middle and radius in pixels from the top left, and how fast it turns with the game, in radians a second. */
export type Wheel = readonly [x: number, y: number, r: number, speed: number];

const fract = (v: number): number => v - Math.floor(v);
const mod = (a: number, b: number): number => a - b * Math.floor(a / b);
const hash = (x: number, y: number): number => fract(Math.sin(x * 41.3 + y * 289.1) * 43758.5);
const { sin, floor } = Math;
const PI2 = Math.PI * 2;

/**
 * Where the colour comes from, in pixels to the right and up, and how bright it is. `phase` tells equal things apart, `reach`
 * is how far a pixel is from where the thing is held. `y` grows upwards. The same as `ALIVE` below.
 */
export function alive(kind: Life, phase: number, reach: number, x: number, y: number, t: number, calm = 0, turn = t * PACE): [dx: number, dy: number, bright: number] {
  switch (kind) {
    case 'fire': {
      const f = floor(t * 9 + phase * 9);
      return [floor(sin(y * 0.9 - f * 1.3) * 1.4 * reach + 0.5), 0 - floor(hash(floor(x / 2), f) * 3.6 * reach), 0.9 + 0.2 * hash(f, floor(phase * 99))];
    }
    case 'neon': {
      const k = fract(t * 0.13 + phase);
      return [0, 0, 1 - 0.72 * (1 - calm) * Number((k > 0.02 && k < 0.034) || (k > 0.05 && k < 0.072))];
    }
    case 'twinkle': {
      const k = fract(t * (0.2 + 0.3 * phase) + phase * 17);
      return [0, 0, k < 0.14 ? 0.4 + 0.3 * calm : k < 0.26 ? 1.36 - 0.2 * calm : 0.92];
    }
    case 'window':
      return [0, 0, phase > 0.7 && fract(t * 0.021 + phase * 5) > 0.68 ? 0.34 : 1];
    case 'flow':
      return [0, 0, 0.86 + 0.34 * Number(hash(floor(x / 2), floor(y * 0.22 + floor(t * 10) * 0.6)) > 0.6)];
    case 'chase':
      return [0, 0, 0.72 + 0.5 * Number(mod(x - floor(turn * 40), 36) < 12)];
    case 'sway':
      return [floor(sin(t * 1.2 + phase * PI2 + reach * 1.6) * reach * 2.6 * (1 - 0.5 * calm) + 0.5), 0, 1];
    case 'drift':
      return [floor(sin(t * 0.09 + phase * PI2) * 6.9 + 0.5), 0, 1];
    case 'aurora':
      return [0, floor(sin(x * 0.09 + t * 0.8) * 2.2 + sin(x * 0.23 - t * 1.3) * 1.2 + 0.5), 0.74 + 0.12 * floor(4.99 * (0.5 + 0.5 * sin(x * 0.13 - t * 1.1)))];
    case 'screen':
      return [[0, 1, 0, -1][floor(mod(t * 2 + phase * 8, 4))]!, 0, 1 + 0.3 * Number(mod(y + floor(t * 12), 18) < 1)];
    default:
      return [0, 0, 1];
  }
}

const at = (kind: Life): string => `kind == ${LIVES.indexOf(kind)}`;
export const ALIVE = `
  float spot(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  vec3 alive(int kind, float phase, float reach, vec2 c, float t) {
    if (${at('fire')}) { float f = floor(t * 9.0 + phase * 9.0); return vec3(floor(sin(c.y * 0.9 - f * 1.3) * 1.4 * reach + 0.5), -floor(spot(vec2(floor(c.x / 2.0), f)) * 3.6 * reach), 0.9 + 0.2 * spot(vec2(f, floor(phase * 99.0)))); }
    if (${at('neon')}) { float k = fract(t * 0.13 + phase); return vec3(0.0, 0.0, 1.0 - 0.72 * (1.0 - uCalm) * ((k > 0.02 && k < 0.034) || (k > 0.05 && k < 0.072) ? 1.0 : 0.0)); }
    if (${at('twinkle')}) { float k = fract(t * (0.2 + 0.3 * phase) + phase * 17.0); return vec3(0.0, 0.0, k < 0.14 ? 0.4 + 0.3 * uCalm : k < 0.26 ? 1.36 - 0.2 * uCalm : 0.92); }
    if (${at('window')}) return vec3(0.0, 0.0, phase > 0.7 && fract(t * 0.021 + phase * 5.0) > 0.68 ? 0.34 : 1.0);
    if (${at('flow')}) return vec3(0.0, 0.0, 0.86 + 0.34 * step(0.6, spot(vec2(floor(c.x / 2.0), floor(c.y * 0.22 + floor(t * 10.0) * 0.6)))));
    if (${at('chase')}) return vec3(0.0, 0.0, 0.72 + (mod(c.x - floor(uTurn * 40.0), 36.0) < 12.0 ? 0.5 : 0.0));
    if (${at('sway')}) return vec3(floor(sin(t * 1.2 + phase * 6.2832 + reach * 1.6) * reach * 2.6 * (1.0 - 0.5 * uCalm) + 0.5), 0.0, 1.0);
    if (${at('drift')}) return vec3(floor(sin(t * 0.09 + phase * 6.2832) * 6.9 + 0.5), 0.0, 1.0);
    if (${at('aurora')}) return vec3(0.0, floor(sin(c.x * 0.09 + t * 0.8) * 2.2 + sin(c.x * 0.23 - t * 1.3) * 1.2 + 0.5), 0.74 + 0.12 * floor(4.99 * (0.5 + 0.5 * sin(c.x * 0.13 - t * 1.1))));
    if (${at('screen')}) { float k = floor(mod(t * 2.0 + phase * 8.0, 4.0)); return vec3(k == 1.0 ? 1.0 : k == 3.0 ? -1.0 : 0.0, 0.0, mod(c.y + floor(t * 12.0), 18.0) < 1.0 ? 1.3 : 1.0); }
    return vec3(0.0, 0.0, 1.0);
  }`;

/**
 * The pixel seen at x, y of a picture `w` wide, both from its top left: which one it is, and how bright. For small pictures
 * drawn without a shader. `turn` is how far the game has gone round (see light.ts); left out, it goes on clockwise.
 */
export function seen(lives: Uint8ClampedArray, w: number, h: number, x: number, y: number, t: number, wheels: readonly Wheel[], turn = t * PACE): [index: number, bright: number] {
  const i = y * w + x;
  const code = lives[i * 4]!;
  if (!code) return [i, 1];
  const kind = LIVES[code >> 4]!;
  let [dx, dy, bright] = alive(kind, lives[i * 4 + 1]! / 255, lives[i * 4 + 2]! / 255, x, h - 1 - y, t, 0, turn);
  if (kind === 'turn') {
    const [cx, cy, , speed] = wheels[lives[i * 4 + 1]!]!;
    const [u, v, c, s] = [x + 0.5 - cx, y + 0.5 - cy, Math.cos((turn / PACE) * speed), Math.sin((turn / PACE) * speed)];
    [dx, dy, bright] = [floor(cx + u * c - v * s) - x, y - floor(cy + u * s + v * c), 1];
  }
  const [px, py] = [x + dx, y - dy];
  if (px < 0 || py < 0 || px >= w || py >= h) return [i, bright];
  const j = py * w + px;
  // Where a thing has moved away, what lies behind it is seen; what stands in front of it is never touched.
  return [lives[j * 4] === code && (lives[j * 4 + 3] === 255 || lives[i * 4 + 3] === 255) ? j : i, bright];
}
