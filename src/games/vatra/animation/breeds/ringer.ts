import { bent, clamp, ease, mixPose, P, PI, rad, sin, cos, type Pose } from '../../stage/posing';
import { jointOf, onto, owned, spotOf, stood, toWorld, struck } from './hanging';
import { DEAD, type Breed } from './types';

/**
 * He is bent under his bell and never gets rid of it: it hangs on a gallows on his back (joint `heart`), swings after every step of his, and its clapper
 * (`t1`) swings after it. The log is held with both hands; when he rings, he drives it backwards past his side into the bell.
 */
const HANG = [0, 0.31, 0.6] as const;
/** Degrees from his back: how it lies against it, and where it likes to be. */
const [LIES, RESTS] = [15, 22];
const TWO = 0.46;

const STAND: Partial<Pose> = {
  lift: -0.03, hips: [10, 0, 4], chest: [19, 0, -3], head: [-19, 3, 0], foot_r: [-0.22, 0.08, 0], foot_l: [0.22, -0.12, 0],
  at: [-0.34, -0.38, 0.84], way: [0.86, -0.1, 0.24], front: [0, -1, 0.1], more: [TWO, 0, 0], elbow_r: [-1, 0.5, -0.1], elbow_l: [1, 0.3, -0.2],
};
/** The log goes round, thick end out: 0 is straight ahead, -130 behind him on the right. */
const round = (deg: number, k: number): Partial<Pose> => {
  const [a, b] = [rad(deg), rad(deg * 0.66)];
  return {
    lift: -0.07 - 0.05 * sin(PI * clamp(k)), sway: [0.02 - 0.05 * k, 0.04 - 0.12 * k, 0], hips: [10 + 5 * k, 0, deg * 0.2], chest: [14 + 13 * k, 5 - 10 * k, deg * 0.33], head: [-16 - 6 * k, 0, -deg * 0.42], foot_r: [-0.25, 0.2 - 0.3 * k, 0], foot_l: [0.26, -0.24 + 0.16 * k, 0], toes: [14 - 14 * k, 18 * k, 0],
    at: [-0.06 + 0.4 * sin(b), -0.1 - 0.42 * cos(b), 1.08 - 0.16 * k], way: [sin(a), -cos(a), 0.12 - 0.2 * k], front: [cos(a), sin(a), 0], more: [TWO, 0, 0], elbow_r: [-0.9, 0.6, 0.1], elbow_l: [0.9, 0.5, -0.1],
    hem: [0.05 * (k - 0.5), 0.04, 0], wind: [0.05 * (k - 0.5), 0.1, 0],
  };
};
const [BACK, OVER] = [-134, 112];

/** k: 0 the log is drawn far out to his right, 1 it has hit the bell behind him, and he has turned the bell into the blow. */
const strike = (k: number, tired = 0): Partial<Pose> => ({
  lift: -0.05 - 0.03 * k, sway: [0.03 - 0.07 * k, -0.02, 0], hips: [-1 + 6 * tired, 3 * k, -8 + 12 * k], chest: [-3 + 6 * k + 8 * tired, 8 - 12 * k, -20 + 30 * k], head: [2 - 4 * tired, 0, 24 - 34 * k], foot_r: [-0.27, 0.14, 0], foot_l: [0.27, -0.16, 0],
  at: [-0.58 + 0.06 * k, -0.24 + 0.1 * k, 1.0 + 0.06 * k], way: [-0.78 + 0.68 * k, 0.6 + 0.38 * k, 0.16 - 0.18 * k], front: [-0.7, -0.7, 0], more: [9, 0, 0], elbow_r: [-1, 0.2, 0.3],
  hand_l: [0.42, -0.34, 1.34], elbow_l: [1, 0.1, -0.5], wind: [0, 0.06, 0],
});
/** Struck three times during the hit, at 0, 0.4 and 0.8 of it. */
const RING = 0.4;
const beat = (t: number): number => {
  const p = (t % RING) / RING;
  const off = 1 - ease(0, 1, p / 0.42);
  return t >= 2 * RING ? 0.45 + 0.55 * off : Math.max(off, ease(0, 1, (p - 0.76) / 0.24) ** 2);
};

