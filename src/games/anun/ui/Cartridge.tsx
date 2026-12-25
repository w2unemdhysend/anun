import { BLUE, Card, Cover, GREEN, INK, PAPER, RED, YELLOW } from '../../../ui/diagrams';

/** The shout: ten even spikes, every other one a little shorter, and the same again inside. */
const SPIKES = 'M0 -24L5.3 -16.2L12.9 -17.8L13.8 -10L22.8 -7.4L17 0L20.9 6.8L13.8 10L14.1 19.4L5.3 16.2L0 22L-5.3 16.2L-14.1 19.4L-13.8 10L-20.9 6.8L-17 0L-22.8 -7.4L-13.8 -10L-12.9 -17.8L-5.3 -16.2z';
const CORE = 'M0 -18.5L4.1 -12.7L10 -13.8L10.8 -7.9L17.6 -5.7L13.4 0L16.2 5.3L10.8 7.9L10.9 15L4.1 12.7L0 17L-4.1 12.7L-10.9 15L-10.8 7.9L-16.2 5.3L-13.4 0L-17.6 -5.7L-10.8 -7.9L-10 -13.8L-4.1 -12.7z';

/** A hand thrown at the viewer out of a burst, with the shout on top. */
export const AnunArt = () => (
  <Cover>
    <path d="M0 0h300v120H0z" fill={RED.base} />
    {Array.from({ length: 12 }, (_, i) => (
      <path key={i} d="M0 0L330-26V26z" fill={i % 2 ? RED.dark : RED.light} opacity={i % 2 ? 0.75 : 0.35} transform={`translate(226 78) rotate(${i * 30 + 8})`} />
    ))}
    <Card x={186} y={79} r={-22} tone={BLUE} label="7" s={1.1} />
    <Card x={205} y={70} r={-9} tone={GREEN} label="0" s={1.2} />
    <Card x={268} y={77} r={20} tone={YELLOW} label="+2" s={1.2} />
    <Card x={236} y={71} r={5} tone="wild" label="+4" s={1.42} />
    {/* Stuck on the corner of the hand, where neither the edge of the shelf nor the name plate reaches it. */}
    <g class="cover-yell" transform="translate(179 32) rotate(-9) scale(.8)">
      <path d={SPIKES} fill={INK} stroke={INK} stroke-width="3" stroke-linejoin="round" opacity=".35" transform="translate(1 4)" />
      <path d={SPIKES} fill={YELLOW.base} stroke={INK} stroke-width="3" stroke-linejoin="round" />
      <path d={CORE} fill={PAPER} />
      <path d="M-4.500-12Q0-13.800 4.500-12L2.700 2.500Q0 3.500-2.700 2.500z" fill={RED.base} />
      <circle cy="8.200" r="3.500" fill={RED.base} />
    </g>
  </Cover>
);
