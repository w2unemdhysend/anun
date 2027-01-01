import { colorOf, DRAW2, rankOf, REVERSE, SKIP, WILD } from '../engine';

/** Tiny card for score tables. */
export const MiniCard = ({ id }: { id: number }) => {
  const c = colorOf(id);
  const r = rankOf(id);
  return (
    <i class={`mini ${c === null ? 'wild' : `s${c}`}`}>
      {r < SKIP ? (
        r
      ) : r === DRAW2 ? (
        '+2'
      ) : r === SKIP ? (
        <svg viewBox="0 0 12 12">
          <circle cx="6" cy="6" r="4.3" />
          <path d="M3 9l6-6" />
        </svg>
      ) : r === REVERSE ? (
        <svg viewBox="0 0 12 12">
          <path d="M2 4.500h7M6.5 2L9 4.500M10 7.500H3M5.5 10L3 7.5" />
        </svg>
      ) : r === WILD ? (
        ''
      ) : (
        '+4'
      )}
    </i>
  );
};
