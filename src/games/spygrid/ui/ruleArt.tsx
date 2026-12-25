import type { ComponentChildren } from 'preact';
import { INK, PAPER, RED, Stage, Tick, YELLOW } from '../../../ui/diagrams';
import { maskId } from '../../../ui/mask';
import { walk, type Step } from '../../../ui/trail';
import type { Color, Mode, PackId, Rules } from '../engine';
import { Mark, TINTS } from './emblems';
// The stopwatch plays ANUN's scene.
import '../../anun/ui/ruleArt.css';

/** Pictures on SpyGrid's rule cards: always the same slate tiles, so the board is recognised at once. */

const SLATE = { base: '#3d4453', light: '#5a6375', deep: '#1f232d' };

/** One tile, w × h, with its top left corner at x, y. */
const Tile = ({ x, y, w = 30, h = 21, c, line = true, cls = '', i = 0 }: { x: number; y: number; w?: number; h?: number; c?: Color; line?: boolean; cls?: string; i?: number }) => {
  const tint = c === undefined ? SLATE : TINTS[c];
  return (
    <g transform={`translate(${x} ${y})`}>
      <g class={cls} style={{ '--i': i }}>
        <rect y="3" width={w} height={h} rx="3.500" fill={tint.deep} />
        <rect width={w} height={h} rx="3.500" fill={tint.base} />
        <path d={`M3.500 0h${w - 7}a3.500 3.500 0 0 1 3.500 3.500v2H0v-2A3.500 3.500 0 0 1 3.500 0z`} fill={tint.light} opacity=".55" />
        {c !== undefined ? <Mark color={c} x={w / 2} y={h / 2 + 1} s={Math.min(w, h) / 36} /> : line && <path d={`M${w * 0.2} ${h * 0.6}h${w * 0.6}`} stroke={PAPER} stroke-width={Math.max(2, h * 0.14)} opacity=".85" />}
      </g>
    </g>
  );
};

export const SizeArt = ({ size }: { size: Rules['size'] }) => {
  const w = [0, 0, 0, 0, 33, 27, 22][size]!;
  const h = [0, 0, 0, 0, 22, 17.500, 14][size]!;
  const own: Record<number, Color> = { 1: 0, [size + 2]: 1, [2 * size]: 0, [3 * size - 1]: 3, [size * size - 2]: 1 };
  return (
    <Stage story="sg-size">
      {Array.from({ length: size * size }, (_, i) => {
        const c = own[i];
        return <Tile key={i} i={i} cls="pop" x={120 - (size * (w + 4) - 4) / 2 + (i % size) * (w + 4)} y={64 - (size * (h + 5) - 5) / 2 + Math.floor(i / size) * (h + 5)} w={w} h={h} line={size < 6} {...(c !== undefined && { c })} />;
      })}
    </Stage>
  );
};

const Banner = ({ x, y, c, s = 1, children }: { x: number; y: number; c: Color; s?: number; children?: ComponentChildren }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-23-34h46v58L0 38l-23-14z" fill={INK} transform="translate(0 4)" />
    <path d="M-23-34h46v58L0 38l-23-14z" fill={TINTS[c].base} />
    <path d="M-23-34h46L-23 14z" fill={TINTS[c].light} opacity=".45" />
    <Mark color={c} x={0} y={-3} s={1.25} />
    {children}
  </g>
);
export const ModeArt = ({ mode }: { mode: Mode }) => (
  <Stage story="sg-mode">
    {mode === 'duel' && (
      <>
        <Banner x={76} y={62} c={0} />
        <Banner x={164} y={62} c={1} />
        <path class="spark" d="M122 34l-15 32h12l-6 28 20-36h-13l9-24z" fill={YELLOW.base} stroke={INK} stroke-width="4" stroke-linejoin="round" />
      </>
    )}
    {mode === 'trio' && (
      <>
        <Banner x={54} y={66} c={0} s={0.92} />
        <Banner x={120} y={56} c={1} s={1.04} />
        <Banner x={186} y={66} c={2} s={0.92} />
      </>
    )}
    {mode === 'coop' && (
      <>
        <Banner x={74} y={62} c={0} />
        <g transform="translate(152 60)">
          <path d="M-32-34h72v68h-72z" fill={INK} transform="translate(0 4)" />
          <path d="M-32-34h72v68h-72z" fill={PAPER} />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <g key={i} transform={`translate(${-18 + (i % 3) * 22} ${-15 + Math.floor(i / 3) * 29})`}>
              <circle r="8.500" fill={i < 2 ? TINTS[0].base : '#d9c7ac'} />
              {i < 2 && <path d="M-4 0l3 3.500 5-7" fill="none" stroke="#fff" stroke-width="2.600" />}
            </g>
          ))}
        </g>
      </>
    )}
  </Stage>
);

