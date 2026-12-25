import { isSticker, type CustomSticker } from '../stickers/custom';
import { toBlob, toData } from './blob';
import { isCover, isPicture } from './bundle';
import { cleanOwned } from './cosmetics';

/** Small records that are read as a whole. */
export type Part = 'settings' | 'progress';

export interface Media {
  picture: string | null;
  cover: string | null;
  stickers: CustomSticker[];
  /** Cosmetics bought with coins. */
  owned: string[];
}

/**
 * Where a profile lives. The interface and the game only know this contract, so an account in the
 * cloud can replace the local one by implementing it and changing one line in src/app/storage.ts.
 */
export interface ProfileStorage {
  /** What this device remembers without waiting, for the very first picture on screen. */
  cached(part: Part): unknown;
  load(part: Part): Promise<unknown>;
  save(part: Part, value: object): Promise<void>;
  loadMedia(): Promise<Media>;
  putPicture(data: string | null): Promise<void>;
  putCover(data: string | null): Promise<void>;
  putSticker(s: CustomSticker): Promise<void>;
  dropSticker(id: string): Promise<void>;
  putOwned(keys: readonly string[]): Promise<void>;
}

/** The parts of localStorage and IndexedDB that are needed, so tests can bring their own. */
export type TextStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export interface FileStore {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export const RECORDS: Record<Part, string> = { settings: 'anun.settings', progress: 'anun.profile' };
/** Used only where the browser has no IndexedDB. */
const SPARE = { picture: 'anun.picture', cover: 'anun.cover', owned: 'anun.owned' };
const STICKER = 'sticker:';

/** This browser only: text in localStorage, pictures as binary files in IndexedDB. */
export class LocalProfileStorage implements ProfileStorage {
  constructor(
    private readonly text: TextStore | null,
    private readonly files: FileStore,
  ) {}

  private read(key: string): unknown {
    try {
      return JSON.parse(this.text?.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  }

  cached(part: Part): unknown {
    return this.read(RECORDS[part]);
  }

  async load(part: Part): Promise<unknown> {
    return this.cached(part);
  }

  async save(part: Part, value: object): Promise<void> {
    this.text?.setItem(RECORDS[part], JSON.stringify(value));
  }

  /** A file, or its spare copy in localStorage. */
  private async file(key: keyof typeof SPARE): Promise<unknown> {
    return (await this.files.get(key).catch(() => null)) ?? this.read(SPARE[key]);
  }

  private async keep(key: keyof typeof SPARE, file: unknown, text: unknown): Promise<void> {
    try {
      await this.files.put(key, file);
      this.text?.removeItem(SPARE[key]);
    } catch {
      this.text?.setItem(SPARE[key], JSON.stringify(text));
    }
  }

  private async image(key: 'picture' | 'cover'): Promise<unknown> {
    const raw = await this.file(key);
    return typeof raw === 'string' ? raw : toData(raw);
  }

  private async putImage(key: 'picture' | 'cover', data: string | null): Promise<void> {
    if (data) return this.keep(key, toBlob(data), data);
    this.text?.removeItem(SPARE[key]);
    await this.files.delete(key).catch(() => undefined);
  }

  async loadMedia(): Promise<Media> {
    const [picture, cover] = [await this.image('picture'), await this.image('cover')];
    const found: (CustomSticker & { at: number })[] = [];
    for (const key of await this.files.keys().catch(() => [])) {
      if (!key.startsWith(STICKER)) continue;
      const { name, at, blob } = (await this.files.get(key)) as { name: string; at: number; blob: Blob };
      const data = await toData(blob);
      const id = key.slice(STICKER.length);
      if (data && isSticker(id, data)) found.push({ id, name, data, at });
    }
    return {
      picture: isPicture(picture) ? picture : null,
      cover: isCover(cover) ? cover : null,
      stickers: found.sort((a, b) => a.at - b.at).map(({ id, name, data }) => ({ id, name, data })),
      owned: cleanOwned(await this.file('owned')),
    };
  }

  putPicture(data: string | null): Promise<void> {
    return this.putImage('picture', data);
  }

  putCover(data: string | null): Promise<void> {
    return this.putImage('cover', data);
  }

  async putSticker(s: CustomSticker): Promise<void> {
    await this.files.put(STICKER + s.id, { name: s.name, at: Date.now(), blob: toBlob(s.data) });
  }

  async dropSticker(id: string): Promise<void> {
    await this.files.delete(STICKER + id);
  }

  /** Coins are already spent when this is called, so a purchase is kept one way or the other. */
  async putOwned(keys: readonly string[]): Promise<void> {
    await this.keep('owned', [...keys], keys);
  }
}
