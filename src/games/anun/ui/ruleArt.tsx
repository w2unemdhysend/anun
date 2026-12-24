import { Arrow, BLUE, Card, Fan, GREEN, INK, PAPER, Pile, RED, Stage, Tick, Total, YELLOW } from '../../../ui/diagrams';
import type { Rules } from '../engine';
import './ruleArt.css';

/**
 * Illustrated rule diagrams. Each one is a little scene of what actually happens at the table,
 * so a rule can be understood without reading its description. Numerals only, no words.
 * The markup is the finished picture; ruleArt.css plays how it comes about.
 */
export const StackingDiagram = ({ v }: { v: Rules['stacking'] }) => (
  <Stage story={`st-${v === 'off' ? 'take' : v}`}>
    {v === 'off' ? (
      <>
        <Card x={62} y={66} r={-8} tone={BLUE} label="+2" s={1.35} cls="c0" />
        <Arrow d="M96 66H131" tip={[130.7, 66, 0, 0.87]} color={PAPER} cls="a0" />
        <Fan x={188} y={62} r={2} n={5} tone={RED.dark} s={1.25} cls="hand" />
        <Tick x={186} y={106} ok={false} />
      </>
    ) : v === 'same' ? (
      <>
        <Card x={40} y={82} r={-9} tone={BLUE} label="+2" s={1.1} cls="c0" />
        <Arrow d="M62 73C69 71.800 70 59.600 78.300 59.400" tip={[78.3, 59.4, -2, 0.63]} cls="a0" />
        <Card x={112} y={68} r={3} tone={GREEN} label="+2" s={1.22} cls="c1" />
        <Arrow d="M138 58.200C151 58.800 155 46.500 165 50" tip={[165, 50.1, 17]} cls="a1" />
        <Total x={202} y={58} r={-4} text="+4" was={['+2']} />
      </>
    ) : (
      <>
        <Arrow d="M45.400 89.100C51 88.100 51.500 78.200 58.100 78.100" tip={[58.1, 78.1, -2, 0.5]} w={3.25} cls="a0" />
        <Card x={30} y={92} r={-10} tone={BLUE} label="+2" s={0.95} cls="c0" />
        <Card x={86} y={78} r={-3} tone={YELLOW} label="+2" s={1.08} cls="c1" />
        <Arrow d="M107.100 64.900C112.700 63.900 113.100 54 119.800 53.900" tip={[119.8, 53.9, -2, 0.5]} w={3.25} cls="a1" />
        <Card x={150} y={62} r={5} tone="wild" label="+4" s={1.26} cls="c2" />
        <Total x={208} y={43.4} r={-7.7} text="+8" was={['+2', '+4']} hot />
      </>
    )}
  </Stage>
);

export const SevenZeroDiagram = ({ v }: { v: boolean }) => (
  <Stage story={v ? 'st-swap' : 'st-plain'}>
    <g opacity={v ? 1 : 0.55}>
      {/* Seven: both hands follow the arrows behind the card and come out on the other side. */}
      {v ? (
        <>
          <Arrow d="M24.500 77.500C24.500 56 4 36 26.500 34.500" tip={[27, 34.5, 0, 0.75]} color={PAPER} cls="push" />
          <Arrow d="M90.800 77.500C90.800 56 111 36 88.500 34.500" tip={[88.5, 34.5, 180, 0.75]} color={PAPER} cls="push" />
          <g class="red-x">
            <g class="hand-y">
              <Fan x={31.6} y={100.4} r={10} n={4} tone={RED.base} s={0.83} cls="hand-s" />
            </g>
          </g>
          <g class="blue-x">
            <g class="hand-y">
              <Fan x={91.8} y={99.9} r={-4.5} n={2} tone={BLUE.base} s={0.9} cls="hand-s" />
            </g>
          </g>
          <Card x={57.8} y={44} tone={YELLOW} label="7" s={1.04} cls="seven" />
        </>
      ) : (
        <>
          <Fan x={29} y={92} n={4} tone={RED.base} s={0.9} />
          <Fan x={89} y={92} n={2} tone={BLUE.base} s={0.9} />
          <Card x={59} y={35} tone={YELLOW} label="7" s={1.04} cls="seven" />
        </>
      )}
      <path d="M116 14v104" stroke={INK} stroke-width="3" stroke-dasharray="3 7" opacity=".5" />
      {/* Zero: every hand moves one seat round. */}
      <g transform="translate(178 66)">
        {v && (
          <g class="ring">
            {[0, 90, 180, 270].map((a) => (
              <g key={a} transform={`rotate(${a})`}>
                <path d="M23.700-39.500A46 46 0 0 1 39.500-23.700" fill="none" stroke={PAPER} stroke-width="6.500" stroke-linecap="round" />
                <path d="M46.500-27.500L45.500-10.500 31.500-20.500z" fill={PAPER} />
              </g>
            ))}
          </g>
        )}
        <g class="seats">
          <Fan x={0} y={-44} n={3} tone={GREEN.base} s={0.68} cls="upright" />
          <Fan x={42.8} y={1.2} r={-6} n={2} tone={RED.base} s={0.68} cls="upright" />
          <Fan x={0} y={46} n={4} tone={YELLOW.base} s={0.68} cls="upright" />
          <Fan x={-40.4} y={0.3} r={8} n={3} tone={BLUE.base} s={0.68} cls="upright" />
        </g>
        <Card x={0} y={1} tone={BLUE} label="0" s={0.86} cls="zero" />
      </g>
    </g>
  </Stage>
);

