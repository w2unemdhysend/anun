import { signal } from '@preact/signals';
import { workshop } from '../../../../app/state';
import { stickerId } from '../../../../stickers/custom';
import { takeFile, type Fault } from '../../intake';
import type { OwnTemplate, Slot } from '../../meme';
import { editPack, freshId, keepPicture, MAX_ITEMS, MAX_PACKS, ownPacks, pictureOf, savePack, type OwnPack } from '../../own';
import { ENDINGS, fileName, MAX_PACK_FILE, readPack, writePack, type PackFault } from '../../packfile';
import { ARRANGEMENTS } from './places';

/** Everything that comes into the packs and goes out of them. It goes on when the workshop is closed. */

/** The picture that is being prepared, how many there are, and how far it is, 0..1. */
export const busy = signal<{ n: number; of: number; k: number } | null>(null);
export type Trouble = Fault | PackFault | 'twice' | 'room' | 'full' | 'many';
/** What could not be added, and why. */
export const troubles = signal<{ file: string; why: Trouble }[]>([]);
/** The pack that has just come out of a file, and how many of its pictures were damaged. */
export const arrived = signal<{ name: string; lost: number } | null>(null);

const complain = (file: string, why: Trouble): void => {
  // One line says it for all pictures that find no room.
  if ((why === 'full' || why === 'room') && troubles.peek().some((t) => t.why === why)) return;
  troubles.value = [...troubles.peek(), { file, why }].slice(-6);
};
export const packBy = (id: string | null): OwnPack | undefined => ownPacks.value.find((p) => p.id === id);

/** An empty pack. null when there are too many. */
export async function newPack(nameOf: (n: number) => string): Promise<string | null> {
  const all = ownPacks.peek();
  if (all.length >= MAX_PACKS) {
    complain('', 'many');
    return null;
  }
  let n = 1;
  while (all.some((p) => p.name === nameOf(n))) n++;
  const id = freshId();
  try {
    await savePack({ id, name: nameOf(n), items: [] });
    return id;
  } catch {
    complain('', 'room');
    return null;
  }
}

const waiting: { pack: string; file: File }[] = [];
let done = 0;

async function add(pack: string, file: File): Promise<void> {
  const now = ownPacks.peek().find((p) => p.id === pack);
  // Deleted while its pictures were on their way.
  if (!now) return;
  if (now.items.length >= MAX_ITEMS) return complain(file.name, 'full');
  const got = await takeFile(file, (k) => busy.value && (busy.value = { ...busy.value, k }));
  if (typeof got === 'string') return complain(file.name, got);
  const { data, ...size } = got;
  if (now.items.some((t) => t.id === stickerId(data))) return complain(file.name, 'twice');
  const item: OwnTemplate = { id: await keepPicture(data), ...size, slots: ARRANGEMENTS[0]!.slots };
  await editPack(pack, (p) => ({ ...p, items: [...p.items, item] }));
}

/** Pictures one after another: a phone has no memory for ten films at once. */
export async function addFiles(pack: string, files: readonly File[]): Promise<void> {
  if (!files.length) return;
  troubles.value = [];
  arrived.value = null;
  waiting.push(...files.map((file) => ({ pack, file })));
  if (busy.peek()) return void (busy.value = { ...busy.peek()!, of: done + 1 + waiting.length });
  done = 0;
  busy.value = { n: 1, of: waiting.length, k: 0 };
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    busy.value = { n: done + 1, of: done + 1 + waiting.length, k: 0 };
    await add(next.pack, next.file).catch(() => complain(next!.file.name, 'room'));
    done++;
  }
  busy.value = null;
}

export const isPackFile = (file: File): boolean => ENDINGS.some((end) => file.name.toLowerCase().endsWith(end));

/** A pack out of a file. Its new id, or null. */
export async function openPack(file: File, unnamed: string): Promise<string | null> {
  troubles.value = [];
  arrived.value = null;
  const fail = (why: Trouble): null => {
    complain(file.name, why);
    return null;
  };
  if (ownPacks.peek().length >= MAX_PACKS) return fail('many');
  // Letters may take more than one byte, pictures never do.
  if (file.size > MAX_PACK_FILE * 1.1) return fail('large');
  const got = readPack(await file.text().catch(() => ''));
  if ('fault' in got) return fail(got.fault);
  const pack = { ...got.pack, name: got.pack.name || unnamed };
  try {
    for (const data of got.pictures.values()) await keepPicture(data);
    await savePack(pack);
  } catch {
    return fail('room');
  }
  arrived.value = { name: pack.name, lost: got.lost };
  return pack.id;
}

/** The pack as a file on this device. */
export async function exportPack(pack: OwnPack): Promise<void> {
  const pictures = new Map<string, string>();
  for (const t of pack.items) {
    const data = await pictureOf(t.id).catch(() => null);
    if (data) pictures.set(t.id, data);
  }
  const url = URL.createObjectURL(new Blob([writePack(pack, pictures)], { type: 'application/json' }));
  const a = document.createElement('a');
  [a.href, a.download] = [url, fileName(pack.name)];
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/* ------------------------------------------------------------ places */

let late: { timer: ReturnType<typeof setTimeout>; run(): void } | null = null;
/** Saves right now what is still waiting to be saved. */
export function settle(): void {
  if (!late) return;
  clearTimeout(late.timer);
  const { run } = late;
  late = null;
  run();
}
/** A frame is dragged through dozens of places. Only where it comes to rest is worth saving. */
export function savePlaces(pack: string, item: string, slots: Slot[]): void {
  if (late) clearTimeout(late.timer);
  const run = (): void => void editPack(pack, (p) => ({ ...p, items: p.items.map((t) => (t.id === item ? { ...t, slots } : t)) })).catch(() => complain('', 'room'));
  late = { run, timer: setTimeout(settle, 400) };
}
// Whoever closes the page or the workshop in between loses nothing.
addEventListener('pagehide', settle);
workshop.subscribe((tab) => void (tab === null && settle()));
