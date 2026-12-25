import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { FRAMES } from '../profile/cosmetics';
import painted from './frameArt.json';
import { Frame } from './frames';

const FOLDER = 'public/frames/';
const files = new Set(Object.values(painted).flatMap((parts) => parts.map((p) => `${p.f}.webp`)));

const weight = (parts: { f: string }[]) => [...new Set(parts.map((p) => p.f))].reduce((sum, f) => sum + statSync(`${FOLDER}${f}.webp`).size, 0);

test('every frame on offer has a drawing', () => {
  for (const { id } of FRAMES) expect(Frame({ id }) !== null, id).toBe(id !== 'none');
});

test('every painted frame is on offer, and its pictures are there with none left over', () => {
  const ids: string[] = FRAMES.map((f) => f.id);
  for (const id of Object.keys(painted)) expect(ids).toContain(id);
  for (const f of files) expect(existsSync(FOLDER + f), f).toBe(true);
  expect(readdirSync(FOLDER).filter((f) => !files.has(f))).toEqual([]);
});

test('frames stay light: 60 kB at most, 30 kB on average', () => {
  const sizes = Object.entries(painted).map(([id, parts]) => [id, weight(parts)] as const);
  for (const [id, size] of sizes) expect(size, id).toBeLessThan(60_000);
  expect(sizes.reduce((sum, [, size]) => sum + size, 0) / sizes.length).toBeLessThan(30_000);
});

test('every frame has something that moves, and every movement is one that the styles know', () => {
  const css = readFileSync('src/frames.css', 'utf8');
  for (const [id, parts] of Object.entries(painted) as [string, { move?: string; cells?: number }[]][]) {
    const moves = parts.flatMap((p) => p.move ?? (p.cells ? ['strip'] : []));
    expect(moves.length, id).toBeGreaterThan(0);
    for (const m of moves) expect(css, `${id}: ${m}`).toContain(`.mv-${m}`);
  }
});

test('helper classes of the frames are not styled anywhere else', () => {
  // A shared name once gave the fire the plate and padding of a button.
  const others = readdirSync('src').filter((f) => f.endsWith('.css') && f !== 'frames.css').map((f) => readFileSync(`src/${f}`, 'utf8')).join('\n');
  for (const c of ['away', 'behind', 'fr-fast', 'fr-cells', 'fr-clip']) expect(others, c).not.toMatch(new RegExp(`(?:^|[\\s,(])\\.${c}(?![\\w-])`, 'm'));
});
