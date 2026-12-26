import { useEffect, useRef } from 'preact/hooks';
import { lobby } from '../../../app/state';
import { AfterMatch } from '../../../ui/AfterMatch';
import { Btn } from '../../../ui/bits';
import { Face } from '../../../ui/Face';
import { Rewards } from '../../../ui/News';
import { templateIn, type PlayerView, type Prize, type ShownEntry } from '../engine';
import { sheetOf } from '../meme';
import { results, tx, view } from '../state';
import { MemeCanvas } from './MemeCanvas';
import { SaveButtons } from './SaveButtons';
import { album, wanted } from './show/album';
import { Authors, Pic } from './show/bits';
import { plan } from '../../../app/perf';
import { RISES, roomy, usePodium } from '../table/ground';
import { useCount } from './show/count';
import { bestOf } from './show/gather';
import { decimal, grouped, orderOf, placesOf, podiumOf, sideBySide, type Stand } from './show/ranks';
import { PrizeSign } from './show/Signs';

/** Puts the results aside and shows this meme large. */
function open(e: ShownEntry): void {
  wanted.value = e;
  results.value = false;
}

const nameAt = (seat: number): string => lobby.value?.seats[seat]?.name ?? '';

const Step = ({ v, stand: { seat, place }, i, real }: { v: PlayerView; stand: Stand; i: number; real: boolean }) => {
  const tr = tx.value.show;
  const best = bestOf(v.best, seat);
  const info = best && templateIn(v.rules, best.meme.tpl);
  const now = useCount(v.scores[seat] ?? 0, { ms: 1100, wait: real ? RISES[place]! * 1000 : 0 });
  return (
    <li class={`p${place}`} style={{ '--i': i }}>
      {best && info ? (
        <button type="button" class="mf-open" aria-label={tr.over.open(nameAt(seat))} onClick={() => open(best)}>
          <Pic meme={best.meme} info={info} />
        </button>
      ) : (
        <span />
      )}
      <div class="mf-champ">
        <Face seat={seat} />
        <b title={nameAt(seat)}>{nameAt(seat)}</b>
      </div>
      <div class="mf-step">
        <b>{place}</b>
        <strong>
          {grouped(now)} <small>{tr.points(v.scores[seat] ?? 0)}</small>
        </strong>
      </div>
    </li>
  );
};

const Table = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.show;
  const places = placesOf(v.scores);
  return (
    <ol class="mf-table" aria-label={tr.over.table} style={{ '--n': v.scores.length }}>
      {orderOf(v.scores).map((seat, i) => {
        const best = bestOf(v.best, seat);
        const info = best && templateIn(v.rules, best.meme.tpl);
        const { w, h } = info ? sheetOf(best.meme.sheet, info) : { w: 4, h: 3 };
        return (
          <li key={seat} class={seat === v.me ? 'me' : ''} style={{ '--i': i }}>
            {/* Where nobody has scored, nobody is first. */}
            {v.scores.some((n) => n > 0) && <b class={`mf-place p${places[seat]}`}>{places[seat]}</b>}
            <Face seat={seat} />
            <span class="mf-name" title={nameAt(seat)}>{nameAt(seat)}</span>
            {best && info && (
              <button type="button" class="mf-open" style={{ '--ratio': w / h }} aria-label={tr.over.open(nameAt(seat))} title={tr.over.open(nameAt(seat))} onClick={() => open(best)}>
                <MemeCanvas meme={best.meme} info={info} still />
              </button>
            )}
            <strong>{grouped(v.scores[seat]!)}</strong>
            {best && info && <SaveButtons meme={best.meme} info={info} small />}
          </li>
        );
      })}
    </ol>
  );
};

const Award = ({ p, i }: { p: Prize; i: number }) => {
  const tr = tx.value.show;
  const words = tr.over.prize[p.id];
  return (
    <li style={{ '--i': i }}>
      <PrizeSign id={p.id} />
      <p>
        <small>{words.name}</small>
        <b title={nameAt(p.seat)}>{nameAt(p.seat)}</b>
        <span>{words.why(p.id === 'kind' || p.id === 'strict' ? decimal(p.value, tr.comma) : grouped(p.value))}</span>
      </p>
    </li>
  );
};

