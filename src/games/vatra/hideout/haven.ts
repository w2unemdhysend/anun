import { settle } from '../art/plan';
import { dice } from '../audio/dice';
import { BiomeRegistry } from '../world/biomes/registry';
import { bays } from '../world/levelCraft';
import { blank, CELL, FLOOR, RAMP, type Place, type Spot } from '../world/plan';
import { done, shapeOf } from '../world/reliefCraft';

/** The sanctuary: one hall in which everything is tried out before it is needed. */
export interface Haven extends Place {
  altar: Spot;
  pedestals: Spot[];
  portals: Spot[];
  dummies: Spot[];
  /** An anvil where the forge of the relics and the codex are opened. */
  forge: Spot;
}

const [W, D] = [17, 14];
const HIGH = 9;
/** Out of it comes where niches and windows are. The hall is the same for everybody, every time. */
const SEED = 11;

export function haven(): Haven {
  const p: Haven = {
    ...blank('crypts', W, D), tier: 0,
    rooms: [{ id: 0, kind: 'haven', x: 1, z: 1, w: 15, d: 12, level: 0, high: HIGH }],
    start: { x: 37, y: 0, z: 36 },
    altar: { x: 34, y: 0, z: 27 }, pedestals: [], portals: [], dummies: [], forge: { x: 22.4, y: 0, z: 34 },
  };
  for (let k = 1; k <= 12; k++)
    for (let i = 1; i <= 15; i++) {
      if (Math.min(i - 1, 15 - i) + Math.min(k - 1, 12 - k) < 2) continue;
      const c = k * W + i;
      p.kind[c] = FLOOR;
      p.high[c] = HIGH;
      p.room[c] = 0;
      // A gallery along the western wall, and the ramp up to it.
      if (i <= 2 && k >= 3 && k <= 8) p.level[c] = 2;
      if (i <= 2 && (k === 9 || k === 10)) {
        p.kind[c] = RAMP;
        p.level[c] = 10 - k;
        p.dir[c] = 3;
      }
    }
  const { x, z } = p.altar;
  p.decor.push({ kind: 'altar', x, y: 0, z, turn: 0, size: 1.12 });
  p.posts.push({ x, z, r: 1.5, y: 1.1 });
  p.lamps.push({ kind: 'hearth', x, y: 1.35, z });
  for (let i = 0; i < 8; i++) {
    const dx = (i - 3.5) * 4.1;
    const q = { x: x + dx, y: 0, z: 7.6 + dx * dx * 0.012 };
    p.pedestals.push(q);
    p.decor.push({ kind: 'pedestal', ...q, turn: 0, size: 1.15 });
    p.posts.push({ x: q.x, z: q.z, r: 0.62, y: 0.55 });
    // Candles at its foot, on the side of the hall.
    p.lamps.push({ kind: 'candles', x: q.x + (i % 2 ? 0.82 : -0.82), y: 0.3, z: q.z + 0.72 });
  }
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.portals.push({ x: x + a * 7.4, y: 0, z: z + b * 6.2 });

  const column = (cx: number, cz: number) => {
    p.decor.push({ kind: 'column', x: cx, y: 0, z: cz, turn: 0, size: 1 });
    p.posts.push({ x: cx, z: cz, r: 0.92, y: 40 });
  };
  for (const cx of [20, 48]) for (const cz of [16, 28, 40]) column(cx, cz);
  p.posts.push({ x: p.forge.x, z: p.forge.z, r: 0.75, y: 1.1 });
  p.lamps.push({ kind: 'candles', x: p.forge.x - 1, y: 0.3, z: p.forge.z + 0.7 });
  // The yard: a pillar stands behind the first dummy, so that a hard blow ends at it.
  column(60, 28);
  p.dummies.push({ x: 56, y: 0, z: 28 }, { x: 55, y: 0, z: 21 }, { x: 57.4, y: 0, z: 20 }, { x: 8, y: 3, z: 22 });
  p.barrels.push({ x: 57, y: 0, z: 37 }, { x: 59, y: 0, z: 35.4 });
  p.ice.push({ x: 45, z: 43.4, r: 3.4 });
  p.pads.push({ x: 17, y: 0, z: 24, to: { x: 9, y: 3, z: 26 }, over: 1.8, look: 'vent' });
  for (const [bx, bz] of [[25.8, 12.6], [42.2, 12.6], [26, 47], [42, 47], [58, 13.4], [14, 13]] as const) {
    p.decor.push({ kind: 'brazier', x: bx, y: 0, z: bz, turn: bx, size: 1.15 });
    p.posts.push({ x: bx, z: bz, r: 0.62, y: 1.15 });
    p.lamps.push({ kind: 'brazier', x: bx, y: 1.3, z: bz });
  }
  const torch = (tx: number, tz: number, turn: number) => p.lamps.push({ kind: 'torch', x: tx, y: 2.8, z: tz, turn });
  torch(26, CELL + 0.12, Math.PI / 2);
  torch(42, CELL + 0.12, Math.PI / 2);
  torch(63.9, 26.3, Math.PI);
  torch(63.9, 34, Math.PI);
  p.lamps.push({ kind: 'torch', x: 4.1, y: 5.4, z: 22, turn: 0 });
  p.decor.push({ kind: 'tomb', x: 14, y: 0, z: 50, turn: Math.PI / 2, size: 1 }, { kind: 'rubble', x: 60.6, y: 0, z: 17, turn: 1, size: 1 }, { kind: 'rubble', x: 21, y: 0, z: 49.6, turn: 3, size: 0.8 }, { kind: 'stump', x: 53, y: 0, z: 47, turn: 2, size: 1 });
  p.posts.push({ x: 13.2, z: 50, r: 0.85, y: 1.1 }, { x: 14.8, z: 50, r: 0.85, y: 1.1 }, { x: 53, z: 47, r: 0.92, y: 1.5 });
  built(p);
  return p;
}

/** Columns, niches, windows and light from above, the way every other hall gets them. The floor stays even: here things are tried out. */
function built(p: Haven): void {
  p.seed = SEED;
  // One hole over the heroes to choose from, one over the yard.
  p.breaches.push({ x: 34, y: HIGH + 1.2, z: 13, r: 2.3 }, { x: 56, y: HIGH + 1.2, z: 38, r: 1.9 });
  done(shapeOf(p));
  bays({ p, rnd: dice(SEED), o: { biome: 'crypts', tier: 1, seed: SEED }, doors: new Map(), land: () => BiomeRegistry.crypts });
  for (const b of p.bays) if (b.wide > 0 && p.lamps.some((l) => l.kind === 'torch' && Math.hypot(l.x - b.x, l.z - b.z) < 1.6)) b.kind = 'torch';
  settle(p);
}
export const isHaven = (p: Place): p is Haven => 'altar' in p;
