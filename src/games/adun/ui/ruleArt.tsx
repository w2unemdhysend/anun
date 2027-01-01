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
        <Arrow d="M58 64C76.2 41.2 97.9 34.6 123.8 44.9" s={0.9} color={PAPER} cls="a0" />
        <Card x={56} y={66} r={-8} tone={BLUE} label="+2" s={1.35} cls="c0" />
        <Fan x={188} y={62} r={2} n={5} tone={RED.dark} s={1.25} cls="hand" />
        <Tick x={186} y={106} ok={false} />
      </>
    ) : v === 'same' ? (
      <>
        {/* Whatever comes later starts out from below what was there before. */}
        <Arrow d="M36 84C44.6 59.3 61.6 46.8 80.9 48.4" s={0.7} cls="a0" />
        <Arrow d="M122 60C133.9 40.7 147.9 33.5 161.8 39.3" s={0.7} cls="a1" />
        <Card x={118} y={68} r={3} tone={GREEN} label="+2" s={1.22} cls="c1" />
        <Card x={36} y={84} r={-9} tone={BLUE} label="+2" s={1.1} cls="c0" />
        <Total x={202} y={58} r={-4} text="+4" was={['+2']} />
      </>
    ) : (
      <>
        <Arrow d="M25 96C30.4 73.2 43.4 61.2 57.8 61.7" s={0.56} cls="a0" />
        <Arrow d="M87 80C93.2 56.2 106.2 43.3 120.3 42.6" s={0.56} cls="a1" />
        <Card x={152} y={63} r={5} tone="wild" label="+4" s={1.14} cls="c2" />
        <Card x={87} y={80} r={-3} tone={YELLOW} label="+2" s={0.98} cls="c1" />
        <Card x={25} y={96} r={-10} tone={BLUE} label="+2" s={0.85} cls="c0" />
        <Total x={208} y={43.4} r={-7.7} text="+8" was={['+2', '+4']} hot />
      </>
    )}
  </Stage>
);

/** One table for both cards. With the rule a seven swaps two hands, and a zero that lands on it moves all four of them. */
export const SevenZeroDiagram = ({ v }: { v: boolean }) => (
  <Stage story={v ? 'st-swap' : 'st-plain'}>
    {v && (
      <>
        {/* The swap is over by the time the picture is finished. */}
        <g opacity="0" class="swap">
          <Arrow d="M42 66C42 42.2 76.9 23 120 23C144.8 23 166.9 29.4 181.1 39.3" s={0.86} color={PAPER} cls="two" />
          <Arrow d="M198 66C198 89.8 163.1 109 120 109C95.2 109 73.1 102.6 58.9 92.7" s={0.86} color={PAPER} cls="two" />
        </g>
        <Arrow d="M42 66C42 48.6 60.8 33.6 87.8 26.8" s={0.8} color={PAPER} cls="ring" />
        <Arrow d="M120 23C144.8 23 166.9 29.4 181.1 39.3" s={0.8} color={PAPER} cls="ring" />
        <Arrow d="M198 66C198 83.4 179.2 98.4 152.2 105.2" s={0.8} color={PAPER} cls="ring" />
        <Arrow d="M120 109C95.2 109 73.1 102.6 58.9 92.7" s={0.8} color={PAPER} cls="ring" />
      </>
    )}
    <g opacity={v ? 1 : 0.55}>
      <Fan x={42} y={66} n={3} tone={RED.base} s={0.8} cls="red" />
      <Fan x={120} y={23} n={3} tone={GREEN.base} s={0.8} cls="green" />
      <Fan x={198} y={66} n={3} tone={BLUE.base} s={0.8} cls="blue" />
      <Fan x={120} y={109} n={3} tone={YELLOW.base} s={0.8} cls="yellow" />
      <Card x={106} y={67} r={-10} tone={YELLOW} label="7" s={0.8} cls="seven" />
      <Card x={134} y={66} r={9} tone={BLUE} label="0" s={0.8} cls="zero" />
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
    {!v && <Arrow d="M34 62C52.4 43.6 81.3 34.7 110.8 41.6" s={0.95} color={PAPER} cls="a0" />}
    <Pile x={34} y={62} />
    {v ? (
      <>
        <Card x={90} y={72} r={-4} tone={RED} label="3" s={0.95} cls="c0" turns />
        <Card x={124} y={68} r={1} tone={YELLOW} label="8" s={0.95} cls="c1" turns />
        <Card x={158} y={66} r={4} tone={RED} label="1" s={0.95} cls="c2" turns />
        <Card x={204} y={58} r={8} tone={BLUE} label="6" s={1.3} cls="c3" turns />
        <Tick x={198} y={111} ok />
        {[90, 124, 158].map((x, i) => (
          <g key={x} transform={`translate(${x} 114)`} opacity=".7">
            <path class={`x${i}`} d="M-6-6L6 6M6-6L-6 6" stroke={INK} stroke-width="4" />
          </g>
        ))}
      </>
    ) : (
      <>
        <Card x={156} y={66} r={5} tone={RED} label="3" s={1.3} cls="c0" turns />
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
        <Arrow d="M46 60C68.4 42.9 100.3 33.6 132.3 42.9" s={0.95} cls="a0" />
        <Pile x={46} y={60} s={1.24} />
        {/* What lies on the table, and the drawn card that fits it. */}
        <Card x={185} y={77} r={13} tone={BLUE} label="4" s={1.24} cls="under" />
        <Card x={181} y={74} r={-6} tone={GREEN} label="4" s={1.24} cls="c0" turns />
        <path class="sparks" d="M146 92l-11-4.500M147 107l-10.500 5M221 72l11-4.500M222 88l10.500 3" stroke={YELLOW.base} stroke-width="5" />
      </>
    ) : (
      <>
        <Arrow d="M34 62C50.5 38 87.2 23 123.2 38.1" s={0.9} color={PAPER} cls="a0" />
        <Pile x={34} y={62} />
        {/* The own hand. It opens where the drawn card slides in. */}
        <Card x={135.7} y={80.7} r={-27} tone={RED} label="2" s={0.88} cls="h0" />
        <Card x={158.1} y={64.1} r={-9} tone={GREEN} label="4" s={0.88} cls="c0" turns />
        <Card x={184.5} y={73.0} r={9} tone={YELLOW} label="7" s={0.88} cls="h1" />
        <Card x={208.3} y={80.7} r={27} tone={BLUE} label="1" s={0.88} cls="h2" />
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
        {/* Nothing is left where the last card was. */}
        <rect x="-18" y="-28" width="36" height="55" rx="6" fill={INK} fill-opacity=".16" stroke={INK} stroke-opacity=".5" stroke-width="2.500" stroke-dasharray="7 5" transform="translate(35 85) rotate(-10)" />
        <Arrow d="M35 85C39.3 55.2 54.2 39.1 71.2 41.6" s={0.8} color={PAPER} cls="a0" />
        <Card x={109} y={73} r={13} tone={RED} label="9" s={1.18} cls="under" />
        <Card x={104} y={71} r={-6} tone={BLUE} label="9" s={1.18} cls="c0" />
        {/* Zero is the foot of the cup, so it can jump and land. */}
        <g transform="translate(187 101) scale(.86)">
          <g transform="translate(0 -44)">
            <path class="rays" d="M-43-30l-8-6M-48-4h-9M-41 21l-8 6M43-30l8-6M48-4h9M41 21l8 6" stroke={PAPER} stroke-width="5" />
          </g>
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
