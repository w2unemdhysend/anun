import { BLUE, Cover, INK, PAPER, RED } from '../ui/diagrams';

/** Covers of games that are on the shelf to be voted for but have no rules yet. */

/** The word everybody wants to say, stuck on somebody's tongue. */
export const WordsArt = () => (
  <Cover>
    <path d="M0 0h300v120H0z" fill={BLUE.base} />
    <path d="M0 0h300L0 92z" fill={BLUE.light} opacity=".4" />
    <g fill={PAPER} opacity=".3">
      <path d="M98 8h46v22h-26l-9 9v-9h-11zM150 34h26v14h-15l-6 6v-6h-5z" />
    </g>
    <g transform="translate(81 31) scale(.74)">
      <path d="M124 6C160-12 250-12 288 6c8 40-20 84-82 84S116 48 124 6z" fill={INK} />
      <path d="M136 2h140l-5 19h-20l-3-5-3 5h-23l-3-5-3 5h-23l-3-5-3 5h-22l-3-5-3 5h-19z" fill={PAPER} />
      <path d="M162 58c18-16 74-16 92 0 6 26 2 62-46 62s-54-36-46-62z" fill={RED.dark} />
      <path d="M166 54c18-15 66-15 84 0 7 25 0 60-42 60s-50-35-42-60z" fill={RED.base} />
      <path d="M172 58c10-8 24-11 36-11v18z" fill={RED.light} opacity=".6" />
      <g transform="translate(208 75) rotate(-7)">
        <path d="M-39-15h78v34h-78z" fill={INK} />
        <path d="M-39-19h78v34h-78z" fill={PAPER} />
        <path d="M-30-9h16v13h-16zM-9-9H4v13H-9zM9-9h21v13H9z" fill={INK} />
      </g>
    </g>
  </Cover>
);
