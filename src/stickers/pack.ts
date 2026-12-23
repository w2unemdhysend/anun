import { signal } from '@preact/signals';
import manifest from 'virtual:bluemoji';
import { idbShelf } from '../app/idb';
import { fallbackUrl } from './fallback';
import { matchSlot, type ResolvedSlot } from './match';

/** Where the picture in a slot comes from: the user's browser, the deployed folder, or built in. */
export type StickerSource = 'custom' | 'pack' | 'builtin';

export interface Sticker extends ResolvedSlot {
  url: string;
  source: StickerSource;
}

/** One record per slot the player has replaced. */
const files = idbShelf('anun-bluemoji');
const MAX_FILE = 6 * 1024 * 1024;

function base(slot: ResolvedSlot): Sticker {
  return slot.found
    ? { ...slot, url: `${import.meta.env.BASE_URL}bluemoji/${encodeURIComponent(slot.found)}`, source: 'pack' }
    : { ...slot, url: fallbackUrl(slot.id), source: 'builtin' };
}

export const stickers = signal<Sticker[]>(manifest.map(base));
export const slotIndex = (id: string): number => manifest.findIndex((s) => s.id === id);

const show = (id: string, blob: Blob): void => {
  stickers.value = stickers.value.map((s) => {
    if (s.id !== id) return s;
    if (s.source === 'custom') URL.revokeObjectURL(s.url);
    return { ...s, url: URL.createObjectURL(blob), source: 'custom' };
  });
};

export async function loadCustomStickers(): Promise<void> {
  try {
    for (const key of await files.keys()) {
      const blob = (await files.get(key)) as Blob | undefined;
      if (blob && slotIndex(key) >= 0) show(key, blob);
    }
  } catch {
    // Storage blocked: the built-in or deployed pack is used.
  }
}

/** Decodes the file first, so a broken or mislabelled image never reaches a slot. */
async function usable(file: File): Promise<boolean> {
  if (!/^image\/(png|webp|gif|jpeg|avif)$/.test(file.type) || file.size > MAX_FILE) return false;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img.naturalWidth > 0;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function setSticker(id: string, file: File): Promise<boolean> {
  if (!(await usable(file))) return false;
  show(id, file);
  await files.put(id, file).catch(() => undefined);
  return true;
}

/** Sorts a pile of dropped files into slots by name or bluemoji.io number. */
export async function importFiles(pile: File[]): Promise<{ done: number; unmatched: string[] }> {
  let done = 0;
  const unmatched: string[] = [];
  for (const file of pile) {
    const slot = matchSlot(file.name, manifest);
    if (slot && (await setSticker(slot.id, file))) done++;
    else unmatched.push(file.name);
  }
  return { done, unmatched };
}

export async function resetSticker(id: string): Promise<void> {
  const slot = manifest.find((s) => s.id === id);
  if (!slot) return;
  stickers.value = stickers.value.map((s) => {
    if (s.id !== id) return s;
    if (s.source === 'custom') URL.revokeObjectURL(s.url);
    return base(slot);
  });
  await files.delete(id).catch(() => undefined);
}

export const resetAll = async (): Promise<void> => {
  for (const s of stickers.value) if (s.source === 'custom') await resetSticker(s.id);
};
