import { useState } from 'preact/hooks';
import { copyInvite, host, leave, setBots, setRules } from '../app/session';
import { t } from '../app/settings';
import { inspected, lobby, modal, myId, openProfile, pictures, studio } from '../app/state';
import { gameOf } from '../games';
import type { BotLevel } from '../games/types';
import { backOf, ROOM_SEATS, type LobbySeat } from '../net/protocol';
import { CardThumb, Logo } from './art';
import { Btn, LangSwitch, SoundButton } from './bits';
import { Framed } from './frames';
import { Icon } from './icons';
import { LookPanel, SlotBar } from './Look';
import { MedalArt } from './medals';
import { Level, ProfileCard } from './Profile';
import { Shelf } from './Shelf';

const LEVELS: BotLevel[] = ['chill', 'smart', 'ruthless'];

const SeatTile = ({ seat, hosting }: { seat: LobbySeat; hosting: boolean }) => {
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
            onClick={() => host?.setBot(seat.id, LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]!)}
          >
            <Icon name="robot" size={16} />
            <span>{tr.lobby.level[level]}</span>
            <i />
            <i />
            <i />
          </button>
        ) : (
          <small>{seat.online ? tr.profile.titles[seat.title] : tr.net.offline}</small>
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
        <button type="button" class="seat-kick" aria-label={`${tr.lobby.kick}: ${seat.name}`} title={tr.lobby.kick} onClick={() => host?.kick(seat.id)}>
          <Icon name="close" size={15} />
        </button>
      )}
    </li>
  );
};

/** How many opponents a game on this device has and how well they all play. */
const Rivals = ({ seats, max }: { seats: readonly LobbySeat[]; max: number }) => {
  const tr = t.value;
  const bots = seats.filter((s) => s.bot);
  const n = bots.length;
  const level = LEVELS.find((l) => bots.every((b) => b.bot === l));
  const set = (to: number): void => setBots(to, level ?? 'smart');
  return (
    <section class="rivals" aria-label={tr.bots.title}>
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

export const Lobby = () => {
  const [tab, setTab] = useState<'players' | 'rules' | 'look'>(() => (matchMedia('(max-width: 980px)').matches ? 'players' : 'rules'));
  const [copied, setCopied] = useState(false);
  const room = lobby.value;
  if (!room) return null;
  const tr = t.value;
  const hosting = !!host;
  const game = gameOf(room.game);
  const n = room.seats.length;
  const chairs = Math.min(ROOM_SEATS, game.maxPlayers);
  const free = Math.max(0, chairs - n);
  const note = game.note?.(tr, n);
  const blocked = n < game.minPlayers ? tr.lobby.needPlayers(game.minPlayers) : n > game.maxPlayers ? tr.lobby.tooMany(game.maxPlayers) : null;
  const copy = async (): Promise<void> => {
    if (!(await copyInvite())) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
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
            <Btn tone="yellow" icon={copied ? 'check' : 'link'} cls="invite" onClick={() => void copy()}>
              {copied ? tr.lobby.copied : tr.lobby.invite}
            </Btn>
          </div>
        ) : (
          <p class="room-solo">{tr.lobby.soloRoom}</p>
        )}
        <div class="lobby-tools">
          <ProfileCard compact />
          <LangSwitch />
          <SoundButton />
          <Btn tone="ink" cls="square" icon="gear" label={tr.menu.settings} onClick={() => (modal.value = 'settings')} />
        </div>
      </header>

      {room.open ? <Shelf /> : <Rivals seats={room.seats} max={chairs - 1} />}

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
          <em>
            {n}/{chairs}
          </em>
        </h2>
        <ul>
          {room.seats.map((s) => (
            <SeatTile key={s.id} seat={s} hosting={hosting} />
          ))}
          {Array.from({ length: free }, (_, i) => (
            <li key={`free${i}`} class="seat free">
              {hosting ? (
                <button type="button" onClick={() => host?.addBot('smart')}>
                  <Icon name="plus" size={18} />
                  <span>{tr.lobby.addBot}</span>
                </button>
              ) : (
                <span>{tr.lobby.seat}</span>
              )}
            </li>
          ))}
        </ul>
        {hosting && free > 0 && (
          <Btn tone="ink" icon="robot" cls="fill" onClick={() => Array.from({ length: free }, (_, i) => host?.addBot(LEVELS[i % 3]!))}>
            {tr.lobby.fill}
          </Btn>
        )}
      </section>

      <section class="board">
        {tab === 'look' ? <LookPanel /> : <game.RuleCards rules={room.rules} locked={!hosting} set={setRules} />}
      </section>

      <footer class="lobby-foot">
        <p>
          <Icon name="cards" size={20} />
          <span>
            <b>{note?.title ?? game.text(tr).title}</b>
            <small>{hosting ? note?.text : tr.lobby.hostOnly}</small>
          </span>
        </p>
        <div class="foot-design">
          <SlotBar />
          <Btn tone="ink" cls="square" icon="brush" label={tr.design.open} onClick={() => (studio.value = 'packs')} />
        </div>
        {hosting ? (
          <Btn tone="red" cls="start" icon="play" disabled={blocked !== null} onClick={() => host?.start()}>
            {blocked ?? tr.lobby.start}
          </Btn>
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
