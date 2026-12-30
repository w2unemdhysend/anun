import type { ClassId, GiftId } from '../types';
import type { Body, Fighter } from './bodies';
import { ARROW, AURA, BLESS, BOLT, CHARM, CRAFT, HEROES, ORBS, QUAKE, RAIN, RING, SLAM, SWEEP } from './data';
import { throwBack } from './dead';
import { burst } from './things';
import { standing, type World } from './world';

/** Everything a hero does by himself or with the key of the skill. */

const FULL = Math.PI * 2;
const has = (h: Fighter, gift: GiftId): number => h.gifts[gift] ?? 0;
/** What a charm does at the level this hero has. */
const at = (list: readonly number[], level: number): number => list[level - 1];

/** Fire on the ring around a hero: the orbs of a warlock and the lights of the wisps. */
const ownOrbs = (h: Fighter): number => (h.cls === 'warlock' ? ORBS.count + has(h, 'orbs') : 0);
export const orbsOf = (h: Fighter): number => ownOrbs(h) + (has(h, 'wisps') ? at(CHARM.wisps.count, has(h, 'wisps')) : 0);

/** The nearest dead, nearest first. */
export function aims(w: World, x: number, z: number, reach: number, count: number): Body[] {
  const best: Body[] = [];
  const far: number[] = [];
  for (const b of w.foes) {
    if (!b.alive) continue;
    const d = Math.hypot(b.x - x, b.z - z) - b.r;
    if (d > reach || (best.length === count && d >= far[count - 1])) continue;
    let i = Math.min(best.length, count - 1);
    for (; i > 0 && far[i - 1] > d; i--) [best[i], far[i]] = [best[i - 1], far[i - 1]];
    [best[i], far[i]] = [b, d];
  }
  return best;
}

export function fight(w: World, h: Fighter, dt: number, aim: number | null): void {
  const { next, stats } = h;
  for (const key of ['arm', 'sparks', 'smite'] as const) next[key] -= dt * stats.haste;
  for (const key of ['bell', 'vow', 'push', 'rime'] as const) next[key] -= dt;
  // Whoever finds nobody stays ready.
  if (next.arm <= 0) next.arm = WEAPONS[h.cls](w, h, aim) ? next.arm + HEROES[h.cls].every : 0;
  if (h.orbs) circle(w, h, dt);
  if (h.aura) comfort(w, h, dt);
  if (h.gifts.sparks && next.sparks <= 0) next.sparks = sparks(w, h) ? CHARM.sparks.every : 0;
  if (h.gifts.bell && next.bell <= 0) next.bell = bell(w, h) ? at(CHARM.bell.every, h.gifts.bell) : 0;
  if (h.gifts.smite && next.smite <= 0) next.smite = smite(w, h) ? CRAFT.smite.every : 0;
  if (h.gifts.rime && next.rime <= 0) next.rime = rime(w, h);
  if (h.gifts.vow && next.vow <= 0) next.vow = vow(w, h);
  if (h.gifts.bulwark && next.push <= 0) next.push = bulwark(w, h);
}

function swung(w: World, h: Fighter, face: number | null): true {
  if (face !== null) h.face = face;
  h.swing = 0;
  w.tell({ type: 'swing', hero: h.id, x: h.x, z: h.z });
  return true;
}

const WEAPONS: Record<ClassId, (w: World, h: Fighter, aim: number | null) => boolean> = {
  warrior(w, h, aim) {
    const r = HEROES.warrior.reach * h.stats.size;
    const [first] = aims(w, h.x, h.z, aim === null ? r : r * 1.4, 1);
    if (!first) return false;
    const face = aim ?? Math.atan2(first.z - h.z, first.x - h.x);
    const wide = Math.min(FULL, SWEEP.wide + CRAFT.sweep.wide * has(h, 'sweep'));
    swung(w, h, face);
    w.zone('sweep', h.x, h.z, r, 0.28, { face, wide, by: h.id });
    for (const b of w.near(h.x, h.z, r)) {
      const off = Math.abs(((Math.atan2(b.z - h.z, b.x - h.x) - face + 3 * Math.PI) % FULL) - Math.PI);
      if (off <= wide / 2 || Math.hypot(b.x - h.x, b.z - h.z) < b.r + 0.5) maul(w, h, b, 1 + CRAFT.sweep.damage * has(h, 'sweep'), SWEEP.push);
    }
    if (++h.blows % 3 === 0) quake(w, h, face);
    return true;
  },
  warlock(w, h, aim) {
    const { speed, burst: r } = BOLT;
    const count = 1 + has(h, 'bolts');
    const reach = HEROES.warlock.reach * h.stats.size;
    const targets = aims(w, h.x, h.z, reach, aim === null ? count : 1);
    if (!targets.length) return false;
    const blast = has(h, 'blast');
    for (let i = 0; i < count; i++) {
      const b = targets[i % targets.length];
      // Bolts that share a target or fly by hand open like a fan.
      const apart = aim === null ? (i >= targets.length ? 0.25 * (i % 2 ? 1 : -1) * Math.ceil(i / 2) : 0) : 0.2 * (i - (count - 1) / 2);
      const face = (aim ?? Math.atan2(b.z - h.z, b.x - h.x)) + apart;
      if (!i) swung(w, h, face);
      w.shoot({
        kind: 'bolt', x: h.x, z: h.z, vx: Math.cos(face) * speed, vz: Math.sin(face) * speed, life: reach / speed, by: h.id,
        damage: HEROES.warlock.damage * (1 + CRAFT.blast.damage * blast), through: 0, r: 0.35, burst: r * h.stats.size * (1 + CRAFT.blast.r * blast), goal: null,
      });
    }
    return true;
  },
  ranger(w, h, aim) {
    const reach = HEROES.ranger.reach * h.stats.size;
    const [first] = aims(w, h.x, h.z, reach * 0.9, 1);
    if (!first) return false;
    const face = aim ?? Math.atan2(first.z - h.z, first.x - h.x);
    swung(w, h, face);
    const count = ARROW.count + has(h, 'volley');
    for (let i = 0; i < count; i++) arrow(w, h, face + ARROW.apart * (i - (count - 1) / 2), 1);
    return true;
  },
  cleric(w, h) {
    const inside = w.near(h.x, h.z, h.aura);
    if (!inside.length) return false;
    swung(w, h, null);
    const damage = HEROES.cleric.damage * (1 + CRAFT.halo.damage * has(h, 'halo'));
    for (const b of inside) w.strike(b, damage, h.id);
    return true;
  },
};

