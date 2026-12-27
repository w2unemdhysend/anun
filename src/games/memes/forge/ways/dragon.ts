import type { Pen } from '../../letters';
import { chance, clamp01, easeOut, mix, span, type Forge } from '../kit';
import { between, brink, cloud, finish, FIRE, flame, glide, halo, hollow, homeward, hotMatter, IRON, landing, lump, matter, puff, rectOn, rgb, slab, standOf, track, trapdoor, type Puff, type Rgb, type Spot, type Stream } from '../props';
import { add, block, dot, INK, loft, mul, onSide, paint, place, see, shadow, size, STILL, sub, toWorld, turn, unit, type Eye, type Glow, type M, type Matter, type Solid, type V } from '../solid';
import { aim, coat, hull, join, limb, line, mark, mirror, skin, thread, twins } from '../living';

const moved = (b: Solid, m: M): Solid => ({ ...b, points: b.points.map((p) => toWorld(m, p)) });
const both = (b: Solid): readonly [Solid, Solid] => [mirror(b), b];

/* ------------------------------------------------------------ what a dragon is made of */

const SCALE = matter([14, 34, 48], [20, 68, 70], [34, 120, 92], [92, 186, 124], [206, 242, 178]);
const SCALE2 = matter([12, 28, 42], [16, 56, 62], [26, 98, 80], [66, 154, 108], [170, 222, 158]);
const BELLY = matter([132, 78, 66], [188, 130, 86], [238, 200, 138], [252, 228, 176], [255, 246, 214]);
const CREST = matter([92, 10, 32], [158, 24, 36], [224, 60, 42], [250, 120, 70], [255, 200, 144]);
const HORN = matter([124, 92, 82], [178, 144, 112], [234, 212, 168], [250, 238, 208], [255, 252, 238]);
const MOUTH = matter([58, 8, 22], [92, 14, 30], [138, 26, 38], [190, 54, 56], [236, 120, 100]);
/** The belly when there is fire behind it. */
const EMBERS = [0.35, 0.7, 1].map((k): Matter => (shade, warm) => {
  const c = between([238, 200, 138], [255, 150, 40], k);
  const l = 0.62 + shade * 0.5 + warm * 0.2;
  return rgb([c[0] * l, c[1] * l * (1 - k * 0.12), c[2] * l]);
});
const HIDE = [SCALE, SCALE2, BELLY, ...EMBERS] as const;

