import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Link } from './adapter';
import { peerJsAdapter, QUICK_FULL } from './peerjs';

/* ------------------------------------------------------------ PeerJS without a network */

const { Emitter, made } = vi.hoisted(() => {
  class Emitter {
    private readonly ears = new Map<string, ((...a: unknown[]) => void)[]>();
    on(name: string, cb: (...a: unknown[]) => void): this {
      this.ears.set(name, [...(this.ears.get(name) ?? []), cb]);
      return this;
    }
    emit(name: string, ...args: unknown[]): void {
      this.ears.get(name)?.forEach((cb) => cb(...args));
    }
  }
  return { Emitter, made: { peers: [] as Emitter[], conns: [] as unknown[] } };
});

/** An own channel on an open connection. Two of them with the same number are one line. */
class FakeChannel {
  readyState = 'connecting';
  bufferedAmount = 0;
  binaryType = 'blob';
  onmessage: ((e: { data: unknown }) => void) | null = null;
  readonly sent: ArrayBuffer[] = [];
  constructor(
    readonly label: string,
    readonly options: RTCDataChannelInit,
  ) {}
  send(b: ArrayBuffer): void {
    if (this.readyState !== 'open') throw new Error('InvalidStateError');
    this.sent.push(b);
  }
}

class FakeConn extends Emitter {
  open = true;
  readonly channels: FakeChannel[] = [];
  readonly sent: unknown[] = [];
  peerConnection: unknown = {
    createDataChannel: (label: string, options: RTCDataChannelInit) => {
      const c = new FakeChannel(label, options);
      this.channels.push(c);
      return c;
    },
  };
  send(d: unknown): void {
    this.sent.push(d);
  }
  close(): void {
    this.open = false;
  }
}

vi.mock('peerjs', () => ({
  Peer: class extends Emitter {
    constructor() {
      super();
      made.peers.push(this);
      queueMicrotask(() => this.emit('open'));
    }
    connect(): FakeConn {
      const c = new FakeConn();
      made.conns.push(c);
      queueMicrotask(() => c.emit('open'));
      return c;
    }
    destroy(): void {}
  },
}));

const bytes = (...n: number[]): ArrayBuffer => new Uint8Array(n).buffer;

async function guest(): Promise<{ link: Link; conn: FakeConn }> {
  const link = await peerJsAdapter.join('AB2CD3');
  return { link, conn: made.conns.at(-1) as FakeConn };
}

beforeEach(() => void (made.peers.length = made.conns.length = 0));

describe('the quick channel of a direct connection', () => {
  it('is not there until a game asks for it', async () => {
    const { link, conn } = await guest();
    link.send('a card');
    link.onData(() => {});
    expect(conn.channels).toHaveLength(0);
    expect(link.quick).toBeDefined();
    expect(link.quick).toBe(link.quick);
    expect(conn.channels).toHaveLength(1);
  });

  it('needs no handshake of its own and never sends anything twice', async () => {
    const { link, conn } = await guest();
    void link.quick;
    expect(conn.channels[0]!.options).toEqual({ ordered: false, maxRetransmits: 0, negotiated: true, id: 77 });
    expect(conn.channels[0]!.binaryType).toBe('arraybuffer');
  });

  it('is the same on the side of the host', async () => {
    const port = await peerJsAdapter.host('AB2CD3');
    const links: Link[] = [];
    port.onGuest((l) => links.push(l));
    const conn = new FakeConn();
    made.peers[0]!.emit('connection', conn);
    conn.emit('open');
    expect(links[0]!.quick).toBeDefined();
    expect(conn.channels[0]!.options.id).toBe(77);
  });

  it('carries bytes both ways as soon as it is open', async () => {
    const { link, conn } = await guest();
    const quick = link.quick!;
    const heard: ArrayBuffer[] = [];
    quick.onData((b) => heard.push(b));
    const channel = conn.channels[0]!;
    expect(quick.open).toBe(false);
    quick.send(bytes(1));
    expect(channel.sent).toEqual([]);
    channel.readyState = 'open';
    expect(quick.open).toBe(true);
    quick.send(bytes(2));
    expect(channel.sent).toEqual([bytes(2)]);
    channel.onmessage!({ data: bytes(3) });
    // Anything but bytes is not from this game.
    channel.onmessage!({ data: 'text' });
    expect(heard).toEqual([bytes(3)]);
  });

  it('leaves packets out while the line is full instead of piling them up', async () => {
    const { link, conn } = await guest();
    const quick = link.quick!;
    const channel = conn.channels[0]!;
    channel.readyState = 'open';
    channel.bufferedAmount = QUICK_FULL + 1;
    quick.send(bytes(1));
    channel.bufferedAmount = 0;
    quick.send(bytes(2));
    expect(channel.sent).toEqual([bytes(2)]);
  });

  it('is missing where the browser cannot open one, and the rest goes on', async () => {
    const { link, conn } = await guest();
    conn.peerConnection = { createDataChannel: () => { throw new Error('OperationError'); } };
    expect(link.quick).toBeUndefined();
    link.send('still here');
    expect(conn.sent).toEqual(['still here']);
  });
});
