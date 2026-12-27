import type { Pen } from '../../letters';
import { chance, clamp01, easeIn, easeOut, heat, mix, span, type Forge } from '../kit';
import { BRASS, cloud, drop, finish, glide, halo, homeward, hotMatter, IRON, matter, pit, pose, puff, RED, rise, ringing, slab, spray, standOf, SOOT, STEEL, track, type Puff } from '../props';
import { block, lathe, loft, mul, paint, picture, place, see, shadow, size, toWorld, tube, turn, type Eye, type Glow, type M, type Part, type Solid, type V } from '../solid';

/** Burnt clay, for the pot. */
const CLAY = matter([64, 32, 36], [108, 62, 54], [156, 98, 76], [200, 142, 106], [246, 204, 158]);
/** How thick the walls of the mould are, how high, how high its floor lies and how deep the metal gets. */
const [WALL, HIGH, FLOOR, FULL] = [10, 17, 7, 12] as const;
/** The middle of the mould lies a little behind the stand, so that its front stays on the table. */
const BACK = -6;

/* The pot. Zero is between its two pins, its mouth looks up. */
const [MOUTH, SIDES] = [-17, 12] as const;
/** From its foot to its mouth: [radius, height, how far the beak sticks out]. An iron hoop goes around the middle, it carries the pins. */
const OUTER = [[17, 23, 0], [22, 19, 0], [25.4, 5, 0], [28.6, 5, 0], [28.6, -5, 0], [26.6, -5, 0], [28.5, -11, 2], [29.6, -12, 4], [29.6, MOUTH, 6]] as const;
/** A pot with metal in it, leaning over by `a`: the metal stays level, however the pot stands. */
function pot(a: number, full: number): Solid {
  const ring = (r: number, y: number, beak = 0): V[] =>
    Array.from({ length: SIDES }, (_, i) => {
      const t = (i / SIDES) * Math.PI * 2;
      const q = r + beak * Math.max(0, Math.cos(t)) ** 14;
      return [Math.cos(t) * q, y - (beak > 0 ? 0.2 * beak * Math.max(0, Math.cos(t)) ** 14 : 0), Math.sin(t) * r];
    });
  const [c, s] = [Math.cos(a), Math.sin(a)];
  // As high as the lip, or as much as there is left in it.
  const level = Math.min(-MOUTH * c - 24 * s, mix(-14, 12, full) * c);
  const inner = Array.from({ length: SIDES }, (_, i): V => {
    const t = (i / SIDES) * Math.PI * 2;
    const [x, z] = [Math.cos(t) * 23, Math.sin(t) * 23];
    return [x, Math.max(MOUTH + 1, Math.min(18, -(level + x * s) / c)), z];
  });
  return loft([...OUTER.map(([r, y, beak]) => ring(r, y, beak)), ring(24, MOUTH, 5), inner, inner.map((v): V => [v[0] * 0.55, v[1], v[2] * 0.55]).map((v): V => [v[0], (inner.reduce((q, w) => q + w[1], 0) / SIDES + v[1]) / 2, v[2]])], { mats: [0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 2, 3, 3] });
}
const LIP: V = [35.5, MOUTH - 1, 0];
const ARM = loft([[[-47, 4.5, -4], [-47, 4.5, 4], [-47, -4.5, 4], [-47, -4.5, -4]], [[5, 6, -4], [5, 6, 4], [5, -6, 4], [5, -6, -4]]]);
const PIN = loft([lathe([[4.4, 0], [4.4, -4]], 8), lathe([[3.4, -4], [3.4, -5]], 8)].map((b) => b.points.slice(0, 8)));
const CROSS = block(11, 13, 84, 1.6);
const SHAFT = tube([[-46, 0, 0], [-62, -6, -2], [-300, -96, -24]], 5.6, 8);
const SLEEVE = tube([[-58, -4.6, -1.4], [-74, -10.4, -3]], 7.4, 8);

