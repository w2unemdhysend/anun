/** What moves elsewhere, between two words about it: along with the last known speed, and softly towards where it really is. */
import type { Body } from '../physics/body';
import type { Drawn } from '../realm/types';
import type { Spot } from '../world/plan';

/** Seconds without news after which nobody walks on. */
const BLIND = 0.25;
/** Metres beyond which there is no way in between: whoever is that far away has been set down somewhere. */
const LEAP = 6;

export class Follow {
  private readonly to: Spot = { x: 0, y: 0, z: 0 };
  private readonly v: Spot = { x: 0, y: 0, z: 0 };
  private readonly was: Spot = { x: 0, y: 0, z: 0 };
  private heard = false;
  private age = 0;
  constructor(private readonly soft = 16) {}

  /** `v` is missing where nobody says how fast they are: then it comes from the last two places. */
  hear(at: Spot, v?: Spot): void {
    const { to, was } = this;
    if (v) [this.v.x, this.v.y, this.v.z] = [v.x, v.y, v.z];
    else if (this.heard && this.age > 0.01) {
      const k = 1 / Math.max(0.03, this.age);
      [this.v.x, this.v.y, this.v.z] = [(at.x - was.x) * k, (at.y - was.y) * k, (at.z - was.z) * k];
    }
    to.x = was.x = at.x;
    to.y = was.y = at.y;
    to.z = was.z = at.z;
    this.heard = true;
    this.age = 0;
  }

  /** The place itself has moved by this much (endless drift). */
  move(by: Spot): void {
    for (const p of [this.to, this.was]) [p.x, p.y, p.z] = [p.x + by.x, p.y + by.y, p.z + by.z];
  }

  step(b: Body & Partial<Drawn>, dt: number): void {
    if (!this.heard) return;
    const { to, v } = this;
    this.age += dt;
    const alive = this.age < BLIND;
    // Without news nobody walks on through a wall.
    if (alive) {
      to.x += v.x * dt;
      to.y += v.y * dt;
      to.z += v.z * dt;
    }
    if ((to.x - b.x) ** 2 + (to.y - b.y) ** 2 + (to.z - b.z) ** 2 > LEAP * LEAP) {
      b.x = b.ox = to.x;
      b.y = b.oy = to.y;
      b.z = b.oz = to.z;
      return;
    }
    // The same way as the goal, and a share of what is still missing: so nobody trails behind somebody who runs evenly.
    const k = 1 - Math.exp(-dt * this.soft);
    const on = alive ? dt * (1 - k) : 0;
    b.x += v.x * on + (to.x - v.x * on - b.x) * k;
    b.y += v.y * on + (to.y - v.y * on - b.y) * k;
    b.z += v.z * on + (to.z - v.z * on - b.z) * k;
    b.vx = alive ? v.x : 0;
    b.vy = alive ? v.y : 0;
    b.vz = alive ? v.z : 0;
  }
}

const ROUND = Math.PI * 2;
/** An angle that follows another the short way round. */
export class Turn {
  now = 0;
  to = 0;
  heard = false;
  constructor(private readonly soft = 18) {}
  hear(yaw: number): void {
    this.to = yaw;
    if (!this.heard) this.now = yaw;
    this.heard = true;
  }
  step(dt: number): number {
    let d = (this.to - this.now) % ROUND;
    if (d > Math.PI) d -= ROUND;
    else if (d < -Math.PI) d += ROUND;
    this.now += d * (1 - Math.exp(-dt * this.soft));
    if (this.now > Math.PI) this.now -= ROUND;
    else if (this.now < -Math.PI) this.now += ROUND;
    return this.now;
  }
}

/** A point somebody aims at. It is told as often as they are, and a beam that ends there must not jump. */
export class Aim {
  readonly now: Spot = { x: 0, y: 0, z: 0 };
  private readonly to: Spot = { x: 0, y: 0, z: 0 };
  private heard = false;
  constructor(private readonly soft = 14) {}
  hear(at: Spot): void {
    Object.assign(this.to, { x: at.x, y: at.y, z: at.z });
    if (!this.heard) Object.assign(this.now, this.to);
    this.heard = true;
  }
  move(by: Spot): void {
    for (const p of [this.to, this.now]) [p.x, p.y, p.z] = [p.x + by.x, p.y + by.y, p.z + by.z];
  }
  step(dt: number): Spot {
    const k = 1 - Math.exp(-dt * this.soft);
    this.now.x += (this.to.x - this.now.x) * k;
    this.now.y += (this.to.y - this.now.y) * k;
    this.now.z += (this.to.z - this.now.z) * k;
    return this.now;
  }
}
