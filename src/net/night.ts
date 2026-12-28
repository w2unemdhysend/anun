/**
 * The score of a whole evening: every match in a room counts, whatever the game. It belongs to people, not to seats,
 * so nobody loses it by coming back later or to another seat. Bots take places in a match but have no line of their own.
 */
export interface NightRow {
  /** Who this is, across seats and visits. A secret of the host's browser. */
  who: string;
  /** The seat they had last. */
  id: string;
  name: string;
  avatar: string;
  points: number;
  wins: number;
  played: number;
  /** What the latest match has brought, or null for somebody who was not in it. */
  last: number | null;
}

export interface Night {
  matches: number;
  rows: NightRow[];
  /** The match on the table is already in these numbers. */
  counted: boolean;
  /** The host has closed the evening: this is how it ended. The next match begins a new one. */
  done: boolean;
}

/** What everybody in the room gets to see. */
export interface NightView {
  matches: number;
  /** The match on the table is already in these numbers. */
  fresh: boolean;
  done: boolean;
  /** Best first. */
  rows: (Omit<NightRow, 'who'> & { place: number })[];
}

/** Enough for a room of twelve in which people come and go. */
const MOST = 24;

export const freshNight = (): Night => ({ matches: 0, rows: [], counted: false, done: false });

/** Before a match: from here on its end counts. */
export const reopen = (night: Night): Night => (night.done ? freshNight() : { ...night, counted: false });

/** 3, 2 and 1 for the first three places. Whoever is last gets nothing, as long as anybody or the game itself was better. */
export function pointsOf(places: readonly (number | null)[]): number[] {
  const last = Math.max(1, ...places.filter((p) => p !== null));
  return places.map((p) => (p === null || (p === last && last > 1) ? 0 : Math.max(0, 4 - p)));
}

/** Adds a finished match. `people` and `places` go by seat; null is a bot, or somebody who was only watching. */
export function count(night: Night, people: readonly (Pick<NightRow, 'who' | 'id' | 'name' | 'avatar'> | null)[], places: readonly (number | null)[]): Night {
  if (night.counted) return night;
  const points = pointsOf(places);
  const rows = new Map(night.rows.map((r) => [r.who, { ...r, last: null } as NightRow]));
  people.forEach((p, seat) => {
    const place = places[seat] ?? null;
    if (!p || place === null) return;
    const old = rows.get(p.who);
    rows.set(p.who, { ...p, points: (old?.points ?? 0) + points[seat]!, wins: (old?.wins ?? 0) + Number(place === 1), played: (old?.played ?? 0) + 1, last: points[seat]! });
  });
  const kept = [...rows.values()].sort((a, b) => Number(b.last !== null) - Number(a.last !== null) || b.points - a.points).slice(0, MOST);
  return { matches: night.matches + 1, rows: kept, counted: true, done: false };
}

/** Best first. Points decide, then victories; where both are equal the place is shared. */
export function standings(night: Night): NightView['rows'] {
  const ahead = (a: NightRow, b: NightRow): number => b.points - a.points || b.wins - a.wins;
  return [...night.rows]
    .sort((a, b) => ahead(a, b) || a.name.localeCompare(b.name))
    .map(({ who: _, ...row }, _i, all) => ({ ...row, place: 1 + all.filter((r) => ahead(r as NightRow, row as NightRow) < 0).length }));
}