/** One of the dead under the maul. */
function maul(w: World, h: Fighter, b: Body, times: number, push: number): void {
  w.strike(b, HEROES.warrior.damage * times, h.id);
  throwBack(b, h.x, h.z, push);
  const molten = has(h, 'molten');
  if (molten) w.ignite(b, CRAFT.molten.burn * molten, CRAFT.molten.time, h.id);
}

/** Every third blow goes into the ground. */
function quake(w: World, h: Fighter, face: number): void {
  const level = has(h, 'quake');
  const r = QUAKE.r * h.stats.size * (1 + CRAFT.quake.r * level);
  const [x, z] = [h.x + Math.cos(face) * QUAKE.ahead, h.z + Math.sin(face) * QUAKE.ahead];
  w.zone('slam', x, z, r, 0.5, { by: h.id });
  for (const b of w.near(x, z, r)) {
    maul(w, h, b, QUAKE.damage * (1 + CRAFT.quake.damage * level), 0);
    if (level) b.stun = Math.max(b.stun, CRAFT.quake.stun * level);
  }
}

function arrow(w: World, h: Fighter, face: number, times: number): void {
  const pierce = has(h, 'pierce');
  w.shoot({
    kind: 'arrow', x: h.x, z: h.z, vx: Math.cos(face) * ARROW.speed, vz: Math.sin(face) * ARROW.speed, life: (HEROES.ranger.reach * h.stats.size) / ARROW.speed, by: h.id,
    damage: HEROES.ranger.damage * times * (1 + CRAFT.pierce.damage * pierce + CRAFT.barbs.damage * has(h, 'barbs')), through: ARROW.through + pierce, r: 0.28 * h.stats.size, burst: 0, goal: null,
  });
}

/** Fire that circles around the hero. */
function circle(w: World, h: Fighter, dt: number): void {
  h.orbit = (h.orbit + ORBS.turn * dt) % FULL;
  const own = ownOrbs(h);
  const wisp = has(h, 'wisps') ? at(CHARM.wisps.damage, has(h, 'wisps')) : 0;
  for (let i = 0; i < h.orbs; i++) {
    const angle = h.orbit + (i / h.orbs) * FULL;
    for (const b of w.near(h.x + Math.cos(angle) * h.orbitR, h.z + Math.sin(angle) * h.orbitR, ORBS.body * h.stats.size)) {
      if (b.touch[h.id] > 0) continue;
      b.touch[h.id] = ORBS.every;
      w.strike(b, i < own ? ORBS.damage * (1 + CRAFT.orbs.damage * has(h, 'orbs')) : wisp, h.id);
    }
  }
}

/** Whoever stands in the aura of a cleric gets better, he too. */
function comfort(w: World, h: Fighter, dt: number): void {
  const heal = (AURA.heal + CRAFT.mercy.aura * has(h, 'mercy')) * dt;
  for (const f of w.heroes) if (standing(f) && Math.hypot(f.x - h.x, f.z - h.z) < h.aura) f.hp = Math.min(f.maxHp, f.hp + heal);
}

