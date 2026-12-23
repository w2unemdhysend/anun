import { useEffect, useState } from 'preact/hooks';
import { calm, lang } from '../../../app/settings';
import { Cover, INK, PAPER, Stage, YELLOW } from '../../../ui/diagrams';
import type { Color } from '../engine';
import { tx } from '../state';
import { PACKS } from '../words';
import { Emblem, Mark, TINTS } from './emblems';
import { fit } from './fit';

const SLATE = ['#3d4453', '#5a6375', '#1f232d'] as const;

/** One word throws its line across the board and hits three tiles at once. */
export const SpyArt = () => (
  <Cover>
    <path d="M0 0h300v120H0z" fill="#0d2a26" />
    <path d="M300 0v120H128z" fill="#12463c" />
    <g transform="translate(118 -4) rotate(-9) skewX(-12)">
      {Array.from({ length: 20 }, (_, i) => {
        const c = ({ 1: 0, 4: 3, 7: 1, 8: 0, 11: 4, 13: 2, 14: 0, 18: 1 } as Record<number, Color>)[i];
        const t = c === undefined ? null : TINTS[c];
        return (
          <g key={i} transform={`translate(${22 + (i % 5) * 38} ${12 + Math.floor(i / 5) * 30})`}>
            <rect y="4" width="33" height="24" rx="4" fill={t ? t.deep : SLATE[2]} />
            <rect width="33" height="24" rx="4" fill={t ? t.base : SLATE[0]} />
            <path d="M4 0h25a4 4 0 0 1 4 4v2H0V4a4 4 0 0 1 4-4z" fill={t ? t.light : SLATE[1]} opacity=".6" />
            {c === undefined ? <path d="M7 14h19" stroke={PAPER} stroke-width="3.400" opacity=".8" /> : <Mark color={c} x={16.5} y={13} s={0.66} />}
          </g>
        );
      })}
      <path d="M-4 104L76 24 148 57 190 118" fill="none" stroke={INK} stroke-width="9" stroke-linejoin="round" opacity=".5" transform="translate(0 4)" />
      <path d="M-4 104L76 24 148 57 190 118" fill="none" stroke={YELLOW.base} stroke-width="5" stroke-linejoin="round" />
      {[[76, 24], [148, 57]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="7" fill={YELLOW.base} stroke={INK} stroke-width="3" />
      ))}
    </g>
  </Cover>
);

/** The name on seven tiles, three of them turned over. */
export const SpyLogo = () => {
  const over: Record<number, Color> = { 1: 0, 3: 1, 6: 2 };
  return (
    <svg class="logo spy-logo" viewBox="0 0 470 118" role="img" aria-label="SpyGrid">
      {[...'SPYGRID'].map((l, i) => {
        const c = over[i];
        const [base, light, deep] = c === undefined ? SLATE : [TINTS[c].base, TINTS[c].light, TINTS[c].deep];
        return (
          <g key={i} class="logo-tile" style={{ '--i': i }}>
            <g transform={`translate(${36 + i * 66.500} ${58 + [2, -4, 3, -2, 4, -3, 2][i]!}) rotate(${[-4, 3, -2, 4, -3, 3, -4][i]})`}>
              <rect x="-31" y="-34" width="62" height="78" rx="9" fill="#1a060b" opacity=".5" />
              <rect x="-31" y="-38" width="62" height="78" rx="9" fill={deep} />
              <rect x="-31" y="-44" width="62" height="78" rx="9" fill={base} />
              <path d="M-22-44h44a9 9 0 0 1 9 9L-31 8v-43a9 9 0 0 1 9-9z" fill={light} opacity=".4" />
              <text class="dg-num" y="13" font-size="50" text-anchor="middle" fill={PAPER}>
                {l}
              </text>
              {c !== undefined && <Mark color={c} x={22} y={26} s={0.42} />}
            </g>
          </g>
        );
      })}
    </svg>
  );
};

const Tile = ({ x, y, r = 0, c }: { x: number; y: number; r?: number; c?: Color }) => {
  const [base, light, deep] = c === undefined ? SLATE : [TINTS[c].base, TINTS[c].light, TINTS[c].deep];
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect x="-28" y="-15" width="56" height="38" rx="5" fill={deep} />
      <rect x="-28" y="-20" width="56" height="38" rx="5" fill={base} />
      <path d="M-23-20h46a5 5 0 0 1 5 5v3h-56v-3a5 5 0 0 1 5-5z" fill={light} opacity=".6" />
      {c === undefined ? <path d="M-16 1h32" stroke={PAPER} stroke-width="5" opacity=".85" /> : <Mark color={c} x={0} y={0} s={1} />}
    </g>
  );
};
export const SoloArt = () => (
  <Stage>
    <g transform="translate(74 56)">
      <path d="M0-42v-8" stroke={INK} stroke-width="6" />
      <circle cy="-52" r="6.500" fill={YELLOW.base} stroke={INK} stroke-width="4" />
      <path d="M-40-38h80v56h-80z" fill={PAPER} stroke={INK} stroke-width="5" />
      <path d="M-29-28h58V2h-58z" fill={INK} />
      <path d="M-19-19h12v12h-12zM7-19h12v12H7z" fill={YELLOW.light} />
      <path d="M-50-20v22M50-20v22" stroke={INK} stroke-width="7" />
    </g>
    <path d="M110 40h22l-3-13 26 19-26 19 3-13h-22z" fill={YELLOW.base} stroke={INK} stroke-width="4" stroke-linejoin="round" />
    <Tile x={190} y={36} r={5} />
    <Tile x={176} y={88} r={-6} c={0} />
  </Stage>
);
/** Two teams of different sizes over one board. */
export const FriendsArt = () => (
  <Stage>
    <Tile x={92} y={66} r={-5} c={0} />
    <Tile x={150} y={62} r={4} />
    <Tile x={122} y={104} r={-1} c={1} />
    {[[30, 34, 0], [40, 86, 0], [74, 24, 0], [196, 30, 1], [212, 84, 1]].map(([x, y, c]) => (
      <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
        <path d="M-17 20c0-13 6-17 17-17s17 4 17 17z" fill={TINTS[c as Color].base} stroke={INK} stroke-width="4" stroke-linejoin="round" />
        <circle cy="-8" r="10.500" fill={PAPER} stroke={INK} stroke-width="4" />
      </g>
    ))}
    <path d="M196 5l-9 3-2-8 6 3 5-5 5 5 6-3-2 8z" fill={YELLOW.base} stroke={INK} stroke-width="2.500" stroke-linejoin="round" transform="translate(0 4)" />
    <path d="M30 9l-9 3-2-8 6 3 5-5 5 5 6-3-2 8z" fill={YELLOW.base} stroke={INK} stroke-width="2.500" stroke-linejoin="round" transform="translate(0 4)" />
  </Stage>
);

/* ------------------------------------------------------------ the board next to the menu */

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
