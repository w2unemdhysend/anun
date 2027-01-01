import { describe, expect, it, vi } from 'vitest';
import { Shelf, type Asked, type Stock } from './shelf';

const BASE = 'https://play.test/adun/';

/** The browser's store, as far as the shelf uses it. */
function store() {
  const kept = new Map<string, Response>();
  const cache = {
    match: async (key: string) => kept.get(key)?.clone(),
    put: async (key: string, res: Response) => void kept.set(key, res),
    keys: async () => [...kept.keys()].map((url) => ({ url })),
    delete: async (key: string) => kept.delete(key),
  };
  return { kept, open: async () => cache, delete: async (_name: string) => true };
}

function setUp(stock: Stock, shelves = store()) {
  const net = vi.fn(async (url: string): Promise<Response> => new Response(`net ${url.slice(BASE.length)}`));
  const shelf = new Shelf(stock, BASE, shelves, net);
  const jobs: Promise<unknown>[] = [];
  const ask = async (path: string, more: Partial<Asked> = {}): Promise<string | undefined> => {
    const res = await shelf.answer({ method: 'GET', mode: 'cors', url: BASE + path, headers: new Headers(), ...more }, (job) => void jobs.push(job));
    const text = await res?.text();
    await Promise.all(jobs);
    return text;
  };
  return { shelf, shelves, net, ask };
}

describe('the files of the game', () => {
  it('come over the network once and from the browser from then on', async () => {
    const { ask, net } = setUp({ 'assets/index-a1.js': '', 'textures/wood.webp': 'f00d' });
    for (const path of ['assets/index-a1.js', 'textures/wood.webp']) {
      expect(await ask(path)).toBe(`net ${path}`);
      expect(await ask(path)).toBe(`net ${path}`);
    }
    expect(net).toHaveBeenCalledTimes(2);
  });

  it('are fetched again when a new version changes what is in them', async () => {
    const old = setUp({ 'textures/wood.webp': 'f00d' });
    await old.ask('textures/wood.webp');
    const now = setUp({ 'textures/wood.webp': 'beef' }, old.shelves);
    await now.ask('textures/wood.webp');
    expect(now.net).toHaveBeenCalledTimes(1);
  });

  it('are not kept when the answer is an error or a page instead of the file', async () => {
    const { ask, net, shelves } = setUp({ 'assets/index-a1.js': '', 'voices/a.mp3': '1' });
    net.mockResolvedValueOnce(new Response('gone', { status: 404 }));
    net.mockResolvedValueOnce(new Response('<html>', { headers: { 'content-type': 'text/html' } }));
    await ask('voices/a.mp3');
    await ask('assets/index-a1.js');
    expect(shelves.kept.size).toBe(0);
  });

  it('still arrive when the browser refuses to store anything', async () => {
    const { ask } = setUp({ 'voices/a.mp3': '1' }, { kept: new Map(), open: () => Promise.reject(new Error('no room')), delete: async () => false });
    expect(await ask('voices/a.mp3')).toBe('net voices/a.mp3');
  });
});

describe('the page itself', () => {
  const visit = { mode: 'navigate' };

  it('is always the newest one, and the last one seen when there is no internet', async () => {
    const { ask, net } = setUp({});
    expect(await ask('?room=ABCD', visit)).toBe('net ');
    net.mockResolvedValueOnce(new Response('newer'));
    expect(await ask('', visit)).toBe('newer');
    net.mockRejectedValueOnce(new TypeError('offline'));
    expect(await ask('index.html', visit)).toBe('newer');
    expect(net.mock.calls[0]).toEqual([BASE, { cache: 'no-cache' }]);
  });

  it('is an error like any other when there is nothing to show instead', async () => {
    const { ask, net } = setUp({});
    net.mockRejectedValueOnce(new TypeError('offline'));
    await expect(ask('', visit)).rejects.toThrow('offline');
  });
});

it('leaves everything else to the browser', async () => {
  const { ask, net } = setUp({ 'voices/a.mp3': '1' });
  expect(await ask('join/', { mode: 'navigate' })).toBeUndefined();
  expect(await ask('sw.js')).toBeUndefined();
  expect(await ask('voices/a.mp3', { method: 'HEAD' })).toBeUndefined();
  expect(await ask('voices/a.mp3', { headers: new Headers({ range: 'bytes=0-' }) })).toBeUndefined();
  expect(await ask('', { url: 'https://0.peerjs.com/peerjs/id' })).toBeUndefined();
  expect(net).not.toHaveBeenCalled();
});

