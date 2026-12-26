import { useEffect, useRef, useState } from 'preact/hooks';
import { lobby, modal } from '../../../app/state';
import { forgeOf } from '../../../net/protocol';
import { Btn } from '../../../ui/bits';
import { Icon } from '../../../ui/icons';
import { templateIn, type PlayerView, type ShownEntry } from '../engine';
import { sheetOf } from '../meme';
import { results, tx } from '../state';
import { useBoard } from '../table/ground';
import { MemeCanvas } from './MemeCanvas';
import { SaveButtons } from './SaveButtons';
import { album, wanted } from './show/album';
import { Authors, Bars, Mean, Onward, Pic, Points } from './show/bits';
import { Hero } from './show/Hero';
import { grouped, placesOf } from './show/ranks';
import { Standings } from './show/Standings';

/** Everything about the meme that is seen large: its place, who has made it, what it was given. */
const About = ({ v, e, place, tied }: { v: PlayerView; e: ShownEntry; place: number; tied: boolean }) => {
  const tr = tx.value.show;
  const info = templateIn(v.rules, e.meme.tpl);
  const rated = v.rules.mode !== 'relax';
  const points = e.points ?? 0;
  const best = rated && place === 1 && points > 0 && v.phase === 'round';
  return (
    <div class="mf-about" data-plate>
      {rated && v.phase === 'round' && (
        <b class={`mf-place p${place}`} role="img" aria-label={tr.round.place(place)}>
          {place}
        </b>
      )}
      <div class="mf-whose">
        {best && <small>{tied ? tr.round.tied : tr.round.best}</small>}
        {v.phase === 'over' && v.rules.rounds > 1 && <small>{tr.over.round(e.round)}</small>}
        <Authors by={e.by ?? []} />
      </div>
      {rated && (
        <>
          <Bars votes={e.votes ?? []} mine={e.vote} />
          <Mean votes={e.votes ?? []} />
          <div>
            <Points n={points} twice={!!e.verdict?.points && points > e.verdict.points} />
            {/* The scores beside it grow by half of what is written here. */}
            {v.rules.mode === 'relay' && <small class="mf-each">{tr.each(grouped(points / 2))}</small>}
          </div>
        </>
      )}
      {info && <SaveButtons meme={e.meme} info={info} small />}
    </div>
  );
};

/** All memes in one row. The one in the big frame is marked. */
const Strip = ({ v, list, at, places, go }: { v: PlayerView; list: readonly ShownEntry[]; at: number; places: readonly number[]; go: (at: number) => void }) => {
  const tr = tx.value.show;
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const [box, one] = [row.current, row.current?.children[at] as HTMLElement | undefined];
    if (box && one) box.scrollTo({ left: one.offsetLeft - (box.clientWidth - one.clientWidth) / 2, behavior: 'instant' });
  }, [at]);
  return (
    <nav class="mf-strip" aria-label={v.phase === 'round' ? tr.round.list : tr.round.all} data-plate>
      <Btn tone="ink" cls="square" icon="back" label={tr.round.before} disabled={at === 0} onClick={() => go(at - 1)} />
      <ul ref={row}>
        {list.map((e, i) => {
          const info = templateIn(v.rules, e.meme.tpl);
          if (!info) return <li key={i} />;
          const { w, h } = sheetOf(e.meme.sheet, info);
          return (
            <li key={i} style={{ '--ratio': w / h, '--i': i }}>
              <button type="button" class={i === at ? 'on' : ''} aria-current={i === at} onClick={() => go(i)}>
                <MemeCanvas meme={e.meme} info={info} still />
                {places[i] !== undefined && <b aria-hidden="true">{places[i]}</b>}
              </button>
            </li>
          );
        })}
      </ul>
      <Btn tone="ink" cls="square next" icon="back" label={tr.round.after} disabled={at >= list.length - 1} onClick={() => go(at + 1)} />
    </nav>
  );
};

/** All memes of a round with their authors, marks and points, and who leads. After the match: all memes of it. */
export const Round = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.show;
  const over = v.phase === 'over';
  const relax = v.rules.mode === 'relax';
  const list = over ? album.value : v.entries;
  const points = list.map((e) => e.points ?? 0);
  // The place that is looked at, and in which phase: a new phase starts with its best meme.
  const [look, setLook] = useState({ key: v.key, at: 0, forged: relax, way: 0 });
  const top = Math.max(0, points.indexOf(Math.max(0, ...points)));
  const mine = look.key === v.key;
  const at = Math.min(mine ? look.at : over ? top : 0, Math.max(0, list.length - 1));
  const forged = over || relax || !list.length || (mine && look.forged);
  const go = (to: number): void => void (to >= 0 && to < list.length && setLook({ key: v.key, at: to, forged: true, way: Math.sign(to - at) }));
  const latest = useRef({ at, go });
  latest.current = { at, go };

  // Chosen on the results that lie above.
  useEffect(() => {
    const i = wanted.value ? list.indexOf(wanted.value) : -1;
    if (over && i >= 0) go(i);
  }, [wanted.value, over]);
  useEffect(() => {
    const turn = (e: KeyboardEvent): void => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step || modal.peek() || results.peek() || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, [role=menu], [role=dialog]')) return;
      e.preventDefault();
      latest.current.go(latest.current.at + step);
    };
    window.addEventListener('keydown', turn);
    return () => window.removeEventListener('keydown', turn);
  }, []);

  const e = list[at];
  const info = e && templateIn(v.rules, e.meme.tpl);
  const shape = info && sheetOf(e.meme.sheet, info);
  const large = useRef<HTMLDivElement>(null);
  useBoard(() => large.current, { picture: shape ? shape.w / shape.h : null, seats: v.scores.length });
  const places = relax || over ? [] : placesOf(points);
  const seat = e?.by && lobby.value?.seats[e.by[0]!];
  const onward = over ? (
    <div class="mf-onward" data-plate>
      <Btn tone="yellow" icon="trophy" onClick={() => (results.value = true)}>
        {tr.round.results}
      </Btn>
    </div>
  ) : (
    <Onward v={v} {...(v.round >= v.rules.rounds && { label: tr.round.toResults })} />
  );
  return (
    <section class={`mf-round ${relax || over ? 'alone' : ''} ${forged ? '' : 'forging'} ${list.length > 1 ? '' : 'single'}`}>
      <div class="mf-large" ref={large} style={{ '--ratio': shape ? shape.w / shape.h : 1.5, '--way': mine ? look.way : 0 }}>
        {!e && (
          <p class="mf-none">
            <Icon name="anvil" size={64} />
            {over ? tr.round.noneAtAll : tr.round.none}
          </p>
        )}
        {e && info && (forged || !seat ? <Pic key={at} meme={e.meme} info={info} /> : <Hero key={v.key} meme={e.meme} info={info} forge={forgeOf(seat)} done={() => setLook((l) => (l.key === v.key && l.forged ? l : { key: v.key, at: 0, forged: true, way: 0 }))} />)}
      </div>
      {e && <About key={`${v.key}.${at}`} v={v} e={e} place={places[at] ?? 1} tied={places.filter((p) => p === 1).length > 1} />}
      {list.length > 1 && <Strip v={v} list={list} at={at} places={places} go={go} />}
      {!relax && !over && <Standings key={v.key} v={v} go={forged} />}
      {onward}
    </section>
  );
};
