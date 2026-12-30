import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BREEDS } from '../animation/breeds';
import { vesselOf } from '../animation/breeds/censer';
import { mirrored } from '../animation/breeds/dancer';
import { catches, flies, flightOf, LINKS, OUT, strung } from '../animation/breeds/flung';
import { Rope, spotOf, stood, toWorld } from '../animation/breeds/hanging';
import { driveFoe, type Around } from '../animation/drive';
import { Mover } from '../animation/mover';
import { point, type Solved } from '../animation/skeleton';
import { FOES } from '../realm/kinds';
import type { Foe, Hero } from '../realm/types';
import { unpack, type Model } from '../stage/figures';
import { frameOf, JOINTS, MORE_JOINTS, poseOf, solve, type Doing, type Joint } from '../stage/poses';

/* Lancer, drowned, censer, dancer, ringer: how they move, what hangs from them, and their bodies. */
const ALL = ['lancer', 'drowned', 'censer', 'dancer', 'ringer'] as const;
type Kind = (typeof ALL)[number];
type V = [number, number, number];
const D = 1 / 60;

const files = new Map<Kind, Model>();
function body(kind: Kind): Model {
  let m = files.get(kind);
  if (!m) {
    const raw = gunzipSync(readFileSync(`public/vatra/3d/${kind}.bin`));
    files.set(kind, (m = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)));
  }
  return m;
}
const foe = (kind: Kind, more: Partial<Foe> = {}): Foe =>
  ({ id: 3, kind, x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, r: FOES[kind].r, h: FOES[kind].h, mass: FOES[kind].mass, grounded: true, thrown: 0, stun: 0, yaw: 0, act: 'walk', t: 0, long: 1, mode: 0, target: 1, hold: 0, broken: 0, side: 1, guard: 1, speed: FOES[kind].speed, ail: {}, tx: 0, ty: 0, tz: 0, ...more }) as unknown as Foe;
const around: Around = { under: () => 0, above: 1, eyes: () => false } as unknown as Around;

/** Somebody who is moved as stage/cast.ts moves them. */
class Actor {
  readonly f: Foe;
  readonly m: Mover;
  private readonly beast;
  constructor(readonly kind: Kind, more: Partial<Foe> = {}) {
    this.f = foe(kind, more);
    this.m = new Mover(kind, frameOf(kind), 3);
    this.beast = BREEDS[kind]!.beast?.();
  }
  step(far = false, dt = D): void {
    const { f, m } = this;
    if (this.beast) this.beast.drive(m, f, f.x, f.y, f.z, dt, far, 1, around);
    else driveFoe(m, f, f.x, f.y, f.z, dt, far, 1, around);
    BREEDS[this.kind]!.after?.(m, f, dt);
  }
  /** `v`: metres a second ahead. */
  play(act: Foe['act'], long: number, o: { mode?: number; v?: number; each?: (t: number) => void } = {}): this {
    const n = Math.max(1, Math.round(long / D));
    for (let i = 0; i < n; i++) {
      Object.assign(this.f, { act, mode: o.mode ?? this.f.mode, t: i * D, long });
      this.f.x += (o.v ?? 0) * D;
      this.step();
      o.each?.((i * D) / long);
    }
    return this;
  }
  blow(mode: number, each?: (act: string, t: number) => void): this {
    const b = FOES[this.kind].blows[mode]!;
    const v = b.does === 'dash' ? (b.fast ?? 13) : 0;
    this.play('wind', b.wind, { mode, each: (t) => each?.('wind', t) });
    this.play(v ? 'dash' : 'hit', b.hit, { mode, v, each: (t) => each?.('hit', t) });
    return this.play('rest', b.rest, { mode, each: (t) => each?.('rest', t) });
  }
}
const at = (m: readonly number[]): V => [m[3]!, m[7]!, m[11]!];
const apart = (a: V, b: V): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const every = (kind: Kind): Doing[] => {
  const all: Doing[] = [{ what: 'sleep' }];
  const modes = FOES[kind].blows.map((_, i) => i).concat(kind === 'dancer' ? [4, 5] : []);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    all.push({ what: 'stand', t: t * 5 }, { what: 'broken', t }, { what: 'rise', t });
    for (const fast of [0, 0.6, 1, 1.5, 2]) all.push({ what: 'walk', step: t, fast });
    for (const mode of modes) all.push({ what: 'wind', t, mode }, { what: 'hit', t, mode });
  }
  return all;
};

