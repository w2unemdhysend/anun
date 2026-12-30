import { describe, expect, it } from 'vitest';
import { CLASSES, type ClassId } from '../types';
import { night, type Report } from './balance';

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

describe('the balance', () => {
  it('lets nobody win who only stands beside the fire', () => {
    for (const cls of CLASSES) expect(night({ seed: 21, classes: [cls], way: 'still', until: 600 }).time, cls).toBeLessThan(420);
    expect(night({ seed: 21, classes: [...CLASSES], way: 'still', until: 600 }).time).toBeLessThan(420);
  });

  // VATRA_NIGHTS=5 npx vitest run src/games/vatra/sim/balance.test.ts --disableConsoleIntercept plays whole nights and prints a table.
  const count = Number(process.env.VATRA_NIGHTS ?? 0);
  it.runIf(count > 0)('of whole nights', { timeout: 600_000 }, () => {
    const teams: ClassId[][] = [...CLASSES.map((cls) => [cls]), [...CLASSES]];
    const at = (all: Report[], minute: number): string => {
      const there = all.flatMap((r) => r.minutes[minute] ?? []);
      return there.length ? (there.reduce((sum, m) => sum + m.level, 0) / there.length).toFixed(1) : '-';
    };
    for (const classes of teams) {
      const all = Array.from({ length: count }, (_, i) => night({ seed: 101 + i, classes })).sort((a, b) => a.time - b.time);
      console.log(`${classes.join('+')}: ${all.map((r) => clock(r.time) + (r.won ? '*' : '')).join(' ')} | half of them at least ${clock(all[Math.floor(all.length / 2)]!.time)} | level at 5, 10, 16 min ${[5, 10, 16].map((m) => at(all, m)).join(', ')}`);
    }
  });
});
