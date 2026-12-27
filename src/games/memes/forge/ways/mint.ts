import type { Pen } from '../../letters';
import { clamp01, easeIn, easeOut, lay, mix, span, type Forge, type Scene } from '../kit';
import { between, BRASS, burst, glide, homeward, IRON, matter, pit, rectOn, RED, rgb, rise, ringing, spray, standOf, STEEL, track, trapdoor, WOOD, type Rgb } from '../props';
import { block, lathe, LIGHT, loft, mul, paint, picture, place, shadow, spot, turn, type Eye, type M, type Part, type Solid, type V } from '../solid';

/** A blank rolls down a chute onto the die, a screw press strikes the picture into it, and the coin jumps up and grows into the meme. */

type Flat = readonly [number, number];
const GOLD_TONES: readonly Rgb[] = [[104, 42, 14], [176, 98, 20], [236, 166, 40], [255, 212, 86], [255, 246, 196]];
const GROOVE_TONES: readonly Rgb[] = [[78, 28, 14], [122, 60, 18], [176, 104, 24], [214, 148, 46], [250, 206, 110]];
const GOLD = matter(...GOLD_TONES);

/* ------------------------------------------------------------ the press */

/** It stands a little askew, so that one column is behind the die and the other one in front. */
const ASKEW = -0.52;
/** Where the lower die ends and the coin lies. */
const TOP = -34;
const COLUMN = 46;
/** How far the punch hangs above the die: a blank on its edge has to pass under it. */
const HIGH = 44;

/** A rectangle with its corners cut, lying at a height. */
const cut = (y: number, w: number, d: number, c: number): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([x, z]) => [x, y, z]);
const BASE = loft([cut(0, 59, 31, 8), cut(-7, 59, 31, 8), cut(-9.5, 56.5, 28.5, 7)]);
const SOCKET = lathe([[30.5, -9.5], [30.5, -14], [28.5, -16.5]], 12);
const COLLAR = lathe([[28, -16.5], [28, -22], [26.6, -23.5]], 12);
const DIE = lathe([[25.6, -23.5], [25.6, TOP + 1.4], [24.2, TOP]], 12);
const POST = lathe([[10.5, -9.5], [10.5, -14], [7, -17], [7, -107]], 8);
const HEADER = block(116, 19, 27, 2.4);
const NUT = lathe([[9.5, -124.5], [9.5, -129], [7.5, -131]], 6);
const BOSS = lathe([[15, -124.5], [15, -128], [12.5, -130.5]], 12);
const THREAD = lathe(Array.from({ length: 15 }, (_, i): Flat => [i % 2 ? 6.8 : 5.2, -i * 3.3]), 7);
const RAM = block(2 * COLUMN - 14, 9, 17, 1.6);
const SLEEVE = lathe([[10.5, 8], [10.5, -8], [9, -9.5]], 8);
const PUNCH = lathe([[20.5, 0], [21.5, -1.2], [21.5, -7], [14, -10], [14, -15]], 10);
const HUB_AT = -137;
const HUB = lathe([[11, 4], [11, -6], [8, -9]], 8);
const bar = (x: number, h: number, d: number): V[] => [[x, -h, -d], [x, -h, d], [x, h, d], [x, h, -d]];
const LIMB = loft([bar(5, 4.2, 4.6), bar(50, 2.8, 3)]);
const WEIGHT = lathe([[0, 12], [7, 10.4], [11.4, 5], [12, 0], [11.4, -5], [7, -10.4], [0, -12]], 10);

/* ------------------------------------------------------------ the chute */

const CHUTE_END: V = [-27, TOP - 1, 3];
const CHUTE_TILT = 0.21;
const CHUTE = mul(place(...CHUTE_END), turn('y', -0.1), turn('z', CHUTE_TILT));
const FLOOR = mul(CHUTE, place(-75, 2, 0));
const PLANK = block(150, 4, 18, 0.8);
const LIP = block(150, 9, 3.6, 1);
const PROP = loft([cut(0, 9, 7, 2), cut(-3, 8.6, 6.6, 2), cut(-5, 3.6, 3.6, 1), cut(-43, 3, 3, 1)]);

/* ------------------------------------------------------------ the coin */

