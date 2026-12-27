import type { Pen } from '../../letters';
import { chance, clamp01, easeIn, easeOut, heat, mix, span, type Forge } from '../kit';
import { cloud, drop, finish, glide, halo, homeward, IRON, matter, PALEWOOD, pit, puff, rgb, ringing, slab, spray, standOf, STEEL, track, WOOD, type Puff } from '../props';
import { block, INK, lathe, loft, mul, onSide, paint, place, see, shadow, size, toWorld, tube, turn, type Eye, type Glow, type M, type Part, type Solid, type V } from '../solid';

const WATER = matter([12, 40, 62], [22, 78, 104], [44, 130, 152], [98, 190, 200], [226, 252, 246]);
const DARKWOOD = matter([34, 14, 14], [64, 30, 19], [102, 54, 27], [142, 84, 42], [206, 148, 86]);
/** The tub: how high its rim is, how high the water stands, and of how many staves it is made. */
const [RIM, LEVEL, STAVES] = [-42, -35.5, 16] as const;
/** A tub one unit wide. Its hoops belong to its outline, and what closes it at the end is the water. */
const TUB = ((): Solid => {
  const outline = [[0.89, 0], [0.91, -7], [0.945, -7], [0.96, -13.5], [0.925, -13.5], [0.955, -26], [0.99, -26], [1, -32.5], [0.97, -32.5], [1, RIM], [0.89, RIM], [0.87, LEVEL]] as const;
  const raw = lathe(outline, STAVES, { mats: [0, 0, 3, 3, 3, 0, 3, 3, 3, 0, 4, 5, 6] });
  // No two staves next to each other are cut from the same plank.
  return { ...raw, faces: raw.faces.map((f, i) => (f.mat ? f : { ...f, mat: [0, 1, 0, 2, 1][(i - 1) % STAVES % 5]! })) };
})();
/** Two staves are longer than the others, to carry it. */
const EAR = block(7.4, 17, 15, 1.8);
const PLATE = block(1, 1, 1);
/** One link of the chain. */
const LINK = loft(
  Array.from({ length: 8 }, (_, i): V[] => {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const [x, y] = [Math.cos(a), Math.sin(a)];
    return [[x * 5.2, y * 8.4, 0], [x * 3.7, y * 6.6, 1.5], [x * 2.4, y * 5, 0], [x * 3.7, y * 6.6, -1.5]];
  }),
  { closed: true },
);
const PITCH = 11.4;
const BOSS = lathe([[4.6, 3.2], [4.6, -3.2], [3.4, -4.4]], 8);

/** One arm of the tongs. Zero is the bolt they turn on, `half` is where it bites. */
const arm = (side: number, half: number): Solid => tube([[-side * 9, -15, 0], [-side * 6, -8, 0], [0, 0, 0], [side * half * 0.55, 7, 0], [side * (half + 5.5), 11, 0], [side * (half + 6.5), 19, 0], [side * (half - 1), 23, 0]], (k) => (k > 0.95 ? 1.7 : 2.6), 6);

/** Whatever `draw` paints ends at the line in which the plate stands in the water. */
function dipped(g: Pen, e: Eye, m: M, half: number, water: number, draw: () => void): void {
  const at = (side: number): ReturnType<typeof see> => {
    const [x, , z] = toWorld(m, [side * half, 0, 0]);
    return see(e, [x, water, z]);
  };
  const [a, b] = [at(-1), at(1)];
  const slope = (b[1] - a[1]) / (b[0] - a[0] || 1);
  g.save();
  g.beginPath();
  g.moveTo(a[0] - 999, a[1] - 999 * slope);
  g.lineTo(b[0] + 999, b[1] + 999 * slope);
  g.lineTo(b[0] + 999, -9999);
  g.lineTo(a[0] - 999, -9999);
  g.clip();
  draw();
  g.restore();
}

