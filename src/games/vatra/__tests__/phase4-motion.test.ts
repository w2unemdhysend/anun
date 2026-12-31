import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { Floor, Past } from '../animation/springs';
import { takeSteps, type Step } from '../animation/steps';
import { Eye, type Seen } from '../camera/eye';
import { FEEL } from '../maps/feel';
import type { FoeKind, Input } from '../realm/types';
import type { ClassId } from '../player/classes';
import type { Joint } from '../stage/poses';
import { against, foe, grownOf, hero, most, pops, screen, slides, speedOf, yard, type Pic, type Shoot } from './gym';

/*
 * How smoothly they move, measured on the real rules and the real bodies. A pop is how far a joint is from where it would have been, had it gone on
 * as in the picture before: centimetres, against the body as the rules move it. At 144 pictures a smooth movement leaves next to nothing of it.
 */
const w = (x: number, z: number, more: Partial<Input> = {}): Partial<Input> => ({ x, z, ...more });
const front = (h: { x: number; y: number; z: number }) => ({ x: h.x + 8, y: h.y + 1.1, z: h.z });
const once = (t: number): boolean => t > 0 && t < 0.017;
type Case = Omit<Shoot, 'hz' | 'cls'>;
const CASES: Record<string, Case> = {
  start: { long: 0.6, wish: (t) => w(t > 0 ? 1 : 0, 0) },
  run: { long: 1.6, before: 1.5, wish: () => w(1, 0) },
  sprint: { long: 1.6, before: 1.5, wish: () => w(1, 0, { sprint: true }) },
  'turn by 45': { long: 0.8, before: 1.5, wish: (t) => (t > 0 ? w(0.7, 0.7) : w(1, 0)) },
  'turn by 90': { long: 0.8, before: 1.5, wish: (t) => (t > 0 ? w(0, 1) : w(1, 0)) },
  'turn by 180': { long: 0.9, before: 1.5, wish: (t) => (t > 0 ? w(-1, 0) : w(1, 0)) },
  stop: { long: 0.8, before: 1.5, wish: (t) => w(t > 0 ? 0 : 1, 0) },
  'many taps': { long: 1.2, before: 0.8, wish: (t) => w(t % 0.4 < 0.15 ? 1 : 0, 0) },
  'turn on the spot': { long: 1, before: 0.8, wish: (t) => (t > 0 && t < 0.05 ? w(0, 0.2) : w(0, 0)) },
  stairs: { long: 8, before: 2, place: yard(true), wish: () => w(1, 0) },
  strafe: { long: 1.8, before: 1, wish: (_, h) => w(0, 1, { primary: true, aim: front(h) }) },
  backwards: { long: 1.8, before: 1, wish: (_, h) => w(-1, 0, { primary: true, aim: front(h) }) },
  'strike on the run': { long: 1.4, before: 1.2, wish: (t, h) => w(1, 0, { primary: t > 0 && t < 0.5, aim: front(h) }) },
  roll: { long: 1.1, before: 1.2, wish: (t) => w(1, 0, { roll: once(t) }) },
  'roll and stand': { long: 1.1, before: 1.2, wish: (t) => w(0, 0, { roll: once(t) }) },
  jump: { long: 1.6, before: 1.2, wish: (t) => w(1, 0, { jump: once(t) }) },
  hurt: { long: 0.8, before: 1.2, wish: () => w(1, 0), each: (r, h, cast, t) => (t > 0 && t < 0.0166 ? cast.tell(r, { e: 'hurt', id: 0, n: 30, x: h.x, z: h.z }) : undefined) },
};
/** At most so much, in centimetres: hips, chest, head, hands, feet. First at 144 pictures, then at 60. */
type Limit = readonly [number, number, number, number, number];
// Since phase 6 the light ones run at 6.5 metres a second and no longer at 6: at 60 pictures their hands go farther from one to the next.
const EVEN: readonly [Limit, Limit] = [[1, 1, 1.1, 3, 5], [3.6, 3.6, 3.9, 10, 11]];
const LIMITS: Record<string, readonly [Limit, Limit]> = {
  run: [[0.25, 0.3, 0.3, 0.6, 2], [1.3, 1.5, 1.5, 2.5, 6]],
  sprint: [[0.3, 0.35, 0.35, 0.7, 3.2], [1.7, 1.95, 1.95, 3.4, 9]],
  // Quick small steps until the feet are under the body again (gait.ts, `hurry`): at 60 pictures a foot goes far from one to the next.
  'turn by 180': [EVEN[0], [4.3, 4.3, 4.6, 10, 13.5]],
  'turn by 90': [EVEN[0], [4, 4, 4.3, 10, 12]],
  stairs: [[1.8, 1.8, 1.9, 1.8, 8], [4.3, 4.3, 4.3, 4.9, 18]],
  // A blow lasts a tenth of a second: hands and what they hold are meant to be fast.
  // The hand far down on the shaft of a scythe is the fastest of all.
  strafe: [[1.3, 1.4, 2, 8.8, 4.6], [3, 3.4, 6.2, 32, 13]],
  backwards: [[1.4, 1.5, 2, 4.6, 6], [3.4, 3.4, 5, 15, 17]],
  'strike on the run': [[0.8, 0.8, 1.6, 7.5, 3], [2.6, 2.6, 5.5, 15, 9.4]],
  // Here the rules themselves throw the body to the front, or catch it.
  // At 60 pictures it matters whether one of them falls onto the same moment as a step of the rules: then all of the first push is in it.
  roll: [[3.6, 3.6, 4.2, 6.8, 6.5], [10, 10.8, 20.5, 27, 21]],
  'roll and stand': [[3.6, 3.6, 4.4, 6.8, 6.5], [10, 10.8, 20.5, 29, 21]],
  // Since phase 6 a landing goes deeper into the knees the heavier somebody is: the warrior most of all.
  jump: [[6.8, 6.8, 8.8, 8, 8.5], [10.2, 10.4, 15.2, 13.2, 24]],
};
const AT: readonly (readonly Joint[])[] = [['hips'], ['chest'], ['head'], ['hand_r', 'hand_l'], ['foot_r', 'foot_l']];
const worst = (film: readonly Pic[], size = 1): number[] => AT.map((js) => most(js.map((j) => most(pops(film, against(j))))) / size);
function calm(film: readonly Pic[], limit: Limit, what: string, size = 1): void {
  worst(film, size).forEach((v, i) => expect(v, `${what}: ${AT[i]![0]}`).toBeLessThan(limit[i]!));
}
/** Pictures of a machine that has other things to do as well. */
const uneven = (): (() => number) => {
  let i = 0;
  return () => [1 / 60, 1 / 85, 1 / 48, 1 / 60, 1 / 110, 1 / 40][i++ % 6]!;
};

