import { P } from '../../stage/posing';
import type { Joint } from '../../stage/poses';
import type { Foe } from '../../realm/types';
import type { Around } from '../drive';
import type { Mover } from '../mover';
import { abs, around as turnedAround, atan2, axisOf, bone, clamp, cos, DEG, further, hang, hump, into, lerp, max, min, PI, seat, sin, soft, Springs, turned, wrap, type M, type V } from './beast-bones';
import { Fall, type Bones } from './beast-fall';
import { Six } from './beast-six';
import { DEAD, type Beast, type Breed } from './types';

/* Built in scripts/vatra/beasts/scarab.py: the same places. Every plate is a piece of a ball; `ANGLE` says which, in degrees from its top to its back, `PLACE` where the middle of that ball is. */
const MANY = 8;
const ANGLE = Array.from({ length: MANY }, (_, k) => -50 + 14 * k);
const PLACE: readonly V[] = [[0, 0.437, 0.24], [0, 0.471, 0.13], [0, 0.475, 0.03], [0, 0.456, -0.055], [0, 0.421, -0.125], [0, 0.376, -0.175], [0, 0.329, -0.205], [0, 0.287, -0.217]];
/** The middle of the body, around which it closes. The ball stands so high over the ground. */
const MIDDLE: V = [0, 0.47, -0.02];
export const BALL = 0.632;
const [HEAD, JAW, FEELER]: [V, V, V] = [[0, 0.47, 0.64], [0.103, 0.404, 0.917], [0.129, 0.521, 0.917]];
const LEGS: [V, V, V, V][] = [
  [[0.27, 0.4, 0.36], [0.56, 0.525, 0.61], [0.7, 0.13, 0.78], [0.745, 0.012, 0.885]],
  [[0.3, 0.385, -0.01], [0.655, 0.53, -0.025], [0.8, 0.13, -0.05], [0.905, 0.012, -0.06]],
  [[0.27, 0.4, -0.36], [0.57, 0.53, -0.575], [0.715, 0.13, -0.77], [0.775, 0.012, -0.87]],
];

/** Folded in under the shell, thigh and shin of the left legs: knees up between the belly and the plates, heels under it. */
const FOLDED = [[-0.35, 0.75, -0.55, -0.1, -0.8, -0.55], [-0.2, 0.85, 0.45, -0.25, -0.77, -0.58], [-0.35, 0.75, 0.55, -0.1, -0.8, 0.55]] as const;
const way = new Float64Array(6);
const set = (a: number, b: number, c: number, d: number, e: number, f: number): void => void (([way[0], way[1], way[2]] = [a, b, c]), ([way[3], way[4], way[5]] = [d, e, f]));

