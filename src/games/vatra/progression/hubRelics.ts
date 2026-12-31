/**
 * Table Sparks: what finished matches at the other tables of ANUN.io leave for this game. They lie in the shared record of the player
 * (src/profile/progress.ts pays them), and at the altar they wake the Deck of Chaos. Nothing here knows anything about this game, because
 * the page of the hub reads it too.
 */

/** What one finished match leaves. A table that is not named here leaves nothing: this game does not feed itself. */
export const LEAVES: Readonly<Partial<Record<string, number>>> = { anun: 3, spygrid: 2, memes: 2 };
/** More of them do not fit on the table. */
export const MOST_SPARKS = 99;
/** What the Deck of Chaos costs for one run: one match of ANUN. */
export const STAKE = 3;

export const sparksOf = (game: string): number => (Object.hasOwn(LEAVES, game) ? LEAVES[game]! : 0);
/** Whatever was stored, made into a number of sparks. */
export const cleanSparks = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(MOST_SPARKS, Math.max(0, Math.floor(v))) : 0);
