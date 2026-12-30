import { P } from '../../stage/posing';
import type { Joint } from '../../stage/poses';
import type { Foe } from '../../realm/types';
import { Arm } from './beast-arms';
import { acos, bone, clamp, DEG, further, hang, hump, lerp, max, min, PI, seat, sin, soft, spot, Springs, turned, type M, type V } from './beast-bones';
import { FLEX, Four, FWD, GAIT, HEADP, HEADR, HEADY, JAW, LF, NECK, NECKY, PACE, PITCH, RF, RISE, ROLL, SIDE, TAIL, type Built } from './beast-four';
import { Fall, FIRST, fourBones, type Bones } from './beast-fall';
import { DEAD, type Breed } from './types';

/** Built in scripts/vatra/beasts/stag.py: the same places. */
const BUILT: Built = {
  back: [[0, 1.19, -0.095], [0, 1.19, -0.22], [0, 1.19, -0.35]],
  // Where the neck of a stag would be stands a man from his hips up.
  neck: [[0, 1.265, 0.545], [0, 1.475, 0.59], [0, 1.835, 0.608], [0, 1.925, 0.62]],
  names: ['waist', 'chest', 'neck', 'head'],
  jaw: [0, 1.944, 0.66],
  tail: [[0, 1.15, -0.735], [0, 1.05, -0.8]],
  fore: [[0.135, 1.005, 0.5], [0.15, 0.735, 0.395], [0.142, 0.435, 0.425], [0.139, 0.12, 0.432], [0.139, 0.012, 0.512]],
  hind: [[0.12, 1.07, -0.545], [0.158, 0.8, -0.35], [0.134, 0.525, -0.712], [0.13, 0.125, -0.672], [0.13, 0.012, -0.592]],
  heel: 0.75, glide: 0.05, stride: 1.02, lift: 0.085, bends: 13, nods: 4, reach: 14, round: false, heavy: 0.6, patient: 0.16,
};
const mirrored = (v: V): V => [-v[0], v[1], v[2]];
const [SHOULDER, ELBOW, WRIST, FIST, GRIP]: [V, V, V, V, V] = [[0.232, 1.755, 0.6], [0.318, 1.452, 0.585], [0.372, 1.19, 0.69], [0.392, 1.11, 0.738], [-0.376, 1.13, 0.742]];
/** From the grip of the spear down to its end, and up to its point. */
const [BUTT, POINT] = [1.1, 1.49];

/** What his arms do. Fists are held against the breast, as it stands at rest; the spear against the ground, in degrees. */
const [GX, GY, GZ, WP, WY, LX, LY, LZ, TWIST, GROWN, LOOSE] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

class Stag extends Four {
  private readonly arm = new Springs(11, 11);
  private right!: Arm;
  private left!: Arm;
  private hands!: [M, M, M];
  /** Seconds since he has thrown his spear. The next one grows out of his hand. */
  private thrownAt = 9;
  /** So far the spear has to lean, or its end would be in the ground. */
  private least = 0;

  constructor() {
    super(BUILT);
    this.arm.x[GROWN] = 1;
  }
  protected override get turns(): number {
    return 112;
  }
  protected override get eyes(): number {
    return 2;
  }
  protected override get curl(): number {
    return 10;
  }

