import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Play } from '../../hud/play';
import { options } from '../../words/options';
import './settings.css';

/** The two pages of settings are one sheet at the side: beside it one sees at once what a choice does. */
export const Sheet = ({ g, at, children }: { g: Play; at: 'graphics' | 'controls'; children: ComponentChildren }) => {
  const w = options.value;
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => box.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true }), []);
  const { building, failed } = g.look;
  return (
    <section ref={box} class="vo-sheet ir-grow" role="dialog" aria-modal="true" aria-label={w[at]} data-over>
      <header class="vo-head">
        <button type="button" class="ir-btn quiet vo-back" onClick={() => g.close()}>
          <svg viewBox="0 0 10 16" aria-hidden="true">
            <path d="M8 2 2 8l6 6" />
          </svg>
          {w.back}
        </button>
        <nav>
          {(['graphics', 'controls'] as const).map((id) => (
            <button key={id} type="button" class="ir-head quiet" aria-pressed={at === id} onClick={() => at !== id && g.open(id)}>
              {w[id]}
            </button>
          ))}
        </nav>
      </header>
      <p class="vo-state" role="status">
        {building.value ? w.building : failed.value ? w.failed : ''}
      </p>
      <div class="vo-list">{children}</div>
    </section>
  );
};
