import { useEffect, useRef, useState } from 'preact/hooks';
import { act } from '../../../../app/session';
import { modal } from '../../../../app/state';
import { sfx } from '../../../../audio/sfx';
import { results, tx } from '../../state';
import { MARKS } from './bits';
import { StepFace } from './Signs';

/** The mark on screen: what was pressed last, and after a moment what the host really has. */
export function useMark(key: string, told: number | null): [mark: number | null, set: (n: number) => void] {
  const [last, setLast] = useState<{ key: string; n: number } | null>(null);
  const mark = last?.key === key ? last.n : told;
  useEffect(() => {
    if (!last) return;
    const id = setTimeout(() => setLast(null), 3000);
    return () => clearTimeout(id);
  }, [last]);
  // The number keys are handled by the stage. Here they only have to be seen at once.
  useEffect(() => {
    const see = (e: KeyboardEvent): void => {
      const n = Number(/^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1] ?? 0);
      if (n && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !modal.peek() && !results.peek()) setLast({ key, n });
    };
    window.addEventListener('keydown', see);
    return () => window.removeEventListener('keydown', see);
  }, [key]);
  return [mark, (n) => setLast({ key, n })];
}

/** Five equal steps on one bar of iron, cold on one side and white-hot on the other. */
export const Scale = ({ mark, set }: { mark: number | null; set: (n: number) => void }) => {
  const tr = tx.value.show;
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(mark ?? 1);
  // The arrows only walk: a mark given on the way would be sent, and could be the last one everybody waits for.
  const walk = (e: KeyboardEvent): void => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const to = Math.max(1, Math.min(5, at + step));
    setAt(to);
    ref.current?.querySelectorAll('button')[to - 1]?.focus({ preventScroll: true });
  };
  return (
    <div class={`mf-scale ${mark ? 'given' : ''}`} role="radiogroup" aria-label={tr.ask} ref={ref} onKeyDown={walk} data-plate>
      {MARKS.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={mark === n}
          aria-label={`${n}. ${tr.steps[n - 1]}`}
          tabIndex={n === at ? 0 : -1}
          class={`s${n} ${mark === n ? 'on' : ''}`}
          style={{ '--i': n - 1 }}
          onFocus={() => setAt(n)}
          onClick={() => {
            sfx.colorTick(n - 1);
            set(n);
            act({ type: 'rate', n });
          }}
        >
          <StepFace n={n} />
          <b>{n}</b>
          <span>{tr.steps[n - 1]}</span>
        </button>
      ))}
    </div>
  );
};
