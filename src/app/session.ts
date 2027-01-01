import { effect, signal } from '@preact/signals';
import { CORES, isGameId } from '../games/cores';
import type { BotLevel, GameMessage } from '../games/types';
import { SessionIdentity } from '../network/resilience/sessionIdentity';
import { inviteUrl, NetError, newRoomCode, type NetworkAdapter } from '../net/adapter';
import { forgetHost, HostGame, savedHost, type Snapshot } from '../net/host';
import type { NightView } from '../net/night';
import { signalOf } from '../net/quality';
import { wireBack, type Profile, type ToGuest, type ToHost } from '../net/protocol';
import { Room } from '../net/room';
import { Courier, type StickerRef } from '../stickers/custom';
import { received } from '../stickers/gallery';
import { copyText } from './clipboard';
import { files } from './files';
import { go, tube } from './nav';
import { isCover } from '../profile/bundle';
import { mine as myStickers, ownBack, outfit, picture, rank, tellHost } from './profile';
import { landing } from './route';
import { calm, patch, playerToken, settings, t } from './settings';
import * as S from './state';
import { textStore } from './storage';

/** Set by the table once it exists. */
export const table = {
  onGame: (_game: string, _: GameMessage): void => {},
  onSticker: (_seat: number, _s: StickerRef): void => {},
  onLeave: (): void => {},
};

const ROOM_KEY = 'adun.room';

let send: ((m: ToHost) => void) | null = null;
/** The open room this tab is in, as a guest or as its host. A table on this device only has none. */
let room: Room | null = null;
/** The table, while it is in this browser. In an open room that can change in the middle of a match. */
export const host = signal<HostGame | null>(null);
/** The seat of whoever hosted the room when it was last heard of. */
let chief = '';
/** Who this tab is in the rooms it plays in. */
const identity = new SessionIdentity({ tab: textStore('sessionStorage'), browser: textStore('localStorage'), now: Date.now, newId: () => crypto.randomUUID() });
const PAGE_LOCK = 'adun.page.';
let present: Promise<unknown> | null = null;
/** Frees players whose tab was killed without a goodbye. A page holds a lock for as long as it lives, and no longer. */
async function rollCall(): Promise<void> {
  try {
    present ??= new Promise<void>((held) => void navigator.locks.request(PAGE_LOCK + identity.page, () => (held(), new Promise(() => {}))));
    await present;
    const { held = [] } = await navigator.locks.query();
    identity.sweep(new Set(held.flatMap((l) => (l.name?.startsWith(PAGE_LOCK) ? [l.name.slice(PAGE_LOCK.length)] : []))));
  } catch {
    // No locks in this browser: such a player is free again after a minute and a half.
  }
}
/** Sends the picture of an own sticker before its first throw, and only its id after that. */
const courier = new Courier((id) => myStickers.peek().find((s) => s.id === id)?.data);
files.ask = (id) => send?.({ t: 'want', id });
/** Bumped on every leave so that late async work from an old room is ignored. */
let epoch = 0;

async function adapter(): Promise<NetworkAdapter> {
  if (new URLSearchParams(location.search).get('net') === 'local') return (await import('../net/broadcast')).broadcastAdapter;
  const [{ peerJsAdapter }, { relayAdapter }, { withFallback }] = await Promise.all([
    import('../net/peerjs'),
    import('../net/relay'),
    import('../net/fallback'),
  ]);
  const both = withFallback(peerJsAdapter, relayAdapter);
  return {
    ...both,
    join: async (code) => {
      const link = await both.join(code);
      S.way.value = link.relayed ? 'relayed' : 'direct';
      return link;
    },
  };
}

/** Brings the Wi-Fi sign up to date. */
function look(): void {
  const c = S.connecting.value;
  const role = host.value ? (S.lobby.value?.open ? 'host' : 'none') : c?.kind === 'creating' ? 'host' : room || c ? 'guest' : 'none';
  const health = room?.health() ?? null;
  S.wifi.value = signalOf({ role, online: S.internet.value, joining: c !== null }, health);
  S.ping.value = role === 'guest' ? (health?.rttMs ?? null) : null;
}
for (const type of ['online', 'offline'] as const)
  window.addEventListener(type, () => {
    S.internet.value = navigator.onLine;
    room?.nudge();
  });
