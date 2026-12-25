import { HIGH, LOW, WIDE, type Brush, type Point } from './brush';
import { CLOUD, NIGHT, SHORE } from './night';
import { cloud, HALF, lantern, P, rows, type Vista } from './strokes';

/**
 * What a flying carpet passes in the pixel world: a city that stands in the clouds. The three pictures go by at three speeds
 * and run round, so whatever hangs over one end of a picture is painted once more at the other.
 */

const GOLD = '#ffd27c';
const LAMP = ['#ffb450', '#ffcc70', '#ffe2a0'] as const;

/** Paints a thing at x, and again a whole picture further on if it reaches over the end. Chance starts anew each time. */
function around(b: Brush, x: number, half: number, fn: (x: number) => void): void {
  for (const by of [0, -WIDE, WIDE]) {
    if (x + by + half <= -HALF || x + by - half >= HALF) continue;
    b.sow(Math.round((x + HALF) * 97) + 13);
    fn(x + by);
  }
}

/**
 * One long bank of cloud, as wide as the picture and closed down to its foot: whatever stands in it ends behind it. Its heads
 * are few and broad and catch the moon from the upper left. `step` is how far apart they are, `tones` go from below to the light.
 */
function sea(b: Brush, y: number, tall: number, step: number, seed: number, tones: readonly [deep: string, body: string, light: string, edge: string]): void {
  const n = Math.round(WIDE / step);
  b.sow(seed);
  const heads = rows(n).map((k) => [-HALF + ((k + b.rnd(0.3, 0.7)) * WIDE) / n, step * b.rnd(0.6, 0.85), tall * [1, 0.45, 0.72, 0.3][k % 4]! * b.rnd(0.85, 1.1)] as const);
  const round = [-WIDE, 0, WIDE].flatMap((by) => heads.map(([x, r, h]) => [x + by, r, h] as const));
  const top = (u: number): number => y + Math.max(0, ...round.map(([x, r, h]) => (Math.abs(u - x) < r ? h * Math.sqrt(1 - ((u - x) / r) ** 2) : 0)));
  const line = rows(Math.round(WIDE / P / 4) + 1).map((k): Point => [-HALF + k * 4 * P, top(-HALF + k * 4 * P)]);
  const [deep, body, light, edge] = tones;
  b.poly([[-HALF, LOW - 1], ...line, [HALF, LOW - 1]], body, 'mist');
  b.rect(-HALF, LOW, WIDE, y - 0.3 - LOW, b.fade(y - 0.3, y - 0.8, body, deep), 'flat');
  // Lower heads in front of the crest, half a step further on, then the crest itself.
  if (step > 1.5) for (const [x, r, h] of round) b.disc(x + step * 0.5, y - tall * 0.42, r * 0.7, light, h * 0.34, 0, 'flat');
  for (const [x, r, h] of round) b.disc(x - r * 0.08, y + h * 0.42, r * 0.8, light, h * 0.5, 0, 'flat');
  for (const [x, r, h] of round) if (h > tall * 0.6) b.disc(x - r * 0.2, y + h * 0.62, r * 0.5, edge, h * 0.27, 0, 'flat');
}

const SHELL: readonly Point[] = [[0.78, 0], [1, 0.3], [1.05, 0.62], [0.94, 0.94], [0.68, 1.24], [0.34, 1.48], [0.12, 1.7], [0, 1.96]];
/** An onion dome with ribs, a golden rim and a crescent on its point. */
function onion(b: Brush, x: number, y: number, r: number, tone: string, rib: string, gold = GOLD): void {
  b.poly([...SHELL.map(([u, v]): Point => [x + u * r, y + v * r]), ...[...SHELL].reverse().map(([u, v]): Point => [x - u * r, y + v * r])], tone, 'smooth');
  if (r > 0.24) for (const k of r > 0.5 ? [-0.7, -0.26, 0.26, 0.7] : [-0.45, 0.45]) b.line(SHELL.slice(0, 7).map(([u, v]): Point => [x + u * r * k, y + v * r]), P, rib);
  if (r > 0.16) b.rect(x - r * 0.84, y - P, r * 1.68, 2 * P, gold, 'flat');
  const top = y + r * 1.96;
  b.rect(x - P / 2, top - P, P, r > 0.3 ? 6 * P : 3 * P, gold, 'flat');
  if (r > 0.3) {
    b.rect(x - 1.5 * P, top + 5 * P, 3 * P, P, gold, 'flat');
    for (const d of [-2, 2]) b.rect(x + (d - 0.5) * P, top + 6 * P, P, 2 * P, gold, 'flat');
  }
}

/** A window with a pointed top, lit from inside. */
const pane = (b: Brush, x: number, y: number, w: number, h: number, i: number): void => b.shine(() => b.arch(x - w / 2, y, w, h, b.fade(y + h, y, LAMP[i % 2]!, LAMP[1 + (i % 2)]!), 'flat'), i % 3 ? 'window' : 'twinkle');

