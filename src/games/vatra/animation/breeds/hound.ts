import { P } from '../../stage/posing';
import type { Foe } from '../../realm/types';
import { hump, lerp, sin, soft } from './beast-bones';
import { BEND, EAR, FLEX, Four, FREE, FWD, GAIT, HEADP, HEADR, HEADY, JAW, NECK, NECKY, PITCH, RISE, ROLL, TAIL, TWIST, type Built } from './beast-four';
import { Fall, fourBones } from './beast-fall';
import { DEAD, type Breed } from './types';

/** Built in scripts/vatra/beasts/hound.py: the same places. */
const BUILT: Built = {
  back: [[0, 0.785, -0.035], [0, 0.785, -0.14], [0, 0.785, -0.24]],
  neck: [[0, 0.79, 0.335], [0, 0.905, 0.47], [0, 1, 0.598]],
  jaw: [0, 0.958, 0.664],
  ear: [0.0374, 1.045, 0.614],
  tail: [[0, 0.775, -0.48], [0, 0.69, -0.59], [0, 0.57, -0.665], [0, 0.435, -0.712]],
  fore: [[0.088, 0.715, 0.335], [0.102, 0.458, 0.262], [0.1, 0.176, 0.278], [0.099, 0.056, 0.304], [0.101, 0.016, 0.392]],
  hind: [[0.078, 0.742, -0.355], [0.108, 0.478, -0.232], [0.096, 0.248, -0.505], [0.095, 0.056, -0.474], [0.097, 0.016, -0.386]],
  heel: 0.62, glide: 0.06, stride: 1, lift: 0.1, bends: 21, nods: 5, reach: 13, round: true, heavy: 0.16, patient: 0.17,
};
class Hound extends Four {
  constructor() {
    super(BUILT);
  }

