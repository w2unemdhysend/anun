import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHELF, type Shelf } from '../games/cores';
import { chooseAction, type PlayerView } from '../games/anun/engine';
import type { GameCore } from '../games/types';
import { FRAMES, gateOf, isAward } from '../profile/cosmetics';
import type { HostPort, Link } from './adapter';
import { HostGame, inherited, savedHost } from './host';
import { stickerId } from '../stickers/custom';
import { backOf, callOf, coverOf, shoutOf, skinOf, OLD_BACKS, PROTOCOL, wireBack, type LobbyState, type Profile, type ToGuest } from './protocol';
import { BACKS, SKINS } from '../scene/palette';

/* A tiny hidden-role game. Two captains share a key card, everybody else has to do without. */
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
const profile = (name: string): Profile => ({ name, avatar: 'e1', back: 'ember', frame: 'none', title: 'rookie', level: 1, medal: null });

function room(setup: ConstructorParameters<typeof HostGame>[2] = { game: 'anun', rules: {} }, saved: ReturnType<typeof savedHost> = null, name = 'Host', games: Shelf = shelf) {
  let arrive: (l: Link) => void = () => {};
  const port: HostPort = { onGuest: (cb) => void (arrive = cb), close: () => {} };
  const host = new HostGame('ROOM42', port, setup, saved, games);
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
  const me = inbox();
  const say = host.attachLocal('host-token', profile(name), me.take);
  /** `who` is what a tab says about itself. Older tabs send a token and nothing else. */
  const join = (name: string, who: { token: string; player?: string; heir?: boolean } = { token: name }) => {
    const box = inbox();
    let hear: (d: unknown) => void = () => {};
    let closed: () => void = () => {};
    let open = true;
    const hangUp = () => {
      open = false;
      closed();
    };
    arrive({ send: (m) => open && box.take(m), onData: (cb) => void (hear = cb), onClose: (cb) => void (closed = cb), close: hangUp });
    hear({ t: 'hello', v: PROTOCOL, ...who, profile: profile(name) });
    return { ...box, say: (m: unknown) => open && hear(m), hangUp, isOpen: () => open, id: () => (box.got.filter((m) => m.t === 'welcome').at(-1) as { id: string } | undefined)?.id };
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

describe('bots', () => {
  it('gives every bot at the table a portrait of its own', () => {
    const { host, me } = room();
    for (let i = 0; i < 11; i++) host.addBot('smart');
    const faces = me.lobby().seats.map((s) => s.avatar);
    expect(faces).toHaveLength(12);
    expect(new Set(faces).size).toBe(12);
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
    again.attachLocal('host-token', profile('Host'), (m) => void got.push(m));
    expect(got.at(-1)).toMatchObject({ t: 'game', game: 'spies', resync: true, view: { key: ['KEY-0', 'KEY-1', 'KEY-2'] } });
  });
});

describe('coming back after a lost connection', () => {
  const ann = { token: 'secret-a', player: 'ann' };
  const names = (lobby: LobbyState) => lobby.seats.map((s) => `${s.name}${s.bot ? ' (bot)' : s.online ? '' : ' (away)'}`);
  const minute = 60_000;

  it('gives the same seat and hand back from a new tab, whatever the name is now', () => {
    const { host, me, join } = room();
    const first = join('Ann', ann);
    host.addBot('smart');
    host.start();
    const hand = first.views<PlayerView>().at(-1)!.hand;
    first.hangUp();
    expect(names(me.lobby())[1]).toBe('Ann (away)');
    const again = join('Anna', ann);
    expect(again.id()).toBe(first.id());
    expect(again.got.at(-1)).toMatchObject({ t: 'game', resync: true, view: { me: 1, hand } });
    expect(names(me.lobby())[1]).toBe('Anna');
  });

  it('hangs up the old line of the same player and tells that tab why', () => {
    const { host, me, join } = room();
    const old = join('Ann', ann);
    host.start();
    const now = join('Ann', ann);
    expect(old.got.at(-1)).toEqual({ t: 'refused', reason: 'elsewhere' });
    vi.advanceTimersByTime(1000);
    expect([old.isOpen(), now.isOpen()]).toEqual([false, true]);
    expect(names(me.lobby())).toEqual(['Host', 'Ann']);
  });

  it('never gives a seat to somebody who only knows the player or the name', () => {
    const { host, me, join } = room();
    const first = join('Ann', ann);
    host.start();
    first.hangUp();
    for (const who of [{ token: 'guess', player: 'ann' }, { token: 'other', player: 'bob' }]) {
      const thief = join('Ann', who);
      expect(thief.got).toEqual([{ t: 'refused', reason: 'playing' }]);
    }
    expect(join('Ann', ann).id()).toBe(first.id());
    expect(names(me.lobby())).toEqual(['Host', 'Ann']);
  });

  it('lets a newcomer have the seat once its owner has been away for long, and a bot’s seat before that', () => {
    const { host, me, join } = room();
    join('Ann', ann).hangUp();
    const first = join('Ann', ann);
    host.addBot('smart');
    host.start();
    first.hangUp();
    const bob = join('Bob', { token: 'secret-b', player: 'bob' });
    expect(names(me.lobby())).toEqual(['Host', 'Ann (away)', 'Bob']);
    const cat = { token: 'secret-c', player: 'cat' };
    expect(join('Cat', cat).got.at(-1)).toEqual({ t: 'refused', reason: 'playing' });
    for (let i = 0; i < 30; i++) {
      vi.advanceTimersByTime(3000);
      bob.say({ t: 'ping' });
    }
    expect(join('Cat', cat).id()).toBe(first.id());
    expect(names(me.lobby())).toEqual(['Host', 'Cat', 'Bob']);
    // The seat has changed hands: the first owner is a newcomer now.
    expect(join('Ann', ann).got.at(-1)).toEqual({ t: 'refused', reason: 'playing' });
  });

  it('still lets an older tab back to its seat by name', () => {
    const { host, me, join } = room();
    const first = join('Ann');
    host.start();
    first.hangUp();
    expect(join('Ann', { token: 'new-tab' }).id()).toBe(first.id());
    expect(names(me.lobby())).toEqual(['Host', 'Ann']);
  });

  it('keeps the place in the lobby for a while, and gives it up at once to somebody who leaves on purpose', () => {
    const { me, join } = room();
    const first = join('Ann', ann);
    const bob = join('Bob', { token: 'secret-b', player: 'bob' });
    first.hangUp();
    expect(names(me.lobby())).toEqual(['Host', 'Ann (away)', 'Bob']);
    expect(join('Ann', ann).id()).toBe(first.id());
    expect(names(me.lobby())).toEqual(['Host', 'Ann', 'Bob']);
    bob.say({ t: 'bye' });
    expect(names(me.lobby())).toEqual(['Host', 'Ann']);
  });

  it('clears the place in the lobby when nobody comes back to it', () => {
    const { me, join } = room();
    join('Ann', ann).hangUp();
    vi.advanceTimersByTime(minute / 2);
    expect(names(me.lobby())).toEqual(['Host', 'Ann (away)']);
    vi.advanceTimersByTime(minute);
    expect(names(me.lobby())).toEqual(['Host']);
  });

  it('starts a match with somebody who is just coming back', () => {
    const { host, me, join } = room();
    const first = join('Ann', ann);
    first.hangUp();
    host.start();
    expect(me.lobby()).toMatchObject({ playing: true });
    const again = join('Ann', ann);
    expect(again.got.at(-1)).toMatchObject({ t: 'game', resync: true, view: { me: 1 } });
  });

  it('takes a guest back who was silent for long and then speaks on the same line', () => {
    const { host, me, join } = room();
    const first = join('Ann', ann);
    host.start();
    vi.advanceTimersByTime(20_000);
    expect(names(me.lobby())[1]).toBe('Ann (away)');
    first.say({ t: 'ping' });
    expect(names(me.lobby())[1]).toBe('Ann');
    expect(first.got.filter((m) => m.t === 'game').at(-1)).toMatchObject({ resync: true, view: { me: 1 } });
    expect(first.got.at(-1)).toEqual({ t: 'pong' });
  });

  it('does not let a removed guest back in on the old line', () => {
    const { host, me, join } = room();
    const first = join('Ann', ann);
    host.kick(first.id()!);
    first.say({ t: 'ping' });
    expect(names(me.lobby())).toEqual(['Host']);
    expect(first.got.at(-1)).toEqual({ t: 'refused', reason: 'kicked' });
  });

  it('does not blame the guests for the time the host’s own device was asleep', () => {
    const { host, me, join } = room();
    const first = join('Ann', ann);
    host.start();
    first.say({ t: 'ping' });
    vi.setSystemTime(Date.now() + 10 * minute);
    vi.advanceTimersByTime(3000);
    expect(names(me.lobby())).toEqual(['Host', 'Ann']);
    vi.advanceTimersByTime(20_000);
    expect(names(me.lobby())).toEqual(['Host', 'Ann (away)']);
  });

  it('still knows everybody after the host reloads, and never tells anyone the secrets', () => {
    const first = room();
    const box = first.join('Ann', ann);
    first.host.start();
    const saved = savedHost();
    const next = room(undefined, saved);
    expect(next.join('Thief', { token: 'guess', player: 'ann' }).got.at(-1)).toMatchObject({ t: 'refused' });
    const again = next.join('Ann', ann);
    expect(again.id()).toBe(box.id());
    for (const wire of [first.me, box, next.me, again].map((b) => JSON.stringify(b.got))) expect(wire).not.toMatch(/secret-a|"player"|"ann"/);
  });

  it('frees the seat at once for a newcomer when somebody leaves a match on purpose, and clears it afterwards', () => {
    const { host, me, join } = room();
    const first = join('Ann', ann);
    const bob = join('Bob', { token: 'secret-b', player: 'bob' });
    host.start();
    first.say({ t: 'bye' });
    expect(join('Cat', { token: 'secret-c', player: 'cat' }).id()).toBe(first.id());
    bob.say({ t: 'bye' });
    expect(names(me.lobby())).toEqual(['Host', 'Cat', 'Bob (away)']);
    host.backToLobby();
    expect(names(me.lobby())).toEqual(['Host', 'Cat']);
  });

  it('keeps the seat of somebody who dropped out just before the match ended', () => {
    const { host, me, join } = room();
    const first = join('Ann', ann);
    host.start();
    first.hangUp();
    host.backToLobby();
    expect(join('Ann', ann).id()).toBe(first.id());
    expect(names(me.lobby())).toEqual(['Host', 'Ann']);
  });
});

describe('a table that can move to another player', () => {
  const ann = { token: 'secret-a', player: 'ann', heir: true };
  const bob = { token: 'secret-b', player: 'bob', heir: true };
  const states = (lobby: LobbyState) => lobby.seats.map((s) => `${s.name}${s.host ? '*' : ''}${s.online ? '' : ' (away)'}`);
  const last = (box: { got: ToGuest[] }) => box.got.filter((m) => m.t === 'game').at(-1)!;
  /** The next move of whoever is on turn, seen from that seat. */
  const move = (v: PlayerView) => chooseAction(v, 'smart', () => 0.5);

  it('hands everything over: seats, hands, scores and the turn', () => {
    const old = room();
    const guests = [old.join('Ann', ann), old.join('Bob', bob)];
    old.host.addBot('chill');
    old.host.start();
    const before = [old.me, ...guests].map((g) => last(g).view);
    const id = guests[0]!.id()!;
    // As it travels: through JSON.
    const saved = JSON.parse(JSON.stringify(old.host.copy())) as ReturnType<HostGame['copy']>;

    const next = new HostGame('ROOM42', null, { game: 'spies', rules: {} }, inherited(saved, id, {}), shelf);
    next.term = 1;
    const got: ToGuest[] = [];
    next.attachLocal(ann.token, profile('Ann'), (m) => void got.push(m), ann.player);
    expect(got[0]).toEqual({ t: 'welcome', id });
    expect(last({ got })).toMatchObject({ game: 'anun', resync: true, view: before[1] });
    const { lobby } = got.filter((m) => m.t === 'lobby').at(-1)!;
    expect(lobby.seats.map((s) => [s.name, s.host, s.bot])).toEqual([['Host', false, null], ['Ann', true, null], ['Bob', false, null], [expect.any(String), false, 'chill']]);
    next.close();
  });

  it('leaves uploaded pictures out of the copy, and puts back those the new host has seen', () => {
    const { host, join } = room();
    const guest = join('Ann', ann);
    const picture = `data:image/webp;base64,${'A'.repeat(40)}`;
    guest.say({ t: 'profile', profile: { ...profile('Ann'), avatar: picture } });
    const copy = host.copy();
    expect(JSON.stringify(copy)).not.toContain(picture);
    const next = new HostGame('ROOM42', null, { game: 'anun', rules: {} }, inherited(copy, copy.seats[0]!.id, { [guest.id()!]: picture }), shelf);
    const got: ToGuest[] = [];
    next.attachLocal('host-token', profile('Host'), (m) => void got.push(m));
    expect(got).toContainEqual({ t: 'avatar', id: guest.id(), data: picture });
    next.close();
  });

  it('does the same with card backs that players have made themselves', () => {
    const { host, join } = room();
    const guest = join('Ann', ann);
    const cover = `data:image/webp;base64,${'B'.repeat(40)}`;
    guest.say({ t: 'profile', profile: { ...profile('Ann'), cover } });
    const copy = host.copy();
    expect(JSON.stringify(copy)).not.toContain(cover);
    const next = new HostGame('ROOM42', null, { game: 'anun', rules: {} }, inherited(copy, copy.seats[0]!.id, {}, { [guest.id()!]: cover }), shelf);
    const got: ToGuest[] = [];
    next.attachLocal('host-token', profile('Host'), (m) => void got.push(m));
    expect(got).toContainEqual({ t: 'cover', id: guest.id(), data: cover });
    next.close();
  });

  it('waits a moment for those who were just there, then lets a bot mind their seats', () => {
    const { host, join } = room();
    const [a, b, c] = [join('Ann', ann), join('Bob', bob), join('Cat')];
    host.start();
    const saved = { ...inherited(host.copy(), a.id()!, {}), here: [b.id()!] };
    const next = room({ game: 'anun', rules: {} }, saved, 'Ann');
    expect(states(next.me.lobby())).toEqual(['Host (away)', 'Ann*', 'Bob', 'Cat (away)']);
    vi.advanceTimersByTime(20_000);
    expect(states(next.me.lobby())).toEqual(['Host (away)', 'Ann*', 'Bob (away)', 'Cat (away)']);
    expect(next.join('Cat').id()).toBe(c.id());
  });

  it('numbers every version of the room, and goes on counting after a reload', () => {
    const { host, me, join } = room();
    join('Ann', ann);
    host.start();
    const seen = last(me).seq;
    host.addBot('smart');
    me.say({ t: 'auto', on: true });
    expect(host.seq).toBeGreaterThan(seen);
    const again = room({ game: 'anun', rules: {} }, savedHost());
    expect(last(again.me).seq).toBeGreaterThanOrEqual(host.seq);
  });

  it('stands still on request, and plays afterwards what has come in meanwhile', () => {
    const { host, me, join } = room({ game: 'anun', rules: { anun: { timer: 10, bluffing: false } } });
    const guest = join('Ann', ann);
    host.start();
    const boxes = [me, guest];
    const turn = (): number => (last(me).view as PlayerView).turn;
    const from = turn();
    expect(last(guest).still).toBe(undefined);
    host.pause();
    expect(last(me).left).toBe(null);
    // Everybody can see why nothing moves.
    expect([last(me).still, last(guest).still]).toEqual([true, true]);
    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(3000);
      guest.say({ t: 'ping' });
    }
    expect(turn()).toBe(from);
    boxes[from]!.say({ t: 'act', action: move(last(boxes[from]!).view as PlayerView) });
    const quiet = last(me).seq;
    vi.advanceTimersByTime(1000);
    expect(last(me).seq).toBe(quiet);
    host.resume();
    const on = last(me).seq;
    expect(on).toBeGreaterThan(quiet);
    expect(last(guest).still).toBe(undefined);
    // And the clock runs again: nobody touches a card now.
    for (let i = 0; i < 6; i++) {
      vi.advanceTimersByTime(3000);
      guest.say({ t: 'ping' });
    }
    expect(last(me).seq).toBeGreaterThan(on);
  });

  it('plays a numbered move once, and a repeated one only while the table is still the same', () => {
    const { host, me, join } = room({ game: 'spies', rules: {} });
    const guest = join('Ann', ann);
    join('Bob', bob);
    host.start();
    const said = (): number => me.views().length - 1;
    const base = { term: 0, version: last(guest).seq };
    const act = (n: number, more = {}) => guest.say({ t: 'act', action: { type: 'say' }, turn: { run: 'r', n, base }, ...more });
    act(1);
    act(1, { again: true });
    expect(said()).toBe(1);
    // Never arrived, and offered again when others have already played on: the player meant another table.
    act(2, { again: true });
    expect(said()).toBe(1);
    // A tab that is too old to number its moves is taken at its word.
    guest.say({ t: 'act', action: { type: 'say' } });
    expect(said()).toBe(2);
    base.version = last(guest).seq;
    act(3, { again: true });
    expect(said()).toBe(3);
  });

  it('takes a move that was made before the change of hosts, as long as the table is still the same', () => {
    const old = room({ game: 'spies', rules: {} });
    const guest = old.join('Ann', ann);
    old.join('Bob', bob);
    old.host.start();
    const base = { term: 0, version: last(guest).seq };
    const next = room({ game: 'spies', rules: {} }, old.host.copy());
    next.host.term = 1;
    const again = next.join('Ann', ann);
    const said = (): number => next.me.views().length;
    const before = said();
    again.say({ t: 'act', action: { type: 'say' }, turn: { run: 'r', n: 1, base }, again: true });
    expect(said()).toBe(before + 1);
    // By now the table has changed, under the new host.
    again.say({ t: 'act', action: { type: 'say' }, turn: { run: 'r', n: 2, base }, again: true });
    expect(said()).toBe(before + 1);
    expect(last(again)).toMatchObject({ term: 1 });
  });

  it('plays what the last host may have missed, in order, and nothing that was meant for an older table', () => {
    const { host, me, join } = room({ game: 'spies', rules: {} });
    const id = join('Ann', ann).id()!;
    join('Bob', bob);
    host.start();
    const version = last(me).seq;
    const turn = (n: number, v = version) => ({ player: id, run: 'r', n, base: { term: 0, version: v }, action: { type: 'say' } });
    const before = me.views().length;
    host.replay([turn(1, version - 1), turn(2), turn(2), turn(3), { ...turn(4), player: 'nobody' }]);
    expect(me.views().length).toBe(before + 2);
  });

  it('says which move the rules have refused', () => {
    const { host, join } = room({ game: 'spies', rules: {} });
    join('Ann', ann);
    const guest = join('Bob', bob);
    host.start();
    guest.say({ t: 'act', action: { type: 'say' }, turn: { run: 'r', n: 7, base: { term: 0, version: 1 } } });
    expect(guest.got.at(-1)).toEqual({ t: 'reject', error: 'notMaster', n: 7 });
  });

  it('never lets anybody take the seat of the host who is sitting in it', () => {
    const { host, me, join } = room();
    join('Ann', ann);
    host.start();
    const twin = join('Host', { token: 'host-token', heir: true });
    expect(twin.got).toEqual([{ t: 'refused', reason: 'elsewhere' }]);
    const before = me.got.length;
    me.say({ t: 'auto', on: true });
    expect(me.got.length).toBeGreaterThan(before);
  });

  it('gets the host up from the table without closing it', () => {
    for (const playing of [false, true]) {
      const { host, join } = room();
      const guest = join('Ann', ann);
      join('Bob', bob);
      if (playing) host.start();
      host.vacate();
      const next = room({ game: 'anun', rules: {} }, inherited(host.copy(), guest.id()!, {}), 'Ann');
      expect(states(next.me.lobby()).filter((n) => !n.includes('Bob'))).toEqual(playing ? ['Host (away)', 'Ann*'] : ['Ann*']);
      // Left on purpose: the seat is free for anybody.
      if (playing) expect(next.join('Cat').id()).toBe(host.copy().seats[0]!.id);
      host.retire();
      expect(guest.got.some((m) => m.t === 'bye')).toBe(false);
      const quiet = guest.got.length;
      guest.say({ t: 'ping' });
      expect(guest.got.length).toBe(quiet);
    }
  });

  it('tells the room about people, their messages and every change', () => {
    const { host, join } = room();
    const news: string[] = [];
    host.watch = { heard: () => {}, changed: () => void news.push('changed'), arrived: (id) => void news.push(`arrived ${id}`), message: (id, m) => void news.push(`${id} ${m.t}`) };
    const guest = join('Ann', ann);
    const id = guest.id()!;
    expect(news).toContain(`arrived ${id}`);
    guest.say({ t: 'pong', n: 3 });
    guest.say({ t: 'mig', m: { t: 'with', host: 'x' } });
    expect(news.slice(-2)).toEqual([`${id} pong`, `${id} mig`]);
    join('Old');
    expect(host.people().map((p) => [p.able, p.gone])).toEqual([[true, false], [true, false], [false, false]]);
    guest.say({ t: 'bye' });
    expect(host.people()).toHaveLength(2);
    host.post(id, { t: 'ping', n: 1 });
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

describe('custom stickers and identity', () => {
  const art = (seed: string) => {
    const data = `data:image/webp;base64,${btoa(seed.repeat(30)).replace(/=+$/, '')}`;
    return { t: 'art', id: stickerId(data), data };
  };
  const kinds = (box: { got: ToGuest[] }) => box.got.filter((m) => m.t === 'art' || m.t === 'sticker').map((m) => m.t);

  it('delivers a picture to every friend once, however often it is thrown', () => {
    const { host, me, join } = room();
    const [ann, bob] = [join('Ann'), join('Bob')];
    host.start();
    const cat = art('cat');
    ann.say(cat);
    for (let s = 0; s <= 30; s++) {
      if ([0, 5, 15, 30].includes(s)) ann.say({ t: 'sticker', s: cat.id });
      vi.advanceTimersByTime(1000);
      for (const p of [ann, bob]) p.say({ t: 'ping' });
    }
    for (const box of [me, bob]) {
      expect(kinds(box)).toEqual(['art', ...Array<string>(4).fill('sticker')]);
      expect(box.got.filter((m) => m.t === 'sticker').at(-1)).toEqual({ t: 'sticker', seat: 1, s: cat.id });
    }
    expect(kinds(ann)).toEqual([]);
  });

  it('passes on one sticker of a player at a time and drops a flood, without silencing anybody else', () => {
    const { host, me, join } = room();
    const [ann, bob] = [join('Ann'), join('Bob')];
    host.start();
    for (let i = 0; i < 20; i++) ann.say({ t: 'sticker', s: i });
    bob.say({ t: 'sticker', s: 3 });
    expect(me.got.filter((m) => m.t === 'sticker')).toEqual([{ t: 'sticker', seat: 1, s: 0 }, { t: 'sticker', seat: 2, s: 3 }]);
    vi.advanceTimersByTime(5000);
    ann.say({ t: 'sticker', s: 7 });
    expect(me.got.filter((m) => m.t === 'sticker').at(-1)).toEqual({ t: 'sticker', seat: 1, s: 7 });
  });

  it('gives the picture to somebody who comes back later, on the next throw', () => {
    const { host, join } = room();
    const ann = join('Ann');
    const bob = join('Bob');
    host.start();
    const cat = art('cat');
    ann.say(cat);
    ann.say({ t: 'sticker', s: cat.id });
    bob.hangUp();
    const again = join('Bob');
    expect(kinds(again)).toEqual([]);
    vi.advanceTimersByTime(5000);
    ann.say({ t: 'sticker', s: cat.id });
    expect(kinds(again)).toEqual(['art', 'sticker']);
  });

  it('ignores forged pictures, unknown ids and a seventeenth sticker', () => {
    const { host, me, join } = room();
    const ann = join('Ann');
    host.start();
    const cat = art('cat');
    ann.say({ ...cat, data: art('dog').data });
    ann.say({ t: 'sticker', s: cat.id });
    ann.say({ t: 'sticker', s: 9999 });
    expect(kinds(me)).toEqual([]);
    const many = Array.from({ length: 17 }, (_, i) => art(`pic${i}`));
    many.forEach((a) => ann.say(a));
    // What nobody gets to see does not cost the player a pause either.
    ann.say({ t: 'sticker', s: many[16]!.id });
    expect(kinds(me)).toEqual([]);
    ann.say({ t: 'sticker', s: many[15]!.id });
    expect(kinds(me)).toEqual(['art', 'sticker']);
  });

  it('shows everybody the frame, title, level and medal, and nothing invented', () => {
    const { me, join } = room();
    const ann = join('Ann');
    const base = { name: 'Ann', avatar: 'p3', back: 'tide' };
    ann.say({ t: 'profile', profile: { ...base, frame: 'neon', title: 'stackSurvivor', level: 12, medal: { id: 'stack', tier: 2 } } });
    expect(me.lobby().seats[1]).toMatchObject({ avatar: 'p3', frame: 'neon', title: 'stackSurvivor', level: 12, medal: { id: 'stack', tier: 2 } });
    ann.say({ t: 'profile', profile: { ...base, avatar: 'p99', frame: '<b>', title: 'king', level: 1e9, medal: { id: 'stack', tier: 7 } } });
    expect(me.lobby().seats[1]).toMatchObject({ avatar: 'p0', frame: 'none', title: 'rookie', level: 99, medal: null });
  });
});

describe('designs across versions', () => {
  it('shows a new card back and call to everybody who knows them, and an old back to everybody else', () => {
    const { me, join } = room();
    const ann = join('Ann');
    ann.say({ t: 'profile', profile: { ...profile('Ann'), back: wireBack('tarot'), style: { back: 'tarot', call: 'horn', shout: 'neon' } } });
    const seat = me.lobby().seats[1]!;
    expect(OLD_BACKS).toContain(seat.back);
    expect(backOf(seat)).toBe('tarot');
    expect(callOf(seat)).toBe('horn');
    expect(shoutOf(seat)).toBe('neon');
  });

  it('seats a guest whose tab is older than calls and new backs', () => {
    const { me, join } = room();
    join('Ann');
    const seat = me.lobby().seats[1]!;
    expect(seat.style).toBeUndefined();
    expect(backOf(seat)).toBe('ember');
    expect(callOf(seat)).toBe('fanfare');
  });

  it('leaves nothing of a bot’s design behind when such a guest takes over its seat', () => {
    const { host, me, join } = room();
    host.addBot('smart');
    host.start();
    join('Ann');
    const seat = me.lobby().seats.find((s) => s.name === 'Ann')!;
    expect(backOf(seat)).toBe('ember');
    expect(callOf(seat)).toBe('fanfare');
  });

  it('drops a back or a call it has never heard of', () => {
    const { me, join } = room();
    const ann = join('Ann');
    ann.say({ t: 'profile', profile: { ...profile('Ann'), back: 'tide', style: { back: 'hologram', call: 'airhorn', shout: 'laser' as never, extra: 'x'.repeat(9000) } } });
    const seat = me.lobby().seats[1]!;
    expect(backOf(seat)).toBe('tide');
    expect(callOf(seat)).toBe('fanfare');
    expect(shoutOf(seat)).toBe('mix');
    expect(JSON.stringify(seat)).not.toContain('xxx');
    // A lobby from a newer host is read just as carefully.
    expect(backOf({ ...seat, back: 'hologram' as never })).toBe('ember');
  });

  it('gives every new back a stand-in that every version can draw, bots included', () => {
    expect(OLD_BACKS).toEqual(BACKS.slice(0, 6));
    for (const id of BACKS) expect(OLD_BACKS).toContain(wireBack(id));
    const { host, me } = room();
    for (let i = 0; i < 11; i++) host.addBot('smart');
    for (const seat of me.lobby().seats) {
      expect(OLD_BACKS).toContain(seat.back);
      expect(BACKS).toContain(backOf(seat));
      if (!seat.bot) continue;
      expect(SKINS).toContain(skinOf(seat));
      // What has to be earned stays with those who earned it.
      for (const gate of [gateOf('back', backOf(seat)), FRAMES.find((f) => f.id === seat.frame)]) expect(isAward(gate)).toBe(false);
    }
  });

  it('tells everybody which deck a player plays with, and nothing where that is not known', () => {
    const { me, join } = room();
    const ann = join('Ann');
    expect(skinOf(me.lobby().seats[1]!)).toBeNull();
    ann.say({ t: 'profile', profile: { ...profile('Ann'), style: { skin: 'tarot' } } });
    expect(skinOf(me.lobby().seats[1]!)).toBe('tarot');
    ann.say({ t: 'profile', profile: { ...profile('Ann'), style: { skin: 'hologram' as never } } });
    expect(skinOf(me.lobby().seats[1]!)).toBeNull();
  });
});

describe('a card back that a player has made', () => {
  const cover = `data:image/webp;base64,${'B'.repeat(400)}`;
  const covers = (got: ToGuest[]) => got.filter((m) => m.t === 'cover');

  it('is sent once to everybody at the table, and to whoever comes later', () => {
    const { me, join } = room();
    const ann = join('Ann');
    ann.say({ t: 'profile', profile: { ...profile('Ann'), cover } });
    ann.say({ t: 'profile', profile: { ...profile('Ann'), level: 3, cover } });
    const bob = join('Bob');
    for (const box of [me, ann, bob]) expect(covers(box.got)).toEqual([{ t: 'cover', id: ann.id(), data: cover }]);
    // The lobby goes out all the time, so it only carries the name of the picture.
    const seat = bob.lobby().seats[1]!;
    expect(coverOf(seat)).toBe(stickerId(cover));
    expect(JSON.stringify(seat)).not.toContain('BBBB');
  });

  it('comes off again', () => {
    const { me, join } = room();
    const ann = join('Ann');
    ann.say({ t: 'profile', profile: { ...profile('Ann'), cover } });
    ann.say({ t: 'profile', profile: profile('Ann') });
    expect(coverOf(me.lobby().seats[1]!)).toBeNull();
    expect(covers(join('Bob').got)).toEqual([]);
  });

  it('has to be a small picture, and nobody can name one they have not sent', () => {
    const { me, join } = room();
    const ann = join('Ann');
    for (const bad of ['https://example.com/a.webp', 'data:image/svg+xml;base64,AAAA', `data:image/webp;base64,${'B'.repeat(200_000)}`, 7]) {
      ann.say({ t: 'profile', profile: { ...profile('Ann'), cover: bad, style: { back: 'tide', cover: stickerId(cover) } } });
      expect(coverOf(me.lobby().seats[1]!)).toBeNull();
      expect(backOf(me.lobby().seats[1]!)).toBe('tide');
    }
    expect(covers(me.got)).toEqual([]);
  });
});

describe('the sign of somebody whose turns play themselves', () => {
  const tag = (l: LobbyState, name: string) => l.seats.find((s) => s.name === name)!.isLazyAuto;
  const playing = () => {
    const r = room();
    const ann = r.join('Ann');
    const bob = r.join('Bob');
    r.host.start();
    return { ...r, ann, bob };
  };

  it('is shown to everybody and taken away again', () => {
    const { me, ann, bob } = playing();
    expect(tag(bob.lobby(), 'Ann')).toBeUndefined();
    ann.say({ t: 'auto', on: true });
    for (const box of [me, ann, bob]) expect(tag(box.lobby(), 'Ann')).toBe(true);
    expect(tag(bob.lobby(), 'Bob')).toBeUndefined();
    ann.say({ t: 'auto', on: false });
    expect(tag(bob.lobby(), 'Ann')).toBeUndefined();
  });

  it('is only sent on when it changes, and ignored when it makes no sense', () => {
    const { host, bob, ann } = playing();
    const lobbies = () => bob.got.filter((m) => m.t === 'lobby').length;
    const before = lobbies();
    ann.say({ t: 'auto', on: false });
    ann.say({ t: 'auto', on: 'yes' });
    ann.say({ t: 'auto' });
    expect(lobbies()).toBe(before);
    host.backToLobby();
    const idle = lobbies();
    ann.say({ t: 'auto', on: true });
    expect(lobbies()).toBe(idle);
  });

  it('does not outlive the match, the connection or the player', () => {
    const { bob, ann } = playing();
    ann.say({ t: 'auto', on: true });
    ann.hangUp();
    expect(tag(bob.lobby(), 'Ann')).toBeUndefined();
    const back = room();
    const cat = back.join('Cat');
    back.host.start();
    cat.say({ t: 'auto', on: true });
    back.host.backToLobby();
    expect(tag(cat.lobby(), 'Cat')).toBeUndefined();
  });
});

describe('the sign of somebody whose game is still loading', () => {
  const tag = (l: LobbyState, name: string) => l.seats.find((s) => s.name === name)!.isLoading;

  it('is shown to everybody, in the lobby and during a match, and taken away again', () => {
    const { host, me, join } = room();
    const [ann, bob] = [join('Ann'), join('Bob')];
    expect(tag(bob.lobby(), 'Ann')).toBeUndefined();
    ann.say({ t: 'loading', on: true });
    for (const box of [me, ann, bob]) expect(tag(box.lobby(), 'Ann')).toBe(true);
    host.start();
    ann.say({ t: 'loading', on: false });
    expect(tag(bob.lobby(), 'Ann')).toBeUndefined();
  });

  it('is only sent on when it changes, and ignored when it makes no sense', () => {
    const { join } = room();
    const [ann, bob] = [join('Ann'), join('Bob')];
    const lobbies = () => bob.got.filter((m) => m.t === 'lobby').length;
    const before = lobbies();
    for (const on of [false, 'yes', undefined]) ann.say({ t: 'loading', on });
    expect(lobbies()).toBe(before);
  });

  it('does not outlive the connection', () => {
    const { join } = room();
    const [ann, bob] = [join('Ann'), join('Bob')];
    ann.say({ t: 'loading', on: true });
    ann.hangUp();
    expect(tag(bob.lobby(), 'Ann')).toBeUndefined();
    const again = join('Ann');
    expect(tag(again.lobby(), 'Ann')).toBeUndefined();
  });
});

/* ------------------------------------------------------------ the evening */

/** Ends as soon as somebody says so, in the order of the seats. */
interface Race {
  over: boolean;
  players: number;
}
const race = (id: string, extra: Partial<GameCore<Race, { type: 'end' } | { type: 'dull' }, never, Race, object>> = {}): GameCore<Race, { type: 'end' } | { type: 'dull' }, never, Race, object> => ({
  id,
  minPlayers: 2,
  maxPlayers: 4,
  defaultRules: {},
  cleanRules: () => ({}),
  create: ({ players }) => ({ state: { over: false, players }, events: [] }),
  reduce: (s, a) => (a.type === 'end' ? { state: { ...s, over: true }, events: [] } : { state: s, events: [] }),
  claim: (raw) => raw as { type: 'end' },
  viewFor: (s) => s,
  eventsFor: (e) => e,
  seconds: () => 0,
  driver: () => ({ update: () => {}, stop: () => {} }),
  result: (s) => (s.over ? { places: [1, 2, 3, 4].slice(0, s.players) } : null),
  ...extra,
});

describe('the score of the evening', () => {
  const races: Shelf = { cores: { race: race('race'), dash: race('dash'), calm: race('calm', { result: (s) => (s.over ? { places: null } : null) }), duo: race('duo', { minPlayers: 4 }) }, planned: [] };
  const open = (saved: ReturnType<typeof savedHost> = null) => room({ game: 'race', rules: {} }, saved, 'Host', races);
  const end = (r: ReturnType<typeof open>) => {
    r.host.start();
    r.me.say({ t: 'act', action: { type: 'end' } });
  };

  it('is told to everybody when a match is over, without any secret', () => {
    const r = open();
    const ann = r.join('Ann', { token: 'ann-secret', player: 'ann-player' });
    expect(ann.lobby().night).toBeUndefined();
    r.host.start();
    expect(ann.lobby().night).toBeUndefined();
    r.me.say({ t: 'act', action: { type: 'end' } });
    const { night } = ann.lobby();
    expect(night).toMatchObject({ matches: 1, fresh: true, rows: [{ name: 'Host', points: 3, place: 1, last: 3 }, { name: 'Ann', points: 0, place: 2 }] });
    expect(night!.rows[1]!.id).toBe(ann.id());
    expect(JSON.stringify(ann.got)).not.toMatch(/ann-secret|ann-player|host-token/);
  });

  it('goes on over several matches and games, and counts each one once', () => {
    const r = open();
    r.join('Ann');
    end(r);
    r.me.say({ t: 'act', action: { type: 'end' } });
    expect(r.me.lobby().night!.matches).toBe(1);
    r.host.start();
    expect(r.me.lobby().night).toMatchObject({ matches: 1, fresh: false });
    r.host.backToLobby();
    r.host.selectGame('dash');
    end(r);
    expect(r.me.lobby().night).toMatchObject({ matches: 2, fresh: true, rows: [{ points: 6, wins: 2 }, { points: 0 }] });
  });

  it('is not touched by a match nobody can win', () => {
    const r = open();
    r.join('Ann');
    r.host.selectGame('calm');
    end(r);
    expect(r.me.lobby().night).toBeUndefined();
  });

  it('comes back after the host reloads, and does not count the same match again', () => {
    const r = open();
    r.join('Ann');
    end(r);
    r.host.suspend();
    const again = open(savedHost());
    again.me.say({ t: 'act', action: { type: 'end' } });
    expect(again.me.lobby().night).toMatchObject({ matches: 1, rows: [{ points: 3 }, { points: 0 }] });
  });

  it('moves on to the next host', () => {
    const r = open();
    const ann = r.join('Ann', { token: 'ann', player: 'ann', heir: true });
    end(r);
    const copy = JSON.parse(JSON.stringify(r.host.copy())) as NonNullable<ReturnType<typeof savedHost>>;
    const next = open(inherited(copy, ann.id()!, {}));
    expect(next.me.lobby().night).toMatchObject({ matches: 1, rows: [{ name: 'Host', points: 3 }, { points: 0 }] });
  });

  it('is closed by the host and begins anew with the next match', () => {
    const r = open();
    const ann = r.join('Ann');
    r.host.closeNight(true);
    expect(ann.lobby().night).toBeUndefined();
    end(r);
    r.host.closeNight(true);
    expect(ann.lobby().night).toMatchObject({ done: true, matches: 1 });
    r.host.closeNight(false);
    expect(ann.lobby().night!.done).toBe(false);
    r.host.closeNight(true);
    r.host.start();
    expect(ann.lobby().night).toBeUndefined();
  });

  it('gives nothing to a player who has been removed', () => {
    const r = open();
    const ann = r.join('Ann');
    r.host.start();
    r.host.kick(ann.id()!);
    r.me.say({ t: 'act', action: { type: 'end' } });
    expect(r.me.lobby().night!.rows.map((x) => x.name)).toEqual(['Host']);
  });

  describe('and what comes next', () => {
    it('takes votes for the same game only once the match is over', () => {
      const r = open();
      const ann = r.join('Ann');
      const vote = (game: string | null) => ann.say({ t: 'vote', game });
      const mine = () => ann.lobby().seats[1]!.vote;
      vote('race');
      expect(mine()).toBeNull();
      r.host.start();
      vote('race');
      expect(mine()).toBeNull();
      r.me.say({ t: 'act', action: { type: 'end' } });
      vote('race');
      expect(mine()).toBe('race');
      // It has been heard: the match goes on.
      r.host.start();
      expect(mine()).toBeNull();
    });

    it('forgets such a vote on the way to the lobby, and keeps the others', () => {
      const r = open();
      const [ann, bob] = [r.join('Ann'), r.join('Bob')];
      end(r);
      ann.say({ t: 'vote', game: 'race' });
      bob.say({ t: 'vote', game: 'dash' });
      r.host.backToLobby();
      expect(r.me.lobby().seats.map((s) => s.vote)).toEqual([null, null, 'dash']);
    });

    it('leads straight into another game, without a look at the lobby', () => {
      const r = open();
      const ann = r.join('Ann');
      end(r);
      ann.say({ t: 'vote', game: 'dash' });
      const from = ann.got.length;
      r.host.next('dash');
      const heard = ann.got.slice(from);
      expect(heard.filter((m) => m.t === 'lobby').every((m) => m.t === 'lobby' && m.lobby.playing)).toBe(true);
      expect(heard.filter((m) => m.t === 'game').at(-1)).toMatchObject({ game: 'dash' });
      expect(ann.lobby()).toMatchObject({ game: 'dash', playing: true, night: { matches: 1, fresh: false } });
      expect(ann.lobby().seats[1]!.vote).toBeNull();
    });

    it('stops in the lobby when the other game cannot start with these people', () => {
      const r = open();
      const ann = r.join('Ann');
      end(r);
      r.host.next('duo');
      expect(ann.lobby()).toMatchObject({ game: 'duo', playing: false });
    });

    it('does nothing in the middle of a match', () => {
      const r = open();
      const ann = r.join('Ann');
      r.host.start();
      r.host.next('dash');
      expect(ann.lobby()).toMatchObject({ game: 'race', playing: true });
    });
  });
});
