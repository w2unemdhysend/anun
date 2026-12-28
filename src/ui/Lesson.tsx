import { useEffect } from 'preact/hooks';
import { finish, isOpen, keep, kept, learn, nextOf } from '../app/lessons';
import { progress } from '../app/profile';
import { t } from '../app/settings';
import { GAME_IDS, type GameId } from '../games/cores';
import { Icon } from './icons';

/** Seen for less than this, it has not been read: it comes again next time. */
const READ = 1500;

/** The line of advice for this moment, if there is one left. It counts as given once its moment has passed. */
export function useLesson<Id extends string>(game: GameId, fits: readonly Id[]): Id | null {
  const id = isOpen(kept.value, game, progress.value.stats) ? (nextOf(kept.value, game, fits) as Id | null) : null;
  useEffect(() => {
    if (!id) return;
    const from = performance.now();
    return () => {
      if (performance.now() - from > READ) keep(learn(kept.peek(), game, id));
    };
  }, [game, id]);
  return id;
}

/** How it looks in every game. The game decides where there is room for it. */
export const Lesson = ({ game, id, text, cls = '' }: { game: GameId; id: string; text: string; cls?: string }) => (
  <div class={`lesson ${cls}`} role="status" key={id} data-plate>
    <Icon name="bulb" size={20} />
    <p>{text}</p>
    <button type="button" aria-label={t.value.settings.lessonOk} title={t.value.settings.lessonOk} onClick={() => keep(learn(kept.peek(), game, id))}>
      <Icon name="check" size={18} />
    </button>
  </div>
);

/** The first match of a game is over: from now on its player knows how it goes. */
export const lessonsOver = (game: GameId): void => keep(finish(kept.peek(), game));

/** Whether any game still has advice to give. */
export const lessonsLeft = (): boolean => GAME_IDS.some((game) => isOpen(kept.value, game, progress.value.stats));
export const noLessons = (): void => keep(GAME_IDS.reduce(finish, kept.peek()));
