import { PLANS, type ClassId } from '../player/classes';
import type { Slot } from '../player/moves';
import { bladed, frameOf, guardOf, isHero, poseOf, runningPose, type Doing, type Figure } from '../stage/poses';
import type { Pose } from '../stage/posing';
import { bake, sample, type Clip, type Lead } from './clips';
import { featOf, type Feat, type Kind } from './feats';
import { HAND_R, LONG, MIDDLE, pack, row, TILT, UP, type Row } from './pack';
import { joint } from './skeleton';

/** Everything a figure can do, worked out once when it is needed for the first time and looked up from then on. */
export const SLOTS: readonly Slot[] = ['primary', 'heavy', 'special'];
const HEAVY: Lead = { hips: 0.05, chest: 0.025, head: 0.04, held: 0.022 };
const LIGHT: Lead = { hips: 0.035, chest: 0.018, head: 0.03, held: 0.014 };
const NONE: Lead = { hips: 0, chest: 0, head: 0, held: 0 };
/** Ups and downs of a flight, metres a second. */
const [DROPS, RISES] = [-11, 7];

export class Library {
  readonly stand: Row;
  private readonly clips: (Clip | undefined)[] = [];
  readonly hero: ClassId | null;

  /** `blade`: with a greatsword in both hands instead of what the class has. */
  constructor(readonly kind: Figure, readonly blade = false) {
    this.stand = pack(this.pose({ what: 'stand', t: 0 }));
    this.hero = isHero(kind) ? kind : null;
  }
  private pose(d: Doing): Pose {
    return this.blade ? bladed(d) : poseOf(this.kind, d);
  }
  private get(n: number, make: () => Clip): Clip {
    return (this.clips[n] ??= make());
  }
  private one(d: (t: number) => Doing, n: number, loop = false, lead: Lead = NONE, soft = 1): Clip {
    return bake((t) => this.pose(d(t)), n, loop, lead, soft);
  }

  /** How it carries itself while it walks, for each moment of a round of its legs. Fast 1 runs at somebody. */
  walk(p: Row, phase: number, fast: 0 | 1): Row {
    const { hero } = this;
    return sample(
      this.get(fast, () => (hero ? bake((t) => runningPose(hero, t, this.blade), 24, true) : this.one((t) => ({ what: 'walk', step: t, fast: fast ? 2 : 1 }), 24, true))),
      phase,
      p,
    );
  }
  /** A blow. `at`: where in t it falls. */
  act(p: Row, slot: number, back: boolean, t: number, at: number): Row {
    const cls = this.hero!;
    const plan = PLANS[cls][SLOTS[slot]!];
    const own = plan.at / plan.long;
    // The same movement, however much sooner or later it falls on another path.
    const u = t < at ? (t / Math.max(0.01, at)) * own : own + ((t - at) / Math.max(0.01, 1 - at)) * (1 - own);
    return sample(
      this.get(2 + slot * 2 + (back ? 1 : 0), () => this.one((q) => ({ what: 'act', slot: SLOTS[slot]!, t: q, hit: own, swing: back ? 1 : 0 }), 44, false, slot ? HEAVY : LIGHT)),
      u,
      p,
    );
  }
  roll(p: Row, t: number): Row {
    return sample(this.get(8, () => this.grounded(this.one((q) => ({ what: 'roll', t: q }), 36))), t, p);
  }
  air(p: Row, vy: number): Row {
    return sample(this.get(9, () => this.one((q) => ({ what: 'air', up: DROPS + (RISES - DROPS) * q }), 16)), (vy - DROPS) / (RISES - DROPS), p);
  }
  down(p: Row, t: number): Row {
    return sample(this.get(10, () => this.grounded(this.one((q) => ({ what: 'down', t: q }), 24), true)), t, p);
  }
  up(p: Row, t: number): Row {
    return sample(this.get(11, () => this.grounded(this.one((q) => ({ what: 'getup', t: q }), 28), true)), t, p);
  }
  reel(p: Row): Row {
    return sample(this.get(12, () => this.one(() => ({ what: 'reel' }), 2)), 0, p);
  }
  broken(p: Row, t: number): Row {
    return sample(this.get(13, () => this.one((q) => ({ what: 'broken', t: q }), 60)), t, p);
  }
  sleep(p: Row): Row {
    return sample(this.get(14, () => this.one(() => ({ what: 'sleep' }), 2)), 0, p);
  }
  rise(p: Row, t: number): Row {
    return sample(this.get(15, () => this.one((q) => ({ what: 'rise', t: q }), 24)), t, p);
  }
  wind(p: Row, mode: number, t: number): Row {
    return sample(this.get(16 + (mode & 7), () => this.one((q) => ({ what: 'wind', t: q, mode }), 24)), t, p);
  }
  hit(p: Row, mode: number, t: number): Row {
    return sample(this.get(24 + (mode & 7), () => this.one((q) => ({ what: 'hit', t: q, mode }), 40, false, mode === 2 && this.kind === 'regent' ? NONE : LIGHT)), t, p);
  }

