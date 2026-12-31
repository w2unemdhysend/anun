import { leaves } from '../equipment/loot';
import { BiomeRegistry } from '../world/biomes/registry';
import { floorAt, openAt } from '../world/ground';
import type { Spot } from '../world/plan';
import { HEAVY, LETTER } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { FoeKind } from '../realm/types';

/** Seconds that one has to live through, and how often more of them come. */
export const CURSE = 35;
const EVERY = 4.4;
/** Whoever goes farther away than this for so long has given up. */
const LEFT = 26;
const PATIENCE = 4;
/** The dead of a curse belong to no room. */
export const CURSED = -2;

/** Those who live in this land and are light enough to come up out of the ground. */
export function locals(r: Realm): FoeKind[] {
  const all = BiomeRegistry[r.place.biome].crowd.slice(0, 5).join('');
  return [...all].map((l) => LETTER[l]!).filter((k) => !HEAVY.has(k));
}

/** Lets some of them rise around a place. No more than the machine can take. */
export function summon(r: Realm, at: Spot, n: number, near: number, far: number, room: number, kinds: readonly FoeKind[] = locals(r)): number {
  let made = 0;
  const most = Math.min(n, r.most - r.awake());
  for (let i = 0; i < most * 3 && made < most; i++) {
    const a = r.rnd() * Math.PI * 2;
    const d = near + r.rnd() * (far - near);
    const [x, z] = [at.x + Math.cos(a) * d, at.z + Math.sin(a) * d];
    const y = floorAt(r.place, x, z);
    if (Math.abs(y - at.y) > 1.6 || !openAt(r.place, x, y + 1, z, 0.5)) continue;
    const o = r.spawn(kinds[Math.floor(r.rnd() * kinds.length)]!, x, y, z);
    if (!o) continue;
    Object.assign(o, { act: 'rise', long: 0.9, room });
    made++;
  }
  return made;
}

/** A hand on the stone wakes it. */
export function curse(r: Realm, at: Spot): boolean {
  const s = r.shrine;
  if (!r.auth || !s || s.state !== 'idle' || r.phase !== 'seek' || Math.hypot(s.x - at.x, s.z - at.z) > 3.4 || Math.abs(s.y - at.y) > 2) return false;
  Object.assign(s, { state: 'on', left: CURSE });
  r.tell({ e: 'shrine', s: 'on' });
  return true;
}

export function cursed(r: Realm, dt: number): void {
  const s = r.shrine;
  if (!s || s.state !== 'on') return;
  const was = s.left;
  s.left = Math.max(0, s.left - dt);
  if (!r.auth) return;
  const near = r.heroes.some((h) => !h.down && !h.gone && Math.hypot(h.x - s.x, h.z - s.z) < LEFT);
  s.away = near ? 0 : s.away + dt;
  if (s.away > PATIENCE || r.phase !== 'seek') return end(r, 'lost');
  if (Math.floor(was / EVERY) !== Math.floor(s.left / EVERY)) summon(r, s, 4 + Math.ceil(r.terms.order.tier / 3) + r.heroes.length, 6, 12, CURSED);
  if (s.left > 0) return;
  r.drop('chest', 1, s);
  r.drop('stone', Math.min(10, r.terms.order.tier + 1), s);
  if (r.rnd() < 0.5) r.drop('stone', r.terms.order.tier, s);
  leaves(r, 'shrine', s);
  end(r, 'won');
}
function end(r: Realm, state: 'won' | 'lost'): void {
  Object.assign(r.shrine!, { state, left: 0 });
  r.tell({ e: 'shrine', s: state });
  // Whoever is left of them crumbles.
  for (const f of r.foes) if (f.room === CURSED && f.hp > 0) r.harm(f, 1e9, null, { how: 'burn' });
}
