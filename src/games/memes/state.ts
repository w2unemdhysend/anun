import { signal, computed } from '@preact/signals';
import { t } from '../../app/settings';
import type { PlayerView } from './engine';
import type { Meme } from './meme';

/** What MemeForge's screen shows right now. */
export const view = signal<PlayerView | null>(null);
/** performance.now() at which the time is up, and how long it was. null: no clock runs. */
export const clock = signal<{ end: number; total: number } | null>(null);
/** The match is over and its results lie on top. */
export const results = signal(false);
/** The meme in hand. `key` is the phase it belongs to: another key, another meme. */
export const draft = signal<{ key: string; meme: Meme } | null>(null);
export const tx = computed(() => t.value.games.memes);
/** Whether the game waits for this player. */
export const mayAct = (v: PlayerView): boolean => {
  if (v.phase === 'write') return !v.desk?.sent;
  return v.phase === 'show' && !!v.entry && !v.entry.mine && !v.ready[v.me];
};

/** Seconds left, never more than there were. null without a clock. */
export const secondsLeft = (now = performance.now()): number | null => (clock.peek() ? Math.max(0, Math.min(Math.ceil(clock.peek()!.total / 1000), Math.ceil((clock.peek()!.end - now) / 1000))) : null);
