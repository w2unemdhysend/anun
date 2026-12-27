import { chance, clamp01, easeIn, easeOut, lay, mix, span, type Forge } from '../kit';
import { between, drop, glide, halo, homeward, rgb, rise, ringing, slab, spray, standOf, track, type Rgb } from '../props';
import { loft, mul, onSide, paint, place, see, shadow, size, spot, toWorld, turn, type Eye, type Glow, type M, type Matter, type Part, type Solid, type V } from '../solid';
import type { Pen } from '../../letters';

/** A stone comes up through the table. Its signs wake one after another, the light in them is too much for it, and it bursts. */
type Flat = readonly [number, number];
/** Stone that throws back the light of the signs instead of the light of a fire. */
const lunar = (...stops: readonly Rgb[]): Matter => (shade, light) => {
  const v = clamp01(shade) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(v));
  const c = between(stops[i]!, stops[i + 1]!, v - i);
  const l = clamp01(light) * (0.4 + shade * 0.6);
  return rgb([c[0] - 16 * l, c[1] + 104 * l, c[2] + 88 * l]);
};
const ROCK = lunar([34, 29, 48], [58, 52, 76], [92, 86, 110], [134, 128, 148], [206, 200, 210]);
/** Where it has just broken it is lighter and a little warmer. */
const FRESH = lunar([48, 40, 60], [80, 70, 92], [122, 110, 128], [164, 152, 164], [222, 214, 218]);
const GLOW: Rgb = [70, 236, 214];

/* ------------------------------------------------------------ the stone and its pieces, 100 by 100 units, 30 thick */

const T = 30;
/** The corners: twelve and more around, five around the middle. */
const AT = {
  a0: [-43, -50], a1: [-15, -48], a2: [17, -51], a3: [37, -47], a4: [47, -37], a5: [48, -13], a6: [50, 20], a7: [51, 50], a8: [19, 50], a9: [-17, 50], a10: [-51, 50], a11: [-50, 21], a12: [-47.5, -11], a13: [-49, -39],
  b0: [-18, -15], b1: [11, -19], b2: [21, 3], b3: [8, 19], b4: [-16, 16],
} as const satisfies Record<string, Flat>;
type Corner = keyof typeof AT;
const PIECES: readonly (readonly Corner[])[] = [
  ['a0', 'a1', 'b0', 'a12', 'a13'],
  ['a1', 'a2', 'b1', 'b0'],
  ['a2', 'a3', 'a4', 'a5', 'b2', 'b1'],
  ['b2', 'a5', 'a6', 'b3'],
  ['b3', 'a6', 'a7', 'a8'],
  ['b4', 'b3', 'a8', 'a9'],
  ['a11', 'b4', 'a9', 'a10'],
  ['a12', 'b0', 'b4', 'a11'],
  ['b0', 'b1', 'b2', 'b3', 'b4'],
];
const hash = (c: Corner): number => AT[c][0] * 1.7 + AT[c][1] * 3.1;
/** No crack is straight: half way it is off to one side, the same one for both pieces. */
const between2 = (a: Corner, b: Corner): Flat => {
  const [p, q] = hash(a) < hash(b) ? [AT[a], AT[b]] : [AT[b], AT[a]];
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const off = (chance(hash(a) + hash(b), 3) - 0.5) * (a[0] === 'a' && b[0] === 'a' ? 3 : 0.22 * long);
  const k = 0.42 + chance(hash(a) * hash(b), 5) * 0.16;
  return [mix(p[0], q[0], k) - ((q[1] - p[1]) / long) * off, mix(p[1], q[1], k) + ((q[0] - p[0]) / long) * off];
};
/** A piece of stone with its front at T / 2. Every corner is chipped off as far as `chip` says. */
function hewn(at: readonly Flat[], chip: (i: number) => number, mats: readonly number[]): { body: Solid; mid: Flat } {
  const mid: Flat = [at.reduce((v, p) => v + p[0], 0) / at.length, at.reduce((v, p) => v + p[1], 0) / at.length];
  const ring = (z: (i: number) => number, by: number): V[] =>
    at.map((p, i) => {
      const [x, y] = [p[0] - mid[0], p[1] - mid[1]];
      const k = 1 - (chip(i) * by) / (Math.hypot(x, y) || 1);
      return [x * k, y * k, z(i)];
    });
  return { mid, body: loft([ring(() => -T / 2, 1), ring((i) => chip(i) * 0.8 - T / 2, 0), ring((i) => T / 2 - chip(i) * 0.75, 0), ring(() => T / 2, 1)], { mats }) };
}
const round = (names: readonly Corner[]): { at: Flat; outer: boolean }[] =>
  names.flatMap((n, i) => {
    const next = names[(i + 1) % names.length]!;
    return [{ at: AT[n] as Flat, outer: n[0] === 'a' }, { at: between2(n, next), outer: n[0] === 'a' && next[0] === 'a' }];
  });
