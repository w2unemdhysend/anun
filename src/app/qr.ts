/**
 * QR codes (ISO/IEC 18004) of versions 1 to 6 with error correction level M: more than enough for an invite link, and
 * small enough to need no library. Larger versions would also need version marks and more alignment patterns.
 */

/** Data words in a block, check words in a block, blocks. */
const VERSIONS = [
  [16, 10, 1],
  [28, 16, 1],
  [44, 26, 1],
  [32, 18, 2],
  [43, 24, 2],
  [27, 16, 4],
] as const;

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x > 127 ? 0x11d : 0);
}
const times = (a: number, b: number): number => (a && b ? EXP[(LOG[a]! + LOG[b]!) % 255]! : 0);

/** Reed-Solomon check words of one block. */
export function checkWords(data: readonly number[], count: number): number[] {
  // The generator polynomial without its leading 1.
  let g = [1];
  for (let i = 0; i < count; i++) {
    const next = [...g, 0];
    g.forEach((c, k) => (next[k + 1]! ^= times(c, EXP[i]!)));
    g = next;
  }
  const rest = Array.from({ length: count }, () => 0);
  for (const word of data) {
    const lead = word ^ rest.shift()!;
    rest.push(0);
    for (let k = 0; k < count; k++) rest[k]! ^= times(g[k + 1]!, lead);
  }
  return rest;
}

/** Level M and the mask, with their own error correction. */
export function formatBits(mask: number): number {
  let rest = mask;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
  return ((mask << 10) | rest) ^ 0x5412;
}

/** The text as words, spread over the blocks the way they are read. */
function wordsOf(bytes: Uint8Array, [size, check, blocks]: (typeof VERSIONS)[number]): number[] {
  const bits: number[] = [];
  const put = (v: number, n: number): void => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, 8);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, size * blocks * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((n, b) => n * 2 + b, 0));
  for (let pad = 0xec; data.length < size * blocks; pad ^= 0xec ^ 0x11) data.push(pad);
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(i * size, (i + 1) * size));
  const checks = parts.map((p) => checkWords(p, check));
  return [parts, checks].flatMap((rows) => rows[0]!.flatMap((_, i) => rows.map((r) => r[i]!)));
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** How hard a picture is to read: long runs, plain squares, things that look like an eye, too much of one colour. */
function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0;
  let dark = 0;
  for (const at of [(i: number, k: number) => m[i]![k]!, (i: number, k: number) => m[k]![i]!])
    for (let i = 0; i < n; i++) {
      const line = Array.from({ length: n }, (_, k) => Number(at(i, k))).join('');
      for (const run of line.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
      for (const eye of ['10111010000', '00001011101']) for (let k = line.indexOf(eye); k >= 0; k = line.indexOf(eye, k + 1)) score += 40;
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const c = m[y]![x]!;
      dark += Number(c);
      if (x && y && m[y - 1]![x] === c && m[y]![x - 1] === c && m[y - 1]![x - 1] === c) score += 3;
    }
  return score + Math.floor(Math.abs((dark / (n * n)) * 20 - 10)) * 10;
}

/** The code as rows of dark and light squares, or null for a text that does not fit. */
export function qr(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  const v = VERSIONS.findIndex(([size, , blocks]) => size * blocks >= bytes.length + 2);
  if (v < 0) return null;
  const n = 21 + v * 4;
  const m: boolean[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  const taken: boolean[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  const mark = (x: number, y: number, on: boolean): void => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    m[y]![x] = on;
    taken[y]![x] = true;
  };
  for (let i = 0; i < n; i++) {
    mark(6, i, i % 2 === 0);
    mark(i, 6, i % 2 === 0);
  }
  const ring = (cx: number, cy: number, r: number, light: (d: number) => boolean): void => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) mark(cx + x, cy + y, !light(Math.max(Math.abs(x), Math.abs(y))));
  };
  // The eyes with the light edge around them, and the small one every version but the first has.
  for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4]] as const) ring(x, y, 4, (d) => d === 2 || d === 4);
  if (v) ring(n - 7, n - 7, 2, (d) => d === 1);
  const format = (mask: number): void => {
    const bits = formatBits(mask);
    const bit = (i: number): boolean => ((bits >> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      // Once around the first eye, once shared by the other two.
      mark(i < 8 ? 8 : i === 8 ? 7 : 14 - i, i < 6 ? i : i < 8 ? i + 1 : 8, bit(i));
      mark(i < 8 ? n - 1 - i : 8, i < 8 ? 8 : n - 15 + i, bit(i));
    }
    mark(8, n - 8, true);
  };
  format(0);

  const bits = wordsOf(bytes, VERSIONS[v]!).flatMap((w) => Array.from({ length: 8 }, (_, i) => (w >> (7 - i)) & 1));
  // Two columns at a time, up and down, from the right. The column of the timing marks is left out.
  let k = 0;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    const up = ((right + 1) & 2) === 0;
    for (let i = 0; i < n; i++)
      for (const x of [right, right - 1]) {
        const y = up ? n - 1 - i : i;
        if (!taken[y]![x]) m[y]![x] = bits[k++] === 1;
      }
  }
  const free = taken.map((row) => row.map((t) => !t));
  const tries = MASKS.map((masked, i) => {
    format(i);
    return m.map((row, y) => row.map((on, x) => (free[y]![x] && masked(x, y) ? !on : on)));
  });
  const scores = tries.map(penalty);
  return tries[scores.indexOf(Math.min(...scores))]!;
}