document.addEventListener('visibilitychange', () => document.hidden || room?.nudge());
effect(look);

const profile = (): Profile => {
  const s = settings.value;
  const { frame, title, medal, back, skin, call, shout, forge } = outfit.value;
  const avatar = s.avatar === 'img' ? (picture.value ?? 'p0') : s.avatar;
  return { name: s.name.trim() || t.value.menu.defaultName, avatar, back: wireBack(back), style: { back, skin, call, shout, forge }, frame, title, medal, level: rank.value.level, ...(ownBack.value && { cover: ownBack.value }) };
};

/** The address this page should have. The browser's Back button can bring up an older one for a moment. */
export const here = { url: globalThis.location?.href ?? '' };
function setUrl(code: string | null): void {
  const url = new URL(here.url);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  here.url = url.href;
  history.replaceState(history.state, '', url);
}

const problemOf = (e: unknown): S.Problem => (e instanceof NetError ? e.code : 'network');

/* ------------------------------------------------------------ entering */

const setup = () => ({ game: settings.peek().game, rules: settings.peek().gameRules });

/** A table on this device only. */
function startSolo(saved: Snapshot | null): void {
  courier.reset();
  const game = new HostGame('', null, setup(), saved);
  game.lang = () => settings.peek().lang;
  game.files = (id) => files.here(id);
  host.value = game;
  send = game.attachLocal(playerToken(), profile(), receive);
}

/** This tab's place in an open room. Room knows whether it is a guest there or the host. */
function openRoom(code: string): Room {
  // A host who has left may still be handing the table over. That is no longer this tab's business.
  const here = (): boolean => room === r;
  const r: Room = new Room(code, {
    net: adapter,
    who: () => {
      const { playerId, sessionToken } = identity.in(code);
      return { token: sessionToken, player: playerId };
    },
    profile,
    setup,
    lang: () => settings.peek().lang,
    greet: () => {
      courier.reset();
      // After a reload a host finds the room in its own saved table, and a guest under this key.
      if (host.peek()) sessionStorage.removeItem(ROOM_KEY);
      else sessionStorage.setItem(ROOM_KEY, code);
    },
    receive: (m) => here() && receive(m),
    pictures: () => S.pictures.peek(),
    covers: () => S.covers.peek(),
    mine: () => identity.beat(),
    online: () => S.internet.peek(),
    hosting: (game) => {
      if (!here()) return;
      if (game) game.files = (id) => files.here(id);
      host.value = game;
    },
    waiting: (what) => here() && (S.connecting.value = { kind: what === 'election' ? 'choosing' : 'reconnecting', code }),
    over: (why) => {
      if (!here()) return;
      leave();
      S.wayBack.value = code;
      S.problem.value = why;
    },
    tick: look,
  });
  room = r;
  send = (m) => r.send(m);
  return r;
}

export async function createRoom(): Promise<void> {
  leave(true);
  const mine = epoch;
  S.connecting.value = { kind: 'creating', code: '' };
  try {
    const net = await adapter();
    await rollCall();
    for (let attempt = 0; ; attempt++) {
      const code = newRoomCode();
      try {
        const port = await net.host(code);
        if (mine !== epoch) return port.close();
        openRoom(code).host(port, null);
        setUrl(code);
        break;
      } catch (e) {
        if (attempt >= 3 || problemOf(e) !== 'taken') throw e;
      }
    }
  } catch (e) {
    if (mine === epoch) S.problem.value = problemOf(e);
  } finally {
    if (mine === epoch) S.connecting.value = null;
  }
}

/** A table on this device only. The same opponents come back next time. */
export function playSolo(): void {
  leave(true);
  startSolo(null);
  const { bots, botLevel, game } = settings.value;
  if (CORES[game].seating) {
    // Guessing is the heart of it, so that is where a player starts. Every place can be swapped in the lobby.
    takePlace('a0');
    host.value!.fillRoles(botLevel);
  } else for (let i = 0; i < bots; i++) host.value!.addBot(botLevel);
}