/* The head looks along z, zero is the joint of the jaw, the nose is 53 units away. Each side of the skull has one plane for the eye. */
const SIDE: V = unit([0.86, -0.12, 0.5]);
const onSkull = (y: number, z: number): V => [(16.6 - SIDE[1] * y - SIDE[2] * z) / SIDE[0], y, z];
const SKULL = coat(hull(twins(onSkull(-14, 3), onSkull(-13, 19), onSkull(3, 20), onSkull(4, 3), [7, -20, -4], [5.5, -18, 11], [11, -14, -13], [12, 3, -13], [7, 9, -9], [10, 9, 5])), ([, y, z]) => (y > 6 && z < 2 ? 1 : 0));
const SNOUT = hull(twins([5.8, -12.5, 14], [9, 4, 14], [4.6, -8, 32], [8, 3.6, 34], [5.4, -10.5, 44], [7, 3, 47], [2.6, -7.5, 51.5], [3.6, 2.6, 53]));
const JAW = coat(hull(twins([10, -1, -5], [8, 6, -3], [8.6, 0, 16], [6.6, 7.4, 16], [6.6, 0, 36], [4.6, 6.4, 36], [3.4, -0.4, 48], [2.4, 4.4, 47])), ([, y, z]) => (y < 0.6 && z > 4 ? 1 : y > 5 ? 2 : 0));
const tooth = (x: number, y: number, z: number, r: number, long: number): Solid => hull([[x - r * 0.7, y, z - r], [x + r * 0.7, y, z - r], [x + r * 0.7, y, z + r], [x - r * 0.7, y, z + r], [x - 0.5, y + long, z + r * 0.3]]);
const UPPER = both(join(tooth(7.6, 2.8, 25, 1.7, 4.4), tooth(7.2, 2.8, 32.5, 1.7, 4.4), tooth(6.8, 2.6, 39.5, 1.7, 4.6), tooth(5.6, 2.4, 47, 2.2, 9)));
const LOWER = both(join(tooth(6.8, 0.6, 22, 1.6, -4), tooth(6.4, 0.6, 29, 1.6, -4), tooth(4.4, 0.4, 43, 1.9, -7)));
const TONGUE = hull([[-3.6, 0.4, 6], [3.6, 0.4, 6], [-3.8, -1.8, 20], [3.8, -1.8, 20], [-3, -1.4, 32], [3, -1.4, 32], [0, -3, 30], [0, -2.6, 40], [0, -2.6, 16]]);
const BEARD = hull([[-2, 5.4, 34], [2, 5.4, 34], [-1.6, 4, 44], [1.6, 4, 44], [0, 17, 33]]);
const BROW = both(hull([[4.5, -19.4, 0], [15.6, -16, 0], [17, -12.6, 2], [5.6, -14.6, 21], [8.8, -11.6, 21.5], [4.2, -17.8, 12], [13, -17.2, 6]]));
const CHEEK = both(hull([onSkull(1, 2), onSkull(3, 13), [12.8, 9.6, 2], [9.6, 9, 12], [17.8, 4.5, 0.5], [13, 0, -9], [12, 9, -8]]));
const HORNS = both(limb([[8, -16, -4], [11, -26, -15], [15.5, -32, -32], [18.5, -31, -50], [18.5, -24, -63]], [0, 0.16, 0.23, 0.42, 0.49, 0.72, 1], (t) => 5.4 * (1 - t) ** 0.8 + 0.3, 6, (band) => (band === 1 || band === 3 ? 1 : 0)));
const HORNS2 = both(limb([[11, -11, -9], [16, -15, -18], [22, -14, -30]], [0, 0.5, 1], (t) => 3.4 * (1 - t) + 0.3, 5));
/** The fan behind the cheek: three spikes, each a wedge of its own. Zero is where it is hinged. */
const FAN = both(join(...([[-0.5, 25], [0.05, 30], [0.62, 24]] as const).map(([a, long]) => moved(hull([[-1.3, -4.4, 0], [1.3, -4.4, 0], [1.3, 4.4, 0], [-1.3, 4.4, 0], [0, 0, -long], [1.4, -1.4, -long * 0.42]]), mul(place(0, a * 13), turn('x', a))))));
const SPIKE = hull([[-1.4, 1, -5.4], [1.4, 1, -5.4], [2, 1, 5], [-2, 1, 5], [0, -12.5, -7]]);

interface Mood {
  /** How far the jaw is open, in radians. */
  jaw: number;
  /** 0 the eye is open, 1 closed. */
  lid: number;
  gaze: number;
  /** How far the fan behind the cheek is spread, 0..1. */
  fan: number;
  /** Light in the throat, 0..1. */
  throat: number;
}

