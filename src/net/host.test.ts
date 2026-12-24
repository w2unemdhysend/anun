import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHELF, type Shelf } from '../games/cores';
import { chooseAction, type PlayerView } from '../games/anun/engine';
import type { GameCore } from '../games/types';
import type { HostPort, Link } from './adapter';
import { HostGame, savedHost } from './host';
import { stickerId } from '../stickers/custom';
import { backOf, callOf, OLD_BACKS, PROTOCOL, wireBack, type LobbyState, type Profile, type ToGuest } from './protocol';
import { BACKS } from '../scene/palette';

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

function room(setup: ConstructorParameters<typeof HostGame>[2] = { game: 'anun', rules: {} }, saved: ReturnType<typeof savedHost> = null) {
  let arrive: (l: Link) => void = () => {};
  const port: HostPort = { onGuest: (cb) => void (arrive = cb), close: () => {} };
  const host = new HostGame('ROOM42', port, setup, saved, shelf);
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
  const say = host.attachLocal('host-token', profile('Host'), me.take);
  /** `who` is what a tab says about itself. Older tabs send a token and nothing else. */
  const join = (name: string, who: { token: string; player?: string } = { token: name }) => {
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

  it('delivers a picture to every friend once, however fast it is thrown', () => {
    const { host, me, join } = room();
    const [ann, bob] = [join('Ann'), join('Bob')];
    host.start();
    const cat = art('cat');
    ann.say(cat);
    for (let i = 0; i < 20; i++) ann.say({ t: 'sticker', s: cat.id });
    for (const box of [me, bob]) {
      expect(kinds(box)).toEqual(['art', ...Array<string>(20).fill('sticker')]);
      expect(box.got.filter((m) => m.t === 'sticker').at(-1)).toEqual({ t: 'sticker', seat: 1, s: cat.id });
    }
    expect(kinds(ann)).toEqual([]);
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
    many.forEach((a) => ann.say({ t: 'sticker', s: a.id }));
    expect(me.got.filter((m) => m.t === 'sticker')).toHaveLength(16);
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
    ann.say({ t: 'profile', profile: { ...profile('Ann'), back: wireBack('tarot'), style: { back: 'tarot', call: 'horn' } } });
    const seat = me.lobby().seats[1]!;
    expect(OLD_BACKS).toContain(seat.back);
    expect(backOf(seat)).toBe('tarot');
    expect(callOf(seat)).toBe('horn');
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
    ann.say({ t: 'profile', profile: { ...profile('Ann'), back: 'tide', style: { back: 'hologram', call: 'airhorn', extra: 'x'.repeat(9000) } } });
    const seat = me.lobby().seats[1]!;
    expect(backOf(seat)).toBe('tide');
    expect(callOf(seat)).toBe('fanfare');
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
    }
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
