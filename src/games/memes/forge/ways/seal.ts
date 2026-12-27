import { clamp01, easeIn, easeOut, lay, mix, span, type Forge } from '../kit';
import { BRASS, brink, cloud, drop, glide, halo, homeward, matter, PALEWOOD, PAPER, pit, pose, puff, rectOn, ringing, rise, slab, spray, standOf, track, trapdoor, WOOD, type Pose } from '../props';
import { block, lathe, LIGHT, loft, mul, paint, place, prism, shadow, size, spot, toWorld, turn, type Eye, type M, type Part, type Solid, type V } from '../solid';
import type { Pen } from '../../letters';

/** A letter on a writing desk: closed, sealed with real wax, and then the picture wants to get out. */
type Flat = readonly [number, number];
const LEATHER = matter([18, 20, 34], [24, 42, 52], [36, 72, 76], [64, 108, 104], [150, 190, 172]);
/** The inner flaps of an envelope lie in the shade of the others. */
const FOLDED = matter([128, 94, 80], [176, 140, 114], [214, 184, 150], [234, 212, 180], [255, 246, 226]);
const LINING = matter([72, 8, 30], [112, 16, 38], [150, 32, 50], [172, 50, 62], [190, 76, 78]);
const WAX = matter([92, 6, 26], [146, 10, 32], [200, 24, 42], [232, 62, 60], [255, 168, 150]);

/* The desk: a wedge, a board on it, leather on the board, and a ledge so that nothing slides off. */
const LEAN = 0.8;
/** It stands a little askew, so that one of its sides is seen, too. */
const ASKEW = -0.29;
const stand = (k = 1): M => mul(place(0, 0, -5 * k), turn('y', ASKEW * k));
const wedge = (x: number, by: number): V[] => [[x, 0, 38 - by], [x, -14 + by, 38 - by], [x, -38 + by, -38 + by], [x, 0, -38 + by]];
const DESK = loft([wedge(-59, 1), wedge(-58, 0), wedge(58, 0), wedge(59, 1)]);
/** The opening it comes through, and how far down it is out of sight. */
const RIM = rectOn(stand(), 65, 44);
const DEEP = 88;
const PLINTH = block(126, 4, 84, 1);
const DRAWER = block(50, 7.6, 2.4, 0.7);
const KNOB = lathe([[0, -3.2], [1.7, -2.8], [2.2, -1.6], [1, -0.6], [1.2, 0]], 8);
const BOARD = block(118, 86, 3.2, 0.8);
const PAD = block(106, 74, 0.8, 0.3);
const LEDGE = block(121, 5, 8, 1.1);
/** On the slope: x to the right, y down along it, z away from it. */
const SLOPE = mul(pose({ at: [0, -26, 0], lean: LEAN }), place(0, 0, 0.2));

/** Turned like a chess piece. Zero is the middle of the brass, which looks down. */
const DIE = lathe([[8.8, 0], [10.6, -0.9], [10.6, -3.6], [9.4, -4.6], [4.6, -7.4], [4.4, -9.4], [6.4, -10.4], [6.4, -12.4], [4.8, -13.2]], 14);
const HANDLE = lathe([[4.4, -13], [5.4, -16], [7.8, -22], [8, -26], [6, -33], [4.2, -38], [4.6, -40], [7, -44], [7, -48], [4.6, -51.4], [0, -52.4]], 14);
const STICK = loft([5, 6, 6, 5].map((w, i): V[] => {
  const [y, h] = [[2.5, 0, -62, -63.2][i]!, w / 2];
  return [[-h, y, -h], [h, y, -h], [h, y, h], [-h, y, h]];
}));
const FLAME = lathe([[0, -18], [1.9, -12], [4.2, -6], [4.4, -3], [2.8, 0], [0, 1.4]], 8);
const DROP = lathe([[0, -5.4], [1, -2.6], [1.9, -0.2], [1.9, 1], [1.1, 2.1], [0, 2.5]], 8);

