import { chance, clamp01, easeOut, mix, span, type Forge } from '../kit';
import { BRASS, cloud, drop, finish, glide, halo, hotMatter, ignite, IRON, lump, matter, pit, puff, RED, rise, ringing, SOOT, spray, standOf, STEEL, track, WOOD, YELLOW, type Puff } from '../props';
import { block, gear, lathe, mul, paint, picture, place, see, shadow, size, toWorld, tube, turn, type Glow, type M, type Part } from '../solid';

/** The rolls: how thick, how long, and how high above the table the metal goes between them. */
const [R, LONG, NIP] = [17, 98, -50] as const;
/** The way through the mill falls towards us, and the whole mill is turned a little so that its gears are seen. */
const [SLOPE, YAW] = [0.44, -0.3] as const;
/** It is built in its own units and then made as large as the table can carry. */
const Q = 0.87;
/** Where the stop at the end of the front table is, along that way. */
const END = 80;
/** From here on x goes along the rolls, y down through the way and z along it, towards us. Zero is between the rolls. */
const WAY = mul(place(0, NIP, 0), turn('x', SLOPE));
/** Bodies made around y, laid down along x. */
const ALONG = turn('z', Math.PI / 2);

const ROLL = lathe([[R - 1.4, LONG / 2 + 0.5], [R, LONG / 2 - 1.4], [R, 1.4 - LONG / 2], [R - 1.4, -LONG / 2 - 0.5]], 14, { mats: [1, 0, 0, 0, 1] });
const TEETH = 11;
const COG = gear(TEETH, R + 2.6, 9, { depth: 5.4, bevel: 0 });
const HUB = lathe([[7.4, 0], [7.4, -3], [5.6, -4.4]], 8);
const HOUSING = block(19, 86, 48, 2);
const SOLE = block(152, 9, 62, 1.6);
const SLOT = block(9, 60, 1);
const CHOCK = block(12, 14, 4, 0.9);
const SCREW = lathe([[4, 0], [4, -10]], 8);
const WHEEL = lathe([[9, 0], [10.4, -1.4], [10.4, -3.6], [9, -5]], 10);
const RAIL = block(5.4, 8, END + 6);
const LEG = block(7, 17, 7, 1);
const CASTOR = lathe([[3.8, 46.5], [3.8, -46.5]], 7);
const STOP = block(104, 9, 5, 1);
const CHUTE = block(108, 4, 74, 0.8);
const GUARD = block(5, 11, 74);
const CRANK = tube([[0, 0, 0], [3, 0, 8], [3, 0, 25]], 2.7, 6);
const GRIP = lathe([[2.6, 0], [3.6, -4], [3.6, -15], [2.6, -18]], 8);
const BRIGHT = matter([56, 42, 56], [94, 80, 92], [138, 124, 133], [182, 168, 170], [240, 226, 218]);
const PLATE = block(1, 1, 1);

