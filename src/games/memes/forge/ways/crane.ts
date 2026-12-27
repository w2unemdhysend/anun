import { chance, easeIn, easeOut, mix, span, type Forge } from '../kit';
import { BRASS, cloud, drop, fade, finish, glide, halo, homeward, IRON, puff, RED, ringing, rise, slab, spray, standOf, STEEL, swivel, track, WOOD, YELLOW, type Pose, type Puff } from '../props';
import { block, lathe, loft, mul, paint, place, prism, see, shadow, size, toWorld, turn, type Glow, type M, type Matter, type Part, type Solid, type V } from '../solid';

/** A jib crane: a mast on the table, and a beam that turns on it. Its trolley carries a chain, a hook and a magnet. */
const MAST: V = [82, 0, -46];
/** The lower side of the beam, and the lower side of the trolley on it. */
const [BEAM, TROLLEY] = [-129, -120.5];
/** How far from the mast the load is let down, and the turn of the beam at which that is the middle of the stand. */
const REACH = Math.hypot(MAST[0], MAST[2] - 4);
const THERE = Math.PI - Math.atan2(4 - MAST[2], MAST[0]);

const BASE = block(40, 7, 40, 2);
const COLUMN = lathe([[10.5, -6], [8, -116]], 8);
const BEARING = lathe([[8.6, -112], [12, -114], [12, -120], [9.5, -122], [9.5, BEAM]], 10, { mats: [0, 0, 1, 0, 0, 0] });
const BOLT = lathe([[2, 0], [1.5, -2]], 6);
/** The beam in section: two flanges and a web between them. */
const profile = (x: number): V[] => ([[-6, 0], [6, 0], [6, -2.6], [1.5, -2.6], [1.5, -10.4], [6, -10.4], [6, -13], [-6, -13], [-6, -10.4], [-1.5, -10.4], [-1.5, -2.6], [-6, -2.6]] as const).map(([z, y]) => [x, BEAM + y, z]);
const JIB = loft([profile(-34), profile(4), profile(42), profile(80), profile(114)]);
const STOP = block(3, 15, 13, 0.8);
const WEIGHT = block(24, 20, 20, 2);
const CHEEK = block(19, 14, 2.6, 1);
const YOKE = block(14, 4, 16, 1);
const WHEEL = lathe([[3.2, -1.2], [3.2, 1.2]], 8);
/** The brace under the beam: a flat plate with three corners. */
const BRACE = prism([[7, BEAM], [34, BEAM], [7, BEAM + 26]], 3, 0.6);

/** One link of the chain, hanging: a ring of round bar, longer than wide. */
const LINK = loft(
  Array.from({ length: 10 }, (_, i): V[] => {
    const a = (i / 10) * Math.PI * 2;
    const [x, y] = [Math.cos(a) * 2.7, Math.sin(a) * 2.7 + Math.sign(Math.sin(a)) * 1.9];
    return ([[0, 1.15], [1.15, 0], [0, -1.15], [-1.15, 0]] as const).map(([out, z]) => [x + Math.cos(a) * out, y + Math.sin(a) * out, z]);
  }),
  { closed: true },
);
const PITCH = 6.8;
/** The hook block, from the chain down to the eye of the magnet. Zero is the face of the magnet that holds. */
const HOOK = prism([[-3.6, -21.5], [3.6, -21.5], [5.4, -18.5], [3.4, -13.6], [-3.4, -13.6], [-5.4, -18.5]], 7, 1.2);
const EYELET = loft(Array.from({ length: 8 }, (_, i): V[] => {
  const a = (i / 8) * Math.PI * 2;
  return ([[0, 1.4], [1.3, 0], [0, -1.4], [-1.3, 0]] as const).map(([out, z]) => [Math.cos(a) * (3 + out), -12 + Math.sin(a) * (3 + out), z]);
}), { closed: true });
const MAGNET = lathe([[20.5, 0], [22, -1.2], [22, -3], [22, -5.6], [18, -9.6], [6, -10.4]], 14, { mats: [2, 2, 2, 1, 0, 0, 2] });
const LAMP = lathe([[1.9, 0], [1.6, -1.2], [0, -2]], 6);

/** Where the plate comes to stand: a sleeper with a lip in front and a rest behind. */
const SLEEPER = block(15, 6, 46, 1.4);
const LIP = block(13, 6, 5, 1.2);
const REST = loft([[[-5, -6, -4], [5, -6, -4], [5, -6, -26], [-5, -6, -26]], [[-5, -32, -17], [5, -32, -17], [5, -32, -21], [-5, -32, -21]]]);

