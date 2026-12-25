import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { design, patch, settings, t, theme, toggleSound, type Lang } from '../app/settings';
import { modal, ping, wifi } from '../app/state';
import { MODES, nextMode, type ThemeMode } from '../app/theme';
import type { Signal } from '../net/quality';
import { Icon } from './icons';

export type Tone = 'red' | 'blue' | 'green' | 'yellow' | 'paper' | 'ink';

export const Btn = (p: {
  tone?: Tone;
  icon?: string;
  cls?: string;
  label?: string;
  disabled?: boolean;
  /** A small mark in the corner of the plate. */
  tag?: ComponentChildren;
  onClick: () => void;
  children?: ComponentChildren;
}) => (
  <button type="button" class={`btn ${p.tone ?? 'paper'} ${p.cls ?? ''}`} disabled={p.disabled} onClick={p.onClick} aria-label={p.label} title={p.label}>
    {p.icon && <Icon name={p.icon} />}
    {p.children !== undefined && <span>{p.children}</span>}
    {p.tag && <i class="tag">{p.tag}</i>}
  </button>
);

const LANGS: { id: Lang; code: string }[] = [
  { id: 'en', code: 'EN' },
  { id: 'uk', code: 'UA' },
];

export const LangSwitch = () => (
  <div class="lang" role="radiogroup" aria-label={t.value.hud.language}>
    {LANGS.map(({ id, code }) => (
      <button key={id} type="button" role="radio" aria-checked={settings.value.lang === id} class={settings.value.lang === id ? 'on' : ''} onClick={() => patch({ lang: id })}>
        {code}
      </button>
    ))}
  </div>
);

export const SoundButton = () => {
  const { musicOff, sfxOff, voiceOff } = settings.value;
  return <Btn tone="ink" cls="square" icon={musicOff && sfxOff && voiceOff ? 'mute' : 'sound'} label={t.value.hud.sound} onClick={toggleSound} />;
};

const THEME_ICON = { system: 'screen', dark: 'moon', light: 'sun' } as const;

/** From the system's theme to dark to light and round again. The name of the new one shows for a moment under the button. */
export const ThemeButton = () => {
  const tr = t.value.settings;
  const mode = settings.value.scheme;
  const [said, setSaid] = useState(0);
  useEffect(() => {
    if (!said) return;
    const id = setTimeout(() => setSaid(0), 1300);
    return () => clearTimeout(id);
  }, [said]);
  return (
    <span class="theme-button">
      <Btn
        tone="ink"
        cls="square"
        icon={THEME_ICON[theme.value]}
        label={tr.themeTip(mode, theme.value)}
        // An A for "automatic", drawn rather than typed, so that it looks the same in every alphabet.
        tag={mode === 'system' && <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.500 9L5 1l3.500 8M2.800 6.200h4.400" /></svg>}
        onClick={() => {
          patch({ scheme: nextMode(mode) });
          setSaid(performance.now());
        }}
      />
      {said > 0 && (
        <b role="status" key={said}>
          {tr.themes[mode]}
        </b>
      )}
    </span>
  );
};

/** The three choices side by side, for the settings. */
export const ThemePicker = () => {
  const tr = t.value.settings;
  const mode = settings.value.scheme;
  return (
    <section class="themes" title={tr.themeHint}>
      <b id="theme-name">{tr.theme}</b>
      <div class="pips" role="radiogroup" aria-labelledby="theme-name">
        {MODES.map((m: ThemeMode) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} class={mode === m ? 'on' : ''} onClick={() => patch({ scheme: m })}>
            <Icon name={THEME_ICON[m]} size={19} />
            {tr.themes[m]}
          </button>
        ))}
      </div>
    </section>
  );
};

export const WIFI: Record<Signal, string> = { strong: 'wifi', weak: 'wifi-weak', poor: 'wifi-poor', connecting: 'wifi-wait', offline: 'wifi-off' };

/** How the connection to the room is doing. Nothing at a table on this device only. */
export const NetSign = ({ size = 24, of }: { size?: number; of?: Signal }) => {
  const state = of ?? wifi.value;
  if (!state) return null;
  const tr = t.value.net;
  const ms = !of && ping.value !== null && (state === 'strong' || state === 'weak' || state === 'poor') ? `, ${tr.ping(ping.value)}` : '';
  return (
    <span class={`net ${state}`} role="img" aria-label={tr.signal[state]} title={`${tr.signal[state]}${ms}`}>
      <Icon name={WIFI[state]} size={size} />
    </span>
  );
};

