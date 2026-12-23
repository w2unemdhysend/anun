import { useState } from 'preact/hooks';
import { copyInvite, host, leave, setRules } from '../app/session';
import { t } from '../app/settings';
import { lobby, modal, myId, pictures } from '../app/state';
import { gameOf } from '../games';
import type { BotLevel } from '../games/types';
import { ROOM_SEATS, type LobbySeat } from '../net/protocol';
import { Avatar, CardThumb, Logo } from './art';
import { Btn, LangSwitch, SoundButton } from './bits';
import { Icon } from './icons';
import { LookPanel } from './Look';
import { Shelf } from './Shelf';

const LEVELS: BotLevel[] = ['chill', 'smart', 'ruthless'];

const SeatTile = ({ seat, hosting }: { seat: LobbySeat; hosting: boolean }) => {
  const tr = t.value;
  const me = seat.id === myId.value;
  const level = seat.bot;
  return (
    <li class={`seat ${me ? 'me' : ''} ${seat.online ? '' : 'away'}`}>
      <button type="button" class="seat-face" disabled={!me} onClick={() => (modal.value = 'avatar')} aria-label={me ? tr.menu.avatar : seat.name}>
        <Avatar avatar={seat.avatar} picture={pictures.value[seat.id]} />
      </button>
      <div class="seat-info">
        <b>{seat.name}</b>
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
          <small>
            {seat.host && <Icon name="crown" size={15} />}
            {!seat.online ? tr.net.offline : seat.host ? tr.common.host : me ? tr.common.you : ''}
          </small>
        )}
      </div>
      <span class="seat-back">
        <CardThumb width={26} back={seat.back} />
      </span>
      {hosting && !me && (
        <button type="button" class="seat-kick" aria-label={`${tr.lobby.kick}: ${seat.name}`} title={tr.lobby.kick} onClick={() => host?.kick(seat.id)}>
          <Icon name="close" size={15} />
        </button>
      )}
    </li>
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
          <LangSwitch />
          <SoundButton />
          <Btn tone="ink" cls="square" icon="gear" label={tr.menu.settings} onClick={() => (modal.value = 'settings')} />
        </div>
      </header>

      <Shelf />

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
