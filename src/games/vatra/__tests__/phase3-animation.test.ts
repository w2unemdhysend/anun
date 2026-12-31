import { describe, expect, it } from 'vitest';
import { Chain, WOOL } from '../animation/chains';
import { Cloth } from '../animation/cloth';
import { driveFoe, driveHero, type Around } from '../animation/drive';
import { libraryOf } from '../animation/library';
import { Mixer, QUICKEST, SLOWEST, STOP, Stop } from '../animation/mixer';
import { ACT, MOVE, Mover } from '../animation/mover';
import { LONG, row } from '../animation/pack';
import { Spring, Turn } from '../animation/springs';
import { CLASSES, PLANS, type ClassId } from '../player/classes';
import { moves, ROLL, type Slot } from '../player/moves';
import type { Foe, Hero } from '../realm/types';
import { FOES } from '../realm/kinds';
import { Cast } from '../stage/cast';
import { hueOf, REST, SOFT, Struck, tinted } from '../stage/blows';
import { PATHS, type PathId } from '../classes/paths';
import { HUE } from '../stage/signs';
import { LED, lookOf } from '../stage/wear';
import { frameOf, JOINTS, poseOf, solve, type Joint } from '../stage/poses';
import type { Realm } from '../realm/realm';
import { haven } from '../hideout/haven';

const FRAMES: readonly (() => number)[] = [() => 1 / 30, () => 1 / 60, () => 1 / 144, (() => {
  let i = 0;
  const uneven = [0.004, 0.031, 0.016, 0.009, 0.05, 0.012];
  return () => uneven[i++ % uneven.length]!;
})()];
const flat: Around = { under: () => 0, above: 0, eyes: () => false };

/** Somebody who only has what the picture reads. */
const hero = (cls: ClassId): Hero => ({ id: 0, cls, x: 0, y: 0, z: 0, yaw: 0, aim: { x: 8, y: 1.4, z: 0 }, m: moves(), hold: 0, down: 0, stun: 0, thrown: 0, grounded: true, vx: 0, vy: 0, vz: 0, swing: 0, path: null }) as unknown as Hero;
const foe = (kind: Exclude<Foe['kind'], 'dummy'>, id = 3): Foe => ({ id, kind, x: 0, y: 0, z: 0, yaw: 0, act: 'walk', t: 0, long: 1, mode: 0, target: 0, hold: 0, stun: 0, thrown: 0, broken: 0, grounded: true, vx: 0, vy: 0, vz: 0, h: FOES[kind].h, mass: FOES[kind].mass }) as unknown as Foe;

/** Lets a hero do something for a while. */
type Script = (h: Hero, t: number, dt: number) => void;
const acts = (slot: Slot): Script => (h, t) => {
  const long = PLANS[h.cls][slot].long;
  h.m.act = { slot, t: t % long, long, done: false };
};
const DOES: Record<string, Script> = {
  stand: () => undefined,
  run: (h, _, dt) => void (h.x += PLANS[h.cls].speed * dt),
  back: (h, _, dt) => void (h.x -= PLANS[h.cls].speed * dt),
  side: (h, _, dt) => void (h.z += PLANS[h.cls].speed * dt),
  primary: acts('primary'), heavy: acts('heavy'), special: acts('special'),
  roll: (h, t, dt) => {
    Object.assign(h.m, { roll: Math.max(0.001, ROLL - (t % ROLL)), dx: 1, dz: 0 });
    h.x += 10 * dt;
  },
  air: (h, t) => Object.assign(h, { grounded: false, vy: 6 - 20 * (t % 0.5), y: Math.max(0.05, 6 * (t % 0.5) - 10 * (t % 0.5) ** 2) }),
  down: (h, t) => void (h.down = t + 0.01),
};
const still = (h: Hero): void => void Object.assign(h, { down: 0, grounded: true, vy: 0, y: 0, m: { ...h.m, act: null, roll: 0 } });
/** How fast something moves: against the ground, or against the body it belongs to, whichever is less. */
const pace = (q: readonly number[], w: readonly number[], m: readonly number[], n: readonly number[], dt: number): number =>
  Math.min(Math.hypot(q[0]! - w[0]!, q[1]! - w[1]!, q[2]! - w[2]!), Math.hypot(q[0]! - w[0]! - m[0]! + n[0]!, q[1]! - w[1]! - m[1]! + n[1]!, q[2]! - w[2]! - m[2]! + n[2]!)) / dt;
