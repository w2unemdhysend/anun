/**
 * Springs that never swing past their goal by themselves, worked out exactly: the same after one long step as after many short ones.
 * `fast` is how stiff one is: after 4 / fast seconds nine tenths of the way are done.
 */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(to: number, fast: number, dt: number): number {
    const d = this.x - to;
    const c = this.v + fast * d;
    const e = Math.exp(-fast * dt);
    this.x = to + (d + c * dt) * e;
    this.v = (this.v - fast * c * dt) * e;
    return this.x;
  }
  /** A blow: it moves away from its goal with this speed, and comes back. The farthest it gets is speed / (fast * e). */
  kick(speed: number): void {
    this.v += speed;
  }
  set(x: number, v = 0): void {
    this.x = x;
    this.v = v;
  }
}

/** The same for an angle in radians: always the short way round. */
export class Turn extends Spring {
  override step(to: number, fast: number, dt: number): number {
    const d = Math.atan2(Math.sin(this.x - to), Math.cos(this.x - to));
    super.step(this.x - d, fast, dt);
    return (this.x = Math.atan2(Math.sin(this.x), Math.cos(this.x)));
  }
}

/**
 * Something that the rules change once in every step of theirs, seen at a moment between two steps. Without it a blow stands still for two pictures and
 * leaps in the third on a screen that shows more of them than there are steps.
 */
export class Past {
  private was = 0;
  private now = NaN;
  private stamp = NaN;
  constructor(private readonly round = false) {}
  /**
   * `stamp`: the time of the rules, `alpha`: how much of the step to it is over. `anew`: it has nothing to do with what was there before.
   * `pace`: how much is added in every step, for a clock: one that begins anew has been running for that long.
   */
  at(v: number, stamp: number | undefined, alpha = 1, anew = false, pace = 0): number {
    if (stamp === undefined) return v;
    if (pace && (v - this.now) * pace < -1e-9) anew = true;
    const d = this.round ? Math.atan2(Math.sin(v - this.now), Math.cos(v - this.now)) : v - this.now;
    if (anew || Number.isNaN(this.now)) this.was = pace > 0 ? Math.max(0, v - pace) : v - pace;
    else if (stamp !== this.stamp) {
      // Several steps may lie between two pictures.
      const steps = Math.max(1, Math.round((stamp - this.stamp) * 60) || 1);
      this.was = v - d / Math.min(steps, 30);
    } else if (d) this.was = v - d;
    this.now = v;
    this.stamp = stamp;
    return v - (v - this.was) * (1 - alpha);
  }
}

/**
 * How high somebody is drawn. A slope is gone up and down without delay; a stair is taken at once by the rules, and what the body still has to go dies away.
 * Where a slope begins or ends the body keeps its speed for a moment, so there is no corner. The camera looks at them through the same thing.
 */
export class Floor {
  private readonly rise = new Spring();
  private climbed = 0;
  private was = NaN;
  /** It comes down out of the air, and how fast. */
  private falls = 0;
  /** How high the rules put it, and how fast it goes. `flies`: nobody touches the ground. `gives`: how much of a fall it goes on for a moment when it lands. */
  step(y: number, speed: number, flies: boolean, fast: number, dt: number, gives = 0): number {
    const { rise } = this;
    const climb = dt > 0 && !Number.isNaN(this.was) ? (y - this.was) / dt : 0;
    this.was = y;
    if (flies) {
      this.climbed = 0;
      this.falls = Math.min(-0.1, climb);
    } else if (this.falls < 0) {
      // The last bit of a fall is no stair.
      if (climb > this.falls * 0.5) {
        rise.v += Math.max(-12, this.falls) * gives;
        this.falls = 0;
      }
    } else if (Math.abs(climb) > Math.max(3.4, speed * 0.8)) rise.x -= climb * dt;
    else {
      rise.v -= climb - this.climbed;
      this.climbed = climb;
    }
    if (dt > 0) rise.step(0, fast, dt);
    if (Math.abs(rise.x) > 0.42) rise.set(0.42 * Math.sign(rise.x));
    return y + rise.x;
  }
  clear(): void {
    this.rise.set(0);
    this.climbed = this.falls = 0;
    this.was = NaN;
  }
  shift(y: number): void {
    this.was += y;
  }
}

/** Three of them in one, for places and directions. */
export class Spring3 {
  readonly x = new Spring();
  readonly y = new Spring();
  readonly z = new Spring();
  step(x: number, y: number, z: number, fast: number, dt: number): void {
    this.x.step(x, fast, dt);
    this.y.step(y, fast, dt);
    this.z.step(z, fast, dt);
  }
  kick(x: number, y: number, z: number): void {
    this.x.v += x;
    this.y.v += y;
    this.z.v += z;
  }
  set(x: number, y: number, z: number): void {
    this.x.set(x);
    this.y.set(y);
    this.z.set(z);
  }
}

/** The speed one has to give a spring so that it goes out as far as `far`. */
export const kickFor = (far: number, fast: number): number => far * fast * Math.E;
