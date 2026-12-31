import { treasure } from '../equipment/loot';
import { offerChoice, WARD } from '../items/economy';
import { FOES, LETTER } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { DriftEvent, Foe, FoeKind, Hero } from '../realm/types';
import { BiomeRegistry } from '../world/biomes/registry';
import { luck } from '../world/chance';
import { floorAt, openAt, sees } from '../world/ground';
import type { Spot } from '../world/plan';
import { stands } from './course';
import { GHOST, highSpot, middle, over, reaches, spread, STRIDE, tops, under } from './heights';
import { send } from './waves';

/**
 * What happens now and then on the endless road: a ghost with a sack that wants to be caught, and a beacon that wants to be lit. Both are
 * decided by the host. Everybody else sees the ghost as one of the dead, and reads the rest from `now`.
 */
export interface Happening extends Spot {
  what: DriftEvent;
  /** The one who runs, -1 where nobody does. */
  id: number;
  /** Seconds until it is too late. */
  left: number;
  /** How far it is: the light that burns already, or what is left of the ghost. */
  share: number;
}
export interface Passing {
  readonly now: Happening;
  /** Finds a place for it. False when there is none. */
  begin(flat?: boolean): boolean;
  step(dt: number): 'on' | 'won' | 'lost';
  end(won: boolean): void;
}

/** How often a land has something, and after how many lands without anything the next one always has. */
const CHANCE = 0.55;
const PATIENCE = 2;
/** Which event comes in land number `step` of a run, and after how many seconds. Never the same one twice in a row. */
export function eventIn(seed: number, step: number, last: DriftEvent | null, since: number): { what: DriftEvent; at: number } | null {
  if (since < PATIENCE && luck(step, 61, seed | 0) >= CHANCE) return null;
  const what: DriftEvent = last ? (last === 'runner' ? 'beacon' : 'runner') : luck(step, 62, seed | 0) < 0.5 ? 'runner' : 'beacon';
  return { what, at: 9 + luck(step, 63, seed | 0) * 14 };
}

const { abs, hypot, max, min, sin, cos, atan2, PI } = Math;
const there = (r: Realm): Hero[] => r.heroes.filter((h) => !h.down && !h.gone);

/** What both leave: a legendary piece for everybody, a chest, and something to choose for the run. */
export function reward(r: Realm, at: Spot, ember: boolean): void {
  treasure(r, at, -1, 'legendary', ember);
  r.drop('chest', 3, at);
  offerChoice(r, stands(r, at, 3), 2);
  r.drop('ash', Math.round(10 * r.terms.gain), at);
}

/* ------------------------------------------------------------ the runner */

export const RUNNER = {
  /** Whoever of these is at home in a land: then its picture is there already. */
  kinds: ['bones', 'husk', 'drowned', 'stalker', 'mara'] as readonly FoeKind[],
  /** Metres a second: faster than a walk, slower than a run on even ground. So much of it is lost with every blow, and it never falls below that. */
  fast: 8.1, tires: 0.055, slow: 4.4,
  /** Seconds from the first step of its flight on, and how long it waits for somebody at all. */
  long: 45, waits: 40,
  hp: 420,
  /** It runs from whoever is nearer than that, and stops to look back when nobody is nearer than this. */
  near: 10, far: 25,
} as const;
/** So far around it looks for a way out, in metres, and as often as that. */
const LOOKS = 90;
const AGAIN = 0.45;
/** Seconds between two handfuls out of the sack. */
const SPILLS = 0.22;

export class Runner implements Passing {
  readonly now: Happening = { what: 'runner', x: 0, y: 0, z: 0, id: -1, left: RUNNER.long, share: 1 };
  foe!: Foe;
  /** How often it was hit. */
  hits = 0;
  private flees = false;
  private idle = 0;
  private hp = 0;
  private spilt = 0;
  private looked = 0;
  private readonly top: Float32Array;
  private readonly danger: Float32Array;
  private readonly want: Float32Array;
  private cell = -1;
  private back = -1;
  /** The leap or the stretch it is on: from, to, seconds since it began, how many there are, and how high it goes over both ends. */
  private hop: { a: Spot; b: Spot; t: number; long: number; high: number } | null = null;

