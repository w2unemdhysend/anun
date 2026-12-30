import { appendFileSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BREEDS } from '../animation/breeds';
import type { Bat } from '../animation/breeds/bat';
import { placesOf, ROUND, tipsOf, type Creep, type Creepy } from '../animation/breeds/creep-bones';
import type { Serpent } from '../animation/breeds/serpent';
import type { Spider } from '../animation/breeds/spider';
import type { Falling } from '../animation/breeds/types';
import type { Around } from '../animation/drive';
import { Mover } from '../animation/mover';
import { takeSteps, type Step } from '../animation/steps';
import { deepOf, FOES } from '../realm/kinds';
import type { Foe } from '../realm/types';
import { unpack } from '../stage/figures';
import { frameOf, type Joint } from '../stage/poses';
import { PACE } from './pace';

/* The five that creep, coil and flap, filmed while they go through everything they can do. */
const D = 1 / 60;
const KINDS: readonly Creepy[] = ['spider', 'serpent', 'bat', 'wisp', 'puff'];
type V = [number, number, number];
interface Shot {
  t: number;
  act: string;
  mode: number;
  u: number;
  joints: Record<string, number[]>;
  high: number;
  x: number;
  z: number;
  yaw: number;
  deep: number;
}
interface Act {
  act: Foe['act'];
  mode?: number;
  long: number;
  v?: number;
  turn?: number;
  more?: (f: Foe, u: number, dt: number) => void;
}
const foe = (kind: Creepy, id: number): Foe =>
  ({ id, kind, x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, r: FOES[kind].r, h: FOES[kind].h, mass: FOES[kind].mass, grounded: true, thrown: 0, stun: 0, yaw: 0, act: 'walk', t: 0, long: 1, mode: 0, target: 1, hold: 0, broken: 0, side: 1, n: 0, speed: FOES[kind].speed, ail: {}, tx: 0, ty: 0, tz: 0 }) as unknown as Foe;

class Film<B extends Creep = Creep> {
  readonly f: Foe;
  readonly m: Mover;
  readonly beast: B;
  readonly shots: Shot[] = [];
  readonly steps: Step[] = [];
  t = 0;
  hero: V = [7, 1.6, 1];
  under: (x: number, z: number) => number = () => 0;
  readonly around: Around = {
    under: (x, z) => this.under(x, z), above: 1,
    eyes: (_id, o) => {
      [o.x, o.y, o.z] = this.hero;
      return true;
    },
  };
  constructor(readonly kind: Creepy, id = 3) {
    this.f = foe(kind, id);
    if (kind === 'bat') this.f.y = 2.65;
    this.m = new Mover(kind, frameOf(kind), id);
    this.beast = BREEDS[kind]!.beast!() as unknown as B;
  }
  play(a: Act, each?: (s: Shot) => void): this {
    const { f } = this;
    Object.assign(f, { act: a.act, mode: a.mode ?? 0, t: 0, long: a.long });
    const n = Math.round(a.long / D);
    for (let i = 0; i < n; i++) {
      f.t = (i * a.long) / n;
      f.yaw -= (a.turn ?? 0) * D;
      f.vx = Math.cos(f.yaw) * (a.v ?? 0);
      f.vz = Math.sin(f.yaw) * (a.v ?? 0);
      f.x += f.vx * D;
      f.z += f.vz * D;
      a.more?.(f, i / n, D);
      const g = this.under(f.x, f.z);
      if (this.kind !== 'bat' || f.thrown > 0) {
        if (f.vy || f.y > g + 0.01) {
          f.y += f.vy * D;
          f.vy -= 22 * D;
          f.grounded = false;
          if (f.y <= g && f.vy < 0) [f.y, f.vy, f.grounded] = [g, 0, true];
        } else [f.y, f.grounded] = [g, true];
      }
      this.beast.drive(this.m, f, f.x, f.y, f.z, D, false, 1, this.around);
      this.t += D;
      this.steps.push(...takeSteps());
      const s: Shot = { t: this.t, act: a.act, mode: f.mode, u: i / n, joints: Object.fromEntries(Object.entries(this.m.joints).map(([k, q]) => [k, [...q!]])), high: this.m.high.x, x: f.x, z: f.z, yaw: this.m.yaw.x, deep: deepOf(f) };
      this.shots.push(s);
      each?.(s);
    }
    return this;
  }
  blow(mode: number, over: Partial<Act>[] = [], each?: (s: Shot) => void): this {
    const b = FOES[this.kind].blows[mode]!;
    (['wind', 'hit', 'rest'] as const).forEach((act, i) => void (b[act] > 0 && this.play({ act, mode, long: b[act], ...over[i] }, each)));
    return this;
  }
}
const at = (s: Shot, j: string, p: Readonly<V>): V => {
  const o = s.joints[j]!;
  const [x, y, z] = [0, 4, 8].map((r) => o[r]! * p[0] + o[r + 1]! * p[1] + o[r + 2]! * p[2] + o[r + 3]!) as V;
  const [c, w] = [Math.sin(s.yaw), Math.cos(s.yaw)];
  return [s.x + c * x + w * z, s.high + y, s.z - w * x + c * z];
};
const dist = (a: Readonly<V>, b: Readonly<V>): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** SAY=file writes the numbers down there. */
const say = (...a: unknown[]): void => void (process.env.SAY && appendFileSync(process.env.SAY, `${a.join(' ')}\n`));

