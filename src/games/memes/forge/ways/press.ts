import type { Pen } from '../../letters';
import { chance, easeOut, mix, span, type Forge } from '../kit';
import { BRASS, cloud, drop, finish, glide, halo, homeward, hotMatter, IRON, lump, matter, PAPER, pit, pose, puff, RED, rise, ringing, slab, SOOT, spray, standOf, STEEL, track, YELLOW, type Ease } from '../props';
import { block, INK, lathe, loft, mul, onSide, paint, place, see, shadow, size, toWorld, tube, turn, type Eye, type Glow, type M, type Part, type V } from '../solid';

/** The press is built in its own units and then made as large as the table can carry. */
const Q = 0.84;
/** BED is the top of the lower die, HEAD the lower side of the beam. Every part has its zero where it is bolted to the next one. */
const [BED, HEAD, POST] = [-34, -124, { x: 75, z: 31 }] as const;
const FOOT = block(188, 8, 106, 1.6);
const BLOCK = block(172, 22, 92, 1.8);
const DIE = block(110, 5, 86, 1);
const RAM_DIE = block(110, 6, 84, 1);
const FLANGE = block(172, 13, 84, 1.6);
const BACK = loft([[50, 0, 1], [48, -3, 0], [40, -12, 0], [38, -14, 0]].map(([w, y]): V[] => [[-w!, y!, -w! * 0.56], [w!, y!, -w! * 0.56], [w!, y!, w! * 0.56], [-w!, y!, w! * 0.56]]));
const BEAM = block(176, 14, 86, 1.8);
const POLE = lathe([[6.4, 0], [6.4, -1]], 8);
const BUSH = lathe([[10.5, 0], [10.5, -4], [9, -5.5]], 7);
const NUT = lathe([[10, 0], [10, -4.5], [8.4, -6]], 6);
const ROD = lathe([[12.5, 0], [12.5, -1]], 10);
const BARREL = lathe([[27, 0], [27, -3], [23, -3.4], [23, -14], [20.5, -16.5]], 12);
const CAP = lathe([[8, 0], [8, -3], [6, -4.4]], 6);
const GAUGE = mul(turn('x', Math.PI / 2 + 0.24));
const CASE = lathe([[14, 5], [15.5, 4], [15.5, -3], [14, -4.5]], 14);
const DIAL = lathe([[12.2, 0], [12.2, -0.8]], 14);
const STUB = lathe([[3, 0], [3, -8]], 8);
/** From the valve up to the cylinder. It is as high as the press and folds with it. */
const HOSE = tube([[-68, -119, 4], [-54, -123, 6], [-34, -126, 9], [-12, -123, 13], [3, -110, 16], [8, -88, 18], [8, -50, 18], [4, -20, 17], [0, 0, 16]], 2.9, 6);
const VALVE = block(13, 19, 18, 1.4);
const LEVER = tube([[0, 0, 0], [4, -9, 5], [5, -21, 13]], (k) => (k > 0.9 ? 1.6 : 1.4), 6);
const KNOB = lathe([[0, -4], [3.6, -1.6], [3.6, 1.6], [0, 4]], 7);
const BAND = block(162, 9.4, 1);
const CHROME = matter([64, 48, 62], [116, 100, 112], [176, 160, 164], [226, 214, 208], [255, 250, 240]);
/** The upper side of the bed. */
const SILL: readonly V[] = [[-85, -30, -45], [85, -30, -45], [85, -30, 45], [-85, -30, 45]];
const hold: Ease = (k) => 1 - (1 - k) ** 4;

const on = (e: Eye, v: V): [number, number] => {
  const [x, y] = see(e, v);
  return [x, y];
};
/** Everything `draw` paints stays on this flat piece of something. */
const within = (g: Pen, e: Eye, m: M, at: readonly V[], draw: () => void): void => {
  g.save();
  g.beginPath();
  for (const v of at) g.lineTo(...on(e, toWorld(m, v)));
  g.clip();
  draw();
  g.restore();
};

/** So far it goes down until nothing of it is left to see. */
const DEEP = 132;
const RIM: readonly V[] = ([[-95, -54], [95, -54], [95, 54], [-95, 54]] as const).map(([x, z]) => [x * Q, 0, z * Q]);

