import { useEffect } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { host, vote } from '../app/session';
import { t } from '../app/settings';
import { lobby, modal, myId, pictures } from '../app/state';
import { CARTRIDGES, type Cartridge } from '../games';
import { isGameId } from '../games/cores';
import { Avatar } from './art';
import { Btn } from './bits';
import { Icon } from './icons';
import { lessonsOver } from './Lesson';

/** Keeps the room together and goes back to the shelf. Also works in the middle of a match. */
export const SwitchGame = () => (
  <Btn
    tone="blue"
    icon="swap"
    cls="tall"
    onClick={() => {
      modal.value = null;
      host.value?.backToLobby();
    }}
  >
    {t.value.match.switch}
    <small>{t.value.match.switchHint}</small>
  </Btn>
);

const FACES = 3;

/** Who has asked for this game. */
const Voters = ({ game }: { game: string }) => {
  const seats = lobby.value?.seats.filter((s) => s.vote === game) ?? [];
  if (!seats.length) return null;
  return (
    <span class="next-votes" key={seats.length} role="img" aria-label={`${t.value.lobby.votes(seats.length)}: ${seats.map((s) => s.name).join(', ')}`}>
      {seats.slice(0, FACES).map((s) => (
        <Avatar key={s.id} avatar={s.avatar} picture={pictures.value[s.id]} />
      ))}
      <b>{seats.length}</b>
    </span>
  );
};

/** One of the games that can follow. The host starts it, everybody else asks for it. */
const Next = ({ cart }: { cart: Cartridge }) => {
  const tr = t.value.match;
  const room = lobby.value!;
  const { title } = cart.text(t.value);
  const same = room.game === cart.id;
  const hosting = !!host.value;
  const mine = room.seats.some((s) => s.id === myId.value && s.vote === cart.id);
  const name = hosting ? (same ? tr.again : tr.play(title)) : same ? tr.wishAgain : tr.wish(title);
  return (
    <button
      type="button"
      class={`next-game ${cart.tone} ${same ? 'same' : ''} ${mine ? 'on' : ''}`}
      aria-pressed={hosting ? undefined : mine}
      aria-label={name}
      title={name}
      onClick={() => {
        if (hosting) return host.value?.next(cart.id);
        sfx.toggle(!mine);
        vote(mine ? null : cart.id);
      }}
    >
      <span class="next-art" aria-hidden="true">
        <cart.Art />
      </span>
      <span class="next-name">
        <Icon name={mine ? 'check' : hosting ? (same ? 'refresh' : 'play') : same ? 'refresh' : 'hand'} size={17} />
        {same ? tr.againShort : title}
      </span>
      <Voters game={cart.id} />
    </button>
  );
};

/**
 * The end of every game's result screen: what the room does next. Among friends everybody can say what they would
 * like, and the host goes straight there. `lobby` are a game's own words for the way back to the lobby.
 */
export const AfterMatch = ({ lobby: words }: { lobby?: { text: string; hint: string } }) => {
  const tr = t.value.match;
  const hosting = !!host.value;
  useEffect(() => {
    const game = lobby.peek()?.game;
    if (isGameId(game)) lessonsOver(game);
  }, []);
  if (!lobby.value?.open)
    return hosting ? (
      <>
        <SwitchGame />
        <Btn tone="green" icon="refresh" onClick={() => host.value?.start()}>
          {tr.again}
        </Btn>
      </>
    ) : null;
  const ready = CARTRIDGES.filter((c) => !c.planned);
  // The game that has just been played comes last, where the way on has always been.
  const row = [...ready.filter((c) => c.id !== lobby.value!.game), ...ready.filter((c) => c.id === lobby.value!.game)];
  return (
    <div class="next" role="group" aria-label={tr.next}>
      <p>
        <b>{tr.next}</b>
        <small>{hosting ? tr.nextHost : tr.nextGuest}</small>
      </p>
      {hosting && (
        <Btn tone="ink" cls="next-lobby" icon="people" label={`${words?.text ?? tr.switch}. ${words?.hint ?? tr.switchHint}`} onClick={() => host.value?.backToLobby()}>
          {words?.text ?? tr.lobby}
        </Btn>
      )}
      {row.map((cart) => (
        <Next key={cart.id} cart={cart} />
      ))}
    </div>
  );
};
