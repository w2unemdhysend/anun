import { describe, expect, it } from 'vitest';
import { crossed, near3 } from '../alchemy/beams';
import { ground } from '../alchemy/surfaces';
import { PATH_IDS, PATHS, pathsOf } from '../classes/paths';
import { draw, gains, ITEMS } from '../items/items';
import { MOST_FOES } from '../config/caps';
import { AFFIXES } from '../enemies/champions';
import { body, step } from '../physics/body';
import { CLASSES, PLANS } from '../player/classes';
import { rayOf } from '../player/weave';
import { FOES, isBoss, LETTER } from '../realm/kinds';
import { FLASKS, G } from '../realm/realm';
import { TIERS } from '../../../perf/tiers';
import { LANDS } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { BIOMES, CELL, FLOOR, PIT, RISE, VOID } from '../world/plan';
import { LOW_PULL, STEAM_EVERY } from '../world/nature';
import { reach } from '../world/ways';
import { calm, DT, east, has, make, run } from './act';
import { hall } from './hall';

describe('fourteen lands', () => {
  it('are all in the registry, each with somebody who lives there and a master', () => {
    expect(BIOMES).toHaveLength(14);
    expect(LANDS.map((b) => b.id)).toEqual([...BIOMES]);
    for (const b of LANDS) {
      expect(BIOMES, b.id).toContain(b.from);
      expect(b.from, b.id).not.toBe(b.id);
      for (const l of b.crowd.join('')) expect(LETTER[l], `${b.id}: ${l}`).toBeDefined();
      expect(b.crowd.length, b.id).toBeGreaterThan(5);
    }
    // Halls below the ground, and at least eight lands under the sky.
    expect(LANDS.filter((b) => b.open).length).toBeGreaterThanOrEqual(8);
    expect(new Set(LANDS.map((b) => b.bed)).size).toBe(14);
    expect(new Set(LANDS.map((b) => b.boss)).size).toBeGreaterThanOrEqual(5);
  });

  const some = [1, 2, 3].flatMap((n) => LANDS.map((b) => ({ b, p: dig({ biome: b.id, tier: n * 3, seed: 611 * n + 5 }) })));
  it('have what they are known for', () => {
    for (const { b, p } of some) {
      const n = b.nature;
      const why = `${b.id} ${p.tier}`;
      if (n.shore || n.flood || (n.pools ?? 0) > 1) expect(p.water.length, why).toBeGreaterThan(0);
      if (n.brush) expect(p.brush.length, why).toBeGreaterThan(0);
      if ((n.pods ?? 0) > 1) expect(p.pods.length, why).toBeGreaterThan(0);
      if (n.caps) expect(p.pads.some((q) => q.look === 'cap'), why).toBe(true);
      if (n.low) expect(p.low.length, why).toBeGreaterThan(0);
      if (n.gears) expect(p.gears.length, why).toBeGreaterThan(0);
      if (n.steams) expect(p.steams.length, why).toBeGreaterThan(0);
      if ((n.ice ?? 0) > 1) expect(p.ice.length, why).toBeGreaterThan(0);
      expect(p.keeper, why).not.toBeNull();
      // Something to be thrown against, even where there are no walls.
      if (b.open) expect(p.decor.filter((q) => q.kind === b.pillar).length, why).toBeGreaterThan(9);
    }
  });

  it('begin in the land in front of them, and one walks from one into the other', () => {
    for (const { b, p } of some) {
      const at = (q: { x: number; z: number }) => p.zone[Math.floor(q.z / CELL) * p.w + Math.floor(q.x / CELL)];
      expect(p.from).toBe(b.from);
      expect(at(p.start)).toBe(1);
      expect(at(p.boss!)).toBe(0);
      expect(p.pass.length, b.id).toBeGreaterThan(1);
      const from = reach(p, p.start.x, p.start.z);
      for (const g of p.pass) expect(from.cell(g.i, g.k), b.id).toBe(true);
    }
  });

  it('leave the sky open where there is one, but not over a tunnel between two lands', () => {
    for (const { b, p } of some) {
      const c = Math.floor(p.boss!.z / CELL) * p.w + Math.floor(p.boss!.x / CELL);
      const up = p.high[c]! - p.boss!.y;
      if (b.open) expect(up, b.id).toBeGreaterThan(20);
      else expect(up, b.id).toBeLessThan(15.1);
      for (const g of p.pass) expect(p.high[g.k * p.w + g.i]! - p.level[g.k * p.w + g.i]! * RISE, b.id).toBeLessThan(9);
    }
  });

  it('have nothing under the bridges between the stars', () => {
    const p = some.find((q) => q.b.id === 'astral')!.p;
    let [open, drop] = [0, 0];
    for (let c = 0; c < p.kind.length; c++) {
      if (p.kind[c] !== FLOOR || p.room[c] !== -1 || p.zone[c] === 1 || p.high[c]! - p.level[c]! * RISE < 12) continue;
      for (const d of [1, -1, p.w, -p.w]) {
        if (p.kind[c + d] === PIT) drop++;
        if (p.kind[c + d] === VOID) open++;
      }
    }
    expect(drop).toBeGreaterThan(20);
    expect(open).toBe(0);
    expect(p.deep).toBeGreaterThan(8);
  });
});

