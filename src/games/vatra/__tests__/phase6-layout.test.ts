import { describe, expect, it } from 'vitest';
import { body, step } from '../physics/body';
import { chainAt, haul, shootable, shutIn, toldOf, usedUp, useUp } from '../realm/masonry';
import { G, Realm } from '../realm/realm';
import { IDLE, type Input, type News } from '../realm/types';
import { BURDEN, type Weight } from '../player/weight';
import { LOFT, metres, ROOST, STOREY, TIGHT } from '../world/architecturalPlans';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { anchorage } from '../world/finds';
import { cellAt, floorAt, pitAt, wallAt } from '../world/ground';
import { tight } from '../world/outline';
import { BIOMES, blank, CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, VOID, type BiomeId, type Place } from '../world/plan';
import { arena, mastery } from '../maps/grounds';
import { laid, reliefOf } from '../world/reliefCraft';
import { climbsAt, reach, Trail, trapped } from '../world/ways';

/** Phase 6: every land has levels, gaps, walls that hide something and things to be thrown against. */
const mid = (n: number): number => (n + 0.5) * CELL;
const DIRS = [0, 1, 2, 3] as const;
const places = new Map<string, Place>();
const ORDERS = BIOMES.flatMap((biome) => [
  { biome, tier: 2, seed: 3 },
  { biome, tier: 8, seed: 409 },
]);
const at = (o: Parameters<typeof dig>[0]): Place => {
  const key = `${o.biome} ${o.tier} ${o.seed}`;
  if (!places.has(key)) places.set(key, dig(o));
  return places.get(key)!;
};
const name = (p: Place): string => `${p.biome} ${p.tier}`;
// Digging takes the longest, so every land is dug once, half of them by the first two tests.
it.each([0, 1])('digs all of them', (half) => {
  for (const o of ORDERS.filter((_, n) => n % 2 === half)) expect(at(o).rooms.length).toBeGreaterThan(4);
});
const each = (f: (p: Place) => void): void => ORDERS.forEach((o) => f(at(o)));
const cells = (p: Place, f: (c: number, i: number, k: number) => void): void => {
  for (let c = 0; c < p.kind.length; c++) f(c, c % p.w, Math.floor(c / p.w));
};

/** Cells one gets to with a jump and a pull (or kicks) of so many levels, and over pits as wide as `gap`. */
function spread(p: Place, up: number, gap: number): Uint8Array {
  const seen = new Uint8Array(p.kind.length);
  const list = [Math.floor(p.start.z / CELL) * p.w + Math.floor(p.start.x / CELL)];
  seen[list[0]!] = 1;
  while (list.length) {
    const c = list.pop()!;
    for (const d of DIRS) {
      const by = DX[d]! + DZ[d]! * p.w;
      let n = c + by;
      if (p.kind[n] === PIT) {
        // Over the corner of a pit, too.
        for (const e of [d + 1, d + 3]) {
          const q = n + DX[e % 4]! + DZ[e % 4]! * p.w;
          if (seen[q] || p.kind[q] !== FLOOR || p.level[q] !== p.level[c]) continue;
          seen[q] = 1;
          list.push(q);
        }
        let wide = 1;
        while (wide < gap && p.kind[c + by * (wide + 1)] === PIT) wide++;
        n = c + by * (wide + 1);
        if (p.level[n] !== p.level[c]) continue;
      }
      if (seen[n] || (p.kind[n] !== FLOOR && p.kind[n] !== RAMP) || p.level[n]! - p.level[c]! > up) continue;
      seen[n] = 1;
      list.push(n);
    }
  }
  return seen;
}