export const rollers: Forge = {
  ms: 4600,
  still: 0.5,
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
    const { g, p, calm } = s;
    const st = standOf(s, { side: 104, up: 146, down: 26 });
    const { e, W, H, home } = st;
    const k = Math.min(1, 86 / W, 66 / H);
    const [w, h] = [W * k, H * k];
    const cold = glide(span(p, 0.7, 0.955));
    const go = glide(span(p, 0.76, 0.93));
    if (go === 1) return finish(s, 0.6, cold);

    const sink = 1 - easeOut(span(p, 0.012, 0.11)) + drop(span(p, 0.765, 0.885));
    const door = span(p, 0, 0.02) * (1 - span(p, 0.12, 0.15)) + glide(span(p, 0.75, 0.772)) * (1 - glide(span(p, 0.882, 0.92)));
    const DEEP = 172;
    const stand = mul(place(-1, 0, -24), turn('y', YAW), size(Q), place(-6, 0, 0));
    // The bar gives the mill a push when it is caught.
    const push = calm ? 0 : ringing(span(p, 0.2, 0.3), 3) * 1.6;
    const mill = mul(place(0, sink * DEEP, 0), stand, place(0, push * 0.5, push));
    const at = (x: number, y: number, z = 0): M => mul(mill, place(x, y, z));
    const way = mul(mill, WAY);

    // Heavy rolls need time to start, then they run evenly.
    const fed = track(p, [0.2, 0], [0.25, 0.06, drop], [0.6, 1, (q) => q]);
    const turned = track(p, [0.08, -0.5], [0.2, 0, drop], [0.25, 0.06, (q) => q], [0.6, 1, (q) => q], [0.72, 1.22, rise]) * (h / R);
    const lead = fed < 1 ? fed * h : mix(h, END - 3, drop(span(p, 0.6, 0.69))) - (calm ? 0 : Math.abs(ringing(span(p, 0.69, 0.76), 1.5)) * 3);
    const hot = track(p, [0, 0.84], [0.6, 0.76], [0.76, 0.6]);
    const lift = 1.6 * span(p, 0.2, 0.22) * (1 - span(p, 0.6, 0.62));
    const middle = toWorld(way, [0, -18, Math.max(0, lead * 0.6)]);
    const glow: Glow = { at: middle, reach: 96, k: 0.78 * span(p, 0.2, 0.3) * hot * (1 - go) };
    const behind: Glow = { at: toWorld(way, [0, -20, -34]), reach: 80, k: 0.9 * span(p, 0.1, 0.145) * (1 - fed) };

    /** One roll with its gear, `side` -1 above the way and 1 below it. Together they turn like a mangle. */
    const roll = (side: number): { drum: Part; cog: Part[] } => {
      const m = mul(way, place(0, side * (R + 0.6) + (side < 0 ? -lift : 0), 0));
      const a = side * turned + 0.2;
      return {
        drum: { body: ROLL, m: mul(m, turn('x', -a), ALONG), of: side < 0 ? [BRIGHT, IRON] : IRON },
        cog: [
          { body: COG, m: mul(m, place(LONG / 2 + 25, 0, 0), turn('x', -a), turn('y', Math.PI / 2), turn('z', side > 0 ? Math.PI / TEETH : 0)), of: side < 0 ? BRASS : STEEL },
          { body: HUB, m: mul(m, place(LONG / 2 + 29.5, 0, 0), turn('x', -a), ALONG), of: IRON },
        ],
      };
    };
    const [upper, lower] = [roll(-1), roll(1)];
    const housing = (side: number): Part[] => {
      const x = side * (LONG / 2 + 10);
      return [
        { body: SCREW, m: at(x, -90), of: BRASS },
        { body: WHEEL, m: mul(at(x, -99), turn('y', side * lift * 0.4)), of: RED },
        { body: HOUSING, m: at(x, -50), of: IRON },
        { body: SLOT, m: at(x, -50, 23.7), of: SOOT },
        { body: CHOCK, m: at(x, NIP - R * 0.9 - lift, 25), of: STEEL },
        { body: CHOCK, m: at(x, NIP + R * 0.9, 25), of: STEEL },
      ];
    };
    const [left, right] = [housing(-1), housing(1)];
    const sole: Part = { body: SOLE, m: at(4, -4.5), of: IRON };

    // The sheet lies on the way, and then turns to us while it comes home.
    const flat = mul(way, place(0, -1.6, lead - h / 2), turn('x', -Math.PI / 2));
    const from = toWorld(flat, [0, 0, 0]);
    const lean = 1 - (SLOPE * 2) / Math.PI;
    const sheet = go === 0 ? mul(flat, size(k)) : mul(place(mix(from[0], home[3]!, go), mix(from[1] - sink * DEEP, home[7]!, go) - Math.sin(go * Math.PI) * 6, mix(from[2], home[11]!, go) + Math.sin(go * Math.PI) * 26), turn('y', YAW * (1 - go)), turn('x', (-mix(lean, (e.tilt * 2) / Math.PI, go) * Math.PI) / 2), size((k * Q) ** (1 - go)));
    const metal = (): void => {
      const thick = mix(2.6, 2, go) / (go === 0 ? k * Q : 1);
      const warm = hot * (1 - cold);
      paint(g, e, [{ body: PLATE, m: mul(sheet, place(0, 0, -thick / 2), size(W, H, thick)), of: warm > 0.25 ? hotMatter(warm * 0.8) : IRON }], { ink: 0.9, glow });
      if (!picture(g, e, sheet, s.meme, W, H)) return;
      // It is hottest where it has just left the rolls.
      const [a, b, c] = [see(e, toWorld(sheet, [-W / 2, H / 2, 0])), see(e, toWorld(sheet, [0, -H / 2, 0])), see(e, toWorld(sheet, [W / 2, H / 2, 0]))];
      const q = cold * 1.5;
      const low = [mix((a[0] + c[0]) / 2, b[0], q - 0.5), mix((a[1] + c[1]) / 2, b[1], q - 0.5)] as const;
      const high = [mix((a[0] + c[0]) / 2, b[0], q + 0.5), mix((a[1] + c[1]) / 2, b[1], q + 0.5)] as const;
      ignite(g, hot * (1 - cold ** 3), [low, high, mix(0.58, 0, clamp01(cold * 2.5))]);
    };

    if (sink < 1) shadow(g, e, [sole, left[2]!, right[2]!, upper.drum, { body: STOP, m: mul(way, place(0, 2, END)), of: IRON }], { alpha: 0.42 });
    halo(g, e, middle, 110, 80, 0.36 * glow.k);

    const rim = ([[-76, -36], [92, -36], [92, 36], [62, 38], [62, 84], [-62, 84], [-62, 38], [-76, 36]] as const).map(([x, z]) => toWorld(stand, [x, 0, z]));
    pit(g, e, rim, door, sink, () => {
      paint(g, e, [
        { body: CHUTE, m: mul(way, place(0, 10, -58)), of: SOOT },
        { body: GUARD, m: mul(way, place(-52, 4, -58)), of: IRON },
        { body: GUARD, m: mul(way, place(52, 4, -58)), of: IRON },
      ], { glow: behind });
      // The bar falls onto the chute behind, slides down, and becomes shorter as the rolls eat it.
      if (fed < 1) {
        const long = 32 * (1 - fed);
        const fall = track(p, [0.05, 150], [0.145, 0, (q) => q ** 1.8]) + (calm ? 0 : Math.abs(ringing(span(p, 0.145, 0.2), 1.5)) * 6);
        const back = track(p, [0.152, 36], [0.2, 2, drop]);
        if (p > 0.05) paint(g, e, [{ body: lump(14, 0.55), m: mul(way, place(0, -6 - fall, -back - long / 2), turn('x', -Math.PI / 2), size(w * 0.98, long, 1)), of: [hotMatter(0.74), hotMatter(0.6)] }]);
      }
      paint(g, e, [sole, ...left, lower.drum], { glow });
      const slats: Part[] = [];
      for (let z = 16; z < END - 4; z += 15) slats.push({ body: CASTOR, m: mul(way, place(0, 5.6, z), turn('x', -Math.min(turned, lead / 3.4)), ALONG), of: IRON });
      const legs = [-1, 1].map((side): Part => {
        const [x, y, z] = toWorld(WAY, [side * 50, 6, END - 6]);
        return { body: LEG, m: at(x, y + 8.5, z), of: IRON };
      });
      paint(g, e, [...legs, { body: RAIL, m: mul(way, place(-50, 4, END / 2 + 6)), of: IRON }, ...slats], { glow });
      if (go === 0 && fed > 0) {
        // Only what has come through: the line between the rolls is where it begins.
        const [a, b] = [see(e, toWorld(way, [-80, 0, 0])), see(e, toWorld(way, [80, 0, 0]))];
        g.save();
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
        g.lineTo(b[0] + 400, b[1] + 900);
        g.lineTo(a[0] - 400, a[1] + 900);
        g.clip();
        metal();
        g.restore();
      }
      paint(g, e, [upper.drum, { body: RAIL, m: mul(way, place(50, 4, END / 2 + 6)), of: IRON }, { body: STOP, m: mul(way, place(0, 2, END + 2)), of: YELLOW }, ...right, ...lower.cog, ...upper.cog], { glow });
      const crank = mul(way, place(LONG / 2 + 33, R + 0.6, 0), turn('x', -turned - 0.9));
      paint(g, e, [{ body: CRANK, m: crank, of: IRON }, { body: GRIP, m: mul(crank, place(3, 0, 25), turn('z', Math.PI / 2)), of: WOOD }], { glow });
    });

    spray(s, e, toWorld(way, [0, 2, -50]), span(p, 0.143, 0.24), { n: 18, reach: 40, seed: 4, up: 0.9, floor: -50 });
    // Flakes jump off where it comes out.
    if (p > 0.2 && p < 0.64)
      for (let i = 0; i < (calm ? 1 : 3); i++) {
        const beat = p * 11 + i / 3;
        if (beat % 1 > 0 && p - (beat % 1) / 11 > 0.2) spray(s, e, toWorld(way, [(chance(Math.floor(beat), i) - 0.5) * w * 0.9, -3, 14]), beat % 1, { n: 6, reach: 24, seed: Math.floor(beat) * 3 + i, up: 0.8, floor: -8 });
      }
    if (p > 0.7 && p < 0.88) {
      const puffs = Array.from({ length: 7 }, (_, i): Puff[] => {
        const q = span(p, 0.705 + (i % 4) * 0.012, 0.82 + chance(i, 2) * 0.05);
        const side = i % 2 ? 1 : -1;
        const [x, y, z] = toWorld(stand, toWorld(WAY, [side * (w / 2 + 4 + q * 16), -4 - easeOut(q) * (14 + chance(i, 7) * 20), 20 + ((i * 17) % 60)]));
        return puff([x, y, z], Math.sin(Math.PI * q ** 0.6) * (4.6 + chance(i, 1) * 4), i);
      });
      cloud(g, e, puffs.flat(), { warm: 0.3 * (1 - span(p, 0.7, 0.8)) });
    }
    if (go > 0) metal();
  },
};
