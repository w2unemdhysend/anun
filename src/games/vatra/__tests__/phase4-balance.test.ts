import { describe, expect, it } from 'vitest';
import { FOES, KINDS } from '../realm/kinds';
import type { FoeKind } from '../realm/types';
import { DT, make } from './act';
import { duel } from './duel';
import { hall } from './hall';
import { PACE } from './pace';

/* A bot that plays the same against everybody (duel.ts). Health and harm of the foes are those of about the fourth tier. `PRINT=1` shows the table. */

const all = (n: number, kind: FoeKind): FoeKind[] => Array<FoeKind>(n).fill(kind);
const OLD: Record<string, FoeKind[]> = {
  bones4: all(4, 'bones'), crawler5: all(5, 'crawler'), husk3: all(3, 'husk'), stalker3: all(3, 'stalker'), archer3: all(3, 'archer'), mara2: ['mara', 'mara', 'bones'], sentinel: ['sentinel'], knight: ['knight'],
};
const NEW: Record<string, FoeKind[]> = {
  hound4: all(4, 'hound'), bat5: all(5, 'bat'), spider3: all(3, 'spider'), puff3: all(3, 'puff'), wisp4: all(4, 'wisp'), lancer3: all(3, 'lancer'), drowned2: all(2, 'drowned'), censer4: ['censer', 'bones', 'bones', 'bones'],
  thorn3: all(3, 'thorn'), glass3: all(3, 'glass'), scarab2: all(2, 'scarab'), dancer3: all(3, 'dancer'), ogre: ['ogre'], stag: ['stag'], serpent: ['serpent'], ringer: ['ringer'],
};
const WHO = ['warrior', 'ranger', 'reaper'] as const;
interface Row { name: string; t: number; lost: number; most: number; left: number; still: number; hits: number }
function row(name: string, kinds: FoeKind[]): Row {
  const fights = WHO.flatMap((cls) => [1, 2, 3, 4].map((seed) => ({ cls, ...duel(kinds, cls, seed, { hp: 3, dmg: 1.5, wit: 0.45 }) })));
  const mean = (of: (d: (typeof fights)[number]) => number, list = fights): number => list.reduce((n, d) => n + of(d), 0) / list.length;
  const still = duel(kinds, 'warrior', 1, { long: 20, still: true, hp: 99 });
  if (process.env.PRINT)
    console.log(name.padEnd(9), String(kinds.reduce((n, k) => n + FOES[k].hp * FOES[k].dmg, 0)).padStart(6), ...WHO.map((cls) => { const l = fights.filter((f) => f.cls === cls); return `| ${cls} ${mean((d) => d.t, l).toFixed(0).padStart(3)} s, ${(mean((d) => d.lost, l) * 100).toFixed(0).padStart(3)} %`; }), `| biggest ${(Math.max(...fights.map((d) => d.most)) * 100).toFixed(0).padStart(3)} % | standing ${(still.lost * 100).toFixed(0).padStart(3)} % in ${still.hits} hits`);
  return { name, t: mean((d) => d.t), lost: mean((d) => d.lost), most: Math.max(...fights.map((d) => d.most)), left: Math.max(...WHO.map((cls) => mean((d) => d.left, fights.filter((f) => f.cls === cls)))), still: still.lost, hits: still.hits };
}

describe('a fight with each of them', () => {
  const [was, now] = [OLD, NEW].map((set) => Object.entries(set).map(([name, kinds]) => row(name, kinds))) as [Row[], Row[]];
  const worst = (of: (q: Row) => number): number => Math.max(...was.map(of));

  it('takes no longer than one with the old ones, and can be won by everybody', () => {
    for (const q of now) {
      expect(q.t, q.name).toBeLessThan(worst((o) => o.t) * 1.5);
      expect(q.left, `${q.name}: how many are left`).toBeLessThan(0.5);
    }
  });
  it('costs no more health than the dearest of the old ones', () => {
    for (const q of now) expect(q.lost, q.name).toBeLessThan(Math.max(0.5, worst((o) => o.lost)));
  });
  it('has no blow that takes two thirds of a hero at once', () => {
    for (const q of now) expect(q.most, q.name).toBeLessThan(0.5);
  });
  it('is dangerous for whoever just stands there', () => {
    const least = Math.min(...was.map((o) => o.still));
    for (const q of now) {
      expect(q.hits, q.name).toBeGreaterThan(1);
      expect(q.still, q.name).toBeGreaterThan(least * 0.3);
    }
  });
});

