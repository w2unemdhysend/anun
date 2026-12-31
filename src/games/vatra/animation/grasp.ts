import type { News } from '../realm/types';
import type { Spot } from '../world/plan';
import type { Mover } from './mover';
import { ELBOW_L, ELBOW_R, FOOT_L, FOOT_R, HAND_L, HAND_R, HIPS, PALM, TOES, type Row } from './pack';
import { unleaned } from './skeleton';

/** Hands on the real edge and a foot on the real wall, wherever the rules have the body right then. */
const { sin, cos, PI, hypot, max, min, atan2 } = Math;
const ease = (v: number): number => {
  const q = max(0, min(1, v));
  return q * q * (3 - 2 * q);
};
/** Half the way between two hands on an edge, how far behind it a wrist lies, and how high over it. */
const [APART, BEHIND, OVER] = [0.23, 0.02, 0.035] as const;
/** The body of a hero is that wide: half of it. */
const THICK = 0.42;
/** How high over its sole a foot has its joint. */
const SOLE = 0.09;

/** What somebody holds on to, or has pushed away from, in the world. */
export class Grasp {
  /** The edge: a point of it, straight ahead of whoever climbs, and the way that leads over it. */
  ex = 0;
  ey = 0;
  ez = 0;
  nx = 1;
  nz = 0;
  /** Which climb this is: the place it began at. */
  private from: Spot | null = null;
  /** The wall: where the foot was on it, the way out of it, and with which foot. */
  wx = 0;
  wy = 0;
  wz = 0;
  ox = 1;
  oz = 0;
  foot: 0 | 1 = 0;
  kicked = false;
  /** Seconds that are left of what others do with somebody, or somebody with others; and which of it. */
  flung = 0;
  flight: 0 | 1 | 2 = 0;
  throws = 0;
  throwing: 0 | 1 | 2 = 0;
  /** Seconds since a plunge has come down; 9: long ago. */
  stuck = 9;

  lose(): void {
    this.from = null;
    this.kicked = false;
    this.flung = this.throws = 0;
    this.stuck = 9;
  }
  shift(x: number, y: number, z: number): void {
    this.ex += x;
    this.ey += y;
    this.ez += z;
    this.wx += x;
    this.wy += y;
    this.wz += z;
  }
  let(): void {
    this.from = null;
  }

  /** Something has been told that moves this hero. */
  told(n: News, m: Mover): void {
    switch (n.e) {
      case 'kick': {
        [this.ox, this.oz] = [n.nx, n.nz];
        // Whether the news says where the body was or where the wall is: the wall is behind the body, half its width away.
        const d = (m.x - n.x) * n.nx + (m.z - n.z) * n.nz;
        const gap = d > 0.2 ? 0 : THICK;
        [this.wx, this.wy, this.wz] = [n.x - n.nx * gap, m.y + 0.62, n.z - n.nz * gap];
        this.foot = this.foot ? 0 : 1;
        this.kicked = true;
        return;
      }
      case 'launch':
        if (n.by === m.id) [this.flung, this.flight] = [n.how === 'field' ? 0.9 : n.how === 'chain' ? 0.6 : 0.7, n.how === 'field' ? 1 : n.how === 'chain' ? 2 : 0];
        if (n.from === m.id && n.from !== n.by) [this.throws, this.throwing] = [THROWS, n.how === 'field' ? 1 : n.how === 'chain' ? 2 : 0];
        return;
      case 'plunge':
        this.stuck = 0;
    }
  }

  /** Looks for the edge between where somebody hangs and where they will stand. */
  finds(from: Spot, to: Spot, under: (x: number, z: number) => number): void {
    if (this.from === from) return;
    // The rules may make the spot anew in every step, for somebody at the other end of a line.
    const same = this.from && hypot(this.from.x - from.x, this.from.y - from.y, this.from.z - from.z) < 0.02;
    this.from = from;
    if (same) return;
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const long = hypot(dx, dz) || 1;
    [this.nx, this.nz] = [dx / long, dz / long];
    this.ey = to.y;
    const top = (s: number): boolean => {
      const y = under(from.x + this.nx * s, from.z + this.nz * s);
      return y > to.y - 0.3 && y < to.y + 1;
    };
    let [a, b] = [-1, -1];
    for (let s = 0; s <= long + 0.01; s += 0.06)
      if (top(s)) {
        [a, b] = [s - 0.06, s];
        break;
      }
    if (b < 0) b = max(0, long - 0.45);
    else if (b === 0) b = min(THICK, long);
    else
      for (let i = 0; i < 6; i++) {
        const mid = (a + b) / 2;
        if (top(mid)) b = mid;
        else a = mid;
      }
    [this.ex, this.ez] = [from.x + this.nx * b, from.z + this.nz * b];
  }
  /** The edge in front of somebody who goes up it by themselves. */
  before(x: number, y: number, z: number, yaw: number, high: number, under: (x: number, z: number) => number): void {
    [this.nx, this.nz] = [cos(yaw), sin(yaw)];
    this.ey = y + high;
    const top = (s: number): number => {
      const g = under(x + this.nx * s, z + this.nz * s);
      return g > y + 0.5 && g < 90 ? g : NaN;
    };
    for (let s = 0.1; s < 1.6; s += 0.1) {
      if (Number.isNaN(top(s))) continue;
      let [a, b] = [s - 0.1, s];
      for (let i = 0; i < 4; i++) {
        const c = (a + b) / 2;
        if (Number.isNaN(top(c))) a = c;
        else b = c;
      }
      [this.ex, this.ey, this.ez] = [x + this.nx * b, top(b), z + this.nz * b];
      return;
    }
    [this.ex, this.ez] = [x + this.nx * 0.5, z + this.nz * 0.5];
  }
}
/** Seconds somebody needs to throw a friend. */
export const THROWS = 0.62;

