import type { MatchSetup, Step } from '../types';
import { ALL_TEMPLATES, PACK_IDS, TEMPLATES, type PackId } from './catalog';
import { MAX_BOXES, type Meme, type OwnTemplate } from './meme';
import { judge, type Verdict } from './score';
import { TOPIC_COUNT } from './topics';

/** MemeForge: everybody writes on a picture, then all of them are shown one after another and rated. No browser code. */

/** mix: a picture of one's own. topic: the same, about one thing. same: one picture for all. relay: half-made memes are passed on. relax: no points. */
export const MODES = ['mix', 'topic', 'same', 'relay', 'relax'] as const;
export type Mode = (typeof MODES)[number];

export interface Rules {
  mode: Mode;
  rounds: number;
  /** Seconds to write a meme. */
  write: number;
  /** Seconds to rate one. */
  rate: number;
  /** How many times a round somebody may ask for another picture. */
  swaps: number;
  /** When the author is named: after each meme, or at the end of the round. */
  reveal: 'each' | 'round';
  /** Who moves on from the scores: a clock, or the host. */
  pace: 'auto' | 'host';
  /** The last round counts twice. */
  finale: boolean;
  /** Friends may join in the middle. */
  late: boolean;
  /** Which templates are dealt: all, only pictures that stand still, or only those that move. */
  moving: 'all' | 'still' | 'moving';
  packs: PackId[];
  /** Templates the host has made. */
  own: OwnTemplate[];
  /** The friends' own topics, one per line. */
  topics: string;
}

export const DEFAULT_RULES: Rules = {
  mode: 'mix',
  rounds: 3,
  write: 90,
  rate: 15,
  swaps: 3,
  reveal: 'round',
  pace: 'auto',
  finale: false,
  late: true,
  moving: 'all',
  packs: [...PACK_IDS],
  own: [],
  topics: '',
};

export type Phase = 'write' | 'show' | 'verdict' | 'round' | 'over';

/** What one player is working on. */
export interface Desk {
  /** Pictures dealt this round, the newest last. All of them may be used. */
  offers: string[];
  swaps: number;
  meme: Meme | null;
  sent: boolean;
  /** Somebody's half-made meme. Its text stays as it is. */
  base?: { by: number; meme: Meme };
}

/** A finished meme. */
export interface Entry {
  /** Whoever made it. Two people where memes are passed on, the one who began first. */
  by: number[];
  round: number;
  meme: Meme;
  /** By seat. */
  votes: (number | null)[];
  verdict: Verdict | null;
  points: number;
}

export interface GameState {
  rules: Rules;
  seed: number;
  phase: Phase;
  round: number;
  /** Which half of a round is being written. Only passing on has a second one. */
  step: 1 | 2;
  /** The meme that is being shown. */
  at: number;
  deck: string[];
  topicDeck: (number | string)[];
  topic: number | string | null;
  desks: Desk[];
  entries: Entry[];
  /** Who has seen enough of what is on screen. */
  seen: boolean[];
  scores: number[];
  gains: number[];
  /** The best meme of every player so far. */
  best: (Entry | null)[];
  /** Everything a seat has given and received, for the prizes. */
  judged: { sum: number; n: number }[];
  fives: number[];
}

export type Action =
  | { type: 'swap'; seat: number }
  | { type: 'send'; seat: number; meme: Meme }
  | { type: 'reopen'; seat: number }
  | { type: 'rate'; seat: number; n: number }
  /** Has seen enough of a meme without marks, or of the scores. */
  | { type: 'seen'; seat: number }
  /** The time of a phase is up, or everybody is done. `key` says which one. */
  | { type: 'close'; key: string }
  | { type: 'end' };

export type GameEvent =
  | { t: 'start' }
  | { t: 'round'; n: number; last: boolean }
  | { t: 'sent'; seat: number }
  | { t: 'pass' }
  | { t: 'show'; at: number }
  | { t: 'rated'; seat: number }
  | { t: 'verdict'; at: number }
  | { t: 'results' }
  | { t: 'over' };