/** The leap as the rules have it. */
const leap: Partial<Act>[] = [{}, { v: 7, more: (f, u) => void (u === 0 && (f.vy = 5)) }, {}];
const dive = (q: Film): Film => {
  const b = FOES.serpent.blows[3]!;
  return q.play({ act: 'wind', mode: 3, long: b.wind }).play({ act: 'dive', mode: 3, long: 1.4, v: 6, more: (f) => void (f.n = 0) }).play({ act: 'dive', mode: 3, long: 0.75, more: (f) => void (f.n = 1) })
    .play({ act: 'hit', mode: 3, long: b.hit, more: (f) => void (f.n = 0) }).play({ act: 'rest', mode: 3, long: b.rest });
};
const swoop: Partial<Act>[] = [{ more: (f) => void (f.y = 2.7) }, { act: 'dash', v: 12, more: (f, u) => void (f.y = 0.5 + 2.2 * (2 * u - 1) ** 2) }, { v: 1, more: (f, u) => void (f.y = 0.95 + 1.7 * Math.max(0, u - 0.8) * 5) }];
const throwIt = (f: Foe, u: number): void => {
  if (u === 0) [f.vy, f.thrown] = [6, 1];
  if (f.grounded && u > 0.1) f.thrown = 0;
};
/** Everything there is, one after the other. */
const all = <B extends Creep>(kind: Creepy, id = 3): Film<B> => {
  const v = FOES[kind].speed;
  const q = new Film<B>(kind, id);
  q.play({ act: 'sleep', long: 0.2 }).play({ act: 'rise', long: 1.1 }).play({ act: 'walk', long: 1.2 }).play({ act: 'walk', long: 1.5, v: 1.2 }).play({ act: 'walk', long: 1.6, v }).play({ act: 'walk', long: 1.5, v, turn: 1.6 }).play({ act: 'walk', long: 0.8 });
  FOES[kind].blows.forEach((b, i) => {
    if (b.does === 'dive') dive(q);
    else if (kind === 'puff') q.play({ act: 'wind', mode: i, long: b.wind });
    else q.blow(i, b.does === 'pounce' ? leap : b.does === 'dash' ? swoop : []);
    q.play({ act: 'walk', long: 0.7, v: v * 0.4 });
  });
  q.play({ act: 'walk', long: 0.6, more: (f) => void (f.stun = 0.4) }).play({ act: 'walk', long: 0.5, more: (f) => void (f.stun = 0) });
  q.play({ act: 'walk', long: 1.6, v: -3, more: throwIt }).play({ act: 'walk', long: 1.2 }).play({ act: 'walk', long: 1.2, more: (f, u) => void (f.broken = 1 - u) }).play({ act: 'walk', long: 1, more: (f) => void (f.broken = 0) });
  return q;
};