describe('lancer, drowned, censer, dancer, ringer: how they move', () => {
  it.each(ALL)('%s: every pose can be worked out', (kind) => {
    for (const d of every(kind)) for (const [name, m] of Object.entries(solve(kind, poseOf(kind, d), {}))) for (const v of m!) expect(Number.isFinite(v), `${name}, ${JSON.stringify(d)}`).toBe(true);
  });

  it.each(ALL)('%s: a blow begins where the drawing back has ended', (kind) => {
    const h = FOES[kind].h;
    FOES[kind].blows.forEach((_, mode) => {
      const [a, b] = [solve(kind, poseOf(kind, { what: 'wind', t: 1, mode }), {}), solve(kind, poseOf(kind, { what: 'hit', t: 0, mode }), {})];
      for (const j of ['hand_r', 'hand_l', 'head', 'foot_r', 'foot_l', 'hips'] as const) expect(apart(at(a[j]!), at(b[j]!)) / h, `${mode} ${j}`).toBeLessThan(0.05);
    });
  });

  it.each(ALL)('%s: nothing of it jumps from one picture to the next', (kind) => {
    FOES[kind].blows.forEach((_, mode) => {
      const a = new Actor(kind).play('walk', 0.7);
      const before = new Map<string, V>();
      let worst = 0;
      let where = '';
      const look = (act: string, t: number): void => {
        for (const j of ['hips', 'chest', 'head', 'hand_r', 'hand_l', 'foot_r', 'foot_l'] as const) {
          const now = at(a.m.joints[j]!);
          const was = before.get(j);
          const v = was ? (apart(now, was) * 60) / FOES[kind].h : 0;
          if (v > worst) [worst, where] = [v, `${j} in ${act} at ${t.toFixed(2)}`];
          before.set(j, now);
        }
      };
      a.blow(mode, look).play('walk', 0.7, { each: (t) => look('walk', t) });
      // Heights of its own body in a second. The dancer turns twice in half a second.
      expect(worst, `${mode}: ${where}`).toBeLessThan(kind === 'dancer' ? 24 : 16);
    });
  });

  it.each(ALL)('%s: it goes on far away, asleep and with no time at all', (kind) => {
    const a = new Actor(kind);
    a.step(true, 0);
    for (let i = 0; i < 40; i++) {
      Object.assign(a.f, { act: 'walk', t: i * D, x: i * 0.03 });
      a.step(true);
    }
    // Set down elsewhere: what hangs does not fly after it across the land.
    a.f.x = 60;
    a.step(true);
    a.play('sleep', 0.3).play('rise', 0.5);
    for (const [name, m] of Object.entries(a.m.joints)) for (const v of m!) expect(Number.isFinite(v) && Math.abs(v) < 6, name).toBe(true);
  });
});