const place = (m: Mover, j: Joint, up = 0, on = 0): [number, number, number] => {
  const o = [...m.joints[j]!];
  for (const r of [3, 7, 11]) o[r] = o[r]! + o[r - 2]! * up + o[r - 1]! * on;
  const [c, s] = [Math.cos(Math.PI / 2 - m.yaw.x), Math.sin(Math.PI / 2 - m.yaw.x)];
  return [m.x + c * o[3]! + s * o[11]!, m.high.x + o[7]!, m.z - s * o[3]! + c * o[11]!];
};

describe('springs', () => {
  it('get there without swinging past, whatever the frames are', () => {
    for (const frame of FRAMES) {
      const s = new Spring(0);
      let t = 0;
      while (t < 1.2) {
        const dt = frame();
        t += dt;
        const was = s.x;
        s.step(1, 12, dt);
        expect(s.x).toBeGreaterThanOrEqual(was);
        expect(s.x).toBeLessThanOrEqual(1);
      }
      expect(s.x).toBeGreaterThan(0.999);
    }
  });
  it('are at the same place after one long step as after many short ones', () => {
    const [a, b] = [new Spring(0), new Spring(0)];
    a.kick(3);
    b.kick(3);
    a.step(1, 9, 0.2);
    for (let i = 0; i < 50; i++) b.step(1, 9, 0.004);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.v).toBeCloseTo(b.v, 6);
  });
  it('turn the short way round', () => {
    const t = new Turn(3);
    for (let i = 0; i < 40; i++) {
      t.step(-3, 20, 1 / 60);
      expect(Math.abs(t.x)).toBeGreaterThan(2.99);
    }
    expect(t.x).toBeCloseTo(-3, 2);
  });
});

describe('the mixer', () => {
  it('has weights that are 1 together, and crosses in 0.12 to 0.22 seconds', () => {
    for (const span of [0.01, 0.12, 0.17, 0.9]) {
      const m = new Mixer();
      const [a, b] = [row(), row().fill(1)];
      m.step(1, a, 1 / 240);
      let t = 0;
      do {
        m.step(2, b, 1 / 240, span);
        t += 1 / 240;
        expect(m.weight + m.rest).toBeCloseTo(1, 9);
        expect(m.weight).toBeGreaterThanOrEqual(0);
      } while (m.weight < 1);
      expect(t).toBeGreaterThanOrEqual(QUICKEST - 1e-6);
      expect(t).toBeLessThanOrEqual(SLOWEST + 1 / 120);
      expect(m.now[0]).toBe(1);
    }
  });
  it('does not jump when it is interrupted twice in a row', () => {
    const m = new Mixer();
    const poses = [0, 1, -1, 2].map((v) => row().fill(v));
    let was = 0;
    for (let i = 0; i < 60; i++) {
      const n = i < 10 ? 0 : i < 13 ? 1 : i < 16 ? 2 : 3;
      m.step(n, poses[n]!, 1 / 60, 0.15);
      expect(Math.abs(m.now[8]! - was)).toBeLessThan(0.55);
      was = m.now[8]!;
    }
    expect(was).toBe(2);
  });
});

describe('hitstop', () => {
  it('holds the picture for 30 to 40 milliseconds and catches up', () => {
    expect(STOP).toBeGreaterThanOrEqual(0.03);
    expect(STOP).toBeLessThanOrEqual(0.04);
    for (const frame of FRAMES) {
      const s = new Stop();
      s.hit();
      let [world, body, held] = [0, 0, 0];
      for (let i = 0; i < 60; i++) {
        const dt = frame();
        const t = s.step(dt);
        world += dt;
        body += t;
        held = Math.max(held, world - body);
        expect(t).toBeGreaterThanOrEqual(0);
      }
      expect(held).toBeGreaterThan(0.029);
      expect(held).toBeLessThan(0.0401);
      expect(body).toBeCloseTo(world, 6);
    }
  });
  it('never touches the rules', () => {
    const h = hero('warrior');
    const m = new Mover('warrior', frameOf('warrior'), 0);
    acts('heavy')(h, 0.2, 0);
    m.stop.hit();
    const was = JSON.stringify(h);
    for (let i = 0; i < 6; i++) driveHero(m, h, h.x, h.y, h.z, 1 / 60, flat);
    expect(JSON.stringify(h)).toBe(was);
  });
});