/** Goes up between two walls with the numbers of the game: off the ground, from side to side, and at the end a pull at the edge. */
function kicks(p: Place, i: number, k: number, dir: number, weight: Weight): boolean {
  const w = BURDEN[weight];
  const [dx, dz] = [DX[dir]!, DZ[dir]!];
  return [1, -1].some((first) => {
    const b = { ...body({ x: mid(i), y: floorAt(p, mid(i), mid(k)), z: mid(k), r: 0.42, h: 1.8, mass: 80 }) };
    const y0 = b.y;
    let [side, left] = [first, w.kicks];
    Object.assign(b, { vy: 9.2, grounded: false, vx: side * 7.5 * dx, vz: side * 7.5 * dz });
    for (let t = 0; t < 4 && !(b.grounded && t > 0.2); t += 1 / 60) {
      Object.assign(b, { wx: side * 7.5 * dx, wz: side * 7.5 * dz });
      step(p, b, 1 / 60, G);
      const edge = floorAt(p, b.x + dx * 0.95, b.z + dz * 0.95);
      if (side > 0 && Number.isFinite(edge) && edge - y0 > 3 && edge - b.y > 0.3 && edge - b.y <= w.hold && b.vy < 4) return true;
      if (left && Math.abs(b.vx * dx + b.vz * dz) < 1 && b.vy < 6) {
        left--;
        side = -side;
        Object.assign(b, { vx: side * 7.5 * dx, vz: side * 7.5 * dz, vy: 8.2 });
      }
    }
    return false;
  });
}

