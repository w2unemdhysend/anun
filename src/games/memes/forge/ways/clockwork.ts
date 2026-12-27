import { clamp01, lay, mix, span, type Forge } from '../kit';
import * as props from '../props';
import { brink, glide, halo, hollow, homeward, matter, rectOn, ringing, slab, standOf, track, trapdoor } from '../props';
import { block, INK, lathe, loft, mul, paint, place, prism, shadow, size, spot, toWorld, turn, type Eye, type Glow, type M, type Matter, type Part, type Solid, type V } from '../solid';
import type { Pen } from '../../letters';

/**
 * A clockwork with depth: a key winds it, the wheel behind the key turns the toothed ring, the ring opens an iris of eight thick
 * blades, and out of the drum behind it comes the picture.
 */
type Flat = readonly [number, number];
const TAU = Math.PI * 2;
/** So many steps from dark to bright: too small to be seen when a wheel turns. */
const TONES = 30;
/** A material that remembers its colours. Five hundred faces share a few dozen of them, and writing them down anew takes a fifth of the time. */
const few = (of: Matter): Matter => {
  const known = new Map<number, string>();
  return (shade, warm) => {
    const [a, b] = [Math.round(shade * TONES), Math.round(warm * TONES)];
    const old = known.get(a * 100 + b);
    if (old) return old;
    const fresh = of(a / TONES, b / TONES);
    known.set(a * 100 + b, fresh);
    return fresh;
  };
};
const [BRASS, STEEL, IRON, WOOD, RED] = [few(props.BRASS), few(props.STEEL), few(props.IRON), few(props.WOOD), few(props.RED)];
/** Every wheel has the same tooth, else they would not run together: so much radius for each. */
const TOOTH = 1.5;
const DEEP = TOOTH * 2.9;
const outer = (n: number): number => n * TOOTH + DEEP / 2;
/** The middle of the ring, and the hole in it. */
const C: V = [0, -61, 0];
const HOLE = 35;
/** The whole of it stands a little behind the middle, so that no corner of it hangs over the edge of the table. */
const BACK = -13;

/** The corners of tooth after tooth: its root, its tip, its tip, its root. */
const corner = (n: number, i: number): readonly [a: number, r: number] => [((Math.floor(i / 4) + [-0.3, -0.17, 0.17, 0.3][i % 4]!) / n) * TAU, i % 4 === 1 || i % 4 === 2 ? outer(n) : outer(n) - DEEP];
/**
 * A toothed wheel, facing along z, with a real hole in it. Its front is cut into a few large pieces only and not into one for every
 * tooth: there are many wheels, and all of this has to be painted again sixty times a second.
 */
function toothed(n: number, hole: number, d: number, h = 16): Solid {
  const m = n * 4;
  const polar = (a: number, r: number, z: number): V => [Math.cos(a) * r, Math.sin(a) * r, z];
  const edge = (z: number): V[] => Array.from({ length: m }, (_, i) => polar(...corner(n, i), z));
  const inner = (z: number): V[] => Array.from({ length: h }, (_, i) => polar((i / h) * TAU, hole, z));
  const faces: { at: number[]; mat: number }[] = [];
  const band = (a: number, b: number, count: number): void => {
    for (let i = 0; i < count; i++) faces.push({ at: [a + i, a + ((i + 1) % count), b + ((i + 1) % count), b + i], mat: 0 });
  };
  const [B, F, I, J] = [0, m, m * 2, m * 2 + h];
  band(B, F, m);
  band(I, J, h);
  for (let k = 0; k < 4; k++) {
    const arc = (from: number, count: number): number[] => {
      const [a, b] = [Math.round((k * count) / 4), Math.round(((k + 1) * count) / 4)];
      return Array.from({ length: b - a + 1 }, (_, i) => from + ((a + i) % count));
    };
    faces.push({ at: [...arc(F, m), ...arc(I, h).reverse()], mat: 0 }, { at: [...arc(J, h), ...arc(B, m).reverse()], mat: 0 });
  }
  return { points: [...edge(-d / 2), ...edge(d / 2), ...inner(d / 2), ...inner(-d / 2)], faces };
}
/** Things that were turned on a lathe, but look at us: their far end is at -z. */
const facing = turn('x', Math.PI / 2);
const around = (profile: readonly Flat[], sides: number, open = false, mats?: readonly number[]): Solid => {
  const s = lathe(profile.map(([r, z]) => [r, -z] as const), sides, { open, ...(mats && { mats }) });
  return { ...s, points: s.points.map((v) => toWorld(facing, v)) };
};

