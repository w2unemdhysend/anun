import { useEffect, useRef } from 'preact/hooks';
import { paintCard } from '../scene/cardArt';
import { fontsReady } from '../scene/cardInk';
import { SUITS, type BackId, type SkinId } from '../scene/palette';
import { Portrait } from './portraits';

/* ------------------------------------------------------------ wordmark: four letters, four suits */

const LETTERS = {
  A: 'M0 100L33 0H67L100 100H71L65 82H35L29 100ZM42 60H58L50 30Z',
  D: 'M0 0H50C81 0 100 19 100 50C100 81 81 100 50 100H0ZM29 24V76H49C64 76 71 67 71 50C71 33 64 24 49 24Z',
  N: 'M0 100V0H30L72 52V0H100V100H70L28 48V100Z',
  U: 'M0 0H29V55C29 70 36 76 50 76C64 76 71 70 71 55V0H100V58C100 88 80 100 50 100C20 100 0 88 0 58Z',
};
const MARK = [
  { d: LETTERS.A, suit: 0, turn: -7, y: 6 },
  { d: LETTERS.D, suit: 3, turn: 4, y: -3 },
  { d: LETTERS.U, suit: 2, turn: -3, y: 4 },
  { d: LETTERS.N, suit: 1, turn: 6, y: -4 },
];

export const Logo = ({ small = false }: { small?: boolean }) => (
  <svg class={`logo${small ? ' small' : ''}`} viewBox="-14 -34 600 206" role="img" aria-label="ADUN.io">
    {MARK.map((m, i) => (
      <g key={i} class="logo-tile" style={{ '--i': i }}>
        <g transform={`translate(${i * 121 + 58} ${70 + m.y}) rotate(${m.turn})`}>
          <rect x="-58" y="-78" width="116" height="168" rx="17" fill="#1a060b" opacity=".45" />
          <rect x="-58" y="-86" width="116" height="168" rx="17" fill={SUITS[m.suit]!.deep} />
          <rect x="-58" y="-92" width="116" height="168" rx="17" fill="#fffaf0" />
          <rect x="-50" y="-84" width="100" height="152" rx="11" fill={SUITS[m.suit]!.base} />
          <path d="M-50 -73a11 11 0 0 1 11-11h78a11 11 0 0 1 11 11L-50 30z" fill={SUITS[m.suit]!.light} opacity=".5" />
          <g transform="translate(-37 -47) scale(.74 .78)">
            <path d={m.d} transform="translate(6 9)" fill={SUITS[m.suit]!.deep} fill-rule="evenodd" />
            <path d={m.d} fill="#fffaf0" fill-rule="evenodd" />
          </g>
        </g>
      </g>
    ))}
    <g transform="translate(487 78)">
      <rect x="0" y="30" width="22" height="22" fill="var(--logo-shade)" transform="translate(3 5)" />
      <rect x="0" y="30" width="22" height="22" fill="var(--logo-dot)" />
      <g fill="var(--logo-shade)" transform="translate(3 5)">
        <path d="M34 8h17v44H34zM34 -12h17v13H34zM74 5c17 0 25 9 25 24s-8 24-25 24-25-9-25-24 8-24 25-24z" transform="translate(0 0)" />
      </g>
      <path d="M34 8h17v44H34zM34 -12h17v13H34z" fill="var(--logo-word)" />
      <path d="M81 5c17 0 26 9 26 24s-9 24-26 24-26-9-26-24S64 5 81 5zm0 14c-6 0-9 4-9 10s3 10 9 10 9-4 9-10-3-10-9-10z" fill="var(--logo-word)" fill-rule="evenodd" />
    </g>
  </svg>
);

/* ------------------------------------------------------------ emblems */

const EMBLEM_TONES: [string, string, string][] = [
  ['#e5232b', '#55060f', '#ffd9b8'],
  ['#1a66ee', '#071f63', '#c9ecff'],
  ['#1fa53a', '#063814', '#d7ffd9'],
  ['#fccb12', '#5e3d00', '#fff3c4'],
  ['#e8455a', '#3d1240', '#ffd0c2'],
  ['#0fa3b1', '#06363d', '#d4fff6'],
  ['#ff7a3d', '#571407', '#ffe9cf'],
  ['#3f4d8f', '#12163a', '#ffe15a'],
  ['#8a9a1f', '#2c3206', '#f8ffcf'],
  ['#b3231f', '#2a0709', '#ffb14a'],
  ['#0d6f8f', '#052636', '#ff9b7a'],
  ['#d98a1e', '#3a1b04', '#fffaf0'],
];

