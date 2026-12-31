import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { options } from '../../words/options';

interface Row {
  name: string;
  /** What it does or costs, where the name does not say so. */
  about?: string;
  /** Why it does nothing just now. */
  off?: string | false | null;
  /** The player has changed it. */
  own?: boolean;
}
const Words = ({ id, name, about, off, own, value }: Row & { id: string; value?: string }) => (
  <span class="vo-words">
    <b id={id}>
      {own && (
        <i class="vo-own">
          <span class="va-sr">{options.value.picture.mine}</span>
        </i>
      )}
      {name}
      {value && <output class="ir-num">{value}</output>}
    </b>
    {(off || about) && (
      <small id={`${id}-about`} class={off ? 'off' : ''}>
        {off || about}
      </small>
    )}
  </span>
);
const about = (r: Row, id: string): string | undefined => (r.off || r.about ? `${id}-about` : undefined);

/** One word out of a few. */
export function Few<T extends string | number>({ list, value, set, wide, ...r }: Row & { /** The words stand under the name and not beside it. */ wide?: boolean; list: readonly (readonly [T, string])[]; value: T; set(v: T): void }) {
  const id = useId();
  return (
    <div class={`vo-row ${wide ? 'wide' : ''}`} role="group" aria-labelledby={id} aria-describedby={about(r, id)}>
      <Words id={id} {...r} />
      <span class="ir-few">
        {list.map(([v, name]) => (
          <button key={v} type="button" class="ir-btn quiet" aria-pressed={value === v} disabled={!!r.off} onClick={() => set(v)}>
            {name}
          </button>
        ))}
      </span>
    </div>
  );
}

export const Range = ({ value, low, high, step, text, set, ...r }: Row & { value: number; low: number; high: number; step: number; text?: string; set(v: number): void }) => {
  const id = useId();
  return (
    <label class="vo-row">
      <Words id={id} {...r} value={text} />
      <input type="range" class="ir-range" min={low} max={high} step={step} value={value} disabled={!!r.off} aria-labelledby={id} aria-describedby={about(r, id)} aria-valuetext={text} style={{ '--v': Math.min(1, Math.max(0, (value - low) / (high - low))) }} onInput={(e) => set(Number(e.currentTarget.value))} />
    </label>
  );
};

export const Flip = ({ on, set, ...r }: Row & { on: boolean; set(on: boolean): void }) => {
  const id = useId();
  return (
    <button type="button" class="vo-row quiet" role="switch" aria-checked={on} aria-labelledby={id} aria-describedby={about(r, id)} disabled={!!r.off} onClick={() => set(!on)}>
      <Words id={id} {...r} />
      <i class="ir-switch" />
    </button>
  );
};

export const Group = ({ title, children, reset }: { title: string; children: ComponentChildren; reset?: () => void }) => (
  <section class="vo-group">
    <header>
      <h3 class="ir-sub">{title}</h3>
      {reset && (
        <button type="button" class="ir-btn quiet vo-small" aria-label={`${options.value.hands.reset}: ${title}`} onClick={reset}>
          {options.value.keys.reset}
        </button>
      )}
    </header>
    {children}
  </section>
);
