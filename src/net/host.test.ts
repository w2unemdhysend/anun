import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHELF, type Shelf } from '../games/cores';
import { chooseAction, type PlayerView } from '../games/anun/engine';
import type { GameCore } from '../games/types';
import type { HostPort, Link } from './adapter';
import { HostGame, savedHost } from './host';
import { PROTOCOL, type LobbyState, type ToGuest } from './protocol';

/* A tiny hidden-role game. Two spymasters share a key card, everybody else has to do without. */
interface Spy {
  key: string[];
  masters: number[];
  words: string[];
  said: number;
}
type SpyAction = { type: 'say'; seat: number };
type SpyEvent = { t: 'dealt'; words?: string[] } | { t: 'said'; seat: number };
interface SpyView {
  me: number;
  master: boolean;
  word: string;
  key: string[] | null;
}

const spies: GameCore<Spy, SpyAction, SpyEvent, SpyView, { cards: number }> = {
  id: 'spies',
  minPlayers: 3,
  maxPlayers: 4,
  defaultRules: { cards: 2 },
  cleanRules: (raw) => ({ cards: Number((raw as { cards?: number } | null)?.cards) || 2 }),
  create: ({ players, rules }) => {
    const words = Array.from({ length: players }, (_, i) => `WORD-${i}`);
    return { state: { key: Array.from({ length: rules.cards }, (_, i) => `KEY-${i}`), masters: [0, 1], words, said: 0 }, events: [{ t: 'dealt', words }] };
  },
  reduce: (s, a) => (s.masters.includes(a.seat) ? { state: { ...s, said: s.said + 1 }, events: [{ t: 'said', seat: a.seat }] } : { error: 'notMaster' }),
  claim: (raw, seat) => ((raw as SpyAction).type === 'say' ? { type: 'say', seat } : null),
  viewFor: (s, me) => ({ me, master: s.masters.includes(me), word: s.words[me]!, key: s.masters.includes(me) ? s.key : null }),
  eventsFor: (events) => events.map((e) => (e.t === 'dealt' ? { t: 'dealt' } : e)),
  seconds: () => 0,
  driver: () => ({ update: () => {}, stop: () => {} }),
};
const shelf: Shelf = { cores: { ...SHELF.cores, spies }, planned: [{ id: 'later', minPlayers: 2, maxPlayers: 4 }] };

/** A room whose guests talk over an in-memory link, through JSON like the real thing. */
function room(setup = { game: 'anun', rules: {} }) {
  let arrive: (l: Link) => void = () => {};
  const port: HostPort = { onGuest: (cb) => void (arrive = cb), close: () => {} };
  const host = new HostGame('ROOM42', port, setup, null, shelf);
  const inbox = () => {
    const got: ToGuest[] = [];
    return {
      got,
      take: (m: unknown) => void got.push(JSON.parse(JSON.stringify(m)) as ToGuest),
      lobby: () => (got.filter((m) => m.t === 'lobby').at(-1) as { lobby: LobbyState }).lobby,
      views: <V>() => got.filter((m) => m.t === 'game').map((m) => m.view as V),
      errors: () => got.filter((m) => m.t === 'reject').map((m) => m.error),
    };
  };
  const profile = (name: string) => ({ name, avatar: 'e1', back: 'ember' as const });
  const me = inbox();
  const say = host.attachLocal('host-token', profile('Host'), me.take);
  const join = (name: string) => {
    const box = inbox();
    let hear: (d: unknown) => void = () => {};
    let closed: () => void = () => {};
    arrive({ send: box.take, onData: (cb) => void (hear = cb), onClose: (cb) => void (closed = cb), close: () => closed() });
    hear({ t: 'hello', v: PROTOCOL, token: name, profile: profile(name) });
    return { ...box, say: (m: unknown) => hear(m), hangUp: () => closed() };
  };
  return { host, me: { ...me, say }, join };
}

const store = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  store.clear();
});

