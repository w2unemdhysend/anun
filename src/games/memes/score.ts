/**
 * Five steps from "not funny" to "in tears", and what they are worth.
 *
 * People use such a scale differently: for one a three is praise, another starts at four. So before the
 * votes are averaged, each one is moved by how much its judge differs from the judge in the middle of the
 * table this round. The fewer memes somebody has rated, the less they are moved. Whoever rates everybody
 * down to win gains little by it, because it shows.
 *
 * 1 is worth nothing, 5 is worth 1000, and every step in between 250.
 */

export type Votes = readonly (number | null)[];

export interface Verdict {
  points: number;
  /** The plain average of what was clicked, or null without a vote. */
  mean: number | null;
  n: number;
  /** How many ones, twos, threes, fours and fives. */
  bins: number[];
  /** By how much each vote was moved, in the order of the seats that voted. */
  shift: number[];
}

/** Judging this many memes counts half as much as being sure. */
const DOUBT = 2;
/** Nobody is moved by more than this. */
const MOST = 1.5;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
function middle(list: readonly number[]): number {
  const s = [...list].sort((a, b) => a - b);
  const at = (s.length - 1) / 2;
  return s.length ? (s[Math.floor(at)]! + s[Math.ceil(at)]!) / 2 : 0;
}

/** One row per meme, one column per seat. null: did not vote, or was not allowed to. */
export function judge(memes: readonly Votes[]): Verdict[] {
  const seats = Math.max(0, ...memes.map((m) => m.length));
  const sums = memes.map((m) => ({ sum: m.reduce<number>((n, v) => n + (v ?? 0), 0), n: m.filter((v) => v !== null).length }));
  // How much higher or lower somebody votes than the others do on the same memes.
  const leans = Array.from({ length: seats }, (_, seat) => {
    let [off, seen] = [0, 0];
    memes.forEach((m, i) => {
      const v = m[seat] ?? null;
      const { sum, n } = sums[i]!;
      if (v === null || n < 2) return;
      off += v - (sum - v) / (n - 1);
      seen++;
    });
    return seen > 1 ? off / (seen + DOUBT) : null;
  });
  const usual = middle(leans.filter((l) => l !== null));
  const lean = leans.map((l) => (l === null ? 0 : clamp(l - usual, -MOST, MOST)));
  return memes.map((m, i) => {
    const { sum, n } = sums[i]!;
    const bins = [1, 2, 3, 4, 5].map((k) => m.filter((v) => v === k).length);
    if (!n) return { points: 0, mean: null, n, bins, shift: [] };
    const shift = m.flatMap((v, seat) => (v === null ? [] : [-lean[seat]!]));
    const fair = clamp((sum + shift.reduce((a, b) => a + b, 0)) / n, 1, 5);
    return { points: Math.round((fair - 1) * 25) * 10, mean: sum / n, n, bins, shift };
  });
}