  /* What somebody does where there are no stairs (feats.ts). Every kind of weapon has its own. */
  private readonly feats: Partial<Record<Kind, (Clip | undefined)[]>> = {};
  private feat(p: Row, kind: Kind, n: number, d: (t: number) => Feat, many: number, t: number, lead: Lead = NONE, soft = 1): Row {
    const own = (this.feats[kind] ??= []);
    own[n] ??= bake((q) => featOf(kind, this.hero ? guardOf(this.hero, this.blade) : poseOf(this.kind, { what: 'stand', t: 0 }), d(q)), many, false, lead, soft);
    return sample(own[n]!, t, p);
  }
  climb(p: Row, kind: Kind, t: number): Row {
    return this.feat(p, kind, 0, (q) => ({ what: 'climb', t: q }), 24, t);
  }
  scales(p: Row, t: number): Row {
    return this.feat(p, 'maul', 17, (q) => ({ what: 'scales', t: q }), 16, t - Math.floor(t));
  }
  kick(p: Row, kind: Kind, foot: 0 | 1, t: number): Row {
    return this.feat(p, kind, 1 + foot, (q) => ({ what: 'kick', foot, t: q }), 10, t);
  }
  dash(p: Row, kind: Kind, t: number): Row {
    return this.feat(p, kind, 3, (q) => ({ what: 'dash', t: q }), 6, t);
  }
  slide(p: Row, kind: Kind): Row {
    return this.feat(p, kind, 4, () => ({ what: 'slide' }), 2, 0);
  }
  leap(p: Row, kind: Kind, vy: number): Row {
    return this.feat(p, kind, 5, (q) => ({ what: 'leap', up: DROPS + (RISES - DROPS) * q }), 16, (vy - DROPS) / (RISES - DROPS));
  }
  landed(p: Row, kind: Kind, hard: number): Row {
    return this.feat(p, kind, 6, (q) => ({ what: 'landed', hard: q }), 11, hard);
  }
  plunge(p: Row, kind: Kind, t: number): Row {
    return this.feat(p, kind, 7, (q) => ({ what: 'plunge', t: q }), 18, t);
  }
  stuck(p: Row, kind: Kind, t: number): Row {
    return this.feat(p, kind, 8, (q) => ({ what: 'stuck', t: q }), 18, t);
  }
  finish(p: Row, kind: Kind, over: boolean, t: number): Row {
    return this.feat(p, kind, over ? 10 : 9, (q) => ({ what: 'finish', t: q, over }), 44, t, HEAVY);
  }
  flung(p: Row, kind: Kind, how: 0 | 1, t: number): Row {
    return this.feat(p, kind, 11 + how, (q) => ({ what: 'flung', how, t: q }), 16, t);
  }
  pulled(p: Row, kind: Kind): Row {
    return this.feat(p, kind, 13, () => ({ what: 'pulled' }), 2, 0);
  }
  throws(p: Row, kind: Kind, how: 0 | 1 | 2, t: number): Row {
    return this.feat(p, kind, 14 + how, (q) => ({ what: 'throws', how, t: q }), 18, t);
  }

  /** Whether a blow goes on from where the drawing back ended. If not, there is a change between the two. */
  joins(mode: number): boolean {
    return (this.fits[mode & 7] ??= (() => {
      const [a, b] = [this.wind(row(), mode, 1), this.hit(row(), mode, 0)];
      return a.every((v, i) => Math.abs(v - b[i]!) < (i >= TILT && i < HAND_R ? 16 : 0.18));
    })());
  }
  private readonly fits: (boolean | undefined)[] = [];

  /** Whoever turns over touches the ground with whatever is lowest, and never sinks into it. `only`: it may hang above, too. */
  private grounded(c: Clip, only = false): Clip {
    const f = frameOf(this.kind);
    const p = row();
    const solved = {} as ReturnType<typeof joint>;
    for (let i = 0; i < c.n; i++) {
      for (let q = 0; q < LONG; q++) p[q] = c.data[i * LONG + q]!;
      if (!only) p[MIDDLE] = 0.9;
      const s = joint(f, p, solved);
      let low = 9;
      for (const j in s) {
        const m = s[j as keyof typeof s]!;
        const thick = THICK[j];
        if (thick === undefined) continue;
        low = Math.min(low, m[7]! / f.grown - thick);
        // The far end of a limb counts as well.
        const long = j.startsWith('hand') ? 0.1 : j === 'head' ? -0.2 : 0;
        if (long) low = Math.min(low, (m[7]! - m[5]! * long) / f.grown - thick * 0.7);
      }
      const o = i * LONG;
      // A foot that stands is a little over the ground: its joint is the ankle.
      c.data[o + UP] = c.data[o + UP]! - (only ? Math.min(0, low) : low + 0.005);
      c.data[o + MIDDLE] = p[MIDDLE]!;
    }
    // One part takes over from the other as the lowest: where they change there is a corner, and it is filled from above.
    for (let k = 0; k < 10; k++) {
      const was = Array.from({ length: c.n }, (_, i) => c.data[i * LONG + UP]!);
      for (let i = 1; i < c.n - 1; i++) c.data[i * LONG + UP] = Math.max(was[i]!, was[i - 1]! * 0.25 + was[i]! * 0.5 + was[i + 1]! * 0.25);
    }
    return c;
  }
}
/** How far a body reaches around each joint, metres. */
const THICK: Record<string, number> = { hips: 0.15, chest: 0.15, head: 0.1, arm_r: 0.1, arm_l: 0.1, fore_r: 0.06, fore_l: 0.06, hand_r: 0.05, hand_l: 0.05, shin_r: 0.07, shin_l: 0.07, foot_r: 0.085, foot_l: 0.085 };

const all = new Map<Figure, Library>();
let greatsword: Library | null = null;
/** `blade`: how the warrior does it with a greatsword. */
export function libraryOf(kind: Figure, blade = false): Library {
  if (blade && kind === 'warrior') return (greatsword ??= new Library(kind, true));
  let l = all.get(kind);
  if (!l) all.set(kind, (l = new Library(kind)));
  return l;
}
