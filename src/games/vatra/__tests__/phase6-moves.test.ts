import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Eye } from '../camera/eye';
import { primed, prime } from '../combat/ails';
import { dice } from '../audio/dice';
import { PRESETS } from '../config/sandbox';
import { Party } from '../link/party';
import { plainStone } from '../maps/waystones';
import { pass, Web } from '../net/friends';
import { does } from '../network/coopParkour';
import type { ClassId } from '../player/classes';
import { EARLY, LATE, MAX_CHARGES } from '../player/moves';
import { aimOf } from '../player/aim';
import { DASH, faceAt, ledgeAt } from '../player/parkour';
import { FINISH } from '../player/parkourCombat';
import { BURDEN, type Weight } from '../player/weight';
import { feetOf } from '../realm/chase';
import { usedUp } from '../realm/masonry';
import { Realm } from '../realm/realm';
import { IDLE, type Foe, type FoeKind, type Hero, type Input, type News } from '../realm/types';
import { dig } from '../world/dig';
import { floorAt, kindAt } from '../world/ground';
import { BIOMES, CELL, FLOOR, PIT, RAMP, RISE, VOID, type Place, type Spot } from '../world/plan';
import { calm, DT, has, make } from './act';
import { hall } from './hall';

/** Who is dressed like that by themselves. */
const OF: Record<Weight, ClassId> = { light: 'warlock', medium: 'cleric', heavy: 'warrior' };
const cell = (p: Place, i: number, k: number): number => k * p.w + i;
/** A block over the whole depth of the hall, from cell `i` on, so many levels high. */
function block(levels: number, i = 7, p = hall(12, 10, 24)): Place {
  for (let k = 1; k <= 10; k++) for (let a = i; a <= 12; a++) p.level[cell(p, a, k)] = levels;
  p.start = { x: (i - 1.5) * CELL, y: 0, z: 22 };
  return p;
}
/** A shaft one cell wide between two blocks. */
function shaft(levels: number, far = levels): Place {
  const p = hall(12, 10, 24);
  for (let k = 1; k <= 10; k++) for (let i = 1; i <= 12; i++) if (i !== 6) p.level[cell(p, i, k)] = i < 6 ? far : levels;
  p.start = { x: 6.5 * CELL, y: 0, z: 22 };
  return p;
}
/** A pit of so many cells across the way. */
function gap(cells: number): Place {
  const p = hall(12, 10, 24);
  for (let k = 1; k <= 10; k++) for (let i = 6; i < 6 + cells; i++) p.kind[cell(p, i, k)] = PIT;
  p.start = { x: 3 * CELL, y: 0, z: 22 };
  return p;
}
interface Log {
  h: Hero;
  all: News[];
  top: number;
  /** The highest place it has stood on. */
  stood: number;
}
/** Steps with a wish that sees the hero, until it has been long enough or `end` says so. */
function play(r: Realm, seconds: number, wish: (h: Hero, t: number) => Partial<Input>, end?: (h: Hero) => boolean): Log {
  const all: News[] = [];
  const h = r.heroes[0]!;
  let top = h.y;
  let stood = h.y;
  for (let t = 0; t < seconds; t += DT) {
    r.step(DT, { 0: { ...IDLE({ x: h.x + Math.cos(h.yaw) * 4, y: h.y + 1.1, z: h.z + Math.sin(h.yaw) * 4 }), ...wish(h, t) } });
    all.push(...r.take());
    top = Math.max(top, h.y);
    if (h.grounded) stood = Math.max(stood, h.y);
    if (end?.(h)) break;
  }
  return { h, all, top, stood };
}
/** Has jumped before, and is in the air there now. */
const aloft = (h: Hero, at: Partial<Hero>): void => {
  Object.assign(h, { grounded: false, vy: 0 }, at);
  h.m.sprung = true;
};
/** Presses once, when `when` is true for the first time. */
const once = (): ((when: boolean) => boolean) => {
  let done = false;
  return (when) => (when && !done ? (done = true) : false);
};

describe('over an edge', () => {
  for (const w of ['light', 'medium', 'heavy'] as const)
    it(`two levels: a jump and a pull, dressed ${w}`, () => {
      const r = make(OF[w], block(2));
      const jump = once();
      const { h, all } = play(r, 2, (q) => ({ x: 1, jump: jump(q.x > 26.4), held: true }), (q) => q.grounded && q.y > 3);
      expect(h.y).toBeCloseTo(2 * RISE, 2);
      expect(has(all, 'climb')).toHaveLength(1);
      const { long, ty, y } = has(all, 'climb')[0]!;
      expect(long).toBeLessThanOrEqual(BURDEN[w].climb);
      expect(ty - y).toBeLessThanOrEqual(BURDEN[w].hold);
      expect(h.m.climb).toBeNull();
      expect(h.m.flow).toBeGreaterThan(BURDEN[w].flow - 0.1);
    });
  it('one level is cleared by the jump itself, without hands', () => {
    const r = make('warrior', block(1));
    const jump = once();
    const { h, all } = play(r, 2, (q) => ({ x: 1, jump: jump(q.x > 25.6) }), (q) => q.grounded && q.y > 1.8);
    expect(h.y).toBeCloseTo(RISE, 2);
    expect(has(all, 'climb')).toHaveLength(0);
  });
  it('three levels are too high for a jump and a pull', () => {
    const r = make('warlock', block(3));
    const { stood } = play(r, 3, (_, t) => ({ x: 1, jump: t > 0.3 && Math.floor(t * 60) % 50 === 0, held: true }));
    expect(stood).toBeLessThan(0.1);
  });
  it('does not hold on when nobody goes there, or walks by', () => {
    const r = make('warlock', block(2));
    const h = r.heroes[0]!;
    h.x = 7 * CELL - 0.7;
    const still = play(r, 1, (_, t) => ({ jump: t < 0.02 }));
    expect(has(still.all, 'climb')).toHaveLength(0);
    const by = play(r, 1, (_, t) => ({ z: 1, jump: t < 0.02 }));
    expect(has(by.all, 'climb')).toHaveLength(0);
  });
  it('waits for the held jump when the player wants it so, and needs no jump at all when it is always on', () => {
    for (const [climbs, held, up] of [['hold', false, false], ['hold', true, true], ['always', false, true]] as const) {
      const r = make('warlock', block(2));
      const jump = once();
      const { h } = play(r, 2, (q) => ({ x: 1, jump: jump(q.x > 26.6), held, climbs }), (q) => q.grounded && q.y > 3);
      expect(h.y > 3).toBe(up);
    }
    const r = make('warlock', block(1));
    expect(play(r, 2, () => ({ x: 1, climbs: 'always' })).h.y).toBeCloseTo(RISE, 2);
    const s = make('warlock', block(1));
    expect(play(s, 2, () => ({ x: 1 })).h.y).toBeLessThan(0.1);
    const own = make('warlock', block(1));
    expect(play(own, 2, () => ({ x: 1, climb: true })).h.y).toBeCloseTo(RISE, 2);
  });
  it('needs headroom', () => {
    const p = block(2);
    for (let k = 1; k <= 10; k++) for (let i = 7; i <= 12; i++) p.high[cell(p, i, k)] = 2 * RISE + 1.5;
    const r = make('warlock', p);
    const { stood, all } = play(r, 2, (_, t) => ({ x: 1, jump: t > 0.3 && Math.floor(t * 60) % 50 === 0, held: true }));
    expect(has(all, 'climb')).toHaveLength(0);
    expect(stood).toBeLessThan(0.1);
  });
  const hangs = (r: Realm, u = 0.2): Log => {
    const jump = once();
    return play(r, 2, (q) => ({ x: 1, jump: jump(q.x > 26.4), held: true }), (q) => !!q.m.climb && q.m.climb.t > q.m.climb.long * u);
  };
  it('can be broken off by a jump, by a dodge, and by a blow near the end', () => {
    const a = make('warlock', block(2));
    hangs(a);
    const up = play(a, 0.05, (_, t) => ({ jump: t === 0, x: 1 }));
    expect(has(up.all, 'jump')).toHaveLength(1);
    expect(up.h.m.climb).toBeNull();

    const b = make('warlock', block(2));
    hangs(b);
    const off = play(b, 0.05, (_, t) => ({ roll: t === 0, x: -1 }));
    expect(has(off.all, 'dash')).toHaveLength(1);
    expect(off.h.vx).toBeLessThan(-10);

    const c = make('warlock', block(2));
    hangs(c, 0.7);
    const hit = play(c, 0.05, () => ({ primary: true }));
    expect(hit.h.y).toBeCloseTo(2 * RISE, 2);
    expect(has(hit.all, 'act')).toHaveLength(1);
    expect(has(hit.all, 'flow')).toHaveLength(1);
  });
  it('is let go when somebody strikes, but not by a small foe when one wears plate', () => {
    for (const [cls, holds] of [['warlock', false], ['warrior', true]] as const) {
      const r = make(cls, block(2));
      const { h } = hangs(r);
      const f = calm(r, 'bones', 25, 22);
      r.hurt(h, 5, -1, 0, 260, 40, f);
      expect(!!h.m.climb).toBe(holds);
    }
    const r = make('warrior', block(2));
    const { h } = hangs(r);
    r.hurt(h, 5, -1, 0, 640, 220, calm(r, 'ogre', 25, 22));
    expect(h.m.climb).toBeNull();
  });
  it('goes on running on top', () => {
    const r = make('warlock', block(2));
    hangs(r);
    const { h } = play(r, 0.3, () => ({ x: 1 }));
    expect(h.vx).toBeGreaterThan(4);
  });
});