/* The mould. */
const BED = block(1, 1, 1);
const STUD = lathe([[2.8, 0], [2.8, -1.6], [2, -2.4]], 6);
const CATCH = block(6, 10, 4, 0.8);
const LATCH = loft([[[-4, -3.4, 0], [-4, 3.4, 0], [-4, 3.4, 3], [-4, -3.4, 3]], [[24, -2.6, 0], [24, 2.6, 0], [24, 2.6, 3], [24, -2.6, 3]]]);
/** Dark stone that has seen a lot of fire. */
const SLAB = matter([26, 20, 32], [44, 37, 52], [66, 57, 72], [98, 87, 102], [176, 164, 170]);

/** A shape that spreads from `land` until it fills the hollow of the mould, `level` high. */
function pool(w: number, d: number, land: V, r: number, level: number): Solid {
  const rim: V[] = [];
  for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) for (let i = 0; i < 5; i++) rim.push([(mix(ax, bx, i / 5) * w) / 2, 0, (mix(az, bz, i / 5) * d) / 2]);
  const ring = (y: number, wide: number): V[] =>
    rim.map((v, i) => {
      const [x, z] = [v[0] - land[0], v[2] - land[2]];
      const far = Math.hypot(x, z);
      const q = Math.min(1, (r * wide * (0.84 + chance(i, 4) * 0.32)) / far);
      return [land[0] + x * q, y, land[2] + z * q];
    });
  return loft([ring(0, 1), ring(-level * 0.7, 1), ring(-level, r > 90 ? 1 : 0.9)], { mats: [1, 1, 1, 0] });
}
/** Rings on the metal around the place where it falls in. */
function ripples(g: Pen, e: Eye, m: M, at: V, k: number, wide: number, wild: number): void {
  for (const [r, tint] of [[17, 0.86], [10, 1], [5, 0.9]] as const) {
    g.beginPath();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const q = r * wide * (1 + 0.09 * wild * Math.sin(a * 3 + k * 210 + r) + 0.05 * Math.sin(a * 5 - k * 130));
      const [x, y] = see(e, toWorld(m, [at[0] + Math.cos(a) * q, at[1], at[2] + Math.sin(a) * q]));
      g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = heat(tint);
    g.fill();
  }
}