const SLAB = ((): Solid => {
  const at = round(Object.keys(AT).filter((n) => n[0] === 'a') as Corner[]).map((q) => q.at);
  const { body, mid } = hewn(at, (i) => 2 + chance(i, 8) * 4.4, [0]);
  return { ...body, points: body.points.map(([x, y, z]): V => [x + mid[0], y + mid[1], z]) };
})();
const SHARDS = PIECES.map((names, k) => {
  const at = round(names);
  return hewn(at.map((q) => q.at), (i) => (at[i]!.outer ? 2 + chance(i + k, 8) * 3 : 1.1), [0, 1, 1, 1, 0]);
});
/** The way the cracks take: first around the middle, then out to the edge. */
const CRACKS = ([['b0', 'b1', 0.47], ['b2', 'b1', 0.485], ['b2', 'b3', 0.5], ['b4', 'b3', 0.49], ['b0', 'b4', 0.48], ['b1', 'a2', 0.53], ['b0', 'a1', 0.545], ['b3', 'a8', 0.54], ['b2', 'a5', 0.555], ['b4', 'a11', 0.55], ['b0', 'a12', 0.565], ['b3', 'a6', 0.57], ['b4', 'a9', 0.58]] as const).map(([a, b, at]) => {
  const front = [AT[a] as Flat, between2(a, b), AT[b] as Flat].map(([x, y], i): V => (i === 2 && b[0] === 'a' ? [x * 0.94, y * 0.94, T / 2] : [x, y, T / 2]));
  // Those that reach the upper edge or the right one go on over it and through the whole thickness: there it is seen.
  return { at, way: b === 'a1' || b === 'a2' || b === 'a5' || b === 'a6' ? [...front, [AT[b][0], AT[b][1], T / 2 - 4] as V, [AT[b][0], AT[b][1], 4 - T / 2] as V] : front };
});

/** A boulder, one unit in radius. */
const boulder = (seed: number): Solid =>
  loft([[0.62, -0.78], [1, -0.2], [0.94, 0.34], [0.6, 0.72]].map(([r, y], j) => Array.from({ length: 7 }, (_, i): V => ((a, q) => [Math.cos(a) * q, y! + chance(i * 3 + j, seed) * 0.16, Math.sin(a) * q])(((i + chance(i, seed) * 0.5) / 7) * Math.PI * 2, r! * (0.8 + chance(i + j * 7, seed) * 0.36)))));
const BOULDERS = [1, 2, 3].map(boulder);

/* ------------------------------------------------------------ the signs */

