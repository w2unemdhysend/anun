/** The files of one build and a mark of what is in each. Files in assets/ have theirs in the name already. */
export type Stock = Readonly<Record<string, string>>;

/** What the shelf wants to know about a request. */
export interface Asked {
  readonly method: string;
  readonly mode: string;
  readonly url: string;
  readonly headers: Pick<Headers, 'has'>;
}

interface Kept {
  match(key: string): Promise<Response | undefined>;
  put(key: string, res: Response): Promise<void>;
  keys(): Promise<readonly { url: string }[]>;
  delete(key: string): Promise<boolean>;
}

const NAME = 'adun';
/** What the game was called until 2027. */
const FORMER = 'anun';
const PAGE = 'index.html';
const LAST = 'last-build';
/** Fetched ahead: the game itself, what the arenas are made of, voices and stickers. Not the workshop pages or rare alphabets, nor VATRA, which comes when somebody reaches for its cartridge. */
const AHEAD = /^(assets\/(?!Kit-|scenes-|vatra[-/]).*\.(js|css)|textures\/(?!vatra\/).*\.(webp|png|jpe?g|hdr)|voices\/|bluemoji\/.*\.(webp|png|svg|gif))/;

/**
 * Keeps the game in the browser. The page always comes from the network, so nobody is left on an old version; all that it
 * needs comes from the shelf, where a file can only be found by what is in it.
 */
export class Shelf {
  constructor(
    private readonly stock: Stock,
    private readonly base: string,
    private readonly store: { open(name: string): Promise<Kept>; delete(name: string): Promise<boolean> },
    private readonly fetch: (url: string, how?: RequestInit) => Promise<Response>,
  ) {}

  /** Nothing when it is no business of ours. `after` is for work that goes on once the answer has been given. */
  answer({ method, mode, url, headers }: Asked, after: (job: Promise<unknown>) => void): Promise<Response> | undefined {
    if (method !== 'GET' || headers.has('range') || !url.startsWith(this.base)) return undefined;
    const [path = '', query] = url.slice(this.base.length).split(/[?#]/);
    if (mode === 'navigate') return path === '' || path === PAGE ? this.page(after) : undefined;
    const key = query === undefined ? this.keyOf(decodeURIComponent(path)) : undefined;
    return key === undefined ? undefined : this.file(url, key, after);
  }

  /** Throws away what this build has no use for. A tab that is still open may ask for the scripts of the build before it. */
  async tidy(): Promise<void> {
    await this.store.delete(FORMER);
    const shelf = await this.store.open(NAME);
    const before = (await (await shelf.match(this.base + LAST))?.json()) as string[] | undefined;
    const mine = Object.keys(this.stock).map((path) => this.keyOf(path)!);
    const keep = new Set([...mine, ...(before ?? []), this.base + PAGE, this.base + LAST]);
    await Promise.all((await shelf.keys()).filter(({ url }) => !keep.has(url)).map(({ url }) => shelf.delete(url)));
    await shelf.put(this.base + LAST, new Response(JSON.stringify(mine.filter((key) => key.startsWith(`${this.base}assets/`)))));
  }

  /** Fetches what a player is going to need, one after another so that it stays out of the way. */
  async fill(): Promise<void> {
    const shelf = await this.store.open(NAME);
    for (const path of Object.keys(this.stock)) {
      const key = this.keyOf(path)!;
      if (!AHEAD.test(path) || (await shelf.match(key))) continue;
      try {
        const res = await this.fetch(this.base + encodeURI(path), { priority: 'low' });
        if (good(res)) await shelf.put(key, res);
      } catch {
        // Next time, then.
      }
    }
  }

  private keyOf(path: string): string | undefined {
    const mark = this.stock[path];
    // What the build made has its mark in the name. Models lie in assets/, too, but were not made by it.
    if (path.startsWith('assets/') && !mark) return this.base + path;
    return mark === undefined ? undefined : `${this.base}${encodeURI(path)}?v=${mark}`;
  }

  private async page(after: (job: Promise<unknown>) => void): Promise<Response> {
    try {
      const res = await this.fetch(this.base, { cache: 'no-cache' });
      if (res.ok) after(this.put(this.base + PAGE, res.clone()));
      return res;
    } catch (e) {
      const old = await this.find(this.base + PAGE);
      if (old) return old;
      throw e;
    }
  }

  private async file(url: string, key: string, after: (job: Promise<unknown>) => void): Promise<Response> {
    const kept = await this.find(key);
    if (kept) return kept;
    const res = await this.fetch(url);
    if (good(res)) after(this.put(key, res.clone()));
    return res;
  }

  /** A browser that is out of room, or that stores nothing at all, still plays. */
  private find = (key: string): Promise<Response | undefined> => this.store.open(NAME).then((shelf) => shelf.match(key)).catch(() => undefined);
  private put = (key: string, res: Response): Promise<void> => this.store.open(NAME).then((shelf) => shelf.put(key, res)).catch(() => undefined);
}

/** Some servers answer with their front page when a file is missing. */
const good = (res: Response): boolean => res.status === 200 && !res.headers.get('content-type')?.startsWith('text/html');
