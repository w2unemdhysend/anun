import { chance, clamp01, heat, lay, mix, span, type Forge } from '../kit';
import { BRASS, cloud, glide, halo, homeward, IRON, matter, pit, puff, rectOn, RED, rgb, slab, SOOT, spray, standOf, STEEL, swivel, track, trapdoor, YELLOW, type Pose, type Puff } from '../props';
import { block, lathe, mul, paint, picture, place, prism, shadow, size, spot, toWorld, turn, tube, type Glow, type M, type Part, type Solid, type V } from '../solid';

/** A machine that burns the picture into a sheet of steel. Its bed leans towards us like a drawing table. */
const TURN = 0.3;
const LEAN = 0.55;
/** The bed: how long its slope is, half as wide as it is, and its middle over the table. */
const [SLOPE, HALF] = [112, 67];
const [RISE, RUN] = [Math.cos((LEAN * Math.PI) / 2) * SLOPE, Math.sin((LEAN * Math.PI) / 2) * SLOPE];
const LOW = -16;
/** The cabinet under it, a wedge: its outline seen from the side. */
const STOOD = mul(place(0, 0, -13), turn('y', TURN));
/** The opening in the table for it. */
const RIM = rectOn(STOOD, HALF + 6, RUN / 2 + 8, [0, -4], 8);
const CABINET = prism([[RUN / 2 + 1, -4], [RUN / 2 + 1, LOW], [-RUN / 2, LOW - RISE], [-RUN / 2 - 9, LOW - RISE], [-RUN / 2 - 9, -4]], HALF * 2 + 4, 2.2);
const FOOT = block(12, 5, 12, 1);
const VENT = block(1.6, 3.4, 26, 0.5);
const KNOB = lathe([[5.2, 0], [5.2, -1.6], [3.6, -1.6], [3.6, -4], [2.4, -5]], 10, { mats: [0, 0, 0, 1, 1, 1] });
// From here on x goes across the bed, y down its slope and z away from it.
const TRAY = block(HALF * 2 - 12, SLOPE - 10, 2, 0.5);
const SLAT = block(HALF * 2 - 14, 1.8, 3);
const RAIL = block(7, SLOPE, 5, 1.2);
const EDGE = block(HALF * 2 - 8, 6, 6, 1.4);
const SHOE = block(13, 17, 11, 2);
const BRIDGE = block(HALF * 2 - 8, 10, 8, 1.6);
const RACK = block(HALF * 2 - 20, 1.6, 2.4, 0.5);
const HEAD = block(17, 15, 17, 2.4);
/** Its lower end is where the beam comes out. */
const NOZZLE = lathe([[1.2, 0], [4.2, -6], [4.2, -9], [6, -9], [6, -16]], 8);
const LAMP = block(6, 2, 2.4, 0.6);
/** How thick the sheet is, how high above the bed its upper side lies, and its middle on the slope. */
const [THICK, FACE, MID] = [3, 6.4, 4];
/** Higher than this the bridge would run off its rails. */
const PARK = -SLOPE / 2 + 20;

/** The green enamel of old machine tools, with wine in its shadows. */
const ENAMEL = matter([30, 24, 38], [42, 52, 62], [64, 88, 90], [104, 132, 122], [206, 220, 190]);

const ROWS = 9;
const [FROM, TO] = [0.17, 0.735];
/** Where the beam burns, from the lowest line to the highest, to and fro: across and down, both from -0.5 to 0.5. */
const beam = (at: number): readonly [number, number] => {
  const v = span(at, FROM, TO) * ROWS;
  const n = Math.min(ROWS - 1, Math.floor(v));
  const f = v - n;
  const k = glide(span(f, 0, 0.88)) * 0.45 + span(f, 0, 0.88) * 0.55;
  const up = n + 0.5 + (n < ROWS - 1 ? glide(span(f, 0.86, 1)) : 0);
  return [n % 2 ? 0.5 - k : k - 0.5, 0.5 - up / ROWS];
};