const R = 21;
const SIDES = 36;
/** The outline of the coin at `square` 0, of the picture at 1, with the same number of points. A corner of the picture is always one of them. */
function outline(r: number, w: number, h: number, square: number): Flat[] {
  const n = SIDES / 4;
  const corner = Math.atan2(h, w);
  const from = [-corner, corner, Math.PI - corner, Math.PI + corner, Math.PI * 2 - corner];
  return Array.from({ length: SIDES }, (_, i) => {
    const [side, k] = [Math.floor(i / n), (i % n) / n];
    const a = mix(-Math.PI / 4, Math.PI / 4, k) + (side * Math.PI) / 2;
    const [x, y] = ([[w / 2, mix(-h / 2, h / 2, k)], [mix(w / 2, -w / 2, k), h / 2], [-w / 2, mix(h / 2, -h / 2, k)], [mix(-w / 2, w / 2, k), -h / 2]] as const)[side]!;
    const b = mix(a, mix(from[side]!, from[side + 1]!, k), square * 0.5);
    return [mix(Math.cos(b) * r, x, square), mix(Math.sin(b) * r, y, square)];
  });
}
/** Its front is at z = 0. Every second facet of the edge is a groove. */
function disc(at: readonly Flat[], thick: number): Solid {
  const chamfer = Math.min(0.8, thick * 0.2);
  const ring = (z: number, k: number): V[] => at.map(([x, y]) => [x * k, y * k, z]);
  const inside = 1 - chamfer / R;
  const body = loft([ring(-thick, inside), ring(-thick + chamfer, 1), ring(-chamfer, 1), ring(0, inside)]);
  const [a, b] = [SIDES + 1, SIDES * 2 + 1];
  return { ...body, faces: body.faces.map((f, i) => (i >= a && i < b && (i - a) % 2 ? { ...f, mat: 1 } : f)) };
}
/** How bright a flat thing is that looks where the z axis of `m` points. */
const bright = (m: M, side = 1): number => clamp01(0.36 + 0.46 * side * (m[2]! * LIGHT[0] + m[6]! * LIGHT[1] + m[10]! * LIGHT[2]) / (Math.hypot(m[2]!, m[6]!, m[10]!) || 1));

interface Coin {
  m: M;
  /** Its outline, and the body that has it. */
  at: readonly Flat[];
  body: Solid;
  thick: number;
  /** Size of the picture on it, in units. */
  pic: Flat;
  struck: boolean;
  /** How much of it is still gold. */
  gild: number;
  /** 0 a coin, 1 the picture. */
  square: number;
  ink: number;
}
function coin(s: Scene, e: Eye, { m, at, body, thick, pic, struck, gild, square, ink }: Coin): void {
  const { g } = s;
  paint(g, e, [{ body, m, of: [GOLD, matter(...GROOVE_TONES.map((c, i) => between(c, GOLD_TONES[i]!, square)))] }], { ink });
  const path = (k: number, z: number, dx = 0, dy = 0): void => {
    g.beginPath();
    for (const [x, y] of at) {
      const [a, b] = spot(e, m, [x * k + dx, y * k + dy, z]);
      g.lineTo(a, b);
    }
    g.closePath();
  };
  // Where the light comes from, along the face: the wall of the sunken field is dark on that side and bright on the other.
  const l = Math.hypot(m[0]!, m[4]!, m[8]!) || 1;
  const [lx, ly] = [(m[0]! * LIGHT[0] + m[4]! * LIGHT[1] + m[8]! * LIGHT[2]) / l, (m[1]! * LIGHT[0] + m[5]! * LIGHT[1] + m[9]! * LIGHT[2]) / l];
  const field = mix(0.84, 1, square);
  const deep = (1 - square) * 1.1;
  const sink = (tone: number, z: number): void => {
    path(field, z, lx * deep * 0.5, ly * deep * 0.5);
    g.fillStyle = GOLD(tone - 0.34, 0);
    g.fill();
    path(field - 0.02 * (1 - square), z, -lx * deep, -ly * deep);
    g.fillStyle = GOLD(tone + 0.4, 0);
    g.fill();
    path(field - 0.05 * (1 - square), z);
    g.fillStyle = GOLD(tone - 0.05, 0);
    g.fill();
  };
  const facing = front(e, m);
  if (facing === 0) return;
  if (facing < 0) {
    // The other side: a star, every ray of it with a light and a dark half.
    const tone = bright(m, -1);
    sink(tone, -thick);
    const r = Math.min(...at.map(([x, y]) => Math.hypot(x, y)));
    for (const half of [1, -1]) {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const [x, y, q] = [Math.cos(a) * r * (i % 2 ? 0.5 : 0.7), Math.sin(a) * r * (i % 2 ? 0.5 : 0.7), a + half * 0.39];
        [[0, 0], [x, y], [Math.cos(q) * r * 0.26, Math.sin(q) * r * 0.26]].forEach(([u, v], j) => {
          const [px, py] = spot(e, m, [u!, v!, -thick]);
          g[j ? 'lineTo' : 'moveTo'](px, py);
        });
        g.closePath();
      }
      g.fillStyle = GOLD(tone + half * 0.2, 0);
      g.fill();
    }
    return;
  }
  const tone = bright(m);
  if (square < 1) sink(tone, 0);
  if (!struck) return;
  g.save();
  path(mix(field - 0.05, 1, square), 0);
  g.clip();
  picture(g, e, m, s.meme, ...pic);
  // Metal has one colour. What is left of the picture is light and shade.
  if (gild > 0) {
    const coat = (mode: GlobalCompositeOperation, fill: string, alpha: number): void => {
      g.globalCompositeOperation = mode;
      g.globalAlpha = alpha * gild;
      g.fillStyle = fill;
      g.fill();
    };
    coat('saturation', '#808080', 1);
    coat('multiply', rgb([255, 206, 92]), 1);
    coat('lighter', rgb([112, 54, 6]), 0.7 + tone * 0.4);
  }
  g.restore();
}
/** 1 when its picture looks at us, -1 when its back does. */
function front(e: Eye, m: M): number {
  const [a, b, c] = [spot(e, m, [-1, 0, 0]), spot(e, m, [1, 0, 0]), spot(e, m, [0, 1, 0])];
  return Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
}

