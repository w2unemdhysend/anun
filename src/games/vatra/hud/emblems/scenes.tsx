import type { ComponentChildren, JSX } from 'preact';
import type { ModuleId } from '../../modes/modules';
import { disc, FLAME, put, SKULL, EYES, TONGUE } from './shapes';

/**
 * The pictures on the altar, one for each module: cut out of dark stone, layer behind layer, with one light in each.
 * A grid of 240 by 150, and nothing that matters near the edges: narrow screens cut them.
 */
const Sky = ({ id, up, down, x, y, r, light }: { id: string; up: string; down: string; x: number; y: number; r: number; light: string }) => (
  <>
    <defs>
      <linearGradient id={`vs-${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color={up} />
        <stop offset="1" stop-color={down} />
      </linearGradient>
      <radialGradient id={`vl-${id}`} gradientUnits="userSpaceOnUse" cx={x} cy={y} r={r}>
        <stop offset="0" stop-color={light} stop-opacity="0.95" />
        <stop offset="0.35" stop-color={light} stop-opacity="0.38" />
        <stop offset="1" stop-color={light} stop-opacity="0" />
      </radialGradient>
    </defs>
    <path d="M0 0H240V150H0Z" fill={`url(#vs-${id})`} />
    <path d="M0 0H240V150H0Z" fill={`url(#vl-${id})`} />
  </>
);
const Fire = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <>
    <circle cx={x} cy={y} r={34 * k} fill="url(#ve-glow)" />
    <path d={put(FLAME, x, y, k)} fill="#ff8a32" />
    <path d={put(TONGUE, x, y + 3 * k, k * 0.75)} fill="#ffe2a6" />
  </>
);
/** Somebody small with a cloak, so one sees how large the rest is. */
const Hero = ({ x, y, k = 1, lit = '#ffb24a' }: { x: number; y: number; k?: number; lit?: string }) => (
  <>
    <path d={put('M0 -17C2.500 -17 3.500 -14.500 3 -12L6 -9 8 3 5 2 6 9 -6 9 -5 2 -8 3 -6 -9 -3 -12C-3.500 -14.500 -2.500 -17 0 -17Z', x, y, k)} fill="#0b0c0f" />
    <path d={put('M3 -12L6 -9 8 3 6.500 2.500 4.500 -8 1.500 -11Z', x, y, k)} fill={lit} />
  </>
);
const Dead = ({ x, y, k = 1, rim = '#3a3f4a' }: { x: number; y: number; k?: number; rim?: string }) => (
  <>
    <path d={put('M-1 -15C2 -15.500 3.500 -13 2.500 -10.500L5 -8 6 -1 9 -4 10 -2.500 6 3 3.500 1 4 9 1.500 9 0.500 3 -1.500 9 -4 9 -3 1 -6 2 -8.500 -4 -7 -5 -5 -1 -4 -8 -2 -10C-3.500 -12 -3 -14.500 -1 -15Z', x, y, k)} fill="#0c0d11" stroke={rim} stroke-width="0.7" />
    <path d={put('M-1.800 -12.800L-0.400 -12.800 -0.400 -11.600 -1.800 -11.600ZM0.600 -12.800L2 -12.800 2 -11.600 0.600 -11.600Z', x, y, k)} fill="#ff7a2a" />
  </>
);

const arch = (x: number, w: number, foot: number, head: number): string => `M${x - w} ${foot}V${head + w}C${x - w} ${head + w * 0.35} ${x - w * 0.45} ${head} ${x} ${head - w * 0.25}C${x + w * 0.45} ${head} ${x + w} ${head + w * 0.35} ${x + w} ${head + w}V${foot}Z`;

const SCENES: Record<ModuleId, ComponentChildren> = {
  // A gate between two dark walls, and light behind it.
  expedition: (
    <>
      <Sky id="expedition" up="#0b0d12" down="#241911" x={120} y={78} r={105} light="#e08a3a" />
      <path d={arch(120, 34, 122, 34)} fill="#e9a24e" opacity="0.55" />
      <path d={arch(120, 21, 118, 52)} fill="#ffdc9c" opacity="0.7" />
      <path d="M99 118L108 74H132L141 118Z" fill="#fff0cb" opacity="0.28" />
      <path fill="#1a1c21" fill-rule="evenodd" d={`M58 0H182V150H58Z${arch(120, 34, 150, 34)}`} />
      <path d="M86 64L70 58V66L86 72ZM154 64L170 58V66L154 72ZM93 45L80 34 76 41 88 51ZM147 45L160 34 164 41 152 51ZM114 25L112 9H128L126 25Z" fill="#2b2f37" />
      <path d="M0 0H64L58 150H0ZM240 0H176L182 150H240Z" fill="#101216" />
      <path d="M22 0H40V150H18ZM218 0H200V150H222Z" fill="#1c1f25" />
      <path d="M36 0H40V150H36ZM204 0H200V150H204Z" fill="#8a5a2c" opacity="0.6" />
      <path d="M72 124H168L176 132H64ZM62 134H178L188 143H52ZM48 145H192L200 150H40Z" fill="#22252b" />
      <path d="M72 124H168L169 126H71ZM62 134H178L179 136H61Z" fill="#b8763a" opacity="0.7" />
      <Fire x={48} y={92} k={0.7} />
      <Fire x={192} y={92} k={0.7} />
      <path d="M42 100H54L51 106H45ZM186 100H198L195 106H189Z" fill="#30343c" />
      <Hero x={120} y={117} k={1.1} lit="#ffd08a" />
    </>
  ),
  // A road over bridges and hills, and a small fire at the end of every stretch.
  drift: (
    <>
      <Sky id="drift" up="#0a0d15" down="#26313c" x={172} y={50} r={88} light="#d9a860" />
      <path d="M0 66L30 52 58 62 84 44 118 58 150 40 178 54 206 42 240 56V150H0Z" fill="#1d242e" />
      <path d="M160 48L166 28H172L178 50ZM167 28L169 20 171 28Z" fill="#141a22" />
      <Fire x={169} y={20} k={0.34} />
      <path d="M0 88L36 74 70 84 112 72 150 82 196 70 240 82V150H0Z" fill="#171c24" />
      <path d="M100 84L108 58H117L124 86ZM109 58L112.500 48 116 58Z" fill="#10141a" />
      <Fire x={112.500} y={48} k={0.55} />
      <path d="M172 54C150 60 160 68 142 74 124 80 132 90 104 98 76 106 96 124 60 150H132C136 126 124 112 140 102 156 92 148 82 160 75 172 68 160 62 176 54Z" fill="#8c7450" />
      <path d="M173 54C156 60 166 68 150 75 134 82 142 92 120 101 100 110 118 126 94 150H102C122 126 108 111 126 103 148 93 140 82 154 76 170 68 160 61 176 54Z" fill="#d9b676" opacity="0.55" />
      <path d="M0 112L34 100 62 112 78 150H0ZM240 106L200 98 168 112 158 150H240Z" fill="#0d1014" />
      <path d="M26 104L34 62H48L55 110ZM35 62L41.500 46 48 62Z" fill="#090b0e" />
      <Fire x={41.500} y={46} k={0.85} />
      <Hero x={103} y={128} k={1.25} />
    </>
  ),
  // The device in its ring of light, and the dead who come for it.
  arena: (
    <>
      <Sky id="arena" up="#0c0b14" down="#1f1a2a" x={120} y={70} r={100} light="#8f6ae0" />
      <path d="M0 58L20 40 34 48 34 26H46V50L70 58 170 58 194 50V26H206V48L220 40 240 58V150H0Z" fill="#15141d" />
      <path d="M28 58C40 -14 200 -14 212 58" fill="none" stroke="#a98cf0" stroke-width="1.4" opacity="0.45" />
      <path d="M46 92C46 6 194 6 194 92" fill="#a98cf0" opacity="0.1" stroke="#c9b4ff" stroke-width="1.6" />
      <path d={disc(120, 106, 92, 32)} fill="#15161b" />
      <path d={disc(120, 106, 74, 25)} fill="none" stroke="#ff8a32" stroke-width="3" />
      <path d={disc(120, 106, 74, 25)} fill="#ff8a32" opacity="0.16" />
      <path d={disc(120, 106, 40, 13)} fill="#a98cf0" opacity="0.28" />
      <path d="M104 108L110 64H130L136 108Z" fill="#2c2f38" />
      <path d="M126 64H130L136 108H130Z" fill="#a98cf0" opacity="0.7" />
      <path d="M105 56H135V65H105ZM98 104H142V113H98Z" fill="#6b5230" />
      <path d={put(FLAME, 120, 42, 1.35)} fill="#a98cf0" />
      <path d={put(TONGUE, 120, 46, 1.05)} fill="#f4ecff" />
      <Hero x={92} y={112} k={1.15} />
      <Dead x={30} y={118} k={1.2} />
      <Dead x={52} y={136} k={1.5} />
      <g transform="translate(400 0) scale(-1 1)">
        <Dead x={190} y={116} k={1.15} />
        <Dead x={212} y={138} k={1.5} />
      </g>
    </>
  ),
  // A wall with torches, and the first row of those who are already on the stairs.
  gauntlet: (
    <>
      <Sky id="gauntlet" up="#100d0e" down="#2b1610" x={120} y={104} r={110} light="#d2562a" />
      <path d="M0 40H18V30H34V40H52V30H68V40H86V18H102V28H138V18H154V40H172V30H188V40H206V30H222V40H240V106H0Z" fill="#1b1d22" />
      <path d="M0 40H18V30H34V40H52V30H68V40H86V18H102V28H138V18H154V40H172V30H188V40H206V30H222V40H240V44H0Z" fill="#383c45" />
      <path d={arch(120, 17, 106, 58)} fill="#ff8a32" opacity="0.75" />
      <path d={arch(120, 9, 106, 70)} fill="#ffe2a6" opacity="0.8" />
      <path d="M103 74V106M109 62V106M115 57V106M121 56V106M127 58V106M133 64V106M137 76V106M103 82H137M103 94H137" stroke="#0b0c0f" stroke-width="2" fill="none" />
      <Fire x={76} y={56} k={0.65} />
      <Fire x={164} y={56} k={0.65} />
      <path d="M71 64H81L78 71H74ZM159 64H169L166 71H162Z" fill="#3b404a" />
      <path d="M0 106H240V150H0Z" fill="#131418" />
      <path d="M22 128L26 110 30 128ZM40 130L44 112 48 130ZM58 128L62 110 66 128ZM174 128L178 110 182 128ZM192 130L196 112 200 130ZM210 128L214 110 218 128Z" fill="#8a919d" />
      <Dead x={14} y={140} k={1.7} />
      <Dead x={78} y={142} k={1.6} />
      <Dead x={226} y={142} k={1.7} />
      <Dead x={166} y={144} k={1.6} />
      <Hero x={120} y={134} k={1.6} />
    </>
  ),
  // Somebody much too large on a throne, and the one who came for them.
  masters: (
    <>
      <Sky id="masters" up="#0d0a0a" down="#24110d" x={120} y={52} r={96} light="#b8402a" />
      <path d="M0 0H28V150H0ZM212 0H240V150H212ZM40 0H56V150H40ZM184 0H200V150H184Z" fill="#17181c" />
      <path d="M52 0H56V150H52ZM184 0H188V150H184ZM24 0H28V150H24ZM212 0H216V150H212Z" fill="#a4522c" opacity="0.6" />
      <path d="M78 124L70 40 84 18 88 36 104 10 120 2 136 10 152 36 156 18 170 40 162 124Z" fill="#101115" />
      <path d="M78 124L70 40 84 18 88 36 86 44 92 124ZM162 124L170 40 156 18 152 36 154 44 148 124Z" fill="#23262d" />
      <path d="M86 128L90 82C92 68 102 62 120 62C138 62 148 68 150 82L154 128Z" fill="#1c1e24" />
      <path d="M90 82C92 68 102 62 120 62L112 76 108 128H86ZM150 82C148 68 138 62 120 62L128 76 132 128H154Z" fill="#30343d" />
      <path d={put(SKULL, 120, 48, 1.7)} fill="#cdbb95" />
      <path d={put(EYES, 120, 48, 1.7)} fill="#120a08" />
      <circle cx="113.500" cy="47.500" r="2.400" fill="#ff8a32" />
      <circle cx="126.500" cy="47.500" r="2.400" fill="#ff8a32" />
      <path d="M102 36L98 14 110 26 120 8 130 26 142 14 138 36Z" fill="#c1964f" />
      <path d="M102 36L98 14 110 26 120 8V36Z" fill="#ecce8c" />
      <path d="M40 130H200L212 150H28Z" fill="#1a1c21" />
      <path d="M40 130H200L201 132H39Z" fill="#a4522c" />
      <Fire x={66} y={114} k={0.75} />
      <Fire x={174} y={114} k={0.75} />
      <Hero x={120} y={138} k={1.2} />
    </>
  ),
  // The long night of the first game: one fire in the snow under a moon.
  night: (
    <>
      <Sky id="night" up="#0a1020" down="#1f3048" x={176} y={36} r={70} light="#9fc4e8" />
      <path d="M182 16C166 20 160 36 168 48 176 58 192 58 200 48 194 50 184 48 180 40 175 31 177 21 182 16Z" fill="#e6f2ff" />
      <path d="M22 26H24V28H22ZM60 14H62V16H60ZM98 32H100V34H98ZM126 12H128V14H126ZM218 78H220V80H218ZM44 50H46V52H44Z" fill="#cfe2f5" />
      <path d="M0 92L14 66 22 82 34 52 46 84 56 68 68 92 80 74 92 94 150 94 162 72 174 90 188 56 200 84 212 64 226 88 240 70V150H0Z" fill="#0f1826" />
      <path d="M0 104C50 92 90 100 120 98 160 96 200 92 240 104V150H0Z" fill="#27394f" />
      <path d="M50 118C80 104 160 104 190 118 170 136 70 136 50 118Z" fill="#c9702c" opacity="0.4" />
      <path d="M82 118C100 110 140 110 158 118 146 127 94 127 82 118Z" fill="#ffb868" opacity="0.5" />
      <path d="M103 118L136 109 138 113 105 122ZM137 118L104 109 102 113 135 122Z" fill="#3a2415" />
      <Fire x={120} y={98} k={1.5} />
      <Hero x={84} y={124} k={1.35} />
      <Hero x={158} y={126} k={1.35} lit="#7fb6de" />
      <Dead x={22} y={126} k={1.2} />
      <Dead x={42} y={112} k={0.9} />
      <Dead x={206} y={112} k={0.9} />
      <Dead x={226} y={128} k={1.25} />
    </>
  ),
};

export const Scene = ({ id, ...more }: { id: ModuleId } & Omit<JSX.IntrinsicElements['svg'], 'id'>) => (
  <svg viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" {...more}>
    {SCENES[id]}
    <path d="M0 0H240V150H0Z" fill="url(#ve-dusk)" />
  </svg>
);
