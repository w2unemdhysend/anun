/** One emoji as described by public/bluemoji/manifest.json. */
export interface StickerSlot {
  id: string;
  /** Page name on bluemoji.io, also the file name without extension. */
  slug: string;
  title: string;
  hotkey: number | null;
  /** Expected file name inside public/bluemoji/. */
  file: string;
  /** Name of the original on bluemoji.io, e.g. 698e463cd3fd602b0854b2f3_108.png */
  source?: string;
}

export interface ResolvedSlot extends StickerSlot {
  /** File actually present in the folder at build time, or null to use the built-in drawing. */
  found: string | null;
}

export const IMAGE = /\.(png|webp|gif|jpe?g|avif)$/i;
const stem = (file: string): string => file.toLowerCase().replace(IMAGE, '');
const plain = (name: string): string =>
  name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const tail = (name: string): string | undefined => /(?:^|[_-])0*(\d{1,3})$/.exec(name)?.[1];

/**
 * Finds the slot a file belongs to. Accepts the name used in the folder, the slot id, and both kinds
 * of untouched bluemoji.io downloads: "fire-punch-blue.png" and "698e463cd3fd602b0854b2f3_108.png".
 */
export function matchSlot<T extends StickerSlot>(fileName: string, slots: readonly T[]): T | null {
  if (!IMAGE.test(fileName)) return null;
  const base = stem(fileName).replace(/\s*\(\d+\)$/, '');
  const name = plain(base).replace(/-(blue|violet|yellow|red|pink|teal|green|white|black)$/, '');
  const named = slots.find((s) => stem(s.file) === base || (s.source && stem(s.source) === base) || name === s.slug || name === s.id || name === plain(s.title));
  if (named) return named;
  // The number alone decides only when a single emoji carries it.
  const n = tail(base);
  const same = n ? slots.filter((s) => s.source && tail(stem(s.source)) === n) : [];
  return same.length === 1 ? same[0]! : null;
}
