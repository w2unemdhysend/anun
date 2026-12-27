import type { Pen } from '../../letters';
import { chance, clamp01, easeIn, heat, mix, span, type Forge } from '../kit';
import { BRASS, BRICK, cloud, drop, finish, glide, halo, homeward, hotMatter, IRON, matter, PALEWOOD, pit, pose, puff, rectOn, RED, rgb, ringing, rise, slab, spray, standOf, STONE, swivel, track, trapdoor, WOOD, type Pose, type Puff } from '../props';
import { block, INK, lathe, loft, mul, onSide, paint, place, prism, shadow, size, spot, toWorld, turn, type Eye, type Glow, type M, type Part, type Solid, type V } from '../solid';

/** A vaulted brick kiln, turned a little so that one of its sides is seen. Zero is on the table under its middle, its mouth looks along z. */
type Flat = readonly [number, number];
/** An arch from its left foot over the top to its right one. */
const arch = (half: number, foot: number, spring: number, high: number, n: number): Flat[] => [[-half, foot], ...Array.from({ length: n + 1 }, (_, i): Flat => [-Math.cos((i / n) * Math.PI) * half, spring - Math.sin((i / n) * Math.PI) * high]), [half, foot]];

/** The front of the brick arch, the front of the wall behind it, and the ground on which everything inside lies. */
const [MOUTH, WALL, FLOOR] = [41, 32, -26];
const HOLE = arch(30, FLOOR, -46, 24, 7);
const FOOT = block(108, 13, 84, 2.5);
const STEP = block(98, 9, 75, 2);
const SILL = block(80, 7, 22, 1.6);
const VAULT = prism(arch(45, -19, -64, 41, 9), 68, 2.5);
/** Bricks on edge around the mouth, a gap of ink between them. */
const RING: readonly Solid[] = (() => {
  // Only their front edges are broken: nobody sees the others.
  const wedge = (at: readonly Flat[]): Solid => {
    const [mx, my] = [at.reduce((v, q) => v + q[0], 0) / 4, at.reduce((v, q) => v + q[1], 0) / 4];
    const ring = (z: number, q: number): V[] => at.map(([x, y]) => [mx + (x - mx) * q, my + (y - my) * q, z]);
    return loft([ring(-6.5, 1), ring(5.5, 1), ring(6.5, 0.84)]);
  };
  const legs = [0, 1].flatMap((i) => [-1, 1].map((side) => wedge([[side * 30, FLOOR - i * 10], [side * 41, FLOOR - i * 10], [side * 41, FLOOR - 10 - i * 10], [side * 30, FLOOR - 10 - i * 10]])));
  const at = (i: number, r: number): Flat => [-Math.cos((i / 9) * Math.PI) * (30 + r), -46 - Math.sin((i / 9) * Math.PI) * (24 + r)];
  const round = [0, 8, 1, 7, 2, 6, 3, 5, 4].map((i) => wedge([at(i, 0), at(i, 11), at(i + 1, 11), at(i + 1, 0)]));
  return [...legs, ...round];
})();
/** An iron belt over the vault: a flat bar that follows it from foot to foot. */
const BELT = loft(arch(45, -19, -64, 41, 9).map(([x, y], i, all): V[] => {
  const [a, b] = [all[Math.max(0, i - 1)]!, all[Math.min(all.length - 1, i + 1)]!];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  return ([[-1, -3], [1.8, -3], [1.8, 3], [-1, 3]] as const).map(([out, z]) => [x + nx * out, y + ny * out, z]);
}));
const FLUE = lathe([[8.4, -94], [8.4, -117]], 10);
const COLLAR = lathe([[13, -94], [13, -101], [10.5, -104], [9, -104]], 9);
const CAP = lathe([[8, -115], [11.4, -115], [11.4, -121], [8, -121]], 10);
const SOOTY = lathe([[7.6, -120], [7.6, -121.2]], 10);

