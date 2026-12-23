import type { Stage } from '../games/types';
import type { Arena } from '../scene/arena';
import type { StickerSpam } from '../stickers/spam';
import { mySeat, sendSticker } from './session';
import { settings } from './settings';

/** The objects behind the table, filled in by main.tsx. The stage belongs to whichever game is running. */
export const live: { arena: Arena | null; spam: StickerSpam | null; stage: Stage | null } = { arena: null, spam: null, stage: null };

/** Own stickers fly at once; the host relays them to everybody else. */
export function throwSticker(slot: number): void {
  const me = mySeat();
  if (me < 0 || !live.stage || !live.spam || !settings.value.spam) return;
  live.spam.throw(slot, live.stage.seatPx(me), me);
  sendSticker(slot);
}
