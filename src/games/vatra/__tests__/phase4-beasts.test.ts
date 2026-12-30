import { describe, expect, it } from 'vitest';
import { BREEDS } from '../animation/breeds';
import type { Four } from '../animation/breeds/beast-four';
import type { Around } from '../animation/drive';
import { Mover } from '../animation/mover';
import { takeSteps, type Step } from '../animation/steps';
import { FOES } from '../realm/kinds';
import type { Foe } from '../realm/types';
import { frameOf, type Joint } from '../stage/poses';
import { PACE } from './pace';

/* The three beasts, filmed from beside while they go through everything they can do. */
type Kind = 'hound' | 'stag' | 'scarab';
const D = 1 / 60;
type V = [number, number, number];
/** One picture of one of them. */
interface Shot {
  t: number;
  act: string;
  joints: Partial<Record<Joint, number[]>>;
  high: number;
  x: number;
  z: number;
  yaw: number;
}
interface Act {
  act: Foe['act'];
  mode?: number;
  long: number;
  /** How fast it goes, metres a second, and how fast it turns to its left. */
  v?: number;
  turn?: number;
  more?: (f: Foe, u: number, dt: number) => void;
}
const foe = (kind: Kind, id: number): Foe =>
  ({ id, kind, x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, r: FOES[kind].r, h: FOES[kind].h, mass: FOES[kind].mass, grounded: true, thrown: 0, stun: 0, yaw: 0, act: 'walk', t: 0, long: 1, mode: 0, target: 1, hold: 0, broken: 0, side: 1, speed: FOES[kind].speed, ail: {}, tx: 0, ty: 0, tz: 0 }) as unknown as Foe;

