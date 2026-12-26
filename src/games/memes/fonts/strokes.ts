/** Turns a few points of a pen's way into a smooth stroke with a body. Heights go up from the line the letters stand on, 100 units are one size. */

/** The edge of a shape: x and y in turn. Soft ones are bent between their points. */
export interface Contour {
  p: number[];
  soft: boolean;
}
export type Dot = readonly [x: number, y: number];
/** One stroke of a letter, in pieces that are smooth in themselves: the pen changes its way sharply between them. */
export interface Stroke {
  pieces: Dot[][];
  /** Its beginning and its end lie inside another stroke. There they are thin, so that no bump sticks out. */
  thin: [boolean, boolean];
}

/** 'x,y x,y! x,y; x,y …': strokes are divided by ;, a point with ! is a corner, one with ~ lies inside another stroke. A single point is a dot. */
export function readStrokes(text: string): Stroke[] {
  return text.split(';').map((part) => {
    const pieces: Dot[][] = [[]];
    const words = part.trim().split(/\s+/);
    for (const word of words) {
      const [x, y] = word.replace(/[!~]/, '').split(',').map(Number);
      const dot: Dot = [x!, y!];
      pieces.at(-1)!.push(dot);
      if (word.endsWith('!')) pieces.push([dot]);
    }
    return { pieces: pieces.filter((p, i) => p.length > 1 || !i), thin: [words[0]!.endsWith('~'), words.at(-1)!.endsWith('~')] };
  });
}

/** Solves a small system of equations in place. */
function solve(m: number[][]): number[] {
  const n = m.length;
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(m[j]![i]!) > Math.abs(m[best]![i]!)) best = j;
    [m[i], m[best]] = [m[best]!, m[i]!];
    const row = m[i]!;
    for (let j = i + 1; j < n; j++) {
      const k = m[j]![i]! / row[i]!;
      if (k) for (let c = i; c <= n; c++) m[j]![c]! -= k * row[c]!;
    }
  }
  const out = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let v = m[i]![n]!;
    for (let j = i + 1; j < n; j++) v -= m[i]![j]! * out[j]!;
    out[i] = v / m[i]![i]!;
  }
  return out;
}

const bend = (v: number): number => Math.atan2(Math.sin(v), Math.cos(v));
/** How far the handles of a curve reach that leaves at angle a and arrives at angle b. After J. D. Hobby, "Smooth, easy to compute interpolating splines". */
const reach = (a: number, b: number): number =>
  (2 + Math.SQRT2 * (Math.sin(a) - Math.sin(b) / 16) * (Math.sin(b) - Math.sin(a) / 16) * (Math.cos(a) - Math.cos(b))) / (3 * (1 + ((Math.sqrt(5) - 1) / 2) * Math.cos(a) + ((3 - Math.sqrt(5)) / 2) * Math.cos(b)));

/** Points along the roundest curve through the given ones, about `step` apart. */
export function curve(z: readonly Dot[], step = 2.5): Dot[] {
  const n = z.length - 1;
  // The way between two points is straight. A few points on it let the pen change its pressure.
  if (n < 2) return n < 1 ? [...z] : [0, 0.25, 0.5, 0.75, 1].map((k): Dot => [z[0]![0] + (z[1]![0] - z[0]![0]) * k, z[0]![1] + (z[1]![1] - z[0]![1]) * k]);
  const d = z.slice(1).map((b, i) => Math.hypot(b[0] - z[i]![0], b[1] - z[i]![1]) || 1e-6);
  const way = z.slice(1).map((b, i) => Math.atan2(b[1] - z[i]![1], b[0] - z[i]![0]));
  const turn = z.map((_, i) => (i > 0 && i < n ? bend(way[i]! - way[i - 1]!) : 0));
  const m = z.map((_, i) => {
    const row = new Array<number>(n + 2).fill(0);
    if (i === 0) [row[0], row[1], row[n + 1]] = [1, 1, -turn[1]!];
    else if (i === n) [row[n - 1], row[n]] = [1, 1];
    else {
      const [a, b] = [1 / d[i - 1]!, 1 / d[i]!];
      [row[i - 1], row[i], row[i + 1], row[n + 1]] = [a, 2 * (a + b), b, -2 * turn[i]! * a - turn[i + 1]! * b];
    }
    return row;
  });
  const out = solve(m);
  const dots: Dot[] = [z[0]!];
  for (let i = 0; i < n; i++) {
    const [a, b] = [z[i]!, z[i + 1]!];
    const [t, f] = [out[i]!, -turn[i + 1]! - out[i + 1]!];
    const [r, s] = [reach(t, f) * d[i]!, reach(f, t) * d[i]!];
    const c: Dot = [a[0] + Math.cos(way[i]! + t) * r, a[1] + Math.sin(way[i]! + t) * r];
    const e: Dot = [b[0] - Math.cos(way[i]! - f) * s, b[1] - Math.sin(way[i]! - f) * s];
    const steps = Math.max(1, Math.min(24, Math.round((Math.abs(t) + Math.abs(f) < 0.02 ? 0.25 : 1) * (d[i]! / step + (Math.abs(t) + Math.abs(f)) * 2))));
    for (let k = 1; k <= steps; k++) {
      const [u, v] = [k / steps, 1 - k / steps];
      dots.push([0, 1].map((q) => v * v * v * a[q]! + 3 * v * v * u * c[q]! + 3 * v * u * u * e[q]! + u * u * u * b[q]!) as unknown as Dot);
    }
  }
  return dots;
}

/** Half the width of the pen at a place of the stroke: how far along, 0..1, and which way it goes. */
export type Nib = (k: number, angle: number, at: Dot) => number;

/** The body of a stroke: both of its sides and round ends. */
export function body(way: readonly Dot[], nib: Nib): Contour {
  const n = way.length;
  const [left, right]: number[][] = [[], []];
  let [first, last] = [0, 0];
  if (n === 1) {
    const r = nib(0, 0, way[0]!);
    const p: number[] = [];
    for (let i = 0; i < 12; i++) p.push(way[0]![0] + Math.cos((i / 6) * Math.PI) * r * 1.03, way[0]![1] - Math.sin((i / 6) * Math.PI) * r * 1.03);
    return { p, soft: true };
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = [way[Math.max(0, i - 1)]!, way[Math.min(n - 1, i + 1)]!];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const r = nib(i / (n - 1), angle, way[i]!);
    const [x, y] = [-Math.sin(angle) * r, Math.cos(angle) * r];
    left!.push(way[i]![0] + x, way[i]![1] + y);
    right!.unshift(way[i]![0] - x, way[i]![1] - y);
    if (!i) first = angle;
    last = angle;
  }
  const cap = (at: Dot, r: number, from: number): number[] => [0.17, 0.33, 0.5, 0.67, 0.83].flatMap((k) => [at[0] + Math.cos(from - k * Math.PI) * r, at[1] + Math.sin(from - k * Math.PI) * r]);
  return {
    p: [...left!, ...cap(way[n - 1]!, nib(1, last, way[n - 1]!), last + Math.PI / 2), ...right!, ...cap(way[0]!, nib(0, first, way[0]!), first - Math.PI / 2)],
    soft: true,
  };
}

/** Always the same number, 0..1, for the same place. */
export function chance(n: number, seed = 1): number {
  const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}
