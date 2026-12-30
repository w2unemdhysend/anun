import type { Body, Ground, Missile, Spark } from './bodies';
import { BOLT, CRAFT, FIRE, LUCK, MOROK } from './data';
import { BODY, fly } from './walk';
import { standing, type World } from './world';

/** What flies, burns and lies around: shots, zones, blasts, souls and drops. */
export function things(w: World, dt: number): void {
  shots(w, dt);
  zones(w, dt);
  blasts(w);
  souls(w, dt);
  drops(w);
}

/** How long a blast can be seen. */
export const FLASH = 0.35;
/** Each blast is both a zone for the eye and a deed for the ear. */
function flash(w: World, x: number, z: number, r: number, by: number): void {
  w.zone('burst', x, z, r, FLASH, { by });
  w.tell({ type: 'burst', x, z, r });
}

/** Something blows up. `heart` feels all of it, the others around `splash`. */
export function burst(w: World, x: number, z: number, r: number, damage: number, by: number, heart: Body | null = null, splash = 1): void {
  flash(w, x, z, r, by);
  for (const b of w.near(x, z, r)) w.strike(b, b === heart ? damage : damage * splash, by);
}

/** At most this many in one step: a chain of blasts runs through a crowd, it does not eat it at once. */
const CHAIN = 12;
function blasts(w: World): void {
  for (const one of w.blasts.splice(0, CHAIN)) burst(w, one.x, one.z, one.r, one.damage, one.by);
}

function shots(w: World, dt: number): void {
  let kept = 0;
  for (const s of w.shots) {
    if (s.goal) steer(s, dt);
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.life -= dt;
    const done = (s.by < 0 ? bone(w, s) : arrow(w, s)) || s.life <= 0;
    if (!done) w.shots[kept++] = s;
    else w.note({ is: 'spent', id: s.id });
  }
  w.shots.length = kept;
}

/** An ember turns towards its prey. When that one has fallen it flies on as it was. */
export function steer(s: { x: number; z: number; vx: number; vz: number; goal: { x: number; z: number; alive?: boolean } | null }, dt: number): void {
  if (!s.goal || s.goal.alive === false) return void (s.goal = null);
  const speed = Math.hypot(s.vx, s.vz);
  const [dx, dz] = [s.goal.x - s.x, s.goal.z - s.z];
  const far = Math.hypot(dx, dz) || 1;
  const turn = Math.min(1, dt * 9);
  const [vx, vz] = [s.vx + ((dx / far) * speed - s.vx) * turn, s.vz + ((dz / far) * speed - s.vz) * turn];
  const now = Math.hypot(vx, vz) || 1;
  s.vx = (vx / now) * speed;
  s.vz = (vz / now) * speed;
}

/** A shot of the dead. Columns stop it, so one can hide behind them. */
function bone(w: World, s: Missile): boolean {
  const block = w.crowd.block(s.x, s.z);
  if (block && Math.hypot(s.x - block[0], s.z - block[1]) < block[2]) return true;
  for (const h of w.heroes) {
    if (!standing(h) || Math.hypot(h.x - s.x, h.z - s.z) > BODY + s.r) continue;
    w.wound(h, s.damage);
    return true;
  }
  return false;
}

/** A shot of a hero. Returns true when it is spent. */
function arrow(w: World, s: Missile): boolean {
  const h = w.hero(s.by);
  for (const b of w.near(s.x, s.z, s.r)) {
    if (s.hit.includes(b.id)) continue;
    if (s.burst) {
      const damage = s.damage;
      w.ignite(b, BOLT.burn, 2, s.by);
      burst(w, s.x, s.z, s.burst, damage, s.by, b, BOLT.splash);
      return true;
    }
    s.hit.push(b.id);
    const hawk = h?.gifts.hawk ?? 0;
    const far = Math.min(1, Math.hypot(s.x - s.sx, s.z - s.sz) / CRAFT.hawk.full);
    w.strike(b, s.damage * (1 + (s.kind === 'arrow' ? CRAFT.hawk.damage * hawk * far : 0)), s.by);
    const barbs = s.kind === 'arrow' ? (h?.gifts.barbs ?? 0) : 0;
    if (barbs) w.chill(b, CRAFT.barbs.slow * barbs, CRAFT.barbs.time);
    if (s.hit.length > s.through) return true;
  }
  return false;
}

