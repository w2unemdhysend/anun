import type { ComponentChildren } from 'preact';
import { SUITS, type SuitTone } from '../scene/palette';
import { maskId } from './mask';
import { blade, walk, type Step } from './trail';

/** The pieces every illustration is built from: cards, hands, arrows, a pile. */
export const [RED, BLUE, GREEN, YELLOW] = SUITS as [SuitTone, SuitTone, SuitTone, SuitTone];
export const INK = '#2b0d14';
export const PAPER = '#fffaf0';

/** What every card looks like from behind, in the size of `Card`. */
const Back = () => (
  <>
    <rect x="-19" y="-26" width="38" height="57" rx="6" fill={INK} opacity=".35" />
    <rect x="-19" y="-29" width="38" height="57" rx="6" fill="#43101a" />
    <rect x="-17.600" y="-27.600" width="35.200" height="54.200" rx="4.900" fill={PAPER} />
    <rect x="-14.800" y="-24.800" width="29.600" height="48.600" rx="3" fill="#8c1826" />
    <path d="M0-15.500L10-.5 0 14.500-10-.5z" fill="#43101a" />
    <path d="M0-9.500L6.300-.5 0 8.500-6.300-.5z" fill="#ffb14a" />
  </>
);

/**
 * The real card faces in miniature: dark cut edge, thin lit rim, full colour, dark medallion under the numeral.
 * One that `turns` also has a back, which only a scene shows.
 */
export const Card = ({ x, y, r = 0, tone = RED, label = '', s = 1, cls = '', turns = false }: { x: number; y: number; r?: number; tone?: SuitTone | 'wild'; label?: string; s?: number; cls?: string; turns?: boolean }) => {
  const wild = tone === 'wild';
  const deep = wild ? '#17141a' : tone.deep;
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <g class={cls}>
        <g class={turns ? 'face' : undefined}>
          <rect x="-19" y="-26" width="38" height="57" rx="6" fill={INK} opacity=".35" />
          <rect x="-19" y="-29" width="38" height="57" rx="6" fill={deep} />
          <rect x="-17.600" y="-27.600" width="35.200" height="54.200" rx="4.900" fill={wild ? PAPER : tone.light} />
          <rect x="-16.400" y="-26.400" width="32.800" height="51.800" rx="3.900" fill={wild ? '#2b2531' : tone.base} />
          {wild ? (
            <>
              <path d="M0-21.500L15-12V-.5H0z" fill={BLUE.base} />
              <path d="M0-21.500L-15-12V-.5H0z" fill={RED.base} />
              <path d="M0 20.500L15 11V-.5H0z" fill={GREEN.base} />
              <path d="M0 20.500L-15 11V-.5H0z" fill={YELLOW.base} />
              {label && <path d="M0-11.500L11.500-5.500V5L0 11-11.500 5V-5.500z" fill={deep} />}
            </>
          ) : (
            <>
              <path d="M-16.400-22.500a3.900 3.900 0 0 1 3.900-3.900h25a3.900 3.900 0 0 1 3.900 3.900L-16.400 9z" fill={tone.light} opacity=".45" />
              <circle cy="-.5" r="14.600" fill={deep} />
              <circle cy="-.5" r="14.600" fill="none" stroke={tone.light} stroke-width="1.400" />
            </>
          )}
          {label && (
            <text class="dg-num" y={label.length > 1 ? 5 : 7.2} font-size={label.length > 1 ? 15 : 22} text-anchor="middle" fill={PAPER} stroke={deep} stroke-width="4" paint-order="stroke" stroke-linejoin="round">
              {label}
            </text>
          )}
        </g>
        {turns && (
          <g class="back">
            <Back />
          </g>
        )}
      </g>
    </g>
  );
};