describe('off a wall', () => {
  const climbs = (w: Weight, levels: number): Log => {
    const r = make(OF[w], shaft(levels));
    const h = r.heroes[0]!;
    let side = 1;
    return play(r, 5, (q, t) => {
      const near = faceAt(r.place, q, 0, 0, 0.35);
      if (near && q.m.kicked > 0.2 && !q.grounded) side = near.nx > 0 ? 1 : -1;
      const wall = near && -near.nx === side;
      return { x: q.grounded || q.m.kicks < BURDEN[w].kicks || q.m.kicked > 0.3 ? side : side, jump: t > 0.2 && (q.grounded || (!!near && !!wall && q.vy < 2.5)) || (!!near && !q.grounded && q.m.kicked > 0.15 && q.vy < 2.5), held: true };
    }, () => h.grounded && h.y > (levels - 1) * RISE);
  };
  it('wins about a metre and a half with each kick, and only so many as the weight allows', () => {
    for (const w of ['light', 'medium', 'heavy'] as const) {
      const r = make(OF[w], shaft(9));
      const { h, all, top } = play(r, 4, (q, t) => ({ x: q.m.kicked < 0.4 ? q.m.kx : 1, jump: t > 0.2 && t < 3 && (q.grounded ? t < 0.3 : q.vy < 1.5), held: true }));
      expect(has(all, 'kick').length).toBeGreaterThanOrEqual(BURDEN[w].kicks);
      // Until the ground gives them back.
      let row = 0;
      for (const n of all) {
        if (n.e === 'land') row = 0;
        if (n.e === 'kick') expect(++row).toBeLessThanOrEqual(BURDEN[w].kicks);
      }
      expect(top).toBeGreaterThan(1.9 + BURDEN[w].kicks * 0.9);
      expect(h.y).toBeLessThan(0.1);
    }
  });
  it('takes light and medium feet up three levels, light ones four, and heavy ones not', () => {
    expect(climbs('light', 3).h.y).toBeCloseTo(3 * RISE, 1);
    expect(climbs('medium', 3).h.y).toBeCloseTo(3 * RISE, 1);
    expect(climbs('heavy', 3).stood).toBeLessThan(1);
    expect(climbs('light', 4).h.y).toBeCloseTo(4 * RISE, 1);
    expect(climbs('medium', 4).stood).toBeLessThan(1);
  });
  it('works on pillars and trees as well, and pushes away from their middle', () => {
    const p = hall();
    p.posts.push({ x: 24, y: 9, z: 20, r: 0.6 } as Place['posts'][number]);
    const r = make('warlock', p);
    r.heroes[0]!.x = 22.6;
    const { h, all } = play(r, 0.4, (_, t) => ({ x: 1, jump: t < 0.02 || (t > 0.2 && t < 0.22) }));
    const [k] = has(all, 'kick');
    expect(k!.nx).toBeLessThan(-0.95);
    expect(h.vx).toBeLessThan(-5);
  });
  it('a held key does not pull back into the wall at once', () => {
    const r = make('warlock', shaft(9));
    r.heroes[0]!.x = 7 * CELL - 0.5;
    const { h } = play(r, 0.5, (_, t) => ({ x: 1, jump: t < 0.02 || (t > 0.2 && t < 0.22) }));
    expect(h.x).toBeLessThan(7 * CELL - 1.5);
  });
  it('waits for the ground when it is nearly there', () => {
    const r = make('warlock', shaft(9));
    const h = r.heroes[0]!;
    aloft(h, { x: 7 * CELL - 0.5, y: 0.6, vy: -8 });
    const { all } = play(r, 0.3, (_, t) => ({ jump: t === 0 }));
    expect(has(all, 'kick')).toHaveLength(0);
    expect(has(all, 'jump')).toHaveLength(1);
  });
  it('is not caught in a niche or in a corner', () => {
    // One cell wide, closed on three sides.
    const p = hall(12, 10, 24);
    for (let k = 1; k <= 10; k++) for (let i = 7; i <= 12; i++) if (k !== 5) p.kind[cell(p, i, k)] = VOID;
    for (let i = 9; i <= 12; i++) p.kind[cell(p, i, 5)] = VOID;
    const r = make('warlock', p);
    Object.assign(r.heroes[0]!, { x: 9 * CELL - 0.5, z: 6 * CELL - 0.5 });
    const { h, all } = play(r, 0.8, (_, t) => ({ x: 1, z: 1, jump: t < 0.02 || (t > 0.25 && t < 0.27) }));
    const [k] = has(all, 'kick');
    expect(k).toBeDefined();
    expect(Math.hypot(k!.nx, k!.nz)).toBeCloseTo(1, 3);
    expect(Number.isFinite(floorAt(p, h.x, h.z))).toBe(true);
    const out = play(r, 1.4, () => ({ x: -1 }));
    expect(out.h.x).toBeLessThan(7 * CELL);
  });
});

