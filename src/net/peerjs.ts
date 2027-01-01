import { Peer, type DataConnection, type PeerOptions } from 'peerjs';
import { NetError, type HostPort, type Link, type NetworkAdapter, type Quick } from './adapter';

const PREFIX = 'adun-io-v1-';
const JOIN_TIMEOUT = 16000;
/** Replaces the PeerJS defaults: the relay hosts listed there no longer resolve. relay.ts covers for them. */
const STUN: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

/** Free public PeerJS broker by default; point VITE_PEER_HOST at your own server to replace it. */
function options(): PeerOptions {
  const env = import.meta.env;
  const o: PeerOptions = { debug: 0 };
  if (env.VITE_PEER_HOST) {
    o.host = env.VITE_PEER_HOST as string;
    o.port = Number(env.VITE_PEER_PORT ?? 443);
    o.path = (env.VITE_PEER_PATH as string) ?? '/';
    o.secure = env.VITE_PEER_SECURE !== 'false';
  }
  o.config = { iceServers: env.VITE_ICE_SERVERS ? (JSON.parse(env.VITE_ICE_SERVERS as string) as RTCIceServer[]) : STUN };
  return o;
}

/** Both ends open the quick channel themselves under this number. PeerJS counts its own up from 0. */
const QUICK_ID = 77;
/** So many bytes may wait. That is more than one round of packets, and less than anybody would notice as a delay. */
export const QUICK_FULL = 32_768;

/** The channel of PeerJS sends everything again until it arrives, and one lost packet holds up all the others. This one does not. */
function openQuick(pc: RTCPeerConnection): Quick | undefined {
  try {
    const channel = pc.createDataChannel('quick', { ordered: false, maxRetransmits: 0, negotiated: true, id: QUICK_ID });
    channel.binaryType = 'arraybuffer';
    const ears: ((bytes: ArrayBuffer) => void)[] = [];
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (data instanceof ArrayBuffer) ears.forEach((cb) => cb(data));
    };
    return {
      get open() {
        return channel.readyState === 'open';
      },
      send: (bytes) => {
        // An old packet is worth nothing, so none of them waits in a queue.
        if (channel.readyState === 'open' && channel.bufferedAmount <= QUICK_FULL) channel.send(bytes);
      },
      onData: (cb) => void ears.push(cb),
    };
  } catch {
    return undefined;
  }
}

function wrap(conn: DataConnection, onDispose?: () => void): Link {
  let closed = false;
  const closers: (() => void)[] = [];
  const shut = () => {
    if (closed) return;
    closed = true;
    closers.forEach((cb) => cb());
    onDispose?.();
  };
  conn.on('close', shut);
  conn.on('error', shut);
  conn.on('iceStateChanged', (s) => {
    if (s === 'failed' || s === 'closed') shut();
  });
  let quick: { way: Quick | undefined } | null = null;
  return {
    get quick() {
      return (quick ??= { way: openQuick(conn.peerConnection) }).way;
    },
    send: (data) => {
      if (!closed && conn.open) void conn.send(data);
    },
    onData: (cb) => void conn.on('data', cb),
    onClose: (cb) => void closers.push(cb),
    close: () => {
      conn.close();
      shut();
    },
  };
}

export const peerJsAdapter: NetworkAdapter = {
  name: 'peerjs',

  host: (code) =>
    new Promise<HostPort>((resolve, reject) => {
      const peer = new Peer(PREFIX + code, options());
      let live = false;
      let stopped = false;
      const listeners: ((link: Link) => void)[] = [];
      peer.on('open', () => {
        live = true;
        resolve({
          onGuest: (cb) => void listeners.push(cb),
          close: () => {
            stopped = true;
            peer.destroy();
          },
        });
      });
      peer.on('connection', (conn) => conn.on('open', () => listeners.forEach((cb) => cb(wrap(conn)))));
      // Losing the broker does not drop existing players, it only blocks new ones: keep re-registering.
      peer.on('disconnected', () => {
        if (live && !stopped) setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 2500);
      });
      peer.on('error', (e) => {
        if (live) return;
        peer.destroy();
        reject(new NetError(e.type === 'unavailable-id' ? 'taken' : e.type === 'browser-incompatible' ? 'unsupported' : 'network'));
      });
    }),

  join: (code) =>
    new Promise<Link>((resolve, reject) => {
      const peer = new Peer(options());
      let done = false;
      const fail = (c: ConstructorParameters<typeof NetError>[0]) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        peer.destroy();
        reject(new NetError(c));
      };
      const timer = setTimeout(() => fail('network'), JOIN_TIMEOUT);
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code, { reliable: true });
        conn.on('open', () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(wrap(conn, () => peer.destroy()));
        });
        conn.on('error', () => fail('network'));
      });
      peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? 'notFound' : e.type === 'browser-incompatible' ? 'unsupported' : 'network'));
    }),
};
