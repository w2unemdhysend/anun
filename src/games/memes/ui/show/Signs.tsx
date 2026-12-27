import type { JSX } from 'preact';
import type { PrizeId } from '../../engine';
import { Body, DRAWINGS, SIDES, STEP_SIDE, stepOf } from '../solids';

/**
 * Five pieces of iron that somebody tells a joke to. The first one stays a cold block with sharp corners, the last one
 * is molten and laughs to tears. Drawn on a square of 48.
 */
const FACES: readonly JSX.Element[] = [
    <>
      <path d="M13 20.500h8M27 20.500h8" />
      <path class="fill" d="M14.500 21.500h5.500a2.750 2.750 0 0 1-5.500 0zM28 21.500h5.500a2.750 2.750 0 0 1-5.500 0z" />
      <path d="M17 32.500h14" />
    </>,
    <>
      <path d="M13 17.500l8 1.500M27.500 16.500c2-2.500 5.500-2.500 7.500-.5" />
      <path class="fill" d="M14.200 21.500h5.600a2.800 2.800 0 0 1-5.600 0z" />
      <circle class="fill" cx="31.300" cy="22.500" r="2.500" />
      <path d="M17 33.500c4-2.500 7.500-2.500 9.500-1.500s3 .5 4.500-.5" />
    </>,
    <>
      <circle class="fill" cx="17" cy="20" r="2.700" />
      <circle class="fill" cx="31" cy="20" r="2.700" />
      <path d="M15.500 29c3.500 4.700 13.500 4.700 17 0" />
    </>,
    <>
      <path d="M12.500 20.500c1.500-3.500 6-3.500 7.500 0M28 20.500c1.500-3.500 6-3.500 7.500 0" />
      <path class="fill" d="M14 26.500h20c0 6.500-4 9.500-10 9.500s-10-3-10-9.500z" />
      <path class="tongue" d="M19.500 34.400c1-2.600 7.500-2.900 9 0-1.300.7-2.900 1-4.500 1s-3.200-.3-4.500-1z" />
    </>,
    <>
      <path d="M12.500 16.500l7 3.500-7 3.500M35.500 16.500l-7 3.500 7 3.500" />
      <path class="fill" d="M12.500 27h23c0 7-4.500 11-11.500 11s-11.500-4-11.500-11z" />
      <path class="tongue" d="M17.500 35.800c1.500-3.300 11-3.600 13 0-1.700 1.300-3.900 1.900-6.500 1.900s-4.800-.6-6.500-1.900z" />
      <path class="tear" d="M7.500 25.500c-3 2.500-5 5-5 7.300a3.300 3.300 0 0 0 6.600 0c0-2-.600-4.500-1.600-7.300zM40.500 25.500c3 2.500 5 5 5 7.300a3.300 3.300 0 0 1-6.600 0c0-2 .600-4.500 1.600-7.300z" />
    </>,
];

/** The face of a mark, 1 to 5. */
export const StepFace = ({ n }: { n: number }) => (
  <svg class="step-face" viewBox="0 0 48 48" aria-hidden="true">
    <Body of={stepOf(n)} />
    <g transform={STEP_SIDE}>{FACES[n - 1]}</g>
  </svg>
);

/** A dot on a side of the die. */
const Pip = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="3.300" fill="#fff0bd" stroke="none" />;
const PRIZES: Record<PrizeId, JSX.Element> = {
  crown: <Body of={DRAWINGS.crown} x={24} y={36} s={1.02} />,
  fives: (
    <g transform="translate(24 25)">
      <Body of={DRAWINGS.die} />
      <g transform={SIDES.front}>
        {[[-7.5, -7.5], [7.5, -7.5], [0, 0], [-7.5, 7.5], [7.5, 7.5]].map(([x, y]) => (
          <Pip key={`${x}${y}`} x={x!} y={y!} />
        ))}
      </g>
      <g transform={SIDES.right}>
        <Pip x={-7} y={7} />
        <Pip x={7} y={-7} />
      </g>
      <g transform={SIDES.top}>
        <Pip x={0} y={0} />
      </g>
    </g>
  ),
  // One bar in two halves, one cold and one hot.
  split: <Body of={DRAWINGS.split} x={24} y={25} s={0.88} />,
  // A ladle that gives away whatever is in it.
  kind: <Body of={DRAWINGS.ladle} x={21} y={24} s={0.86} />,
  strict: <Body of={DRAWINGS.upright} x={24} y={11} s={0.52} />,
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
