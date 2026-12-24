import { NetError, type Link, type NetworkAdapter } from './adapter';

/**
 * Backup transport for players whose network blocks direct WebRTC: both sides open an ordinary
 * secure WebSocket to a free public MQTT relay and pass messages through it.
 *
 * Anyone can listen on a public relay, so everything is encrypted end to end. Keys come from a fresh
 * ECDH exchange per guest mixed with the room code, and the topic is a slow hash of that code.
 */
const RELAYS: Relay[] = [{ url: 'wss://broker.emqx.io:8084/mqtt', pace: 8 }, { url: 'wss://broker.hivemq.com:8884/mqtt' }];
/** `pace`: this relay drops what goes beyond ten messages a second on one connection, and says nothing. */
interface Relay {
  url: string;
  pace?: number;
}
/** A little more than a second, so that two bursts never meet at the relay. */
const PACE_SPAN = 1100;
/** So long does a guest wait for a relay without a limit. */
const PATIENCE = 700;
const CONNECT_TIMEOUT = 8000;
const ANSWER_TIMEOUT = 4000;
const RETRY = 4000;
/** A guest that says hello on one relay and settles on another is forgotten after this. */
const UNUSED = 20_000;
const MAX_WAITING = 64;
const PING = 45_000;
const KEEPALIVE = 120;

type Bytes = Uint8Array<ArrayBuffer>;
const HELLO = 1;
const OK = 2;
const DATA = 3;
const ID = 8;

const utf8 = new TextEncoder();
const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));
const hex = (b: Bytes): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
function join(...parts: ArrayLike<number>[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/* ------------------------------------------------------------ just enough MQTT 3.1.1 */

interface Line {
  post(topic: string, body: Bytes): void;
  close(): void;
}

const text = (s: string): Bytes => {
  const b = utf8.encode(s);
  return join([b.length >> 8, b.length & 255], b);
};

function packet(type: number, ...parts: ArrayLike<number>[]): Bytes {
  const body = join(...parts);
  const head = [type];
  let n = body.length;
  do {
    head.push((n & 127) | (n > 127 ? 128 : 0));
    n >>= 7;
  } while (n);
  return join(head, body);
}

/** The first whole packet in the buffer, or null while it is still arriving. */
function unpack(b: Bytes): { type: number; body: Bytes; rest: Bytes } | null {
  let size = 0;
  for (let i = 1; i < 5 && i < b.length; i++) {
    size |= (b[i] & 127) << (7 * (i - 1));
    if (b[i] & 128) continue;
    const from = i + 1;
    return b.length < from + size ? null : { type: b[0], body: b.slice(from, from + size), rest: b.slice(from + size) };
  }
  return null;
}

/** Connects to a relay and listens on one topic. */
function openLine({ url, pace = Infinity }: Relay, topic: string, onBody: (line: Line, body: Bytes) => void, onDrop: (line: Line) => void): Promise<Line> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, 'mqtt');
    ws.binaryType = 'arraybuffer';
    const queue: Bytes[] = [];
    const sent: number[] = [];
    let next: ReturnType<typeof setTimeout> | undefined;
    let closing = false;
    const drain = (): void => {
      next = undefined;
      while (queue.length) {
        const now = Date.now();
        while (sent.length && now - sent[0]! >= PACE_SPAN) sent.shift();
        if (sent.length >= pace) return void (next = setTimeout(drain, sent[0]! + PACE_SPAN - now));
        if (pace < Infinity) sent.push(now);
        ws.send(queue.shift()!);
      }
      if (closing) ws.close();
    };
    const line: Line = {
      post: (to, body) => {
        queue.push(packet(0x30, text(to), body));
        if (next === undefined) drain();
      },
      close: () => {
        closing = true;
        if (!queue.length) ws.close();
      },
    };
    let buffer: Bytes = new Uint8Array(0);
    let up = false;
    let silent = false;
    let ping: ReturnType<typeof setInterval> | undefined;
    const giveUp = setTimeout(() => {
      ws.onmessage = null;
      ws.close();
      reject(new NetError('network'));
    }, CONNECT_TIMEOUT);

    const handle = (type: number, body: Bytes) => {
      if (type >> 4 === 2) {
        if (body[1]) ws.close();
        else ws.send(packet(0x82, [0, 1], text(topic), [0]));
      } else if (type >> 4 === 9) {
        if (body[2] & 128) return ws.close();
        up = true;
        clearTimeout(giveUp);
        ping = setInterval(() => {
          // Nothing at all since the last ping: the connection is dead even if the browser has not noticed.
          if (silent) return ws.close();
          silent = true;
          ws.send(packet(0xc0));
        }, PING);
        resolve(line);
      } else if (type >> 4 === 3) onBody(line, body.slice(2 + body[0] * 256 + body[1] + (type & 6 ? 2 : 0)));
    };

    ws.onopen = () => ws.send(packet(0x10, text('MQTT'), [4, 2, KEEPALIVE >> 8, KEEPALIVE & 255], text(hex(random(8)))));
    ws.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      silent = false;
      buffer = join(buffer, new Uint8Array(data));
      for (let p = unpack(buffer); p; p = unpack(buffer)) {
        buffer = p.rest;
        handle(p.type, p.body);
      }
    };
    ws.onclose = () => {
      clearTimeout(giveUp);
      clearTimeout(next);
      clearInterval(ping);
      if (up) onDrop(line);
      else reject(new NetError('network'));
    };
  });
}

