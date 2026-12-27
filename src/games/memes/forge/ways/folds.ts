import { chance, clamp01, easeIn, easeOut, mix, span, type Forge } from '../kit';
import { burst, drop, finish, glide, halo, hammer, homeward, hotMatter, IRON, pit, rectOn, ringing, rise, slab, spray, standOf, STEEL, track, trapdoor, type Ease } from '../props';
import { block, loft, mul, paint, place, shadow, size, spot, tube, turn, type Glow, type M, type Part, type Solid, type V } from '../solid';

/** Damascus steel: drawn out, folded, drawn out, folded, and the last blow makes a plate of it. The picture comes out of its pattern. */
const BLOWS = [
  { at: 0.185, reach: 58, jolt: 1.4 },
  { at: 0.415, reach: 62, jolt: 1.8 },
  { at: 0.655, reach: 92, jolt: 3 },
] as const;
const FOLDS = [[0.24, 0.35], [0.47, 0.585]] as const;

/** A rectangle with its corners cut, lying at a height. */
const ring = (y: number, w: number, d: number, c = 4): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([x, z]) => [x, y, z]);
const TOP = -30;
/** It stands a little askew, so that one of its sides is seen, too. */
const ASKEW = -0.26;
const BACK = -7;
const stand = (k = 1): M => mul(place(0, 0, BACK * k), turn('y', ASKEW * k));
const FOOT = loft([ring(0, 62, 42, 7), ring(-4.5, 62, 42, 7), ring(-6, 59, 39, 6)]);
const BODY = loft([ring(-6, 53, 33), ring(-19, 51, 32)]);
const FACE = loft([ring(-19, 57, 37), ring(-21, 59, 39), ring(TOP + 1.2, 59, 39), ring(TOP, 57.8, 37.8)], { mats: [0, 0, 0, 1, 1] });
/** To carry it: nobody lifts that with bare hands under it. */
const handle = (k: 1 | -1): Solid => tube([[k * 50, -13, -13], [k * 66, -12, -13], [k * 72, -10, -8], [k * 72, -10, 8], [k * 66, -12, 13], [k * 50, -13, 13]], 2.8, 7);
const HANDLES = [handle(-1), handle(1)] as const;
const BOLT = loft([ring(-6, 3.2, 3.2, 1.6), ring(-8.4, 3.2, 3.2, 1.6), ring(-9.2, 2.2, 2.2, 1.2)]);
const BOLTS = ([[-55, 35], [55, 35], [-55, -35], [55, -35]] as const).map(([x, z]) => place(x, 0, z));
const SHEET = block(1, 1, 1);
/** The opening it comes through, and how far down it is out of sight. */
const RIM = rectOn(stand(), 78, 45);
const DEEP = 80;

interface Bar {
  /** Layers on top of each other. */
  n: number;
  long: number;
  deep: number;
  thick: number;
  /** How far its left half has come over: 0 flat, 1 it lies on the right half. */
  fold: number;
}
/** A bar of layered steel that lies on y = 0 with its hinge at x = 0. Every layer runs through the bend, like in the real thing. */
function bar({ n, long, deep, thick, fold }: Bar): Solid {
  const phi = Math.max(0.03, fold * Math.PI);
  const inner = 0.5;
  // Between two halves the hinge is a hair above the upper side: there they meet.
  const way: { a: number; q: number }[] = [
    ...[1, 0.72, 0.45, 0.2, 0].map((q) => ({ a: 0, q })),
    ...(fold > 0 ? [0.2, 0.4, 0.6, 0.8].map((k) => ({ a: k * phi, q: 0 })) : []),
    ...[0, 0.2, 0.45, 0.72, 1].map((q) => ({ a: phi, q: -q })),
  ];
  const points: V[] = [];
  way.forEach(({ a, q }, i) => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (let j = 0; j <= n; j++) {
      const wave = j && j < n ? Math.sin(q * 5 + j * 1.9) * 0.24 : 0;
      const r = inner + thick * (1 - (j + wave) / n);
      // Its ends were cut by a chisel, not by a laser.
      const end = (Math.abs(q) * long) / 2 - (i === 0 || i === way.length - 1 ? chance(j, 4) * Math.min(2, thick * 0.12) : 0);
      const [x, y] = q > 0 ? [end, r] : [-s * r - c * end, c * r - s * end];
      const z = deep / 2 - (j && j < n ? 0 : Math.min(1.1, thick * 0.12));
      points.push([x, y - inner - thick, z], [x, y - inner - thick, -z]);
    }
  });
  const at = (i: number, j: number, back: 0 | 1): number => (i * (n + 1) + j) * 2 + back;
  const faces: { at: number[]; mat: number }[] = [];
  const last = way.length - 1;
  for (let i = 0; i < last; i++) {
    for (let j = 0; j < n; j++) {
      faces.push({ at: [at(i + 1, j + 1, 0), at(i, j + 1, 0), at(i, j, 0), at(i + 1, j, 0)], mat: j % 2 });
      faces.push({ at: [at(i + 1, j, 1), at(i, j, 1), at(i, j + 1, 1), at(i + 1, j + 1, 1)], mat: j % 2 });
    }
    faces.push({ at: [at(i, n, 0), at(i + 1, n, 0), at(i + 1, n, 1), at(i, n, 1)], mat: 2 }, { at: [at(i + 1, 0, 0), at(i, 0, 0), at(i, 0, 1), at(i + 1, 0, 1)], mat: 2 });
  }
  for (let j = 0; j < n; j++) faces.push({ at: [at(0, j, 0), at(0, j + 1, 0), at(0, j + 1, 1), at(0, j, 1)], mat: j % 2 }, { at: [at(last, j + 1, 0), at(last, j, 0), at(last, j, 1), at(last, j + 1, 1)], mat: j % 2 });
  return { points, faces };
}