  protected acts(f: Foe, u: number, t: number, v: number): void {
    const { to, fast } = this.s;
    const all = (k: number, ...c: number[]): void => {
      for (const i of c) fast[i] = k;
    };
    void t;
    const now = this.time;
    if (f.act === 'daze') {
      // He has run into a wall. All of him sways, and the antlers hang.
      const k = 1 - soft(0.82, 1, u);
      const w = now * 2.6;
      to[NECK] = (44 + 5 * sin(w)) * k;
      to[HEADP] = (54 + 9 * sin(w * 0.8)) * k;
      to[HEADR] = (15 * sin(w * 0.7) + 22 * hump(0, 0.02, 0.06, 0.16, u) * sin(now * 40)) * k;
      to[HEADY] = 14 * sin(w * 0.5) * k;
      to[ROLL] = 5 * sin(w * 0.7) * k;
      to[SIDE] = 0.07 * sin(w * 0.7 + 1) * k;
      to[RISE] = -0.1 * k;
      to[PITCH] = 6 * k;
      to[JAW] = 18 * k;
      to[TAIL] = -10;
      this.looks = 1 - k;
      return;
    }
    if (f.act === 'dash') {
      // Nothing is left of him but antlers and four legs.
      all(20, NECK, HEADP);
      to[NECK] = 52;
      to[HEADP] = 84;
      to[JAW] = 14;
      to[RISE] = to[RISE]! - 0.05;
      to[PITCH] = to[PITCH]! + 3;
      to[TAIL] = 60;
      this.looks = 0.25;
      return;
    }
    if (f.act === 'rest') {
      if (f.mode === 0) {
        // He sits back on his haunches until he stands, and only then the head comes up.
        const k = 1 - soft(0.05, 0.5, u);
        const late = 1 - soft(0.25, 0.75, u);
        const skid = k * soft(2, 8, v);
        all(14, RISE, PITCH, FLEX, NECK, HEADP);
        to[RISE] = to[RISE]! - 0.16 * skid - 0.03 * k;
        to[PITCH] = to[PITCH]! - 11 * skid;
        to[FLEX] = to[FLEX]! + 13 * skid;
        to[NECK] = to[NECK]! + 34 * late - 26 * skid;
        to[HEADP] = to[HEADP]! + 44 * late - 30 * skid;
        to[HEADR] = to[HEADR]! + 10 * sin(now * 13) * hump(0.45, 0.55, 0.65, 0.8, u);
        to[JAW] = 14 * k + 5;
        this.looks = 1 - late;
      } else if (f.mode === 1) {
        // Down on both forefeet again, and what hangs from the antlers is shaken off.
        const k = 1 - soft(0.1, 0.55, u);
        all(17, RISE, PITCH, NECK, HEADP);
        to[RISE] = to[RISE]! - 0.12 * hump(0, 0.12, 0.2, 0.5, u);
        to[PITCH] = to[PITCH]! + 6 * hump(0, 0.12, 0.2, 0.5, u);
        to[NECK] = to[NECK]! - 10 * k;
        to[HEADP] = to[HEADP]! - 14 * k;
        fast[HEADR] = 40;
        to[HEADR] = to[HEADR]! + 15 * sin(now * 27) * hump(0.3, 0.4, 0.6, 0.8, u);
        this.looks = 1 - k;
      }
      return;
    }
    const wind = f.act === 'wind';
    if (f.mode === 0) {
      // The head goes down, and one forefoot tears up the ground.
      const k = soft(0, 0.5, u);
      all(15, NECK, HEADP, RISE, PITCH, FWD);
      const last = soft(0.78, 1, u);
      to[NECK] = 47 * k;
      to[HEADP] = 78 * k;
      to[HEADR] = 5 * sin(now * 4) * (1 - last);
      to[RISE] = -0.07 * k - 0.07 * last;
      to[FWD] = -0.08 * k - 0.1 * last;
      to[PITCH] = 4 * k - 3 * last;
      to[FLEX] = 5 * k + 9 * last;
      to[JAW] = 6 + 14 * k;
      to[TAIL] = 40 * k;
      this.looks = 1 - 0.75 * k;
      if (wind && v < 1.6 && u > 0.12 && u < 0.76) {
        const q = this.feet[this.m.own[0]! > 0 ? LF : RF]!;
        const w = ((u - 0.12) / 0.64) * 2;
        const p = w - Math.floor(w);
        // Forward through the air, back along the ground.
        const go = soft(0, 0.42, p);
        const pull = soft(0.45, 0.95, p);
        this.hold(q, q.leg.ball[0], 0.02 + 0.3 * go * (1 - soft(0.3, 0.5, p)), q.leg.ball[2] + 0.16 * go - 0.42 * pull, 50 * go * (1 - go) * 2 + 34 * pull, 30);
      }
    } else if (f.mode === 1) {
      if (wind) {
        const k = soft(0, 0.7, u);
        all(18, NECK, HEADP, RISE, PITCH, FWD);
        to[NECK] = 62 * k;
        to[HEADP] = 98 * k;
        to[HEADR] = 13 * f.side * k;
        to[RISE] = -0.17 * k;
        to[PITCH] = 9 * k;
        to[FLEX] = 7 * k;
        to[FWD] = -0.05 * k;
        to[JAW] = 4;
        to[TAIL] = 34 * k;
        this.looks = 1 - 0.8 * k;
      } else {
        // From below, with the whole back behind it, until the forefeet leave the ground.
        const k = soft(0, 0.5, u);
        all(34, NECK, HEADP, HEADR);
        all(24, RISE, PITCH, FWD, FLEX);
        to[NECK] = lerp(40, -17, k);
        to[HEADP] = lerp(60, -34, k);
        to[HEADR] = -9 * f.side;
        to[RISE] = 0.05 * k;
        to[PITCH] = -21 * k;
        to[FLEX] = -9 * k;
        to[FWD] = 0.16 * k;
        to[JAW] = 24;
        this.looks = 0.2;
        for (const i of [LF, RF]) {
          const q = this.feet[i]!;
          const near = q.left === f.side > 0 ? 0.07 : -0.05;
          if (u > 0.12) this.hold(q, q.leg.ball[0] * 0.9, 0.36 + near, q.leg.ball[2] + 0.14 + near, 60, 22);
        }
      }
    } else {
      // The hind part runs on, the hunter turns to whom he hunts.
      const k = wind ? soft(0, 0.55, u) : 1 - soft(0.55, 1, u);
      all(16, NECK, NECKY);
      to[NECK] = (wind ? -7 : 17) * k + 4;
      to[HEADP] = 2;
      to[HEADR] = 0;
      to[JAW] = wind ? 6 + 10 * k : 26 * k;
    }
    if (v > 3) to[GAIT] = max(1, to[GAIT]!);
  }