beforeEach(() => void takeSteps());

describe('a hero', () => {
  const classes: ClassId[] = ['warrior', 'ranger', 'weaver'];
  for (const name of Object.keys(CASES))
    it(`goes on smoothly: ${name}`, () => {
      const limit = LIMITS[name] ?? EVEN;
      for (const cls of name === 'run' || name === 'strafe' ? (['warrior', 'warlock', 'ranger', 'cleric', 'gravimancer', 'reaper', 'weaver', 'artificer'] as const) : classes) {
        calm(hero({ ...CASES[name]!, cls, hz: 144 }), limit[0], `${cls} at 144`);
        calm(hero({ ...CASES[name]!, cls, hz: 60 }), limit[1], `${cls} at 60`);
      }
    });

  it('keeps the balls of its feet where they stand', () => {
    for (const cls of classes) {
      for (const name of ['run', 'sprint', 'backwards', 'strafe', 'strike on the run', 'stairs']) {
        const { mean } = slides(hero({ ...CASES[name]!, cls, hz: 144 }));
        expect(mean, `${cls} ${name}`).toBeLessThan(0.8);
      }
      expect(slides(hero({ ...CASES.stop!, cls, hz: 144, before: 0.2, long: 2, wish: () => w(0, 0) })).most, `${cls} stands`).toBeLessThan(0.05);
    }
  });

  it('answers in the first picture', () => {
    for (const hz of [60, 144]) {
      const [a, b] = [{ ...CASES.start!, hz }, { ...CASES.start!, hz, wish: () => w(0, 0) }].map((o) => hero(o));
      // One step of the rules later at most the body is another one than that of somebody who stands.
      const i = a!.findIndex((p, n) => Math.hypot(p.at.chest![0] - b![n]!.at.chest![0], p.at.chest![2] - b![n]!.at.chest![2]) > 0.001);
      expect(i, `${hz}`).toBeGreaterThanOrEqual(0);
      expect(a![i]!.t, `${hz}`).toBeLessThan(2.1 / 60);
    }
  });

  it('puts its weight into the first steps and brakes with it', () => {
    const lean = (p: Pic): number => p.at.head![0] - p.at.hips![0];
    const [run, start, stop] = ['run', 'start', 'stop'].map((n) => hero({ ...CASES[n]!, hz: 144 }).map(lean));
    // More than it leans when it is on its way, and back when it stops.
    expect(most(start!)).toBeGreaterThan(most(run!) + 0.04);
    expect(Math.min(...stop!)).toBeLessThan(stop![stop!.length - 1]! - 0.08);
  });
});