export const laser: Forge = {
  ms: 4700,
  still: 0.52,
  cues: [
    [0, 'motor'],
    [0.17, 'laser'],
    [0.36, 'laser'],
    [0.55, 'laser'],
    [0.76, 'latch'],
    [0.8, 'swish'],
    [0.94, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 92, up: 140, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(104 / W, 90 / H);
    const [w, h] = [W * k, H * k];
    const go = glide(span(p, 0.785, 0.935));
    if (go === 1) return lay(s);

    const { sunk, open } = trapdoor(p, 0.1, 0.8, 0.9);
    const base = mul(place(0, sunk * 196), STOOD);
    const slope = mul(place(0, LOW - RISE / 2, 0), turn('x', (-LEAN * Math.PI) / 2));
    const bed = mul(base, slope);
    const on = (body: Solid, x: number, y: number, z: number, of: Part['of'], ...more: readonly M[]): Part => ({ body, m: mul(bed, place(x, y, z), ...more), of });

    // The bridge comes down to the first line, climbs with every line, and is out of the way at the top when the picture is done.
    const [bx, by] = beam(p);
    const working = p >= FROM && p <= TO;
    const line = p < FROM ? track(p, [0.06, PARK], [0.155, MID + 0.5 * h - h / ROWS / 2]) : mix(MID + by * h, PARK, glide(span(p, TO, 0.81)));
    const x = p < FROM ? mix(0, -0.5 * w, glide(span(p, 0.08, 0.16))) : p < TO ? bx * w : mix(bx * w, 24, glide(span(p, TO, 0.81)));
    const flicker = calm ? 0.9 : 0.86 + 0.14 * Math.sin(p * 310) * Math.sin(p * 97);
    const burn = toWorld(bed, [bx * w, line, FACE]);
    // Only the head is near enough to be lit by it: a large face would flare up as a whole.
    const glow: Glow | undefined = working ? { at: toWorld(bed, [bx * w, line, FACE + 5]), reach: 46, k: 0.9 * flicker } : undefined;

    const lying: Pose = { at: toWorld(mul(STOOD, slope), [0, MID, FACE]), lean: LEAN, k };
    const sheet = go > 0 ? swivel(homeward(st, lying, go, 6), TURN * (1 - go)) : mul(bed, place(0, MID, FACE), size(k));

    const wedge: Part = { body: CABINET, m: mul(base, turn('y', -Math.PI / 2)), of: ENAMEL };
    if (sunk < 1) shadow(g, e, [wedge], { alpha: 0.44 });
    pit(g, e, RIM, open, sunk, () => {
      paint(g, e, [-1, 1].flatMap((a) => [-1, 1].map((b): Part => ({ body: FOOT, m: mul(base, place(b * (HALF - 10), -2.5, a * (RUN / 2 - 10))), of: SOOT }))));
      paint(g, e, [wedge]);
      paint(g, e, [
        ...[0, 1, 2].map((i): Part => ({ body: VENT, m: mul(base, place(-HALF - 2, -16 - i * 7, -18)), of: SOOT })),
        { body: KNOB, m: mul(base, place(HALF - 12, -9.6, RUN / 2 + 1), turn('x', Math.PI / 2)), of: [YELLOW, RED] },
      ], { ink: 0.8 });
      paint(g, e, [
        on(TRAY, 0, 0, 0.4, SOOT),
        ...Array.from({ length: 10 }, (_, i) => on(SLAT, 0, -45 + i * 10, 1.9, IRON)),
        on(EDGE, 0, -SLOPE / 2 + 3, 2.4, IRON),
        on(EDGE, 0, SLOPE / 2 - 3, 2.4, IRON),
        on(RAIL, -HALF + 4, 0, 2.6, STEEL),
        on(RAIL, HALF - 4, 0, 2.6, STEEL),
      ], { ink: 0.8 });

      // The sheet: bare steel, and as much of the picture as has been burnt into it.
      if (go === 0) {
        paint(g, e, [on(PLATE, 0, MID, FACE - THICK / 2, STEEL, size(w, h, THICK))], { ink: 0.9 });
        const row = h / ROWS;
        const past = ((p - FROM) / (TO - FROM)) * ROWS;
        const n = Math.max(0, Math.min(ROWS, Math.floor(past)));
        const quad = (x0: number, y0: number, x1: number, y1: number): void => {
          for (const [i, v] of ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const).entries()) {
            const q = spot(e, bed, [v[0], MID + v[1], FACE]);
            g[i ? 'lineTo' : 'moveTo'](q[0], q[1]);
          }
          g.closePath();
        };
        const start = n % 2 ? 0.5 * w : -0.5 * w;
        if (past > 0) {
          g.save();
          g.beginPath();
          if (n > 0) quad(-w / 2, h / 2 - n * row, w / 2, h / 2);
          if (n < ROWS && Math.abs(x - start) > 0.1) quad(Math.min(start, x), h / 2 - (n + 1) * row, Math.max(start, x), h / 2 - n * row + 0.2);
          g.clip();
          picture(g, e, sheet, s.meme, W, H);
          // What has been burnt glows for a while, piece by piece, and right behind the beam it is nearly white.
          const cooled = 1 - span(p, TO, 0.785);
          for (let i = Math.max(0, n - 3); i <= Math.min(n, ROWS - 1); i++)
            for (let j = 0; j < 8; j++) {
              const age = past - i - ((j + 0.5) / 8) * 0.88;
              const warm = clamp01(1 - age / 2.6) ** 1.5 * cooled;
              if (age < -0.06 || warm <= 0) continue;
              const [a, b] = (i % 2 ? [0.5 - (j + 1) / 8, 0.5 - j / 8] : [j / 8 - 0.5, (j + 1) / 8 - 0.5]) as [number, number];
              g.beginPath();
              quad(a * w, h / 2 - (i + 1) * row, b * w, h / 2 - i * row);
              g.globalCompositeOperation = 'lighter';
              g.fillStyle = rgb([220 * warm, 96 * warm ** 1.5, 24 * warm ** 2]);
              g.fill();
              g.globalCompositeOperation = 'source-over';
              g.fillStyle = rgb([255, 226, 150], 0.9 * span(warm, 0.78, 1));
              g.fill();
            }
          g.restore();
        }
      }

      // The bridge on its two shoes, the head, and the cable that follows it.
      const up = line - 12;
      const lean = (bx - beam(p - 0.012)[0]) * (working ? 1 : 0);
      const cable = tube(
        Array.from({ length: 10 }, (_, i): V => {
          const t = i / 9;
          const reach = (HALF - 4 + x) / (2 * HALF);
          const top = 46 - 20 * reach;
          const [a, b, c] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t)];
          return [a * (-HALF + 4) + b * (-HALF - 2) + c * mix(-HALF, x, 0.8) + t ** 3 * x - lean * 20 * Math.sin(t * Math.PI), up - 1, a * 20 + (b + c) * (top + 14) + t ** 3 * 35];
        }),
        1.7,
        6,
      );
      const bodies: Part[] = [
        on(SHOE, -HALF + 4, up, 9.5, RED),
        on(SHOE, HALF - 4, up, 9.5, RED),
        on(BRIDGE, 0, up, 19, IRON),
        on(RACK, 0, up + 4.6, 21.4, BRASS),
        { body: cable, m: bed, of: SOOT },
        on(NOZZLE, x, line, FACE + 4.4, BRASS, turn('x', Math.PI / 2)),
        on(HEAD, x, line - 5, 28, ENAMEL),
        { ...on(LAMP, x, line - 1, 37, working ? () => heat(0.86) : RED) },
      ];
      // The shadows of the bridge and of the sheet that rises lie on the bed.
      const shade = (x0: number, y0: number, x1: number, y1: number, alpha: number): void => {
        g.beginPath();
        for (const [a, b] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) {
          const q = spot(e, bed, [a, b, go ? 3.4 : FACE]);
          g.lineTo(q[0], q[1]);
        }
        g.fillStyle = `rgb(22 4 10 / ${alpha})`;
        g.fill();
      };
      shade(-HALF + 9, up - 1, HALF - 9, up + 10, 0.4);
      if (go > 0) shade(-w / 2 + 3 + go * 20, MID - h / 2 + 3 + go * 10, w / 2 + 3 + go * 20, Math.min(SLOPE / 2 - 6, MID + h / 2 + 3 + go * 10), 0.5 * (1 - go));
      paint(g, e, bodies, { glow, ink: 1 });
    });

    if (go > 0) {
      slab(s, e, sheet, W, H, { thick: mix(THICK, 1.4, go), hot: 0, of: STEEL });
    }

    // Smoke stays where it was made and climbs. Sparks fly off the point that burns.
    const smoke: Puff[] = [];
    const [every, life] = [0.036, 0.16];
    for (let i = Math.floor((Math.min(p, TO) - FROM) / every); i >= 0; i--) {
      const born = FROM + i * every;
      const age = (p - born) / life;
      if (age >= 1) break;
      if (age <= 0 || age > 0.92) continue;
      const [a, b] = beam(born);
      const [sx, sy, sz] = toWorld(bed, [a * w, MID + b * h, FACE + 3]);
      smoke.push(...puff([sx + Math.sin(age * 4 + i) * 3, sy - 6 - age * 44, sz + 10], Math.sin(Math.PI * age ** 0.55) * (2.6 + age * 4.6), i));
    }
    cloud(g, e, smoke, { warm: 0.12, alpha: 0.75 });
    for (let i = Math.floor((Math.min(p, TO) - FROM) / 0.02); i >= 0; i--) {
      const born = FROM + i * 0.02;
      const age = (p - born) / 0.1;
      if (age >= 1) break;
      const [a, b] = beam(born);
      spray(s, e, toWorld(bed, [a * w, MID + b * h, FACE + 1]), 0.12 + age * 0.88, { n: 6, reach: 26, seed: i + 5, up: 0.7, size: 0.8 });
    }
    if (working) {
      halo(g, e, burn, 34, 30, 0.5 * flicker);
      const [a, b] = [spot(e, bed, [x, line, FACE + 5]), spot(e, bed, [x, line, FACE])];
      const u = b[3];
      g.lineCap = 'round';
      for (const [tone, thick] of [[rgb([255, 150, 50], 0.7), 3.4], ['#fff6dc', 1.6]] as const) {
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
        g.strokeStyle = tone;
        g.lineWidth = thick * u;
        g.stroke();
      }
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const q = (i % 2 ? 1.5 : 4.4 + (calm ? 0 : chance(Math.floor(p * 160) * 16 + i, 3) * 3.4)) * u;
        g.lineTo(b[0] + Math.cos((i / 16) * Math.PI * 2) * q, b[1] + Math.sin((i / 16) * Math.PI * 2) * q * 0.8);
      }
      g.fillStyle = '#fffbe8';
      g.fill();
    }
  },
};
const PLATE = block(1, 1, 1);
