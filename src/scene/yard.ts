import { Vector3 } from 'three';
import type { PropKind } from './boards';
import type { Oval } from './furniture';
import type { Pt, Rect } from './layout';

/** Where things may stand around a table: out of the way of every hand of cards and every portrait. */

/**
 * Places around the table, as an angle and a share of its size. The far corners come first: they are what a player sees
 * best. In between there is one more for every gap that a full table may leave.
 */
export const SPOTS: readonly (readonly [angle: number, out: number])[] = [
  [-2.3, 1.42],
  [-0.84, 1.42],
  [-1.92, 1.5],
  [-1.22, 1.5],
  [-2.78, 1.36],
  [-0.36, 1.36],
  [2.86, 1.34],
  [0.28, 1.34],
];

/** The visible part of one piece: half its width, and from where to where it reaches above the table. */
const SIZE: Partial<Record<PropKind, { r: number; from: number; to: number }>> = {
  pylons: { r: 0.25, from: -2.6, to: -1.4 },
  signs: { r: 0.72, from: -2.6, to: 0.75 },
  crystals: { r: 0.8, from: 0, to: 0.9 },
  lanterns: { r: 0.6, from: 0.2, to: 1.85 },
  candles: { r: 0.5, from: -0.3, to: 1 },
  holograms: { r: 0.7, from: -0.05, to: 1.55 },
  brushwork: { r: 0.9, from: -0.2, to: 1.5 },
  grove: { r: 1.2, from: 0, to: 0.95 },
  campfire: { r: 0.8, from: -1.3, to: -0.4 },
};

export const place = (oval: Oval, i: number, y: number): Vector3 => {
  const [a, k] = SPOTS[i]!;
  return new Vector3(Math.cos(a) * oval.x * k, y, Math.sin(a) * oval.z * k);
};

/** The box of such a piece on the screen. */
export function seenAt(kind: PropKind, oval: Oval, i: number, see: (v: Vector3) => Pt): Rect | null {
  const size = SIZE[kind];
  if (!size) return null;
  const at = [size.from, size.to].flatMap((y) => [-size.r, size.r].map((x) => see(place(oval, i, y).add(new Vector3(x, 0, 0)))));
  const [x, y] = [Math.min(...at.map((p) => p.x)), Math.min(...at.map((p) => p.y))];
  return { x, y, w: Math.max(...at.map((p) => p.x)) - x, h: Math.max(...at.map((p) => p.y)) - y };
}

/** The places where such a piece neither stands behind cards or portraits nor in front of them. */
export function freeSpots(kind: PropKind, oval: Oval, see: (v: Vector3) => Pt, taken: readonly Rect[]): number[] {
  return SPOTS.map((_, i) => i).filter((i) => {
    const r = seenAt(kind, oval, i, see);
    return !r || !taken.some((t) => r.x < t.x + t.w && t.x < r.x + r.w && r.y < t.y + t.h && t.y < r.y + r.h);
  });
}
