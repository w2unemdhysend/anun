/** Chance that depends only on where one asks: whole numbers in, plain arithmetic, so every machine gets the same to the last digit. */
export function luck(i: number, k: number, n: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(k, 668265263) ^ Math.imul(n, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 1597334677);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** The same, but neighbours are alike: 0 to 1, one hill to every unit. */
export function hills(x: number, z: number, n: number): number {
  const i = Math.floor(x);
  const k = Math.floor(z);
  let u = x - i;
  let v = z - k;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = luck(i, k, n);
  const b = luck(i, k + 1, n);
  return (a + (luck(i + 1, k, n) - a) * u) * (1 - v) + (b + (luck(i + 1, k + 1, n) - b) * u) * v;
}
/** Straight lines between the points: for edges that are broken and not worn. */
export function shards(t: number, n: number, m: number): number {
  const i = Math.floor(t);
  const a = luck(i, m, n);
  return a + (luck(i + 1, m, n) - a) * (t - i);
}
