import { computed, signal } from '@preact/signals';
import { t } from '../../app/settings';
import { isAgent, isCaptain, teamOf, type PlayerView } from './engine';

/** What SpyGrid's screen shows right now. */
export const view = signal<PlayerView | null>(null);
/** performance.now() at which the time is up, and how long it was. */
export const clock = signal<{ end: number; total: number } | null>(null);
/** Markers and the small keycard, for those who may see them. */
export const keyShown = signal(true);
/** The match is over and its results lie on top, or are folded away for a look at the board. */
export const results = signal<'none' | 'open' | 'folded'>('none');
export const tx = computed(() => t.value.games.spygrid);
export const canGuess = (v: PlayerView): boolean => v.phase === 'guess' && isAgent(v.role) && teamOf(v.role) === v.team;
/** Whether the game waits for this player. */
export const mayAct = (v: PlayerView): boolean => canGuess(v) || (v.phase === 'clue' && isCaptain(v.role) && teamOf(v.role) === v.team);
/** Who won, in words. */
export const verdict = computed(() => {
  const v = view.value;
  const tr = tx.value.over;
  if (!v?.outcome) return '';
  const { winner } = v.outcome;
  if (winner === null) return tr.coopLost;
  if (v.teams.length === 1) return tr.coopWon;
  return teamOf(v.role) === winner ? tr.youWon : tr.won(tx.value.teams[winner]!.name);
});