/** The log on its thick end: k 0 high over the ground, 1 it has come down. */
const rammed = (k: number): Partial<Pose> => ({
  lift: 0.0 - 0.13 * k, hips: [-3 + 14 * k, 0, 0], chest: [-7 + 20 * k, 0, 0], head: [-6 - 26 * k, 0, 0], foot_r: [-0.28, 0.08, 0], foot_l: [0.28, 0.02, 0], toes: [12 - 12 * k, 12 - 12 * k, 0],
  at: [-0.13, -0.46 - 0.1 * k, 1.6 - 0.42 * k], way: [0.05, -0.06, -1], front: [0, -1, 0], more: [-0.3, 0, 0], elbow_r: [-1, 0.2, 0.1], elbow_l: [1, 0.2, 0.2],
});

interface Bell {
  known: boolean;
  /** Back and forth, and to the side: how far, how fast, radians. */
  a: number;
  av: number;
  b: number;
  bv: number;
  /** The clapper in it. */
  c: number;
  cv: number;
  d: number;
  dv: number;
  /** Where it hung a moment ago, and how fast that moved. */
  at: [number, number, number];
  v: [number, number, number];
  rung: number;
  hum: number;
}
const bells = owned<Bell>(() => ({ known: false, a: rad(RESTS), av: 0, b: 0, bv: 0, c: 0, cv: 0, d: 0, dv: 0, at: [0, 0, 0], v: [0, 0, 0], rung: -1, hum: 0 }));
const { max, min, exp, atan2, asin } = Math;
const within = (x: number, a: number): number => max(-a, min(a, x));

