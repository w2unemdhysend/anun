import type { M, Solved } from '../skeleton';

/**
 * Makes an arm longer from the elbow on: `k` times as long. What bends with it (the sleeve) and the hand go along. `ua`, `fa`: how long both halves
 * of the arm are, metres in the world. Only for `after` of a breed: the joints are worked out anew for every picture.
 */
export function stretch(j: Solved, side: 'r' | 'l', k: number, ua: number, fa: number): void {
  const [fore, hand, sleeve] = [j[`fore_${side}`], j[`hand_${side}`], j[`sleeve_${side}`]];
  if (k === 1 || !fore || !hand) return;
  for (let r = 0; r < 12; r += 4) {
    // The model has y up: that is the way from the elbow back to the shoulder.
    const y = fore[r + 1]!;
    const n = Math.hypot(fore[1]!, fore[5]!, fore[9]!) || 1;
    hand[r + 3] = hand[r + 3]! - (y / n) * fa * (k - 1);
    if (sleeve) {
      sleeve[r + 1] = sleeve[r + 1]! * k;
      sleeve[r + 3] = fore[r + 3]! + (y / n) * ua * k;
    }
  }
  for (let r = 0; r < 12; r += 4) fore[r + 1] = fore[r + 1]! * k;
}

/** Moves a joint, metres in the space of the figure. */
export function shove(m: M | undefined, x: number, y: number, z: number): void {
  if (!m) return;
  m[3] = m[3]! + x;
  m[7] = m[7]! + y;
  m[11] = m[11]! + z;
}
