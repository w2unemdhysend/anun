import { host } from '../app/session';
import { t } from '../app/settings';
import { covers, inspected, modal, myId, openProfile, pictures } from '../app/state';
import type { BotLevel } from '../games/types';
import { backOf, coverOf, skinOf, type LobbySeat } from '../net/protocol';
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
      <button type="button" class={`seat-face ${seat.frame === 'none' ? '' : 'dressed'}`} disabled={!!level} onClick={look} aria-label={me ? tr.profile.open : `${tr.profile.title}: ${seat.name}`}>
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
          <small class={seat.isLoading ? 'seat-loading' : undefined}>
            {!seat.online && <Icon name="wifi-off" size={16} />}
            {seat.isLoading && (
              <i aria-hidden="true">
                <i />
              </i>
            )}
            {!seat.online ? tr.net.offline : seat.isLoading ? tr.lobby.loading : tr.profile.titles[seat.title]}
          </small>
        )}
      </div>
      {seat.medal && (
        <i class="seat-medal" role="img" aria-label={tr.profile.medals.names[seat.medal.id]} title={tr.profile.medals.names[seat.medal.id]}>
          <MedalArt {...seat.medal} size={36} />
        </i>
      )}
      <span class="seat-back">
        {/* Their deck: a face of it, and the back in front. */}
        <CardThumb width={26} face={7} skin={skinOf(seat) ?? 'prism'} />
        <CardThumb width={26} back={backOf(seat)} cover={coverOf(seat) && covers.value[seat.id]} />
      </span>
      {hosting && !me && (
        <button type="button" class="seat-kick" aria-label={`${tr.lobby.kick}: ${seat.name}`} title={tr.lobby.kick} onClick={() => host.value?.kick(seat.id)}>
          <Icon name="close" size={15} />
        </button>
      )}
    </li>
  );
};
