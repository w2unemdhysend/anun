import { TOP } from '../maps/waystones';
import { isBoss } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { Foe, Hero } from '../realm/types';
import { floorAt, openAt } from '../world/ground';
import type { Spot } from '../world/plan';
import { found } from './roll';
import { PLACES, type Stash } from './stash';
import { EMBERS, RARITIES, type EmberId, type GearRarity, type Loot } from './types';

/**
 * Who leaves what behind. Only the host throws these dice, and for every hero on its own: what lies there for one of them is
 * nobody else's. The dice are not those of the rules, so a fight goes the same way whether something falls or not.
 */
export type Source = 'small' | 'elite' | 'keeper' | 'master' | 'chest0' | 'chest1' | 'chest2' | 'shrine';
interface Lays {
  /** How likely there is a thing at all, and how many there are at most: each one is thrown for by itself. */
  chance: number;
  many: number;
  /** How likely each rarity is. */
  odds: readonly [common: number, magic: number, rare: number, legendary: number];
  /** How likely a stone. */
  ember: number;
}
export const LAYS: Readonly<Record<Source, Lays>> = {
  small: { chance: 0.012, many: 1, odds: [0.62, 0.31, 0.066, 0.004], ember: 0.0006 },
  elite: { chance: 0.24, many: 1, odds: [0.3, 0.46, 0.21, 0.03], ember: 0.03 },
  keeper: { chance: 1, many: 1, odds: [0, 0.5, 0.42, 0.08], ember: 0.2 },
  master: { chance: 1, many: 2, odds: [0, 0, 0.78, 0.22], ember: 1 },
  chest0: { chance: 0.2, many: 1, odds: [0.5, 0.4, 0.09, 0.01], ember: 0.02 },
  chest1: { chance: 0.4, many: 1, odds: [0.15, 0.55, 0.26, 0.04], ember: 0.06 },
  chest2: { chance: 0.75, many: 1, odds: [0, 0.4, 0.5, 0.1], ember: 0.15 },
  shrine: { chance: 0.5, many: 1, odds: [0, 0.4, 0.5, 0.1], ember: 1 },
};
/** One hero never has more of it on the ground. The plainest goes first. */
export const LYING = 28;
/** Metres from which it comes into one's hands by walking over it. */
export const TREAD = 1.5;

/** Which rarity. `luck` is how much likelier the two best ones are. */
export function rarityOf(rnd: () => number, odds: Lays['odds'], luck = 1, least: GearRarity = 'common'): GearRarity {
  const all = odds.map((n, i) => (i < RARITIES.indexOf(least) ? 0 : i > 1 ? n * luck : n));
  let at = rnd() * all.reduce((a, b) => a + b, 0);
  return RARITIES.find((_, i) => (at -= all[i]!) < 0) ?? least;
}
/** A place beside another one, where somebody can stand. */
function beside(r: Realm, at: Spot, rnd: () => number): Spot {
  for (let i = 0; i < 6; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 0.9 + rnd() * 1.1;
    const [x, z] = [at.x + Math.cos(a) * d, at.z + Math.sin(a) * d];
    const y = floorAt(r.place, x, z);
    if (Math.abs(y - at.y) < 1 && openAt(r.place, x, y + 0.8, z, 0.35)) return { x, y, z };
  }
  const y = floorAt(r.place, at.x, at.z);
  // Over a pit, or in the air: at the feet of somebody, or it would be lost.
  if (Number.isFinite(y) && Math.abs(y - at.y) < 6) return { x: at.x, y, z: at.z };
  const h = r.heroes.find((q) => !q.gone);
  return h ? { ...h.safe } : { x: at.x, y: at.y, z: at.z };
}
const luckOf = (r: Realm): number => r.fate?.rare ?? 1;
const tierOf = (r: Realm): number => Math.min(TOP, Math.max(1, r.terms.order.tier));

function lay(r: Realm, what: Loot['what'], at: Spot, seat: number): void {
  const mine = r.loot.filter((l) => l.seat === seat && 'gear' in l.what);
  if (mine.length >= LYING) {
    const worst = mine.reduce((a, b) => (worth(b) < worth(a) ? b : a));
    r.loot.splice(r.loot.indexOf(worst), 1);
    r.tell({ e: 'taken', id: worst.id, by: -1 });
  }
  r.lay(what, at, seat);
}
const worth = (l: Loot): number => ('gear' in l.what ? RARITIES.indexOf(l.what.gear.rarity) * 100 + l.what.gear.tier : 1000);