/** The pattern: wavy bands over the whole plate, each as wide as `f` of its place. At 1 they touch and nothing is left between them. */
const WAVES = 9;
const drift = (u: number, v: number): number => v + 0.045 * Math.sin(u * 8 + v * 6) + 0.032 * Math.sin(u * 15 - v * 11 + 1) + 0.02 * Math.sin(u * 23 + v * 17);
const edge = (v: number): number => Math.max(-0.5, Math.min(0.5, v));

export const folds: Forge = {
  ms: 4700,
  still: 0.53,
  cues: [[0.03, 'swish'], [0.09, 'latch'], [0.185, 'hammer'], [0.345, 'fold'], [0.415, 'hammer'], [0.58, 'fold'], [0.655, 'bighammer'], [0.72, 'hiss'], [0.93, 'ding']],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 108, up: 146, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 98 / W, 74 / H);
    const hot = track(p, [0, 0.9], [0.185, 0.86], [0.655, 0.74], [0.74, 0.62]);
    const cold = glide(span(p, 0.77, 0.965));
    const go = glide(span(p, 0.76, 0.925));
    if (go === 1) return finish(s, hot * 0.86, cold);

    const shake = calm ? 0 : BLOWS.reduce((sum, b) => sum + ringing(span(p, b.at, b.at + 0.09)) * b.jolt, 0);
    // It comes up through the table and goes back down the same way.
    const { sunk, open } = trapdoor(p, 0.085, 0.775, 0.875);
    const down = mul(place(0, shake + sunk * DEEP, 0), stand());
    const floor = TOP + shake;

    // What lies there: how many layers, how large, and how far the one half is on its way.
    const give: Ease = (q) => easeOut(q) + 0.3 * ringing(q, 1);
    const [f1, f2] = FOLDS.map(([from, to]) => {
      // It is slow to leave, stands for a moment, and then its own weight throws it over.
      const q = span(p, from, to);
      return mix(glide(q), q ** 2.6, 0.55) - 0.035 * Math.abs(ringing(span(p, to, to + 0.05), 1));
    }) as [number, number];
    const first = p < BLOWS[1].at;
    const flat = p >= BLOWS[2].at;
    const b: Bar = first
      ? { n: 3, long: track(p, [0.185, 42], [0.23, 86, give]), deep: track(p, [0.185, 40], [0.23, 43, give]), thick: track(p, [0.185, 23], [0.2, 11, easeOut]), fold: f1 }
      : flat
        ? { n: 12, long: track(p, [0.655, 55], [0.7, W * k, give]), deep: track(p, [0.655, 45], [0.7, H * k, give]), thick: track(p, [0.655, 21], [0.67, 4.5, easeOut], [0.9, 2.2]), fold: 0 }
        : { n: 6, long: track(p, [0.415, 53], [0.46, 90, give]), deep: track(p, [0.415, 43], [0.46, 45, give]), thick: track(p, [0.415, 22], [0.431, 10.5, easeOut]), fold: f2 };
    const high = b.thick * (1 + Math.min(1, b.fold * 1.4));
    // The half that lies would be off the middle, so all of it moves over while it folds.
    const x = -glide(clamp01(b.fold)) * (b.long / 4 - b.thick / 2);
    const glow: Glow = { at: [0, floor - high - 12, BACK], reach: 110, k: hot * 0.95 * (1 - go) };

    const parts: Part[] = [
      { body: FOOT, m: down, of: IRON },
      ...BOLTS.slice(2).map((m) => ({ body: BOLT, m: mul(down, m), of: STEEL })),
      { body: BODY, m: down, of: IRON },
      { body: FACE, m: down, of: [IRON, STEEL] },
      ...BOLTS.slice(0, 2).map((m) => ({ body: BOLT, m: mul(down, m), of: STEEL })),
    ];
    shadow(g, e, [parts[0]!, { body: FACE, m: down, of: IRON }], { alpha: 0.42 * (1 - Math.min(1, sunk * 3)) });
    halo(g, e, [0, floor - 8, BACK], 125, 84, 0.32 * hot * (1 - go) * (1 - sunk));
    pit(g, e, RIM, open, sunk, () => paint(g, e, [...parts.slice(0, 3), ...HANDLES.map((body) => ({ body, m: down, of: STEEL })), ...parts.slice(3)], { glow }));

    g.save();
    const fallen = track(p, [0.01, -200], [0.09, 0, drop]) - Math.abs(ringing(span(p, 0.09, 0.135), 1)) * 9;
    const lies = mul(stand(), place(x, floor + fallen, 0));
    const steel: Part = { body: bar(b), m: lies, of: [hotMatter(hot), hotMatter(hot - 0.2), hotMatter(hot + 0.02)] };
    if (go === 0) shadow(g, e, [steel], { level: floor, alpha: 0.42 * clamp01(1 + fallen / 60) });
    if (!flat) paint(g, e, [steel]);
    else {
      // From here on it is a plate: first only its pattern, then the picture grows out of the bright bands.
      const sheet: M = mul(stand((1 - go) ** 2), homeward(st, { at: [0, floor - b.thick, 0], lean: 1, k: 1 }, go, 14));
      const grow = mix(k, 1, go);
      const [w, h] = go > 0 ? [W * grow, H * grow] : [b.long, b.deep];
      const show = glide(span(p, 0.685, 0.775));
      const bands = (shift: number, f: number): void => {
        g.beginPath();
        for (let i = -2; i < WAVES + 2; i++)
          for (const [n, side] of [[0, -1], [1, 1]] as const)
            for (let q = 0; q <= 18; q++) {
              const u = (n ? 18 - q : q) / 18 - 0.5;
              const [px, py] = spot(e, sheet, [u * w, edge(drift(u, (i + shift + (side * f) / 2) / WAVES - 0.5)) * h, 0]);
              g[n || q ? 'lineTo' : 'moveTo'](px, py);
            }
      };
      if (show < 1) {
        paint(g, e, [{ body: SHEET, m: mul(sheet, place(0, 0, -b.thick / 2), size(w, h, b.thick)), of: [hotMatter(hot - 0.1), hotMatter(hot - 0.1), hotMatter(hot + 0.02)] }]);
        bands(0, 0.46);
        g.fillStyle = `rgb(120 22 20 / ${0.62 * easeOut(span(p, 0.66, 0.69))})`;
        g.fill();
        if (show > 0) {
          bands(0.5, show * 1.02);
          g.clip();
        }
      }
      if (show > 0) slab(s, e, sheet, w, h, { thick: show < 1 ? 0 : b.thick, hot: hot * 0.86, cold });
    }
    g.restore();

    BLOWS.forEach((blow, i) => {
      const at: V = [0, floor - high, BACK];
      burst(s, e, at, i === 2 ? 52 : 36, span(p, blow.at - 0.002, blow.at + 0.022), i + 3);
      spray(s, e, at, span(p, blow.at, blow.at + 0.2), { n: i === 2 ? 52 : 32, reach: blow.reach, seed: 11 + i * 20 });
    });
    // Scale flies out of the gap when the two halves meet.
    FOLDS.forEach(([, to], i) => spray(s, e, [22, floor - b.thick, 16 + BACK], span(p, to - 0.004, to + 0.12), { n: 16, reach: 36, seed: 71 + i, up: 0.2 }));

    // The hammer waits outside while the steel folds itself, because there is no room for both.
    const fall: Ease = (q) => q ** 2.4;
    const turned = track(p, [0.06, 80], [0.135, 27, easeOut], [0.155, 30], [0.185, 0, fall], [0.193, 0], [0.225, 14, rise], [0.285, 64], [0.33, 64], [0.375, 30, easeOut], [0.385, 32], [0.415, 0, fall], [0.423, 0], [0.455, 14, rise], [0.515, 64], [0.57, 64], [0.612, 38, easeOut], [0.625, 41], [0.655, 0, fall], [0.672, 0], [0.698, 13, rise], [0.77, 95, easeIn]);
    if (p > 0.06 && p < 0.77) {
      const lift = track(p, [0.06, 40], [0.135, 4, easeOut], [0.155, 8], [0.185, 0, fall], [0.225, 4, rise], [0.285, 60], [0.33, 60], [0.38, 9], [0.415, 0, fall], [0.455, 4, rise], [0.515, 60], [0.57, 60], [0.62, 13], [0.655, 0, fall], [0.698, 4, rise], [0.77, 70, easeIn]);
      const L = 104;
      hammer(g, e, mul(place(0, floor - high - lift + Math.max(0, shake), 2 + BACK), turn('y', -0.5), place(L, -26), turn('z', (turned * Math.PI) / 180), place(-L, 26)), { ...glow, k: glow.k * (1 - clamp01(turned / 80)) });
    }
  },
};
