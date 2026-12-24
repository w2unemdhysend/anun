import { Shelf, type Asked, type Stock } from './app/shelf';

/** Written in by the build: see `offline` in vite.config.ts. */
const stock = '%STOCK%' as unknown as Stock;

interface Later extends Event {
  waitUntil(job: Promise<unknown>): void;
}
interface Fetching extends Later {
  readonly request: Asked;
  respondWith(res: Promise<Response>): void;
}
const here = globalThis as unknown as {
  readonly registration: { readonly scope: string };
  readonly clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener<E extends Event>(type: string, heard: (e: E) => void): void;
};

const shelf = new Shelf(stock, here.registration.scope, caches, (url, how) => fetch(url, how));

here.addEventListener('install', () => void here.skipWaiting());
here.addEventListener<Later>('activate', (e) => e.waitUntil(shelf.tidy().catch(() => undefined).then(() => here.clients.claim())));
here.addEventListener<Fetching>('fetch', (e) => {
  const answer = shelf.answer(e.request, (job) => e.waitUntil(job));
  if (answer) e.respondWith(answer);
});
let filling: Promise<void> | null = null;
here.addEventListener<Later>('message', (e) => e.waitUntil((filling ??= shelf.fill().catch(() => undefined).finally(() => void (filling = null)))));
