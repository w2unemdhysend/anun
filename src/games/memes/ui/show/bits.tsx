import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { act, host } from '../../../../app/session';
import { lobby } from '../../../../app/state';
import { Btn } from '../../../../ui/bits';
import { Face } from '../../../../ui/Face';
import type { PlayerView } from '../../engine';
import { sheetOf, type Meme, type OwnTemplate } from '../../meme';
import { tx } from '../../state';
import { MemeCanvas } from '../MemeCanvas';
import { Source } from '../Source';
import { useCount } from './count';
import { barsOf, countOf, decimal, grouped, meanOf } from './ranks';
import { SkipSign, StepFace } from './Signs';

export const MARKS = [1, 2, 3, 4, 5] as const;

/** A meme in its iron frame, as large as its place allows, whatever its shape. */
export const Pic = ({ meme, info, still = false, bare = false, cls = '', label, children }: { meme: Meme; info: OwnTemplate; still?: boolean; /** Inside a button, where no link can be. */ bare?: boolean; cls?: string; label?: string; children?: ComponentChildren }) => {
  const { w, h } = sheetOf(meme.sheet, info);
  return (
    <div class={`mf-fit ${cls}`} style={{ '--ratio': w / h }}>
      <div class="mf-pic" data-plate>
        <MemeCanvas meme={meme} info={info} still={still} {...(label && { label })} />
        {!bare && <Source id={meme.tpl} />}
        {children}
      </div>
    </div>
  );
};

/** Whoever has made a meme. */
export const Authors = ({ by }: { by: readonly number[] }) => {
  const seats = lobby.value?.seats;
  return (
    <ul class="mf-by" aria-label={tx.value.show.authors(by.length)}>
      {by.map((seat) => (
        <li key={seat}>
          <Face seat={seat} />
          <b title={seats?.[seat]?.name}>{seats?.[seat]?.name}</b>
        </li>
      ))}
    </ul>
  );
};

/** How many have given each mark: five bars of the colours of the scale. `mine` is this player's own mark. */
export const Bars = ({ votes, mine }: { votes: readonly (number | null)[]; mine?: number | null }) => {
  const tr = tx.value.show;
  const bins = countOf(votes);
  const tall = barsOf(bins);
  return (
    <ol class="mf-bars">
      {MARKS.map((n, i) => (
        <li key={n} class={`s${n} ${bins[i] ? '' : 'none'} ${mine === n ? 'mine' : ''}`} style={{ '--tall': tall[i]!, '--i': i }} aria-label={tr.bar(n, bins[i]!)}>
          <span aria-hidden="true">
            <i>
              <b>{bins[i]}</b>
            </i>
          </span>
          <em aria-hidden="true">
            <StepFace n={n} />
            {n}
          </em>
        </li>
      ))}
    </ol>
  );
};

/** The plain average of the marks. */
export const Mean = ({ votes }: { votes: readonly (number | null)[] }) => {
  const tr = tx.value.show;
  const mean = meanOf(votes);
  const now = useCount(mean ?? 0);
  return mean === null ? (
    <p class="mf-mean none">{tr.noVotes}</p>
  ) : (
    <p class="mf-mean">
      <b>{decimal(now, tr.comma)}</b>
      <small>{tr.mean}</small>
    </p>
  );
};

export const Points = ({ n, twice = false }: { n: number; twice?: boolean }) => {
  const now = useCount(n);
  return (
    <p class="mf-points">
      <b>{grouped(now)}</b>
      <small>
        {tx.value.show.points(n)}
        {twice && <i title={tx.value.finale}>×2</i>}
      </small>
    </p>
  );
};

/** How many of those who are here are done. Somebody who has left keeps nobody waiting. */
export function headcount(v: PlayerView): [n: number, of: number] {
  const seats = lobby.value?.seats ?? [];
  const here = v.ready.filter((done, i) => done || seats[i]?.online !== false);
  return [here.filter(Boolean).length, here.length];
}

/** The way to what comes next: everybody says when they have seen enough, or only the owner of the room does. */
export const Onward = ({ v, label }: { v: PlayerView; label?: string }) => {
  const tr = tx.value.show;
  const [pressed, press] = useState('');
  const next = (): void => act({ type: 'next', key: v.key });
  const name = label ?? tr.next;
  if (v.rules.pace === 'host' && v.phase !== 'show') {
    return (
      <div class="mf-onward" data-plate>
        {host.value ? (
          <Btn tone="yellow" icon="play" onClick={next}>
            {name}
          </Btn>
        ) : (
          <p role="status">{tx.value.noClock}</p>
        )}
      </div>
    );
  }
  const done = v.ready[v.me] || pressed === v.key;
  const [n, of] = headcount(v);
  return (
    <div class="mf-onward" data-plate>
      {host.value && (
        <Btn tone="ink" cls="square" label={tr.skip} onClick={next}>
          <SkipSign />
        </Btn>
      )}
      <Btn
        tone="yellow"
        cls="tall"
        icon={done ? 'check' : 'play'}
        disabled={done}
        onClick={() => {
          press(v.key);
          act({ type: 'seen' });
        }}
      >
        {done ? tr.waiting : name}
        <small>{tx.value.ready(n, of)}</small>
      </Btn>
    </div>
  );
};