describe('the ground itself', () => {
  it('wets whoever walks through water, and nobody beside it', () => {
    const p = hall();
    p.water.push({ x: 20, y: 0, z: 20, r: 4, w: 0, d: 0 });
    const r = make('warrior', p);
    const [inside, outside] = [calm(r, 'bones', 22, 20), calm(r, 'bones', 30, 20)];
    run(r, 0.3);
    expect(inside.ail.wet).toBeGreaterThan(0);
    expect(outside.ail.wet).toBe(0);
  });

  it('burns where it is dry: fire runs from one patch to the next, and leaves nothing behind', () => {
    const p = hall();
    p.brush.push({ x: 20, y: 0, z: 26, r: 2 }, { x: 24.5, y: 0, z: 26, r: 2 }, { x: 38, y: 0, z: 38, r: 2 });
    const r = make('warrior', p);
    const d = calm(r, 'bones', 24.5, 26);
    ground(r, 'fire', { x: 20, y: 0, z: 26 }, 1, r.heroes[0]!);
    const all = run(r, 12);
    expect(has(all, 'react').some((n) => n.what === 'blaze')).toBe(true);
    expect(r.brush).toEqual([2, 2, 0]);
    expect(d.hp).toBeLessThan(d.max);
  });

  it('throws up from the cap of a mushroom as from any vent', () => {
    const p = hall();
    p.pads.push({ x: 24, y: 0, z: 20, to: { x: 32, y: 0, z: 20 }, over: 4, look: 'cap' });
    const r = make('warrior', p);
    let top = 0;
    const all = run(r, 2, (h) => ((top = Math.max(top, h.y)), { x: h.x < 24 && h.grounded ? 1 : 0 }));
    expect(has(all, 'pad')).toHaveLength(1);
    expect(top).toBeCloseTo(4, 0);
  });

  it('pulls less in an eddy between the stars', () => {
    const p = hall(10, 10, 40);
    const high = (low: boolean) => {
      const q = { ...p, low: low ? [{ x: 20, y: 0, z: 20, r: 5 }] : [] };
      const b = Object.assign(body({ x: 20, y: 0, z: 20, r: 0.4, h: 1.8, mass: 80 }), { vy: 9, grounded: false });
      let top = 0;
      for (let t = 0; t < 3; t += DT) (step(q, b, DT, G), (top = Math.max(top, b.y)));
      return top;
    };
    expect(high(true) / high(false)).toBeCloseTo(1 / LOW_PULL, 1);
  });

  it('takes along whoever stands on a wheel, and whoever jumps off keeps the speed', () => {
    const p = hall();
    p.gears.push({ x: 24, y: 0, z: 24, r: 6, spin: 0.8 });
    const b = body({ x: 28, y: 0, z: 24, r: 0.4, h: 1.8, mass: 80 });
    for (let t = 0; t < 0.5; t += DT) step(p, b, DT, G);
    // Around the middle, as far from it as before, about as fast as the rim there.
    expect(Math.hypot(b.vx, b.vz)).toBeCloseTo(0.8 * 4, 0);
    expect(b.z).toBeGreaterThan(24.8);
    Object.assign(b, { vy: 6, grounded: false });
    const v = Math.hypot(b.vx, b.vz);
    for (let t = 0; t < 0.2; t += DT) step(p, b, DT, G);
    expect(Math.hypot(b.vx, b.vz)).toBeGreaterThan(v * 0.9);
  });

  it('blows steam in turns, which scalds and wets', () => {
    const p = hall();
    p.steams.push({ x: 24, y: 0, z: 20, at: 0 });
    const r = make('warrior', p);
    const d = calm(r, 'bones', 24, 20);
    run(r, STEAM_EVERY + 1);
    expect(d.ail.wet).toBeGreaterThan(0);
    expect(d.hp).toBeLessThan(d.max);
  });

  it('bursts pods, and what comes out of them burns', () => {
    const p = hall();
    p.pods.push({ x: 24, y: 0, z: 20 });
    const r = make('warrior', p);
    const d = calm(r, 'bones', 25, 21);
    r.smash(24, 0, 20, 1, r.heroes[0]!);
    run(r, 0.6);
    expect(r.pods).toEqual([false]);
    expect(d.ail.oiled).toBeGreaterThan(0);
    ground(r, 'fire', { x: 24, y: 0, z: 20 }, 1, r.heroes[0]!);
    const all = run(r, 0.5);
    expect(has(all, 'react').some((n) => n.what === 'blaze')).toBe(true);
    expect(d.y > 0 || Math.hypot(d.vx, d.vz) > 0.5 || d.x > 25.3).toBe(true);
  });
});

