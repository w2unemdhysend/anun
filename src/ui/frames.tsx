import type { ComponentChildren, JSX } from 'preact';
import type { FrameId } from '../profile/cosmetics';
import { Avatar } from './art';

/**
 * Avatar frames. The drawing is 128 units wide and the avatar sits at 14..114, so a frame may reach a
 * little outside the picture. Movement lives in profile.css, where Eye-Comfort can slow or stop it.
 */
const EDGE = 'M28 14H114V100L100 114H14V28z';

const Line = ({ d = EDGE, c, w, cls }: { d?: string; c: string; w: number; cls?: string }) => <path d={d} class={cls} fill="none" stroke={c} stroke-width={w} stroke-linejoin="miter" />;
/** A light that runs along the edge. Length and gap are shares of 100. */
const Run = ({ c, w, len, cls }: { c: string; w: number; len: number; cls: string }) => (
  <path d={EDGE} class={cls} fill="none" stroke={c} stroke-width={w} pathLength={100} stroke-dasharray={`${len} ${100 - len}`} />
);
const At = ({ x, y, r = 0, s = 1, children }: { x: number; y: number; r?: number; s?: number; children: ComponentChildren }) => <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>{children}</g>;

const gear = (teeth: number, r: number, hole: number): string => {
  const p: string[] = [];
  for (let i = 0; i < teeth; i++) {
    for (const [da, rr] of [[-0.3, r * 0.76], [-0.18, r], [0.18, r], [0.3, r * 0.76]] as const) {
      const a = ((i + da) / teeth) * Math.PI * 2;
      p.push(`${(Math.cos(a) * rr).toFixed(1)} ${(Math.sin(a) * rr).toFixed(1)}`);
    }
  }
  return `M${p.join('L')}zM${hole} 0a${hole} ${hole} 0 1 0 ${-2 * hole} 0a${hole} ${hole} 0 1 0 ${2 * hole} 0z`;
};
const Gear = ({ x, y, teeth, r, c, deep, back = false }: { x: number; y: number; teeth: number; r: number; c: string; deep: string; back?: boolean }) => (
  <At x={x} y={y}>
    <g class={back ? 'fr-cog back' : 'fr-cog'}>
      <path d={gear(teeth, r + 1.6, r * 0.3)} fill="#21090e" fill-rule="evenodd" />
      <path d={gear(teeth, r, r * 0.38)} fill={c} fill-rule="evenodd" />
      <circle r={r * 0.6} fill="none" stroke={deep} stroke-width="2" />
    </g>
  </At>
);

