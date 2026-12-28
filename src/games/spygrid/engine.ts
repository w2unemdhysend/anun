import type { Lang } from '../../app/settings';
import { checkClue, type ClueError } from './clue';
import { dealKey, dealWords, shuffled, sizeOf, teamsOf, TURNS } from './deal';

/** SpyGrid's rules: pure, deterministic, no browser. The host runs them, everybody else only gets views. */

export type Mode = 'duel' | 'trio' | 'coop';
export type Size = 4 | 5 | 6;
export const PACK_IDS = ['classic', 'scifi', 'culture', 'chaos'] as const;
export type PackId = (typeof PACK_IDS)[number];

export interface Rules {
  size: Size;
  mode: Mode;
  blacks: 1 | 2;
  /** Seconds for a clue, and again for the guesses. 0 switches the clock off. */
  timer: 0 | 60 | 90 | 120;
  packs: PackId[];
  /** The friends' own words, as typed. */
  custom: string;
  /** Language of the words on the board. 'auto' is the one the host reads the game in. */
  lang: 'auto' | Lang;
}
export const DEFAULT_RULES: Rules = { size: 5, mode: 'duel', blacks: 1, timer: 0, packs: ['classic'], custom: '', lang: 'auto' };

export type Team = 0 | 1 | 2;
export const NEUTRAL = 3;
export const BLACK = 4;
/** Who a tile belongs to: a team, nobody, or the Black Signal. */
export type Color = Team | typeof NEUTRAL | typeof BLACK;

/** A place in the room: "c1" is the second team's captain, "a1" one of its agents, 'watch' a spectator who wants to stay one. */
export type Role = `c${Team}` | `a${Team}` | 'watch';
export const teamOf = (role: string | null | undefined): Team | null => (role && role !== 'watch' ? (Number(role[1]) as Team) : null);
export const isCaptain = (role: string | null | undefined): boolean => role?.[0] === 'c';
export const isAgent = (role: string | null | undefined): boolean => role?.[0] === 'a';

/** A count of "as many as you like". */
export const ENDLESS = 10;

export interface Entry {
  team: Team;
  /** null when the captain ran out of time. */
  word: string | null;
  count: number;
  hits: { tile: number; color: Color }[];
}

export interface Outcome {
  /** null when nobody wins: a co-op team that failed. */
  winner: Team | null;
  reason: 'words' | 'black' | 'turns';
}

export interface GameState {
  rules: Rules;
  lang: Lang;
  /** Places by seat. A seat beyond the end of the list belongs to somebody who came to watch. */
  players: (Role | null)[];
  /** Spectators who have looked at the key. They cannot join a team in this match any more. */
  peeked: number[];
  words: string[];
  /** The secret. Only viewFor() decides who gets it. */
  key: Color[];
  open: boolean[];
  phase: 'clue' | 'guess' | 'over';
  first: Team;
  team: Team;
  clue: { word: string; count: number } | null;
  /** Right guesses made on this clue. */
  hits: number;
  /** By seat: the tile an agent points at. */
  votes: (number | null)[];
  /** Teams a Black Signal has put out. */
  out: boolean[];
  /** Turns a co-op team still has, this one included. */
  turns: number | null;
  log: Entry[];
  outcome: Outcome | null;
  /** Words this room has already seen, for the next match. */
  used: string[];
}

export type Action =
  | { type: 'clue'; seat: number; word: string; count: number }
  | { type: 'vote'; seat: number; tile: number | null }
  | { type: 'reveal'; seat: number; tile: number }
  | { type: 'end'; seat: number }
  /** A spectator asks to see the key. */
  | { type: 'peek'; seat: number }
  /** Somebody who was here from the start but only watched joins a team as an agent. */
  | { type: 'sit'; seat: number; role: Role }
  /** Time is up. Only the host's clock says so. */
  | { type: 'timeout' };

export type PassReason = 'enemy' | 'neutral' | 'limit' | 'end' | 'time' | 'black';
export type GameEvent =
  | { t: 'start'; team: Team }
  | { t: 'clue'; team: Team; seat: number; word: string; count: number }
  | { t: 'reveal'; tile: number; color: Color; team: Team; seat: number; hits: number; /** The guess beyond the number, and it was right. */ sweep: boolean }
  | { t: 'out'; team: Team }
  | { t: 'turn'; team: Team; reason: PassReason }
  | { t: 'over'; outcome: Outcome };

export type RuleError = ClueError | 'notYourTurn' | 'wrongPhase' | 'badTile' | 'voteFirst' | 'badCount' | 'cannotSit' | 'cannotPeek';

