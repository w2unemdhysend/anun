import type { Kit, Piece } from '../art/plan';
import type { Ledger } from '../progression/forge';
import type { FoeKind } from '../realm/types';
import { CLOTH, WINDOW } from '../stage/sheetPlan';
import { luck } from '../world/chance';
import { BiomeRegistry } from '../world/biomes/registry';
import { floorAt, openAt } from '../world/ground';
import { BIOMES, type Bay } from '../world/plan';
import type { Haven } from './haven';

/**
 * The sanctuary remembers. What the host has done stands and hangs there: a cloth and a small figure for every master that has fallen, a lit
 * window for every land they have been to, racks and pots for what they have found, and a fire that grows. Guests see the hall of the host.
 */
export interface Grown {
  /** One bit for each of MASTERS and of BIOMES. */
  masters: number;
  lands: number;
  /** 0 to 3: one step each for tier 5, the second loop and the third. */
  fire: number;
  racks: number;
  pots: number;
}
export const BARE: Grown = { masters: 0, lands: 0, fire: 0, racks: 0, pots: 0 };
/** Everybody who waits at the end of a land, in the order of the lands. */
export const MASTERS: readonly FoeKind[] = [...new Set(BIOMES.map((b) => BiomeRegistry[b].boss as FoeKind))];
export const RACKS = 6;
export const POTS = 24;
/** So many finds for one rack more, and so many different ones for one pot more. */
const [HOLDS, FILLS] = [25, 2];

