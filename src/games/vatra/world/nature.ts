import { BiomeRegistry } from './biomes/registry';
import { floorAt } from './ground';
import type { Patch, Place } from './plan';

/** How much of its weight everything keeps where the ground forgets to pull. */
export const LOW_PULL = 0.55;
/** Seconds: how often a gust comes, and how long it lasts. */
const GUST_EVERY = 11;
const GUST_LONG = 3.4;
/** Seconds of a round of steam, and how long it blows. */
export const STEAM_EVERY = 5;
export const STEAM_LONG = 1.3;

const within = (q: Patch, x: number, y: number, z: number): boolean => (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r && Math.abs(q.y - y) < 0.6;

/** Feet in water: up to the ankles, on a floor that lies as low as the water does. */
export function waterAt(p: Place, x: number, y: number, z: number): boolean {
  for (const q of p.water) {
    if (y > q.y + 0.35 || y < q.y - 0.6) continue;
    if (q.r ? (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r : Math.abs(q.x - x) < q.w / 2 && Math.abs(q.z - z) < q.d / 2) return Math.abs(floorAt(p, x, z) - q.y) < 0.3;
  }
  return false;
}
export const brushAt = (p: Place, x: number, y: number, z: number): number => p.brush.findIndex((q) => within(q, x, y, z));

/** What part of the gravity one feels. An eddy reaches high up. */
export function pullAt(p: Place, x: number, y: number, z: number): number {
  for (const q of p.low) if ((q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r && y > q.y - 1 && y < q.y + 14) return LOW_PULL;
  return 1;
}

/** How fast the ground itself moves under somebody who stands there: along the rim of a wheel. */
export function carryAt(p: Place, x: number, y: number, z: number): { x: number; z: number } | null {
  for (const q of p.gears) if (within(q, x, y, z)) return { x: -(z - q.z) * q.spin, z: (x - q.x) * q.spin };
  return null;
}

export interface Wind {
  x: number;
  z: number;
  /** 0 calm, 1 the height of a gust. */
  k: number;
}
const CALM: Wind = { x: 0, z: 0, k: 0 };
/** The same for everybody at the same time. */
export function gust(p: Pick<Place, 'biome'>, time: number): Wind {
  if (!BiomeRegistry[p.biome].nature.gusts) return CALM;
  const n = Math.floor(time / GUST_EVERY);
  const t = time - n * GUST_EVERY - (GUST_EVERY - GUST_LONG);
  if (t < 0) return CALM;
  const a = n * 2.4 + 0.7;
  return { x: Math.cos(a), z: Math.sin(a), k: Math.sin((t / GUST_LONG) * Math.PI) };
}
/** 0 while a vent is quiet, 1 while it blows. warn: it hisses already. */
export function steaming(at: number, time: number): { on: boolean; warn: boolean } {
  const t = (time + at) % STEAM_EVERY;
  return { on: t < STEAM_LONG, warn: t > STEAM_EVERY - 0.8 };
}
