import { WAYS, type WayKind } from '../modes/modules';
import type { Spot } from '../world/plan';

/** How near to its middle one is in a portal. */
export const WAY_WIDE = 1.35;
/** Seconds until they stand open, and how long the first one inside waits for friends. */
const OPENS = 1.1;
export const WAITS = 5;

/** Those of the sanctuary lead to the same place and have no kind. */
export interface Door extends Spot {
  kind?: WayKind;
}

/** The ways out: shut, opening, open, and then the moment in which everybody leaves. */
export class Gate {
  lit = false;
  /** 0 to 1. */
  open = 0;
  /** Seconds until all of them go, null while nobody stands in one. */
  left: number | null = null;
  /** Who is ready to go where most of them want to go. */
  inside = 0;
  /** Where that is. */
  kind: WayKind = 'home';
  /** How many stand in each kind. */
  readonly at: Record<WayKind, number> = { home: 0, on: 0, loop: 0, beacon: 0 };
  /** It opened around somebody, and they have not stepped out yet. */
  private around = false;

  /** True once it is time. `at` is where everybody stands who can walk. All of them go through the same one: at once when they agree, else after a while where most of them stand. */
  step(dt: number, at: readonly Spot[], ways: readonly Door[]): boolean {
    this.open = this.lit ? Math.min(1, this.open + dt / OPENS) : Math.max(0, this.open - dt / 0.4);
    const wide = WAY_WIDE * WAY_WIDE;
    if (this.open < 1) this.around = true;
    for (const k of WAYS) this.at[k] = 0;
    if (this.lit && this.open >= 1)
      for (const h of at) {
        const w = ways.find((q) => (q.x - h.x) ** 2 + (q.z - h.z) ** 2 < wide && Math.abs(q.y - h.y) < 2);
        if (w) this.at[w.kind ?? 'home']++;
      }
    // Of two that are equally full the safe one wins.
    this.kind = (['home', 'beacon', 'on', 'loop'] as const).reduce((a, b) => (this.at[b] > this.at[a] ? b : a));
    this.inside = this.at[this.kind];
    if (!this.inside) {
      this.left = null;
      if (this.open >= 1) this.around = false;
      return false;
    }
    this.left = (this.left ?? WAITS) - dt;
    return (this.inside >= at.length && !this.around) || this.left <= 0;
  }
  shut(): void {
    this.lit = false;
    this.open = this.inside = 0;
    this.left = null;
    for (const k of WAYS) this.at[k] = 0;
  }
}
