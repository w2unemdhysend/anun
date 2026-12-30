import { ARROW, AURA, BLESS, CHARM, CRAFT, LANTERN, ORBS, PER, SWEEP } from '../sim/data';
import type { GiftId } from '../types';
import type { Words } from '../words/uk';

/** What a gift does at one level, straight from the numbers of the rules, in the order of the gaps in its text. */

const whole = (n: number): string => String(Math.round(n));
/** At most two places behind the point, and none that say nothing. */
const fine = (n: number): string => String(Math.round(n * 100) / 100);
const signed = (share: number): string => `${share < 0 ? '−' : '+'}${whole(Math.abs(share) * 100)}%`;
const share = (n: number): string => `${whole(n * 100)}%`;
/** What takes a share away again and again never takes all. */
const less = (per: number, level: number): string => signed((1 - per) ** level - 1);
const degrees = (radians: number): string => `${whole(Math.min(360, (radians * 180) / Math.PI))}°`;

const charm = (list: readonly number[], level: number): number => list[level - 1]!;

const DOES: Record<GiftId, (level: number) => string[]> = {
  might: (l) => [signed(PER.might * l)],
  haste: (l) => [signed(PER.haste * l)],
  swift: (l) => [signed(PER.swift * l)],
  crit: (l) => [signed(PER.crit * l)],
  cruelty: (l) => [signed(PER.cruelty * l), signed(0.02 * l)],
  vigor: (l) => [signed(PER.vigor * l)],
  mend: (l) => [fine(PER.mend * l)],
  reach: (l) => [signed(PER.reach * l)],
  pull: (l) => [fine(2 * (1 + PER.pull * l))],
  guard: (l) => [less(PER.guard, l)],
  wisdom: (l) => [signed(PER.wisdom * l)],
  breath: (l) => [less(PER.breath, l)],
  lantern: (l) => [signed(PER.lantern * l), signed(LANTERN.saves * l)],
  sparks: (l) => [whole(charm(CHARM.sparks.count, l)), whole(charm(CHARM.sparks.damage, l))],
  bell: (l) => [fine(charm(CHARM.bell.every, l)), fine(charm(CHARM.bell.r, l)), whole(charm(CHARM.bell.damage, l))],
  wisps: (l) => [whole(charm(CHARM.wisps.count, l)), whole(charm(CHARM.wisps.damage, l))],
  trail: (l) => [whole(charm(CHARM.trail.burn, l))],
  rime: (l) => [fine(charm(CHARM.rime.r, l)), share(charm(CHARM.rime.slow, l))],
  sweep: (l) => [degrees(SWEEP.wide + CRAFT.sweep.wide * l), signed(CRAFT.sweep.damage * l)],
  quake: (l) => [signed(CRAFT.quake.damage * l), fine(CRAFT.quake.stun * l)],
  molten: (l) => [whole(CRAFT.molten.burn * l), fine(CRAFT.molten.time)],
  bulwark: (l) => [less(CRAFT.bulwark.guard, l), fine(CRAFT.bulwark.every - CRAFT.bulwark.less * l)],
  orbs: (l) => [whole(ORBS.count + l), signed(CRAFT.orbs.damage * l)],
  bolts: (l) => [whole(1 + l)],
  blast: (l) => [signed(CRAFT.blast.r * l), signed(CRAFT.blast.damage * l)],
  pyre: (l) => [whole(CRAFT.pyre.damage * l)],
  volley: (l) => [whole(ARROW.count + l)],
  // It stops in the first one it does not go through.
  pierce: (l) => [whole(ARROW.through + l + 1), signed(CRAFT.pierce.damage * l)],
  barbs: (l) => [share(CRAFT.barbs.slow * l), signed(CRAFT.barbs.damage * l)],
  hawk: (l) => [signed(CRAFT.hawk.damage * l)],
  halo: (l) => [signed(CRAFT.halo.r * l), signed(CRAFT.halo.damage * l)],
  smite: (l) => [whole(CRAFT.smite.damage * l)],
  mercy: (l) => [fine(AURA.heal + CRAFT.mercy.aura * l), share(BLESS.heal + CRAFT.mercy.bless * l)],
  vow: (l) => [signed(CRAFT.vow.raise * l), whole(CRAFT.vow.shield * l)],
};

/** What the gift does at this level, and what it did before when one has it already. */
export function giftText(words: Words, gift: GiftId, level: number): string {
  const now = DOES[gift](level);
  const was = level > 1 ? DOES[gift](level - 1) : now;
  const text = words.gifts[gift][1].replace(/\{(\d)\}/g, (_, i: string) => {
    const [a, b] = [was[+i]!, now[+i]!].map((n) => n.replace('.', words.point));
    return a === b ? b! : `${a} → ${b}`;
  });
  // A number is not parted from its metres or seconds.
  return text.replace(/(\d) (?=[смsm](?:[ .,]|$))/g, '$1\u00a0');
}