export const JumpInDiagram = ({ v }: { v: boolean }) => (
  <Stage story={v ? 'st-cut' : 'st-wait'}>
    <Card x={104} y={74} r={-9} tone={GREEN} label="5" s={1.35} cls="c0" />
    {v ? (
      <>
        <path class="bolt" d="M230 8L180.700 43L191.300 47.800L161 76.300L210.600 52.200L200 47.600z" fill={YELLOW.base} stroke={INK} stroke-width="3.5" stroke-linejoin="round" />
        <Card x={150} y={60} r={14} tone={GREEN} label="5" s={1.35} cls="c1" />
        <path class="rush" d="M200 92h30M196 104h22M204 80h16" stroke={PAPER} stroke-width="4" opacity=".85" />
      </>
    ) : (
      <>
        <Card x={196} y={76} r={10} tone={GREEN} label="5" s={1.05} cls="c1" />
        <path class="fence" d="M150 34v76" stroke={INK} stroke-width="7" stroke-dasharray="11 8" />
      </>
    )}
    {/* Whose turn it is: the lit dot walks round, or leaps to whoever cut in. */}
    {[0, 1, 2].map((i) => (
      <circle key={i} cx={22 + i * 20} cy={24} r="7.5" fill="none" stroke={PAPER} stroke-width="3" />
    ))}
    <circle class="lit" cx={22} cy={24} r="7.5" fill={YELLOW.base} stroke={INK} stroke-width="3" />
  </Stage>
);

export const DrawMatchDiagram = ({ v }: { v: boolean }) => (
  <Stage story={v ? 'st-search' : 'st-one'}>
    <Pile x={36} y={70} />
    {v ? (
      <>
        <Card x={90} y={72} r={-4} tone={RED} label="3" s={0.95} cls="c0" />
        <Card x={124} y={68} r={1} tone={YELLOW} label="8" s={0.95} cls="c1" />
        <Card x={158} y={66} r={4} tone={RED} label="1" s={0.95} cls="c2" />
        <Card x={204} y={58} r={8} tone={BLUE} label="6" s={1.3} cls="c3" />
        <Tick x={198} y={111} ok />
        {[90, 124, 158].map((x, i) => (
          <g key={x} transform={`translate(${x} 114)`} opacity=".7">
            <path class={`x${i}`} d="M-6-6L6 6M6-6L-6 6" stroke={INK} stroke-width="4" />
          </g>
        ))}
      </>
    ) : (
      <>
        <Arrow d="M74 68H112" tip={[112, 68, 0]} color={PAPER} cls="a0" />
        <Card x={156} y={66} r={5} tone={RED} label="3" s={1.3} cls="c0" />
        <g transform="translate(212 67)">
          <text class="dg-num count" y="9" font-size="26" text-anchor="middle" fill={PAPER} stroke={INK} stroke-width="6" paint-order="stroke">
            1
          </text>
        </g>
      </>
    )}
  </Stage>
);