describe('one of the dead', () => {
  const plans: Record<string, (v: number) => Parameters<typeof foe>[0]['plan']> = {
    walks: (v) => () => ({ wx: v, wz: 0 }),
    'turns by 90': (v) => (t) => (t > 0 ? { wx: 0, wz: v } : { wx: v, wz: 0 }),
    'turns by 180': (v) => (t) => (t > 0 ? { wx: -v, wz: 0 } : { wx: v, wz: 0 }),
    'stops and goes': (v) => (t) => ({ wx: Math.floor(t / 0.6) % 2 ? v : 0, wz: 0 }),
    'goes around somebody': (v) => (t) => ({ wx: 0, wz: v * 0.35 * (Math.floor(t / 0.8) % 2 ? 1 : -1), yaw: 0 }),
    strikes: (v) => (t) => (t < 0 ? { wx: v, wz: 0 } : t < 0.6 ? { act: 'wind', mode: 0, long: 0.6, t } : t < 0.85 ? { act: 'hit', mode: 0, long: 0.25, t: t - 0.6 } : { act: 'rest', long: 1, t: t - 0.85 }),
  };
  const kinds: Exclude<FoeKind, 'dummy'>[] = ['bones', 'archer', 'husk', 'stalker', 'sentinel', 'knight', 'morok', 'colossus', 'regent'];
  // Divided by its size: a giant may move a hand farther.
  const near: readonly [Limit, Limit] = [[0.6, 0.6, 0.7, 1, 4.6], [2.6, 2.6, 2.7, 3.3, 13]];
  const blow: readonly [Limit, Limit] = [[0.6, 0.6, 2.8, 5, 4], [2.2, 2.6, 5, 18, 12]];
  // Drawn from two poses, a twentieth or a thirtieth of a second apart: a centimetre is a quarter of a pixel there.
  const far: readonly [Limit, Limit] = [[1, 1, 1.2, 2.2, 5.6], [2.4, 2.4, 2.8, 4.2, 13]];
  const farBlow: readonly [Limit, Limit] = [[2.6, 2.6, 3.6, 10, 8], [3.2, 3.4, 6.5, 18, 13]];
  for (const off of [8, 40])
    for (const name of Object.keys(plans))
      it(`goes on smoothly ${off === 8 ? 'nearby' : 'far away'}: ${name}`, () => {
        const limit = off > 25 ? (name === 'strikes' ? farBlow : far) : name === 'strikes' ? blow : near;
        for (const kind of kinds) {
          const size = grownOf(kind);
          const o = { kind, long: 1.6, before: 1.2, off, plan: plans[name]!(speedOf(kind)) };
          calm(foe({ ...o, hz: 144 }), limit[0], `${kind} at 144`, size);
          calm(foe({ ...o, hz: 60 }), limit[1], `${kind} at 60`, size);
        }
      });

  it('swings its arms when it walks', () => {
    for (const kind of ['bones', 'husk', 'sentinel', 'knight'] as const) {
      const film = foe({ kind, hz: 60, long: 2, plan: plans.walks!(speedOf(kind)) });
      const at = film.map((p) => p.at.hand_r![0] - p.root[0]);
      expect((Math.max(...at) - Math.min(...at)) / grownOf(kind), kind).toBeGreaterThan(0.05);
    }
  });

  it('does not leap when it comes near or goes away', () => {
    // It walks to and fro over the line behind which it is worked out less often, and turns back differently each time.
    for (const kind of ['bones', 'knight', 'stalker'] as const)
      for (const hz of [60, 144]) {
        const v = speedOf(kind);
        const eye = { x: 0, z: 0 };
        const film = foe({
          kind, hz, long: 4.5, before: 0.5, off: 25,
          plan: (t) => (Math.floor((t + 9) / 1.1) % 2 ? { wx: 0, wz: v } : { wx: v * 0.6, wz: 0 }),
          each: (cast, f, t) => {
            if (!eye.x) [eye.x, eye.z] = [f.x, f.z];
            cast.eye.y = f.y + 25 + 3 * Math.sin(t * 5);
          },
        });
        calm(film, hz === 144 ? [0.9, 0.9, 1, 2, 5.5] : [2.6, 2.6, 2.8, 4, 13], `${kind} at ${hz}`, grownOf(kind));
      }
  });

  it('never holds a pose far away', () => {
    const film = foe({ kind: 'bones', hz: 144, long: 1.6, before: 1.2, off: 40, plan: plans.walks!(speedOf('bones')) });
    let held = 0;
    for (let i = 1; i < film.length; i++) if (Math.hypot(...film[i]!.at.foot_r!.map((v, k) => v - film[i - 1]!.at.foot_r![k]!)) < 1e-5) held++;
    expect(held).toBe(0);
  });
});

