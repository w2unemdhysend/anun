import { Floor, Spring as Soft } from '../animation/springs';
import type { Moves } from '../player/moves';
import { floorAt, vaultAt } from '../world/ground';
import { CELL, RAMP, type Place, type Spot } from '../world/plan';
import { arm } from './arm';
import type { Ray } from './snap';
import { Spring } from './spring';

/** From above: always from the same side, so that north stays where it is. Behind the shoulder: from wherever one looks. */
export const ISO = { yaw: (-3 * Math.PI) / 4, pitch: -0.907, far: 26.6, fov: 33 };
export const TPS = { fov: 60, up: 1.74, side: 1.06, arm: 3.5 };
/**
 * One cannot look straight up or down: left and right would lose their meaning. But down nearly to the own feet: whoever shoots has to aim
 * there to come down as a plunge, from any height.
 */
const [LOW, HIGH] = [-1.42, 1.05];
/** From above a jump leaves the picture where it is: only what goes higher than that over the last ground, or lower, takes it along. Metres. */
const HOP = { over: 2.2, under: 0.4 } as const;
/** Behind the shoulder it goes up with somebody by all but this part, and is never farther away from them than that. */
const [LAGS, OFF] = [0.22, 0.8] as const;
/** How far it looks down before the ground comes, in radians, and how fast and how far above it one has to be for that. */
const DIP = { much: 0.15, from: 8, full: 17, high: 3 } as const;
/** How much farther away it is right after a kick or a dash, and how much closer it looks when somebody is ended. */
const [OUT, IN] = [0.16, 0.12] as const;

export interface Seen extends Spot {
  yaw: number;
  vx: number;
  vz: number;
  /** Runs, flies or is thrown: the picture opens a little. */
  fast: boolean;
  /** Nothing under the feet: then the height is that of the jump, and no stair. */
  air?: boolean;
  /** Where the body is in the round of its steps (0 to 1, it begins when the right foot comes down), and how much of a run it is. */
  beat?: number;
  pace?: number;
  /** What the hero does right now, for a kick, a dash and the end of somebody. */
  m?: Pick<Moves, 'kicked' | 'dash' | 'finish'>;
}
export interface Comfort {
  /** Eye comfort: the picture never opens and never shakes. */
  calm: boolean;
  /** Width over height of the picture. */
  wide: number;
  /** How much the picture goes up and down with the steps, and how far it stays behind whoever it looks at. Both 0 to 1, chosen by the player: maps/feel.ts. */
  bob?: number;
  lag?: number;
  /** Chosen by the player: degrees up and down behind the shoulder, and times the distance from there. See player/binds.ts. */
  fov?: number;
  arm?: number;
}
/** With `lag` 1 the picture is so many seconds behind. */
const LATE = 0.18;
/** How far it may be left behind, metres. */
const FARTHEST = 1.5;

const { sin, cos, tan, min, max, exp } = Math;
const wrap = (a: number): number => Math.atan2(sin(a), cos(a));

/** Where the picture is taken from. Both ways of looking live in it at once, and `above` says how much of which. */
export class Eye {
  tps = false;
  yaw = -Math.PI / 2;
  pitch = -0.14;
  /** 1 is over the right shoulder, -1 over the left one, 0 straight behind. */
  side = 1;

  readonly at: Spot = { x: 0, y: 10, z: 0 };
  /** Where it looks, of length one. */
  readonly way: Spot = { x: 0, y: -1, z: 0 };
  fov = ISO.fov;
  /** Small screens are held closer: from above one is then this much nearer to the ground. */
  close = 1;
  /** How far behind the hero the shoulder camera is now. */
  back = TPS.arm;
  /** It stands inside the hero: there is nothing to be seen of them. */
  inside = false;
  /** How far one can go from a point towards a way before there is stone. Left out, the place itself is asked. */
  free?: (from: Spot, way: Spot, long: number) => number;
  /** -1 as long as it looks over the other shoulder, because the chosen one is in the wall. */
  private swap: 1 | -1 = 1;
  /** Seconds for which there has been room again on the chosen side. */
  private room = 0;

