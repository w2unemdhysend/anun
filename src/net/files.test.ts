import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHELF, type Shelf } from '../games/cores';
import type { GameCore } from '../games/types';
import { stickerId } from '../stickers/custom';
import type { HostPort, Link } from './adapter';
import { cut, isFile, MAX_FILE, Parcels, PIECE } from './files';
import { HostGame } from './host';
import { PROTOCOL, type LobbyState, type Profile, type ToGuest } from './protocol';

const file = (n: number, seed = 'A'): { id: string; data: string } => {
  const data = `data:image/webp;base64,${seed.repeat(n)}`;
  return { id: stickerId(data), data };
};

describe('pictures that are too large for one message', () => {
  it('arrive whole, in whatever order the pieces come', () => {
    const f = file(PIECE * 2 + 50);
    const pieces = cut(f.id, f.data);
    expect(pieces).toHaveLength(3);
    const box = new Parcels();
    expect(box.take(pieces[2]!)).toBeNull();
    expect(box.take(pieces[0]!)).toBeNull();
    expect(box.take(pieces[0]!)).toBeNull();
    expect(box.take(pieces[1]!)).toEqual(f);
  });

  it('are refused when they are not what their name says', () => {
    const f = file(100);
    const [p] = cut(f.id, f.data);
    const box = new Parcels();
    expect(box.take({ ...p!, data: p!.data.replace('AAA', 'AAB') })).toBeNull();
    expect(isFile(f.id, f.data)).toBe(true);
    const html = 'data:text/html;base64,AAAA';
    expect(isFile(stickerId(html), html)).toBe(false);
    const big = file(MAX_FILE + 1);
    expect(isFile(big.id, big.data)).toBe(false);
  });

  it('cannot fill the memory with parcels that never end', () => {
    const box = new Parcels();
    for (let i = 0; i < 200; i++) box.take({ id: `~${String(i).padStart(11, '0')}`, i: 0, n: 5, data: 'x' });
    expect(box.waiting).toBeLessThanOrEqual(24);
    expect(box.take({ id: '~00000000000', i: 0, n: 9999, data: 'x' })).toBeNull();
    expect(box.take({ id: '~00000000000', i: -1, n: 2, data: 'x' })).toBeNull();
  });
});

/* A game for people only: whoever comes late sits down at the end. */
interface Talk {
  seats: number;
  open: boolean;
}
const own = file(PIECE + 10);
const talks: GameCore<Talk, { type: 'shut' }, { t: 'x' }, Talk & { me: number }, { open: boolean }> = {
  id: 'talks',
  minPlayers: 2,
  maxPlayers: 4,
  bots: false,
  defaultRules: { open: true },
  cleanRules: (raw) => ({ open: (raw as { open?: boolean } | null)?.open !== false }),
  create: ({ players, rules }) => ({ state: { seats: players, open: rules.open }, events: [] }),
  grow: (s) => (s.open ? { ...s, seats: s.seats + 1 } : null),
  files: () => [own.id],
  reduce: (s) => ({ state: { ...s, open: false }, events: [] }),
  claim: () => ({ type: 'shut' }),
  viewFor: (s, me) => ({ ...s, me }),
  eventsFor: (e) => e,
  seconds: () => 0,
  driver: () => ({ update: () => {}, stop: () => {} }),
};
const shelf: Shelf = { cores: { ...SHELF.cores, talks }, planned: [] };
const profile = (name: string): Profile => ({ name, avatar: 'e1', back: 'ember', frame: 'none', title: 'rookie', level: 1, medal: null });

