import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NetError, type HostPort, type Link, type NetworkAdapter } from './adapter';
import { withFallback } from './fallback';
import { createRelay } from './relay';

/** A tiny in-memory MQTT broker behind the WebSocket interface. Addresses containing "down" refuse connections, "strict" ones pass on ten messages a second and drop the rest. */
const wire: Uint8Array[] = [];
const sockets = new Set<FakeSocket>();
let loseNext = false;

class FakeSocket {
  binaryType = '';
  readyState = 0;
  topic = '';
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer }) => void) | null = null;
  private readonly sent: number[] = [];

  constructor(readonly url: string) {
    setTimeout(() => {
      if (url.includes('down')) {
        this.onerror?.();
        return this.close();
      }
      this.readyState = 1;
      sockets.add(this);
      this.onopen?.();
    });
  }

  /** Real brokers are free to cut packets anywhere, so every delivery arrives in two pieces. */
  private deliver(bytes: Uint8Array): void {
    const cut = bytes.length >> 1;
    for (const part of [bytes.slice(0, cut), bytes.slice(cut)]) setTimeout(() => this.onmessage?.({ data: part.buffer }));
  }

  send(b: Uint8Array): void {
    let at = 1;
    while (b[at++] & 128);
    const topicAt = b[0] >> 4 === 8 ? at + 2 : at;
    const topic = () => new TextDecoder().decode(b.subarray(topicAt + 2, topicAt + 2 + b[topicAt] * 256 + b[topicAt + 1]));
    if (b[0] >> 4 === 1) this.deliver(new Uint8Array([0x20, 2, 0, 0]));
    if (b[0] >> 4 === 8) {
      this.topic = topic();
      this.deliver(new Uint8Array([0x90, 3, b[at], b[at + 1], 0]));
    }
    if (b[0] >> 4 === 3) {
      wire.push(b.slice());
      if (loseNext) return void (loseNext = false);
      const now = Date.now();
      if (this.url.includes('strict') && this.sent.filter((t) => now - t < 1000).length >= 10) return;
      this.sent.push(now);
      for (const s of sockets) if (s.url === this.url && s.topic === topic()) s.deliver(b);
    }
  }

  close(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    sockets.delete(this);
    setTimeout(() => this.onclose?.());
  }
}

beforeEach(() => vi.stubGlobal('WebSocket', FakeSocket));
afterEach(() => {
  vi.unstubAllGlobals();
  wire.length = 0;
  sockets.clear();
  loseNext = false;
});

const inbox = (l: Link): unknown[] => {
  const got: unknown[] = [];
  l.onData((d) => got.push(d));
  return got;
};

/** A host that answers every guest with an echo, and one guest who has joined it. */
async function table(urls = ['wss://a'], code = 'ABC234') {
  const relay = createRelay(urls);
  const port = await relay.host(code);
  const guests: { link: Link; got: unknown[] }[] = [];
  port.onGuest((link) => guests.push({ link, got: inbox(link) }));
  const guest = await relay.join(code);
  return { port, guests, guest, got: inbox(guest) };
}