describe('steps', () => {
  /** What was reported and what came down, one after the other. */
  function heard(o: Omit<Shoot, 'look'>): { said: Step[]; down: number } {
    const said: Step[] = [];
    let [down, was] = [0, [false, false]];
    hero({
      ...o,
      look: (t, body) => {
        const air = (body as { feet: { feet: readonly { air: boolean }[] } }).feet.feet.map((q) => q.air);
        const got = takeSteps();
        if (t > 0) {
          said.push(...got);
          down += air.filter((a, i) => !a && was[i]).length;
        }
        was = air;
      },
    });
    return { said, down };
  }
  it('are reported once for every foot that comes down', () => {
    for (const cls of ['warrior', 'ranger'] as const)
      for (const hz of [60, 144])
        for (const name of ['start', 'run', 'sprint', 'turn by 180', 'stop', 'many taps', 'turn on the spot', 'strafe', 'roll', 'roll and stand', 'jump']) {
          const { said, down } = heard({ ...CASES[name]!, cls, hz });
          expect(said.length, `${cls} ${name} at ${hz}`).toBe(down);
        }
  });
  it('follow each other left and right on the run, and say how fast', () => {
    const { said } = heard({ ...CASES.sprint!, long: 3, hz: 144 });
    expect(said.length).toBeGreaterThan(9);
    said.forEach((s, i) => i && expect(s.left, `${i}`).toBe(!said[i - 1]!.left));
    for (const s of said) expect([s.hero, s.id, s.who, s.fast, s.scuff]).toEqual([true, 0, 'warrior', 1, false]);
  });
  it('come from both feet when somebody lands, and only then', () => {
    const { said } = heard({ long: 1.3, before: 0.8, hz: 144, wish: (t) => w(0, 0, { jump: once(t) }) });
    const first = said.filter((s) => s.y < 0.2).slice(0, 2);
    expect(new Set(first.map((s) => s.left)).size).toBe(2);
    expect(said.length).toBeLessThanOrEqual(3);
  });
  it('scuff where a foot turns on the spot or brakes', () => {
    const turn = heard({ ...CASES['turn on the spot']!, hz: 144 }).said;
    expect(turn.length).toBeGreaterThan(0);
    expect(turn.every((s) => s.scuff)).toBe(true);
    expect(heard({ ...CASES.stop!, hz: 144 }).said.some((s) => s.scuff)).toBe(true);
  });
  it('of the dead are heard up to 25 metres away', () => {
    const count = (off: number): number => {
      let n = 0;
      foe({ kind: 'knight', hz: 60, long: 3, off, plan: () => ({ wx: 2, wz: 0 }), look: () => void (n += takeSteps().filter((s) => !s.hero).length) });
      return n;
    };
    expect(count(8)).toBeGreaterThan(3);
    expect(count(40)).toBe(0);
  });
});

describe('between two steps of the rules', () => {
  it('a clock goes on evenly, whatever the pictures do', () => {
    const p = new Past();
    const got = [0.5, 1, 1.5, 2, 2.5, 3].map((n) => p.at(Math.ceil(n) / 60, Math.ceil(n) / 60, n % 1 || 1, false, 1 / 60));
    got.forEach((v, i) => expect(v).toBeCloseTo((0.5 * (i + 1)) / 60, 9));
  });
  it('a clock that begins anew does not run back', () => {
    const p = new Past();
    p.at(0.4, 1, 1, false, 1 / 60);
    expect(p.at(1 / 60, 1 + 1 / 60, 0.5, false, 1 / 60)).toBeCloseTo(0.5 / 60, 9);
  });
  it('stairs melt, a slope is gone without delay', () => {
    const stairs = new Floor();
    let last = stairs.step(0, 5, false, 14, 1 / 60);
    for (let i = 1; i < 60; i++) {
      const y = stairs.step(Math.floor(i / 6) * 0.2, 5, false, 14, 1 / 60);
      expect(Math.abs(y - last)).toBeLessThan(0.08);
      last = y;
    }
    const slope = new Floor();
    for (let i = 0; i < 120; i++) last = slope.step(i * 0.03, 5, false, 14, 1 / 60) - i * 0.03;
    expect(Math.abs(last)).toBeLessThan(0.02);
  });
});

