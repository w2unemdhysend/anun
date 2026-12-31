import assets from 'virtual:vatra-assets';
import type { Grade } from '../../items/items';
import { artOf, cellOf, SHEET, type EmblemId } from './art';
import { layer, TONES, type Layer, type Tone } from './tones';

const ITEMS = 'textures/vatra/icons/items.webp';
const painted = assets.includes(ITEMS);
const SHEET_URL = `${import.meta.env.BASE_URL}${ITEMS}`;

/** The metals of all emblems. Once on a page, before the first of them. */
export const Metals = () => (
  <svg width="0" height="0" class="ve-metals" aria-hidden="true">
    <defs>
      {Object.entries(TONES).map(([id, [lit, own, dark]]) => (
        <linearGradient key={id} id={`ve-${id}`} x1="0.1" y1="0" x2="0.75" y2="1">
          <stop offset="0" stop-color={lit} />
          <stop offset="0.45" stop-color={own} />
          <stop offset="1" stop-color={dark} />
        </linearGradient>
      ))}
      <radialGradient id="ve-glow">
        <stop offset="0" stop-color="#ffb060" stop-opacity="0.6" />
        <stop offset="0.4" stop-color="#ff8a32" stop-opacity="0.2" />
        <stop offset="1" stop-color="#ff8a32" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="ve-dusk" cx="0.5" cy="0.48" r="0.75">
        <stop offset="0.45" stop-color="#050608" stop-opacity="0" />
        <stop offset="1" stop-color="#050608" stop-opacity="0.72" />
      </radialGradient>
    </defs>
  </svg>
);

const made = new Map<EmblemId, readonly Layer[]>();
function layersOf(id: EmblemId): readonly Layer[] {
  let all = made.get(id);
  if (!all) made.set(id, (all = artOf(id).map(layer)));
  return all;
}
const Layers = ({ id }: { id: EmblemId }) => (
  <>
    {layersOf(id).map((l, i) =>
      l.line ? (
        <g key={i} fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d={l.d} stroke="#07080a" stroke-width={l.line + 1.6} />
          <path d={l.d} stroke={TONES[l.tone][1]} stroke-width={l.line} />
        </g>
      ) : (
        <path key={i} d={l.d} fill={`url(#ve-${l.tone})`} fill-rule="evenodd" stroke="#07080a" stroke-width="1.3" stroke-linejoin="round" paint-order="stroke" />
      ),
    )}
  </>
);

/** A drawn picture. Without a label it is only beside a word that says the same. */
export const Emblem = ({ id, label, class: cls = '' }: { id: EmblemId; label?: string; class?: string }) => {
  const cell = painted ? cellOf(id) : null;
  if (cell) return <i class={`ve ve-painted ${cls}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ backgroundImage: `url(${SHEET_URL})`, backgroundSize: `${SHEET.cols * 100}% ${SHEET.rows * 100}%`, backgroundPosition: `${cell.x * 100}% ${cell.y * 100}%` }} />;
  return (
    <svg class={`ve ${cls}`} viewBox="0 0 48 48" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <Layers id={id} />
    </svg>
  );
};

/** How bright each metal is when all of them are cut into one, in percent of the colour of the letters around. */
const CUT: Record<Tone, number> = { l: 100, s: 84, e: 78, b: 74, c: 64, g: 56, v: 50, i: 42, m: 38, r: 36, w: 29, d: 5 };
const tone = (t: Tone): string => `color-mix(in srgb, currentColor ${CUT[t]}%, #08090b)`;
/** The same picture in one tone, as if it were engraved: its colour is the `color` of whatever it stands in. */
export const Engraved = ({ id, label, class: cls = '' }: { id: EmblemId; label?: string; class?: string }) => (
  <svg class={`ve ve-cut ${cls}`} viewBox="0 0 48 48" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    {layersOf(id).map((l, i) =>
      l.line ? (
        <g key={i} fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d={l.d} stroke="#08090b" stroke-width={l.line + 1.6} />
          <path d={l.d} style={{ stroke: tone(l.tone) }} stroke-width={l.line} />
        </g>
      ) : (
        <path key={i} d={l.d} style={{ fill: tone(l.tone) }} fill-rule="evenodd" stroke="#08090b" stroke-width="1.3" stroke-linejoin="round" paint-order="stroke" />
      ),
    )}
  </svg>
);

/**
 * The frame says how rare a thing is by its outline, and the colour only says it again: a plain plate, one with the
 * corners cut in, one with four points, one with a burning edge. Below hang one to four notches.
 */
const FRAMES: Record<Grade, { edge: string; line: string; n: number }> = {
  iron: { edge: 'M7 1H57L63 7V57L57 63H7L1 57V7Z', line: '', n: 1 },
  silver: { edge: 'M9 1H55V9H63V55H55V63H9V55H1V9H9Z', line: 'M12.500 4.500H51.500V12.500H59.500V51.500H51.500V59.500H12.500V51.500H4.500V12.500H12.500Z', n: 2 },
  gold: { edge: 'M32 0L38 4H56L60 8V26L64 32L60 38V56L56 60H38L32 64L26 60H8L4 56V38L0 32L4 26V8L8 4H26Z', line: 'M32 4.500L37 7.500H54L56.500 10V27L60 32L56.500 37V54L54 56.500H37L32 59.500L27 56.500H10L7.500 54V37L4 32L7.500 27V10L10 7.500H27Z', n: 3 },
  ember: { edge: 'M1 1L12 5 20 1 27 5 32 0 37 5 44 1 52 5 63 1 59 12 63 20 59 27 64 32 59 37 63 44 59 52 63 63 52 59 44 63 37 59 32 64 27 59 20 63 12 59 1 63 5 52 1 44 5 37 0 32 5 27 1 20 5 12Z', line: 'M8 8H56V56H8Z', n: 4 },
};
/** An emblem in the frame of its grade. */
export const Token = ({ id, grade, label, n, class: cls = '' }: { id: EmblemId; grade: Grade; label?: string; n?: number; class?: string }) => {
  const f = FRAMES[grade];
  return (
    <span class={`ve-token ${cls}`} data-grade={grade}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path class="edge" d={f.edge} />
        {f.line && <path class="line" d={f.line} />}
        {Array.from({ length: f.n }, (_, i) => (
          <path key={i} class="notch" d={`M${32 - f.n * 3.5 + i * 7 + 1} 56H${32 - f.n * 3.5 + i * 7 + 6}L${32 - f.n * 3.5 + i * 7 + 3.500} 60.500Z`} />
        ))}
      </svg>
      <Emblem id={id} label={label} />
      {n !== undefined && n > 1 && <b>{n}</b>}
    </span>
  );
};
