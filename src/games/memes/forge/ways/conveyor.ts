import { lay, mix, span, spring, type Forge, type Scene } from '../kit';
import { glide, halo, homeward, IRON, matter, PALEWOOD, PAPER, pit, pose, rectOn, RED, ringing, SOOT, standOf, STEEL, track, trapdoor, YELLOW, type Rgb } from '../props';
import { block, lathe, loft, mul, paint, picture, place, prism, see, shadow, size, toWorld, turn, type Eye, type M, type Part, type Solid, type V } from '../solid';

/** Two arms lay the last pieces of the picture into a tray on a belt. When nothing is missing, the lamp turns green and the plate leaves. */

type Flat = readonly [number, number];
const [COLS, LINES] = [3, 2];
/** The whole line stands a little askew, so that one side of it is seen. */
const ASKEW = -0.3;
const YARD = mul(place(0, 0, -12), turn('y', ASKEW));
/** How far down it goes, and the opening for it. */
const DEEP = 165;
const RIM = rectOn(YARD, 98, 62, [-1, 1], 22);
const GREEN = matter([10, 58, 40], [22, 112, 54], [54, 178, 74], [126, 228, 112], [220, 255, 196]);
/** The bottom of the tray. */
const LINING = matter([52, 8, 24], [78, 12, 30], [106, 18, 36], [138, 34, 46], [206, 84, 78]);

/* ------------------------------------------------------------ the belt */

const TOP = -38;
const ROLL = 9.5;
const HALF = 53;
const WIDE = 96;
const HALF_WIDE = WIDE / 2 + 3;
/** The way around both rollers, seen from the side: along x, which later points at us. */
const loop = (r: number): Flat[] => [1, -1].flatMap((side) => Array.from({ length: 6 }, (_, i): Flat => {
  const a = (i / 5 - 0.5) * Math.PI;
  return [side * (HALF + Math.cos(a) * r), side * Math.sin(a) * r];
}));
const ALONG = turn('y', -Math.PI / 2);
const BELT = prism(loop(ROLL), WIDE);
const RIB = block(WIDE - 2, 1.6, 4);
const RIBS = 12;
const ROUND = 4 * HALF + 2 * Math.PI * ROLL;
/** A place on the belt: 0 is the middle of its upper side, and it goes towards us. */
const onBelt = (at: number): M => {
  const s = (((at + HALF) % ROUND) + ROUND) % ROUND;
  if (s < 2 * HALF) return place(0, -ROLL, s - HALF);
  const a = (s - 2 * HALF) / ROLL;
  return mul(place(0, 0, HALF), turn('x', -a), place(0, -ROLL));
};
const RAIL = block(5, 11, 2 * HALF + 8, 1.4);
const AXLE = lathe([[4.6, -2.4], [4.6, 1], [3.4, 2.4]], 8);
const square = (y: number, r: number): V[] => [[-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r]];
const LEG = loft([square(0, 7), square(-3, 7), square(-5, 4), square(TOP + ROLL + 4, 4)]);
const TIE = block(2 * HALF - 22, 5, 5);
/** It drives the front roller. */
const MOTOR = loft([square(-8, 7), square(-6, 8.5), square(6, 8.5), square(8, 7)]);

/* ------------------------------------------------------------ the arms */

const [LONG, REACH] = [47, 44];
const SHOULDER = -37;
/** Thick at one end and thin at the other. The joints hide both. */
const bone = (l: number, a: number, b: number, d: number): Solid =>
  prism([...[0.5, 1.5].map((q): Flat => [Math.cos(q * Math.PI) * a, Math.sin(q * Math.PI) * a]), ...[-0.5, 0.5].map((q): Flat => [l + Math.cos(q * Math.PI) * b, Math.sin(q * Math.PI) * b])], d, 1.4);
