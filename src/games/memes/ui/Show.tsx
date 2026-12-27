import { useEffect, useRef, useState } from 'preact/hooks';
import { calm } from '../../../app/settings';
import { sfx } from '../../../audio/sfx';
import { templateIn, type PlayerView, type ShownEntry } from '../engine';
import { sheetOf } from '../meme';
import { tx } from '../state';
import { useBoard } from '../table/ground';
import { Authors, Bars, headcount, Mean, Onward, Points } from './show/bits';
import { Dealt, Swept } from './show/Dealt';
import { Scale, useMark } from './show/Scale';

/** Little pieces of iron, one for each that is needed: those that are there glow. */
const Pips = ({ n, of }: { n: number; of: number }) => (
  <i class="mf-pips" aria-hidden="true">
    {Array.from({ length: of }, (_, i) => (
      <i key={i} class={i < n ? 'on' : ''} />
    ))}
  </i>
);

/** Rating a meme, or waiting until the others have rated one's own. */
const Rating = ({ v, entry }: { v: PlayerView; entry: ShownEntry }) => {
  const tr = tx.value.show;
  const [mark, set] = useMark(v.key, entry.vote);
  // The author does not rate. Where two people make a meme together, nobody is told how many of them there are.
  const [all, seats] = headcount(v);
  const alone = v.rules.mode !== 'relay';
  const [n, of] = alone ? [all - 1, seats - 1] : [all, seats];
  return (
    <>
      <div class="mf-note">
        <b>{tr.of(v.at + 1, v.total)}</b>
        {!entry.mine && <span>{mark ? tr.chosen(mark) : tr.ask}</span>}
      </div>
      {entry.mine ? (
        <div class="mf-mine" data-plate>
          <p>
            <b>{alone ? tr.mine : tr.ours}</b>
            <span>{tr.mineHint}</span>
          </p>
          {of > 0 && (
            <p role="status">
              <strong>{alone ? tr.rated(n, of) : tx.value.ready(n, of)}</strong>
              <Pips n={n} of={of} />
            </p>
          )}
        </div>
      ) : (
        <Scale key={v.at} mark={mark} set={set} />
      )}
      <div class="mf-note end">
        {!entry.mine && (
          <>
            <b>{tr.rated(n, of)}</b>
            <Pips n={n} of={of} />
          </>
        )}
      </div>
    </>
  );
};

/** Who has made it, and what the table thinks of it. */
const Opened = ({ v, entry }: { v: PlayerView; entry: ShownEntry }) => {
  const votes = entry.votes ?? [];
  useEffect(() => sfx.pop(3), []);
  return (
    <>
      <div class="mf-note named">
        <Authors by={entry.by ?? []} />
      </div>
      <div class="mf-marks" data-plate>
        <Bars votes={votes} mine={entry.vote} />
      </div>
      <div class="mf-note end told">
        <Mean votes={votes} />
        {entry.points === null ? null : <Points n={entry.points} />}
        <Onward v={v} />
      </div>
    </>
  );
};

/** One meme after another on the big screen: it is unveiled, rated, and then its marks are opened. */
export const Show = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.show;
  const { entry } = v;
  const info = entry && templateIn(v.rules, entry.meme.tpl);
  const relax = v.rules.mode === 'relax';
  useEffect(() => {
    if (v.phase === 'show' && !calm.peek()) sfx.whoosh();
  }, [v.round, v.at]);
  const box = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const shape = info && sheetOf(entry.meme.sheet, info);
  useBoard(() => box.current, { picture: shape ? shape.w / shape.h : null, desk: () => dock.current, seats: v.scores.length });
  // The one that was here before leaves while the next one comes.
  const now = `${v.round}.${v.at}`;
  const last = useRef<{ at: string; entry: ShownEntry } | null>(null);
  const [swept, sweep] = useState('');
  const old = last.current && last.current.at !== now && swept !== now ? last.current.entry : null;
  const oldInfo = old && templateIn(v.rules, old.meme.tpl);
  useEffect(() => {
    if (entry && (swept === now || !old)) last.current = { at: now, entry };
  });
  if (!entry) return null;
  return (
    <section class={`mf-show ${v.phase} ${relax ? 'relax' : ''}`} aria-label={tr.of(v.at + 1, v.total)}>
      <div class="mf-board" ref={box}>
        {old && oldInfo && <Swept key={`${now} old`} meme={old.meme} info={oldInfo} done={() => sweep(now)} />}
        {info && (
          <Dealt key={now} meme={entry.meme} info={info} hidden={v.phase === 'show'} />
        )}
      </div>
      <div class="mf-dock" ref={dock} data-plate>
        {v.phase === 'verdict' ? (
          <Opened key={v.key} v={v} entry={entry} />
        ) : relax ? (
          <>
            <div class="mf-note">
              <b>{tr.of(v.at + 1, v.total)}</b>
              {entry.mine && <span>{tr.mine}</span>}
            </div>
            <Onward v={v} />
          </>
        ) : (
          <Rating v={v} entry={entry} />
        )}
      </div>
    </section>
  );
};
