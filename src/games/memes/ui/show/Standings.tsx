import { useEffect, useState } from 'preact/hooks';
import { calm } from '../../../../app/settings';
import { lobby } from '../../../../app/state';
import { Face } from '../../../../ui/Face';
import type { PlayerView } from '../../engine';
import { tx } from '../../state';
import { useCount } from './count';
import { grouped, orderOf, placesOf } from './ranks';

/** The old order is on screen for a moment, so that everybody finds themselves before the rows move. */
const HOLD = 650;

const Row = ({ v, seat, at, place, go }: { v: PlayerView; seat: number; at: number; place: number; go: boolean }) => {
  const [score, gain] = [v.scores[seat]!, v.gains[seat] ?? 0];
  const now = useCount(score, { from: score - gain, go, ms: 800 });
  const name = lobby.value?.seats[seat]?.name;
  return (
    <li data-seat={seat} class={seat === v.me ? 'me' : ''} style={{ '--at': at }}>
      <b class={`mf-place p${place}`}>{place || ''}</b>
      <Face seat={seat} />
      <span class="mf-name" title={name}>{name}</span>
      <em class={gain ? '' : 'none'}>+{grouped(gain)}</em>
      <strong>{grouped(now)}</strong>
    </li>
  );
};

/** Who leads, and what this round has brought. The rows are in their new order from the start; only their looks begin with the old one. */
export const Standings = ({ v, go }: { v: PlayerView; go: boolean }) => {
  const [moved, setMoved] = useState(calm.peek() && go);
  useEffect(() => {
    if (!go || moved) return;
    const id = setTimeout(() => setMoved(true), calm.peek() ? 0 : HOLD);
    return () => clearTimeout(id);
  }, [go]);
  const shown = moved ? v.scores : v.scores.map((n, seat) => n - (v.gains[seat] ?? 0));
  const [order, places] = [orderOf(shown), placesOf(shown)];
  // Before the first round everybody would be first.
  const started = shown.some((n) => n > 0);
  return (
    <section class="mf-standings" aria-label={tx.value.show.round.scores} data-plate>
      <div>
        <ol style={{ '--n': v.scores.length }}>
          {orderOf(v.scores).map((seat) => (
            <Row key={seat} v={v} seat={seat} at={order.indexOf(seat)} place={started ? places[seat]! : 0} go={moved} />
          ))}
        </ol>
      </div>
    </section>
  );
};