describe('jumps that forgive', () => {
  it('late, after the edge, for a moment', () => {
    for (const [wait, works] of [[LATE - 0.03, true], [LATE + 0.05, false]] as const) {
      const p = hall(12, 10, 24);
      for (let k = 1; k <= 10; k++) for (let i = 1; i <= 5; i++) p.level[cell(p, i, k)] = 2;
      p.start = { x: 5 * CELL, y: 2 * RISE, z: 22 };
      const r = make('cleric', p);
      let off = -1;
      const { all } = play(r, 1.2, (h, t) => {
        if (off < 0 && !h.grounded) off = t;
        return { x: 1, jump: off >= 0 && t - off >= wait && t - off < wait + 0.02 };
      }, (h) => h.y < 1);
      expect(has(all, 'jump').length > 0).toBe(works);
    }
  });
  it('early, just before the feet touch the ground', () => {
    for (const [before, works] of [[EARLY - 0.04, true], [EARLY + 0.08, false]] as const) {
      const r = make('cleric');
      const h = r.heroes[0]!;
      // Falls freely: the time to the ground is known.
      const fall = 0.5;
      Object.assign(h, { y: 0.5 * 22 * fall * fall, vy: 0, grounded: false });
      const press = once();
      const { all } = play(r, 1, (_, t) => ({ jump: press(t >= fall - before) }));
      expect(has(all, 'jump').length > 0).toBe(works);
    }
  });
  it('out of a roll with either key', () => {
    for (const key of ['roll', 'jump'] as const) {
      const r = make('cleric');
      const { all, h } = play(r, 0.35, (_, t) => ({ x: 1, roll: t < 0.01 || (key === 'roll' && t > 0.15 && t < 0.17), jump: key === 'jump' && t > 0.15 && t < 0.17 }));
      expect(has(all, 'jump')).toHaveLength(1);
      expect(h.vx).toBeGreaterThan(6);
    }
  });
});

describe('a dash in the air', () => {
  it('goes as far as the weight lets it, costs a charge, and nothing pulls down meanwhile', () => {
    for (const w of ['light', 'medium', 'heavy'] as const) {
      const r = make(OF[w], hall(16, 10));
      const h = r.heroes[0]!;
      aloft(h, { x: 8, y: 6 });
      const { all } = play(r, 0.02, () => ({ x: 1, roll: true }));
      expect(has(all, 'dash')).toHaveLength(1);
      expect(h.m.charges).toBeCloseTo(MAX_CHARGES - 1, 1);
      const y = h.y;
      play(r, 1, () => ({ x: 1 }), (q) => q.m.dash <= 0);
      expect(h.y).toBeCloseTo(y, 1);
      expect(h.x - 8).toBeGreaterThan(BURDEN[w].dash - 0.7);
      expect(h.x - 8).toBeLessThan(BURDEN[w].dash + 0.7);
      // A second one only after the feet or a wall have given something back.
      const again = play(r, 0.1, () => ({ x: 1, roll: true }));
      expect(has(again.all, 'dash')).toHaveLength(0);
    }
  });
  it('lasts so many steps', () => {
    expect(DASH).toBeCloseTo(0.16, 5);
  });
  it('goes to where one aims, if the player wants that', () => {
    const r = make('warlock', hall(16, 10));
    const h = r.heroes[0]!;
    aloft(h, { y: 6 });
    play(r, 0.02, (q) => ({ x: 1, roll: true, dodges: 'aim', aim: { x: q.x, y: 1, z: q.z - 6 } }));
    expect(h.m.dz).toBeCloseTo(-1, 2);
    expect(h.m.dx).toBeCloseTo(0, 2);
  });
  it('carries over twelve metres, a jump that catches the edge over eight', () => {
    const over = (cells: number, w: Weight, dash: boolean): number => {
      const r = make(OF[w], gap(cells));
      const jump = once();
      const go = once();
      const { h } = play(r, 5, (q) => ({ x: 1, sprint: true, held: true, jump: jump(q.x > 6 * CELL - 0.35), roll: dash && go(!q.grounded && q.vy < 0) }), (q) => q.grounded && q.x > (6 + cells) * CELL);
      return h.x;
    };
    for (const w of ['light', 'medium', 'heavy'] as const) {
      expect(over(2, w, false)).toBeGreaterThan(8 * CELL);
      expect(over(3, w, true)).toBeGreaterThan(9 * CELL);
      expect(over(3, w, false)).toBeLessThan(9 * CELL);
    }
  });
});

describe('downhill', () => {
  const stairs = (): Place => {
    const p = hall(14, 10, 24);
    for (let k = 1; k <= 10; k++)
      for (let i = 1; i <= 14; i++) {
        const c = cell(p, i, k);
        if (i <= 5) p.level[c] = 3;
        else if (i <= 8) [p.kind[c], p.dir[c], p.level[c]] = [RAMP, 2, 8 - i];
      }
    p.start = { x: 5.6 * CELL, y: 3 * RISE, z: 22 };
    return p;
  };
  it('a dodge becomes a slide that is faster than a run, and ends below', () => {
    const r = make('cleric', stairs());
    const go = once();
    let fast = 0;
    const { h, all } = play(r, 2.5, (q) => {
      fast = Math.max(fast, q.m.slide > 0 ? Math.hypot(q.vx, q.vz) : 0);
      return { x: 1, roll: go(q.x > 6.1 * CELL) };
    }, (q) => q.x > 10 * CELL);
    expect(has(all, 'slide')).toHaveLength(1);
    expect(has(all, 'roll')).toHaveLength(0);
    expect(fast).toBeGreaterThan(11);
    expect(h.m.slide).toBe(0);
    expect(h.m.flow).toBeGreaterThan(0.5);
  });
  it('uphill and on even ground it stays a roll', () => {
    const r = make('cleric', stairs());
    Object.assign(r.heroes[0]!, { x: 8.5 * CELL, y: 0.95 });
    const { all } = play(r, 0.5, (_, t) => ({ x: -1, roll: t === 0 }));
    expect(has(all, 'slide')).toHaveLength(0);
    expect(has(all, 'roll')).toHaveLength(1);
  });
  it('a jump out of it keeps the speed', () => {
    const r = make('cleric', stairs());
    Object.assign(r.heroes[0]!, { x: 6.2 * CELL, y: 2.8 * RISE });
    const { h, all } = play(r, 0.4, (_, t) => ({ x: 1, roll: t === 0, jump: t > 0.28 && t < 0.3 }));
    expect(has(all, 'jump')).toHaveLength(1);
    expect(h.vx).toBeGreaterThan(8);
  });
});

