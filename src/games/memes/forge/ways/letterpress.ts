import { chance, clamp01, easeOut, lay, mix, span, type Forge, type Scene } from '../kit';
import { BRASS, glide, homeward, IRON, matter, PALEWOOD, PAPER, pit, pose, rectOn, rise, ringing, standOf, STEEL, track, trapdoor, WOOD, type Ease } from '../props';
import { block, lathe, LIGHT, loft, mul, paint, place, prism, see, shadow, size, toWorld, turn, unit, type Eye, type M, type Part, type Solid, type V } from '../solid';

/** Wooden type is inked, a sheet is laid on it, the platen comes down and the lever presses it. Then the sheet is peeled off, and its other side is the meme. */

type Flat = readonly [number, number];
const ASKEW = 0.36;
const YARD = mul(place(0, 0, -5), turn('y', ASKEW));
/** How far down it goes, and the opening for it. */
const DEEP = 225;
const RIM = rectOn(YARD, 58, 46, [-3, 0], 8);
/** The old enamel of such machines, and wet printing ink. */
const ENAMEL = matter([14, 22, 34], [20, 48, 54], [36, 84, 78], [84, 138, 112], [206, 226, 178]);
const INKED = matter([16, 6, 18], [30, 14, 32], [48, 26, 46], [92, 64, 86], [226, 206, 220]);
/** The blanket on the platen is felt. */
const FELT = matter([40, 10, 26], [66, 18, 36], [98, 32, 48], [128, 52, 62], [186, 110, 106]);
const DARKWOOD = matter([84, 42, 28], [128, 74, 42], [178, 118, 68], [214, 160, 100], [250, 212, 156]);

/* ------------------------------------------------------------ the machine */

const BED = -34;
/** Where the paper lies on the type. */
const FACE = -45;
const cut = (y: number, w: number, d: number, c: number): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([x, z]) => [x, y, z]);
const FOOT = loft([cut(0, 52, 40, 8), cut(-5, 52, 40, 8), cut(-8, 44, 32, 7), cut(-18, 42, 30, 7), cut(-24, 53, 39, 8)]);
const TABLE = block(118, 10, 90, 2);
const CARD = block(1, 1, 1);
const LUG = prism([[-7, 8], [7, 8], [5, -10], [-5, -10]], 9, 1.2);
const rod = (r: number, l: number, sides = 8): Solid => lathe([[r * 0.8, -l / 2], [r, -l / 2 + 1.4], [r, l / 2 - 1.4], [r * 0.8, l / 2]], sides);
const LYING = turn('z', Math.PI / 2);
const [HINGE, PIN, CAP] = [rod(3.4, 96), rod(4, 16), rod(3.4, 4)];

/** The platen hangs on an axle behind the bed. In its own frame it lies flat and reaches towards us from there. */
const PIVOT: V = [0, FACE - 7, -42];
/** Seen from above, with y towards us: its front corners are cut off. */
const lying = (outline: readonly Flat[], d: number, bevel: number): Solid => {
  const { points, faces } = prism(outline, d, bevel);
  return { points: points.map(([x, y, z]) => [x, -z, y]), faces };
};
const SHELL = lying([[-54, 3], [54, 3], [54, 62], [38, 78], [-38, 78], [-54, 62]], 7, 1.8);
const PLATEN = lying([[-47, 7], [47, 7], [47, 66], [41, 72], [-41, 72], [-47, 66]], 5, 0.8);
const BOLT = lathe([[3, 0], [3, 1.6], [1.6, 2.6]], 6);
const RIB = loft([[[-4.5, 0, 2], [4.5, 0, 2], [4.5, 0, 70], [-4.5, 0, 70]], [[-3, -4, 6], [3, -4, 6], [3, -4, 68], [-3, -4, 68]], [[-3, -9, 18], [3, -9, 18], [3, -9, 56], [-3, -9, 56]]]);
const BOSS = lathe([[15, 0], [15, -5], [11, -11], [7, -12]], 10);
const GRIP = rod(4, 50);
const HOLD = block(5, 6, 14, 1);

