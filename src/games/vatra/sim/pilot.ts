import { HALL, type ClassId, type GiftId, type Input, type Sight } from '../types';
import { GIFTS } from './data';
import { BLOCKS, BODY } from './walk';
import { standing } from './world';

/** A simple player for tests and demos: keeps its distance, picks up what lies around, kindles braziers and raises friends. */

const IDLE: Input = { x: 0, z: 0, aim: null, act: false };
/** How near each class lets the dead come. */
const SHY: Record<ClassId, number> = { warrior: 1.5, warlock: 2.4, ranger: 3.4, cleric: 1.8 };
/** Closer than this the hands reach them. 0 for those who throw things. */
const REACH: Record<ClassId, number> = { warrior: 2.6, warlock: 0, ranger: 0, cleric: 2.6 };
/** The dead within this distance matter, and it looks so far ahead. */
const SEES = 7;
const AHEAD = 1.5;
const WAYS = 16;

export function pilot(sight: Sight, seat: number): Input {
  const me = sight.heroes.find((h) => h.id === seat);
  if (!me || !standing(me) || sight.phase !== 'play') return { ...IDLE };
  const near = sight.foes.filter((f) => Math.abs(f.x - me.x) < SEES && Math.abs(f.z - me.z) < SEES);
  const goal = wants(sight, seat, near.length);
  // The less health is left, the more room it wants.
  const shy = SHY[me.cls] * (1.35 - 0.6 * (me.hp / me.maxHp));
  let best = { x: 0, z: 0, score: worthOf(sight, near, me.x, me.z, shy) + (goal.stay ? 1 : -0.3) };
  for (let i = 0; i < WAYS; i++) {
    const x = Math.cos((i / WAYS) * 2 * Math.PI);
    const z = Math.sin((i / WAYS) * 2 * Math.PI);
    const score = worthOf(sight, near, me.x + x * AHEAD, me.z + z * AHEAD, shy) + (x * goal.x + z * goal.z) * goal.pull;
    if (score > best.score) best = { x, z, score };
  }
  const close = near.filter((f) => Math.hypot(f.x - me.x, f.z - me.z) < 4.5).length;
  const hurt = sight.heroes.some((h) => !h.gone && Math.hypot(h.x - me.x, h.z - me.z) < 7 && (h.down || h.hp < h.maxHp * 0.55));
  return { x: best.x, z: best.z, aim: null, act: me.wait <= 0 && (me.cls === 'cleric' ? hurt : close >= 4) };
}

/** How good it would be to stand there: far from the dead, their blows and the wall. */
function worthOf(sight: Sight, near: Sight['foes'], x: number, z: number, shy: number): number {
  let bad = Math.max(0, Math.hypot(x, z) - (HALL - 5)) * 0.5;
  for (const f of near) {
    const far = Math.hypot(f.x - x, f.z - z) - (f.kind === 'morok' ? 1.6 : f.elite ? 1 : 0);
    if (far < shy * 2) bad += (shy / Math.max(0.4, far)) ** 2 * 0.3;
  }
  for (const [bx, bz, r] of BLOCKS) if (Math.hypot(bx - x, bz - z) < r + BODY) bad += 1.5;
  for (const zone of sight.zones) if ((zone.kind === 'warn' || zone.kind === 'dark') && Math.hypot(zone.x - x, zone.z - z) < zone.r + 0.7) bad += 3;
  for (const s of sight.shots) if ((s.kind === 'bone' || s.kind === 'dark') && Math.hypot(s.x + s.vx * 0.25 - x, s.z + s.vz * 0.25 - z) < 0.9) bad += 1;
  return -bad;
}