describe('hands stay on what they hold', () => {
  /** How far from the middle of the fist the line of the shaft is, and where along it. */
  const fist = (hand: readonly number[], weapon: readonly number[]): { off: number; along: number } => {
    const p = spotOf(hand as number[], 0, -0.03, -0.047);
    const w = at(weapon);
    const l = Math.hypot(weapon[1]!, weapon[5]!, weapon[9]!);
    const u: V = [weapon[1]! / l, weapon[5]! / l, weapon[9]! / l];
    const d: V = [p[0] - w[0], p[1] - w[1], p[2] - w[2]];
    const along = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
    return { off: Math.hypot(d[0] - u[0] * along, d[1] - u[1] * along, d[2] - u[2] * along) / l, along: along / l };
  };
  it.each(['lancer', 'dancer', 'ringer'] as const)('%s: the right hand, through everything', (kind) => {
    const a = new Actor(kind).play('walk', 0.8, { v: FOES[kind].speed });
    const look = (): void => {
      const q = fist(a.m.joints.hand_r!, a.m.joints.weapon!);
      expect(q.off).toBeLessThan(0.03);
      expect(Math.abs(q.along)).toBeLessThan(0.05);
    };
    look();
    FOES[kind].blows.forEach((_, mode) => a.blow(mode, look));
  });

  it('dancer: the left hand has a sickle of its own', () => {
    const a = new Actor('dancer').play('walk', 0.8, { v: 5 });
    const look = (): void => {
      const q = fist(a.m.joints.hand_l!, a.m.joints.bow!);
      expect(q.off).toBeLessThan(0.01);
      expect(Math.abs(q.along)).toBeLessThan(0.01);
    };
    look();
    FOES.dancer.blows.forEach((_, mode) => a.blow(mode, look));
  });

  it('dancer: the second cut is done by the other hand, and an evasion to the other side is the same in a mirror', () => {
    const a = new Actor('dancer').play('walk', 0.6);
    const ways: number[][] = [];
    for (let k = 0; k < 2; k++) {
      const way = [0, 0];
      const was: (V | undefined)[] = [];
      const b = FOES.dancer.blows[0]!;
      a.play('wind', k ? 0.24 : b.wind, { mode: 0 }).play('hit', b.hit, {
        mode: 0,
        each: () =>
          (['weapon', 'bow'] as const).forEach((j, i) => {
            const now = spotOf(a.m.joints[j]!, 0, 0, 0.5);
            if (was[i]) way[i] = way[i]! + apart(now, was[i]!);
            was[i] = now;
          }),
      });
      ways.push(way);
    }
    expect(ways[0]![0]).toBeGreaterThan(ways[0]![1]! * 1.3);
    expect(ways[1]![1]).toBeGreaterThan(ways[1]![0]! * 1.3);
    const p = poseOf('dancer', { what: 'hit', t: 0.4, mode: 3 });
    expect(mirrored(mirrored(mirrored(p)))).toEqual(mirrored(p));
    expect(poseOf('dancer', { what: 'hit', t: 0.4, mode: 5 })).toEqual(mirrored(p));
  });

  it('lancer: the shield is at the left hand and upright, and sinks when the arm is numb', () => {
    const a = new Actor('lancer').play('walk', 1, { v: 2 });
    const { grown } = a.m.frame;
    const up = (): number => a.m.joints.off![5]! / grown;
    expect(apart(at(a.m.joints.off!), at(a.m.joints.hand_l!))).toBeLessThan(0.3);
    expect(up()).toBeGreaterThan(0.95);
    Object.assign(a.f, { guard: -3 });
    a.play('walk', 1);
    expect(up()).toBeLessThan(0.9);
    expect(apart(at(a.m.joints.off!), at(a.m.joints.hand_l!))).toBeLessThan(0.6);
    Object.assign(a.f, { guard: 1 });
    a.play('walk', 1.4);
    expect(up()).toBeGreaterThan(0.95);
  });

  it('ringer: both hands are on the log when he walks and when he swings it', () => {
    const a = new Actor('ringer').play('walk', 1, { v: 2 });
    const look = (): number => fist(a.m.joints.hand_l!, a.m.joints.weapon!).off;
    expect(look()).toBeLessThan(0.06);
    const seen: number[] = [];
    a.blow(0, () => seen.push(look()));
    // Only while he changes his hold may the left one be off it.
    expect(seen.filter((v) => v < 0.08).length / seen.length).toBeGreaterThan(0.8);
  });
});

