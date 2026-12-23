import { BLUE, Cover, GREEN, INK, PAPER, RED, YELLOW } from '../ui/diagrams';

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

/** A grid of secrets and somebody who has seen the key. */
export const SpiesArt = () => (
  <Cover>
    <path d="M0 0h300v120H0z" fill={GREEN.dark} />
    <path d="M300 0v120L150 0z" fill={GREEN.base} />
    <g transform="translate(62 -26) skewX(-14)">
      {[2, 0, 1, 2, 1, 2, 2, 0, 0, 3, 2, 1].map((kind, i) => (
        <g key={i} transform={`translate(${44 + (i % 4) * 37} ${20 + Math.floor(i / 4) * 27})`}>
          <path d="M0 4h32v22H0z" fill={INK} opacity=".5" />
          <path d="M0 0h32v22H0z" fill={[RED.base, BLUE.base, PAPER, INK][kind]} />
          <path d="M5 14h22v4H5z" fill={kind === 2 ? '#d9c7ac' : PAPER} opacity={kind === 2 ? 1 : 0.5} />
        </g>
      ))}
    </g>
    <g transform="translate(246 76) scale(.86)">
      <path d="M-46 60c2-30 20-40 46-40s44 10 46 40z" fill={INK} />
      <path d="M-14 22L0 40l14-18z" fill={PAPER} />
      <path d="M-4 28h8l3 26H-7z" fill={RED.base} />
      <path d="M-25-14h50v20c0 14-10 22-25 22s-25-8-25-22z" fill="#e8b58d" />
      <path d="M-25-14h50v17h-50z" fill={INK} />
      <path d="M-19-8L-5-5v6h-10zM19-8L5-5v6h10z" fill={YELLOW.light} />
      <path d="M-52-17c12-8 26-6 26-6l5-25c2-8 14-4 21-4s19-4 21 4l5 25s14-2 26 6c-16 9-88 9-104 0z" fill="#3a1420" />
      <path d="M-27-24c14 6 40 6 54 0l-2-9c-14 5-36 5-50 0z" fill={YELLOW.base} />
    </g>
  </Cover>
);
