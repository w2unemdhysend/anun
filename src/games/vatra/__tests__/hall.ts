import { blank, FLOOR, type Place } from '../world/plan';

/** A flat hall of w × d cells with walls around it, for tests. */
export function hall(w = 10, d = 10, high = 14): Place {
  const p = blank('crypts', w + 2, d + 2);
  p.high.fill(high);
  p.room.fill(0);
  p.start = { x: 20, y: 0, z: 20 };
  for (let k = 1; k <= d; k++) for (let i = 1; i <= w; i++) p.kind[k * p.w + i] = FLOOR;
  return p;
}
