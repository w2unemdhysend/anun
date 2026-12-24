import { effect } from '@preact/signals';
import { gameOf } from '../games';
import * as perf from './perf';
import { shown } from './profile';
import { Diary, hide, reportOf } from './report';
import { calm, settings, theme } from './settings';
import * as S from './state';

/** Everything that has gone wrong on this page. It never leaves the browser, except in a report the player copies. */
export const diary = new Diary(() => performance.now());

export function watchTrouble(): void {
  // Capturing: a picture that is missing and a lost graphics chip do not bubble.
  window.addEventListener(
    'error',
    (e) => {
      const { target } = e;
      if (target instanceof HTMLElement) diary.note(`could not load ${(target as HTMLImageElement).src || (target as HTMLLinkElement).href || target.tagName}`);
      else diary.note(e.error ?? e.message);
    },
    true,
  );
  window.addEventListener('unhandledrejection', (e) => diary.note(e.reason));
  window.addEventListener('webglcontextlost', () => diary.note('the graphics chip gave up'), true);
  // Three reports broken shaders this way, and they break on other people's phones.
  const say = console.error;
  console.error = (...what: unknown[]) => {
    diary.note(...what);
    say.apply(console, what);
  };
  effect(() => {
    if (S.problem.value) diary.note(`connection: ${S.problem.value}`);
  });
  effect(() => {
    const kind = S.connecting.value?.kind;
    if (kind === 'reconnecting' || kind === 'choosing') diary.note(`connection: ${kind}`);
  });
}

export function report(): string {
  const { innerWidth: w, innerHeight: h, devicePixelRatio: dpr } = window;
  const chip = perf.chip();
  const { fps, stalls } = perf.lately();
  const { preset, dynamic } = settings.value.perf;
  const room = S.lobby.value;
  const mine = room?.seats.find((s) => s.id === S.myId.value);
  const bots = room?.seats.filter((s) => s.bot).length ?? 0;
  const { theme: arena, world } = shown.value;
  const net = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  const secrets = [room?.code, S.connecting.value?.code, S.invitedTo.value, S.wayBack.value, settings.value.name.trim(), ...(room?.seats.map((s) => s.name) ?? [])];
  const facts = {
    Version: __BUILD__,
    Time: `${new Date().toISOString().slice(0, 16)}Z, ${Math.round(performance.now() / 60_000)} min on the page`,
    Browser: navigator.userAgent,
    Language: `${settings.value.lang}, browser ${navigator.language}`,
    Window: `${w} × ${h} at ${Math.round(dpr * 100) / 100}, ${navigator.maxTouchPoints ? 'touch' : 'no touch'}, ${theme.value}`,
    Device: `${chip.mobile ? 'phone or tablet' : 'computer'}, ${chip.cores ?? '?'} cores, ${chip.memory ?? '?'} GB`,
    'Graphics chip': `${chip.gpu || 'unknown'}, textures up to ${chip.maxTexture}`,
    'Graphics level': `${perf.tier.value} (${preset}${dynamic ? ', dynamic' : ''}), ${Math.round(perf.share.value * 100)}% resolution${calm.value ? ', eye comfort' : ''}`,
    Speed: fps && `${fps} frames a second, ${stalls} long stops`,
    Showing: [S.screen.value, S.modal.value, S.studio.value && `studio ${S.studio.value}`].filter(Boolean).join(', '),
    Game: `${gameOf(room?.game ?? settings.value.game).id}, arena ${arena}, ${world}`,
    Rules: room && JSON.stringify(room.rules),
    Room: room && (room.open ? `${mine?.host ? 'host' : 'guest'}, ${room.seats.length - bots} people, ${bots} bots` : `on this device, ${bots} bots`),
    Connection: [navigator.onLine ? 'online' : 'offline', net, S.wifi.value && `signal ${S.wifi.value}`, S.ping.value && `${Math.round(S.ping.value)} ms`, S.way.value && `last joined ${S.way.value}`].filter(Boolean).join(', '),
  };
  return reportOf(facts, diary.lines().map((line) => hide(line, secrets)));
}