  protected override sleeps(k: number, u = 0): void {
    super.sleeps(k, u);
    // His chin lies on his breast, and the spear before his knees.
    const { to } = this.s;
    to[NECK] = lerp(to[NECK]!, 24, k);
    to[NECKY] = lerp(to[NECKY]!, 8 * (this.m.own[0]! > 0 ? 1 : -1), k);
    to[HEADP] = lerp(to[HEADP]!, 46, k);
    to[HEADY] = lerp(to[HEADY]!, 10, k);
  }
  protected override broken(k: number, t: number): void {
    super.broken(k, t);
    const { to } = this.s;
    to[NECK] = 38 + 5 * sin(this.time * 4.4);
    to[HEADP] = 48 + 6 * sin(this.time * 3);
  }

  /** Goals of the arms. They only ask what the rest of him does. */
  private carries(f: Foe, u: number): void {
    const { arm, s, time } = this;
    const { to, fast } = arm;
    const { x } = s;
    const { own } = this.m;
    const pace = x[PACE]!;
    const run = pace * min(1, x[GAIT]! / 1.2);
    const beat = this.beat * 2 * PI;
    fast.fill(12);
    // At a walk the spear stands beside him; the faster he is the lower it is held.
    to[GX] = lerp(-0.385, -0.42, run);
    to[GY] = 1.13 + 0.03 * pace + 0.09 * run + 0.02 * sin(beat * 2) * pace;
    to[GZ] = 0.735 - 0.1 * run + 0.05 * sin(beat) * pace;
    to[WP] = 4 + 9 * pace + 47 * run + 2 * sin(time * 0.8 + own[15]! * 3);
    to[WY] = 0;
    // The other arm swings against the gait, or is bent before the breast.
    to[LX] = lerp(0.36, 0.3, run) + 0.02 * sin(time * 0.7);
    to[LY] = lerp(1.13, 1.32, run) + 0.03 * sin(beat * 2 + 1) * pace;
    to[LZ] = lerp(0.7, 0.92, run) + (0.11 * (1 - run) + 0.06 * run) * sin(beat + 0.6) * pace;
    to[TWIST] = 5 * sin(beat) * pace * (1 - run);
    to[GROWN] = 1;
    to[LOOSE] = 0;
    const wind = f.act === 'wind';
    if (f.act === 'sleep' || f.act === 'rise') {
      const k = this.sleeping;
      to[WP] = lerp(to[WP]!, 88, k);
      to[GY] = lerp(to[GY]!, 1.15, k);
      to[GZ] = lerp(to[GZ]!, 0.86, k);
      to[LY] = lerp(to[LY]!, 1.17, k);
      to[LZ] = lerp(to[LZ]!, 0.9, k);
      to[LX] = lerp(to[LX]!, 0.16, k);
      to[WY] = 24 * k;
    } else if (f.act === 'daze' || f.stun > 0.12 || f.broken > 0) {
      // On the spear he holds himself up; the other hand hangs.
      to[GY] = 1.38;
      to[GZ] = 0.98;
      to[WP] = 13 + 5 * sin(time * 1.8);
      to[LX] = 0.3;
      to[LY] = 1.16;
      to[LZ] = 0.72 + 0.06 * sin(time * 2.1);
      to[LOOSE] = 1;
    } else if (f.mode === 0 && (f.act === 'dash' || wind || f.act === 'hit' || (f.act === 'rest' && u < 0.3))) {
      const k = wind ? soft(0.1, 0.7, u) : 1;
      to[GX] = lerp(to[GX]!, -0.44, k);
      to[GY] = lerp(to[GY]!, 1.22, k);
      to[GZ] = lerp(to[GZ]!, 0.5, k);
      to[WP] = lerp(to[WP]!, 84, k);
      to[LX] = lerp(to[LX]!, 0.44, k);
      to[LY] = lerp(to[LY]!, 1.24, k);
      to[LZ] = lerp(to[LZ]!, 0.46, k);
    } else if (f.mode === 1 && (wind || f.act === 'hit')) {
      // Both arms are flung back as the head comes up.
      fast.fill(wind ? 13 : 22);
      to[GX] = wind ? -0.4 : -0.52;
      to[GY] = wind ? 1.2 : 1.34;
      to[GZ] = wind ? 0.62 : 0.34;
      to[WP] = wind ? 74 : 58;
      to[LX] = wind ? 0.36 : 0.56;
      to[LY] = wind ? 1.2 : 1.36;
      to[LZ] = wind ? 0.66 : 0.36;
    } else if (f.mode === 2 && wind) {
      const k = soft(0, 0.6, u);
      const last = soft(0.75, 1, u);
      fast.fill(15);
      to[GX] = lerp(to[GX]!, -0.36, k);
      to[GY] = lerp(to[GY]!, 2.06, k);
      to[GZ] = lerp(to[GZ]!, 0.4 - 0.08 * last, k);
      // Its point goes where he looks.
      to[WP] = lerp(to[WP]!, 88 + this.nod * 0.5, k);
      to[WY] = (this.seen ? clamp(this.gaze, -110, 110) : 0) * k;
      to[LX] = lerp(to[LX]!, 0.2, k);
      to[LY] = lerp(to[LY]!, 1.72, k);
      to[LZ] = lerp(to[LZ]!, 1.12, k);
      to[TWIST] = -30 * k - 8 * last;
      this.thrownAt = -1;
    } else if (f.mode === 2 && f.act === 'hit') {
      fast.fill(25);
      to[GX] = -0.05;
      to[GY] = 1.62;
      to[GZ] = 1.16;
      to[WP] = 100;
      to[WY] = this.seen ? clamp(this.gaze, -110, 110) : 0;
      to[LX] = 0.42;
      to[LY] = 1.24;
      to[LZ] = 0.5;
      to[TWIST] = 32;
    }
    if (this.thrownAt < 0 && f.act !== 'wind') {
      this.thrownAt = f.act === 'hit' && f.mode === 2 ? 0 : 9;
      if (!this.thrownAt) arm.x[GROWN] = 0;
    }
    if (this.thrownAt >= 0 && this.thrownAt < 0.75) {
      // Empty; then a new one grows out of his fist, both ways.
      this.thrownAt += this.dt;
      to[GROWN] = to[WY] = 0;
      fast[WP] = fast[WY] = 14;
    } else if (arm.x[GROWN]! < 0.98) {
      fast[GROWN] = 8;
      to[WY] = 0;
    }
  }