export const ringer: Breed = {
  size: 1.65,
  built: { hipz: 0.8, thigh: 0.38, shin: 0.38, neck: 0.365, sh: 0.285, hip: 0.135 },
  bearing: { ...DEAD, long: 0.72, high: 0.5, wide: 1.5, limp: 0.1, drag: 0.35, odd: 0.45, looks: 26, quick: 3.2, soft: 1.3, ends: 'whole', style: ['tired', 'heavyJog', 'heavySprint'] },
  holds: true,
  pose(d): Pose {
    const breath = d.what === 'stand' ? sin((d.t ?? 0) * 1.1) : 0;
    const stand = P({ ...STAND, chest: [19 + 1.8 * breath, 0, -3], at: [-0.34, -0.38, 0.84 + 0.012 * breath] });
    if (d.what === 'walk') {
      const a = 2 * PI * d.step;
      const [s, c] = [sin(a), cos(a)];
      const fast = clamp((d.fast - 1) / 0.6);
      // Every step is a decision: he sinks into it, and the weight on his back comes after him.
      return P({
        ...STAND, lift: -0.05 - 0.03 * cos(2 * a), sway: [-0.05 * s, 0, 0], hips: [12 + 4 * fast, 6 * s, 6 * c], chest: [22 + 3 * cos(2 * a) + 5 * fast, -8 * s, -9 * c], head: [-22 - 3 * cos(2 * a) - 6 * fast, 4 * s, 4 * c],
        at: [-0.34 - 0.04 * s, -0.38 + 0.07 * c, 0.83 - 0.03 * s], way: [0.86, -0.1 - 0.12 * c, 0.24 + 0.1 * s], hem: [0.04 * s, 0.05, 0], wind: [0.03 * s, 0.1, 0],
      });
    }
    if (d.what === 'wind' || d.what === 'hit') {
      const i = d.what === 'wind' ? ease(0, 1, d.t * 1.5) : 1;
      if (d.mode === 1) {
        if (d.what === 'wind') return mixPose(stand, P(strike(ease(0, 1, (d.t - 0.86) / 0.14) ** 2)), i);
        return P(strike(beat(d.t), 0.25 * clamp(d.t * 1.2)));
      }
      if (d.mode === 2) {
        if (d.what === 'wind') return mixPose(stand, P(rammed(ease(0, 1, (d.t - 0.9) / 0.1) ** 2 * 0.35)), i);
        return P(rammed(0.35 + 0.65 * ease(0, 1, d.t * 3)));
      }
      const k = d.what === 'wind' ? 0.1 * ease(0, 1, (d.t - 0.86) / 0.14) : 0.1 + 0.9 * struck(d.t, 0.2, 0.44, 0.62);
      const to = P(round(BACK + (OVER - BACK) * k, clamp(k)));
      return d.what === 'wind' ? mixPose(stand, to, i) : to;
    }
    // Asleep he leans on the log, and the bell sleeps on him.
    if (d.what === 'sleep') return P({ ...STAND, lift: -0.09, hips: [16, 0, 2], chest: [26, 3, 0], head: [16, 8, 0], at: [-0.1, -0.52, 1.12], way: [0.06, -0.02, -1], front: [0, -1, 0], more: [-0.2, 0, 0], elbow_r: [-1, 0.2, -0.2], elbow_l: [1, 0.2, -0.2] });
    if (d.what === 'broken') return { ...bent(stand, d), more: [0.4, 0, 0] };
    return bent(stand, d);
  },
  after(m, f, dt) {
    const o = bells(m);
    const chest = jointOf(m, 'chest');
    const [heart, clapper] = [jointOf(m, 'heart'), jointOf(m, 't1')];
    const { grown } = m.frame;
    const p = toWorld(stood(m), spotOf(chest, ...HANG));
    // Where it would hang by itself, seen from his back.
    const free = atan2(chest[6]! / grown, chest[5]! / grown);
    const aside = asin(within(chest[4]! / grown, 1));
    if (!o.known || Math.hypot(p[0] - o.at[0], p[1] - o.at[1], p[2] - o.at[2]) > 2.5) {
      Object.assign(o, { known: true, a: max(rad(RESTS), free), av: 0, b: aside * 0.5, bv: 0, c: 0, cv: 0, d: 0, dv: 0, at: p, v: [0, 0, 0], rung: -1, hum: 0 });
    } else if (dt > 0) {
      const v = [(p[0] - o.at[0]) / dt, (p[1] - o.at[1]) / dt, (p[2] - o.at[2]) / dt] as Bell['v'];
      const keep = exp(-dt * 14);
      const was = o.v;
      o.v = [v[0] + (was[0] - v[0]) * keep, v[1] + (was[1] - v[1]) * keep, v[2] + (was[2] - v[2]) * keep];
      const [ax, az] = [within((o.v[0] - was[0]) / dt, 16), within((o.v[2] - was[2]) / dt, 16)];
      o.at = p;
      // Ahead, and to his right.
      const [c, s] = [cos(m.yaw.x), sin(m.yaw.x)];
      const [ahead, right] = [ax * c + az * s, -ax * s + az * c];
      const stroke = f.act === 'hit' && f.mode === 1 ? Math.floor(f.t / Math.max(0.01, f.long) / RING + 0.04) : f.act === 'hit' && f.mode === 2 ? 9 : -1;
      if (stroke >= 0 && stroke !== o.rung) {
        // Hit from the right, it goes to the left, and the clapper stays behind and comes down on the other side.
        // By the next stroke it is on its way back and meets the log.
        o.bv = stroke === 9 ? o.bv - 0.5 : min(0, o.bv) * 0.3 - 1.7;
        o.av += stroke === 9 ? 1.2 : 0.8;
        o.dv += stroke === 9 ? 0 : 5;
        o.cv -= stroke === 9 ? 6 : 1.5;
        o.hum = 1;
      }
      o.rung = stroke;
      o.hum *= exp(-dt * 3.6);
      const many = Math.ceil(dt * 90);
      const h = dt / many;
      const rest = max(rad(RESTS), free);
      const most = rad(26);
      for (let k = 0; k < many; k++) {
        const aa = 13 * (rest - o.a) + ahead * 0.45;
        const bb = 15 * (aside * 0.6 - o.b) - right * 0.5;
        o.av = (o.av + aa * h) * exp(-h * 1.5);
        o.bv = (o.bv + bb * h) * exp(-h * 1.2);
        o.a += o.av * h;
        o.b += o.bv * h;
        // His back is behind it.
        if (o.a < rad(LIES)) [o.a, o.av] = [rad(LIES), Math.abs(o.av) * 0.3];
        if (o.a > rad(62)) [o.a, o.av] = [rad(62), -Math.abs(o.av) * 0.3];
        if (Math.abs(o.b) > rad(24)) [o.b, o.bv] = [within(o.b, rad(24)), o.bv * -0.2];
        // The clapper hangs from the bell as the bell hangs from him.
        o.cv = (o.cv + (30 * (within(free - o.a, most) - o.c) - aa * 0.9) * h) * exp(-h * 1.6);
        o.dv = (o.dv + (30 * (within(aside - o.b, most) - o.d) - bb * 0.9) * h) * exp(-h * 1.6);
        o.c += o.cv * h;
        o.d += o.dv * h;
        if (Math.abs(o.c) > most) [o.c, o.cv] = [within(o.c, most), -o.cv * 0.35];
        if (Math.abs(o.d) > most) [o.d, o.dv] = [within(o.d, most), -o.dv * 0.35];
      }
    }
    const shiver = o.hum * 0.012 * sin(o.hum * 60);
    onto(chest, HANG[0], HANG[1], HANG[2], o.a + shiver, o.b, heart);
    onto(heart, 0, 0, -0.15, o.c, o.d, clapper);
  },
};