/** What has a spring. Degrees and metres. CURL: 0 it stands, 1 it is a ball. LIES: its middle is as high as that of the ball. */
const [RISE, FWD, SIDE, PITCH, ROLL, YAW, CURL, LIES, HEADP, HEADY, HEADR, GAPE, FEEL, FLARE, TURN, BASE, SLOPE, TILT] = Array.from({ length: 18 }, (_, i) => i) as [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
/** How the ball stands: it rolls with the ground, it turns to where its feet are down, it turns onto its back. */
const [STANDS, ROLLS, RIGHTS, OVER] = [0, 1, 2, 3] as const;

class Scarab implements Beast {
  private readonly s = new Springs(18, 12);
  six!: Six;
  private plates!: M[];
  private b!: { hull: M; head: M; jaws: [M, M]; feelers: [M, M]; bosses: [M, M] };
  private made = false;
  private time = 0;
  private since = 0;
  private flew = false;
  private kicks = false;
  private readonly eye = { x: 0, y: 0, z: 0 };
  /** How the whole body is turned against how it stands, how that is to end, and the way there: around which axis, how far still, how fast. */
  readonly q: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  private how: 0 | 1 | 2 | 3 = STANDS;
  private readonly axis: V = [1, 0, 0];
  private left = 0;
  private quick = 0;
  private readonly end: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  private lastX = 0;
  private lastZ = 0;
  private lastYaw = 0;

  private begin(m: Mover): void {
    this.made = true;
    const o = m.joints;
    this.six = new Six(LEGS, o, 0.34);
    this.plates = PLACE.map((_, k) => bone(o, `s${k + 1}`));
    this.b = { hull: bone(o, 'waist'), head: bone(o, 'head'), jaws: [bone(o, 'jaw_l'), bone(o, 'jaw_r')], feelers: [bone(o, 'ear_l'), bone(o, 'ear_r')], bosses: [bone(o, 'shell_l'), bone(o, 'shell_r')] };
    this.time = 20 * (1 + m.own[3]!);
    this.six.beat = 0.5 + 0.5 * m.own[2]!;
  }

  drive(m: Mover, f: Foe, x: number, y: number, z: number, dt: number, far: boolean, slow: number, around: Around): void {
    if (!this.made) this.begin(m);
    const { s, six } = this;
    const { stamp, alpha } = around;
    const known = m.place(x, y, z, m.faces.at(f.yaw, stamp, alpha, !m.known), dt, f.act === 'dash' ? 26 : 11);
    if (!known) m.reset();
    const flying = !f.grounded && f.vy !== 0 && f.act !== 'sleep' && y - around.under(x, z) > 0.2;
    m.follow(flying, 15, dt);
    m.behind += dt;
    if (far && known && !m.halves(dt)) return;
    dt = min(m.behind, 0.1);
    m.behind = 0;
    if (!far) m.half = false;
    m.far = far;
    const t = m.stop.step(dt, f.hold > 0) * slow;
    this.time += t;
    m.hurtF.step(0, 13, t);
    m.hurtL.step(0, 11, t);
    m.hurtR.step(0, 11, t);
    this.since = max(0, m.times.at(f.t, stamp, alpha, m.did !== f.act) - m.stop.behind);
    m.did = f.act;
    const u = this.since / max(0.01, f.long);
    const v = m.speed;

    this.plain(m, v, around, f);
    this.kicks = false;
    let free = this.does(m, f, u, v);
    if (f.act !== 'sleep' && f.act !== 'dash' && f.act !== 'daze' && f.broken <= 0 && f.thrown > 0 && flying) {
      // In the air it closes, and falls as it comes.
      if (this.how !== ROLLS) this.how = ROLLS;
      s.to[CURL] = 1;
      s.fast[CURL] = 22;
      this.flew = free = true;
    } else if (this.flew) {
      if (this.how === ROLLS) this.rights(5);
      this.flew = this.left > 0.7;
      if (this.flew) s.to[CURL] = 1;
      free = this.flew;
    }
    if (m.hurtF.x || m.hurtL.x) {
      s.to[PITCH] = s.to[PITCH]! - 9 * m.hurtF.x;
      s.to[ROLL] = s.to[ROLL]! - 12 * m.hurtL.x;
      s.to[HEADP] = s.to[HEADP]! + 26 * abs(m.hurtF.x);
      s.to[YAW] = s.to[YAW]! + 9 * m.hurtR.x;
    }
    if (!known || f.act === 'sleep') {
      s.settle();
      this.flew = false;
      this.how = STANDS;
      turned(this.q, 0, 0, 0);
      six.anew(m, around);
    } else s.step(t);
    this.rolls(m, t, known);

    /* The hull. */
    const { x: q } = s;
    const curl = clamp(q[CURL]!, 0, 1);
    const w = six.beat * 2 * PI;
    const pace = soft(0.15, 1.6, v) * (1 - curl);
    const rest = 1 - max(curl, q[LIES]!);
    const { hull } = this.b;
    turned(h1, (q[YAW]! + 2.6 * sin(w) * pace) * DEG, (q[PITCH]! + 1.2 * cos(2 * w) * pace) * DEG + q[SLOPE]! * rest, (q[ROLL]! + 2.4 * sin(w + 0.7) * pace) * DEG + q[TILT]! * rest);
    into(hull, this.q, h1);
    seat(hull, q[SIDE]!, lerp(MIDDLE[1] + q[RISE]! + q[BASE]! + 0.012 * cos(2 * w + 0.6) * pace, BALL, 1 - rest) + (1 - rest) * 0.4 * q[RISE]!, MIDDLE[2] + q[FWD]!, MIDDLE);

    // Folded under the shell or on the ground.
    const away = curl > 0.2 || free;
    if (away)
      for (let i = 0; i < 6; i++) {
        const c = six.claws[i]!;
        // On its back it kicks: see `does`.
        if (this.kicks) continue;
        six.hold(c, hull, FOLDED[i >> 1]!, 15);
        if (!known || f.act === 'sleep') c.held.settle();
      }
    six.walk(m, f, dt, t, away, around);
    s.to[BASE] = six.base;
    s.to[SLOPE] = six.slope;
    s.to[TILT] = six.tilt;

    this.draw(m, curl, t, f, far);
  }

  /** Standing and walking. */
  private plain(m: Mover, v: number, around: Around, f: Foe): void {
    const { s, time } = this;
    const { to, fast } = s;
    const { own } = m;
    const still = 1 - soft(0.1, 0.8, v);
    const breath = sin(time * (1.9 + 0.3 * own[5]!));
    const omega = clamp(-m.yaw.v, -5, 5);
    fast.fill(12);
    to.fill(0);
    to[RISE] = 0.006 * breath * still - 0.02 * soft(1, 3.4, v);
    to[SIDE] = still * 0.018 * sin(time * 0.6 + 3 * own[6]!);
    to[PITCH] = -clamp(m.ahead.x, -20, 20) * 0.3 + 0.7 * breath * still;
    to[ROLL] = -omega * soft(0.5, 3, v) * 1.6;
    to[TURN] = omega;
    to[GAPE] = 7 + 5 * breath + 9 * max(0, sin(time * 1.7 + 4 * own[7]!)) ** 6;
    to[FEEL] = 0;
    to[FLARE] = 0.12 * breath * still;
    to[HEADR] = 4 * own[8]!;
    fast[HEADY] = fast[HEADP] = 9;
    if (f.act !== 'sleep' && around.eyes(f.target, this.eye)) {
      const [dx, dz] = [this.eye.x - m.x, this.eye.z - m.z];
      const d = Math.hypot(dx, dz);
      if (d < 24 && d > 0.3) {
        const gaze = -wrap(atan2(dz, dx) - m.yaw.x) / DEG;
        to[HEADY] = abs(gaze) > 140 ? 0 : clamp(gaze, -30, 30);
        to[HEADP] = clamp(atan2(m.high.x + 0.55 - this.eye.y + 0.3, d) / DEG, -20, 14);
      }
    }
  }

  /** What else it does. True: it does not stand on its feet. */
  private does(m: Mover, f: Foe, u: number, v: number): boolean {
    const { s, time, six } = this;
    const { to, fast } = s;
    const { hull } = this.b;
    const { act } = f;
    if (act !== 'dash' && act !== 'daze' && this.how === ROLLS && !this.flew) this.rights(max(4, min(18, v / BALL)));
    if (act === 'sleep') {
      to[CURL] = 1;
      to[ROLL] = 14 * m.own[1]!;
      to[PITCH] = 12 * m.own[2]!;
      return true;
    }
    if (act === 'rise') {
      // A stone that was none: it opens, and shakes the earth off its plates.
      to[CURL] = 1 - soft(0.18, 0.6, u);
      fast[CURL] = 15;
      const k = hump(0.6, 0.68, 0.85, 1, u);
      fast[ROLL] = 40;
      to[ROLL] = 6 * sin(time * 38) * k;
      to[FLARE] = 0.8 * k;
      to[GAPE] = 30 * k;
      return to[CURL]! > 0.5;
    }
    if (f.broken > 0) {
      const w = time * 2.2;
      to[RISE] = -0.17 * min(1, f.broken * 3);
      to[PITCH] = 7 + 2 * sin(w * 2);
      to[ROLL] = 6 * sin(w);
      to[HEADP] = 24 + 6 * sin(w * 1.4);
      to[HEADY] = 10 * sin(w * 0.8);
      to[GAPE] = 22 + 10 * sin(w * 2);
      to[FLARE] = 0.9;
      return false;
    }
    if (act === 'dash') {
      to[CURL] = 1;
      fast[CURL] = 26;
      to[YAW] = to[ROLL] = to[PITCH] = to[SIDE] = to[RISE] = 0;
      fast[PITCH] = 20;
      this.how = ROLLS;
      return true;
    }
    if (act === 'daze') {
      const left = f.long * (1 - u);
      const up = left < 0.62;
      if (this.how === ROLLS || (this.how === STANDS && !up)) this.over(m);
      if (up && this.how === OVER) {
        // A push, and it falls over its side onto its feet.
        this.how = RIGHTS;
        turned(this.end, 0, 0, 0);
        this.axis[0] = this.axis[1] = 0;
        this.axis[2] = m.own[4]! > 0 ? 1 : -1;
        this.left = PI;
        this.quick = 0;
      }
      const k = up ? 0 : soft(0, 0.12, u);
      to[LIES] = this.how === OVER || this.left > 0.8 ? 1 : 0;
      fast[LIES] = 16;
      to[CURL] = up ? (this.left > 1.1 ? 0.5 : 0) : this.left > 0.9 ? 1 : 0.06;
      fast[CURL] = 14;
      const rock = k * (1 - 0.5 * u);
      const push = hump(0.5, 0.62, 0.66, 0.7, u);
      to[ROLL] = 10 * sin(time * 5.1) * rock + 16 * push;
      to[PITCH] = 8 * sin(time * 3.7 + 1) * rock;
      fast[ROLL] = fast[PITCH] = 14;
      to[GAPE] = 24 + 16 * sin(time * 9);
      to[HEADP] = -14 + 9 * sin(time * 5.3);
      to[HEADY] = 22 * sin(time * 4.1);
      to[FLARE] = 0.5;
      this.kicks = this.how === OVER && this.s.x[CURL]! < 0.45;
      if (this.kicks)
        for (let i = 0; i < 6; i++) {
          const c = six.claws[i]!;
          const w = time * (9 + 1.5 * m.own[i]!) + i * 2.1;
          // Thighs out, shins up into the air (which is down, for a beetle), and all of them look for something to hold on to.
          const [x, z] = [0.12 * sin(w), (1 - (i >> 1)) * 0.55 + 0.32 * cos(w)];
          set(0.85 + x, 0.1 - 0.16 * cos(w), z, 0.25 + 1.6 * x, -0.95, 0.6 * z + 0.3 * sin(w + 0.8));
          six.hold(c, hull, way, 18);
        }
      return this.how === OVER || this.left > 0.6;
    }
    if (f.stun > 0.12) {
      const w = time * 3;
      to[ROLL] = 6 * sin(w);
      to[PITCH] = 4 * sin(w * 0.7);
      to[HEADP] = 20;
      to[HEADY] = 16 * sin(w * 0.8);
      to[GAPE] = 20;
      to[RISE] = -0.06;
      return false;
    }
    if (act !== 'wind' && act !== 'hit' && act !== 'rest') return false;
    if (f.mode === 0) {
      if (act === 'wind') {
        // It pulls its head in, sinks, and one plate after the other falls shut. Then it leans back, and goes.
        const k = soft(0.05, 0.3, u);
        to[RISE] = -0.09 * k * (1 - soft(0.3, 0.6, u));
        to[HEADP] = 40 * k;
        to[GAPE] = 2;
        to[FLARE] = 1.2 * hump(0.02, 0.16, 0.25, 0.45, u);
        to[CURL] = soft(0.2, 0.62, u);
        fast[CURL] = 20;
        fast[PITCH] = 13;
        to[PITCH] = -30 * hump(0.6, 0.86, 0.94, 1, u) + 6 * soft(0.95, 1, u);
        to[FWD] = -0.12 * hump(0.6, 0.86, 0.94, 1, u);
        return this.s.x[CURL]! > 0.3;
      }
      if (act === 'rest') {
        // It opens as soon as its feet are below it.
        const shut = this.left > 0.75 || u < 0.08;
        to[CURL] = shut ? 1 : 0;
        fast[CURL] = shut ? 22 : 11;
        const k = hump(0.5, 0.58, 0.72, 0.85, u);
        fast[ROLL] = 34;
        to[ROLL] = 5 * sin(time * 34) * k;
        to[FLARE] = 0.7 * k;
        return shut;
      }
      return false;
    }
    if (act === 'rest') {
      const k = 1 - soft(0.1, 0.6, u);
      to[PITCH] = 5 * k;
      to[FWD] = 0.08 * k;
      fast[HEADR] = 30;
      to[HEADR] = 13 * sin(time * 26) * hump(0, 0.05, 0.25, 0.45, u);
      to[GAPE] = 3 + 8 * (1 - k);
      return false;
    }
    if (act === 'wind') {
      const k = soft(0, 0.65, u);
      fast[PITCH] = fast[RISE] = fast[FWD] = 16;
      to[PITCH] = -17 * k;
      to[RISE] = 0.06 * k;
      to[FWD] = -0.14 * k;
      to[GAPE] = 6 + 42 * k + 3 * sin(time * 40) * soft(0.6, 1, u);
      to[HEADP] = to[HEADP]! * (1 - k) - 6 * k;
      to[FLARE] = 1.1 * k;
      to[FEEL] = 40 * k;
      fast[GAPE] = 18;
      if (u > 0.12) for (let i = 0; i < 2; i++) {
        // The front legs open wide.
        const w = 0.12 * sin(time * 9 + i * 2);
        set(0.72, 0.34 + w, 0.6, 0.12, -0.12 + 1.6 * w, 0.95);
        six.hold(six.claws[i]!, hull, way, 15);
      }
    } else {
      // Down with the whole front, and the tongs meet in what stands there.
      const k = soft(0, 0.4, u);
      for (const c of [PITCH, FWD, RISE, HEADP, GAPE] as const) fast[c] = 40;
      to[PITCH] = 9 * k;
      to[FWD] = 0.26 * k;
      to[RISE] = -0.03;
      to[HEADP] = 8;
      to[HEADR] = 8 * f.side;
      to[GAPE] = u < 0.38 ? 50 : 0;
      to[FEEL] = 40;
    }
    return false;
  }

  /** From here on it turns until its feet are down again. `quick`: radians a second at which it rolls now. */
  private rights(quick: number): void {
    this.how = RIGHTS;
    turned(this.end, 0, 0, 0);
    this.towards();
    // Always the way it rolls anyway, and never so short that it would have to stop dead.
    if (this.axis[0] < 0) {
      this.left = 2 * PI - this.left;
      for (let i = 0; i < 3; i++) this.axis[i] = -this.axis[i]!;
    }
    while (this.left < quick / 9) this.left += 2 * PI;
    this.quick = -quick;
  }
  private over(m: Mover): void {
    this.how = OVER;
    turned(this.end, 0, 0, PI);
    this.towards();
    this.quick = -3;
    void m;
  }
  /** Around which axis, and how far, from how it is to how it should be. */
  private towards(): void {
    const { q, end } = this;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) h1[r * 4 + c] = end[r * 4]! * q[c * 4]! + end[r * 4 + 1]! * q[c * 4 + 1]! + end[r * 4 + 2]! * q[c * 4 + 2]!;
    this.left = axisOf(this.axis, h1);
  }
  private rolls(m: Mover, t: number, known: boolean): void {
    const { q } = this;
    const [dx, dz, dy] = [m.x - this.lastX, m.z - this.lastZ, wrap(m.yaw.x - this.lastYaw)];
    this.lastX = m.x;
    this.lastZ = m.z;
    this.lastYaw = m.yaw.x;
    if (!known || this.how === STANDS) return;
    if (this.how === ROLLS) {
      // Turning on the spot it stays as it is in the world. And on the ground it turns exactly as far as it goes.
      if (dy) {
        turnedAround(h1, UP, dy);
        into(h2, h1, q);
        keep(q, h2);
      }
      const [c, w] = [sin(m.yaw.x), cos(m.yaw.x)];
      const [lx, lz] = [c * dx - w * dz, w * dx + c * dz];
      const far = Math.hypot(lx, lz);
      const angle = this.flew ? 9 * t : far / BALL;
      if (angle > 1e-5) {
        if (this.flew) [ax[0], ax[1], ax[2]] = [-1, 0, 0];
        else [ax[0], ax[1], ax[2]] = [lz / far, 0, -lx / far];
        turnedAround(h1, ax, angle);
        into(h2, h1, q);
        keep(q, h2);
      }
      return;
    }
    // A spring that knows how fast it turned before.
    const f = this.how === OVER ? 8 : 9;
    const e = Math.exp(-f * t);
    const k = this.quick + f * this.left;
    const left = (this.left + k * t) * e;
    this.quick = (this.quick - f * k * t) * e;
    this.left = left;
    turnedAround(h1, this.axis, -left);
    into(h2, h1, this.end);
    keep(q, h2);
    if (this.how === RIGHTS && abs(left) < 0.002 && abs(this.quick) < 0.02) {
      this.how = STANDS;
      turned(q, 0, 0, 0);
    }
  }

  /** The plates, the head, and everything that hangs on them. */
  private draw(m: Mover, curl: number, t: number, f: Foe, far: boolean): void {
    const { s, time, plates, six } = this;
    const { x: q } = s;
    const { hull, head, jaws, feelers, bosses } = this.b;
    const w = six.beat * 2 * PI;
    const pace = soft(0.15, 1.6, m.speed) * (1 - curl);
    for (let k = 0; k < MANY; k++) {
      const c = (k - 3.5) / 3.5;
      const place = PLACE[k]!;
      // From the middle outwards they close, from the ends inwards they open.
      const shut = soft(0.24 * abs(c), 0.76 + 0.24 * abs(c), curl);
      const open = 1 - shut;
      const lift = open * ((far ? 0 : 0.9 * sin(time * 1.9 - k * 0.55) + 1.6 * sin(w * 2 - k * 0.8) * pace) + 5 * q[FLARE]! * (0.4 + 0.6 * abs(c)));
      const angle = -(-157.5 + 45 * k - ANGLE[k]!) * shut + lift;
      turned(h1, -q[TURN]! * 2.6 * c * open * DEG, angle * DEG, 0);
      seat(h1, 0.012 * q[TURN]! * c * c * open, lerp(place[1], MIDDLE[1], shut) + 0.012 * q[FLARE]! * open, lerp(place[2], MIDDLE[2], shut), place);
      into(plates[k]!, hull, h1);
    }
    // The bosses come out when there is a hole to close.
    const outside = 0.337 * soft(0.55, 1, curl);
    for (let i = 0; i < 2; i++) {
      turned(h1, 0, 0, 0);
      h1[3] = i ? -outside : outside;
      h1[7] = h1[11] = 0;
      into(bosses[i]!, hull, h1);
    }

    /* The head goes under the first plate. */
    const inside = soft(0, 0.55, curl);
    const out = 1 - inside;
    turned(h1, q[HEADY]! * out * DEG, lerp(q[HEADP]!, 88, inside) * DEG, q[HEADR]! * out * DEG);
    seat(h1, 0, lerp(HEAD[1], MIDDLE[1] + 0.3, inside), lerp(HEAD[2] - 0.05 * abs(q[HEADP]!) * 0.02, MIDDLE[2] + 0.02, inside), HEAD);
    into(head, hull, h1);
    const gape = max(0, q[GAPE]!) * out * DEG;
    hang(further(jaws[0], head, gape, 0, 0), head, JAW);
    hang(further(jaws[1], head, -gape, 0, 0), head, mirrored(JAW, a1));
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      const [a, b] = far ? [0, 0] : [11 * sin(time * 3.1 + i * 2) + 5 * sin(time * 7.3 + i), 9 * sin(time * 2.3 + i * 1.4)];
      hang(further(feelers[i]!, head, side * (b - q[FEEL]! * 0.6 - 40 * inside) * DEG, (a - q[FEEL]! * 0.4) * DEG, 0), head, i ? mirrored(FEELER, a1) : FEELER);
    }
    six.draw(m, hull, t);
    void f;
  }
}
const UP: V = [0, 1, 0];
const [ax, a1]: [V, V] = [[0, 0, 0], [0, 0, 0]];
const [h1, h2]: [M, M] = [[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]];
function mirrored(v: Readonly<V>, o: V): V {
  o[0] = -v[0];
  o[1] = v[1];
  o[2] = v[2];
  return o;
}
/** Only the turn, straightened: after thousands of small turns it would lean. */
function keep(o: M, a: M): void {
  let [x, y, z] = [a[0]!, a[4]!, a[8]!];
  let l = Math.hypot(x, y, z) || 1;
  o[0] = x /= l;
  o[4] = y /= l;
  o[8] = z /= l;
  let [p, q, r] = [a[1]!, a[5]!, a[9]!];
  const d = p * x + q * y + r * z;
  p -= x * d;
  q -= y * d;
  r -= z * d;
  l = Math.hypot(p, q, r) || 1;
  o[1] = p /= l;
  o[5] = q /= l;
  o[9] = r /= l;
  o[2] = y * r - z * q;
  o[6] = z * p - x * r;
  o[10] = x * q - y * p;
}