describe('what hangs', () => {
  it('a rope keeps its length, stays above the ground and comes to rest under the hand', () => {
    const r = new Rope([0.3, 0.3, 0.3, 0.6]);
    let long = 0;
    for (let i = 0; i < 600; i++) {
      const x = i < 200 ? Math.sin(i * 0.11) * 0.8 : 0;
      r.step(D, [x, 1.1, 0], { floor: 0, thick: 0.05 });
      for (let k = 0; k < 4; k++) long = Math.max(long, apart(r.point(k), r.point(k + 1)) / [0.3, 0.3, 0.3, 0.6][k]!);
      for (let k = 0; k < 5; k++) expect(r.point(k)[1]).toBeGreaterThan(-1e-6);
    }
    expect(long).toBeLessThan(1.12);
    expect(r.speed()).toBeLessThan(0.05);
    // As good at thirty pictures a second as at a hundred and twenty.
    const [a, b] = [30, 120].map((n) => {
      const q = new Rope([0.3, 0.3, 0.6]);
      for (let i = 0; i < n * 2; i++) q.step(1 / n, [Math.sin((i / n) * 3) * 0.5, 2, 0]);
      return q.point(3);
    });
    expect(apart(a!, b!)).toBeLessThan(0.12);
  });

  it('drowned: the anchor is dragged behind him, hidden while it flies, and lies before him when it is back', () => {
    const a = new Actor('drowned').play('walk', 2.5, { v: FOES.drowned.speed });
    const { grown } = a.m.frame;
    const ring = (): V => at(a.m.joints.t5!);
    // The space of the figure: z is ahead.
    expect(ring()[2]).toBeLessThan(-0.6);
    expect(ring()[1]).toBeLessThan(0.5);
    expect(apart(at(a.m.joints.t1!), at(a.m.joints.hand_r!))).toBeLessThan(0.14 * grown);
    let hidden = 0;
    let shown = 0;
    let far = 0;
    a.blow(1, (act) => {
      const size = Math.hypot(a.m.joints.t5![0]!, a.m.joints.t5![4]!, a.m.joints.t5![8]!);
      if (act === 'hit') hidden = Math.max(hidden, size);
      else shown = Math.max(shown, size);
      if (act === 'wind') far = Math.max(far, Math.hypot(ring()[0], ring()[2]));
    });
    expect(hidden).toBeLessThan(0.001);
    expect(shown).toBeCloseTo(grown, 3);
    // Swung round over his head it goes out as far as the chain lets it.
    expect(far).toBeGreaterThan(1.1);
    let low = 9;
    a.blow(0, (_, __) => (low = Math.min(low, ...(['t2', 't3', 't4', 't5'] as const).map((j) => at(a.m.joints[j]!)[1]))));
    expect(low).toBeGreaterThan(-0.01);
  });

  it('censer: the vessel hangs, swings while it glides, and goes round when it strikes', () => {
    const a = new Actor('censer').play('walk', 0.4);
    a.play('walk', 3);
    const still = vesselOf(a.m)!;
    expect(still[1]).toBeGreaterThan(0.15);
    expect(still[1]).toBeLessThan(at(a.m.joints.hand_r!)[1]);
    const zs: number[] = [];
    a.play('walk', 3, { v: FOES.censer.speed, each: () => zs.push(at(a.m.joints.t3!)[2]) });
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(0.12);
    let far = 0;
    a.blow(1, (act) => {
      if (act !== 'hit') return;
      const [x, , z] = vesselOf(a.m)!;
      far = Math.max(far, Math.hypot(x - a.f.x, z - a.f.z));
    });
    expect(far).toBeGreaterThan(1);
    a.play('walk', 2.5);
    expect(vesselOf(a.m)![1]).toBeLessThan(at(a.m.joints.hand_r!)[1] - 0.4);
  });

  it('ringer: the bell swings after his steps, is struck three times, and never goes through his back', () => {
    const a = new Actor('ringer').play('walk', 1);
    /** The middle of its mouth, from his chest, metres of the model: x to his left, y behind him. */
    const mouth = (): V => {
      const [c, h] = [a.m.joints.chest!, a.m.joints.heart!];
      const p = spotOf(h, 0, 0, -0.76);
      const d = [p[0] - c[3]!, p[1] - c[7]!, p[2] - c[11]!];
      const g = a.m.frame.grown ** 2;
      const on = (k: number): number => (d[0]! * c[k]! + d[1]! * c[4 + k]! + d[2]! * c[8 + k]!) / g;
      return [on(0), -on(2), on(1)];
    };
    const ys: number[] = [];
    a.play('walk', 3, { v: FOES.ringer.speed, each: () => ys.push(mouth()[1]) });
    expect(Math.min(...ys)).toBeGreaterThan(0.45);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.02);
    /** How it hangs from his chest: to his left it is above 0. */
    const lean = (): number => {
      const [c, h] = [a.m.joints.chest!, a.m.joints.heart!];
      return -(h[1]! * c[0]! + h[5]! * c[4]! + h[9]! * c[8]!) / a.m.frame.grown ** 2;
    };
    let was = lean();
    let quick = 0;
    const strokes: number[] = [];
    a.blow(1, (act, t) => {
      const v = (lean() - was) / D;
      if (act === 'hit' && v - quick > 0.5) strokes.push(t);
      [was, quick] = [lean(), v];
      expect(mouth()[1]).toBeGreaterThan(0.45);
    });
    expect(strokes, strokes.join()).toHaveLength(3);
    strokes.forEach((t, i) => expect(Math.abs(t - [0, 0.4, 0.8][i]!)).toBeLessThan(0.03));
  });
});

