import { chance, clamp01, easeIn, easeOut, span, type Forge } from '../kit';
import { burst, finish, glide, halo, hammer, homeward, hotMatter, IRON, lump, PALEWOOD, pit, pose, rectOn, rise, ringing, slab, spray, standOf, STEEL, track, trapdoor, WOOD, type Ease } from '../props';
import { block, lathe, loft, mul, paint, place, shadow, size, spot, STILL, turn, type Glow, type Part, type V } from '../solid';

/** Three blows, each harder than the one before, and a lump of metal is a sheet with the picture in it. u and v are places on the sheet. */
const BLOWS = [
  { at: 0.2, u: -0.2, v: 0.02, reach: 0.36, jolt: 1.6 },
  { at: 0.415, u: 0.22, v: 0, reach: 0.42, jolt: 2 },
  { at: 0.645, u: 0, v: 0.02, reach: 1, jolt: 3.6 },
] as const;

/** A rectangle with its corners cut, lying at a height. */
const ring = (y: number, w: number, d: number, c = 4, x = 0): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([a, b]) => [x + a, y, b]);
const TOP = -68;
const STUMP = lathe([[45, 0], [41, -5], [40, -24], [38.5, -26]], 13, { mats: [1, 0, 0, 0, 1] });
const HOOP = lathe([[42.4, -9], [42, -15], [38, -15], [38, -9]], 13, { open: true });
const FOOT = loft([ring(-26, 40, 26), ring(-31.5, 40, 26), ring(-34, 36, 23), ring(-39, 22, 15), ring(-46, 21, 15), ring(-52, 36, 25), ring(-55, 48, 31)]);
const BODY = loft([ring(-55, 48, 31, 3), ring(-65, 50, 33, 3)]);
const FACE = loft([ring(-65, 51, 34, 2.5), ring(TOP + 1, 51, 34, 2.5), ring(TOP, 50, 33, 2.5)]);
/** Half round below, flat above, and it rises a little towards its tip. */
const horn = (x: number, r: number, y: number): V[] => Array.from({ length: 9 }, (_, i) => (i < 7 ? [x, y + Math.sin((i / 6) * Math.PI) * r * 0.62, Math.cos((i / 6) * Math.PI) * r] : [x, y - r * 0.1, (i === 7 ? -0.6 : 0.6) * r]));
const HORN = loft([horn(-49, 27, -61), horn(-66, 22, -62), horn(-84, 13.5, -64), horn(-98, 5.5, -66.4), [[-103, -67.4, 0]]]);
const HEEL = loft([[[49, -56, -24], [49, -56, 24], [49, -66, 26], [49, -66, -26]], [[74, -62, -20], [74, -62, 20], [74, -66.5, 21], [74, -66.5, -21]]]);
const HOLE = block(5.4, 0.4, 5.4);
/** How far down it goes, and the opening for it. */
const DEEP = 142;
const RIM = rectOn(STILL, 90, 47, [-14, 0], 12);
const clamp = (v: number): number => Math.max(-0.5, Math.min(0.5, v));

