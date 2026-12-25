/** How the ANUN! shout moves. Pure numbers: one letter is one unit high and one wide, the middle of the word is at zero. */

export const LOOKS = ['burst', 'deal', 'stomp', 'mosaic', 'neon', 'ribbon'] as const;
export type LookId = (typeof LOOKS)[number];

export const LETTERS = ['A', 'N', 'U', 'N', '!'] as const;
/** The middle of each letter. */
export const SLOTS = [-1.86, -0.8, 0.28, 1.36, 2.13] as const;

/** Seconds from the first movement until nothing is left. */
export const LAST: Record<LookId, number> = { burst: 1.9, deal: 2.45, stomp: 2.35, mosaic: 2.3, neon: 2.4, ribbon: 2.45 };
/** While the whole word stands still enough to be read. */
export const REST: Record<LookId, readonly [number, number]> = { burst: [0.6, 1.5], deal: [1.15, 1.9], stomp: [1.05, 1.7], mosaic: [0.95, 1.6], neon: [0.95, 1.85], ribbon: [1.05, 1.75] };
/** Width in letters that has to fit on the screen. */
export const WIDE: Record<LookId, number> = { burst: 4.9, deal: 5.7, stomp: 5.3, mosaic: 4.9, neon: 5.8, ribbon: 6.3 };

export interface Pose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
}

export const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
/** How much of a stretch of time has passed, from 0 to 1. */
export const part = (t: number, from: number, length: number): number => clamp01((t - from) / length);
export const smooth = (u: number): number => u * u * (3 - 2 * u);
export const easeOut = (u: number): number => 1 - (1 - u) ** 3;
/** Shoots past the mark and comes back. */
export const back = (u: number, c = 2.2): number => 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** The same "random" number for the same stone, on every screen. */
const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const still = (i: number): Pose => ({ x: SLOTS[i]!, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 });
const grown = (p: Pose, k: number): Pose => ((p.sx *= k), (p.sy *= k), (p.sz *= k), p);
/** How much of the word is left at its end. In Eye-Comfort every look goes like this. */
const leaving = (look: LookId, t: number, time = 0.35): number => 1 - smooth(part(t, LAST[look] - time, time));

/* ---------------------------------------------------------------- burst */

function burst(i: number, t: number, calm: boolean): Pose {
  const p = still(i);
  if (calm) {
    const u = smooth(part(t, 0.05 + i * 0.05, 0.45));
    p.y = (u - 1) * 0.3;
    return grown(p, u * leaving('burst', t));
  }
  const u = part(t, i * 0.05, 0.34);
  // Out of the middle, each to its place.
  p.x *= easeOut(u);
  p.y = Math.sin(t * 8 - i * 0.8) * 0.045 * u + (1 - u) * -0.5;
  p.rx = (1 - u) * -1.2;
  p.ry = Math.sin(t * 4.5 + i) * 0.13;
  p.rz = (1 - u) * (i % 2 ? 1 : -1) + (i - 2) * -0.035;
  const out = part(t, LAST.burst - 0.24, 0.24);
  p.x *= 1 + out * 0.4;
  return grown(p, back(u) * (1 + 0.45 * Math.sin(out * Math.PI * 0.6)) * (1 - out ** 3));
}
/** The star behind the word: how big, and how far turned. */
export function star(k: number, t: number, calm: boolean): { size: number; turn: number } {
  if (calm) return { size: smooth(part(t, k * 0.06, 0.5)) * leaving('burst', t), turn: k ? 0.1 : -0.06 };
  const out = part(t, LAST.burst - 0.22 + k * 0.02, 0.2);
  return { size: back(part(t, k * 0.04, 0.3)) * (1 + Math.sin(t * 12 + k * 2) * 0.022) * (1 - out ** 2), turn: (k % 2 ? -1 : 1) * t * 0.3 };
}
/** Chips that fly off with the bang. */
export const CHIPS = 18;
export function chip(k: number, t: number): Pose {
  const u = Math.max(0, t - 0.06);
  const way = (k / CHIPS) * Math.PI * 2 + hash(k) * 0.3;
  const far = (2.1 + hash(k + 40) * 1.5) * (1 - Math.exp(-u * 4.2));
  const size = 0.24 * (0.7 + hash(k + 7) * 0.6) * part(u, 0, 0.12) * (1 - part(u, 0.75, 0.55));
  return { x: Math.cos(way) * far * 1.55, y: Math.sin(way) * far - u * u * 0.9, z: 0.3 + hash(k + 3) * 0.8, rx: u * (4 + hash(k) * 5), ry: u * (3 + hash(k + 9) * 5), rz: way, sx: size, sy: size, sz: size };
}

/* ---------------------------------------------------------------- deal */