const LEVER = 74;
const STICK = loft([[-6, 4.6], [LEVER, 3]].map(([x, r]): V[] => [[x!, -r!, -r! * 0.7], [x!, -r!, r! * 0.7], [x!, r!, r! * 0.7], [x!, r!, -r! * 0.7]]));
const CAM = prism(Array.from({ length: 11 }, (_, i): Flat => [Math.cos((i / 11) * Math.PI * 2) * 12 + 3, Math.sin((i / 11) * Math.PI * 2) * 12]), 7, 1.4);
const KNOB = lathe([[0, 10], [6, 8.6], [9.6, 4], [10, 0], [9.6, -4], [6, -8.6], [0, -10]], 10);

/* ------------------------------------------------------------ the roller */

const ROLL = 8;
const ARM = loft([[[-1.8, 1, -2], [1.8, 1, -2], [1.8, 1, 2], [-1.8, 1, 2]], [[-1.8, -23, 12], [1.8, -23, 12], [1.8, -21, 16], [-1.8, -21, 16]]]);
const HANDLE = lathe([[2.4, 0], [2.4, -8], [5, -10], [6, -24], [5, -38], [3, -41]], 9, { mats: [0, 0, 0, 1] });

/* ------------------------------------------------------------ the type */

/** Cuts in the wood, from place to place in a square. They are signs of nothing. */
const MARKS: readonly (readonly number[])[] = [
  [0.15, 0.3, 0.85, 0.3, 0.15, 0.66, 0.6, 0.66],
  [0.2, 0.2, 0.55, 0.5, 0.55, 0.5, 0.2, 0.8, 0.7, 0.5, 0.92, 0.5],
  [0.2, 0.75, 0.5, 0.25, 0.5, 0.25, 0.8, 0.75],
  [0.25, 0.2, 0.25, 0.55, 0.5, 0.45, 0.5, 0.8, 0.75, 0.2, 0.75, 0.55],
  [0.15, 0.5, 0.5, 0.2, 0.5, 0.8, 0.85, 0.5],
  [0.2, 0.25, 0.8, 0.25, 0.35, 0.5, 0.65, 0.5, 0.2, 0.75, 0.8, 0.75],
];
interface Type {
  body: Solid;
  /** For every row, from the back: where it is. */
  rows: readonly number[];
  marks: readonly { row: number; line: readonly V[] }[];
}
/** The whole form as one body: wooden blocks in rows, none quite as high as the next. Every row has two colours of its own. */
function typeOf(w: number, h: number): Type {
  const [lines, across] = [Math.max(3, Math.round(h / 11.5)), Math.max(3, Math.round(w / 10))];
  const [points, faces, marks]: [V[], { at: number[]; mat: number }[], { row: number; line: V[] }[]] = [[], [], []];
  const [dz, dx] = [h / lines, w / across];
  for (let l = 0; l < lines; l++)
    for (let c = 0; c < across; ) {
      const n = l * 31 + c;
      const long = c < across - 1 && chance(n, 5) > 0.68 ? 2 : 1;
      const [x0, x1, z0, z1] = [c * dx - w / 2 + 0.3, (c + long) * dx - w / 2 - 0.3, l * dz - h / 2 + 0.3, (l + 1) * dz - h / 2 - 0.3];
      const top = FACE + 0.6 + chance(n, 8) * 2.2;
      const at = points.length;
      for (const y of [BED, top]) points.push([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
      for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) faces.push({ at: f.map((i) => at + i), mat: l * 2 + (chance(n, 3) > 0.62 ? 1 : 0) });
      const mark = MARKS[Math.floor(chance(n, 9) * MARKS.length)]!;
      marks.push({ row: l, line: Array.from({ length: mark.length / 2 }, (_, i): V => [mix(x0, x1, 1 - mark[i * 2]!), top, mix(z0, z1, mark[i * 2 + 1]!)]) });
      c += long;
    }
  return { body: { points, faces }, rows: Array.from({ length: lines }, (_, l) => (l + 0.5) * dz - h / 2), marks };
}

/* ------------------------------------------------------------ the paper */

/** One place across the sheet: where it is, how high it is bent up, and which column of the meme is there, 0..1. */
type Bend = readonly [x: number, up: number, column: number];
const STEPS = 18;
/** The sheet lies on its face and is rolled off from its right edge: `q` 0 it lies, 1 it is on its back and flat again. */
function peel(w: number, r: number, q: number): Bend[] {
  const from = mix(w / 2, -w / 2 - Math.PI * r, q);
  return Array.from({ length: STEPS + 1 }, (_, i): Bend => {
    const x = (i / STEPS - 0.5) * w;
    const over = x - from;
    const column = 1 - i / STEPS;
    if (over <= 0) return [x, 0, column];
    if (over < Math.PI * r) return [from + Math.sin(over / r) * r, (1 - Math.cos(over / r)) * r, column];
    return [from - (over - Math.PI * r), 2 * r, column];
  });
}
/** A bent sheet, `h` long. In the frame `m` it is bent along x and rises along z. */
function sheet(s: Scene, e: Eye, m: M, at: readonly Bend[], h: number, thick: number, printed: boolean, dim: number): void {
  const { g, meme } = s;
  // What has been rolled over lies on the rest.
  let half = at.findIndex(([x], i) => i > 0 && x < at[i - 1]![0] - 1e-6);
  if (half < 0) half = at.length;
  const cuts: readonly (readonly [number, number])[] = half <= 1 || half >= at.length - 1 ? [[0, at.length - 1]] : [[0, half - 1], [half - 1, at.length - 1]];
  for (const [a, b] of cuts) {
    if (thick > 0.05) {
      const rings = at.slice(a, b + 1).map(([x, up], i): V[] => {
        const j = a + i;
        const [p, q] = [at[Math.max(0, j - 1)]!, at[Math.min(at.length - 1, j + 1)]!];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const [nx, nz] = [((q[1] - p[1]) / l) * thick, (-(q[0] - p[0]) / l) * thick];
        return [[x, -h / 2, up], [x, h / 2, up], [x - nx, h / 2, up - nz], [x - nx, -h / 2, up - nz]];
      });
      paint(g, e, [{ body: loft(rings), m, of: PAPER }], { ink: 0.9 * Math.min(1, thick) });
    }
    if (!printed) continue;
    for (let i = a; i < b; i++) {
      const [p, q] = [at[i]!, at[i + 1]!];
      const [A, B, C, D] = ([[q, -1], [p, -1], [p, 1], [q, 1]] as const).map(([v, side]) => see(e, toWorld(m, [v[0], (side * h) / 2, v[1]]))) as unknown as readonly [readonly number[], readonly number[], readonly number[], readonly number[]];
      if ((B[0]! - A[0]!) * (D[1]! - A[1]!) - (B[1]! - A[1]!) * (D[0]! - A[0]!) <= 0) continue;
      // Its upper and lower edge are not equally long: the longer one leaves no gap.
      const [x, y] = Math.hypot(B[0]! - A[0]!, B[1]! - A[1]!) > Math.hypot(C[0]! - D[0]!, C[1]! - D[1]!) ? [B[0]! - A[0]!, B[1]! - A[1]!] : [C[0]! - D[0]!, C[1]! - D[1]!];
      const wide = meme.width / STEPS;
      g.save();
      g.beginPath();
      for (const c of [A, B, C, D]) g.lineTo(c[0]!, c[1]!);
      g.closePath();
      g.transform(x / wide, y / wide, (D[0]! - A[0]!) / meme.height, (D[1]! - A[1]!) / meme.height, A[0]!, A[1]!);
      g.drawImage(meme, q[2] * meme.width, 0, wide, meme.height, 0, 0, wide * 1.04, meme.height);
      g.restore();
      const n = unit(sub(toWorld(m, [p[1] - q[1], 0, -(q[0] - p[0])]), toWorld(m, [0, 0, 0])));
      const dark = clamp01(0.5 - (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])) * 0.62 * dim;
      if (dark > 0.01) {
        g.fillStyle = `rgb(34 8 20 / ${dark})`;
        g.fill();
      }
    }
  }
}
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const PRESS = 0.49;
const PEEL = 0.635;