const UPPER = bone(LONG, 7.6, 5.8, 10);
const FORE = bone(REACH, 5.2, 3.6, 7);
const STAND = lathe([[16, 0], [16, -5], [12, -8], [11, -15]], 10);
const TURRET = lathe([[13, -15], [13, -21], [9, -25], [7, -34]], 8, { mats: [0, 0, 1, 1, 1] });
const drum = (r: number, d: number): Solid => prism(Array.from({ length: 9 }, (_, i): Flat => [Math.cos((i / 4.5) * Math.PI) * r, Math.sin((i / 4.5) * Math.PI) * r]), d, 1.2);
const [HIP, KNEE, WRIST] = [drum(9, 15), drum(7.4, 14), drum(5, 10)];
/** It hangs from the wrist and holds by suction: zero is what it touches. */
const CUP = lathe([[8.5, 0], [8.8, -1.4], [4.4, -6], [3.2, -7], [3.2, -15]], 8, { mats: [0, 0, 0, 1, 1] });
const CUFF = 15;

interface Robot {
  at: Flat;
  /** Where its pieces wait. */
  pile: Flat;
  /** Which pieces it brings, and when each of them is let go. */
  jobs: readonly (readonly [col: number, line: number, at: number])[];
  /** Which way round it swings from the pile to the tray. */
  way: 1 | -1;
}
const ROBOTS: readonly Robot[] = [
  { at: [-81, -20], pile: [-78, 27], jobs: [[0, 1, 0.235], [0, 0, 0.485]], way: -1 },
  { at: [80, -2], pile: [75, -48], jobs: [[2, 0, 0.36], [2, 1, 0.61]], way: -1 },
];
const PALLET = [block(1, 3, 1), block(1, 8, 5)] as const;
const FLOOR = -13;
const THICK = 5.4;

/** A piece of the picture on a flat side of `m`, `w` by `h` units, `c` columns and `l` lines away from the upper left one. */
function piece(s: Scene, e: Eye, m: M, c: number, l: number, w: number, h: number): void {
  const { g, meme } = s;
  const [mw, mh] = [meme.width / COLS, meme.height / LINES];
  const n = 3;
  for (let i = 0; i < n; i++) {
    const at = (x: number, y: number): readonly [number, number, number, number] => see(e, toWorld(m, [x * w, y * h, 0]));
    const [p, q, r] = [at(-0.5, i / n - 0.5), at(0.5, i / n - 0.5), at(-0.5, (i + 1) / n - 0.5)];
    g.save();
    g.transform((q[0] - p[0]) / mw, (q[1] - p[1]) / mw, ((r[0] - p[0]) / mh) * n, ((r[1] - p[1]) / mh) * n, p[0], p[1]);
    g.drawImage(meme, c * mw, (l + i / n) * mh, mw, mh / n, 0, 0, mw, (mh / n) * (i < n - 1 ? 1.08 : 1));
    g.restore();
  }
}
const CARD = block(1, 1, 1);
function tile(s: Scene, e: Eye, m: M, c: number, l: number, w: number, h: number, thick = THICK, ink = 0.9): void {
  paint(s.g, e, [{ body: CARD, m: mul(m, place(0, 0, -thick / 2), size(w, h, thick)), of: PAPER }], { ink });
  piece(s, e, m, c, l, w, h);
}

const angle = (from: Flat, to: Flat): number => Math.atan2(to[1] - from[1], to[0] - from[0]);
const LAMP_POST = lathe([[8, 0], [8, -3], [2.6, -6], [2.6, -80], [6.5, -82], [6.5, -86]], 8);
const BULB = lathe([[7, 6], [7.6, 0], [6, -5], [2.6, -8]], 9);
const LAMP_HAT = lathe([[7.8, -98], [3, -103]], 8);
/** The light around it. */
const LAMP: readonly [red: Rgb, green: Rgb] = [[255, 70, 50], [90, 255, 130]];