describe('straight down', () => {
  const falls = (cls: ClassId, high: number, more: (r: Realm, h: Hero) => void = () => undefined): Log & { r: Realm } => {
    const r = make(cls, hall(12, 12, 24));
    const h = r.heroes[0]!;
    Object.assign(h, { y: high, grounded: false, vy: 0 });
    more(r, h);
    return { r, ...play(r, 1.5, (q, t) => ({ primary: t < 0.05, aim: { x: q.x + 0.3, y: 0, z: q.z } }), (q) => q.grounded) };
  };
  it('begins with a fresh press from 2.2 m on, and lands with a ring as wide as the weight', () => {
    for (const w of ['light', 'medium', 'heavy'] as const) {
      const { all } = falls(OF[w], 4);
      const [n] = has(all, 'plunge');
      expect(n!.r).toBe(BURDEN[w].plunge);
      expect(n!.high).toBeGreaterThan(3.5);
    }
    expect(has(falls('warrior', 1.9).all, 'plunge')).toHaveLength(0);
  });
  it('sets off everything that is primed around it, and heavy feet throw farther', () => {
    const [thrown, hurt] = [[] as number[], [] as number[]];
    for (const cls of ['cleric', 'warrior'] as const) {
      const { r, all } = falls(cls, 5, (q, h) => {
        const f = calm(q, 'bones', h.x + 3, h.z);
        prime(f.ail, 'oiled', 9);
        calm(q, 'bones', h.x - 3, h.z);
      });
      const [a, b] = r.foes;
      expect(primed(a!.ail)).toBe(false);
      expect(has(all, 'burst').length).toBeGreaterThan(0);
      thrown.push(Math.hypot(b!.vx, b!.vz));
      hurt.push(1e6 - b!.hp);
    }
    expect(thrown[1]!).toBeGreaterThan(thrown[0]! * 1.3);
    expect(hurt[1]!).toBeGreaterThan(20);
  });
  it('is no trap: who holds the button strikes in the air as always, and who shoots only comes down when aiming beneath', () => {
    const r = make('warrior', hall(12, 12, 24));
    const h = r.heroes[0]!;
    play(r, 0.8, () => ({ primary: true }));
    Object.assign(h, { y: 6, grounded: false, vy: 0 });
    expect(has(play(r, 0.5, () => ({ primary: true })).all, 'plunge')).toHaveLength(0);
    const s = make('ranger', hall(12, 12, 24));
    Object.assign(s.heroes[0]!, { y: 6, grounded: false, vy: 0 });
    const { all } = play(s, 0.5, (q) => ({ primary: true, aim: { x: q.x + 9, y: 1, z: q.z } }));
    expect(has(all, 'plunge')).toHaveLength(0);
    expect(has(all, 'shot').length).toBeGreaterThan(0);
  });
  it('from above, with a stick or a thumb: who shoots comes down when no direction is pressed and nobody is near', () => {
    // No mouse, no direction: this is what a gamepad and a touch screen send.
    const above = { tps: false, forward: 0 } as unknown as Eye;
    const aim = (r: Realm, h: Hero, turn: number | null = null) => aimOf(r.place, above, h, r.foes, { point: null, turn }, 1);
    const drop = (y: number, turn: number | null = null, more: (r: Realm, h: Hero) => void = () => undefined): Log => {
      const r = make('ranger', hall(12, 12, 24));
      const h = r.heroes[0]!;
      Object.assign(h, { y, grounded: false, vy: 0, yaw: 0.7 });
      more(r, h);
      return play(r, 0.3, (q, t) => ({ primary: t < 0.05, aim: aim(r, q, turn) }), (q) => q.m.plunge !== null);
    };
    const down = drop(6).h;
    expect(down.m.plunge).not.toBeNull();
    expect(down.yaw).toBeCloseTo(0.7, 1);
    // A direction, a low hop, or somebody within reach: an arrow, as always.
    expect(drop(6, 0).h.m.plunge).toBeNull();
    expect(drop(1.5).h.m.plunge).toBeNull();
    expect(drop(6, null, (r, h) => void calm(r, 'bones', h.x + 7, h.z)).h.m.plunge).toBeNull();
    const low = make('ranger', hall(12, 12, 24));
    Object.assign(low.heroes[0]!, { y: 1.2, grounded: false });
    expect(aim(low, low.heroes[0]!).y).toBeCloseTo(2.3, 5);
  });
  it('does not go down into a pit', () => {
    const r = make('warrior', gap(3));
    Object.assign(r.heroes[0]!, { x: 7.5 * CELL, y: 6, grounded: false, vy: 0 });
    expect(play(r, 0.1, () => ({ primary: true })).h.m.plunge).toBeNull();
  });
});

describe('the sure blow', () => {
  it('comes after a move, crits, pushes more, and is gone after one', () => {
    const v: number[] = [];
    for (const flow of [0, 1]) {
      const r = make('warrior');
      const h = r.heroes[0]!;
      const f = calm(r, 'bones', h.x + 1.8, h.z);
      h.m.flow = flow;
      const { all } = play(r, 0.45, (q, t) => ({ primary: t < 0.1, aim: { x: q.x + 3, y: 1, z: q.z } }));
      const [n] = has(all, 'hit');
      if (flow) expect(n!.how).toBe('crit');
      expect(has(all, 'flow')).toHaveLength(flow);
      expect(h.m.flow).toBe(0);
      v.push(f.vx);
    }
    expect(v[1]!).toBeGreaterThan(v[0]! * 1.2);
  });
  it('goes along with a shot', () => {
    const r = make('ranger', hall(12, 10));
    const h = r.heroes[0]!;
    calm(r, 'bones', h.x + 14, h.z);
    h.m.flow = 1;
    const { all } = play(r, 0.8, (q, t) => ({ primary: t < 0.1, aim: { x: q.x + 14, y: 1, z: q.z } }));
    expect(has(all, 'hit')[0]!.how).toBe('crit');
  });
  it('lasts longer in medium clothes', () => {
    expect(BURDEN.medium.flow).toBeGreaterThan(BURDEN.light.flow);
  });
});