/** Nobody can read them: strokes in a box from -1 to 1, and dots. None of them is a letter anywhere. */
interface Sign {
  lines: readonly (readonly Flat[])[];
  dots?: readonly Flat[];
}
const SIGNS: readonly Sign[] = [
  { lines: [[[-0.8, -0.9], [-0.8, 0.15], [0, 0.9], [0.8, 0.15], [0.8, -0.35]]], dots: [[0, -0.25]] },
  { lines: [[[-1, 0.15], [-0.5, -0.6], [0, 0.15], [0.5, -0.6], [1, 0.15]], [[-0.6, 0.85], [0.6, 0.85]]] },
  { lines: [[[0.9, 0.9], [-0.85, 0.9], [-0.85, -0.85], [0.8, -0.85], [0.8, 0.3], [-0.1, 0.3], [-0.1, -0.25]]] },
  { lines: [[[-0.9, -0.35], [-0.9, 0.9], [0.35, 0.9]], [[-0.35, -0.9], [0.9, -0.9], [0.9, 0.35]]], dots: [[0, 0]] },
  { lines: [[[-0.55, -0.95], [0.55, -0.95], [0.95, -0.3], [0.55, 0.35], [-0.55, 0.35], [-0.95, -0.3], [-0.55, -0.95], [0, -0.95]], [[0, 0.35], [0, 1]]] },
  { lines: [[[-0.8, -0.9], [-0.8, 0.05], [0.8, 0.05], [0.8, -0.9]], [[0, 0.05], [0, 0.95]]], dots: [[0, -0.65]] },
  { lines: [[[0.8, -0.85], [-0.8, -0.85], [-0.8, 0.85], [0.8, 0.85], [0.8, 0]]], dots: [[0, 0]] },
  { lines: [[[-0.95, -0.05], [0, -0.85], [0.95, -0.05]], [[-0.95, 0.85], [0.95, 0.85]]], dots: [[0, 0.3]] },
  { lines: [[[-1.1, 0], [0, -0.9], [1.1, 0], [0, 0.9], [-1.1, 0]]], dots: [[0, 0]] },
];
/** Where each of them stands on the stone. Every piece has its own. */
const SEATS: readonly Flat[] = [[-32, -31], [0, -34], [31, -30], [34, 3], [33, 35], [0, 35], [-34, 35], [-34, 2], [0, 0]];
/** They wake one after another, the one in the middle last. */
const wakes = (i: number): number => 0.155 + i * 0.033 + (i === 8 ? 0.02 : 0);
/** Cut into the front of `m`: a dark groove whose lower wall catches the light, then the light that rises in it. */
function sign(g: Pen, e: Eye, m: M, at: V, i: number, r: number, lit: number, flare: number): void {
  const [a, b, c] = [spot(e, m, at), spot(e, m, [at[0] + 1, at[1], at[2]]), spot(e, m, [at[0], at[1] + 1, at[2]])];
  if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 0) return;
  const { lines, dots = [] } = SIGNS[i]!;
  const stroke = (color: string, wide: number, off = 0, alpha = 1): void => {
    g.globalAlpha *= alpha;
    g.beginPath();
    for (const line of lines) line.forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](x * r + off, y * r + off));
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = wide;
    g.stroke();
    g.beginPath();
    for (const [x, y] of dots) {
      const q = wide * 0.72;
      g.moveTo(x * r + off, y * r + off - q);
      for (const [dx, dy] of [[q, 0], [0, q], [-q, 0]] as const) g.lineTo(x * r + off + dx, y * r + off + dy);
      g.closePath();
    }
    g.fill();
    g.globalAlpha /= alpha;
  };
  onSide(g, e, m, at, [1, 0, 0], [0, 1, 0], () => {
    g.lineJoin = 'miter';
    g.lineCap = 'butt';
    stroke('#a39db0', r * 0.36, r * 0.085);
    stroke('#1d1629', r * 0.36);
    if (lit <= 0) return;
    stroke('#22b8a8', r * (0.9 + flare * 0.5), 0, 0.24 * lit);
    stroke('#2fd8c4', r * 0.3, 0, lit);
    stroke('#d6fff4', r * (0.1 + flare * 0.1), 0, lit);
  });
}

const BURST = 0.675;
/** The stone stands a little behind the middle, so that there is table in front of it. */
const BACK = -8;
/** Where each piece comes down, how high it flies, and when it is there (0..1 of the time that is left). The last one flies past us. */
const THROWS: readonly (readonly [x: number, z: number, high: number, at: number])[] = [[-66, -50, 40, 0.6], [46, -62, 48, 0.66], [112, 150, 30, 0.74], [96, -14, 22, 0.5], [66, 52, 12, 0.36], [8, 60, 9, 0.33], [-72, 50, 12, 0.36], [-98, -4, 22, 0.52], [-96, 200, 26, 0.7]];