/** Every corner of a model, where it is when the joints stand like this. */
function* corners(kind: Kind, joints: Solved, fine = 0): Generator<[Joint, V]> {
  const m = body(kind);
  const g = m.lods[fine]!;
  const [p, n, j] = [g.getAttribute('position'), g.getAttribute('aN').array, g.getAttribute('aJ').array];
  const [a, b]: [V, V] = [[0, 0, 0], [0, 0, 0]];
  const up: Partial<Record<Joint, Joint>> = { cloak1: 'cloak', cloak2: 'cloak', cloak3: 'cloak', robe_r: 'robe', robe_l: 'robe', hem_r: 'robe', hem_l: 'robe', tab1: 'tab', tail1: 'tail' };
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) * m.scale, p.getY(i) * m.scale, p.getZ(i) * m.scale];
    const one = m.joints[n[i * 4 + 3]!]!;
    const two = m.joints[j[i * 4]!]!;
    const k = j[i * 4 + 1]! / 31;
    const of = (q: Joint): number[] | undefined => joints[q] ?? joints[up[q] ?? q];
    const A = of(one);
    if (!A) continue;
    point(A, x, y, z, a);
    const B = k > 0 ? of(two) : undefined;
    if (B) {
      point(B, x, y, z, b);
      for (let q = 0; q < 3; q++) a[q] = a[q]! + (b[q]! - a[q]!) * k;
    }
    yield [one, [a[0], a[1], a[2]]];
  }
}