const Blossom = ({ x, y, s, r = 0 }: { x: number; y: number; s: number; r?: number }) => (
  <At x={x} y={y} r={r} s={s}>
    {Array.from({ length: 5 }, (_, i) => (
      <path key={i} transform={`rotate(${i * 72})`} d="M0 0C-8-3-7-13-1.500-12.500L0-10.500 1.500-12.500C7-13 8-3 0 0z" fill={i % 2 ? '#ffb3c7' : '#ffd0dc'} stroke="#e0577f" stroke-width=".8" />
    ))}
    <circle r="2.600" fill="#ffd64a" />
    <circle r="1.100" fill="#d9415f" />
  </At>
);
const Petal = ({ x, y, i }: { x: number; y: number; i: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path class="fr-petal" style={{ '--i': i }} d="M0 0C-5-2-4-8-1-7.600L0-6.400 1-7.600C4-8 5-2 0 0z" fill="#ff9fb8" />
  </g>
);

const Leaf = ({ x, y, r, s = 1 }: { x: number; y: number; r: number; s?: number }) => (
  <At x={x} y={y} r={r} s={s}>
    <path d="M0 0C-9-4-10-13 0-20 10-13 9-4 0 0z" fill="#2fb14a" stroke="#0b4a1d" stroke-width="1.600" />
    <path d="M0 0C-9-4-10-13 0-20z" fill="#7ddc5e" />
    <path d="M0 1V-15" stroke="#0b4a1d" stroke-width="1.400" />
  </At>
);

/** One tongue of fire, root at 0,0 and pointing up. */
const Tongue = ({ x, y, r, s, i }: { x: number; y: number; r: number; s: number; i: number }) => (
  <At x={x} y={y} r={r} s={s}>
    <g class="fr-tongue" style={{ '--i': i }}>
      <path d="M-10 6C-13-6-3-9-5-24 6-18 5-10 7-7 9-9 9-12 8-15 14-8 13 2 10 6z" fill="#e5232b" />
      <path d="M-7 6C-9-2-2-6-3-15 4-10 4-5 5-3 6-4 7-6 6-8 10-3 9 3 7 6z" fill="#ff8a1f" />
      <path d="M-4 6C-5 1-1-2-1-7 3-3 5 1 4 6z" fill="#ffe15a" />
    </g>
  </At>
);

const Shard = ({ x, y, r, s = 1 }: { x: number; y: number; r: number; s?: number }) => (
  <At x={x} y={y} r={r} s={s}>
    <path d="M-7 5L-5-6 0-19 6-4 7 5z" fill="#9fe0ff" stroke="#1c5c94" stroke-width="1.400" />
    <path d="M-7 5L-5-6 0-19 0 5z" fill="#eefaff" />
  </At>
);

/** Little arcade creature on a pixel grid. */
const BUG = ['..x..x..', '.xxxxxx.', 'xx.xx.xx', 'xxxxxxxx', '.x.xx.x.', 'x......x'];

const ART: Record<Exclude<FrameId, 'none'>, JSX.Element> = {
  suits: (
    <>
      <Line c="#21090e" w={13} />
      <path d="M31 14H107" stroke="#e5232b" stroke-width="8" />
      <path d="M114 21V97" stroke="#1a66ee" stroke-width="8" />
      <path d="M97 114H21" stroke="#16903a" stroke-width="8" />
      <path d="M14 107V31" stroke="#fccb12" stroke-width="8" />
      <path d="M40 12.500H70M112.500 34V60M88 112.500H58M12.500 94V68" stroke="#fff" stroke-width="2.400" opacity=".7" />
      <path d="M64 5l8 13H56z" fill="#fff7e8" />
      <circle cx="114" cy="64" r="6.500" fill="#fff7e8" />
      <path d="M58 108h12v12H58z" fill="#fff7e8" />
      <path d="M14 55l2.600 6 6.400.6-5 4.200 1.600 6.300-5.600-3.500-5.600 3.500L10 65.800l-5-4.200 6.400-.6z" fill="#fff7e8" />
    </>
  ),
  pixel: (
    <>
      <path
        d="M30 8H120V98H114V104H108V110H102V116H8V30H14V24H20V18H26V12H30zM32 20V24H26V30H20V104H96V98H102V92H108V20z"
        fill="#21090e"
        fill-rule="evenodd"
        shape-rendering="crispEdges"
      />
      <g shape-rendering="crispEdges">
        <path class="fr-march" d="M34 14H114V96H108V102H102V108H14V34H20V28H26V22H34z" fill="none" stroke="#ffe15a" stroke-width="5" stroke-dasharray="10 10" />
        <path class="fr-march odd" d="M34 14H114V96H108V102H102V108H14V34H20V28H26V22H34z" fill="none" stroke="#ff4f5e" stroke-width="5" stroke-dasharray="10 10" stroke-dashoffset="10" />
        <g transform="translate(90 93)">
          <path d="M-3-3H35V29H-3z" fill="#21090e" />
          {BUG.flatMap((row, y) => [...row].map((c, x) => c === 'x' && <rect key={`${x}.${y}`} x={x * 4} y={y * 4 + 1} width="4" height="4" fill="#5ff0a0" />))}
        </g>
      </g>
    </>
  ),
  frost: (
    <>
      <Line c="#1c5c94" w={10} />
      <Line c="#c9efff" w={6} />
      <Line c="#fff" w={1.600} />
      <Shard x={42} y={12} r={-8} s={0.8} />
      <Shard x={60} y={12} r={4} s={0.62} />
      <Shard x={86} y={12} r={-3} s={0.74} />
      <Shard x={108} y={16} r={32} s={1.050} />
      <Shard x={116} y={44} r={94} s={0.7} />
      <Shard x={116} y={78} r={84} s={0.8} />
      <Shard x={104} y={112} r={138} s={0.8} />
      <Shard x={74} y={116} r={184} s={0.66} />
      <Shard x={46} y={116} r={176} s={0.8} />
      <Shard x={18} y={112} r={222} s={1.050} />
      <Shard x={12} y={84} r={266} s={0.68} />
      <Shard x={12} y={56} r={274} s={0.8} />
      <Shard x={22} y={22} r={-44} s={0.9} />
      {[[100, 22], [22, 100], [110, 92]].map(([x, y], i) => (
        <path key={i} class="fr-glint" style={{ '--i': i }} d={`M${x} ${y! - 8}l2 6 6 2-6 2-2 6-2-6-6-2 6-2z`} fill="#fff" />
      ))}
    </>
  ),
  neon: (
    <>
      <Line c="#10131f" w={12} />
      <g class="fr-neon cyan">
        <path d="M46 14H86M114 40V76M82 114H42M14 88V52" fill="none" stroke="#35e6ff" stroke-width="4" />
        <path d="M50 14H82M114 44V72M78 114H46M14 84V56" fill="none" stroke="#e8fdff" stroke-width="1.400" />
      </g>
      <g class="fr-neon red">
        <path d="M6 44V24L24 6H38M96 6H122V32M122 88V104L104 122H90M32 122H6V96" fill="none" stroke="#ff3d5e" stroke-width="4.500" />
        <path d="M6 42V24L24 6H36M98 6H122V30M122 90V104L104 122H92M30 122H6V98" fill="none" stroke="#ffd9de" stroke-width="1.500" />
      </g>
      <Run cls="fr-run" c="#fff" w={4} len={7} />
    </>
  ),
  ivy: (
    <>
      <Line c="#0b3a18" w={10} />
      <Line c="#7a4a1c" w={5} />
      <path d="M28 14C40 6 48 22 60 14S84 6 94 14 108 14 114 14C122 26 106 34 114 46S122 68 114 78 118 96 100 114C88 122 80 106 68 114S44 122 34 114 20 114 14 114C6 102 22 94 14 82S6 60 14 50 14 34 28 14z" fill="none" stroke="#1c8a36" stroke-width="3.600" />
      <g class="fr-sway">
        <Leaf x={36} y={12} r={-28} />
        <Leaf x={62} y={14} r={22} s={0.8} />
        <Leaf x={88} y={12} r={-14} s={0.9} />
        <Leaf x={114} y={26} r={62} />
        <Leaf x={114} y={92} r={118} s={0.9} />
        <Leaf x={92} y={114} r={160} />
        <Leaf x={40} y={114} r={206} s={0.85} />
        <Leaf x={14} y={100} r={242} />
        <Leaf x={14} y={70} r={290} s={0.8} />
        <Leaf x={16} y={34} r={-62} />
      </g>
      <g class="fr-sway late">
        <Leaf x={46} y={13} r={34} s={0.7} />
        <Leaf x={106} y={14} r={14} s={0.75} />
        <Leaf x={115} y={58} r={92} s={0.9} />
        <Leaf x={66} y={115} r={184} s={0.75} />
        <Leaf x={16} y={112} r={214} s={0.7} />
      </g>
      <circle cx="100" cy="20" r="3.600" fill="#e5232b" />
      <circle cx="107" cy="23" r="3.200" fill="#ff5d52" />
      <circle cx="22" cy="106" r="3.600" fill="#e5232b" />
      <circle cx="28" cy="111" r="3" fill="#ff5d52" />
    </>
  ),
  chrome: (
    <>
      <Line c="#1d232b" w={17} />
      <Line c="url(#fr-chrome)" w={13} />
      <path d="M31 21H107V97L97 107H21V31z" fill="none" stroke="#39434f" stroke-width="2" />
      <path d="M25 7.500H120.500V103" fill="none" stroke="#fff" stroke-width="1.800" />
      <path d="M103 120.500H7.500V25" fill="none" stroke="#56626f" stroke-width="1.800" />
      <Run cls="fr-run slow" c="#fff" w={7} len={6} />
      {[[108, 20], [20, 108]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle r="6.500" fill="#1d232b" />
          <circle r="5" fill="#c9d4de" />
          <path d="M-3.500 3.500L3.500-3.500" stroke="#1d232b" stroke-width="2.200" />
        </g>
      ))}
    </>
  ),
  tide: (
    <>
      <Line c="#05264f" w={11} />
      <Line c="#2f8df5" w={7} />
      <Line c="#bfeaff" w={1.800} />
      <g clip-path="url(#fr-tide)">
        <path class="fr-wave" d="M-40 98c8-12 18-12 24-3 5 7 12 7 16 0 8-12 18-12 24-3 5 7 12 7 16 0 8-12 18-12 24-3 5 7 12 7 16 0 8-12 18-12 24-3 5 7 12 7 16 0 8-12 18-12 24-3 5 7 12 7 16 0v40H-40z" fill="#0c4fae" />
        <path class="fr-wave near" d="M-40 107c8-12 18-12 24-3 5 7 12 7 16 0 8-12 18-12 24-3 5 7 12 7 16 0 8-12 18-12 24-3 5 7 12 7 16 0 8-12 18-12 24-3 5 7 12 7 16 0 8-12 18-12 24-3 5 7 12 7 16 0v40H-40z" fill="#45b4ff" stroke="#e8f9ff" stroke-width="2.600" />
      </g>
      <path d="M100 30c9-14 6-22-4-26 14-3 26 5 26 18 0 7-3 11-8 14z" fill="#2f8df5" stroke="#05264f" stroke-width="2" />
      <path d="M103 24c5-7 5-12 1-16 8 1 13 6 13 13 0 4-2 7-5 9z" fill="#bfeaff" />
      <circle cx="90" cy="8" r="3" fill="#bfeaff" />
      <circle cx="82" cy="13" r="2" fill="#bfeaff" />
    </>
  ),
  sakura: (
    <>
      <Line c="#ffe0e8" w={9} />
      <Line c="#e0577f" w={2} d="M31 18.500H109.500V98L98 109.500H18.500V31z" />
      <path d="M4 124C10 96 6 70 14 46 18 34 28 22 44 14 62 6 88 12 118 6" fill="none" stroke="#4a2417" stroke-width="6" />
      <path d="M4 124C10 96 6 70 14 46 18 34 28 22 44 14 62 6 88 12 118 6" fill="none" stroke="#8a4a2f" stroke-width="2.400" />
      <path d="M10 66C2 60 2 52 4 46M74 9C78 4 84 2 90 2" fill="none" stroke="#4a2417" stroke-width="3" />
      <Blossom x={20} y={26} s={1.250} />
      <Blossom x={42} y={10} s={0.85} r={20} />
      <Blossom x={10} y={58} s={0.8} r={40} />
      <Blossom x={96} y={12} s={1.050} r={10} />
      <Blossom x={116} y={22} s={0.75} r={50} />
      <Blossom x={12} y={98} s={1} r={16} />
      <Blossom x={106} y={108} s={1.100} r={30} />
      <Blossom x={88} y={117} s={0.7} />
      <Petal x={62} y={16} i={0} />
      <Petal x={110} y={44} i={1} />
      <Petal x={34} y={20} i={2} />
      <Petal x={118} y={66} i={3} />
    </>
  ),
  circuit: (
    <>
      <Line c="#04211c" w={18} />
      <Line c="#0b6f5f" w={13} />
      <path d="M40 10H70L76 16H104M118 32V58L112 64V90M94 118H64L58 112H30M10 96V70L16 64V40" fill="none" stroke="#ffc83d" stroke-width="2.400" />
      <path class="fr-pulse" d="M40 10H70L76 16H104M118 32V58L112 64V90M94 118H64L58 112H30M10 96V70L16 64V40" fill="none" stroke="#fff" stroke-width="3" pathLength={100} stroke-dasharray="5 20" />
      {[[40, 10], [104, 16], [118, 32], [112, 90], [94, 118], [30, 112], [10, 96], [16, 40]].map(([x, y]) => (
        <circle key={`${x}.${y}`} cx={x} cy={y} r="3.600" fill="#04211c" stroke="#ffc83d" stroke-width="2" />
      ))}
      <g transform="translate(106 22)">
        <path d="M-8-14V14M0-14V14M8-14V14M-14-8H14M-14 0H14M-14 8H14" stroke="#ffe9b0" stroke-width="2.600" />
        <path d="M-10-10H10V10H-10z" fill="#17212b" />
        <path class="fr-led" d="M-4-4H4V4H-4z" fill="#5ff0a0" />
      </g>
      <g transform="translate(22 106)">
        <path d="M-12-5H12M-12 1H12M-12 7H12" stroke="#ffe9b0" stroke-width="2.600" />
        <path d="M-8-9H8V11H-8z" fill="#17212b" />
        <circle cx="-4" cy="-5" r="1.800" fill="#ffc83d" />
      </g>
    </>
  ),
  gears: (
    <>
      <Line c="#2a1206" w={16} />
      <Line c="#a8642a" w={11} />
      <Line c="#ffcf8a" w={1.800} d="M26.500 10.500H117.500V101.500L101.500 117.500H10.500V26.500z" />
      {[[50, 14], [68, 14], [114, 58], [114, 76], [78, 114], [60, 114], [14, 78], [14, 60]].map(([x, y]) => (
        <circle key={`${x}.${y}`} cx={x} cy={y} r="2.600" fill="#ffcf8a" stroke="#2a1206" stroke-width="1.200" />
      ))}
      <Gear x={108} y={20} teeth={10} r={18} c="#f0b13c" deep="#8a4a10" />
      <Gear x={88} y={8} teeth={7} r={10} c="#c9d4de" deep="#56626f" back />
      <Gear x={20} y={108} teeth={10} r={18} c="#e08a3c" deep="#7a3a0c" back />
      <Gear x={42} y={119} teeth={7} r={10} c="#f0b13c" deep="#8a4a10" />
      <Gear x={9} y={88} teeth={6} r={8} c="#c9d4de" deep="#56626f" />
    </>
  ),
  comet: (
    <>
      <Line c="#0a0f2c" w={17} />
      <Line c="#26358c" w={12} />
      <Line c="#6d86ff" w={1.500} d="M26 9H119V102L102 119H9V26z" />
      {[[44, 12], [70, 17], [94, 11], [117, 40], [111, 66], [116, 88], [84, 117], [58, 111], [34, 116], [12, 96], [17, 70], [11, 44]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 ? 1.300 : 2.100} fill={i % 2 ? '#fff' : '#ffe15a'} />
      ))}
      <Run cls="fr-orbit t3" c="#ff7a3d" w={5} len={22} />
      <Run cls="fr-orbit t2" c="#ffc83d" w={7} len={14} />
      <Run cls="fr-orbit t1" c="#fff" w={9} len={5} />
      <At x={18} y={18} r={-20}>
        <circle r="11" fill="#ffb14a" stroke="#0a0f2c" stroke-width="2" />
        <path d="M-7.800-7.800A11 11 0 0 0 7.800 7.800z" fill="#e0662a" />
        <ellipse rx="18" ry="4.500" fill="none" stroke="#fff7e8" stroke-width="2.600" />
        <path d="M-10.500-3A11 11 0 0 1 10.500-3z" fill="#ffd28a" />
      </At>
    </>
  ),
  flame: (
    <>
      {[[34, 12, -8, 0.9], [52, 12, 4, 1.100], [71, 12, -4, 0.85], [90, 12, 6, 1.150], [110, 14, 30, 1], [116, 36, 84, 0.75], [116, 58, 90, 0.95], [116, 82, 94, 0.75], [108, 106, 132, 0.85], [84, 116, 178, 0.6], [62, 116, 182, 0.7], [40, 116, 178, 0.6], [18, 112, 226, 0.85], [12, 86, 268, 0.75], [12, 62, 272, 0.95], [14, 38, 284, 0.8], [22, 20, -44, 1.050]].map(([x, y, r, s], i) => (
        <Tongue key={i} x={x!} y={y!} r={r!} s={s!} i={i} />
      ))}
      <Line c="#7a0c10" w={9} />
      <Line c="#ff8a1f" w={5} />
      <Line c="#ffe98a" w={1.800} />
    </>
  ),
  arcane: (
    <>
      <Line c="#1c0f2b" w={18} />
      <Line c="url(#fr-gold)" w={3} d="M24.500 5.500H122.500V103.500L103.500 122.500H5.500V24.500z" />
      <Line c="url(#fr-gold)" w={2.400} d="M31 21.500H106.500V97L97 106.500H21.500V31z" />
      <g fill="none" stroke="#ffd96b" stroke-width="2">
        <path d="M42 9v9M42 9l5 4M53 18V9l5 9V9M66 9l-3 5 3 4M72 9v9M72 13h5M88 9l-4 9h8z" />
        <path d="M110 40h9M110 40l4 5M119 52h-9l9 5h-9M110 66l5-3 4 3M110 74h9M115 74v5M110 90l9-4v8z" />
        <path d="M86 119v-9M86 119l-5-4M75 110v9l-5-9v9M62 119l3-5-3-4M56 119v-9M56 115h-5M40 119l4-9h-8z" />
        <path d="M18 88H9M18 88l-4-5M9 76h9l-9-5h9M18 62l-5 3-4-3M18 54H9M13 54v-5M18 38l-9 4v-8z" />
      </g>
      <Run cls="fr-orbit t1 slow" c="#fff6c9" w={12} len={5} />
      {[[64, 2], [126, 64], [64, 126], [2, 64], [114, 14], [14, 114]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d={i < 4 ? 'M0-8L7 0 0 8-7 0z' : 'M0-14L12 0 0 14-12 0z'} fill="url(#fr-gold)" stroke="#1c0f2b" stroke-width="2" />
          <path d={i < 4 ? 'M0-3.500L3 0 0 3.500-3 0z' : 'M0-7L6 0 0 7-6 0z'} fill={i % 2 ? '#2fd6e8' : '#ff4f6a'} />
        </g>
      ))}
    </>
  ),
  royal: (
    <>
      <Line c="#3d0410" w={19} />
      <Line c="#b3131f" w={14} />
      <Line c="url(#fr-gold)" w={4.500} d="M24.500 6H122V103.500L103.500 122H6V24.500z" />
      <Line c="url(#fr-gold)" w={3} d="M31 21.500H106.500V97L97 106.500H21.500V31z" />
      <Run cls="fr-run slow" c="#fff6c9" w={13} len={4} />
      {[[114, 50, '#1a66ee'], [114, 82, '#16903a'], [82, 114, '#1a66ee'], [46, 114, '#16903a'], [14, 82, '#1a66ee'], [14, 50, '#16903a']].map(([x, y, c]) => (
        <path key={`${x}.${y}`} transform={`translate(${x} ${y})`} d="M0-6L6 0 0 6-6 0z" fill={c as string} stroke="#ffe15a" stroke-width="2" />
      ))}
      <At x={64} y={10}>
        <path d="M-27 13L-32-13-15-2 0-22 15-2 32-13 27 13z" fill="url(#fr-gold)" stroke="#3d0410" stroke-width="2.600" stroke-linejoin="round" />
        <path d="M-26 6H26V13H-26z" fill="#ffb21f" />
        <circle cx="-32" cy="-14" r="4" fill="#ff4f5e" stroke="#3d0410" stroke-width="1.600" />
        <circle cy="-22" r="4.600" fill="#ff4f5e" stroke="#3d0410" stroke-width="1.600" />
        <circle cx="32" cy="-14" r="4" fill="#ff4f5e" stroke="#3d0410" stroke-width="1.600" />
        <path d="M0-6l5 6-5 5-5-5z" fill="#1a66ee" />
      </At>
    </>
  ),
};