describe.each(KINDS)('%s', (kind) => {
  it('is made of numbers and stays where it belongs', () => {
    for (const id of [3, 8, 21])
      for (const s of all(kind, id).shots)
        for (const [k, o] of Object.entries(s.joints)) {
          for (const v of o) if (!Number.isFinite(v)) throw new Error(`${kind} ${k} ${s.act} at ${s.t}`);
          const p = at(s, k, placesOf(kind)[k]!);
          if (Math.hypot(p[0] - s.x, p[2] - s.z) > 9 || p[1] < s.high - 9 || p[1] > s.high + 4.5) throw new Error(`${k} is ${p.map((n) => n.toFixed(1))} away, ${s.act} ${s.mode} at ${s.t.toFixed(2)}`);
        }
  });
  it('never jumps from one picture to the next', () => {
    // Metres in one picture that a joint may go beside the way of the whole body. In the ground and in thin air nobody sees it.
    const most = { spider: 0.34, serpent: 0.62, bat: 0.30, wisp: 0.22, puff: 0.16 }[kind];
    const { shots } = all(kind);
    const worst: Record<string, [number, string]> = {};
    for (let i = 2; i < shots.length; i++) {
      const [a, b] = [shots[i - 1]!, shots[i]!];
      if (a.deep > 0.8 || b.deep > 0.8) continue;
      // The lash of a tail four metres long is meant to be too fast for the eye.
      if (kind === 'serpent' && b.act === 'hit' && b.mode === 2) continue;
      for (const k in b.joints) {
        const p = placesOf(kind)[k]!;
        const d = Math.max(0, dist(at(a, k, p), at(b, k, p)) - Math.hypot(a.x - b.x, a.z - b.z, a.high - b.high));
        if (d > (worst[k]?.[0] ?? 0)) worst[k] = [d, `${b.t.toFixed(2)} ${b.act} ${b.mode} ${b.u.toFixed(2)}`];
      }
    }
    const list = Object.entries(worst).sort((a, b) => b[1][0] - a[1][0]);
    say(kind, list.slice(0, 6).map(([k, [d, w]]) => `${k} ${d.toFixed(3)} (${w})`).join(', '));
    expect(list[0]![1][0]).toBeLessThan(most);
  });
  it('no two of them do the same at the same time', () => {
    const [a, b] = [1, 2].map((id) => new Film(kind, id).play({ act: 'walk', long: 1.2 }).play({ act: 'walk', long: 1, v: 2 }).shots.at(-1)!);
    let far = 0;
    for (const k in a!.joints) far = Math.max(far, dist(at(a!, k, placesOf(kind)[k]!), at(b!, k, placesOf(kind)[k]!)));
    expect(far).toBeGreaterThan(0.02);
  });
  it('the cold makes it slow', () => {
    const [q, w] = [new Film(kind), new Film(kind)];
    q.play({ act: 'walk', long: 1 });
    w.play({ act: 'walk', long: 1 });
    const [a, b] = [q.m.time, w.m.time];
    for (let i = 0; i < 60; i++) {
      q.beast.drive(q.m, q.f, 0, q.f.y, 0, D, false, 1, q.around);
      w.beast.drive(w.m, w.f, 0, w.f.y, 0, D, false, 0.5, w.around);
    }
    expect((w.m.time - b) / (q.m.time - a)).toBeCloseTo(0.5, 1);
  });
  it('falls, comes to rest, and does not sink into the ground', () => {
    const q = new Film(kind).play({ act: 'walk', long: 1, v: 2 });
    const joints = q.m.joints as Record<string, number[]>;
    const names = Object.keys(joints) as Joint[];
    const world = names.map((j) => {
      const s = q.shots.at(-1)!;
      const [o, x, y, z] = [at(s, j, [0, 0, 0]), at(s, j, [1, 0, 0]), at(s, j, [0, 1, 0]), at(s, j, [0, 0, 1])];
      return [0, 1, 2].flatMap((r) => [x[r]! - o[r]!, y[r]! - o[r]!, z[r]! - o[r]!, o[r]!]);
    });
    const e: Falling = BREEDS[kind]!.falls!(names, world, () => [3, 2, 0.5], 1, false);
    let settled = 0;
    let last = e.out.map((m) => [...m]);
    let most = 0;
    for (let i = 0; i < 60 * 3.4; i++) {
      if (e.still < 0.5) e.step(D, () => 0);
      else settled ||= i / 60;
      e.out.forEach((m, k) => {
        for (const n of m) if (!Number.isFinite(n)) throw new Error(`${names[k]} ${i}`);
        const p = placesOf(kind)[names[k]!]!;
        const w = (o: readonly number[]): V => [0, 4, 8].map((r) => o[r]! * p[0] + o[r + 1]! * p[1] + o[r + 2]! * p[2] + o[r + 3]!) as V;
        const [a, b] = [w(last[k]!), w(m)];
        most = Math.max(most, dist(a, b));
        if (b[1] < -0.2) throw new Error(`${names[k]} lies ${b[1].toFixed(2)} deep at ${(i / 60).toFixed(2)}`);
      });
      last = e.out.map((m) => [...m]);
    }
    say(kind, 'lies still after', settled.toFixed(2), 's; at most', most.toFixed(2), 'm a picture');
    expect(most).toBeLessThan(0.5);
    e.shift(10, 0, 5);
    expect(e.out[0]![3]! - last[0]![3]!).toBeCloseTo(10, 5);
  });
  it('is asleep in its first picture already: no other one is worked out', () => {
    const { shots } = new Film(kind).play({ act: 'sleep', long: 2 });
    const awake = new Film(kind).play({ act: 'walk', long: 1 }).shots.at(-1)!;
    const names = Object.keys(placesOf(kind)).filter((j) => shots[0]!.joints[j]);
    const off = (a: Shot, b: Shot): number => Math.max(...names.map((j) => dist(at(a, j, placesOf(kind)[j]!), at(b, j, placesOf(kind)[j]!))));
    say(kind, 'asleep at once', off(shots[0]!, shots.at(-1)!).toFixed(3), 'and unlike awake by', off(shots[0]!, awake).toFixed(3));
    expect(off(shots[0]!, shots.at(-1)!)).toBeLessThan(0.08);
    expect(off(shots[0]!, awake)).toBeGreaterThan(0.12);
  });
  it('has skin that neither floats nor sinks, awake or asleep', () => {
    const raw = gunzipSync(readFileSync(`public/vatra/3d/${kind}.bin`));
    const { joints, scale, lods } = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) as ArrayBuffer);
    const [p, n, j] = ['position', 'aN', 'aJ'].map((k) => lods[0]!.getAttribute(k)!.array);
    /** The height of the lowest corner. */
    const low = (s: Shot): number => {
      let y = 99;
      for (let i = 0; i < p!.length; i += 4) {
        const [a, b] = [s.joints[joints[n![i + 3]! & 255]!], s.joints[joints[j![i]!]!]];
        const w = j![i + 1]! / 31;
        const of = (o: number[]): number => ((o[4]! * p![i]! + o[5]! * p![i + 1]! + o[6]! * p![i + 2]!) / 32767) * scale + o[7]!;
        if (a) y = Math.min(y, s.high + of(a) * (b && w ? 1 - w : 1) + (b && w ? of(b) * w : 0));
      }
      return y;
    };
    const wakes = low(new Film(kind).play({ act: 'walk', long: 1 }).shots.at(-1)!);
    const q = new Film(kind);
    q.f.y = 0;
    const sleeps = low(q.play({ act: 'sleep', long: 0.1 }).shots[0]!);
    say(kind, 'lowest skin: awake', wakes.toFixed(3), 'asleep', sleeps.toFixed(3));
    expect(sleeps).toBeGreaterThan(-0.09);
    expect(sleeps).toBeLessThan(kind === 'wisp' ? 0.35 : 0.05);
    if (kind !== 'bat' && kind !== 'wisp') expect(Math.abs(wakes)).toBeLessThan(0.09);
  });
  it('goes along when the world is moved', () => {
    const v = FOES[kind].speed;
    const [here, there] = [new Film(kind), new Film(kind)];
    const [X, Y, Z] = [64, 3, -48];
    for (const q of [here, there]) q.play({ act: 'walk', long: 1.23, v });
    const { f, m } = there;
    f.x += X;
    f.y += Y;
    f.z += Z;
    m.shift(X, Y, Z);
    there.under = () => Y;
    there.hero = [7 + X, 1.6 + Y, 1 + Z];
    for (const q of [here, there]) q.play({ act: 'walk', long: 0.5, v });
    here.shots.forEach((s, i) => {
      if (s.t < 1.24) return;
      for (const j in s.joints) {
        const p = placesOf(kind)[j];
        if (!p) continue;
        const [a, b] = [at(s, j, p), at(there.shots[i]!, j, p)];
        expect(dist([a[0] + X, a[1] + Y, a[2] + Z], b), `${j} at ${s.t.toFixed(2)}`).toBeLessThan(0.02);
      }
    });
  });
  it('is not dearer than it may be', () => {
    const crew = Array.from({ length: 40 }, (_, i) => new Film(kind, i));
    let n = 0;
    const go = (many: number): number => {
      const t = performance.now();
      for (let i = 0; i < many; i++, n++)
        for (const q of crew) {
          q.f.x += (0.6 + 0.4 * (q.f.id % 9)) * D;
          q.f.t += D;
          if (n % 90 === q.f.id) Object.assign(q.f, { act: q.f.act === 'walk' ? 'wind' : 'walk', t: 0, long: 1, mode: q.f.id % FOES[kind].blows.length });
          q.beast.drive(q.m, q.f, q.f.x, q.f.y, q.f.id * 3, D, false, 1, q.around);
        }
      takeSteps();
      return (performance.now() - t) / many;
    };
    go(240);
    const ms = Math.min(go(80), go(80), go(80), go(80));
    const before = process.memoryUsage().heapUsed;
    go(12);
    const grown = (process.memoryUsage().heapUsed - before) / 12 / 40;
    say(kind, '40 of them', ms.toFixed(2), 'ms a picture,', grown.toFixed(0), 'bytes each');
    // In the game far ones take half of it. This machine is busy with others while this runs.
    expect(ms).toBeLessThan(3 * PACE);
  });
});

