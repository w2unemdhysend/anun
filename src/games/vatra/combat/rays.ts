import { crossed } from '../alchemy/beams';
import { ground } from '../alchemy/surfaces';
import { CLONE, cloneAt } from '../classes/gifts';
import { kit } from '../classes/kit';
import { WAY } from '../items/cards';
import { HAND, way } from '../player/arms';
import { rayOf } from '../player/weave';
import { pierced } from '../realm/masonry';
import type { Harm, Realm } from '../realm/realm';
import type { Beam, Foe, Ray } from '../realm/types';
import { openAt, sees } from '../world/ground';
import type { Spot } from '../world/plan';

/** Beams stand as long as the button is held. Where they are comes from who holds them, so both ends of a line see the same. */

/** How often a beam does harm, how often it touches the ground, and how long one element feeds it. */
const TICK = 0.15;
const TOUCH = 0.45;
const FEEDS = 1.5;

const beat = (t: number, dt: number, every: number): boolean => Math.floor(t / every) !== Math.floor((t - dt) / every);

function reachTo(r: Realm, from: Spot, w: Spot, far: number): Spot {
  let d = 0.4;
  while (d < far && openAt(r.place, from.x + w.x * d, from.y + w.y * d, from.z + w.z * d)) d += 0.4;
  return { x: from.x + w.x * d, y: from.y + w.y * d, z: from.z + w.z * d };
}
const towards = (from: Spot, to: Spot): Spot => {
  const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const n = Math.hypot(x, y, z) || 1;
  return { x: x / n, y: y / n, z: z / n };
};

export function rays(r: Realm, dt: number): void {
  r.beams.length = 0;
  for (const h of r.heroes) {
    if (h.ray <= 0) {
      h.fed = 0;
      continue;
    }
    if (h.down || h.gone) {
      h.ray = 0;
      continue;
    }
    if (r.auth || h.local) h.ray -= dt;
    const s = kit(h, 'primary');
    const el: Ray = h.path === 'inquisitor' ? 'light' : rayOf(h.weave);
    const from = { x: h.x + Math.cos(h.yaw) * 0.6, y: h.y + HAND, z: h.z + Math.sin(h.yaw) * 0.6 };
    r.beams.push({ id: h.id, el, from, to: reachTo(r, from, way(h), s.reach) });
    if (h.path === 'archon') {
      const c = cloneAt(h);
      const hand = { x: c.x, y: c.y + HAND, z: c.z };
      // Not out of a wall.
      if (sees(r.place, h.x, h.y + HAND, h.z, hand.x, hand.y, hand.z)) r.beams.push({ id: h.id + CLONE, el, from: hand, to: reachTo(r, hand, towards(hand, h.aim), s.reach) });
    }
    if (h.cls !== 'weaver' || !h.local) continue;
    h.fed += dt;
    if (h.weave.length && h.fed > FEEDS) {
      h.weave = h.weave.slice(1);
      h.fed = 0;
    }
  }
  if (!r.auth) return;
  if (beat(r.time, dt, TICK)) for (const b of r.beams) burns(r, b, beat(r.time, dt, TOUCH));
  for (const at of crossed(r.beams, r.met, dt)) {
    r.tell({ e: 'cross', x: at.x, y: at.y, z: at.z });
    r.zone(at, 'rift', 6, 1.1, 0, 0, at.a % CLONE);
  }
}

const EXTRA: Record<Ray, Harm> = {
  fire: { burn: 7 },
  water: { wet: 5, push: 90 },
  oil: { oil: 5 },
  frost: { chill: 1.6 },
  storm: { stun: 0.12, el: 'storm' },
  force: { push: 170 },
  light: { burn: 3 },
};
const MIGHT: Record<Ray, number> = { fire: 1.15, water: 0.65, oil: 0.45, frost: 0.95, storm: 1.1, force: 0.9, light: 1 };

/** Everybody along the line gets some of it. */
function burns(r: Realm, b: Beam, touch: boolean): void {
  const h = r.hero(b.id % CLONE)!;
  const s = kit(h, 'primary');
  pierced(r, b.from.x, b.from.y, b.from.z, b.to.x, b.to.y, b.to.z, h.id);
  const [dx, dy, dz] = [b.to.x - b.from.x, b.to.y - b.from.y, b.to.z - b.from.z];
  const len2 = dx * dx + dy * dy + dz * dz || 1;
  const len = Math.sqrt(len2);
  const flat = Math.hypot(dx, dz) || 1;
  const on = (q: { x: number; y: number; z: number; h: number; r: number }, more: number): boolean => {
    const t = Math.max(0, Math.min(1, ((q.x - b.from.x) * dx + (q.z - b.from.z) * dz) / (dx * dx + dz * dz || 1)));
    const y = b.from.y + dy * t;
    return Math.hypot(b.from.x + dx * t - q.x, b.from.z + dz * t - q.z) < q.r + s.r! + more && y > q.y - 0.3 && y < q.y + q.h + 0.3;
  };
  // A beam has no blows that could come faster: it burns harder instead.
  const weight = (b.id >= CLONE ? 0.6 + WAY.twinlight * h.boon.way : 1) * (1 + 0.12 * h.weave.length) * r.chains.haste(h);
  let first: Foe | null = null;
  for (const f of [...r.foes]) {
    if (f.hp <= 0 || f.act === 'dive' || !on(f, 0)) continue;
    r.harm(f, s.dmg * TICK * MIGHT[b.el] * weight, h, { ...EXTRA[b.el], soft: true, dx: dx / flat, dz: dz / flat });
    if (!first || Math.hypot(f.x - b.from.x, f.z - b.from.z) < Math.hypot(first.x - b.from.x, first.z - b.from.z)) first = f;
  }
  if (b.el === 'light') for (const o of r.heroes) if (o !== h && !o.down && on(o, 0.4)) o.hp = Math.min(o.max, o.hp + o.max * 0.035);
  for (const c of r.barrels) if (on(c, 0) && (b.el === 'fire' || b.el === 'storm')) r.light(c, 0.3, h.id);
  if (!touch) return;
  const end = { x: b.to.x - (dx / len) * 0.4, y: b.to.y, z: b.to.z - (dz / len) * 0.4 };
  r.smash(end.x, end.y - 0.4, end.z, 0.7, h);
  if (b.el === 'force' || b.el === 'light') return;
  // At its end, and under the first one it meets.
  ground(r, b.el, end, 1.1, h, 0.5);
  if (!first) return;
  ground(r, b.el, { x: first.x, y: first.y, z: first.z }, 1.1, h, 0.5);
  if (b.el === 'storm') r.leaps(first, 2, 12, h);
}
