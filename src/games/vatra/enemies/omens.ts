import { ground } from '../alchemy/surfaces';
import { MOST_OMENS } from '../config/caps';
import { baneOfHue } from '../equipment/stats';
import type { Realm } from '../realm/realm';
import type { Glow, Hero, Omen } from '../realm/types';
import type { Spot } from '../world/plan';

const GLOW: Record<Omen['hue'], Glow> = { cold: 'cold', fire: 'fire', spore: 'spore', arcane: 'arcane', force: 'force', water: 'water', storm: 'storm' };
/** How thick the ring of a wave is, and how high one has to be above it. */
const WALL = 0.75;
const OVER = 0.5;
/** Seconds that a web lies there, and that roots hold. */
const WEB = 7;
const HOLD = 0.55;

export function omen(r: Realm, at: Spot, o: Partial<Omen> & Pick<Omen, 'r' | 'long' | 'dmg' | 'by'>): void {
  if (!r.auth) return;
  if (r.omens.length >= MOST_OMENS) r.omens.shift();
  const full: Omen = { id: r.id(), shape: 'disc', hue: 'cold', t: 0, fast: 0, push: 0, up: 0, yaw: 0, half: 0, leaves: null, tied: false, met: [], x: at.x, y: at.y, z: at.z, ...o };
  r.omens.push(full);
  r.tell({ e: 'omen', o: { ...full, met: [] } });
}

/** What stays behind where one of the dead has struck. */
export function leave(r: Realm, at: Spot, what: NonNullable<Omen['leaves']>, rad: number): void {
  if (what === 'fire') r.zone(at, 'fire', rad, 4.5, 15, 0, -1);
  else if (what === 'cold') r.zone(at, 'cold', rad, 4, 8, 0, -1);
  else if (what === 'spore') r.zone(at, 'spore', rad, 6, 7, 0, -1);
  else if (what === 'web') r.zone(at, 'web', rad, WEB, 0, 0, -1);
  else if (what === 'root') r.zone(at, 'root', rad, HOLD, 0, 0, -1);
  else ground(r, what, at, rad, null);
}

export function omens(r: Realm, dt: number): void {
  for (let i = r.omens.length - 1; i >= 0; i--) {
    const o = r.omens[i]!;
    if (o.tied) {
      const f = r.foes.find((q) => q.id === o.by);
      // It goes out with whoever it belongs to, and when they are down.
      if (!f || f.hp <= 0 || f.broken > 0) {
        r.omens.splice(i, 1);
        continue;
      }
      if (o.shape === 'spot') {
        // Somebody has hit it: it stays where it is.
        if (o.t > 0.25 && f.act !== 'wind' && f.act !== 'hit') {
          r.omens.splice(i, 1);
          continue;
        }
      } else if (o.shape === 'disc' || o.t < o.long) [o.x, o.y, o.z] = [f.x, f.y, f.z];
    }
    o.t += dt;
    if (o.t < o.long) continue;
    if (o.shape === 'disc' || o.shape === 'spot') {
      r.omens.splice(i, 1);
      if (o.shape === 'disc') strike(r, o);
      continue;
    }
    const far = (o.t - o.long) * o.fast;
    if (far > o.r) {
      r.omens.splice(i, 1);
      continue;
    }
    if (o.shape === 'line') {
      runs(r, o, far);
      continue;
    }
    for (const h of r.heroes) {
      const d = Math.hypot(h.x - o.x, h.z - o.z) || 0.01;
      // Whoever is in the air is not there when it passes.
      if (o.met.includes(h.id) || Math.abs(d - far) > WALL || h.y - o.y > OVER || o.y - h.y > 1.6) continue;
      o.met.push(h.id);
      r.hurt(h, o.dmg, (h.x - o.x) / d, (h.z - o.z) / d, o.push, o.up, owner(r, o), baneOfHue(o.hue));
    }
  }
}
/** Along a line: whoever is on it when it comes by, with their feet on the ground. */
function runs(r: Realm, o: Omen, far: number): void {
  const [c, s] = [Math.cos(o.yaw), Math.sin(o.yaw)];
  for (const h of r.heroes) {
    const [dx, dz] = [h.x - o.x, h.z - o.z];
    if (o.met.includes(h.id) || Math.abs(dx * c + dz * s - far) > WALL || Math.abs(dx * s - dz * c) > o.half + h.r * 0.5 || h.y - o.y > OVER || o.y - h.y > 1.6) continue;
    o.met.push(h.id);
    r.hurt(h, o.dmg, c, s, o.push, o.up, owner(r, o), baneOfHue(o.hue));
  }
}
const owner = (r: Realm, o: Omen) => r.foes.find((f) => f.id === o.by);

function strike(r: Realm, o: Omen): void {
  if (!r.auth) return;
  r.tell({ e: 'boom', x: o.x, y: o.y + 0.3, z: o.z, r: o.r, how: GLOW[o.hue], by: -1 });
  const from = owner(r, o);
  for (const h of r.heroes) {
    const [dx, dz] = [h.x - o.x, h.z - o.z];
    const d = Math.hypot(dx, dz) || 0.01;
    if (inside(h, o, d)) r.hurt(h, o.dmg, dx / d, dz / d, o.push, o.up, from, baneOfHue(o.hue));
  }
  r.smash(o.x, o.y, o.z, o.r, null);
  if (o.leaves) leave(r, o, o.leaves, o.r * 0.7);
}
const inside = (h: Hero, o: Omen, d: number): boolean => !h.down && !h.gone && d < o.r + h.r * 0.5 && h.y - o.y < 2.2 && o.y - h.y < 1.6;
