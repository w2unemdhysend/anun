import { useEffect, useState } from 'preact/hooks';
import { throwSticker } from '../app/live';
import { settings, t } from '../app/settings';
import { layout, lobby, modal, toast, trayOpen } from '../app/state';
import { gameOf } from '../games';
import { stickers } from '../stickers/pack';
import { Btn, LangSwitch, SoundButton } from './bits';

const Tray = () => {
  const tr = t.value.stickers;
  return (
    <div class="tray">
      <div class="tray-grid" role="group" aria-label={t.value.hud.stickers}>
        {stickers.value.map((s, i) => (
          <button key={s.id} type="button" class="quiet" aria-label={tr.names[s.id] ?? s.title} title={tr.names[s.id] ?? s.title} onClick={() => throwSticker(i)}>
            <img src={s.url} alt="" loading="lazy" decoding="async" draggable={false} />
            {s.hotkey && <i>{s.hotkey}</i>}
          </button>
        ))}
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
        {trayOpen.value && <Tray />}
        <Toast errors={game.text(t.value).errors} />
      </div>
      <game.Result />
    </>
  );
};