/** The sleepers stand a little askew, so that the thickness of the plate is seen. */
const ASKEW = -0.3;
const [LAND, FREE] = [0.655, 0.735];
const heading = (q: number): number => mix(0.42, THERE, mix(rise(span(q, 0, 0.47)), glide(span(q, 0, 0.47)), 0.72));
/** Where the trolley is, on the table under it. */
const under = (q: number): readonly [number, number] => {
  const [a, r] = [heading(q), mix(REACH - 14, REACH, glide(span(q, 0.1, 0.45)))];
  return [MAST[0] + Math.cos(a) * r, MAST[2] + Math.sin(a) * r];
};
/** How far the load has stayed behind the trolley, or run ahead of it: a pendulum, followed from the beginning. */
function sway(p: number): readonly [number, number] {
  const dt = 0.005;
  let [x, z, vx, vz] = [6, 0, 0, 0];
  for (let q = dt; q < p; q += dt) {
    const [a, b, c] = [under(q - dt), under(q), under(q + dt)];
    vx += (-900 * x - 11 * vx - (a[0] - 2 * b[0] + c[0]) / (dt * dt)) * dt;
    vz += (-900 * z - 11 * vz - (a[1] - 2 * b[1] + c[1]) / (dt * dt)) * dt;
    x += vx * dt;
    z += vz * dt;
  }
  return [x, z];
}