describe('spider', () => {
  it.each([0.8, 2.5, 4.6, 8])('its feet do not slide while they carry, at %d m/s', (v) => {
    const q = new Film<Spider>('spider').play({ act: 'walk', long: 1, v });
    const last: (V | null)[] = Array(8).fill(null);
    let [slid, fewest, sum, n] = [0, 8, 0, 0];
    q.play({ act: 'walk', long: 2, v }, (s) => {
      let on = 0;
      for (let i = 0; i < 8; i++) {
        const stands = q.beast.feet.over[i]! >= 1 && !q.beast.feet.free[i];
        const p = at(s, `l${i + 1}d`, tipsOf('spider')[`l${i + 1}`]!);
        if (stands) {
          on++;
          if (last[i]) slid = Math.max(slid, dist(p, last[i]!));
          last[i] = p;
        } else last[i] = null;
      }
      fewest = Math.min(fewest, on);
      sum += on;
      n++;
    });
    say('spider', v, 'm/s slides', (slid * 1000).toFixed(1), 'mm; carries', (sum / n).toFixed(1), 'at least', fewest);
    expect(slid).toBeLessThan(0.012);
    expect(sum / n).toBeGreaterThan(2.6);
    expect(fewest).toBeGreaterThanOrEqual(v > 5 ? 1 : 2);
  });
  it('goes on four and four', () => {
    const q = new Film<Spider>('spider').play({ act: 'walk', long: 1, v: 3 });
    let [with_, against] = [0, 0];
    const team = [0, 2, 5, 7];
    q.play({ act: 'walk', long: 3, v: 3 }, () => {
      const up = Array.from({ length: 8 }, (_, i) => q.beast.feet.over[i]! < 1);
      for (let i = 0; i < 8; i++) for (let k = i + 1; k < 8; k++) if (up[i] && up[k]) team.includes(i) === team.includes(k) ? with_++ : against++;
    });
    expect(with_).toBeGreaterThan(against * 3);
  });
  it('has legs that hang together', () => {
    for (const s of all('spider').shots)
      for (let i = 1; i <= 8; i++)
        for (const [a, b] of [['chest', 'a'], ['a', 'b'], ['b', 'c'], ['c', 'd']]) {
          const [from, to] = [a === 'chest' ? a : `l${i}${a}`, `l${i}${b}`];
          const p = placesOf('spider')[to]!;
          const d = dist(at(s, from!, p), at(s, to, p));
          if (d > 2e-3) throw new Error(`${to} is ${d.toFixed(3)} off ${from}, ${s.act} ${s.mode} ${s.u.toFixed(2)}`);
        }
  });
  it('carries its knees above its body', () => {
    const s = new Film('spider').play({ act: 'walk', long: 1.5, v: 2 }).shots.at(-1)!;
    const back = at(s, 'chest', placesOf('spider').chest!)[1];
    for (let i = 1; i <= 8; i++) expect(at(s, `l${i}b`, placesOf('spider')[`l${i}b`]!)[1]).toBeGreaterThan(back + 0.08);
  });
  it('puts every foot on the stair it stands on', () => {
    const q = new Film<Spider>('spider');
    q.under = (x) => 0.2 * Math.floor(x / 0.5);
    q.play({ act: 'walk', long: 3, v: 1.5 }).play({ act: 'walk', long: 1 });
    const s = q.shots.at(-1)!;
    const seen = new Set<number>();
    for (let i = 1; i <= 8; i++) {
      const p = at(s, `l${i}d`, tipsOf('spider')[`l${i}`]!);
      const g = q.under(q.beast.feet.now[i * 3 - 3]!, 0);
      expect(p[1]).toBeCloseTo(g, 1);
      seen.add(Math.round(g / 0.2));
    }
    expect(seen.size).toBeGreaterThan(1);
  });
  it('draws its legs in when it leaps, and has them wide when it lands', () => {
    const width = (s: Shot): number => dist(at(s, 'l2d', tipsOf('spider').l2!), at(s, 'l6d', tipsOf('spider').l6!));
    const q = new Film('spider').play({ act: 'walk', long: 1 }).blow(0, leap);
    const hit = q.shots.filter((s) => s.act === 'hit');
    const stands = width(q.shots[30]!);
    expect(Math.min(...hit.map(width))).toBeLessThan(stands * 0.72);
    expect(width(hit.at(-1)!)).toBeGreaterThan(stands * 0.9);
  });
  it('points its belly over itself for a thread, before the hit', () => {
    const q = new Film('spider').play({ act: 'walk', long: 1 }).blow(1);
    const tail = (s: Shot): V => at(s, 's2', [0, 0.52, -0.8]);
    const wind = q.shots.filter((s) => s.act === 'wind');
    const [a, b] = [wind[0]!, wind.at(-1)!];
    expect(tail(b)[1] - tail(a)[1]).toBeGreaterThan(0.45);
    // What it shoots leaves it at the first moment of the hit, and there it has already come forward.
    const hit = q.shots.filter((s) => s.act === 'hit');
    expect(tail(hit.at(-1)!)[0]).toBeGreaterThan(tail(a)[0] + 0.5);
  });
  it('curls up when it dies', () => {
    const q = new Film('spider').play({ act: 'walk', long: 1 });
    const s = q.shots.at(-1)!;
    const names = Object.keys(s.joints) as Joint[];
    const world = names.map((j) => {
      const [o, x, y, z] = [at(s, j, [0, 0, 0]), at(s, j, [1, 0, 0]), at(s, j, [0, 1, 0]), at(s, j, [0, 0, 1])];
      return [0, 1, 2].flatMap((r) => [x[r]! - o[r]!, y[r]! - o[r]!, z[r]! - o[r]!, o[r]!]);
    });
    const e = BREEDS.spider!.falls!(names, world, () => [1, 0, 0], 1, false);
    const spread = (): number => {
      const p = Array.from({ length: 8 }, (_, i) => {
        const m = e.out[names.indexOf(`l${i + 1}d` as Joint)]!;
        const t = tipsOf('spider')[`l${i + 1}`]!;
        return [0, 4, 8].map((r) => m[r]! * t[0] + m[r + 1]! * t[1] + m[r + 2]! * t[2] + m[r + 3]!) as V;
      });
      return Math.max(...p.flatMap((a) => p.map((b) => dist(a, b))));
    };
    const before = spread();
    for (let i = 0; i < 120; i++) e.step(D, () => 0);
    say('spider: feet', before.toFixed(2), 'm apart, dead', spread().toFixed(2));
    expect(spread()).toBeLessThan(before * 0.6);
  });
});