describe('primers and detonators', () => {
  it('go off together: more harm, a throw, and everybody around gets some of it', () => {
    const blow = (oiled: boolean) => {
      const r = make('warlock');
      const [a, b] = [calm(r, 'bones', 24, 20), calm(r, 'bones', 26, 21.5)];
      if (oiled) a.ail.oiled = 5;
      const all = run(r, 1, (h, t) => ({ special: t < 0.1, ...east(h) }));
      return { all, lost: a.max - a.hp, beside: b.max - b.hp, ail: a.ail.oiled };
    };
    const [dry, wet] = [blow(false), blow(true)];
    expect(has(dry.all, 'burst')).toHaveLength(0);
    expect(has(wet.all, 'burst')[0]!.ails).toEqual(['oiled']);
    expect(wet.lost).toBeGreaterThan(dry.lost * 1.4);
    expect(wet.beside).toBeGreaterThan(dry.beside);
    expect(wet.ail).toBe(0);
  });

  it('run from one primed body to the next', () => {
    const r = make('ranger');
    // Too far apart for the shot itself: only the first one stands in its way.
    const row = [calm(r, 'bones', 26, 20), calm(r, 'bones', 28, 22), calm(r, 'bones', 30, 24)];
    for (const f of row) f.ail.marked = 5;
    const all = run(r, 1.6, (h, t) => ({ special: t < 0.1, ...east(h, 9) }));
    expect(has(all, 'burst').length).toBe(3);
  });

  it('work across heroes: one primes, another one sets it off', () => {
    const r = make('ranger', hall(), { heroes: [{ id: 0, cls: 'ranger', name: 'A', local: true }, { id: 1, cls: 'cleric', name: 'B', local: false }] });
    const f = calm(r, 'bones', 25, 20);
    const all = run(r, 0.8, (h, t) => ({ heavy: t < 0.1, ...east(h, 6) }));
    expect(f.ail.chilled).toBeGreaterThan(0);
    const other = r.heroes[1]!;
    Object.assign(other, { x: 20, z: 24, aim: { x: f.x, y: 0, z: f.z } });
    r.begin(other, 'special');
    all.push(...run(r, 1));
    expect(has(all, 'burst').some((n) => n.by === 1)).toBe(true);
  });

  it('are in the hands of every class', () => {
    for (const cls of CLASSES) {
      const { primary, heavy, special } = PLANS[cls];
      expect([primary, heavy, special].filter((s) => s.det).length, cls).toBe(1);
      if (cls !== 'weaver') expect([heavy, special].filter((s) => s.ail && !s.det).length, cls).toBe(1);
    }
  });
});

describe('elements on the ground', () => {
  const pool = () => {
    const p = hall();
    p.water.push({ x: 24, y: 0, z: 20, r: 7, w: 0, d: 0 });
    return p;
  };
  it('frost on water is a floor one slides on', () => {
    const r = make('weaver', pool());
    const d = calm(r, 'bones', 25, 20);
    run(r, 0.2);
    ground(r, 'frost', { x: 24, y: 0, z: 20 }, 2, r.heroes[0]!);
    const all = run(r, 0.2);
    expect(has(all, 'react')[0]!.what).toBe('slick');
    expect(r.place.ice.some((q) => Math.hypot(q.x - 24, q.z - 20) < q.r && q.r > 2.5)).toBe(true);
    expect(d.ail.chilled).toBeGreaterThan(0);
  });
  it('lightning in water finds everybody who is wet', () => {
    const r = make('weaver', pool());
    const wet = [calm(r, 'bones', 20, 23), calm(r, 'bones', 25, 20), calm(r, 'bones', 29, 22)];
    const dry = calm(r, 'bones', 36, 20);
    run(r, 0.2);
    ground(r, 'storm', { x: 24, y: 0, z: 20 }, 1, r.heroes[0]!);
    const all = run(r, 0.2);
    expect(has(all, 'react').some((n) => n.what === 'cascade')).toBe(true);
    for (const f of wet) expect(f.hp).toBeLessThan(f.max);
    expect(dry.hp).toBe(dry.max);
  });
  it('fire on water is steam: it scalds, and whoever stands in it cannot aim', () => {
    const r = make('weaver', pool());
    const a = calm(r, 'archer', 25, 20);
    run(r, 0.2);
    ground(r, 'fire', { x: 24, y: 0, z: 20 }, 1, r.heroes[0]!);
    const all = run(r, 1);
    expect(has(all, 'react').some((n) => n.what === 'steam')).toBe(true);
    expect(r.zones.some((z) => z.kind === 'steam')).toBe(true);
    expect(a.blind).toBeGreaterThan(0);
    expect(a.hp).toBeLessThan(a.max);
    // It does not shoot out of there, however long it had time for it.
    Object.assign(a, { act: 'walk', rest: 0, t: 0 });
    expect(has(run(r, 1.5), 'shot').filter((n) => n.s.by < 0)).toHaveLength(0);
  });
  it('fire on oil throws everybody up', () => {
    const r = make('warlock');
    const d = calm(r, 'bones', 25, 20);
    r.zone({ x: 24, y: 0, z: 20 }, 'oil', 3, 6, 0, 0, 0);
    run(r, 0.5);
    expect(d.ail.oiled).toBeGreaterThan(0);
    ground(r, 'fire', { x: 24, y: 0, z: 20 }, 1, r.heroes[0]!);
    let top = 0;
    const all: ReturnType<typeof run> = [];
    for (let i = 0; i < 40; i++) (all.push(...run(r, DT)), (top = Math.max(top, d.y)));
    expect(has(all, 'react').some((n) => n.what === 'blaze')).toBe(true);
    expect(r.zones.some((z) => z.kind === 'oil')).toBe(false);
    expect(top).toBeGreaterThan(0.5);
  });
  it('are woven by the spellweaver alone, and two waters are oil', () => {
    expect(rayOf(['water', 'water'])).toBe('oil');
    expect(rayOf(['water', 'water', 'frost'])).toBe('water');
    expect(rayOf(['fire', 'storm', 'storm'])).toBe('storm');
    const r = make('warrior');
    run(r, 0.2, () => ({ element: 'fire' }));
    expect(r.heroes[0]!.weave).toEqual([]);
  });
});