describe('heroes', () => {
  /** Hands and feet of a man who strikes as hard as he can move about as fast as that. Metres a second, against the world. */
  // The left hand of the cleric, thrown into a roll from walking backwards, has 34 to 44, depending on where in a step the roll begins.
  const FASTEST = 45;
  const watched: Joint[] = ['hips', 'chest', 'head', 'hand_r', 'hand_l', 'foot_r', 'foot_l', 'fore_r', 'shin_r'];
  it.each(CLASSES)('%s goes from everything to everything without a jump', (cls) => {
    let [worst, where] = [0, ''];
    for (const [a, first] of Object.entries(DOES))
      for (const [b, second] of Object.entries(DOES))
        for (const dt of [1 / 60, 1 / 144]) {
          // To fall while one falls is no change.
          if (a === b && (a === 'air' || a === 'down')) continue;
          const h = hero(cls);
          const m = new Mover(cls, frameOf(cls), 1);
          let last: [number, number, number][] | null = null;
          let root = [0, 0, 0];
          const go = (what: Script, long: number, watch: boolean): void => {
            still(h);
            if (what === DOES.primary || what === DOES.heavy) h.swing++;
            for (let t = 0; t < long; t += dt) {
              what(h, t, dt);
              driveHero(m, h, h.x, h.y, h.z, dt, flat);
              const now = watched.map((j) => place(m, j));
              if (watch && last)
                now.forEach((q, i) => {
                  const v = pace(q, last![i]!, [m.x, m.high.x, m.z], root, dt);
                  if (v > worst) [worst, where] = [v, `${a} > ${b}: ${watched[i]} after ${t.toFixed(3)} at ${Math.round(1 / dt)}`];
                });
              last = now;
              root = [m.x, m.high.x, m.z];
            }
          };
          go(first, 0.31, false);
          go(second, 0.3, true);
        }
    expect(worst, where).toBeLessThan(FASTEST);
  });
  it('keep their feet where they stand', () => {
    for (const cls of CLASSES)
      for (const what of ['run', 'back', 'side'] as const) {
        const h = hero(cls);
        const m = new Mover(cls, frameOf(cls), 1);
        const dt = 1 / 60;
        let [low, slid, stood] = [9, 0, 0];
        let last: [number, number, number][] = [];
        for (let i = 0; i < 180; i++) {
          DOES[what]!(h, i * dt, dt);
          driveHero(m, h, h.x, h.y, h.z, dt, flat);
          // A foot rolls over its ball: that is what has to stay, while the heel goes up.
          const now = [place(m, 'foot_r', -0.085, 0.125), place(m, 'foot_l', -0.085, 0.125)];
          low = Math.min(low, place(m, 'foot_r')[1], place(m, 'foot_l')[1]);
          if (i > 60)
            now.forEach((q, n) => {
              if (m.feet.feet[n as 0 | 1].air || !last[n]) return;
              stood++;
              slid = Math.max(slid, Math.hypot(q[0] - last[n]![0], q[2] - last[n]![2]) / dt);
            });
          last = now;
        }
        // The joint is the ankle, nine centimetres over the sole.
        expect(low, `${cls} ${what}`).toBeGreaterThan(0.05);
        expect(stood).toBeGreaterThan(40);
        expect(slid, `${cls} ${what} slides`).toBeLessThan(1.3);
      }
  });
  it('roll out of a blow at once', () => {
    const h = hero('warrior');
    const m = new Mover('warrior', frameOf('warrior'), 1);
    for (let i = 0; i < 14; i++) {
      acts('special')(h, i / 60, 0);
      driveHero(m, h, 0, 0, 0, 1 / 60, flat);
    }
    expect(m.mix.state).toBeGreaterThanOrEqual(ACT);
    m.stop.hit();
    still(h);
    DOES.roll!(h, 0.01, 1 / 60);
    driveHero(m, h, h.x, 0, 0, 1 / 60, flat);
    expect(m.mix.state).toBeLessThan(ACT);
    expect(m.mix.state).not.toBe(MOVE);
    expect(m.stop.on).toBe(false);
  });
  it('do not sink into the ground in a roll', () => {
    for (const cls of CLASSES) {
      const m = new Mover(cls, frameOf(cls), 1);
      const p = row();
      for (let i = 0; i <= 40; i++) {
        libraryOf(cls).roll(p, i / 40);
        const s = m.solve(p);
        for (const j of ['head', 'chest', 'hips', 'hand_r', 'hand_l', 'foot_r', 'foot_l'] as const) expect(s[j]![7]!, `${cls} ${j} at ${i / 40}`).toBeGreaterThan(0.02);
      }
    }
  });
});

