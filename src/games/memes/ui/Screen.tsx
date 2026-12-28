import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calm, lang } from '../../../app/settings';
import { layout, lobby } from '../../../app/state';
import { Face } from '../../../ui/Face';
import { Icon } from '../../../ui/icons';
import { Lesson, useLesson } from '../../../ui/Lesson';
import { FpsMeter, PerfOffer } from '../../../ui/Performance';
import { Toast } from '../../../ui/Table';
import type { PlayerView } from '../engine';
import { memesLessons } from '../lessons';
import { clock, results, tx, view } from '../state';
import { around } from '../table/ground';
import { topicText } from '../topics';
import { Round } from './Round';
import { Show } from './Show';
import { Write } from './Write';

const Clock = () => {
  const c = clock.value;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!c) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [c]);
  if (!c) return null;
  const left = Math.max(0, c.end - performance.now());
  const s = Math.min(Math.ceil(c.total / 1000), Math.ceil(left / 1000));
  return (
    <span class={`mf-clock ${s <= 10 ? 'late' : ''}`} role="timer" aria-label={tx.value.left(s)}>
      <i style={{ '--left': Math.min(1, left / c.total) }} />
      <b key={s}>{s}</b>
    </span>
  );
};

/** Which round it is, what it is about and how much time is left. */
const Bar = ({ v }: { v: PlayerView }) => {
  const tr = tx.value;
  const last = v.rules.finale && v.round === v.rules.rounds && v.rules.rounds > 1;
  return (
    <header class="mf-bar">
      <p>
        <b key={v.round}>{tr.round(v.round, v.rules.rounds)}</b>
        {last && <em>{tr.finale}</em>}
      </p>
      {v.topic !== null && (
        <h2 key={v.key.split('.')[0]}>
          <small>{tr.topic}</small>
          {topicText(v.topic, lang.value)}
        </h2>
      )}
      <Clock />
    </header>
  );
};

/** Everybody at the table. Whoever is done has a tick. Where there is room they sit around it, else in a row below. */
const Crowd = ({ v }: { v: PlayerView }) => {
  const seats = lobby.value?.seats ?? [];
  const list = useRef<HTMLUListElement>(null);
  const places = around.value ? layout.value?.places : undefined;
  const n = v.scores.length;
  // The viewer sits at the near left corner, the others go on clockwise from there.
  const placeOf = (seat: number) => places?.[(seat - v.me + n) % n];
  const round = !!places;
  /** Where everybody was before they changed over. */
  const was = useRef<DOMRect[]>([]);
  useLayoutEffect(() => {
    const all = [...list.current!.children] as HTMLElement[];
    const now = all.map((li) => li.getBoundingClientRect());
    if (!calm.peek()) {
      all.forEach((li, i) => {
        const [a, b] = [was.current[i], now[i]!];
        if (!a?.width || !b.width) return;
        li.animate([{ transform: `translate(${a.x + a.width / 2 - b.x - b.width / 2}px, ${a.y - b.y}px)` }, { transform: 'none' }], { duration: 620, delay: i * 18, fill: 'backwards', easing: 'cubic-bezier(0.3, 1.1, 0.4, 1)' });
      });
    }
    was.current = now;
  }, [round]);
  const tr = tx.value;
  // While a meme is rated its author is the only one without a tick, and nobody should know who that is.
  const ticks = v.phase === 'write' || (v.phase === 'show' && v.rules.mode === 'relax');
  const ready = (seat: number): boolean => !!v.ready[seat] && (ticks || (v.phase === 'show' && seat === v.me));
  /** Whoever has made the meme that was just rated. */
  const authors = v.phase === 'verdict' ? (v.entry?.by ?? []) : [];
  return (
    <ul class={`mf-crowd ${round ? 'round' : ''}`} ref={list} aria-label={ticks ? tr.ready(v.ready.filter(Boolean).length, v.ready.length) : undefined}>
      {v.scores.map((score, seat) => {
        const s = seats[seat];
        const p = placeOf(seat);
        return (
          <li
            key={seat}
            data-seat={seat}
            style={p && { left: `${p.badge.x}px`, top: `${p.badge.y}px`, width: `${p.badge.w}px`, height: `${p.badge.h}px`, '--seat': `${p.face}px` }}
            class={`${seat === v.me ? 'me' : ''} ${ready(seat) ? 'ready' : ''} ${s?.online === false ? 'gone' : ''} ${authors.includes(seat) ? 'author' : ''} ${p ? (p.side < 0 ? 'west' : 'east') : ''}`} title={s?.online === false ? `${s.name}: ${tr.gone}` : s?.name}>
            <Face seat={seat} />
            <span>
              <b>{s?.name}</b>
              {v.rules.mode !== 'relax' && <small>{score}</small>}
            </span>
            {ready(seat) && <Icon name="check" size={15} />}
            {v.phase === 'write' && round && !ready(seat) && s?.online !== false && (
              <i class="mf-busy" aria-hidden="true">
                <i />
                <i />
                <i />
              </i>
            )}
          </li>
        );
      })}
    </ul>
  );
};

/** Advice for the first match, on a line of its own under the topic. */
const Tip = ({ v }: { v: PlayerView }) => {
  const id = useLesson('memes', memesLessons({ phase: v.phase, mode: v.rules.mode, sent: v.desk?.sent ?? false, mine: v.entry?.mine ?? false }));
  return id ? <Lesson game="memes" id={id} text={tx.value.lessons[id]} /> : null;
};

/** The frame around every phase of a round. */
export const Screen = () => {
  const v = view.value;
  if (!v) return null;
  return (
    <div class={`mf ${v.phase} ${around.value ? 'around' : ''} ${results.value ? 'behind' : ''}`}>
      <Bar v={v} />
      <Tip v={v} />
      <div class="mf-main">
        {v.phase === 'write' && <Write key={v.key} v={v} />}
        {(v.phase === 'show' || v.phase === 'verdict') && <Show v={v} />}
        {(v.phase === 'round' || v.phase === 'over') && <Round v={v} />}
      </div>
      <Crowd v={v} />
      <div class="mf-say">
        <PerfOffer />
        <Toast errors={tx.value.errors} />
        <FpsMeter />
      </div>
    </div>
  );
};