/* ------------------------------------------------------------ far away: only shapes in the haze */

const FAR = { wall: '#54378f', lit: '#6d4ca6', roof: '#5f43a0', rib: '#4a3186', gold: '#c89ac0' } as const;
function hazy(b: Brush, x: number, y: number, r: number): void {
  b.rect(x - r * 1.5, SHORE - 0.5, r * 3, y - SHORE + 0.5, FAR.wall, 'flat');
  b.rect(x - r * 1.5, SHORE - 0.5, P, y - SHORE + 0.5, FAR.lit, 'flat');
  b.rect(x - r * 1.5, y - P, r * 3, P, FAR.lit, 'flat');
  onion(b, x, y, r, FAR.roof, FAR.rib, FAR.gold);
  if (r > 0.3) for (const d of [-1, 1]) onion(b, x + d * r * 1.22, y - P, r * 0.32, FAR.roof, FAR.rib, FAR.gold);
  const n = Math.max(1, Math.round(r * 9));
  for (const i of rows(n)) if (b.rnd() < 0.8) b.shine(() => b.rect(x + ((i + 0.5) / n - 0.5) * r * 2.6, y - 6 * P, P, 2 * P, '#ffc078', 'flat'), 'twinkle');
}
function needle(b: Brush, x: number, h: number): void {
  b.rect(x - 2 * P, SHORE - 0.5, 4 * P, h + 0.5, FAR.wall, 'flat');
  b.rect(x - 2 * P, SHORE - 0.5, P, h + 0.5, FAR.lit, 'flat');
  for (const k of [0.62, 0.94]) b.rect(x - 3 * P, SHORE + h * k, 6 * P, 2 * P, FAR.lit, 'flat');
  b.shine(() => b.rect(x - P, SHORE + h - 2 * P, 2 * P, 3 * P, '#ffc078', 'flat'), 'twinkle');
  onion(b, x, SHORE + h + P, 0.1, FAR.roof, FAR.rib, FAR.gold);
}

/* ------------------------------------------------------------ towers that pass */

interface Tones {
  wall: string;
  trim: string;
  roof: string;
  rib: string;
}
const TEAL: Tones = { wall: '#8a4a7c', trim: '#d88f70', roof: '#2f7c98', rib: '#1f5478' };
const AMBER: Tones = { wall: '#74428a', trim: '#c88a80', roof: '#d0923c', rib: '#96582c' };
const PLUM: Tones = { wall: '#6a4690', trim: '#d8a080', roof: '#8a4cb0', rib: '#5a2c86' };
const FOOT = -1.85;

/** Round and stout, with a gallery of arches under its dome. */
function tower(b: Brush, x: number, w: number, top: number, t: Tones): void {
  around(b, x, w * 1.7, (at) => {
    b.thing(() => {
      b.rect(at - w, FOOT, w * 2, top - FOOT, t.wall, 'brick');
      b.poly([[at - w, top - 0.2], [at - w * 1.24, top], [at + w * 1.24, top], [at + w, top - 0.2]], t.trim);
      b.rect(at - w * 1.24, top, w * 2.48, 3 * P, t.trim);
      b.rect(at - w * 0.92, top + 3 * P, w * 1.84, w * 0.46, t.wall, 'plaster');
    });
    b.thing(() => onion(b, at, top + 3 * P + w * 0.46, w * 0.98, t.roof, t.rib));
    for (const i of rows(5)) pane(b, at + (i - 2) * w * 0.35, top + 4 * P, w * 0.2, w * 0.36, i);
    for (const y of rows(Math.floor((top - FOOT) / 0.62))) for (const d of y % 2 ? [-0.48, 0.48] : [0]) pane(b, at + d * w, top - 0.78 - y * 0.6, w * 0.34, 0.36, y + (d > 0 ? 1 : 0));
    // Bands of tiles.
    for (const y of [top - 0.32, top - 1.02]) for (const i of rows(Math.round(w * 12))) if (i % 2) b.rect(at - w + (i / (w * 12)) * w * 2, y, 2 * P, 2 * P, t.roof, 'flat');
    b.glow(at, top - 0.7, 1.9, '255,170,100', 0.5);
    b.glow(at, top + 0.2, 1.1, '255,190,120', 0.6);
  });
}