describe('two beams', () => {
  it('are as near as their nearest points', () => {
    const at = near3({ x: 0, y: 1, z: 0 }, { x: 10, y: 1, z: 0 }, { x: 5, y: 1.4, z: -5 }, { x: 5, y: 1.4, z: 5 });
    expect(at.gap).toBeCloseTo(0.4, 5);
    expect(at.x).toBeCloseTo(5, 5);
    expect(at.y).toBeCloseTo(1.2, 5);
    // Side by side they never meet, and neither do two that end before they would.
    expect(near3({ x: 0, y: 1, z: 0 }, { x: 10, y: 1, z: 0 }, { x: 0, y: 1, z: 2 }, { x: 10, y: 1, z: 2 }).gap).toBeCloseTo(2, 5);
    expect(near3({ x: 0, y: 1, z: 0 }, { x: 3, y: 1, z: 0 }, { x: 5, y: 1, z: -5 }, { x: 5, y: 1, z: 5 }).gap).toBeCloseTo(2, 5);
  });
  it('need time to become something, and it stands where they cross', () => {
    const met = new Map<string, number>();
    const [a, b] = [{ id: 0, el: 'fire', from: { x: 0, y: 1, z: 0 }, to: { x: 10, y: 1, z: 0 } }, { id: 1, el: 'frost', from: { x: 5, y: 1, z: -5 }, to: { x: 5, y: 1, z: 5 } }] as const;
    expect(crossed([a, b], met, 0.3)).toHaveLength(0);
    const at = crossed([a, b], met, 0.2);
    expect(at).toHaveLength(1);
    expect(at[0]!.x).toBeCloseTo(5, 5);
    // Not again at once.
    expect(crossed([a, b], met, 0.5)).toHaveLength(0);
    // And from the beginning when they have let go of each other.
    met.clear();
    crossed([a, b], met, 0.3);
    crossed([a], met, 0.1);
    expect(crossed([a, b], met, 0.3)).toHaveLength(0);
  });
  it('draw everybody in and then go up: the clone of an archon is enough for it', () => {
    const r = make('weaver');
    const h = r.heroes[0]!;
    h.path = 'archon';
    const d = calm(r, 'bones', h.x + 8, h.z + 3);
    run(r, 0.6, (_, t) => ({ element: t < DT || (t > 0.3 && t < 0.3 + DT) ? 'fire' : null }));
    const far = Math.abs(d.z - h.z);
    let nearest = far;
    const all: ReturnType<typeof run> = [];
    for (let i = 0; i < 130; i++) (all.push(...run(r, DT, (q) => ({ primary: true, ...east(q, 8) }))), (nearest = Math.min(nearest, Math.abs(d.z - h.z))));
    expect(has(all, 'cross').length).toBeGreaterThan(0);
    expect(has(all, 'cross')[0]!.x).toBeCloseTo(h.x + 8, 0);
    expect(nearest).toBeLessThan(far - 0.5);
    expect(has(all, 'boom').some((n) => n.r > 4)).toBe(true);
  });
});

describe('eight classes', () => {
  it('hit with everything they have, and their gift does something', () => {
    for (const cls of CLASSES) {
      const r = make(cls);
      const h = r.heroes[0]!;
      const f = calm(r, 'bones', h.x + 2.4, h.z);
      const lost = (): number => {
        const n = f.max - f.hp;
        Object.assign(f, { x: h.x + 2.4, z: h.z, y: 0, vx: 0, vz: 0, vy: 0, hp: f.max });
        return n;
      };
      for (const slot of ['primary', 'heavy', 'special'] as const) {
        run(r, 2.2, (q, t) => ({ [slot]: t < 0.3, ...east(q, 2.4) }));
        expect(lost(), `${cls} ${slot}`).toBeGreaterThan(0);
        Object.assign(h, { x: 20, z: 20, vx: 0, vz: 0 });
        lost();
      }
      Object.assign(h, { gauge: 1, cool: { heavy: 0, special: 0 }, rest: 0, weave: cls === 'weaver' ? ['fire'] : [] });
      const all = run(r, 0.5, (q, t) => ({ gift: t < DT, ...east(q, 4) }));
      expect(has(all, 'gift').length, cls).toBeGreaterThan(0);
    }
  });

  it('have two ways each to go on', () => {
    expect(PATH_IDS).toHaveLength(16);
    for (const cls of CLASSES) {
      expect(pathsOf(cls)).toHaveLength(2);
      for (const p of pathsOf(cls)) expect(PATHS[p]).toBe(cls);
    }
  });

  it('choose at the stone: from the tenth level on, or when the keeper has fallen, once and for the whole run', () => {
    const p = hall();
    p.keeper = { x: 32, y: 0, z: 32 };
    const r = make('warrior', p);
    expect(r.altar).toBeNull();
    const keeper = r.foes.find((f) => f.keeper)!;
    expect(keeper.elite).toBe(true);
    r.harm(keeper, 1e9, r.heroes[0]!, {});
    run(r, 0.1);
    expect(r.altar).not.toBeNull();
    const h = r.heroes[0]!;
    // Not from afar, and nobody else's way.
    expect(r.choosePath(h, 'titan')).toBe(false);
    Object.assign(h, { x: r.altar!.x + 1, z: r.altar!.z });
    expect(r.choosePath(h, 'deadeye')).toBe(false);
    expect(r.choosePath(h, 'titan')).toBe(true);
    expect(r.choosePath(h, 'forgemaster')).toBe(false);
    expect(h.path).toBe('titan');

    const s = make('warrior');
    s.learn(1e6);
    run(s, 0.1);
    expect(s.altar).not.toBeNull();
    // Whoever goes on into the next dungeon keeps it.
    expect(make('warrior', hall(), { heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true, path: 'titan' }] }).heroes[0]!.path).toBe('titan');
  });
});