const Black = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <g class="throb">
      <path d="M-34-40l24 8 13-14 12 14 24-7-6 23 13 14-14 13 7 23-24-6-12 14-14-14-23 7 6-23-13-13 13-15z" fill={YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
      <rect x="-23" y="-19" width="46" height="36" rx="5" fill={INK} />
      <Mark color={4} x={0} y={-1} s={0.95} />
    </g>
  </g>
);
export const BlacksArt = ({ n }: { n: number }) => (
  <Stage story="sg-black">
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <Tile key={i} x={22 + (i % 3) * 70} y={20 + Math.floor(i / 3) * 48} w={56} h={36} />
    ))}
    <Black x={n === 1 ? 120 : 84} y={62} r={-6} />
    {n === 2 && <Black x={164} y={68} r={9} />}
  </Stage>
);

/** Circumference of the ring whose thick stroke fills the dial. */
const DIAL = 2 * Math.PI * 19;

/** ANUN's stopwatch and its scene. Here it runs twice: once for the captain's clue, once for the agents who turn the words over. */
export const TimerArt = ({ s }: { s: number }) => {
  const left = `${((s / 120) * DIAL).toFixed(2)} ${DIAL.toFixed(2)}`;
  return (
    <Stage story={`sg-timer ${s > 0 ? 'st-clock' : 'st-endless'}`}>
      <g style={{ '--t': `${2.4 + s * 0.03}s`, '--left': left.replace(/ |$/g, 'px ') }}>
        {s > 0 && (
          <>
            <g transform="translate(39 74)">
              <g class="clue">
                <path d="M-20-20h42a5 5 0 0 1 5 5v22a5 5 0 0 1-5 5H-6l-13 12 1-12h-2a5 5 0 0 1-5-5v-22a5 5 0 0 1 5-5z" fill={PAPER} stroke={INK} stroke-width="4" stroke-linejoin="round" />
                <path d="M-17-4H1" stroke={SLATE.base} stroke-width="5" />
                <rect x="6" y="-14" width="17" height="20" rx="3.500" fill={SLATE.base} />
                <text class="dg-num" x="14.500" y="1" font-size="14" text-anchor="middle" fill={PAPER}>
                  2
                </text>
              </g>
            </g>
            <path class="beat" d="M24 36h28M16 114h24M190 24h28M194 121h22" stroke={PAPER} stroke-width="5" opacity=".55" />
            {[40, 76].map((y, i) => (
              <g key={y} transform={`translate(203 ${y + 14})`}>
                <g class={`shut t${i}`}>
                  <Tile x={-21} y={-14} w={42} h={28} />
                </g>
                <g class={`open t${i}`}>
                  <Tile x={-21} y={-14} w={42} h={28} c={0} />
                </g>
              </g>
            ))}
          </>
        )}
        <g transform="translate(120 72) scale(.92)">
          <g class="watch">
            <path class="knob" d="M-9-64H9v14H-9z" fill={SLATE.light} stroke={INK} stroke-width="4" />
            <path d="M36-50l12 11-8 8-12-11z" fill={SLATE.light} stroke={INK} stroke-width="4" />
            <circle r="50" fill={SLATE.base} stroke={INK} stroke-width="5" />
            <circle r="38" fill="#e8d8bd" />
            {s > 0 && <circle class="wedge" r="19" fill="none" stroke={s <= 60 ? RED.base : YELLOW.base} stroke-width="38" stroke-dasharray={left} transform="rotate(-90)" />}
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} d="M0-45v6" stroke={PAPER} stroke-width="3.500" transform={`rotate(${i * 30})`} />
            ))}
            {s > 0 ? (
              <text class="dg-num digits" y={s > 99 ? 9 : 11} font-size={s > 99 ? 23 : 30} text-anchor="middle" fill={PAPER} stroke={INK} stroke-width="7" paint-order="stroke" stroke-linejoin="round">
                {s}
              </text>
            ) : (
              [INK, YELLOW.base].map((color, i) => <path key={color} class={i ? 'flow' : ''} pathLength={100} d="M-16-9c-12 0-12 18 0 18C-4 9 4-9 16-9c12 0 12 18 0 18C4 9-4-9-16-9z" fill="none" stroke={color} stroke-width={i ? 3 : 7} />)
            )}
          </g>
        </g>
      </g>
    </Stage>
  );
};