export const ForcePlayDiagram = ({ v }: { v: boolean }) => (
  <Stage story={v ? 'st-must' : 'st-keep'}>
    {v ? (
      <>
        <Pile x={52.5} y={69.8} s={1.56} />
        <Arrow d="M72 55.700Q109 2 152 37" tip={[151, 36, 41, 0.76]} cls="a0" />
        <path class="spot" d="M130 104L180 80 234 98 184 124z" fill={INK} opacity=".35" />
        <Card x={181.6} y={75.2} r={-6} tone={GREEN} label="4" s={1.19} cls="c0" />
        <path class="sparks" d="M146 97.700l-11-3.700M148.500 110.500l-11.300 4.500M214.500 92.800l11-5M218 107.500l9.300 2.300" stroke={YELLOW.base} stroke-width="5" />
        {/* The drawn card, seen only in flight: it lands exactly on the one above. */}
        <g class="fly-x">
          <g class="fly-y">
            <Card x={181.6} y={75.2} r={-6} tone={GREEN} label="4" s={1.19} cls="flier" />
          </g>
        </g>
      </>
    ) : (
      <>
        <Pile x={38} y={53} />
        <Arrow d="M68 62H96" tip={[95.5, 62, 0, 0.81]} color={PAPER} cls="a0" />
        <Arrow d="M148 62H176" tip={[175.5, 62, 0, 0.81]} color={PAPER} cls="a1" />
        <Card x={126.8} y={61.2} r={-4} tone={GREEN} label="4" s={0.81} cls="c0" />
        <Fan x={209.2} y={61.9} r={-90} n={5} tone={RED.dark} s={0.95} cls="hand" />
      </>
    )}
  </Stage>
);

export const BluffingDiagram = ({ v }: { v: boolean }) => (
  <Stage story={v ? 'st-inspect' : 'st-lock'}>
    {v ? (
      <>
        <Card x={118} y={74} r={14} tone={RED} label="7" s={1.12} cls="c1" />
        <Card x={76} y={68} r={-7} tone="wild" label="+4" s={1.45} cls="c0" />
        <clipPath id="lens-glass">
          <circle r="28" />
        </clipPath>
        <g transform="translate(164 56)">
          <g class="lens">
            <circle r="30" fill="#dff3ff" opacity=".28" />
            {/* What the glass finds, once the eye makes room for it. */}
            <g clip-path="url(#lens-glass)">
              <g class="found">
                <Card x={0} y={1} r={14} tone={RED} label="7" s={1.55} />
              </g>
            </g>
            <circle r="30" fill="none" stroke={INK} stroke-width="11" />
            <circle r="30" fill="none" stroke={PAPER} stroke-width="6" />
            <path d="M22 23l24 25" stroke={INK} stroke-width="16" />
            <path d="M23 24l22 23" stroke={YELLOW.base} stroke-width="10" />
            <g class="eye">
              <path d="M-18 1c8-14 28-14 36 0-8 13-28 13-36 0z" fill={PAPER} stroke={INK} stroke-width="3" />
              <circle class="pupil" r="6.5" fill={BLUE.dark} />
            </g>
          </g>
        </g>
      </>
    ) : (
      <>
        <Card x={86} y={68} r={-5} tone="wild" label="+4" s={1.45} cls="c0" />
        <g transform="translate(166 68)">
          <g class="lock">
            <path class="shackle" d="M-15-8v-12c0-20 30-20 30 0v12" fill="none" stroke={PAPER} stroke-width="8" />
            <path d="M-25-10h50v40h-50z" fill={YELLOW.base} stroke={INK} stroke-width="4" />
            <path d="M0 3v13" stroke={INK} stroke-width="7" />
          </g>
        </g>
      </>
    )}
  </Stage>
);

/** Five cards land in a fan, one right behind the other, and the lightning strikes. */
const BlitzDiagram = () => (
  <Stage story="st-blitz">
    <path class="rush" d="M8 44h30M2 62h26M10 80h22" stroke={PAPER} stroke-width="5" opacity=".7" />
    {[RED, YELLOW, GREEN, BLUE, RED].map((tone, i) => (
      <Card key={i} x={62 + i * 24} y={70 + (i - 2) ** 2 * 3} r={(i - 2) * 11} tone={tone} label={String(i + 1)} s={1.35} cls={`c${i}`} />
    ))}
    <g transform="translate(196 52)">
      <path class="bolt" d="M10-48L-22 6h18L-12 48 26-12H6L20-48z" fill={YELLOW.base} stroke={INK} stroke-width="5" stroke-linejoin="round" />
    </g>
  </Stage>
);

