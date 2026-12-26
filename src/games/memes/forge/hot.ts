import type { Pen } from '../letters';
import { chance, clamp01, easeIn, easeOut, heat, lay, mix, span, type Box, type Forge, type Scene } from './kit';

/** The hot half of the forge: iron tools, glowing metal, and the meme as the thing they work on. */

type Point = readonly [x: number, y: number];
type Ease = (k: number) => number;
type Rgb = readonly [number, number, number];

/** Speeds up like something that falls. */
const drop: Ease = (k) => k * k;
/** Slows down like something that was thrown up. */
const rise: Ease = (k) => 1 - (1 - k) ** 2;
/** Heavy things start and stop softly. */
const glide: Ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);
/** What a blow leaves behind: it swings around zero and dies away. */
const ringing = (k: number, turns = 2.5): number => (k <= 0 || k >= 1 ? 0 : Math.exp(-4.5 * k) * Math.sin(k * turns * Math.PI * 2) * (1 - k));

/** A value that goes from key to key. The third place says how it gets there. */
const track = (p: number, ...keys: readonly (readonly [at: number, value: number, ease?: Ease])[]): number => {
  let last = keys[0]!;
  for (const key of keys) {
    if (p < key[0]) return key === last ? key[1] : mix(last[1], key[1], (key[2] ?? glide)(span(p, last[0], key[0])));
    last = key;
  }
  return last[1];
};

