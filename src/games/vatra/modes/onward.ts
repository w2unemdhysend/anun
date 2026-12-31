import { arena, gauntlet, mastery } from '../maps/grounds';
import { orderOf } from '../maps/passage';
import { stone, TOP, type Waystone } from '../maps/waystones';
import { luck } from '../world/chance';
import { digging, type Order } from '../world/dig';
import { BIOMES, type BiomeId, type Place } from '../world/plan';
import { contrast, WorldChunkStreamer } from '../world/streamer';
import { landOfMaster } from './masters';
import type { WayKind } from './modules';
import { copyRun, type Run } from './run';

/** Which land is under the feet now, and which place is made of it. All of it comes from the run, so nobody has to send a map. */

const seedAt = (run: Run, step: number): number => Math.floor(luck(step, run.seed | 0, 11) * 1e9);
/** Somewhere that looks nothing like where one comes from. */
function elsewhere(run: Run, step: number): BiomeId {
  let last = run.stone.biome;
  for (let n = 1; n <= step; n++) {
    const from = last;
    const far = BIOMES.filter((b) => b !== from && contrast(from, b) >= 3);
    last = far[Math.floor(luck(n, run.seed | 0, 12) * far.length)]!;
  }
  return last;
}
/** The stone of the place that this run is in now. */
export function stoneAt(run: Run): Waystone {
  const { step } = run;
  if (!step || run.module === 'gauntlet') return run.stone;
  const way = run.module === 'drift' ? new WorldChunkStreamer(run.seed, run.stone.biome).leg(step) : null;
  const slow = run.module === 'drift' || run.module === 'masters' ? 3 : 1;
  const s = stone(way?.seed ?? seedAt(run, step), Math.min(TOP, run.stone.tier + Math.floor(step / slow)), 0.05);
  return { ...s, biome: way ? way.biome : run.module === 'masters' ? landOfMaster(run.seed, step, run.stone.biome) : elsewhere(run, step) };
}
/** The place itself, out of the order of its stone. In slices, for whoever makes it while others play. */
export function* ground(run: Run, o: Order): Generator<void, Place> {
  switch (run.module) {
    case 'drift':
      return yield* digging(orderOf(new WorldChunkStreamer(run.seed, run.stone.biome).leg(run.step), o.tier, o.mods));
    case 'arena':
      return arena(o);
    case 'gauntlet':
      return gauntlet(o);
    case 'masters':
      return mastery(o);
    default:
      return yield* digging(o);
  }
}
export function groundOf(run: Run, o: Order): Place {
  const all = ground(run, o);
  for (;;) {
    const { done, value } = all.next();
    if (done) return value;
  }
}
/** The run on the other side of a way that goes on. */
export function onward(run: Run, kind: Extract<WayKind, 'on' | 'loop'>): Run {
  const next = copyRun(run);
  next.step++;
  if (kind === 'loop') next.loop++;
  // Whoever goes on gets something back for it.
  next.lives = Math.min(4, next.lives + 1);
  return next;
}
/** The next land of a drift. Beyond a master there is one more life. */
export function farther(run: Run): Run {
  const next = copyRun(run);
  if (new WorldChunkStreamer(run.seed, run.stone.biome).leg(run.step).gate) next.lives = Math.min(4, next.lives + 1);
  next.step++;
  next.segments++;
  next.fate.since++;
  return next;
}