describe('out of the air', () => {
  it('a primer reaches wider than on the ground', () => {
    const met = [0, 5].map((y) => {
      const r = make('warlock', hall(14, 14, 24));
      const h = r.heroes[0]!;
      const f = calm(r, 'bones', h.x + 8 + 4.6, h.z);
      Object.assign(h, { y, grounded: y === 0, vy: 0 });
      play(r, 0.4, (q) => ({ heavy: true, aim: { x: h.x + 8, y: 0, z: q.z } }));
      return primed(f.ail);
    });
    expect(met).toEqual([false, true]);
  });
});

describe('the end of somebody broken', () => {
  const breaks = (r: Realm, kind: 'ogre' | 'morok', x: number, part = 1): ReturnType<typeof calm> => {
    const f = calm(r, kind, x, 20, 1000);
    f.hp = 1000 * part;
    f.broken = 3;
    f.jar = 1;
    return f;
  };
  it('takes half a second in which nothing hurts, and throws everybody around away', () => {
    const r = make('warrior');
    const h = r.heroes[0]!;
    const f = breaks(r, 'ogre', h.x + 2.4);
    const o = calm(r, 'bones', h.x + 4, h.z + 2.5);
    const { all } = play(r, 0.1, (_, t) => ({ use: t === 0 }));
    expect(has(all, 'finish')).toHaveLength(1);
    expect(r.hurt(h, 50, 1, 0, 900)).toBe(false);
    const rest = play(r, FINISH, () => ({}));
    expect(h.m.finish).toBeNull();
    expect(f.hp).toBeCloseTo(550, 0);
    expect(o.hp).toBeLessThan(o.max);
    expect(Math.hypot(o.vx, o.vz) + Math.hypot(o.x - h.x - 4, o.z - h.z - 2.5)).toBeGreaterThan(0.5);
    expect(has(rest.all, 'boom').length).toBeGreaterThan(0);
  });
  it('is the end for those who have little left, and never for a master with much', () => {
    const r = make('warrior');
    const h = r.heroes[0]!;
    breaks(r, 'ogre', h.x + 2.4, 0.44);
    expect(has(play(r, 0.8, (_, t) => ({ heavy: t === 0 })).all, 'die')).toHaveLength(1);
    const s = make('warrior');
    const m = breaks(s, 'morok', s.heroes[0]!.x + 2.8);
    play(s, 0.8, (_, t) => ({ use: t === 0 }));
    expect(m.hp).toBeCloseTo(850, 0);
    // Not a second time while it is on the ground.
    expect(has(play(s, 0.4, () => ({ use: true })).all, 'finish')).toHaveLength(0);
  });
  it('two together do more', () => {
    const r = make('warrior', hall(), { heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }, { id: 1, cls: 'reaper', name: 'B', local: true }] });
    const [a, b] = r.heroes as [Hero, Hero];
    Object.assign(b, { x: a.x + 4.6, z: a.z });
    const m = breaks(r, 'morok', a.x + 2.4);
    const all: News[] = [];
    for (let t = 0; t < 1.4; t += DT) {
      r.step(DT, { 0: { ...IDLE(m), use: t === 0 }, 1: { ...IDLE(m), use: t > 0.2 && t < 0.22 } });
      all.push(...r.take());
    }
    expect(has(all, 'finish').map((n) => n.duo)).toEqual([false, true]);
    // 15 and 10 percent, each of them times 1.35.
    expect(m.hp).toBeCloseTo(1000 - 250 * 1.35, -1);
  });
});

describe('up from a friend', () => {
  const pair = (one: ClassId, two: ClassId): [Realm, Hero, Hero] => {
    const r = make(one, hall(12, 12, 24), { heroes: [{ id: 0, cls: one, name: 'A', local: true }, { id: 1, cls: two, name: 'B', local: true }] });
    return [r, ...(r.heroes as [Hero, Hero])];
  };
  it('off the shield of a warrior who stands still, high enough for four levels', () => {
    const [r, a, b] = pair('warlock', 'warrior');
    Object.assign(a, { x: b.x - 3, z: b.z });
    let top = 0;
    const all: News[] = [];
    for (let t = 0; t < 2.4; t += DT) {
      r.step(DT, { 0: { ...IDLE(b), x: t > 0.5 && a.x < b.x ? 1 : 0, jump: t > 0.52 && t < 0.54 }, 1: IDLE(a) });
      all.push(...r.take());
      top = Math.max(top, a.y);
    }
    expect(has(all, 'launch')).toHaveLength(1);
    expect(has(all, 'launch')[0]).toMatchObject({ by: 0, from: 1, how: 'shield' });
    expect(top).toBeGreaterThan(4 * RISE);
  });
  it('not off one who fights or walks', () => {
    const [r, a, b] = pair('warlock', 'warrior');
    Object.assign(a, { x: b.x, z: b.z, y: 3, grounded: false });
    const all: News[] = [];
    for (let t = 0; t < 1; t += DT) {
      r.step(DT, { 0: IDLE(b), 1: { ...IDLE({ x: 0, y: 1, z: 0 }), primary: true } });
      all.push(...r.take());
    }
    expect(has(all, 'launch')).toHaveLength(0);
  });
  it('out of the field of a gravimancer, with a jump', () => {
    const [r, a, b] = pair('warlock', 'gravimancer');
    r.zone({ x: a.x, y: 0, z: a.z }, 'stasis', 4, 3, 0, 0, b.id);
    let top = 0;
    const all: News[] = [];
    for (let t = 0; t < 2; t += DT) {
      r.step(DT, { 0: { ...IDLE(b), jump: t > 0.3 && t < 0.32 }, 1: IDLE(a) });
      all.push(...r.take());
      top = Math.max(top, a.y);
    }
    expect(has(all, 'launch')[0]).toMatchObject({ by: 0, from: 1, how: 'field' });
    expect(top).toBeGreaterThan(7.6);
  });
});

describe('what is around a body', () => {
  it('knows the wall beside it, and the edge in front of it', () => {
    const p = block(2);
    const b = { x: 7 * CELL - 0.8, y: 0, z: 22, r: 0.42, h: 1.8 };
    expect(faceAt(p, b)!.nx).toBeCloseTo(-1, 2);
    expect(faceAt(p, { ...b, x: 20 })).toBeNull();
    expect(ledgeAt(p, { ...b, y: 1.6 }, 2.75, 1, 0, 0.5)).toMatchObject({ y: 2 * RISE });
    expect(ledgeAt(p, { ...b, y: 0 }, 2.75, 1, 0, 0.5)).toBeNull();
    expect(ledgeAt(p, { ...b, y: 1.6 }, 2.75, -1, 0, 0.5)).toBeNull();
  });
});

