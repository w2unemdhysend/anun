import { isFile } from '../../net/files';
import type { OwnTemplate } from './meme';
import { cleanPack, freshId, MAX_ITEMS, type OwnPack } from './own';

/** A pack as one file that a friend can open. It holds JSON: what the pack says, and its pictures by name. */

const KIND = 'adun-memes';
/** In packs from before 2027. */
const FORMER = 'anun-memes';
const VERSION = 1;
export const SUFFIX = '.adunmemes';
/** Every ending a pack may have: the second one is from before 2027. */
export const ENDINGS = [SUFFIX, '.anunmemes'] as const;
/** A full pack of the largest pictures. Nothing longer is read. */
export const MAX_PACK_FILE = 19_000_000;
/** No sheet of ours is larger. A small file can hold a picture that fills the memory of a phone. */
const MAX_SIDE = 4096;

/** foreign: not a pack. newer: made by a later version. empty: nothing in it can be used. large: longer than any pack. */
export const PACK_FAULTS = ['foreign', 'newer', 'empty', 'large'] as const;
export type PackFault = (typeof PACK_FAULTS)[number];

export function writePack(pack: OwnPack, pictures: ReadonlyMap<string, string>): string {
  const items = pack.items.filter((t) => pictures.has(t.id));
  return JSON.stringify({ kind: KIND, v: VERSION, pack: { name: pack.name, items }, pictures: Object.fromEntries(items.map((t) => [t.id, pictures.get(t.id)!])) });
}

/** What is not allowed in the name of a file somewhere becomes a space. */
export const fileName = (name: string): string => `${name.replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '') || 'memes'}${SUFFIX}`;

/** How large a picture says it is, without unpacking it. null for anything that is no picture. */
export function sizeOf(data: string): { w: number; h: number } | null {
  let b: string;
  try {
    b = atob(data.slice(data.indexOf(',') + 1));
  } catch {
    return null;
  }
  const at = (i: number): number => b.charCodeAt(i);
  const big = (i: number, n: number): number => [...Array(n).keys()].reduce((v, k) => v * 256 + at(i + k), 0);
  const little = (i: number, n: number): number => [...Array(n).keys()].reduce((v, k) => v + at(i + k) * 256 ** k, 0);
  const size = (w: number, h: number): { w: number; h: number } | null => (w > 0 && h > 0 ? { w, h } : null);
  if (b.startsWith('\x89PNG') && b.slice(12, 16) === 'IHDR') return size(big(16, 4), big(20, 4));
  if (b.startsWith('RIFF') && b.slice(8, 12) === 'WEBP') {
    const kind = b.slice(12, 16);
    if (kind === 'VP8X') return size(little(24, 3) + 1, little(27, 3) + 1);
    if (kind === 'VP8 ' && b.slice(23, 26) === '\x9d\x01\x2a') return size(little(26, 2) & 0x3fff, little(28, 2) & 0x3fff);
    if (kind === 'VP8L' && at(20) === 0x2f) {
      const bits = little(21, 4);
      return size((bits % 0x4000) + 1, (Math.floor(bits / 0x4000) % 0x4000) + 1);
    }
  }
  if (b.startsWith('\xff\xd8')) {
    for (let i = 2; i + 9 < b.length && at(i) === 0xff; i += 2 + big(i + 2, 2)) {
      const mark = at(i + 1);
      // All the ways a picture can begin: C0 to CF without the tables among them.
      if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return size(big(i + 7, 2), big(i + 5, 2));
    }
  }
  return null;
}

/** A picture that may be kept and shown: it belongs to its name, and it is not larger than ours are. */
function isSafe(id: string, data: unknown): data is string {
  if (!isFile(id, data)) return false;
  const size = sizeOf(data);
  return !!size && Math.max(size.w, size.h) <= MAX_SIDE;
}

/** Files come from anywhere: only what is known and within limits gets through. The pack is a new one here and replaces none. */
export function readPack(text: string): { pack: OwnPack; pictures: Map<string, string>; lost: number } | { fault: PackFault } {
  if (text.length > MAX_PACK_FILE) return { fault: 'large' };
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { fault: 'foreign' };
  }
  if (!raw || typeof raw !== 'object' || (raw.kind !== KIND && raw.kind !== FORMER) || typeof raw.v !== 'number') return { fault: 'foreign' };
  if (raw.v > VERSION) return { fault: 'newer' };
  const body = (raw.pack && typeof raw.pack === 'object' ? raw.pack : {}) as Record<string, unknown>;
  const pack = cleanPack({ id: freshId(), name: body.name, items: body.items });
  if (!pack) return { fault: 'empty' };
  const store = new Map(Object.entries(raw.pictures && typeof raw.pictures === 'object' ? raw.pictures : {}));
  const pictures = new Map<string, string>();
  const items: OwnTemplate[] = [];
  for (const t of pack.items) {
    const data = store.get(t.id);
    if (!isSafe(t.id, data)) continue;
    pictures.set(t.id, data);
    items.push(t);
  }
  const all = Array.isArray(body.items) ? Math.min(MAX_ITEMS, body.items.length) : 0;
  return items.length ? { pack: { ...pack, items }, pictures, lost: all - items.length } : { fault: 'empty' };
}
