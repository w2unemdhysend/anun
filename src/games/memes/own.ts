import { signal, type Signal } from '@preact/signals';
import { files } from '../../app/files';
import { idbShelf } from '../../app/idb';
import { stickerId } from '../../stickers/custom';
import { cleanOwn } from './core';
import { cleanMeme, cleanText, type Meme, type OwnTemplate } from './meme';

/** A set of templates somebody has made. The pictures lie next to it, each under its own name. */
export interface OwnPack {
  id: string;
  name: string;
  items: OwnTemplate[];
}
/** A meme that somebody wanted to keep. */
export interface Kept {
  id: string;
  meme: Meme;
  info: OwnTemplate;
  at: number;
}

export const MAX_PACKS = 24;
export const MAX_ITEMS = 40;
export const MAX_KEPT = 200;
export const MAX_NAME = 32;

export const ownPacks = signal<OwnPack[]>([]);
export const kept = signal<Kept[]>([]);
/** All memes that were on screen since this tab was opened, newest first. */
export const tonight = signal<Kept[]>([]);

const shelf = idbShelf('anun-memes');
const PICTURE = 'pic:';

const list = (raw: unknown): unknown[] => (Array.isArray(raw) ? raw : []);
const idOf = (v: unknown): string | null => (typeof v === 'string' && /^[0-9a-z]{6,24}$/.test(v) ? v : null);
export const freshId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => (n % 36).toString(36)).join('');

export function cleanPack(raw: unknown): OwnPack | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const id = idOf(r.id);
  if (!id) return null;
  const items: OwnTemplate[] = [];
  for (const it of list(r.items)) {
    const t = cleanOwn(it);
    if (t && items.length < MAX_ITEMS && !items.some((o) => o.id === t.id)) items.push(t);
  }
  return { id, name: cleanText(r.name, MAX_NAME).replaceAll('\n', ' ').trim(), items };
}

function cleanKept(raw: unknown): Kept | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const [id, meme] = [idOf(r.id), cleanMeme(r.meme)];
  const info = r.info as OwnTemplate | undefined;
  return id && meme && info && typeof info.id === 'string' && info.w > 0 && info.h > 0 && Array.isArray(info.slots) ? { id, meme, info, at: Number(r.at) || 0 } : null;
}

/** One list on the shelf, and what the screens show of it. */
interface Row<T> {
  key: 'packs' | 'kept';
  shown: Signal<T[]>;
  clean(raw: unknown): T | null;
}
const PACKS: Row<OwnPack> = { key: 'packs', shown: ownPacks, clean: cleanPack };
const KEPT: Row<Kept> = { key: 'kept', shown: kept, clean: cleanKept };

/** null for a list that is damaged. Throws when the browser does not let anybody read: then nothing may be written either. */
async function read<T>({ key, clean }: Row<T>): Promise<T[] | null> {
  const raw = await shelf.get(key);
  try {
    return list(JSON.parse(String(raw ?? '[]')))
      .map(clean)
      .filter((v) => v !== null);
  } catch {
    return null;
  }
}

/** Every change begins with what lies on the shelf now, because another tab may have been there. */
async function change<T>(row: Row<T>, how: (old: T[]) => T[]): Promise<void> {
  const next = how((await read(row)) ?? []);
  await shelf.put(row.key, JSON.stringify(next));
  row.shown.value = next;
}

/** Changes wait for each other, so that none of them starts from a list that is already old. */
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const mine = turn.then(job, job);
  turn = mine;
  return mine;
}

/** Reads what this browser has. Called once, when the game is opened. */
export async function loadOwn(): Promise<void> {
  const [p, k] = await Promise.all([read(PACKS).catch(() => null), read(KEPT).catch(() => null)]);
  ownPacks.value = p ?? [];
  kept.value = k ?? [];
}

/** Pictures that have come in and are not in a pack yet. */
const arriving = new Set<string>();

/** Stores a picture (or the sheet with all frames of a moving one) and returns its name. */
export async function keepPicture(data: string): Promise<string> {
  const id = stickerId(data);
  arriving.add(id);
  await shelf.put(PICTURE + id, data);
  return id;
}

export const pictureOf = async (id: string): Promise<string | null> => {
  const data = await shelf.get(PICTURE + id);
  return typeof data === 'string' ? data : null;
};
files.own = pictureOf;

/** Without the pictures that nobody has any more, because their pack was thrown away. A room remembers its pictures longer than that. */
export async function stillHere(items: readonly OwnTemplate[]): Promise<OwnTemplate[]> {
  const keys = new Set(await shelf.keys().catch(() => items.map((t) => PICTURE + t.id)));
  const there = await Promise.all(items.map(async ({ id }) => keys.has(PICTURE + id) || !!(await files.here(id))));
  return items.filter((_, i) => there[i]);
}

const changePacks = (ids: () => readonly string[], how: (old: OwnPack[]) => OwnPack[]): Promise<void> =>
  inTurn(async () => {
    await change(PACKS, how);
    for (const id of ids()) arriving.delete(id);
    await sweep();
  });

/** Adds a pack or replaces the one with the same id. */
export async function savePack(pack: OwnPack): Promise<void> {
  const clean = cleanPack(pack);
  if (!clean) return;
  await changePacks(
    () => clean.items.map((t) => t.id),
    (old) => (old.some((p) => p.id === clean.id) ? old.map((p) => (p.id === clean.id ? clean : p)) : [...old, clean].slice(0, MAX_PACKS)),
  );
}

/** Changes a pack as it is at that moment. Several small changes in a row do not take each other back this way. */
export async function editPack(id: string, how: (pack: OwnPack) => OwnPack): Promise<void> {
  let used: string[] = [];
  await changePacks(
    () => used,
    (old) =>
      old.map((p) => {
        if (p.id !== id) return p;
        const next = cleanPack({ ...how(p), id }) ?? p;
        used = next.items.map((t) => t.id);
        return next;
      }),
  );
}

export const dropPack = (id: string): Promise<void> => changePacks(() => [], (old) => old.filter((p) => p.id !== id));

export const keepMeme = (meme: Meme, info: OwnTemplate): Promise<void> =>
  inTurn(async () => {
    // A friend's picture is only in memory. Whoever keeps a meme made of it keeps the picture, too.
    if (info.id.startsWith('~') && !(await pictureOf(info.id))) {
      const data = await files.here(info.id);
      if (data) await keepPicture(data);
    }
    await change(KEPT, (old) => [{ id: freshId(), meme, info, at: Date.now() }, ...old].slice(0, MAX_KEPT));
    arriving.delete(info.id);
    // The oldest one may have made room for it.
    if (kept.peek().length === MAX_KEPT) await sweep();
  });

export const dropMeme = (id: string): Promise<void> =>
  inTurn(async () => {
    await change(KEPT, (old) => old.filter((k) => k.id !== id));
    await sweep();
  });

/** Pictures that nothing uses any more make room. Where a list cannot be read, nobody knows what is used: then all of them stay. */
async function sweep(): Promise<void> {
  const [packs, memes] = await Promise.all([read(PACKS), read(KEPT)]);
  if (!packs || !memes) return;
  const used = new Set([...packs.flatMap((p) => p.items.map((t) => t.id)), ...memes.map((k) => k.info.id), ...arriving].map((id) => PICTURE + id));
  for (const key of await shelf.keys()) if (key.startsWith(PICTURE) && !used.has(key)) await shelf.delete(key);
}
