import { P } from '../../stage/posing';
import type { Foe } from '../../realm/types';
import type { Around } from '../drive';
import type { Mover } from '../mover';
import { stepped } from '../steps';
import { abs, atan2, clamp, cos, DEG, exp, further, hang, hump, max, min, PI, seat, sin, soft, sqrt, Springs, wrap, type M, type V } from './beast-bones';
import { Creep, ROUND, swell } from './creep-bones';
import { serpentFalls } from './creep-fall';
import { DEAD, type Breed } from './types';

/** Metres of one link, how many, and which of them lies on the ground first: what is before it can be raised. */
const LINK = 0.46;
const LINKS = 16;
const BASE = 4;
/** Points of the way it has gone, and metres from one to the next. */
const POINTS = 300;
const GAP = 0.07;
/** Two links never stand more sharply to each other than by the angle of this cosine. */
const BENT = 0.62;
/** Seconds of the dive before its head goes down, and how long the rest of it takes to follow: a little longer than the rules need. */
const SLIP = [0.16, 0.86] as const;
/** Metres of one wave of its body, and how far it swings out. */
const WAVE = 2.7;
const WIDE = 0.27;
/** How much of the way from where the body lies to where it looks each link of the neck turns, from the ground up. */
const TWIST = [0.22, 0.52, 0.80, 0.95, 1.0];

/** Links of the neck against the ground, degrees, from the lowest one to the head; then the head against the horizon. */
type Neck = readonly [number, number, number, number, number];
const HIGH: Neck = [48, 84, 82, 40, -4];
const RUN: Neck = [34, 60, 56, 20, -2];
const FLAT: Neck = [4, 0, -2, -3, -3];
const DRAWN: Neck = [72, 122, 104, 12, 6];
const STRUCK: Neck = [34, 16, 4, -8, -4];
const FULL: Neck = [66, 100, 104, 66, 24];
const SPIT: Neck = [48, 62, 44, 6, -8];
const TIGHT: Neck = [58, 98, 90, 34, 0];
const LASH: Neck = [40, 58, 50, 16, -6];
const OUT: Neck = [88, 90, 90, 78, 40];
const LIMP: Neck = [26, 34, 8, -34, -40];

const [LOOK, SWAY, JAW, THROAT, AHEAD, SUNK, COIL, REEL, ROLL] = [5, 6, 7, 8, 9, 10, 11, 12, 13];

export class Serpent extends Creep {
  /** Where every joint of the chain is, in the world: 0 the skull, 16 the tip of the tail. */
  readonly q = new Float64Array((LINKS + 1) * 3);
  /** The same in the space of its body. */
  private readonly l = new Float64Array((LINKS + 1) * 3);
  /** The way it has gone, a ring of points: the newest is `newest`. */
  private readonly way = new Float64Array(POINTS * 3);
  private newest = 0;
  private long = 0;
  readonly body = new Springs(15, 9);
  /** How deep each link lies in the ground. */
  private readonly deep = new Springs(LINKS + 1, 9);
  /** The way into the ground: points and how far along each is. */
  private readonly hole = new Float64Array(48 * 4);
  private holes = 0;
  private gone = 0;
  private slips = 0;
  private wave = 0;
  private round = 0;
  private slid = 0;
  private flick = 1;
  private next = 2;
  private was = '';
  private wasMode = -1;
  private readonly p: V = [0, 0, 0];

  constructor() {
    super('serpent');
    this.stiff = 9;
    this.halves = false;
  }

  protected override shifted(x: number, y: number, z: number): void {
    for (const [a, n, w] of [[this.way, POINTS, 3], [this.q, LINKS + 1, 3], [this.hole, 48, 4]] as const)
      for (let i = 0; i < n * w; i += w) {
        a[i]! += x;
        a[i + 1]! += y;
        a[i + 2]! += z;
      }
  }
  private add(x: number, y: number, z: number): void {
    this.newest = (this.newest + 1) % POINTS;
    const k = this.newest * 3;
    this.way[k] = x;
    this.way[k + 1] = y;
    this.way[k + 2] = z;
    this.long = min(POINTS, this.long + 1);
  }
  /** As if it had come along where it lies now. */
  private relay(): void {
    const { q } = this;
    this.long = 0;
    const t = LINKS * 3;
    const u = LINKS * 3 - 3;
    // And beyond its tail straight on: it may be pushed back.
    for (let k = 14; k > 0; k--) this.add(q[t]! + (q[t]! - q[u]!) * k, q[t + 1]!, q[t + 2]! + (q[t + 2]! - q[u + 2]!) * k);
    for (let i = LINKS; i > BASE; i--)
      for (let k = 0; k < 4; k++) {
        const e = k / 4;
        const a = i * 3;
        const b = (i - 1) * 3;
        this.add(q[a]! + (q[b]! - q[a]!) * e, q[a + 1]!, q[a + 2]! + (q[b + 2]! - q[a + 2]!) * e);
      }
  }