const v: [number, number, number] = [0, 0, 0];
/** A place of the world, in the space of the pose. */
function into(m: Mover, p: Row, x: number, y: number, z: number): void {
  const turn = PI / 2 - m.yaw.x;
  const [c, s] = [cos(turn), sin(turn)];
  const [ex, ez, size] = [x - m.x, z - m.z, m.frame.grown];
  v[0] = (c * ex - s * ez) / size;
  v[1] = -(s * ex + c * ez) / size;
  v[2] = (y - m.high.x) / size;
  unleaned(p, v);
}
const go = (p: Row, o: number, k: number): void => {
  for (let i = 0; i < 3; i++) p[o + i] = p[o + i]! + (v[i]! - p[o + i]!) * k;
};

/** Both hands on the edge, `much` 0 to 1, and the first foot on top of it, `step` 0 to 1. */
export function grips(m: Mover, p: Row, much: number, step: number): void {
  const g = m.grasp;
  const { grown } = m.frame;
  const [sx, sz] = [-g.nz, g.nx];
  if (much > 0.001) {
    for (const n of [0, 1] as const) {
      const [side, o] = n ? [-APART * grown, HAND_L] : [APART * grown, HAND_R];
      into(m, p, g.ex + g.nx * BEHIND + sx * side, g.ey + OVER * grown, g.ez + g.nz * BEHIND + sz * side);
      go(p, o, much);
      // Below the edge the elbows hang down, over it they go up and back.
      const high = ease((v[2] - 1) / 0.6);
      const e = n ? ELBOW_L : ELBOW_R;
      p[e] = n ? 0.85 : -0.85;
      p[e + 1] = 0.7 - 1.1 * high;
      p[e + 2] = 0.3 - 0.9 * high;
    }
    p[PALM] = max(p[PALM]!, much);
  }
  if (step > 0.001) {
    into(m, p, g.ex + g.nx * 0.17 * grown + sx * 0.14 * grown, g.ey, g.ez + g.nz * 0.17 * grown + sz * 0.14 * grown);
    go(p, FOOT_R, step);
    p[TOES] = p[TOES]! * (1 - step);
  }
}
/** The foot that pushes stays on the wall as long as the leg is. `much` 0 to 1. */
export function pushes(m: Mover, p: Row, much: number): void {
  const g = m.grasp;
  const [side, o, t] = g.foot ? [-0.1, FOOT_L, 1] : [0.1, FOOT_R, 0];
  into(m, p, g.wx + g.ox * SOLE - g.oz * side, g.wy, g.wz + g.oz * SOLE + g.ox * side);
  // Its joint is higher than the sole, and the skeleton puts it there: here it is the wall that is under the sole.
  v[2] -= SOLE;
  go(p, o, much);
  // Whoever looks at the wall has the toes up on it, whoever looks away has them down.
  const facing = cos(m.yaw.x) * g.ox + sin(m.yaw.x) * g.oz;
  p[TOES + t] = p[TOES + t]! + (78 * facing - p[TOES + t]!) * much;
  p[HIPS + 1] = p[HIPS + 1]! + (g.foot ? -5 : 5) * much;
}
/** How far the edge is over the feet, and how far ahead of them. */
export const reach = (m: Mover): { up: number; on: number } => {
  const g = m.grasp;
  at.up = (g.ey - m.high.x) / m.frame.grown;
  at.on = ((g.ex - m.x) * g.nx + (g.ez - m.z) * g.nz) / m.frame.grown;
  return at;
};
const at = { up: 0, on: 0 };
export const wayOf = (g: Grasp): number => atan2(g.nz, g.nx);
