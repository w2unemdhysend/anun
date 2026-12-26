import type { ComponentChildren } from 'preact';
import { BLUE, GREEN, INK, PAPER, RED, YELLOW } from '../../../../ui/diagrams';
import type { SuitTone } from '../../../../scene/palette';

/** What the pictures on MemeForge's rule cards are built from: little memes, the people who make them, and iron. */

export const IRON = { base: '#6d6470', light: '#a89fac', dark: '#463d49', deep: '#2a222c' } as const;
export const EMBER = '#ff8a1f';

/** `story` names the scene in setup.css that moves the parts. The markup alone is the finished picture. */
export const Scene = ({ story, wide = false, children }: { story: string; wide?: boolean; children: ComponentChildren }) => (
  <svg class={`diagram mfs mfs-${story}`} viewBox={wide ? '0 0 240 120' : '0 0 160 120'} aria-hidden="true">
    {children}
  </svg>
);

/** The six things that are in the little pictures. Each has a face, because a meme needs one. */
export const MOTIFS = ['cat', 'mug', 'cactus', 'fish', 'toast', 'duck'] as const;
export type MotifId = (typeof MOTIFS)[number];

const FIELD: Record<MotifId, string> = { cat: BLUE.base, mug: GREEN.dark, cactus: '#ffb14a', fish: BLUE.dark, toast: RED.base, duck: '#63b8f0' };
const line = { fill: 'none', stroke: INK, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
/** `rest`: the eyes are closed. */
const Motif = ({ id, rest }: { id: MotifId; rest: boolean }) => {
  switch (id) {
    case 'cat':
      return (
        <>
          <path d="M-12 13.500C-14 5-13 0-10.500-3L-12.500-12-4.500-7.500h9L12.500-12 10.500-3C13 0 14 5 12 13.500z" fill="#f59331" />
          <path d="M12.500-12L10.500-3C13 0 14 5 12 13.500H5C9 6 9-1 5-7.500z" fill="#c9641a" />
          <path d="M-3 3.500h6L0 6.500z" fill={INK} />
          {rest ? (
            <path d="M-9 1.500c1.500 1.800 3.500 1.800 5 0M4 1.500c1.500 1.800 3.500 1.800 5 0" {...line} />
          ) : (
            <>
              <path d="M-9.500-1h6v1.500a3 3 0 0 1-6 0zM3.500-1h6v1.500a3 3 0 0 1-6 0z" fill={PAPER} />
              <path d="M-7-1h2.600v3H-7zM6-1h2.600v3H6z" fill={INK} />
              <path d="M-10-1.200h7M3-1.200h7" {...line} />
            </>
          )}
        </>
      );
    case 'mug':
      return (
        <>
          <path d="M8-2.500h3.500a4 4 0 0 1 0 8.500H7" fill="none" stroke={PAPER} stroke-width="3.200" />
          <path d="M-11-6H8V13.500H-11z" fill={PAPER} />
          <path d="M3-6h5V13.500H1C4 8 4.500 1 3-6z" fill="#d8bf99" />
          <path d="M-7.500 1h4M0 1h4M-4.500 7.500c1.500-1.600 4-1.600 5.500 0" {...line} />
          <path d="M-5.500-8.500c-2-2 2-3-.5-5.200M1.500-8.500c-2-2 2-3-.5-5.200" fill="none" stroke={PAPER} stroke-width="1.800" stroke-linecap="round" opacity=".75" />
        </>
      );
    case 'cactus':
      return (
        <>
          <path d="M-14-2.500a2.800 2.800 0 0 1 5.600 0V1h3v4.500h-5A3.600 3.600 0 0 1-14 2zM14-6a2.800 2.800 0 0 0-5.600 0v3.500h-3V2h5A3.600 3.600 0 0 0 14-1.500z" fill={GREEN.dark} />
          <path d="M-7 7V-6a7 7 0 0 1 14 0V7z" fill={GREEN.base} />
          <path d="M-9 6H9L7 13.500H-7z" fill={RED.dark} />
          <circle cx="-3" cy="-4" r="1.500" fill={INK} />
          <circle cx="3" cy="-4" r="1.500" fill={INK} />
          <path d="M-2.500 1.500c1.500-1.600 3.500-1.600 5 0" {...line} />
        </>
      );
    case 'fish':
      return (
        <>
          <path d="M7 1L16-7V9z" fill={YELLOW.dark} />
          <path d="M-15 1C-10-9 4-9 10 1 4 11-10 11-15 1z" fill={YELLOW.base} />
          <path d="M-1-7C3-9 6-9 8-8L5-4z" fill={YELLOW.dark} />
          <circle cx="-6.500" cy="-1" r="3.600" fill={PAPER} />
          <path d="M-10-2.200h7" {...line} />
          <circle cx="-7" cy="0" r="1.500" fill={INK} />
          <path d="M-14 3c2 0 3 .5 4 1.800" {...line} />
        </>
      );
    case 'toast':
      return (
        <>
          <path d="M-11 13.500V0c-4-4-1-11.500 4-11.500H7C12-11.500 15-4 11 0v13.500z" fill="#a8642a" />
          <path d="M-8.500 11.500V-1.500C-11.500-4.500-9.500-9-6.500-9h13C9.500-9 11.500-4.500 8.500-1.500v13z" fill="#ffd9a0" />
          <path d="M-5-8h9l-1 3.500h-3l-1 2.500-2-2.500h-2z" fill={YELLOW.base} />
          <circle cx="-3.800" cy="1.500" r="1.500" fill={INK} />
          <circle cx="3.800" cy="1.500" r="1.500" fill={INK} />
          <path d="M-3.500 5.500c2 2.600 5 2.600 7 0z" fill={INK} />
        </>
      );
    case 'duck':
      return (
        <>
          <path d="M-14 13.500C-14 6-9 4-3 4c5 0 9-1 12-5 2.500 6 1.500 14.500-2 14.500z" fill={YELLOW.dark} />
          <circle cx="-3" cy="-3" r="8" fill={YELLOW.base} />
          <path d="M-10-3.500l-8 2.500 8 3z" fill={EMBER} />
          <circle cx="-5.500" cy="-5" r="1.500" fill={INK} />
        </>
      );
  }
};

const FRAME = 'M-23-20.500h46a2.500 2.500 0 0 1 2.500 2.500v38a2.500 2.500 0 0 1-2.500 2.500h-46a2.500 2.500 0 0 1-2.500-2.500v-38a2.500 2.500 0 0 1 2.500-2.500z';

/** A meme, 48 × 42 units around its middle. The words are lines: nobody has to read a language here. */
export const Pic = ({ x, y, r = 0, s = 1, of = 'cat', rest = false, words = INK, cls = '', i = 0, children }: { x: number; y: number; r?: number; s?: number; of?: MotifId; rest?: boolean; words?: string | null; cls?: string; i?: number; children?: ComponentChildren }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <g class={cls} style={{ '--i': i }}>
      <path d={FRAME} fill={INK} opacity=".38" transform="translate(1 4)" />
      <path d={FRAME} fill={PAPER} stroke={INK} stroke-width="2" />
      <path d="M-21-17h42v30.500h-42z" fill={FIELD[of]} />
      <path d="M21-17v30.500H-9z" fill="#000" opacity=".1" />
      <Motif id={of} rest={rest} />
      {words && <path class="words" d="M-14 18h28" stroke={words} stroke-width="4" />}
      {children}
    </g>
  </g>
);

/** The other side of a meme: nobody knows yet whose it is. */
export const Hidden = ({ x, y, r = 0, s = 1, tone = RED, cls = '', i = 0 }: { x: number; y: number; r?: number; s?: number; tone?: SuitTone; cls?: string; i?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <g class={cls} style={{ '--i': i }}>
      <path d={FRAME} fill={INK} opacity=".38" transform="translate(1 4)" />
      <path d={FRAME} fill={tone.base} stroke={INK} stroke-width="2" />
      <path d="M-23-20.500h46L-25.500 14v-32a2.500 2.500 0 0 1 2.500-2.500z" fill={tone.light} opacity=".4" />
      <path d="M-6-6.500c0-4 2.500-6 6.200-6 3.800 0 6.300 2.200 6.300 5.500 0 5-6.500 5-6.500 10.500M0 10v1" fill="none" stroke={PAPER} stroke-width="5" stroke-linecap="square" />
    </g>
  </g>
);

/** Somebody at the table: head and shoulders. */
export const Pawn = ({ x, y, s = 1, tone, crown = false, cls = '', i = 0, children }: { x: number; y: number; s?: number; tone: SuitTone; crown?: boolean; cls?: string; i?: number; children?: ComponentChildren }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <g class={cls} style={{ '--i': i }}>
      <path d="M-18 24C-18 9-11 4 0 4S18 9 18 24z" fill={tone.base} stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
      <path d="M4 6c7 1.500 12 6.500 12 16H8C9 16 8 10 4 6z" fill={tone.dark} />
      <circle cy="-6" r="10.500" fill="#ffd9a8" stroke={INK} stroke-width="3.500" />
      {crown && <path d="M-10-13l-2-12 7 5 5-8 5 8 7-5-2 12z" fill={YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />}
      {children}
    </g>
  </g>
);

/** The five marks, from "not funny" to tears of laughter. */
const MARKS = [
  { c: RED.base, d: 'M-5 6c3-3.500 7-3.500 10 0' },
  { c: EMBER, d: 'M-4.500 5c3-1.800 6-1.800 9 0' },
  { c: YELLOW.base, d: 'M-4.500 4.500h9' },
  { c: '#8ccf3f', d: 'M-5 3c3 3.500 7 3.500 10 0' },
  { c: GREEN.base, d: 'M-6 1.500H6C5.500 9-5.500 9-6 1.500z' },
] as const;
export const Mark = ({ n, x, y, s = 1, cls = '', i = 0 }: { n: 1 | 2 | 3 | 4 | 5; x: number; y: number; s?: number; cls?: string; i?: number }) => {
  const { c, d } = MARKS[n - 1]!;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g class={cls} style={{ '--i': i }}>
        <circle cy="2.500" r="12.500" fill={INK} />
        <circle r="12" fill={c} stroke={INK} stroke-width="2.500" />
        <path d={d} fill={n === 5 ? INK : 'none'} stroke={INK} stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" />
        <path d={n === 5 ? 'M-7.500-2l3-2.500 3 2.500M1.500-2l3-2.500 3 2.500' : n === 1 ? 'M-7-5.500l4 2M7-5.500l-4 2' : 'M-4.500-4v1.500M4.500-4v1.500'} fill="none" stroke={INK} stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" />
      </g>
    </g>
  );
};

/** A burst with a number or a sign in it. */
export const Burst = ({ x, y, s = 1, r = 0, text, tone = YELLOW, cls = '' }: { x: number; y: number; s?: number; r?: number; text: string; tone?: SuitTone; cls?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <g class={cls}>
      <path d="M0-24l5.500 6.500L14-20l1.500 8.500L24-9l-3.500 8L26 6l-8 3.500L17 18l-8.500-1.500L3 23.500l-6-6.500-8.500 2.500-1.500-8.500L-21.500 8l3-8-6-6.500 8-3.500L-15.500-18.500l8.500 1z" fill={INK} transform="translate(1 3.500)" />
      <path d="M0-24l5.500 6.500L14-20l1.500 8.500L24-9l-3.500 8L26 6l-8 3.500L17 18l-8.500-1.500L3 23.500l-6-6.500-8.500 2.500-1.500-8.500L-21.500 8l3-8-6-6.500 8-3.500L-15.500-18.500l8.500 1z" fill={tone.base} stroke={INK} stroke-width="2.500" stroke-linejoin="round" />
      <text class="dg-num" x="1" y={text.length > 1 ? 6 : 7.500} font-size={text.length > 1 ? 17 : 21} text-anchor="middle" fill={PAPER} stroke={INK} stroke-width="5" paint-order="stroke" stroke-linejoin="round">
        {text}
      </text>
    </g>
  </g>
);

/** Minutes and seconds on a plate, the same in every language. */
export const TimePlate = ({ x, y, sec, s = 1 }: { x: number; y: number; sec: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-25-11h50a3 3 0 0 1 3 3V9a3 3 0 0 1-3 3h-50a3 3 0 0 1-3-3V-8a3 3 0 0 1 3-3z" fill={INK} />
    <text class="dg-num" y="7" font-size="17" text-anchor="middle" fill={YELLOW.light}>
      {`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`}
    </text>
  </g>
);
