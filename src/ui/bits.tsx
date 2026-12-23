import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { patch, settings, t, toggleSound, type Lang } from '../app/settings';
import { modal } from '../app/state';
import { Icon } from './icons';

export type Tone = 'red' | 'blue' | 'green' | 'yellow' | 'paper' | 'ink';

export const Btn = (p: {
  tone?: Tone;
  icon?: string;
  cls?: string;
  label?: string;
  disabled?: boolean;
  onClick: () => void;
  children?: ComponentChildren;
}) => (
  <button type="button" class={`btn ${p.tone ?? 'paper'} ${p.cls ?? ''}`} disabled={p.disabled} onClick={p.onClick} aria-label={p.label} title={p.label}>
    {p.icon && <Icon name={p.icon} />}
    {p.children !== undefined && <span>{p.children}</span>}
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
  const { musicOff, sfxOff } = settings.value;
  return <Btn tone="ink" cls="square" icon={musicOff && sfxOff ? 'mute' : 'sound'} label={t.value.hud.sound} onClick={toggleSound} />;
};

/** One volume with its own switch. Moving the slider also turns the sound back on. */
export const Volume = ({ of }: { of: 'music' | 'sfx' }) => {
  const tr = t.value.settings;
  const s = settings.value;
  const [value, off] = of === 'music' ? [s.music, s.musicOff] : [s.sfx, s.sfxOff];
  const set = (v: number, silent: boolean): void => patch(of === 'music' ? { music: v, musicOff: silent } : { sfx: v, sfxOff: silent });
  const icon = of === 'music' ? (off ? 'nomusic' : 'music') : off ? 'mute' : 'sound';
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
        onChange={() => of === 'sfx' && sfx.slap(0.8)}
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