class Film {
  readonly f: Foe;
  readonly m: Mover;
  readonly beast: ReturnType<NonNullable<NonNullable<(typeof BREEDS)[Kind]>['beast']>>;
  readonly shots: Shot[] = [];
  readonly steps: Step[] = [];
  t = 0;
  hero: V = [6, 1.6, 0];
  under: (x: number, z: number) => number = () => 0;
  dt = D;
  readonly around: Around = {
    under: (x, z) => this.under(x, z), above: 1,
    eyes: (_id, o) => {
      [o.x, o.y, o.z] = this.hero;
      return true;
    },
  };
  constructor(readonly kind: Kind, id = 3) {
    this.f = foe(kind, id);
    this.m = new Mover(kind, frameOf(kind), id);
    this.beast = BREEDS[kind]!.beast!();
  }
  /** Goes on with it, picture by picture. */
  play(a: Act, each?: (s: Shot) => void): this {
    const { f } = this;
    Object.assign(f, { act: a.act, mode: a.mode ?? 0, t: 0, long: a.long });
    const n = Math.round(a.long / this.dt);
    for (let i = 0; i < n; i++) {
      f.t = (i * a.long) / n;
      const v = a.v ?? 0;
      f.yaw -= (a.turn ?? 0) * this.dt;
      f.x += Math.cos(f.yaw) * v * this.dt;
      f.z += Math.sin(f.yaw) * v * this.dt;
      a.more?.(f, i / n, this.dt);
      const g = this.under(f.x, f.z);
      if (f.vy || f.y > g + 0.01) {
        f.y += f.vy * this.dt;
        f.vy -= 22 * this.dt;
        f.grounded = false;
        if (f.y <= g && f.vy < 0) [f.y, f.vy, f.grounded] = [g, 0, true];
      } else [f.y, f.grounded] = [g, true];
      this.beast.drive(this.m, f, f.x, f.y, f.z, this.dt, false, 1, this.around);
      this.t += this.dt;
      this.steps.push(...takeSteps());
      const s: Shot = { t: this.t, act: a.act, joints: Object.fromEntries(Object.entries(this.m.joints).map(([k, q]) => [k, [...q!]])), high: this.m.high.x, x: f.x, z: f.z, yaw: this.m.yaw.x };
      this.shots.push(s);
      each?.(s);
    }
    return this;
  }
  blow(mode: number, over: Partial<Act>[] = []): this {
    const b = FOES[this.kind].blows[mode]!;
    (['wind', 'hit', 'rest'] as const).forEach((act, i) => this.play({ act, mode, long: b[act], ...over[i] }));
    return this;
  }
}
/** Where a point of the model is in the world. */
const world = (s: Shot, j: string, p: Readonly<V>): V => {
  const o = s.joints[j as Joint]!;
  const [x, y, z] = [0, 4, 8].map((r) => o[r]! * p[0] + o[r + 1]! * p[1] + o[r + 2]! * p[2] + o[r + 3]!) as V;
  const [c, w] = [Math.sin(s.yaw), Math.cos(s.yaw)];
  return [s.x + c * x + w * z, s.high + y, s.z - w * x + c * z];
};
const dist = (a: V, b: V): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The leap as the rules have it: up with 4 m/s, and as far as the hero is. */
const leap: Partial<Act>[] = [{}, { v: 9, more: (f, u) => void (u === 0 && (f.vy = 4)) }, {}];
const throwIt = (f: Foe, u: number): void => {
  if (u === 0) [f.vy, f.thrown, f.vx] = [6, 1, -4];
  if (f.grounded && u > 0.1) f.thrown = 0;
};
/** Everything there is, one after the other. */
const all = (kind: Kind, id = 3): Film => {
  const v = FOES[kind].speed;
  const q = new Film(kind, id);
  q.play({ act: 'sleep', long: 0.2 }).play({ act: 'rise', long: 1.1 }).play({ act: 'walk', long: 1.2 }).play({ act: 'walk', long: 1.5, v: 1.2 }).play({ act: 'walk', long: 1.2, v: v * 0.5 }).play({ act: 'walk', long: 1.6, v });
  q.play({ act: 'walk', long: 1.5, v, turn: 1.6 }).play({ act: 'walk', long: 0.8 });
  FOES[kind].blows.forEach((b, i) => q.blow(i, b.does === 'pounce' ? leap : b.does === 'dash' ? [{}, { act: 'dash', v: b.fast! }, {}] : []).play({ act: 'walk', long: 0.6, v: v * 0.4 }));
  q.play({ act: 'daze', long: 2 }).play({ act: 'walk', long: 0.5, more: (f) => void (f.stun = 0.4) }).play({ act: 'walk', long: 0.5, more: (f) => void (f.stun = 0) });
  q.play({ act: 'walk', long: 1.4, more: throwIt }).play({ act: 'walk', long: 1.2 }).play({ act: 'walk', long: 1.2, more: (f, u) => void (f.broken = 1 - u) }).play({ act: 'walk', long: 0.8 });
  return q;
};
const FOURS = ['hound', 'stag'].filter((k) => BREEDS[k as Kind]?.beast) as Kind[];
const BEASTS = ['hound', 'stag', 'scarab'].filter((k) => BREEDS[k as Kind]?.beast) as Kind[];

