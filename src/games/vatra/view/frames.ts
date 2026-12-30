import { BRAZIERS, PILLARS, type ClassId, type FoeId } from '../types';
import sheets from './sheets.json';

/** What part of which picture is seen. Only numbers, nothing is drawn here. */

/** x, y, width and height in the picture, then the left and the upper edge in metres from the point on the ground. */
export type Box = readonly number[];
export interface Sheet {
  size: readonly number[];
  /** Pixels in one metre. */
  dense: number;
  sides: number;
  steps?: number;
  names?: readonly string[];
  boxes: readonly Box[];
}
export type Kind = ClassId | FoeId | 'props';
export const SHEETS = sheets as unknown as Record<Kind, Sheet> & { props: Sheet & { names: readonly string[] } };

/** The camera looks down so steeply. */
export const TILT = (50 * Math.PI) / 180;
export const SIN = Math.sin(TILT);
export const COS = Math.cos(TILT);

/** The sheets begin with the side that looks to the viewer and go round to the right. The dead have no left side: it is the right one, mirrored. */
export function sideOf(face: number, sides: number): { line: number; flip: boolean } {
  const turn = Math.round((Math.PI / 2 - face) / (Math.PI / 4));
  const line = Number.isFinite(turn) ? ((turn % 8) + 8) % 8 : 0;
  return sides === 8 || line < sides ? { line, flip: false } : { line: 8 - line, flip: true };
}

export function boxOf(kind: Kind, step: number, line: number): Box {
  const { steps = 1, boxes } = SHEETS[kind];
  return boxes[line * steps + step]!;
}

const beat = (phase: number, steps: number): number => Math.floor((((phase % 1) + 1) % 1) * steps) % steps;

/** Seconds a blow is seen. */
const SWING = 0.3;
const CAST = 0.45;
export function heroStep(h: { moving: boolean; phase: number; swing: number; cast: number; cls: ClassId }): number {
  const hit = (t: number, all: number) => 9 + Math.min(4, Math.floor((t / all) * 5));
  if (h.cast < CAST) return hit(h.cast, CAST);
  if (h.swing < SWING && h.cls !== 'cleric') return hit(h.swing, SWING);
  return h.moving ? 1 + beat(h.phase, 8) : 0;
}

/** Metres of one full step, left and right. */
const STRIDE: Record<FoeId | 'hero', number> = { hero: 2.3, bones: 1.5, crawler: 1.15, archer: 1.5, mara: 2.4, knight: 2.6, morok: 4.2 };
export const strideOf = (kind: FoeId | 'hero'): number => STRIDE[kind];

/** `lift`: how long the arm goes up before the wound. `still`: it has not moved. */
export function foeStep(kind: FoeId, f: { phase: number; swing: number; lift: number; still: boolean }): number {
  if (kind === 'archer') return f.swing < f.lift + 0.25 || f.still ? 8 : beat(f.phase, 8);
  const walk = kind === 'mara' || kind === 'morok' ? 4 : 8;
  const after = 0.3;
  if (f.swing < f.lift + after) {
    const t = f.swing < f.lift ? (f.swing / f.lift) * 2 : 2 + ((f.swing - f.lift) / after) * 4;
    return walk + Math.min(3, Math.floor(t));
  }
  return beat(f.phase, walk);
}

/** Half of the width and half of the height that can be seen, in metres. */
export function spanOf(width: number, height: number): { w: number; h: number } {
  const wide = width / Math.max(1, height);
  // A low window shows a little less, or the figures would be tiny. A tall one shows more, or the dead would come from nowhere.
  const high = Math.max(height < 520 ? 11.5 : 14, 9.6 / wide);
  return { w: (high * wide) / 2, h: high / 2 };
}

/** How strong a light that reaches `r` metres still is at `far`. The shaders use the same. */
export function shine(far: number, r: number): number {
  if (!(r > 0)) return 0;
  const k = far / r;
  const t = Math.min(1, Math.max(0, (1.15 - k) / 0.45));
  return t * t * (3 - 2 * t) * (0.2 + 1.15 / (1 + (k / 0.4) ** 2));
}

export interface Thing {
  name: string;
  box: number;
  x: number;
  z: number;
}
const thing = (name: string, x: number, z: number): Thing => ({ name, box: SHEETS.props.names.indexOf(name), x, z });
const STANDS = ['column0', 'column1', 'column1', 'column0', 'column2', 'column2', 'column2', 'column2', 'heap0', 'tomb0', 'tomb1', 'heap0'];
export const THINGS: readonly Thing[] = [
  ...PILLARS.map(([x, z], i) => thing(STANDS[i]!, x, z)),
  ...BRAZIERS.map(([x, z]) => thing('brazier', x, z)),
  thing('pyre', 0, 0),
];