  constructor(private readonly r: Realm) {
    const { place } = r;
    this.top = tops(place);
    this.danger = new Float32Array(place.w * place.d);
    this.want = new Float32Array(place.w * place.d);
  }

  begin(): boolean {
    const { r, top } = this;
    const { place } = r;
    const all = there(r);
    const h = all[0];
    if (!h) return false;
    const way = spread(place, top, all.map((q) => under(place, top, q)), GHOST, 40, this.danger);
    let [best, most] = [-1, -Infinity];
    for (let c = 0; c < top.length; c++) {
      const w = way[c]!;
      if (!(w >= 13) || w > 34) continue;
      const q = middle(place, top, c);
      const worth = (sees(place, h.x, h.y + 1.6, h.z, q.x, q.y + 1.4, q.z) ? 6 : 0) + min(over(place, top, c), 6) * 0.8 - abs(w - 18) * 0.25 + r.rnd();
      if (worth > most) [best, most] = [c, worth];
    }
    if (best < 0) return false;
    const at = middle(place, top, best);
    const crowd = BiomeRegistry[place.biome].crowd.join('');
    const f = r.spawn(RUNNER.kinds.find((k) => [...crowd].some((c) => LETTER[c] === k)) ?? 'bones', at.x, at.y, at.z);
    if (!f) return false;
    this.foe = f;
    this.cell = best;
    f.max = f.hp = f.hp * (RUNNER.hp / FOES[f.kind].hp);
    // It belongs to no room, and what it leaves is told below.
    Object.assign(f, { act: 'walk', room: -3, raised: 0, speed: RUNNER.fast, yaw: atan2(h.z - at.z, h.x - at.x) });
    this.hp = f.hp;
    Object.assign(this.now, at, { id: f.id });
    return true;
  }

  step(dt: number): 'on' | 'won' | 'lost' {
    const { r, foe: f, now } = this;
    if (f.hp <= 0) return 'won';
    this.spills(dt);
    const all = there(r);
    const near = all.reduce((n, h) => min(n, hypot(h.x - f.x, h.z - f.z)), Infinity);
    if (!this.flees) {
      this.idle += dt;
      if (near < RUNNER.near || this.hits) this.flees = true;
      else if (this.idle > RUNNER.waits) return 'lost';
    } else if ((now.left = max(0, now.left - dt)) <= 0) return 'lost';
    this.runs(dt, all, near);
    Object.assign(now, { x: f.x, y: f.y, z: f.z, share: max(0, f.hp / f.max) });
    return 'on';
  }

  end(won: boolean): void {
    const { r, foe: f } = this;
    if (won) return reward(r, { x: f.x, y: this.ground(f), z: f.z }, true);
    const i = r.foes.indexOf(f);
    if (i >= 0) r.foes.splice(i, 1);
    // A puff of cold air is all that is left.
    r.tell({ e: 'boom', x: f.x, y: f.y + 0.6, z: f.z, r: 1.6, how: 'cold', by: -1 });
  }

  /** Every blow costs it speed, and a handful falls out of the sack. */
  private spills(dt: number): void {
    const { r, foe: f } = this;
    this.spilt -= dt;
    if (f.hp >= this.hp - 0.5) return;
    this.hp = f.hp;
    if (this.spilt > 0) return;
    this.spilt = SPILLS;
    this.hits++;
    r.drop('ash', 1, f);
    r.drop('soul', max(2, Math.round(r.heat.hp * r.terms.hp * 2)), f);
  }
  get speed(): number {
    const { foe: f } = this;
    return max(RUNNER.slow, RUNNER.fast * (1 - RUNNER.tires * this.hits)) * (f.ail.chilled > 0 ? 0.72 : 1) * (f.stun > 0 ? 0.35 : 1);
  }
  private ground(q: { x: number; y: number; z: number }): number {
    const y = floorAt(this.r.place, q.x, q.z);
    return Number.isFinite(y) ? y : q.y;
  }

