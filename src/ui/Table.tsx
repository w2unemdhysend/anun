import { useEffect, useState } from 'preact/hooks';
import { pause, throwSticker, tooSoon } from '../app/live';
import { mine } from '../app/profile';
import { settings, t } from '../app/settings';
import { layout, lobby, modal, toast, trayOpen } from '../app/state';
import { gameOf } from '../games';
import type { StickerRef } from '../stickers/custom';
import { pinned } from '../stickers/gallery';
import { stickers } from '../stickers/pack';
import { Btn, LangSwitch, NetSign, SoundButton } from './bits';
import { FpsMeter, PerfOffer } from './Performance';

const Tray = ({ free }: { free: boolean }) => {
  const tr = t.value.stickers;
  const { pins } = settings.value;
  const left = useSecondsLeft();
  const Throw = ({ s, url, name, key9 }: { s: StickerRef; url: string; name: string; key9?: number }) => (
    <button type="button" class={`quiet ${key9 ? 'pinned' : ''}`} aria-label={name} title={name} aria-disabled={left > 0} onClick={() => throwSticker(s) && (trayOpen.value = false)}>
      <img src={url} alt="" loading="lazy" decoding="async" draggable={false} />
      {key9 && <i>{key9}</i>}
    </button>
  );
  const own = (name: string): string => name || t.value.profile.stickers.own;
  const box = layout.value!.drawer;
  return (
    <div class={`tray ${free ? 'free' : ''} ${left ? 'resting' : ''}`} style={free ? undefined : { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, maxHeight: `${box.h}px` }}>
      <div class="tray-grid" role="group" aria-label={t.value.hud.stickers}>
        {pins.map((id, i) => {
          const s = pinned(id, mine.value);
          return s ? <Throw key={`key${i}`} s={s.ref} url={s.url} name={s.own ? own(s.own.name) : (tr.names[id!] ?? id!)} key9={i + 1} /> : <span key={`key${i}`} class="no-pin" />;
        })}
        {mine.value.map((s) => !pins.includes(s.id) && <Throw key={s.id} s={s.id} url={pinned(s.id, mine.value)!.url} name={own(s.name)} />)}
        {stickers.value.map((s, i) => !pins.includes(s.id) && <Throw key={s.id} s={i} url={s.url} name={tr.names[s.id] ?? s.title} />)}
      </div>
      {pause.value && (
        <p class="tray-wait" role="status">
          {tr.wait(Math.max(1, left))}
          <Refill />
        </p>
      )}
      <a class="credit" href="https://bluemoji.io/" target="_blank" rel="noreferrer noopener">
        {tr.credit}
      </a>
    </div>
  );
};

/** The bar that fills up until the next sticker may fly. */
const Refill = () => pause.value && <i class="refill" key={pause.value.end} style={{ animationDuration: `${pause.value.ms}ms`, animationDelay: `${pause.value.end - pause.value.ms - performance.now()}ms` }} />;

/** Whole seconds until the next sticker, 0 when it may fly at once. */
function useSecondsLeft(): number {
  const { end } = pause.value ?? { end: 0 };
  const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
  const [, tick] = useState(0);
  useEffect(() => {
    if (!left) return;
    const id = setTimeout(() => tick((n) => n + 1), end - performance.now() - (left - 1) * 1000 + 10);
    return () => clearTimeout(id);
  }, [end, left]);
  return left;
}

const StickerButton = () => {
  const left = useSecondsLeft();
  const { stickers: name } = t.value.hud;
  return (
    <span class="sticker-button">
      <Btn
        tone="ink"
        cls={`square ${trayOpen.value ? 'on' : ''}`}
        icon="sticker"
        label={left ? `${name}. ${t.value.stickers.wait(left)}` : name}
        tag={left > 0 && <b key={tooSoon.value}>{left}</b>}
        onClick={() => (trayOpen.value = !trayOpen.value)}
      />
      <Refill />
    </span>
  );
};

/** Why something was refused, for a moment. */
export const Toast = ({ errors }: { errors: Record<string, string> }) => {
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
  const { strip, stage, docks, keys } = l;
  const px = (n: number): string => `${n.toFixed(1)}px`;
  // One line of prompt and buttons side by side, or prompt above buttons where the strip is tall enough.
  const pose = strip.h < 72 ? 'in-row' : strip.h < 92 ? 'in-column tight' : 'in-column';
  const round = game.Corner && <game.Corner />;
  const free = game.ownScreen === true;
  return (
    <>
      <div
        class={`hud ${l.portrait ? 'portrait' : l.short ? 'short' : 'wide'} ${l.compact ? 'compact' : ''} ${keys.lazy ? '' : 'snug'}`}
        style={{
          '--dock': px(docks[0]!.w),
          '--dock-h': px(docks[0]!.h),
          '--dock-y': px(docks[0]!.y),
          '--btn': px(keys.btn),
          '--shout': px(keys.shout),
          '--lazy': px(keys.lazy || keys.btn),
          '--acts-h': px(docks[docks.length - 1]!.h),
          '--acts-y': px(docks[docks.length - 1]!.y),
          '--gap': px(keys.gap),
          '--stage-x': px(stage.x),
          '--stage-y': px(stage.y),
          '--stage-w': px(stage.w),
          '--stage-h': px(stage.h),
        }}
      >
        <div class="corner left">
          <Btn tone="ink" cls="square" icon="dots" label={tr.menu} onClick={() => (modal.value = 'leave')} />
          <SoundButton />
          <NetSign />
          {!l.short && !free && <span class="print">{round}</span>}
        </div>
        <div class="corner right">
          {settings.value.spam && <StickerButton />}
          <LangSwitch />
          {!l.short && !free && (
            <span class="print">
              <FpsMeter />
            </span>
          )}
        </div>
        {/* No height to spare on a phone lying down: the small print moves in above the player's own badge. */}
        {l.short && !free && (
          <span class="print low">
            <FpsMeter />
            {round}
          </span>
        )}
        <game.Arena />
        {!free && (
          <div class={`strip ${pose}`} style={{ left: px(strip.x), top: px(strip.y), width: px(strip.w), height: px(strip.h) }}>
            {game.Prompt && <game.Prompt />}
            <PerfOffer />
            <Toast errors={game.text(t.value).errors} />
          </div>
        )}
        {trayOpen.value && <Tray free={free} />}
      </div>
      <game.Result />
    </>
  );
};