/** Gradients shared by all frames on the page. Rendered once: references into a hidden copy would come out blank. */
export const FrameDefs = () => (
  <svg class="fr-defs" width="0" height="0" aria-hidden="true">
    <linearGradient id="fr-chrome" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6fbff" />
      <stop offset=".28" stop-color="#93a3b3" />
      <stop offset=".46" stop-color="#eef5fa" />
      <stop offset=".52" stop-color="#4b5866" />
      <stop offset=".74" stop-color="#cfdae4" />
      <stop offset="1" stop-color="#67757f" />
    </linearGradient>
    <linearGradient id="fr-gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff3b0" />
      <stop offset=".35" stop-color="#ffc83d" />
      <stop offset=".6" stop-color="#b8741a" />
      <stop offset="1" stop-color="#ffe15a" />
    </linearGradient>
    <clipPath id="fr-tide">
      <path d="M4 60H124V108L108 124H4z" />
    </clipPath>
  </svg>
);

/** Only the frame, for places that draw the avatar themselves. The parent needs the class `f-<id>`. */
export const Frame = ({ id }: { id: FrameId }) =>
  id === 'none' ? null : (
    <svg class="frame" viewBox="0 0 128 128" aria-hidden="true">
      {ART[id]}
    </svg>
  );

/** An avatar in its frame. `still` keeps the drawing but stops its movement, for crowded screens. */
export const Framed = ({ avatar, picture, frame, still }: { avatar: string; picture?: string | undefined; frame: FrameId; still?: boolean }) => (
  <span class={`framed f-${frame} ${still ? 'still' : ''}`}>
    <Avatar avatar={avatar} picture={picture} />
    <Frame id={frame} />
  </span>
);
