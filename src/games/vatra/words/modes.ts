import { EVOLVES, GLASS, SEAL_GAIN, type SealId } from '../modes/seals';
import type { Modes } from './modes.uk';

export { modesEn } from './modes.en';
export { modesUk, type Modes } from './modes.uk';

const fill = (line: string, ...n: number[]): string => line.replace(/\{(\d)\}/g, (_, i: string) => String(n[Number(i)] ?? ''));
/** What a seal does, with the numbers of the rules. */
export const sealText = (w: Modes, id: SealId): string => fill(w.seals[id][1], ...(id === 'glass' ? [GLASS.dmg, Math.round(GLASS.hp * 100)] : [EVOLVES / 60]));
/** Percent more loot for it. */
export const sealWorth = (id: SealId): number => Math.round(SEAL_GAIN[id] * 100);
export const signText = (w: Modes, what: keyof Modes['signs'], n: number): string => fill(w.signs[what], n);
