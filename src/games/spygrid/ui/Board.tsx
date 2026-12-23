import { act } from '../../../app/session';
import { lobby, pictures } from '../../../app/state';
import { sfx } from '../../../audio/sfx';
import { Framed } from '../../../ui/frames';
import { Icon } from '../../../ui/icons';
import { isAgent, teamOf, type Color, type PlayerView } from '../engine';
import { keyShown, results, tx } from '../state';
import { Emblem } from './emblems';
import { fit } from './fit';

export const canGuess = (v: PlayerView): boolean => v.phase === 'guess' && isAgent(v.role) && teamOf(v.role) === v.team;

/** A click is a vote; a second one takes it back. */
export function voteFor(v: PlayerView, tile: number): void {
  if (!canGuess(v) || v.tiles[tile] !== null) return;
  const off = v.votes[v.me] === tile;
  sfx.colorTick(off ? 0 : 3);
  act({ type: 'vote', tile: off ? null : tile });
}

const MOST_FACES = 4;

export const Face = ({ seat, cls = '' }: { seat: number; cls?: string }) => {
  const s = lobby.value?.seats[seat];
  return s ? (
    <span class={`face ${cls}`}>
      <Framed avatar={s.avatar} picture={pictures.value[s.id]} frame={s.frame} />
    </span>
  ) : null;
};

const Tile = ({ v, i }: { v: PlayerView; i: number }) => {
  const tr = tx.value;
  const word = v.words[i]!;
  const size = fit(word);
  const color = v.tiles[i]!;
  const open = color !== null;
  // After the match everybody sees what was where. Before that only a captain does, and can put it away.
  const secret = !open && v.key && (v.phase === 'over' || keyShown.value) ? v.key[i]! : null;
  const voters = v.votes.flatMap((t, seat) => (t === i ? [seat] : []));
  const names = voters.map((s) => lobby.value?.seats[s]?.name ?? '').join(', ');
  const nameOf = (c: Color): string => (c === 3 ? tr.neutral : c === 4 ? tr.black : tr.teams[c]!.short);
  return (
    <button
      type="button"
      data-tile={i}
      class={`quiet tile ${open ? 'open' : ''} ${size.long ? 'long' : ''} ${v.votes[v.me] === i ? 'mine' : ''} ${voters.length ? 'voted' : ''} ${secret !== null ? `k${secret}` : ''}`}
      style={size.style}
      disabled={open || !canGuess(v)}
      aria-pressed={v.votes[v.me] === i}
      aria-label={[word, open ? nameOf(color) : tr.table.hidden, secret !== null && nameOf(secret), names && tr.table.votes(names)].filter(Boolean).join(', ')}
      onClick={() => voteFor(v, i)}
    >
      <span class="tile-in">
        <span class="tile-front">
          <b>{word}</b>
          {voters.length > 0 && (
            <span class="tile-votes">
              {voters.slice(0, voters.length > MOST_FACES ? MOST_FACES - 1 : MOST_FACES).map((s) => (
                <Face key={s} seat={s} />
              ))}
              {voters.length > MOST_FACES && <em>+{voters.length - MOST_FACES + 1}</em>}
            </span>
          )}
          {secret !== null && (
            <span class={`tile-key c${secret}`}>
              <Emblem color={secret} />
            </span>
          )}
        </span>
        {open && (
          <span class={`tile-back c${color}`}>
            <Emblem color={color} />
            <b>{word}</b>
          </span>
        )}
      </span>
    </button>
  );
};

export const Board = ({ v }: { v: PlayerView }) => (
  <div class={`spy-board s${v.rules.size} ${canGuess(v) ? 'live' : ''} ${results.value !== 'none' ? 'done' : ''}`}>
    {v.words.map((_, i) => (
      <Tile key={i} v={v} i={i} />
    ))}
  </div>
);

/** The whole key at a glance, in the shape of the board next to it. */
export const Keycard = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.table;
  if (!v.key) return null;
  const on = keyShown.value;
  return (
    <button
      type="button"
      class={`quiet keycard s${v.rules.size} ${on ? 'on' : ''}`}
      aria-pressed={on}
      aria-label={on ? tr.keyOn : tr.keyOff}
      title={on ? tr.keyOn : tr.keyOff}
      onClick={() => {
        sfx.toggle(!on);
        keyShown.value = !on;
      }}
    >
      <span class="keycard-name">
        <Icon name="keycard" size={16} />
        {tr.key}
      </span>
      {on && (
        <span class="keycard-grid" aria-hidden="true">
          {v.key.map((c, i) => (
            <i key={i} class={`c${c} ${v.tiles[i] !== null ? 'gone' : ''}`}>
              <Emblem color={c} />
            </i>
          ))}
        </span>
      )}
    </button>
  );
};
