import type { PlayerView, ShownEntry } from '../../engine';

const nameOf = (e: ShownEntry): string => JSON.stringify([e.round, e.by, e.meme]);

/** The memes of a match so far: round by round, the best of each first. The very same list as long as nothing is new. */
export function gather(old: ShownEntry[], v: Pick<PlayerView, 'phase' | 'round' | 'entries' | 'best'>): ShownEntry[] {
  if (v.phase === 'write' && v.round === 1) return old.length ? [] : old;
  if (v.phase === 'round') return [...old.filter((e) => e.round < v.round), ...v.entries];
  if (v.phase !== 'over') return old;
  // Whoever came late, or has reloaded the page, has not seen all of them.
  const known = new Set(old.map(nameOf));
  const missing = v.best.filter((e) => !known.has(nameOf(e)));
  return missing.length ? [...old, ...missing].sort((a, b) => a.round - b.round) : old;
}

/** Of a list that starts with the best. */
export const bestOf = (list: readonly ShownEntry[], seat: number): ShownEntry | undefined => list.find((e) => e.by?.includes(seat));
