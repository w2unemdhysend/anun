import { CHANNELS, MOTION, WAVES, type Waves } from './motion';

/**
 * The strides of motion.ts, looked up. Everybody has a style: how they walk, trot and run, and between two of these speeds they do a bit of both.
 * All of it is a round that begins when the right foot comes down; each foot has a round of its own that begins when that foot comes down.
 */
const { cos, sin, PI, max, min, floor, exp } = Math;
export type GaitId = keyof typeof MOTION;
/** Slow, middling and fast, by the speed of a man in metres a second. */
export type Style = readonly GaitId[];

const N = 64;
/** The numbers of the body, before those of the feet: see CHANNELS. */
export const BODY = 24;
/** Places in the numbers of a body. */
export const [B_LIFT, B_SWAY, B_HIPS, B_CHEST, B_HEAD, B_HAND_R, B_ELBOW_R, B_HAND_L, B_ELBOW_L] = [0, 1, 3, 6, 9, 12, 15, 18, 21] as const;
/** Of the way from one place to the next, how high, how far the heel is raised (degrees), how far ahead of the hips (of a stride), and how far it has rolled over its ball (metres). */
const FOOT = 5;

interface Table {
  readonly speed: number;
  readonly stands: number;
  readonly other: number;
  /** N + 1 moments of BODY numbers, less their middle, except for the height and for the arms. */
  readonly body: Float32Array;
  readonly mean: Float32Array;
  readonly feet: readonly [Float32Array, Float32Array];
  /** Where a foot comes down: so far ahead of the hips, as a part of the way that they make while it stands. */
  readonly reach: number;
}
const part = (a: number): number => a - floor(a);
/** The ankle goes over the ball of the foot when the heel is raised: ahead and up, metres for a man. */
const [LONG, HIGH] = [0.125, 0.085];
export const rolled = (deg: number): number => {
  const a = (max(0, deg) * PI) / 180;
  return LONG * (1 - cos(a)) + HIGH * sin(a);
};

/** Turns are written in tenths of a degree, lengths in millimetres. */
const unit = (n: number): number => (/^(hip|chest|head|rt|lt)/.test(CHANNELS[n]!) ? 10 : 1000);

function build(w: Waves): Table {
  const nums = w.waves.split(' ').map(Number);
  const per = WAVES * 2 + 1;
  const at = (n: number, x: number): number => {
    let v = nums[n * per]!;
    for (let k = 1; k <= WAVES; k++) v += nums[n * per + k * 2 - 1]! * cos(2 * PI * k * x) + nums[n * per + k * 2]! * sin(2 * PI * k * x);
    return v / unit(n);
  };
  const body = new Float32Array((N + 1) * BODY);
  const mean = new Float32Array(BODY);
  for (let n = 0; n < BODY; n++) {
    mean[n] = nums[n * per]! / unit(n);
    const less = n === B_LIFT || n >= B_HAND_R ? 0 : mean[n]!;
    for (let i = 0; i <= N; i++) body[i * BODY + n] = at(n, i / N) - less;
  }
  const s = w.stands;
  let reach = 0;
  const feet = [0, 1].map((side) => {
    const o = BODY + side * 4;
    const out = new Float32Array((N + 1) * FOOT);
    const off = side ? w.other : 0;
    const ahead = (x: number): number => at(o, x + off);
    const raised = (x: number): number => at(o + 3, x + off);
    // In the world: what the hips make and what the foot makes against them.
    const made = (x: number): number => (ahead(x) - ahead(0)) / w.stride + x;
    let low = 9;
    for (let i = 0; i <= s * N; i++) low = min(low, at(o + 2, i / N + off));
    const way = new Float32Array(N + 1);
    // Whoever walks backwards comes down on the ball, and the heel after it.
    const come = rolled(raised(0));
    for (let i = 0; i <= N; i++) {
      const x = i / N;
      // While it stands it only turns over its ball, whatever the take did. The way to the next place it makes as the take did.
      out[i * FOOT + 4] = rolled(raised(min(x, s))) - come;
      way[i] = x <= s ? 0 : max(0, (made(x) - made(s)) / (1 - made(s)));
      out[i * FOOT + 1] = max(0, at(o + 2, x + off) - low);
      out[i * FOOT + 2] = raised(x);
      out[i * FOOT + 3] = ahead(x) / w.stride;
    }
    // No corner where it leaves the ground. What stands is not touched.
    for (let k = 0; k < 3; k++) {
      const was = way.slice();
      for (let i = Math.ceil(s * N); i < N; i++) way[i] = was[i - 1]! * 0.25 + was[i]! * 0.5 + was[i + 1]! * 0.25;
    }
    for (let i = 0; i <= N; i++) out[i * FOOT] = way[i]!;
    reach += ahead(0) / (s * w.stride) / 2;
    return out;
  }) as [Float32Array, Float32Array];
  return { speed: w.speed, stands: s, other: w.other, body, mean, feet, reach };
}
const tables: Partial<Record<GaitId, Table>> = {};
const table = (g: GaitId): Table => (tables[g] ??= build(MOTION[g]));