/** `cls` moves the whole hand; `leaf` is one card, `--a` its angle, so a scene can fold the hand and open it. */
export const Fan = ({ x, y, n, tone, r = 0, s = 1, cls = '' }: { x: number; y: number; n: number; tone: string; r?: number; s?: number; cls?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${r})`}>
    <g class={cls}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i - (n - 1) / 2) * 17;
        return (
          <g key={i} class="leaf" style={{ '--a': `${a}deg` }}>
            <g transform={`rotate(${a} 0 26)`}>
              <rect x="-12" y="-19" width="24" height="36" rx="4" fill={INK} />
              <rect x="-10.300" y="-17.300" width="20.600" height="32.600" rx="2.600" fill={tone} />
              <rect x="-9.700" y="-16.700" width="19.400" height="31.400" rx="2.200" fill="none" stroke="#fff" stroke-width="1.200" opacity=".6" />
            </g>
          </g>
        );
      })}
    </g>
  </g>
);

/** Parts of an arrow's way that a scene knows by name: `--h0` is the tail, `--h8` where the tip comes to rest. */
const STEPS = 8;

/**
 * An arrow that lies under the cards: thin where it comes out from below one, full at the tip. Draw it before them.
 * A scene lets it grow behind a card: `.wipe` uncovers the shaft while `.tip` rides ahead of it from step to step.
 */
export const Arrow = ({ d, s = 1, color = YELLOW.base, cls = '' }: { d: string; s?: number; color?: string; cls?: string }) => {
  const id = maskId();
  const steps = walk(d, STEPS);
  const [xs, ys] = [steps.map((p) => p.x), steps.map((p) => p.y)];
  const [x, y] = [Math.min(...xs) - 12, Math.min(...ys) - 12];
  const turn = ({ turn: a }: Step): string => a.toFixed(1);
  const shape = () => (
    <>
      <path d={blade(d, 7.4 * s)} mask={`url(#${id})`} />
      <g class="tip" transform={`translate(${steps[STEPS]!.x.toFixed(1)} ${steps[STEPS]!.y.toFixed(1)}) rotate(${turn(steps[STEPS]!)})`}>
        <path d="M-5.500-10.500L14.500 0-5.500 10.500-2.500 0z" stroke-linejoin="round" stroke-width="2" transform={`scale(${s})`} />
      </g>
    </>
  );
  return (
    <g class={cls} style={Object.fromEntries(steps.map((p, k) => [`--h${k}`, `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${turn(p)}deg)`]))}>
      <mask id={id} maskUnits="userSpaceOnUse" x={x} y={y} width={Math.max(...xs) + 12 - x} height={Math.max(...ys) + 12 - y}>
        <path class="wipe" d={d} pathLength={100} fill="none" stroke="#fff" stroke-width={16 * s} />
      </mask>
      <g transform={`translate(0 ${3.4 * s})`} fill={INK} stroke={INK} opacity=".32">
        {shape()}
      </g>
      <g fill={color} stroke={color}>
        {shape()}
      </g>
    </g>
  );
};

/** The running sum. `was` lists the sums before it; they stay hidden until a scene counts through them. */
export const Total = ({ x, y, r = 0, text, was = [], hot = false }: { x: number; y: number; r?: number; text: string; was?: string[]; hot?: boolean }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <g class="total">
      <path d="M-1.900-26.900L9.500-15.300 23.400-16.200 21.400-4.400 31 3.400 20.600 10.700 21.300 22.900 8.700 20.700 .9 29.400-6.500 20-18.300 22.800-17.900 9.600-29 3.800-20.300-5-24.300-15.800-12.100-15.600z" fill={hot ? RED.base : YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
      {[...was, text].map((sum, i) => (
        <text key={sum} class={`dg-num ${i < was.length ? `was was${i}` : 'sum'}`} x="1" y="8" font-size="19" text-anchor="middle" fill={PAPER} stroke={INK} stroke-width="5" paint-order="stroke" stroke-linejoin="round">
          {sum}
        </text>
      ))}
    </g>
  </g>
);

/** A deck of cards lying face down. */
export const Pile = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <g class="pile">
      <rect x="-19" y="-12" width="38" height="57" rx="6" fill={INK} opacity=".35" />
      {[4, 3, 2, 1].map((i) => (
        <rect key={i} x="-19" y={i * 3 - 29} width="38" height="57" rx="6" fill={i % 2 ? PAPER : '#cbb595'} />
      ))}
      <Back />
    </g>
  </g>
);

export const Tick = ({ x, y, ok }: { x: number; y: number; ok: boolean }) => (
  <g transform={`translate(${x} ${y})`}>
    <g class="tick">
      <circle r="12" fill={ok ? GREEN.base : '#8d7c78'} stroke={INK} stroke-width="3" />
      <path d={ok ? 'M-5.5 .5l4 4.5 7-9' : 'M-4.5-4.500l9 9M4.5-4.500l-9 9'} fill="none" stroke={PAPER} stroke-width="3.5" />
    </g>
  </g>
);

/** `story` names the looping scene in ruleArt.css that moves the picture's parts. */
export const Stage = ({ story = '', children }: { story?: string; children: ComponentChildren }) => (
  <svg class={`diagram ${story}`} viewBox="0 0 240 132" aria-hidden="true">
    <path d="M0 132L240 96v36z" fill="#000" opacity=".1" />
    {children}
  </svg>
);

/** Cartridge artwork. The title plate covers the lower left, so the subject belongs on the right. */
export const Cover = ({ children }: { children: ComponentChildren }) => (
  <svg class="cover" viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    {children}
  </svg>
);