const EMBLEMS = [
  <path d="M50 14L86 80H14zM50 42L36 68h28z" fill-rule="evenodd" />,
  <path d="M50 12a38 38 0 1 0 0 76 38 38 0 0 0 0-76zm0 16a22 22 0 0 1 22 22H28a22 22 0 0 1 22-22z" fill-rule="evenodd" />,
  <path d="M14 14h33v33H14zM53 53h33v33H53zM53 14h33L53 47zM47 53v33H14z" />,
  <path d="M50 8l11 27 29-9-15 26 21 21-30 1-3 24-13-22-13 22-3-24-30-1 21-21L10 26l29 9z" />,
  <path d="M12 58c13-24 25-24 38 0s25 24 38 0v28H12zM12 28c13-20 25-20 38 0s25 20 38 0v16c-13 20-25 20-38 0s-25-20-38 0z" />,
  <path d="M50 10l35 20v40L50 90 15 70V30zM50 30L33 40v20l17 10 17-10V40z" fill-rule="evenodd" />,
  <path d="M58 8L22 56h22l-6 36 40-52H54z" />,
  <path d="M64 12a40 40 0 1 0 24 58A34 34 0 0 1 64 12zM72 28l4 9 9 1-7 6 2 10-8-5-8 5 2-10-7-6 9-1z" />,
  <path d="M50 90C16 78 14 40 20 14c22 4 30 18 30 34 0-16 8-30 30-34 6 26 4 64-30 76z" />,
  <path d="M50 8c4 18 26 26 26 50a26 26 0 0 1-52 0c0-12 8-16 10-28 8 6 8 12 8 18 8-10 10-24 8-40z" />,
  <path d="M10 50C26 20 74 20 90 50 74 80 26 80 10 50zm40-17a17 17 0 1 0 0 34 17 17 0 0 0 0-34zm0 10l7 7-7 7-7-7z" fill-rule="evenodd" />,
  <path d="M20 86V38L8 26l20-10 12 12h20l12-12 20 10-12 12v48H62V66H38v20zM34 44v10h10V44zM56 44v10h10V44z" fill-rule="evenodd" />,
];

export const Emblem = ({ n }: { n: number }) => {
  const [mid, deep, light] = EMBLEM_TONES[n % EMBLEM_TONES.length]!;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill={mid} />
      <path d="M0 100L100 0v100z" fill={deep} opacity=".55" />
      <g transform="translate(13 15) scale(.76)" fill={deep}>
        {EMBLEMS[n % EMBLEMS.length]}
      </g>
      <g transform="translate(12 11) scale(.76)" fill={light}>
        {EMBLEMS[n % EMBLEMS.length]}
      </g>
    </svg>
  );
};

/** Character ("p4"), emblem ("e4"), an image data URL, or "img" with the picture supplied separately. */
export const Avatar = ({ avatar, picture }: { avatar: string; picture?: string | undefined }) => {
  const src = avatar.startsWith('data:') ? avatar : avatar === 'img' ? picture : undefined;
  const n = Number(avatar.slice(1)) || 0;
  return <span class="avatar">{src ? <img src={src} alt="" draggable={false} /> : avatar[0] === 'e' ? <Emblem n={n} /> : <Portrait n={n} />}</span>;
};

/* ------------------------------------------------------------ real card artwork on a small canvas */

/** With `cover` it is a back somebody has made, as a data URL. */
export const CardThumb = (p: { width: number; face?: number; skin?: SkinId; symbols?: boolean; back?: BackId; cover?: string | null | undefined }) => {
  if (p.cover) return <img class="card-thumb made" src={p.cover} alt="" draggable={false} style={{ width: `${p.width}px`, height: `${p.width * 1.5}px`, '--w': `${p.width}px` }} />;
  return <PaintedCard {...p} />;
};

const PaintedCard = (p: { width: number; face?: number; skin?: SkinId; symbols?: boolean; back?: BackId }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    void fontsReady().then(() => {
      if (!live || !ref.current) return;
      paintCard(ref.current, p.back ? { back: p.back } : { face: p.face ?? 0, skin: p.skin ?? 'prism', symbols: !!p.symbols }, p.width);
    });
    return () => {
      live = false;
    };
  }, [p.width, p.face, p.skin, p.symbols, p.back]);
  return <canvas ref={ref} class="card-thumb" style={{ width: `${p.width}px`, height: `${p.width * 1.5}px` }} aria-hidden="true" />;
};
