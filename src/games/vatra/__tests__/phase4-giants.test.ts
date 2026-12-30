import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BREEDS } from '../animation/breeds';
import { driveFoe, type Around } from '../animation/drive';
import { Mover } from '../animation/mover';
import { point, type Solved } from '../animation/skeleton';
import { deepOf, FOES } from '../realm/kinds';
import type { Foe } from '../realm/types';
import { unpack, type Model } from '../stage/figures';
import { frameOf, JOINTS, MORE_JOINTS, poseOf, solve, type Doing, type Joint } from '../stage/poses';

/* The ogre, the thorn and the glass: how they move. And the bodies of these three and of the three masters that have new ones. */
const NEW = ['ogre', 'thorn', 'glass'] as const;
const MASTERS = ['colossus', 'grove', 'herald'] as const;
const ALL = [...NEW, ...MASTERS] as const;
type Kind = (typeof ALL)[number];
type V = [number, number, number];

const files = new Map<Kind, Model>();
function body(kind: Kind): Model {
  let m = files.get(kind);
  if (!m) {
    const raw = gunzipSync(readFileSync(`public/vatra/3d/${kind}.bin`));
    files.set(kind, (m = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)));
  }
  return m;
}
/** Every corner of the finer model, where it is when the joints stand like this. */
function* corners(kind: Kind, joints: Solved, fine = 0): Generator<[Joint, V]> {
  const m = body(kind);
  const g = m.lods[fine]!;
  const [p, n, j] = [g.getAttribute('position'), g.getAttribute('aN').array, g.getAttribute('aJ').array];
  const [a, b]: [V, V] = [[0, 0, 0], [0, 0, 0]];
  const up: Partial<Record<Joint, Joint>> = { cloak1: 'cloak', cloak2: 'cloak', cloak3: 'cloak', robe_r: 'robe', robe_l: 'robe', hem_r: 'robe', hem_l: 'robe' };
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
const stand = (kind: Kind): Solved => solve(kind, poseOf(kind, { what: 'stand', t: 0 }), {});
const foe = (kind: Kind, more: Partial<Foe> = {}): Foe =>
  ({ id: 3, kind, x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, r: FOES[kind].r, h: FOES[kind].h, mass: FOES[kind].mass, grounded: true, thrown: 0, stun: 0, yaw: 0, act: 'walk', t: 0, long: 1, mode: 0, target: 1, hold: 0, broken: 0, side: 1, speed: FOES[kind].speed, ail: {}, tx: 0, ty: 0, tz: 0, ...more }) as unknown as Foe;
const around: Around = { under: () => 0, above: 1, eyes: () => false } as unknown as Around;

const every = (kind: Kind): Doing[] => {
  const all: Doing[] = [{ what: 'sleep' }];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    all.push({ what: 'stand', t }, { what: 'broken', t }, { what: 'rise', t });
    for (const fast of [0, 0.6, 1, 1.7, 2]) all.push({ what: 'walk', step: t, fast });
    FOES[kind].blows.forEach((_, mode) => all.push({ what: 'wind', t, mode }, { what: 'hit', t, mode }));
  }
  return all;
};
const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[3]! - b[3]!, a[7]! - b[7]!, a[11]! - b[11]!);
/** One of them goes through a blow, sixty pictures a second. */
function* blow(kind: Kind, mode: number, dt = 1 / 60): Generator<{ act: string; t: number; m: Mover; f: Foe }> {
  const f = foe(kind);
  const m = new Mover(kind, frameOf(kind), 3);
  const b = FOES[kind].blows[mode]!;
  for (const [act, long] of [['walk', 0.7], ['wind', b.wind], ['hit', b.hit], ['rest', b.rest], ['walk', 0.7]] as const) {
    const n = Math.round(long / dt);
    for (let i = 0; i < n; i++) {
      Object.assign(f, { act, mode, t: i * dt, long });
      driveFoe(m, f, 0, 0, 0, dt, false, 1, around);
      BREEDS[f.kind]?.after?.(m, f, dt);
      yield { act, t: (i * dt) / long, m, f };
    }
  }
}

