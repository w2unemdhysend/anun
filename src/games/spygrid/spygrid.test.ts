import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostPort, Link } from '../../net/adapter';
import { HostGame, savedHost } from '../../net/host';
import { PROTOCOL, type LobbyState, type Profile, type ToGuest } from '../../net/protocol';
import { botsKnow, chooseClue, chooseGuess } from './bots';
import { checkClue } from './clue';
import { spygrid } from './core';
import { customWords, dealKey, dealWords, sizeOf } from './deal';
import { applyAction, BLACK, createMatch, DEFAULT_RULES, ENDLESS, guessLimit, NEUTRAL, viewFor, type Action, type Color, type GameEvent, type GameState, type Mode, type PlayerView, type Role, type Rules, type Size } from './engine';
import { seating } from './seats';
import { IDEAS, PACKS } from './words';

const rules = (r: Partial<Rules> = {}): Rules => ({ ...DEFAULT_RULES, ...r });
const DUEL: Role[] = ['c0', 'a0', 'a0', 'c1', 'a1'];
const match = (r: Partial<Rules> = {}, roles: (Role | null)[] = DUEL, seed = 7): GameState => createMatch({ players: roles.length, rules: rules(r), seed, roles, lang: 'en', past: { used: [], first: 5 } }).state;

function play(s: GameState, ...actions: Action[]): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (const a of actions) {
    const r = applyAction(s, a);
    if ('error' in r) throw new Error(`${a.type}: ${r.error}`);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}
const errorOf = (s: GameState, a: Action): string | null => {
  const r = applyAction(s, a);
  return 'error' in r ? r.error : null;
};
/** Hidden tiles of one colour. */
const tiles = (s: GameState, color: Color): number[] => s.key.flatMap((c, i) => (c === color && !s.open[i] ? [i] : []));
const clue = (s: GameState, count: number, word = 'Qwx'): Action => ({ type: 'clue', seat: s.players.indexOf(`c${s.team}`), word, count });
const turn = (s: GameState, tile: number): Action[] => {
  const seat = s.players.indexOf(`a${s.team}`);
  return [{ type: 'vote', seat, tile }, { type: 'reveal', seat, tile }];
};

describe('keycards', () => {
  const count = (key: Color[]): number[] => [0, 1, 2, NEUTRAL, BLACK].map((c) => key.filter((k) => k === c).length);
  it.each<[Mode, Size, number[]]>([
    ['duel', 4, [6, 5, 0, 4, 1]],
    ['duel', 5, [9, 8, 0, 7, 1]],
    ['duel', 6, [13, 12, 0, 10, 1]],
    ['trio', 4, [4, 3, 3, 5, 1]],
    ['trio', 5, [6, 5, 5, 8, 1]],
    ['trio', 6, [9, 8, 8, 10, 1]],
    ['coop', 4, [6, 0, 0, 9, 1]],
    ['coop', 5, [10, 0, 0, 14, 1]],
    ['coop', 6, [15, 0, 0, 20, 1]],
  ])('%s on a %ix%i board', (mode, size, expected) => {
    expect(count(dealKey({ mode, size, blacks: 1 }, 0))).toEqual(expected);
    const hard = [...expected];
    hard[3]!--;
    hard[4]!++;
    expect(count(dealKey({ mode, size, blacks: 2 }, 0))).toEqual(hard);
    const s = match({ mode, size }, mode === 'coop' ? ['c0', 'a0'] : ['c0', 'a0', 'c1', 'a1', 'c2', 'a2']);
    expect(s.words).toHaveLength(size * size);
    expect(new Set(s.words).size).toBe(size * size);
    // The team that starts has the longest list.
    expect(tiles(s, s.first).length).toBe(Math.max(...expected.slice(0, 3)));
  });
});

