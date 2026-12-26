import { sfx } from '../../../../audio/sfx';
import type { Rules } from '../../engine';
import { tx } from '../../state';

/** What each of them sets. Packs, own things and the door are left as the host has them. */
export const PRESETS = {
  quick: { mode: 'mix', rounds: 2, write: 60, rate: 10, swaps: 1, reveal: 'round', pace: 'auto', finale: false },
  long: { mode: 'mix', rounds: 5, write: 120, rate: 20, swaps: 3, reveal: 'each', pace: 'host', finale: true },
  topics: { mode: 'topic', rounds: 5, write: 90, rate: 15, swaps: 3, reveal: 'round', pace: 'auto', finale: true },
  calm: { mode: 'relax', rounds: 3, write: 180, rate: 30, swaps: 9, reveal: 'round', pace: 'host', finale: false },
} as const satisfies Record<string, Partial<Rules>>;
export type PresetId = keyof typeof PRESETS;

const SIGN: Record<PresetId, string> = {
  quick: 'M14 2L5 14h6l-2 9L20 10h-7l3-8z',
  long: 'M15.500 2.500A10 10 0 1 0 22 16 8.500 8.500 0 0 1 15.500 2.500z',
  topics: 'M3 4h18v13H11l-6 5v-5H3zM7 8v2.200h10V8zM7 12v2.200h6V12z',
  calm: 'M4 7h13v2h1.500a3.500 3.500 0 0 1 0 8H16a5 5 0 0 1-4 3H9a5 5 0 0 1-5-5zM17 11.300v3.400h1.500a1.700 1.700 0 0 0 0-3.400zM7 1.500h2.200V5H7zM11.500 1.500h2.200V5h-2.200z',
};

export const isOn = (rules: Rules, id: PresetId): boolean => Object.entries(PRESETS[id]).every(([key, v]) => rules[key as keyof Rules] === v);

/** One press sets a whole evening. Whatever is changed afterwards simply is another evening. */
export const Presets = ({ rules, locked, set }: { rules: Rules; locked: boolean; set(patch: Partial<Rules>): void }) => {
  const tr = tx.value.setup.presets;
  return (
    <div class="mfr-presets" role="group" aria-label={tr.name}>
      {(Object.keys(PRESETS) as PresetId[]).map((id) => {
        const on = isOn(rules, id);
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            disabled={locked}
            class={on ? 'on' : ''}
            onClick={() => {
              if (on) return;
              sfx.toggle(true);
              set(PRESETS[id]);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" fill-rule="evenodd" d={SIGN[id]} />
            </svg>
            <span>
              <b>{tr.items[id].name}</b>
              <small>{tr.items[id].text}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
};