/** What one seat may know. `key` is there only for those who are allowed to see it. */
export interface PlayerView {
  me: number;
  role: Role | null;
  peeked: boolean;
  /** May still join a team in this match. */
  canSit: boolean;
  rules: Rules;
  lang: Lang;
  words: string[];
  /** Colours that lie open, null for the rest. */
  tiles: (Color | null)[];
  key: Color[] | null;
  phase: GameState['phase'];
  team: Team;
  clue: GameState['clue'];
  hits: number;
  votes: (number | null)[];
  teams: { left: number; total: number; out: boolean }[];
  players: (Role | null)[];
  turns: number | null;
  log: Entry[];
  outcome: Outcome | null;
}

/** Guesses one clue is good for, or null for no limit. */
export const guessLimit = (count: number): number | null => (count === 0 || count === ENDLESS ? null : count + 1);

export interface Memory {
  used: string[];
  first: Team;
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Setup {
  players: number;
  rules: Rules;
  seed: number;
  roles?: readonly (string | null)[] | undefined;
  lang?: string | undefined;
  past?: unknown;
}

export function createMatch({ players, rules, seed, roles, lang: hostLang, past: before }: Setup): { state: GameState; events: GameEvent[] } {
  const random = rng(seed);
  const past = (before ?? { used: [], first: null }) as { used: string[]; first: Team | null };
  const lang: Lang = rules.lang === 'auto' ? (hostLang === 'uk' ? 'uk' : 'en') : rules.lang;
  const teams = teamsOf(rules.mode);
  // The first turn moves on with every match, so nobody keeps the longer list.
  const first = (past.first === null ? Math.floor(random() * teams) : (past.first + 1) % teams) as Team;
  const { words, used } = dealWords(rules, lang, past.used, random);
  const state: GameState = {
    rules,
    lang,
    players: Array.from({ length: players }, (_, i) => (roles?.[i] ?? null) as Role | null),
    peeked: [],
    words,
    key: shuffled(dealKey(rules, first), random),
    open: words.map(() => false),
    phase: 'clue',
    first,
    team: first,
    clue: null,
    hits: 0,
    votes: [],
    out: Array.from({ length: teams }, () => false),
    turns: rules.mode === 'coop' ? TURNS[rules.size] : null,
    log: [],
    outcome: null,
    used,
  };
  return { state, events: [{ t: 'start', team: first }] };
}

export const remember = (s: GameState): Memory => ({ used: s.used, first: s.first });

/** How many words a team still has to find. */
export const leftOf = (s: GameState, team: number): number => s.key.reduce<number>((n, c, i) => n + Number(c === team && !s.open[i]), 0);

/** Closes the turn and hands it to the next team still in the game. */
function pass(s: GameState, events: GameEvent[], reason: PassReason): GameState {
  const next: GameState = { ...s, phase: 'clue', clue: null, hits: 0, votes: [] };
  if (next.turns !== null) {
    next.turns--;
    if (next.turns <= 0) return finish(next, events, { winner: null, reason: 'turns' });
  }
  const n = s.out.length;
  let team = s.team as number;
  do team = (team + 1) % n;
  while (s.out[team] && team !== s.team);
  next.team = team as Team;
  events.push({ t: 'turn', team: next.team, reason });
  return next;
}

/** The match is over. */
function finish(s: GameState, events: GameEvent[], outcome: Outcome): GameState {
  events.push({ t: 'over', outcome });
  return { ...s, phase: 'over', outcome, votes: [] };
}

function reveal(s: GameState, seat: number, tile: number): { state: GameState; events: GameEvent[] } {
  const color = s.key[tile]!;
  const right = color === s.team;
  const hits = s.hits + Number(right);
  const log = [...s.log];
  const last = log.pop()!;
  log.push({ ...last, hits: [...last.hits, { tile, color }] });
  const next: GameState = { ...s, open: s.open.map((o, i) => o || i === tile), votes: s.votes.map((v) => (v === tile ? null : v)), hits, log };
  const count = s.clue!.count;
  const events: GameEvent[] = [{ t: 'reveal', tile, color, team: s.team, seat, hits, sweep: right && count > 0 && count < ENDLESS && hits > count }];

  if (color === BLACK) {
    next.out = s.out.map((o, i) => o || i === s.team);
    const alive = next.out.flatMap((o, i) => (o ? [] : [i as Team]));
    if (alive.length <= 1) return { state: finish(next, events, { winner: alive[0] ?? null, reason: 'black' }), events };
    events.push({ t: 'out', team: s.team });
    return { state: pass(next, events, 'black'), events };
  }
  if (color === NEUTRAL) return { state: pass(next, events, 'neutral'), events };
  // The last word wins the match for whoever owns it, no matter who turned it over.
  if (!s.out[color] && leftOf(next, color) === 0) return { state: finish(next, events, { winner: color, reason: 'words' }), events };
  if (!right) return { state: pass(next, events, 'enemy'), events };
  const limit = guessLimit(count);
  return { state: limit !== null && hits >= limit ? pass(next, events, 'limit') : next, events };
}

export function applyAction(s: GameState, a: Action): { state: GameState; events: GameEvent[] } | { error: RuleError } {
  if (s.phase === 'over') return { error: 'wrongPhase' };
  if (a.type === 'timeout') {
    const events: GameEvent[] = [];
    const log: Entry[] = s.phase === 'clue' ? [...s.log, { team: s.team, word: null, count: 0, hits: [] }] : s.log;
    return { state: pass({ ...s, log }, events, 'time'), events };
  }
  const role = s.players[a.seat] ?? null;
  if (a.type === 'peek') {
    if (teamOf(role) !== null) return { error: 'cannotPeek' };
    return { state: s.peeked.includes(a.seat) ? s : { ...s, peeked: [...s.peeked, a.seat] }, events: [] };
  }
  if (a.type === 'sit') {
    const team = teamOf(a.role);
    if (!canSit(s, a.seat) || !isAgent(a.role) || team === null || team >= s.out.length || s.out[team]) return { error: 'cannotSit' };
    return { state: { ...s, players: s.players.map((p, i) => (i === a.seat ? a.role : p)) }, events: [] };
  }
  if (teamOf(role) !== s.team) return { error: 'notYourTurn' };

  if (a.type === 'clue') {
    if (!isCaptain(role)) return { error: 'notYourTurn' };
    if (s.phase !== 'clue') return { error: 'wrongPhase' };
    if (!Number.isInteger(a.count) || a.count < 0 || a.count > ENDLESS) return { error: 'badCount' };
    const checked = checkClue(a.word, s.words.filter((_, i) => !s.open[i]), s.lang);
    if ('error' in checked) return checked;
    const clue = { word: checked.word, count: a.count };
    return {
      state: { ...s, phase: 'guess', clue, hits: 0, votes: [], log: [...s.log, { team: s.team, ...clue, hits: [] }] },
      events: [{ t: 'clue', team: s.team, seat: a.seat, ...clue }],
    };
  }

  if (!isAgent(role)) return { error: 'notYourTurn' };
  if (s.phase !== 'guess') return { error: 'wrongPhase' };
  if (a.type === 'end') {
    const events: GameEvent[] = [];
    return { state: pass(s, events, 'end'), events };
  }
  const { tile } = a;
  if (a.type === 'vote' && tile === null) return { state: withVote(s, a.seat, null), events: [] };
  if (tile === null || !Number.isInteger(tile) || tile < 0 || tile >= sizeOf(s.rules) || s.open[tile]) return { error: 'badTile' };
  if (a.type === 'vote') return { state: withVote(s, a.seat, tile), events: [] };
  // Pointing first keeps a slip of the finger from ending the turn.
  if (s.votes[a.seat] !== tile) return { error: 'voteFirst' };
  return reveal(s, a.seat, tile);
}

/**
 * Whoever has a place keeps it, and whoever has seen the key stays out. Late arrivals wait for the next match:
 * one of them could be a spectator who has seen the key and came back through a new tab.
 */
const canSit = (s: GameState, seat: number): boolean => seat < s.players.length && teamOf(s.players[seat]) === null && !s.peeked.includes(seat);

function withVote(s: GameState, seat: number, tile: number | null): GameState {
  const votes = Array.from({ length: Math.max(s.votes.length, seat + 1) }, (_, i) => s.votes[i] ?? null);
  votes[seat] = tile;
  return { ...s, votes };
}

/** Captains, and spectators who asked for it. */
export const hasKey = (s: GameState, seat: number): boolean => isCaptain(s.players[seat]) || (teamOf(s.players[seat]) === null && s.peeked.includes(seat));

/** The one place that decides who sees the key: captains, spectators who asked for it, and everybody once it is over. */
export function viewFor(s: GameState, seat: number): PlayerView {
  const role = s.players[seat] ?? null;
  const peeked = s.peeked.includes(seat);
  const knows = s.phase === 'over' || hasKey(s, seat);
  return {
    me: seat,
    role,
    peeked,
    canSit: s.phase !== 'over' && canSit(s, seat),
    rules: s.rules,
    lang: s.lang,
    words: s.words,
    tiles: s.key.map((c, i) => (s.open[i] ? c : null)),
    key: knows ? s.key : null,
    phase: s.phase,
    team: s.team,
    clue: s.clue,
    hits: s.hits,
    votes: s.votes,
    teams: s.out.map((out, i) => ({ left: leftOf(s, i), total: s.key.filter((c) => c === i).length, out })),
    players: s.players,
    turns: s.turns,
    log: s.log,
    outcome: s.outcome,
  };
}
