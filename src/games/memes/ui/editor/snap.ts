import { holds, type Frame, type Point } from './geometry';

/** The upright box around a frame that may be turned: its middle and half of its sides. */
export interface Extent extends Point {
  hw: number;
  hh: number;
}
/** A line that is shown while something lies on it. */
export interface Guide {
  axis: 'x' | 'y';
  at: number;
}
type Size = { w: number; h: number };

const MARGIN = 0.02;

export function extentOf({ x, y, w, h, a }: Frame): Extent {
  const [c, s] = [Math.abs(Math.cos((a * Math.PI) / 180)), Math.abs(Math.sin((a * Math.PI) / 180))];
  return { x, y, hw: (w * c + h * s) / 2, hh: (w * s + h * c) / 2 };
}

/** The nearest line along one axis. Each line is tried with the middle or an edge of the piece. */
function catchLine(v: number, half: number, size: number, others: readonly { v: number; half: number }[], margin: number, near: number): { v: number; at: number } | null {
  const lines: [at: number, off: number][] = [
    [size / 2, 0],
    [size / 3, 0],
    [(size * 2) / 3, 0],
    [margin, -half],
    [size - margin, half],
    ...others.flatMap((o): [number, number][] => [
      [o.v, 0],
      [o.v - o.half, -half],
      [o.v + o.half, half],
    ]),
  ];
  let best: { v: number; at: number } | null = null;
  let least = near;
  for (const [at, off] of lines) {
    const d = Math.abs(v + off - at);
    // The first of two equally near lines wins: the middle of the sheet before everything else.
    if (d >= least) continue;
    least = d;
    best = { v: at - off, at };
  }
  return best;
}

/** Where a piece comes to rest that is moved to `e`. A distance of 0 turns snapping off. */
export function snapTo(e: Extent, sheet: Size, others: readonly Extent[], near: number): Point & { guides: Guide[] } {
  const margin = sheet.w * MARGIN;
  const x = catchLine(e.x, e.hw, sheet.w, others.map((o) => ({ v: o.x, half: o.hw })), margin, near);
  const y = catchLine(e.y, e.hh, sheet.h, others.map((o) => ({ v: o.y, half: o.hh })), margin, near);
  const guides: Guide[] = [...(x ? [{ axis: 'x' as const, at: x.at }] : []), ...(y ? [{ axis: 'y' as const, at: y.at }] : [])];
  return { x: x?.v ?? e.x, y: y?.v ?? e.y, guides };
}

/** A piece may stand out over the edge, but its middle stays on the sheet: so it can always be found again. */
export const keepIn = (p: Point, { w, h }: Size): Point => ({ x: Math.max(0, Math.min(w, p.x)), y: Math.max(0, Math.min(h, p.y)) });

/**
 * The piece a finger means, or -1. null stands for one that cannot be taken. What is in hand stays in hand,
 * unless it is tapped `again`: then it is the turn of whatever lies below it.
 */
export function under(list: readonly ({ frame: Frame; blank: boolean } | null)[], p: Point, picked: number, again: boolean, pad: number): number {
  const hit = list.flatMap((it, i) => (it && holds(it.frame, p, pad) ? [i] : [])).reverse();
  // Words before empty places, and each kind from the top down.
  const order = [...hit.filter((i) => !list[i]!.blank), ...hit.filter((i) => list[i]!.blank)];
  const at = order.indexOf(picked);
  if (at < 0) return order[0] ?? -1;
  return again ? order[(at + 1) % order.length]! : picked;
}