/** The door is made for the arch and laps over its bricks a little. Zero is its hinge, at half its thickness. */
const HINGE = 35;
const LEAF = prism(arch(33.5, FLOOR - 1, -46, 27.5, 7).map(([x, y]): Flat => [x + HINGE, y]), 5, 1);
const LINING = prism(arch(27, FLOOR - 4, -46, 21, 7).map(([x, y]): Flat => [x + HINGE, y]), 3.4, 1);
const STRAP = block(50, 5, 2, 0.7);
const KNUCKLE = lathe([[2.7, -4.5], [2.7, 4.5]], 8);
const RIVET = lathe([[1.7, 0], [1.2, -1.1]], 6);
const LATCH = loft([[[-3, -2.6, -1.4], [-3, 2.6, -1.4], [-3, 2.6, 1.4], [-3, -2.6, 1.4]], [[15, -1.7, -1.2], [15, 1.7, -1.2], [15, 1.7, 1.2], [15, -1.7, 1.2]]]);

/** The peel lies like a sheet: x across, y towards whoever holds it, z up. Zero is the middle of its blade. */
const BLADE = prism([[-26, -32], [26, -32], [30, -28], [30, 24], [24, 31], [7, 37], [-7, 37], [-24, 31], [-30, 24], [-30, -28]], 3.4, 0.9);
const grip = (y: number, a: number, b: number): V[] => Array.from({ length: 8 }, (_, i) => [Math.cos(((i + 0.5) / 8) * Math.PI * 2) * a, y, Math.sin(((i + 0.5) / 8) * Math.PI * 2) * b + 0.6]);
const POLE = loft([grip(26, 3.6, 2.4), grip(40, 4, 3.4), grip(210, 4.6, 4.2)]);

const FIREBRICK = matter([112, 60, 44], [150, 88, 62], [192, 128, 92], [222, 164, 122], [250, 212, 172]);
/** Most of the wall is plain. Here and there a few bricks of it show: their row and their place in it, on the front and on the side. */
const FRONT = [[9, -3], [10, -3], [10, -2], [11, -2], [8, 2], [8, 3], [9, 2], [2, -4], [3, 3]] as const;
const SIDE = [[1, -2], [1, -1], [2, -2], [5, 0], [6, -1], [6, 0]] as const;
const bricks = (g: Pen, list: readonly Flat[], tones: readonly [string, string]): void => {
  g.strokeStyle = INK;
  g.lineWidth = 0.7;
  for (const [i, [row, col]] of list.entries()) {
    g.beginPath();
    g.rect((col + (row % 2) / 2) * 11.8, -26 - row * 6.6, 11, 5.8);
    g.fillStyle = tones[i % 2]!;
    g.fill();
    g.stroke();
  }
};
/** What the arch keeps the light from, on the wall behind it. */
const SHADE = [...arch(45, FLOOR, -44, 38, 9), [30, FLOOR], [-30, FLOOR]] as const;
const WALLFRONT = arch(42.5, -19, -64, 38.5, 9);

/** Everything behind the mouth, seen from inside: floor, walls and vault in three bands, each hotter than the one before. */
const cave = (g: Pen, e: Eye, m: M, k: number): void => {
  const rings = [[MOUTH, 1], [18, 0.98], [-2, 0.95], [-22, 0.9]].map(([z, q]) => HOLE.map(([x, y]) => spot(e, m, [x * q!, FLOOR + (y - FLOOR) * q!, z!])));
  const face = (at: readonly (readonly number[])[], tone: string): void => {
    g.beginPath();
    for (const p of at) g.lineTo(p[0]!, p[1]!);
    g.closePath();
    g.fillStyle = g.strokeStyle = tone;
    g.lineWidth = 0.8;
    g.fill();
    g.stroke();
  };
  face(rings[0]!, heat(0.3 * k));
  for (let b = 2; b >= 0; b--)
    for (let i = 0; i < HOLE.length; i++) {
      const j = (i + 1) % HOLE.length;
      const [p, q, r, s] = [rings[b]![i]!, rings[b]![j]!, rings[b + 1]![j]!, rings[b + 1]![i]!];
      const area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if (area < 0) continue;
      // The floor takes most of the light, the right wall least.
      const side = i === HOLE.length - 1 ? 0.14 : -0.05 * (i / HOLE.length);
      face([p, q, r, s], heat((0.36 + b * 0.13 + side) * k));
    }
  face(rings[3]!, heat(0.72 * k));
};
/** One tongue of flame: a bent cone. */
const flame = (x: number, z: number, r: number, h: number, bend: number): Solid => {
  const ring = (q: number, y: number, dx: number): V[] => Array.from({ length: 5 }, (_, i) => [x + dx + Math.cos((i / 5) * Math.PI * 2) * q, y, z + Math.sin((i / 5) * Math.PI * 2) * q]);
  return loft([ring(r * 0.7, FLOOR, 0), ring(r, FLOOR - h * 0.28, bend * 0.1), ring(r * 0.62, FLOOR - h * 0.62, bend * 0.5), [[x + bend, FLOOR - h, z]]]);
};

