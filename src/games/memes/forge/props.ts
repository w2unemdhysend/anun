import type { Pen } from '../letters';
import { chance, clamp01, easeOut, heat, lay, mix, span, type Scene } from './kit';
import { block, eyeOn, INK, loft, mul, paint, picture, place, see, size, toWorld, turn, type Eye, type Glow, type M, type Matter, type Solid, type V } from './solid';

/** What the ways of forging share: where the stand is, what things are made of, hot metal, sparks and steam. */

/* ------------------------------------------------------------ time */

export type Ease = (k: number) => number;
/** Speeds up like something that falls. */
export const drop: Ease = (k) => k * k;
/** Slows down like something that was thrown up. */
export const rise: Ease = (k) => 1 - (1 - k) ** 2;
/** Heavy things start and stop softly. */
export const glide: Ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);
/** What a blow leaves behind: it swings around zero and dies away. */
export const ringing = (k: number, turns = 2.5): number => (k <= 0 || k >= 1 ? 0 : Math.exp(-4.5 * k) * Math.sin(k * turns * Math.PI * 2) * (1 - k));
/** A value that goes from key to key. The third place says how it gets there. */
export const track = (p: number, ...keys: readonly (readonly [at: number, value: number, ease?: Ease])[]): number => {
  let last = keys[0]!;
  for (const key of keys) {
    if (p < key[0]) return key === last ? key[1] : mix(last[1], key[1], (key[2] ?? glide)(span(p, last[0], key[0])));
    last = key;
  }
  return last[1];
};

/* ------------------------------------------------------------ the stand */

export interface Stand {
  e: Eye;
  /** The finished picture in units. A square one is 100 by 100. */
  W: number;
  H: number;
  /** Where the picture stands at the end, facing us. Its middle is zero, it looks along z. */
  home: M;
}
/**
 * The eye on the place where the meme is going to stand: zero is the middle of its lower edge, on the table. `side`, `up` and `down`
 * are the units that have to be seen around it; on a small stage everything is smaller instead of cut off.
 */
export function standOf(s: Scene, { side = 84, up = 140, down = 22 }: { side?: number; up?: number; down?: number } = {}): Stand {
  const { rest, w, h } = s;
  const u = Math.min(Math.sqrt(rest.w * rest.h) / 100, w / 2 / side, h / (up + down));
  const e = eyeOn({ x: rest.x + rest.w / 2, y: Math.min(rest.y + rest.h, h - down * u), u });
  const d = (rest.y + rest.h / 2 - e.y) / u;
  return { e, W: rest.w / u, H: rest.h / u, home: mul(place(0, d * Math.cos(e.tilt), d * Math.sin(e.tilt)), turn('x', -e.tilt)) };
}
/** A sheet between two places: where its middle is, how far it leans back (0 upright, 1 flat on the table), its turn and its size. */
export interface Pose {
  at: V;
  lean: number;
  turn?: number;
  k?: number;
}
export const pose = ({ at, lean, turn: t = 0, k = 1 }: Pose): M => mul(place(...at), turn('x', (-lean * Math.PI) / 2), turn('z', t), size(k));
/** On its way home from there. `lift` is how high the way arches, in units. */
export function homeward({ e, home }: Stand, from: Pose, k: number, lift = 0): M {
  const arch = Math.sin(k * Math.PI) * lift;
  return pose({
    at: [mix(from.at[0], home[3]!, k), mix(from.at[1], home[7]!, k) - arch, mix(from.at[2], home[11]!, k)],
    lean: mix(from.lean, (e.tilt * 2) / Math.PI, k),
    turn: mix(from.turn ?? 0, 0, k),
    k: (from.k ?? 1) ** (1 - k),
  });
}

/* ------------------------------------------------------------ coming and going */