  private neck(n: Neck, much = 1): void {
    const { to } = this.body;
    for (let i = 0; i < 5; i++) to[i] = to[i]! + (n[i]! - to[i]!) * much;
  }

  protected move(m: Mover, f: Foe, t: number, around: Around, anew: boolean): void {
    const { body, u, act, mode, q, size } = this;
    const { to, fast, x: now } = body;
    const { own } = m;
    const time = m.time;
    const v = m.speed;
    const L = LINK * size;
    const enters = act !== this.was || mode !== this.wasMode;
    this.was = act;
    this.wasMode = mode;
    const winds = act === 'wind';
    const hits = act === 'hit';
    const does = winds || hits ? mode : -1;

    /* What it wants. */
    to.fill(0);
    fast.fill(7);
    const running = min(1, v / 3.6);
    this.neck(HIGH);
    this.neck(RUN, running);
    // Standing it is never quite still: the head goes from side to side, more so when somebody is near.
    let near = 0;
    if (this.sees) {
      const p = this.inside(this.p, this.eye.x, this.eye.y, this.eye.z);
      const d = sqrt(p[0] * p[0] + p[2] * p[2]);
      near = 1 - soft(5, 13, d);
      const a = atan2(p[0], p[2]);
      to[LOOK] = abs(a) > 2.4 ? 0 : clamp(a, -0.9, 0.9);
      to[4] = clamp(atan2(p[1] - 1.9, max(1.4, d)) / DEG, -26, 24);
    }
    const idle = 1 - 0.6 * running;
    to[SWAY] = (0.10 + 0.16 * near) * idle * sin(time * (1.25 + 0.3 * near) + own[3]! * 3);
    to[0]! += 3 * sin(time * 0.8 + own[4]!) * idle;
    to[2]! += 5 * sin(time * 1.05 + own[5]! * 2) * idle;
    to[JAW] = 0.05 + 0.10 * near * max(0, sin(time * 0.9));
    let sunk = 0;
    let gone = false;

    if (does === 0) {
      if (winds) {
        const k = soft(0, 0.7, u);
        this.neck(DRAWN, k);
        to[AHEAD] = -0.42 * k;
        to[SWAY]! *= 1 - k;
        to[JAW] = 0.10 + 0.75 * soft(0.35, 0.95, u);
        fast.fill(11);
      } else {
        this.neck(STRUCK);
        to[AHEAD] = 0.10;
        to[SWAY] = 0;
        to[JAW] = u < 0.52 ? 1.05 : 0.02;
        fast.fill(19);
        fast[JAW] = 34;
      }
    } else if (does === 1) {
      const k = winds ? soft(0, 0.6, u) : 0;
      if (winds) {
        this.neck(FULL, k);
        // It chokes it up: a lump wanders to its head.
        to[THROAT] = 0.2 + 0.8 * u;
        to[SWAY] = 0.03 * sin(time * 26) * soft(0.5, 1, u);
        to[AHEAD] = -0.20 * k;
        to[JAW] = 0.7 * soft(0.72, 1, u);
        fast.fill(10);
      } else {
        this.neck(SPIT);
        to[AHEAD] = 0.12;
        to[SWAY] = 0;
        to[JAW] = 0.95;
        fast.fill(24);
      }
    } else if (does === 2) {
      to[COIL] = 1;
      if (winds) {
        this.neck(TIGHT, soft(0, 0.6, u));
        to[JAW] = 0.3 * u;
        // It goes once around its own middle, and its body has to follow.
        this.round += t * this.turns * 9.4 * soft(0.06, 0.55, u);
        fast.fill(9);
        fast[COIL] = 8;
      } else {
        this.neck(LASH);
        to[JAW] = 0.9 * hump(0, 0.1, 0.5, 0.9, u);
        this.round += t * this.turns * (9.4 + 8 * soft(0, 0.25, u)) * (1 - 0.9 * soft(0.55, 1, u));
        fast.fill(16);
      }
      to[SWAY] = 0;
    } else if (does === 3) {
      to[SWAY] = 0;
      if (winds) {
        this.neck(FULL, soft(0, 0.4, u));
        to[AHEAD] = -0.2;
        to[JAW] = 0.4 * u;
        fast.fill(12);
      } else {
        // Up out of the ground like a post, and only then it bends over.
        const k = soft(0.45, 1, u);
        this.neck(OUT);
        this.neck(HIGH, k);
        sunk = 0;
        to[JAW] = 1.0 * hump(0, 0.1, 0.55, 1, u);
        fast.fill(15);
        fast[SUNK] = 13;
      }
    } else if (act === 'dive') {
      this.neck(FLAT);
      to[JAW] = 0;
      to[SWAY] = 0;
      sunk = 1;
      gone = !!f.n;
      fast.fill(10);
    } else if (act === 'rest') {
      const k = soft(0.35, 1, u);
      this.neck(RUN, 0.75 * (1 - k));
      if (mode === 0) to[JAW] = 0.25 * (1 - k);
      fast.fill(5.5);
    } else if (act === 'sleep' || act === 'rise') {
      const k = act === 'sleep' ? 0 : soft(0.1, 0.9, u);
      this.neck(FLAT, 1 - k);
      to[LOOK]! *= k;
      to[SWAY]! *= k;
      to[REEL] = 0.75 * (1 - k);
      to[JAW] = 0;
      fast.fill(7);
    }
    if (f.broken > 0) {
      this.neck(FLAT);
      to[0] = -4;
      to[LOOK] = to[COIL] = 0;
      to[SWAY] = 0.05 * sin(time * 1.6);
      to[ROLL] = 0.5 * (own[6]! > 0 ? 1 : -1);
      to[JAW] = 0.45 + 0.08 * sin(time * 2.1);
      fast.fill(6);
    } else if (f.stun > 0.12 && does < 0 && act !== 'sleep' && act !== 'dive') {
      this.neck(LIMP, 0.8);
      to[SWAY] = 0.36 * sin(time * 3.6);
      to[ROLL] = 0.35 * sin(time * 3.6 + 1);
      to[JAW] = 0.4;
      fast.fill(8);
    }
    to[SUNK] = sunk;

    /* Where its front stands. While it goes it swings from side to side, and the rest of the body goes through the same curves behind it. */
    if (anew) {
      this.wave = own[7]! * 3;
      this.round = own[8]! * 3;
      this.gone = this.holes = 0;
      body.settle();
    } else {
      body.step(t);
      if (enters && hits && does === 3) now[SUNK] = 1;
      if (enters && act === 'dive') {
        // The last of its tail has just gone: from here on it lies down there, stretched out.
        now[SUNK] = 1;
        for (let i = 0; i < 5; i++) {
          now[i] = FLAT[i]!;
          body.v[i] = 0;
        }
        this.deep.x.fill(2.4);
        this.deep.v.fill(0);
      }
    }
    const moved = t > 0 ? v * t : 0;
    this.wave += moved / (WAVE * size);
    this.slid += moved;
    const fx = this.s;
    const fz = this.c;
    const lx = this.c;
    const lz = -this.s;
    const swing = WIDE * size * sin(this.wave * 2 * PI) * min(1, 0.25 + v / 2.5) * (1 - now[COIL]!);
    const ahead = (now[AHEAD]! - 0.24) * size + 0.12 * size * m.hurtF.x;
    let bx = this.X + fx * ahead + lx * swing;
    let bz = this.Z + fz * ahead + lz * swing;
    if (enters && winds && does === 2) {
      // Around which side: the one to which it is bent already. It begins where it stands.
      const ex = q[BASE * 3 + 12]! - this.X;
      const ez = q[BASE * 3 + 14]! - this.Z;
      this.turns = ex * lx + ez * lz > 0 ? 1 : -1;
      this.round = atan2(fz, fx);
    }
    const w = now[COIL]!;
    if (w > 0.002) {
      bx += (this.X + 1.10 * size * cos(this.round) - bx) * w;
      bz += (this.Z + 1.10 * size * sin(this.round) - bz) * w;
    }
    if (anew) this.curl(bx, bz, own[9]! > 0 ? 1 : -1);
    // Pushed back it slides back the way it has come.
    for (let k = 0; k < 24 && this.long > 3; k++) {
      const a = this.newest * 3;
      const b = ((this.newest - 1 + POINTS) % POINTS) * 3;
      const { way } = this;
      if ((bx - way[a]!) * (way[a]! - way[b]!) + (bz - way[a + 2]!) * (way[a + 2]! - way[b + 2]!) >= 0) break;
      this.newest = (this.newest - 1 + POINTS) % POINTS;
      this.long--;
    }
    const last = this.newest * 3;
    const off = sqrt((bx - this.way[last]!) ** 2 + (bz - this.way[last + 2]!) ** 2);
    if (off > GAP * size) {
      // Far in one picture (a leap, a push): points in between.
      const n = min(24, Math.floor(off / (GAP * size)));
      const ox = this.way[last]!;
      const oz = this.way[last + 2]!;
      for (let k = 1; k <= n; k++) this.add(ox + ((bx - ox) * k) / n, 0, oz + ((bz - oz) * k) / n);
    }
    if (this.slid > 0.85 * size) {
      this.slid = 0;
      if (!sunk) stepped({ who: 'serpent', id: f.id, hero: false, x: bx, y: this.Y, z: bz, left: sin(this.wave * 2 * PI) > 0, fast: min(1, v / 5), heavy: 0.55, scuff: true });
    }

    /* The body behind it. */
    const pull = this.deep;
    pull.fast.fill(gone ? 7 : hits ? 9 : 12);
    for (let i = 0; i <= LINKS; i++) {
      const r = ROUND[i]!;
      // Under the ground it goes so that only its back shows, like the fin of a fish.
      pull.to[i] = !sunk ? 0 : gone ? 1.9 : i > 4 && i < 12 ? r * 1.40 : r * 1.7 + 0.5;
      if (enters && hits && does === 3) {
        pull.x[i] = 1.4 + 0.10 * i;
        pull.v[i] = 0;
      }
      if (hits && does === 3) pull.fast[i] = 13 - 0.5 * i;
    }
    if (anew) pull.settle();
    else pull.step(t);

    this.around = around;
    const b = BASE * 3;
    const wasX = q[b]!;
    const wasZ = q[b + 2]!;
    // In a leap its front leaves the ground, and the rest hangs down behind it.
    q[b] = bx;
    q[b + 1] = max(this.high(BASE, bx, bz), this.Y + (ROUND[BASE]! * 0.8 - pull.x[BASE]!) * size) - now[SUNK]! * 0.5 * size;
    q[b + 2] = bz;
    if (hits && does === 2) {
      this.lash(L, enters, t);
      this.relay();
    } else this.follow(L, 1.25 * sqrt((bx - wasX) ** 2 + (bz - wasZ) ** 2) + 2.5 * size * t, anew || act === 'dive');

    /* The neck. */
    this.fresh = anew;
    this.raise(m, L, now, own, t);
    if (does === 3 && winds) this.slips = u * f.long;
    else if (act === 'dive' && this.holes) this.slips += t;
    else this.holes = 0;
    const gets = (this.slips - SLIP[0]) / SLIP[1];
    if ((does === 3 && winds && gets > 0) || this.holes) this.into(L, min(1, gets));
    if (gets >= 1 && this.holes) {
      // All of it is down now, and only from here on its back comes up like a fin.
      this.holes = 0;
      this.deep.x.fill(2.4);
      this.deep.v.fill(0);
    }

    /* Everything into the space of the body, and a joint for every link. */
    const { l } = this;
    for (let i = 0; i <= LINKS; i++) {
      const p = this.inside(this.p, q[i * 3]!, q[i * 3 + 1]!, q[i * 3 + 2]!);
      l[i * 3] = p[0];
      l[i * 3 + 1] = p[1];
      l[i * 3 + 2] = p[2];
    }
    this.join(now, m);
    this.mouth(now, t, near, time, act !== 'sleep' && !sunk && does < 0);
  }

