import type { ComponentChildren } from 'preact';
import type { Rules } from '../engine';
import { SUITS, type SuitTone } from '../scene/palette';

/**
 * Illustrated rule diagrams. Each one is a little scene of what actually happens at the table,
 * so a rule can be understood without reading its description. Numerals only, no words.
 */
const [RED, BLUE, GREEN, YELLOW] = SUITS as [SuitTone, SuitTone, SuitTone, SuitTone];
const INK = '#2b0d14';
const PAPER = '#fffaf0';

/** The real card faces in miniature: dark cut edge, thin lit rim, full colour, dark medallion under the numeral. */
export const Card = ({ x, y, r = 0, tone = RED, label = '', s = 1, cls = '' }: { x: number; y: number; r?: number; tone?: SuitTone | 'wild'; label?: string; s?: number; cls?: string }) => {
  const wild = tone === 'wild';
  const deep = wild ? '#17141a' : tone.deep;
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <g class={cls}>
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
    </g>
  );
};

export const Fan = ({ x, y, n, tone, s = 1, cls = '' }: { x: number; y: number; n: number; tone: string; s?: number; cls?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <g class={cls}>
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`rotate(${(i - (n - 1) / 2) * 17} 0 26)`}>
          <rect x="-12" y="-19" width="24" height="36" rx="4" fill={INK} />
          <rect x="-10.300" y="-17.300" width="20.600" height="32.600" rx="2.600" fill={tone} />
          <rect x="-9.700" y="-16.700" width="19.400" height="31.400" rx="2.200" fill="none" stroke="#fff" stroke-width="1.200" opacity=".6" />
        </g>
      ))}
    </g>
  </g>
);

/** Solid block arrow along a quadratic curve. */
export const Arrow = ({ d, tip, color = YELLOW.base, cls = '' }: { d: string; tip: [number, number, number]; color?: string; cls?: string }) => (
  <g class={cls}>
    <path d={d} fill="none" stroke={INK} stroke-width="10" stroke-linecap="butt" opacity=".35" transform="translate(0 2)" />
    <path d={d} fill="none" stroke={color} stroke-width="6.5" stroke-linecap="butt" />
    <path d="M-2-10L13 0-2 10z" fill={color} transform={`translate(${tip[0]} ${tip[1]}) rotate(${tip[2]})`} />
  </g>
);

const Total = ({ x, y, text, hot = false }: { x: number; y: number; text: string; hot?: boolean }) => (
  <g transform={`translate(${x} ${y})`} class={hot ? 'dg-throb' : ''}>
    <path d="M0-25l8 9 12-4 0 12 11 6-9 9 3 12-13 0-6 10-9-8-11 5-2-13-12-4 7-10-6-10 12-2 3-12z" fill={hot ? RED.base : YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
    <text class="dg-num" x="1" y="8" font-size="19" text-anchor="middle" fill={PAPER} stroke={INK} stroke-width="5" paint-order="stroke" stroke-linejoin="round">
      {text}
    </text>
  </g>
);

const Pile = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    {[4, 3, 2, 1].map((i) => (
      <path key={i} d={`M-26 ${i * 5}L0 ${i * 5 - 14} 26 ${i * 5} 0 ${i * 5 + 14}z`} fill={i % 2 ? PAPER : '#d9c7ac'} />
    ))}
    <path d="M-26 0L0-14 26 0 0 14z" fill="#7c1420" stroke={PAPER} stroke-width="1.6" stroke-linejoin="round" />
    <path d="M-9 0L0-5 9 0 0 5z" fill="#ffb14a" />
  </g>
);

const Tick = ({ x, y, ok }: { x: number; y: number; ok: boolean }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="12" fill={ok ? GREEN.base : '#8d7c78'} stroke={INK} stroke-width="3" />
    <path d={ok ? 'M-5.5 .5l4 4.5 7-9' : 'M-4.5-4.500l9 9M4.5-4.500l-9 9'} fill="none" stroke={PAPER} stroke-width="3.5" />
  </g>
);

export const Stage = ({ children }: { children: ComponentChildren }) => (
  <svg class="diagram" viewBox="0 0 240 132" aria-hidden="true">
    <path d="M0 132L240 96v36z" fill="#000" opacity=".1" />
    {children}
  </svg>
);

