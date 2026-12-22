import { useState } from 'preact/hooks';
import { createRoom, joinRoom, playSolo } from '../app/session';
import { patch, settings, t } from '../app/settings';
import { invitedTo, modal } from '../app/state';
import { cleanCode, CODE_LENGTH } from '../net/adapter';
import { MAX_NAME } from '../net/protocol';
import { SUITS } from '../scene/palette';
import { Avatar, Logo } from './art';
import { Btn, LangSwitch, SoundButton } from './bits';
import { Card, Fan, Stage } from './diagrams';
import { Icon } from './icons';

const [RED, , GREEN, YELLOW] = SUITS as [(typeof SUITS)[0], (typeof SUITS)[0], (typeof SUITS)[0], (typeof SUITS)[0]];

/** Three hands around one table. */
const CreateArt = () => (
  <Stage>
    <path d="M36 78L120 40l84 38-84 40z" fill="#55060f" />
    <path d="M36 72L120 34l84 38-84 40z" fill="#a30d1c" />
    <path d="M60 72L120 45l60 27-60 28z" fill="#ffb14a" />
    <path d="M60 72L120 45v27z" fill="#fffaf0" opacity=".45" />
    <Card x={120} y={66} r={-8} tone="wild" s={0.85} />
    <Fan x={40} y={52} n={4} tone="#7c1420" s={0.95} />
    <Fan x={120} y={22} n={4} tone="#7c1420" s={0.8} />
    <Fan x={200} y={52} n={4} tone="#7c1420" s={0.95} />
  </Stage>
);

const SoloArt = () => (
  <Stage>
    <g transform="translate(120 58)">
      <path d="M0-50v-8" stroke="#071f63" stroke-width="6" />
      <circle cy="-60" r="7" fill={YELLOW.base} stroke="#071f63" stroke-width="4" />
      <path d="M-46-44h92v62h-92z" fill="#fffaf0" stroke="#071f63" stroke-width="5" />
      <path d="M-34-32h68V4h-68z" fill="#071f63" />
      <path d="M-22-20h14v14h-14zM8-20h14v14H8z" fill={YELLOW.light} />
      <path d="M-58-24v24M58-24v24" stroke="#071f63" stroke-width="8" />
    </g>
    <Card x={74} y={98} r={-16} tone={RED} label="8" />
    <Card x={120} y={104} r={0} tone={GREEN} label="+2" />
    <Card x={166} y={98} r={16} tone={YELLOW} label="3" />
  </Stage>
);

export const Menu = () => {
  const tr = t.value;
  const s = settings.value;
  const invited = invitedTo.value;
  const [code, setCode] = useState('');
  const ready = code.length === CODE_LENGTH;
  const join = (e: Event): void => {
    e.preventDefault();
    if (ready) void joinRoom(code);
  };
  return (
    <main class={`menu ${invited ? 'invited' : ''}`}>
      <div class="corner right">
        <LangSwitch />
        <SoundButton />
      </div>
      <div class="menu-head">
        <Logo />
        <p>{tr.menu.tagline}</p>
      </div>

      <div class="idcard">
        <button type="button" class="idcard-face" onClick={() => (modal.value = 'avatar')} aria-label={tr.menu.avatar} title={tr.menu.avatar}>
          <Avatar avatar={s.avatar} />
          <i>
            <Icon name="brush" size={18} />
          </i>
        </button>
        <label>
          <small>{tr.menu.name}</small>
          <input value={s.name} maxLength={MAX_NAME} placeholder={tr.menu.defaultName} spellcheck={false} autocomplete="off" onInput={(e) => patch({ name: e.currentTarget.value })} />
        </label>
      </div>

      <div class="menu-cards">
        {invited ? (
          <button type="button" class="big red" onClick={() => void joinRoom(invited)}>
            <CreateArt />
            <b>{tr.menu.invited}</b>
            <span class="big-code">{invited}</span>
            <em>{tr.menu.join}</em>
          </button>
        ) : (
          <button type="button" class="big red" onClick={() => void createRoom()}>
            <CreateArt />
            <b>{tr.menu.create}</b>
            <span>{tr.menu.createHint}</span>
          </button>
        )}
        <button type="button" class="big blue" onClick={playSolo}>
          <SoloArt />
          <b>{tr.menu.solo}</b>
          <span>{tr.menu.soloHint}</span>
        </button>
        {!invited && (
          <form class="big green" onSubmit={join}>
            <b>{tr.menu.joinTitle}</b>
            <div class="code-in">
              <input
                value={code}
                inputMode="text"
                autocapitalize="characters"
                autocomplete="off"
                spellcheck={false}
                aria-label={tr.menu.code}
                onInput={(e) => {
                  // A pasted invite link works too.
                  const raw = e.currentTarget.value;
                  const next = cleanCode(/[?&]room=([A-Za-z0-9]+)/.exec(raw)?.[1] ?? raw);
                  e.currentTarget.value = next;
                  setCode(next);
                }}
              />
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
        )}
      </div>

      <nav class="menu-foot">
        <Btn tone="ink" icon="help" onClick={() => (modal.value = 'help')}>
          {tr.menu.howTo}
        </Btn>
        <Btn tone="ink" icon="sticker" onClick={() => (modal.value = 'stickers')}>
          {tr.menu.stickers}
        </Btn>
        <Btn tone="ink" icon="gear" onClick={() => (modal.value = 'settings')}>
          {tr.menu.settings}
        </Btn>
      </nav>
    </main>
  );
};