describe('the dead', () => {
  it.each(Object.keys(FOES).filter((k) => k !== 'dummy') as Exclude<Foe['kind'], 'dummy'>[])('%s moves without a jump', (kind) => {
    const f = foe(kind);
    const m = new Mover(kind, frameOf(kind), f.id);
    const dt = 1 / 60;
    const size = frameOf(kind).grown;
    let last: [number, number, number][] | null = null;
    let [worst, where] = [0, ''];
    const watched: Joint[] = ['hips', 'chest', 'head', 'hand_r', 'hand_l'];
    const go = (what: string, long: number, set: (t: number) => void): void => {
      for (let t = 0; t < long; t += dt) {
        set(t);
        driveFoe(m, f, f.x, f.y, f.z, dt, false, 1, flat);
        const now = watched.map((j) => place(m, j));
        if (last)
          now.forEach((q, i) => {
            const v = Math.hypot(q[0] - last![i]![0], q[1] - last![i]![1], q[2] - last![i]![2]) / dt / size;
            if (v > worst) [worst, where] = [v, `${what}: ${watched[i]} after ${t.toFixed(3)}`];
          });
        last = now;
        for (const o of Object.values(m.joints)) for (const n of o) expect(Number.isFinite(n)).toBe(true);
      }
    };
    go('stand', 0.5, () => undefined);
    go('walk', 0.8, () => void (f.x += FOES[kind].speed * dt));
    for (let mode = 0; mode < FOES[kind].blows.length; mode++) {
      const b = FOES[kind].blows[mode]!;
      go(`wind ${mode}`, b.wind, (t) => Object.assign(f, { act: 'wind', mode, t, long: b.wind }));
      go(`hit ${mode}`, b.hit, (t) => Object.assign(f, { act: 'hit', mode, t, long: b.hit }));
      go('rest', 0.3, (t) => Object.assign(f, { act: 'rest', t, long: 1 }));
    }
    go('reel', 0.2, () => Object.assign(f, { act: 'walk', thrown: 0.3 }));
    go('walk', 0.3, () => Object.assign(f, { thrown: 0 }));
    expect(worst, where).toBeLessThan(32);
  });
});

describe('cloth', () => {
  it('keeps its length and comes to rest', () => {
    for (const frame of FRAMES) {
      const c = new Chain(5, 0.3, WOOL);
      for (let i = 0; i < 640; i++) c.step(frame(), i < 60 ? i * 0.08 : 4.8, 1.5, 0, 0, -1, 0, 0, 0, 0);
      for (let i = 1; i < 5; i++) {
        const o = i * 3;
        expect(Math.hypot(c.at[o]! - c.at[o - 3]!, c.at[o + 1]! - c.at[o - 2]!, c.at[o + 2]! - c.at[o - 1]!)).toBeCloseTo(0.3, 4);
        expect(Math.abs(c.at[o]! - 4.8)).toBeLessThan(0.06);
      }
    }
  });
});

