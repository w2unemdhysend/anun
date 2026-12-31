import type { Fixture } from '../items/fixtures';
import type { WayKind } from '../modes/modules';
import type { ClassId } from '../player/classes';
import type { DriftEvent } from '../realm/types';
import type { Spot } from '../world/plan';
import type { Deed } from './state';

/** Small signs of the page that stand over things in the world, and how a spot in the world comes onto the page. */
export type Mark = { id: string } & (
  | { of: 'price'; kind: Fixture['kind']; item: Fixture['item']; cost: number; poor: boolean }
  | { of: 'way'; kind: WayKind; near: boolean; in: number; all: number }
  | { of: 'fallen'; name: string; cls: ClassId }
  | { of: 'goal'; what: 'device' | 'way' }
  /** What the hand can do to somebody or something right there. */
  | { of: 'deed'; what: Deed }
  | { of: 'event'; what: DriftEvent }
);
export interface Put {
  x: number;
  y: number;
  /** It lies outside of the picture, and the sign stands at the rim. `turn` points to it from there. */
  out: boolean;
  turn: number;
}
export interface Lens {
  at: Spot;
  way: Spot;
  /** Up and down, in degrees. */
  fov: number;
  /** Of the page. */
  w: number;
  h: number;
  /** Whether one sees what stands there. Without it: always. */
  sees?: (x: number, z: number) => boolean;
}
/** What the rim keeps free: the thumbs, the map and the health have to stay readable. */
export interface Rim {
  t: number;
  r: number;
  b: number;
  l: number;
}

const { min, max, hypot, tan, atan2, PI } = Math;

/** Where a spot is seen. Whatever is outside goes to the rim, on the side where one would have to turn. */
export function project(l: Lens, q: Spot, rim: Rim): Put {
  const { x: fx, y: fy, z: fz } = l.way;
  // To the right of the view, level with the ground, and up from both.
  const n = hypot(fx, fz) || 1;
  const [rx, rz] = [-fz / n, fx / n];
  const [ux, uy, uz] = [-rz * fy, rz * fx - rx * fz, rx * fy];
  const [dx, dy, dz] = [q.x - l.at.x, q.y - l.at.y, q.z - l.at.z];
  const [a, b, c] = [dx * rx + dz * rz, dx * ux + dy * uy + dz * uz, dx * fx + dy * fy + dz * fz];
  const half = l.h / 2 / tan((l.fov * PI) / 360);
  const front = c > 0.05;
  const [x, y] = front ? [l.w / 2 + (a / c) * half, l.h / 2 - (b / c) * half] : [NaN, NaN];
  const [low, high, left, right] = [l.h - rim.b, rim.t, rim.l, l.w - rim.r];
  if (front && x >= left && x <= right && y >= high && y <= low) return { x, y, out: false, turn: 0 };
  // Behind the back everything lies below.
  const [mx, my] = [(left + right) / 2, (high + low) / 2];
  let [vx, vy] = front ? [x - mx, y - my] : [a, max(-b, hypot(a, b) * 0.35 + 0.01)];
  const long = hypot(vx, vy) || 1;
  [vx, vy] = [vx / long, vy / long];
  const k = min(vx ? (right - left) / 2 / Math.abs(vx) : Infinity, vy ? (low - high) / 2 / Math.abs(vy) : Infinity);
  return { x: mx + vx * k, y: my + vy * k, out: true, turn: atan2(vy, vx) };
}
