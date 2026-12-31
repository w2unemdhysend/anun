import type { Eye } from '../camera/eye';
import { CHEST, magnet, snapped, type Aim, type Mark } from '../camera/snap';
import type { Foe, Hero, Input } from '../realm/types';
import { floorAt, sees } from '../world/ground';
import type { Place } from '../world/plan';
import { HANDLING, type Handling } from './binds';
import { worldly, type Wish } from './controls';
import { overGround } from './parkour';
import { HIGH } from './parkourCombat';

/** How far a stick finds somebody, and how much it may be off. */
const FAR = 17;
const CONE = 0.5;
/** Without any aim the nearest one is meant. */
const NEAR = 13;

const marksOf = (h: Hero, foes: readonly Foe[], far: number): Mark[] => foes.filter((f) => f.hp > 0 && (f.x - h.x) ** 2 + (f.z - h.z) ** 2 < far * far);

/** Something that hangs there and can be shot down: a bowl of fire, a chain. */
export interface Thing {
  x: number;
  y: number;
  z: number;
  r: number;
}
const THING = -2;
/** As marks, only while they are in reach. */
const thingsOf = (h: Hero, things: readonly Thing[], far: number): Mark[] => {
  const list: Mark[] = [];
  for (const t of things) if ((t.x - h.x) ** 2 + (t.z - h.z) ** 2 < far * far) list.push({ id: THING, x: t.x, y: t.y - t.r, z: t.z, r: t.r, h: t.r * 2 });
  return list;
};

/** What the hero aims at. Both cameras end here, so a blow goes to the same body whichever of them is on. Somebody comes before something. */
export function aimOf(p: Place, eye: Eye, h: Hero, foes: readonly Foe[], w: Pick<Wish, 'point' | 'turn'>, wide: number, things: readonly Thing[] = []): Aim {
  if (eye.tps) {
    const q = eye.ray(0, 0, wide);
    // Whoever stands between the camera and the hero is not meant.
    const back = eye.back + 0.4;
    const from = { ...q, x: q.x + q.dx * back, y: q.y + q.dy * back, z: q.z + q.dz * back };
    const aim = magnet(p, from, marksOf(h, foes, 48));
    if (aim.id >= 0 || !things.length) return aim;
    const thing = magnet(p, from, thingsOf(h, things, 40));
    return thing.id === THING ? { ...thing, id: -1 } : aim;
  }
  if (w.point) {
    const hit = snapped(p, eye.ray(w.point.u, w.point.v, wide), marksOf(h, foes, 42));
    if (things.length && !(hit && hit.id >= 0)) {
      const thing = snapped(p, eye.ray(w.point.u, w.point.v, wide), thingsOf(h, things, 30));
      if (thing?.id === THING) return { ...thing, id: -1 };
    }
    if (hit) return hit.id < 0 ? { ...hit, y: hit.y + 1.1 } : hit;
  }
  const dir = w.turn === null ? null : worldly(Math.cos(w.turn), Math.sin(w.turn), eye.forward);
  let [best, score] = [null as Mark | null, Infinity];
  for (const m of marksOf(h, foes, dir ? FAR : NEAR)) {
    const [dx, dz] = [m.x - h.x, m.z - h.z];
    const d = Math.hypot(dx, dz) || 0.01;
    const off = dir ? Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dz * dir.z) / d))) : 0;
    if (off > CONE + m.r / d || d + off * 14 >= score || !sees(p, h.x, h.y + 1.4, h.z, m.x, m.y + m.h * CHEST, m.z)) continue;
    [best, score] = [m, d + off * 14];
  }
  if (best) return { id: best.id, x: best.x, y: best.y + best.h * CHEST, z: best.z };
  const a = dir ?? { x: Math.cos(h.yaw), z: Math.sin(h.yaw) };
  // High in the air without a direction the place beneath is meant: from above a stick or a thumb has no other way to say so.
  // A hand's breadth ahead, so the hero keeps looking where it looks.
  if (!dir && !h.grounded && overGround(p, h) >= HIGH) return { id: -1, x: h.x + a.x * 0.5, y: floorAt(p, h.x, h.z), z: h.z + a.z * 0.5 };
  return { id: -1, x: h.x + a.x * 9, y: h.y + 1.1, z: h.z + a.z * 9 };
}

/** Whom an arm that strikes by itself takes: the nearest one in reach who is awake and can be seen. */
export function autoAim(p: Place, h: Hero, foes: readonly Foe[], reach: number): Aim | null {
  let [best, near] = [null as Foe | null, Infinity];
  for (const f of foes) {
    if (f.act === 'sleep' || f.act === 'dive' || f.hp <= 0 || Math.abs(f.y - h.y) > 3) continue;
    const d = Math.hypot(f.x - h.x, f.z - h.z) - f.r;
    if (d > reach || d >= near || !sees(p, h.x, h.y + 1.4, h.z, f.x, f.y + f.h * CHEST, f.z)) continue;
    [best, near] = [f, d];
  }
  return best && { id: best.id, x: best.x, y: best.y + best.h * CHEST, z: best.z };
}

/** The wish, as something the rules understand. `held`: jump is still down, `climb`: so is the key for climbing. */
export function inputOf(w: Wish & { held?: boolean; climb?: boolean }, aim: Aim, forward: number, hand: Pick<Handling, 'climbs' | 'dodges'> = HANDLING): Input {
  return { ...worldly(w.x, w.z, forward), aim: { x: aim.x, y: aim.y, z: aim.z }, primary: w.primary, heavy: w.heavy, special: w.special, sprint: w.sprint, roll: w.roll, jump: w.jump, element: w.element, flask: w.flask, gift: w.gift, use: w.use, held: w.held ?? false, climb: w.climb ?? false, climbs: hand.climbs, dodges: hand.dodges };
}
