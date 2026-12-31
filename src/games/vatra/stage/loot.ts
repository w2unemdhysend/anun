import type { EmberId, GearRarity, Loot } from '../equipment/types';
import { BEAM, MARK, SPRITE } from './glsl-fx';
import type { Scene } from './scene';
import { HUE, type Rgb } from './signs';

/**
 * Gear on the ground. The light over it says how rare it is, from far away: the better, the higher. It is made of the beams,
 * marks and sprites that everything else is made of, so it costs no draw call of its own.
 */
const { PI, sin, cos, random } = Math;

/** How each rarity shines: its colour, metres of light, how wide and how strong it is, and how far its lamp reaches (0: none). */
interface Shine {
  hue: Rgb;
  high: number;
  wide: number;
  power: number;
  lamp: number;
}
export const SHINE: Readonly<Record<GearRarity, Shine>> = {
  common: { hue: [0.62, 0.6, 0.54], high: 0.9, wide: 0.13, power: 0.42, lamp: 0 },
  magic: { hue: [0.24, 0.42, 1], high: 2.4, wide: 0.2, power: 0.75, lamp: 0 },
  rare: { hue: [1, 0.68, 0.13], high: 4.2, wide: 0.27, power: 0.95, lamp: 5.5 },
  legendary: { hue: [1, 0.24, 0.045], high: 7, wide: 0.38, power: 1.15, lamp: 8 },
};
/** The stones, in the colour of what they do. */
export const STONE: Readonly<Record<EmberId, Rgb>> = { pyre: HUE.fire, glacial: [0.34, 0.66, 1], storm: [0.66, 0.6, 1], gravi: [0.58, 0.3, 0.86], blood: [0.95, 0.05, 0.06] };
const RANK: Record<GearRarity, number> = { common: 0, magic: 1, rare: 2, legendary: 4 };
/** The last few of them carry a lamp: the rest is light enough by itself. */
const LAMPS = 4;

/** Everything that lies there for whoever sits here. What lies there for the others they see themselves. */
export function loot(n: Scene): void {
  let lamps = LAMPS;
  for (let i = n.r.loot.length - 1; i >= 0; i--) {
    const l = n.r.loot[i]!;
    if (l.seat !== n.me || !n.near(l)) continue;
    if ('gear' in l.what) {
      const s = SHINE[l.what.gear.rarity];
      piece(n, l, s, RANK[l.what.gear.rarity], s.lamp > 0 && lamps-- > 0);
    } else stone(n, l, STONE[l.what.ember]);
  }
}
/** Breathes slowly. In Eye-Comfort it stands still. */
const breath = (n: Scene, l: Loot): number => (n.calm ? 1 : 0.92 + 0.08 * sin(n.clock * 1.6 + l.id));

function piece(n: Scene, l: Loot, s: Shine, rank: number, lit: boolean): void {
  const { fx, stage, clock } = n;
  const { x, y, z } = l;
  const k = breath(n, l);
  // Only the good ones have a figure under them: a ring of seven or nine points, which is no sign of anybody.
  if (rank > 1) fx.mark(MARK.beacon, x, y, z, 0.5 + 0.1 * rank, s.hue, 0.75 * k, 0, rank + 2);
  else fx.mark(MARK.spark, x, y, z, 0.7 + 0.25 * rank, s.hue, 0.6 * k);
  fx.sprite(SPRITE.glow, x, y + 0.16, z, 0.34 + 0.05 * rank, s.hue, 0.5 * k);
  fx.stretch(BEAM.shine, x, y, z, x, y + s.high, z, s.wide, s.hue, s.power * k);
  // A thin bright thread in the middle of the good ones, so that it does not drown in fog.
  if (rank > 1) fx.stretch(BEAM.shine, x, y, z, x, y + s.high * 0.7, z, s.wide * 0.35, HUE.light, s.power * 0.5 * k);
  if (lit) stage.lamp(x, y + 0.9, z, s.lamp, s.hue, (0.5 + 0.3 * rank) * k);
  if (rank < 4 || n.calm) return;
  // Sparks climb around the best of them.
  for (let i = n.rich ? 6 : 3; i > 0; i--) {
    const t = (clock * 0.22 + i / 6 + l.id * 0.13) % 1;
    const [a, r] = [i * 2.1 + clock * 0.9, 0.6 * (1 - 0.6 * t)];
    fx.sprite(SPRITE.ember, x + cos(a) * r, y + 0.2 + t * s.high * 0.5, z + sin(a) * r, 0.055, s.hue, sin(t * PI));
  }
}
function stone(n: Scene, l: Loot, hue: Rgb): void {
  const { fx, clock } = n;
  const { x, y, z } = l;
  const k = breath(n, l);
  const up = y + 0.34 + (n.calm ? 0 : 0.05 * sin(clock * 1.8 + l.id));
  fx.sprite(SPRITE.orb, x, up, z, 0.2, hue, 1, l.id * 0.21);
  fx.sprite(SPRITE.star, x, up, z, 0.42, hue, 0.8 * k, l.id * 0.21);
  fx.mark(MARK.spark, x, y, z, 0.7, hue, 0.7 * k);
  fx.stretch(BEAM.shine, x, y, z, x, y + 3.2, z, 0.16, hue, 0.7 * k);
  if (n.tick && random() < 0.1) fx.mote({ x: x + (random() - 0.5) * 0.3, y: up, z: z + (random() - 0.5) * 0.3, vy: 0.5 + random() * 0.4, size: 0.028, life: 1.1, hue, drag: 0.3 });
}
