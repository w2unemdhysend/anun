import { placesOf } from '../places';
import type { GameCore } from '../types';
import { PACK_IDS } from './catalog';
import { MemeDriver } from './driver';
import { applyAction, createMatch, DEFAULT_RULES, grow, MODES, viewFor, type Action, type GameEvent, type GameState, type PlayerView, type Rules } from './engine';
import { ALIGNS, cleanMeme, cleanText, FONTS, LOOKS, type OwnTemplate, type Slot } from './meme';

export const ROUNDS = [1, 2, 3, 5, 8] as const;
export const WRITE_TIMES = [30, 60, 90, 120, 180, 300] as const;
export const RATE_TIMES = [10, 15, 20, 30] as const;
export const SWAPS = [0, 1, 3, 9] as const;
/** How many templates of their own a host can put on the table at once. */
export const MAX_OWN = 40;
export const MAX_TOPICS_TEXT = 2400;

const share = (v: unknown, or: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? Math.round(v * 1000) / 1000 : or);
const some = <T>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined);

function cleanSlot(raw: unknown): Slot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const [f, k, al] = [some(r.f, FONTS), some(r.k, LOOKS), some(r.al, ALIGNS)];
  return {
    x: share(r.x, 0.5),
    y: share(r.y, 0.5),
    w: share(r.w, 0.9),
    h: share(r.h, 0.2),
    ...(typeof r.a === 'number' && Math.abs(r.a) <= 180 && { a: Math.round(r.a) }),
    ...(f && { f }),
    ...(k && { k }),
    ...(al && { al }),
    ...(typeof r.c === 'string' && /^#[0-9a-f]{6}$/.test(r.c) && { c: r.c }),
    ...(typeof r.up === 'boolean' && { up: r.up }),
  };
}

export function cleanOwn(raw: unknown): OwnTemplate | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const side = (v: unknown): number | null => (typeof v === 'number' && v >= 40 && v <= 1600 ? Math.round(v) : null);
  const [w, h] = [side(r.w), side(r.h)];
  if (typeof r.id !== 'string' || !/^~[0-9a-z]{11}$/.test(r.id) || !w || !h) return null;
  const frames = typeof r.frames === 'number' && r.frames >= 2 && r.frames <= 64 ? Math.floor(r.frames) : 0;
  const ms = typeof r.ms === 'number' && r.ms >= 100 && r.ms <= 12_000 ? Math.round(r.ms) : 1500;
  const slots = (Array.isArray(r.slots) ? r.slots.slice(0, 6) : []).map(cleanSlot).filter((s) => s !== null);
  return { id: r.id, w, h, slots, ...(frames && { frames, ms }) };
}

function cleanRules(raw: unknown): Rules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Rules, unknown>>;
  const d = DEFAULT_RULES;
  const own: OwnTemplate[] = [];
  for (const item of Array.isArray(r.own) ? r.own : []) {
    const t = cleanOwn(item);
    if (t && own.length < MAX_OWN && !own.some((o) => o.id === t.id)) own.push(t);
  }
  const packs = Array.isArray(r.packs) ? PACK_IDS.filter((id) => (r.packs as unknown[]).includes(id)) : d.packs;
  return {
    mode: some(r.mode, MODES) ?? d.mode,
    rounds: some(r.rounds, ROUNDS) ?? d.rounds,
    write: some(r.write, WRITE_TIMES) ?? d.write,
    rate: some(r.rate, RATE_TIMES) ?? d.rate,
    swaps: some(r.swaps, SWAPS) ?? d.swaps,
    reveal: some(r.reveal, ['each', 'round'] as const) ?? d.reveal,
    pace: some(r.pace, ['auto', 'host'] as const) ?? d.pace,
    finale: typeof r.finale === 'boolean' ? r.finale : d.finale,
    late: typeof r.late === 'boolean' ? r.late : d.late,
    moving: some(r.moving, ['all', 'still', 'moving'] as const) ?? d.moving,
    // Something has to be dealt.
    packs: packs.length || own.length ? packs : d.packs,
    own,
    topics: cleanText(r.topics, MAX_TOPICS_TEXT),
  };
}

/** Seconds that everybody watches before the clock of the next phase starts. */
const PACE: Record<GameEvent['t'], number> = { start: 0.6, round: 1.2, sent: 0, pass: 1.4, show: 0.9, rated: 0, verdict: 0.4, results: 0.6, over: 0.6 };

/** MemeForge as the host runs it. The rules themselves live in ./engine. */
export const memes: GameCore<GameState, Action, GameEvent, PlayerView, Rules> = {
  id: 'memes',
  minPlayers: 2,
  maxPlayers: 12,
  bots: false,
  defaultRules: DEFAULT_RULES,
  cleanRules,
  create: createMatch,
  result: ({ phase, rules, scores }) => (phase === 'over' ? { places: rules.mode !== 'relax' && scores.some((n) => n > 0) ? placesOf(scores) : null } : null),
  grow,
  files: (rules) => rules.own.map((t) => t.id),
  reduce: applyAction,
  claim: (raw, seat, host) => {
    const a = raw as { type?: unknown; meme?: unknown; n?: unknown; key?: unknown };
    switch (a.type) {
      case 'swap':
      case 'reopen':
      case 'seen':
        return { type: a.type, seat };
      case 'send': {
        const meme = cleanMeme(a.meme);
        return meme && { type: 'send', seat, meme };
      }
      case 'rate':
        return { type: 'rate', seat, n: Number(a.n) };
      // The evening moves on by the clock, or because the host says so.
      case 'next':
        return host ? { type: 'close', key: String(a.key) } : null;
      case 'end':
        return host ? { type: 'end' } : null;
      default:
        return null;
    }
  },
  viewFor,
  // Events name seats and numbers, never what somebody has written or how they voted.
  eventsFor: (events) => events,
  seconds: (events) => events.reduce((n, e) => n + PACE[e.t], 0),
  driver: (table) => new MemeDriver(table),
};
