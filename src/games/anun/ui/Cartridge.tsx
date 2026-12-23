import { BLUE, Card, Cover, GREEN, INK, PAPER, RED, YELLOW } from '../../../ui/diagrams';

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
    <g transform="translate(140 30) rotate(-8) scale(.92)">
      <path d="M-30-13L-14-20-4-12 12-22 18-11 36-10 27 2 34 13 16 12 6 22-3 12-20 19-22 7-38 3z" fill={INK} transform="translate(2 4)" />
      <path d="M-30-13L-14-20-4-12 12-22 18-11 36-10 27 2 34 13 16 12 6 22-3 12-20 19-22 7-38 3z" fill={PAPER} />
      <path d="M-3-11H6L3 3H-1zM-2 6h6v5h-6z" fill={RED.base} />
    </g>
  </Cover>
);
