import { chance, clamp01, easeIn, easeOut, heat, lay, mix, span, type Forge } from '../kit';
import { between, BRASS, cloud, drop, glide, halo, homeward, IRON, pit, puff, rectOn, RED, rgb, ringing, slab, SOOT, spray, standOf, STEEL, swivel, track, trapdoor, YELLOW, type Pose, type Puff, type Rgb } from '../props';
import { block, gear, INK, lathe, mul, paint, picture, place, prism, see, shadow, size, spot, toWorld, tube, turn, type Glow, type M, type Part, type Solid, type V } from '../solid';

/** Four thick pieces of the picture stand on a welding bench, are pressed together and welded along two seams. */
type Flat = readonly [number, number];
const TURN = -0.34;
const LEAN = 0.14;
/** The top of the bench, and how thick the pieces are. */
const [TOP, THICK] = [-13, 8];
const STOOD = mul(place(-2, 0, -12), turn('y', TURN));
/** The opening in the table for it. */
const RIM = rectOn(STOOD, 78, 30, [0, 0], 6);
const BENCH = block(142, 8, 44, 1.6);
const SLAB = block(148, 4, 50, 1.4);
const LEG = block(16, 4, 40, 1);
const HOLE = lathe([[2.4, 0], [2.4, -0.2]], 8);
const POST = block(8, 1, 7);
const LIP = block(12, 8, 6, 1.4);
/** A clamp: a post, a spindle through it with a pad that presses, and a wheel to turn it. The spindle lies along x. */
const ARM = block(11, 1, 12, 0);
const JAW = block(14, 14, 15, 2.4);
const SPINDLE = lathe([[2.3, -21], [2.3, 15]], 7);
const PAD = lathe([[5.4, -22], [6.4, -21], [6.4, -18.6], [3, -17]], 9);
const WHEEL = gear(5, 9, 3.6, { depth: 3.6, bevel: 0.8 });

/** Where the cuts begin and end on the edges, and where they cross. Both from 0 to 1. */
const [NORTH, SOUTH, WEST, EAST] = [0.46, 0.55, 0.54, 0.45];
const CROSS: Flat = [0.5045, 0.4946];
/** The pieces, where each comes from, how it is turned out there around x, y and z, and how high it flies over the clamps. */
const PIECES = (
  [
    { at: [[0, 0], [NORTH, 0], CROSS, [0, WEST]], from: [-190, -30, -20], turns: [0, 1.7, -0.3], arch: 16, start: 0.03 },
    { at: [[NORTH, 0], [1, 0], [1, EAST], CROSS], from: [40, -190, -30], turns: [1.5, 0.3, 0.2], arch: 0, start: 0.075 },
    { at: [[1, EAST], [1, 1], [SOUTH, 1], CROSS], from: [200, -20, 30], turns: [0, -1.9, 0.25], arch: 74, start: 0.05 },
    { at: [[SOUTH, 1], [0, 1], [0, WEST], CROSS], from: [-60, 10, 270], turns: [-1.2, -0.5, 0], arch: 26, start: 0.1 },
  ] as const
).map(({ at, ...rest }) => {
  const own = at.map(([x, y]): Flat => [x - 0.5, y - 0.5]);
  const mid = [0, 1].map((i) => own.reduce((v, q) => v + q[i]! / own.length, 0)) as unknown as Flat;
  return { ...rest, own, mid, body: prism(own, 1) };
});
const SEAMS = [
  { a: [NORTH - 0.5, -0.5], b: [SOUTH - 0.5, 0.5], from: 0.375, to: 0.55 },
  { a: [-0.5, WEST - 0.5], b: [0.5, EAST - 0.5], from: 0.585, to: 0.755 },
] as const;
/** What a seam looks like when it has lost its glow. */
const GREY: Rgb = [128, 112, 122];

