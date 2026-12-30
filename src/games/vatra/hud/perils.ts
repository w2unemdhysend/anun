import type { Peril } from '../camera/radar';
import type { Realm } from '../realm/realm';
import type { Hero } from '../realm/types';

/** Omens and shots have numbers of their own, and must not be taken for one of the dead. */
const OMEN = 1e6;

/** Everything that can hurt this hero soon: whoever is awake, what flies this way, and the circles something is about to fall into. */
export function perils(r: Realm, me: Pick<Hero, 'x' | 'z'>): Peril[] {
  const out: Peril[] = [];
  for (const f of r.foes) {
    if (f.kind === 'dummy' || f.act === 'sleep' || f.hp <= 0 || f.broken > 0) continue;
    out.push({ id: f.id, x: f.x, z: f.z, r: f.r, wind: f.act === 'wind' ? Math.max(0.05, f.t / Math.max(0.01, f.long)) : f.act === 'dash' || f.act === 'hit' ? 1 : 0 });
  }
  for (const s of r.shots) if (s.by < 0 && (me.x - s.x) * s.vx + (me.z - s.z) * s.vz > 0) out.push({ id: -s.id - 1, x: s.x, z: s.z, r: s.r, wind: 0.9 });
  for (const o of r.omens) {
    // Where somebody will only be standing nothing comes down.
    if (o.shape === 'spot' || Math.hypot(o.x - me.x, o.z - me.z) >= o.r + 9) continue;
    let [x, z, rad] = [o.x, o.z, o.r];
    if (o.shape === 'line') {
      // What runs along the ground: the point of its way that is nearest, for as long as it has not passed.
      const [c, s] = [Math.cos(o.yaw), Math.sin(o.yaw)];
      const far = Math.max(0, (o.t - o.long) * o.fast);
      const u = Math.max(far, Math.min(o.r, (me.x - o.x) * c + (me.z - o.z) * s));
      [x, z, rad] = [o.x + c * u, o.z + s * u, o.half];
    }
    out.push({ id: OMEN + o.id, x, z, r: rad, wind: Math.max(0.05, Math.min(1, o.t / o.long)) });
  }
  return out;
}
