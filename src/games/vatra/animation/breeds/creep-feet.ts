import { hypot } from './creep-bones';
import { stepped, type Step } from '../steps';
import { floor, max, min, sin, PI } from './beast-bones';

/**
 * Any number of feet that stand in the world. One that carries does not move at all; it goes when it is its turn and it stands wrong, or when the body
 * has left it behind. Whoever has eight of them goes on four at a time.
 */
export class Planted {
  /** Where each foot is, three numbers each. */
  readonly now: Float64Array;
  /** Where each should stand, given anew for every picture: x and z. */
  readonly home: Float64Array;
  private readonly from: Float64Array;
  /** How far a step is: 1 it stands. */
  readonly over: Float64Array;
  private readonly long: Float64Array;
  /** Not on the ground at all: somebody else moves it. */
  readonly free: Uint8Array;
  private readonly was: Float64Array;
  /** Rounds of the gait. Each foot begins its step when `clock + turns[i]` passes a whole number. */
  clock: number;
  /** How far the worst one stands from its place. */
  worst = 0;
  readonly step: Step;

  /** high: how far a foot is lifted; reach: farther than that it cannot stand from its place; often: metres of one round, for slow and for each metre a second more. */
  constructor(readonly n: number, private readonly turns: readonly number[], readonly high: number, readonly reach: number, readonly often: readonly [number, number], step: Omit<Step, 'x' | 'y' | 'z' | 'left' | 'fast' | 'id'>, seed: number) {
    this.now = new Float64Array(n * 3);
    this.from = new Float64Array(n * 3);
    this.home = new Float64Array(n * 2);
    this.over = new Float64Array(n).fill(1);
    this.long = new Float64Array(n).fill(0.12);
    this.free = new Uint8Array(n);
    this.was = new Float64Array(n);
    this.clock = seed;
    this.step = { ...step, id: 0, x: 0, y: 0, z: 0, left: false, fast: 0 };
  }
  shift(x: number, y: number, z: number): void {
    for (let i = 0; i < this.n * 3; i += 3)
      for (const a of [this.now, this.from]) {
        a[i]! += x;
        a[i + 1]! += y;
        a[i + 2]! += z;
      }
  }
  /** All of them at home at once. */
  settle(under: (x: number, z: number) => number): void {
    for (let i = 0; i < this.n; i++) {
      this.over[i] = 1;
      this.free[i] = 0;
      this.now[i * 3] = this.home[i * 2]!;
      this.now[i * 3 + 2] = this.home[i * 2 + 1]!;
      this.now[i * 3 + 1] = under(this.home[i * 2]!, this.home[i * 2 + 1]!);
      this.was[i] = floor(this.clock + this.turns[i]!);
    }
  }
  /** Somebody else has moved this foot until now, it is here, and comes down. */
  lands(i: number, x: number, y: number, z: number, long: number): void {
    this.free[i] = 0;
    this.now[i * 3] = x;
    this.now[i * 3 + 1] = y;
    this.now[i * 3 + 2] = z;
    this.begin(i, long);
  }
  private begin(i: number, long: number): void {
    this.over[i] = 0;
    this.long[i] = long;
    for (let q = i * 3; q < i * 3 + 3; q++) this.from[q] = this.now[q]!;
  }
  /** vx, vz: how fast the body goes in the world; spin: how fast it turns; loud: which feet are heard, id: whose. */
  move(dt: number, vx: number, vz: number, spin: number, size: number, under: (x: number, z: number) => number, id: number, loud: (i: number) => boolean): void {
    const now = this.now;
    const home = this.home;
    const over = this.over;
    const from = this.from;
    const v = hypot(vx, vz);
    const round = (this.often[0] + this.often[1] * v) * size;
    let rate = v / round + min(3, Math.abs(spin)) * 0.45;
    if (rate < 1.5 && this.worst > 0.11 * size) rate = 1.5;
    this.clock += rate * dt;
    // In the air for nearly half of a round, but never so long that one sees it hang there.
    const swing = max(0.085, min(0.2, 0.48 / max(rate, 0.1)));
    const lead = min(0.32, 0.30 / max(rate, 1));
    this.worst = 0;
    for (let i = 0; i < this.n; i++) {
      const turn = floor(this.clock + this.turns[i]!);
      const mine = turn !== this.was[i];
      this.was[i] = turn;
      if (this.free[i]) continue;
      const p = i * 3;
      const tx = home[i * 2]! + vx * lead;
      const tz = home[i * 2 + 1]! + vz * lead;
      if (over[i]! >= 1) {
        const off = hypot(home[i * 2]! - now[p]!, home[i * 2 + 1]! - now[p + 2]!);
        this.worst = max(this.worst, off);
        if ((mine && off > 0.045 * size) || off > this.reach * size) this.begin(i, off > this.reach * size ? min(swing, 0.1) : swing);
      }
      if (over[i]! < 1) {
        const k = (over[i] = min(1, over[i]! + dt / this.long[i]!));
        const e = k * k * (3 - 2 * k);
        const g = under(tx, tz);
        now[p] = from[p]! + (tx - from[p]!) * e;
        now[p + 2] = from[p + 2]! + (tz - from[p + 2]!) * e;
        now[p + 1] = from[p + 1]! + (g - from[p + 1]!) * e + this.high * size * sin(PI * k) * min(1, 0.35 + 1.6 * hypot(tx - from[p]!, tz - from[p + 2]!));
        if (k >= 1 && loud(i)) {
          const s = this.step;
          s.id = id;
          s.x = now[p]!;
          s.y = now[p + 1]!;
          s.z = now[p + 2]!;
          s.left = i * 2 >= this.n;
          s.fast = min(1, v / 5);
          stepped({ ...s });
        }
      }
    }
  }
}