describe('ogre, thorn, glass: how they move', () => {
  it.each(ALL)('%s: every pose of it can be worked out', (kind) => {
    for (const d of every(kind)) {
      const j = solve(kind, poseOf(kind, d), {});
      for (const [name, m] of Object.entries(j)) for (const v of m!) expect(Number.isFinite(v), `${name}, ${JSON.stringify(d)}`).toBe(true);
    }
  });

  it.each(NEW)('%s: a blow begins where the drawing back has ended', (kind) => {
    const h = FOES[kind].h;
    FOES[kind].blows.forEach((_, mode) => {
      const [a, b] = [solve(kind, poseOf(kind, { what: 'wind', t: 1, mode }), {}), solve(kind, poseOf(kind, { what: 'hit', t: 0, mode }), {})];
      for (const j of ['hand_r', 'hand_l', 'head', 'foot_r', 'foot_l', 'hips'] as const) expect(apart(a[j]!, b[j]!) / h, `${kind} ${mode} ${j}`).toBeLessThan(0.04);
    });
  });

  it.each(NEW)('%s: nothing of it jumps from one picture to the next', (kind) => {
    FOES[kind].blows.forEach((_, mode) => {
      const before = new Map<string, number[]>();
      let worst = 0;
      let where = '';
      for (const { act, t, m, f } of blow(kind, mode)) {
        for (const j of ['hips', 'chest', 'head', 'hand_r', 'hand_l', 'foot_r', 'foot_l'] as const) {
          const now = m.joints[j]!;
          const was = before.get(j);
          // The pieces of the glass that is gone are too small to be seen.
          const v = was && deepOf(f) < 0.9 ? (apart(now, was) * 60) / FOES[kind].h : 0;
          if (v > worst) [worst, where] = [v, `${j} in ${act} at ${t.toFixed(2)}`];
          before.set(j, [...now]);
        }
      }
      // Heights of its own body in a second. The fist of a hero is at about nine.
      expect(worst, `${kind} ${mode}: ${where}`).toBeLessThan(kind === 'thorn' ? 24 : 16);
    });
  });

  it.each(NEW)('%s: what it moves after the skeleton does not add up', (kind) => {
    const b = BREEDS[kind]!;
    const f = foe(kind, { act: 'hit', t: 0.1, long: 0.3, mode: 0 });
    const m = new Mover(kind, frameOf(kind), 3);
    const at = (): string => {
      solve(kind, poseOf(kind, { what: 'hit', t: 0.33, mode: 0 }), m.joints);
      b.after!(m, f, 1 / 60);
      return JSON.stringify(m.joints);
    };
    expect(at()).toBe(at());
  });

  it('the ogre has a rock between its hands while it draws back to throw it, and at no other time', () => {
    let high = 0;
    for (const { act, t, m } of blow('ogre', 1)) {
      const o = m.joints.s1!;
      const size = Math.hypot(o[0]!, o[4]!, o[8]!);
      if (act === 'wind' && t > 0.5) {
        expect(size).toBeGreaterThan(1);
        // It is under the origin of its joint, a crumb there.
        const c = [0, 0, 0];
        point(o, 0, -0.03, 0, c);
        for (const j of ['hand_r', 'hand_l'] as const) expect(apart([0, 0, 0, c[0]!, 0, 0, 0, c[1]!, 0, 0, 0, c[2]!], m.joints[j]!), `${j} at ${t}`).toBeLessThan(1.1);
        high = Math.max(high, c[1]!);
      } else if (act !== 'wind') expect(size).toBe(0);
    }
    expect(high).toBeGreaterThan(3.6);
    for (const { m } of blow('ogre', 0)) expect(Math.hypot(...m.joints.s1!)).toBe(0);
  });

  it('the hands of the thorn go into the ground and stay there, and its lash reaches as far as the rules say', () => {
    for (const { act, t, m } of blow('thorn', 1)) if (act === 'hit' && t < 0.9) for (const j of ['hand_r', 'hand_l'] as const) expect(m.joints[j]![7], `${j} at ${t}`).toBeLessThan(0.25);
    let far = 0;
    for (const { act, m } of blow('thorn', 0)) if (act === 'hit') far = Math.max(far, Math.hypot(m.joints.hand_r![3]!, m.joints.hand_r![11]!));
    expect(far).toBeGreaterThan(1.7);
    expect(far).toBeLessThan(3.4);
  });

  it('the glass folds into its own light before it is gone, and unfolds where it comes back', () => {
    const wide = (m: Mover): number => Math.max(...(['hand_r', 'hand_l', 'foot_r', 'foot_l', 'head'] as const).map((j) => apart(m.joints[j]!, m.joints.chest!)));
    const seen: [string, number, number][] = [];
    for (const { act, m, f } of blow('glass', 1)) seen.push([act, deepOf(f), wide(m)]);
    const gone = seen.filter(([, d]) => d > 0.97).map(([, , w]) => w);
    expect(gone.length).toBeGreaterThan(0);
    expect(Math.max(...gone)).toBeLessThan(0.35);
    expect(seen.at(-1)![2]).toBeGreaterThan(0.6);
  });
});

