import type { ThemeId } from './palette';
import type { Place } from './place';

/** The last places, for a table that changes its size or somebody who compares two of them. */
const kept = new Map<ThemeId, Promise<Place>>();

const elsewhere = (theme: ThemeId): Promise<Place> =>
  new Promise((done, fail) => {
    const worker = new Worker(new URL('./painter.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Place>) => {
      worker.terminate();
      done(data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      fail(new Error(e.message));
    };
    worker.postMessage(theme);
  });

/** The painted place of an arena. It is loaded and painted only when somebody wants to see it. */
export function placeOf(theme: ThemeId): Promise<Place> {
  const known = kept.get(theme);
  if (known) return known;
  // Where there are no threads to be had, it is painted right here.
  const made = elsewhere(theme).catch(async () => (await import('./place')).paintPlace(theme));
  if (kept.size > 2) kept.delete(kept.keys().next().value!);
  kept.set(theme, made);
  made.catch(() => kept.delete(theme));
  return made;
}
