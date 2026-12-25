import { signal } from '@preact/signals';
import { sfx } from '../audio/sfx';
import type { Demo } from '../games/anun/demo';
import type { Stage } from '../games/types';
import type { Arena } from '../scene/arena';
import { Cooldown } from '../stickers/cooldown';
import type { StickerRef } from '../stickers/custom';
import { customUrl, neutralUrl, received } from '../stickers/gallery';
import { stickers } from '../stickers/pack';
import { note } from '../ui/fx';
import { credit, mine } from './profile';
import { mySeat, sendSticker } from './session';
import { settings } from './settings';
import { lobby } from './state';

/** The objects behind the table, filled in by main.tsx. The stage belongs to whichever game is running. */
export const live: { arena: Arena | null; stage: Stage | null; demo: Demo | null } = { arena: null, stage: null, demo: null };

const pace = new Cooldown();
/** The pause after the player's own last sticker, for the button and the drawer. `end` is in performance time. */
export const pause = signal<{ end: number; ms: number } | null>(null);
/** Counts the throws that came too early: the button shakes its head. */
export const tooSoon = signal(0);
let pauseEnd: ReturnType<typeof setTimeout> | undefined;
/** How many the player has stuck in this room. */
let stuck = { room: '', n: 0 };

/** Puts a sticker on the table for a seat. Where the table has no place left, it shows for a moment next to the portrait. */
export function showOn(seat: number, url: string): void {
  const { arena, stage } = live;
  if (!arena || !stage) return;
  const from = stage.seatPx(seat);
  const pan = (from.x / innerWidth) * 2 - 1;
  const who = { seat, url, onLand: () => sfx.pat(pan), onLeave: () => sfx.peel(pan) };
  if (arena.stick(who, from, (lying) => stage.room(seat, lying), stage.bare)) sfx.whoosh(pan);
  else {
    note(url, from);
    sfx.pat(pan);
  }
}

/** Own stickers fly at once; the host relays them to everybody else. False when it is too early for the next one. */
export function throwSticker(ref: StickerRef | undefined): boolean {
  const me = mySeat();
  if (ref === undefined || me < 0 || !live.stage || !settings.value.spam) return false;
  const own = typeof ref === 'string' ? mine.value.find((s) => s.id === ref) : undefined;
  const url = own ? customUrl(own.id, own.data) : stickers.value[ref as number]?.url;
  if (!url) return false;
  const now = performance.now();
  if (!pace.take(now)) {
    tooSoon.value++;
    return false;
  }
  pause.value = { end: now + pace.wait, ms: pace.wait };
  clearTimeout(pauseEnd);
  pauseEnd = setTimeout(() => (pause.value = null), pace.wait);
  showOn(me, url);
  sendSticker(ref);
  const room = lobby.peek()?.code ?? '';
  stuck = { room, n: stuck.room === room ? stuck.n + 1 : 1 };
  credit({ add: { stickers: 1 }, peak: { combo: stuck.n } });
  return true;
}

/** Somebody else's sticker. Uploaded ones can be hidden, and an unknown one is never guessed at. */
export function showSticker(seat: number, ref: StickerRef): void {
  if (!settings.value.spam) return;
  const data = typeof ref === 'string' ? received.get(ref) : undefined;
  const url = typeof ref === 'number' ? stickers.value[ref]?.url : settings.value.hideCustom || !data ? neutralUrl() : customUrl(ref, data);
  if (url) showOn(seat, url);
}