describe('a turn', () => {
  it('goes from the captain’s clue to the agents’ guesses, N + 1 of them at most', () => {
    const s = match();
    expect(errorOf(s, { type: 'clue', seat: 1, word: 'Qwx', count: 1 })).toBe('notYourTurn');
    expect(errorOf(s, { type: 'clue', seat: 3, word: 'Qwx', count: 1 })).toBe('notYourTurn');
    expect(errorOf(s, { type: 'vote', seat: 1, tile: 0 })).toBe('wrongPhase');
    const mine = tiles(s, 0);
    const told = play(s, clue(s, 2)).state;
    expect(errorOf(told, { type: 'vote', seat: 0, tile: mine[0]! })).toBe('notYourTurn');
    expect(errorOf(told, { type: 'reveal', seat: 1, tile: mine[0]! })).toBe('voteFirst');

    const two = play(told, ...turn(told, mine[0]!), ...turn(told, mine[1]!));
    expect(two.state).toMatchObject({ phase: 'guess', team: 0, hits: 2 });
    const three = play(two.state, ...turn(two.state, mine[2]!));
    expect(three.events).toContainEqual(expect.objectContaining({ t: 'reveal', hits: 3, sweep: true }));
    expect(three.events).toContainEqual({ t: 'turn', team: 1, reason: 'limit' });
    expect(three.state).toMatchObject({ phase: 'clue', team: 1, clue: null });
  });

  it('knows no limit for 0 and for endless', () => {
    expect([0, 1, 9, ENDLESS].map(guessLimit)).toEqual([null, 2, 10, null]);
    for (const n of [0, ENDLESS]) {
      let s = match();
      s = play(s, clue(s, n)).state;
      for (const tile of tiles(s, 0).slice(0, 8)) s = play(s, ...turn(s, tile)).state;
      expect(s).toMatchObject({ phase: 'guess', hits: 8 });
    }
  });

  it('ends on a neutral word, on a rival’s word, and when the agents stop', () => {
    const s = match();
    const told = play(s, clue(s, 3)).state;
    const neutral = play(told, ...turn(told, tiles(told, NEUTRAL)[0]!));
    expect(neutral.state).toMatchObject({ team: 1, phase: 'clue' });
    expect(neutral.events).toContainEqual({ t: 'turn', team: 1, reason: 'neutral' });
    const gift = play(told, ...turn(told, tiles(told, 1)[0]!));
    expect(gift.events).toContainEqual({ t: 'turn', team: 1, reason: 'enemy' });
    expect(viewFor(gift.state, 1).teams.map((t) => t.left)).toEqual([9, 7]);
    expect(play(told, { type: 'end', seat: 2 }).state).toMatchObject({ team: 1, phase: 'clue' });
    // Out of time without a clue: the turn simply passes.
    expect(play(s, { type: 'timeout' }).state).toMatchObject({ team: 1, phase: 'clue', log: [{ team: 0, word: null }] });
  });

  it('is won by the last word, even when a rival turns it over', () => {
    let s = match();
    s = { ...s, open: s.key.map((c, i) => (c === 1 ? i !== tiles(s, 1)[0] : false)) };
    s = play(s, clue(s, 1)).state;
    const r = play(s, ...turn(s, tiles(s, 1)[0]!));
    expect(r.state.outcome).toEqual({ winner: 1, reason: 'words' });
    expect(errorOf(r.state, clue(r.state, 1))).toBe('wrongPhase');
  });

  it('counts one vote per agent and lets it move and go', () => {
    let s = match();
    s = play(s, clue(s, 1), { type: 'vote', seat: 1, tile: 4 }, { type: 'vote', seat: 2, tile: 4 }, { type: 'vote', seat: 1, tile: 9 }).state;
    expect([1, 2].map((i) => viewFor(s, 0).votes[i])).toEqual([9, 4]);
    s = play(s, { type: 'vote', seat: 1, tile: null }).state;
    expect(viewFor(s, 3).votes[1]).toBeNull();
  });
});