const onPage = (e: Eye, v: V): [number, number] => {
  const [x, y] = see(e, v);
  return [x, y];
};
/** An opening in the table. `rim` is its outline there, `open` how far it is open. */
export function hollow(g: Pen, e: Eye, rim: readonly V[], open: number): void {
  if (open <= 0) return;
  const mid = rim.reduce((sum, v) => sum + v[2] / rim.length, 0);
  const hole = (y: number): void => {
    g.beginPath();
    for (const [x, , z] of rim) g.lineTo(...onPage(e, [x * mix(0.8, 1, open), y, mid + (z - mid) * open]));
    g.closePath();
  };
  g.save();
  hole(0);
  g.fillStyle = '#48202b';
  g.fill();
  g.save();
  g.clip();
  hole(11);
  g.fillStyle = INK;
  g.fill();
  g.restore();
  g.restore();
}
/** From here on nothing is seen that is behind the front edge of such an opening, which means below the table. */
export function brink(g: Pen, e: Eye, rim: readonly V[]): void {
  // Its lower edge as it is seen, from the left end to the right one.
  const front: [number, number][] = [];
  for (const q of rim.map((v) => onPage(e, v)).sort((a, b) => a[0] - b[0])) {
    for (let [a, b] = [front.at(-2), front.at(-1)]; a && b && (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) >= 0; [a, b] = [front.at(-2), front.at(-1)]) front.pop();
    front.push(q);
  }
  const [a, b] = [front[0]!, front.at(-1)!];
  g.beginPath();
  g.moveTo(a[0] - 9999, a[1]);
  for (const [x, y] of front) g.lineTo(x, y);
  g.lineTo(b[0] + 9999, b[1]);
  g.lineTo(b[0] + 9999, -9999);
  g.lineTo(a[0] - 9999, -9999);
  g.clip();
}
/** A machine comes and goes through an opening. `sunk` says how far it is down, 1 is all the way: then only the opening is left. */
export function pit(g: Pen, e: Eye, rim: readonly V[], open: number, sunk: number, draw: () => void): void {
  hollow(g, e, rim, open);
  if (sunk >= 1) return;
  g.save();
  if (open > 0) brink(g, e, rim);
  draw();
  g.restore();
}
/** It is up at `up`, and goes down again between `from` and `to`: how far it is down, and how far the table is open for it. */
export const trapdoor = (p: number, up: number, from: number, to: number): { sunk: number; open: number } => ({
  sunk: 1 - easeOut(span(p, 0.012, up)) + drop(span(p, from, to)),
  open: span(p, 0, 0.02) * (1 - span(p, up, up + 0.03)) + glide(span(p, from - 0.02, from)) * (1 - glide(span(p, to - 0.004, to + 0.035))),
});
/** A rectangle on the table, `a` and `b` to each side of its middle, the way `m` stands there. `cut` takes its corners off. */
export const rectOn = (m: M, a: number, b: number, [x, z]: readonly [number, number] = [0, 0], cut = 0): V[] =>
  ([[-a + cut, -b], [a - cut, -b], [a, -b + cut], [a, b - cut], [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut]] as const)
    .filter((_, i) => cut || i === 0 || i % 2)
    .slice(0, cut ? 8 : 4)
    .map(([u, v]) => toWorld(m, [x + u, 0, z + v]));
/** Turns a sheet around the upright through its own middle. */
export const swivel = (m: M, a: number): M => mul(place(m[3]!, m[7]!, m[11]!), turn('y', a), place(-m[3]!, -m[7]!, -m[11]!), m);
/** Lets everything that has been painted so far shine through as one. Parts that are painted half clear would be seen through each other. */
export function fade({ g, w, h }: Scene, alpha: number): void {
  if (alpha >= 1) return;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = rgb([0, 0, 0], 1 - alpha);
  g.fillRect(0, 0, w, h);
  g.restore();
}

/* ------------------------------------------------------------ what things are made of */