/** What stands on the front of each pack. */
const COVERS: Record<PackId, { c: string; d: string }> = {
  classic: { c: '#2b5fe8', d: 'M0-12a7 7 0 0 1 2.500 13.500V4H6v4H2.500v6h-5V1.500A7 7 0 0 1 0-12zm0 4.500a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400z' },
  scifi: { c: '#6a3fd0', d: 'M0-14c6 4 7 11 6 17l5 6v5l-7-3H-4l-7 3V9l5-6c-1-6 0-13 6-17zm0 7.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  culture: { c: '#d93a2b', d: 'M-5-13L10-16V6a5 4.300 0 1 1-4-4.200V-8L-1-6.500V9.500a5 4.300 0 1 1-4-4.200z' },
  chaos: { c: '#0b8560', d: 'M0-14l3.500 7.500L11-10 9-2.500 15 2 8 4.500 9 12 1.500 8.500-4 14l-2-7.500-8 .500 4.500-6L-14-5l7.500-1.500L-6-14l5 4z' },
};
export const PacksArt = ({ packs }: { packs: readonly PackId[] }) => (
  <Stage story="sg-packs">
    {(Object.keys(COVERS) as PackId[]).map((id, i) => {
      const on = packs.includes(id);
      return (
        <g key={id} transform={`translate(${39 + i * 54} ${on ? 58 : 72}) rotate(${(i - 1.5) * 5})`} opacity={on ? 1 : 0.45}>
          <path d="M-22-35h44v72h-44z" fill={INK} transform="translate(0 4)" />
          <path d="M-22-35h44v72h-44z" fill={on ? COVERS[id].c : '#8d7c78'} />
          <path d="M-22-35h44v9l-44 30z" fill="#fff" opacity=".2" />
          <path d="M-22 21h44v9h-44z" fill={PAPER} opacity=".9" />
          <path d={COVERS[id].d} fill={PAPER} transform="translate(0 -5)" />
          {on && <Tick x={17} y={-30} ok />}
        </g>
      );
    })}
  </Stage>
);

/** The line somebody paints, and the parts of its way the brush is led by: `--b0` is where it touches down, `--b12` where it lifts off. */
const LINE = 'M116 102C120 80 136 72 143 87C149 101 157 107 165 93C172 81 183 80 199 87';
const WAY = walk(LINE, 12);
/** The brush turns with its line, but never as far as the line itself does. */
const lean = (p: Step): string => (26 + p.turn * 0.4).toFixed(1);
const LEAN = WAY.map((p) => `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${lean(p)}deg)`);

/** A line beside the painted one, `off` to its right, for the part of the way from `a` to `b` (0 to 1). */
const hair = (off: number, a: number, b: number): string => {
  const steps = walk(LINE, 60);
  return `M${steps
    .slice(Math.round(a * 60), Math.round(b * 60) + 1)
    .map(({ x, y, turn }) => {
      const r = (turn * Math.PI) / 180;
      return `${(x - Math.sin(r) * off).toFixed(1)} ${(y + Math.cos(r) * off).toFixed(1)}`;
    })
    .join('L')}`;
};
/** One stroke of a full brush: it lands, spreads towards the middle and runs dry, until only single hairs still leave a mark. */
const STROKE = (() => {
  const steps = walk(LINE, 60).slice(0, 53);
  const side = (sign: 1 | -1): string[] =>
    steps.map(({ x, y, turn }, i) => {
      const t = i / 60;
      const landed = Math.sqrt(Math.min(1, (i + 0.3) / 3));
      const half = sign * 5.6 * landed * (t < 0.45 ? 0.5 + 0.5 * Math.sin((t / 0.45) * (Math.PI / 2)) : 1 - 0.55 * ((t - 0.45) / 0.42) ** 2);
      const r = (turn * Math.PI) / 180;
      return `${(x - Math.sin(r) * half).toFixed(1)} ${(y + Math.cos(r) * half).toFixed(1)}`;
    });
  return `M${side(1).join('L')}L${side(-1).reverse().join('L')}z`;
})();

/** Somebody paints a tile of their own. */
export const CustomArt = ({ n }: { n: number }) => {
  const id = maskId();
  const end = WAY[12]!;
  return (
    <Stage story="sg-custom">
      <Tile x={12} y={17} w={80} h={38} />
      <Tile x={102} y={17} w={80} h={38} {...(n > 12 && { c: 1 as Color })} />
      <Tile x={12} y={67} w={80} h={38} {...(n > 0 && { c: 0 as Color })} />
      <rect x="102" y="70" width="114" height="52" rx="6" fill={INK} />
      <rect x="102" y="67" width="114" height="52" rx="6" fill={PAPER} />
      {/* The mask runs along the same straight bits as the brush, so the paint ends under its tip. */}
      <mask id={id} maskUnits="userSpaceOnUse" x="102" y="60" width="114" height="60">
        <path class="wipe" d={`M${WAY.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`} pathLength={100} fill="none" stroke="#fff" stroke-width="18" stroke-linejoin="round" />
      </mask>
      <g class="paint">
        <g mask={`url(#${id})`} fill="none" stroke={TINTS[1].base} stroke-linecap="round">
          <path d={STROKE} fill={TINTS[1].base} stroke-width="1" stroke-linejoin="round" />
          <path d={`${hair(-2.9, 0.72, 0.93)}${hair(-0.8, 0.8, 1)}${hair(1.2, 0.8, 0.97)}${hair(3, 0.7, 0.9)}`} stroke-width="1.700" />
          <path d={`${hair(-1.8, 0.58, 0.82)}${hair(1.9, 0.66, 0.86)}`} stroke={PAPER} stroke-width=".9" />
        </g>
      </g>
      <g class="brush" transform={`translate(${end.x.toFixed(1)} ${end.y.toFixed(1)}) rotate(${lean(end)})`} style={Object.fromEntries(LEAN.map((at, k) => [`--b${k}`, at]))}>
        <circle class="wet" r="5.200" fill={TINTS[1].base} transform="scale(0)" />
        <g class="lift">
          <path d="M0 1C-7-6-7-13-5-19L-4-72H4L5-19C7-13 7-6 0 1z" fill={INK} opacity=".25" transform="translate(5 3)" />
          <path d="M-4.500-28L-3-70a3 3 0 0 1 6 0L4.500-28z" fill={RED.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
          <path d="M-.500-32V-67" stroke={RED.light} stroke-width="2" />
          <path d="M0 1C-8-6-7-13-5-19H5C7-13 7-6 0 1z" fill={TINTS[1].base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
          <path d="M-5.500-30h11l-.500 11h-10z" fill={SLATE.light} stroke={INK} stroke-width="3" stroke-linejoin="round" />
        </g>
      </g>
    </Stage>
  );
};