function minaret(b: Brush, x: number, top: number, t: Tones): void {
  around(b, x, 0.5, (at) => {
    b.thing(() => {
      b.poly([[at - 0.19, FOOT], [at - 0.14, top], [at + 0.14, top], [at + 0.19, FOOT]], t.wall, 'plaster');
      for (const y of [top - 0.86, top]) {
        b.poly([[at - 0.15, y - 0.16], [at - 0.27, y], [at + 0.27, y], [at + 0.15, y - 0.16]], t.trim);
        b.rect(at - 0.27, y, 0.54, 3 * P, t.trim);
      }
      b.rect(at - 0.13, top + 3 * P, 0.26, 0.3, '#3a2458', 'flat');
    });
    b.shine(() => b.arch(at - 2 * P, top + 3 * P, 4 * P, 6 * P, LAMP[2], 'flat'), 'twinkle');
    b.thing(() => onion(b, at, top + 0.4, 0.17, t.roof, t.rib));
    for (const y of [0.4, 1.2, 1.7]) if (top - y > FOOT + 0.3) b.shine(() => b.rect(at - P, top - y, 2 * P, 4 * P, LAMP[0], 'flat'), 'window');
    b.glow(at, top + 0.2, 1.2, '255,200,130', 0.7);
  });
}

/** A palace with a gate as high as a house, banners beside it and small domes at its corners. */
function palace(b: Brush, x: number, w: number, top: number, t: Tones): void {
  around(b, x, w * 1.4, (at) => {
    b.thing(() => {
      b.rect(at - w * 0.62, top, w * 1.24, w * 0.24, t.wall, 'plaster');
      b.rect(at - w * 0.62, top + w * 0.22, w * 1.24, 2 * P, t.trim);
    });
    b.thing(() => onion(b, at, top + w * 0.24 + 2 * P, w * 0.56, t.roof, t.rib));
    for (const i of rows(7)) pane(b, at + (i - 3) * w * 0.16, top + 2 * P, w * 0.09, w * 0.16, i);
    b.thing(() => {
      b.rect(at - w, FOOT, w * 2, top - FOOT, t.wall, 'stone');
      b.rect(at - w, top - 3 * P, w * 2, 3 * P, t.trim);
      for (const i of rows(Math.round(w * 8))) b.rect(at - w + (i / Math.round(w * 8)) * w * 2 + P, top, 3 * P, 3 * P, t.trim);
      b.rect(at - w * 0.42, FOOT, w * 0.84, top - FOOT + 0.12, t.trim, 'plaster');
      b.rect(at - w * 0.36, FOOT, w * 0.72, top - FOOT + 0.04, t.rib);
    });
    b.shine(() => b.arch(at - w * 0.27, FOOT, w * 0.54, top - FOOT - 0.12, b.fade(top, FOOT + 0.3, '#e0703c', '#ffb450', '#ffe2a0'), 'flat'));
    b.glow(at, top - 0.8, 2.6, '255,170,90', 0.8);
    for (const d of [-1, 1]) {
      b.thing(() => onion(b, at + d * w * 0.84, top + 3 * P, w * 0.2, t.roof, t.rib));
      for (const y of [0.5, 1.08]) pane(b, at + d * w * 0.58, top - y, 0.17, 0.32, d + 2);
      b.live('sway', () => b.thing(() => {
        b.rect(at + d * w * 0.82 - 0.1, top - 1.1, 0.2, 0.84, d > 0 ? '#c8404c' : '#2f7cb0', 'cloth');
        b.rect(at + d * w * 0.82 - 0.1, top - 0.86, 0.2, P, GOLD, 'flat');
        b.poly([[at + d * w * 0.82 - 0.1, top - 1.1], [at + d * w * 0.82, top - 1.24], [at + d * w * 0.82 + 0.1, top - 1.1]], GOLD, 'flat');
      }), 'top', 0.5);
    }
  });
}

/** A roof garden: a wall with a parapet, and palms that lean in the wind. */
function garden(b: Brush, x: number, w: number, top: number, t: Tones): void {
  b.thing(() => {
    b.rect(x - w, FOOT, w * 2, top - FOOT, t.wall, 'plaster');
    b.rect(x - w * 1.06, top - 2 * P, w * 2.12, 3 * P, t.trim);
  });
  for (const i of rows(Math.round(w * 5))) pane(b, x - w + (i + 0.5) / 2.5, top - 0.42, 0.13, 0.24, i);
  for (const [k, h] of [[-0.55, 0.62], [0.42, 0.8]] as const) {
    const at = x + k * w;
    b.thing(() => b.line([[at, top], [at + 0.05, top + h * 0.5], [at - 0.06, top + h]], 3 * P, '#6a4058', true, 'wood'));
    b.live('sway', () => b.thing(() => {
      for (const i of rows(7)) {
        const a = 0.25 + (i / 6) * 2.64;
        b.line([[at - 0.06, top + h], [at - 0.06 + Math.cos(a) * 0.28, top + h + Math.sin(a) * 0.22], [at - 0.06 + Math.cos(a) * 0.52, top + h - 0.06 + Math.sin(a) * 0.1]], 2.4 * P, i % 2 ? '#2f8468' : '#1f6058', true, 'leaves');
      }
    }), 'foot', 0.5);
  }
  b.glow(x, top + 0.2, 1.8, '255,180,110', 0.6);
}