  private readonly turn = new Spring(1);
  /** What is left of the way one looked before V was pressed in the middle of the turn. */
  private readonly swing = { yaw: 0, pitch: 0 };
  /** How far it turns from one way of looking to the other. It never changes its mind on the way. */
  private arc = 0;
  private shoulder = 1;
  private readonly lead = { x: 0, z: 0 };
  private height = NaN;
  private readonly floor = new Floor();
  /** The ground somebody has left, how high they were in the last picture, and how fast they go up or down. */
  private ground = NaN;
  private wasY = NaN;
  private climbs = 0;
  private readonly hop = new Soft();
  private readonly dip = new Soft();
  private readonly out = new Soft();
  /** How much higher it stands because the ground behind goes up. */
  private readonly rise = new Soft();
  private readonly near = new Soft();
  /** What the picture still has to go, and where the hero was in the last one. */
  private readonly trail = { x: 0, z: 0, wasX: NaN, wasZ: NaN };
  private pace = 0;
  private kick = 0;
  private quake = 0;
  private clock = 0;

  /** The mouse or the thumb has moved by this many radians. */
  look(dx: number, dy: number): void {
    this.yaw = wrap(this.yaw + dx);
    this.pitch = max(LOW, min(HIGH, this.pitch - dy));
  }
  toggle(facing: number): void {
    this.tps = !this.tps;
    if (!this.tps) return;
    this.swing.yaw = wrap(this.yaw + this.swing.yaw - facing);
    this.swing.pitch += this.pitch + 0.14;
    this.yaw = facing;
    this.pitch = -0.14;
    if (this.above > 0.99) this.back = TPS.arm;
  }
  /** 1 from above, 0 behind the shoulder. Whoever sets it is there at once. */
  get above(): number {
    return this.turn.x;
  }
  set above(x: number) {
    this.turn.set(x);
  }
  shake(much: number): void {
    this.quake = min(1, max(this.quake, much));
  }
  /** Another place: nothing is carried over from the last one. */
  cut(): void {
    this.height = NaN;
    this.floor.clear();
    this.ground = this.wasY = NaN;
    for (const q of [this.hop, this.dip, this.out, this.near, this.rise]) q.set(0);
    this.climbs = 0;
    this.trail.wasX = this.trail.wasZ = NaN;
    this.lead.x = this.lead.z = 0;
    this.back = TPS.arm;
    this.swap = 1;
  }
  /** The world has been moved, and the eye with it. */
  move(by: Spot): void {
    this.at.x += by.x;
    this.at.y += by.y;
    this.at.z += by.z;
    this.height += by.y;
    this.floor.shift(by.y);
    this.ground += by.y;
    this.wasY += by.y;
    this.trail.wasX += by.x;
    this.trail.wasZ += by.z;
  }
  /** Which way is forward for whoever walks. */
  get forward(): number {
    return this.tps ? this.yaw : ISO.yaw;
  }