describe('sixteen ways', () => {
  const on = (path: (typeof PATH_IDS)[number] | null, cls = PATHS[path ?? 'titan'], place = hall()) => {
    const r = make(cls, place);
    r.heroes[0]!.path = path;
    return r;
  };
  const splat = (path: 'titan' | null) => {
    const p = hall();
    p.start = { x: 37.4, y: 0, z: 20 };
    const r = on(path, 'warrior', p);
    const f = calm(r, 'bones', 39.6, 20);
    const all = run(r, 1.2, (h, t) => ({ heavy: t < 0.1, ...east(h) }));
    return has(all, 'hit').filter((n) => n.how === 'splat' && n.id === f.id).reduce((n, e) => n + e.n, 0);
  };
  it('titan: walls hurt twice as much', () => {
    expect(splat(null)).toBeGreaterThan(0);
    expect(splat('titan') / splat(null)).toBeCloseTo(2, 0);
  });
  it('forgemaster: rolls leave fire, and anvils circle around', () => {
    const r = on('forgemaster');
    const f = calm(r, 'bones', 22.7, 20);
    run(r, 2.5);
    expect(f.hp).toBeLessThan(f.max);
    run(r, 0.5, (_, t) => ({ roll: t < DT, x: -1 }));
    expect(r.zones.filter((z) => z.kind === 'fire').length).toBeGreaterThan(1);
  });
  it('infernalist: burns everybody around, and pays for it', () => {
    const r = on('infernalist');
    const h = r.heroes[0]!;
    h.gauge = 1;
    const f = calm(r, 'bones', 22, 20);
    run(r, 2, (_, t) => ({ gift: t < DT }));
    expect(f.hp).toBeLessThan(f.max);
    expect(h.hp).toBeLessThan(h.max);
    expect(h.gift).toBeGreaterThan(0);
    // Off again, whenever one likes.
    run(r, 0.1, (_, t) => ({ gift: t < DT }));
    expect(h.gift).toBe(0);
  });
  it('plagueweaver: what lies on the dead goes over to the living', () => {
    const r = on('plagueweaver');
    const [a, b, c] = [calm(r, 'bones', 24, 20, 5), calm(r, 'bones', 26, 21), calm(r, 'bones', 36, 36)];
    a.ail.oiled = 5;
    r.harm(a, 99, r.heroes[0]!, {});
    expect(b.ail.oiled).toBeGreaterThan(0);
    expect(c.ail.oiled).toBe(0);
  });
  it('deadeye: arrows come off walls and trunks', () => {
    const shots = (path: 'deadeye' | null) => {
      const p = hall();
      p.start = { x: 30, y: 0, z: 20 };
      const r = on(path, 'ranger', p);
      // Behind the hero: only an arrow that comes back can get there.
      const f = calm(r, 'bones', 26, 20);
      const all = run(r, 2, (h, t) => ({ primary: t < 0.1, ...east(h, 8) }));
      return { bounced: has(all, 'bounce').length, lost: f.max - f.hp };
    };
    expect(shots(null)).toEqual({ bounced: 0, lost: 0 });
    expect(shots('deadeye').bounced).toBeGreaterThan(0);
    expect(shots('deadeye').lost).toBeGreaterThan(0);
  });
  it('windrunner: jumps once more in the air, and speed is harm', () => {
    const top = (path: 'windrunner' | null) => {
      const r = on(path, 'ranger');
      let y = 0;
      run(r, 1.2, (h, t) => ((y = Math.max(y, h.y)), { jump: t < DT || Math.abs(t - 0.3) < DT * 0.6 }));
      return y;
    };
    expect(top('windrunner')).toBeGreaterThan(top(null) + 0.8);
    const r = on('windrunner');
    const h = r.heroes[0]!;
    const still = r.might(h);
    Object.assign(h, { vx: 8 });
    expect(r.might(h)).toBeGreaterThan(still * 1.3);
  });
  it('inquisitor: a beam that burns the dead and heals friends', () => {
    const r = on('inquisitor');
    const f = calm(r, 'bones', 28, 20);
    const friend = r.enter({ id: 1, cls: 'warrior', name: 'B', local: false });
    Object.assign(friend, { x: 25, y: 0, z: 20, hp: 50 });
    run(r, 1, (h) => ({ primary: true, ...east(h, 10) }));
    expect(r.beams.some((b) => b.el === 'light')).toBe(true);
    expect(f.hp).toBeLessThan(f.max);
    expect(friend.hp).toBeGreaterThan(50);
  });
  it('zealot: takes part of what hits a friend, and gives it back to all sides', () => {
    const r = on('zealot');
    const h = r.heroes[0]!;
    const friend = r.enter({ id: 1, cls: 'ranger', name: 'B', local: false });
    Object.assign(friend, { x: 22, y: 0, z: 20 });
    friend.m.safe = 0;
    r.hurt(friend, 30, 1, 0, 0);
    expect(friend.max - friend.hp).toBeLessThan(30 * PLANS.ranger.skin);
    expect(h.hp).toBeLessThan(h.max);
    const f = calm(r, 'bones', 22.5, 21);
    for (let i = 0; i < 8; i++) r.hurt(friend, 20, 1, 0, 0);
    run(r, 0.2);
    expect(f.hp).toBeLessThan(f.max);
  });
  it('cryoarchitect: raises walls of ice that stand in the way and can be shattered', () => {
    const r = on('cryoarchitect');
    run(r, 1, (h, t) => ({ element: t < DT ? 'frost' : null, special: t > 0.1 && t < 0.3, ...east(h, 6) }));
    const walls = r.works.filter((w) => w.kind === 'wall');
    expect(walls.length).toBeGreaterThan(2);
    // Somebody who is thrown against it splats, on open ground.
    const f = calm(r, 'bones', 24, 20);
    f.by = 0;
    r.harm(f, 1, r.heroes[0]!, { dx: 1, dz: 0, push: 700 });
    expect(has(run(r, 0.6), 'splat').length).toBeGreaterThan(0);
    const all = run(r, 1, (h, t) => ({ heavy: t < 0.1, ...east(h, 5) }));
    r.blast({ x: 26, y: 0.5, z: 20 }, 4, 80, 500, 0, 'force', r.heroes[0]!, { heavy: true });
    all.push(...r.take());
    expect(has(all, 'unwork').some((n) => n.broken)).toBe(true);
    expect(r.works.filter((w) => w.kind === 'wall').length).toBeLessThan(walls.length);
  });
  it('swarm: guards have whatever lies in the satchel', () => {
    const dps = (path: 'swarm' | null) => {
      const r = on(path, 'artificer');
      r.items.whetstone = 5;
      r.heroes[0]!.gauge = 1;
      const f = calm(r, 'bones', 30, 20);
      run(r, 4, (h, t) => ({ gift: t < DT, ...east(h, 4) }));
      expect(r.works.some((w) => w.kind === 'guard')).toBe(true);
      return f.max - f.hp;
    };
    expect(dps(null)).toBeGreaterThan(0);
    expect(dps('swarm')).toBeGreaterThan(dps(null) * 1.4);
  });
  it('striker: whoever shoots in the air always hits the weak spot, and flies farther', () => {
    const shot = (path: 'striker' | null) => {
      const r = on(path, 'artificer', hall(10, 10, 60));
      calm(r, 'bones', 26, 20);
      let top = 0;
      const all = run(r, 1.4, (h, t) => ((top = Math.max(top, h.y)), { jump: t < DT, special: t > 0.05 && t < 0.2, aim: { x: 26, y: 0.8, z: 20 } }));
      return { crit: has(all, 'hit').filter((n) => n.how === 'crit').length, hits: has(all, 'hit').filter((n) => n.how !== 'burn').length, top };
    };
    const s = shot('striker');
    expect(s.crit).toBe(s.hits);
    expect(s.crit).toBeGreaterThan(0);
    expect(s.top).toBeGreaterThan(shot(null).top + 0.5);
  });
  it('singularity: everybody in the well becomes one ball, which flies where one aims', () => {
    const r = on('singularity');
    const row = [calm(r, 'bones', 26, 17), calm(r, 'bones', 26, 23), calm(r, 'bones', 29, 20)];
    let tight = 99;
    for (let t = 0; t < 6; t += DT) {
      run(r, DT, (h) => ({ special: t < 0.1, aim: { x: t < 1 ? 27 : h.x + 30, y: 0, z: 20 } }));
      tight = Math.min(tight, Math.max(...row.map((f) => Math.hypot(f.x - 27, f.z - 20))));
    }
    expect(tight).toBeLessThan(1.4);
    for (const f of row) expect(f.x).toBeGreaterThan(30);
  });
  it('chronoblade: shots hang in the field and go back to where they came from', () => {
    const r = on('chronoblade');
    const h = r.heroes[0]!;
    const f = calm(r, 'archer', 30, 20);
    run(r, 0.2, (_, t) => ({ gift: t < DT, ...east(h) }));
    r.shoot({ by: -1, look: 'deadarrow', x: 25, y: 1.2, z: 20, vx: -22, vy: 0, vz: 0, r: 0.15, dmg: 12, push: 100, up: 0, pierce: 0, blast: 0, fall: 0, life: 1.6, brew: null, home: -1, heavy: false, bounce: 0, ail: null, det: false });
    run(r, 1);
    expect(h.hp).toBe(h.max);
    expect(r.shots.some((s) => s.look === 'deadarrow')).toBe(true);
    run(r, 3);
    expect(h.hp).toBe(h.max);
    expect(f.hp).toBeLessThan(f.max);
  });
  it('whirl: pays with blood and draws everybody in', () => {
    const r = on('whirl');
    const h = r.heroes[0]!;
    const f = calm(r, 'bones', 26, 20);
    run(r, 1, (_, t) => ({ special: t < 0.1 }));
    expect(h.hp).toBeLessThan(h.max);
    expect(f.x).toBeLessThan(25.3);
  });
  it('collector: the scythe grows with every one of the dead', () => {
    const r = on('collector');
    const h = r.heroes[0]!;
    const before = r.reach(h);
    for (let i = 0; i < 20; i++) r.harm(calm(r, 'bones', 30, 30, 1), 9, h, {});
    expect(r.reach(h)).toBeGreaterThan(before * 1.1);
    for (let i = 0; i < 400; i++) r.credit(h, 'bones');
    expect(r.reach(h)).toBeLessThan(before * 1.8);
  });
});

