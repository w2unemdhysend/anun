import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { ClassId } from '../types';
import { words } from '../words/now';
import type { Taken } from './game';
import { ClassIcon, GiftIcon } from './icons';

const base = `${import.meta.env.BASE_URL}vatra/`;
/** Portraits that did not come. Their sign stands in for them everywhere at once. */
const lost = signal<ReadonlySet<ClassId>>(new Set());

export const Face = ({ cls }: { cls: ClassId }) => (
  <span class="va-face">
    {lost.value.has(cls) ? (
      <ClassIcon cls={cls} />
    ) : (
      <img src={`${base}face-${cls}.webp`} alt="" draggable={false} onError={() => (lost.value = new Set(lost.value).add(cls))} />
    )}
  </span>
);

/** The drawn word, with the vault above it or alone. */
export const Word = ({ whole }: { whole?: boolean }) => {
  const w = words.value;
  const own = w.title === 'ВАТРА' ? 'uk' : 'vatra';
  return <img class={whole ? 'va-mark' : 'va-word'} src={`${base}${whole ? 'mark' : 'word'}-${own}.svg`} alt={w.title} draggable={false} />;
};

interface ButtonProps {
  children: ComponentChildren;
  onClick(): void;
  class?: string;
  first?: boolean;
  disabled?: boolean;
  label?: string;
  pressed?: boolean;
}
/** `quiet` keeps the click of the console away: VATRA has sounds of its own. */
export const Button = ({ children, onClick, class: cls = '', first, disabled, label, pressed }: ButtonProps) => (
  <button type="button" class={`va-btn quiet ${cls}`} onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={pressed} data-first={first || undefined}>
    {children}
  </button>
);

/** Something that takes the keys as soon as it is there. */
export const Panel = ({ over, class: cls = '', label, children }: { over?: boolean; class?: string; label?: string; children: ComponentChildren }) => {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    (el.querySelector<HTMLElement>('[data-first]') ?? el.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({ preventScroll: true });
  }, []);
  return (
    <section ref={box} class={`${over ? 'va-over' : 'va-page'} ${cls}`} role={over ? 'dialog' : undefined} aria-label={label} data-over={over || undefined} data-page={!over || undefined}>
      {children}
    </section>
  );
};

export const Pips = ({ level, max }: { level: number; max: number }) => (
  <span class="va-pips" role="img" aria-label={words.value.choice.pips(level, max)}>
    {Array.from({ length: max }, (_, i) => (
      <i key={i} class={i < level - 1 ? 'on' : i === level - 1 ? 'on now' : ''} />
    ))}
  </span>
);

export const Gifts = ({ list }: { list: Taken }) => (
  <ul class="va-gifts">
    {list.map(([id, level]) => (
      <li key={id} title={`${words.value.gifts[id][0]} ${level}`}>
        <GiftIcon id={id} />
        <b>{level}</b>
        <span class="va-sr">{words.value.gifts[id][0]}</span>
      </li>
    ))}
  </ul>
);