/* ------------------------------------------------------------ what stands still */

const plank = (y: number, w: number, d: number, c = 4): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([x, z]) => [x, y, z]);
const BASE = loft([plank(0, 78, 25), plank(-4, 78, 25), plank(-5.5, 75, 22.5), plank(-10, 75, 22.5), plank(-11.5, 73, 21)]);
const SADDLE = prism([[-30, -11], [30, -11], [22, -30], [-22, -30]], 18);
const DRUM = around([[46, -26], [46, 5.5], [HOLE, 5.5], [HOLE, -26]], 20, true, [0, 0, 1, 0, 0]);
/** What throws the shadow of the drum: nobody counts the corners of a shadow. */
const SHADE = around([[46, -26], [46, 11]], 12);
const BACKWALL = around([[40, -29], [40, -26]], 14);
const PILLAR = prism([[49, -11], [73, -11], [72, -86], [69, -97], [58, -97], [55, -84], [53, -56]], 5, 0.8);
const POST = prism([[-74, -11], [-48, -11], [-54, -42], [-70, -42]], 5);
const BOLT = around([[2.7, 0], [2.2, 2]], 6);

/* ------------------------------------------------------------ what turns */

const RING = toothed(32, 37.5, 5, 24);
const GREAT = toothed(13, 13, 6);
const SPOKE = block(3.6, 27, 3.4);
const HUB = around([[5.6, -4], [5.6, 3.4], [4.2, 4.8]], 8);
const PINION = toothed(8, 3, 7, 6);
const WHEEL = toothed(16, 17, 5);
const LONGSPOKE = block(3.8, 35, 3);
const THIRD = toothed(11, 3, 5, 6);
const AXLE = around([[4, -24], [4, 12]], 7);
/** The spring is in it. */
const BARREL = around([[16, -12], [16, -3], [14.6, -2]], 12);
const SHAFT = around([[2.5, 4], [2.5, 14], [4.2, 14.4], [4.2, 17.6], [2.7, 18], [2.7, 25]], 8);
/** One half of the key's grip: a ring you put a finger through. */
const LOOP = lathe([[8.8, -1.6], [8.8, 1.6], [4.4, 1.6], [4.4, -1.6]], 9, { open: true });
const ROD = around([[3.4, 0], [3.4, 1]], 8);
/** The inside of the drum is lined with dark velvet, like a box for something precious. */
const VELVET = few(matter([34, 8, 22], [54, 12, 30], [78, 18, 38], [104, 28, 48], [150, 52, 66]));

/** A wheel at the direction `way` of the first one: where it is, and how it has to turn so that its gaps meet the teeth. */
interface Wheel {
  n: number;
  at: Flat;
  turn: number;
}
const mesh = (a: Wheel, n: number, way: number): Wheel => {
  const d = (a.n + n) * TOOTH;
  const u = ((way - a.turn) * a.n) / TAU;
  return { n, at: [a.at[0] + Math.cos(way) * d, a.at[1] + Math.sin(way) * d], turn: way + Math.PI - ((0.5 - u) * TAU) / n };
};

/* ------------------------------------------------------------ the iris */