describe('relay', () => {
  it('carries messages both ways, whole and in order', async () => {
    const { guests, guest, got } = await table();
    const long = 'x'.repeat(40_000);
    guest.send({ n: 1 });
    guest.send({ n: 2, long });
    await vi.waitFor(() => expect(guests[0]?.got).toEqual([{ n: 1 }, { n: 2, long }]));
    for (let i = 0; i < 20; i++) guests[0].link.send(i);
    await vi.waitFor(() => expect(got).toEqual(Array.from({ length: 20 }, (_, i) => i)));
  });

  it('never shows the room code or the messages to the relay', async () => {
    const { guests, guest } = await table(['wss://a'], 'SECRET');
    guest.send({ name: 'Marichka' });
    await vi.waitFor(() => expect(guests[0]?.got).toHaveLength(1));
    const seen = wire.map((b) => new TextDecoder('latin1').decode(b)).join('');
    expect(seen).not.toMatch(/SECRET|Marichka/);
  });

  it('uses whichever relay is alive', async () => {
    const { guests, guest } = await table(['wss://down', 'wss://b']);
    guest.send('hi');
    await vi.waitFor(() => expect(guests[0]?.got).toEqual(['hi']));
  });

  it('says so when nobody hosts the room, and when no relay answers', async () => {
    await expect(createRelay(['wss://a'], 60).join('ABC234')).rejects.toMatchObject({ code: 'notFound' });
    await expect(createRelay(['wss://down']).join('ABC234')).rejects.toMatchObject({ code: 'network' });
    await expect(createRelay(['wss://down']).host('ABC234')).rejects.toMatchObject({ code: 'network' });
  });

  it('closes a link that lost a message, so the guest reconnects and gets the full table again', async () => {
    const { guests, guest, got } = await table();
    const closed = vi.fn();
    guest.onClose(closed);
    guest.send('hi');
    await vi.waitFor(() => expect(guests[0]?.got).toEqual(['hi']));
    loseNext = true;
    guests[0].link.send('lost');
    guests[0].link.send('after');
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
    expect(got).toEqual([]);
  });

  it('takes its time on a relay that drops whatever comes too fast', async () => {
    const strict = [{ url: 'wss://strict', pace: 8 }];
    const relay = createRelay(strict);
    const guests: Link[] = [];
    (await relay.host('ABC234')).onGuest((l) => guests.push(l));
    const guest = await relay.join('ABC234');
    const got = inbox(guest);
    const closed = vi.fn();
    guest.onClose(closed);
    guest.send('hi');
    await vi.waitFor(() => expect(guests).toHaveLength(1));
    for (let i = 0; i < 15; i++) guests[0].send(i);
    // The goodbye waits for its turn as well.
    guests[0].close();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce(), 3000);
    expect(got).toEqual(Array.from({ length: 15 }, (_, i) => i));
  });

  it('chooses the relay without a limit, and the other one if it has to', async () => {
    const guestsAt = () => [...sockets].filter((s) => !s.topic.endsWith('/h')).map((s) => s.url);
    const relays = [{ url: 'wss://strict', pace: 8 }, 'wss://free'];
    const relay = createRelay(relays);
    await relay.host('ABC234');
    await relay.join('ABC234');
    await vi.waitFor(() => expect(guestsAt()).toEqual(['wss://free']));
    sockets.clear();
    const poor = createRelay([relays[0]!, 'wss://down']);
    await poor.host('ABC234');
    await poor.join('ABC234');
    expect(guestsAt()).toEqual(['wss://strict']);
  });

  it('tells the other side when one leaves', async () => {
    const { guests, guest } = await table();
    guest.send('hi');
    await vi.waitFor(() => expect(guests).toHaveLength(1));
    const closed = vi.fn();
    guests[0].link.onClose(closed);
    guest.close();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
  });
});

describe('fallback', () => {
  const link = (): Link => ({ send() {}, onData() {}, onClose() {}, close: vi.fn() });
  const port = (): HostPort => ({ onGuest() {}, close: vi.fn() });
  const net = (over: Partial<NetworkAdapter>): NetworkAdapter => ({ name: 'x', host: async () => port(), join: async () => link(), ...over });
  const fail = (code: ConstructorParameters<typeof NetError>[0]) => vi.fn(() => Promise.reject(new NetError(code)));

  it('reaches the friend through the relay when a direct connection is impossible', async () => {
    const viaRelay = link();
    expect(await withFallback(net({ join: fail('network') }), net({ join: async () => viaRelay }), 5000).join('A')).toBe(viaRelay);
  });

  it('does not wait for a direct attempt that hangs', async () => {
    const viaRelay = link();
    const late = link();
    const direct = net({ join: () => new Promise((r) => setTimeout(() => r(late), 60)) });
    expect(await withFallback(direct, net({ join: async () => viaRelay }), 10).join('A')).toBe(viaRelay);
    await vi.waitFor(() => expect(late.close).toHaveBeenCalledOnce());
  });

  it('leaves the relay alone when the direct connection works', async () => {
    const relayed = vi.fn(async () => link());
    await withFallback(net({}), net({ join: relayed }), 10).join('A');
    await new Promise((r) => setTimeout(r, 30));
    expect(relayed).not.toHaveBeenCalled();
  });

  it('reports what the direct attempt said when both fail', async () => {
    await expect(withFallback(net({ join: fail('notFound') }), net({ join: fail('network') })).join('A')).rejects.toMatchObject({ code: 'notFound' });
    await expect(withFallback(net({ join: fail('network') }), net({ join: fail('notFound') })).join('A')).rejects.toMatchObject({ code: 'network' });
  });

  it('hosts on both paths, survives losing either, and never shares a taken code', async () => {
    const seats: Link[] = [];
    const calls: ((l: Link) => void)[] = [];
    const listening = (): HostPort => ({ onGuest: (cb) => void calls.push(cb), close() {} });
    const both = await withFallback(net({ host: async () => listening() }), net({ host: async () => listening() })).host('A');
    both.onGuest((l) => seats.push(l));
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    calls.forEach((cb) => cb(link()));
    expect(seats).toHaveLength(2);

    await withFallback(net({ host: fail('network') }), net({})).host('A');
    await withFallback(net({}), net({ host: fail('network') })).host('A');
    const relayed = vi.fn(async () => port());
    await expect(withFallback(net({ host: fail('taken') }), net({ host: relayed })).host('A')).rejects.toMatchObject({ code: 'taken' });
    expect(relayed).not.toHaveBeenCalled();
  });
});
