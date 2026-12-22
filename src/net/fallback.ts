import { NetError, type HostPort, type Link, type NetworkAdapter } from './adapter';

/** How long a direct connection gets before the relay is tried alongside it. */
const HEAD_START = 4000;

const codeOf = (e: unknown) => (e instanceof NetError ? e.code : 'network');

/** Direct connections first; the relay carries whoever cannot get through. The host is reachable both ways. */
export const withFallback = (direct: NetworkAdapter, relay: NetworkAdapter, headStart = HEAD_START): NetworkAdapter => ({
  name: `${direct.name}+${relay.name}`,

  host: async (code) => {
    const listeners: ((l: Link) => void)[] = [];
    const ports: HostPort[] = [];
    let closed = false;
    const add = (p: HostPort) => {
      if (closed) return p.close();
      ports.push(p);
      p.onGuest((l) => listeners.forEach((cb) => cb(l)));
    };
    try {
      add(await direct.host(code));
      // Nobody has to wait for the backup path, and the room works without it.
      relay.host(code).then(add, () => {});
    } catch (e) {
      if (codeOf(e) === 'taken') throw e;
      add(await relay.host(code).catch(() => Promise.reject(e)));
    }
    return {
      onGuest: (cb) => void listeners.push(cb),
      close: () => {
        closed = true;
        ports.forEach((p) => p.close());
      },
    };
  },

  join: (code) =>
    new Promise<Link>((resolve, reject) => {
      let done = false;
      let relayed: Promise<void> | null = null;
      let problem: unknown = null;
      const win = (l: Link) => {
        if (done) return l.close();
        done = true;
        clearTimeout(timer);
        resolve(l);
      };
      const tryRelay = () => (relayed ??= relay.join(code).then(win, (e) => void (codeOf(problem) === 'unsupported' && (problem = e))));
      const timer = setTimeout(tryRelay, headStart);
      direct.join(code).then(win, async (e) => {
        problem = e;
        if (!done) await tryRelay();
        if (!done) reject(problem);
      });
    }),
});