describe('levels', () => {
  it('leaves nothing without a way on foot but the high spots that are meant so', () => {
    each((p) => {
      const foot = reach(p, p.start.x, p.start.z);
      const jump = spread(p, STOREY, 2);
      let [walks, not] = [0, 0];
      cells(p, (c, i, k) => {
        if (p.loft[c] || (p.kind[c] !== FLOOR && p.kind[c] !== RAMP)) return;
        if (foot.cell(i, k)) walks++;
        else {
          not++;
          expect(jump[c], `${name(p)} ${i},${k}`).toBe(1);
        }
      });
      expect(not / walks, name(p)).toBeLessThan(0.03);
      for (const q of [p.boss, ...p.fixtures.filter((f) => f.cost > 0)]) if (q) expect(foot.has(q.x, q.z), `${name(p)} ${JSON.stringify(q)}`).toBe(true);
    });
  });
  it('has high spots everywhere: nobody walks up, and everybody gets up somehow', () => {
    each((p) => {
      const foot = reach(p, p.start.x, p.start.z);
      const all = spread(p, ROOST, 3);
      const levels = new Set<number>();
      cells(p, (c, i, k) => {
        if (!p.loft[c]) return;
        expect(foot.cell(i, k), `${name(p)} ${i},${k}`).toBe(false);
        expect(all[c], `${name(p)} ${i},${k}`).toBe(1);
        levels.add(p.level[c]! - p.rooms[p.room[c]!]!.level);
      });
      expect(levels.has(LOFT) || levels.has(ROOST), name(p)).toBe(true);
      // Whoever wears plate gets thrown up in one spot, and a chain hangs on each of them.
      expect(p.pads.some((q) => q.to.y - q.y > metres(LOFT) - 0.5), name(p)).toBe(true);
      expect(p.lifts.length, name(p)).toBeGreaterThan(0);
      for (const l of p.lifts) {
        expect(l.to.y - l.y, name(p)).toBeGreaterThan(metres(LOFT) - 1);
        expect(floorAt(p, l.to.x, l.to.z), name(p)).toBeCloseTo(l.to.y, 1);
        expect(wallAt(p, l.x, l.z), name(p)).toBeGreaterThan(0);
        expect(p.fixtures.some((f) => f.kind === 'chest' && !f.cost && Math.abs(f.y - l.to.y) < 1.2 && Math.hypot(f.x - l.to.x, f.z - l.to.z) < 9), name(p)).toBe(true);
      }
    });
  });
  it('lets everybody out again: no hole between walls of three levels, whatever one wears', () => {
    each((p) => {
      const back = reach(p, p.start.x, p.start.z);
      for (const r of p.rooms) expect(trapped(p, r, back).map((c) => `${c % p.w},${Math.floor(c / p.w)}`), name(p)).toEqual([]);
    });
  });
  it('throws nobody against a crane or a parapet', () => {
    each((p) => {
      for (const q of p.pads) {
        // Late in its way one comes down onto the top: what is higher than the feet there is in the way.
        for (const e of p.posts) {
          const [dx, dz] = [q.to.x - q.x, q.to.z - q.z];
          const t = ((e.x - q.x) * dx + (e.z - q.z) * dz) / (dx * dx + dz * dz || 1);
          if (t < 0.05 || t > 1 || e.y < q.to.y + 0.3) continue;
          expect(Math.hypot(q.x + dx * t - e.x, q.z + dz * t - e.z), `${name(p)} ${q.x},${q.z}`).toBeGreaterThan(e.r + 0.4);
        }
      }
    });
  });
  it('lets one meet the first of them early: in every land, and in nearly every place, within 90 m of the start', () => {
    const lands = new Set<string>();
    let [soon, all] = [0, 0];
    each((p) => {
      let far = Infinity;
      cells(p, (c, i, k) => {
        if (p.loft[c] && p.room[c]! >= 0 && p.level[c]! >= p.rooms[p.room[c]!]!.level + LOFT) far = Math.min(far, Math.hypot(mid(i) - p.start.x, mid(k) - p.start.z));
      });
      all++;
      if (far > 90) return;
      soon++;
      lands.add(p.biome);
    });
    expect([...BIOMES].filter((b) => !lands.has(b))).toEqual([]);
    // Over four seeds and three tiers it is nine of ten. Elsewhere no hall lies so near.
    expect(soon / all).toBeGreaterThan(0.7);
  });
  it('lets one kick up wherever pale chips lie: three levels for most, four for light feet', () => {
    let shafts = 0;
    each((p) => {
      for (const q of p.cues) {
        if (q.kind !== 'chip') continue;
        const [nx, nz] = [Math.round(Math.sin(q.turn)), Math.round(Math.cos(q.turn))];
        const [i, k] = [Math.floor((q.x + nx * 2) / CELL), Math.floor((q.z + nz * 2) / CELL)];
        const dir = DIRS.find((d) => DX[d] === -nx && DZ[d] === -nz)!;
        const from = k * p.w + i;
        if (p.kind[from] !== FLOOR) continue;
        const up = p.level[from + DX[dir]! + DZ[dir]! * p.w]! - p.level[from]!;
        if (up < LOFT) {
          expect(climbsAt(p, mid(i), mid(k), STOREY)?.high, name(p)).toBeGreaterThan(metres(up) - 1);
          continue;
        }
        shafts++;
        expect(kicks(p, i, k, dir, 'light'), `${name(p)} ${i},${k} light`).toBe(true);
        if (up === LOFT) expect(kicks(p, i, k, dir, 'medium'), `${name(p)} ${i},${k} medium`).toBe(true);
      }
    });
    expect(shafts).toBeGreaterThan(20);
  });
  it('keeps heads out of the vault up there', () => {
    each((p) => cells(p, (c) => p.loft[c] && expect(p.high[c]! - p.level[c]! * RISE, name(p)).toBeGreaterThan(2.2)));
  });
  it('knows its ground cell by cell, on the wide grounds and in the sea too', () => {
    for (const biome of ['coast', 'crypts', 'glacier'] as const)
      for (const make of [arena, mastery]) {
        const p = laid(make({ biome, tier: 4, seed: 31 }));
        const lost = [...p.kind.keys()].filter((c) => p.kind[c] !== VOID && cellAt(p, ((c % p.w) + 0.5) * CELL, (Math.floor(c / p.w) + 0.5) * CELL) !== c);
        expect(lost, `${biome} ${make.name}`).toEqual([]);
      }
  });
  it('is the same place again from the same seed', () => {
    for (const o of ORDERS.filter((_, n) => n % 5 === 0)) {
      const [a, b] = [at(o), dig(o)];
      for (const key of ['kind', 'level', 'loft', 'posts', 'cues', 'lifts', 'secrets', 'hangings', 'fixtures', 'upper', 'pads'] as const) expect(b[key], `${name(a)} ${key}`).toEqual(a[key]);
    }
  });
});

