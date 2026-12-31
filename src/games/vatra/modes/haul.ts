import { wears } from '../equipment/stats';
import type { Worn } from '../equipment/types';
import { gains } from '../items/items';
import { boonsOf, cleanLevels } from '../progression/forge';
import type { Haul } from '../progression/haul';
import type { ClassId } from '../player/classes';
import { freshSeat, type Run } from './run';
import { sealGain } from './seals';

/** How a run ended for somebody. left: walked away through the menu. cut: the host is gone, and that is nobody's fault here. */
export const ENDINGS = ['won', 'lost', 'left', 'cut'] as const;
export type Ending = (typeof ENDINGS)[number];
/** Whoever does not come home by a portal keeps so much of the ash. */
export const KEPT = 0.5;

/** What one hero brings home. The numbers are the ones to add: what was lost on the way is gone already. */
export function haulOf(run: Run, seat: number, cls: ClassId, how: Ending, worn: Worn = {}): Haul {
  const me = run.seats[seat] ?? freshSeat();
  const safe = how === 'won' || how === 'cut';
  // The better half of the stones stays behind.
  const stones = [...run.stones].sort((a, b) => a - b);
  return {
    module: run.module, seals: [...run.seals], won: how === 'won', time: Math.round(run.time), loop: run.loop, tier: run.tier, segments: run.segments,
    lands: run.lands.map((l) => ({ ...l, time: Math.round(l.time), masters: [...l.masters] })),
    ash: Math.floor(run.ash * (safe ? 1 : KEPT) * boonsOf(cleanLevels(me.levels)).ash * wears(gains({}), worn, cls).ash), stones: safe ? stones : stones.slice(0, Math.floor(stones.length / 2)),
    items: { ...run.items }, cls, path: me.path,
  };
}
/** The gain of the seals is in the ash already. This is what the page at the end shows. */
export const richer = (run: Run): number => Math.round(sealGain(run.seals) * 100);