describe('nobody is safe where one cannot walk', () => {
  /** A hero on a block without stairs, who does nothing, and somebody below. */
  const siege = (levels: number, kind: FoeKind, seconds: number, wish: (h: Hero, r: Realm) => Partial<Input> = () => ({})): { r: Realm; f: Foe; all: News[]; acts: string[] } => {
    const p = block(levels);
    for (let i = 0; i < p.level.length; i++) if (p.level[i]) p.loft[i] = 1;
    const r = make('warrior', p);
    const h = r.heroes[0]!;
    Object.assign(h, { x: 7 * CELL + 2.4, y: levels * RISE, z: 22, hp: 1e6 });
    const f = r.spawn(kind, 5 * CELL, 0, 23)!;
    Object.assign(f, { act: 'walk', hp: 1e6, max: 1e6 });
    const acts: string[] = [];
    const all: News[] = [];
    for (let t = 0; t < seconds; t += DT) {
      r.step(DT, { 0: { ...IDLE({ x: h.x + 4, y: h.y + 1, z: h.z }), ...wish(h, r) } });
      if (acts[acts.length - 1] !== f.act) acts.push(f.act);
      all.push(...r.take());
    }
    return { r, f, all, acts };
  };
  it('light ones wait a moment at the foot of the wall and climb', () => {
    for (const [kind, levels] of [['bones', 2], ['hound', 1], ['crawler', 3], ['husk', 2]] as const) {
      const { f, acts } = siege(levels, kind, 9);
      expect(acts).toContain('climb');
      expect(f.y).toBeGreaterThan(levels * RISE - 0.3);
    }
  });
  it('not at once: there is time to see it coming, and to strike it off the wall', () => {
    const p = block(2);
    const r = make('warrior', p);
    Object.assign(r.heroes[0]!, { x: 7 * CELL + 2.4, y: 2 * RISE, z: 22, hp: 1e6 });
    const f = r.spawn('bones', 6.6 * CELL, 0, 22)!;
    Object.assign(f, { act: 'walk', hp: 1e6, max: 1e6 });
    let t = 0;
    for (; t < 5 && f.act !== 'climb'; t += DT) r.step(DT, {});
    expect(t).toBeGreaterThan(0.7);
    expect(t).toBeLessThan(3.5);
    for (let i = 0; i < 30; i++) r.step(DT, {});
    expect(f.y).toBeGreaterThan(0.8);
    r.harm(f, 10, r.heroes[0]!, { dx: -1, dz: 0, push: 500, up: 60 });
    const y = f.y;
    for (let i = 0; i < 40; i++) r.step(DT, {});
    expect(f.act).not.toBe('climb');
    expect(f.y).toBeLessThan(y - 0.6);
  });
  it('heavy ones throw rocks, which can be got out of the way of', () => {
    for (const kind of ['sentinel', 'knight'] as const) {
      const still = siege(2, kind, 9);
      expect(still.acts).not.toContain('climb');
      expect(has(still.all, 'omen').length).toBeGreaterThan(0);
      expect(has(still.all, 'hurt').length).toBeGreaterThan(0);
      const quick = siege(2, kind, 9, (h, r) => ({ z: r.omens[0] ? (h.z < r.omens[0].z || h.z > 36 ? -1 : 1) : 0 }));
      expect(has(quick.all, 'omen').length).toBeGreaterThan(0);
      expect(has(quick.all, 'hurt').length).toBe(0);
    }
  });
  it('from where nobody climbs up, those with hands throw stones', () => {
    const { all, acts } = siege(5, 'bones', 12);
    expect(acts).not.toContain('climb');
    expect(has(all, 'omen').length).toBeGreaterThan(0);
  });
  it('light ones jump over a pit', () => {
    const r = make('warrior', gap(2));
    Object.assign(r.heroes[0]!, { x: 10 * CELL, hp: 1e6 });
    const f = r.spawn('bones', 4 * CELL, 0, 22)!;
    Object.assign(f, { act: 'walk', hp: 1e6, max: 1e6 });
    for (let t = 0; t < 8 && !(f.grounded && f.x > 8 * CELL); t += DT) r.step(DT, {});
    expect(f.x).toBeGreaterThan(8 * CELL);
    expect(f.hp).toBeGreaterThan(9e5);
  });
  it('whoever is in the air counts as standing where they come down', () => {
    const p = block(2);
    const r = make('warrior', p);
    const h = r.heroes[0]!;
    Object.assign(h, { x: 6 * CELL + 3, y: 5, z: 22, vx: 8, vy: 4, grounded: false });
    expect(feetOf(r, h).x).toBeGreaterThan(7 * CELL);
    Object.assign(h, { x: 6 * CELL + 3, y: 0, vy: 0, grounded: true });
    expect(feetOf(r, h).x).toBe(h.x);
    const q = make('warrior', gap(3));
    Object.assign(q.heroes[0]!, { x: 7.5 * CELL, y: 3, vy: 0, grounded: false });
    expect(feetOf(q, q.heroes[0]!)).toMatchObject({ x: q.heroes[0]!.safe.x });
  });
});

describe('a leap from above', () => {
  for (const kind of ['spider', 'hound'] as const)
    it(`${kind}: comes down at the hero and not far behind it, where there is a pit`, () => {
      const p = block(3);
      for (let k = 1; k <= 10; k++) for (let i = 2; i <= 4; i++) p.kind[cell(p, i, k)] = PIT;
      const r = make('warrior', p);
      const h = r.heroes[0]!;
      const x = 25.2;
      Object.assign(h, { x, y: 0, z: 22 });
      const f = r.spawn(kind, 29, 3 * RISE, 22)!;
      Object.assign(f, { act: 'wind', mode: 0, t: 0, long: 0.4, target: h.id, hp: 1e6, max: 1e6 });
      let [leapt, down] = [false, null as { x: number; z: number } | null];
      play(r, 8, () => {
        Object.assign(h, { x, z: 22, vx: 0, vz: 0, hp: h.max, thrown: 0 });
        if (f.act === 'hit' && !f.grounded && f.y > 2) leapt = true;
        if (leapt && !down && f.grounded) down = { x: f.x, z: f.z };
        return {};
      }, () => !!down);
      expect(leapt).toBe(true);
      expect(Math.hypot(down!.x - x, down!.z - 22)).toBeLessThan(2.4);
      expect(r.foes).toContain(f);
    });
});

