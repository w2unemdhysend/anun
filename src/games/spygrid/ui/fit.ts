import { signal } from '@preact/signals';

/** Must match the type on the tiles in spygrid.css. */
const FACE = '800 100px "Rubik Variable", Rubik, sans-serif';
const TRACKING = 0.01;

/** Words wider than this are set condensed where the tiles are narrow. */
const LONG = 5.2;

export interface Fit {
  style: { '--ems': string; '--lines': number };
  long: boolean;
}

let pen: CanvasRenderingContext2D | null = null;
const known = new Map<string, Fit>();
/** The typeface arrives in parts, Cyrillic apart from Latin. Whoever drew words before a part came draws them again. */
const parts = signal(0);
document.fonts.addEventListener('loadingdone', () => parts.value++);

/**
 * How wide a word is, in units of its own type size. A tile then takes the largest type at which the whole word fits.
 * Phrases of the friends' own may break once, wherever that leaves the shorter lines.
 */
export function fit(word: string): Fit {
  void parts.value;
  const old = known.get(word);
  if (old) return old;
  const text = word.toUpperCase();
  const loaded = document.fonts.check(FACE, text);
  pen ??= document.createElement('canvas').getContext('2d');
  if (pen) pen.font = FACE;
  const width = (s: string): number => (pen && loaded ? pen.measureText(s).width / 100 : s.length * 0.74) + s.length * TRACKING;
  const bits = text.split(' ');
  let ems = width(text);
  let lines = 1;
  for (let i = 1; i < bits.length; i++) {
    const broken = Math.max(width(bits.slice(0, i).join(' ')), width(bits.slice(i).join(' ')));
    if (broken < ems) [ems, lines] = [broken, 2];
  }
  const out = { style: { '--ems': ems.toFixed(3), '--lines': lines }, long: lines === 1 && ems > LONG };
  if (loaded) known.set(word, out);
  return out;
}