export const press: Forge = {
  ms: 4400,
  still: 0.755,
  cues: [
    [0.09, 'motor'],
    [0.3, 'motor'],
    [0.53, 'press'],
    [0.56, 'hiss'],
    [0.94, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 108, up: 154, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 100 / W, 80 / H);
    // It gives way quickly at first, and the thinner it is the harder it gets.
    const squeeze = hold(span(p, 0.53, 0.63));
    const thick = mix(20, 4.4, squeeze) - 2 * span(p, 0.7, 0.9);
    // Under the die it is pushed out at the edges a little, and draws back when it is let go.
    const swell = 1 + 0.09 * squeeze * (1 - glide(span(p, 0.64, 0.73)));
    const [wide, deep] = [mix(0.56, 1, squeeze) * swell, mix(0.6, 1, squeeze) * swell];
    const hot = track(p, [0, 0.86], [0.53, 0.8], [0.6, 0.9], [0.82, 0.62]);
    const cold = glide(span(p, 0.78, 0.965));
    const go = glide(span(p, 0.75, 0.925));
    if (go === 1) return finish(s, hot * 0.86, cold);

    // It grows out of the table on its columns, and folds up again when the sheet has left.
    const sink = 1 - easeOut(span(p, 0.012, 0.12)) + drop(span(p, 0.775, 0.888));
    const door = Math.min(span(p, 0, 0.02), 1) * (1 - span(p, 0.12, 0.15)) + glide(span(p, 0.765, 0.79)) * (1 - glide(span(p, 0.884, 0.92)));
    const fold = mix(33, 0, glide(span(p, 0.05, 0.16))) + 56 * glide(span(p, 0.762, 0.845));
    const kick = calm ? 0 : ringing(span(p, 0.53, 0.63), 3) * 2.2;
    const down = mul(place(0, sink * DEEP + kick, 0), size(Q));
    const at = (x: number, y: number, z = 0): M => mul(down, place(x, y, z));
    // Down in two breaths of the pump, a little back, and then with everything it has.
    const open = track(p, [0.14, 34], [0.27, 23], [0.31, 22.5], [0.45, 10], [0.495, 15, rise], [0.53, 0, (q) => q ** 2.2], [0.64, 0], [0.77, 51]);
    const gap = Math.min(BED - HEAD - 33 - fold, thick + Math.min(open, 34 - fold + (p > 0.6 ? 40 : 0)));
    const low = BED - gap;
    const force = track(p, [0.09, 0.05], [0.27, 0.3], [0.31, 0.24], [0.45, 0.5], [0.495, 0.36], [0.6, 1, hold], [0.64, 0.96], [0.73, 0.04]);
    const glow: Glow = { at: [0, (BED - thick - 8) * Q + sink * DEEP, 6], reach: 110, k: hot * 1.05 * (1 - go) };
    const top = HEAD + fold;

    const posts = [-1, 1].flatMap((z) => [-1, 1].map((x) => [x * POST.x, z * POST.z] as const));
    /** The columns between two heights. */
    const poles = (from: number, to: number): Part[] => posts.map(([x, z]) => ({ body: POLE, m: mul(at(x, from, z), size(1, from - to, 1)), of: STEEL }));
    const bed: Part[] = [
      { body: FOOT, m: at(0, -4), of: IRON },
      { body: BLOCK, m: at(0, -19), of: IRON },
      { body: DIE, m: at(0, BED + 2.5), of: STEEL },
    ];
    const beam: Part = { body: BEAM, m: at(0, top - 7), of: IRON };

    // The metal. Light comes out at its sides while it is squeezed.
    const sheet = mul(place(0, 0, Math.sin(go * Math.PI) * 46), homeward(st, { at: [0, (BED - thick) * Q + kick + sink * DEEP * (1 - go), 0], lean: 1, k: k * Q }, go, 6));
    const metal = (): void => {
      if (p < 0.62) paint(g, e, [{ body: lump(thick, 1 - squeeze), m: mul(down, pose({ at: [0, BED - thick, 0], lean: 1 }), size(W * k * wide, H * k * deep, 1)), of: [hotMatter(hot), hotMatter(hot - 0.16)] }]);
      else slab(s, e, sheet, W * swell, H * swell, { thick, hot: hot * 0.86, cold });
    };

    if (sink < 1) shadow(g, e, [bed[0]!, { body: FLANGE, m: at(0, low - 12.5), of: IRON }], { alpha: 0.42 });
    halo(g, e, [0, BED * Q, 0], 120, 84, 0.34 * hot * (1 - go) * (1 - Math.min(1, sink)));
    const machine = (): void => {
      paint(g, e, bed, { glow });
      // The die above darkens the one below, more and more.
      within(g, e, down, SILL, () => shadow(g, e, [{ body: RAM_DIE, m: at(0, low - 3), of: IRON }], { level: BED + 1, alpha: 0.42 * (1 - span(gap, 0, 80)) }));
      paint(g, e, [...posts.map(([x, z]): Part => ({ body: BUSH, m: at(x, -30, z), of: IRON })), ...poles(-34, low - 6)], { glow });

      const spill = Math.sin(Math.PI * span(p, 0.525, 0.74) ** 0.6);
      within(g, e, down, SILL, () => halo(g, e, [0, BED * Q, 14], 82, 34, 0.7 * spill, [255, 140, 40]));
      if (go < 0.06) metal();

      const cross: Part[] = [
        { body: RAM_DIE, m: at(0, low - 3), of: STEEL },
        { body: FLANGE, m: at(0, low - 12.5), of: IRON },
        { body: BAND, m: at(0, low - 12.5, 42.2), of: YELLOW },
      ];
      paint(g, e, cross, { glow });
      onSide(g, e, at(0, low - 12.5, 42.8), [-81, -4.7, 0], [1, 0, 0], [0, 1, 0], () => {
        g.fillStyle = INK;
        g.beginPath();
        for (let x = 2; x < 150; x += 16) (g.moveTo(x + 7, 0), g.lineTo(x + 15, 0), g.lineTo(x + 8, 9.4), g.lineTo(x, 9.4), g.closePath());
        g.fill();
      });
      const rod = low - 33;
      paint(g, e, [
        ...posts.slice(0, 2).map(([x, z]): Part => ({ body: BUSH, m: at(x, low - 19, z), of: BRASS })),
        ...poles(low - 24, top).slice(0, 2),
        { body: BACK, m: at(0, low - 19), of: IRON },
        { body: ROD, m: mul(at(0, rod), size(1, rod - top, 1)), of: CHROME },
        ...posts.slice(2).map(([x, z]): Part => ({ body: BUSH, m: at(x, low - 19, z), of: BRASS })),
        ...poles(low - 24, top).slice(2),
      ], { glow });
      // The light of the metal does not reach up here.
      paint(g, e, [
        beam,
        ...posts.map(([x, z]): Part => ({ body: NUT, m: at(x, top - 14, z), of: STEEL })),
        { body: BARREL, m: at(0, top - 14), of: RED },
        { body: CAP, m: at(0, top - 30.5), of: BRASS },
      ]);
      // The pump line: from the cylinder down to the valve on the bed.
      paint(g, e, [
        { body: VALVE, m: at(92, -17.5, 16), of: RED },
        { body: LEVER, m: mul(at(96, -27, 20), turn('x', mix(-0.5, 0.5, force))), of: STEEL },
        { body: KNOB, m: mul(at(96, -27, 20), turn('x', mix(-0.5, 0.5, force)), place(5, -23, 14)), of: YELLOW },
        { body: HOSE, m: mul(at(92, -27, 0), size(1, (27 + top - 22) / -119, 1)), of: SOOT },
      ]);
      // The gauge on the beam shows how hard it presses.
      const face = mul(at(-46, top - 32, 34), GAUGE);
      paint(g, e, [{ body: STUB, m: at(-46, top - 14, 34), of: BRASS }, { body: CASE, m: face, of: BRASS }, { body: DIAL, m: mul(face, place(0, -4.4, 0)), of: PAPER }], { ink: 0.9 });
      onSide(g, e, face, [0, -5.3, 0], [1, 0, 0], [0, 0, 1], () => {
        g.beginPath();
        g.arc(0, 0, 8.6, -0.6, 0.7);
        g.strokeStyle = '#cf1f2e';
        g.lineWidth = 3.2;
        g.stroke();
        g.rotate(mix(-3.9, 0.35, force) + (calm ? 0 : kick * 0.1));
        g.beginPath();
        for (const [x, y] of [[-3.4, -1.7], [9.6, -0.4], [9.6, 0.4], [-3.4, 1.7]] as const) g.lineTo(x, y);
        g.fillStyle = INK;
        g.fill();
        g.beginPath();
        g.arc(0, 0, 2.3, 0, Math.PI * 2);
        g.fill();
      });
      // The last light comes out of the gap in front.
      halo(g, e, [0, (low + 2) * Q, 38 * Q], 74, 15, 0.6 * spill, [255, 130, 40]);
    };
    pit(g, e, RIM, door, sink, machine);
    // What escapes: sparks from the edge of the metal, then steam at both sides. It rolls towards us as well.
    for (const side of [-1, 1]) {
      spray(s, e, [side * W * k * Q * 0.5, (BED - 2) * Q, H * k * Q * 0.42], span(p, 0.53, 0.72), { n: 22, reach: 52, seed: 5 + side, up: 0.4 });
      if (p > 0.54 && p < 0.86)
        cloud(g, e, Array.from({ length: 5 }, (_, i) => {
          const q = span(p, 0.54 + i * 0.012, 0.76 + i * 0.022);
          const far = easeOut(q) * (10 + chance(i, 8 + side) * 26);
          return puff([side * (62 + far), BED * Q - 4 - q ** 1.6 * (24 + chance(i, 5) * 26), 26 - i * 13 + far * 0.7], Math.sin(Math.PI * q ** 0.6) * (6 + chance(i, 4 + side) * 5), i + side);
        }).flat(), { warm: 0.3 * (1 - span(p, 0.54, 0.68)) });
    }
    if (go >= 0.06) metal();
  },
};
