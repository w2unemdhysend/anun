import type { JSX } from 'preact';
import type { PrizeId } from '../../engine';

/**
 * Five pieces of iron that somebody tells a joke to. The first one stays a cold block with sharp corners, the last one
 * is molten and laughs to tears. Drawn on a square of 48.
 */
const FACES: readonly { skin: string; body: string; rest: JSX.Element }[] = [
  {
    skin: '#9c96a8',
    body: 'M8 9h32v31H8z',
    rest: (
      <>
        <path d="M13 20.500h8M27 20.500h8" />
        <path class="fill" d="M14.500 21.500h5.500a2.750 2.750 0 0 1-5.500 0zM28 21.500h5.500a2.750 2.750 0 0 1-5.500 0z" />
        <path d="M17 32.500h14" />
      </>
    ),
  },
  {
    skin: '#d5684a',
    body: 'M12 9h25l3.500 4v23.500L37 40H11l-3.500-3.500V13z',
    rest: (
      <>
        <path d="M13 17.500l8 1.500M27.500 16.500c2-2.500 5.500-2.500 7.500-.5" />
        <path class="fill" d="M14.200 21.500h5.600a2.800 2.800 0 0 1-5.600 0z" />
        <circle class="fill" cx="31.300" cy="22.500" r="2.500" />
        <path d="M17 33.500c4-2.500 7.500-2.500 9.500-1.500s3 .5 4.500-.5" />
      </>
    ),
  },
  {
    skin: '#ff9440',
    body: 'M15 8.500h18.500c4.500 0 7.500 3 7.500 7.500v16.500c0 4.700-3 7.500-7.500 7.500H14.500C10 40 7 37 7 32.500V16c0-4.500 3.500-7.500 8-7.500z',
    rest: (
      <>
        <circle class="fill" cx="17" cy="20" r="2.700" />
        <circle class="fill" cx="31" cy="20" r="2.700" />
        <path d="M15.500 29c3.500 4.700 13.500 4.700 17 0" />
      </>
    ),
  },
  {
    skin: '#ffd04a',
    body: 'M24 7.500C35.500 7 42 13 42 23c0 6-1.500 9-1.500 12.500 0 2.200-1 3.500-2.500 3.500s-2.500-1.200-3-2.500c-3 2.500-7 3.500-11.500 3.500C12.500 40 6 34 6 24S12.500 8 24 7.500z',
    rest: (
      <>
        <path d="M12.500 20.500c1.500-3.500 6-3.500 7.500 0M28 20.500c1.500-3.500 6-3.500 7.500 0" />
        <path class="fill" d="M14 26.500h20c0 6.500-4 9.500-10 9.500s-10-3-10-9.500z" />
        <path class="tongue" d="M19.500 34.400c1-2.600 7.500-2.900 9 0-1.300.7-2.900 1-4.500 1s-3.200-.3-4.500-1z" />
      </>
    ),
  },
  {
    skin: '#fff4d2',
    body: 'M22 9.500c.500-3.500 2.500-5.500 2-8.500 4 2 5 5.500 5 8.500C38 10.500 43.500 16 43.500 25c0 5.500-1.800 8-1.800 13.500 0 2.500-1.200 4-2.700 4s-2.500-1.500-2.700-3.800C33.500 40.500 30 41.500 26 41.500c-1.500 0-1.800 4.500-4 4.500s-2.500-3.500-4-5C9.500 39 4.500 33.500 4.500 25.500 4.500 16 11 10.500 22 9.500z',
    rest: (
      <>
        <path d="M12.500 16.500l7 3.500-7 3.500M35.500 16.500l-7 3.500 7 3.500" />
        <path class="fill" d="M12.500 27h23c0 7-4.500 11-11.500 11s-11.500-4-11.500-11z" />
        <path class="tongue" d="M17.500 35.800c1.500-3.300 11-3.600 13 0-1.700 1.300-3.900 1.900-6.500 1.900s-4.800-.6-6.500-1.900z" />
        <path class="tear" d="M7.500 25.500c-3 2.500-5 5-5 7.300a3.300 3.300 0 0 0 6.600 0c0-2-.600-4.500-1.600-7.300zM40.500 25.500c3 2.500 5 5 5 7.300a3.300 3.300 0 0 1-6.600 0c0-2 .600-4.500 1.600-7.300z" />
      </>
    ),
  },
];

/** The face of a mark, 1 to 5. */
export const StepFace = ({ n }: { n: number }) => {
  const f = FACES[n - 1]!;
  return (
    <svg class="step-face" viewBox="0 0 48 48" aria-hidden="true">
      <path class="skin" d={f.body} style={{ fill: f.skin }} />
      <g>{f.rest}</g>
    </svg>
  );
};

const PRIZES: Record<PrizeId, JSX.Element> = {
  crown: (
    <>
      <path fill="#ffcf3f" d="M8 36L5 15l11 8 8-14 8 14 11-8-3 21z" />
      <path fill="#d98a12" d="M8 36h32l-1 6H9z" />
      <circle cx="24" cy="29" r="3.300" fill="#e5342b" />
    </>
  ),
  // Five drops of light, the way a die shows them.
  fives: (
    <>
      <path fill="#7a2a16" d="M10 5h28l5 5v28l-5 5H10l-5-5V10z" />
      <g fill="#fff0bd" stroke-width="2">
        <circle cx="15" cy="15" r="4.300" />
        <circle cx="33" cy="15" r="4.300" />
        <circle cx="24" cy="24" r="4.300" />
        <circle cx="15" cy="33" r="4.300" />
        <circle cx="33" cy="33" r="4.300" />
      </g>
    </>
  ),
  // One bar in two halves, one cold and one hot.
  split: (
    <>
      <path fill="#8d8798" d="M4 15h17l-4 7 5 5-4 8H4z" />
      <path fill="#ff8a1f" d="M27 13h17v20H24l4-8-5-5z" />
    </>
  ),
  // A ladle that gives away whatever is in it.
  kind: (
    <>
      <path fill="none" stroke-width="7" d="M27 14L43 5" />
      <path fill="none" stroke="#a49dae" stroke-width="3" d="M27 14L43 5" />
      <path fill="#8d8798" d="M7 13h24c0 9-3 15-12 15S7 22 7 13z" />
      <path fill="#ffb12f" d="M9.500 13h19c-.300 2.600-1 4.800-2.200 6.500H11.700C10.500 17.800 9.800 15.600 9.500 13z" stroke="none" />
      <path fill="#ffd34f" d="M10 30c3 4 4.500 6.500 4.500 9a4.500 4.500 0 0 1-9 0c0-2.500 1.500-5 4.500-9zM24 33c2 3 3 4.500 3 6.500a3 3 0 0 1-6 0c0-2 1-3.500 3-6.500z" />
    </>
  ),
  strict: (
    <>
      <path fill="#a8693a" d="M20.500 20h7v25h-7z" />
      <path fill="#a49dae" d="M7 6h27l8 5v5l-8 4H7z" />
      <path fill="#cfc9d6" d="M9 8.500h24l3 2H9z" stroke="none" />
    </>
  ),
};

export const PrizeSign = ({ id }: { id: PrizeId }) => (
  <svg class="prize-sign" viewBox="0 0 48 48" aria-hidden="true" stroke="#21090e" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round">
    {PRIZES[id]}
  </svg>
);

/** On to the next one, for everybody. */
export const SkipSign = () => (
  <svg class="icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M3 4.500l8 7.500-8 7.500zM11 4.500l8 7.500-8 7.500zM19 4.500h2.500v15H19z" />
  </svg>
);