describe('ways', () => {
  it('is narrow between piers and wide after them, and nobody gets stuck', () => {
    let [narrow, wide] = [0, 0];
    each((p) => {
      cells(p, (c, i, k) => {
        if (p.room[c] !== -1 || p.kind[c] !== FLOOR) return;
        const high = p.high[c]! - p.level[c]! * RISE;
        if (BiomeRegistry[p.biome].open || high > 20) return;
        expect(high, name(p)).toBeGreaterThanOrEqual(TIGHT.high - 0.05);
        if (tight(p, c)) narrow++;
        else wide++;
        // The fattest of the dead that leaves its room is 0.95 m, and the line through the middles is free.
        for (const d of DIRS) {
          const n = c + DX[d]! + DZ[d]! * p.w;
          if (p.kind[n] !== FLOOR || p.level[n] !== p.level[c]) continue;
          for (const t of [0, 1, 2]) expect(wallAt(p, mid(i) + DX[d]! * t, mid(k) + DZ[d]! * t), `${name(p)} ${i},${k}`).toBeGreaterThan(0.9);
        }
      });
    });
    expect(narrow).toBeGreaterThan(60);
    expect(wide).toBeGreaterThan(60);
  });
  it('leaves 5.86 m between two piers', () => {
    const p = at(ORDERS[0]!);
    const seen: number[] = [];
    cells(p, (c, i, k) => {
      if (!tight(p, c) || p.kind[c] !== FLOOR) return;
      for (const [along, across] of [[1, p.w], [p.w, 1]] as const) {
        // Two cells of the way side by side, rock beyond both, the same one step on: a pier stands between, on both sides.
        const both = [c, c + across].every((e) => tight(p, e) && tight(p, e + along) && p.level[e] === p.level[e + along]) && [c - across, c + 2 * across].every((e) => p.kind[e] === VOID && p.kind[e + along] === VOID);
        if (!both) continue;
        const [x, z] = along === 1 ? [(i + 1) * CELL, (k + 1) * CELL] : [(i + 1) * CELL, (k + 1) * CELL];
        const [dx, dz] = along === 1 ? [0, 1] : [1, 0];
        const free = (s: number): number => {
          let t = 0;
          while (t < 5 && floorAt(p, x + dx * s * t, z + dz * s * t) < 99) t += 0.02;
          return t;
        };
        seen.push(free(1) + free(-1));
      }
    });
    expect(seen.length).toBeGreaterThan(3);
    for (const w of seen) expect(Math.abs(w - TIGHT.wide)).toBeLessThan(0.25);
  });
  it('goes round nearly every gap on foot: the rest are corners a rift has cut off', () => {
    let [gaps, corners] = [0, 0];
    each((p) => {
      const foot = reach(p, p.start.x, p.start.z);
      cells(p, (c, i, k) => {
        if (p.kind[c] !== FLOOR || !foot.cell(i, k)) return;
        for (const d of [0, 1]) {
          const by = DX[d]! + DZ[d]! * p.w;
          if (p.kind[c + by] !== PIT || p.kind[c + 2 * by] !== PIT || p.kind[c + 3 * by] !== FLOOR || p.level[c + 3 * by] !== p.level[c]) continue;
          const [a, b] = [i + 3 * DX[d]!, k + 3 * DZ[d]!];
          if (p.loft[c + 3 * by]) continue;
          if (foot.cell(a, b)) gaps++;
          else corners++;
        }
      });
    });
    expect(gaps).toBeGreaterThan(30);
    expect(corners / gaps).toBeLessThan(0.15);
  });
  it('has something to be thrown against under the open sky', () => {
    each((p) => {
      anchorage(p).forEach((far, c) => {
        if (far >= 0) expect(far, `${name(p)} ${c % p.w},${Math.floor(c / p.w)}`).toBeLessThan(p.rooms[p.room[c]!]!.kind === 'boss' ? 14 : 12);
      });
    });
  });
});