describe('their bodies', () => {
  it.each(ALL)('%s: its file can be read, in two levels, and is not too heavy', (kind) => {
    const m = body(kind);
    expect(m.lods).toHaveLength(2);
    const faces = m.lods.map((g) => g.index!.count / 3);
    expect(faces[0]).toBeGreaterThan(5000);
    expect(faces[0]).toBeLessThan(9000);
    expect(faces[1]).toBeGreaterThan(1100);
    expect(faces[1]).toBeLessThan(2050);
    const bytes = ['.bin', '-c.webp', '-m.webp', '-n.webp', '-c-s.webp', '-m-s.webp'].reduce((n, e) => n + statSync(`public/vatra/3d/${kind}${e}`).size, 0);
    expect(bytes / 1024).toBeLessThan(kind === 'ringer' ? 1400 : 700);
  });

  it.each(ALL)('%s: every joint of its model is moved by somebody', (kind) => {
    const known = new Set<string>([...JOINTS, ...MORE_JOINTS]);
    const { joints } = new Actor(kind).play('walk', 0.5).m;
    const cloth = new Set(['cloak1', 'cloak2', 'cloak3', 'robe_r', 'robe_l', 'hem_r', 'hem_l', 'tab1', 'tail1', 'tail', 'tab']);
    expect(body(kind).joints.length).toBeLessThanOrEqual(60);
    for (const name of body(kind).joints) {
      expect(known.has(name), name).toBe(true);
      expect(!!joints[name] || cloth.has(name), name).toBe(true);
    }
    // Without this one their cloth would stand still. The net of the drowned sticks to him.
    if (kind !== 'drowned') expect(body(kind).joints).toContain('cloak1');
  });

  it.each(ALL)('%s: it is as high as the rules say, and stands on the ground', (kind) => {
    const a = new Actor(kind).play('walk', 1.5);
    let [top, low] = [0, 9];
    for (const [j, p] of corners(kind, a.m.joints)) {
      // A spear, a sickle and a shield go higher than the head.
      if (!['weapon', 'bow', 'off', 'shaft'].includes(j)) top = Math.max(top, p[1]);
      low = Math.min(low, p[1]);
    }
    const h = FOES[kind].h;
    expect(top / h, `top ${top}`).toBeGreaterThan(0.93);
    expect(top / h, `top ${top}`).toBeLessThan(1.09);
    expect(low, `lowest ${low}`).toBeGreaterThan(-0.12);
    expect(low, `lowest ${low}`).toBeLessThan(0.1);
  });

  it.each(ALL)('%s: from afar it is the same figure', (kind) => {
    const { joints } = new Actor(kind).play('walk', 1).m;
    const [near, far] = [0, 1].map((k) => {
      const box = [9, 9, 9, -9, -9, -9];
      for (const [, p] of corners(kind, joints, k)) for (let q = 0; q < 3; q++) [box[q], box[q + 3]] = [Math.min(box[q]!, p[q]!), Math.max(box[q + 3]!, p[q]!)];
      return box;
    });
    near!.forEach((v, i) => expect(Math.abs(v - far![i]!), `side ${i}`).toBeLessThan(0.14 * FOES[kind].h));
  });
});

