import { dice } from '../audio/dice';
import { KINDS, isBoss } from '../realm/kinds';
import type { Foe, FoeKind } from '../realm/types';
import { LANDS } from '../world/biomes/registry';
import type { BiomeId, Spot } from '../world/plan';
import { Course } from './course';

const ALL = KINDS.filter(isBoss) as FoeKind[];
/** One row is all of them, one after the other. */
export const ROW = ALL.length;
/** After so many of them one may go home from the middle of the row. */
const THIRD = 3;

/** The land in which the master number `n` waits. No two of a row are the same one, and the first is the one of the stone. */
export function landOfMaster(seed: number, n: number, first: BiomeId): BiomeId {
  const row = Math.floor(n / ROW);
  const rnd = dice((seed ^ Math.imul(row + 1, 0x85ebca6b)) >>> 0);
  const own = LANDS.find((l) => l.id === first)!.boss;
  const rest = ALL.filter((k) => row || k !== own).map((k) => ({ k, at: rnd() })).sort((a, b) => a.at - b.at).map((q) => q.k);
  const kind = (row ? rest : [own, ...rest])[n % ROW]!;
  if (!n) return first;
  const lands = LANDS.filter((l) => l.boss === kind);
  return lands[Math.floor(dice(seed ^ (n * 7919))() * lands.length)]!.id;
}

/** One master after the other, with a quiet room before each. From the second row on there are two of them at once. */
export class Masters extends Course {
  override begin(): void {
    this.now.wave = this.r.run.step + 1;
    if (this.r.run.step >= ROW) this.r.double(0.7);
  }
  protected override leave(at: Spot): void {
    const { r } = this;
    const n = r.run.step + 1;
    const to = r.place.boss ?? at;
    if (n % ROW === 0) return r.wayOut(['home', 'loop'], to);
    if (n % THIRD) return r.wayOut(['on'], to);
    r.wayOut(['beacon', 'on'], to);
    r.tell({ e: 'sign', what: 'beacon', n });
  }
  override mastered(f: Foe): void {
    super.mastered(f);
    this.r.drop('chest', 1, f);
  }
}