const wobble = (a: number): number => 1 + 0.06 * Math.sin(a * 3 + 1) + 0.045 * Math.sin(a * 5 + 2.4);
/** From its foot to its middle: how wide and how high. Soft wax is a dome, the stamp leaves a rim and a floor. */
const rings = (r: number, high: number, pressed: number): Flat[] => ([[1, 0, 1, 0], [1.04, 0.3, 1.06, 0.34], [0.95, 0.76, 1, 0.86], [0.74, 0.96, 0.86, 1], [0.4, 1.06, 0.76, 0.42]] as const).map(([a, b, c, d]) => [mix(a, c, pressed) * r, mix(b, d, pressed) * high]);
/** Wax on paper, facing along z. */
const puddle = (r: number, high: number, pressed: number): Solid =>
  loft(rings(r, high, pressed).map(([q, z]) => Array.from({ length: 20 }, (_, i): V => ((a) => [Math.cos(a) * q * wobble(a), Math.sin(a) * q * wobble(a), z])((i / 20) * Math.PI * 2))));
const ROUND = 13.2;
const THICK = 3.6;
/** The line on which the seal breaks: between the eyes and the smile. */
const ZIGZAG: readonly Flat[] = [[-0.66, 0.9], [-0.34, -1.3], [-0.05, 1.3], [0.3, -1], [0.62, 0.8]];
const half = (up: boolean): Solid =>
  loft(
    rings(ROUND, THICK, 1).map(([q, z]) => {
      const arc = Array.from({ length: 11 }, (_, i): V => ((a) => [Math.cos(a) * q * wobble(a), Math.sin(a) * q * wobble(a), z])((up ? Math.PI : 0) + (i / 10) * Math.PI));
      return [...arc, ...(up ? [...ZIGZAG].reverse() : ZIGZAG).map(([x, y]): V => [x * q, y, z])];
    }),
  );
const SEALED = puddle(ROUND, THICK, 1);
const HALVES = [half(true), half(false)] as const;
/** The stamp has a face. */
const EYES = [-3.6, 3.6].map((x): Part => ({ body: lathe([[1.7, 0], [1.5, -0.9], [0, -1.4]], 7), m: mul(place(x, -3.2, THICK * 0.42), turn('x', Math.PI / 2)), of: WAX }));
const smile = (r: number, dy: number): Flat[] => Array.from({ length: 9 }, (_, i) => ((a) => [Math.cos(a) * r, Math.sin(a) * r + dy])(0.18 + (i / 8) * (Math.PI - 0.36)));
const SMILE: Part = { body: prism([...smile(6.6, 0.4), ...smile(5.2, -0.6).reverse()], 1.1, 0.25), m: place(0, 1, THICK * 0.42 + 0.5), of: WAX };

/** Fills an outline that lies flat on something. */
function flat(g: Pen, e: Eye, m: M, at: readonly V[], fill: string, alpha = 1): void {
  g.save();
  g.globalAlpha *= alpha;
  g.beginPath();
  at.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](...(spot(e, m, v).slice(0, 2) as [number, number])));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.restore();
}
/** Where the shadow of a point falls on the slope, which is the plane z = 0 there. */
const cast = ((): ((v: V) => V) => {
  const a = (LEAN * Math.PI) / 2;
  const [y, z] = [-LIGHT[1] * Math.cos(a) - LIGHT[2] * Math.sin(a), LIGHT[1] * Math.sin(a) - LIGHT[2] * Math.cos(a)];
  return ([px, py, pz]) => [px + (LIGHT[0] / z) * pz * 0.8, py - (y / z) * pz * 0.8, 0.05];
})();

const DROPS = [0.3, 0.335, 0.37] as const;
const PRESS = 0.462;
const FREE = 0.545;