  private around!: Around;
  /** How high the middle of a link lies there. */
  private high(i: number, x: number, z: number): number {
    return this.ground(this.around, x, z, 1.2, 1.4) + (ROUND[i]! * 0.80 - this.deep.x[i]!) * this.size;
  }

  /** Rolled up around itself, as far as somebody can who is so long. */
  private curl(x: number, z: number, side: number): void {
    const { size } = this;
    this.long = 0;
    const r = 1.35 * size;
    // It lies behind and beside the place where its front stands.
    const fx = this.s;
    const fz = this.c;
    const lx = this.c * side;
    const lz = -this.s * side;
    const n = 160;
    for (let k = n; k >= 0; k--) {
      const s = (k / n) * LINK * (LINKS - BASE + 10) * size;
      const R = r * (1 + 0.05 * s);
      const a = s / R;
      const o = R * (1 - cos(a));
      const e = R * sin(a);
      this.add(x + lx * o - fx * e, 0, z + lz * o - fz * e);
    }
  }

  /** Which way a link points, on the ground. */
  private heads(i: number): number {
    const { q } = this;
    return atan2(q[i * 3 - 3]! - q[i * 3]!, q[i * 3 - 1]! - q[i * 3 + 2]!);
  }
  /** Which way it goes round. */
  private turns = 1;
  /** By how much each link stands turned against the one before it. */
  private readonly bend = new Float64Array(LINKS + 1);
  /** It throws its body around itself: the bends open from the front to the tail, and all of it goes on turning with its front. */
  private lash(L: number, enters: boolean, t: number): void {
    const { q, bend, u, turns } = this;
    if (enters) for (let i = LINKS; i > BASE + 1; i--) bend[i] = wrap(this.heads(i) - this.heads(i - 1));
    // Its first link lies along the circle.
    let a = atan2(-sin(this.round) * turns, cos(this.round) * turns);
    const first = this.heads(BASE + 1);
    a = first + wrap(a - first) * min(1, 0.25 + 3 * u);
    const open = turns * (0.10 + 0.24 * soft(0.6, 1, u));
    for (let i = BASE + 1; i <= LINKS; i++) {
      const p = i * 3;
      if (i > BASE + 1) {
        bend[i]! += (open - bend[i]!) * (1 - exp(-t * (26 - 0.9 * i)));
        a += bend[i]!;
      }
      const ox = q[p - 3]!;
      const oy = q[p - 2]!;
      const oz = q[p - 1]!;
      const x = -sin(a);
      const z = -cos(a);
      // The end of it is off the ground, as high as a man's knee.
      const y = clamp((this.high(i, ox + x * L, oz + z * L) + 0.30 * hump(0, 0.3, 0.6, 1, u) * soft(BASE + 2, LINKS, i) * this.size - oy) / L, -0.6, 0.6);
      const k = sqrt(1 - y * y);
      q[p] = ox + x * k * L;
      q[p + 1] = oy + y * L;
      q[p + 2] = oz + z * k * L;
    }
  }