  protected override head(ribs: M, yaw: number, pitch: number, roll: number, nod: number, open: number): void {
    const { arm, j } = this;
    const { x } = this.s;
    const f = this.f;
    if (!this.hands) {
      const o = this.m.joints;
      this.hands = [bone(o, 'hand_r'), bone(o, 'hand_l'), bone(o, 'weapon')];
      this.right = new Arm([mirrored(SHOULDER), mirrored(ELBOW), mirrored(WRIST)], bone(o, 'arm_r'), bone(o, 'fore_r'));
      this.left = new Arm([SHOULDER, ELBOW, WRIST], bone(o, 'arm_l'), bone(o, 'fore_l'));
    }
    this.carries(f, this.since / max(0.01, f.long));
    if (f.act === 'sleep') arm.settle();
    else arm.step(this.dt);
    const a = arm.x;
    const look = this.look();
    const [waist, chest, neck, head] = j.neck as [M, M, M, M];
    // Lying on its side he lies as the stag does. Standing he stays upright whatever the back under him does.
    const down = soft(0, 0.5, this.lies);
    const lean = x[NECK]! * DEG;
    const face = (look[0]! + x[HEADY]!) * DEG;
    const turn = (look[0]! * 0.62 + x[NECKY]! + x[HEADY]! * 0.3) * DEG;
    const twist = a[TWIST]! * DEG;
    turned(waist, yaw * 0.6 + turn * 0.4 + twist * 0.25, pitch * lerp(0.45, 0.9, down) + lean * 0.5 - nod * 0.6 * DEG, roll * lerp(0.55, 1, down));
    turned(chest, yaw * 0.3 + turn + twist, pitch * lerp(0.16, 0.9, down) + lean + open * 2 * DEG, roll * lerp(0.3, 1, down));
    turned(neck, lerp(turn, face, 0.45) + twist * 0.3, lean * 0.86 + (x[HEADP]! + look[1]!) * 0.22 * DEG, roll * lerp(0.2, 1, down) + x[HEADR]! * 0.3 * DEG);
    turned(head, face, (x[HEADP]! + look[1]!) * DEG + pitch * 0.12, x[HEADR]! * DEG + roll * lerp(0.15, 1, down));
    let up = ribs;
    for (let i = 0; i < 4; i++) {
      hang(j.neck[i]!, up, BUILT.neck[i]!);
      up = j.neck[i]!;
    }
    hang(further(j.jaw, head, 0, max(0, x[JAW]!) * DEG, 0), head, BUILT.jaw!);

    /* The right hand holds the spear, and never pushes its end into the ground. */
    const [hr, hl, spear] = this.hands;
    spot(at, chest, a[GX]!, a[GY]!, a[GZ]!);
    const need = acos(clamp((at[1] - 0.03) / BUTT, -1, 1));
    this.least += clamp(need - this.least, -12 * this.dt, 18 * this.dt);
    const wp = max(a[WP]! * DEG, this.least);
    // Between fist and wood there is some play, or his wrist would break.
    turned(hr, a[WY]! * DEG, wp * 0.72 + 0.28 * lean, 0);
    turned(spear, a[WY]! * DEG, wp, 0);
    // From the fist back to the wrist.
    const w = WRIST;
    const [dx, dy, dz] = [-w[0] - GRIP[0], w[1] - GRIP[1], w[2] - GRIP[2]];
    to3[0] = at[0] + hr[0]! * dx + hr[1]! * dy + hr[2]! * dz;
    to3[1] = at[1] + hr[4]! * dx + hr[5]! * dy + hr[6]! * dz;
    to3[2] = at[2] + hr[8]! * dx + hr[9]! * dy + hr[10]! * dz;
    spot(from, chest, -SHOULDER[0], SHOULDER[1], SHOULDER[2]);
    way(out, chest, -0.62, -0.42 + 0.5 * soft(1.4, 1.9, a[GY]!), -0.7);
    this.right.solve(from, to3, out);
    seat(hr, to3[0], to3[1], to3[2], mirrored3);
    hang(spear, hr, GRIP);
    const g = a[GROWN]!;
    if (g < 0.995) {
      // It comes out of the fist lengthwise first.
      const [thin, long] = [max(0.001, min(1, g * 2.4)), max(0.001, g)];
      for (let r = 0; r < 12; r += 4) {
        spear[r] = spear[r]! * thin;
        spear[r + 1] = spear[r + 1]! * long;
        spear[r + 2] = spear[r + 2]! * thin;
      }
      hang(spear, hr, GRIP);
    }

    /* The left one follows its own forearm. */
    spot(to3, chest, a[LX]!, a[LY]!, a[LZ]!);
    spot(from, chest, SHOULDER[0], SHOULDER[1], SHOULDER[2]);
    way(out, chest, 0.62, -0.42, -0.7);
    this.left.solve(from, to3, out);
    const L = this.m.joints.fore_l!;
    hang(further(hl, L, 0, (6 + 10 * a[LOOSE]!) * DEG, 0), L, WRIST);
  }
}
const [at, from, to3, out]: [V, V, V, V] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
const mirrored3 = mirrored(WRIST);
function way(o: V, a: M, x: number, y: number, z: number): void {
  o[0] = a[0]! * x + a[1]! * y + a[2]! * z;
  o[1] = a[4]! * x + a[5]! * y + a[6]! * z;
  o[2] = a[8]! * x + a[9]! * y + a[10]! * z;
}