function room(game = 'talks', rules = {}) {
  let arrive: (l: Link) => void = () => {};
  const port: HostPort = { onGuest: (cb) => void (arrive = cb), close: () => {} };
  const host = new HostGame('ROOM42', port, { game, rules: { talks: rules } }, null, shelf);
  const inbox = () => {
    const got: ToGuest[] = [];
    return {
      got,
      take: (m: unknown) => void got.push(JSON.parse(JSON.stringify(m)) as ToGuest),
      lobby: () => (got.filter((m) => m.t === 'lobby').at(-1) as { lobby: LobbyState }).lobby,
      view: () => got.filter((m) => m.t === 'game').at(-1)?.view as (Talk & { me: number }) | undefined,
      refused: () => got.find((m) => m.t === 'refused')?.reason,
    };
  };
  const me = inbox();
  host.attachLocal('host-token', profile('Host'), me.take);
  const join = (name: string) => {
    const box = inbox();
    let hear: (d: unknown) => void = () => {};
    let closed: () => void = () => {};
    arrive({ send: box.take, onData: (cb) => void (hear = cb), onClose: (cb) => void (closed = cb), close: () => closed() });
    hear({ t: 'hello', v: PROTOCOL, token: name, profile: profile(name) });
    return { ...box, say: (m: unknown) => hear(m), drop: () => closed() };
  };
  return { host, me, join };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a game that only people can play', () => {
  it('has no place for bots, and sends those away who were here before', () => {
    const { host, me } = room('anun');
    host.addBot('smart');
    expect(me.lobby().seats).toHaveLength(2);
    host.selectGame('talks');
    expect(me.lobby().seats).toHaveLength(1);
    host.addBot('smart');
    expect(me.lobby().seats).toHaveLength(1);
  });

  it('seats a friend who comes in the middle at the end of the table', () => {
    const { host, me, join } = room();
    join('Ann');
    host.start();
    const bob = join('Bob');
    expect(bob.view()).toMatchObject({ me: 2, seats: 3 });
    expect(me.view()).toMatchObject({ seats: 3 });
    expect(me.lobby().seats.map((s) => s.name)).toEqual(['Host', 'Ann', 'Bob']);
  });

  it('keeps the door shut when the rules say so, or when every seat is taken', () => {
    const shut = room('talks', { open: false });
    shut.join('Ann');
    shut.host.start();
    expect(shut.join('Bob').refused()).toBe('playing');
    const full = room();
    for (const n of ['Ann', 'Bob', 'Cid']) full.join(n);
    full.host.start();
    expect(full.join('Dan').refused()).toBe('playing');
  });

  it('gives somebody who dropped out their own seat back', () => {
    const { host, me, join } = room();
    const ann = join('Ann');
    host.start();
    ann.drop();
    expect(me.lobby().seats[1]).toMatchObject({ online: false, bot: null });
    expect(join('Ann').view()).toMatchObject({ me: 1, seats: 2 });
  });

  it('leaves the seat of somebody who was sent away empty', () => {
    const { host, me, join } = room();
    join('Ann');
    join('Bob');
    host.start();
    host.kick(me.lobby().seats[1]!.id);
    expect(me.lobby().seats[1]).toMatchObject({ online: false, bot: null });
    expect(me.view()!.seats).toBe(3);
  });
});

describe('pictures of the room', () => {
  const files = (got: ToGuest[]) => got.filter((m) => m.t === 'file');
  it('come from the host in pieces, not all at once', async () => {
    const { host, join } = room();
    host.files = async (id) => (id === own.id ? own.data : null);
    const ann = join('Ann');
    ann.say({ t: 'want', id: own.id });
    await vi.advanceTimersByTimeAsync(10);
    expect(files(ann.got)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1000);
    const box = new Parcels();
    expect(files(ann.got).map((m) => box.take(m)).at(-1)).toEqual(own);
  });

  it('are given out only when they belong to the game on the table', async () => {
    const { host, join } = room();
    const other = file(40, 'B');
    host.files = async () => other.data;
    const ann = join('Ann');
    ann.say({ t: 'want', id: other.id });
    await vi.advanceTimersByTimeAsync(1000);
    expect(files(ann.got)).toEqual([]);
  });

  it('say so when nobody has them any more', async () => {
    const { join } = room();
    const ann = join('Ann');
    ann.say({ t: 'want', id: own.id });
    await vi.advanceTimersByTimeAsync(1000);
    expect(files(ann.got)).toEqual([{ t: 'file', id: own.id, i: 0, n: 0, data: '' }]);
  });
});