const BLADES = 8;
const BOLTS = 6;
/** The eight blades leave an opening `open` wide in the middle. Each lies with one edge on its neighbour and with the other one under the next. */
function blades(open: number, twist: number): { body: Solid; mid: V }[] {
  const w = TAU / BLADES;
  const far = 78;
  return Array.from({ length: BLADES }, (_, i) => {
    const a = twist + i * w + Math.PI / 2;
    const [c, s] = [Math.cos(twist + (i - 0.5) * w), Math.sin(twist + (i - 0.5) * w)];
    const q = open / Math.cos(w / 2);
    const tip: Flat = [c * q, s * q];
    const along = (b: number, d: number): Flat => [tip[0] + Math.cos(b) * d, tip[1] + Math.sin(b) * d];
    const [low, high] = [along(a - w, far), along(a, far)];
    const top = far * Math.sin(w) * 0.19;
    // The edge that lies on top is broken, so that it catches the light.
    const tip2 = along(a - w, 2 / Math.sin(w));
    const high2: Flat = [high[0] + Math.sin(a) * 2, high[1] - Math.cos(a) * 2];
    return {
      body: loft([
        [[...tip, -2.6], [...low, -2.6], [...high, top - 2.6]],
        [[...tip, -0.7], [...low, 0], [...high, top - 0.7]],
        [[...tip2, 0.26], [...low, 0], [...high2, top]],
      ]),
      mid: [Math.cos(a - w / 2) * 30 + tip[0], Math.sin(a - w / 2) * 30 + tip[1], 0],
    };
  });
}

/** The front edges of the teeth are broken: those that look to the light flash. */
function glint(g: Pen, e: Eye, m: M, n: number, z: number, color: string): void {
  const turned = Math.atan2(m[4]!, m[0]!);
  g.beginPath();
  for (let i = 0; i < n; i++) {
    // Up and to the left is where the light is.
    if (Math.cos((i / n) * TAU + turned + 2.15) < 0.1) continue;
    for (const [q, by] of [[1, 0.35], [2, 0.35]] as const) {
      const [a, r] = corner(n, i * 4 + q);
      const [x, y] = spot(e, m, [Math.cos(a) * (r - by), Math.sin(a) * (r - by), z]);
      g[q === 1 ? 'moveTo' : 'lineTo'](x, y);
    }
  }
  g.strokeStyle = color;
  g.lineWidth = 0.9 * e.u;
  g.lineCap = 'round';
  g.stroke();
}

/** A circle around the middle of `m`, `z` in front of it, as a path. */
function circle(g: Pen, e: Eye, m: M, r: number, z: number, x = 0, y = 0): void {
  for (let i = 0; i < 30; i++) {
    const [px, py] = spot(e, m, [Math.cos((i / 30) * TAU) * r + x, Math.sin((i / 30) * TAU) * r + y, z]);
    g[i ? 'lineTo' : 'moveTo'](px, py);
  }
  g.closePath();
}
/** From here on only what is seen through that hole. */
function through(g: Pen, e: Eye, m: M, z: number): void {
  g.beginPath();
  circle(g, e, m, HOLE - 0.3, z);
  g.clip();
}

const TICKS = [0.13, 0.2, 0.27] as const;