describe('hidden information', () => {
  it('sends a hidden-role seat its own secrets and nobody else’s', () => {
    const { host, me, join } = room({ game: 'spies', rules: {} });
    const guests = [join('Ann'), join('Bob')];
    host.start();
    me.say({ t: 'act', action: { type: 'say' } });

    const boxes = [me, ...guests];
    boxes.forEach((box, seat) => {
      const wire = JSON.stringify(box.got);
      expect(box.views<SpyView>()).toHaveLength(2);
      expect(wire.includes('KEY-')).toBe(seat < 2);
      for (let other = 0; other < boxes.length; other++) expect(wire.includes(`WORD-${other}`)).toBe(other === seat);
    });
  });

  it('acts for the sender’s own seat only, whatever the message claims', () => {
    const { host, join } = room({ game: 'spies', rules: {} });
    join('Ann');
    const bob = join('Bob');
    host.start();
    bob.say({ t: 'act', action: { type: 'say', seat: 0 } });
    bob.say({ t: 'act', action: { type: 'cheat' } });
    expect(bob.errors()).toEqual(['notMaster']);
    expect(bob.views()).toHaveLength(1);
  });

  it('never sends an ANUN hand to another player', () => {
    const { host, me, join } = room();
    const ann = join('Ann');
    host.start();
    const [mine, hers] = [me.views<PlayerView>()[0]!, ann.views<PlayerView>()[0]!];
    expect([mine.me, hers.me]).toEqual([0, 1]);
    expect(hers.counts).toEqual([hers.counts[0], hers.hand.length]);
    const wire = JSON.stringify(ann.got.filter((m) => m.t === 'game'));
    expect(wire).not.toContain(JSON.stringify(mine.hand));
  });
});

describe('switching games', () => {
  it('keeps every friend and bot in the room', () => {
    const { host, me, join } = room();
    const ann = join('Ann');
    host.addBot('ruthless');
    const before = me.lobby().seats;
    host.start();
    expect(me.lobby()).toMatchObject({ game: 'anun', playing: true });
    host.backToLobby();
    host.selectGame('spies');
    expect(ann.lobby()).toMatchObject({ game: 'spies', playing: false, rules: { cards: 2 } });
    expect(ann.lobby().seats).toEqual(before);
    host.start();
    expect(ann.got.at(-1)).toMatchObject({ t: 'game', game: 'spies', view: { me: 1, word: 'WORD-1' } });
    expect(ann.got.some((m) => m.t === 'bye' || m.t === 'refused')).toBe(false);
  });

  it('remembers the rules of each game', () => {
    const { host, me } = room({ game: 'anun', rules: { anun: { timer: 10, stacking: 'nonsense' } } });
    expect(me.lobby().rules).toMatchObject({ timer: 10, stacking: 'progressive' });
    host.setRules({ jumpIn: true });
    host.selectGame('spies');
    host.setRules({ cards: 5 });
    host.selectGame('anun');
    expect(me.lobby().rules).toMatchObject({ timer: 10, jumpIn: true });
    expect(me.lobby().rules).not.toHaveProperty('cards');
    host.selectGame('spies');
    expect(me.lobby().rules).toEqual({ cards: 5 });
  });

  it('refuses unknown and unfinished games, and any change during a match', () => {
    const { host, me } = room();
    host.addBot('smart');
    host.selectGame('later');
    host.selectGame('constructor');
    expect(me.lobby().game).toBe('anun');
    host.start();
    host.selectGame('spies');
    expect(me.lobby().game).toBe('anun');
  });

  it('starts only with a number of players the game supports', () => {
    const { host, me } = room({ game: 'spies', rules: {} });
    host.addBot('smart');
    host.start();
    expect(me.lobby().playing).toBe(false);
    for (let i = 0; i < 3; i++) host.addBot('smart');
    expect(me.lobby().seats).toHaveLength(5);
    host.start();
    expect(me.lobby().playing).toBe(false);
    host.kick(me.lobby().seats[4]!.id);
    host.start();
    expect(me.lobby().playing).toBe(true);
  });

  it('resumes the same game after the host reloads', () => {
    const first = room({ game: 'spies', rules: { spies: { cards: 3 } } });
    first.join('Ann');
    first.join('Bob');
    first.host.start();
    const saved = savedHost();
    const again = new HostGame('ROOM42', null, { game: 'anun', rules: {} }, saved, shelf);
    const got: ToGuest[] = [];
    again.attachLocal('host-token', { name: 'Host', avatar: 'e1', back: 'ember' }, (m) => void got.push(m));
    expect(got.at(-1)).toMatchObject({ t: 'game', game: 'spies', resync: true, view: { key: ['KEY-0', 'KEY-1', 'KEY-2'] } });
  });
});