describe('over the line', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  class Friend {
    readonly party: Party;
    readonly heard: News[] = [];
    wish: (h: Hero, t: number) => Partial<Input> = () => ({});
    private t = 0;
    constructor(name: string, web: Web, cls: ClassId, place: Place, slow = 0) {
      this.party = new Party({
        adapter: async () => web.adapter(), me: { token: `secret of ${name}`, name }, cls, changed: () => {}, over: () => {},
        desk: { stone: plainStone(4), module: 'expedition', seals: [], config: { ...PRESETS.standard }, lit: false },
        // Everybody stands in the same yard, made for this.
        load: async (r) => {
          if (slow) await new Promise((go) => setTimeout(go, slow));
          Object.assign(r.place, place);
        },
      });
      setInterval(() => {
        const h = this.me;
        this.t += 1 / 60;
        if (h) this.party.frame(1 / 60, { ...IDLE({ x: h.x + 4, y: h.y + 1, z: h.z }), ...this.wish(h, this.t) });
        this.heard.push(...this.party.news());
      }, 1000 / 60);
    }
    get me(): Hero | undefined {
      return this.party.realm?.hero(this.party.seat);
    }
    of(seat: number): Hero {
      return this.party.realm!.hero(seat)!;
    }
    go(wish: (h: Hero, t: number) => Partial<Input>): void {
      this.t = 0;
      this.wish = wish;
    }
  }
  const yard = async (place: Place, cls: ClassId = 'warlock'): Promise<[Friend, Friend]> => {
    const web = new Web();
    const [a, b] = [new Friend('A', web, 'warrior', place), new Friend('B', web, cls, place)];
    a.party.solo();
    await pass(300);
    void a.party.open();
    await pass(200);
    void b.party.join(a.party.code!);
    await pass(1200);
    for (const [seat, h] of [[0, a.of(0)], [1, a.of(1)]] as const) a.party.realm!.bring(h, { x: place.start.x, y: place.start.y, z: place.start.z - seat * 3 });
    await pass(400);
    return [a, b];
  };
  it('somebody who still loads while the host sets everybody down comes in at that place', async () => {
    const web = new Web();
    const place = block(2);
    const [a, b] = [new Friend('A', web, 'warrior', place), new Friend('B', web, 'warlock', place, 1500)];
    a.party.solo();
    await pass(300);
    void a.party.open();
    await pass(200);
    void b.party.join(a.party.code!);
    await pass(700);
    expect(b.party.live).toBe(false);
    const door = { x: place.start.x + 3, y: place.start.y, z: place.start.z - 9 };
    a.party.realm!.bring(a.of(1), door);
    await pass(2500);
    expect(b.party.live).toBe(true);
    for (const h of [b.me!, a.of(1)]) expect(Math.hypot(h.x - door.x, h.z - door.z)).toBeLessThan(0.5);
  });
  it('a guest pulls itself up at once, and the host and the friend see the same', async () => {
    const [a, b] = await yard(block(2));
    const jump = once();
    b.go((h) => ({ x: h.x < 32 ? 1 : 0, jump: jump(h.x > 26.4), held: true }));
    let hung = false;
    for (let t = 0; t < 2000; t += 50) {
      await pass(50);
      hung ||= !!a.of(1).m.climb;
    }
    expect(b.me!.y).toBeCloseTo(2 * RISE, 1);
    expect(hung).toBe(true);
    expect(a.of(1).m.climb).toBeNull();
    expect(Math.hypot(a.of(1).x - b.me!.x, a.of(1).y - b.me!.y)).toBeLessThan(0.3);
    // Once for everybody, not twice for the one who did it.
    for (const f of [a, b]) expect(has(f.heard, 'climb')).toHaveLength(1);
  });
  it('kick, dash and plunge of a guest: the blast is reckoned by the host, once', async () => {
    const [a, b] = await yard(hall(12, 10, 24), 'warrior');
    const f = calm(a.party.realm!, 'bones', a.of(1).x + 2.5, a.of(1).z);
    await pass(300);
    b.party.realm!.bring(b.me!, b.me!);
    Object.assign(b.me!, { y: b.me!.y + 5, vy: 0, grounded: false });
    b.me!.m.sprung = true;
    b.go((_, t) => ({ primary: t < 0.06, aim: { x: b.me!.x + 0.2, y: 0, z: b.me!.z } }));
    await pass(900);
    for (const q of [a, b]) expect(has(q.heard, 'plunge'), q === a ? 'host' : 'guest').toHaveLength(1);
    expect(f.hp).toBeLessThan(1e6);
    expect(b.me!.m.plunge).toBeNull();
    expect(a.of(1).m.plunge).toBeNull();
    const hits = has(b.heard, 'hit').length;
    expect(hits).toBeGreaterThan(0);
  });
  it('two end somebody together: both browsers know it, whoever is first', async () => {
    for (const first of [0, 1]) {
      const [a, b] = await yard(hall(12, 10, 24), 'reaper');
      const f = calm(a.party.realm!, 'morok', a.of(0).x + 2.6, a.of(0).z - 1.5, 1000);
      Object.assign(f, { broken: 3, jar: 1 });
      await pass(300);
      [a, b].forEach((q, i) => q.go((_, t) => ({ use: i === first ? t < 0.05 : t > 0.25 && t < 0.3 })));
      let [mine, theirs] = [false, false];
      for (let t = 0; t < 1200; t += 16) {
        await pass(16);
        mine ||= !!a.me!.m.finish?.duo;
        theirs ||= !!b.me!.m.finish?.duo;
      }
      expect([mine, theirs], `seat ${first} first`).toEqual([true, true]);
      expect(f.hp).toBeLessThan(1000 - 250);
    }
  });
  it('a guest ends somebody broken, and nothing hurts it meanwhile at the host', async () => {
    const [a, b] = await yard(hall(12, 10, 24), 'warrior');
    const r = a.party.realm!;
    const f = calm(r, 'ogre', a.of(1).x + 2.4, a.of(1).z, 1000);
    Object.assign(f, { broken: 4, jar: 1 });
    await pass(400);
    b.go((_, t) => ({ use: t < 0.03 }));
    await pass(280);
    expect(a.of(1).m.finish).not.toBeNull();
    expect(r.hurt(a.of(1), 40, 1, 0, 300)).toBe(false);
    await pass(900);
    expect(f.hp).toBeCloseTo(550, 0);
    for (const q of [a, b]) expect(has(q.heard, 'finish')).toHaveLength(1);
  });
  it('a guest is thrown up off the shield of the host', async () => {
    const [a, b] = await yard(hall(12, 12, 24));
    b.go((h, t) => ({ z: h.z < a.of(0).z ? 1 : 0, jump: t > 0.2 && t < 0.22 }));
    let top = 0;
    for (let t = 0; t < 2200; t += 50) {
      await pass(50);
      top = Math.max(top, a.of(1).y);
    }
    expect(has(b.heard, 'launch')).toHaveLength(1);
    expect(has(a.heard, 'launch')).toHaveLength(1);
    expect(top).toBeGreaterThan(7);
  });
  it('a chain that the host lets down pulls the guest up, and whoever comes later finds it hanging', async () => {
    const p = block(2);
    p.lifts.push({ x: 27, y: 0, z: 22, to: { x: 29.4, y: 2 * RISE, z: 22 } } as Place['lifts'][number]);
    const [a, b] = await yard(p);
    const r = a.party.realm!;
    r.bring(a.of(0), { x: 29.4, y: 2 * RISE, z: 22.4 });
    r.bring(a.of(1), { x: 26.4, y: 0, z: 22 });
    await pass(400);
    a.go((_, t) => ({ use: t < 0.03 }));
    await pass(400);
    expect(usedUp(b.party.realm!).lifts).toEqual([0]);
    b.go((_, t) => ({ use: t < 0.03 }));
    let hung = false;
    for (let t = 0; t < 1600; t += 40) {
      await pass(40);
      hung ||= !!a.of(1).m.climb?.chain;
    }
    expect(hung).toBe(true);
    expect(b.me!.y).toBeCloseTo(2 * RISE, 1);
    expect(a.of(1).y).toBeCloseTo(2 * RISE, 1);
    for (const q of [a, b]) expect(has(q.heard, 'launch')).toHaveLength(1);
  });
  it('the host believes no leap across the map and no kicks without end', async () => {
    const [a, b] = await yard(hall(16, 12, 24));
    const was = { x: a.of(1).x, z: a.of(1).z };
    Object.assign(b.me!, { x: b.me!.x + 40, ox: b.me!.x + 40 });
    await pass(300);
    expect(Math.hypot(a.of(1).x - was.x, a.of(1).z - was.z)).toBeLessThan(3);
    await pass(300);
    expect(Math.hypot(b.me!.x - was.x, b.me!.z - was.z)).toBeLessThan(3);
    const h = a.of(1);
    const kick = { k: 'kick', at: { x: h.x, y: h.y + 3, z: h.z }, nx: 1, nz: 0 } as const;
    for (let i = 0; i < 9; i++) does(a.party.realm!, h, kick);
    expect(has(a.party.realm!.take(), 'kick').length).toBeLessThanOrEqual(BURDEN.light.kicks + 1);
  });
});