  update(p: Place, h: Seen, aim: Spot, dt: number, o: Comfort): void {
    this.clock += dt;
    this.turn.step(this.tps ? 0 : 1, dt);
    const calm = exp(-dt * 13);
    // From above nobody sees where it points.
    this.swing.yaw *= this.above > 0.999 ? 0 : calm;
    this.swing.pitch *= this.above > 0.999 ? 0 : calm;
    const [looks, nods] = [this.yaw + this.swing.yaw, max(LOW, this.pitch + this.swing.pitch - this.dip.x)];
    this.shoulder += (this.side * this.swap - this.shoulder) * (1 - exp(-dt * 10));
    this.quake = max(0, this.quake - dt * 3.2);

    // From above, a little ahead of where the hero goes and aims.
    const [ax, az] = [aim.x - h.x, aim.z - h.z];
    const n = max(1, Math.hypot(ax, az) / 2.4) * 2.4;
    const k = 1 - exp(-dt * 3.2);
    this.lead.x += ((ax / n) * 1.5 + h.vx * 0.12 - this.lead.x) * k;
    this.lead.z += ((az / n) * 1.5 + h.vz * 0.12 - this.lead.z) * k;
    const lag = o.lag ?? 0;
    this.flies(p, h, dt, o.calm);
    const [out, near] = [this.out.x, this.near.x];
    const level = this.ground + max(0, h.y - this.ground - HOP.over) + min(0, h.y - this.ground + HOP.under);
    this.height = Number.isNaN(this.height) ? h.y : this.height + (level - this.height) * (1 - exp(-dt / (o.lag === undefined ? 1 / 7 : 0.05 + 0.25 * lag)));
    this.follow(h, dt, lag);
    const [hx, hz] = [h.x - this.trail.x, h.z - this.trail.z];
    // The picture rocks with the hips: lowest when all of the weight is on one foot, and a little to the side of that foot.
    this.pace += ((h.pace ?? 0) - this.pace) * (1 - exp(-dt * 10));
    const rocks = (o.bob ?? 0) * this.pace;
    const [ups, sides] = [-cos(4 * Math.PI * ((h.beat ?? 0) - 0.15)) * rocks, cos(2 * Math.PI * ((h.beat ?? 0) - 0.15)) * rocks];
    const far = ISO.far * (o.wide < 1 ? 1.22 : 1) * this.close * (1 + out * 0.3) * (1 - near * 0.7);
    const a = { x: hx + this.lead.x - cos(ISO.yaw) * cos(ISO.pitch) * far, y: this.height + 0.9 + ups * 0.09 - sin(ISO.pitch) * far, z: hz + this.lead.z - sin(ISO.yaw) * cos(ISO.pitch) * far };

    // Behind the shoulder, as far as the stone lets it.
    const [cy, sy, cp, sp] = [cos(looks), sin(looks), cos(nods), sin(nods)];
    const long = TPS.arm * (o.arm ?? 1) * (1 + out);
    const head = { x: hx, y: this.floor.step(h.y, Math.hypot(h.vx, h.vz), !!h.air, 15, dt, 0.4) + this.hop.x + TPS.up, z: hz };
    // Down a stair the steps behind would hide the legs of whoever goes there.
    const [ex, ez] = [hx - cy * long, hz - sy * long];
    const steps = p.kind[Math.floor(hz / CELL) * p.w + Math.floor(hx / CELL)] === RAMP || p.kind[Math.floor((hz + ez) / 2 / CELL) * p.w + Math.floor((hx + ex) / 2 / CELL)] === RAMP;
    this.rise.step(steps ? 0.6 * max(0, min(1.7, floorAt(p, ex, ez) - h.y)) : 0, 5, dt);
    head.y += this.rise.x;
    // Whoever jumps under a low gallery has the head right at the stone: the eye stays below it.
    head.y = max(h.y + 0.9, min(head.y, vaultAt(p, hx, hz) - 0.32));
    const go = this.free ?? ((from: Spot, way: Spot, long: number) => arm(p, from, way, long));
    /** Out to one side of the head, and from there back. */
    const over = (out: number) => {
      const right = { x: -sy * Math.sign(out || 1), y: 0, z: cy * Math.sign(out || 1) };
      const s = go(head, right, Math.abs(out));
      const pivot = { x: head.x + right.x * s, y: head.y, z: head.z + right.z * s };
      return { s, pivot, free: go(pivot, { x: -cy * cp, y: -sp, z: -sy * cp }, long) };
    };
    const { s, pivot, free } = over(TPS.side * this.shoulder);
    if (!this.side) this.swap = 1;
    else if (this.above < 0.5) this.choose(over, s, free, dt);
    // In at once, out again slowly.
    this.back = free < this.back ? free : this.back + (free - this.back) * (1 - exp(-dt * 5));
    const b = { x: pivot.x - cy * cp * this.back - sy * sides * 0.035, y: pivot.y - sp * this.back + ups * 0.06, z: pivot.z - sy * cp * this.back + cy * sides * 0.035 };

    this.inside = Math.hypot(b.x - h.x, b.z - h.z) < 0.3 && b.y < h.y + 2;

    const t = this.above;
    this.kick += ((h.fast && !o.calm ? 6 : 0) - this.kick) * (1 - exp(-dt * 6));
    const fov = (o.fov ?? TPS.fov) + (o.wide < 1 ? 12 : 0);
    this.fov = min(112, fov + this.kick + out * 22) * (1 - near) * (1 - t) + ISO.fov * t;
    this.at.x = b.x + (a.x - b.x) * t;
    this.at.y = b.y + (a.y - b.y) * t;
    this.at.z = b.z + (a.z - b.z) * t;
    const arc = wrap(ISO.yaw - looks);
    this.arc = t < 0.001 || t > 0.999 ? arc : arc + Math.round((this.arc - arc) / (2 * Math.PI)) * 2 * Math.PI;
    const yaw = looks + this.arc * t;
    const pitch = nods + (ISO.pitch - nods) * t;
    this.way.x = cos(yaw) * cos(pitch);
    this.way.y = sin(pitch);
    this.way.z = sin(yaw) * cos(pitch);
    if (this.quake > 0 && !o.calm) {
      const m = this.quake * this.quake * (0.05 + 0.13 * t);
      this.at.x += sin(this.clock * 71) * m;
      this.at.y += sin(this.clock * 83 + 1) * m;
      this.at.z += sin(this.clock * 67 + 2) * m;
    }
  }