describe('the Black Signal', () => {
  it('loses a two-team match on the spot', () => {
    let s = match();
    s = play(s, clue(s, 1)).state;
    expect(play(s, ...turn(s, tiles(s, BLACK)[0]!)).state.outcome).toEqual({ winner: 1, reason: 'black' });
  });

  it('puts one of three teams out and lets the other two finish', () => {
    let s = match({ mode: 'trio', blacks: 2 }, ['c0', 'a0', 'c1', 'a1', 'a1', 'c2', 'a2']);
    s = play(s, clue(s, 1)).state;
    const hit = play(s, ...turn(s, tiles(s, BLACK)[0]!));
    expect(hit.events).toContainEqual({ t: 'out', team: 0 });
    expect(hit.state).toMatchObject({ team: 1, phase: 'clue', out: [true, false, false], outcome: null });
    // The turn now goes back and forth between the two that are left.
    s = play(hit.state, { type: 'timeout' }, { type: 'timeout' }).state;
    expect(s.team).toBe(1);
    // Words of the team that is out belong to nobody: they end the turn and win nothing.
    s = { ...s, open: s.key.map((c, i) => c === 0 && i !== tiles(s, 0)[0]) };
    s = play(s, clue(s, 1)).state;
    expect(play(s, ...turn(s, tiles(s, 0)[0]!)).state).toMatchObject({ team: 2, outcome: null });
    const last = play(s, ...turn(s, tiles(s, BLACK)[0]!));
    expect(last.state.outcome).toEqual({ winner: 2, reason: 'black' });
  });

  it('and an empty turn budget both end a co-op match', () => {
    let s = match({ mode: 'coop' }, ['c0', 'a0']);
    expect(s.turns).toBe(6);
    const told = play(s, clue(s, 1)).state;
    expect(play(told, ...turn(told, tiles(told, BLACK)[0]!)).state.outcome).toEqual({ winner: null, reason: 'black' });
    for (let i = 0; i < 6; i++) s = play(s, { type: 'timeout' }).state;
    expect(s.outcome).toEqual({ winner: null, reason: 'turns' });
  });
});

describe('clues', () => {
  const board = ['Bridge', 'Key', 'Sun', 'Inside Joke'];
  it.each([
    ['', 'clueEmpty'],
    ['two words', 'clueWords'],
    ['Bridge', 'clueOnBoard'],
    ['bridgehead', 'clueOnBoard'],
    ['rid', 'clueOnBoard'],
    ['key-board', 'clueOnBoard'],
    ['joke', 'clueOnBoard'],
    ['no!', 'clueForm'],
    ['x'.repeat(25), 'clueLong'],
  ])('refuses "%s"', (word, error) => expect(checkClue(word, board, 'en')).toMatchObject({ error }));

  it('accepts one honest word, and words that are already face up', () => {
    expect(checkClue('  Ocean ', board, 'en')).toEqual({ word: 'Ocean' });
    expect(checkClue('п’ять', ['Міст'], 'uk')).toEqual({ word: 'п’ять' });
    let s = match();
    const word = s.words[tiles(s, 0)[0]!]!;
    expect(errorOf(s, clue(s, 1, word))).toBe('clueOnBoard');
    s = { ...s, open: s.words.map((w) => w === word) };
    // Other words on this board do not contain it.
    expect(errorOf(s, clue(s, 1, word))).toBeNull();
  });

  it('sees through a Ukrainian ending', () => {
    expect(checkClue('хвилі', ['Хвиля'], 'uk')).toMatchObject({ error: 'clueOnBoard', with: 'Хвиля' });
    expect(checkClue('море', ['Хвиля'], 'uk')).toEqual({ word: 'море' });
  });

  it.each([-1, 1.5, 11, Number.NaN])('refuses %s as a number', (n) => {
    const s = match();
    expect(errorOf(s, clue(s, n))).toBe('badCount');
  });
});

