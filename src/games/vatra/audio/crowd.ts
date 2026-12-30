/** How quickly a rush is forgotten, in seconds. */
const MEMORY = 0.3;
/** However many ask, each blow keeps this much of its loudness. */
const FLOOR = 0.36;

/**
 * Holds a horde back: sixty hits in one frame would be a wall of noise and a heavy frame. A few sound at once, and the more
 * that are asked for, the fewer and the softer they get, so a big fight is a dense crunch and no louder than a small one.
 */
export class Crowd {
  private since = -Infinity;
  private used = 0;
  private last = -Infinity;
  private rush = 0;

  /** At most `most` new sounds in `span` seconds. `ease` is how many in a row still count as few. */
  constructor(
    private readonly span: number,
    private readonly most: number,
    private readonly ease: number,
  ) {}

  /** How many of the `asked` sounds may start now, and how loud each of them is. */
  take(now: number, asked: number): { count: number; gain: number } {
    if (asked <= 0) return { count: 0, gain: 0 };
    this.rush = this.rush * Math.exp(-(now - this.last) / MEMORY) + Math.min(asked, this.most * 3);
    this.last = now;
    if (now - this.since >= this.span) {
      this.since = now;
      this.used = 0;
    }
    const over = this.rush / this.ease;
    const most = Math.max(1, this.most - (over > 1 ? 1 : 0) - (over > 2.5 ? 1 : 0));
    const count = Math.max(0, Math.min(asked, most - this.used));
    this.used += count;
    return { count, gain: Math.max(FLOOR, 1 / Math.sqrt(1 + Math.max(0, this.rush - 1) / this.ease)) };
  }
}

/** Where a sound comes from for somebody who stands at the first point: louder the nearer, left or right as on the screen. */
export function hear(hero: { x: number; z: number }, x: number, z: number): { gain: number; pan: number } {
  const [dx, dz] = [x - hero.x, z - hero.z];
  return { gain: 1 / (1 + (dx * dx + dz * dz) / 81), pan: Math.max(-0.8, Math.min(0.8, dx / 13)) };
}

/** The nearest few of many, nearest first. The list is short and the count tiny, so no sorting of everything. */
export function nearest<T extends { x: number; z: number }>(from: { x: number; z: number }, list: readonly T[], count: number): T[] {
  if (count <= 0) return [];
  const best: { d: number; it: T }[] = [];
  for (const it of list) {
    const d = (it.x - from.x) ** 2 + (it.z - from.z) ** 2;
    if (best.length === count && d >= best[count - 1]!.d) continue;
    let i = best.length;
    while (i > 0 && best[i - 1]!.d > d) i--;
    best.splice(i, 0, { d, it });
    if (best.length > count) best.pop();
  }
  return best.map((b) => b.it);
}

/** A minor pentatonic run up from the first soul. At the top it stays among the last three notes instead of getting shrill. */
const RUN = [0, 3, 5, 7, 10, 12, 15, 17, 19] as const;
export function soulStep(n: number): number {
  const i = n < RUN.length ? n : RUN.length - 1 - (n % 3);
  return RUN[Math.max(0, i)]!;
}

/** So many voices at once and no more. A voice is only the second at which it ends. */
export class Few {
  private readonly ends: number[] = [];

  constructor(private readonly most: number) {}

  /** May one begin that lasts so long? Whoever must be heard comes in however full it is. */
  enter(now: number, long: number, must = false): boolean {
    let free = -1;
    let left = 0;
    for (let i = 0; i < this.ends.length; i++) {
      if (this.ends[i]! > now) left++;
      else free = i;
    }
    if (left >= this.most && !must) return false;
    if (free < 0) this.ends.push(now + long);
    else this.ends[free] = now + long;
    return true;
  }
}