describe('serpent', () => {
  const link = (s: Shot, i: number): V => at(s, i ? `s${i}` : 's1', i ? [0, 0, placesOf('serpent').s1![2] - 0.46 * i] : placesOf('serpent').s1!);
  it('has links that keep their distance, whatever it does', () => {
    for (const id of [3, 11])
      for (const s of all('serpent', id).shots)
        for (let i = 1; i < 16; i++) {
          const p = placesOf('serpent')[`s${i + 1}`]!;
          const d = dist(at(s, `s${i}`, p), at(s, `s${i + 1}`, p));
          if (d > 0.012) throw new Error(`s${i + 1} is ${d.toFixed(3)} off, ${s.act} ${s.mode} ${s.u.toFixed(2)}`);
        }
  });
  it('goes with its whole body where its head has gone', () => {
    const q = new Film<Serpent>('serpent').play({ act: 'walk', long: 2.5, v: 3 });
    const way: V[] = [];
    q.play({ act: 'walk', long: 4, v: 3, turn: 0.7 }, (s) => void way.push(link(s, 5)));
    const s = q.shots.at(-1)!;
    let off = 0;
    for (let i = 7; i <= 16; i++) {
      const p = link(s, i);
      off = Math.max(off, Math.min(...way.map((w) => Math.hypot(w[0] - p[0], w[2] - p[2]))));
    }
    say('serpent: at most', off.toFixed(3), 'm beside its own track');
    expect(off).toBeLessThan(0.12);
  });
  it('winds from side to side as it goes', () => {
    const q = new Film('serpent').play({ act: 'walk', long: 4, v: 3 });
    const s = q.shots.at(-1)!;
    const z = Array.from({ length: 11 }, (_, i) => link(s, i + 5)[2]);
    expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(0.3);
  });
  it('carries its head high, draws it back and strikes', () => {
    const q = new Film('serpent').play({ act: 'walk', long: 2 });
    const brow: V = [0, 0.1, placesOf('serpent').head![2] + 0.2];
    expect(at(q.shots.at(-1)!, 'head', brow)[1]).toBeGreaterThan(1.55);
    expect(at(q.shots.at(-1)!, 'head', brow)[1]).toBeLessThan(2.4);
    q.shots.length = 0;
    q.blow(0);
    const ahead = (s: Shot): number => at(s, 'head', brow)[0] - s.x;
    const [wind, hit] = ['wind', 'hit'].map((a) => q.shots.filter((s) => s.act === a));
    const start = ahead(wind![0]!);
    expect(Math.min(...wind!.map(ahead))).toBeLessThan(start - 0.35);
    const far = hit!.reduce((a, b) => (ahead(b) > ahead(a) ? b : a));
    say('serpent strikes', ahead(far).toFixed(2), 'm ahead at', far.u.toFixed(2), 'of the hit');
    expect(ahead(far)).toBeGreaterThan(start + 0.7);
    expect(at(far, 'head', brow)[1]).toBeLessThan(1.5);
    // It is there before half of the hit is over.
    expect(ahead(hit![Math.floor(hit!.length * 0.5)]!)).toBeGreaterThan(start + 0.55);
  });
  it('goes into the ground and comes up out of it', () => {
    const q = dive(new Film('serpent').play({ act: 'walk', long: 1.5, v: 3 }));
    const top = (s: Shot): number => Math.max(...Array.from({ length: 16 }, (_, i) => link(s, i + 1)[1] + ROUND[i + 1]!));
    const of = (act: string): Shot[] => q.shots.filter((s) => s.act === act);
    // At the end of the wind only its tail is still to be seen, and a moment later nothing.
    expect(top(of('wind').at(-1)!)).toBeLessThan(2.4);
    expect(top(of('dive')[25]!)).toBeLessThan(0);
    expect(top(of('dive').at(-1)!)).toBeLessThan(0);
    expect(top(of('dive')[75]!)).toBeGreaterThan(0.02);
    expect(top(of('dive')[60]!)).toBeLessThan(0.35);
    expect(Math.max(...of('hit').map((s) => link(s, 0)[1]))).toBeGreaterThan(1.6);
    expect(top(of('hit')[3]!)).toBeLessThan(1.2);
  });
  it('lashes all the way round itself', () => {
    const q = new Film<Serpent>('serpent').play({ act: 'walk', long: 1 });
    const met = new Set<number>();
    let far = 0;
    q.blow(2, [], (s) => {
      if (s.act !== 'hit') return;
      const p = link(s, 16);
      met.add(Math.floor(((Math.atan2(p[2] - s.z, p[0] - s.x) + Math.PI) / (2 * Math.PI)) * 8) % 8);
      far = Math.max(far, Math.hypot(p[0] - s.x, p[2] - s.z));
    });
    say('serpent: tail', far.toFixed(2), 'm out,', met.size, 'of 8 sides');
    expect(far).toBeGreaterThan(3);
    expect(met.size).toBeGreaterThanOrEqual(6);
  });
});

