/** Equal scores share a place, and the next one is skipped: 1, 1, 3. */
export const placesOf = (scores: readonly number[]): number[] => scores.map((n) => 1 + scores.filter((m) => m > n).length);