/** The torch: zero is where it burns, z goes away from the sheet, and its handle leans to the right. */
const NOZZLE = lathe([[1.9, 2.6], [3.1, 5], [3.4, 13], [2.2, 14.6]], 8);
const NECK = tube([[0, 0, 13], [0.6, -0.6, 19], [3.4, -2.6, 25], [8, -6, 30], [14, -10.4, 34]], 2.2, 7);
const COLLAR = tube([[12.6, -9.4, 33.1], [16.6, -12.2, 35.6]], 4.4, 8);
const GRIP = tube([[16, -11.8, 35.2], [20, -14.6, 37.6], [34, -24.4, 46], [40, -28.6, 49.6]], (k) => 4.1 + Math.sin(k * Math.PI) * 0.9, 8);
const TAIL = tube([[39, -27.9, 49], [44, -31.4, 52]], 3.2, 8);
const TRIGGER = block(8, 2.4, 3, 0.8);
/** The way the handle points, and where it ends. */
const END: V = [44, -31.4, 52];


export const weld: Forge = {
  ms: 4700,
  still: 0.66,
  cues: [
    [0.03, 'swish'],
    [0.2, 'latch'],
    [0.255, 'latch'],
    [0.33, 'hammer'],
    [0.375, 'zap'],
    [0.46, 'zap'],
    [0.585, 'zap'],
    [0.67, 'zap'],
    [0.82, 'swish'],
    [0.94, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 104, up: 150, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(98 / W, 86 / H);
    const [w, h] = [W * k, H * k];
    const go = glide(span(p, 0.795, 0.935));
    if (go === 1) return lay(s);

    const { sunk, open } = trapdoor(p, 0.09, 0.805, 0.9);
    const jig = mul(place(0, sunk * 160), STOOD);
    // First the pieces stop a little apart, then the clamps close, and they clap together.
    const press = track(p, [0.255, 0], [0.3, 0.55], [0.33, 1, drop], [0.775, 1], [0.815, 0]);
    const gap = (1 - press) * 4.4 * (p < 0.6 ? 1 : 0);
    const jolt = calm ? 0 : ringing(span(p, 0.33, 0.42), 2) * 1.6;
    const leant = mul(place(0, TOP + jolt * 0.4, 6), turn('x', (-LEAN * Math.PI) / 2), place(0, -h / 2, 0));
    // Where the sheet stands. The bench leaves without it.
    const front = mul(STOOD, leant);
    const on = (body: Solid, x: number, y: number, z: number, of: Part['of'], ...more: readonly M[]): Part => ({ body, m: mul(jig, place(x, y, z), ...more), of });

    const bench = [...[-1, 1].map((x) => on(LEG, x * 54, -2, 0, SOOT)), on(BENCH, 0, -6, 0, IRON), on(SLAB, 0, -11, 0, STEEL)];
    if (sunk < 1) shadow(g, e, [bench[2]!, ...(go < 0.3 && p >= 0.33 ? [{ body: PLATE, m: mul(front, size(w, h, THICK)), of: STEEL }] : [])], { alpha: 0.42 });
    const clamp = (side: number): Part[] => {
      const x = side * (w / 2 + 17);
      const y = -h * 0.42;
      const slide = mix(9, 0.5, press) + (press > 0.99 ? jolt * 0.3 : 0);
      const along = mul(jig, place(x + side * slide, TOP + y, 2), turn('z', (-side * Math.PI) / 2));
      const spun = press * 9 * side;
      return [
        on(ARM, x, TOP + (y - 7) / 2 + 2, 2, IRON, size(1, -y + 3, 1)),
        { body: PAD, m: along, of: STEEL },
        { body: SPINDLE, m: along, of: STEEL },
        on(JAW, x, TOP + y, 2, RED),
        { body: WHEEL, m: mul(along, place(0, 16, 0), turn('x', Math.PI / 2), turn('z', spun)), of: YELLOW },
      ];
    };
    // The last piece comes from in front of the lips and is set down behind them.
    const lips = (): void => paint(g, e, [-1, 1].map((x) => on(LIP, x * w * 0.3, TOP - 3.6, 11, RED)));
    const clamps = (): void => {
      const right = clamp(1);
      paint(g, e, [right[1]!, right[2]!, right[0]!, right[3]!, right[4]!], { ink: 1 });
      if (p > 0.245) lips();
    };
    pit(g, e, RIM, open, sunk, () => {
      paint(g, e, bench);
      paint(g, e, [-62, -31, 0, 31, 62].map((x) => on(HOLE, x, TOP, 18, () => '#1a0f18')), { ink: 0.3 });
      // Behind the sheet two posts lean as it does.
      paint(g, e, [-1, 1].map((x): Part => ({ body: POST, m: mul(jig, leant, place(x * w * 0.3, h * 0.08, -THICK - 3.5), size(1, h * 0.84, 1)), of: IRON })));
      if (p <= 0.245) lips();
      // Seen from the right, the inner parts of the left clamp are nearer than its wheel, and those of the right one farther.
      const left = clamp(-1);
      paint(g, e, [left[4]!, left[0]!, left[2]!, left[3]!, left[1]!], { ink: 1 });
      if (sunk > 0) clamps();
    });

    /** From a place on the sheet, -0.5 to 0.5, to the page. `m` is the plane of the picture in units. */
    const at = (m: M, [x, y]: Flat): readonly [number, number, number, number] => spot(e, m, [x * w, y * h, 0]);
    if (p < 0.33) {
      const flying = PIECES.map((piece) => {
        const q = span(p, piece.start, piece.start + 0.165);
        const near = easeOut(q) * 0.6 + glide(q) * 0.4;
        const far = 1 - near;
        const [cx, cy] = [piece.mid[0] * w, piece.mid[1] * h];
        const push: Flat = [Math.sign(piece.mid[0]) * gap, Math.sign(piece.mid[1]) * gap - Math.max(0, Math.sign(piece.mid[1])) * gap];
        const m = mul(place(piece.from[0] * far, piece.from[1] * far - Math.sin(near ** 1.4 * Math.PI) * piece.arch, piece.from[2] * far), front, place(push[0] + cx, push[1] + cy, 0), turn('y', piece.turns[1] * far), turn('x', piece.turns[0] * far), turn('z', piece.turns[2] * far), place(-cx, -cy, 0));
        return { piece, m, q, near: see(e, toWorld(m, [cx, cy, 0]))[2] };
      }).filter(({ q }) => q > 0);
      const plate = ({ piece, m }: (typeof flying)[number]): Part => ({ body: piece.body, m: mul(m, place(0, 0, -THICK / 2), size(w, h, THICK)), of: STEEL });
      shadow(g, e, flying.filter(({ q }) => q > 0.45).map(plate), { alpha: 0.3 });
      for (const one of flying.sort((a, b) => a.near - b.near)) {
        const { piece, m } = one;
        paint(g, e, [plate(one)], { ink: 1 });
        const outline = piece.own.map((v) => at(m, v));
        if (area(outline) <= 0) continue;
        g.save();
        g.beginPath();
        for (const v of outline) g.lineTo(v[0], v[1]);
        g.closePath();
        g.clip();
        picture(g, e, m, s.meme, w, h, [0, 0, 0], { strips: 10 });
        // The edges are ground bright for the seam.
        g.beginPath();
        for (const v of outline) g.lineTo(v[0], v[1]);
        g.closePath();
        g.lineWidth = 3.4 * outline[0]![3];
        g.strokeStyle = 'rgb(196 180 182)';
        g.stroke();
        g.restore();
      }
    }
    const whole = go > 0 ? swivel(homeward(st, { at: toWorld(front, [0, 0, 0]), lean: LEAN, k } satisfies Pose, go, 6), TURN * (1 - go)) : mul(front, size(k));
    if (p >= 0.33) {
      slab(s, e, whole, W, H, { thick: mix(THICK, 1.4, go), hot: 0, of: STEEL });
      seams(p, 1 - glide(span(p, 0.83, 0.925)));
    }
    if (sunk === 0) clamps();

    // The torch comes from the right, runs down the first seam, hops over to the second one and leaves.
    const run = (q: number): Flat => {
      const hop = glide(span(q, SEAMS[0].to, SEAMS[1].from));
      const { a, b, from, to } = hop > 0 ? SEAMS[1] : SEAMS[0];
      const t = span(q, from, to);
      if (hop > 0 && hop < 1) return [mix(SEAMS[0].b[0], SEAMS[1].a[0], hop), mix(SEAMS[0].b[1], SEAMS[1].a[1], hop)];
      return [mix(a[0], b[0], t), mix(a[1], b[1], t)];
    };
    const burning = SEAMS.some(({ from, to }) => p >= from && p <= to);
    const here = run(p);
    const hop = Math.sin(Math.PI * span(p, SEAMS[0].to, SEAMS[1].from));
    const gone = 1 - glide(span(p, 0.265, 0.372)) + easeIn(span(p, 0.76, 0.86));
    const plane = mul(front, place(here[0] * w, here[1] * h, 0));
    const trail = (every: number, life: number, each: (born: number, age: number, from: V, i: number) => void): void => {
      for (const { from, to } of SEAMS)
        for (let i = Math.floor((Math.min(p, to) - from) / every); i >= 0; i--) {
          const born = from + i * every;
          const age = (p - born) / life;
          if (age >= 1) break;
          const [x, y] = run(born);
          each(born, age, toWorld(front, [x * w, y * h, 2]), i + Math.round(from * 100));
        }
    };
    const smoke: Puff[] = [];
    trail(0.026, 0.155, (_, age, [x, y, z], i) => {
      if (age > 0.02 && age < 0.95) smoke.push(...puff([x + Math.sin(age * 4 + i) * 4 - age * 6, y - 5 - age * 52, z], Math.sin(Math.PI * age ** 0.55) * (2.6 + age * 5.4), i));
    });
    cloud(g, e, smoke, { warm: 0.1, alpha: 0.72 });
    const flicker = calm ? 0.85 : 0.84 + 0.16 * Math.sin(p * 290) * Math.sin(p * 113 + 1);
    const spotAt = toWorld(plane, [0, 0, 1]);
    if (burning) halo(g, e, spotAt, 46, 42, 0.3 * flicker, [150, 186, 255]);
    if (burning) halo(g, e, spotAt, 24, 22, 0.75 * flicker, [255, 196, 120]);

    if (gone < 1) {
      const m = mul(place(gone * 170, -gone * 60, gone * 50), plane, place(0, 0, 0.6 + hop * 14), turn('z', track(p, [0.54, 0.25], [0.6, -0.12]) + gone * 0.5), turn('y', -gone * 0.6));
      const glow: Glow | undefined = burning ? { at: toWorld(m, [0, 0, 0]), reach: 34, k: 0.9 * flicker } : undefined;
      // The cable leaves the handle in its direction, hangs through, and rises again to where it comes from.
      const [a, b] = [toWorld(m, END), toWorld(m, [END[0] * 1.6, END[1] * 1.6, END[2] * 1.35])];
      const far: V = [205, -128, -20];
      const cable = tube(
        Array.from({ length: 13 }, (_, i): V => {
          const t = i / 12;
          const c = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3] as const;
          return [0, 1, 2].map((j) => a[j]! * c[0] + b[j]! * c[1] + [135, -18, 40][j]! * c[2] + far[j]! * c[3]) as unknown as V;
        }),
        2.3,
        6,
      );
      paint(g, e, [
        { body: cable, of: SOOT },
        { body: TAIL, m, of: SOOT },
        { body: GRIP, m, of: RED },
        { body: TRIGGER, m: mul(m, place(24.5, -12.6, 40), turn('z', -0.6)), of: SOOT },
        { body: COLLAR, m, of: IRON },
        { body: NECK, m, of: STEEL },
        { body: NOZZLE, m: mul(m, turn('x', -Math.PI / 2)), of: BRASS },
      ], { glow });
    }
    trail(0.016, 0.13, (_, age, from, i) => spray(s, e, from, 0.1 + age * 0.9, { n: 8, reach: 44, seed: i, up: 0.62, size: 0.8 }));
    if (burning) {
      const [x, y, , u] = see(e, spotAt);
      for (const [r, tone] of [[1.5, rgb([190, 214, 255], 0.75)], [1, '#ffffff']] as const) {
        g.beginPath();
        for (let i = 0; i < 18; i++) {
          const q = (i % 2 ? 1.8 : 5 + (calm ? 0 : chance(Math.floor(p * 170) * 18 + i, 3) * 5)) * u * r;
          g.lineTo(x + Math.cos((i / 18) * Math.PI * 2) * q, y + Math.sin((i / 18) * Math.PI * 2) * q);
        }
        g.closePath();
        g.fillStyle = tone;
        g.fill();
      }
    }

    /** The cuts, and over them as many drops of metal as have been laid. `left` is what the grinding has not taken yet. */
    function seams(now: number, left: number): void {
      if (left <= 0) return;
      const stroke = (v: readonly (readonly number[])[], width: number, tone: string): void => {
        g.beginPath();
        for (const q of v) g.lineTo(q[0]!, q[1]!);
        g.lineWidth = width * v[0]![3]!;
        g.strokeStyle = tone;
        g.stroke();
      };
      g.save();
      g.globalAlpha *= left;
      const m = go > 0 ? mul(whole, size(1 / k)) : front;
      for (const { a, b, from, to } of SEAMS) {
        const line = [at(m, a), at(m, b)];
        stroke(line, 3.6, 'rgb(176 160 164)');
        stroke(line, 1.1, INK);
        const done = span(now, from, to);
        if (done <= 0) continue;
        const n = Math.round(Math.hypot((b[0] - a[0]) * w, (b[1] - a[1]) * h) / 2.5);
        const point = (i: number): readonly [number, number, number, number] => at(m, [mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)]);
        // The metal on both sides glows too, wider and shorter than the seam.
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 14 && i / 14 < done; i++) {
          const end = Math.min(done, (i + 1) / 14);
          const cold = clamp01((now - mix(from, to, (i / 14 + end) / 2)) / 0.12);
          stroke([point((i / 14) * n), point(end * n)], 9, rgb([232, 70, 14], 0.42 * (1 - cold)));
        }
        g.globalCompositeOperation = 'source-over';
        const slope = Math.atan2(line[1]![1] - line[0]![1], line[1]![0] - line[0]![0]);
        for (let i = 0; i <= Math.floor(done * n); i++) {
          const cold = clamp01((now - mix(from, to, i / n)) / 0.2);
          const [x, y, , u] = point(i);
          const tone = cold < 0.75 ? heat(1.02 - cold * 0.95) : rgb(between([134, 42, 24], GREY, (cold - 0.75) * 4));
          g.beginPath();
          g.ellipse(x, y, 2.1 * u, 2.5 * u, slope, 0, Math.PI * 2);
          g.fillStyle = cold > 0.5 ? 'rgb(60 38 48)' : heat(0.62 - cold * 0.5);
          g.fill();
          g.beginPath();
          g.ellipse(x - 0.3 * u, y - 0.3 * u, 1.6 * u, 1.9 * u, slope, 0, Math.PI * 2);
          g.fillStyle = tone;
          g.fill();
        }
      }
      g.restore();
    }
  },
};
const PLATE = block(1, 1, 1);
/** Twice what an outline on the page covers, below zero when it is seen from behind. */
const area = (at: readonly (readonly number[])[]): number => at.reduce((v, a, i) => v + a[0]! * at[(i + 1) % at.length]![1]! - at[(i + 1) % at.length]![0]! * a[1]!, 0);