function eye(g: Pen, e: Eye, m: M, out: 1 | -1, { lid, gaze }: Mood): void {
  const n: V = [SIDE[0] * out, SIDE[1], SIDE[2]];
  // Along the head on the page: from the temple to the nose.
  const along = unit(sub([0, 0, 1], [n[0] * n[2], n[1] * n[2], n[2] * n[2]]));
  const right: V = out > 0 ? [-along[0], -along[1], -along[2]] : along;
  const down: V = [n[1] * right[2] - n[2] * right[1], n[2] * right[0] - n[0] * right[2], n[0] * right[1] - n[1] * right[0]];
  const s = onSkull(-4.6, 11.6);
  onSide(g, e, m, [s[0] * out + n[0] * 0.1, s[1], s[2]], right, down, () => {
    // From here on the nose is at -x for the left eye, at +x for the right one.
    if (out > 0) g.scale(-1, 1);
    g.lineCap = 'round';
    if (lid > 0.88) {
      g.beginPath();
      g.moveTo(-6.4, 0.2);
      g.quadraticCurveTo(0, 5, 6, 1.6);
      g.strokeStyle = INK;
      g.lineWidth = 1.7;
      g.stroke();
      return;
    }
    const shape = (q: number): void => {
      g.beginPath();
      g.moveTo(-6.6 * q, -0.6 * q);
      g.quadraticCurveTo(-2.6 * q, -7.4 * q, 6.8 * q, -1 * q);
      g.quadraticCurveTo(5.4 * q, 4.6 * q, 0.4 * q, 4.8 * q);
      g.quadraticCurveTo(-4.6 * q, 4.4 * q, -6.6 * q, -0.6 * q);
      g.closePath();
    };
    shape(1.22);
    g.fillStyle = INK;
    g.fill();
    g.save();
    shape(1);
    g.clip();
    g.fillStyle = '#f4b81c';
    g.fillRect(-9, -9, 18, 18);
    g.fillStyle = '#ffe680';
    g.beginPath();
    g.ellipse(0, 4, 7, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1b0a14';
    g.beginPath();
    g.ellipse(0.6 + gaze * 2.4, -0.4, 1.5, 4.6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fffaf0';
    g.beginPath();
    g.ellipse(-0.9 + gaze * 2.4, -2.1, 1, 1, 0, 0, Math.PI * 2);
    g.fill();
    const top = mix(-6.5, 3.4, lid);
    g.fillStyle = SCALE(0.55, 0);
    g.fillRect(-9, -12, 18, 12 + top);
    g.fillStyle = INK;
    g.fillRect(-9, top - 0.5, 18, 1.2);
    g.restore();
  });
}

function head(g: Pen, e: Eye, m: M, mood: Mood, glow: Glow): void {
  const put = (body: Solid, of: Matter | readonly Matter[], at: M = m): void => paint(g, e, [{ body, m: at, of }], { glow });
  /** 1 when we see its left side. */
  const near = m[8]! < 0 ? 0 : 1;
  const far = 1 - near;
  const low = mul(m, place(0, 4, 0), turn('x', mood.jaw));
  const fan = (i: number): void => put(FAN[i]!, CREST, mul(m, place((i ? 1 : -1) * 12.5, -1, -8), turn('y', (i ? 1 : -1) * -(0.25 + mood.fan * 0.75)), turn('z', 0), [0.82 + mood.fan * 0.24, 0, 0, 0, 0, 0.8 + mood.fan * 0.3, 0, 0, 0, 0, 0.8 + mood.fan * 0.3, 0]));
  put(HORNS[far]!, [HORN, DUSK]);
  put(HORNS2[far]!, HORN);
  fan(far);
  // The lower jaw, and what lies in it.
  put(JAW, [SCALE, MOUTH, BELLY], low);
  put(BEARD, CREST, low);
  if (mood.jaw > 0.08) {
    // The throat: dark, or full of fire.
    const back = [[-8, 3.4, 12], [8, 3.4, 12]] as const;
    const deep = ([[7.6, 0, 12], [-7.6, 0, 12]] as const).map((p) => toWorld(mul(place(0, 4, 0), turn('x', mood.jaw)), p));
    mark(g, e, m, () => rgb(between([58, 8, 22], [255, 190, 70], mood.throat)), [...back, ...deep]);
    put(LOWER[far]!, HORN, low);
    put(TONGUE, CREST, low);
    put(UPPER[far]!, HORN);
  }
  put(SNOUT, [SCALE]);
  put(SKULL, [SCALE, SCALE2]);
  if (mood.jaw > 0.08) put(LOWER[near]!, HORN, low);
  put(UPPER[near]!, HORN);
  // Nostrils.
  for (const s of [-1, 1] as const) mark(g, e, m, () => INK, s > 0 ? [[6, -7.4, 43.5], [5.2, -7.6, 47], [6.2, -4.6, 46]] : [[-6.2, -4.6, 46], [-5.2, -7.6, 47], [-6, -7.4, 43.5]]);
  for (const s of [-1, 1] as const) if (m[8]! * SIDE[0] * s + m[10]! * SIDE[2] > 0.04) eye(g, e, m, s, mood);
  put(CHEEK[near]!, SCALE);
  put(BROW[far]!, SCALE);
  put(BROW[near]!, SCALE);
  fan(near);
  put(HORNS2[near]!, HORN);
  put(HORNS[near]!, [HORN, DUSK]);
}
const DUSK = matter([92, 60, 62], [138, 100, 84], [188, 152, 116], [222, 192, 152], [246, 228, 196]);

/* ------------------------------------------------------------ its neck */

const RINGS = 17;
const AROUND = 8;
interface Neck {
  body: Solid;
  /** The row of spikes, those in front of the neck and those behind it. */
  behind: Solid;
  before: Solid;
  plates: readonly (readonly V[])[];
}
/** `swell` says how much thicker it is at a place, and `ember` how bright it is there. */
function neck(e: Eye, way: readonly V[], swell: (t: number) => number, ember: (t: number) => number): Neck {
  const [c, s] = [Math.cos(e.tilt), Math.sin(e.tilt)];
  const ring = Array.from({ length: RINGS }, (_, i) => {
    const t = i / (RINGS - 1);
    const [at, to] = [thread(way, t), unit(sub(thread(way, t + 0.01), thread(way, t - 0.01)))];
    // Its back is turned up and a little away from us, so that we see the plates of its belly.
    const hint: V = [-0.55, -0.72, -0.42];
    const n = unit(add(hint, to, -dot(hint, to)));
    const side: V = [to[1] * n[2] - to[2] * n[1], to[2] * n[0] - to[0] * n[2], to[0] * n[1] - to[1] * n[0]];
    const r = mix(20, 10.6, t ** 0.8) * (1 + swell(t));
    return { t, at, to, n, side, r };
  });
  const body = skin(
    ring.map(({ at, n, side, r }) => Array.from({ length: AROUND }, (_, j): V => {
      const a = ((j + 0.5) / AROUND) * Math.PI * 2;
      return add(add(at, n, Math.cos(a) * r * 1.08), side, Math.sin(a) * r * 0.94);
    })),
    (band, j) => {
      if (j >= 2 && j <= 4) {
        const k = ember((band + 0.5) / (RINGS - 1));
        return k > 0.75 ? 5 : k > 0.42 ? 4 : k > 0.12 ? 3 : 2;
      }
      return (band + j) % 2;
    },
  );
  const spikes = ring.filter((_, i) => i % 2 && i < RINGS - 2).map(({ at, to, n, r }, i) => ({ near: n[2] * c - n[1] * s, body: moved(SPIKE, mul(aim(add(at, n, r * 1.0), to, n), [1, 0, 0, 0, 0, 1.35 - i * 0.04, 0, 0, 0, 0, 1.25, 0])) }));
  return {
    body,
    behind: join(...spikes.filter((q) => q.near < 0.3).map((q) => q.body)),
    before: join(...spikes.filter((q) => q.near >= 0.3).map((q) => q.body)),
    plates: ring.slice(1, -2).flatMap(({ at, n, side, r }) =>
      [3, 4, 5].flatMap((j) => {
        const on = (i: number): V => add(add(at, n, Math.cos((i / AROUND) * Math.PI * 2) * r * 1.08), side, Math.sin((i / AROUND) * Math.PI * 2) * r * 0.94);
        const out = sub(on(j), at);
        return out[2] * c - out[1] * s > 0.12 * r ? [[on(j - 0.5), on(j + 0.5)]] : [];
      }),
    ),
  };
}

/* ------------------------------------------------------------ fire */

/**
 * A ring of tongues on the plane of a plate: what the fire does when it meets something. `wx` and `wy` are half the size of what it goes
 * around, `long` is how long a tongue is, and `up` how much of its way goes up and on instead of straight outwards.
 */
function corona(g: Pen, e: Eye, m: M, wx: number, wy: number, z: number, long: number, up: number, time: number, color: string, n = 11): void {
  const seen = ([x, y]: Spot, back = 0): Spot => {
    const p = see(e, toWorld(m, [x, y, z - back]));
    return [p[0], p[1]];
  };
  const rim = (a: number): Spot => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = 0.98 / ((Math.abs(c) / wx) ** 2.6 + (Math.abs(s) / wy) ** 2.6) ** (1 / 2.6);
    return [c * r, s * r];
  };
  const go = (a: Spot, d: Spot, k: number): Spot => [a[0] + d[0] * k, a[1] + d[1] * k];
  g.beginPath();
  g.moveTo(...seen(rim(0)));
  for (let i = 0; i < n; i++) {
    const [a, b] = [rim((i / n) * Math.PI * 2), rim(((i + 1) / n) * Math.PI * 2)];
    const c: Spot = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = Math.hypot(...c);
    // Every tongue swells and sinks and swings its tip, each at its own time.
    const f = (time + chance(i, 71)) * Math.PI * 2;
    const l = long * (0.55 + chance(i, 72) * 0.6) * (0.75 + 0.25 * Math.sin(f)) * (c[1] > d * 0.35 ? 1 - up * 0.6 : 1);
    const root: Spot = [mix(c[0] / d, 0.3, up), mix(c[1] / d, -0.95, up)];
    // Its tip leans over to one side, like that of a wave.
    const swing = Math.sin(f * 0.7 + i) * 0.35 + 0.2;
    const tip: Spot = [root[0] - root[1] * swing, root[1] + root[0] * swing];
    const end = go(go(c, root, l * 0.62), tip, l * 0.4);
    const wide: Spot = [b[0] - a[0], b[1] - a[1]];
    g.bezierCurveTo(...seen(go(go(a, root, l * 0.42), wide, -0.1), l * 0.1), ...seen(go(go(end, tip, -l * 0.42), wide, -0.1), l * 0.25), ...seen(end, l * 0.35));
    g.bezierCurveTo(...seen(go(go(end, tip, -l * 0.3), wide, 0.12), l * 0.25), ...seen(go(go(b, root, l * 0.3), wide, 0.06), l * 0.1), ...seen(b));
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

/* ------------------------------------------------------------ the holder */

const cut = (y: number, w: number, d: number, c = 3): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([x, z]) => [x, y, z]);
const BASE = loft([cut(0, 34, 15), cut(-2.4, 34, 15), cut(-4.4, 31.5, 12.5)]);
const POST = loft([cut(-4, 3.4, 3, 0.8), cut(-22, 2.6, 2, 0.7), cut(-24, 1.8, 1.3, 0.5)]);
const HOOK = loft([cut(-4, 3.6, 2.6, 0.9), cut(-10.5, 3.4, 2.2, 0.8), cut(-12.5, 2.4, 1.4, 0.6)]);

/** The bare sheet as it was brought here, and with the first black of the fire on it. */
const BARE: readonly Rgb[] = [[52, 42, 58], [92, 80, 96], [136, 124, 138], [184, 172, 178], [250, 240, 232]];
const SCORCHED: readonly Rgb[] = [[24, 13, 21], [46, 34, 45], [76, 61, 74], [112, 94, 106], [206, 186, 184]];
const DEEP = 90;
const raw = (k: number): Matter => {
  const hot = hotMatter(k);
  // Up to a dull red it is still metal that is lit from inside. Its dents are shallow, so the light has to tell more of them.
  const cold = matter(...BARE.map((c, i) => between(c, SCORCHED[i]!, k / 0.3)));
  return k > 0.3 ? hot : (shade, warm) => cold(0.5 + (shade - 0.62) * 1.9, warm + k * 1.5);
};
const deg = Math.PI / 180;

export const dragon: Forge = {
  ms: 4700,
  still: 0.44,
  cues: [
    [0.04, 'swish'],
    [0.2, 'hiss'],
    [0.315, 'roar'],
    [0.33, 'fire'],
    [0.46, 'fire'],
    [0.695, 'hiss'],
    [0.81, 'swish'],
    [0.915, 'ding'],
  ],
  draw(s) {
    const { g, p, w, calm } = s;
    const st = standOf(s, { side: 108, up: 150, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(0.6, 66 / W, 62 / H);
    const cold = glide(span(p, 0.69, 0.83));
    const go = glide(span(p, 0.775, 0.915));
    if (go >= 1) return finish(s, 0.6, cold);
    const half = w / 2 / e.u;

    /* The plate in its holder. */
    const { sunk, open } = trapdoor(p, 0.09, 0.785, 0.865);
    const spin = -26 * deg;
    const HOLD: V = [62, 0, -4];
    const heatK = track(p, [0.335, 0], [0.42, 0.5], [0.5, 0.92], [0.56, 1], [0.61, 0.9], [0.69, 0.74], [0.8, 0.6]);
    const seen = glide(span(p, 0.44, 0.565));
    // In the fire the blank gives up its dents and its thickness.
    const melt = glide(span(p, 0.37, 0.5));
    const lean = 0.07;
    const from = { at: [HOLD[0], -5.4 - (H * k) / 2 + (go > 0 ? 0 : sunk * DEEP), HOLD[2] + 0.5] as V, lean, k };
    const home = homeward(st, from, go, 7);
    const [cx, cy, cz] = [home[3]!, home[7]!, home[11]!];
    const sheet = mul(place(cx, cy, cz), turn('y', spin * (1 - go)), place(-cx, -cy, -cz), home);
    const fire = easeOut(span(p, 0.322, 0.36)) * (1 - glide(span(p, 0.54, 0.6)));
    const lit = Math.max(fire, heatK * 0.55 * (1 - cold));
    const glow: Glow = { at: [mix(HOLD[0] - 26 - fire * 20, cx, go), cy - 6, cz + 24], reach: mix(85, 135, fire), k: Math.min(1, lit * 1.05) };

    /* The dragon. The body acts first, the head follows. */
    const away = half + 34;
    const come = (q: number): number => track(q, [0.015, 1], [0.13, -0.035, easeOut], [0.175, 0], [0.785, 0], [0.805, -0.03], [0.905, 1.05, (z) => z ** 2.2]);
    const back = track(p, [0.19, 0], [0.29, 1], [0.312, 1.06], [0.337, -0.28, easeOut], [0.4, -0.16], [0.54, -0.16], [0.6, 0.12], [0.655, -0.12], [0.685, 0.2], [0.71, -0.3, easeOut], [0.77, -0.24], [0.8, 0.1]);
    const sway = Math.sin(p * 17) * (1 - fire * 0.5);
    const J: V = [-52 - back * 17 - come(p) * away, -83 - back * 9 + sway * 1.2 + come(p) * 26, 2 - back * 8 + come(p) * 14];
    const nod = track(p, [0, 0.1], [0.12, 0.42], [0.15, 0.36], [0.165, 0.46], [0.18, 0.36], [0.195, 0.38], [0.29, -0.1], [0.312, -0.13], [0.337, 0.44, easeOut], [0.44, 0.36], [0.54, 0.42], [0.6, 0.26], [0.65, 0.4], [0.685, 0.24], [0.71, 0.42, easeOut], [0.765, 0.4], [0.785, 0.1], [0.81, 0.3], [0.88, 0.05]);
    const jaw = track(p, [0.18, 0.03], [0.29, 0.34], [0.312, 0.4], [0.335, 0.74, easeOut], [0.54, 0.62], [0.59, 0.02], [0.65, 0.02], [0.685, 0.16], [0.71, 0.24], [0.765, 0.2], [0.785, 0.02]);
    const yaw = track(p, [0, 72], [0.13, 58], [0.29, 54], [0.337, 64, easeOut], [0.45, 60], [0.54, 64], [0.6, 48], [0.65, 60], [0.77, 62], [0.79, 40], [0.86, 30]);
    const roll = track(p, [0.13, 0], [0.16, 0.13], [0.19, 0], [0.59, 0], [0.62, -0.12], [0.66, 0], [0.77, 0], [0.79, 0.1]);
    const K = 0.92;
    const skull = mul(place(...J), turn('y', yaw * deg), turn('x', nod), turn('z', roll), [K, 0, 0, 0, 0, K, 0, 0, 0, 0, K, 0]);
    const bend = (at: V, i: number): V => {
      // Those further from the head come and go a little earlier.
      const q = come(p + (6 - i) * 0.004);
      const f = back * [0, 0.05, 0.3, 0.62, 0.9][i]!;
      return [at[0] - f * 15 - q * away, at[1] - f * 6 + Math.sin(p * 17 - (6 - i) * 0.8) * 1.6, at[2] - f * 5 + Math.sin(p * 11 - i * 0.9) * 2.4];
    };
    const way: V[] = [[-half - 46, -14, -40], bend([-138, -17, -8], 1), bend([-105, -38, 18], 2), bend([-95, -74, 10], 3), bend([-79, -99, -6], 4), toWorld(skull, [0, -3, -26]), toWorld(skull, [0, -2, -7])];
    // The fire is on its way up: one part of the neck after another swells and shines.
    const ember = track(p, [0.2, 0.05], [0.315, 1.05, (z) => z]);
    const bulge = Math.sin(Math.PI * span(p, 0.195, 0.33));
    const swell = (t: number): number => 0.3 * bulge * Math.exp(-(((t - ember) / 0.13) ** 2)) + 0.05 * Math.max(0, back) * (1 - t);
    const N = neck(e, way, swell, (t) => Math.max(bulge * 1.15 * Math.exp(-(((t - ember) / 0.13) ** 2)), fire * 0.9 * t ** 5));
    const mood: Mood = {
      jaw,
      lid: track(p, [0, 0.25], [0.135, 0.2], [0.15, 1], [0.165, 0.1], [0.29, 0], [0.33, 0.42], [0.54, 0.48], [0.59, 0.95], [0.63, 0.95], [0.65, 0.2], [0.7, 0.5], [0.765, 0.45], [0.785, 1], [0.84, 1], [0.86, 0.4]),
      gaze: track(p, [0, 0.4], [0.17, 0.5], [0.6, 0.4]),
      fan: track(p, [0.1, 0.1], [0.14, 0.45], [0.19, 0.2], [0.29, 1], [0.34, 0.45, easeOut], [0.55, 0.65], [0.61, 0.15], [0.69, 0.4], [0.74, 0.2], [0.79, 0.5]),
      throat: Math.max(fire, span(p, 0.28, 0.32) * (1 - span(p, 0.33, 0.35))),
    };
    const beast = (): void => {
      if (come(p) > 0.99) return;
      // Only what is over the table: beside it there is nothing a shadow could lie on, so there it shrinks to nothing.
      const over = (at: V): number => Math.max(0.02, span(at[0], -122, -84));
      const blob = (i: number): Solid => moved(BLOB, mul(place(...way[i]!), size(over(way[i]!)), [28, 0, 0, 0, 0, 24, 0, 0, 0, 0, 24, 0]));
      const nose = moved(BLOB, mul(skull, place(0, 0, 22), size(over([skull[3]!, 0, 0])), [24, 0, 0, 0, 0, 22, 0, 0, 0, 0, 62, 0]));
      shadow(g, e, [join(blob(1), blob(2)), join(blob(2), blob(3)), join(blob(3), blob(4)), join(blob(4), nose)].map((body) => ({ body, of: SCALE })), { alpha: 0.34 });
      paint(g, e, [{ body: N.behind, of: CREST }, { body: N.body, of: HIDE }], { glow });
      g.lineCap = 'round';
      for (const plate of N.plates) line(g, e, STILL, plate, 0.9, 'rgb(74 34 40 / .7)');
      if (N.before.faces.length) paint(g, e, [{ body: N.before, of: CREST }], { glow });
      head(g, e, skull, mood, glow);
    };

    /* The stream of fire. */
    const mouth = toWorld(skull, [0, 4 + jaw * 12, 27]);
    const hit = toWorld(sheet, [-W * 0.12, 0, 6 / k]);
    const view: V = [0, -Math.sin(e.tilt), Math.cos(e.tilt)];
    const time = p * (calm ? 13 : 21);
    const tail = glide(span(p, 0.535, 0.6)) * 0.75;
    const stream = (to: V, more: number, deep: number, from2 = tail): Stream => {
      const d = sub(to, mouth);
      const side = unit([d[1] * view[2] - d[2] * view[1], d[2] * view[0] - d[0] * view[2], d[0] * view[1] - d[1] * view[0]]);
      return (q, off) => {
        const z = mix(from2, more, q);
        const wave = (Math.sin(z * 5 - time * 1.1) * 2.6 - Math.sin(z * Math.PI * 0.9) * 3) * z;
        const at = see(e, add(add(add(mouth, d, z), side, off + wave), view, deep * z));
        return [at[0], at[1]];
      };
    };
    const reach = easeOut(span(p, 0.322, 0.385));
    const thick = fire * mix(0.6, 1, reach);
    const wide = (end: number) => (q: number): number => (4.6 + (end - 4.6) * clamp01(mix(tail, reach, q) * 1.1) ** 0.8) * thick * (tail ? Math.min(1, q * 3 + 0.2) : 1);

    if (go > 0) beast();
    const rim = rectOn(mul(place(...HOLD), turn('y', spin)), 36, 17);
    hollow(g, e, rim, open);
    if (sunk < 1) {
      const root = mul(place(HOLD[0], sunk * DEEP, HOLD[2]), turn('y', spin));
      const x = Math.min(19, W * k * 0.3);
      const base = { body: BASE, m: root, of: IRON };
      g.save();
      if (open > 0) brink(g, e, rim);
      shadow(g, e, [base], { alpha: 0.42 * (1 - Math.min(1, sunk * 3)) });
      if (go < 0.4 && (go > 0 || sunk === 0)) shadow(g, e, [{ body: SHEET, m: mul(sheet, [W, 0, 0, 0, 0, H, 0, 0, 0, 0, 4, 0]), of: IRON }], { alpha: 0.32 * (1 - go / 0.4) });
      halo(g, e, [HOLD[0], cy, HOLD[2]], 92, 80, 0.36 * lit * (1 - go));
      halo(g, e, [16, 0, 6], 92, 30, 0.5 * fire);
      if (thick > 0.02) {
        // Behind the plate: what of the fire has gone past it.
        const [wx, wy, long] = [W / 2 + 2 / k, H / 2 + 2 / k, (thick * reach ** 3 * 44) / k];
        [1, 0.7, 0.42].forEach((q, i) => corona(g, e, sheet, wx, wy, (i - 5) / k, long * q, 0.62, time * 0.3 + i * 0.1, FIRE[i]!));
      }
      paint(g, e, [base, { body: POST, m: mul(root, place(-x, 0, -6)), of: IRON }, { body: POST, m: mul(root, place(x, 0, -6)), of: IRON }], { glow });
      if (go <= 0) {
        if (seen < 1) paint(g, e, [{ body: lump(mix(7, 4, melt), 0.62 * (1 - melt), 8, 0.03), m: mul(sheet, [W, 0, 0, 0, 0, H, 0, 0, 0, 0, 1 / k, 0]), of: raw(heatK) }], { glow });
        if (seen > 0) {
          g.save();
          g.globalAlpha *= seen;
          slab(s, e, sheet, W, H, { thick: seen < 1 ? 0 : 4 / k, hot: heatK * 0.98, cold, glow });
          g.restore();
        }
        paint(g, e, [{ body: HOOK, m: mul(root, place(-x, 0, 5)), of: IRON }, { body: HOOK, m: mul(root, place(x, 0, 5)), of: IRON }], { glow });
      }
      g.restore();
    }
    if (go > 0) landing(s, e, sheet, W, H, { thick: mix(4, 2, go) / k ** (1 - go), hot: heatK, cold, glow }, go);
    else beast();

    if (thick > 0.02) {
      // Before the plate: the stream itself, it ends where it meets the iron.
      g.save();
      // On the iron it spreads to all sides.
      const splash = mul(sheet, place(-W * 0.1, 0, 0));
      const burst2 = (thick * glide(span(reach, 0.75, 1))) / k;
      if (burst2 > 0) [1, 0.72, 0.46].forEach((q, i) => corona(g, e, splash, 15 * q * burst2, 16 * q * burst2, (i + 1) / k, 24 * q * burst2, 0.22, time * 0.36 + i * 0.17, FIRE[i + 1]!, 9));
      flame(g, stream(hit, reach * 1.04, 2), { wide: wide(19), tongues: 4, time: time + 0.5, out: 0.5, lean: 0.17 }, FIRE[1], 1);
      flame(g, stream(hit, reach, 5), { wide: wide(15), tongues: 3, time: time + 0.3, out: 0.42, lean: 0.16 }, FIRE[2], 1);
      flame(g, stream(hit, reach * 0.86, 8), { wide: wide(11), tongues: 3, time: time + 0.75, out: 0.36, lean: 0.14 }, FIRE[3], 0.95);
      flame(g, stream(hit, reach * 0.7, 11), { wide: wide(7), tongues: 2, time: time + 0.1, out: 0.26, lean: 0.12 }, FIRE[4], 0.8);
      g.restore();
    }
    // Two rings of smoke from the nose when the fire is over.
    const smoke: Puff[] = [];
    for (let i = 0; i < (calm ? 3 : 5); i++) {
      const q = span(p, 0.59 + i * 0.012, 0.71 + i * 0.012);
      if (q > 0 && q < 1) smoke.push([add(toWorld(skull, [0, -8, 50]), [6 * q + Math.sin(q * 5 + i) * 3, -34 * easeOut(q), 4 + i * 2]), 7 * Math.sin(Math.PI * Math.min(1, q * 0.9 + 0.1)) * (0.6 + chance(i, 91) * 0.5)]);
    }
    cloud(g, e, smoke, { alpha: 0.85 });
    // One more breath, and this one is cold.
    const blow = span(p, 0.695, 0.735) * (1 - span(p, 0.75, 0.79));
    if (blow > 0) {
      const cool = (more: number): Stream => stream(hit, more * easeOut(span(p, 0.695, 0.74)), 6, 0.3 + 0.4 * span(p, 0.745, 0.79));
      g.save();
      g.globalAlpha *= 0.5 * blow;
      flame(g, cool(1.1), { wide: (q) => 3 + q * 17, tongues: 4, time: p * 24, out: 0.24, lean: 0.14 }, '#cfe3ea');
      flame(g, cool(1), { wide: (q) => 2 + q * 9, tongues: 3, time: p * 24 + 0.4, out: 0.24, lean: 0.14 }, '#f4fbff');
      g.restore();
    }
    const steam: Puff[] = [];
    for (let i = 0; i < (calm ? 4 : 7); i++) {
      const q = span(p, 0.705 + i * 0.009, 0.86 + i * 0.006);
      if (q > 0 && q < 1) steam.push(...puff(add(toWorld(sheet, [(chance(i, 121) - 0.5) * W * 0.8, -H * (0.1 + chance(i, 124) * 0.35), 0]), [(4 + chance(i, 125) * 10) * q, -(22 + chance(i, 126) * 30) * easeOut(q), 6 + i * 2]), 9 * Math.sin(Math.PI * Math.min(1, q * 0.88 + 0.12)) * (0.55 + chance(i, 122) * 0.6), i + 5));
    }
    cloud(g, e, steam, { warm: 0.3 * (1 - cold), alpha: 0.9 });
  },
};
const SHEET = block(1, 1, 1);
const BLOB = hull(twins([0, -0.5, 0], [0.5, 0, 0], [0, 0.5, 0], [0, 0, 0.5], [0, 0, -0.5], [0.36, 0, 0.36], [0.36, 0, -0.36]));