describe('the camera', () => {
  /** How much the hero trembles in the picture: pixels of 1080. */
  function trembles(o: Shoot): number {
    const at = hero(o).map((p) => [screen(p, p.at.hips!), p.dt] as const);
    let m = 0;
    for (let i = 2; i < at.length; i++) {
      const k = at[i]![1] / at[i - 1]![1];
      const [a, b, c] = [at[i - 2]![0], at[i - 1]![0], at[i]![0]];
      m = Math.max(m, Math.hypot(c[0] - b[0] - (b[0] - a[0]) * k, c[1] - b[1] - (b[1] - a[1]) * k));
    }
    return m;
  }
  it('holds the hero still on the run and on stairs', () => {
    for (const tps of [false, true]) {
      expect(trembles({ ...CASES.run!, hz: 144, tps }), `run ${tps}`).toBeLessThan(tps ? 0.4 : 0.12);
      expect(trembles({ ...CASES.run!, hz: uneven(), tps }), `uneven ${tps}`).toBeLessThan(tps ? 4 : 1.2);
      expect(trembles({ ...CASES.stairs!, hz: 60, tps }), `stairs ${tps}`).toBeLessThan(tps ? 5 : 1.2);
    }
  });
  const walked = (bob: number | undefined, lag: number, tps: boolean): Eye => {
    const [eye, place] = [new Eye(), yard()];
    if (tps) eye.toggle(0);
    for (let i = 0; i < 100; i++) {
      const seen: Seen = { x: 60 + i * 0.09, y: 0, z: 80, yaw: 0, vx: 5.4, vz: 0, fast: false, beat: i / 40, pace: 1 };
      eye.update(place, seen, { x: 90, y: 1, z: 80 }, 1 / 60, { calm: false, wide: 16 / 9, bob, lag });
    }
    return eye;
  };
  it('bobs as much as the player wants, and not at all at 0', () => {
    for (const tps of [false, true]) {
      const [none, some, full] = [0, 0.5, 1].map((b) => walked(b, 0.35, tps).at);
      const off = (q: typeof none): number => Math.hypot(q!.x - none!.x, q!.y - none!.y, q!.z - none!.z);
      expect(off(some)).toBeGreaterThan(0.001);
      expect(off(full)).toBeCloseTo(off(some) * 2, 3);
      const plain = walked(undefined, 0.35, tps).at;
      expect(off(plain)).toBeCloseTo(0, 9);
    }
  });
  it('stays as far behind as the player wants', () => {
    const [none, full] = [walked(0, 0, false).at, walked(0, 1, false).at];
    expect(none.x - full.x).toBeGreaterThan(0.3);
  });
});

describe('the settings', () => {
  const film = (feel: Partial<typeof FEEL>, name: string): Pic[] => hero({ ...CASES[name]!, hz: 60, feel: (cast) => void (cast.feel = { ...FEEL, ...feel }) });
  const range = (f: readonly Pic[], of: (p: Pic) => number): number => Math.max(...f.map(of)) - Math.min(...f.map(of));
  it('sway: the body rocks less, and more', () => {
    const [none, much] = [film({ sway: 0 }, 'run'), film({ sway: 1 }, 'run')];
    const side = (p: Pic): number => p.at.chest![2] - p.root[2];
    expect(range(much, side)).toBeGreaterThan(range(none, side) * 1.5);
  });
  it('smooth: one movement flows into the next for longer', () => {
    const [none, much] = [film({ smooth: 0 }, 'strike on the run'), film({ smooth: 1 }, 'strike on the run')];
    expect(most(none.map((p, i) => Math.hypot(...p.at.hand_r!.map((v, k) => v - much[i]!.at.hand_r![k]!))))).toBeGreaterThan(0.03);
    // However it is set, nothing leaps.
    for (const smooth of [0, 1]) for (const name of ['stop', 'turn by 180', 'strike on the run']) calm(hero({ ...CASES[name]!, hz: 144, feel: (c) => void (c.feel = { ...FEEL, smooth }) }), [1.8, 1.8, 2.4, 12, 5], `${name} ${smooth}`);
  });
});

it('the credits say where the movement comes from', () => {
  for (const file of ['README.md', 'public/textures/vatra/CREDITS.txt']) {
    const text = readFileSync(file, 'utf8');
    expect(text, file).toContain('Built with Meta Llama 3');
    expect(text, file).toContain('Kimodo');
  }
});