export type Refusal = 'wrongPhase' | 'noSwaps' | 'foreign' | 'empty' | 'sent' | 'own' | 'badVote';

/* ------------------------------------------------------------ chance */

/** mulberry32: the next number, and the seed after it. */
function roll(seed: number): [value: number, next: number] {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

function shuffle<T>(s: GameState, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const [v, next] = roll(s.seed);
    s.seed = next;
    const j = Math.floor(v * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** All templates a room plays with. */
export function pool(r: Pick<Rules, 'packs' | 'own' | 'moving'>): string[] {
  const [all, fits] = [packed(r), wanted(r)];
  return (fits.length ? fits : all).map((t) => t.id);
}
const packed = (r: Pick<Rules, 'packs' | 'own'>): (OwnTemplate & { pack?: PackId })[] => [...ALL_TEMPLATES.filter((t) => r.packs.includes(t.pack)), ...r.own];
const wanted = (r: Pick<Rules, 'packs' | 'own' | 'moving'>) => packed(r).filter((t) => r.moving === 'all' || !!t.ms === (r.moving === 'moving'));
/** Nothing in the chosen packs is of the kind that was asked for. Then the other kind is dealt. */
export const lacksKind = (r: Pick<Rules, 'packs' | 'own' | 'moving'>): boolean => !wanted(r).length;

export const topicLines = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 60);

function draw(s: GameState): string {
  if (!s.deck.length) s.deck = shuffle(s, pool(s.rules));
  return s.deck.pop() ?? ALL_TEMPLATES[0]!.id;
}

function drawTopic(s: GameState): number | string | null {
  if (s.rules.mode !== 'topic') return null;
  // The friends' own topics are used up first.
  if (!s.topicDeck.length) s.topicDeck = [...shuffle(s, Array.from({ length: TOPIC_COUNT }, (_, i) => i)), ...shuffle(s, topicLines(s.rules.topics))];
  return s.topicDeck.pop() ?? 0;
}

/* ------------------------------------------------------------ rounds */

const freshDesk = (s: GameState, offer?: string): Desk => ({ offers: [offer ?? draw(s)], swaps: s.rules.mode === 'same' ? 0 : s.rules.swaps, meme: null, sent: false });

function openRound(s: GameState, events: GameEvent[]): void {
  s.phase = 'write';
  s.step = 1;
  s.at = 0;
  s.entries = [];
  s.gains = s.desks.map(() => 0);
  s.seen = s.desks.map(() => false);
  s.topic = drawTopic(s);
  const one = s.rules.mode === 'same' ? draw(s) : undefined;
  s.desks = s.desks.map(() => freshDesk(s, one));
  events.push({ t: 'round', n: s.round, last: s.round === s.rules.rounds });
}

/** Everybody gets a meme that somebody else has begun. Whoever is left without one starts afresh. */
function passOn(s: GameState): void {
  const begun = s.desks.flatMap((d, by) => (d.sent && d.meme ? [{ by, meme: d.meme }] : []));
  const n = s.desks.length;
  const next: (Desk['base'] | undefined)[] = Array(n).fill(undefined);
  for (const base of begun) {
    for (let step = 1; step < n; step++) {
      const seat = (base.by + step) % n;
      if (next[seat]) continue;
      next[seat] = base;
      break;
    }
  }
  s.desks = next.map((base) => (base ? { offers: [base.meme.tpl], swaps: 0, meme: null, sent: false, base } : freshDesk(s)));
}

function collect(s: GameState): Entry[] {
  const made = s.desks.flatMap((d, seat): Entry[] => {
    // Nobody went on with it: what was begun is shown as it is.
    const meme = d.sent ? d.meme : (d.base?.meme ?? null);
    if (!meme) return [];
    const by = d.base ? (d.sent ? [d.base.by, seat] : [d.base.by]) : [seat];
    return [{ by, round: s.round, meme, votes: s.desks.map(() => null), verdict: null, points: 0 }];
  });
  return shuffle(s, made);
}

const isFinale = (s: GameState): boolean => s.rules.finale && s.round === s.rules.rounds && s.rules.rounds > 1;

function settle(s: GameState): void {
  const verdicts = judge(s.entries.map((e) => e.votes));
  const half = s.rules.mode === 'relay' ? 0.5 : 1;
  s.gains = s.desks.map(() => 0);
  s.entries.forEach((e, i) => {
    const v = verdicts[i]!;
    e.verdict = v;
    e.points = s.rules.mode === 'relax' ? 0 : v.points * (isFinale(s) ? 2 : 1);
    for (const seat of e.by) {
      s.gains[seat]! += Math.round(e.points * half);
      s.fives[seat]! += v.bins[4]!;
      const old = s.best[seat];
      if (!old || e.points >= old.points) s.best[seat] = e;
    }
    e.votes.forEach((n, seat) => {
      if (n === null) return;
      const j = s.judged[seat]!;
      j.sum += n;
      j.n++;
    });
  });
  s.scores = s.scores.map((n, i) => n + s.gains[i]!);
}

/** A clock that runs out names the phase it belongs to: a late one changes nothing. */
export const keyOf = (s: Pick<GameState, 'round' | 'step' | 'phase' | 'at'>): string => `${s.round}.${s.step}.${s.phase}.${s.at}`;

function close(s: GameState, events: GameEvent[]): void {
  const rest = (): void => void (s.seen = s.desks.map(() => false));
  const show = (at: number): void => {
    s.phase = 'show';
    s.at = at;
    rest();
    events.push({ t: 'show', at });
  };
  const results = (): void => {
    settle(s);
    s.phase = 'round';
    s.at = 0;
    rest();
    events.push({ t: 'results' });
  };
  const next = (): void => (s.at + 1 < s.entries.length ? show(s.at + 1) : results());
  switch (s.phase) {
    case 'write':
      if (s.rules.mode === 'relay' && s.step === 1 && s.desks.some((d) => d.sent)) {
        s.step = 2;
        passOn(s);
        events.push({ t: 'pass' });
        return;
      }
      s.entries = collect(s);
      return s.entries.length ? show(0) : results();
    case 'show':
      if (s.rules.reveal === 'each' && s.rules.mode !== 'relax') {
        s.phase = 'verdict';
        rest();
        events.push({ t: 'verdict', at: s.at });
        return;
      }
      return next();
    case 'verdict':
      return next();
    case 'round':
      if (s.round >= s.rules.rounds) {
        s.phase = 'over';
        events.push({ t: 'over' });
        return;
      }
      s.round++;
      return openRound(s, events);
  }
}

/* ------------------------------------------------------------ the match */

export function createMatch({ players, rules, seed }: MatchSetup<Rules>): Step<GameState, GameEvent> {
  const s: GameState = {
    // Two people have nobody left to judge a meme they made together.
    rules: rules.mode === 'relay' && players < 3 ? { ...rules, mode: 'mix' } : rules,
    seed: seed >>> 0,
    phase: 'write',
    round: 1,
    step: 1,
    at: 0,
    deck: [],
    topicDeck: [],
    topic: null,
    desks: Array.from({ length: players }, () => ({ offers: [], swaps: 0, meme: null, sent: false })),
    entries: [],
    seen: [],
    scores: Array(players).fill(0),
    gains: Array(players).fill(0),
    best: Array(players).fill(null),
    judged: Array.from({ length: players }, () => ({ sum: 0, n: 0 })),
    fives: Array(players).fill(0),
  };
  const events: GameEvent[] = [{ t: 'start' }];
  openRound(s, events);
  return { state: s, events };
}

/** Somebody sits down in the middle of a match: one seat more, at the end. null when the rules keep the door shut. */
export function grow(old: GameState): GameState | null {
  if (!old.rules.late || old.phase === 'over') return null;
  const s = structuredClone(old);
  const same = s.rules.mode === 'same' ? s.desks[0]?.offers[0] : undefined;
  s.desks.push(s.phase === 'write' ? freshDesk(s, same) : { offers: [], swaps: 0, meme: null, sent: false });
  for (const e of s.entries) e.votes.push(null);
  s.seen.push(false);
  s.scores.push(0);
  s.gains.push(0);
  s.best.push(null);
  s.judged.push({ sum: 0, n: 0 });
  s.fives.push(0);
  return s;
}

export function applyAction(old: GameState, a: Action): Step<GameState, GameEvent> | { error: Refusal } {
  const s = structuredClone(old);
  const events: GameEvent[] = [];
  const no = (error: Refusal): { error: Refusal } => ({ error });
  if (a.type === 'close') {
    if (a.key !== keyOf(s) || s.phase === 'over') return no('wrongPhase');
    close(s, events);
    return { state: s, events };
  }
  if (a.type === 'end') {
    if (s.phase === 'over') return no('wrongPhase');
    // A round that was not finished does not count.
    s.phase = 'over';
    events.push({ t: 'over' });
    return { state: s, events };
  }
  const desk = s.desks[a.seat];
  if (!desk) return no('wrongPhase');
  switch (a.type) {
    case 'swap':
      if (s.phase !== 'write' || desk.sent) return no('wrongPhase');
      if (desk.swaps <= 0) return no('noSwaps');
      desk.offers.push(draw(s));
      desk.swaps--;
      break;
    case 'send': {
      if (s.phase !== 'write') return no('wrongPhase');
      if (desk.sent) return no('sent');
      if (!desk.offers.includes(a.meme.tpl)) return no('foreign');
      const own = a.meme.boxes.filter((b) => b.s.trim());
      if (!own.length) return no('empty');
      const kept = desk.base?.meme;
      desk.meme = kept ? { tpl: kept.tpl, sheet: kept.sheet, boxes: [...kept.boxes, ...own].slice(0, MAX_BOXES) } : { ...a.meme, boxes: own };
      desk.sent = true;
      events.push({ t: 'sent', seat: a.seat });
      break;
    }
    case 'reopen': {
      if (s.phase !== 'write' || !desk.sent) return no('wrongPhase');
      desk.sent = false;
      // What was there before stays locked, so only the player's own words go back to them.
      if (desk.base && desk.meme) desk.meme = { ...desk.meme, boxes: desk.meme.boxes.slice(desk.base.meme.boxes.length) };
      break;
    }
    case 'rate': {
      const entry = s.entries[s.at];
      if (s.phase !== 'show' || !entry || s.rules.mode === 'relax') return no('wrongPhase');
      if (entry.by.includes(a.seat)) return no('own');
      if (!Number.isInteger(a.n) || a.n < 1 || a.n > 5) return no('badVote');
      entry.votes[a.seat] = a.n;
      events.push({ t: 'rated', seat: a.seat });
      break;
    }
    case 'seen':
      if (s.phase === 'write' || s.phase === 'over') return no('wrongPhase');
      s.seen[a.seat] = true;
      break;
  }
  return { state: s, events };
}

/* ------------------------------------------------------------ what a seat may know */

export interface ShownEntry {
  /** null while the author is a secret. */
  by: number[] | null;
  mine: boolean;
  round: number;
  meme: Meme;
  /** This seat's own mark. */
  vote: number | null;
  /** All marks, once they are open. */
  votes: (number | null)[] | null;
  verdict: Verdict | null;
  points: number | null;
}

/** crown: the best meme. fives: most fives received. split: the meme people disagreed about most. kind and strict: how somebody judged. */
export type PrizeId = 'crown' | 'fives' | 'split' | 'kind' | 'strict';
export interface Prize {
  id: PrizeId;
  seat: number;
  value: number;
}

export interface PlayerView {
  me: number;
  rules: Rules;
  phase: Phase;
  round: number;
  step: 1 | 2;
  key: string;
  /** Number of a topic from the game's own list, or one the friends have written. */
  topic: number | string | null;
  /** What this player is working on, while memes are written. */
  desk: (Omit<Desk, 'base'> & { base?: { meme: Meme } }) | null;
  /** Who is done with the current phase. */
  ready: boolean[];
  at: number;
  total: number;
  /** The meme on show. */
  entry: ShownEntry | null;
  /** All memes of the round, best first, when its scores are out. */
  entries: ShownEntry[];
  /** Templates that are about to be needed. */
  pictures: string[];
  scores: number[];
  gains: number[];
  /** The best meme of each player, at the end. */
  best: ShownEntry[];
  prizes: Prize[];
}

function show(e: Entry, seat: number, open: boolean): ShownEntry {
  const settled = open && e.verdict !== null;
  return { by: open ? e.by : null, mine: e.by.includes(seat), round: e.round, meme: e.meme, vote: e.votes[seat] ?? null, votes: open ? e.votes : null, verdict: settled ? e.verdict : null, points: settled ? e.points : null };
}

function prizes(s: GameState): Prize[] {
  if (s.rules.mode === 'relax') return [];
  const out: Prize[] = [];
  const best = s.best.filter((e) => e !== null);
  const top = [...best].sort((a, b) => b.points - a.points)[0];
  if (top?.points) out.push({ id: 'crown', seat: top.by[0]!, value: top.points });
  const most = Math.max(0, ...s.fives);
  if (most) out.push({ id: 'fives', seat: s.fives.indexOf(most), value: most });
  const spread = (e: Entry): number => {
    const v = e.votes.filter((n) => n !== null);
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    return v.length < 3 ? 0 : v.reduce((n, x) => n + (x - mean) ** 2, 0) / v.length;
  };
  const odd = [...best].sort((a, b) => spread(b) - spread(a))[0];
  if (odd && spread(odd) >= 1) out.push({ id: 'split', seat: odd.by[0]!, value: Math.round(spread(odd) * 10) / 10 });
  const means = s.judged.flatMap((j, seat) => (j.n >= 2 ? [{ seat, mean: j.sum / j.n }] : [])).sort((a, b) => b.mean - a.mean);
  if (means.length >= 3 && means[0]!.mean - means.at(-1)!.mean >= 0.3) {
    const value = (m: number): number => Math.round(m * 10) / 10;
    out.push({ id: 'kind', seat: means[0]!.seat, value: value(means[0]!.mean) }, { id: 'strict', seat: means.at(-1)!.seat, value: value(means.at(-1)!.mean) });
  }
  return out;
}

export function viewFor(s: GameState, seat: number): PlayerView {
  const { phase, rules, round, step, at, topic } = s;
  const now = phase === 'show' || phase === 'verdict' ? s.entries[at] : undefined;
  const desk = phase === 'write' ? s.desks[seat] : undefined;
  const byPoints = (a: Entry, b: Entry): number => b.points - a.points;
  const best = [...new Set(s.best.filter((e) => e !== null))].sort(byPoints);
  return {
    me: seat,
    rules,
    phase,
    round,
    step,
    key: keyOf(s),
    topic,
    desk: desk ? { offers: desk.offers, swaps: desk.swaps, meme: desk.meme, sent: desk.sent, ...(desk.base && { base: { meme: desk.base.meme } }) } : null,
    ready: phase === 'write' ? s.desks.map((d) => d.sent) : phase === 'show' && rules.mode !== 'relax' ? s.desks.map((_, i) => now!.by.includes(i) || now!.votes[i] != null) : s.seen,
    at,
    total: s.entries.length,
    entry: now ? show(now, seat, phase === 'verdict') : null,
    entries: phase === 'round' ? [...s.entries].sort(byPoints).map((e) => show(e, seat, true)) : [],
    pictures: phase === 'write' ? (desk?.offers ?? []) : phase === 'over' ? best.map((e) => e.meme.tpl) : s.entries.map((e) => e.meme.tpl),
    scores: s.scores,
    gains: s.gains,
    best: phase === 'over' ? best.map((e) => show(e, seat, true)) : [],
    prizes: phase === 'over' ? prizes(s) : [],
  };
}

/** What is known about a template of this room, its own ones included. */
export const templateIn = (r: Pick<Rules, 'own'>, id: string): OwnTemplate | undefined => TEMPLATES[id] ?? r.own.find((t) => t.id === id);
