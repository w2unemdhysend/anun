import { effect } from '@preact/signals';
import { CORES, isGameId } from '../games/cores';
import type { BotLevel, GameMessage } from '../games/types';
import { inviteUrl, NetError, newRoomCode, type Link, type NetworkAdapter } from '../net/adapter';
import { forgetHost, HostGame, savedHost } from '../net/host';
import { Meter, signalOf } from '../net/quality';
import { PROTOCOL, wireBack, type Profile, type ToGuest, type ToHost } from '../net/protocol';
import { Courier, type StickerRef } from '../stickers/custom';
import { received } from '../stickers/gallery';
import { go, tube } from './nav';
import { mine as myStickers, outfit, picture, rank } from './profile';
import { landing } from './route';
import { calm, patch, playerToken, settings, t } from './settings';
import * as S from './state';

/** Set by the table once it exists. */
export const table = {
  onGame: (_game: string, _: GameMessage): void => {},
  onSticker: (_seat: number, _s: StickerRef): void => {},
  onLeave: (): void => {},
};

const ROOM_KEY = 'anun.room';
const RETRIES = 14;

let send: ((m: ToHost) => void) | null = null;
let link: Link | null = null;
export let host: HostGame | null = null;
let heartbeat: ReturnType<typeof setInterval> | undefined;
let lastPong = 0;
let meter = new Meter();
let watch: ReturnType<typeof setInterval> | undefined;
/** Sends the picture of an own sticker before its first throw, and only its id after that. */
const courier = new Courier((id) => myStickers.peek().find((s) => s.id === id)?.data);
/** Bumped on every leave so that late async work from an old room is ignored. */
let epoch = 0;

async function adapter(): Promise<NetworkAdapter> {
  if (new URLSearchParams(location.search).get('net') === 'local') return (await import('../net/broadcast')).broadcastAdapter;
  const [{ peerJsAdapter }, { relayAdapter }, { withFallback }] = await Promise.all([
    import('../net/peerjs'),
    import('../net/relay'),
    import('../net/fallback'),
  ]);
  return withFallback(peerJsAdapter, relayAdapter);
}

/** Brings the Wi-Fi sign up to date. */
function look(): void {
  const c = S.connecting.value;
  const role = host ? (S.lobby.value?.open ? 'host' : 'none') : c?.kind === 'creating' ? 'host' : link || c ? 'guest' : 'none';
  S.wifi.value = signalOf({ role, online: S.internet.value, joining: c !== null }, meter, Date.now());
  S.ping.value = role === 'guest' && meter.rtt !== null ? Math.round(meter.rtt) : null;
}
for (const type of ['online', 'offline'] as const) window.addEventListener(type, () => (S.internet.value = navigator.onLine));
effect(look);

function askPing(l: Link): void {
  meter.sent(Date.now());
  l.send({ t: 'ping' } satisfies ToHost);
}

const profile = (): Profile => {
  const s = settings.value;
  const { frame, title, medal, back, call } = outfit.value;
  const avatar = s.avatar === 'img' ? (picture.value ?? 'p0') : s.avatar;
  return { name: s.name.trim() || t.value.menu.defaultName, avatar, back: wireBack(back), style: { back, call }, frame, title, medal, level: rank.value.level };
};