/** Without marks there are no places: everything that was made lies here, round by round. */
const Album = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.show;
  const list = album.value;
  const rounds = [...new Set(list.map((e) => e.round))];
  return (
    <div class="mf-album">
      {rounds.map((round) => (
        <section key={round} aria-label={tr.over.round(round)}>
          {v.rules.rounds > 1 && <h3>{tr.over.round(round)}</h3>}
          <ul>
            {list.map((e, i) => {
              const info = templateIn(v.rules, e.meme.tpl);
              return e.round === round && info ? (
                <li key={i}>
                  <button type="button" class="mf-open" title={tr.over.openAny} onClick={() => open(e)}>
                    <Pic meme={e.meme} info={info} still bare />
                  </button>
                  <div>
                    <Authors by={e.by ?? []} />
                    <SaveButtons meme={e.meme} info={info} small />
                  </div>
                </li>
              ) : null;
            })}
          </ul>
        </section>
      ))}
    </div>
  );
};

/** The end of a match. It can be put aside: everybody wants to look at the memes once more. */
export const Over = () => {
  const v = view.value;
  const on = results.value && v?.phase === 'over' && !!lobby.value;
  const box = useRef<HTMLDivElement>(null);
  const stairs = useRef<HTMLOListElement>(null);
  // Where the table is drawn behind this screen, the steps stand on it.
  const solid = roomy.value && !plan.value.solid;
  usePodium(() => stairs.current, on && solid);
  // From here the Tab key leads to its own buttons, not to what lies behind.
  useEffect(() => {
    if (on) box.current?.focus({ preventScroll: true });
  }, [on]);
  if (!on || !v) return null;
  const tr = tx.value.show;
  const relax = v.rules.mode === 'relax';
  const top = Math.max(0, ...v.scores);
  const first = top ? orderOf(v.scores).filter((seat) => v.scores[seat] === top) : [];
  const title = relax ? tr.over.album : !first.length ? tr.over.nobody : first.length > 1 ? tr.over.shared(first.map(nameAt)) : first[0] === v.me ? tr.over.youWon : tr.over.won(nameAt(first[0]!));
  const steps = relax ? [] : sideBySide(podiumOf(v.scores));
  return (
    <div class={`veil score-veil ${solid && steps.length ? 'mf-stage' : ''}`}>
      <div class={`score mf-over ${relax ? 'relax' : ''} ${steps.length ? '' : 'flat'}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <div class={`score-head ${first.includes(v.me) ? 'mine' : ''}`}>
          <h2>{title}</h2>
          <p>{relax ? tr.over.memes(album.value.length) : top > 0 && `${grouped(top)} ${tr.points(top)}`}</p>
        </div>
        <div class="mf-over-body">
          {relax ? (
            <Album v={v} />
          ) : (
            <>
              {steps.length > 0 && (
                <ol ref={stairs} class={`mf-podium ${steps.length > 3 ? 'four' : ''}`} style={{ gridTemplateColumns: steps.map((s) => (s.place === 1 && first.length === 1 ? 'minmax(0, 1.25fr)' : 'minmax(0, 1fr)')).join(' ') }} aria-label={tr.over.podium}>
                  {steps.map((stand, i) => (
                    <Step key={stand.seat} v={v} stand={stand} i={i} real={solid} />
                  ))}
                </ol>
              )}
              <div class="mf-side">
                <div>
                  <Table v={v} />
                </div>
                {v.prizes.length > 0 && (
                  <ul class="mf-prizes" aria-label={tr.over.prizes}>
                    {v.prizes.map((p, i) => (
                      <Award key={p.id} p={p} i={i} />
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
        <div class="mf-over-foot">
          <Rewards />
          <footer>
            {album.value.length > 0 && (
              <Btn tone="paper" icon="eye" cls="look" label={tr.over.look} onClick={() => (results.value = false)}>
                {tr.over.look}
              </Btn>
            )}
            <AfterMatch />
          </footer>
        </div>
      </div>
    </div>
  );
};
