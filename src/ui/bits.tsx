import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { colorOf, DRAW2, rankOf, REVERSE, SKIP, WILD } from '../engine';
import { patch, settings, t, type Lang } from '../app/settings';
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
  { id: 'uk', code: 'UA' },
  { id: 'en', code: 'EN' },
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
  const { muted } = settings.value;
  return <Btn tone="ink" cls="square" icon={muted ? 'mute' : 'sound'} label={t.value.hud.sound} onClick={() => patch({ muted: !muted })} />;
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
export const Panel = (p: { title: string; cls?: string; onClose?: () => void; children: ComponentChildren }) => {
  const ref = useRef<HTMLDivElement>(null);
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
          <Btn tone="ink" cls="square" icon="close" label={t.value.common.close} onClick={close} />
        </header>
        <div class="panel-body">{p.children}</div>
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

/** Tiny card for score tables. */
export const MiniCard = ({ id }: { id: number }) => {
  const c = colorOf(id);
  const r = rankOf(id);
  return (
    <i class={`mini ${c === null ? 'wild' : `s${c}`}`}>
      {r < SKIP ? (
        r
      ) : r === DRAW2 ? (
        '+2'
      ) : r === SKIP ? (
        <svg viewBox="0 0 12 12">
          <circle cx="6" cy="6" r="4.3" />
          <path d="M3 9l6-6" />
        </svg>
      ) : r === REVERSE ? (
        <svg viewBox="0 0 12 12">
          <path d="M2 4.500h7M6.5 2L9 4.500M10 7.500H3M5.5 10L3 7.5" />
        </svg>
      ) : r === WILD ? (
        ''
      ) : (
        '+4'
      )}
    </i>
  );
};