  /** The links that lie on the ground: each at its distance from the one before it, along the way they all have gone. */
  private follow(L: number, most: number, anew: boolean): void {
    const { q, way } = this;
    let back = 0;
    let ax = q[BASE * 3]!;
    let az = q[BASE * 3 + 2]!;
    for (let i = BASE + 1; i <= LINKS; i++) {
      const p = i * 3;
      const ox = q[p - 3]!;
      const oy = q[p - 2]!;
      const oz = q[p - 1]!;
      let x = NaN;
      let z = 0;
      while (back < this.long) {
        const k = ((this.newest - back + POINTS) % POINTS) * 3;
        const cx = way[k]!;
        const cz = way[k + 2]!;
        const d = (cx - ox) ** 2 + (cz - oz) ** 2;
        if (d >= L * L) {
          // Somewhere between this point and the one before it.
          const ex = ax - ox;
          const ez = az - oz;
          const gx = cx - ax;
          const gz = cz - az;
          const A = gx * gx + gz * gz;
          const B = ex * gx + ez * gz;
          const C = ex * ex + ez * ez - L * L;
          const s = A > 1e-9 ? clamp((-B + sqrt(max(0, B * B - A * C))) / A, 0, 1) : 1;
          x = ax + gx * s;
          z = az + gz * s;
          ax = x;
          az = z;
          break;
        }
        ax = cx;
        az = cz;
        back++;
      }
      if (Number.isNaN(x)) {
        // It has not gone so far yet: straight on.
        const [dx, dz] = i > BASE + 1 ? [ox - q[p - 6]!, oz - q[p - 4]!] : [q[p]! - ox || -this.s, q[p + 2]! - oz || -this.c];
        const n = sqrt(dx * dx + dz * dz) || 1;
        x = ox + (dx / n) * L;
        z = oz + (dz / n) * L;
      }
      if (!anew) {
        // It is as fast as its front, a little more at most: nothing of it is ever somewhere else all at once.
        const mx = x - q[p]!;
        const mz = z - q[p + 2]!;
        const m = sqrt(mx * mx + mz * mz);
        if (m > most) {
          x = q[p]! + (mx / m) * most;
          z = q[p + 2]! + (mz / m) * most;
        }
      }
      let y = this.high(i, x, z);
      // What hangs in the air sinks from link to link.
      y = max(y, oy - L * 0.62);
      let dx = x - ox;
      let dy = y - oy;
      let dz = z - oz;
      let n = sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= n;
      dy /= n;
      dz /= n;
      if (i > BASE + 1) {
        // Nobody bends more sharply than that: it takes the curve a little wider.
        const px = (ox - q[p - 6]!) / L;
        const py = (oy - q[p - 5]!) / L;
        const pz = (oz - q[p - 4]!) / L;
        const c = dx * px + dy * py + dz * pz;
        if (c < BENT) {
          let ex = dx - px * c;
          let ey = dy - py * c;
          let ez = dz - pz * c;
          n = sqrt(ex * ex + ey * ey + ez * ez);
          if (n < 1e-3) {
            ex = pz;
            ey = 0;
            ez = -px;
            n = 1;
          }
          const k = sqrt(1 - BENT * BENT) / n;
          dx = px * BENT + ex * k;
          dy = py * BENT + ey * k;
          dz = pz * BENT + ez * k;
        }
      }
      q[p] = ox + dx * L;
      q[p + 1] = oy + dy * L;
      q[p + 2] = oz + dz * L;
    }
  }

