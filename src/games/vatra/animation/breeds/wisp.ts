import { deepOf } from '../../realm/kinds';
import type { Foe } from '../../realm/types';
import { P } from '../../stage/posing';
import type { Around } from '../drive';
import type { Mover } from '../mover';
import { atan2, clamp, cos, hang, hump, max, min, seat, sin, soft, Springs, turned, wrap, type M, type V } from './beast-bones';
import { Creep, swell, hypot } from './creep-bones';
import { wispFalls } from './creep-fall';
import { DEAD, type Breed } from './types';

/** Two flames, one in the other, six joints each; and three threads of soot of three. */
const SKINS = ['t', 's'] as const;
const FLAME = 6;
const THREADS = 3;
const [BIG, HIGH, PITCH, SPIN, AHEAD, REACH, LEAN, FLARE] = [0, 1, 2, 3, 4, 5, 6, 7];

export class Wisp extends Creep {
  readonly body = new Springs(8, 9);
  /** How far each ring of the flame is from where it burns in still air: x and z, for both flames. */
  readonly blown = new Springs(FLAME * 4, 9);
  /** And the threads: x, y, z of each joint. */
  readonly soot = new Springs(THREADS * 9, 7);
  /** How it is turned: slowly, and faster when something is up. */
  private roll = 0;
  private yaw = 0;
  private readonly o: V = [0, 0, 0];

  constructor() {
    super('wisp');
    this.floats = true;
    this.stiff = 8;
  }

