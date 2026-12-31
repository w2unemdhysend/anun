import { describe, expect, it } from 'vitest';
import { Chain, HAIR, RAGS, WOOL } from '../animation/chains';
import { CLASSES, type ClassId } from '../player/classes';
import { Gale } from '../stage/glsl-wind';
import type { Joint } from '../stage/poses';
import { hero, type Shoot } from './gym';

const CLOTH: readonly Joint[] = ['cloak', 'cloak1', 'cloak2', 'cloak3', 'tail', 'tail1', 'thigh_r'];
const uneven = (): (() => number) => {
  let i = 0;
  const all = [0.004, 0.031, 0.016, 0.009, 0.05, 0.012];
  return () => all[i++ % all.length]!;
};
const EVERY: readonly (() => Shoot['hz'])[] = [() => 30, () => 60, () => 144, uneven];

interface Hang {
  t: number;
  /** Degrees from straight down, for each of its four pieces: away behind the back, and aside. */
  back: number[];
  side: number[];
  /** Straight down is 0, level with the shoulders 90. */
  up: number[];
}
/** How the cloak of a hero hangs in every picture. `blows`: how windy the land is. */
function cloak(cls: ClassId, hz: Shoot['hz'], o: Pick<Shoot, 'before' | 'long' | 'wish'>, blows = 0): Hang[] {
  const [out, gale, deg] = [[] as Hang[], new Gale(), 180 / Math.PI];
  gale.wind.w = blows;
  let was = -(o.before ?? 0.5);
  hero({
    cls, hz, ...o,
    feel: (cast) => {
      cast.has = () => CLOTH;
      cast.wind = (x, z, to) => {
        gale.at(x, z, to);
        to.x *= 7;
        to.z *= 7;
      };
    },
    look: (t, body) => {
      gale.move(t - was);
      was = t;
      if (t <= 0) return;
      const { joints } = body as { joints: Partial<Record<Joint, readonly number[]>> };
      const m = CLOTH.slice(0, 4).map((j) => {
        const q = joints[j]!;
        const l = Math.hypot(q[1]!, q[5]!, q[9]!);
        return [q[1]! / l, q[5]! / l, q[9]! / l] as const;
      });
      out.push({ t, back: m.map((q) => Math.atan2(q[2], Math.max(0.05, q[1])) * deg), side: m.map((q) => Math.atan2(q[0], Math.max(0.05, q[1])) * deg), up: m.map((q) => Math.acos(Math.max(-1, Math.min(1, q[1]))) * deg) });
    },
  });
  return out;
}
const wide = (v: readonly number[]): number => Math.max(...v) - Math.min(...v);
const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const on = { x: 1, z: 0 };

describe('cloth that hangs', () => {
  it('is not made to crack like a whip by a hold that goes up and down', () => {
    for (const of of [WOOL, RAGS, HAIR])
      for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
        const c = new Chain(5, 0.3, of);
        let [far, t] = [0, 0];
        // A run: five and a half metres a second, and a step of four centimetres nearly four times in each.
        for (; t < 6; t += dt) {
          c.step(dt, t * 5.5, 1.5 + 0.04 * Math.sin(t * 23), 0, -0.2, -1, 0, 0, 0, 0);
          if (t < 2) continue;
          const [dx, dy] = [c.at[12]! - c.at[9]!, c.at[13]! - c.at[10]!];
          far = Math.max(far, Math.abs((Math.atan2(-dx, -dy) * 180) / Math.PI - 40));
        }
        expect(far, JSON.stringify(of)).toBeLessThan(32);
      }
  });
});