describe.each(BEASTS)('%s', (kind) => {
  it('is made of numbers, and every joint is only turned and moved', () => {
    for (const s of all(kind).shots)
      for (const [k, o] of Object.entries(s.joints)) {
        for (const v of o) if (!Number.isFinite(v)) throw new Error(`${kind} ${k} ${s.act} at ${s.t}`);
        // Only the spear of the stag grows, out of his hand.
        if (k !== 'weapon') for (let c = 0; c < 3; c++) expect(Math.hypot(o[c]!, o[4 + c]!, o[8 + c]!)).toBeCloseTo(1, 3);
        expect(Math.abs(o[7]!)).toBeLessThan(6);
      }
  });
  it('never jumps from one picture to the next', () => {
    const { shots } = all(kind);
    const worst: Record<string, number> = {};
    const when: Record<string, string> = {};
    for (let i = 2; i < shots.length; i++) {
      const [a, b] = [shots[i - 1]!, shots[i]!];
      for (const k in b.joints) {
        const [p, q] = [a.joints[k as Joint]!, b.joints[k as Joint]!];
        // The spear while it grows.
        if (Math.hypot(p[1]!, p[5]!, p[9]!) < 0.99 || Math.hypot(q[1]!, q[5]!, q[9]!) < 0.99) continue;
        // Degrees between two pictures.
        const tr = p[0]! * q[0]! + p[4]! * q[4]! + p[8]! * q[8]! + p[1]! * q[1]! + p[5]! * q[5]! + p[9]! * q[9]! + p[2]! * q[2]! + p[6]! * q[6]! + p[10]! * q[10]!;
        const turn = (Math.acos(Math.min(1, Math.max(-1, (tr - 1) / 2))) * 180) / Math.PI;
        // From standing to 12 or 17 metres a second in one picture: the first few of a run are quick for good.
        if (b.act === 'dash' && shots[i - 5]!.act !== 'dash') continue;
        if (turn > (worst[k] ?? 0)) [worst[k], when[k]] = [turn, `${b.act} ${b.t.toFixed(2)}`];
        // Legs at 17 metres a second are quicker than anything else.
        if (turn > (b.act === 'dash' ? 48 : 42) && !process.env.SAY) throw new Error(`${k} turns ${turn.toFixed(0)} degrees in one picture, ${b.act} at ${b.t.toFixed(2)}`);
      }
    }
    if (process.env.SAY) console.log(kind, Object.entries(worst).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v.toFixed(0)} (${when[k]})`).join(', '));
  });
  it('is not dearer than it may be', () => {
    const crew = Array.from({ length: 48 }, (_, i) => new Film(kind, i));
    const go = (n: number): number => {
      const t = performance.now();
      for (let i = 0; i < n; i++)
        for (const q of crew) {
          q.f.act = 'walk';
          q.f.x += (0.6 + 0.3 * (q.f.id % 9)) * D;
          q.beast.drive(q.m, q.f, q.f.x, 0, q.f.id * 3, D, false, 1, q.around);
        }
      takeSteps();
      return (performance.now() - t) / n;
    };
    go(200);
    const ms = Math.min(go(100), go(100), go(100));
    if (process.env.SAY) console.log(kind, '48 of them', ms.toFixed(2), 'ms a picture');
    expect(ms).toBeLessThan(4 * PACE);
  });
});

describe('scarab', () => {
  type Rolling = { six: { claws: { mode: number; name: string; at: V[]; left: boolean }[]; beat: number }; q: number[] };
  it('goes on three feet and then on the other three, and none of them slides', () => {
    const q = new Film('scarab');
    q.play({ act: 'walk', long: 1, v: 3 });
    const { claws } = (q.beast as unknown as Rolling).six;
    const last = claws.map(() => null as V | null);
    let [slid, least, together, seen] = [0, 6, 0, 0];
    q.play({ act: 'walk', long: 2, v: 3 }, (s) => {
      let on = 0;
      const down = claws.map((o) => o.mode === 0);
      claws.forEach((o, i) => {
        if (!down[i]) return void (last[i] = null);
        on++;
        const p = world(s, o.name + 'c', o.at[3]!);
        if (last[i]) slid = Math.max(slid, Math.hypot(p[0] - last[i]![0], p[2] - last[i]![2]));
        last[i] = p;
        expect(Math.abs(p[1])).toBeLessThan(0.05);
      });
      seen++;
      least = Math.min(least, on);
      // Never the two of a pair in the air at once.
      if (!down[0] && !down[1]) together++;
    });
    if (process.env.SAY) console.log('scarab slides', (slid * 1000).toFixed(1), 'mm a picture, least feet on the ground', least, 'a pair in the air', together, 'of', seen);
    expect(slid).toBeLessThan(0.015);
    expect(least).toBeGreaterThanOrEqual(2);
    expect(together / seen).toBeLessThan(0.15);
  });
  it('turns as far as it rolls, whichever way it bounces', () => {
    const q = new Film('scarab');
    const b = q.beast as unknown as Rolling;
    q.play({ act: 'walk', long: 1 }).play({ act: 'wind', long: 0.85 });
    q.play({ act: 'dash', long: 0.2, v: 12.5 });
    let way = 0;
    let angle = 0;
    let was = [...b.q];
    const in_ = (o: number[], yaw: number): number[] => {
      const [c, w] = [Math.sin(yaw), Math.cos(yaw)];
      return [0, 1, 2].flatMap((k) => [c * o[k]! + w * o[8 + k]!, o[4 + k]!, -w * o[k]! + c * o[8 + k]!]);
    };
    let old = in_(was, q.m.yaw.x);
    const turnedBy = (v: number) => q.play({ act: 'dash', long: 0.4, v }, () => {
      const now = in_(b.q, q.m.yaw.x);
      const tr = now.reduce((a, x, i) => a + x * old[i]!, 0);
      angle += Math.acos(Math.min(1, Math.max(-1, (tr - 1) / 2)));
      way += v * D;
      [old, was] = [now, b.q];
    });
    turnedBy(12.5);
    q.f.yaw += 2;
    turnedBy(12.5);
    expect(angle / (way / 0.632)).toBeCloseTo(1, 1);
  });
  it('stands on its feet again after every roll, and after it has lain on its back', () => {
    const q = new Film('scarab');
    const b = q.beast as unknown as Rolling;
    for (const v of [12.5, 9, 4]) {
      q.play({ act: 'walk', long: 0.5 }).blow(0, [{}, { act: 'dash', v }, {}]);
      expect(b.q[5], `after a roll at ${v}`).toBeGreaterThan(0.98);
      expect(b.q[10]).toBeGreaterThan(0.98);
    }
    q.play({ act: 'wind', long: 0.85 }).play({ act: 'dash', long: 0.7, v: 12.5 });
    q.play({ act: 'daze', long: 1.1, more: (f, u) => void ((f.long = 2), (f.t = 1.1 * u)) });
    expect(b.q[5], 'on its back').toBeLessThan(-0.9);
    q.play({ act: 'daze', long: 0.9, more: (f, u) => void ((f.long = 2), (f.t = 1.1 + 0.9 * u)) });
    expect(b.q[5]).toBeGreaterThan(0.95);
  });
  it('is a ball when it is shut: nothing stands out, and no plate leaves its place', () => {
    const q = new Film('scarab');
    q.play({ act: 'walk', long: 0.5 }).play({ act: 'wind', long: 0.85 }).play({ act: 'dash', long: 0.3, v: 12 });
    const s = q.shots[q.shots.length - 1]!;
    const middle = world(s, 'waist', [0, 0.47, -0.02]);
    expect(middle[1]).toBeCloseTo(0.632, 1);
    for (const o of (q.beast as unknown as Rolling).six.claws) for (const [j, p] of [['b', o.at[1]!], ['c', o.at[2]!], ['c', o.at[3]!]] as const) expect(dist(world(s, o.name + j, p), middle), `${o.name}${j}`).toBeLessThan(0.56);
    for (const p of [[0, 0.41, 1.3], [0, 0.71, 1]] as V[]) expect(dist(world(s, 'head', p), middle)).toBeLessThan(0.56);
  });
});

describe.each(FOURS)('%s on its feet', (kind) => {
  const feet = (q: Film) => (q.beast as Four).feet;
  it.each([1.1, 3, 6, 10, 17])('does not slide at %d m/s', (v) => {
    const q = new Film(kind);
    q.play({ act: 'walk', long: 1.2, v });
    const last = feet(q).map(() => null as V | null);
    let [slid, seen, carried] = [0, 0, 0];
    q.play({ act: 'walk', long: 2, v }, (s) => {
      seen++;
      let on = 0;
      feet(q).forEach((o, i) => {
        if (o.mode !== 0) return void (last[i] = null);
        on++;
        const p = world(s, o.leg.name + 'd', o.leg.ball);
        if (last[i]) slid = Math.max(slid, Math.hypot(p[0] - last[i]![0], p[2] - last[i]![2]));
        last[i] = p;
        expect(Math.abs(p[1])).toBeLessThan(0.05);
      });
      carried += on;
    });
    if (process.env.SAY) console.log(kind, v, 'm/s: slides', (slid * 1000).toFixed(1), 'mm a picture,', (carried / seen).toFixed(2), 'feet on the ground');
    // Less than a centimetre while the body goes on by up to 17.
    expect(slid).toBeLessThan(0.012);
    expect(carried / seen).toBeGreaterThan(0.5);
  });
  it('has legs that are never longer than their bones', () => {
    const q = all(kind);
    for (const s of q.shots)
      for (const o of feet(q)) {
        const [h, k, w, e] = o.leg.at as [V, V, V, V];
        for (const [a, b, p] of [['a', 'b', k], ['b', 'c', w], ['c', 'd', e]] as const) expect(dist(world(s, o.leg.name + a, p), world(s, o.leg.name + b, p))).toBeLessThan(1e-3);
        // And the leg hangs on the body: only the shoulder blade glides.
        expect(dist(world(s, o.leg.name + 'a', h), world(s, o.fore ? 's1' : 's4', h))).toBeLessThan(0.1);
      }
  });
  it('puts its feet down in the right order', () => {
    // How many of them carry at once, and which.
    const pairs = (v: number): { most: number; same: number; cross: number } => {
      const q = new Film(kind, 3);
      q.play({ act: 'walk', long: 2.5, v });
      const c = { most: 0, same: 0, cross: 0 };
      q.play({ act: 'walk', long: 3, v }, () => {
        const [lf, rf, lh, rh] = feet(q).map((o) => o.mode === 0) as [boolean, boolean, boolean, boolean];
        c.most = Math.max(c.most, +lf + +rf + +lh + +rh);
        if ((lf && rh && !rf && !lh) || (rf && lh && !lf && !rh)) c.cross++;
        if ((lf && rf && !lh && !rh) || (lh && rh && !lf && !rf)) c.same++;
      });
      return c;
    };
    const tall = kind === 'stag' ? 1.3 : 1;
    const [walk, trot, race] = [pairs(1 * tall), pairs(3 * tall), pairs(kind === 'stag' ? 17 : 7)];
    expect(walk.most).toBeGreaterThanOrEqual(3);
    // A trot stands on two feet across from each other, a gallop never.
    expect(trot.cross).toBeGreaterThan(80);
    expect(race.cross).toBeLessThan(20);
    expect(race.same).toBeGreaterThan(race.cross);
  });
  it('stands on a stair with every foot on a step of its own', () => {
    const q = new Film(kind);
    q.under = (x) => 0.17 * Math.floor(Math.max(0, x) / 0.36);
    q.play({ act: 'walk', long: 2.4, v: 1.5 }).play({ act: 'walk', long: 1.4 });
    const s = q.shots[q.shots.length - 1]!;
    for (const o of feet(q)) {
      const p = world(s, o.leg.name + 'd', o.leg.ball);
      if (process.env.SAY) console.log(kind, o.leg.name, o.mode, p.map((v) => v.toFixed(2)).join(' '), 'ground', q.under(p[0], p[2]).toFixed(2), 'at', [o.x, o.y, o.z].map((v) => v.toFixed(2)).join(' '), 'body', s.x.toFixed(2), s.high.toFixed(2));
      expect(Math.abs(p[1] - q.under(p[0], p[2]))).toBeLessThan(0.05);
    }
  });
});

it('writes down what it does, for whoever wants to look', async () => {
  const what = process.env.BEASTS;
  if (!what) return;
  const { writeFileSync } = await import('node:fs');
  // BEASTS="hound run 6.4 8 out.json", "hound blow 0 9 out.json", "hound rise 0 8 out.json"
  const [kind, how, n, many, out] = what.split(' ') as [Kind, string, string, string, string];
  const q = new Film(kind, +(process.env.WHO ?? 3));
  const k = +many;
  let from = 0;
  if (how === 'run') {
    q.play({ act: 'walk', long: 2.5, v: +n, turn: +(process.env.TURN ?? 0) });
    from = q.shots.length;
    const beat = (): number => (q.beast as Four).beat ?? (q.beast as unknown as { six: { beat: number } }).six.beat;
    const b = beat();
    q.play({ act: 'walk', long: 3, v: +n, turn: +(process.env.TURN ?? 0) }, () => {
      if (beat() - b >= 1) q.shots.length = Math.min(q.shots.length, (q as unknown as { end?: number }).end ??= q.shots.length);
    });
  } else {
    q.play({ act: 'walk', long: 1, v: +(process.env.V ?? 0) });
    from = q.shots.length;
    if (how === 'blow') {
      const b = FOES[kind].blows[+n]!;
      q.blow(+n, b.does === 'pounce' ? leap : b.does === 'dash' ? [{}, { act: 'dash', v: b.fast! }, {}] : [{ v: +(process.env.V ?? 0) }]);
    } else if (how === 'throw') q.play({ act: 'walk', long: 2.2, more: throwIt });
    else if (how === 'fall') {
      // As stage/cast.ts throws it.
      const s = q.shots[q.shots.length - 1]!;
      const names = Object.keys(s.joints) as Joint[];
      const [c, w] = [Math.sin(s.yaw), Math.cos(s.yaw)];
      const to = (o: number[]): number[] => {
        const r: number[] = [];
        for (let i = 0; i < 4; i++) {
          const k = i === 3 ? 1 : 0;
          r[i] = c * o[i]! + w * o[8 + i]! + k * s.x;
          r[4 + i] = o[4 + i]! + k * s.high;
          r[8 + i] = -w * o[i]! + c * o[8 + i]! + k * s.z;
        }
        return r;
      };
      const d = BREEDS[kind]!.falls!(names, names.map((j) => to(s.joints[j]!)), (_i, _x, y) => [-3 * (0.4 + y), 1.5, 2.4 * (0.4 + y)], 1, +n > 0);
      q.shots.length = 0;
      from = 0;
      for (let i = 0; i < 130; i++) {
        d.step(D, () => 0);
        const joints: Shot['joints'] = {};
        names.forEach((j, a) => {
          const o = d.out[a]!;
          // Seen from beside: the world turned back.
          const m = [...o];
          m[3] = o[3]! - s.x;
          m[11] = o[11]! - s.z;
          const r: number[] = [];
          for (let e = 0; e < 4; e++) [r[e], r[4 + e], r[8 + e]] = [c * m[e]! - w * m[8 + e]!, m[4 + e]!, w * m[e]! + c * m[8 + e]!];
          joints[j] = r;
        });
        q.shots.push({ ...s, t: i * D, joints, high: 0 });
      }
    } else if (how === 'daze') q.play({ act: 'daze', long: 2 });
    else if (how === 'broken') q.play({ act: 'walk', long: 2, more: (f, u) => void (f.broken = 1 - u) });
    else if (how === 'stun') q.play({ act: 'walk', long: 2, more: (f, u) => void (f.stun = 1 - u) });
    else if (how === 'rise') q.play({ act: 'sleep', long: 0.2 }).play({ act: 'rise', long: 1.1 });
    else if (how === 'stop') q.play({ act: 'walk', long: 1, v: 6 }).play({ act: 'walk', long: 1 });
  }
  const shots = q.shots.slice(from);
  const picked = Array.from({ length: k }, (_, i) => shots[Math.round((i * (shots.length - 1)) / (k - (how === 'run' ? 0 : 1)))]!);
  writeFileSync(out, JSON.stringify(picked.map((s) => ({ joints: s.joints, high: s.high }))));
});
