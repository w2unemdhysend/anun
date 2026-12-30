import { isHero } from '../stage/poses';
import type { ClassId } from '../player/classes';
import type { Foe, FoeKind } from '../realm/types';
import { deepOf, KINDS } from '../realm/kinds';

/** Below this number told(2).x says what somebody does not wear, from it on how much of an outline is left of them behind a wall. */
export const GHOST = 256;

/** How much of an outline one sees of a foe behind leaves and walls, 0 to 3. `above`: 1 from above, 0 from behind the shoulder, where walls are there to hide somebody. */
export function behind(hunts: boolean, far: number, above: number): 0 | 1 | 2 | 3 {
  if (!hunts || far > 20) return 0;
  if (above > 0.5) return 3;
  return far < 10 ? 1 : 0;
}

const BEASTS = new Set<FoeKind>(['crawler', 'hound', 'spider', 'scarab', 'serpent', 'stag', 'puff', 'bat', 'wisp']);
const known = new Map<string, readonly FoeKind[]>();
/** Who is drawn in the place of somebody whose body has not come yet, best first. */
export function standIn(kind: FoeKind): readonly FoeKind[] {
  let all = known.get(kind);
  if (!all) {
    const same = BEASTS.has(kind);
    all = [...(same ? (['crawler', 'hound', 'bones'] as const) : (['bones', 'husk', 'archer', 'knight'] as const)), ...KINDS].filter((k, i, l) => k !== kind && k !== 'dummy' && l.indexOf(k) === i);
    known.set(kind, all);
  }
  return all;
}

/** How somebody stands out against the ground: how much of what the player has chosen, the light at the rim, and that of the outline. */
export interface Stands {
  much: number;
  rim: readonly [number, number, number];
  line: readonly [number, number, number];
}
const FOES: Stands = { much: 1, rim: [0.5, 0.42, 0.36], line: [0.62, 0.17, 0.07] };
const HEROES: Stands = { much: 0.5, rim: [0.42, 0.4, 0.36], line: [0.62, 0.5, 0.3] };
const kinds = new Set<string>(KINDS);
/** Black on purpose, with fire in the gaps or bands of gold: those tell enough, and lifted out of the dark they would only be grey. */
const DARK: Readonly<Record<string, number>> = { colossus: 0.4, hound: 0.6, scarab: 0.6 };
/** Nothing for things, which only stand about. */
export function standsOf(name: string): Stands | null {
  const less = DARK[name];
  if (less) return { ...FOES, much: less };
  if (kinds.has(name)) return FOES;
  return isHero(name.replace(/-arm.*$/, '') as never) ? HEROES : null;
}
/** Whether it is up and about: not asleep, not under the ground, not blinked away. */
export const hunts = (f: Foe): boolean => f.act !== 'sleep' && deepOf(f) <= 0;
/** Somebody who lives, and not what they hold or what stands about. */
export const isBody = (name: string): name is FoeKind | ClassId => kinds.has(name) || isHero(name as never);