/** What happens on the water: the plate is mirrored in it and lights it up from inside, and rings run to the rim. */
function surface(g: Pen, e: Eye, m: M, [rx, y, rz]: V, { plate, hot, under, p, wide }: { plate: readonly V[]; hot: number; under: number; p: number; wide: number }): void {
  const ring = (a: number, b: number): void => {
    g.beginPath();
    for (let i = 0; i < STAVES * 2; i++) {
      const t = ((i + 1) / (STAVES * 2)) * Math.PI * 2;
      const [px, py] = see(e, [Math.cos(t) * a, y, Math.sin(t) * b]);
      g.lineTo(px, py);
    }
    g.closePath();
  };
  g.save();
  // Only what is seen of it through the opening of the tub.
  for (const [r, at] of [[0.87, LEVEL], [0.89, RIM]] as const) {
    g.beginPath();
    for (let i = 0; i < STAVES; i++) {
      const t = ((i + 0.5) / STAVES) * Math.PI * 2;
      const [px, py] = see(e, toWorld(m, [Math.cos(t) * r, at, Math.sin(t) * r]));
      g.lineTo(px, py);
    }
    g.closePath();
    g.clip();
  }
  if (plate.length) {
    g.beginPath();
    for (const v of plate) {
      const [px, py] = see(e, [v[0], Math.max(y, 2 * y - v[1]), v[2]]);
      g.lineTo(px, py);
    }
    g.closePath();
    g.globalAlpha *= 0.42;
    g.fillStyle = hot > 0.2 ? heat(hot * 0.95) : '#d9ddc4';
    g.fill();
    g.globalAlpha /= 0.42;
  }
  halo(g, e, [0, y, 6], rx * 1.05, rz * 0.8, 0.95 * under * clamp01(hot * 1.4), [255, 128, 44]);
  // Stirred up by the plate as it goes in and as it comes out.
  const stir = Math.max(1 - span(p, 0.3, 0.56), Math.sin(Math.PI * span(p, 0.56, 0.84))) * span(p, 0.27, 0.285);
  if (stir > 0.02)
    for (let i = 0; i < 3; i++) {
      const q = (p * 7 + i / 3) % 1;
      ring(mix(wide * 0.98, rx * 1.02, q), mix(5, rz * 1.02, q));
      g.strokeStyle = rgb([222, 248, 242], 0.75 * stir * Math.sin(Math.PI * q ** 0.7));
      g.lineWidth = (1.9 - q * 0.9) * e.u;
      g.stroke();
    }
  g.restore();
}
/** Water runs down the front of the plate. */
function streaks(g: Pen, e: Eye, m: M, w: number, h: number, k: number): void {
  if (k <= 0 || k >= 1) return;
  onSide(g, e, m, [-w / 2, -h / 2, 0.2], [1, 0, 0], [0, 1, 0], () => {
    g.fillStyle = 'rgb(226 248 248 / .62)';
    for (let i = 0; i < 6; i++) {
      const q = clamp01((k - i * 0.09) / 0.5);
      if (q <= 0 || q >= 1) continue;
      const x = w * (0.1 + ((i * 0.37) % 0.8));
      const y = glide(q) * h;
      const long = Math.min(y, 15 * Math.sin(Math.PI * q));
      g.beginPath();
      g.moveTo(x, y - long);
      g.lineTo(x + 1.1, y - 1.4);
      g.lineTo(x, y);
      g.lineTo(x - 1.1, y - 1.4);
      g.closePath();
      g.fill();
    }
  });
}

