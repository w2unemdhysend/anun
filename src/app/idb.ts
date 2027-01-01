import type { FileStore } from '../profile/storage';

type Open = () => Promise<IDBDatabase>;

/** The shelf in a database. Every call opens it anew, so nothing blocks another tab. */
function shelfIn(open: Open, store: string): FileStore {
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      // A write counts only once the transaction is complete, not when the request is.
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? req.error);
    }).finally(() => db.close());
  };
  return {
    get: (key) => run('readonly', (s) => s.get(key)),
    put: async (key, value) => void (await run('readwrite', (s) => s.put(value, key))),
    delete: async (key) => void (await run('readwrite', (s) => s.delete(key))),
    keys: async () => (await run('readonly', (s) => s.getAllKeys())) as string[],
  };
}

const opened = (name: string, whenNew: (req: IDBOpenDBRequest) => void): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => whenNew(req);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

/** Takes over all that lies on another shelf, but never puts it over something that is here already. */
export async function inherit(from: FileStore, to: FileStore): Promise<void> {
  const here = new Set(await to.keys());
  for (const key of await from.keys()) if (!here.has(key)) await to.put(key, await from.get(key));
}

/** A plain key-value shelf in IndexedDB. */
export function idbShelf(name: string, store = 'files'): FileStore {
  const mine = shelfIn(() => opened(name, (req) => req.result.createObjectStore(store)), store);
  // Until 2027 the game was called ANUN. What lies on a shelf of that name comes over, and then that shelf goes.
  const old = name.replace(/^adun-/, 'anun-');
  const move = async (): Promise<void> => {
    // Where there is no such shelf, looking for it must not make one.
    const theirs: Open = () => opened(old, (req) => req.transaction!.abort());
    (await theirs()).close();
    await inherit(shelfIn(theirs, store), mine);
    indexedDB.deleteDatabase(old);
  };
  let moved: Promise<void> | undefined;
  const ready = (): Promise<void> => (moved ??= move().catch(() => undefined));
  return {
    get: (key) => ready().then(() => mine.get(key)),
    put: (key, value) => ready().then(() => mine.put(key, value)),
    delete: (key) => ready().then(() => mine.delete(key)),
    keys: () => ready().then(() => mine.keys()),
  };
}
