import type { Step } from '../animation/steps';
import type { ClassId } from '../player/classes';
import { FEEL } from '../maps/feel';
import type { FoeKind } from '../realm/types';
import { NATIVE } from '../equipment/types';
import type { Weight } from '../player/weight';
import { wearing, type Layer } from './real';
import type { Surface } from './surface';

export { GEAR } from './real';

/** What somebody walks on. A wing is not a foot, but it beats as regularly. */
export type Foot = 'bone' | 'slap' | 'rock' | 'patter' | 'paw' | 'hoof' | 'legs' | 'slide' | 'boot' | 'root' | 'glass' | 'wing' | 'none';
export const FEET: Record<FoeKind, Foot> = {
  bones: 'bone', husk: 'slap', crawler: 'patter', stalker: 'slap', archer: 'bone', mara: 'none', sentinel: 'rock', knight: 'boot', morok: 'boot', warden: 'boot', colossus: 'rock', grove: 'root', herald: 'slap', regent: 'boot', dummy: 'none',
  hound: 'paw', bat: 'wing', spider: 'legs', puff: 'slap', wisp: 'none', lancer: 'bone', drowned: 'slap', censer: 'slide', thorn: 'root', glass: 'glass', scarab: 'legs', dancer: 'bone', ogre: 'slap', stag: 'hoof', serpent: 'slide', ringer: 'boot',
};
/** Ground that gives way: even a paw is heard on it. */
const LOOSE: ReadonlySet<Surface> = new Set<Surface>(['leaves', 'grass', 'gravel', 'snow', 'water', 'wet', 'sand']);
/** From here on the ground itself answers. */
const HEAVY = 0.7;

/** Steps of others against the own ones, and the square of the metres at which they are half as loud: somebody who comes up from behind is heard at six metres. */
export const OTHERS = { foe: 1.1, friend: 0.75, half: 64 };
/** What the slider of steps does: silent at 0, as they were made at the default, twice as loud at the end. */
export const loudOf = (slider: number): number => (Math.max(0, slider) / FEEL.steps) ** 2;

/** What the weight of the armour does to the sole itself, against what a class wears when nothing was found: lower and louder with every step up. */
const SOLE: Record<Weight, readonly [rate: number, gain: number]> = { light: [1.07, 0.93], medium: [1, 1], heavy: [0.92, 1.08] };

/** What one hears of a step: the foot on what lies there, and after it what hangs on whoever walks. The heavier, the lower and the louder. `weight`: how heavy a hero is dressed. */
export function tread(s: Step, ground: Surface, weight?: Weight): Layer[] {
  const rate = 1.1 - 0.22 * s.heavy;
  if (s.hero) {
    const how = s.scuff ? 'scuff' : s.fast > 0.5 ? 'run' : 'walk';
    // Whoever wears nothing that clinks must be heard as well, so weight counts for little.
    const own = NATIVE[s.who as ClassId];
    const [now, was] = [SOLE[weight ?? own], SOLE[own]];
    const gain = (0.99 + 0.02 * s.fast) * (0.93 + 0.14 * s.heavy) * (now[1] / was[1]);
    const gear = wearing(s.who as ClassId, weight);
    return [{ name: `${ground}-${how}`, gain, rate: rate * (now[0] / was[0]) }, { name: `${gear}-step`, gain: gain * (0.72 + 0.06 * s.fast), at: 0.012 }];
  }
  const foot = FEET[s.who as FoeKind];
  if (!foot || foot === 'none') return [];
  const own: Layer = { name: foot === 'wing' ? 'wing-beat' : `${foot}-step`, gain: 0.88 + 0.18 * s.heavy, rate: 1.16 - 0.36 * s.heavy };
  if (foot === 'wing') return [{ ...own, gain: 0.8 }];
  if (foot === 'slide') return [own, { name: `${ground}-scuff`, gain: 0.7, rate: 0.85 }];
  const big = s.heavy > HEAVY;
  const light = foot === 'patter' || foot === 'paw' || foot === 'legs';
  if (light && !LOOSE.has(ground)) return [own];
  const under: Layer = { name: `${ground}-${big ? 'heavy' : s.scuff ? 'scuff' : s.fast > 0.5 ? 'run' : 'walk'}`, gain: big ? 1 : light ? 0.35 : 0.5, rate: big ? 0.92 : rate };
  return big && foot !== 'rock' ? [own, under, { name: 'rock-step', gain: 0.6 * s.heavy, rate: 0.85 }] : [own, under];
}