/** Lamps on a cord between two towers. */
function string(b: Brush, from: number, to: number, y: number): void {
  const pts = rows(11).map((k): Point => [from + ((to - from) * k) / 10, y - Math.sin((k / 10) * Math.PI) * 0.3]);
  b.line(pts, P, '#241446');
  pts.forEach(([x, py], k) => k % 2 && b.shine(() => b.rect(x - P, py - 3 * P, 2 * P, 2 * P, ['#ffd86c', '#ff8a6c', '#8ce0e0'][k % 3]!, 'flat'), 'twinkle'));
}

/** The sky and the clouds below it, for the small window in MyDesign. At the table a shader draws both. */
export function skyAbove(b: Brush): void {
  b.rect(-HALF, SHORE, WIDE, HIGH - SHORE, b.fade(HIGH, SHORE, ...NIGHT), 'flat');
  b.rect(-HALF, LOW, WIDE, SHORE - LOW, b.fade(SHORE, LOW, NIGHT[4], CLOUD[3], CLOUD[2], CLOUD[1]), 'flat');
  b.sow(6);
  b.shine(() => rows(150).forEach((i) => b.rect(b.rnd(-HALF, HALF), b.rnd(-0.1, HIGH), P, P, i % 6 ? '#b8b0f0' : '#ffe0a0', 'flat')), 'twinkle');
  const [x, y, r] = [-3.55, 1.08, 0.5];
  b.disc(x, y, r * 1.8, 'rgba(150,120,220,.3)', r * 1.8, 0, 'flat');
  b.shine(() => b.disc(x, y, r, '#fff0c0', r, 0, 'flat'));
  b.disc(x + 0.24, y + 0.12, r * 0.84, NIGHT[2], r * 0.84, 0, 'flat');
  for (const [cx, cy, w] of [[-5.4, -1.2, 3], [-2.6, -1.3, 3.4], [-0.2, -1.22, 2.8]] as const) cloud(b, cx, cy, w, CLOUD[4]);
}

export const MINARETS: Vista = {
  dusk: [1, 1, 1],
  air: 0.05,
  slide: [0.24, 0.62, 1.3],
  far: (b) => {
    for (const [x, h] of [[-14.6, 1.5], [-11.2, 1.1], [-9.3, 1.75], [-5.2, 1.3], [-2.9, 1.9], [0.9, 1.45], [2.1, 1.05], [5.4, 1.7], [8, 1.2], [10.6, 1.85], [12.4, 1.4]] as const) around(b, x, 0.4, (at) => needle(b, at, h));
    for (const [x, y, r] of [[-12.9, -0.5, 0.42], [-10.2, -0.3, 0.6], [-7.3, -0.66, 0.28], [-4, -0.42, 0.5], [-1.3, -0.62, 0.32], [1.6, -0.36, 0.56], [4.3, -0.7, 0.26], [6.8, -0.4, 0.5], [9.3, -0.62, 0.34], [11.5, -0.28, 0.62], [14.6, -0.62, 0.36]] as const) around(b, x, r * 2, (at) => hazy(b, at, y, r));
    sea(b, SHORE - 0.2, 0.5, 1.5, 11, [CLOUD[2], CLOUD[3], CLOUD[4], CLOUD[5]]);
  },
  mid: (b) => {
    minaret(b, -14.7, 0.55, PLUM);
    minaret(b, -10.1, 0.72, PLUM);
    minaret(b, 4.1, 0.6, TEAL);
    minaret(b, 7.9, 0.34, AMBER);
    palace(b, -12.4, 1.3, -0.42, PLUM);
    tower(b, -7.2, 0.5, -0.1, AMBER);
    tower(b, -2.6, 0.62, 0.02, TEAL);
    garden(b, -4.7, 0.9, -0.92, AMBER);
    palace(b, 6, 1.12, -0.5, TEAL);
    tower(b, 10.7, 0.56, 0.06, PLUM);
    tower(b, 12.9, 0.4, -0.42, AMBER);
    garden(b, 1.2, 1.1, -0.98, PLUM);
    string(b, -9.9, -7.6, -0.2);
    string(b, 11.2, 12.6, -0.3);
    // The clouds they stand in.
    sea(b, -1.72, 0.78, 1.8, 23, [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]]);
    for (const [x, y] of [[-8.6, 0.55], [-0.6, 0.35], [2.7, 0.62], [9.4, 0.4], [14.3, 0.2]] as const) lantern(b, x, y, 0.13, '#ff8a3c', '255,180,90');
  },
  near: (b) => {
    // Close by there is nothing but cloud, so the city never hangs below it.
    sea(b, -2.2, 0.9, 2.6, 37, [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]]);
  },
};