/* ------------------------------------------------------------ encryption */

/** What both sides can work out from the room code alone. Slow on purpose: codes are short. */
async function room(code: string): Promise<{ topic: string; secret: Bytes }> {
  const key = await crypto.subtle.importKey('raw', utf8.encode(code), 'PBKDF2', false, ['deriveBits']);
  const params = { name: 'PBKDF2', hash: 'SHA-256', salt: utf8.encode('anun-relay-v1'), iterations: 200_000 };
  const bits = new Uint8Array(await crypto.subtle.deriveBits(params, key, 384));
  return { topic: hex(bits.slice(0, 16)), secret: bits.slice(16) };
}

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

async function keys(): Promise<{ open: Bytes; meet(theirs: Bytes, secret: Bytes): Promise<CryptoKey> }> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ['deriveBits']);
  return {
    open: new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)),
    meet: async (theirs, secret) => {
      const other = await crypto.subtle.importKey('raw', theirs, CURVE, false, []);
      const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, pair.privateKey, 256);
      const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
      const params = { name: 'HKDF', hash: 'SHA-256', salt: secret, info: new Uint8Array(0) };
      return crypto.subtle.deriveKey(params, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    },
  };
}

interface Channel extends Link {
  feed(body: Bytes): void;
  drop(): void;
}

/** An encrypted, numbered stream. `side` keeps the two directions from ever sharing a nonce. */
function channel(key: CryptoKey, side: 0 | 1, post: (body: Bytes) => void, onDispose: () => void, onFirst?: (l: Link) => void): Channel {
  const data: ((d: unknown) => void)[] = [];
  const closers: (() => void)[] = [];
  let open = true;
  let sent = 0;
  let seen = 0;
  // Encryption is asynchronous: the two chains keep messages in the order they were sent.
  let out = Promise.resolve();
  let inn = Promise.resolve();

  const drop = () => {
    if (!open) return;
    open = false;
    closers.forEach((cb) => cb());
    out = out.then(onDispose);
  };
  const cipher = (from: number, n: number) => {
    const iv = new Uint8Array(12);
    iv[0] = from;
    new DataView(iv.buffer).setUint32(8, n);
    return { name: 'AES-GCM', iv };
  };
  const write = (value: { d: unknown } | { bye: true }) => {
    if (!open) return;
    const n = sent++;
    const plain = utf8.encode(JSON.stringify(value));
    out = out.then(async () => {
      const sealed = new Uint8Array(await crypto.subtle.encrypt(cipher(side, n), key, plain));
      post(join(cipher(side, n).iv.slice(8), sealed));
    });
  };
  const read = async (body: Bytes) => {
    const n = new DataView(body.buffer, body.byteOffset).getUint32(0);
    if (!open || n < seen) return;
    const plain = await crypto.subtle.decrypt(cipher(1 - side, n), key, body.slice(4)).catch(() => null);
    if (!plain || !open) return;
    // A hole means the relay lost something. Reconnecting brings a full, correct table.
    if (n > seen) return drop();
    if (!seen++) onFirst?.(link);
    const value = JSON.parse(new TextDecoder().decode(plain)) as { d: unknown; bye?: true };
    if (value.bye) drop();
    else data.forEach((cb) => cb(value.d));
  };

  const link: Channel = {
    relayed: true,
    send: (d) => write({ d }),
    onData: (cb) => void data.push(cb),
    onClose: (cb) => void closers.push(cb),
    close: () => {
      write({ bye: true });
      drop();
    },
    feed: (body) => void (inn = inn.then(() => read(body)).catch((e) => console.error(e))),
    drop,
  };
  return link;
}

