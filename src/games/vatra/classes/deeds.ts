import { ground } from '../alchemy/surfaces';
import { AILS, prime } from '../combat/ails';
import { guard } from '../combat/works';
import { EMBER, WAY } from '../items/cards';
import { HAND } from '../player/arms';
import { PLANS } from '../player/classes';
import { brew } from '../player/weave';
import { isBoss } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { Foe, Hero } from '../realm/types';
import { ANVILS, anvilAt, AURA, AURA_EVERY, BLAZE } from './gifts';

/** What the classes do beside their three buttons: how their gauge fills, what their gift does, and what their paths add. */

/** Something that comes back every so many seconds, the same for everybody. */
const beat = (r: Realm, dt: number, every: number, late = 0): boolean => Math.floor((r.time - late) / every) !== Math.floor((r.time - dt - late) / every);
/** As long as it is not switched off. */
const ON = 9999;
/** Harm that a zealot has to take in for one shock wave, as a part of the own health. */
const FULL = 0.34;

export const canGive = (h: Hero): boolean => {
  const { cost } = PLANS[h.cls].gift;
  if (h.path === 'infernalist') return h.gift > 0 || h.rest <= 0;
  return h.rest <= 0 && h.gift <= 0 && h.gauge >= cost - 1e-6;
};
/** The gift begins or ends. Both ends of a line keep the same time. */
export function gifted(h: Hero, on: boolean): void {
  const plan = PLANS[h.cls].gift;
  if (h.path === 'infernalist') Object.assign(h, { gift: on ? ON : 0, rest: 0.6 });
  else if (on) {
    const long = plan.long + (h.cls === 'warrior' && h.boon.own ? EMBER.ironskin.long : h.cls === 'ranger' && h.boon.own ? EMBER.focus : h.path === 'chronoblade' ? WAY.stillness.long * h.boon.way : 0);
    Object.assign(h, { gift: long, rest: long + plan.cool });
  }
  else h.gift = 0;
}
/** Uses the gift. */
export function give(r: Realm, h: Hero): boolean {
  if (!r.auth || h.down || h.gone || !canGive(h)) return false;
  const plan = PLANS[h.cls].gift;
  if (h.path === 'infernalist') {
    // On and off as one likes.
    const on = h.gift <= 0;
    gifted(h, on);
    r.tell({ e: 'gift', by: h.id, on });
    return true;
  }
  h.gauge = Math.max(0, h.gauge - plan.cost);
  gifted(h, true);
  r.tell({ e: 'gift', by: h.id, on: true });
  const at = { x: h.x, y: h.y, z: h.z };
  switch (h.cls) {
    case 'warlock':
      for (let i = 0; i < 12; i++) {
        const a = h.yaw + (i / 12) * Math.PI * 2;
        r.shoot({ by: h.id, look: 'skull', x: h.x + Math.cos(a) * 0.7, y: h.y + HAND + 0.4, z: h.z + Math.sin(a) * 0.7, vx: Math.cos(a) * 15, vy: 1.5, vz: Math.sin(a) * 15, r: 0.28, dmg: 30 * (h.boon.own ? EMBER.harvest.dmg : 1), push: 200, up: 40, pierce: 0, blast: 0, fall: 0, life: 2.6, brew: null, home: -2, heavy: true, bounce: 0, ail: null, det: true });
      }
      break;
    case 'cleric':
      r.tell({ e: 'nova', ...at, r: 8, how: 'light', by: h.id });
      r.blast({ ...at, y: h.y + 0.5 }, 8, 66, 420, 220, 'light', h);
      for (const o of r.heroes) if (!o.down && Math.hypot(o.x - h.x, o.z - h.z) < 10) o.hp = Math.min(o.max, o.hp + o.max * 0.35);
      r.zone(at, 'light', 4.6, 6, 14, 7, h.id);
      break;
    case 'gravimancer':
      r.zone({ ...at, y: h.y }, 'stasis', 5.6, plan.long, 0, 0, h.id, h.path === 'chronoblade');
      break;
    case 'reaper': {
      h.hp = Math.max(1, h.hp - h.max * 0.12);
      r.tell({ e: 'nova', ...at, r: 5.4, how: 'blood', by: h.id });
      const n = r.near(h.x, h.z, 5.4).filter((f) => Math.abs(f.y - h.y) < 2.4).length;
      r.blast({ ...at, y: h.y + 0.6 }, 5.4 * r.reach(h), 72, 520, 160, 'blood', h);
      h.hp = Math.min(h.max, h.hp + h.max * 0.035 * Math.min(8, n));
      break;
    }
    case 'weaver': {
      const b = brew(h.weave);
      h.weave = [];
      r.tell({ e: 'nova', ...at, r: 6, how: b?.how ?? 'force', by: h.id });
      r.blast({ ...at, y: h.y + 0.6 }, 6, 44 * (b?.dmg ?? 1), 620 * (b?.push ?? 1), 200 + (b?.up ?? 0), b?.how ?? 'force', h, { burn: b?.burn ?? 0, chill: b?.chill ?? 0, wet: b?.wet ?? 0, oil: b?.oil ?? 0, stun: b?.stun ?? 0 });
      if (b) r.flare({ ...at, id: -1 }, b, h, 44);
      break;
    }
    case 'artificer':
      guard(r, h);
      break;
    default:
  }
  return true;
}