export const StackingDiagram = ({ v }: { v: Rules['stacking'] }) => (
  <Stage>
    {v === 'off' ? (
      <>
        <Card x={62} y={66} r={-8} tone={BLUE} label="+2" s={1.35} />
        <Arrow d="M98 66H138" tip={[138, 66, 0]} color={PAPER} />
        <Fan x={188} y={62} n={5} tone={RED.dark} s={1.25} />
        <Tick x={188} y={112} ok={false} />
      </>
    ) : v === 'same' ? (
      <>
        <Card x={40} y={82} r={-9} tone={BLUE} label="+2" s={1.1} cls="dg-pop d0" />
        <Arrow d="M66 72Q78 58 88 62" tip={[86, 61, 18]} />
        <Card x={112} y={68} r={3} tone={GREEN} label="+2" s={1.22} cls="dg-pop d1" />
        <Arrow d="M142 62Q154 50 164 54" tip={[163, 54, 18]} />
        <Total x={202} y={58} text="+4" />
      </>
    ) : (
      <>
        <Card x={30} y={92} r={-10} tone={BLUE} label="+2" s={0.95} cls="dg-pop d0" />
        <Arrow d="M50 80Q58 68 66 70" tip={[65, 70, 14]} />
        <Card x={86} y={78} r={-3} tone={YELLOW} label="+2" s={1.08} cls="dg-pop d1" />
        <Arrow d="M111 66Q119 54 127 56" tip={[126, 56, 14]} />
        <Card x={150} y={62} r={5} tone="wild" label="+4" s={1.26} cls="dg-pop d2" />
        <Total x={209} y={42} text="+8" hot />
      </>
    )}
  </Stage>
);

export const SevenZeroDiagram = ({ v }: { v: boolean }) => (
  <Stage>
    <g opacity={v ? 1 : 0.55}>
      {/* Seven: two hands trade places. */}
      <Fan x={29} y={92} n={4} tone={RED.base} s={0.9} cls={v ? 'dg-swap-a' : ''} />
      <Fan x={89} y={92} n={2} tone={BLUE.base} s={0.9} cls={v ? 'dg-swap-b' : ''} />
      <Card x={59} y={35} tone={YELLOW} label="7" s={1.04} />
      {v && (
        <>
          <Arrow d="M28 62Q28 38 32 36" tip={[31, 37, -24]} color={PAPER} />
          <Arrow d="M90 62Q90 38 86 36" tip={[87, 37, 204]} color={PAPER} />
        </>
      )}
      <path d="M116 14v104" stroke={INK} stroke-width="3" stroke-dasharray="3 7" opacity=".5" />
      {/* Zero: every hand moves one seat round. */}
      <g transform="translate(178 66)">
        {v && (
          <g class="dg-spin" style={{ transformOrigin: '0 0' }}>
            {[0, 90, 180, 270].map((a) => (
              <g key={a} transform={`rotate(${a})`}>
                <path d="M23.700-39.500A46 46 0 0 1 39.500-23.700" fill="none" stroke={PAPER} stroke-width="6.500" />
                <path d="M46.500-27.500L45.500-10.500 31.500-20.500z" fill={PAPER} />
              </g>
            ))}
          </g>
        )}
        <Fan x={0} y={-44} n={3} tone={GREEN.base} s={0.68} />
        <Fan x={45} y={2} n={2} tone={RED.base} s={0.68} />
        <Fan x={0} y={46} n={4} tone={YELLOW.base} s={0.68} />
        <Fan x={-45} y={2} n={3} tone={BLUE.base} s={0.68} />
        <Card x={0} y={1} tone={BLUE} label="0" s={0.86} />
      </g>
    </g>
  </Stage>
);

export const JumpInDiagram = ({ v }: { v: boolean }) => (
  <Stage>
    <Card x={104} y={74} r={-9} tone={GREEN} label="5" s={1.35} />
    {v ? (
      <>
        <path d="M232 4L176 44l16 4-40 34 58-28-16-5z" fill={YELLOW.base} stroke={INK} stroke-width="3.5" stroke-linejoin="round" class="dg-flash" />
        <Card x={150} y={60} r={14} tone={GREEN} label="5" s={1.35} cls="dg-cut" />
        <path d="M200 92h30M196 104h22M204 80h16" stroke={PAPER} stroke-width="4" opacity=".85" />
      </>
    ) : (
      <g opacity=".6">
        <Card x={196} y={76} r={10} tone={GREEN} label="5" s={1.05} />
        <path d="M150 34v76" stroke={INK} stroke-width="7" stroke-dasharray="11 8" />
      </g>
    )}
    {[0, 1, 2].map((i) => (
      <circle key={i} cx={22 + i * 20} cy={24} r="7.5" fill={i === 0 ? YELLOW.base : 'none'} stroke={i === 0 ? INK : PAPER} stroke-width="3" />
    ))}
  </Stage>
);

