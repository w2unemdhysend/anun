import type { ComponentChildren, VNode } from 'preact';
import { sfx } from '../audio/sfx';
import type { Tone } from './bits';

export interface Option<R> {
  label: string;
  patch: Partial<R>;
  picked: boolean;
}

/** A house rule as an illustrated card. The whole card is the switch; the pips below pick a value directly. */
export const RuleCard = <R,>(p: {
  name: string;
  text: string;
  on: boolean;
  tone: Tone;
  art: VNode;
  options?: Option<R>[];
  /** Several values at once: every pip is a switch of its own. */
  many?: boolean;
  locked: boolean;
  cls?: string;
  /** Redraws the picture when it changes. The picked option does by itself. */
  scene?: string | number;
  set(patch: Partial<R>): void;
  children?: ComponentChildren;
}) => {
  const options = p.options ?? [];
  const at = options.findIndex((o) => o.picked);
  const pick = (o: Option<R>): void => {
    if (p.locked || (o.picked && !p.many)) return;
    sfx.toggle(p.many ? !o.picked : options.indexOf(o) > 0);
    p.set(o.patch);
  };
  return (
    <article class={`rule ${p.tone} ${p.on ? 'on' : 'off'} ${p.locked ? 'locked' : ''} ${p.cls ?? ''}`}>
      {options.length > 0 && !p.many && (
        <button type="button" class="rule-hit" disabled={p.locked} aria-label={`${p.name}: ${options[at]?.label ?? ''}. ${p.text}`} onClick={() => pick(options[(at + 1) % options.length]!)} />
      )}
      <div class="rule-art" key={p.scene ?? at}>
        {p.art}
      </div>
      <h3>{p.name}</h3>
      <p>{p.text}</p>
      {options.length > 0 && (
        <div class="pips" role={p.many ? 'group' : 'radiogroup'} aria-label={p.name}>
          {options.map((o) => (
            <button key={o.label} type="button" role={p.many ? 'checkbox' : 'radio'} aria-checked={o.picked} disabled={p.locked} class={o.picked ? 'on' : ''} onClick={() => pick(o)}>
              {o.label}
            </button>
          ))}
        </div>
      )}
      {p.children}
    </article>
  );
};