function sparks(w: World, h: Fighter): boolean {
  const { count, damage, speed, reach } = CHARM.sparks;
  const level = has(h, 'sparks');
  const targets = aims(w, h.x, h.z, reach, at(count, level));
  if (!targets.length) return false;
  for (let i = 0; i < at(count, level); i++) {
    const goal = targets[i % targets.length];
    // They leave to the sides and then turn towards their prey.
    const face = Math.atan2(goal.z - h.z, goal.x - h.x) + (i % 2 ? 1 : -1) * (0.7 + 0.2 * i);
    w.shoot({ kind: 'spark', x: h.x, z: h.z, vx: Math.cos(face) * speed, vz: Math.sin(face) * speed, life: 2.5, by: h.id, damage: at(damage, level), through: 0, r: 0.3, burst: 0, goal });
  }
  return true;
}

function bell(w: World, h: Fighter): boolean {
  const level = has(h, 'bell');
  const r = at(CHARM.bell.r, level) * h.stats.size;
  const inside = w.near(h.x, h.z, r);
  if (!inside.length) return false;
  w.zone('bell', h.x, h.z, r, CHARM.bell.life, { by: h.id, grow: CHARM.bell.life * 0.7 });
  for (const b of inside) {
    w.strike(b, at(CHARM.bell.damage, level), h.id);
    throwBack(b, h.x, h.z, CHARM.bell.push);
  }
  return true;
}

/** Light falls on the strongest of the dead in the aura. */
function smite(w: World, h: Fighter): boolean {
  const level = has(h, 'smite');
  let goal: Body | null = null;
  for (const b of w.near(h.x, h.z, h.aura)) if (!goal || b.hp > goal.hp) goal = b;
  if (!goal) return false;
  burst(w, goal.x, goal.z, CRAFT.smite.r * h.stats.size, CRAFT.smite.damage * level, h.id);
  return true;
}

function rime(w: World, h: Fighter): number {
  const level = has(h, 'rime');
  for (const b of w.near(h.x, h.z, at(CHARM.rime.r, level) * h.stats.size)) w.chill(b, at(CHARM.rime.slow, level), 0.4);
  return 0.2;
}

/** A shield for all friends in the aura, again and again. */
function vow(w: World, h: Fighter): number {
  for (const f of w.heroes) if (standing(f) && Math.hypot(f.x - h.x, f.z - h.z) < h.aura) f.shield = Math.max(f.shield, CRAFT.vow.shield * has(h, 'vow'));
  return CRAFT.vow.every;
}

/** Whoever has been surrounded gets some air. */
function bulwark(w: World, h: Fighter): number {
  const { many, near, push, every, less } = CRAFT.bulwark;
  const inside = w.near(h.x, h.z, near);
  if (inside.length < many) return 0;
  w.zone('bell', h.x, h.z, near + push / 2, 0.4, { by: h.id, grow: 0.25 });
  for (const b of inside) throwBack(b, h.x, h.z, push);
  return every - less * has(h, 'bulwark');
}

/** Fire on the ground behind whoever walks. */
export function footsteps(w: World, h: Fighter, metres: number): void {
  const level = has(h, 'trail');
  h.walked += metres;
  if (!level || h.walked < CHARM.trail.every) return;
  h.walked = 0;
  w.zone('burn', h.x, h.z, at(CHARM.trail.r, level) * h.stats.size, CHARM.trail.life, { by: h.id, burn: at(CHARM.trail.burn, level) });
}

const SKILLS: Record<ClassId, (w: World, h: Fighter) => void> = {
  warrior(w, h) {
    const r = SLAM.r * h.stats.size;
    w.zone('slam', h.x, h.z, r, 0.7, { by: h.id, grow: 0.2 });
    for (const b of w.near(h.x, h.z, r)) {
      w.strike(b, SLAM.damage, h.id);
      throwBack(b, h.x, h.z, SLAM.push);
      b.stun = Math.max(b.stun, b.kind === 'morok' ? 0 : SLAM.stun);
    }
  },
  warlock(w, h) {
    w.zone('ring', h.x, h.z, RING.r * h.stats.size, RING.life, { by: h.id, grow: RING.grow, burn: RING.burn, damage: RING.damage, felt: new Set() });
  },
  ranger(w, h) {
    w.zone('rain', h.x, h.z, HEROES.ranger.reach * h.stats.size * 0.6, 0.6, { by: h.id });
    for (let i = 0; i < RAIN.count; i++) arrow(w, h, (i / RAIN.count) * FULL, RAIN.damage);
  },
  cleric(w, h) {
    const r = BLESS.r * h.stats.size;
    w.zone('bless', h.x, h.z, r, BLESS.life, { by: h.id, grow: 0.3 });
    for (const f of w.heroes) {
      if (f.gone || Math.hypot(f.x - h.x, f.z - h.z) > r) continue;
      if (f.down) w.raise(f, 0.1);
      w.heal(f, f.maxHp * (BLESS.heal + CRAFT.mercy.bless * has(h, 'mercy')));
      f.shield = Math.max(f.shield, BLESS.shield);
    }
  },
};

export function skill(w: World, h: Fighter): void {
  h.wait = h.stats.wait;
  h.cast = 0;
  w.tell({ type: 'cast', hero: h.id, x: h.x, z: h.z });
  SKILLS[h.cls](w, h);
}