describe('words', () => {
  it.each(['en', 'uk'] as const)('has 450+ different single words in %s', (lang) => {
    const all = Object.values(PACKS[lang]).flat();
    expect(all.length).toBeGreaterThanOrEqual(450);
    expect(new Set(all.map((w) => w.toLowerCase())).size).toBe(all.length);
    expect(all.filter((w) => !(lang === 'en' ? /^[A-Z][a-z]{1,9}$/ : /^[А-ЩЬЮЯҐЄІЇ][а-щьюяґєії’]{1,9}$/).test(w))).toEqual([]);
    // Bots can make something of every word.
    expect(all.filter((w) => !IDEAS[lang].some((i) => i.words.has(w.toLowerCase().replace('’', ''))))).toEqual([]);
  });

  it('never repeats a word before the chosen packs are used up', () => {
    const r = rules({ packs: ['scifi'], size: 5 });
    const pool = PACKS.uk.scifi.length;
    let past: unknown;
    const seen: string[] = [];
    for (let i = 0; seen.length + 25 <= pool; i++) {
      const { state } = createMatch({ players: 4, rules: { ...r, lang: 'uk' }, seed: i, roles: ['c0', 'a0', 'c1', 'a1'], past });
      seen.push(...state.words);
      past = spygrid.memory!(state);
    }
    expect(new Set(seen).size).toBe(seen.length);
    // The next board takes what is left first, and still has no word twice.
    const { state } = createMatch({ players: 4, rules: { ...r, lang: 'uk' }, seed: 99, roles: ['c0', 'a0', 'c1', 'a1'], past });
    expect(new Set(state.words).size).toBe(25);
    expect(PACKS.uk.scifi.filter((w) => !seen.includes(w)).every((w) => state.words.includes(w))).toBe(true);
  });

  it('mixes the friends’ own words in, or plays with nothing else', () => {
    const custom = Array.from({ length: 40 }, (_, i) => `жарт ${i}`).join(', ');
    const own = (r: Partial<Rules>): number => dealWords(rules({ custom, ...r }), 'uk', [], Math.random).words.filter((w) => w.startsWith('Жарт')).length;
    expect(own({ packs: ['classic'] })).toBe(13);
    expect(own({ packs: [] })).toBe(25);
    expect(dealWords(rules({ custom: 'one, two', packs: [] }), 'en', [], Math.random).words).toHaveLength(25);
    expect(customWords('a\n Cat ,cat;; <b>dog</b>\n')).toEqual(['Cat', 'Bdogb']);
    expect(spygrid.cleanRules({ packs: [], custom: '' })).toEqual(DEFAULT_RULES);
  });
});

describe('what a seat may know', () => {
  const roles: (Role | null)[] = ['c0', 'a0', 'c1', 'a1', null, 'watch'];
  const wire = (s: GameState, seat: number): string => JSON.stringify(viewFor(s, seat));
  /** The same board with two hidden colours changed places. */
  const swapped = (s: GameState): GameState => {
    const [a, b] = [tiles(s, 0)[0]!, tiles(s, BLACK)[0]!];
    return { ...s, key: s.key.map((c, i) => (i === a ? s.key[b]! : i === b ? s.key[a]! : c)) };
  };

  it('is the key for captains and nothing about it for anybody else', () => {
    let s = match({}, roles);
    s = play(s, clue(s, 2)).state;
    s = play(s, ...turn(s, tiles(s, 0)[0]!)).state;
    const other = swapped(s);
    for (const seat of [0, 2]) {
      expect(viewFor(s, seat).key).toEqual(s.key);
      expect(wire(s, seat)).not.toBe(wire(other, seat));
    }
    // If a hidden colour had any way out, these two would differ.
    for (const seat of [1, 3, 4, 5, 9]) {
      expect(viewFor(s, seat).key).toBeNull();
      expect(viewFor(s, seat).tiles.filter((c) => c !== null)).toHaveLength(1);
      expect(wire(s, seat)).toBe(wire(other, seat));
    }
  });

  it('includes the key for a spectator who asks, and then no way onto a team', () => {
    const s = match({}, roles);
    expect(errorOf(s, { type: 'peek', seat: 1 })).toBe('cannotPeek');
    const peeked = play(s, { type: 'peek', seat: 4 }).state;
    expect(viewFor(peeked, 4)).toMatchObject({ key: s.key, canSit: false });
    expect(errorOf(peeked, { type: 'sit', seat: 4, role: 'a0' })).toBe('cannotSit');
    // Somebody who came late might be that very spectator in a new tab.
    expect(errorOf(peeked, { type: 'sit', seat: 6, role: 'a0' })).toBe('cannotSit');
    expect(errorOf(peeked, { type: 'sit', seat: 5, role: 'c0' })).toBe('cannotSit');
    const joined = play(peeked, { type: 'sit', seat: 5, role: 'a1' }).state;
    expect(viewFor(joined, 5)).toMatchObject({ role: 'a1', key: null });
    expect(errorOf(joined, { type: 'peek', seat: 5 })).toBe('cannotPeek');
  });

  it('is everything once the match is over', () => {
    let s = match({}, roles);
    s = play(s, clue(s, 1)).state;
    s = play(s, ...turn(s, tiles(s, BLACK)[0]!)).state;
    expect(viewFor(s, 1).key).toEqual(s.key);
  });

  it('never lets a guest stop the clock or speak for another seat', () => {
    expect(spygrid.claim({ type: 'timeout' }, 1, true)).toBeNull();
    expect(spygrid.claim({ type: 'clue', seat: 0, word: 'x', count: 1 }, 3, false)).toEqual({ type: 'clue', seat: 3, word: 'x', count: 1 });
  });
});

