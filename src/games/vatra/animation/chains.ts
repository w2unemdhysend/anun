/**
 * Cloth, hair and iron links that hang: a few points one below the other, each at its distance from the one above. They have weight, all of
 * them pull at each other, and the air holds back what stands across it. Everything is counted in metres of the world.
 */
const { exp, max, sin, sqrt, min, ceil } = Math;
/** No step is longer than that, or long hangings would stretch. */
const FINE = 1 / 75;
/** How soon a hold that goes on evenly is taken for one that rests, per second. What is quicker than that are steps and jolts. */
const EVEN = 7;

export interface Fabric {
  /** How strongly the air holds what stands across it. It grows with the square of the speed, so slow cloth swings and fast cloth flies. Per metre. */
  air: number;
  /** Metres a second and second downwards. */
  fall: number;
  /** How stiff it is: it wants to go on the way the piece above it goes. Per second squared. */
  stiff: number;
  /** How soon it stops to swing, per second, and how soon it stops to bend to and fro. */
  calm: number;
  dull: number;
  /** How much of the jolts of its hold it goes along with as if it was sewn to it: on the level, and up and down. The rest makes it swing. */
  held: readonly [level: number, up: number];
}
export const WOOL: Fabric = { air: 0.23, fall: 13, stiff: 22, calm: 3.4, dull: 13, held: [0.84, 0.8] };
export const RAGS: Fabric = { air: 0.24, fall: 11, stiff: 20, calm: 3, dull: 12, held: [0.7, 0.8] };
export const HAIR: Fabric = { air: 0.16, fall: 11, stiff: 90, calm: 4, dull: 18, held: [0.7, 0.75] };
export const IRON: Fabric = { air: 0.01, fall: 14, stiff: 1, calm: 0.5, dull: 1.5, held: [0, 0] };

/** Says where a point may not be: writes the place it is pushed to into `at[o..o+2]`. */
export type Keep = (at: Float32Array, o: number, i: number) => void;

export class Chain {
  /** Places and speeds of the points, the one it hangs on first. */
  readonly at: Float32Array;
  private readonly v: Float32Array;
  /** Where they are about to be, and how hard each piece is pulled. */
  private readonly to: Float32Array;
  private readonly line: Float32Array;
  private readonly pull: Float32Array;
  private readonly part: Float32Array;
  /** How fast the hold goes on, without its steps and jolts. */
  readonly even = new Float32Array(3);
  /** The air behind whoever runs goes to and fro by so many metres a second, and that runs down along it: then where it is in its round. */
  readonly wake = new Float32Array(4);
  private known = false;

  constructor(
    readonly n: number,
    /** Metres from one point to the next. */
    public piece: number,
    readonly of: Fabric,
  ) {
    this.at = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.to = new Float32Array(n * 3);
    this.line = new Float32Array(n * 3);
    this.pull = new Float32Array(n + 1);
    this.part = new Float32Array(n + 1);
  }

  lose(): void {
    this.known = false;
  }
  /** A blast, or a sudden pull. Metres a second. */
  push(x: number, y: number, z: number): void {
    const { v, n } = this;
    for (let i = 1; i < n; i++) {
      const k = i / (n - 1);
      v[i * 3] = v[i * 3]! + x * k;
      v[i * 3 + 1] = v[i * 3 + 1]! + y * k;
      v[i * 3 + 2] = v[i * 3 + 2]! + z * k;
    }
  }