export const anvil: Forge = {
  ms: 4350,
  still: 0.424,
  cues: [
    [0.2, 'hammer'],
    [0.415, 'hammer'],
    [0.645, 'bighammer'],
    [0.7, 'hiss'],
    [0.92, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 108, up: 150, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 92 / W, 80 / H);
    // Each blow makes the blank wider and thinner. It gives way at once and springs back a little.
    const give: Ease = (q) => easeOut(q) + 0.35 * ringing(q, 1);
    const wide = track(p, [0, 0.48], [0.2, 0.48], [0.25, 0.66, give], [0.415, 0.66], [0.465, 0.84, give], [0.645, 0.84], [0.7, 1, give]);
    const deep = track(p, [0, 0.56], [0.2, 0.56], [0.25, 0.74, give], [0.415, 0.74], [0.465, 0.88, give], [0.645, 0.88], [0.7, 1, give]);
    const thick = track(p, [0, 21], [0.2, 21], [0.215, 14, easeOut], [0.415, 14], [0.43, 8.5, easeOut], [0.645, 8.5], [0.66, 3.4, easeOut], [0.9, 2]);
    const rough = track(p, [0, 1], [0.2, 1], [0.215, 0.7, easeOut], [0.415, 0.7], [0.43, 0.4, easeOut], [0.645, 0.4], [0.66, 0, easeOut]);
    const hot = track(p, [0, 0.86], [0.2, 0.82], [0.645, 0.72], [0.72, 0.62]);
    const cold = glide(span(p, 0.74, 0.965));
    const go = glide(span(p, 0.72, 0.9));
    if (go === 1) return finish(s, hot * 0.86, cold);

    const shake = calm ? 0 : BLOWS.reduce((sum, b) => sum + ringing(span(p, b.at, b.at + 0.09)) * b.jolt, 0);
    // It is set down on the table at the beginning, and goes back under it when the sheet has left.
    const { sunk, open } = trapdoor(p, 0.11, 0.752, 0.862);
    const down = place(0, shake + sunk * DEEP);
    const sheet = homeward(st, { at: [0, TOP - thick + shake, 0], lean: 1, k }, go, 10);
    const glow: Glow = { at: [0, TOP - thick - 14, 0], reach: 120, k: hot * 1.05 * (1 - go) };

    const parts: Part[] = [
      { body: STUMP, m: down, of: [WOOD, PALEWOOD] },
      { body: HOOP, m: down, of: IRON },
      { body: FOOT, m: down, of: IRON },
      { body: HEEL, m: down, of: IRON },
      { body: HORN, m: down, of: STEEL },
      { body: BODY, m: down, of: IRON },
      { body: FACE, m: down, of: STEEL },
    ];
    if (sunk < 1) shadow(g, e, [parts[0]!, parts[4]!, parts[6]!], { alpha: 0.42 });
    halo(g, e, [0, TOP, 0], 130, 90, 0.34 * hot * (1 - go) * (1 - Math.min(1, sunk)));
    pit(g, e, RIM, open, sunk, () => {
      paint(g, e, parts, { glow });
      // The square hole in the heel, for tools that nobody needs today.
      paint(g, e, [{ body: HOLE, m: mul(down, place(62, -66.6, -6)), of: () => '#150910' }], { ink: 0.5 });
      if (go === 0) shadow(g, e, [{ body: BODY, of: IRON, m: mul(size((W * k * wide) / 96, 1, (H * k * deep) / 62), place(0, TOP + 55, 0)) }], { level: TOP + shake, alpha: 0.4 });

      // The metal, and as much of the picture as the hammer has brought out.
      if (p < 0.66) {
        const hits = BLOWS.filter((b) => p > b.at);
        const m = mul(pose({ at: [0, TOP - thick + shake + sunk * DEEP, 0], lean: 1 }), size(W * k * wide, H * k * deep, 1));
        const hotter = hits.length && !calm ? Math.max(...hits.map((b) => 1 - span(p, b.at, b.at + 0.12))) * 0.16 : 0;
        paint(g, e, [{ body: lump(thick, rough), m, of: [hotMatter(hot + hotter), hotMatter(hot - 0.16)] }]);
        if (hits.length) {
          g.save();
          g.beginPath();
          for (const b of hits) {
            const r = b.reach * easeOut(span(p, b.at, b.at + 0.05));
            for (let i = 0; i < 13; i++) {
              const a = (i / 13) * Math.PI * 2;
              const q = r * (0.86 + chance(i, b.reach * 30) * 0.3);
              const [x, y] = spot(e, m, [clamp(b.u + Math.cos(a) * q), clamp(b.v + Math.sin(a) * q), 0]);
              g[i ? 'lineTo' : 'moveTo'](x, y);
            }
            g.closePath();
          }
          g.clip();
          g.globalAlpha *= 0.8;
          slab(s, e, m, 1, 1, { thick: 0, hot: Math.min(0.96, hot * 0.86 + hotter * 0.8) });
          g.restore();
        }
      }
    });
    if (p >= 0.66) slab(s, e, sheet, W, H, { thick, hot: hot * 0.86 + (calm ? 0 : 0.2 * (1 - span(p, 0.645, 0.72))), cold });

    BLOWS.forEach((b, i) => {
      const big = i === 2 ? 1.5 : 1;
      const at: V = [b.u * W * k * wide, TOP - thick + shake, b.v * H * k * deep];
      burst(s, e, at, 40 * big, span(p, b.at - 0.002, b.at + 0.022), i + 3);
      spray(s, e, at, span(p, b.at, b.at + 0.2), { n: 36 * big, reach: 62 * big, seed: 11 + i * 20 });
    });

    // The hammer: slow up, a moment of stillness, then down with all its weight. Its handle comes towards us.
    const fall: Ease = (q) => q ** 2.4;
    const turned = track(p, [0.03, 80], [0.11, 27, easeOut], [0.165, 31], [0.2, 0, fall], [0.208, 0], [0.24, 13, rise], [0.255, 12.5], [0.35, 30], [0.38, 33, rise], [0.415, 0, fall], [0.423, 0], [0.455, 14, rise], [0.47, 13.5], [0.575, 40], [0.61, 43, rise], [0.645, 0, fall], [0.662, 0], [0.7, 12, rise], [0.8, 95, easeIn]);
    if (p > 0.03 && p < 0.8) {
      const lift = track(p, [0.03, 40], [0.11, 4, easeOut], [0.165, 8], [0.2, 0, fall], [0.24, 3, rise], [0.38, 9], [0.415, 0, fall], [0.455, 3, rise], [0.61, 14], [0.645, 0, fall], [0.7, 3, rise], [0.8, 70, easeIn]);
      const x = track(p, [0.26, BLOWS[0].u], [0.38, BLOWS[1].u], [0.47, BLOWS[1].u], [0.6, BLOWS[2].u]) * W * k * wide;
      const L = 104;
      hammer(g, e, mul(place(x, TOP - thick - lift + Math.max(0, shake), 2), turn('y', -0.5), place(L, -26), turn('z', (turned * Math.PI) / 180), place(-L, 26)), { ...glow, k: glow.k * (1 - clamp01(turned / 80)) });
    }
  },
};