/** The gauge fills. Every class has its own way of doing that. */
export function feed(h: Hero, how: 'hit' | 'heavy' | 'taken' | 'kill' | 'burst', n = 1): void {
  const add = (v: number): void => void (h.gauge = Math.min(1, h.gauge + v * h.boon.gift));
  switch (h.cls) {
    case 'warrior':
      return add(how === 'hit' ? 0.014 : how === 'heavy' ? 0.03 : how === 'taken' ? n * 1.4 : how === 'burst' ? 0.05 : 0.03);
    case 'warlock':
      return add(how === 'kill' ? 0.07 * (h.boon.own ? EMBER.harvest.fills : 1) : how === 'burst' ? 0.05 : 0);
    case 'ranger':
      if (how === 'taken') return void (h.gauge = Math.max(0, h.gauge - (h.boon.own ? 0 : 0.4)));
      return add(how === 'hit' ? 0.035 : how === 'heavy' ? 0.05 : how === 'burst' ? 0.08 : 0.02);
    case 'cleric':
      return add(how === 'kill' ? 0.03 : how === 'burst' ? 0.05 : 0);
    case 'artificer':
      return add(how === 'kill' ? 0.13 : how === 'heavy' ? 0.02 : how === 'hit' ? 0.012 : how === 'burst' ? 0.06 : 0);
    default:
  }
}