describe('a cloak in a turning blow', () => {
  const axis = (m: number[], q: number): number[] => {
    const l = Math.hypot(m[q]!, m[4 + q]!, m[8 + q]!);
    return [m[q]! / l, m[4 + q]! / l, m[8 + q]! / l];
  };
  const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  it('is as big as the one who wears it, and its pieces hang together', () => {
    for (const kind of ['knight', 'regent'] as const) {
      const { grown } = frameOf(kind);
      const c = new Cloth({ cloak: true, robe: false, hem: false, tab: false, tail: false }, grown);
      const j = solve(kind, poseOf(kind, { what: 'stand' }), {}) as Record<string, number[]>;
      for (let i = 0; i < 90; i++) c.step(1 / 60, { x: 0, y: 0, z: 0, c: 1, s: 0, size: 1 }, j, 0, 0);
      for (const [n, [a, b]] of ([['cloak', 'cloak1'], ['cloak1', 'cloak2'], ['cloak2', 'cloak3']] as const).entries()) {
        const [m, q] = [j[a]!, j[b]!];
        expect(Math.hypot(m[1]!, m[5]!, m[9]!)).toBeCloseTo(grown, 3);
        // Where one ends the next begins.
        for (const i of [0, 4, 8]) expect(m[i + 3]! - m[i + 1]! * 0.3 * (n + 1)).toBeCloseTo(q[i + 3]! - q[i + 1]! * 0.3 * (n + 1), 3);
      }
    }
  });
  it('stays behind the back that turns, and no piece of it is wrung', () => {
    for (const frame of FRAMES) {
      const c = new Cloth({ cloak: true, robe: false, hem: false, tab: false, tail: false }, 2.28);
      let [front, wrung] = [-9, 0];
      for (let t = -0.6; t < 1.4; ) {
        const dt = frame();
        t += dt;
        const u = Math.min(1, Math.max(0, t / 0.6));
        const pose = u > 0 && u < 1 ? poseOf('regent', { what: 'hit', mode: 2, t: u }) : poseOf('regent', { what: 'stand' });
        const j = solve('regent', pose, {}) as Record<string, number[]>;
        const spin = (pose.tilt[2] * Math.PI) / 180;
        c.step(dt, { x: 0, y: 0, z: 0, c: 1, s: 0, size: 1, spin }, j, 0, 0);
        const back = (m: number[], y: number): number => Math.sin(spin) * (m[3]! + m[1]! * y) + Math.cos(spin) * (m[11]! + m[9]! * y);
        for (const [i, name] of ['cloak1', 'cloak2', 'cloak3'].entries()) front = Math.max(front, back(j[name]!, -0.3 * (i + 1)));
        for (const [a, b] of [['cloak', 'cloak1'], ['cloak1', 'cloak2'], ['cloak2', 'cloak3']] as const) {
          // The upper piece bent the shortest way to where the lower one hangs, and how far that one is turned about its own line against it.
          const [x, u] = [0, 1].map((q) => axis(j[a]!, q)) as [number[], number[]];
          const [y, v] = [0, 1].map((q) => axis(j[b]!, q)) as [number[], number[]];
          const k = dot(x, v) / (1 + dot(u, v));
          wrung = Math.max(wrung, Math.acos(Math.min(1, dot(y, x.map((e, q) => e - k * (u[q]! + v[q]!))))));
        }
      }
      expect(front).toBeLessThan(0.1);
      expect(wrung).toBeLessThan(0.8);
    }
  });
});

describe('a long robe', () => {
  it('is pushed by the thighs and never lets them through in front', () => {
    for (const frame of FRAMES) {
      const m = new Mover('warlock', frameOf('warlock'), 1);
      const c = new Cloth({ cloak: false, robe: true, hem: true, tab: false, tail: false }, 1);
      const h = hero('warlock');
      let worst = 0;
      for (let t = 0; t < 3; ) {
        const dt = frame();
        t += dt;
        h.vx = t > 0.4 ? 6 : 0;
        h.x += h.vx * dt;
        driveHero(m, h, h.x, 0, 0, dt, flat);
        const j = m.joints;
        c.step(dt, { x: m.x, y: 0, z: 0, c: 1, s: 0, size: 1 }, j, 0, 0);
        for (const [robe, hem, knee] of [['robe_r', 'hem_r', 'shin_r'], ['robe_l', 'hem_l', 'shin_l']] as const) {
          const [r, q, k, up] = [j[robe]!, j[hem]!, j[knee]!, j.robe!];
          // How far the knee is in front of the middle of its cloth, straight across it: at the knee a long robe lies 0.2 from there, and a thigh is 0.09 thick.
          const l = Math.hypot(r[5]!, r[9]!);
          worst = Math.max(worst, ((k[11]! - up[11]!) * r[5]! - (up[7]! - k[7]!) * -r[9]!) / l);
          // The lower piece hangs on the upper one.
          for (const i of [3, 7, 11]) expect(q[i]! - q[i - 2]! * 0.5).toBeCloseTo(r[i]! - r[i - 2]! * 0.5, 4);
        }
      }
      expect(worst).toBeLessThan(0.11);
    }
  });
});

describe('the robe of those who float', () => {
  it('has halves that never part, and trails behind them', () => {
    for (const frame of FRAMES) {
      const c = new Cloth({ cloak: false, robe: true, hem: true, tab: false, tail: false, floats: true }, 1);
      const j = solve('mara', poseOf('mara', { what: 'stand' }), {}) as Record<string, number[]>;
      let x = 0;
      for (let t = 0; t < 3; ) {
        const dt = frame();
        t += dt;
        // It looks along z, and that way it goes until it stops.
        x += (t < 1.5 ? 4 : 0) * dt;
        c.step(dt, { x: 0, y: 0, z: x, c: 1, s: 0, size: 1 }, j, 0, 0);
        for (let i = 0; i < 12; i++) {
          expect(j.robe_r![i]).toBeCloseTo(j.robe_l![i]!, 6);
          expect(j.hem_r![i]).toBeCloseTo(j.hem_l![i]!, 6);
        }
        // What is below lies further back.
        if (t > 1 && t < 1.4) expect(j.hem_r![9]!).toBeGreaterThan(0.15);
      }
      expect(Math.abs(j.hem_r![9]!)).toBeLessThan(0.05);
    }
  });
});