  /** Yaw of the front of the body as it lies, and of every link before it (in the space of the body). */
  private readonly turn = new Float64Array(BASE + 1);
  private lies = 0;
  private fresh = true;
  private base = 0;
  private raise(m: Mover, L: number, now: Float64Array, own: Float32Array, t: number): void {
    const { q } = this;
    const b = BASE * 3;
    const dx = q[b]! - q[b + 3]!;
    const dz = q[b + 2]! - q[b + 5]!;
    // In a fall its body hangs under its front, and then that says little about which way it lies.
    const flat = (dx * dx + dz * dz) / (L * L);
    const lies = atan2(this.c * dx - this.s * dz, this.s * dx + this.c * dz);
    const base = (this.base = this.fresh ? lies : this.base + clamp(wrap(lies - this.base), -32 * t * flat, 32 * t * flat));
    const look = now[LOOK]!;
    // Its neck never turns the other way round all at once. While it lashes about it only goes along with the body.
    const want = wrap(look - base) * clamp(1 - 1.4 * now[COIL]!, 0, 1);
    this.lies = this.fresh ? want : this.lies + clamp(want - this.lies, -9 * t, 9 * t);
    const d = this.lies;
    const hf = clamp(m.hurtF.x, -0.7, 0.7);
    const hl = clamp(m.hurtL.x, -0.7, 0.7);
    for (let i = 0; i <= BASE; i++) {
      // From the ground up; the last one is the head.
      const side = now[SWAY]! * (i === 0 ? 0.5 : i < 3 ? 1.1 : i === 3 ? -0.5 : -1.4);
      this.turn[i] = base + d * TWIST[i]! + side + hl * (i < 4 ? 0.28 * i : 0.4) + now[REEL]! * (own[9]! > 0 ? -1 : 1) * i * 0.8;
    }
    for (let i = 0; i < BASE; i++) {
      const k = (BASE - i) * 3;
      const e = (now[i]! + hf * -26 * (i + 1) * 0.5) * DEG;
      const a = this.turn[i]!;
      const x = sin(a) * cos(e);
      const y = sin(e);
      const z = cos(a) * cos(e);
      q[k - 3] = q[k]! + L * (this.c * x + this.s * z);
      q[k - 2] = q[k + 1]! + L * y;
      q[k - 1] = q[k + 2]! + L * (this.c * z - this.s * x);
    }
  }