export const letterpress: Forge = {
  ms: 4800,
  still: 0.72,
  cues: [
    [0.078, 'latch'],
    [0.1, 'motor'],
    [0.3, 'paper'],
    [0.415, 'latch'],
    [0.43, 'gears'],
    [PRESS, 'press'],
    [PEEL + 0.01, 'paper'],
    [0.79, 'swish'],
    [0.89, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    if (p >= 0.955) return lay(s);
    const st = standOf(s, { side: 100, up: 176, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 88 / W, 62 / H);
    const [w, h] = [W * k, H * k];
    const { sunk, open: door } = trapdoor(p, 0.09, 0.745, 0.88);
    const shake = calm ? 0 : ringing(span(p, 0.415, 0.46), 2) * 0.9 + ringing(span(p, PRESS, PRESS + 0.09)) * 1.6;
    const yard = mul(place(0, sunk * DEEP + shake), YARD);

    /* the roller goes there and back */
    const type = typeOf(w, h);
    const z = track(p, [0.08, h / 2 + 5], [0.145, -h / 2 - 1], [0.155, -h / 2 - 1], [0.215, h / 2 + 5]);
    const front = p < 0.08 ? 99 : p > 0.145 ? -99 : z;
    const wet = type.rows.map((row) => row > front);

    /* the platen: open it leans back, closed it lies on the paper, and the lever takes away the last bit of air */
    const slam: Ease = (q) => q ** 2.2;
    const pressed = easeOut(span(p, 0.46, PRESS)) * (1 - glide(span(p, 0.525, 0.56)));
    const open = track(p, [0.315, 1.66], [0.335, 1.73], [0.415, 0.05, slam], [0.433, 0.085, rise], [0.45, 0.05, slam], [0.555, 0.05], [0.65, 1.71], [0.68, 1.66]) - pressed * 0.05;
    const lid = mul(yard, place(...PIVOT), turn('x', -open));
    const pull = track(p, [0.4, 0], [0.43, -0.12], [PRESS, 1, (q) => q ** 1.8], [0.525, 1], [0.59, 0]);

    if (sunk < 1) {
      const body: Part[] = [{ body: FOOT, m: yard, of: ENAMEL }, { body: TABLE, m: mul(yard, place(0, BED + 5)), of: STEEL }];
      const shell: Part = { body: SHELL, m: mul(lid, place(0, -1.5, 0)), of: ENAMEL };
      shadow(g, e, [...body, shell], { alpha: 0.4 });
      pit(g, e, RIM, door, sunk, () => {
        const bar = (x: number, zz: number, a: number, b: number): Part => ({ body: CARD, m: mul(yard, place(x, BED - 4, zz), size(a, 8, b)), of: IRON });
        paint(g, e, [
          ...body,
          ...[-38, 38].map((x): Part => ({ body: LUG, m: mul(yard, place(x, PIVOT[1] + 4, PIVOT[2] + 1), turn('y', Math.PI / 2)), of: IRON })),
          bar(0, -h / 2 - 4, w + 13, 5.5),
          bar(-w / 2 - 4, 0, 5.5, h + 2.5),
          bar(w / 2 + 4, 0, 5.5, h + 2.5),
          { body: type.body, m: yard, of: wet.flatMap((on) => (on ? [INKED, INKED] : [PALEWOOD, DARKWOOD])) },
          bar(0, h / 2 + 4, w + 13, 5.5),
        ], { ink: 1 });
        for (const on of [false, true]) {
          g.beginPath();
          for (const { row, line } of type.marks)
            if (wet[row] === on)
              line.forEach((v, i) => {
                const [x, y] = see(e, toWorld(yard, v));
                g[i % 2 ? 'lineTo' : 'moveTo'](x, y);
              });
          g.strokeStyle = on ? '#a98aa0' : '#6e3420';
          g.lineWidth = (on ? 0.9 : 1.3) * e.u;
          g.lineCap = 'round';
          g.stroke();
        }

        /* the sheet floats in and settles on the type */
        const floats = p > 0.235 && p < 0.312;
        const paper = (): void => {
          const q = glide(span(p, 0.235, 0.312));
          const m = mul(yard, pose({ at: [mix(-128, 0, q), mix(-128, FACE - 1.4, 1 - (1 - q) ** 1.6), mix(46, 0, q)], lean: mix(0.66, 1, q), turn: mix(0.5, 0, q) }));
          const belly = 9 * (1 - q) + 5 * ringing(span(p, 0.29, 0.34), 1);
          if (floats) shadow(g, e, [{ body: CARD, m: mul(m, size(w, h, 1)), of: PAPER }], { level: FACE, alpha: 0.4 * q ** 3 });
          sheet(s, e, m, Array.from({ length: STEPS + 1 }, (_, i): Bend => [(i / STEPS - 0.5) * w, Math.max(0, (i / STEPS - 0.5) ** 2 * 4 * belly), 1 - i / STEPS]), h, 1.4, false, 0);
        };
        if (p >= 0.312 && p < PEEL) paper();
        if (open < 1.5) shadow(g, e, [{ body: PLATEN, m: mul(lid, place(0, 3.8, 0)), of: STEEL }], { level: BED + sunk * DEEP, alpha: 0.5 * (1 - open / 1.5) });

        const plate: Part = { body: PLATEN, m: mul(lid, place(0, 4, 0)), of: FELT };
        const ribs: Part[] = [...[-34, 34].map((x): Part => ({ body: RIB, m: mul(lid, place(x, -5)), of: ENAMEL })), { body: BOSS, m: mul(lid, place(0, -5, 38)), of: BRASS }];
        const bolts = ([[-50.5, 10], [50.5, 10], [-50.5, 57], [50.5, 57]] as const).map(([x, y]): Part => ({ body: BOLT, m: mul(lid, place(x, 2, y)), of: BRASS }));
        const grip: Part[] = [...[-22, 22].map((x): Part => ({ body: HOLD, m: mul(lid, place(x, -1.5, 81)), of: IRON })), { body: GRIP, m: mul(lid, place(0, -1.5, 87), LYING), of: WOOD }];
        const axle: Part = { body: HINGE, m: mul(yard, place(...PIVOT), LYING), of: STEEL };
        paint(g, e, open > 1.05 ? [axle, ...ribs, shell, ...bolts, plate, ...grip] : [axle, plate, shell, ...grip, ...ribs]);

        // The lever stands beside the bed. Its cam holds the platen by the rim.
        const lever = mul(yard, place(-62, FACE + 5, -4), turn('y', -Math.PI / 2), turn('z', mix(-1.95, -0.06, pull)));
        paint(g, e, [
          { body: PIN, m: mul(yard, place(-60, FACE + 5, -4), LYING), of: STEEL },
          { body: CAM, m: lever, of: IRON },
          { body: STICK, m: lever, of: STEEL },
          { body: KNOB, m: mul(lever, place(LEVER + 4, 0)), of: BRASS },
        ]);
        if (p < 0.29) roller(s, e, yard, p, z, w, h);
        if (floats) paper();
      });
    }

    if (p >= PEEL) {
      // It is taken by its right edge, rolled over and lifted off, and it opens flat on its way home.
      const q = glide(span(p, PEEL, 0.845)) * 0.92 + 0.08 * span(p, PEEL, 0.845);
      const go = glide(span(p, 0.71, 0.9));
      const r = (9 / k) * (1 + 0.4 * go);
      const across = (W + Math.PI * r) * glide(clamp01((q - 0.42) / 0.58));
      const m = mul(homeward(st, { at: toWorld(YARD, [0, FACE - 1.4, 0]), lean: 1, k }, go, 12), turn('z', ASKEW * (go - 1)), place(across, 0, -2 * r * glide(span(q, 0.6, 1))));
      sheet(s, e, m, peel(W, r, q), H, 1.5 * (1 - go), true, 1 - glide(span(p, 0.8, 0.9)));
    }
  },
};

/** It comes in from the right, runs over the type and back, and is lifted off again. */
function roller(s: Scene, e: Eye, yard: M, p: number, z: number, w: number, h: number): void {
  const { g } = s;
  const away = track(p, [0, 1], [0.078, 0], [0.217, 0], [0.285, 1, (q) => q * q]);
  if (away >= 1) return;
  const wide = w + 6;
  const at = mul(yard, place(away * 120, FACE - ROLL + 0.8 - away * 95, z + away * 70), turn('y', away * -0.5), turn('x', away * 0.3));
  if (away < 0.5) shadow(g, e, [{ body: rod(ROLL, wide), m: mul(at, LYING), of: INKED }], { level: FACE + 1, alpha: 0.5 * (1 - away * 2) });
  const tilt = mul(at, turn('x', -0.12 + 0.24 * span(z, -h / 2, h / 2)));
  paint(g, e, [
    { body: ARM, m: mul(tilt, place(-wide / 2 - 3, 0)), of: STEEL },
    { body: rod(ROLL, wide, 10), m: mul(at, turn('x', z / ROLL), LYING), of: INKED },
    { body: CAP, m: mul(at, place(-wide / 2 - 5, 0), LYING), of: BRASS },
    { body: CAP, m: mul(at, place(wide / 2 + 5, 0), LYING), of: BRASS },
    { body: ARM, m: mul(tilt, place(wide / 2 + 3, 0)), of: STEEL },
    { body: CARD, m: mul(tilt, place(0, -22, 14), size(wide + 10, 3.6, 4)), of: STEEL },
    { body: HANDLE, m: mul(tilt, place(0, -22, 14), turn('x', 0.55)), of: [BRASS, WOOD] },
  ]);
}