export const crane: Forge = {
  ms: 4700,
  still: 0.37,
  cues: [
    [0.03, 'motor'],
    [0.12, 'chain'],
    [0.38, 'chain'],
    [0.52, 'chain'],
    [LAND, 'bighammer'],
    [FREE, 'latch'],
    [0.755, 'chain'],
    [0.95, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 106, up: 165, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 98 / W, 64 / H);
    const [w, h] = [W * k, H * k];
    const hot = track(p, [0, 0.8], [0.6, 0.64]);
    const cold = glide(span(p, 0.68, 0.95));
    const go = glide(span(p, 0.77, 0.915));
    if (go === 1) return finish(s, hot, cold);

    const sink = 1 - easeOut(span(p, 0, 0.1)) + easeIn(span(p, 0.79, 0.915));
    // The crane shrinks towards its foot on the way: that is less to see through while it fades.
    const down = mul(place(MAST[0], sink * 14, MAST[2]), size(1 - sink * 0.62), place(-MAST[0], 0, -MAST[2]));
    const jolt = calm ? 0 : ringing(span(p, LAND, LAND + 0.09)) * 2;
    const angle = heading(p) + glide(span(p, 0.76, 0.93)) * 0.7;
    const boom = mul(down, place(MAST[0], 0, MAST[2]), turn('y', -angle));
    const [tx, tz] = p < FREE + 0.02 ? under(p) : [MAST[0] + Math.cos(angle) * REACH, MAST[2] + Math.sin(angle) * REACH];

    // The load hangs on one line from the trolley: it lags, runs ahead, and turns a little on its chain.
    const calmed = (1 - glide(span(p, LAND - 0.1, LAND))) * (calm ? 0.5 : 1);
    const [dx, dz] = p < LAND ? sway(p) : [0, 0];
    const foot = track(p, [0.44, -15], [0.57, -9.5], [0.6, -10], [LAND, -6, drop]);
    const pull = p > FREE ? easeOut(span(p, FREE, FREE + 0.025)) * 4 + glide(span(p, FREE + 0.01, 0.83)) * 24 : 0;
    const swing = p > FREE && !calm ? ringing(span(p, FREE, FREE + 0.16), 2) * 0.1 : 0;
    const line = mul(down, place(tx, TROLLEY, tz), turn('z', (-dx * calmed) / 74 + swing), turn('x', (-dz * calmed) / 74 - swing * 0.6));
    const long = foot - h - pull - TROLLEY;
    const yaw = track(p, [0.04, 1.05], [0.48, -0.48], [0.6, -0.24], [LAND, ASKEW]);
    const load = mul(line, place(0, long + jolt, 0), turn('y', yaw));
    const glow: Glow = { at: toWorld(load, [0, h * 0.4, 6]), reach: 96, k: hot * (1 - cold) * (1 - go) };

    const stands: Pose = { at: [0, foot - h / 2 + jolt, 4], lean: 0, k };
    const plate = p < LAND ? mul(load, place(0, h / 2, 0), size(k)) : swivel(homeward(st, stands, go, 2), ASKEW * (1 - go));
    const of = (body: Solid, m: M, mat: Part['of']): Part => ({ body, m, of: mat });

    const sleepers = [-1, 1].map((side) => mul(place(0, sink * 26 + jolt * 0.5, 4), size(1 - sink * 0.12), turn('y', ASKEW), place(side * Math.min(30, w * 0.3), 0, -4)));
    const post = mul(down, place(MAST[0], 0, MAST[2]));
    shadow(g, e, [of(COLUMN, post, IRON), of(BASE, mul(post, place(0, -3.5)), IRON), of(JIB, boom, YELLOW), ...sleepers.map((m) => of(SLEEPER, mul(m, place(0, -3)), WOOD))], { alpha: 0.34 });
    // The lips stand in front of the lower edge as soon as it is above them.
    const lips = sleepers.map((m) => of(LIP, mul(m, place(0, -8.4, 11)), STEEL));
    const inside = plate[11]! < 11;
    for (const m of sleepers) paint(g, e, [of(SLEEPER, mul(m, place(0, -3)), WOOD), of(REST, m, IRON)], { glow });
    if (!inside) paint(g, e, lips, { glow });

    const sheet = (): void => {
      if (go < 0.6) shadow(g, e, [{ body: SHEET, m: mul(plate, size(W, H, 5)), of: IRON }], { alpha: 0.4 * (1 - go / 0.6) * (1 - sink) });
      const [x, y, z] = [plate[3]!, plate[7]!, plate[11]!];
      halo(g, e, [x, y, z], w * 0.95, h * 1.1, 0.34 * hot * (1 - cold) * (1 - go));
      slab(s, e, plate, W, H, { thick: mix(7, 1.6, go), hot, cold });
    };

    const bolts = [-1, 1].flatMap((a) => [-1, 1].map((b) => of(BOLT, mul(post, place(a * 14, -7, b * 14)), STEEL)));
    paint(g, e, [of(BASE, mul(post, place(0, -3.5)), IRON), ...bolts, of(WEIGHT, mul(boom, place(-24, BEAM + 6)), RED), of(COLUMN, post, IRON), of(BEARING, post, [IRON, BRASS])], { glow });

    // From the sheet up to the trolley, which hides where the chain begins.
    const gear = (): void => {
      const lamp: Matter = p < FREE ? () => '#7be06c' : () => '#c81a2a';
      const links = Array.from({ length: Math.max(0, Math.ceil((long - 21) / PITCH) + 1) }, (_, i) => of(LINK, mul(line, place(0, long - 24.5 - i * PITCH + jolt), turn('y', i % 2 ? Math.PI / 2 : 0)), STEEL));
      paint(g, e, links.reverse(), { ink: 0.8, glow });
      paint(g, e, [of(EYELET, load, STEEL), of(HOOK, load, YELLOW), of(MAGNET, load, [RED, YELLOW, STEEL]), { ...of(LAMP, mul(load, place(0, -7.6, 19.6), turn('x', 0.8)), lamp) }], { glow });
    };
    const beam = (): void => {
      const cheeks = [-1, 1].map((side) => ({ side, near: see(e, toWorld(boom, [0, 0, side * 8]))[2] })).sort((a, b) => a.near - b.near).map(({ side }) => side);
      const at = Math.hypot(tx - MAST[0], tz - MAST[2]);
      const cheek = (side: number): Part[] => {
        const wheels = [-5, 5].map((x) => of(WHEEL, mul(boom, place(at + x, BEAM - 5.6, side * 4), turn('x', Math.PI / 2)), IRON));
        const outer = of(CHEEK, mul(boom, place(at, BEAM + 0.5, side * 8.2)), RED);
        return side === cheeks[1] ? [...wheels, outer] : [outer, ...wheels];
      };
      paint(g, e, [of(BRACE, boom, YELLOW), ...cheek(cheeks[0]!), of(JIB, boom, YELLOW), of(STOP, mul(boom, place(114, BEAM - 6)), IRON), of(YOKE, mul(boom, place(at, TROLLEY - 1.5)), IRON), ...cheek(cheeks[1]!)], { glow });
    };
    // The magnet reaches over the upper edge. Once it is well above it, the sheet comes to the front.
    const above = go > 0.12;
    if (above) (gear(), beam());
    // The whole crane as one, or its parts would be seen through each other.
    const clear = 1 - span(sink, 0.4, 1);
    if (above) fade(s, clear);
    sheet();
    if (!above) {
      gear();
      beam();
      fade(s, clear);
    }
    if (inside) paint(g, e, lips, { glow, alpha: (1 - sink ** 2) * (1 - span(go, 0.02, 0.2)) });

    // The sleepers take the weight: dust to both sides, and a few sparks.
    if (p > LAND && p < LAND + 0.2) {
      const dust = [-1, 1].flatMap((side) =>
        Array.from({ length: 5 }, (_, i): Puff[] => {
          const q = span(p, LAND + i * 0.004, LAND + 0.14 + chance(i, 5) * 0.05);
          return puff([side * (Math.min(30, w * 0.3) + 6 + easeOut(q) * (8 + chance(i, 4) * 26)), -2 - q * (3 + chance(i, 6) * 8), 8 + (chance(i, 9) - 0.3) * 30 * easeOut(q)], Math.sin(Math.PI * q ** 0.5) * (2.6 + chance(i, 7) * 4), i);
        }).flat(),
      );
      cloud(g, e, dust, { warm: 0.3 * (1 - cold) });
    }
    if (p > LAND) for (const side of [-1, 1]) spray(s, e, [side * w * 0.3, -7, 8 + side * 8], 0.14 + 0.86 * span(p, LAND, LAND + 0.16), { n: 14, reach: 42, seed: 80 + side });
  },
};
const SHEET = block(1, 1, 1);
