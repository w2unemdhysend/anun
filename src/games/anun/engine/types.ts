import type { BotLevel } from '../../types';
import type { Color } from './cards';

export type Stacking = 'off' | 'same' | 'progressive';
/** quick: one round. blitz: one round with a smaller hand and everything faster. classic: rounds up to TARGET_SCORE. */
export type MatchFormat = 'quick' | 'blitz' | 'classic';
export type TurnTimer = 0 | 10 | 15 | 20 | 30;
export type { BotLevel };

export interface Rules {
  stacking: Stacking;
  sevenZero: boolean;
  jumpIn: boolean;
  drawToMatch: boolean;
  forcePlay: boolean;
  /** true: an illegal Wild +4 may be played and challenged. false: it is blocked and there is no challenge. */
  bluffing: boolean;
  format: MatchFormat;
  timer: TurnTimer;
}

export const DEFAULT_RULES: Rules = {
  stacking: 'progressive',
  sevenZero: false,
  jumpIn: false,
  drawToMatch: false,
  forcePlay: false,
  bluffing: true,
  format: 'quick',
  timer: 20,
};

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const HAND_SIZE = 7;
export const BLITZ_HAND = 5;
export const TARGET_SCORE = 500;

export interface SeatState {
  hand: number[];
  /** With two cards: ANUN! will be heard together with the next one. With one card: it has been heard. */
  called: boolean;
  /** Holds one card without having announced it: can be caught. */
  exposed: boolean;
  score: number;
}

/**
 * openingColor: a Wild was turned up, the first player names a colour.
 * play:         the player on turn plays, draws, or answers a pending penalty (stack > 0).
 * drawn:        the player on turn drew a playable card and decides what to do with it.
 */
export type Phase = 'openingColor' | 'play' | 'drawn' | 'roundEnd' | 'matchEnd';

export interface RoundRow {
  seat: number;
  cards: number[];
  points: number;
  total: number;
}

export interface RoundResult {
  winner: number;
  reason: 'out' | 'stalemate';
  gained: number;
  rows: RoundRow[];
}

/** The last Wild +4, kept while it can still be challenged. */
export interface PendingWild4 {
  by: number;
  bluff: boolean;
  against: Color;
  hand: number[];
}

export interface GameState {
  rules: Rules;
  seats: SeatState[];
  draw: number[];
  /** Last element is the visible top card. */
  discard: number[];
  color: Color;
  dir: 1 | -1;
  turn: number;
  phase: Phase;
  /** Cards waiting to be drawn by the player on turn. */
  stack: number;
  /** Rank of the card that produced the pending stack (DRAW2 / WILD4), 0 when there is none. */
  stackRank: number;
  wild4: PendingWild4 | null;
  drawn: number | null;
  dealer: number;
  round: number;
  rng: number;
  /** Consecutive turns in which nobody could play or draw. */
  idle: number;
  result: RoundResult | null;
}

export type Action =
  | { type: 'play'; seat: number; card: number; color?: Color; target?: number }
  | { type: 'draw'; seat: number }
  | { type: 'pass'; seat: number }
  | { type: 'color'; seat: number; color: Color }
  | { type: 'challenge'; seat: number }
  | { type: 'anun'; seat: number }
  | { type: 'catch'; seat: number; target: number }
  | { type: 'nextRound' };

export type DrawReason = 'turn' | 'penalty' | 'caught' | 'bluff' | 'failedChallenge' | 'opening' | 'final';

export type GameEvent =
  | { t: 'deal'; dealer: number; each: number }
  | { t: 'open'; card: number }
  | { t: 'play'; seat: number; card: number; left: number; jump: boolean; stack: number }
  | { t: 'color'; seat: number; color: Color; wild: boolean }
  | { t: 'draw'; seat: number; count: number; reason: DrawReason; cards?: number[] }
  | { t: 'reshuffle'; count: number }
  | { t: 'keep'; seat: number }
  | { t: 'skip'; seat: number }
  | { t: 'reverse'; dir: 1 | -1 }
  | { t: 'swap'; a: number; b: number }
  | { t: 'rotate'; dir: 1 | -1 }
  | { t: 'anun'; seat: number }
  | { t: 'catch'; by: number; target: number }
  | { t: 'challenge'; by: number; target: number; bluff: boolean; hand: number[]; against: Color; stack: number }
  | { t: 'turn'; seat: number }
  | { t: 'roundEnd'; result: RoundResult }
  | { t: 'matchEnd'; winner: number };

export type EngineError =
  | 'notYourTurn'
  | 'notInHand'
  | 'notPlayable'
  | 'needColor'
  | 'needTarget'
  | 'mustPlay'
  | 'cannotChallenge'
  | 'cannotCall'
  | 'cannotCatch'
  | 'wrongPhase';

export type ActionResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: EngineError };

/** What one seat is allowed to know. Shared by the UI and the bots. */
export interface PlayerView {
  me: number;
  rules: Rules;
  hand: number[];
  counts: number[];
  called: boolean[];
  exposed: boolean[];
  scores: number[];
  drawCount: number;
  /** Most recent discards, last is the top card. */
  discard: number[];
  color: Color;
  dir: 1 | -1;
  turn: number;
  phase: Phase;
  stack: number;
  stackRank: number;
  /** Seat whose Wild +4 can be challenged right now, or -1. */
  challengeable: number;
  /** Only visible to its owner. */
  drawn: number | null;
  round: number;
  result: RoundResult | null;
}