export const DrawMatchDiagram = ({ v }: { v: boolean }) => (
  <Stage>
    <Pile x={36} y={70} />
    {v ? (
      <>
        <Card x={90} y={72} r={-4} tone={RED} label="3" s={0.95} cls="dg-pop d0" />
        <Card x={124} y={68} r={1} tone={YELLOW} label="8" s={0.95} cls="dg-pop d1" />
        <Card x={158} y={66} r={4} tone={RED} label="1" s={0.95} cls="dg-pop d2" />
        <Card x={204} y={58} r={8} tone={BLUE} label="6" s={1.3} cls="dg-pop d3" />
        <g transform="translate(204 108)">
          <Tick x={0} y={0} ok />
        </g>
        {[90, 124, 158].map((x) => (
          <path key={x} d={`M${x - 6} 108l12 12M${x + 6} 108l-12 12`} stroke={INK} stroke-width="4" opacity=".7" />
        ))}
      </>
    ) : (
      <>
        <Arrow d="M74 68H112" tip={[112, 68, 0]} color={PAPER} />
        <Card x={156} y={66} r={5} tone={RED} label="3" s={1.3} />
        <text class="dg-num" x="212" y="76" font-size="26" text-anchor="middle" fill={PAPER} stroke={INK} stroke-width="6" paint-order="stroke">
          1
        </text>
      </>
    )}
  </Stage>
);

export const ForcePlayDiagram = ({ v }: { v: boolean }) => (
  <Stage>
    <Pile x={36} y={62} />
    {v ? (
      <>
        <Arrow d="M58 38Q118-8 168 34" tip={[165, 31, 44]} cls="dg-dash" />
        <path d="M130 104L180 80 234 98 184 124z" fill={INK} opacity=".35" />
        <Card x={182} y={74} r={-6} tone={GREEN} label="4" s={1.4} cls="dg-slam" />
        <path d="M132 76l-14-5M136 94l-15 6M226 70l13-7M230 90l12 3" stroke={YELLOW.base} stroke-width="5" />
      </>
    ) : (
      <>
        <Arrow d="M70 62H104" tip={[104, 62, 0]} color={PAPER} />
        <Card x={134} y={62} r={-4} tone={GREEN} label="4" s={1.05} />
        <Fan x={202} y={92} n={5} tone={RED.dark} s={1.05} />
        <Arrow d="M160 48Q190 28 200 50" tip={[199, 48, 84]} color={PAPER} />
      </>
    )}
  </Stage>
);

export const BluffingDiagram = ({ v }: { v: boolean }) => (
  <Stage>
    {v ? (
      <>
        <Card x={118} y={74} r={14} tone={RED} label="7" s={1.12} cls="dg-peek" />
        <Card x={76} y={68} r={-7} tone="wild" label="+4" s={1.45} />
        <g class="dg-search">
          <circle cx="164" cy="56" r="30" fill="#dff3ff" opacity=".28" />
          <circle cx="164" cy="56" r="30" fill="none" stroke={INK} stroke-width="11" />
          <circle cx="164" cy="56" r="30" fill="none" stroke={PAPER} stroke-width="6" />
          <path d="M186 79l24 25" stroke={INK} stroke-width="16" />
          <path d="M187 80l22 23" stroke={YELLOW.base} stroke-width="10" />
          <path d="M146 57c8-14 28-14 36 0-8 13-28 13-36 0z" fill={PAPER} stroke={INK} stroke-width="3" />
          <circle cx="164" cy="56" r="6.5" fill={BLUE.dark} />
        </g>
      </>
    ) : (
      <>
        <Card x={86} y={68} r={-5} tone="wild" label="+4" s={1.45} />
        <g transform="translate(166 68)">
          <path d="M-15-8v-12c0-20 30-20 30 0v12" fill="none" stroke={PAPER} stroke-width="8" />
          <path d="M-25-10h50v40h-50z" fill={YELLOW.base} stroke={INK} stroke-width="4" />
          <path d="M0 3v13" stroke={INK} stroke-width="7" />
        </g>
      </>
    )}
  </Stage>
);