  /**
   * It hangs on (x, y, z) now, where it leaves its hold in the direction (dx, dy, dz). The wind blows with (wx, wy, wz).
   */
  step(dt: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, wx: number, wy: number, wz: number, keep: Keep | null = null): void {
    const { at, v, n, piece, of } = this;
    const gone = this.known ? sqrt((at[0]! - x) ** 2 + (at[1]! - y) ** 2 + (at[2]! - z) ** 2) : 99;
    if (gone > 2.5) {
      // Somewhere else all at once: it hangs there as if it always had.
      this.known = true;
      this.even.fill(0);
      for (let i = 0; i < n; i++) {
        at[i * 3] = x + dx * piece * i;
        at[i * 3 + 1] = y + dy * piece * i;
        at[i * 3 + 2] = z + dz * piece * i;
        v[i * 3] = v[i * 3 + 1] = v[i * 3 + 2] = 0;
        if (keep && i) keep(at, i * 3, i);
      }
      return;
    }
    if (dt <= 0) return;
    const { even, wake } = this;
    const many = min(4, ceil(dt / FINE));
    const h = dt / many;
    const [gx, gy, gz] = [(x - at[0]!) / dt, (y - at[1]!) / dt, (z - at[2]!) / dt];
    const [soon, calm, dull] = [1 - exp(-EVEN * h), 1 - exp(-of.calm * h), 1 - exp(-of.dull * h)];
    const [level, up] = [of.held[0] * h, of.held[1] * h];
    const bend = of.stiff * h;
    for (let k = 1; k <= many; k++) {
      at[0] = x - gx * h * (many - k);
      at[1] = y - gy * h * (many - k);
      at[2] = z - gz * h * (many - k);
      // Steps and jolts of the hold take the whole of it along.
      const [jx, jy, jz] = [(gx - even[0]!) * level, (gy - even[1]!) * up, (gz - even[2]!) * level];
      even[0] = even[0]! + (gx - even[0]!) * soon;
      even[1] = even[1]! + (gy - even[1]!) * soon;
      even[2] = even[2]! + (gz - even[2]!) * soon;
      for (let i = 1; i < n; i++) {
        const o = i * 3;
        at[o] = at[o]! + jx;
        at[o + 1] = at[o + 1]! + jy;
        at[o + 2] = at[o + 2]! + jz;
      }
      for (let i = 1; i < n; i++) {
        const o = i * 3;
        // Which way this piece goes, and how much of the air comes across it.
        const [ux, uy, uz] = [(at[o]! - at[o - 3]!) / piece, (at[o + 1]! - at[o - 2]!) / piece, (at[o + 2]! - at[o - 1]!) / piece];
        const e = sin(wake[3]! - i * 1.1);
        let [rx, ry, rz] = [v[o]! - wx - wake[0]! * e, v[o + 1]! - wy - wake[1]! * e, v[o + 2]! - wz - wake[2]! * e];
        const along = rx * ux + ry * uy + rz * uz;
        [rx, ry, rz] = [rx - ux * along, ry - uy * along, rz - uz * along];
        const q = of.air * sqrt(rx * rx + ry * ry + rz * rz) * h;
        const held = q / (1 + q);
        // As the piece above it, a little: the first one as its hold says.
        const [ex, ey, ez] = i > 1 ? [2 * at[o - 3]! - at[o - 6]!, 2 * at[o - 2]! - at[o - 5]!, 2 * at[o - 1]! - at[o - 4]!] : [at[0]! + dx * piece, at[1]! + dy * piece, at[2]! + dz * piece];
        v[o] = v[o]! - rx * held - (v[o]! - even[0]!) * calm + (ex - at[o]!) * bend;
        v[o + 1] = v[o + 1]! - ry * held - (v[o + 1]! - even[1]!) * calm + (ey - at[o + 1]!) * bend - of.fall * h;
        v[o + 2] = v[o + 2]! - rz * held - (v[o + 2]! - even[2]!) * calm + (ez - at[o + 2]!) * bend;
      }
      // What bends to and fro soon goes on as one. Nothing is lost or won by that but the bending.
      for (let c = 0; c < 3; c++) {
        v[3 + c] = v[3 + c]! - (v[3 + c]! - even[c]!) * dull * 0.3;
        for (let i = 2; i < n; i++) {
          const o = i * 3 + c;
          const above = i > 2 ? v[o - 6]! : even[c]!;
          const d = ((v[o]! - 2 * v[o - 3]! + above) * dull) / (i > 2 ? 6 : 5);
          v[o] = v[o]! - d;
          v[o - 3] = v[o - 3]! + 2 * d;
          if (i > 2) v[o - 6] = v[o - 6]! - d;
        }
      }
      this.reach(h);
      for (let i = 1; i < n; i++) {
        const o = i * 3;
        const { to } = this;
        for (let c = 0; c < 3; c++) v[o + c] = clip((to[o + c]! - at[o + c]!) / h);
        [at[o], at[o + 1], at[o + 2]] = [to[o]!, to[o + 1]!, to[o + 2]!];
        if (keep) {
          keep(at, o, i);
          // What it lies on takes away how fast it came, and gives it nothing.
          const [mx, my, mz] = [at[o]! - to[o]!, at[o + 1]! - to[o + 1]!, at[o + 2]! - to[o + 2]!];
          const m = mx * mx + my * my + mz * mz;
          // Never more than it was moved: into something soft it sinks and slows down.
          const into = m > 1e-12 ? max(min(0, v[o]! * mx + v[o + 1]! * my + v[o + 2]! * mz) / m, -1 / h) : 0;
          v[o] = v[o]! - mx * into;
          v[o + 1] = v[o + 1]! - my * into;
          v[o + 2] = v[o + 2]! - mz * into;
        }
        const [ex, ey, ez] = [at[o]! - at[o - 3]!, at[o + 1]! - at[o - 2]!, at[o + 2]! - at[o - 1]!];
        const l = piece / (sqrt(ex * ex + ey * ey + ez * ez) || 1e-6);
        at[o] = at[o - 3]! + ex * l;
        at[o + 1] = at[o - 2]! + ey * l;
        at[o + 2] = at[o - 1]! + ez * l;
      }
    }
  }