export const seal: Forge = {
  ms: 4750,
  still: 0.44,
  cues: [[0.05, 'swish'], [0.12, 'paper'], [0.2, 'fold'], [0.265, 'fire'], [0.3, 'pour'], [PRESS, 'stamp'], [PRESS + 0.01, 'hiss'], [0.615, 'latch'], [0.645, 'paper'], [0.69, 'swish'], [0.93, 'ding']],
  draw(s) {
    const { g, p, calm } = s;
    const go = glide(span(p, 0.755, 0.925));
    if (go === 1) return lay(s);
    const st = standOf(s, { side: 106, up: 150, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 92 / W, 58 / H);
    const [ew, eh] = [W * k + 9, H * k + 8];

    const shake = calm ? 0 : ringing(span(p, PRESS, PRESS + 0.1)) * 1.3;
    const { sunk, open: hatch } = trapdoor(p, 0.09, 0.785, 0.88);
    const down = mul(place(0, shake + sunk * DEEP, 0), stand());
    // The empty envelope goes down with the desk. When it comes sailing in, the desk is still on its way up.
    const gone = p > 0.5 ? sunk * DEEP : 0;
    const slope = mul(down, SLOPE);

    /* ---------------------------------------- the desk */
    const desk: Part[] = [
      { body: PLINTH, m: mul(down, place(0, -2, 0)), of: WOOD },
      { body: DESK, m: down, of: WOOD },
      { body: DRAWER, m: mul(down, place(0, -8.2, 38)), of: PALEWOOD },
      { body: KNOB, m: mul(down, place(0, -8.2, 39), turn('x', Math.PI / 2)), of: BRASS },
      { body: BOARD, m: mul(slope, place(0, 0, 1.6)), of: WOOD },
      { body: PAD, m: mul(slope, place(0, -2, 3.6)), of: LEATHER },
      { body: LEDGE, m: mul(slope, place(0, 41, 5.4)), of: PALEWOOD },
    ];
    shadow(g, e, [desk[0]!, desk[1]!, desk[4]!], { alpha: 0.42 * (1 - Math.min(1, sunk * 3)) });
    pit(g, e, RIM, hatch, sunk, () => paint(g, e, desk));

    /* ---------------------------------------- the envelope */
    // It sails in like paper does, lands on its lower edge and falls flat.
    const lies = mul(place(0, 0, 4), place(0, 38 - eh / 2, 0));
    const [oy, oz] = [Math.sin((LEAN * Math.PI) / 2), Math.cos((LEAN * Math.PI) / 2)];
    const rest: Pose = { at: [0, -26 + shake + gone - oz * (38 - eh / 2) * -1 - oy * 4.2, oz * 4.2 + oy * (38 - eh / 2)], lean: LEAN };
    const fly = easeOut(span(p, 0.015, 0.115));
    const settle = track(p, [0.095, 1], [0.125, 0, drop]) + 0.1 * Math.abs(ringing(span(p, 0.125, 0.17), 1));
    const env = mul(stand(), pose({
      at: [mix(-150, 0, fly), rest.at[1] - (1 - fly) * 120 - Math.sin(fly * Math.PI) * 14, rest.at[2] + (1 - fly) * 70],
      lean: LEAN - 0.34 * settle * (1 - 0.6 * (1 - fly)),
      turn: (1 - fly) * -0.9 + Math.sin(fly * 7) * (1 - fly) * 0.3,
    }));
    const wide = ew / 2;
    const top = eh / 2;
    const tip = eh * 0.14;
    const seat = tip - 6;
    const back = block(ew, eh, 2.4, 0.5);
    const side = (q: 1 | -1): Solid => prism([[q * wide, -top], [q * wide, top], [q * eh * 0.04, tip * 0.3]], 0.7);
    const pocket = prism([[-wide, top], [-eh * 0.05, -eh * 0.015], [eh * 0.05, -eh * 0.015], [wide, top]], 0.8);
    const lid = prism([[-wide + 0.6, 0], [wide - 0.6, 0], [eh * 0.06, top + tip - eh * 0.03], [0, top + tip], [-eh * 0.06, top + tip - eh * 0.03]], 0.8, 0, [1, 0, 0]);

    // The flap: 0 closed, about 2.6 thrown back. The wax holds it for a moment before it gives way.
    const open = track(p, [0.135, 2.5], [0.2, 0, (q) => q ** 1.7], [0.615, 0], [0.622, 0.09, easeOut], [0.638, 0.11], [0.705, 2.62, (q) => mix(glide(q), rise(q), 0.4)]) + 0.16 * ringing(span(p, 0.2, 0.235), 1) ** 2 + 0.16 * ringing(span(p, 0.705, 0.76), 1.5);
    const hinge = mul(env, place(0, -top, 2.5), turn('x', -open));

    // The picture on thick paper. It slides out between the flaps, and only then it may come to us.
    const q = span(p, 0.672, 0.772);
    const out = (q * q * (2 - q) + 0.35 * rise(span(p, 0.772, 0.86))) * (H * k + 7);
    const from: Pose = { at: [0, rest.at[1] - gone - oz * (out - 0.5) - oy * 1.4, rest.at[2] - oy * (out - 0.5) + oz * 1.4], lean: LEAN, k };
    const inside = mul(env, place(0, 0.5 - out, 1.4), size(k));
    const loose = p > 0.772;
    const sheet = (): void => slab(s, e, loose ? mul(stand((1 - go) ** 2), homeward(st, from, go, 6)) : inside, W, H, { thick: mix(1.6, 0.8, go) / k ** (1 - go), hot: 0, of: PAPER });

    if (p > 0.77 && sunk >= 1) return sheet();
    g.save();
    if (p > 0.77) brink(g, e, RIM);
    const lift = mix(26, 0, fly) + settle * 9;
    if (p > 0.015) flat(g, e, mul(slope, lies), ([[-wide, -top, 0], [wide, -top, 0], [wide, top, 0], [-wide, top, 0]] as const).map((v) => cast([v[0], v[1], 3 + lift])), '#0a0d18', 0.46 * fly);
    paint(g, e, [{ body: back, m: mul(env, place(0, 0, -0.2)), of: PAPER }]);
    const flap: Part = { body: lid, m: mul(hinge, place(0, 0, 0.4)), of: [PAPER, LINING] };
    const halves = p >= 0.615;
    const on = (m: M, parts: readonly Part[]): Part[] => parts.map((q2) => ({ ...q2, m: mul(m, q2.m ?? place(0, 0, 0)) }));
    const upper = mul(hinge, place(0, top + seat, 0.8));
    // Thrown back it lies behind the picture, and the wax on it looks the other way.
    if (open > 1.5) paint(g, e, [flap]);
    if (!loose && (open > 0.02 || p < 0.21)) sheet();
    paint(g, e, [{ body: side(-1), m: mul(env, place(0, 0, 1.9)), of: FOLDED }, { body: side(1), m: mul(env, place(0, 0, 1.9)), of: FOLDED }, { body: pocket, m: mul(env, place(0, 0, 2.5)), of: PAPER }], { ink: 0.8 });
    const broken = (m: M, i: 0 | 1): void => {
      paint(g, e, on(m, [{ body: HALVES[i], of: WAX }]), { ink: 0.8 });
      paint(g, e, on(m, i ? [SMILE] : EYES), { ink: 0.35 });
    };
    if (halves) broken(mul(env, place(0, seat + 0.5 * easeOut(span(p, 0.615, 0.63)), 2.9)), 1);
    if (open <= 1.5) {
      if (open > 0) flat(g, e, env, [[-wide, -top, 2.95], [wide, -top, 2.95], [open * 9, -top + (top + tip) * Math.max(0, Math.cos(open * 0.85)), 2.95]], '#4a1a18', 0.3 * clamp01(open * 4));
      paint(g, e, [flap]);
      if (halves) broken(upper, 0);
    }

    /* ---------------------------------------- wax and stamp */
    const place0 = mul(env, place(0, seat, 3.3));
    const wet = 1 - span(p, PRESS + 0.02, 0.58);
    const grown = DROPS.reduce((sum, at, i) => sum + (easeOut(span(p, at, at + 0.035)) + 0.2 * ringing(span(p, at, at + 0.07), 1.5)) * [7.4, 2.4, 1.7][i]!, 0);
    const stuck = track(p, [PRESS, 0], [PRESS + 0.006, 1, easeOut]);
    // Up: away from the paper. It is held by the wax, comes off with a jerk and swings out of the picture.
    const high = track(p, [0.385, 120], [0.43, 30, easeOut], [0.441, 33, rise], [PRESS, 1.5, (v) => v ** 2.4], [0.522, 1.5], [FREE, 5.6, (v) => v ** 1.6], [0.562, 26, rise], [0.61, 170, easeIn]);
    if (p > DROPS[0] && !halves) {
      const r = mix(grown, ROUND, stuck);
      const body = p > FREE ? SEALED : puddle(r, mix(1.4 + r * 0.24, THICK, stuck), stuck);
      flat(g, e, place0, Array.from({ length: 16 }, (_, i): V => [Math.cos((i / 8) * Math.PI) * r * 1.05 + 1.3, Math.sin((i / 8) * Math.PI) * r * 1.05 - 0.4, 0]), '#3a0c18', 0.34);
      const jump = p > FREE ? 1 + 0.12 * ringing(span(p, FREE, FREE + 0.05), 1.5) : 1;
      paint(g, e, [{ body, m: mul(place0, size(1, 1, jump)), of: WAX, lit: 0.07 * wet }], { ink: 0.9 });
      if (p > FREE) paint(g, e, on(place0, [...EYES, SMILE]), { ink: 0.35 });
    }
    // The stick burns at its lower end, and what melts there falls down.
    const away = track(p, [0.2, 1], [0.262, 0, easeOut], [0.372, 0], [0.43, 1, easeIn]);
    if (away < 1) {
      const over = toWorld(place0, [0, 0, 0]);
      const end: V = [over[0] + 1 + away * 150, over[1] - 27 - away * 80 + (calm ? 0 : Math.sin(p * 90) * 0.5), over[2] + 2 + away * 20];
      for (const at of DROPS) {
        const swell = span(p, at - 0.045, at - 0.022);
        if (swell <= 0 || p >= at) continue;
        const fall = drop(span(p, at - 0.022, at));
        paint(g, e, [{ body: DROP, m: mul(place(end[0], mix(end[1] + 3.5, over[1], fall), over[2] + 2), size(0.4 + swell * 0.75, (0.4 + swell * 0.75) * (1 + fall * 0.3), 0.4 + swell * 0.75)), of: WAX, lit: 0.14 }], { ink: 0.8 });
      }
      halo(g, e, [end[0], end[1] - 6, end[2]], 46, 46, 0.4 * (1 - away), [255, 160, 70]);
      paint(g, e, [{ body: STICK, m: mul(place(...end), turn('z', 0.62), turn('x', 0.35), turn('y', 0.5)), of: WAX }], { glow: { at: [end[0] - 8, end[1] - 8, end[2] + 8], reach: 40, k: 0.7 } });
      for (const [q2, tint, seed] of [[1, ['#e8501c', '#ff8a2a'], 0], [0.62, ['#ffb536', '#ffd25a'], 2], [0.32, ['#fff0c0', '#fff8e0'], 4]] as const) {
        const sway = (calm ? 0.05 : 0.13) * Math.sin(p * 150 + seed);
        const m: M = [q2, sway * q2, 0, end[0] - 0.5, 0, q2 * (1 + (calm ? 0.03 : 0.1) * Math.sin(p * 210 + seed)), 0, end[1] + 1.4, 0, 0, q2, end[2] + 5];
        paint(g, e, [{ body: FLAME, m, of: (shade) => tint[shade > 0.4 ? 1 : 0], bare: q2 < 1 }], { ink: 0.7 });
      }
    }
    if (p > 0.385 && p < 0.61) {
      const tilt = track(p, [0.385, -0.75], [0.432, -0.06, easeOut], [PRESS, 0], [FREE, 0.02], [0.61, 0.5]);
      const twist = track(p, [0.385, -0.8], [PRESS, -0.2], [0.475, -0.2], [0.51, 0.26], [0.61, 1]);
      const over = track(p, [0.385, -80], [0.432, -3, easeOut], [PRESS, 0], [FREE, 0], [0.61, 60, easeIn]);
      flat(g, e, place0, Array.from({ length: 16 }, (_, i): V => ((c) => [c[0], c[1], 0.1] as const)(cast([Math.cos((i / 8) * Math.PI) * 11 + over, Math.sin((i / 8) * Math.PI) * 11, Math.min(70, high)]))), '#2a0a18', 0.34 * (1 - span(high, 30, 70)));
      const m = mul(place0, place(over, 0, high), turn('x', Math.PI / 2), turn('z', tilt), turn('y', twist));
      // As long as it sticks, it pulls a neck out of the wax.
      if (p > 0.522 && p < FREE) {
        const pull = span(p, 0.522, FREE);
        paint(g, e, [{ body: lathe([[ROUND * 0.7, -0.6], [mix(8.6, 2.6, pull), -high * 0.55], [8.2, -high - 0.3]], 12), m: mul(place0, turn('x', Math.PI / 2)), of: WAX, lit: 0.05 }], { ink: 0.8 });
      }
      paint(g, e, [{ body: DIE, m, of: BRASS }, { body: HANDLE, m, of: PALEWOOD }]);
    }
    // Hot wax under cold brass.
    const hiss = span(p, PRESS, PRESS + 0.13);
    if (hiss > 0 && hiss < 1)
      for (const [i, [x, y]] of ([[-15, -4], [14, 3], [1, -16]] as const).entries()) {
        const w = toWorld(place0, [x * (1 + easeOut(hiss) * 0.7), y, 3]);
        cloud(g, e, puff([w[0], w[1] - 20 * rise(hiss), w[2]], (4 + 5.5 * rise(hiss)) * (1 - drop(hiss)), i + 40));
      }
    for (const q3 of [-1, 1]) spray(s, e, toWorld(place0, [q3 * 11, 0, 3]), span(p, 0.62, 0.72), { n: 7, reach: 34, seed: 84 + q3, up: 0.9, colors: ['#c8182a', '#e83e3c', '#92101f'], size: 0.9, floor: -6 });
    g.restore();
    if (loose) sheet();
  },
};