const MatchDiagram = ({ v }: { v: Rules['format'] }) => (
  <Stage story={v === 'quick' ? 'st-last' : 'st-race'}>
    {v === 'quick' ? (
      <>
        <Card x={60} y={66} r={-8} tone={BLUE} label="9" s={1.35} cls="c0" />
        <Arrow d="M94 66H130" tip={[130, 66, 0]} color={PAPER} cls="a0" />
        {/* Zero is the foot of the cup, so it can jump and land. */}
        <g transform="translate(177.200 98.100) scale(.83)">
          <g class="cup">
            <g transform="translate(0 -41)">
              <path d="M-24-34h48V-8a24 24 0 0 1-48 0z" fill={YELLOW.base} stroke={INK} stroke-width="4.800" />
              <path d="M-24-26h-14c0 16 5 23 16 25M24-26h14c0 16-5 23-16 25" fill="none" stroke={INK} stroke-width="6" />
              <path d="M-6 15H6v14H-6zM-20 29h40v12h-40z" fill={YELLOW.dark} stroke={INK} stroke-width="4.800" />
              <text class="dg-num" y="-4" font-size="22" text-anchor="middle" fill={INK}>
                1
              </text>
            </g>
          </g>
          {[
            [30, -84],
            [-31, -62],
          ].map(([x, y], i) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path class={`glint g${i}`} d="M0-15L3.500-3.500 15 0 3.500 3.500 0 15-3.500 3.500-15 0-3.500-3.500z" fill={PAPER} stroke={INK} stroke-width="3" stroke-linejoin="round" />
            </g>
          ))}
        </g>
      </>
    ) : (
      <>
        <clipPath id="race-floor">
          <path d="M0 0h240v113H0z" />
        </clipPath>
        <g clip-path="url(#race-floor)">
          {[
            { x: 38, h: 26, tone: RED },
            { x: 88, h: 48, tone: BLUE },
            { x: 138, h: 74, tone: GREEN },
          ].map(({ x, h, tone }, i) => (
            <g key={x} class={`bar${i}`}>
              <rect x={x - 17} y={112 - h} width="34" height={h} fill={tone.base} stroke={INK} stroke-width="3.5" />
              <path d={`M${x - 15} ${114 - h}h30l-30 ${h * 0.6}z`} fill={tone.light} opacity=".5" />
            </g>
          ))}
        </g>
        <path class="goal" d="M14 24h150" stroke={YELLOW.base} stroke-width="4" stroke-dasharray="8 6" />
        <path d="M14 113h150" stroke={INK} stroke-width="5" />
        <g transform="translate(198 58)">
          <g class="prize">
            <path d="M-34-20h68v38H8L0 30l-8-12h-26z" fill={YELLOW.base} stroke={INK} stroke-width="4" stroke-linejoin="round" />
            <text class="dg-num" y="8" font-size="21" text-anchor="middle" fill={INK}>
              500
            </text>
          </g>
        </g>
      </>
    )}
  </Stage>
);

export const FormatDiagram = ({ v }: { v: Rules['format'] }) => (v === 'blitz' ? <BlitzDiagram /> : <MatchDiagram v={v} />);

/** Circumference of the ring whose thick stroke fills the dial. */
const DIAL = 2 * Math.PI * 19;

export const TimerDiagram = ({ v }: { v: Rules['timer'] }) => (
  <Stage story={v > 0 ? 'st-clock' : 'st-endless'}>
    <g transform="translate(120 72)" style={{ '--t': `${2.4 + v * 0.12}s`, '--left': `${((v / 30) * DIAL).toFixed(2)}px ${DIAL.toFixed(2)}px` }}>
      <g class="watch">
        <path class="knob" d="M-9-64H9v14H-9z" fill={PAPER} stroke={INK} stroke-width="4" />
        <path d="M36-50l12 11-8 8-12-11z" fill={PAPER} stroke={INK} stroke-width="4" />
        <circle r="50" fill={PAPER} stroke={INK} stroke-width="5" />
        <circle r="38" fill="#e8d8bd" />
        {v > 0 && <circle class="wedge" r="19" fill="none" stroke={v <= 10 ? RED.base : YELLOW.base} stroke-width="38" transform="rotate(-90)" />}
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M0-45v6" stroke={INK} stroke-width="3.5" transform={`rotate(${i * 30})`} />
        ))}
        {v > 0 ? (
          <text class="dg-num digits" y="11" font-size="30" text-anchor="middle" fill={PAPER} stroke={INK} stroke-width="7" paint-order="stroke" stroke-linejoin="round">
            {v}
          </text>
        ) : (
          [INK, YELLOW.base].map((color, i) => <path key={color} class={i ? 'flow' : ''} pathLength={100} d="M-16-9c-12 0-12 18 0 18C-4 9 4-9 16-9c12 0 12 18 0 18C4 9-4-9-16-9z" fill="none" stroke={color} stroke-width={i ? 3 : 7} />)
        )}
      </g>
    </g>
    {v > 0 && <path class="beat" d="M26 46h26M16 72h30M26 98h26M188 46h26M194 72h30M188 98h26" stroke={PAPER} stroke-width="5" opacity=".55" />}
  </Stage>
);
