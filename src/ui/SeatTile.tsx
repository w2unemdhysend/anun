import { host } from '../app/session';
import { t } from '../app/settings';
import { inspected, modal, myId, openProfile, pictures } from '../app/state';
import type { BotLevel } from '../games/types';
import { backOf, type LobbySeat } from '../net/protocol';
import { CardThumb } from './art';
import { Framed } from './frames';
import { Icon } from './icons';
import { MedalArt } from './medals';
import { Level } from './Profile';

export const LEVELS: BotLevel[] = ['chill', 'smart', 'ruthless'];

/** One player or bot in the lobby. */
export const SeatTile = ({ seat, hosting }: { seat: LobbySeat; hosting: boolean }) => {
  const tr = t.value;
  const me = seat.id === myId.value;
  const level = seat.bot;
  const look = (): void => {
    if (me) return openProfile();
    inspected.value = seat.id;
    modal.value = 'player';
  };
  return (
    <li class={`seat ${me ? 'me' : ''} ${seat.online ? '' : 'away'}`}>
      <button type="button" class="seat-face" disabled={!!level} onClick={look} aria-label={me ? tr.profile.open : `${tr.profile.title}: ${seat.name}`}>
        <Framed avatar={seat.avatar} picture={pictures.value[seat.id]} frame={seat.frame} />
        {!level && <Level n={seat.level} />}
      </button>
      <div class="seat-info">
        <b>
          {seat.host && (
            <i role="img" aria-label={tr.common.host} title={tr.common.host}>
              <Icon name="crown" size={15} />
            </i>
          )}
          {seat.name}
        </b>
        {level ? (
          <button
            type="button"
            class={`level l${LEVELS.indexOf(level)}`}
            disabled={!hosting}
            title={tr.lobby.levelHint[level]}
            onClick={() => host.value?.setBot(seat.id, LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]!)}
          >
            <Icon name="robot" size={16} />
            <span>{tr.lobby.level[level]}</span>
            <i />
            <i />
            <i />
          </button>
        ) : (
          <small>
            {!seat.online && <Icon name="wifi-off" size={16} />}
            {seat.online ? tr.profile.titles[seat.title] : tr.net.offline}
          </small>
        )}
      </div>
      <span class="seat-back">
        <CardThumb width={26} back={backOf(seat)} />
        {seat.medal && (
          <i role="img" aria-label={tr.profile.medals.names[seat.medal.id]} title={tr.profile.medals.names[seat.medal.id]}>
            <MedalArt {...seat.medal} size={30} />
          </i>
        )}
      </span>
      {hosting && !me && (
        <button type="button" class="seat-kick" aria-label={`${tr.lobby.kick}: ${seat.name}`} title={tr.lobby.kick} onClick={() => host.value?.kick(seat.id)}>
          <Icon name="close" size={15} />
        </button>
      )}
    </li>
  );
};