describe('walls that hide something', () => {
  it('is a wall for everybody until it opens, and a room after that', () => {
    let n = 0;
    each((p) => {
      const r = reliefOf(p);
      const rims = new Set(p.rooms.map((q) => BiomeRegistry[p.biome].rim + q.kind));
      expect(rims.size).toBeGreaterThan(0);
      for (const q of p.secrets) {
        n++;
        const front = [q.x + Math.sin(q.turn) * 1.2, q.z + Math.cos(q.turn) * 1.2] as const;
        const inside = q.cells.map((c) => [mid(c % p.w), mid(Math.floor(c / p.w))] as const);
        expect(floorAt(p, ...front), name(p)).toBeLessThan(99);
        for (const c of q.shut) expect(p.kind[c], name(p)).toBe(VOID);
        for (const [x, z] of inside.slice(0, 1)) expect(floorAt(p, x, z), name(p)).toBe(Infinity);
        const open = { ...p, kind: r.kind };
        const foot = reach(open, p.start.x, p.start.z);
        for (const [x, z] of inside) expect(foot.has(x, z), `${name(p)} ${x},${z}`).toBe(true);
        expect(p.fixtures.some((f) => f.kind === q.holds && !f.cost && inside.some(([x, z]) => Math.hypot(f.x - x, f.z - z) < 2.5)), name(p)).toBe(true);
        expect(laid(p).kind).toBe(r.kind);
      }
      expect(p.secrets.length, name(p)).toBeLessThanOrEqual(2);
    });
    expect(n).toBeGreaterThan(18);
  });
  it('hangs fires where the dead stand, never too low and never two together', () => {
    let n = 0;
    each((p) => {
      p.hangings.forEach((q, a) => {
        n++;
        const y = floorAt(p, q.x, q.z);
        expect(q.y - y, name(p)).toBeGreaterThan(4.4);
        expect(q.top, name(p)).toBeGreaterThan(q.y + 2);
        expect(pitAt(p, q.x, q.z), name(p)).toBeGreaterThan(0);
        for (const e of p.hangings.slice(a + 1)) expect(Math.hypot(e.x - q.x, e.z - q.z), name(p)).toBeGreaterThan(8.9);
      });
    });
    expect(n).toBeGreaterThan(30);
  });
});

/** A hall 16 cells long with a shut room behind its northern wall, a bowl under its vault and a high spot with a chain. */
function chamber(): Place {
  const [w, d] = [20, 14];
  const p: Place = { ...blank('crypts', w, d), high: new Float32Array(w * d).fill(12), room: new Int16Array(w * d), start: { x: 40, y: 0, z: 40 } };
  for (let k = 3; k < d - 1; k++) for (let i = 1; i < w - 1; i++) p.kind[k * w + i] = FLOOR;
  const shut = [2 * w + 9, w + 9];
  for (const c of shut) p.kind[c] = FLOOR;
  for (const i of [15, 16]) for (const k of [10, 11]) p.level[k * w + i] = 3;
  reliefOf(p);
  p.secrets.push({ x: 38, y: 0, z: 12, turn: 0, shut, cells: shut, holds: 'chest' });
  for (const c of shut) p.kind[c] = VOID;
  p.hangings.push({ x: 24, y: 5.2, z: 28, top: 12, r: 0.95 });
  p.lifts.push({ x: 62, y: 0, z: 39.2, to: { x: 62, y: 5.7, z: 41.2 } });
  return p;
}
const make = (cls: 'ranger' | 'warrior' | 'cleric' = 'ranger', at?: { x: number; y?: number; z: number }): Realm => {
  const p = chamber();
  if (at) p.start = { y: 0, ...at };
  return new Realm({ place: p, mode: 'haven', seed: 5, heroes: [{ id: 0, cls, name: 'A', local: true }] });
};
const run = (r: Realm, seconds: number, inp: (t: number) => Partial<Input> = () => ({})): News[] => {
  const out: News[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    r.step(1 / 60, { 0: { ...IDLE(r.heroes[0]!.aim), ...inp(t) } });
    out.push(...r.take());
  }
  return out;
};