/** The number of bots and how well they play, for the whole table at once. */
export function setBots(n: number, level: BotLevel): void {
  const game = host.value;
  if (!game || !S.lobby.value) return;
  const bots = S.lobby.value.seats.filter((s) => s.bot);
  if (CORES[settings.value.game].seating) {
    for (const b of bots) game.setBot(b.id, level);
    return patch({ botLevel: level });
  }
  const { minPlayers, maxPlayers } = CORES[settings.value.game];
  const want = Math.max(minPlayers - 1, Math.min(maxPlayers - 1, n));
  for (const b of bots.slice(want)) game.kick(b.id);
  for (const b of bots.slice(0, want)) if (b.bot !== level) game.setBot(b.id, level);
  for (let i = bots.length; i < want; i++) game.addBot(level);
  patch({ bots: want, botLevel: level });
}

export async function joinRoom(code: string): Promise<void> {
  leave(true);
  const mine = epoch;
  S.connecting.value = { kind: 'joining', code };
  try {
    await rollCall();
    if (mine !== epoch) return;
    // From here on this tab is the player, also if another one was until now.
    identity.in(code);
    await openRoom(code).join();
    if (mine === epoch) setUrl(code);
  } catch (e) {
    if (mine === epoch) {
      leave(true);
      S.problem.value = problemOf(e);
    }
  }
}

/* ------------------------------------------------------------ messages */

/** The others have been told that this player still looks at the loading screen. */
let told = false;
effect(() => {
  if (S.loading.value || !told) return;
  told = false;
  send?.({ t: 'loading', on: false });
});

/** The host has closed the evening: everybody sees who has won it. The next match takes that window away. */
function evening(before: NightView | undefined, now: NightView | undefined): void {
  if (now?.done && before && !before.done) S.modal.value = 'night';
  else if (S.modal.peek() === 'night' && (!now || (before?.fresh && !now.fresh))) S.modal.value = null;
}

function receive(m: ToGuest): void {
  switch (m.t) {
    case 'welcome':
      S.myId.value = m.id;
      S.connecting.value = null;
      if ((told = S.loading.peek())) send?.({ t: 'loading', on: true });
      look();
      break;
    case 'lobby': {
      const boss = m.lobby.seats.find((s) => s.host);
      if (boss && chief && boss.id !== chief) tellHost(boss.id === S.myId.peek() ? null : boss.name);
      chief = boss?.id ?? chief;
      // Straight from one game to another: the old table is cleared before anybody looks for the new one on it.
      if (S.screen.value === 'game' && m.lobby.playing && S.lobby.peek()?.game !== m.lobby.game) table.onLeave();
      evening(S.lobby.peek()?.night, m.lobby.night);
      S.lobby.value = m.lobby;
      // The room's cartridge is the one that is in: leaving the room leads to that game's own menu.
      if (isGameId(m.lobby.game) && m.lobby.game !== settings.peek().game) patch({ game: m.lobby.game });
      if (!m.lobby.playing) {
        if (S.screen.value === 'game') table.onLeave();
        S.holding.value = false;
        go('lobby');
      }
      break;
    }
    case 'avatar':
      S.pictures.value = { ...S.pictures.value, [m.id]: m.data };
      break;
    case 'cover':
      if (isCover(m.data)) S.covers.value = { ...S.covers.value, [m.id]: m.data };
      break;
    case 'game':
      go('game');
      S.holding.value = m.still === true;
      table.onGame(m.game, { ...m, at: performance.now() });
      break;
    case 'file':
      files.take(m);
      break;
    case 'art':
      received.add(m.id, m.data);
      break;
    case 'sticker':
      table.onSticker(m.seat, m.s);
      break;
    case 'reject':
      S.toast.value = { key: m.error, at: performance.now() };
      break;
    case 'refused': {
      const code = S.lobby.value?.code ?? '';
      leave();
      S.wayBack.value = code;
      S.problem.value = m.reason;
      break;
    }
    case 'bye':
      leave();
      S.problem.value = 'hostLeft';
      break;
  }
}

/* ------------------------------------------------------------ leaving and resuming */