  protected move(m: Mover, f: Foe, t: number, _around: Around, anew: boolean): void {
    const { body, blown, soot, bones, at, act, mode, u, o } = this;
    const { to, fast, x: now } = body;
    const { own, time } = m;
    const v = m.speed;
    const spin = t > 0 && !anew ? wrap(m.yaw.x - this.yaw) / t : 0;
    this.yaw = m.yaw.x;
    const phase = own[3]! * 7;
    // How the wind of its own way blows at it, in the space of its body.
    const ax = m.vx.x;
    const az = m.vz.x;
    const wx = this.c * ax - this.s * az;
    const wz = this.s * ax + this.c * az;

    to.fill(0);
    fast.fill(8);
    to[BIG] = 1;
    to[HIGH] = 0.07 * sin(time * 1.15 + phase) + 0.03 * sin(time * 2.7 + phase * 2);
    to[REACH] = 1 + 0.10 * min(1, v / 4);
    to[SPIN] = 0.9;
    to[LEAN] = 1;
    to[PITCH] = clamp(wz * 0.05, -0.3, 0.3);
    if (this.sees) {
      const p = this.inside(o, this.eye.x, this.eye.y, this.eye.z);
      to[PITCH]! += clamp(-atan2(p[1] - 0.9, max(1.2, hypot(p[0], p[2]))), -0.4, 0.4) * 0.6;
    }
    if (act === 'wind' && mode === 0) {
      // It draws itself together around the kernel, which swells and burns brighter ...
      const k = soft(0, 0.7, u);
      to[BIG] = 1 - 0.30 * k;
      to[REACH] = 1 - 0.36 * k;
      to[FLARE] = k;
      to[AHEAD] = -0.22 * k;
      to[SPIN] = 0.9 + 9 * k;
      to[HIGH] = 0.10 * k;
      fast.fill(11);
    } else if (act === 'hit' && mode === 0) {
      // ... and lets go.
      to[BIG] = 1.18;
      to[REACH] = 1.16;
      to[AHEAD] = 0.30 * hump(0, 0.2, 0.5, 1, u);
      to[LEAN] = 1.6;
      to[SPIN] = 3;
      fast.fill(20);
    } else if (act === 'rest') {
      to[BIG] = 0.92;
      to[REACH] = 0.88 + 0.12 * u;
    }
    if (f.stun > 0.12 || f.broken > 0) {
      // Nearly blown out: a small blue rest close around the kernel.
      const low = f.broken > 0 ? 1 : 0.6;
      to[BIG] = 1 - 0.28 * low;
      to[REACH] = 1 - 0.48 * low;
      to[HIGH] = -0.34 * low + 0.04 * sin(time * 3.1);
      to[PITCH] = 0.5 * low;
      to[SPIN] = 0.3;
    }
    if (act === 'sleep' || act === 'rise') {
      const k = act === 'sleep' ? 0 : soft(0.1, 0.9, u);
      to[BIG] = 0.62 + 0.38 * k;
      to[REACH] = 0.42 + 0.60 * k;
      to[HIGH] = -0.38 * (1 - k);
      to[FLARE] = 0.6 * hump(0.2, 0.5, 0.6, 1, act === 'rise' ? u : 0);
    }
    if (anew) body.settle();
    else body.step(t);
    this.roll += now[SPIN]! * t;
    // Away it goes thin and high, and it comes back the same way.
    const deep = deepOf(f);
    const here = 1 - soft(0.35, 1, deep);
    const thin = here * (1 + 0.15 * hump(0, 0.3, 0.5, 1, deep));
    const tall = 1 + 0.85 * hump(0, 0.7, 0.75, 1, deep);

    /* The kernel. */
    const chest = bones.chest!;
    const hf = clamp(m.hurtF.x, -0.8, 0.8);
    const hl = clamp(m.hurtL.x, -0.8, 0.8);
    const hr = clamp(m.hurtR.x, -0.8, 0.8);
    const nod = 0.10 * sin(time * 0.9 + phase);
    turned(chest, this.sees ? 0.35 * sin(this.roll) + hr * 2 : this.roll + hr * 2, now[PITCH]! + nod + hf * 0.9, 0.16 * sin(this.roll * 0.7) - hl * 0.9);
    const big = max(0.02, (1 + 0.20 * now[FLARE]!) * here);
    swell(chest, big, big, big);
    const c = at.chest!;
    const cx = 0.22 * hl;
    const cy = c[1] + now[HIGH]! + 0.35 * deep;
    const cz = now[AHEAD]! + 0.30 * hf;
    seat(chest, cx, cy, cz, c);

    /* The flames: the higher a ring, the longer it needs to follow. */
    for (let k = 0; k < 2; k++) {
      const outer = k === 1;
      for (let i = 0; i < FLAME; i++) {
        const q = (k * FLAME + i) * 2;
        const h = (i + 0.4) / (FLAME - 0.6);
        const way = h * h * (outer ? 1 : 0.92);
        blown.fast[q] = blown.fast[q + 1] = (outer ? 11.5 : 12.5) - 1.35 * i;
        // Soft tongues that wander upwards. No two flames burn alike.
        const a = time * 3.5 - i * 1.05 + phase - k * 0.45;
        const b = time * 2.3 - i * 0.8 + phase * 1.7 - k * 0.35;
        const lick = (0.012 + 0.060 * h) * now[REACH]!;
        const lean = now[LEAN]! * way;
        blown.to[q] = -clamp(wx * 0.085, -0.42, 0.42) * lean + lick * sin(a) + 0.5 * lick * sin(b * 1.9) + clamp(spin * 0.03, -0.2, 0.2) * way;
        blown.to[q + 1] = -clamp(wz * 0.085, -0.42, 0.42) * lean + lick * cos(b) + 0.5 * lick * sin(a * 1.7);
        if (hf || hl) {
          blown.v[q]! += hl * 5 * way * t * 20;
          blown.v[q + 1]! += hf * 5 * way * t * 20;
        }
      }
    }
    if (anew) blown.settle();
    else blown.step(t);
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < FLAME; i++) {
        const p = at[NAME[k]![i]!]!;
        const q = (k * FLAME + i) * 2;
        const h = (i + 0.4) / (FLAME - 0.6);
        const bone = bones[NAME[k]![i]!]!;
        // It breathes: a bulge goes up through it now and then, slowly.
        const breath = 1 + (k ? 0.06 : 0.09) * sin(time * 2.6 - i * 0.9 + phase + k);
        const wide = max(0.02, now[BIG]! * breath * thin * (1 - 0.12 * h * min(1, v / 4)));
        turned(bone, 0.28 * h * sin(time * (k ? 1.1 : -1.4) + i * 0.5 + phase), clamp((blown.x[q + 1]! - (i ? blown.x[q - 1]! : 0)) * 2.4, -0.8, 0.8), clamp(-(blown.x[q]! - (i ? blown.x[q - 2]! : 0)) * 2.4, -0.8, 0.8));
        swell(bone, wide, max(0.05, now[REACH]! * thin), wide);
        const up = (p[1] - c[1]) * now[REACH]! * tall * (here * 0.75 + 0.25);
        seat(bone, cx + blown.x[q]!, cy + up, cz + blown.x[q + 1]!, p);
      }
    }

    /* Soot: it hangs from the kernel and drifts after it. */
    for (let k = 0; k < THREADS; k++) {
      let over: M | null = null;
      for (let i = 0; i < 3; i++) {
        const q = (k * 3 + i) * 3;
        const p = at[SOOT[k]![i]!]!;
        const a = time * (1.3 + 0.2 * k) + k * 2.1 + phase - i * 0.7;
        const w = (i + 1) / 3;
        soot.fast[q] = soot.fast[q + 1] = soot.fast[q + 2] = 8.5 - 1.6 * i;
        soot.to[q] = (-clamp(wx * 0.10, -0.5, 0.5) + 0.07 * sin(a)) * w;
        soot.to[q + 1] = (min(0.34, v * 0.07) + 0.03 * sin(a * 1.6)) * w;
        soot.to[q + 2] = (-clamp(wz * 0.10, -0.5, 0.5) + 0.07 * cos(a * 0.9)) * w;
        const bone = bones[SOOT[k]![i]!]!;
        // Turned by how far it is blown away from the one above it.
        const [bx, by, bz] = anew ? [soot.to[q]!, soot.to[q + 1]!, soot.to[q + 2]!] : [soot.x[q]!, soot.x[q + 1]!, soot.x[q + 2]!];
        const [px, pz] = i ? [soot.x[q - 3]!, soot.x[q - 1]!] : [0, 0];
        turned(bone, 0, clamp(-(bz - pz) * 3.4, -1.2, 1.2), clamp((bx - px) * 3.4, -1.2, 1.2));
        const wide = max(0.02, here);
        swell(bone, wide, wide, wide);
        if (over) hang(bone, over, p);
        else seat(bone, cx * 0.9 + p[0] * here + bx * 0.5, cy - (c[1] - p[1]) * here + by * 0.4, cz * 0.9 + p[2] * here + bz * 0.5, p);
        over = bone;
      }
    }
    if (anew) soot.settle();
    else soot.step(t);
  }
}
const NAME = SKINS.map((s) => Array.from({ length: FLAME }, (_, i) => `${s}${i + 1}`));
const SOOT = Array.from({ length: THREADS }, (_, k) => ['a', 'b', 'c'].map((q) => `l${k + 1}${q}`));

/** A small cold flame around something burnt. */
export const wisp: Breed = {
  size: 1,
  bearing: { ...DEAD, floats: true },
  pose: () => P({}),
  falls: wispFalls,
  beast: () => new Wisp(),
};
