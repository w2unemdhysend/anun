import { Cover, INK, PAPER, RED, Stage, YELLOW } from '../../../ui/diagrams';
import type { Color } from '../engine';
import { Mark, TINTS } from './emblems';

const SLATE = ['#3d4453', '#5a6375', '#1f232d'] as const;

/** Which words of the cover are already turned over, by column and row. */
const FOUND: Record<string, Color> = { '-3,2': 1, '-2,1': 0, '-1,3': 2, '0,1': 3, '1,0': 0, '1,1': 4, '2,1': 1, '3,1': 0, '3,3': 1, '4,0': 3, '4,2': 0 };
/** The board leans to the left, so of every row only the tiles that reach the picture are drawn. */
const WORDS = Array.from({ length: 54 }, (_, i) => [(i % 9) - 4, Math.floor(i / 9) - 1] as const).filter(([c, r]) => {
  const low = 4 - c * 6 + r * 30;
  return low > -32 && low < 124;
});

/** Light through a blind: the words keep their colours in the slats and drown in the dark between them. */
const SLATS = Array.from({ length: 7 }, (_, i) => `M112 ${i * 22 - 30}L304 ${i * 22 - 4}v12L112 ${i * 22 - 18}z`).join('');
/** The spy is cut out of these: black, coat, felt in half light, and the lamp from the left. */
const NOIR = { black: '#09070c', coat: '#17131d', felt: '#4d4559', lamp: '#f4e7bd', skin: '#e6cf9f' };

/** The spy who gave the game its name: half of the face in the light, the other half nobody has seen. */
export const SpyArt = () => (
  <Cover>
    <path d="M0 0h300v120H0z" fill="#0f4236" />
    <path d="M300 0v120H128z" fill="#17644f" />
    <g transform="translate(118 -4) rotate(-9) skewX(-12)">
      {WORDS.map(([col, row]) => {
        const c = FOUND[`${col},${row}`];
        const t = c === undefined ? null : TINTS[c];
        return (
          <g key={`${col},${row}`} transform={`translate(${22 + col * 38} ${12 + row * 30})`}>
            <rect y="4" width="33" height="24" rx="4" fill={t ? t.deep : SLATE[2]} />
            <rect width="33" height="24" rx="4" fill={t ? t.base : SLATE[0]} />
            <path d="M4 0h25a4 4 0 0 1 4 4v2H0V4a4 4 0 0 1 4-4z" fill={t ? t.light : SLATE[1]} opacity=".6" />
            {c === undefined ? <path d="M7 14h19" stroke={PAPER} stroke-width="3.400" opacity=".8" /> : <Mark color={c} x={16.5} y={13} s={0.66} />}
          </g>
        );
      })}
    </g>
    <path fill-rule="evenodd" d={`M0 0h300v120H0z${SLATS}`} fill="#060a10" opacity=".76" />
    <path d={SLATS} fill={NOIR.lamp} opacity=".14" />
    <g transform="translate(232 74) scale(.84)" stroke-linejoin="round">
      <path d="M-60 72C-59 42-44 31-18 26h36C44 31 59 42 60 72z" fill={NOIR.coat} stroke={NOIR.black} stroke-width="4" />
      <path d="M-56 72C-55 46-43 36-26 31-38 40-44 52-45 72z" fill={NOIR.lamp} />
      <path d="M-15 26h30l-7 46H-8z" fill="#b9ad8c" />
      <path d="M2 26h13l-7 46H2z" fill="#2b2533" />
      <path d="M-5 39L0 34l5 5-2 5 5 28H-8l5-28z" fill={RED.base} stroke={NOIR.black} stroke-width="2.500" />
      <path d="M-24-14h48V8c0 16-11 26-24 26S-24 24-24 8z" fill={NOIR.black} stroke={NOIR.black} stroke-width="4" />
      <path d="M-22 5C-15 9-8 10-2 10L4 18.500-2 20.500 0 23-2.500 25C-1 28-2 31-4 34-15 33-22 23-22 8z" fill={NOIR.skin} />
      <path d="M-13 27C-9 27-6 26-3 24.500" fill="none" stroke={NOIR.black} stroke-width="2.200" stroke-linecap="round" />
      <path d="M-19-6L-5-2-6 3h-9zM19-6L6-2 7 3h8z" fill={YELLOW.base} />
      <path d="M-28 7L-42 32-14 61-3 42C-14 34-23 23-28 7z" fill={NOIR.felt} stroke={NOIR.black} stroke-width="4" />
      <path d="M-28.500 13L-38 31-31 38.500-27 17z" fill={NOIR.lamp} />
      <path d="M28 7L42 32 14 61 3 42C14 34 23 23 28 7z" fill={NOIR.coat} stroke={NOIR.black} stroke-width="4" />
      <g transform="rotate(-6 0 -20)">
        <path d="M-30-18C-30-42-27-55-16-56c6 0 10 5 16 5s9-5 15-4c11 1 14 13 15 37z" fill={NOIR.coat} stroke={NOIR.black} stroke-width="4" />
        <path d="M-26-30C-26-44-23-52-16-52c4 0 7 2 10 3-7 4-11 9-12 21z" fill={NOIR.felt} />
        <path d="M-30-31C-14-25 14-25 30-31l1 14C14-11-14-11-31-17z" fill={YELLOW.base} />
        <path d="M6-26.500C15-27 23-28.500 30-31l1 14C23-14 15-13 6-12.600z" fill={NOIR.black} opacity=".55" />
        <path d="M-62-16C-52-25-38-23-29-20-12-14 12-14 29-20c9-3 23-5 33 4C46-1-46-1-62-16z" fill={NOIR.coat} stroke={NOIR.black} stroke-width="4" />
        <path d="M-57-16.500C-48-20.500-39-19.500-30-16-20-12.500-10-11-1-11-24-7.500-46-9-57-16.500z" fill={NOIR.lamp} />
      </g>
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
