import { go } from '../app/nav';
import { patch, settings, t } from '../app/settings';
import { modal } from '../app/state';
import { sfx } from '../audio/sfx';
import { CARTRIDGES, type Cartridge } from '../games';
import { isGameId } from '../games/cores';
import { Logo } from './art';
import { Btn, KeyHints, LangSwitch, SoundButton, ThemeButton } from './bits';
import { useCode } from './code';
import { Icon } from './icons';
import { ProfileCard } from './Profile';

const BigCart = ({ cart }: { cart: Cartridge }) => {
  const tr = t.value;
  const { title, tagline } = cart.text(tr);
  const seats = `${cart.minPlayers}–${cart.maxPlayers}`;
  const inside = (
    <>
      <span class="gc-shell">
        <i class="gc-grip" />
        <span class="gc-label">
          <cart.Art />
          <span class="gc-seats" aria-label={`${cart.minPlayers}–${tr.common.players(cart.maxPlayers)}`}>
            <Icon name="people" size={15} />
            {seats}
          </span>
          {cart.planned && (
            <span class="gc-soon">
              <Icon name="lock" size={13} />
              {tr.hub.soon}
            </span>
          )}
        </span>
        <span class="gc-plate">
          <b>{title}</b>
          <small>{tagline}</small>
        </span>
        {!cart.planned && (
          <span class="gc-go">
            <Icon name="play" size={18} />
            {tr.hub.play}
          </span>
        )}
      </span>
    </>
  );
  return (
    <li class={`gc ${cart.tone} ${cart.planned ? 'planned' : 'ready'}`}>
      {cart.planned ? (
        inside
      ) : (
        <button
          type="button"
          class="quiet"
          data-first={cart.id === settings.value.game || undefined}
          onClick={() => {
            sfx.insert();
            if (isGameId(cart.id)) patch({ game: cart.id });
            go('menu');
          }}
        >
          {inside}
        </button>
      )}
    </li>
  );
};

/** Somebody read a code out loud: into their room from the very first screen. */
const QuickJoin = () => {
  const tr = t.value;
  const { ready, join, field } = useCode();
  return (
    <form class="quick" onSubmit={join} title={tr.hub.quickHint}>
      <Icon name="link" size={19} />
      <input {...field} placeholder={tr.hub.quick} />
      <button type="submit" class="btn yellow" disabled={!ready}>
        <span>{tr.menu.join}</span>
      </button>
    </form>
  );
};

/** The shelf of the console: every game is a cartridge, and the ones still being made already stand there. */
export const Hub = () => {
  const tr = t.value;
  return (
    <main class="hub">
      <header class="hub-top">
        <ProfileCard />
        <QuickJoin />
        <div class="hub-tools">
          <LangSwitch />
          <ThemeButton />
          <SoundButton />
          <Btn tone="ink" cls="square" icon="gear" label={tr.menu.settings} onClick={() => (modal.value = 'settings')} />
        </div>
      </header>
      <div class="hub-head">
        <Logo />
        <h1>{tr.hub.pick}</h1>
      </div>
      <section class="rack" aria-label={tr.hub.title}>
        <ul>
          {CARTRIDGES.map((cart) => (
            <BigCart key={cart.id} cart={cart} />
          ))}
        </ul>
      </section>
      <KeyHints top />
    </main>
  );
};