describe('what the place does', () => {
  it('opens a shut room when one of the dead is thrown into it, and not when somebody walks past', () => {
    const r = make();
    const f = r.spawn('bones', 38, 0, 15)!;
    f.act = 'walk';
    expect(floorAt(r.place, 38, 10)).toBe(Infinity);
    expect(run(r, 0.3).some((n) => n.e === 'secret')).toBe(false);
    expect(shutIn(r, { x: 38, z: 10 })).toBe(true);
    Object.assign(f, { x: 38, z: 15, y: 0.4, vx: 0, vz: -15, vy: 2, thrown: 1, grounded: false, by: 0 });
    const news = run(r, 0.6);
    expect(news.filter((n) => n.e === 'secret')).toEqual([{ e: 'secret', i: 0, by: 0 }]);
    expect(floorAt(r.place, 38, 10)).toBeLessThan(1);
    expect(shutIn(r, { x: 38, z: 10 })).toBe(false);
    expect(reach(r.place, 40, 40).has(38, 6)).toBe(true);
    expect(usedUp(r)).toEqual({ secrets: [0], hangings: [], lifts: [] });
  });
  it('opens it for a blast nearby, and for a heavy blow, but not for a light one far off', () => {
    const r = make();
    r.blast({ x: 38, y: 1, z: 20 }, 4, 60, 500, 300, 'slam', null);
    expect(r.take().some((n) => n.e === 'secret')).toBe(false);
    r.blast({ x: 38, y: 1, z: 14 }, 4, 60, 500, 300, 'slam', null);
    expect(r.take().some((n) => n.e === 'secret')).toBe(true);
    const q = make('warrior', { x: 38, z: 14.2 });
    const aim = { x: 38, y: 1, z: 4, id: -1 };
    expect(run(q, 1, (t) => ({ primary: t < 0.5, aim })).some((n) => n.e === 'secret')).toBe(false);
    expect(run(q, 1.2, (t) => ({ heavy: t < 0.1, aim })).some((n) => n.e === 'secret')).toBe(true);
  });
  it('lets a bowl fall when a shot meets it or its chain, and burns whoever stands below', () => {
    for (const high of [5.2, 8.6]) {
      const r = make('ranger', { x: 24, z: 40 });
      const foes = [0, 1.4, -1.6].map((a) => Object.assign(r.spawn('bones', 24 + a, 0, 28 + a)!, { act: 'walk', stun: 9 }));
      const far = Object.assign(r.spawn('bones', 34, 0, 28)!, { act: 'walk', stun: 9 });
      expect(shootable(r)).toHaveLength(1);
      const before = [...foes, far].map((f) => f.hp);
      const news = run(r, 3, (t) => ({ primary: t < 0.3, aim: { x: 24, y: high, z: 28, id: -1 } }));
      expect(news.flatMap((n) => (n.e === 'hanging' ? [n.s] : [])), `aimed at ${high}`).toEqual([1, 2]);
      foes.forEach((f, i) => expect(f.hp).toBeLessThan(before[i]! - 20));
      expect(far.hp).toBe(before[3]);
      expect(news.some((n) => n.e === 'react' && n.what === 'blaze')).toBe(true);
      expect(shootable(r)).toHaveLength(0);
    }
    // A shot that only goes by.
    const r = make('ranger', { x: 24, z: 40 });
    expect(run(r, 2, (t) => ({ primary: t < 0.3, aim: { x: 27, y: 5.2, z: 28, id: -1 } })).some((n) => n.e === 'hanging')).toBe(false);
  });
  it('lets a chain down for whoever stands above, and it pulls up everybody after that', () => {
    const below = make('warrior', { x: 62, z: 38.8 });
    expect(chainAt(below, below.heroes[0]!)).toBeNull();
    expect(haul(below, below.heroes[0]!)).toBe(false);
    const r = make('warrior', { x: 62, y: 5.7, z: 41.4 });
    const h = r.heroes[0]!;
    run(r, 0.1);
    expect(h.y).toBeCloseTo(5.7, 1);
    expect(chainAt(r, h)).toEqual({ i: 0, up: false });
    expect(haul(r, h)).toBe(true);
    Object.assign(h, { x: 62, y: 0, z: 38.8, grounded: true });
    run(r, 0.1);
        expect(chainAt(r, h)).toEqual({ i: 0, up: true });
    expect(haul(r, h)).toBe(true);
    run(r, 2);
    expect(h.y).toBeCloseTo(5.7, 1);
    expect(h.grounded).toBe(true);
  });
  it('tells a guest and whoever comes later the same', () => {
    const [a, b] = [make('warrior', { x: 62, y: 5.7, z: 41.4 }), make('warrior', { x: 62, y: 5.7, z: 41.4 })];
    run(a, 0.1);
    haul(a, a.heroes[0]!);
    a.blast({ x: 38, y: 1, z: 14 }, 4, 60, 500, 300, 'slam', null);
    (b as { auth: boolean }).auth = false;
    for (const n of a.take()) toldOf(b, n);
    expect(usedUp(b)).toEqual(usedUp(a));
    expect(b.place.kind).toEqual(a.place.kind);
    const c = make();
    useUp(c, usedUp(a));
    expect(usedUp(c)).toEqual(usedUp(a));
    expect(floorAt(c.place, 38, 10)).toBeLessThan(1);
  });
});

