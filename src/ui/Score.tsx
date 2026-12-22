import { useEffect, useState } from 'preact/hooks';
import { act, host } from '../app/session';
import { t } from '../app/settings';
import { clock, hud, lobby, pictures, scoreboard } from '../app/state';
import { sortHand, TARGET_SCORE } from '../engine';
import { Avatar } from './art';
import { Btn, MiniCard } from './bits';
import { Icon } from './icons';

const Countdown = () => {
  const [now, setNow] = useState(performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(id);
  }, []);
  return clock.value ? <span>{t.value.score.nextIn(Math.max(0, Math.ceil((clock.value.end - now) / 1000)))}</span> : null;
};

export const Score = () => {
  const v = hud.value?.view;
  const seats = lobby.value?.seats;
  if (!scoreboard.value || !v?.result || !seats) return null;
  const tr = t.value;
  const r = v.result;
  const final = v.phase === 'matchEnd';
  const classic = v.rules.format === 'classic';
  const rows = [...r.rows].sort((a, b) => (classic ? b.total - a.total : Number(b.seat === r.winner) - Number(a.seat === r.winner) || a.points - b.points));
  const champ = final && classic ? rows[0]!.seat : r.winner;
  const mine = champ === v.me;
  const name = seats[champ]?.name ?? '';
  const winner = seats[champ];
  return (
    <div class="veil score-veil">
      <div class={`score ${rows.length > 8 ? 'many' : ''}`} role="dialog" aria-modal="true" aria-label={tr.score.total}>
        <div class={`score-head ${mine ? 'mine' : ''}`}>
          {winner && (
            <span class="score-champ">
              <Icon name="crown" size={34} />
              <Avatar avatar={winner.avatar} picture={pictures.value[winner.id]} />
            </span>
          )}
          <div>
            <h2>{final ? (mine ? tr.score.youWon : tr.score.matchWon(name)) : mine ? tr.score.youWonRound : tr.score.roundWon(name)}</h2>
            <p>
              {tr.score.gained(r.gained)}
              {r.reason === 'stalemate' && <small>{tr.score.stalemate}</small>}
            </p>
          </div>
        </div>
        <div class="score-rows" role="table">
          {rows.map((row, i) => {
            const s = seats[row.seat];
            const won = row.seat === r.winner;
            return (
              <div key={row.seat} role="row" class={`score-row ${won ? 'won' : ''} ${row.seat === v.me ? 'me' : ''}`} style={{ '--i': i }}>
                <span class="score-who" role="cell">
                  {s && <Avatar avatar={s.avatar} picture={pictures.value[s.id]} />}
                  <b>{s?.name}</b>
                </span>
                <span class="score-cards" role="cell" aria-label={`${tr.score.left}: ${tr.common.cards(row.cards.length)}`}>
                  {row.cards.length ? sortHand(row.cards).map((id) => <MiniCard key={id} id={id} />) : <small>{tr.score.empty}</small>}
                </span>
                <span class="score-pts" role="cell" aria-label={tr.score.points}>
                  {won ? `+${r.gained}` : row.points}
                </span>
                {classic && (
                  <span class="score-total" role="cell" aria-label={`${tr.score.total}: ${tr.common.points(row.total)}`}>
                    <i style={{ width: `${Math.min(100, (row.total / TARGET_SCORE) * 100)}%` }} />
                    <b>{row.total}</b>
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <footer>
          {!final && <Countdown />}
          {host ? (
            <>
              <Btn tone="paper" onClick={() => host?.backToLobby()}>
                {tr.score.lobby}
              </Btn>
              {final ? (
                <Btn tone="green" icon="refresh" onClick={() => host?.start()}>
                  {tr.score.again}
                </Btn>
              ) : (
                <Btn tone="green" icon="play" onClick={() => act({ type: 'nextRound' })}>
                  {tr.score.next}
                </Btn>
              )}
            </>
          ) : (
            final && <span>{tr.score.waitHost}</span>
          )}
        </footer>
      </div>
    </div>
  );
};
