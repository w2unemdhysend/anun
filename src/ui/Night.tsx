import { useEffect } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { host } from '../app/session';
import { t } from '../app/settings';
import { lobby, modal, myId, pictures } from '../app/state';
import type { NightView } from '../net/night';
import { Avatar } from './art';
import { Btn, Panel } from './bits';
import { Framed } from './frames';
import { Icon } from './icons';
import { Rewards } from './News';

type Row = NightView['rows'][number];

/** The evening, once there is something to compare. Alone against bots there is nobody to compare with. */
export const tonight = (): NightView | null => {
  const room = lobby.value;
  return room?.open && room.night && room.night.rows.length > 1 ? room.night : null;
};

/** Somebody in the table of the evening. Whoever has left keeps their picture, but not their frame. */
const Who = ({ row, framed = false }: { row: Row; framed?: boolean }) => {
  const seat = lobby.value?.seats.find((s) => s.id === row.id && !s.bot);
  const picture = pictures.value[row.id];
  return framed && seat ? <Framed avatar={row.avatar} picture={picture} frame={seat.frame} /> : <Avatar avatar={row.avatar} picture={picture} />;
};

const Gain = ({ n }: { n: number | null }) => (n ? <i class="night-gain">+{n}</i> : null);

/** The leaders of the evening in one line, once a match has been counted. It opens the whole table. */
const NightStrip = () => {
  const night = tonight();
  if (!night?.fresh) return null;
  const tr = t.value.night;
  return (
    <button type="button" class="night-strip" aria-label={`${tr.title}, ${tr.matches(night.matches)}. ${tr.open}`} title={tr.open} onClick={() => (modal.value = 'night')}>
      <span class="night-name">
        <Icon name="trophy" size={22} />
        <span>
          <b>{tr.short}</b>
          <small>{tr.matches(night.matches)}</small>
        </span>
      </span>
      <ol aria-hidden="true">
        {night.rows.map((row, i) => (
          <li key={row.id} class={`p${row.place} ${row.id === myId.value ? 'me' : ''}`} style={{ '--i': i }}>
            <Who row={row} />
            <span>
              <small>{row.name}</small>
              <b>{row.points}</b>
            </span>
            <Gain n={row.last} />
          </li>
        ))}
      </ol>
      <Icon name="rules" size={20} />
    </button>
  );
};

/** In the lobby: the way to the table, next to the number of players. */
export const NightButton = () => {
  const night = tonight();
  const tr = t.value.night;
  return night ? (
    <button type="button" class="night-button" title={tr.open} aria-label={`${tr.title}, ${tr.matches(night.matches)}. ${tr.open}`} onClick={() => (modal.value = 'night')}>
      <Icon name="trophy" size={18} />
      <span>{tr.title}</span>
    </button>
  ) : null;
};

/** Under the results of a match: what it has brought to this player, and to the evening. */
export const Tally = () => (
  <div class="tally">
    <Rewards />
    <NightStrip />
  </div>
);

/** From left to right: the winner in the middle. */
const steps = (rows: readonly Row[]): Row[] => (rows.length > 2 ? [rows[1]!, rows[0]!, rows[2]!] : [...rows]);

const Podium = ({ night }: { night: NightView }) => (
  <ol class="night-steps">
    {steps(night.rows.slice(0, 3)).map((row) => (
      <li key={row.id} class={`p${row.place}`} style={{ '--i': 4 - row.place }}>
        {row.place === 1 && <Icon name="crown" size={34} />}
        <Who row={row} framed />
        <b title={row.name}>{row.name}</b>
        <span>
          <em>{row.place}</em>
          <strong>{t.value.common.points(row.points)}</strong>
        </span>
      </li>
    ))}
  </ol>
);

/** The whole table of the evening. When the host has closed it, everybody sees who has won. */
export const NightPanel = () => {
  const night = tonight();
  const done = night?.done === true;
  useEffect(() => {
    if (done) sfx.win();
  }, [done]);
  if (!night) return null;
  const tr = t.value.night;
  const first = night.rows.filter((r) => r.place === 1);
  const mine = first.length === 1 && first[0]!.id === myId.value;
  const title = !done ? tr.title : first.length > 1 ? tr.shared(first.map((r) => r.name)) : mine ? tr.youWon : tr.won(first[0]!.name);
  const most = Math.max(1, night.rows[0]!.points);
  return (
    <Panel title={title} cls="night">
      {done && <Podium night={night} />}
      <p class="night-sum">
        <b>{tr.matches(night.matches)}</b>
        <span>{done ? tr.fresh : tr.how}</span>
      </p>
      <ol class="night-table">
        {night.rows.map((row, i) => {
          const here = lobby.value!.seats.some((s) => s.id === row.id && !s.bot && s.online);
          return (
            <li key={row.id} class={`p${row.place} ${row.id === myId.value ? 'me' : ''} ${here ? '' : 'absent'}`} style={{ '--i': i }}>
              <em>{row.place}</em>
              <Who row={row} />
              <span>
                <b>{row.name}</b>
                <small>{here ? tr.wins(row.wins, row.played) : `${tr.wins(row.wins, row.played)} · ${tr.away}`}</small>
                <i style={{ '--share': row.points / most }} />
              </span>
              {night.fresh && !done && <Gain n={row.last} />}
              <strong aria-label={t.value.common.points(row.points)}>{row.points}</strong>
            </li>
          );
        })}
      </ol>
      {host.value && (
        <Btn tone={done ? 'paper' : 'yellow'} icon={done ? 'back' : 'trophy'} cls="tall" onClick={() => host.value?.closeNight(!done)}>
          {done ? tr.goOn : tr.close}
          {!done && <small>{tr.closeHint}</small>}
        </Btn>
      )}
    </Panel>
  );
};