export const conveyor: Forge = {
  ms: 4700,
  still: 0.44,
  cues: [
    [0, 'motor'],
    [0.235, 'latch'],
    [0.28, 'gears'],
    [0.36, 'latch'],
    [0.485, 'latch'],
    [0.61, 'latch'],
    [0.665, 'ding'],
    [0.7, 'motor'],
    [0.79, 'swish'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    if (p >= 0.955) return lay(s);
    const st = standOf(s, { side: 107, up: 132, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 84 / W, 66 / H);
    const [w, h] = [(W * k) / COLS, (H * k) / LINES];
    const go = glide(span(p, 0.755, 0.925));
    const { sunk, open } = trapdoor(p, 0.09, 0.775, 0.895);
    const yard = mul(place(0, sunk * DEEP), YARD);
    const ran = track(p, [0.05, -17], [0.2, 0], [0.68, 0], [0.78, 13]);
    const jolt = calm ? 0 : ROBOTS.reduce((sum, r) => sum + r.jobs.reduce((v, [, , at]) => v + ringing(span(p, at, at + 0.05), 1.5) * 0.9, 0), 0);
    const seat = TOP - 3 + jolt;

    /* the plate, as soon as it is one */
    const loose = 1 - go;
    const spot = (c: number, l: number): Flat => [(c - 1) * (w + 0.7 * loose), (l - 0.5) * (h + 0.7 * loose)];
    const plate = (m: M, only: (c: number, l: number) => boolean): void => {
      for (let l = 0; l < LINES; l++) for (let c = 0; c < COLS; c++) if (only(c, l)) tile(s, e, mul(m, place(...spot(c, l), 0)), c, l, w, h, THICK * loose + 0.2, 0.9 * loose);
    };
    const lying = pose({ at: [0, seat - THICK, ran], lean: 1 });

    if (sunk < 1) {
      const lamp: M = mul(yard, place(58, 0, -52));
      const legs = [-1, 1].flatMap((z) => [-1, 1].map((x): Part => ({ body: LEG, m: mul(yard, place(x * HALF_WIDE, 0, z * (HALF - 11))), of: STEEL })));
      const frame: M = mul(yard, place(0, TOP + ROLL));
      const [tw, th] = [W * k + 10, H * k + 10];
      const tray = (x: number, y: number, z: number, a: number, b: number, c: number): Part => ({ body: CARD, m: mul(yard, place(x, seat + y, z + ran), size(a, b, c)), of: RED });
      const board: Part = { ...tray(0, 1.5, 0, tw, 3, th), of: LINING };
      const stock = ROBOTS.map(({ pile: [x, z] }): Part[] => [
        ...[-1, 1].map((q): Part => ({ body: PALLET[1], m: mul(yard, place(x, -4, z + q * (h / 2 - 2)), size(w + 7, 1, 1)), of: PALEWOOD })),
        { body: PALLET[0], m: mul(yard, place(x, FLOOR + 3.5, z), size(w + 9, 1, h + 9)), of: PALEWOOD },
      ]);
      shadow(g, e, [...legs, { body: BELT, m: mul(frame, ALONG), of: SOOT }, ...stock.flat(), ...ROBOTS.map(({ at: [x, z] }): Part => ({ body: TURRET, m: mul(yard, place(x, 0, z)), of: IRON }))], { alpha: 0.4 });

      pit(g, e, RIM, open, sunk, () => {
        // The lamp stands behind it: red as long as something is missing.
        const good = p >= 0.665;
        const pop = good && !calm ? 1 + 0.35 * (1 - spring(span(p, 0.665, 0.74))) : 1;
        paint(g, e, [
          { body: LAMP_POST, m: lamp, of: STEEL },
          { body: BULB, m: mul(lamp, place(0, -91), size(pop)), of: good ? GREEN : RED, lit: 0.22 },
          { body: LAMP_HAT, m: lamp, of: IRON },
        ]);
        halo(g, e, toWorld(lamp, [0, -91, 0]), 34, 34, good ? 0.62 : 0.36, LAMP[good ? 1 : 0]);

        const side = (x: number): Part[] => [
          { body: TIE, m: mul(yard, place(x, -9), turn('y', Math.PI / 2)), of: IRON },
          ...legs.filter(({ m }) => (toWorld(m!, [0, 0, 0])[0] > 0) === x > 0),
          { body: RAIL, m: mul(frame, place(x, 0.5)), of: STEEL },
        ];
        paint(g, e, [...side(-HALF_WIDE), { body: BELT, m: mul(frame, ALONG), of: SOOT }]);
        paint(g, e, Array.from({ length: RIBS }, (_, i): Part => ({ body: RIB, m: mul(frame, onBelt(ran + (i * ROUND) / RIBS)), of: IRON })).filter(({ m }) => m![7]! < TOP + 14 + sunk * DEEP), { ink: 0.5, sort: true });
        paint(g, e, [
          ...side(HALF_WIDE),
          { body: AXLE, m: mul(frame, place(HALF_WIDE + 3, 0, -HALF), turn('z', Math.PI / 2)), of: IRON },
          { body: MOTOR, m: mul(frame, place(HALF_WIDE + 10, 0, HALF - 2)), of: IRON },
        ]);

        // The tray, with a dark place for every piece that has not come yet.
        shadow(g, e, [board], { level: TOP + sunk * DEEP, alpha: 0.45 });
        paint(g, e, [board, tray(0, -1.5, -th / 2 + 1.7, tw, 6, 3.4), tray(-tw / 2 + 1.7, -1.5, 0, 3.4, 6, th - 6.8), tray(tw / 2 - 1.7, -1.5, 0, 3.4, 6, th - 6.8)]);
        const laid = (c: number, l: number): boolean => c === 1 || ROBOTS.some((r) => r.jobs.some(([a, b, at]) => a === c && b === l && p >= at));
        if (go === 0) plate(mul(yard, lying), laid);
        paint(g, e, [tray(0, -1.5, th / 2 - 1.7, tw, 6, 3.4)]);

        ROBOTS.forEach((r, n) => robot(s, e, yard, r, stock[n]!, { w, h, seat, ran, spot, p }));
      });
    }
    if (go > 0) {
      const m = mul(homeward(st, { at: toWorld(YARD, [0, TOP - 3 - THICK, 13]), lean: 1, k }, go, 16), turn('z', ASKEW * (go - 1)));
      // The pieces have been cut for the small plate on the belt.
      plate(mul(m, size(1 / k)), () => true);
      g.save();
      g.globalAlpha *= glide(span(p, 0.84, 0.92));
      picture(g, e, m, s.meme, W, H);
      g.restore();
    }
  },
};

interface Job {
  w: number;
  h: number;
  seat: number;
  ran: number;
  spot: (c: number, l: number) => Flat;
  p: number;
}
function robot(s: Scene, e: Eye, yard: M, r: Robot, pallet: readonly Part[], { w, h, seat, ran, spot, p }: Job): void {
  const { g } = s;
  const [first, second] = r.jobs as readonly [Robot['jobs'][number], Robot['jobs'][number]];
  const now = p < first[2] + 0.1 ? first : second;
  const [d1, d2] = [first[2], second[2]];
  // 0 above the pile, 1 above the tray. It lifts, swings, lowers, lets go and comes back for the next one.
  const over = track(p, [d1 - 0.125, 0], [d1 - 0.03, 1], [d1 + 0.028, 1], [d1 + 0.1, 0], [d2 - 0.125, 0], [d2 - 0.03, 1], [d2 + 0.028, 1], [d2 + 0.13, 0.42]);
  const high = track(p, [d1 - 0.15, 0], [d1 - 0.1, 1], [d1 - 0.055, 1], [d1, 0], [d1 + 0.012, 0], [d1 + 0.05, 1], [d1 + 0.075, 1], [d1 + 0.105, 0], [d2 - 0.14, 0], [d2 - 0.1, 1], [d2 - 0.055, 1], [d2, 0], [d2 + 0.012, 0], [d2 + 0.06, 1]);
  const left = 2 - r.jobs.filter(([, , at]) => p >= at - 0.14).length;
  const pick = FLOOR - THICK * (r.jobs.indexOf(now) === 0 ? 2 : 1);
  const [cx, cz] = spot(now[0], now[1]);
  const to: Flat = [cx, cz + ran];
  const [a0, a1] = [angle(r.at, r.pile), angle(r.at, to)];
  let swing = a1 - a0;
  if (Math.sign(swing) !== r.way) swing += r.way * Math.PI * 2;
  const a = a0 + swing * over;
  const far = mix(Math.hypot(r.pile[0] - r.at[0], r.pile[1] - r.at[1]), Math.hypot(to[0] - r.at[0], to[1] - r.at[1]), over);
  const y = mix(mix(pick, seat - THICK, over), -66, high);
  const hand: V = [r.at[0] + Math.cos(a) * far, y, r.at[1] + Math.sin(a) * far];

  // Two bones between the shoulder and the wrist: the elbow is where they meet, above.
  const [dx, dy] = [far, y - CUFF - SHOULDER];
  const d = Math.min(LONG + REACH - 0.5, Math.hypot(dx, dy));
  const lift = Math.acos((LONG * LONG + d * d - REACH * REACH) / (2 * LONG * d));
  const one = Math.atan2(dy, dx) - lift;
  const knee: Flat = [Math.cos(one) * LONG, Math.sin(one) * LONG];
  const two = Math.atan2(dy - knee[1], dx - knee[0]);
  const base = mul(yard, place(r.at[0], 0, r.at[1]));
  const arm = mul(base, turn('y', -a), place(0, SHOULDER));
  const elbow = mul(arm, place(knee[0], knee[1]));

  const stand: Part[] = [
    { body: STAND, m: base, of: IRON },
    { body: TURRET, m: mul(base, turn('y', -a)), of: [IRON, YELLOW] },
  ];
  const pile = (): void => {
    paint(g, e, pallet);
    for (let i = 0; i < left; i++) {
      const job = r.jobs[1 - i]!;
      const m = mul(yard, pose({ at: [r.pile[0], FLOOR - THICK * (i + 1), r.pile[1]], lean: 1 }));
      // Of the lower one only the edge is seen.
      if (i < left - 1) paint(g, e, [{ body: CARD, m: mul(m, place(0, 0, -THICK / 2), size(w, h, THICK)), of: PAPER }], { ink: 0.9 });
      else tile(s, e, m, job[0], job[1], w, h);
    }
  };
  const behind = r.pile[1] < r.at[1];
  if (behind) pile();
  paint(g, e, stand);
  if (!behind) pile();
  const load = (): void => {
    if (p >= now[2] - 0.14 && p < now[2]) {
      const m = mul(yard, pose({ at: hand, lean: 1 }));
      if (over > 0.3) shadow(g, e, [{ body: CARD, m: mul(m, size(w, h, 1)), of: PAPER }], { level: seat - 1, alpha: 0.32 * (1 - high * 0.5) * span(over, 0.3, 0.6) });
      tile(s, e, m, now[0], now[1], w, h);
    }
  };
  const upper: Part[] = [{ body: UPPER, m: mul(arm, turn('z', one)), of: YELLOW }, { body: HIP, m: arm, of: IRON }];
  const front = toWorld(YARD, hand)[2] > toWorld(YARD, [r.at[0], 0, r.at[1]])[2];
  if (!front) load();
  paint(g, e, upper);
  if (front) load();
  paint(g, e, [
    { body: CUP, m: mul(yard, place(...hand)), of: [SOOT, STEEL] },
    { body: FORE, m: mul(elbow, turn('z', two)), of: YELLOW },
    { body: WRIST, m: mul(elbow, turn('z', two), place(REACH, 0)), of: IRON },
    { body: KNEE, m: elbow, of: IRON },
  ]);
}