  /** Head first into the ground: every link goes the way of the one before it, over the edge and down. */
  private into(L: number, k: number): void {
    const { q, hole } = this;
    if (!this.holes) {
      let n = 0;
      let far = 0;
      const point = (x: number, y: number, z: number): void => {
        if (n) {
          const o = (n - 1) * 4;
          far += sqrt((x - hole[o]!) ** 2 + (y - hole[o + 1]!) ** 2 + (z - hole[o + 2]!) ** 2);
        }
        hole.set([x, y, z, far], n++ * 4);
      };
      for (let i = LINKS; i >= 0; i--) point(q[i * 3]!, q[i * 3 + 1]!, q[i * 3 + 2]!);
      this.gone = far;
      const x = q[0]!;
      const y = q[1]!;
      const z = q[2]!;
      const s = this.size;
      const r = 1.45 * this.size;
      const hx = this.X + this.s * r;
      const hz = this.Z + this.c * r;
      for (let k = 1; k <= 9; k++) {
        const e = k / 9;
        const a = (1 - e) ** 3;
        const b = 3 * e * (1 - e) ** 2;
        const c = 3 * e * e * (1 - e);
        const d = e ** 3;
        point(a * x + b * (x + this.s * 0.75 * s) + c * hx + d * hx, a * y + b * (y + 0.5 * s) + c * (this.Y + 2.1 * s) + d * (this.Y - 0.3 * s), a * z + b * (z + this.c * 0.75 * s) + c * hz + d * hz);
      }
      point(hx, this.Y - 10 * s, hz);
      this.holes = n;
    }
    const slid = 10.4 * this.size * (0.35 * k + 0.65 * k * k);
    let at = this.holes - 2;
    for (let i = 0; i <= LINKS; i++) {
      const far = this.gone - i * L + slid;
      while (at > 0 && hole[at * 4 + 3]! > far) at--;
      const o = at * 4;
      const e = (far - hole[o + 3]!) / max(1e-6, hole[o + 7]! - hole[o + 3]!);
      for (let c = 0; c < 3; c++) q[i * 3 + c] = hole[o + c]! + (hole[o + 4 + c]! - hole[o + c]!) * e;
    }
    // Corners of the way are cut a little: every link is as long as it is.
    for (let i = 1; i <= LINKS; i++) {
      const p = i * 3;
      const dx = q[p]! - q[p - 3]!;
      const dy = q[p + 1]! - q[p - 2]!;
      const dz = q[p + 2]! - q[p - 1]!;
      const n = sqrt(dx * dx + dy * dy + dz * dz) || 1;
      q[p] = q[p - 3]! + (dx / n) * L;
      q[p + 1] = q[p - 2]! + (dy / n) * L;
      q[p + 2] = q[p - 1]! + (dz / n) * L;
    }
  }

