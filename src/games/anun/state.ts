import { computed, signal } from '@preact/signals';
import { t } from '../../app/settings';
import type { PlayerView } from './engine';

/** What the table currently shows. Follows the animations, then settles on the authoritative view. */
export interface Hud {
  view: PlayerView;
  counts: number[];
  turn: number;
  stack: number;
  pile: number;
  color: number;
  /** false while cards are still flying. */
  settled: boolean;
}
export const hud = signal<Hud | null>(null);
export const patchHud = (p: Partial<Hud>): void => {
  if (hud.value) hud.value = { ...hud.value, ...p };
};

export const clock = signal<{ end: number; total: number } | null>(null);
export const prompt = signal<{ kind: 'color' | 'target'; card: number } | null>(null);
export const scoreboard = signal(false);
/** The decision for which ANUN! has just been pressed, so that the button answers before the host does. */
export const calledAt = signal('');
/** The ANUN! word stands in the middle: the small labels on the piles stay out of its way. */
export const wordAbove = signal(false);
/** Where the draw pile is on screen. */
export const pileAt = signal({ x: 0, y: 0 });

/** ANUN's own texts in the current language. */
export const tx = computed(() => t.value.games.anun);