describe('the new bodies', () => {
  it.each(ALL)('%s: its file can be read, in two levels, and is not too heavy', (kind) => {
    const m = body(kind);
    expect(m.lods).toHaveLength(2);
    const faces = m.lods.map((g) => g.index!.count / 3);
    const large = kind !== 'thorn' && kind !== 'glass';
    expect(faces[0]).toBeGreaterThan(4500);
    expect(faces[0]).toBeLessThan(large ? 19000 : 9500);
    expect(faces[1]).toBeLessThan(large ? 4000 : 2300);
    const bytes = ['.bin', '-c.webp', '-m.webp', '-n.webp', '-c-s.webp'].reduce((n, e) => n + statSync(`public/vatra/3d/${kind}${e}`).size, 0);
    expect(bytes / 1024).toBeLessThan(large ? 1400 : 700);
  });

  it.each(ALL)('%s: every joint of its model is moved by somebody', (kind) => {
    const known = new Set<string>([...JOINTS, ...MORE_JOINTS]);
    const j = stand(kind);
    const cloth = new Set(['cloak1', 'cloak2', 'cloak3', 'robe_r', 'robe_l', 'hem_r', 'hem_l']);
    const own = new Set(kind === 'ogre' ? ['s1'] : []);
    expect(body(kind).joints.length).toBeLessThanOrEqual(60);
    for (const name of body(kind).joints) {
      expect(known.has(name), name).toBe(true);
      expect(!!j[name] || cloth.has(name) || own.has(name), name).toBe(true);
    }
  });

  it.each(['herald', 'grove'] as const)('%s keeps what the cloth and the hands need', (kind) => {
    const has = new Set(body(kind).joints);
    for (const j of ['cloak', 'cloak1', 'cloak2', 'cloak3', 'robe', ...(kind === 'herald' ? (['weapon'] as const) : [])] as const) expect(has.has(j), j).toBe(true);
  });

  it.each(ALL)('%s: it is as high as the rules say, and stands on the ground', (kind) => {
    const h = FOES[kind].h;
    // Antlers, coral, columns of stone and what it holds go higher than the head.
    const ends: Partial<Record<Kind, readonly Joint[]>> = { colossus: ['chest', 'pad_r', 'pad_l'], grove: ['pad_l'], herald: ['weapon'], glass: ['chest'] };
    let [top, low] = [0, 9];
    for (const [j, p] of corners(kind, stand(kind))) {
      if (!ends[kind]?.includes(j)) top = Math.max(top, p[1]);
      low = Math.min(low, p[1]);
    }
    expect(top / h, `top ${top}`).toBeGreaterThan(0.86);
    expect(top / h, `top ${top}`).toBeLessThan(kind === 'grove' || kind === 'herald' ? 1.36 : 1.14);
    expect(low, `lowest ${low}`).toBeGreaterThan(-0.12);
    expect(low, `lowest ${low}`).toBeLessThan(0.14);
  });

  it.each(ALL)('%s: from afar it is the same figure', (kind) => {
    const box = (fine: number): number[] => {
      const b = [9, 9, 9, -9, -9, -9];
      for (const [, p] of corners(kind, stand(kind), fine)) for (let q = 0; q < 3; q++) [b[q], b[q + 3]] = [Math.min(b[q]!, p[q]!), Math.max(b[q + 3]!, p[q]!)];
      return b;
    };
    const [a, b] = [box(0), box(1)];
    a.forEach((v, i) => expect(Math.abs(v - b[i]!) / FOES[kind].h, `side ${i}`).toBeLessThan(0.09));
  });
});