describe('those who do not fall at once', () => {
  it('stagger: at the full gauge they lie for three seconds and take half as much again', () => {
    const r = make('warrior');
    const f = calm(r, 'warden', 26, 20);
    const hit = (): number => {
      const was = f.hp;
      r.harm(f, 100, null, { how: 'burn' });
      return was - f.hp;
    };
    const plain = hit();
    r.jar(f, FOES.warden.poise * 0.6);
    expect(f.jar).toBeCloseTo(0.6, 5);
    expect(f.broken).toBe(0);
    r.jar(f, FOES.warden.poise * 0.6);
    expect(f.broken).toBeCloseTo(3, 5);
    expect(has(r.take(), 'break')).toHaveLength(1);
    expect(hit()).toBeCloseTo(plain * 1.5, 5);
    // It does nothing meanwhile, and gets up with an empty gauge.
    Object.assign(f, { act: 'walk', rest: 0 });
    expect(has(run(r, 2.8), 'wind')).toHaveLength(0);
    run(r, 0.4);
    expect(f.broken).toBe(0);
    expect(f.jar).toBeLessThan(0.05);
  });
  it('fill the gauge from walls, heavy blows and detonations, but not from every scratch', () => {
    const r = make('warrior');
    const f = Object.assign(calm(r, 'knight', 24, 20), { elite: true });
    r.harm(f, 1, r.heroes[0]!, {});
    const scratch = f.jar;
    r.harm(f, 1, r.heroes[0]!, { heavy: true });
    expect(f.jar - scratch).toBeGreaterThan(scratch * 2);
    const before = f.jar;
    f.ail.marked = 3;
    r.harm(f, 1, r.heroes[0]!, { heavy: true, det: true });
    run(r, 0.2);
    expect(f.jar - before).toBeGreaterThan(0.2);
  });
  it('are masters with at least three different blows each, and every blow is told beforehand', () => {
    const masters = (Object.keys(FOES) as (keyof typeof FOES)[]).filter(isBoss);
    expect(masters.length).toBeGreaterThanOrEqual(5);
    for (const kind of masters) {
      expect(FOES[kind].blows.length, kind).toBeGreaterThanOrEqual(3);
      for (const b of FOES[kind].blows) expect(b.wind, kind).toBeGreaterThanOrEqual(0.55);
    }
  });
  it('fight: every master uses all it has, and somebody who stands still falls', () => {
    for (const kind of ['warden', 'colossus', 'grove', 'herald', 'regent', 'morok'] as const) {
      const r = make('warrior', hall(12, 12));
      const h = r.heroes[0]!;
      const f = r.spawn(kind, 30, 0, 24)!;
      f.hp = f.max * 0.3;
      const modes = new Set<number>();
      let lost = 0;
      for (let t = 0; t < 60; t += DT) {
        // Up to it for a while, and away again.
        const near = t % 12 < 5 && Math.hypot(f.x - h.x, f.z - h.z) > 3.6;
        const d = Math.hypot(f.x - h.x, f.z - h.z) || 1;
        run(r, DT, () => (near ? { x: (f.x - h.x) / d, z: (f.z - h.z) / d } : t % 12 < 5 ? {} : { x: Math.sin(t * 0.7), z: Math.cos(t * 0.5) }));
        if (f.act === 'wind') modes.add(f.mode);
        lost += h.max - h.hp;
        h.hp = h.max;
      }
      expect([...modes].sort(), kind).toEqual(FOES[kind].blows.map((_, i) => i));
      expect(lost, kind).toBeGreaterThan(40);
    }
  });
});

