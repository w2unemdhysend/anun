/** A corner: x, height, z. */
export type Spot = readonly [x: number, y: number, z: number];
/** Where an edge is broken in two, or null where it stays whole. It may ask for nothing but the two ends: then both pieces that share an edge break it alike, and nothing gapes between them. */
export type Mid = (a: Spot, b: Spot) => Spot | null;

const before = (a: Spot, b: Spot): boolean => a[0] < b[0] || (a[0] === b[0] && (a[2] < b[2] || (a[2] === b[2] && a[1] < b[1])));

/** So often one piece is broken again. */
const MOST = 12;
/** Breaks a triangle into smaller ones until none of its edges is broken any more. */
export function broken(a: Spot, b: Spot, c: Spot, mid: Mid, out: (a: Spot, b: Spot, c: Spot) => void): void {
  // In one order, no matter from which side it is asked.
  const half = (p: Spot, q: Spot): Spot | null => (before(p, q) ? mid(p, q) : mid(q, p));
  const go = (p: Spot, q: Spot, r: Spot, n: number): void => {
    const [s, t, u] = n < MOST ? [half(p, q), half(q, r), half(r, p)] : [null, null, null];
    if (s && t && u) {
      go(p, s, u, n + 1);
      go(s, q, t, n + 1);
      go(u, t, r, n + 1);
      go(s, t, u, n + 1);
    } else if (s && t) {
      go(s, q, t, n + 1);
      go(p, s, r, n + 1);
      go(s, t, r, n + 1);
    } else if (t && u) {
      go(t, r, u, n + 1);
      go(q, t, p, n + 1);
      go(t, u, p, n + 1);
    } else if (u && s) {
      go(u, p, s, n + 1);
      go(r, u, q, n + 1);
      go(u, s, q, n + 1);
    } else if (s) {
      go(p, s, r, n + 1);
      go(s, q, r, n + 1);
    } else if (t) {
      go(q, t, p, n + 1);
      go(t, r, p, n + 1);
    } else if (u) {
      go(r, u, q, n + 1);
      go(u, p, q, n + 1);
    } else out(p, q, r);
  };
  go(a, b, c, 0);
}
