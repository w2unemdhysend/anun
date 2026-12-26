import { useEffect, useRef } from 'preact/hooks';
import { sfx } from '../../../../audio/sfx';
import { isMoving, keyNear } from '../../motion';
import { tx } from '../../state';
import type { Bench } from './bench';
import { Sign } from './signs';

/** The caption in hand, if it may be changed. */
const mineOf = (bench: Bench) => (bench.picked.value >= bench.locked ? bench.work.value.boxes[bench.picked.value] : undefined);

/** What the caption in hand does at the frame that can be seen. The same keys stand next to the frames, or on a phone among the tools. */
export const Moves = ({ bench }: { bench: Bench }) => {
  const tr = tx.value.editor.time;
  const p = mineOf(bench);
  const at = bench.at.value;
  const here = !!p && at !== null && !!keyNear(p, at);
  const key = (id: 'point' | 'from' | 'to' | 'stay', name: string, hit: () => void, off = !p, on?: boolean) => (
    <button
      type="button"
      class={`ed-key ed-tall ${on ? 'on' : ''}`}
      {...(on !== undefined && { 'aria-pressed': on })}
      aria-label={name}
      title={name}
      disabled={off}
      onClick={() => {
        sfx.click();
        hit();
      }}
    >
      <Sign name={id === 'stay' ? 'turn' : id} size={18} />
      <small>{tr.keys[id]}</small>
    </button>
  );
  return (
    <>
      {key('point', here ? tr.unpoint : tr.point, bench.point, !p, here)}
      {key('from', tr.from, () => bench.span('from'))}
      {key('to', tr.to, () => bench.span('to'))}
      {key('stay', tr.stay, bench.stay, !p?.m && !p?.v)}
    </>
  );
};

/** One frame. */
const FRAME = 1000 / 24;
const LONG = 1000;

/** The frames of a picture that moves: it can be stopped at any of them, and shows what the caption in hand does along the way. */
export const Timeline = ({ bench }: { bench: Bench }) => {
  const tr = tx.value.editor.time;
  const range = useRef<HTMLInputElement>(null);
  const at = bench.at.value;
  const p = mineOf(bench);
  useEffect(() => {
    const show = (t: number): void => {
      // A last frame may still come when the timeline has gone.
      const el = range.current;
      if (!el) return;
      el.value = String(Math.round(t * LONG));
      el.style.setProperty('--v', String(t));
    };
    if (at !== null) return show(at);
    let raf = 0;
    let last = 0;
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      if (now - last < FRAME - 2) return;
      last = now;
      show(bench.now());
      if (bench.work.peek().boxes.some((b) => isMoving(b) || b.v)) bench.tick.value++;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [at]);
  const keys = p?.m ?? [];
  const hint = keys.length > 1 || p?.v ? null : !p ? tr.hints.pick : keys.length ? tr.hints.second : at === null ? tr.hints.run : tr.hints.first;
  return (
    <div class="ed-time" role="group" aria-label={tr.name} data-plate>
      <button type="button" class="ed-key ed-run" aria-label={at === null ? tr.stop : tr.play} title={at === null ? tr.stop : tr.play} onClick={() => (at === null ? bench.stop() : bench.run())}>
        <Sign name={at === null ? 'pause' : 'play'} />
      </button>
      <div class="ed-film">
        <input ref={range} type="range" min={0} max={LONG - 1} step={1} aria-label={tr.name} onInput={(e) => bench.stop(Number(e.currentTarget.value) / LONG)} />
        <div class="ed-lane">
          {hint ? (
            <small aria-live="polite">{hint}</small>
          ) : (
            <>
              <i style={{ left: `${(p?.v?.[0] ?? 0) * 100}%`, right: `${(1 - (p?.v?.[1] ?? 1)) * 100}%` }} />
              {keys.map((k, i) => (
                <button key={k[0]} type="button" class={at !== null && p && keyNear(p, at) === k ? 'on' : ''} style={{ left: `${k[0] * 100}%` }} aria-label={tr.dot(i + 1)} title={tr.dot(i + 1)} onClick={() => bench.stop(k[0])} />
              ))}
            </>
          )}
        </div>
      </div>
      <div class="ed-moves">
        <Moves bench={bench} />
      </div>
    </div>
  );
};