/** A hero with nothing but keys in a shaft: runs at a wall, jumps, and presses again whenever the next wall is there. */
function goesUp(p: Place, i: number, k: number, dir: number, weight: Weight, first: number, high: number): boolean {
  const start = { x: (i + 0.5) * CELL, y: 0, z: (k + 0.5) * CELL };
  start.y = floorAt(p, start.x, start.z);
  const cls = { light: 'ranger', medium: 'cleric', heavy: 'warrior' } as const;
  const r = new Realm({ place: { ...p, start, packs: [] }, mode: 'depths', seed: 5, heroes: [{ id: 0, cls: cls[weight], name: 'A', local: true }] });
  const h = r.heroes[0]!;
  expect(h.dress.weight).toBe(weight);
  let side = first;
  for (let t = 0; t < 6; t += 1 / 60) {
    const [x, z] = [DX[dir]! * side, DZ[dir]! * side];
    const wall = [0.55, 0.75].some((e) => floorAt(r.place, h.x + x * e, h.z + z * e) > h.y + 0.9);
    const jump = t > 0.12 && (h.grounded || (wall && h.m.kicked > 0.2 && h.vy < 3.5));
    r.step(1 / 60, { 0: { ...IDLE({ x: h.x + x * 5, y: h.y + 1, z: h.z + z * 5 }), x, z, jump, held: jump } });
    r.foes.length = 0;
    h.hp = h.max;
    for (const e of r.take()) if (e.e === 'kick') side = -side;
    if (h.grounded && h.y > start.y + high - 0.6) return true;
    if (h.grounded && t > 2.5) break;
  }
  return false;
}
/** Every shaft with pale chips in it: the cell in front of the wall that is meant, and how many levels it has. */
const shafts = (p: Place): { i: number; k: number; dir: number; up: number }[] =>
  p.cues.flatMap((q) => {
    const [nx, nz] = [Math.round(Math.sin(q.turn)), Math.round(Math.cos(q.turn))];
    const [i, k] = [Math.floor((q.x + nx * 2) / CELL), Math.floor((q.z + nz * 2) / CELL)];
    const c = k * p.w + i;
    const dir = [0, 1, 2, 3].find((d) => DX[d] === -nx && DZ[d] === -nz)!;
    const up = p.level[c + DX[dir]! + DZ[dir]! * p.w]! - p.level[c]!;
    return q.kind === 'chip' && p.kind[c] !== PIT && up >= LOFT ? [{ i, k, dir, up }] : [];
  });