const bits = (all: readonly string[], has: (id: string) => boolean): number => all.reduce((n, id, i) => (has(id) ? n | (1 << i) : n), 0);
export function growthOf(l: Ledger): Grown {
  const found = Object.values(l.items).filter((n): n is number => (n ?? 0) > 0);
  return {
    masters: bits(MASTERS, (m) => (l.masters[m as FoeKind] ?? 0) > 0),
    lands: bits(BIOMES, (b) => l.lands[b as (typeof BIOMES)[number]] !== undefined),
    fire: Number(l.tier >= 5) + Number(l.loop >= 2) + Number(l.loop >= 3),
    racks: Math.min(RACKS, Math.ceil(found.reduce((a, b) => a + b, 0) / HOLDS)),
    pots: Math.min(POTS, Math.floor(found.length / FILLS)),
  };
}
const whole = (v: unknown, most: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= most;
export function isGrown(v: unknown): v is Grown {
  const g = (typeof v === 'object' && v ? v : {}) as Partial<Record<keyof Grown, unknown>>;
  return whole(g.masters, 2 ** MASTERS.length - 1) && whole(g.lands, 2 ** BIOMES.length - 1) && whole(g.fire, 3) && whole(g.racks, RACKS) && whole(g.pots, POTS);
}

/** What stands on the plinth of each master, and how large its kit is there. */
const FIGURES: Partial<Record<FoeKind, readonly [kit: Kit, size: number]>> = { warden: ['warden', 0.42], morok: ['mourner', 0.42], herald: ['obelisk', 0.24], colossus: ['colossus', 0.36], regent: ['keeper', 0.42], grove: ['lotus', 0.2] };
/** Metres that stay free around everything one goes to in this hall. */
const FREE = 2.5;

/** Puts up what has grown. The hall is the one that was given. */
export function grow(p: Haven, g: Grown): Haven {
  p.grown = g;
  const pieces = (p.pieces ??= []);
  const at = (kit: Kit, b: Bay, along: number, out: number, up: number, more: Partial<Piece> = {}): void => {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    pieces.push({ kit, x: b.x + nz * along + nx * out, y: b.y + up, z: b.z - nx * along + nz * out, turn: b.turn, zone: 0, foot: b.y, ...more });
  };
  const busy = [p.altar, p.forge, p.start, ...p.pedestals, ...p.portals, ...p.dummies, ...p.pads.flatMap((q) => [q, q.to]), ...p.barrels];
  /** Whether something small may stand there at the foot of a wall: on even ground, with nothing before it and out of everybody's way. */
  const free = (x: number, y: number, z: number, r = 0.35): boolean =>
    Math.abs(floorAt(p, x, z) - y) < 0.1 && openAt(p, x, y + 0.6, z, 0.12) && busy.every((q) => Math.abs(q.y - y) > 2 || Math.hypot(q.x - x, q.z - z) > FREE) && p.posts.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r + 0.15) && p.lamps.every((q) => Math.hypot(q.x - x, q.z - z) > 0.7);
  const foot = (b: Bay, along: number, out: number): { x: number; z: number } => ({ x: b.x + Math.cos(b.turn) * along + Math.sin(b.turn) * out, z: b.z - Math.sin(b.turn) * along + Math.cos(b.turn) * out });
  const has = (n: number, i: number): boolean => ((n >> i) & 1) === 1;

  /* Windows: those of the upper order that are left dark, from the middle of the hall outwards on both sides. */
  const high = p.upper.length ? p.upper : p.bays;
  const windows = high.filter((b) => b.kind === 'window' && b.wide > WINDOW.wide + 0.9).sort((a, b) => Math.abs(a.x - p.altar.x) - Math.abs(b.x - p.altar.x) || a.z - b.z);
  BIOMES.forEach((_, i) => {
    const b = windows[i];
    if (!b || !has(g.lands, i)) return;
    clear(p, b, WINDOW.wide / 2);
    const s = Math.min(1, (b.high - b.y - 0.7) / (WINDOW.high + 0.3));
    const cell = i % 8;
    at('glass', b, 0, 0, 0.25, { cell, sx: s, sy: s, sz: s });
    at('lancet', b, 0, 0, 0.25, { cell: 0, sx: s, sy: s, sz: s });
    // Its colours lie farther out in the hall, the higher it is.
    const long = WINDOW.high * s;
    const out = 1.6 + b.y * 0.55 + long / 2;
    const q = foot(b, 0, out);
    const y = floorAt(p, q.x, q.z);
    if (Number.isFinite(y) && [-1, 1].every((t) => Math.abs(floorAt(p, q.x + Math.sin(b.turn) * t * long * 0.45, q.z + Math.cos(b.turn) * t * long * 0.45) - y) < 0.1)) at('gleam', b, 0, out, y - b.y + 0.02, { cell, sx: WINDOW.wide * s * 1.5, sz: long * 1.15, foot: y });
  });

  /* Masters: a cloth high on the wall and a figure on a plinth below it. */
  const places = high.filter((b) => (b.kind === 'wall' || b.kind === 'tapestry') && b.wide > CLOTH.wide + 0.6).flatMap((b) => {
    const below = p.bays.find((q) => Math.hypot(q.x - b.x, q.z - b.z) < 0.6 && q.wide > 0) ?? b;
    // Beside whatever is in the middle of this wall.
    const side = [0, -1.15, 1.15].find((t) => below.kind !== 'niche' && below.kind !== 'torch' ? free(foot(below, t, 0.36).x, below.y, foot(below, t, 0.36).z) : t !== 0 && free(foot(below, t, 0.36).x, below.y, foot(below, t, 0.36).z));
    return side === undefined ? [] : [{ b, below, side }];
  });
  // The first ones hang where one looks when one comes in.
  places.sort((a, b) => Math.hypot(a.b.x - p.altar.x, a.b.z) - Math.hypot(b.b.x - p.altar.x, b.b.z));
  MASTERS.forEach((m, i) => {
    const q = places[i];
    if (!q || !has(g.masters, i)) return;
    const { b, below, side } = q;
    clear(p, b, CLOTH.wide / 2);
    const top = b.high - b.y - 0.7;
    const s = Math.min(1.12, (top - 0.3) / CLOTH.high);
    for (const kit of ['rod', 'banner'] as const) at(kit, b, 0, 0, top, { cell: (i * 3 + 1) % 8, sx: s, sy: s, sz: s });
    at('post', below, side, 0.36, -0.02);
    const [kit, size] = FIGURES[m] ?? ['keeper', 0.42];
    at(kit, below, side, 0.36, 1.17, { sx: size, sy: size, sz: size, turn: below.turn });
    const at2 = foot(below, side, 0.36);
    p.posts.push({ ...at2, r: 0.3, y: below.y + 1.9 });
  });

  /* Racks and pots: at the foot of the walls that are left, in the yard first, where one tries weapons out. */
  const walls = p.bays.filter((b) => (b.kind === 'wall' || b.kind === 'window') && b.wide >= 2.4).sort((a, b) => b.x - a.x || a.z - b.z);
  let left = g.racks;
  for (const b of walls) {
    if (!left) break;
    const ends = [-0.75, 0, 0.75].map((t) => foot(b, t, 0.3));
    if (!ends.every((q) => free(q.x, b.y, q.z, 0.2)) || pieces.some((q) => q.kit === 'post' && Math.hypot(q.x - b.x, q.z - b.z) < 1.6)) continue;
    at('rack', b, 0, 0.3, -0.02, { cell: left });
    for (const q of ends) p.posts.push({ ...q, r: 0.3, y: b.y + 1.2 });
    left--;
  }
  let pots = g.pots;
  for (let n = 0; n < walls.length && pots > 0; n++) {
    // Round about the hall, a few at each corner.
    const b = walls[(n * 5) % walls.length]!;
    for (const t of [-0.95, -0.5, 0.6, 1.05]) {
      if (!pots || luck(n, Math.round(t * 20), 77) < 0.25) continue;
      const q = foot(b, t, 0.4 + luck(n, Math.round(t * 20), 78) * 0.2);
      if (!free(q.x, b.y, q.z, 0.2) || p.urns.some((u) => Math.hypot(u.x - q.x, u.z - q.z) < 0.42)) continue;
      p.urns.push({ ...q, y: b.y, look: luck(n, Math.round(t * 20), 79) < 0.6 ? 'urn' : 'amphora' });
      pots--;
    }
  }
  return p;
}
/** Tracery and carvings that are there now make room for what hangs there from now on. */
function clear(p: Haven, b: Bay, half: number): void {
  const gone: ReadonlySet<Kit> = new Set(['tracery', 'carvingup', 'glass', 'lancet', 'rod', 'banner', 'window']);
  const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
  const pieces = p.pieces!;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const q = pieces[i]!;
    const [dx, dz] = [q.x - b.x, q.z - b.z];
    if (gone.has(q.kit) && q.y > b.y - 1.6 && Math.abs(dx * nx + dz * nz) < 0.5 && Math.abs(dx * nz - dz * nx) < half + 1.2) pieces.splice(i, 1);
  }
}
