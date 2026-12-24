import { shown } from '../app/profile';
import { t } from '../app/settings';
import { live } from '../app/live';
import { SPREADS, type SpreadId } from '../scene/piles';
import { choose, ThemeArt } from './Look';

/** Where the deck lies on the little table, and how it is turned. */
const DECK: { readonly [S in SpreadId]: readonly [x: number, y: number, turn: number] | null } = {
  pair: [68, 50, -28],
  mirror: [92, 50, 28],
  left: [38, 52, -10],
  right: [122, 52, 10],
  farLeft: [46, 27, -24],
  farRight: [114, 27, 24],
  bare: null,
};
const HEAP: { readonly [S in SpreadId]?: number } = { pair: 91, mirror: 69 };

const card = 'M-6-9h12a2 2 0 0 1 2 2V7a2 2 0 0 1-2 2H-6a2 2 0 0 1-2-2V-7a2 2 0 0 1 2-2z';
/** Three small hands around the table and the player's own in front, so that the sides are clear at a glance. */
const HANDS = [
  [80, 11, 0],
  [15, 38, -74],
  [145, 38, 74],
] as const;

/** The table of the chosen arena from above, with the piles where this choice puts them. */
const SpreadArt = ({ id }: { id: SpreadId }) => {
  const deck = DECK[id];
  const x = HEAP[id] ?? 80;
  return (
    <span class="spread-art">
      <ThemeArt id={shown.value.theme} card={false} />
      <svg viewBox="0 0 160 96" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        <g fill="#fffaf0" stroke="#1c1210" stroke-width="1.2" opacity=".72">
          {HANDS.map(([hx, hy, turn]) => (
            <g key={hx} transform={`translate(${hx} ${hy}) rotate(${turn}) scale(.62)`}>
              {[-9, 0, 9].map((k) => (
                <path key={k} d={card} transform={`translate(${k} ${Math.abs(k) * 0.16}) rotate(${k * 1.3})`} />
              ))}
            </g>
          ))}
          <g transform="translate(80 90) scale(1.05)">
            {[-24, -12, 0, 12, 24].map((k) => (
              <path key={k} d={card} transform={`translate(${k} ${k * k * 0.008}) rotate(${k * 0.5})`} />
            ))}
          </g>
        </g>
        <g stroke="#1c1210" stroke-width="1.2">
          <g transform={`translate(${x} 50)`}>
            <path d={card} fill="#2f80ed" transform="translate(-2 1) rotate(-22)" />
            <path d={card} fill="#f5b51b" transform="translate(2 1) rotate(15)" />
            <path d={card} fill="#e8352c" transform="rotate(-5)" />
            <ellipse cx="0" cy="0" rx="4" ry="6" fill="#fffaf0" stroke="none" transform="rotate(20)" />
          </g>
          {deck && (
            <g transform={`translate(${deck[0]} ${deck[1]}) rotate(${deck[2]})`}>
              <path d={card} fill="#fffaf0" transform="translate(0 4)" />
              <path d={card} fill="#fffaf0" transform="translate(0 2)" />
              <path d={card} fill="#5a1d12" />
              <path d="M0-5 4 0 0 5-4 0z" fill="#ffb03a" stroke="none" />
            </g>
          )}
        </g>
      </svg>
    </span>
  );
};

/** Which way the table is laid. A press shows it at once: one card is played and another one drawn. */
export const Spreads = () => {
  const tr = t.value.design;
  const on = shown.value.piles;
  return (
    <>
      <p>{tr.pilesHint}</p>
      <div class="look-row spreads" role="radiogroup" aria-label={tr.layers.piles}>
        {SPREADS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on === id}
            class={`swatch ${on === id ? 'on' : ''}`}
            onClick={() => {
              choose('piles', id);
              void live.demo?.showPiles();
            }}
          >
            <SpreadArt id={id} />
            <span>{tr.piles[id]}</span>
            <small>{tr.pilesText[id]}</small>
          </button>
        ))}
      </div>
    </>
  );
};