const rgb = (c: Rgb, a = 1): string => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(' ')} / ${a})`;
const between = (a: Rgb, b: Rgb, k: number): Rgb => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** A material: from its darkest side to its worn edge, and how much of the metal's light falls on it. */
const material = (stops: readonly Rgb[]) => (shade: number, warm = 0): string => {
  const v = clamp01(shade) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(v));
  const c = between(stops[i]!, stops[i + 1]!, v - i);
  const l = clamp01(warm) * (0.3 + shade * 0.7);
  return rgb([c[0] + 190 * l, c[1] + 78 * l, c[2] + 8 * l]);
};
const iron = material([[24, 15, 20], [54, 43, 51], [86, 72, 82], [128, 110, 120], [205, 188, 190]]);
const wood = material([[46, 22, 12], [88, 50, 24], [124, 74, 32], [170, 110, 54], [222, 168, 100]]);
const INK = '#1a080d';
const RED = ['#a80f1e', '#e5232b', '#ff7a66'] as const;
const YELLOW = ['#e6ab00', '#fccb12', '#ffe15a'] as const;

const trace = (g: Pen, at: readonly number[]): void => {
  g.beginPath();
  for (let i = 0; i < at.length; i += 2) g.lineTo(at[i]!, at[i + 1]!);
  g.closePath();
};
/** One flat facet. */
const facet = (g: Pen, fill: string, ...at: number[]): void => {
  trace(g, at);
  g.fillStyle = fill;
  g.fill();
};
const disc = (g: Pen, fill: string, x: number, y: number, r: number): void => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
};
/** Runs `paint` in a place of its own: `x`, `y` is its zero, one unit is `k` pixels. */
const put = (g: Pen, x: number, y: number, k: number, turn: number, paint: () => void): void => {
  g.save();
  g.translate(x, y);
  if (turn) g.rotate(turn);
  if (k !== 1) g.scale(k, k);
  paint();
  g.restore();
};
/** Warm air around hot metal. It fades to nothing and not to black, so it works on any page. */
const halo = (g: Pen, x: number, y: number, rx: number, ry: number, alpha: number, c: Rgb = [255, 120, 36]): void => {
  if (alpha <= 0 || rx <= 0 || ry <= 0) return;
  put(g, x, y, 1, 0, () => {
    g.scale(rx, ry);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    f.addColorStop(0, rgb(c, alpha));
    f.addColorStop(0.45, rgb(c, alpha * 0.36));
    f.addColorStop(1, rgb(c, 0));
    g.fillStyle = f;
    g.fillRect(-1, -1, 2, 2);
  });
};

/** Where a place of a sheet is on the stage: u and v go from 0 to 1 over its width and height. */
type Sheet = (u: number, v: number) => Point;
/** A flat sheet around x, y. `lean` 0 faces us, 1 is seen from its edge: far rows are narrower and closer together. */
const sheet = (x: number, y: number, w: number, h: number, lean: number): Sheet => {
  const [c, z] = [Math.cos((lean * Math.PI) / 2), Math.sin((lean * Math.PI) / 2) / (Math.max(w, h) * 2.6)];
  return (u, v) => {
    const f = 1 / (1 - (v - 0.5) * h * z);
    return [x + (u - 0.5) * w * f, y + (v - 0.5) * h * c * f];
  };
};
const outline = (g: Pen, at: Sheet, uv: readonly Point[]): void => trace(g, uv.flatMap(([u, v]) => at(u, v)));
const WHOLE: readonly Point[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
/** The meme on a sheet, row by row. */
const cover = (s: Scene, at: Sheet, rows = 40): void => {
  const { meme } = s;
  for (let i = 0; i < rows; i++) {
    const [a, b] = [i / rows, (i + 1) / rows];
    const [x, y] = at(0, a);
    s.g.drawImage(meme, 0, a * meme.height, meme.width, meme.height / rows, x, y, at(1, a)[0] - x, at(0, b)[1] - y + (i < rows - 1 ? 0.8 : 0));
  }
};

/** A line over a sheet that divides hot from cold: at `a` it is as warm as `low`, cold unless told otherwise, at `b` as hot as told. */
type Front = readonly [a: Point, b: Point, low?: number];

/**
 * Makes what lies in the current path as hot as `k`. The picture stays in it: first it takes the colour of the
 * metal, then it begins to shine, and only nearly white metal hides it.
 */
const ignite = (g: Pen, k: number, front?: Front): void => {
  if (k <= 0.004) return;
  const paint = (mode: GlobalCompositeOperation, tint: (k: number) => string): void => {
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
  paint('multiply', (q) => rgb([255, mix(255, 112, Math.min(1, q * 1.9)), mix(255, 46, Math.min(1, q * 1.9))]));
  paint('lighter', (q) => rgb([205 * q ** 0.8, 74 * q ** 1.5, 10 * q * q]));
  if (k > 0.62) paint('source-over', (q) => rgb([255, 226, 150], span(q, 0.62, 1.05) * 0.95));
  g.restore();
};
/** The front of the cold as it runs over a picture from the upper left corner, `k` from 0 to 1. Behind it are the plain colours. */
const chill = (x: number, y: number, w: number, h: number, k: number): Front => {
  const at = (t: number): Point => [x + t * w, y + t * h];
  return [at(k * 1.75 - 0.75), at(k * 1.75)];
};

interface Spray {
  n: number;
  reach: number;
  seed: number;
  /** The middle of the fan and half its width, in turns. Up is .75. */
  dir?: number;
  fan?: number;
  /** Water instead of sparks. */
  wet?: boolean;
}
/** Sparks thrown out of a blow: fast at first, then they fall. They are pointed streaks, longer the faster they are. */
const spray = (s: Scene, x: number, y: number, k: number, { n, reach, seed, dir = 0.75, fan = 0.22, wet = false }: Spray): void => {
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < (s.calm ? n / 2 : n); i++) {
    const q = k / (0.3 + chance(i, seed) ** 2 * 0.7);
    if (q >= 1) continue;
    const a = Math.PI * 2 * (dir + (chance(i, seed + 7) * 2 - 1) * fan);
    const v = reach * (0.3 + chance(i, seed + 3) ** 1.6);
    const at = (z: number): Point => [x + Math.cos(a) * v * rise(z), y + Math.sin(a) * v * rise(z) + reach * 0.6 * z * z];
    const [ax, ay] = at(Math.max(0, q - 0.16 * (1 - q * 0.5)));
    const [bx, by] = at(q);
    const long = Math.hypot(bx - ax, by - ay) || 1;
    const half = Math.max(0.45, reach * (wet ? 0.034 : 0.017) * (0.6 + chance(i, seed + 5)) * (1 - q ** 3));
    const [nx, ny] = [((by - ay) / long) * half, ((ax - bx) / long) * half];
    const [tx, ty] = [((bx - ax) / long) * half, ((by - ay) / long) * half];
    facet(s.g, wet ? (i % 3 ? '#8fd6e8' : '#e8fbff') : heat(1 - q * 0.5), ax, ay, bx + nx, by + ny, bx + tx, by + ty, bx - nx, by - ny);
  }
};
/** The star of a hard blow, for a few frames only. */
const burst = (s: Scene, x: number, y: number, r: number, k: number, seed = 1): void => {
  if (s.calm || k <= 0 || k >= 1) return;
  const at: number[] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const q = r * (i % 2 ? 0.24 : 0.55 + chance(i, seed) * 0.6) * mix(0.55, 1, easeOut(k)) * (1 - drop(k) * 0.5);
    at.push(x + Math.cos(a) * q * 1.35, y + Math.sin(a) * q * 0.62);
  }
  facet(s.g, rgb([255, 236, 176], 0.95), ...at);
};
/** The meme in its place at the end, while the last heat leaves it: a bright line runs over it and leaves the plain colours behind. */
const finish = (s: Scene, hot: number, cold: number, front: Front = chill(s.rest.x, s.rest.y, s.rest.w, s.rest.h, cold)): void => {
  const { g, rest } = s;
  lay(s);
  if (cold >= 1) return;
  g.save();
  g.beginPath();
  g.rect(rest.x, rest.y, rest.w, rest.h);
  ignite(g, hot, front);
  g.restore();
};

/** The sheet of metal on its way from the work place to where the meme lies at the end. */
const homeward = (s: Scene, k: number, from: { x: number; y: number; w: number; lean: number }, lift = 0): Box & { lean: number } => {
  const { rest } = s;
  const w = from.w * (rest.w / from.w) ** k;
  const h = (w * rest.h) / rest.w;
  const y = mix(from.y, rest.y + rest.h / 2, k) - Math.sin(k * Math.PI) * lift;
  return { x: mix(from.x, rest.x + rest.w / 2, k), y, w, h, lean: from.lean * (1 - easeOut(k)) };
};

/* ---------- Anvil ---------- */

const BLOWS = [
  { at: 0.2, u: 0.29, v: 0.52, reach: 0.36, jolt: 3 },
  { at: 0.415, u: 0.73, v: 0.5, reach: 0.4, jolt: 3.4 },
  { at: 0.645, u: 0.5, v: 0.52, reach: 1, jolt: 6 },
] as const;

/** Units: the finished sheet is about 100 of them wide. Zero is the middle of the face. */
const anvilBody = (g: Pen, D: number, warm: number, floor: number): void => {
  const [b, f] = [-D / 2 - 3, D / 2 + 5];
  // The stump it stands on.
  facet(g, wood(0.1), -58, f + 58, 58, f + 58, 64, floor, -64, floor);
  facet(g, wood(0.36, warm * 0.18), -58, f + 58, -20, f + 58, -22, floor, -64, floor);
  facet(g, wood(0.52, warm * 0.2), -58, f + 58, -44, f + 58, -49, floor, -64, floor);
  facet(g, wood(0.24, warm * 0.1), 4, f + 58, 30, f + 58, 33, floor, 4, floor);
  facet(g, wood(0.62, warm * 0.3), -56, f + 52, 56, f + 52, 60, f + 61, -60, f + 61);
  facet(g, iron(0.4, warm * 0.1), -62, f + 74, 62, f + 74, 63, f + 82, -63, f + 82);
  facet(g, iron(0.7, warm * 0.1), -62, f + 74, 62, f + 74, 62, f + 75.5, -62, f + 75.5);
  // Foot and waist: three facets, the light comes from above and from the left.
  const waist = (l: number, r: number, li: number, ri: number, lf: number, rf: number, fill: string): void => {
    g.beginPath();
    g.moveTo(l, f + 10);
    g.quadraticCurveTo(li, f + 16, li, f + 30);
    g.quadraticCurveTo(li, f + 42, lf, f + 48);
    g.lineTo(rf, f + 48);
    g.quadraticCurveTo(ri, f + 42, ri, f + 30);
    g.quadraticCurveTo(ri, f + 16, r, f + 10);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  waist(-46, 50, -27, 27, -48, 48, iron(0.2, warm * 0.12));
  waist(-46, -20, -27, -13, -48, -28, iron(0.5, warm * 0.3));
  waist(-20, 26, -13, 15, -28, 30, iron(0.34, warm * 0.22));
  facet(g, iron(0.3, warm * 0.1), -52, f + 48, 52, f + 48, 55, f + 59, -55, f + 59);
  facet(g, iron(0.62, warm * 0.22), -50, f + 46.5, 50, f + 46.5, 52, f + 49.5, -52, f + 49.5);
  facet(g, iron(0.52, warm * 0.1), -52, f + 49.5, -30, f + 49.5, -33, f + 59, -55, f + 59);
  // The horn on the left, the heel on the right.
  facet(g, iron(0.22, warm * 0.3), -56, f - 1, -106, b + D * 0.52, -92, b + D * 0.72, -56, f + 15);
  facet(g, iron(0.5, warm * 0.2), -48, b + 5, -76, b + D * 0.2, -106, b + D * 0.52, -58, f - 1);
  facet(g, iron(0.68, warm * 0.24), -50, b + 5, -76, b + D * 0.2, -106, b + D * 0.52, -72, b + D * 0.42);
  // The face and its lip, with chips where the steel is worn.
  facet(g, iron(0.5, warm * 0.3), -51, b, 59, b, 66, f, -59, f);
  facet(g, iron(0.6, warm * 0.34), -51, b, 20, b, -8, f, -59, f);
  facet(g, iron(0.36, warm * 0.35), -59, f, 66, f, 66, f + 11, -57, f + 11);
  facet(g, iron(0.48, warm * 0.5), -59, f, -12, f, -18, f + 11, -57, f + 11);
  facet(g, iron(0.92, warm * 0.5), -59, f - 0.9, 66, f - 0.9, 66, f + 0.9, 31, f + 0.8, 27, f + 2.6, 21, f + 0.9, -24, f + 0.9, -29, f + 2.2, -36, f + 0.9, -59, f + 0.9);
  facet(g, iron(0.05), 55, b + 5, 61, b + 5, 62.4, b + 10, 56, b + 10);
};

/** Zero is the middle of the striking face, the handle goes to the right. */
const hammer = (g: Pen, warm: number): void => {
  // Handle.
  facet(g, INK, 12, -30.5, 260, -33, 260, -16, 12, -17.5);
  facet(g, wood(0.42, warm * 0.2), 14, -28.5, 260, -31, 260, -18, 14, -19.5);
  facet(g, wood(0.74, warm * 0.15), 14, -28.5, 260, -31, 260, -27.5, 14, -26);
  facet(g, wood(0.2, warm * 0.4), 14, -21.5, 260, -21, 260, -18, 14, -19.5);
  // Head: two faces and a painted waist.
  trace(g, [-18, 2, 18, 2, 20, -12, 15, -17, 15, -33, 20, -38, 18, -52, -18, -52, -20, -38, -15, -33, -15, -17, -20, -12]);
  g.fillStyle = INK;
  g.fill();
  const block = (y: number, q: number, lit: number): void => {
    facet(g, iron(0.44, lit * 0.6), -16, y, 16, y, 18, y - 11 * q, 12.5, y - 16 * q, -12.5, y - 16 * q, -18, y - 11 * q);
    facet(g, iron(0.72, lit * 0.6), -16, y, -6, y, -7, y - 11 * q, -6, y - 16 * q, -12.5, y - 16 * q, -18, y - 11 * q);
    facet(g, iron(0.24, lit * 0.6), 8, y, 16, y, 18, y - 11 * q, 12.5, y - 16 * q, 7, y - 16 * q, 9, y - 11 * q);
  };
  block(0, 1, warm);
  block(-50, -1, warm * 0.3);
  facet(g, RED[1], -13, -34, 13, -34, 13, -16, -13, -16);
  facet(g, RED[2], -13, -34, -6, -34, -6, -16, -13, -16);
  facet(g, RED[0], 7, -34, 13, -34, 13, -16, 7, -16);
  facet(g, iron(0.95, warm), -16, -2, 16, -2, 16, 0, -16, 0);
  facet(g, iron(0.95), -16, -50, 16, -50, 16, -48.6, -16, -48.6);
};

/** The blank before the picture is in it: flat dents that shine differently. */
const dents = (g: Pen, at: Sheet, k: number): void => {
  outline(g, at, WHOLE);
  g.fillStyle = heat(k);
  g.fill();
  const spots: readonly (readonly [number, ...Point[]])[] = [
    [0.09, [0, 0], [0.42, 0], [0.3, 0.4], [0, 0.55]],
    [-0.07, [0.42, 0], [1, 0], [0.78, 0.36], [0.3, 0.4]],
    [0.05, [0.78, 0.36], [1, 0], [1, 0.8], [0.7, 0.72]],
    [-0.1, [0, 0.55], [0.3, 0.4], [0.36, 0.8], [0.12, 1], [0, 1]],
    [0.12, [0.3, 0.4], [0.78, 0.36], [0.7, 0.72], [0.36, 0.8]],
    [-0.13, [0.36, 0.8], [0.7, 0.72], [1, 0.8], [1, 1], [0.12, 1]],
  ];
  for (const [d, ...uv] of spots) {
    outline(g, at, uv);
    g.fillStyle = heat(k + d);
    g.fill();
  }
};

const anvil: Forge = {
  ms: 3100,
  still: 0.424,
  cues: [
    [0.2, 'hammer'],
    [0.415, 'hammer'],
    [0.645, 'bighammer'],
    [0.7, 'hiss'],
    [0.92, 'ding'],
  ],
  draw(s) {
    const { g, w, h, p, rest, calm } = s;
    const ratio = rest.w / rest.h;
    const u = Math.min(h / 168, w / 158);
    const [cx, cy] = [w / 2 + 6 * u, h * 0.59];
    // How far the hammer can go up, and to the side, before the stage ends.
    const top = Math.asin(clamp01((cy / u - 66) / 92)) * (180 / Math.PI);
    const side = Math.acos(clamp01(1 - (w / 2 / u - 34) / 92)) * (180 / Math.PI);
    const full = Math.min(104, 84 * ratio);
    // Each blow makes the blank wider and thinner. It gives way at once and springs back a little.
    const give: Ease = (k) => easeOut(k) + 0.35 * ringing(k, 1);
    const wide = track(p, [0, 0.5], [0.2, 0.5], [0.25, 0.68, give], [0.415, 0.68], [0.465, 0.85, give], [0.645, 0.85], [0.7, 1, give]);
    const deep = track(p, [0, 0.66], [0.2, 0.66], [0.25, 0.78, give], [0.415, 0.78], [0.465, 0.9, give], [0.645, 0.9], [0.7, 1, give]);
    const thick = track(p, [0, 19], [0.2, 19], [0.215, 13, easeOut], [0.415, 13], [0.43, 8.5, easeOut], [0.645, 8.5], [0.66, 4, easeOut], [0.72, 4], [0.88, 0]);
    const hot = track(p, [0, 0.84], [0.2, 0.8], [0.645, 0.7], [0.72, 0.6]);
    const cold = glide(span(p, 0.74, 0.965));
    const cut = track(p, [0, 0.13], [0.2, 0.13], [0.24, 0.08, easeOut], [0.415, 0.08], [0.45, 0.04, easeOut], [0.645, 0.04], [0.67, 0, easeOut]);
    const go = glide(span(p, 0.72, 0.9));
    if (go === 1) return finish(s, hot * 0.86, cold);
    const away = easeIn(span(p, 0.7, 0.9)) * h * 0.75 + (1 - easeOut(span(p, 0, 0.1))) * h * 0.6;
    const shake = calm ? 0 : BLOWS.reduce((sum, b) => sum + ringing(span(p, b.at, b.at + 0.09)) * b.jolt, 0);

    const home = homeward(s, go, { x: cx, y: 0, w: full * u, lean: 0.6 }, h * 0.03);
    const place = sheet(home.x, mix(cy + away + (shake - thick) * u, rest.y + rest.h / 2, go) - Math.sin(go * Math.PI) * h * 0.04, home.w * wide, home.h * deep, home.lean);
    const D = (sheet(0, 0, full, full / ratio, 0.6)(0, 1)[1] - sheet(0, 0, full, full / ratio, 0.6)(0, 0)[1]) * 0.94;

    halo(g, cx, cy + away, 130 * u, 90 * u, 0.36 * hot * (1 - go));
    put(g, cx, cy + away + shake * u * 0.6, u, 0, () => {
      anvilBody(g, D, hot * (1 - go), (h - cy) / u + 8);
      if (go === 0) facet(g, 'rgb(20 6 4 / .5)', ...[place(0.02, 0.2), place(0.98, 0.2), place(1, 1), place(0, 1)].flatMap(([x, y], i) => [(x - cx) / u + (i === 1 || i === 2 ? 3 : -3), (y - cy - away) / u + thick + 2.5]));
    });

    halo(g, cx, cy + away - thick * u * 0.4, full * wide * 0.8 * u, D * 0.95 * u, 0.62 * hot * (1 - span(p, 0.7, 0.78)), [255, 140, 50]);

    // The metal: its front side, then the top with as much of the picture as the hammer has brought out.
    const corners: Point[] = cut > 0 ? [[cut, 0], [1 - cut, 0], [1, cut * 1.4], [1, 1 - cut * 1.4], [1 - cut, 1], [cut, 1], [0, 1 - cut * 1.4], [0, cut * 1.4]] : [...WHOLE];
    if (thick > 0) {
      const t = thick * u * (1 - go);
      const low = corners.filter(([, v]) => v > 0.5).map(([a, b]) => place(a, b));
      facet(g, heat(hot - 0.36), ...low.flat(), ...[...low].reverse().flatMap(([x, y]) => [x, y + t]));
      if (low.length > 2) facet(g, heat(hot - 0.24), ...low.slice(0, 2).flat(), ...low.slice(0, 2).reverse().flatMap(([x, y]) => [x, y + t]));
    }
    g.save();
    outline(g, place, corners);
    g.clip();
    if (p < 0.7) dents(g, place, hot);
    const hits = BLOWS.filter((b) => p > b.at);
    if (hits.length) {
      g.save();
      if (p < 0.7) {
        g.beginPath();
        for (const b of hits) {
          const r = b.reach * easeOut(span(p, b.at, b.at + 0.05));
          for (let i = 0; i < 13; i++) {
            const a = (i / 13) * Math.PI * 2;
            const q = r * (0.86 + chance(i, b.u * 10) * 0.3);
            const [x, y] = place(b.u + Math.cos(a) * q, b.v + Math.sin(a) * q * 1.25);
            if (i) g.lineTo(x, y);
            else g.moveTo(x, y);
          }
          g.closePath();
        }
        g.clip();
      }
      cover(s, place);
      outline(g, place, WHOLE);
      ignite(g, Math.max(hot * 0.86, ...hits.map((b) => (calm ? 0 : 0.98) * (1 - span(p, b.at, b.at + 0.09)))), cold > 0 ? chill(home.x - home.w / 2, home.y - home.h / 2, home.w, home.h, cold) : undefined);
      g.restore();
    }
    g.restore();

    BLOWS.forEach((b, i) => {
      const [x, y] = place(b.u, b.v);
      const big = i === 2 ? 1.5 : 1;
      burst(s, x, y, 46 * u * big, span(p, b.at - 0.002, b.at + 0.022), i + 3);
      spray(s, x, y, span(p, b.at, b.at + 0.17), { n: 34 * big, reach: 78 * u * big, seed: 11 + i * 20, fan: 0.24 });
    });

    // The hammer: slow up, a moment of stillness, then down with all its weight.
    const fall: Ease = (k) => k ** 2.4;
    const [low, high] = [Math.max(24, Math.min(50, top, side)), Math.max(40, Math.min(74, top + 20, side))];
    const turn = track(p, [0.03, 85], [0.11, low * 0.8, easeOut], [0.165, low], [0.2, 0, fall], [0.208, 0], [0.24, 13, rise], [0.255, 12.5], [0.35, low * 0.95], [0.38, low, rise], [0.415, 0, fall], [0.423, 0], [0.455, 14, rise], [0.47, 13.5], [0.575, high * 0.95], [0.61, high, rise], [0.645, 0, fall], [0.662, 0], [0.7, 12, rise], [0.8, 95, easeIn]);
    if (p > 0.03 && p < 0.8) {
      const lift = track(p, [0.03, 40], [0.11, 4, easeOut], [0.165, 8], [0.2, 0, fall], [0.24, 3, rise], [0.38, 9], [0.415, 0, fall], [0.455, 3, rise], [0.61, 14], [0.645, 0, fall], [0.7, 3, rise], [0.8, 70, easeIn]);
      const aim = [track(p, [0.26, BLOWS[0].u], [0.38, BLOWS[1].u], [0.47, BLOWS[1].u], [0.6, BLOWS[2].u]), 0.5] as const;
      const [x, y] = place(...aim);
      const L = 92;
      // While it falls it leaves a fan behind.
      const was = track(p - 0.012, [0.165, low], [0.2, 0, fall], [0.38, low], [0.415, 0, fall], [0.61, high], [0.645, 0, fall]);
      put(g, x + L * u, y - (25 + lift) * u, u, 0, () => {
        const falling = BLOWS.some((b) => p > b.at - 0.03 && p <= b.at);
        if (falling && was > turn + 3) {
          g.beginPath();
          g.arc(0, 0, L + 16, Math.PI + (turn * Math.PI) / 180, Math.PI + (was * Math.PI) / 180);
          g.arc(0, 0, L - 16, Math.PI + (was * Math.PI) / 180, Math.PI + (turn * Math.PI) / 180, true);
          g.closePath();
          g.fillStyle = 'rgb(255 206 150 / .16)';
          g.fill();
        }
        g.rotate((turn * Math.PI) / 180);
        g.translate(-L, 25);
        hammer(g, hot * (1 - clamp01(turn / 70)));
      });
    }

  },
};

/* ---------- Shared by the machines ---------- */

type Lump = readonly [x: number, y: number, r: number];
/** One puff: a big lump with smaller ones leaning on it. */
const puff = (x: number, y: number, r: number, seed: number): Lump[] => [
  [x, y, r],
  ...[0, 1, 2, 3].map((i): Lump => {
    const a = (i / 4 + chance(i, seed) * 0.2) * Math.PI * 2;
    return [x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.56, r * (0.42 + chance(i, seed + 4) * 0.34)];
  }),
];
/** Steam as cartoons draw it: lumps that swell and shrink, with one outline around all of them. */
const cloud = (g: Pen, lumps: readonly Lump[], warm = 0, alpha = 1): void => {
  const coat = (fill: string, dx: number, dy: number, q: number): void => {
    g.beginPath();
    for (const [x, y, r] of lumps) {
      if (r <= 0.3) continue;
      g.moveTo(x + (dx + q) * r, y + dy * r);
      g.arc(x + dx * r, y + dy * r, r * q, 0, Math.PI * 2);
    }
    g.fillStyle = fill;
    g.fill();
  };
  g.save();
  g.globalAlpha *= alpha;
  coat(rgb(between([176, 158, 162], [226, 132, 84], warm)), 0, 0, 1);
  coat(rgb(between([222, 208, 206], [255, 190, 130], warm)), -0.08, -0.12, 0.86);
  coat(rgb(between([255, 250, 240], [255, 232, 190], warm)), -0.16, -0.24, 0.62);
  g.restore();
};

/** A chain that hangs from y0 to y1. The links belong to its lower end, so they move with the load. */
const chain = (g: Pen, x: number, y0: number, y1: number, size: number, warm = 0): void => {
  g.save();
  g.lineCap = 'round';
  for (let i = 0, y = y1; y > y0 - size; i++, y -= size * 0.72) {
    g.beginPath();
    if (i % 2) g.ellipse(x, y - size * 0.5, size * 0.3, size * 0.56, 0, 0, Math.PI * 2);
    else {
      g.moveTo(x, y);
      g.lineTo(x, y - size);
    }
    g.strokeStyle = INK;
    g.lineWidth = size * 0.36;
    g.stroke();
    g.strokeStyle = iron(i % 2 ? 0.62 : 0.8, warm);
    g.lineWidth = size * 0.19;
    g.stroke();
  }
  g.restore();
};
const bolt = (g: Pen, x: number, y: number, r: number, turn = 0): void => {
  disc(g, iron(0.12), x + r * 0.15, y + r * 0.25, r * 1.15);
  const at = (q: number): number[] => Array.from({ length: 6 }, (_, i) => [x + Math.cos(turn + (i / 6) * Math.PI * 2) * r * q, y + Math.sin(turn + (i / 6) * Math.PI * 2) * r * q]).flat();
  facet(g, iron(0.62), ...at(1));
  facet(g, iron(0.84), ...at(0.55));
};
/** Yellow and black stripes: keep your fingers away. */
const stripes = (g: Pen, x: number, y: number, w: number, h: number, step: number): void => {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = YELLOW[1];
  g.fillRect(x, y, w, h);
  for (let a = x - h; a < x + w; a += step * 2) facet(g, INK, a, y + h, a + h, y, a + h + step, y, a + step, y + h);
  g.fillStyle = 'rgb(255 255 255 / .22)';
  g.fillRect(x, y, w, h * 0.22);
  g.restore();
};

/* ---------- Press ---------- */

/** The moving block with its rod. Zero is the lower front edge; D is how deep the bed looks. */
const ram = (g: Pen, D: number, warm: number, up: number): void => {
  // Rod: polished, so it has the sharpest light in the picture.
  facet(g, INK, -14.5, -up, 14.5, -up, 14.5, -28 - D * 0.45, -14.5, -28 - D * 0.45);
  ([[-13, -7, 0.55], [-7, -3, 0.98], [-3, 5, 0.72], [5, 10, 0.42], [10, 13, 0.24]] as const).forEach(([a, b, q]) => facet(g, iron(q), a, -up, b, -up, b, -28 - D * 0.45, a, -28 - D * 0.45));
  // Collar of the rod, the top and the front of the block.
  facet(g, INK, -60, -29 - D, 60, -29 - D, 68, -28, 68, 1.5, -68, 1.5, -68, -28);
  facet(g, iron(0.62), -57, -27 - D, 57, -27 - D, 65, -27, -65, -27);
  facet(g, iron(0.74), -57, -27 - D, 2, -27 - D, -18, -27, -65, -27);
  facet(g, iron(0.3), -22, -28 - D * 0.75, 22, -28 - D * 0.75, 25, -28 - D * 0.28, -25, -28 - D * 0.28);
  facet(g, iron(0.5), -22, -34 - D * 0.75, 22, -34 - D * 0.75, 25, -34 - D * 0.28, -25, -34 - D * 0.28);
  facet(g, iron(0.34), -25, -34 - D * 0.28, 25, -34 - D * 0.28, 25, -28 - D * 0.28, -25, -28 - D * 0.28);
  facet(g, iron(0.42, warm * 0.14), -65, -27, 65, -27, 65, 0, -65, 0);
  facet(g, iron(0.54, warm * 0.18), -65, -27, -30, -27, -44, 0, -65, 0);
  facet(g, iron(0.3, warm * 0.12), 40, -27, 65, -27, 65, 0, 30, 0);
  facet(g, iron(0.92), -65, -27.8, 65, -27.8, 65, -26.2, 22, -26.2, 19, -24.8, 13, -26.2, -65, -26.2);
  stripes(g, -65, -9.5, 130, 6.5, 6);
  facet(g, iron(0.5, warm), -65, -3, 65, -3, 65, 0, -65, 0);
};

const press: Forge = {
  ms: 2900,
  still: 0.735,
  cues: [
    [0.09, 'motor'],
    [0.3, 'motor'],
    [0.53, 'press'],
    [0.56, 'hiss'],
    [0.94, 'ding'],
  ],
  draw(s) {
    const { g, w, h, p, rest, calm } = s;
    const ratio = rest.w / rest.h;
    const u = Math.min(h / 168, w / 172);
    const [cx, cy] = [w / 2, h * 0.5 + Math.min(33 * u, h * 0.2)];
    const full = Math.min(100, 78 * ratio);
    const flat = sheet(0, 0, full, full / ratio, 0.62);
    const D = Math.max(34, flat(0, 1)[1] - flat(0, 0)[1]) + 6;
    const come = 1 - easeOut(span(p, 0, 0.1));
    const leave = easeIn(span(p, 0.76, 0.92));
    // Slowly down in two breaths of the pump, a little back, and then with everything it has.
    const gap = track(p, [0.09, 60], [0.27, 47], [0.3, 46.5], [0.44, 35], [0.495, 43, rise], [0.53, 0, (k) => k ** 2.6], [0.62, 0], [0.77, 62]);
    const force = track(p, [0.09, 0.08], [0.44, 0.42], [0.495, 0.3], [0.53, 1, easeIn], [0.62, 0.93], [0.7, 0.05]);
    const pressed = p >= 0.53;
    const kick = calm ? 0 : ringing(span(p, 0.53, 0.63), 3);
    const tremble = calm || p < 0.54 || p > 0.62 ? 0 : (chance(Math.floor(p * 400)) - 0.5) * 0.9;
    const hot = track(p, [0, 0.8], [0.53, 0.74], [0.6, calm ? 0.8 : 0.95], [0.8, 0.62]);
    const cold = glide(span(p, 0.8, 0.975));
    const go = glide(span(p, 0.77, 0.93));
    if (go === 1) return finish(s, hot * 0.92, cold);
    const above = -leave * (cy + 40 * u) - come * (cy + 40 * u);
    const below = (leave + come) * (h - cy + 110 * u);
    const H = 96;

    halo(g, cx, cy + below, 120 * u, 80 * u, 0.3 * hot * (1 - go));
    put(g, cx + tremble * u, cy, u, 0, () => {
      const bed = below / u + kick * 4;
      const f = D / 2;
      // Two guides behind everything. They leave with the bed.
      for (const side of [-1, 1]) {
        const x = side * 74;
        const high = below / u - H - 4;
        facet(g, INK, x - 8, high, x + 8, high, x + 8, bed + 8, x - 8, bed + 8);
        ([[-6.5, -3, 0.5], [-3, -0.5, 0.88], [-0.5, 3.5, 0.6], [3.5, 6.5, 0.3]] as const).forEach(([a, b, q]) => facet(g, iron(q, hot * 0.12), x + a, high, x + b, high, x + b, bed + 6, x + a, bed + 6));
      }
      // The bed.
      put(g, 0, bed, 1, 0, () => {
        const end = (h - cy) / u + 60;
        facet(g, INK, -80, -f - 5, 80, -f - 5, 93, f + 5, 93, end, -93, end, -93, f + 5);
        facet(g, iron(0.5, hot * 0.22), -78, -f - 3, 78, -f - 3, 91, f + 5, -91, f + 5);
        facet(g, iron(0.6, hot * 0.26), -78, -f - 3, -8, -f - 3, -36, f + 5, -91, f + 5);
        facet(g, iron(0.34, hot * 0.2), -91, f + 5, 91, f + 5, 91, end, -91, end);
        facet(g, iron(0.46, hot * 0.2), -91, f + 5, -52, f + 5, -66, end, -91, end);
        facet(g, iron(0.22, hot * 0.14), 60, f + 5, 91, f + 5, 91, end, 50, end);
        facet(g, iron(0.94, hot * 0.4), -91, f + 4, 91, f + 4, 91, f + 6, -20, f + 6, -24, f + 7.6, -31, f + 6, -91, f + 6);
        stripes(g, -91, f + 13, 182, 7, 7);
        for (const x of [-82, 82]) bolt(g, x, f + 29, 4);
      });
    });

    // The metal between them.
    const thick = track(p, [0.52, 7], [0.535, 2.5, easeOut], [0.78, 2.5], [0.88, 0]);
    const bulge = pressed ? 1 : 0.93;
    const home = homeward(s, go, { x: cx, y: cy + below + (kick * 4 - thick) * u, w: full * u, lean: 0.62 }, h * 0.03);
    const place = sheet(home.x, home.y, home.w * bulge, home.h * bulge, home.lean);
    halo(g, cx, cy + below, full * 0.72 * u, D * 0.9 * u, 0.6 * hot * (1 - span(p, 0.77, 0.83)), [255, 140, 50]);
    if (thick > 0) {
      const [a, b] = [place(0, 1), place(1, 1)];
      facet(g, heat(hot - 0.34), ...a, ...b, b[0], b[1] + thick * u * (1 - go), a[0], a[1] + thick * u * (1 - go));
    }
    if (pressed) {
      cover(s, place);
      outline(g, place, WHOLE);
      ignite(g, hot * 0.92, cold > 0 ? chill(home.x - home.w / 2, home.y - home.h / 2, home.w, home.h, cold) : undefined);
    } else dents(g, place, hot);

    put(g, cx + tremble * u, cy + above, u, 0, () => {
      const y = D / 2 + 2.5 + kick * 4 - gap;
      const near = hot * (1 - clamp01(gap / 60));
      if (p < 0.93) {
        put(g, 0, y, 1, 0, () => {
          // Sleeves on the guides.
          for (const side of [-1, 1]) {
            facet(g, INK, side * 62, -40, side * 86, -40, side * 86, -12, side * 62, -12);
            facet(g, iron(side < 0 ? 0.6 : 0.36), side * 62, -38, side * 84, -38, side * 84, -14, side * 62, -14);
            facet(g, iron(0.86), side * 62, -38, side * 84, -38, side * 84, -36, side * 62, -36);
          }
          ram(g, D, near, H + y);
        });
        // The head with the cylinder and the gauge.
        const top = -Math.max(H + 60, cy / u + 10);
        facet(g, INK, -26, top, 26, top, 26, -H + 14, -26, -H + 14);
        facet(g, RED[1], -24, top, 24, top, 24, -H + 12, -24, -H + 12);
        facet(g, RED[2], -24, top, -14, top, -14, -H + 12, -24, -H + 12);
        facet(g, RED[0], 12, top, 24, top, 24, -H + 12, 12, -H + 12);
        facet(g, iron(0.7), -26, -H + 9, 26, -H + 9, 24, -H + 14, -24, -H + 14);
        facet(g, INK, -93, -H - 22, 93, -H - 22, 93, -H + 5, -93, -H + 5);
        facet(g, iron(0.4), -91, -H - 20, 91, -H - 20, 91, -H + 3, -91, -H + 3);
        facet(g, iron(0.54), -91, -H - 20, -40, -H - 20, -56, -H + 3, -91, -H + 3);
        facet(g, iron(0.27), 56, -H - 20, 91, -H - 20, 91, -H + 3, 44, -H + 3);
        facet(g, iron(0.88), -91, -H - 20, 91, -H - 20, 91, -H - 18.4, -91, -H - 18.4);
        for (const x of [-82, 82]) bolt(g, x, -H - 8.5, 4);
        disc(g, INK, -44, -H - 4, 14);
        disc(g, iron(0.8), -44, -H - 4, 12.4);
        disc(g, '#fffaf0', -44, -H - 4, 10.4);
        g.beginPath();
        g.arc(-44, -H - 4, 8.4, -0.55, 0.62);
        g.strokeStyle = RED[1];
        g.lineWidth = 2.6;
        g.stroke();
        put(g, -44, -H - 4, 1, mix(-3.7, 0.35, force) + (calm ? 0 : kick * 0.5), () => facet(g, INK, -2.4, -1.2, 8.6, 0, -2.4, 1.2));
        disc(g, INK, -44, -H - 4, 1.8);
      }
    });

    // What escapes: light in the gap, then steam at both sides.
    const [sx, sy] = [full * 0.53 * u, cy + (D / 2 + 1) * u];
    if (p > 0.528 && p < 0.68) {
      const k = span(p, 0.53, 0.68);
      facet(g, heat(1 - k * 0.3), cx - 65 * u, sy + 1.2 * u, cx - 50 * u, sy - 1.4 * u * (1 - k), cx + 50 * u, sy - 1.4 * u * (1 - k), cx + 65 * u, sy + 1.2 * u, cx, sy + 3.4 * u);
      for (const side of [-1, 1]) spray(s, cx + side * sx, sy, span(p, 0.53, 0.68), { n: 20, reach: 62 * u, seed: 5 + side, dir: side > 0 ? 0.94 : 0.56, fan: 0.09 });
    }
    if (p > 0.53 && p < 0.86) {
      for (const side of [-1, 1]) {
        const lumps = Array.from({ length: 9 }, (_, i) => {
          const k = span(p, 0.53 + i * 0.013, 0.72 + i * 0.014 + chance(i, 3) * 0.02);
          const far = easeOut(k) * (18 + chance(i, 8) * 52);
          return puff(cx + side * (64 + far) * u, sy - (easeIn(k) * 34 + chance(i, 5) * 12 * k + (i % 3) * 2) * u, Math.sin(Math.PI * k ** 0.55) * (6 + chance(i, 4) * 7) * u, i);
        });
        cloud(g, lumps.flat(), 0.25 * (1 - span(p, 0.53, 0.7)));
      }
    }
  },
};

/* ---------- Pour ---------- */

/** Zero is the lip it pours over, the pot hangs to the left of it. */
const crucible = (g: Pen, tilt: number, full: number): void => {
  put(g, 0, 0, 1, (tilt * Math.PI) / 180, () => {
    trace(g, [6, -1, -4, 5, -9, 36, -16, 43, -40, 43, -47, 36, -53, -2, -53, -7, -4, -7, 6, -5]);
    g.fillStyle = iron(0.36, 0.1);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.stroke();
    facet(g, iron(0.56, 0.1), -53, -2, -38, -2, -35, 43, -40, 43, -47, 36);
    facet(g, iron(0.72, 0.1), -53, -2, -46, -2, -42, 40, -47, 36);
    facet(g, iron(0.22, 0.3), -16, 3, -4, 5, -9, 36, -16, 43, -21, 43);
    facet(g, heat(0.38 + full * 0.1), -48.5, 27, -7.6, 27, -9, 36, -16, 43, -40, 43, -47, 36);
    facet(g, heat(0.5 + full * 0.1), -48.5, 27, -36, 27, -34, 43, -40, 43, -47, 36);
    facet(g, iron(0.66, 0.2), -54, -7, -4, -7, 7, -5, 6, 0, -5, 3, -54, 3);
    facet(g, iron(0.95, 0.4), -54, -7, -4, -7, 7, -5, 6, -3.4, -4, -5, -54, -5);
    facet(g, INK, -51, 12, -6, 12, -6.6, 18, -50, 18);
    facet(g, iron(0.5), -51, 13, -6, 13, -6.4, 17, -50, 17);
  });
};

const pour: Forge = {
  ms: 3100,
  still: 0.42,
  cues: [
    [0.21, 'pour'],
    [0.42, 'pour'],
    [0.62, 'hiss'],
    [0.79, 'latch'],
    [0.95, 'ding'],
  ],
  draw(s) {
    const { g, w, h, p, rest, calm } = s;
    const ratio = rest.w / rest.h;
    const W = Math.min(w * 0.72, h * 0.53 * ratio);
    const u = Math.min(W, (W / ratio) * 1.33) / 100;
    const H = W / ratio;
    const need = H + 78 * u;
    const y0 = Math.min(h - H - 12 * u, (h - need) / 2 + 66 * u);
    const cx = w / 2;
    const come = 1 - easeOut(span(p, 0, 0.1));
    const go = glide(span(p, 0.81, 0.95));
    if (go === 1) return lay(s);
    const down = come * (h - y0 + 20 * u);
    const home = homeward(s, go, { x: cx, y: y0 + H / 2 + down, w: W, lean: 0 });
    const box: Box = { x: home.x - home.w / 2, y: home.y - home.h / 2, w: home.w, h: home.h };
    const open = glide(span(p, 0.78, 0.9)) * (w * 0.5 + 30 * u);
    const gate = cx - W * 0.2;
    const level = track(p, [0.235, 0], [0.62, 1.03, (k) => mix(k, glide(k), 0.35)]);
    const cooling = span(p, 0.6, 0.92);
    const wild = calm ? 0.35 : 1;

    halo(g, cx, box.y + box.h * 0.6, W * 0.9, H * 0.95, 0.42 * level * (1 - cooling));

    // The hollow of the mould, with the picture already cut into its back.
    if (p < 0.78) {
      g.fillStyle = '#2a1613';
      g.fillRect(box.x, box.y, box.w, box.h);
      lay(s, box, 0.16);
      g.fillStyle = 'rgb(22 8 8 / .55)';
      g.fillRect(box.x, box.y, box.w, box.h);
      facet(g, 'rgb(0 0 0 / .4)', box.x, box.y, box.x + box.w, box.y, box.x + box.w, box.y + 4 * u, box.x + 4 * u, box.y + 4 * u, box.x + 4 * u, box.y + box.h, box.x, box.y + box.h);
    }
    const surface = box.y + box.h * (1 - level);

    // The jet: its head falls, then its tail.
    const lip = y0 - 21 * u + down;
    const head = lip + drop(span(p, 0.19, 0.237)) * (surface - lip);
    const tail = lip + drop(span(p, 0.575, 0.62)) * (surface - lip);
    const jet = (q: number, fill: string): void => {
      const n = 10;
      const side = (dir: number): number[] =>
        Array.from({ length: n + 1 }, (_, i) => {
          const k = i / n;
          const y = mix(tail, head, k);
          const far = (y - lip) / (80 * u);
          return [gate + 1.5 * u * Math.min(1, far * 3) + Math.sin(k * 7 - p * 170) * 0.35 * u * wild + dir * u * q * (3.4 / (1 + far * 0.8)), y];
        }).flat();
      const back = side(-1);
      facet(g, fill, ...side(1), ...Array.from({ length: n + 1 }, (_, i) => back.slice((n - i) * 2, (n - i) * 2 + 2)).flat());
    };
    const running = p > 0.19 && p < 0.62;

    if (level > 0) {
      const steps = 28;
      const wave = (k: number): number => {
        const x = box.x + k * box.w;
        const calmDown = 1 - span(p, 0.58, 0.68);
        const under = running ? Math.exp(-(((x - gate) / (9 * u)) ** 2)) * 3.2 * Math.sin(p * 190) : 0;
        return surface + (Math.sin(k * 11 - p * 74) * 1.5 + Math.sin(k * 23 + p * 118) * 0.8 + under) * u * wild * calmDown;
      };
      g.save();
      if (p < 0.7) {
        g.beginPath();
        g.moveTo(box.x + box.w, box.y + box.h);
        g.lineTo(box.x, box.y + box.h);
        for (let i = 0; i <= steps; i++) g.lineTo(box.x + (i / steps) * box.w, wave(i / steps));
        g.closePath();
      } else {
        g.beginPath();
        g.rect(box.x, box.y, box.w, box.h);
      }
      g.clip();
      // The picture swims in the metal and comes to rest as it sets.
      const swim = (1 - glide(span(p, 0.45, 0.72))) * 2.6 * u * wild;
      if (swim > 0.05) {
        const rows = 44;
        for (let i = 0; i < rows; i++) {
          const dx = Math.sin(i * 0.52 - p * 62) * swim + Math.sin(i * 0.21 + p * 41) * swim * 0.7;
          g.drawImage(s.meme, 0, (i / rows) * s.meme.height, s.meme.width, s.meme.height / rows, box.x - swim * 1.8 + dx, box.y + (i / rows) * box.h, box.w + swim * 3.6, box.h / rows + 0.8);
        }
      } else g.drawImage(s.meme, box.x, box.y, box.w, box.h);
      if (cooling <= 0) {
        g.beginPath();
        g.rect(box.x, box.y, box.w, box.h);
        ignite(g, 0.96, [[box.x, surface + box.h * 0.75], [box.x, surface], mix(0.66, 0.96, span(p, 0.5, 0.6))]);
        g.beginPath();
        for (let i = 0; i <= steps; i++) g.lineTo(box.x + (i / steps) * box.w, wave(i / steps) + 0.6 * u);
        for (let i = steps; i >= 0; i--) g.lineTo(box.x + (i / steps) * box.w, wave(i / steps) + (3 + Math.sin(i * 1.7 + p * 60) * 0.8) * u);
        g.fillStyle = heat(1);
        g.fill();
      } else {
        // The cold comes from the edges: the heat is a stack of plates, the hottest on top, and all of them shrink to the middle.
        const plates = 6;
        const peak = mix(0.96, 0.7, cooling);
        for (let i = 0; i < plates; i++) {
          const q = 1.34 + (plates - i) * 0.15 - glide(cooling ** 0.8) * (1.36 + plates * 0.15);
          if (q <= 0) continue;
          const at: number[] = [];
          for (let j = 0; j < 22; j++) {
            const a = ((j + 0.5) / 22) * Math.PI * 2;
            const [c, d] = [Math.cos(a), Math.sin(a)];
            const r = (q * 0.5 * (0.94 + chance(j, i + 2) * 0.12)) / Math.max(Math.abs(c), Math.abs(d), (Math.abs(c) + Math.abs(d)) * 0.78);
            at.push(box.x + box.w / 2 + c * r * box.w, box.y + box.h / 2 + d * r * box.h);
          }
          g.save();
          trace(g, at);
          g.clip();
          lay(s, box);
          trace(g, at);
          ignite(g, (peak * (i + 1)) / plates);
          g.restore();
        }
      }
      g.restore();
    }
    if (running) {
      halo(g, gate, (head + lip) / 2, 16 * u, Math.max(1, (head - lip) * 0.8), 0.5);
      jet(1, heat(0.66));
      jet(0.72, heat(0.84));
      jet(0.36, heat(1));
      if (p > 0.235)
        for (let i = 0; i < (calm ? 2 : 4); i++) {
          const beat = p * 26 + i * 0.27;
          spray(s, gate + 1.5 * u, surface, beat % 1, { n: 5, reach: 17 * u, seed: Math.floor(beat) * 3 + i, fan: 0.17 });
        }
    }

    // The mould is two halves that meet in the middle, held by two clamps.
    const lit = level * (1 - cooling);
    if (p < 0.92)
      for (const side of [-1, 1]) {
        const slide = open * side;
        put(g, cx + slide, y0 + down + drop(span(p, 0.8, 0.92)) * 14 * u, u, 0, () => {
          const [a, b] = [(W / 2 / u) * side, H / u];
          const T = 9;
          // Upper bar: on the left it has the gate in it.
          const mouth = (gate - cx) / u;
          const beam = (l: number, r: number): void => {
            facet(g, INK, l - 1.4, -T - 1.4, r + 1.4, -T - 1.4, r + 1.4, 0, l - 1.4, 0);
            facet(g, iron(0.46, lit * 0.12), l, -T, r, -T, r, 0, l, 0);
            facet(g, iron(0.84, lit * 0.1), l, -T, r, -T, r, -T + 1.6, l, -T + 1.6);
            facet(g, iron(0.5, lit * 0.9), l, -1.6, r, -1.6, r, 0, l, 0);
          };
          if (side < 0) {
            beam(a - T, mouth - 5);
            beam(mouth + 5, 0);
            // What is left in the gate cools there, and goes with the mould.
            if (p > 0.61) facet(g, heat(0.92 * (1 - cooling)), mouth - 5, -5.4, mouth - 1, -6.4, mouth + 5, -5.2, mouth + 5, 0, mouth - 5, 0);
            // The funnel.
            facet(g, INK, mouth - 15.5, -T - 9.5, mouth - 9, -T - 9.5, mouth - 3.6, 0, mouth - 7, 0);
            facet(g, INK, mouth + 15.5, -T - 9.5, mouth + 9, -T - 9.5, mouth + 3.6, 0, mouth + 7, 0);
            facet(g, iron(0.7, 0.25), mouth - 14, -T - 8, mouth - 10, -T - 8, mouth - 4.6, 0, mouth - 6.4, 0);
            facet(g, iron(0.4, 0.45), mouth + 14, -T - 8, mouth + 10, -T - 8, mouth + 4.6, 0, mouth + 6.4, 0);
          } else beam(0, a + T);
          facet(g, INK, a, -T, a + side * (T + 1.4), -T, a + side * (T + 1.4), b + T + 1.4, 0, b + T + 1.4, 0, b, a, b);
          facet(g, iron(side < 0 ? 0.56 : 0.34, lit * 0.12), a, -T + 1.6, a + side * T, -T + 1.6, a + side * T, b + T, a, b);
          facet(g, iron(0.38, lit * 0.12), a, b, a + side * T, b + T, 0, b + T, 0, b);
          facet(g, iron(0.52, lit * 0.95), a, 0, a + side * 1.7, 0, a + side * 1.7, b + 1.7, 0, b + 1.7, 0, b, a, b);
          for (const y of [b * 0.24, b * 0.76]) bolt(g, a + side * T * 0.55, y, 2.6);
          bolt(g, a * 0.55, b + T * 0.55, 2.6);
          // One half of each clamp.
          for (const y of [b + T * 0.5, -T * 0.5]) facet(g, side < 0 ? RED[1] : RED[0], 0, y - 3.2, side * 9, y - 3.2, side * 11, y, side * 9, y + 3.2, 0, y + 3.2);
        });
      }

    // The pot comes, leans over, comes back and goes.
    const pot = track(p, [0.03, 1], [0.14, 0], [0.64, 0], [0.77, 1, easeIn]);
    if (pot < 1) {
      const tilt = track(p, [0.1, 0], [0.185, 50], [0.5, 74, (k) => k], [0.545, 78], [0.63, 10], [0.68, 0]);
      const sway = calm ? 0 : ringing(span(p, 0.12, 0.3), 1.4) * 3 + ringing(span(p, 0.6, 0.78), 1.4) * 4;
      const [x, y] = [gate - pot * (gate + 70 * u), lip - pot * 30 * u];
      // The yoke it turns in hangs from above.
      const a = (tilt * Math.PI) / 180;
      const [px, py] = [-28 * Math.cos(a) - 12 * Math.sin(a), -28 * Math.sin(a) + 12 * Math.cos(a)];
      put(g, x, y, u, (sway * Math.PI) / 180, () => {
        crucible(g, tilt, 1 - level);
        facet(g, INK, px - 5.5, py + 4, px - 5.5, -y / u - 30, px + 5.5, -y / u - 30, px + 5.5, py + 4);
        facet(g, iron(0.66), px - 4, py + 3, px - 4, -y / u - 30, px - 0.6, -y / u - 30, px - 0.6, py + 3);
        facet(g, iron(0.4), px - 0.6, py + 3, px - 0.6, -y / u - 30, px + 4, -y / u - 30, px + 4, py + 3);
        disc(g, INK, px, py, 7.6);
        disc(g, iron(0.72), px, py, 6);
        bolt(g, px, py, 3.4, a);
      });
    }

    if (p > 0.62 && p < 0.84) {
      const lumps = Array.from({ length: 10 }, (_, i) => {
        const k = span(p, 0.62 + (i % 5) * 0.012, 0.76 + chance(i, 2) * 0.07);
        const x = i < 5 ? gate + (chance(i, 6) - 0.5) * 16 * u : cx + W * (chance(i, 9) - 0.5) * 0.9;
        return puff(x + Math.sin(k * 4 + i) * 4 * u, y0 - (8 + easeOut(k) * (22 + chance(i, 7) * 20)) * u, Math.sin(Math.PI * k ** 0.6) * (3.4 + chance(i, 1) * 5) * u, i);
      });
      cloud(g, lumps.flat(), 0.3 * (1 - span(p, 0.62, 0.74)));
    }
  },
};

/* ---------- Quench ---------- */

/** A bent iron bar. */
const bar = (g: Pen, at: readonly number[], width: number, shade: number, warm = 0): void => {
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const line = (color: string, q: number, dx = 0, dy = 0): void => {
    g.beginPath();
    for (let i = 0; i < at.length; i += 2) g.lineTo(at[i]! + dx, at[i + 1]! + dy);
    g.strokeStyle = color;
    g.lineWidth = q;
    g.stroke();
  };
  line(INK, width + 2.8);
  line(iron(shade, warm), width);
  line(iron(shade + 0.32, warm), width * 0.3, -width * 0.16, -width * 0.22);
  g.restore();
};

/** Lifting tongs: the heavier the load, the harder they bite. Zero is the middle of the upper edge of the load, `half` is half its width. */
const tongs = (g: Pen, half: number, open: number, warm: number, up: number): void => {
  const P = 17;
  chain(g, 0, -up, -P - 27, 7, warm * 0.2);
  for (const side of [1, -1])
    put(g, 0, -P, 1, -side * open, () => {
      bar(g, [0, -26, -side * 13, -15, 0, 0, side * half * 0.62, P * 0.36, side * (half + 6.5), P - 4, side * (half + 7), P + 10, side * (half + 0.6), P + 13], 5.4, side > 0 ? 0.42 : 0.58, warm * 0.4);
    });
  bolt(g, 0, -P, 4.6);
};

/** Zero is the middle of the front rim. */
const trough = (g: Pen, half: number, floor: number, warm: number, part: 'back' | 'front'): void => {
  if (part === 'back') {
    facet(g, INK, -half + 6, -13.5, half - 6, -13.5, half + 2, 0, -half - 2, 0);
    facet(g, wood(0.16, warm * 0.6), -half + 8, -12, half - 8, -12, half - 5, -5, -half + 5, -5);
    // Water.
    const water = (a: Rgb, b: Rgb): string => rgb(between(a, b, warm));
    facet(g, water([34, 104, 134], [226, 92, 28]), -half + 7, -9, half - 7, -9, half - 1, 0, -half + 1, 0);
    facet(g, water([72, 158, 186], [255, 158, 62]), -half + 9, -8, half * 0.3, -8, half * 0.1, -4.4, -half + 5, -4.4);
    return;
  }
  const planks = 7;
  for (let i = 0; i < planks; i++) {
    const [a, b] = [-half + (i / planks) * half * 2, -half + ((i + 1) / planks) * half * 2];
    facet(g, wood(0.3 + chance(i, 5) * 0.2 - Math.abs(i - 2) * 0.035, warm * 0.12), a, 0, b, 0, b * 0.965, floor, a * 0.965, floor);
    facet(g, wood(0.62 - Math.abs(i - 2) * 0.05, warm * 0.14), a + 0.6, 0, a + 2, 0, (a + 2) * 0.965, floor, (a + 0.6) * 0.965, floor);
    facet(g, INK, b - 0.7, 0, b, 0, b * 0.965, floor, (b - 0.7) * 0.965, floor);
  }
  for (const y of [11, 38]) {
    facet(g, INK, -half - 2.6, y - 1.4, half + 2.6, y - 1.4, half + 2.2, y + 8.4, -half - 2.2, y + 8.4);
    facet(g, iron(0.42, warm * 0.12), -half - 1.4, y, half + 1.4, y, half + 1.2, y + 7, -half - 1.2, y + 7);
    facet(g, iron(0.56, warm * 0.16), -half - 1.4, y, -half * 0.4, y, -half * 0.5, y + 7, -half - 1.2, y + 7);
    facet(g, iron(0.84, warm * 0.2), -half - 1.4, y, half + 1.4, y, half + 1.4, y + 1.2, -half - 1.4, y + 1.2);
    for (const x of [-0.86, -0.43, 0, 0.43, 0.86]) bolt(g, x * half, y + 3.9, 1.7);
  }
  facet(g, INK, -half - 4.4, -2.6, half + 4.4, -2.6, half + 4.4, 6, -half - 4.4, 6);
  facet(g, iron(0.4, warm * 0.3), -half - 3, -1.2, half + 3, -1.2, half + 3, 4.6, -half - 3, 4.6);
  facet(g, iron(0.92, warm * 0.6), -half - 3, -1.2, half + 3, -1.2, half + 3, 0.4, half * 0.2, 0.4, half * 0.16, 2, half * 0.08, 0.4, -half - 3, 0.4);
};

const quench: Forge = {
  ms: 3100,
  still: 0.291,
  cues: [
    [0.03, 'chain'],
    [0.25, 'swish'],
    [0.276, 'hiss'],
    [0.4, 'hiss'],
    [0.62, 'swish'],
    [0.79, 'latch'],
    [0.94, 'ding'],
  ],
  draw(s) {
    const { g, w, h, p, rest, calm } = s;
    const ratio = rest.w / rest.h;
    const W = Math.min(w * 0.6, h * 0.42 * ratio);
    const H = W / ratio;
    const u = Math.min(W, H * 1.33) / 100;
    const cx = w / 2;
    const depth = Math.min(h * 0.35, H + 8 * u);
    const rim = h - depth + (easeIn(span(p, 0.76, 0.93)) + 1 - easeOut(span(p, 0, 0.1))) * h * 0.5;
    const water = rim - 4.6 * u;
    const half = Math.min(W / 2 / u + 27, w / 2 / u - 5);
    // Waits above the water, draws back a little, goes in at once, stays, comes up slowly because it is heavy with water.
    const hold = h - depth - H / 2 - 13 * u;
    const deep = hold + Math.min(H * 0.9, depth * 0.88) + 13 * u;
    const y = track(p, [0.02, -H / 2 - 30 * u], [0.17, hold, easeOut], [0.2, hold], [0.25, hold - 9 * u], [0.3, deep, (k) => k ** 2.1], [0.335, deep + 3 * u, rise], [0.4, deep - 3 * u], [0.5, deep], [0.7, hold]) + (calm ? 0 : (ringing(span(p, 0.7, 0.8), 1.5) * 2 + (p > 0.3 && p < 0.52 ? Math.sin(p * 260) * 0.35 : 0)) * u);
    const sway = (calm ? 0.4 : 1) * (ringing(span(p, 0.1, 0.26), 1.3) * 0.1 + ringing(span(p, 0.62, 0.78), 1.4) * 0.05);
    const hot = track(p, [0, 0.84], [0.29, 0.78], [0.44, 0, rise]);
    const go = glide(span(p, 0.79, 0.95));
    if (go === 1) return lay(s);
    const home = homeward(s, go, { x: cx, y, w: W, lean: 0 });
    const under = span(p, 0.274, 0.3) * hot;

    halo(g, home.x, home.y, W * 0.85, H * 1.05, 0.55 * hot * (1 - span(p, 0.275, 0.31)));
    halo(g, cx, water, W * 0.8, H * 0.5, 0.6 * under);
    if (p < 0.94) put(g, cx, rim, u, 0, () => trough(g, half, (h - rim) / u + 6, Math.max(under, hot * 0.3 * span(p, 0.05, 0.17)), 'back'));

    // The load, down to the line of the water.
    const load = (paint: () => void): void =>
      put(g, cx, y - H / 2 - 40 * u, 1, sway, () => {
        g.translate(-cx, -(y - H / 2 - 40 * u));
        paint();
      });
    g.save();
    if (go === 0) {
      g.beginPath();
      g.rect(-w, -h, w * 3, water + h);
      g.clip();
    }
    load(() => {
      const box: Box = { x: home.x - home.w / 2, y: home.y - home.h / 2, w: home.w, h: home.h };
      if (go < 1) facet(g, hot > 0.05 ? heat(hot - 0.3) : iron(0.3), box.x + box.w, box.y, box.x + box.w + 2.2 * u * (1 - go), box.y + 1.6 * u, box.x + box.w + 2.2 * u * (1 - go), box.y + box.h + 1.6 * u, box.x + 2.2 * u, box.y + box.h + 1.6 * u, box.x, box.y + box.h, box.x + box.w, box.y + box.h);
      lay(s, box);
      g.beginPath();
      g.rect(box.x, box.y, box.w, box.h);
      ignite(g, hot);
      // Water runs down the picture and takes its shine along.
      const run = span(p, 0.56, 0.84);
      if (run > 0 && run < 1) {
        g.beginPath();
        g.rect(box.x, box.y, box.w, box.h);
        g.clip();
        for (let i = 0; i < 9; i++) {
          const x = box.x + (chance(i, 31) * 0.94 + 0.03) * box.w;
          const k = drop(span(run, chance(i, 12) * 0.25, 0.6 + chance(i, 13) * 0.4));
          const [a, b] = [box.y + box.h * (k * 1.5 - 0.5), box.y + box.h * k * 1.12];
          const q = (0.8 + chance(i, 14) * 1.3) * u;
          facet(g, 'rgb(214 246 255 / .55)', x - q * 0.4, a, x + q * 0.4, a, x + q, b - q, x, b + q, x - q, b - q);
        }
      }
    });
    g.restore();

    // The tongs let go when the picture is ready to fly.
    const lift = easeIn(span(p, 0.8, 0.92)) * (y + 40 * u);
    if (p < 0.92 && y < rim + H) load(() => put(g, cx, y - H / 2 - lift, u, 0, () => tongs(g, W / 2 / u, track(p, [0.76, 0], [0.81, 0.32, easeOut]), hot, (y - H / 2) / u + 60)));

    // Drops under the edge while it hangs over the water.
    if (p > 0.6 && p < 0.84)
      for (let i = 0; i < 10; i++) {
        const k = span(p, 0.6 + chance(i, 21) * 0.13, 0.69 + chance(i, 21) * 0.13);
        const from = y + H / 2;
        if (k <= 0 || k >= 1 || from > water) continue;
        const [x, q] = [cx + (chance(i, 22) - 0.5) * W * 0.92, (0.9 + chance(i, 23)) * u];
        const at = mix(from, water, drop(k));
        facet(g, i % 3 ? '#8fd6e8' : '#e8fbff', x, at - q * 2.4, x + q, at, x, at + q, x - q, at);
      }

    if (p < 0.94) {
      put(g, cx, rim, u, 0, () => trough(g, half, (h - rim) / u + 6, Math.max(under, 0), 'front'));
      // Bubbles where the water boils.
      const boil = span(p, 0.276, 0.31) * (1 - span(p, 0.52, 0.66));
      if (boil > 0)
        for (let i = 0; i < 22; i++) {
          const beat = p * (calm ? 18 : 34) + chance(i, 41);
          const k = beat % 1;
          const x = cx + (chance(i + Math.floor(beat) * 22, 42) - 0.5) * (half - 6) * 2 * u;
          const q = (1.4 + chance(i, 43) * 2.8) * easeOut(k) * boil * u;
          disc(g, 'rgb(232 251 255 / .9)', x, rim - 5 * u, q);
          disc(g, rgb(between([94, 178, 204], [255, 150, 60], under)), x + q * 0.12, rim - 4.7 * u, q * 0.74);
        }
    }
    // The splash, then a wall of steam that opens again when the meme comes up.
    const hit = span(p, 0.274, 0.42);
    for (const side of [-1, 1]) spray(s, cx + side * W * 0.42, water, hit, { n: 22, reach: 60 * u, seed: 60 + side, dir: side > 0 ? 0.84 : 0.66, fan: 0.1, wet: true });
    const full = easeOut(span(p, 0.272, 0.35)) * (1 - glide(span(p, 0.58, 0.76)));
    if (full > 0) {
      const part = glide(span(p, 0.54, 0.76));
      const lumps: Lump[] = [];
      const n = 26;
      for (let i = 0; i < n; i++) {
        const beat = p * (calm ? 2.6 : 4.6) + i / n;
        const k = beat % 1;
        const id = i + Math.floor(beat) * n;
        const x = (chance(id, 51) - 0.5) * 2;
        const size = Math.sin(Math.PI * k ** 0.62) * (12 + chance(id, 53) * 11) * full;
        if (size > 0.5) lumps.push(...puff(cx + (x * (W * 0.52 + 6 * u) + Math.sign(x) * part * W * 0.5) * (1 + k * 0.18), water - (k * (H / u + 14) * mix(0.5, 1, full) - 3) * u, size * u, id % 50));
      }
      // Two layers, so that the front one has an outline against the back one.
      const half = Math.floor(lumps.length / 10) * 5;
      cloud(g, lumps.slice(0, half), under * 0.85 + 0.12);
      cloud(g, lumps.slice(half), under * 0.85);
    }
  },
};

/* ---------- Rollers ---------- */

/** A wheel with teeth. */
const gear = (g: Pen, x: number, y: number, r: number, turn: number, shade: number): void => {
  const n = 12;
  const teeth = (q: number): number[] => {
    const at: number[] = [];
    for (let i = 0; i < n; i++)
      for (const [da, rr] of [[-0.3, 0.86], [-0.16, 1.12], [0.16, 1.12], [0.3, 0.86]] as const) at.push(x + Math.cos(turn + ((i + da) / n) * Math.PI * 2) * r * rr * q, y + Math.sin(turn + ((i + da) / n) * Math.PI * 2) * r * rr * q);
    return at;
  };
  trace(g, teeth(1));
  g.strokeStyle = INK;
  g.lineWidth = 2.8;
  g.lineJoin = 'round';
  g.stroke();
  g.fillStyle = iron(shade);
  g.fill();
  disc(g, iron(shade - 0.18), x, y, r * 0.66);
  for (let i = 0; i < 4; i++) put(g, x, y, 1, turn + (i * Math.PI) / 2, () => facet(g, iron(shade + 0.08), r * 0.1, -r * 0.13, r * 0.74, -r * 0.1, r * 0.74, r * 0.1, r * 0.1, r * 0.13));
  bolt(g, x, y, r * 0.3, turn);
};

const rollers: Forge = {
  ms: 3000,
  still: 0.52,
  cues: [
    [0.06, 'motor'],
    [0.16, 'gears'],
    [0.32, 'motor'],
    [0.38, 'gears'],
    [0.56, 'gears'],
    [0.69, 'latch'],
    [0.72, 'hiss'],
    [0.95, 'ding'],
  ],
  draw(s) {
    const { g, w, h, p, rest, calm, meme } = s;
    const ratio = rest.w / rest.h;
    const W = Math.min(w * 0.64, h * 0.63 * ratio);
    const H = W / ratio;
    const u = Math.min(W, H * 1.33) / 100;
    const R = 13;
    const cx = w / 2;
    const nip = Math.min(h - H - 13 * u, h / 2 - H / 2 + 10 * u);
    const away = -(easeIn(span(p, 0.75, 0.9)) + 1 - easeOut(span(p, 0, 0.1))) * (nip + 2.4 * R * u);
    // Heavy rolls need time to start; then they run evenly.
    const fed = track(p, [0.09, 0], [0.2, 0.07, drop], [0.6, 0.93, (k) => k], [0.68, 1, rise]);
    const turn = (fed * H) / (R * u);
    const slip = track(p, [0.68, 0], [0.735, 11, drop], [0.76, 9.4, rise], [0.785, 11, drop]) * u;
    const cold = span(p, 0.34, 0.95);
    const go = glide(span(p, 0.79, 0.94));
    // It cools from the end that came out first: the front climbs from the lower edge.
    const climb = (box: Box, k: number): Front => {
      const from = box.y + box.h - (glide(k) * 1.75 - 0.75) * box.h;
      return [[box.x, from], [box.x, from - 0.75 * box.h]];
    };
    if (go === 1) return finish(s, 0.74, cold, climb(rest, cold));
    const [left, right] = [cx - W / 2, cx + W / 2];
    const rumble = calm || p < 0.1 || p > 0.68 ? 0 : Math.sin(p * 900) * 0.18 * u;

    halo(g, cx, nip + H * 0.3, W * 0.85, H * 0.8, 0.42 * span(p, 0.1, 0.3) * (1 - span(p, 0.6, 0.85)));

    const roll = (y: number, spin: number, print: boolean): void => {
      const [a, b] = [-W / 2 / u - 5, W / 2 / u + 5];
      facet(g, INK, a - 9, y - R * 0.5 - 1.4, b + 9, y - R * 0.5 - 1.4, b + 9, y + R * 0.5 + 1.4, a - 9, y + R * 0.5 + 1.4);
      facet(g, iron(0.5), a - 9, y - R * 0.5, b + 9, y - R * 0.5, b + 9, y + R * 0.5, a - 9, y + R * 0.5);
      facet(g, INK, a - 1.4, y - R - 1.4, b + 1.4, y - R - 1.4, b + 1.4, y + R + 1.4, a - 1.4, y + R + 1.4);
      const bands = 10;
      for (let i = 0; i < bands; i++) {
        const [t0, t1] = [(i / bands - 0.5) * Math.PI, ((i + 1) / bands - 0.5) * Math.PI];
        const mid = (t0 + t1) / 2;
        const [y0, y1] = [y + Math.sin(t0) * R, y + Math.sin(t1) * R];
        const warm = print ? Math.max(0, Math.sin(mid)) ** 3 * 0.8 * span(p, 0.12, 0.2) * (1 - span(p, 0.66, 0.74)) : 0;
        facet(g, iron(0.2 + 0.62 * Math.max(0, Math.cos(mid + 0.75)) ** 1.6, warm), a, y0, b, y0, b, y1 + 0.2, a, y1 + 0.2);
        // The picture is cut into the upper roll: what turns down to the gap is printed next.
        if (print) {
          const v = 1 - fed - ((Math.PI / 2 - mid) * R * u) / H;
          const dv = (((t1 - t0) * R) / H) * u;
          if (v > dv / 2 && v < 1 - dv / 2 && p < 0.72) {
            g.save();
            g.globalCompositeOperation = 'multiply';
            g.globalAlpha *= 0.62;
            g.drawImage(meme, 0, (v - dv / 2) * meme.height, meme.width, dv * meme.height, -W / 2 / u, y0, W / u, y1 - y0 + 0.2);
            g.restore();
          }
        }
      }
      // Marks on the collars show that it turns.
      for (let i = 0; i < 6; i++) {
        const t = (((spin + (i / 6) * Math.PI * 2) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (t > Math.PI) continue;
        const [y0, y1] = [y - Math.cos(t) * R, y - Math.cos(Math.min(Math.PI, t + 0.3)) * R];
        for (const x of [a, b - 3]) facet(g, RED[i % 3 ? 1 : 2], x, y0, x + 3, y0, x + 3, y1, x, y1);
      }
      facet(g, 'rgb(12 4 8 / .5)', a + 3, y - R, a + 3.8, y - R, a + 3.8, y + R, a + 3, y + R);
      facet(g, 'rgb(12 4 8 / .5)', b - 3.8, y - R, b - 3, y - R, b - 3, y + R, b - 3.8, y + R);
    };
    const pillar = (side: number): void => {
      const x = side * (W / 2 / u + 13);
      const top = -nip / u - 40;
      facet(g, INK, x - 9.4, top, x + 9.4, top, x + 9.4, 2 * R + 6, x + 6, 2 * R + 11, x - 6, 2 * R + 11, x - 9.4, 2 * R + 6);
      facet(g, iron(side < 0 ? 0.46 : 0.34), x - 8, top, x + 8, top, x + 8, 2 * R + 5, x + 5, 2 * R + 9.4, x - 5, 2 * R + 9.4, x - 8, 2 * R + 5);
      facet(g, iron(side < 0 ? 0.62 : 0.46), x - 8, top, x - 3, top, x - 3, 2 * R + 9.4, x - 5, 2 * R + 9.4, x - 8, 2 * R + 5);
      facet(g, iron(0.22), x + 4, top, x + 8, top, x + 8, 2 * R + 5, x + 5, 2 * R + 9.4, x + 4, 2 * R + 9.4);
      stripes(g, x - 8, 2 * R - 4, 16, 4.4, 4);
    };

    if (p < 0.92)
      put(g, cx, nip + away + rumble, u, 0, () => {
        roll(R * 0.92, turn, false);
      });

    // The sheet leaves the gap towards us and bends down over the lower roll.
    if (go < 1 && fed > 0) {
      const B = 9 * u;
      const rows = 56;
      const drift = calm ? 0 : Math.sin(p * 34) * 0.5 * u * (1 - span(p, 0.6, 0.7));
      const depth = (d: number): number => (d < B ? ((1 - Math.cos((d / B) * (Math.PI / 2))) * B * 2) / Math.PI : (B * 2) / Math.PI + d - B);
      const out = (v: number): number => (v - (1 - fed)) * H + slip;
      const flat = homeward(s, go, { x: cx, y: nip + depth(out(0.5)), w: W, lean: 0 });
      g.save();
      if (go > 0) g.drawImage(meme, flat.x - flat.w / 2, flat.y - flat.h / 2, flat.w, flat.h);
      else
        for (let i = 0; i < rows; i++) {
          const [a, b] = [out(i / rows), out((i + 1) / rows)];
          if (b <= 0) continue;
          const y0 = nip + depth(Math.max(0, a));
          const wide = 1 + 0.018 * Math.sin((Math.min(1, Math.max(0, a) / B) * Math.PI) / 2);
          g.drawImage(meme, 0, (i / rows) * meme.height, meme.width, meme.height / rows, cx - (W * wide) / 2 + drift * (Math.max(0, a) / H), y0, W * wide, nip + depth(b) - y0 + 0.8);
        }
      const [top, low] = go > 0 ? [flat.y - flat.h / 2, flat.y + flat.h / 2] : [nip + depth(Math.max(0, out(0))), nip + depth(out(1))];
      g.beginPath();
      if (go > 0) g.rect(flat.x - flat.w / 2, top, flat.w, flat.h);
      else g.rect(left - W * 0.01, top, W * 1.02 + drift, low - top + 0.8);
      ignite(g, 0.74, climb({ x: cx, y: low - flat.h, w: flat.w, h: flat.h }, cold));
      // Right behind the gap it is still nearly white.
      const fresh = 1 - span(p, 0.6, 0.72);
      if (fresh > 0) {
        const f = g.createLinearGradient(0, nip, 0, nip + 26 * u);
        f.addColorStop(0, rgb([255, 232, 168], 0.95 * fresh));
        f.addColorStop(0.4, rgb([255, 206, 110], 0.5 * fresh));
        f.addColorStop(1, rgb([255, 180, 70], 0));
        g.fillStyle = f;
        g.fill();
      }
      // Under the roll it lies in the shade.
      if (go === 0) facet(g, 'rgb(40 8 4 / .3)', left, nip, right, nip, right, nip + 3.4 * u, left, nip + 3.4 * u);
      g.restore();
    }

    if (p < 0.92)
      put(g, cx, nip + away - rumble, u, 0, () => {
        pillar(-1);
        pillar(1);
        roll(-R, turn, true);
        // Light in the gap.
        const lit = span(p, 0.1, 0.16) * (1 - span(p, 0.66, 0.7));
        if (lit > 0) facet(g, heat(0.92 * lit), -W / 2 / u - 2, -0.9, W / 2 / u + 2, -0.9, W / 2 / u + 2, 0.5, -W / 2 / u - 2, 0.5);
        const x = W / 2 / u + 14;
        gear(g, x, R * 0.98, R * 0.98, -turn + Math.PI / 12, 0.44);
        gear(g, x, -R, R * 0.98, turn, 0.56);
        for (const y of [-R, R * 0.95]) {
          disc(g, INK, -x + 1, y, 8.4);
          disc(g, iron(0.7), -x + 1, y, 7);
          bolt(g, -x + 1, y, 5, y < 0 ? turn : -turn);
        }
      });
    if (p > 0.12 && p < 0.7)
      for (let i = 0; i < (calm ? 2 : 5); i++) {
        const beat = p * 15 + i / 5;
        const id = Math.floor(beat) * 5 + i;
        spray(s, cx + (chance(id, 71) - 0.5) * W, nip, beat % 1, { n: 4, reach: 34 * u, seed: id, dir: 0.25, fan: 0.24 });
      }
  },
};

/* ---------- Kiln ---------- */

const ARCH = [-36, -22, -36, -56, -27, -68, -11, -74, 11, -74, 27, -68, 36, -56, 36, -22] as const;
/** The same arch, larger or smaller around its middle. */
const arch = (q: number, add = 0): number[] => ARCH.map((v, i) => (i % 2 ? (v + 22) * q - 22 + (v < -22 ? -add : add) : v * q + Math.sign(v) * add));

/** Bricks, iron belts and a flue. Zero is the middle of the ground it stands on. */
const oven = (g: Pen, warm: number): void => {
  facet(g, INK, -15, -132, 15, -132, 15, -124, 12, -124, 12, -100, -12, -100, -12, -124, -15, -124);
  facet(g, iron(0.4), -10.6, -126, 10.6, -126, 10.6, -100, -10.6, -100);
  facet(g, iron(0.62), -10.6, -126, -4, -126, -4, -100, -10.6, -100);
  facet(g, iron(0.56), -13.6, -130.6, 13.6, -130.6, 13.6, -125.4, -13.6, -125.4);
  const body = [-60, 0, -60, -72, -50, -97, -27, -113, 27, -113, 50, -97, 60, -72, 60, 0];
  trace(g, body);
  g.strokeStyle = INK;
  g.lineWidth = 3.4;
  g.lineJoin = 'round';
  g.stroke();
  g.save();
  g.clip();
  g.fillStyle = '#3a1614';
  g.fillRect(-62, -115, 124, 116);
  const clay = material([[62, 24, 22], [104, 42, 34], [140, 62, 46], [178, 90, 64], [214, 132, 96]]);
  for (let row = 0; row < 13; row++)
    for (let i = 0; i < 9; i++) {
      const x = -68 + i * 15.6 + (row % 2) * 7.8;
      const y = -9 - row * 8.7;
      const near = 1 - clamp01(Math.hypot(x + 7, y + 44) / 62);
      facet(g, clay(0.24 + chance(row * 9 + i, 3) * 0.26 - (x + 7) * 0.0028 - y * 0.0007, warm * near * 0.75), x, y, x + 14.2, y, x + 14.2, y + 7.3, x, y + 7.3);
    }
  facet(g, 'rgb(20 4 8 / .32)', 34, 0, 62, 0, 62, -115, 20, -115, 42, -90, 48, -66);
  g.restore();
  // Belts and the step.
  for (const y of [-88, -8]) {
    const half = y < -50 ? 54.4 : 61.5;
    facet(g, INK, -half - 1.4, y - 1.4, half + 1.4, y - 1.4, half + 3, y + 7.4, -half - 3, y + 7.4);
    facet(g, iron(0.42, warm * 0.15), -half, y, half, y, half + 1.6, y + 6, -half - 1.6, y + 6);
    facet(g, iron(0.84, warm * 0.2), -half, y, half, y, half, y + 1.2, -half, y + 1.2);
    for (const x of [-0.84, -0.42, 0.42, 0.84]) bolt(g, x * half, y + 3.4, 1.6);
  }
  // The frame of the mouth.
  facet(g, INK, ...arch(1, 7.4));
  facet(g, iron(0.4, warm * 0.3), ...arch(1, 6));
  facet(g, iron(0.66, warm * 0.4), ...arch(1, 6).slice(0, 10), ...arch(1, 3.4).slice(0, 10).reduce<number[]>((at, _, i, all) => (i % 2 ? at : [all[i]!, all[i + 1]!, ...at]), []));
  facet(g, iron(0.6, warm * 0.8), ...arch(1, 1.6));
};

/** What is behind the door. */
const fire = (g: Pen, p: number, calm: boolean): void => {
  g.save();
  trace(g, arch(1));
  g.clip();
  g.fillStyle = heat(0.42);
  g.fillRect(-40, -80, 80, 62);
  facet(g, heat(0.56), ...arch(0.82));
  facet(g, heat(0.7), ...arch(0.62));
  // Tongues of flame along the back wall.
  for (const [n, size, k] of [[7, 30, 0.76], [6, 21, 0.9], [5, 13, 1]] as const)
    for (let i = 0; i < n; i++) {
      const x = -31 + ((i + 0.5) / n) * 62;
      const beat = Math.sin(p * (calm ? 26 : 74) + i * 2.3 + n);
      const [y, r] = [-28, 34 / n];
      facet(g, heat(k), x - r, y, x - r * 0.8, y - size * 0.4, x + beat * r * 0.6, y - size * (0.82 + 0.3 * Math.sin(p * (calm ? 34 : 96) + i * 1.7)), x + r * 0.85, y - size * 0.36, x + r, y);
    }
  facet(g, heat(0.82), -40, -20, -31, -30, 31, -30, 40, -20);
  facet(g, heat(0.94), -22, -20, -15, -30, 15, -30, 22, -20);
  g.restore();
};

/** The iron door on its left hinge, `turn` 0 closed, 1 straight at us, more shows its inner side. */
const door = (g: Pen, turn: number, warm: number, latch: number): void => {
  const a = (turn * Math.PI) / 2;
  const at = (...v: readonly number[]): number[] => {
    const out: number[] = [];
    for (let i = 0; i < v.length; i += 2) {
      const far = v[i]! + 38;
      const near = 1 + (Math.sin(a) * far) / 210;
      out.push(-38 + far * Math.cos(a) * near, -46 + (v[i + 1]! + 46) * near);
    }
    return out;
  };
  const inside = turn > 1;
  const leaf = arch(1, 2);
  const front = (fill: string, ...v: number[]): void => facet(g, fill, ...at(...v));
  // How thick it is shows on its free side.
  front(INK, ...arch(1, 3.6));
  if (inside) {
    front(iron(0.3, warm * 0.5), ...leaf);
    front(iron(0.2, warm * 0.6), ...arch(0.84));
    front(iron(0.36, warm * 0.6), ...arch(0.84).slice(0, 6), 4, -72, -14, -22);
    // Braces, and the heat that licks around its free side.
    for (const y of [-58, -36]) {
      front(iron(0.5, warm * 0.7), -36, y, 36, y, 36, y + 5, -36, y + 5);
      front(iron(0.74, warm * 0.8), -36, y, 36, y, 36, y + 1.2, -36, y + 1.2);
      for (const x of [-27, 0, 27]) {
        const [bx, by] = at(x, y + 2.8);
        disc(g, iron(0.7, warm), bx!, by!, 1.4);
      }
    }
    return;
  }
  front(iron(0.38, warm * 0.08), ...leaf);
  front(iron(0.5, warm * 0.08), -38, -20, -38, -57, -28, -70, -12, -76, -2, -76, -16, -20);
  front(iron(0.26, warm * 0.08), 38, -20, 38, -57, 30, -67, 22, -20);
  for (const y of [-60, -34]) {
    front(INK, -39, y - 1.2, 37, y - 1.2, 37, y + 7.2, -39, y + 7.2);
    front(iron(0.56), -38, y, 36, y, 36, y + 6, -38, y + 6);
    front(iron(0.88), -38, y, 36, y, 36, y + 1.2, -38, y + 1.2);
    for (const x of [-30, -10, 10, 28]) {
      const [bx, by] = at(x, y + 3.4);
      if (Math.cos(a) > 0.3) bolt(g, bx!, by!, 1.7);
    }
  }
  // A slot to look through, and light in it.
  front(INK, -13, -51, 13, -51, 13, -41, -13, -41);
  for (const x of [-10.5, -4, 2.5]) front(heat(0.78), x, -49.4, x + 4.8, -49.4, x + 4.8, -42.6, x, -42.6);
  // The latch.
  const [lx, ly] = at(31, -45);
  put(g, lx!, ly!, 1, -latch * 1.1, () => {
    if (Math.cos(a) < 0.15) return;
    g.scale(Math.max(0.2, Math.cos(a)), 1);
    facet(g, INK, -4, -4, 16, -3.4, 16, 3.4, -4, 4);
    facet(g, RED[1], -2.6, -2.6, 14.6, -2, 14.6, 2, -2.6, 2.6);
    facet(g, RED[2], -2.6, -2.6, 14.6, -2, 14.6, -0.6, -2.6, -1);
  });
};

const kiln: Forge = {
  ms: 3100,
  still: 0.585,
  cues: [
    [0.125, 'latch'],
    [0.2, 'fire'],
    [0.42, 'swish'],
    [0.56, 'fire'],
    [0.74, 'swish'],
    [0.78, 'hiss'],
    [0.95, 'ding'],
  ],
  draw(s) {
    const { g, w, h, p, rest, calm } = s;
    const ratio = rest.w / rest.h;
    const u = Math.min(h / 138, w / 134);
    const cx = w / 2;
    const ground = Math.min(h * 0.96, h / 2 + 76 * u);
    const away = (easeIn(span(p, 0.76, 0.92)) + 1 - easeOut(span(p, 0, 0.1))) * (ground + 20 * u);
    const turn = track(p, [0.14, 0], [0.18, 0.07], [0.37, 1.52, (k) => k * k * (3 - 2 * k)]) + (calm ? 0 : ringing(span(p, 0.36, 0.5), 1.6) * 0.06);
    const lit = clamp01(turn / 1.1) * (1 - span(p, 0.8, 0.92));
    const flicker = 1 + (calm ? 0.02 : 0.07) * Math.sin(p * 120) * Math.sin(p * 47 + 1);
    // The peel goes in for it, and comes back with it.
    const reach = track(p, [0.31, 2.1], [0.46, -0.04]);
    const slide = track(p, [0.46, 0], [0.485, -0.05], [0.715, 1]);
    const hot = track(p, [0, 0.95], [0.49, 0.9], [0.73, 0.62]);
    const cold = glide(span(p, 0.77, 0.975));
    const go = glide(span(p, 0.75, 0.92));
    if (go === 1) return finish(s, hot, cold);

    halo(g, cx, ground - 46 * u + away, 120 * u, 96 * u, (0.12 + 0.5 * lit) * flicker);
    if (p < 0.93)
      put(g, cx, ground + away, u, 0, () => {
        oven(g, lit * flicker);
        fire(g, p, calm);
        facet(g, 'rgb(24 4 6 / .55)', ...arch(1).slice(0, 6), ...arch(0.9).slice(0, 6).reduce<number[]>((at, _, i, all) => (i % 2 ? at : [all[i]!, all[i + 1]!, ...at]), []));
      });
    // The light falls out of the mouth and spreads on the ground: three wedges, so its edge is soft.
    if (lit > 0 && p < 0.93)
      put(g, cx, ground + away, u, 0, () => {
        const end = Math.max(30, (h - ground) / u + 30) * clamp01(lit * 1.2);
        const f = g.createLinearGradient(0, -22, 0, end);
        f.addColorStop(0, rgb([255, 190, 90], 0.34 * lit * flicker));
        f.addColorStop(1, rgb([255, 120, 36], 0));
        const gapEnd = mix(-36, 36, clamp01(turn));
        for (const q of [0.35, 0.8, 1.35]) {
          trace(g, [-36, -22, gapEnd, -22, gapEnd + end * q * clamp01(turn), end, -36 - end * q, end]);
          g.fillStyle = f;
          g.fill();
        }
      });
    const leaf = (): void => {
      if (p < 0.93) put(g, cx, ground + away, u, 0, () => door(g, turn, lit, track(p, [0.1, 0], [0.13, 1, drop], [0.16, 0.9])));
    };
    // Open, it is behind the peel; while it still covers the mouth, it is in front of everything.
    if (turn > 1) leaf();

    // The peel: deep in the fire at first, then right in front of us.
    const wide = track(slide, [-1, 52], [0, 54], [1, 84, (k) => k]) * Math.min(1, ratio * 0.95);
    const lean = mix(0.76, 0.42, clamp01(slide));
    const near = Math.min(-14, (h - ground) / u - (wide / ratio) * 0.5);
    const jerk = calm ? 0 : ringing(span(p, 0.7, 0.77), 1.2) * 2;
    const from = { x: cx, y: ground + (mix(-34, near, clamp01(slide)) + jerk) * u + (1 - easeOut(span(p, 0, 0.1))) * (ground + 20 * u), w: wide * u, lean };
    const pull = easeIn(span(p, 0.74, 0.88)) * (h - from.y + wide * u);
    if (p > 0.31 && p < 0.9) {
      g.save();
      const inside = p < 0.46 ? reach : slide;
      if (inside < 0.35) {
        g.beginPath();
        put(g, cx, ground, u, 0, () => {
          const v = arch(1);
          for (let i = 0; i < v.length; i += 2) g.lineTo(v[i]!, v[i + 1]!);
          g.lineTo(200, -22);
          g.lineTo(200, 400);
          g.lineTo(-200, 400);
          g.lineTo(-200, -22);
        });
        g.clip();
      }
      // Empty on its way in: as large as it will be with the load at the same place.
      const size = mix(54, 84, clamp01(inside)) * Math.min(1, ratio * 0.95) * u;
      const deep = ground + (mix(-34, near, inside) + (inside > 1 ? (inside - 1) * 50 : 0) + jerk) * u;
      const tilt = mix(0.76, 0.42, clamp01(inside));
      const blade = sheet(cx, deep + pull + 1.4 * u, size * 1.13, (size / ratio) * 1.16, tilt);
      const light = 0.5 * (1 - clamp01(inside)) + (p < 0.46 ? 0.1 : hot * 0.3);
      // The handle comes at us, so it grows on its way.
      const [ax, ay] = blade(0.5, 0.97);
      const end = h + 20 * u + pull;
      const q = mix(3.4, 5.6, clamp01(inside)) * u;
      facet(g, INK, ax - q - 1.2 * u, ay, ax + q + 1.2 * u, ay, ax + q * 1.7 + 1.2 * u, end, ax - q * 1.7 - 1.2 * u, end);
      facet(g, wood(0.46, light * 0.5), ax - q, ay, ax + q, ay, ax + q * 1.7, end, ax - q * 1.7, end);
      facet(g, wood(0.74, light * 0.5), ax - q, ay, ax - q * 0.3, ay, ax - q * 0.5, end, ax - q * 1.7, end);
      const plank: Point[] = [[0.06, 0], [0.94, 0], [1, 0.08], [1, 0.88], [0.86, 1], [0.6, 1.04], [0.4, 1.04], [0.14, 1], [0, 0.88], [0, 0.08]];
      outline(g, sheet(from.x, deep + pull + 3 * u, size * 1.13, (size / ratio) * 1.16, tilt), plank);
      g.fillStyle = wood(0.14, light * 0.3);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 2.4 * u;
      g.lineJoin = 'round';
      g.stroke();
      outline(g, blade, plank);
      g.fillStyle = wood(0.6, light * 0.8);
      g.fill();
      outline(g, blade, [[0.06, 0], [0.36, 0], [0.33, 1.02], [0.14, 1], [0, 0.88], [0, 0.08]]);
      g.fillStyle = wood(0.74, light * 0.8);
      g.fill();
      outline(g, blade, [[0.7, 0], [0.94, 0], [1, 0.08], [1, 0.88], [0.86, 1], [0.72, 1.02]]);
      g.fillStyle = wood(0.48, light * 0.8);
      g.fill();
      g.restore();
    }
    if (turn > 0.02 && go < 1) {
      const home = homeward(s, go, from, h * 0.05);
      const place = sheet(home.x, home.y, home.w, home.h, home.lean);
      halo(g, home.x, home.y, home.w * 0.8, home.h * 0.8, 0.4 * hot * clamp01(slide * 2) * (1 - span(p, 0.76, 0.86)));
      if (go < 0.9) {
        const [a, b] = [place(0, 1), place(1, 1)];
        const t = 2 * u * (1 - go);
        facet(g, heat(hot - 0.36), ...a, ...b, b[0], b[1] + t, a[0], a[1] + t);
      }
      cover(s, place);
      outline(g, place, WHOLE);
      ignite(g, hot, cold > 0 ? chill(home.x - home.w / 2, home.y - home.h / 2, home.w, home.h, cold) : undefined);
    }
    if (turn <= 1) leaf();
    for (const [at, n] of [[0.27, 16], [0.45, 12], [0.53, 12]] as const) spray(s, cx, ground - 40 * u, span(p, at, at + 0.2), { n, reach: 62 * u, seed: Math.round(at * 100), dir: 0.75, fan: 0.24 });
  },
};

/* ---------- Crane ---------- */

/** Zero is the middle of the face that holds the load. */
const magnet = (g: Pen, on: number, warm: number): void => {
  for (const side of [-1, 1]) {
    // The sling goes from the ring to both ears.
    const [x0, y0, x1, y1] = [side * 1.5, -31, side * 19, -17];
    const len = Math.hypot(x1 - x0, y1 - y0);
    put(g, x0, y0, 1, -Math.atan2(x1 - x0, y1 - y0), () => chain(g, 0, 2, len, 5.4, warm * 0.1));
  }
  facet(g, INK, -28, 1.2, 28, 1.2, 28, -5.6, 22, -18.4, -22, -18.4, -28, -5.6);
  facet(g, iron(0.4, warm), -26.6, 0, 26.6, 0, 26.6, -5, -26.6, -5);
  facet(g, iron(0.66, warm), -26.6, 0, -9, 0, -9, -5, -26.6, -5);
  facet(g, RED[1], -26.6, -5, 26.6, -5, 21, -17, -21, -17);
  facet(g, RED[2], -26.6, -5, -10, -5, -8, -17, -21, -17);
  facet(g, RED[0], 13, -5, 26.6, -5, 21, -17, 10, -17);
  facet(g, INK, -26.2, -6.6, 26.2, -6.6, 24.6, -10, -24.6, -10);
  facet(g, YELLOW[1], -25.6, -7, 25.6, -7, 24.4, -9.6, -24.4, -9.6);
  facet(g, iron(0.8), -21, -17, 21, -17, 20.6, -15.6, -20.6, -15.6);
  for (const x of [-19, 19]) disc(g, iron(0.7), x, -17.4, 2);
  // The lamp says whether it holds.
  disc(g, INK, 0, -13.2, 2.8);
  disc(g, on > 0.5 ? '#74dc6c' : '#a80f1e', 0, -13.2, 1.8);
};

const crane: Forge = {
  ms: 3200,
  still: 0.5,
  cues: [
    [0.03, 'motor'],
    [0.12, 'chain'],
    [0.38, 'chain'],
    [0.52, 'chain'],
    [0.655, 'bighammer'],
    [0.73, 'latch'],
    [0.79, 'chain'],
    [0.95, 'ding'],
  ],
  draw(s) {
    const { g, w, h, p, rest, calm } = s;
    const ratio = rest.w / rest.h;
    const W = Math.min(w * 0.6, h * 0.46 * ratio);
    const H = W / ratio;
    const u = Math.min(W, H * 1.33) / 100;
    const cx = w / 2;
    const floor = Math.min(h * 0.93, h / 2 + H / 2 + 34 * u);
    const [LAND, FREE] = [0.655, 0.73];

    // The trolley runs in; the load hangs behind, swings past it and calms down. Two pendulums, one below the other.
    // It is already moving when it comes into sight.
    const along = (q: number): number => mix(rise(span(q, 0, 0.36)), glide(span(q, 0, 0.36)), 0.55);
    let [a, va, b, vb] = [0.16, 0, 0, 0];
    const dt = 0.004;
    for (let q = dt; q < Math.min(p, LAND); q += dt) {
      const push = (along(q + dt) - 2 * along(q) + along(q - dt)) / (dt * dt);
      const aa = -520 * a - 9 * va + push * (calm ? 0.9 : 2.5);
      va += aa * dt;
      a += va * dt;
      vb += (-1900 * b - 20 * vb - aa * 0.5) * dt;
      b += vb * dt;
    }
    const still = 1 - glide(span(p, LAND - 0.09, LAND));
    const [swing, twist] = [a * still, b * still];

    const x = mix(-W * 0.62 - 10 * u, cx, along(p));
    const high = floor - H - Math.min(h * 0.12, 15 * u);
    // Down in one go, a stop just above the floor, then the last bit by hand.
    const hang = track(p, [0.34, high], [0.55, floor - H - 5 * u], [0.6, floor - H - 5.6 * u], [LAND, floor - H, drop]);
    const up = p > FREE ? (drop(span(p, FREE + 0.03, 0.9)) * (hang + 60 * u) + (calm ? 0 : ringing(span(p, FREE, FREE + 0.09), 1.5) * 3 * u) + easeOut(span(p, FREE, FREE + 0.03)) * 4 * u) : 0;
    const go = glide(span(p, 0.8, 0.95));
    const roof = -(1 - easeOut(span(p, 0, 0.08)) + easeIn(span(p, 0.8, 0.92))) * 24 * u;
    const hot = track(p, [0, 0.74], [0.6, 0.55]);
    const cold = glide(span(p, 0.14, 0.78));
    if (go === 1) return finish(s, hot, cold);

    // Two sleepers wait on the floor.
    const base = (easeIn(span(p, 0.78, 0.92)) + 1 - easeOut(span(p, 0.02, 0.12))) * (h - floor + 20 * u);
    const sink = calm ? 0 : ringing(span(p, LAND, LAND + 0.08), 1.5) * 3.4 * u;
    if (p < 0.93)
      for (const side of [-1, 1])
        put(g, cx + side * W * 0.31, floor + base + sink, u, 0, () => {
          facet(g, INK, -16, -1.2, 16, -1.2, 18, 1, 18, 60, -18, 60, -18, 1);
          facet(g, wood(0.66), -14.8, 0, 14.8, 0, 16.6, 2.6, -16.6, 2.6);
          facet(g, wood(0.4), -16.6, 2.6, 16.6, 2.6, 16.6, 60, -16.6, 60);
          facet(g, wood(0.54), -16.6, 2.6, -7, 2.6, -9, 60, -16.6, 60);
          facet(g, wood(0.24), 9, 2.6, 16.6, 2.6, 16.6, 60, 11, 60);
          facet(g, iron(0.5), -16.6, 5.4, 16.6, 5.4, 16.6, 9, -16.6, 9);
          facet(g, iron(0.8), -16.6, 5.4, 16.6, 5.4, 16.6, 6.2, -16.6, 6.2);
        });

    // The load turns around its own upper edge, that one around the trolley.
    const rope = hang - 9 * u;
    const px = x - Math.sin(swing) * rope;
    const py = 9 * u + Math.cos(swing) * rope;
    const settle = calm ? 0 : ringing(span(p, LAND, LAND + 0.1), 2) * 0.016 + ringing(span(p, FREE, FREE + 0.1), 2) * 0.012;
    const lean = p < LAND ? swing + twist : settle;
    halo(g, px, py + H / 2, W * 0.75, H * 0.85, 0.4 * hot * (1 - cold));
    if (go < 1)
      put(g, p < LAND ? px : cx, p < LAND ? py : floor + sink * (1 - go), 1, lean * (1 - go), () => {
        const top = p < LAND ? 0 : -H;
        const home = homeward(s, go, { x: cx, y: floor - H / 2, w: W, lean: 0 });
        const box: Box = p < LAND ? { x: -W / 2, y: top, w: W, h: H } : { x: home.x - home.w / 2 - cx, y: home.y - home.h / 2 - floor, w: home.w, h: home.h };
        const t = 2 * u * (1 - go);
        facet(g, iron(0.34, hot * (1 - cold) * 0.8), box.x + box.w, box.y, box.x + box.w + t, box.y + t * 0.7, box.x + box.w + t, box.y + box.h, box.x + box.w, box.y + box.h);
        facet(g, iron(0.72, hot * (1 - cold) * 0.8), box.x, box.y, box.x + t, box.y - t * 0.7, box.x + box.w + t, box.y - t * 0.7, box.x + box.w + t, box.y + t * 0.7, box.x + box.w, box.y);
        lay(s, box);
        g.beginPath();
        g.rect(box.x, box.y, box.w, box.h);
        ignite(g, hot, chill(box.x, box.y, box.w, box.h, cold));
      });

    // Magnet, hook and chain, then the rail above everything.
    if (p < 0.93) {
      const [mx, my] = p < LAND ? [px, py] : [cx, hang + sink * (p < FREE ? 1 : 0) - up];
      put(g, mx, my - 1.4 * u, u, p < LAND ? swing + twist * 0.7 : (calm ? 0 : ringing(span(p, FREE, FREE + 0.14), 2) * 0.05), () => {
        magnet(g, p < FREE ? 1 : 0, hot * (1 - cold) * 0.5);
        facet(g, INK, -7, -42, 7, -42, 8, -37, 4, -28, -4, -28, -8, -37);
        facet(g, YELLOW[1], -5.8, -40.6, 5.8, -40.6, 6.6, -37, 3, -29.4, -3, -29.4, -6.6, -37);
        facet(g, YELLOW[2], -5.8, -40.6, -1.6, -40.6, -1.6, -29.4, -3, -29.4, -6.6, -37);
        bolt(g, 0, -36.4, 2.6);
      });
      const turn = p < LAND ? swing : 0;
      const [tx, ty] = [mx + Math.sin(turn) * 41 * u, my - 42 * u * Math.cos(turn)];
      const long = Math.hypot(tx - x, ty - 6 * u - roof);
      put(g, x, 6 * u + roof, 1, ty > 6 * u + roof ? Math.atan2(x - tx, ty - 6 * u - roof) : 0, () => {
        if (ty > 6 * u + roof) chain(g, 0, 0, long, 6.4 * u);
      });
      put(g, 0, roof, u, 0, () => {
        const end = w / u + 4;
        facet(g, INK, -4, -4, end, -4, end, 9.4, -4, 9.4);
        facet(g, iron(0.42), -4, -4, end, -4, end, 8, -4, 8);
        facet(g, iron(0.24), -4, 0, end, 0, end, 5, -4, 5);
        facet(g, iron(0.82), -4, 5, end, 5, end, 6, -4, 6);
        for (let i = 6; i < end; i += 17) bolt(g, i, 2.5, 1.5);
        put(g, x / u, 0, 1, 0, () => {
          facet(g, INK, -19, -2, 19, -2, 17, 14, -17, 14);
          facet(g, YELLOW[1], -17.4, -2, 17.4, -2, 15.6, 12.6, -15.6, 12.6);
          facet(g, YELLOW[2], -17.4, -2, -6, -2, -6, 12.6, -15.6, 12.6);
          facet(g, YELLOW[0], 8, -2, 17.4, -2, 15.6, 12.6, 8, 12.6);
          for (const q of [-9.5, 9.5]) bolt(g, q, 5.4, 4, (along(p) * 26 * Math.PI) / 3);
        });
      });
    }
    // The floor answers when it lands.
    for (const side of [-1, 1]) {
      const lumps = Array.from({ length: 5 }, (_, i) => {
        const k = span(p, LAND + i * 0.005, LAND + 0.13 + chance(i, 5) * 0.05);
        return puff(cx + side * (W * 0.31 + (17 + easeOut(k) * (10 + chance(i, 4) * 30)) * u), floor + (2 - k * (3 + chance(i, 6) * 9)) * u, Math.sin(Math.PI * k ** 0.5) * (4 + chance(i, 7) * 6) * u, i);
      });
      if (p > LAND && p < LAND + 0.18) cloud(g, lumps.flat());
      spray(s, cx + side * W * 0.31, floor, span(p, LAND, LAND + 0.13), { n: 12, reach: 40 * u, seed: 80 + side, fan: 0.24 });
    }
  },
};

export const HOT = { anvil, press, pour, quench, rollers, kiln, crane } as const satisfies Record<string, Forge>;
