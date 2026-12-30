import { FOES } from '../../realm/kinds';
import type { Foe } from '../../realm/types';
import type { Around } from '../drive';
import type { Mover } from '../mover';
import type { Solved } from '../skeleton';
import { bone, cos, max, min, PI, sin, sqrt, type M, type V } from './beast-bones';
import REST from './creep-rest.json';
import type { Beast } from './types';

/**
 * What the five that creep, coil and flap have in common. Their models are built around the places in creep-rest.json (scripts/vatra/creeps/rest.py), all
 * in the space of the body, so a joint is a turn and where its pivot is now: see beast-bones.ts.
 */
export type Creepy = keyof typeof REST;
export const placesOf = (kind: Creepy): Readonly<Record<string, V>> => REST[kind].at as unknown as Record<string, V>;
export const tipsOf = (kind: Creepy): Readonly<Record<string, V>> => REST[kind].tips as unknown as Record<string, V>;
export const ROUND: readonly number[] = REST.serpent.round;

/** Math.hypot is made for any number of numbers, and that costs. */
export const hypot = (x: number, y: number): number => sqrt(x * x + y * y);

/** o = a, then b. o may be neither. */
export function after(o: M, a: M, b: M): M {
  for (let r = 0; r < 12; r += 4) {
    const x = a[r]!;
    const y = a[r + 1]!;
    const z = a[r + 2]!;
    o[r] = x * b[0]! + y * b[4]! + z * b[8]!;
    o[r + 1] = x * b[1]! + y * b[5]! + z * b[9]!;
    o[r + 2] = x * b[2]! + y * b[6]! + z * b[10]!;
    o[r + 3] = x * b[3]! + y * b[7]! + z * b[11]! + a[r + 3]!;
  }
  return o;
}
/** Wider, higher and longer along its own axes. */
export function swell(o: M, x: number, y: number, z: number): M {
  for (let r = 0; r < 12; r += 4) {
    o[r]! *= x;
    o[r + 1]! *= y;
    o[r + 2]! *= z;
  }
  return o;
}
export const LEVEL: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
/** One step of the rules, seconds. */
const TICK = 1 / 60;

/** Everything about one of them that is the same for all: its time, its place, how it is turned, and what it does. */
export abstract class Creep implements Beast {
  readonly at: Readonly<Record<string, V>>;
  readonly tips: Readonly<Record<string, V>>;
  /** Where the joints are written, in the order of the file. */
  readonly bones: Record<string, M> = {};
  /** The joints as they are drawn: whoever ends this body goes on from there. */
  solved: Solved | null = null;
  size = 1;
  /** Where it is drawn, and how it is turned: world x = X + size (c x + s z), z = Z + size (c z - s x). */
  X = 0;
  Y = 0;
  Z = 0;
  c = 1;
  s = 0;
  /** What it does, how much of that is over (0 to 1), and how much there was in the picture before. */
  act: Foe['act'] = 'walk';
  mode = 0;
  u = 0;
  /** Speed ahead and to the left, metres a second. */
  readonly go = { f: 0, l: 0 };
  readonly eye = { x: 0, y: 0, z: 0 };
  sees = false;
  private seen = false;
  private half = false;
  private lx = 0;
  private ly = 0;
  private lz = 0;
  private lt = 0;
  /** How stiffly it turns, and whether nothing carries it. */
  protected stiff = 14;
  protected floats = false;
  /** Far away it is worked out in every second picture. */
  protected halves = true;

  constructor(readonly kind: Creepy) {
    this.at = placesOf(kind);
    this.tips = tipsOf(kind);
  }
  /** The joints for this picture. `t`: seconds of its own, which run slower in the cold. `anew`: it has been put here just now. */
  protected abstract move(m: Mover, f: Foe, t: number, around: Around, anew: boolean): void;
  /** The world has been moved. */
  protected shifted(_x: number, _y: number, _z: number): void {}

  drive(m: Mover, f: Foe, x: number, y: number, z: number, dt: number, far: boolean, slow: number, around: Around): void {
    if (this.solved !== m.joints) {
      this.solved = m.joints;
      for (const j in this.at) this.bones[j] = bone(m.joints, j);
    }
    if (m.known && this.seen && (m.x !== this.lx || m.y !== this.ly || m.z !== this.lz)) this.shifted(m.x - this.lx, m.y - this.ly, m.z - this.lz);
    this.size = f.h / FOES[f.kind].h;
    const { stamp, alpha } = around;
    const faces = m.faces.at(f.yaw, stamp, alpha, !m.known);
    const anew = !m.place(x, y, z, faces, dt, this.stiff) || !this.seen;
    if (anew) m.reset();
    m.follow(this.floats || !f.grounded, 13, dt);
    this.lx = m.x;
    this.ly = m.y;
    this.lz = m.z;
    this.seen = true;
    m.behind += dt;
    if (far && !anew && this.halves && (this.half = !this.half)) return;
    dt = min(0.1, m.behind);
    m.behind = 0;
    const t = m.stop.step(dt, f.hold > 0) * slow;
    m.time += t;
    const since = max(0, m.times.at(f.t, stamp, alpha, m.did !== f.act || f.t < this.lt - 0.02, TICK) - m.stop.behind);
    m.did = f.act;
    this.lt = f.t;
    this.act = f.act;
    this.mode = f.mode;
    this.u = min(1, since / max(0.01, f.long));
    m.local(this.go);
    this.sees = around.eyes(f.target, this.eye);
    this.stand(m.x, m.high.x, m.z, PI / 2 - m.yaw.x);
    m.hurtF.step(0, 10.5, t);
    m.hurtL.step(0, 10.5, t);
    m.hurtR.step(0, 9, t);
    m.sink.step(0, 12, t);
    this.move(m, f, t, around, anew);
  }
  stand(x: number, y: number, z: number, turn: number): void {
    this.X = x;
    this.Y = y;
    this.Z = z;
    this.c = cos(turn);
    this.s = sin(turn);
  }
  /** A point of the world in the space of the body. */
  inside(o: V, x: number, y: number, z: number): V {
    const k = 1 / this.size;
    const dx = (x - this.X) * k;
    const dz = (z - this.Z) * k;
    o[0] = this.c * dx - this.s * dz;
    o[1] = (y - this.Y) * k;
    o[2] = this.s * dx + this.c * dz;
    return o;
  }
  /** And one of the body in the world. */
  outside(o: V, x: number, y: number, z: number): V {
    const k = this.size;
    o[0] = this.X + k * (this.c * x + this.s * z);
    o[1] = this.Y + k * y;
    o[2] = this.Z + k * (this.c * z - this.s * x);
    return o;
  }
  /** The ground there, seen from the height it stands at: nobody puts a foot into a pit or onto a wall. */
  ground(around: Around, x: number, z: number, up = 0.9, down = 0.9): number {
    const g = around.under(x, z);
    return g >= this.Y - down * this.size && g <= this.Y + up * this.size ? g : this.Y;
  }
}