describe('the cloak of a hero', () => {
  it('trails behind whoever runs, and its hem goes along with the steps only a little', () => {
    for (const hz of EVERY)
      for (const blows of [0, 0.65]) {
        const film = cloak('warrior', hz(), { before: 2, long: 1.6, wish: () => on }, blows);
        for (const n of [0, 1, 2, 3]) {
          const v = film.map((q) => q.back[n]!);
          expect(mean(v), `piece ${n}`).toBeGreaterThan(9);
          expect(mean(v), `piece ${n}`).toBeLessThan(52);
          // Slow waves run down it. A whip went from -9 to 92 here.
          expect(wide(v), `piece ${n}`).toBeLessThan(30);
          expect(wide(film.map((q) => q.side[n]!)), `piece ${n} aside`).toBeLessThan(26);
        }
        // The hem hangs further out than what lies on the back.
        expect(mean(film.map((q) => q.back[3]!))).toBeGreaterThan(mean(film.map((q) => q.back[0]!)));
      }
  });
  it('flies further out the faster its hero is', () => {
    const at = (sprint: boolean): number => mean(cloak('warrior', 60, { before: 2, long: 1, wish: () => ({ ...on, sprint }) }).map((q) => q.back[2]!));
    expect(at(true)).toBeGreaterThan(at(false) + 4);
  });
  it('swings once after a stop and then hangs', () => {
    for (const hz of EVERY) {
      const film = cloak('warrior', hz(), { before: 2, long: 2.4, wish: (t) => (t > 0 ? { x: 0, z: 0 } : on) });
      const end = film[film.length - 1]!.back[3]!;
      const late = film.filter((q) => q.t > 1.3).map((q) => q.back[3]!);
      expect(Math.max(...late.map((v) => Math.abs(v - end)))).toBeLessThan(6);
      // How often it goes from more than six degrees on one side of where it comes to rest to as much on the other.
      let [turns, side] = [0, 1];
      for (const q of film) {
        const d = q.back[3]! - end;
        if (Math.abs(d) < 6 || Math.sign(d) === side) continue;
        side = Math.sign(d);
        turns++;
      }
      expect(turns).toBeLessThanOrEqual(2);
    }
  });
  it('never stands up when its hero starts or turns around', () => {
    for (const hz of EVERY)
      for (const wish of [(t: number) => (t > 0 ? on : { x: 0, z: 0 }), (t: number) => ({ x: t > 0 ? -1 : 1, z: 0 }), (t: number) => (t > 0 ? { x: 0, z: 1 } : on)]) {
        const film = cloak('warrior', hz(), { before: 1.6, long: 1.6, wish });
        for (const n of [0, 1, 2, 3]) expect(Math.max(...film.map((q) => q.up[n]!)), `piece ${n}`).toBeLessThan(74);
      }
  });
  it('is not beaten by the steps of a run', () => {
    for (const cls of CLASSES) {
      const film = cloak(cls, 60, { before: 2, long: 1.6, wish: () => on });
      let worst = 0;
      for (let i = 2; i < film.length; i++) for (const n of [0, 1, 2, 3]) worst = Math.max(worst, Math.abs(film[i]!.back[n]! - 2 * film[i - 1]!.back[n]! + film[i - 2]!.back[n]!));
      expect(worst, cls).toBeLessThan(1);
    }
  });
  it('moves smoothly even where a leg or the back catches it', () => {
    for (const cls of CLASSES) {
      const film = cloak(cls, 60, { before: 1.6, long: 2.4, wish: (t) => (t > 1.2 ? { x: 0, z: 0 } : t > 0 ? { x: 0, z: 1 } : on) }, 0.65);
      let worst = 0;
      for (let i = 2; i < film.length; i++) for (const n of [1, 2, 3]) worst = Math.max(worst, Math.abs(film[i]!.up[n]! - 2 * film[i - 1]!.up[n]! + film[i - 2]!.up[n]!));
      // Degrees from where the two pictures before it were going. It was 56.
      expect(worst, cls).toBeLessThan(10.5);
    }
  });
  it('hangs still in a hall where its hero stands', () => {
    const film = cloak('warrior', 60, { before: 3, long: 4, wish: () => ({ x: 0, z: 0 }) });
    for (const n of [1, 2, 3]) expect(wide(film.map((q) => q.back[n]!))).toBeLessThan(13);
  });
});
