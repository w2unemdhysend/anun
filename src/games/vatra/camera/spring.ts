/** Seconds from one camera to the other. */
export const TURN = 0.42;
/** So stiff that it has gone 98.7 of 100 parts of its way by then. */
const STIFF = 6.3 / TURN;

/** Goes somewhere as fast as it can without ever going too far. It keeps its speed when it is told to turn round. */
export class Spring {
  v = 0;

  constructor(public x: number) {}

  step(to: number, dt: number): number {
    const d = this.x - to;
    const push = this.v + STIFF * d;
    const left = Math.exp(-STIFF * dt);
    this.x = to + (d + push * dt) * left;
    this.v = (this.v - STIFF * push * dt) * left;
    // The last bit nobody sees, but shaders ask whether it is over.
    if (Math.abs(this.x - to) < 0.004 && Math.abs(this.v) < 0.09) this.set(to);
    return this.x;
  }
  /** Is there all at once. */
  set(x: number): void {
    this.x = x;
    this.v = 0;
  }
}