describe('the light of a blow', () => {
  it('is gone after about 0.12 seconds, and comes at most once in 0.25', () => {
    expect(REST).toBeGreaterThanOrEqual(0.25);
    for (const next of FRAMES)
      for (const calm of [false, true]) {
        const s = new Struck();
        const starts: number[] = [];
        let [t, over] = [0, 0];
        // Struck in every single frame.
        for (; t < 3; ) {
          const dt = next();
          s.step(dt, calm);
          t += dt;
          if (s.power <= 0 && starts.length && !over) over = t - starts[0]!;
          if (s.hit(calm)) starts.push(t);
          expect(s.power).toBeLessThanOrEqual(calm ? SOFT : 1);
        }
        expect(over).toBeGreaterThan(0.1);
        expect(over).toBeLessThan(0.18);
        for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThan(0.25);
        expect(starts.length).toBeGreaterThan(5);
      }
  });
  it('has the colour of what struck and is never white', () => {
    const by = (cls: ClassId, path: PathId | null, how: 'hit' | 'burn' | 'splat' = 'hit', woven?: Parameters<typeof hueOf>[2]) =>
      hueOf({ hero: () => ({ ...hero(cls), path }), beams: [] } as unknown as Realm, { e: 'hit', x: 0, y: 0, z: 0, n: 5, by: 0, how, id: 1 }, woven);
    const all = [
      ...CLASSES.map((c) => by(c, null)),
      ...(Object.keys(PATHS) as PathId[]).map((p) => by(PATHS[p], p)),
      ...(['fire', 'water', 'frost', 'storm', 'force'] as const).map((el) => by('weaver', 'archon', 'hit', el)),
      ...Object.values(HUE).map(tinted),
      by('warrior', null, 'splat'),
    ];
    for (const q of all) {
      expect(Math.max(...q)).toBeCloseTo(1, 5);
      expect(Math.min(...q)).toBeLessThanOrEqual(0.601);
    }
    const [fr, fg, fb] = by('weaver', null, 'hit', 'fire');
    expect(fr > fg && fg > fb).toBe(true);
    const [cr, cg, cb] = by('weaver', null, 'hit', 'frost');
    expect(cb > cg && cg > cr).toBe(true);
    const [sr, sg, sb] = by('artificer', 'striker');
    expect(sb > sr && sr > sg).toBe(true);
  });
});

describe('a crowd', () => {
  it('is dressed by who they are, and champions wear everything', () => {
    const seen = new Set<number>();
    for (let id = 0; id < 200; id++) {
      const a = lookOf('bones', id, false);
      expect(lookOf('bones', id, false)).toEqual(a);
      expect(a.more[0] & 1).toBe(0);
      seen.add(a.more[0]);
      expect(lookOf('bones', id, true).more[0]).toBe(0);
    }
    expect(seen.size).toBeGreaterThan(11);
  });
  it('comes apart without tearing a skin that goes over two joints', () => {
    const cast = new Cast();
    cast.fall(4, 'bones', JOINTS, 0, 0, 0, 0, 5, 2, 1, false);
    cast.remains({ place: haven() } as unknown as Realm, 1 / 60, () => undefined);
    const gap: number[] = [];
    const r = { place: haven() } as unknown as Realm;
    const far = (w: readonly (readonly number[])[], a: string, b: string): number => {
      const [p, q] = [w[JOINTS.indexOf(a as Joint)]!, w[JOINTS.indexOf(b as Joint)]!];
      return Math.hypot(p[3]! - q[3]!, p[7]! - q[7]!, p[11]! - q[11]!);
    };
    for (let i = 0; i < 60; i++) cast.remains(r, 1 / 60, (_k, w) => {
      Object.entries(LED).forEach(([a, b], n) => {
        gap[n] ??= far(w, a, b);
        expect(Math.abs(far(w, a, b) - gap[n]!), a).toBeLessThan(0.002);
      });
    });
    expect(gap.length).toBeGreaterThan(10);
  });
});

it('a pose has as many numbers as its row', () => expect(row().length).toBe(LONG));