describe('the anchor of the drowned while it is in the air', () => {
  const REACH = 9.5;
  const flat = (): number => 0;
  const man = (x: number, more: object = {}): Hero => ({ id: 7, x, y: 0, z: 0.1, r: 0.4, hp: 100, shield: 0, down: 0, gone: false, m: { safe: 0 }, ...more }) as unknown as Hero;
  /** One throw. `each` is told the ring, the joints and who hangs on it. */
  function thrown(heroes: Hero[], told: boolean, each: (t: number, ring: V, joints: Solved, h: Hero | null, a: Actor) => void, before?: (t: number, f: Foe) => void): Actor {
    const a = new Actor('drowned', { met: [] } as Partial<Foe>).play('walk', 1);
    const b = FOES.drowned.blows[1]!;
    a.play('wind', b.wind, { mode: 1 });
    a.play('hit', b.hit, {
      mode: 1,
      each: (t) => {
        before?.(t, a.f);
        const o = flightOf(a.f);
        const h = catches(o, a.f, heroes, REACH, b.half, told);
        const lies = flies(o, a.f, [0, 0, 0], REACH, h && [h.x, h.y, h.z], flat);
        each(t, [...lies.ring], strung(o, lies, [0, 0, 0], t, flat), h, a);
      },
    });
    return a;
  }

  it('is one chain from his fist to the ring, never under the ground, and goes on smoothly', () => {
    let last: V | null = null;
    let most = 0;
    const a = thrown([], true, (t, ring, joints, h, { m }) => {
      expect(h).toBeNull();
      const used = LINKS.map((j) => joints[j]!).filter((q) => Math.hypot(q[1]!, q[5]!, q[9]!) > 0.01);
      expect(used.length).toBeGreaterThan(2);
      let from: V = ring;
      for (const q of used) {
        for (const v of q) expect(Number.isFinite(v)).toBe(true);
        expect(apart(at(q), from), `a gap at ${t}`).toBeLessThan(0.03);
        // Along -z of the piece, .27 of the model.
        from = spotOf(q, 0, 0, -0.27);
        expect(from[1]).toBeGreaterThan(0);
        const size = Math.hypot(q[1]!, q[5]!, q[9]!) / 1.25;
        expect(size, `links stretched at ${t}`).toBeGreaterThan(0.55);
        expect(size, `links stretched at ${t}`).toBeLessThan(1.15);
      }
      expect(apart(from, toWorld(stood(m), spotOf(m.joints.hand_r!, 0, -0.02, -0.07))), `not in his hand at ${t}`).toBeLessThan(0.12);
      // Out in .27 s and back in .18 s: 9 m, and so not more than this in one picture.
      if (last) expect(apart(ring, last), `jumps at ${t}`).toBeLessThan(1.3);
      last = ring;
      most = Math.max(most, ring[0]);
    });
    // The arms are what reaches as far as the rules say.
    expect(most + 0.68).toBeGreaterThan(REACH - 0.6);
    expect(most + 0.68).toBeLessThan(REACH + 0.2);
    // And his own takes over where this one has ended.
    a.play('rest', 2 * D, { mode: 1 });
    expect(apart(toWorld(stood(a.m), at(a.m.joints.t5!)), last!)).toBeLessThan(0.55);
  });

  it('stays with whom it has caught, on the host and with a guest, and lets go of whoever rolled through', () => {
    const when = 5.5 / REACH * OUT;
    const drags = (h: Hero, t: number): void => void (t > when && (h.x = Math.max(2, 5.9 - (t - when) * 9)));
    for (const told of [true, false]) {
      const h = man(5.9);
      let held = 0;
      thrown([h], told, (t, ring, _j, got) => {
        if (got) held++;
        if (t > when + 0.2) {
          expect(got, `told ${told}, ${t}`).toBe(h);
          expect(Math.hypot(ring[0] - h.x, ring[2] - h.z), `told ${told}, ${t}`).toBeLessThan(0.5);
          expect(ring[1]).toBeGreaterThan(0.8);
        }
      }, (t, f) => {
        if (told && t > when && !f.met.length) f.met.push(h.id);
        // A guest hears of it a little later.
        if (!told && t > when + 0.15) h.hp = 80;
        drags(h, t);
      });
      expect(held).toBeGreaterThan(8);
    }
    // Safe while they roll: it is not even slowed down. And if only the host knew that they were safe, it goes on without them.
    let any = 0;
    thrown([man(5.9, { m: { safe: 0.3 } })], false, (_t, _r, _j, got) => void (any += got ? 1 : 0));
    expect(any).toBe(0);
    let end: Hero | null = man(0);
    thrown([man(5.9)], false, (_t, _r, _j, got) => void (end = got));
    expect(end).toBeNull();
    // Beside the lane, and behind him.
    for (const o of [{ z: 2 }, { x: -2 }]) thrown([man(5.9, o)], false, (_t, _r, _j, got) => expect(got).toBeNull());
  });

  it('is a small model with a joint for every piece', () => {
    const raw = gunzipSync(readFileSync('public/vatra/3d/flung.bin'));
    const m = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
    expect([...m.joints].sort()).toEqual([...LINKS, 't5'].sort());
    const kb = ['.bin', '-c.webp', '-m.webp', '-n.webp', '-c-s.webp', '-m-s.webp'].reduce((n, e) => n + statSync(`public/vatra/3d/flung${e}`).size / 1024, 0);
    expect(kb).toBeLessThan(260);
  });
});
