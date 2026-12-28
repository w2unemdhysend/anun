import { useEffect, useState } from 'preact/hooks';
import { openStudio } from '../app/nav';
import { host, leave, setBots, setRules } from '../app/session';
import { t } from '../app/settings';
import { lobby, modal } from '../app/state';
import { gameOf } from '../games';
import { ROOM_SEATS, type LobbySeat } from '../net/protocol';
import { Logo } from './art';
import { Btn, LangSwitch, NetSign, SoundButton, ThemeButton } from './bits';
import { Icon } from './icons';
import { InviteButton } from './Invite';
import { NightButton } from './Night';
import { SlotBar } from './Look';
import { ProfileCard } from './Profile';
import { LEVELS, SeatTile } from './SeatTile';
import { Shelf } from './Shelf';
import { DesignBoard } from './Studio';

/** How many opponents a game on this device has and how well they all play. */
const Rivals = ({ seats, max, teams }: { seats: readonly LobbySeat[]; max: number; teams?: { title: string; text: string } | undefined }) => {
  const tr = t.value;
  const bots = seats.filter((s) => s.bot);
  const n = bots.length;
  const level = LEVELS.find((l) => bots.every((b) => b.bot === l));
  const set = (to: number): void => setBots(to, level ?? 'smart');
  return (
    <section class="rivals" aria-label={tr.bots.title}>
      {teams ? (
        <p class="rivals-teams">
          <b>{teams.title}</b>
          <small>{teams.text}</small>
        </p>
      ) : (
        <>
          <div class="rivals-count">
            <h2>{tr.bots.title}</h2>
            <Btn tone="paper" cls="square" icon="minus" label={tr.bots.fewer} disabled={n <= 1} onClick={() => set(n - 1)} />
            <output aria-live="polite">{n}</output>
            <Btn tone="paper" cls="square" icon="plus" label={tr.bots.more} disabled={n >= max} onClick={() => set(n + 1)} />
          </div>
          <div class="rivals-row" aria-hidden="true">
            {Array.from({ length: max }, (_, i) => (
              <i key={i} class={i < n ? 'on' : ''} onClick={() => set(i + 1)}>
                <Icon name="robot" size={24} />
              </i>
            ))}
          </div>
        </>
      )}
      <div class="pips" role="radiogroup" aria-label={tr.bots.level}>
        {LEVELS.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={l === level} class={l === level ? 'on' : ''} title={tr.lobby.levelHint[l]} onClick={() => setBots(n, l)}>
            {tr.lobby.level[l]}
          </button>
        ))}
      </div>
    </section>
  );
};

/** Whose game is still on its way in. The host can wait for them: then the match starts by itself. */
const Start = ({ slow, blocked, waiting, wait }: { slow: number; blocked: string | null; waiting: boolean; wait: (on: boolean) => void }) => {
  const tr = t.value.lobby;
  useEffect(() => {
    if (!waiting || (slow && !blocked)) return;
    wait(false);
    if (!blocked) host.value?.start();
  }, [waiting, slow, blocked]);
  return (
    <Btn tone={waiting ? 'yellow' : 'red'} cls="start" icon="play" disabled={blocked !== null} onClick={() => (slow && !waiting ? wait(true) : host.value?.start())}>
      {blocked ?? (waiting ? tr.startNow : tr.start)}
    </Btn>
  );
};