/* ------------------------------------------------------------ the action */

const HIT = 0.47;
const LEAP = 0.605;

function press(g: Pen, e: Eye, down: M, drop: number, swing: number, middle: () => void): void {
  const at = (x: number, y = 0, z = 0): M => mul(down, turn('y', ASKEW), place(x, y, z));
  const ram = TOP - HIGH + drop;
  const above = ram - 19.5;
  const hub = HUB_AT + drop;
  const arm = (half: number): M => mul(at(0, hub), turn('y', swing + half * Math.PI));
  const far = arm(0)[8]! < 0 ? 1 : 0;
  const limb = (half: number): Part[] => {
    const ball: Part = { body: WEIGHT, m: mul(arm(half), place(57, 0)), of: RED };
    const stick: Part = { body: LIMB, m: arm(half), of: STEEL };
    return half === far ? [stick, ball] : [ball, stick];
  };
  paint(g, e, [
    { body: BASE, m: at(0), of: IRON },
    { body: POST, m: at(-COLUMN), of: STEEL },
    { body: SOCKET, m: at(0), of: IRON },
    { body: COLLAR, m: at(0), of: BRASS },
    { body: DIE, m: at(0), of: STEEL },
  ]);
  middle();
  paint(g, e, [
    { body: SLEEVE, m: at(-COLUMN, above), of: IRON },
    { body: PUNCH, m: at(0, ram), of: STEEL },
    { body: RAM, m: at(0, above), of: IRON },
    { body: THREAD, m: mul(at(0, above - 3), turn('y', swing)), of: STEEL },
    { body: POST, m: at(COLUMN), of: STEEL },
    { body: SLEEVE, m: at(COLUMN, above), of: IRON },
    { body: HEADER, m: at(0, -115), of: IRON },
    { body: NUT, m: at(-COLUMN), of: BRASS },
    { body: NUT, m: at(COLUMN), of: BRASS },
    { body: BOSS, m: at(0), of: IRON },
    ...limb(far ? 0 : 1),
    { body: HUB, m: mul(at(0, hub), turn('y', swing)), of: IRON },
    ...limb(far ? 1 : 0),
  ]);
}