  /**
   * Where the points get to in `h` seconds, so that each stays at its distance from the next. All pieces are asked at once: each point pulls
   * at the one above it as hard as at the one below. Asked one after the other from above, the lowest would be thrown about like the end of a whip.
   */
  private reach(h: number): void {
    const { at, v, to, line, pull, part, n, piece } = this;
    for (let c = 0; c < 3; c++) to[c] = at[c]!;
    for (let o = 3; o < n * 3; o++) to[o] = at[o]! + v[o]! * h;
    for (let turn = 0; turn < 3; turn++) {
      // A chain of equations, each of which knows only its neighbours: once down, once up.
      let before = 0;
      for (let i = 1; i < n; i++) {
        const o = i * 3;
        const [ex, ey, ez] = [to[o]! - to[o - 3]!, to[o + 1]! - to[o - 2]!, to[o + 2]! - to[o - 1]!];
        const l = sqrt(ex * ex + ey * ey + ez * ez) || 1e-6;
        [line[o], line[o + 1], line[o + 2]] = [ex / l, ey / l, ez / l];
        const side = i > 1 ? -(line[o]! * line[o - 3]! + line[o + 1]! * line[o - 2]! + line[o + 2]! * line[o - 1]!) : 0;
        const whole = (i > 1 ? 2 : 1) - side * (i > 1 ? part[i - 1]! : 0);
        pull[i] = (l - piece - side * before) / whole;
        before = pull[i]!;
        // The next one asks how much of this one is in it.
        const next = o + 3;
        if (i < n - 1) {
          const [fx, fy, fz] = [to[next]! - to[o]!, to[next + 1]! - to[o + 1]!, to[next + 2]! - to[o + 2]!];
          const m = sqrt(fx * fx + fy * fy + fz * fz) || 1e-6;
          part[i] = -(line[o]! * fx + line[o + 1]! * fy + line[o + 2]! * fz) / m / whole;
        }
      }
      for (let i = n - 2; i > 0; i--) pull[i] = pull[i]! - part[i]! * pull[i + 1]!;
      pull[n] = 0;
      for (let i = 1; i < n; i++) {
        const o = i * 3;
        for (let c = 0; c < 3; c++) to[o + c] = to[o + c]! - pull[i]! * line[o + c]! + (i < n - 1 ? pull[i + 1]! * line[o + 3 + c]! : 0);
      }
    }
  }

  /**
   * The joint of the piece `i`, for corners that are counted from the hold: its own -y runs down along the piece, its own x is as
   * near as can be to (rx, ry, rz). `o` gets three rows of four. `base` is where the space of the figure begins in the world.
   */
  joint(i: number, rx: number, ry: number, rz: number, o: number[], size = 1): void {
    const { at } = this;
    const a = i * 3;
    const b = a + 3;
    let [ux, uy, uz] = [at[a]! - at[b]!, at[a + 1]! - at[b + 1]!, at[a + 2]! - at[b + 2]!];
    const l = sqrt(ux * ux + uy * uy + uz * uz) || 1;
    ux /= l;
    uy /= l;
    uz /= l;
    const d = rx * ux + ry * uy + rz * uz;
    let [x, y, z] = [rx - ux * d, ry - uy * d, rz - uz * d];
    const m = sqrt(max(1e-9, x * x + y * y + z * z));
    x /= m;
    y /= m;
    z /= m;
    // z = x cross y
    const [fx, fy, fz] = [y * uz - z * uy, z * ux - x * uz, x * uy - y * ux];
    const down = i * this.piece;
    o[0] = x * size; o[1] = ux * size; o[2] = fx * size; o[3] = at[a]! + ux * down;
    o[4] = y * size; o[5] = uy * size; o[6] = fy * size; o[7] = at[a + 1]! + uy * down;
    o[8] = z * size; o[9] = uz * size; o[10] = fz * size; o[11] = at[a + 2]! + uz * down;
  }
}
/** Nothing that hangs flies faster than that. */
const clip = (v: number): number => (v > 30 ? 30 : v < -30 ? -30 : v);
