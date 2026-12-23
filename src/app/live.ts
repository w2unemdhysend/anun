import { signal } from '@preact/signals';
import type { Demo } from '../games/anun/demo';
import type { Stage } from '../games/types';
import type { Arena } from '../scene/arena';
import type { StickerRef } from '../stickers/custom';
import { customUrl, neutralUrl, received } from '../stickers/gallery';
import { stickers } from '../stickers/pack';
import type { StickerSpam } from '../stickers/spam';
import { credit, mine } from './profile';
import { mySeat, sendSticker } from './session';
import { settings } from './settings';

/** The objects behind the table, filled in by main.tsx. The stage belongs to whichever game is running. */
export const live: { arena: Arena | null; spam: StickerSpam | null; stage: Stage | null; demo: Demo | null } = { arena: null, spam: null, stage: null, demo: null };

/** Throws closer together than this belong to one burst. */
const BURST = 900;
/** How many of the player's own stickers are in the running burst. It shows on the sticker button. */
export const burst = signal(0);
let burstEnd: ReturnType<typeof setTimeout> | undefined;

/** Own stickers fly at once; the host relays them to everybody else. */
export function throwSticker(ref: StickerRef | undefined): void {
  const me = mySeat();
  if (ref === undefined || me < 0 || !live.stage || !live.spam || !settings.value.spam) return;
  const own = typeof ref === 'string' ? mine.value.find((s) => s.id === ref) : undefined;
  const url = own ? customUrl(own.id, own.data) : stickers.value[ref as number]?.url;
  if (!url) return;
  live.spam.throw(url, live.stage.seatPx(me), me);
  sendSticker(ref);
  clearTimeout(burstEnd);
  burstEnd = setTimeout(() => (burst.value = 0), BURST);
  burst.value++;
  credit({ add: { stickers: 1 }, peak: { combo: burst.peek() } });
}

/** Somebody else's sticker. Uploaded ones can be hidden, and an unknown one is never guessed at. */
export function showSticker(seat: number, ref: StickerRef): void {
  if (!live.stage || !live.spam || !settings.value.spam) return;
  const data = typeof ref === 'string' ? received.get(ref) : undefined;
  const url = typeof ref === 'number' ? stickers.value[ref]?.url : settings.value.hideCustom || !data ? neutralUrl() : customUrl(ref, data);
  if (url) live.spam.throw(url, live.stage.seatPx(seat), seat);
}