describe('a new version', () => {
  it('throws old files away, but not those a tab that is still open may ask for', async () => {
    const shelves = store();
    const versions: Stock[] = [{ 'assets/a-1.js': '', 'voices/a.mp3': '1' }, { 'assets/a-2.js': '', 'voices/a.mp3': '2' }, { 'assets/a-3.js': '', 'voices/a.mp3': '2' }];
    const left: string[][] = [];
    for (const stock of versions) {
      const { ask, shelf } = setUp(stock, shelves);
      await ask('', { mode: 'navigate' });
      await shelf.tidy();
      for (const path of Object.keys(stock)) await ask(path);
      left.push([...shelves.kept.keys()].filter((k) => /assets|voices/.test(k)).map((k) => k.slice(BASE.length)).sort());
    }
    expect(left).toEqual([
      ['assets/a-1.js', 'voices/a.mp3?v=1'],
      ['assets/a-1.js', 'assets/a-2.js', 'voices/a.mp3?v=2'],
      ['assets/a-2.js', 'assets/a-3.js', 'voices/a.mp3?v=2'],
    ]);
    expect(shelves.kept.has(`${BASE}index.html`)).toBe(true);
  });
});

it('throws away what was kept while the game had its old name', async () => {
  const shelves = store();
  const gone = vi.spyOn(shelves, 'delete');
  await setUp({}, shelves).shelf.tidy();
  expect(gone.mock.calls).toEqual([['anun']]);
});

it('fetches ahead what a player will need, and only what is missing', async () => {
  const { ask, shelf, net } = setUp({ 'assets/index-a1.js': '', 'assets/Kit-b2.js': '', 'assets/rubik-arabic-wght-normal-c3.woff2': '', 'textures/wood.webp': '1', 'voices/a.mp3': '2', 'og-cover.jpg': '3' });
  await ask('textures/wood.webp');
  net.mockClear();
  net.mockRejectedValueOnce(new TypeError('offline'));
  await shelf.fill();
  expect(net.mock.calls.map(([url]) => url.slice(BASE.length)).sort()).toEqual(['assets/index-a1.js', 'voices/a.mp3']);
  net.mockClear();
  await shelf.fill();
  expect(net).toHaveBeenCalledTimes(1);
});

it('keeps the half of a game that is loaded later, script and styles, from its first opening on', async () => {
  const half = ['assets/parts-a1.js', 'assets/parts-b2.css'];
  const { ask, shelf, net } = setUp(Object.fromEntries(half.map((path) => [path, ''])));
  for (const path of half) await ask(path);
  net.mockRejectedValue(new TypeError('offline'));
  for (const path of half) expect(await ask(path)).toBe(`net ${path}`);
  const other = setUp(Object.fromEntries(half.map((path) => [path, ''])));
  await other.shelf.fill();
  expect(other.net).toHaveBeenCalledTimes(2);
  await shelf.fill();
  expect(net).toHaveBeenCalledTimes(2);
});

describe('VATRA and its lands', () => {
  const lands = { 'assets/vatra-a1.js': '', 'assets/vatra-b2.css': '', 'textures/vatra/cobbles/albedo.webp': '1', 'assets/vatra/models/barrel.glb': '2', 'assets/vatra/draco/draco_decoder.js': '3' };
  it('come when somebody goes there, and stay', async () => {
    const { ask, shelf, net } = setUp(lands);
    await shelf.fill();
    expect(net).not.toHaveBeenCalled();
    for (const path of Object.keys(lands)) for (let i = 0; i < 2; i++) expect(await ask(path)).toBe(`net ${path}`);
    expect(net).toHaveBeenCalledTimes(Object.keys(lands).length);
  });
  it('are fetched again when a model has changed, though it lies in assets/', async () => {
    const old = setUp(lands);
    await old.ask('assets/vatra/models/barrel.glb');
    const now = setUp({ ...lands, 'assets/vatra/models/barrel.glb': '9' }, old.shelves);
    await now.ask('assets/vatra/models/barrel.glb');
    expect(now.net).toHaveBeenCalledTimes(1);
  });
});
