import { sfx } from '../audio/sfx';
import { host, selectGame, vote } from '../app/session';
import { t } from '../app/settings';
import { lobby, myId, pictures } from '../app/state';
import { CARTRIDGES, type Cartridge } from '../games';
import type { LobbyState } from '../net/protocol';
import { Avatar } from './art';
import { Icon } from './icons';

const FACES = 4;

const Cart = ({ cart, room }: { cart: Cartridge; room: LobbyState }) => {
  const tr = t.value.lobby;
  const { title, tagline } = cart.text(t.value);
  const on = room.game === cart.id;
  const voters = room.seats.filter((s) => s.vote === cart.id);
  const mine = voters.some((s) => s.id === myId.value);
  const ask = !host.value && !on;
  const seats = `${cart.minPlayers}–${cart.maxPlayers}`;
  const insert = (): void => {
    if (on) return;
    sfx.slap(0.9);
    selectGame(cart.id);
  };
  return (
    <li class={`cart ${cart.tone} ${on ? 'on' : ''} ${cart.planned ? 'planned' : ''} ${ask ? 'ask-for' : ''}`}>
      <div class="cart-shell">
        <i class="cart-led" />
        <div class="cart-label">
          <cart.Art />
          <div class="cart-plate">
            <h3>{title}</h3>
            <p>{tagline}</p>
          </div>
          <span class="cart-seats" aria-label={t.value.common.players(cart.maxPlayers)}>
            <Icon name="people" size={15} />
            {seats}
          </span>
        </div>
      </div>
      {host.value && !cart.planned && <button type="button" class="cart-hit quiet" aria-pressed={on} aria-label={`${title}. ${tagline}. ${seats}`} onClick={insert} />}
      <div class="cart-top">
        {(on || cart.planned) && <span class="cart-tag">{on ? tr.onTable : tr.planned}</span>}
        {voters.length > 0 && (
          <span class="cart-votes" key={voters.length} role="img" aria-label={`${tr.votes(voters.length)}: ${voters.map((s) => s.name).join(', ')}`}>
            {voters.slice(0, FACES).map((s) => (
              <Avatar key={s.id} avatar={s.avatar} picture={pictures.value[s.id]} />
            ))}
            <b>{voters.length}</b>
          </span>
        )}
      </div>
      {ask && (
        <button
          type="button"
          class={`cart-vote quiet ${mine ? 'on' : ''}`}
          aria-pressed={mine}
          aria-label={`${mine ? tr.unvote : tr.voteFor}: ${title}`}
          title={mine ? tr.unvote : tr.voteFor}
          onClick={() => {
            sfx.toggle(!mine);
            vote(mine ? null : cart.id);
          }}
        >
          <Icon name={mine ? 'check' : 'hand'} size={22} />
          <span>{tr.vote}</span>
        </button>
      )}
    </li>
  );
};

/** The row of cartridges. The host pushes one into the slot; everybody else can ask for another. */
export const Shelf = () => {
  const room = lobby.value;
  if (!room) return null;
  return (
    <section class="shelf" aria-label={t.value.lobby.pickGame}>
      <ul>
        {CARTRIDGES.map((cart) => (
          <Cart key={cart.id} cart={cart} room={room} />
        ))}
      </ul>
    </section>
  );
};