export const pour: Forge = {
  ms: 4600,
  still: 0.43,
  cues: [
    [0.21, 'pour'],
    [0.42, 'pour'],
    [0.62, 'hiss'],
    [0.79, 'latch'],
    [0.95, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 104, up: 150, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 98 / W, 78 / H);
    const [w, d] = [W * k, H * k];
    const hot = track(p, [0.5, 1.02], [0.68, 0.74], [0.76, 0.62], [0.86, 0.56]);
    const cold = glide(span(p, 0.77, 0.965));
    const go = glide(span(p, 0.83, 0.94));
    if (go === 1) return finish(s, hot * 0.96, cold);

    // The mould comes out of the table with nothing in it, and goes back in two halves.
    const sink = 1 - easeOut(span(p, 0.012, 0.1)) + drop(span(p, 0.855, 0.915));
    const door = span(p, 0, 0.02) * (1 - span(p, 0.1, 0.13)) + glide(span(p, 0.835, 0.856)) * (1 - glide(span(p, 0.912, 0.938)));
    const DEEP = 84;
    const down = place(0, sink * DEEP, BACK);
    const at = (x: number, y: number, z = 0): M => mul(down, place(x, y, z));
    const wild = calm ? 0.35 : 1;

    // The metal first runs over the floor, then it rises.
    const land: V = [w * 0.02, -FLOOR, -d * 0.1];
    const spread = track(p, [0.232, 0], [0.4, 105, (q) => q ** 0.8]);
    const level = track(p, [0.232, 1.2], [0.33, 2.2], [0.6, FULL, (q) => q]);
    const top = -FLOOR - level;
    const glow: Glow = { at: [land[0], top - 12, BACK], reach: 105, k: 0.95 * clamp01(spread / 50) * Math.min(1, hot) * (1 - go) };

    const fall = span(p, 0.79, 0.865);
    const apart = 25 * rise(fall);
    const [arm, wall] = [block(w / 2 + WALL - 0.4, HIGH, WALL, 1.5), block(WALL, HIGH, d + 1, 1.5)];
    /** One half of the frame: a side wall with two arms, that tips over a little when the latch lets go. */
    const half = (side: number): { back: Part[]; front: Part[] } => {
      const lean = side * (0.3 * Math.sin(Math.PI * Math.min(1, fall * 1.25)) + 0.1 * ringing(fall, 2));
      const m = mul(at(side * (w / 2 + WALL + apart), -FLOOR + 2), turn('y', -side * 0.1 * rise(fall)), turn('z', lean), place(-side * (w / 2 + WALL), 0));
      const [ax, az, y] = [side * (w / 4 + WALL / 2 + 0.2), d / 2 + WALL / 2, -HIGH / 2];
      const bolt = (x: number): Part => ({ body: STUD, m: mul(m, place(x, y, az + WALL / 2), turn('x', Math.PI / 2)), of: STEEL });
      return {
        back: [{ body: arm, m: mul(m, place(ax, y, -az)), of: IRON }, { body: wall, m: mul(m, place(side * (w / 2 + WALL / 2), y)), of: IRON }],
        front: [{ body: arm, m: mul(m, place(ax, y, az)), of: IRON }, bolt(side * (w / 2 + 2)), ...(side < 0 ? [] : [{ body: CATCH, m: mul(m, place(8, y - 1, az + WALL / 2)), of: STEEL }]), ...(side > 0 ? [] : [{ body: LATCH, m: mul(m, place(-11, y - 1, az + WALL / 2 + 1.6), turn('z', -2 * easeOut(span(p, 0.775, 0.81)) - 0.12 * ringing(span(p, 0.81, 0.86), 2))), of: RED }, { body: STUD, m: mul(m, place(-11, y - 1, az + WALL / 2 + 3), turn('x', Math.PI / 2)), of: BRASS }])],
      };
    };
    const halves = [half(-1), half(1)] as const;
    const base: Part = { body: block(w + WALL * 2 + 48, FLOOR - 2, d + WALL * 2 + 8, 1.2), m: at(0, -(FLOOR - 2) / 2), of: SLAB };
    const plate = homeward(st, { at: [0, top + sink * DEEP, BACK], lean: 1, k }, go, 12);
    const thick = mix(level, 2, go);

    // The pot hangs in a fork that comes in from the left. It leans over its lip, and the lip stays where it is.
    const away = track(p, [0.02, 1], [0.17, 0], [0.63, 0], [0.8, 1, easeIn]);
    const sway = calm ? 0 : ringing(span(p, 0.13, 0.3), 1.5) * 0.16;
    const a = track(p, [0.1, 0], [0.19, 0.42], [0.21, 0.5], [0.52, 1.28, (q) => q], [0.56, 1.34], [0.65, 0]) + sway;
    const lip: V = [land[0] - 21, -86 + 2 * Math.sin(p * 20), BACK + land[2]];
    const l = toWorld(turn('z', a), LIP);
    const hang = mul(place(lip[0] - l[0] - away * 150, lip[1] - l[1] - away * 34, lip[2] + away * 30), turn('z', 0.05 * away));
    const vessel: Part = { body: pot(a, 1 - span(p, 0.2, 0.58)), m: mul(hang, turn('z', a)), of: [CLAY, IRON, hotMatter(0.6), hotMatter(0.9)] };

    if (away < 1) shadow(g, e, [vessel], { alpha: 0.3 * (1 - away) ** 4 });
    if (sink < 1) shadow(g, e, [base, ...halves[0].back, ...halves[1].back], { alpha: 0.42 });
    halo(g, e, [0, -FLOOR, BACK], 120, 84, 0.42 * glow.k);
    const rim: V[] = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, z]) => [x * (w / 2 + WALL + 32), 0, BACK + z * (d / 2 + WALL + 6)]);
    pit(g, e, rim, door, sink, () => {
      paint(g, e, [base, { body: BED, m: mul(at(0, -FLOOR + 1), size(w + 2, 2, d + 2)), of: SOOT }], { glow });
      // The picture is cut into the floor.
      if (spread < 105) {
        picture(g, e, mul(down, pose({ at: [0, -FLOOR, 0], lean: 1 })), s.meme, w, d, [0, 0, 0], { strips: 8 });
        g.fillStyle = 'rgb(28 15 22 / .8)';
        g.fill();
      }
      if (fall > 0) for (const h of halves) shadow(g, e, h.back, { level: -FLOOR + 2 + sink * DEEP, alpha: 0.3 });
      for (const h of halves) paint(g, e, h.back, { glow });
      if (go === 0) {
        // It sets, and the picture comes up in it.
        const liquid = 1 - span(p, 0.53, 0.61);
        if (liquid < 1) slab(s, e, plate, W, H, { thick: liquid > 0 ? 0 : thick, hot, cold, glow });
        if (spread > 0 && liquid > 0) {
          paint(g, e, [{ body: pool(w, d, land, spread, level), m: at(0, -FLOOR), of: [hotMatter(0.74), hotMatter(0.6)] }], { ink: 0.8, alpha: liquid });
          ripples(g, e, down, [land[0], top, land[2]], p, Math.min(1, spread / 34) * (1 - span(p, 0.57, 0.61)), wild);
        }
      }
      for (const h of halves) paint(g, e, h.front, { glow });
    });
    if (go > 0) slab(s, e, plate, W, H, { thick, hot: hot * 0.96, cold });

    if (away < 1 && p > 0.02) {
      // The stream: its head falls, it runs, its tail falls.
      const flight = 0.05;
      const [from, to] = [span(p, 0.575, 0.575 + flight), span(p, 0.19, 0.19 + flight)];
      const height = top - 1 - lip[1];
      if (to - from > 0.1) {
        const path = Array.from({ length: 9 }, (_, i): V => {
          const t = mix(from, to, i / 8);
          // It begins inside the beak.
          return [lip[0] - (t === 0 ? 5 : 0) + t * 21 + Math.sin(i * 1.3 - p * 160) * 0.3 * wild, lip[1] + height * (t * 0.22 + t * t * 0.78), lip[2]];
        });
        const thin = Math.min(1, (to - from) * 3) * (1 - 0.3 * from);
        const jet: Part = { body: tube(path, (q) => thin * mix(4.4, 2.7, q) * (q === 0 ? 0.7 : q === 1 && to < 1 ? 0.45 : 1), 7), of: hotMatter(0.96) };
        halo(g, e, [lip[0] + 12, lip[1] + height * 0.55, lip[2]], 26, height * 0.62, 0.42 * thin);
        paint(g, e, [jet], { ink: 0.8 });
        if (to === 1 && from === 0)
          for (let i = 0; i < (calm ? 1 : 3); i++) {
            const beat = p * 13 + i / 3;
            spray(s, e, [land[0], top, BACK + land[2]], beat % 1, { n: 7, reach: 24, seed: Math.floor(beat) * 3 + i, up: 0.9, floor: top });
          }
      }
      const lamp: Glow = { at: [lip[0] - away * 150, lip[1] - 4, lip[2]], reach: 60, k: 0.7 };
      paint(g, e, [
        { body: SHAFT, m: hang, of: STEEL },
        { body: ARM, m: mul(hang, place(0, 0, -37)), of: IRON },
        { body: CROSS, m: mul(hang, place(-47, 0, 0)), of: IRON },
        { body: SLEEVE, m: hang, of: BRASS },
        vessel,
        { body: ARM, m: mul(hang, place(0, 0, 37)), of: IRON },
        { body: PIN, m: mul(hang, place(0, 0, 41), turn('x', Math.PI / 2)), of: STEEL },
      ], { glow: lamp });
    }

    // Steam where the metal meets the cold iron.
    if (p > 0.61 && p < 0.84) {
      const puffs = Array.from({ length: 6 }, (_, i): Puff[] => {
        const q = span(p, 0.612 + (i % 3) * 0.018, 0.76 + chance(i, 2) * 0.08);
        const side = i % 2 ? 1 : -1;
        return puff([side * w * (0.2 + chance(i, 9) * 0.36), -FLOOR - HIGH - easeOut(q) * (20 + chance(i, 7) * 26), BACK + (i < 3 ? -d / 2 : d / 2) + q * 10], Math.sin(Math.PI * q ** 0.6) * (5 + chance(i, 1) * 4.5), i);
      });
      cloud(g, e, puffs.flat(), { warm: 0.3 * (1 - span(p, 0.62, 0.74)) });
    }
  },
};