describe('bat', () => {
  it('has skin that fits when its wings are as they were built', () => {
    const q = new Film<Bat>('bat').play({ act: 'walk', long: 0.1 });
    // The three corners of each piece lie on the joints around them, in every picture.
    for (const s of all('bat').shots)
      for (const [inner, outer, arm, fore, foot, last, l, f] of [['s1', 's2', 'wing_r', 'wing_r1', 'l4b', 'l3b', 'l4', 'l3'], ['s3', 's4', 'wing_l', 'wing_l1', 'l8b', 'l7b', 'l8', 'l7']] as const) {
        const P = placesOf('bat');
        expect(dist(at(s, inner, P[arm]!), at(s, arm, P[arm]!))).toBeLessThan(1e-3);
        expect(dist(at(s, inner, P[fore]!), at(s, fore, P[fore]!))).toBeLessThan(1e-3);
        expect(dist(at(s, outer, P[fore + '']!), at(s, fore, P[fore]!))).toBeLessThan(1e-3);
        const hem = tipsOf('bat')[inner]!;
        const p = at(s, inner, hem);
        expect(dist(p, at(s, outer, hem))).toBeLessThan(1e-3);
        const [a, b] = [at(s, foot, tipsOf('bat')[l]!), at(s, last, tipsOf('bat')[f]!)];
        expect(dist(p, a)).toBeLessThan(dist(a, b) + 0.35);
      }
    void q;
  });
  it('the upper side of its skin stays the upper side', () => {
    for (const s of new Film('bat').play({ act: 'walk', long: 2, v: 4 }).shots)
      for (const [a, b] of [['s1', 'wing_r'], ['s2', 'wing_r1'], ['s3', 'wing_l'], ['s4', 'wing_l1']]) {
        const [n, w] = [s.joints[a!]!, s.joints[b!]!];
        const k = n[1]! * w[1]! + n[5]! * w[5]! + n[9]! * w[9]!;
        if (k < 0.3) throw new Error(`${a} looks away from ${b} at ${s.t.toFixed(2)}: ${k.toFixed(2)}`);
      }
  });
  it('beats more often when it climbs, and hardly at all when it swoops', () => {
    const count = (a: Act, y = 0): number => {
      const q = new Film<Bat>('bat').play({ act: 'walk', long: 0.5 });
      const b = q.beast.beats;
      q.play({ ...a, more: (f) => void ([f.vy, f.y] = [y, f.y + y * D]) });
      return (q.beast.beats - b) / a.long;
    };
    const [stands, climbs, races, swoops] = [count({ act: 'walk', long: 2 }), count({ act: 'walk', long: 2 }, 2), count({ act: 'walk', long: 2, v: 5.6 }), count({ act: 'dash', long: 0.6, v: 12 })];
    say('bat beats a second: stands', stands.toFixed(1), 'climbs', climbs.toFixed(1), 'fast', races.toFixed(1), 'swoops', swoops.toFixed(1));
    expect(climbs).toBeGreaterThan(stands);
    expect(races).toBeLessThan(stands);
    expect(swoops).toBeLessThan(stands * 0.5);
  });
  it('leans into its curves', () => {
    const roll = (turn: number): number => new Film('bat').play({ act: 'walk', long: 2, v: 5, turn }).shots.at(-1)!.joints.chest![4]!;
    expect(roll(1.8)).toBeLessThan(roll(0) - 0.15);
    expect(roll(-1.8)).toBeGreaterThan(roll(0) + 0.15);
  });
});

