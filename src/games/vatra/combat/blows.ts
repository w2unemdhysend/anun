import { cascade, ground } from '../alchemy/surfaces';
import { CHAMPION_POISE, FOES } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { Foe, Hero } from '../realm/types';
import { ailsOf, hale, primed } from './ails';

/** Seconds that somebody big lies there once the gauge is full, and how much more everything hurts then. */
export const BROKEN = 3;
export const BROKEN_HARM = 1.5;
/** How long a picture stands still after a detonation. */
export const STOP = 0.035;
/** What one detonation, one heavy blow and one light one put into the gauge. */
const JAR = { burst: 95, heavy: 30, light: 6 } as const;

export const poiseOf = (f: Pick<Foe, 'kind' | 'elite'>): number => FOES[f.kind].poise || (f.elite ? CHAMPION_POISE : 0);
export const jarOf = (heavy: boolean): number => (heavy ? JAR.heavy : JAR.light);

/** Fills the stagger. When it is full they go down and do nothing for three seconds. */
export function jar(r: Realm, f: Foe, n: number): void {
  const all = poiseOf(f);
  if (!all || f.broken > 0 || f.hp <= 0) return;
  f.jar += n / all;
  if (f.jar < 1) return;
  Object.assign(f, { jar: 1, broken: BROKEN, act: 'rest', t: 0, long: BROKEN + 0.4, thrown: 0, vx: 0, vz: 0 });
  r.tell({ e: 'break', id: f.id, x: f.x, y: f.y, z: f.z });
}

/** What was laid on somebody goes off at once, and passes on to everybody around who carries something as well. */
export function burst(r: Realm, f: Foe, by: Hero | null, n: number): void {
  const ails = ailsOf(f.ail);
  const cut = f.ail.cut;
  f.ail = hale();
  const k = ails.length;
  const rad = 2.8 + 0.35 * k;
  let dmg = 16 + n * (0.3 + 0.16 * k);
  if (by) dmg *= by.boon.burst;
  if (ails.includes('marked')) dmg *= 1.25;
  if (ails.includes('bleeding')) {
    dmg += cut * 4;
    if (by && !by.down) by.hp = Math.min(by.max, by.hp + by.max * 0.03);
  }
  const at = { x: f.x, y: f.y, z: f.z };
  r.tell({ e: 'burst', x: f.x, y: f.y + f.h * 0.5, z: f.z, r: rad, ails, by: by?.id ?? -1 });
  if (by) r.gain(by, 0.06);
  if (by?.local) by.hold = Math.max(by.hold, STOP);
  for (const o of r.near(at.x, at.z, rad)) {
    if (Math.abs(o.y - at.y) > 2.6) continue;
    const [dx, dz] = [o.x - at.x, o.z - at.z];
    const d = Math.hypot(dx, dz) || 1;
    const self = o === f;
    const next = !self && primed(o.ail);
    r.jar(o, JAR.burst * (self ? 1 : 0.4));
    r.harm(o, dmg * (self ? 1 : 0.6), by, { dx: self ? 0 : dx / d, dz: self ? 0 : dz / d, push: self ? 0 : 520, up: self ? 260 : 220, heavy: true, k: 0.5, stun: ails.includes('chilled') ? 0.8 : 0.3, burn: ails.includes('oiled') ? 7 : 0 });
    if (next) r.after(0.09, () => o.hp > 0 && primed(o.ail) && burst(r, o, by, n * 0.85));
  }
  if (ails.includes('oiled')) ground(r, 'fire', at, 1.6, by, 0.7);
  if (ails.includes('wet')) cascade(r, at, by, 18);
}
