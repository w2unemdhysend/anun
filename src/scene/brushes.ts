import { DH, DW, type Ctx } from './cardInk';
import type { SuitTone } from './palette';

/** What the picture decks have in common. */

export const MID = [DW / 2, DH / 2] as const;
export const TAU = Math.PI * 2;
/** Stands in for a suit on the Wilds. */
export const NIGHT: SuitTone = { base: '#352d3c', light: '#8d819a', dark: '#1d1822', deep: '#0b090e' };

/**
 * A deck is a handful of brushes: what fills the card, what stands behind the sign, the sign itself and the border.
 * Ground, frame and index look the same from both ends of the card, as on any real one.
 */
export interface Brushes {
  ground(c: Ctx, suit: number, seed: number): void;
  /** The plate behind the sign. */
  medal(c: Ctx, tone: SuitTone, suit: number): void;
  /** Rank 0 to 9, Skip, Reverse or Draw Two, in the middle of the card. */
  sign(c: Ctx, rank: number, tone: SuitTone, suit: number): void;
  frame(c: Ctx, tone: SuitTone): void;
  /** Rank and suit sign in two opposite corners. */
  index(c: Ctx, rank: number, suit: number, tone: SuitTone, symbols: boolean): void;
  /** +4 on the wild card that has one. */
  plus4(c: Ctx): void;
  back(c: Ctx): void;
}

/** The same thing twice, the second time upside down: a card has no wrong way up. */
export function twice(c: Ctx, draw: () => void): void {
  draw();
  c.save();
  c.translate(DW, DH);
  c.rotate(Math.PI);
  draw();
  c.restore();
}

/** Runs a drawing at twelve small offsets to give it an even outline. */
export function outline(c: Ctx, r: number, draw: () => void): void {
  for (let i = 0; i < 12; i++) {
    c.save();
    c.translate(Math.cos((i / 12) * TAU) * r, Math.sin((i / 12) * TAU) * r);
    draw();
    c.restore();
  }
}

/** Draws at another size without moving the middle of the card. */
export function sized(c: Ctx, k: number, draw: () => void): void {
  c.save();
  c.translate(...MID);
  c.scale(k, k);
  c.translate(-MID[0], -MID[1]);
  draw();
  c.restore();
}

/** Points on a circle around the middle of the card, `n` of them. */
export const around = (n: number, r: (i: number) => number, turn = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + turn;
    return [MID[0] + Math.cos(a) * r(i), MID[1] + Math.sin(a) * r(i)];
  });