describe('in all lands', () => {
  for (const biome of BIOMES)
    it(`${biome}: nobody gets into the stone, hangs in the air or is stuck`, () => {
      const r = new Realm({ place: dig({ seed: 5, biome, tier: 3 }), heroes: (['warlock', 'cleric', 'warrior', 'reaper'] as const).map((cls, id) => ({ id, cls, name: cls, local: true })), seed: 3, mode: 'depths' });
      // The place of the realm, not the one that was dug: a plunge may break a hidden wall open.
      const p = r.place;
      r.foes.length = 0;
      const rnd = dice(biome.length * 77 + 3);
      const spots: Spot[] = [];
      for (let i = 0; i < p.kind.length && spots.length < 4000; i++) if (p.kind[i] === FLOOR) spots.push({ x: ((i % p.w) + 0.5) * CELL, y: 0, z: (Math.floor(i / p.w) + 0.5) * CELL });
      const wish = r.heroes.map(() => ({ x: 0, z: 0, t: 0, still: 0 }));
      const moves = new Map<string, number>();
      for (let n = 0; n < 5400; n++) {
        const all: Record<number, Input> = {};
        for (const h of r.heroes) {
          const w = wish[h.id]!;
          h.hp = h.max;
          h.m.charges = Math.max(h.m.charges, 1);
          if (n % 900 === 0) {
            // Not into a gate that has fallen meanwhile, because somebody came to the master.
            let at = spots[Math.floor(rnd() * spots.length)]!;
            while (!Number.isFinite(floorAt(p, at.x, at.z))) at = spots[Math.floor(rnd() * spots.length)]!;
            r.bring(h, { ...at, y: floorAt(p, at.x, at.z) });
          }
          if ((w.t -= DT) <= 0) {
            const way = rnd() * Math.PI * 2;
            Object.assign(w, { t: 0.3 + rnd() * 1.4, x: Math.cos(way), z: Math.sin(way) });
          }
          all[h.id] = { ...IDLE({ x: h.x + w.x * 5, y: h.y + (rnd() < 0.3 ? -3 : 1), z: h.z + w.z * 5 }), x: w.x, z: w.z, held: true, climbs: 'always', sprint: rnd() < 0.7, jump: rnd() < 0.06, roll: rnd() < 0.03, primary: h.grounded ? false : rnd() < 0.03 };
        }
        r.step(DT, all);
        for (const e of r.take()) moves.set(e.e, (moves.get(e.e) ?? 0) + 1);
        for (const h of r.heroes) {
          const f = floorAt(p, h.x, h.z);
          const where = `${h.cls} step ${n} at ${h.x.toFixed(2)} ${h.y.toFixed(2)} ${h.z.toFixed(2)}, floor ${f.toFixed(2)}`;
          expect(Number.isFinite(h.x + h.y + h.z), where).toBe(true);
          if (h.m.climb) continue;
          if (!Number.isFinite(f)) expect.fail(`in the rock: ${where}`);
          const w = wish[h.id]!;
          if (h.y < f - 0.05 && kindAt(p, h.x, h.z) !== PIT) expect.fail(`under the ground: ${where}`);
          // In the air without falling or rising.
          w.still = !h.grounded && Math.abs(h.y - h.oy) < 1e-4 && h.m.dash <= 0 ? w.still + 1 : 0;
          if (w.still > 45) expect.fail(`hangs: ${where}`);
        }
      }
      for (const e of ['jump', 'climb', 'dash', 'kick'] as const) expect(moves.get(e) ?? 0, e).toBeGreaterThan(0);
    });
});

describe('the aim takes what can be shot down', () => {
  const eye = new Eye();
  const p = hall(12, 12, 24);
  const at = { x: 24, y: 0, z: 24 };
  eye.update(p, { ...at, yaw: 0, vx: 0, vz: 0, fast: false }, at, 0.016, { calm: true, wide: 1.6 });
  // Exactly where the pointer looks through, some way up in the air.
  const q = eye.ray(0.2, 0.3, 1.6);
  const t = (4 - q.y) / q.dy;
  const bowl = { x: q.x + q.dx * t, y: 4, z: q.z + q.dz * t, r: 0.6 };
  it('a bowl under the pointer, but somebody before something', () => {
    const r = make('ranger', p);
    Object.assign(r.heroes[0]!, at);
    const wish = { point: { u: 0.2, v: 0.3 }, turn: null };
    expect(aimOf(p, eye, r.heroes[0]!, [], wish, 1.6).y).toBeLessThan(2);
    const a = aimOf(p, eye, r.heroes[0]!, [], wish, 1.6, [bowl]);
    expect(a.id).toBe(-1);
    expect(a.y).toBeGreaterThan(3.4);
    const g = eye.ray(0.2, 0.3, 1.6);
    const k = (1 - g.y) / g.dy;
    const f = r.spawn('bones', g.x + g.dx * k, 0, g.z + g.dz * k)!;
    expect(aimOf(p, eye, r.heroes[0]!, [f], wish, 1.6, [bowl]).id).toBe(f.id);
  });
});