/** What this source leaves, for everybody or for one of them. */
export function leaves(r: Realm, from: Source, at: Spot, only?: Hero): void {
  if (!r.auth || r.mode !== 'depths') return;
  const s = LAYS[from];
  const rnd = r.finds;
  for (const h of only ? [only] : r.heroes) {
    if (h.gone) continue;
    for (let i = 0; i < s.many; i++) if (rnd() < s.chance * r.config.drops) lay(r, { gear: found(rnd, h.cls, rarityOf(rnd, s.odds, luckOf(r)), tierOf(r)) }, beside(r, at, rnd), h.id);
    if (rnd() < s.ember * (s.ember < 1 ? r.config.drops : 1)) lay(r, { ember: EMBERS[Math.floor(rnd() * EMBERS.length)]! }, beside(r, at, rnd), h.id);
  }
}
/** Somebody of the dead has fallen. Whoever was called in the middle of a fight has nothing on them. */
export function spoils(r: Realm, f: Foe): void {
  const from: Source = isBoss(f.kind) ? 'master' : f.keeper ? 'keeper' : f.elite ? 'elite' : 'small';
  if (from === 'small' && f.room === -1) return;
  leaves(r, from, f);
}
/** Something good at a place: for one seat, or for everybody with -1. At least of this rarity, and with a stone if one is asked for. */
export function treasure(r: Realm, at: Spot, seat: number, rarity: GearRarity = 'rare', ember: EmberId | boolean = false): void {
  if (!r.auth) return;
  const rnd = r.finds;
  for (const h of r.heroes) {
    if (h.gone || (seat >= 0 && h.id !== seat)) continue;
    lay(r, { gear: found(rnd, h.cls, rarityOf(rnd, LAYS.master.odds, luckOf(r), rarity), tierOf(r)) }, beside(r, at, rnd), h.id);
    if (ember) lay(r, { ember: ember === true ? EMBERS[Math.floor(rnd() * EMBERS.length)]! : ember }, beside(r, at, rnd), h.id);
  }
}

/* ------------------------------------------------------------ picking it up */

/** Seconds until one asks for the same thing again: a word can get lost. */
const AGAIN = 1.2;
/**
 * The own hand, in the page of whoever plays. It asks for what one walks over as long as there is room for it, and says what
 * has really come. What does not fit stays where it is.
 */
export class Hand {
  /** What was asked for, and when. */
  private readonly asked = new Map<number, { what: Loot['what']; at: number }>();
  private place: Realm | null = null;
  /** There was something, but no room for it: the page can say so. */
  full = false;

  step(r: Realm, me: number, stash: Stash, take: (id: number) => boolean): void {
    if (this.place !== r) {
      this.place = r;
      // The clock begins anew. Somebody may still answer for the last place.
      for (const q of this.asked.values()) q.at = -AGAIN;
    }
    this.full = false;
    const h = r.hero(me);
    if (!h || h.down || h.gone) return;
    let free = PLACES - stash.bag.length - [...this.asked.values()].filter((q) => 'gear' in q.what && r.time - q.at < AGAIN).length;
    for (const l of [...r.loot]) {
      if (l.seat !== me || Math.hypot(l.x - h.x, l.z - h.z) > TREAD || Math.abs(l.y - h.y) > 1.8) continue;
      const old = this.asked.get(l.id);
      if (old && r.time - old.at < AGAIN) continue;
      if ('gear' in l.what && free <= 0) {
        this.full = true;
        continue;
      }
      this.asked.set(l.id, { what: l.what, at: r.time });
      if ('gear' in l.what) free--;
      if (!take(l.id)) this.asked.delete(l.id);
    }
  }
  /** The host says that it is taken. Gives back what it was, when it was for this hand. */
  taken(id: number, by: number, me: number): Loot['what'] | null {
    const q = this.asked.get(id);
    this.asked.delete(id);
    return q && by === me ? q.what : null;
  }
}