export const clockwork: Forge = {
  ms: 4800,
  still: 0.52,
  cues: [[0.03, 'motor'], [0.115, 'latch'], [0.13, 'gears'], [0.2, 'gears'], [0.27, 'gears'], [0.365, 'gears'], [0.5, 'gears'], [0.635, 'latch'], [0.68, 'swish'], [0.93, 'ding']],
  draw(s) {
    const { g, p } = s;
    const go = glide(span(p, 0.69, 0.915));
    if (go === 1) return lay(s);
    const st = standOf(s, { side: 100, up: 142, down: 24 });
    const { e, W, H } = st;
    const k = Math.min(0.62, 63 / Math.hypot(W, H));

    // It turns a little while it works: what is in front passes what is behind.
    const yaw = track(p, [0, -0.5], [0.34, -0.42], [0.66, -0.16], [0.8, -0.1]);
    const { sunk, open: hatch } = trapdoor(p, 0.115, 0.735, 0.88);
    const rim = rectOn(mul(place(0, 0, BACK), turn('y', yaw)), 80, 28);
    const root = mul(place(0, sunk * 150, BACK), turn('y', yaw));

    // Three times somebody winds it up. Then the spring lets go: slowly at first, and at the end it runs against its stop.
    const wound = TICKS.reduce((sum, at) => sum + glide(span(p, at, at + 0.052)) + 0.05 * ringing(span(p, at + 0.045, at + 0.07), 1), 0);
    const run = glide(span(p, 0.36, 0.64)) + 0.012 * ringing(span(p, 0.625, 0.7), 1.5) - 0.012 * Math.sin(span(p, 0.33, 0.375) * Math.PI);
    const ring: Wheel = { n: 32, at: [C[0], C[1]], turn: run * 1.75 };
    const great = mesh(ring, 13, Math.PI - 0.415);
    const pinion = mesh(ring, 8, 0.17);
    const wheel: Wheel = { n: 16, at: pinion.at, turn: pinion.turn };
    const third = mesh(wheel, 11, -1.47);
    const at = (w: Wheel, z: number): M => mul(root, place(w.at[0], w.at[1], z), turn('z', w.turn));
    const spokes = (body: Solid, m: M, n: number): Part[] => Array.from({ length: n }, (_, i) => ({ body, m: mul(m, turn('z', (i / n) * Math.PI)), of: BRASS }));

    /* ---------------------------------------- where the picture is */
    const slide = glide(span(p, 0.575, 0.735)) * 44 - 14;
    const out = slide > 9;
    // The rod that pushes it stays behind and goes back into its hole.
    const push = mix(slide + 22, 6, glide(span(p, 0.735, 0.82)));
    const centre = mul(root, place(C[0], C[1], 0));
    const from = toWorld(mul(place(0, 0, BACK), turn('y', yaw)), [C[0], C[1], slide]);
    const pic = mul(homeward(st, { at: from, lean: 0, k }, go, 3), turn('y', yaw * (1 - go) ** 2));
    const lamp = clamp01(run * 1.4) * (1 - span(p, 0.74, 0.86));
    const glow: Glow = { at: toWorld(centre, [0, -8, -10]), reach: 62, k: 0.95 * lamp };
    const picture = (): void => slab(s, e, pic, W, H, { thick: mix(3.2, 1.2, go) / (k ** (1 - go)), hot: 0, of: BRASS });

    /* ---------------------------------------- the machine, from the back to the front */
    const still = (body: Solid, of: Part['of'], z = 0): Part => ({ body, m: mul(root, place(0, 0, z)), of });
    shadow(g, e, [still(BASE, WOOD), { body: SHADE, m: centre, of: IRON }, still(PILLAR, IRON, -20)], { alpha: 0.44 * (1 - Math.min(1, sunk * 3)) });
    hollow(g, e, rim, hatch);
    if (sunk < 1) {
      g.save();
      if (hatch > 0) brink(g, e, rim);
      paint(g, e, [still(BASE, WOOD), still(PILLAR, IRON, -21), still(POST, IRON, -15)]);
      const [w, t, a, d] = [at(wheel, -13), at(third, -13), at(great, 9), at(pinion, 9)];
      paint(g, e, [{ body: THIRD, m: t, of: STEEL }]);
      glint(g, e, t, 11, 2.5, '#efe2de');
      // Four holes were drilled through it. Their lower walls are seen from above.
      for (const [r, dy, color] of [[3.9, 0, INK], [3.4, 0.2, '#a598a4'], [3.2, -0.7, '#150910']] as const) {
        g.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = third.turn + (i / 4) * TAU;
          for (let q = 0; q < 8; q++) {
            const [x, y] = spot(e, root, [third.at[0] + Math.cos(a) * 10 + Math.cos((q / 8) * TAU) * r, third.at[1] + Math.sin(a) * 10 + Math.sin((q / 8) * TAU) * r + dy, -10.4]);
            g[q ? 'lineTo' : 'moveTo'](x, y);
          }
          g.closePath();
        }
        g.fillStyle = color;
        g.fill();
      }
      paint(g, e, [
        { body: HUB, m: t, of: BRASS },
        ...spokes(LONGSPOKE, w, 3),
        { body: WHEEL, m: w, of: BRASS },
      ]);
      glint(g, e, w, 16, 2.5, '#ffe9a8');
      paint(g, e, [still(SADDLE, IRON, -8)]);
      // Nothing of what is inside is seen as long as the iris is shut.
      const open = (HOLE + 4) * glide(span(p, 0.385, 0.625)) + 0.02;
      const shut = open < 0.1;
      if (!shut) paint(g, e, [{ body: BACKWALL, m: centre, of: VELVET }], { glow: { ...glow, k: glow.k * 0.5 } });
      paint(g, e, [{ body: DRUM, m: centre, of: [IRON, STEEL] }], { glow });
      g.save();
      through(g, e, centre, 5.5);
      if (!shut) halo(g, e, toWorld(centre, [0, 0, -14]), 40, 40, 0.5 * lamp, [255, 176, 92]);
      if (!out && !shut) {
        paint(g, e, [{ body: ROD, m: mul(centre, place(0, 0, -26), size(1, 1, push)), of: STEEL }], { glow });
        picture();
      }
      // The iris. Those at the top lie over those at the bottom, seen from up here.
      if (open < HOLE + 3.9) {
        g.save();
        through(g, e, centre, -2);
        const leaves = blades(open, 0.3 + run * 1.75).map(({ body, mid }) => ({ body, y: spot(e, centre, mid)[1] }));
        leaves.sort((x, y) => y.y - x.y);
        paint(g, e, leaves.map(({ body }) => ({ body, m: mul(centre, place(0, 0, -6)), of: STEEL })), { ink: 0.8, glow: { ...glow, k: glow.k * 0.6 } });
        // The ring in front throws its shadow on them. It goes as they do: the picture is too far behind for it.
        g.beginPath();
        circle(g, e, centre, HOLE + 6, -2);
        circle(g, e, centre, HOLE - 0.5, -2, 4.4, 5.4);
        g.fillStyle = `rgb(22 4 14 / ${0.4 * (1 - open / (HOLE + 4))})`;
        g.fill('evenodd');
        g.restore();
      }
      g.restore();
      if (out) paint(g, e, [{ body: ROD, m: mul(centre, place(0, 0, -26), size(1, 1, push)), of: STEEL }], { glow });
      paint(g, e, [
        { body: AXLE, m: mul(root, place(wheel.at[0], wheel.at[1], 0)), of: STEEL },
        { body: BARREL, m: mul(root, place(great.at[0], great.at[1], 6), turn('z', wound * Math.PI)), of: STEEL },
        { body: RING, m: at(ring, 9), of: BRASS },
      ]);
      glint(g, e, at(ring, 9), 32, 2.5, '#ffe9a8');
      paint(g, e, [
        ...Array.from({ length: BOLTS }, (_, i): Part => ({ body: BOLT, m: mul(at(ring, 11.4), turn('z', (i / BOLTS) * TAU), place(41.8, 0, 0)), of: STEEL })),
      ]);
      paint(g, e, [
        { body: PINION, m: d, of: STEEL },
        { body: BOLT, m: mul(d, place(0, 0, 3.4), size(1.5, 1.5, 1.2)), of: BRASS },
        ...spokes(SPOKE, a, 2),
        { body: GREAT, m: a, of: BRASS },
        { body: HUB, m: a, of: STEEL },
      ]);
      glint(g, e, d, 8, 3.5, '#efe2de');
      glint(g, e, a, 13, 3, '#ffe9a8');
      // The key: its grip passes in front of everything as it turns.
      const key = mul(root, place(great.at[0], great.at[1], 10), turn('z', 0.72 + wound * Math.PI + (great.turn - mesh({ ...ring, turn: 0 }, 13, Math.PI - 0.415).turn)));
      paint(g, e, [{ body: SHAFT, m: key, of: STEEL }]);
      paint(g, e, [-1, 1].map((q): Part => ({ body: LOOP, m: mul(key, place(q * 8, 0, 30)), of: RED })), { sort: true });
      g.restore();
    }
    if (out) picture();
  },
};