  private runs(dt: number, all: readonly Hero[], near: number): void {
    const { r, foe: f } = this;
    if (f.stun > 0) f.stun = max(0, f.stun - dt);
    this.looked -= dt;
    let { hop } = this;
    if (!hop) {
      const rests = !this.flees || near > RUNNER.far;
      const to = rests ? -1 : this.next(all);
      if (to < 0) {
        // It turns around and waits: come on, then.
        const h = all.reduce<Hero | null>((b, q) => (!b || hypot(q.x - f.x, q.z - f.z) < hypot(b.x - f.x, b.z - f.z) ? q : b), null);
        if (h) f.yaw = atan2(h.z - f.z, h.x - f.x);
        Object.assign(f, { vx: 0, vz: 0, vy: 0, wx: 0, wz: 0, grounded: true, y: this.ground(f) });
        return;
      }
      const a = { x: f.x, y: f.y, z: f.z };
      const b = middle(r.place, this.top, to);
      const flat = hypot(b.x - a.x, b.z - a.z);
      const up = b.y - a.y;
      const leaps = abs(up) > STRIDE || flat > 6.2;
      this.hop = hop = { a, b, t: 0, long: max(flat / this.speed, leaps ? 0.34 + max(0, up) * 0.07 : 0.1), high: leaps ? 0.9 + max(0, up) * 0.22 : 0 };
      [this.back, this.cell] = [this.cell, to];
      if (leaps) r.tell({ e: 'nova', x: a.x, y: a.y + 0.1, z: a.z, r: 0.9, how: 'cold', by: -1 });
    }
    hop.t = min(hop.long, hop.t + dt);
    const t = hop.t / hop.long;
    const { a, b, high } = hop;
    const [x, z] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
    let y = a.y + (b.y - a.y) * t + high * 4 * t * (1 - t);
    if (!high) y = abs(this.ground({ x, y, z }) - y) < 1.4 ? this.ground({ x, y, z }) : y;
    else if (b.y > a.y + STRIDE) y = max(y, a.y + (b.y - a.y) * min(1, t * 1.7));
    Object.assign(f, { vx: (x - f.x) / dt, vy: (y - f.y) / dt, vz: (z - f.z) / dt, x, y, z, wx: (b.x - a.x) / hop.long, wz: (b.z - a.z) / hop.long, grounded: !high, yaw: atan2(b.z - a.z, b.x - a.x), t: f.t + dt, act: 'walk', thrown: 0 });
    if (hop.t >= hop.long) this.hop = null;
  }

  /**
   * Away from everybody, but with its eyes open: metres from the nearest hero times minus one point two, spread out once more over the same
   * ways. So it does not run into a dead end that lies far away as long as there is a way around somebody.
   */
  private next(all: readonly Hero[]): number {
    const { r, top, danger, want } = this;
    const { place } = r;
    if (this.looked <= 0) {
      this.looked = AGAIN;
      spread(place, top, all.map((h) => under(place, top, h)), GHOST, LOOKS, danger);
      const line: number[] = [];
      for (let c = 0; c < want.length; c++) {
        const d = danger[c]!;
        want[c] = d <= LOOKS ? d * -1.2 : Infinity;
        if (d <= LOOKS) line.push(c);
      }
      line.sort((p, q) => want[p]! - want[q]!);
      for (let n = 0; n < line.length && n < 60000; n++) {
        const c = line[n]!;
        const w = want[c]!;
        reaches(place, top, c, GHOST, (to, cost) => {
          if (w + cost >= want[to]! - 0.05) return;
          want[to] = w + cost;
          line.push(to);
        });
      }
    }
    let [best, least] = [-1, Infinity];
    reaches(place, top, this.cell, GHOST, (to, cost) => {
      // Straight past somebody it does not go, and it likes to be seen on high ground and over gaps.
      const d = all.reduce((n, h) => min(n, hypot(h.x - ((to % place.w) + 0.5) * 4, h.z - (Math.floor(to / place.w) + 0.5) * 4)), Infinity);
      const w = want[to]! + cost * 0.6 + (to === this.back ? 7 : 0) + (d < 3.4 ? 14 : 0) - (cost > 5.8 ? 3 : 0) - min(4, max(0, top[to]! - top[this.cell]!));
      if (w < least) [best, least] = [to, w];
    });
    return best;
  }
}

