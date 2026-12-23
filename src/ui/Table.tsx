import { useEffect, useState } from 'preact/hooks';
import { throwSticker } from '../app/live';
import { mine } from '../app/profile';
import { settings, t } from '../app/settings';
import { layout, lobby, modal, toast, trayOpen } from '../app/state';
import { gameOf } from '../games';
import type { StickerRef } from '../stickers/custom';
import { pinned } from '../stickers/gallery';
import { stickers } from '../stickers/pack';
import { Btn, LangSwitch, SoundButton } from './bits';
import { PerfOffer } from './Performance';

const Tray = () => {
  const tr = t.value.stickers;
  const { pins } = settings.value;
  const Throw = ({ s, url, name, key9 }: { s: StickerRef; url: string; name: string; key9?: number }) => (
    <button type="button" class={`quiet ${key9 ? 'pinned' : ''}`} aria-label={name} title={name} onClick={() => throwSticker(s)}>
      <img src={url} alt="" loading="lazy" decoding="async" draggable={false} />
      {key9 && <i>{key9}</i>}
    </button>
  );
  const own = (name: string): string => name || t.value.profile.stickers.own;
  return (
    <div class="tray">
      <div class="tray-grid" role="group" aria-label={t.value.hud.stickers}>
        {pins.map((id, i) => {
          const s = pinned(id, mine.value);
          return s ? <Throw key={`key${i}`} s={s.ref} url={s.url} name={s.own ? own(s.own.name) : (tr.names[id!] ?? id!)} key9={i + 1} /> : <span key={`key${i}`} class="no-pin" />;
        })}
        {mine.value.map((s) => !pins.includes(s.id) && <Throw key={s.id} s={s.id} url={pinned(s.id, mine.value)!.url} name={own(s.name)} />)}
        {stickers.value.map((s, i) => !pins.includes(s.id) && <Throw key={s.id} s={i} url={s.url} name={tr.names[s.id] ?? s.title} />)}
      </div>
      <a class="credit" href="https://bluemoji.io/" target="_blank" rel="noreferrer noopener">
        {tr.credit}
      </a>
    </div>
  );
};

const Toast = ({ errors }: { errors: Record<string, string> }) => {
  const [show, setShow] = useState(false);
  const v = toast.value;
  useEffect(() => {
    if (!v) return;
    setShow(true);
    const id = setTimeout(() => setShow(false), 1900);
    return () => clearTimeout(id);
  }, [v?.at]);
  return show && v ? (
    <div class="toast" role="status" key={v.at}>
      {errors[v.key]}
    </div>
  ) : null;
};

/**
 * The frame around every game: menu, sound, language, stickers and short messages are always in the
 * same place. The game fills in the middle and brings its own results.
 */
export const Table = () => {
  const l = layout.value;
  const room = lobby.value;
  if (!l || !room) return null;
  const game = gameOf(room.game);
  const tr = t.value.hud;
  return (
    <>
      <div
        class={`hud ${l.portrait ? 'portrait' : l.H < 520 ? 'short' : 'wide'}`}
        style={{ '--side': `${l.hand.x0}px`, '--hand': `${l.hand.budget}px`, '--bottom': `${l.H - l.hand.bottom}px` }}
      >
        <div class="corner left">
          <Btn tone="ink" cls="square" icon="dots" label={tr.menu} onClick={() => (modal.value = 'leave')} />
          <SoundButton />
          {game.Corner && <game.Corner />}
        </div>
        <div class="corner right">
          {settings.value.spam && <Btn tone="ink" cls={`square ${trayOpen.value ? 'on' : ''}`} icon="sticker" label={tr.stickers} onClick={() => (trayOpen.value = !trayOpen.value)} />}
          <LangSwitch />
        </div>
        <game.Arena />
        <PerfOffer />
        {trayOpen.value && <Tray />}
        <Toast errors={game.text(t.value).errors} />
      </div>
      <game.Result />
    </>
  );
};
