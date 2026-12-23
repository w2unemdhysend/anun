import type { JSX } from 'preact';
import type { MedalId, Tier, Track } from '../profile/medals';
import { medalOf } from '../profile/medals';

/* One mark per medal on a 24 unit grid, all in one colour so the metal shows through the enamel. */
const MARK: Record<MedalId, JSX.Element> = {
  winner: <path d="M7 3h10v2h4c0 4-1.500 6-4.500 6.500C15.800 13.500 14.500 14.500 13 15v3h4v3H7v-3h4v-3c-1.500-.5-2.800-1.500-3.500-3.500C4.500 11 3 9 3 5h4zM5.300 7c.3 1.300 1 2 1.900 2.300L7 7zM18.700 7H17l-.2 2.300c.9-.3 1.600-1 1.900-2.300z" fill-rule="evenodd" />,
  regular: <path d="M5 2h3l1 9h8l1 3v8h-3v-5H9v5H6V14zM10 8V2h2v6zM14 8V2h2v6z" />,
  finale: <path d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm5.200 3.500H7v5.700h4.200zM17 5.500h-4.200v5.700H17zM11.200 12.800H7v5.700h4.200zM17 12.800h-4.200v5.700H17z" fill-rule="evenodd" />,
  jackpot: <path d="M12 1l2.600 5 5.400-1.500-1.500 5.500L23 12l-4.500 2 1.500 5.500-5.400-1.500L12 23l-2.600-5L4 19.500 5.500 14 1 12l4.500-2L4 4.500 9.400 6zM12 8.500L8.500 12l3.500 3.500 3.500-3.500z" fill-rule="evenodd" />,
  collector: <path d="M3 16h9v5H3zM3 10h9v5H3zM13.500 16h8v5h-8zM13.500 10.500l7.500-3 1.800 4.600-7.500 3zM4.500 4.500l8.500-1.500.8 4.900-8.500 1.500z" />,
  clean: <path d="M20.500 1L23 3.500l-8 8L12.500 9zM11 9.500l3.500 3.500c1 1.500 1 2.800.3 4.200L9.500 23l-1.300-2.500L7 21.500 5.500 18l-2.300.8L4 16l-3-1.500 5.800-5.300c1.400-.7 2.700-.7 4.200.3z" />,
  rules: <path d="M2 4h9v3H2zM16 4h6v3h-6zM12.500 2.500H15v6h-2.500zM2 10.500h3v3H2zM10 10.500h12v3H10zM6.500 9H9v6H6.500zM2 17h12v3H2zM19 17h3v3h-3zM15.500 15.500H18v6h-2.500z" />,
  storm: <path d="M12 1.500c5.800 0 10.500 4.500 10.500 10S18 21.500 13.500 22L16 14h-4l2-6.500-7 9h4.500L10 22C5 21 1.500 17 1.500 11.500S6.200 1.500 12 1.500zM7 7a1.700 1.700 0 1 0 0 3.400A1.700 1.700 0 0 0 7 7zm11 0a1.700 1.700 0 1 0 0 3.400A1.700 1.700 0 0 0 18 7z" fill-rule="evenodd" />,
  combo: <path d="M1 4l8 8-8 8zM8.500 4l8 8-8 8v-5l3-3-3-3zM16 4l7.500 8-7.500 8v-5l3-3-3-3z" />,
  crowd: <path d="M12 7l6 3v4l-6 3-6-3v-4zM10 1h4v4h-4zM10 19h4v4h-4zM1 10h3.500v4H1zM19.500 10H23v4h-3.500zM3 3.500h4v4H3zM17 3.500h4v4h-4zM3 16.500h4v4H3zM17 16.500h4v4h-4z" />,
  company: <path d="M8 3.500a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM16.800 5.500a3.300 3.300 0 1 1 0 6.600 3.300 3.300 0 0 1 0-6.600zM1 21c0-6 2.500-8.500 7-8.500s7 2.500 7 8.500zM16.700 21c0-3.300-.6-5.700-2-7.600 5.300-1.300 8.300 1.600 8.300 7.600z" />,
  rival: <path d="M2 2h4.500L13 9.500l-3 3L2 5.500zM22 2h-4.500L8.500 12.500l3 3L22 5.500zM4.500 13L11 19.500 8.500 22 6.700 20l-3 3-2.700-2.700 3-3L2 15.500zM19.500 13L13 19.500l2.500 2.500 1.800-2 3 3 2.700-2.700-3-3 2-1.800z" />,
  host: <path d="M12 1.500L22.500 10H20v12h-5v-8H9v8H4V10H1.500zM10.500 15.500l4-1.500v8h-4z" />,
  artist: <path d="M18.500 1.500l4 4L12 16l-4-4zM7 13.500l3.500 3.500c.5 4-3 6-9 5.500 2-1.500 1.500-3 2-5.500.4-2 1.700-3.300 3.500-3.500z" />,
  actions: <path d="M14 1L4 13.500h6.500L8.500 23 20 9.500h-7z" />,
  stack: <path d="M12 13.500l10.500 4.200L12 22.500 1.500 17.700zM5.500 12.200L1.500 13.800 12 18.500l10.500-4.700-4-1.600L12 15zM10.300 1h3.400v3.300H17v3.400h-3.300V11h-3.400V7.700H7V4.300h3.300z" />,
  ears: <path d="M10.500 1.500c5 0 8.500 3.300 8.500 7.700 0 3-1.300 4.500-3 6.200-1.300 1.300-1.500 2-1.700 3.300-.4 2.600-2 3.800-4.300 3.800-2.700 0-4.500-1.700-4.500-4.200h3.200c0 .8.5 1.200 1.200 1.200s1-.4 1.200-1.300c.3-1.800 1-3 2.500-4.600 1.300-1.300 2.100-2.200 2.100-4.300 0-2.700-2-4.600-5.200-4.600S5.200 6.600 5.200 9.700H2c0-4.900 3.500-8.200 8.500-8.200zM10.500 7c2 0 3.300 1.200 3.300 3 0 1.500-.8 2.300-2 3.200L9.900 11c.6-.5.7-.6.700-1 0-.3-.2-.5-.6-.5-.6 0-.9.400-.9 1.300H6.200C6.200 8.500 7.900 7 10.500 7zM20.500 14.500l2.500 1-1.200 4-2.600-.8z" />,
  detector: <path d="M12 4.500c5 0 8.500 3 11 7.500-2.500 4.500-6 7.500-11 7.500S3.500 16.500 1 12C3.500 7.500 7 4.500 12 4.500zm0 2.700a4.800 4.800 0 1 0 0 9.600 4.800 4.800 0 0 0 0-9.600zm0 2.500l2.300 2.300-2.300 2.300L9.700 12z" fill-rule="evenodd" />,
  jump: <path d="M9 9h11v13H9zM2 1l10 1.500L9.700 5 12 7.500 8.500 11 6 8.500 3.500 11z" />,
  thief: <path d="M2 7h12V3l8 6-8 5.500V10.500H2zM22 17H11v4.500L2.500 16 6 13h5v.5h11z" />,
  four: <path d="M4.300 7.500h3.400V11H11v3.400H7.700v3.400H4.300v-3.400H1V11h3.300zM17 3.500h4V14h2v3.300h-2V21h-3.800v-3.700h-6V14zM17.200 9l-2.700 5h2.700z" fill-rule="evenodd" />,
  loud: <path d="M2 9h4l10-6.500v19L6 15.500v6H3V15H2zM18 8.500l4-2.500 1 2-4 2.500zM18.500 11h5v2.500h-5zM18 15.500l1-2 4 2.500-1 2z" />,
};