/** How one moves at some speed: a bit of one gait and a bit of the next. Filled again for every picture. */
export class Gait {
  private a!: Table;
  private b!: Table;
  private k = 0;
  stands = 0.6;
  /** When the left foot comes down. */
  other = 0.5;
  reach = 0.5;
  constructor(private readonly style: Style) {
    this.at(0);
  }
  at(v: number): this {
    const { style } = this;
    let i = 0;
    while (i < style.length - 2 && v > table(style[i + 1]!).speed) i++;
    const a = (this.a = table(style[i]!));
    const b = (this.b = table(style[min(i + 1, style.length - 1)]!));
    // No corner where one pair of gaits hands over to the next, for whoever stops goes through all of them in a tenth of a second.
    const q = a === b ? 0 : max(0, min(1, (v - a.speed) / (b.speed - a.speed)));
    const k = (this.k = q * q * (3 - 2 * q));
    // Faster than anybody was filmed: the feet are on the ground for a shorter time still.
    this.stands = (a.stands + (b.stands - a.stands) * k) * (v > b.speed ? (b.speed / v) ** 0.55 : 1);
    this.other = a.other + (b.other - a.other) * k;
    this.reach = a.reach + (b.reach - a.reach) * k;
    return this;
  }
  /** How the body is at this moment of the round. */
  body(phase: number, out: Float32Array): void {
    const { a, b, k } = this;
    look(a.body, BODY, part(phase), out, 1 - k, false);
    if (k > 0) look(b.body, BODY, part(phase), out, k, true);
  }
  /** Where the hands are on the average. */
  middle(n: number): number {
    return this.a.mean[n]! + (this.b.mean[n]! - this.a.mean[n]!) * this.k;
  }
  /** How a foot is at this moment of its own round. `much`, `more`: for whoever does two things at once. */
  foot(side: 0 | 1, own: number, out: Float32Array, much = 1, more = false): void {
    const { a, b, k, stands } = this;
    look(a.feet[side], FOOT, warp(own, stands, a.stands), out, (1 - k) * much, more);
    if (k > 0) look(b.feet[side], FOOT, warp(own, stands, b.stands), out, k * much, true);
  }
}
/** The same moment for somebody whose foot stands for another part of the round. */
const warp = (x: number, from: number, to: number): number => (x < from ? (x / from) * to : to + ((x - from) / (1 - from)) * (1 - to));

function look(t: Float32Array, wide: number, x: number, out: Float32Array, k: number, more: boolean): void {
  const q = max(0, min(1, x)) * N;
  const i = min(N - 1, floor(q));
  const f = q - i;
  const o = i * wide;
  for (let n = 0; n < wide; n++) {
    const v = (t[o + n]! + (t[o + wide + n]! - t[o + n]!) * f) * k;
    out[n] = more ? out[n]! + v : v;
  }
}
export const softly = (fast: number, dt: number): number => 1 - exp(-fast * dt);