/** How often ground hurts whoever stands on it. */
const BEAT = 0.2;

function zones(w: World, dt: number): void {
  const list = w.zones;
  let kept = 0;
  // Zones that begin while others end come behind them and stay.
  const count = list.length;
  for (let i = 0; i < count; i++) {
    const zone = list[i];
    zone.age += dt;
    zone.r = spreadOf(zone);
    zone.next -= dt;
    if (zone.next <= 0) {
      zone.next += BEAT;
      touch(w, zone);
    }
    if (zone.age < zone.life) list[kept++] = zone;
    else comesDown(w, zone);
  }
  for (let i = count; i < list.length; i++) list[kept++] = list[i];
  list.length = kept;
}

/** Some zones run outwards. A guest's screen works it out in the same way. */
export const spreadOf = (zone: { full: number; grow: number; age: number }): number => (zone.grow > 0 ? zone.full * Math.min(1, Math.max(0.05, zone.age / zone.grow)) : zone.full);

function touch(w: World, zone: Ground): void {
  if (zone.kind === 'dark') {
    for (const h of w.heroes) if (standing(h) && Math.hypot(h.x - zone.x, h.z - zone.z) < zone.r + BODY / 2) w.wound(h, zone.burn);
    return;
  }
  if (!zone.burn) return;
  for (const b of w.near(zone.x, zone.z, zone.r)) {
    w.ignite(b, zone.burn, BEAT * 2, zone.by);
    if (!zone.felt || zone.felt.has(b.id)) continue;
    zone.felt.add(b.id);
    w.strike(b, zone.damage, zone.by);
  }
}

/** The end of a zone. After a warning the blow comes down. */
function comesDown(w: World, zone: Ground): void {
  if (zone.kind !== 'warn') return;
  if (zone.brazier >= 0) w.putOut(zone.brazier);
  if (zone.blow) for (const h of w.heroes) if (standing(h) && Math.hypot(h.x - zone.x, h.z - zone.z) < zone.r + BODY / 2) w.wound(h, zone.blow);
  flash(w, zone.x, zone.z, zone.r, -1);
  if (zone.stays) w.zone('dark', zone.x, zone.z, zone.r * 0.9, zone.stays, { burn: MOROK.slam.hurts });
}

function souls(w: World, dt: number): void {
  let kept = 0;
  for (const s of w.souls) {
    if (s.to < 0) reachFor(w, s);
    const h = s.to < 0 ? undefined : w.hero(s.to);
    if (h?.gone) s.to = -1;
    if (h && s.to >= 0 && fly(s, h, dt)) {
      w.tell({ type: 'soul', hero: h.id, worth: s.worth, x: h.x, z: h.z });
      w.gain(s.worth, h.id);
    } else w.souls[kept++] = s;
  }
  w.souls.length = kept;
}

function reachFor(w: World, s: Spark): void {
  for (const h of w.heroes) {
    if (!standing(h) || (h.x - s.x) ** 2 + (h.z - s.z) ** 2 > h.stats.pull ** 2) continue;
    return call(w, s, h.id);
  }
}

/** A soul leaves the ground and flies to a hero. */
function call(w: World, s: Spark, hero: number): void {
  s.to = hero;
  s.v = 0;
  w.note({ is: 'fly', id: s.id, hero });
}

const NEAR = 1.1;
function drops(w: World): void {
  let kept = 0;
  for (const d of w.drops) {
    const h = w.heroes.find((one) => standing(one) && Math.hypot(one.x - d.x, one.z - d.z) < NEAR);
    if (!h) {
      w.drops[kept++] = d;
      continue;
    }
    w.note({ is: 'picked', id: d.id, hero: h.id });
    w.tell({ type: 'drop', hero: h.id, kind: d.kind, x: d.x, z: d.z });
    if (d.kind === 'ember') w.feed(FIRE.ember);
    else if (d.kind === 'heart') w.heal(h, h.maxHp * LUCK.heal);
    else for (const s of w.souls) if (s.to < 0) call(w, s, h.id);
  }
  w.drops.length = kept;
}
