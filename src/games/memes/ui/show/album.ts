import { effect, signal } from '@preact/signals';
import type { ShownEntry } from '../../engine';
import { view } from '../../state';
import { gather } from './gather';

/** All memes of this match with their authors and marks. The host only sends those of the present round. */
export const album = signal<ShownEntry[]>([]);
/** The one that somebody wants to see large, chosen on the results. */
export const wanted = signal<ShownEntry | null>(null);

effect(() => {
  const v = view.value;
  album.value = v ? gather(album.peek(), v) : [];
  if (v?.phase !== 'over') wanted.value = null;
});