describe('teams', () => {
  const sizes = (roles: (string | null)[]): number[] => [0, 1, 2].map((t) => roles.filter((r) => r === `c${t}` || r === `a${t}`).length);
  it.each<[string, Mode, (string | null)[]]>([
    ['3v2', 'duel', ['c0', 'a0', 'a0', 'c1', 'a1']],
    ['4v2', 'duel', ['c0', 'a0', 'a0', 'a0', 'c1', 'a1']],
    ['5v4', 'duel', ['c0', 'a0', 'a0', 'a0', 'a0', 'c1', 'a1', 'a1', 'a1']],
    ['3v2v4', 'trio', ['c0', 'a0', 'a0', 'c1', 'a1', 'c2', 'a2', 'a2', 'a2']],
  ])('%s may start as they are', (_, mode, roles) => expect(seating.missing(rules({ mode }), roles)).toEqual([]));

  it('are missing only a captain or a first agent', () => {
    expect(seating.missing(rules(), ['c0', 'a0', 'c1', null, 'watch'])).toEqual(['a1']);
    expect(seating.missing(rules({ mode: 'coop' }), ['a0'])).toEqual(['c0']);
  });

  it.each([2, 3, 5, 7, 9, 11, 12])('of %i people are mixed evenly, and whoever watches keeps watching', (n) => {
    for (const mode of ['duel', 'trio'] as const) {
      const out = seating.arrange(rules({ mode }), 'shuffle', [...Array<null>(n).fill(null), 'watch'], Math.random);
      const s = sizes(out).slice(0, mode === 'duel' ? 2 : 3);
      expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
      expect(out.at(-1)).toBe('watch');
      for (const t of s.keys()) if (s[t]) expect(out.filter((r) => r === `c${t}`)).toHaveLength(1);
    }
  });

  it('are evened out by moving as few people as possible', () => {
    const before = ['c0', 'a0', 'a0', 'a0', 'c1', null];
    const after = seating.arrange(rules(), 'balance', before, Math.random);
    expect(sizes(after)).toEqual([3, 3, 0]);
    expect(after.filter((r, i) => before[i] !== null && r !== before[i])).toHaveLength(1);
    expect([after[0], after[4]]).toEqual(['c0', 'c1']);
  });
});

