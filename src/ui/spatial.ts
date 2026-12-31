/** Arrow keys on a screen of buttons: which one is next in a direction. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Dir = 'left' | 'right' | 'up' | 'down';

/** Index of the item to focus. Up and down wrap around, so a menu can be walked in circles; sideways it stops at the edge. */
export function nextFocus(all: readonly Box[], from: number, dir: Dir): number {
  if (!all.length) return -1;
  const me = all[from];
  if (!me) return 0;
  const flat = dir === 'left' || dir === 'right';
  const back = dir === 'left' || dir === 'up';
  /** Position along the way of travel, growing in its direction, and the span across it. */
  const span = (b: Box) => {
    const [at, size, cross, depth] = flat ? [b.x, b.w, b.y, b.h] : [b.y, b.h, b.x, b.w];
    return { along: (back ? -1 : 1) * (at + size / 2), size, lo: cross, hi: cross + depth, mid: cross + depth / 2 };
  };
  const a = span(me);
  let best = -1;
  let least = Infinity;
  const consider = (i: number, ahead: number): void => {
    const b = span(all[i]!);
    // Whatever shares this row or column comes before anything diagonal.
    const gap = Math.max(0, b.lo - a.hi, a.lo - b.hi);
    const cost = ahead + gap * 3 + Math.abs(b.mid - a.mid) * 0.2;
    if (cost < least) [best, least] = [i, cost];
  };
  all.forEach((b, i) => {
    const ahead = span(b).along - a.along;
    if (i !== from && ahead > Math.min(a.size, flat ? b.w : b.h) * 0.4) consider(i, ahead);
  });
  if (best >= 0 || flat) return best >= 0 ? best : from;
  // Past the end: start over from the far side, keeping to the same left edge.
  const far = Math.min(...all.map((b) => span(b).along));
  const line = all.map((b, i) => ({ i, off: Math.abs(b.x - me.x), near: span(b).along - far < b.h * 0.5 })).filter((b) => b.near);
  return line.reduce((x, y) => (y.off < x.off ? y : x)).i;
}

/**
 * The picture as a mask. A url() in a custom property is looked up from the style sheet that uses it, which lies in
 * another folder than the page, so the address has to be a full one.
 */
export const cutOf = (picture: string, page: string) => `url("${new URL(picture, page).href}")`;
