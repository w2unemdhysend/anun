import type { Realm } from '../realm/realm';
import type { Hero, News } from '../realm/types';

/** The seal of chaos: blows, blasts, shots and burning ground do not ask whose friend somebody is. */

/** What a friend feels of a blow: its bare number and not what the hero has become, and never more than so much of the health. */
const SHARE = 0.4;
const MOST = 0.3;
const TICK = 0.4;

export class Chaos {
  /** Which shot has hit which friend. */
  private met = new Map<number, number[]>();
  private due = 0;

  step(r: Realm, news: readonly News[], dt: number): void {
    const { heroes } = r;
    const far = (h: Hero, x: number, z: number) => Math.hypot(h.x - x, h.z - z) || 0.01;
    const hit = (h: Hero, n: number, x: number, z: number, push: number, up = 0) => {
      const d = far(h, x, z);
      r.hurt(h, Math.min(h.max * MOST, n), (h.x - x) / d, (h.z - z) / d, push, up);
    };
    const others = (by: number) => (by < 0 ? [] : heroes.filter((h) => h.id !== by && !h.down && !h.gone));
    for (const n of news)
      switch (n.e) {
        case 'swing':
          for (const h of others(n.by)) {
            const a = Math.atan2(h.z - n.z, h.x - n.x) - n.yaw;
            if (far(h, n.x, n.z) < n.reach + h.r && Math.abs(h.y - n.y) < 2.2 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < n.half) hit(h, n.heavy ? 16 : 7, n.x, n.z, n.heavy ? 520 : 180, n.heavy ? 160 : 0);
          }
          break;
        case 'boom':
        case 'nova':
          for (const h of others(n.by)) if (far(h, n.x, n.z) < n.r + h.r && Math.abs(h.y - n.y) < n.r + 1.5) hit(h, 15, n.x, n.z, 460, 220);
          break;
        case 'chain':
          for (const h of others(n.by)) if (n.pts.some((p) => far(h, p.x, p.z) < 1.4 && Math.abs(h.y + 1 - p.y) < 2.4)) hit(h, 9, n.pts[0]!.x, n.pts[0]!.z, 0);
          break;
        case 'rail':
          for (const h of others(n.by)) if (beside(h, n, { x: n.tx, z: n.tz }) < 0.8) hit(h, 18, n.x, n.z, 420, 120);
          break;
      }
    for (const s of r.shots) {
      if (s.by < 0 || s.look === 'snare' || s.look === 'spray') continue;
      for (const h of others(s.by)) {
        const seen = this.met.get(s.id) ?? [];
        if (seen.includes(h.id) || far(h, s.x, s.z) > h.r + s.r + 0.1 || s.y < h.y - 0.1 || s.y > h.y + h.h + 0.2) continue;
        this.met.set(s.id, [...seen, h.id]);
        if (h.m.safe <= 0) hit(h, s.dmg * SHARE, s.x - s.vx, s.z - s.vz, Math.min(420, s.push), Math.min(160, s.up));
      }
    }
    if ((this.due += dt) < TICK) return;
    this.due -= TICK;
    if (this.met.size > 200) this.met = new Map([...this.met].filter(([id]) => r.shots.some((s) => s.id === id)));
    // Fire burns whoever has laid it, too.
    for (const z of r.zones) if (z.by >= 0 && z.dps) for (const h of heroes) if (!h.down && !h.gone && far(h, z.x, z.z) < z.r && Math.abs(h.y - z.y) < 1.2) hit(h, z.dps * TICK, z.x, z.z, 0);
    for (const b of r.beams) for (const h of others(b.id % 10)) if (beside(h, b.from, b.to) < 0.7) hit(h, 14 * TICK, b.from.x, b.from.z, 0);
  }
}
/** How near somebody stands to a straight line between two points. */
function beside(h: Hero, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((h.x - a.x) * dx + (h.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * t - h.x, a.z + dz * t - h.z);
}
