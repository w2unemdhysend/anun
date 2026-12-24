import { winter } from '../app/season';
import * as perf from '../app/perf';
import { calm, settings } from '../app/settings';

const FLAKES = 28;
/** The same flakes every time: spread evenly, but not in rows. */
const flakes = Array.from({ length: FLAKES }, (_, i) => {
  const r = (k: number): number => (Math.sin((i + 1) * k) * 43758.5453) % 1;
  const [a, b, c, d] = [12.9898, 78.233, 37.719, 4.581].map((k) => Math.abs(r(k))) as [number, number, number, number];
  // Near flakes are large, fast and few.
  const near = a ** 2;
  return { star: i % 3 === 0, style: { '--x': `${((i * 61.8) % 100).toFixed(1)}%`, '--s': `${(4 + near * 13 + (i % 3 ? 0 : 6)).toFixed(1)}px`, '--t': `${(19 - near * 9).toFixed(1)}s`, '--at': `${(-b * 19).toFixed(1)}s`, '--drift': `${(c * 9 - 4.5).toFixed(1)}vw`, '--a': (0.35 + 0.5 * d).toFixed(2) } };
});

/** Winter holidays on the shelf and in the menus. It never falls over a game. */
export const Snow = () => {
  const { ambience } = perf.plan.value;
  if (!settings.value.festive || ambience === 'off' || !winter()) return null;
  const n = ambience === 'full' && !calm.value ? FLAKES : FLAKES / 2;
  return (
    <div class="snow" aria-hidden="true">
      {flakes.slice(0, n).map((f, i) => (
        <i key={i} class={f.star ? 'star' : ''} style={f.style} />
      ))}
    </div>
  );
};
