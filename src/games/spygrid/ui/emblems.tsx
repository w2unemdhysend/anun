import type { JSX } from 'preact';
import type { Color } from '../engine';

export interface Tint {
  base: string;
  light: string;
  deep: string;
}
/** Deep enough for white words, and far apart in brightness as well as in hue. */
export const TINTS: Record<Color, Tint> = {
  0: { base: '#d93a2b', light: '#ff8d75', deep: '#8d1710' },
  1: { base: '#2b5fe8', light: '#86adff', deep: '#122f8c' },
  2: { base: '#0b8560', light: '#5fe0b1', deep: '#04472f' },
  3: { base: '#857158', light: '#cdb999', deep: '#55452f' },
  4: { base: '#1b151d', light: '#6b5a72', deep: '#000' },
};

/** Every colour has a shape of its own, so nobody needs to tell red from green. */
const SHAPES: Record<Color, JSX.Element> = {
  0: <path d="M12 2.500L22.500 21h-21z" />,
  1: <path fill-rule="evenodd" d="M12 1.500a10.500 10.500 0 1 1 0 21 10.500 10.500 0 0 1 0-21zm0 5.700a4.800 4.800 0 1 0 0 9.600 4.800 4.800 0 0 0 0-9.600z" />,
  2: <path d="M8.200 2h7.600v6.200H22v7.600h-6.200V22H8.200v-6.200H2V8.200h6.200z" />,
  3: <path d="M2.500 6h19v4.200h-19zM2.500 13.800h19V18h-19z" />,
  4: <path d="M5.300 1.800L12 8.500l6.700-6.700 3.500 3.500L15.500 12l6.700 6.700-3.500 3.500L12 15.500l-6.700 6.700-3.500-3.500L8.500 12 1.800 5.300z" />,
};

export const Emblem = ({ color, size }: { color: Color; size?: number }) => (
  <svg class="emblem" viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    {SHAPES[color]}
  </svg>
);

/** The same shape inside a bigger drawing. */
export const Mark = ({ color, x, y, s = 1, fill = '#fff', cls }: { color: Color; x: number; y: number; s?: number; fill?: string; cls?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(-12 -12)`} fill={fill}>
    <g class={cls}>{SHAPES[color]}</g>
  </g>
);