describe('wisp and puff', () => {
  it('the flame trails behind it', () => {
    const q = new Film('wisp').play({ act: 'walk', long: 2, v: 4.6 });
    const s = q.shots.at(-1)!;
    const P = placesOf('wisp');
    expect(at(s, 's6', P.s6!)[0]).toBeLessThan(at(s, 'chest', P.chest!)[0] - 0.15);
  });
  it('is gone at the end of a blink and there again after it', () => {
    const q = new Film('wisp').play({ act: 'walk', long: 1 });
    q.shots.length = 0;
    q.blow(1);
    const big = (s: Shot): number => Math.hypot(s.joints.chest![0]!, s.joints.chest![4]!, s.joints.chest![8]!);
    const [wind, hit] = ['wind', 'hit'].map((a) => q.shots.filter((s) => s.act === a));
    expect(big(wind![0]!)).toBeGreaterThan(0.9);
    expect(big(wind!.at(-1)!)).toBeLessThan(0.15);
    expect(big(hit!.at(-1)!)).toBeGreaterThan(0.9);
  });
  it('the puffball is half as large again when it bursts, and glows before that', () => {
    const q = new Film('puff').play({ act: 'walk', long: 1 });
    q.shots.length = 0;
    q.play({ act: 'wind', long: FOES.puff.blows[0]!.wind });
    const wide = (s: Shot, j: string): number => Math.hypot(s.joints[j]![0]!, s.joints[j]![4]!, s.joints[j]![8]!);
    const [a, b] = [q.shots[0]!, q.shots.at(-1)!];
    expect(wide(b, 'chest') / wide(a, 'chest')).toBeGreaterThan(1.35);
    // What glows lies under what is dark at first (.895 to .945 of the skin) and comes out over it long before the end.
    const shows = (s: Shot): boolean => wide(s, 't1') * 0.895 > wide(s, 's1') * 0.945;
    expect(shows(a)).toBe(false);
    const first = q.shots.find(shows)!;
    say('puff: cracks light up at', first.u.toFixed(2), 'of the wind');
    expect(first.u).toBeLessThan(0.55);
  });
  it('the feet of the puffball stay where they stand', () => {
    const q = new Film('puff').play({ act: 'walk', long: 1, v: 2 });
    const beast = q.beast as unknown as { feet: Spider['feet'] };
    let slid = 0;
    const last: (V | null)[] = [null, null];
    q.play({ act: 'walk', long: 2, v: 2 }, (s) => {
      for (const i of [0, 1]) {
        const p = at(s, `l${i + 1}b`, placesOf('puff')[`l${i + 1}b`]!);
        if (beast.feet.over[i]! >= 1) {
          if (last[i]) slid = Math.max(slid, dist(p, last[i]!));
          last[i] = p;
        } else last[i] = null;
      }
    });
    expect(slid).toBeLessThan(0.005);
    expect(q.steps.length).toBeGreaterThan(6);
  });
});
