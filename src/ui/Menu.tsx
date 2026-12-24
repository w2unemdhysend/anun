import type { ComponentChildren, FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { back, go } from '../app/nav';
import { rank } from '../app/profile';
import { createRoom, joinRoom, leave, playSolo } from '../app/session';
import { patch, settings, t } from '../app/settings';
import { internet, invitedTo, modal, openProfile, studio } from '../app/state';
import { gameOf } from '../games';
import { CODE_LENGTH } from '../net/adapter';
import { MAX_NAME } from '../net/protocol';
import { Logo } from './art';
import { Btn, KeyHints, LangSwitch, NetSign, SoundButton, ThemeButton, type Tone } from './bits';
import { useCode } from './code';
import { BLUE, Card, Fan, GREEN, INK, PAPER, RED, Stage, YELLOW } from './diagrams';
import { Icon } from './icons';
import { ProfileCard } from './Profile';
import { TableWindow } from './TableWindow';

/* ------------------------------------------------------------ pictures on the plates */

const SoloArt = () => (
  <Stage>
    <g transform="translate(120 58)">
      <path d="M0-50v-8" stroke={INK} stroke-width="6" />
      <circle cy="-60" r="7" fill={YELLOW.base} stroke={INK} stroke-width="4" />
      <path d="M-46-44h92v62h-92z" fill={PAPER} stroke={INK} stroke-width="5" />
      <path d="M-34-32h68V4h-68z" fill={INK} />
      <path d="M-22-20h14v14h-14zM8-20h14v14H8z" fill={YELLOW.light} />
      <path d="M-58-24v24M58-24v24" stroke={INK} stroke-width="8" />
    </g>
    <Card x={74} y={98} r={-16} tone={BLUE} label="8" />
    <Card x={120} y={104} r={0} tone={GREEN} label="+2" />
    <Card x={166} y={98} r={16} tone={YELLOW} label="3" />
  </Stage>
);

/** Three hands around one table. */
const FriendsArt = () => (
  <Stage>
    <path d="M36 78L120 40l84 38-84 40z" fill={BLUE.deep} />
    <path d="M36 72L120 34l84 38-84 40z" fill={BLUE.dark} />
    <path d="M60 72L120 45l60 27-60 28z" fill="#ffb14a" />
    <path d="M60 72L120 45v27z" fill={PAPER} opacity=".45" />
    <Card x={120} y={66} r={-8} tone="wild" s={0.85} />
    <Fan x={40} y={52} n={4} tone={RED.dark} s={0.95} />
    <Fan x={120} y={22} n={4} tone={GREEN.dark} s={0.8} />
    <Fan x={200} y={52} n={4} tone={RED.dark} s={0.95} />
  </Stage>
);

/** A hand half painted over with other backs. */
const DesignArt = () => (
  <Stage>
    <Fan x={104} y={66} n={5} tone={RED.base} s={2} />
    <g transform="translate(150 58) rotate(32)">
      <path d="M-9-62h18v66h-18z" fill={PAPER} stroke={INK} stroke-width="4" />
      <path d="M-12 2h24v16h-24z" fill="#a9b4c4" stroke={INK} stroke-width="4" />
      <path d="M-14 18h28c0 16-10 18-14 32-4-14-14-16-14-32z" fill={BLUE.base} stroke={INK} stroke-width="4" />
    </g>
    <path d="M46 104c22-14 52 8 88-6 16-6 30-4 44 4-26 18-54 8-74 14-24 8-46 4-58-12z" fill={BLUE.base} stroke={INK} stroke-width="4" />
  </Stage>
);

/* ------------------------------------------------------------ frame shared by both screens */

/** Choices on one side, the player's own table alive on the other. A game without cards shows itself there instead. */
const Deck = ({ cls, children }: { cls: string; children: ComponentChildren }) => {
  const Show = gameOf(settings.value.game).menu?.Show as FunctionComponent | undefined;
  return (
    <main class={`deck ${cls}`}>
      <header class="deck-top">
        <Logo small />
        <ProfileCard compact />
        <LangSwitch />
        <ThemeButton />
        <SoundButton />
      </header>
      <section class="deck-side">{children}</section>
      {Show ? <Show /> : <TableWindow />}
    </main>
  );
};

/** The plate the player went through last: coming back, the keyboard stands on it again. */
let last = 'solo';

const Plate = ({ id, tone, title, text, Art, onClick }: { id: string; tone: Tone; title: string; text: string; Art: () => ComponentChildren; onClick: () => void }) => (
  <button
    type="button"
    class={`plate ${tone}`}
    data-first={last === id || undefined}
    onClick={() => {
      last = id;
      onClick();
    }}
  >
    <Art />
    <span>
      <b>{title}</b>
      <small>{text}</small>
    </span>
    <Icon name="play" size={20} />
  </button>
);

/** The main menu of the game whose cartridge has been put in. */
export const Menu = () => {
  const tr = t.value.menu;
  const nav = useRef<HTMLElement>(null);
  const game = gameOf(settings.value.game);
  const { title, menu } = game.text(t.value);
  const words = menu ?? tr;
  const art = game.menu;
  useEffect(() => nav.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true }), []);
  return (
    <Deck cls="main-menu">
      {art ? <art.Logo /> : <Logo />}
      <p class="tagline">{words.tagline}</p>
      <nav ref={nav} aria-label={title}>
        <Plate id="solo" tone="red" title={words.solo} text={words.soloHint} Art={art?.Solo ?? SoloArt} onClick={playSolo} />
        <Plate id="friends" tone="blue" title={tr.friends} text={words.friendsHint} Art={art?.Friends ?? FriendsArt} onClick={() => go('online')} />
        <Plate id="design" tone="yellow" title={tr.design} text={tr.designHint} Art={DesignArt} onClick={() => (studio.value = 'packs')} />
        <div class="plate-row">
          <Btn tone="green" icon="medal" onClick={() => openProfile()}>
            {tr.profile}
            <i class="lvl">{rank.value.level}</i>
          </Btn>
          <Btn tone="paper" icon="help" onClick={() => (modal.value = 'help')}>
            {tr.howTo}
          </Btn>
          <Btn tone="paper" icon="gear" onClick={() => (modal.value = 'settings')}>
            {tr.settings}
          </Btn>
          <button type="button" class="btn ink eject" title={tr.ejectHint} onClick={() => go('hub')}>
            <Icon name="eject" />
            <span>{tr.eject}</span>
          </button>
        </div>
      </nav>
      <KeyHints />
    </Deck>
  );
};