function setUrl(code: string | null): void {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

const problemOf = (e: unknown): S.Problem => (e instanceof NetError ? e.code : 'network');

/* ------------------------------------------------------------ entering */

function startHost(code: string, port: ConstructorParameters<typeof HostGame>[1], restore: ReturnType<typeof savedHost>): void {
  courier.reset();
  host = new HostGame(code, port, { game: settings.value.game, rules: settings.value.gameRules }, restore);
  host.lang = () => settings.peek().lang;
  send = host.attachLocal(playerToken(), profile(), receive);
}

export async function createRoom(): Promise<void> {
  leave(true);
  const mine = epoch;
  S.connecting.value = { kind: 'creating', code: '' };
  try {
    const net = await adapter();
    for (let attempt = 0; ; attempt++) {
      const code = newRoomCode();
      try {
        const port = await net.host(code);
        if (mine !== epoch) return port.close();
        startHost(code, port, null);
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
  startHost('', null, null);
  const { bots, botLevel, game } = settings.value;
  if (CORES[game].seating) {
    // Guessing is the heart of it, so that is where a player starts. Every place can be swapped in the lobby.
    takePlace('a0');
    host!.fillRoles(botLevel);
  } else for (let i = 0; i < bots; i++) host!.addBot(botLevel);
}

/** The number of bots and how well they play, for the whole table at once. */
export function setBots(n: number, level: BotLevel): void {
  if (!host || !S.lobby.value) return;
  const bots = S.lobby.value.seats.filter((s) => s.bot);
  if (CORES[settings.value.game].seating) {
    for (const b of bots) host.setBot(b.id, level);
    return patch({ botLevel: level });
  }
  const { minPlayers, maxPlayers } = CORES[settings.value.game];
  const want = Math.max(minPlayers - 1, Math.min(maxPlayers - 1, n));
  for (const b of bots.slice(want)) host.kick(b.id);
  for (const b of bots.slice(0, want)) if (b.bot !== level) host.setBot(b.id, level);
  for (let i = bots.length; i < want; i++) host.addBot(level);
  patch({ bots: want, botLevel: level });
}

export async function joinRoom(code: string): Promise<void> {
  leave(true);
  const mine = epoch;
  S.connecting.value = { kind: 'joining', code };
  try {
    const l = await (await adapter()).join(code);
    if (mine !== epoch) return l.close();
    bind(l, code);
    setUrl(code);
  } catch (e) {
    if (mine === epoch) {
      S.connecting.value = null;
      S.problem.value = problemOf(e);
    }
  }
}

function bind(l: Link, code: string): void {
  link = l;
  courier.reset();
  const mine = epoch;
  l.onData((d) => link === l && receive(d as ToGuest));
  l.onClose(() => link === l && mine === epoch && void reconnect(code));
  send = (m) => l.send(m);
  l.send({ t: 'hello', v: PROTOCOL, token: playerToken(), profile: profile() } satisfies ToHost);
  sessionStorage.setItem(ROOM_KEY, code);
  lastPong = Date.now();
  meter = new Meter();
  askPing(l);
  clearInterval(watch);
  watch = setInterval(look, 1000);
  clearInterval(heartbeat);
  heartbeat = setInterval(() => {
    if (link !== l) return;
    // Data channels can die without a close event: silence counts as a drop.
    if (Date.now() - lastPong > 13000) l.close();
    else askPing(l);
  }, 4000);
}

async function reconnect(code: string): Promise<void> {
  const mine = epoch;
  link = null;
  send = null;
  clearInterval(heartbeat);
  S.connecting.value = { kind: 'reconnecting', code };
  for (let i = 0; i < RETRIES; i++) {
    await new Promise((r) => setTimeout(r, i ? Math.min(5000, 700 + i * 600) : 50));
    if (mine !== epoch) return;
    try {
      const l = await (await adapter()).join(code);
      if (mine !== epoch) return l.close();
      bind(l, code);
      return;
    } catch {
      // Keep trying: the host may be reloading their page.
    }
  }
  if (mine !== epoch) return;
  leave();
  S.problem.value = 'lost';
}

/* ------------------------------------------------------------ messages */

function receive(m: ToGuest): void {
  switch (m.t) {
    case 'welcome':
      S.myId.value = m.id;
      S.connecting.value = null;
      break;
    case 'lobby':
      S.lobby.value = m.lobby;
      // The room's cartridge is the one that is in: leaving the room leads to that game's own menu.
      if (isGameId(m.lobby.game) && m.lobby.game !== settings.peek().game) patch({ game: m.lobby.game });
      if (!m.lobby.playing) {
        if (S.screen.value === 'game') table.onLeave();
        go('lobby');
      }
      break;
    case 'avatar':
      S.pictures.value = { ...S.pictures.value, [m.id]: m.data };
      break;
    case 'game':
      go('game');
      table.onGame(m.game, { ...m, at: performance.now() });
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
    case 'pong':
      lastPong = Date.now();
      meter.heard(lastPong);
      look();
      break;
    case 'refused':
      leave();
      S.problem.value = m.reason;
      break;
    case 'bye':
      leave();
      S.problem.value = 'hostLeft';
      break;
  }
}

/* ------------------------------------------------------------ leaving and resuming */

export function leave(silent = false): void {
  epoch++;
  clearInterval(heartbeat);
  clearInterval(watch);
  const leaving = host;
  host = null;
  if (leaving) leaving.close();
  else if (link) {
    link.send({ t: 'bye' } satisfies ToHost);
    const l = link;
    setTimeout(() => l.close(), 200);
  }
  link = null;
  send = null;
  sessionStorage.removeItem(ROOM_KEY);
  if (S.screen.value === 'game') table.onLeave();
  S.lobby.value = null;
  S.pictures.value = {};
  received.clear();
  S.connecting.value = null;
  S.modal.value = null;
  if (S.screen.value === 'lobby' || S.screen.value === 'game') go('menu');
  if (!silent) setUrl(null);
}

/** Picks up where a reload left off, follows an invite, or stays on the shelf. */
export async function boot(): Promise<void> {
  const saved = savedHost();
  const to = landing(location.search, { hosted: saved, room: sessionStorage.getItem(ROOM_KEY) });
  if (to.kind !== 'host') forgetHost();
  if (to.kind === 'hub') return;
  const { code } = to;
  // Whoever comes for a room does not have to find it on the shelf first.
  S.screen.value = 'menu';
  if (to.kind === 'back') return reconnect(code);
  if (to.kind === 'join') {
    S.invitedTo.value = code;
    // If the room does not answer, the code is ready for another try.
    S.screen.value = 'online';
    tube.on(calm.peek());
    return joinRoom(code);
  }
  if (!code) return startHost('', null, saved);
  const mine = epoch;
  S.connecting.value = { kind: 'reconnecting', code };
  for (let i = 0; i < 8; i++) {
    try {
      const port = await (await adapter()).host(code);
      if (mine !== epoch) return port.close();
      startHost(code, port, saved);
      return;
    } catch {
      // The broker frees the old id a few seconds after a reload.
      await new Promise((r) => setTimeout(r, 1500));
      if (mine !== epoch) return;
    }
  }
  S.connecting.value = null;
  S.problem.value = 'network';
}

window.addEventListener('pagehide', () => host?.suspend());

/* ------------------------------------------------------------ commands */

export const act = (action: unknown): void => send?.({ t: 'act', action });
export function sendSticker(s: StickerRef): void {
  if (send) for (const m of courier.pack(s)) send(m);
}
/** Suggests a game to the host, or takes the suggestion back. */
export const vote = (game: string | null): void => send?.({ t: 'vote', game });
/** Picks a place on a team in the lobby, or gives it up with null. */
export const takePlace = (role: string | null): void => send?.({ t: 'role', role });
export const mySeat = (): number => S.lobby.value?.seats.findIndex((s) => s.id === S.myId.value) ?? -1;

export function selectGame(id: string): void {
  host?.selectGame(id);
}

/** Changes the rules of the game on the table and remembers them for next time. */
export function setRules(p: object): void {
  if (!host || !S.lobby.value) return;
  const rules = host.setRules(p);
  // On this device every place nobody took belongs to a bot.
  if (!S.lobby.value.open) host.fillRoles(settings.value.botLevel);
  patch({ gameRules: { ...settings.value.gameRules, [S.lobby.value.game]: rules } });
}

export async function copyInvite(): Promise<boolean> {
  const url = inviteUrl(S.lobby.value?.code ?? '');
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    // Clipboard API needs focus and HTTPS: fall back to a hidden field.
    const area = document.createElement('textarea');
    area.value = url;
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

// Profile edits reach the table straight away.
let lastProfile = '';
effect(() => {
  const p = profile();
  const key = JSON.stringify(p);
  if (key === lastProfile) return;
  lastProfile = key;
  send?.({ t: 'profile', profile: p });
});
