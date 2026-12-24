import { host, takePlace } from '../../../app/session';
import { settings } from '../../../app/settings';
import { myId } from '../../../app/state';
import type { LobbySeat, LobbyState } from '../../../net/protocol';
import { ROOM_SEATS } from '../../../net/protocol';
import { Btn } from '../../../ui/bits';
import { Icon } from '../../../ui/icons';
import { SeatTile } from '../../../ui/SeatTile';
import { teamsOf } from '../deal';
import { teamOf, type Rules, type Team } from '../engine';
import { tx } from '../state';
import { Emblem } from './emblems';

/** A place nobody has taken: anybody may sit down, and the host may put a bot there. */
const Open = ({ role, name, big, bot, taken }: { role: string; name: string; big: boolean; bot: boolean; taken: boolean }) => {
  const tr = tx.value.crew;
  const lead = role[0] === 'c';
  return (
    <li class={`seat free place ${big ? 'must' : ''}`}>
      {!taken && (
        <button type="button" onClick={() => takePlace(role)} aria-label={(lead ? tr.captainOf : tr.agentOf)(name)}>
          <Icon name={lead ? 'keycard' : 'plus'} size={17} />
          <span>{lead ? tr.beCaptain : tr.beAgent}</span>
        </button>
      )}
      {bot && (
        <button type="button" class="bot" onClick={() => host.value?.addBot(settings.value.botLevel, role)} aria-label={tr.botTo(name, lead)} title={tr.botTo(name, lead)}>
          <Icon name="robot" size={19} />
        </button>
      )}
    </li>
  );
};

/** Free seating: every team with its captain and agents, and a lounge for everybody else. */
export const Crew = ({ room, hosting }: { room: LobbyState; hosting: boolean }) => {
  const tr = tx.value;
  const me = room.seats.find((s) => s.id === myId.value);
  const teams = Array.from({ length: teamsOf((room.rules as Rules).mode) }, (_, i) => i as Team);
  const at = (role: string): LobbySeat[] => room.seats.filter((s) => s.role === role);
  const lounge = room.seats.filter((s) => teamOf(s.role) === null);
  const space = hosting && room.seats.length < ROOM_SEATS;
  const free = room.seats.length < ROOM_SEATS || !!me;
  return (
    <div class="places">
      {hosting && (
        <div class="places-tools">
          <Btn tone="ink" icon="shuffle" onClick={() => host.value?.arrange('shuffle')}>
            {tr.crew.shuffle}
          </Btn>
          <Btn tone="ink" icon="scales" onClick={() => host.value?.arrange('balance')}>
            {tr.crew.balance}
          </Btn>
          <Btn tone="ink" icon="robot" onClick={() => host.value?.fillRoles(settings.value.botLevel)}>
            {tr.crew.fill}
          </Btn>
        </div>
      )}
      {teams.map((i) => {
        const [captain] = at(`c${i}`);
        const agents = at(`a${i}`);
        const name = teams.length === 1 ? tr.ours : tr.teams[i]!.name;
        return (
          <section key={i} class={`team c${i}`} aria-label={name}>
            <h3>
              <Emblem color={i} />
              <span>{name}</span>
              <em>{agents.length + Number(!!captain)}</em>
            </h3>
            <ul>
              {captain ? (
                <li class="led">
                  <ul>
                    <SeatTile seat={captain} hosting={hosting} />
                  </ul>
                  <span class="led-mark" title={tr.captain}>
                    <Icon name="keycard" size={15} />
                    {captain.bot && (
                      <button type="button" onClick={() => takePlace(`c${i}`)} aria-label={tr.crew.captainOf(name)}>
                        {tr.crew.beCaptain}
                      </button>
                    )}
                  </span>
                </li>
              ) : (
                <Open role={`c${i}`} name={name} big bot={space} taken={false} />
              )}
              {agents.map((s) => (
                <SeatTile key={s.id} seat={s} hosting={hosting} />
              ))}
              {(free && (me?.role !== `a${i}` || space)) && <Open role={`a${i}`} name={name} big={!agents.length} bot={space} taken={me?.role === `a${i}`} />}
            </ul>
          </section>
        );
      })}
      <section class="team lounge" aria-label={tr.crew.lounge}>
        <h3>
          <Icon name="eye" size={19} />
          <span>{tr.crew.lounge}</span>
          <em>{lounge.length}</em>
        </h3>
        {me && teamOf(me.role) === null && me.role !== 'watch' && <p>{tr.crew.loungeHint}</p>}
        <ul>
          {lounge.map((s) => (
            <SeatTile key={s.id} seat={s} hosting={hosting} />
          ))}
          {me && me.role !== 'watch' && (
            <li class="seat free place">
              <button type="button" onClick={() => takePlace('watch')}>
                <Icon name="eye" size={17} />
                <span>{tr.crew.watch}</span>
              </button>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
};
