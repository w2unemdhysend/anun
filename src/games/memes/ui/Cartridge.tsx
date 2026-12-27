import { BLUE, Cover, GREEN, INK, PAPER, RED, Stage, YELLOW } from '../../../ui/diagrams';
import { Mark, Pawn, Pic } from './setup/pieces';
import { Body, DRAWINGS } from './solids';

/** Iron out of the fire: cold and dark on top, hot where it lay in the coals. */
const STEEL = { face: '#c9c2cc', lit: '#f4eef2', dim: '#8d8492', deep: '#2b1a20', hot: '#ff7a1a', white: '#ffd36a' };

/** The six letters of the name on a field of 50 × 70, cut with a chisel: straight edges and bevelled corners. */
const LETTERS: Record<string, string> = {
  M: 'M0 70V6L6 0H15L25 22 35 0H44L50 6V70H36V32L29 47H21L14 32V70z',
  E: 'M0 6L6 0H44V15H15V27H38V42H15V55H45V64L39 70H0z',
  F: 'M0 6L6 0H44V15H15V29H38V44H15V70H0z',
  O: 'M0 12L12 0H38L50 12V58L38 70H12L0 58zM15 18V52L18 55H32L35 52V18L32 15H18z',
  R: 'M0 6L6 0H38L48 10V34L40 42 50 70H34L26 45H15V70H0zM15 15V31H30L33 28V18L30 15z',
  G: 'M0 12L12 0H46V15H19L15 19V51L19 55H34V43H25V30H49V70H12L0 58z',
};
const WIDTH: Record<string, number> = { M: 50, E: 45, F: 44, O: 50, R: 50, G: 49 };
const NAME = [...'MEMEFORGE'];
/** Where each letter stands. A hand has set them, so none is quite straight. */
const PLACES = NAME.map((l, i) => ({
  l,
  x: 11 + NAME.slice(0, i).reduce((n, c) => n + WIDTH[c]! + 7, 0) + (i > 3 ? 7 : 0),
  y: [2, -3, 3, -2, 1, -3, 3, -1, 2][i]!,
  r: [-2.5, 1.5, -1, 2, -2, 1.5, -1.5, 2, -2][i]!,
}));

/** The name of the game: four cold letters, and five that have just been in the fire. */
export const MemesLogo = () => (
  <svg class="logo mfr-logo" viewBox="0 0 502 112" role="img" aria-label="MemeForge">
    <defs>
      <linearGradient id="mfr-iron" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color={STEEL.lit} />
        <stop offset=".46" stop-color={STEEL.face} />
        <stop offset=".47" stop-color="#a79eab" />
        <stop offset="1" stop-color={STEEL.dim} />
      </linearGradient>
      <linearGradient id="mfr-hot" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffe9a8" />
        <stop offset=".46" stop-color="#ffc13c" />
        <stop offset=".47" stop-color="#ffa31f" />
        <stop offset="1" stop-color="#f04e12" />
      </linearGradient>
    </defs>
    {PLACES.map(({ l, x, y, r }, i) => {
      const hot = i > 3;
      return (
        <g key={i} class="logo-tile" style={{ '--i': i }}>
          <g transform={`translate(${x} ${18 + y}) rotate(${r} 25 35)`} fill-rule="evenodd" stroke-linejoin="round">
            <path d={LETTERS[l]} fill={STEEL.deep} stroke={STEEL.deep} stroke-width="11" transform="translate(0 8)" />
            <path d={LETTERS[l]} fill={hot ? '#8c1f08' : '#57303b'} stroke={STEEL.deep} stroke-width="9" />
            <path d={LETTERS[l]} fill={hot ? '#b8330c' : STEEL.hot} transform="translate(0 4)" />
            <path d={LETTERS[l]} fill={`url(#${hot ? 'mfr-hot' : 'mfr-iron'})`} />
            <path d={LETTERS[l]} fill="none" stroke={hot ? '#fff6d8' : '#fff'} stroke-width="1.600" opacity=".7" />
          </g>
        </g>
      );
    })}
  </svg>
);

const Anvil = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <Body of={DRAWINGS.anvil} x={x} y={y} s={s} />;
const Hammer = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <Body of={DRAWINGS.hammer} x={x} y={y} s={s} />;

/** The workshop: one anvil, one picture, nobody else. */
export const SoloArt = () => (
  <Stage>
    <Anvil x={100} y={88} s={0.98} />
    <Pic x={92} y={45} r={-3} s={1.34} of="cat" />
    <Hammer x={164} y={36} s={1.02} />
    <path d="M136 66l11 7M130 14l5 12M152 78l3-1" stroke={YELLOW.base} stroke-width="6" stroke-linecap="round" />
  </Stage>
);

/** An arm that holds something up. */
const Arm = ({ d, tone }: { d: string; tone: string }) => (
  <>
    <path d={d} fill="none" stroke={INK} stroke-width="12" stroke-linecap="round" />
    <path d={d} fill="none" stroke={tone} stroke-width="5.500" stroke-linecap="round" />
  </>
);

/** Friends around a meme. Two of them already hold up their marks. */
export const FriendsArt = () => (
  <Stage>
    <Pic x={120} y={40} r={-2} s={1.55} of="toast" />
    <Pawn x={36} y={88} s={1.08} tone={RED}>
      <Arm d="M13 14L18-20" tone={RED.base} />
    </Pawn>
    <Pawn x={204} y={88} s={1.08} tone={GREEN}>
      <Arm d="M-13 14l-5-34" tone={GREEN.base} />
    </Pawn>
    <Mark n={5} x={56} y={56} s={1.12} />
    <Mark n={4} x={184} y={56} s={1.12} />
    <Pawn x={92} y={106} s={1.02} tone={YELLOW} />
    <Pawn x={148} y={106} s={1.02} tone={BLUE} />
  </Stage>
);

/** Rays from the place where the hammer comes down. */
const RAYS = [168, 190, 211, 232, 253, 274, 296, 318, 340, 2].map((a) => {
  const at = (deg: number): string => `${(238 + Math.cos((deg * Math.PI) / 180) * 280).toFixed(1)} ${(62 + Math.sin((deg * Math.PI) / 180) * 280).toFixed(1)}`;
  return `M238 62L${at(a - 4.5)} ${at(a + 4.5)}z`;
});

/** A picture on the anvil, and the last blow. */
export const MemesArt = () => (
  <Cover>
    <path d="M0 0h300v120H0z" fill="#e6a000" />
    <path d="M300 120V0L96 120z" fill={YELLOW.base} />
    <path d={RAYS.join('')} fill={YELLOW.light} opacity=".75" />
    <Anvil x={206} y={94} s={0.96} />
    <Pic x={196} y={49} r={-5} s={1.42} of="cat" />
    <path d="M239 74l-5 9M233 24l-2-12M250 80l6 8" stroke={PAPER} stroke-width="4.500" stroke-linecap="round" />
    <Hammer x={262} y={42} s={1.02} />
  </Cover>
);
