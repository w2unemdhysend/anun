import type { Realm } from '../realm/realm';
import type { Foe } from '../realm/types';
import { omen } from './omens';

/** What a champion of the dead has over the others. */
export const AFFIXES = ['vampiric', 'molten', 'arcane', 'repulsor'] as const;
export type Affix = (typeof AFFIXES)[number];
/** Which one it is comes from where it stands, so that both ends of a line agree without a word. */
export const affixOf = (pack: number, tier: number): Affix => AFFIXES[(pack * 3 + tier) % AFFIXES.length]!;

/** Metres in which a repulsor turns shots away for a moment after it has pushed. */
export const REPEL = 4.2;
const EVERY: Record<Affix, number> = { vampiric: 1, molten: 0.55, arcane: 5.2, repulsor: 5.6 };

/** What it does beside its blows. */
export function champion(r: Realm, f: Foe, dt: number): void {
  if (!f.affix || (f.pulse -= dt) > 0) return;
  f.pulse += EVERY[f.affix];
  switch (f.affix) {
    case 'vampiric':
      // Slowly closes its wounds as long as nobody hits it.
      if (f.still > 2.5) f.hp = Math.min(f.max, f.hp + f.max * 0.02);
      return;
    case 'molten':
      if (f.act === 'walk' || f.act === 'dash' || f.act === 'wind') r.zone({ x: f.x, y: f.y, z: f.z }, 'fire', f.r + 0.55, 2.8, 11, 0, -1);
      return;
    case 'arcane':
      return omen(r, f, { r: 4.8, long: 1.25, dmg: f.dmg * 0.95, push: 320, up: 180, hue: 'arcane', by: f.id, tied: true });
    case 'repulsor':
      return omen(r, f, { r: 5.4, long: 1.05, dmg: f.dmg * 0.3, push: 1050, up: 340, hue: 'force', by: f.id, tied: true });
  }
}
/** It has hit a hero. */
export function drinks(f: Foe, n: number): void {
  if (f.affix === 'vampiric' && f.hp > 0) f.hp = Math.min(f.max, f.hp + n * 3 + f.max * 0.03);
}
/** It has fallen. */
export function lastWord(r: Realm, f: Foe): void {
  if (f.affix === 'molten') omen(r, f, { r: 3.6, long: 1.15, dmg: f.dmg * 0.9, push: 480, up: 260, hue: 'fire', leaves: 'fire', by: -1 });
  else if (f.kind === 'husk') omen(r, f, { r: 2.3, long: 0.75, dmg: f.dmg * 0.6, push: 160, up: 60, hue: 'spore', leaves: 'spore', by: -1 });
}