/* ------------------------------------------------------------ the beacon */

export const BEACON = {
  /** Metres one may stand away from it, seconds somebody has to hold out there, and seconds until it goes out for good. */
  r: 2.7, hold: 12, long: 80,
  /** How far away it is lit, in metres of a way. */
  far: 32,
} as const;
/** So much of it goes out in a second while nobody is there. */
const FADES = 1 / 22;
/** At which part of the light more of them come. */
const CALLS = [0.02, 0.4, 0.72] as const;
/** Every hand more brings it on by so much. */
const HANDS = 0.35;

export class Beacon implements Passing {
  readonly now: Happening = { what: 'beacon', x: 0, y: 0, z: 0, id: -1, left: BEACON.long, share: 0 };
  /** Somebody has touched it: the storm has broken loose. */
  loose = false;
  /** How high it stands over the ground around it. */
  high = 0;
  private foot: Spot = { x: 0, y: 0, z: 0 };
  private calls = 0;
  constructor(private readonly r: Realm) {}

  /** `flat`: whether even ground will do when there is nothing to climb nearby. */
  begin(flat = false): boolean {
    const { r } = this;
    const { place } = r;
    const h = there(r)[0];
    const at = h && highSpot(place, h, BEACON.far, (q) => openAt(place, q.x, q.y + 1.2, q.z, 1.1) && !place.pads.some((p) => hypot(p.x - q.x, p.z - q.z) < 4));
    if (!at || (!flat && at.over < STRIDE)) return false;
    this.high = at.over;
    Object.assign(this.now, { x: at.x, y: at.y, z: at.z });
    // Those who come up do so on the ground below.
    this.foot = { x: at.x, y: at.y, z: at.z };
    for (let n = 0; n < 32; n++) {
      const [x, z] = [at.x + cos((n * PI) / 4) * (4 + (n >> 3) * 2), at.z + sin((n * PI) / 4) * (4 + (n >> 3) * 2)];
      const y = floorAt(place, x, z);
      if (y < this.foot.y - 0.8 && openAt(place, x, y + 1, z, 0.6)) this.foot = { x, y, z };
    }
    return true;
  }

  step(dt: number): 'on' | 'won' | 'lost' {
    const { r, now } = this;
    const hands = there(r).filter((h) => hypot(h.x - now.x, h.z - now.z) < BEACON.r && abs(h.y - now.y) < 1.7).length;
    if (!hands) {
      now.share = max(0, now.share - dt * FADES);
      now.left = max(0, now.left - dt);
      return now.left > 0 ? 'on' : 'lost';
    }
    this.loose = true;
    now.share = min(1, now.share + (dt / BEACON.hold) * (1 + HANDS * (hands - 1)));
    if (this.calls < CALLS.length && now.share >= CALLS[this.calls]!) {
      this.calls++;
      send(r, this.foot, 3 + r.heroes.length + Math.ceil(r.terms.order.tier / 4), 1.5, 9);
    }
    return now.share >= 1 ? 'won' : 'on';
  }

  end(won: boolean): void {
    this.loose = false;
    if (!won) return;
    const { r, now } = this;
    r.tell({ e: 'nova', x: now.x, y: now.y + 0.4, z: now.z, r: 16, how: 'light', by: -1 });
    // Its light heals whoever is there, wherever they stand.
    for (const h of there(r)) {
      h.hp = min(h.max, h.hp + h.max * 0.5);
      h.ward = max(h.ward, WARD);
    }
    r.zone(now, 'light', 5, 14, 0, 10, -1);
    for (const f of r.near(now.x, now.z, 16)) if (f.act !== 'sleep') r.harm(f, 90, null, { stun: 1.2, heavy: true });
    reward(r, now, false);
  }
}