export const Lobby = () => {
  const [waiting, wait] = useState(false);
  const [tab, setTab] = useState<'players' | 'rules' | 'look'>(() => (matchMedia('(max-width: 980px)').matches ? 'players' : 'rules'));
  const room = lobby.value;
  if (!room) return null;
  const tr = t.value;
  const hosting = !!host.value;
  const game = gameOf(room.game);
  const n = room.seats.length;
  const chairs = Math.min(ROOM_SEATS, game.maxPlayers);
  const free = Math.max(0, chairs - n);
  const note = game.note?.(tr, n, room.rules);
  const slow = room.seats.filter((s) => s.isLoading);
  const blocked = game.blocked ? game.blocked(tr, room) : n < game.minPlayers ? tr.lobby.needPlayers(game.minPlayers) : n > game.maxPlayers ? tr.lobby.tooMany(game.maxPlayers) : null;
  return (
    <main class="lobby" data-tab={tab}>
      <header class="lobby-top">
        <Btn tone="ink" icon="back" cls="leave" label={tr.lobby.leave} onClick={() => leave()} />
        <Logo small />
        {room.open ? (
          <div class="room">
            <div class="room-code" aria-label={`${tr.lobby.code}: ${room.code}`}>
              <small>{tr.lobby.code}</small>
              <b>{room.code}</b>
            </div>
            <NetSign size={26} />
            <InviteButton brief />
            <Btn tone="yellow" cls="square show-qr" icon="qr" label={tr.lobby.showQr} onClick={() => (modal.value = 'invite')} />
          </div>
        ) : (
          <p class="room-solo">{tr.lobby.soloRoom}</p>
        )}
        <div class="lobby-tools">
          <ProfileCard compact />
          <LangSwitch />
          <ThemeButton />
          <SoundButton />
          <Btn tone="ink" cls="square" icon="gear" label={tr.menu.settings} onClick={() => (modal.value = 'settings')} />
        </div>
      </header>

      {room.open ? <Shelf /> : <Rivals seats={room.seats} max={chairs - 1} teams={game.text(tr).solo} />}

      <nav class="tabs" role="tablist">
        {(['players', 'rules', 'look'] as const).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} class={`${tab === id ? 'on' : ''} tab-${id}`} onClick={() => setTab(id)}>
            <Icon name={id === 'players' ? 'people' : id === 'rules' ? 'rules' : 'brush'} size={19} />
            <span>{tr.lobby[id]}</span>
            {id === 'players' && <em>{n}</em>}
          </button>
        ))}
      </nav>

      <section class="crew">
        <h2>
          {tr.lobby.players}
          <NightButton />
          <em>
            {n}/{chairs}
          </em>
        </h2>
        {game.Crew ? (
          <game.Crew room={room} hosting={hosting} />
        ) : (
          <>
            <ul>
              {room.seats.map((s) => (
                <SeatTile key={s.id} seat={s} hosting={hosting} />
              ))}
              {Array.from({ length: free }, (_, i) => (
                <li key={`free${i}`} class="seat free">
                  {hosting && game.bots !== false ? (
                    <button type="button" onClick={() => host.value?.addBot('smart')}>
                      <Icon name="plus" size={18} />
                      <span>{tr.lobby.addBot}</span>
                    </button>
                  ) : (
                    <span>{tr.lobby.seat}</span>
                  )}
                </li>
              ))}
            </ul>
            {hosting && game.bots !== false && free > 0 && (
              <Btn tone="ink" icon="robot" cls="fill" onClick={() => Array.from({ length: free }, (_, i) => host.value?.addBot(LEVELS[i % 3]!))}>
                {tr.lobby.fill}
              </Btn>
            )}
          </>
        )}
      </section>

      <section class={`board ${tab === 'look' ? 'styled' : ''}`}>
        {tab === 'look' ? <DesignBoard /> : <game.RuleCards rules={room.rules} locked={!hosting} set={setRules} />}
      </section>

      <footer class="lobby-foot">
        <p>
          <Icon name="cards" size={20} />
          <span>
            <b>{slow.length ? tr.lobby.stillLoading(slow.length, slow.map((s) => s.name).join(', ')) : (note?.title ?? game.text(tr).title)}</b>
            <small>{hosting ? (waiting ? tr.lobby.startSoon : note?.text) : tr.lobby.hostOnly}</small>
          </span>
        </p>
        <div class="foot-design">
          <SlotBar />
          <Btn tone="ink" cls="square" icon="brush" label={tr.design.open} onClick={openStudio} />
        </div>
        {hosting ? (
          <Start slow={slow.length} blocked={blocked} waiting={waiting} wait={wait} />
        ) : (
          <div class="waiting">
            <i />
            {tr.lobby.waitHost}
          </div>
        )}
      </footer>
    </main>
  );
};