describe('bots', () => {
  const lines: Role[] = ['c0', 'a0', 'c1', 'a1', 'c2', 'a2'];
  it.each(
    (['en', 'uk'] as const).flatMap((lang) => (['duel', 'trio', 'coop'] as const).flatMap((mode) => ([4, 5, 6] as const).map((size) => [lang, mode, size] as const))),
  )('finish a match on their own: %s, %s, %i', (lang, mode, size) => {
    for (let seed = 0; seed < 6; seed++) {
      const level = (['chill', 'smart', 'ruthless'] as const)[seed % 3]!;
      const roles = lines.slice(0, mode === 'trio' ? 6 : mode === 'duel' ? 4 : 2);
      let s = createMatch({ players: roles.length, rules: rules({ mode, size, lang, packs: ['classic', 'scifi', 'culture', 'chaos'], custom: seed === 5 ? Array.from({ length: 50 }, (_, i) => `Zq${'x'.repeat(i % 7)}${i}`).join() : '' }), seed, roles }).state;
      let steps = 0;
      while (s.phase !== 'over') {
        expect(++steps).toBeLessThan(400);
        const seat = roles.indexOf(`${s.phase === 'clue' ? 'c' : 'a'}${s.team}`);
        const v = viewFor(s, seat);
        if (s.phase === 'clue') {
          s = play(s, { type: 'clue', seat, ...chooseClue(v, level, Math.random)! }).state;
        } else {
          const tile = chooseGuess(v, level, Math.random);
          s = play(s, ...(tile === null ? [{ type: 'end', seat } as const] : [{ type: 'vote', seat, tile } as const, { type: 'reveal', seat, tile } as const])).state;
        }
      }
    }
  });

  it('count letters only when no idea fits the board', () => {
    // Seeds chosen by nothing: over many boards of ordinary words the first clue is always an idea.
    for (let seed = 0; seed < 60; seed++) {
      for (const lang of ['en', 'uk'] as const) {
        const { state } = createMatch({ players: 4, rules: rules({ lang, size: 5 }), seed, roles: ['c0', 'a0', 'c1', 'a1'] });
        const clue = chooseClue(viewFor(state, state.players.indexOf(`c${state.team}`)), 'ruthless', Math.random)!;
        expect(clue.word).not.toMatch(/^\d/);
      }
    }
  });

  it('understand each other and tell a captain which words mean nothing to them', () => {
    expect(botsKnow('ocean', 'en')).toBe(true);
    expect(botsKnow('sailing', 'en')).toBe(true);
    expect(botsKnow('море', 'uk')).toBe(true);
    expect(botsKnow('Qwx', 'en')).toBe(false);
    let own = 0;
    for (let seed = 0; seed < 40; seed++) {
      let s = match({}, ['c0', 'a0', 'c1', 'a1'], seed);
      const c = chooseClue(viewFor(s, 0), 'ruthless', Math.random)!;
      s = play(s, { type: 'clue', seat: 0, ...c }).state;
      own += Number(s.key[chooseGuess(viewFor(s, 1), 'ruthless', Math.random)!] === 0);
    }
    expect(own).toBeGreaterThan(30);
  });
});

/* ------------------------------------------------------------ in a real room */

const profile = (name: string): Profile => ({ name, avatar: 'e1', back: 'ember', frame: 'none', title: 'rookie', level: 1, medal: null });
function room() {
  let arrive: (l: Link) => void = () => {};
  const port: HostPort = { onGuest: (cb) => void (arrive = cb), close: () => {} };
  const host = new HostGame('ROOM42', port, { game: 'spygrid', rules: {} });
  const box = () => {
    const got: ToGuest[] = [];
    const views = () => got.filter((m) => m.t === 'game').map((m) => m.view as PlayerView);
    return {
      got,
      views,
      view: () => views().at(-1)!,
      take: (m: unknown) => void got.push(JSON.parse(JSON.stringify(m)) as ToGuest),
      roles: () => (got.filter((m) => m.t === 'lobby').at(-1) as { lobby: LobbyState }).lobby.seats.map((s) => s.role),
      errors: () => got.filter((m) => m.t === 'reject').map((m) => m.error),
    };
  };
  const me = box();
  const say = host.attachLocal('host-token', profile('Host'), me.take);
  const join = (name: string, token = name) => {
    const b = box();
    let hear: (d: unknown) => void = () => {};
    let closed: () => void = () => {};
    arrive({ send: b.take, onData: (cb) => void (hear = cb), onClose: (cb) => void (closed = cb), close: () => closed() });
    hear({ t: 'hello', v: PROTOCOL, token, profile: profile(name) });
    return { ...b, say: (m: unknown) => hear(m), sit: (role: string | null) => hear({ t: 'role', role }), hangUp: () => closed() };
  };
  return { host, me: { ...me, say, sit: (role: string | null) => say({ t: 'role', role }) }, join };
}

