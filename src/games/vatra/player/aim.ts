import type { Eye } from '../camera/eye';
import { CHEST, magnet, snapped, type Aim, type Mark } from '../camera/snap';
import type { Foe, Hero, Input } from '../realm/types';
import { sees } from '../world/ground';
import type { Place } from '../world/plan';
import { worldly, type Wish } from './controls';

/** How far a stick finds somebody, and how much it may be off. */
const FAR = 17;
const CONE = 0.5;
/** Without any aim the nearest one is meant. */
const NEAR = 13;

const marksOf = (h: Hero, foes: readonly Foe[], far: number): Mark[] => foes.filter((f) => f.hp > 0 && (f.x - h.x) ** 2 + (f.z - h.z) ** 2 < far * far);

/** What the hero aims at. Both cameras end here, so a blow goes to the same body whichever of them is on. */
export function aimOf(p: Place, eye: Eye, h: Hero, foes: readonly Foe[], w: Pick<Wish, 'point' | 'turn'>, wide: number): Aim {
  if (eye.tps) {
    const q = eye.ray(0, 0, wide);
    // Whoever stands between the camera and the hero is not meant.
    const back = eye.back + 0.4;
    return magnet(p, { ...q, x: q.x + q.dx * back, y: q.y + q.dy * back, z: q.z + q.dz * back }, marksOf(h, foes, 48));
  }
  if (w.point) {
    const hit = snapped(p, eye.ray(w.point.u, w.point.v, wide), marksOf(h, foes, 42));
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

/** The wish, as something the rules understand. */
export function inputOf(w: Wish, aim: Aim, forward: number): Input {
  return { ...worldly(w.x, w.z, forward), aim: { x: aim.x, y: aim.y, z: aim.z }, primary: w.primary, heavy: w.heavy, special: w.special, sprint: w.sprint, roll: w.roll, jump: w.jump, element: w.element, flask: w.flask, gift: w.gift, use: w.use };
}
