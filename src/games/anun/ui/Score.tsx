import { useEffect, useState } from 'preact/hooks';
import { host } from '../../../app/session';
import { t } from '../../../app/settings';
import { lobby, pictures } from '../../../app/state';
import { AfterMatch } from '../../../ui/AfterMatch';
import { Avatar } from '../../../ui/art';
import { Btn } from '../../../ui/bits';
import { Framed } from '../../../ui/frames';
import { Icon } from '../../../ui/icons';
import { Rewards } from '../../../ui/News';
import { sortHand, TARGET_SCORE } from '../engine';
import { act } from '../play';
import { clock, hud, scoreboard, tx } from '../state';
import { MiniCard } from './MiniCard';

const Countdown = () => {
  const [now, setNow] = useState(performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(id);
  }, []);
  return clock.value ? <span>{tx.value.score.nextIn(Math.max(0, Math.ceil((clock.value.end - now) / 1000)))}</span> : null;
};

export const Score = () => {
  const v = hud.value?.view;
  const seats = lobby.value?.seats;
  if (!scoreboard.value || !v?.result || !seats) return null;
  const tr = tx.value.score;
  const { common } = t.value;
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
      <div class={`score ${rows.length > 8 ? 'many' : ''}`} role="dialog" aria-modal="true" aria-label={tr.total}>
        <div class={`score-head ${mine ? 'mine' : ''}`}>
          {winner && (
            <span class="score-champ">
              <Icon name="crown" size={34} />
              <Framed avatar={winner.avatar} picture={pictures.value[winner.id]} frame={winner.frame} />
            </span>
          )}
          <div>
            <h2>{final ? (mine ? tr.youWon : tr.matchWon(name)) : mine ? tr.youWonRound : tr.roundWon(name)}</h2>
            <p>
              {tr.gained(r.gained)}
              {r.reason === 'stalemate' && <small>{tr.stalemate}</small>}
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
                <span class="score-cards" role="cell" aria-label={`${tr.left}: ${common.cards(row.cards.length)}`}>
                  {row.cards.length ? sortHand(row.cards).map((id) => <MiniCard key={id} id={id} />) : <small>{tr.empty}</small>}
                </span>
                <span class="score-pts" role="cell" aria-label={tr.points}>
                  {won ? `+${r.gained}` : row.points}
                </span>
                {classic && (
                  <span class="score-total" role="cell" aria-label={`${tr.total}: ${common.points(row.total)}`}>
                    <i style={{ width: `${Math.min(100, (row.total / TARGET_SCORE) * 100)}%` }} />
                    <b>{row.total}</b>
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <Rewards />
        <footer>
          {final ? (
            <AfterMatch />
          ) : (
            <>
              <Countdown />
              {host.value && (
                <>
                  <Btn tone="paper" onClick={() => host.value?.backToLobby()}>
                    {tr.lobby}
                  </Btn>
                  <Btn tone="green" icon="play" onClick={() => act({ type: 'nextRound' })}>
                    {tr.next}
                  </Btn>
                </>
              )}
            </>
          )}
        </footer>
      </div>
    </div>
  );
};