  /** A joint for every link: it looks to the one before it, and its back is up. */
  join(now: Float64Array, m: Mover | null): void {
    const { l, bones, at } = this;
    const throat = now[THROAT]!;
    // Which side is up goes on from link to link, so that nothing ever turns over.
    let sx = NaN;
    let sy = 0;
    let sz = 0;
    for (let i = LINKS; i >= 1; i--) {
      const p = i * 3;
      let dx = l[p - 3]! - l[p]!;
      let dy = l[p - 2]! - l[p + 1]!;
      let dz = l[p - 1]! - l[p + 2]!;
      const n = sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= n;
      dy /= n;
      dz /= n;
      const flat = sqrt(dx * dx + dz * dz);
      let gx = dz;
      let gy = 0;
      let gz = -dx;
      if (!Number.isNaN(sx)) {
        // The side of the one behind it, made square to this one; where it lies flat the horizon wins.
        const k = sx * dx + sy * dy + sz * dz;
        const ex = sx - dx * k;
        const ey = sy - dy * k;
        const ez = sz - dz * k;
        const h = soft(0.35, 0.85, flat) * 0.6 * (gx * ex + gz * ez > 0 ? 1 : 0);
        gx = ex + (gx / max(flat, 1e-3) - ex) * h;
        gy = ey * (1 - h);
        gz = ez + (gz / max(flat, 1e-3) - ez) * h;
      }
      const c = gx * dx + gy * dy + gz * dz;
      gx -= dx * c;
      gy -= dy * c;
      gz -= dz * c;
      const g = sqrt(gx * gx + gy * gy + gz * gz) || 1;
      gx /= g;
      gy /= g;
      gz /= g;
      sx = gx;
      sy = gy;
      sz = gz;
      const o = bones[NAMES[i]!]!;
      o[0] = gx;
      o[4] = gy;
      o[8] = gz;
      o[1] = dy * gz - dz * gy;
      o[5] = dz * gx - dx * gz;
      o[9] = dx * gy - dy * gx;
      o[2] = dx;
      o[6] = dy;
      o[10] = dz;
      if (throat > 0.01 && i <= BASE) {
        const k = 1 + 0.32 * throat * exp(-((i - (4.4 - 3.4 * throat)) ** 2));
        swell(o, k, k, 1);
      }
      seat(o, l[p - 3]!, l[p - 2]!, l[p - 1]!, at[NAMES[i]!]!);
    }
    // The head: it looks where it looks, and is only as far over as the neck.
    const e = (now[4]! - (m ? 14 * clamp(m.hurtF.x, -1, 1) : 0)) * DEG;
    const a = this.turn[BASE]!;
    const s1 = bones.s1!;
    const o = bones.head!;
    const own = m ? 0.70 : 0;
    // Between the way its first link goes and the way it wants to look.
    let zx = sin(a) * cos(e);
    let zy = sin(e);
    let zz = cos(a) * cos(e);
    zx = s1[2]! + (zx - s1[2]!) * own;
    zy = s1[6]! + (zy - s1[6]!) * own;
    zz = s1[10]! + (zz - s1[10]!) * own;
    let n = sqrt(zx * zx + zy * zy + zz * zz) || 1;
    if (n < 0.2) {
      zx = s1[2]!;
      zy = s1[6]!;
      zz = s1[10]!;
      n = 1;
    }
    zx /= n;
    zy /= n;
    zz /= n;
    const k = s1[0]! * zx + s1[4]! * zy + s1[8]! * zz;
    let gx = s1[0]! - zx * k;
    let gy = s1[4]! - zy * k;
    let gz = s1[8]! - zz * k;
    n = sqrt(gx * gx + gy * gy + gz * gz) || 1;
    gx /= n;
    gy /= n;
    gz /= n;
    H[0] = gx;
    H[4] = gy;
    H[8] = gz;
    H[1] = zy * gz - zz * gy;
    H[5] = zz * gx - zx * gz;
    H[9] = zx * gy - zy * gx;
    H[2] = zx;
    H[6] = zy;
    H[10] = zz;
    further(o, H, 0, 0, now[ROLL]! + (m ? 0.3 * clamp(m.hurtR.x, -1, 1) : 0));
    seat(o, l[0]!, l[1]!, l[2]!, at.head!);
  }