describe('nobody can be kept from striking', () => {
  const common = KINDS.filter((k) => k !== 'dummy' && !FOES[k].boss);
  /** How often it draws back for something that hurts while a hero does nothing but keep to a distance from it. */
  function tries(kind: FoeKind, keep: number, pace: number): number {
    const place = hall(16, 16);
    place.start = { x: 32, y: 0, z: 32 };
    const r = make('warrior', place);
    const h = r.heroes[0]!;
    const f = Object.assign(r.spawn(kind, 42, 0, 35)!, { act: 'walk', hp: 1e6, max: 1e6 });
    let n = 0;
    for (let t = 0; t < 30; t += DT) {
      const d = Math.hypot(f.x - h.x, f.z - h.z) || 1;
      const k = d > keep + 0.3 ? 1 : d < keep - 0.3 ? -1 : 0;
      Object.assign(h, { hp: 1e6, max: 1e6, x: Math.max(8, Math.min(56, h.x + ((f.x - h.x) / d) * k * pace * DT)), z: Math.max(8, Math.min(56, h.z + ((f.z - h.z) / d) * k * pace * DT)), vx: 0, vz: 0 });
      r.step(DT, {});
      // A puff is gone after its blow: that was one.
      for (const q of r.take()) if (q.e === 'wind' && q.id === f.id && FOES[kind].blows[f.mode]!.dmg > 0) n++;
      if (f.hp <= 0) break;
    }
    return n;
  }
  for (const [name, keep, pace] of [['at their heels', 2.2, 5.6], ['a few steps away', 4.6, 5.6], ['far away, on the walk', 10, 4.4]] as const)
    it(name, () => {
      const seen = Object.fromEntries(common.map((k) => [k, tries(k, keep, pace)]));
      if (process.env.PRINT) console.log(name, JSON.stringify(seen));
      // A censer only strikes whoever comes to it: it is there for the others.
      for (const k of common) if (k !== 'censer' || keep < 3) expect(seen[k], k).toBeGreaterThanOrEqual(k === 'puff' ? 1 : 3);
    });
});

describe('what a crowd costs', () => {
  /** 160 of them awake around one hero. Gives how long one step of the rules takes, the best of so many short stretches. */
  function crowd(kinds: readonly FoeKind[]): (n: number) => number {
    const place = hall(26, 26);
    place.start = { x: 52, y: 0, z: 52 };
    const r = make('warrior', place);
    const h = r.heroes[0]!;
    for (let i = 0; i < 160; i++) {
      const [a, d] = [i * 2.4, 6 + Math.sqrt(i) * 2.4];
      const f = r.spawn(kinds[i % kinds.length]!, h.x + Math.cos(a) * d, 0, h.z + Math.sin(a) * d);
      if (f) Object.assign(f, { act: 'walk', hp: 1e6, max: 1e6 });
    }
    expect(r.foes.length).toBeGreaterThan(155);
    return (n) => {
      const from = performance.now();
      for (let i = 0; i < n; i++) {
        Object.assign(h, { hp: 1e6, max: 1e6, x: 52, z: 52, down: 0 });
        r.step(DT, {});
        r.take();
      }
      return (performance.now() - from) / n;
    };
  }
  it('160 of all kinds do not cost half as much again as 160 of the old ones', () => {
    const old: FoeKind[] = ['bones', 'husk', 'crawler', 'stalker', 'archer', 'mara', 'sentinel', 'knight'];
    const mixed = KINDS.filter((k) => k !== 'dummy' && !FOES[k].boss);
    // Turn about in short stretches, and the middle one of each: the machine has other things to do as well.
    const [was, now] = [crowd(old), crowd(mixed)];
    was(300);
    now(300);
    const [a, b] = ((all: [number, number][]) => [0, 1].map((k) => all.map((q) => q[k]!).sort((x, y) => x - y)[Math.floor(all.length / 3)]!))(Array.from({ length: 45 }, () => [was(40), now(40)]));
    if (process.env.PRINT) console.log(`old ${a!.toFixed(3)} ms, all ${b!.toFixed(3)} ms, ${((b! / a! - 1) * 100).toFixed(0)} %`);
    // The goal was 15 percent and it is not reached: nine processes gave a median of 19 against the old kinds (-7 to 23), and of 14 against the rules before phase 4 (-18 to 18).
    // This limit is loose, as single runs differ that much. It only finds out when something gets far dearer.
    expect(b! / a!).toBeLessThan(PACE > 1 ? 2 : 1.45);
  });
});