export type Rgb = readonly [number, number, number];
export const rgb = (c: Rgb, a = 1): string => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(' ')} / ${a})`;
export const between = (a: Rgb, b: Rgb, k: number): Rgb => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** From the side that no light reaches to the edge that flashes. Shadows lean towards wine, lights towards fire, like the table's. */
export const matter = (...stops: readonly Rgb[]): Matter => (shade, warm) => {
  const v = clamp01(shade) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(v));
  const c = between(stops[i]!, stops[i + 1]!, v - i);
  // Dark things throw back less of the fire's light than bright ones.
  const l = clamp01(warm) * (0.35 + shade * 0.65);
  return rgb([c[0] + 170 * l, c[1] + 62 * l, c[2] - 6 * l]);
};
export const IRON = matter([24, 13, 21], [46, 34, 45], [76, 61, 74], [112, 94, 106], [206, 186, 184]);
export const STEEL = matter([44, 32, 46], [78, 65, 80], [120, 106, 118], [166, 151, 157], [255, 244, 232]);
export const BRASS = matter([84, 38, 14], [142, 80, 22], [203, 134, 38], [243, 187, 80], [255, 238, 176]);
export const WOOD = matter([42, 17, 14], [78, 37, 20], [120, 66, 31], [164, 101, 49], [226, 170, 102]);
export const PALEWOOD = matter([112, 62, 34], [160, 100, 52], [208, 148, 86], [236, 188, 124], [255, 226, 174]);
export const RED = matter([104, 8, 26], [166, 14, 32], [222, 34, 44], [246, 84, 70], [255, 176, 150]);
export const YELLOW = matter([140, 78, 0], [208, 140, 0], [250, 196, 20], [255, 220, 84], [255, 246, 190]);
export const BRICK = matter([62, 20, 20], [108, 38, 30], [156, 62, 42], [198, 94, 62], [240, 154, 108]);
export const STONE = matter([38, 34, 52], [66, 62, 84], [100, 96, 118], [142, 138, 154], [204, 200, 206]);
export const PAPER = matter([146, 112, 88], [196, 164, 130], [232, 208, 174], [250, 234, 206], [255, 250, 236]);
export const SOOT = matter([16, 8, 14], [28, 18, 25], [44, 32, 40], [66, 50, 58], [110, 90, 94]);
/** Metal that glows by itself, `k` as hot as in heat(). Its sides are a little darker than its face, and that is all the shade it has. */
export const hotMatter = (k: number): Matter => (shade) => heat(k + (shade - 0.6) * 0.62);

/* ------------------------------------------------------------ hot metal with the picture in it */

/** A line on the page that divides hot from cold: at `a` it is as warm as `low`, cold unless told otherwise, at `b` as hot as told. */
export type Front = readonly [a: readonly [number, number], b: readonly [number, number], low?: number];
/**
 * Makes what lies in the current path as hot as `k`. The picture stays in it: first it takes the colour of the metal, then it begins
 * to shine, and only nearly white metal hides it.
 */
export const ignite = (g: Pen, k: number, front?: Front): void => {
  if (k <= 0.004) return;
  const coat = (mode: GlobalCompositeOperation, tint: (k: number) => string): void => {
    g.globalCompositeOperation = mode;
    if (front) {
      const f = g.createLinearGradient(...front[0], ...front[1]);
      const low = front[2] ?? 0;
      for (const at of [0, 0.25, 0.5, 0.75, 1]) f.addColorStop(at, tint(mix(low, k, at * at * (3 - 2 * at))));
      g.fillStyle = f;
    } else g.fillStyle = tint(k);
    g.fill();
  };
  g.save();
  coat('multiply', (q) => rgb([255, mix(255, 112, Math.min(1, q * 1.9)), mix(255, 46, Math.min(1, q * 1.9))]));
  coat('lighter', (q) => rgb([205 * q ** 0.8, 74 * q ** 1.5, 10 * q * q]));
  if (k > 0.62) coat('source-over', (q) => rgb([255, 226, 150], span(q, 0.62, 1.05) * 0.95));
  g.restore();
};
/** The front of the cold as it runs over a picture from its upper left corner, `k` from 0 to 1. Behind it are the plain colours. */
export const chill = (x: number, y: number, w: number, h: number, k: number): Front => {
  const at = (t: number): readonly [number, number] => [x + t * w, y + t * h];
  return [at(k * 1.75 - 0.75), at(k * 1.75)];
};
const PLATE = block(1, 1, 1);
export interface Slab {
  /** How thick it is behind the picture, in units. */
  thick: number;
  /** 0..1 as in heat(). At zero it is cold. */
  hot: number;
  /** How far the cold has run over it. */
  cold?: number;
  /** What it is made of when it is cold. */
  of?: Matter;
  glow?: Glow | undefined;
}
/** A plate with the meme on its front, `W` by `H` units, wherever `m` has it. */
export function slab(s: Scene, e: Eye, m: M, W: number, H: number, { thick, hot, cold = 0, of = IRON, glow }: Slab): void {
  const { g, meme } = s;
  const warm = hot * (1 - cold);
  if (thick > 0.05) {
    const edge: Matter = warm > 0.02 ? (shade, l) => (warm > 0.3 ? hotMatter(warm * 0.92)(shade, l) : of(shade, warm * 1.6 + l)) : of;
    paint(g, e, [{ body: PLATE, m: mul(m, place(0, 0, -thick / 2), size(W, H, thick)), of: edge }], { glow, ink: 0.9 });
  }
  g.save();
  if (picture(g, e, m, meme, W, H) && warm > 0) {
    const at = ([[-W / 2, -H / 2, 0], [W / 2, -H / 2, 0], [W / 2, H / 2, 0], [-W / 2, H / 2, 0]] as const).map((p) => see(e, [m[0]! * p[0] + m[1]! * p[1] + m[3]!, m[4]! * p[0] + m[5]! * p[1] + m[7]!, m[8]! * p[0] + m[9]! * p[1] + m[11]!]));
    const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    ignite(g, hot, cold > 0 ? chill(x, y, Math.max(...xs) - x, Math.max(...ys) - y, cold) : undefined);
  }
  g.restore();
}
/** A plate on its way home. Its thickness and its ink fade before it is there, so nothing jumps when only the picture is left. */
export function landing(s: Scene, e: Eye, m: M, W: number, H: number, look: Slab, go: number): void {
  const edge = 1 - span(go, 0.8, 0.985);
  if (edge > 0) {
    s.g.save();
    s.g.globalAlpha *= edge;
    slab(s, e, m, W, H, look);
    s.g.restore();
  }
  if (edge < 1) slab(s, e, m, W, H, { ...look, thick: 0 });
}
/** The meme in its place at the end, while the last heat leaves it. */
export function finish(s: Scene, hot: number, cold: number): void {
  const { g, rest } = s;
  lay(s);
  if (cold >= 1) return;
  g.beginPath();
  g.rect(rest.x, rest.y, rest.w, rest.h);
  ignite(g, hot, chill(rest.x, rest.y, rest.w, rest.h, cold));
}

/** A lump of metal lying on its back, one unit wide and deep, with a dented top at z = 0. `rough` 1 is fresh from the fire, 0 is flat, `soft` says how round its corners are. */
export function lump(thick: number, rough: number, seed = 3, soft = 0.34): Solid {
  const n = 4;
  const at = (i: number, j: number, z: number, wide = 1): V => {
    const [u, v] = [i / n - 0.5, j / n - 0.5];
    // Its corners are round as long as nobody has hit it.
    const round = 1 - rough * soft * (Math.abs(u) * 2 * Math.abs(v) * 2) ** 2;
    return [u * round * wide, v * round * wide, z];
  };
  const inner = (i: number, j: number): boolean => i > 0 && j > 0 && i < n && j < n;
  const points: V[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) points.push(at(i, j, inner(i, j) ? (chance(i * 7 + j, seed) - 0.4) * rough * thick * 0.34 : -rough * thick * (0.1 + chance(i * 5 + j, seed + 2) * 0.16)));
  const m = n + 1;
  const faces: { at: number[]; mat: number }[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i];
      if ((i + j) % 2) faces.push({ at: [a, b, c], mat: 0 }, { at: [a, c, d], mat: 0 });
      else faces.push({ at: [a, b, d], mat: 0 }, { at: [b, c, d], mat: 0 });
    }
  const rim: number[] = [];
  for (let i = 0; i < n; i++) rim.push(i);
  for (let j = 0; j < n; j++) rim.push(j * m + n);
  for (let i = n; i > 0; i--) rim.push(n * m + i);
  for (let j = n; j > 0; j--) rim.push(j * m);
  const low = rim.map((i) => points.push([points[i]![0] * (1 - rough * 0.05), points[i]![1] * (1 - rough * 0.05), -thick]) - 1);
  rim.forEach((a, i) => {
    const j = (i + 1) % rim.length;
    faces.push({ at: [rim[j]!, a, low[i]!, low[j]!], mat: 1 });
  });
  faces.push({ at: [...low].reverse(), mat: 1 });
  return { points, faces };
}

/* ------------------------------------------------------------ fire, sparks and steam */

/** From its edge to its heart. */
export const FIRE = ['#b3201a', '#f0521a', '#ff9a24', '#ffd75a', '#fff3c4'] as const;
export type Spot = readonly [number, number];
/** A place along a fire, 0 where it begins and 1 at its tip, and so many units to the side. */
export type Stream = (k: number, off: number) => Spot;
export interface Fire {
  /** Half its width along the way, in units. */
  wide: (k: number) => number;
  tongues: number;
  /** How far the tongues have moved: 1 is one tongue further. */
  time: number;
  /** How far a tongue stands out, 0..1 of the width, and how far it leans along the fire. */
  out: number;
  lean: number;
}
/** A flat drawn fire that stands somewhere in the room: one body, and its sides are large tongues that move along it. */
export function flame(g: Pen, at: Stream, { wide, tongues, time, out, lean }: Fire, color: string, size = 1): void {
  const curve = (c: Spot, e: Spot): void => g.quadraticCurveTo(c[0], c[1], e[0], e[1]);
  const w = (k: number): number => wide(clamp01(k)) * size;
  const ends = (shift: number): number[] => {
    const f = (((time + shift) % 1) + 1) % 1;
    return Array.from({ length: tongues + 1 }, (_, j) => (j + f) / tongues).filter((k) => k > 0.04 && k < 0.93);
  };
  // Tongues are not all as long as each other, and keep their length while they move.
  const long = (k: number, shift: number): number => out * (0.65 + 0.7 * chance(Math.round(k * tongues - time - shift), 3 + shift * 8));
  g.beginPath();
  g.moveTo(...at(0, w(0)));
  let a = 0;
  for (const b of ends(0)) {
    const m = mix(a, b, 0.6);
    curve(at(m, w(m) * 1.06), at(b + lean, w(b) * (1 + long(b, 0))));
    curve(at(b + lean * 0.15, w(b) * (1 + long(b, 0) * 0.25)), at(b, w(b) * 0.8));
    a = b;
  }
  curve(at(mix(a, 1, 0.6), w(mix(a, 1, 0.5)) * 0.9), at(1 + lean * 0.5, 0));
  const low = ends(0.5).reverse();
  low.forEach((b, i) => {
    const m = mix(b, i ? low[i - 1]! : 1, 0.45);
    curve(at(m, -w(m)), at(b, -w(b) * 0.8));
    curve(at(b + lean * 0.15, -w(b) * (1 + long(b, 0.5) * 0.25)), at(b + lean, -w(b) * (1 + long(b, 0.5))));
  });
  curve(at((low.at(-1) ?? 1) * 0.5, -w(0.2) * 1.06), at(0, -w(0)));
  curve(at(-0.03, 0), at(0, w(0)));
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

/** Warm air around hot metal. It fades to nothing and not to black, so it works on any page. */
export function halo(g: Pen, e: Eye, at: V, rx: number, ry: number, alpha: number, c: Rgb = [255, 120, 36]): void {
  if (alpha <= 0) return;
  const [x, y, , k] = see(e, at);
  g.save();
  g.translate(x, y);
  g.scale(rx * k, ry * k);
  const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  f.addColorStop(0, rgb(c, alpha));
  f.addColorStop(0.45, rgb(c, alpha * 0.36));
  f.addColorStop(1, rgb(c, 0));
  g.fillStyle = f;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}
export interface Spray {
  n: number;
  /** How far they fly, in units. */
  reach: number;
  seed: number;
  /** How much of it goes up, 0 along the table, 1 straight up. */
  up?: number;
  /** Drops of water, or anything else, instead of sparks. */
  colors?: readonly string[];
  size?: number;
  /** Where they fall to, y in units. They jump once more from there. */
  floor?: number;
}
/** Sparks from one point, in all directions around it. Those that come towards us are larger. `k` 0 at the blow, 1 when all are out. */
export function spray(s: Scene, e: Eye, from: V, k: number, { n, reach, seed, up = 0.55, colors, size: thick = 1, floor = 0 }: Spray): void {
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < (s.calm ? n / 2 : n); i++) {
    const q = k / (0.35 + chance(i, seed) ** 2 * 0.65);
    if (q >= 1) continue;
    const a = Math.PI * 2 * chance(i, seed + 7);
    const v = reach * (0.3 + chance(i, seed + 3) ** 1.5 * 0.9);
    const lift = up * (0.4 + chance(i, seed + 5) * 0.9);
    const at = (z: number): V => {
      const y = from[1] - v * lift * 2.4 * z + reach * 2.6 * z * z;
      return [from[0] + Math.cos(a) * v * rise(z), y > floor ? floor - (y - floor) * 0.35 : y, from[2] + Math.sin(a) * v * rise(z) * 0.9];
    };
    const [ax, ay] = see(e, at(Math.max(0, q - 0.13 * (1 - q * 0.5))));
    const [bx, by, , f] = see(e, at(q));
    const long = Math.hypot(bx - ax, by - ay) || 1;
    const half = Math.max(0.5, 1.5 * thick * f * (0.5 + chance(i, seed + 6)) * (1 - q ** 3));
    const [tx, ty] = [((bx - ax) / long) * half, ((by - ay) / long) * half];
    const g = s.g;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx + ty, by - tx);
    g.lineTo(bx + tx, by + ty);
    g.lineTo(bx - ty, by + tx);
    g.closePath();
    g.fillStyle = colors ? colors[i % colors.length]! : heat(1 - q * 0.5);
    g.fill();
  }
}
/** The star of a hard blow, for a few frames only. It lies on the surface that was hit. */
export function burst(s: Scene, e: Eye, at: V, r: number, k: number, seed = 1): void {
  if (s.calm || k <= 0 || k >= 1) return;
  const { g } = s;
  g.beginPath();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const q = r * (i % 2 ? 0.26 : 0.55 + chance(i, seed) * 0.6) * mix(0.55, 1, rise(k)) * (1 - k * k * 0.5);
    const [x, y] = see(e, [at[0] + Math.cos(a) * q, at[1] - (i % 2 ? 0 : q * 0.18), at[2] + Math.sin(a) * q]);
    g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = rgb([255, 236, 176], 0.95);
  g.fill();
}
/** One puff: a big ball with smaller ones leaning on it. */
export type Puff = readonly [at: V, r: number];
export const puff = (at: V, r: number, seed: number): Puff[] => [
  [at, r],
  ...[0, 1, 2, 3].map((i): Puff => {
    const a = (i / 4 + chance(i, seed) * 0.2) * Math.PI * 2;
    return [[at[0] + Math.cos(a) * r * 0.86, at[1] + Math.sin(a) * r * 0.5, at[2] + Math.sin(a) * r * 0.5], r * (0.42 + chance(i, seed + 4) * 0.34)];
  }),
];
/** Steam as cartoons draw it: balls that swell and shrink, in three tones, with the light from the upper left. */
export function cloud(g: Pen, e: Eye, puffs: readonly Puff[], { warm = 0, alpha = 1 }: { warm?: number; alpha?: number } = {}): void {
  if (alpha <= 0) return;
  const seen = puffs.map(([at, r]) => [...see(e, at), r] as const).filter((p) => p[4] > 0.2);
  const coat = (fill: string, dx: number, dy: number, q: number): void => {
    g.beginPath();
    for (const [x, y, , k, r] of seen) {
      g.moveTo(x + (dx + q) * r * k, y + dy * r * k);
      g.arc(x + dx * r * k, y + dy * r * k, r * k * q, 0, Math.PI * 2);
    }
    g.fillStyle = fill;
    g.fill();
  };
  g.save();
  g.globalAlpha *= alpha;
  coat(rgb(between([164, 142, 152], [214, 112, 70], warm)), 0, 0, 1);
  coat(rgb(between([220, 204, 204], [255, 186, 124], warm)), -0.09, -0.13, 0.84);
  coat(rgb(between([255, 250, 240], [255, 234, 194], warm)), -0.17, -0.25, 0.58);
  g.restore();
}

/* ------------------------------------------------------------ tools */

const oct = (y: number, r: number, c: number): V[] => ([[-r + c, -r], [r - c, -r], [r, -r + c], [r, r - c], [r - c, r], [-r + c, r], [-r, r - c], [-r, -r + c]] as const).map(([x, z]) => [x, y, z]);
const HEAD = loft([oct(0, 13, 5), oct(-2, 15.5, 5.5), oct(-13, 15.5, 5.5), oct(-18, 11, 4)], { mats: [0, 1, 0, 0, 0] });
const WAIST = loft([oct(-18, 11, 4), oct(-19, 11.8, 4), oct(-33, 11.8, 4), oct(-34, 11, 4)]);
const POLL = loft([oct(-34, 11, 4), oct(-39, 14.5, 5.5), oct(-49, 14.5, 5.5), oct(-52, 12, 5)]);
/** An oval grip along x: thin behind the head, thick where the hand is. */
const grip = (x: number, h: number, d: number): V[] => Array.from({ length: 8 }, (_, i) => [x, -26 + Math.sin(((i + 0.5) / 8) * Math.PI * 2) * h, Math.cos(((i + 0.5) / 8) * Math.PI * 2) * d]);
const HANDLE = loft([grip(8, 5, 4), grip(40, 4.6, 3.6), grip(120, 6, 4.6), grip(210, 7.6, 6), grip(222, 6, 4.6)]);
const EYE = loft([grip(-15, 4.4, 3.4), grip(-8, 4.8, 3.8)], { mats: [0] });
/** The sledgehammer. Zero is the middle of its striking face, which looks down; the handle goes to the right. */
export const hammer = (g: Pen, e: Eye, m: M, glow?: Glow): void =>
  paint(g, e, [{ body: HANDLE, m, of: WOOD }, { body: EYE, m, of: PALEWOOD }, { body: POLL, m, of: STEEL }, { body: WAIST, m, of: RED }, { body: HEAD, m, of: STEEL }], { glow });