export const runes: Forge = {
  ms: 4750,
  still: 0.42,
  cues: [[0.02, 'fall'], [0.125, 'stamp'], [0.16, 'magic'], [0.26, 'magic'], [0.36, 'magic'], [0.44, 'magic'], [0.48, 'zap'], [0.6, 'latch'], [BURST, 'boom'], [0.93, 'ding']],
  draw(s) {
    const { g, p, calm } = s;
    const go = glide(span(p, 0.775, 0.935));
    if (go === 1) return lay(s);
    const st = standOf(s, { side: 104, up: 146, down: 24 });
    const { e, W, H } = st;
    const k = Math.min(1, 126 / W, 88 / H);
    const [sw, sh] = [W * k + 15, H * k + 15];
    const whole = p < BURST;

    // It pushes itself up in three heaves, heavy, and drops the last bit back into its hole.
    const deep = track(p, [0, sh + 16], [0.045, sh * 0.62, easeOut], [0.05, sh * 0.62], [0.085, sh * 0.22], [0.09, sh * 0.22], [0.118, -3, glide], [0.128, 0, drop]);
    const humming = calm ? 0 : Math.sin(p * 1100) * (0.5 * span(p, 0.5, BURST) * (whole ? 1 : 0) + 0.7 * (1 - span(p, 0.1, 0.13)));
    const yaw = track(p, [0, -0.62], [BURST, -0.4], [0.78, -0.3]);
    const root = mul(place(humming, 0, BACK), turn('y', yaw));
    const stone = mul(root, place(0, deep - sh / 2, 0), size(sw / 100, sh / 100, 1));
    const lit = SIGNS.map((_, i) => easeOut(span(p, wakes(i), wakes(i) + 0.05)));
    const flare = SIGNS.map((_, i) => (calm ? 0.4 : 1) * (Math.sin(span(p, wakes(i), wakes(i) + 0.09) * Math.PI) + 0.7 * Math.sin(span(p, 0.445, 0.5) * Math.PI) + 0.8 * easeIn(span(p, 0.58, BURST))));
    const all = lit.reduce((a, b) => a + b, 0) / lit.length;
    const shine = (all * 0.62 + 0.38 * span(p, 0.5, BURST)) * (1 - glide(span(p, BURST, 0.9)));
    const glow: Glow = { at: [8, -sh * 0.5, 62], reach: 170, k: shine * 0.85 };

    /* ---------------------------------------- on the table */
    halo(g, e, [-6, 0, 44], 122, 58, 0.62 * shine, GLOW);
    const risen = 1 - deep / (sh + 16);
    if (whole) shadow(g, e, [{ body: SLAB, m: stone, of: ROCK }], { alpha: 0.44 * risen });

    // What it has broken out of the table lies around its foot. Afterwards it sinks back.
    const gone = easeIn(span(p, 0.83, 0.915));
    const rubble = Array.from({ length: 11 }, (_, i): Part & { z: number } => {
      const a = ((i + chance(i, 21) * 0.7) / 11) * Math.PI * 2;
      const out = easeOut(span(p, 0.005 + chance(i, 22) * 0.05, 0.1 + chance(i, 22) * 0.04));
      const r = (3 + chance(i, 23) * 4.6) * (1 - gone);
      const [x, z] = [Math.cos(a) * (sw / 2 + 3 + chance(i, 24) * 11), Math.sin(a) * (T / 2 + 4 + chance(i, 25) * 9)];
      const jump = Math.sin(clamp01(out) * Math.PI) * (6 + chance(i, 26) * 12) + (whole ? 0 : Math.abs(ringing(span(p, BURST, BURST + 0.08), 1)) * 9);
      const m = mul(root, place(x * mix(0.8, 1, out), r * 0.5 - jump + (1 - clamp01(out * 3)) * 14, z * mix(0.6, 1, out)), turn('y', i * 1.3), turn('z', out * 2 + i), size(Math.max(0.01, r)));
      return { body: BOULDERS[i % 3]!, m, of: ROCK, z };
    }).filter(() => gone < 0.98);
    // And crumbs run down its front as it rises.
    const crumbs = Array.from({ length: calm ? 5 : 10 }, (_, i): Part | null => {
      const from = 0.03 + (i / 10) * 0.085;
      const q = span(p, from, from + 0.1);
      if (q <= 0 || q >= 1) return null;
      const high = sh * (0.35 + chance(i, 31) * 0.5) * (1 - deep / sh);
      const y = -high * (1 - q * q * 1.9);
      const r = (1 + chance(i, 32) * 1.7) * (1 - drop(span(q, 0.7, 1)));
      return { body: BOULDERS[i % 3]!, m: mul(root, place((chance(i, 33) - 0.5) * sw * 0.9, y > -r ? -r - Math.sin(span(q, 0.72, 1) * Math.PI) * 5 : y, T / 2 + 3 + q * (8 + chance(i, 34) * 14)), turn('z', q * 9 * (chance(i, 35) - 0.5)), turn('x', q * 6), size(Math.max(0.01, r))), of: FRESH };
    }).filter((c) => c !== null);
    shadow(g, e, [...rubble, ...crumbs], { alpha: 0.34 });
    paint(g, e, rubble.filter((r) => r.z < 0), { glow, ink: 0.9, sort: true });

    /* ---------------------------------------- the pieces, when there are any */
    const q = span(p, BURST, 0.94);
    const pieces = (whole || q === 1 ? [] : SHARDS).map(({ body, mid }, i) => {
      // Thrown out hard, held by the air for a moment, and then down with all their weight.
      const [x, z, high, at] = THROWS[i]!;
      const t = span(q, 0, at);
      const fly = t + 0.1 * Math.sin(t * Math.PI * 2);
      const past = z > 100;
      const half = 11 + (Math.abs(mid[0]) > 40 ? 0 : 3);
      const from: V = [(mid[0] * sw) / 100, -sh / 2 + (mid[1] * sh) / 100, 0];
      const jump = past ? 0 : Math.abs(ringing(span(q, at, at + 0.22), 1)) * high * 0.32;
      const roll = past ? 0 : rise(span(q, at, at + 0.25)) * 5;
      const to: V = [Math.sign(x) * (Math.max(Math.abs(x), Math.abs(x) < 50 ? 0 : sw / 2 + 12) + roll), past ? 70 : -half, z + roll];
      const spin = (n: number): number => (chance(i, n) - 0.5) * (calm ? 2 : 4.4) * (fly + roll * 0.02);
      // In the end the table takes them back.
      const gone = past ? 0 : drop(span(q, (i < 2 ? 0.69 : 0.6) + (i % 3) * 0.025, (i < 2 ? 0.86 : 0.8) + (i % 3) * 0.03));
      const free = mul(root, place(mix(from[0], to[0], fly), mix(from[1], to[1], fly) - 4 * high * fly * (1 - fly) - jump + gone * 36, mix(from[2], to[2], fly)), turn('x', spin(43)), turn('y', spin(44)), turn('z', spin(45) * 0.6));
      return { body, i, mid, free, gone, back: z < -30, past, line: gone > 0 ? see(e, toWorld(root, [to[0], 0, to[2] + 14]))[1] : null, near: see(e, toWorld(free, [0, 0, 0]))[2] };
    }).sort((a, b) => a.near - b.near);
    const solid = (f: (typeof pieces)[number]): Part => ({ body: f.body, m: mul(f.free, size(sw / 100, sh / 100, 1)), of: [ROCK, FRESH] });
    const fling = (back: boolean): void => {
      for (const f of pieces) {
        if (f.back !== back || f.gone === 1) continue;
        g.save();
        if (f.line !== null) {
          g.beginPath();
          g.rect(0, 0, s.w, f.line);
          g.clip();
        }
        paint(g, e, [solid(f)], { glow: { ...glow, at: [0, -sh / 2, 8], k: 1.1 * (1 - span(q, 0, 0.6)) } });
        const [x, y] = SEATS[f.i]!;
        sign(g, e, f.free, [((x - f.mid[0]) * sw) / 100, ((y - f.mid[1]) * sh) / 100, T / 2 + 0.05], f.i, f.i === 8 ? 8.4 : 7, 1 - span(q, 0.15, 0.6), 0);
        g.restore();
      }
    };
    for (const f of pieces) if (!f.past) shadow(g, e, [solid(f)], { alpha: 0.36 * (1 - f.gone) * easeOut(span(q, 0, 0.12)) });

    /* ---------------------------------------- the picture that was in it */
    if (!whole) {
      // Light between the pieces, as long as it is stronger than the air.
      const ray = span(p, BURST, BURST + 0.085);
      if (!calm && ray < 1) {
        const [cx, cy, , unit] = see(e, [0, -sh / 2, 0]);
        const reach = (sw + sh) * 0.72 * unit;
        const f = g.createRadialGradient(cx, cy, 0, cx, cy, reach);
        f.addColorStop(0, rgb([170, 255, 238], 0.6 * (1 - ray)));
        f.addColorStop(0.55, rgb([120, 250, 230], 0.32 * (1 - ray)));
        f.addColorStop(1, rgb([90, 240, 220], 0));
        g.beginPath();
        for (let i = 0; i < 11; i++) {
          const a = ((i + chance(i, 51) * 0.6) / 11) * Math.PI * 2 + ray * 0.12;
          const wide = 0.05 + chance(i, 53) * 0.09;
          g.moveTo(cx, cy);
          for (const b of [a - wide, a + wide]) g.lineTo(cx + Math.cos(b) * reach, cy + Math.sin(b) * reach);
          g.closePath();
        }
        g.fillStyle = f;
        g.fill();
      }
      fling(true);
      halo(g, e, [0, -sh * 0.5, -8], sw * 0.95, sh * 0.95, 0.5 * (1 - glide(span(p, BURST + 0.02, 0.9))), GLOW);
      const pic = mul(homeward(st, { at: [0, -sh / 2 - 1.5 * Math.sin(span(p, BURST, 0.8) * Math.PI), BACK], lean: 0, k }, go, 4), turn('y', yaw * (1 - go) ** 2));
      slab(s, e, pic, W, H, { thick: mix(7, 1.2, go), hot: 0, of: FRESH, glow });
      // It has been lying in that light for long.
      const wash = (calm ? 0.45 : 0.72) * (1 - glide(span(p, BURST, 0.86))) ** 1.3;
      if (wash > 0.004) {
        g.beginPath();
        for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) g.lineTo(...(spot(e, pic, [x * W, y * H, 0.1]).slice(0, 2) as [number, number]));
        g.closePath();
        g.fillStyle = `rgb(150 255 232 / ${wash})`;
        g.fill();
      }
    }

    /* ---------------------------------------- the stone */
    if (whole) {
      g.save();
      if (deep > 0.01) {
        const foot = ([[-sw / 2, T / 2], [sw / 2, T / 2], [sw / 2, -T / 2]] as const).map(([x, z]) => spot(e, root, [x * 1.02, 0, z]));
        g.beginPath();
        for (const [x, y] of [[0, foot[0]![1]], ...foot, [s.w, foot[2]![1]], [s.w, 0], [0, 0]] as const) g.lineTo(x, y);
        g.closePath();
        g.clip();
      }
      paint(g, e, [{ body: SLAB, m: stone, of: ROCK }], { glow, ink: 1.3 });
      const face = mul(root, place(0, deep - sh / 2, T / 2 + 0.05));
      SEATS.forEach(([x, y], i) => sign(g, e, face, [(x * sw) / 100, (y * sh) / 100, 0], i, i === 8 ? 8.4 : 7, lit[i]!, flare[i]!));
      // The cracks run from the middle to the edges, and they open the more light there is behind them.
      const wide = 0.5 + 2.2 * easeIn(span(p, 0.52, BURST));
      const ways = CRACKS.map(({ at, way }) => {
        const far = easeOut(span(p, at, at + 0.02 * way.length)) * (way.length - 1);
        const n = Math.min(way.length - 2, Math.floor(far));
        const [a, b] = [way[n]!, way[n + 1]!];
        return far <= 0 ? [] : [...way.slice(0, n + 1), [mix(a[0], b[0], far - n), mix(a[1], b[1], far - n), mix(a[2], b[2], far - n)] as V].map((v) => spot(e, stone, v));
      });
      g.lineCap = g.lineJoin = 'round';
      for (const [color, w, alpha] of [['#2fd8c4', wide * 4.6, 0.2], ['#15101f', wide + 1.5, 1], ['#4fead4', wide, 1], ['#e6fff8', wide * 0.45, 1]] as const) {
        g.beginPath();
        for (const way of ways) way.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
        g.strokeStyle = color;
        g.lineWidth = w * e.u;
        g.globalAlpha *= alpha;
        g.stroke();
        g.globalAlpha /= alpha;
      }
      g.restore();
    }
    paint(g, e, rubble.filter((r) => r.z >= 0), { glow, ink: 0.9, sort: true });
    paint(g, e, crumbs, { glow, ink: 0.7 });
    spray(s, e, [0, -sh * 0.5, 14], span(p, BURST, 0.86), { n: 34, reach: 74, seed: 61, up: 0.5, colors: ['#cfc6d6', '#7d7492', '#9ffbe8', '#b3aac0'], size: 1.3 });
    fling(false);
  },
};
