import type { Pen } from '../letters';

/** What every forging animation is given. It paints one moment and keeps nothing. */
export interface Scene {
  g: Pen;
  /** The stage in CSS pixels. It may be wide or tall, and small in a list. */
  w: number;
  h: number;
  /** How far the animation is, 0..1. */
  p: number;
  /** The finished meme, already drawn. */
  meme: HTMLCanvasElement;
  /** Where it lies at the end: at p = 1 there has to be nothing but the meme in this place. */
  rest: Box;
  /** Eye comfort: no flashes, no shaking, half the sparks. */
  calm: boolean;
  /** There is a real table under it, so a scene of its own would only cover that. */
  table?: boolean;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A sound of the animation, at a moment 0..1. Names are recipes in ./sounds. */
export type Cue = readonly [at: number, sound: SoundId];

export interface Forge {
  /** From nothing to the finished meme, 4 to 4.7 seconds. The driver waits that long for the last one of a round. */
  ms: number;
  /** The moment that shows best what it is, for the small picture in the list. */
  still: number;
  cues: readonly Cue[];
  draw(s: Scene): void;
}

export const SOUND_IDS = ['hammer', 'bighammer', 'hiss', 'pour', 'press', 'motor', 'chain', 'zap', 'laser', 'coin', 'gears', 'latch', 'paper', 'magic', 'roar', 'fall', 'boom', 'meow', 'stamp', 'print', 'fold', 'fire', 'ding', 'swish'] as const;
export type SoundId = (typeof SOUND_IDS)[number];

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** How far p is between two moments, 0..1. */
export const span = (p: number, from: number, to: number): number => clamp01((p - from) / (to - from));
export const easeIn = (k: number): number => k * k * k;
export const easeOut = (k: number): number => 1 - (1 - k) ** 3;
export const easeBoth = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
/** The time of a whole animation: iron takes a moment to get going, and nothing stops dead at the end. */
export const flow = (t: number): number => t - (0.18 * Math.sin(t * Math.PI * 2)) / (Math.PI * 2);
/** Goes a little too far and comes back. */
export const spring = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2 ** (-9 * k) * Math.sin((k * 9 - 0.75) * 2.1));
/** Always the same number, 0..1, for the same place: nothing jumps between two frames. */
export function chance(n: number, seed = 1): number {
  const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** The meme in a box, the finished size unless told otherwise. */
export function lay(s: Scene, box: Box = s.rest, alpha = 1): void {
  if (alpha <= 0) return;
  s.g.save();
  s.g.globalAlpha *= alpha;
  s.g.drawImage(s.meme, box.x, box.y, box.w, box.h);
  s.g.restore();
}

/** Colour of steel by heat: 0 cold and dark, .5 orange, 1 nearly white. */
export function heat(k: number): string {
  const stops = [
    [0, 58, 52, 60],
    [0.25, 122, 26, 20],
    [0.5, 232, 74, 18],
    [0.75, 255, 170, 40],
    [1, 255, 244, 208],
  ] as const;
  const v = clamp01(k);
  const i = Math.max(1, stops.findIndex((s) => s[0] >= v));
  const [a, b] = [stops[i - 1]!, stops[i]!];
  const q = (v - a[0]) / (b[0] - a[0]);
  return `rgb(${[1, 2, 3].map((c) => Math.round(mix(a[c]!, b[c]!, q))).join(' ')})`;
}

/** A soft light. */
export function glow(g: Pen, x: number, y: number, r: number, color: string, alpha = 1): void {
  if (r <= 0 || alpha <= 0) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha *= alpha;
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, color);
  f.addColorStop(1, 'rgb(0 0 0 / 0)');
  g.fillStyle = f;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

/** Sparks that fly from a blow and fall. k: 0 at the blow, 1 when the last one is out. */
export function sparks(g: Pen, x: number, y: number, k: number, { n = 26, reach = 120, seed = 1, color = '#ffd36a', up = 0.6 }: { n?: number; reach?: number; seed?: number; color?: string; up?: number } = {}): void {
  if (k <= 0 || k >= 1) return;
  g.save();
  g.strokeStyle = color;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const life = 0.45 + chance(i, seed) * 0.55;
    const q = k / life;
    if (q >= 1) continue;
    const a = Math.PI * 2 * chance(i, seed + 7);
    const v = reach * (0.4 + chance(i, seed + 3) * 0.8);
    const at = (z: number): [number, number] => [x + Math.cos(a) * v * z, y + Math.sin(a) * v * z * 0.8 - v * up * z + v * 1.3 * z * z];
    const [ax, ay] = at(Math.max(0, q - 0.07));
    const [bx, by] = at(q);
    g.globalAlpha = 1 - q;
    g.lineWidth = Math.max(1, reach * 0.022 * (1 - q));
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  }
  g.restore();
}