const TURN = -0.3;
/** The opening in the table for it. */
const RIM = rectOn(mul(place(9, 0, -22), turn('y', TURN)), 59, 47, [0, 1], 8);
/** How far out the peel comes: the middle of its blade. */
const OUT = 78;

export const kiln: Forge = {
  ms: 4600,
  still: 0.69,
  cues: [
    [0.125, 'latch'],
    [0.2, 'fire'],
    [0.38, 'swish'],
    [0.5, 'fire'],
    [0.72, 'swish'],
    [0.76, 'hiss'],
    [0.95, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 106, up: 165, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(52 / W, 56 / H);
    const hot = track(p, [0, 0.95], [0.5, 0.9], [0.72, 0.68]);
    const cold = glide(span(p, 0.76, 0.96));
    const go = glide(span(p, 0.7, 0.89));
    if (go === 1) return finish(s, hot, cold);

    // It grows out of the table, and goes back into it when its work is done.
    const { sunk, open: door } = trapdoor(p, 0.11, 0.765, 0.868);
    const stood = mul(place(9, 0, -22), turn('y', TURN));
    const oven = mul(place(0, sunk * 188), stood);
    const open = track(p, [0.14, 0], [0.17, 0.08, rise], [0.35, 2.12], [0.715, 2.12], [0.775, 0, drop]) + (calm ? 0 : ringing(span(p, 0.335, 0.46), 1.5) * 0.09);
    const leaf = mul(oven, place(-HINGE, 0, MOUTH + 3.4), turn('y', -open));
    const lit = clamp01(open / 1.3) * (1 - Math.min(1, sunk));
    const flicker = 1 + (calm ? 0.02 : 0.07) * Math.sin(p * 120) * Math.sin(p * 47 + 1);
    const mouth = toWorld(oven, [0, -44, MOUTH - 6]);
    const glow: Glow | undefined = lit > 0 ? { at: mouth, reach: 86, k: lit * flicker } : undefined;

    // The peel goes in for the plate, stops under it, and comes out with it more slowly. Outside it is tilted, so that we see what it brings.
    const out = track(p, [0.29, 2.5], [0.45, -0.02], [0.47, 0], [0.69, 1], [0.71, 1.01], [0.83, 3.2, easeIn]);
    const load = p < 0.47 ? 0 : Math.min(1, out);
    const show = glide(span(p, 0.625, 0.725));
    const jerk = calm ? 0 : ringing(span(p, 0.68, 0.76), 1.3) * 1.6;
    const bed = (q: number, tilt: number, up: number): Pose => ({ at: [0, FLOOR - 3.6 - up - tilt * 15 + jerk, mix(4, OUT, q)], lean: 1 - tilt * 0.3 });
    const peel = mul(stood, pose(bed(out, show * (1 - clamp01((out - 1) / 1.2)), 0)));
    const lying = bed(load, show, 2);
    const from: Pose = { ...lying, at: toWorld(stood, lying.at), k };
    const plate = swivel(homeward(st, from, go, 14), TURN * (1 - go));
    const metal = (): void => slab(s, e, plate, W, H, { thick: track(p, [0.7, 4], [0.9, 1.6]), hot: hot + (calm ? 0 : 0.03 * (flicker - 1)), cold });
    const tool = (whole = true): void => {
      paint(g, e, [...(whole ? [{ body: POLE, m: peel, of: WOOD }] : []), { body: BLADE, m: peel, of: PALEWOOD }], { glow });
      // It is made of three boards, and the fire has been at its edge.
      onSide(g, e, peel, [0, 0, 1.7], [1, 0, 0], [0, 1, 0], () => {
        g.fillStyle = 'rgb(96 44 22 / .5)';
        for (const [x, y, h] of [[-10, -31, 66], [9, -31, 66], [-19, -6, 22], [17, -22, 18]] as const) g.fillRect(x, y, 0.7, h);
        g.fillStyle = 'rgb(70 26 16 / .45)';
        g.beginPath();
        for (const [x, y] of [[-25, -31.4], [25, -31.4], [18, -28], [9, -29.6], [0, -27], [-12, -29.4], [-19, -27.4]] as const) g.lineTo(x, y);
        g.fill();
      });
    };

    const at = (body: Solid, x = 0, y = 0, z = 0): Part => ({ body, m: mul(oven, place(x, y, z)), of: BRICK });
    if (sunk < 1) shadow(g, e, [at(FOOT, 0, -6.5), at(VAULT, 0, 0, -2), at(FLUE, 14, 0, -16)], { alpha: 0.42 });
    if (sunk < 1) shadow(g, e, [{ body: LEAF, m: leaf, of: IRON }], { alpha: 0.3 });
    // The light falls out of the mouth and lies on the table, two wedges so that its edge is soft.
    if (lit > 0)
      for (const q of [0.5, 1]) {
        const [a, b, c, d] = ([[-30, 0, 46], [30, 0, 46], [34 + 26 * q, 0, 62 + 40 * q], [-34 - 26 * q, 0, 62 + 40 * q]] as const).map((v) => spot(e, stood, v));
        const f = g.createLinearGradient(0, a![1], 0, d![1]);
        f.addColorStop(0, rgb([255, 184, 84], 0.42 * lit * flicker));
        f.addColorStop(1, rgb([255, 120, 36], 0));
        g.fillStyle = f;
        g.beginPath();
        for (const v of [a!, b!, c!, d!]) g.lineTo(v[0], v[1]);
        g.fill();
      }
    pit(g, e, RIM, door, sunk, () => {
      paint(g, e, [{ ...at(FOOT, 0, -6.5), of: STONE }, { ...at(STEP, 0, -17, -1), of: STONE }], { glow });
      paint(g, e, [at(VAULT, 0, 0, -2)], { glow });
      paint(g, e, [{ ...at(BELT, 0, 0, -28), of: IRON }, { ...at(BELT, 0, 0, 22), of: IRON }]);
      onSide(g, e, oven, [0, 0, WALL], [1, 0, 0], [0, 1, 0], () => {
        const trace = (at: readonly Flat[], dx = 0): void => (g.beginPath(), at.forEach(([x, y]) => g.lineTo(x + dx, y)), g.closePath());
        trace(WALLFRONT);
        g.clip();
        bricks(g, FRONT, ['#b85238', '#8e3527']);
        trace(SHADE, 3);
        g.fillStyle = 'rgb(40 6 14 / .38)';
        g.fill();
      });
      onSide(g, e, oven, [45, 0, -4], [0, 0, -1], [0, 1, 0], () => bricks(g, SIDE, ['#6d2822', '#4d1a1b']));
      paint(g, e, [{ ...at(FLUE, 14, 0, -16), of: IRON }, { ...at(COLLAR, 14, 0, -16), of: IRON }, { ...at(CAP, 14, 0, -16), of: IRON }, { ...at(SOOTY, 14, 0, -16), of: () => '#150910', bare: true }]);
      paint(g, e, [{ ...at(SILL, 0, -22.5, 40), of: STONE }], { glow });

      g.save();
      g.beginPath();
      for (const [x, y] of HOLE) {
        const q = spot(e, oven, [x, y, MOUTH]);
        g.lineTo(q[0], q[1]);
      }
      g.clip();
      cave(g, e, oven, mix(0.75, 1, lit * flicker));
      const tongues = Array.from({ length: 6 }, (_, i): Part => {
        const beat = Math.sin(p * (calm ? 24 : 64) + i * 2.3);
        return { body: flame(-21 + i * 8.4, -18 + (i % 2) * 7, 5.4, 19 + chance(i, 4) * 12 + beat * 5, beat * 3.4), m: oven, of: hotMatter(i % 2 ? 0.98 : 0.84), bare: true };
      });
      paint(g, e, tongues, { sort: true });
      if (out < 0.93) tool(false);
      if (load < 0.93) metal();
      g.restore();

      paint(g, e, RING.map((body, i): Part => ({ body, m: mul(oven, place(0, 0, MOUTH - 6.5)), of: i % 3 === 1 ? BRICK : FIREBRICK })), { glow, ink: 0.8 });
      const smoke: Puff[] = Array.from({ length: 5 }, (_, i) => {
        const age = (p * 2.3 + i / 5) % 1;
        const [x, y, z] = toWorld(oven, [14, -121, -16]);
        return puff([x + age * age * 18 + Math.sin(age * 5 + i) * 2, y - 2 - age * 36, z], Math.sin(Math.PI * age ** 0.7) * (5 + age * 4), i);
      }).flat();
      cloud(g, e, smoke, { warm: 0.12 + lit * 0.12, alpha: 0.9 * clamp01(p * 9) * (1 - clamp01(sunk * 2)) });

      // The door on its two hinges. It hides the mouth or shows its lining.
      const on = (body: Solid, x: number, y: number, z: number, of: Part['of'], ...more: readonly M[]): Part => ({ body, m: mul(leaf, place(x, y, z), ...more), of });
      const front = spot(e, leaf, [60, -40, 0])[0] > spot(e, leaf, [0, -40, 0])[0] && open < 1.2;
      const outside = [
        // Wide open it hides its own straps.
        ...(open > 1.7 ? [] : [-60, -37]).flatMap((y) => [on(STRAP, 25, y, 3, IRON), ...[10, 26, 42].map((x) => on(RIVET, x, y, 4, IRON, turn('x', Math.PI / 2)))]),
        on(LATCH, 53, -48.5, 4.6, RED, turn('z', track(p, [0.1, 0], [0.13, -0.7, drop], [0.145, -0.62], [0.772, -0.62], [0.785, 0]))),
        on(RIVET, 53, -48.5, 5.6, BRASS, turn('x', Math.PI / 2), size(1.4)),
      ];
      const inside = [on(LINING, 0, 0, -3, FIREBRICK)];
      const plateOf = [on(LEAF, 0, 0, 0, IRON), ...[-60, -37].map((y) => on(KNUCKLE, 0, y, 0, IRON))];
      paint(g, e, front ? [...inside, ...plateOf, ...outside] : [...outside, ...plateOf, ...inside], { glow: glow && !front ? { ...glow, reach: 130, k: glow.k * 1.2 } : undefined });
      if (front) onSide(g, e, leaf, [HINGE - 3, -52, 2.6], [1, 0, 0], [0, 1, 0], () => {
        // Three slots to look through, and light in them.
        for (const x of [-7.5, -1.5, 4.5]) {
          g.fillStyle = INK;
          g.fillRect(x - 0.9, -0.9, 5, 9.4);
          g.fillStyle = heat(0.8 * flicker);
          g.fillRect(x, 0, 3.2, 7.6);
        }
      });
    });
    if (out > 0.4 && out < 2.4) shadow(g, e, [{ body: BLADE, m: peel, of: WOOD }], { alpha: 0.4 * (1 - Math.min(1, sunk)) });

    halo(g, e, mouth, 105, 84, 0.34 * lit * flicker);
    // What has come out of the mouth lies in front of its bricks: everything below the line on which it passes through.
    if (p > 0.29) {
      g.save();
      if (out < 0.93) {
        const [a, b] = [spot(e, oven, [-30, FLOOR - 7, MOUTH + 1]), spot(e, oven, [30, FLOOR - 7, MOUTH + 1])];
        const y = (x: number): number => a[1] + ((b[1] - a[1]) / (b[0] - a[0])) * (x - a[0]);
        g.beginPath();
        for (const [x, down] of [[-s.w, 0], [2 * s.w, 0], [2 * s.w, 3 * s.h], [-s.w, 3 * s.h]] as const) g.lineTo(x, y(x) + down);
        g.clip();
      }
      tool();
      if (p > 0.47) metal();
      g.restore();
    }
    // Sparks come out of the fire at us. They are on their way already when they are seen first.
    for (const [from, n] of [[0.22, 20], [0.46, 16], [0.57, 12]] as const) if (p > from) spray(s, e, [mouth[0], mouth[1] + 4, mouth[2]], 0.1 + 0.9 * span(p, from, from + 0.22), { n, reach: 60, seed: Math.round(from * 100) });
  },
};