/* ------------------------------------------------------------ rooms */

const known = (r: string | Relay): Relay => (typeof r === 'string' ? { url: r } : r);

/** Every frame is [kind, guest id, body]. The host listens on `<room>/h`, each guest on `<room>/<id>`. */
export const createRelay = (relays: (string | Relay)[], answerTimeout = ANSWER_TIMEOUT): NetworkAdapter => ({
  name: 'relay',

  host: async (code) => {
    const { topic, secret } = await room(code);
    const listeners: ((l: Link) => void)[] = [];
    const lines = new Set<Line>();
    let stopped = false;

    const attend = async (relay: Relay): Promise<void> => {
      const guests = new Map<string, Channel | null>();
      const welcome = async (line: Line, id: Bytes, theirs: Bytes) => {
        const name = hex(id);
        if (guests.has(name) || guests.size >= MAX_WAITING) return;
        guests.set(name, null);
        const forget = () => void guests.delete(name);
        try {
          const mine = await keys();
          const post = (kind: number, body: Bytes) => line.post(`${topic}/${name}`, join([kind], id, body));
          // The game hears about a guest only after a message that proves they know the room code.
          const unused = setTimeout(forget, UNUSED);
          const first = (l: Link) => {
            clearTimeout(unused);
            listeners.forEach((cb) => cb(l));
          };
          guests.set(name, channel(await mine.meet(theirs, secret), 1, (b) => post(DATA, b), forget, first));
          post(OK, mine.open);
        } catch {
          forget();
        }
      };
      const line = await openLine(
        relay,
        `${topic}/h`,
        (l, frame) => {
          const id = frame.slice(1, 1 + ID);
          const body = frame.slice(1 + ID);
          if (frame[0] === HELLO) void welcome(l, id, body);
          else if (frame[0] === DATA) guests.get(hex(id))?.feed(body);
        },
        (l) => {
          lines.delete(l);
          guests.forEach((g) => g?.drop());
          retry(relay);
        },
      );
      if (stopped) line.close();
      else lines.add(line);
    };
    const retry = (relay: Relay) => void setTimeout(() => !stopped && attend(relay).catch(() => retry(relay)), RETRY);

    const tries = relays.map(known).map((relay) =>
      attend(relay).catch((e) => {
        retry(relay);
        throw e;
      }),
    );
    await Promise.any(tries).catch(() => {
      stopped = true;
      throw new NetError('network');
    });
    return {
      onGuest: (cb) => void listeners.push(cb),
      close: () => {
        stopped = true;
        // Goodbyes are still being encrypted at this moment.
        setTimeout(() => lines.forEach((l) => l.close()), 300);
      },
    };
  },

  join: async (code) => {
    const { topic, secret } = await room(code);
    const mine = await keys();
    const id = random(ID);
    return new Promise<Link>((resolve, reject) => {
      const lines = new Set<Line>();
      let chosen: Line | null = null;
      let link: Channel | null = null;
      let over = false;
      let failed = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const fail = (code: 'notFound' | 'network') => {
        over = true;
        clearTimeout(timer);
        lines.forEach((l) => l.close());
        reject(new NetError(code));
      };
      const send = (l: Line, kind: number, body: Bytes) => l.post(`${topic}/h`, join([kind], id, body));
      const settle = async (l: Line, theirs: Bytes) => {
        over = true;
        chosen = l;
        clearTimeout(timer);
        lines.forEach((other) => other !== l && other.close());
        try {
          link = channel(await mine.meet(theirs, secret), 0, (b) => send(l, DATA, b), () => l.close());
          resolve(link);
        } catch {
          fail('network');
        }
      };
      for (const relay of relays.map(known))
        openLine(
          relay,
          `${topic}/${hex(id)}`,
          (l, frame) => {
            const agree = (): void => void (!over && settle(l, frame.slice(1 + ID)));
            if (frame[0] === OK) {
              clearTimeout(timer);
              if (relay.pace) setTimeout(agree, PATIENCE);
              else agree();
            } else if (frame[0] === DATA && l === chosen) link?.feed(frame.slice(1 + ID));
          },
          (l) => l === chosen && link?.drop(),
        ).then(
          (l) => {
            if (over) return l.close();
            lines.add(l);
            send(l, HELLO, mine.open);
            timer ??= setTimeout(() => fail('notFound'), answerTimeout);
          },
          () => ++failed === relays.length && !over && fail('network'),
        );
    });
  },
});

export const relayAdapter = createRelay(RELAYS);