const PLATE: Record<Track, string> = {
  classic: 'M50 3L91 26.500V73.500L50 97 9 73.500V26.500z',
  social: 'M31 5H69L95 31V69L69 95H31L5 69V31z',
  action: 'M50 2L60 15 76 9 79 25 95 28 88 44 98 56 84 64 86 81 69 81 62 96 50 86 38 96 31 81 14 81 16 64 2 56 12 44 5 28 21 25 24 9 40 15z',
};
const ENAMEL: Record<Track, [string, string]> = {
  classic: ['#e5232b', '#8a0c18'],
  social: ['#1a66ee', '#0b2f86'],
  action: ['#16903a', '#074f1b'],
};
/** Lit face, shaded face, edge. */
const METAL: Record<Tier, [string, string, string]> = {
  1: ['#eba06a', '#b4632d', '#6b3310'],
  2: ['#f2f7fb', '#a9b8c6', '#5b6976'],
  3: ['#ffe680', '#f2ad1c', '#8f5a00'],
};

/** A medal in its tier's metal, or a dull blank when it has not been earned. */
export const MedalArt = ({ id, tier, size = 64 }: { id: MedalId; tier: Tier | 0; size?: number }) => {
  const { track } = medalOf(id);
  const d = PLATE[track];
  const [lit, shade, edge] = tier ? METAL[tier] : ['#c9b494', '#ad9573', '#8b7352'];
  const [mid, deep] = tier ? ENAMEL[track] : ['#dccaae', '#cdb893'];
  return (
    <svg class={`medal-art t${tier}`} width={size} height={size} viewBox="-2 -2 104 108" aria-hidden="true">
      <path d={d} transform="translate(0 6)" fill={edge} />
      <path d={d} fill={shade} />
      <clipPath id={`md-${track}`}>
        <path d={d} />
      </clipPath>
      <path d="M-4-4H104L-4 104z" fill={lit} clip-path={`url(#md-${track})`} />
      <g transform="translate(50 50) scale(.77) translate(-50 -50)">
        <path d={d} fill={edge} />
        <path d={d} fill={mid} transform="translate(50 50) scale(.95) translate(-50 -50)" />
        <path d="M104-4V104H-4z" fill={deep} clip-path={`url(#md-${track})`} opacity=".55" transform="translate(50 50) scale(.95) translate(-50 -50)" />
      </g>
      <g transform="translate(50 50) scale(1.950) translate(-12 -12)">
        <g fill={tier ? edge : 'none'} transform="translate(.7 1.300)">
          {MARK[id]}
        </g>
        <g fill={tier ? '#fff7e8' : '#8b7352'}>{MARK[id]}</g>
      </g>
      {tier > 0 && (
        <g fill={lit} stroke={edge} stroke-width="3">
          {Array.from({ length: tier }, (_, i) => (
            <path key={i} transform={`translate(${50 + (i - (tier - 1) / 2) * 19} 95)`} d="M0-8.500L8.500 0 0 8.500-8.500 0z" />
          ))}
        </g>
      )}
    </svg>
  );
};
