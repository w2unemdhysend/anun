import { toBlob } from '../profile/blob';
import { ROOM_SEATS } from '../net/protocol';
import { CUSTOM_LIMIT, StickerCache, type CustomSticker, type StickerRef } from './custom';
import { slotIndex, stickers } from './pack';

/** Pictures of other players' stickers. Kept for the visit only and never written to disk. */
export const received = new StickerCache(ROOM_SEATS * CUSTOM_LIMIT);

/** Short addresses for data URLs, so flying pictures do not carry their whole contents around in the page. */
const urls = new Map<string, string>();
export function customUrl(id: string, data: string): string {
  let url = urls.get(id);
  if (!url) {
    url = URL.createObjectURL(toBlob(data));
    urls.set(id, url);
    // Decoded ahead of time: the first throw should not stutter.
    const img = new Image();
    img.src = url;
    void img.decode().catch(() => undefined);
  }
  return url;
}

/** Shown instead of a hidden or missing custom sticker. */
const NEUTRAL = 'thumbsup';
export const neutralUrl = (): string => stickers.value[Math.max(0, slotIndex(NEUTRAL))]!.url;

/** A pinned sticker as something that can be thrown and drawn, or null when it no longer exists. */
export function pinned(id: string | null, mine: readonly CustomSticker[]): { ref: StickerRef; url: string; own: CustomSticker | null } | null {
  if (!id) return null;
  const own = mine.find((s) => s.id === id);
  if (own) return { ref: own.id, url: customUrl(own.id, own.data), own };
  const slot = slotIndex(id);
  return slot < 0 ? null : { ref: slot, url: stickers.value[slot]!.url, own: null };
}
