import type { Contour } from './strokes';

/** A drawn letter. Its left edge is wherever its shape begins: letters are set by the white between them. */
export interface Glyph {
  shape: Contour[];
  /** What lies on the shape: light and dark edges, rivets. tone: -1 black … 1 white. */
  detail?: { tone: number; shape: Contour[] }[];
}

/** One of the game's own typefaces. */
export interface Face {
  /** Distance between lines, in sizes. */
  line: number;
  space: number;
  /** The white between two straight stems, and the least there may be anywhere. */
  gap: number;
  least: number;
  /** null: this typeface does not have it. `at` is its place in the line. */
  glyph(ch: string, at: number): Glyph | null;
  /** Sets two neighbours by a rule of its own instead of by the white between them. */
  pair?(a: Glyph, b: Glyph): number;
  /** How far a letter dances off the line. */
  drift?(at: number): number;
}

/** A line of text in the units of the letters: 100 are one size, up is minus. It begins at 0 and stands on 0. */
export interface Ink {
  shape: Contour[];
  detail: { tone: number; shape: Contour[] }[];
  /** Characters the typeface does not have, for one that does. */
  rest: { s: string; x: number }[];
  /** Its width, and how far it reaches above and below the line. */
  w: number;
  up: number;
  down: number;
}

/** Heights at which the sides of letters are felt. */
const STEP = 3;
const FROM = -27;
const ROWS = 46;
interface Sides {
  left: number[];
  right: number[];
  min: number;
  max: number;
  low: number;
  high: number;
}
const felt = new WeakMap<Glyph, Sides>();
function sidesOf(g: Glyph): Sides {
  const known = felt.get(g);
  if (known) return known;
  const s: Sides = { left: new Array<number>(ROWS).fill(Infinity), right: new Array<number>(ROWS).fill(-Infinity), min: Infinity, max: -Infinity, low: Infinity, high: -Infinity };
  for (const { p } of g.shape)
    for (let i = 0; i < p.length; i += 2) {
      const [x, y, x2, y2] = [p[i]!, p[i + 1]!, p[(i + 2) % p.length]!, p[(i + 3) % p.length]!];
      [s.min, s.max, s.low, s.high] = [Math.min(s.min, x), Math.max(s.max, x), Math.min(s.low, y), Math.max(s.high, y)];
      const [a, b] = [Math.ceil((Math.min(y, y2) - FROM) / STEP), Math.floor((Math.max(y, y2) - FROM) / STEP)];
      for (let r = Math.max(0, a); r <= Math.min(ROWS - 1, b); r++) {
        const at = y === y2 ? x : x + ((x2 - x) * (FROM + r * STEP - y)) / (y2 - y);
        s.left[r] = Math.min(s.left[r]!, at);
        s.right[r] = Math.max(s.right[r]!, at);
      }
    }
  felt.set(g, s);
  return s;
}

/** Deeper hollows than this do not count as white between letters, or an L would swallow its neighbour. */
const DEEP = 17;

/** How far right of a the letter b has to stand, so that the white between them looks the same as everywhere. */
export function apart(face: Pick<Face, 'gap' | 'least'>, a: Glyph, b: Glyph): number {
  const [p, q] = [sidesOf(a), sidesOf(b)];
  const plain = p.max - q.min + face.gap;
  const [low, high] = [Math.max(p.low, q.low), Math.min(p.high, q.high)];
  const rows: number[] = [];
  let nearest = Infinity;
  for (let r = 0; r < ROWS; r++) {
    const y = FROM + r * STEP;
    // A neighbour one step higher or lower is still a neighbour.
    for (const o of [-1, 0, 1]) nearest = Math.min(nearest, (q.left[r + o] ?? Infinity) - p.right[r]!);
    if (y >= low && y <= high) rows.push(q.left[r]! - p.right[r]!);
  }
  if (rows.length < 2) return Math.max(plain - face.gap * 0.6, face.least - nearest);
  const white = (x: number): number => rows.reduce((sum, d) => sum + Math.min(DEEP + face.gap, Math.max(0, x + d)), 0) / rows.length;
  // Straight next to straight is `gap` apart. Everything else moves until it has nearly as much white, but not under its neighbour.
  let [from, to] = [plain - 22, plain];
  for (let i = 0; i < 14; i++) {
    const x = (from + to) / 2;
    if (white(x) < face.gap * 1.22) from = x;
    else to = x;
  }
  return Math.max(to, face.least - nearest);
}

const pairs = new WeakMap<Glyph, WeakMap<Glyph, number>>();
function apartOnce(face: Face, a: Glyph, b: Glyph): number {
  let mine = pairs.get(a);
  if (!mine) pairs.set(a, (mine = new WeakMap()));
  let x = mine.get(b);
  if (x === undefined) mine.set(b, (x = face.pair ? face.pair(a, b) : apart(face, a, b)));
  return x;
}

/** Characters as a reader sees them: marks, skin colours and joined pictures stay with what they belong to. */
export const charsOf = (s: string): string[] => s.match(/.(?:[\p{M}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]|(?<=\u200d).)*/gsu) ?? [];

const moved = (c: Contour, x: number, y: number): Contour => ({ soft: c.soft, p: c.p.map((v, i) => (i % 2 ? -(v + y) : v + x)) });

/** Sets a line. `measure` tells how wide the characters are that have to come from another typeface. */
export function inkOf(face: Face, s: string, measure: (s: string) => number): Ink {
  const ink: Ink = { shape: [], detail: [], rest: [], w: 0, up: 0, down: 0 };
  /** The letter before, where it stands, and where the pen is after it. */
  let last: Glyph | null = null;
  let x = 0;
  let pen = 0;
  charsOf(s).forEach((ch, at) => {
    const blank = /\s/.test(ch);
    const g = blank ? null : face.glyph(ch, at);
    if (g) {
      const { min, max, low, high } = sidesOf(g);
      x = last ? x + apartOnce(face, last, g) : pen - min;
      const y = face.drift?.(at) ?? 0;
      for (const c of g.shape) ink.shape.push(moved(c, x, y));
      for (const d of g.detail ?? []) {
        let layer = ink.detail.find((l) => l.tone === d.tone);
        if (!layer) ink.detail.push((layer = { tone: d.tone, shape: [] }));
        for (const c of d.shape) layer.shape.push(moved(c, x, y));
      }
      pen = x + max;
      ink.up = Math.max(ink.up, high + y);
      ink.down = Math.max(ink.down, -low - y);
    } else if (blank) pen += face.space;
    else {
      // Neighbours stay together, so that their own typeface can space them.
      const row = ink.rest.at(-1);
      if (row && !last && row.x + measure(row.s) === pen) row.s += ch;
      else ink.rest.push({ s: ch, x: pen + (last ? face.gap : 0) });
      const now = ink.rest.at(-1)!;
      pen = now.x + measure(now.s);
      ink.up = Math.max(ink.up, 74);
      ink.down = Math.max(ink.down, 12);
    }
    last = g;
  });
  ink.w = pen;
  return ink;
}