/** The middle of each card, and of the mark that stands beside them. */
const SEATS = [-2.0, -0.8, 0.4, 1.6, 2.6] as const;

function deal(i: number, t: number, calm: boolean): Pose {
  const p = still(i);
  const bang = i === 4;
  const from = i - 1.5;
  p.x = SEATS[i]!;
  p.y = bang ? 0 : -0.045 * from * from + 0.05;
  p.rz = bang ? -0.06 : -from * 0.06;
  if (bang) {
    const u = calm ? part(t, 0.72, 0.4) : part(t, 0.92, 0.26);
    const end = calm ? leaving('deal', t) : 1 - part(t, 1.9, 0.18);
    return grown(p, (calm ? smooth(u) : back(u, 3)) * end);
  }
  if (calm) {
    // They rise into the hand and turn over one after the other.
    const u = smooth(part(t, i * 0.08, 0.5));
    p.y += (u - 1) * 0.6;
    p.ry = Math.PI * (1 - smooth(part(t, 0.4 + i * 0.1, 0.42)));
    return grown(p, u * leaving('deal', t));
  }
  // Thrown from the dealer's hand, low on the right, spinning flat.
  const u = easeOut(part(t, i * 0.075, 0.34));
  const flip = part(t, 0.46 + i * 0.09, 0.3);
  // At the end they are swept together and squared up, and the packet drops away.
  const sweep = smooth(part(t, 1.9 + i * 0.03, 0.2));
  const drop = part(t, 2.14, 0.3) ** 2;
  p.x = mix(mix(3.4, p.x, u), 0, sweep);
  p.y = mix(mix(-3.3, p.y, u), 0, sweep) + Math.sin(flip * Math.PI) * 0.35 - drop * 4;
  p.z = mix(mix(1.6, 0, u) + Math.sin(flip * Math.PI) * 0.9, i * 0.05, sweep);
  p.rx = mix(-0.5, 0, u) + drop * 0.7;
  p.ry = Math.PI * (1 - smooth(flip));
  p.rz = mix(mix(4.6, p.rz, u), (i - 1.5) * 0.03, sweep) + Math.sin(t * 3 + i) * 0.012 * u;
  return grown(p, mix(0.0001, 1, part(t, i * 0.075, 0.08)));
}
/** How far the letter stands out of its card once that has turned over. */
export const raised = (i: number, t: number, calm: boolean): number =>
  // It sinks back when the next card slides over it. The last one lies on top and may keep it.
  calm ? smooth(part(t, 0.75 + i * 0.1, 0.3)) : back(part(t, 0.66 + i * 0.09, 0.26), 3.4) * (i < 3 ? 1 - part(t, 1.86 + i * 0.03, 0.1) : 1);

/* ---------------------------------------------------------------- stomp */

const FALL = 0.2;
/** When each letter comes down. The mark is the heaviest and takes its time. */
const HITS = [0.2, 0.33, 0.46, 0.59, 0.8] as const;
/** The board they come down on: how far it gives way, and how far it has tipped in the end. */
export function board(t: number, calm: boolean): { dip: number; tilt: number; size: number } {
  if (calm) return { dip: 0, tilt: 0, size: smooth(part(t, 0, 0.35)) * leaving('stomp', t) };
  const dip = HITS.reduce((sum, h, i) => (t < h ? sum : sum - (i === 4 ? 0.2 : 0.11) * Math.exp(-(t - h) * 8) * Math.sin(Math.min(1, (t - h) * 24) * 1.6) * Math.cos((t - h) * 20)), 0);
  const tilt = -0.62 * part(t, 1.75, 0.45) ** 2;
  return { dip: dip - 5 * part(t, 2.0, 0.35) ** 2, tilt, size: back(part(t, 0, 0.2)) };
}
function stomp(i: number, t: number, calm: boolean): Pose {
  const p = still(i);
  if (calm) {
    const u = smooth(part(t, 0.12 + i * 0.09, 0.42));
    p.y = (1 - u) * 0.5;
    return grown(p, u * leaving('stomp', t));
  }
  const hit = HITS[i]!;
  const fall = part(t, hit - FALL, FALL);
  const since = t - hit;
  p.rz = (i % 2 ? 1 : -1) * 0.05 * fall;
  if (since < 0) {
    p.y = 4.2 * (1 - fall * fall);
    p.sy = 1.2;
    p.sx = p.sz = 0.88;
    return grown(p, fall > 0 ? 1 : 0.0001);
  }
  const squash = 0.4 * Math.exp(-since * 8.5) * Math.cos(since * 24);
  p.sy = 1 - squash;
  p.sx = p.sz = 1 + squash * 0.55;
  // Whoever stands there already hops when the next one lands, the nearest the highest.
  let hop = 0;
  HITS.forEach((h, j) => {
    const u = (t - h) / 0.22;
    if (j > i && u > 0 && u < 1) hop += (4 * u * (1 - u) * (j === 4 ? 0.34 : 0.22)) / (j - i) ** 0.7;
  });
  const { dip, tilt } = board(t, false);
  // The feet stay on the board: it gives way, tips over, and lets them slide off.
  const slide = 5.5 * part(t, 1.88, 0.45) ** 2;
  const [along, up] = [p.x + slide, -0.5 + p.sy / 2 + hop];
  p.x = along * Math.cos(tilt) - up * Math.sin(tilt);
  p.y = along * Math.sin(tilt) + up * Math.cos(tilt) + dip;
  p.rz += tilt + (i % 2 ? 1 : -1) * hop * 0.4;
  return p;
}
/** Dust that every hit throws up to both sides. */
export const PUFFS = 30;
export function puff(k: number, t: number): Pose {
  const i = Math.floor(k / 6);
  const side = k % 2 ? 1 : -1;
  const u = part(t, HITS[i]! + hash(k) * 0.04, 0.42 + hash(k + 5) * 0.2);
  const size = u > 0 ? Math.sin(Math.min(1, u * 1.15) * Math.PI) * (0.17 + 0.13 * hash(k + 11)) : 0;
  return { x: SLOTS[i]! + side * (0.32 + easeOut(u) * (0.35 + 0.6 * hash(k + 2))), y: -0.46 + u * 0.34 * hash(k + 8), z: 0.35 + 0.4 * hash(k + 21), rx: 0, ry: 0, rz: 0, sx: Math.max(size, 0.0001), sy: Math.max(size * 0.85, 0.0001), sz: Math.max(size, 0.0001) };
}