/* Dead it is what every beetle is that lies there: a shell, and six legs that slowly draw in. */
const BONES = ((): Bones => {
  const points: (readonly [Joint, V, number])[] = [
    ['waist', [0, 1.03, -0.02], 0.05], ['waist', [0.34, 0.92, 0.3], 0.05], ['waist', [-0.34, 0.92, 0.3], 0.05], ['waist', [0.34, 0.92, -0.34], 0.05], ['waist', [-0.34, 0.92, -0.34], 0.05],
    ['waist', [0.5, 0.6, 0], 0.05], ['waist', [-0.5, 0.6, 0], 0.05], ['waist', [0, 0.58, 0.68], 0.05], ['waist', [0, 0.52, -0.72], 0.05], ['waist', [0, 0.3, 0], 0.05], ['head', [0, 0.45, 1.0], 0.1],
  ];
  const rods: (readonly [number, number, number, number?])[] = [];
  for (let i = 0; i < 10; i++) for (let k = i + 1; k < 10; k++) if ((i + k) % 2 || i === 0 || k === 9) rods.push([i, k, 1]);
  rods.push([7, 10, 1], [9, 10, 0.5], [1, 10, 0.4], [2, 10, 0.4]);
  const joints: Bones['joints'] = { waist: [7, 8, 0], head: [7, 10, 0], jaw_l: [7, 10, 0], jaw_r: [7, 10, 0], ear_l: [7, 10, 0], ear_r: [7, 10, 0], shell_l: [7, 8, 0], shell_r: [7, 8, 0] };
  for (let k = 0; k < MANY; k++) joints[`s${k + 1}` as Joint] = [7, 8, 0];
  const apart: (readonly [number, number, number])[] = [];
  LEGS.forEach((l, i) => {
    for (const side of [1, -1]) {
      const n = `l${i * 2 + (side > 0 ? 2 : 1)}`;
      const at = points.length;
      const m = (v: V): V => [v[0] * side, v[1], v[2]];
      points.push(['waist', m(l[0]), 0.04], [`${n}b` as Joint, m(l[1]), 0.05], [`${n}c` as Joint, m(l[3]), 0.03]);
      for (const k of [5, 6, 7, 8, 9, 0]) rods.push([at, k, 1]);
      rods.push([at, at + 1, 1], [at + 1, at + 2, 1], [at + 2, 9, 0.035, 0.42]);
      apart.push([at + 1, 9, 0.7], [at + 2, 9, 0.35], [at + 1, 0, 0.75]);
      joints[`${n}a` as Joint] = [at, at + 1, 9];
      joints[`${n}b` as Joint] = joints[`${n}c` as Joint] = [at + 1, at + 2, 9];
    }
  });
  return { points, rods, apart, joints };
})();

/** A beetle in armour that rolls up and runs people over. */
export const scarab: Breed = {
  size: 1,
  bearing: { ...DEAD, floats: true },
  pose: () => P({}),
  beast: () => new Scarab(),
  falls: (names, world, throwAt, size, frozen) => {
    const w = world[names.indexOf('waist')]!;
    // Over its side onto its back, as beetles do.
    const middle = [0, 4, 8].map((r) => w[r]! * MIDDLE[0] + w[r + 1]! * MIDDLE[1] + w[r + 2]! * MIDDLE[2] + w[r + 3]!) as V;
    const spin = w[5]! < 0.3 ? 0 : (Math.random() < 0.5 ? -1 : 1) * 7.2;
    return new Fall(BONES, names, world, frozen ? throwAt : (i, x, y, z) => {
      const [vx, vy, vz] = throwAt(i, x, y, z);
      const [dx, dy, dz] = [x - middle[0], y - middle[1], z - middle[2]];
      const [ax, ay, az] = [w[2]! * spin, w[6]! * spin, w[10]! * spin];
      return [vx + ay * dz - az * dy, vy + az * dx - ax * dz + (spin ? 3.1 : 0), vz + ax * dy - ay * dx];
    }, size, frozen);
  },
};