describe('somebody with nothing but keys', () => {
  const LANDS: readonly BiomeId[] = ['crypts', 'canals', 'glacier', 'dunes', 'pinewood'];
  it('gets up a shaft by kicks: most with two of them, nobody in plate', () => {
    const got = new Map<string, [number, number]>();
    for (const biome of LANDS)
      for (const tier of [2, 8]) {
        const p = dig({ biome, tier, seed: 3 });
        for (const { i, k, dir, up } of shafts(p))
          for (const w of ['light', 'medium', 'heavy'] as const) {
            const is = got.get(`${w} ${up}`) ?? [0, 0];
            is[[1, -1].some((first) => goesUp(p, i, k, dir, w, first, up * RISE)) ? 0 : 1]++;
            got.set(`${w} ${up}`, is);
          }
      }
    for (const w of ['light', 'medium'] as const) {
      const [yes, no] = got.get(`${w} ${LOFT}`)!;
      expect(yes / (yes + no), w).toBeGreaterThan(0.85);
    }
    expect(got.get(`heavy ${LOFT}`)![0]).toBe(0);
  });
});

describe('those who come after somebody up there', () => {
  it('finds the walls they have to climb, and goes on foot wherever that is possible', () => {
    each((p) => {
      const l = p.lifts[0]!;
      const trail = new Trail(p);
      trail.spread([l.to]);
      const [x, z] = [l.x - Math.sign(Math.round(l.to.x - l.x)) * 1.5, l.z - Math.sign(Math.round(l.to.z - l.z)) * 1.5];
      let [a, b] = [x, z];
      let climbed = 0;
      for (let n = 0; n < 40 && Math.hypot(a - l.to.x, b - l.to.z) > 2; n++) {
        const on = trail.next(a, b);
        if (!on) break;
        if (on.up) {
          climbed += on.up.high;
          expect(on.up.high, name(p)).toBeLessThan(metres(LOFT) + 1);
          [a, b] = [on.up.to.x, on.up.to.z];
        } else [a, b] = [on.x, on.z];
      }
      const rise = l.to.y - l.y;
      if (rise < metres(LOFT) + 1) {
        expect(climbed, `${name(p)} ${l.x},${l.z}`).toBeGreaterThan(rise - 1);
        expect(Math.hypot(a - l.to.x, b - l.to.z), name(p)).toBeLessThan(CELL * 1.5);
      }
      // Somebody on the ground: no walls are climbed.
      trail.spread([p.start]);
      const on = trail.next(p.start.x + 5, p.start.z);
      expect(on?.up).toBeUndefined();
    });
  });
});

describe('two orders of a wall', () => {
  it('has windows and banners above, niches below, and both halves alike', () => {
    let edges = 0;
    each((p) => {
      const land = BiomeRegistry[p.biome];
      if (land.kin !== 'halls') return;
      const kinds = new Set(p.upper.map((b) => b.kind));
      expect(kinds.has('window') || kinds.has('tapestry'), name(p)).toBe(true);
      for (const b of p.upper) {
        expect(b.top - b.y, name(p)).toBeGreaterThan(2);
        expect(b.top, name(p)).toBeLessThanOrEqual(b.high + 0.01);
      }
      expect(p.bays.some((b) => b.kind === 'pier'), name(p)).toBe(true);
      expect(p.bays.some((b) => b.kind === 'niche'), name(p)).toBe(true);
      edges += p.bays.filter((b) => b.kind === 'edge').length;
    });
    expect(edges).toBeGreaterThan(8);
  });
});
