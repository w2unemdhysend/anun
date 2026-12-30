import { CELL } from '../world/plan';
import { BIOMES } from '../world/plan';
import { BiomeRegistry } from '../world/biomes/registry';
import type { Foe, FoeKind, Hero } from '../realm/types';
import { dice } from '../audio/dice';
import { HAND } from './arena';
import { Course, living, masters, type Now } from './course';
import { Hazard, hazardsOf, type HazardId } from './hazards';
import { called, master, Patience, send } from './waves';

/** So many waves until the ground changes, a master comes and a beacon stands there. */
export const FIVE = 5;
/** Seconds between two waves, and after every fifth one. */
export const PAUSE = 12;
const LONGER = 26;
/** Metres of light at the beginning of a wave, and what is left of it in the end. */
const WIDE = 24;
const SMALL = 8;
/** Seconds in which it shrinks, and how many metres each of the dead gives back. */
const SHRINKS = 55;
const BACK = 0.35;
/** When only so many are left it grows again, so that nobody has to look for the last archer in the dark. */
const FEW = 3;
/** The part of the health that the dark takes, twice a second. */
const DARK = 0.02;

/** Wave after wave in one place, without end. The light gets smaller while they come. */
export class Gauntlet extends Course {
  private readonly hazard: Hazard;
  private readonly order: HazardId[];
  private readonly patience = new Patience();
  /** Those of this wave who have not come up yet. */
  private more = 0;
  private due = 0;
  private bite = 0;
  private wide = 40;

  constructor(...a: ConstructorParameters<typeof Course>) {
    super(...a);
    this.hazard = new Hazard(this.r);
    this.order = hazardsOf(this.r.place, this.r.place.seed ^ this.r.run.seed);
  }
  override begin(): void {
    const d = this.r.place.device!;
    const room = this.r.place.rooms[0]!;
    this.wide = Math.hypot(room.w, room.d) * CELL * 0.5;
    Object.assign(this.now, { goal: 'call', x: d.x, y: d.y, z: d.z, r: this.wide, left: 30 });
  }
  override use(h: Hero): boolean {
    const { now } = this;
    if ((now.goal !== 'call' && now.goal !== 'pause') || Math.hypot(h.x - now.x, h.z - now.z) > HAND || Math.abs(h.y - now.y) > 2) return false;
    // Whoever has seen enough does not have to wait.
    now.left = 0;
    return true;
  }
  override hear(n: Now): void {
    super.hear(n);
    this.hazard.set(n.hazard, this.seedOf(n.wave));
  }
  private seedOf(wave: number): number {
    return (this.r.run.seed ^ Math.imul(Math.floor((Math.max(1, wave) - 1) / FIVE) + 1, 0x9e3779b1)) | 0;
  }
  private kindOf(wave: number): HazardId | null {
    const n = Math.floor((wave - 1) / FIVE);
    return n > 0 ? this.order[(n - 1) % this.order.length]! : null;
  }

  protected override glide(dt: number): void {
    const { now } = this;
    if (now.goal === 'wave' && now.foes > 0 && now.foes <= FEW) now.r = Math.min(WIDE, now.r + dt * 3);
    else if (now.goal === 'wave') now.r = Math.max(SMALL, now.r - (dt * (WIDE - SMALL)) / SHRINKS);
    else now.r = Math.min(this.wide, now.r + dt * 14);
  }
  protected override rules(dt: number): void {
    const { r, now } = this;
    const all = living(r);
    now.living = all.length;
    now.masters = masters(r).length;
    now.inside = all.filter((h) => this.lit(h)).length;
    if (r.phase === 'lost') return;
    if (now.goal !== 'wave') {
      if (now.left <= 0 && all.length) this.next();
      return;
    }
    this.hazard.step(dt, r.terms.dmg * r.heat.dmg);
    if (this.more > 0 && (this.due -= dt) <= 0) {
      this.due = 3.4;
      const some = Math.min(this.more, Math.ceil(4 + now.wave * 0.5) * r.heat.many);
      const champion = r.rnd() < 0.12 + 0.02 * now.wave + r.heat.elites ? 1 : 0;
      this.more = Math.max(0, this.more - send(r, r.place.device!, Math.ceil(some), 13, 27, champion));
    }
    now.foes = Math.ceil(this.more) + called(r);
    this.patience.step(r, r.place.device!, now.foes, dt);
    if ((this.bite += dt) >= 0.5) {
      this.bite -= 0.5;
      for (const h of all) if (!this.lit(h)) r.bleed(h, h.max * (DARK + 0.0015 * now.wave));
    }
    if (!now.foes && !now.masters) this.clear();
  }
  private lit(h: Hero): boolean {
    const { now } = this;
    return Math.hypot(h.x - now.x, h.z - now.z) < now.r;
  }
  private next(): void {
    const { r, now } = this;
    now.wave++;
    const kind = this.kindOf(now.wave);
    if (kind !== now.hazard) {
      now.hazard = kind;
      this.hazard.set(kind, this.seedOf(now.wave));
      r.tell({ e: 'sign', what: 'hazard', n: now.wave });
    }
    this.depth = Math.floor(now.wave * 0.7);
    this.more = Math.round((6 + 2.2 * now.wave) * r.heat.many);
    this.due = 0;
    now.r = WIDE;
    now.left = 0;
    this.set('wave');
    r.shutWays();
    r.tell({ e: 'sign', what: 'wave', n: now.wave });
    if (now.wave % FIVE) return;
    for (const kind of this.leads(now.wave)) master(r, kind, r.place.device!, 12);
    r.tell({ e: 'sign', what: 'master', n: now.wave });
  }
  /** Every fifth one is led by a master out of some land. */
  private leads(wave: number): FoeKind[] {
    const { r } = this;
    const rnd = dice(r.run.seed ^ wave);
    return Array.from({ length: wave >= 3 * FIVE || r.sealed('swarms') ? 2 : 1 }, () => BiomeRegistry[BIOMES[Math.floor(rnd() * BIOMES.length)]!].boss);
  }
  override soon(): FoeKind[] {
    return this.leads((Math.floor(this.now.wave / FIVE) + 1) * FIVE);
  }
  private clear(): void {
    const { r, now } = this;
    const fifth = now.wave % FIVE === 0;
    now.left = fifth ? LONGER : PAUSE;
    this.set('pause');
    r.tell({ e: 'sign', what: 'cleared', n: now.wave });
    r.choice({ x: now.x, y: now.y, z: now.z + 5 });
    if (!fifth) return;
    r.wayOut(['beacon'], { x: now.x + 5, y: now.y, z: now.z });
    r.tell({ e: 'sign', what: 'beacon', n: now.wave });
  }
  override fell(f: Foe): void {
    if (f.kind !== 'dummy' && this.now.goal === 'wave') this.now.r = Math.min(WIDE, this.now.r + BACK);
  }
  override mastered(_f: Foe): void {}
}