/* ---------------------------------------------------------------- mosaic */

const ROWS = 7;
const GLYPHS = [
  ['..###..', '.#####.', '.##.##.', '##...##', '#######', '##...##', '##...##'],
  ['##...##', '###..##', '####.##', '#######', '##.####', '##..###', '##...##'],
  ['##...##', '##...##', '##...##', '##...##', '##...##', '#######', '.#####.'],
  ['##...##', '###..##', '####.##', '#######', '##.####', '##..###', '##...##'],
  ['##', '##', '##', '##', '##', '..', '##'],
] as const;
export const STONE = 1 / ROWS;
export const TILES: readonly { x: number; y: number; letter: number }[] = GLYPHS.flatMap((rows, letter) =>
  rows.flatMap((row, r) => [...row].flatMap((c, x) => (c === '#' ? [{ x: SLOTS[letter]! + (x - (row.length - 1) / 2) * STONE, y: ((ROWS - 1) / 2 - r) * STONE, letter }] : []))),
);

/** Where a stone is. Sizes are shares of a stone. */
export function tile(k: number, t: number, calm: boolean): Pose {
  const home = TILES[k]!;
  const p: Pose = { x: home.x, y: home.y, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 };
  const order = (home.x + 2.4) / 4.8;
  if (calm) {
    const u = smooth(part(t, order * 0.4 + hash(k) * 0.12, 0.42));
    p.y += (1 - u) * -0.35;
    return grown(p, u * (1 - smooth(part(t, 1.72 + order * 0.25, 0.32))));
  }
  const u = part(t, order * 0.3 + hash(k) * 0.16, 0.46);
  const e = back(u, 1.1);
  const whirl = (1 - u) ** 2;
  // They come in on a wide spiral and turn until they fit.
  const way = hash(k + 60) * Math.PI * 2 + whirl * 2.4;
  const far = (1 - e) * (2.4 + hash(k + 17) * 2.6);
  p.x += Math.cos(way) * far * 1.3;
  p.y += Math.sin(way) * far;
  p.z = (1 - e) * (hash(k + 5) - 0.3) * 4;
  [p.rx, p.ry, p.rz] = [whirl * 7 * (hash(k + 1) - 0.5), whirl * 9 * (hash(k + 2) - 0.5), whirl * 5 * (hash(k + 3) - 0.5)];
  // A wave runs through the wall while it stands.
  const crest = -3 + (t - 0.95) * 11;
  if (u === 1) p.z += 0.3 * Math.exp(-(((home.x - crest) * 1.9) ** 2));
  const gone = Math.max(0, t - 1.64 - order * 0.12);
  p.x += home.x * gone * 2.2 + (hash(k + 30) - 0.5) * gone * 3;
  p.y += (home.y * 2 + 1.2 + hash(k + 31) * 2) * gone - 9 * gone * gone;
  p.z += gone * (1 + hash(k + 32) * 4);
  p.rx += gone * 14 * (hash(k + 33) - 0.5);
  p.ry += gone * 14 * (hash(k + 34) - 0.5);
  return grown(p, part(u, 0, 0.25) * (1 - part(gone, 0.2, 0.3)));
}