export function leave(silent = false): void {
  epoch++;
  const [left, game] = [room, host.peek()];
  room = null;
  host.value = null;
  send = null;
  chief = '';
  // A host in an open room first hands the table to somebody else. That goes on in the background.
  if (left) left.leave();
  else game?.close();
  sessionStorage.removeItem(ROOM_KEY);
  if (S.screen.value === 'game') table.onLeave();
  S.lobby.value = null;
  S.pictures.value = S.covers.value = {};
  received.clear();
  files.clear();
  S.connecting.value = null;
  S.holding.value = false;
  S.modal.value = null;
  if (S.screen.value === 'lobby' || S.screen.value === 'game') go('menu');
  if (!silent) setUrl(null);
  look();
}

/** Picks up where a reload left off, follows an invite, or stays on the shelf. */
export async function boot(): Promise<void> {
  const saved = savedHost();
  const to = landing(location.search, { hosted: saved, room: sessionStorage.getItem(ROOM_KEY), named: !!settings.peek().name.trim() });
  if (to.kind !== 'host') forgetHost();
  if (to.kind === 'hub') return;
  const { code } = to;
  if (to.kind === 'vatra') {
    // VATRA has rooms of its own. It finds the code here and joins by itself.
    S.invitedTo.value = code;
    S.screen.value = 'vatra';
    if (!S.loading.peek()) tube.on(calm.peek());
    return;
  }
  // Whoever comes for a room does not have to find it on the shelf first.
  S.screen.value = 'menu';
  if (to.kind === 'back') {
    await rollCall();
    return openRoom(code).comeBack();
  }
  if (to.kind === 'join' || to.kind === 'ask') {
    S.invitedTo.value = code;
    // Here a newcomer is asked for a name, and if the room does not answer, the code is ready for another try.
    S.screen.value = 'online';
    // The loading screen has a way through the television of its own.
    if (!S.loading.peek()) tube.on(calm.peek());
    return to.kind === 'join' ? joinRoom(code) : undefined;
  }
  if (!code || !saved) return startSolo(saved);
  const mine = epoch;
  S.connecting.value = { kind: 'reconnecting', code };
  await rollCall();
  if (mine !== epoch) return;
  // Somebody else may lead the room by now. Then this player hears who it is.
  chief = saved.seats.find((s) => s.host)?.id ?? '';
  if ((await openRoom(code).resume(saved)) || mine !== epoch) return;
  leave(true);
  S.problem.value = 'network';
}

window.addEventListener('pagehide', () => {
  if (room) room.suspend();
  else host.peek()?.suspend();
  // A new tab may be this player right away.
  identity.release();
});

/* ------------------------------------------------------------ commands */

export const act = (action: unknown): void => (room ? room.act(action) : send?.({ t: 'act', action }));
export function sendSticker(s: StickerRef): void {
  if (send) for (const m of courier.pack(s)) send(m);
}
/** Suggests a game to the host, or takes the suggestion back. */
export const vote = (game: string | null): void => send?.({ t: 'vote', game });
/** Tells the others whether this player's turns play themselves. */
export const tellAuto = (on: boolean): void => send?.({ t: 'auto', on });
/** Picks a place on a team in the lobby, or gives it up with null. */
export const takePlace = (role: string | null): void => send?.({ t: 'role', role });
export const mySeat = (): number => S.lobby.value?.seats.findIndex((s) => s.id === S.myId.value) ?? -1;

export function selectGame(id: string): void {
  host.value?.selectGame(id);
}

/** Changes the rules of the game on the table and remembers them for next time. */
export function setRules(p: object): void {
  const game = host.value;
  if (!game || !S.lobby.value) return;
  const rules = game.setRules(p);
  // On this device every place nobody took belongs to a bot.
  if (!S.lobby.value.open) game.fillRoles(settings.value.botLevel);
  patch({ gameRules: { ...settings.value.gameRules, [S.lobby.value.game]: rules } });
}

export const copyInvite = (): Promise<boolean> => copyText(inviteUrl(S.lobby.value?.code ?? ''));

// Profile edits reach the table straight away.
let lastProfile = '';
effect(() => {
  const p = profile();
  const key = JSON.stringify(p);
  if (key === lastProfile) return;
  lastProfile = key;
  send?.({ t: 'profile', profile: p });
});
