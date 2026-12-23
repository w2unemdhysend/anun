import { useEffect, useState } from 'preact/hooks';
import { calm, lang } from '../../../app/settings';
import type { Color } from '../engine';
import { tx } from '../state';
import { PACKS } from '../words';
import { Emblem } from './emblems';
import { fit } from './fit';

const KEY: Color[] = [0, 3, 1, 0, 1, 1, 0, 3, 3, 0, 4, 1, 0, 1, 3, 0];
const ORDER = [3, 8, 4, 6, 11, 1, 12, 2, 15, 5];

/** Plays a match against itself, very slowly. */
export const ShowBoard = () => {
  const [turn, setTurn] = useState(4);
  useEffect(() => {
    if (calm.value) return;
    const id = setInterval(() => !document.hidden && setTurn((n) => (n + 1) % (ORDER.length + 3)), 1900);
    return () => clearInterval(id);
  }, [calm.value]);
  const words = PACKS[lang.value].classic;
  const open = new Set(ORDER.slice(0, turn));
  return (
    <div class="table-window spy-show" aria-hidden="true">
      <div class="spy-board s4">
        {KEY.map((c, i) => {
          const word = words[(i * 17 + 5) % words.length]!;
          return (
            <span key={i} class={`tile ${open.has(i) ? 'open' : ''}`} style={fit(word).style}>
              <span class="tile-in">
                <span class="tile-front">
                  <b>{word}</b>
                </span>
                {open.has(i) && (
                  <span class={`tile-back c${c}`}>
                    <Emblem color={c} />
                    <b>{word}</b>
                  </span>
                )}
              </span>
            </span>
          );
        })}
      </div>
      <p>{tx.value.tagline}</p>
    </div>
  );
};