/* ---------------------------------------------------------------- neon */

/** The sign as a whole: it comes down on its cables, swings out, and is pulled up again. */
export function sign(t: number, calm: boolean): { y: number; swing: number; size: number } {
  if (calm) return { y: 0, swing: 0, size: smooth(part(t, 0, 0.45)) * leaving('neon', t) };
  const down = part(t, 0, 0.34);
  const up = part(t, 2.08, 0.32);
  const swing = 0.14 * Math.exp(-t * 2.6) * Math.cos(t * 8);
  return { y: 4.6 * (1 - easeOut(down)) - 0.14 * Math.sin(part(t, 0.34, 0.3) * Math.PI) * Math.exp(-2 * down) + 4.6 * up ** 2 - 0.12 * Math.sin(part(t, 1.98, 0.14) * Math.PI), swing, size: 1 };
}
function neon(i: number, t: number, calm: boolean): Pose {
  const p = still(i);
  const s = sign(t, calm);
  p.y = s.y;
  return grown(p, Math.max(s.size, 0.0001));
}
/** How much of the tube is filled with light, and how bright it is. */
export function tube(i: number, t: number, calm: boolean): { drawn: number; power: number } {
  if (calm) return { drawn: 1, power: smooth(part(t, 0.35 + i * 0.1, 0.4)) };
  const on = 0.34 + i * 0.1;
  const drawn = smooth(part(t, on, 0.24));
  let power = 0.85 + 0.35 * Math.exp(-Math.max(0, t - on - 0.24) * 6);
  // The third tube has a loose contact. Once is charming, more would be a flicker.
  if (i === 2 && t > 0.82 && t < 0.9) power = 0.18;
  const off = 1.94 + [0.0, 0.05, 0.02, 0.07, 0.1][i]!;
  return { drawn, power: t > off ? 0 : power };
}

/* ---------------------------------------------------------------- ribbon */

/** Half the length of the ribbon and half its height. */
export const CLOTH = { long: 3.12, high: 0.74 } as const;
/** From where to where it is unrolled, and how strongly it waves. */
export function cloth(t: number, calm: boolean): { from: number; to: number; wave: number } {
  const { long } = CLOTH;
  const over = long * 2 + 0.6;
  const open = calm ? smooth(part(t, 0, 0.95)) : 1 - (1 - part(t, 0, 0.72)) ** 2;
  const shut = calm ? smooth(part(t, 1.72, 0.7)) : part(t, 1.82, 0.55) ** 1.6;
  return { from: -long - 0.3 + over * shut, to: -long - 0.3 + over * open, wave: calm ? 0.35 : 1 };
}
/** The cloth at one place: how far it stands out, and how it slopes. */
export function ripple(x: number, t: number, wave: number): { z: number; slope: number; y: number } {
  const a = x * 1.35 - t * 4.2;
  return { z: Math.sin(a) * 0.17 * wave, slope: Math.cos(a) * 1.35 * 0.17 * wave, y: Math.sin(x * 0.9 - t * 2.6) * 0.07 * wave };
}
function ribbon(i: number, t: number, calm: boolean): Pose {
  const p = still(i);
  const { from, to, wave } = cloth(t, calm);
  const at = ripple(p.x, t, wave);
  p.y = at.y;
  p.z = at.z + 0.06;
  p.ry = -Math.atan(at.slope);
  // It gets up as soon as the roll has passed, and lies down before the next one comes.
  const half = i === 4 ? 0.2 : 0.5;
  const up = part(to - p.x - half, 0, 1.1);
  const down = part(p.x - half - from - 0.25, 0, 0.6);
  return grown(p, Math.max((calm ? smooth(up) : back(up, 2.8)) * smooth(down), 0.0001));
}

const POSES = { burst, deal, stomp, neon, ribbon } as const;
/** Where a letter is at a moment. The mosaic has no letters, only stones. */
export const letter = (look: LookId, i: number, t: number, calm: boolean): Pose => (look === 'mosaic' ? still(i) : POSES[look](i, t, calm));

/** Which look comes next. `n` is a number all screens share, so everybody sees the same one. */
export function nextLook(wish: LookId | 'mix', n: number, last?: LookId): LookId {
  if (wish !== 'mix') return wish;
  const at = Math.abs(Math.floor(n)) % LOOKS.length;
  return LOOKS[at] === last ? LOOKS[(at + 1) % LOOKS.length]! : LOOKS[at]!;
}
