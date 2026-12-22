/**
 * Card identity. A card is a plain integer id; its face is derived from the id,
 * so hands serialise as number[] and a hidden card is simply an id that is never sent.
 */
export const COLOR_NAMES = ['red', 'blue', 'green', 'yellow'] as const;
export type Color = 0 | 1 | 2 | 3;
export const COLORS: readonly Color[] = [0, 1, 2, 3];

export const SKIP = 10;
export const REVERSE = 11;
export const DRAW2 = 12;
export const WILD = 13;
export const WILD4 = 14;

export const DECK_SIZE = 108;
export const FACE_COUNT = 54;
export const FACE_WILD = 52;
export const FACE_WILD4 = 53;

export interface Face {
  /** null for wild cards */
  color: Color | null;
  /** 0-9 digits, then SKIP / REVERSE / DRAW2 / WILD / WILD4 */
  rank: number;
}

const FACES: Face[] = [];
for (const color of COLORS) {
  FACES.push({ color, rank: 0 });
  for (let rank = 1; rank <= DRAW2; rank++) FACES.push({ color, rank }, { color, rank });
}
for (let i = 0; i < 4; i++) FACES.push({ color: null, rank: WILD });
for (let i = 0; i < 4; i++) FACES.push({ color: null, rank: WILD4 });

export const faceOf = (id: number): Face => FACES[id % DECK_SIZE]!;
export const rankOf = (id: number): number => faceOf(id).rank;
export const colorOf = (id: number): Color | null => faceOf(id).color;
export const isWild = (id: number): boolean => faceOf(id).color === null;

/** 0..53 index of the artwork used for a card. */
export function faceIndex(id: number): number {
  const f = faceOf(id);
  if (f.color === null) return f.rank === WILD ? FACE_WILD : FACE_WILD4;
  return f.color * 13 + f.rank;
}

export const decksFor = (players: number): 1 | 2 => (players >= 7 ? 2 : 1);

export function buildDeck(players: number): number[] {
  return Array.from({ length: DECK_SIZE * decksFor(players) }, (_, i) => i);
}

/** First id in the deck with the given face; `copy` picks later duplicates. */
export function cardId(color: Color | null, rank: number, copy = 0): number {
  let left = copy;
  for (let i = 0; i < DECK_SIZE; i++) {
    const f = FACES[i]!;
    if (f.color === color && f.rank === rank && left-- === 0) return i;
  }
  return DECK_SIZE + cardId(color, rank, copy - FACES.filter((f) => f.color === color && f.rank === rank).length);
}

export function pointsOf(id: number): number {
  const { rank } = faceOf(id);
  if (rank >= WILD) return 50;
  if (rank >= SKIP) return 20;
  return rank;
}

export const pointsIn = (hand: readonly number[]): number => hand.reduce((sum, id) => sum + pointsOf(id), 0);

/** Colour by colour, then by rank, wilds last. */
export function sortHand(hand: readonly number[]): number[] {
  return [...hand].sort((a, b) => faceIndex(a) - faceIndex(b) || a - b);
}
