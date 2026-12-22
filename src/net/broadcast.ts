import { NetError, type HostPort, type Link, type NetworkAdapter } from './adapter';

/**
 * Same-browser transport over BroadcastChannel (open the app with ?net=local).
 * Useful for developing with several tabs, and living proof that the transport is swappable.
 */
type Packet = { to: string; from: string; kind: 'hello' | 'ok' | 'data' | 'bye' | 'who' | 'here'; data?: unknown };
const HOST = 'host';

function link(ch: BroadcastChannel, me: string, other: string, onDispose?: () => void): Link & { feed(p: Packet): void } {
  const data: ((d: unknown) => void)[] = [];
  const close: (() => void)[] = [];
  let open = true;
  const shut = () => {
    if (!open) return;
    open = false;
    close.forEach((cb) => cb());
    onDispose?.();
  };
  return {
    send: (d) => open && ch.postMessage({ to: other, from: me, kind: 'data', data: d } satisfies Packet),
    onData: (cb) => void data.push(cb),
    onClose: (cb) => void close.push(cb),
    close: () => {
      if (open) ch.postMessage({ to: other, from: me, kind: 'bye' } satisfies Packet);
      shut();
    },
    feed: (p) => (p.kind === 'data' ? data.forEach((cb) => cb(p.data)) : p.kind === 'bye' && shut()),
  };
}

export const broadcastAdapter: NetworkAdapter = {
  name: 'broadcast',

  host: (code) =>
    new Promise<HostPort>((resolve, reject) => {
      const ch = new BroadcastChannel(`anun-${code}`);
      const guests = new Map<string, ReturnType<typeof link>>();
      const listeners: ((l: Link) => void)[] = [];
      let live = false;
      ch.onmessage = ({ data: p }: MessageEvent<Packet>) => {
        if (p.kind === 'here' && !live) {
          ch.close();
          reject(new NetError('taken'));
        }
        if (p.to !== HOST || !live) return;
        if (p.kind === 'who') ch.postMessage({ to: p.from, from: HOST, kind: 'here' } satisfies Packet);
        else if (p.kind === 'hello') {
          const l = link(ch, HOST, p.from, () => guests.delete(p.from));
          guests.set(p.from, l);
          ch.postMessage({ to: p.from, from: HOST, kind: 'ok' } satisfies Packet);
          listeners.forEach((cb) => cb(l));
        } else guests.get(p.from)?.feed(p);
      };
      ch.postMessage({ to: HOST, from: 'probe', kind: 'who' } satisfies Packet);
      setTimeout(() => {
        live = true;
        resolve({
          onGuest: (cb) => void listeners.push(cb),
          close: () => {
            guests.forEach((g) => g.close());
            ch.close();
          },
        });
      }, 120);
    }),

  join: (code) =>
    new Promise<Link>((resolve, reject) => {
      const ch = new BroadcastChannel(`anun-${code}`);
      const me = crypto.randomUUID();
      const l = link(ch, me, HOST, () => ch.close());
      const timer = setTimeout(() => {
        ch.close();
        reject(new NetError('notFound'));
      }, 900);
      ch.onmessage = ({ data: p }: MessageEvent<Packet>) => {
        if (p.to !== me) return;
        if (p.kind === 'ok') {
          clearTimeout(timer);
          resolve(l);
        } else l.feed(p);
      };
      ch.postMessage({ to: HOST, from: me, kind: 'hello' } satisfies Packet);
    }),
};