  protected acts(f: Foe, u: number, t: number, v: number): void {
    const { to, fast } = this.s;
    const all = (k: number, ...c: number[]): void => {
      for (const i of c) fast[i] = k;
    };
    void t;
    if (f.act === 'rest') {
      if (f.mode === 0) {
        // Down on its forelegs, which give way, and the back closes behind them.
        const k = 1 - soft(0.05, 0.5, u);
        all(20, RISE, PITCH, FLEX, NECK);
        to[RISE] = to[RISE]! - 0.13 * k;
        to[PITCH] = to[PITCH]! + 9 * k;
        to[FLEX] = to[FLEX]! + 16 * k;
        to[NECK] = to[NECK]! + 10 * k;
        to[EAR] = 34;
      } else if (f.mode === 1) {
        // What it has got hold of it shakes.
        const k = hump(0, 0.05, 0.35, 0.62, u);
        const w = sin(this.time * 36);
        all(60, HEADR, HEADY, NECKY);
        to[HEADR] = to[HEADR]! + 24 * w * k;
        to[HEADY] = to[HEADY]! + 17 * sin(this.time * 36 + 1) * k;
        to[NECKY] = to[NECKY]! + 8 * w * k;
        to[NECK] = to[NECK]! + 14 * k;
        to[TWIST] = 5 * w * k;
        to[JAW] = lerp(to[JAW]!, 3, k);
        to[RISE] = to[RISE]! - 0.05 * k;
        this.looks = 1 - k;
      }
      return;
    }
    if (f.act === 'dash') return;
    const wind = f.act === 'wind';
    switch (f.mode) {
      case 0:
        if (wind) {
          // It makes itself small: haunches under it, breast at the ground, and the eyes never leave whom it wants.
          const k = soft(0, 0.72, u);
          const last = soft(0.7, 1, u);
          all(24, RISE, PITCH, FLEX, FWD, NECK, TAIL, EAR);
          to[RISE] = -0.23 * k - 0.03 * last;
          to[FWD] = -0.1 * k - 0.04 * last;
          to[PITCH] = 7 * k - 6 * last;
          to[FLEX] = 17 * k + 7 * last;
          to[NECK] = 25 * k;
          to[HEADP] = 2;
          to[JAW] = 6 + 14 * k + 3 * last * sin(this.time * 50);
          to[EAR] = 52 * k;
          to[TAIL] = 30 * k + 6 * last * sin(this.time * 44);
        } else {
          // All of it one line, jaws first; over the top the forelegs come forward to land on.
          const out = 1 - soft(0.45, 0.86, u);
          const over = soft(0.42, 0.95, u);
          all(30, FLEX, PITCH, NECK, FWD, RISE);
          all(48, JAW);
          to[RISE] = 0.02;
          to[FWD] = 0.06 * out;
          to[PITCH] = -20 * out + 13 * over;
          to[FLEX] = -21 * out + 12 * over;
          to[NECK] = 13 * out - 7 * over;
          to[HEADP] = -6 * out + 8 * over;
          to[JAW] = u < 0.72 ? 46 : 2;
          to[EAR] = 56;
          to[TAIL] = 26 - 34 * out;
          for (const q of this.feet) {
            if (q.mode !== FREE) continue;
            const near = q.left ? 0.03 : -0.03;
            if (q.fore) this.hold(q, q.leg.ball[0] * 0.9, 0.42 - 0.3 * over, 0.74 - 0.12 * over + near, 40 * out, 26);
            else this.hold(q, q.leg.ball[0] * 0.8, 0.3 + 0.06 * out, lerp(-0.94, -0.3, over) + near, 88 * out + 20, 24);
          }
          this.looks = 0.5;
        }
        break;
      case 1:
        if (wind) {
          const k = soft(0, 0.6, u);
          all(26, FWD, NECK, HEADP, JAW, RISE);
          to[FWD] = -0.11 * k;
          to[RISE] = -0.05 * k;
          to[PITCH] = -5 * k;
          to[NECK] = -17 * k;
          to[HEADP] = 12 * k;
          to[JAW] = 10 + 32 * k;
          to[EAR] = 50 * k;
          to[TAIL] = 24;
        } else {
          // The neck shoots out, and only at the end of it the jaws meet.
          const k = soft(0, 0.35, u);
          all(52, FWD, NECK, HEADP, JAW, PITCH);
          to[FWD] = 0.17 * k;
          to[PITCH] = 7 * k;
          to[NECK] = 21 * k;
          to[HEADP] = -4;
          to[HEADR] = 14 * f.side * k;
          to[JAW] = u < 0.42 ? 48 : 0;
          to[RISE] = -0.03;
          to[EAR] = 56;
        }
        break;
      default: {
        // Nose to the sky.
        const k = wind ? soft(0.02, 0.42, u) : 1 - soft(0.72, 1, u);
        all(13, NECK, HEADP, JAW, FLEX);
        const voice = wind ? soft(0.3, 0.55, u) : k;
        to[NECK] = -30 * k + 1.5 * sin(this.time * 5) * k;
        to[HEADP] = -52 * k;
        to[JAW] = 4 + 26 * voice + 2.5 * sin(this.time * 31) * voice;
        to[EAR] = 48 * k;
        to[TAIL] = -10 * k;
        to[FLEX] = -5 * k;
        to[FWD] = -0.04 * k;
        to[PITCH] = -4 * k;
        to[HEADR] = 5 * sin(this.time * 3) * k;
        this.looks = 1 - k;
      }
    }
    if (v > 3 && f.mode !== 0) to[GAIT] = Math.max(1, to[GAIT]!);
    if (this.looks > 0.4) to[BEND] = to[BEND]! * 0.6;
    to[ROLL] = to[ROLL]! * 0.5;
  }
}

const BONES = fourBones(BUILT);

/** A dog of charred ribs with embers between them. Hunts in packs. */
export const hound: Breed = {
  size: 1,
  bearing: { ...DEAD, floats: true },
  pose: () => P({}),
  beast: () => new Hound(),
  falls: (names, world, throwAt, size, frozen) => new Fall(BONES, names, world, throwAt, size, frozen),
  // The hide on its ribs, on its back, on its neck, and a collar with what is left of a chain.
  wears: [6, 7.5, 6.5, 2.5],
};