describe('the room', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    store.clear();
  });

  it('lets people pick any place, change their mind and just watch', () => {
    const { me, join } = room();
    const [ann, bob] = [join('Ann'), join('Bob')];
    expect(me.roles()).toEqual([null, null, null]);
    me.sit('c0');
    ann.sit('a0');
    bob.sit('c0');
    expect(bob.errors()).toEqual(['placeTaken']);
    bob.sit('a0');
    expect(me.roles()).toEqual(['c0', 'a0', 'a0']);
    me.sit(null);
    bob.sit('c0');
    ann.sit('watch');
    ann.sit('c9');
    expect(me.roles()).toEqual([null, 'watch', 'c0']);
  });

  it('starts uneven teams, and asks bots only for the places nobody took', () => {
    const { host, me, join } = room();
    const names = ['Ann', 'Bob', 'Cyd', 'Dan'].map((n) => join(n));
    me.sit('c0');
    names.forEach((g, i) => g.sit(['a0', 'a0', 'c1', null][i]!));
    host.start();
    expect(me.views()).toHaveLength(0);
    host.fillRoles('smart');
    expect(me.roles()).toEqual(['c0', 'a0', 'a0', 'c1', null, 'a1']);
    // A person who wants the place of a bot gets it.
    names[3]!.sit('a1');
    host.start();
    expect(me.view().players).toEqual(['c0', 'a0', 'a0', 'c1', 'a1', 'a1']);
  });

  it('gives up places that a smaller mode does not have', () => {
    const { host, me } = room();
    host.setRules({ mode: 'trio' });
    me.sit('c2');
    host.setRules({ mode: 'duel' });
    expect(me.roles()).toEqual([null]);
    host.selectGame('anun');
    expect(me.roles()).toEqual([undefined]);
  });

  it('never puts a hidden colour on the wire for agents, spectators or late arrivals', () => {
    const { host, me, join } = room();
    const [cap, agent, idle, watcher] = ['Cap', 'Agent', 'Idle', 'Watcher'].map((n) => join(n));
    me.sit('a0');
    cap!.sit('c0');
    agent!.sit('a1');
    watcher!.sit('watch');
    host.fillRoles('smart');
    host.start();
    const late = join('Late');
    cap!.say({ t: 'act', action: { type: 'clue', word: 'Qwx', count: ENDLESS } });
    vi.advanceTimersByTime(60_000);
    for (const v of cap!.views()) expect(v.key).toHaveLength(25);
    for (const b of [me, agent!, idle!, watcher!, late]) {
      expect(b.views().length).toBeGreaterThan(0);
      for (const v of b.views().filter((x) => x.phase !== 'over')) expect(v.key).toBeNull();
      // Nothing else in any message is shaped like a key either.
      const text = JSON.stringify(b.got.filter((m) => m.t !== 'game' || (m.view as PlayerView).phase !== 'over'));
      expect(text).not.toMatch(/\[(?:[0-4],){15,}[0-4]\]/);
    }
    expect(late.view().canSit).toBe(false);
  });

  it('gives a captain’s seat back to the same tab only, and lets a bot step in meanwhile', () => {
    const { host, me, join } = room();
    const cap = join('Cap');
    me.sit('a0');
    cap.sit('c0');
    host.fillRoles('smart');
    host.start();
    cap.hangUp();
    const impostor = join('Cap', 'other-tab');
    expect(impostor.view()).toMatchObject({ role: null, key: null });
    vi.advanceTimersByTime(120_000);
    expect(me.view().log.some((e) => e.team === 0 && e.word)).toBe(true);
    const back = join('Cap');
    expect(back.view()).toMatchObject({ role: 'c0' });
  });

  it('plays on by itself with bots, remembers the words, and survives a reload of the host', () => {
    const { host, me } = room();
    me.sit('watch');
    host.fillRoles('ruthless');
    host.start();
    const first = me.view().words;
    vi.advanceTimersByTime(20 * 60_000);
    expect(me.view().phase).toBe('over');
    host.start();
    expect(me.view().words.filter((w) => first.includes(w))).toEqual([]);
    const again = new HostGame('ROOM42', null, { game: 'anun', rules: {} }, savedHost());
    const b: ToGuest[] = [];
    again.attachLocal('host-token', profile('Host'), (m) => void b.push(m));
    expect((b.find((m) => m.t === 'game') as { view: PlayerView }).view.words).toEqual(me.view().words);
    expect(sizeOf(DEFAULT_RULES)).toBe(25);
  });
});