  mouth(now: Float64Array, t: number, near: number, time: number, tastes: boolean): void {
    const { bones, at } = this;
    const { head, jaw, t1, t2 } = bones as Record<'head' | 'jaw' | 't1' | 't2', M>;
    further(jaw, head, 0, now[JAW]! * 0.75, 0);
    hang(jaw, head, at.jaw!);
    // Now and then the tongue comes out and tastes the air.
    this.next -= t * (1 + 1.5 * near);
    if (this.next < 0 && tastes) {
      this.next = 1.6 + 1.5 * (1 + sin(time * 12.7));
      this.flick = 0;
    }
    this.flick = min(1, this.flick + t / 0.55);
    const out = hump(0, 0.3, 0.6, 1, this.flick) * 0.30 + 0.10 * soft(0.4, 0.9, now[JAW]!);
    further(t1, jaw, 0, 0.05 - 0.5 * now[JAW]! * 0.3, 0);
    const p = this.p;
    p[0] = at.t1![0];
    p[1] = at.t1![1];
    p[2] = at.t1![2];
    hang(t1, jaw, p);
    for (let r = 0; r < 12; r += 4) t1[r + 3]! += jaw[r + 2]! * out;
    further(t2, t1, 0, 0.5 * sin(this.flick * 38) * (this.flick < 1 ? 1 : 0) * (out > 0.02 ? 1 : 0), 0);
    hang(t2, t1, at.t2!);
  }
}
const H: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const NAMES = Array.from({ length: LINKS + 1 }, (_, i) => `s${i}`);

/** A snake as thick as a barrel, that goes into the ground and comes up out of it. */
export const serpent: Breed = {
  size: 1,
  bearing: { ...DEAD, floats: true },
  pose: () => P({}),
  falls: serpentFalls,
  beast: () => new Serpent(),
};