/** Where to: a friend on the ground, a brazier, things that lie around, or else in a circle around the fire. */
function wants(sight: Sight, seat: number, crowded: number): { x: number; z: number; pull: number; stay: boolean } {
  const me = sight.heroes.find((h) => h.id === seat)!;
  const to = (at: { x: number; z: number }, pull: number, near = 0): { x: number; z: number; pull: number; stay: boolean } => {
    const far = Math.hypot(at.x - me.x, at.z - me.z) || 1;
    return { x: (at.x - me.x) / far, z: (at.z - me.z) / far, pull: far < near ? 0 : pull, stay: far < near };
  };
  const nearest = <T extends { x: number; z: number }>(list: readonly T[], within: number): T | null => {
    let [best, found]: [number, T | null] = [within, null];
    for (const one of list) {
      const far = Math.hypot(one.x - me.x, one.z - me.z);
      if (far < best) [best, found] = [far, one];
    }
    return found;
  };
  const fallen = nearest(sight.heroes.filter((h) => h.down && !h.gone), 40);
  if (fallen) return to(fallen, 2, 1.4);
  const weak = me.hp < me.maxHp * 0.5;
  const thing = nearest(sight.drops.filter((d) => d.kind !== 'heart' || me.hp < me.maxHp * 0.8), weak ? 25 : 14);
  if (thing) return to(thing, 1.4);
  // A fire that has almost gone out heals nobody. Then only souls help.
  const home = weak && sight.fireR > 4;
  const inside = Math.max(2.6, Math.min(6, sight.fireR - 2));
  if (home && Math.hypot(me.x, me.z) > inside + 1) return to({ x: 0, z: 0 }, 1.2);
  const brazier = nearest(sight.braziers.filter((b) => b.lit < 1), 60);
  if (brazier && !weak && (crowded < 14 || sight.foes.some((f) => f.kind === 'morok'))) return to(brazier, 1.1, 1.9);
  // Whoever fights with his hands has to go to the dead.
  if (!home && REACH[me.cls] && me.hp > me.maxHp * 0.4) {
    const prey = nearest(sight.foes, 20);
    if (prey && Math.hypot(prey.x - me.x, prey.z - me.z) > REACH[me.cls]) return to(prey, 0.8);
  }
  let [x, z] = [0, 0];
  for (const s of sight.souls) {
    const far = Math.hypot(s.x - me.x, s.z - me.z) + 1;
    if (far < 12) [x, z] = [x + ((s.x - me.x) / far ** 2.5) * s.worth ** 0.5, z + ((s.z - me.z) / far ** 2.5) * s.worth ** 0.5];
  }
  // A wide circle, wider than the light when there is nothing to fear.
  const out = Math.hypot(me.x, me.z) || 1;
  const ring = home ? inside : 13;
  const [cx, cz] = [-me.z / out + ((me.x / out) * (ring - out)) / 5, me.x / out + ((me.z / out) * (ring - out)) / 5];
  const long = Math.hypot(x, z);
  if (long > 0.0001) [x, z] = [(x / long) * 0.9 + cx, (z / long) * 0.9 + cz];
  else [x, z] = [cx, cz];
  const all = Math.hypot(x, z) || 1;
  return { x: x / all, z: z / all, pull: 0.9, stay: false };
}

/** What it likes, the best first. Everything else comes after that, as offered. */
const LIKES: Record<ClassId, readonly GiftId[]> = {
  warrior: ['sweep', 'quake', 'molten', 'might', 'haste', 'vigor', 'guard', 'trail', 'bulwark', 'bell', 'mend', 'crit'],
  warlock: ['bolts', 'orbs', 'blast', 'might', 'haste', 'bell', 'swift', 'vigor', 'trail', 'reach', 'pyre', 'guard'],
  ranger: ['volley', 'pierce', 'might', 'haste', 'crit', 'bell', 'trail', 'swift', 'vigor', 'cruelty', 'hawk', 'barbs'],
  cleric: ['halo', 'smite', 'might', 'haste', 'reach', 'mercy', 'vigor', 'trail', 'wisps', 'guard', 'bell', 'vow'],
};

/** The gift it would take. What it already has goes before something new of the same worth. */
export function wish(sight: Sight, seat: number): number {
  const me = sight.heroes.find((h) => h.id === seat);
  const offers = sight.choice?.offers[seat];
  if (!me || !offers?.length) return 0;
  const likes = LIKES[me.cls];
  const score = (gift: GiftId, level: number): number => (likes.includes(gift) ? likes.length - likes.indexOf(gift) : 0) + (level > 1 ? 3 : 0) + (GIFTS[gift].kind === 'craft' ? 1 : 0);
  let best = 0;
  offers.forEach((o, i) => {
    if (score(o.gift, o.level) > score(offers[best].gift, offers[best].level)) best = i;
  });
  return best;
}
