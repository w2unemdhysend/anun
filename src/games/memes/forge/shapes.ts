import type { Pen } from '../paint';

/** Small tools for the drawings. Everything is a pure function of its arguments, so a loop closes and no frame jumps. */

export const TAU = Math.PI * 2;
/** Goes there and back `k` times in one loop, -1..1. */
export const wave = (t: number, k = 1, at = 0): number => Math.sin((t * k + at) * TAU);
/** 0..1..0, `k` times in one loop. */
export const pulse = (t: number, k = 1, at = 0): number => (1 - Math.cos((t * k + at) * TAU)) / 2;
export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** How far t is between two moments, 0..1. */
export const span = (t: number, from: number, to: number): number => clamp01((t - from) / (to - from));
export const ease = (k: number): number => k * k * (3 - 2 * k);
/** Always the same number, 0..1, for the same place. */
export function chance(n: number, seed = 1): number {
  const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export interface Ink {
  fill?: string | CanvasGradient | CanvasPattern;
  line?: string;
  /** Width of the line. */
  w?: number;
}

const paths = new Map<string, Path2D>();
const pathOf = (d: string): Path2D => {
  let p = paths.get(d);
  if (!p) paths.set(d, (p = new Path2D(d)));
  return p;
};

function ink(g: Pen, p: Path2D | null, { fill, line, w = 4 }: Ink): void {
  if (fill) {
    g.fillStyle = fill;
    p ? g.fill(p) : g.fill();
  }
  if (line) {
    g.strokeStyle = line;
    g.lineWidth = w;
    p ? g.stroke(p) : g.stroke();
  }
}

/** An outline written the way SVG writes it. Fixed outlines are only read once. Do not build new strings in every frame. */
export const shape = (g: Pen, d: string, how: Ink): void => ink(g, pathOf(d), how);

/** A soft closed outline through points, for bodies that bend. */
export function blob(g: Pen, pts: readonly (readonly [number, number])[], how: Ink, closed = true): void {
  const n = pts.length;
  const at = (i: number): readonly [number, number] => (closed ? pts[(i + n) % n]! : pts[Math.max(0, Math.min(n - 1, i))]!);
  g.beginPath();
  g.moveTo(...at(0));
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  if (closed) g.closePath();
  ink(g, null, how);
}

export function oval(g: Pen, x: number, y: number, rx: number, ry: number, how: Ink, turn = 0): void {
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU);
  ink(g, null, how);
}

export function box(g: Pen, x: number, y: number, w: number, h: number, r: number, how: Ink): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  ink(g, null, how);
}

/** Moves, turns and scales everything that `draw` paints. */
export function at(g: Pen, x: number, y: number, draw: () => void, turn = 0, sx = 1, sy = sx): void {
  g.save();
  g.translate(x, y);
  if (turn) g.rotate(turn);
  if (sx !== 1 || sy !== 1) g.scale(sx, sy);
  draw();
  g.restore();
}

/** Keeps everything that `draw` paints inside an outline. */
export function inside(g: Pen, d: string, draw: () => void): void {
  g.save();
  g.clip(pathOf(d));
  draw();
  g.restore();
}
