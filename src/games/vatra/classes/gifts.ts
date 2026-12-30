import type { Hero } from '../realm/types';
import type { Spot } from '../world/plan';

/** Iron anvils that circle around a forgemaster. */
export const ANVILS = 3;
export const ANVIL_FAR = 2.7;
export function anvilAt(h: Pick<Hero, 'x' | 'y' | 'z'>, i: number, time: number): Spot & { yaw: number } {
  const a = time * 2.5 + (i / ANVILS) * Math.PI * 2;
  return { x: h.x + Math.cos(a) * ANVIL_FAR, y: h.y + 0.9 + Math.sin(time * 3 + i * 2) * 0.12, z: h.z + Math.sin(a) * ANVIL_FAR, yaw: -a };
}
/** The mirror clone stands at the side of its spellweaver, on the other side of a wall if it must, and does what they do. */
export const CLONE = 10;
export function cloneAt(h: Pick<Hero, 'x' | 'y' | 'z' | 'yaw'>): Spot {
  const a = h.yaw + Math.PI / 2;
  return { x: h.x + Math.cos(a) * 2.6 - Math.cos(h.yaw) * 0.4, y: h.y, z: h.z + Math.sin(a) * 2.6 - Math.sin(h.yaw) * 0.4 };
}
/** How far the consecrated ground of a cleric reaches, and how often it beats. */
export const AURA = 4.4;
export const AURA_EVERY = 2.2;
/** The blazing form of an infernalist. */
export const BLAZE = 3.2;