export const FormatDiagram = ({ v }: { v: Rules['format'] }) => (
  <Stage>
    {v === 'quick' ? (
      <>
        <Card x={60} y={66} r={-8} tone={BLUE} label="9" s={1.35} />
        <Arrow d="M94 66H130" tip={[130, 66, 0]} color={PAPER} />
        <g transform="translate(184 60)">
          <path d="M-24-34h48V-8a24 24 0 0 1-48 0z" fill={YELLOW.base} stroke={INK} stroke-width="4" />
          <path d="M-24-26h-14c0 16 5 23 16 25M24-26h14c0 16-5 23-16 25" fill="none" stroke={INK} stroke-width="5" />
          <path d="M-6 15H6v14H-6zM-20 29h40v12h-40z" fill={YELLOW.dark} stroke={INK} stroke-width="4" />
          <text class="dg-num" y="-4" font-size="22" text-anchor="middle" fill={INK}>
            1
          </text>
        </g>
      </>
    ) : (
      <>
        {[
          { x: 38, h: 26, tone: RED },
          { x: 88, h: 48, tone: BLUE },
          { x: 138, h: 74, tone: GREEN },
        ].map(({ x, h, tone }, i) => (
          <g key={x} class={`dg-grow d${i}`} style={{ transformOrigin: `${x}px 112px` }}>
            <rect x={x - 17} y={112 - h} width="34" height={h} fill={tone.base} stroke={INK} stroke-width="3.5" />
            <path d={`M${x - 15} ${114 - h}h30l-30 ${h * 0.6}z`} fill={tone.light} opacity=".5" />
          </g>
        ))}
        <path d="M14 24h150" stroke={YELLOW.base} stroke-width="4" stroke-dasharray="8 6" />
        <path d="M14 113h150" stroke={INK} stroke-width="5" />
        <g transform="translate(198 44)">
          <path d="M-34-20h68v38H8L0 30l-8-12h-26z" fill={YELLOW.base} stroke={INK} stroke-width="4" stroke-linejoin="round" />
          <text class="dg-num" y="8" font-size="21" text-anchor="middle" fill={INK}>
            500
          </text>
        </g>
      </>
    )}
  </Stage>
);

export const TimerDiagram = ({ v }: { v: Rules['timer'] }) => {
  const a = (v / 30) * Math.PI * 2 - Math.PI / 2;
  const large = v > 15 ? 1 : 0;
  return (
    <Stage>
      <g transform="translate(120 72)">
        <path d="M-9-64H9v14H-9zM36-50l12 11-8 8-12-11z" fill={PAPER} stroke={INK} stroke-width="4" />
        <circle r="50" fill={PAPER} stroke={INK} stroke-width="5" />
        <circle r="38" fill="#e8d8bd" />
        {v > 0 && (v === 30 ? <circle r="38" fill={YELLOW.base} /> : <path d={`M0 0V-38A38 38 0 ${large} 1 ${(Math.cos(a) * 38).toFixed(1)} ${(Math.sin(a) * 38).toFixed(1)}Z`} fill={v <= 10 ? RED.base : YELLOW.base} />)}
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M0-45v6" stroke={INK} stroke-width="3.5" transform={`rotate(${i * 30})`} />
        ))}
        {v > 0 ? (
          <text class="dg-num" y="11" font-size="30" text-anchor="middle" fill={PAPER} stroke={INK} stroke-width="7" paint-order="stroke" stroke-linejoin="round">
            {v}
          </text>
        ) : (
          <path d="M-16-9c-12 0-12 18 0 18C-4 9 4-9 16-9c12 0 12 18 0 18C4 9-4-9-16-9z" fill="none" stroke={INK} stroke-width="7" />
        )}
      </g>
      {v > 0 && <path d="M26 46h26M16 72h30M26 98h26M188 46h26M194 72h30M188 98h26" stroke={PAPER} stroke-width="5" opacity=".55" />}
    </Stage>
  );
};
