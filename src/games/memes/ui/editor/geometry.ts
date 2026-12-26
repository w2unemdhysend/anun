/** Frames around pieces of text and what fingers do with them. All lengths are in units of the sheet, angles in degrees. */

export interface Point {
  x: number;
  y: number;
}
/** Where a piece of text is: its middle, its size, and how far it is turned. */
export interface Frame extends Point {
  w: number;
  h: number;
  a: number;
}
/** A frame that lies close around words. dx and dy lead from the middle of the box they are set in to its middle, along its own axes. */
export interface Hug extends Frame {
  dx: number;
  dy: number;
  /** How much wider it is than the words. */
  air: number;
}
export const CORNERS = ['nw', 'ne', 'se', 'sw'] as const;
export type Corner = (typeof CORNERS)[number];
export const SIDES = ['w', 'e'] as const;
export type Side = (typeof SIDES)[number];
export type Grip = Corner | Side | 'turn';
const GRIPS: readonly Grip[] = ['turn', ...CORNERS, ...SIDES];

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const rad = (a: number): number => (a * Math.PI) / 180;
/** The same angle between -180 and 180. */
export const normal = (a: number): number => {
  const n = a % 360;
  return n > 180 ? n - 360 : n <= -180 ? n + 360 : n;
};

/** From the frame's own axes to the sheet's. */
const out = (f: Frame, x: number, y: number): Point => {
  const [c, s] = [Math.cos(rad(f.a)), Math.sin(rad(f.a))];
  return { x: f.x + x * c - y * s, y: f.y + x * s + y * c };
};
/** And back: a point as the frame sees it, from its middle. */
const into = (f: Frame, p: Point): Point => {
  const [c, s] = [Math.cos(rad(f.a)), Math.sin(rad(f.a))];
  const [x, y] = [p.x - f.x, p.y - f.y];
  return { x: x * c + y * s, y: -x * s + y * c };
};

/** The middle of the box whose words have their frame at `at`. */
export const homeOf = (at: Point, a: number, dx: number, dy: number): Point => out({ ...at, w: 0, h: 0, a }, -dx, -dy);

const local = (f: Frame, grip: Grip, stem: number): Point => {
  if (grip === 'turn') return { x: 0, y: -Math.sign(stem) * (f.h / 2 + Math.abs(stem)) };
  return { x: grip.includes('w') ? -f.w / 2 : f.w / 2, y: grip.includes('n') ? -f.h / 2 : grip.includes('s') ? f.h / 2 : 0 };
};

/** Where a handle is. `stem` is how far the turning handle stands off; below zero it hangs under the frame. */
export const placeOf = (f: Frame, grip: Grip, stem: number): Point => {
  const { x, y } = local(f, grip, stem);
  return f.a ? out(f, x, y) : { x: f.x + x, y: f.y + y };
};

export function holds(f: Frame, p: Point, pad = 0): boolean {
  const q = into(f, p);
  return Math.abs(q.x) <= f.w / 2 + pad && Math.abs(q.y) <= f.h / 2 + pad;
}

/** The handle nearest to a finger. Inside a small frame they reach less far, or there would be nothing left to drag it by. */
export function grab(f: Frame, p: Point, reach: number, stem: number): Grip | null {
  const far = holds(f, p) ? clamp(Math.min(f.w, f.h) * 0.3, reach * 0.3, reach) : reach;
  let best: Grip | null = null;
  let least = far;
  for (const grip of GRIPS) {
    const at = placeOf(f, grip, stem);
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d > least) continue;
    [best, least] = [grip, d];
  }
  return best;
}

const ACROSS: Record<Corner, Corner> = { nw: 'se', se: 'nw', ne: 'sw', sw: 'ne' };

/** A corner is pulled: everything grows by k, and the corner across stays where it is. */
export function stretch(f: Frame, corner: Corner, p: Point, min: number, max: number): Point & { k: number } {
  const [from, to] = [placeOf(f, ACROSS[corner], 0), placeOf(f, corner, 0)];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const k = clamp(((p.x - from.x) * dx + (p.y - from.y) * dy) / (dx * dx + dy * dy || 1), min, max);
  return { k, x: from.x + (f.x - from.x) * k, y: from.y + (f.y - from.y) * k };
}

/** A side is pulled: the other one stays where it is. */
export function widen(f: Frame, side: Side, p: Point, min: number, max: number): Point & { w: number } {
  const sign = side === 'e' ? 1 : -1;
  const w = clamp(into(f, p).x * sign + f.w / 2, min, max);
  return { w, ...out(f, (sign * (w - f.w)) / 2, 0) };
}

/** How far a frame is turned when its handle is at p. */
export const turnTo = (f: Point, p: Point, stem: number): number => normal((Math.atan2(p.y - f.y, p.x - f.x) * 180) / Math.PI + (stem < 0 ? -90 : 90));

const CATCHES = [0, 15, -15, 45, -45, 90, -90, 135, -135, 180, -180];
export function snapTurn(a: number, near = 4): number {
  const hit = CATCHES.find((c) => Math.abs(a - c) <= near);
  return hit === undefined ? a : normal(hit);
}

type Pair = readonly [Point, Point];
/** Two fingers: the frame goes where they go, as if it were glued to both. */
export function pinch(f: Frame, from: Pair, to: Pair, min: number, max: number): Point & { k: number; a: number } {
  const mid = ([a, b]: Pair): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const span = ([a, b]: Pair): number => Math.hypot(b.x - a.x, b.y - a.y);
  const slope = ([a, b]: Pair): number => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  const [m, n] = [mid(from), mid(to)];
  const k = clamp(span(from) ? span(to) / span(from) : 1, min, max);
  const by = span(from) ? slope(to) - slope(from) : 0;
  const at = out({ x: n.x, y: n.y, w: 0, h: 0, a: by }, (f.x - m.x) * k, (f.y - m.y) * k);
  return { ...at, k, a: normal(f.a + by) };
}
