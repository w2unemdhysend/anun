import type { ComponentChildren } from 'preact';
import { INK, PAPER, Stage, Tick, YELLOW } from '../../../ui/diagrams';
import type { Color, Mode, PackId, Rules } from '../engine';
import { Mark, TINTS } from './emblems';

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

export const TimerArt = ({ s }: { s: number }) => (
  <Stage story="sg-timer">
    <g transform="translate(120 68)">
      <path d="M-10-58h20v10h-20zM36-40l9 9-7 7-9-9z" fill={INK} />
      <circle r="46" fill={INK} />
      <circle r="39" fill={PAPER} />
      {s > 0 ? (
        <>
          <path d={`M0 0V-33A33 33 0 ${s > 60 ? 1 : 0} 1 ${(33 * Math.sin((s / 120) * Math.PI * 1.98)).toFixed(1)} ${(-33 * Math.cos((s / 120) * Math.PI * 1.98)).toFixed(1)}z`} fill={YELLOW.base} />
          <g class="hand">
            <path d="M0 4V-27" stroke={TINTS[0].base} stroke-width="6" />
          </g>
          <circle r="6" fill={INK} />
        </>
      ) : (
        <path d="M-3-9c-5-7-9-10-14-10a13 13 0 0 0 0 26C-7 7-3-19 13-19a13 13 0 0 1 0 26C8 7 4 4 0-3" fill="none" stroke={INK} stroke-width="7" transform="translate(2 5)" />
      )}
    </g>
  </Stage>
);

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

/** Somebody writes a tile of their own. */
export const CustomArt = ({ n }: { n: number }) => (
  <Stage story="sg-custom">
    <Tile x={26} y={26} w={82} h={36} />
    <Tile x={132} y={26} w={82} h={36} {...(n > 0 && { c: 0 as Color })} />
    <Tile x={26} y={78} w={82} h={36} {...(n > 12 && { c: 1 as Color })} />
    <g transform="translate(132 78)">
      <rect y="3" width="82" height="36" rx="5" fill={INK} />
      <rect width="82" height="36" rx="5" fill={PAPER} />
      <path class="ink-line" d="M12 23c6-13 9-12 9-3s7 6 10-3 7-6 7 1 7 5 12-1" fill="none" stroke={TINTS[1].base} stroke-width="4" stroke-linecap="round" pathLength={100} />
      <g transform="translate(56 13) rotate(38)">
        <path d="M-5-44H5V-6L0 5-5-6z" fill={YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
        <path d="M-5-44H5v8H-5z" fill={TINTS[0].base} stroke={INK} stroke-width="3" />
      </g>
    </g>
  </Stage>
);
