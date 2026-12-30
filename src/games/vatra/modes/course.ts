import { isBoss } from '../realm/kinds';
import type { Foe, FoeKind, Hero } from '../realm/types';
import type { Realm } from '../realm/realm';
import { openAt, floorAt, kindAt } from '../world/ground';
import { BIOMES, FLOOR, type BiomeId, type Spot } from '../world/plan';
import type { HazardId } from './hazards';
import { WAYS, type ModuleId, type WayKind } from './modules';

/** A portal that stands open. This list is the only truth about it: the picture, the sound and the way out read it. */
export interface Way extends Spot {
  id: number;
  kind: WayKind;
}
/**
 * What there is to do. seek: the master waits somewhere ahead. reach: the end of this land. master: bring it down.
 * call: lay a hand on what stands in the middle. hold: stay in the ring. wave: outlive it. pause: breathe, choose, go home
 * where there is a beacon. cross: everybody into the tunnel. leave: the portals are open.
 */
export const GOALS = ['seek', 'reach', 'master', 'call', 'hold', 'wave', 'pause', 'cross', 'leave'] as const;
export type Goal = (typeof GOALS)[number];
/** What a module says about itself, the same for everybody on the line. */
export interface Now {
  module: ModuleId;
  goal: Goal;
  /** Which wave, or which master of the row. 0 before the first one. */
  wave: number;
  /** Of those who belong to it so many are left. */
  foes: number;
  /** Seconds until something begins by itself, 0 for never. */
  left: number;
  /** How far the way out has been called, 0 to 1. */
  charge: number;
  /** Heroes in the ring, in the tunnel, and how many there are who can walk. */
  inside: number;
  living: number;
  /** The ring on the ground: a dome to stand in, or the light that is left. r 0: none. */
  x: number;
  y: number;
  z: number;
  r: number;
  hazard: HazardId | null;
  /** Number of the land in a drift, how many changes of land until the next master (0: here), and what comes next. */
  segment: number;
  gate: number;
  next: BiomeId | null;
  /** Masters on their feet. */
  masters: number;
}
export const SIGNS = ['called', 'half', 'charged', 'wave', 'cleared', 'hazard', 'master', 'beacon', 'ways', 'cross', 'land', 'evolved', 'dark'] as const;
/** One word for the line on the screen and for the sound. */
export type Sign = (typeof SIGNS)[number];

/** Seconds between two words about numbers that change all the time. */
const TELLS = 0.25;

/** One place from the beginning to the end, as its module sees it. The host decides, a guest is told. */
export class Course {
  readonly now: Now;
  /** So many places more it feels like: for places in which it gets harder and harder. */
  depth = 0;
  private lastWord = '';
  private nextWord = 0;

  constructor(readonly r: Realm) {
    this.now = { module: r.run.module, goal: 'seek', wave: 0, foes: 0, left: 0, charge: 0, inside: 0, living: 0, x: 0, y: 0, z: 0, r: 0, hazard: null, segment: 0, gate: 0, next: null, masters: 0 };
  }
  /** Before anything moves, and the same on both ends of a line. */
  begin(): void {}
  /** Every step. `rules` only where it is decided. */
  step(dt: number): void {
    const { now, r } = this;
    if (now.left > 0) now.left = Math.max(0, now.left - dt);
    this.glide(dt);
    if (!r.auth) return;
    this.rules(dt);
    this.say(dt);
  }
  /** What moves by itself on both ends. */
  protected glide(_dt: number): void {}
  protected rules(_dt: number): void {
    const { r, now } = this;
    now.goal = r.phase === 'won' ? 'leave' : r.phase === 'boss' ? 'master' : 'seek';
    now.masters = r.phase === 'boss' ? masters(r).length : 0;
  }
  /** A hand on what somebody stands in front of. True when it was meant for this. */
  use(_h: Hero): boolean {
    return false;
  }
  /** Who is not from this land and will come soon: their bodies are fetched before that. */
  soon(): FoeKind[] {
    return [];
  }
  /** One of the dead has fallen, and: the last master of the place has. */
  fell(_f: Foe): void {}
  mastered(f: Foe): void {
    this.r.finish(true);
    this.leave(f);
  }
  /** The ways out of a place that is won. */
  protected leave(at: Spot): void {
    this.r.wayOut(['home', 'loop'], this.r.place.boss ?? at);
  }
  /** A guest hears how it is. */
  hear(n: Now): void {
    Object.assign(this.now, n);
  }

  protected set(goal: Goal): void {
    this.now.goal = goal;
  }
  /** Tells the guests: at once when it is about something else now, else from time to time. */
  private say(dt: number): void {
    const { now } = this;
    this.nextWord -= dt;
    const what = `${now.goal} ${now.wave} ${now.hazard} ${now.masters} ${now.inside} ${now.living} ${now.foes} ${now.left > 0}`;
    const moves = now.charge > 0 || now.r > 0 || now.left > 0;
    if (what === this.lastWord && (!moves || this.nextWord > 0)) return;
    this.lastWord = what;
    this.nextWord = TELLS;
    this.r.tell({ e: 'mode', now: { ...now } });
  }
}

export const living = (r: Realm): Hero[] => r.heroes.filter((h) => !h.down && !h.gone);
export const masters = (r: Realm): Foe[] => r.foes.filter((f) => f.hp > 0 && isBoss(f.kind));

/** Room for so many portals around a point, side by side as one sees them from above. */
export function stands(r: Realm, at: Spot, many: number): Spot[] {
  const free = (x: number, z: number): boolean => {
    for (const [a, b] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]] as const) {
      if (kindAt(r.place, x + a, z + b) !== FLOOR || Math.abs(floorAt(r.place, x + a, z + b) - at.y) > 0.9 || !openAt(r.place, x + a, at.y + 1.1, z + b, 0.2)) return false;
    }
    return true;
  };
  for (let far = 0; far < 14; far += 1.5)
    for (let n = 0; n < (far ? 8 : 1); n++) {
      const [cx, cz] = [at.x + Math.cos(n * 0.785) * far, at.z + Math.sin(n * 0.785) * far];
      for (const turn of [Math.PI / 4, -Math.PI / 4, 0, Math.PI / 2]) {
        const list = Array.from({ length: many }, (_, i) => {
          const d = (i - (many - 1) / 2) * 5;
          return { x: cx + Math.cos(turn) * d, y: at.y, z: cz - Math.sin(turn) * d };
        });
        if (list.every((q) => free(q.x, q.z))) return list.map((q) => ({ ...q, y: floorAt(r.place, q.x, q.z) }));
      }
    }
  return Array.from({ length: many }, (_, i) => ({ x: at.x + (i - (many - 1) / 2) * 3, y: at.y, z: at.z }));
}

export const isWay = (v: unknown): v is WayKind => WAYS.includes(v as WayKind);
export const isLand = (v: unknown): v is BiomeId => BIOMES.includes(v as BiomeId);