describe('champions', () => {
  const champion = (affix: (typeof AFFIXES)[number]) => {
    const r = make('warrior');
    const f = Object.assign(calm(r, 'knight', 24, 20), { elite: true, affix });
    return { r, f, h: r.heroes[0]! };
  };
  it('drink what they take, burn the ground, send out rings, or throw everybody away', () => {
    const v = champion('vampiric');
    v.f.hp = v.f.max / 2;
    v.r.hurt(v.h, 20, 1, 0, 0, 0, v.f);
    expect(v.f.hp).toBeGreaterThan(v.f.max / 2);

    const m = champion('molten');
    run(m.r, 2);
    Object.assign(m.f, { act: 'walk', rest: 99 });
    run(m.r, 2);
    expect(m.r.zones.some((z) => z.kind === 'fire' && z.by < 0)).toBe(true);
    m.r.harm(m.f, 1e9, m.h, {});
    expect(m.r.omens.length).toBeGreaterThan(0);

    for (const affix of ['arcane', 'repulsor'] as const) {
      const c = champion(affix);
      let [seen, far] = [0, 0];
      const x = c.h.x;
      for (let t = 0; t < 8; t += DT) (run(c.r, DT), (seen = Math.max(seen, c.r.omens.length)), (far = Math.max(far, Math.abs(c.h.x - x))));
      expect(seen, affix).toBeGreaterThan(0);
      expect(c.h.hp, affix).toBeLessThan(c.h.max);
      if (affix === 'repulsor') expect(far).toBeGreaterThan(2);
    }
  });
});

