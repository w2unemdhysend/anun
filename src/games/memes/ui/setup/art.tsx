import { BLUE, GREEN, INK, PAPER, RED, YELLOW } from '../../../../ui/diagrams';
import type { Mode, Rules } from '../../engine';
import { Burst, EMBER, Hidden, IRON, Mark, MOTIFS, Pawn, Pic, Scene, TimePlate } from './pieces';

/** One picture for every rule of MemeForge. Each shows what the setting does, and another one when it is changed. */

/** Two bent arrows that chase each other. */
const Round = ({ x, y, s = 1, tone = YELLOW.base }: { x: number; y: number; s?: number; tone?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <g class="turn">
      {[0, 180].map((a) => (
        <path key={a} d="M-17-5A18 18 0 0 1 9-15.500L12-21 21-7.500 5-5.500 7-10A12 12 0 0 0-11-3.500z" transform={`rotate(${a})`} fill={tone} stroke={INK} stroke-width="3" stroke-linejoin="round" />
      ))}
    </g>
  </g>
);

export const ModeArt = ({ mode }: { mode: Mode }) => (
  <Scene story={mode} wide>
    {mode === 'mix' &&
      ([
        [48, RED, 'mug', -5],
        [120, BLUE, 'cat', 2],
        [192, GREEN, 'toast', 6],
      ] as const).map(([x, tone, of, r], i) => (
        <g key={of}>
          <Pawn x={x} y={96} tone={tone} />
          <Pic x={x} y={42} r={r} s={1.24} of={of} words={tone.base} cls="lift" i={i} />
        </g>
      ))}
    {mode === 'topic' && (
      <>
        <path d="M52 32v20M120 32v20M188 32v20" stroke={INK} stroke-width="3" />
        <path d="M22 9h196l-9 13 9 13H22l9-13z" fill={INK} transform="translate(0 4)" />
        <path d="M22 9h196l-9 13 9 13H22l9-13z" fill={YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
        <path d="M62 22h34M106 22h18M134 22h44" stroke={INK} stroke-width="6" />
        {([
          [52, 'fish'],
          [120, 'cactus'],
          [188, 'duck'],
        ] as const).map(([x, of], i) => (
          <Pic key={of} x={x} y={78} s={1.25} of={of} words={YELLOW.dark} cls="swing" i={i} />
        ))}
      </>
    )}
    {mode === 'same' && (
      <>
        <Pic x={120} y={60} s={2.1} of="cat" words={null} />
        {([
          [40, 34, RED, 'M-34-14h64v11l12 6-12 3v8h-64z'],
          [200, 30, BLUE, 'M34-14h-64v9l-13 7 13 3v9h64z'],
          [204, 88, GREEN, 'M34-14h-64v6l-13 4 13 6v12h64z'],
        ] as const).map(([x, y, tone, d], i) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <g class="say" style={{ '--i': i }}>
              <path d={d} fill={INK} transform="translate(0 4)" />
              <path d={d} fill={tone.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
              <path d={i === 1 ? 'M-20-3h42M-20 6h26' : 'M-24-3h42M-24 6h26'} stroke={PAPER} stroke-width="5" />
            </g>
          </g>
        ))}
        <path d="M98 93h44" stroke={INK} stroke-width="7" />
      </>
    )}
    {mode === 'relay' && (
      <>
        <Pic x={56} y={46} s={1.6} r={-4} of="toast" words={null}>
          <path d="M-15-12.500h30" stroke={INK} stroke-width="7.500" />
          <path d="M-14-12.500h28" stroke={YELLOW.light} stroke-width="5" />
        </Pic>
        <path d="M100 50h22V39l22 18-22 18V64h-22z" fill={INK} transform="translate(0 4)" />
        <path class="pass" d="M100 50h22V39l22 18-22 18V64h-22z" fill={PAPER} stroke={INK} stroke-width="3" stroke-linejoin="round" />
        <Pic x={188} y={46} s={1.6} r={4} of="toast" words={null}>
          <path d="M-15-12.500h30" stroke={INK} stroke-width="7.500" />
          <path d="M-14-12.500h28" stroke={YELLOW.light} stroke-width="5" />
          <path class="write" pathLength={100} d="M-15 17.500h30" stroke={BLUE.base} stroke-width="5.500" />
        </Pic>
        <Pawn x={30} y={96} s={0.95} tone={YELLOW} />
        <Pawn x={214} y={96} s={0.95} tone={BLUE} />
      </>
    )}
    {mode === 'relax' && (
      <>
        <path d="M30 118V22M210 118V22" stroke={INK} stroke-width="13" stroke-linecap="round" />
        <path d="M30 116V24M210 116V24" stroke="#8a5a34" stroke-width="7" stroke-linecap="round" />
        <g class="rock">
          <path d="M33 32C60 48 74 74 92 84M207 32C180 48 166 74 148 84M33 32C70 44 84 60 96 70M207 32C170 44 156 60 144 70" fill="none" stroke={INK} stroke-width="3" />
          <Pic x={120} y={56} r={-3} s={1.45} of="cat" rest />
          <path d="M62 58C80 122 160 122 178 58 158 86 82 86 62 58z" fill={YELLOW.base} stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
          <path d="M82 76l9 17M99 81.500l5 20M120 83v21M141 81.500l-5 20M158 76l-9 17" stroke={RED.base} stroke-width="6" />
        </g>
      </>
    )}
  </Scene>
);

/** One meme for every round, dealt like a hand of cards. */
export const RoundsArt = ({ n }: { n: number }) => {
  const step = n > 1 ? Math.min(24, 62 / (n - 1)) : 0;
  const turn = n > 1 ? Math.min(11, 44 / (n - 1)) : 0;
  return (
    <Scene story="rounds">
      {Array.from({ length: n }, (_, i) => {
        const at = i - (n - 1) / 2;
        return <Pic key={i} i={i} cls="deal" x={76 + at * step} y={52 + Math.abs(at) ** 2 * (n > 5 ? 0.9 : 2)} r={at * turn - (n === 1 ? 4 : 0)} s={n === 1 ? 1.75 : 1.4} of={MOTIFS[(i + 5) % MOTIFS.length]!} />;
      })}
      <Burst x={132} y={92} s={1.15} r={6} text={String(n)} tone={RED} cls="throb" />
    </Scene>
  );
};

/** A caption is being written, and a wedge of the dial shows how long that may take. */
export const WriteArt = ({ s }: { s: number }) => {
  const a = (s / 300) * Math.PI * 2;
  return (
    <Scene story="write">
      <Pic x={62} y={56} r={-4} s={1.95} of="duck" words={null}>
        <path class="write" pathLength={100} d="M-16 17.500h32" stroke={INK} stroke-width="5" />
      </Pic>
      <g transform="translate(84 91)">
        <g class="pencil">
          <path d="M0 0l3-14L36-50l12 11L14-4z" fill={INK} opacity=".3" transform="translate(3 5)" />
          <path d="M0 0l3-14L36-50l12 11L14-4z" fill={YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
          <path d="M0 0l3-14 11 10z" fill="#ffd9a8" stroke={INK} stroke-width="3" stroke-linejoin="round" />
          <path d="M31-44.500l12 11 5-5.500L36-50z" fill={RED.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
        </g>
      </g>
      <g transform="translate(133 72)">
        <circle cy="3" r="23" fill={INK} />
        <circle r="22" fill={PAPER} stroke={INK} stroke-width="3.500" />
        {s < 300 ? <path d={`M0 0V-17A17 17 0 ${s > 150 ? 1 : 0} 1 ${(Math.sin(a) * 17).toFixed(1)} ${(-Math.cos(a) * 17).toFixed(1)}z`} fill={s <= 60 ? RED.base : s <= 120 ? EMBER : GREEN.base} /> : <circle r="17" fill={GREEN.base} />}
        <path class="hand" d="M0 3V-16" stroke={INK} stroke-width="3.500" stroke-linecap="round" />
        <circle r="3.500" fill={INK} />
      </g>
      <TimePlate x={130} y={105} sec={s} />
    </Scene>
  );
};

/** Five marks under a meme. The clock above says how long there is to choose. */
export const RateArt = ({ s }: { s: number }) => (
  <Scene story="rate">
    <Pic x={62} y={40} r={-4} s={1.5} of="fish" />
    <TimePlate x={128} y={36} sec={s} s={1.05} />
    <path d="M104 56h48" stroke={INK} stroke-width="9" stroke-linecap="round" />
    <path d={`M104 56h${(48 * s) / 30}`} stroke={s <= 10 ? RED.light : YELLOW.base} stroke-width="4.500" stroke-linecap="round" />
    {([1, 2, 3, 4, 5] as const).map((n) => (
      <Mark key={n} n={n} i={n} x={19 + (n - 1) * 30.500} y={n === 4 ? 92 : 97} s={n === 4 ? 1.28 : 0.98} cls={n === 4 ? 'chosen' : ''} />
    ))}
  </Scene>
);

/** What else lies there to be taken, or the bolts that hold the one picture there is. */
export const SwapsArt = ({ n }: { n: number }) => (
  <Scene story="swaps">
    {n === 0 ? (
      <>
        <Pic x={80} y={58} s={2.150} of="cactus" />
        {[[-46, -37], [46, -37], [-46, 40], [46, 40]].map(([x, y]) => (
          <g key={`${x}${y}`} transform={`translate(${80 + x!} ${58 + y!})`}>
            <circle cy="2" r="8.500" fill={INK} />
            <circle r="7.500" fill={IRON.light} stroke={INK} stroke-width="2.500" />
            <path d="M-4-2.500l8 5" stroke={INK} stroke-width="3" />
          </g>
        ))}
      </>
    ) : (
      <>
        {[4, 3, 2, 1, 0].slice(-n).map((back) => (
          <Hidden key={back} x={110 + back * 6} y={46 + back * 5 - (n > 3 ? 8 : 0)} r={4 + back * 3} s={1.25} tone={back % 2 ? BLUE : RED} />
        ))}
        <Pic x={48} y={56} r={-6} s={1.55} of="cactus" cls="go" />
        <Round x={82} y={84} s={1.15} />
        {n === 9 ? (
          <g transform="translate(130 96)">
            <path d="M-26-15h52a4 4 0 0 1 4 4v22a4 4 0 0 1-4 4h-52a4 4 0 0 1-4-4v-22a4 4 0 0 1 4-4z" fill={INK} />
            <path d="M0 0c-6-8-9-9-13-9a9 9 0 0 0 0 18c4 0 7-1 13-9s9-9 13-9a9 9 0 0 1 0 18c-4 0-7-1-13-9z" fill="none" stroke={YELLOW.light} stroke-width="4.500" />
          </g>
        ) : (
          <Burst x={132} y={94} s={1.05} r={5} text={String(n)} tone={GREEN} cls="throb" />
        )}
      </>
    )}
  </Scene>
);

/** Whose it was and what it got: straight away, or for all of them together. */
export const RevealArt = ({ v }: { v: Rules['reveal'] }) => (
  <Scene story={`reveal-${v}`}>
    {v === 'each' ? (
      <>
        <Pic x={62} y={48} r={-3} s={1.75} of="mug" />
        <Pawn x={126} y={44} s={1.25} tone={BLUE} cls="come" />
        {([4, 5, 5] as const).map((n, i) => (
          <Mark key={i} n={n} x={34 + i * 32} y={98} s={1.15} cls="pop" i={i} />
        ))}
      </>
    ) : (
      <>
        <Hidden x={32} y={42} r={-6} s={1.02} tone={RED} cls="wait" />
        <Hidden x={80} y={36} r={1} s={1.02} tone={BLUE} cls="wait" i={1} />
        <Hidden x={128} y={42} r={7} s={1.02} tone={GREEN} cls="wait" i={2} />
        <path d="M22 118v-16h36V84h44v24h36v10z" fill={INK} transform="translate(0 2)" />
        <path d="M22 118v-15h37v15zM101 118v-9h37v9z" fill={IRON.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
        <path d="M59 118V88h42v30z" fill={YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
        <path d="M80 93l3.500 7 7.500 1-5.500 5 1.500 7.500-7-3.600-7 3.600 1.500-7.500-5.500-5 7.500-1z" fill={PAPER} stroke={INK} stroke-width="2.500" stroke-linejoin="round" />
      </>
    )}
  </Scene>
);

/** Three rounds and what they bring. */
export const FinaleArt = ({ on }: { on: boolean }) => {
  const stack = (x: number, coins: number, gold: boolean) =>
    Array.from({ length: coins }, (_, i) => (
      <g key={`${x}.${i}`} transform={`translate(${x} ${102 - i * 12})`}>
        <path d="M-19-5v8c0 4 8 7 19 7s19-3 19-7v-8z" fill={gold ? YELLOW.dark : IRON.dark} stroke={INK} stroke-width="3" />
        <ellipse cy="-5" rx="19" ry="7" fill={gold ? YELLOW.base : IRON.light} stroke={INK} stroke-width="3" />
      </g>
    ));
  return (
    <Scene story="finale">
      {stack(30, 3, false)}
      {stack(76, 3, false)}
      {stack(124, on ? 6 : 3, on)}
      {on && <Burst x={92} y={34} s={1.35} r={-7} text="×2" tone={RED} cls="throb" />}
      {!on && <path d="M12 52h134" stroke={PAPER} stroke-width="4" stroke-dasharray="9 7" opacity=".75" />}
    </Scene>
  );
};

/** The memes ride on by themselves, or wait for the button of whoever owns the room. */
export const PaceArt = ({ v }: { v: Rules['pace'] }) => (
  <Scene story={`pace-${v}`}>
    {v === 'auto' ? (
      <>
        <g class="ride">
          <Pic x={-34} y={50} s={1.25} of="toast" />
          <Pic x={42} y={50} s={1.25} of="cat" />
          <Pic x={118} y={50} s={1.25} of="fish" />
          <Pic x={194} y={50} s={1.25} of="toast" />
        </g>
        <path d="M-60 82h280v24H-60z" fill={INK} />
        <path d="M-60 80h280v5H-60z" fill={IRON.light} />
        {Array.from({ length: 11 }, (_, i) => (
          <g key={i} transform={`translate(${-52 + i * 26} 95)`}>
            <g class="roll">
              <circle r="8" fill={IRON.base} stroke={IRON.light} stroke-width="2.500" />
              <path d="M0-6V6" stroke={IRON.light} stroke-width="2.500" />
            </g>
          </g>
        ))}
      </>
    ) : (
      <>
        <Pawn x={46} y={64} s={1.75} tone={BLUE} crown />
        <path d="M84 110l7-24h46l7 24z" fill={IRON.base} stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
        <path d="M91 86h46l2 7H89z" fill={IRON.light} />
        <g class="press">
          <path d="M97 84V74h34v10z" fill={RED.dark} stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
          <ellipse cx="114" cy="74" rx="17" ry="7" fill={RED.base} stroke={INK} stroke-width="3.500" />
        </g>
        <path class="tap" d="M66 92c8 6 20-2 26-14 3-6 8-10 14-9 5 1 6 6 2 8l-7 4c-6 14-20 28-36 25z" fill="#ffd9a8" stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
        <path class="ring" d="M114 56V44M94 60l-7-10M134 60l7-10" stroke={PAPER} stroke-width="5" stroke-linecap="round" />
      </>
    )}
  </Scene>
);

export const LateArt = ({ on }: { on: boolean }) => (
  <Scene story="late">
    <path d="M44 116V12h76v104z" fill={INK} />
    <path d="M36 114h92" stroke={INK} stroke-width="8" stroke-linecap="round" />
    {on ? (
      <>
        <path d="M52 112V20h60v92z" fill="#ffc65c" />
        <path d="M52 112V20h60z" fill={YELLOW.light} opacity=".8" />
        <Pawn x={82} y={84} s={1.18} tone={GREEN} cls="enter">
          <path d="M14 12l12-16" stroke={INK} stroke-width="12" stroke-linecap="round" />
          <path d="M14 12l12-16" stroke="#ffd9a8" stroke-width="6" stroke-linecap="round" />
        </Pawn>
        <path d="M52 112V20L24 8v112z" fill="#a8642a" stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
        <path d="M46 40V26l-15-6v14zM46 98V58L31 54v48z" fill="#7c4a20" />
        <circle cx="45" cy="70" r="3" fill={YELLOW.base} />
      </>
    ) : (
      <>
        <path d="M52 112V20h60v92z" fill="#a8642a" />
        <path d="M60 28h44v28H60zM60 64h44v40H60z" fill="#7c4a20" />
        <path d="M74 66v-8a8.500 8.500 0 0 1 17 0v8" fill="none" stroke={INK} stroke-width="10" />
        <path d="M74 66v-8a8.500 8.500 0 0 1 17 0v8" fill="none" stroke={IRON.light} stroke-width="4.500" />
        <path d="M65 64h35v27H65z" fill={YELLOW.base} stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
        <path d="M82.500 73v8" stroke={INK} stroke-width="6" stroke-linecap="round" />
        <Pawn x={142} y={92} s={0.95} tone={GREEN} />
      </>
    )}
  </Scene>
);

/** A piece of film: the same duck, three moments. */
const Film = ({ x, y, r = 0, s = 1 }: { x: number; y: number; r?: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-26-58h52V58h-52z" fill={INK} />
    <path d="M-20.500-54v108M20.500-54v108" stroke={PAPER} stroke-width="5" stroke-dasharray="6 6" />
    {[-37, 0, 37].map((y0, i) => (
      <g key={y0} transform={`translate(0 ${y0})`}>
        <path d="M-15-16h30v32h-30z" fill={[BLUE.base, '#63b8f0', BLUE.base][i]} />
        <path d="M-15 11h30v5h-30z" fill={GREEN.dark} />
        <g class="hop" style={{ '--i': i }} transform={`translate(${[-3, 0, 3][i]} ${[4, -4, 4][i]})`}>
          <path d="M-9 7C-9 1-5 0 0 0c4 0 6-1 8-4 2 5 1 11-2 11z" fill={YELLOW.dark} />
          <circle cx="0" cy="-4" r="5.500" fill={YELLOW.base} />
          <path d="M-5-4.500l-6 2 6 2z" fill={EMBER} />
        </g>
      </g>
    ))}
  </g>
);
export const MovingArt = ({ v }: { v: Rules['moving'] }) => (
  <Scene story="moving">
    {v === 'still' && (
      <>
        <path d="M80 8L44 30M80 8l36 22" stroke={INK} stroke-width="3" />
        <circle cx="80" cy="8" r="5" fill={IRON.light} stroke={INK} stroke-width="2.500" />
        <Pic x={80} y={66} s={1.950} of="duck" />
      </>
    )}
    {v === 'moving' && (
      <>
        <Film x={62} y={60} r={-7} s={1.02} />
        <g transform="translate(120 66)">
          <circle cy="3.500" r="23" fill={INK} />
          <circle r="22" fill={RED.base} stroke={INK} stroke-width="3.500" />
          <path d="M-7-11l18 11-18 11z" fill={PAPER} />
        </g>
      </>
    )}
    {v === 'all' && (
      <>
        <Film x={118} y={60} r={8} s={0.98} />
        <Pic x={56} y={62} r={-5} s={1.6} of="cactus" />
      </>
    )}
  </Scene>
);

/** An instant camera. What somebody has put into the game lies in front of it. */
export const OwnArt = ({ n }: { n: number }) => (
  <Scene story="own">
    <g class={n ? 'out' : ''}>
      {n > 0 ? (
        <>
          <path d="M48 58h64v58H48z" fill={PAPER} stroke={INK} stroke-width="3" />
          <path d="M54 58h52v44H54z" fill={GREEN.base} />
          <path d="M106 58v44H70z" fill="#000" opacity=".1" />
          {/* Somebody's dog, slightly out of focus. */}
          <path d="M66 102c0-10 4-14 4-20 0-8 5-12 11-12s11 4 11 12c0 6 4 10 4 20z" fill="#a8642a" />
          <path d="M71 74c-6-1-9 3-9 10 0 4 4 5 7 2zM91 74c6-1 9 3 9 10 0 4-4 5-7 2z" fill="#6b3a14" />
          <circle cx="77" cy="83" r="2" fill={INK} />
          <circle cx="86" cy="83" r="2" fill={INK} />
          <path d="M78 89h7l-3.500 3.500z" fill={INK} />
        </>
      ) : (
        <path d="M50 60h60v54H50z" fill="none" stroke={PAPER} stroke-width="4" stroke-dasharray="9 7" opacity=".8" />
      )}
    </g>
    <path d="M30 14h100a6 6 0 0 1 6 6v38a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z" fill={INK} transform="translate(0 4)" />
    <path d="M30 14h100a6 6 0 0 1 6 6v38a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z" fill={PAPER} stroke={INK} stroke-width="3.500" />
    <path d="M24 46h112v12a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6z" fill={IRON.base} stroke={INK} stroke-width="3.500" />
    <path d="M44 59h72" stroke={INK} stroke-width="5" stroke-linecap="round" />
    <circle cx="80" cy="34" r="19" fill={IRON.dark} stroke={INK} stroke-width="3.500" />
    <circle cx="80" cy="34" r="11" fill={BLUE.dark} stroke={INK} stroke-width="3" />
    <path d="M74 31a7 7 0 0 1 6-4.500" fill="none" stroke={BLUE.light} stroke-width="3" stroke-linecap="round" />
    <path d="M108 20h20v13h-20z" fill={YELLOW.light} stroke={INK} stroke-width="3" stroke-linejoin="round" />
    <circle cx="41" cy="27" r="6" fill={RED.base} stroke={INK} stroke-width="3" />
  </Scene>
);

/** Slips of paper in a hat. */
const SLIPS = [
  [80, 38, 2, PAPER],
  [58, 44, -16, YELLOW.light],
  [103, 43, 15, '#ffd9a8'],
  [44, 54, -30, PAPER],
  [117, 53, 30, YELLOW.light],
] as const;
export const TopicsArt = ({ n }: { n: number }) => (
  <Scene story="topics">
    <ellipse cx="80" cy="66" rx="66" ry="16" fill={IRON.base} stroke={INK} stroke-width="3.500" />
    <ellipse cx="80" cy="66" rx="51" ry="10" fill={INK} />
    {SLIPS.slice(0, Math.min(n, 5))
      .reverse()
      .map(([x, y, r, c]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${r})`}>
          <g class={x === 80 ? 'draw' : ''}>
            <path d="M-15-28h30v56h-30z" fill={c} stroke={INK} stroke-width="3" stroke-linejoin="round" />
            <path d="M-8-17H8M-8-8H4" stroke={INK} stroke-width="4.500" />
          </g>
        </g>
      ))}
    <path d="M28 66c4 8 100 8 104 0l-9 45c-2 8-84 8-86 0z" fill={IRON.dark} stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
    <path d="M29.500 75c18 9 83 9 101 0l-3 14c-17 8-78 8-95 0z" fill={RED.base} stroke={INK} stroke-width="3" />
    <path d="M14 66a66 16 0 0 0 132 0h-15a51 10 0 0 1-102 0z" fill={IRON.light} stroke={INK} stroke-width="3.500" stroke-linejoin="round" />
  </Scene>
);