/** One step of whatever goes on by itself around a hero. Only where it is decided. */
export function goesOn(r: Realm, h: Hero, dt: number): void {
  // In the sanctuary everybody can try everything.
  if (r.mode === 'haven') h.gauge = Math.min(1, h.gauge + dt * 0.3);
  if (h.down || h.gone) return;
  if (h.cls === 'cleric') {
    h.gauge = Math.min(1, h.gauge + (dt / 24) * h.boon.gift);
    const [hot, kind] = h.boon.own ? [EMBER.halo.dmg, EMBER.halo.heals] : [1, 1];
    if (beat(r, dt, AURA_EVERY)) {
      for (const f of r.near(h.x, h.z, AURA)) if (Math.abs(f.y - h.y) < 1.6) r.harm(f, 13 * hot, h, { soft: true, burn: h.path === 'inquisitor' ? 5 : 0 });
      for (const o of r.heroes) if (!o.down && Math.hypot(o.x - h.x, o.z - h.z) < AURA && Math.abs(o.y - h.y) < 2) o.hp = Math.min(o.max, o.hp + o.max * 0.025 * kind);
    }
  }
  switch (h.path) {
    case 'forgemaster':
      if (h.m.roll > 0 && h.grounded && beat(r, dt, 0.11)) r.zone({ x: h.x, y: h.y, z: h.z }, 'fire', 1, 2.8, 14, 0, h.id);
      if (beat(r, dt, 0.12))
        for (let i = 0; i < ANVILS; i++) {
          const a = anvilAt(h, i, r.time);
          for (const f of r.near(a.x, a.z, 0.5)) if (f.y < h.y + 1.8 && f.y + f.h > h.y + 0.4) r.harm(f, 13 * (1 + WAY.anvilsong * h.boon.way), h, { soft: true, dx: (f.x - h.x) / 3, dz: (f.z - h.z) / 3, push: 150, up: 30 });
        }
      return;
    case 'infernalist':
      if (h.gift <= 0 || !beat(r, dt, 0.4)) return;
      for (const f of r.near(h.x, h.z, BLAZE)) if (Math.abs(f.y - h.y) < 2) r.harm(f, 11 * (1 + h.gauge) * (1 + WAY.bellows * h.boon.way), h, { soft: true, burn: 8 });
      ground(r, 'fire', h, 1, h, 0.7);
      h.gauge = Math.max(0, h.gauge - 0.012);
      // It eats the one who wears it, but not all of them.
      if (h.hp > h.max * 0.12) h.hp -= (h.max * 0.016) / (1 + WAY.bellows * h.boon.way);
      return;
    case 'zealot':
      if (h.gauge < 1) return;
      h.gauge = 0;
      r.tell({ e: 'nova', x: h.x, y: h.y, z: h.z, r: 7 + WAY.bloodtide.r * h.boon.way, how: 'blood', by: h.id });
      r.blast({ x: h.x, y: h.y + 0.6, z: h.z }, 7 + WAY.bloodtide.r * h.boon.way, 84 * (1 + WAY.bloodtide.dmg * h.boon.way), 760, 240, 'blood', h);
      return;
    default:
  }
}

/** A zealot nearby takes over a part of what a friend is hit with. Gives what is left for the friend. */
export function shared(r: Realm, h: Hero, n: number): number {
  const z = r.heroes.find((o) => o.path === 'zealot' && !o.down && !o.gone && Math.hypot(o.x - h.x, o.z - h.z) < 16);
  if (!z) return n;
  if (z === h) {
    z.gauge = Math.min(1, z.gauge + n / (z.max * FULL));
    return n;
  }
  const part = n * 0.4;
  z.gauge = Math.min(1, z.gauge + part / (z.max * FULL));
  r.bleed(z, Math.min(part * 0.6, z.hp - 1));
  return n - part;
}

/** Somebody has fallen to this hero. */
export function slain(h: Hero): void {
  feed(h, 'kill');
  if (h.path === 'collector') h.grown = Math.min(1, h.grown + (1 - h.grown) * 0.014 * (1 + WAY.reaping.each * h.boon.way));
  if (h.path === 'infernalist' && h.gift > 0) h.hp = Math.min(h.max, h.hp + h.max * 0.02);
}
/** What lay on somebody who falls goes over to those around. */
export function passesOn(r: Realm, f: Foe, by: Hero): void {
  if (by.path !== 'plagueweaver') return;
  const mine = AILS.filter((k) => k !== 'wet' && f.ail[k] > 0);
  if (!mine.length) return;
  const far = 5 + WAY.contagion.r * by.boon.way;
  r.tell({ e: 'nova', x: f.x, y: f.y, z: f.z, r: far, how: 'oil', by: by.id });
  for (const o of r.near(f.x, f.z, far)) {
    if (o === f || isBoss(o.kind) || Math.abs(o.y - f.y) > 2.5) continue;
    for (const k of mine) prime(o.ail, k, Math.max(4, f.ail[k]), f.ail.cut);
    r.after(0.12, () => r.harm(o, 14 * (1 + WAY.contagion.dmg * by.boon.way), by, { soft: true }));
  }
}
