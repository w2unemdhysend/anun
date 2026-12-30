import { BREEDS } from '../animation/breeds';
import { FOES } from '../realm/kinds';
import type { FoeKind } from '../realm/types';
import type { Hue, More } from './figures';

/**
 * Nobody in a crowd looks quite like the next one. A model has numbered parts that not everybody wears (`group` in
 * scripts/vatra/risen.py and haunts.py), and each stands a little lighter, darker, colder than the others. Who wears what comes from the
 * number of the foe, so everybody at the table sees the same.
 */
export interface Look {
  more: More;
  hue: Hue;
}
/** How many of ten wear each numbered part. */
const WEAR: Partial<Record<FoeKind, readonly number[]>> = {
  bones: [4.5, 4, 3.5, 4],
  archer: [5],
  husk: [6, 5, 5],
  knight: [6, 5],
  crawler: [3, 5, 3.5],
  stalker: [6, 6, 4],
  mara: [4, 4, 5],
  sentinel: [6, 6, 6],
};
/** A number from 0 to 1 out of who it is and what is asked. */
const lot = (id: number, n: number): number => {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(n + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
export function lookOf(kind: FoeKind, id: number, elite: boolean): Look {
  let lacks = 0;
  // Champions wear everything there is.
  (BREEDS[kind]?.wears ?? WEAR[kind] ?? []).forEach((odds, n) => {
    if (!elite && lot(id, n) * 10 >= odds) lacks |= 2 << n;
  });
  const [light, warm] = [0.98 + 0.26 * lot(id, 20), (lot(id, 21) - 0.5) * 0.12];
  return { more: [lacks, 0, 0, 0], hue: FOES[kind].h > 0 && kind !== 'dummy' ? [light * (1 + warm), light, light * (1 - warm), 1] : [1, 1, 1, 1] };
}

/** What shares one skin has to stay together when a body comes apart: each of these goes along with the joint behind it. */
export const LED: { readonly [joint: string]: string } = {
  waist: 'chest', neck: 'head', sleeve_r: 'fore_r', sleeve_l: 'fore_l', knee_r: 'shin_r', knee_l: 'shin_l',
  cloak1: 'cloak', cloak2: 'cloak', cloak3: 'cloak', robe_r: 'robe', robe_l: 'robe', hem_r: 'robe', hem_l: 'robe', tab: 'robe', tab1: 'robe', tail: 'head', tail1: 'head',
};
