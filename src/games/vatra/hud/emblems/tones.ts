/**
 * An emblem is a pile of layers, the lowest first. In front of the colon stands the metal, after it one path on a grid
 * of 48. With `~` and a number it is a line of that width instead of a surface.
 */
export type Tone = 'i' | 's' | 'd' | 'g' | 'b' | 'w' | 'e' | 'l' | 'c' | 'v' | 'm' | 'r';
export type Art = readonly string[];

/** From the upper left to the lower right: lit, own colour, shaded. */
export const TONES: Record<Tone, readonly [string, string, string]> = {
  /** Iron. */
  i: ['#99a0ad', '#5b626f', '#2f343e'],
  /** Steel and silver. */
  s: ['#f1f3f5', '#aab1bb', '#666e7a'],
  /** The dark inside of things. */
  d: ['#191b20', '#0f1114', '#08090b'],
  /** Old gold. */
  g: ['#f3d796', '#c1964f', '#74531f'],
  /** Bone. */
  b: ['#f6ecd2', '#d2c09a', '#8c7a56'],
  /** Wood and leather. */
  w: ['#b07a4c', '#7a4e2f', '#412716'],
  /** Embers. */
  e: ['#ffd98a', '#ff8a32', '#c2401a'],
  /** The one light. */
  l: ['#fffaf0', '#fff0cb', '#ffdf9c'],
  /** Cold: ice, water, souls. */
  c: ['#e6f5ff', '#8dbfe8', '#4474a6'],
  /** Lightning and pull. */
  v: ['#eadcff', '#a98cf0', '#5d43a8'],
  /** Green bronze and moss. */
  m: ['#bccf8c', '#6f8f58', '#34502f'],
  /** Blood and red cloth. */
  r: ['#f08a6c', '#b93e28', '#651a10'],
};
export interface Layer {
  tone: Tone;
  line: number;
  d: string;
}
export const layer = (s: string): Layer => {
  const cut = s.indexOf(':');
  const [tone, line] = s.slice(0, cut).split('~');
  return { tone: tone as Tone, line: Number(line ?? 0), d: s.slice(cut + 1) };
};
