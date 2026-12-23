/** Stickers that players upload themselves. Pure logic: the same rules hold on every screen and on the host. */

export const CUSTOM_LIMIT = 16;
/** Longest accepted data URL: about 25 KB of picture. */
export const MAX_STICKER = 34_000;
const PICTURE = /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/;

export interface CustomSticker {
  id: string;
  name: string;
  /** 128px WebP (PNG where the browser cannot write WebP) as a data URL. */
  data: string;
}

/** 53-bit content hash (cyrb53). The same picture has the same id for everybody, so nobody receives it twice. */
export function stickerId(data: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < data.length; i++) {
    const ch = data.charCodeAt(i);
    a = Math.imul(a ^ ch, 2654435761);
    b = Math.imul(b ^ ch, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `~${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0')}`;
}

export const isCustomId = (id: unknown): id is string => typeof id === 'string' && /^~[0-9a-z]{11}$/.test(id);

/** The id has to belong to the picture, so nobody can replace somebody else's sticker. */
export const isSticker = (id: unknown, data: unknown): boolean => typeof data === 'string' && data.length <= MAX_STICKER && PICTURE.test(data) && stickerId(data) === id;

/** Pictures received in this session, by id. */
export class StickerCache {
  private readonly items = new Map<string, string>();
  constructor(private readonly limit: number) {}

  add(id: string, data: string): boolean {
    if (this.items.has(id)) return this.items.get(id) === data;
    if (this.items.size >= this.limit || !isSticker(id, data)) return false;
    this.items.set(id, data);
    return true;
  }
  get(id: string): string | undefined {
    return this.items.get(id);
  }
  clear(): void {
    this.items.clear();
  }
}

/** A Bluemoji slot number, or the id of a custom sticker. */
export type StickerRef = number | string;
export type StickerMessage = { t: 'art'; id: string; data: string } | { t: 'sticker'; s: StickerRef };

/** Decides what has to travel for a throw: the picture before its first use on a connection, then only the id. */
export class Courier {
  private readonly sent = new Set<string>();
  constructor(private readonly picture: (id: string) => string | undefined) {}

  pack(s: StickerRef): StickerMessage[] {
    if (typeof s === 'number' || this.sent.has(s)) return [{ t: 'sticker', s }];
    const data = this.picture(s);
    if (!data) return [];
    this.sent.add(s);
    return [{ t: 'art', id: s, data }, { t: 'sticker', s }];
  }
  /** The other side has forgotten everything: new room or new connection. */
  reset(): void {
    this.sent.clear();
  }
}