export const mint: Forge = {
  ms: 4700,
  still: 0.555,
  cues: [
    [0.2, 'coin'],
    [0.335, 'coin'],
    [0.395, 'gears'],
    [HIT, 'bighammer'],
    [LEAP, 'coin'],
    [0.65, 'swish'],
    [0.89, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    if (p >= 0.955) return lay(s);
    const st = standOf(s, { side: 106, up: 178, down: 26 });
    const { e, W, H } = st;
    const shake = calm ? 0 : ringing(span(p, HIT, HIT + 0.1)) * 2.4;
    const { sunk, open } = trapdoor(p, 0.09, 0.655, 0.79);
    const down = place(0, shake + sunk * 205);

    // The arm winds up, comes round with its heavy ends and drives the screw down. The blow throws it back.
    const turns = track(p, [0, 0.3], [0.345, 0.3], [0.392, 0.2], [HIT, 1.62, (q) => q ** 2.1], [HIT + 0.018, 1.62], [0.63, 0.3, (q) => mix(rise(q), glide(q), 0.4)]);
    const drop = ((turns - 0.3) / 1.32) * (HIGH - 5.6);
    const swing = -turns * Math.PI * 2;

    /* where the coin is */
    const struck = p >= HIT;
    const thick = struck ? 5.8 : 7.4;
    const go = span(p, LEAP, 0.9);
    const far = 132;
    let m: M;
    let square = 0;
    if (p < 0.2) {
      // It rolls as far as it turns.
      const x = mix(-far, 0, track(p, [0.02, 0], [0.13, 0.74, (q) => q ** 1.35], [0.2, 1, rise]));
      const y = x < CHUTE_END[0] ? TOP + (x - CHUTE_END[0]) * Math.tan(CHUTE_TILT) : TOP;
      const z = mix(CHUTE_END[2] - 10, 0, (x + far) / far);
      m = mul(place(x, y - R, z + thick / 2), turn('y', -0.1 * (x < -30 ? 1 : clamp01(-x / 30))), turn('z', x / R));
    } else if (go === 0) {
      // Then it topples, and its edge runs around under it, faster and lower, until it lies.
      const k = span(p, 0.2, 0.34);
      const lean = (Math.PI / 2) * (1 - glide(clamp01(k * 1.25)) * 0.8 - 0.2 * k ** 0.8) * (1 - k ** 6);
      const [c, d] = [Math.cos(lean), Math.sin(lean)];
      const way = Math.PI * 2 * (0.12 * k + 2.4 * k * k);
      m = mul(place((Math.sin(way) * d * thick) / 2, TOP - R * d - thick * c, (Math.cos(way) * d * thick) / 2), turn('y', way), turn('x', lean), turn('y', -way), turn('x', -Math.PI / 2));
    } else {
      const k = glide(go);
      const flip = Math.PI * 2 * glide(clamp01(go * 1.04));
      const high = Math.sin(Math.PI * go ** 0.8);
      const way = homeward(st, { at: [0, TOP - thick, 0], lean: 1 }, k);
      const axis = 0.3 * Math.sin(Math.PI * go);
      square = glide(span(p, 0.7, 0.86));
      m = mul(place(0, -high * 34, high * 46), way, turn('z', axis), turn('x', flip), turn('z', -axis));
    }
    const swell = mix(1, 1.5, glide(span(p, LEAP + 0.02, 0.76)));
    const r = R * (struck ? 1.05 : 1) * swell;
    const at = outline(r, W, H, square);
    const cover = Math.max(W, H) / Math.min(W, H);
    const [pw, ph] = W > H ? [r * 1.62 * cover, r * 1.62] : [r * 1.62, r * 1.62 * cover];
    const wide = 1 + 0.03 * (1 - glide(span(p, 0.84, 0.9)));
    const deep = go > 0 ? mix(thick * swell, 0.6, glide(span(p, 0.72, 0.9))) : thick;
    const it: Coin = {
      m: struck && go === 0 ? mul(place(0, shake), m) : m,
      at,
      body: disc(at, deep),
      thick: deep,
      // A little larger than its field, because in perspective its edge is cut from strips.
      pic: [mix(pw, W, square) * wide, mix(ph, H, square) * wide],
      struck,
      gild: 1 - glide(span(p, 0.77, 0.925)),
      square,
      ink: 1.1 * (1 - span(p, 0.8, 0.93)),
    };

    // The chute comes from the side, and goes back there as soon as it has been used.
    const slide = place(-260 * (1 - easeOut(span(p, 0, 0.075)) + easeIn(span(p, 0.35, 0.45))), 0);
    if (sunk < 1) {
      shadow(g, e, [{ body: BASE, m: mul(down, turn('y', ASKEW)), of: IRON }, { body: HEADER, m: mul(down, turn('y', ASKEW), place(0, -115)), of: IRON }, { body: PLANK, m: mul(slide, FLOOR), of: IRON }], { alpha: 0.36 });
      pit(g, e, rectOn(turn('y', ASKEW), 63, 36, [0, 0], 8), open, sunk, () => {
        paint(g, e, [{ body: PROP, m: mul(slide, place(-86, 0, -3)), of: IRON }]);
        press(g, e, down, drop, swing, () => {
          paint(g, e, [
            { body: LIP, m: mul(slide, FLOOR, place(0, -2.4, -10)), of: WOOD },
            { body: PLANK, m: mul(slide, FLOOR), of: WOOD },
          ]);
          if (go === 0 && p > 0.02) {
            if (p > 0.17) shadow(g, e, [{ body: it.body, m: it.m, of: GOLD }], { level: TOP, alpha: 0.4 });
            coin(s, e, it);
          }
          paint(g, e, [{ body: LIP, m: mul(slide, FLOOR, place(0, -2.4, 10)), of: WOOD }]);
        });
      });
    }
    if (go > 0) coin(s, e, it);
    burst(s, e, [0, TOP - 3, 0], 40, span(p, HIT - 0.002, HIT + 0.02), 5);
    spray(s, e, [0, TOP - 3, 0], span(p, HIT, HIT + 0.17), { n: 34, reach: 62, seed: 9, colors: ['#ffd65a', '#fff0b8', '#f0a32c'] });
  },
};