const NameField = () => (
  <label class="nameplate">
    <small>{t.value.menu.name}</small>
    <input value={settings.value.name} maxLength={MAX_NAME} placeholder={t.value.menu.defaultName} spellcheck={false} autocomplete="off" onInput={(e) => patch({ name: e.currentTarget.value })} />
  </label>
);

/** Somebody has followed an invite and has no name yet. One question, and the room opens. */
const WhoIsIt = () => {
  const tr = t.value;
  const form = useRef<HTMLFormElement>(null);
  const named = !!settings.value.name.trim();
  useEffect(() => {
    form.current?.querySelector('input')?.focus({ preventScroll: true });
    // Whoever goes away without a name has not taken the invite, and finds the ordinary screen next time.
    return () => void (settings.peek().name.trim() || (invitedTo.value = ''));
  }, []);
  return (
    <form
      ref={form}
      class="plate green join who"
      onSubmit={(e) => {
        e.preventDefault();
        if (named) void joinRoom(invitedTo.value);
      }}
    >
      <b>{tr.menu.whoAreYou}</b>
      <NameField />
      <button type="submit" class="btn paper" disabled={!named}>
        <span>{tr.menu.join}</span>
      </button>
      <small>{tr.menu.whoHint}</small>
    </form>
  );
};

/** Playing with friends: open a room or enter a code. */
export const Online = () => {
  const tr = t.value;
  // Newcomers are asked for a name right here; after that it lives in the profile.
  const [unnamed] = useState(() => !settings.peek().name.trim());
  const [stranger] = useState(() => unnamed && !!invitedTo.peek());
  const { code, ready, join, field } = useCode(invitedTo.value);
  return (
    <Deck cls="online">
      <header>
        <Btn tone="ink" cls="square" icon="back" label={tr.common.back} onClick={() => back(leave)} />
        <h1>{stranger ? tr.menu.invited : tr.menu.friends}</h1>
        <NetSign of={internet.value ? 'strong' : 'offline'} size={28} />
      </header>
      {stranger && <WhoIsIt />}
      {unnamed && !stranger && <NameField />}
      {!stranger && (
        <>
          <Plate id="create" tone="blue" title={tr.menu.create} text={tr.menu.createHint} Art={gameOf(settings.value.game).menu?.Friends ?? FriendsArt} onClick={() => void createRoom()} />
          <form class="plate green join" onSubmit={join}>
            <b>{invitedTo.value ? tr.menu.invited : tr.menu.joinTitle}</b>
            <div class="code-in">
              <input {...field} />
              {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <i key={i} class={i === code.length ? 'next' : ''}>
                  {code[i] ?? ''}
                </i>
              ))}
            </div>
            <button type="submit" class="btn paper" disabled={!ready}>
              <span>{tr.menu.join}</span>
            </button>
          </form>
        </>
      )}
    </Deck>
  );
};