/* His body falls with that of the stag, the spear by itself. */
const F = FIRST;
const MORE: Partial<Bones> = {
  points: [
    ['chest', SHOULDER, 0.1], ['chest', mirrored(SHOULDER), 0.1], ['chest', [0, 1.5, 0.52], 0.15], ['head', [0, 1.95, 0.62], 0.1], ['head', [0.42, 2.72, 0.54], 0.03], ['head', [-0.42, 2.72, 0.54], 0.03],
    ['fore_l', ELBOW, 0.04], ['hand_l', FIST, 0.04], ['fore_r', mirrored(ELBOW), 0.04], ['hand_r', mirrored(FIST), 0.04], ['weapon', [GRIP[0], GRIP[1] - BUTT, GRIP[2]], 0.02], ['weapon', [GRIP[0], GRIP[1] + POINT, GRIP[2]], 0.02],
    ['head', [0, 1.9, 0.94], 0.05],
  ],
  rods: [
    [4, F + 2, 1], [0, F + 2, 0.4], [1, F + 2, 0.4], [6, F + 2, 0.12], [F, F + 1, 1], [F, F + 2, 1], [F + 1, F + 2, 1], [4, F, 0.1], [4, F + 1, 0.1], [F + 3, F, 0.8], [F + 3, F + 1, 0.8], [F + 3, F + 2, 0.3],
    [F + 3, F + 4, 1], [F + 3, F + 5, 1], [F + 4, F + 5, 1], [F + 3, F + 12, 1], [F + 4, F + 12, 1], [F + 5, F + 12, 1], [F, F + 6, 1], [F + 6, F + 7, 1], [F + 1, F + 8, 1], [F + 8, F + 9, 1], [F + 10, F + 11, 1],
  ],
  apart: [[F + 12, F + 2, 0.75], [F + 4, F + 2, 0.85], [F + 5, F + 2, 0.85], [F + 7, F, 0.5], [F + 9, F + 1, 0.5], [F + 6, F + 2, 0.8], [F + 8, F + 2, 0.8], [F + 3, 6, 0.8], [F + 2, 6, 0.85]],
  joints: {
    waist: [4, F + 2, 0], chest: [F, F + 1, F + 3], neck: [F + 2, F + 3, F], head: [F + 4, F + 5, F + 12], jaw: [F + 4, F + 5, F + 12],
    arm_l: [F, F + 6, F + 1], fore_l: [F + 6, F + 7, F + 1], hand_l: [F + 6, F + 7, F + 1], arm_r: [F + 1, F + 8, F], fore_r: [F + 8, F + 9, F], hand_r: [F + 8, F + 9, F], weapon: [F + 10, F + 11, F + 9],
  } as Partial<Record<Joint, readonly [number, number, number]>>,
};
const BONES = fourBones(BUILT, MORE, false);

/** A hunter with the body of a stag. */
export const stag: Breed = {
  size: 1,
  bearing: { ...DEAD, floats: true },
  pose: () => P({}),
  beast: () => new Stag(),
  falls: (names, world, throwAt, size, frozen) => new Fall(BONES, names, world, throwAt, size, frozen),
  // Bark on his breast, moss on his back, moss on his antlers.
  wears: [7, 8, 7.5],
};