  /** It is drawn after whoever it looks at, by the way they have really made since the last picture: with uneven pictures it does not tremble. */
  private follow(h: Seen, dt: number, lag: number): void {
    const { trail } = this;
    const [dx, dz] = [h.x - trail.wasX, h.z - trail.wasZ];
    trail.wasX = h.x;
    trail.wasZ = h.z;
    if (!(Math.hypot(dx, dz) < 3) || lag <= 0 || !(dt > 0)) {
      if (dt > 0) trail.x = trail.z = 0;
      return;
    }
    const late = LATE * lag;
    const left = exp(-dt / late);
    trail.x = (dx / dt) * late + (trail.x - (dx / dt) * late) * left;
    trail.z = (dz / dt) * late + (trail.z - (dz / dt) * late) * left;
    const n = Math.hypot(trail.x, trail.z) / FARTHEST;
    if (n > 1) {
      trail.x /= n;
      trail.z /= n;
    }
  }

  /** Up and down through the air, and everything that a kick, a dash, a fall and the end of somebody do to the picture. In Eye-Comfort only the height is left. */
  private flies(p: Place, h: Seen, dt: number, calm: boolean): void {
    if (!h.air || Number.isNaN(this.ground)) this.ground = h.y;
    // Whoever falls has left that ground for good.
    else this.ground = min(this.ground, h.y + HOP.under);
    if (dt > 0) {
      const v = Number.isNaN(this.wasY) || Math.abs(h.y - this.wasY) > 3 ? 0 : (h.y - this.wasY) / dt;
      this.climbs += (v - this.climbs) * (1 - exp(-dt * 30));
      this.wasY = h.y;
    }
    // It never swings through: no springing back when the ground is there.
    this.hop.step(h.air ? max(-OFF, min(OFF, -LAGS * (h.y - this.ground) - this.climbs * 0.03)) : 0, 12, dt);
    let dip = 0;
    if (!calm && h.air && this.climbs < -DIP.from) {
      const f = floorAt(p, h.x, h.z);
      if (Number.isFinite(f) && h.y - f > DIP.high * 0.2) dip = DIP.much * min(1, (-this.climbs - DIP.from) / (DIP.full - DIP.from));
    }
    this.dip.step(dip, dip ? 9 : 6, dt);
    const { m } = h;
    this.out.step(!calm && m && (m.dash > 0 || m.kicked < 0.22) ? OUT : 0, m && m.dash > 0 ? 16 : 9, dt);
    // In until the blow has fallen, and out again with it.
    this.near.step(!calm && m?.finish && m.finish.t < 0.34 ? IN : 0, m?.finish ? 11 : 8, dt);
  }

  /** Over which shoulder: the chosen one, unless there is a wall that leaves it no room and the other one has some. */
  private choose(over: (out: number) => { s: number; free: number }, s: number, free: number, dt: number): void {
    const cramped = (q: { s: number; free: number }): boolean => q.free < 1.7 || q.s < 0.6;
    const good = (q: { s: number; free: number }): number => q.free + 1.5 * q.s;
    if (this.swap > 0) {
      this.room = 0;
      if (Math.abs(this.shoulder) < 0.8 || !cramped({ s, free })) return;
      const other = over(-TPS.side * this.side);
      if (!cramped(other) && good(other) > good({ s, free }) + 0.5) this.swap = -1;
      return;
    }
    const mine = over(TPS.side * this.side);
    this.room = mine.free > 2.6 && mine.s > 0.9 ? this.room + dt : 0;
    // The other side has got narrow, too, or for a moment there has been room again.
    if (this.room > 0.5 || (cramped({ s, free }) && Math.abs(this.shoulder) > 0.8 && good(mine) > good({ s, free }) + 0.5)) this.swap = 1;
  }

  /** The line through a point of the picture: u to the right and v up, both from -1 to 1. */
  ray(u: number, v: number, wide: number): Ray {
    const f = tan((this.fov * Math.PI) / 360);
    const w = this.way;
    const l = Math.hypot(w.x, w.z) || 1e-6;
    const r = { x: -w.z / l, z: w.x / l };
    const up = { x: -r.z * w.y, y: r.z * w.x - r.x * w.z, z: r.x * w.y };
    const [a, b] = [u * f * wide, v * f];
    const d = { x: w.x + r.x * a + up.x * b, y: w.y + up.y * b, z: w.z + r.z * a + up.z * b };
    const n = Math.hypot(d.x, d.y, d.z);
    return { ...this.at, dx: d.x / n, dy: d.y / n, dz: d.z / n };
  }
}