export const quench: Forge = {
  ms: 4600,
  still: 0.66,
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
    const { g, p, calm } = s;
    const st = standOf(s, { side: 100, up: 152, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 92 / W, 65 / H);
    const [w, h] = [W * k, H * k];
    const hot = track(p, [0, 0.82], [0.276, 0.76], [0.36, 0.48], [0.54, 0]);
    const go = glide(span(p, 0.81, 0.94));
    if (go === 1) return finish(s, 0, 1);

    const sink = 1 - easeOut(span(p, 0.012, 0.12)) + drop(span(p, 0.8, 0.885));
    const door = span(p, 0, 0.02) * (1 - span(p, 0.12, 0.15)) + glide(span(p, 0.78, 0.8)) * (1 - glide(span(p, 0.882, 0.92)));
    const DEEP = 106;
    const [rx, rz] = [Math.max(46, w / 2 + 17), 41];
    const down = mul(place(0, sink * DEEP, 0), size(rx, 1, rz));
    // The water makes room for what is let into it.
    const under = clamp01(track(p, [0.262, 0], [0.31, 1], [0.58, 1], [0.7, 0]));
    const water = LEVEL - under * 2.4 + sink * DEEP;

    // The plate waits, draws back a little, goes in at once, stays, and comes up slowly because water is heavy.
    const above = LEVEL - 11 - h / 2;
    const deep = LEVEL + h * 0.27;
    const y = track(p, [0, above - 175], [0.15, above], [0.2, above], [0.235, above - 5], [0.3, deep, (q) => q ** 1.9 * (1 + 0.12 * (1 - q))], [0.56, deep - 2], [0.72, above - 1]) + (calm ? 0 : ringing(span(p, 0.3, 0.44), 2) * 5);
    const swing = calm ? 0 : ringing(span(p, 0.1, 0.27), 1.5) * 0.075 + ringing(span(p, 0.66, 0.84), 1.5) * 0.03;
    const spin = mix(-0.55, 0, glide(span(p, 0.02, 0.2))) + 0.78 * Math.sin(Math.PI * 2 * span(p, 0.63, 0.81)) * (1 - span(p, 0.63, 0.81)) ** 0.5;
    const rope = mul(place(0, -260, 0), turn('z', swing), turn('x', swing * 0.5), place(0, 260, 0));
    const hang = mul(rope, place(0, y, 0), turn('y', spin));
    const thick = mix(5, 2, go);
    const glow: Glow = { at: [0, y - 6, 8], reach: 95, k: hot * 1.1 };

    if (sink < 1) shadow(g, e, [{ body: TUB, m: down, of: WOOD }], { alpha: 0.42 });
    if (go === 0) shadow(g, e, [{ body: PLATE, m: mul(hang, size(w, h, thick)), of: IRON }], { alpha: 0.2 * span(p, 0.08, 0.16) });
    halo(g, e, [0, y, 0], 105, 80, 0.36 * hot);

    const rim = Array.from({ length: 24 }, (_, i): V => [Math.cos((i / 24) * Math.PI * 2) * (rx * 0.93 + 3), 0, Math.sin((i / 24) * Math.PI * 2) * (rz * 0.93 + 3)]);
    pit(g, e, rim, door, sink, () => {
      for (const side of [-1, 1]) paint(g, e, [{ body: EAR, m: place(side * rx * 0.95, RIM - 4 + sink * DEEP, 0), of: WOOD }], { glow });
      paint(g, e, [{ body: TUB, m: down, of: [WOOD, DARKWOOD, WOOD, IRON, PALEWOOD, DARKWOOD, WATER] }], { glow });
      // The joints between the staves.
      g.beginPath();
      for (let i = 0; i < STAVES / 2; i++) {
        const a = ((i + 0.5) / STAVES) * Math.PI * 2;
        for (const [r0, y0, r1, y1] of [[0.89, 0, 0.91, -7], [0.925, -13.5, 0.955, -26], [0.97, -32.5, 1, RIM]] as const) {
          const [ax, ay] = see(e, toWorld(down, [Math.cos(a) * r0, y0, Math.sin(a) * r0]));
          const [bx, by] = see(e, toWorld(down, [Math.cos(a) * r1, y1, Math.sin(a) * r1]));
          g.moveTo(ax, ay);
          g.lineTo(bx, by);
        }
      }
      g.strokeStyle = INK;
      g.lineWidth = 0.9 * e.u;
      g.stroke();
      surface(g, e, down, [rx * 0.87, water, rz * 0.87], { plate: go === 0 ? [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]].map((v) => toWorld(hang, v as unknown as V)) : [], hot, under, p, wide: w / 2 });
    });

    /** Steam all around the plate: behind it, or in front of it. */
    const steam = (front: number): void => {
      if (p < 0.27 || p > 0.68) return;
      const puffs: Puff[] = [];
      for (let i = 0; i < 18; i++) {
        const born = 0.27 + (i / 16) ** 1.4 * 0.25;
        const q = span(p, born, born + 0.13 + chance(i, 2) * 0.05);
        const a = i * 2.4 + 0.5;
        if (q <= 0 || q >= 1 || Math.sign(Math.sin(a)) !== front) continue;
        const far = 0.5 + 0.55 * easeOut(q);
        puffs.push(...puff([Math.cos(a) * rx * far, water - 4 - (18 + chance(i, 5) * 40) * q ** 1.3, Math.sin(a) * rz * far + 5], Math.sin(Math.PI * q ** 0.55) * (10 + chance(i, 4) * 6.5), i));
      }
      cloud(g, e, puffs, { warm: 0.4 * clamp01(hot * 1.3) });
    };

    // The chain, from the tongs to beyond the edge of the picture.
    const open = glide(span(p, 0.775, 0.82));
    const pull = easeIn(span(p, 0.81, 0.93)) * 190;
    const bolt: V = [0, y - h / 2 - 13 - pull, 0];
    const tongs = mul(rope, place(...bolt), turn('y', spin * (1 - go)));
    const metal = (): void => {
      const chain: Part[] = [];
      for (let i = 0; i < 16; i++) {
        const at: V = [0, bolt[1] - 33 - i * PITCH, 0];
        if (see(e, [0, at[1] + PITCH, 0])[1] < 0) break;
        chain.unshift({ body: LINK, m: mul(rope, place(...at), turn('y', spin * (1 - i / 12) + (i % 2 ? 0.25 : Math.PI / 2 + 0.25))), of: STEEL });
      }
      // Two short legs lead from the chain to the arms and pull them together.
      const legs = [1, -1].map((side): Part => {
        const [x, up] = toWorld(turn('z', -side * open * 0.36), [-side * 8.6, -14, 0]);
        return { body: tube([[x, up, side * 2.4], [0, -27, 0]], 1.7, 6), m: tongs, of: STEEL };
      });
      paint(g, e, [...chain, ...legs, ...[1, -1].map((side): Part => ({ body: arm(side, w / 2), m: mul(tongs, place(0, 0, side * 2.4), turn('z', -side * open * 0.36)), of: IRON })), { body: BOSS, m: mul(tongs, turn('x', Math.PI / 2)), of: STEEL }], { glow });
    };
    if (go > 0) {
      metal();
      // It swings out in front of the tub on its way.
      slab(s, e, mul(place(0, 0, Math.sin(go * Math.PI) * 48), homeward(st, { at: [0, y, 0], lean: 0, k }, go, 4)), W, H, { thick, hot, cold: 0 });
      return;
    }
    steam(-1);
    dipped(g, e, hang, w / 2, water, () => {
      slab(s, e, mul(hang, size(k)), W, H, { thick: thick / k, hot, glow });
      if (p > 0.56) streaks(g, e, hang, w, h, span(p, 0.56, 0.84));
      metal();
    });
    steam(1);
    for (const x of [-0.36, 0.02, 0.34]) spray(s, e, [x * w, water, 4], span(p, 0.27, 0.46), { n: 13, reach: 44, seed: 7 + x * 20, up: 0.85, colors: ['#dff6ef', '#7cc9d2', '#4aa4b6'], size: 1 });
    // Drops from its lower edge, fewer and fewer.
    for (let i = 0; i < 9; i++) {
      const beat = p * 12 + chance(i, 3);
      const from = toWorld(hang, [(chance(i, Math.floor(beat)) - 0.5) * w * 0.94, h / 2, 0]);
      if (p < 0.6 || p > 0.62 + (i / 9) * 0.18 || from[1] > water - 2) continue;
      const q = drop(beat % 1);
      const [ax, ay, , f] = see(e, [from[0], mix(from[1], water, q), from[2]]);
      g.beginPath();
      g.moveTo(ax, ay - (2.4 + 5 * q) * f);
      g.lineTo(ax + 1.15 * f, ay - 0.6 * f);
      g.lineTo(ax, ay + 0.7 * f);
      g.lineTo(ax - 1.15 * f, ay - 0.6 * f);
      g.closePath();
      g.fillStyle = '#c9eeec';
      g.fill();
    }
  },
};
