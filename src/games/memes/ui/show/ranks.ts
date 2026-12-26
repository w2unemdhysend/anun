/** Who stands where, and numbers as they are written. No browser code. */

/** Equal scores share a place, and the next one is skipped: 1, 1, 3. */
export const placesOf = (scores: readonly number[]): number[] => scores.map((n) => 1 + scores.filter((m) => m > n).length);

/** Seats from first to last. */
export const orderOf = (scores: readonly number[]): number[] => scores.map((_, seat) => seat).sort((a, b) => scores[b]! - scores[a]! || a - b);

export interface Stand {
  seat: number;
  place: number;
}

/** The first three places. Whoever shares a place comes along, and where they are too many nobody of them does: the table has them all. */
export function podiumOf(scores: readonly number[], most = 4): Stand[] {
  if (!scores.some((n) => n > 0)) return [];
  const places = placesOf(scores);
  let top = orderOf(scores).flatMap((seat) => (places[seat]! <= 3 ? [{ seat, place: places[seat]! }] : []));
  while (top.length > most) top = top.filter((s) => s.place < top.at(-1)!.place);
  return top;
}

/** From left to right: the winner in the middle, unless there are two of them. */
export const sideBySide = (top: readonly Stand[]): Stand[] => (top.length > 2 && top[1]!.place > 1 ? [top[1]!, top[0]!, ...top.slice(2)] : [...top]);

/** Heights of five bars, as shares of the longest. */
export function barsOf(bins: readonly number[]): number[] {
  const most = Math.max(1, ...bins);
  return bins.map((n) => n / most);
}

/** How many ones, twos, threes, fours and fives. */
export const countOf = (votes: readonly (number | null)[]): number[] => [1, 2, 3, 4, 5].map((n) => votes.filter((v) => v === n).length);

export function meanOf(votes: readonly (number | null)[]): number | null {
  const given = votes.filter((v) => v !== null);
  return given.length ? given.reduce((a, b) => a + b, 0) / given.length : null;
}

/** 1 000. The space is thin and never breaks. */
export const grouped = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');

export const decimal = (n: number, comma: string): string => (Math.round(n * 10) / 10).toFixed(1).replace('.', comma);
