import type { Spot } from './plan';

/**
 * The shape of a stroke of lightning: a trunk that is broken in the middle again and again, and forks that leave it and end in the air. The
 * numbers come from the storm of maxliebscher/AllWeatherJS (MIT), as told by Blueprint Bin (CC BY 4.0), see public/textures/vatra/CREDITS.txt.
 */
export interface Fork {
  pts: Spot[];
  /** Times the width of the trunk. */
  wide: number;
  /** Seconds after the trunk until it is there. */
  late: number;
}
/** Halvings of the trunk and of a fork: 9 and 5 corners. More of them no line of the picture can carry. */
const [DEEP, SHALLOW] = [3, 2];
const { hypot, sqrt } = Math;

/** Breaks the way from a to b: every half is moved off its middle, the next ones by half as much. */
function broken(a: Spot, b: Spot, deep: number, wild: number, rnd: () => number): Spot[] {
  const line: Spot[] = [a, b];
  let off = hypot(b.x - a.x, b.y - a.y, b.z - a.z) * wild;
  for (let n = 0; n < deep; n++, off *= 0.505)
    for (let i = line.length - 1; i > 0; i--) {
      const [p, q] = [line[i - 1]!, line[i]!];
      const t = 0.5 + 0.19 * (rnd() - 0.5);
      // Sideways far more than along: it never goes back up.
      line.splice(i, 0, { x: p.x + (q.x - p.x) * t + (rnd() - 0.5) * off, y: p.y + (q.y - p.y) * t + (rnd() - 0.5) * off * 0.29, z: p.z + (q.z - p.z) * t + (rnd() - 0.5) * off });
    }
  return line;
}

/** From the sky to the ground. `rnd` 0 to 1. The first one is the trunk, and it ends exactly where it hits. */
export function bolt(from: Spot, to: Spot, rnd: () => number, forks = 4): Fork[] {
  const trunk = broken(from, to, DEEP, 0.38, rnd);
  const high = hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const out: Fork[] = [{ pts: trunk, wide: 1, late: 0 }];
  for (let i = 0; i < forks; i++) {
    // The lower it leaves, the shorter it is.
    const u = 0.08 + 0.145 * i + 0.1 * rnd();
    const at = trunk[Math.min(trunk.length - 2, 1 + Math.floor(u * (trunk.length - 1)))]!;
    const long = high * (i < 2 ? 0.36 + 0.32 * rnd() : 0.115 + 0.21 * rnd());
    const a = rnd() * Math.PI * 2;
    const side = long * (0.35 + 0.3 * rnd());
    const down = sqrt(long * long - side * side);
    const y = Math.max(to.y + 1.5, at.y - down);
    out.push({ pts: broken(at, { x: at.x + Math.cos(a) * side, y, z: at.z + Math.sin(a) * side }, SHALLOW, 0.32, rnd), wide: i < 2 ? 0.5 : 0.34, late: 0.02 * i });
  }
  return out;
}