describe('votes', () => {
  it('shows a guest’s suggestion to everyone, one per guest, and clears it once the game is chosen', () => {
    const { host, me, join } = room();
    const [ann, bob] = [join('Ann'), join('Bob')];
    const votes = () => me.lobby().seats.map((s) => s.vote);
    ann.say({ t: 'vote', game: 'spies' });
    bob.say({ t: 'vote', game: 'later' });
    expect(votes()).toEqual([null, 'spies', 'later']);
    expect(bob.lobby()).toEqual(me.lobby());
    ann.say({ t: 'vote', game: 'later' });
    expect(votes()).toEqual([null, 'later', 'later']);
    bob.say({ t: 'vote', game: 'spies' });
    host.selectGame('spies');
    expect(votes()).toEqual([null, 'later', null]);
    ann.say({ t: 'vote', game: null });
    expect(votes()).toEqual([null, null, null]);
  });

  it('ignores votes from the host, for the current game and for games that do not exist', () => {
    const { me, join } = room();
    const ann = join('Ann');
    me.say({ t: 'vote', game: 'spies' });
    for (const game of ['anun', 'toString', 7, {}]) ann.say({ t: 'vote', game });
    expect(me.lobby().seats.map((s) => s.vote)).toEqual([null, null]);
  });
});

describe('ANUN on the shared host', () => {
  it('plays a whole match with bots and a silent player, then plays again', async () => {
    const { host, me } = room({ game: 'anun', rules: { anun: { timer: 10 } } });
    for (const level of ['chill', 'smart', 'ruthless'] as const) host.addBot(level);
    const finish = async () => {
      for (let i = 0; i < 4000 && me.views<PlayerView>().at(-1)!.phase !== 'matchEnd'; i++) await vi.advanceTimersByTimeAsync(5000);
      return me.views<PlayerView>().at(-1)!;
    };
    host.start();
    expect((await finish()).phase).toBe('matchEnd');
    host.start();
    expect(me.views<PlayerView>().at(-1)).toMatchObject({ phase: expect.not.stringMatching('matchEnd'), round: 1 });
    expect((await finish()).phase).toBe('matchEnd');
    expect(me.lobby().seats).toHaveLength(4);
  });

  it('lets only the host start the next round', async () => {
    const { host, me, join } = room({ game: 'anun', rules: { anun: { stacking: 'off', format: 'classic' } } });
    const ann = join('Ann');
    host.addBot('smart');
    host.start();
    const last = () => me.views<PlayerView>().at(-1)!;
    for (let i = 0; i < 5000 && last().phase !== 'roundEnd'; i++) {
      await vi.advanceTimersByTimeAsync(1000);
      ann.say({ t: 'ping' });
      for (const p of [me, ann]) {
        const v = p.views<PlayerView>().at(-1)!;
        if (v.turn === v.me && v.phase !== 'roundEnd') p.say({ t: 'act', action: chooseAction(v, 'smart', Math.random) });
      }
    }
    expect(last().phase).toBe('roundEnd');
    ann.say({ t: 'act', action: { type: 'nextRound' } });
    expect(last().phase).toBe('roundEnd');
    me.say({ t: 'act', action: { type: 'nextRound' } });
    expect(last().round).toBe(2);
  });
});
