import { host } from '../../../app/session';
import { t } from '../../../app/settings';
import { lobby } from '../../../app/state';
import { Btn } from '../../../ui/bits';
import { Face } from '../../../ui/Face';
import { Icon } from '../../../ui/icons';
import { Rewards } from '../../../ui/News';
import { teamOf, type Team } from '../engine';
import { results, tx, verdict, view } from '../state';
import { Emblem } from './emblems';

/** The end of a match. It can be folded away: everybody wants to see what the board was hiding. */
export const Over = () => {
  const v = view.value;
  const o = v?.outcome;
  const seats = lobby.value?.seats;
  if (!v || !o || !seats || results.value !== 'open') return null;
  const tr = tx.value.over;
  const coop = v.teams.length === 1;
  const mine = o.winner !== null && teamOf(v.role) === o.winner;
  const title = verdict.value;
  const order = v.teams.map((_, i) => i as Team).sort((a, b) => Number(b === o.winner) - Number(a === o.winner) || Number(v.teams[a]!.out) - Number(v.teams[b]!.out) || v.teams[a]!.left - v.teams[b]!.left);
  return (
    <div class="veil score-veil">
      <div class="score spy-over" role="dialog" aria-modal="true" aria-label={title}>
        <div class={`score-head ${mine ? 'mine' : ''}`}>
          <span class={`over-mark c${o.winner ?? 4}`}>
            <Emblem color={o.winner ?? 4} />
          </span>
          <div>
            <h2>{title}</h2>
            <p>{tr.reason[o.reason]}</p>
          </div>
        </div>
        <div class="over-teams">
          {order.map((i, row) => {
            const team = v.teams[i]!;
            return (
              <div key={i} class={`over-team c${i} ${i === o.winner ? 'won' : ''}`} style={{ '--i': row }}>
                <Emblem color={i} />
                <b>{coop ? tx.value.ours : tx.value.teams[i]!.name}</b>
                <ul>
                  {v.players.map((r, seat) =>
                    teamOf(r) === i ? (
                      <li key={seat} class={r![0] === 'c' ? 'lead' : ''} title={seats[seat]?.name}>
                        <Face seat={seat} />
                        {r![0] === 'c' && <Icon name="keycard" size={14} />}
                      </li>
                    ) : null,
                  )}
                </ul>
                <strong>{tr.found(team.total - team.left, team.total)}</strong>
              </div>
            );
          })}
        </div>
        <Rewards />
        <footer>
          <Btn tone="paper" icon="eye" onClick={() => (results.value = 'folded')}>
            {tr.look}
          </Btn>
          {host.value ? (
            <>
              <Btn tone="blue" icon="people" cls="tall" onClick={() => host.value?.backToLobby()}>
                {tr.reseat}
                <small>{tr.reseatHint}</small>
              </Btn>
              <Btn tone="green" icon="refresh" onClick={() => host.value?.start()}>
                {t.value.match.again}
              </Btn>
            </>
          ) : (
            <span>{t.value.match.waitHost}</span>
          )}
        </footer>
      </div>
    </div>
  );
};