describe('flasks, chests and a curse', () => {
  it('fill up only from the dead and from what is smashed, and never above their caps', () => {
    const p = hall();
    for (let i = 0; i < 40; i++) p.urns.push({ x: 6 + i * 0.5, y: 0, z: 34, look: i % 2 ? 'crate' : 'amphora' });
    const r = make('warrior', p);
    const h = r.heroes[0]!;
    expect(h.flasks).toEqual([FLASKS[0], FLASKS[1]]);
    h.hp = 20;
    run(r, 0.1, () => ({ flask: 0 }));
    const left = h.flasks[0];
    expect(left).toBeLessThan(FLASKS[0]);
    run(r, 20);
    expect(h.flasks[0]).toBe(left);
    r.smash(8, 0, 34, 3, h);
    expect(h.flasks[0]).toBeGreaterThan(left);
    const some = h.flasks[0];
    r.credit(h, 'bones');
    expect(h.flasks[0]).toBeGreaterThan(some);
    for (let i = 0; i < 200; i++) r.credit(h, 'bones');
    expect(h.flasks).toEqual([FLASKS[0], FLASKS[1]]);
  });
  it('spill oil out of amphorae', () => {
    const p = hall();
    p.urns.push({ x: 24, y: 0, z: 20, look: 'amphora' });
    const r = make('warrior', p);
    r.smash(24, 0, 20, 1, r.heroes[0]!);
    expect(r.zones.some((z) => z.kind === 'oil')).toBe(true);
  });
  it('a curse lasts for 35 seconds and leaves a chest and a stone', () => {
    const p = hall(12, 12);
    p.shrine = { x: 26, y: 0, z: 26 };
    const r = make('warrior', p, { stone: undefined });
    const h = r.heroes[0]!;
    Object.assign(h, { x: 25, z: 25 });
    expect(r.shrine!.state).toBe('idle');
    run(r, 0.1, () => ({ use: true }));
    expect(r.shrine!.state).toBe('on');
    let most = 0;
    for (let t = 0; t < 34; t++) {
      run(r, 1);
      h.hp = h.max;
      most = Math.max(most, r.foes.length);
    }
    expect(most).toBeGreaterThan(8);
    expect(r.shrine!.state).toBe('on');
    const all = run(r, 2);
    expect(r.shrine!.state).toBe('won');
    expect(has(all, 'drop').some((n) => n.d.kind === 'chest')).toBe(true);
    expect(has(all, 'drop').some((n) => n.d.kind === 'stone')).toBe(true);
  });
  it('a chest gives everybody one more thing for the run', () => {
    const r = make('warrior');
    const h = r.heroes[0]!;
    r.drop('chest', 1, { x: h.x + 3, y: 0, z: h.z });
    run(r, 1);
    expect(r.drops).toHaveLength(1);
    const all = run(r, 1, () => ({ x: 1 }));
    expect(has(all, 'item')).toHaveLength(1);
    expect(Object.values(r.items)).toEqual([1]);
    expect(gains({ whetstone: 2 }).dmg).toBeCloseTo(1.24, 5);
    expect(ITEMS[draw('gold', () => 0.5)].grade).toBe('gold');
  });
});

describe('how many there are', () => {
  it('depends on what the machine can take', () => {
    expect(TIERS.map((t) => MOST_FOES[t])).toEqual([35, 55, 85, 120, 160]);
    const p = hall(12, 12);
    for (let i = 0; i < 12; i++) p.packs.push({ x: 8 + (i % 4) * 9, y: 0, z: 8 + Math.floor(i / 4) * 12, room: 0, kinds: ['b', 'b', 'b', 'b', 'b', 'b'], elite: false });
    const r = make('warrior', p, { most: 35 });
    let awake = 0;
    for (let i = 0; i < 20; i++) (run(r, 0.1), (awake = Math.max(awake, r.foes.filter((f) => f.act !== 'sleep').length)), (r.heroes[0]!.hp = 1e6));
    expect(awake).toBeGreaterThan(20);
    expect(awake).toBeLessThanOrEqual(35 + 6);
  });
});