/** One volume with its own switch. Moving the slider also turns the sound back on. */
export const Volume = ({ of }: { of: 'music' | 'sfx' | 'voice' }) => {
  const tr = t.value.settings;
  const s = settings.value;
  const [value, off] = [s[of], s[`${of}Off`]];
  const set = (v: number, silent: boolean): void => patch({ [of]: v, [`${of}Off`]: silent });
  const icon = of === 'music' ? (off ? 'nomusic' : 'music') : off ? 'mute' : of === 'voice' ? 'shout' : 'sound';
  const pct = Math.round(value * 100);
  return (
    <div class={`vol ${off ? 'off' : ''}`}>
      <button type="button" class="vol-mute" aria-pressed={off} aria-label={(off ? tr.unmute : tr.mute)(tr[of])} title={(off ? tr.unmute : tr.mute)(tr[of])} onClick={() => set(value, !off)}>
        <Icon name={icon} />
      </button>
      <b id={`vol-${of}`}>{tr[of]}</b>
      <output>{off ? '0%' : `${pct}%`}</output>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        value={pct}
        style={{ '--v': value }}
        aria-labelledby={`vol-${of}`}
        onInput={(e) => set(Number(e.currentTarget.value) / 100, false)}
        // A sample of what has just been set.
        onChange={() => (of === 'sfx' ? sfx.slap(0.8) : of === 'voice' && sfx.call(design.value.call))}
      />
    </div>
  );
};

/** Which keys walk through a menu. Only shown where there is a keyboard to use. From the top screen no way leads back. */
export const KeyHints = ({ top = false }: { top?: boolean }) => {
  const { move, moveText, open, openText, back, backText } = t.value.menu.keys;
  return (
    <p class="keyhints" aria-hidden="true">
      {[[move, moveText], [open, openText], ...(top ? [] : [[back, backText]])].map(([key, text]) => (
        <span key={key}>
          <kbd>{key}</kbd>
          {text}
        </span>
      ))}
    </p>
  );
};

export const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    class={`switch ${on ? 'on' : ''}`}
    onClick={() => {
      sfx.toggle(!on);
      onChange(!on);
    }}
  >
    <i />
  </button>
);

/** Modal panel: closes on Escape or a click outside, keeps keyboard focus inside. */
export const Panel = (p: {
  title: string;
  cls?: string;
  onClose?: () => void;
  /** Extra controls next to the close button, and a fixed bar under the header. */
  tools?: ComponentChildren;
  bar?: ComponentChildren;
  /** A new value starts again from the top. */
  page?: string;
  children: ComponentChildren;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => body.current?.scrollTo(0, 0), [p.page]);
  // Read once: flipping Eye-Comfort inside the panel must not replay its entrance.
  const [entrance] = useState(() => (settings.peek().comfort ? 'calm' : ''));
  const close = p.onClose ?? (() => (modal.value = null));
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  const trap = (e: KeyboardEvent): void => {
    if (e.key !== 'Tab' || !ref.current) return;
    const all = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href]')];
    const [first, last] = [all[0], all[all.length - 1]];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };
  return (
    <div class="veil" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div class={`panel ${entrance} ${p.cls ?? ''}`} role="dialog" aria-modal="true" aria-label={p.title} tabIndex={-1} ref={ref} onKeyDown={trap}>
        <header>
          <h2>{p.title}</h2>
          {p.tools}
          <Btn tone="ink" cls="square" icon="close" label={t.value.common.close} onClick={close} />
        </header>
        {p.bar}
        <div class="panel-body" ref={body}>
          {p.children}
        </div>
      </div>
    </div>
  );
};

/** File drop target that also works as a plain button. */
export const Drop = (p: { accept: string; multiple?: boolean; cls?: string; label: string; onFiles: (files: File[]) => void; children: ComponentChildren }) => {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <button
      type="button"
      class={`drop ${over ? 'over' : ''} ${p.cls ?? ''}`}
      aria-label={p.label}
      title={p.label}
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        p.onFiles([...(e.dataTransfer?.files ?? [])]);
      }}
    >
      {p.children}
      <input
        ref={input}
        type="file"
        accept={p.accept}
        multiple={p.multiple}
        hidden
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const el = e.currentTarget;
          p.onFiles([...(el.files ?? [])]);
          el.value = '';
        }}
      />
    </button>
  );
};
